"""Text preprocessing and clause segmentation utilities for Legal Lena AI ML pipelines.

Preserves original clause text verbatim during segmentation so downstream citations
and UI views never mutate user document content.
"""

from __future__ import annotations

import re

from documents.services import PAGE_MARKER_PATTERN

WHITESPACE_RE = re.compile(r'\s+')
CONTROL_CHARS_RE = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]')
CLAUSE_SPLIT_RE = re.compile(
    r'\n{2,}|\n(?=\s*(?:\d{1,2}\.(?:\d{1,2})?\s+|Clause\s+\d+|Section\s+\d+|Article\s+\d+|[A-Z][A-Z\s&/\-]{4,}:))'
)

MIN_CLAUSE_CHARS = 25
MAX_CLAUSES_PER_DOCUMENT = 200


def strip_page_markers(text: str) -> str:
    """Remove synthetic '--- Page N ---' markers added during extraction."""
    if not text:
        return ''
    return PAGE_MARKER_PATTERN.sub(' ', text)


def normalize_text_for_ml(text: str) -> str:
    """Clean and normalize legal text for TF-IDF feature extraction.

    Keeps letters (including Devanagari), digits, currency/percentage signs,
    and basic punctuation meaningful in legal contracts.
    """
    if not text:
        return ''
    cleaned = strip_page_markers(text)
    cleaned = CONTROL_CHARS_RE.sub(' ', cleaned)
    cleaned = cleaned.lower()
    cleaned = re.sub(r'[^a-z0-9\u0900-\u097f%$₹€£.,;:()/\-\s]', ' ', cleaned)
    cleaned = WHITESPACE_RE.sub(' ', cleaned).strip()
    return cleaned


def segment_clauses(text: str, *, max_clauses: int = MAX_CLAUSES_PER_DOCUMENT) -> list[str]:
    """Split extracted document text into candidate clauses while preserving exact original text."""
    if not text:
        return []

    raw = CONTROL_CHARS_RE.sub('', strip_page_markers(text)).strip()
    if not raw:
        return []

    blocks = [block.strip() for block in CLAUSE_SPLIT_RE.split(raw) if block and block.strip()]
    clauses: list[str] = []
    for block in blocks:
        if len(block) < MIN_CLAUSE_CHARS:
            continue
        clauses.append(block)
        if len(clauses) >= max_clauses:
            break

    # Fallback: if no paragraph/heading splits matched, treat entire text as one block if substantial.
    if not clauses and len(raw) >= MIN_CLAUSE_CHARS:
        clauses.append(raw)

    return clauses
