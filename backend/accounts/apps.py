from django.apps import AppConfig


class AccountsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'accounts'
    verbose_name = 'Accounts & Authentication'

    def ready(self) -> None:
        # Register signal handlers without causing circular imports.
        from . import signals  # noqa: F401
