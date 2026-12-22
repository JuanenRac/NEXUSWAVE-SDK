// NEXUSWAVE-SDK - example: print the audio chain status of every node.
// Usage: npx tsx examples/chain.ts http://127.0.0.1:8080
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import { NexuswaveClient } from "../src/index";

const client = new NexuswaveClient(process.argv[2] ?? "http://127.0.0.1:8080");
const status = await client.chain();
console.log(status.simulated ? "simulated values" : "values from the nodes");
for (const node of status.nodes) {
  const { rtp, peak_limiter: limiter, rds } = node;
  console.log(
    `${node.node_id}: ${node.level_dbfs.toFixed(1)} dBFS, drift ${node.clock_drift_ppm.toFixed(1)} ppm, ` +
      `rtp ${rtp.received}/${rtp.lost}/${rtp.reordered}, limiter ${limiter.enabled ? "on" : "off"}${limiter.active ? " (active)" : ""}, RDS ${rds.pi} "${rds.ps}"`,
  );
}
