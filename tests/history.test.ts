// NEXUSWAVE-SDK - the calls of the history of readings send what the contract asks for.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveClient } from "../src/index";

test("the history is asked for with its range, and the node id cannot leave its place in the path", async () => {
  const sent: string[] = [];
  const record = (async (input: URL) => {
    sent.push(`${new URL(input).pathname}${new URL(input).search}`);
    return new Response(JSON.stringify({ series: [] }));
  }) as typeof fetch;
  const sdk = new NexuswaveClient("http://127.0.0.1:9", "ingest", record);
  await sdk.history();
  await sdk.nodeHistory("mpx-1");
  await sdk.nodeHistory("a/b", { fromMs: 1, toMs: 2, maxPoints: 10 });
  assert.deepEqual(sent, ["/api/v1/history", "/api/v1/history/mpx-1", "/api/v1/history/a%2Fb?from_ms=1&to_ms=2&max_points=10"]);
});
