// THE AI HUB (docs/jarvis-unified, IMPLEMENTATION-SPEC.md 01, 09; slice 04).
// Under Brain, three tabs and nothing more: Agents, Review, Activity. Every
// visible action goes to the substrate's functions; nothing here decides
// anything on its own. The screen inherits section 09's states: a skeleton
// on first load only, saved content with a quiet line on a failed refresh,
// an empty state only after an empty answer, an offline banner that disables
// writes and keeps everything readable.

import { KindGlyph } from "../shared/anatomy";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activityFeed, type FeedRow } from "../substrate/commands/receipts";

function RecentWork({client,refresh,open}:{client:RpcClient;refresh:number;open:(id:string)=>void}){
  const [rows,setRows]=useState<FeedRow[]>([]);
  useEffect(()=>{
    let active=true;
    setRows([]);
    void activityFeed(client,"global",{limit:100}).then(result=>{
      if(!active||!result.ok)return;
      const seen=new Set<string>();
      setRows(result.value.rows.filter(row=>{
        if(seen.has(row.action_id))return false;
        seen.add(row.action_id);
        return !row.erased&&!row.reversal_action_id&&row.state==="confirmed"&&
          (row.assurance==="verified_jarvis"||row.assurance==="provider_ack");
      }).slice(0,3));
    }).catch(()=>{});
    return ()=>{active=false};
  },[client,refresh]);
  return rows.length?<><div className="sh2 sh2-quiet"><span className="t">Checked Work</span></div><div className="pad-x">{rows.map(r=>
    <button key={r.action_id} className="hg-line" onClick={()=>open(r.action_id)}><KindGlyph kind="assistant" />{r.exact_verb} · {r.actor_display} · {new Date(r.occurred_at).toLocaleDateString()}</button>)}</div></>:null;
}
import PageHeader from "../shared/PageHeader";
import SettingsGuest from "../more/SettingsGuest";
import { AI_RULES } from "../settings/homes";
import { Head, Card as SetCard, Row as SetRow } from "../settings/kit";
import SkeletonRows from "../shared/SkeletonRows";
import { usePushDepth } from "../shared/pushNav";
import { showToast } from "../shared/toast";
import { attemptWrite } from "../shared/guard";
import { supabase } from "../auth/supabaseClient";
import { useAccessToken, useOptionalNotes, useOptionalProfile, useOptionalTasks, useOptionalTrash, useUserId } from "../data/NotesProvider";
import { getAIControl, setAIControl } from "../ai/levelStore";
import { useAdminAiBlocked } from "../ai/useAdminAiGate";
import { DEFAULT_AI_LEVEL, type AIControlState } from "../ai/aiGate";
import { overTryAgain, COMMAND_LINES, failure, type CommandFailure } from "../substrate/commands/errors";
import { useSlow } from "../shared/useSlow";
import { ADMIN_OFF, HUB_TITLE, NOTE_NOT_FOUND, TABS, sweepLine, type ActivityFilter, type HubTab } from "./copy";
import { checkDependencies, continuityOverview, questionSeen, answerQuestion, decideRequest, settleRequest, undoRequest, recordStage, type WorkRequest, type WorkItem, type TrackState, hubOverview, addManualAssistant, sweepExpiredShares, type ContinuityOverview, type WorkQuestion, type HubOverview, type ProposalSegment, type RpcClient } from "./hubClient";
import AgentsTab from "./AgentsTab";
import AgentDetail from "./AgentDetail";
import ContextPreview from "./ContextPreview";
import ReviewTab from "./ReviewTab";
import DecisionDetail from "./DecisionDetail";
import ActivityTab from "./ActivityTab";
import ReceiptDetail from "./ReceiptDetail";
import { AddAssistantSheet } from "./sheets";
import QuestionSheet from "./QuestionSheet";
import RequestSheet from "./RequestSheet";
import DeleteRequestSheet from "./DeleteRequestSheet";
import { DELETE_WORDS, checkDelete, isDeleteRequest, playDeleteUndo, readDeleteCard, readDeletePayload, runDelete, type DeleteDeps, type DeleteLine, type DeleteUndo } from "./deleteRequest";
import StageSheet from "./StageSheet";
import { isYours } from "./WorkSection";
import RoomScreen from "./RoomScreen";
import { useRoomRefresh, type RoomFreshness } from "./useRoomRefresh";
import { ackFlag, agentHub, cancelWork, roomJobs, roomState, settleFlag, wakeProofBoard, type AgentHub, type RoomJobs, type RoomState, type WakeProofBoard } from "./hubClient";
import type { JobUndo } from "../chat/tools/jobUndo";
import { ROOM_WORDS } from "./hubWords";
import { useAgentRequests } from "../chat/tools/useChatTools";
import type { AgentCard, AgentOperation } from "../chat/tools/agentRequests";
import type { ProposalContent } from "../chat/tools/proposals";
import type { CommandErrorCode } from "../substrate/commands/errors";
import { shownOverview } from "./format";
import { Foot } from "../settings/kit";
import type { DependencyOption } from "./DecisionSheet";
import { oweThing, owedThing, takeThing, useOwedThing, type Owed } from "../push/pingOwed";
import { PING_WORDS } from "../push/pingTarget";
import { messageLine, showFound } from "../chat/foundLine";

type Screen =
  | { kind: "root" }
  | { kind: "agent"; id: string }
  | { kind: "preview"; connectionId: string | null; projectId: string }
  | { kind: "decision"; itemId: string }
  | { kind: "receipt"; actionId: string }
  | { kind: "room" };

export const OFFLINE_LINE = "Offline · Showing Saved Data";
export const REFRESH_FAILED = "Couldn't Refresh · Showing Saved Data";

const NO_ROOM: AgentHub["room"] = [], NO_AGENTS: AgentHub["agents"] = [];
let lastHub: { owner: string; hub: AgentHub } | null = null;
/** How long the Room's first read may stand as grey bars before the Room says it cannot be reached. The read is not stopped by it. */
const ROOM_WAIT_MS = 6_000;

export default function HubFlow({ back = "", onBack, onOpenEntity, onOpenEmail, client: given, initialTab = "agents", initialScreen = "root", front }: {
  /** The page that opened it, named by that page. */
  back?: string;
  onBack: () => void;
  onOpenEntity?: (kind: string, id: string) => void;
  onOpenEmail?: () => void;
  /** The session's client. A test passes a fake; undefined means the app's. */
  client?: RpcClient | null;
  initialTab?: HubTab;
  /** The sidebar's The Room opens straight into it. */
  initialScreen?: "root" | "room";
  /** The Room beside the conversation, one tap away on the main screen: only the Room is drawn, never the Hub around it. */
  front?: { onConnect: () => void };
}) {
  const client: RpcClient | null = given === undefined ? supabase : given;
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [screen, setScreen] = useState<Screen>({ kind: initialScreen });
  const [overview, setOverview] = useState<HubOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<CommandFailure | null>(null);
  // The Room's own read, apart from the Hub's: it failed (roomError), or it has taken longer than a person waits (roomSlow, below).
  const [roomError, setRoomError] = useState<CommandFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [offline, setOffline] = useState(typeof navigator !== "undefined" && navigator.onLine === false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [segment, setSegment] = useState<ProposalSegment>("decided");
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [refreshKey, setRefreshKey] = useState(0);
  const [work, setWork] = useState<ContinuityOverview | null>(null);
  // The Room beside the conversation opens on what it held last, so the box and the people are there at once and a read brings the rest.
  const owner = useUserId();
  const [hub, setHub] = useState<AgentHub | null>(() => (front && owner && lastHub && lastHub.owner === owner ? lastHub.hub : null));
  useEffect(() => { if (hub && owner) lastHub = { owner, hub }; }, [hub, owner]);
  // The Room's job cards (0082). Without it the Room draws the waiting cards from the overview and no Done Today.
  const [jobs, setJobs] = useState<RoomJobs | null>(null);
  // The one state (0084, 0085): who is here and what needs a look. Without it the Room and the Hub draw as they did before.
  const [state, setState] = useState<RoomState | null>(null);
  // Last night's wake check (0111). Read beside the rest and waited on by nothing; a server without it, or a read that fails, draws nothing.
  const [wakeProof, setWakeProof] = useState<WakeProofBoard | null>(null);
  const [fresh, setFresh] = useState<RoomFreshness | null>(null);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<WorkQuestion | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [req, setReq] = useState<WorkRequest | null>(null);
  const [reqCard, setReqCard] = useState<AgentCard | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);
  const [proof, setProof] = useState<{ work: WorkItem; tracks: TrackState[] } | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  // The AI's own rules left Settings (Dave's W18 ruling, adopted 26 December 2026: "Never in Settings: per-AI freedom rows") and open from here.
  const [rule, setRule] = useState<(typeof AI_RULES)[number]["route"] | null>(null);
  const pushCls = usePushDepth(screen.kind === "root" && !rule ? 0 : 1);

  const nextRead = useRoomRefresh(client, screen.kind === "room", offline, setHub, setJobs, setState, setFresh);
  const load = useCallback(async (check = false) => {
    if (!client) { setLoading(false); setError(failure("UNAVAILABLE")); return; }
    setLoading(true);
    setRoomError(null);
    setAttempt((n) => n + 1);
    // The Room waits for nothing but its own read.
    // A read that fails keeps what is shown: throwing it away took the box, his words and the keyboard off the screen.
    // AND IT SAYS SO WHEN THAT READ DOES NOT COME (27 December 2026, live, signed in as Dave: "grey skeleton bars for over 13 seconds and
    // never loaded"). The server had stopped answering. The bars stood for as long as EVERY read of the Hub took, one of them waited for
    // before the others began: fifteen seconds, then fifteen more. The Room's reads start at once now, its own failure is its own, and
    // past ROOM_WAIT_MS it says it cannot be reached with Try Again while the read goes on (roomSlow); an answer that lands late is still drawn.
    const current = nextRead();
    const room = agentHub(client).then((h) => { if (!current("hub")) return h; if (h.ok) { setHub(h.value); setRoomError(null); } else setRoomError(h); return h; });
    const cards = roomJobs(client).then((j) => { if (j.ok && current("jobs")) setJobs(j.value); });
    const who = roomState(client).then((st) => { if (st.ok && current("state")) setState(st.value); });
    if (check) await checkDependencies(client);
    // The agent layer's scoreboard (0074) beside the overview. A deploy without the migration answers an error: the section is
    // simply not drawn, and nothing else on the Hub depends on it.
    // The hub (0078): the room, each assistant's check-in and tiers. Without it the Room says it opens once assistants are connected.
    const [r, w] = await Promise.all([hubOverview(client), continuityOverview(client), room, cards, who]);
    // Last night's wake check (0111), asked after the page's own reads and waited on by nothing.
    void wakeProofBoard(client).then((b) => { if (b) setWakeProof(b); }, () => {});
    setWork(w.ok ? w.value : null);
    // An answer with nothing in it is no overview: reading it threw, and the page stayed on its bars for good.
    if (r.ok && r.value) {
      setOverview(shownOverview(r.value));
      setError(null);
      setProjectId((p) => p && r.value.projects.some((x) => x.id === p) ? p : r.value.projects[0]?.id ?? null);
    } else setError(r.ok ? failure("UNAVAILABLE") : r);
    setLoading(false);
    setRefreshKey((k) => k + 1);
  }, [client, nextRead]);
  useEffect(() => { void load(true); }, [load]);
  const roomSlow = useSlow(loading && !hub, ROOM_WAIT_MS, attempt);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const on = () => { setOffline(false); void load(); };
    const off = () => setOffline(true);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [load]);

  // The AI switch, the same truth AI Control writes: the profile, mirrored
  // into the session the instant it is tapped, put back if the write fails.
  const profile = useOptionalProfile();
  const adminOff = useAdminAiBlocked();
  const [ctrl, setCtrl] = useState<AIControlState>(() => getAIControl());
  const aiOn = !adminOff && ctrl.level !== "off";
  // Clear Expired Shares: the context sweep, on the person's own tap (nothing in this deployment runs on a timer).
  const token = useAccessToken();
  const [sweeping, setSweeping] = useState(false);
  const sweep = async () => {
    if (sweeping) return;
    setSweeping(true);
    const r = await sweepExpiredShares(token);
    setSweeping(false);
    showToast({ error: !r.ok, message: r.ok ? sweepLine(r.value.expired, r.value.purged) : COMMAND_LINES[r.code] });
  };
  const toggleAI = async () => {
    if (adminOff) { showToast({ message: ADMIN_OFF }); return; }
    if (!profile) { showToast({ error: true, message: COMMAND_LINES.UNAVAILABLE }); return; }
    const prev = ctrl;
    const next: AIControlState = aiOn ? { ...ctrl, level: "off" } : { ...ctrl, level: DEFAULT_AI_LEVEL };
    setCtrl(next); setAIControl(next);
    const ok = await attemptWrite(() => profile.save({ ai: next }));
    if (!ok) { setCtrl(prev); setAIControl(prev); }
  };

  // The project's open tasks, as dependency options for a decision.
  const tasks = useOptionalTasks();
  const [taskOptions, setTaskOptions] = useState<DependencyOption[]>([]);
  useEffect(() => {
    let on = true;
    if (!tasks || !projectId) { setTaskOptions([]); return; }
    void tasks.listTasks().then((list) => {
      if (!on) return;
      setTaskOptions(list.filter((t) => (t.data as { projectId?: string }).projectId === projectId && !t.data.done)
        .map((t) => ({ id: t.id, label: t.data.text || "Task", kindLabel: "Task" })));
    }).catch(() => { if (on) setTaskOptions([]); });
    return () => { on = false; };
  }, [tasks, projectId, refreshKey]);

  const changed = async () => { await load(); };

  // A question routed to him (0075). Opening it is the evidence it was seen; the answer wakes the work that waited on it.
  const openQuestion = (q: WorkQuestion) => {
    setAskError(null);
    setAsking(q);
    if (client) void questionSeen(client, q.id);
  };
  const answer = async (key: string, words: string) => {
    if (!client || !asking) return;
    setBusy("answer");
    const r = await answerQuestion(client, asking.id, key, words);
    setBusy(null);
    if (!r.ok) { setAskError(COMMAND_LINES[r.code]); return; }
    // The sheet closes first: a toast under an open sheet cannot be seen.
    setAsking(null);
    showToast({ message: answeredLine(r.value.woke?.length ?? 0) });
    await load();
  };

  // AN AGENT'S REQUEST (Phase 3). The card is drawn against the record as it is now; Approve asks the server first (the exact payload's
  // hash, seven days, one use, the switch, the connection, a hold, a newer ruling) and only its yes makes the change, by the chat's own
  // executor, with the record and Undo. What the write did goes back to the server, so the agent hears done or not done, never nothing.
  const agentReqs = useAgentRequests();
  // A DELETE REQUEST (0121, 2 January 2027) has its own card and its own hands (hub/deleteRequest.ts): the pages' own delete, into the
  // Trash, and only from that card's button. The three older operations go on through the chat's executor below, untouched.
  const delTasks = useOptionalTasks(), delNotes = useOptionalNotes(), delTrash = useOptionalTrash();
  const delDeps = useMemo<DeleteDeps | null>(() => (delTasks && delNotes ? { tasks: delTasks, notes: delNotes, trash: delTrash } : null), [delTasks, delNotes, delTrash]);
  const [delLines, setDelLines] = useState<DeleteLine[] | null>(null);
  const openRequest = (r: WorkRequest) => {
    setReqError(null); setReqCard(null); setDelLines(null); setReq(r);
    if (isDeleteRequest(r)) {
      const asked = readDeletePayload(r.payload);
      if (asked && delDeps) void readDeleteCard(asked, delDeps).then(setDelLines, () => setReqError(DELETE_WORDS.unreached));
      else if (asked) setReqError(DELETE_WORDS.unreached);
      return;
    }
    const target = r.operation === "task.update" ? (r.payload as { task_id?: string })?.task_id ?? null : null;
    void agentReqs.card(changeOf(r), r.payload, r.id, target).then(setReqCard, () => setReqCard({ ok: false, why: "gone" }));
  };
  const approveRequest = async (content: ProposalContent, given?: WorkRequest) => {
    const r = given ?? req;
    if (!client || !r) return;
    setBusy("request");
    let decided = false;
    const done = await agentReqs.run(async () => {
      const d = await decideRequest(client, r.id, "approve", r.payload_hash);
      if (!d.ok) return { ok: false, message: requestRefusal(d.code) };
      decided = true;
      return { ok: true };
    }, content);
    if (!done.ok) {
      if (decided) await settleRequest(client, r.id, "failed", undefined, done.message);
      setBusy(null);
      if (given) showToast({ error: true, message: done.message }); else setReqError(done.message);
      if (decided) await load();
      return;
    }
    // What Undo needs rides in the record, so a refresh or another device draws the same receipt with the same Undo (0082).
    await settleRequest(client, r.id, "done", { receipt: done.receipt, ...(done.kept ? { undo: done.kept } : {}) });
    setBusy(null);
    setReq(null);
    showToast({ message: done.toast, actionLabel: "Undo", onAction: () => void (async () => {
      if (await attemptWrite(done.undo)) await undoRequest(client, r.id);
      await load();
    })() });
    await load();
  };
  // HIS TAP ON A DELETE CARD. The server's yes first (the payload's hash, seven days, one use, his tier, a hold, a newer ruling); only then
  // is each record that is still there under its name moved to the Trash, and what happened is settled on the request: done with the
  // receipt and what Undo needs, or nothing deleted and why. The sheet closes before the toast, which a sheet would cover.
  const approveDelete = async () => {
    const r = req;
    if (!client || !r || !isDeleteRequest(r)) return;
    const asked = readDeletePayload(r.payload);
    if (!asked || !delDeps) { setReqError(asked ? DELETE_WORDS.unreached : DELETE_WORDS.bad); return; }
    setBusy("request");
    const d = await decideRequest(client, r.id, "approve", r.payload_hash);
    if (!d.ok) { setBusy(null); setReqError(requestRefusal(d.code)); return; }
    const done = await runDelete(asked, delDeps);
    if (done.outcome === "done") await settleRequest(client, r.id, "done", done.result);
    else await settleRequest(client, r.id, done.outcome, undefined, done.receipt);
    setBusy(null);
    setReq(null);
    if (done.outcome !== "done") showToast({ error: true, message: done.receipt });
    else showToast({ message: done.receipt, actionLabel: "Undo", onAction: () => void (async () => {
      const back = await done.undo();
      if (back.left === 0) { await undoRequest(client, r.id); showToast({ message: DELETE_WORDS.undone(back.back) }); }
      else showToast({ error: true, message: DELETE_WORDS.notUndone(back.back, back.left) });
      await load();
    })() });
    await load();
  };
  const declineRequest = async (given?: WorkRequest) => {
    const r = given ?? req;
    if (!client || !r) return;
    setBusy("request");
    const d = await decideRequest(client, r.id, "decline", r.payload_hash);
    setBusy(null);
    if (!d.ok) { if (given) showToast({ error: true, message: requestRefusal(d.code) }); else setReqError(requestRefusal(d.code)); return; }
    setReq(null);
    showToast({ message: "Declined" });
    await load();
  };
  // THE ROOM'S CARDS act through the same handlers. Its primary chip approves the card exactly as the full card would draw it; a card that
  // can no longer be approved (the task changed, is gone or done) opens the full card instead, which says why. Undo on a done card plays
  // back what the record kept, then marks the request undone; a step that could not be put back leaves it done and the toast says so.
  const roomApprove = async (r: WorkRequest) => {
    // A delete is approved only on its own card, where every record is named.
    if (isDeleteRequest(r)) { openRequest(r); return; }
    const target = r.operation === "task.update" ? (r.payload as { task_id?: string })?.task_id ?? null : null;
    const card = await agentReqs.card(changeOf(r), r.payload, r.id, target).catch(() => null);
    if (!card || !card.ok) { openRequest(r); return; }
    await approveRequest(card.content, r);
  };
  const roomUndo = async (r: WorkRequest, u: JobUndo | DeleteUndo) => {
    if (!client) return;
    setBusy("undo");
    if (u.kind === "undelete") {
      // What a delete request deleted comes back under its own ids; one that cannot leaves the job done and the toast says how many.
      const back = delDeps ? await playDeleteUndo(u, delDeps) : null;
      if (back && back.left === 0) { await undoRequest(client, r.id); showToast({ message: DELETE_WORDS.undone(back.back) }); }
      else showToast({ error: true, message: back ? DELETE_WORDS.notUndone(back.back, back.left) : DELETE_WORDS.unreached });
    } else if (await attemptWrite(() => agentReqs.undo(u))) { await undoRequest(client, r.id); showToast({ message: "Undone" }); }
    setBusy(null);
    await load();
  };

  // Approved and never settled: the page closed between his tap and the write. The record says whether it landed; nothing is run again.
  const checked = useRef(new Set<string>());
  useEffect(() => {
    if (!client || !agentReqs.ready) return;
    for (const r of work?.unsettled ?? []) {
      if (checked.current.has(r.id)) continue;
      if (isDeleteRequest(r)) {
        // A delete approved and never settled: the records say what went. Unreadable, it is looked at again on a later read.
        const asked = readDeletePayload(r.payload);
        if (!asked || !delDeps) continue;
        checked.current.add(r.id);
        void checkDelete(asked, delDeps).then((seen) => {
          if (!seen) { checked.current.delete(r.id); return; }
          return seen.outcome === "done" ? settleRequest(client, r.id, "done", seen.result) : settleRequest(client, r.id, "failed", undefined, seen.error);
        }, () => { checked.current.delete(r.id); });
        continue;
      }
      checked.current.add(r.id);
      void agentReqs.check(changeOf(r), r.payload, r.id).then((seen) => {
        if (seen === "yes") return settleRequest(client, r.id, "done", { receipt: "Made before the page closed" });
        if (seen === "no") return settleRequest(client, r.id, "failed", undefined, "Not made: the page closed first");
        if (seen === "changed") return settleRequest(client, r.id, "changed", undefined, "The record changed first");
      });
    }
  }, [client, work, agentReqs, delDeps]);

  // A PIECE OF WORK'S PROOF (Phase 4). He gives the stages that are his: his approval, or his own check that it works.
  const openWork = (work: WorkItem, tracks: TrackState[]) => { setProofError(null); setProof({ work, tracks }); };
  const giveStage = async (track: TrackState["track"], stage: "approved" | "verified" | "read_back", words: string) => {
    if (!client || !proof) return;
    setBusy("stage");
    const r = await recordStage(client, proof.work.id, track, stage, "reached", words);
    setBusy(null);
    if (!r.ok) { setProofError(COMMAND_LINES[r.code]); return; }
    setProof(null);
    showToast({ message: stage === "approved" ? "Approved" : "Checked" });
    await load();
  };

  // WHAT NEEDS A LOOK (0084, 0085). His word settles an action nobody could check; the rest he has seen, and each stays until its cause is gone.
  const flagAct = async (id: string, act: "happened" | "didNot" | "seen") => {
    if (!client) return;
    setBusy("flag");
    const r = act === "seen" ? await ackFlag(client, id) : await settleFlag(client, id, act === "happened");
    setBusy(null);
    if (!r.ok) { showToast({ error: true, message: COMMAND_LINES[r.code] }); return; }
    await load();
  };
  const stopWork = async () => {
    if (!client || !proof) return;
    setBusy("stop");
    const r = await cancelWork(client, proof.work.id);
    setBusy(null);
    if (!r.ok) { setProofError(COMMAND_LINES[r.code]); return; }
    setProof(null);
    showToast({ message: "Job Stopped" });
    await load();
  };

  const add = async (name: string) => {
    if (!client) return;
    setBusy("add");
    const r = await addManualAssistant(client, name);
    setBusy(null);
    if (!r.ok) { showToast({ error: true, message: COMMAND_LINES[r.code] }); return; }
    setAdding(false);
    showToast({ message: `Added Assistant · ${name}` });
    await load();
    setScreen({ kind: "agent", id: r.value.connection_id });
  };

  // A kept exploration lives in Review > Mentioned, under its project: the Hub
  // opens it itself, because the shell's Notes screen cannot load one and landed
  // on an empty editor (2026-10-04). A note that is no longer in the overview
  // says so and stays put.
  const openItem = onOpenEntity ? (kind: string, id: string) => {
    if (kind !== "exploration") { onOpenEntity(kind, id); return; }
    const note = overview?.exploration_notes.find((n) => n.id === id);
    if (!note) { showToast({ message: NOTE_NOT_FOUND }); return; }
    if (note.project_id) setProjectId(note.project_id);
    setSegment("mentioned");
    setTab("review");
    setScreen({ kind: "root" });
  } : undefined;
  const connectionOf = (id: string) => overview?.connections.find((c) => c.id === id) ?? null;
  const projectTitle = (id: string) => overview?.projects.find((p) => p.id === id)?.title ?? "Project";

  // A TAPPED ALERT OPENS THE EXACT THING (27 December 2026, line 27 of his list; push/pingOwed.ts). The shell opened this place; what the
  // alert named is taken here. A message: the Room goes to its line and marks it, the way the conversation's search does. A question or a
  // request: its own sheet opens over the Hub. What is on the screen may be older than the alert, so a thing that is not there is read
  // for once before anything is said: gone is said in one line with the place open behind it, and a read that failed says so with Try
  // Again. Trouble is Needs You's (today/Remodel.tsx). Nothing here answers, approves or confirms anything: it opens what he tapped.
  const owed = useOwedThing();
  const sought = useRef<Owed | null>(null);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const doors = useRef({ openQuestion, openRequest });
  doors.current = { openQuestion, openRequest };
  useEffect(() => {
    if (!owed || !client || owed.kind === "trouble" || owed.kind === "digest") return;
    const missed = (t: Owed) => { takeThing(t); showToast({ error: true, message: PING_WORDS.unread[t.kind], actionLabel: PING_WORDS.again, onAction: () => oweThing(t) }); };
    const still = (t: Owed) => here.current && owedThing() === t;
    if (owed.kind === "message") {
      if (screen.kind !== "room") return;
      if (hub?.room.some((m) => m.id === owed.id)) { takeThing(owed); showFound(messageLine(owed.id)); return; }
      if (sought.current === owed) return;
      sought.current = owed;
      const current = nextRead();
      void agentHub(client).then((h) => {
        if (!still(owed)) return;
        if (!h.ok) { missed(owed); return; }
        // There now: the Room is drawn with it, and this runs again and goes to it.
        if (current("hub")) { setHub(h.value); setRoomError(null); }
        if (!h.value.room.some((m) => m.id === owed.id)) { takeThing(owed); showToast({ message: PING_WORDS.gone.message }); }
      }, () => { if (still(owed)) missed(owed); });
      return;
    }
    // The Room beside the conversation is not the Hub: the shell opens the Hub for these.
    if (front || sought.current === owed) return;
    sought.current = owed;
    void continuityOverview(client).then((w) => {
      if (!still(owed)) return;
      if (!w.ok) { missed(owed); return; }
      takeThing(owed);
      setWork(w.value);
      const q = owed.kind === "question" ? w.value.questions?.find((x) => x.id === owed.id) : undefined;
      const r = owed.kind === "request" ? w.value.requests?.find((x) => x.id === owed.id) : undefined;
      if (!q && !r) { showToast({ message: PING_WORDS.gone[owed.kind] }); return; }
      setRule(null); setTab("agents"); setScreen({ kind: "root" });
      if (q) doors.current.openQuestion(q); else if (r) doors.current.openRequest(r);
    }, () => { if (still(owed)) missed(owed); });
  }, [owed, hub, screen.kind, client, !!front, nextRead]);

  // One request's card at a time: the delete card for a delete request, the change card for the other three.
  const reqSheet = !req ? null : isDeleteRequest(req)
    ? <DeleteRequestSheet request={req} lines={delLines} busy={busy === "request"} error={reqError}
        onApprove={() => void approveDelete()} onDecline={() => void declineRequest()} onCancel={() => setReq(null)} />
    : <RequestSheet request={req} card={reqCard} busy={busy === "request"} error={reqError}
        onApprove={(c) => void approveRequest(c)} onDecline={() => void declineRequest()} onCancel={() => setReq(null)} />;

  if (client && overview && screen.kind === "agent") {
    const c = connectionOf(screen.id);
    if (c) return <div className={pushCls}><AgentDetail client={client} connection={c} projects={overview.projects} aiAllowed={aiOn} adminOff={adminOff} offline={offline}
      hubAgent={hub?.agents.find((a) => a.connection_id === c.id) ?? null} hubOpen={hub !== null}
      onBack={() => setScreen({ kind: "root" })} onChanged={changed} onPreview={(connectionId, pid) => setScreen({ kind: "preview", connectionId, projectId: pid })} /></div>;
  }
  if (client && overview && screen.kind === "preview") {
    return <div className={pushCls}><ContextPreview client={client} connection={screen.connectionId ? connectionOf(screen.connectionId) : null} projectId={screen.projectId} projectTitle={projectTitle(screen.projectId)} offline={offline}
      onBack={() => setScreen(screen.connectionId ? { kind: "agent", id: screen.connectionId } : { kind: "root" })}
      onImported={() => { void load(); setProjectId(screen.projectId); setSegment("mentioned"); setTab("review"); setScreen({ kind: "root" }); }} /></div>;
  }
  if (client && overview && screen.kind === "decision") {
    return <div className={pushCls}><DecisionDetail client={client} itemId={screen.itemId} overview={overview} offline={offline} taskOptions={taskOptions}
      onBack={() => setScreen({ kind: "root" })} onChanged={changed} onOpenItem={openItem} /></div>;
  }
  // One place on the page whether it is open yet or not, so the box he is typing in is never taken down and put back.
  if (client && (hub || front) && screen.kind === "room") {
    return <div className={pushCls}><RoomScreen {...(front ? { front } : {})} client={client} room={hub?.room ?? NO_ROOM} agents={hub?.agents ?? NO_AGENTS} offline={offline} onBack={() => setScreen({ kind: "root" })} onChanged={changed}
      closed={hub ? null : loading && !roomError && !roomSlow ? "loading" : { line: offline ? OFFLINE_LINE : COMMAND_LINES[(roomError ?? error)?.code ?? "UNAVAILABLE"], retry: () => void load(true) }}
      state={state} fresh={fresh} onFlag={(id, act) => void flagAct(id, act)}
      jobs={{ waiting: jobs?.waiting ?? work?.requests ?? [], settled: jobs?.settled ?? [], busy,
        onApprove: (r) => void roomApprove(r), onDecline: (r) => void declineRequest(r), onOpen: openRequest, onUndo: (r, u) => void roomUndo(r, u) }} />
      {reqSheet}</div>;
  }
  if (client && screen.kind === "receipt") {
    return <div className={pushCls}><ReceiptDetail client={client} actionId={screen.actionId} offline={offline} back={HUB_TITLE} onBack={() => setScreen({ kind: "root" })} onChanged={changed} onOpenItem={openItem} /></div>;
  }

  // Nobody is signed in to anything: the Room says what it is for.
  if (front) return <RoomScreen front={front} client={client as unknown as RpcClient} room={NO_ROOM} agents={NO_AGENTS} offline={offline} onBack={onBack} onChanged={changed} />;
  if (rule) return <div className={pushCls}><SettingsGuest route={rule} back={HUB_TITLE} onLeave={() => setRule(null)} /></div>;

  return (
    <div className={"screen ruled hub " + pushCls}>
      <PageHeader title={HUB_TITLE} lead="Your assistants, what they need from you, and what they did." back={back} onBack={onBack}>
        <div className="pad-x">
          <div className="segmented" role="tablist" aria-label="AI Hub">
            {TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} className={"seg" + (tab === t.key ? " active" : "")} onClick={() => setTab(t.key)}>{t.label}</button>
            ))}
          </div>
        </div>
      </PageHeader>

      {offline && <Foot>{OFFLINE_LINE}</Foot>}
      {loading && !overview && <SkeletonRows rows={3} />}
      {error && !overview && !loading && (
        <>
          <div className="pad-x"><div className="card list-card-ruled">
            <div className="row"><div className="row-grow"><div className="conn-name">{overTryAgain(COMMAND_LINES[error.code])}</div></div></div>
          </div></div>
          <div className="notice-clear-row"><button className="row-act hub-quiet" onClick={() => void load(true)}>Try Again</button></div>
        </>
      )}
      {error && overview && (
        <>
          <div className="pad-x"><div className="card list-card-ruled">
            <div className="row"><div className="conn-name">{REFRESH_FAILED}</div></div>
          </div></div>
          <div className="notice-clear-row"><button className="row-act hub-quiet" onClick={() => void load()}>Try Again</button></div>
        </>
      )}

      {overview && client && tab === "agents" && (
        <><RecentWork client={client} refresh={refreshKey} open={actionId=>setScreen({kind:"receipt",actionId})}/>
        <AgentsTab connections={overview.connections} aiOn={aiOn} adminOff={adminOff} canToggle={!!profile} onToggleAI={() => void toggleAI()}
          onOpenAgent={(id) => setScreen({ kind: "agent", id })} onAdd={() => setAdding(true)} onSweep={() => void sweep()} sweeping={sweeping} work={work} onOpenQuestion={openQuestion} onOpenRequest={openRequest} onOpenWork={openWork}
          hub={hub} state={state} proof={wakeProof} onOpenRoom={() => { if (hub) setScreen({ kind: "room" }); else showToast({ message: ROOM_WORDS.closed }); }} /></>
      )}
      {overview && client && tab === "review" && (
        <ReviewTab client={client} overview={overview} projectId={projectId} onPickProject={setProjectId} segment={segment} onSegment={setSegment} offline={offline} taskOptions={taskOptions}
          onOpenDecision={(itemId) => setScreen({ kind: "decision", itemId })} onOpenEmail={onOpenEmail} onImport={(pid) => setScreen({ kind: "preview", connectionId: null, projectId: pid })} onChanged={changed} />
      )}
      {overview && client && tab === "activity" && (
        <ActivityTab client={client} overview={overview} refreshKey={refreshKey} filter={filter} onFilter={setFilter}
          onOpenReceipt={(actionId) => setScreen({ kind: "receipt", actionId })} onOpenDecision={(itemId) => setScreen({ kind: "decision", itemId })} onOpenEmail={onOpenEmail} onOpenReview={() => setTab("review")} />
      )}
      {/* WHAT THE AI MAY DO, WHERE THE AI IS. These four stood in Settings until 26 December 2026; his ruling keeps freedom rows out of it, and
          the hub's own order ends on the permissions, so they close the Assistants tab. Drawn whether or not the hub could be read. */}
      {tab === "agents" && (
        <>
          <Head label="What the AI May Do" />
          <SetCard>
            {AI_RULES.map((r) => <SetRow key={r.route} icon={r.icon} label={r.label} meta={r.says} onClick={() => setRule(r.route)} chev />)}
          </SetCard>
        </>
      )}
      <div className="screen-foot" />
      {asking && <QuestionSheet question={asking} busy={busy === "answer"} error={askError} onAnswer={(k, w) => void answer(k, w)} onCancel={() => setAsking(null)} />}
      {reqSheet}
      {proof && <StageSheet work={proof.work} tracks={proof.tracks} busy={busy === "stage" || busy === "stop"} error={proofError} onStop={() => void stopWork()}
        startsHere={work != null && work.tracks === undefined && isYours(proof.work)}
        onGive={(t, st, w) => void giveStage(t, st, w)} onCancel={() => setProof(null)} />}
      {adding && <AddAssistantSheet busy={busy === "add"} onSave={(n) => void add(n)} onCancel={() => setAdding(false)} />}
    </div>
  );
}

/** The receipt for his answer: what it set moving, by count. */
export function answeredLine(woke: number): string {
  return woke === 0 ? "Answered" : `Answered · ${woke} ${woke === 1 ? "Item" : "Items"} Ready`;
}

/** Why the server would not take his Approve, said for a card (the command lines name these for other surfaces). */
/** The operation of a request that is one of the three changes (0076). A delete request never reaches the chat's executor: every
 *  caller has branched on `isDeleteRequest` first. */
const changeOf = (r: WorkRequest): AgentOperation => r.operation as AgentOperation;

export function requestRefusal(code: CommandErrorCode): string {
  switch (code) {
    case "REVIEW_CHANGED": return "The Ask Changed · Nothing Was Changed";
    case "APPROVAL_EXPIRED": return "Its Seven Days Ran Out · Nothing Was Changed";
    case "CONNECTION_REVOKED": return "That Assistant’s Access Was Revoked · Nothing Was Changed";
    case "HELD": return "That Work Is On Hold · Nothing Was Changed";
    case "STALE_SCOPE": return "A Newer Ruling Came First · Nothing Was Changed";
    case "POLICY_NEVER": return "Set to Never for This Assistant · Nothing Was Changed";
    case "VERSION_CONFLICT": return "Already Decided · Nothing Was Changed";
    default: return COMMAND_LINES[code];
  }
}
