from pathlib import Path
from urllib.parse import urlsplit

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Environment-backed auth, database, cookie, and outbound-email configuration."""

    app_name: str = "CourierTrack Lite API"
    env: str = "dev"
    jwt_secret: str = "local-development-only-jwt-secret-change-me"
    code_hash_secret: str = "local-development-only-code-hash-secret-change-me"
    access_ttl_min: int = 15
    refresh_ttl_days: int = 7
    code_ttl_min: int = 10
    frontend_origin: str = "http://localhost:5173"
    frontend_public_url: str | None = None
    geoapify_api_key: str | None = None
    geoapify_geocoding_url: str = "https://api.geoapify.com/v1/geocode/search"
    geoapify_reverse_geocoding_url: str = "https://api.geoapify.com/v1/geocode/reverse"
    cookie_secure: bool = False
    dev_fixed_code: str | None = None
    database_url: str = "postgresql+psycopg://courier:change-me@localhost:5432/couriertrack"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "no-reply@couriertrack.local"

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def validate_auth_settings(self) -> "Settings":
        """Reject unsafe cookie, secret, and dev-only-code settings at startup."""
        if len(self.jwt_secret) < 32 or len(self.code_hash_secret) < 32:
            raise ValueError("JWT_SECRET and CODE_HASH_SECRET must each contain at least 32 characters.")
        frontend_origin = urlsplit(self.frontend_origin)
        public_frontend_url = urlsplit(self.frontend_public_url or self.frontend_origin)
        if (
            public_frontend_url.scheme not in {"http", "https"}
            or not public_frontend_url.netloc
            or public_frontend_url.query
            or public_frontend_url.fragment
        ):
            raise ValueError("FRONTEND_PUBLIC_URL must be an HTTP(S) URL without a query or fragment.")
        local_http = (
            self.env == "dev"
            and frontend_origin.scheme == "http"
            and frontend_origin.hostname in {"localhost", "127.0.0.1", "::1"}
        )
        if not self.cookie_secure and not local_http:
            raise ValueError("COOKIE_SECURE may be false only for local HTTP development.")
        if self.env != "dev":
            if self.dev_fixed_code is not None:
                raise ValueError("DEV_FIXED_CODE is only permitted when ENV=dev.")
            placeholder_markers = ("replace-with", "change-me", "development-only", "local-development")
            if any(marker in self.jwt_secret.lower() for marker in placeholder_markers):
                raise ValueError("JWT_SECRET must be set outside ENV=dev.")
            if any(marker in self.code_hash_secret.lower() for marker in placeholder_markers):
                raise ValueError("CODE_HASH_SECRET must be set outside ENV=dev.")
            if not self.frontend_origin.startswith("https://"):
                raise ValueError("FRONTEND_ORIGIN must use HTTPS outside ENV=dev.")
            if public_frontend_url.scheme != "https":
                raise ValueError("FRONTEND_PUBLIC_URL must use HTTPS outside ENV=dev.")
        if self.dev_fixed_code is not None and (
            len(self.dev_fixed_code) != 6 or not self.dev_fixed_code.isdigit()
        ):
            raise ValueError("DEV_FIXED_CODE must contain exactly six digits.")
        if min(self.access_ttl_min, self.refresh_ttl_days, self.code_ttl_min) < 1:
            raise ValueError("Authentication TTL values must be positive.")
        return self


settings = Settings()
