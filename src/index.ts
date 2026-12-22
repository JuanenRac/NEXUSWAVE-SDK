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

/** The part of a WebSocket that `events()` uses; the second argument is the one of Node.js, which carries headers. */
export type EventSocketFactory = (url: string, init?: { headers: Record<string, string> }) => WebSocket;

const openSocket: EventSocketFactory = (url, init) => {
  if (init === undefined) return new WebSocket(url);
  // A browser takes a list of protocols here and has no way to send a header.
  if ("window" in globalThis) throw new Error("a browser cannot send the read token on a WebSocket");
  return new WebSocket(url, init as unknown as string[]);
};

export class NexuswaveClient {
  // Private fields: the token does not show when the client is printed or turned into JSON.
  readonly #readToken: string | null;

  /**
   * `timeoutMs` bounds each request (default 5 s, as in the Python client); the address must be http or https.
   * `readToken` is the NEXUSWAVE_READ_TOKEN of the server, if it has one: it is only kept in memory and sent as a bearer header.
   */
  constructor(
    private readonly baseUrl: string,
    private readonly ingestToken: string | null = null,
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs: number = 5000,
    readToken: string | null = null,
  ) {
    if (!["http:", "https:"].includes(new URL(baseUrl).protocol)) throw new Error("the server address must be http or https");
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("the timeout must be a positive number of milliseconds");
    // The value is never put in the message: errors end up in logs.
    if (readToken && !/^[\x21-\x7e]+$/.test(readToken)) throw new Error("the read token must be printable ASCII without spaces");
    this.#readToken = readToken || null;
  }

  private readHeaders(): { headers: Record<string, string> } | undefined {
    return this.#readToken === null ? undefined : { headers: { authorization: `Bearer ${this.#readToken}` } };
  }

  private async request(path: string, init?: RequestInit): Promise<unknown> {
    const response = await this.fetcher(new URL(path, this.baseUrl), { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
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
    return (await this.request("/api/v1/info", this.readHeaders())) as { name: string; version: string };
  }

  async nodes(): Promise<NodeState[]> {
    return ((await this.request("/api/v1/nodes", this.readHeaders())) as { nodes: NodeState[] }).nodes;
  }

  /** Status of the audio chain; the nodes that do not follow the contract are left out. */
  async chain(): Promise<ChainStatus> {
    return readChain(await this.request("/api/v1/chain", this.readHeaders()));
  }

  /**
   * Opens the event socket and calls `onNodes` with every node list that the server sends. The caller closes the returned
   * socket, and can listen on it for "error" and "close": the server cuts a connection without the read token it asks for.
   * With a token this needs Node.js; a browser cannot send it.
   */
  events(onNodes: (nodes: NodeState[]) => void, open: EventSocketFactory = openSocket): WebSocket {
    const url = new URL("/api/v1/events", this.baseUrl);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = open(url.href, this.readHeaders());
    socket.addEventListener("message", (event) => {
      let nodes: unknown;
      try {
        nodes = (JSON.parse(String(event.data)) as { nodes?: unknown } | null)?.nodes;
      } catch {
        return;
      }
      if (Array.isArray(nodes)) onNodes(nodes as NodeState[]);
    });
    return socket;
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
