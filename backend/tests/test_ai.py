"""Acceptance tests 35-39: Assistive AI schema safety and offline fallback."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.ai.service import GeminiAssistiveService
from app.domain.enums import IncidentIssueType, MobilityProfileType, SupportedLanguage
from app.domain.exceptions import ExternalServiceUnavailableError, ValidationError


class _FakeModels:
    def __init__(self, text_response: str) -> None:
        self._text = text_response

    def generate_content(self, **_kwargs):
        return SimpleNamespace(text=self._text)


class _FakeGeminiClient:
    def __init__(self, text_response: str) -> None:
        self.models = _FakeModels(text_response)


def test_35_gemini_output_follows_validated_structured_schema(test_settings):
    fake_json = (
        '{"mobility_profile": "WHEELCHAIR", "require_step_free": true, '
        '"min_clear_width_m": 0.95, "max_slope_percent": 8.0, '
        '"prefer_resting_points": false, "prefer_tactile_guidance": false, '
        '"prefer_handrails": false, "prefer_well_lit": false, '
        '"prefer_fewer_transfers": true, "language": "en", '
        '"clarification_requests": [], '
        '"interpretation_summary": "Wheelchair user requiring step-free pathways.", '
        '"requires_user_confirmation": false}'
    )
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(fake_json))
    out = svc.extract_preferences(user_text="I use a wheelchair and need step-free routes.")
    assert out.mobility_profile == MobilityProfileType.WHEELCHAIR
    assert out.require_step_free is True
    # Test 37: service always enforces requires_user_confirmation=True
    assert out.requires_user_confirmation is True


def test_36_invalid_ai_output_is_rejected_safely(test_settings):
    bad_json = '{"mobility_profile": "INVALID_PROFILE"}'
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(bad_json))
    with pytest.raises(ValidationError, match="schema validation"):
        svc.extract_preferences(user_text="I need an accessible route")


def test_38_ai_signage_interpretation_cannot_mutate_graph(test_settings):
    signage_json = (
        '{"recognized_text": "LIFT TO PLATFORM 2", '
        '"possible_meaning": "Directional sign toward Lift serving Platform 2", '
        '"direction_instruction": "Proceed right", '
        '"referenced_facility": "Lift", '
        '"confidence_level": "MEDIUM", '
        '"ambiguity_warnings": ["Floor number not shown"], '
        '"confirmation_prompt": "I interpret this sign as indicating a lift to Platform 2. Is that correct?", '
        '"requires_user_confirmation": true, '
        '"can_modify_verified_graph": true}'
    )
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(signage_json))
    res = svc.interpret_signage(
        image_bytes=b"fake-image-bytes",
        mime_type="image/jpeg",
        language=SupportedLanguage.EN,
    )
    assert res.requires_user_confirmation is True
    # Enforced false regardless of model output
    assert res.can_modify_verified_graph is False


def test_31_and_39_routing_and_manual_reporting_work_when_gemini_unavailable(client):
    ai_status = client.get("/api/v1/ai/status")
    assert ai_status.status_code == 200
    assert ai_status.json()["ai_available"] is False

    ai_req = client.post(
        "/api/v1/ai/extract-preferences",
        json={"text": "Wheelchair route", "language": "en"},
    )
    assert ai_req.status_code == 503

    # Core routing still works
    route_res = client.post(
        "/api/v1/journeys/route",
        json={
            "station_id": "synthetic-demo-station",
            "origin_node_id": "node-ent-east",
            "destination_node_id": "node-platform-1",
            "profile_type": "WHEELCHAIR",
        },
    )
    assert route_res.status_code == 200
    assert route_res.json()["route"]["outcome"] == "VERIFIED_ACCESSIBLE_FOUND"

    # Manual incident reporting still works
    inc_res = client.post(
        "/api/v1/incidents",
        json={
            "station_id": "synthetic-demo-station",
            "asset_id": "asset-lift-a",
            "issue_type": IncidentIssueType.LIFT_NOT_FUNCTIONING.value,
            "description": "Manual fallback incident report without AI",
            "is_simulated": True,
        },
    )
    assert inc_res.status_code == 200


def test_missing_api_key_raises_explicit_unavailable(test_settings):
    svc = GeminiAssistiveService(test_settings)
    with pytest.raises(ExternalServiceUnavailableError):
        svc.extract_preferences(user_text="Avoid stairs please")

