"""NEXUSWAVE-SDK - the audio automation calls of the Python client, against a stand-in for urlopen.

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


class AutomationTest(unittest.TestCase):
    def test_reads_and_changes(self) -> None:
        sent: list[tuple] = []

        def record(request: urllib.request.Request, timeout: float | None = None) -> io.BytesIO:
            sent.append((request.get_method(), request.full_url.split(":9", 1)[1], request.get_header("Authorization"),
                         request.data))
            return io.BytesIO(json.dumps({"available": False, "simulated": False, "events": []}).encode())

        client = NexuswaveClient("http://127.0.0.1:9", read_token="read", admin_token="admin")
        with mock.patch.object(urllib.request, "urlopen", record):
            self.assertFalse(client.automation()["available"])
            client.automation_schedule()
            client.save_automation_schedule({"revision": 3})
            self.assertEqual(client.automation_history(), [])
            client.automation_history(after=7)
            client.override_automation("program", "day")
            client.override_automation("program", "day", minutes=30)
            client.release_automation()

        self.assertEqual(sent, [
            ("GET", "/api/v1/automation", "Bearer read", None),
            ("GET", "/api/v1/automation/schedule", "Bearer read", None),
            ("PUT", "/api/v1/automation/schedule", "Bearer admin", b'{"revision": 3}'),
            ("GET", "/api/v1/automation/history", "Bearer read", None),
            ("GET", "/api/v1/automation/history?after=7", "Bearer read", None),
            ("POST", "/api/v1/automation/override", "Bearer admin", b'{"source": "program", "profile": "day"}'),
            ("POST", "/api/v1/automation/override", "Bearer admin",
             b'{"source": "program", "profile": "day", "minutes": 30}'),
            ("POST", "/api/v1/automation/release", "Bearer admin", None),
        ])


if __name__ == "__main__":
    unittest.main()
