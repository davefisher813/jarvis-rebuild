// THE HUB'S CALLS (IMPLEMENTATION-SPEC.md 06, 09 H1 to H7, 14: getHub,
// setMode, saveDecision, replaceDecision, withdrawDecision, keepExploration).
// Every one is a database function that takes the actor from the session
// (migration 0047); this module only shapes the arguments and the answers.
// The person's context calls (preview, grant, export, import, revoke) are
// in ../substrate/agentClient; receipts in ../substrate/commands/receipts.

import type { AgentMode } from "../substrate/contracts";
import { callCommand, failure, newRequestId, type CommandResult, type RpcClient } from "../substrate/commands/errors";
import { apiPost } from "../email/emailClient";

export type { RpcClient };

export interface HubGrant { grant_id: string; project_id: string | null; project_title: string | null; fields: string[]; expires_at: string | null; record_count: number }

export interface HubConnection {
  id: string;
  display_name: string;
  provider_key: string;
  status: "manual" | "connected" | "revoked" | "expired" | "unavailable";
  transport: "manual" | "https";
  mode: AgentMode;
  verified_capabilities: string[];
  revision: number;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
  open_grants: number;
  grants: HubGrant[];
  project_id: string | null;
  project_title: string | null;
}

export type ProposalSegment = "decided" | "mentioned";

export interface HubProposal {
  id: string;
  job_id: string;
  project_id: string | null;
  agent_id: string | null;
  agent_name: string | null;
  type: "decision" | "constraint_change" | "capture";
  payload: Record<string, unknown> | null;
  evidence_refs: string[];
  created_by: "agent" | "import" | "user" | "system";
  origin_taint: "untrusted_suggestion" | "user_entered";
  revision: number;
  created_at: string;
}

export interface HubDecision {
  item_id: string;
  version_id: string;
  version: number;
  title: string;
  statement: string;
  rationale: string;
  status: "active" | "superseded" | "withdrawn";
  committed_at: string;
  project_id: string | null;
  item_updated_at: string;
  needs_review: boolean;
}

export interface HubProject { id: string; title: string; status: string | null }
export interface HubNote { id: string; text: string; project_id: string | null; created_at: string | null }

export interface HubOverview {
  ai: "ok" | "AI_DISABLED" | "ADMIN_AI_DISABLED";
  connections: HubConnection[];
  projects: HubProject[];
  proposals: HubProposal[];
  decisions: HubDecision[];
  email_review_count: number;
  exploration_notes: HubNote[];
}

export function hubOverview(client: RpcClient): Promise<CommandResult<HubOverview>> {
  return callCommand<HubOverview>(client, "hub_overview", {});
}

/** Run by the person opening the Hub: dependencies that changed become suggestions, never rewrites. */
export function checkDependencies(client: RpcClient): Promise<CommandResult<{ suggested: number }>> {
  return callCommand(client, "decision_dependencies_check", {});
}

/** Where a proposal sits. The agent's classification is advisory; the person's move wins; a pasted conversation starts in Mentioned. */
export function proposalSegment(p: HubProposal): ProposalSegment {
  const seg = p.payload?.segment ?? p.payload?.classification;
  if (seg === "decided" || seg === "mentioned") return seg;
  if (p.type === "constraint_change") return "decided";
  return p.created_by === "agent" ? "decided" : "mentioned";
}

export const text = (p: HubProposal, key: string): string => {
  const v = p.payload?.[key];
  return typeof v === "string" ? v : "";
};

export interface DependencyRef { item_id: string; kind: "depends_on" | "blocked_by" | "informed_by" }
export interface Constraint { key: string; value: string }
export interface DecisionSource { kind: "chat" | "note" | "email" | "manual"; entityId?: string; at: string }

export interface DecisionInput {
  projectId: string;
  title: string;
  statement: string;
  rationale: string;
  alternatives?: string[];
  constraints?: Constraint[];
  dependencies?: DependencyRef[];
  evidence?: string[];
  source?: DecisionSource;
  /** The proposal this saves, if any: it closes as accepted and the agent is credited. */
  proposalId?: string;
  proposalRevision?: number;
  /** Replace: the decision item whose active version this supersedes, in the same transaction. */
  replaceItemId?: string;
}

export interface DecisionSaved {
  action_id: string;
  state: string;
  destination_id: string;
  receipt_id: string;
  safe_message: string;
  version_id: string;
  version: number;
  superseded_version_id: string | null;
  replay?: boolean;
}

export interface Conflict { item_id: string; version_id: string; title: string; statement: string; key: string; theirs: string | null; mine: string | null }

export function saveDecision(client: RpcClient, d: DecisionInput, requestId: string = newRequestId()): Promise<CommandResult<DecisionSaved>> {
  return callCommand<DecisionSaved>(client, "decision_save", {
    p_project: d.projectId,
    p_title: d.title,
    p_statement: d.statement,
    p_rationale: d.rationale,
    p_alternatives: d.alternatives ?? [],
    p_constraints: d.constraints ?? [],
    p_dependencies: d.dependencies ?? [],
    p_evidence: d.evidence ?? [],
    p_source: d.source ?? null,
    p_proposal: d.proposalId ?? null,
    p_expected_proposal_revision: d.proposalRevision ?? null,
    p_replace_item: d.replaceItemId ?? null,
    p_client_request_id: requestId,
  });
}

/** The conflicts a refused save named, when it was refused for that. */
export function conflictsOf(r: CommandResult<unknown>): Conflict[] {
  if (r.ok || r.code !== "DESTINATION_CHANGED" || r.detail !== "conflict") return [];
  const c = r.data.conflicts;
  return Array.isArray(c) ? (c as Conflict[]) : [];
}

export function withdrawDecision(client: RpcClient, versionId: string, itemUpdatedAt: string, reason: string, requestId: string = newRequestId()): Promise<CommandResult<{ action_id: string; state: string; destination_id: string; safe_message: string; replay?: boolean }>> {
  return callCommand(client, "decision_withdraw", { p_version: versionId, p_expected_revision: itemUpdatedAt, p_reason: reason, p_client_request_id: requestId });
}

export function keepExploration(client: RpcClient, projectId: string, noteText: string, evidence: string[] = [], proposalId?: string, requestId: string = newRequestId()): Promise<CommandResult<{ action_id: string; state: string; destination_id: string; safe_message: string; replay?: boolean }>> {
  return callCommand(client, "exploration_keep", { p_project: projectId, p_text: noteText, p_evidence: evidence, p_proposal: proposalId ?? null, p_client_request_id: requestId });
}

export function classifyProposal(client: RpcClient, p: Pick<HubProposal, "id" | "revision">, segment: ProposalSegment): Promise<CommandResult<{ proposal_id: string; revision: number; segment: ProposalSegment }>> {
  return callCommand(client, "proposal_classify", { p_proposal: p.id, p_expected_revision: p.revision, p_segment: segment });
}

export function dismissProposal(client: RpcClient, p: Pick<HubProposal, "id" | "revision">): Promise<CommandResult<{ proposal_id: string; revision: number; status: string; replay?: boolean }>> {
  return callCommand(client, "proposal_dismiss", { p_proposal: p.id, p_expected_revision: p.revision });
}

export interface ModeSet { connection_id: string; revision: number; mode: AgentMode; capabilities: string[]; unavailable: Array<{ capability: string; reason: string }> }

export function setMode(client: RpcClient, c: Pick<HubConnection, "id" | "revision">, mode: AgentMode): Promise<CommandResult<ModeSet>> {
  return callCommand<ModeSet>(client, "connection_set_mode", { p_connection: c.id, p_expected_revision: c.revision, p_mode: mode });
}

/** No verified adapter exists for this deployment (REPO-MAP section 4), so Add makes a manual assistant: export and import only. */
export function addManualAssistant(client: RpcClient, name: string): Promise<CommandResult<{ connection_id: string; status: "manual" }>> {
  return callCommand(client, "connection_add_manual", { p_display_name: name });
}

export function openJob(client: RpcClient, agentId: string | null, projectId: string, purpose?: string): Promise<CommandResult<{ job_id: string; created: boolean }>> {
  return callCommand(client, "job_open", { p_agent: agentId, p_project: projectId, p_purpose: purpose ?? null });
}

export interface VersionDependency { id: string; item_id: string; kind: DependencyRef["kind"]; status: "current" | "changed" | "missing"; title: string; entity_type: string | null }

export interface DecisionVersion {
  version_id: string;
  version: number;
  title: string;
  statement: string;
  rationale: string;
  alternatives: string[];
  constraints: Constraint[];
  evidence_refs: string[];
  status: "active" | "superseded" | "withdrawn";
  committed_at: string;
  withdrawal_reason: string | null;
  supersedes_version_id: string | null;
  dependencies: VersionDependency[];
}

export interface DecisionHistory {
  item_id: string;
  item_updated_at: string;
  data: Record<string, unknown>;
  versions: DecisionVersion[];
  evidence: Array<{ id: string; type: string; excerpt: string; captured_at: string; availability: string }>;
}

export function decisionHistory(client: RpcClient, itemId: string): Promise<CommandResult<DecisionHistory>> {
  return callCommand<DecisionHistory>(client, "decision_history", { p_item: itemId });
}

/** The receipt's destination, by the action's kind: the Hub opens the owning module, never a copy. */
export function destinationKindOf(actionKind: string): string | null {
  switch (actionKind) {
    case "capture_bill": case "capture_receipt": return "money";
    case "capture_task": return "task";
    case "capture_event": return "event";
    case "capture_waiting": return "waiting";
    // Phase 0 (PHASE0-DESIGN.md D6 item 6): a record approved from the VYZN inbox lands in its module and
    // the receipt's Open button goes there. record_person answers null on purpose: the shell's
    // navigateToEntity opens note, task, event, waiting, project, goal, decision, fact, email, healthItem
    // and file, and no person, so an Open button for a person would be the dead button the house rule
    // forbids. The person route in the shell is Phase 0.5 work.
    case "record_task": return "task";
    case "record_event": return "event";
    case "record_note": return "note";
    case "record_person": return null;
    case "decision_save": case "decision_replace": case "decision_withdraw": return "decision";
    // A kept exploration is NOT a Notes-module note: it is its own item kind that
    // NotesService.getNote refuses, so "note" opened an empty editor. It lives in
    // Review > Mentioned, and the Hub opens it there itself (2026-10-04).
    case "exploration_keep": return "exploration";
    default: return null;
  }
}

/** Clear Expired Shares (slice 09 QA, 2026-10-04): the person's tap runs the context sweep through api/context/sweep. */
export function sweepExpiredShares(token: string | null | undefined, doFetch?: typeof fetch): Promise<CommandResult<{ ok: true; expired: number; purged: number }>> {
  return apiPost<{ ok: true; expired: number; purged: number }>("/api/context/sweep", {}, token, doFetch);
}

// THE AGENT LAYER, PHASE 1 (migration 0074): the Hub's one read of the continuity records. The waiting-on board, the holds and
// the rulings in force; every open uncertainty rides on its item, so it is never buried (Astra's addition, Dave accepted).
export interface WorkItem {
  id: string;
  title: string;
  goal: string;
  status: "ready" | "in_progress" | "blocked" | "waiting" | "done" | "cancelled";
  next_owner: string;
  waiting_on: string | null;
  due_at: string | null;
  safe_next: string | null;
  held: boolean;
  blocked_by: { id: string; title: string; status: string }[];
  uncertain: string | null;
  updated_at: string;
}
export interface WorkHold { id: string; work_item_id: string | null; work_title?: string | null; scope: string | null; words: string; source_kind: "direct" | "relayed"; relayed_by: string | null; placed_at: string }
export interface Ruling { id: string; scope: string; title: string; words: string; source_kind: "direct" | "relayed" | "recommendation" | "inference"; source_ref: string | null; relayed_by: string | null; ruled_at: string; status: string }
export interface QuestionChoice { key: string; label: string; unblocks?: string }
/** A question routed to him (0075): asked once, the alternatives exact, the asker's recommendation and what waiting costs. */
export interface WorkQuestion {
  id: string; work_item_id: string | null; asked_by: string; decision_maker: string; question: string; alternatives: QuestionChoice[];
  recommendation: string | null; delay_cost: string | null; deadline: string | null; fallback: string | null; blocked_work: string[];
  status: "queued" | "delivered" | "seen" | "answered" | "applied" | "withdrawn"; answer_key: string | null; overdue: boolean;
}
/** An agent's request to change something of his (0076): the exact payload under its hash, kept until his card decides it. */
export interface WorkRequest {
  /** The three changes (0076), and since 0121 an ask to delete named records (hub/deleteRequest.ts): always a card, never free. */
  id: string; request_id: string; operation: "task.create" | "task.update" | "decision.capture" | "record.delete"; payload: unknown; payload_hash: string;
  work_item_id: string | null; work_title: string | null; agent: string; reason: string | null;
  status: "pending" | "approved" | "done" | "failed" | "declined" | "stale" | "cancelled" | "undone";
  stale_reason: "expired" | "revoked" | "ruling" | "held" | "changed" | "never" | null;
  created_at: string; expires_at: string; decided_at: string | null; settled_at: string | null; result: unknown; failure: string | null;
  /** M076 (0108): what the assistant would do instead if he says no. Words for him only; absent on a server without 0108. */
  alternative?: string | null;
}
/** One stage of a piece of work (0077), the newest record of it. */
export interface StageRecord { stage: StageName; outcome: "reached" | "failed"; evidence: string; evidence_ref: string | null; by: string; at: string }
export type Track = "software" | "schedule";
export type StageName = "approved" | "implemented" | "tested" | "merged" | "deployed" | "verified" | "proposed" | "written" | "read_back";
/** Where one track stands: the last stage reached in order, the failure in force (never buried), and the stages so far. */
export interface TrackState {
  track: Track; reached: StageName | null; reached_at: string | null; last: StageName; complete: boolean;
  failed: { stage: StageName; evidence: string; by: string; at: string } | null; stages: StageRecord[];
  /** Only on a job that said what it is and has no stage yet (0102): whose the first step is. Free is the assistant's own. */
  starts?: BuildTier;
}
/** His switch for starting a build, per assistant (0102). With no word from him an assistant asks. */
export type BuildTier = "ask" | "free" | "never";
/** What an open job said it is when it was opened (0102), and whose its first step is. */
export interface DeclaredTrack { track: Track; scope: string | null; starts: BuildTier }
export interface VerifiedWork { work_item_id: string; title: string; track: Track; stage: StageName; evidence: string; evidence_ref: string | null; by: string; at: string }
export interface ContinuityOverview {
  items: WorkItem[]; holds: WorkHold[]; rulings: Ruling[]; questions?: WorkQuestion[];
  /** Each item's tracks, by item id (0077). */
  stages?: Record<string, TrackState[]>;
  /** What each open job said it is, by item id (0102). Absent from a database without 0102. */
  tracks?: Record<string, DeclaredTrack>;
  /** Work verified (or read back) in the last seven days, its track complete. */
  verified?: VerifiedWork[];
  /** Waiting on his card. */
  requests?: WorkRequest[];
  /** Approved more than a minute ago and never settled: the page closed between his tap and the write. Checked against the record. */
  unsettled?: WorkRequest[];
}

export function continuityOverview(client: RpcClient): Promise<CommandResult<ContinuityOverview>> {
  return callCommand<ContinuityOverview>(client, "continuity_overview", {});
}

/** HIS OWN RULING (0074, ruling_publish): recorded as direct because the database takes the author from his sign-in, and no assistant's
 *  key can reach the function. A ruling is never edited: a new one names the one it replaces, and both stay on record. */
export function publishRuling(client: RpcClient, ruling: { scope: string; title: string; words: string; source_ref: string; supersedes_id?: string; replaces_part?: string }): Promise<CommandResult<{ ruling_id: string; supersedes_id: string | null }>> {
  return callCommand(client, "ruling_publish", { p_ruling: ruling });
}

/** He opened the question: the one evidence that it was seen. */
export function questionSeen(client: RpcClient, id: string): Promise<CommandResult<{ question_id: string; marked: boolean }>> {
  return callCommand(client, "question_seen", { p_question: id });
}

/** His answer, one of the alternatives' keys. The same answer twice is a replay; it wakes the waiting work once. */
export function answerQuestion(client: RpcClient, id: string, key: string, words?: string): Promise<CommandResult<{ question_id: string; status: string; answer_key: string; woke?: string[]; replay?: boolean }>> {
  return callCommand(client, "question_answer", { p_question: id, p_key: key, p_words: words?.trim() ? words.trim() : null });
}

/** His tap on an agent's card. `shownHash` is the hash of the payload the card drew; a different one is REVIEW_CHANGED. */
export function decideRequest(client: RpcClient, id: string, decision: "approve" | "decline", shownHash: string): Promise<CommandResult<WorkRequest & { replay?: boolean }>> {
  return callCommand(client, "request_decide", { p_request: id, p_decision: decision, p_shown_hash: shownHash });
}

/** What the app's write did with an approved request: done (with the receipt), failed, or changed (the record moved first). */
export function settleRequest(client: RpcClient, id: string, outcome: "done" | "failed" | "changed", result?: { receipt: string; undo?: unknown; skipped?: unknown }, error?: string): Promise<CommandResult<WorkRequest & { replay?: boolean }>> {
  return callCommand(client, "request_settle", { p_request: id, p_outcome: outcome, p_result: result ?? null, p_error: error ?? null });
}

/** The Room's job cards (0082): every request waiting on his card, and every one settled in the last 36 hours, newest first. */
export interface RoomJobs { waiting: WorkRequest[]; settled: WorkRequest[]; at: string }
export function roomJobs(client: RpcClient): Promise<CommandResult<RoomJobs>> {
  return callCommand<RoomJobs>(client, "room_jobs", {});
}

/** He took a done request back with Undo. */
export function undoRequest(client: RpcClient, id: string): Promise<CommandResult<{ id: string; status: "undone" }>> {
  return callCommand(client, "request_undone", { p_request: id });
}

const LAST_STAGE: Record<Track, StageName> = { software: "verified", schedule: "read_back" };
/** A job's tracks as the Hub draws them: its stage records, or, for a job that said what it is and has none yet, that track at nothing
 *  reached. That one line is what makes a build wear its tracker the moment it is opened. A blank from the server is no track (live, 22 Dec). */
export function tracksFor(work: Pick<ContinuityOverview, "stages" | "tracks">, id: string): TrackState[] {
  const recorded = (work.stages?.[id] ?? []).filter((t): t is TrackState => t != null);
  if (recorded.length > 0) return recorded;
  const said = work.tracks?.[id];
  if (!said || (said.track !== "software" && said.track !== "schedule")) return [];
  return [{ track: said.track, reached: null, reached_at: null, last: LAST_STAGE[said.track], complete: false, failed: null, stages: [], starts: said.starts === "free" || said.starts === "never" ? said.starts : "ask" }];
}

/** Each of his assistants and its switch for starting a build (0102). A database without 0102 answers an error, and no row is drawn. */
export async function buildGrants(client: RpcClient): Promise<CommandResult<Array<{ connection: string; build: BuildTier }>>> {
  const r = await callCommand<{ grants?: unknown }>(client, "build_grants", {});
  if (!r.ok) return r;
  const rows = Array.isArray(r.value?.grants) ? (r.value.grants as Array<{ connection?: unknown; build?: unknown }>) : [];
  return { ok: true, value: rows.filter((g) => g && typeof g.connection === "string").map((g) => ({ connection: g.connection as string, build: g.build === "free" || g.build === "never" ? g.build : "ask" })) };
}
/** May this assistant start a build without asking? His tap, per assistant. */
export const buildGrantSet = (client: RpcClient, connection: string, build: BuildTier): Promise<CommandResult<{ ok: true; build: string }>> =>
  callCommand(client, "build_grant_set", { p_connection: connection, p_build: build });

/** His own stage: approval, or his own check that it works (verified, read back). Evidence is his words. */
export function recordStage(client: RpcClient, workId: string, track: Track, stage: "approved" | "verified" | "read_back", outcome: "reached" | "failed", evidence: string): Promise<CommandResult<{ id: string; work_item_id: string; stages: TrackState[] }>> {
  return callCommand(client, "stage_record", { p_work: workId, p_track: track, p_stage: stage, p_outcome: outcome, p_evidence: evidence.trim() });
}

// ---------------------------------------------------------------------------
// THE HUB (migration 0078, Dave's order of 18 December): the room, each assistant's check-in and his three tiers.
// ---------------------------------------------------------------------------

export type Rhythm =
  | { every: "none" } | { every: "hour" } | { every: "four_hours" }
  | { every: "day"; at: string } | { every: "week"; at: string; day: number };
export type HubTier = "free" | "ask" | "never";
export type HubAction = "read" | "talk" | "ask" | "coordinate" | "request";
export interface RoomMessage {
  id: string; from: string; from_kind: "user" | "agent"; from_connection: string | null;
  to: "everyone" | "owner" | "agent"; to_connection: string | null; to_name: string | null;
  work_item_id: string | null; body: string; at: string;
  /** The seat it was posted from: two assistants can share one connection (Duet, on Claude's). */
  author_seat?: string | null; to_seat?: string | null; purpose?: string; reply_to?: string | null;
}
export interface HubAgentWaiting { room: number; questions: number; answers: number; handoffs: number; requests: number; work: number }
export interface HubAgent {
  connection_id: string; display_name: string; status: string; rhythm: Rhythm; timezone: string; policy: Record<HubAction, HubTier>;
  last_checkin_at: string | null; next_due_at: string | null; late: boolean; waiting: HubAgentWaiting;
}
export interface AgentHub { agents: HubAgent[]; room: RoomMessage[] }
/** What one assistant will be handed at its next check-in. */
export interface AgentWaiting {
  room: RoomMessage[]; questions_for_me: WorkQuestion[]; answers: WorkQuestion[];
  handoffs_offered: Array<{ id: string; work_item_id?: string; work_title?: string; objective?: string }>;
  requests_decided: WorkRequest[]; work: Array<{ id: string; title: string; status: string }>;
}
export interface CheckinState { connection_id: string; rhythm: Rhythm; timezone: string; policy: Record<HubAction, HubTier>; last_checkin_at: string | null; next_due_at: string | null; late: boolean }

/** THE NIGHTLY PROOF IS NOT A MESSAGE TO HIM (0111). Once a night the server asks each door one timed question, written by this name and by
 *  no assistant. The question, and a reply made to it, are the proof's own traffic: the Room, its unread count and the chat's team never
 *  draw them. What it found is one line per assistant on the Hub. An assistant's message that is not a reply to one is untouched. */
export const WAKE_PROOF_AUTHOR = "HAiGEN Wake Proof";
export function withoutProof<T extends Pick<RoomMessage, "id" | "from" | "from_kind" | "from_connection" | "reply_to">>(room: readonly T[]): T[] {
  const proof = new Set(room.filter((m) => m.from_kind === "agent" && m.from_connection === null && m.from === WAKE_PROOF_AUTHOR).map((m) => m.id));
  return proof.size === 0 ? [...room] : room.filter((m) => !proof.has(m.id) && !(m.reply_to && proof.has(m.reply_to)));
}
export async function agentHub(client: RpcClient): Promise<CommandResult<AgentHub>> {
  const r = await callCommand<AgentHub>(client, "agent_hub_overview", {});
  return r.ok && Array.isArray(r.value?.room) ? { ...r, value: { ...r.value, room: withoutProof(r.value.room) } } : r;
}
/** LAST NIGHT'S PROOF, one line a name (0111, wake_proof_board). no_door is an assistant nothing can wake: it is never a pass.
 *  held is a night its knock was not sent, the day's 24 being spent: never a pass, never a miss. */
export type WakeProofResult = "waiting" | "pass" | "slow" | "no_answer" | "no_door" | "held";
export interface WakeProofLine { connection_id: string; name: string; night: string; result: WakeProofResult; /** with `held`: the day's 24 were spent, or the one rule held the knock another way */ held_by?: "day" | "rule" | null; seconds: number | null; ack_seconds?: number | null; landed_at?: string | null; answered_at?: string | null; nights?: number }
export interface WakeProofBoard { at: string; pass_seconds: number; names: WakeProofLine[] }
/** Null on a database without 0111, or when it could not be read: the Hub then draws nothing about it, never a pass and never a fail. */
export async function wakeProofBoard(client: RpcClient): Promise<WakeProofBoard | null> {
  try {
    const r = await callCommand<WakeProofBoard>(client, "wake_proof_board", {});
    return r.ok && Array.isArray(r.value?.names) ? r.value : null;
  } catch { return null; }
}
export function roomPost(client: RpcClient, body: string, to: string | null): Promise<CommandResult<RoomMessage>> {
  return callCommand<RoomMessage>(client, "room_post", { p_body: body.trim(), p_to: to });
}
/** His message under a key of its own (0090), so one that is sent twice lands once. A database without it takes the plain post, and is not asked again. */
let onceMissing = false;
/** The same key twice is one message. Not so only on a database without 0090. */
export const roomPostKeyed = () => !onceMissing;
export async function roomPostOnce(client: RpcClient, body: string, to: string | null, key: string, plain: typeof roomPost = roomPost): Promise<CommandResult<RoomMessage>> {
  if (onceMissing) return plain(client, body, to);
  let missing = false;
  const r = await callCommand<RoomMessage>({ rpc: async (fn, args) => {
    const a = await client.rpc(fn, args);
    const e = a.error as { code?: unknown; message?: unknown } | null;
    missing = e?.code === "PGRST202" || e?.code === "42883";
    return a;
  } }, "room_post_once", { p_body: body.trim(), p_to: to, p_key: key });
  if (!missing) return r;
  onceMissing = true;
  return plain(client, body, to);
}
/** What a post is for (0083). A correction and a cancellation name the message they are about. */
export type RoomPurpose = "information" | "question" | "assignment" | "decision" | "correction" | "cancellation";
/** HIS POST WITH EVERYTHING IT CAN CARRY (0107, room_say): a seat, a purpose, the message it answers. Once per key, as room_post_once.
 *  A database without it answers MODULE_UNAVAILABLE and nothing is posted another way: a correction sent as a plain post is a second message. */
export async function roomSay(client: RpcClient, m: { body: string; to: string | null; key: string; seat?: string | null; purpose?: RoomPurpose; replyTo?: string | null }): Promise<CommandResult<RoomMessage>> {
  let missing = false;
  const r = await callCommand<RoomMessage>({ rpc: async (fn, args) => {
    const a = await client.rpc(fn, args);
    const e = a.error as { code?: unknown } | null;
    missing = e?.code === "PGRST202" || e?.code === "42883";
    return a;
  } }, "room_say", { p_body: m.body.trim(), p_to: m.to, p_key: m.key, p_seat: m.seat ?? null, p_purpose: m.purpose ?? "information", p_reply_to: m.replyTo ?? null });
  return missing ? failure("MODULE_UNAVAILABLE") : r;
}
/** The delivery record of each recent message: who it was for, and whether they have it (0083). */
/** What was written back to these Room messages, however far back the Room has moved on since. Read under his own sign-in (0078's select policy).
 *  Null: it could not be read. A client that has no tables to read (a test's) has nothing to say. */
export async function roomReplies(client: RpcClient, ids: readonly string[]): Promise<RoomMessage[] | null> {
  const from = (client as unknown as { from?: (t: string) => { select(c: string): { in(c: string, v: readonly string[]): PromiseLike<{ data: unknown; error: unknown }> } } }).from;
  if (!ids.length || typeof from !== "function") return [];
  try {
    const { data, error } = await from.call(client, "agent_room_message").select("id, author_display, author_kind, author_connection, author_seat, to_kind, to_connection, to_seat, work_item_id, body, purpose, reply_to, created_at").in("reply_to", ids);
    if (error || !Array.isArray(data)) return null;
    return (data as Record<string, never>[]).map((m) => ({ id: m.id, from: m.author_display, from_kind: m.author_kind, from_connection: m.author_connection, to: m.to_kind, to_connection: m.to_connection, to_name: m.to_seat ?? null,
      work_item_id: m.work_item_id, body: m.body, at: m.created_at, author_seat: m.author_seat, to_seat: m.to_seat, purpose: m.purpose, reply_to: m.reply_to } as unknown as RoomMessage));
  } catch { return null; }
}
export interface RoomLadder { at: string; messages: { id: string; at: string; to: { name: string; seat: string; state: "queued" | "delivered" | "acknowledged" | "answered" }[] }[] }
export function roomLadder(client: RpcClient, since: string): Promise<CommandResult<RoomLadder>> {
  return callCommand<RoomLadder>(client, "room_ladder", { p_since: since });
}
export function agentHubSet(client: RpcClient, connectionId: string, rhythm: Rhythm, timezone: string, policy: Partial<Record<HubAction, HubTier>>): Promise<CommandResult<CheckinState>> {
  return callCommand<CheckinState>(client, "agent_hub_set", { p_connection: connectionId, p_rhythm: rhythm, p_timezone: timezone, p_policy: policy });
}
export function agentWaiting(client: RpcClient, connectionId: string): Promise<CommandResult<AgentWaiting>> {
  return callCommand<AgentWaiting>(client, "agent_waiting", { p_connection: connectionId });
}

// THE ONE STATE (0084, 0085): who is here, what needs a look, and whether the watchdog itself still runs. The Room, the Hub and Needs You
// all read this and nothing else. A database without it answers an error and each surface draws as it did before.
export type SeatState = "holding" | "scheduled" | "away" | "gone_quiet" | "unreachable";
export interface SeatLine { connection_id: string; name: string; seat: string; state: SeatState; occupied: boolean; available: boolean; unacknowledged?: number; next_due_at?: string | null; last_wait_at?: string | null }
export type FlagKind = "unacknowledged" | "stalled" | "urgent_start_missed" | "uncertain_effect" | "urgent_unclaimed" | "knock_no_answer" | "knock_held_back" | "wake_proof_missed" | "digest_unread" | SendFlagKind;
/** 0091: the send trace's own flags. They are for whoever keeps the app running, and no screen draws them (agentState.ts). */
export type SendFlagKind = "send_stuck" | "send_failing" | "send_probe_failed" | "send_watch_overdue";
export const isSendFlag = (kind: string): kind is SendFlagKind => kind.startsWith("send_");
export interface AgentFlag {
  id: string; kind: FlagKind; subject: string; work_id: string | null; who: string | null; detail: string | null; raised_at: string;
  acknowledged_at: string | null; work_title?: string | null; action?: string | null; target?: string | null;
}
export interface RoomState { at: string; seats: SeatLine[]; flags: AgentFlag[]; watchdog: { last_tick_at: string | null; overdue: boolean } }
export function roomState(client: RpcClient): Promise<CommandResult<RoomState>> {
  return callCommand<RoomState>(client, "room_state", {});
}
/** He has seen it: repeats go quiet, the flag stays until its cause is gone. */
export function ackFlag(client: RpcClient, id: string): Promise<CommandResult<{ id: string; acknowledged: true }>> {
  return callCommand(client, "room_flag_ack", { p_flag: id });
}
/** His word on an action nobody could check: it happened, or it did not. */
export function settleFlag(client: RpcClient, id: string, happened: boolean): Promise<CommandResult<{ id: string; state: "done" | "failed" }>> {
  return callCommand(client, "room_flag_settle", { p_flag: id, p_happened: happened });
}
/** He stops a job. What is done stays recorded. */
export function cancelWork(client: RpcClient, id: string): Promise<CommandResult<{ work_id: string; status: "cancelled"; replay?: boolean }>> {
  return callCommand(client, "work_cancel", { p_work: id });
}

/** Key one of his own assistants (0079). Only the hash goes; the key never leaves this device but in his hands. */
export function connectWithKey(client: RpcClient, connectionId: string, tokenHash: string): Promise<CommandResult<{ connection_id: string; status: "connected"; auth_epoch: number; display_name: string }>> {
  return callCommand(client, "connection_key_set", { p_connection: connectionId, p_token_hash: tokenHash });
}
