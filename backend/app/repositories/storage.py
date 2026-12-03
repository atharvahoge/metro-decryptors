"""Secure evidence file storage adapters (local disk and Firebase Storage)."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from app.domain.exceptions import ExternalServiceUnavailableError, NotFoundError, ValidationError

logger = logging.getLogger("access360.storage")

ALLOWED_EVIDENCE_MIME_TYPES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def validate_image_magic_bytes(content: bytes, declared_mime: str) -> None:
    """Verify uploaded file header bytes match the declared image MIME type."""
    if not content:
        raise ValidationError("Uploaded file is empty.")
    if declared_mime == "image/jpeg":
        if not content.startswith(b"\xff\xd8\xff"):
            raise ValidationError("File content does not match JPEG signature.")
    elif declared_mime == "image/png":
        if not content.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValidationError("File content does not match PNG signature.")
    elif declared_mime == "image/webp":
        if len(content) < 12 or content[:4] != b"RIFF" or content[8:12] != b"WEBP":
            raise ValidationError("File content does not match WebP signature.")
    else:
        raise ValidationError("Unsupported evidence image type.")


def validate_upload_filename(stored_filename: str) -> str:
    """Prevent path traversal and unsafe characters by enforcing a flat basename."""
    if (
        not stored_filename
        or "\x00" in stored_filename
        or "/" in stored_filename
        or "\\" in stored_filename
        or ".." in stored_filename
        or stored_filename.startswith(".")
    ):
        raise ValidationError("Invalid evidence filename.")
    clean = Path(stored_filename).name
    if not clean or clean != stored_filename:
        raise ValidationError("Invalid evidence filename.")
    return clean


class LocalEvidenceStorage:
    """Local filesystem storage for uploaded evidence images."""

    def __init__(self, base_dir: Path) -> None:
        self.base_dir = base_dir.resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def store_bytes(
        self,
        *,
        file_id: str,
        stored_filename: str,
        content: bytes,
        content_type: str,
    ) -> str:
        safe_name = validate_upload_filename(stored_filename)
        if not content:
            raise ValidationError("Uploaded file is empty.")
        if content_type not in ALLOWED_EVIDENCE_MIME_TYPES:
            raise ValidationError("Unsupported evidence image type.")
        target = (self.base_dir / safe_name).resolve()
        if target.parent != self.base_dir:
            raise ValidationError("Invalid evidence path.")
        target.write_bytes(content)
        return str(target)

    def read_bytes(self, stored_filename: str) -> bytes:
        safe_name = validate_upload_filename(stored_filename)
        target = (self.base_dir / safe_name).resolve()
        if target.parent != self.base_dir or not target.exists():
            raise NotFoundError("Evidence file not found.")
        return target.read_bytes()


class FirebaseEvidenceStorage:
    """Firebase Cloud Storage adapter for private production evidence blobs."""

    def __init__(self, bucket: Any) -> None:
        if bucket is None:
            raise ExternalServiceUnavailableError("Firebase Storage bucket is not configured.")
        self.bucket = bucket

    def store_bytes(
        self,
        *,
        file_id: str,
        stored_filename: str,
        content: bytes,
        content_type: str,
    ) -> str:
        safe_name = validate_upload_filename(stored_filename)
        if not content:
            raise ValidationError("Uploaded file is empty.")
        if content_type not in ALLOWED_EVIDENCE_MIME_TYPES:
            raise ValidationError("Unsupported evidence image type.")
        try:
            blob = self.bucket.blob(f"evidence/{safe_name}")
            blob.upload_from_string(content, content_type=content_type)
        except Exception as exc:
            logger.warning("Firebase Storage upload failed: %s", type(exc).__name__)
            raise ExternalServiceUnavailableError(
                "Evidence upload failed due to cloud storage unavailability."
            ) from exc
        bucket_name = getattr(self.bucket, "name", "default")
        return f"gs://{bucket_name}/evidence/{safe_name}"

    def read_bytes(self, stored_filename: str) -> bytes:
        safe_name = validate_upload_filename(stored_filename)
        try:
            blob = self.bucket.blob(f"evidence/{safe_name}")
            if not blob.exists():
                raise NotFoundError("Evidence file not found.")
            return blob.download_as_bytes()
        except NotFoundError:
            raise
        except Exception as exc:
            logger.warning("Firebase Storage read failed: %s", type(exc).__name__)
            raise ExternalServiceUnavailableError(
                "Evidence retrieval failed due to cloud storage unavailability."
            ) from exc

