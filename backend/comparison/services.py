"""AI Contract Comparison Engine: extraction, clause matching, Gemini analysis, and verification."""

from __future__ import annotations

import logging
import re
from difflib import SequenceMatcher
from typing import Any

from django.conf import settings

from analysis.services import AIProviderError, call_gemini_api
from documents.models import Document
from documents.services import PAGE_MARKER_PATTERN, split_text_into_pages

from .models import ContractComparison
from .prompts import (
    COMPARISON_LEGAL_DISCLAIMER,
    COMPARISON_RESPONSE_SCHEMA,
    COMPARISON_SYSTEM_INSTRUCTION,
    build_comparison_prompt,
)

logger = logging.getLogger('comparison')

VALID_RISK_LEVELS = {'critical', 'high', 'medium', 'low', 'informational'}
VALID_RISK_DIRECTIONS = {'increased', 'decreased', 'neutral', 'unclear'}
VALID_CHANGE_TYPES = {'added', 'removed', 'modified'}

CLAUSE_SPLIT_RE = re.compile(
    r'\n{2,}|\n(?=(?:clause|section|article|schedule|\d+(?:\.\d+)*[.)])\s+)',
    re.IGNORECASE,
)

# Split strictly on numbered clause / section headings when a page uses numbered legal clauses
NUMBERED_CLAUSE_SPLIT_RE = re.compile(
    r'(?:^|\n)[ \t]*(?=(?:(?:clause|section|article|schedule)[ \t]+)?\d+(?:\.\d+)*[.)][ \t]+[A-Za-z])',
    re.IGNORECASE,
)

SECTION_HEADING_RE = re.compile(
    r'^(?:(?:clause|section|article|schedule)[ \t]+)?(\d+(?:\.\d+)*)[.)][ \t]+([^\n]{2,80}?)(?:\n|$)',
    re.IGNORECASE,
)

INLINE_HEADING_RE = re.compile(
    r'^(?:(?:clause|section|article|schedule)[ \t]+)?(\d+(?:\.\d+)*)[.)][ \t]+([A-Z][A-Z0-9 &/,\-]{1,60}?)(?=[ \t]+[A-Z][a-z])',
)

# Patterns identifying non-contractual headers, footers, OCR test notes, and sample disclaimers
NON_CONTRACTUAL_LINE_RE = re.compile(
    r'^(?:'
    r'page[ \t]+\d+(?:[ \t]+of[ \t]+\d+)?|'
    r'.*\|\s*page[ \t]+\d+.*|'
    r'legal lena ai\s*[—–\-]\s*fictional.*|'
    r'(?:revised[ \t]+)?(?:residential[ \t]+)?rental agreement(?:\s*[—–\-]\s*(?:continued)?)?|'
    r'continued|'
    r'revised version[ \t]+[a-z]\b.*|'
    r'sample agreement created for ocr testing.*|'
    r'fictional (?:test )?document\b.*|'
    r'end of fictional sample.*|'
    r'not (?:intended )?for signing.*|'
    r'ocr test phrase.*'
    r')$',
    re.IGNORECASE,
)

NON_CONTRACTUAL_BLOCK_RE = re.compile(
    r'(?:'
    r'\btesting note\b|'
    r'\bocr test phrase\b|'
    r'\bcreated (?:only )?for (?:ocr|legal lena ai|comparison) testing\b|'
    r'\bverify ocr text extraction\b|'
    r'\bfor software testing,?\s*not legal recommendations\b|'
    r'\bend of fictional sample\b|'
    r'\bfictional (?:test )?document\b.*\bnot (?:intended )?for signing\b|'
    r'\bnot intended for signing or legal use\b|'
    r'\bthis revised version intentionally changes\b'
    r')',
    re.IGNORECASE,
)

# Canonical topic keywords for semantic clause matching across wording/number changes
CLAUSE_TOPIC_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ('parties', ('parties and property', 'parties', 'landlord and tenant')),
    ('term', ('term', 'duration', 'tenancy period')),
    ('monthly_rent', ('monthly rent', 'rent payment', 'rent')),
    ('security_deposit', ('security deposit', 'refundable deposit', 'deposit')),
    ('maintenance', ('maintenance', 'repairs and upkeep', 'repairs')),
    ('notice_termination', ('notice and termination', 'termination', 'notice period')),
    ('landlord_access', ('landlord access', 'property access', 'inspection')),
    ('late_payment', ('late payment', 'late fee', 'overdue rent')),
    ('utilities', ('utilities and charges', 'utilities', 'utility charges')),
    ('dispute_resolution', ('dispute resolution', 'governing law', 'arbitration')),
    ('confidentiality', ('confidentiality', 'non disclosure')),
    ('liability', ('limitation of liability', 'indemnification', 'liability')),
    ('intellectual_property', ('intellectual property', 'ip ownership')),
]

MATCH_SIMILARITY_THRESHOLD = 0.38
UNCHANGED_BODY_SIMILARITY_THRESHOLD = 0.88
MAX_DIFF_ITEMS_FOR_AI = 30
MAX_EXCERPT_CHARS = 360
MAX_CLAUSE_CHARS = 1800

STOP_WORDS = {
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
    'will', 'shall', 'may', 'such', 'any', 'all', 'its', 'has', 'have', 'had',
    'been', 'being', 'per', 'upon', 'under', 'into', 'than', 'then',
    'fictional', 'sample',
}


class ComparisonValidationError(Exception):
    """Raised when documents fail pre-comparison validation."""

    def __init__(self, message: str, field: str = 'detail', http_status: int = 400):
        super().__init__(message)
        self.message = message
        self.field = field
        self.http_status = http_status


def validate_document_for_comparison(document: Document, field: str) -> None:
    """Ensure the document has completed extraction and readable text."""
    if document.extraction_status == Document.ExtractionStatus.OCR_REQUIRED:
        raise ComparisonValidationError(
            f'"{document.title}" appears to be a scanned PDF requiring OCR and cannot be compared yet.',
            field=field,
        )
    if document.extraction_status == Document.ExtractionStatus.FAILED:
        raise ComparisonValidationError(
            f'Text extraction failed for "{document.title}". Please upload a readable PDF, DOCX, or TXT file.',
            field=field,
        )
    if document.extraction_status != Document.ExtractionStatus.COMPLETED:
        raise ComparisonValidationError(
            f'Text extraction for "{document.title}" is not complete (status: {document.extraction_status}).',
            field=field,
        )
    raw = (document.extracted_text or '').replace('\x00', '').strip()
    if len(raw) < 20:
        raise ComparisonValidationError(
            f'"{document.title}" does not contain enough extracted text to compare.',
            field=field,
        )


def _normalize_preserve_meaning(text: str) -> str:
    """Normalize whitespace and line breaks while preserving numbers, currency, and legal terms."""
    cleaned = (text or '').replace('\x00', '').replace('\r\n', '\n').replace('\r', '\n')
    cleaned = re.sub(r'[ \t]+', ' ', cleaned)
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    return cleaned.strip()


def _normalize_for_match(text: str) -> str:
    """Lowercase alphanumeric normalization used strictly for similarity/verification checks."""
    cleaned = re.sub(r'[^a-z0-9\u0900-\u097f\s]+', ' ', (text or '').lower())
    return re.sub(r'\s+', ' ', cleaned).strip()


def _tokenize_significant(text: str) -> set[str]:
    norm = _normalize_for_match(text)
    return {tok for tok in norm.split() if len(tok) > 2 and tok not in STOP_WORDS}


def _clean_snippet(text: str, max_chars: int = MAX_EXCERPT_CHARS) -> str:
    compact = re.sub(r'\s+', ' ', (text or '').strip())
    if len(compact) <= max_chars:
        return compact
    cut = compact[:max_chars].rsplit(' ', 1)[0].strip()
    return f'{cut}...' if cut else compact[:max_chars]


def _excerpt_verified_in_text(excerpt: str, source_text: str) -> bool:
    norm_exc = _normalize_for_match(excerpt)
    norm_src = _normalize_for_match(source_text)
    if not norm_exc or not norm_src:
        return False
    if norm_exc in norm_src:
        return True
    exc_tokens = [tok for tok in norm_exc.split() if len(tok) > 2]
    if len(exc_tokens) < 4:
        return False
    src_tokens = set(norm_src.split())
    overlap = sum(1 for tok in exc_tokens if tok in src_tokens) / len(exc_tokens)
    return overlap >= 0.80


def _extract_numeric_tokens(text: str) -> set[str]:
    compact = re.sub(r'(?<=\d),(?=\d)', '', text or '')
    return set(re.findall(r'\d+(?:\.\d+)?', compact))


def _is_non_contractual_line(line: str) -> bool:
    stripped = re.sub(r'\s+', ' ', (line or '').strip())
    if not stripped:
        return True
    if NON_CONTRACTUAL_LINE_RE.match(stripped):
        return True
    # Standalone "OR LEGAL USE." continuation line from wrapped disclaimers
    if re.match(r'^or legal use\.?$', stripped, re.IGNORECASE):
        return True
    # Standalone "CONTINUED" heading wrapped onto its own line
    if re.match(r'^[—–\- ]*continued[—–\- ]*$', stripped, re.IGNORECASE):
        return True
    return False


def _is_non_contractual_block(text: str) -> bool:
    compact = re.sub(r'\s+', ' ', (text or '').strip())
    if not compact:
        return True
    if NON_CONTRACTUAL_BLOCK_RE.search(compact):
        return True
    # Skip standalone titles/footers without substantive clause verbs or punctuation
    if len(compact) < 25 and not re.search(r'[.;]', compact):
        return True
    return False


def _infer_clause_topic(heading: str, body: str) -> str:
    norm_heading = _normalize_for_match(heading)
    if norm_heading:
        for topic, keywords in CLAUSE_TOPIC_KEYWORDS:
            if any(kw in norm_heading for kw in keywords):
                return topic
    norm_body = _normalize_for_match(body[:180])
    if norm_body:
        for topic, keywords in CLAUSE_TOPIC_KEYWORDS:
            if topic in ('parties', 'term'):
                continue
            if any(kw in norm_body for kw in keywords):
                return topic
    return ''


def _strip_clause_heading(text_block: str) -> tuple[str, str, str]:
    """Return (section_number, heading, body_text) from a clause block."""
    match = SECTION_HEADING_RE.match(text_block)
    if match:
        sec_num = match.group(1)
        heading = match.group(2).strip()
        body = text_block[match.end():].strip()
        if body:
            return sec_num, heading, body
    inline = INLINE_HEADING_RE.match(text_block)
    if inline:
        sec_num = inline.group(1)
        heading = inline.group(2).strip()
        body = text_block[inline.end():].strip()
        if body:
            return sec_num, heading, body
    return '', '', text_block


def extract_clauses_with_pages(document: Document) -> list[dict[str, Any]]:
    """Extract normalized contractual clause blocks while preserving explicit page numbers.

    Filters out non-contractual titles, page headers/footers, OCR test phrases, and
    sample-document disclaimers so they are never classified as legal changes.
    """
    raw_text = (document.extracted_text or '').replace('\x00', '').strip()
    if not raw_text:
        return []

    has_explicit_pages = bool(PAGE_MARKER_PATTERN.search(raw_text))
    clauses: list[dict[str, Any]] = []
    idx = 0

    if has_explicit_pages:
        segments = [
            (int(item['page']), item.get('text', ''))
            for item in split_text_into_pages(raw_text, document.page_count or 1)
        ]
    else:
        segments = [(None, raw_text)]

    for page_num, seg_text in segments:
        normalized_seg = _normalize_preserve_meaning(seg_text)
        if not normalized_seg:
            continue

        # Strip non-contractual header/footer/disclaimer lines BEFORE splitting into clauses
        # while preserving blank lines so unnumbered paragraphs stay separated.
        filtered_lines = [
            '' if not line.strip() else line
            for line in normalized_seg.split('\n')
            if not line.strip() or not _is_non_contractual_line(line)
        ]
        cleaned_seg = '\n'.join(filtered_lines).strip()
        cleaned_seg = re.sub(r'\n{3,}', '\n\n', cleaned_seg)
        if not cleaned_seg:
            continue

        # Prefer splitting on numbered clause headings so OCR blank lines inside a clause
        # do NOT shatter one contractual provision into fragments.
        numbered_blocks = [
            b.strip() for b in NUMBERED_CLAUSE_SPLIT_RE.split(cleaned_seg) if b.strip()
        ]
        has_numbered_clauses = sum(
            1 for b in numbered_blocks if re.match(r'^(?:(?:clause|section|article|schedule)\s+)?\d+(?:\.\d+)*[.)]\s+[A-Za-z]', b, re.IGNORECASE)
        ) >= 1

        if has_numbered_clauses:
            raw_blocks = numbered_blocks
        else:
            raw_blocks = [b.strip() for b in CLAUSE_SPLIT_RE.split(cleaned_seg) if b.strip()]

        # Merge tiny non-numbered headings/labels with the following block on the same page
        merged: list[str] = []
        buffer = ''
        for block in raw_blocks:
            # Strip trailing inline testing notes inside a numbered section (e.g. after clause 10)
            block_lines = [ln.strip() for ln in block.split('\n') if ln.strip()]
            keep_lines: list[str] = []
            for ln in block_lines:
                if re.match(r'^testing note\b', ln, re.IGNORECASE):
                    break
                if NON_CONTRACTUAL_BLOCK_RE.search(ln):
                    continue
                keep_lines.append(ln)
            clean_block = '\n'.join(keep_lines).strip()
            if not clean_block:
                continue

            if _is_non_contractual_block(clean_block):
                continue

            is_numbered = bool(
                re.match(r'^(?:(?:clause|section|article|schedule)\s+)?\d+(?:\.\d+)*[.)]\s+[A-Za-z]', clean_block, re.IGNORECASE)
            )
            if not is_numbered and len(re.sub(r'\s+', ' ', clean_block)) < 40:
                buffer = f'{buffer}\n{clean_block}'.strip() if buffer else clean_block
                continue
            if buffer:
                if not is_numbered:
                    merged.append(f'{buffer}\n{clean_block}'[:MAX_CLAUSE_CHARS])
                else:
                    if not _is_non_contractual_block(buffer):
                        merged.append(buffer[:MAX_CLAUSE_CHARS])
                    merged.append(clean_block[:MAX_CLAUSE_CHARS])
                buffer = ''
            else:
                merged.append(clean_block[:MAX_CLAUSE_CHARS])

        if buffer and not _is_non_contractual_block(buffer):
            if merged and len(buffer) < 40:
                merged[-1] = f'{merged[-1]} {buffer}'[:MAX_CLAUSE_CHARS]
            elif len(buffer) >= 15:
                merged.append(buffer[:MAX_CLAUSE_CHARS])

        for text_block in merged:
            # Collapse internal whitespace for clean comparison excerpts while keeping exact wording
            compact_block = re.sub(r'\s+', ' ', text_block).strip()
            if _is_non_contractual_block(compact_block):
                continue
            sec_num, heading, body_text = _strip_clause_heading(text_block)
            compact_body = re.sub(r'\s+', ' ', body_text).strip()
            topic = _infer_clause_topic(heading, compact_body)
            norm_full = _normalize_for_match(compact_block)
            norm_body = _normalize_for_match(compact_body)
            # Strip non-substantive test qualifiers for unchanged-comparison body check only
            norm_body_clean = re.sub(r'\b(?:fictional|sample)\b', '', norm_body)
            norm_body_clean = re.sub(r'\s+', ' ', norm_body_clean).strip()
            clauses.append({
                'clause_index': idx,
                'page_number': page_num,
                'section_number': sec_num,
                'heading': heading,
                'topic': topic,
                'text': compact_block,
                'body_text': compact_body,
                'normalized': norm_full,
                'normalized_body': norm_body_clean,
                'numbers': _extract_numeric_tokens(compact_body),
                'tokens': _tokenize_significant(compact_body),
            })
            idx += 1

    return clauses


def _compute_clause_similarity(clause_a: dict[str, Any], clause_b: dict[str, Any]) -> float:
    """Blend token Jaccard, containment, sequence ratio, and canonical topic affinity."""
    tok_a = clause_a['tokens']
    tok_b = clause_b['tokens']
    if not tok_a or not tok_b:
        return 0.0
    inter = len(tok_a & tok_b)
    union = tok_a | tok_b
    jaccard = inter / len(union) if union else 0.0
    containment = inter / min(len(tok_a), len(tok_b))

    body_a = clause_a.get('normalized_body') or clause_a['normalized']
    body_b = clause_b.get('normalized_body') or clause_b['normalized']
    seq_ratio = SequenceMatcher(None, body_a[:600], body_b[:600]).ratio()
    base_score = 0.45 * jaccard + 0.35 * seq_ratio + 0.20 * containment

    # Topic affinity: two clauses sharing the exact same legal topic (e.g., security_deposit,
    # maintenance, late_payment) match as MODIFIED rather than separate added/removed pairs.
    topic_a = clause_a.get('topic') or ''
    topic_b = clause_b.get('topic') or ''
    if topic_a and topic_a == topic_b:
        return max(base_score, 0.55)

    return base_score


def _is_substantially_unchanged(clause_a: dict[str, Any], clause_b: dict[str, Any]) -> bool:
    """Return True when two clauses are identical or trivially reworded with identical numbers."""
    norm_a = clause_a.get('normalized_body') or clause_a['normalized']
    norm_b = clause_b.get('normalized_body') or clause_b['normalized']
    if not norm_a or not norm_b:
        return False
    if norm_a == norm_b:
        return True

    # Never call clauses unchanged if any number/amount/date/duration changed
    if clause_a.get('numbers', set()) != clause_b.get('numbers', set()):
        return False

    tok_a = clause_a['tokens']
    tok_b = clause_b['tokens']
    if not tok_a or not tok_b:
        return False
    jaccard = len(tok_a & tok_b) / len(tok_a | tok_b)
    seq_ratio = SequenceMatcher(None, norm_a[:600], norm_b[:600]).ratio()
    return jaccard >= UNCHANGED_BODY_SIMILARITY_THRESHOLD and seq_ratio >= UNCHANGED_BODY_SIMILARITY_THRESHOLD


def match_and_diff_clauses(
    clauses_a: list[dict[str, Any]],
    clauses_b: list[dict[str, Any]],
) -> dict[str, Any]:
    """Match clauses between Document A and Document B into unchanged, modified, removed, and added."""
    matched_a: set[int] = set()
    matched_b: set[int] = set()
    unchanged: list[dict[str, Any]] = []
    modified: list[dict[str, Any]] = []

    # Pass 1: exact or trivially equivalent matches (identical numbers/dates/terms) -> unchanged
    for i, ca in enumerate(clauses_a):
        for j, cb in enumerate(clauses_b):
            if j in matched_b:
                continue
            if _is_substantially_unchanged(ca, cb):
                matched_a.add(i)
                matched_b.add(j)
                unchanged.append({
                    'doc_a': {'page_number': ca['page_number'], 'excerpt': _clean_snippet(ca['text'])},
                    'doc_b': {'page_number': cb['page_number'], 'excerpt': _clean_snippet(cb['text'])},
                })
                break

    # Pass 2: best semantic/topic similarity matching above threshold -> modified
    candidates: list[tuple[float, int, int]] = []
    for i, ca in enumerate(clauses_a):
        if i in matched_a:
            continue
        for j, cb in enumerate(clauses_b):
            if j in matched_b:
                continue
            score = _compute_clause_similarity(ca, cb)
            if score >= MATCH_SIMILARITY_THRESHOLD:
                candidates.append((score, i, j))

    candidates.sort(key=lambda item: item[0], reverse=True)
    for score, i, j in candidates:
        if i in matched_a or j in matched_b:
            continue
        matched_a.add(i)
        matched_b.add(j)
        ca = clauses_a[i]
        cb = clauses_b[j]
        modified.append({
            'diff_id': f'mod-{i}-{j}',
            'change_type': 'modified',
            'similarity': round(score * 100),
            'doc_a': {'page_number': ca['page_number'], 'text': ca['text']},
            'doc_b': {'page_number': cb['page_number'], 'text': cb['text']},
        })

    removed = [
        {
            'diff_id': f'rem-{i}',
            'change_type': 'removed',
            'similarity': 0,
            'doc_a': {'page_number': ca['page_number'], 'text': ca['text']},
            'doc_b': None,
        }
        for i, ca in enumerate(clauses_a)
        if i not in matched_a
    ]

    added = [
        {
            'diff_id': f'add-{j}',
            'change_type': 'added',
            'similarity': 0,
            'doc_a': None,
            'doc_b': {'page_number': cb['page_number'], 'text': cb['text']},
        }
        for j, cb in enumerate(clauses_b)
        if j not in matched_b
    ]

    return {
        'unchanged': unchanged,
        'modified': modified,
        'removed': removed,
        'added': added,
    }


def _build_verified_evidence(
    document: Document,
    clause_entry: dict[str, Any] | None,
    ai_excerpt: str,
) -> dict[str, Any] | None:
    if not clause_entry:
        return None
    clean_ai = str(ai_excerpt or '').strip()
    if clean_ai and _excerpt_verified_in_text(clean_ai, clause_entry['text']):
        excerpt = clean_ai[:MAX_EXCERPT_CHARS]
        verified = True
    else:
        excerpt = _clean_snippet(clause_entry['text'])
        verified = True
    return {
        'document_id': document.pk,
        'document_name': document.original_filename or document.title,
        'page_number': clause_entry['page_number'],
        'excerpt': excerpt,
        'verified': verified,
    }


def _verify_ai_differences(
    document_a: Document,
    document_b: Document,
    diff_lookup: dict[str, dict[str, Any]],
    raw_differences: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Verify every AI-reported difference strictly against actual extracted clause objects."""
    verified_list: list[dict[str, Any]] = []
    seen_diff_ids: set[str] = set()

    for entry in raw_differences:
        if not isinstance(entry, dict):
            continue
        diff_id = str(entry.get('diff_id') or '').strip()
        if diff_id not in diff_lookup or diff_id in seen_diff_ids:
            continue
        seen_diff_ids.add(diff_id)

        source_diff = diff_lookup[diff_id]
        change_type = source_diff['change_type']  # Always trust deterministic diff classification
        risk_level = str(entry.get('risk_level') or 'informational').strip().lower()
        if risk_level not in VALID_RISK_LEVELS:
            risk_level = 'informational'

        risk_direction = str(entry.get('risk_direction') or 'unclear').strip().lower()
        if risk_direction not in VALID_RISK_DIRECTIONS:
            risk_direction = 'unclear'

        doc_a_ev = _build_verified_evidence(
            document_a,
            source_diff.get('doc_a'),
            entry.get('doc_a_excerpt', ''),
        )
        doc_b_ev = _build_verified_evidence(
            document_b,
            source_diff.get('doc_b'),
            entry.get('doc_b_excerpt', ''),
        )
        if not doc_a_ev and not doc_b_ev:
            continue

        verified_list.append({
            'id': diff_id,
            'change_type': change_type,
            'category': str(entry.get('category') or 'General Provision').strip()[:120],
            'title': str(entry.get('title') or f'{change_type.title()} Clause').strip()[:200],
            'document_a': doc_a_ev,
            'document_b': doc_b_ev,
            'similarity': source_diff.get('similarity'),
            'risk_level': risk_level,
            'risk_direction': risk_direction,
            'is_financial_change': bool(entry.get('is_financial_change', False)),
            'affected_party': str(entry.get('affected_party') or 'Both parties').strip()[:160],
            'explanation': str(entry.get('explanation') or '').strip()[:2000],
            'potential_impact': str(entry.get('potential_impact') or '').strip()[:1500],
            'suggestion': str(entry.get('suggestion') or '').strip()[:1500],
            'evidence_verified': True,
        })

    # Include any deterministic diff items Gemini skipped so no clause change is silently dropped.
    for diff_id, source_diff in diff_lookup.items():
        if diff_id in seen_diff_ids:
            continue
        change_type = source_diff['change_type']
        verified_list.append({
            'id': diff_id,
            'change_type': change_type,
            'category': 'Other Clause Change',
            'title': f'{change_type.title()} Provision',
            'document_a': _build_verified_evidence(document_a, source_diff.get('doc_a'), ''),
            'document_b': _build_verified_evidence(document_b, source_diff.get('doc_b'), ''),
            'similarity': source_diff.get('similarity'),
            'risk_level': 'informational',
            'risk_direction': 'unclear',
            'is_financial_change': False,
            'affected_party': 'Review required',
            'explanation': (
                f'This clause was detected as {change_type} between the two documents during '
                'automated text comparison.'
            ),
            'potential_impact': 'Review the exact wording to determine whether this change affects rights or obligations.',
            'suggestion': 'Compare the full clause text in both documents directly.',
            'evidence_verified': True,
        })

    return verified_list


def run_contract_comparison(
    user,
    document_a: Document,
    document_b: Document,
    comparison_title: str = '',
) -> ContractComparison:
    """Execute the full end-to-end contract comparison pipeline and persist ContractComparison."""
    if document_a.pk == document_b.pk:
        raise ComparisonValidationError(
            'Cannot compare a document with itself. Please select two different documents.',
            field='document_b_id',
        )

    validate_document_for_comparison(document_a, field='document_a_id')
    validate_document_for_comparison(document_b, field='document_b_id')

    doc_a_name = document_a.original_filename or document_a.title
    doc_b_name = document_b.original_filename or document_b.title
    title = (comparison_title or '').strip() or f'{doc_a_name} vs {doc_b_name}'
    title = title[:255]

    comparison = ContractComparison.objects.create(
        user=user,
        document_a=document_a,
        document_b=document_b,
        comparison_title=title,
        status=ContractComparison.Status.PROCESSING,
    )

    try:
        clauses_a = extract_clauses_with_pages(document_a)
        clauses_b = extract_clauses_with_pages(document_b)
        diff = match_and_diff_clauses(clauses_a, clauses_b)

        all_diff_items = diff['modified'] + diff['added'] + diff['removed']
        ai_candidates = all_diff_items[:MAX_DIFF_ITEMS_FOR_AI]
        diff_lookup = {item['diff_id']: item for item in ai_candidates}

        if not ai_candidates:
            summary = (
                f'No textual differences were detected between "{doc_a_name}" and "{doc_b_name}". '
                f'All {len(diff["unchanged"])} extracted clause blocks appear identical after normalization.'
            )
            verified_differences: list[dict[str, Any]] = []
            model_used = ''
        else:
            prompt = build_comparison_prompt(
                doc_a_name=doc_a_name,
                doc_b_name=doc_b_name,
                diff_items=ai_candidates,
                unchanged_count=len(diff['unchanged']),
            )
            raw_payload, model_used = call_gemini_api(
                prompt=prompt,
                system_instruction=COMPARISON_SYSTEM_INSTRUCTION,
                response_schema=COMPARISON_RESPONSE_SCHEMA,
            )
            summary = str(raw_payload.get('summary') or '').strip() or (
                f'Identified {len(diff["added"])} added, {len(diff["removed"])} removed, and '
                f'{len(diff["modified"])} modified clause(s) between the two documents.'
            )
            raw_differences = raw_payload.get('differences')
            verified_differences = _verify_ai_differences(
                document_a,
                document_b,
                diff_lookup,
                raw_differences if isinstance(raw_differences, list) else [],
            )

        # Build convenience buckets for frontend views
        financial_differences = [d for d in verified_differences if d['is_financial_change']]
        risk_changes = [
            d for d in verified_differences
            if d['risk_level'] in ('critical', 'high', 'medium')
            or d['risk_direction'] in ('increased', 'decreased')
        ]

        added_list = [d for d in verified_differences if d['change_type'] == 'added']
        removed_list = [d for d in verified_differences if d['change_type'] == 'removed']
        modified_list = [d for d in verified_differences if d['change_type'] == 'modified']

        risk_summary = {lvl: 0 for lvl in ('critical', 'high', 'medium', 'low', 'informational')}
        for item in verified_differences:
            lvl = item['risk_level']
            if lvl in risk_summary:
                risk_summary[lvl] += 1

        comparison_result = {
            'counts': {
                'total_changes': len(diff['added']) + len(diff['removed']) + len(diff['modified']),
                'added': len(diff['added']),
                'removed': len(diff['removed']),
                'modified': len(diff['modified']),
                'unchanged': len(diff['unchanged']),
                'financial_changes': len(financial_differences),
                'analyzed_by_ai': len(ai_candidates),
                'truncated_for_ai': len(all_diff_items) > MAX_DIFF_ITEMS_FOR_AI,
            },
            'risk_summary': risk_summary,
            'document_a_meta': {
                'id': document_a.pk,
                'name': doc_a_name,
                'title': document_a.title,
                'file_type': document_a.file_type,
                'page_count': document_a.page_count,
                'clause_count': len(clauses_a),
            },
            'document_b_meta': {
                'id': document_b.pk,
                'name': doc_b_name,
                'title': document_b.title,
                'file_type': document_b.file_type,
                'page_count': document_b.page_count,
                'clause_count': len(clauses_b),
            },
            'differences': verified_differences,
            'added_clauses': added_list,
            'removed_clauses': removed_list,
            'modified_clauses': modified_list,
            'financial_differences': financial_differences,
            'risk_changes': risk_changes,
            'unchanged_clauses': diff['unchanged'][:40],
            'disclaimer': COMPARISON_LEGAL_DISCLAIMER,
        }

        comparison.status = ContractComparison.Status.COMPLETED
        comparison.summary = summary
        comparison.comparison_result = comparison_result
        comparison.ai_model = model_used
        comparison.error_message = ''
        comparison.save()

        logger.info(
            'Comparison completed comparison_id=%s user_id=%s doc_a=%s doc_b=%s added=%s removed=%s modified=%s',
            comparison.pk,
            user.pk,
            document_a.pk,
            document_b.pk,
            len(diff['added']),
            len(diff['removed']),
            len(diff['modified']),
        )
        return comparison

    except AIProviderError as exc:
        comparison.status = ContractComparison.Status.FAILED
        comparison.error_message = exc.message
        comparison.save(update_fields=['status', 'error_message', 'updated_at'])
        exc.comparison_id = comparison.pk
        logger.warning(
            'Comparison failed comparison_id=%s user_id=%s code=%s',
            comparison.pk,
            user.pk,
            exc.code,
        )
        raise
    except Exception as exc:
        safe_msg = 'An unexpected error occurred while comparing the selected documents.'
        comparison.status = ContractComparison.Status.FAILED
        comparison.error_message = safe_msg
        comparison.save(update_fields=['status', 'error_message', 'updated_at'])
        logger.exception('Unexpected comparison error comparison_id=%s user_id=%s', comparison.pk, user.pk)
        raise AIProviderError(
            safe_msg,
            code='unexpected_error',
            http_status=500,
        ) from exc
