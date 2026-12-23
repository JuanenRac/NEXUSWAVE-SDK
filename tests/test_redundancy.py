"""NEXUSWAVE-SDK - the main and backup chain calls of the Python client, against a stand-in for urlopen.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import io
import json
import sys
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from nexuswave_sdk import NexuswaveClient


class RedundancyTest(unittest.TestCase):
    def test_reads_and_orders(self) -> None:
        sent: list[tuple] = []

        def record(request: urllib.request.Request, timeout: float | None = None) -> io.BytesIO:
            sent.append((request.get_method(), request.full_url.split(":9", 1)[1], request.get_header("Authorization"),
                         request.data))
            return io.BytesIO(json.dumps({"chains": [], "simulated": True, "events": []}).encode())

        client = NexuswaveClient("http://127.0.0.1:9", read_token="read", admin_token="admin")
        with mock.patch.object(urllib.request, "urlopen", record):
            self.assertTrue(client.redundancy()["simulated"])
            self.assertEqual(client.redundancy_events("fm 1"), [])
            client.redundancy_events("fm-1", after=7)
            client.select_redundancy_leg("fm-1", "backup")
            client.release_redundancy("fm-1")
            client.unlock_redundancy("fm-1")

        self.assertEqual(sent, [
            ("GET", "/api/v1/redundancy", "Bearer read", None),
            ("GET", "/api/v1/redundancy/fm%201/events", "Bearer read", None),
            ("GET", "/api/v1/redundancy/fm-1/events?after=7", "Bearer read", None),
            ("POST", "/api/v1/redundancy/fm-1/override", "Bearer admin", b'{"leg": "backup"}'),
            ("POST", "/api/v1/redundancy/fm-1/release", "Bearer admin", None),
            ("POST", "/api/v1/redundancy/fm-1/unlock", "Bearer admin", None),
        ])


if __name__ == "__main__":
    unittest.main()
