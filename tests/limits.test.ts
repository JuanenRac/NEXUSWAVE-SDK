// NEXUSWAVE-SDK - limits of the contract in the TypeScript client: typed errors and envelope bounds, no network.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { CHANNELS, NexuswaveClient, NexuswaveError, SCHEMA_VERSION, makeEnvelope } from "../src/index";

const base = "http://127.0.0.1:18190";
const reply = (status: number, body: string): typeof fetch => async () => new Response(body, { status });

test("each error keeps its status and its code, and a code that is not text becomes unknown", async () => {
  const cases: [number, string, string][] = [
    [400, '{"error":"rejected"}', "rejected"],
    [401, '{"error":"unauthorized"}', "unauthorized"],
    [413, '{"error":"too_large"}', "too_large"],
    [503, '{"error":"ingest_disabled"}', "ingest_disabled"],
    [400, '{"error":7}', "unknown"],
    [400, "{}", "unknown"],
    [502, "<html>bad gateway</html>", "unknown"],
    [500, "", "unknown"],
  ];
  for (const [status, body, code] of cases) {
    const client = new NexuswaveClient(base, "token", reply(status, body));
    await assert.rejects(client.nodes(), (error: unknown) => error instanceof NexuswaveError && error.status === status && error.code === code, `${status} ${body}`);
    await assert.rejects(client.chain(), (error: unknown) => error instanceof NexuswaveError && error.status === status && error.code === code, `${status} ${body}`);
  }
});

test("the error is an Error with a name and the status in its text", () => {
  const error = new NexuswaveError(413, "too_large");
  assert.ok(error instanceof Error);
  assert.equal(error.name, "NexuswaveError");
  assert.match(error.message, /413/);
  assert.match(error.message, /too_large/);
});

test("sending needs a token and sends the bearer header and the message as it is", async () => {
  await assert.rejects(new NexuswaveClient(base, null, reply(202, "{}")).send({}), /ingest token/);
  let seen: { url: string; method?: string; authorization?: string; body?: string } | null = null;
  const fetcher: typeof fetch = async (input, init) => {
    seen = {
      url: String(input),
      method: init?.method,
      authorization: (init?.headers as Record<string, string>).authorization,
      body: init?.body as string,
    };
    return new Response('{"accepted":"m1"}', { status: 202 });
  };
  const message = makeEnvelope("state.heartbeat", "a", {}, { msgId: "m1", timestampMs: 5 });
  await new NexuswaveClient(base, "secret-token", fetcher).send({ ...message });
  assert.deepEqual(seen, { url: `${base}/api/v1/messages`, method: "POST", authorization: "Bearer secret-token", body: JSON.stringify(message) });
});

test("every channel is accepted and there are thirteen", () => {
  assert.equal(CHANNELS.length, 13);
  assert.equal(new Set(CHANNELS).size, 13);
  for (const channel of CHANNELS) assert.equal(makeEnvelope(channel, "a", {}).msg_type, channel);
  assert.equal(SCHEMA_VERSION, "0.0.1");
});

test("node id bounds", () => {
  const long = `a${"b".repeat(62)}`;
  assert.equal(makeEnvelope("state.heartbeat", long, {}).source, long);
  for (const bad of [`${long}b`, "", "-a", "A", "a_b", "a b", "a/b", "ä", "a\n"]) {
    assert.throws(() => makeEnvelope("state.heartbeat", bad, {}), JSON.stringify(bad));
  }
});

test("timestamp and payload bounds", () => {
  assert.equal(makeEnvelope("state.heartbeat", "a", {}, { timestampMs: 0 }).timestamp_ms, 0);
  for (const timestampMs of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => makeEnvelope("state.heartbeat", "a", {}, { timestampMs }), String(timestampMs));
  }
  for (const payload of [null, [], "x", 1]) {
    assert.throws(() => makeEnvelope("state.heartbeat", "a", payload as unknown as Record<string, unknown>), String(payload));
  }
});

test("only the six required keys are built and the ids are unique", () => {
  const first = makeEnvelope("state.heartbeat", "a", {});
  assert.deepEqual(Object.keys(first).sort(), ["msg_id", "msg_type", "payload", "schema_version", "source", "timestamp_ms"]);
  assert.notEqual(first.msg_id, makeEnvelope("state.heartbeat", "a", {}).msg_id);
});
