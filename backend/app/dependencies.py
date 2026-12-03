"""FastAPI dependency wiring for repositories, auth, and services."""

from __future__ import annotations

from collections.abc import Callable, Generator
from functools import lru_cache
from typing import Any

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.authentication.service import AuthService
from app.config import Settings, get_settings
from app.database.session import SessionLocal
from app.domain.enums import UserRole
from app.domain.exceptions import AuthorizationError
from app.domain.models import User
from app.repositories.firestore_repo import FirestoreRepositoryBundle
from app.repositories.interfaces import RepositoryBundle
from app.repositories.sqlite_repo import SQLiteRepositoryBundle


@lru_cache
def _get_firestore_clients() -> tuple[Any, Any | None]:
    import firebase_admin
    from firebase_admin import credentials, firestore, storage

    settings = get_settings()
    if not firebase_admin._apps:
        if settings.firebase_credentials_path:
            cred = credentials.Certificate(settings.firebase_credentials_path)
            firebase_admin.initialize_app(
                cred,
                {
                    "projectId": settings.firebase_project_id,
                    "storageBucket": settings.firebase_storage_bucket,
                },
            )
        else:
            firebase_admin.initialize_app(
                options={
                    "projectId": settings.firebase_project_id,
                    "storageBucket": settings.firebase_storage_bucket,
                }
            )
    fs_client = firestore.client()
    bucket = storage.bucket() if settings.firebase_storage_bucket else None
    return fs_client, bucket


def get_repos(settings: Settings = Depends(get_settings)) -> Generator[RepositoryBundle, None, None]:
    if settings.persistence_backend == "firestore":
        fs_client, bucket = _get_firestore_clients()
        yield FirestoreRepositoryBundle(
            fs_client,
            storage_bucket=bucket,
            fallback_upload_dir=settings.upload_path,
        )
        return

    db: Session = SessionLocal()
    try:
        yield SQLiteRepositoryBundle(db, settings.upload_path)
    finally:
        db.close()


def get_auth_service(settings: Settings = Depends(get_settings)) -> AuthService:
    return AuthService(settings)


def get_optional_user(
    authorization: str | None = Header(default=None),
    auth_service: AuthService = Depends(get_auth_service),
) -> User | None:
    if not authorization:
        return None
    if not authorization.lower().startswith("bearer "):
        raise AuthorizationError("Authorization header must use Bearer scheme.")
    token = authorization.split(" ", 1)[1].strip()
    return auth_service.verify_bearer_token(token)


def get_current_user(user: User | None = Depends(get_optional_user)) -> User:
    if user is None:
        raise AuthorizationError("Authentication required.")
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    def _checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise AuthorizationError(
                f"Role '{user.role.value}' is not authorized for this action."
            )
        return user

    return _checker

