"""Application configuration with strict environment and security validation."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_REPO_ROOT = Path(__file__).resolve().parents[2]
_DEFAULT_DB_PATH = (_REPO_ROOT / "data" / "access360.db").as_posix()
_DEFAULT_UPLOAD_DIR = (_REPO_ROOT / "data" / "uploads").as_posix()


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", str(_REPO_ROOT / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["development", "test", "staging", "production"] = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    port: int | None = None
    log_level: str = "INFO"

    persistence_backend: Literal["sqlite", "firestore"] = "sqlite"
    database_url: str = f"sqlite:///{_DEFAULT_DB_PATH}"

    auth_mode: Literal["demo", "firebase"] = "demo"
    demo_admin_email: str = "admin@access360.local"
    demo_admin_password: str = "demo-admin-change-me"
    demo_verifier_email: str = "verifier@access360.local"
    demo_verifier_password: str = "demo-verifier-change-me"
    demo_surveyor_email: str = "surveyor@access360.local"
    demo_surveyor_password: str = "demo-surveyor-change-me"
    demo_token_secret: str = "dev-only-insecure-secret-replace-in-prod"

    firebase_project_id: str | None = None
    firebase_credentials_path: str | None = None
    firebase_storage_bucket: str | None = None
    firestore_emulator_host: str | None = None

    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_ms: int = 20_000

    upload_dir: str = _DEFAULT_UPLOAD_DIR
    max_upload_bytes: int = 5 * 1024 * 1024  # 5 MiB

    rate_limit_incident_per_minute: int = 20
    rate_limit_ai_per_minute: int = 30

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080"

    # Incident & freshness defaults
    incident_duplicate_window_minutes: int = 120
    incident_corroboration_threshold: int = 2
    default_lift_ttl_hours: int = 24
    default_ramp_ttl_hours: int = 720
    default_pathway_ttl_hours: int = 2160

    @field_validator("cors_origins")
    @classmethod
    def _strip_cors(cls, value: str) -> str:
        return value.strip()

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def resolved_port(self) -> int:
        return self.port if self.port is not None else self.app_port

    @property
    def upload_path(self) -> Path:
        p = Path(self.upload_dir)
        if not p.is_absolute():
            p = _REPO_ROOT / p
        return p.resolve()

    @property
    def resolved_database_url(self) -> str:
        if self.database_url.startswith("sqlite:///") and self.database_url != "sqlite:///:memory:":
            raw = self.database_url.removeprefix("sqlite:///")
            p = Path(raw)
            if not p.is_absolute():
                p = (_REPO_ROOT / p).resolve()
            return f"sqlite:///{p.as_posix()}"
        return self.database_url

    @model_validator(mode="after")
    def _validate_security_posture(self) -> Settings:
        if self.app_env == "production" and self.auth_mode == "demo":
            raise ValueError(
                "Security violation: production environment cannot start with AUTH_MODE=demo."
            )
        if self.persistence_backend == "firestore" and not (
            self.firebase_project_id or self.firestore_emulator_host
        ):
            raise ValueError(
                "PERSISTENCE_BACKEND=firestore requires FIREBASE_PROJECT_ID or "
                "FIRESTORE_EMULATOR_HOST."
            )
        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
