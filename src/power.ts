// NEXUSWAVE-SDK - the power timetable of a transmitter, as the contract of NEXUSWAVE-SERVER describes it.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export interface PowerSlot {
  enabled: boolean;
  days: number[];
  from: string;
  to: string;
  date_from?: string;
  date_to?: string;
  priority: number;
  power_w: number;
}

/** No power asked goes over `max_w`. Nothing is computed while `enabled` is false. */
export interface PowerSchedule {
  enabled: boolean;
  max_w: number;
  default_w: number;
  ramp_s: number;
  slots: PowerSlot[];
  override: { power_w: number; until_ms: number } | null;
  /** The operator holds the transmitter at 0 W. False when left out. */
  mute?: boolean;
  /** Send the level to the node as `transmitter.power.set`. False when left out. */
  send?: boolean;
}

/** What comes before the timetable and holds the level at 0. */
export type PowerHold = "fault" | "interlock" | "mute";
export type PowerReason = "override" | "slot" | "default" | PowerHold;

/** The last `transmitter.status` of the node; `stale` when it is old, and then it holds nothing. */
export interface PowerNodeReport {
  reported_ms: number;
  stale: boolean;
  simulated: boolean;
  power_w: number | null;
  setpoint_w: number | null;
  max_w: number | null;
  fault: boolean;
  interlock_open: boolean;
  muted: boolean;
  /** Absent on an older server. */
  frequency_mhz?: number | null;
  power_control?: boolean | null;
}

/** A power asked for above the maximum of the node, limited to it. */
export interface PowerLimited {
  requested_w: number;
  max_w: number;
}

/** The last power order sent by the timetable. */
export interface PowerOrder {
  power_w: number;
  sent_ms: number;
  status: "sent" | "acknowledged" | "done" | "rejected" | "failed" | "timed_out" | null;
  reason?: string;
}

/** `simulated` is false only when the last report of the node is of measured values. */
export interface PowerStatus {
  programme: PowerSchedule;
  level_w: number | null;
  reason: PowerReason | null;
  next: { at_ms: number; power_w: number } | null;
  clock_ok: boolean;
  simulated: boolean;
  node: PowerNodeReport | null;
  order: PowerOrder | null;
  limited?: PowerLimited;
  changes: { at_ms: number; power_w: number; reason: PowerReason }[];
}
