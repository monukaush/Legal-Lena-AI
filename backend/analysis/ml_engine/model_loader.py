"""Thread-safe lazy loader and metadata registry for saved joblib ML models."""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any

import joblib
from django.conf import settings

from .schemas import (
    ML_VALIDATION_WARNING,
    TASK_METRICS_FILENAMES,
    TASK_MODEL_FILENAMES,
)

logger = logging.getLogger('analysis')

_LOCK = threading.RLock()
_MODEL_CACHE: dict[str, dict[str, Any]] = {}


def get_artifacts_dir() -> Path:
    """Resolve the directory holding trained .joblib models and *_metrics.json files."""
    configured = getattr(settings, 'ML_ARTIFACTS_DIR', None)
    if configured:
        return Path(configured)
    return Path(__file__).resolve().parent / 'training' / 'artifacts'


def clear_model_cache() -> None:
    """Clear in-memory model cache (useful after retraining or in tests)."""
    with _LOCK:
        _MODEL_CACHE.clear()


def _load_metrics_file(metrics_path: Path) -> dict[str, Any]:
    if not metrics_path.is_file():
        return {}
    try:
        data = json.loads(metrics_path.read_text(encoding='utf-8'))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError) as exc:
        logger.warning('Failed to read ML metrics file path=%s error=%s', metrics_path.name, type(exc).__name__)
        return {}


def load_model_bundle(task: str, *, force_reload: bool = False) -> dict[str, Any] | None:
    """Load a joblib model bundle and its metrics JSON from disk.

    Returns a dictionary ``{'pipeline': ..., 'metadata': ..., 'path': ...}``
    or ``None`` when the artifact does not exist or cannot be loaded safely.
    """
    model_filename = TASK_MODEL_FILENAMES.get(task)
    metrics_filename = TASK_METRICS_FILENAMES.get(task)
    if not model_filename or not metrics_filename:
        return None

    artifacts_dir = get_artifacts_dir()
    model_path = artifacts_dir / model_filename
    metrics_path = artifacts_dir / metrics_filename

    with _LOCK:
        if not force_reload and task in _MODEL_CACHE:
            cached = _MODEL_CACHE[task]
            # Reload automatically if path changed (e.g. override_settings in tests)
            if cached.get('path') == str(model_path):
                return cached

        if not model_path.is_file():
            return None

        try:
            loaded = joblib.load(model_path)
        except Exception as exc:
            logger.warning(
                'Failed to load ML artifact task=%s path=%s error=%s',
                task,
                model_path.name,
                type(exc).__name__,
            )
            return None

        # Support either a dict bundle {'pipeline': ..., 'metadata': ...} or bare sklearn pipeline.
        if isinstance(loaded, dict) and 'pipeline' in loaded:
            pipeline = loaded['pipeline']
            embedded_meta = loaded.get('metadata') if isinstance(loaded.get('metadata'), dict) else {}
        else:
            pipeline = loaded
            embedded_meta = {}

        file_metrics = _load_metrics_file(metrics_path)
        metadata = {**embedded_meta, **file_metrics}

        bundle = {
            'task': task,
            'pipeline': pipeline,
            'metadata': metadata,
            'path': str(model_path),
        }
        _MODEL_CACHE[task] = bundle
        return bundle


def get_model_info(task: str) -> dict[str, Any]:
    """Return availability, dataset provenance, and evaluation metrics for a model task."""
    artifacts_dir = get_artifacts_dir()
    model_filename = TASK_MODEL_FILENAMES.get(task)
    metrics_filename = TASK_METRICS_FILENAMES.get(task)

    if not model_filename or not metrics_filename:
        return {
            'task': task,
            'available': False,
            'status': 'unknown_task',
            'validation_status': 'not_validated',
        }

    model_path = artifacts_dir / model_filename
    metrics_path = artifacts_dir / metrics_filename
    metrics = _load_metrics_file(metrics_path)
    available = model_path.is_file()

    if not available:
        return {
            'task': task,
            'available': False,
            'status': 'not_trained',
            'model_file': model_filename,
            'validation_status': 'not_validated',
            'production_validated': False,
            'warning': ML_VALIDATION_WARNING,
            'dataset': metrics.get('dataset') or None,
            'metrics': None,
        }

    bundle = load_model_bundle(task)
    metadata = (bundle or {}).get('metadata') or metrics
    production_validated = bool(metadata.get('production_validated', False))

    return {
        'task': task,
        'available': True,
        'status': 'ready' if bundle is not None else 'load_error',
        'model_file': model_filename,
        'model_name': metadata.get('selected_model') or '',
        'model_version': metadata.get('model_version') or '',
        'trained_at': metadata.get('trained_at') or '',
        'labels': metadata.get('labels') or [],
        'validation_status': 'validated' if production_validated else 'not_validated',
        'production_validated': production_validated,
        'warning': None if production_validated else ML_VALIDATION_WARNING,
        'dataset': metadata.get('dataset') or None,
        'split': metadata.get('split') or None,
        'metrics': metadata.get('metrics') or None,
        'model_comparison': metadata.get('model_comparison') or None,
    }


def get_all_models_info() -> dict[str, Any]:
    """Return registry status and evaluation metrics for all Phase 9 ML models."""
    models = {task: get_model_info(task) for task in TASK_MODEL_FILENAMES}
    any_available = any(item.get('available') for item in models.values())
    all_validated = all(item.get('production_validated') for item in models.values())
    return {
        'ml_enabled': bool(getattr(settings, 'ML_ENABLED', True)),
        'artifacts_dir': str(get_artifacts_dir()),
        'any_model_available': any_available,
        'all_models_validated': all_validated,
        'models': models,
    }
