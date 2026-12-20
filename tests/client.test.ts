// NEXUSWAVE-SDK - tests of the TypeScript client.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveClient } from "../src/index";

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
