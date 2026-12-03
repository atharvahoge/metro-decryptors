"""Structured Pydantic schemas for Gemini Assistive AI responses."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.domain.enums import IncidentIssueType, MobilityProfileType, SupportedLanguage


class ExtractedMobilityPreferences(BaseModel):
    mobility_profile: MobilityProfileType
    require_step_free: bool
    min_clear_width_m: float | None = Field(default=None, ge=0.4, le=3.0)
    max_slope_percent: float | None = Field(default=None, ge=0.0, le=30.0)
    prefer_resting_points: bool = False
    prefer_tactile_guidance: bool = False
    prefer_handrails: bool = False
    prefer_well_lit: bool = False
    prefer_fewer_transfers: bool = False
    language: SupportedLanguage = SupportedLanguage.EN
    clarification_requests: list[str] = Field(default_factory=list)
    interpretation_summary: str
    requires_user_confirmation: bool = True


class SignageInterpretation(BaseModel):
    recognized_text: str
    possible_meaning: str
    direction_instruction: str
    referenced_facility: str | None = None
    confidence_level: str = Field(pattern="^(HIGH|MEDIUM|LOW)$")
    ambiguity_warnings: list[str] = Field(default_factory=list)
    confirmation_prompt: str
    requires_user_confirmation: bool = True
    can_modify_verified_graph: bool = False


class ParsedVoiceReport(BaseModel):
    suggested_issue_type: IncidentIssueType
    suggested_asset_hint: str | None = None
    cleaned_description: str
    language_detected: SupportedLanguage = SupportedLanguage.EN
    ambiguity_warnings: list[str] = Field(default_factory=list)
    requires_user_confirmation: bool = True


class MultilingualAssistanceResponse(BaseModel):
    language: SupportedLanguage
    guidance_text: str
    safety_note: str

