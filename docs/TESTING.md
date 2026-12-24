# Tests

```bash
python -m unittest discover -s tests
npm ci && npm run typecheck && npm test
```

The tests run against stand-in servers on the loopback. With `NEXUSWAVE_SERVER_DIR` set to a built NEXUSWAVE-SERVER (CI uses its current `main`), they also run against that server: every route of its contract needs a call in both clients, and a node of the SDK talks to it over HTTP and over a stand-in MQTT broker (`tests/broker.py`). No real broker or node is tried. `tests/test_docs.py` checks that every public call of the Python client is in [API.md](API.md), and every one of the TypeScript client too.
