"""RAG pipeline: chunking, Gemini embeddings, semantic cosine retrieval, and grounded QA."""

from __future__ import annotations

import json
import logging
import re
import socket
import urllib.error
import urllib.request
from typing import Any

import numpy as np
from django.conf import settings
from django.db import transaction

from analysis.services import AIProviderError, call_gemini_api
from documents.models import Document
from documents.services import PAGE_MARKER_PATTERN, split_text_into_pages

from .models import ChatMessage, Conversation, DocumentChunk
from .prompts import (
    CHATBOT_LEGAL_DISCLAIMER,
    CHATBOT_RESPONSE_SCHEMA,
    CHATBOT_SYSTEM_INSTRUCTION,
    INSUFFICIENT_EVIDENCE_MESSAGE,
    build_rag_prompt,
)

logger = logging.getLogger('chatbot')

DEFAULT_GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta'
DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-001'
DEFAULT_EMBEDDING_DIMENSIONS = 768
DEFAULT_TIMEOUT_SECONDS = 45

DEFAULT_CHUNK_SIZE = 1200
DEFAULT_CHUNK_OVERLAP = 200
DEFAULT_TOP_K = 5
DEFAULT_MIN_SIMILARITY = 0.35
MAX_HISTORY_TURNS = 6
MAX_EXCERPT_CHARS = 320

RETRIEVAL_MODE = 'gemini_embedding_hybrid_rerank'

SENTENCE_SPLIT_RE = re.compile(r'(?<=[.!?])\s+|\n{2,}')

# Common Hinglish / informal query token expansions for hybrid lexical reranking
HINGLISH_TERM_MAP: dict[str, tuple[str, ...]] = {
    'kiraya': ('rent', 'monthly rent'),
    'jama': ('deposit', 'security deposit'),
    'bayaana': ('deposit', 'advance'),
    'wapas': ('refund', 'refundable', 'return'),
    'vapasi': ('refund', 'refundable', 'return'),
    'wapsi': ('refund', 'refundable', 'return'),
    'din': ('day', 'days'),
    'mahina': ('month', 'months'),
    'mahine': ('month', 'months'),
    'saal': ('year', 'years'),
    'saalon': ('year', 'years'),
    'avadhi': ('period', 'duration', 'term'),
    'samay': ('period', 'time', 'notice'),
    'tareekh': ('date', 'due date'),
    'khatam': ('terminate', 'termination', 'end'),
    'radd': ('cancel', 'cancellation', 'terminate'),
    'nikal': ('terminate', 'evict', 'vacate'),
    'chhutti': ('leave', 'holiday'),
    'tankhwa': ('salary', 'compensation', 'pay'),
    'vetan': ('salary', 'compensation', 'wages'),
    'bhugtan': ('payment', 'pay', 'payable'),
    'raashi': ('amount', 'sum', 'payment'),
    'jurmana': ('penalty', 'fine', 'late fee'),
    'deri': ('late', 'delay', 'overdue'),
    'vyaj': ('interest', 'rate'),
    'byaj': ('interest', 'rate'),
    'karz': ('loan', 'principal', 'debt'),
    'udhar': ('loan', 'advance'),
    'gopniya': ('confidential', 'confidentiality'),
    'gupt': ('confidential', 'secret'),
    'bhed': ('confidential', 'disclose'),
    'marammat': ('maintenance', 'repair'),
    'malik': ('landlord', 'lessor', 'owner'),
    'malikana': ('ownership', 'title', 'intellectual property'),
    'kirayedar': ('tenant', 'lessee'),
    'jimmedari': ('liability', 'indemnity', 'responsibility'),
    'nuksan': ('damages', 'loss', 'liability'),
    'laabh': ('profit', 'benefit'),
    'hissa': ('share', 'percentage', 'contribution'),
    'adhikar': ('right', 'rights'),
    'shart': ('clause', 'term', 'condition'),
    'shartein': ('terms', 'conditions', 'clauses'),
    'samjhauta': ('agreement', 'contract'),
    'paksh': ('party', 'parties'),
    'adalat': ('court', 'courts', 'jurisdiction'),
    'mukadma': ('dispute', 'litigation', 'arbitration'),
    'badlav': ('amend', 'amendment', 'modify'),
    'lockin': ('lock-in', 'minimum', 'stay'),
    'kitna': ('amount', 'sum', 'fee'),
    'kab': ('when', 'date', 'period', 'notice'),
    'kya': ('what',),
    'nahi': ('not', 'fail', 'default'),
    'diya': ('paid', 'pay'),
    'hoga': ('consequence', 'liable', 'shall'),
}

STOPWORDS = {
    'the', 'is', 'in', 'of', 'to', 'a', 'an', 'and', 'or', 'for', 'on', 'at', 'by', 'with',
    'this', 'that', 'it', 'be', 'are', 'was', 'were', 'how', 'much', 'what', 'when', 'where',
    'can', 'will', 'do', 'does', 'mein', 'hai', 'ka', 'ki', 'ke', 'ko', 'se', 'par', 'toh',
    'agar', 'tak', 'nahi', 'kiya', 'hota', 'hua', 'yeh', 'woh', 'apna', 'hum', 'mera',
}

CURRENCY_AMOUNT_RE = re.compile(
    r'(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*([\d,]+(?:\.\d{1,2})?)',
    re.IGNORECASE,
)
PERCENT_RE = re.compile(r'(\d+(?:\.\d{1,2})?)\s*%')
DURATION_RE = re.compile(
    r'\b(\d+)\s*(?:-\s*)?(days?|months?|years?|din|mahin[ae]|saal)\b',
    re.IGNORECASE,
)

NUMBER_WORD_MAP: dict[str, str] = {
    '1': 'one',
    '2': 'two',
    '3': 'three',
    '4': 'four',
    '5': 'five',
    '6': 'six',
    '7': 'seven',
    '10': 'ten',
    '12': 'twelve',
    '15': 'fifteen',
    '21': 'twenty one',
    '30': 'thirty',
    '45': 'forty five',
    '60': 'sixty',
    '90': 'ninety',
}


def _expand_query_terms(question: str) -> set[str]:
    """Tokenize and expand Hinglish/informal legal query terms for lexical reranking."""
    tokens = re.findall(r'[a-z0-9\u0900-\u097f]+', (question or '').lower())
    expanded: set[str] = set()
    for tok in tokens:
        if len(tok) <= 1:
            continue
        if tok not in STOPWORDS:
            expanded.add(tok)
        for eng in HINGLISH_TERM_MAP.get(tok, ()):
            for part in eng.split():
                if part not in STOPWORDS:
                    expanded.add(part)
    return expanded


def _lexical_overlap_score(query_terms: set[str], chunk_text: str) -> float:
    """Compute lightweight 0-1 lexical recall score boosting exact legal terms & numbers."""
    if not query_terms:
        return 0.0
    chunk_tokens = set(re.findall(r'[a-z0-9\u0900-\u097f]+', (chunk_text or '').lower()))
    if not chunk_tokens:
        return 0.0
    hits = sum(1 for tok in query_terms if tok in chunk_tokens)
    return hits / len(query_terms)


def _has_unsupported_numeric_claims(answer_text: str, retrieved_chunks: list[dict[str, Any]]) -> bool:
    """Detect currency amounts, percentages, or durations in the answer absent from retrieved chunks."""
    if not answer_text:
        return False
    combined_source = ' '.join(item.get('chunk_text', '') for item in retrieved_chunks).replace(',', '')
    norm_source = combined_source.lower()
    norm_words_source = _normalize_for_match(combined_source)

    for match in CURRENCY_AMOUNT_RE.findall(answer_text):
        cleaned = match.replace(',', '').strip()
        if cleaned and cleaned not in norm_source:
            return True

    for match in PERCENT_RE.findall(answer_text):
        cleaned = match.strip()
        if cleaned and cleaned not in norm_source:
            return True

    for num_str, _unit in DURATION_RE.findall(answer_text):
        cleaned = num_str.strip()
        if not cleaned:
            continue
        if cleaned in norm_source:
            continue
        spelled = NUMBER_WORD_MAP.get(cleaned)
        if spelled and spelled in norm_words_source:
            continue
        return True

    return False


class ChatbotValidationError(Exception):
    """Raised when a chatbot request or document state is invalid for RAG QA."""

    def __init__(self, message: str, field: str = 'detail', http_status: int = 400):
        super().__init__(message)
        self.message = message
        self.field = field
        self.http_status = http_status


def _normalize_for_match(text: str) -> str:
    cleaned = re.sub(r'[^a-z0-9\u0900-\u097f\s]+', ' ', (text or '').lower())
    return re.sub(r'\s+', ' ', cleaned).strip()


def _extract_numeric_tokens(text: str) -> set[str]:
    compact = re.sub(r'(?<=\d),(?=\d)', '', text or '')
    return set(re.findall(r'\d+(?:\.\d+)?', compact))


def _excerpt_exists_in_chunk(excerpt: str, chunk_text: str) -> bool:
    norm_excerpt = _normalize_for_match(excerpt)
    norm_chunk = _normalize_for_match(chunk_text)
    if not norm_excerpt or not norm_chunk:
        return False
    if norm_excerpt in norm_chunk:
        return True

    # Reject excerpts whose numeric values do not appear in the source chunk
    excerpt_nums = _extract_numeric_tokens(excerpt)
    if excerpt_nums and not excerpt_nums.issubset(_extract_numeric_tokens(chunk_text)):
        return False

    ev_tokens = norm_excerpt.split()
    chunk_tokens = norm_chunk.split()
    excerpt_content = [tok for tok in ev_tokens if len(tok) > 2]
    if len(excerpt_content) < 4:
        return False
    chunk_token_set = set(chunk_tokens)
    overlap = sum(1 for tok in excerpt_content if tok in chunk_token_set) / len(excerpt_content)
    if overlap < 0.85:
        return False

    if len(ev_tokens) >= 5:
        ev_bigrams = {(ev_tokens[i], ev_tokens[i + 1]) for i in range(len(ev_tokens) - 1)}
        chunk_bigrams = {(chunk_tokens[i], chunk_tokens[i + 1]) for i in range(len(chunk_tokens) - 1)}
        if ev_bigrams and (len(ev_bigrams & chunk_bigrams) / len(ev_bigrams)) < 0.65:
            return False

    return True


def _clean_snippet(text: str, max_chars: int = MAX_EXCERPT_CHARS) -> str:
    compact = re.sub(r'\s+', ' ', (text or '').strip())
    if len(compact) <= max_chars:
        return compact
    cut = compact[:max_chars].rsplit(' ', 1)[0].strip()
    return f'{cut}...' if cut else compact[:max_chars]


def _get_embedding_config() -> tuple[str, str, int | None, int, str]:
    api_key = (getattr(settings, 'GEMINI_API_KEY', '') or '').strip()
    model = (getattr(settings, 'GEMINI_EMBEDDING_MODEL', '') or DEFAULT_EMBEDDING_MODEL).strip()
    dims_raw = getattr(settings, 'GEMINI_EMBEDDING_DIMENSIONS', DEFAULT_EMBEDDING_DIMENSIONS)
    dims = int(dims_raw) if dims_raw else None
    timeout = int(getattr(settings, 'GEMINI_TIMEOUT_SECONDS', DEFAULT_TIMEOUT_SECONDS))
    base_url = (getattr(settings, 'GEMINI_API_BASE_URL', '') or DEFAULT_GEMINI_API_BASE_URL).rstrip('/')
    return api_key, model, dims, timeout, base_url


def validate_document_for_chat(document: Document) -> None:
    """Ensure the document has completed extraction and usable text before RAG QA."""
    if document.extraction_status == Document.ExtractionStatus.OCR_REQUIRED:
        raise ChatbotValidationError(
            'This document appears to be a scanned or image-only PDF requiring OCR. '
            'Chatbot Q&A requires extractable text.',
            field='document_id',
        )
    if document.extraction_status == Document.ExtractionStatus.FAILED:
        raise ChatbotValidationError(
            'Text extraction failed for this document. Please upload a readable PDF, DOCX, or TXT file.',
            field='document_id',
        )
    if document.extraction_status != Document.ExtractionStatus.COMPLETED:
        raise ChatbotValidationError(
            f'Document text extraction is not complete (status: {document.extraction_status}). '
            'Please wait until extraction finishes.',
            field='document_id',
        )
    raw_text = (document.extracted_text or '').replace('\x00', '').strip()
    if not raw_text:
        raise ChatbotValidationError(
            'This document has no extracted text available for chatbot Q&A.',
            field='document_id',
        )


def _split_segment_into_chunks(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[str]:
    """Split a single page's text into overlapping chunks without breaking sentences mid-clause."""
    cleaned = (text or '').replace('\x00', '').strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    units = [u.strip() for u in SENTENCE_SPLIT_RE.split(cleaned) if u.strip()]
    if not units:
        units = [cleaned]

    chunks: list[str] = []
    current_parts: list[str] = []
    current_len = 0

    for unit in units:
        # Handle a single unusually long sentence/block gracefully by slicing on word boundaries.
        if len(unit) > chunk_size:
            if current_parts:
                chunks.append(' '.join(current_parts).strip())
                current_parts = []
                current_len = 0
            start = 0
            while start < len(unit):
                end = min(start + chunk_size, len(unit))
                if end < len(unit):
                    space_idx = unit.rfind(' ', start, end)
                    if space_idx > start + chunk_size // 2:
                        end = space_idx
                piece = unit[start:end].strip()
                if piece:
                    chunks.append(piece)
                if end >= len(unit):
                    break
                start = max(start + 1, end - chunk_overlap)
            continue

        added_len = len(unit) + (1 if current_parts else 0)
        if current_parts and current_len + added_len > chunk_size:
            chunk_str = ' '.join(current_parts).strip()
            if chunk_str:
                chunks.append(chunk_str)

            # Build overlap from trailing units of the previous chunk.
            overlap_parts: list[str] = []
            overlap_len = 0
            for prev_unit in reversed(current_parts):
                extra = len(prev_unit) + (1 if overlap_parts else 0)
                if overlap_len + extra > chunk_overlap and overlap_parts:
                    break
                overlap_parts.insert(0, prev_unit)
                overlap_len += extra
            current_parts = overlap_parts
            current_len = overlap_len

        current_parts.append(unit)
        current_len += len(unit) + (1 if len(current_parts) > 1 else 0)

    if current_parts:
        final_chunk = ' '.join(current_parts).strip()
        if final_chunk:
            chunks.append(final_chunk)

    return chunks


def chunk_document_text(document: Document) -> list[dict[str, Any]]:
    """Chunk extracted document text while strictly preserving explicit page numbers."""
    raw_text = (document.extracted_text or '').replace('\x00', '').strip()
    if not raw_text:
        return []

    chunk_size = int(getattr(settings, 'CHATBOT_CHUNK_SIZE', DEFAULT_CHUNK_SIZE))
    chunk_overlap = int(getattr(settings, 'CHATBOT_CHUNK_OVERLAP', DEFAULT_CHUNK_OVERLAP))
    chunk_overlap = min(chunk_overlap, max(0, chunk_size // 2))

    has_explicit_pages = bool(PAGE_MARKER_PATTERN.search(raw_text))
    result: list[dict[str, Any]] = []
    chunk_index = 0

    if has_explicit_pages:
        pages = split_text_into_pages(raw_text, document.page_count or 1)
        for page_info in pages:
            page_num = int(page_info['page'])
            page_text = (page_info.get('text') or '').strip()
            if not page_text:
                continue
            for piece in _split_segment_into_chunks(page_text, chunk_size, chunk_overlap):
                result.append({
                    'chunk_index': chunk_index,
                    'page_number': page_num,
                    'chunk_text': piece,
                })
                chunk_index += 1
    else:
        for piece in _split_segment_into_chunks(raw_text, chunk_size, chunk_overlap):
            result.append({
                'chunk_index': chunk_index,
                'page_number': None,
                'chunk_text': piece,
            })
            chunk_index += 1

    return result


def generate_embedding(text: str, task_type: str = 'RETRIEVAL_DOCUMENT') -> tuple[list[float], str]:
    """Generate a semantic embedding vector via the verified Google Gemini embedding API."""
    api_key, model, dims, timeout, base_url = _get_embedding_config()
    if not api_key:
        raise AIProviderError(
            'AI chatbot service is not configured. Please set GEMINI_API_KEY in the backend .env file.',
            code='missing_api_key',
            http_status=503,
        )

    endpoint = f'{base_url}/models/{model}:embedContent'
    body: dict[str, Any] = {
        'model': f'models/{model}',
        'content': {'parts': [{'text': text}]},
        'taskType': task_type,
    }
    if dims:
        body['outputDimensionality'] = dims

    req = urllib.request.Request(
        endpoint,
        data=json.dumps(body).encode('utf-8'),
        headers={
            'Content-Type': 'application/json',
            'x-goog-api-key': api_key,
        },
        method='POST',
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            raw_body = response.read().decode('utf-8', errors='replace')
    except urllib.error.HTTPError as exc:
        logger.warning('Gemini embedding HTTP error status=%s model=%s', exc.code, model)
        if exc.code in (401, 403):
            raise AIProviderError(
                'AI provider authentication failed while generating embeddings.',
                code='provider_auth_error',
                http_status=502,
            ) from exc
        if exc.code == 429:
            raise AIProviderError(
                'AI embedding rate limit or quota exceeded. Please try again later.',
                code='rate_limited',
                http_status=429,
            ) from exc
        if exc.code == 404:
            raise AIProviderError(
                f'Configured Gemini embedding model "{model}" was not found or is unavailable.',
                code='model_not_found',
                http_status=502,
            ) from exc
        raise AIProviderError(
            'AI embedding service failed to process the request.',
            code='embedding_error',
            http_status=502,
        ) from exc
    except (TimeoutError, socket.timeout) as exc:
        logger.warning('Gemini embedding request timed out model=%s timeout=%ss', model, timeout)
        raise AIProviderError(
            'Embedding generation timed out. Please try again shortly.',
            code='provider_timeout',
            http_status=504,
        ) from exc
    except urllib.error.URLError as exc:
        logger.warning('Gemini embedding network error model=%s reason=%s', model, type(exc.reason).__name__)
        raise AIProviderError(
            'Unable to reach the AI embedding service. Please check connectivity and try again.',
            code='network_error',
            http_status=503,
        ) from exc

    try:
        payload = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise AIProviderError(
            'AI embedding service returned an unreadable response.',
            code='invalid_envelope',
            http_status=502,
        ) from exc

    values = (payload.get('embedding') or {}).get('values')
    if not isinstance(values, list) or not values:
        raise AIProviderError(
            'AI embedding service returned an empty vector.',
            code='empty_embedding',
            http_status=502,
        )

    return [float(v) for v in values], model


def ensure_document_chunks_indexed(document: Document) -> list[DocumentChunk]:
    """Return existing valid embedded chunks, or chunk and embed the document once."""
    _, active_model, _, _, _ = _get_embedding_config()

    existing = list(DocumentChunk.objects.filter(document=document).order_by('chunk_index'))
    if existing and all(
        bool(chunk.embedding) and chunk.embedding_model == active_model
        for chunk in existing
    ):
        return existing

    # Regenerate chunks and embeddings only when missing or embedding model changed.
    prepared = chunk_document_text(document)
    if not prepared:
        raise ChatbotValidationError(
            'This document does not contain enough extractable text to index for Q&A.',
            field='document_id',
        )

    chunk_objects: list[DocumentChunk] = []
    for item in prepared:
        vector, model_used = generate_embedding(
            item['chunk_text'],
            task_type='RETRIEVAL_DOCUMENT',
        )
        chunk_objects.append(
            DocumentChunk(
                document=document,
                chunk_text=item['chunk_text'],
                page_number=item['page_number'],
                chunk_index=item['chunk_index'],
                embedding=vector,
                embedding_model=model_used,
            )
        )

    with transaction.atomic():
        DocumentChunk.objects.filter(document=document).delete()
        DocumentChunk.objects.bulk_create(chunk_objects)

    logger.info(
        'Indexed document chunks document_id=%s count=%s model=%s',
        document.pk,
        len(chunk_objects),
        active_model,
    )
    return list(DocumentChunk.objects.filter(document=document).order_by('chunk_index'))


def _cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    norm_a = float(np.linalg.norm(vec_a))
    norm_b = float(np.linalg.norm(vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return float(np.dot(vec_a, vec_b) / (norm_a * norm_b))


def retrieve_relevant_chunks(
    document: Document,
    question: str,
    *,
    top_k: int | None = None,
    min_similarity: float | None = None,
) -> list[dict[str, Any]]:
    """Embed the user query and retrieve top-k semantically similar chunks via cosine similarity."""
    k = int(top_k if top_k is not None else getattr(settings, 'CHATBOT_TOP_K', DEFAULT_TOP_K))
    threshold = float(
        min_similarity
        if min_similarity is not None
        else getattr(settings, 'CHATBOT_MIN_SIMILARITY', DEFAULT_MIN_SIMILARITY)
    )
    hybrid_alpha = float(getattr(settings, 'CHATBOT_HYBRID_ALPHA', 0.75))
    hybrid_alpha = max(0.0, min(1.0, hybrid_alpha))

    chunks = ensure_document_chunks_indexed(document)
    if not chunks:
        return []

    query_vector, _ = generate_embedding(question, task_type='RETRIEVAL_QUERY')
    q_arr = np.asarray(query_vector, dtype=np.float32)
    query_terms = _expand_query_terms(question)

    scored: list[dict[str, Any]] = []
    for chunk in chunks:
        if not chunk.embedding or len(chunk.embedding) != len(query_vector):
            continue
        c_arr = np.asarray(chunk.embedding, dtype=np.float32)
        similarity = _cosine_similarity(q_arr, c_arr)
        lexical = _lexical_overlap_score(query_terms, chunk.chunk_text)
        hybrid_score = (hybrid_alpha * similarity) + ((1.0 - hybrid_alpha) * lexical)
        if similarity >= threshold or (lexical >= 0.5 and similarity >= max(0.15, threshold * 0.6)):
            scored.append({
                'chunk_id': chunk.pk,
                'chunk_index': chunk.chunk_index,
                'page_number': chunk.page_number,
                'chunk_text': chunk.chunk_text,
                'similarity': similarity,
                'lexical_score': round(lexical, 4),
                'hybrid_score': round(hybrid_score, 4),
            })

    scored.sort(key=lambda item: item['hybrid_score'], reverse=True)
    return scored[:k]


def _verify_and_build_sources(
    document: Document,
    raw_payload: dict[str, Any],
    retrieved_chunks: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Strictly verify AI-referenced sources against actual retrieved DocumentChunk rows."""
    chunk_map = {item['chunk_index']: item for item in retrieved_chunks}
    document_name = document.original_filename or document.title
    doc_meta = document.extraction_metadata if isinstance(document.extraction_metadata, dict) else {}
    low_conf_pages = {
        int(p) for p in (doc_meta.get('low_confidence_pages') or []) if str(p).isdigit()
    }

    verified_sources: list[dict[str, Any]] = []
    seen_indices: set[int] = set()

    raw_sources = raw_payload.get('sources')
    if isinstance(raw_sources, list):
        for entry in raw_sources:
            if not isinstance(entry, dict):
                continue
            try:
                idx = int(entry.get('chunk_index'))
            except (TypeError, ValueError):
                continue
            if idx not in chunk_map or idx in seen_indices:
                continue

            chunk = chunk_map[idx]
            candidate_excerpt = str(entry.get('excerpt') or '').strip()
            excerpt_verified = bool(
                candidate_excerpt and _excerpt_exists_in_chunk(candidate_excerpt, chunk['chunk_text'])
            )
            if excerpt_verified:
                excerpt = candidate_excerpt[:MAX_EXCERPT_CHARS]
            else:
                excerpt = _clean_snippet(chunk['chunk_text'])

            source_item: dict[str, Any] = {
                'document_id': document.pk,
                'document_name': document_name,
                'page_number': chunk['page_number'],
                'excerpt': excerpt,
                'excerpt_verified': excerpt_verified,
            }
            if chunk['page_number'] in low_conf_pages:
                source_item['ocr_warning'] = (
                    f"Page {chunk['page_number']} was extracted via low-confidence OCR; "
                    'verify this excerpt manually against the original scan.'
                )
            verified_sources.append(source_item)
            seen_indices.add(idx)

    # If the model listed used_chunk_indices without a matching entry in sources, include them cleanly.
    used_indices = raw_payload.get('used_chunk_indices')
    if isinstance(used_indices, list):
        for raw_idx in used_indices:
            try:
                idx = int(raw_idx)
            except (TypeError, ValueError):
                continue
            if idx not in chunk_map or idx in seen_indices:
                continue
            chunk = chunk_map[idx]
            fallback_source: dict[str, Any] = {
                'document_id': document.pk,
                'document_name': document_name,
                'page_number': chunk['page_number'],
                'excerpt': _clean_snippet(chunk['chunk_text']),
                'excerpt_verified': True,
            }
            if chunk['page_number'] in low_conf_pages:
                fallback_source['ocr_warning'] = (
                    f"Page {chunk['page_number']} was extracted via low-confidence OCR; "
                    'verify this excerpt manually against the original scan.'
                )
            verified_sources.append(fallback_source)
            seen_indices.add(idx)

    return verified_sources


def _build_conversation_title(question: str) -> str:
    compact = re.sub(r'\s+', ' ', (question or '').strip())
    if len(compact) <= 60:
        return compact or 'New Conversation'
    return compact[:57].rsplit(' ', 1)[0].strip() + '...'


def run_rag_chat_turn(conversation: Conversation, question: str) -> dict[str, Any]:
    """Execute the full RAG workflow for one user question and persist both messages."""
    clean_question = (question or '').strip()
    if not clean_question:
        raise ChatbotValidationError('Please enter a non-empty question.', field='question')

    document = conversation.document
    validate_document_for_chat(document)

    retrieved_chunks = retrieve_relevant_chunks(document, clean_question)

    # Gather brief recent history BEFORE saving the current question.
    recent_messages = list(
        conversation.messages.order_by('-created_at', '-id')[:MAX_HISTORY_TURNS]
    )
    recent_messages.reverse()
    history = [{'role': m.role, 'content': m.content} for m in recent_messages]

    if not retrieved_chunks:
        answer_text = INSUFFICIENT_EVIDENCE_MESSAGE
        verified_sources: list[dict[str, Any]] = []
        sufficient_evidence = False
        model_used = ''
    else:
        prompt = build_rag_prompt(
            document_title=document.original_filename or document.title,
            retrieved_chunks=retrieved_chunks,
            history=history,
            question=clean_question,
        )
        raw_payload, model_used = call_gemini_api(
            prompt=prompt,
            system_instruction=CHATBOT_SYSTEM_INSTRUCTION,
            response_schema=CHATBOT_RESPONSE_SCHEMA,
        )
        sufficient_evidence = bool(raw_payload.get('sufficient_evidence', False))
        raw_answer = str(raw_payload.get('answer') or '').strip()

        if not sufficient_evidence or not raw_answer:
            answer_text = INSUFFICIENT_EVIDENCE_MESSAGE
            verified_sources = []
            sufficient_evidence = False
        elif _has_unsupported_numeric_claims(raw_answer, retrieved_chunks):
            logger.warning(
                'Blocked answer with unsupported currency/percentage claim conversation_id=%s',
                conversation.pk,
            )
            answer_text = INSUFFICIENT_EVIDENCE_MESSAGE
            verified_sources = []
            sufficient_evidence = False
        else:
            answer_text = raw_answer
            verified_sources = _verify_and_build_sources(document, raw_payload, retrieved_chunks)

    with transaction.atomic():
        user_msg = ChatMessage.objects.create(
            conversation=conversation,
            role=ChatMessage.Role.USER,
            content=clean_question,
            sources=[],
        )
        assistant_msg = ChatMessage.objects.create(
            conversation=conversation,
            role=ChatMessage.Role.ASSISTANT,
            content=answer_text,
            sources=verified_sources,
        )

        # Auto-title a fresh default conversation from the first user question.
        update_fields = ['updated_at']
        if conversation.title in ('', 'New Conversation') and not history:
            conversation.title = _build_conversation_title(clean_question)
            update_fields.append('title')
        conversation.save(update_fields=update_fields)

    logger.info(
        'RAG turn completed conversation_id=%s document_id=%s user_id=%s chunks=%s sources=%s sufficient=%s',
        conversation.pk,
        document.pk,
        conversation.user_id,
        len(retrieved_chunks),
        len(verified_sources),
        sufficient_evidence,
    )

    return {
        'conversation_id': conversation.pk,
        'conversation_title': conversation.title,
        'answer': answer_text,
        'sources': verified_sources,
        'sufficient_evidence': sufficient_evidence,
        'retrieval_mode': RETRIEVAL_MODE,
        'disclaimer': CHATBOT_LEGAL_DISCLAIMER,
        'model': model_used,
        'user_message': user_msg,
        'assistant_message': assistant_msg,
    }
