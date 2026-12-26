// NEXUSWAVE-SDK - TypeScript client of the NEXUSWAVE server API.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>. GPL-3.0-or-later.

import { readChain, type ChainStatus } from "./chain";
import type { EmissionLog, EmissionSettings } from "./emission";
import type { PairingCode, PairingFacts, PairingSettings, PairingSwitches } from "./pairing";
import type { RdsAlerts, RdsAlertSwitches } from "./warnings";
import type { NetworkStatus } from "./network";
import type { NoticeChange, NoticeChannel, NoticeChannels, NoticeDelivery, NoticeReport, NoticeResult } from "./notices";
import type { HistoryData, HistoryIndex, HistorySettings } from "./history";
import type { PowerLimited, PowerSchedule, PowerStatus } from "./power";
import type { RdsLive, RdsPreview, RdsProgramme, RdsSource, RdsSourceTestResult, RdsSourceValue } from "./rds";

export { readChain, validChainNode, type ChainMeters, type ChainNode, type ChainStatus, type ChannelLevel } from "./chain";
export type { HistoryData, HistoryIndex, HistoryKind, HistoryPoint, HistorySeries, HistorySeriesInfo, HistorySettings } from "./history";
export type { EmissionEntry, EmissionLog, EmissionSettings, Silence } from "./emission";
export type { PairingCode, PairingFacts, PairingSettings, PairingSwitches } from "./pairing";
export type { RdsAlerts, RdsAlertSwitches, RdsWarning } from "./warnings";
export type { NetworkMetrics, NetworkNode, NetworkStatus } from "./network";
export type { EmailChannel, MailSecurity, NoticeChange, NoticeChannel, NoticeChannels, NoticeDelivery, NoticeReport, NoticeResult, TelegramChannel } from "./notices";
export type { PowerHold, PowerLimited, PowerNodeReport, PowerOrder, PowerReason, PowerSchedule, PowerSlot, PowerStatus } from "./power";
export type {
  RdsInterrupt, RdsLive, RdsNameFrame, RdsPart, RdsPreview, RdsProgramme, RdsRotation, RdsSlot, RdsSource, RdsSourceStatus,
  RdsSourceTestResult, RdsSourceValue,
} from "./rds";
export { CHANNELS, SCHEMA_VERSION, makeEnvelope, type Envelope } from "./envelope";
export * from "./node";

/** The server answered with an error: the HTTP status and the error code it gave. */
export class NexuswaveError extends Error {
  /** `retryAfterS` is the `Retry-After` of the answer, when the server sent one: seconds to wait before trying again. */
  constructor(readonly status: number, readonly code: string, readonly retryAfterS?: number) {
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

export type Role = "admin" | "technician" | "operator" | "observer";
export type Component = "server" | "studio";

export interface Account {
  name: string;
  role: Role;
  totp: boolean;
}

export type Severity = "info" | "warning" | "critical";

export interface AlarmState {
  node_id: string;
  code: string;
  severity: Severity;
  message?: string;
  acknowledged: boolean;
  acknowledged_by?: string;
  since_ms: number;
  updated_ms: number;
  /** With a language asked for: the title of a code the server has words for, and what to do about it. */
  title?: string;
  action?: string;
}

/** The languages the server can say the alarms in. */
export type AlarmLanguage = "en" | "es" | "de" | "fr" | "it" | "ja" | "zh" | "pt";

export interface AlarmSettings {
  /** The language of the messages for a client that asks for none; null, as from the factory, leaves them as written. */
  message_language: AlarmLanguage | null;
}

export interface AlarmHistoryEntry {
  /** With a language asked for: the title of a code the server has words for. */
  title?: string;
  node_id: string;
  code: string;
  severity: Severity;
  kind: "raised" | "acknowledged" | "cleared";
  at_ms: number;
  actor?: string;
}

/** The only orders there are; `transmitter.start` switches RF on. `rds.apply` is sent with `sendRds`. */
export type CommandName = "identify" | "restart" | "transmitter.start" | "transmitter.stop" | "rds.apply" | "transmitter.power.set";

export interface CommandState {
  request_id: string;
  node_id: string;
  name: CommandName;
  status: "sent" | "acknowledged" | "done" | "rejected" | "failed" | "timed_out";
  sent_ms: number;
  updated_ms: number;
  expires_ms: number;
  actor: string;
  reason?: string;
}

export type LegName = "main" | "backup";

export interface RedundancyLeg {
  leg: LegName;
  health: "ok" | "degraded" | "failed" | "unknown";
  usable: boolean;
  reasons: string[];
}

/** A main and backup chain: which leg is selected. Selecting a leg never switches RF on. */
export interface RedundancyStatus {
  chain_id: string;
  active: LegName;
  mode: "automatic" | "manual";
  locks: ("flapping" | "split_brain")[];
  term: number;
  time_ms: number;
  last_switch_ms?: number;
  legs: RedundancyLeg[];
}

export interface RedundancyEvent {
  chain_id: string;
  sequence: number;
  time_ms: number;
  kind: "leg_health" | "switch" | "override_set" | "override_released" | "locked" | "unlocked" | "no_usable_standby";
  reason: string;
  leg?: LegName;
  by?: string;
}

/** A source and a profile, by their ids in the schedule. */
export interface AutomationChoice {
  source: string;
  profile: string;
}

export type AutomationReason = "default" | "schedule" | "silence" | "manual";

export interface AutomationOverride extends AutomationChoice {
  by: string;
  since_ms: number;
  until_ms?: number;
}

/** With automation off, `available` is false and only `simulated` comes with it. */
export interface AutomationState extends Partial<AutomationChoice> {
  available: boolean;
  simulated: boolean;
  time_ms?: number;
  local_time?: string;
  time_zone?: string;
  reason?: AutomationReason;
  entry_id?: string;
  mode?: "automatic" | "manual";
  silence_fallback?: boolean;
  override?: AutomationOverride;
}

export interface AutomationItem {
  id: string;
  name: string;
}

/** A weekly entry has `days`, a dated one has `date`. An `end` earlier than `start` is on the next day. */
export interface AutomationEntry extends AutomationChoice {
  id: string;
  name: string;
  days?: ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[];
  date?: string;
  start: string;
  end: string;
}

export interface AutomationSchedule {
  revision: number;
  time_zone: string;
  sources: AutomationItem[];
  profiles: AutomationItem[];
  default: AutomationChoice;
  entries: AutomationEntry[];
  silence: { enabled: boolean; threshold_dbfs: number; after_ms: number; recover_after_ms: number; fallback_source: string };
}

export interface AutomationEvent extends AutomationChoice {
  sequence: number;
  time_ms: number;
  kind:
    | "change" | "override_set" | "override_released" | "override_expired" | "silence_fallback" | "silence_recovered"
    | "schedule_saved";
  reason: AutomationReason;
  entry_id?: string;
  by?: string;
}

/** The time allowed to the calls that move a whole package or derive a key. */
const SLOW_MS = 120_000;

interface Call {
  method?: string;
  token?: string | null;
  body?: unknown;
  /** A body sent as it is, as application/octet-stream. */
  raw?: Uint8Array<ArrayBuffer>;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export class NexuswaveClient {
  // Private fields: the tokens do not show when the client is printed or turned into JSON.
  readonly #readToken: string | null;
  readonly #adminToken: string | null;
  #session: string | null = null;

  /**
   * `timeoutMs` bounds each request (default 5 s, as in the Python client); the address must be http or https.
   * `readToken` is the NEXUSWAVE_READ_TOKEN of the server, if it has one, and `adminToken` its NEXUSWAVE_ADMIN_TOKEN, for the
   * routes of an administrator without signing in: both are only kept in memory and sent as a bearer header.
   */
  constructor(
    private readonly baseUrl: string,
    private readonly ingestToken: string | null = null,
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs: number = 5000,
    readToken: string | null = null,
    adminToken: string | null = null,
  ) {
    if (!["http:", "https:"].includes(new URL(baseUrl).protocol)) throw new Error("the server address must be http or https");
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("the timeout must be a positive number of milliseconds");
    // The value is never put in the message: errors end up in logs.
    if (readToken && !/^[\x21-\x7e]+$/.test(readToken)) throw new Error("the read token must be printable ASCII without spaces");
    if (adminToken && !/^[\x21-\x7e]+$/.test(adminToken)) throw new Error("the administrator token must be printable ASCII without spaces");
    this.#readToken = readToken || null;
    this.#adminToken = adminToken || null;
  }

  private readHeaders(): { headers: Record<string, string> } | undefined {
    // A session serves to read as well as the read token does.
    const token = this.#readToken ?? this.#session;
    return token === null ? undefined : { headers: { authorization: `Bearer ${token}` } };
  }

  private async request(path: string, init?: RequestInit): Promise<unknown> {
    const response = await this.fetcher(new URL(path, this.baseUrl), { signal: AbortSignal.timeout(this.timeoutMs), ...init });
    if (!response.ok) {
      let code = "unknown";
      try {
        const found = ((await response.json()) as { error?: unknown }).error;
        if (typeof found === "string") code = found;
      } catch {
        // the body is not JSON: the status is all there is
      }
      const wait = Number(response.headers?.get("retry-after") ?? "");
      throw new NexuswaveError(response.status, code, Number.isInteger(wait) && wait > 0 ? wait : undefined);
    }
    return response.json();
  }

  /** `{ status: "ok" }` while the server is up; it never asks for a token and none is sent. */
  async health(): Promise<{ status: string }> {
    return (await this.request("/healthz", { redirect: "error" })) as { status: string };
  }

  async info(): Promise<{ name: string; version: string }> {
    return (await this.request("/api/v1/info", this.readHeaders())) as { name: string; version: string };
  }

  async nodes(): Promise<NodeState[]> {
    return ((await this.request("/api/v1/nodes", this.readHeaders())) as { nodes: NodeState[] }).nodes;
  }

  /** Status of the audio chain; the nodes that do not follow the contract are left out. */
  async chain(options: { meters?: boolean } = {}): Promise<ChainStatus> {
    // A server older than the meters ignores the query and answers without them.
    return readChain(await this.request(`/api/v1/chain${options.meters ? "?detail=meters" : ""}`, this.readHeaders()));
  }

  /** The series of readings the server keeps, one per node, kind and metric; `retention_hours` is 0 when it keeps none. */
  async history(): Promise<HistoryIndex> {
    return (await this.request("/api/v1/history", this.readHeaders())) as HistoryIndex;
  }

  /**
   * The readings of one node between two moments of the clock of the server (milliseconds since 1970; the last hour when
   * absent), at most `maxPoints` for each series. The server answers "not_found" for a node it keeps nothing of.
   */
  async nodeHistory(nodeId: string, range: { fromMs?: number; toMs?: number; maxPoints?: number } = {}): Promise<HistoryData> {
    const query = new URLSearchParams();
    if (range.fromMs !== undefined) query.set("from_ms", String(range.fromMs));
    if (range.toMs !== undefined) query.set("to_ms", String(range.toMs));
    if (range.maxPoints !== undefined) query.set("max_points", String(range.maxPoints));
    const text = query.toString();
    const path = `/api/v1/history/${encodeURIComponent(nodeId)}${text === "" ? "" : `?${text}`}`;
    return (await this.request(path, this.readHeaders())) as HistoryData;
  }

  /** How long the readings are kept and how long they can be kept. */
  async historySettings(): Promise<HistorySettings> {
    return (await this.request("/api/v1/history-settings", this.readHeaders())) as HistorySettings;
  }

  /** Administrator or technician. Fewer hours drop the older readings; more than `max_hours` is refused ("rejected"). */
  saveHistorySettings(retentionHours: number): Promise<HistorySettings> {
    return this.admin("/history-settings", { method: "PUT", body: { retention_hours: retentionHours } }) as Promise<HistorySettings>;
  }

  /** What was selected on air, period by period. */
  async emission(range: { fromMs?: number; toMs?: number; limit?: number } = {}): Promise<EmissionLog> {
    const query = new URLSearchParams();
    if (range.fromMs !== undefined) query.set("from_ms", String(range.fromMs));
    if (range.toMs !== undefined) query.set("to_ms", String(range.toMs));
    if (range.limit !== undefined) query.set("limit", String(range.limit));
    const text = query.toString();
    return (await this.request(`/api/v1/emission${text === "" ? "" : `?${text}`}`, this.readHeaders())) as EmissionLog;
  }

  /** Whether the silences the nodes report are recorded. Read like the node list. */
  async emissionSettings(): Promise<EmissionSettings> {
    return (await this.request("/api/v1/emission/settings", this.readHeaders())) as EmissionSettings;
  }

  /** Switch the recording of silences on or off; administrator or technician. */
  saveEmissionSettings(silenceLog: boolean): Promise<EmissionSettings> {
    return this.admin("/emission/settings", { method: "PUT", body: { silence_log: silenceLog } }) as Promise<EmissionSettings>;
  }

  // Power of a transmitter. With `send` on, the level of the timetable goes to the node; nothing here switches RF on.

  /**
   * One power setpoint by hand, in watts; administrator or technician. The node applies its own maximum: follow the order with
   * `commands`. Refused with the code `timetable` when the timetable of the node sends its power, and with `fault`, `interlock`
   * or `mute` while the node is held (then only 0 W is taken).
   */
  setPower(nodeId: string, powerW: number, options: { timeoutMs?: number } = {}): Promise<CommandState & { limited?: PowerLimited }> {
    const body = { power_w: powerW, ...(options.timeoutMs === undefined ? {} : { timeout_ms: options.timeoutMs }) };
    return this.admin(`/nodes/${encodeURIComponent(nodeId)}/power`, { method: "POST", body }) as Promise<CommandState & { limited?: PowerLimited }>;
  }

  async powerSchedule(nodeId: string): Promise<PowerStatus> {
    return (await this.request(`/api/v1/nodes/${encodeURIComponent(nodeId)}/power-schedule`, this.readHeaders())) as PowerStatus;
  }

  /** Replace the whole timetable; administrator or technician. */
  savePowerSchedule(nodeId: string, schedule: PowerSchedule): Promise<PowerStatus> {
    return this.admin(`/nodes/${encodeURIComponent(nodeId)}/power-schedule`, { method: "PUT", body: schedule }) as Promise<PowerStatus>;
  }

  // Live texts of the RDS of a node. Signed in or with the administrator token: the addresses of the sources are part of them.

  /** The programme of a node and what it gives now; administrator, technician or operator. */
  rdsLive(nodeId: string): Promise<RdsLive> {
    return this.admin(`/nodes/${encodeURIComponent(nodeId)}/rds-live`) as Promise<RdsLive>;
  }

  /** Replace the whole programme; administrator or technician. */
  saveRdsLive(nodeId: string, programme: RdsProgramme): Promise<RdsLive> {
    return this.admin(`/nodes/${encodeURIComponent(nodeId)}/rds-live`, { method: "PUT", body: programme }) as Promise<RdsLive>;
  }

  /** What the programme would give at another moment, without saving it or sending it; administrator or technician. */
  previewRdsLive(programme: RdsProgramme, atMs: number): Promise<RdsPreview> {
    return this.admin("/rds-live/preview", { method: "POST", body: { programme, at_ms: atMs } }) as Promise<RdsPreview>;
  }

  /** Read a source once; administrator or technician. */
  testRdsSource(source: RdsSource, settings?: string): Promise<RdsSourceTestResult> {
    const body = { source, ...(settings === undefined ? {} : { settings }) };
    return this.admin("/rds-sources/test", { method: "POST", body, timeoutMs: 30_000 }) as Promise<RdsSourceTestResult>;
  }

  /** Bring a text to a `webhook` source; administrator, technician or operator. */
  async pushRdsSourceValue(nodeId: string, sourceId: string, value: RdsSourceValue): Promise<void> {
    const path = `/nodes/${encodeURIComponent(nodeId)}/rds-live/sources/${encodeURIComponent(sourceId)}/value`;
    await this.admin(path, { method: "POST", body: value });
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

  // Accounts: the server needs a data folder for them. The routes of the own account need a signed in session; those of an
  // administrator take the session or, without one, the administrator token.

  private call(path: string, call: Call): Promise<unknown> {
    const headers: Record<string, string> = { ...call.headers };
    if (call.token) headers.authorization = `Bearer ${call.token}`;
    if (call.raw !== undefined) headers["content-type"] = "application/octet-stream";
    if (call.body !== undefined) headers["content-type"] = "application/json";
    return this.request("/api/v1" + path, {
      method: call.method ?? "GET",
      headers,
      body: call.raw ?? (call.body === undefined ? undefined : JSON.stringify(call.body)),
      // A redirection must not carry a password or a token to another address.
      redirect: "error",
      signal: AbortSignal.timeout(Math.max(this.timeoutMs, call.timeoutMs ?? 0)),
    });
  }

  private own(path: string, call: Call = {}): Promise<unknown> {
    return this.call(path, { ...call, token: this.#session });
  }

  private admin(path: string, call: Call = {}): Promise<unknown> {
    return this.call(path, { ...call, token: this.#session ?? this.#adminToken });
  }

  /**
   * Sign in; the session token it answers is kept in memory and used by the later calls of this client. With the second factor
   * on, the server refuses with the code "code_required" until `code` is given.
   */
  async login(name: string, password: string, code?: string): Promise<Account & { token: string }> {
    const body = { name, password, ...(code === undefined ? {} : { code }) };
    const session = (await this.call("/login", { method: "POST", body })) as Account & { token: string };
    this.#session = session.token;
    return session;
  }

  async logout(): Promise<void> {
    await this.own("/logout", { method: "POST", body: {} });
    this.#session = null;
  }

  me(): Promise<Account> {
    return this.own("/me") as Promise<Account>;
  }

  async changePassword(current: string, password: string): Promise<void> {
    await this.own("/me/password", { method: "POST", body: { current, password } });
  }

  /** A new secret for an authenticator application; it counts after `confirmTwoFactor`. */
  setupTwoFactor(password: string): Promise<{ secret: string; uri: string }> {
    return this.own("/me/2fa", { method: "POST", body: { password } }) as Promise<{ secret: string; uri: string }>;
  }

  /** Switch the codes on. Keep what the server answers: what it shows here (`recovery_codes`) is not shown again. */
  confirmTwoFactor(code: string): Promise<{ recovery_codes?: string[] }> {
    return this.own("/me/2fa/confirm", { method: "POST", body: { code } }) as Promise<{ recovery_codes?: string[] }>;
  }

  async disableTwoFactor(password: string): Promise<void> {
    await this.own("/me/2fa/disable", { method: "POST", body: { password } });
  }

  /** New recovery codes of the second factor; the old ones stop working and these are not shown again. */
  renewRecoveryCodes(password: string): Promise<{ recovery_codes: string[] }> {
    return this.own("/me/2fa/recovery", { method: "POST", body: { password } }) as Promise<{ recovery_codes: string[] }>;
  }

  async users(): Promise<(Account & { created: string })[]> {
    return ((await this.admin("/users")) as { users: (Account & { created: string })[] }).users;
  }

  /** The first account has to be an admin. */
  async createUser(name: string, password: string, role: Role): Promise<void> {
    await this.admin("/users", { method: "POST", body: { name, password, role } });
  }

  async changeUser(name: string, changes: { role?: Role; password?: string; resetTwoFactor?: boolean }): Promise<void> {
    const { resetTwoFactor, ...rest } = changes;
    const body = { ...rest, ...(resetTwoFactor === undefined ? {} : { reset_2fa: resetTwoFactor }) };
    await this.admin(`/users/${encodeURIComponent(name)}`, { method: "PATCH", body });
  }

  async deleteUser(name: string): Promise<void> {
    await this.admin(`/users/${encodeURIComponent(name)}`, { method: "DELETE" });
  }

  /** Who did what, newest first. */
  auditLog(limit = 100): Promise<{ persistent: boolean; entries: Record<string, unknown>[] }> {
    return this.admin(`/audit?limit=${limit}`) as Promise<{ persistent: boolean; entries: Record<string, unknown>[] }>;
  }

  /** The encrypted backup of the accounts and the nodes, to keep as it is. */
  backup(passphrase: string): Promise<unknown> {
    return this.admin("/backup", { method: "POST", body: { passphrase }, timeoutMs: SLOW_MS });
  }

  /** Put a backup in place; the server refuses without `confirm` and signs everybody out, this client included. */
  async restore(backup: unknown, passphrase: string, confirm = false): Promise<unknown> {
    const body = { passphrase, backup, ...(confirm ? { confirm: "restore" } : {}) };
    const answer = await this.admin("/restore", { method: "POST", body, timeoutMs: SLOW_MS });
    this.#session = null;
    return answer;
  }

  // The server itself. Looking takes an administrator or a technician; restarting only an administrator.

  /** Version, uptime and machine figures (`system`), and `health`. */
  serverInfo(): Promise<{ system: Record<string, unknown>; health: Record<string, unknown> }> {
    return this.admin("/system") as Promise<{ system: Record<string, unknown>; health: Record<string, unknown> }>;
  }

  /** The last lines of the server, oldest first. */
  serverLogs(limit = 200): Promise<{ lines: Record<string, unknown>[] }> {
    return this.admin(`/system/logs?limit=${limit}`) as Promise<{ lines: Record<string, unknown>[] }>;
  }

  /** A file without secrets, account names or network addresses to hand to whoever helps. */
  diagnostics(): Promise<Record<string, unknown>> {
    return this.admin("/system/diagnostics") as Promise<Record<string, unknown>>;
  }

  /** End the server so that the service manager starts it again. Refused without `confirm` or if it is not allowed. */
  restartServer(confirm = false): Promise<unknown> {
    return this.admin("/system/restart", { method: "POST", body: confirm ? { confirm: "restart" } : {} });
  }

  // Alarms of the nodes and orders to them.

  /**
   * Active alarms, the worst first, and their history, newest first. Read like the node list. With `lang` they carry the
   * titles the server knows and the messages it can say in that language.
   */
  async alarms(options: { lang?: AlarmLanguage } = {}): Promise<{ active: AlarmState[]; history: AlarmHistoryEntry[] }> {
    const path = `/api/v1/alarms${options.lang === undefined ? "" : `?lang=${encodeURIComponent(options.lang)}`}`;
    return (await this.request(path, this.readHeaders())) as { active: AlarmState[]; history: AlarmHistoryEntry[] };
  }

  /** The language of the alarm messages for clients that ask for none. Read like the node list. */
  async alarmSettings(): Promise<AlarmSettings> {
    return (await this.request("/api/v1/alarm-settings", this.readHeaders())) as AlarmSettings;
  }

  /** Administrator or technician; null goes back to the messages as the nodes write them. */
  saveAlarmSettings(messageLanguage: AlarmLanguage | null): Promise<AlarmSettings> {
    return this.admin("/alarm-settings", { method: "PUT", body: { message_language: messageLanguage } }) as Promise<AlarmSettings>;
  }

  // Readings of the audio that arrives over the network.

  /** The last readings of each node and the switch of the path warning. Read like the node list. */
  async network(): Promise<NetworkStatus> {
    return (await this.request("/api/v1/network", this.readHeaders())) as NetworkStatus;
  }

  /** Switch the alarm of one path down on or off; administrator or technician. */
  saveNetworkSettings(pathAlarm: boolean): Promise<NetworkStatus> {
    return this.admin("/network", { method: "PUT", body: { path_alarm: pathAlarm } }) as Promise<NetworkStatus>;
  }

  // Reports by e-mail and Telegram, both off from the factory.

  /** The two channels, without the password and the token; administrator. */
  noticeChannels(): Promise<NoticeChannels> {
    return this.admin("/notices") as Promise<NoticeChannels>;
  }

  /** Change one channel or both; administrator. */
  saveNoticeChannels(change: NoticeChange): Promise<NoticeChannels> {
    return this.admin("/notices", { method: "PUT", body: change }) as Promise<NoticeChannels>;
  }

  /** Send a test by one channel and say how it ended; administrator. At most 30 notices in an hour. */
  async testNotice(channel: NoticeChannel): Promise<NoticeResult> {
    const answer = await this.admin("/notices/test", { method: "POST", body: { channel }, timeoutMs: 30_000 });
    return (answer as { result: NoticeResult }).result;
  }

  /** Send a report by the channels that are on; it takes the ingest token, as `send` does. */
  async sendReport(report: NoticeReport): Promise<NoticeDelivery> {
    if (this.ingestToken === null) throw new Error("an ingest token is needed to send reports");
    return (await this.request("/api/v1/notices/report", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.ingestToken}` },
      body: JSON.stringify(report),
      redirect: "error",
      signal: AbortSignal.timeout(Math.max(this.timeoutMs, 30_000)),
    })) as NoticeDelivery;
  }

  /** Say that an active alarm has been seen; administrator, technician or operator. */
  acknowledgeAlarm(nodeId: string, code: string): Promise<AlarmState> {
    return this.admin("/alarms/acknowledge", { method: "POST", body: { node_id: nodeId, code } }) as Promise<AlarmState>;
  }

  /**
   * Send an order to a node; administrator, technician or operator, except `restart`, which the server refuses an operator
   * (`403 forbidden`). `confirm` is never added by the client: without
   * `confirm: true` the server refuses the order that switches RF on (`transmitter.start`). `timeoutMs` is the time the
   * node has to finish, from 1000 to 600000 (the server takes 30000 without it). Follow the order with `commands`.
   */
  sendCommand(
    nodeId: string,
    name: Exclude<CommandName, "rds.apply" | "transmitter.power.set">,
    options: { arguments?: Record<string, unknown>; confirm?: boolean; timeoutMs?: number } = {},
  ): Promise<CommandState> {
    const body = {
      name,
      ...(options.arguments === undefined ? {} : { arguments: options.arguments }),
      ...(options.confirm === true ? { confirm: true } : {}),
      ...(options.timeoutMs === undefined ? {} : { timeout_ms: options.timeoutMs }),
    };
    return this.admin(`/nodes/${encodeURIComponent(nodeId)}/commands`, { method: "POST", body }) as Promise<CommandState>;
  }

  /**
   * Send the RDS settings of a station to an RDS node; administrator, technician or operator. `settings` is the text of
   * the RDS editor (`nexuswave-rds=1` and `key=value` lines). The node checks it: follow the order with `commands`.
   * Settings that start an emergency alarm or test need `confirm: true`, which the client never adds by itself.
   */
  sendRds(nodeId: string, settings: string, options: { confirm?: boolean; timeoutMs?: number } = {}): Promise<CommandState> {
    const body = {
      settings,
      ...(options.confirm === true ? { confirm: true } : {}),
      ...(options.timeoutMs === undefined ? {} : { timeout_ms: options.timeoutMs }),
    };
    return this.admin(`/nodes/${encodeURIComponent(nodeId)}/rds`, { method: "POST", body }) as Promise<CommandState>;
  }

  // Traffic messages and emergency warnings of RDS, off from the factory; no receiver has been tried.

  /** The server switches of both and the warnings that are on. Read like the node list. */
  async rdsAlerts(): Promise<RdsAlerts> {
    return (await this.request("/api/v1/rds-alerts", this.readHeaders())) as RdsAlerts;
  }

  /** Switch the sending of traffic messages or of warnings on or off; administrator. */
  saveRdsAlerts(switches: RdsAlertSwitches): Promise<RdsAlerts> {
    return this.admin("/rds-alerts", { method: "PUT", body: switches }) as Promise<RdsAlerts>;
  }

  /** End the alarm or test that is on at a node; administrator, technician or operator. */
  endRdsWarning(nodeId: string): Promise<CommandState> {
    return this.admin(`/nodes/${encodeURIComponent(nodeId)}/rds-warning/end`, { method: "POST" }) as Promise<CommandState>;
  }

  // Pairing a phone by QR and discovery on the local network, off from the factory.

  /** The switches and the certificate fingerprint; administrator or technician. */
  pairingSettings(): Promise<PairingSettings> {
    return this.admin("/pairing-settings") as Promise<PairingSettings>;
  }

  /** Switch pairing or discovery on or off; administrator. */
  savePairingSettings(switches: PairingSwitches): Promise<PairingSettings> {
    return this.admin("/pairing-settings", { method: "PUT", body: switches }) as Promise<PairingSettings>;
  }

  /** A code of one use and five minutes for a QR; administrator. */
  pairingCode(origin?: string): Promise<PairingCode> {
    return this.admin("/pairing/code", { method: "POST", body: origin === undefined ? {} : { origin } }) as Promise<PairingCode>;
  }

  /** What a code opens, once; no session is sent. */
  pairingFacts(code: string): Promise<PairingFacts> {
    return this.call(`/pairing/${encodeURIComponent(code)}`, {}) as Promise<PairingFacts>;
  }

  /** The orders sent, newest first, with how each one ended. */
  async commands(): Promise<CommandState[]> {
    return ((await this.admin("/commands")) as { commands: CommandState[] }).commands;
  }

  // Main and backup chains. An order only changes which leg is selected: nothing goes to a transmitter.

  /** The state of each chain; `simulated` says whether it comes from simulated inputs. Read like the node list. */
  async redundancy(): Promise<{ chains: RedundancyStatus[]; simulated: boolean }> {
    return (await this.request("/api/v1/redundancy", this.readHeaders())) as { chains: RedundancyStatus[]; simulated: boolean };
  }

  /** The switching events of a chain with a `sequence` above `after`, oldest first. */
  async redundancyEvents(chainId: string, after = 0): Promise<RedundancyEvent[]> {
    const path = `/api/v1/redundancy/${encodeURIComponent(chainId)}/events${after > 0 ? `?after=${after}` : ""}`;
    return ((await this.request(path, this.readHeaders())) as { events: RedundancyEvent[] }).events;
  }

  /** Select a leg by hand and stop automatic switching; administrator, technician or operator. */
  selectRedundancyLeg(chainId: string, leg: LegName): Promise<RedundancyStatus> {
    return this.admin(`/redundancy/${encodeURIComponent(chainId)}/override`, { method: "POST", body: { leg } }) as Promise<RedundancyStatus>;
  }

  /** End the manual override; the selected leg stays and the waiting times start again. */
  releaseRedundancy(chainId: string): Promise<RedundancyStatus> {
    return this.admin(`/redundancy/${encodeURIComponent(chainId)}/release`, { method: "POST" }) as Promise<RedundancyStatus>;
  }

  /** Clear the flapping and split brain locks; a conflict that is still there locks the chain again. */
  unlockRedundancy(chainId: string): Promise<RedundancyStatus> {
    return this.admin(`/redundancy/${encodeURIComponent(chainId)}/unlock`, { method: "POST" }) as Promise<RedundancyStatus>;
  }

  // Audio automation. It only selects a source and a profile: no order goes to a node and RF is never switched on.

  /** What is selected now and why. Read like the node list. */
  async automation(): Promise<AutomationState> {
    return (await this.request("/api/v1/automation", this.readHeaders())) as AutomationState;
  }

  /** Sources, profiles, default, calendar entries and silence fallback, with their `revision`. */
  async automationSchedule(): Promise<AutomationSchedule> {
    return (await this.request("/api/v1/automation/schedule", this.readHeaders())) as AutomationSchedule;
  }

  /**
   * Replace the whole schedule and get it back with its new `revision`; administrator or technician. It carries the
   * `revision` that was read: the server refuses with "conflict" if it changed since.
   */
  saveAutomationSchedule(schedule: AutomationSchedule): Promise<AutomationSchedule> {
    return this.admin("/automation/schedule", { method: "PUT", body: schedule }) as Promise<AutomationSchedule>;
  }

  /** The events with a `sequence` above `after`, oldest first. */
  async automationHistory(after = 0): Promise<AutomationEvent[]> {
    const path = `/api/v1/automation/history${after > 0 ? `?after=${after}` : ""}`;
    return ((await this.request(path, this.readHeaders())) as { events: AutomationEvent[] }).events;
  }

  /** Select by hand until released, or for `minutes`; administrator, technician or operator. */
  overrideAutomation(source: string, profile: string, minutes?: number): Promise<AutomationState> {
    const body = { source, profile, ...(minutes === undefined ? {} : { minutes }) };
    return this.admin("/automation/override", { method: "POST", body }) as Promise<AutomationState>;
  }

  /** End the manual override; the schedule and the silence fallback select again. */
  releaseAutomation(): Promise<AutomationState> {
    return this.admin("/automation/release", { method: "POST" }) as Promise<AutomationState>;
  }

  // Updates of the server and Studio. Installing is a second step, after a plan has been looked at.

  updateStatus(): Promise<unknown> {
    return this.admin("/update");
  }

  /** Download and verify the newest GitHub release of the component; installs nothing. */
  checkUpdate(component: Component): Promise<unknown> {
    return this.admin("/update/check", { method: "POST", body: { component }, timeoutMs: SLOW_MS });
  }

  /** Upload a package with the text of its `.sig.json` file; installs nothing. */
  uploadUpdate(component: Component, data: Uint8Array<ArrayBuffer>, signature: string): Promise<unknown> {
    const bytes = new TextEncoder().encode(signature);
    const headers = { "x-nexuswave-signature": btoa(String.fromCharCode(...bytes)) };
    return this.admin(`/update/package?component=${encodeURIComponent(component)}`, { method: "POST", raw: data, headers, timeoutMs: SLOW_MS });
  }

  /** Install a plan; `confirm` is the name of its component. */
  applyUpdate(planId: string, confirm: string): Promise<unknown> {
    return this.admin("/update/apply", { method: "POST", body: { plan: planId, confirm }, timeoutMs: SLOW_MS });
  }

  /** Back to the version that ran before; `confirm` is the name of the component again. */
  rollbackUpdate(component: Component, confirm: string): Promise<unknown> {
    return this.admin("/update/rollback", { method: "POST", body: { component, confirm }, timeoutMs: SLOW_MS });
  }
}
