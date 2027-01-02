import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore, useOptionalGym, useOptionalMetrics, useOptionalRoutine, useOptionalLedger, useOptionalTracker, useOptionalTasks, useOptionalDecisions, useTasks, useSchedule, useNotes, usePeople, useProjects, useMoney, useGoals, useCategories, useDecisions, useChat, useUserId, useOptionalStrands, useOptionalBrainMemory, useOptionalRules, useOptionalTrash } from "../../data/NotesProvider";
import { areaRule } from "../../paste/smartPaste";
import { grantServer } from "../../grants/ownerGrants";
import { supabase } from "../../auth/supabaseClient";
import type { RpcClient } from "../../substrate/agentClient";
import { useOptionalGoogle } from "../../connections/google/GoogleSession";
import { useEverything } from "../../search/everything";
import { morningTime } from "../../tasks/quickReminder";
import { fromRecords } from "../askRecords";
import type { ChatMessage } from "../ChatService";
import type { Desk } from "../desk";
import type { Elsewhere } from "../records/world";
import { deskForAI, elsewhereForAI } from "./sharedDesk";
import { atHand, type Hand } from "./atHand";
import { UNDO_TEXT } from "./toolPrompt";
import { todayISO, useAIContext } from "../../ai/useAIContext";
import { WaitingService } from "../../substrate/waiting/WaitingService";
import { flagOn } from "../../substrate/flags";
import type { AIService, AIMessage, AISystem } from "../../ai/AIService";
import { makeReadTools, type ReadDeps } from "./readTools";
import { runToolTurn, type TurnDeps, type TurnResult } from "./turn";
import { TOOL_NAMES } from "./registry";
import { ToolFailure, type DispatchDeps, type TalkDeps, type ToolContext } from "./dispatcher";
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
import { stepHeard } from "../../ai/again";

// THE CHAT'S TOOLS, WIRED TO THE APP'S OWN SERVICES (chat box order, 2026-10-24).
//
// ChatFlow is already a thousand lines, so the wiring lives here: this hook reads the services the chat already sits on, hands the read
// tools plain functions over them (never the services, so a read cannot reach a write), and returns one `run` that carries a turn through
// the dispatcher. `working` is the one honest line of what is being looked at while it does.
//
// THE MODEL READS WHAT THE APP READS (26 December 2026: "it should have the same specs that Muse does"). A turn is handed his line as the app has it
// (`line`): the same desk of records, the same mail and conversations, the same reader of questions, less what he has closed to the AI or made
// private (sharedDesk.ts). So an answer with the AI on and one with it off come from one place.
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
/** For tests: as if the app had been closed. */
export const forgetCards = (): void => { stores.clear(); };
export function storeFor(userId: string): ProposalStore {
  let s = stores.get(userId);
  if (!s) { s = new ProposalStore(undefined, undefined, new ToolLimits("haigen.tools." + encodeURIComponent(userId) + ".v1")); stores.set(userId, s); }
  return s;
}

/** What a turn is given besides the conversation. `place` is the engine's (chat/asks.ts): the one thing a change it asks for is handed to. */
export interface TurnOpts {
  place: NonNullable<DispatchDeps["place"]>;
  /** Told which events the calls after this one move (turn.ts), so that what is leaving an hour is not called a clash with what takes it. */
  soon?: TurnDeps["soon"];
  /** His line, as the app is reading it: its id, the desk it is read against, what lies beyond that, and what of the conversation the AI may be sent. */
  line: { id: string; desk: Desk; elsewhere: Elsewhere; send(said: ChatMessage[]): Promise<ChatMessage[]>;
    /** The records the conversation in front of it names already (thread.ts, namedIn). */ named?: readonly string[];
    /** Opens pictures and documents of his (pictures.ts). */ show?: ReadDeps["show"] };
  /** To his agents, to him, and back again (dispatcher.ts, "the three that talk"). `undo` takes back what one line did and says how it went, and only
   *  where he asked for something to be taken back (`undoes`): the model never undoes a thing on an idea of its own. */
  talk?: Pick<TalkDeps, "handOff" | "choose"> & { undoes: boolean; undo(id: string): Promise<{ ok: boolean; text: string }> };
  recordRead?: (tool: string) => Promise<void>; signal?: AbortSignal; asOf?: number;
  /** Told the answer's words as they are written (turn.ts). What of them may be drawn is the conversation's to say (liveWords.ts). */
  writing?: TurnDeps["writing"];
}

/** The writes a card may make, over the app's own services, and the playing back of one. Handed to the approval path and to an Undo he taps (the
 *  conversation's, and useUndo.ts for the pages that list what was done), and to nothing else. */
export function useWrites(ai: AIService) {
  const tasks = useTasks(), schedule = useSchedule(), notes = useNotes(), people = usePeople(), projects = useProjects(), money = useMoney(), goals = useGoals(), categories = useCategories(), decisions = useDecisions();
  const strands = useOptionalStrands(), brainMemory = useOptionalBrainMemory(), ledger = useOptionalLedger(), tracker = useOptionalTracker(), gym = useOptionalGym(), metrics = useOptionalMetrics(), routine = useOptionalRoutine();
  const userId = useUserId(), store0 = useStore(), gather = useAIContext(), trash = useOptionalTrash(), rules = useOptionalRules();
  const writes = useMemo(() => makeWriteDeps({ tasks, decisions, own: {
    schedule, today: todayISO,
    async paste() {
      const none = () => [] as never[], whole = flagOn("memory_v1");
      const [cats, who, plans] = await Promise.all([categories.list().catch(none), whole ? people.list().catch(none) : [], whole ? projects.list().catch(none) : []]);
      return {
        ai, gather, tasks, schedule, notes, categories: cats, today: todayISO(), peopleSvc: people, decisions,
        ...(strands ? { strands } : {}), ...(ledger ? { ledger } : {}), ...(tracker ? { tracker } : {}), ...(rules ? { rules } : {}),
        ...(whole ? { people: who.map((p) => ({ id: p.id, name: p.data.name })), projects: plans.map((p) => ({ id: p.id, title: p.data.title })) } : {}),
      };
    },
    gym: () => gym, rules: () => rules,
    kept: { notes, projects, goals, people, areas: categories, accounts: money, ...(ledger ? { ledger } : {}), ...(tracker ? { tracker } : {}), ...(strands ? { strands } : {}), ...(brainMemory ? { memory: brainMemory } : {}), ...(metrics ? { metrics } : {}), ...(routine ? { routine } : {}) },
    waiting: () => (store0 && userId ? new WaitingService(store0, userId) : null),
    trash: () => trash,
  } }), [tasks, decisions, schedule, notes, categories, people, projects, goals, money, metrics, routine, strands, brainMemory, ledger, tracker, gym, store0, userId, ai, gather, trash, rules]);
  const playBack = useCallback(async (kept: string): Promise<{ left: string[] }> => {
    const u = readLineUndo(kept);
    if (!u) throw new Error("no way back");
    return playUndo(u, writes);
  }, [writes]);
  return { writes, playBack };
}

export function useChatTools(ai: AIService) {
  const tasks = useTasks();
  const schedule = useSchedule();
  const people = usePeople();
  const chat = useChat();
  const google = useOptionalGoogle();
  const userId = useUserId();
  const tracker = useOptionalTracker(), rules = useOptionalRules(), categories = useCategories();
  const { writes, playBack } = useWrites(ai);

  const [working, setWorking] = useState<string | null>(null);
  const ctx = useRef<ToolContext>({ seen: new Set(), now: new Date() });
  const everything = useEverything();
  /** The line being answered. A turn is one at a time, and nothing here is asked for outside one. */
  const line = useRef<TurnOpts["line"] | null>(null);

  const store = useMemo(() => storeFor(userId ?? "signed-out"), [userId]);
  useEffect(() => {
    const sync = () => store.invalidate();
    return watchLimits(sync);
  }, [store]);
  // The free inbox grant is the account's where the server keeps it (limits.ts): read once, when the conversation opens.
  useEffect(() => { void store.limits.join(userId && supabase ? grantServer(supabase as unknown as RpcClient) : null).then((changed) => { if (changed) store.invalidate(); }, () => {}); }, [store, userId]);
  const impls = useMemo(() => {
    // Everything said, in every conversation: the line being answered is not something he said before.
    const heard = async () => (await chat.list()).filter((m) => m.id !== line.current?.id && !m.data.receipt);
    return makeReadTools({
      everything: () => everything(true),
      events: () => schedule.listDisplayEvents(),
      tasks: () => tasks.listTasks(),
      spent: async () => (tracker ? (await tracker.load()).txs : []),
      async mail() {
        const api = google?.apis("mail")[0]?.api;
        return api ? { searchThreads: (q, max) => api.searchThreads(q, max) } : null;
      },
      letter: async (id) => (await line.current?.elsewhere.letter?.(id)) ?? null,
      async said() { const all = await heard(), l = line.current; return { all, sent: l ? await l.send(all) : [] }; },
      async answer(question) {
        const l = line.current;
        return l ? fromRecords(question, deskForAI(l.desk), elsewhereForAI(l.elsewhere, async () => l.send(await heard()))) : null;
      },
      show: async (files) => (await line.current?.show?.(files)) ?? [],
      today: () => todayISO(),
    });
  }, [everything, tasks, schedule, chat, tracker, google]);

  // What turns a change the model asked for into its exact content. Reads and nothing else (propose.ts).
  const proposers = useMemo(() => makeProposers({
    task: (id) => tasks.task(id),
    async person(id) {
      const p = await people.get(id);
      return p ? { name: p.data.name } : null;
    },
    today: () => todayISO(),
    desk: () => { if (!line.current) throw new Error("no line"); return deskForAI(line.current.desk); },
    morning: morningTime,
    async filedBy(words) {
      const rule = rules ? await areaRule(words, rules) : null, area = rule ? (await categories.list().catch(() => [])).find((c) => c.id === rule.data.to) : undefined;
      // A rule that points at an area he no longer has files nothing.
      return rule && area ? { id: area.id, name: area.data.name, by: rule.data.from } : null;
    },
  }), [tasks, people, rules, categories]);

  const run = useCallback(async (history: AIMessage[], system: AISystem, { recordRead, place, soon, line: his, talk, signal, asOf, writing }: TurnOpts): Promise<TurnResult> => {
    ctx.current.now = new Date();
    line.current = his;
    if (his.named?.length) ctx.current.seen = new Set([...ctx.current.seen, ...his.named]);
    return runToolTurn(history, {
      // A REQUEST THAT DIED ON THE WAY IS ASKED AGAIN (26 December 2026: "Couldn't reach HAiGEN" while the server was answering every
      // request). One step is one request, and nothing has been done with its answer yet, so asking the same step again repeats nothing.
      step: (messages, last, words) => stepHeard((heard) => ai.completeTurn(messages, system, { tools: TOOL_NAMES, ...(last ? { last } : {}), kind: "chat", reads: [], ...(asOf === undefined ? {} : { asOf }), ...(signal ? { signal } : {}), ...(heard ? { onWords: heard } : {}) }), words, signal),
      dispatch: {
        impls, proposers, ...(talk ? { talk: { handOff: talk.handOff, choose: talk.choose, async undo(ids: string[]) {
          if (!talk.undoes) throw new ToolFailure("not_asked", UNDO_TEXT.not_asked);
          const out: { id: string; ok: boolean; text: string }[] = [];
          for (const id of ids) out.push({ id, ...await talk.undo(id) });
          his.desk.fresh();
          return out;
        } } } : {}), proposals: store, limitVersion: store.limits.version, ctx: ctx.current,
        // What it does next is worked out from the records as they are after this one.
        place: async (tool, content) => { const p = await place(tool, content); if (p.state === "done") his.desk.fresh(); return p; },
      },
      ...(recordRead ? { recordRead } : {}),
      ...(soon ? { soon } : {}),
      ...(writing ? { writing } : {}),
      working: setWorking,
    });
  }, [ai, impls, proposers, store]);

  /** What he has that this line could be about, for the assistant to have in front of it (atHand.ts). Nothing at all when it could not be read. */
  const inHand = useCallback(async (desk: Desk, said: string): Promise<Hand> => atHand(deskForAI(desk), said, { mail: !!google?.apis("mail")[0]?.api, morning: morningTime() }).catch(() => ({ text: "", refs: [] })), [google]);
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
  const again = useCallback((content: ProposalContent) => asItStands(content, writes, todayISO()), [writes]);
  return { store, run, inHand, working, answer, ownWords, granted, playBack, again };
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
