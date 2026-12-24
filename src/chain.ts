// NEXUSWAVE-SDK - strict reading of the audio chain status of the server.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export interface ChannelLevel {
  peak_dbfs: number;
  rms_dbfs: number;
}

/** Readings for level meters. A part the node does not have is left out. */
export interface ChainMeters {
  window_ms: number;
  input?: { left: ChannelLevel; right: ChannelLevel; silence: boolean; clipped_samples: number };
  mpx?: { deviation_khz?: number; pilot_percent?: number; rds_percent?: number; clipped_samples?: number };
}

export interface ChainNode {
  node_id: string;
  level_dbfs: number;
  clock_drift_ppm: number;
  rtp: { received: number; lost: number; reordered: number };
  peak_limiter: { enabled: boolean; active: boolean };
  rds: { pi: string; ps: string };
  updated_ms: number;
  /** True when the values were computed by a program and not measured. Absent: not stated. */
  simulated?: boolean;
  meters?: ChainMeters;
}

export interface ChainStatus {
  simulated: boolean;
  nodes: ChainNode[];
}

const NODE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const PI = /^[0-9A-F]{4}$/;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const exactly = (value: unknown, keys: string[]): value is Record<string, unknown> =>
  isObject(value) && Object.keys(value).length === keys.length && keys.every((key) => key in value);
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isCounter = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

const only = (value: unknown, required: string[], optional: string[]): value is Record<string, unknown> =>
  isObject(value) && required.every((key) => key in value) && Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
const isDbfs = (value: unknown): boolean => isNumber(value) && value >= -120 && value <= 0;
const isChannel = (value: unknown): boolean => exactly(value, ["peak_dbfs", "rms_dbfs"]) && isDbfs(value.peak_dbfs) && isDbfs(value.rms_dbfs);

function validMeters(meters: unknown): boolean {
  if (!only(meters, ["window_ms"], ["input", "mpx"])) return false;
  const { window_ms: window, input, mpx } = meters;
  if (!isCounter(window) || window < 1 || window > 60_000) return false;
  if (input !== undefined && !(exactly(input, ["left", "right", "silence", "clipped_samples"]) && isChannel(input.left) && isChannel(input.right) &&
    typeof input.silence === "boolean" && isCounter(input.clipped_samples))) return false;
  if (mpx === undefined) return true;
  return only(mpx, [], ["deviation_khz", "pilot_percent", "rds_percent", "clipped_samples"]) &&
    Object.entries(mpx).every(([key, value]) => (key === "clipped_samples" ? isCounter(value) : isNumber(value) && value >= 0));
}

/** True when the node has exactly the fields of the contract and every value is in range. */
export function validChainNode(node: unknown): node is ChainNode {
  if (!only(node, ["node_id", "level_dbfs", "clock_drift_ppm", "rtp", "peak_limiter", "rds", "updated_ms"], ["simulated", "meters"])) return false;
  if ("simulated" in node && typeof node.simulated !== "boolean") return false;
  if ("meters" in node && !validMeters(node.meters)) return false;
  const { rtp, peak_limiter: limiter, rds } = node;
  return (
    typeof node.node_id === "string" && NODE_ID.test(node.node_id) &&
    isNumber(node.level_dbfs) && node.level_dbfs <= 0 &&
    isNumber(node.clock_drift_ppm) &&
    exactly(rtp, ["received", "lost", "reordered"]) && isCounter(rtp.received) && isCounter(rtp.lost) && isCounter(rtp.reordered) &&
    exactly(limiter, ["enabled", "active"]) && typeof limiter.enabled === "boolean" && typeof limiter.active === "boolean" &&
    exactly(rds, ["pi", "ps"]) && typeof rds.pi === "string" && PI.test(rds.pi) && typeof rds.ps === "string" && rds.ps.length <= 8 &&
    isCounter(node.updated_ms)
  );
}

/** Keeps only the nodes that follow the contract; throws when the answer itself is not a chain status. */
export function readChain(body: unknown): ChainStatus {
  if (!exactly(body, ["simulated", "nodes"]) || typeof body.simulated !== "boolean" || !Array.isArray(body.nodes)) {
    throw new Error("the answer is not a chain status");
  }
  return { simulated: body.simulated, nodes: body.nodes.filter(validChainNode) };
}
