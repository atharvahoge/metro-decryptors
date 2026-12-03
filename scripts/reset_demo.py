"""Reset demo database state and re-seed the synthetic demo station."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from seed_demo import seed_all  # noqa: E402

if __name__ == "__main__":
    seed_all()

