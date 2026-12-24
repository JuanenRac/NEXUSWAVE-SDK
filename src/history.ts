// NEXUSWAVE-SDK - the history of readings of NEXUSWAVE-SERVER, as its contract describes it.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export type HistoryKind = "mpx" | "source" | "processing" | "chain";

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
