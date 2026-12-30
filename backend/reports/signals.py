"""Signal handlers to remove stored report PDF files when a LegalReport is deleted."""

import logging

from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import LegalReport

logger = logging.getLogger('reports')


@receiver(post_delete, sender=LegalReport)
def delete_report_pdf_file(sender, instance: LegalReport, **kwargs):
    """Ensure orphaned PDF report binaries are removed from private media storage."""
    if instance.pdf_file:
        try:
            instance.pdf_file.delete(save=False)
            logger.info('Deleted stored report PDF file for report_id=%s', instance.pk)
        except Exception:
            logger.warning('Failed to delete stored PDF file for report_id=%s', instance.pk)
