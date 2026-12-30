"""Rate limiting for document uploads."""

from rest_framework.throttling import UserRateThrottle


class DocumentUploadThrottle(UserRateThrottle):
    scope = 'document_upload'
