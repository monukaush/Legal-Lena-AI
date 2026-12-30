"""Rate limiting for AI document analysis requests."""

from rest_framework.throttling import UserRateThrottle


class DocumentAnalysisThrottle(UserRateThrottle):
    scope = 'document_analysis'
