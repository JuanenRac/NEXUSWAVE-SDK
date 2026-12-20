// NEXUSWAVE-SDK - TypeScript client of the NEXUSWAVE server API.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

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
    if (!response.ok) throw new Error(`NEXUSWAVE request failed with status ${response.status}`);
    return response.json();
  }

  async info(): Promise<{ name: string; version: string }> {
    return (await this.request("/api/v1/info")) as { name: string; version: string };
  }

  async nodes(): Promise<NodeState[]> {
    return ((await this.request("/api/v1/nodes")) as { nodes: NodeState[] }).nodes;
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
