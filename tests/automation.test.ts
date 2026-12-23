// NEXUSWAVE-SDK - the audio automation calls of the TypeScript client, against a stand-in fetch.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveClient, NexuswaveError, type AutomationSchedule } from "../src/index";

test("the automation is read like the nodes and a change goes as an account with what was given and nothing else", async () => {
  const sent: unknown[][] = [];
  const fetcher = (async (input: URL, init: RequestInit = {}) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    sent.push([init.method ?? "GET", input.pathname + input.search, headers.authorization, init.body]);
    return Response.json({ available: false, simulated: false, events: [] });
  }) as typeof fetch;
  const client = new NexuswaveClient("http://127.0.0.1:9", null, fetcher, 5000, "read", "admin");

  assert.equal((await client.automation()).available, false);
  await client.automationSchedule();
  await client.saveAutomationSchedule({ revision: 3 } as AutomationSchedule);
  assert.deepEqual(await client.automationHistory(), []);
  await client.automationHistory(7);
  await client.overrideAutomation("program", "day");
  await client.overrideAutomation("program", "day", 30);
  await client.releaseAutomation();

  assert.deepEqual(sent, [
    ["GET", "/api/v1/automation", "Bearer read", undefined],
    ["GET", "/api/v1/automation/schedule", "Bearer read", undefined],
    ["PUT", "/api/v1/automation/schedule", "Bearer admin", '{"revision":3}'],
    ["GET", "/api/v1/automation/history", "Bearer read", undefined],
    ["GET", "/api/v1/automation/history?after=7", "Bearer read", undefined],
    ["POST", "/api/v1/automation/override", "Bearer admin", '{"source":"program","profile":"day"}'],
    ["POST", "/api/v1/automation/override", "Bearer admin", '{"source":"program","profile":"day","minutes":30}'],
    ["POST", "/api/v1/automation/release", "Bearer admin", undefined],
  ]);
});

test("a schedule changed by someone else is a refusal", async () => {
  const fetcher = (async () => Response.json({ error: "conflict" }, { status: 409 })) as typeof fetch;
  const client = new NexuswaveClient("http://127.0.0.1:9", null, fetcher, 5000, null, "admin");
  await assert.rejects(
    client.saveAutomationSchedule({ revision: 0 } as AutomationSchedule),
    (error: unknown) => error instanceof NexuswaveError && error.code === "conflict",
  );
});
