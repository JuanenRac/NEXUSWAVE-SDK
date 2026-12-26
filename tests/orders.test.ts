// NEXUSWAVE-SDK - alarms, orders, recovery codes and Retry-After of the TypeScript client, against a stand-in fetch.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveClient, NexuswaveError } from "../src/index";

interface Sent {
  method: string;
  path: string;
  authorization: string | undefined;
  body: unknown;
}

function standIn(answer: () => Response = () => Response.json({ commands: [], active: [], history: [] })) {
  const sent: Sent[] = [];
  const fetcher = (async (input: URL, init: RequestInit = {}) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    sent.push({
      method: init.method ?? "GET",
      path: input.pathname,
      authorization: headers.authorization,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    return answer();
  }) as typeof fetch;
  return { sent, client: new NexuswaveClient("http://127.0.0.1:9", null, fetcher, 5000, "read", "admin") };
}

test("an order is only confirmed when the caller says so", async () => {
  const { sent, client } = standIn();
  await client.sendCommand("tx-1", "transmitter.start");
  await client.sendCommand("tx-1", "transmitter.start", { confirm: false });
  await client.sendCommand("tx-1", "transmitter.start", { confirm: true, timeoutMs: 5000, arguments: { a: 1 } });
  assert.deepEqual(sent.map((call) => call.body), [
    { name: "transmitter.start" },
    { name: "transmitter.start" },
    { name: "transmitter.start", arguments: { a: 1 }, confirm: true, timeout_ms: 5000 },
  ]);
  assert.deepEqual([sent[0].method, sent[0].path, sent[0].authorization], ["POST", "/api/v1/nodes/tx-1/commands", "Bearer admin"]);
});

test("alarms are read like the nodes and the rest goes as an account", async () => {
  const { sent, client } = standIn();
  assert.deepEqual((await client.alarms()).active, []);
  await client.acknowledgeAlarm("tx-1", "hot");
  assert.deepEqual(await client.commands(), []);
  await client.renewRecoveryCodes("a password");
  assert.deepEqual(sent.map((call) => [call.method, call.path, call.authorization]), [
    ["GET", "/api/v1/alarms", "Bearer read"],
    ["POST", "/api/v1/alarms/acknowledge", "Bearer admin"],
    ["GET", "/api/v1/commands", "Bearer admin"],
    // The recovery codes belong to the signed in account: without a session nothing else is sent in its place.
    ["POST", "/api/v1/me/2fa/recovery", undefined],
  ]);
  assert.deepEqual(sent[1].body, { node_id: "tx-1", code: "hot" });
});

test("alarm languages, network readings and notices go to their routes", async () => {
  const calls: { method: string; path: string; authorization?: string; body: unknown }[] = [];
  const fetcher = (async (input: URL, init: RequestInit = {}) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({ method: init.method ?? "GET", path: input.pathname + input.search, authorization: headers.authorization, body: init.body === undefined ? undefined : JSON.parse(String(init.body)) });
    return Response.json({ active: [], history: [], result: "off" });
  }) as typeof fetch;
  const client = new NexuswaveClient("http://127.0.0.1:9", "ingest", fetcher, 5000, "read", "admin");
  await client.alarms({ lang: "es" });
  await client.alarmSettings();
  await client.saveAlarmSettings(null);
  await client.network();
  await client.saveNetworkSettings(false);
  await client.noticeChannels();
  await client.saveNoticeChannels({ telegram: { enabled: false } });
  assert.equal(await client.testNotice("email"), "off");
  await client.sendReport({ subject: "s", text: "t" });
  assert.deepEqual(calls.map((call) => [call.method, call.path, call.authorization, call.body]), [
    ["GET", "/api/v1/alarms?lang=es", "Bearer read", undefined],
    ["GET", "/api/v1/alarm-settings", "Bearer read", undefined],
    ["PUT", "/api/v1/alarm-settings", "Bearer admin", { message_language: null }],
    ["GET", "/api/v1/network", "Bearer read", undefined],
    ["PUT", "/api/v1/network", "Bearer admin", { path_alarm: false }],
    ["GET", "/api/v1/notices", "Bearer admin", undefined],
    ["PUT", "/api/v1/notices", "Bearer admin", { telegram: { enabled: false } }],
    ["POST", "/api/v1/notices/test", "Bearer admin", { channel: "email" }],
    ["POST", "/api/v1/notices/report", "Bearer ingest", { subject: "s", text: "t" }],
  ]);
  await assert.rejects(new NexuswaveClient("http://127.0.0.1:9").sendReport({ subject: "s", text: "t" }), /ingest token/);
});

test("the wait of a refusal is kept", async () => {
  const limited = () => Response.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": "7" } });
  const { client } = standIn(limited);
  await assert.rejects(client.nodes(), (error: unknown) => error instanceof NexuswaveError && error.code === "rate_limited" && error.retryAfterS === 7);
});

test("the RDS settings go as they are to the route of the node, as an account", async () => {
  const { sent, client } = standIn();
  await client.sendRds("rds-1", "nexuswave-rds=1\npi=C201\n");
  await client.sendRds("rds-1", "x", { timeoutMs: 5000 });
  assert.deepEqual(sent.map((call) => [call.method, call.path, call.authorization, call.body]), [
    ["POST", "/api/v1/nodes/rds-1/rds", "Bearer admin", { settings: "nexuswave-rds=1\npi=C201\n" }],
    ["POST", "/api/v1/nodes/rds-1/rds", "Bearer admin", { settings: "x", timeout_ms: 5000 }],
  ]);
});

test("the live texts and the power timetable go as an account, the logs are read like the nodes", async () => {
  const { sent, client } = standIn();
  await client.rdsLive("rds-1");
  await client.pushRdsSourceValue("rds-1", "a/b", { title: "t" });
  await client.powerSchedule("tx-1");
  await client.emission({ limit: 5 });
  await client.saveHistorySettings(2);
  await client.emissionSettings();
  await client.saveEmissionSettings(false);
  await client.setPower("tx-1", 40);
  await client.setPower("tx-1", 0, { timeoutMs: 5000 });
  assert.deepEqual(sent.map((call) => [call.method, call.path, call.authorization, call.body]), [
    ["GET", "/api/v1/nodes/rds-1/rds-live", "Bearer admin", undefined],
    ["POST", "/api/v1/nodes/rds-1/rds-live/sources/a%2Fb/value", "Bearer admin", { title: "t" }],
    ["GET", "/api/v1/nodes/tx-1/power-schedule", "Bearer read", undefined],
    ["GET", "/api/v1/emission", "Bearer read", undefined],
    ["PUT", "/api/v1/history-settings", "Bearer admin", { retention_hours: 2 }],
    ["GET", "/api/v1/emission/settings", "Bearer read", undefined],
    ["PUT", "/api/v1/emission/settings", "Bearer admin", { silence_log: false }],
    ["POST", "/api/v1/nodes/tx-1/power", "Bearer admin", { power_w: 40 }],
    ["POST", "/api/v1/nodes/tx-1/power", "Bearer admin", { power_w: 0, timeout_ms: 5000 }],
  ]);
});
