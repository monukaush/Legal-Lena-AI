"""Model evaluation, comparison, and leakage-free training helpers (scikit-learn)."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
from typing import Any

import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    precision_recall_fscore_support,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC


def _build_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(
        lowercase=True,
        strip_accents='unicode',
        ngram_range=(1, 2),
        sublinear_tf=True,
        min_df=1,
        max_features=25000,
    )


def build_candidate_pipelines(min_class_count: int) -> dict[str, Pipeline]:
    """Build leakage-free TF-IDF + classifier pipelines for side-by-side comparison.

    Uses CalibratedClassifierCV around LinearSVC when class counts permit so all
    candidate models expose calibrated ``predict_proba`` confidence scores.
    """
    candidates: dict[str, Pipeline] = {
        'logistic_regression': Pipeline([
            ('tfidf', _build_vectorizer()),
            (
                'clf',
                LogisticRegression(
                    C=2.0,
                    max_iter=1000,
                    class_weight='balanced',
                    random_state=42,
                ),
            ),
        ]),
    }

    if min_class_count >= 3:
        cv_folds = min(3, min_class_count)
        candidates['calibrated_linear_svm'] = Pipeline([
            ('tfidf', _build_vectorizer()),
            (
                'clf',
                CalibratedClassifierCV(
                    estimator=LinearSVC(
                        C=1.0,
                        class_weight='balanced',
                        random_state=42,
                    ),
                    cv=cv_folds,
                    method='sigmoid',
                ),
            ),
        ])
    return candidates


def compute_evaluation_metrics(
    y_true: list[str],
    y_pred: list[str],
    labels: list[str],
) -> dict[str, Any]:
    """Compute real scikit-learn classification metrics with zero fabricated values."""
    accuracy = float(accuracy_score(y_true, y_pred))
    precision_macro, recall_macro, f1_macro, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=labels, average='macro', zero_division=0
    )
    precision_weighted, recall_weighted, f1_weighted, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=labels, average='weighted', zero_division=0
    )
    matrix = confusion_matrix(y_true, y_pred, labels=labels).tolist()
    report = classification_report(
        y_true,
        y_pred,
        labels=labels,
        output_dict=True,
        zero_division=0,
    )

    return {
        'accuracy': round(accuracy, 4),
        'precision_macro': round(float(precision_macro), 4),
        'recall_macro': round(float(recall_macro), 4),
        'f1_macro': round(float(f1_macro), 4),
        'precision_weighted': round(float(precision_weighted), 4),
        'recall_weighted': round(float(recall_weighted), 4),
        'f1_weighted': round(float(f1_weighted), 4),
        'confusion_matrix': {
            'labels': labels,
            'matrix': matrix,
        },
        'classification_report': report,
    }


def train_and_evaluate_text_classifier(
    *,
    texts: list[str],
    labels: list[str],
    task: str,
    dataset_info: dict[str, Any],
    test_size: float = 0.2,
    random_state: int = 42,
    model_version: str = '1.0.0',
    production_validated: bool = False,
) -> tuple[Pipeline, dict[str, Any]]:
    """Train candidate TF-IDF classifiers, compare on a held-out test split, and return the best."""
    if len(texts) != len(labels):
        raise ValueError('texts and labels must have the same length.')
    if len(texts) < 4:
        raise ValueError('At least 4 labelled samples are required to train and evaluate a classifier.')

    class_counts = Counter(labels)
    unique_labels = sorted(class_counts.keys())
    if len(unique_labels) < 2:
        raise ValueError('At least 2 distinct classes are required for supervised classification.')

    min_class_count = min(class_counts.values())
    use_stratify = min_class_count >= 2 and int(len(texts) * test_size) >= len(unique_labels)

    X_train, X_test, y_train, y_test = train_test_split(
        texts,
        labels,
        test_size=test_size,
        random_state=random_state,
        stratify=labels if use_stratify else None,
    )

    train_min_count = min(Counter(y_train).values())
    candidates = build_candidate_pipelines(train_min_count)

    model_comparison: dict[str, dict[str, Any]] = {}
    best_name = ''
    best_pipeline: Pipeline | None = None
    best_metrics: dict[str, Any] = {}
    best_f1 = -1.0

    for name, pipeline in candidates.items():
        pipeline.fit(X_train, y_train)
        y_pred = list(pipeline.predict(X_test))
        metrics = compute_evaluation_metrics(list(y_test), y_pred, unique_labels)

        cv_summary: dict[str, Any] | None = None
        if train_min_count >= 3:
            cv_splits = min(5, train_min_count)
            skf = StratifiedKFold(n_splits=cv_splits, shuffle=True, random_state=random_state)
            try:
                cv_scores = cross_val_score(pipeline, X_train, y_train, cv=skf, scoring='f1_macro')
                cv_summary = {
                    'folds': cv_splits,
                    'f1_macro_mean': round(float(np.mean(cv_scores)), 4),
                    'f1_macro_std': round(float(np.std(cv_scores)), 4),
                }
            except ValueError:
                cv_summary = None

        model_comparison[name] = {
            'f1_macro': metrics['f1_macro'],
            'accuracy': metrics['accuracy'],
            'cross_validation': cv_summary,
        }

        if metrics['f1_macro'] > best_f1 or (
            metrics['f1_macro'] == best_f1 and name == 'logistic_regression'
        ):
            best_f1 = metrics['f1_macro']
            best_name = name
            best_pipeline = pipeline
            best_metrics = metrics

    assert best_pipeline is not None

    metadata = {
        'task': task,
        'selected_model': best_name,
        'model_version': model_version,
        'trained_at': datetime.now(timezone.utc).isoformat(),
        'labels': unique_labels,
        'class_distribution': dict(sorted(class_counts.items())),
        'split': {
            'strategy': 'stratified' if use_stratify else 'random',
            'test_size': test_size,
            'random_state': random_state,
            'total_samples': len(texts),
            'train_samples': len(X_train),
            'test_samples': len(X_test),
        },
        'dataset': {
            'source': dataset_info.get('source', 'unspecified'),
            'license': dataset_info.get('license', 'unspecified'),
            'notes': dataset_info.get('notes', ''),
            'path': dataset_info.get('path', ''),
        },
        'production_validated': bool(production_validated),
        'metrics': best_metrics,
        'model_comparison': model_comparison,
    }

    return best_pipeline, metadata
