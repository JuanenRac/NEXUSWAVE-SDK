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


def _has(value: Any, required: set[str], optional: set[str]) -> bool:
    return isinstance(value, dict) and required <= set(value) <= required | optional


def _dbfs(value: Any) -> bool:
    return _number(value) and -120 <= value <= 0


def _channel(value: Any) -> bool:
    return _only(value, {"peak_dbfs", "rms_dbfs"}) and _dbfs(value["peak_dbfs"]) and _dbfs(value["rms_dbfs"])


def _valid_meters(meters: Any) -> bool:
    if not _has(meters, {"window_ms"}, {"input", "mpx"}):
        return False
    if not (_counter(meters["window_ms"]) and 1 <= meters["window_ms"] <= 60_000):
        return False
    if "input" in meters:
        read = meters["input"]
        if not (_only(read, {"left", "right", "silence", "clipped_samples"}) and _channel(read["left"])
                and _channel(read["right"]) and isinstance(read["silence"], bool) and _counter(read["clipped_samples"])):
            return False
    if "mpx" in meters:
        mpx = meters["mpx"]
        if not _has(mpx, set(), {"deviation_khz", "pilot_percent", "rds_percent", "clipped_samples"}):
            return False
        return all(_counter(value) if key == "clipped_samples" else _number(value) and value >= 0 for key, value in mpx.items())
    return True


def valid_chain_node(node: Any) -> bool:
    """True when the node has exactly the fields of the contract and every value is in range."""
    if not _has(node, _NODE_KEYS, {"simulated", "meters"}):
        return False
    if "simulated" in node and not isinstance(node["simulated"], bool):
        return False
    if "meters" in node and not _valid_meters(node["meters"]):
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
