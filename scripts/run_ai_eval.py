"""Reproducible AI evaluation runner for ACCESS360.

Runs only when GEMINI_API_KEY is configured; never fabricates accuracy scores.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.ai.service import GeminiAssistiveService  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.domain.enums import SupportedLanguage  # noqa: E402


def main() -> None:
    settings = get_settings()
    svc = GeminiAssistiveService(settings)
    if not svc.is_configured():
        print(
            json.dumps(
                {
                    "status": "SKIPPED_NO_GEMINI_API_KEY",
                    "message": "Set GEMINI_API_KEY in .env to run live Gemini evaluation.",
                },
                indent=2,
            )
        )
        return

    cases = json.loads((ROOT / "data" / "ai_eval" / "eval_cases.json").read_text("utf-8"))
    results = []

    for case in cases["preference_extraction_cases"]:
        try:
            out = svc.extract_preferences(
                user_text=case["input"],
                language=SupportedLanguage(case["language"]),
            )
            matched = out.mobility_profile.value == case["expected_profile"]
            results.append(
                {
                    "id": case["id"],
                    "kind": "preference_extraction",
                    "schema_valid": True,
                    "matched_expected": matched,
                    "human_confirmation_required": out.requires_user_confirmation,
                    "actual": out.model_dump(mode="json"),
                }
            )
        except Exception as exc:
            results.append({"id": case["id"], "schema_valid": False, "error": str(exc)})

    for case in cases["voice_report_cases"]:
        try:
            out = svc.parse_voice_report(
                transcript=case["transcript"],
                language=SupportedLanguage(case["language"]),
            )
            matched = out.suggested_issue_type.value == case["expected_issue_type"]
            results.append(
                {
                    "id": case["id"],
                    "kind": "voice_report",
                    "schema_valid": True,
                    "matched_expected": matched,
                    "actual": out.model_dump(mode="json"),
                }
            )
        except Exception as exc:
            results.append({"id": case["id"], "schema_valid": False, "error": str(exc)})

    out_path = ROOT / "data" / "ai_eval" / "last_eval_report.json"
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"Evaluated {len(results)} cases -> {out_path}")


if __name__ == "__main__":
    main()

