"""URL routes for the Legal Lena AI Documents Management module."""

from django.urls import path

from .views import (
    DocumentDetailView,
    DocumentDownloadView,
    DocumentListView,
    DocumentTextView,
    DocumentUploadView,
)

app_name = 'documents'

urlpatterns = [
    path('', DocumentListView.as_view(), name='document-list'),
    path('upload/', DocumentUploadView.as_view(), name='document-upload'),
    path('<int:pk>/', DocumentDetailView.as_view(), name='document-detail'),
    path('<int:pk>/download/', DocumentDownloadView.as_view(), name='document-download'),
    path('<int:pk>/text/', DocumentTextView.as_view(), name='document-text'),
]
