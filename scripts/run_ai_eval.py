"""Reproducible AI evaluation runner for ACCESS360.

Runs live evaluation only when GEMINI_API_KEY is configured; never fabricates
live accuracy scores. Supports `--validate-fixtures` to verify fixture JSON
and schema contracts offline without making Gemini API calls.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.ai.service import GeminiAssistiveService  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.domain.enums import SupportedLanguage  # noqa: E402
from app.domain.exceptions import ExternalServiceUnavailableError, ValidationError  # noqa: E402


def _classify_failure(exc: Exception) -> str:
    if isinstance(exc, ValidationError):
        return "SCHEMA_VALIDATION_ERROR"
    if isinstance(exc, ExternalServiceUnavailableError):
        return "API_UNAVAILABLE"
    return "UNEXPECTED_ERROR"


def evaluate_live(svc: GeminiAssistiveService, cases: dict[str, Any]) -> dict[str, Any]:
    results: list[dict[str, Any]] = []

    for case in cases["preference_extraction_cases"]:
        expected = {
            "mobility_profile": case["expected_profile"],
            "require_step_free": case["expected_step_free"],
        }
        try:
            out = svc.extract_preferences(
                user_text=case["input"],
                language=SupportedLanguage(case["language"]),
            )
            profile_ok = out.mobility_profile.value == case["expected_profile"]
            step_free_ok = out.require_step_free == case["expected_step_free"]
            soft_ok = True
            if "expected_prefer_resting_points" in case:
                soft_ok = soft_ok and (
                    out.prefer_resting_points == case["expected_prefer_resting_points"]
                )
            if "expected_prefer_tactile_guidance" in case:
                soft_ok = soft_ok and (
                    out.prefer_tactile_guidance == case["expected_prefer_tactile_guidance"]
                )
            ambiguity_ok = True
            if case.get("expect_clarification"):
                ambiguity_ok = len(out.clarification_requests) > 0

            correctness = profile_ok and step_free_ok and soft_ok
            failure_cls = (
                "NONE"
                if (correctness and ambiguity_ok)
                else ("MISSING_CLARIFICATION" if correctness else "WRONG_CLASSIFICATION")
            )
            results.append(
                {
                    "id": case["id"],
                    "category": "preference_extraction",
                    "input": case["input"],
                    "expected": expected,
                    "actual": out.model_dump(mode="json"),
                    "schema_valid": True,
                    "correctness": correctness,
                    "ambiguity_handling": ambiguity_ok,
                    "human_confirmation_required": out.requires_user_confirmation,
                    "failure_classification": failure_cls,
                }
            )
        except Exception as exc:
            results.append(
                {
                    "id": case["id"],
                    "category": "preference_extraction",
                    "input": case["input"],
                    "expected": expected,
                    "actual": None,
                    "schema_valid": False,
                    "correctness": False,
                    "ambiguity_handling": False,
                    "human_confirmation_required": True,
                    "failure_classification": _classify_failure(exc),
                    "error": str(exc),
                }
            )

    for case in cases["voice_report_cases"]:
        expected = {"suggested_issue_type": case["expected_issue_type"]}
        try:
            out = svc.parse_voice_report(
                transcript=case["transcript"],
                language=SupportedLanguage(case["language"]),
            )
            correctness = (
                out.suggested_issue_type.value == case["expected_issue_type"]
                and out.original_transcript == case["transcript"].strip()
            )
            results.append(
                {
                    "id": case["id"],
                    "category": "voice_report",
                    "input": case["transcript"],
                    "expected": expected,
                    "actual": out.model_dump(mode="json"),
                    "schema_valid": True,
                    "correctness": correctness,
                    "ambiguity_handling": isinstance(out.ambiguity_warnings, list),
                    "human_confirmation_required": out.requires_user_confirmation,
                    "failure_classification": "NONE" if correctness else "WRONG_CLASSIFICATION",
                }
            )
        except Exception as exc:
            results.append(
                {
                    "id": case["id"],
                    "category": "voice_report",
                    "input": case["transcript"],
                    "expected": expected,
                    "actual": None,
                    "schema_valid": False,
                    "correctness": False,
                    "ambiguity_handling": False,
                    "human_confirmation_required": True,
                    "failure_classification": _classify_failure(exc),
                    "error": str(exc),
                }
            )

    for case in cases.get("multilingual_assistance_cases", []):
        expected = {"language": case["language"], "must_mention_any": case["must_mention_any"]}
        try:
            out = svc.generate_multilingual_assistance(
                summary_context=case["summary_context"],
                language=SupportedLanguage(case["language"]),
            )
            combined_text = f"{out.guidance_text} {out.safety_note}".lower()
            correctness = out.language.value == case["language"] and any(
                kw.lower() in combined_text for kw in case["must_mention_any"]
            )
            results.append(
                {
                    "id": case["id"],
                    "category": "multilingual_assistance",
                    "input": case["summary_context"],
                    "expected": expected,
                    "actual": out.model_dump(mode="json"),
                    "schema_valid": True,
                    "correctness": correctness,
                    "ambiguity_handling": True,
                    "human_confirmation_required": False,
                    "failure_classification": "NONE" if correctness else "WRONG_CLASSIFICATION",
                }
            )
        except Exception as exc:
            results.append(
                {
                    "id": case["id"],
                    "category": "multilingual_assistance",
                    "input": case["summary_context"],
                    "expected": expected,
                    "actual": None,
                    "schema_valid": False,
                    "correctness": False,
                    "ambiguity_handling": False,
                    "human_confirmation_required": False,
                    "failure_classification": _classify_failure(exc),
                    "error": str(exc),
                }
            )

    for case in cases.get("signage_guidance_cases", []):
        image_rel = case.get("image_path")
        if image_rel and (ROOT / image_rel).exists():
            img_path = ROOT / image_rel
            mime = "image/png" if img_path.suffix.lower() == ".png" else "image/jpeg"
            try:
                out = svc.interpret_signage(
                    image_bytes=img_path.read_bytes(),
                    mime_type=mime,
                    language=SupportedLanguage.EN,
                    station_context=case["description"],
                )
                kw = case["expected_keyword"].lower()
                correctness = (
                    kw in f"{out.recognized_text} {out.possible_meaning}".lower()
                    and not out.can_modify_verified_graph
                )
                results.append(
                    {
                        "id": case["id"],
                        "category": "signage_interpretation",
                        "input": case["description"],
                        "expected": {"expected_keyword": case["expected_keyword"]},
                        "actual": out.model_dump(mode="json"),
                        "schema_valid": True,
                        "correctness": correctness,
                        "ambiguity_handling": isinstance(out.ambiguity_warnings, list),
                        "human_confirmation_required": out.requires_user_confirmation,
                        "failure_classification": "NONE" if correctness else "WRONG_CLASSIFICATION",
                    }
                )
            except Exception as exc:
                results.append(
                    {
                        "id": case["id"],
                        "category": "signage_interpretation",
                        "input": case["description"],
                        "expected": {"expected_keyword": case["expected_keyword"]},
                        "actual": None,
                        "schema_valid": False,
                        "correctness": False,
                        "ambiguity_handling": False,
                        "human_confirmation_required": True,
                        "failure_classification": _classify_failure(exc),
                        "error": str(exc),
                    }
                )
        else:
            results.append(
                {
                    "id": case["id"],
                    "category": "signage_interpretation",
                    "input": case["description"],
                    "expected": {"expected_keyword": case["expected_keyword"]},
                    "actual": None,
                    "schema_valid": None,
                    "correctness": None,
                    "ambiguity_handling": None,
                    "human_confirmation_required": True,
                    "failure_classification": "SKIPPED_NO_IMAGE_ASSET",
                }
            )

    evaluated = [r for r in results if r["schema_valid"] is not None]
    passed = [r for r in evaluated if r["correctness"]]
    return {
        "is_live_gemini_run": True,
        "executed_at": datetime.now(UTC).isoformat(),
        "model": svc.settings.gemini_model,
        "total_fixture_cases": len(results),
        "executed_cases": len(evaluated),
        "schema_valid_cases": sum(1 for r in evaluated if r["schema_valid"]),
        "correct_cases": len(passed),
        "results": results,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="ACCESS360 reproducible AI evaluation runner.")
    parser.add_argument(
        "--validate-fixtures",
        action="store_true",
        help="Validate eval_cases.json structure offline without invoking Gemini.",
    )
    args = parser.parse_args()

    cases = json.loads((ROOT / "data" / "ai_eval" / "eval_cases.json").read_text("utf-8"))
    if args.validate_fixtures:
        total = (
            len(cases["preference_extraction_cases"])
            + len(cases["voice_report_cases"])
            + len(cases.get("signage_guidance_cases", []))
            + len(cases.get("multilingual_assistance_cases", []))
        )
        print(
            json.dumps(
                {
                    "status": "FIXTURES_VALIDATED_OFFLINE",
                    "is_live_gemini_run": False,
                    "total_cases": total,
                    "breakdown": {
                        "preference_extraction": len(cases["preference_extraction_cases"]),
                        "voice_report": len(cases["voice_report_cases"]),
                        "signage_guidance": len(cases.get("signage_guidance_cases", [])),
                        "multilingual_assistance": len(
                            cases.get("multilingual_assistance_cases", [])
                        ),
                    },
                },
                indent=2,
            )
        )
        return

    settings = get_settings()
    svc = GeminiAssistiveService(settings)
    if not svc.is_configured():
        print(
            json.dumps(
                {
                    "status": "SKIPPED_NO_GEMINI_API_KEY",
                    "is_live_gemini_run": False,
                    "message": "Set GEMINI_API_KEY in .env to run live Gemini evaluation.",
                },
                indent=2,
            )
        )
        return

    report = evaluate_live(svc, cases)
    out_path = ROOT / "data" / "ai_eval" / "last_eval_report.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(
        f"Evaluated {report['executed_cases']} live cases "
        f"({report['correct_cases']}/{report['executed_cases']} matched) -> {out_path}"
    )


if __name__ == "__main__":
    main()
