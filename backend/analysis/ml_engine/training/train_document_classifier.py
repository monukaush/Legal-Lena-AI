"""Train and evaluate the TF-IDF + scikit-learn Legal Document Classifier.

Usage (from backend/):
    python -m analysis.ml_engine.training.train_document_classifier \
        --dataset path/to/documents.csv \
        --source "Dataset name / URL" \
        --license "License name (e.g., CC-BY-4.0)"
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import joblib

from analysis.ml_engine.evaluation import train_and_evaluate_text_classifier
from analysis.ml_engine.schemas import (
    DOCUMENT_CATEGORIES,
    TASK_METRICS_FILENAMES,
    TASK_MODEL_FILENAMES,
)
from analysis.ml_engine.training.dataset_schema import load_labelled_dataset

TASK_NAME = 'document_classifier'
DEFAULT_ARTIFACTS_DIR = Path(__file__).resolve().parent / 'artifacts'


def train_document_classifier_from_dataset(
    *,
    dataset_path: str | Path,
    source: str,
    license_name: str,
    notes: str = '',
    artifacts_dir: str | Path = DEFAULT_ARTIFACTS_DIR,
    test_size: float = 0.2,
    model_version: str = '1.0.0',
    production_validated: bool = False,
    allow_custom_labels: bool = False,
) -> dict:
    """Train, evaluate, and persist the document classifier artifact and metrics JSON."""
    allowed = None if allow_custom_labels else set(DOCUMENT_CATEGORIES)
    texts, labels, stats = load_labelled_dataset(
        dataset_path,
        text_field='text',
        label_field='label',
        allowed_labels=allowed,
    )

    pipeline, metadata = train_and_evaluate_text_classifier(
        texts=texts,
        labels=labels,
        task=TASK_NAME,
        dataset_info={
            'source': source,
            'license': license_name,
            'notes': notes,
            'path': str(Path(dataset_path).name),
            'cleaning_stats': stats,
        },
        test_size=test_size,
        model_version=model_version,
        production_validated=production_validated,
    )

    out_dir = Path(artifacts_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    model_path = out_dir / TASK_MODEL_FILENAMES[TASK_NAME]
    metrics_path = out_dir / TASK_METRICS_FILENAMES[TASK_NAME]

    joblib.dump({'pipeline': pipeline, 'metadata': metadata}, model_path)
    metrics_path.write_text(json.dumps(metadata, indent=2), encoding='utf-8')
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description='Train Legal Lena AI Document Classifier')
    parser.add_argument('--dataset', required=True, help='Path to labelled CSV or JSONL dataset')
    parser.add_argument('--source', required=True, help='Verified dataset source/origin')
    parser.add_argument('--license', required=True, help='Dataset license')
    parser.add_argument('--notes', default='', help='Optional provenance or preprocessing notes')
    parser.add_argument('--artifacts-dir', default=str(DEFAULT_ARTIFACTS_DIR))
    parser.add_argument('--test-size', type=float, default=0.2)
    parser.add_argument('--model-version', default='1.0.0')
    parser.add_argument('--production-validated', action='store_true')
    parser.add_argument('--allow-custom-labels', action='store_true')
    args = parser.parse_args()

    metadata = train_document_classifier_from_dataset(
        dataset_path=args.dataset,
        source=args.source,
        license_name=args.license,
        notes=args.notes,
        artifacts_dir=args.artifacts_dir,
        test_size=args.test_size,
        model_version=args.model_version,
        production_validated=args.production_validated,
        allow_custom_labels=args.allow_custom_labels,
    )
    print(json.dumps(metadata['metrics'], indent=2))
    print(f"Saved {TASK_NAME} model ({metadata['selected_model']}) to {args.artifacts_dir}")


if __name__ == '__main__':
    main()
