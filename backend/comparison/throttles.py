"""Rate limiting throttles for AI contract comparison requests."""

from rest_framework.throttling import UserRateThrottle


class ContractComparisonThrottle(UserRateThrottle):
    scope = 'contract_comparison'
