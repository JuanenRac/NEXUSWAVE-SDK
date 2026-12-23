# Installation

Neither client is published to a registry; take them from the repository.

```bash
git clone https://github.com/JuanenRac/NEXUSWAVE-SDK
cd NEXUSWAVE-SDK
python -m pip install .          # Python 3.11 or newer, no dependencies
npm ci && npm run build          # TypeScript, Node.js 22 or newer
```

Examples are in `examples/`.
