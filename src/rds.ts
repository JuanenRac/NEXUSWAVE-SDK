// NEXUSWAVE-SDK - the live texts of the RDS of a node, as the contract of NEXUSWAVE-SERVER describes them.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export interface RdsWhen {
  date_from?: string;
  date_to?: string;
}

export interface RdsNameFrame {
  enabled: boolean;
  text: string;
  seconds: number;
  align: "left" | "center" | "right";
}

export interface RdsRotation extends RdsWhen {
  text: string;
  by: "time" | "count";
  amount: number;
  every: number;
  enabled: boolean;
  from?: string;
  to?: string;
}

export interface RdsSlot extends RdsWhen {
  name: string;
  enabled: boolean;
  days: number[];
  from: string;
  to: string;
  priority: number;
  ps: RdsNameFrame[];
  radiotext: RdsRotation[];
  sources: string[];
  pty?: number;
  tp?: boolean;
  ta?: boolean;
}

export interface RdsInterrupt extends RdsWhen {
  enabled: boolean;
  from: string;
  to: string;
  days: number[];
  ps?: string;
  radiotext?: string;
}

export interface RdsSource {
  id: string;
  enabled: boolean;
  type: "mqtt" | "http" | "webhook" | "icy" | "file";
  priority: number;
  url?: string;
  topic?: string;
  file?: string;
  field?: string;
  ps_template?: string;
  rt_template?: string;
  refresh_s: number;
  max_age_s: number;
  fallback?: string;
  blocked: string[];
}

export type RdsPart = "ps" | "radiotext" | "sources" | "interrupts" | "slots" | "replace" | "clock" | "frequency";

/** The programme of one node, read and written whole. Nothing is sent while `enabled` is false. */
export interface RdsProgramme {
  enabled: boolean;
  off: RdsPart[];
  settings: string;
  radiotext: RdsRotation[];
  ps: RdsNameFrame[];
  frequency_mhz: number | null;
  slots: RdsSlot[];
  override: { slot: string; until_ms: number } | null;
  language: "en" | "es" | "de" | "fr" | "it" | "ja" | "zh" | "pt-PT";
  sources: RdsSource[];
  interrupts: RdsInterrupt[];
  text_case: "keep" | "title" | "upper";
  replace: { find: string; with: string }[];
  delay_s: number;
}

export interface RdsSourceStatus {
  id: string;
  age_s: number | null;
  error: string | null;
  blocked: boolean;
}

export interface RdsLive {
  programme: RdsProgramme;
  slot: string | null;
  next: { at_ms: number; slot: string } | null;
  conflicts: string[][];
  turn: { index: number; left_s: number; left_count: number | null } | null;
  clock_ok: boolean;
  sent_ms: number | null;
  ps: string[] | null;
  radiotext: string | null;
  sources: RdsSourceStatus[];
}

export interface RdsPreview {
  slot: string | null;
  ps: string[] | null;
  radiotext: string | null;
  settings: string;
}

export interface RdsSourceValue {
  artist?: string;
  title?: string;
  text?: string;
}

/** What a source gives when it is tried: `ok` false comes with `error`. */
export interface RdsSourceTestResult {
  ok: boolean;
  error?: string;
  value?: Required<RdsSourceValue>;
  ps: string[] | null;
  radiotext: string | null;
}
