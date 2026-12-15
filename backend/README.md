# CourierTrack Lite backend

## Setup

1. Create a PostgreSQL database and copy `.env.example` to `.env`.
2. Set `DATABASE_URL`, `JWT_SECRET`, `CODE_HASH_SECRET`, and `FRONTEND_ORIGIN`.
   Set `FRONTEND_PUBLIC_URL` if the receiver-facing link should use a different
   public URL; otherwise it defaults to `FRONTEND_ORIGIN`.
   Set `GEOAPIFY_API_KEY` for address lookup. Configure the separate,
   referrer-restricted `VITE_GEOAPIFY_MAP_API_KEY` in the frontend `.env` for
   map tiles; the browser key is public and must not be the backend key.
   Create separate keys in the Geoapify dashboard. Keep the backend key private;
   restrict the browser map key to the frontend's allowed referrers.
3. Install dependencies and apply migrations:

```powershell
.\venv\Scripts\activate
python -m pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

The database URL uses psycopg 3:

```text
postgresql+psycopg://user:password@localhost:5432/couriertrack
```

## Authentication

Create the first administrator from the backend directory:

```powershell
python -m app.scripts.create_admin --name "Admin Name" --email "admin@example.com" --phone "6123456789"
```

Open the frontend at `http://localhost:5173`, enter that email, and verify the
six-digit code. In `ENV=dev`, the email service prints the message and code in
the backend console. `DEV_FIXED_CODE` can override the generated code for local
development only. In other environments, configure SMTP with `SMTP_HOST`,
`SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM`.

The local demo seed (admin and rider users) is optional:

```powershell
python -m app.scripts.seed
```

It refuses to run when `ENV=production`.

## Tests and checks

Use an isolated PostgreSQL database with `test` in its database name and set
`TEST_DATABASE_URL` before running the backend tests. The suite creates and
removes a temporary schema in that database.

```powershell
$env:TEST_DATABASE_URL = "postgresql+psycopg://user:password@localhost:5432/courier_test"
python -m pytest
ruff check app tests migrations
```

## Modules

- `app/api`: HTTP routers
- `app/core`: settings, database access, authentication dependencies, and rate limits
- `app/models`: SQLAlchemy models and enums
- `app/services`: authentication and email delivery, parcel pricing, tracking IDs, and status transitions
- `migrations`: Alembic schema changes
- `frontend/src/pages/admin`: protected overview, parcel list, creation form, and parcel detail screens

See [API.md](API.md) for implemented endpoints, cookies, errors, and request examples.
