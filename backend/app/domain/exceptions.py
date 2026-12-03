"""Domain-level exceptions mapped cleanly to HTTP responses."""


class Access360Error(Exception):
    """Base domain exception."""


class NotFoundError(Access360Error):
    """Entity could not be located."""


class ValidationError(Access360Error):
    """Domain validation failed."""


class AuthorizationError(Access360Error):
    """Caller lacks required role or authentication."""


class ConflictError(Access360Error):
    """Optimistic lock or state transition conflict."""


class RateLimitExceededError(Access360Error):
    """Client exceeded endpoint rate limit."""


class ExternalServiceUnavailableError(Access360Error):
    """Optional external service (e.g., Gemini) is unavailable."""

