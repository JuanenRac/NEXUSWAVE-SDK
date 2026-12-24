"""NEXUSWAVE-SDK - the side of a node: the messages it publishes, the orders it receives and their MQTT topics.

Nothing here opens a connection, switches RF on or carries out an order. The caller brings its own MQTT client (or sends the
messages with ``NexuswaveClient.send``) and does the work of each order.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import json
import math
import re
import time
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from nexuswave_sdk.chain import valid_chain_node
from nexuswave_sdk.envelope import CHANNELS, SCHEMA_VERSION, make_envelope

#: The orders a server sends. ``transmitter.start`` switches RF on.
COMMAND_NAMES = ("identify", "restart", "transmitter.start", "transmitter.stop", "rds.apply", "transmitter.power.set")
#: One power setpoint, ``arguments["power_w"]`` in watts. It never switches RF on.
POWER_SET = "transmitter.power.set"
#: The reason of a ``done`` when the node's own maximum won.
LIMITED_TO_NODE_MAXIMUM = "limited_to_node_maximum"
#: The reasons of a node for a ``nack`` of ``transmitter.power.set``.
POWER_REFUSALS = ("power_control_off", "no_node_maximum", "no_transmitter_adapter", "invalid_power", "fault", "interlock_open", "muted")
RF_ON_COMMANDS = ("transmitter.start",)
RESULTS = ("ack", "nack", "done", "failed")
SEVERITIES = ("info", "warning", "critical")
HEALTH = ("ok", "degraded", "fault", "unknown")
#: The largest message the server takes.
MESSAGE_MAX_BYTES = 64 * 1024
#: Quality of service of the orders and of the chain status; the chain status is published retained.
QOS = 1
REMEMBERED_ORDERS = 64

_NODE_ID = re.compile(r"[a-z0-9][a-z0-9-]{0,62}")
_ALARM_CODE = re.compile(r"[a-z0-9_]{1,64}")
_KEYS = {"schema_version", "msg_type", "msg_id", "timestamp_ms", "source", "payload", "destination", "correlation_id",
         "expires_ms", "result"}


def _check_node_id(node_id: object) -> str:
    if not isinstance(node_id, str) or not _NODE_ID.fullmatch(node_id):
        raise ValueError("a node id has lower case letters, digits and hyphens")
    return node_id


def _is_time(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def topic(node_id: str, msg_type: str) -> str:
    """``nexuswave/<node>/<channel with slashes>``."""
    if msg_type not in CHANNELS:
        raise ValueError(f"unknown channel: {msg_type}")
    return "/".join(["nexuswave", _check_node_id(node_id), *msg_type.split(".")])


def command_topic(node_id: str) -> str:
    """Where a node receives its orders."""
    return topic(node_id, "node.command")


def chain_topic(node_id: str) -> str:
    """Where a node publishes its chain status; an empty retained payload there removes the node."""
    return f"nexuswave/{_check_node_id(node_id)}/chain"


@dataclass(frozen=True)
class Command:
    request_id: str
    name: str
    expires_ms: int
    sender: str
    arguments: dict[str, Any] = field(default_factory=dict)

    @property
    def known(self) -> bool:
        """False for a name this version does not know: answer it with ``nack``."""
        return self.name in COMMAND_NAMES

    @property
    def switches_rf_on(self) -> bool:
        return self.name in RF_ON_COMMANDS


def parse_command(data: bytes | str, node_id: str, now_ms: int) -> Command | None:
    """The order for this node, or None: not an order, not of the contract, for another node, or expired."""
    try:
        raw = data.encode("utf-8") if isinstance(data, str) else bytes(data)
        if len(raw) > MESSAGE_MAX_BYTES:
            return None
        message = json.loads(raw.decode("utf-8"))
    except (ValueError, RecursionError):
        return None
    if not isinstance(message, dict) or not set(message) <= _KEYS:
        return None
    if message.get("schema_version") != SCHEMA_VERSION or message.get("msg_type") != "node.command":
        return None
    sender, payload = message.get("source"), message.get("payload")
    if not isinstance(message.get("msg_id"), str) or not isinstance(sender, str) or not _NODE_ID.fullmatch(sender):
        return None
    if message.get("destination") != node_id or not _is_time(message.get("timestamp_ms")) or not isinstance(payload, dict):
        return None
    request_id, name, expires_ms = payload.get("request_id"), payload.get("name"), payload.get("expires_ms")
    arguments = payload.get("arguments", {})
    if not isinstance(request_id, str) or not request_id or not isinstance(name, str) or not _is_time(expires_ms):
        return None
    if not isinstance(arguments, dict):
        return None
    outer = message.get("expires_ms", expires_ms)
    if not _is_time(outer) or now_ms >= min(expires_ms, outer):
        return None
    return Command(request_id, name, expires_ms, sender, arguments)


class NexuswaveNode:
    """Builds the messages of one node. Send each to ``topic(node.node_id, message["msg_type"])`` or with the HTTP client."""

    def __init__(self, node_id: str, clock: Callable[[], int] = lambda: int(time.time() * 1000)) -> None:
        self.node_id = _check_node_id(node_id)
        self._clock = clock
        self._seen: OrderedDict[str, None] = OrderedDict()

    def message(self, msg_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        return make_envelope(msg_type, self.node_id, payload, timestamp_ms=self._clock())

    def heartbeat(self) -> dict[str, Any]:
        return self.message("state.heartbeat", {})

    def health(self, status: str, uptime_s: int | None = None, messages: list[str] | None = None) -> dict[str, Any]:
        if status not in HEALTH:
            raise ValueError("the health is ok, degraded, fault or unknown")
        if uptime_s is not None and not _is_time(uptime_s):
            raise ValueError("the uptime is a whole number of seconds, zero or more")
        payload: dict[str, Any] = {"node_id": self.node_id, "status": status}
        if uptime_s is not None:
            payload["uptime_s"] = uptime_s
        if messages is not None:
            payload["messages"] = list(messages)
        return self.message("node.health.report", payload)

    def capabilities(self, capabilities: list[str], limits: dict[str, Any] | None = None) -> dict[str, Any]:
        payload: dict[str, Any] = {"node_id": self.node_id, "capabilities": list(capabilities)}
        if limits is not None:
            payload["limits"] = limits
        return self.message("node.capabilities.report", payload)

    def alarm(self, code: str, severity: str, active: bool, text: str | None = None,
              about: str | None = None) -> dict[str, Any]:
        """Raise (``active``) or clear an alarm; ``about`` is the node it is about when that is not this one."""
        if not isinstance(code, str) or not _ALARM_CODE.fullmatch(code):
            raise ValueError("an alarm code has lower case letters, digits and underscores")
        if severity not in SEVERITIES or not isinstance(active, bool):
            raise ValueError("an alarm has a severity (info, warning, critical) and says whether it is active")
        payload: dict[str, Any] = {"code": code, "severity": severity, "active": active}
        if text is not None:
            if len(text) > 256:
                raise ValueError("the text of an alarm has at most 256 characters")
            payload["message"] = text
        if about is not None:
            payload["node_id"] = _check_node_id(about)
        return self.message("node.alarm.event", payload)

    def transmitter_status(self, metrics: dict[str, float], simulated: bool | None = None) -> dict[str, Any]:
        """The report of the node of a transmitter: figures such as ``forward_power_w``, ``frequency_mhz``, ``power_setpoint_w``
        and ``power_max_w``, and ``fault_active``, ``interlock_open`` and ``muted`` as 0 or 1. Say ``simulated`` True when
        nothing was measured."""
        if not isinstance(metrics, dict) or not all(
                isinstance(name, str) and type(value) in (int, float) and math.isfinite(value) for name, value in metrics.items()):
            raise ValueError("the metrics are names with finite numbers")
        payload: dict[str, Any] = {"node_id": self.node_id, "metrics": dict(metrics)}
        if simulated is not None:
            payload["simulated"] = simulated
        return self.message("transmitter.status", payload)

    def read_command(self, data: bytes | str) -> Command | None:
        """As ``parse_command``; an order delivered twice is only returned once."""
        command = parse_command(data, self.node_id, self._clock())
        if command is None or command.request_id in self._seen:
            return None
        self._seen[command.request_id] = None
        while len(self._seen) > REMEMBERED_ORDERS:
            self._seen.popitem(last=False)
        return command

    def result(self, command: Command, result: str, reason: str | None = None) -> dict[str, Any]:
        """The answer to an order: ``ack`` or ``nack`` on receipt, then ``done`` or ``failed`` once it has been carried out."""
        if result not in RESULTS:
            raise ValueError("the result is ack, nack, done or failed")
        message = self.message("node.command.result", {} if reason is None else {"reason": reason[:256]})
        message.update(destination=command.sender, correlation_id=command.request_id, result=result)
        return message

    def chain_status(self, level_dbfs: float, clock_drift_ppm: float, *, received: int, lost: int, reordered: int,
                     limiter_enabled: bool, limiter_active: bool, pi: str, ps: str,
                     simulated: bool | None = None, meters: dict[str, Any] | None = None) -> dict[str, Any]:
        """The object to publish on ``chain_topic`` (not an envelope). Raises when the server would leave it out."""
        status = {
            "node_id": self.node_id, "level_dbfs": level_dbfs, "clock_drift_ppm": clock_drift_ppm,
            "rtp": {"received": received, "lost": lost, "reordered": reordered},
            "peak_limiter": {"enabled": limiter_enabled, "active": limiter_active},
            "rds": {"pi": pi, "ps": ps}, "updated_ms": self._clock(),
        }
        if simulated is not None:
            status["simulated"] = simulated
        if meters is not None:
            status["meters"] = meters
        if not valid_chain_node(status) or (limiter_active and not limiter_enabled):
            raise ValueError("the chain status does not follow the contract")
        return status
