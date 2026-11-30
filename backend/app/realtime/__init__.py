"""Real-time event delivery (Phase 5).

Internal infrastructure only: a single-process WebSocket hub that
broadcasts *persisted, processed* intelligence events to connected
clients, plus the publication chokepoint used by ingestion. No
brokers, no microservices, and no multi-worker claims: broadcasts
reach clients connected to this process only.
"""

from .hub import ConnectionManager, manager

__all__ = ["ConnectionManager", "manager"]
