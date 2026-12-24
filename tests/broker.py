"""A stand-in MQTT 3.1.1 broker on the loopback, only for the tests: QoS 0 and 1, no retained messages, no password.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import queue
import socket
import struct
import threading


def _packet(kind: int, body: bytes) -> bytes:
    size, length = len(body), bytearray()
    while True:
        byte, size = size & 0x7F, size >> 7
        length.append(byte | (0x80 if size else 0))
        if not size:
            return bytes([kind]) + bytes(length) + body


class Broker:
    def __init__(self) -> None:
        self._listener = socket.create_server(("127.0.0.1", 0))
        self.url = f"mqtt://127.0.0.1:{self._listener.getsockname()[1]}"
        self.published: queue.Queue[tuple[str, bytes]] = queue.Queue()
        self.subscribed = threading.Event()
        self._client: socket.socket | None = None
        self._lock = threading.Lock()
        threading.Thread(target=self._serve, daemon=True).start()

    def close(self) -> None:
        self._listener.close()
        if self._client is not None:
            self._client.close()

    def _send(self, data: bytes) -> None:
        with self._lock:
            assert self._client is not None
            self._client.sendall(data)

    def publish(self, topic: str, payload: bytes) -> None:
        """Delivers a message to the connected server, as a node publishing it would."""
        name = topic.encode("utf-8")
        self._send(_packet(0x30, struct.pack(">H", len(name)) + name + payload))

    def _serve(self) -> None:
        try:
            self._client, _ = self._listener.accept()
            stream = self._client.makefile("rb")
            while first := stream.read(1):
                size, shift = 0, 0
                while True:
                    byte = stream.read(1)[0]
                    size |= (byte & 0x7F) << shift
                    shift += 7
                    if not byte & 0x80:
                        break
                body = stream.read(size)
                kind = first[0] >> 4
                if kind == 1:
                    self._send(_packet(0x20, b"\x00\x00"))
                elif kind == 8:
                    at, granted = 2, bytearray()
                    while at < len(body):
                        at += 2 + int.from_bytes(body[at:at + 2], "big") + 1
                        granted.append(body[at - 1])
                    self._send(_packet(0x90, body[:2] + bytes(granted)))
                    self.subscribed.set()
                elif kind == 3:
                    end = 2 + int.from_bytes(body[:2], "big")
                    topic, rest = body[2:end].decode("utf-8"), body[end:]
                    if first[0] & 0x06:
                        self._send(_packet(0x40, rest[:2]))
                        rest = rest[2:]
                    self.published.put((topic, rest))
                elif kind == 12:
                    self._send(_packet(0xD0, b""))
                elif kind == 14:
                    return
        except (OSError, IndexError):
            return
