import { holdReload } from "../shared/reloadWhenSafe";
import { isProviderError } from "../ai/providerFailure";
import { KindGlyph, kindOf } from "../shared/anatomy";
import { dayAskAnswer, fitForAI, FIT_PLAIN, FIT_STEPS, FIT_TOOLS, nextAskAnswer, readClock, readDayAsk, readDueAsk, readDelete, readErrand, readNeverMind, readNextAsk, readNonsense, readUndo, tasksToDelete, type DeleteAsk } from "./readLine";
import { understand, exactTask } from "./understand";
import { undoRecord } from "./record";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, useMemo } from "react";
import { createPortal } from "react-dom";
import { refileWith, type Undo } from "./refile";
import PageHeader from "../shared/PageHeader";
import { ArrowDown, Volume2, X as XClose } from "../shared/icons";
import { RecordDoor, type JobProof } from "../core/recordViews";
import { continuityOverview } from "../hub/hubClient";
import { STAGE_WORDS } from "../hub/stages";
import { readOwes, owesAnswer, readCommitment } from "./commitments";
import { readRule, readRevoke, readWhy, ruleAnswer, whyAnswer, lastRuleIn, revokePreview } from "./rules";
import { useLearnedList } from "./useLearnedList";
import { weekdayShortDate } from "../shared/dateFormat";
import type { RecordRef } from "../core/RecordSheet";
import { clearAbout, readAbout, useAboutRecord } from "./aboutRecord";
import { COACH_THREAD } from "./coachThread";
import { COACH_PRIVATE, COACH_UNREAD, coachInstructions, coachScene } from "../gym/coach";
import { healthIsPrivate } from "../categories/privateAreas";
import { actOf, askOf, canUndo, CARD_MS, isOpen, jobsOf, keepAct, wasCutOff, type Ask, type AskOption } from "./ask";
import AskLine, { PlanLine, type LineAct } from "./AskLine";
import { useAsks } from "./useAsks";
import type { Placed, PlanJob } from "./asks";
import { cancelOf, filedAs, keepAs, moveOf, outcomeOf, repeatMove, taskChange, trackOf } from "./build";
import { lastDone, madeJustNow } from "./lastDone";
import { clashesOf, eventFacts, taskFacts } from "./tools/changes";
import { slotOf, type ProposalContent, type ProposalTool } from "./tools/proposals";
import type { Executed } from "./tools/execute";
import { asHis } from "./tools/own";
import { weekdayLongDate } from "../shared/dateFormat";
import { canSpeak, speak, stopSpeaking } from "../messages/readAloud";
import { useUserId, useChat, useTasks, useSchedule, useNotes, useCategories, useOptionalStrands, useOptionalDecisions, useOptionalLedger, useOptionalTracker, usePeople, useOptionalFiles, useFileStore, useOptionalGym, useOptionalBrainMemory, useOptionalGoals, useOptionalProjects, useStore } from "../data/NotesProvider";
import { readWhatNow, whatNowAnswer, readFind, foundAnswer, readTaskList, taskListAnswer, readBigger, biggerAnswer, readWaiting, waitingAnswer, readNotes, notesAnswer, readOpenSchedule, openScheduleAnswer } from "./oneDoor";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { briefLife } from "../today/stackLife";
import { readSamples } from "../shared/timeSense";
import { runSearch } from "../search/search";
import { docsOf, find } from "../search/find";
import { coverageOf } from "../search/coverage";
import { useEverything } from "../search/everything";
import { searchMail } from "./searchMail";
import { useOptionalGoogle } from "../connections/google/GoogleSession";
import { lastContactFor } from "../people/lastContact";
import { askSaid } from "../messages/saidWhat";
import { fullThreadsFor, SENT_BODY_CAP } from "../messages/sentBodies";
import { cleanBody } from "../messages/bodyText";
import { namePatterns } from "../people/mentions";
import { routeFile, parseRouteAnswer, ROUTE_PROMPT, DESTINATION_LABEL, isPdf, type FileDestination } from "../files/route";
import { fileStem, sizeLabel } from "../files/types";
import { buildVisionMessage } from "../ai/AIService";
import { encodeImageForVision } from "../shared/imageEncode";
import { getAIControl, getAIReads, readsStamp } from "../ai/levelStore";
import { refsOpen, saidForAI } from "../ai/whatItSees";
import { effectiveLevel, mayRead } from "../ai/aiGate";
import ScheduleUploadFlow from "../schedule/screens/ScheduleUploadFlow";
import GymUploadFlow from "../gym/UploadFlow";
import { useAI } from "../ai/useAI";
import { useAIContext, todayISO, gatherFiledMemory } from "../ai/useAIContext";
import { contextToText } from "../ai/context";
import { chatSystemPrompt, teamForModel } from "./chatPrompt";
import { chatFailure, teamCanFix } from "./failureWords";
import { HAND_OFF, canHandOff, handOff } from "../shared/handOff";
import { readProblem } from "./readProblem";
import type { RpcClient } from "../hub/hubClient";
import { canWords, carry, readTeam, saidWords, TEAM_WORDS, whoWords, type Ability } from "./team";
import { useTeam } from "./useTeam";
import { clock12 } from "../shared/clock";
import { supabase } from "../auth/supabaseClient";
import OptionsSheet from "../shared/OptionsSheet";
import ToolPanel from "./ToolPanel";
import { decisionWords, asksHandled, handled, inboxTitle } from "./handled";
import { chatToolPrompt } from "./tools/toolPrompt";
import { citedRefs } from "./tools/turn";
import { chatToolsOn, useChatTools } from "./tools/useChatTools";
import AskCard from "./AskCard";
import { clashWords, homeZone, repairFor, trueClashes } from "../schedule/reality";
import { classifyLine, plainWords } from "../paste/deterministic";
import type { HoldVerdict } from "../core/picks";
import { chipArea } from "../shared/CatChipLine";
import { LOOK_PROMPT } from "./lookPrompt";
import { takePasted } from "./pastedWords";
import ChatBox, { type ChatBoxHandle, type Sent } from "../box/ChatBox";
import { chatBegun, fileOf, dropFile, type BoxFile } from "../box/keep";
import { useCapturing } from "../box/capturing";
import { stepAgain } from "../ai/again";
import { bringOver, cameBack, hearSaying, saidIt, savedIt, saying, sayNext, setSaying, type Saying } from "../box/saying";
import { mark, modelTook } from "../box/trace";
import { fmtTime, nextOccurrence } from "../schedule/calendar";
import { CoreDoor } from "../core/CorePage";
import { lineMark } from "../shared/lineIcons";

// The one line before the first microphone prompt (M053), kept on this device.

/** What is said today in the main conversation, or everything in a separate chat. */
const shownOf = (msgs: ChatMessage[], today: boolean) => { if (!today) return msgs; const d = new Date(); d.setHours(0, 0, 0, 0); return msgs.filter((m) => Date.parse(m.data.ts) >= d.getTime()); };

const clockWords = (t: string) => { const { time, ap } = fmtTime(t); return time + " " + ap; };
import { asksForChange, looksLikeEdit, notDoneLine, screenClaims, tallyOf } from "./tools/turnWords";
import { WRITE_TOOL_NAMES, type WriteToolName } from "./tools/registry";
import { nowHHMM } from "../today/todayData";
import { answerQuestion, looksLikeQuestion, rewriteFollowUp, detectDecision, type AnswerSnapshot, type Prior } from "./answers";
// S6-Q42 (2026-09-05): the same needs-you snapshot the Email tab and Today
// already read -- a synchronous cache read, no network, no AI call.
import { loadMailSnapshot } from "../messages/home";
import { parseCommand, resolveTarget, type ChatCommand, type CommandTarget } from "./commands";
import { readCancelDay, readEventChange, readMoveAgain, landing, slotWords } from "./eventChange";
import { lineCase } from "../shared/casing";
import { smartPasteSave, type PlannedSave } from "../paste/smartPaste";
import { POWER_NEVER, usePower } from "./power";
import { attemptWrite, WRITE_FAILED_MESSAGE } from "../shared/guard";
import { showToast, takeLastUndo } from "../shared/toast";
import { holdOwed, owe, owes, payOwed, releaseOwed, settleOwed } from "../box/owed";
import { FIRST_WIN_ASK, FIRST_WIN_HINT, FIRST_WIN_HINT_SHORT, closeFirstWin, firstWinDone, firstWinLine } from "./firstWin";
import { heaviestWords, readSpokenSet, reportedLift, setWords, unlikelySet } from "../capture/spokenSet";
import { readSetCorrection } from "../capture/setCorrection";
import { forgetSet, recallSet, rememberSet } from "../capture/lastSet";
import { removeLogged, setScene } from "../capture/logSpokenSet";
import type { ChatMessage } from "./ChatService";
import { hashPayload } from "../substrate/canonical";
import type { Json } from "../substrate/contracts";
import type { ChatProvenance } from "./types";
import type { EventItem } from "../schedule/types";
import type { SheetCategory } from "../tasks/screens/TaskSheet";
import { emit } from "../events";
import { putComposeDraft } from "./composeDraft";
import { readPlan, tellWords, type PlanStep } from "./plan";
import { LATER_STILL, LATER_WORDS, laterLines, laterOpen, readLater } from "./later";
import { draftSystemPrompt } from "../people/messageDraft";
import { voiceToText } from "../ai/context";
import MessageDraftSheet from "../people/MessageDraftSheet";
import type { Person } from "../people/types";
import ChatMessageRow from "./ChatMessageRow";
import { haptics } from "../shared/haptics";
import { readChatter } from "./chatter";
import { correctionLead, resolveCorrection } from "../paste/correction";
import { titleCase } from "../paste/deterministic";
import FilingSheet from "../ai/FilingSheet";
import { chatFilingText } from "./filingText";
import { flagOn } from "../substrate/flags";
import { capturePeople } from "../paste/captureContext";

// Chat (addendum item 23): one box that ANSWERS (deterministic Q&A first,
// grounded AI second, honest refusal offline), ACTS (command parser under
// the Uncertainty Protocol: one match acts with receipt and undo, several
// matches render a bounded chooser whose tap is both answer and action,
// zero is a refusal that states nothing changed), and CAPTURES (everything
// else rides the Smart Paste pipeline: instant save, provenance, receipt).
// Drafting yes, sending never.
//
// UP-PLAT-08 (2026-09-06), A23: and it takes FILES. A photo of a receipt
// files to Money, a season schedule PDF goes through the schedule
// distillation, a whiteboard workout to the gym uploader, anything else to a
// new note. Deterministic first (files/route.ts), one vision call only when
// the file says nothing about itself and the master AI level allows it, and
// the receipt bubble names where it went with refile chips and an Undo, which
// is Smart Paste's anatomy applied to bytes.

// The paperclip. Same 24px stroke grammar as SEND below it.

// UP-MIND-04 (2026-09-05): the last six stored messages as alternating
// turns, ending with what was just typed. Trimmed from the FRONT, so the
// most recent turns are the ones that survive the cap, and forced to start
// on a user turn because a conversation that opens with an assistant reply
// is not one.
/** The longest a turn may wait on his records, and on the AI, before it says so. */
/** How long after a picture did not get to its line it is tried again. */
const OWED_AGAIN_MS = 15_000;
const TURN_MS = 15_000, ASK_MS = 60_000;
// A long answer comes in up to five parts, each its own request.
const ASK_TOOLS_MS = 150_000, HISTORY_TOOLS = 60_000;
/** "Undo that", in words, is about something just done. A change from this morning is undone on its own line, where it says what it is. */
const UNDO_WORDS_MS = 30 * 60_000;
const HISTORY_TURNS = 6;
const HISTORY_CHARS = 6000;
/** Marks an answer read from his training log, so it can be left out of what the model is sent while his Health area is private. */
const TRAINING = "training";

const tooLong = (e: unknown) => (isProviderError(e) && e.code === "AI_PROVIDER_TOO_LARGE") || /\(413\)/.test(e instanceof Error ? e.message : "");
const readCorrectionOrCommand = (text: string) => !!parseCommand(text) || !!readEventChange(text) || !!correctionLead(text) || inboxTitle(text) !== null || decisionWords(text) !== null;

export function recentTurns(
  stored: { data: { role: "user" | "jarvis"; text: string; provenance?: { kind: string; who?: string } } }[],
  latest: string,
  room = HISTORY_CHARS,
): { role: "user" | "assistant"; content: string }[] {
  // 2026-10-24: a turn that FAILED is on screen and in the store, but it is not something JARVIS said, so it never rides back to the
  // model as if it were (it would read its own "the AI is out of credit" as part of the conversation).
  const said = stored.filter((m) => m.data.provenance?.kind !== "error");
  // The message just stored is `latest`, added below. On a retry it is the one that failed, still the last thing the person said.
  const prior = (said[said.length - 1]?.data.role === "user" ? said.slice(0, -1) : said)
    .slice(-HISTORY_TURNS)
    .map((m) => ({ role: m.data.role === "user" ? "user" as const : "assistant" as const, content: m.data.provenance?.kind === "team" ? `[From ${m.data.provenance.who ?? "an agent"}] ${m.data.text}` : m.data.text }));
  // The newest turns first. One too long for what is left keeps its end, so "go on" after a long answer still has the answer behind it.
  const kept: typeof prior = [];
  let left = room;
  for (let i = prior.length - 1; i >= 0 && left > 0; i--) {
    const t = prior[i]!;
    if (t.content.length <= left) { kept.unshift(t); left -= t.content.length; continue; }
    if (left >= 400) kept.unshift({ ...t, content: "…" + t.content.slice(-left) });
    break;
  }
  while (kept.length && kept[0]!.role !== "user") kept.shift();
  return [...kept, { role: "user" as const, content: latest }];
}

export default function ChatFlow({ onOpen: goTo, onCompose, askPersonId, askNonce, onAskConsumed, askText, askTextNonce, onAskTextConsumed, thread, main = false, onDeleteThread }: {
  // UP-MIND-02 (2026-09-05): open the record an answer was built from.
  // Optional, and the chips only render when it is given: a chip that opens
  // nothing is a control that lies about being one.
  onOpen?: (kind: string, id: string) => void;
  // UP-MIND-22 (2026-09-05): open the email composer on the draft Chat just
  // wrote and stored. Absent means the email path is unavailable, and the
  // command says so rather than writing words that go nowhere.
  onCompose?: () => void;
  // UP-MIND-24 (2026-09-05): Today's meeting line asked "what did you say"
  // about this person. Chat is where that question already has an answer
  // (UP-MIND-21), so the tap lands here with the person filled in.
  askPersonId?: string;
  askNonce?: number;
  onAskConsumed?: () => void;
  // A QUESTION ASKED IN THE SPEECH BOX IS ANSWERED HERE (2026-10-31). "What is on my schedule tomorrow?" was saved as a Note; the
  // box hands it to Chat, which answers from the records. He already tapped Ask in the box, so it is asked, not left in the box.
  askText?: string;
  askTextNonce?: number;
  onAskTextConsumed?: () => void;
  // F6 (Dave, 2026-12-20): null is the main conversation, an id is one of his separate chats. Absent, every message there is.
  thread?: string | null;
  /** The main conversation, the screen the app opens on. Nothing is drawn above it (Dave, 23 December 2026, 12:41 AM). */
  main?: boolean;
  /** A separate chat's own words, and the way to delete it. */
  onDeleteThread?: () => void;
} = {}) {
  const allChat = useChat();
  const chat = useMemo(() => (thread === undefined ? allChat : allChat.in(thread)), [allChat, thread]);
  const owner = useUserId();
  // Each chat keeps its own unsent words.
  const parkKey = owner && thread ? owner + ":" + thread : owner;
  const boxKey = "chat:" + (parkKey ?? "local");
  useState(() => bringOver(parkKey, boxKey));
  const said_ = useSyncExternalStore(hearSaying, () => saying(boxKey));
  useEffect(() => { for (const x of said_) mark(x.id, "shown"); }, [said_]);
  // THE AI COACH CHAT (24 December 2026): the same conversation and the same box, kept in one chat of its own that reads his training log.
  const coach = thread === COACH_THREAD;
  const liveOwner = useRef(owner);
  liveOwner.current = owner;
  const tasksSvc = useTasks();
  const schedule = useSchedule();
  const notes = useNotes();
  const catsSvc = useCategories();
  const peopleSvc = usePeople();
  const brainMemory = useOptionalBrainMemory();
  const strands = useOptionalStrands();
  // Where a bill and a payment already made go. Without them "spent 42 on gas" was answered "Nothing to save in that" (23 December 2026).
  const ledger = useOptionalLedger(), tracker = useOptionalTracker();
  const money = { ...(ledger ? { ledger } : {}), ...(tracker ? { tracker } : {}) };
  const decisionsSvc = useOptionalDecisions();
  const everything = useEverything();
  const learnedList = useLearnedList();
  const goalsSvc = useOptionalGoals();
  // Waiting folds into the talk bar (remodel stage 3): the same store Today and Email read.
  const waitingStore = useStore();
  const waitingUid = owner;
  const projectsSvc = useOptionalProjects();
  // UP-MIND-03: "when did I last talk to Marco" reads the cached Gmail
  // lookup the person card already uses. Optional, because Chat has to
  // render with no Google provider above it, and the answer says so.
  const google = useOptionalGoogle();
  const ai = useAI();
  const gather = useAIContext();
  // 2026-10-24 (chat box order): the model's tools, behind chat_tools_v1. Off, nothing below changes.
  const tools = useChatTools(ai);
  // His tiers for what his own words do without a card (24 December 2026: power is the user's setting).
  const power = usePower();
  const [panel, setPanel] = useState<"tools" | "history" | null>(null);
  const toolsOn = chatToolsOn();

  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [past, setPast] = useState(false);
  const about = useAboutRecord(owner);
  // DETAIL B: a task, an event or a person named in the conversation opens in the one reading sheet, over it, and Close comes back to this line.
  const [record, setRecord] = useState<RecordRef | null>(null);
  const open = useCallback((kind: string, id: string) => {
    // A line he said earlier in this conversation is the conversation itself: it is brought into view where it stands.
    if (kind === "said") { document.querySelector(`[data-mid="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center" }); return; }
    if (kind === "task" || kind === "event" || kind === "person" || kind === "waiting" || kind === "job") setRecord({ kind, id }); else goTo?.(kind, id); }, [goTo]);
  // His assistants' jobs, for a commitment's sheet and for "who owes me": each with the newest proof on record. Null when out of reach.
  const readJobs = useCallback(async () => {
    if (!supabase) return null;
    const r = await continuityOverview(supabase as unknown as RpcClient);
    if (!r.ok) return null;
    const proof: Record<string, JobProof | null> = {};
    for (const [id, tracks] of Object.entries(r.value.stages ?? {})) {
      const failed = tracks.map((t) => t.failed).find((f) => f);
      const last = tracks.flatMap((t) => t.stages).filter((x) => x.outcome === "reached").sort((a, b) => b.at.localeCompare(a.at))[0];
      proof[id] = failed ? { stage: STAGE_WORDS[failed.stage], evidence: failed.evidence, by: failed.by, at: failed.at, failed: true }
        : last ? { stage: STAGE_WORDS[last.stage], evidence: last.evidence, by: last.by, at: last.at } : null;
    }
    return { jobs: r.value.items, proof };
  }, []);
  const onOpen = goTo ? open : undefined;
  const [reading, setReading] = useState(false);
  useEffect(() => () => stopSpeaking(), []);
  const [deleting, setDeleting] = useState(false);
  // THE BOX (box/ChatBox.tsx) holds his words; this screen hears of them when he sends. Unsent words are in it again when he comes back.
  const box = useRef<ChatBoxHandle>(null);
  // Something he picked for the box (an old message to change, a starter). Words already there are never lost to it.
  const putInBox = (text: string) => {
    const was = box.current?.draft();
    if (!box.current?.give({ text }, true)) return;
    box.current.focus();
    if (was && (was.text.trim() || was.files.length) && was.text !== text) showToast({ message: "Your Unsent Words Were Set Aside", actionLabel: "Undo", onAction: () => { box.current?.give(was, true); } });
  };
  // THE ASKS (26 December 2026). Everything here that needs him, or did, is one line of this conversation (ask.ts) and is done by one engine
  // (asks.ts): a card, a choice, a question, each job of a plan. Nothing waits on a promise in this screen, so nothing is lost when it closes.
  /** His line being answered. What it makes takes its ids from it (sameId.ts), so the same line answered twice makes nothing twice. */
  const lineNow = useRef({ id: crypto.randomUUID() as string, n: 0, text: "" });
  const seed = () => `${lineNow.current.id}:${lineNow.current.n++}`;
  /** The ask he is answering in his own words: the one box is his, with the question over it. `answers`: which line was said to which ask. */
  const [answering, setAnswering] = useState<{ id: string; title: string } | null>(null);
  const answers = useRef(new Map<string, string>());
  /** Of several his words fit, the one he picked: the same words are answered again, about that one. */
  const [picked, setPicked] = useState<{ words: string; key: string } | null>(null);
  /** The card that was open when he said the line being read. "Never mind" is about that one and no other. */
  const upThen = useRef<string | null>(null);
  /** A change is being made. That is not a hang, and not a moment for the app to load a new version of itself. */
  const making = useRef(0);
  // Did this turn put anything in front of him: words, or a card? A turn may never end in silence (Dave, 22 December 2026).
  const spoke = useRef(false);
  // The words last pasted into the box. A line that holds them is not taken as his own command to save or move.
  const pastedWords = useRef<string | null>(null);
  // Something he asked for that this app cannot do, waiting for the details it asked him for.
  const errand = useRef<{ task: string; at: number } | null>(null);
  /** Where a change stands once it is written: on the server and read back, on this phone only, or not shown by the read-back. */
  const proofOf = async (read: (() => Promise<unknown>)[]): Promise<ChatProvenance["proof"] | undefined> => {
    const sync = waitingStore?.syncState();
    if (sync && (!sync.online || sync.queued > 0)) return { state: "queued" };
    const back = await Promise.all(read.map((r) => r().catch(() => null)));
    if (back.some((b) => !b)) return { state: "uncertain" };
    return { state: "confirmed", version: await hashPayload(1, back as unknown as Json) };
  };
  const [busy, setBusy] = useState(false);
  // An update never lands on an answer that is on its way (shared/reloadWhenSafe.ts).
  const beingMade = msgs.some((m) => askOf(m)?.state === "running" && !wasCutOff(askOf(m), Date.now()));
  useEffect(() => { holdReload("chat", busy || beingMade); return () => holdReload("chat", false); }, [busy, beingMade]);
  // 2026-10-24: the words of a turn that failed in a way asking again can fix (the provider was busy, the connection dropped). Set only
  // then: a failure that retrying cannot fix (out of credit, AI turned off) leaves nothing to tap, because there is nothing to retry.
  const [retryText, setRetryText] = useState<string | null>(null);
  // The words of a failure only the team can mend (failureWords.teamCanFix). Gone with his next line, and once it is handed over.
  const [handText, setHandText] = useState<string | null>(null);
  // THE AI IS READING (22 December 2026): said at once, and he can stop it. Null while nothing is being asked.
  const [thinking, setThinking] = useState<AbortController | null>(null);
  const asking = useRef(false);
  // Still looking after a moment: the thread says so, so a slow answer never looks like a dead screen.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 500);
    return () => clearTimeout(t);
  }, [busy]);
  // UP-MIND-04 (2026-09-05): the last question this conversation actually
  // answered, and the records it cited. "And tomorrow?" resolves against
  // this instead of starting cold. In state, not in the store: it is about
  // THIS conversation on THIS screen, and a stale one from last week is
  // exactly the wrong thing to resolve a pronoun against.
  const [prior, setPrior] = useState<Prior | null>(null);
  // UP-MIND-22: the person whose text sheet is open, and what the message
  // needs to say. The sheet owns no services and sends nothing; the user
  // taps Open in Messages and sends it themselves.
  const [textTo, setTextTo] = useState<{ person: Person; about: string } | null>(null);
  // UP-MIND-01 class (2026-09-07): the sheet's OWN email path two lines
  // above this (medium === "email") already gathers voice before drafting;
  // the text path that opens MessageDraftSheet never did, so a text drafted
  // from Chat sounded like nobody while the email drafted from the same
  // command sounded like him.
  const [textVoice, setTextVoice] = useState("");
  useEffect(() => {
    if (!textTo) { setTextVoice(""); return; }
    let live = true;
    // Brain Manual v1: the text sheet is a draft surface, so voice samples
    // ride along (isDraft) and retrieval keys off what the message says.
    void gather({ personId: textTo.person.id, personName: textTo.person.data.name }, { message: textTo.about, isDraft: true })
      .then((c) => voiceToText(c, { styleRule: false, channel: "text" }))
      .catch(() => "")
      .then((v) => { if (live) setTextVoice(v); });
    return () => { live = false; };
     
  }, [textTo?.person.id]);
  // The email draft, shown in the bubble with an Open button. Never sent
  // from here, and never sent by anything this path touches.
  const [emailDraft, setEmailDraft] = useState<{ to: string; name: string; body: string } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  // BRAIN "LOG IT" (2026-09-29): the message being filed. The sheet is the
  // one FilingSheet the app has; the row menu that opens it lives in
  // ChatMessageRow and is only offered when the Brain service exists.
  const [filingTarget, setFilingTarget] = useState<ChatMessage | null>(null);
  const openMessageFiling = (m: ChatMessage) => setFilingTarget(m);

  const filesSvc = useOptionalFiles();
  const fileStore = useFileStore();
  const gymSvc = useOptionalGym();
  // NEW HERE (10/10 item 28): the account holds no task and nothing has been told on this phone. Worked out once, from the account's
  // own state; false until it is known, so nobody who has things ever sees the first-run line flash.
  const [newHere, setNewHere] = useState(false);
  useEffect(() => {
    if (!owner || firstWinDone(owner)) return;
    let live = true;
    void tasksSvc.listTasks().then((all) => { if (!live) return; if (all.length) closeFirstWin(owner); else setNewHere(true); }, () => {});
    return () => { live = false; };
  }, [owner, tasksSvc]);

  // UP-PLAT-08 (2026-09-06): the attached file, from the pick to the receipt.
  // `pending` is the distillation handoff: the two review flows (schedule,
  // gym) own the rest of the journey and the file never lands anywhere until
  // the person has looked at what was read.
  const [attaching, setAttaching] = useState(false);
  const [pending, setPending] = useState<{ to: "schedule" | "gym"; file: File } | null>(null);
  // Loaded only for the schedule distillation, which needs the areas to file
  // an event under and the day's events to spot a duplicate. Loaded when a
  // schedule file is actually handed over, so an ordinary chat turn pays
  // nothing for a feature it is not using.
  const [sheetCats, setSheetCats] = useState<SheetCategory[]>([]);
  const [allEvents, setAllEvents] = useState<EventItem[]>([]);
  useEffect(() => {
    if (pending?.to !== "schedule") return;
    let on = true;
    void (async () => {
      const [cats, evs] = await Promise.all([catsSvc.list().catch(() => []), schedule.listEvents().catch(() => [])]);
      if (!on) return;
      setSheetCats(cats.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color })));
      setAllEvents(evs);
    })();
    return () => { on = false; };
  }, [pending, catsSvc, schedule]);

  // Returns the list it just loaded (UP-MIND-04): `msgs` inside an async
  // handler is the value from the render that started it, so a handler that
  // needs the history INCLUDING the message it just stored has to be handed
  // it rather than reading the state it set two lines up.
  const reload = useCallback(async () => {
    const list = await chat.list();
    setMsgs(list);
    return list;
  }, [chat]);
  useEffect(() => { void reload(); }, [reload]);
  // A line that changed anywhere is drawn as it stands: a card answered in Needs You, an Undo on another page, his agents' answer.
  useEffect(() => chat.subscribe(() => void reload()), [chat, reload]);
  // Where he is on the page: at the foot, a little up, or far enough that the way back down is worth a button.
  const atFoot = useRef(true);
  const [away, setAway] = useState(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const page = endRef.current?.closest<HTMLElement>(".app-scroll");
    if (!page) return;
    let top = page.scrollTop;
    const look = () => {
      const left = page.scrollHeight - page.clientHeight - page.scrollTop;
      // Only his own scroll up leaves the foot. An answer that lands makes the page longer under him, and that is not him leaving.
      if (left < 80) atFoot.current = true; else if (page.scrollTop < top) atFoot.current = false;
      top = page.scrollTop;
      setAway(left > page.clientHeight);
      if (left < 80) setFresh(false);
    };
    page.addEventListener("scroll", look, { passive: true });
    // The keyboard, a card or a line above the box makes the page shorter: a thread at its foot stays there, its last line in sight.
    const room = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { if (atFoot.current) page.scrollTop = page.scrollHeight; });
    room?.observe(page);
    // And the thread grows under an answer (its links, its buttons) after it is drawn.
    if (endRef.current?.parentElement) room?.observe(endRef.current.parentElement);
    return () => { page.removeEventListener("scroll", look); room?.disconnect(); };
  }, []);
  // DRAWN THE MOMENT IT IS SAID (Dave's recording, 23 December 2026: his words sat in the box for half a second after Send). The line is on the page
  // before the save is asked for, under the id it is saved with, so nothing is drawn twice.
  const draw = (data: Omit<ChatMessage["data"], "ts">, id: string = crypto.randomUUID()): string => {
    setMsgs((list) => [...list, { id, data: { ...data, ts: new Date().toISOString() } }]);
    return id;
  };
  const say = async (role: "user" | "jarvis", text: string, provenance?: ChatProvenance) => {
    if (role === "user") atFoot.current = true;
    if (role === "jarvis") spoke.current = true;
    await chat.append({ role, text, ...(provenance ? { provenance } : {}) }, draw({ role, text, ...(provenance ? { provenance } : {}) }));
    await reload();
  };

  /** Reads a record back by what a receipt calls it: the proof on a receipt is that it is there. */
  const readRef = (r: { kind: string; id: string }) => async (): Promise<unknown> => {
    switch (r.kind) {
      case "task": return tasksSvc.task(r.id);
      case "event": return schedule.event(r.id);
      case "note": return notes.note(r.id);
      case "person": return peopleSvc.get(r.id);
      case "waiting": return waitingStore && waitingUid ? new WaitingService(waitingStore, waitingUid).get(r.id) : null;
      case "decision": return decisionsSvc ? (await decisionsSvc.listAll()).find((d) => d.id === r.id) ?? null : null;
      // Money's own records and what the Brain holds are read where they are kept.
      default: return true;
    }
  };
  const chatKey = `chat:${thread ?? "main"}`;
  /** What follows from a change once it is made. The line itself, with its receipt and its Undo, is written by then. */
  const afterDone = async (c: ProposalContent, ran: Extract<Executed, { ok: true }>, id: string): Promise<void> => {
    logAnswered(c.kind === "save" ? "capture" : "action");
    // A message nobody has sent is no success to feel.
    if (c.kind === "draft_message") { setEmailDraft({ to: c.email, name: c.name, body: c.body }); return; }
    haptics.confirm();
    // The set "Actually six" would be about, for the few minutes that can be said (capture/lastSet.ts).
    if (c.kind === "log_set" || c.kind === "amend_set") {
      const step = ran.kept?.kind === "steps" ? ran.kept.steps.find((x) => x.act === "set") : undefined;
      if (step?.act === "set") rememberSet({ text: lineNow.current.text, set: c.kind === "log_set" ? c.set : c.to, logged: { where: step.where, name: step.name, at: step.at, undo: async () => {} }, at: Date.now(), where: chatKey });
    }
    // THE FIRST THING A NEW PERSON SAVES is answered once with where it is, how to change it and the words that find it (10/10 item 28).
    if (newHere && main && owner && (c.kind === "save" || c.kind === "create_task")) {
      setNewHere(false);
      closeFirstWin(owner);
      const ref = ran.refs[0], p = c.kind === "save" ? c.plan[0] : null, r = p?.result;
      const due = ref?.kind === "task" ? (await tasksSvc.task(ref.id).catch(() => null))?.due ?? null : null;
      const words = ref && (!p || (c.kind === "save" && c.plan.length === 1)) ? firstWinLine({ kind: ref.kind === "expense" ? "bill" : ref.kind, title: ref.label, due, ...(r?.date ? { date: r.date } : {}), ...(r?.start ? { start: r.start } : {}) }, todayISO()) : null;
      if (words) await say("jarvis", words, { kind: "records" });
    }
    // ONE REPAIR, WITH WHAT IT COSTS (10/10 item 20). A card, so nothing more moves without his tap; no room that day, no offer.
    if (c.kind === "move_event" && !c.scope && !c.instead) {
      const all = await schedule.listEvents().catch(() => []), after = await schedule.event(c.id).catch(() => null), home = homeZone();
      const hits = after ? trueClashes(all, after, c.to, home, c.id) : [], fix = after && hits.length ? repairFor(all, after, c.to, home, c.id) : null;
      if (after && fix) await asks.place({ kind: "move_event", id: c.id, was: eventFacts(after), to: fix.slot, instead: { clash: clashWords(hits[0]!) + (hits.length > 1 ? ` · ${hits.length - 1} More` : ""), costs: fix.costs } }, { own: false, seed: `${id}:repair` });
    }
  };
  const afterUndone = async (c: ProposalContent, a: Ask, id: string): Promise<void> => {
    if (c.kind === "log_set") forgetSet();
    if (c.kind === "amend_set") { const l = recallSet(Date.now(), chatKey); if (l) rememberSet({ ...l, set: c.from, at: Date.now() }); }
    // A MESSAGE ALREADY WRITTEN ABOUT IT GETS A CORRECTION, NOT SILENCE (10/10 item 10). The app cannot know whether he sent the first one, so
    // the correction is offered as a draft, never sent.
    if ((c.kind !== "move_event" && c.kind !== "cancel_events") || !a.plan) return;
    const told = jobsOf(await chat.list(), a.plan.id).map((j) => ({ state: j.ask.state, c: actOf(j.ask.act) })).find((j) => j.state === "done" && j.c?.kind === "draft_message")?.c;
    if (told?.kind !== "draft_message") return;
    const was = c.kind === "move_event" ? c.was : c.events[0]!.was, first = told.name.split(/\s+/)[0]!;
    await asks.place({ kind: "draft_message", personId: told.personId, name: told.name, email: told.email, subject: `${was.title}, no change after all`,
      body: `Hi ${first},\n\nPlease ignore my last message, ${was.title} is staying at ${slotWords(was)}.`, note: `If you sent ${first} the first message, a correction is ready · You send it` }, { own: true, seed: `${id}:correction` });
  };
  const capturing = useCapturing(boxKey);
  const { asks, openId, held, on, now: at, said: heSpoke, up } = useAsks({
    now: () => Date.now(), power: () => power.now(), list: () => chat.list(),
    append: async (text, provenance, id) => {
      spoke.current = true;
      // The same line answered again keeps the line it had.
      if (id && (await chat.list()).some((m) => m.id === id)) { await chat.revise(id, text, provenance); return; }
      await chat.append({ role: "jarvis", text, provenance }, draw({ role: "jarvis", text, provenance }, id));
      await reload();
    },
    revise: (id, text, provenance) => { spoke.current = true; return chat.revise(id, text, provenance); },
    fresh: (id) => chat.fresh(id),
    approve: tools.answer, own: tools.ownWords, grant: tools.granted, undo: tools.playBack, again: tools.again,
    events: () => schedule.listEvents().catch(() => []), home: homeZone,
    // What it made is there, and what it took away is not.
    proof: (ran) => {
      const gone = ran.kept?.kind === "steps" ? ran.kept.steps.flatMap((x) => (x.act === "put" ? [async () => !(await readRef({ kind: x.of, id: x.id })())] : [])) : [];
      const reads = [...ran.refs.map(readRef), ...gone];
      return reads.length ? proofOf(reads) : Promise.resolve(undefined);
    },
    done: afterDone, undone: afterUndone,
    // The conversation cannot hold what happened to its own receipt, so the screen says it, and it stays until he closes it.
    unsaid: (back) => showToast({ error: true, message: back ? "Receipt failed · Change reversed" : "Receipt failed · Check it before you try again" }),
  }, msgs, {
    turn: (words, key) => setPicked({ words, key }),
    answerIn: (m, a) => { setAnswering({ id: m.id, title: a.title }); box.current?.focus(); },
    busy: capturing,
  });
  // The ask he was answering has been settled, here or on his other device: the box is only the box again.
  useEffect(() => { if (answering && !isOpen(askOf(msgs.find((m) => m.id === answering.id)))) setAnswering(null); }, [msgs, answering]);
  // What was being done when the app went away goes on from where its record stands (asks.ts, resume). Once for each conversation opened.
  // A tool he turns off takes its waiting card with it.
  useEffect(() => tools.store.subscribe(() => { const l = tools.store.limits; void asks.turnedOff((t) => t === "own" || l.allows(t, l.version)).catch(() => {}); }), [tools.store, asks]);
  const resumed = useRef<unknown>(null);
  useEffect(() => { if (!msgs.length || resumed.current === chat) return; resumed.current = chat; void asks.resume(msgs).catch(() => {}); }, [msgs, chat, asks]);
  const toFoot = () => { setFresh(false); endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); };
  useEffect(() => {
    // HE IS READING (22 December 2026): an answer that lands while he is up the page never pulls him down; the way down says it is there.
    const last = msgs.at(-1);
    if (last && last.data.role === "jarvis" && !atFoot.current) { setFresh(true); return; }
    const page = endRef.current?.closest<HTMLElement>(".app-scroll");
    const answer = page && last?.data.role === "jarvis" ? page.querySelector<HTMLElement>(`[data-mid="${last.id}"]`) : null;
    // An answer longer than the page starts at its first line, not its last.
    if (page && answer && answer.offsetHeight > page.clientHeight * 0.7) { atFoot.current = false; answer.scrollIntoView({ block: "start" }); return; }
    endRef.current?.scrollIntoView({ block: "end" });
    // The chips under an answer (Try Again, Save as Task) are drawn once the turn is over, so the foot is brought up for them too.
  }, [msgs.length, openId, !!thinking, tools.working, !busy && !!(retryText || handText)]);

  /** A change from his line: done at once or put up as a card, by his own settings (ownRule.ts). Pasted words are never his own. */
  const put = async (c: ProposalContent, o: { own: boolean; tool?: ProposalTool; why?: string }): Promise<Placed> => {
    making.current++;
    try {
      const p = await asks.place(c, { ...o, own: o.own && !pastedWords.current, seed: seed() });
      spoke.current = true;
      if (p.state === "never") await say("jarvis", p.text, { kind: "records" });
      return p;
    } finally { making.current--; }
  };
  const askWhich = (title: string, options: AskOption[], lines?: string[], clash?: string[]) => asks.choose(title, options, { seed: seed(), ...(lines ? { lines } : {}), ...(clash?.length ? { clash } : {}) });
  /** Several jobs from one line of his: the outcome in his words, and a line of its own for each job (asks.ts, plan). */
  const planOf = async (text: string, jobs: PlanJob[], refs?: { kind: string; id: string; label: string }[]): Promise<void> => {
    making.current++;
    try { spoke.current = true; await asks.plan({ title: outcomeOf(text), n: jobs.length }, outcomeOf(text), jobs, lineNow.current.id, refs); } finally { making.current--; }
  };
  /** Is this tool on? He can turn any of them off (Chat Tools). */
  const mayUse = (name: WriteToolName) => tools.store.limits.allows(name, tools.store.limits.version);
  /** A line it could not place: he says what it is, or says it another way. Nothing is saved until he does. */
  const askMeaning = (text: string, lines: string[]) => asks.choose("What Did You Mean?", keepAs(text), { seed: seed(), lines, quiet: true });
  const areaName = async (id: string | undefined) => (id ? (await catsSvc.list().catch(() => [])).find((c) => c.id === id)?.data.name : undefined);

  // SAVED FOR LATER (10/10 item 11; chat/later.ts). The line is written into his conversation first, with when he said it, and the
  // words "Saved for later" are shown only once that write has landed. One that cannot be written says so and gives him his words back.
  const hhmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  /** A line kept for later, filed by his own hand: exactly as he said it, as the one thing he says it is. */
  const fileByHand = async (m: ChatMessage, kind: "task" | "note"): Promise<void> => {
    const l = m.data.provenance?.later;
    if (!l || laterDoing.current.has(m.id) || busy) return;
    laterDoing.current.add(m.id);
    try {
      const p = await asks.place(filedAs(kind, l.text), { own: true, seed: `${m.id}:${kind}` });
      if (p.state === "never") { await say("jarvis", p.text, { kind: "records" }); return; }
      // Filed, so it is not brought back: the line that kept it says so, on every device.
      if (p.state !== "failed") await chat.revise(m.id, "Filed by Hand", { kind: "records" });
    } catch { showToast({ error: true, message: WRITE_FAILED_MESSAGE }); } finally { laterDoing.current.delete(m.id); }
  };
  const saveLater = async (text: string, aboutIt?: { kind: string; id: string; label: string } | null) => {
    spoke.current = true;
    if (laterOpen(await chat.list().catch(() => [])).some((l) => l.later.text === text)) { await say("jarvis", LATER_STILL, { kind: "records" }); return true; }
    try {
      await chat.appendSaved({ role: "jarvis", text: LATER_WORDS, provenance: { kind: "records",
        later: { text, saidAt: new Date().toISOString(), day: todayISO(), clock: hhmm(), ...(aboutIt ? { about: { kind: aboutIt.kind, id: aboutIt.id, label: aboutIt.label } } : {}) } } });
      await reload();
      return true;
    } catch {
      putInBox(text);
      await say("jarvis", "Couldn’t save that for later · Your words are back in the box", { kind: "error" });
      return false;
    }
  };
  // The oldest line still waiting, once the AI can be asked again. One at a time, and never while something else is up.
  const laterDoing = useRef(new Set<string>());
  const answerLater = async (id: string, text: string, run: string | null, how: "do" | "box" | "drop", aside = false) => {
    if (laterDoing.current.has(id) || busy) return;
    laterDoing.current.add(id);
    // Written down BEFORE anything is done with it: it cannot be offered, or done, a second time.
    try { await chat.appendSaved({ role: "jarvis", text: how === "drop" ? "Dropped · Nothing was saved" : how === "box" ? "Back in the box · Say it again with the new day" : "Picked back up", provenance: { kind: "records", laterDone: id } }); }
    catch { laterDoing.current.delete(id); showToast({ error: true, message: WRITE_FAILED_MESSAGE }); return; }
    await reload();
    if (how === "box") putInBox(text);
    if (how === "do" && run) {
      // A line that was set aside from a card asks again before it saves: whether its words were pasted is no longer known.
      if (aside) pastedWords.current = run;
      await sendRef.current(run);
    }
  };
  // UP-MIND-05 (2026-09-05): Chat emitted nothing at all, so the box that
  // answers, acts and captures taught the Brain nothing about any of it.
  // WHICH LANE answered is the whole payload: no question, no answer, no
  // subject. rowFrom drops every prop but this one, so nothing typed into
  // Chat can leave the device through the log.
  const logAnswered = (kind: "records" | "ai" | "action" | "capture") => {
    emit({ type: "chat.answered", props: { kind } });
  };

  const snapshot = async (): Promise<AnswerSnapshot> => {
    const today = todayISO();
    const [evs, tks] = await Promise.all([schedule.listEvents(), tasksSvc.listTasks()]);
    // Money answers ride the AI path for now; the money layer's derived line
    // gets wired here in the files-and-money chat pass.
    const left: string | null = null;
    // ts stays 0 on the placeholder EMPTY snapshot (no Gmail connection, or
    // nothing recent enough to trust) -- the one signal that distinguishes
    // "never checked" from "checked, genuinely caught up" (needsYou: 0 either
    // way), so a missing connection reads as unknown, never as a false all-clear.
    const mail = loadMailSnapshot();
    const people = await peopleSvc.list().catch(() => []);
    // UP-MIND-03: the mail account that can answer "when did we last talk".
    // Null with no session, which the answer distinguishes from "never".
    const mailApis = (google?.apis("mail") ?? []).map((a) => a.api);
    const mailApi = mailApis[0] ?? null;
    return {
      today,
      nowHHMM: nowHHMM(new Date()),
      events: evs.map((e) => ({ id: e.id, title: e.data.title, date: e.data.date, start: e.data.start, location: e.data.location })),
      tasks: tks.map((t) => ({ id: t.id, text: t.data.text, due: t.data.due, done: t.data.done, ...(t.data.personId ? { personId: t.data.personId } : {}) })),
      leftToSpend: left,
      // SHELL-F-08 (2026-09-05): the true total AND the preview. mail.threads
      // is capped at 6 by the snapshot; mail.needsYou is what actually needs
      // him, which is the number Today and the Email tab both show.
      mailNeedsYou: mail.ts > 0 ? { total: mail.needsYou, threads: mail.threads.map((t) => ({ id: t.id, subject: t.subject })) } : null,
      people: people.map((p) => ({
        id: p.id,
        name: p.data.name,
        ...(p.data.email ? { email: p.data.email } : {}),
        ...(p.data.birthday ? { birthday: p.data.birthday } : {}),
        ...(p.data.relationship ? { relationship: p.data.relationship } : {}),
      })),
      waiting: mail.waiting,
      ...(mailApi ? { lastContact: (email: string) => lastContactFor(mailApi, email, Date.now()) } : {}),
      // UP-MIND-21 (2026-09-05): the same pass the Email tab runs, over every
      // connected account, reachable from the box people already ask in.
      ...(mailApis.length && ai.available ? {
        said: (person: string, about: string) => askSaid(person, about, {
          search: async (query, cap) => {
            const per = await Promise.all(mailApis.map(async (api) => {
              const metas = await api.searchThreads(query, cap).catch(() => []);
              return fullThreadsFor(api, metas, cap);
            }));
            return per.flat();
          },
          complete: (messages, system) => ai.complete(messages as { role: "user" | "assistant"; content: string }[], system, { reads: ["email"] }),
          localDay: (d) => todayISO(d),
          clean: cleanBody,
          cap: Math.max(1, Math.ceil(SENT_BODY_CAP / mailApis.length)),
        }),
      } : {}),
      now: Date.now(),
    };
  };

  // UP-MIND-22 (2026-09-05): "draft a note to Sarah saying I'll send the
  // roster Friday". Writes the words in the user's voice, in the recipient's
  // register, and hands them over. NOTHING here sends: the email path opens
  // the composer and the text path opens the system message sheet, and both
  // end in a tap the user makes.
  const runDraft = async (cmd: Extract<ChatCommand, { kind: "draft" }>, person: Person, retryWith?: string) => {
    if (!ai.available) {
      await say("jarvis", navigator.onLine ? "A draft needs AI, and AI isn't on right now" : "I can draft that when you're back online", { kind: "records" });
      return;
    }
    if (cmd.medium === "email" && !person.data.email) {
      await say("jarvis", `${person.data.name} has no email on file`, { kind: "records", refs: [{ kind: "person", id: person.id, label: person.data.name }] });
      return;
    }
    if (cmd.medium === "email" && !onCompose) {
      await say("jarvis", "Email isn't available from here", { kind: "records" });
      return;
    }
    // A text goes to the sheet that already exists for exactly this, with
    // the topic passed in: the sheet drafts, shows the words, and hands them
    // to the system composer.
    if (cmd.medium === "text") {
      setTextTo({ person, about: cmd.about });
      await say("jarvis", `Drafting a text to ${person.data.name}`, { kind: "action", refs: [{ kind: "person", id: person.id, label: person.data.name }] });
      logAnswered("action");
      return;
    }
    // UP-MIND-23 (2026-09-05): scoped to the person being written to, so
    // the draft knows what is already decided with them and does not
    // re-open it. Brain Manual v1: this drafts an email, so voice samples
    // ride along (isDraft).
    const voice = await gather({ personId: person.id, personName: person.data.name }, { message: cmd.about || "", isDraft: true })
      .then((c) => voiceToText(c, { styleRule: false, channel: "text" }))
      .catch(() => "");
    let body = "";
    const stop = new AbortController(), limit = setTimeout(() => stop.abort(), ASK_MS);
    asking.current = true;
    try {
      body = (await ai.complete(
        [{ role: "user", content: cmd.about || `Draft an email to ${person.data.name}.` }],
        draftSystemPrompt(person.data, "direct", cmd.about || undefined, { medium: "email", voice }),
        { kind: "message", pin: "messageDrafts", tier: "write", reads: [], signal: stop.signal },
      )).trim();
    } catch (e) {
      // Say what actually failed (credit, AI off, a dropped connection); only a failure a second try can fix offers Try Again.
      const f = chatFailure(e);
      if (f.retryable && retryWith) setRetryText(retryWith);
      if (teamCanFix(e)) setHandText(f.text);
      await say("jarvis", `${f.text} · Nothing was written`, { kind: "error" });
      return;
    } finally { clearTimeout(limit); }
    if (!body) {
      await say("jarvis", "Couldn't draft that one · Nothing was written", { kind: "records" });
      return;
    }
    putComposeDraft({ to: person.data.email!, subject: cmd.about ? cmd.about.slice(0, 80) : "", body });
    setEmailDraft({ to: person.data.email!, name: person.data.name, body });
    await say("jarvis", body, { kind: "action", refs: [{ kind: "person", id: person.id, label: person.data.name }] });
    logAnswered("action");
  };

  const reverseReceipt = (m: ChatMessage) => {
    setPanel(null);
    return undoRecord(m, chat, tasksSvc, () => owner === liveOwner.current, reload);
  };

  /** A command about one of his tasks. `sure`: his words name it exactly, or he picked it. A guess at which one is always a card. */
  const runCommand = async (cmd: Exclude<ChatCommand, { kind: "draft" }>, target: CommandTarget, sure: boolean): Promise<void> => {
    const limits = tools.store.limits, ref = [{ kind: "task", id: target.id, label: target.text }];
    if (cmd.kind !== "deleteTask" && !limits.allows("update_task", limits.version)) { await say("jarvis", "Task changes are off · Nothing changed", { kind: "records" }); return; }
    const before = await tasksSvc.task(target.id);
    if (!before) { await say("jarvis", "That task is gone · Nothing was changed", { kind: "records" }); return; }
    const c = taskChange(cmd, target.id, before, todayISO(), await areaName(before.category));
    if (!c) { await say("jarvis", lineCase(`${before.text} Is ${before.recurrence ? "Ticked Off for Today" : "Done"} Already`), { kind: "records", refs: ref }); return; }
    await put(c, { own: sure });
  };
  /** More than one task fits what he said: each is an option that says what it is, and his tap is the answer. */
  const pickTask = async (cmd: Exclude<ChatCommand, { kind: "draft" }>, options: CommandTarget[]): Promise<void> => {
    const rows = await Promise.all(options.map(async (o): Promise<AskOption | null> => {
      const t = await tasksSvc.task(o.id).catch(() => null), area = t ? await areaName(t.category) : undefined, c = t && taskChange(cmd, o.id, t, todayISO(), area);
      return c ? { key: o.id, label: o.text, sub: `${area ?? "My Inbox"} · ${t.due ? weekdayShortDate(t.due) : "No Date"}`, act: keepAct(c) } : null;
    }));
    await askWhich("Which One?", rows.filter((r): r is AskOption => !!r));
  };

  // UP-MIND-24: one-shot, same shape as every intent the shell owns: act on
  // the value and the nonce together, then say it was consumed.
  const askedFor = useRef<string>("");
  useEffect(() => {
    if (!askPersonId) return;
    const key = askPersonId + "|" + (askNonce ?? 0);
    if (askedFor.current === key) return;
    askedFor.current = key;
    onAskConsumed?.();
    void (async () => {
      const p = (await peopleSvc.list().catch(() => [])).find((x) => x.id === askPersonId);
      if (!p) return;
      // The box is FILLED, not fired: the user still taps Send, which is the
      // same rule the starter chips follow.
      putInBox(`What did I tell ${p.data.name} about `);
    })();
     
  }, [askPersonId, askNonce]);

  // Asked from somewhere else (Quick Capture, a door): said here in his name, and whatever he has in the box stays in it.
  const askedText = useRef<string>("");
  useEffect(() => {
    if (!askText) return;
    const key = askText + "|" + (askTextNonce ?? 0);
    if (askedText.current === key) return;
    askedText.current = key;
    onAskTextConsumed?.();
    sayNext(boxKey, { text: askText.trim(), pasted: takePasted() });
  }, [askText, askTextNonce]);

  // THE LINES THAT MUST NEVER BECOME A RECORD (chat/readLine.ts; Dave, 22 December 2026). Read first, on every road: tools on or off, the AI
  // there or not. Each one ends in words or a card. True means the line is dealt with.
  // conflict B: two of his decisions are put side by side when both are about what he just said, two of its words at least. Read once, from what he
  // sent, and drawn in the thread under it.
  const [clash, setClash] = useState<{ id: string; label: string }[]>([]);
  const sideBySide = async (text: string) => {
    setClash([]);
    const words = [...new Set(text.toLowerCase().split(/\W+/).filter((w) => w.length > 3))];
    if (words.length < 2 || !decisionsSvc) return;
    const all = await decisionsSvc.list().catch(() => []);
    const both = all.filter((d) => words.filter((w) => d.data.decision.toLowerCase().includes(w)).length >= 2);
    setClash(both.length >= 2 ? both.slice(0, 2).map((d) => ({ id: d.id, label: d.data.decision })) : []);
  };

  // HIS AGENTS (chat/team.ts), and A PROBLEM HE REPORTS IS THEIRS (chat/readProblem.ts). His words go to the Room as he said them, to the one he named or to all
  // of them; he is told where they went and what came of it, and the answer is brought back here. Never a records search, a shrug or a task card.
  const team = useTeam(supabase as unknown as RpcClient | null, chat, reload, owner);
  const toTheTeam = async (text: string, history: ChatMessage[], about?: { kind: string } | null): Promise<boolean> => {
    const now = await team.known();
    // An account with no sign-in has no register to ask: nothing here is for agents. One whose register answered with nobody, or did
    // not answer, still has its lines about "my agents" read, so the answer is an honest none or an honest unknown and never a guess.
    if (!supabase) return false;
    const line = readTeam(text, now.members) ?? (now.members.length && readProblem(text) ? { kind: "all" as const } : null);
    if (!line) return false;
    const room = [{ kind: "room", id: "room", label: "Open The Room" }];
    if (line.kind === "can") {
      // WHO CAN DO THIS (10/10 item 06): answered from his tiers as the server holds them now, read fresh, never from an earlier read.
      const fresh = await team.read();
      // "This" is the record he named above the box: a task is a change an assistant may ask for; a calendar event is never theirs.
      const what: Ability | null = line.what === "this" ? (about?.kind === "event" ? "calendar" : "request") : line.what;
      const member = line.member ? fresh.members.find((m) => m.name === line.member!.name) : undefined;
      logAnswered("records");
      await say("jarvis", line.member && fresh.reached && !member ? `${line.member.name} is not one of your agents now` : canWords(fresh.members, what, fresh.reached, member), { kind: "records", refs: room });
      return true;
    }
    if (!now.members.length && (line.kind === "who" || line.kind === "all")) {
      const fresh = await team.read();
      if (!fresh.members.length) {
        logAnswered("records");
        await say("jarvis", fresh.reached ? TEAM_WORDS.none : TEAM_WORDS.unknown, { kind: "records", refs: room });
        return true;
      }
    }
    if (line.kind === "who" || line.kind === "said") {
      const fresh = await team.read();
      const at = (iso: string) => (new Date(iso).toDateString() === new Date().toDateString() ? "at " + clock12(iso) : weekdayLongDate(iso.slice(0, 10)));
      const member = fresh.members.find((m) => m.name === line.member?.name) ?? line.member;
      logAnswered("records");
      await say("jarvis", (line.kind === "said" ? saidWords(line.member, fresh.room, fresh.members, at) : whoWords(fresh.members, fresh.room, at, member)) + (fresh.reached ? "" : "\nI can’t reach the Room right now · This may be out of date"), { kind: "records", refs: room });
      return true;
    }
    const to = line.kind === "one" ? line.member : null;
    // One he has not revoked whose connection is down: said, and his words stay in the box, rather than posted where nobody reads.
    if (to && to.standing === "unreachable" && to.words === "Not Connected") { setRetryText(text); await say("jarvis", TEAM_WORDS.off(to.name), { kind: "error", refs: room }); return true; }
    const last = [...history].reverse().find((m) => m.data.role === "jarvis" && m.data.provenance?.kind !== "error");
    const before = last?.data.provenance?.kind === "ai" && Date.now() - Date.parse(last.data.ts) < 6 * 3600_000 ? last.data.text : null;
    // Two of them can share a connection, so the one he named is named in the words too.
    const asked = await team.post((to?.seat && !new RegExp("\\b" + to.name + "\\b", "i").test(text) ? to.name + ": " : "") + carry(text, before), to, [...history].reverse().find((m) => m.data.role === "user" && m.data.text === text)?.id);
    if (!asked) { setRetryText(text); await say("jarvis", TEAM_WORDS.unreached, { kind: "error" }); return true; }
    logAnswered("action");
    const words = TEAM_WORDS.sent(asked.name);
    await say("jarvis", words, { kind: "records", refs: room, asked });
    void team.watch(words, asked);
    return true;
  };

  // A SET HE SAYS IS LOGGED, IN THE CONVERSATION (10/10 item 23; found by typing Astra's sentence into the real app, which answered
  // "Saved for later"). The same engine as the capture box (capture/spokenSet, setCorrection, logSpokenSet): a lift he names with its
  // numbers is a line the app is sure of, so it never goes to the model. Right after one, "Actually six" changes that set where it
  // sits and "Scratch that" takes it back. An unlikely number asks first. Any other line he sends ends the correction window, so
  // "undo" two messages later is never about the set.
  const sayASet = async (text: string): Promise<boolean> => {
    if (!gymSvc) return false;
    // This conversation's own last set only: a set logged in another chat or in the capture box is not what "Actually six" means here.
    const last = recallSet(Date.now(), chatKey);
    const fix = last ? readSetCorrection(text, last.set) : null;
    if (last && fix) {
      const name = last.logged.name, set = last.set;
      const amend = (patch: { w?: number; r?: number }, why = ""): ProposalContent => ({ kind: "amend_set", from: set, to: { ...set, ...patch }, name, where: last.logged.where, at: last.logged.at, why });
      if (fix.kind === "undo") {
        forgetSet();
        // The receipt it was logged with is the one that is taken back.
        const line = (await chat.list()).reverse().find((m) => { const a = askOf(m); return a?.state === "done" && actOf(a.act)?.kind === "log_set" && !!a.undo && last.logged.at.ids.every((x) => a.undo!.includes(x)); });
        if (line) { spoke.current = true; await asks.undo(line.id); return true; }
        const gone = await removeLogged(last.logged, gymSvc).catch(() => false);
        await say("jarvis", gone ? `Took Back ${setWords(set, name)}` : "That Set Is Gone · Nothing Changed", { kind: "action" });
        return true;
      }
      if (fix.kind === "ask") {
        // Which number he means is not in his words, so both are shown and his tap says which.
        await askWhich(`${fix.n} Reps or ${fix.n} ${set.unit}?`, [{ key: "r", label: `${fix.n} Reps`, act: keepAct(amend({ r: fix.n })) }, { key: "w", label: `${fix.n} ${set.unit}`, act: keepAct(amend({ w: fix.n })) }], [setWords(set, name)]);
        return true;
      }
      const patch = { ...(fix.w !== undefined ? { w: fix.w } : {}), ...(fix.r !== undefined ? { r: fix.r } : {}) }, odd = unlikelySet({ ...set, ...patch });
      await put(amend(patch, odd ? "That Is an Unusual Number" : ""), { own: !odd });
      return true;
    }
    forgetSet();
    if (!/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b/i.test(text)) return false;
    // The conversation holds no workout: names and one number come from the set engine (laws/workoutNotes, capture/logSpokenSet.setScene).
    const scene = await setScene(gymSvc);
    const set = readSpokenSet(text, scene.names);
    if (!set || !(reportedLift(text, set) || /^log (?:a |one )?set[.,: ]/i.test(text))) return false;
    const heaviest = scene.heaviest(set.name), odd = unlikelySet(set, heaviest ? { w: heaviest } : null);
    await put({ kind: "log_set", set, why: odd ? (heaviest ? heaviestWords(heaviest) : "That Is an Unusual Number") : "" }, { own: !odd });
    return true;
  };

  // HIS TRAINING, ANSWERED FROM HIS LOG, with the AI on or off (gym/coach.ts). In the coach chat a short "What's next?" means training; anywhere
  // else only a question about his own lifting is read here. The scene hands back words, never a workout, so no note of his is in reach.
  const coachSays = async (text: string, aboutId?: string | null): Promise<boolean> => {
    if (!gymSvc || (!coach && !/\?|^(?:how|what|when|show|recap|sum)/i.test(text.trim()))) return false;
    const a = await coachScene(gymSvc, todayISO()).then((s) => s.answer(text, { here: coach, about: aboutId ?? null }), () => null);
    if (!a) return false;
    setPrior({ question: text, refs: a.refs });
    logAnswered("records");
    await say("jarvis", a.text, { kind: "records", who: TRAINING, ...(a.refs.length ? { refs: a.refs } : {}) });
    return true;
  };
  /** What the model is told in the coach chat: how to speak, and the log as data. A private Health area gives it none of the log. */
  const trainingHidden = async () => !mayRead(getAIReads(), "health") || healthIsPrivate(await catsSvc.list());
  const toSend = async (said: ChatMessage[]) => { const list = saidForAI(said); return list.some((m) => m.data.provenance?.who === TRAINING) && await trainingHidden().catch(() => true) ? list.filter((m) => m.data.provenance?.who !== TRAINING) : list; };
  const coachWords = async (aboutId?: string | null): Promise<string> => {
    if (!gymSvc) return coachInstructions("");
    return await trainingHidden() ? COACH_PRIVATE : coachInstructions((await coachScene(gymSvc, todayISO())).pack(aboutId));
  };
  const readFirst = async (text: string): Promise<boolean> => {
    const thread = await chat.list().catch(() => [] as ChatMessage[]);
    // "Never mind" is about the card that was open when he said it. The ones folded under it are left where they are.
    const open = upThen.current ? thread.find((m) => m.id === upThen.current) : undefined, asked = askOf(open);
    if (open && isOpen(asked) && readNeverMind(text)) { await asks.no(open.id, asked); spoke.current = true; return true; }
    const waiting = errand.current && Date.now() - errand.current.at < 10 * 60_000 ? errand.current : null;
    errand.current = null;
    const records = (words: string, refs?: { kind: string; id: string; label: string }[]) => say("jarvis", words, { kind: "records", ...(refs?.length ? { refs } : {}) });
    const del = readDelete(text);
    if (del) return deleteAsked(del, text);
    const now = readClock(text);
    if (now) { logAnswered("records"); await records(now); return true; }
    const day = readDayAsk(rewriteFollowUp(text, prior) ?? text) ?? readDueAsk(text);
    if (day) {
      const a = await dayAskAnswer(day, (d) => schedule.eventsOn(d), await tasksSvc.listTasks());
      setPrior({ question: text, refs: a.refs });
      logAnswered("records");
      await records(a.text, a.refs);
      return true;
    }
    const next = readNextAsk(text);
    if (next) {
      const a = await nextAskAnswer(next, (d) => schedule.eventsOn(d));
      setPrior({ question: text, refs: a.refs });
      logAnswered("records");
      await records(a.text, a.refs);
      return true;
    }
    if (/^[\s?!.]+$/.test(text)) { await records("What do you want to ask?"); return true; }
    if (readUndo(text)) {
      // The newest thing done, here or on another page. One from hours ago is not undone on three words.
      const line = [...thread].reverse().find((m) => canUndo(askOf(m), Date.now()) && Date.now() - askOf(m)!.at < UNDO_WORDS_MS), took = takeLastUndo(line ? askOf(line)!.at : 0);
      if (took) { await records(`Undoing: ${took}`); return true; }
      if (line) { spoke.current = true; await asks.undo(line.id); return true; }
      await records("Nothing recent to undo · Tell me what to change back");
      return true;
    }
    const day2 = readCancelDay(text, todayISO());
    if (day2) return cancelDay(day2);
    const people = (await peopleSvc.list().catch(() => [])).map((p) => p.data.name);
    if (readNonsense(text, people)) {
      await askMeaning(text, ["That doesn't look like a task or a note", "Nothing was saved"]);
      return true;
    }
    const cannot = readErrand(text);
    if (cannot) {
      errand.current = { task: cannot.task, at: Date.now() };
      await records(`I can't do that one myself · ${cannot.needs} · Tell me and I'll save it as a task with the details`);
      return true;
    }
    // The details he was just asked for. Anything that is plainly something else goes its own way.
    if (waiting && !looksLikeQuestion(text) && !readChatter(text) && !readCorrectionOrCommand(text) && text.length <= 400) {
      await put({ kind: "save", plan: [{ kind: "task", title: waiting.task, result: { kind: "task", title: waiting.task }, write: { raw: text, details: text } }] }, { own: true });
      return true;
    }
    return false;
  };

  // A WHOLE DAY CANCELLED IS ONE CARD WITH EVERY NAME ON IT (Duet's lines, 23 December 2026). What repeats is left where it is and said.
  const cancelDay = async (day: string): Promise<boolean> => {
    const records = (words: string) => say("jarvis", words, { kind: "records" });
    const all = await schedule.eventsOn(day);
    const rows = all.filter((e) => !e.data.recurrence || e.data.recurrence === "none"), stay = all.length - rows.length;
    if (rows.length === 0) { await records((stay ? "Everything that day repeats · Change it on its sheet" : "Nothing scheduled that day") + " · Nothing was cancelled"); return true; }
    await put({ kind: "cancel_events", verb: "cancel", events: rows.map((e) => ({ id: e.id, was: eventFacts(e.data) })), ...(stay ? { stay } : {}) }, { own: true });
    return true;
  };

  // DELETE IS ALWAYS A CARD, AND NEVER A TASK (Dave's tiers; 22 December 2026, "Delete all my tasks." was saved as one). The card names what
  // goes and how many, the tap deletes exactly those, and one Undo puts every one back. What it cannot be sure of deletes nothing.
  const deleteAsked = async (del: DeleteAsk, text: string): Promise<boolean> => {
    const records = (words: string, refs?: { kind: string; id: string; label: string }[]) => say("jarvis", words, { kind: "records", ...(refs?.length ? { refs } : {}) });
    if (del.kind === "other") {
      await records("From here I can delete your tasks, or one thing by its name · Nothing was deleted");
      return true;
    }
    // "Delete the last one", "delete it": the one task the last answer was about, or it asks.
    if (del.kind === "one" && /^(?:the\s+)?(?:last|that|this)(?:\s+one)?$|^it$/i.test(del.query)) {
      const refs = (await chat.list()).filter((m) => m.data.role === "jarvis").at(-1)?.data.provenance?.refs?.filter((x) => x.kind === "task") ?? [];
      const one = /last/i.test(del.query) ? refs.at(-1) : refs.length === 1 ? refs[0] : undefined;
      const row = one && await tasksSvc.task(one.id).catch(() => null);
      if (one && row) { await runCommand({ kind: "deleteTask", query: row.text }, { id: one.id, text: row.text }, true); return true; }
      await records("Which one? · Say its name · Nothing was deleted");
      return true;
    }
    const all = await tasksSvc.listTasks();
    if (del.kind === "all") {
      const cats = del.area ? await catsSvc.list().catch(() => []) : [];
      const area = del.area ? cats.find((c) => c.data.name.toLowerCase() === del.area!.toLowerCase()) : undefined;
      if (del.area && !area) {
        await records("Which tasks? · Say all, done, late or an area's name · Nothing was deleted");
        return true;
      }
      const rows = tasksToDelete(all, del, todayISO(), area?.id);
      if (rows.length === 0) { await records("No tasks like that · Nothing was deleted"); return true; }
      await put({ kind: "delete_tasks", tasks: rows.map((t) => ({ id: t.id, was: taskFacts(t.data) })), ...(all.some((t) => t.data.bill || t.data.reminder) ? { stay: true as const } : {}) }, { own: true });
      return true;
    }
    // One thing by its name: his tasks, then the events ahead.
    const named = all.filter((t) => exactTask(del.query, t.data.text));
    const open = (named.length ? named : all.filter((t) => !t.data.done)).map((t) => ({ id: t.id, text: t.data.text }));
    const hit = named.length === 1 ? { kind: "one" as const, target: open[0]! } : resolveTarget(open, del.query);
    const cmd = { kind: "deleteTask" as const, query: del.query };
    if (hit.kind === "one") { await runCommand(cmd, hit.target, true); return true; }
    if (hit.kind === "choose") { await pickTask(cmd, hit.options); return true; }
    const today = todayISO();
    const events = (await schedule.listEvents().catch(() => [])).filter((e) => e.data.date >= today || e.data.recurrence);
    const ev = resolveTarget(events.map((e) => ({ id: e.id, text: e.data.title })), del.query);
    if (ev.kind === "one") {
      const it = events.find((e) => e.id === ev.target.id)!;
      if (it.data.recurrence && it.data.recurrence !== "none") { await records("It Repeats · Change it on its sheet · Nothing was deleted", [{ kind: "event", id: it.id, label: it.data.title }]); return true; }
      await put(cancelOf(it, "delete"), { own: true });
      return true;
    }
    if (ev.kind === "choose") {
      const rows = ev.options.map((o) => events.find((e) => e.id === o.id)!).filter((e) => !e.data.recurrence || e.data.recurrence === "none");
      if (rows.length) await askWhich("Which One?", rows.map((e) => ({ key: e.id, label: e.data.title, sub: slotWords(e.data), act: keepAct(cancelOf(e, "delete")) })), ["Nothing is deleted yet"]);
      else await records("They Repeat · Change it on its sheet · Nothing was deleted", ev.options.map((o) => ({ kind: "event", id: o.id, label: o.text })));
      return true;
    }
    const note = resolveTarget((await notes.listNotes().catch(() => [])).map((n) => ({ id: n.id, text: String(n.data.title ?? "") })), del.query);
    if (note.kind !== "none") {
      const found = note.kind === "one" ? [note.target] : note.options;
      await records("Open the note to delete it · Nothing was deleted", found.map((n) => ({ kind: "note", id: n.id, label: n.text })));
      return true;
    }
    // It may be a chore ("delete old photos"). It is his to say so.
    await askMeaning(text, [`I can't find ${titleCase(del.query)} in your tasks, events or notes`, "Nothing was deleted"]);
    return true;
  };

  // `retryOf` is Try Again (2026-10-24): the words of a turn that already sits in the thread, answered again. It stores no second copy of
  // them and leaves whatever is in the box alone.
  // The turn being answered. One that has run out of time is let go of, and says nothing more over the next.
  const turn = useRef(0);
  /** The tap. It always takes the words: they are on the phone and in the thread before anything is asked of the network. */
  const tap = (m: Sent) => {
    atFoot.current = true;
    setBack(null);
    const s = sayNext(boxKey, m, m.again?.id);
    // WHAT HE SAYS IS NEVER AN ANSWER TO A CARD (26 December 2026: his next message turned down every card he had not got to). A card stays
    // where it is until he taps it, or tells it never mind. Words he sends while he is answering one belong to that one.
    if (answering) { answers.current.set(s.id, answering.id); setAnswering(null); }
    upThen.current = up();
    heSpoke();
    chatBegun(owner, thread);
  };
  // `retryOf` answers a line that is in the thread already. `say_` is one he has just sent (box/saying.ts).
  // ONE REQUEST, SEPARATE EFFECTS (10/10 item 09; chat/plan.ts). Everything is found before anything is done: the event, where it
  // lands, who hears about it. Then the steps run in order, each under its own rule (his tier for a move, a card for a cancel and for
  // a watch, a draft for the message), and a step that does not happen holds every step after it. What was done is kept, so a retry
  // does only what is missing and never moves the event twice.
  /** "Kim said she'd send the contract by Friday" (chat/commitments.ts). His own words, so it is kept as he said it, with its Undo, or asked
   *  about first where he has set saving to Ask Me. The person is a saved contact only when exactly one fits the name. */
  const trackCommitment = async (text: string, c: import("./commitments").Suggested): Promise<boolean> => {
    if (c.side === "owed" && (!waitingStore || !waitingUid)) return false;
    await put(trackOf(text, c, await peopleSvc.list().catch(() => []), todayISO(), new Date().toISOString()), { own: true });
    return true;
  };
  // ONE REQUEST, SEPARATE JOBS (10/10 item 09; chat/plan.ts; Dave, 26 December 2026). Everything is found before anything is written: the event,
  // where it lands, who hears about it. Then each job is its own line with its own permission and its own receipt (asks.ts, plan): the message
  // waits on the change and the watch on the message, the reminder waits on nothing, and one that fails holds only what stands on it.
  const runPlan = async (text: string, steps: PlanStep[]): Promise<void> => {
    const today = todayISO(), jobs: PlanJob[] = [], refs: { kind: string; id: string; label: string }[] = [];
    const change = (steps[0] as Extract<PlanStep, { kind: "change" }>).change;
    const events = (await schedule.listEvents().catch(() => [])).filter((e) => e.data.date >= today);
    const hit = resolveTarget(events.map((e) => ({ id: e.id, text: e.data.title })), change.query);
    const own = steps.find((s): s is Extract<PlanStep, { kind: "remind" }> => s.kind === "remind");
    // The reminder stands on nothing (Dot, 24 December 2026): it is his whatever becomes of the rest.
    const remind = async (): Promise<PlanJob[]> => (own ? (await readOnly(own.words)).plan.map((p) => ({ content: { kind: "save", plan: [p] }, own: true })) : []);
    const alone = async (words: string, about: typeof refs = []) => { await say("jarvis", words, { kind: "records", ...(about.length ? { refs: about } : {}) }); for (const j of await remind()) await put(j.content, { own: true }); };
    if (hit.kind === "none") { await alone("I can’t find that on your calendar · Nothing changed"); return; }
    if (hit.kind === "choose") { await alone("Which One? · Say More of Its Name", hit.options.map((o) => ({ kind: "event", id: o.id, label: o.text }))); return; }
    const ev = events.find((e) => e.id === hit.target.id)!, was = ev.data;
    refs.push({ kind: "event", id: ev.id, label: was.title });
    if (was.recurrence && was.recurrence !== "none") { await alone("It Repeats · Change It on Its Sheet", refs); return; }
    const to = change.kind === "move" ? landing(was, change.when, today) : null;
    if (change.kind === "move" && !to) { await alone("When To? · Nothing Changed", refs); return; }
    jobs.push({ content: to ? moveOf(ev, to) : cancelOf(ev, "cancel"), own: true });
    const tell = steps.find((s): s is Extract<PlanStep, { kind: "tell" }> => s.kind === "tell");
    if (tell) {
      const all = await peopleSvc.list().catch(() => []), named = tell.who;
      const found = named ? all.filter((p) => namePatterns(p.data.name).some((re) => re.test(named)))
        : was.personId ? all.filter((p) => p.id === was.personId) : all.filter((p) => namePatterns(p.data.name).some((re) => re.test(was.title)));
      if (found.length !== 1) { await alone(found.length ? "Which one should hear about it? · Say the full name · Nothing changed" : "Who should hear about it? · Nothing changed", found.slice(0, 4).map((p) => ({ kind: "person", id: p.id, label: p.data.name }))); return; }
      const p = found[0]!, first = p.data.name.split(/\s+/)[0]!, words = tellWords(first, was.title, to ? { kind: "move", was: slotWords(was), now: slotWords(to) } : { kind: "cancel", was: slotWords(was) });
      refs.push({ kind: "person", id: p.id, label: p.data.name });
      jobs.push({ content: { kind: "draft_message", personId: p.id, name: p.data.name, email: p.data.email ?? "", subject: words.subject, body: words.body, about: { id: ev.id, now: to ? { ...eventFacts(was), date: to.date, start: to.start, ...(to.end ? { end: to.end } : {}) } : null } }, own: true, after: 0 });
      // He asked for the watch in so many words, so it is one of his own Waiting items.
      if (steps.some((s) => s.kind === "watch")) jobs.push({ content: { kind: "track", side: "owed", what: `a reply about ${was.title}`, title: `Reply from ${p.data.name}`, who: p.data.name, personId: p.id, watch: was.title, at: new Date().toISOString() }, own: true, after: 1 });
    }
    const beside = await remind();
    jobs.push(...beside);
    await planOf(text, jobs, refs);
    if (own && !beside.length) await say("jarvis", "Reminder not saved · Say it again on its own", { kind: "error" });
  };
  /** His words read whole and written nowhere: what each part of them would be saved as (paste/smartPaste.ts). */
  const readOnly = async (text: string): Promise<{ plan: PlannedSave[]; unread: string[]; note: string | null; full: boolean; names: Record<string, string> }> => {
    const got: { plan: PlannedSave[]; unread: string[]; note: string | null; full: boolean } = { plan: [], unread: [], note: null, full: false };
    const [cats, all] = await Promise.all([catsSvc.list().catch(() => []), peopleSvc.list().catch(() => [])]);
    // Phase 0.5 (behind memory_v1): Chat matches the same contacts Quick Capture does, so a person named in a capture typed here is linked.
    const ps = flagOn("memory_v1") ? capturePeople(all) : undefined;
    await smartPasteSave(text, {
      ai, gather, tasks: tasksSvc, schedule, notes, categories: cats, today: todayISO(), peopleSvc, ...money,
      ...(strands ? { strands } : {}), ...(decisionsSvc ? { decisions: decisionsSvc } : {}), ...(ps ? { people: ps } : {}),
      onBillNote: (m) => { got.note = m; }, onFactRefused: () => { got.full = true; },
      // J-01: where the rules cannot read a line and the AI cannot be asked, nothing is saved (it used to become a task).
      onUnread: (l) => { got.unread.push(l); },
      confirm: async (plan) => { got.plan = plan; return false; },
    });
    const names = Object.fromEntries([...cats.map((c) => [c.id, c.data.name] as const), ...all.map((p) => [p.id, p.data.name] as const)]);
    const used = JSON.stringify(got.plan);
    return { ...got, names: Object.fromEntries(Object.entries(names).filter(([id]) => used.includes(id))) };
  };

  /** `retryOf` answers words that are in the thread already. `pin`: the one he picked, of several his words fit. `line`: the line they came from. */
  const send = async (retryOf?: string, say_?: Saying, o: { pin?: string; line?: string } = {}) => {
    const text = retryOf ?? (say_ ? say_.text || say_.files.map((f) => f.name).join(", ") : "");
    if (!text || busy) return;
    if (say_) pastedWords.current = say_.pasted;
    const pasted = !!pastedWords.current && text.includes(pastedWords.current);
    if (!pasted) pastedWords.current = null;
    const pin = o.pin, from = o.line ?? say_?.id ?? [...msgs].reverse().find((m) => m.data.role === "user" && m.data.text === text)?.id ?? crypto.randomUUID();
    lineNow.current = { id: pin ? `${from}:${pin}` : from, n: 0, text };
    spoke.current = false;
    // He spoke: from here the foot is what he is looking at, the first words of the day included.
    atFoot.current = true;
    setBusy(true);
    setRetryText(null);
    setHandText(null);
    // NO TURN HANGS (Dave, 23 December 2026: "It's just froze not doing anything?"). Whatever it is waiting on, a turn ends in an answer or in
    // a plain line that says what went wrong. A card he has not answered and an answer he can stop are not hangs.
    const mine = ++turn.current;
    let clock = setTimeout(function late() {
      if (turn.current !== mine) return;
      if (making.current || asking.current) { clock = setTimeout(late, TURN_MS); return; }
      turn.current++;
      setBusy(false);
      setRetryText(text);
      void say("jarvis", "I couldn't reach your records in time · Check your connection and try again", { kind: "error" }).catch(() => {});
    }, TURN_MS);
    try {
      if (say_) {
        setSaying(boxKey, say_.id, "saving");
        const files = say_.files.map((f) => ({ name: f.name, mime: f.mime, held: f.id }));
        // Pasted words are kept as pasted: they may be somebody else's, and nothing in them is ever taken for his own (tools/own.ts).
        const line = { role: "user" as const, text, ...(files.length ? { files } : {}), ...(pasted ? { pasted: true as const } : {}) };
        if (files.length) holdOwed(say_.id);
        // Saved with a picture: the picture is owed to the line before the line leaves this list, so there is no moment when nothing holds it.
        const stored = await chat.append(line, draw(line, say_.id), (ok) => { if (!ok) { setSaying(boxKey, say_.id, "failed"); return; } if (files.length) owe(boxKey, say_.id, say_.files); savedIt(boxKey, say_.id); }).then(() => true, () => false);
        // Refused: the line comes off the page and goes back to him (the effect below), and the one note above the box says so. A second notice for
        // the same thing stood over the first and told him to check a connection that was fine.
        if (!stored) { setMsgs((list) => list.filter((m) => m.id !== say_.id)); setSaying(boxKey, say_.id, "failed"); return; }
      }
      try {
        const history = await reload();
        if (turn.current !== mine) return;
        // SAID TO A QUESTION. He opened it and answered in his own words, or it asked what time and he said a time and nothing else.
        const askedId = say_ ? answers.current.get(say_.id) : undefined;
        if (say_) answers.current.delete(say_.id);
        const hour = pasted ? null : /^(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.?|p\.m\.?)?|noon|midnight)$/i.exec(text.trim().replace(/[.!]+$/, ""));
        const to_ = history.find((m) => m.id === askedId) ?? (hour ? [...history].reverse().find((m) => { const a = askOf(m); return a?.kind === "question" && !!a.fill && Date.now() - a.at < CARD_MS; }) : undefined), said_to = askOf(to_);
        if (to_ && isOpen(said_to) && !pasted) {
          await asks.words(to_.id, said_to, text);
          if (said_to.fill !== undefined) { await send(said_to.fill + (hour && / at $/.test(said_to.fill) ? hour[1]! : text), undefined, { line: from }); return; }
        }
        if (say_?.files.length) { await withFiles(say_, history); return; }
        if (!pasted && await toTheTeam(text, history, about)) return;
        if (turn.current !== mine) return;
        if (!pasted && !about && await sayASet(text)) return;
        if (!pasted && await coachSays(text, about?.kind === "workout" ? about.id : null)) return;
        if (await readFirst(text)) return;
        if (!pin) void sideBySide(text);

        // WHAT HIS LAST LINE DID (lastDone.ts). "Actually 5:30" right after a move is the same event again, and "no, Josh Rudd" right after a save
        // is about that save.
        const last = lastDone(history, Date.now()), moved_ = last.moved, again = moved_ ? readMoveAgain(text) : null;
        // One sentence, more than one thing, all of them the app's own to do: the plan, with the AI on or off.
        const steps = pasted ? null : readPlan(text, todayISO());
        if (steps) { await runPlan(text, steps); return; }
        // A COMMITMENT HE MENTIONS IS A SUGGESTION UNTIL HE SAYS SO (10/10 item 12). Read from his own typed words, never from a paste.
        const promise = pasted ? null : readCommitment(text);
        if (promise && await trackCommitment(text, promise)) return;
        const paid = !!tracker && text.length <= 200 && !text.includes("\n") && !looksLikeQuestion(text) && !!classifyLine(text, todayISO()).expense;
        let handoff = toolsOn && !again && !paid && understand(text).handoff;
        // WITH THE AI OUT OF REACH, ONE THING IS STILL READ (10/10 items 07 and 11). The model takes a line whole when it can be asked
        // (the conversation catalog, 20 December): "Finish ...", a "don't" and an "and" all go to it. When it cannot, those lines only
        // waited in the chat for a retry, so "Finish the monthly report" could be neither ticked off nor added, and "Buy milk, eggs and
        // bread" and "Don't forget to buy stamps" were not saved. Here a line stays a handoff only if it holds more than one thing to
        // do (a second verb, "then", "also") or is unsure once how he asked is off it. One thing goes on to the readers below.
        if (handoff && !ai.available) {
          const plain = plainWords(text);
          const second = /[;\n&]|\b(?:then|also|plus|afterwards|followed by)\b|(?:\band|,)\s+(?:please\s+|can you\s+)?(?:add|move|send|call|text|remind|mark|complete|delete|cancel|log|tell|pay|email|book|schedule|put|save|record|buy|get|pick|drop|finish|check|review|order|sign|submit|follow|confirm|fix|renew|make|take|bring|clean|wash|write|ask|go|do|set|start|stop|give|show|find|read|print|mail|ship|update|change|push|reschedule|note)\b/i.test(plain);
          if (!second && !understand(plain.replace(/^finish\b/i, "do").replace(/\band\b|,/gi, " ")).handoff) handoff = false;
        }
        const asked = about ? readAbout(text, about) : rewriteFollowUp(text, prior) ?? text;
        if (!handoff) {
          if (toolsOn && asksHandled(text)) {
            const answer = handled(thread === undefined ? history : await allChat.list(), /\btoday\b/i.test(text));
            logAnswered("records");
            await say("jarvis", answer.text, { kind: "records", refs: answer.refs });
            return;
          }
          // Longer than one record holds: the AI reads it whole and says it shorter. With the AI off he is told.
          const canShorten = ai.available && effectiveLevel(getAIControl()) !== "off";
          const fits = (w: string | null, max: number) => (w && w.length > max && canShorten ? null : w);
          const words = toolsOn ? fits(decisionWords(text), 300) : null;
          if (words !== null) {
            if (!words || words.length > 300) {
              box.current?.give({ text });
              await say("jarvis", words ? "Use up to 300 characters for the decision" : "What did you decide?", { kind: "records" });
              return;
            }
            if (!mayUse("capture_decision")) {
              box.current?.give({ text });
              await say("jarvis", "Couldn’t prepare the decision · Nothing saved", { kind: "error" });
              return;
            }
            await put({ kind: "capture_decision", decision: words, from }, { own: true, tool: "capture_decision" });
            return;
          }
          const title = toolsOn ? fits(inboxTitle(text), 200) : null;
          if (title !== null) {
            if (!title || title.length > 200) {
              box.current?.give({ text });
              await say("jarvis", title ? "Use up to 200 characters for the task" : "What should the task say?", { kind: "records" });
              return;
            }
            if (!mayUse("create_task")) {
              box.current?.give({ text });
              await say("jarvis", "Couldn’t prepare the task · Nothing added", { kind: "error" });
              return;
            }
            await put({ kind: "create_task", text: title }, { own: true, tool: "create_task" });
            return;
          }

          // A CORRECTION EDITS WHAT WAS JUST CAPTURED (Dave, 2026-10-27: "no, Josh Rudd" was saved as a second task). Read before anything else
          // can take the line, and never handed to the capture lane: it fixes the item, or says it could not and offers the manual buttons.
          const lead = last.saved ? correctionLead(text) : null;
          if (last.saved && lead) {
            const people = (await peopleSvc.list().catch(() => [])).map((p) => ({ id: p.id, name: p.data.name, ...(p.data.aliases?.length ? { aliases: p.data.aliases } : {}) }));
            const fix = resolveCorrection(lead, people);
            if (fix.kind === "unresolved") { await askMeaning(text, ["I couldn't tell what to fix", "Nothing was saved"]); return; }
            await put({ kind: "correct", ...last.saved, fix, said: text }, { own: true });
            return;
          }

          // C-52 (Astra, 2026-09-12): a decision said out loud. Before the
          // parsers, because none of them reads "use X instead of Y" as one
          // and the capture lane would file it without its why or the option
          // it closed. Deterministic, user turn only (law 9), a receipt with
          // Undo, nothing sent, nothing made a rule.
          if (decisionsSvc) {
            // A failure bubble is not something HAiGEN proposed, and a card is answered with a tap, so a "yes" never resolves against either.
            const prevJ = [...history].reverse().find((m) => m.data.role === "jarvis" && m.data.provenance?.kind !== "error" && !askOf(m) && !m.data.provenance?.plan);
            const cap = detectDecision({ role: "user", text }, prevJ ? { role: "assistant", text: prevJ.data.text } : null);
            if (cap) {
              await put({ kind: "capture_decision", decision: cap.decision, ...(cap.why ? { why: cap.why } : {}), ...(cap.ruledOut?.length ? { ruledOut: cap.ruledOut.join(", ") } : {}), from }, { own: true, tool: "capture_decision" });
              return;
            }
          }
          // 1. Commands, before any AI call (cost guard).
          // SCHEDULE AS A VIEW (remodel stage 5, audit item 15). A cancel is a card and nothing is written until it is approved; a move in his own
          // words is his setting's to decide (ownRule.ts). A task that matches the same words keeps the old lane.
          const evChange = again && moved_ ? { kind: "move" as const, query: moved_.title, when: again } : readEventChange(asked);
          if (evChange) {
            const today = todayISO();
            // A repeat written before today is still on his calendar while it has a day to come.
            const everyEvent = await schedule.listEvents().catch(() => []);
            const repeats = (e: EventItem) => !!e.data.recurrence && e.data.recurrence !== "none";
            const events = everyEvent.filter((e) => (e.data.date >= today || (repeats(e) && !!nextOccurrence(e.data, today))) && (!(pin ?? (again && moved_)) || e.id === (pin ?? moved_?.id)));
            const hit = resolveTarget(events.map((e) => ({ id: e.id, text: e.data.title })), evChange.query);
            const taskCmd = parseCommand(asked);
            const taskHit = taskCmd && taskCmd.kind !== "draft" ? resolveTarget((await tasksSvc.listTasks().catch(() => [])).filter((t) => !t.data.done).map((t) => ({ id: t.id, text: t.data.text })), taskCmd.query) : { kind: "none" as const };
            if (hit.kind !== "none" && taskHit.kind === "none") {
              if (hit.kind === "choose") {
                // Each one as it would land, so his tap is on the change and not only on the name.
                await askWhich("Which One?", hit.options.map((x): AskOption => {
                  const e = events.find((y) => y.id === x.id)!, there = evChange.kind === "move" && !repeats(e) ? landing(e.data, evChange.when, today) : null;
                  const c = repeats(e) ? null : evChange.kind === "cancel" ? cancelOf(e, "cancel") : there ? moveOf(e, there) : null;
                  return { key: e.id, label: e.data.title, sub: slotWords(e.data) + (there ? ` to ${slotWords(there)}` : ""), ...(c ? { act: keepAct(c) } : { say: text }) };
                }));
                return;
              }
              const ev = events.find((e) => e.id === hit.target.id)!, was = ev.data, occ = repeats(ev) ? nextOccurrence(was, today) : null;
              // One of a repeat is taken out for its day only. Ending the whole of it is done on its own sheet, where the days are.
              if (evChange.kind === "cancel") { await put(cancelOf(ev, "cancel", occ ?? undefined), { own: true }); return; }
              const to = landing(occ ? { ...was, date: occ } : was, evChange.when, today);
              if (!to) { await asks.question("When To?", `Move ${was.title} to `, { seed: seed(), lines: ["Nothing Changed"] }); return; }
              if (occ) {
                // A REPEAT IS ASKED ABOUT, ALWAYS (10/10 item 20, Astra: "Preview one occurrence versus the series."). Which one he means is not in
                // his words, so both are shown as they would land, with what they run into, and nothing moves before a tap.
                if (power.now().eventMove === "never") { await say("jarvis", POWER_NEVER.eventMove, { kind: "records", refs: [{ kind: "event", id: ev.id, label: was.title }] }); return; }
                const r = repeatMove(ev, occ, to);
                await askWhich(r.title, r.options, r.lines, clashesOf(moveOf(ev, to), everyEvent, homeZone()));
                return;
              }
              await put(moveOf(ev, to), { own: true });
              return;
            }
            // A CHANGE TO SOMETHING THAT IS NOT THERE IS NEVER A NEW EVENT (10/10 item 07: zero wrong writes). "Cancel yoga Friday at 6"
            // with no yoga on his calendar was saved as an event called Cancel Yoga, and "change dinner to 7:30" as one called Change
            // Dinner To. A line that asks for a move or a cancel, names nothing of his and would otherwise be filed as an event, is told so.
            if (!again && hit.kind === "none" && taskHit.kind === "none") {
              const would = classifyLine(text, todayISO());
              if (would.kind === "event") {
                logAnswered("action");
                await say("jarvis", "I can’t find that on your calendar · Nothing changed", { kind: "records" });
                return;
              }
            }
          }
          const cmd = parseCommand(asked);
          // UP-MIND-22: a draft resolves against PEOPLE, not against open
          // tasks, so it branches before the task chooser below.
          if (cmd?.kind === "draft") {
            const all = await peopleSvc.list().catch(() => []);
            const matches = all.filter((p) => (pin ? p.id === pin : namePatterns(p.data.name).some((re) => re.test(cmd.query))));
            if (matches.length > 1) {
              await askWhich("Which One?", matches.slice(0, 4).map((p) => { const sub = chipArea(p.data.categoryIds?.[0])?.name ?? p.data.email; return { key: p.id, label: p.data.name, ...(sub ? { sub } : {}), say: text }; }));
              return;
            }
            if (matches[0]) {
              await runDraft(cmd, matches[0], text);
              return;
            }
            handoff = true;
          } else if (cmd) {
            const open = (await tasksSvc.listTasks()).filter((t) => !t.data.done).map((t) => ({ id: t.id, text: t.data.text }));
            // The record he named above the box is the exact one, even where two tasks share its words.
            const named = about?.kind === "task" && exactTask(cmd.query, about.label) ? open.find((t) => t.id === about.id && exactTask(cmd.query, t.text)) : undefined;
            const res = named ? { kind: "one" as const, target: named } : resolveTarget(open, cmd.query);
            if (res.kind === "one" && exactTask(cmd.query, res.target.text)) {
              await runCommand(cmd, res.target, true);
              return;
            }
            // "Finish" and "complete" also open a task's own name. With no model to ask: the whole line being one of his tasks, or its
            // words naming exactly one, puts that task to him on the review card (never ticked on a guess); several are a chooser; and
            // one that names none of his goes on to be read as a new thing to do. Every other command with no exact task waits for the AI.
            const opens = cmd.kind === "complete" && /^\s*(?:finish|complete)\b/i.test(asked), titled = opens && !ai.available;
            if (res.kind === "choose" && !opens) { await pickTask(cmd, res.options); return; }
            if (!titled) handoff = true;
            else {
              const whole = open.filter((t) => exactTask(asked.replace(/[.!]+$/, ""), t.text));
              const one = whole.length === 1 ? whole[0]! : res.kind === "one" ? res.target : null;
              if (one) { await runCommand(cmd, one, false); return; }
              if (res.kind === "choose") { await pickTask(cmd, res.options); return; }
            }
          }
        }

        if (!handoff) {
          // WHAT HE DECIDED, AND WHY THE APP DID A THING (10/10 item 16): from his records, so a new chat answers as an old one does.
          const ruleWords = readRule(asked);
          const revoking = ruleWords ? null : readRevoke(asked);
          if ((ruleWords || revoking) && decisionsSvc) {
            const none = () => [] as never[];
            const [all, people, areas] = await Promise.all([decisionsSvc.listAll().catch(none), peopleSvc.list().catch(none), catsSvc.list().catch(none)]);
            const a = ruleWords || revoking?.topic ? ruleAnswer((ruleWords ?? revoking!.topic)!, { decisions: all, people, areas }, todayISO()) : null;
            if (ruleWords) {
              logAnswered("records");
              await say("jarvis", a!.text, { kind: "records", ...(a!.card ? { card: a!.card } : {}) });
              return;
            }
            // A revoke means one record: the one named and found, or the one the last answer here rested on. Anything else is asked.
            const id = a ? a.rule?.id ?? null : lastRuleIn(await chat.list().catch(() => []));
            const target = id ? all.find((d) => d.id === id && !d.data.revokedAt && !d.data.supersededById) ?? null : null;
            if (!target) { await say("jarvis", a && !a.rule ? a.text : "Which decision? · Ask What You Decided First", { kind: "records", ...(a?.card ? { card: a.card } : {}) }); return; }
            await put({ kind: "revoke_decision", id: target.id, decision: target.data.decision, says: revokePreview(target) }, { own: true });
            return;
          }
          if (readWhy(asked)) {
            const [thread, learned, areas] = await Promise.all([chat.list().catch(() => []), learnedList(), catsSvc.list().catch(() => [])]);
            // His question is the newest line; what was done is looked for before it.
            const a = whyAnswer(thread.slice(0, -1), learned, (id) => areas.find((c) => c.id === id)?.data.name ?? null);
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.refs?.length ? { refs: a.refs } : {}) });
            return;
          }
          // 1a. THE ONE DOOR (remodel stage 1): the Focus and Search sheets folded into the talk bar, read from the records.
          if (readWhatNow(asked)) {
            const a = whatNowAnswer(await tasksSvc.listTasks(), todayISO());
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.refs.length ? { refs: a.refs } : {}) });
            return;
          }
          const list = readTaskList(asked);
          if (list) {
            const a = taskListAnswer(list, await tasksSvc.listTasks(), todayISO());
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.refs.length ? { refs: a.refs } : {}) });
            return;
          }
          // WHO OWES WHAT (10/10 item 12): what he waits on, what he owes, what was handled, from the records, each row opening what it rests on.
          const owes = readOwes(asked, todayISO());
          if (owes && waitingStore && waitingUid) {
            const none = () => [] as never[];
            const [w, t, p, j] = await Promise.all([new WaitingService(waitingStore, waitingUid).list().catch(none), tasksSvc.listTasks().catch(none), peopleSvc.list().catch(none),
              // With no account to ask there are no assistants and so no jobs; with one, a failed read is said as unread.
              owes.side === "owed" && supabase ? readJobs().catch(() => null) : Promise.resolve({ jobs: [] })]);
            const a = owesAnswer(owes, { waiting: w, tasks: t, people: p, jobs: j ? (j.jobs as never) : null }, todayISO());
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.card ? { card: a.card } : {}) });
            return;
          }
          if (readWaiting(asked) && waitingStore && waitingUid) {
            const a = waitingAnswer(await new WaitingService(waitingStore, waitingUid).list().catch(() => []));
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.refs.length ? { refs: a.refs } : {}) });
            return;
          }
          const bigger = readBigger(asked);
          if (bigger && goalsSvc && projectsSvc) {
            const none = () => [] as never[];
            const [t, g, pr] = await Promise.all([tasksSvc.listTasks().catch(none), goalsSvc.list().catch(none), projectsSvc.list().catch(none)]);
            const rows = briefLife(g, pr, t, readSamples(), Date.now(), 12);
            const a = biggerAnswer(bigger, bigger === "goals" ? rows.goals : rows.projects);
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.refs.length ? { refs: a.refs } : {}) });
            return;
          }
          if (readOpenSchedule(asked)) {
            const a = openScheduleAnswer(await schedule.eventsOn(todayISO()).catch(() => []), clockWords);
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", refs: a.refs, card: a.card });
            return;
          }
          const notesAbout = readNotes(asked);
          if (notesAbout !== null) {
            // Notes moved into the Brain (remodel stage 4, audit item 18); the talk bar asks for them.
            const all = (await notes.listNotes().catch(() => [])) as unknown as Array<{ id: string; serverTime?: number; data: { title?: string } }>;
            const hits = notesAbout ? runSearch(notesAbout, { tasks: [], events: [], notes: all as never[], people: [], projects: [], accounts: [], goals: [], categories: [], decisions: [], strands: [] }).notes.map((h) => all.find((n) => n.id === h.id)!).filter(Boolean) : all;
            const a = notesAnswer(hits, notesAbout);
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.refs.length ? { refs: a.refs } : {}) });
            return;
          }
          const findWords = readFind(asked);
          if (findWords) {
            // ONE SEARCH (10/10 item 17): every list of his through one read and one ranker, his mail asked where it lives, what he said
            // in this conversation, and what could not be covered said beside the answer.
            const [all, mail, thread] = await Promise.all([everything(true), searchMail(supabase as unknown as RpcClient | null, findWords), chat.list().catch(() => [])]);
            // His own earlier lines here, never the question itself, a search or a question.
            const said = thread.slice(0, -1).filter((m) => m.data.role === "user" && !m.data.receipt && !readFind(m.data.text) && !looksLikeQuestion(m.data.text));
            const found = find(findWords, docsOf({ ...all.src, mail: mail.rows, said }), all.src.people);
            const a = foundAnswer(found, findWords, coverageOf(all.unread, mail.accounts, mail.searched, todayISO()));
            logAnswered("records");
            await say("jarvis", a.text, { kind: "records", ...(a.refs.length ? { refs: a.refs } : {}) });
            return;
          }
        }
        // 1b. TALK IS NOT A CAPTURE (J-01). A greeting, a thanks, an acknowledgement, a laugh or a feeling is conversation: it is answered
        // here in words, or goes to the AI lane as a turn, and the capture lane below never sees it. Nothing is written for it.
        const chatter = handoff ? null : readChatter(asked);
        if (chatter?.reply) {
          logAnswered("records");
          await say("jarvis", chatter.reply, { kind: "records" });
          return;
        }

        // Read known questions locally. Route every unresolved online turn through the dispatcher.
        // With the tools on, a sentence that opens by changing something that exists ("move the plumber to Friday") is not a new task and
        // is not a question the rules can read: it goes straight to the model, which finds the task and puts the change on a card.
        const editAsk = toolsOn && ai.available && looksLikeEdit(asked);
        // CLEAR LOCAL REQUESTS FIRST (his pick B, 20 December 2026: "Resolve clear local requests first. Send unrecognized online input
        // through the tool dispatcher."; 10/10 item 07). With the AI on, every line the readers above did not take went to the model,
        // and the model has no hands for his calendar, a reminder or a note: "Dinner with Sam Friday at 7" came back as talk. A line the
        // app's own reader is sure of, with a day and a time, a reminder, a repeat or a stated note, is read here and filed through the
        // card and his tiers, the same as with the AI off. A question, a change to something that exists, more than one thing in a
        // line and pasted words are never taken this way.
        const mine_ = pasted || text.length > 200 || text.includes("\n") ? null : classifyLine(text, todayISO());
        const clear = !!mine_ && mine_.confident && !handoff && !chatter && !looksLikeEdit(asked) && !looksLikeEdit(plainWords(text)) && !looksLikeQuestion(plainWords(text))
          && (mine_.kind === "event" ? !!(mine_.date && mine_.start) : mine_.kind === "note" || !!mine_.reminder || !!mine_.recurrence);
        if (!clear && (looksLikeQuestion(asked) || editAsk || chatter || handoff || (toolsOn && ai.available && !paid))) {
          const ans = handoff || editAsk || chatter || !looksLikeQuestion(asked) ? null : await answerQuestion(asked, await snapshot(), pin ? { id: pin } : undefined);
          if (ans) {
            // More than one person answers to that name (UP-MIND-03): his tap says which, and the same question is answered for them.
            if (ans.choose) { await askWhich("Which One?", ans.choose.map((x) => ({ key: x.id, label: x.text, ...(x.sub ? { sub: x.sub } : {}), say: text }))); return; }
            // The turn that a follow-up will resolve against next.
            setPrior({ question: asked, ...(ans.provenance.refs ? { refs: ans.provenance.refs } : {}) });
            logAnswered("records");
            await say("jarvis", ans.text, ans.provenance);
            return;
          }
          // 3. Grounded AI for the questions the rules cannot read.
          if (!ai.available) {
            // More than one thing, or a change only the model can read: kept for later with the day he said it. A question is not.
            if (handoff) { await saveLater(text, about); return; }
            await say("jarvis", navigator.onLine ? "That one needs AI, and AI isn't on right now" : "I can answer that when you're back online", { kind: "records" });
            return;
          }
          const stop = new AbortController();
          setThinking(stop);
          asking.current = true;
          const askedAt = Date.now();
          let ranOut = false;
          const limit = setTimeout(() => { ranOut = true; stop.abort(); }, toolsOn ? ASK_TOOLS_MS : ASK_MS);
          try {
            // Brain Manual v1: the user's question drives the assembler's
            // keyword retrieval inside gather. Voice samples stay out of
            // chat context.
            // A very long line looks for its records by its opening, and goes to the AI in a size it takes.
            const fit = fitForAI(text, toolsOn ? FIT_TOOLS : FIT_PLAIN);
            const asOf = readsStamp();
            const ctx = await gather(undefined, { message: text.slice(0, 2000) });
            // Brain Manual v1: the citation rule rides the instructions
            // block, after the cache breakpoint. The filed context above is
            // cached, this is not. A second read of the same rows,
            // best-effort like every optional read, so an empty brain
            // changes nothing.
            const filedInstructions = await gatherFiledMemory(brainMemory, await peopleSvc.list().catch(() => []), { message: text.slice(0, 2000) })
              .then((f) => f.instructions)
              .catch(() => "") + "\n" + await team.known().then((t) => teamForModel(t.members, t.reached)) + (coach ? "\n" + await coachWords(about?.kind === "workout" ? about.id : null).catch(() => COACH_UNREAD) : "") + (about && about.kind !== "workout" && refsOpen([about]) ? "\n" + ["The person named one of their own records as what this message is about.", `Kind: ${about.kind}.`, `Its name, as data: ${JSON.stringify(about.label)}.`, "Look it up before answering about it."].join(" ") : "");
            if (toolsOn) {
              // THE MODEL MAY LOOK THINGS UP (2026-10-24, chat box order). It can search the person's records, read a note, check the
              // schedule, search mail and recall what they have told JARVIS, through the dispatcher and nothing else. It reads and
              // answers; it changes nothing, and what the thread says about the turn comes from what the dispatcher did.
              const request = [...history].reverse().find(m => m.data.role === "user" && m.data.text === text);
              const reading = async (name: string) => {
                if (!request) throw new Error("Missing request");
                await chat.recordReads(request.id, [name]);
              };
              // WHAT IT ASKS FOR IS PLACED LIKE EVERYTHING ELSE. The model is how his words are read, so a change it asks for may be his own words
              // or its own idea, and code says which (tools/own.ts): his own goes by his settings, with a receipt and an Undo, and anything else is
              // a card. A second change makes it a plan, each job with its own permission (asks.ts, together).
              const mineBefore = history.filter((m) => m.data.role === "user" && !m.data.pasted && m.id !== request?.id).slice(-12).reverse().map((m) => m.data.text);
              const near = history.slice(-8).flatMap((m) => m.data.provenance?.refs?.map((r) => r.label) ?? []);
              let first: string | null = null, plan: string | null = null;
              // The ids of what it makes come from his line and from what is being made, never from the order it was asked for in: the same line
              // answered again finds what it made, however the model lists it the second time.
              const times = new Map<string, number>();
              const seedOf = (c: ProposalContent) => { const k = slotOf(c), n = times.get(k) ?? 0; times.set(k, n + 1); return `${lineNow.current.id}:ai:${k}:${n}`; };
              const place = async (tool: ProposalTool, asked_: ProposalContent): Promise<Placed> => {
                const his = pasted ? null : asHis(asked_, { line: text, before: mineBefore, near, today: todayISO() }), content = his ?? asked_, own = !!his;
                // The same thing asked for twice in a few minutes is on his list once.
                const there = madeJustNow(await chat.list(), content, Date.now());
                if (there) return { state: "done", id: there.id, text: there.data.text, refs: there.data.provenance?.refs ?? [] };
                making.current++;
                try {
                  if (!first) { const p = await asks.place(content, { own, tool, seed: seedOf(content) }); if ("id" in p) first = p.id; return p; }
                  plan ??= await asks.together(outcomeOf(text), first, lineNow.current.id);
                  return await asks.add(plan, { content, own, tool }, seedOf(content));
                } finally { making.current--; }
              };
              const ask = (turns: ReturnType<typeof recentTurns>) => tools.run(turns, chatToolPrompt(contextToText(ctx), filedInstructions, !pasted && !chatter && (handoff || !looksLikeQuestion(asked) || asksForChange(asked))), { recordRead: reading, place, signal: stop.signal, asOf });
              // Too much to send at once: once more by itself and shorter, before he is told anything.
              const smaller = async (e: unknown, sent: number): Promise<Awaited<ReturnType<typeof ask>>> => {
                const room = FIT_STEPS.find((n) => n < sent);
                if (stop.signal.aborted || !tooLong(e) || !room) throw e;
                const less = fitForAI(text, room);
                fit.cut = fit.cut || less.cut;
                return ask(recentTurns([], less.text)).catch((again) => smaller(again, room));
              };
              const turn = await ask(recentTurns(await toSend(history), fit.text, HISTORY_TOOLS)).catch((e) => smaller(e, Math.min(fit.text.length + 1, FIT_TOOLS + 1)));
              setPrior({ question: asked });
              logAnswered("ai");
              // WHAT THE TURN ACTUALLY DID: what it asked for, and where each of those stands now (he may have tapped a card while the model was still
              // writing). What it says it did is shown only when all of it is so; otherwise those sentences come out, and the thread says where he
              // really stands. A turn that is about changing something is read strictly; one that only read the activity log is reporting earlier
              // work, which is true and is left alone.
              const now_ = await chat.list().catch(() => [] as ChatMessage[]);
              const cards = tallyOf(turn.outcomes, (id) => askOf(now_.find((m) => m.id === id))?.state);
              const strict = turn.outcomes.some((o) => (WRITE_TOOL_NAMES as readonly string[]).includes(o.call.name)) || asksForChange(text) || asksForChange(asked);
              const reportOnly = !strict && turn.outcomes.some((o) => o.call.name === "get_activity" && o.state === "ran");
              const said = reportOnly ? { text: turn.text, screened: false } : screenClaims(turn.text, cards, strict);
              if (turn.ended === "cap") {
                await say("jarvis", "That took more lookups than one question gets · Try asking it a narrower way", { kind: "error" });
              } else if (said.screened || (!turn.text && cards.opened > 0)) {
                // Something is left to say, or the cards' own lines already said it all. What the model kept is still its answer; the line
                // after it is the app's.
                const line = notDoneLine(cards);
                const kept = said.screened ? said.text : line ?? "";
                if (kept) {
                  const cited = kept === line ? [] : citedRefs(kept, turn.outcomes);
                  await say("jarvis", kept, { kind: kept === line ? "records" : "ai", ...(cited.length ? { refs: cited } : {}) });
                }
              } else if (!turn.text) {
                setRetryText(text);
                await say("jarvis", "I didn't get an answer back · Try again", { kind: "error" });
              } else {
                const cited = citedRefs(turn.text, turn.outcomes);
                await say("jarvis", turn.text, { kind: "ai", ...(cited.length ? { refs: cited } : {}) });
              }
              if (fit.cut) await say("jarvis", "I read the start and the end of that · The middle was too long", { kind: "records" });
              if (turn.cut) await say("jarvis", "That answer stopped short · Say go on for the rest", { kind: "records" });
              return;
            }
            // A request that died on the way is asked again before he is told anything (ai/again.ts).
            const turns = recentTurns(await toSend(history), fit.text);
            const raw = await stepAgain(() => ai.complete(
              // UP-MIND-04: the last six turns ride along, so "and what
              // about the week after" is a question rather than a fragment.
              // Capped hard: the proxy refuses an input over 32 KB
              // (api/ai.ts:61) and the context block below is already most
              // of one prompt.
              turns,
              chatSystemPrompt(contextToText(ctx), filedInstructions),
              { kind: "chat", background: false, reads: [], asOf, signal: stop.signal },
            ), stop.signal);
            setPrior({ question: asked });
            logAnswered("ai");
            await say("jarvis", raw.trim(), { kind: "ai" });
          } catch (e) {
            if (stop.signal.aborted) {
              setRetryText(text);
              await say("jarvis", ranOut ? "The AI took too long to answer · Try again" : "Stopped", { kind: ranOut ? "error" : "records" });
              return;
            }
            // 2026-10-24: this one sentence stood in for every way the AI can fail. Name the cause (credit, a spending limit, AI turned
            // off, a dropped connection); Try Again is offered only when a second try can actually help.
            const f = chatFailure(e);
            if (f.retryable) setRetryText(text);
            if (teamCanFix(e)) setHandText(f.text);
            await say("jarvis", text.length > 400 ? f.text + " · Your message is still here" : f.text, { kind: "error" });
          } finally {
            clearTimeout(limit);
            modelTook(say_?.id, Date.now() - askedAt);
            asking.current = false;
            setThinking(null);
          }
          return;
        }

        // ONE SHORT QUESTION FOR THE MISSING DETAIL (10/10 item 07). A meeting with a day and no clock could only be filed as a task
        // due that day or handed back unread. With no model to ask it, the app asks the one thing missing, and his answer finishes it.
        if (!ai.available && mine_ && mine_.kind === "task" && !mine_.confident && mine_.date && !mine_.start && !mine_.recurrence
            && /\b(?:coffee|lunch|dinner|breakfast|brunch|drinks|meeting|meet(?:ing)? with|appointment|appt|call with|session|practice|game|interview|party|flight|haircut|dentist|doctor|class|lesson)\b/i.test(mine_.title)) {
          await asks.question("What Time?", `${text.replace(/[.!?]+$/, "")} at `, { seed: seed(), lines: ["Nothing saved yet"] });
          return;
        }
        if (toolsOn && !ai.available && looksLikeEdit(asked)) {
          await saveLater(text, about);
          return;
        }
        // 4. Everything else is a capture: the Smart Paste pipeline, verbatim.
        // READ FIRST, WRITTEN AFTER (2026-12-22): every line is read whole, and what is saved is exactly what those readings say.
        const got = await readOnly(text), plan = got.plan;
        if (!plan.length) {
          // THE BRAIN CANNOT RUN: it is kept and brought back, and it is his to file by hand right now (the two on its own line).
          if (got.unread.length) { await saveLater(text, about); return; }
          await say("jarvis", got.note ?? "Nothing to save in that", { kind: "records" });
          return;
        }
        // SEVERAL THINGS HE SAID ARE SEVERAL JOBS (Dave, 26 December 2026): each its own line, its own permission and its own receipt, and one that
        // fails leaves the rest standing. Something he pasted is one thing he pasted, and one card.
        if (!pasted && plan.length > 1) await planOf(text, plan.map((p) => ({ content: { kind: "save", plan: [p], names: got.names }, own: true })));
        else await put({ kind: "save", plan, names: got.names }, { own: true });
        // J-01: some lines of a paste were read and some could not be; the ones that could not were not saved, and the thread says so.
        if (got.unread.length) await say("jarvis", `Not saved · I couldn't read ${got.unread.length === 1 ? "one line" : "more than one line"} without the AI`, { kind: "records" });
      } catch {
        // The bubble is in the thread; what failed is reading the records
        // behind the reply (listTasks, the snapshot, a reply's own write).
        // Silence here read as "JARVIS ignored me", so it says so instead.
        spoke.current = true;
        showToast({ error: true, message: "Couldn't reach your records · Try again" });
      } finally {
        // NEVER SILENCE. Whatever lane a line went down, it ends in words or a card.
        if (turn.current === mine && !spoke.current && (await chat.list().catch(() => [])).at(-1)?.data.role === "user") {
          setRetryText(text);
          await say("jarvis", "I don't have an answer for that yet · Nothing was changed", { kind: "records" }).catch(() => {});
        }
      }
    } finally {
      clearTimeout(clock);
      if (turn.current === mine) { asking.current = false; setBusy(false); }
      // Whatever this turn did not file goes to its line.
      if (say_?.files.length) { releaseOwed(say_.id); payUp.current(); }
    }
  };
  const sendRef = useRef(send);
  sendRef.current = send;
  // One he picked that stands for words is answered like a line of his, once nothing else is being answered.
  useEffect(() => { if (!busy && picked) { setPicked(null); void sendRef.current(picked.words, undefined, { pin: picked.key }); } }, [busy, picked]);
  // One at a time, in the order he sent them.
  const next = said_.find((x) => x.state === "next");
  useEffect(() => { if (!busy && !picked && next) void sendRef.current(undefined, next); }, [busy, !!picked, next?.id]);
  // Not saved: the words and files go back in the box, where the arrow is the retry. If he has started on something else, the line waits in the thread.
  const [back, setBack] = useState<"words" | "file" | null>(null);
  useEffect(() => {
    const s = said_.find((x) => x.state === "failed");
    if (s && box.current?.give({ text: s.text, files: s.files, pasted: s.pasted, was: { id: s.id, text: s.text, files: s.files.map((f) => f.id), to: null } })) { saidIt(boxKey, s.id); setBack(s.text ? "words" : "file"); }
  }, [said_, boxKey]);
  // The app was closed while a line was being saved. It is in the conversation already, or it is saved now under the same id, which is the same line however
  // often it is done; its picture is owed to it. It is not run again by itself.
  useEffect(() => {
    for (const s of saying(boxKey).filter((x) => x.state === "again")) {
      setSaying(boxKey, s.id, "saving");
      void (async () => {
        const files = s.files.map((f) => ({ name: f.name, mime: f.mime, held: f.id }));
        if (!(await chat.list().catch(() => [])).some((m) => m.id === s.id)) await chat.append({ role: "user", text: s.text || files.map((f) => f.name).join(", "), ...(files.length ? { files } : {}) }, s.id);
        if (files.length) owe(boxKey, s.id, s.files);
        savedIt(boxKey, s.id);
        payUp.current();
        if ((await reload()).at(-1)?.id === s.id && s.text) setRetryText(s.text);
      })().catch(() => setSaying(boxKey, s.id, "failed"));
    }
  }, [boxKey]);

  // A picture still owed to its line goes up now, once a line is saved, when he comes back to the app or is online again, and every so often until it is there
  // (box/owed.ts).
  const payUp = useRef(() => {});
  const payLater = useRef<ReturnType<typeof setTimeout> | null>(null), here = useRef(true);
  payUp.current = () => {
    if (payLater.current) { clearTimeout(payLater.current); payLater.current = null; }
    if (!fileStore || !owes(boxKey) || document.visibilityState !== "visible") return;
    void payOwed(boxKey, fileStore, chat).then((any) => {
      if (liveOwner.current !== owner || !here.current) return;
      if (owes(boxKey) && !payLater.current) payLater.current = setTimeout(() => payUp.current(), OWED_AGAIN_MS);
      if (any) return reload();
    }).catch(() => {});
  };
  useEffect(() => {
    here.current = true;
    const go = () => payUp.current();
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", go);
    return () => { here.current = false; window.removeEventListener("online", go); document.removeEventListener("visibilitychange", go); if (payLater.current) clearTimeout(payLater.current); };
  }, []);
  useEffect(() => { payUp.current(); }, [boxKey, fileStore, said_.length]);

  // ---- FILES (UP-PLAT-08, 2026-09-06) ----

  // The one vision call, and only when the deterministic router could not
  // decide. No pin: this rides the MASTER level, so a person at On Request
  // who just tapped the clip is asking, and a person at Off never spends a
  // cent here. An unreadable answer is a note, which loses nothing.
  const askWhere = async (file: File, said: string): Promise<FileDestination> => {
    if (!ai.available || effectiveLevel(getAIControl()) === "off") return "note";
    if (isPdf(file.type, file.name)) return "note"; // the proxy takes images, not PDFs
    try {
      const img = await encodeImageForVision(file);
      const raw = await ai.complete(
        [buildVisionMessage(ROUTE_PROMPT + (said ? `\nThe person said: ${said}` : ""), img.data, img.mediaType)],
        undefined,
        { kind: "file_route", background: false, reads: [] },
      );
      return parseRouteAnswer(raw) ?? "note";
    } catch {
      return "note";
    }
  };

  // Money and Notes are writes this screen can make itself. Schedule and Gym
  // are review flows that already exist, so the file is handed to them and
  // nothing is written until the person has approved what was read.
  // Audit 2026-09-11 item 7 (fixed 2026-09-13, chat/refile.ts): every
  // delivery hands back the way to take itself back, so a refile can move
  // the file rather than copy it.
  // 2026-10-05: stored WITH the file it undoes. A delivery that threw, or a
  // pick made mid-attach, left the previous file's Undo in state while
  // lastFile moved on, so Move to on the new file deleted the old file's
  // filing silently. refile only uses an Undo whose file is lastFile.
  const [lastUndo, setLastUndo] = useState<{ file: File; undo: Undo } | null>(null);

  const fileToMoney = async (file: File, why: string): Promise<Undo | null> => {
    if (!filesSvc || !fileStore) { await say("jarvis", "Files need a signed-in account", { kind: "records" }); return null; }
    const rowId = await filesSvc.create({
      name: file.name, path: "", mime: file.type, bytes: file.size, scope: "money", addedAt: todayISO(),
    });
    try {
      const stored = await fileStore.upload(rowId, file);
      await filesSvc.update(rowId, { path: stored.path, name: stored.name, mime: stored.mime, bytes: stored.bytes });
    } catch (e) {
      await filesSvc.remove(rowId).catch(() => undefined);
      throw e;
    }
    await say("jarvis", `Filed to Money as a receipt · ${why}`, {
      kind: "action",
      refs: [{ kind: "file", id: rowId, label: file.name }],
    });
    // 2026-10-04: the result of the delete was thrown away, so a delete that
    // failed (attemptWrite had already said so) was followed at once by
    // "Receipt removed", which replaced the failure and was not true. The
    // stored file went too, leaving a receipt row pointing at nothing. Both
    // now wait on the row actually being gone.
    const takeBack = async (): Promise<boolean> => {
      const row = await filesSvc.get(rowId);
      const gone = await attemptWrite(() => filesSvc.remove(rowId));
      if (gone && row?.data.path) void fileStore.remove([row.data.path]);
      return gone;
    };
    const remove: Undo = async () => { await takeBack(); };
    showToast({
      message: "Filed to Money",
      actionLabel: "Undo",
      onAction: async () => {
        if (await takeBack()) showToast({ message: "Receipt removed" });
      },
    });
    return remove;
  };

  const fileToNote = async (file: File, why: string): Promise<Undo | null> => {
    if (!fileStore) { await say("jarvis", "Files need a signed-in account", { kind: "records" }); return null; }
    // Born unfiled, same rule every other note creation follows.
    const noteId = await notes.createNote(fileStem(file.name), "");
    if (!noteId) throw new Error("Couldn't make a note for that file.");
    try {
      const stored = await fileStore.upload(noteId, file);
      await notes.addBlock(noteId, {
        type: stored.mime.startsWith("image/") ? "photo" : "file",
        name: stored.name, size: sizeLabel(stored.bytes), path: stored.path, mime: stored.mime,
      });
    } catch (e) {
      await notes.deleteNote(noteId).catch(() => undefined);
      throw e;
    }
    await say("jarvis", `Attached to a new note · ${why}`, {
      kind: "action",
      refs: [{ kind: "note", id: noteId, label: fileStem(file.name) }],
    });
    // 2026-10-04: same as the receipt above: "Note removed" and the attached
    // files going are earned by the note being gone, not by the tap.
    const takeBack = async (): Promise<boolean> => {
      const gone = await attemptWrite(() => notes.deleteNote(noteId));
      if (gone) void fileStore.removeAll(noteId);
      return gone;
    };
    const remove: Undo = async () => { await takeBack(); };
    showToast({
      message: "Saved to Notes",
      actionLabel: "Undo",
      onAction: async () => {
        if (await takeBack()) showToast({ message: "Note removed" });
      },
    });
    return remove;
  };

  const deliver = async (file: File, to: FileDestination, why: string): Promise<Undo | null> => {
    setLastTo(to);
    if (to === "schedule" || to === "gym") {
      setPending({ to, file });
      await say("jarvis", `Reading it as a ${to === "schedule" ? "schedule" : "workout"} · ${why}`, { kind: "records" });
      return null;
    }
    if (to === "money") return fileToMoney(file, why);
    return fileToNote(file, why);
  };

  /** One question about one picture, answered from the picture. It changes nothing. */
  const lookAt = async (file: File, asked: string, before: ChatMessage[], n: string) => {
    const stop = new AbortController();
    setThinking(stop);
    let ranOut = false;
    const limit = setTimeout(() => { ranOut = true; stop.abort(); }, ASK_MS);
    try {
      const img = await encodeImageForVision(file), asOf = readsStamp();
      const raw = await ai.complete([...recentTurns(await toSend(before), "").filter((m) => m.content), buildVisionMessage(LOOK_PROMPT + asked, img.data, img.mediaType)], contextToText(await gather(undefined, { message: asked.slice(0, 2000) })), { kind: "chat_picture", reads: [], asOf, signal: stop.signal });
      const read = screenClaims(raw, { opened: 0, waiting: 0, made: 0 }, true).text.trim();
      if (!read) throw new Error("");
      logAnswered("ai");
      await say("jarvis", n + read, { kind: "ai" });
    } catch (e) {
      if (stop.signal.aborted && !ranOut) { await say("jarvis", "Stopped", { kind: "records" }); return; }
      const f = chatFailure(e);
      if (!ranOut && teamCanFix(e)) setHandText(f.text);
      await say("jarvis", ranOut ? "That took too long · The picture is still here" : f.text, { kind: "error" });
    } finally { clearTimeout(limit); setThinking(null); }
  };
  // WHAT HE SENT WITH HIS WORDS (23 December 2026: it was filed the moment it was picked, and the words stayed behind in the box). A question about a picture
  // is answered from the picture. Anything his words or its name place is filed there, and a file with neither is read once to see where it belongs.
  const withFiles = async (s: Saying, history: ChatMessage[]) => {
    asking.current = true;
    const files: File[] = [], boxed = new Map<File, BoxFile>();
    for (const f of s.files) { const got = await fileOf(f); if (got) { files.push(got); boxed.set(got, f); } }
    if (files.length < s.files.length) await say("jarvis", "One of those files isn’t on this phone any more · Attach it again", { kind: "error" });
    if (!files.length) return;
    // The picture stays in the conversation.
    const seen = files.every((f) => f.type.startsWith("image/")) && ai.available && effectiveLevel(getAIControl()) !== "off";
    const placed = routeFile({ name: files[0]!.name, mime: files[0]!.type, text: s.text });
    if (s.text && seen && (looksLikeQuestion(s.text) || !placed)) {
      // The picture he asked about stays in the conversation. A filed one is kept where it was filed, and its receipt says where.
      releaseOwed(s.id);
      payUp.current();
      for (const [i, f] of files.entries()) await lookAt(f, s.text, history.slice(0, -1), files.length > 1 ? `Picture ${i + 1} of ${files.length} · ` : "");
      setLastFile(files[0]!); setLastTo(null); setLastUndo(null);
      return;
    }
    const notFiled: BoxFile[] = [];
    // Move to is offered once the file is where it was going: tapped before that, there was nothing yet to take back, and it was filed in both places.
    setAttaching(true);
    for (const file of files) {
      setLastFile(file);
      try {
        const decided = routeFile({ name: file.name, mime: file.type, text: s.text });
        const undo = await deliver(file, decided?.to ?? await askWhere(file, s.text), decided?.why ?? "Read from the file itself");
        // Held in an object with its file: setState calls a bare function.
        setLastUndo(undo ? { file, undo } : null);
        const f = boxed.get(file);
        if (f) settleOwed(boxKey, s.id, f.id);
      } catch (e) {
        const f = boxed.get(file);
        if (f) { notFiled.push(f); settleOwed(boxKey, s.id, f.id); }
        await say("jarvis", e instanceof Error && e.message ? e.message : "Couldn't save that file", { kind: "error" });
      }
    }
    setAttaching(false);
    // What was filed is let go of here. What was not is his again, with the words it came with: it was dropped from the phone, and he had to find it again.
    s.files.forEach((f) => { if (!notFiled.includes(f)) dropFile(f.id); });
    if (notFiled.length) cameBack(boxKey, { text: s.text, files: notFiled });
  };

  // Refile: the same file, somewhere else, without picking it again. Only
  // offered on the last receipt, because that is the one the person is
  // looking at, and only while the file is still in hand.
  const [lastFile, setLastFile] = useState<File | null>(null);
  // Where it went last, so the refile chips never offer the place it is
  // already in.
  const [lastTo, setLastTo] = useState<FileDestination | null>(null);
  const refile = async (to: FileDestination) => {
    if (!lastFile || attaching) return;
    setAttaching(true);
    try {
      // The new place first, then the old filing comes back; a delivery
      // that fails leaves the file where it was.
      const prev = lastUndo && lastUndo.file === lastFile ? lastUndo.undo : null;
      const undo = await refileWith(() => deliver(lastFile, to, "You moved it here"), prev);
      setLastUndo(undo ? { file: lastFile, undo } : null);
    } catch (e) {
      await say("jarvis", e instanceof Error && e.message ? e.message : "Couldn't save that file", { kind: "records" });
    } finally {
      setAttaching(false);
    }
  };

  // UP-MIND-02 (2026-09-05): every record an answer used has been stored on
  // the bubble since Chat shipped (types.ts ChatProvenance.refs) and nothing
  // ever rendered them, so "when is the dentist" answered with a date and
  // left the user to go and find the event themselves.
  // i · The hold card's status check: read the record and compare it with what the change meant to do. Reading only.
  const checkHold = async (m: ChatMessage): Promise<HoldVerdict> => {
    const h = m.data.provenance?.hold;
    if (!h) return "unknown";
    if (h.taskId) {
      const t = await tasksSvc.task(h.taskId);
      if (!t) return "unknown";
      const ok = (h.done === undefined || !!t.done === h.done) && (h.due === undefined || (t.due ?? null) === h.due) && (h.text === undefined || t.text === h.text);
      return ok ? "confirmed" : "unknown";
    }
    if (h.text) {
      const list = await tasksSvc.listTasks();
      // Confirmed only if there are MORE tasks with these words than when the hold began: an older one with the same words proves nothing.
      return list.filter((t) => t.data.text === h.text).length > (h.had ?? 0) ? "confirmed" : "unknown";
    }
    return "unknown";
  };

  // The composer stands in the shell's own footer, under the way home, where the talk bar stands on every other page. No shell (a test), no
  // host: it is drawn at the foot of the screen.
  const [dock, setDock] = useState<HTMLElement | null>(() => document.getElementById("chat-dock-host"));
  useLayoutEffect(() => { setDock(document.getElementById("chat-dock-host")); }, []);
  const lastAnswer = [...shownOf(msgs, main)].reverse().find((m) => m.data.role === "jarvis" && m.data.text.trim())?.data.text;
  const refsOf = (m: ChatMessage) => (m.data.role === "jarvis" ? m.data.provenance?.refs ?? [] : []);

  const provLine = (m: ChatMessage): string | null => {
    const p = m.data.provenance;
    if (!p) return null;
    // One grey per row (Alfred 2026-10-04, "From your records" as a second grey line): the answer is the content. A
    // records answer says nothing the bubble does not already, so it draws no line. Only an AI answer carries meaning
    // (it may be wrong), so only it keeps one, and the star leads it.
    if (p.kind === "ai") return "From Your Data + AI";
    // SHELL-F-26 (2026-09-05): this said "Done · Undo on the toast" under
    // every stored action bubble, including yesterday's, and a toast lives
    // five seconds. The Undo is real (S4-Q23 wired it) but it is on the
    // toast, not on the bubble, so the bubble stops promising it.
    // A receipt that already opens with the word ("Done: Call the Plumber") says it once; the green line is for the receipts
    // that do not ("Saved Marco to the Gym"), where it is the done state and not a repeat.
    // HOW FAR IT GOT (10/10 item 10). "Done" is only for a change read back from his records.
    if (p.kind === "action" && p.proof?.state === "queued") return "On This Phone · Goes Up When You’re Back Online";
    if (p.kind === "action" && p.proof?.state === "uncertain") return "Not Confirmed · Check It Before You Try Again";
    if (p.kind === "action") return /^done\b/i.test(m.data.text.trim()) ? null : "Done";
    return null;
  };

  // The main conversation reads forward from today: what was said before folds into one line.
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  // Something still waiting on him, or still being done, stands in today whenever it was asked.
  const going = (m: ChatMessage): boolean => {
    const a = askOf(m);
    if (a?.plan) return false;
    return (isOpen(a) && !a.quiet) || (!!m.data.provenance?.plan && jobsOf(msgs, m.id).some((j) => j.ask.state === "open" || j.ask.state === "queued" || j.ask.state === "running"));
  };
  const isEarlier = (m: ChatMessage) => main && Date.parse(m.data.ts) < dayStart.getTime() && !going(m);
  const earlier = msgs.filter(isEarlier);
  const shown = main ? msgs.filter((m) => !isEarlier(m)) : msgs;
  // The newest answer wears its actions. Try Again is there only for the AI's own words: a receipt or an answer read from his records
  // would come out the same, and asking twice for a change could make it twice.
  const newestAnswer = shown.at(-1)?.data.role === "jarvis" ? shown.at(-1) : undefined;
  const askedBefore = newestAnswer?.data.provenance?.kind === "ai" ? [...shown].reverse().find((m) => m.data.role === "user")?.data.text ?? null : null;
  // A KEY REDRAWS THE BOX, NEVER THE THREAD: the lines are kept as drawn until the conversation itself changes. What a line can do is read from
  // `now`, so a kept line never acts on an old page.
  const now = useRef({ send, openMessageFiling, checkHold, onOpen, putInBox, tap, fileByHand });
  now.current = { send, openMessageFiling, checkHold, onOpen, putInBox, tap, fileByHand };
  const onSend = useCallback((m: Sent) => now.current.tap(m), []);
  const onStop = useCallback(() => thinking?.abort(), [thinking]);
  const hold = useCallback((m: ChatMessage) => now.current.checkHold(m), []);
  const row = (m: ChatMessage, acts?: readonly LineAct[]) => (
    <ChatMessageRow
      key={m.id}
      m={m}
      {...(acts?.length ? { acts } : {})}
      prov={provLine(m)}
      refs={refsOf(m)}
      {...(onOpen ? { onOpen: (k: string, id: string) => now.current.onOpen?.(k, id) } : {})}
      {...(brainMemory ? { onFile: (x: ChatMessage) => now.current.openMessageFiling(x) } : {})}
      {...(m.data.role === "user" ? { onEdit: (x: ChatMessage) => now.current.putInBox(x.data.text) } : {})}
      {...(m.id === newestAnswer?.id && !busy ? { onAgain: askedBefore ? () => void now.current.send(askedBefore) : null } : {})}
      holdCheck={hold}
    />
  );
  const today = dayStart.getTime();
  const byId = new Map(msgs.map((m) => [m.id, m]));
  /** Kept for when the AI is back, and still his to file by hand: the two ways stand on its own line. */
  const later = new Set(laterOpen(msgs).map((l) => l.id));
  // ONE LINE OF THE CONVERSATION, WHATEVER IT IS: words, a card in any of its states, or a plan with its jobs in it (AskLine.tsx).
  const lineOf = (m: ChatMessage): ReactNode => {
    if (held.has(m.id)) return null;
    const a = askOf(m), plan = m.data.provenance?.plan;
    if (plan) return <PlanLine key={m.id} m={m} plan={plan} jobs={jobsOf(msgs, m.id).filter((j) => !held.has(j.id))} openId={openId} now={at} on={on} line={row} find={(id) => byId.get(id)} />;
    if (a?.plan && byId.has(a.plan.id)) return null;
    if (a) return <AskLine key={m.id} m={m} a={a} open={openId === m.id} now={at} on={on} line={row} />;
    return row(m, later.has(m.id) ? keepAs("").map((o) => ({ label: o.label, onTap: () => void now.current.fileByHand(m, o.key as "task" | "note") })) : undefined);
  };
   
  const lines = useMemo(() => shown.map(lineOf), [msgs, today, busy, main, openId, held, on, !!onOpen, !!brainMemory]);
   
  const earlierLines = useMemo(() => (past ? earlier.map(lineOf) : null), [past, msgs, today, busy, openId, held, on, !!onOpen, !!brainMemory]);

  return (
    <>
    {earlier.length > 0 && <div className="ruled chat-ruled chat-earlier">
      <button type="button" className="chat-earlier-door" aria-expanded={past} onClick={() => setPast(!past)}>{past ? "Hide Earlier Conversation" : "Earlier Conversation"}</button>
      {past && <div className="chat-thread">{earlierLines}</div>}
    </div>}
    <div className={"screen ruled chat-ruled" + (main ? " chat-main" : "")}>
      {toolsOn && panel === "tools" && <ToolPanel store={tools.store} history={() => setPanel("history")} close={() => setPanel(null)} />}
      {toolsOn && panel === "history" && <OptionsSheet title="Recent Receipts" onClose={() => setPanel(null)}
        rows={[
          ...handled(msgs, false).text.split("\n").map((label, i) => ({ key: String(i), icon: "check" as const, label })),
          ...msgs.filter(m => m.data.provenance?.inverse && Date.now() - Date.parse(m.data.ts) < 7 * 86400000 &&
            !msgs.some(a => a.data.provenance?.operation?.state === "undone" && a.data.provenance.operation.id === m.data.provenance?.operation?.id))
            .reverse().map(m => ({ key: "undo" + m.id, icon: "redo" as const, label: "Undo · " + m.data.text, onClick: () => void reverseReceipt(m) })),
          ...msgs.filter(m => canUndo(askOf(m), Date.now())).reverse().map(m => ({ key: "undo" + m.id, icon: "redo" as const, label: "Undo · " + m.data.text.split("\n")[0], onClick: () => { setPanel(null); on.undo(m); } })),
          ...msgs.filter(m => m.data.reads?.length).slice(-5).reverse().map(m => ({ key: m.id, icon: "read" as const, label: "Read · " + m.data.reads!.join(", ").replaceAll("_", " "), value: new Date(m.data.ts).toLocaleDateString() })),
        ]} />}
      {/* The shell's own bar names the conversation, so only a chat drawn without one (a separate chat's tools stay with it) has a head. */}
      {thread === undefined ? <PageHeader title="Chat" headActions={toolsOn && <button type="button" className="nav-action-text" onClick={() => setPanel("tools")}>Chat Tools</button>} hero={<div className="pagehead-title">HAiGEN</div>} />
        : thread && <div className="core-tools chat-thread-tools">
          {toolsOn && <CoreDoor mark={lineMark("ai")} onClick={() => setPanel("tools")}>Chat Tools</CoreDoor>}
          {msgs.length > 0 && onDeleteThread && <CoreDoor mark={lineMark("trash")} onClick={() => setDeleting(true)}>Delete This Chat</CoreDoor>}
        </div>}
      {record && goTo && <RecordDoor open={record} onEdit={(r) => goTo(r.kind === "job" ? "room" : r.kind, r.id)} onClose={() => setRecord(null)} readJobs={readJobs} />}
      {deleting && onDeleteThread && <OptionsSheet title="Delete This Chat?" onClose={() => setDeleting(false)} rows={[
        { key: "delete", icon: "trash", label: "Delete Every Message in It", onClick: () => { setDeleting(false); onDeleteThread(); } },
        { key: "keep", icon: "back", label: "Keep It", onClick: () => setDeleting(false) },
      ]} />}
      <div className="chat-thread">
        {/* The coach's own first screen: four questions it can answer, which fill the box rather than send. Every other empty chat starts with
            the three questions above the box, further down. */}
        {shown.length === 0 && coach && (
          <div className="empty-state empty-compact chat-empty">
            <div className="empty-icon"><KindGlyph kind="gym" /></div>
            <div className="empty-title">Ask About Your Training</div>
            <div className="empty-sub">Answers Come From Your Own Log</div>
            <div className="chat-starter-list">
              {["How was my last workout?", "What's next?", "Am I stuck on anything?", "How was my week?"].map((q) => (
                <button type="button" className="chip chat-starter" key={q} onClick={() => putInBox(q)}>{titleCase(q)}</button>
              ))}
            </div>
          </div>
        )}
        {lines}
        {/* UP-PLAT-08: refile chips, Smart Paste's anatomy applied to bytes.
            Only on the file still in hand, and only the three places it did
            NOT go: a chip that files it where it already is does nothing and
            says it did something. */}
        {lastFile && !attaching && !pending && (
          <div className="chip-row">
            {(["money", "schedule", "gym", "note"] as FileDestination[])
              .filter((d) => d !== lastTo)
              .map((d) => (
                <div className="chip" role="button" tabIndex={0} key={d} onClick={() => void refile(d)}>
                  {lastTo ? "Move to" : "Save to"} {DESTINATION_LABEL[d]}
                </div>
              ))}
          </div>
        )}
        {/* SAVED FOR LATER, BROUGHT BACK (10/10 item 11): the oldest waiting line, with the day it meant. A day that has passed is never acted on. */}
        {(() => {
          const waiting = !busy && !openId && !capturing ? laterOpen(msgs) : [], w = ai.available ? waiting[0] : waiting.find((l) => l.later.aside);
          if (!w) return null;
          const r = readLater(w.later, todayISO(), hhmm());
          return <AskCard name="Saved for Later" lines={laterLines(w.later, r)} yes={r.stale ? "Say It Again" : "Do It Now"} no="Drop It"
            onYes={() => void answerLater(w.id, w.later.text, r.run, r.stale ? "box" : "do", !!w.later.aside)} onNo={() => void answerLater(w.id, w.later.text, null, "drop")} />;
        })()}
        {/* While the model looks things up, one honest line of what is being looked at. Not stored: it is gone when the answer lands. */}
        {(tools.working || thinking || (slow && !openId)) && (
          <div className="chat-bubble chat-jarvis chat-thinking" role="status" aria-live="polite"><div className="chat-text">{tools.working ?? (thinking ? "Thinking" : "Looking")}…</div></div>
        )}
        {/* 2026-10-24: Try Again only after a failure that asking again can fix: a button that cannot work would be the old "Try again"
            lying in a new place. 26 December 2026 ("Just don't give me problems without solutions all day"): a failure only the team can
            mend (the account out of credit, a refused key) carries Hand It to the Team instead of nothing. His own limit and his own
            switch carry neither: their words say where they are moved. */}
        {(retryText || (handText && canHandOff())) && !busy && (
          <div className="chip-row chat-refs">
            {retryText && <button type="button" className="chip chip-act" onClick={() => void send(retryText)}>Try Again</button>}
            {handText && canHandOff() && <button type="button" className="chip chip-act" onClick={() => { const w = handText; void handOff(w, "The Conversation").then((ok) => { if (ok) setHandText(null); }); }}>{HAND_OFF}</button>}
          </div>
        )}
        {/* UP-MIND-22: the draft, and the tap that opens it. The words are
            on screen before anything can be sent, and Chat itself never
            sends: this button opens the composer, where Send lives. */}
        {emailDraft && onCompose && (
          <div className="chip-row chat-refs">
            <button type="button" className="chip chip-act" onClick={() => { setEmailDraft(null); onCompose(); }}>
              Open in Email
            </button>
            <button type="button" className="chip" onClick={() => setEmailDraft(null)}>Discard</button>
          </div>
        )}
        {clash.length > 1 && !busy && onOpen && <div className="chat-clash">
          <p>You’ve decided this two ways · Both stand until you change one</p>
          {clash.map((d) => <button type="button" key={d.id} className="hg-line" onClick={() => onOpen("decision", d.id)}><KindGlyph kind="decision" /><span className="hg-line-words"><span>{d.label}</span></span></button>)}
        </div>}
        {/* Said while an answer was on the way, or not saved yet. */}
        {said_.filter((x) => (x.state === "next" && (busy || x !== next)) || x.state === "failed").map((x) => <div key={x.id} className="chat-row chat-row-user chat-row-wait" data-state={x.state}>
          <div className="chat-bubble chat-user"><div className="chat-text">{[x.text, ...x.files.map((f) => f.name)].filter(Boolean).join("\n")}</div></div>
          <div className="chat-wait-line"><span className={x.state === "failed" ? "fact warn" : "fact"}>{x.state === "failed" ? "Not Sent" : "Next"}</span>
            {x.state === "failed" && <button type="button" className="chip chip-act" onClick={() => setSaying(boxKey, x.id, "next")}>Try Again</button>}
            <button type="button" className="chip" onClick={() => { saidIt(boxKey, x.id); x.files.forEach((f) => dropFile(f.id)); }}>{x.state === "failed" ? "Discard" : "Take Back"}</button></div>
        </div>)}
        {/* ONE EMPTY CHAT (24 December 2026): the main conversation and a new chat start the same way, three whole questions just above the box
            where his thumb is. A new chat had a page of its own with "Complete…" and "Move… to Tomorrow", which read like unfinished
            sentences. They fill the box rather than send, as they always did. */}
        {shown.length === 0 && !coach && !busy && (
          <div className="core-tools draft-examples">
            {/* A person who has told HAiGEN nothing is asked for one thing; the questions below answer nothing for an account that holds nothing. */}
            {main && newHere ? <div className="chat-row chat-row-jarvis"><div className="chat-bubble chat-jarvis"><div className="chat-text">{FIRST_WIN_ASK}</div></div></div>
              : [["What’s on today?"], ["What’s late?"], ["Find a note", "Find my notes about "]].map(([label, words = label!]) =>
                <button key={label} type="button" className="core-door" onMouseDown={(e) => e.preventDefault()} onClick={() => putInBox(words)}>{label}</button>)}
          </div>
        )}
        <div ref={endRef} />
      </div>
      {/* BRAIN "LOG IT": remember mode (Philosophy, Value, Fact), the words as
          said, linked to the message. Not gated on the service here: the
          entry point already is, and the sheet itself closes with a plain
          toast if the service goes away while it is open. */}
      {filingTarget && (
        <FilingSheet
          key={`chat:${filingTarget.id}`}
          mode="remember"
          initialText={chatFilingText(filingTarget.data.role, filingTarget.data.text)}
          source="manual-chat"
          linkedItemIds={[filingTarget.id]}
          onClose={() => setFilingTarget(null)}
        />
      )}
      {textTo && (
        <MessageDraftSheet
          person={textTo.person}
          ai={ai}
          {...(textTo.about ? { about: textTo.about } : {})}
          voice={textVoice}
          onClose={() => setTextTo(null)}
        />
      )}
      {((bar: ReactNode) => dock ? createPortal(bar, dock) : bar)(<div className="ruled chat-dock">
      {(fresh || (away && shown.length > 0)) && <div className="chat-jump"><button type="button" className="chip" onClick={toFoot}>{fresh ? "New Answer" : "Latest"}<ArrowDown className="ic" /></button></div>}
      {/* His words are the answer to this, until he sends them or closes it. */}
      {answering && <div className="chat-about">
        <span className="chat-about-name"><KindGlyph kind="insight" /><span className="chat-about-words">Answering · {answering.title}</span></span>
        <button type="button" className="shell-btn" aria-label="Stop Answering" onClick={() => setAnswering(null)}><XClose className="ic" /></button>
      </div>}
      {about && <div className="chat-about">
        <button type="button" className="chat-about-name" onClick={() => onOpen?.(about.kind, about.id)}><KindGlyph kind={kindOf(about.kind)} /><span className="chat-about-words">About {about.label}</span></button>
        <button type="button" className="shell-btn" aria-label={`Stop Asking About ${about.label}`} onClick={clearAbout}><XClose className="ic" /></button>
      </div>}
      {/* M035: it reads HAiGEN's last answer aloud, and is there only when there is one to read. */}
      <ChatBox key={boxKey} ref={box} boxKey={boxKey} label="Message HAiGEN" placeholder={main && !shown.length ? (newHere ? FIRST_WIN_HINT : "Tell HAiGEN what you need…") : coach ? "Ask Your Coach" : "Ask, Tell or Paste"} onSend={onSend} shortHint={main && !shown.length ? (newHere ? FIRST_WIN_HINT_SHORT : "Tell HAiGEN…") : undefined}
        note={back ? { id: "back", text: back === "words" ? "Not Sent · Your Words Are in the Box" : "Not Sent · Your File Is in the Box", onAway: () => setBack(null) } : null}
        onStop={thinking ? onStop : undefined} aside={canSpeak() && lastAnswer ? <button type="button" className="chat-attach chat-speak" aria-label={reading ? "Stop Reading" : "Read the Answer Aloud"} aria-pressed={reading}
          onClick={() => { if (reading) { stopSpeaking(); setReading(false); } else { setReading(true); speak(lastAnswer, () => setReading(false)); } }}>{reading ? <XClose className="ic" /> : <Volume2 className="ic" />}</button> : null} />
      </div>)}
      {/* UP-PLAT-08: the two distillation flows the app already has, handed
          the file the person attached. Nothing is written until they have
          seen what was read and approved it, which is these screens' whole
          reason for existing; Chat only decided which one to open. */}
      {pending?.to === "schedule" && (
        <ScheduleUploadFlow
          ai={ai}
          svc={schedule}
          categories={sheetCats}
          existingEvents={allEvents}
          initialFile={pending.file}
          backLabel="Chat"
          onDone={async ({ createdCount, updatedCount, undo }) => {
            setPending(null);
            const parts: string[] = [];
            if (createdCount) parts.push(`${createdCount} added`);
            if (updatedCount) parts.push(`${updatedCount} updated`);
            await say("jarvis", parts.length ? `Schedule read · ${parts.join(", ")}` : "Nothing to add from that", { kind: "action" });
            if (parts.length) showToast({ message: parts.join(", "), actionLabel: "Undo", onAction: async () => { await undo(); } });
          }}
          onCancel={() => { setPending(null); void say("jarvis", "Left it alone", { kind: "records" }); }}
        />
      )}
      {pending?.to === "gym" && (
        <GymUploadFlow
          ai={ai}
          initialFile={pending.file}
          onSave={async (program) => {
            setPending(null);
            if (!gymSvc) { await say("jarvis", "The gym needs a signed-in account", { kind: "records" }); return; }
            // The receipt fires only after the write resolved, never before.
            if (!(await attemptWrite(() => gymSvc.createProgram(program)))) return;
            await say("jarvis", `Saved ${program.name} to the gym`, { kind: "action" });
          }}
          onCancel={() => { setPending(null); void say("jarvis", "Left it alone", { kind: "records" }); }}
        />
      )}
    </div>
    </>
  );
}
