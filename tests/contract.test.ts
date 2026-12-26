// NEXUSWAVE-SDK - every route of the current NEXUSWAVE-SERVER has a call in the TypeScript client, and every call reaches one.
// NEXUSWAVE_SERVER_DIR names a checkout of the server; without it the test is skipped. The server has its own test that its
// registered routes are exactly those of the contract read here.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CHANNELS, COMMAND_NAMES, NexuswaveClient, type AutomationSchedule, type PowerSchedule, type RdsProgramme, type RdsSource } from "../src/index";

const SERVER_DIR = process.env.NEXUSWAVE_SERVER_DIR ?? "";
const SKIP = SERVER_DIR === "" ? "NEXUSWAVE_SERVER_DIR is not set; the contract test is skipped" : false;

interface Contract {
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, { properties?: Record<string, { enum?: string[] }> }> };
}

const contract = (): Contract =>
  JSON.parse(readFileSync(join(SERVER_DIR, "docs", "contract", "nexuswave-server.openapi.json"), "utf8")) as Contract;

test("the client and the server have the same routes", { skip: SKIP }, async () => {
  const sent: [string, string][] = [];
  const record = (async (input: URL, init?: RequestInit) => {
    sent.push([init?.method ?? "GET", new URL(input).pathname]);
    return new Response(JSON.stringify({ token: "x", nodes: [], users: [], simulated: false }));
  }) as typeof fetch;
  const sdk = new NexuswaveClient("http://127.0.0.1:9", "ingest", record, 5000, null, "admin");
  const calls: (() => unknown)[] = [
    () => sdk.health(), () => sdk.info(), () => sdk.nodes(), () => sdk.chain(), () => sdk.history(), () => sdk.nodeHistory("n"), () => sdk.send({}), () => sdk.login("n", "p"),
    () => sdk.me(), () => sdk.changePassword("a", "b"), () => sdk.setupTwoFactor("p"), () => sdk.confirmTwoFactor("0"),
    () => sdk.disableTwoFactor("p"), () => sdk.renewRecoveryCodes("p"), () => sdk.users(), () => sdk.createUser("n", "p", "admin"),
    () => sdk.changeUser("n", { role: "admin" }), () => sdk.deleteUser("n"), () => sdk.auditLog(), () => sdk.backup("p"),
    () => sdk.restore({}, "p"), () => sdk.serverInfo(), () => sdk.serverLogs(), () => sdk.diagnostics(), () => sdk.restartServer(),
    () => sdk.alarms(), () => sdk.acknowledgeAlarm("n", "c"), () => sdk.sendCommand("n", "identify"), () => sdk.sendRds("n", "s"),
    () => sdk.rdsAlerts(), () => sdk.saveRdsAlerts({ ews: true }), () => sdk.endRdsWarning("n"),
    () => sdk.pairingSettings(), () => sdk.savePairingSettings({ pairing: true }), () => sdk.pairingCode(), () => sdk.pairingFacts("c"),
    () => sdk.commands(), () => sdk.redundancy(), () => sdk.redundancyEvents("c"), () => sdk.selectRedundancyLeg("c", "main"),
    () => sdk.releaseRedundancy("c"), () => sdk.unlockRedundancy("c"), () => sdk.automation(), () => sdk.automationSchedule(),
    () => sdk.saveAutomationSchedule({} as AutomationSchedule), () => sdk.automationHistory(), () => sdk.overrideAutomation("s", "p"),
    () => sdk.releaseAutomation(), () => sdk.historySettings(), () => sdk.saveHistorySettings(1), () => sdk.emission(),
    () => sdk.emissionSettings(), () => sdk.saveEmissionSettings(true), () => sdk.setPower("n", 1),
    () => sdk.powerSchedule("n"), () => sdk.savePowerSchedule("n", {} as PowerSchedule), () => sdk.rdsLive("n"),
    () => sdk.saveRdsLive("n", {} as RdsProgramme), () => sdk.previewRdsLive({} as RdsProgramme, 0),
    () => sdk.testRdsSource({} as RdsSource), () => sdk.pushRdsSourceValue("n", "s", { text: "t" }), () => sdk.updateStatus(), () => sdk.checkUpdate("server"),
    () => sdk.uploadUpdate("server", new Uint8Array(1), "s"), () => sdk.applyUpdate("p", "server"),
    () => sdk.rollbackUpdate("server", "server"), () => sdk.alarmSettings(), () => sdk.saveAlarmSettings(null),
    () => sdk.network(), () => sdk.saveNetworkSettings(true), () => sdk.noticeChannels(), () => sdk.saveNoticeChannels({}),
    () => sdk.testNotice("email"), () => sdk.sendReport({ subject: "s", text: "t" }), () => sdk.logout(),
  ];
  for (const call of calls) {
    try {
      await call();
    } catch {
      // the stand-in answer has not the shape of this route; what was sent is what counts
    }
  }
  // The event socket is not an HTTP route of the contract: docs/ROUTES.md of the server lists it apart.
  const sockets: string[] = [];
  sdk.events(() => {}, (url) => {
    sockets.push(new URL(url).pathname);
    return { addEventListener: () => {} } as unknown as WebSocket;
  });
  const documented = [...readFileSync(join(SERVER_DIR, "docs", "ROUTES.md"), "utf8").matchAll(/^\| WebSocket \| `([^`]+)`/gm)].map((row) => row[1]);
  assert.deepEqual(sockets, documented, "the event sockets of the server and of the client differ");

  const routes = Object.entries(contract().paths).flatMap(([path, methods]) =>
    Object.keys(methods).map((method) => ({ name: `${method.toUpperCase()} ${path}`, method: method.toUpperCase(), url: new RegExp(`^${path.replace(/\{\w+\}/g, "[^/]+")}$`) })),
  );
  const reaches = ([method, path]: [string, string], route: (typeof routes)[number]) => method === route.method && route.url.test(path);
  assert.deepEqual(sent.filter((used) => !routes.some((route) => reaches(used, route))), [], "a client call reaches a route that is not in the contract");
  assert.deepEqual(routes.filter((route) => !sent.some((used) => reaches(used, route))).map((route) => route.name), [], "a route of the contract has no client call");
});

test("the channels and the orders are those of the server", { skip: SKIP }, () => {
  const { schemas } = contract().components;
  // The contract names the envelope in a file of NEXUSWAVE-API: the list the server accepts is read from its source.
  const source = readFileSync(join(SERVER_DIR, "src", "contracts.ts"), "utf8");
  const block = /export const CHANNELS = \[([^\]]*)\]/.exec(source)?.[1] ?? "";
  assert.deepEqual([...CHANNELS], [...block.matchAll(/"([^"]+)"/g)].map((found) => found[1]));
  assert.deepEqual([...COMMAND_NAMES], schemas.CommandState.properties?.name.enum);
});
