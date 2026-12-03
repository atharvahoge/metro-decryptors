"""Seed the reproducible ACCESS360 Synthetic Demo Station into the configured repository."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import Base, SessionLocal, create_db_engine  # noqa: E402
from app.repositories.sqlite_repo import SQLiteRepositoryBundle  # noqa: E402
from app.station.demo_fixture import build_synthetic_demo_bundle  # noqa: E402
from app.station.importer_exporter import export_station_json  # noqa: E402
from app.station.service import StationService  # noqa: E402


def seed_all() -> None:
    settings = get_settings()
    engine = create_db_engine(settings.resolved_database_url)
    Base.metadata.create_all(bind=engine)

    bundle = build_synthetic_demo_bundle()

    demo_json_path = ROOT / "data" / "demo" / "synthetic_demo_station.json"
    demo_json_path.parent.mkdir(parents=True, exist_ok=True)
    demo_json_path.write_text(
        export_station_json(
            station=bundle["station"],
            floors=bundle["floors"],
            assets=bundle["assets"],
            nodes=bundle["nodes"],
            edges=bundle["edges"],
        ),
        encoding="utf-8",
    )

    with SessionLocal() as db:
        repos = SQLiteRepositoryBundle(db, settings.upload_path)
        service = StationService(repos)
        station = service.seed_bundle(bundle)
        print(
            json.dumps(
                {
                    "seeded_station_id": station.id,
                    "is_synthetic_demo": station.is_synthetic_demo,
                    "disclaimer": station.disclaimer_text,
                    "nodes": len(bundle["nodes"]),
                    "edges": len(bundle["edges"]),
                    "assets": len(bundle["assets"]),
                },
                indent=2,
            )
        )


if __name__ == "__main__":
    seed_all()
