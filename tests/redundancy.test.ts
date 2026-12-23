// NEXUSWAVE-SDK - the main and backup chain calls of the TypeScript client, against a stand-in fetch.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveClient, NexuswaveError } from "../src/index";

test("the chains are read like the nodes and an order goes as an account with the leg and nothing else", async () => {
  const sent: unknown[][] = [];
  const fetcher = (async (input: URL, init: RequestInit = {}) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    sent.push([init.method ?? "GET", input.pathname + input.search, headers.authorization, init.body]);
    return Response.json({ chains: [], simulated: true, events: [] });
  }) as typeof fetch;
  const client = new NexuswaveClient("http://127.0.0.1:9", null, fetcher, 5000, "read", "admin");

  assert.equal((await client.redundancy()).simulated, true);
  assert.deepEqual(await client.redundancyEvents("fm 1"), []);
  await client.redundancyEvents("fm-1", 7);
  await client.selectRedundancyLeg("fm-1", "backup");
  await client.releaseRedundancy("fm-1");
  await client.unlockRedundancy("fm-1");

  assert.deepEqual(sent, [
    ["GET", "/api/v1/redundancy", "Bearer read", undefined],
    ["GET", "/api/v1/redundancy/fm%201/events", "Bearer read", undefined],
    ["GET", "/api/v1/redundancy/fm-1/events?after=7", "Bearer read", undefined],
    ["POST", "/api/v1/redundancy/fm-1/override", "Bearer admin", '{"leg":"backup"}'],
    ["POST", "/api/v1/redundancy/fm-1/release", "Bearer admin", undefined],
    ["POST", "/api/v1/redundancy/fm-1/unlock", "Bearer admin", undefined],
  ]);
});

test("a chain that does not exist is a refusal", async () => {
  const fetcher = (async () => Response.json({ error: "not_found" }, { status: 404 })) as typeof fetch;
  const client = new NexuswaveClient("http://127.0.0.1:9", null, fetcher);
  await assert.rejects(client.redundancyEvents("none"), (error: unknown) => error instanceof NexuswaveError && error.code === "not_found");
});
