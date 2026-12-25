// NEXUSWAVE-SDK - traffic messages (TMC) and emergency warnings (EWS) of RDS: the types of NEXUSWAVE-SERVER. Both are off
// from the factory. Nothing of them has been checked against a receiver.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

export interface RdsAlertSwitches {
  tmc?: boolean;
  ews?: boolean;
  /** An operator may start an alarm or a test too; off from the factory. */
  operator_start?: boolean;
}

export interface RdsWarning {
  sequence: number;
  node_id: string;
  state: "test" | "alarm";
  start_ms: number;
  /** Absent while the server holds it as on. */
  end_ms?: number;
  end_reason?: "ended" | "expired" | "refused" | "replaced";
  /** Its time limit in seconds; 0: none. */
  max_s: number;
  by: string;
  ended_by?: string;
  /** The node acknowledged the order that started it. */
  answered: boolean;
  /** True: the node is a simulated one; nothing was on air. */
  simulated: boolean;
}

export interface RdsAlerts {
  tmc: boolean;
  ews: boolean;
  operator_start: boolean;
  kept: boolean;
  /** The warnings that are on, newest first. */
  active: RdsWarning[];
}
