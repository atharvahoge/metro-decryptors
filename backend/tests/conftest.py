"""Shared pytest fixtures for ACCESS360 backend tests."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings
from app.database import Base, create_db_engine
from app.dependencies import get_repos
from app.main import create_app
from app.repositories.sqlite_repo import SQLiteRepositoryBundle
from app.services.rate_limit import rate_limiter
from app.station.demo_fixture import build_synthetic_demo_bundle
from app.station.service import StationService


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    return Settings(
        app_env="test",
        persistence_backend="sqlite",
        database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
        auth_mode="demo",
        upload_dir=(tmp_path / "uploads").as_posix(),
        gemini_api_key="",
        rate_limit_incident_per_minute=200,
        rate_limit_ai_per_minute=200,
    )


@pytest.fixture()
def sqlite_repos(test_settings: Settings) -> Generator[SQLiteRepositoryBundle, None, None]:
    engine = create_db_engine(test_settings.database_url)
    Base.metadata.create_all(bind=engine)
    SessionMaker = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    db: Session = SessionMaker()
    repos = SQLiteRepositoryBundle(db, test_settings.upload_path)
    StationService(repos).seed_bundle(build_synthetic_demo_bundle())
    try:
        yield repos
    finally:
        db.close()
        engine.dispose()


@pytest.fixture()
def client(
    test_settings: Settings, sqlite_repos: SQLiteRepositoryBundle
) -> Generator[TestClient, None, None]:
    from app.config import get_settings

    rate_limiter.reset()
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings

    def _override_repos():
        yield sqlite_repos

    app.dependency_overrides[get_repos] = _override_repos
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()

