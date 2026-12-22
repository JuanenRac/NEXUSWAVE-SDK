"""NEXUSWAVE-SDK - example: print the audio chain status of every node.

Usage: python examples/chain.py http://127.0.0.1:8080

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from nexuswave_sdk import NexuswaveClient


def main(argv: list[str]) -> int:
    client = NexuswaveClient(argv[1] if len(argv) > 1 else "http://127.0.0.1:8080")
    status = client.chain()
    print("simulated values" if status["simulated"] else "values from the nodes")
    for node in status["nodes"]:
        rtp, limiter, rds = node["rtp"], node["peak_limiter"], node["rds"]
        print(
            f"{node['node_id']}: {node['level_dbfs']:.1f} dBFS, drift {node['clock_drift_ppm']:+.1f} ppm, "
            f"rtp {rtp['received']}/{rtp['lost']}/{rtp['reordered']}, "
            f"limiter {'on' if limiter['enabled'] else 'off'}{' (active)' if limiter['active'] else ''}, "
            f"RDS {rds['pi']} {rds['ps']!r}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
