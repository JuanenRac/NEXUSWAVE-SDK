"""NEXUSWAVE-SDK - client of the server API with the standard library only.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any
from urllib.parse import urljoin, urlsplit

from nexuswave_sdk.chain import read_chain


class NexuswaveError(Exception):
    """The server answered with an error: the HTTP status and the error code it gave."""

    def __init__(self, status: int, code: str) -> None:
        super().__init__(f"NEXUSWAVE request failed with status {status} ({code})")
        self.status = status
        self.code = code


class NexuswaveClient:
    def __init__(self, base_url: str, ingest_token: str | None = None, timeout: float = 5.0) -> None:
        if urlsplit(base_url).scheme not in {"http", "https"}:
            raise ValueError("the server address must be http or https")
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

    def send(self, message: dict[str, Any]) -> None:
        self._request("/api/v1/messages", message)
