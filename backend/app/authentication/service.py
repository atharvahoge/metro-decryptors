"""Authentication & Role-Based Access Control (Firebase ID token + isolated Dev Demo auth)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time

from app.config import Settings
from app.domain.enums import UserRole
from app.domain.exceptions import AuthorizationError
from app.domain.models import User


class AuthService:
    """Handles dev demo login tokens and Firebase server-side ID token verification."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _sign_demo_payload(self, payload_b64: str) -> str:
        sig = hmac.new(
            self.settings.demo_token_secret.encode("utf-8"),
            payload_b64.encode("utf-8"),
            hashlib.sha256,
        ).digest()
        return base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")

    def demo_login(self, email: str, password: str) -> tuple[str, User]:
        if self.settings.app_env == "production" or self.settings.auth_mode != "demo":
            raise AuthorizationError(
                "Development demo authentication is disabled in this environment."
            )

        accounts: dict[str, tuple[str, User]] = {
            self.settings.demo_admin_email: (
                self.settings.demo_admin_password,
                User(
                    id="demo-admin",
                    email=self.settings.demo_admin_email,
                    display_name="Demo Station Admin",
                    role=UserRole.ADMIN,
                    is_demo_user=True,
                ),
            ),
            self.settings.demo_verifier_email: (
                self.settings.demo_verifier_password,
                User(
                    id="demo-verifier",
                    email=self.settings.demo_verifier_email,
                    display_name="Demo Accessibility Verifier",
                    role=UserRole.VERIFIER,
                    is_demo_user=True,
                ),
            ),
            self.settings.demo_surveyor_email: (
                self.settings.demo_surveyor_password,
                User(
                    id="demo-surveyor",
                    email=self.settings.demo_surveyor_email,
                    display_name="Demo Field Surveyor",
                    role=UserRole.SURVEYOR,
                    is_demo_user=True,
                ),
            ),
        }
        entry = accounts.get(email.strip().lower())
        if entry is None or not hmac.compare_digest(entry[0], password):
            raise AuthorizationError("Invalid demo credentials.")

        user = entry[1]
        payload = {
            "sub": user.id,
            "email": user.email,
            "name": user.display_name,
            "role": user.role.value,
            "exp": int(time.time()) + 8 * 3600,
            "demo": True,
        }
        payload_b64 = (
            base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8"))
            .decode("ascii")
            .rstrip("=")
        )
        sig = self._sign_demo_payload(payload_b64)
        return f"demo.{payload_b64}.{sig}", user

    def verify_bearer_token(self, token: str) -> User:
        if not token:
            raise AuthorizationError("Missing authentication token.")

        if self.settings.auth_mode == "demo":
            if self.settings.app_env == "production":
                raise AuthorizationError("Demo auth cannot run in production.")
            return self._verify_demo_token(token)

        return self._verify_firebase_token(token)

    def _verify_demo_token(self, token: str) -> User:
        parts = token.split(".")
        if len(parts) != 3 or parts[0] != "demo":
            raise AuthorizationError("Invalid development token format.")
        _, payload_b64, sig = parts
        expected_sig = self._sign_demo_payload(payload_b64)
        if not hmac.compare_digest(sig, expected_sig):
            raise AuthorizationError("Invalid token signature.")

        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        try:
            payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        except Exception as exc:
            raise AuthorizationError("Malformed development token payload.") from exc

        if int(payload.get("exp", 0)) < int(time.time()):
            raise AuthorizationError("Development token expired.")

        return User(
            id=str(payload["sub"]),
            email=str(payload["email"]),
            display_name=str(payload.get("name", payload["email"])),
            role=UserRole(payload["role"]),
            is_demo_user=True,
        )

    def _verify_firebase_token(self, token: str) -> User:
        try:
            from firebase_admin import auth as fb_auth
        except Exception as exc:
            raise AuthorizationError("Firebase Auth SDK unavailable.") from exc

        try:
            decoded = fb_auth.verify_id_token(token)
        except Exception as exc:
            raise AuthorizationError("Invalid or expired Firebase ID token.") from exc

        role_claim = str(decoded.get("role", UserRole.PUBLIC.value)).upper()
        try:
            role = UserRole(role_claim)
        except ValueError:
            role = UserRole.PUBLIC

        return User(
            id=str(decoded["uid"]),
            email=str(decoded.get("email", "")),
            display_name=str(decoded.get("name", decoded.get("email", "Firebase User"))),
            role=role,
            is_demo_user=False,
        )

