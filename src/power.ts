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
}

/** `simulated` is true while no node reports its power or takes an order for it: nothing is sent to a transmitter. */
export interface PowerStatus {
  programme: PowerSchedule;
  level_w: number | null;
  reason: "override" | "slot" | "default" | null;
  next: { at_ms: number; power_w: number } | null;
  clock_ok: boolean;
  simulated: boolean;
  changes: { at_ms: number; power_w: number }[];
}
