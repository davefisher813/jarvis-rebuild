// THE GATEWAY, AS A PURE HANDLER (IMPLEMENTATION-SPEC.md section 05).
// api/agent.ts is a thin edge wrapper around this so the whole request path
// can be tested here with a fake database. The order of checks is the order
// of section 04, and the database functions ask every question again: this
// layer refuses early and cheaply; it never grants anything the functions
// would not.
//
//   1. the body is JSON, under the cap, and matches the request schema
//   2. a bearer token resolves (by hash) to a connected agent
//   3. the connection's bucket has a token
//   4. the method's params match their schema, and no payload carries an
//      authority key
//   5. the matching database function runs; its {error} becomes the
//      protocol's error with a status, a safe line and a correlation id
//
// Nothing here logs a body, a title or a token. The correlation id is the
// only thing that reaches a log beside the method name and the code.

import { AUTHORITY_KEYS, carriesAuthority, validate } from "../schema";
import { authorize, type Operation } from "../authz/engine";
// The flag TYPE only, from the pure roster: substrate/flags.ts reads import.meta.env at load and must never
// be reached from api/ (laws.test.ts, the serverless import.meta.env law). api/agent.ts parses the flags
// with parseFlags from flagList and hands the set in.
import type { Flag } from "../flagList";
import type { AgentCapability, AgentMode } from "../contracts";
import {
  ACTION_OF, DELETE_OPERATION, GOES_ON_WHEN_STOPPED, INTAKE_SAID, LIMITS, PARAM_SCHEMAS, PROTOCOL_ERRORS, PROTOCOL_VERSION, REQUEST_SCHEMA, isErrorCode, protocolError, requestPairs, startsARun,
  type AgentMethod, type ErrorCode, type ProtocolError,
} from "./protocol";
import { comingIn, connectedAgain, handed, handedAlready, notRead, type Visits } from "./entry";
import { answerIntake, isUnread, readEntry, readIntake, undoIntake, type Answered, type Asked, type IntakeDesk } from "./intakeDesk";

export interface RpcResult { data: unknown; error: { code?: string; message?: string } | null }
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;

export interface GatewayDeps {
  rpc: Rpc;
  /** SHA-256 hex of a string; the token is stored and looked up only as this. */
  sha256: (text: string) => Promise<string>;
  /** Encrypts a snapshot for jarvis_private.context_snapshot. Absent means context.issue is unavailable on this deploy. */
  encrypt?: (plain: string) => Promise<string>;
  correlationId: () => string;
  now?: () => Date;
  /** How room.wait pauses between looks. The edge wrapper (api/agent.ts) hands in the real timer: the substrate itself runs
   *  nothing on a timer (substrateBoundary law 5). Absent, room.wait answers UNAVAILABLE. The tests pass a fake clock. */
  sleep?: (ms: number) => Promise<void>;
  /** Turns the rows the database hands over (0093, intake_rows) into the intake an assistant reads. Handed in by the edge wrapper, because
   *  it is built with the app's own calendar and reminder rules and the substrate imports none of the app. Absent: the intake says unavailable. */
  intake?: (rows: unknown, nowMs: number, opts?: { after?: unknown; left?: ReadonlySet<string> | null }) => unknown;
  /** The same rows in short, for an assistant that came in by another door than check-in (entry.ts). */
  intakeEntry?: (rows: unknown, nowMs: number, left?: ReadonlySet<string> | null) => unknown;
  /** The same rows as the desk its answers are checked at. `off`: he has not opened his day to this assistant. Null: they could not be read. */
  intakeDesk?: (rows: unknown, nowMs: number) => IntakeDesk | { off: string } | null;
  /** What this assistant raised lately and he took off his list himself. Null: that could not be read. */
  leftAlone?: (owner: string, conn: string) => Promise<string[] | null>;
  /** When each seat was last handed the intake. Absent: only check-in and `intake` hand it over, as before 27 December 2026. */
  visits?: Visits;
  /** The build flags this deploy has on. Absent means none: record.push answers UNAVAILABLE. */
  flags?: ReadonlySet<Flag>;
  /** The stop switch for writes (protocol.ts, STARTS_A_CHANGE). True: no assistant starts a change on this deploy. */
  writesStopped?: boolean;
}

export interface GatewayRequest {
  method: string;
  authorization: string | null;
  bodyText: string;
  /** The MCP door's own probe (initialize asks `capabilities` once to test the key): its body is never shown to the assistant, so
   *  it must not take the Room's pending messages. Nothing an agent sends can set this. */
  quietRoom?: boolean;
  /** The door's own looks for the events it passes on (mcp.ts): only the messages in them are shown to anybody, so the intake must not ride on one
   *  and be lost. */
  quietEntry?: boolean;
  /** The MCP door's `initialize`: an assistant has just connected, so whatever it calls next is its coming in (entry.ts). */
  connecting?: boolean;
}

export interface GatewayResponse {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  /** A server-sent stream (the MCP door's events/stream only): each string is one whole SSE frame. The edge wrapper writes them as they come. */
  stream?: AsyncIterable<string>;
}

const AGENT_TOKEN_PREFIX = "jarvis_agent_";

function fail(code: ErrorCode, correlationId: string, extra?: Record<string, string>, say?: string): GatewayResponse {
  const err: ProtocolError = protocolError(code, correlationId, say);
  return { status: PROTOCOL_ERRORS[code].status, body: err, ...(extra ? { headers: extra } : {}) };
}

function errorOf(data: unknown): ErrorCode | null {
  const e = (data as { error?: unknown } | null)?.error;
  if (!e) return null;
  return isErrorCode(e) ? e : "UNAVAILABLE";
}

/** The agent-side resolution of a token: who, with what, under which epoch. */
interface ResolvedAgent {
  connection_id: string; owner_id: string; status: string; mode: string; verified_capabilities: string[]; auth_epoch: number; display_name: string;
}

export async function handleAgentRequest(req: GatewayRequest, deps: GatewayDeps): Promise<GatewayResponse> {
  const cid = deps.correlationId();
  const began = (deps.now ? deps.now() : new Date()).getTime();
  if (req.method !== "POST") return { status: 405, body: protocolError("INVALID_PAYLOAD", cid) };
  const bytes = new TextEncoder().encode(req.bodyText).length;
  const tooBig = (max: number) => fail("INVALID_PAYLOAD", cid, undefined, `The request is over its limit of ${max} bytes.`);
  if (bytes > LIMITS.roomRequestBytes) return tooBig(LIMITS.roomRequestBytes);

  let body: unknown;
  try { body = JSON.parse(req.bodyText); } catch { return fail("INVALID_PAYLOAD", cid); }
  const shape = validate(body, REQUEST_SCHEMA);
  if (!shape.ok) return fail("INVALID_PAYLOAD", cid);
  const { method, params = {} } = body as { method: AgentMethod; params?: unknown };
  if (method !== "room.post" && bytes > LIMITS.requestBytes) return tooBig(LIMITS.requestBytes);

  // 2. The token. Only its hash ever touches the database.
  const auth = req.authorization ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token.startsWith(AGENT_TOKEN_PREFIX) || token.length < AGENT_TOKEN_PREFIX.length + 32) return fail("AUTH_REQUIRED", cid);
  const hash = await deps.sha256(token);
  const who = await deps.rpc("agent_resolve_token", { p_token_hash: hash });
  // A database that cannot answer is not asked again at once: a wait that could not even start holds its answer back a moment, and says when to come back.
  const notNow = async (): Promise<GatewayResponse> => {
    if (method === "room.wait") await deps.sleep?.(LIMITS.waitBackoffMs[2]);
    return fail("UNAVAILABLE", cid, { "retry-after": "5" });
  };
  if (who.error) return notNow();
  const agent = who.data as ResolvedAgent | null;
  if (!agent || typeof agent.connection_id !== "string") return fail("AUTH_REQUIRED", cid);
  if (agent.status === "revoked") return fail("CONNECTION_REVOKED", cid);
  if (agent.status !== "connected") return fail("SCOPE_DENIED", cid);

  // 3. The bucket.
  const rate = await deps.rpc("agent_rate_take", { p_connection: agent.connection_id, p_cost: 1 });
  if (rate.error) return notNow();
  if (rate.data !== true) return fail("RATE_LIMITED", cid, { "retry-after": "5" });

  // 3b. The stop switch for writes. Refused before the payload is even read and before any function runs: nothing is started,
  // nothing is half done, and an assistant hears the stop rather than a complaint about its payload.
  if (deps.writesStopped && !GOES_ON_WHEN_STOPPED.includes(method)) {
    await deps.rpc("access_denied_record", { p_owner: agent.owner_id, p_connection: agent.connection_id, p_method: method, p_code: "WRITES_STOPPED" }).then(() => undefined, () => undefined);
    return fail("WRITES_STOPPED", cid);
  }

  // 4. The params, strictly, and no authority anywhere in a payload.
  const pv = validate(params, PARAM_SCHEMAS[method]);
  if (!pv.ok) {
    // An answer of up to forty findings says which one is wrong, and how: "answers[2].reason is longer than 200".
    if (method.startsWith("intake")) return fail("INVALID_PAYLOAD", cid, undefined, `${PROTOCOL_ERRORS.INVALID_PAYLOAD.safe_message} ${pv.path.replace(/^\$\.?/, "") || "params"}: ${pv.reason}.`);
    const said = method === "room.post" ? (params as { body?: unknown } | null)?.body : undefined;
    const long = typeof said === "string" && said.length > LIMITS.roomBody;
    return fail("INVALID_PAYLOAD", cid, undefined, long ? `A Room message holds up to ${LIMITS.roomBody} characters; this one has ${said.length}.` : undefined);
  }
  // Every record of a push and its data count as a payload: a `status` or `approved` anywhere inside is refused whole.
  const smuggled = carriesAuthority((params as { payload?: unknown }).payload) ?? carriesAuthority((params as { draft?: unknown }).draft)
    ?? carriesAuthority((params as { records?: unknown }).records);
  if (smuggled) return fail("INVALID_PAYLOAD", cid);

  // 4b. The ceiling, from what the token resolved to. The database asks the
  // same questions again with the switches and the grant in hand; this
  // refuses the plainly refused (a read-only agent proposing, an unverified
  // capability) before any function runs. The refusal leaves a safe receipt
  // (who, which method, which code; never the params), coalesced by the hour.
  const op = operationOf(method, (params as { surface?: unknown }).surface);
  if (op) {
    const verdict = authorize({
      actor: {
        kind: "agent",
        connection: {
          status: agent.status as "connected", verifiedCapabilities: agent.verified_capabilities as AgentCapability[],
          mode: agent.mode as AgentMode, authEpoch: agent.auth_epoch,
        },
      },
      aiSwitch: "ok",
      operation: op,
    });
    if (!verdict.allow) {
      const code = verdict.code === "USER_ONLY" ? "SCOPE_DENIED" : verdict.code;
      await deps.rpc("access_denied_record", { p_owner: agent.owner_id, p_connection: agent.connection_id, p_method: method, p_code: code }).then(() => undefined, () => undefined);
      return fail(code, cid);
    }
  }

  // 4c. Dave's tier for this agent and this action (migration 0078). Never is refused here, before any function runs, and the
  // functions refuse it again. A database that cannot answer refuses: a tier is never assumed.
  const action = ACTION_OF[method];
  if (action) {
    const t = await deps.rpc("agent_hub_tier", { p_owner: agent.owner_id, p_connection: agent.connection_id, p_action: action });
    if (t.error) return notNow();
    if ((t.data as { tier?: unknown } | null)?.tier === "never") {
      await deps.rpc("access_denied_record", { p_owner: agent.owner_id, p_connection: agent.connection_id, p_method: method, p_code: "POLICY_NEVER" }).then(() => undefined, () => undefined);
      return fail("POLICY_NEVER", cid);
    }
  }

  // 4d. The digest's pause (migration 0114, his picks K4 and K5): while his daily report stands unread past twelve hours, or could not
  // be made or sent, a call that STARTS work is refused before any function runs. A database with no 0114 has no such function and
  // nothing is paused; one that cannot answer refuses, as a tier does: a pause is never assumed lifted.
  if (startsARun(method, params)) {
    const held = await deps.rpc("digest_runs_paused", { p_owner: agent.owner_id });
    if (held.error) {
      if (!/^(404|PGRST202|42883)$/.test(held.error.code ?? "")) return notNow();
    } else if (held.data === true) {
      await deps.rpc("access_denied_record", { p_owner: agent.owner_id, p_connection: agent.connection_id, p_method: method, p_code: "RUNS_PAUSED" }).then(() => undefined, () => undefined);
      return fail("RUNS_PAUSED", cid);
    }
  }

  const owner = agent.owner_id;
  const conn = agent.connection_id;
  const p = params as Record<string, unknown>;

  // 4d. THE PING, for an assistant that was not holding a wait (Dave, 20 December: "Like it pings them. So they look."). Every
  // touch of any kind takes what reached the Room for it since it last heard, once, and the answer leads with it. The read, the
  // held wait and the check-in hand the Room over themselves. A database without 0080 answers an error here, and the touch goes
  // on exactly as before.
  // Since 0083 the lead is a DELIVERY: handed over, never marked seen; the runtime acknowledges it (room_ack, or the ids passed to its
  // next room_wait) or it is handed over again 30 seconds later. Without 0083, 0080's take runs exactly as before.
  const seat = typeof p.seat === "string" ? p.seat : "";
  // 4e. COMING IN (entry.ts): whatever a seat calls first, the answer leads with what matters to him right now. It is read beside the call and never
  // in front of it. A held wait is the one call that has to know first: it answers at once with it instead of holding, with any message it is owed.
  const again = deps.visits && (req.connecting || method === "wake.open") ? connectedAgain(deps.visits, owner, conn, began).catch(() => undefined) : null;
  const entry = req.quietRoom || req.quietEntry || NO_ENTRY.has(method) ? null : enter(deps, owner, conn, seat);
  const wake = req.quietRoom || NO_LEAD.has(method) ? null
    : await leadRoom(deps, owner, conn, seat, method);
  const out = method === "room.wait" ? await roomWait(deps, owner, conn, (await entry) ? { ...p, wait_seconds: 0 } : p, cid, began)
    : method === "knock.wait" ? await knockWait(deps, owner, conn, p, cid, began)
    : await dispatch(method, p, owner, conn, cid, deps);
  await again;
  if (!out.body || typeof out.body !== "object" || Array.isArray(out.body)) return out;
  // A refusal is not a visit: the call after it leads.
  const came = out.status < 400 ? await entry : null, intake = came && (await came.claim()) ? { intake: came.intake } : null;
  if (!wake && !intake) return out;
  return { ...out, body: { ...(wake ? { room: wake } : {}), ...intake, ...(out.body as Record<string, unknown>) } };
}

/** What never leads with the intake: what hands it over or answers it itself, an acknowledgement, what is over the moment it is done, and an app's
 *  own feed, which is no assistant's. */
const NO_ENTRY: ReadonlySet<AgentMethod> = new Set([
  "checkin", "intake", "intake.answer", "intake.undo", "intake.section", "room.ack", "wake.open", "knock.wait", "connection.revoke", "record.push",
]);

/** The intake this call is to lead with, if its seat is coming in. `claim` says whether it is this call's to hand over, and writes that down. */
async function enter(deps: GatewayDeps, owner: string, conn: string, seat: string): Promise<{ intake: unknown; claim: () => Promise<boolean> } | null> {
  const v = deps.visits;
  if (!v || !deps.intakeEntry) return null;
  const now = (deps.now?.() ?? new Date()).getTime();
  try {
    const due = await comingIn(v, owner, conn, seat, now);
    if (!due) return null;
    const intake = await readEntry(deps, owner, conn);
    // One that could not be read is said once and is no visit: it is tried again, though not with every call.
    return { intake, claim: async () => { if (!isUnread(intake)) return handed(v, owner, conn, seat, now, due.was); notRead(v, conn, seat, now); return true; } };
  } catch { return null; }
}

/** The whole intake, for the two calls that are the asking for it: that seat has it, and its next call does not lead with it again. */
async function handOver(deps: GatewayDeps, owner: string, conn: string, p: Record<string, unknown>): Promise<unknown> {
  const v = deps.visits, was = v?.read(owner, conn).catch(() => undefined);
  const intake = await readIntake(deps, owner, conn, "whole", p.after);
  if (v && !isUnread(intake)) await handedAlready(v, owner, conn, typeof p.seat === "string" ? p.seat : "", (deps.now?.() ?? new Date()).getTime(), await was);
  return intake;
}

/** The receipts as the answer to the call. One finding by itself answers in the shape it always has, with its receipt beside it. */
function receipts(a: Answered, cid: string, single: boolean): GatewayResponse {
  if ("unread" in a) return fail("UNAVAILABLE", cid);
  if ("off" in a) return fail("POLICY_NEVER", cid, undefined, a.off || undefined);
  const [r] = a.receipts, done = a.receipts.filter((x) => x.ok).length;
  return { status: 200, body: single && r ? { protocol_version: PROTOCOL_VERSION, ...r } : { protocol_version: PROTOCOL_VERSION, ok: done === a.receipts.length, done, not_done: a.receipts.length - done, receipts: a.receipts } };
}

/** The methods that hand the Room over themselves, so the ping never doubles them. */
const HANDS_OVER_ROOM: ReadonlySet<AgentMethod> = new Set(["room.read", "room.wait", "checkin", "connection.revoke"]);

export interface RoomWake { rang: true; messages: unknown[]; cursor: string; needs_ack?: true; more?: number }

/** A HAND-OVER IS A PAGE, NEWEST FIRST (27 December 2026). A seat that had fallen behind was handed 200 old messages on every call, about
 *  330 KB and twice that through the connector door, and the message that had just woken it was not among them. With 0104 the database
 *  hands over the newest 20 and counts the rest (`waiting`). Where 0104 has not been applied the page is cut here, to the newest of what
 *  came, so no answer is that heavy on either database. `more` is how many are not in this answer: read them with room.read and confirm
 *  them with room.ack. Nothing is confirmed for anyone here. */
export const ROOM_PAGE = 20;
/** A page is also bounded in BYTES, not only in count (30 December 2026). A Room message may hold 50,000 characters (0090), so a
 *  count alone bounds nothing: 200 of them is megabytes in one response, and tonight's reads died mid-transfer at 32,768 bytes
 *  again and again while small answers to the same door arrived whole. 24,000 leaves room for the rest of the envelope under
 *  that mark. The newest message is always handed over whole, even when it alone is over the budget: a page never holds nothing. */
export const ROOM_PAGE_BYTES = 24_000;
export function roomBytePage<T>(messages: T[], budget: number = ROOM_PAGE_BYTES): { messages: T[]; more: number } {
  if (messages.length <= 1) return { messages, more: 0 };
  const enc = new TextEncoder();
  const sizes = messages.map((m) => enc.encode(JSON.stringify(m) ?? "").length + 1);
  let total = sizes.reduce((a, b) => a + b, 0);
  let drop = 0;
  while (drop < messages.length - 1 && total > budget) { total -= sizes[drop]!; drop++; }
  return drop ? { messages: messages.slice(drop), more: drop } : { messages, more: 0 };
}
export function roomPage<T>(messages: T[], waiting: unknown): { messages: T[]; more: number } {
  const shown = messages.length > ROOM_PAGE ? messages.slice(-ROOM_PAGE) : messages;
  const counted = typeof waiting === "number" && Number.isFinite(waiting) && waiting > 0 ? Math.floor(waiting) : 0;
  const page = roomBytePage(shown);
  return { messages: page.messages, more: counted + (messages.length - shown.length) + page.more };
}

/** The methods that never lead with the Room under 0083: the wait hands it over itself, an ack is the answer to it. */
const NO_LEAD: ReadonlySet<AgentMethod> = new Set(["room.wait", "room.ack", "wake.open", "knock.wait", "connection.revoke"]);

/** The lead: 0083's delivery when the database has it, and 0080's take only when it does not. A 0083 database with nothing owed
 *  leads with nothing; falling through to the take there would hand the same message over twice. */
async function leadRoom(deps: GatewayDeps, owner: string, conn: string, seat: string, method: AgentMethod): Promise<RoomWake | null> {
  const d = await deliverRoom(deps, owner, conn, seat);
  if (d !== undefined) return d;
  return HANDS_OVER_ROOM.has(method) ? null : takeRoom(deps, owner, conn);
}

/** 0083's delivery for a call that is not a wait: what this seat is owed, handed over now. Null when nothing is owed; undefined
 *  when the database has no 0083. */
async function deliverRoom(deps: GatewayDeps, owner: string, conn: string, seat: string): Promise<RoomWake | null | undefined> {
  try {
    const r = await deps.rpc("continuity_room_deliver", { p_owner: owner, p_connection: conn, p_seat: seat, p_wait_ms: 0, p_ack: null, p_hold: false });
    const d = r.data as { messages?: unknown; waiting?: unknown } | null;
    if (r.error || !d || !Array.isArray(d.messages)) return undefined;
    if (!d.messages.length) return null;
    const page = roomPage(d.messages as unknown[], d.waiting);
    const last = page.messages.at(-1) as { at?: unknown };
    return { rang: true, messages: page.messages, cursor: String(last.at ?? ""), needs_ack: true, ...(page.more ? { more: page.more } : {}) };
  } catch {
    return undefined;
  }
}

async function takeRoom(deps: GatewayDeps, owner: string, conn: string): Promise<RoomWake | null> {
  try {
    const r = await deps.rpc("continuity_room_take", { p_owner: owner, p_connection: conn });
    const d = r.data as { messages?: unknown; cursor?: unknown } | null;
    if (r.error || !d || !Array.isArray(d.messages) || !d.messages.length || typeof d.cursor !== "string") return null;
    // The same page as 0083's delivery: this fallback was the one hand-over never cut, so a database without 0083 could be
    // handed the whole backlog at once. What is cut stays owed under 0080's own take only until the cursor moves; the cursor
    // is the database's, over everything it handed over, exactly as before.
    const page = roomPage(d.messages as unknown[], undefined);
    return { rang: true, messages: page.messages, cursor: d.cursor, ...(page.more ? { more: page.more } : {}) };
  } catch {
    return null;
  }
}

/** Moves this assistant's Room mark when a read, a held wait or a check-in handed messages over itself. Never fails a call. */
function markSeen(deps: GatewayDeps, owner: string, conn: string, at: unknown): Promise<void> {
  if (typeof at !== "string") return Promise.resolve();
  return deps.rpc("continuity_room_seen", { p_owner: owner, p_connection: conn, p_at: at }).then(() => undefined, () => undefined);
}

/** A database 0090 has not reached refuses a body over 4000 characters with a bare INVALID_PAYLOAD. This names it, in the database's own
 *  measure (characters after its trim of spaces, not UTF-16 units), and only when length is the one thing left that it refuses that way:
 *  the seat and the purpose were checked above, which leaves a time outside its window, and then the plain refusal stands. */
function heldAtOldLimit(r: RpcResult, p: Record<string, unknown>, cid: string, deps: GatewayDeps): GatewayResponse | null {
  if (r.error || errorOf(r.data) !== "INVALID_PAYLOAD" || typeof p.body !== "string") return null;
  const chars = Array.from(p.body.replace(/^ +| +$/g, "")).length;
  if (chars <= LIMITS.roomBodyBefore) return null;
  if (p.as_of !== undefined) {
    const now = (deps.now ? deps.now() : new Date()).getTime();
    const asOf = Date.parse(String(p.as_of));
    // a minute inside the database's window on both sides, so two clocks that differ never make this line untrue
    if (!(asOf <= now && asOf > now - 7 * 86_400_000 + 60_000)) return null;
  }
  return fail("INVALID_PAYLOAD", cid, undefined, `This Room still holds ${LIMITS.roomBodyBefore} characters a message; this one has ${chars}.`);
}

const newestAt = (list: unknown): unknown => (Array.isArray(list) ? (list.at(-1) as { at?: unknown } | undefined)?.at : undefined);

// 5. The function.
async function dispatch(method: AgentMethod, p: Record<string, unknown>, owner: string, conn: string, cid: string, deps: GatewayDeps): Promise<GatewayResponse> {
  switch (method) {
    case "capabilities": {
      const r = await deps.rpc("agent_capabilities", { p_owner: owner, p_connection: conn });
      return answer(r, cid);
    }
    case "context.preview": {
      const r = await deps.rpc("context_preview", {
        p_job: p.job_id, p_resources: p.requested_resource_ids ?? [], p_fields: p.requested_fields ?? [], p_purpose: p.purpose ?? null,
        p_owner: owner, p_connection: conn,
      });
      return answer(r, cid);
    }
    case "context.issue": {
      if (!deps.encrypt) return fail("UNAVAILABLE", cid);
      const r = await deps.rpc("context_issue", {
        p_job: p.job_id, p_manifest_hash: p.manifest_hash, p_resources: p.requested_resource_ids ?? [], p_fields: p.requested_fields ?? [],
        p_purpose: p.purpose ?? null, p_owner: owner, p_connection: conn,
      });
      const code = r.error ? "UNAVAILABLE" : errorOf(r.data);
      if (code) return fail(code, cid);
      const pkg = r.data as { package_id: string; data: unknown };
      // The receipt is already committed. The snapshot is kept encrypted for
      // the package's life so a later question can be answered from what was
      // actually shared.
      const stored = await deps.rpc("context_snapshot_store", { p_owner: owner, p_package: pkg.package_id, p_cipher: await deps.encrypt(JSON.stringify(pkg.data)) });
      if (stored.error || stored.data !== true) return fail("UNAVAILABLE", cid);
      return { status: 200, body: r.data };
    }
    case "proposal.submit": {
      const r = await deps.rpc("proposal_submit", {
        p_owner: owner, p_connection: conn, p_package: p.package_id, p_surface: p.surface, p_type: p.type,
        p_payload: p.payload, p_evidence: p.evidence_refs ?? [], p_idempotency: p.idempotency_key,
      });
      return answer(r, cid, 201);
    }
    case "draft.submit": {
      const r = await deps.rpc("draft_submit", { p_owner: owner, p_connection: conn, p_package: p.package_id, p_draft: p.draft });
      return answer(r, cid, 201);
    }
    case "record.push": {
      // The feed is behind vyzn_sync_v1: off, the method answers 503 and nothing is written. The function
      // asks the connection's questions again (owner, connected, propose, not read only, an app) and never
      // consults the AI switch: a deterministic transfer is not inference. A whole batch replay answers
      // `replay: true`, which `answer` reads as 200; a first push is 201.
      if (!deps.flags?.has("vyzn_sync_v1")) return fail("UNAVAILABLE", cid);
      const r = await deps.rpc("record_push", { p_owner: owner, p_connection: conn, p_source_app: p.source_app, p_records: p.records });
      return answer(r, cid, 201);
    }
    case "review.link": {
      const r = await deps.rpc("review_link", { p_owner: owner, p_connection: conn, p_proposal: p.proposal_id });
      return answer(r, cid);
    }
    case "action.status": {
      const r = await deps.rpc("action_status", { p_owner: owner, p_connection: conn, p_action: p.action_id });
      return answer(r, cid);
    }
    // The agent layer, Phase 1 (migration 0074). Each function asks the connection's questions again (owner, connected, the AI
    // switch) and takes the owner from the token. No operation in the ceiling above: these touch no item, no mail, no send.
    case "inbox": {
      const r = await deps.rpc("continuity_inbox", { p_owner: owner, p_connection: conn, p_since: p.since ?? 0 });
      return answer(r, cid);
    }
    case "resume": {
      const r = await deps.rpc("continuity_resume", { p_owner: owner, p_connection: conn, p_work: p.work_id, p_since: p.since ?? 0 });
      return answer(r, cid);
    }
    case "rules.resolve": {
      const r = await deps.rpc("continuity_rules", { p_owner: owner, p_connection: conn, p_scope: p.scope ?? null });
      return answer(r, cid);
    }
    case "board": {
      const r = await deps.rpc("continuity_board", { p_owner: owner, p_connection: conn });
      return answer(r, cid);
    }
    case "checkpoint": {
      // A new piece of work names its title and goal; an existing one names the revision it read.
      const u = p.update as Record<string, unknown>;
      if (p.work_id === undefined ? !(u.title && u.goal) : p.expected_revision === undefined) return fail("INVALID_PAYLOAD", cid);
      const r = await deps.rpc("continuity_checkpoint", {
        p_owner: owner, p_connection: conn, p_work: p.work_id ?? null, p_expected_revision: p.expected_revision ?? null, p_update: u,
      });
      return answer(r, cid, 201);
    }
    case "ruling.record": {
      const r = await deps.rpc("continuity_ruling_record", { p_owner: owner, p_connection: conn, p_ruling: p.ruling });
      return answer(r, cid, 201);
    }
    case "hold.record": {
      const r = await deps.rpc("continuity_hold_record", { p_owner: owner, p_connection: conn, p_hold: p.hold });
      return answer(r, cid, 201);
    }
    // Phase 2 (migration 0075): coordination. Same questions asked again in SQL; the owner comes from the token.
    case "claim": {
      // 0084: a seat and urgency go to the claim that knows them; a plain claim stays 0075's call, which 0084 runs under the same rules.
      if (p.seat === undefined && p.urgent === undefined) {
        const r = await deps.rpc("continuity_claim", { p_owner: owner, p_connection: conn, p_work: p.work_id, p_expected_version: p.expected_version });
        return answer(r, cid);
      }
      const r = await deps.rpc("continuity_claim_v2", {
        p_owner: owner, p_connection: conn, p_work: p.work_id, p_expected_version: p.expected_version, p_seat: p.seat ?? "", p_urgent: p.urgent ?? false,
      });
      return answer(r, cid);
    }
    case "offer.urgent": {
      const r = await deps.rpc("continuity_offer_urgent", { p_owner: owner, p_connection: conn, p_work: p.work_id, p_reason: p.reason });
      return answer(r, cid, 201);
    }
    case "claim.start": {
      const r = await deps.rpc("continuity_claim_start", { p_owner: owner, p_connection: conn, p_work: p.work_id, p_generation: p.generation });
      return answer(r, cid);
    }
    case "effect.begin": {
      const r = await deps.rpc("continuity_effect_begin", {
        p_owner: owner, p_connection: conn, p_work: p.work_id, p_generation: p.generation, p_key: p.key, p_kind: p.kind,
        p_target: p.target ?? null, p_verifiable: p.verifiable ?? true,
      });
      return answer(r, cid, 201);
    }
    case "effect.settle": {
      const r = await deps.rpc("continuity_effect_settle", { p_owner: owner, p_connection: conn, p_key: p.key, p_outcome: p.outcome, p_evidence: p.evidence ?? null });
      return answer(r, cid);
    }
    case "release": {
      const r = await deps.rpc("continuity_release", { p_owner: owner, p_connection: conn, p_work: p.work_id, p_version: p.version });
      return answer(r, cid);
    }
    case "handoff.offer": {
      const r = await deps.rpc("continuity_handoff_offer", { p_owner: owner, p_connection: conn, p_work: p.work_id, p_to: p.to_connection, p_offer: p.offer });
      return answer(r, cid, 201);
    }
    case "handoff.accept": {
      // Accepting is a confirmation, not a click: the sources open and the next step is said.
      if (p.sources_confirmed !== true) return fail("INVALID_PAYLOAD", cid);
      const r = await deps.rpc("continuity_handoff_accept", {
        p_owner: owner, p_connection: conn, p_handoff: p.handoff_id, p_expected_revision: p.expected_revision,
        p_sources_confirmed: true, p_next_step: p.next_step,
      });
      return answer(r, cid);
    }
    case "handoff.decline": {
      const r = await deps.rpc("continuity_handoff_decline", { p_owner: owner, p_connection: conn, p_handoff: p.handoff_id, p_reason: p.reason });
      return answer(r, cid);
    }
    case "ask": {
      const r = await deps.rpc("continuity_ask", { p_owner: owner, p_connection: conn, p_ask: p.question });
      return answer(r, cid, 201);
    }
    case "answer": {
      const r = await deps.rpc("continuity_answer", { p_owner: owner, p_connection: conn, p_question: p.question_id, p_key: p.answer_key, p_words: p.words ?? null });
      return answer(r, cid);
    }
    case "question.applied": {
      const r = await deps.rpc("continuity_question_applied", { p_owner: owner, p_connection: conn, p_question: p.question_id });
      return answer(r, cid);
    }
    // Phase 3 (migration 0076): execution, never unattended. The capability and the mode were checked above (a request is a proposal).
    // A DELETE IS ASKED AT ITS OWN DOOR (0121, 2 January 2027): the same ask, card and tap as the three above it, through two functions
    // of its own, so 0076's are not touched. It is a card or a refusal and never free. A database without 0121 answers as 0076 always
    // has: the operation is not offered, and an ask for it is refused.
    case "preflight": {
      if (p.operation === DELETE_OPERATION) {
        const r = await deps.rpc("continuity_preflight_delete", { p_owner: owner, p_connection: conn, p_work: p.work_id ?? null });
        if (noSuchFunction(r)) return answer({ data: { operation: DELETE_OPERATION, allowed: false, approval: "none", refused: "NOT_OFFERED", card_lasts_days: 7 }, error: null }, cid);
        return answer(r, cid);
      }
      const r = await deps.rpc("continuity_preflight", { p_owner: owner, p_connection: conn, p_operation: p.operation, p_work: p.work_id ?? null });
      return answer(r, cid);
    }
    case "request": {
      if (!requestPairs(p.operation, p.payload)) return fail("INVALID_PAYLOAD", cid);
      const del = p.operation === DELETE_OPERATION;
      const r = await deps.rpc(del ? "continuity_request_delete" : "continuity_request", {
        p_owner: owner, p_connection: conn,
        p_request: { request_id: p.request_id, operation: p.operation, payload: p.payload, ...(p.work_item_id ? { work_item_id: p.work_item_id } : {}), ...(p.reason ? { reason: p.reason } : {}), ...(typeof p.alternative === "string" && p.alternative.trim() ? { alternative: p.alternative.trim() } : {}) },
      });
      if (del && noSuchFunction(r)) return fail("SCOPE_DENIED", cid);
      return answer(r, cid, 202);
    }
    case "request.status": {
      const r = await deps.rpc("continuity_request_status", { p_owner: owner, p_connection: conn, p_request_id: p.request_id });
      return answer(r, cid);
    }
    case "request.withdraw": {
      const r = await deps.rpc("continuity_request_withdraw", { p_owner: owner, p_connection: conn, p_request_id: p.request_id });
      return answer(r, cid);
    }
    // Phase 4 (migration 0077): a stage of the work, with its evidence. The order, the approval and who may verify are held in SQL.
    case "stage": {
      const r = await deps.rpc("continuity_stage", {
        p_owner: owner, p_connection: conn, p_work: p.work_id,
        p_stage: { track: p.track, stage: p.stage, outcome: p.outcome ?? "reached", evidence: p.evidence, ...(p.evidence_ref ? { evidence_ref: p.evidence_ref } : {}) },
      });
      return answer(r, cid, 201);
    }
    case "checkin": {
      const r = await deps.rpc("continuity_checkin", { p_owner: owner, p_connection: conn });
      await markSeen(deps, owner, conn, newestAt((r.data as { room?: unknown } | null)?.room));
      const out = answer(r, cid);
      if (out.status !== 200) return out;
      // THE INTAKE LEADS (Dave, 24 December 2026): the first thing in what an assistant is handed, every time, before its own work. Read
      // after the check-in itself answered, so a refused connection learns nothing of his day, and it can never fail the check-in.
      const intake = await handOver(deps, owner, conn, p);
      // THE CHECK-IN'S ROOM IS A PAGE TOO (30 December 2026). jarvis_hub_waiting hands over everything since the connection's
      // cursor with no limit at all, and the cursor only moves when a check-in lands, so a connection whose answers keep dying
      // in transit faces a bigger payload on every retry. The newest page is handed over and the rest is counted in room_more;
      // nothing is lost to the Room itself: room.read reads by time, not by the check-in cursor.
      // 0109 (2 January 2027) cuts the list in the database too, to the newest 50, and says how many older ones it left out (`room_more`);
      // what the byte page leaves out here is added to that, so the one number is everything not handed over. Without 0109 it is as it was.
      const waiting = (out.body as { room?: unknown }).room;
      const older = Number((out.body as { room_more?: unknown }).room_more) || 0;
      const page = Array.isArray(waiting) ? roomBytePage(waiting) : null;
      // How receipt works, handed over at the first touch (Dot, 22 December: "My checkin does not advertise an ACK method or seat").
      return { ...out, body: { intake, ...(out.body as Record<string, unknown>), ...(page && page.more ? { room: page.messages, room_more: page.more + older } : {}), receipt: ROOM_RECEIPT } };
    }
    case "intake": {
      return { status: 200, body: { protocol_version: PROTOCOL_VERSION, intake: await handOver(deps, owner, conn, p) } };
    }
    case "intake.answer": {
      const { answers, ...one } = p as { answers?: Asked[] } & Partial<Asked>, single = one.key !== undefined || one.rev !== undefined || one.disposition !== undefined;
      if (single ? answers !== undefined || !one.key || !one.rev || !one.disposition : !answers?.length) return fail("INVALID_PAYLOAD", cid, undefined, INTAKE_SAID.one);
      return receipts(await answerIntake(deps, owner, conn, single ? [one as Asked] : answers!), cid, single);
    }
    case "intake.undo": {
      const keys = p.keys as string[];
      if (!keys.length) return fail("INVALID_PAYLOAD", cid, undefined, INTAKE_SAID.noKeys);
      return receipts(await undoIntake(deps, owner, conn, keys), cid, false);
    }
    case "intake.section": {
      const r = await deps.rpc("intake_section_set", { p_owner: owner, p_connection: conn, p_lines: p.lines });
      return answer(r, cid);
    }
    case "room.post": {
      // 0083 first: a seat, a purpose, a time the status was true, a reply. A database without it takes a plain post as before; a post
      // that needs 0083's facts is refused rather than saved without them.
      const r = await deps.rpc("continuity_room_post_seat", {
        p_owner: owner, p_connection: conn, p_seat: p.seat ?? "", p_body: p.body, p_to: p.to ?? null, p_work: p.work_id ?? null,
        p_purpose: p.purpose ?? "information", p_as_of: p.as_of ?? null, p_reply_to: p.reply_to ?? null,
      });
      if (!r.error && r.data && typeof r.data === "object") return heldAtOldLimit(r, p, cid, deps) ?? answer(r, cid, 201);
      if (p.seat !== undefined || p.purpose !== undefined || p.as_of !== undefined || p.reply_to !== undefined) return fail("UNAVAILABLE", cid);
      const plain = await deps.rpc("continuity_room_post", { p_owner: owner, p_connection: conn, p_body: p.body, p_to: p.to ?? null, p_work: p.work_id ?? null });
      return heldAtOldLimit(plain, p, cid, deps) ?? answer(plain, cid, 201);
    }
    case "room.ack": {
      const r = await deps.rpc("continuity_room_ack", { p_owner: owner, p_connection: conn, p_seat: p.seat ?? "", p_ids: p.ids });
      return r.error ? fail("UNAVAILABLE", cid) : answer(r, cid);
    }
    case "wake.open": {
      const r = await deps.rpc("continuity_wake_open", { p_owner: owner, p_connection: conn, p_wake: p.wake });
      return r.error ? fail("UNAVAILABLE", cid) : answer(r, cid);
    }
    case "room.read": {
      const r = await deps.rpc("continuity_room_read", { p_owner: owner, p_connection: conn, p_since: p.since ?? null, p_limit: p.limit ?? 50 });
      await markSeen(deps, owner, conn, newestAt((r.data as { messages?: unknown } | null)?.messages));
      const out = answer(r, cid);
      if (out.status !== 200) return out;
      // A read is bounded in bytes as well as in count (30 December 2026): the limit caps the messages at 200, and one message
      // may be 50,000 characters, so a lawful read could still answer with megabytes and die in transit, as tonight's did.
      // The newest messages are handed over within ROOM_PAGE_BYTES and the rest is counted in `more`; the mark above moved
      // over everything the function returned, exactly as a read at the limit already did.
      const list = (r.data as { messages?: unknown } | null)?.messages;
      if (!Array.isArray(list)) return out;
      const page = roomBytePage(list);
      return page.more ? { ...out, body: { ...(out.body as Record<string, unknown>), messages: page.messages, more: page.more } } : out;
    }
    case "room.wait":
    case "knock.wait":
      return fail("UNAVAILABLE", cid); // answered before the switch: it needs to know when the call began
    case "connection.revoke":
      // A person revokes, from JARVIS, signed in as themselves. An agent
      // cannot revoke itself or anyone else through this door.
      return fail("SCOPE_DENIED", cid);
  }
}

/** The Room's receipt contract as every check-in states it. The numbers are 0083's (jarvis_room_limits). */
const ROOM_RECEIPT = {
  method: "room.ack",
  params: { ids: ["<message id>"], seat: "<optional>" },
  or: "Pass the same ids as `ack` on your next room.wait",
  replay_seconds: 30,
  seat: "Leave it out unless two runtimes share this key; acknowledge with the seat that was handed the message",
  rule: "Only ids acknowledge, never the cursor; an unacknowledged message is handed over again, so deduplicate by id",
} as const;

// THE POLL DOOR'S PICKUP (0110, 29 December 2026). An assistant that runs on its own machine cannot be started by any server: its loop asks
// here, "is a knock waiting for me?", and the call is held open like room.wait so the answer comes the moment one is. Each look is one
// short call to the database (continuity_knock_wait), which marks the knock picked up and writes the time down; the pause between two
// looks is here, so a waiting machine keeps nothing open in the database. It answers which message to read and grants nothing: the message
// is still handed over and confirmed by the seat itself, as every message is. A database without 0110 answers UNAVAILABLE.
async function knockWait(deps: GatewayDeps, owner: string, conn: string, p: Record<string, unknown>, cid: string, began: number): Promise<GatewayResponse> {
  const now = () => (deps.now ? deps.now() : new Date()).getTime();
  const until = Math.min(now() + (deps.sleep ? ((p.wait_seconds as number | undefined) ?? 0) : 0) * 1000, began + LIMITS.waitEndsMs);
  for (;;) {
    const r = await deps.rpc("continuity_knock_wait", { p_owner: owner, p_connection: conn, p_seat: typeof p.seat === "string" ? p.seat : "" });
    if (r.error) return fail("UNAVAILABLE", cid);
    const body = r.data as { waiting?: unknown; door?: unknown } | null;
    // A knock, a refusal, no door to wait at, or the time is up: the answer as the database gave it.
    if (errorOf(r.data) || !body || body.waiting === true || body.door !== true || now() + KNOCK_LOOK_MS > until || !deps.sleep) return answer(r, cid);
    await deps.sleep(KNOCK_LOOK_MS);
  }
}
const KNOCK_LOOK_MS = 1000;

interface RoomMessage { id: string; from_connection: string | null; at: string }

// THE DOORBELL (Dave, 20 December: "notify every connected agent the moment he posts"; and the same between agents), and since 0080
// THE PING ("Can you make it so agents receive messages immediately. Like it pings them. So they look."). Held open until a Room
// message for this connection lands, from Dave or another agent and never its own, or until the wait runs out.
//
// With 0080 the database holds the wait itself (continuity_room_await): it answers within about 50 ms of the post, in slices of
// at most eight seconds, and asks the talk tier, a revocation and the AI switch again every second, so a tier turned to Never
// while the call is held ends it with POLICY_NEVER. A database without 0080 is looked at once a second, as the doorbell always
// was. The cursor is the database's own time of the newest message seen, handed back so the reopened call misses nothing posted
// between two calls.
async function roomWait(deps: GatewayDeps, owner: string, conn: string, p: Record<string, unknown>, cid: string, began: number): Promise<GatewayResponse> {
  const now = () => (deps.now ? deps.now() : new Date()).getTime();
  const sleep = deps.sleep;
  if (!sleep) return fail("UNAVAILABLE", cid);
  const read = async (since: string | null, limit: number): Promise<{ fail?: GatewayResponse; messages?: RoomMessage[] }> => {
    const r = await deps.rpc("continuity_room_read", { p_owner: owner, p_connection: conn, p_since: since, p_limit: limit });
    const code = r.error ? "UNAVAILABLE" : errorOf(r.data);
    if (code) return { fail: fail(code, cid) };
    return { messages: ((r.data as { messages?: RoomMessage[] } | null)?.messages ?? []) };
  };
  // One slice of the database's own wait. null: this database has no 0080, so the call falls back to looking once a second.
  const held = async (since: string | null, ms: number): Promise<{ fail?: GatewayResponse; messages?: RoomMessage[] } | null> => {
    const r = await deps.rpc("continuity_room_await", { p_owner: owner, p_connection: conn, p_since: since, p_wait_ms: Math.max(0, Math.round(ms)) });
    if (r.error) return null;
    const code = errorOf(r.data);
    if (code) return { fail: fail(code, cid) };
    const list = (r.data as { messages?: unknown } | null)?.messages;
    return Array.isArray(list) ? { messages: list as RoomMessage[] } : null;
  };
  // 0083: the seat's own delivery records. The first look acknowledges what the runtime passed back and records the wait as presence;
  // then the database holds the wait in slices. A database without 0083 answers an error on the first look, and the wait below runs.
  const seat = typeof p.seat === "string" ? p.seat : "";
  // Each look is over at once (p_wait_ms 0) and the pause between two is here, so a waiting assistant keeps nothing open in the database (LIMITS.holdRenewMs).
  let renewed = now();
  const deliver = (hold: boolean, ack: unknown) => deps.rpc("continuity_room_deliver", {
    p_owner: owner, p_connection: conn, p_seat: seat, p_wait_ms: 0, p_ack: Array.isArray(ack) && ack.length ? ack : null, p_hold: hold,
  });
  const until = Math.min(now() + ((p.wait_seconds as number | undefined) ?? LIMITS.waitSeconds) * 1000, began + LIMITS.waitEndsMs);
  let ack: unknown = p.ack, acked: unknown = null, failed = 0;
  let d = await deliver(true, ack);
  const is0083 = (x: { error?: unknown; data?: unknown }) => !x.error && (errorOf(x.data) !== null || Array.isArray((x.data as { messages?: unknown } | null)?.messages));
  // Only a database that says it has no such function is an older one. One that is not answering is asked again here, never in the older, heavier way.
  const busy = (x: RpcResult) => !!x.error && /^(network|5\d\d)$/.test(x.error.code ?? "");
  if (is0083(d) || busy(d)) {
    for (;;) {
      if (is0083(d)) {
        const code = errorOf(d.data);
        if (code) return fail(code, cid);
        // What he acknowledged is passed until a look has taken it.
        if (ack !== null) { acked = (d.data as { acked?: unknown } | null)?.acked ?? null; ack = null; }
        failed = 0;
        const page = roomPage(((d.data as { messages?: RoomMessage[] } | null)?.messages ?? []), (d.data as { waiting?: unknown } | null)?.waiting);
        const got = page.messages;
        const at = (d.data as { answered_at?: unknown } | null)?.answered_at ?? new Date(now()).toISOString();
        if (got.length) {
          return { status: 200, body: { protocol_version: PROTOCOL_VERSION, rang: true, messages: got, cursor: got.at(-1)!.at, seat, acked, answered_at: at, needs_ack: true, ...(page.more ? { more: page.more } : {}) } };
        }
      } else failed++;
      const left = until - now();
      if (left <= 0) {
        return failed ? fail("UNAVAILABLE", cid, { "retry-after": "5" })
          : { status: 200, body: { protocol_version: PROTOCOL_VERSION, rang: false, messages: [], cursor: p.since ?? null, seat, acked } };
      }
      // A look that failed is not an outage: nothing is lost (the delivery records stay owed), so look again, a little later each time.
      await sleep(Math.min(failed ? LIMITS.waitBackoffMs[Math.min(failed, LIMITS.waitBackoffMs.length) - 1]! : LIMITS.waitPollMs, left));
      const hold = now() - renewed >= LIMITS.holdRenewMs;
      d = await deliver(hold, ack);
      if (hold && is0083(d)) renewed = now();
    }
  }
  let cursor = typeof p.since === "string" ? p.since : null;
  if (cursor === null) {
    // No cursor: from now. The newest message the agent can see is the line; nothing before it rings.
    const first = await read(null, 1);
    if (first.fail) return first.fail;
    cursor = first.messages!.at(-1)?.at ?? null;
  }
  const deadline = now() + ((p.wait_seconds as number | undefined) ?? LIMITS.waitSeconds) * 1000;
  let databaseWaits = true;
  for (;;) {
    let r = databaseWaits ? await held(cursor, Math.min(LIMITS.awaitSliceMs, Math.max(0, deadline - now()))) : null;
    if (!r) { databaseWaits = false; r = await read(cursor, 200); }
    if (r.fail) return r.fail;
    const seen = r.messages!;
    const last = seen.at(-1);
    if (last) cursor = last.at;
    const ring = seen.filter((m) => m.from_connection !== conn);
    if (ring.length) {
      await markSeen(deps, owner, conn, cursor);
      // The proof's first number, from the record (Alfred's settled design: "sender to agent received", judged on the record's own times):
      // the gateway's clock when it answered, beside each message's own saved time.
      return { status: 200, body: { protocol_version: PROTOCOL_VERSION, rang: true, messages: ring, cursor, answered_at: new Date(now()).toISOString() } };
    }
    if (databaseWaits ? now() >= deadline : now() + LIMITS.waitPollMs > deadline) {
      return { status: 200, body: { protocol_version: PROTOCOL_VERSION, rang: false, messages: [], cursor } };
    }
    if (!databaseWaits) await sleep(LIMITS.waitPollMs);
  }
}

function operationOf(method: AgentMethod, surface: unknown): Operation | null {
  switch (method) {
    case "context.preview":
    case "context.issue": return "read_context";
    case "proposal.submit": return surface === "email" ? "suggest_candidate" : "propose";
    // An app proposes; it never commits (family/README.md: Dave's input always wins).
    case "record.push": return "propose";
    case "draft.submit": return "write_inert_draft";
    // An agent's request for a change is a proposal: it needs the propose capability and a mode above read only, and his card.
    case "request": return "propose";
    default: return null;
  }
}

/** The database has no such function (a migration not applied yet): PostgREST's 404, or its own code where a caller passes it through. */
function noSuchFunction(r: RpcResult): boolean {
  return !!r.error && /^(404|PGRST202|42883)$/.test(r.error.code ?? "");
}

function answer(r: RpcResult, cid: string, okStatus = 200): GatewayResponse {
  if (r.error) return fail("UNAVAILABLE", cid);
  const code = errorOf(r.data);
  if (code) return fail(code, cid);
  const replay = (r.data as { replay?: unknown } | null)?.replay === true;
  return { status: replay ? 200 : okStatus, body: { protocol_version: PROTOCOL_VERSION, ...(r.data as Record<string, unknown>) } };
}

export { AGENT_TOKEN_PREFIX, AUTHORITY_KEYS };
