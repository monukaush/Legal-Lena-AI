"""Phase 9 ML-Based Legal Intelligence engine for Legal Lena AI.

Provides modular scikit-learn TF-IDF classifiers kept strictly separate from
Google Gemini generative analysis:
- Document classification
- Clause classification (preserving original text)
- Preliminary risk screening prediction
- Model registry & evaluation metrics
"""

from .clause_classifier import classify_clauses, classify_document_clauses
from .document_classifier import classify_document_text
from .model_loader import (
    clear_model_cache,
    get_all_models_info,
    get_artifacts_dir,
    get_model_info,
)
from .risk_classifier import predict_preliminary_risk
from .schemas import (
    CLAUSE_CATEGORIES,
    DOCUMENT_CATEGORIES,
    ML_SCREENING_DISCLAIMER,
    ML_VALIDATION_WARNING,
    RISK_CATEGORIES,
    UNCERTAIN_LABEL,
)

__all__ = [
    'CLAUSE_CATEGORIES',
    'DOCUMENT_CATEGORIES',
    'ML_SCREENING_DISCLAIMER',
    'ML_VALIDATION_WARNING',
    'RISK_CATEGORIES',
    'UNCERTAIN_LABEL',
    'classify_clauses',
    'classify_document_clauses',
    'classify_document_text',
    'clear_model_cache',
    'get_all_models_info',
    'get_artifacts_dir',
    'get_model_info',
    'predict_preliminary_risk',
]
