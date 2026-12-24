"""NEXUSWAVE-SDK - builds messages that follow the envelope of the server.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import re
import time
import uuid
from typing import Any

SCHEMA_VERSION = "0.0.1"
CHANNELS = (
    "state.heartbeat", "audio.source.status", "audio.processing.status", "audio.mpx.status", "rds.metadata.update",
    "node.config.apply", "node.config.result", "node.alarm.event", "node.capabilities.report", "node.health.report",
    "node.command", "node.command.result", "transmitter.status",
)
_NODE_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")


def make_envelope(msg_type: str, source: str, payload: dict[str, Any], msg_id: str | None = None, timestamp_ms: int | None = None) -> dict[str, Any]:
    """Returns a message the server accepts; raises ValueError for anything it would refuse."""
    if msg_type not in CHANNELS:
        raise ValueError(f"unknown channel: {msg_type}")
    if not isinstance(source, str) or not _NODE_ID.fullmatch(source):
        raise ValueError("the source must be a node id: lower case letters, digits and hyphens")
    if not isinstance(payload, dict):
        raise ValueError("the payload must be an object")
    when = int(time.time() * 1000) if timestamp_ms is None else timestamp_ms
    if isinstance(when, bool) or not isinstance(when, int) or when < 0:
        raise ValueError("the timestamp must be a whole number of milliseconds, zero or more")
    return {
        "schema_version": SCHEMA_VERSION,
        "msg_type": msg_type,
        "msg_id": msg_id if msg_id is not None else str(uuid.uuid4()),
        "timestamp_ms": when,
        "source": source,
        "payload": payload,
    }
