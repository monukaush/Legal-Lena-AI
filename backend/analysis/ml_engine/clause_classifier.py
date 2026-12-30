"""ML-based Legal Clause Classifier using TF-IDF + scikit-learn."""

from __future__ import annotations

from typing import Any

from django.conf import settings

from .document_classifier import _predict_with_probabilities
from .model_loader import load_model_bundle
from .preprocessing import normalize_text_for_ml, segment_clauses
from .schemas import (
    ML_SCREENING_DISCLAIMER,
    ML_VALIDATION_WARNING,
    UNCERTAIN_LABEL,
    build_unavailable_result,
)

TASK_NAME = 'clause_classifier'
DEFAULT_CONFIDENCE_THRESHOLD = 0.45


def classify_clauses(
    clauses: list[str],
    *,
    confidence_threshold: float | None = None,
) -> dict[str, Any]:
    """Classify multiple legal clauses while preserving each original clause text verbatim."""
    if not isinstance(clauses, list) or not clauses:
        raise ValueError('At least one non-empty clause string is required for ML classification.')

    cleaned_inputs = [str(c) for c in clauses if str(c or '').strip()]
    if not cleaned_inputs:
        raise ValueError('At least one non-empty clause string is required for ML classification.')

    if not getattr(settings, 'ML_ENABLED', True):
        return build_unavailable_result(TASK_NAME, 'ML classification is disabled via ML_ENABLED setting.')

    bundle = load_model_bundle(TASK_NAME)
    if bundle is None:
        return build_unavailable_result(TASK_NAME)

    threshold = float(
        confidence_threshold
        if confidence_threshold is not None
        else getattr(settings, 'ML_CLAUSE_CONFIDENCE_THRESHOLD', DEFAULT_CONFIDENCE_THRESHOLD)
    )

    pipeline = bundle['pipeline']
    metadata = bundle.get('metadata') or {}
    production_validated = bool(metadata.get('production_validated', False))

    results: list[dict[str, Any]] = []
    for idx, original_text in enumerate(cleaned_inputs):
        normalized = normalize_text_for_ml(original_text)
        if not normalized or len(normalized) < 5:
            results.append({
                'clause_index': idx,
                'original_text': original_text,
                'predicted_category': UNCERTAIN_LABEL,
                'raw_top_category': '',
                'confidence': 0.0,
                'is_uncertain': True,
                'top_candidates': [],
            })
            continue

        raw_label, confidence, top_candidates = _predict_with_probabilities(pipeline, normalized)
        is_uncertain = confidence < threshold
        results.append({
            'clause_index': idx,
            'original_text': original_text,
            'predicted_category': UNCERTAIN_LABEL if is_uncertain else raw_label,
            'raw_top_category': raw_label,
            'confidence': confidence,
            'is_uncertain': is_uncertain,
            'top_candidates': top_candidates[:3],
        })

    return {
        'status': 'completed',
        'task': TASK_NAME,
        'available': True,
        'count': len(results),
        'confidence_threshold': threshold,
        'clauses': results,
        'model_name': metadata.get('selected_model', ''),
        'model_version': metadata.get('model_version', ''),
        'validation_status': 'validated' if production_validated else 'not_validated',
        'production_validated': production_validated,
        'warning': None if production_validated else ML_VALIDATION_WARNING,
        'disclaimer': ML_SCREENING_DISCLAIMER,
    }


def classify_document_clauses(
    document_text: str,
    *,
    confidence_threshold: float | None = None,
) -> dict[str, Any]:
    """Segment extracted document text into clauses and classify every clause."""
    segments = segment_clauses(document_text)
    if not segments:
        raise ValueError('Document text contains no segmentable clauses for ML classification.')
    return classify_clauses(segments, confidence_threshold=confidence_threshold)
