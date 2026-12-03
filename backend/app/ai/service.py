"""Gemini Assistive AI service using official google-genai SDK.

IMPORTANT BOUNDARY:
- Gemini is strictly assistive and advisory.
- Gemini NEVER modifies verified infrastructure records, approves incidents,
  or overrides routing constraints.
- When GEMINI_API_KEY is absent or the upstream API fails, core routing and
  manual reporting remain unaffected and this service raises an explicit
  ExternalServiceUnavailableError (no fabricated AI responses).
"""

from __future__ import annotations

from typing import Any, TypeVar

from pydantic import BaseModel
from pydantic import ValidationError as PydanticValidationError

from app.ai.schemas import (
    ExtractedMobilityPreferences,
    MultilingualAssistanceResponse,
    ParsedVoiceReport,
    SignageInterpretation,
)
from app.config import Settings
from app.domain.enums import SupportedLanguage
from app.domain.exceptions import ExternalServiceUnavailableError, ValidationError

TModel = TypeVar("TModel", bound=BaseModel)


class GeminiAssistiveService:
    """Wrapper around google.genai.Client with strict schema validation and safe fallback."""

    def __init__(self, settings: Settings, client: Any | None = None) -> None:
        self.settings = settings
        self._injected_client = client

    def is_configured(self) -> bool:
        return bool(self._injected_client is not None or (self.settings.gemini_api_key or "").strip())

    def status(self) -> dict[str, Any]:
        configured = self.is_configured()
        return {
            "ai_available": configured,
            "model": self.settings.gemini_model,
            "mode": "gemini-live" if configured else "unavailable-no-api-key",
            "note": (
                "Gemini assistive features ready (advisory only; user confirmation required)."
                if configured
                else "GEMINI_API_KEY is not configured. Core routing and manual incident reporting work normally."
            ),
        }

    def _get_client(self) -> Any:
        if self._injected_client is not None:
            return self._injected_client
        api_key = (self.settings.gemini_api_key or "").strip()
        if not api_key:
            raise ExternalServiceUnavailableError(
                "Gemini AI is unavailable because GEMINI_API_KEY is not configured. "
                "You can continue using all core routing and manual reporting features."
            )
        from google import genai

        return genai.Client(api_key=api_key)

    def _generate_structured(
        self,
        *,
        contents: Any,
        schema_cls: type[TModel],
        system_instruction: str,
    ) -> TModel:
        client = self._get_client()
        try:
            from google.genai import types

            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    response_schema=schema_cls,
                    temperature=0.1,
                ),
            )
        except ExternalServiceUnavailableError:
            raise
        except Exception as exc:
            raise ExternalServiceUnavailableError(
                f"Gemini AI request failed safely: {exc}"
            ) from exc

        raw_text = getattr(response, "text", None)
        if not raw_text:
            raise ExternalServiceUnavailableError("Gemini AI returned an empty response.")

        try:
            return schema_cls.model_validate_json(raw_text)
        except PydanticValidationError as exc:
            raise ValidationError(
                f"Gemini response failed strict schema validation: {exc}"
            ) from exc

    def extract_preferences(
        self, *, user_text: str, language: SupportedLanguage = SupportedLanguage.EN
    ) -> ExtractedMobilityPreferences:
        if len(user_text.strip()) < 3:
            raise ValidationError("Please enter a mobility instruction.")
        system_instruction = (
            "You extract public transit accessibility preferences into a strict JSON schema. "
            "Never invent station facts. Always set requires_user_confirmation=true. "
            "If the user instruction is ambiguous (e.g., whether stairs are strictly impossible "
            "or merely discouraged), add a concise question to clarification_requests."
        )
        prompt = f"Language hint: {language.value}\nUser request: {user_text.strip()}"
        result = self._generate_structured(
            contents=prompt,
            schema_cls=ExtractedMobilityPreferences,
            system_instruction=system_instruction,
        )
        return result.model_copy(update={"requires_user_confirmation": True})

    def interpret_signage(
        self,
        *,
        image_bytes: bytes,
        mime_type: str,
        language: SupportedLanguage = SupportedLanguage.EN,
        station_context: str = "",
    ) -> SignageInterpretation:
        if not image_bytes:
            raise ValidationError("Signage image is empty.")
        from google.genai import types

        system_instruction = (
            "You interpret a public transit station sign photograph for accessibility guidance. "
            "Report only text and symbols visibly present. Never invent platform numbers or "
            "claim an elevator/ramp is operational. Always set requires_user_confirmation=true "
            "and can_modify_verified_graph=false, and phrase confirmation_prompt as a question "
            "for the user to verify."
        )
        prompt = (
            f"Respond in language '{language.value}'. "
            f"Optional context: {station_context or 'Metro station signage'}."
        )
        contents = [
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            prompt,
        ]
        result = self._generate_structured(
            contents=contents,
            schema_cls=SignageInterpretation,
            system_instruction=system_instruction,
        )
        return result.model_copy(
            update={
                "requires_user_confirmation": True,
                "can_modify_verified_graph": False,
            }
        )

    def parse_voice_report(
        self, *, transcript: str, language: SupportedLanguage = SupportedLanguage.EN
    ) -> ParsedVoiceReport:
        if len(transcript.strip()) < 3:
            raise ValidationError("Transcript is too short.")
        system_instruction = (
            "Convert a commuter's spoken accessibility issue transcript into a structured "
            "draft incident report for human review before submission. Never fabricate facility names."
        )
        prompt = f"Language: {language.value}\nTranscript: {transcript.strip()}"
        result = self._generate_structured(
            contents=prompt,
            schema_cls=ParsedVoiceReport,
            system_instruction=system_instruction,
        )
        return result.model_copy(update={"requires_user_confirmation": True})

    def generate_multilingual_assistance(
        self, *, summary_context: str, language: SupportedLanguage
    ) -> MultilingualAssistanceResponse:
        system_instruction = (
            "Explain the provided verified station route facts clearly in the requested language "
            "(en=English, hi=Hindi, mr=Marathi). Do not invent facilities, distances, or phone numbers."
        )
        prompt = f"Target language: {language.value}\nRoute facts:\n{summary_context}"
        return self._generate_structured(
            contents=prompt,
            schema_cls=MultilingualAssistanceResponse,
            system_instruction=system_instruction,
        )
