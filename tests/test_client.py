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
from nexuswave_sdk import NexuswaveClient


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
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

    def test_address_is_checked(self):
        with self.assertRaises(ValueError):
            NexuswaveClient("file:///etc/hosts")


if __name__ == "__main__":
    unittest.main()
