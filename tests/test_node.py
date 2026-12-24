"""The side of a node, without a server. The cases are shared with the TypeScript test.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

from nexuswave_sdk import NexuswaveNode, chain_topic, command_topic, parse_command, topic

CASES = json.loads((Path(__file__).with_name("node_cases.json")).read_text(encoding="utf-8"))
NODE, NOW, ORDER = CASES["node_id"], CASES["now_ms"], CASES["command"]
READING = dict(level_dbfs=-12.5, clock_drift_ppm=1.0, received=10, lost=0, reordered=0, limiter_enabled=False,
               limiter_active=False, pi="C201", ps="NEXUS")


class NodeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.node = NexuswaveNode(NODE, clock=lambda: NOW)

    def test_topics(self) -> None:
        for channel, expected in CASES["topics"].items():
            self.assertEqual(topic(NODE, channel), expected)
        self.assertEqual(command_topic(NODE), CASES["topics"]["node.command"])
        self.assertEqual(chain_topic(NODE), "nexuswave/tx-1/chain")
        for bad in ("a/b", "A", "+", "a\n", ""):
            self.assertRaises(ValueError, chain_topic, bad)
        self.assertRaises(ValueError, topic, NODE, "none.such")

    def test_orders_that_are_refused(self) -> None:
        command = parse_command(json.dumps(ORDER), NODE, NOW)
        self.assertEqual((command.name, command.sender, command.known, command.switches_rf_on),
                         ("identify", "nexuswave-server", True, False))
        for name, change in CASES["refused"].items():
            with self.subTest(name):
                message = {key: value for key, value in {**ORDER, **change}.items() if value is not None}
                self.assertIsNone(parse_command(json.dumps(message), NODE, NOW))
        for data in (b"", b"[1]", b"\xff", b"[" * 100_000, b" " * 70_000):
            self.assertIsNone(parse_command(data, NODE, NOW))

    def test_an_unknown_order_and_the_one_that_switches_rf_on_say_so(self) -> None:
        for name, known, rf in (("transmitter.start", True, True), ("self.destroy", False, False)):
            message = {**ORDER, "payload": {**ORDER["payload"], "name": name}}
            command = parse_command(json.dumps(message), NODE, NOW)
            self.assertEqual((command.known, command.switches_rf_on), (known, rf))

    def test_an_order_delivered_twice_is_read_once(self) -> None:
        data = json.dumps(ORDER)
        command = self.node.read_command(data)
        self.assertEqual(command.request_id, "r1")
        self.assertIsNone(self.node.read_command(data))
        answer = self.node.result(command, "nack", "x" * 300)
        self.assertEqual((answer["destination"], answer["correlation_id"], answer["result"], len(answer["payload"]["reason"])),
                         ("nexuswave-server", "r1", "nack", 256))
        self.assertRaises(ValueError, self.node.result, command, "maybe")

    def test_the_messages_of_a_node(self) -> None:
        self.assertEqual(self.node.heartbeat()["msg_type"], "state.heartbeat")
        self.assertEqual(self.node.health("ok", uptime_s=1, messages=["a"])["payload"]["uptime_s"], 1)
        self.assertEqual(self.node.capabilities(["rds"], {"a": 1})["payload"]["capabilities"], ["rds"])
        alarm = self.node.alarm("level_high", "warning", True, "loud", about="mpx-1")
        self.assertEqual(alarm["payload"], {"code": "level_high", "severity": "warning", "active": True, "message": "loud",
                                            "node_id": "mpx-1"})
        self.assertRaises(ValueError, self.node.health, "fine")
        self.assertRaises(ValueError, self.node.health, "ok", -1)
        self.assertRaises(ValueError, self.node.alarm, "Bad code", "warning", True)
        self.assertRaises(ValueError, self.node.alarm, "a", "fatal", True)
        self.assertRaises(ValueError, self.node.alarm, "a", "info", True, "x" * 257)

    def test_the_chain_status(self) -> None:
        self.assertEqual(self.node.chain_status(**READING)["updated_ms"], NOW)
        for change in ({"level_dbfs": 1.0}, {"pi": "zz"}, {"ps": "123456789"}, {"lost": -1}, {"limiter_active": True}):
            with self.subTest(change):
                self.assertRaises(ValueError, self.node.chain_status, **{**READING, **change})


if __name__ == "__main__":
    unittest.main()
