# CourierTrack Lite backend

## Setup

1. Create a PostgreSQL database named `couriertrack`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL credentials.
3. Install dependencies and apply the initial migration:

```powershell
.\venv\Scripts\activate
python -m pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

The database URL uses the psycopg 3 driver:

```text
postgresql+psycopg://user:password@localhost:5432/couriertrack
```

## Modules

- `app/api`: HTTP routers
- `app/core`: settings and database session
- `app/models`: SQLAlchemy models and enums
- `app/schemas`: validated API request/response shapes
- `migrations`: Alembic database migrations

`POST /login` accepts an email address and password and returns a JWT. Passwords
are verified against Argon2 hashes. User email is the login identifier; the user
phone remains a unique, validated contact number. Sender and receiver phones
are unchanged. Replace the development `SECRET_KEY` before deploying.
