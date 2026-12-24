// NEXUSWAVE-SDK - builds messages that follow the envelope of the server.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import { randomUUID } from "node:crypto";

export const SCHEMA_VERSION = "0.0.1";
export const CHANNELS = [
  "state.heartbeat", "audio.source.status", "audio.processing.status", "audio.mpx.status", "rds.metadata.update",
  "node.config.apply", "node.config.result", "node.alarm.event", "node.capabilities.report", "node.health.report",
  "node.command", "node.command.result", "transmitter.status",
] as const;

export interface Envelope {
  schema_version: string;
  msg_type: (typeof CHANNELS)[number];
  msg_id: string;
  timestamp_ms: number;
  source: string;
  payload: Record<string, unknown>;
}

const NODE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;

/** Returns a message the server accepts; throws for anything it would refuse. */
export function makeEnvelope(
  msgType: string,
  source: string,
  payload: Record<string, unknown>,
  options: { msgId?: string; timestampMs?: number } = {},
): Envelope {
  if (!(CHANNELS as readonly string[]).includes(msgType)) throw new Error(`unknown channel: ${msgType}`);
  if (!NODE_ID.test(source)) throw new Error("the source must be a node id: lower case letters, digits and hyphens");
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) throw new Error("the payload must be an object");
  const timestamp = options.timestampMs ?? Date.now();
  if (!Number.isInteger(timestamp) || timestamp < 0) throw new Error("the timestamp must be a whole number of milliseconds, zero or more");
  return {
    schema_version: SCHEMA_VERSION,
    msg_type: msgType as Envelope["msg_type"],
    msg_id: options.msgId ?? randomUUID(),
    timestamp_ms: timestamp,
    source,
    payload,
  };
}
