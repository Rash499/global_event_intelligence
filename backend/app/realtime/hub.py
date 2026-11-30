"""WebSocket connection manager (single-process hub).

Design constraints, stated honestly:
* One process serves all connections; broadcasting reaches only
  clients of THIS process. No multi-worker fan-out is claimed —
  `ConnectionManager.worker_note` says so in the health payload.
* Broadcasting never mutates domain state; it distributes messages
  built by the publisher from persisted rows only.
* Metrics are in-memory counters for observability; they reset on
  restart and are not persisted.
"""

from __future__ import annotations

import asyncio
import logging
import time
import uuid
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Tracks live WebSocket clients and broadcasts messages."""

    def __init__(self) -> None:
        self._connections: dict[str, WebSocket] = {}
        self._send_locks: dict[str, asyncio.Lock] = {}
        self._started_at = time.time()
        self.metrics: dict[str, int] = {
            "connections_total": 0,
            "connection_failures": 0,
            "disconnects": 0,
            "messages_sent": 0,
            "send_failures": 0,
            "heartbeats_sent": 0,
            "reconnects": 0,
        }
        self.worker_note = (
            "Broadcasts reach clients connected to this process only; "
            "multi-worker fan-out is not configured."
        )

    # -- lifecycle ---------------------------------------------------
    async def connect(self, websocket: WebSocket) -> str:
        await websocket.accept()
        connection_id = uuid.uuid4().hex[:12]
        self._connections[connection_id] = websocket
        self._send_locks[connection_id] = asyncio.Lock()
        self.metrics["connections_total"] += 1
        logger.info("realtime client connected id=%s active=%d", connection_id, len(self._connections))
        return connection_id

    def note_reconnect(self) -> None:
        self.metrics["reconnects"] += 1

    def disconnect(self, connection_id: str) -> None:
        if self._connections.pop(connection_id, None) is not None:
            self._send_locks.pop(connection_id, None)
            self.metrics["disconnects"] += 1
            logger.info("realtime client disconnected id=%s active=%d", connection_id, len(self._connections))

    # -- sending -----------------------------------------------------
    async def send_to(self, connection_id: str, message: dict[str, Any]) -> bool:
        websocket = self._connections.get(connection_id)
        if websocket is None:
            return False
        lock = self._send_locks.get(connection_id)
        try:
            if lock is not None:
                async with lock:
                    await websocket.send_json(message)
            else:  # pragma: no cover - defensive
                await websocket.send_json(message)
        except Exception:  # noqa: BLE001 - a dead socket must not break the hub
            self.metrics["send_failures"] += 1
            self.disconnect(connection_id)
            return False
        self.metrics["messages_sent"] += 1
        return True

    async def broadcast(self, message: dict[str, Any]) -> int:
        """Send to every connected client; returns delivery count."""
        delivered = 0
        for connection_id in list(self._connections):
            if await self.send_to(connection_id, message):
                delivered += 1
        if message.get("type") == "heartbeat":
            self.metrics["heartbeats_sent"] += delivered
        return delivered

    # -- health ------------------------------------------------------
    def health(self) -> dict[str, Any]:
        return {
            "status": "ok",
            "active_connections": len(self._connections),
            "uptime_seconds": round(time.time() - self._started_at, 1),
            "metrics": dict(self.metrics),
            "scope": "single-process",
            "note": self.worker_note,
        }


# Process-wide singleton; the app imports this instance everywhere.
manager = ConnectionManager()
