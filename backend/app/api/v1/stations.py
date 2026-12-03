"""Station, survey, evidence upload, and import/export API endpoints."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile

from app.config import Settings, get_settings
from app.dependencies import get_optional_user, get_repos, require_roles
from app.domain.enums import UserRole
from app.domain.exceptions import NotFoundError, ValidationError
from app.domain.models import (
    EvidenceFile,
    InfrastructureNode,
    PathwayEdge,
    Station,
    StationFloor,
    SurveyRecord,
    User,
)
from app.repositories.interfaces import RepositoryBundle
from app.repositories.storage import ALLOWED_EVIDENCE_MIME_TYPES, validate_image_magic_bytes
from app.schemas.api import ImportStationRequest, StationGraphResponse
from app.services.rate_limit import rate_limiter
from app.station.service import StationService
from app.station.validator import GraphValidationReport

router = APIRouter(tags=["stations"])


@router.get("/stations", response_model=list[Station])
def list_stations(repos: RepositoryBundle = Depends(get_repos)) -> list[Station]:
    return StationService(repos).list_stations()


@router.get("/stations/{station_id}", response_model=Station)
def get_station(
    station_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> Station:
    return StationService(repos).get_station(station_id)


@router.post("/stations", response_model=Station)
def upsert_station(
    station: Station,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SURVEYOR)),
    repos: RepositoryBundle = Depends(get_repos),
) -> Station:
    return StationService(repos).create_or_update_station(station, actor)


@router.get("/stations/{station_id}/graph", response_model=StationGraphResponse)
def get_station_graph(
    station_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> dict[str, Any]:
    return StationService(repos).get_station_graph(station_id)


@router.get("/stations/{station_id}/floors", response_model=list[StationFloor])
def list_floors(
    station_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> list[StationFloor]:
    svc = StationService(repos)
    svc.get_station(station_id)
    return repos.stations.list_floors(station_id)


@router.post("/stations/{station_id}/floors", response_model=StationFloor)
def upsert_floor(
    station_id: str,
    floor: StationFloor,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SURVEYOR)),
    repos: RepositoryBundle = Depends(get_repos),
) -> StationFloor:
    if floor.station_id != station_id:
        raise ValidationError("Path station_id must match payload station_id.")
    return StationService(repos).upsert_floor(floor, actor)


@router.post("/stations/{station_id}/nodes", response_model=InfrastructureNode)
def upsert_node(
    station_id: str,
    node: InfrastructureNode,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SURVEYOR)),
    repos: RepositoryBundle = Depends(get_repos),
) -> InfrastructureNode:
    if node.station_id != station_id:
        raise ValidationError("Path station_id must match payload station_id.")
    return StationService(repos).upsert_node(node, actor)


@router.post("/stations/{station_id}/edges", response_model=PathwayEdge)
def upsert_edge(
    station_id: str,
    edge: PathwayEdge,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SURVEYOR)),
    repos: RepositoryBundle = Depends(get_repos),
) -> PathwayEdge:
    if edge.station_id != station_id:
        raise ValidationError("Path station_id must match payload station_id.")
    return StationService(repos).upsert_edge(edge, actor)


@router.post("/stations/{station_id}/surveys", response_model=SurveyRecord)
def create_survey(
    station_id: str,
    survey: SurveyRecord,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SURVEYOR)),
    repos: RepositoryBundle = Depends(get_repos),
) -> SurveyRecord:
    if survey.station_id != station_id:
        raise ValidationError("Path station_id must match survey station_id.")
    return StationService(repos).record_survey(survey, actor)


@router.get("/stations/{station_id}/surveys", response_model=list[SurveyRecord])
def list_surveys(
    station_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> list[SurveyRecord]:
    StationService(repos).get_station(station_id)
    return repos.stations.list_surveys(station_id)


@router.post("/stations/{station_id}/validate", response_model=GraphValidationReport)
def validate_station(
    station_id: str, repos: RepositoryBundle = Depends(get_repos)
) -> GraphValidationReport:
    return StationService(repos).validate_station(station_id)


@router.get("/stations/{station_id}/export")
def export_station(
    station_id: str,
    format: str = "json",
    repos: RepositoryBundle = Depends(get_repos),
) -> dict[str, Any]:
    return StationService(repos).export_station(station_id, format)


@router.post("/stations/{station_id}/import", response_model=GraphValidationReport)
def import_station(
    station_id: str,
    body: ImportStationRequest,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SURVEYOR)),
    repos: RepositoryBundle = Depends(get_repos),
) -> GraphValidationReport:
    return StationService(repos).import_station_data(
        station_id, body.format, body.payload, actor
    )


@router.post("/evidence/upload", response_model=EvidenceFile)
async def upload_evidence(
    request: Request,
    file: UploadFile = File(...),
    station_id: str | None = Form(default=None),
    user: User | None = Depends(get_optional_user),
    repos: RepositoryBundle = Depends(get_repos),
    settings: Settings = Depends(get_settings),
) -> EvidenceFile:
    rate_limiter.check(
        f"upload:{request.client.host if request.client else 'unknown'}",
        settings.rate_limit_incident_per_minute,
    )
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_EVIDENCE_MIME_TYPES:
        raise ValidationError(
            "Unsupported image format. Allowed types: image/jpeg, image/png, image/webp."
        )
    content = await file.read()
    if not content:
        raise ValidationError("Uploaded file is empty.")
    if len(content) > settings.max_upload_bytes:
        raise ValidationError(
            f"Uploaded file exceeds maximum limit of {settings.max_upload_bytes} bytes."
        )
    validate_image_magic_bytes(content, content_type)

    file_id = f"evd-{uuid.uuid4().hex[:12]}"
    ext = ALLOWED_EVIDENCE_MIME_TYPES[content_type]
    stored_name = f"{file_id}{ext}"

    def _tx() -> EvidenceFile:
        repos.storage.store_bytes(
            file_id=file_id,
            stored_filename=stored_name,
            content=content,
            content_type=content_type,
        )
        meta = EvidenceFile(
            id=file_id,
            station_id=station_id,
            original_filename=(file.filename or "evidence")[:200],
            stored_filename=stored_name,
            content_type=content_type,
            size_bytes=len(content),
            uploaded_by=user.id if user else "public-reporter",
            created_at=repos.now_utc(),
        )
        return repos.evidence.save_evidence_meta(meta)

    return repos.run_in_transaction(_tx)


@router.get("/evidence/{file_id}")
def get_evidence(
    file_id: str,
    _actor: User = Depends(
        require_roles(UserRole.ADMIN, UserRole.VERIFIER, UserRole.SURVEYOR)
    ),
    repos: RepositoryBundle = Depends(get_repos),
) -> Response:
    meta = repos.evidence.get_evidence_meta(file_id)
    if meta is None:
        raise NotFoundError(f"Evidence file '{file_id}' not found.")
    data = repos.storage.read_bytes(meta.stored_filename)
    return Response(content=data, media_type=meta.content_type)

