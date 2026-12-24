// NEXUSWAVE-SDK - the side of a node: the messages it publishes, the orders it receives and their MQTT topics.
// Nothing here opens a connection, switches RF on or carries out an order. The caller brings its own MQTT client (or sends the
// messages with `NexuswaveClient.send`) and does the work of each order.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import { validChainNode, type ChainMeters, type ChainNode } from "./chain";
import { CHANNELS, SCHEMA_VERSION, makeEnvelope, type Envelope } from "./envelope";

/** The orders a server sends. `transmitter.start` switches RF on. */
export const COMMAND_NAMES = ["identify", "restart", "transmitter.start", "transmitter.stop", "rds.apply", "transmitter.power.set"] as const;
/** One power setpoint, `arguments.power_w` in watts. It never switches RF on. */
export const POWER_SET = "transmitter.power.set";
/** The reason of a `done` when the node's own maximum won. */
export const LIMITED_TO_NODE_MAXIMUM = "limited_to_node_maximum";
/** The reasons of a node for a `nack` of `transmitter.power.set`. */
export const POWER_REFUSALS = ["power_control_off", "no_node_maximum", "no_transmitter_adapter", "invalid_power", "fault", "interlock_open", "muted"] as const;
export const RF_ON_COMMANDS: readonly string[] = ["transmitter.start"];
export const RESULTS = ["ack", "nack", "done", "failed"] as const;
/** The largest message the server takes. */
export const MESSAGE_MAX_BYTES = 64 * 1024;
/** Quality of service of the orders and of the chain status; the chain status is published retained. */
export const QOS = 1;
export const REMEMBERED_ORDERS = 64;

export type CommandResult = (typeof RESULTS)[number];
export type HealthStatus = "ok" | "degraded" | "fault" | "unknown";
export type NodeMessage = Envelope & { destination?: string; correlation_id?: string; expires_ms?: number; result?: CommandResult };

const NODE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const ALARM_CODE = /^[a-z0-9_]{1,64}$/;
const KEYS = new Set(["schema_version", "msg_type", "msg_id", "timestamp_ms", "source", "payload", "destination", "correlation_id", "expires_ms", "result"]);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function checkNodeId(nodeId: unknown): string {
  if (typeof nodeId !== "string" || !NODE_ID.test(nodeId)) throw new Error("a node id has lower case letters, digits and hyphens");
  return nodeId;
}

/** `nexuswave/<node>/<channel with slashes>`. */
export function topic(nodeId: string, msgType: string): string {
  if (!(CHANNELS as readonly string[]).includes(msgType)) throw new Error(`unknown channel: ${msgType}`);
  return ["nexuswave", checkNodeId(nodeId), ...msgType.split(".")].join("/");
}

/** Where a node receives its orders. */
export const commandTopic = (nodeId: string): string => topic(nodeId, "node.command");

/** Where a node publishes its chain status; an empty retained payload there removes the node. */
export const chainTopic = (nodeId: string): string => `nexuswave/${checkNodeId(nodeId)}/chain`;

export interface Command {
  requestId: string;
  name: string;
  expiresMs: number;
  sender: string;
  arguments: Record<string, unknown>;
  /** False for a name this version does not know: answer it with `nack`. */
  known: boolean;
  switchesRfOn: boolean;
}

/** The order for this node, or null: not an order, not of the contract, for another node, or expired. */
export function parseCommand(data: string | Uint8Array, nodeId: string, nowMs: number): Command | null {
  let message: unknown;
  try {
    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
    if (bytes.length > MESSAGE_MAX_BYTES) return null;
    message = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  if (!isObject(message) || Object.keys(message).some((key) => !KEYS.has(key))) return null;
  const { schema_version, msg_type, msg_id, source, destination, timestamp_ms, payload } = message;
  if (schema_version !== SCHEMA_VERSION || msg_type !== "node.command" || typeof msg_id !== "string") return null;
  if (typeof source !== "string" || !NODE_ID.test(source) || destination !== nodeId || !isTime(timestamp_ms) || !isObject(payload)) return null;
  const { request_id, name, expires_ms, arguments: args = {} } = payload;
  if (typeof request_id !== "string" || request_id === "" || typeof name !== "string" || !isTime(expires_ms) || !isObject(args)) return null;
  const outer = message.expires_ms === undefined ? expires_ms : message.expires_ms;
  if (!isTime(outer) || nowMs >= Math.min(expires_ms, outer)) return null;
  return {
    requestId: request_id,
    name,
    expiresMs: expires_ms,
    sender: source,
    arguments: args,
    known: (COMMAND_NAMES as readonly string[]).includes(name),
    switchesRfOn: RF_ON_COMMANDS.includes(name),
  };
}

export interface ChainReading {
  levelDbfs: number;
  clockDriftPpm: number;
  rtp: { received: number; lost: number; reordered: number };
  peakLimiter: { enabled: boolean; active: boolean };
  rds: { pi: string; ps: string };
  simulated?: boolean;
  meters?: ChainMeters;
}

/** Builds the messages of one node. Send each to `topic(node.nodeId, message.msg_type)` or with the HTTP client. */
export class NexuswaveNode {
  readonly nodeId: string;
  private readonly seen = new Set<string>();

  constructor(nodeId: string, private readonly clock: () => number = Date.now) {
    this.nodeId = checkNodeId(nodeId);
  }

  message(msgType: string, payload: Record<string, unknown>): NodeMessage {
    return makeEnvelope(msgType, this.nodeId, payload, { timestampMs: this.clock() });
  }

  heartbeat(): NodeMessage {
    return this.message("state.heartbeat", {});
  }

  health(status: HealthStatus, options: { uptimeS?: number; messages?: string[] } = {}): NodeMessage {
    if (!["ok", "degraded", "fault", "unknown"].includes(status)) throw new Error("the health is ok, degraded, fault or unknown");
    if (options.uptimeS !== undefined && !isTime(options.uptimeS)) throw new Error("the uptime is a whole number of seconds, zero or more");
    return this.message("node.health.report", {
      node_id: this.nodeId,
      status,
      ...(options.uptimeS === undefined ? {} : { uptime_s: options.uptimeS }),
      ...(options.messages === undefined ? {} : { messages: options.messages }),
    });
  }

  capabilities(capabilities: string[], limits?: Record<string, unknown>): NodeMessage {
    return this.message("node.capabilities.report", { node_id: this.nodeId, capabilities, ...(limits === undefined ? {} : { limits }) });
  }

  /** Raise (`active`) or clear an alarm; `about` is the node it is about when that is not this one. */
  alarm(code: string, severity: "info" | "warning" | "critical", active: boolean, options: { text?: string; about?: string } = {}): NodeMessage {
    if (!ALARM_CODE.test(code)) throw new Error("an alarm code has lower case letters, digits and underscores");
    if (!["info", "warning", "critical"].includes(severity) || typeof active !== "boolean") {
      throw new Error("an alarm has a severity (info, warning, critical) and says whether it is active");
    }
    if (options.text !== undefined && options.text.length > 256) throw new Error("the text of an alarm has at most 256 characters");
    return this.message("node.alarm.event", {
      code,
      severity,
      active,
      ...(options.text === undefined ? {} : { message: options.text }),
      ...(options.about === undefined ? {} : { node_id: checkNodeId(options.about) }),
    });
  }

  /**
   * The report of the node of a transmitter: figures such as `forward_power_w`, `frequency_mhz`, `power_setpoint_w` and
   * `power_max_w`, and `fault_active`, `interlock_open` and `muted` as 0 or 1. Say `simulated` true when nothing was measured.
   */
  transmitterStatus(metrics: Record<string, number>, simulated?: boolean): NodeMessage {
    if (!isObject(metrics) || !Object.values(metrics).every((value) => typeof value === "number" && Number.isFinite(value))) {
      throw new Error("the metrics are names with finite numbers");
    }
    return this.message("transmitter.status", { node_id: this.nodeId, metrics: { ...metrics }, ...(simulated === undefined ? {} : { simulated }) });
  }

  /** As `parseCommand`; an order delivered twice is only returned once. */
  readCommand(data: string | Uint8Array): Command | null {
    const command = parseCommand(data, this.nodeId, this.clock());
    if (command === null || this.seen.has(command.requestId)) return null;
    this.seen.add(command.requestId);
    if (this.seen.size > REMEMBERED_ORDERS) this.seen.delete(this.seen.values().next().value as string);
    return command;
  }

  /** The answer to an order: `ack` or `nack` on receipt, then `done` or `failed` once it has been carried out. */
  result(command: Command, result: CommandResult, reason?: string): NodeMessage {
    if (!RESULTS.includes(result)) throw new Error("the result is ack, nack, done or failed");
    return {
      ...this.message("node.command.result", reason === undefined ? {} : { reason: reason.slice(0, 256) }),
      destination: command.sender,
      correlation_id: command.requestId,
      result,
    };
  }

  /** The object to publish on `chainTopic` (not an envelope). Throws when the server would leave it out. */
  chainStatus(reading: ChainReading): ChainNode {
    const status: ChainNode = {
      node_id: this.nodeId,
      level_dbfs: reading.levelDbfs,
      clock_drift_ppm: reading.clockDriftPpm,
      rtp: { ...reading.rtp },
      peak_limiter: { ...reading.peakLimiter },
      rds: { ...reading.rds },
      updated_ms: this.clock(),
      ...(reading.simulated === undefined ? {} : { simulated: reading.simulated }),
      ...(reading.meters === undefined ? {} : { meters: reading.meters }),
    };
    if (!validChainNode(status) || (status.peak_limiter.active && !status.peak_limiter.enabled)) {
      throw new Error("the chain status does not follow the contract");
    }
    return status;
  }
}
