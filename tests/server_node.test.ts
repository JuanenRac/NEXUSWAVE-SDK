// NEXUSWAVE-SDK - a node built with the TypeScript SDK against a real NEXUSWAVE-SERVER, over HTTP and over MQTT (the broker is a
// stand-in of the tests). NEXUSWAVE_SERVER_DIR names a built server; without it the test is skipped. No node is real.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { resolve } from "node:path";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { NexuswaveClient, NexuswaveNode, chainTopic, commandTopic, topic, type NodeMessage, NexuswaveError, POWER_SET, LIMITED_TO_NODE_MAXIMUM } from "../src/index";

const SERVER_DIR = process.env.NEXUSWAVE_SERVER_DIR ? resolve(process.env.NEXUSWAVE_SERVER_DIR) : "";
const SKIP = SERVER_DIR === "" ? "NEXUSWAVE_SERVER_DIR is not set; the test against a real server is skipped" : false;

function packet(kind: number, body: Buffer): Buffer {
  const length: number[] = [];
  let size = body.length;
  do {
    length.push((size & 0x7f) | (size > 0x7f ? 0x80 : 0));
    size >>= 7;
  } while (size > 0);
  return Buffer.concat([Buffer.from([kind, ...length]), body]);
}

/** MQTT 3.1.1 for one client: QoS 0 and 1, no retained messages. */
async function broker() {
  const published: { topic: string; payload: Buffer }[] = [];
  let client: Socket | null = null;
  let subscribed = false;
  const server = createServer((socket) => {
    client = socket;
    let pending = Buffer.alloc(0);
    socket.on("error", () => socket.destroy());
    socket.on("data", (data) => {
      pending = Buffer.concat([pending, data as Buffer]);
      for (;;) {
        let size = 0;
        let at = 1;
        let more = true;
        for (let shift = 0; more; shift += 7, at += 1) {
          if (at >= pending.length) return;
          size |= (pending[at] & 0x7f) << shift;
          more = (pending[at] & 0x80) !== 0;
        }
        if (pending.length < at + size) return;
        const first = pending[0];
        const body = pending.subarray(at, at + size);
        pending = pending.subarray(at + size);
        const kind = first >> 4;
        if (kind === 1) socket.write(packet(0x20, Buffer.from([0, 0])));
        else if (kind === 8) {
          const granted: number[] = [];
          for (let next = 2; next < body.length; ) {
            next += 2 + body.readUInt16BE(next) + 1;
            granted.push(body[next - 1]);
          }
          socket.write(packet(0x90, Buffer.concat([body.subarray(0, 2), Buffer.from(granted)])));
          subscribed = true;
        } else if (kind === 3) {
          const end = 2 + body.readUInt16BE(0);
          let rest = body.subarray(end);
          if ((first & 0x06) !== 0) {
            socket.write(packet(0x40, rest.subarray(0, 2)));
            rest = rest.subarray(2);
          }
          published.push({ topic: body.toString("utf8", 2, end), payload: Buffer.from(rest) });
        } else if (kind === 12) socket.write(packet(0xd0, Buffer.alloc(0)));
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: `mqtt://127.0.0.1:${(server.address() as AddressInfo).port}`,
    published,
    subscribed: () => subscribed,
    publish(where: string, payload: string): void {
      const name = Buffer.from(where);
      const length = Buffer.alloc(2);
      length.writeUInt16BE(name.length);
      client?.write(packet(0x30, Buffer.concat([length, name, Buffer.from(payload)])));
    },
    close(): void {
      client?.destroy();
      server.close();
    },
  };
}

async function until(condition: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; tries < 400; tries += 1) {
    try {
      if (await condition()) return;
    } catch {
      // not listening yet
    }
    await wait(50);
  }
  assert.fail("the server did not get there");
}

test("a node of the SDK and the server: messages, chain status and an order", { skip: SKIP, timeout: 60_000 }, async (t) => {
  const link = await broker();
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address() as AddressInfo;
  probe.close();
  const ingest = randomBytes(32).toString("base64url");
  const admin = randomBytes(32).toString("base64url");
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("NEXUSWAVE_") && name !== "STATE_DIRECTORY"));
  const server = spawn(process.execPath, ["dist/server.mjs"], {
    cwd: SERVER_DIR,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...env, NEXUSWAVE_PORT: String(port), NEXUSWAVE_INGEST_TOKEN: ingest, NEXUSWAVE_ADMIN_TOKEN: admin, NEXUSWAVE_MQTT_URL: link.url, NEXUSWAVE_RATE_LIMIT_PER_MINUTE: "0" },
  });
  t.after(async () => {
    const gone = once(server, "exit");
    if (server.kill()) await gone;
    link.close();
  });
  const client = new NexuswaveClient(`http://127.0.0.1:${port}`, ingest, fetch, 5000, null, admin);
  await until(async () => (await client.health()).status === "ok");
  await until(link.subscribed);
  const node = new NexuswaveNode("rds-sim");
  const publish = (message: NodeMessage) => link.publish(topic(node.nodeId, message.msg_type), JSON.stringify(message));

  await client.send({ ...node.heartbeat() });
  await client.send({ ...node.alarm("rds_low", "warning", true) });
  assert.deepEqual((await client.alarms()).active.map((alarm) => alarm.code), ["rds_low"]);
  publish(node.alarm("rds_low", "warning", false));
  await until(async () => (await client.alarms()).active.length === 0);

  const status = node.chainStatus({
    levelDbfs: -20, clockDriftPpm: 0.5, rtp: { received: 1, lost: 0, reordered: 0 },
    peakLimiter: { enabled: false, active: false }, rds: { pi: "C201", ps: "SIM" },
  });
  link.publish(chainTopic(node.nodeId), JSON.stringify(status));
  await until(async () => (await client.chain()).nodes.length === 1);

  const sent = await client.sendRds(node.nodeId, "nexuswave-rds=1\npi=C201\n");
  await until(() => link.published.length === 1);
  assert.equal(link.published[0].topic, commandTopic(node.nodeId));
  const command = node.readCommand(link.published[0].payload);
  assert.equal(command?.requestId, sent.request_id);
  assert.equal(command?.name, "rds.apply");
  publish(node.result(command!, "done"));
  await until(async () => (await client.commands())[0].status === "done");

  const power = await client.setPower(node.nodeId, 40);
  await until(() => link.published.length === 2);
  const order = node.readCommand(link.published[1].payload)!;
  assert.deepEqual([order.requestId, order.name, order.known, order.switchesRfOn, order.arguments],
    [power.request_id, POWER_SET, true, false, { power_w: 40 }]);
  publish(node.result(order, "done", LIMITED_TO_NODE_MAXIMUM));
  await until(async () => (await client.commands())[0].reason === LIMITED_TO_NODE_MAXIMUM);
  publish(node.transmitterStatus({ forward_power_w: 30, power_max_w: 30, interlock_open: 1 }, true));
  await until(async () => (await client.powerSchedule(node.nodeId)).node !== null);
  const report = (await client.powerSchedule(node.nodeId)).node!;
  assert.deepEqual([report.simulated, report.max_w, report.interlock_open], [true, 30, true]);
  await assert.rejects(client.setPower(node.nodeId, 10), (error: unknown) => error instanceof NexuswaveError && error.code === "interlock");
  assert.equal((await client.saveEmissionSettings(false)).silence_log, false);
  assert.equal((await client.emissionSettings()).silence_log, false);
});
