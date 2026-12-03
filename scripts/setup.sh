#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

mkdir -p data/uploads data/demo data/stations data/surveys data/schemas data/ai_eval
touch data/uploads/.gitkeep

make install
make migrate
make seed

echo "ACCESS360 setup complete. Run 'make dev' to start backend (8000) and frontend (5173)."

