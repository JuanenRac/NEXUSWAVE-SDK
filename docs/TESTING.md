# Tests

```bash
python -m unittest discover -s tests
npm ci && npm run typecheck && npm test
```

The tests run against stand-in servers on the loopback. `tests/test_docs.py` checks that every public call of the Python client is in [API.md](API.md), and every one of the TypeScript client too.
