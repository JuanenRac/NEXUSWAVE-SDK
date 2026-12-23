// NEXUSWAVE-SDK - the TypeScript client against a real NEXUSWAVE-SERVER. NEXUSWAVE_SERVER_DIR names a built server; without it
// the test is skipped with a message that says so. Every password and token is made for the run.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { NexuswaveClient, NexuswaveError } from "../src/index";

const SERVER_DIR = process.env.NEXUSWAVE_SERVER_DIR ? resolve(process.env.NEXUSWAVE_SERVER_DIR) : "";
const SKIP = SERVER_DIR === "" ? "NEXUSWAVE_SERVER_DIR is not set; the test against a real server is skipped" : false;

function oneTimeCode(secret: string, offset = 0): string {
  let bits = "";
  for (const letter of secret) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + offset));
  const mac = createHmac("sha1", key).update(counter).digest();
  const start = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(start) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

const freePort = () => new Promise<number>((done) => {
  const probe = createServer();
  probe.listen(0, "127.0.0.1", () => {
    const { port } = probe.address() as AddressInfo;
    probe.close(() => done(port));
  });
});

const refused = (code: string) => (error: unknown) => error instanceof NexuswaveError && error.code === code;

test("accounts, the second factor, the audit log, backup and updates against the server", { skip: SKIP, timeout: 60_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "nexuswave-sdk-"));
  const adminToken = randomBytes(32).toString("base64url");
  const port = await freePort();
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("NEXUSWAVE_") && name !== "STATE_DIRECTORY"));
  const server = spawn(process.execPath, ["dist/server.mjs"], {
    cwd: SERVER_DIR,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...env, NEXUSWAVE_PORT: String(port), NEXUSWAVE_DATA_DIR: folder, NEXUSWAVE_ADMIN_TOKEN: adminToken },
  });
  t.after(async () => {
    const gone = new Promise((done) => server.once("exit", done));
    if (server.kill()) await gone;
    rmSync(folder, { recursive: true, force: true });
  });
  const url = `http://127.0.0.1:${port}`;
  const admin = new NexuswaveClient(url, null, fetch, 5000, null, adminToken);
  for (let tries = 0; ; tries += 1) {
    try {
      await admin.info();
      break;
    } catch (error) {
      if (tries > 200) throw error;
      await wait(100);
    }
  }

  const password = randomBytes(16).toString("base64url");
  await admin.createUser("root", password, "admin");
  await admin.createUser("ana", password, "operator");
  const ana = new NexuswaveClient(url);
  assert.equal((await ana.login("ana", password)).role, "operator");
  await assert.rejects(ana.users(), refused("forbidden"));

  const { secret } = await ana.setupTwoFactor(password);
  await ana.confirmTwoFactor(oneTimeCode(secret));
  await ana.logout();
  await assert.rejects(ana.login("ana", password), refused("code_required"));
  await ana.login("ana", password, oneTimeCode(secret, 1));
  assert.equal((await ana.me()).totp, true);
  await ana.disableTwoFactor(password);
  await ana.changePassword(password, `${password}-new`);
  await admin.changeUser("ana", { role: "technician", resetTwoFactor: true });
  assert.ok((await admin.auditLog()).entries.length > 0);

  const backup = await admin.backup("a passphrase made for this run");
  await assert.rejects(admin.restore(backup, "a passphrase made for this run"), refused("not_confirmed"));
  await admin.deleteUser("ana");
  await admin.restore(backup, "a passphrase made for this run", true);
  assert.deepEqual((await admin.users()).map((user) => user.name), ["ana", "root"]);

  // Alarms and orders: there is no broker here, and RF is not switched on without saying so.
  assert.deepEqual(await admin.alarms(), { active: [], history: [] });
  await assert.rejects(admin.acknowledgeAlarm("mpx-1", "none_such"), refused("not_found"));
  await assert.rejects(admin.sendCommand("mpx-1", "transmitter.start"), refused("not_confirmed"));
  await assert.rejects(admin.sendCommand("mpx-1", "identify"), refused("no_broker"));
  assert.deepEqual(await admin.commands(), []);
  await assert.rejects(ana.renewRecoveryCodes(password), refused("unauthorized"));

  // The server panel; restarting is off unless the server is set for it.
  assert.ok("health" in (await admin.serverInfo()));
  assert.ok((await admin.serverLogs(1)).lines.length <= 1);
  assert.ok("settings" in (await admin.diagnostics()));
  await assert.rejects(admin.restartServer(true), refused("restart_off"));

  // Updating is off unless it is switched on.
  assert.deepEqual(await admin.updateStatus(), { enabled: false });
  await assert.rejects(admin.checkUpdate("server"), refused("update_off"));
  await assert.rejects(admin.uploadUpdate("server", new Uint8Array(8), "{}"), refused("update_off"));
  await assert.rejects(admin.applyUpdate("none", "server"), refused("update_off"));
  await assert.rejects(admin.rollbackUpdate("server", "server"), refused("update_off"));
});
