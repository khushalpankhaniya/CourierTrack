# CourierTrack Lite API

This document describes the HTTP endpoints currently implemented by the
backend. The API currently provides health and authentication endpoints; parcel,
run, rider-management, and other operational endpoints are not implemented yet.

## Base URL and interactive reference

For local development, the API base URL is `http://localhost:8000`.
FastAPI's interactive API reference is available at `http://localhost:8000/docs`
while the backend is running.

## Browser and request requirements

- The frontend origin must match `FRONTEND_ORIGIN` exactly. For example:
  `http://localhost:5173`.
- Every non-GET request must include that exact `Origin` header or the backend
  returns `403 FORBIDDEN`. Browser requests should be made from the configured
  frontend origin.
- CORS allows credentials only from `FRONTEND_ORIGIN`. Browser clients must
  include cookies (`credentials: "include"` for `fetch`, or
  `withCredentials: true` for Axios).
- Authentication uses HttpOnly cookies, not bearer tokens in request headers.
- `COOKIE_SECURE=false` is permitted only with local HTTP during `ENV=dev`.
  Production deployments should use HTTPS and `COOKIE_SECURE=true`.

## Endpoints

### `GET /health`

Simple liveness check. No authentication required.

**Response `200`:**

```json
{
  "status": "ok"
}
```

### `POST /auth/code/request`

Request a six-digit sign-in code by email. No authentication required.

**Request:**

```json
{
  "email": "admin@example.com"
}
```

Email is validated and normalized to lowercase. Only an existing `active`
account receives an email. Unknown, invited, and deactivated accounts receive
the same response, so this endpoint does not reveal which emails are registered.

**Response `200`:**

```json
{
  "message": "If this email has an account, a code was sent."
}
```

This same response is also used when the resend cooldown or request limits
suppress an email. A user can receive at most one code per 60 seconds. In
`ENV=dev`, the code is printed in the backend console; outside development, SMTP
must be configured.

### `POST /auth/code/verify`

Check a code and, if valid, sign in. No authentication required.

**Request:**

```json
{
  "email": "admin@example.com",
  "code": "123456"
}
```

The code must contain exactly six digits. It must be the latest unused,
unexpired code for an active account. It expires after `CODE_TTL_MIN` minutes
(10 by default). Incorrect attempts are recorded; a code is unusable after five
wrong attempts. Unknown account, invalid code, and expired code share the same
error.

**Response `200`:**

```json
{
  "id": 1,
  "name": "Admin Name",
  "email": "admin@example.com",
  "role": "admin"
}
```

The response also sets the `access_token` and `refresh_token` cookies described
below.

### `POST /auth/refresh`

Rotate the refresh token and issue a new access token. The browser must send its
`refresh_token` cookie. No JSON body is needed.

**Response `200`:**

```json
{
  "message": "Session refreshed."
}
```

The response replaces both authentication cookies. Expired, revoked, unknown,
or replayed refresh tokens receive `401 UNAUTHENTICATED`. Reusing an already
revoked refresh token also revokes the associated rotated session chain.

### `POST /auth/logout`

Revoke the current refresh session, if present, and clear both authentication
cookies. No JSON body is needed.

**Response `200`:**

```json
{
  "message": "Logged out."
}
```

### `GET /me`

Return the current user's profile. Requires a valid `access_token` cookie and
an account whose status is still `active`.

**Response `200`:**

```json
{
  "id": 1,
  "name": "Admin Name",
  "email": "admin@example.com",
  "role": "admin"
}
```

The user is loaded from the database for every request. If the account is
deactivated, the endpoint immediately returns `401 UNAUTHENTICATED`, even if
the cookie has not expired.

## Authentication cookies

| Cookie | Purpose | Lifetime by default | Path | Important flags |
|---|---|---:|---|---|
| `access_token` | Signed JWT for authenticated requests | 15 minutes | `/` | HttpOnly, SameSite=Lax, Secure according to `COOKIE_SECURE` |
| `refresh_token` | Random secret used only to rotate the session | 7 days | `/auth` | HttpOnly, SameSite=Lax, Secure according to `COOKIE_SECURE` |

The server stores only a SHA-256 hash of the refresh secret. The access JWT
contains the user ID and role, but protected requests still reload the user
record so database status changes take effect immediately.

## Errors

Authentication errors use this JSON shape:

```json
{
  "detail": {
    "code": "INVALID_CODE",
    "message": "The code is invalid or expired."
  }
}
```

| HTTP status | Error code | Meaning |
|---:|---|---|
| `400` | `INVALID_CODE` | Code is wrong, expired, used, or there is no eligible account/code |
| `401` | `UNAUTHENTICATED` | Missing/invalid access cookie or invalid refresh session |
| `403` | `FORBIDDEN` | Origin is not allowed, or an implemented role guard rejects the role |
| `429` | `RATE_LIMITED` | Code verification exceeded its email or IP limit |
| `422` | FastAPI validation response | Request JSON or fields do not match the endpoint schema |

Code-request throttling deliberately returns the same `200` response as a
normal request rather than exposing whether an email/IP is currently limited.

## Rate limits

Limits use a sliding 60-second window:

| Operation | Per email | Per IP |
|---|---:|---:|
| Request a code | 5 requests | 20 requests |
| Verify a code | 10 attempts | 30 attempts |

The current limiter is in-process memory. If the API runs multiple worker
processes or replicas, each has its own counters; use a shared limiter store
before relying on these limits across replicas.

## Configuration affecting the API

Settings are loaded from environment variables (or `backend/.env`):

| Setting | Default | Purpose |
|---|---|---|
| `ENV` | `dev` | Select development email behavior and security checks |
| `JWT_SECRET` | Local-development placeholder | Signs access JWTs; replace outside local development |
| `CODE_HASH_SECRET` | Local-development placeholder | HMAC key for one-time code digests |
| `ACCESS_TTL_MIN` | `15` | Access-cookie/JWT lifetime |
| `REFRESH_TTL_DAYS` | `7` | Refresh-session lifetime |
| `CODE_TTL_MIN` | `10` | Sign-in code lifetime |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Sole allowed credentialed browser origin |
| `COOKIE_SECURE` | `false` | Adds Secure cookie flag; false is local HTTP dev only |
| `DEV_FIXED_CODE` | unset | Optional six-digit fixed code; development only |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | SMTP not configured | Email delivery outside development |

## Example command-line flow

The examples below use `curl.exe` from PowerShell. Use the same `Origin` value
as `FRONTEND_ORIGIN`.

```powershell
$origin = "http://localhost:5173"
curl.exe -i http://localhost:8000/auth/code/request `
  -H "Origin: $origin" `
  -H "Content-Type: application/json" `
  --data '{"email":"admin@example.com"}'
```

After reading the development code from the backend console, verify it and save
the returned cookies in a local cookie jar:

```powershell
curl.exe -i -c cookies.txt http://localhost:8000/auth/code/verify `
  -H "Origin: $origin" `
  -H "Content-Type: application/json" `
  --data '{"email":"admin@example.com","code":"123456"}'

curl.exe -i -b cookies.txt http://localhost:8000/me
curl.exe -i -b cookies.txt -c cookies.txt -X POST http://localhost:8000/auth/refresh `
  -H "Origin: $origin"
curl.exe -i -b cookies.txt -c cookies.txt -X POST http://localhost:8000/auth/logout `
  -H "Origin: $origin"
```
