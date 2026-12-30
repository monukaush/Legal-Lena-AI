"""ML-based Legal Document Classifier using TF-IDF + scikit-learn."""

from __future__ import annotations

from typing import Any

from django.conf import settings

from .model_loader import load_model_bundle
from .preprocessing import normalize_text_for_ml
from .schemas import (
    ML_SCREENING_DISCLAIMER,
    ML_VALIDATION_WARNING,
    UNCERTAIN_LABEL,
    build_unavailable_result,
)

TASK_NAME = 'document_classifier'
DEFAULT_CONFIDENCE_THRESHOLD = 0.55


def _predict_with_probabilities(pipeline, normalized_text: str) -> tuple[str, float, list[dict[str, Any]]]:
    """Return top predicted class, calibrated confidence, and top-k probability breakdown."""
    classes = [str(c) for c in pipeline.classes_]
    if hasattr(pipeline, 'predict_proba'):
        probs = pipeline.predict_proba([normalized_text])[0]
        ranked = sorted(zip(classes, probs), key=lambda pair: float(pair[1]), reverse=True)
        top_label, top_prob = ranked[0][0], float(ranked[0][1])
        top_candidates = [
            {'label': label, 'confidence': round(float(prob), 4)}
            for label, prob in ranked[:5]
        ]
        return top_label, round(top_prob, 4), top_candidates

    pred = str(pipeline.predict([normalized_text])[0])
    return pred, 1.0, [{'label': pred, 'confidence': 1.0}]


def classify_document_text(
    text: str,
    *,
    confidence_threshold: float | None = None,
) -> dict[str, Any]:
    """Classify a legal document text using the trained joblib scikit-learn model.

    Returns ``Unknown / Uncertain`` when confidence is below the configured threshold
    or ``model_unavailable`` when no trained model artifact is installed.
    """
    normalized = normalize_text_for_ml(text)
    if not normalized or len(normalized) < 20:
        raise ValueError('Document text is too short or empty for ML classification.')

    if not getattr(settings, 'ML_ENABLED', True):
        return build_unavailable_result(TASK_NAME, 'ML classification is disabled via ML_ENABLED setting.')

    bundle = load_model_bundle(TASK_NAME)
    if bundle is None:
        return build_unavailable_result(TASK_NAME)

    threshold = float(
        confidence_threshold
        if confidence_threshold is not None
        else getattr(settings, 'ML_DOC_CONFIDENCE_THRESHOLD', DEFAULT_CONFIDENCE_THRESHOLD)
    )

    pipeline = bundle['pipeline']
    metadata = bundle.get('metadata') or {}
    raw_label, confidence, top_candidates = _predict_with_probabilities(pipeline, normalized)
    is_uncertain = confidence < threshold
    predicted_category = UNCERTAIN_LABEL if is_uncertain else raw_label
    production_validated = bool(metadata.get('production_validated', False))

    return {
        'status': 'completed',
        'task': TASK_NAME,
        'available': True,
        'predicted_category': predicted_category,
        'raw_top_category': raw_label,
        'confidence': confidence,
        'confidence_threshold': threshold,
        'is_uncertain': is_uncertain,
        'top_candidates': top_candidates,
        'model_name': metadata.get('selected_model', ''),
        'model_version': metadata.get('model_version', ''),
        'validation_status': 'validated' if production_validated else 'not_validated',
        'production_validated': production_validated,
        'warning': None if production_validated else ML_VALIDATION_WARNING,
        'disclaimer': ML_SCREENING_DISCLAIMER,
    }
