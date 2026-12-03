"""Authentication & Role-Based Access Control (Firebase ID token + isolated Dev Demo auth)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.config import Settings
from app.domain.enums import UserRole
from app.domain.exceptions import AuthorizationError
from app.domain.models import User

logger = logging.getLogger("access360.auth")


def _extract_role_from_claims(decoded: dict[str, Any]) -> UserRole:
    """Resolve authoritative UserRole solely from verified server-side token claims."""
    raw_role = decoded.get("role")
    if isinstance(raw_role, str):
        try:
            return UserRole(raw_role.strip().upper())
        except ValueError:
            return UserRole.PUBLIC

    raw_roles = decoded.get("roles")
    if isinstance(raw_roles, list):
        priority = (UserRole.ADMIN, UserRole.VERIFIER, UserRole.SURVEYOR, UserRole.PUBLIC)
        normalized = {str(item).strip().upper() for item in raw_roles if isinstance(item, str)}
        for candidate in priority:
            if candidate.value in normalized:
                return candidate

    return UserRole.PUBLIC


class AuthService:
    """Handles dev demo login tokens and Firebase server-side ID token verification."""

    def __init__(
        self,
        settings: Settings,
        firebase_verifier: Callable[[str], dict[str, Any]] | None = None,
    ) -> None:
        self.settings = settings
        self._firebase_verifier = firebase_verifier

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
        clean_token = token.strip()
        if not clean_token:
            raise AuthorizationError("Missing authentication token.")

        if self.settings.auth_mode == "demo":
            if self.settings.app_env == "production":
                raise AuthorizationError("Demo auth cannot run in production.")
            return self._verify_demo_token(clean_token)

        return self._verify_firebase_token(clean_token)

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

        if not isinstance(payload, dict):
            raise AuthorizationError("Malformed development token payload.")

        try:
            exp = int(payload.get("exp", 0))
        except (TypeError, ValueError) as exc:
            raise AuthorizationError("Malformed development token expiry.") from exc

        if exp < int(time.time()):
            raise AuthorizationError("Development token expired.")

        try:
            sub = str(payload["sub"]).strip()
            email = str(payload["email"]).strip()
            role = UserRole(str(payload["role"]).strip().upper())
        except (KeyError, TypeError, ValueError) as exc:
            raise AuthorizationError("Malformed development token claims.") from exc

        if not sub or not email:
            raise AuthorizationError("Malformed development token identity.")

        return User(
            id=sub,
            email=email,
            display_name=str(payload.get("name") or email),
            role=role,
            is_demo_user=True,
        )

    def _ensure_firebase_app(self) -> None:
        try:
            import firebase_admin
            from firebase_admin import credentials
        except Exception as exc:
            raise AuthorizationError("Firebase Auth SDK unavailable.") from exc

        if firebase_admin._apps:
            return

        options: dict[str, Any] = {}
        if self.settings.firebase_project_id:
            options["projectId"] = self.settings.firebase_project_id
        if self.settings.firebase_storage_bucket:
            options["storageBucket"] = self.settings.firebase_storage_bucket

        cred_path = (self.settings.firebase_credentials_path or "").strip()
        if cred_path:
            resolved = Path(cred_path)
            if not resolved.is_file():
                logger.warning("Configured FIREBASE_CREDENTIALS_PATH does not exist.")
                raise AuthorizationError("Firebase Auth configuration unavailable.")
            cred = credentials.Certificate(str(resolved))
            firebase_admin.initialize_app(cred, options or None)
        else:
            firebase_admin.initialize_app(options=options or None)

    def _verify_firebase_token(self, token: str) -> User:
        if self._firebase_verifier is not None:
            try:
                decoded = self._firebase_verifier(token)
            except AuthorizationError:
                raise
            except Exception as exc:
                raise AuthorizationError("Invalid or expired Firebase ID token.") from exc
        else:
            self._ensure_firebase_app()
            try:
                from firebase_admin import auth as fb_auth
            except Exception as exc:
                raise AuthorizationError("Firebase Auth SDK unavailable.") from exc

            try:
                decoded = fb_auth.verify_id_token(token, check_revoked=True)
            except fb_auth.ExpiredIdTokenError as exc:
                raise AuthorizationError("Firebase ID token has expired.") from exc
            except fb_auth.RevokedIdTokenError as exc:
                raise AuthorizationError("Firebase ID token has been revoked.") from exc
            except fb_auth.UserDisabledError as exc:
                raise AuthorizationError("Firebase user account is disabled.") from exc
            except fb_auth.InvalidIdTokenError as exc:
                raise AuthorizationError("Invalid Firebase ID token.") from exc
            except fb_auth.CertificateFetchError as exc:
                raise AuthorizationError(
                    "Unable to fetch Firebase public keys for token verification."
                ) from exc
            except Exception as exc:
                logger.warning("Firebase ID token verification failed: %s", type(exc).__name__)
                raise AuthorizationError("Invalid or expired Firebase ID token.") from exc

        if not isinstance(decoded, dict):
            raise AuthorizationError("Invalid Firebase ID token payload.")

        uid = str(decoded.get("uid") or decoded.get("sub") or "").strip()
        if not uid:
            raise AuthorizationError("Firebase ID token missing user identity.")

        expected_project = (self.settings.firebase_project_id or "").strip()
        aud = decoded.get("aud")
        if expected_project and aud is not None and str(aud) != expected_project:
            raise AuthorizationError("Firebase ID token audience mismatch.")

        role = _extract_role_from_claims(decoded)
        email = str(decoded.get("email") or "").strip()
        display_name = str(decoded.get("name") or email or "Firebase User").strip()

        return User(
            id=uid,
            email=email,
            display_name=display_name,
            role=role,
            is_demo_user=False,
        )

