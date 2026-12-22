"""The read token of the Python client, against stand-ins on loopback.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import base64
import hashlib
import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import ClassVar

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

from nexuswave_sdk import NexuswaveClient, NexuswaveError

READ_VALUE = "read-" + "r" * 24
INGEST_VALUE = "ingest-" + "i" * 24


def _text(payload: bytes, opcode: int = 0x1, final: bool = True) -> bytes:
    size = bytes([len(payload)]) if len(payload) < 126 else bytes([126]) + len(payload).to_bytes(2, "big")
    return bytes([(0x80 if final else 0) | opcode]) + size + payload


class _Server(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    seen: ClassVar[list[tuple[str, str | None]]] = []
    redirect_to: ClassVar[str | None] = None

    def log_message(self, *args: object) -> None:
        pass

    def _answer(self, status: int, body: dict[str, object]) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.send_header("connection", "close")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        authorization = self.headers.get("authorization")
        self.seen.append((self.path, authorization))
        if self.redirect_to is not None:
            self.send_response(302)
            self.send_header("location", self.redirect_to)
            self.send_header("content-length", "0")
            self.send_header("connection", "close")
            self.end_headers()
        elif authorization != f"Bearer {READ_VALUE}":
            self._answer(401, {"error": "unauthorized"})
        elif self.path == "/api/v1/events":
            key = self.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
            self.send_response(101)
            self.send_header("upgrade", "websocket")
            self.send_header("connection", "Upgrade")
            self.send_header("sec-websocket-accept", base64.b64encode(hashlib.sha1(key.encode()).digest()).decode())
            self.end_headers()
            long_list = json.dumps({"nodes": [{"node_id": "n" * 200}]}).encode()
            self.wfile.write(_text(b"not json") + _text(long_list))
            self.wfile.write(_text(b'{"nodes"', final=False) + _text(b": []}", opcode=0x0) + bytes([0x88, 0]))
            self.wfile.flush()
            self.close_connection = True
        else:
            self._answer(200, {"nodes": [], "simulated": False})

    def do_POST(self) -> None:
        self.seen.append((self.path, self.headers.get("authorization")))
        self.rfile.read(int(self.headers["content-length"]))
        self._answer(202, {"accepted": "m"})


def _serve(test: unittest.TestCase, handler: type[BaseHTTPRequestHandler]) -> str:
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    test.addCleanup(server.server_close)
    test.addCleanup(server.shutdown)
    return f"http://127.0.0.1:{server.server_address[1]}"


class ReadTokenTest(unittest.TestCase):
    def setUp(self) -> None:
        _Server.seen.clear()
        _Server.redirect_to = None
        self.base = _serve(self, _Server)

    def test_reads_carry_the_read_token_and_a_message_the_ingest_one(self) -> None:
        client = NexuswaveClient(self.base, INGEST_VALUE, read_token=READ_VALUE)
        client.info()
        client.nodes()
        client.chain()
        client.send({})
        self.assertEqual(
            [value for _, value in _Server.seen], [f"Bearer {READ_VALUE}"] * 3 + [f"Bearer {INGEST_VALUE}"]
        )

    def test_without_a_token_no_header_is_sent_and_the_refusal_is_typed(self) -> None:
        for value in (None, ""):
            with self.assertRaises(NexuswaveError) as raised:
                NexuswaveClient(self.base, read_token=value).nodes()
            self.assertEqual(raised.exception.status, 401)
        self.assertEqual([value for _, value in _Server.seen], [None, None])

    def test_a_redirection_does_not_carry_the_token(self) -> None:
        other = _serve(self, type("Other", (_Server,), {"redirect_to": None}))
        _Server.redirect_to = f"{other}/api/v1/nodes"
        with self.assertRaises(NexuswaveError):
            NexuswaveClient(self.base, read_token=READ_VALUE).nodes()
        self.assertEqual(_Server.seen[-1], ("/api/v1/nodes", None))

    def test_a_token_that_cannot_travel_in_a_header_is_refused_without_repeating_it(self) -> None:
        for value in ("with space", "line\nbreak", "non-ascii-\u00f1"):
            with self.assertRaises(ValueError) as raised:
                NexuswaveClient(self.base, read_token=value)
            self.assertNotIn(value, str(raised.exception))

    def test_the_token_is_not_shown_by_the_client(self) -> None:
        self.assertNotIn(READ_VALUE, repr(NexuswaveClient(self.base, read_token=READ_VALUE)))

    def test_the_event_socket_sends_the_token_and_reads_the_node_lists(self) -> None:
        lists = list(NexuswaveClient(self.base, read_token=READ_VALUE).events(idle_timeout=5))
        self.assertEqual(lists, [[{"node_id": "n" * 200}], []])
        self.assertEqual(_Server.seen, [("/api/v1/events", f"Bearer {READ_VALUE}")])

    def test_a_refused_event_socket_is_an_error(self) -> None:
        with self.assertRaises(ConnectionError):
            next(NexuswaveClient(self.base).events())


if __name__ == "__main__":
    unittest.main()
