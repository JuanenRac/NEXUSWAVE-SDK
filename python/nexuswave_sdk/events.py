"""NEXUSWAVE-SDK - the event socket of the server, with the standard library only.

A small WebSocket client for listening: the server only sends, so nothing but the control answers is written.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import base64
import hashlib
import http.client
import json
import os
import socket
from collections.abc import Iterator
from typing import Any, BinaryIO
from urllib.parse import urlsplit

_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
#: A node list is small; a longer message is refused instead of filling the memory.
MAX_MESSAGE_BYTES = 4 * 1024 * 1024
_TEXT, _CLOSE, _PING, _PONG, _CONTINUATION = 0x1, 0x8, 0x9, 0xA, 0x0


def _read(stream: BinaryIO, size: int) -> bytes:
    data = stream.read(size)
    if len(data) != size:
        raise ConnectionError("the event socket was cut")
    return data


def _frame(stream: BinaryIO) -> tuple[bool, int, bytes]:
    first, second = _read(stream, 2)
    size = second & 0x7F
    if second & 0x80:
        raise ConnectionError("a server must not mask its frames")
    if size >= 126:
        size = int.from_bytes(_read(stream, 2 if size == 126 else 8), "big")
    if size > MAX_MESSAGE_BYTES:
        raise ConnectionError("the message of the event socket is too long")
    return bool(first & 0x80), first & 0x0F, _read(stream, size)


def _control(opcode: int, payload: bytes) -> bytes:
    """A masked control frame, as a client must send them."""
    mask = os.urandom(4)
    masked = bytes(byte ^ mask[index % 4] for index, byte in enumerate(payload[:125]))
    return bytes([0x80 | opcode, 0x80 | len(masked)]) + mask + masked


def _nodes(message: bytes) -> list[dict[str, Any]] | None:
    try:
        found = json.loads(message.decode("utf-8")).get("nodes")
    except (ValueError, AttributeError, RecursionError):  # too deeply nested to be a node list
        return None
    return found if isinstance(found, list) else None


def iter_node_lists(
    base_url: str, read_token: str | None, timeout: float, idle_timeout: float | None
) -> Iterator[list[dict[str, Any]]]:
    """Yields the node list of each message. A refused connection raises ``ConnectionError``."""
    address = urlsplit(base_url)
    kind = http.client.HTTPSConnection if address.scheme == "https" else http.client.HTTPConnection
    connection = kind(address.hostname or "", address.port, timeout=timeout)
    key = base64.b64encode(os.urandom(16)).decode("ascii")
    headers = {"Upgrade": "websocket", "Connection": "Upgrade", "Sec-WebSocket-Key": key, "Sec-WebSocket-Version": "13"}
    if read_token is not None:
        headers["Authorization"] = f"Bearer {read_token}"
    stream = None
    try:
        connection.connect()
        link: socket.socket = connection.sock
        connection.request("GET", "/api/v1/events", headers=headers)
        # The answer is read from the socket itself: http.client would not give the bytes that follow it.
        stream = link.makefile("rb")
        status = stream.readline(4096).split()
        answer = {}
        while (line := stream.readline(4096).strip()):
            name, _, value = line.decode("latin-1").partition(":")
            answer[name.strip().lower()] = value.strip()
        accept = base64.b64encode(hashlib.sha1((key + _GUID).encode("ascii")).digest()).decode("ascii")
        if len(status) < 2 or status[1] != b"101" or answer.get("sec-websocket-accept") != accept:
            raise ConnectionError("the server refused the event socket")
        link.settimeout(idle_timeout)
        message = b""
        while True:
            final, opcode, payload = _frame(stream)
            if opcode == _CLOSE:
                link.sendall(_control(_CLOSE, payload[:2]))
                return
            if opcode == _PING:
                link.sendall(_control(_PONG, payload))
            elif opcode in (_TEXT, _CONTINUATION):
                message += payload
                if len(message) > MAX_MESSAGE_BYTES:
                    raise ConnectionError("the message of the event socket is too long")
                if final:
                    found = _nodes(message)
                    message = b""
                    if found is not None:
                        yield found
    finally:
        if stream is not None:
            stream.close()
        connection.close()
