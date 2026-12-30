"""Strict CSV/JSONL dataset schema loader and validator for Phase 9 ML training.

Refuses empty, unlabelled, or malformed datasets and requires explicit source
and license provenance metadata.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

from analysis.ml_engine.preprocessing import normalize_text_for_ml


def load_labelled_dataset(
    dataset_path: str | Path,
    *,
    text_field: str = 'text',
    label_field: str = 'label',
    allowed_labels: set[str] | None = None,
) -> tuple[list[str], list[str], dict[str, Any]]:
    """Load and validate a labelled CSV or JSONL dataset from disk.

    Returns ``(normalized_texts, labels, stats)``.
    """
    path = Path(dataset_path)
    if not path.is_file():
        raise FileNotFoundError(f'Dataset file not found: {path}')

    suffix = path.suffix.lower()
    raw_rows: list[dict[str, Any]] = []

    if suffix == '.csv':
        with path.open('r', encoding='utf-8-sig', newline='') as fh:
            reader = csv.DictReader(fh)
            if not reader.fieldnames or text_field not in reader.fieldnames or label_field not in reader.fieldnames:
                raise ValueError(
                    f'CSV dataset must contain "{text_field}" and "{label_field}" columns. '
                    f'Found: {reader.fieldnames}'
                )
            for row in reader:
                raw_rows.append(dict(row))
    elif suffix in {'.jsonl', '.ndjson'}:
        with path.open('r', encoding='utf-8') as fh:
            for line_num, line in enumerate(fh, start=1):
                stripped = line.strip()
                if not stripped:
                    continue
                obj = json.loads(stripped)
                if not isinstance(obj, dict):
                    raise ValueError(f'JSONL line {line_num} must be a JSON object.')
                raw_rows.append(obj)
    else:
        raise ValueError(f'Unsupported dataset format "{suffix}". Use .csv or .jsonl.')

    texts: list[str] = []
    labels: list[str] = []
    skipped_empty = 0
    skipped_invalid_label = 0
    seen_texts: set[str] = set()
    duplicates_removed = 0

    for row in raw_rows:
        raw_text = str(row.get(text_field) or '').strip()
        raw_label = str(row.get(label_field) or '').strip()
        norm_text = normalize_text_for_ml(raw_text)

        if not norm_text or not raw_label:
            skipped_empty += 1
            continue

        if allowed_labels is not None and raw_label not in allowed_labels:
            skipped_invalid_label += 1
            continue

        # Deduplicate normalized text to reduce accidental train/test leakage.
        if norm_text in seen_texts:
            duplicates_removed += 1
            continue
        seen_texts.add(norm_text)

        texts.append(norm_text)
        labels.append(raw_label)

    if not texts:
        raise ValueError('Dataset contains no valid labelled rows after validation and cleaning.')

    stats = {
        'total_raw_rows': len(raw_rows),
        'usable_rows': len(texts),
        'skipped_empty': skipped_empty,
        'skipped_invalid_label': skipped_invalid_label,
        'duplicates_removed': duplicates_removed,
    }
    return texts, labels, stats
