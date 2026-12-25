// NEXUSWAVE-SDK - the emission log of NEXUSWAVE-SERVER: which source and profile were selected, and when.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import type { RdsWarning } from "./warnings";

export interface EmissionEntry {
  sequence: number;
  start_ms: number;
  /** Absent while the period goes on. */
  end_ms?: number;
  source: string;
  source_name: string;
  profile: string;
  profile_name: string;
  reason: "default" | "schedule" | "silence" | "manual";
  by?: string;
  interrupted: boolean;
  simulated: boolean;
}

export interface EmissionLog {
  available: boolean;
  simulated: boolean;
  entries: EmissionEntry[];
  /** The silences the nodes reported, newest first. */
  silences: Silence[];
  /** Emergency alarms and tests of RDS, newest first; absent in a server from before them. */
  warnings?: RdsWarning[];
}

export interface Silence {
  sequence: number;
  node_id: string;
  start_ms: number;
  /** Absent while the silence goes on. */
  end_ms?: number;
  /** `end_ms` is the last time it was known. */
  interrupted: boolean;
  /** True: a simulated node said it; nothing was silent. */
  simulated: boolean;
}

export interface EmissionSettings {
  silence_log: boolean;
}
