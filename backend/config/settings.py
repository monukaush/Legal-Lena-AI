"""
Django settings for config project.
"""

from datetime import timedelta
from pathlib import Path
import os
from dotenv import load_dotenv
import dj_database_url
# Build paths
BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from backend/.env
load_dotenv(BASE_DIR / ".env")


# SECURITY
SECRET_KEY = os.getenv("SECRET_KEY")

if not SECRET_KEY:
    raise ValueError("SECRET_KEY is missing from .env file")

DEBUG = os.getenv("DEBUG", "False").lower() == "true"

ALLOWED_HOSTS = os.getenv(
    "ALLOWED_HOSTS", "localhost,127.0.0.1"
).split(",")


# Application definition

INSTALLED_APPS = [
    # Django Default Apps
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third-party Apps
    'rest_framework',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',

    # Legal Lena AI Apps
    'accounts',
    'documents',
    'analysis',
    'chatbot',
    'comparison',
    'reports',
]
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]


ROOT_URLCONF = 'config.urls'


TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]


WSGI_APPLICATION = 'config.wsgi.application'


# DATABASE CONFIGURATION - PostgreSQL


if os.getenv('DATABASE_URL'):
    DATABASES = {
        'default': dj_database_url.parse(
            os.getenv('DATABASE_URL'),
            conn_max_age=600,
            ssl_require=True
        )
    }
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': os.getenv('DB_NAME'),
            'USER': os.getenv('DB_USER'),
            'PASSWORD': os.getenv('DB_PASSWORD'),
            'HOST': os.getenv('DB_HOST', 'localhost'),
            'PORT': os.getenv('DB_PORT', '5432'),
        }
    }


# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'Asia/Kolkata'

USE_I18N = True

USE_TZ = True


# Static & Media files (private uploaded documents; never publicly served by default)
STATIC_URL = 'static/'
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'
SERVE_MEDIA_IN_DEBUG = os.getenv('SERVE_MEDIA_IN_DEBUG', 'False').lower() == 'true'

# Document Upload & Extraction Settings
MAX_DOCUMENT_UPLOAD_SIZE = int(os.getenv('MAX_DOCUMENT_UPLOAD_SIZE', str(15 * 1024 * 1024)))
MIN_EXTRACTABLE_TEXT_CHARS = int(os.getenv('MIN_EXTRACTABLE_TEXT_CHARS', '30'))

# OCR Settings (Tesseract OCR for scanned/image-based PDF pages)
OCR_ENABLED = os.getenv('OCR_ENABLED', 'True').lower() == 'true'
TESSERACT_CMD = os.getenv('TESSERACT_CMD', '').strip()
OCR_LANGUAGE = os.getenv('OCR_LANGUAGE', 'eng').strip()
OCR_RENDER_DPI = int(os.getenv('OCR_RENDER_DPI', '250'))
OCR_CONFIG = os.getenv('OCR_CONFIG', '--oem 3 --psm 6').strip()
MIN_PAGE_TEXT_CHARS = int(os.getenv('MIN_PAGE_TEXT_CHARS', '30'))
OCR_LOW_CONFIDENCE_THRESHOLD = float(os.getenv('OCR_LOW_CONFIDENCE_THRESHOLD', '70.0'))

# AI Document Analysis (Google Gemini API) Settings
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '').strip()
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-3.5-flash-lite').strip()
GEMINI_API_BASE_URL = os.getenv(
    'GEMINI_API_BASE_URL',
    'https://generativelanguage.googleapis.com/v1beta',
).strip()
GEMINI_TIMEOUT_SECONDS = int(os.getenv('GEMINI_TIMEOUT_SECONDS', '60'))
MIN_ANALYSIS_TEXT_CHARS = int(os.getenv('MIN_ANALYSIS_TEXT_CHARS', '100'))
MIN_ANALYSIS_WORDS = int(os.getenv('MIN_ANALYSIS_WORDS', '15'))
MAX_ANALYSIS_INPUT_CHARS = int(os.getenv('MAX_ANALYSIS_INPUT_CHARS', '120000'))

# AI RAG Chatbot Settings (verified Gemini embedding model: gemini-embedding-001)
GEMINI_EMBEDDING_MODEL = os.getenv('GEMINI_EMBEDDING_MODEL', 'gemini-embedding-001').strip()
GEMINI_EMBEDDING_DIMENSIONS = int(os.getenv('GEMINI_EMBEDDING_DIMENSIONS', '768'))
CHATBOT_CHUNK_SIZE = int(os.getenv('CHATBOT_CHUNK_SIZE', '1200'))
CHATBOT_CHUNK_OVERLAP = int(os.getenv('CHATBOT_CHUNK_OVERLAP', '200'))
CHATBOT_TOP_K = int(os.getenv('CHATBOT_TOP_K', '5'))
CHATBOT_MIN_SIMILARITY = float(os.getenv('CHATBOT_MIN_SIMILARITY', '0.35'))
CHATBOT_HYBRID_ALPHA = float(os.getenv('CHATBOT_HYBRID_ALPHA', '0.75'))


# Authentication Backends (email login + default Django username login)
AUTHENTICATION_BACKENDS = [
    'accounts.backends.EmailBackend',
    'django.contrib.auth.backends.ModelBackend',
]


# Email configuration (environment-based; console backend by default for local dev)
EMAIL_BACKEND = os.getenv('EMAIL_BACKEND', 'django.core.mail.backends.console.EmailBackend')
EMAIL_HOST = os.getenv('EMAIL_HOST', 'localhost')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'True').lower() == 'true'
EMAIL_USE_SSL = os.getenv('EMAIL_USE_SSL', 'False').lower() == 'true'
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', 'noreply@legallena.ai')

# Frontend URL used in email verification and password reset links
FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:5173')

# Token expiration durations (seconds)
PASSWORD_RESET_TIMEOUT = int(os.getenv('PASSWORD_RESET_TIMEOUT', str(60 * 60)))
EMAIL_VERIFICATION_TIMEOUT = int(os.getenv('EMAIL_VERIFICATION_TIMEOUT', str(60 * 60 * 24)))


# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
# CORS Configuration
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        'CORS_ALLOWED_ORIGINS',
        'http://localhost:5173,http://localhost:5174',
    ).split(',')
    if origin.strip()
]

# CSRF Trusted Origins (env-driven; no hardcoded production domains)
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.getenv('CSRF_TRUSTED_ORIGINS', '').split(',')
    if origin.strip()
]

# Production Security Headers, HTTPS & Cookie Settings (environment-gated; safe for HTTP in DEBUG=True)
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = os.getenv('SECURE_REFERRER_POLICY', 'same-origin').strip()
X_FRAME_OPTIONS = os.getenv('X_FRAME_OPTIONS', 'DENY').strip()
SECURE_CROSS_ORIGIN_OPENER_POLICY = os.getenv(
    'SECURE_CROSS_ORIGIN_OPENER_POLICY',
    'same-origin',
).strip()

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = os.getenv('SESSION_COOKIE_SAMESITE', 'Lax').strip()
CSRF_COOKIE_SAMESITE = os.getenv('CSRF_COOKIE_SAMESITE', 'Lax').strip()

_default_prod_secure = 'False' if DEBUG else 'True'
SECURE_SSL_REDIRECT = (
    os.getenv('SECURE_SSL_REDIRECT', _default_prod_secure).strip().lower() == 'true'
)
SESSION_COOKIE_SECURE = (
    os.getenv('SESSION_COOKIE_SECURE', _default_prod_secure).strip().lower() == 'true'
)
CSRF_COOKIE_SECURE = (
    os.getenv('CSRF_COOKIE_SECURE', _default_prod_secure).strip().lower() == 'true'
)

SECURE_HSTS_SECONDS = int(
    os.getenv('SECURE_HSTS_SECONDS', '0' if DEBUG else '31536000')
)
SECURE_HSTS_INCLUDE_SUBDOMAINS = (
    os.getenv('SECURE_HSTS_INCLUDE_SUBDOMAINS', _default_prod_secure).strip().lower() == 'true'
)
SECURE_HSTS_PRELOAD = (
    os.getenv('SECURE_HSTS_PRELOAD', _default_prod_secure).strip().lower() == 'true'
)

# Opt-in reverse proxy TLS header support (enable only behind a trusted proxy like Nginx/ALB)
if os.getenv('SECURE_PROXY_SSL_HEADER_ENABLED', 'False').strip().lower() == 'true':
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
if os.getenv('USE_X_FORWARDED_HOST', 'False').strip().lower() == 'true':
    USE_X_FORWARDED_HOST = True

# Django REST Framework Configuration
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'accounts.authentication.VersionedJWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'EXCEPTION_HANDLER': 'accounts.utils.custom_exception_handler',
    'DEFAULT_THROTTLE_RATES': {
        'auth_register': os.getenv('THROTTLE_AUTH_REGISTER', '10/hour'),
        'auth_login': os.getenv('THROTTLE_AUTH_LOGIN', '10/minute'),
        'auth_token_refresh': os.getenv('THROTTLE_AUTH_TOKEN_REFRESH', '30/minute'),
        'auth_password_reset': os.getenv('THROTTLE_AUTH_PASSWORD_RESET', '5/hour'),
        'auth_email_verification': os.getenv('THROTTLE_AUTH_EMAIL_VERIFICATION', '10/hour'),
        'auth_change_password': os.getenv('THROTTLE_AUTH_CHANGE_PASSWORD', '10/hour'),
        'document_upload': os.getenv('THROTTLE_DOCUMENT_UPLOAD', '30/hour'),
        'document_analysis': os.getenv('THROTTLE_DOCUMENT_ANALYSIS', '20/hour'),
        'chatbot_message': os.getenv('THROTTLE_CHATBOT_MESSAGE', '60/hour'),
        'contract_comparison': os.getenv('THROTTLE_CONTRACT_COMPARISON', '20/hour'),
    },
}

# Simple JWT Configuration
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(
        minutes=int(os.getenv('JWT_ACCESS_TOKEN_LIFETIME_MINUTES', '30'))
    ),
    'REFRESH_TOKEN_LIFETIME': timedelta(
        days=int(os.getenv('JWT_REFRESH_TOKEN_LIFETIME_DAYS', '7'))
    ),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_TOKEN_CLASSES': ('rest_framework_simplejwt.tokens.AccessToken',),
}

# Logging (never logs passwords, secret keys, or raw tokens)
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'standard': {
            'format': '[{asctime}] {levelname} {name}: {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'standard',
        },
    },
    'loggers': {
        'accounts': {
            'handlers': ['console'],
            'level': os.getenv('ACCOUNTS_LOG_LEVEL', 'INFO'),
            'propagate': False,
        },
        'documents': {
            'handlers': ['console'],
            'level': os.getenv('DOCUMENTS_LOG_LEVEL', 'INFO'),
            'propagate': False,
        },
        'analysis': {
            'handlers': ['console'],
            'level': os.getenv('ANALYSIS_LOG_LEVEL', 'INFO'),
            'propagate': False,
        },
        'chatbot': {
            'handlers': ['console'],
            'level': os.getenv('CHATBOT_LOG_LEVEL', 'INFO'),
            'propagate': False,
        },
        'comparison': {
            'handlers': ['console'],
            'level': os.getenv('COMPARISON_LOG_LEVEL', 'INFO'),
            'propagate': False,
        },
        'reports': {
            'handlers': ['console'],
            'level': os.getenv('REPORTS_LOG_LEVEL', 'INFO'),
            'propagate': False,
        },
    },
}