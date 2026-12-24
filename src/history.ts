// NEXUSWAVE-SDK - the history of readings of NEXUSWAVE-SERVER, as its contract describes it.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export type HistoryKind = "mpx" | "source" | "processing" | "chain" | "transmitter";

export interface HistorySeriesInfo {
  node_id: string;
  kind: HistoryKind;
  metric: string;
  points: number;
  first_ms: number;
  last_ms: number;
  /** True when any reading was marked as simulated: it was not measured. */
  simulated: boolean;
}

export interface HistoryIndex {
  retention_hours: number;
  step_s: number;
  series: HistorySeriesInfo[];
}

export interface HistoryPoint {
  t_ms: number;
  min: number;
  mean: number;
  max: number;
  count: number;
  simulated: boolean;
}

export interface HistorySeries {
  kind: HistoryKind;
  metric: string;
  simulated: boolean;
  points: HistoryPoint[];
}

export interface HistoryData {
  node_id: string;
  from_ms: number;
  to_ms: number;
  step_ms: number;
  series: HistorySeries[];
}

/** How long the server keeps the readings (0 hours: none) and the most it can, limited by what `limited_by` names. */
export interface HistorySettings {
  retention_hours: number;
  default_hours: number;
  max_hours: number;
  limited_by: "ceiling" | "disk" | "memory";
  step_s: number;
  used_bytes: number;
  bytes_per_hour: number;
  disk_free_bytes: number | null;
  kept: boolean;
}
