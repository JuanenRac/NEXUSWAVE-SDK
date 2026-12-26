"""NEXUSWAVE-SDK - client of the server API with the standard library only.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import base64
import http.client
import json
import urllib.error
import urllib.request
from collections.abc import Iterator
from typing import Any
from urllib.parse import quote, urlencode, urljoin, urlsplit

from nexuswave_sdk.chain import read_chain
from nexuswave_sdk.events import iter_node_lists


class NexuswaveError(Exception):
    """The server answered with an error: the HTTP status and the error code it gave."""

    def __init__(self, status: int, code: str, retry_after_s: int | None = None) -> None:
        """``retry_after_s`` is the ``Retry-After`` of the answer, when the server sent one."""
        super().__init__(f"NEXUSWAVE request failed with status {status} ({code})")
        self.status = status
        self.code = code
        self.retry_after_s = retry_after_s


class NexuswaveClient:
    def __init__(
        self, base_url: str, ingest_token: str | None = None, timeout: float = 5.0, *, read_token: str | None = None,
        admin_token: str | None = None,
    ) -> None:
        """``read_token`` is the NEXUSWAVE_READ_TOKEN of the server, if it has one, and ``admin_token`` its
        NEXUSWAVE_ADMIN_TOKEN, for the routes of an administrator without signing in: both are only kept in memory."""
        if urlsplit(base_url).scheme not in {"http", "https"}:
            raise ValueError("the server address must be http or https")
        # The value is never put in the message: errors end up in logs.
        if read_token and not all("!" <= char <= "~" for char in read_token):
            raise ValueError("the read token must be printable ASCII without spaces")
        if admin_token and not all("!" <= char <= "~" for char in admin_token):
            raise ValueError("the administrator token must be printable ASCII without spaces")
        self._read_token = read_token or None
        self._admin_token = admin_token or None
        self._session: str | None = None
        self.base_url = base_url
        self.ingest_token = ingest_token
        self.timeout = timeout

    def _request(self, path: str, body: dict[str, Any] | None = None) -> Any:
        if body is None:
            # A session serves to read as well as the read token does.
            return self._call("GET", path, self._read_token or self._session)
        if self.ingest_token is None:
            raise ValueError("an ingest token is needed to send messages")
        return self._call("POST", path, self.ingest_token, body)

    def _call(self, method: str, path: str, token: str | None, body: dict[str, Any] | None = None, *,
              raw: bytes | None = None, extra: dict[str, str] | None = None, timeout: float | None = None) -> Any:
        headers = dict(extra or {})
        data = raw
        if raw is not None:
            headers["content-type"] = "application/octet-stream"
        if body is not None:
            headers["content-type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        request = urllib.request.Request(urljoin(self.base_url, path), data=data, headers=headers, method=method)
        if token is not None:
            # Unredirected: a redirection must not carry the token to another address.
            request.add_unredirected_header("Authorization", f"Bearer {token}")
        try:
            with urllib.request.urlopen(request, timeout=self.timeout if timeout is None else timeout) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            code = "unknown"
            try:
                found = json.load(error).get("error")
                if isinstance(found, str):
                    code = found
            except (ValueError, AttributeError, RecursionError, OSError, http.client.HTTPException):
                pass
            finally:
                error.close()
            wait = str(error.headers.get("retry-after") if error.headers else "")
            raise NexuswaveError(error.code, code, int(wait) if wait.isdigit() and int(wait) > 0 else None) from None

    def health(self) -> dict[str, str]:
        """``{"status": "ok"}`` while the server is up; it never asks for a token and none is sent."""
        return self._call("GET", "/healthz", None)

    def info(self) -> dict[str, str]:
        return self._request("/api/v1/info")

    def nodes(self) -> list[dict[str, Any]]:
        return self._request("/api/v1/nodes")["nodes"]

    def chain(self, meters: bool = False) -> dict[str, Any]:
        """Status of the audio chain; the nodes that do not follow the contract are left out."""
        return read_chain(self._request("/api/v1/chain" + ("?detail=meters" if meters else "")))

    def history(self) -> dict[str, Any]:
        """The series of readings the server keeps; ``retention_hours`` is 0 when it keeps none."""
        return self._request("/api/v1/history")

    def node_history(self, node_id: str, from_ms: int | None = None, to_ms: int | None = None,
                     max_points: int | None = None) -> dict[str, Any]:
        """The readings of one node (the last hour when no moment is given), at most ``max_points`` for each series."""
        asked = {"from_ms": from_ms, "to_ms": to_ms, "max_points": max_points}
        query = urlencode({name: value for name, value in asked.items() if value is not None})
        return self._request("/api/v1/history/" + quote(node_id, safe="") + ("?" + query if query else ""))

    def history_settings(self) -> dict[str, Any]:
        """How long the readings are kept and how long they can be kept."""
        return self._request("/api/v1/history-settings")

    def save_history_settings(self, retention_hours: int) -> dict[str, Any]:
        """Administrator or technician. Fewer hours drop the older readings; more than ``max_hours`` is refused (``rejected``)."""
        return self._admin("PUT", "/history-settings", {"retention_hours": retention_hours})

    def emission(self, from_ms: int | None = None, to_ms: int | None = None, limit: int | None = None) -> dict[str, Any]:
        """What was selected on air, period by period (``entries``)."""
        asked = {"from_ms": from_ms, "to_ms": to_ms, "limit": limit}
        query = urlencode({name: value for name, value in asked.items() if value is not None})
        return self._request("/api/v1/emission" + ("?" + query if query else ""))

    def emission_settings(self) -> dict[str, Any]:
        """Whether the silences the nodes report are recorded (``silence_log``)."""
        return self._request("/api/v1/emission/settings")

    def save_emission_settings(self, silence_log: bool) -> dict[str, Any]:
        """Switch the recording of silences on or off; administrator or technician."""
        return self._admin("PUT", "/emission/settings", {"silence_log": silence_log})

    # Power of a transmitter. With ``send`` on, the level of the timetable goes to the node; nothing here switches RF on.

    def set_power(self, node_id: str, power_w: float, *, timeout_ms: int | None = None) -> dict[str, Any]:
        """One power setpoint by hand, in watts; administrator or technician. A power above the maximum of the node is sent as that
        maximum and the answer carries ``limited``; follow the order with ``commands``. Refused with the code ``timetable`` when the timetable of the node sends its power, and with
        ``fault``, ``interlock`` or ``mute`` while the node is held (then only 0 W is taken)."""
        body: dict[str, Any] = {"power_w": power_w}
        if timeout_ms is not None:
            body["timeout_ms"] = timeout_ms
        return self._admin("POST", f"/nodes/{quote(node_id, safe='')}/power", body)

    def power_schedule(self, node_id: str) -> dict[str, Any]:
        """The timetable (``programme``), the level it asks for now (``level_w``) and the next change."""
        return self._request(f"/api/v1/nodes/{quote(node_id, safe='')}/power-schedule")

    def save_power_schedule(self, node_id: str, schedule: dict[str, Any]) -> dict[str, Any]:
        """Replace the whole timetable; administrator or technician."""
        return self._admin("PUT", f"/nodes/{quote(node_id, safe='')}/power-schedule", schedule)

    # Live texts of the RDS of a node. Signed in or with the administrator token: the addresses of the sources are part of them.

    def rds_live(self, node_id: str) -> dict[str, Any]:
        """The programme of a node and what it gives now; administrator, technician or operator."""
        return self._admin("GET", f"/nodes/{quote(node_id, safe='')}/rds-live")

    def save_rds_live(self, node_id: str, programme: dict[str, Any]) -> dict[str, Any]:
        """Replace the whole programme; administrator or technician."""
        return self._admin("PUT", f"/nodes/{quote(node_id, safe='')}/rds-live", programme)

    def preview_rds_live(self, programme: dict[str, Any], at_ms: int) -> dict[str, Any]:
        """What the programme would give at another moment, without saving it or sending it; administrator or technician."""
        return self._admin("POST", "/rds-live/preview", {"programme": programme, "at_ms": at_ms})

    def test_rds_source(self, source: dict[str, Any], settings: str | None = None) -> dict[str, Any]:
        """Read a source once; administrator or technician. ``ok`` false comes with ``error``."""
        body: dict[str, Any] = {"source": source}
        if settings is not None:
            body["settings"] = settings
        return self._admin("POST", "/rds-sources/test", body, timeout=max(self.timeout, 30.0))

    def push_rds_source_value(self, node_id: str, source_id: str, *, artist: str | None = None, title: str | None = None,
                              text: str | None = None) -> None:
        """Bring a text to a ``webhook`` source; administrator, technician or operator."""
        values = {"artist": artist, "title": title, "text": text}
        body = {name: value for name, value in values.items() if value is not None}
        self._admin("POST", f"/nodes/{quote(node_id, safe='')}/rds-live/sources/{quote(source_id, safe='')}/value", body)

    def events(self, idle_timeout: float | None = None) -> Iterator[list[dict[str, Any]]]:
        """Node lists of the event socket, one for each message, until the server closes it.

        ``idle_timeout`` limits the wait between two messages (no limit by default); the connection itself has ``timeout``.
        """
        return iter_node_lists(self.base_url, self._read_token or self._session, self.timeout, idle_timeout)

    def send(self, message: dict[str, Any]) -> None:
        self._request("/api/v1/messages", message)

    # Accounts: the server needs a data folder for them. The routes of the own account need a signed in session;
    # those of an administrator take the session or, without one, the administrator token.

    def _own(self, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
        return self._call(method, "/api/v1" + path, self._session, body)

    def _admin(self, method: str, path: str, body: dict[str, Any] | None = None, **options: Any) -> Any:
        return self._call(method, "/api/v1" + path, self._session or self._admin_token, body, **options)

    def _slow(self) -> float:
        """The time allowed to the calls that move a whole package or derive a key."""
        return max(self.timeout, 120.0)

    def login(self, name: str, password: str, code: str | None = None) -> dict[str, Any]:
        """Sign in; the session token it answers is kept in memory and used by the later calls of this client.

        With the second factor on, the server refuses with the code ``code_required`` until ``code`` is given.
        """
        body = {"name": name, "password": password}
        if code is not None:
            body["code"] = code
        session = self._call("POST", "/api/v1/login", None, body)
        self._session = session["token"]
        return session

    def logout(self) -> None:
        self._own("POST", "/logout", {})
        self._session = None

    def me(self) -> dict[str, Any]:
        """``name``, ``role`` and ``totp`` (whether the second factor is on) of the signed in account."""
        return self._own("GET", "/me")

    def change_password(self, current: str, password: str) -> None:
        self._own("POST", "/me/password", {"current": current, "password": password})

    def setup_two_factor(self, password: str) -> dict[str, str]:
        """A new secret (``secret``, ``uri``) for an authenticator application; it counts after ``confirm_two_factor``."""
        return self._own("POST", "/me/2fa", {"password": password})

    def confirm_two_factor(self, code: str) -> dict[str, Any]:
        """Switch the codes on. Keep what the server answers: what it shows here (``recovery_codes``) is not shown again."""
        return self._own("POST", "/me/2fa/confirm", {"code": code})

    def disable_two_factor(self, password: str) -> None:
        self._own("POST", "/me/2fa/disable", {"password": password})

    def renew_recovery_codes(self, password: str) -> dict[str, Any]:
        """New ``recovery_codes`` of the second factor; the old ones stop working and these are not shown again."""
        return self._own("POST", "/me/2fa/recovery", {"password": password})

    def users(self) -> list[dict[str, Any]]:
        return self._admin("GET", "/users")["users"]

    def create_user(self, name: str, password: str, role: str) -> None:
        """``role`` is admin, technician, operator or observer; the first account has to be an admin."""
        self._admin("POST", "/users", {"name": name, "password": password, "role": role})

    def change_user(self, name: str, *, role: str | None = None, password: str | None = None,
                    reset_2fa: bool | None = None) -> None:
        changes = {"role": role, "password": password, "reset_2fa": reset_2fa}
        body = {key: value for key, value in changes.items() if value is not None}
        self._admin("PATCH", f"/users/{quote(name, safe='')}", body)

    def delete_user(self, name: str) -> None:
        self._admin("DELETE", f"/users/{quote(name, safe='')}")

    def audit(self, limit: int = 100) -> dict[str, Any]:
        """Who did what, newest first (``entries``), and whether it survives a restart (``persistent``)."""
        return self._admin("GET", "/audit?" + urlencode({"limit": limit}))

    def backup(self, passphrase: str) -> dict[str, Any]:
        """The encrypted backup of the accounts and the nodes, to keep as it is."""
        return self._admin("POST", "/backup", {"passphrase": passphrase}, timeout=self._slow())

    def restore(self, backup: dict[str, Any], passphrase: str, confirm: bool = False) -> dict[str, Any]:
        """Put a backup in place; the server refuses without ``confirm`` and signs everybody out, this client included."""
        body: dict[str, Any] = {"passphrase": passphrase, "backup": backup}
        if confirm:
            body["confirm"] = "restore"
        answer = self._admin("POST", "/restore", body, timeout=self._slow())
        self._session = None
        return answer

    # The server itself. Looking takes an administrator or a technician; restarting only an administrator.

    def server_info(self) -> dict[str, Any]:
        """``system`` (version, uptime, machine figures) and ``health``."""
        return self._admin("GET", "/system")

    def server_logs(self, limit: int = 200) -> dict[str, Any]:
        """The last ``lines`` of the server, oldest first."""
        return self._admin("GET", "/system/logs?" + urlencode({"limit": limit}))

    def diagnostics(self) -> dict[str, Any]:
        """A file without secrets, account names or network addresses to hand to whoever helps."""
        return self._admin("GET", "/system/diagnostics")

    def restart_server(self, confirm: bool = False) -> dict[str, Any]:
        """End the server so that the service manager starts it again. Refused without ``confirm`` or if it is not allowed."""
        return self._admin("POST", "/system/restart", {"confirm": "restart"} if confirm else {})

    # Alarms of the nodes and orders to them.

    def alarms(self, lang: str | None = None) -> dict[str, list[dict[str, Any]]]:
        """``active`` alarms, the worst first, and their ``history``, newest first. Read like the node list. With ``lang``
        (``en``, ``es``, ``de``, ``fr``, ``it``, ``ja``, ``zh`` or ``pt``) they carry the titles the server knows and the
        messages it can say in that language."""
        return self._request("/api/v1/alarms" + ("" if lang is None else "?" + urlencode({"lang": lang})))

    def alarm_settings(self) -> dict[str, Any]:
        """The language of the alarm messages for clients that ask for none (``message_language``)."""
        return self._request("/api/v1/alarm-settings")

    def save_alarm_settings(self, message_language: str | None) -> dict[str, Any]:
        """Administrator or technician; None goes back to the messages as the nodes write them."""
        return self._admin("PUT", "/alarm-settings", {"message_language": message_language})

    # Readings of the audio that arrives over the network.

    def network(self) -> dict[str, Any]:
        """The last readings of each node (``nodes``) and whether one path down raises an alarm (``path_alarm``)."""
        return self._request("/api/v1/network")

    def save_network_settings(self, path_alarm: bool) -> dict[str, Any]:
        """Switch the alarm of one path down on or off; administrator or technician."""
        return self._admin("PUT", "/network", {"path_alarm": path_alarm})

    # Reports by e-mail and Telegram, both off from the factory.

    def notice_channels(self) -> dict[str, Any]:
        """The two channels, without the password and the token; administrator."""
        return self._admin("GET", "/notices")

    def save_notice_channels(self, *, email: dict[str, Any] | None = None, telegram: dict[str, Any] | None = None) -> dict[str, Any]:
        """Change one channel or both; administrator. ``password`` and ``token`` are only written, and ``""`` removes them."""
        body = {name: value for name, value in (("email", email), ("telegram", telegram)) if value is not None}
        return self._admin("PUT", "/notices", body)

    def test_notice(self, channel: str) -> str:
        """Send a test by ``email`` or ``telegram`` and say how it ended; administrator. At most 30 notices in an hour."""
        return self._admin("POST", "/notices/test", {"channel": channel}, timeout=max(self.timeout, 30.0))["result"]

    def send_report(self, subject: str, text: str, files: list[tuple[str, bytes]] | None = None) -> dict[str, str]:
        """Send a report by the channels that are on; it takes the ingest token, as ``send`` does. ``files`` are pairs of a
        name ending in .pdf, .csv or .json and its content."""
        if self.ingest_token is None:
            raise ValueError("an ingest token is needed to send reports")
        body: dict[str, Any] = {"subject": subject, "text": text}
        if files:
            body["files"] = [{"name": name, "data": base64.b64encode(data).decode("ascii")} for name, data in files]
        return self._call("POST", "/api/v1/notices/report", self.ingest_token, body, timeout=max(self.timeout, 30.0))

    def acknowledge_alarm(self, node_id: str, code: str) -> dict[str, Any]:
        """Say that an active alarm has been seen; administrator, technician or operator."""
        return self._admin("POST", "/alarms/acknowledge", {"node_id": node_id, "code": code})

    def send_command(self, node_id: str, name: str, *, arguments: dict[str, Any] | None = None, confirm: bool = False,
                     timeout_ms: int | None = None) -> dict[str, Any]:
        """Send ``identify``, ``restart``, ``transmitter.start`` or ``transmitter.stop`` to a node.

        The server refuses ``restart`` to an operator account (``403 forbidden``). ``confirm`` is never added by the client: without it the server refuses the order that switches RF on
        (``transmitter.start``). ``timeout_ms`` is the time the node has to finish, from 1000 to 600000 (the server takes
        30000 without it). Follow the order with ``commands``.
        """
        body: dict[str, Any] = {"name": name}
        if arguments is not None:
            body["arguments"] = arguments
        if confirm is True:
            body["confirm"] = True
        if timeout_ms is not None:
            body["timeout_ms"] = timeout_ms
        return self._admin("POST", f"/nodes/{quote(node_id, safe='')}/commands", body)

    def send_rds(self, node_id: str, settings: str, *, confirm: bool = False, timeout_ms: int | None = None) -> dict[str, Any]:
        """Send the RDS settings of a station to an RDS node; administrator, technician or operator.

        ``settings`` is the text of the RDS editor (``nexuswave-rds=1`` and ``key=value`` lines). The node checks it:
        follow the order with ``commands``. Settings that start an emergency alarm or test need ``confirm=True``.
        """
        body: dict[str, Any] = {"settings": settings}
        if confirm:
            body["confirm"] = True
        if timeout_ms is not None:
            body["timeout_ms"] = timeout_ms
        return self._admin("POST", f"/nodes/{quote(node_id, safe='')}/rds", body)

    # Traffic messages and emergency warnings of RDS, off from the factory; no receiver has been tried.

    def rds_alerts(self) -> dict[str, Any]:
        """The server switches of both (``tmc``, ``ews``) and the warnings that are on (``active``)."""
        return self._request("/api/v1/rds-alerts")

    def save_rds_alerts(
        self, *, tmc: bool | None = None, ews: bool | None = None, operator_start: bool | None = None
    ) -> dict[str, Any]:
        """Switch the sending of traffic messages or of warnings on or off; administrator."""
        values = (("tmc", tmc), ("ews", ews), ("operator_start", operator_start))
        body = {name: value for name, value in values if value is not None}
        return self._admin("PUT", "/rds-alerts", body)

    def end_rds_warning(self, node_id: str) -> dict[str, Any]:
        """End the alarm or test that is on at a node; administrator, technician or operator."""
        return self._admin("POST", f"/nodes/{quote(node_id, safe='')}/rds-warning/end")

    # Pairing a phone by QR and discovery on the local network, off from the factory.

    def pairing_settings(self) -> dict[str, Any]:
        """The switches and the certificate fingerprint; administrator or technician."""
        return self._admin("GET", "/pairing-settings")

    def save_pairing_settings(self, *, pairing: bool | None = None, discovery: bool | None = None) -> dict[str, Any]:
        """Switch pairing or discovery on or off; administrator."""
        body = {name: value for name, value in (("pairing", pairing), ("discovery", discovery)) if value is not None}
        return self._admin("PUT", "/pairing-settings", body)

    def pairing_code(self, origin: str | None = None) -> dict[str, Any]:
        """A code of one use and five minutes for a QR; administrator."""
        return self._admin("POST", "/pairing/code", {} if origin is None else {"origin": origin})

    def pairing_facts(self, code: str) -> dict[str, Any]:
        """What a code opens, once; no session is sent."""
        return self._call("GET", f"/api/v1/pairing/{quote(code, safe='')}", None)

    def commands(self) -> list[dict[str, Any]]:
        """The orders sent, newest first, with how each one ended."""
        return self._admin("GET", "/commands")["commands"]

    # Main and backup chains. An order only changes which leg is selected: nothing goes to a transmitter.

    def redundancy(self) -> dict[str, Any]:
        """The state of each of the ``chains``, and whether it is ``simulated``. Read like the node list."""
        return self._request("/api/v1/redundancy")

    def redundancy_events(self, chain_id: str, after: int = 0) -> list[dict[str, Any]]:
        """The switching events of a chain with a ``sequence`` above ``after``, oldest first."""
        query = "?" + urlencode({"after": after}) if after > 0 else ""
        return self._request(f"/api/v1/redundancy/{quote(chain_id, safe='')}/events{query}")["events"]

    def select_redundancy_leg(self, chain_id: str, leg: str) -> dict[str, Any]:
        """Select ``main`` or ``backup`` by hand and stop automatic switching; administrator, technician or operator."""
        return self._admin("POST", f"/redundancy/{quote(chain_id, safe='')}/override", {"leg": leg})

    def release_redundancy(self, chain_id: str) -> dict[str, Any]:
        """End the manual override; the selected leg stays and the waiting times start again."""
        return self._admin("POST", f"/redundancy/{quote(chain_id, safe='')}/release")

    def unlock_redundancy(self, chain_id: str) -> dict[str, Any]:
        """Clear the flapping and split brain locks; a conflict that is still there locks the chain again."""
        return self._admin("POST", f"/redundancy/{quote(chain_id, safe='')}/unlock")

    # Audio automation. It only selects a source and a profile: no order goes to a node and RF is never switched on.

    def automation(self) -> dict[str, Any]:
        """What is selected now and why. With automation off only ``available`` (false) and ``simulated`` say anything.

        Read like the node list.
        """
        return self._request("/api/v1/automation")

    def automation_schedule(self) -> dict[str, Any]:
        """Sources, profiles, default, calendar ``entries`` and silence fallback, with their ``revision``."""
        return self._request("/api/v1/automation/schedule")

    def save_automation_schedule(self, schedule: dict[str, Any]) -> dict[str, Any]:
        """Replace the whole schedule and return it with its new ``revision``; administrator or technician.

        ``schedule`` carries the ``revision`` that was read: the server refuses with ``conflict`` if it changed since.
        """
        return self._admin("PUT", "/automation/schedule", schedule)

    def automation_history(self, after: int = 0) -> list[dict[str, Any]]:
        """The events with a ``sequence`` above ``after``, oldest first."""
        query = "?" + urlencode({"after": after}) if after > 0 else ""
        return self._request("/api/v1/automation/history" + query)["events"]

    def override_automation(self, source: str, profile: str, minutes: int | None = None) -> dict[str, Any]:
        """Select by hand until released, or for ``minutes``; administrator, technician or operator."""
        body: dict[str, Any] = {"source": source, "profile": profile}
        if minutes is not None:
            body["minutes"] = minutes
        return self._admin("POST", "/automation/override", body)

    def release_automation(self) -> dict[str, Any]:
        """End the manual override; the schedule and the silence fallback select again."""
        return self._admin("POST", "/automation/release")

    # Updates of the server and Studio. Installing is a second step, after a plan has been looked at.

    def update_status(self) -> dict[str, Any]:
        return self._admin("GET", "/update")

    def check_update(self, component: str) -> dict[str, Any]:
        """Download and verify the newest GitHub release of ``server`` or ``studio``; installs nothing."""
        return self._admin("POST", "/update/check", {"component": component}, timeout=self._slow())

    def upload_update(self, component: str, package: bytes, signature: str) -> dict[str, Any]:
        """Upload a package with the text of its ``.sig.json`` file; installs nothing."""
        headers = {"x-nexuswave-signature": base64.b64encode(signature.encode("utf-8")).decode("ascii")}
        return self._admin("POST", "/update/package?" + urlencode({"component": component}), raw=package,
                           extra=headers, timeout=self._slow())

    def apply_update(self, plan_id: str, confirm: str) -> dict[str, Any]:
        """Install a plan; ``confirm`` is the name of its component."""
        return self._admin("POST", "/update/apply", {"plan": plan_id, "confirm": confirm}, timeout=self._slow())

    def rollback_update(self, component: str, confirm: str) -> dict[str, Any]:
        """Back to the version that ran before; ``confirm`` is the name of the component again."""
        return self._admin("POST", "/update/rollback", {"component": component, "confirm": confirm},
                           timeout=self._slow())
