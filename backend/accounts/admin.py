"""Django Admin configuration for the Legal Lena AI Accounts module."""

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import EmailVerificationToken, UserProfile

User = get_user_model()


class UserProfileInline(admin.StackedInline):
    model = UserProfile
    can_delete = False
    verbose_name_plural = 'Profile'
    readonly_fields = ('created_at', 'updated_at', 'email_verified_at', 'token_version')
    fields = (
        'phone_number',
        'location',
        'preferred_role',
        'experience',
        'skills',
        'github_url',
        'linkedin_url',
        'portfolio_url',
        'email_verified',
        'email_verified_at',
        'token_version',
        'created_at',
        'updated_at',
    )


class CustomUserAdmin(BaseUserAdmin):
    inlines = (UserProfileInline,)
    list_display = (
        'username',
        'email',
        'first_name',
        'last_name',
        'is_active',
        'is_staff',
        'get_email_verified',
        'date_joined',
    )
    list_filter = ('is_active', 'is_staff', 'is_superuser', 'profile__email_verified')
    search_fields = ('username', 'email', 'first_name', 'last_name')

    @admin.display(boolean=True, description='Email Verified', ordering='profile__email_verified')
    def get_email_verified(self, obj):
        try:
            return obj.profile.email_verified
        except UserProfile.DoesNotExist:
            return False


# Re-register User with the inline profile without breaking built-in admin behavior.
if admin.site.is_registered(User):
    admin.site.unregister(User)
admin.site.register(User, CustomUserAdmin)


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = (
        'get_username',
        'get_email',
        'preferred_role',
        'location',
        'email_verified',
        'created_at',
        'updated_at',
    )
    list_filter = ('email_verified', 'created_at', 'updated_at')
    search_fields = ('user__username', 'user__email', 'user__first_name', 'user__last_name', 'location', 'preferred_role')
    readonly_fields = ('user', 'token_version', 'email_verified_at', 'created_at', 'updated_at')
    ordering = ('-created_at',)

    @admin.display(description='Username', ordering='user__username')
    def get_username(self, obj):
        return obj.user.username

    @admin.display(description='Email', ordering='user__email')
    def get_email(self, obj):
        return obj.user.email


@admin.register(EmailVerificationToken)
class EmailVerificationTokenAdmin(admin.ModelAdmin):
    list_display = ('user', 'status_display', 'created_at', 'expires_at', 'used_at')
    list_filter = ('used_at', 'expires_at', 'created_at')
    search_fields = ('user__username', 'user__email')
    readonly_fields = ('user', 'token_hash', 'created_at', 'expires_at', 'used_at')
    ordering = ('-created_at',)

    def has_add_permission(self, request):
        return False

    @admin.display(description='Status')
    def status_display(self, obj):
        if obj.is_used:
            return 'Used'
        if obj.is_expired:
            return 'Expired'
        return 'Active'
