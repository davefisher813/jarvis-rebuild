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
  ACTION_OF, LIMITS, PARAM_SCHEMAS, PROTOCOL_ERRORS, PROTOCOL_VERSION, REQUEST_SCHEMA, isErrorCode, protocolError,
  type AgentMethod, type ErrorCode, type ProtocolError,
} from "./protocol";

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
  /** The build flags this deploy has on. Absent means none: record.push answers UNAVAILABLE. */
  flags?: ReadonlySet<Flag>;
}

export interface GatewayRequest {
  method: string;
  authorization: string | null;
  bodyText: string;
}

export interface GatewayResponse { status: number; body: unknown; headers?: Record<string, string> }

const AGENT_TOKEN_PREFIX = "jarvis_agent_";

function fail(code: ErrorCode, correlationId: string, extra?: Record<string, string>): GatewayResponse {
  const err: ProtocolError = protocolError(code, correlationId);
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
  if (req.method !== "POST") return { status: 405, body: protocolError("INVALID_PAYLOAD", cid) };
  if (new TextEncoder().encode(req.bodyText).length > LIMITS.requestBytes) return fail("INVALID_PAYLOAD", cid);

  let body: unknown;
  try { body = JSON.parse(req.bodyText); } catch { return fail("INVALID_PAYLOAD", cid); }
  const shape = validate(body, REQUEST_SCHEMA);
  if (!shape.ok) return fail("INVALID_PAYLOAD", cid);
  const { method, params = {} } = body as { method: AgentMethod; params?: unknown };

  // 2. The token. Only its hash ever touches the database.
  const auth = req.authorization ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token.startsWith(AGENT_TOKEN_PREFIX) || token.length < AGENT_TOKEN_PREFIX.length + 32) return fail("AUTH_REQUIRED", cid);
  const hash = await deps.sha256(token);
  const who = await deps.rpc("agent_resolve_token", { p_token_hash: hash });
  if (who.error) return fail("UNAVAILABLE", cid);
  const agent = who.data as ResolvedAgent | null;
  if (!agent || typeof agent.connection_id !== "string") return fail("AUTH_REQUIRED", cid);
  if (agent.status === "revoked") return fail("CONNECTION_REVOKED", cid);
  if (agent.status !== "connected") return fail("SCOPE_DENIED", cid);

  // 3. The bucket.
  const rate = await deps.rpc("agent_rate_take", { p_connection: agent.connection_id, p_cost: 1 });
  if (rate.error) return fail("UNAVAILABLE", cid);
  if (rate.data !== true) return fail("RATE_LIMITED", cid, { "retry-after": "5" });

  // 4. The params, strictly, and no authority anywhere in a payload.
  const pv = validate(params, PARAM_SCHEMAS[method]);
  if (!pv.ok) return fail("INVALID_PAYLOAD", cid);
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
    if (t.error) return fail("UNAVAILABLE", cid);
    if ((t.data as { tier?: unknown } | null)?.tier === "never") {
      await deps.rpc("access_denied_record", { p_owner: agent.owner_id, p_connection: agent.connection_id, p_method: method, p_code: "POLICY_NEVER" }).then(() => undefined, () => undefined);
      return fail("POLICY_NEVER", cid);
    }
  }

  const owner = agent.owner_id;
  const conn = agent.connection_id;
  const p = params as Record<string, unknown>;

  // 5. The function.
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
      const r = await deps.rpc("continuity_claim", { p_owner: owner, p_connection: conn, p_work: p.work_id, p_expected_version: p.expected_version });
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
    case "preflight": {
      const r = await deps.rpc("continuity_preflight", { p_owner: owner, p_connection: conn, p_operation: p.operation, p_work: p.work_id ?? null });
      return answer(r, cid);
    }
    case "request": {
      const r = await deps.rpc("continuity_request", {
        p_owner: owner, p_connection: conn,
        p_request: { request_id: p.request_id, operation: p.operation, payload: p.payload, ...(p.work_item_id ? { work_item_id: p.work_item_id } : {}), ...(p.reason ? { reason: p.reason } : {}) },
      });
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
    case "checkin":
      return answer(await deps.rpc("continuity_checkin", { p_owner: owner, p_connection: conn }), cid);
    case "room.post":
      return answer(await deps.rpc("continuity_room_post", { p_owner: owner, p_connection: conn, p_body: p.body, p_to: p.to ?? null, p_work: p.work_id ?? null }), cid, 201);
    case "room.read":
      return answer(await deps.rpc("continuity_room_read", { p_owner: owner, p_connection: conn, p_since: p.since ?? null, p_limit: p.limit ?? 50 }), cid);
    case "room.wait":
      return roomWait(deps, owner, conn, p, cid);
    case "connection.revoke":
      // A person revokes, from JARVIS, signed in as themselves. An agent
      // cannot revoke itself or anyone else through this door.
      return fail("SCOPE_DENIED", cid);
  }
}

interface RoomMessage { id: string; from_connection: string | null; at: string }

// THE DOORBELL (Dave, 20 December: "notify every connected agent the moment he posts"; and the same between agents). Held open
// until a Room message for this connection lands, from Dave or another agent and never its own, or until the wait runs out. Every
// look is continuity_room_read, so the visibility (to everyone, to it), the talk tier, a revocation and the AI switch are asked
// again each second: a tier turned to Never while the call is held ends it with POLICY_NEVER. The cursor is the database's own
// time of the newest message seen, handed back so the reopened call misses nothing posted between two calls.
async function roomWait(deps: GatewayDeps, owner: string, conn: string, p: Record<string, unknown>, cid: string): Promise<GatewayResponse> {
  const now = () => (deps.now ? deps.now() : new Date()).getTime();
  const sleep = deps.sleep;
  if (!sleep) return fail("UNAVAILABLE", cid);
  const read = async (since: string | null, limit: number): Promise<{ fail?: GatewayResponse; messages?: RoomMessage[] }> => {
    const r = await deps.rpc("continuity_room_read", { p_owner: owner, p_connection: conn, p_since: since, p_limit: limit });
    const code = r.error ? "UNAVAILABLE" : errorOf(r.data);
    if (code) return { fail: fail(code, cid) };
    return { messages: ((r.data as { messages?: RoomMessage[] } | null)?.messages ?? []) };
  };
  let cursor = typeof p.since === "string" ? p.since : null;
  if (cursor === null) {
    // No cursor: from now. The newest message the agent can see is the line; nothing before it rings.
    const first = await read(null, 1);
    if (first.fail) return first.fail;
    cursor = first.messages!.at(-1)?.at ?? null;
  }
  const deadline = now() + ((p.wait_seconds as number | undefined) ?? LIMITS.waitSeconds) * 1000;
  for (;;) {
    const r = await read(cursor, 200);
    if (r.fail) return r.fail;
    const seen = r.messages!;
    const last = seen.at(-1);
    if (last) cursor = last.at;
    const ring = seen.filter((m) => m.from_connection !== conn);
    if (ring.length) return { status: 200, body: { protocol_version: PROTOCOL_VERSION, rang: true, messages: ring, cursor } };
    if (now() + LIMITS.waitPollMs > deadline) return { status: 200, body: { protocol_version: PROTOCOL_VERSION, rang: false, messages: [], cursor } };
    await sleep(LIMITS.waitPollMs);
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

function answer(r: RpcResult, cid: string, okStatus = 200): GatewayResponse {
  if (r.error) return fail("UNAVAILABLE", cid);
  const code = errorOf(r.data);
  if (code) return fail(code, cid);
  const replay = (r.data as { replay?: unknown } | null)?.replay === true;
  return { status: replay ? 200 : okStatus, body: { protocol_version: PROTOCOL_VERSION, ...(r.data as Record<string, unknown>) } };
}

export { AGENT_TOKEN_PREFIX, AUTHORITY_KEYS };
