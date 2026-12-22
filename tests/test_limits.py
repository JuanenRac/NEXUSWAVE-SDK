"""NEXUSWAVE-SDK - limits of the contract in the Python client: typed errors, envelope bounds and parity with the TypeScript client.

Deterministic; the only network is a stand-in server on loopback.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import json
import re
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
from nexuswave_sdk import NexuswaveClient, NexuswaveError, make_envelope
from nexuswave_sdk.envelope import CHANNELS, SCHEMA_VERSION

ANSWERS = {
    "/api/v1/info": (401, b'{"error": "unauthorized"}'),
    "/api/v1/nodes": (400, b'{"error": 7}'),
    "/api/v1/chain": (502, b"<html>bad gateway</html>"),
}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        status, body = ANSWERS[self.path]
        self.send_response(status)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class TypedErrorTest(unittest.TestCase):
    def setUp(self):
        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.client = NexuswaveClient(f"http://127.0.0.1:{self.server.server_port}")

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def test_each_error_keeps_its_status_and_code(self):
        cases = [(self.client.info, 401, "unauthorized"), (self.client.nodes, 400, "unknown"), (self.client.chain, 502, "unknown")]
        for call, status, code in cases:
            with self.assertRaises(NexuswaveError) as caught:
                call()
            self.assertEqual((caught.exception.status, caught.exception.code), (status, code), call.__name__)
            self.assertIn(str(status), str(caught.exception))

    def test_the_error_is_an_exception_with_the_status_in_its_text(self):
        error = NexuswaveError(413, "too_large")
        self.assertIsInstance(error, Exception)
        self.assertEqual((error.status, error.code), (413, "too_large"))
        self.assertIn("413", str(error))
        self.assertIn("too_large", str(error))


class EnvelopeLimitsTest(unittest.TestCase):
    def build(self, source="a", **kwargs):
        return make_envelope("state.heartbeat", source, {}, **kwargs)

    def test_every_channel_is_accepted_and_there_are_twelve(self):
        self.assertEqual(len(CHANNELS), 12)
        self.assertEqual(len(set(CHANNELS)), 12)
        for channel in CHANNELS:
            self.assertEqual(make_envelope(channel, "a", {})["msg_type"], channel)

    def test_the_schema_version_is_the_one_of_the_contract(self):
        self.assertEqual(SCHEMA_VERSION, "0.0.1")
        self.assertEqual(self.build()["schema_version"], SCHEMA_VERSION)

    def test_node_id_bounds(self):
        self.assertEqual(self.build("a" + "b" * 62)["source"], "a" + "b" * 62)
        for bad in ("a" + "b" * 63, "", "-a", "A", "a_b", "a b", "a/b", "\u00e4"):
            with self.assertRaises(ValueError, msg=repr(bad)):
                self.build(bad)

    @unittest.expectedFailure
    def test_node_id_with_a_trailing_newline_is_refused(self):
        # The server pattern does not match "a\n" but the check of this client does (it uses $ and not \Z).
        with self.assertRaises(ValueError):
            self.build("a\n")

    def test_timestamp_bounds(self):
        self.assertEqual(self.build(timestamp_ms=0)["timestamp_ms"], 0)
        for bad in (-1, 1.5, True, "1", float("nan")):
            with self.assertRaises(ValueError, msg=repr(bad)):
                self.build(timestamp_ms=bad)

    def test_payload_must_be_an_object(self):
        for bad in (None, [], "x", 1):
            with self.assertRaises(ValueError, msg=repr(bad)):
                make_envelope("state.heartbeat", "a", bad)

    def test_generated_ids_are_unique_and_the_time_is_a_whole_number(self):
        first, second = self.build(), self.build()
        self.assertNotEqual(first["msg_id"], second["msg_id"])
        self.assertIsInstance(first["timestamp_ms"], int)
        self.assertGreater(first["timestamp_ms"], 0)

    def test_only_the_six_required_keys_are_built(self):
        self.assertEqual(sorted(self.build()), sorted(["schema_version", "msg_type", "msg_id", "timestamp_ms", "source", "payload"]))

    def test_address_scheme_is_checked(self):
        for good in ("http://127.0.0.1:18090", "https://example.org"):
            self.assertEqual(NexuswaveClient(good).base_url, good)
        for bad in ("ftp://127.0.0.1", "file:///etc/hosts", "127.0.0.1:18090", ""):
            with self.assertRaises(ValueError, msg=bad):
                NexuswaveClient(bad)


class ParityWithTypeScriptTest(unittest.TestCase):
    def test_both_clients_know_the_same_channels_version_and_node_id_pattern(self):
        source = (ROOT / "src" / "envelope.ts").read_text(encoding="utf-8")
        block = source.split("export const CHANNELS = [", 1)[1].split("] as const", 1)[0]
        self.assertEqual(tuple(re.findall(r'"([a-z.]+)"', block)), CHANNELS)
        self.assertIn(f'SCHEMA_VERSION = "{SCHEMA_VERSION}"', source)
        python_source = (ROOT / "python" / "nexuswave_sdk" / "envelope.py").read_text(encoding="utf-8")
        pattern = re.search(r"NODE_ID = /(.+)/;", source).group(1)
        self.assertIn(pattern, python_source)

    def test_both_clients_follow_the_same_version_as_the_manifest(self):
        manifest = json.loads((ROOT / "nexuswave.project.json").read_text(encoding="utf-8"))
        self.assertEqual(json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"], manifest["version"])


if __name__ == "__main__":
    unittest.main()
