"""System health, auth, Gemini AI, analytics, and audit log endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile

from app.ai.schemas import (
    ExtractedMobilityPreferences,
    MultilingualAssistanceResponse,
    ParsedVoiceReport,
    SignageInterpretation,
)
from app.ai.service import GeminiAssistiveService
from app.analytics.service import AnalyticsService
from app.authentication.service import AuthService
from app.config import Settings, get_settings
from app.dependencies import get_auth_service, get_current_user, get_repos, require_roles
from app.domain.enums import SupportedLanguage, UserRole
from app.domain.exceptions import ValidationError
from app.domain.models import User
from app.repositories.interfaces import RepositoryBundle
from app.repositories.storage import ALLOWED_EVIDENCE_MIME_TYPES, validate_image_magic_bytes
from app.schemas.api import (
    AssistRequest,
    AuditLogListResponse,
    DemoLoginRequest,
    DemoLoginResponse,
    ExtractPreferencesRequest,
    HealthResponse,
    ParseVoiceReportRequest,
)
from app.services.rate_limit import rate_limiter

router = APIRouter(tags=["system-ai-analytics"])


@router.get("/health", response_model=HealthResponse)
def health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    ai = GeminiAssistiveService(settings)
    return HealthResponse(
        status="ok",
        app_env=settings.app_env,
        persistence_backend=settings.persistence_backend,
        auth_mode=settings.auth_mode,
        ai_available=ai.is_configured(),
    )


@router.post("/auth/demo-login", response_model=DemoLoginResponse)
def demo_login(
    body: DemoLoginRequest,
    auth: AuthService = Depends(get_auth_service),
) -> DemoLoginResponse:
    token, user = auth.demo_login(body.email, body.password)
    return DemoLoginResponse(access_token=token, user=user)


@router.get("/auth/me", response_model=User)
def auth_me(user: User = Depends(get_current_user)) -> User:
    return user


@router.get("/ai/status")
def ai_status(settings: Settings = Depends(get_settings)) -> dict:
    return GeminiAssistiveService(settings).status()


@router.post("/ai/extract-preferences", response_model=ExtractedMobilityPreferences)
def extract_preferences(
    body: ExtractPreferencesRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
) -> ExtractedMobilityPreferences:
    rate_limiter.check(
        f"ai:{request.client.host if request.client else 'unknown'}",
        settings.rate_limit_ai_per_minute,
    )
    return GeminiAssistiveService(settings).extract_preferences(
        user_text=body.text, language=body.language
    )


@router.post("/ai/interpret-signage", response_model=SignageInterpretation)
async def interpret_signage(
    request: Request,
    file: UploadFile = File(...),
    language: SupportedLanguage = Form(default=SupportedLanguage.EN),
    station_context: str = Form(default=""),
    settings: Settings = Depends(get_settings),
) -> SignageInterpretation:
    rate_limiter.check(
        f"ai:{request.client.host if request.client else 'unknown'}",
        settings.rate_limit_ai_per_minute,
    )
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_EVIDENCE_MIME_TYPES:
        raise ValidationError("Allowed signage image types: image/jpeg, image/png, image/webp.")
    content = await file.read()
    if len(content) > settings.max_upload_bytes:
        raise ValidationError("Signage image exceeds maximum allowed size.")
    validate_image_magic_bytes(content, content_type)
    return GeminiAssistiveService(settings).interpret_signage(
        image_bytes=content,
        mime_type=content_type,
        language=language,
        station_context=station_context,
    )


@router.post("/ai/parse-voice-report", response_model=ParsedVoiceReport)
def parse_voice_report(
    body: ParseVoiceReportRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
) -> ParsedVoiceReport:
    rate_limiter.check(
        f"ai:{request.client.host if request.client else 'unknown'}",
        settings.rate_limit_ai_per_minute,
    )
    return GeminiAssistiveService(settings).parse_voice_report(
        transcript=body.transcript, language=body.language
    )


@router.post("/ai/assist", response_model=MultilingualAssistanceResponse)
def multilingual_assist(
    body: AssistRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
) -> MultilingualAssistanceResponse:
    rate_limiter.check(
        f"ai:{request.client.host if request.client else 'unknown'}",
        settings.rate_limit_ai_per_minute,
    )
    return GeminiAssistiveService(settings).generate_multilingual_assistance(
        summary_context=body.summary_context, language=body.language
    )


@router.get("/analytics/summary")
def analytics_summary(
    station_id: str | None = None,
    repos: RepositoryBundle = Depends(get_repos),
) -> dict:
    return AnalyticsService(repos).get_summary(station_id=station_id)


@router.get("/audit-logs", response_model=AuditLogListResponse)
def list_audit_logs(
    station_id: str | None = None,
    limit: int = 100,
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.VERIFIER)),
    repos: RepositoryBundle = Depends(get_repos),
) -> AuditLogListResponse:
    return AuditLogListResponse(
        logs=repos.audit.list_audit_logs(station_id=station_id, limit=min(limit, 500))
    )

