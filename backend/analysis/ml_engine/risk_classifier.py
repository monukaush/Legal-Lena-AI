"""ML-based Preliminary Risk Screening Classifier using TF-IDF + scikit-learn.

Outputs are strictly screening indicators and are NEVER legal conclusions or
determinations that a clause is illegal or unenforceable.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings

from .document_classifier import _predict_with_probabilities
from .model_loader import load_model_bundle
from .preprocessing import normalize_text_for_ml
from .schemas import (
    ML_SCREENING_DISCLAIMER,
    ML_VALIDATION_WARNING,
    UNCERTAIN_LABEL,
    build_unavailable_result,
)

TASK_NAME = 'risk_classifier'
DEFAULT_CONFIDENCE_THRESHOLD = 0.50


def predict_preliminary_risk(
    text: str,
    *,
    confidence_threshold: float | None = None,
) -> dict[str, Any]:
    """Predict preliminary Low/Medium/High Risk screening indicator for text or clause."""
    normalized = normalize_text_for_ml(text)
    if not normalized or len(normalized) < 15:
        raise ValueError('Input text is too short or empty for ML risk screening.')

    if not getattr(settings, 'ML_ENABLED', True):
        return build_unavailable_result(TASK_NAME, 'ML classification is disabled via ML_ENABLED setting.')

    bundle = load_model_bundle(TASK_NAME)
    if bundle is None:
        return build_unavailable_result(TASK_NAME)

    threshold = float(
        confidence_threshold
        if confidence_threshold is not None
        else getattr(settings, 'ML_RISK_CONFIDENCE_THRESHOLD', DEFAULT_CONFIDENCE_THRESHOLD)
    )

    pipeline = bundle['pipeline']
    metadata = bundle.get('metadata') or {}
    raw_label, confidence, top_candidates = _predict_with_probabilities(pipeline, normalized)
    is_uncertain = confidence < threshold
    production_validated = bool(metadata.get('production_validated', False))

    return {
        'status': 'completed',
        'task': TASK_NAME,
        'available': True,
        'risk_level': UNCERTAIN_LABEL if is_uncertain else raw_label,
        'raw_top_risk_level': raw_label,
        'confidence': confidence,
        'confidence_threshold': threshold,
        'is_uncertain': is_uncertain,
        'is_legal_conclusion': False,
        'top_candidates': top_candidates,
        'explanation': (
            'Preliminary ML risk prediction based on statistical text patterns from the '
            'training dataset. It is a screening indicator only and never classifies a '
            'clause or agreement as illegal, void, or unenforceable.'
        ),
        'model_name': metadata.get('selected_model', ''),
        'model_version': metadata.get('model_version', ''),
        'validation_status': 'validated' if production_validated else 'not_validated',
        'production_validated': production_validated,
        'warning': None if production_validated else ML_VALIDATION_WARNING,
        'disclaimer': ML_SCREENING_DISCLAIMER,
    }
