// NEXUSWAVE-SDK - tests of the strict reading of the chain status, against a stand-in server.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { test } from "node:test";
import { NexuswaveClient, NexuswaveError } from "../src/index";
import { readChain, validChainNode } from "../src/chain";

const cases = JSON.parse(readFileSync(new URL("./chain_cases.json", import.meta.url), "utf8")) as {
  valid_node: Record<string, unknown>;
  bad_patches: { name: string; set: Record<string, unknown> }[];
  meters: Record<string, unknown>;
};
const good = cases.valid_node;

async function withServer(status: number, body: unknown, run: (url: string) => Promise<void>): Promise<void> {
  const server: Server = createServer((request, response) => {
    response.writeHead(request.url === "/api/v1/chain" ? status : 404, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("a valid node is accepted", () => {
  assert.equal(validChainNode(good), true);
  assert.equal(validChainNode({ ...good, level_dbfs: 0, rds: { pi: "0000", ps: "" } }), true);
});

test("every bad variant is discarded", () => {
  for (const patch of cases.bad_patches) assert.equal(validChainNode({ ...good, ...patch.set }), false, patch.name);
  for (const key of Object.keys(good)) {
    const { [key]: _removed, ...rest } = good;
    assert.equal(validChainNode(rest), false, `missing ${key}`);
  }
  assert.equal(validChainNode("node"), false);
  assert.equal(validChainNode(null), false);
  assert.equal(validChainNode({ ...good, level_dbfs: Number.NaN }), false);
});

test("only the nodes that follow the contract are kept", () => {
  const status = readChain({ simulated: true, nodes: [good, { ...good, extra: 1 }, 5, { ...good, node_id: "b" }] });
  assert.deepEqual(status.nodes.map((node) => node.node_id), ["ip-mpx-1", "b"]);
  assert.equal(status.simulated, true);
});

test("an answer that is not a chain status is refused", () => {
  for (const body of [null, [], { nodes: [] }, { simulated: 1, nodes: [] }, { simulated: false, nodes: {} }, { simulated: false, nodes: [], extra: 1 }]) {
    assert.throws(() => readChain(body));
  }
});

test("the client reads the chain from a server", async () => {
  await withServer(200, { simulated: true, nodes: [good, { node_id: "broken" }] }, async (url) => {
    assert.deepEqual(await new NexuswaveClient(url).chain(), { simulated: true, nodes: [good] });
  });
});

test("the client keeps the error of the server and refuses a wrong answer", async () => {
  await withServer(503, { error: "down" }, async (url) => {
    await assert.rejects(new NexuswaveClient(url).chain(), (error: unknown) => error instanceof NexuswaveError && error.status === 503 && error.code === "down");
  });
  await withServer(200, { nodes: [] }, async (url) => {
    await assert.rejects(new NexuswaveClient(url).chain());
  });
});

test("a node with meters and the simulated mark is taken as it is", () => {
  const full = { ...good, simulated: true, meters: cases.meters };
  assert.equal(validChainNode(full), true);
  assert.deepEqual(readChain({ simulated: true, nodes: [full] }).nodes, [full]);
});
