from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    app_name: str = "CourierTrack Lite API"
    environment: str = "development"
    secret_key: str = "replace-this-development-secret-before-deploying"
    access_token_expire_minutes: int = 60
    database_url: str = "postgresql+psycopg://courier:change-me@localhost:5432/couriertrack"
    cors_origins: list[str] = ["http://localhost:5173"]

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
