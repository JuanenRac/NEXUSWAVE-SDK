// NEXUSWAVE-SDK - TypeScript client of the NEXUSWAVE server API.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import { readChain, type ChainStatus } from "./chain";

export { readChain, validChainNode, type ChainNode, type ChainStatus } from "./chain";
export { CHANNELS, SCHEMA_VERSION, makeEnvelope, type Envelope } from "./envelope";

/** The server answered with an error: the HTTP status and the error code it gave. */
export class NexuswaveError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(`NEXUSWAVE request failed with status ${status} (${code})`);
    this.name = "NexuswaveError";
  }
}

export interface NodeState {
  node_id: string;
  last_seen_ms: number;
  last_message: string;
  online: boolean;
}

export class NexuswaveClient {
  constructor(private readonly baseUrl: string, private readonly ingestToken: string | null = null, private readonly fetcher: typeof fetch = fetch) {}

  private async request(path: string, init?: RequestInit): Promise<unknown> {
    const response = await this.fetcher(new URL(path, this.baseUrl), init);
    if (!response.ok) {
      let code = "unknown";
      try {
        const found = ((await response.json()) as { error?: unknown }).error;
        if (typeof found === "string") code = found;
      } catch {
        // the body is not JSON: the status is all there is
      }
      throw new NexuswaveError(response.status, code);
    }
    return response.json();
  }

  async info(): Promise<{ name: string; version: string }> {
    return (await this.request("/api/v1/info")) as { name: string; version: string };
  }

  async nodes(): Promise<NodeState[]> {
    return ((await this.request("/api/v1/nodes")) as { nodes: NodeState[] }).nodes;
  }

  /** Status of the audio chain; the nodes that do not follow the contract are left out. */
  async chain(): Promise<ChainStatus> {
    return readChain(await this.request("/api/v1/chain"));
  }

  async send(message: Record<string, unknown>): Promise<void> {
    if (this.ingestToken === null) throw new Error("an ingest token is needed to send messages");
    await this.request("/api/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.ingestToken}` },
      body: JSON.stringify(message),
    });
  }
}
