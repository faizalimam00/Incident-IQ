"""Environment-driven application settings (Pydantic v2 Settings)."""
from __future__ import annotations

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- App ---
    app_env: str = "development"
    app_name: str = "IncidentIQ Platform"

    # --- Database (async psycopg driver) ---
    # Overridable via DATABASE_URL. Dev default matches the provisioned local DB.
    database_url: str = "postgresql+psycopg://incidentiq:incidentiq_dev_pw@localhost:5432/incidentiq"
    db_echo: bool = False
    db_pool_size: int = 10
    db_max_overflow: int = 20

    # --- JWT / tokens ---
    secret_key: str = "dev-insecure-change-me"  # MUST be overridden in production
    jwt_algorithm: str = "HS256"
    access_token_ttl_min: int = 15
    refresh_token_ttl_days: int = 7
    refresh_token_ttl_days_remember: int = 30
    email_verification_ttl_hours: int = 24
    password_reset_ttl_hours: int = 1
    invitation_ttl_days: int = 7

    # --- Argon2id password hashing ---
    argon2_time_cost: int = 3
    argon2_memory_cost_kib: int = 65536
    argon2_parallelism: int = 2

    # --- Auth policy ---
    login_max_attempts: int = 5
    login_lock_minutes: int = 15
    password_min_length: int = 12
    rate_limit_auth_per_min: int = 10

    # --- Cookies ---
    cookie_secure: bool = False  # True in production (HTTPS)
    cookie_domain: str | None = None
    cookie_samesite: str = "strict"
    refresh_cookie_name: str = "iq_refresh"

    # --- CORS / URLs ---
    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )
    frontend_base_url: str = "http://localhost:5173"

    # --- SMTP (used from phase 2) ---
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "IncidentIQ <no-reply@incidentiq.local>"

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
