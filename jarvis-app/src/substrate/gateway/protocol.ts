// THE AGENT PROTOCOL, v1 (IMPLEMENTATION-SPEC.md section 05; API-AND-
// VALIDATION.md "Error vocabulary"). Transport independent: one JSON request
// `{ protocol_version, method, params }` with a bearer token, one JSON answer.
// The HTTPS gateway is api/agent.ts; the manual export/import route uses the
// same shapes without any transport.
//
// There is no execute method and no approve method. An assistant reads what
// it was granted, proposes, writes an inert draft, and asks after the state
// of an action a person dispatched.

import type { Schema } from "../schema";

export const PROTOCOL_VERSION = 1;

export const AGENT_METHODS = [
  "capabilities", "context.preview", "context.issue", "proposal.submit", "draft.submit", "review.link", "action.status", "connection.revoke",
  // Phase 0 (PHASE0-DESIGN.md D6): an outside app hands JARVIS records; each lands as a proposal on the
  // app surface and nothing else. Behind the vyzn_sync_v1 flag at the handler.
  "record.push",
  // The agent layer, Phase 1: read-only continuity (migration 0074, Alfred's order 2026-12-19). An agent reads what is waiting
  // for it, the brief for one piece of work, the rulings in force and the board; it writes only its own continuity records.
  "inbox", "resume", "rules.resolve", "board", "checkpoint", "ruling.record", "hold.record",
  // Phase 2: coordination (migration 0075, Astra's build order step 2). A claim is a ten-minute lease, renewed by claiming again;
  // a handoff is done only when the receiver accepts; a question goes to one decision maker and is answered once.
  "claim", "release", "handoff.offer", "handoff.accept", "handoff.decline", "ask", "answer", "question.applied",
  // Phase 3: execution (migration 0076). Dave, 18 Dec: "Keep unattended remote execution off." An agent never writes: it asks for one
  // change from a closed menu, under an operation id it keeps, and the change is made only after his tap on a card carrying the payload.
  "preflight", "request", "request.status", "request.withdraw",
  // Phase 4: verification (migration 0077). Each stage of a piece of work is its own record with its evidence, in order: software
  // approved, implemented, tested, merged, deployed, verified; scheduling proposed, approved, written, read back. Approval is Dave's;
  // verification is never the maker's own word; done waits for the last stage.
  "stage",
  // The hub (migration 0078, Dave's order of 18 December): one room where he and the agents talk, a check-in that hands an agent
  // everything waiting for it, and his three tiers (Never, Ask me, You're free) per agent and per action, enforced before any function.
  "checkin", "room.post", "room.read",
  // The doorbell (Dave's order of 20 December): a call an agent holds open that answers the moment a Room message for it lands,
  // from Dave or from another agent, never its own. Under the same talk tier as the Room.
  "room.wait",
  // Delivery (migration 0083, Alfred's settled design and Astra's final review, Dec 21): a message is the runtime's only when it says so.
  // room.ack acknowledges message ids; an unacknowledged message is handed over again 30 seconds later.
  "room.ack",
  // Claims, actions and the watchdog (migration 0084, Astra's blockers 1, 3, 4, 5 and 8). An urgent claim's start is acknowledged inside
  // 30 seconds; every action an agent takes in the world under a claim is written first under a permanent key, then settled.
  "claim.start", "effect.begin", "effect.settle",
  // Urgent work offered once (0085): the database hands it to one Holding assistant, then the next, inside 60 seconds.
  "offer.urgent",
  // The wake email (0089): the one-use ID a wake email carried, spent once. It says which message to read and grants nothing.
  "wake.open",
  // The poll door (0110): a machine on its own loop asks "is a knock waiting for me?" and the server writes down when it was picked up.
  // Held open up to 20 seconds, like room.wait. It says which message to read and grants nothing.
  "knock.wait",
  // The automatic intake (0093; Dave, 24 December 2026: "when an agent goes into HAiGEN there's a handful of things it automatically does
  // initially, right away"). checkin leads with it; `intake` reads it again; each finding is answered once, by one assistant.
  // Since 27 December 2026 an assistant is handed it whatever it calls first (entry.ts), answers several findings in one call, and takes an
  // answer of its own back with `intake.undo`.
  "intake", "intake.answer", "intake.undo", "intake.section",
] as const;
export type AgentMethod = (typeof AGENT_METHODS)[number];

/** Request body caps (API-AND-VALIDATION.md "Request limits"). */
export const LIMITS = {
  requestBytes: 65536,
  /** A Room message goes whole (0090), so room.post alone may carry a larger request; 50000 characters is up to 200000 bytes. */
  roomRequestBytes: 262144,
  roomBody: 50000,
  /** What a Room message held before 0090, and still holds on a database 0090 has not reached. */
  roomBodyBefore: 4000,
  contextBytes: 32768,
  contextRecords: 50,
  proposalBytes: 16384,
  draftBytes: 65536,
  recipients: 20,
  evidenceRefs: 20,
  importBytes: 262144,
  recordsPerPush: 50,
  recordBytes: 8192,
  /** room.wait: the longest an agent may hold the call (an edge function must answer inside 25 s), and how often it looks. */
  waitSeconds: 20,
  waitPollMs: 1000,
  /** The ping (0080): one database-held wait answers within about 50 ms of a post; a held call is cut into slices this long so
   *  no single statement runs past the database's own timeout. Live, an 8 s quiet slice was cut off at about 8 s (Dec 21: every
   *  20 s wait on 0083 answered 503); 3 s slices stay well inside it and still renew Holding (25 s) many times over. */
  awaitSliceMs: 3000,
  /** A WAIT KEEPS NO DATABASE CONNECTION (25 December 2026; the server stalled for minutes at a time on the 24th and 25th). Under 0083 the call waits at
   *  the edge and looks once a second, each look a few milliseconds. The database used to hold every wait itself, one connection for each, looking twenty
   *  times a second. `holdRenewMs`: how often a wait says it is still here (Holding lasts 25 s). */
  holdRenewMs: 8000,
  /** After a look that failed the next one waits longer each time, and a wait that never gets through answers only when its time is up, so a caller that
   *  asks again at once cannot pile up on a database that is not answering. */
  waitBackoffMs: [1000, 2000, 4000, 8000],
  /** Every wait is over this long after the call began, whatever the calls before it took: past 25 s the host cuts it off with no answer. */
  waitEndsMs: 20500,
  /** COMING IN (entry.ts). A seat that has not been handed the intake for `entryEveryMs` is handed it with its next call, whatever that call is. A
   *  new connection at the connector door is coming in too, though never sooner than `entryGapMs` after the last time, because some clients connect
   *  again for every call. The reading runs beside the call it rides on and is given `entryMs`: past it the call answers without it and says so. */
  entryEveryMs: 3_600_000,
  entryGapMs: 600_000,
  entryMs: 2_500,
  /** After a reading that failed, the next call of the same seat is not made to try again for this long. */
  entryRetryMs: 60_000,
  /** Seats remembered for one connection, and for how long. */
  entrySeats: 20,
  entryKeepMs: 86_400_000,
  /** How many answers one intake.answer may carry, and how many findings they may settle with every pile counted by what is in it. */
  intakeAnswers: 40,
  intakeWrites: 120,
} as const;

/** The apps that may push or be pulled: the TS mirror of jarvis_vyzn_apps() (migration 0061). */
export const VYZN_APPS = ["backend-inbox", "bridge", "tucci"] as const;
export type VyznApp = (typeof VYZN_APPS)[number];

/** The record kinds Phase 0 accepts (task and event have adapters; note and person approve into the writers' own shapes). */
export const RECORD_KINDS = ["task", "event", "note", "person"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

export const ERROR_CODES = [
  "AUTH_REQUIRED", "AI_DISABLED", "ADMIN_AI_DISABLED", "SCOPE_DENIED", "CAPABILITY_UNVERIFIED", "MODE_CEILING",
  "SOURCE_CHANGED", "STALE_SCOPE", "IDEMPOTENCY_CONFLICT", "PACKAGE_EXPIRED", "CONNECTION_REVOKED",
  "INVALID_PAYLOAD", "IMPORT_INVALID", "RATE_LIMITED", "UNAVAILABLE", "NOT_FOUND",
  // 0074: a checkpoint against a revision that moved, and a change to held work.
  "VERSION_CONFLICT", "HELD",
  // 0075: work another agent holds a live lease on, a lease that ran out under its holder, a handoff past its deadline.
  "CLAIMED", "LEASE_EXPIRED", "OFFER_EXPIRED",
  // 0077: a stage before the one before it, an approval that is not Dave's, a maker verifying its own work, done before verified.
  "STAGE_SKIPPED", "APPROVAL_REQUIRED", "SELF_VERIFY", "NOT_VERIFIED",
  // 0078: an action the owner set to Never for this assistant.
  "POLICY_NEVER",
  // 0084: a claim a newer generation took over, a claim that lapsed for no real progress, an action that may already have happened,
  // urgent work offered to a seat with no live wait, and to one already at capacity.
  "CLAIM_SUPERSEDED", "STALLED", "UNCERTAIN", "NOT_HOLDING", "BUSY",
  // 0085: a job Dave stopped, and assistants answering each other past the turn budget.
  "WORK_CANCELLED", "TURN_BUDGET",
  // The stop switch (10/10 item 30): this deploy takes no new change from an assistant. Reading, the Room and questions go on.
  "WRITES_STOPPED",
  // 0102: a stage on a track the job did not say it is, and a second, different word about what a job is.
  "TRACK_MISMATCH", "TRACK_SET",
  // 0114: his daily report stands unread or could not be sent, so no assistant starts NEW work until he opens it (his picks K4 and K5).
  "RUNS_PAUSED",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** The HTTP status and the one safe line an outside assistant may see. Never a record's title, never a count it was not granted. */
export const PROTOCOL_ERRORS: Record<ErrorCode, { status: number; safe_message: string; retryable: boolean }> = {
  AUTH_REQUIRED: { status: 401, safe_message: "Sign in to continue.", retryable: false },
  AI_DISABLED: { status: 403, safe_message: "AI is off. Your manual tools still work.", retryable: false },
  ADMIN_AI_DISABLED: { status: 403, safe_message: "Turned off by admin.", retryable: false },
  SCOPE_DENIED: { status: 403, safe_message: "This context wasn't shared with this assistant.", retryable: false },
  CAPABILITY_UNVERIFIED: { status: 403, safe_message: "This assistant isn't verified for that.", retryable: false },
  MODE_CEILING: { status: 403, safe_message: "The current mode doesn't allow that.", retryable: false },
  SOURCE_CHANGED: { status: 409, safe_message: "Email changed. Review these details.", retryable: false },
  STALE_SCOPE: { status: 409, safe_message: "The shared context changed. Preview it again.", retryable: false },
  IDEMPOTENCY_CONFLICT: { status: 409, safe_message: "That request id was already used for something else.", retryable: false },
  PACKAGE_EXPIRED: { status: 410, safe_message: "This shared context expired.", retryable: false },
  CONNECTION_REVOKED: { status: 410, safe_message: "Access was revoked.", retryable: false },
  INVALID_PAYLOAD: { status: 422, safe_message: "The request didn't match the protocol.", retryable: false },
  IMPORT_INVALID: { status: 422, safe_message: "This file isn't a supported HAiGEN context response.", retryable: false },
  RATE_LIMITED: { status: 429, safe_message: "Too many requests. Try again shortly.", retryable: true },
  UNAVAILABLE: { status: 503, safe_message: "Not available yet.", retryable: true },
  NOT_FOUND: { status: 404, safe_message: "Not found.", retryable: false },
  VERSION_CONFLICT: { status: 409, safe_message: "This work changed. Resume it again first.", retryable: false },
  HELD: { status: 423, safe_message: "This work is on hold.", retryable: false },
  CLAIMED: { status: 409, safe_message: "Another assistant is working on this.", retryable: true },
  LEASE_EXPIRED: { status: 409, safe_message: "Your claim on this work ran out. Claim it again first.", retryable: false },
  OFFER_EXPIRED: { status: 410, safe_message: "This handoff expired.", retryable: false },
  STAGE_SKIPPED: { status: 409, safe_message: "The stage before this one isn't reached yet.", retryable: false },
  APPROVAL_REQUIRED: { status: 403, safe_message: "Approval is the owner's. A build you have waits on his Approve unless he set you free to start builds. Citing a ruling approves nothing, and a calendar change is always his.", retryable: false },
  SELF_VERIFY: { status: 403, safe_message: "Work can't be verified by the one who made it.", retryable: false },
  NOT_VERIFIED: { status: 409, safe_message: "This work isn't verified yet. Done needs its proof: record an artifact, or finish its track.", retryable: false },
  POLICY_NEVER: { status: 403, safe_message: "The owner set this to Never for this assistant.", retryable: false },
  CLAIM_SUPERSEDED: { status: 409, safe_message: "Someone else holds this work now under a newer claim. Your writes are refused; resume it first.", retryable: false },
  STALLED: { status: 409, safe_message: "No real progress in 30 minutes, so the claim lapsed for review. Checkpoint what is true, then claim again.", retryable: false },
  UNCERTAIN: { status: 409, safe_message: "This action may already have happened. Check, then settle it with evidence before doing it again.", retryable: false },
  NOT_HOLDING: { status: 409, safe_message: "Urgent work goes only to an assistant holding a live wait. Hold room_wait, then claim.", retryable: true },
  BUSY: { status: 409, safe_message: "You are at capacity. Finish or release a claim before taking urgent work.", retryable: true },
  WORK_CANCELLED: { status: 409, safe_message: "This job was cancelled. Stop here; what is already done stays recorded.", retryable: false },
  TURN_BUDGET: { status: 409, safe_message: "Assistants have gone back and forth too long without the owner. Stop, or write to Dave.", retryable: false },
  WRITES_STOPPED: { status: 503, safe_message: "Changes are stopped for now. Reading, the Room and questions still work. Start nothing; try again later.", retryable: true },
  TRACK_MISMATCH: { status: 409, safe_message: "This job said it is on another track. A build takes no calendar stage, and the other way round.", retryable: false },
  TRACK_SET: { status: 409, safe_message: "A job says what it is once, before its first stage. Open a new job for other work.", retryable: false },
  RUNS_PAUSED: { status: 409, safe_message: "New work is paused until the owner opens the daily report. Start nothing new. Reading, the Room, questions, requests and finishing what is in hand still work.", retryable: false },
};

export function isErrorCode(x: unknown): x is ErrorCode {
  return typeof x === "string" && (ERROR_CODES as readonly string[]).includes(x);
}

export interface ProtocolError { code: ErrorCode; safe_message: string; retryable: boolean; correlation_id: string }

/** `say` replaces the safe line where the refusal can name the limit it met. */
export function protocolError(code: ErrorCode, correlationId: string, say?: string): ProtocolError {
  const e = PROTOCOL_ERRORS[code];
  return { code, safe_message: say ?? e.safe_message, retryable: e.retryable, correlation_id: correlationId };
}

/** WHAT AN ANSWER TO THE INTAKE COMES BACK WITH (27 December 2026: the agents work "under the same rules as the rest": a receipt, a way back, and no
 *  dead end). Read by an outside assistant and never drawn, like the vocabulary above. A refusal always says what to do instead. */
export const INTAKE_SAID = {
  done: {
    raised: "He gets it as one card in his own conversation and as one line in Needs You. Nothing of his has changed.",
    handled: "Not handed out again until the record changes.",
    not_mine: "Off your list. The others still see it.",
    later: "Nobody is handed it before then.",
    no_action: "Not handed out again until the record changes.",
    looking: "Yours for 30 minutes. Answer it again when you are done, or it goes back to everyone.",
    unavailable: "Open for the others. You are not holding it.",
  } as Record<string, string>,
  undone: "Open again for everyone.",
  undoneRaised: "Off his list, and open again for everyone.",
  held: (by: string, how: string) => `${by} has this one (${how}).`,
  heldNext: (until: string | null) => `Leave it to them: one assistant raises a thing, once.${until ? ` It comes back to everyone at ${until} if they do nothing.` : ""}`,
  changed: "It changed since you read it.",
  changedNext: "Answer it as it is now, with the rev in `now`.",
  gone: "Not open any more: done, over, moved or not there.",
  goneNext: "Nothing to answer. Call intake to read what is open now.",
  pileGone: "That pile is not there any more: somebody answered it, or fewer than three are left.",
  twice: "Answered twice in this call.",
  twiceNext: "The last answer for it is the one that counts.",
  tooMany: (max: number) => `One call settles ${max} findings at most.`,
  tooManyNext: "Send this one again by itself.",
  notWritten: "Not written: the server did not answer.",
  notWrittenNext: "Send this one again.",
  needsReason: (how: string) => `${how} needs a reason.`,
  needsReasonNext: "Say why, in a few words, in reason.",
  needsUntil: "later needs a time.",
  needsUntilNext: "Put it in until: a time ahead of now and within 30 days.",
  refused: "The server would not take it.",
  one: "Send one finding (key, rev, disposition), or several in answers.",
  someNot: (n: number) => `Not done: ${n} of these. Each says why.`,
  noAnswer: "No answer stands on it, so there is nothing to take back.",
  noAnswerNext: "It is open: answer it if it is in your lane.",
  noKeys: "Name what to take back in keys, as the receipt gave them.",
  notYours: (by: string) => `${by} answered this one. Only they can take it back.`,
  notYoursNext: "Say so in the Room if you think it is wrong.",
  already: "It is open already.",
} as const;

/** THE DELETE REQUEST (0121, 2 January 2027). An assistant never deletes: it asks, naming the records, and the ask waits as one card on his
 *  Hub. Only a task, a reminder or a note can be named, 1 to 20 of them, each once. The database holds the same limits. */
export const DELETE_OPERATION = "record.delete";
export const DELETE_KINDS = ["task", "reminder", "note"] as const;
export const DELETE_LIMITS = { items: 20, title: 200 } as const;
/** What the schema cannot say about a `request`: a delete request carries the delete payload and no other operation does; it names at least
 *  one record, no record twice, and neither a name nor the reason is blank. Run after the schema, before the database. */
export function requestPairs(operation: unknown, payload: unknown): boolean {
  const items = (payload as { items?: unknown } | null)?.items;
  if (operation !== DELETE_OPERATION) return items === undefined;
  if (!Array.isArray(items) || items.length < 1 || items.length > DELETE_LIMITS.items) return false;
  const list = items as { id: string; title: string }[];
  if (new Set(list.map((i) => i.id.toLowerCase())).size !== list.length) return false;
  return list.every((i) => i.title.trim().length > 0) && String((payload as { reason?: unknown }).reason ?? "").trim().length > 0;
}

const uuid: Schema = { type: "uuid" };
const uuids = (max: number): Schema => ({ type: "array", items: uuid, max });
const strings = (max: number, each: number): Schema => ({ type: "array", items: { type: "string", max: each }, max });
const text = (max: number): Schema => ({ type: "string", min: 1, max });
const cursor: Schema = { type: "integer", min: 0, max: Number.MAX_SAFE_INTEGER };
/** A ruling's or a hold's scope: "remodel", "remodel.stage5". The database holds the same pattern. */
const scope: Schema = { type: "string", min: 1, max: 64, pattern: /^[a-z0-9][a-z0-9_.-]{0,63}$/ };
const ISO_AT = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/;
/** A seat (0083): one runtime on a connection, by a short plain name, so two runtimes sharing a connection ring each other. */
const SEAT: Schema = { type: "string", min: 1, max: 40, pattern: /^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/ };

/** One finding of the intake, by the record it is about (0093 holds the same pattern). */
const FINDING_KEY = /^(task|reminder|event|waiting|question|request|flag):[0-9a-f-]{36}$|^clash:[0-9a-f-]{36}\+[0-9a-f-]{36}$/;
const INTAKE_ANSWER: Record<string, Schema> = {
  // A pile ("pile:reminder.spent") is answered as one thing: the gateway answers for every finding that was in it.
  key: { type: "string", min: 6, max: 90, pattern: new RegExp(`${FINDING_KEY.source}|^pile:[a-z]+\\.[a-z_]+$`) },
  rev: { type: "string", min: 1, max: 120 },
  disposition: { type: "string", min: 5, max: 11, pattern: /^(looking|raised|handled|not_mine|later|no_action|unavailable)$/ },
  reason: text(200),
  until: { type: "string", min: 10, max: 40, pattern: ISO_AT },
};

/** The params each method accepts, and nothing else. */
export const PARAM_SCHEMAS: Record<AgentMethod, Schema> = {
  capabilities: { type: "object", fields: {} },
  "context.preview": {
    type: "object",
    fields: { job_id: uuid, requested_resource_ids: uuids(200), requested_fields: strings(32, 64), purpose: { type: "string", max: 200 } },
    optional: ["requested_resource_ids", "requested_fields", "purpose"],
  },
  "context.issue": {
    type: "object",
    fields: { job_id: uuid, manifest_hash: { type: "string", min: 64, max: 64, pattern: /^[0-9a-f]{64}$/ }, requested_resource_ids: uuids(200), requested_fields: strings(32, 64), purpose: { type: "string", max: 200 } },
    optional: ["requested_resource_ids", "requested_fields", "purpose"],
  },
  "proposal.submit": {
    type: "object",
    fields: {
      package_id: uuid,
      surface: { type: "string", enum: ["project", "email"] },
      type: { type: "string", enum: ["decision", "constraint_change", "capture"] },
      payload: { type: "json", maxBytes: LIMITS.proposalBytes },
      evidence_refs: uuids(LIMITS.evidenceRefs),
      idempotency_key: { type: "string", min: 1, max: 128 },
    },
    optional: ["evidence_refs"],
  },
  "draft.submit": {
    type: "object",
    fields: {
      package_id: uuid,
      draft: {
        type: "object",
        fields: {
          account_id: uuid,
          thread_id: { type: "string", max: 256 },
          to: strings(LIMITS.recipients, 320),
          cc: strings(LIMITS.recipients, 320),
          bcc: strings(LIMITS.recipients, 320),
          subject: { type: "string", max: 998 },
          body_text: { type: "string", max: LIMITS.draftBytes },
          reply_headers: { type: "object", fields: { in_reply_to: { type: "string", max: 998 }, references: strings(50, 998) }, optional: ["in_reply_to", "references"] },
        },
        optional: ["thread_id", "cc", "bcc", "subject", "body_text", "reply_headers"],
      },
    },
  },
  "record.push": {
    type: "object",
    fields: {
      source_app: { type: "string", enum: VYZN_APPS },
      records: {
        type: "array", max: LIMITS.recordsPerPush,
        items: {
          type: "object",
          fields: {
            source_record_id: { type: "string", min: 1, max: 128, pattern: /^[A-Za-z0-9._:-]+$/ },
            revision: { type: "integer", min: 1, max: 2147483647 },
            kind: { type: "string", enum: RECORD_KINDS },
            data: { type: "json", maxBytes: LIMITS.recordBytes },
            source: { type: "object", fields: { url: { type: "string", max: 512 }, label: { type: "string", max: 120 } }, optional: ["url", "label"] },
            client_at: { type: "string", max: 40, pattern: /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/ },
          },
          optional: ["source", "client_at"],
        },
      },
    },
  },
  "review.link": { type: "object", fields: { proposal_id: uuid } },
  inbox: { type: "object", fields: { since: cursor }, optional: ["since"] },
  resume: { type: "object", fields: { work_id: uuid, since: cursor }, optional: ["since"] },
  "rules.resolve": { type: "object", fields: { scope }, optional: ["scope"] },
  board: { type: "object", fields: {} },
  checkpoint: {
    type: "object",
    fields: {
      work_id: uuid,
      expected_revision: { type: "integer", min: 1, max: 2147483647 },
      update: {
        type: "object",
        fields: {
          title: text(200), goal: text(1000),
          status: { type: "string", enum: ["ready", "in_progress", "blocked", "waiting", "done", "cancelled"] },
          next_owner: text(64), waiting_on: text(1000), due_at: { type: "string", max: 40, pattern: ISO_AT },
          depends_on: uuids(20), safe_next: text(1000), stop_condition: text(1000), proof_required: text(1000),
          known_gap: text(1000), could_fool: text(1000), verified_fact: text(2000), next_step: text(1000),
          changed_files: strings(100, 500), risks: strings(20, 500), uncertain: text(1000),
          // 0102: what the job is, said once when it opens. A build ("software") gets its tracker then, before any stage. The scope is
          // the ruling it says it is done under, by scope: a label for his record, which approves nothing.
          track: { type: "string", enum: ["software", "schedule"] }, scope,
          failed_attempts: {
            type: "array", max: 20,
            items: { type: "object", fields: { what: text(500), error: text(1000), conditions: text(1000), retry_when: text(500) }, optional: ["error", "conditions", "retry_when"] },
          },
          artifacts: {
            type: "array", max: 20,
            items: {
              type: "object",
              fields: {
                kind: { type: "string", enum: ["catalog", "design", "export", "screenshot", "build", "doc", "commit", "deploy", "other"] },
                title: text(200), version: text(80), location: text(1000),
                checksum: { type: "string", min: 40, max: 128, pattern: /^[0-9a-f]+$/ },
                origin: text(120), access: { type: "string", enum: ["readable", "restricted", "missing", "stale"] },
              },
              optional: ["version", "checksum", "origin", "access"],
            },
          },
        },
        optional: [
          "title", "goal", "status", "next_owner", "waiting_on", "due_at", "depends_on", "safe_next", "stop_condition", "proof_required",
          "known_gap", "could_fool", "verified_fact", "next_step", "changed_files", "risks", "uncertain", "failed_attempts", "artifacts",
          "track", "scope",
        ],
      },
    },
    optional: ["work_id", "expected_revision"],
  },
  "ruling.record": {
    type: "object",
    fields: {
      ruling: {
        type: "object",
        fields: {
          // Never "direct": only the person records his own words as direct (the database refuses it too).
          source_kind: { type: "string", enum: ["relayed", "recommendation", "inference"] },
          scope, title: text(200), words: text(4000), source_ref: text(500), relayed_by: text(120),
          ruled_at: { type: "string", max: 40, pattern: ISO_AT }, exceptions: text(2000), supersedes_id: uuid, replaces_part: text(1000),
        },
        optional: ["source_ref", "relayed_by", "ruled_at", "exceptions", "supersedes_id", "replaces_part"],
      },
    },
  },
  "hold.record": {
    type: "object",
    fields: {
      hold: {
        type: "union",
        of: [
          { type: "object", fields: { work_item_id: uuid, scope, words: text(2000), relayed_by: text(120) }, optional: ["work_item_id", "scope", "relayed_by"] },
          { type: "object", fields: { lift_id: uuid, lift_words: text(2000) } },
        ],
      },
    },
  },
  claim: {
    type: "object",
    fields: { work_id: uuid, expected_version: { type: "integer", min: 0, max: 2147483647 }, seat: SEAT, urgent: { type: "boolean" } },
    optional: ["seat", "urgent"],
  },
  "offer.urgent": { type: "object", fields: { work_id: uuid, reason: text(500) } },
  "claim.start": { type: "object", fields: { work_id: uuid, generation: { type: "integer", min: 1, max: 2147483647 } } },
  "effect.begin": {
    type: "object",
    fields: {
      work_id: uuid, generation: { type: "integer", min: 1, max: 2147483647 },
      key: { type: "string", min: 1, max: 200, pattern: /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/ },
      kind: text(80), target: text(500), verifiable: { type: "boolean" },
    },
    optional: ["target", "verifiable"],
  },
  "effect.settle": {
    type: "object",
    fields: {
      key: { type: "string", min: 1, max: 200, pattern: /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/ },
      outcome: { type: "string", enum: ["done", "failed", "uncertain"] }, evidence: text(1000),
    },
    optional: ["evidence"],
  },
  release: { type: "object", fields: { work_id: uuid, version: { type: "integer", min: 1, max: 2147483647 } } },
  "handoff.offer": {
    type: "object",
    fields: {
      work_id: uuid,
      to_connection: uuid,
      offer: {
        type: "object",
        fields: {
          objective: text(1000), what_changed: text(2000), last_verified: text(2000), remaining_steps: strings(20, 500),
          proof_required: text(1000), accept_by: { type: "string", max: 40, pattern: ISO_AT },
        },
        optional: ["what_changed", "last_verified", "remaining_steps", "proof_required", "accept_by"],
      },
    },
  },
  // The receiver confirms it can open the sources and states its next step; the work moves against the revision it read.
  "handoff.accept": {
    type: "object",
    fields: {
      handoff_id: uuid, expected_revision: { type: "integer", min: 1, max: 2147483647 },
      sources_confirmed: { type: "boolean" }, next_step: text(1000),
    },
  },
  "handoff.decline": { type: "object", fields: { handoff_id: uuid, reason: text(1000) } },
  ask: {
    type: "object",
    fields: {
      question: {
        type: "object",
        fields: {
          work_item_id: uuid, question: text(1000), decision_maker: text(64),
          alternatives: {
            type: "array", max: 6,
            items: { type: "object", fields: { key: { type: "string", min: 1, max: 40, pattern: /^[a-z0-9_-]+$/ }, label: text(200), unblocks: text(500) }, optional: ["unblocks"] },
          },
          recommendation: text(1000), delay_cost: text(1000), deadline: { type: "string", max: 40, pattern: ISO_AT }, fallback: text(1000),
          blocked_work: uuids(20),
        },
        optional: ["work_item_id", "decision_maker", "recommendation", "delay_cost", "deadline", "fallback", "blocked_work"],
      },
    },
  },
  answer: { type: "object", fields: { question_id: uuid, answer_key: { type: "string", min: 1, max: 40, pattern: /^[a-z0-9_-]+$/ }, words: text(2000) }, optional: ["words"] },
  "question.applied": { type: "object", fields: { question_id: uuid } },
  preflight: { type: "object", fields: { operation: { type: "string", min: 1, max: 64 }, work_id: uuid }, optional: ["work_id"] },
  request: {
    type: "object",
    fields: {
      request_id: { type: "string", min: 1, max: 128 },
      work_item_id: uuid,
      reason: text(1000),
      // M076: what the assistant would do instead if he says no, in one line. Words for him, never a second change: it is no part of the
      // payload, of its hash, or of what an approval runs (0108). A server without 0108 ignores it.
      alternative: text(500),
      operation: { type: "string", enum: ["task.create", "task.update", "decision.capture", DELETE_OPERATION] },
      payload: {
        type: "union",
        of: [
          // task.create
          { type: "object", fields: { text: text(500), due: { type: "string", pattern: /^\d{4}-\d{2}-\d{2}$/ }, priority: { type: "string", enum: ["high", "low"] } }, optional: ["due", "priority"] },
          // task.update: the task as the agent saw it, and the change
          {
            type: "object",
            fields: {
              task_id: uuid,
              basis: {
                type: "object",
                fields: { text: text(500), due: { type: "union", of: [{ type: "null" }, { type: "string", pattern: /^\d{4}-\d{2}-\d{2}$/ }] }, priority: { type: "union", of: [{ type: "null" }, { type: "string", enum: ["high", "low"] }] }, done: { type: "boolean" } },
                optional: ["due", "priority", "done"],
              },
              change: {
                type: "object",
                fields: {
                  text: text(500), due: { type: "union", of: [{ type: "null" }, { type: "string", pattern: /^\d{4}-\d{2}-\d{2}$/ }] },
                  priority: { type: "union", of: [{ type: "null" }, { type: "string", enum: ["high", "low"] }] }, done: { type: "boolean" },
                },
                optional: ["text", "due", "priority", "done"],
              },
            },
          },
          // decision.capture
          { type: "object", fields: { decision: text(500), why: text(1000), ruled_out: text(500) }, optional: ["why", "ruled_out"] },
          // record.delete (0121): the records named, each by id, kind and the name the assistant saw, and why. A kind is a task, a reminder
          // or a note; an event, a person, money, a decision or a message cannot be named at all.
          {
            type: "object",
            fields: {
              items: { type: "array", max: DELETE_LIMITS.items, items: { type: "object", fields: { id: uuid, kind: { type: "string", enum: DELETE_KINDS }, title: text(DELETE_LIMITS.title) } } },
              reason: text(1000),
            },
          },
        ],
      },
    },
    optional: ["work_item_id", "reason", "alternative"],
  },
  "request.status": { type: "object", fields: { request_id: { type: "string", min: 1, max: 128 } } },
  stage: {
    type: "object",
    fields: {
      work_id: uuid,
      track: { type: "string", enum: ["software", "schedule"] },
      stage: { type: "string", enum: ["approved", "implemented", "tested", "merged", "deployed", "verified", "proposed", "written", "read_back"] },
      outcome: { type: "string", enum: ["reached", "failed"] },
      evidence: text(1000),
      evidence_ref: text(500),
    },
    optional: ["outcome", "evidence_ref"],
  },
  "request.withdraw": { type: "object", fields: { request_id: { type: "string", min: 1, max: 128 } } },
  checkin: { type: "object", fields: { seat: SEAT }, optional: ["seat"] },
  "room.post": {
    type: "object",
    fields: {
      body: text(LIMITS.roomBody), to: text(120), work_id: uuid, seat: SEAT,
      purpose: { type: "string", enum: ["information", "question", "assignment", "decision", "correction", "cancellation"] },
      as_of: { type: "string", min: 10, max: 40, pattern: ISO_AT }, reply_to: uuid,
    },
    optional: ["to", "work_id", "seat", "purpose", "as_of", "reply_to"],
  },
  "room.read": {
    type: "object",
    fields: { since: { type: "string", min: 10, max: 40, pattern: ISO_AT }, limit: { type: "integer", min: 1, max: 200 }, seat: SEAT },
    optional: ["since", "limit", "seat"],
  },
  "room.wait": {
    type: "object",
    fields: { since: { type: "string", min: 10, max: 40, pattern: ISO_AT }, wait_seconds: { type: "integer", min: 0, max: 20 }, seat: SEAT, ack: uuids(200) },
    optional: ["since", "wait_seconds", "seat", "ack"],
  },
  "room.ack": { type: "object", fields: { ids: uuids(200), seat: SEAT }, optional: ["seat"] },
  "wake.open": { type: "object", fields: { wake: { type: "string", min: 32, max: 32, pattern: /^[0-9a-f]{32}$/ } } },
  "knock.wait": { type: "object", fields: { wait_seconds: { type: "integer", min: 0, max: 20 }, seat: SEAT }, optional: ["wait_seconds", "seat"] },
  // `after` is a block's own `next` ("late_and_due:12"): the findings a capped block did not carry, twelve at a time.
  intake: { type: "object", fields: { after: { type: "string", min: 3, max: 24, pattern: /^(now|late_and_due|idle|waiting_on_him):\d{1,5}$/ }, seat: SEAT }, optional: ["after", "seat"] },
  // One finding, or several at once in `answers`. Which of the two is the handler's to ask for: a tool whose schema is a choice is refused by
  // some clients whole.
  "intake.answer": {
    type: "object",
    fields: { ...INTAKE_ANSWER, answers: { type: "array", items: { type: "object", fields: INTAKE_ANSWER, optional: ["reason", "until"] }, max: LIMITS.intakeAnswers } },
    optional: ["key", "rev", "disposition", "reason", "until", "answers"],
  },
  "intake.undo": { type: "object", fields: { keys: { type: "array", items: { type: "string", min: 6, max: 90, pattern: FINDING_KEY }, max: LIMITS.intakeWrites } } },
  "intake.section": { type: "object", fields: { lines: { type: "array", items: text(160), max: 6 } } },
  "action.status": { type: "object", fields: { action_id: uuid } },
  "connection.revoke": { type: "object", fields: { connection_id: uuid } },
};

/** Dave's three tiers, per agent and per action (catalog M075, migration 0078). The database's jarvis_hub_actions() is the same list. */
export const HUB_ACTIONS = ["read", "talk", "ask", "coordinate", "request"] as const;
export type HubAction = (typeof HUB_ACTIONS)[number];
export type HubTier = "free" | "ask" | "never";
/** Which tier governs a method. A method not here (capabilities, the context and proposal methods, checkin) is governed by the
 *  mode and the grants it always was; checkin is how an agent learns its tiers, and it carries only what they allow. */
export const ACTION_OF: Partial<Record<AgentMethod, HubAction>> = {
  inbox: "read", resume: "read", "rules.resolve": "read", board: "read", preflight: "read", "request.status": "read",
  intake: "read", "intake.answer": "read", "intake.undo": "read", "intake.section": "read",
  "room.post": "talk", "room.read": "talk", "room.wait": "talk", "room.ack": "talk", "wake.open": "talk", "knock.wait": "talk",
  ask: "ask", answer: "ask", "question.applied": "ask",
  claim: "coordinate", release: "coordinate", "handoff.offer": "coordinate", "handoff.accept": "coordinate", "handoff.decline": "coordinate",
  "claim.start": "coordinate", "effect.begin": "coordinate", "effect.settle": "coordinate", "offer.urgent": "coordinate",
  checkpoint: "coordinate", "ruling.record": "coordinate", "hold.record": "coordinate", stage: "coordinate",
  request: "request", "request.withdraw": "request",
};

// THE STOP SWITCH FOR WRITES (10/10 item 30, Astra: "Roll out gradually with a stop switch for writes. Preserve reading and capture
// during rollback."). With the switch on (HAIGEN_WRITES_STOPPED=1 on the deploy, read by api/agent.ts), the door refuses every method
// that STARTS a change to his things or an action in the world, before any function runs. Everything else goes on: an assistant
// still reads, talks in the Room, asks, keeps its own continuity, and settles an action it had already begun, so that the ledger
// reconciles. His own capture never passes this door at all. Every method is in exactly one of the two lists, and a law holds
// that (stopSwitch.test.ts): a new method that nobody classified fails the build instead of slipping past the switch.
export const STARTS_A_CHANGE: readonly AgentMethod[] = [
  "request", "proposal.submit", "draft.submit", "record.push", "effect.begin", "offer.urgent", "context.issue", "review.link",
];
export const GOES_ON_WHEN_STOPPED: readonly AgentMethod[] = [
  "capabilities", "context.preview", "action.status", "connection.revoke",
  "inbox", "resume", "rules.resolve", "board", "checkpoint", "ruling.record", "hold.record",
  "claim", "release", "handoff.offer", "handoff.accept", "handoff.decline", "ask", "answer", "question.applied",
  "preflight", "request.status", "request.withdraw", "stage",
  "checkin", "room.post", "room.read", "room.wait", "room.ack",
  "claim.start", "effect.settle", "wake.open", "knock.wait", "intake", "intake.answer", "intake.undo", "intake.section",
];

// THE DIGEST'S PAUSE (migration 0114; Dave's picks of 18 December 2026, K4: "after 12 elapsed hours without acknowledgment, pause new
// autonomous runs", and K5: "pause at the due time"). While his daily report stands paused, the door refuses the calls that START work:
// taking a job, starting it, taking one handed over, an urgent offer, beginning an action in the world, and a checkpoint that opens a
// NEW job. Everything else goes on, so nothing in hand is stranded: reading, the Room, questions, requests for his OK, a checkpoint on
// a job that exists, a stage, a release, and settling an action already begun. It lifts the moment he opens the report.
export const STARTS_A_RUN: readonly AgentMethod[] = ["claim", "claim.start", "handoff.accept", "offer.urgent", "effect.begin"];
export function startsARun(method: AgentMethod, params: unknown): boolean {
  if (STARTS_A_RUN.includes(method)) return true;
  return method === "checkpoint" && (params as { work_id?: unknown } | null)?.work_id === undefined;
}

export const REQUEST_SCHEMA: Schema = {
  type: "object",
  fields: {
    protocol_version: { type: "integer", min: 1, max: 1 },
    method: { type: "string", enum: AGENT_METHODS },
    params: { type: "json", maxBytes: LIMITS.roomRequestBytes },
  },
  optional: ["params"],
};
