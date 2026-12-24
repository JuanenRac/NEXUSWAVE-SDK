// NEXUSWAVE-SDK - the side of a node, without a server. The cases are shared with the Python test.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { test } from "node:test";
import { NexuswaveNode, chainTopic, commandTopic, parseCommand, topic, type ChainReading } from "../src/index";
import cases from "./node_cases.json";

const { node_id: NODE, now_ms: NOW, command: ORDER } = cases;
const reading: ChainReading = {
  levelDbfs: -12.5, clockDriftPpm: 1, rtp: { received: 10, lost: 0, reordered: 0 },
  peakLimiter: { enabled: false, active: false }, rds: { pi: "C201", ps: "NEXUS" },
};

test("topics", () => {
  for (const [channel, expected] of Object.entries(cases.topics)) assert.equal(topic(NODE, channel), expected);
  assert.equal(commandTopic(NODE), cases.topics["node.command"]);
  assert.equal(chainTopic(NODE), "nexuswave/tx-1/chain");
  for (const bad of ["a/b", "A", "+", "a\n", ""]) assert.throws(() => chainTopic(bad));
  assert.throws(() => topic(NODE, "none.such"));
});

test("orders that are refused", () => {
  const command = parseCommand(JSON.stringify(ORDER), NODE, NOW);
  assert.deepEqual([command?.name, command?.sender, command?.known, command?.switchesRfOn], ["identify", "nexuswave-server", true, false]);
  for (const [name, change] of Object.entries(cases.refused)) {
    const message = Object.fromEntries(Object.entries({ ...ORDER, ...change }).filter(([, value]) => value !== null));
    assert.equal(parseCommand(JSON.stringify(message), NODE, NOW), null, name);
  }
  for (const data of ["", "[1]", "[".repeat(60_000), " ".repeat(70_000)]) assert.equal(parseCommand(data, NODE, NOW), null);
  assert.equal(parseCommand(new Uint8Array([0xff]), NODE, NOW), null);
});

test("an order delivered twice is read once", () => {
  const node = new NexuswaveNode(NODE, () => NOW);
  const data = JSON.stringify(ORDER);
  const command = node.readCommand(data);
  assert.ok(command);
  assert.equal(node.readCommand(data), null);
  const answer = node.result(command, "nack", "x".repeat(300));
  assert.deepEqual([answer.destination, answer.correlation_id, answer.result, String(answer.payload.reason).length], ["nexuswave-server", "r1", "nack", 256]);
  assert.throws(() => node.result(command, "maybe" as "ack"));
});

test("the messages of a node and its chain status", () => {
  const node = new NexuswaveNode(NODE, () => NOW);
  assert.equal(node.heartbeat().msg_type, "state.heartbeat");
  assert.equal(node.health("ok", { uptimeS: 1 }).payload.uptime_s, 1);
  assert.deepEqual(node.capabilities(["rds"]).payload.capabilities, ["rds"]);
  assert.equal(node.alarm("level_high", "warning", true, { about: "mpx-1" }).payload.node_id, "mpx-1");
  assert.throws(() => node.health("fine" as "ok"));
  assert.throws(() => node.health("ok", { uptimeS: -1 }));
  assert.throws(() => node.alarm("Bad code", "warning", true));
  assert.equal(node.chainStatus(reading).updated_ms, NOW);
  assert.throws(() => node.chainStatus({ ...reading, levelDbfs: 1 }));
  assert.throws(() => node.chainStatus({ ...reading, peakLimiter: { enabled: false, active: true } }));
});
