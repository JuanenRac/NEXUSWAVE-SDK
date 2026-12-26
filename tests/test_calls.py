"""NEXUSWAVE-SDK - what every call of the Python client sends, and how a cut or strange answer ends.

The only network is a stand-in server on loopback.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import base64
import hashlib
import json
import socket
import sys
import threading
import unittest
from unittest import mock
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
from nexuswave_sdk import NexuswaveClient, NexuswaveError, events

ANSWER = {"token": "session1", "users": [], "nodes": [], "commands": [], "events": []}


class Recorder(BaseHTTPRequestHandler):
    seen: list = []

    def _record(self):
        body = self.rfile.read(int(self.headers.get("content-length") or 0))
        self.seen.append((self.command, self.path, self.headers.get("authorization"), self.headers, body))
        data = json.dumps(ANSWER).encode()
        self.send_response(200)
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = _record

    def log_message(self, *args):
        pass


class CallTest(unittest.TestCase):
    def setUp(self):
        Recorder.seen = []
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Recorder)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.url = f"http://127.0.0.1:{self.server.server_port}"

    def sent(self, call, *args, **kwargs):
        Recorder.seen.clear()
        call(*args, **kwargs)
        self.assertEqual(len(Recorder.seen), 1)
        method, path, token, _, body = Recorder.seen[0]
        return method, path, token, json.loads(body) if body else None

    def test_the_calls_of_alarm_languages_network_and_notices(self):
        client = NexuswaveClient(self.url, "ing", read_token="rd", admin_token="adm")
        self.assertEqual(self.sent(client.alarms, "es")[:3], ("GET", "/api/v1/alarms?lang=es", "Bearer rd"))
        self.assertEqual(self.sent(client.alarms)[:2], ("GET", "/api/v1/alarms"))
        self.assertEqual(self.sent(client.alarm_settings)[:2], ("GET", "/api/v1/alarm-settings"))
        self.assertEqual(self.sent(client.save_alarm_settings, None), ("PUT", "/api/v1/alarm-settings", "Bearer adm", {"message_language": None}))
        self.assertEqual(self.sent(client.network)[:2], ("GET", "/api/v1/network"))
        self.assertEqual(self.sent(client.save_network_settings, False), ("PUT", "/api/v1/network", "Bearer adm", {"path_alarm": False}))
        self.assertEqual(self.sent(client.notice_channels)[:3], ("GET", "/api/v1/notices", "Bearer adm"))
        self.assertEqual(self.sent(client.save_notice_channels, telegram={"enabled": False}),
                         ("PUT", "/api/v1/notices", "Bearer adm", {"telegram": {"enabled": False}}))
        with mock.patch.dict(ANSWER, {"result": "off"}):
            self.assertEqual(client.test_notice("email"), "off")
        self.assertEqual(self.sent(client.send_report, "s", "t", [("a.csv", b"x,y")]),
                         ("POST", "/api/v1/notices/report", "Bearer ing", {"subject": "s", "text": "t", "files": [{"name": "a.csv", "data": "eCx5"}]}))
        with self.assertRaises(ValueError):
            NexuswaveClient(self.url).send_report("s", "t")

    def test_every_call_of_an_administrator_and_of_the_own_account(self):
        client = NexuswaveClient(self.url, admin_token="adm")
        admin = "Bearer adm"
        cases = [
            (client.users, (), "GET", "/users", None),
            (client.create_user, ("ann", "pw", "admin"), "POST", "/users", {"name": "ann", "password": "pw", "role": "admin"}),
            (client.delete_user, ("a/b c",), "DELETE", "/users/a%2Fb%20c", None),
            (client.audit, (), "GET", "/audit?limit=100", None),
            (client.backup, ("phrase",), "POST", "/backup", {"passphrase": "phrase"}),
            (client.server_info, (), "GET", "/system", None),
            (client.server_logs, (7,), "GET", "/system/logs?limit=7", None),
            (client.diagnostics, (), "GET", "/system/diagnostics", None),
            (client.restart_server, (), "POST", "/system/restart", {}),
            (client.restart_server, (True,), "POST", "/system/restart", {"confirm": "restart"}),
            (client.acknowledge_alarm, ("n1", "silence"), "POST", "/alarms/acknowledge", {"node_id": "n1", "code": "silence"}),
            (client.commands, (), "GET", "/commands", None),
            (client.select_redundancy_leg, ("c/1", "backup"), "POST", "/redundancy/c%2F1/override", {"leg": "backup"}),
            (client.release_redundancy, ("c1",), "POST", "/redundancy/c1/release", None),
            (client.unlock_redundancy, ("c1",), "POST", "/redundancy/c1/unlock", None),
            (client.update_status, (), "GET", "/update", None),
            (client.check_update, ("server",), "POST", "/update/check", {"component": "server"}),
            (client.apply_update, ("p1", "server"), "POST", "/update/apply", {"plan": "p1", "confirm": "server"}),
            (client.rollback_update, ("studio", "studio"), "POST", "/update/rollback", {"component": "studio", "confirm": "studio"}),
        ]
        for call, args, method, path, body in cases:
            with self.subTest(call=call.__name__, args=args):
                self.assertEqual(self.sent(call, *args), (method, "/api/v1" + path, admin, body))

    def test_an_order_is_confirmed_only_when_the_caller_says_so(self):
        client = NexuswaveClient(self.url, admin_token="adm")
        self.assertEqual(self.sent(client.send_command, "n/1", "transmitter.start")[1:],
                         ("/api/v1/nodes/n%2F1/commands", "Bearer adm", {"name": "transmitter.start"}))
        for truthy in (1, "yes"):
            self.assertNotIn("confirm", self.sent(client.send_command, "n1", "transmitter.start", confirm=truthy)[3])
        self.assertEqual(self.sent(client.send_command, "n1", "identify", arguments={}, confirm=True, timeout_ms=1000)[3],
                         {"name": "identify", "arguments": {}, "confirm": True, "timeout_ms": 1000})

    def test_only_the_changes_that_are_given_are_sent(self):
        client = NexuswaveClient(self.url, admin_token="adm")
        self.assertEqual(self.sent(client.change_user, "ann", reset_2fa=False)[3], {"reset_2fa": False})
        self.assertEqual(self.sent(client.change_user, "ann", role="observer", password="pw")[3],
                         {"role": "observer", "password": "pw"})

    def test_a_session_is_used_after_signing_in_and_forgotten_after_leaving(self):
        client = NexuswaveClient(self.url, read_token="read")
        self.assertEqual(self.sent(client.login, "ann", "pw"), ("POST", "/api/v1/login", None, {"name": "ann", "password": "pw"}))
        self.assertEqual(self.sent(client.login, "ann", "pw", "123456")[3]["code"], "123456")
        own = [
            (client.me, (), "GET", "/me", None),
            (client.change_password, ("a", "b"), "POST", "/me/password", {"current": "a", "password": "b"}),
            (client.setup_two_factor, ("pw",), "POST", "/me/2fa", {"password": "pw"}),
            (client.confirm_two_factor, ("123456",), "POST", "/me/2fa/confirm", {"code": "123456"}),
            (client.disable_two_factor, ("pw",), "POST", "/me/2fa/disable", {"password": "pw"}),
            (client.renew_recovery_codes, ("pw",), "POST", "/me/2fa/recovery", {"password": "pw"}),
        ]
        for call, args, method, path, body in own:
            with self.subTest(call=call.__name__):
                self.assertEqual(self.sent(call, *args), (method, "/api/v1" + path, "Bearer session1", body))
        self.assertEqual(self.sent(client.nodes)[2], "Bearer read", "the read token goes before the session")
        self.sent(client.logout)
        self.assertIsNone(self.sent(client.me)[2])

    def test_a_restore_asks_to_be_confirmed_and_ends_the_session(self):
        client = NexuswaveClient(self.url)
        client.login("ann", "pw")
        self.assertEqual(self.sent(client.restore, {"v": 1}, "phrase")[2:],
                         ("Bearer session1", {"passphrase": "phrase", "backup": {"v": 1}}))
        self.assertIsNone(self.sent(client.me)[2])
        self.assertEqual(self.sent(client.restore, {}, "phrase", True)[3]["confirm"], "restore")

    def test_the_read_routes(self):
        client = NexuswaveClient(self.url, read_token="read")
        for call, args, path in [(client.alarms, (), "/alarms"), (client.redundancy, (), "/redundancy"),
                                 (client.redundancy_events, ("c 1",), "/redundancy/c%201/events"),
                                 (client.redundancy_events, ("c1", -1), "/redundancy/c1/events"),
                                 (client.redundancy_events, ("c1", 4), "/redundancy/c1/events?after=4")]:
            self.assertEqual(self.sent(call, *args), ("GET", "/api/v1" + path, "Bearer read", None))

    def test_a_package_goes_as_it_is_with_its_signature_in_a_header(self):
        client = NexuswaveClient(self.url, admin_token="adm")
        client.upload_update("server", b"\x00\xff", '{"s": "\u00f1"}')
        _, path, _, headers, body = Recorder.seen[0]
        self.assertEqual((path, body), ("/api/v1/update/package?component=server", b"\x00\xff"))
        self.assertEqual(headers["content-type"], "application/octet-stream")
        self.assertEqual(base64.b64decode(headers["x-nexuswave-signature"]).decode("utf-8"), '{"s": "\u00f1"}')

    def test_tokens_that_cannot_travel_and_a_send_without_one_are_refused(self):
        for keyword in ("read_token", "admin_token"):
            for value in ("a b", "a\n", "\u00f1"):
                with self.assertRaises(ValueError) as caught:
                    NexuswaveClient(self.url, **{keyword: value})
                self.assertNotIn(value, str(caught.exception))
        with self.assertRaises(ValueError):
            NexuswaveClient(self.url).send({})
        self.assertEqual(Recorder.seen, [])


class Raw:
    """Answers one connection with the given bytes, built from the request, and cuts it."""

    def __init__(self, test: unittest.TestCase, answer) -> None:
        listener = socket.create_server(("127.0.0.1", 0))
        self.url = f"http://127.0.0.1:{listener.getsockname()[1]}"
        self.after = b""

        def serve() -> None:
            client, _ = listener.accept()
            with client:
                client.settimeout(5)
                request = b""
                while b"\r\n\r\n" not in request:
                    request += client.recv(4096)
                client.sendall(answer(request))
                client.shutdown(socket.SHUT_WR)
                try:
                    while data := client.recv(4096):
                        self.after += data
                except OSError:
                    pass

        self.thread = threading.Thread(target=serve, daemon=True)
        self.thread.start()
        test.addCleanup(listener.close)
        test.addCleanup(self.thread.join, 5)


class CutAnswerTest(unittest.TestCase):
    def test_a_cut_error_answer_still_gives_the_status(self):
        answer = b"HTTP/1.1 503 Busy\r\nretry-after: 9\r\ncontent-length: 100\r\n\r\n{\"error\""
        client = NexuswaveClient(Raw(self, lambda _: answer).url)
        with self.assertRaises(NexuswaveError) as caught:
            client.info()
        self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.retry_after_s), (503, "unknown", 9))


def frame(opcode: int, payload: bytes, final: bool = True, masked: bool = False) -> bytes:
    size = len(payload)
    length = bytes([size]) if size < 126 else bytes([126]) + size.to_bytes(2, "big")
    if masked:
        length = bytes([length[0] | 0x80]) + length[1:]
    return bytes([(0x80 if final else 0) | opcode]) + length + payload


def upgrade(frames: bytes):
    def answer(request: bytes) -> bytes:
        key = next(line.split(b":")[1].strip() for line in request.split(b"\r\n") if line.lower().startswith(b"sec-websocket-key"))
        accept = base64.b64encode(hashlib.sha1(key + b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest())
        return b"HTTP/1.1 101 Switching\r\nSec-WebSocket-Accept: " + accept + b"\r\n\r\n" + frames

    return answer


class EventSocketTest(unittest.TestCase):
    def lists(self, frames: bytes):
        server = Raw(self, upgrade(frames))
        return server, NexuswaveClient(server.url).events(idle_timeout=5)

    def test_parts_a_ping_between_them_and_a_long_message(self):
        long = json.dumps({"nodes": [{"node_id": "a" * 300}]}).encode()
        frames = (frame(1, b'{"nodes"', final=False) + frame(9, b"hi") + frame(0, b": []}") + frame(1, long)
                  + frame(8, b"\x03\xe8bye"))
        server, lists = self.lists(frames)
        self.assertEqual(list(lists), [[], [{"node_id": "a" * 300}]])
        server.thread.join(5)
        self.assertEqual(server.after[0], 0x8A, "the pong")
        self.assertIn(0x88, server.after, "the close")

    def test_messages_that_are_not_node_lists_are_skipped(self):
        frames = b"".join(frame(1, text) for text in (b"{", b"[1]", b'{"nodes": 1}', b"\xff", b"{}"))
        deep = b"[" * 60000
        _, lists = self.lists(frames + frame(1, deep) + frame(1, b'{"nodes": [1]}') + frame(8, b""))
        self.assertEqual(list(lists), [[1]])

    def test_a_cut_or_a_wrong_frame_ends_in_a_connection_error(self):
        too_long = bytes([0x81, 127]) + (events.MAX_MESSAGE_BYTES + 1).to_bytes(8, "big")
        for frames, reason in ((b"", "cut"), (b"\x81", "cut"), (frame(1, b"abc")[:-1], "cut"),
                               (frame(1, b"x", masked=True), "mask"), (too_long, "too long")):
            with self.subTest(frames=frames[:4]), self.assertRaisesRegex(ConnectionError, reason):
                list(self.lists(frames)[1])

    def test_parts_that_add_up_to_too_much_are_refused(self):
        part = frame(0, b"x" * 40, final=False)
        limit = events.MAX_MESSAGE_BYTES
        events.MAX_MESSAGE_BYTES = 100
        self.addCleanup(setattr, events, "MAX_MESSAGE_BYTES", limit)
        with self.assertRaisesRegex(ConnectionError, "too long"):
            list(self.lists(frame(1, b"x" * 40, final=False) + part + part)[1])


if __name__ == "__main__":
    unittest.main()
