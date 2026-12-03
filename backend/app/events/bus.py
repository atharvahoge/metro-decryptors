"""In-process async Server-Sent Events (SSE) broadcaster for station graph updates."""

from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any


class StationEventBus:
    """Broadcasts station graph_version updates to connected SSE subscribers."""

    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[dict[str, Any]]]] = defaultdict(set)
        self._last_event: dict[str, dict[str, Any]] = {}

    def subscribe(self, station_id: str) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
        self._subscribers[station_id].add(queue)
        return queue

    def unsubscribe(self, station_id: str, queue: asyncio.Queue[dict[str, Any]]) -> None:
        self._subscribers[station_id].discard(queue)

    def publish(
        self,
        station_id: str,
        *,
        event_type: str,
        graph_version: int,
        affected_session_ids: list[str] | None = None,
        reason: str = "",
        is_simulated: bool = False,
    ) -> dict[str, Any]:
        payload = {
            "event_type": event_type,
            "station_id": station_id,
            "graph_version": graph_version,
            "affected_session_ids": affected_session_ids or [],
            "reason": reason,
            "is_simulated": is_simulated,
            "timestamp": datetime.now(UTC).isoformat(),
        }
        self._last_event[station_id] = payload
        for queue in list(self._subscribers.get(station_id, set())):
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                # Drop oldest event if a slow consumer falls behind
                try:
                    queue.get_nowait()
                    queue.put_nowait(payload)
                except asyncio.QueueEmpty:
                    pass
        return payload

    def get_last_event(self, station_id: str) -> dict[str, Any] | None:
        return self._last_event.get(station_id)

    @staticmethod
    def format_sse(event: dict[str, Any]) -> str:
        return f"event: {event['event_type']}\ndata: {json.dumps(event)}\n\n"


event_bus = StationEventBus()

