// NEXUSWAVE-SDK - the read token of the TypeScript client, against stand-ins on loopback.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { inspect } from "node:util";
import { NexuswaveClient, type NodeState } from "../src/index";

const readValue = "read-" + "r".repeat(24);
const ingestValue = "ingest-" + "i".repeat(24);

const answering = (seen: (string | undefined)[]): typeof fetch =>
  (async (_url: unknown, init?: RequestInit) => {
    seen.push((init?.headers as Record<string, string> | undefined)?.authorization);
    return new Response(JSON.stringify({ nodes: [], simulated: false }), { status: 200 });
  }) as typeof fetch;

test("reads carry the read token and a message the ingest one", async () => {
  const seen: (string | undefined)[] = [];
  const client = new NexuswaveClient("http://127.0.0.1:1", ingestValue, answering(seen), 5000, readValue);
  await client.info();
  await client.nodes();
  await client.chain();
  await client.send({});
  assert.deepEqual(seen, [`Bearer ${readValue}`, `Bearer ${readValue}`, `Bearer ${readValue}`, `Bearer ${ingestValue}`]);
});

test("without a read token the reads carry no header", async () => {
  for (const value of [null, ""]) {
    const seen: (string | undefined)[] = [];
    await new NexuswaveClient("http://127.0.0.1:1", null, answering(seen), 5000, value).nodes();
    assert.deepEqual(seen, [undefined]);
  }
});

test("a token that cannot travel in a header is refused without repeating it", () => {
  for (const value of ["with space", "line\nbreak", "non-ascii-\u00f1"]) {
    assert.throws(
      () => new NexuswaveClient("http://127.0.0.1:1", null, fetch, 5000, value),
      (error: Error) => !error.message.includes(value),
    );
  }
});

test("the client does not show the read token when printed", () => {
  const client = new NexuswaveClient("http://127.0.0.1:1", null, fetch, 5000, readValue);
  assert.ok(!inspect(client).includes(readValue));
  assert.ok(!JSON.stringify(client).includes(readValue));
});

test("the event socket sends the token in the header, not in the address, and reads the node list", async (context) => {
  const seen: { url?: string; authorization?: string }[] = [];
  const node = { node_id: "a", last_seen_ms: 1, last_message: "m", online: true };
  const server = createServer();
  server.on("upgrade", (request, socket) => {
    seen.push({ url: request.url, authorization: request.headers.authorization });
    const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const body = Buffer.from(JSON.stringify({ nodes: [node] }));
    socket.write(Buffer.concat([Buffer.from([0x81, body.length]), body]));
    socket.on("error", () => socket.destroy());
    context.after(() => socket.destroy());
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  context.after(() => server.close());
  const client = new NexuswaveClient(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, null, fetch, 5000, readValue);
  let socket: WebSocket | undefined;
  const nodes = await new Promise<NodeState[]>((resolve, reject) => {
    socket = client.events(resolve);
    socket.addEventListener("error", () => reject(new Error("the socket failed")));
  });
  socket?.close();
  assert.deepEqual(nodes, [node]);
  assert.deepEqual(seen, [{ url: "/api/v1/events", authorization: `Bearer ${readValue}` }]);
});
