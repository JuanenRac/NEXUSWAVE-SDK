"""NEXUSWAVE-SDK - every public call of both clients is in the documentation.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))

from nexuswave_sdk import NexuswaveClient

DOCUMENT = (ROOT / "docs" / "API.md").read_text(encoding="utf-8")


class DocumentationTest(unittest.TestCase):
    def test_every_call_of_the_python_client(self):
        calls = [name for name, value in vars(NexuswaveClient).items() if callable(value) and not name.startswith("_")]
        self.assertGreater(len(calls), 25)
        for name in calls:
            with self.subTest(name):
                self.assertIn(f"`{name}`", DOCUMENT)

    def test_every_call_of_the_typescript_client(self):
        source = (ROOT / "src" / "index.ts").read_text(encoding="utf-8").split("export class NexuswaveClient", 1)[1]
        calls = re.findall(r"^  (?:async )?([a-zA-Z]+)\([^\n]*\)[^\n]*\{$", source, re.MULTILINE)
        calls = [name for name in calls if name not in ("constructor", "readHeaders", "if")]
        private = set(re.findall(r"^  private (?:async )?([a-zA-Z]+)", source, re.MULTILINE))
        self.assertGreater(len(calls), 25)
        for name in set(calls) - private:
            with self.subTest(name):
                self.assertIn(f"`{name}`", DOCUMENT)


if __name__ == "__main__":
    unittest.main()
