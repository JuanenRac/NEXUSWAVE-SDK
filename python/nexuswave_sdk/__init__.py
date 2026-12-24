"""NEXUSWAVE-SDK - Python client.

Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.
"""
from nexuswave_sdk.chain import read_chain, valid_chain_node
from nexuswave_sdk.client import NexuswaveClient, NexuswaveError
from nexuswave_sdk.envelope import CHANNELS, SCHEMA_VERSION, make_envelope
from nexuswave_sdk.node import (
    COMMAND_NAMES,
    Command,
    NexuswaveNode,
    chain_topic,
    command_topic,
    parse_command,
    topic,
)

__all__ = [
    "CHANNELS", "COMMAND_NAMES", "Command", "NexuswaveClient", "NexuswaveError", "NexuswaveNode", "SCHEMA_VERSION", "chain_topic",
    "command_topic", "make_envelope", "parse_command", "read_chain", "topic", "valid_chain_node",
]
__version__ = "0.0.4"
