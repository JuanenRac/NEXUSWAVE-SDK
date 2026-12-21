// NEXUSWAVE-SDK - tests of the TypeScript client.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveClient, NexuswaveError, makeEnvelope } from "../src/index";

const fake = (status: number, body: unknown): typeof fetch => async () => new Response(JSON.stringify(body), { status });

test("nodes are returned", async () => {
  const client = new NexuswaveClient("http://127.0.0.1:18090", null, fake(200, { nodes: [{ node_id: "a" }] }));
  assert.equal((await client.nodes())[0]?.node_id, "a");
});

test("errors and a missing token are reported", async () => {
  const client = new NexuswaveClient("http://127.0.0.1:18090", null, fake(500, {}));
  await assert.rejects(client.info());
  await assert.rejects(client.send({}));
});

test("the error code of the server is kept", async () => {
  const client = new NexuswaveClient("http://127.0.0.1:18090", "token", fake(401, { error: "unauthorized" }));
  await assert.rejects(client.send({}), (error: unknown) => error instanceof NexuswaveError && error.status === 401 && error.code === "unauthorized");
  const plain = new NexuswaveClient("http://127.0.0.1:18090", null, async () => new Response("down", { status: 502 }));
  await assert.rejects(plain.info(), (error: unknown) => error instanceof NexuswaveError && error.status === 502 && error.code === "unknown");
});

test("an envelope is built the way the server expects", () => {
  const message = makeEnvelope("state.heartbeat", "ip-mpx-1", { uptime_s: 3 }, { msgId: "m1", timestampMs: 42 });
  assert.deepEqual(message, { schema_version: "0.0.1", msg_type: "state.heartbeat", msg_id: "m1", timestamp_ms: 42, source: "ip-mpx-1", payload: { uptime_s: 3 } });
  assert.match(makeEnvelope("node.alarm.event", "a", {}).msg_id, /^[0-9a-f-]{36}$/);
});

test("an envelope the server would refuse is not built", () => {
  assert.throws(() => makeEnvelope("unknown.channel", "a", {}));
  assert.throws(() => makeEnvelope("state.heartbeat", "Bad Node", {}));
  assert.throws(() => makeEnvelope("state.heartbeat", "a", [] as unknown as Record<string, unknown>));
  assert.throws(() => makeEnvelope("state.heartbeat", "a", {}, { timestampMs: -1 }));
  assert.throws(() => makeEnvelope("state.heartbeat", "a", {}, { timestampMs: 1.5 }));
});
