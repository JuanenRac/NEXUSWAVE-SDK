"""NEXUSWAVE-SDK - tests of the strict reading of the chain status, against a stand-in server.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import copy
import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
from nexuswave_sdk import NexuswaveClient, NexuswaveError
from nexuswave_sdk.chain import read_chain, valid_chain_node

CASES = json.loads((ROOT / "tests" / "chain_cases.json").read_text(encoding="utf-8"))
GOOD = CASES["valid_node"]


def serve(status, body):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            data = json.dumps(body).encode()
            self.send_response(status if self.path == "/api/v1/chain" else 404)
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class ChainTest(unittest.TestCase):
    def test_valid_node_is_accepted(self):
        self.assertTrue(valid_chain_node(GOOD))
        self.assertTrue(valid_chain_node({**GOOD, "level_dbfs": 0, "rds": {"pi": "0000", "ps": ""}}))

    def test_every_bad_variant_is_discarded(self):
        for patch in CASES["bad_patches"]:
            node = copy.deepcopy(GOOD)
            node.update(patch["set"])
            self.assertFalse(valid_chain_node(node), patch["name"])
        for key in GOOD:
            node = {name: value for name, value in GOOD.items() if name != key}
            self.assertFalse(valid_chain_node(node), f"missing {key}")
        self.assertFalse(valid_chain_node("node"))
        self.assertFalse(valid_chain_node(None))

    def test_non_finite_numbers_are_discarded(self):
        self.assertFalse(valid_chain_node({**GOOD, "level_dbfs": float("-inf")}))
        self.assertFalse(valid_chain_node({**GOOD, "clock_drift_ppm": float("nan")}))

    def test_only_the_nodes_that_follow_the_contract_are_kept(self):
        status = read_chain({"simulated": True, "nodes": [GOOD, {**GOOD, "extra": 1}, 5, {**GOOD, "node_id": "b"}]})
        self.assertEqual([node["node_id"] for node in status["nodes"]], ["ip-mpx-1", "b"])
        self.assertTrue(status["simulated"])

    def test_an_answer_that_is_not_a_chain_status_is_refused(self):
        for body in (None, [], {"nodes": []}, {"simulated": 1, "nodes": []}, {"simulated": False, "nodes": {}},
                     {"simulated": False, "nodes": [], "extra": 1}):
            with self.assertRaises(ValueError):
                read_chain(body)

    def test_client_reads_the_chain_from_a_server(self):
        server = serve(200, {"simulated": True, "nodes": [GOOD, {"node_id": "broken"}]})
        try:
            status = NexuswaveClient(f"http://127.0.0.1:{server.server_port}").chain()
            self.assertEqual(status, {"simulated": True, "nodes": [GOOD]})
        finally:
            server.shutdown()
            server.server_close()

    def test_client_keeps_the_error_of_the_server(self):
        server = serve(503, {"error": "down"})
        try:
            with self.assertRaises(NexuswaveError) as caught:
                NexuswaveClient(f"http://127.0.0.1:{server.server_port}").chain()
            self.assertEqual((caught.exception.status, caught.exception.code), (503, "down"))
        finally:
            server.shutdown()
            server.server_close()

    def test_client_refuses_an_answer_that_is_not_a_chain_status(self):
        server = serve(200, {"nodes": []})
        try:
            with self.assertRaises(ValueError):
                NexuswaveClient(f"http://127.0.0.1:{server.server_port}").chain()
        finally:
            server.shutdown()
            server.server_close()


class MetersTest(unittest.TestCase):
    def test_a_node_with_meters_and_the_simulated_mark_is_taken_as_it_is(self):
        full = {**GOOD, "simulated": True, "meters": CASES["meters"]}
        self.assertTrue(valid_chain_node(full))
        self.assertEqual(read_chain({"simulated": True, "nodes": [full]})["nodes"], [full])


if __name__ == "__main__":
    unittest.main()
