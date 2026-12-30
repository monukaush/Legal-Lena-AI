"""Safe file cleanup signals for Document deletions."""

import logging

from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import Document

logger = logging.getLogger('documents')


@receiver(post_delete, sender=Document, dispatch_uid='documents_delete_stored_file')
def delete_document_file_on_record_delete(sender, instance: Document, **kwargs):
    """Remove the physical file from storage after DB deletion commits.

    Missing files are ignored safely so deletion never leaves broken errors.
    """
    file_name = instance.file.name if instance.file else None
    storage = instance.file.storage if instance.file else None
    document_id = instance.pk
    if not file_name or not storage:
        return

    def _remove_file():
        try:
            if storage.exists(file_name):
                storage.delete(file_name)
                logger.info('Deleted stored document file for document_id=%s', document_id)
        except Exception:  # pragma: no cover - defensive runtime guard
            logger.exception('Failed to delete stored file for document_id=%s', document_id)

    transaction.on_commit(_remove_file)
