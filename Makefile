.PHONY: install install-backend install-frontend migrate seed reset-demo dev dev-backend dev-frontend test test-backend test-frontend lint build e2e clean

PYTHON ?= /opt/homebrew/bin/python3.11
VENV_BIN := backend/.venv/bin
UVICORN := $(VENV_BIN)/uvicorn
PYTEST := $(VENV_BIN)/pytest
ALEMBIC := $(VENV_BIN)/alembic
RUFF := $(VENV_BIN)/ruff

install: install-backend install-frontend

install-backend:
	$(PYTHON) -m venv backend/.venv
	$(VENV_BIN)/pip install --upgrade pip
	$(VENV_BIN)/pip install -e "backend/[dev]"

install-frontend:
	cd frontend && npm install

migrate:
	cd backend && .venv/bin/alembic upgrade head

seed:
	$(VENV_BIN)/python scripts/seed_demo.py

reset-demo:
	$(VENV_BIN)/python scripts/reset_demo.py

dev-backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

dev-frontend:
	cd frontend && npm run dev -- --port 5173

dev:
	bash scripts/dev.sh

test-backend:
	cd backend && .venv/bin/pytest -v

test-frontend:
	cd frontend && npm test -- --run

test: test-backend test-frontend

lint:
	cd backend && .venv/bin/ruff check app tests
	cd frontend && npm run lint && npm run typecheck

build:
	cd frontend && npm run build

e2e:
	cd frontend && npx playwright test

