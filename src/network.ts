// NEXUSWAVE-SDK - the readings of the audio that arrives over the network: the types of NEXUSWAVE-SERVER. Two network paths
// have not been tried with real equipment.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

/** Only the metrics the node reported are there: a missing one does not apply. */
export interface NetworkMetrics {
  /** How far the audio is from its playout time, in microseconds (positive: late). */
  sync_error_us?: number;
  /** 1 when the path brought a packet lately, 0 when it is silent. */
  path_a_up?: number;
  path_b_up?: number;
  path_a_missed?: number;
  path_b_missed?: number;
  /** How long the slower path last arrived after the faster one, in milliseconds. */
  path_differential_ms?: number;
}

export interface NetworkNode {
  node_id: string;
  updated_ms: number;
  /** True: the readings were not measured. */
  simulated: boolean;
  /** One of the two paths brings nothing. */
  path_down: boolean;
  metrics: NetworkMetrics;
}

export interface NetworkStatus {
  /** Whether the server raises the alarm `network_path_down`; on from the factory. */
  path_alarm: boolean;
  nodes: NetworkNode[];
}
