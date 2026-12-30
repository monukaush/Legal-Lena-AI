# Legal Lena AI — Accounts Module

Complete authentication, JWT session management, password lifecycle, email verification, and user profile management module built with **Django 6.1.4**, **Django REST Framework**, **Simple JWT**, and **PostgreSQL**.

---

## Features

1. **User Registration** — Validates username uniqueness (case-insensitive), email format & uniqueness (case-insensitive), password strength (Django `AUTH_PASSWORD_VALIDATORS`), password confirmation, creates a linked `UserProfile` via signal, and dispatches an email verification token.
2. **Email Login** — Custom `EmailBackend` supports case-insensitive email login alongside Django's built-in `ModelBackend` (so Django Admin and username auth continue working unchanged). Mitigates timing attacks and avoids leaking inactive account status on wrong passwords.
3. **JWT Authentication & Blacklisting** — Issues versioned access and refresh tokens (`token_version` claim), rotates & blacklists refresh tokens on refresh, and blacklists refresh tokens on logout (owner-only).
4. **Profile Management** — Retrieve and update the authenticated user's profile (`PUT`/`PATCH`). Includes owner-only enforcement (`IsProfileOwner`) returning `401` for unauthenticated and `403` for unauthorized cross-user access.
5. **Password Change** — Verifies old password, validates new password strength, prevents reusing the same password, updates password hash, increments `token_version`, and blacklists all outstanding refresh tokens.
6. **Forgot & Reset Password** — Uses Django's `PasswordResetTokenGenerator` (extended to bind email, active state, and `token_version`), returns generic responses to prevent account enumeration, enforces expiration (`PASSWORD_RESET_TIMEOUT`), and prevents token reuse.
7. **Email Verification** — Stores only **SHA-256 hashes** of single-use, expiring verification tokens in PostgreSQL. Supports resending verification emails without leaking account existence and invalidates superseded unused tokens.
8. **Rate Limiting & Safe Logging** — Endpoint-scoped DRF throttles protect registration, login, token refresh, password change, password reset, and email verification. Logs never record passwords, secret keys, or raw tokens.
9. **Django Admin Integration** — `UserAdmin` includes an inline `UserProfile`, searchable by username/email and filterable by `email_verified`. `UserProfile` and `EmailVerificationToken` are also registered directly.

---

## File Structure

```text
accounts/
├── migrations/
│   └── 0001_initial.py
├── __init__.py
├── admin.py           # UserAdmin inline, UserProfileAdmin, EmailVerificationTokenAdmin
├── apps.py            # Registers signals on ready()
├── authentication.py  # VersionedJWTAuthentication (enforces token_version revocation)
├── backends.py        # Case-insensitive EmailBackend
├── models.py          # UserProfile, EmailVerificationToken
├── permissions.py     # IsProfileOwner
├── README.md
├── serializers.py     # Request/response validation & serialization
├── signals.py         # post_save User -> UserProfile (get_or_create)
├── tests.py           # 31 automated API & security tests
├── throttles.py       # Endpoint-scoped rate limiters
├── tokens.py          # JWT, password reset, and SHA-256 email verification helpers
├── urls.py            # /api/accounts/* routes
├── utils.py           # Standard JSON envelopes, exception handler, email dispatchers
└── views.py           # API views
```

---

## Standard Response Format

### Success
```json
{
  "success": true,
  "message": "Account created successfully. Please check your email to verify your account.",
  "data": {
    "id": 1,
    "username": "monu",
    "email": "monu@example.com"
  }
}
```

### Error
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": {
    "email": ["This email is already registered."]
  }
}
```

All DRF errors (`400`, `401`, `403`, `404`, `429`) are normalized through `accounts.utils.custom_exception_handler`.

---

## API Endpoints

Base URL (local dev): `http://127.0.0.1:8000`

| Method | Endpoint | Auth | Throttle Scope | Default Rate | Frontend Page |
| ------ | -------- | ---- | -------------- | ------------ | ------------- |
| `POST` | `/api/accounts/register/` | Public | `auth_register` | `10/hour` | `RegisterPage` / `SignupPage` |
| `POST` | `/api/accounts/login/` | Public | `auth_login` | `10/minute` | `LoginPage` |
| `POST` | `/api/accounts/token/refresh/` | Public | `auth_token_refresh` | `30/minute` | Axios/Fetch interceptor |
| `POST` | `/api/accounts/logout/` | Bearer JWT | — | — | Navbar / Logout action |
| `GET` | `/api/accounts/profile/` | Bearer JWT | — | — | `ProfilePage` |
| `PUT` | `/api/accounts/profile/update/` | Bearer JWT | — | — | `ProfilePage` |
| `PATCH` | `/api/accounts/profile/update/` | Bearer JWT | — | — | `ProfilePage` |
| `GET` / `PUT` / `PATCH` | `/api/accounts/profiles/<user_id>/` | Bearer JWT (owner only; `403` otherwise) | — | — | Owner-scoped resource |
| `POST` | `/api/accounts/change-password/` | Bearer JWT | `auth_change_password` | `10/hour` | `ProfilePage` / Settings |
| `POST` | `/api/accounts/forgot-password/` | Public | `auth_password_reset` | `5/hour` | `ForgotPasswordPage` |
| `POST` | `/api/accounts/reset-password/` | Public | `auth_password_reset` | `5/hour` | `ResetPasswordPage` |
| `POST` | `/api/accounts/verify-email/` | Public | `auth_email_verification` | `10/hour` | Email verification view |
| `POST` | `/api/accounts/resend-verification/` | Public (or Bearer JWT) | `auth_email_verification` | `10/hour` | Verification banner |

---

## Endpoint Examples

### 1. Register (`POST /api/accounts/register/`)
**Request**
```json
{
  "username": "monu",
  "email": "monu@example.com",
  "password": "StrongLegal!Pass2026",
  "confirm_password": "StrongLegal!Pass2026",
  "first_name": "Monu",
  "last_name": "Sharma"
}
```
**Response (`201 Created`)**
```json
{
  "success": true,
  "message": "Account created successfully. Please check your email to verify your account.",
  "data": {
    "id": 1,
    "username": "monu",
    "email": "monu@example.com",
    "first_name": "Monu",
    "last_name": "Sharma",
    "email_verified": false,
    "date_joined": "2026-12-24T05:30:00+05:30"
  }
}
```

### 2. Login (`POST /api/accounts/login/`)
**Request**
```json
{
  "email": "monu@example.com",
  "password": "StrongLegal!Pass2026"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "tokens": {
      "refresh": "<jwt_refresh_token>",
      "access": "<jwt_access_token>"
    },
    "user": {
      "id": 1,
      "username": "monu",
      "email": "monu@example.com",
      "first_name": "Monu",
      "last_name": "Sharma",
      "email_verified": false,
      "date_joined": "2026-12-24T05:30:00+05:30"
    }
  }
}
```
- Wrong credentials return `401 Unauthorized`.
- Inactive account (with valid password) returns `403 Forbidden`.

### 3. Refresh Token (`POST /api/accounts/token/refresh/`)
**Request**
```json
{
  "refresh": "<jwt_refresh_token>"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": {
    "access": "<new_jwt_access_token>",
    "refresh": "<new_jwt_refresh_token>"
  }
}
```

### 4. Logout (`POST /api/accounts/logout/`)
**Headers:** `Authorization: Bearer <jwt_access_token>`  
**Request**
```json
{
  "refresh": "<jwt_refresh_token>"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

### 5. Get Profile (`GET /api/accounts/profile/`)
**Headers:** `Authorization: Bearer <jwt_access_token>`  
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Profile retrieved successfully",
  "data": {
    "id": 1,
    "username": "monu",
    "email": "monu@example.com",
    "first_name": "Monu",
    "last_name": "Sharma",
    "phone_number": "+91 98765 43210",
    "location": "Mumbai, India",
    "preferred_role": "Corporate Counsel",
    "experience": "5 years in contract analysis",
    "skills": "Contract Law, Compliance, M&A",
    "github_url": "https://github.com/monu",
    "linkedin_url": "https://www.linkedin.com/in/monu",
    "portfolio_url": "https://monu.example.com",
    "email_verified": true,
    "email_verified_at": "2026-12-24T05:31:00+05:30",
    "date_joined": "2026-12-24T05:30:00+05:30",
    "last_login": "2026-12-24T05:32:00+05:30",
    "created_at": "2026-12-24T05:30:00+05:30",
    "updated_at": "2026-12-24T05:32:00+05:30"
  }
}
```

### 6. Update Profile (`PUT` or `PATCH /api/accounts/profile/update/`)
**Headers:** `Authorization: Bearer <jwt_access_token>`  
**Request** (`skills` accepts either a comma-separated string or a JSON array of strings)
```json
{
  "first_name": "Monu",
  "last_name": "Sharma",
  "phone_number": "+91 98765 43210",
  "location": "Mumbai, India",
  "preferred_role": "Corporate Counsel",
  "experience": "5 years in contract analysis",
  "skills": ["Contract Law", "Compliance", "M&A"],
  "github_url": "https://github.com/monu",
  "linkedin_url": "https://www.linkedin.com/in/monu",
  "portfolio_url": "https://monu.example.com"
}
```
Read-only fields (`email`, `username`, `email_verified`, `token_version`) cannot be modified through this endpoint.

### 7. Change Password (`POST /api/accounts/change-password/`)
**Headers:** `Authorization: Bearer <jwt_access_token>`  
**Request**
```json
{
  "old_password": "StrongLegal!Pass2026",
  "new_password": "NewerSecure!Pass2027",
  "confirm_password": "NewerSecure!Pass2027"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Password changed successfully. Please log in again with your new password."
}
```
All previously issued access and refresh tokens are immediately invalidated.

### 8. Forgot Password (`POST /api/accounts/forgot-password/`)
**Request**
```json
{
  "email": "monu@example.com"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "If an account with that email exists, a password reset link has been sent."
}
```
In local development, check the Django server console output to copy `UID` and `Token`.

### 9. Reset Password (`POST /api/accounts/reset-password/`)
**Request**
```json
{
  "uid": "<uid_from_email>",
  "token": "<token_from_email>",
  "new_password": "NewerSecure!Pass2027",
  "confirm_password": "NewerSecure!Pass2027"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Password has been reset successfully. You can now log in with your new password."
}
```

### 10. Verify Email (`POST /api/accounts/verify-email/`)
**Request** (`uid` is recommended; optional)
```json
{
  "uid": "<uid_from_email>",
  "token": "<token_from_email>"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Email verified successfully.",
  "data": {
    "email": "monu@example.com",
    "email_verified": true
  }
}
```

### 11. Resend Verification (`POST /api/accounts/resend-verification/`)
**Request** (if authenticated with Bearer JWT, `email` can be omitted)
```json
{
  "email": "monu@example.com"
}
```
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "If an unverified account with that email exists, a new verification email has been sent."
}
```

---

## Environment Variables (Optional Overrides)

Existing required variables in `backend/.env` remain unchanged (`SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`).

Optional Accounts/JWT/Email variables with safe defaults:

| Variable | Default |
| -------- | ------- |
| `EMAIL_BACKEND` | `django.core.mail.backends.console.EmailBackend` |
| `EMAIL_HOST` | `localhost` |
| `EMAIL_PORT` | `587` |
| `EMAIL_USE_TLS` | `True` |
| `EMAIL_USE_SSL` | `False` |
| `EMAIL_HOST_USER` | `""` |
| `EMAIL_HOST_PASSWORD` | `""` |
| `DEFAULT_FROM_EMAIL` | `noreply@legallena.ai` |
| `FRONTEND_URL` | `http://localhost:5173` |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:5174` |
| `PASSWORD_RESET_TIMEOUT` | `3600` (1 hour) |
| `EMAIL_VERIFICATION_TIMEOUT` | `86400` (24 hours) |
| `JWT_ACCESS_TOKEN_LIFETIME_MINUTES` | `30` |
| `JWT_REFRESH_TOKEN_LIFETIME_DAYS` | `7` |
| `THROTTLE_AUTH_REGISTER` | `10/hour` |
| `THROTTLE_AUTH_LOGIN` | `10/minute` |
| `THROTTLE_AUTH_TOKEN_REFRESH` | `30/minute` |
| `THROTTLE_AUTH_PASSWORD_RESET` | `5/hour` |
| `THROTTLE_AUTH_EMAIL_VERIFICATION` | `10/hour` |
| `THROTTLE_AUTH_CHANGE_PASSWORD` | `10/hour` |

---

## Running & Testing Commands

From the project root (`Legal Lena AI/`):

```powershell
# Run Django system checks
backend\venv\Scripts\python.exe backend\manage.py check

# Apply migrations
backend\venv\Scripts\python.exe backend\manage.py migrate

# Run the Accounts automated test suite
backend\venv\Scripts\python.exe backend\manage.py test accounts --verbosity=2

# Start the development server
backend\venv\Scripts\python.exe backend\manage.py runserver
```

### Testing in Postman / Thunder Client
1. Set `Content-Type: application/json` on all requests.
2. Register a user via `POST /api/accounts/register/`. Copy `UID` and `Token` printed in the Django runserver console.
3. Verify email via `POST /api/accounts/verify-email/` with `{"uid": "...", "token": "..."}`.
4. Log in via `POST /api/accounts/login/`. Copy `data.tokens.access` and `data.tokens.refresh`.
5. For protected endpoints (`profile`, `profile/update`, `change-password`, `logout`), add header:
   `Authorization: Bearer <access_token>`
6. Test token refresh (`POST /api/accounts/token/refresh/`), password reset (`forgot-password` → copy console `UID`/`Token` → `reset-password`), and logout (`logout` with `{"refresh": "..."}`).
