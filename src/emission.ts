// NEXUSWAVE-SDK - the emission log of NEXUSWAVE-SERVER: which source and profile were selected, and when.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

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
}
