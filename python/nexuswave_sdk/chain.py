"""NEXUSWAVE-SDK - strict reading of the audio chain status of the server.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import math
import re
from typing import Any

_NODE_ID = re.compile(r"[a-z0-9][a-z0-9-]{0,62}")
_PI = re.compile(r"[0-9A-F]{4}")
_NODE_KEYS = {"node_id", "level_dbfs", "clock_drift_ppm", "rtp", "peak_limiter", "rds", "updated_ms"}


def _number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _counter(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _only(value: Any, keys: set[str]) -> bool:
    return isinstance(value, dict) and set(value) == keys


def valid_chain_node(node: Any) -> bool:
    """True when the node has exactly the fields of the contract and every value is in range."""
    if not _only(node, _NODE_KEYS):
        return False
    rtp, limiter, rds = node["rtp"], node["peak_limiter"], node["rds"]
    return (
        isinstance(node["node_id"], str) and _NODE_ID.fullmatch(node["node_id"]) is not None
        and _number(node["level_dbfs"]) and node["level_dbfs"] <= 0
        and _number(node["clock_drift_ppm"])
        and _only(rtp, {"received", "lost", "reordered"}) and all(_counter(rtp[key]) for key in rtp)
        and _only(limiter, {"enabled", "active"}) and all(isinstance(limiter[key], bool) for key in limiter)
        and _only(rds, {"pi", "ps"})
        and isinstance(rds["pi"], str) and _PI.fullmatch(rds["pi"]) is not None
        and isinstance(rds["ps"], str) and len(rds["ps"]) <= 8
        and _counter(node["updated_ms"])
    )


def read_chain(body: Any) -> dict[str, Any]:
    """Returns {"simulated": bool, "nodes": [...]} keeping only the nodes that follow the contract.

    Raises ValueError when the answer itself is not a chain status.
    """
    if not _only(body, {"simulated", "nodes"}) or not isinstance(body["simulated"], bool) or not isinstance(body["nodes"], list):
        raise ValueError("the answer is not a chain status")
    return {"simulated": body["simulated"], "nodes": [node for node in body["nodes"] if valid_chain_node(node)]}
