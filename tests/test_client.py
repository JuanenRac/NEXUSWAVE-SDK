"""NEXUSWAVE-SDK - tests of the Python client against a local stand-in server.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from nexuswave_sdk import NexuswaveClient, NexuswaveError, make_envelope


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/api/v1/info":
            self.send_response(503)
            body = json.dumps({"error": "down"}).encode()
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        body = json.dumps({"nodes": [{"node_id": "a"}]}).encode()
        self.send_response(200)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class ClientTest(unittest.TestCase):
    def test_nodes(self):
        server = HTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            client = NexuswaveClient(f"http://127.0.0.1:{server.server_port}")
            self.assertEqual(client.nodes(), [{"node_id": "a"}])
            with self.assertRaises(ValueError):
                client.send({})
        finally:
            server.shutdown()
            server.server_close()

    def test_error_code_of_the_server_is_kept(self):
        server = HTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            client = NexuswaveClient(f"http://127.0.0.1:{server.server_port}")
            with self.assertRaises(NexuswaveError) as caught:
                client.info()
            self.assertEqual((caught.exception.status, caught.exception.code), (503, "down"))
        finally:
            server.shutdown()
            server.server_close()

    def test_envelope_is_built_as_the_server_expects(self):
        message = make_envelope("state.heartbeat", "ip-mpx-1", {"uptime_s": 3}, msg_id="m1", timestamp_ms=42)
        self.assertEqual(message, {"schema_version": "0.0.1", "msg_type": "state.heartbeat", "msg_id": "m1",
                                   "timestamp_ms": 42, "source": "ip-mpx-1", "payload": {"uptime_s": 3}})
        self.assertEqual(len(make_envelope("node.alarm.event", "a", {})["msg_id"]), 36)

    def test_envelope_the_server_would_refuse_is_not_built(self):
        for args, kwargs in [(("unknown.channel", "a", {}), {}), (("state.heartbeat", "Bad Node", {}), {}),
                             (("state.heartbeat", "a", []), {}), (("state.heartbeat", "a", {}), {"timestamp_ms": -1}),
                             (("state.heartbeat", "a", {}), {"timestamp_ms": True})]:
            with self.assertRaises(ValueError):
                make_envelope(*args, **kwargs)

    def test_address_is_checked(self):
        with self.assertRaises(ValueError):
            NexuswaveClient("file:///etc/hosts")


if __name__ == "__main__":
    unittest.main()
