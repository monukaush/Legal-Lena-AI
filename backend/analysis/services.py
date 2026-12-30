"""Gemini AI integration, grounding validation, and explainable risk scoring services."""

from __future__ import annotations

import json
import logging
import re
import socket
import urllib.error
import urllib.request
from typing import Any

from django.conf import settings

from documents.models import Document
from documents.services import PAGE_MARKER_PATTERN, split_text_into_pages

from .models import Analysis
from .prompts import (
    GEMINI_RESPONSE_SCHEMA,
    LEGAL_DISCLAIMER,
    SUPPORTED_DOCUMENT_TYPES,
    SYSTEM_INSTRUCTION,
    build_analysis_prompt,
)

logger = logging.getLogger('analysis')

SUPPORTED_FILE_TYPES = {'pdf', 'docx', 'txt'}
VALID_LEVELS = {'low', 'medium', 'high'}
VALID_RISK_TYPES = {'potential_risk', 'ambiguity', 'one_sided_term', 'missing_protection'}

# Canonical aliases for supported legal document types
DOCUMENT_TYPE_ALIASES: dict[str, str] = {
    'rental agreement': 'Rental Agreement',
    'rent agreement': 'Rental Agreement',
    'tenancy agreement': 'Rental Agreement',
    'residential rental agreement': 'Rental Agreement',
    'residential tenancy agreement': 'Rental Agreement',
    'house rental agreement': 'Rental Agreement',
    'lease agreement': 'Lease Agreement',
    'commercial lease': 'Lease Agreement',
    'commercial lease agreement': 'Lease Agreement',
    'residential lease agreement': 'Lease Agreement',
    'lease deed': 'Lease Agreement',
    'non disclosure agreement': 'Non-Disclosure Agreement',
    'nda': 'Non-Disclosure Agreement',
    'mutual nda': 'Non-Disclosure Agreement',
    'mutual non disclosure agreement': 'Non-Disclosure Agreement',
    'confidentiality agreement': 'Non-Disclosure Agreement',
    'employment agreement': 'Employment Agreement',
    'employment contract': 'Employment Agreement',
    'job offer agreement': 'Employment Agreement',
    'offer letter': 'Employment Agreement',
    'appointment letter': 'Employment Agreement',
    'service agreement': 'Service Agreement',
    'services agreement': 'Service Agreement',
    'master services agreement': 'Service Agreement',
    'master service agreement': 'Service Agreement',
    'msa': 'Service Agreement',
    'consulting agreement': 'Service Agreement',
    'consultancy agreement': 'Service Agreement',
    'independent contractor agreement': 'Service Agreement',
    'contractor agreement': 'Service Agreement',
    'vendor agreement': 'Service Agreement',
    'freelance agreement': 'Service Agreement',
    'sale agreement': 'Sale Agreement',
    'agreement to sell': 'Sale Agreement',
    'agreement for sale': 'Sale Agreement',
    'sale deed': 'Sale Agreement',
    'purchase agreement': 'Sale Agreement',
    'asset purchase agreement': 'Sale Agreement',
    'loan agreement': 'Loan Agreement',
    'lending agreement': 'Loan Agreement',
    'credit agreement': 'Loan Agreement',
    'facility agreement': 'Loan Agreement',
    'personal loan agreement': 'Loan Agreement',
    'partnership agreement': 'Partnership Agreement',
    'partnership deed': 'Partnership Agreement',
    'llp agreement': 'Partnership Agreement',
}

UNCERTAIN_DOCUMENT_TYPE_LABELS = {
    '',
    'uncertain',
    'unknown',
    'unclear',
    'legal contract',
    'legal agreement',
    'legal document',
    'contract',
    'agreement',
    'document',
    'other',
    'general contract',
    'general agreement',
}

# Indirect textual indicators used to suppress false-positive missing clause flags.
# Each entry maps normalized clause keywords to alternative legal phrasings that cover the same topic.
MISSING_CLAUSE_INDIRECT_PATTERNS: list[tuple[tuple[str, ...], tuple[str, ...]]] = [
    (
        ('exclusions from confidential', 'confidentiality exclusions'),
        (
            'publicly available',
            'public domain',
            'independently developed',
            'already in possession',
            'prior knowledge',
            'rightfully received from a third party',
            'exclusions from confidential',
            'shall not include information',
        ),
    ),
    (
        ('return destruction', 'return of information', 'destruction of information'),
        (
            'return or destroy',
            'return and destroy',
            'delete all copies',
            'promptly return',
            'destroy all confidential',
            'destruction of confidential',
            'surrender all materials',
        ),
    ),
    (
        ('permitted disclosure', 'compelled disclosure'),
        (
            'required by law',
            'court order',
            'subpoena',
            'regulatory authority',
            'need to know',
            'permitted disclosure',
            'compelled disclosure',
        ),
    ),
    (
        ('confidentiality duration', 'duration of confidentiality'),
        (
            'period of',
            'years from the effective date',
            'months from the effective date',
            'survive termination',
            'survival period',
            'duration of confidentiality',
        ),
    ),
    (
        ('dispute resolution', 'dispute'),
        (
            'arbitration',
            'arbitrator',
            'mediation',
            'conciliation',
            'exclusive jurisdiction',
            'courts of',
            'dispute resolution',
            'settle any dispute',
            'resolved by the courts',
        ),
    ),
    (
        ('governing law', 'jurisdiction'),
        (
            'governed by',
            'laws of',
            'construed in accordance with',
            'exclusive jurisdiction',
            'governing law',
        ),
    ),
    (
        ('notice period',),
        (
            'days notice',
            'days written notice',
            'days prior written notice',
            'month notice',
            'months notice',
            'prior notice',
            'advance notice',
            'notice period',
        ),
    ),
    (
        ('termination',),
        (
            'terminate this agreement',
            'may terminate',
            'right to terminate',
            'cancellation',
            'early exit',
            'end of this agreement',
            'vacate the premises',
            'termination',
        ),
    ),
    (
        ('security deposit',),
        (
            'security deposit',
            'refundable deposit',
            'refundable advance',
            'caution money',
            'advance deposit',
            'earnest money',
        ),
    ),
    (
        ('rent payment', 'monthly rent'),
        (
            'monthly rent',
            'rent shall be payable',
            'pay rent',
            'rental payment',
            'lease rent',
        ),
    ),
    (
        ('utilities', 'utility', 'utilities and charges', 'electricity', 'water charges'),
        (
            'utilities',
            'utility charges',
            'electricity',
            'water bill',
            'water charges',
            'gas bill',
            'internet charges',
            'society charges',
            'maintenance charges',
            'utility bills',
        ),
    ),
    (
        ('maintenance',),
        (
            'maintenance',
            'repairs and upkeep',
            'keep the premises in good condition',
            'structural repairs',
            'wear and tear',
        ),
    ),
    (
        ('property access', 'inspection right'),
        (
            'right to inspect',
            'enter the premises',
            'landlord access',
            'property access',
            'inspection of the property',
        ),
    ),
    (
        ('lock in', 'renewal'),
        (
            'lock in period',
            'minimum stay',
            'minimum commitment',
            'renew this agreement',
            'auto renewal',
            'automatic renewal',
            'option to renew',
            'extended for a further',
        ),
    ),
    (
        ('compensation', 'salary'),
        (
            'salary',
            'remuneration',
            'wages',
            'monthly pay',
            'annual compensation',
            'ctc',
            'stipend',
            'gross pay',
        ),
    ),
    (
        ('confidentiality', 'non disclosure'),
        (
            'confidential information',
            'strictly confidential',
            'non disclosure',
            'shall not disclose',
            'proprietary information',
            'trade secret',
        ),
    ),
    (
        ('intellectual property', 'ip ownership'),
        (
            'intellectual property',
            'work made for hire',
            'assignment of rights',
            'copyright',
            'patent',
            'trademark',
            'ownership of deliverables',
            'all rights title and interest',
        ),
    ),
    (
        ('leave and benefits', 'paid leave'),
        (
            'annual leave',
            'paid leave',
            'sick leave',
            'casual leave',
            'vacation',
            'medical insurance',
            'provident fund',
            'employee benefits',
        ),
    ),
    (
        ('limitation of liability', 'liability cap'),
        (
            'limitation of liability',
            'aggregate liability',
            'maximum liability',
            'in no event shall either party be liable',
            'liability shall not exceed',
            'capped at',
        ),
    ),
    (
        ('payment terms',),
        (
            'net 30',
            'net thirty',
            'net 15',
            'net sixty',
            'invoice payable',
            'payment within',
            'payable within',
            'due upon receipt',
            'payment schedule',
        ),
    ),
    (
        ('scope of services', 'scope of work'),
        (
            'scope of services',
            'scope of work',
            'services to be performed',
            'deliverables set forth',
            'statement of work',
        ),
    ),
    (
        ('default and remedies', 'event of default'),
        (
            'event of default',
            'events of default',
            'upon default',
            'remedies upon breach',
            'accelerate repayment',
        ),
    ),
    (
        ('prepayment',),
        (
            'prepay',
            'prepayment',
            'early repayment',
            'foreclosure charges',
        ),
    ),
    (
        ('capital contribution',),
        (
            'capital contribution',
            'initial capital',
            'contribute capital',
            'contributed by each partner',
        ),
    ),
    (
        ('profit and loss', 'profit sharing'),
        (
            'profit and loss',
            'profits and losses',
            'profit sharing',
            'share of profits',
        ),
    ),
]

MIN_RISKY_EVIDENCE_MEANINGFUL_CHARS = 12

# Explainable weighted screening index constants (NOT a probability of illegality)
RISKY_CLAUSE_WEIGHTS = {'high': 18, 'medium': 10, 'low': 4}
RISKY_COMPONENT_CAP = 75
MISSING_CLAUSE_WEIGHTS = {'high': 7, 'medium': 4, 'low': 2}
MISSING_COMPONENT_CAP = 25

DEFAULT_MIN_ANALYSIS_TEXT_CHARS = 100
DEFAULT_MIN_ANALYSIS_WORDS = 15
DEFAULT_MAX_ANALYSIS_INPUT_CHARS = 120_000
DEFAULT_GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta'
DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
DEFAULT_GEMINI_TIMEOUT_SECONDS = 60

MAX_LIST_ITEMS = 50
MAX_TEXT_FIELD_LENGTH = 4000
MAX_EVIDENCE_LENGTH = 1000


class AnalysisValidationError(Exception):
    """Raised when a document fails pre-analysis validation checks."""

    def __init__(self, message: str, field: str = 'document_id', http_status: int = 400):
        super().__init__(message)
        self.message = message
        self.field = field
        self.http_status = http_status


class AIProviderError(Exception):
    """Raised when the external Gemini AI provider fails or returns unusable output."""

    def __init__(
        self,
        message: str,
        code: str = 'provider_error',
        http_status: int = 502,
        analysis_id: int | None = None,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.http_status = http_status
        self.analysis_id = analysis_id


def _meaningful_char_count(text: str) -> int:
    return len(re.findall(r'[A-Za-z0-9\u0900-\u097F]', text or ''))


def _word_count(text: str) -> int:
    return len(re.findall(r'\S+', text or ''))


def _normalize_for_match(text: str) -> str:
    """Normalize whitespace and punctuation casing for substring quote verification."""
    cleaned = re.sub(r'[^a-z0-9\u0900-\u097f\s]+', ' ', (text or '').lower())
    return re.sub(r'\s+', ' ', cleaned).strip()


def _extract_numeric_tokens(text: str) -> set[str]:
    """Extract normalized digit sequences (ignoring thousands commas like 36,000 -> 36000)."""
    compact = re.sub(r'(?<=\d),(?=\d)', '', text or '')
    return set(re.findall(r'\d+(?:\.\d+)?', compact))


def _evidence_match_detail(evidence: str, target_normalized: str) -> tuple[bool, str]:
    """Verify whether a quoted excerpt is grounded in normalized source text.

    Returns ``(matched, match_type)`` where ``match_type`` is one of:
    ``'exact_normalized'``, ``'bigram_fuzzy'``, or ``'none'``.

    Guards against fabricated numbers, scrambled word order, and negation flips.
    """
    norm_evidence = _normalize_for_match(evidence)
    if not norm_evidence or not target_normalized:
        return False, 'none'

    # 1. Preferred exact normalized substring check (preserves word order and negation)
    if norm_evidence in target_normalized:
        return True, 'exact_normalized'

    # 2. Numeric consistency gate: never accept a fuzzy match with invented/altered numbers
    ev_numbers = _extract_numeric_tokens(evidence)
    if ev_numbers:
        target_numbers = _extract_numeric_tokens(target_normalized)
        if not ev_numbers.issubset(target_numbers):
            return False, 'none'

    # 3. Ordered bigram + token fallback to tolerate minor OCR noise only
    ev_tokens = norm_evidence.split()
    if len(ev_tokens) < 5:
        return False, 'none'

    target_tokens = target_normalized.split()
    target_token_set = set(target_tokens)

    # Negation tokens present in evidence must also exist in the target text
    negations = {'not', 'never', 'without', 'unless', 'prohibited', 'cannot'}
    if any(neg in ev_tokens and neg not in target_token_set for neg in negations):
        return False, 'none'

    ev_content = [tok for tok in ev_tokens if len(tok) > 2]
    if len(ev_content) < 4:
        return False, 'none'
    token_overlap = sum(1 for tok in ev_content if tok in target_token_set) / len(ev_content)
    if token_overlap < 0.85:
        return False, 'none'

    ev_bigrams = {(ev_tokens[i], ev_tokens[i + 1]) for i in range(len(ev_tokens) - 1)}
    target_bigrams = {(target_tokens[i], target_tokens[i + 1]) for i in range(len(target_tokens) - 1)}
    if not ev_bigrams:
        return False, 'none'
    bigram_overlap = len(ev_bigrams & target_bigrams) / len(ev_bigrams)
    if bigram_overlap >= 0.65:
        return True, 'bigram_fuzzy'

    return False, 'none'


def _evidence_matches_text(evidence: str, target_normalized: str) -> bool:
    """Check whether a quoted evidence excerpt is grounded in normalized source text."""
    matched, _ = _evidence_match_detail(evidence, target_normalized)
    return matched


def _normalize_document_classification(raw_type: str, is_legal: bool) -> dict[str, str]:
    """Canonicalize document_type into supported, unsupported, uncertain, or non_legal."""
    cleaned = _clean_str(raw_type, 120)
    if not is_legal:
        return {
            'document_type': cleaned or 'Non-Legal Document',
            'classification_status': 'non_legal',
            'detected_subtype': cleaned or 'Non-Legal Document',
        }

    norm = _normalize_for_match(cleaned)
    supported_lookup = {_normalize_for_match(t): t for t in SUPPORTED_DOCUMENT_TYPES}

    if norm in supported_lookup:
        canonical = supported_lookup[norm]
        return {
            'document_type': canonical,
            'classification_status': 'supported',
            'detected_subtype': canonical,
        }

    if norm in DOCUMENT_TYPE_ALIASES:
        canonical = DOCUMENT_TYPE_ALIASES[norm]
        return {
            'document_type': canonical,
            'classification_status': 'supported',
            'detected_subtype': cleaned,
        }

    if norm in UNCERTAIN_DOCUMENT_TYPE_LABELS or norm.startswith('uncertain'):
        return {
            'document_type': 'Uncertain',
            'classification_status': 'uncertain',
            'detected_subtype': cleaned or 'Uncertain',
        }

    if norm == 'unsupported legal document':
        return {
            'document_type': 'Unsupported Legal Document',
            'classification_status': 'unsupported',
            'detected_subtype': cleaned,
        }

    # Any other specific legal agreement label outside the 8 supported types is handled safely
    return {
        'document_type': 'Unsupported Legal Document',
        'classification_status': 'unsupported',
        'detected_subtype': cleaned,
    }


def _truncate_cleanly(raw_text: str, max_chars: int) -> str:
    """Truncate text cleanly near a paragraph, newline, or word boundary."""
    if len(raw_text) <= max_chars:
        return raw_text
    slice_text = raw_text[:max_chars]
    for separator in ('\n--- Page ', '\n\n', '\n', ' '):
        idx = slice_text.rfind(separator)
        if idx >= int(max_chars * 0.8):
            return slice_text[:idx].rstrip()
    return slice_text.rstrip()


def _clean_str(value: Any, max_length: int = MAX_TEXT_FIELD_LENGTH) -> str:
    if value is None:
        return ''
    text = str(value).strip()
    return text[:max_length]


def _clean_enum(value: Any, allowed: set[str], default: str) -> str:
    candidate = str(value or '').strip().lower()
    return candidate if candidate in allowed else default


def _strip_code_fences(raw_text: str) -> str:
    text = (raw_text or '').strip()
    if text.startswith('```'):
        text = re.sub(r'^```(?:json)?\s*', '', text, flags=re.IGNORECASE)
        text = re.sub(r'\s*```$', '', text)
    return text.strip()


def validate_document_for_analysis(document: Document) -> dict[str, Any]:
    """Validate that a Document is supported and contains enough extracted text for analysis.

    Returns a dictionary containing prepared text, explicit page mappings, and metadata.
    """
    file_type = (document.file_type or '').strip().lower()
    if file_type not in SUPPORTED_FILE_TYPES:
        raise AnalysisValidationError(
            f'Unsupported document type "{file_type or "unknown"}". '
            'Only PDF, DOCX, and TXT documents can be analyzed.',
            field='document_id',
        )

    if document.extraction_status == Document.ExtractionStatus.OCR_REQUIRED:
        raise AnalysisValidationError(
            'This document appears to be a scanned or image-only PDF requiring OCR. '
            'Text analysis cannot proceed until extractable text is available.',
            field='document_id',
        )

    if document.extraction_status == Document.ExtractionStatus.FAILED:
        raise AnalysisValidationError(
            'Text extraction failed for this document. '
            'Please upload a readable, unlocked PDF, DOCX, or UTF-8 TXT file.',
            field='document_id',
        )

    if document.extraction_status != Document.ExtractionStatus.COMPLETED:
        raise AnalysisValidationError(
            f'Document text extraction is not complete (current status: {document.extraction_status}). '
            'Please wait for extraction to finish before running analysis.',
            field='document_id',
        )

    raw_text = (document.extracted_text or '').replace('\x00', '').strip()
    if not raw_text:
        raise AnalysisValidationError(
            'This document has no extracted text available for analysis.',
            field='document_id',
        )

    # Strip page markers only when measuring actual meaningful document content.
    content_without_markers = PAGE_MARKER_PATTERN.sub('', raw_text).strip()
    min_chars = int(getattr(settings, 'MIN_ANALYSIS_TEXT_CHARS', DEFAULT_MIN_ANALYSIS_TEXT_CHARS))
    min_words = int(getattr(settings, 'MIN_ANALYSIS_WORDS', DEFAULT_MIN_ANALYSIS_WORDS))

    if (
        _meaningful_char_count(content_without_markers) < min_chars
        or _word_count(content_without_markers) < min_words
    ):
        raise AnalysisValidationError(
            'Extracted document text is too short or insufficient for reliable legal screening. '
            f'Please upload a document containing at least {min_words} words and {min_chars} characters.',
            field='document_id',
        )

    max_chars = int(getattr(settings, 'MAX_ANALYSIS_INPUT_CHARS', DEFAULT_MAX_ANALYSIS_INPUT_CHARS))
    total_chars = len(raw_text)
    was_truncated = total_chars > max_chars
    prepared_text = _truncate_cleanly(raw_text, max_chars) if was_truncated else raw_text
    prepared_without_markers = PAGE_MARKER_PATTERN.sub('', prepared_text).strip()

    # Build verification context strictly from the text actually sent to Gemini (safe for truncation)
    explicit_page_numbers = {int(num) for num in PAGE_MARKER_PATTERN.findall(prepared_text)}
    has_explicit_pages = bool(explicit_page_numbers)

    pages = split_text_into_pages(prepared_text, document.page_count or 1) if has_explicit_pages else []
    page_text_map = {
        int(item['page']): _normalize_for_match(item.get('text', ''))
        for item in pages
    }

    meta = document.extraction_metadata if isinstance(document.extraction_metadata, dict) else {}
    extraction_quality = {
        'method': document.extraction_method or '',
        'ocr_confidence': document.ocr_confidence,
        'ocr_pages_count': document.ocr_pages_count or 0,
        'manual_verification_required': bool(meta.get('manual_verification_required', False)),
        'low_confidence_pages': list(meta.get('low_confidence_pages') or []),
        'quality_warning': str(meta.get('quality_warning') or ''),
    }

    analyzed_chars = len(prepared_text)
    coverage_ratio = round(analyzed_chars / total_chars, 3) if total_chars else 1.0
    truncation_info = {
        'was_truncated': was_truncated,
        'total_chars': total_chars,
        'analyzed_chars': analyzed_chars,
        'coverage_ratio': coverage_ratio,
        'warning': (
            f'Document exceeded the analysis budget ({total_chars:,} chars); '
            f'only the first {analyzed_chars:,} chars ({coverage_ratio * 100:.1f}%) were analyzed. '
            'Missing clauses reported below reflect the analyzed excerpt only.'
            if was_truncated
            else ''
        ),
    }

    return {
        'prepared_text': prepared_text,
        'normalized_full_text': _normalize_for_match(prepared_without_markers),
        'explicit_page_numbers': explicit_page_numbers,
        'has_explicit_pages': has_explicit_pages,
        'page_text_map': page_text_map,
        'was_truncated': was_truncated,
        'truncation_info': truncation_info,
        'extraction_quality': extraction_quality,
    }


def calculate_risk_score(
    risky_clauses: list[dict[str, Any]],
    missing_clauses: list[dict[str, Any]],
) -> tuple[int, str, dict[str, Any]]:
    """Compute an explainable 0-100 preliminary screening exposure index.

    This score reflects the weighted count and severity of flagged potential risks
    and potentially missing standard clauses. It is NOT a probability that a
    contract is illegal, unenforceable, or invalid.
    """
    risky_counts = {'high': 0, 'medium': 0, 'low': 0}
    for item in risky_clauses:
        sev = _clean_enum(item.get('severity'), VALID_LEVELS, 'low')
        risky_counts[sev] += 1

    missing_counts = {'high': 0, 'medium': 0, 'low': 0}
    for item in missing_clauses:
        imp = _clean_enum(item.get('importance'), VALID_LEVELS, 'low')
        missing_counts[imp] += 1

    risky_raw = sum(risky_counts[lvl] * RISKY_CLAUSE_WEIGHTS[lvl] for lvl in VALID_LEVELS)
    risky_points = min(RISKY_COMPONENT_CAP, risky_raw)

    missing_raw = sum(missing_counts[lvl] * MISSING_CLAUSE_WEIGHTS[lvl] for lvl in VALID_LEVELS)
    missing_points = min(MISSING_COMPONENT_CAP, missing_raw)

    total_score = min(100, risky_points + missing_points)

    if total_score > 60:
        risk_level = Analysis.RiskLevel.HIGH
    elif total_score > 30:
        risk_level = Analysis.RiskLevel.MEDIUM
    else:
        risk_level = Analysis.RiskLevel.LOW

    risky_cap_applied = risky_raw > RISKY_COMPONENT_CAP
    missing_cap_applied = missing_raw > MISSING_COMPONENT_CAP

    score_factors: list[str] = []
    for lvl in ('high', 'medium', 'low'):
        if risky_counts[lvl] > 0:
            score_factors.append(
                f"{risky_counts[lvl]} {lvl}-severity potentially risky clause(s) "
                f"(×{RISKY_CLAUSE_WEIGHTS[lvl]} pts = {risky_counts[lvl] * RISKY_CLAUSE_WEIGHTS[lvl]})"
            )
    if risky_cap_applied:
        score_factors.append(
            f'Risky clause component capped at {RISKY_COMPONENT_CAP}/{RISKY_COMPONENT_CAP} pts (raw: {risky_raw}).'
        )
    for lvl in ('high', 'medium', 'low'):
        if missing_counts[lvl] > 0:
            score_factors.append(
                f"{missing_counts[lvl]} {lvl}-importance potentially missing clause(s) "
                f"(×{MISSING_CLAUSE_WEIGHTS[lvl]} pts = {missing_counts[lvl] * MISSING_CLAUSE_WEIGHTS[lvl]})"
            )
    if missing_cap_applied:
        score_factors.append(
            f'Missing clause component capped at {MISSING_COMPONENT_CAP}/{MISSING_COMPONENT_CAP} pts (raw: {missing_raw}).'
        )
    if not score_factors:
        score_factors.append('No verified risky or missing clauses contributed points.')

    breakdown = {
        'methodology': 'Weighted Preliminary Screening Exposure Index (0-100)',
        'is_illegality_probability': False,
        'score_interpretation': (
            'This score summarizes the weighted count and severity of potentially risky '
            'or ambiguous clauses and potentially missing standard clauses detected during '
            'automated screening. It does NOT represent the probability that the document '
            'is illegal or unenforceable.'
        ),
        'distinction_note': (
            'Potential risks, ambiguities, and missing protections are preliminary review '
            'signals only and are distinct from confirmed legal violations.'
        ),
        'arithmetic_summary': (
            f'{risky_points} (risky clauses) + {missing_points} (missing clauses) = {total_score}/100'
        ),
        'score_factors': score_factors,
        'components': {
            'risky_clauses': {
                'counts': risky_counts,
                'weights': RISKY_CLAUSE_WEIGHTS,
                'raw_points': risky_raw,
                'capped_points': risky_points,
                'max_points': RISKY_COMPONENT_CAP,
                'cap_applied': risky_cap_applied,
            },
            'missing_clauses': {
                'counts': missing_counts,
                'weights': MISSING_CLAUSE_WEIGHTS,
                'raw_points': missing_raw,
                'capped_points': missing_points,
                'max_points': MISSING_COMPONENT_CAP,
                'cap_applied': missing_cap_applied,
            },
        },
        'thresholds': {
            'low': '0-30',
            'medium': '31-60',
            'high': '61-100',
        },
        'total_score': total_score,
        'risk_level': risk_level,
    }
    return total_score, risk_level, breakdown


def _validate_page_reference(
    raw_page: Any,
    evidence: str,
    explicit_page_numbers: set[int],
    has_explicit_pages: bool,
    page_text_map: dict[int, str],
) -> tuple[int | None, bool]:
    """Ensure page references come only from real page markers and never get invented."""
    if not has_explicit_pages or raw_page is None or isinstance(raw_page, bool):
        return None, False

    try:
        page_num = int(raw_page)
    except (TypeError, ValueError):
        return None, False

    if page_num not in explicit_page_numbers:
        return None, False

    if evidence and page_num in page_text_map:
        verified_on_page = _evidence_matches_text(evidence, page_text_map[page_num])
        return page_num, verified_on_page

    return page_num, False


def _find_evidence_page(evidence: str, page_text_map: dict[int, str]) -> int | None:
    """Locate the real page number containing a verified excerpt when Gemini omitted/misreported it."""
    if not evidence or not page_text_map:
        return None
    for page_num in sorted(page_text_map):
        if _evidence_matches_text(evidence, page_text_map[page_num]):
            return page_num
    return None


def _is_duplicate_clause_item(
    title: str,
    evidence: str,
    existing_items: list[dict[str, Any]],
    *,
    title_key: str = 'title',
    evidence_overlap_threshold: float = 0.85,
) -> int | None:
    """Return index of an existing duplicate item, or None if distinct."""
    norm_title = _normalize_for_match(title)
    norm_ev = _normalize_for_match(evidence)
    ev_tokens = [tok for tok in norm_ev.split() if len(tok) > 2]
    ev_token_set = set(ev_tokens)

    for idx, existing in enumerate(existing_items):
        ex_title = _normalize_for_match(existing.get(title_key, ''))
        ex_ev = _normalize_for_match(existing.get('evidence', ''))

        # Exact same title & evidence (or both empty evidence)
        if norm_title and norm_title == ex_title:
            if not norm_ev and not ex_ev:
                return idx
            if norm_ev and ex_ev and (norm_ev == ex_ev or norm_ev in ex_ev or ex_ev in norm_ev):
                return idx

        # Substantial evidence duplication even under slightly different titles
        if norm_ev and ex_ev and len(norm_ev) >= 30 and len(ex_ev) >= 30:
            if norm_ev == ex_ev:
                return idx
            ex_tokens = {tok for tok in ex_ev.split() if len(tok) > 2}
            if ev_token_set and ex_tokens:
                union_len = len(ev_token_set | ex_tokens)
                jaccard = len(ev_token_set & ex_tokens) / union_len if union_len else 0.0
                if jaccard >= evidence_overlap_threshold:
                    return idx

    return None


def _is_optional_rental_clause(
    clause_name: str,
    document_type: str,
    identified_clauses: list[dict[str, Any]],
    norm_full_text: str,
) -> bool:
    """Return True for optional negotiable rental terms (e.g. Lock-in / Renewal) when Term & Notice exist."""
    if document_type not in ('Rental Agreement', 'Lease Agreement'):
        return False
    norm_name = _normalize_for_match(clause_name)
    if not any(kw in norm_name for kw in ('lock in', 'renewal')):
        return False

    ident_titles = _normalize_for_match(' '.join(c.get('title', '') for c in identified_clauses))
    has_term = (
        'term' in ident_titles
        or 'duration' in ident_titles
        or any(p in norm_full_text for p in ('months', 'eleven months', 'twelve months', 'period of', 'begins on', 'commences on'))
    )
    has_notice = (
        'notice' in ident_titles
        or 'termination' in ident_titles
        or any(p in norm_full_text for p in ('days written notice', 'days prior written notice', 'notice period', 'end the tenancy', 'may terminate'))
    )
    return has_term and has_notice


def _is_missing_clause_already_present(
    clause_name: str,
    identified_clauses: list[dict[str, Any]],
    norm_full_text: str,
) -> bool:
    """Suppress false-positive missing clause findings already directly or indirectly covered."""
    norm_name = _normalize_for_match(clause_name)
    if not norm_name:
        return False

    name_tokens = [
        tok
        for tok in norm_name.split()
        if len(tok) > 3 and tok not in {'clause', 'provision', 'terms', 'policy', 'standard', 'from'}
    ]
    for ident in identified_clauses:
        ident_text = _normalize_for_match(f"{ident.get('title', '')} {ident.get('category', '')}")
        if norm_name in ident_text or (
            name_tokens and sum(1 for tok in name_tokens if tok in ident_text) >= max(1, len(name_tokens))
        ):
            return True

    # Check indirect / synonymous coverage against normalized document text
    for trigger_phrases, synonym_phrases in MISSING_CLAUSE_INDIRECT_PATTERNS:
        if any(trigger in norm_name for trigger in trigger_phrases):
            if any(phrase in norm_full_text for phrase in synonym_phrases):
                return True
            # When a specific pattern exists (e.g. "Exclusions from Confidential Information"),
            # do not fall through to the generic multi-word overlap check.
            return False

    # Only suppress by direct full-text hit when the clause name is a specific multi-word phrase
    if len(name_tokens) >= 2 and all(tok in norm_full_text for tok in name_tokens):
        return True
    return False


def sanitize_and_verify_analysis_payload(
    raw_payload: dict[str, Any],
    doc_context: dict[str, Any],
) -> dict[str, Any]:
    """Validate structure, enforce grounding rules, and guard against hallucinated findings."""
    if not isinstance(raw_payload, dict):
        raise AIProviderError(
            'AI provider returned an unexpected response format.',
            code='invalid_schema',
            http_status=502,
        )

    is_legal = bool(raw_payload.get('is_legal_contract', False))
    raw_document_type = _clean_str(raw_payload.get('document_type'), 120)
    classification = _normalize_document_classification(raw_document_type, is_legal)
    document_type = classification['document_type']
    summary = _clean_str(raw_payload.get('summary'), MAX_TEXT_FIELD_LENGTH)
    non_legal_reason = _clean_str(raw_payload.get('non_legal_reason'), MAX_TEXT_FIELD_LENGTH)

    if not summary:
        raise AIProviderError(
            'AI provider returned an incomplete analysis (missing summary).',
            code='incomplete_response',
            http_status=502,
        )

    # Strictly return empty legal findings for non-legal documents — never fabricate risks.
    if not is_legal:
        return {
            'is_legal_contract': False,
            'document_type': document_type or 'Non-Legal Document',
            'non_legal_reason': (
                non_legal_reason
                or 'The uploaded document does not appear to be a legal contract or agreement.'
            ),
            'summary': summary,
            'identified_clauses': [],
            'risky_clauses': [],
            'missing_clauses': [],
            'suggestions': [],
            'risk_score': None,
            'risk_level': Analysis.RiskLevel.NOT_APPLICABLE,
            'risk_breakdown': {
                'methodology': 'Not applicable — document was not identified as a legal contract.',
                'is_illegality_probability': False,
                'classification': classification,
                'total_score': None,
                'risk_level': Analysis.RiskLevel.NOT_APPLICABLE,
            },
            'analysis_status': Analysis.AnalysisStatus.NOT_APPLICABLE,
        }

    norm_full_text = doc_context['normalized_full_text']
    explicit_pages = doc_context['explicit_page_numbers']
    has_explicit_pages = doc_context['has_explicit_pages']
    page_text_map = doc_context['page_text_map']
    was_truncated = bool(doc_context.get('was_truncated', False))

    # Sanitize identified clauses (strict quote/page verification + deduplication)
    identified_clauses: list[dict[str, Any]] = []
    duplicate_clauses_dropped = 0
    raw_identified = raw_payload.get('identified_clauses')
    if isinstance(raw_identified, list):
        for item in raw_identified[:MAX_LIST_ITEMS]:
            if not isinstance(item, dict):
                continue
            title = _clean_str(item.get('title'), 200)
            if not title:
                continue
            evidence = _clean_str(item.get('evidence'), MAX_EVIDENCE_LENGTH)
            page_ref, verified_on_page = _validate_page_reference(
                item.get('page_reference'),
                evidence,
                explicit_pages,
                has_explicit_pages,
                page_text_map,
            )
            full_matched, match_type = (
                _evidence_match_detail(evidence, norm_full_text) if evidence else (False, 'none')
            )
            evidence_verified = verified_on_page or full_matched
            if verified_on_page:
                match_type = 'exact_on_page' if match_type == 'none' else match_type
            elif evidence_verified and has_explicit_pages:
                matched_page = _find_evidence_page(evidence, page_text_map)
                if matched_page is not None:
                    page_ref = matched_page
                    verified_on_page = True
                else:
                    page_ref = None
            elif not evidence_verified and evidence:
                # Never leave a page number attached to an unverified/fabricated quote
                page_ref = None
                verified_on_page = False

            candidate = {
                'title': title,
                'category': _clean_str(item.get('category'), 100) or 'General',
                'summary': _clean_str(item.get('summary'), 1500),
                'evidence': evidence,
                'evidence_verified': evidence_verified,
                'evidence_match_type': match_type if evidence_verified else 'none',
                'page_reference': page_ref,
                'page_verified': verified_on_page,
                'section_reference': _clean_str(item.get('section_reference'), 120),
                'importance': _clean_enum(item.get('importance'), VALID_LEVELS, 'medium'),
            }

            dup_idx = _is_duplicate_clause_item(
                title,
                evidence,
                identified_clauses,
                title_key='title',
                evidence_overlap_threshold=0.85,
            )
            if dup_idx is not None:
                existing = identified_clauses[dup_idx]
                # Keep the richer / better-verified record
                if (
                    (candidate['evidence_verified'] and not existing['evidence_verified'])
                    or (
                        candidate['evidence_verified'] == existing['evidence_verified']
                        and len(candidate['summary']) > len(existing['summary'])
                    )
                ):
                    identified_clauses[dup_idx] = candidate
                duplicate_clauses_dropped += 1
                continue

            identified_clauses.append(candidate)

    # Sanitize risky clauses (strict evidence verification + deduplication)
    risky_clauses: list[dict[str, Any]] = []
    unverified_risks_dropped = 0
    duplicate_risks_dropped = 0
    raw_risky = raw_payload.get('risky_clauses')
    if isinstance(raw_risky, list):
        for item in raw_risky[:MAX_LIST_ITEMS]:
            if not isinstance(item, dict):
                continue
            title = _clean_str(item.get('title'), 200)
            explanation = _clean_str(item.get('explanation'), 2000)
            if not title or not explanation:
                continue
            evidence = _clean_str(item.get('evidence'), MAX_EVIDENCE_LENGTH)
            if not evidence or _meaningful_char_count(evidence) < MIN_RISKY_EVIDENCE_MEANINGFUL_CHARS:
                unverified_risks_dropped += 1
                continue

            page_ref, verified_on_page = _validate_page_reference(
                item.get('page_reference'),
                evidence,
                explicit_pages,
                has_explicit_pages,
                page_text_map,
            )
            full_matched, match_type = _evidence_match_detail(evidence, norm_full_text)
            evidence_in_doc = verified_on_page or full_matched

            # Zero-hallucination gate: drop risky clauses without verifiable document evidence
            if not evidence_in_doc:
                unverified_risks_dropped += 1
                continue

            # Repair page_reference only from verified page markers; never leave a wrong page number
            if not verified_on_page and has_explicit_pages:
                matched_page = _find_evidence_page(evidence, page_text_map)
                page_ref = matched_page
                verified_on_page = matched_page is not None

            dup_idx = _is_duplicate_clause_item(
                title,
                evidence,
                risky_clauses,
                title_key='title',
                evidence_overlap_threshold=0.82,
            )
            if dup_idx is not None:
                duplicate_risks_dropped += 1
                continue

            reason = _clean_str(item.get('reason'), 1500) or explanation
            risky_clauses.append({
                'title': title,
                'category': _clean_str(item.get('category'), 100) or 'General',
                'severity': _clean_enum(item.get('severity'), VALID_LEVELS, 'medium'),
                'risk_type': _clean_enum(item.get('risk_type'), VALID_RISK_TYPES, 'potential_risk'),
                'is_confirmed_violation': False,
                'explanation': explanation,
                'reason': reason,
                'evidence': evidence,
                'evidence_verified': True,
                'evidence_match_type': 'exact_on_page' if verified_on_page and match_type == 'none' else match_type,
                'page_reference': page_ref,
                'page_verified': verified_on_page,
                'section_reference': _clean_str(item.get('section_reference'), 120),
                'potential_impact': _clean_str(item.get('potential_impact'), 1500),
                'suggested_action': _clean_str(item.get('suggested_action'), 1500),
            })

    # Sanitize missing clauses (suppress false positives directly or indirectly present + deduplicate)
    # Optional negotiable rental terms (e.g. Lock-in Period / Renewal) are routed to suggestions.
    missing_clauses: list[dict[str, Any]] = []
    optional_suggestions: list[dict[str, Any]] = []
    seen_missing_names: set[str] = set()
    missing_suppressed = 0
    optional_moved_to_suggestions = 0
    raw_missing = raw_payload.get('missing_clauses')
    if isinstance(raw_missing, list):
        for item in raw_missing[:MAX_LIST_ITEMS]:
            if not isinstance(item, dict):
                continue
            clause_name = _clean_str(item.get('clause_name'), 200)
            if not clause_name:
                continue
            norm_missing_key = _normalize_for_match(clause_name)
            if norm_missing_key in seen_missing_names:
                continue
            if _is_missing_clause_already_present(clause_name, identified_clauses, norm_full_text):
                missing_suppressed += 1
                continue
            seen_missing_names.add(norm_missing_key)
            if _is_optional_rental_clause(clause_name, document_type, identified_clauses, norm_full_text):
                optional_moved_to_suggestions += 1
                optional_suggestions.append({
                    'title': f'Consider Optional Term: {clause_name}',
                    'priority': 'low',
                    'category': 'Optional Term',
                    'recommendation': (
                        _clean_str(item.get('recommendation'), 1500)
                        or f'Consider whether adding an explicit {clause_name} term suits both parties.'
                    ),
                    'related_clause': clause_name,
                    'rationale': (
                        _clean_str(item.get('reason'), 1500)
                        or (
                            f'{clause_name} is an optional negotiable term rather than a core missing protection '
                            'because the agreement already states its term and notice/termination terms.'
                        )
                    ),
                })
                continue
            basis = _clean_str(item.get('basis'), 300)
            if was_truncated:
                trunc_suffix = ' (checked in analyzed excerpt only)'
                basis = f'{basis}{trunc_suffix}'[:300] if basis else 'Checked in analyzed excerpt only'
            missing_clauses.append({
                'clause_name': clause_name,
                'importance': _clean_enum(item.get('importance'), VALID_LEVELS, 'medium'),
                'reason': _clean_str(item.get('reason'), 1500),
                'recommendation': _clean_str(item.get('recommendation'), 1500),
                'basis': basis,
            })

    # Sanitize suggestions
    suggestions: list[dict[str, Any]] = []
    seen_suggestion_titles: set[str] = set()
    raw_suggestions = raw_payload.get('suggestions')
    if isinstance(raw_suggestions, list):
        for item in raw_suggestions[:MAX_LIST_ITEMS]:
            if not isinstance(item, dict):
                continue
            title = _clean_str(item.get('title'), 200)
            recommendation = _clean_str(item.get('recommendation'), 1500)
            if not title or not recommendation:
                continue
            norm_s_title = _normalize_for_match(title)
            seen_suggestion_titles.add(norm_s_title)
            suggestions.append({
                'title': title,
                'priority': _clean_enum(item.get('priority'), VALID_LEVELS, 'medium'),
                'category': _clean_str(item.get('category'), 100) or 'Review',
                'recommendation': recommendation,
                'related_clause': _clean_str(item.get('related_clause'), 200),
                'rationale': _clean_str(item.get('rationale'), 1500),
            })

    for opt_item in optional_suggestions:
        norm_opt = _normalize_for_match(opt_item['title'])
        if norm_opt not in seen_suggestion_titles:
            seen_suggestion_titles.add(norm_opt)
            suggestions.append(opt_item)

    risk_score, risk_level, risk_breakdown = calculate_risk_score(risky_clauses, missing_clauses)
    risk_breakdown['classification'] = classification
    risk_breakdown['verification_summary'] = {
        'verified_identified_clauses': sum(1 for c in identified_clauses if c['evidence_verified']),
        'duplicate_clauses_dropped': duplicate_clauses_dropped,
        'verified_risky_clauses': len(risky_clauses),
        'unverified_risks_dropped': unverified_risks_dropped,
        'duplicate_risks_dropped': duplicate_risks_dropped,
        'false_positive_missing_suppressed': missing_suppressed,
        'optional_missing_moved_to_suggestions': optional_moved_to_suggestions,
    }
    if doc_context.get('truncation_info'):
        risk_breakdown['truncation_info'] = doc_context['truncation_info']
    if doc_context.get('extraction_quality'):
        risk_breakdown['extraction_quality'] = doc_context['extraction_quality']

    confidence_notes: list[str] = []
    if was_truncated:
        confidence_notes.append(
            'Only a truncated excerpt of the document was analyzed; clauses or protections in the '
            'remaining text were not evaluated.'
        )
    if (doc_context.get('extraction_quality') or {}).get('manual_verification_required'):
        confidence_notes.append(
            'Document extraction included low-confidence OCR pages; verify quoted clauses and '
            'numbers manually against the original scan.'
        )
    if classification['classification_status'] in ('unsupported', 'uncertain'):
        confidence_notes.append(
            f"Document classification is '{document_type}'; standard category missing-clause "
            'checklists may not fully apply.'
        )
    if confidence_notes:
        risk_breakdown['confidence_note'] = ' '.join(confidence_notes)

    return {
        'is_legal_contract': True,
        'document_type': document_type,
        'non_legal_reason': '',
        'summary': summary,
        'identified_clauses': identified_clauses,
        'risky_clauses': risky_clauses,
        'missing_clauses': missing_clauses,
        'suggestions': suggestions,
        'risk_score': risk_score,
        'risk_level': risk_level,
        'risk_breakdown': risk_breakdown,
        'analysis_status': Analysis.AnalysisStatus.COMPLETED,
    }


def call_gemini_api(
    *,
    prompt: str,
    system_instruction: str = SYSTEM_INSTRUCTION,
    response_schema: dict[str, Any] = GEMINI_RESPONSE_SCHEMA,
) -> tuple[dict[str, Any], str]:
    """Call the Google Gemini REST API using x-goog-api-key header (never URL query params).

    Returns ``(parsed_json_payload, model_name)``.
    """
    api_key = (getattr(settings, 'GEMINI_API_KEY', '') or '').strip()
    if not api_key:
        raise AIProviderError(
            'AI analysis service is not configured. Please set GEMINI_API_KEY in the backend .env file.',
            code='missing_api_key',
            http_status=503,
        )

    model = (getattr(settings, 'GEMINI_MODEL', '') or DEFAULT_GEMINI_MODEL).strip()
    base_url = (getattr(settings, 'GEMINI_API_BASE_URL', '') or DEFAULT_GEMINI_API_BASE_URL).rstrip('/')
    timeout = int(getattr(settings, 'GEMINI_TIMEOUT_SECONDS', DEFAULT_GEMINI_TIMEOUT_SECONDS))

    endpoint = f'{base_url}/models/{model}:generateContent'
    request_body = {
        'systemInstruction': {
            'parts': [{'text': system_instruction}],
        },
        'contents': [
            {
                'role': 'user',
                'parts': [{'text': prompt}],
            }
        ],
        'generationConfig': {
            'temperature': 0.0,
            'responseMimeType': 'application/json',
            'responseSchema': response_schema,
        },
    }

    encoded_payload = json.dumps(request_body).encode('utf-8')
    req = urllib.request.Request(
        endpoint,
        data=encoded_payload,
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
        status_code = exc.code
        logger.warning('Gemini API HTTP error status=%s model=%s', status_code, model)
        if status_code in (401, 403):
            raise AIProviderError(
                'AI provider authentication failed. Please verify the configured Gemini API key.',
                code='provider_auth_error',
                http_status=502,
            ) from exc
        if status_code == 429:
            raise AIProviderError(
                'AI analysis service rate limit or quota exceeded. Please try again later.',
                code='rate_limited',
                http_status=429,
            ) from exc
        if status_code == 404:
            raise AIProviderError(
                f'Configured Gemini model "{model}" was not found or is unavailable.',
                code='model_not_found',
                http_status=502,
            ) from exc
        if status_code >= 500:
            raise AIProviderError(
                'AI analysis service is temporarily unavailable. Please try again shortly.',
                code='provider_unavailable',
                http_status=503,
            ) from exc
        raise AIProviderError(
            'AI analysis request was rejected by the provider.',
            code='provider_bad_request',
            http_status=502,
        ) from exc
    except (TimeoutError, socket.timeout) as exc:
        logger.warning('Gemini API request timed out model=%s timeout=%ss', model, timeout)
        raise AIProviderError(
            'AI analysis request timed out. Please try again with a shorter document or retry shortly.',
            code='provider_timeout',
            http_status=504,
        ) from exc
    except urllib.error.URLError as exc:
        logger.warning('Gemini API network error model=%s reason=%s', model, type(exc.reason).__name__)
        raise AIProviderError(
            'Unable to reach the AI analysis service. Please check connectivity and try again.',
            code='network_error',
            http_status=503,
        ) from exc

    try:
        envelope = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        logger.warning('Gemini API returned non-JSON HTTP envelope model=%s', model)
        raise AIProviderError(
            'AI provider returned an unreadable response.',
            code='invalid_envelope',
            http_status=502,
        ) from exc

    prompt_feedback = envelope.get('promptFeedback') or {}
    if prompt_feedback.get('blockReason'):
        raise AIProviderError(
            'The document could not be analyzed due to AI provider safety filters.',
            code='content_blocked',
            http_status=422,
        )

    candidates = envelope.get('candidates') or []
    if not candidates:
        raise AIProviderError(
            'AI provider returned no analysis candidates.',
            code='empty_candidates',
            http_status=502,
        )

    first_candidate = candidates[0] if isinstance(candidates[0], dict) else {}
    finish_reason = str(first_candidate.get('finishReason') or '').upper()
    if finish_reason == 'SAFETY':
        raise AIProviderError(
            'The analysis output was halted by AI provider safety filters.',
            code='output_blocked',
            http_status=422,
        )

    parts = (first_candidate.get('content') or {}).get('parts') or []
    text_chunks = [part.get('text', '') for part in parts if isinstance(part, dict) and part.get('text')]
    combined_text = _strip_code_fences(''.join(text_chunks))

    if not combined_text:
        raise AIProviderError(
            'AI provider returned an empty analysis payload.',
            code='empty_output',
            http_status=502,
        )

    try:
        parsed_json = json.loads(combined_text)
    except json.JSONDecodeError as exc:
        logger.warning('Gemini API model text was not valid JSON model=%s', model)
        raise AIProviderError(
            'AI provider did not return valid structured JSON.',
            code='invalid_json',
            http_status=502,
        ) from exc

    if not isinstance(parsed_json, dict):
        raise AIProviderError(
            'AI provider JSON output must be an object.',
            code='invalid_schema',
            http_status=502,
        )

    return parsed_json, model


def run_document_analysis(user, document: Document) -> Analysis:
    """Validate document, invoke Gemini AI, verify grounded output, and persist Analysis."""
    doc_context = validate_document_for_analysis(document)
    configured_model = (getattr(settings, 'GEMINI_MODEL', '') or DEFAULT_GEMINI_MODEL).strip()

    analysis = Analysis.objects.create(
        user=user,
        document=document,
        analysis_status=Analysis.AnalysisStatus.PROCESSING,
        ai_provider='google_gemini',
        ai_model=configured_model,
        disclaimer=LEGAL_DISCLAIMER,
    )

    prompt = build_analysis_prompt(
        document_title=document.title,
        file_type=document.file_type,
        page_count=document.page_count or 1,
        has_explicit_pages=doc_context['has_explicit_pages'],
        extracted_text=doc_context['prepared_text'],
        was_truncated=doc_context['was_truncated'],
    )

    try:
        raw_result, model_used = call_gemini_api(prompt=prompt)
        verified = sanitize_and_verify_analysis_payload(raw_result, doc_context)
    except AIProviderError as exc:
        analysis.analysis_status = Analysis.AnalysisStatus.FAILED
        analysis.error_message = exc.message
        analysis.risk_score = None
        analysis.risk_level = Analysis.RiskLevel.NOT_APPLICABLE
        analysis.save(
            update_fields=[
                'analysis_status',
                'error_message',
                'risk_score',
                'risk_level',
                'updated_at',
            ]
        )
        exc.analysis_id = analysis.pk
        logger.warning(
            'Analysis failed analysis_id=%s document_id=%s user_id=%s code=%s',
            analysis.pk,
            document.pk,
            user.pk,
            exc.code,
        )
        raise
    except Exception as exc:
        safe_msg = 'An unexpected error occurred while processing the document analysis.'
        analysis.analysis_status = Analysis.AnalysisStatus.FAILED
        analysis.error_message = safe_msg
        analysis.risk_score = None
        analysis.risk_level = Analysis.RiskLevel.NOT_APPLICABLE
        analysis.save(
            update_fields=[
                'analysis_status',
                'error_message',
                'risk_score',
                'risk_level',
                'updated_at',
            ]
        )
        logger.exception(
            'Unexpected analysis error analysis_id=%s document_id=%s user_id=%s',
            analysis.pk,
            document.pk,
            user.pk,
        )
        raise AIProviderError(
            safe_msg,
            code='unexpected_error',
            http_status=500,
            analysis_id=analysis.pk,
        ) from exc

    analysis.document_type = verified['document_type']
    analysis.is_legal_contract = verified['is_legal_contract']
    analysis.non_legal_reason = verified['non_legal_reason']
    analysis.summary = verified['summary']
    analysis.identified_clauses = verified['identified_clauses']
    analysis.risky_clauses = verified['risky_clauses']
    analysis.missing_clauses = verified['missing_clauses']
    analysis.suggestions = verified['suggestions']
    analysis.risk_score = verified['risk_score']
    analysis.risk_level = verified['risk_level']
    analysis.risk_breakdown = verified['risk_breakdown']
    analysis.analysis_status = verified['analysis_status']
    analysis.ai_model = model_used
    analysis.error_message = ''
    analysis.save()

    logger.info(
        'Analysis finished analysis_id=%s document_id=%s user_id=%s status=%s is_legal=%s risk_score=%s',
        analysis.pk,
        document.pk,
        user.pk,
        analysis.analysis_status,
        analysis.is_legal_contract,
        analysis.risk_score,
    )
    return analysis
