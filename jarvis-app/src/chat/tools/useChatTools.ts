import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore, useOptionalGym, useOptionalMetrics, useOptionalRoutine, useOptionalLedger, useOptionalTracker, useOptionalTasks, useOptionalDecisions, useTasks, useSchedule, useNotes, usePeople, useProjects, useMoney, useGoals, useCategories, useDecisions, useChat, useUserId, useOptionalFiles, useOptionalStrands, useOptionalBrainMemory } from "../../data/NotesProvider";
import { useOptionalGoogle } from "../../connections/google/GoogleSession";
import { noteBlockText } from "../../search/search";
import { todayISO, useAIContext } from "../../ai/useAIContext";
import { WaitingService } from "../../substrate/waiting/WaitingService";
import { flagOn } from "../../substrate/flags";
import type { AIService, AIMessage, AISystem } from "../../ai/AIService";
import { makeReadTools } from "./readTools";
import { runToolTurn, type TurnResult } from "./turn";
import { TOOL_NAMES } from "./registry";
import type { DispatchDeps, ToolContext } from "./dispatcher";
import { ProposalStore } from "./proposals";
import { makeProposers } from "./propose";
import { makeWriteDeps } from "./writeDeps";
import { ToolLimits, watchLimits } from "./limits";
import { approveAndRun, approveRequestAndRun, runOwnWords, type RequestVerdict } from "./approval";
import { asItStands } from "./asItStands";
import { agentCard, asked, landed, type AgentCard, type AgentOperation } from "./agentRequests";
import type { ProposalContent, ProposalTool } from "./proposals";
import type { Executed } from "./execute";
import { eligible } from "./freedom";
import { playUndo, readLineUndo, undoSpec, type JobUndo } from "./jobUndo";
import { stepAgain } from "../../ai/again";

// THE CHAT'S TOOLS, WIRED TO THE APP'S OWN SERVICES (chat box order, 2026-10-24).
//
// ChatFlow is already a thousand lines, so the wiring lives here: this hook reads the services the chat already sits on, hands the read
// tools plain functions over them (never the services, so a read cannot reach a write), and returns one `run` that carries a turn through
// the dispatcher. `working` is the one honest line of what is being looked at while it does.
//
// `seen` is the dispatcher's memory of the records it has handed back in this conversation. It lives as long as the screen does and no
// longer: a ref from last week is not a ref the model may use, it searches again.
//
// THE CARDS are lines of the conversation (chat/ask.ts), so they are on every device he has and outlive the screen. What is kept here is the
// approval of one: a ProposalStore (proposals.ts), keyed to the SIGNED-IN USER, that says yes to one exact content, once, inside its five
// minutes. (Not keyed to a service: the provider rebuilds every service whenever the session's token refreshes, which happens on its own.)
// The hook hands the conversation's engine (chat/asks.ts) its roads to a write and no others: `answer`, from a tap on a card; `ownWords`,
// for his own words under his own setting; `granted`, his free grant for his own inbox; and `playBack`, an Undo he taps.

/** Is the model's tool layer switched on in this build? (VITE_JARVIS_FLAGS, per deploy; unset means the chat is exactly what it was.) */
export const chatToolsOn = (): boolean => flagOn("chat_tools_v1");

// One store per signed-in user, for as long as the page lives.
const stores = new Map<string, ProposalStore>();
export function storeFor(userId: string): ProposalStore {
  let s = stores.get(userId);
  if (!s) { s = new ProposalStore(undefined, undefined, new ToolLimits("haigen.tools." + encodeURIComponent(userId) + ".v1")); stores.set(userId, s); }
  return s;
}

/** What a turn is given besides the conversation. `place` is the engine's (chat/asks.ts): the one thing a change it asks for is handed to. */
export interface TurnOpts { place: NonNullable<DispatchDeps["place"]>; recordRead?: (tool: string) => Promise<void>; signal?: AbortSignal; asOf?: number }

export function useChatTools(ai: AIService) {
  const tasks = useTasks();
  const schedule = useSchedule();
  const notes = useNotes();
  const people = usePeople();
  const projects = useProjects();
  const money = useMoney();
  const goals = useGoals();
  const categories = useCategories();
  const decisions = useDecisions();
  const chat = useChat();
  const files = useOptionalFiles();
  const strands = useOptionalStrands();
  const brainMemory = useOptionalBrainMemory();
  const google = useOptionalGoogle();
  const userId = useUserId();
  const ledger = useOptionalLedger(), tracker = useOptionalTracker(), gym = useOptionalGym(), metrics = useOptionalMetrics(), routine = useOptionalRoutine(), store0 = useStore();
  const gather = useAIContext();

  const [working, setWorking] = useState<string | null>(null);
  const ctx = useRef<ToolContext>({ seen: new Set(), now: new Date() });

  const store = useMemo(() => storeFor(userId ?? "signed-out"), [userId]);
  useEffect(() => {
    const sync = () => store.invalidate();
    return watchLimits(sync);
  }, [store]);
  const impls = useMemo(() => makeReadTools({
    // Every list Search reads, each answering with nothing on its own failure so a broken read cannot blank the rest.
    async searchData() {
      const none = () => [] as never[];
      const [t, e, n, p, pr, ac, g, c, dec, fl, st] = await Promise.all([
        tasks.listTasks().catch(none), schedule.listEvents().catch(none), notes.listNotes().catch(none), people.list().catch(none),
        projects.list().catch(none), money.list().catch(none), goals.list().catch(none), categories.list().catch(none), decisions.list().catch(none),
        files ? files.list("money").catch(none) : Promise.resolve([]),
        strands ? strands.list().catch(none) : Promise.resolve([]),
      ]);
      return { tasks: t, events: e, notes: n, people: p, projects: pr, accounts: ac, goals: g, categories: c, decisions: dec, files: fl, strands: st };
    },
    async note(id) {
      const d = await notes.note(id);
      return d ? { title: d.title, text: noteBlockText(d), ...(d.category ? { category: d.category } : {}) } : null;
    },
    events: () => schedule.listDisplayEvents(),
    tasks: () => tasks.listTasks(),
    async mail() {
      const api = google?.apis("mail")[0]?.api;
      return api ? { searchThreads: (q, max) => api.searchThreads(q, max) } : null;
    },
    facts: async () => (brainMemory ? brainMemory.list() : []),
    async activity(sinceMs) {
      return (await chat.list())
        .filter((m) => m.data.role === "jarvis" && m.data.provenance?.kind === "action" && Date.parse(m.data.ts) >= sinceMs)
        .reverse()
        .map((m) => ({ at: m.data.ts, text: m.data.text, ...(m.data.provenance?.refs ? { refs: m.data.provenance.refs } : {}) }));
    },
    today: () => todayISO(),
    links: flagOn("memory_v1"),
  }), [tasks, schedule, notes, people, projects, money, goals, categories, decisions, chat, files, strands, brainMemory, google]);

  // What turns a write the model asked for into the content of a card. Two reads and nothing else (propose.ts).
  const proposers = useMemo(() => makeProposers({
    task: (id) => tasks.task(id),
    async person(id) {
      const p = await people.get(id);
      return p ? { name: p.data.name } : null;
    },
    today: () => todayISO(),
  }), [tasks, people]);

  // The writes a card may make. Handed to the approval path and to nothing else.
  const writes = useMemo(() => makeWriteDeps({ tasks, decisions, own: {
    schedule, today: todayISO,
    async paste() {
      const none = () => [] as never[], whole = flagOn("memory_v1");
      const [cats, who, plans] = await Promise.all([categories.list().catch(none), whole ? people.list().catch(none) : [], whole ? projects.list().catch(none) : []]);
      return {
        ai, gather, tasks, schedule, notes, categories: cats, today: todayISO(), peopleSvc: people, decisions,
        ...(strands ? { strands } : {}), ...(ledger ? { ledger } : {}), ...(tracker ? { tracker } : {}),
        ...(whole ? { people: who.map((p) => ({ id: p.id, name: p.data.name })), projects: plans.map((p) => ({ id: p.id, title: p.data.title })) } : {}),
      };
    },
    gym: () => gym,
    kept: { notes, projects, goals, people, areas: categories, accounts: money, ...(ledger ? { ledger } : {}), ...(tracker ? { tracker } : {}), ...(strands ? { strands } : {}), ...(brainMemory ? { memory: brainMemory } : {}), ...(metrics ? { metrics } : {}), ...(routine ? { routine } : {}) },
    waiting: () => (store0 && userId ? new WaitingService(store0, userId) : null),
  } }), [tasks, decisions, schedule, notes, categories, people, projects, goals, money, metrics, routine, strands, brainMemory, ledger, tracker, gym, store0, userId, ai, gather]);

  const run = useCallback(async (history: AIMessage[], system: AISystem, { recordRead, place, signal, asOf }: TurnOpts): Promise<TurnResult> => {
    ctx.current.now = new Date();
    return runToolTurn(history, {
      // A REQUEST THAT DIED ON THE WAY IS ASKED AGAIN (26 December 2026: "Couldn't reach HAiGEN" while the server was answering every
      // request). One step is one request, and nothing has been done with its answer yet, so asking the same step again repeats nothing.
      step: (messages) => stepAgain(() => ai.completeTurn(messages, system, { tools: TOOL_NAMES, kind: "chat", reads: [], ...(asOf === undefined ? {} : { asOf }), ...(signal ? { signal } : {}) }), signal),
      dispatch: { impls, proposers, place, proposals: store, limitVersion: store.limits.version, ctx: ctx.current },
      ...(recordRead ? { recordRead } : {}),
      working: setWorking,
    });
  }, [ai, impls, proposers, store]);

  /** The person tapped a card, which drew `shownHash`. The one road to a write. */
  const approve = useCallback((id: string, shownHash: string) => approveAndRun(store, id, shownHash, writes), [store, writes]);
  /** A card kept in the conversation, answered: put up under its own id with the time it was drawn, approved with its hash, and made. */
  const answer = useCallback(async (card: string, tool: ProposalTool, content: ProposalContent, drawnAt: number): Promise<Executed> => {
    const p = await store.adopt(card, tool, content, drawnAt);
    const done = await approve(p.id, p.hash);
    store.finish(p.id, done.ok);
    return done;
  }, [store, approve]);
  /** His own words under his own setting, with no card (approval.ts). */
  const ownWords = useCallback((content: ProposalContent, allowed: () => boolean) => runOwnWords(content, writes, allowed), [writes]);
  /** His live free grant for his own inbox (18 December 2026; limits.ts, freedom.ts): one plain add, move or completion, inside its count and its
   *  thirty days. Null when it does not cover this, and then it is a card like any other. */
  const granted = useCallback(async (content: ProposalContent): Promise<Executed | null> => {
    const limits = store.limits, free = limits.version;
    if (!userId || !limits.remaining || (content.kind !== "create_task" && content.kind !== "update_task")) return null;
    if (!eligible(content, content.kind === "update_task" ? await tasks.task(content.taskId) : null)) return null;
    const p = await store.open(content.kind, content, free);
    const done = await approveAndRun(store, p.id, p.hash, writes, free);
    if (!done.ok) store.cancel(p.id);
    store.finish(p.id, done.ok);
    return done.ok || done.reason === "failed" ? done : null;
  }, [store, userId, tasks, writes]);
  const playBack = useCallback(async (kept: string): Promise<{ left: string[] }> => {
    const u = readLineUndo(kept);
    if (!u) throw new Error("no way back");
    return playUndo(u, writes);
  }, [writes]);
  const again = useCallback((content: ProposalContent) => asItStands(content, writes, todayISO()), [writes]);
  return { store, run, working, answer, ownWords, granted, playBack, again };
}

// AN OUTSIDE AGENT'S REQUEST, MADE ON THE AI HUB (the agent layer, Phase 3, migration 0076). The Hub draws the card and asks the server
// for the approval; the write is made here, by the same road as a chat card (approval.ts, then execute.ts, with writeDeps), so it carries
// the same record and the same Undo. Nothing here writes on its own: `run` is called from the card's Approve and from nothing else.
export function useAgentRequests() {
  const tasks = useOptionalTasks();
  const decisions = useOptionalDecisions();
  const writes = useMemo(() => tasks && decisions ? makeWriteDeps({ tasks, decisions }) : null, [tasks, decisions]);
  /** The card for a request, drawn against the record as it is now. */
  const card = useCallback(async (operation: AgentOperation, payload: unknown, requestId: string, target: string | null): Promise<AgentCard | null> => {
    if (!tasks) return null;
    const now = operation === "task.update" && target ? await tasks.task(target) : null;
    return agentCard(operation, payload, now, requestId);
  }, [tasks]);
  /** His Approve: the server's yes first, then the write. */
  const run = useCallback(async (decide: () => Promise<RequestVerdict>, content: ProposalContent) => {
    if (!writes) return { ok: false as const, message: "Couldn’t reach your tasks · Nothing was changed" };
    // The task as it was just before, read first, so the Undo written into the record puts back exactly what this change touched.
    const before = content.kind === "update_task" ? await writes.task(content.taskId) : null;
    const done = await approveRequestAndRun(decide, content, writes);
    return done.ok ? { ...done, kept: undoSpec(content, done.refs, before) } : done;
  }, [writes]);
  /** A done job's Undo, read back from its record (a refresh, another device). Throws when a step could not be put back. */
  const undo = useCallback(async (u: JobUndo) => {
    if (!writes) throw new Error("no writes");
    await playUndo(u, writes);
  }, [writes]);
  /** A request approved and never settled: is what it asked for on the record? */
  const check = useCallback(async (operation: AgentOperation, payload: unknown, requestId: string): Promise<"yes" | "no" | "changed" | null> => {
    if (!tasks || !decisions) return null;
    const content = asked(operation, payload, requestId);
    if (content.kind === "create_task") {
      const list = await tasks.listTasks();
      return landed(content, { taskBySource: list.some((t) => t.data.source?.type === "agent" && t.data.source.ref === requestId) });
    }
    if (content.kind === "capture_decision") return landed(content, { decisionTexts: (await decisions.list()).map((d) => d.data.decision) });
    return landed(content, { task: content.kind === "update_task" ? await tasks.task(content.taskId) : null });
  }, [tasks, decisions]);
  return { ready: !!writes, card, run, check, undo };
}
