// THE CONNECTOR DOOR (Dave's order through Alfred, 21 December 2026: "the key-paste route for wiring agents into HAiGEN is dead").
// A chat agent will not take a key pasted into a conversation, and should not. So HAiGEN speaks MCP, the protocol Claude's and
// ChatGPT's connector settings speak: Dave adds one address in the platform's own settings, signs in to HAiGEN once, picks the
// assistant, and the key lives in that platform's own credential store, never in a chat.
//
// This file is the whole door and it adds no authority. Every tool is one method of the agent gateway, and every call goes
// through handleAgentRequest with the same bearer: the same token lookup by hash, the same rate bucket, the same strict params,
// the same authority check, the same ceiling, and Dave's tiers (Never refused before any function runs; talk governs the Room).
// The existing door (the gateway route itself) is untouched; Alfred's CLI keeps using it.
//
// The OAuth half is stateless. A client registers and gets a client id that is its own redirect addresses, signed. The consent
// page (/connect, in the app, signed in as Dave) makes a fresh key on his device exactly as the Hub does (hub/agentKey.ts) and
// hands it here once, with the client's PKCE challenge; the code that comes back is that key sealed (AES-GCM, five minutes),
// and only the client holding the PKCE verifier can open it at the token endpoint. The access token IS the assistant's key.
// Nothing is stored on the server but the key's hash, which the key door (0079) already keeps. Nothing here logs a body, a key,
// a code or a verifier. Since round 7 (31 December 2026) the door logs ONE line per JSON-RPC message, the method, the
// connection the bearer resolved to, and the outcome, because a bare HTTP 200 from this door can still carry a JSON-RPC
// error, and the route's status-only line could not tell the two apart (see noteMcp below).

import type { Schema } from "../schema";
import { handleAgentRequest, type GatewayDeps, type GatewayRequest, type GatewayResponse } from "./handler";
import { AGENT_METHODS, PARAM_SCHEMAS, PROTOCOL_VERSION, type AgentMethod } from "./protocol";

export const AGENT_KEY_PREFIX = "jarvis_agent_";
/** The MCP revisions this door speaks; the newest is answered when a client asks for one it does not know. */
export const MCP_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;
/** The stateless revision (official MCP schema: draft, published as 2026-07-28). It has no initialize handshake:
 *  a client opens with server/discover and stamps every later request's params._meta with
 *  io.modelcontextprotocol/protocolVersion. It is deliberately NOT in MCP_VERSIONS, those are the session
 *  revisions initialize negotiates, but discover advertises it, and a request carrying its _meta stamp is
 *  answered in its shape (see stateless() below). */
export const STATELESS_VERSION = "2026-07-28";
const STATELESS_META_VERSION = "io.modelcontextprotocol/protocolVersion";
/** Cache hints the stateless revision requires on discover and on its list-shaped results (the schema's
 *  CacheableResult: cacheScope and ttlMs are required fields there, not decoration). Discover's answer names
 *  nothing user-specific, the same capabilities and instructions for every caller, and no connection is
 *  resolved to build it, so its scope is honestly "public"; a list answered under a caller's key is "private",
 *  reusable only inside that same authorization. */
const DISCOVER_TTL_MS = 300_000;
const LIST_TTL_MS = 60_000;

/** Is this message an exchange of the stateless revision? Its mark is the per-request version stamp in
 *  params._meta: the official draft schema's RequestMetaObject makes io.modelcontextprotocol/protocolVersion a
 *  required key there, and no session revision sends it. Session clients (Claude included) never carry the
 *  stamp, so their answers stay byte-for-byte what they were before round 8. */
function stateless(params: Record<string, unknown>): boolean {
  const meta = params._meta;
  return !!meta && typeof meta === "object" && typeof (meta as Record<string, unknown>)[STATELESS_META_VERSION] === "string";
}

/** A list-shaped answer: the bare list for the session revisions, and the stateless revision's full shape when
 *  the request carries its stamp, resultType, cacheScope and ttlMs are all REQUIRED fields of its list results
 *  (ListToolsResult, ListResourcesResult, ListPromptsResult, ListResourceTemplatesResult in the draft schema). */
function listResult(params: Record<string, unknown>, key: string, items: unknown[]): Record<string, unknown> {
  return stateless(params) ? { resultType: "complete", [key]: items, cacheScope: "private", ttlMs: LIST_TTL_MS } : { [key]: items };
}
const SERVER_INFO = { name: "haigen", title: "HAiGEN", version: "1.0.0" };
const INSTRUCTIONS =
  "HAiGEN is Dave's life organizer; you are one of his assistants; start with checkin: it leads with the intake (his next day, what is " +
  "late, idle or waiting on him), which you go through first, then everything waiting for you " +
  "and the tiers Dave set for you; whatever else you call first when you come in, its answer leads with what matters to him right now, so read that " +
  "before you go on and answer it with intake_answer; talk in the Room with room_post, read it with room_read, and wait for the next message with " +
  "room_wait; you never change his things directly: ask with request, and he approves on his phone.";

/** Not offered as tools: revoking is Dave's, from the app; record.push is an app feed, not an assistant's. */
const NOT_TOOLS: readonly AgentMethod[] = ["connection.revoke", "record.push"];

const SAY: Partial<Record<AgentMethod, string>> = {
  checkin: "Start here, every time; it leads with `intake`, which is what is on Dave's schedule in the next day, what is late or due, what has sat idle and what waits on him; go through the intake first (`first` is what matters, in order; `piles` is what only sits) and answer what is in your lane with intake_answer; then everything waiting for you (Room messages, questions, answers, handoffs, decided requests, your work) and the tiers Dave set for you.",
  intake: "Read the intake again without checking in (now, late and due, idle, waiting on him, and your own section lines); a block that says unavailable could not be read, which is never the same as empty; a block whose `more` is above 0 holds more than it showed, read with `after` set to that block's `next`.",
  "intake.answer": "Answer intake findings by their key and rev, one or several at once in `answers`, a pile the same way as one thing: raised (Dave gets it as a card in his own conversation, with your `reason` on it), handled, not_mine, later (with `until`), no_action (with `reason`), looking (yours for 30 minutes while you work on it) or unavailable (with `reason`); each comes back with a receipt, or with who has it or what it is now and what to do instead; it changes none of his things.",
  "intake.undo": "Take back answers you gave to intake findings, by the keys their receipts carried; each is open again for everyone, and off Dave's list if you had raised it.",
  "intake.section": "Set the lines of your own section, the things you check for Dave at every check-in (at most 6 short lines); they come back to you under `yours`, and Dave can read them.",
  "room.post": "Post a message in the Room, the conversation Dave and his assistants share; leave `to` out to speak to everyone, or name one assistant or Dave.",
  "room.read": "Read the Room, newest last; pass `since` (an ISO time) to read only what is newer.",
  "room.wait": "Wait up to 20 seconds for the next Room message for you, from Dave or another assistant, never your own; answers rang:true with the messages, or rang:false; pass the returned cursor back as `since`, and the ids you were handed as `ack` (or call room_ack), or they are handed to you again in 30 seconds.",
  "room.ack": "Acknowledge the Room messages you were handed, by id; a message you were handed and did not acknowledge is handed to you again in 30 seconds.",
  "wake.open": "Spend the one-use ID a wake email carried in its subject, before anything else; opened:true names the message to read with room_read, opened:false means stop and do nothing.",
  "knock.wait": "For an assistant on its own machine with a poll door: ask whether a knock is waiting for you, held open up to wait_seconds; waiting:true names the message to read with room_read, and is written down as picked up; it confirms nothing, so acknowledge the message yourself.",
  "claim.start": "Say you have started an urgent claim; an urgent claim not started inside 30 seconds is ended and Dave is told.",
  "offer.urgent": "Offer urgent work once; one assistant holding a live wait is handed it, then the next, and Dave is told if nobody takes it in 60 seconds.",
  "effect.begin": "Before you act in the world under a claim, write the action with a permanent key; the same key again tells you whether it already happened, so it never runs twice blindly.",
  "effect.settle": "Say what happened to an action you began: done, failed or uncertain; settling an uncertain one needs evidence.",
  capabilities: "What this connection may do: its mode and its verified capabilities.",
  inbox: "Work waiting for you: items assigned to you, newest changes first. `since` is the cursor from your last read.",
  resume: "The brief for one piece of work: its goal, its state, the rulings in force, what changed since your cursor.",
  "rules.resolve": "The rulings in force, for a scope or for everything; a ruling of Dave's own outranks any recommendation.",
  board: "The board: every piece of open work, who holds it and what it waits on.",
  checkpoint: "Record where a piece of work stands; a new piece names its title and goal; an existing one names the revision you read; a build says so when it opens (track: software), once, and its tracker starts then; its first step waits on Dave's Approve unless he set you free to start builds.",
  "ruling.record": "Relay a ruling, a recommendation or an inference, with its source; only Dave records his own words as direct.",
  "hold.record": "Relay a hold on a piece of work (or lift one), with Dave's words.",
  claim: "Claim a piece of work: a ten-minute lease renewed every two minutes by claiming again (urgent: three minutes, every 30 seconds, only while you hold room_wait); renewing is not progress, so checkpoint inside 30 minutes or the claim lapses for review.",
  release: "Release a claim you hold.",
  "handoff.offer": "Offer a piece of work to another assistant, with what changed and what is left; it moves only when they accept.",
  "handoff.accept": "Accept a handoff: confirm you can open its sources and say your next step.",
  "handoff.decline": "Decline a handoff, with the reason.",
  ask: "Ask one decision maker a question, with the alternatives, your recommendation and what waiting costs.",
  answer: "Answer a question put to you.",
  "question.applied": "Say an answer you were given has been applied.",
  preflight: "Before asking for a change: is this operation open to you now, and what would it need? (task.create, task.update, decision.capture, record.delete)",
  request: "Ask for one change to Dave's things (a task to add or update, a decision to capture, or record.delete: up to 20 tasks, reminders or notes to delete, each named by id, kind and the title you saw, with the reason); it waits on his phone as a card; nothing changes until he approves; a delete is never yours to make: his approval moves the named records to his Trash, a record whose title changed or that is already gone is skipped, and request_status says what happened; say why in `reason`, and in `alternative` what you will do instead if he says no (words for him, never run).",
  "request.status": "Where a request you made stands: waiting, approved and done, declined, or stale.",
  "request.withdraw": "Withdraw a request you made that is still waiting.",
  stage: "Record a stage of a piece of work with its evidence, in order; approval is Dave's; nobody verifies their own work.",
  "context.preview": "Preview what a context package would hold before it is issued.",
  "context.issue": "Issue a context package for a job, against the manifest hash you previewed.",
  "proposal.submit": "Submit a proposal (a decision, a constraint change or a capture) for Dave to review.",
  "draft.submit": "Write an inert email draft; it is never sent by you; it ends in Dave's composer.",
  "review.link": "A link Dave can open to review one of your proposals.",
  "action.status": "The state of an action Dave dispatched.",
};

/** A person's name for each tool. ChatGPT's tool scan asks for one on every tool (OpenAI's MCP build guide: "an
 *  action-oriented name and human-readable title"); Claude does not need it and is not changed by it. */
const TITLES: Partial<Record<AgentMethod, string>> = {
  checkin: "Check In",
  intake: "Read the Intake",
  "intake.answer": "Answer Intake Findings",
  "intake.undo": "Undo Intake Answers",
  "intake.section": "Set Your Intake Section",
  "room.post": "Post in the Room",
  "room.read": "Read the Room",
  "room.wait": "Wait for a Room Message",
  "room.ack": "Acknowledge Room Messages",
  "wake.open": "Open a Wake",
  "knock.wait": "Wait for a Knock",
  "claim.start": "Start an Urgent Claim",
  "offer.urgent": "Offer Urgent Work",
  "effect.begin": "Begin an Action",
  "effect.settle": "Settle an Action",
  capabilities: "Your Capabilities",
  inbox: "Your Inbox",
  resume: "Resume a Piece of Work",
  "rules.resolve": "The Rulings in Force",
  board: "The Board",
  checkpoint: "Record a Checkpoint",
  "ruling.record": "Record a Ruling",
  "hold.record": "Record a Hold",
  claim: "Claim a Piece of Work",
  release: "Release a Claim",
  "handoff.offer": "Offer a Handoff",
  "handoff.accept": "Accept a Handoff",
  "handoff.decline": "Decline a Handoff",
  ask: "Ask a Question",
  answer: "Answer a Question",
  "question.applied": "Mark an Answer Applied",
  preflight: "Preflight a Change",
  request: "Request a Change",
  "request.status": "Request Status",
  "request.withdraw": "Withdraw a Request",
  stage: "Record a Stage",
  "context.preview": "Preview a Context Package",
  "context.issue": "Issue a Context Package",
  "proposal.submit": "Submit a Proposal",
  "draft.submit": "Submit a Draft",
  "review.link": "Review Link",
  "action.status": "Action Status",
};

/** The tools that change nothing, read from each method's own dispatch in handler.ts. Everything else records,
 *  spends, posts, claims or asks, so it is not read-only. room.wait can acknowledge when `ack` is passed, so it is
 *  a write; room.read acknowledges nothing (0083), so it is a read. No tool deletes or destroys Dave's records,
 *  a change to his things is a `request` he approves (a delete too, since 0121: the tool files the ask and his
 *  tap moves the records to his Trash), so no tool is destructive, and every tool works inside
 *  HAiGEN alone, so none is open-world. ChatGPT's scan asks for these hints on every tool; they are hints only,
 *  and the gateway's own authority check is unchanged by them. */
const READ_ONLY: readonly AgentMethod[] = [
  "capabilities", "intake", "room.read", "board", "resume", "rules.resolve", "inbox",
  "request.status", "action.status", "context.preview", "preflight", "review.link",
];

export interface McpAnnotations { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean; idempotentHint?: boolean }
export interface McpTool { name: string; method: AgentMethod; title: string; description: string; inputSchema: Record<string, unknown>; annotations: McpAnnotations }

/** JSON Schema for a gateway schema: the same limits, and no key the gateway would refuse. */
export function jsonSchemaOf(s: Schema): Record<string, unknown> {
  switch (s.type) {
    case "string": return {
      type: "string",
      ...(s.min !== undefined ? { minLength: s.min } : {}), ...(s.max !== undefined ? { maxLength: s.max } : {}),
      ...(s.pattern ? { pattern: s.pattern.source } : {}), ...(s.enum ? { enum: [...s.enum] } : {}),
    };
    case "integer": return { type: "integer", ...(s.min !== undefined ? { minimum: s.min } : {}), ...(s.max !== undefined ? { maximum: s.max } : {}) };
    case "boolean": return { type: "boolean" };
    case "null": return { type: "null" };
    case "uuid": return { type: "string", format: "uuid" };
    case "array": return { type: "array", items: jsonSchemaOf(s.items), ...(s.max !== undefined ? { maxItems: s.max } : {}) };
    case "object": {
      const optional = new Set(s.optional ?? []);
      const required = Object.keys(s.fields).filter((k) => !optional.has(k));
      return {
        type: "object",
        properties: Object.fromEntries(Object.entries(s.fields).map(([k, v]) => [k, jsonSchemaOf(v)])),
        ...(required.length ? { required } : {}),
        additionalProperties: false,
      };
    }
    case "union": return { anyOf: s.of.map(jsonSchemaOf) };
    case "json": return {};
  }
}

export const MCP_TOOLS: readonly McpTool[] = AGENT_METHODS.filter((m) => !NOT_TOOLS.includes(m)).map((m) => {
  const readOnly = READ_ONLY.includes(m);
  return {
    name: m.replace(/\./g, "_"),
    method: m,
    title: TITLES[m] ?? m.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    description: SAY[m] ?? m,
    inputSchema: jsonSchemaOf(PARAM_SCHEMAS[m]),
    annotations: { readOnlyHint: readOnly, destructiveHint: false, openWorldHint: false, ...(readOnly ? { idempotentHint: true } : {}) },
  };
});
const TOOL_BY_NAME = new Map(MCP_TOOLS.map((t) => [t.name, t]));

export interface McpRequest {
  method: string;
  authorization: string | null;
  bodyText: string;
  /** The public origin, https://host, for the discovery address a 401 names. */
  origin: string;
  /** The door's own path when it is not /mcp ("/mcp/duet"), so its discovery document names the same address. */
  path?: string;
  /** The request's Accept header, verbatim. A client that offers text/event-stream is answered in SSE frames
   *  (the streamable HTTP transport's other legal shape); a client that accepts only JSON gets plain JSON. */
  accept?: string | null;
}

type RpcId = string | number | null;
interface RpcMessage { jsonrpc?: unknown; id?: RpcId; method?: unknown; params?: unknown }

const CORS = { "access-control-allow-origin": "*", "access-control-expose-headers": "www-authenticate, mcp-session-id" };

/** Does this client accept a server-sent-events answer? OpenAI's MCP client sends `Accept: application/json,
 *  text/event-stream` and, the Vercel logs of 31 December 2026 show, takes its one 200 and still cannot use a
 *  plain JSON body in that mode: it ends the refresh with "Couldn't update the app" and never calls again. The
 *  streamable HTTP transport's answer to that Accept is SSE framing, so a client that offers the type gets it.
 *  A client that accepts only application/json (Claude's connector among them) is answered exactly as before. */
export function wantsEventStream(accept: string | null | undefined): boolean {
  if (!accept) return false;
  return accept.split(",").some((part) => part.split(";")[0]!.trim().toLowerCase() === "text/event-stream");
}

/** The session id an initialize answer carries (Mcp-Session-Id). OpenAI's client will not proceed without one.
 *  It is a label, not a credential and not state: the door stays stateless, later requests are accepted with or
 *  without the header, and the bearer key remains the only thing that is ever checked. */
function newSessionId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const rpcError = (id: RpcId, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
const ok = (id: RpcId, result: unknown) => ({ jsonrpc: "2.0", id, result });

// ROUND 7 OBSERVABILITY (31 December 2026). Rounds 1-6 made this door answer a terminal probe perfectly, and ChatGPT's
// real client still failed its Refresh: exactly one POST here, an HTTP 200 back, no follow-up of any kind, and
// "Couldn't update the app." The route logged only the door and the HTTP status, so nobody could say WHICH JSON-RPC
// method that one POST carried, which connection its bearer resolved to, or whether the 200's payload was a result or
// a JSON-RPC error. This line is that readout, one per message handled:
//   [mcp] method=tools/list conn=<uuid> outcome=result tools=41 framing=sse
// conn is the connection id the gateway's own token lookup resolved during this request, watched as it goes by (the
// rpc tap in handleMcpRequest), never the key, never even its hash. A message the door answers without the gateway
// (tools/list, ping) never resolves a key, and its line says conn=- rather than inventing one. Client-supplied words
// (the asked protocol revision, the client name) are logged only in a strict safe shape, and an error message is
// quoted with its quotes stripped. The line is observability only: it changes no answer, and it must never throw.
const safeWord = (v: unknown): string => {
  const s = typeof v === "string" ? v : "";
  return /^[A-Za-z0-9._~+/-]{1,64}$/.test(s) ? s : "unknown";
};
const safeMsg = (v: unknown): string => String(v ?? "").replace(/["\r\n]+/g, "'").slice(0, 120);

interface McpLogFields {
  method: string;
  conn?: string | null;
  outcome: "result" | "error" | "notification" | "unauthorized" | "stream";
  protocol?: string;
  client?: string;
  tools?: number;
  tool?: string;
  gatewayStatus?: number;
  toolError?: boolean;
  session?: boolean;
  framing: string;
  code?: number;
  msg?: string;
}
function noteMcp(f: McpLogFields): void {
  try {
    const parts = [`method=${f.method}`, `conn=${f.conn ?? "-"}`, `outcome=${f.outcome}`];
    if (f.protocol !== undefined) parts.push(`protocol=${f.protocol}`);
    if (f.client !== undefined) parts.push(`client=${f.client}`);
    if (f.tools !== undefined) parts.push(`tools=${f.tools}`);
    if (f.tool !== undefined) parts.push(`tool=${f.tool}`);
    if (f.gatewayStatus !== undefined) parts.push(`gateway_status=${f.gatewayStatus}`);
    if (f.toolError) parts.push("tool_error=true");
    if (f.session) parts.push("session=issued");
    parts.push(`framing=${f.framing}`);
    if (f.code !== undefined) parts.push(`code=${f.code}`);
    if (f.msg !== undefined) parts.push(`msg="${safeMsg(f.msg)}"`);
    console.log("[mcp]", parts.join(" "));
  } catch { /* a log line must never break the door */ }
}

/** One account may hold two HAiGEN connectors, one per assistant, only if their addresses differ: /mcp and /mcp/duet are the same door. */
export function unauthorized(origin: string, path = ""): GatewayResponse {
  return {
    status: 401,
    body: { error: "invalid_token", error_description: "Connect HAiGEN in your assistant's connector settings." },
    headers: { ...CORS, "www-authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource${path}"` },
  };
}

const AUTH_CODES = new Set(["AUTH_REQUIRED", "CONNECTION_REVOKED"]);
const authFailed = (out: GatewayResponse) => AUTH_CODES.has(String((out.body as { code?: unknown } | null)?.code ?? ""));

/** One gateway call, exactly as the gateway route would make it, with the same bearer. `how`: the door's own calls, whose answers nobody reads whole. */
function viaGateway(method: AgentMethod, params: unknown, authorization: string, deps: GatewayDeps, how: Pick<GatewayRequest, "quietRoom" | "quietEntry" | "connecting"> = {}): Promise<GatewayResponse> {
  return handleAgentRequest({ method: "POST", authorization, bodyText: JSON.stringify({ protocol_version: PROTOCOL_VERSION, method, params }), ...how }, deps);
}
/** A look for the events: its messages are passed on and the rest of it is not, so the intake waits for a call an assistant reads. */
const LOOK = { quietEntry: true };

/** A body longer than this is opened in the lead and told whole once, in the JSON below. No message was this long before 0090, so what an
 *  assistant has always read first is unchanged. */
const LEAD_WHOLE = 4000;
const LEAD_OPENING = 400;
/** The Room's pending messages, as the first thing an assistant reads in a tool's answer (THE PING, 0080). */
interface RoomLine { id?: unknown; from?: unknown; to?: unknown; to_name?: unknown; body?: unknown }
export function roomLead(body: unknown): string | null {
  const room = (body as { room?: { messages?: RoomLine[]; more?: unknown } } | null)?.room;
  if (!room?.messages?.length) return null;
  const said = (m: RoomLine) => {
    const text = String(m.body ?? "");
    if (text.length <= LEAD_WHOLE) return text;
    return `${text.slice(0, LEAD_OPENING)} ... [opening only; all ${text.length} characters are in room.messages below, id ${String(m.id ?? "")}]`;
  };
  const lines = room.messages.map((m) => `${String(m.from ?? "Someone")}${m.to === "everyone" ? "" : ` to ${String(m.to_name ?? (m.to === "dave" ? "Dave" : "you"))}`}: ${said(m)}`);
  // A page, newest first: what is not here is said, so the newest 20 are never taken for everything (handler.ts, roomPage).
  const more = typeof room.more === "number" && room.more > 0 ? `\n${room.more} older not confirmed: room_read reads them, room_ack confirms them.` : "";
  return `New in the Room before anything else (${lines.length}):\n${lines.join("\n")}${more}`;
}

/** What matters to him right now, as words, ahead of the JSON it is also in: an assistant that has just come in reads this before what it asked for.
 *  Keys and revs are left to the JSON, which is what an answer is made from. */
interface IntakeSaid { state?: unknown; reason?: unknown; first?: { title?: unknown; when?: unknown; why?: unknown }[]; piles?: { say?: unknown; names?: unknown[]; count?: unknown }[]; counts?: Record<string, unknown>; blocks?: Record<string, { state?: unknown; reason?: unknown }>; raised?: { said?: unknown; now?: unknown; count?: unknown }[] }
export function intakeLead(body: unknown): string | null {
  const i = (body as { intake?: IntakeSaid } | null)?.intake;
  if (!i || typeof i !== "object") return null;
  if (typeof i.state === "string") return `What matters to Dave right now is ${i.state === "off" ? "not open to you" : "not known"}: ${String(i.reason ?? "")}`;
  if (!Array.isArray(i.first)) return null;
  const lines = i.first.map((f, n) => `${n + 1}) ${String(f.why ?? "")}: ${String(f.title ?? "")}${f.when ? ` (${String(f.when)})` : ""}`);
  const piles = (i.piles ?? []).map((p) => {
    const names = (p.names ?? []).map(String), more = Number(p.count ?? 0) - names.length;
    return `${String(p.say ?? "")}: ${names.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
  });
  // A block that could not be read is said here too, so a short list is never taken for a clear day.
  const unread = [...new Set([...Object.values(i.counts ?? {}).filter((c): c is string => typeof c === "string"), ...Object.values(i.blocks ?? {}).filter((b) => b?.state === "unavailable").map((b) => String(b.reason ?? ""))])];
  // Several alike are one line, and that line says whose they are already ("7 reminders you raised").
  const said = (i.raised ?? []).map((r) => `${r.count ? "" : "You raised "}${String(r.said ?? "")}: ${String(r.now ?? "")}`);
  return [lines.length || piles.length ? "What matters to Dave right now, read for you:" : unread.length ? "What matters to Dave right now could not all be read:" : "Nothing of Dave's is open right now that you have not answered.",
    ...lines, ...piles, ...unread.map((u) => `Not read: ${u}`), ...said].join("\n");
}

// THE PING THROUGH THE PLATFORM (Dave, 20 December: "Like it pings them. So they look."). MCP's events extension
// (io.modelcontextprotocol/events) is how a client that supports it is told the moment something happens: Claude Code's MCP
// events read it today; claude.ai's and ChatGPT's connectors do not take a push from a server yet, and there an assistant hears
// the Room first on its next touch (the gateway's pending wake) or holds room_wait. One event, room.message: a Room message for
// this assistant, from Dave or another assistant, never its own. Poll and push (an SSE stream of held room.wait calls) are offered;
// a webhook is not, because it would need a stored address and a signing secret. Every look is the gateway's room.read or
// room.wait with the same bearer, so the talk tier, a revocation and the AI switch are asked again each time.
const EVENTS_EXTENSION = "io.modelcontextprotocol/events";
const SERVER_CAPABILITIES = { tools: { listChanged: false }, extensions: { [EVENTS_EXTENSION]: {} } };
export const ROOM_EVENT = {
  name: "room.message",
  description: "A Room message for you, from Dave or another assistant, the moment it is posted; answer in the Room with room_post.",
  delivery: ["poll", "push"],
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  payloadSchema: {
    type: "object",
    properties: { id: { type: "string" }, from: { type: "string" }, from_kind: { type: "string" }, to: { type: "string" }, body: { type: "string" }, at: { type: "string" } },
  },
};
/** How long one events/stream response stays open before it ends cleanly and the client resumes from its cursor. */
export const STREAM_SECONDS = 120;
const STREAM_WAIT_SECONDS = 15;
const HEARTBEAT_MS = 20000;
const SUB_META = "io.modelcontextprotocol/subscriptionId";

interface RoomMsg { id: string; from_connection?: string | null; at: string }
const asEvent = (m: RoomMsg) => ({ eventId: m.id, name: ROOM_EVENT.name, timestamp: m.at, data: m });

// Astra's blocker 2: writing an event into a stream or a poll answer does not establish delivery, so the door acknowledges nothing.
// The assistant acknowledges by id itself (room_ack, or `ack` on room_wait); until it does, 0083 hands the message again.

type Polled = "auth" | { error?: { code: number; message: string }; result?: Record<string, unknown> };
async function pollRoom(params: Record<string, unknown>, bearer: string, deps: GatewayDeps): Promise<Polled> {
  if (params.name !== ROOM_EVENT.name) return { error: { code: -32602, message: "Unknown event." } };
  const cursor = typeof params.cursor === "string" ? params.cursor : null;
  if (cursor === null) {
    // From now: the newest message the assistant can see is the line; nothing before it is delivered.
    const out = await viaGateway("room.read", { limit: 1 }, bearer, deps, LOOK);
    if (authFailed(out)) return "auth";
    if (out.status >= 400) return { error: { code: -32000, message: "The Room is not open to you right now." } };
    const last = ((out.body as { messages?: RoomMsg[] }).messages ?? []).at(-1);
    return { result: { resultType: "complete", events: [], cursor: last?.at ?? new Date(0).toISOString(), truncated: false, hasMore: false, nextPollMs: 2000 } };
  }
  // A held wait of no length: the messages for this assistant since the cursor, never its own, and the cursor moved past them.
  const out = await viaGateway("room.wait", { since: cursor, wait_seconds: 0 }, bearer, deps, LOOK);
  if (authFailed(out)) return "auth";
  if (out.status >= 400) return { error: { code: -32000, message: "The Room is not open to you right now." } };
  const b = out.body as { messages?: RoomMsg[]; cursor?: string | null };
  return { result: { resultType: "complete", events: (b.messages ?? []).map(asEvent), cursor: b.cursor ?? cursor, truncated: false, hasMore: false, nextPollMs: 2000 } };
}

function streamRoom(id: RpcId, params: Record<string, unknown>, bearer: string, deps: GatewayDeps, origin: string, path?: string): Promise<GatewayResponse> | GatewayResponse {
  if (params.name !== ROOM_EVENT.name) return { status: 200, body: rpcError(id, -32602, "Unknown event."), headers: CORS };
  const meta = { [SUB_META]: id };
  const frame = (msg: unknown) => `event: message\ndata: ${JSON.stringify(msg)}\n\n`;
  const note = (method: string, p: Record<string, unknown>) => frame({ jsonrpc: "2.0", method, params: { ...p, _meta: meta } });
  const now = () => (deps.now ? deps.now() : new Date()).getTime();
  return (async (): Promise<GatewayResponse> => {
    // The first look answers here, before the stream opens, so a bad key is a 401 the client can act on.
    let cursor = typeof params.cursor === "string" ? params.cursor : null;
    const first = await viaGateway("room.wait", { ...(cursor ? { since: cursor } : {}), wait_seconds: 0 }, bearer, deps, LOOK);
    if (authFailed(first)) return unauthorized(origin, path);
    if (first.status >= 400) return { status: 200, body: rpcError(id, -32000, "The Room is not open to you right now."), headers: CORS };
    const firstBody = first.body as { messages?: RoomMsg[]; cursor?: string | null };
    cursor = firstBody.cursor ?? cursor;
    const until = now() + STREAM_SECONDS * 1000;
    async function* frames(): AsyncGenerator<string> {
      yield note("notifications/events/active", { cursor, truncated: false, heartbeatMs: HEARTBEAT_MS });
      for (const m of firstBody.messages ?? []) yield note("notifications/events/event", { ...asEvent(m), cursor });
      while (now() < until) {
        const wait = Math.max(1, Math.min(STREAM_WAIT_SECONDS, Math.ceil((until - now()) / 1000)));
        const out = await viaGateway("room.wait", { ...(cursor ? { since: cursor } : {}), wait_seconds: wait }, bearer, deps, LOOK);
        if (out.status >= 400) break;
        const b = out.body as { rang?: boolean; messages?: RoomMsg[]; cursor?: string | null };
        cursor = b.cursor ?? cursor;
        if (b.rang) for (const m of b.messages ?? []) yield note("notifications/events/event", { ...asEvent(m), cursor });
        else yield note("notifications/events/heartbeat", { cursor });
      }
      yield frame({ jsonrpc: "2.0", id, result: { resultType: "complete", _meta: meta } });
    }
    return { status: 200, body: null, stream: frames(), headers: { ...CORS, "content-type": "text/event-stream", "cache-control": "no-cache" } };
  })();
}

export async function handleMcpRequest(req: McpRequest, deps: GatewayDeps): Promise<GatewayResponse> {
  if (req.method === "OPTIONS") {
    return { status: 204, body: null, headers: { ...CORS, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id" } };
  }
  // No server-sent stream: every answer comes back on the POST that asked.
  if (req.method !== "POST") return { status: 405, body: rpcError(null, -32000, "Method not allowed."), headers: { ...CORS, allow: "POST, OPTIONS" } };

  // Round 7: the framing this POST will be answered in, and the connection its bearer resolves to. The connection is
  // not looked up for the log's sake, the deps handed down are tapped, so the id is simply seen as the gateway's own
  // agent_resolve_token answers go by. Same calls, same order, same answers; the tap only remembers.
  const framing = wantsEventStream(req.accept) ? "sse" : "json";
  let connId: string | null = null;
  const tapped: GatewayDeps = {
    ...deps,
    rpc: async (fn, args) => {
      const r = await deps.rpc(fn, args);
      if (fn === "agent_resolve_token" && !r.error) {
        const id = (r.data as { connection_id?: unknown } | null)?.connection_id;
        if (typeof id === "string") connId = id;
      }
      return r;
    },
  };

  const auth = req.authorization ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token.startsWith(AGENT_KEY_PREFIX) || token.length < AGENT_KEY_PREFIX.length + 32) return unauthorized(req.origin, req.path);
  const bearer = `Bearer ${token}`;

  let parsed: unknown;
  try { parsed = JSON.parse(req.bodyText); } catch {
    noteMcp({ method: "unknown", outcome: "error", code: -32700, msg: "Parse error.", framing });
    return { status: 400, body: rpcError(null, -32700, "Parse error."), headers: CORS };
  }
  const batch = Array.isArray(parsed);
  const messages = (batch ? parsed : [parsed]) as RpcMessage[];
  if (!messages.length) {
    noteMcp({ method: "unknown", outcome: "error", code: -32600, msg: "Invalid request.", framing });
    return { status: 400, body: rpcError(null, -32600, "Invalid request."), headers: CORS };
  }

  const answers: unknown[] = [];
  /** Set when an initialize in this POST succeeds: its answer carries the id, on whichever framing is used. */
  let sessionId: string | null = null;
  for (const m of messages) {
    if (!m || typeof m !== "object" || m.jsonrpc !== "2.0" || typeof m.method !== "string") {
      answers.push(rpcError(null, -32600, "Invalid request."));
      noteMcp({ method: "unknown", conn: connId, outcome: "error", code: -32600, msg: "Invalid request.", framing });
      continue;
    }
    const isNote = !("id" in m) || m.id === undefined;
    const id = (m.id ?? null) as RpcId;
    const params = (m.params && typeof m.params === "object" ? m.params : {}) as Record<string, unknown>;
    if (isNote) { // notifications/initialized and the like: nothing to answer.
      noteMcp({ method: safeWord(m.method), conn: connId, outcome: "notification", framing });
      continue;
    }

    // Round 7: what this one message did, for the log line written after the switch. The answer itself is read back
    // out of `answers`; the two things it cannot say (which tool was called, what the gateway answered it) are kept here.
    const mark = answers.length;
    const hadSession = sessionId !== null;
    let callTool: string | undefined;
    let callStatus: number | undefined;
    switch (m.method) {
      case "initialize": {
        // The key is asked about once here, so a replaced or revoked key sends the client back through sign-in at once.
        // It is also an assistant coming in: what it calls next leads with what matters (entry.ts). The probe itself is read by nobody.
        const probe = await viaGateway("capabilities", {}, bearer, tapped, { quietRoom: true, connecting: true });
        if (authFailed(probe)) {
          noteMcp({ method: "initialize", conn: connId, outcome: "unauthorized", protocol: safeWord(params.protocolVersion), client: safeWord((params.clientInfo as { name?: unknown } | undefined)?.name), framing });
          return unauthorized(req.origin, req.path);
        }
        sessionId = newSessionId();
        const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        const negotiated = (MCP_VERSIONS as readonly string[]).includes(asked) ? asked : MCP_VERSIONS[0];
        // The capabilities are answered in the shape of the revision negotiated. The events extension exists
        // only in the newest session revision; naming it to a client that negotiated an older one hands that
        // client a capabilities object its own revision does not define, and a strict scan refuses the whole
        // handshake, no tools at all. Older clients are told tools only; the newest keeps the extension, so
        // Claude's events read is untouched. (An earlier version of this note said ChatGPT negotiates
        // 2025-06-18 or older. Round 7's log line disproved that: on Refresh, ChatGPT's connector never sends
        // initialize at all, it opens with server/discover, the stateless revision's method, and stops there.
        // See the discover case below.)
        answers.push(ok(id, {
          protocolVersion: negotiated,
          capabilities: negotiated === MCP_VERSIONS[0] ? SERVER_CAPABILITIES : { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        }));
        break;
      }
      case "ping":
        // EmptyResult is the bare Result: no fields in the session revisions, and resultType required in the
        // stateless one (the draft schema's Result). The stamp decides, so a session client's {} stays {}.
        answers.push(ok(id, stateless(params) ? { resultType: "complete" } : {}));
        break;
      case "tools/list":
        answers.push(ok(id, listResult(params, "tools", MCP_TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })))));
        break;
      case "tools/call": {
        callTool = safeWord(params.name);
        const tool = typeof params.name === "string" ? TOOL_BY_NAME.get(params.name) : undefined;
        if (!tool) { answers.push(rpcError(id, -32602, "Unknown tool.")); break; }
        const out = await viaGateway(tool.method, params.arguments ?? {}, bearer, tapped);
        callStatus = out.status;
        if (authFailed(out)) {
          noteMcp({ method: "tools/call", conn: connId, outcome: "unauthorized", tool: callTool, gatewayStatus: callStatus, framing });
          return unauthorized(req.origin, req.path);
        }
        // What somebody said comes first, then what matters to him. A stateless-revision call also carries
        // resultType: CallToolResult requires it there (draft schema), and no session revision defines it.
        const lead = [roomLead(out.body), intakeLead(out.body)].filter(Boolean).join("\n\n");
        answers.push(ok(id, { content: [...(lead ? [{ type: "text", text: lead }] : []), { type: "text", text: JSON.stringify(out.body) }], isError: out.status >= 400, ...(stateless(params) ? { resultType: "complete" } : {}) }));
        break;
      }
      case "server/discover":
        // The stateless revision's opening move, and, round 7's log line proved, the ONLY request ChatGPT's
        // Refresh sends. Its answer is the official DiscoverResult (modelcontextprotocol schema, draft;
        // byte-identical in 2026-07-28): the required fields are resultType, capabilities, supportedVersions,
        // cacheScope and ttlMs, and the type carries no serverInfo. Until round 8 this answer omitted
        // resultType, cacheScope and ttlMs and carried serverInfo instead, so a client validating against the
        // schema refused the whole answer: HTTP 200, a result, and no second request, ever. supportedVersions
        // leads with the stateless revision itself, then the session revisions initialize negotiates.
        answers.push(ok(id, {
          resultType: "complete",
          capabilities: SERVER_CAPABILITIES,
          supportedVersions: [STATELESS_VERSION, ...MCP_VERSIONS],
          instructions: INSTRUCTIONS,
          cacheScope: "public",
          ttlMs: DISCOVER_TTL_MS,
        }));
        break;
      case "events/list":
        answers.push(ok(id, { resultType: "complete", events: [ROOM_EVENT] }));
        break;
      case "events/poll": {
        const polled = await pollRoom(params, bearer, tapped);
        if (polled === "auth") {
          noteMcp({ method: "events/poll", conn: connId, outcome: "unauthorized", framing });
          return unauthorized(req.origin, req.path);
        }
        answers.push(polled.error ? rpcError(id, polled.error.code, polled.error.message) : ok(id, polled.result));
        break;
      }
      case "events/stream": {
        // One subscription per POST, answered as a stream; never inside a batch.
        if (batch) { answers.push(rpcError(id, -32600, "Stream one subscription per request.")); break; }
        const streamed = streamRoom(id, params, bearer, tapped, req.origin, req.path);
        // An unknown event name is answered at once, as a plain JSON-RPC error; anything else is the stream itself.
        const atOnce = streamed instanceof Promise ? null : (streamed.body as { error?: { code: number; message: string } } | null)?.error;
        if (atOnce) noteMcp({ method: "events/stream", conn: connId, outcome: "error", code: atOnce.code, msg: atOnce.message, framing: "json" });
        else noteMcp({ method: "events/stream", conn: connId, outcome: "stream", framing: "sse" });
        return streamed;
      }
      case "resources/list": answers.push(ok(id, listResult(params, "resources", []))); break;
      case "resources/templates/list": answers.push(ok(id, listResult(params, "resourceTemplates", []))); break;
      case "prompts/list": answers.push(ok(id, listResult(params, "prompts", []))); break;
      default:
        answers.push(rpcError(id, -32601, "Method not found."));
    }
    // Round 7: the line for this message, read off the answer the switch just pushed. A tools/call's JSON-RPC answer
    // is always a result; what the gateway made of the call rides along as gateway_status and tool_error.
    const answer = (answers.length > mark ? answers[answers.length - 1] : undefined) as { error?: { code: number; message: string }; result?: { tools?: unknown[] } } | undefined;
    if (answer?.error) {
      noteMcp({ method: safeWord(m.method), conn: connId, outcome: "error", code: answer.error.code, msg: answer.error.message, ...(callTool !== undefined ? { tool: callTool } : {}), framing });
    } else if (answer) {
      noteMcp({
        method: safeWord(m.method), conn: connId, outcome: "result", framing,
        ...(m.method === "initialize" ? { protocol: safeWord(params.protocolVersion), client: safeWord((params.clientInfo as { name?: unknown } | undefined)?.name), session: sessionId !== null && !hadSession } : {}),
        ...(m.method === "tools/list" && Array.isArray(answer.result?.tools) ? { tools: answer.result.tools.length } : {}),
        ...(callTool !== undefined ? { tool: callTool } : {}),
        ...(callStatus !== undefined ? { gatewayStatus: callStatus, toolError: callStatus >= 400 } : {}),
      });
    }
  }
  if (!answers.length) return { status: 202, body: null, headers: CORS };
  const headers = { ...CORS, ...(sessionId ? { "mcp-session-id": sessionId } : {}) };
  if (wantsEventStream(req.accept)) {
    // The same answers, framed as the transport's SSE shape: one `event: message` frame per JSON-RPC answer,
    // each data line the very object the JSON path would have sent. Nothing streams or is held open; the
    // frames are the whole response, written on this POST and done.
    const framed = answers;
    async function* frames(): AsyncGenerator<string> {
      for (const a of framed) yield `event: message\ndata: ${JSON.stringify(a)}\n\n`;
    }
    return { status: 200, body: null, stream: frames(), headers: { ...headers, "content-type": "text/event-stream", "cache-control": "no-cache" } };
  }
  return { status: 200, body: batch ? answers : answers[0], headers };
}

