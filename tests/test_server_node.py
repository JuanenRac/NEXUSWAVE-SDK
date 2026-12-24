"""A node built with the SDK against a real NEXUSWAVE-SERVER, over HTTP and over MQTT (the broker is a stand-in of the tests).

NEXUSWAVE_SERVER_DIR names a built server; without it these tests are skipped. Nothing is transmitted and no node is real.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
sys.path.insert(0, str(ROOT / "tests"))

from broker import Broker

from nexuswave_sdk import (
    LIMITED_TO_NODE_MAXIMUM,
    POWER_SET,
    NexuswaveClient,
    NexuswaveError,
    NexuswaveNode,
    chain_topic,
    command_topic,
    topic,
)

SERVER_DIR = os.environ.get("NEXUSWAVE_SERVER_DIR", "")


@unittest.skipUnless(SERVER_DIR, "NEXUSWAVE_SERVER_DIR is not set; the tests against a real server are skipped")
class NodeAgainstServerTest(unittest.TestCase):
    def setUp(self) -> None:
        self.broker = Broker()
        self.addCleanup(self.broker.close)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        ingest, admin = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        env = {key: value for key, value in os.environ.items() if not key.startswith("NEXUSWAVE_") and key != "STATE_DIRECTORY"}
        env.update(NEXUSWAVE_PORT=str(port), NEXUSWAVE_INGEST_TOKEN=ingest, NEXUSWAVE_ADMIN_TOKEN=admin,
                   NEXUSWAVE_MQTT_URL=self.broker.url, NEXUSWAVE_RATE_LIMIT_PER_MINUTE="0")
        process = subprocess.Popen([shutil.which("node"), "dist/server.mjs"], cwd=Path(SERVER_DIR).resolve(), env=env,
                                   stdout=subprocess.DEVNULL)
        self.addCleanup(process.wait, 10)
        self.addCleanup(process.terminate)
        self.client = NexuswaveClient(f"http://127.0.0.1:{port}", ingest, admin_token=admin)
        self.until(lambda: self.client.health() == {"status": "ok"})
        self.assertTrue(self.broker.subscribed.wait(20), "the server did not subscribe")
        self.node = NexuswaveNode("tx-sim")

    def until(self, condition) -> None:
        deadline = time.monotonic() + 20
        while True:
            try:
                if condition():
                    return
            except (urllib.error.URLError, OSError):
                pass
            if time.monotonic() > deadline:
                self.fail("the server did not get there")
            time.sleep(0.05)

    def publish(self, message: dict) -> None:
        self.broker.publish(topic(self.node.node_id, message["msg_type"]), json.dumps(message).encode("utf-8"))

    def test_messages_chain_status_and_orders(self) -> None:
        # Over HTTP.
        self.client.send(self.node.heartbeat())
        self.client.send(self.node.health("ok", uptime_s=5))
        self.client.send(self.node.capabilities(["transmitter"]))
        self.assertEqual([node["node_id"] for node in self.client.nodes()], ["tx-sim"])
        self.client.send(self.node.alarm("temperature_high", "warning", True, "simulated"))
        self.assertEqual([alarm["code"] for alarm in self.client.alarms()["active"]], ["temperature_high"])
        # Over MQTT.
        self.publish(self.node.alarm("temperature_high", "warning", False))
        self.until(lambda: self.client.alarms()["active"] == [])
        status = self.node.chain_status(-20.0, 0.5, received=1, lost=0, reordered=0, limiter_enabled=False,
                                        limiter_active=False, pi="C201", ps="SIM")
        self.broker.publish(chain_topic("tx-sim"), json.dumps(status).encode("utf-8"))
        # The server never dates a status later than its arrival, so the time may differ by the gap between two clocks.
        self.until(lambda: [{**node, "updated_ms": 0} for node in self.client.chain()["nodes"]] == [{**status, "updated_ms": 0}])
        for send, name in ((lambda: self.client.send_command("tx-sim", "identify"), "identify"),
                           (lambda: self.client.send_rds("tx-sim", "nexuswave-rds=1\npi=C201\n"), "rds.apply")):
            sent = send()
            where, data = self.broker.published.get(timeout=10)
            self.assertEqual(where, command_topic("tx-sim"))
            command = self.node.read_command(data)
            self.assertEqual((command.request_id, command.name, command.known), (sent["request_id"], name, True))
            for result, state in (("ack", "acknowledged"), ("done", "done")):
                self.publish(self.node.result(command, result))
                self.until(lambda: self.client.commands()[0]["status"] == state)

    def test_a_power_setpoint_and_the_report_of_the_transmitter(self) -> None:
        self.client.send(self.node.heartbeat())
        sent = self.client.set_power("tx-sim", 40)
        _where, data = self.broker.published.get(timeout=10)
        command = self.node.read_command(data)
        self.assertEqual((command.name, command.known, command.switches_rf_on), (POWER_SET, True, False))
        self.assertEqual((command.request_id, command.arguments), (sent["request_id"], {"power_w": 40}))
        self.publish(self.node.result(command, "done", LIMITED_TO_NODE_MAXIMUM))
        self.until(lambda: self.client.commands()[0].get("reason") == LIMITED_TO_NODE_MAXIMUM)
        self.publish(self.node.transmitter_status(
            {"forward_power_w": 30, "power_setpoint_w": 30, "power_max_w": 30, "interlock_open": 1}, simulated=True))
        self.until(lambda: self.client.power_schedule("tx-sim")["node"] is not None)
        report = self.client.power_schedule("tx-sim")["node"]
        self.assertEqual((report["simulated"], report["max_w"], report["interlock_open"]), (True, 30, True))
        with self.assertRaises(NexuswaveError) as caught:
            self.client.set_power("tx-sim", 10)
        self.assertEqual(caught.exception.code, "interlock")
        self.assertFalse(self.client.save_emission_settings(False)["silence_log"])
        self.assertFalse(self.client.emission_settings()["silence_log"])


if __name__ == "__main__":
    unittest.main()
