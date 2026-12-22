// NEXUSWAVE-SDK - the TypeScript client checks its address and bounds every request in time, as the Python client does.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveClient } from "../src/index";

test("an address that is not http or https is refused", () => {
  for (const address of ["ftp://127.0.0.1", "file:///etc/passwd", "ws://127.0.0.1:18090", "javascript:alert(1)", "127.0.0.1:18090", "", "not an address"]) {
    assert.throws(() => new NexuswaveClient(address), /./, JSON.stringify(address));
  }
  assert.doesNotThrow(() => new NexuswaveClient("http://127.0.0.1:18090"));
  assert.doesNotThrow(() => new NexuswaveClient("https://studio.example"));
});

test("a timeout that is not a positive number is refused", () => {
  for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => new NexuswaveClient("http://127.0.0.1:18090", null, fetch, value), /timeout/, String(value));
  }
});

test("a server that never answers ends in an error after the timeout", async () => {
  // The timer of AbortSignal.timeout does not keep the process alive; a real request does it with its socket.
  const silent: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      const socket = setInterval(() => {}, 1000);
      init?.signal?.addEventListener("abort", () => {
        clearInterval(socket);
        reject(init.signal?.reason);
      });
    });
  const client = new NexuswaveClient("http://127.0.0.1:18090", null, silent, 30);
  const started = Date.now();
  await assert.rejects(client.info());
  assert.ok(Date.now() - started < 2000);
});

test("every request carries a signal so that it can be ended", async () => {
  let seen: AbortSignal | null | undefined;
  const spy: typeof fetch = async (_input, init) => {
    seen = init?.signal;
    return new Response(JSON.stringify({ name: "x", version: "1" }), { status: 200 });
  };
  await new NexuswaveClient("http://127.0.0.1:18090", "token", spy).info();
  assert.ok(seen instanceof AbortSignal);
});
