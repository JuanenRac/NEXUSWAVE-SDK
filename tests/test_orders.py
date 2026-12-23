"""NEXUSWAVE-SDK - alarms, orders, recovery codes and Retry-After of the Python client, against a local stand-in server.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from nexuswave_sdk import NexuswaveClient, NexuswaveError


class Handler(BaseHTTPRequestHandler):
    seen: list[tuple[str, str, str | None, object]] = []

    def _answer(self) -> None:
        length = int(self.headers.get("content-length") or 0)
        body = json.loads(self.rfile.read(length)) if length else None
        self.seen.append((self.command, self.path, self.headers.get("authorization"), body))
        limited = self.path == "/api/v1/info"
        data = json.dumps({"error": "rate_limited"} if limited else {"commands": [], "active": [], "history": []}).encode()
        self.send_response(429 if limited else 200)
        if limited:
            self.send_header("retry-after", "7")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = _answer

    def log_message(self, *args: object) -> None:
        pass


class OrdersTest(unittest.TestCase):
    def setUp(self) -> None:
        Handler.seen = []
        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.url = f"http://127.0.0.1:{server.server_port}"
        self.client = NexuswaveClient(self.url, read_token="read", admin_token="admin")

    def test_an_order_is_only_confirmed_when_the_caller_says_so(self) -> None:
        self.client.send_command("tx-1", "transmitter.start")
        self.client.send_command("tx-1", "transmitter.start", confirm=1)  # not the value True
        self.client.send_command("tx-1", "transmitter.start", confirm=True, timeout_ms=5000, arguments={"a": 1})
        path = "/api/v1/nodes/tx-1/commands"
        self.assertEqual(Handler.seen, [
            ("POST", path, "Bearer admin", {"name": "transmitter.start"}),
            ("POST", path, "Bearer admin", {"name": "transmitter.start"}),
            ("POST", path, "Bearer admin",
             {"name": "transmitter.start", "arguments": {"a": 1}, "confirm": True, "timeout_ms": 5000}),
        ])

    def test_alarms_read_like_the_nodes_and_the_rest_as_an_account(self) -> None:
        self.assertEqual(self.client.alarms()["active"], [])
        self.client.acknowledge_alarm("tx-1", "hot")
        self.assertEqual(self.client.commands(), [])
        self.assertEqual([(method, path, token) for method, path, token, _body in Handler.seen], [
            ("GET", "/api/v1/alarms", "Bearer read"), ("POST", "/api/v1/alarms/acknowledge", "Bearer admin"),
            ("GET", "/api/v1/commands", "Bearer admin"),
        ])
        self.assertEqual(Handler.seen[1][3], {"node_id": "tx-1", "code": "hot"})

    def test_the_rds_settings_go_as_they_are_to_the_route_of_the_node(self) -> None:
        self.client.send_rds("rds-1", "nexuswave-rds=1\npi=C201\n")
        self.client.send_rds("rds-1", "x", timeout_ms=5000)
        path = "/api/v1/nodes/rds-1/rds"
        self.assertEqual(Handler.seen, [
            ("POST", path, "Bearer admin", {"settings": "nexuswave-rds=1\npi=C201\n"}),
            ("POST", path, "Bearer admin", {"settings": "x", "timeout_ms": 5000}),
        ])

    def test_the_wait_of_a_refusal_is_kept(self) -> None:
        with self.assertRaises(NexuswaveError) as raised:
            self.client.info()
        self.assertEqual((raised.exception.code, raised.exception.retry_after_s), ("rate_limited", 7))


if __name__ == "__main__":
    unittest.main()
