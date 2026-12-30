"""URL routes for the Legal Lena AI Document Analysis module."""

from django.urls import path

from .views import (
    AnalysisDetailView,
    AnalysisListView,
    AnalyzeDocumentView,
)

app_name = 'analysis'

urlpatterns = [
    path('', AnalysisListView.as_view(), name='analysis-list'),
    path('analyze/', AnalyzeDocumentView.as_view(), name='analysis-analyze'),
    path('<int:pk>/', AnalysisDetailView.as_view(), name='analysis-detail'),
]
