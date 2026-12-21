"""NEXUSWAVE-SDK - Python client.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from nexuswave_sdk.client import NexuswaveClient, NexuswaveError
from nexuswave_sdk.envelope import CHANNELS, SCHEMA_VERSION, make_envelope

__all__ = ["CHANNELS", "NexuswaveClient", "NexuswaveError", "SCHEMA_VERSION", "make_envelope"]
__version__ = "0.0.1"
