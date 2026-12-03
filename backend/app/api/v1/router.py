"""API v1 router aggregator."""

from fastapi import APIRouter

from app.api.v1 import incidents, journeys, ops, stations

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(ops.router)
api_v1_router.include_router(stations.router)
api_v1_router.include_router(journeys.router)
api_v1_router.include_router(incidents.router)

