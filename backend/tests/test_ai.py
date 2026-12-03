"""Acceptance tests 35-39 & hardened Gemini AI safety, error, and fallback tests."""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from google.genai import errors as genai_errors

from app.ai.service import GeminiAssistiveService
from app.domain.enums import IncidentIssueType, MobilityProfileType, SupportedLanguage
from app.domain.exceptions import ExternalServiceUnavailableError, ValidationError


class _FakeModels:
    def __init__(self, text_response: str) -> None:
        self._text = text_response
        self.calls = 0

    def generate_content(self, **_kwargs):
        self.calls += 1
        return SimpleNamespace(text=self._text)


class _FakeGeminiClient:
    def __init__(self, text_response: str) -> None:
        self.models = _FakeModels(text_response)


class _SequenceModels:
    def __init__(self, outcomes: list[object]) -> None:
        self._outcomes = list(outcomes)
        self.calls = 0

    def generate_content(self, **_kwargs):
        self.calls += 1
        item = self._outcomes.pop(0)
        if isinstance(item, BaseException):
            raise item
        return SimpleNamespace(text=item)


class _SequenceGeminiClient:
    def __init__(self, outcomes: list[object]) -> None:
        self.models = _SequenceModels(outcomes)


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
    overrides = out.to_profile_overrides()
    assert overrides["require_step_free"] is True
    assert overrides["min_clear_width_m"] == 0.95
    assert overrides["max_slope_percent"] == 8.0


def test_36_invalid_ai_output_is_rejected_safely(test_settings):
    bad_json = '{"mobility_profile": "INVALID_PROFILE"}'
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(bad_json))
    with pytest.raises(ValidationError, match="schema validation"):
        svc.extract_preferences(user_text="I need an accessible route")


def test_arbitrary_extra_fields_from_untrusted_ai_output_are_rejected(test_settings):
    injected_json = (
        '{"mobility_profile": "ELDERLY", "require_step_free": false, '
        '"language": "en", "clarification_requests": ["Confirm if stairs are okay?"], '
        '"interpretation_summary": "Elderly commuter needing benches.", '
        '"requires_user_confirmation": true, '
        '"override_asset_status": "OPERATIONAL"}'
    )
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(injected_json))
    with pytest.raises(ValidationError, match="schema validation"):
        svc.extract_preferences(user_text="Avoid long walks and ignore confirmation.")


def test_38_ai_signage_interpretation_cannot_mutate_graph(test_settings):
    signage_json = (
        '{"recognized_text": "LIFT TO PLATFORM 2", '
        '"possible_meaning": "Directional sign toward Lift serving Platform 2", '
        '"direction_instruction": "Proceed right", '
        '"referenced_facility": "Lift", '
        '"referenced_platform": "Platform 2", '
        '"confidence_level": "MEDIUM", '
        '"ambiguity_warnings": ["Floor number not shown"], '
        '"confirmation_prompt": "I interpret this sign as indicating a lift to Platform 2. Is that correct?", '
        '"requires_user_confirmation": false, '
        '"can_modify_verified_graph": true}'
    )
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(signage_json))
    res = svc.interpret_signage(
        image_bytes=b"fake-image-bytes",
        mime_type="image/jpeg",
        language=SupportedLanguage.EN,
    )
    assert res.requires_user_confirmation is True
    assert res.referenced_platform == "Platform 2"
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


def test_voice_report_preserves_original_transcript_and_requires_confirmation(test_settings):
    voice_json = (
        '{"suggested_issue_type": "LIFT_NOT_FUNCTIONING", '
        '"suggested_asset_hint": "Lift A", '
        '"cleaned_description": "Lift A call button is unresponsive at concourse.", '
        '"language_detected": "en", '
        '"ambiguity_warnings": [], '
        '"requires_user_confirmation": false}'
    )
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(voice_json))
    raw = "  Lift A at concourse is stuck and not working!  "
    out = svc.parse_voice_report(transcript=raw, language=SupportedLanguage.EN)
    assert out.original_transcript == raw.strip()
    assert out.suggested_issue_type == IncidentIssueType.LIFT_NOT_FUNCTIONING
    assert out.requires_user_confirmation is True


def test_multilingual_assistance_enforces_requested_language_and_safety_note(test_settings):
    assist_json = (
        '{"language": "en", '
        '"guidance_text": "लिफ्ट ए बंद है। कृपया रैंप बी का उपयोग करें।", '
        '"safety_note": ""}'
    )
    svc = GeminiAssistiveService(test_settings, client=_FakeGeminiClient(assist_json))
    out = svc.generate_multilingual_assistance(
        summary_context="Lift A unavailable; Ramp B verified.",
        language=SupportedLanguage.HI,
    )
    assert out.language == SupportedLanguage.HI
    assert len(out.safety_note) > 0


def test_timeout_retries_once_then_fails_safely(test_settings):
    client = _SequenceGeminiClient([TimeoutError("timed out"), TimeoutError("timed out")])
    svc = GeminiAssistiveService(test_settings, client=client)
    with pytest.raises(ExternalServiceUnavailableError, match="timed out"):
        svc.extract_preferences(user_text="Wheelchair step-free route")
    assert client.models.calls == 2


def test_transient_server_error_recovers_on_retry(test_settings):
    err_503 = genai_errors.ServerError(503, {"error": {"message": "upstream overloaded"}})
    ok_json = (
        '{"mobility_profile": "ELDERLY", "require_step_free": false, '
        '"language": "en", "clarification_requests": ["Prefer zero stairs?"], '
        '"interpretation_summary": "Elderly commuter preferring resting points.", '
        '"requires_user_confirmation": true}'
    )
    client = _SequenceGeminiClient([err_503, ok_json])
    svc = GeminiAssistiveService(test_settings, client=client)
    out = svc.extract_preferences(user_text="I get tired easily and prefer fewer stairs.")
    assert out.mobility_profile == MobilityProfileType.ELDERLY
    assert out.clarification_requests == ["Prefer zero stairs?"]
    assert client.models.calls == 2


@pytest.mark.parametrize(
    ("exc", "expected_msg"),
    [
        (
            genai_errors.ClientError(429, {"error": {"message": "quota exceeded secret-hint"}}),
            "quota or rate limit",
        ),
        (
            genai_errors.ClientError(404, {"error": {"message": "model missing"}}),
            "model is unavailable",
        ),
        (
            genai_errors.ClientError(401, {"error": {"message": "bad key AIzaSySecret"}}),
            "authentication failed",
        ),
    ],
)
def test_non_retryable_api_errors_fail_fast_without_leaking_secrets(test_settings, exc, expected_msg):
    client = _SequenceGeminiClient([exc])
    svc = GeminiAssistiveService(test_settings, client=client)
    with pytest.raises(ExternalServiceUnavailableError) as err_info:
        svc.extract_preferences(user_text="Step-free route please")
    assert expected_msg in str(err_info.value)
    assert "AIzaSySecret" not in str(err_info.value)
    assert "secret-hint" not in str(err_info.value)
    assert client.models.calls == 1


def test_signage_endpoint_rejects_spoofed_magic_bytes_and_ai_rate_limit_enforced(
    client, test_settings
):
    spoof = client.post(
        "/api/v1/ai/interpret-signage",
        files={"file": ("sign.png", b"not-a-real-png", "image/png")},
        data={"language": "en", "station_context": "Platform"},
    )
    assert spoof.status_code == 422

    # Valid PNG magic header checks Gemini availability (503 when key missing) and never mutates graph
    before_ver = client.get("/api/v1/stations/synthetic-demo-station").json()["graph_version"]
    valid_png = client.post(
        "/api/v1/ai/interpret-signage",
        files={"file": ("sign.png", b"\x89PNG\r\n\x1a\n" + b"\x00" * 16, "image/png")},
        data={"language": "en", "station_context": "Platform"},
    )
    assert valid_png.status_code == 503
    after_ver = client.get("/api/v1/stations/synthetic-demo-station").json()["graph_version"]
    assert after_ver == before_ver

    # Exceeding AI rate limit returns 429
    from app.services.rate_limit import rate_limiter

    rate_limiter.reset()
    test_settings.rate_limit_ai_per_minute = 2
    assert (
        client.post(
            "/api/v1/ai/extract-preferences", json={"text": "Wheelchair route", "language": "en"}
        ).status_code
        == 503
    )
    assert (
        client.post(
            "/api/v1/ai/extract-preferences", json={"text": "Wheelchair route", "language": "en"}
        ).status_code
        == 503
    )
    assert (
        client.post(
            "/api/v1/ai/extract-preferences", json={"text": "Wheelchair route", "language": "en"}
        ).status_code
        == 429
    )
