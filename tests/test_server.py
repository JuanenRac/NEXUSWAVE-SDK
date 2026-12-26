"""The Python client against a real NEXUSWAVE-SERVER and the contract it serves.

NEXUSWAVE_SERVER_DIR names a built server (`npm ci && npm run build`); without it these tests are skipped with a message
that says so. CI sets it to the current main of the server. Every password and token is made for the run.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

from nexuswave_sdk import NexuswaveClient, NexuswaveError, make_envelope

SERVER_DIR = os.environ.get("NEXUSWAVE_SERVER_DIR", "")
SKIP = "NEXUSWAVE_SERVER_DIR is not set; the tests against a real server are skipped"


def one_time_code(secret: str, offset: int = 0) -> str:
    """RFC 6238 with SHA-1, 6 digits, 30 s."""
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    mac = hmac.new(key, struct.pack(">Q", int(time.time() // 30) + offset), hashlib.sha1).digest()
    start = mac[-1] & 15
    return f"{(struct.unpack('>I', mac[start:start + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


@unittest.skipUnless(SERVER_DIR, SKIP)
class ServerTest(unittest.TestCase):
    def setUp(self) -> None:
        server = Path(SERVER_DIR).resolve()
        if not (server / "dist" / "server.mjs").is_file():
            raise AssertionError("NEXUSWAVE_SERVER_DIR holds no built server (dist/server.mjs)")
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        self.admin_token = secrets.token_urlsafe(32)
        env = {key: value for key, value in os.environ.items() if not key.startswith("NEXUSWAVE_") and key != "STATE_DIRECTORY"}
        self.ingest_token = secrets.token_urlsafe(32)
        env.update(NEXUSWAVE_PORT=str(port), NEXUSWAVE_DATA_DIR=folder.name, NEXUSWAVE_ADMIN_TOKEN=self.admin_token,
                   NEXUSWAVE_INGEST_TOKEN=self.ingest_token, NEXUSWAVE_UPDATE_SIMULATE="1",
                   NEXUSWAVE_SIMULATE_CHAIN="1", NEXUSWAVE_SIMULATE_AUTOMATION="1")
        node = shutil.which("node")
        process = subprocess.Popen([node, "dist/server.mjs"], cwd=server, env=env, stdout=subprocess.DEVNULL)
        self.addCleanup(process.wait, 10)
        self.addCleanup(process.terminate)
        self.url = f"http://127.0.0.1:{port}"
        deadline = time.monotonic() + 20
        while True:
            try:
                with urllib.request.urlopen(f"{self.url}/healthz", timeout=2):
                    return
            except (urllib.error.URLError, OSError):
                if time.monotonic() > deadline or process.poll() is not None:
                    raise AssertionError("the server did not start") from None
                time.sleep(0.1)

    def admin(self) -> NexuswaveClient:
        return NexuswaveClient(self.url, admin_token=self.admin_token)

    def refused(self, code: str, call) -> None:
        with self.assertRaises(NexuswaveError) as raised:
            call()
        self.assertEqual(raised.exception.code, code, str(raised.exception))

    def test_accounts_roles_the_second_factor_and_the_audit_log(self) -> None:
        password = secrets.token_urlsafe(16)
        admin = self.admin()
        self.refused("last_admin", lambda: admin.create_user("ana", password, "observer"))
        admin.create_user("root", password, "admin")
        admin.create_user("ana", password, "observer")
        self.assertEqual([user["name"] for user in admin.users()], ["ana", "root"])

        ana = NexuswaveClient(self.url)
        self.refused("unauthorized", lambda: ana.login("ana", password + "x"))
        self.assertEqual(ana.login("ana", password)["role"], "observer")
        me = ana.me()
        self.assertEqual({key: me[key] for key in ("name", "role", "totp")}, {"name": "ana", "role": "observer", "totp": False})
        for call in (ana.users, ana.audit, ana.update_status, lambda: ana.backup(password)):
            self.refused("forbidden", call)
        changed = password + "-new"
        ana.change_password(password, changed)

        secret = ana.setup_two_factor(changed)["secret"]
        ana.confirm_two_factor(one_time_code(secret))
        ana.logout()
        self.refused("unauthorized", ana.me)
        self.refused("code_required", lambda: ana.login("ana", changed))
        # A code is not accepted twice: the next one is inside the tolerance of the server.
        ana.login("ana", changed, one_time_code(secret, 1))
        self.assertTrue(ana.me()["totp"])
        ana.disable_two_factor(changed)
        self.assertFalse(ana.me()["totp"])

        admin.change_user("ana", role="technician", reset_2fa=True)
        self.refused("unauthorized", ana.me)
        ana.login("ana", changed)
        self.assertTrue(ana.update_status()["enabled"])
        actions = [entry["action"] for entry in ana.audit(1000)["entries"]]
        for action in ("login", "password change", "2fa on", "2fa off"):
            self.assertIn(action, actions)
        admin.delete_user("ana")
        self.assertEqual([user["name"] for user in admin.users()], ["root"])

    def test_backup_and_restore(self) -> None:
        password = secrets.token_urlsafe(16)
        admin = self.admin()
        admin.create_user("root", password, "admin")
        root = NexuswaveClient(self.url)
        root.login("root", password)
        root.create_user("ana", password, "operator")
        passphrase = secrets.token_urlsafe(24)
        backup = root.backup(passphrase)
        self.assertNotIn("ana", json.dumps(backup))
        root.delete_user("ana")
        self.refused("not_confirmed", lambda: root.restore(backup, passphrase))
        self.assertEqual(root.restore(backup, passphrase, confirm=True)["users"], 2)
        # A restore ends every session.
        self.refused("unauthorized", root.me)
        NexuswaveClient(self.url).login("ana", password)

    def test_the_server_panel(self) -> None:
        admin = self.admin()
        self.assertIn("health", admin.server_info())
        self.assertLessEqual(len(admin.server_logs(1)["lines"]), 1)
        self.assertIn("settings", admin.diagnostics())
        # Restarting is off unless the server is set for it.
        self.refused("restart_off", lambda: admin.restart_server(confirm=True))
        password = secrets.token_urlsafe(16)
        admin.create_user("root", password, "admin")
        admin.create_user("ana", password, "observer")
        ana = NexuswaveClient(self.url)
        ana.login("ana", password)
        self.refused("forbidden", ana.server_logs)

    def test_alarms_orders_and_recovery_codes(self) -> None:
        sdk = NexuswaveClient(self.url, self.ingest_token, admin_token=self.admin_token)
        payload = {"code": "over_temperature", "severity": "warning", "active": True}
        sdk.send(make_envelope("node.alarm.event", "mpx-1", payload))
        self.assertEqual([alarm["code"] for alarm in sdk.alarms()["active"]], ["over_temperature"])
        self.assertTrue(sdk.acknowledge_alarm("mpx-1", "over_temperature")["acknowledged"])
        self.refused("not_found", lambda: sdk.acknowledge_alarm("mpx-1", "none_such"))
        self.assertEqual(sdk.commands(), [])
        # RF is not switched on without saying so, and this server has no broker to send anything to.
        self.refused("not_confirmed", lambda: sdk.send_command("mpx-1", "transmitter.start"))
        self.refused("no_broker", lambda: sdk.send_command("mpx-1", "identify"))
        password = secrets.token_urlsafe(16)
        sdk.create_user("root", password, "admin")
        root = NexuswaveClient(self.url)
        root.login("root", password)
        self.refused("not_on", lambda: root.renew_recovery_codes(password))
        first = root.confirm_two_factor(one_time_code(root.setup_two_factor(password)["secret"]))["recovery_codes"]
        self.assertNotEqual(root.renew_recovery_codes(password)["recovery_codes"], first)

    def test_the_main_and_backup_chain(self) -> None:
        admin = self.admin()
        try:
            found = admin.redundancy()
        except NexuswaveError as error:
            if error.status != 404:
                raise
            self.skipTest("this server has no main and backup chain routes")
        if not found["chains"]:
            self.refused("not_found", lambda: admin.release_redundancy("program-sim"))
            return
        chain = found["chains"][0]["chain_id"]
        self.assertEqual(admin.select_redundancy_leg(chain, "backup")["mode"], "manual")
        self.assertEqual(admin.release_redundancy(chain)["mode"], "automatic")
        self.assertEqual(admin.unlock_redundancy(chain)["active"], "backup")
        kinds = [event["kind"] for event in admin.redundancy_events(chain)]
        self.assertIn("override_released", kinds)

    def test_the_audio_automation(self) -> None:
        admin = self.admin()
        try:
            schedule = admin.automation_schedule()
        except NexuswaveError as error:
            if error.status != 404:
                raise
            self.skipTest("this server has no audio automation routes")
        self.assertTrue(admin.automation()["available"])
        saved = admin.save_automation_schedule(schedule)
        self.assertEqual(saved["revision"], schedule["revision"] + 1)
        self.refused("conflict", lambda: admin.save_automation_schedule(schedule))
        source = saved["silence"]["fallback_source"]
        held = admin.override_automation(source, saved["default"]["profile"], minutes=5)
        self.assertEqual((held["mode"], held["source"]), ("manual", source))
        self.refused("rejected", lambda: admin.override_automation("none-such", saved["default"]["profile"]))
        self.assertEqual(admin.release_automation()["mode"], "automatic")
        kinds = [event["kind"] for event in admin.automation_history()]
        for kind in ("schedule_saved", "override_set", "override_released"):
            self.assertIn(kind, kinds)

    def test_history_settings_emission_and_the_power_timetable(self) -> None:
        admin = self.admin()
        settings = admin.history_settings()
        hours = min(2, settings["max_hours"])
        self.assertEqual(admin.save_history_settings(hours)["retention_hours"], hours)
        self.refused("rejected", lambda: admin.save_history_settings(100_000))
        self.assertTrue(admin.emission(limit=5)["available"])

        before = admin.power_schedule("tx-1")
        self.assertEqual((before["simulated"], before["programme"]["enabled"]), (True, False))
        schedule = {"enabled": True, "max_w": 100, "default_w": 40, "ramp_s": 0, "slots": [], "override": None}
        saved = admin.save_power_schedule("tx-1", schedule)
        self.assertEqual((saved["level_w"], saved["reason"]), (40, "default"))
        self.refused("rejected", lambda: admin.save_power_schedule("tx-1", {**schedule, "default_w": 500}))

    def test_the_live_texts_of_the_rds(self) -> None:
        admin = self.admin()
        programme = admin.rds_live("rds-1")["programme"]
        self.assertFalse(programme["enabled"])
        source = {"id": "hook", "enabled": True, "type": "webhook", "priority": 1, "refresh_s": 30, "max_age_s": 600, "blocked": []}
        programme["sources"] = [source]
        self.assertEqual(admin.save_rds_live("rds-1", programme)["programme"]["sources"][0]["id"], "hook")
        admin.push_rds_source_value("rds-1", "hook", artist="An artist", title="A title")
        self.refused("not_found", lambda: admin.push_rds_source_value("rds-1", "none", text="t"))
        self.assertIn("settings", admin.preview_rds_live(programme, int(time.time() * 1000)))
        self.assertIn("ok", admin.test_rds_source(source))

    def test_updates_from_github_and_by_package_against_the_simulated_machine(self) -> None:
        admin = self.admin()
        self.assertTrue(admin.update_status()["enabled"])
        with self.assertRaises(NexuswaveError):
            admin.upload_update("server", b"not a package", "{}")
        plan = admin.check_update("studio")["plan"]
        self.assertEqual((plan["component"], plan["source"]), ("studio", "github"))
        self.refused("not_confirmed", lambda: admin.apply_update(plan["id"], "server"))
        admin.apply_update(plan["id"], "studio")

        def installed() -> str:
            return admin.update_status()["components"]["studio"]["installed"]

        def settle(version: str) -> None:
            deadline = time.monotonic() + 20
            while installed() != version and time.monotonic() < deadline:
                time.sleep(0.2)
            self.assertEqual(installed(), version)

        settle(plan["version"])
        self.refused("not_confirmed", lambda: admin.rollback_update("studio", ""))
        deadline = time.monotonic() + 20
        while True:
            try:
                admin.rollback_update("studio", "studio")
                break
            except NexuswaveError as error:
                if error.code != "busy" or time.monotonic() > deadline:
                    raise
                time.sleep(0.2)
        settle(plan["current"])


class _Answer(io.BytesIO):
    def __exit__(self, *exc: object) -> bool:
        return False


@unittest.skipUnless(SERVER_DIR, SKIP)
class ContractTest(unittest.TestCase):
    """Every route of the contract in the server has a client call, and every call reaches one of them."""

    def test_the_client_and_the_contract_have_the_same_routes(self) -> None:
        document = json.loads((Path(SERVER_DIR) / "docs" / "contract" / "nexuswave-server.openapi.json").read_text(encoding="utf-8"))
        routes = {(method.upper(), path) for path, item in document["paths"].items()
                  for method in item if method in {"get", "post", "put", "patch", "delete"}}
        sent: list[tuple[str, str]] = []

        def record(request: urllib.request.Request, timeout: float | None = None) -> _Answer:
            sent.append((request.get_method(), request.full_url.split("?")[0].split(":9", 1)[1]))
            return _Answer(json.dumps({"token": "x", "nodes": [], "users": [], "simulated": False}).encode())

        sdk = NexuswaveClient("http://127.0.0.1:9", "ingest", admin_token="admin")
        with mock.patch.object(urllib.request, "urlopen", record):
            for call in (
                sdk.health, sdk.info, sdk.nodes, sdk.chain, sdk.history, lambda: sdk.node_history("n"), lambda: sdk.send({}), lambda: sdk.login("n", "p"), sdk.me,
                lambda: sdk.change_password("a", "b"), lambda: sdk.setup_two_factor("p"), lambda: sdk.confirm_two_factor("0"),
                lambda: sdk.disable_two_factor("p"), sdk.users, lambda: sdk.create_user("n", "p", "admin"),
                sdk.server_info, sdk.server_logs, sdk.diagnostics, sdk.restart_server,
                lambda: sdk.change_user("n", role="admin"), lambda: sdk.delete_user("n"), sdk.audit, lambda: sdk.backup("p"),
                lambda: sdk.restore({}, "p"), sdk.update_status, lambda: sdk.check_update("server"),
                lambda: sdk.upload_update("server", b"", "s"), lambda: sdk.apply_update("p", "server"),
                lambda: sdk.rollback_update("server", "server"), lambda: sdk.renew_recovery_codes("p"), sdk.alarms,
                lambda: sdk.acknowledge_alarm("n", "c"), lambda: sdk.send_command("n", "identify"), sdk.commands, lambda: sdk.send_rds("n", "s"),
                sdk.rds_alerts, lambda: sdk.save_rds_alerts(ews=True), lambda: sdk.end_rds_warning("n"), sdk.pairing_settings,
                lambda: sdk.save_pairing_settings(pairing=True), sdk.pairing_code, lambda: sdk.pairing_facts("c"),
                sdk.redundancy, lambda: sdk.redundancy_events("c"), lambda: sdk.select_redundancy_leg("c", "main"),
                lambda: sdk.release_redundancy("c"), lambda: sdk.unlock_redundancy("c"), sdk.automation, sdk.automation_schedule,
                lambda: sdk.save_automation_schedule({}), sdk.automation_history, lambda: sdk.override_automation("s", "p"),
                sdk.release_automation, sdk.history_settings, lambda: sdk.save_history_settings(1), sdk.emission,
                sdk.emission_settings, lambda: sdk.save_emission_settings(True), lambda: sdk.set_power("n", 1),
                lambda: sdk.power_schedule("n"), lambda: sdk.save_power_schedule("n", {}), lambda: sdk.rds_live("n"),
                lambda: sdk.save_rds_live("n", {}), lambda: sdk.preview_rds_live({}, 0), lambda: sdk.test_rds_source({}),
                lambda: sdk.push_rds_source_value("n", "s", text="t"), sdk.alarm_settings, lambda: sdk.save_alarm_settings(None),
                sdk.network, lambda: sdk.save_network_settings(True), sdk.notice_channels, lambda: sdk.save_notice_channels(),
                lambda: sdk.test_notice("email"), lambda: sdk.send_report("s", "t"), sdk.logout,
            ):
                try:
                    call()
                except (KeyError, TypeError, ValueError):
                    pass  # the stand-in answer has not the shape of this route

        def matches(path: str, url: str) -> bool:
            return re.fullmatch(re.sub(r"\{\w+\}", "[^/]+", path), url) is not None

        reached = {(method, path) for method, path in routes for used, url in sent if used == method and matches(path, url)}
        unknown = [f"{used} {url}" for used, url in sent if not any(used == m and matches(p, url) for m, p in routes)]
        self.assertEqual(unknown, [], "a client call reaches a route that is not in the contract")
        # The event socket is not an HTTP route of the contract: docs/ROUTES.md of the server lists it apart.
        listed = re.findall(r"^\| WebSocket \| `([^`]+)`", (Path(SERVER_DIR) / "docs" / "ROUTES.md").read_text(encoding="utf-8"), re.M)
        self.assertEqual(listed, ["/api/v1/events"], "a WebSocket of the server has no client call")
        missing = sorted(f"{m} {p}" for m, p in routes - reached)
        self.assertEqual(missing, [], "a route of the contract has no client call")


if __name__ == "__main__":
    unittest.main()
