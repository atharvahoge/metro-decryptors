"""In-memory sliding-window rate limiter for public reporting and AI endpoints."""

from __future__ import annotations

import time
from collections import defaultdict, deque

from app.domain.exceptions import RateLimitExceededError


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit_per_minute: int) -> None:
        now = time.monotonic()
        window_start = now - 60.0
        bucket = self._hits[key]
        while bucket and bucket[0] < window_start:
            bucket.popleft()
        if len(bucket) >= limit_per_minute:
            raise RateLimitExceededError(
                f"Rate limit exceeded ({limit_per_minute}/min). Please wait before retrying."
            )
        bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()

