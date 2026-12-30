"""URL routes for the Legal Lena AI Contract Comparison module."""

from django.urls import path

from .views import ComparisonDetailView, ComparisonListCreateView

app_name = 'comparison'

urlpatterns = [
    path('', ComparisonListCreateView.as_view(), name='comparison-list-create'),
    path('<int:pk>/', ComparisonDetailView.as_view(), name='comparison-detail'),
]
