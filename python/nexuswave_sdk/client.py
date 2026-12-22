"""NEXUSWAVE-SDK - client of the server API with the standard library only.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request
from collections.abc import Iterator
from typing import Any
from urllib.parse import urljoin, urlsplit

from nexuswave_sdk.chain import read_chain
from nexuswave_sdk.events import iter_node_lists


class NexuswaveError(Exception):
    """The server answered with an error: the HTTP status and the error code it gave."""

    def __init__(self, status: int, code: str) -> None:
        super().__init__(f"NEXUSWAVE request failed with status {status} ({code})")
        self.status = status
        self.code = code


class NexuswaveClient:
    def __init__(
        self, base_url: str, ingest_token: str | None = None, timeout: float = 5.0, *, read_token: str | None = None
    ) -> None:
        """``read_token`` is the NEXUSWAVE_READ_TOKEN of the server, if it has one: it is only kept in memory."""
        if urlsplit(base_url).scheme not in {"http", "https"}:
            raise ValueError("the server address must be http or https")
        # The value is never put in the message: errors end up in logs.
        if read_token and not all("!" <= char <= "~" for char in read_token):
            raise ValueError("the read token must be printable ASCII without spaces")
        self._read_token = read_token or None
        self.base_url = base_url
        self.ingest_token = ingest_token
        self.timeout = timeout

    def _request(self, path: str, body: dict[str, Any] | None = None) -> Any:
        headers = {}
        data = None
        if body is not None:
            if self.ingest_token is None:
                raise ValueError("an ingest token is needed to send messages")
            headers = {"content-type": "application/json", "authorization": f"Bearer {self.ingest_token}"}
            data = json.dumps(body).encode("utf-8")
        request = urllib.request.Request(urljoin(self.base_url, path), data=data, headers=headers)
        if body is None and self._read_token is not None:
            # Unredirected: a redirection must not carry the token to another address.
            request.add_unredirected_header("Authorization", f"Bearer {self._read_token}")
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            code = "unknown"
            try:
                found = json.load(error).get("error")
                if isinstance(found, str):
                    code = found
            except (ValueError, AttributeError):
                pass
            finally:
                error.close()
            raise NexuswaveError(error.code, code) from None

    def info(self) -> dict[str, str]:
        return self._request("/api/v1/info")

    def nodes(self) -> list[dict[str, Any]]:
        return self._request("/api/v1/nodes")["nodes"]

    def chain(self) -> dict[str, Any]:
        """Status of the audio chain; the nodes that do not follow the contract are left out."""
        return read_chain(self._request("/api/v1/chain"))

    def events(self, idle_timeout: float | None = None) -> Iterator[list[dict[str, Any]]]:
        """Node lists of the event socket, one for each message, until the server closes it.

        ``idle_timeout`` limits the wait between two messages (no limit by default); the connection itself has ``timeout``.
        """
        return iter_node_lists(self.base_url, self._read_token, self.timeout, idle_timeout)

    def send(self, message: dict[str, Any]) -> None:
        self._request("/api/v1/messages", message)
