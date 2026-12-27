import { holdReload } from "../shared/reloadWhenSafe";
import { isProviderError } from "../ai/providerFailure";
import { KindGlyph, kindOf } from "../shared/anatomy";
import { dayAskAnswer, deleteCard, fitForAI, FIT_PLAIN, FIT_STEPS, FIT_TOOLS, nextAskAnswer, readClock, readDayAsk, readDueAsk, readDelete, readErrand, readNeverMind, readNextAsk, readNonsense, readUndo, tasksToDelete, type DeleteAsk } from "./readLine";
import { understand, exactTask } from "./understand";
import { undoRecord } from "./record";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, useMemo } from "react";
import { createPortal } from "react-dom";
import { refileWith, type Undo } from "./refile";
import PageHeader, { BarAction } from "../shared/PageHeader";
import { ArrowDown, CornerUpLeft, Mic, Sparkles, Volume2, X as XClose } from "../shared/icons";
import { bus } from "../events";
import { RecordDoor, type JobProof } from "../core/recordViews";
import { continuityOverview } from "../hub/hubClient";
import { STAGE_WORDS } from "../hub/stages";
import { readOwes, owesAnswer, readCommitment } from "./commitments";
import { readRule, readRevoke, readWhy, ruleAnswer, whyAnswer, lastRuleIn, revokePreview } from "./rules";
import { useLearnedList } from "./useLearnedList";
import { weekdayShortDate } from "../shared/dateFormat";
import type { RecordRef } from "../core/RecordSheet";
import { clearAbout, readAbout, useAboutRecord } from "./aboutRecord";
import ConversationTools from "./ConversationTools";
import { jumpToMessage, openChatTool } from "./chatTools";
import { clearReply, replyForModel, takeReply, useReply } from "./replyTo";
import { COACH_THREAD } from "./coachThread";
import { COACH_PRIVATE, COACH_UNREAD, coachInstructions, coachScene } from "../gym/coach";
import { healthIsPrivate } from "../categories/privateAreas";
import { recordRows } from "./record";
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
import { eligible, ownInbox } from "./tools/freedom";
import type { TaskData } from "../notes/types";
import { decisionWords, asksHandled, handled, inboxTitle } from "./handled";
import { chatToolPrompt } from "./tools/toolPrompt";
import { citedRefs, readingOf } from "./tools/turn";
import { chatToolsOn, useChatTools } from "./tools/useChatTools";
import AskCard from "./AskCard";
import { clashWords, homeZone, repairFor, trueClashes } from "../schedule/reality";
import { carriedFields } from "../schedule/dayEdit";
import { classifyLine, plainWords } from "../paste/deterministic";
import ProposalCards from "./tools/ProposalCards";
import { ChooseRows, NextAction, type HoldVerdict } from "../core/picks";
import { chipArea } from "../shared/CatChipLine";
import { cardLines } from "./tools/proposals";
import { LOOK_PROMPT } from "./lookPrompt";
import { takePasted } from "./pastedWords";
import ChatBox, { type ChatBoxHandle, type Sent } from "../box/ChatBox";
import { chatBegun, fileOf, keepBox, readBox, dropFile, type BoxFile } from "../box/keep";
import { bringOver, cameBack, hearSaying, saidIt, savedIt, saying, sayNext, setSaying, type Saying } from "../box/saying";
import { useCapturing } from "../box/capturing";
import HandoverLine from "./HandoverLine";
import { lastSaid } from "../deliver/handover";
import { stepAgain } from "../ai/again";
import { mark, modelTook } from "../box/trace";
import { fmtTime, nextOccurrence } from "../schedule/calendar";
import { CoreDoor } from "../core/CorePage";
import { lineMark } from "../shared/lineIcons";

// The one line before the first microphone prompt (M053), kept on this device.

/** What is said today in the main conversation, or everything in a separate chat. */
const shownOf = (msgs: ChatMessage[], today: boolean) => { if (!today) return msgs; const d = new Date(); d.setHours(0, 0, 0, 0); return msgs.filter((m) => Date.parse(m.data.ts) >= d.getTime()); };

const clockWords = (t: string) => { const { time, ap } = fmtTime(t); return time + " " + ap; };
import { subjectOf, type Proposal, type ProposalContent } from "./tools/proposals";
import type { Approved } from "./tools/approval";
import { asksForChange, looksLikeEdit, notDoneLine, screenClaims, wordsSoFar } from "./tools/turnWords";
import { LiveAnswer, useLiveAnswer } from "./LiveAnswer";
import { nowHHMM } from "../today/todayData";
import { addDays } from "../schedule/calendar";
import { answerQuestion, looksLikeQuestion, rewriteFollowUp, detectDecision, type AnswerSnapshot, type Prior } from "./answers";
// S6-Q42 (2026-09-05): the same needs-you snapshot the Email tab and Today
// already read -- a synchronous cache read, no network, no AI call.
import { loadMailSnapshot } from "../messages/home";
import { parseCommand, resolveTarget, type ChatCommand, type CommandTarget } from "./commands";
import { readCancelDay, readEventChange, readMoveAgain, landing, slotWords } from "./eventChange";
import { lineCase } from "../shared/casing";
import { smartPasteSave, undoSaved, type PlannedSave, type SavedEntity } from "../paste/smartPaste";
import { planCard, plainInboxTask, planLines, savesRightAway, typedEvents } from "./capturePlan";
import { POWER_NEVER, usePower } from "./power";
import { attemptWrite, WRITE_FAILED_MESSAGE } from "../shared/guard";
import { showToast, takeLastUndo } from "../shared/toast";
import { holdOwed, owe, owes, payOwed, releaseOwed, settleOwed } from "../box/owed";
import { FIRST_WIN_ASK, FIRST_WIN_HINT, FIRST_WIN_HINT_SHORT, closeFirstWin, firstWinDone, firstWinLine } from "./firstWin";
import { heaviestWords, readSpokenSet, reportedLift, setWords, unlikelySet } from "../capture/spokenSet";
import { readSetCorrection } from "../capture/setCorrection";
import { forgetSet, recallSet, rememberSet } from "../capture/lastSet";
import { amendLogged, logSpokenSet, removeLogged, setScene } from "../capture/logSpokenSet";
import type { ChatMessage } from "./ChatService";
import { hashPayload } from "../substrate/canonical";
import type { Json } from "../substrate/contracts";
import type { ChatProvenance, ChatQuote, InboxReversal } from "./types";
import type { EventItem } from "../schedule/types";
import type { SheetCategory } from "../tasks/screens/TaskSheet";
import { emit } from "../events";
import { composeDraftHolds, putComposeDraft } from "./composeDraft";
import { readPlan, standing, tellWords, type PlanStep, type StepState } from "./plan";
import { LATER_ASIDE, LATER_STILL, LATER_WORDS, laterLines, laterOpen, readLater } from "./later";
import { draftSystemPrompt } from "../people/messageDraft";
import { voiceToText } from "../ai/context";
import MessageDraftSheet from "../people/MessageDraftSheet";
import type { Person } from "../people/types";
import ChatMessageRow from "./ChatMessageRow";
import { haptics } from "../shared/haptics";
import { useDictation, spokenInto } from "../shared/useDictation";
import { readChatter } from "./chatter";
import { correctionLead, resolveCorrection, applyCorrection, type Fixed } from "../paste/correction";
import { applyCapture } from "../ai/capture";
import { titleCase } from "../paste/deterministic";
import { madeBy } from "../shared/provenance";
import FilingSheet from "../ai/FilingSheet";
import { chatFilingText } from "./filingText";
import { flagOn } from "../substrate/flags";
import { capturePeople } from "../paste/captureContext";
import { useFreshLists } from "../data/useFreshLists";
import { ENTITY_CHAT } from "./types";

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
/** While he is talking or typing, no card is drawn. */
const NO_CARDS: Proposal[] = [];
/** A task his own words saved, as the turn went: what was made, and what was asked for. */
type OwnMade = { done: Extract<Approved, { ok: true }>; content: ProposalContent };
const TURN_MS = 15_000, ASK_MS = 60_000;
// A long answer comes in up to five parts, each its own request.
const ASK_TOOLS_MS = 150_000, HISTORY_TOOLS = 60_000;
const HISTORY_TURNS = 6;
const HISTORY_CHARS = 6000;
/** Marks an answer read from his training log, so it can be left out of what the model is sent while his Health area is private. */
const TRAINING = "training";

const tooLong = (e: unknown) => (isProviderError(e) && e.code === "AI_PROVIDER_TOO_LARGE") || /\(413\)/.test(e instanceof Error ? e.message : "");
const readCorrectionOrCommand = (text: string) => !!parseCommand(text) || !!readEventChange(text) || !!correctionLead(text) || inboxTitle(text) !== null || decisionWords(text) !== null;

export function recentTurns(
  stored: { data: { role: "user" | "jarvis"; text: string; provenance?: { kind: string; who?: string }; reply?: ChatQuote } }[],
  latest: string,
  room = HISTORY_CHARS,
): { role: "user" | "assistant"; content: string }[] {
  // 2026-10-24: a turn that FAILED is on screen and in the store, but it is not something JARVIS said, so it never rides back to the
  // model as if it were (it would read its own "the AI is out of credit" as part of the conversation).
  const said = stored.filter((m) => m.data.provenance?.kind !== "error");
  // The message just stored is `latest`, added below. On a retry it is the one that failed, still the last thing the person said.
  const prior = (said[said.length - 1]?.data.role === "user" ? said.slice(0, -1) : said)
    .slice(-HISTORY_TURNS)
    .map((m) => ({ role: m.data.role === "user" ? "user" as const : "assistant" as const, content: m.data.provenance?.kind === "team" ? `[From ${m.data.provenance.who ?? "an agent"}] ${m.data.text}` : replyForModel(m.data.reply, m.data.text) }));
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
  // The message his newest line answers rides with it, as a quote (chat/replyTo.ts).
  const newest = said[said.length - 1];
  return [...kept, { role: "user" as const, content: latest && newest?.data.role === "user" ? replyForModel(newest.data.reply, latest) : latest }];
}

interface PendingChoice {
  // A command that matched more than one task (the Uncertainty Protocol).
  command?: ChatCommand;
  // UP-MIND-03 (2026-09-05): a QUESTION that named more than one person.
  // Same bounded chooser, same tap, so ambiguity is a question back rather
  // than a confident answer about the wrong Marco.
  question?: string;
  options: CommandTarget[];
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
  const [review, setReview] = useState<{ cmd: ChatCommand; target: CommandTarget; before: TaskData; until: number; who: string | null } | null>(null);
  const consumed = useRef(new WeakSet<object>());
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
  // His own task is being saved from his own words (ownNow): no card is drawn in the moment between its being read and its being saved.
  const [owning, setOwning] = useState(false);
  const about = useAboutRecord(owner);
  const replying = useReply(thread);
  // DETAIL B: a task, an event or a person named in the conversation opens in the one reading sheet, over it, and Close comes back to this line.
  const [record, setRecord] = useState<RecordRef | null>(null);
  const open = useCallback((kind: string, id: string) => {
    // A line he said earlier in this conversation is the conversation itself: it is brought into view where it stands.
    if (kind === "said") { if (!jumpToMessage(id)) document.querySelector(`[data-mid="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center" }); return; }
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
  const [approval, setApproval] = useState<{ title: string; preview: string; yes?: string; also?: string; answer: (accept: boolean | "also") => void } | null>(null);
  const approvalStop = useRef<(() => void) | null>(null);
  // NOTHING INTERRUPTS HIM (Dave, 26 December 2026: "It was asking me to sign off ... but I was still speaking"). While he is talking or
  // typing in the box no card and no question is drawn; they come up when he stops (box/capturing.ts). `pushedAside`: the card that was
  // waiting was set aside by his next line and not by his no. `cardsSeen`: a card was on the screen when he began the line he is on,
  // so a "no" or a "stop" in it can be about that card. One that came up while he was talking was never in front of him, and a "no"
  // in what he was saying is not its answer.
  const capturing = useCapturing(boxKey);
  const pushedAside = useRef(false);
  const cardUp = useRef(false);
  const cardsSeen = useRef(false);
  // A card still waiting when he leaves Chat saves nothing, and his words go back where unsent words wait (22 December 2026: the card was
  // simply gone). Unsent words he had already started are never written over.
  const sending = useRef<string | null>(null);
  // Did this turn put anything in front of him: words, or a card? A turn may never end in silence (Dave, 22 December 2026).
  const spoke = useRef(false);
  // Something he asked for that this app cannot do, waiting for the details it asked him for.
  const errand = useRef<{ task: string; at: number } | null>(null);
  useEffect(() => () => {
    if (approvalStop.current && sending.current && !readBox(boxKey).text.trim()) keepBox(boxKey, { text: sending.current, files: [] });
    approvalStop.current?.();
  }, [owner]);
  // `also`: a second yes on the same card ("Every One" beside "Just This One"). The answer says which; no answer, a late one, or another
  // account's, is a no.
  const askWhich = (title: string, preview: string, yes?: string, also?: string) => new Promise<"yes" | "also" | null>(resolve => {
    spoke.current = true;
    pushedAside.current = false;
    approvalStop.current?.();
    let ended = false;
    const expires = Date.now() + 300000;
    const answer = (accept: boolean | "also") => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      approvalStop.current = null;
      setApproval(null);
      resolve(accept && Date.now() < expires && liveOwner.current === owner ? (accept === "also" ? "also" : "yes") : null);
    };
    const timer = setTimeout(() => answer(false), 300000);
    approvalStop.current = () => answer(false);
    setApproval({ title, preview, answer, ...(yes ? { yes } : {}), ...(also ? { also } : {}) });
  });
  const askFirst = (title: string, preview: string, yes?: string) => askWhich(title, preview, yes).then((a) => a === "yes");
  // THE CALENDAR CARD IS LOCKED TO WHAT IT SHOWED (2026-12-22), as the task cards are: a card can wait five minutes, and the event may
  // have been moved or removed meanwhile (his other device, the Schedule). Then his yes was to something else, and nothing is changed.
  const asShown = async (id: string, was: EventItem["data"], refs: { kind: string; id: string; label: string }[]) => {
    const now = await schedule.event(id);
    if (now && await hashPayload(1, now as unknown as Json) === await hashPayload(1, was as unknown as Json)) return true;
    await say("jarvis", now ? "That Event Changed Since the Card · Nothing Was Changed" : "That Event Is Gone · Nothing Was Changed", { kind: "records", ...(now ? { refs } : {}) });
    return false;
  };
  // HONEST UNDO (10/10 item 10: "Change the record elsewhere before Undo. Show the conflict and preserve the newer edit."). An Undo
  // puts back what the app changed, and only while the record is still as the app left it. Edited since, on any page or device, it is
  // left alone and the thread says so. `after` is the record read back right after the change.
  const stillAs = async (id: string, after: EventItem["data"] | null) => {
    const now = await schedule.event(id).catch(() => null);
    return !!now && !!after && JSON.stringify(now) === JSON.stringify(after);
  };
  const changedSince = (title: string, refs: { kind: string; id: string; label: string }[]) =>
    say("jarvis", lineCase(`${title} Changed Since · Undo Left It Alone`), { kind: "records", refs });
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
  useEffect(() => { holdReload("chat", busy); return () => holdReload("chat", false); }, [busy]);
  // 2026-10-24: the words of a turn that failed in a way asking again can fix (the provider was busy, the connection dropped). Set only
  // then: a failure that retrying cannot fix (out of credit, AI turned off) leaves nothing to tap, because there is nothing to retry.
  const [retryText, setRetryText] = useState<string | null>(null);
  // The words of a failure only the team can mend (failureWords.teamCanFix). Gone with his next line, and once it is handed over.
  const [handText, setHandText] = useState<string | null>(null);
  // THE AI IS READING (22 December 2026): said at once, and he can stop it. Null while nothing is being asked.
  const [thinking, setThinking] = useState<AbortController | null>(null);
  const asking = useRef(false);
  // THE ANSWER AS IT IS WRITTEN (line 19 of his list; chat/LiveAnswer.tsx): the judged sentences of the answer on its way. Not a message.
  // `wroteId` is the saved answer that took its place, so the page does not jump to the top of an answer he has just watched arrive.
  const arriving = useLiveAnswer();
  const wroteId = useRef<string | null>(null);
  // Still looking after a moment: the thread says so, so a slow answer never looks like a dead screen.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 500);
    return () => clearTimeout(t);
  }, [busy]);
  // J-01: a line the chat could not read without the AI, handed back unsaved. The two chips are the manual path (the person decides
  // what it is); nothing is filed until one is tapped.
  const [unread, setUnread] = useState<string | null>(null);
  // The one item the last turn captured, for a correction to edit (paste/correction.ts). Cleared by any other turn, and stale after ten minutes.
  const lastCapture = useRef<{ entity: Awaited<ReturnType<typeof smartPasteSave>>[number]; at: number } | null>(null);
  // The event he just moved, for "actually 5:30" to move again. Any other turn clears it.
  const lastMove = useRef<{ id: string; title: string; at: number } | null>(null);
  // The line he was just asked "What time?" about (10/10 item 07: one short question for the missing detail).
  const needTime = useRef<{ text: string; at: number } | null>(null);
  const [choice, setChoice] = useState<PendingChoice | null>(null);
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
  // An Undo tapped on another page is said in this conversation too.
  // And so is what he does to a message from its menu (a star, an edit, a delete), in whichever conversation it stands.
  useEffect(() => chat.subscribe(() => void reload()), [chat, reload]);
  // And what was said, edited or deleted on his other device, while this one is open (data/realtimeSync.ts).
  useFreshLists([ENTITY_CHAT], reload);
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
  const toFoot = () => { setFresh(false); endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); };
  // A card is up once it has been drawn with him not busy in the box. What he saw when he began a line is fixed as he begins it.
  const anyCard = !!approval || !!review || !!choice || tools.proposals.some((p) => p.state === "open");
  useEffect(() => {
    if (!anyCard) { cardUp.current = false; cardsSeen.current = false; return; }
    if (capturing) return;
    cardUp.current = true;
    // Held while he talked, drawn now: brought into view only if he is at the foot of the page.
    if (atFoot.current) endRef.current?.scrollIntoView({ block: "end" });
  }, [anyCard, capturing]);
  useEffect(() => { if (capturing) cardsSeen.current = cardUp.current; }, [capturing]);
  useEffect(() => {
    // HE IS READING (22 December 2026): an answer that lands while he is up the page never pulls him down; the way down says it is there.
    const last = msgs.at(-1);
    if (last && last.data.role === "jarvis" && !atFoot.current && !approval && !review && !choice) { setFresh(true); return; }
    const page = endRef.current?.closest<HTMLElement>(".app-scroll");
    const answer = page && last?.data.role === "jarvis" ? page.querySelector<HTMLElement>(`[data-mid="${last.id}"]`) : null;
    // An answer longer than the page starts at its first line, not its last.
    if (page && answer && last?.id !== wroteId.current && answer.offsetHeight > page.clientHeight * 0.7) { atFoot.current = false; answer.scrollIntoView({ block: "start" }); return; }
    endRef.current?.scrollIntoView({ block: "end" });
    // The chips under an answer (Try Again, Save as Task) are drawn once the turn is over, so the foot is brought up for them too.
  }, [msgs.length, choice, review, approval, !!thinking, tools.working, tools.proposals.length, !busy && !!(retryText || unread || handText)]);

  // DRAWN THE MOMENT IT IS SAID (Dave's recording, 23 December 2026: his words sat in the box for half a second after Send). The line is on the page
  // before the save is asked for, under the id it is saved with, so nothing is drawn twice.
  const draw = (data: Omit<ChatMessage["data"], "ts">, id: string = crypto.randomUUID()): string => {
    setMsgs((list) => [...list, { id, data: { ...data, ts: new Date().toISOString() } }]);
    return id;
  };
  const say = async (role: "user" | "jarvis", text: string, provenance?: ChatProvenance, id?: string) => {
    if (role === "user") atFoot.current = true;
    if (role === "jarvis") spoke.current = true;
    await chat.append({ role, text, ...(provenance ? { provenance } : {}) }, draw({ role, text, ...(provenance ? { provenance } : {}) }, id));
    await reload();
  };
  // The turn's own answer, said once: it takes the place of the words drawn as it was written, in the same breath.
  const writtenId = () => {
    const id = crypto.randomUUID();
    if (arriving.take()) wroteId.current = id;
    return id;
  };
  const answer = (text: string, provenance: ChatProvenance) => say("jarvis", text, provenance, writtenId());

  // SAVED FOR LATER (10/10 item 11; chat/later.ts). The line is written into his conversation first, with when he said it, and the
  // words "Saved for later" are shown only once that write has landed. One that cannot be written says so and gives him his words back.
  const hhmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const saveLater = async (text: string, aboutIt?: { kind: string; id: string; label: string } | null, aside = false) => {
    spoke.current = true;
    if (laterOpen(await chat.list().catch(() => [])).some((l) => l.later.text === text)) { if (!aside) await say("jarvis", LATER_STILL, { kind: "records" }); return true; }
    try {
      await chat.appendSaved({ role: "jarvis", text: aside ? LATER_ASIDE : LATER_WORDS, provenance: { kind: "records",
        later: { text, saidAt: new Date().toISOString(), day: todayISO(), clock: hhmm(), ...(aside ? { aside: true as const } : {}), ...(aboutIt ? { about: { kind: aboutIt.kind, id: aboutIt.id, label: aboutIt.label } } : {}) } } });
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
      // A line set aside from a card asks again before it saves: whether its words were pasted is no longer known.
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

  const versionOf = (task: TaskData) => hashPayload(1, task as unknown as Json);
  const inverseFor = async (task: string, effect: InboxReversal["effect"], after: TaskData | null, prior?: TaskData): Promise<InboxReversal | undefined> => {
    if (!after || !ownInbox(after)) return;
    const before = prior ? tasksSvc.undoSnapshot(prior) : undefined;
    return { task, effect, version: await versionOf(after), ...(before ? { before } : {}) };
  };
  // A failed receipt must not silently strand a free change. Reload errors
  // are distinct from failed persistence. Never roll back over a later edit.
  const recordInbox = async (text: string, provenance: ChatProvenance, id: string,
    after: TaskData | null, undo: () => Promise<unknown>) => {
    try {
      if (!provenance.inverse || !after) throw Error("Missing reversal");
      await chat.append({ role: "jarvis", text, provenance });
    } catch {
      try {
        if (!after || owner !== liveOwner.current ||
            JSON.stringify(await tasksSvc.task(id)) !== JSON.stringify(after) || await undo() === false) throw Error();
        showToast({ message: "Receipt failed · Change reversed" });
      } catch { showToast({ message: "Receipt failed · Check the task before retrying" }); }
      return false;
    }
    await reload().catch(() => showToast({ message: "Reopen Chat to check your receipt" }));
    return true;
  };
  const reverseReceipt = (m: ChatMessage) => {
    setPanel(null);
    return undoRecord(m, chat, tasksSvc, () => owner === liveOwner.current, reload);
  };

  const runCommand = async (cmd: ChatCommand, target: CommandTarget, card?: typeof review) => {
    if (cmd.kind === "draft") return;
    if (card) {
      if (consumed.current.has(card)) return;
      consumed.current.add(card);
      setReview(null);
    }
    const before = await tasksSvc.task(target.id);
    if (!before || before.text !== target.text || owner !== liveOwner.current ||
        (card && (card.who !== owner || card.until <= Date.now() || JSON.stringify(card.before) !== JSON.stringify(before)))) {
      await say("jarvis", "That review changed or expired · Nothing changed", { kind: "error" });
      return;
    }
    const limits = tools.store.limits;
    const version = limits.version;
    if (cmd.kind !== "deleteTask" && !limits.allows("update_task", version)) {
      await say("jarvis", "Task changes are off · Nothing changed", { kind: "records" });
      return;
    }
    if (!card && (cmd.kind === "deleteTask" || !ownInbox(before) || !exactTask(cmd.query, before.text) ||
        !owner || !limits.reserve(version))) {
      spoke.current = true;
      setReview({ cmd, target, before, until: Date.now() + 300000, who: owner });
      return;
    }
    const deleting = cmd.kind === "deleteTask";
    const move = cmd.kind === "reschedule";
    const operation = { id: crypto.randomUUID(), tool: deleting ? "delete_task" as const : "update_task" as const };
    const receipt = (deleting ? "Deleted" : move ? "Moved to " + cmd.when : "Done") + ": " + target.text;
    const when = move ? (cmd.when === "today" ? todayISO() : addDays(todayISO(), 1)) : null;
    const ok = await attemptWrite(async () => {
      if (deleting) await tasksSvc.deleteTask(target.id);
      else if (move) {
        if (!(await tasksSvc.setDue(target.id, when))) throw new Error("not written");
      } else {
        const result = await tasksSvc.completeTask(target.id);
        if (!result.ok || !result.changed) throw new Error("not written");
      }
    });
    if (!ok) return;
    const after = await tasksSvc.task(target.id);
    if (!card && !await recordInbox(receipt, { kind: "action", operation: { ...operation, state: "saved" },
      inverse: await inverseFor(target.id, move ? "move" : "complete", after, before),
      refs: [{ kind: "task", id: target.id, label: target.text }] }, target.id, after,
      async () => {
        try {
          return move ? await tasksSvc.restoreMove(target.id, before) : await tasksSvc.restoreCompletion(target.id, before);
        } catch { return false; }
      })) return;
    let used = false;
    showToast({
      operationId: operation.id, message: deleting ? "Task deleted" : move ? "Moved to " + cmd.when : "Task completed", actionLabel: "Undo",
      onAction: async () => {
        if (used || owner !== liveOwner.current) return;
        used = true;
        const reversed = await attemptWrite(async () => {
          if (JSON.stringify(await tasksSvc.task(target.id)) !== JSON.stringify(after)) throw new Error("task changed");
          const restored = deleting ? await tasksSvc.recreateFrom(before, target.id) :
            move ? await tasksSvc.restoreMove(target.id, before) : await tasksSvc.restoreCompletion(target.id, before);
          if (!restored) throw new Error("not restored");
        });
        if (reversed) await say("jarvis", "Undone · " + receipt, { kind: "action", operation: { ...operation, state: "undone" } });
      },
    });
    if (card) await say("jarvis", receipt, { kind: "action", operation: { ...operation, state: "saved" },
      refs: deleting ? [] : [{ kind: "task", id: target.id, label: target.text }] });
  };

  const pickChoice = async (target: CommandTarget) => {
    if (!choice) return;
    const { command: cmd, question } = choice;
    setChoice(null);
    // UP-MIND-03: the tap on a person chip re-runs the same question with
    // that person pinned, so the tap is both the answer to "which one" and
    // the answer to what was actually asked.
    if (question) {
      const ans = await answerQuestion(question, await snapshot(), { id: target.id });
      if (ans) await say("jarvis", ans.text, ans.provenance);
      return;
    }
    if (cmd?.kind === "draft") {
      const p = (await peopleSvc.list().catch(() => [])).find((x) => x.id === target.id);
      if (p) await runDraft(cmd, p);
      return;
    }
    if (cmd) await runCommand(cmd, target);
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

  // THE CARDS (2026-10-24, chat box order). Outside the Dec 18 personal inbox grant, require a tap. the hook's approve checks the
  // card is still open, inside its five minutes and the very content this tap drew, and only then makes it. The receipt in the thread comes
  // from what was made, never from the model's words; the card stays, resting, until the receipt is written, and Undo comes with the toast.
  const approveCard = async (p: Proposal) => {
    await finishAction(p);
  };

  // HIS OWN TASK SAVES AT ONCE (Dave, 26 December 2026): a task he asked for in his own typed or spoken words is saved with its receipt
  // and Undo, and no card. Pasted words may be somebody else's, so they keep the grant's rule below.
  const ownNow = async (id: string | undefined, version: number, pasted: boolean) => {
    const p = id && !pasted && owner && liveOwner.current === owner ? tools.store.get(id) : undefined;
    if (!p || p.state !== "open" || p.content.kind !== "create_task" || p.content.personId) return maybeFree(id, version);
    return await finishAction(p, undefined, true) ?? true;
  };
  const maybeFree = async (id: string | undefined, version: number) => {
    if (!id || !owner || !tools.store.limits.remaining || liveOwner.current !== owner) return false;
    const p = tools.store.get(id);
    if (!p || p.state !== "open" || !tools.store.allowed(p)) return false;
    const t = p.content.kind === "update_task" ? await tasksSvc.task(p.content.taskId) : null;
    if (!eligible(p.content, t) || liveOwner.current !== owner || version !== tools.store.limits.version) return false;
    return await finishAction(p, version) ?? true;
  };

  /** The task it made or changed, when it did. */
  const finishAction = async (p: Proposal, version?: number, own = false): Promise<{ id: string; label: string } | undefined> => {
    let r: Awaited<ReturnType<typeof tools.approve>>;
    try {
      r = own ? await tools.own(p.id) : version === undefined ? await tools.approve(p.id, p.hash) : await tools.delegated(p.id, p.hash, version);
    } catch {
      // Nothing was claimed or written (the only thing that can throw before a write is checking the card), so the card is still there.
      showToast({ message: WRITE_FAILED_MESSAGE });
      return;
    }
    // A tap that could not count (it ran out, was replaced, was already handled) says so and changes nothing.
    if (!r.ok && r.reason !== "failed") { showToast({ message: r.message }); return; }
    try {
      if (!r.ok) {
        // i · Hold card: a write that may have landed (part-way, or the connection dropped mid-write) is held, not retried. Its status is
        // read from the record at 30 seconds and 5 minutes; nothing sends it again.
        const unsure = /saved in part|Check Your Connection/i.test(r.message);
        const c = p.content;
        await say("jarvis", r.message, { kind: "error", ...(unsure ? { hold: {
          what: cardLines(c).slice(0, 2).join(" · "), since: Date.now(),
          ...(c.kind === "update_task" ? { taskId: c.taskId, ...(c.change.done ? { done: true } : {}), ...(c.change.due !== undefined ? { due: c.change.due } : {}), ...(c.change.text !== undefined ? { text: c.change.text } : {}) } : {}),
          ...(c.kind === "create_task" ? { text: c.text, had: (await tasksSvc.listTasks().catch(() => [])).filter((t) => t.data.text === c.text).length } : {}),
        } } : {}) });
        return;
      }
      haptics.confirm();
      logAnswered("action");
      // The toast first: it carries the Undo, and it is feedback even if the thread's own write is the thing that is failing.
      const undo = r.undo;
      const taskRef = r.refs.find(ref => ref.kind === "task");
      const after = taskRef ? await tasksSvc.task(taskRef.id).catch(() => null) : null;
      const operation = { id: r.proposalId, tool: p.content.kind };
      const receipt = r.receipt;
      const inverse = (version !== undefined || own) && taskRef ? await inverseFor(taskRef.id,
        p.content.kind === "create_task" ? "add" : p.content.kind === "update_task" && p.content.change.done ? "complete" : "move",
        after, r.before) : undefined;
      // Saved with no card: the receipt is kept with its way back, so the Undo is still there after the toast and after a reload.
      const kept = version !== undefined || (own && !!inverse);
      if (kept && taskRef && !await recordInbox(receipt,
        { kind: "action", refs: r.refs, inverse, ...(own ? { free: true as const } : {}), operation: { ...operation, state: "saved" } }, taskRef.id, after, undo)) return;
      let undoing = false;
      showToast({ operationId: operation.id, message: r.toast, actionLabel: "Undo", onAction: async () => {
        if (undoing) return;
        undoing = true;
        if (!await attemptWrite(async () => {
          if (owner !== liveOwner.current || (taskRef && (!after || JSON.stringify(await tasksSvc.task(taskRef.id)) !== JSON.stringify(after)))) throw new Error("Review the changed task");
          await undo();
        })) return;
        try {
          await say("jarvis", "Undone · " + receipt, { kind: "action", operation: { ...operation, state: "undone" } });
        } catch {
          showToast({ message: "Undone · Receipt unavailable" });
        }
      } });
      if (!kept) await say("jarvis", receipt, { kind: "action", refs: r.refs, ...(own ? { free: true as const } : {}), operation: { ...operation, state: "saved" } });
      return taskRef ? { id: taskRef.id, label: taskRef.label } : undefined;
    } catch {
      showToast({ message: "Check the record · Receipt unavailable" });
    } finally {
      tools.settle(p.id, r.ok);
    }
  };

  /** ONE RECEIPT FOR WHAT HIS OWN WORDS SAVED IN A TURN: each task on its own lines, each a way to open it, and one Undo for all of it.
   *  An Undo leaves alone a task he has changed since (the rule of every Undo here). Answers how many were saved. */
  const ownReceipt = async (made: OwnMade[]): Promise<number> => {
    if (!made.length || liveOwner.current !== owner) return 0;
    haptics.confirm();
    logAnswered("action");
    const refs = made.flatMap((m) => m.done.refs);
    const adds = made.filter((m) => m.content.kind === "create_task").length, n = made.length;
    const head = n === 1 ? (adds ? "Added" : "Changed") : adds === n ? `Added ${n} tasks` : adds === 0 ? `Changed ${n} tasks` : `Saved ${n} changes`;
    const lines = made.map((m) => cardLines(m.content).slice(1).join("\n"));
    const receipt = n === 1 ? `${head}: ${lines[0]}` : `${head}\n\n${lines.join("\n\n")}`;
    const operation = { id: made[0]!.done.proposalId, tool: made[0]!.content.kind };
    // As each stands now, so the Undo can tell a task he has touched since from one it may take back.
    const asLeft = new Map<string, string>();
    for (const r of refs) if (r.kind === "task") { const t = await tasksSvc.task(r.id).catch(() => null); if (t) asLeft.set(r.id, JSON.stringify(t)); }
    let undoing = false;
    showToast({ operationId: operation.id, message: n === 1 ? made[0]!.done.toast : adds === n ? `${n} Tasks Added` : `${n} Changes Saved`, actionLabel: "Undo", onAction: async () => {
      if (undoing || liveOwner.current !== owner) return;
      undoing = true;
      let left = 0;
      const ok = await attemptWrite(async () => {
        for (const m of [...made].reverse()) {
          const id = m.done.refs.find((r) => r.kind === "task")?.id;
          const kept = id ? asLeft.get(id) : undefined;
          if (!id || kept === undefined || JSON.stringify(await tasksSvc.task(id).catch(() => null)) !== kept) { left++; continue; }
          await m.done.undo();
        }
      });
      if (!ok) return;
      await say("jarvis", (left ? (left === n ? "Changed Since · Undo Left Them Alone" : `Undone · ${left} Changed Since and Were Left Alone`) : "Undone · " + receipt.split("\n")[0]), { kind: left === n ? "records" : "action", ...(left === n ? {} : { operation: { ...operation, state: "undone" as const } }) }).catch(() => showToast({ message: "Undone · Receipt unavailable" }));
    } });
    await say("jarvis", receipt, { kind: "action", refs, free: true, operation: { ...operation, state: "saved" } }).catch(() => showToast({ message: "Saved · Receipt unavailable" }));
    return n;
  };

  const cancelCard = async (p: Proposal) => {
    if (!tools.cancel(p.id)) return;
    await say("jarvis", `Left it alone: ${subjectOf(p.content)}`, { kind: "records" });
  };

  // THE MANUAL PATH (J-01). The person says what the line is; it is filed exactly as written, with the same receipt and Undo as any
  // capture. Only a tap gets here.
  const saveUnread = async (kind: "task" | "note") => {
    const text = unread;
    if (!text || busy) return;
    setUnread(null);
    setRetryText(null);
    setHandText(null);
    const cats = await catsSvc.list().catch(() => []);
    let made: { id: string } | null = null;
    const ok = await attemptWrite(async () => {
      const applied = await applyCapture(
        { kind, title: titleCase(text.trim()), ...(kind === "note" ? { notes: text.trim() } : {}) },
        { tasks: tasksSvc, schedule, notes }, cats, todayISO(), madeBy("paste"), "",
      );
      if (applied.id) made = { id: applied.id };
    });
    if (!ok || !made) return;
    // Filed by hand: the same words are no longer waiting for the AI, or they would be offered again and saved twice.
    for (const l of laterOpen(await chat.list().catch(() => [])).filter((x) => x.later.text === text)) await chat.appendSaved({ role: "jarvis", text: "Filed by hand", provenance: { kind: "records", laterDone: l.id } }).catch(() => {});
    const entity = { id: (made as { id: string }).id, kind, title: titleCase(text.trim()), raw: text.trim() } as const;
    haptics.confirm();
    await say("jarvis", `Saved: ${entity.title}`, { kind: "action", refs: [{ kind, id: entity.id, label: entity.title }] });
    showToast({
      message: "Saved",
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => undoSaved(entity, { tasks: tasksSvc, schedule, notes })); },
    });
  };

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
    lastCapture.current = null;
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
    const here = `chat:${thread ?? "main"}`;
    const last = recallSet(Date.now(), here);
    const fix = last ? readSetCorrection(text, last.set) : null;
    const receipt = (words: string, undo?: () => Promise<void>, undone?: string) => {
      void say("jarvis", words, { kind: "action" });
      if (undo) showToast({ message: words, actionLabel: "Undo", onAction: () => { void attemptWrite(undo).then((ok) => { if (ok && undone) void say("jarvis", undone, { kind: "action" }); }); } });
    };
    if (last && fix) {
      if (fix.kind === "undo") {
        const gone: { ok: boolean } = { ok: false };
        if (!(await attemptWrite(async () => { gone.ok = await removeLogged(last.logged, gymSvc); }))) return true;
        forgetSet();
        receipt(gone.ok ? `Took Back ${setWords(last.set, last.logged.name)}` : "That Set Is Gone · Nothing Changed");
        return true;
      }
      let patch: { w?: number; r?: number };
      if (fix.kind === "ask") {
        const pick = await askWhich(`${fix.n} Reps or ${fix.n} ${last.set.unit}?`, setWords(last.set, last.logged.name), `${fix.n} Reps`, `${fix.n} ${last.set.unit}`);
        if (!pick) { receipt("Nothing Changed"); return true; }
        patch = pick === "yes" ? { r: fix.n } : { w: fix.n };
      } else patch = { ...(fix.w !== undefined ? { w: fix.w } : {}), ...(fix.r !== undefined ? { r: fix.r } : {}) };
      const next = { ...last.set, ...patch };
      if (unlikelySet(next) && !(await askFirst(`Log ${setWords(next, last.logged.name)}?`, "That Is an Unusual Number", "Log It"))) { receipt("Nothing Changed"); return true; }
      const got: { back: (() => Promise<void>) | null } = { back: null };
      if (!(await attemptWrite(async () => { got.back = await amendLogged(last.logged, patch, () => gymSvc); }))) return true;
      const back = got.back;
      if (!back) { forgetSet(); receipt("That Set Is Gone · Nothing Changed"); return true; }
      rememberSet({ ...last, set: next, at: Date.now(), where: here });
      receipt(`Changed to ${setWords(next, last.logged.name)}`, async () => { await back(); rememberSet({ ...last, at: Date.now() }); }, `Back to ${setWords(last.set, last.logged.name)}`);
      return true;
    }
    forgetSet();
    if (!/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b/i.test(text)) return false;
    // The conversation holds no workout: names and one number come from the set engine (laws/workoutNotes, capture/logSpokenSet.setScene).
    const scene = await setScene(gymSvc);
    const set = readSpokenSet(text, scene.names);
    if (!set || !(reportedLift(text, set) || /^log (?:a |one )?set[.,: ]/i.test(text))) return false;
    const heaviest = scene.heaviest(set.name);
    if (unlikelySet(set, heaviest ? { w: heaviest } : null) && !(await askFirst(`Log ${setWords(set, set.name)}?`, heaviest ? heaviestWords(heaviest) : "That Is an Unusual Number", "Log It"))) {
      receipt("Not Logged · Nothing Changed");
      return true;
    }
    const got: { done: Awaited<ReturnType<typeof logSpokenSet>> } = { done: null };
    if (!(await attemptWrite(async () => { got.done = await logSpokenSet(set, { gym: gymSvc, library: scene.library, today: todayISO() }); }))) return true;
    const done = got.done;
    if (!done) { receipt("Couldn't Log That Set · Open Training to Log It"); return true; }
    rememberSet({ text, set, logged: done, at: Date.now(), where: here });
    const words = setWords(set, done.name);
    receipt(`Logged ${words}${done.where === "quick" ? " to Quick Log" : ""}`, async () => { forgetSet(); await done.undo(); }, `Took Back ${words}`);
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
    const up = tools.store.list().filter((p) => p.state === "open");
    if ((up.length || review) && cardsSeen.current && readNeverMind(text)) {
      setReview(null);
      for (const p of up) await cancelCard(p);
      if (!up.length) await say("jarvis", "Left it alone · Nothing was changed", { kind: "records" });
      return true;
    }
    const waiting = errand.current && Date.now() - errand.current.at < 10 * 60_000 ? errand.current : null;
    errand.current = null;
    const records = (words: string, refs?: { kind: string; id: string; label: string }[]) => say("jarvis", words, { kind: "records", ...(refs?.length ? { refs } : {}) });
    const del = readDelete(text);
    if (del) { lastCapture.current = null; return deleteAsked(del, text); }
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
      const took = takeLastUndo();
      await records(took ? `Undoing: ${took}` : "Nothing recent to undo · Tell me what to change back");
      return true;
    }
    const day2 = readCancelDay(text, todayISO());
    if (day2) return cancelDay(day2);
    const people = (await peopleSvc.list().catch(() => [])).map((p) => p.data.name);
    if (readNonsense(text, people)) {
      lastCapture.current = null;
      setUnread(text);
      await records("That doesn't look like a task or a note · Nothing was saved · What did you mean?");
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
      if (!await askFirst("Save This as a Task?", `${waiting.task}\n${text}`, "Save Task")) { await records("Left it alone · Nothing was saved"); return true; }
      let id: string | null = null;
      if (!await attemptWrite(async () => { id = await tasksSvc.createTask(waiting.task, { notes: text }); }) || !id) return true;
      const made: string = id;
      haptics.confirm();
      await say("jarvis", `Saved: ${waiting.task}`, { kind: "action", refs: [{ kind: "task", id: made, label: waiting.task }] });
      showToast({ message: "Saved", actionLabel: "Undo", onAction: () => { void attemptWrite(() => tasksSvc.deleteTask(made)); } });
      return true;
    }
    return false;
  };

  // A WHOLE DAY CANCELLED IS ONE CARD WITH EVERY NAME ON IT (Duet's lines, 23 December 2026). What repeats is left where it is and said.
  const cancelDay = async (day: string): Promise<boolean> => {
    const records = (words: string) => say("jarvis", words, { kind: "records" });
    const all = await schedule.eventsOn(day);
    const rows = all.filter((e) => !e.data.recurrence || e.data.recurrence === "none").map((e) => ({ id: e.id, was: { ...e.data } }));
    const stays = all.length - rows.length, words = (n: number) => `${n} ${n === 1 ? "Event" : "Events"}`;
    const left = stays ? ` · ${stays} That ${stays === 1 ? "Repeats Stays" : "Repeat Stay"}` : "";
    if (rows.length === 0) { await records((stays ? "Everything that day repeats · Change it on its sheet" : "Nothing scheduled that day") + " · Nothing was cancelled"); return true; }
    if (!await askFirst(`Cancel ${words(rows.length)}?`, [...rows.map((r) => `${r.was.title} · ${slotWords(r.was)}`), ...(left ? [left.slice(3)] : [])].join("\n"), `Cancel ${words(rows.length)}`)) { await records("Left them alone · Nothing was cancelled"); return true; }
    const gone: typeof rows = [];
    for (const r of rows) {
      const now = (await schedule.listEvents().catch(() => [])).find((e) => e.id === r.id);
      if (!now || JSON.stringify(now.data) !== JSON.stringify(r.was)) continue; // changed while the card waited: left where it is
      try { await schedule.deleteEvent(r.id); gone.push(r); } catch { break; }
    }
    if (gone.length === 0) { await say("jarvis", "Couldn't cancel them · Nothing was cancelled", { kind: "error" }); return true; }
    haptics.confirm();
    await say("jarvis", `Cancelled ${words(gone.length)}` + (gone.length < rows.length ? ` · ${rows.length - gone.length} Left · Changed or Not Reached` : "") + left, { kind: "action" });
    showToast({ message: `Cancelled ${words(gone.length)}`, actionLabel: "Undo", onAction: () => { void (async () => {
      let back = 0;
      await attemptWrite(async () => { for (const r of gone) if (await schedule.recreateFrom(r.was, r.id)) back++; });
      await records(back === gone.length ? `Undone · ${words(back)} Back` : `${back} of ${words(gone.length)} Back`);
    })(); } });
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
      if (one && row) { logAnswered("action"); await runCommand({ kind: "deleteTask", query: row.text }, { id: one.id, text: row.text }); return true; }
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
      const card = deleteCard(rows, all.some((t) => t.data.bill || t.data.reminder) ? 1 : 0);
      if (!await askFirst(card.title, card.preview, card.yes)) { await records("Left them alone · Nothing was deleted"); return true; }
      const gone: typeof rows = [];
      for (const r of rows) {
        // Exactly what the card showed: one that changed while it waited is left where it is.
        const now = await tasksSvc.task(r.id).catch(() => null);
        if (!now || JSON.stringify(now) !== JSON.stringify(r.data)) continue;
        try { await tasksSvc.deleteTask(r.id); gone.push(r); } catch { break; }
      }
      const words = (n: number) => `${n} ${n === 1 ? "Task" : "Tasks"}`;
      if (gone.length === 0) { await say("jarvis", "Couldn't delete them · Nothing was deleted", { kind: "error" }); return true; }
      haptics.confirm();
      await say("jarvis", `Deleted ${words(gone.length)}` + (gone.length < rows.length ? ` · ${rows.length - gone.length} Left · Changed or Not Reached` : ""), { kind: "action" });
      let used = false;
      showToast({ message: `Deleted ${words(gone.length)}`, actionLabel: "Undo", onAction: () => { void (async () => {
        if (used || liveOwner.current !== owner) return;
        used = true;
        let back = 0;
        await attemptWrite(async () => { for (const r of gone) if (await tasksSvc.recreateFrom(r.data, r.id)) back++; });
        await say("jarvis", back === gone.length ? `Undone · ${words(back)} Back` : `${back} of ${words(gone.length)} Back`, { kind: "records" });
      })(); } });
      return true;
    }
    // One thing by its name: his tasks, then the events ahead.
    const named = all.filter((t) => exactTask(del.query, t.data.text));
    const open = (named.length ? named : all.filter((t) => !t.data.done)).map((t) => ({ id: t.id, text: t.data.text }));
    const hit = named.length === 1 ? { kind: "one" as const, target: open[0]! } : resolveTarget(open, del.query);
    const cmd: ChatCommand = { kind: "deleteTask", query: del.query };
    if (hit.kind === "one") { logAnswered("action"); await runCommand(cmd, hit.target); return true; }
    if (hit.kind === "choose") {
      await records("Which one?");
      setChoice({ command: cmd, options: hit.options });
      return true;
    }
    const today = todayISO();
    const events = (await schedule.listEvents().catch(() => [])).filter((e) => e.data.date >= today || e.data.recurrence);
    const ev = resolveTarget(events.map((e) => ({ id: e.id, text: e.data.title })), del.query);
    if (ev.kind === "one") {
      const was = events.find((e) => e.id === ev.target.id)!.data, ref = [{ kind: "event", id: ev.target.id, label: was.title }];
      if (was.recurrence) { await records("It Repeats · Change it on its sheet · Nothing was deleted", ref); return true; }
      if (!await askFirst(lineCase(`Delete ${was.title}?`), slotWords(was), "Delete Event")) { await records("Left it alone · Nothing was deleted", ref); return true; }
      if (!await asShown(ev.target.id, was, ref)) return true;
      if (!await attemptWrite(() => schedule.deleteEvent(ev.target.id))) return true;
      await say("jarvis", lineCase(`Deleted ${was.title}`), { kind: "action" });
      showToast({ message: lineCase(`Deleted ${was.title}`), actionLabel: "Undo", onAction: () => { void (async () => {
        if (await attemptWrite(async () => { if (!await schedule.recreateFrom(was, ev.target.id)) throw new Error("not restored"); })) await records(lineCase(`Undone, ${was.title} Is Back`), ref);
      })(); } });
      return true;
    }
    if (ev.kind === "choose") { await records("Which one? · Say more of its name · Nothing was deleted", ev.options.map((o) => ({ kind: "event", id: o.id, label: o.text }))); return true; }
    const note = resolveTarget((await notes.listNotes().catch(() => [])).map((n) => ({ id: n.id, text: String(n.data.title ?? "") })), del.query);
    if (note.kind !== "none") {
      const found = note.kind === "one" ? [note.target] : note.options;
      await records("Open the note to delete it · Nothing was deleted", found.map((n) => ({ kind: "note", id: n.id, label: n.text })));
      return true;
    }
    // It may be a chore ("delete old photos"). It is his to say so.
    setUnread(text);
    await records(`I can't find ${titleCase(del.query)} in your tasks, events or notes · Nothing was deleted`);
    return true;
  };

  // `retryOf` is Try Again (2026-10-24): the words of a turn that already sits in the thread, answered again. It stores no second copy of
  // them and leaves whatever is in the box alone.
  // The words last pasted into the box. A line that holds them is not taken as his own command to save or move.
  const pastedWords = useRef<string | null>(null);
  // The turn being answered. One that has run out of time is let go of, and says nothing more over the next.
  const turn = useRef(0);
  /** The tap. It always takes the words: they are on the phone and in the thread before anything is asked of the network. */
  const tap = (m: Sent) => {
    atFoot.current = true;
    setBack(null);
    const s = sayNext(boxKey, m, m.again?.id);
    chatBegun(owner, thread);
    // A CARD NEVER HOLDS THE CONVERSATION (23 December 2026): what he says next is his answer. The card's change is not made, and his line is read.
    if (busy && approvalStop.current) {
      if (cardsSeen.current && readNeverMind(m.text) && !m.files.length) {
        setSaying(boxKey, s.id, "saving");
        void chat.append({ role: "user", text: m.text }, s.id, (ok) => (ok ? savedIt(boxKey, s.id) : setSaying(boxKey, s.id, "failed"))).catch(() => {});
        approvalStop.current();
      } else {
        // Not a no: he went on talking. What the card was about is kept by whoever asked, never dropped.
        const stop = approvalStop.current;
        stop();
        pushedAside.current = true;
      }
    }
  };
  // `retryOf` answers a line that is in the thread already. `say_` is one he has just sent (box/saying.ts).
  // ONE REQUEST, SEPARATE EFFECTS (10/10 item 09; chat/plan.ts). Everything is found before anything is done: the event, where it
  // lands, who hears about it. Then the steps run in order, each under its own rule (his tier for a move, a card for a cancel and for
  // a watch, a draft for the message), and a step that does not happen holds every step after it. What was done is kept, so a retry
  // does only what is missing and never moves the event twice.
  /** "Kim said she'd send the contract by Friday": put to him as something to track. Nothing is kept until he taps, the person is a saved
   *  contact only when exactly one fits the name, and a day is the day he said. False when he said no: the line is then read as any other. */
  const trackCommitment = async (text: string, c: import("./commitments").Suggested): Promise<boolean> => {
    const today = todayISO();
    const read = classifyLine(c.what, today);
    const what = (read.title || c.what).trim();
    const due = read.date ?? null;
    const all = await peopleSvc.list().catch(() => []);
    const fits = all.filter((p) => namePatterns(p.data.name).some((re) => re.test(c.who)));
    const person = fits.length === 1 ? fits[0]! : null;
    const who = person?.data.name ?? c.who;
    const dueLine = due ? `\nDue ${weekdayShortDate(due)}` : "\nNo date";
    if (c.side === "owed") {
      if (!waitingStore || !waitingUid) return false;
      if (!(await askFirst("Track This?", `Waiting on ${who}\n${titleCase(what)}${dueLine}`, "Track"))) { await say("jarvis", "Not tracked · Nothing saved", { kind: "records" }); return true; }
      const svc = new WaitingService(waitingStore, waitingUid);
      let id = "";
      const made = await attemptWrite(async () => {
        id = await svc.create({ title: titleCase(what), waitingFor: what, counterpartyDisplay: who, ...(person ? { contactId: person.id } : {}), status: "open", startedAt: new Date().toISOString(),
          said: text, ...(due ? { dueOn: due, followUpOn: due } : {}), zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      });
      if (!made || !id) { await say("jarvis", "Couldn’t save that · Nothing is tracked", { kind: "error" }); return true; }
      const proof = await proofOf([() => svc.get(id)]);
      await say("jarvis", `Tracking: ${titleCase(what)}\nWaiting on ${who}${due ? " · Due " + weekdayShortDate(due) : ""}`, { kind: "action", refs: [{ kind: "waiting", id, label: titleCase(what) }], ...(proof ? { proof } : {}) });
      showToast({ message: "Tracking It", actionLabel: "Undo", onAction: () => { void attemptWrite(() => svc.remove(id)); } });
      return true;
    }
    if (!(await askFirst("Track This?", `You owe ${who}\n${titleCase(what)}${dueLine}`, "Track"))) { await say("jarvis", "Not tracked · Nothing saved", { kind: "records" }); return true; }
    let id: string | null = null;
    const made = await attemptWrite(async () => { id = await tasksSvc.createTask(what, { ...(due ? { due } : {}), ...(person ? { personId: person.id } : { owedTo: c.who }) }); if (!id) throw new Error("not written"); });
    if (!made || !id) { await say("jarvis", "Couldn’t save that · Nothing is tracked", { kind: "error" }); return true; }
    const made_ = id as string;
    const proof = await proofOf([() => tasksSvc.task(made_)]);
    await say("jarvis", `Tracking: ${titleCase(what)}\nYou owe ${who}${due ? " · Due " + weekdayShortDate(due) : ""}`, { kind: "action", refs: [{ kind: "task", id: made_, label: titleCase(what) }], ...(proof ? { proof } : {}) });
    showToast({ message: "Tracking It", actionLabel: "Undo", onAction: () => { void attemptWrite(() => tasksSvc.deleteTask(made_)); } });
    return true;
  };
  const planRun = useRef<{ text: string; steps: PlanStep[]; states: StepState[]; eventId: string; was: EventItem["data"]; to: { date: string; start: string; end?: string } | null; personId: string | null; at: number } | null>(null);
  // What stands on nothing is done whatever became of the rest (Dot, 24 December 2026), and once: the words it was saved for are kept for
  // as long as the rest of the same line can still be tried again.
  const reminded = useRef<{ text: string; at: number } | null>(null);
  const runPlan = async (text: string, all: PlanStep[], pasted: boolean) => {
    const own = all.find((s): s is Extract<PlanStep, { kind: "remind" }> => s.kind === "remind");
    if (!own) { await runChain(text, all, pasted, null); return; }
    const chain = all.filter((s) => s !== own);
    try { await runChain(text, chain, pasted, own.words); }
    finally {
      const had = reminded.current;
      if (!(had && had.text === text && Date.now() - had.at < 10 * 60_000)) await saveReminder(text, own.words, pasted);
      if (planRun.current === null) reminded.current = null;
    }
  };
  const saveReminder = async (text: string, words: string, pasted: boolean) => {
    let left = false;
    let saved: Awaited<ReturnType<typeof smartPasteSave>> = [];
    const cats = await catsSvc.list().catch(() => []);
    const made = await attemptWrite(async () => {
      saved = await smartPasteSave(words, { ai, gather, tasks: tasksSvc, schedule, notes, categories: cats, today: todayISO(), onUnread: () => {},
        // His own reminder saves at once (26 December 2026); pasted words, and anything that is not a task or a note, still ask.
        confirm: async (plan) => { if (!pasted && plan.length > 0 && plan.every((p) => p.kind === "task" || p.kind === "note")) return true; const card = planCard(plan, { area: () => undefined, person: () => undefined }); const yes = await askFirst(card.title, card.preview); left = !yes; return yes; } });
    });
    if (left) { await say("jarvis", standing([{ kind: "remind", words }], ["refused"]), { kind: "records" }); return; }
    if (!made || !saved.length) { await say("jarvis", "Reminder not saved · Say it again on its own", { kind: "error" }); return; }
    reminded.current = { text, at: Date.now() };
    const proof = await proofOf(saved.map((x) => () => tasksSvc.task(x.id)));
    await say("jarvis", `Reminder saved: ${saved[0]!.title}`, { kind: "action", refs: saved.map((x) => ({ kind: x.kind, id: x.id, label: x.title })), ...(proof ? { proof } : {}) });
    const kept = saved;
    showToast({ message: "Reminder Saved", actionLabel: "Undo", onAction: () => { void attemptWrite(async () => { for (const x of kept) await undoSaved(x, { tasks: tasksSvc, schedule, notes }); if (reminded.current?.text === text) reminded.current = null; }); } });
  };
  const runChain = async (text: string, steps: PlanStep[], pasted: boolean, beside: string | null) => {
    const today = todayISO();
    const change = (steps[0] as Extract<PlanStep, { kind: "change" }>).change;
    const tell = steps.find((s): s is Extract<PlanStep, { kind: "tell" }> => s.kind === "tell");
    const kept = planRun.current;
    let run = kept && kept.text === text && kept.states[0] === "done" && Date.now() - kept.at < 10 * 60_000 ? kept : null;
    logAnswered("action");
    if (!run) {
      planRun.current = null;
      const events = (await schedule.listEvents().catch(() => [])).filter((e) => e.data.date >= today);
      const hit = resolveTarget(events.map((e) => ({ id: e.id, text: e.data.title })), change.query);
      if (hit.kind === "none") { await say("jarvis", "I can’t find that on your calendar · Nothing changed", { kind: "records" }); return; }
      if (hit.kind === "choose") { await say("jarvis", "Which One? · Say More of Its Name", { kind: "records", refs: hit.options.map((o) => ({ kind: "event", id: o.id, label: o.text })) }); return; }
      const ev = events.find((e) => e.id === hit.target.id)!;
      const was = { ...ev.data };
      const ref = [{ kind: "event", id: ev.id, label: was.title }];
      if (was.recurrence) { await say("jarvis", "It Repeats · Change It on Its Sheet", { kind: "records", refs: ref }); return; }
      const to = change.kind === "move" ? landing(was, change.when, today) : null;
      if (change.kind === "move" && !to) { await say("jarvis", "When To? · Nothing Changed", { kind: "records", refs: ref }); return; }
      let person: Person | null = null;
      if (tell) {
        const all = await peopleSvc.list().catch(() => []);
        const named = tell.who;
        const found = named ? all.filter((p) => namePatterns(p.data.name).some((re) => re.test(named)))
          : was.personId ? all.filter((p) => p.id === was.personId)
          : all.filter((p) => namePatterns(p.data.name).some((re) => re.test(was.title)));
        if (found.length !== 1) {
          await say("jarvis", found.length ? "Which one should hear about it? · Say the full name · Nothing changed" : "Who should hear about it? · Nothing changed",
            { kind: "records", refs: found.slice(0, 4).map((p) => ({ kind: "person", id: p.id, label: p.data.name })) });
          return;
        }
        person = found[0]!;
      }
      run = { text, steps, states: steps.map(() => "waiting" as StepState), eventId: ev.id, was, to, personId: person?.id ?? null, at: Date.now() };
      const first = person?.data.name.split(/\s+/)[0] ?? "";
      // The one summary: every step, in order, and what each waits on.
      await say("jarvis", `${steps.length + (beside ? 1 : 0)} Steps · ${beside ? "The Reminder Waits on Nothing" : "Each Waits on the One Before"}\n` + steps.map((s, i) => `${i + 1}. ` + (s.kind === "change"
        ? (to ? `Move ${was.title} to ${slotWords(to)}` : `Cancel ${was.title}`) : s.kind === "tell" ? `Draft a message to ${person!.data.name} · You send it` : `Watch for ${first}’s reply`)).join("\n") + (beside ? `\n${steps.length + 1}. ${beside.charAt(0).toUpperCase() + beside.slice(1)}` : ""),
        { kind: "records", refs: [...ref, ...(person ? [{ kind: "person", id: person.id, label: person.data.name }] : [])] });
      const stop = async (state: StepState, why: string) => {
        run!.states = run!.states.map((_, i) => (i === 0 ? state : "held"));
        await say("jarvis", `${standing(steps, run!.states)}\n${why}`, { kind: state === "failed" ? "error" : "records", refs: ref });
      };
      // Step 1, the change, under the same rule as the change asked for alone.
      if (to) {
        const tier = power.now().eventMove;
        if (tier === "never") { await stop("refused", POWER_NEVER.eventMove); return; }
        if (!((!pasted && tier === "free") || await askFirst(lineCase(`Move ${was.title}?`), `${slotWords(was)} to ${slotWords(to)}`))) { await stop("refused", "Nothing changed"); return; }
      } else if (!await askFirst(lineCase(`Cancel ${was.title}?`), slotWords(was))) { await stop("refused", "Nothing changed"); return; }
      if (!await asShown(ev.id, was, ref)) { run.states = run.states.map((_, i) => (i === 0 ? "refused" : "held")); return; }
      // A write that throws says so like one that is refused: the step is not done and every step after it is held.
      const did = await attemptWrite(async () => {
        if (!to) { await schedule.deleteEvent(ev.id); return; }
        const ok = (to.date === was.date || await schedule.moveDay(ev.id, to.date)) && (to.start === was.start || await schedule.editTime(ev.id, to.start)) && (!to.end || to.end === was.end || await schedule.editEnd(ev.id, to.end));
        if (!ok) throw new Error("not moved");
      });
      if (!did) { await stop("failed", "Not saved · Check the event"); return; }
      run.states[0] = "done";
      planRun.current = run;
      if (to) lastMove.current = { id: ev.id, title: was.title, at: Date.now() };
      const after = to ? await schedule.event(ev.id).catch(() => null) : null;
      const proof = to ? await proofOf([() => schedule.event(ev.id)]) : undefined;
      await say("jarvis", to ? lineCase(`Moved ${was.title}, Now ${slotWords(to)}`) + "\nWas " + slotWords(was) : lineCase(`Cancelled ${was.title}`), { kind: "action", ...(to ? { refs: ref } : {}), ...(to && !pasted && power.now().eventMove === "free" ? { free: true as const } : {}), ...(proof ? { proof } : {}) });
      const planned = run;
      showToast({ message: lineCase(`${to ? "Moved" : "Cancelled"} ${was.title}`), actionLabel: "Undo", onAction: () => { void (async () => {
        if (to && !await stillAs(ev.id, after)) { await changedSince(was.title, ref); return; }
        const back = await attemptWrite(async () => {
          const ok = to
            ? (to.date === was.date || await schedule.moveDay(ev.id, was.date)) && (to.start === was.start || await schedule.editTime(ev.id, was.start)) && (!was.end || to.end === was.end || await schedule.editEnd(ev.id, was.end))
            : await schedule.recreateFrom(was, ev.id);
          if (!ok) throw new Error("not restored");
        });
        if (!back) return;
        await say("jarvis", lineCase(to ? `Undone, ${was.title} Is Back to ${slotWords(was)}` : `Undone, ${was.title} Is Back`), { kind: "records", refs: ref });
        // A MESSAGE ALREADY WRITTEN ABOUT IT GETS A CORRECTION, NOT SILENCE (item 10: "For an already sent message offer a correction
        // draft."). The app cannot know whether he sent the first one, so the correction is offered as a draft, never sent.
        const tellAt = planned.steps.findIndex((s) => s.kind === "tell");
        const who = tellAt > 0 && planned.states[tellAt] === "done" && planned.personId ? (await peopleSvc.list().catch(() => [])).find((p) => p.id === planned.personId) : null;
        if (who?.data.email) {
          const body = `Hi ${who.data.name.split(/\s+/)[0]},\n\nPlease ignore my last message, ${was.title} is staying at ${slotWords(was)}.`;
          putComposeDraft({ to: who.data.email, subject: `${was.title}, no change after all`, body });
          setEmailDraft({ to: who.data.email, name: who.data.name, body });
          await say("jarvis", `If you sent ${who.data.name.split(/\s+/)[0]} the first message, a correction is ready · You send it\n\n${body}`, { kind: "records", refs: [{ kind: "person", id: who.id, label: who.data.name }] });
        }
      })(); } });
    }
    // Steps 2 and 3, the first time through and on every retry: only what is not done yet.
    const { was, to } = run;
    const person = run.personId ? (await peopleSvc.list().catch(() => [])).find((p) => p.id === run!.personId) ?? null : null;
    const fail = async (i: number, why: string) => {
      run!.states = run!.states.map((st, n) => (n < i ? st : n === i ? "failed" : "held"));
      run!.at = Date.now();
      setRetryText(text);
      await say("jarvis", `${standing(steps, run!.states)}\n${why}`, { kind: "error" });
    };
    const tellAt = steps.findIndex((s) => s.kind === "tell");
    if (tellAt > 0 && run.states[tellAt] !== "done") {
      // The message is about the change as it stands NOW: an event moved again since is not written about from memory.
      const now = await schedule.event(run.eventId).catch(() => null);
      if (to ? !now || now.date !== to.date || now.start !== to.start : !!now) { await fail(tellAt, "The event changed since · Check it first"); return; }
      if (!person) { await fail(tellAt, "That contact is gone"); return; }
      if (!person.data.email) { await fail(tellAt, `${person.data.name} has no email on file · Add one and try again`); return; }
      const words = tellWords(person.data.name.split(/\s+/)[0]!, was.title, to ? { kind: "move", was: slotWords(was), now: slotWords(to) } : { kind: "cancel", was: slotWords(was) });
      putComposeDraft({ to: person.data.email, subject: words.subject, body: words.body });
      if (!composeDraftHolds(words.body)) { await fail(tellAt, "The draft could not be saved on this phone"); return; }
      setEmailDraft({ to: person.data.email, name: person.data.name, body: words.body });
      run.states[tellAt] = "done";
      // Not an action receipt: a green "Done" under a message nobody has sent would say it went (seen in the app, 24 December 2026).
      await say("jarvis", `Draft for ${person.data.name} · Not sent\n\n${words.body}`, { kind: "records", refs: [{ kind: "person", id: person.id, label: person.data.name }] });
    }
    const watchAt = steps.findIndex((s) => s.kind === "watch");
    if (watchAt > 0 && run.states[watchAt] !== "done" && person) {
      if (await askFirst("Watch for a Reply?", `${person.data.name}\nAbout ${was.title}`, "Watch")) {
        let id = "";
        if (!waitingStore || !waitingUid) { await fail(watchAt, "The watch could not be saved"); return; }
        const svc = new WaitingService(waitingStore, waitingUid);
        const made = await attemptWrite(async () => {
          id = await svc.create({ title: `Reply from ${person.data.name}`, waitingFor: `a reply about ${was.title}`, counterpartyDisplay: person.data.name, contactId: person.id, status: "open", startedAt: new Date().toISOString() });
        });
        if (!made || !id) { await fail(watchAt, "The watch could not be saved"); return; }
        run.states[watchAt] = "done";
        showToast({ message: "Watching for a Reply", actionLabel: "Undo", onAction: () => { void attemptWrite(() => svc.remove(id)); } });
      } else run.states[watchAt] = "refused";
    }
    planRun.current = null;
    if (steps.length > 1) await say("jarvis", standing(steps, run.states), { kind: "records" });
  };

  const send = async (retryOf?: string, say_?: Saying) => {
    const text = retryOf ?? (say_ ? say_.text || say_.files.map((f) => f.name).join(", ") : "");
    if (!text || busy) return;
    if (say_) pastedWords.current = say_.pasted;
    const pasted = !!pastedWords.current && text.includes(pastedWords.current);
    if (!pasted) pastedWords.current = null;
    sending.current = text;
    spoke.current = false;
    // He spoke: from here the foot is what he is looking at, the first words of the day included.
    atFoot.current = true;
    setBusy(true);
    setRetryText(null);
    setHandText(null);
    setUnread(null);
    // NO TURN HANGS (Dave, 23 December 2026: "It's just froze not doing anything?"). Whatever it is waiting on, a turn ends in an answer or in
    // a plain line that says what went wrong. A card he has not answered and an answer he can stop are not hangs.
    const mine = ++turn.current;
    let clock = setTimeout(function late() {
      if (turn.current !== mine) return;
      if (approvalStop.current || asking.current) { clock = setTimeout(late, TURN_MS); return; }
      turn.current++;
      setBusy(false);
      setRetryText(text);
      void say("jarvis", "I couldn't reach your records in time · Check your connection and try again", { kind: "error" }).catch(() => {});
    }, TURN_MS);
    try {
      if (say_) {
        setSaying(boxKey, say_.id, "saving");
        const files = say_.files.map((f) => ({ name: f.name, mime: f.mime, held: f.id }));
        // The message this line answers (chat/replyTo.ts): carried on the line, and taken off the box as it goes.
        const answers = takeReply(thread);
        const line = { role: "user" as const, text, ...(files.length ? { files } : {}), ...(answers ? { reply: answers } : {}) };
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
        if (say_?.files.length) { await withFiles(say_, history); return; }
        if (!pasted && await toTheTeam(text, history, about)) return;
        if (turn.current !== mine) return;
        if (!pasted && !about && await sayASet(text)) return;
        if (!pasted && await coachSays(text, about?.kind === "workout" ? about.id : null)) return;
        if (await readFirst(text)) return;
        void sideBySide(text);

        // "Actually 5:30" right after a move is the same event again, and money he says he spent goes to his tracker: the AI has no hands for either.
        const again = lastMove.current && Date.now() - lastMove.current.at < 10 * 60_000 ? readMoveAgain(text) : null, moved_ = lastMove.current;
        lastMove.current = null;
        // "What time?" answered with a clock and nothing else: the line he was asked about, read again with its time. Anything else
        // he says instead is read for itself, and the question is dropped.
        const owedTime = needTime.current;
        needTime.current = null;
        if (owedTime && !pasted && Date.now() - owedTime.at < 5 * 60_000) {
          const at = /^(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.?|p\.m\.?)?|noon|midnight)$/i.exec(text.trim().replace(/[.!]+$/, ""));
          if (at) { await send(`${owedTime.text.replace(/[.!?]+$/, "")} at ${at[1]}`); return; }
        }
        // One sentence, more than one thing, all of them the app's own to do: the plan, with the AI on or off.
        const steps = pasted ? null : readPlan(text, todayISO());
        if (steps) { await runPlan(text, steps, pasted); return; }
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
            lastCapture.current = null;
            const result = await tools.decision(words);
            if (result.state !== "proposed") {
              box.current?.give({ text });
              await say("jarvis", "Couldn’t prepare the decision · Nothing saved", { kind: "error" });
            }
            return;
          }
          const title = toolsOn ? fits(inboxTitle(text), 200) : null;
          if (title !== null) {
            lastCapture.current = null;
            if (!title || title.length > 200) {
              box.current?.give({ text });
              await say("jarvis", title ? "Use up to 200 characters for the task" : "What should the task say?", { kind: "records" });
              return;
            }
            const version = tools.store.limits.version;
            // "No approval card, ever" (Dave, 26 December 2026): the proposal is open for an instant before it is saved, and its card was
            // drawn for that instant. A test that expected the card passed only by catching it there.
            setOwning(!pasted);
            let result: Awaited<ReturnType<typeof tools.inbox>>;
            try {
              result = await tools.inbox(title);
              if (result.state === "proposed") await ownNow(result.proposalId, version, pasted);
            } finally { setOwning(false); }
            if (result.state !== "proposed") {
              box.current?.give({ text });
              await say("jarvis", "Couldn’t prepare the task · Nothing added", { kind: "error" });
            }
            return;
          }

          // A CORRECTION EDITS WHAT WAS JUST CAPTURED (Dave, 2026-10-27: "no, Josh Rudd" was saved as a second task). Read before anything else
          // can take the line, and never handed to the capture lane: it fixes the item, or says it could not and offers the manual buttons.
          const prevCapture = lastCapture.current;
          lastCapture.current = null;
          const lead = prevCapture && Date.now() - prevCapture.at < 10 * 60_000 ? correctionLead(text) : null;
          if (prevCapture && lead) {
            const people = (await peopleSvc.list().catch(() => [])).map((p) => ({ id: p.id, name: p.data.name, ...(p.data.aliases?.length ? { aliases: p.data.aliases } : {}) }));
            const c = resolveCorrection(lead, people);
            const got: { fixed: Fixed | null } = { fixed: null };
            // His own correction of what he just saved is his own words: applied at once (26 December 2026). An event keeps its card.
            if (toolsOn && (pasted || prevCapture.entity.kind === "event") && !await askFirst("Apply Correction", prevCapture.entity.title + " · " + text)) return;
            const wrote = await attemptWrite(async () => { got.fixed = await applyCorrection(c, prevCapture.entity, { tasks: tasksSvc, schedule }); });
            if (!wrote) { lastCapture.current = prevCapture; return; }
            const f = got.fixed;
            if (f) {
              lastCapture.current = { entity: f.entity, at: Date.now() };
              haptics.confirm();
              await say("jarvis", f.words, { kind: "action", refs: [{ kind: f.entity.kind, id: f.entity.id, label: f.entity.title }] });
              showToast({ message: "Fixed", actionLabel: "Undo", onAction: () => void attemptWrite(f.undo) });
            } else {
              lastCapture.current = prevCapture;
              setUnread(text);
              await say("jarvis", "I couldn't tell what to fix · Nothing was saved", { kind: "records" });
            }
            return;
          }


          // C-52 (Astra, 2026-09-12): a decision said out loud. Before the
          // parsers, because none of them reads "use X instead of Y" as one
          // and the capture lane would file it without its why or the option
          // it closed. Deterministic, user turn only (law 9), a receipt with
          // Undo, nothing sent, nothing made a rule.
          if (decisionsSvc) {
            // A failure bubble is not something JARVIS proposed, so a "yes" never resolves against one.
            const prevJ = [...history].reverse().find((m) => m.data.role === "jarvis" && m.data.provenance?.kind !== "error");
            const mine = [...history].reverse().find((m) => m.data.role === "user");
            const cap = detectDecision({ role: "user", text }, prevJ ? { role: "assistant", text: prevJ.data.text } : null);
            if (cap) {
              if (toolsOn && !await askFirst("Save Decision", [cap.decision, cap.why, cap.ruledOut].filter(Boolean).join(" · "))) return;
              let id: string | null = null;
              const okD = await attemptWrite(async () => {
                id = await decisionsSvc.create({
                  decision: cap.decision,
                  ...(cap.ruledOut ? { ruledOut: cap.ruledOut } : {}),
                  ...(cap.why ? { why: cap.why } : {}),
                  source: { kind: "chat", ...(mine ? { entityId: mine.id } : {}), at: new Date().toISOString() },
                });
              });
              if (okD && id) {
                const savedId: string = id;
                logAnswered("capture");
                await say("jarvis", `Saved decision · ${cap.decision}`, { kind: "action", refs: [{ kind: "decision", id: savedId, label: cap.decision }] });
                showToast({ message: "Saved decision", actionLabel: "Undo", onAction: () => void attemptWrite(() => decisionsSvc.remove(savedId)) });
                return;
              }
            }
          }

          // 1. Commands, before any AI call (cost guard).
          // SCHEDULE AS A VIEW (remodel stage 5, audit item 15). A cancel is put on an approval card first and nothing is written until it is
          // approved; a move in his own words is done at once with an Undo (settled 2026-12-22, over the card this lane had). A task that matches the same words keeps the old lane.
          const evChange = again && moved_ ? { kind: "move" as const, query: moved_.title, when: again } : readEventChange(asked);
          if (evChange) {
            const today = todayISO();
            // A repeat written before today is still on his calendar while it has a day to come.
            const everyEvent = await schedule.listEvents().catch(() => []);
            const repeats = (e: EventItem) => !!e.data.recurrence && e.data.recurrence !== "none";
            const events = everyEvent.filter((e) => (e.data.date >= today || (repeats(e) && !!nextOccurrence(e.data, today))) && (!again || e.id === moved_?.id));
            const hit = resolveTarget(events.map((e) => ({ id: e.id, text: e.data.title })), evChange.query);
            const taskCmd = parseCommand(asked);
            const taskHit = taskCmd && taskCmd.kind !== "draft" ? resolveTarget((await tasksSvc.listTasks().catch(() => [])).filter((t) => !t.data.done).map((t) => ({ id: t.id, text: t.data.text })), taskCmd.query) : { kind: "none" as const };
            if (hit.kind !== "none" && taskHit.kind === "none") {
              logAnswered("action");
              if (hit.kind === "choose") {
                await say("jarvis", "Which One? · Say More of Its Name", { kind: "records", refs: hit.options.map((o) => ({ kind: "event", id: o.id, label: o.text })) });
                return;
              }
              const ev = events.find((e) => e.id === hit.target.id)!;
              const was = { ...ev.data };
              const ref = [{ kind: "event", id: ev.id, label: was.title }];
              const home = homeZone();
              if (repeats(ev) && evChange.kind === "move") {
                // A REPEAT IS ASKED ABOUT, ALWAYS (10/10 item 20, Astra: "Preview one occurrence versus the series."). Which one he means
                // is not in his words, so both are shown as they would land, with what each collides with, and nothing moves before a tap.
                const occ = nextOccurrence(was, today);
                const to = occ ? landing({ ...was, date: occ }, evChange.when, today) : null;
                if (!occ || !to) { await say("jarvis", "When To? · Nothing Changed", { kind: "records", refs: ref }); return; }
                if (power.now().eventMove === "never") { await say("jarvis", POWER_NEVER.eventMove, { kind: "records", refs: ref }); return; }
                const hits = trueClashes(everyEvent, was, to, home, ev.id);
                const whole = to.date === occ;
                const t = fmtTime(to.start);
                const pick = await askWhich(lineCase(`Move ${was.title}?`), [
                  `This One · ${slotWords({ date: occ, start: was.start })} to ${slotWords(to)}`,
                  ...(hits[0] ? [clashWords(hits[0]) + (hits.length > 1 ? ` · ${hits.length - 1} More` : "")] : []),
                  whole ? `Every One · ${t.time} ${t.ap} From ${slotWords({ date: occ, start: to.start }).split(",").slice(0, 2).join(",")}` : "Every One · Change the Days on Its Sheet",
                ].join("\n"), "Just This One", whole ? "Every One" : undefined);
                if (!pick) { await say("jarvis", "Not Moved · Nothing Changed", { kind: "records", refs: ref }); return; }
                if (!await asShown(ev.id, was, ref)) return;
                if (pick === "yes") {
                  let copy: string | null = null;
                  const done = await attemptWrite(async () => {
                    await schedule.addExdate(ev.id, occ);
                    copy = await schedule.createEvent(was.title, { date: to.date, start: to.start, ...(to.end ? { end: to.end } : {}), ...(was.category ? { category: was.category } : {}), ...(was.location ? { location: was.location } : {}), ...carriedFields(was) });
                    if (!copy) { await schedule.removeExdate(ev.id, occ); throw new Error("not made"); }
                  });
                  if (!done || !copy) { await say("jarvis", "Not Saved · Check the Event", { kind: "error", refs: ref }); return; }
                  const made = copy as string;
                  const proof = await proofOf([() => schedule.event(made)]);
                  await say("jarvis", lineCase(`Moved ${was.title}, Now ${slotWords(to)}`) + "\nJust This One · The Rest Stay as They Were", { kind: "action", refs: [{ kind: "event", id: made, label: was.title }], ...(proof ? { proof } : {}) });
                  showToast({ message: lineCase(`Moved ${was.title}`), actionLabel: "Undo", onAction: () => { void (async () => {
                    const back = await attemptWrite(async () => { await schedule.deleteEvent(made); await schedule.removeExdate(ev.id, occ); });
                    if (back) await say("jarvis", lineCase(`Undone, ${was.title} Is Back to ${slotWords({ date: occ, start: was.start })}`), { kind: "records", refs: ref });
                  })(); } });
                  return;
                }
                // Every one, from this day on: the days already gone keep the time they had.
                let later: string | null = null;
                const done = await attemptWrite(async () => {
                  later = await schedule.splitFrom(ev.id, occ);
                  if (!later) throw new Error("not split");
                  if (!await schedule.editTime(later, to.start) || (to.end && !await schedule.editEnd(later, to.end))) throw new Error("not saved");
                });
                if (!done || !later) { await say("jarvis", "Not Saved · Check the Event", { kind: "error", refs: ref }); return; }
                const series = later as string;
                const proof = await proofOf([() => schedule.event(series)]);
                await say("jarvis", lineCase(`Moved Every ${was.title} to ${t.time} ${t.ap}`) + `\nFrom ${slotWords({ date: occ, start: to.start }).split(",").slice(0, 2).join(",")} · Was ${fmtTime(was.start).time} ${fmtTime(was.start).ap}`, { kind: "action", refs: [{ kind: "event", id: series, label: was.title }], ...(proof ? { proof } : {}) });
                showToast({ message: lineCase(`Moved Every ${was.title}`), actionLabel: "Undo", onAction: () => { void (async () => {
                  const back = await attemptWrite(async () => {
                    if (series === ev.id) { await schedule.editTime(ev.id, was.start); if (was.end) await schedule.editEnd(ev.id, was.end); }
                    else { await schedule.deleteEvent(series); await schedule.editUntil(ev.id, was.until ?? null); }
                  });
                  if (back) await say("jarvis", lineCase(`Undone, Every ${was.title} Is Back`), { kind: "records", refs: ref });
                })(); } });
                return;
              }
              if (was.recurrence && was.recurrence !== "none") {
                await say("jarvis", "It Repeats · Change It on Its Sheet", { kind: "records", refs: ref });
                return;
              }
              if (evChange.kind === "cancel") {
                const ok = await askFirst(lineCase(`Cancel ${was.title}?`), slotWords(was));
                if (!ok) { await say("jarvis", "Not Cancelled · Nothing Changed", { kind: "records", refs: ref }); return; }
                if (!await asShown(ev.id, was, ref)) return;
                await schedule.deleteEvent(ev.id);
                await say("jarvis", lineCase(`Cancelled ${was.title}`), { kind: "action" });
                showToast({ message: lineCase(`Cancelled ${was.title}`), actionLabel: "Undo", onAction: () => { void (async () => {
                  const back = await attemptWrite(async () => { if (!await schedule.recreateFrom(was, ev.id)) throw new Error("not restored"); });
                  if (back) await say("jarvis", lineCase(`Undone, ${was.title} Is Back`), { kind: "records", refs: ref });
                })(); } });
                return;
              }
              const to = landing(was, evChange.when, today);
              if (!to) {
                await say("jarvis", "When To? · Nothing Changed", { kind: "records", refs: ref });
                return;
              }
              // His own move is done at once, with a receipt and an Undo, where HE set that tier to You're Free (his own level, settled
              // 2026-12-22; each person's setting since 24 December 2026). Ask Me is the card; Never changes nothing and says where to change it.
              const moveTier = power.now().eventMove;
              if (moveTier === "never") { await say("jarvis", POWER_NEVER.eventMove, { kind: "records", refs: ref }); return; }
              // THE TRUE CONFLICT (item 20): what the new time really collides with, drives, repeats and the clock change counted. It never
              // blocks his move. The card says it where there is a card, the receipt says it either way, and one repair is offered after.
              const hits = trueClashes(everyEvent, was, to, home, ev.id);
              const clash = hits[0] ? clashWords(hits[0]) + (hits.length > 1 ? ` · ${hits.length - 1} More` : "") : "";
              const ok = (!pasted && moveTier === "free") || await askFirst(lineCase(`Move ${was.title}?`), `${slotWords(was)} to ${slotWords(to)}` + (clash ? "\n" + clash : ""));
              if (!ok) { await say("jarvis", "Not Moved · Nothing Changed", { kind: "records", refs: ref }); return; }
              if (!await asShown(ev.id, was, ref)) return;
              const moved = (to.date === was.date || await schedule.moveDay(ev.id, to.date))
                && (to.start === was.start || await schedule.editTime(ev.id, to.start))
                && (!to.end || to.end === was.end || await schedule.editEnd(ev.id, to.end));
              if (!moved) {
                await say("jarvis", "Not Saved · Check the Event", { kind: "error", refs: ref });
                return;
              }
              lastMove.current = { id: ev.id, title: was.title, at: Date.now() };
              const after = await schedule.event(ev.id).catch(() => null);
              const proof = await proofOf([() => schedule.event(ev.id)]);
              await say("jarvis", lineCase(`Moved ${was.title}, Now ${slotWords(to)}`) + "\nWas " + slotWords(was) + (clash ? "\n" + clash : ""), { kind: "action", refs: ref, ...(!pasted && moveTier === "free" ? { free: true as const } : {}), ...(proof ? { proof } : {}) });
              showToast({ message: lineCase(`Moved ${was.title}`), actionLabel: "Undo", onAction: () => { void (async () => {
                if (!await stillAs(ev.id, after)) { await changedSince(was.title, ref); return; }
                const back = await attemptWrite(async () => {
                  const ok = (to.date === was.date || await schedule.moveDay(ev.id, was.date))
                    && (to.start === was.start || await schedule.editTime(ev.id, was.start))
                    && (!was.end || to.end === was.end || await schedule.editEnd(ev.id, was.end));
                  if (!ok) throw new Error("not restored");
                });
                // The thread says so too: the receipt above it still reads Moved (22 December 2026).
                if (back) await say("jarvis", lineCase(`Undone, ${was.title} Is Back to ${slotWords(was)}`), { kind: "records", refs: ref });
              })(); } });
              // ONE REPAIR, WITH WHAT IT COSTS (item 20). A card, so nothing more moves without his tap; no room that day, no offer.
              const fix = hits.length && after ? repairFor(everyEvent, after, to, home, ev.id) : null;
              if (fix && after) {
                const ft = fmtTime(fix.slot.start), label = `${ft.time} ${ft.ap}`;
                const yes = await askFirst(lineCase(`Move ${was.title} to ${label} Instead?`), clash + "\n" + fix.costs.join(" · "), `Move to ${label}`);
                if (!yes) return;
                if (!await asShown(ev.id, after, ref)) return;
                const fixed = await schedule.editTime(ev.id, fix.slot.start) && (!fix.slot.end || await schedule.editEnd(ev.id, fix.slot.end));
                if (!fixed) { await say("jarvis", "Not Saved · Check the Event", { kind: "error", refs: ref }); return; }
                const proof2 = await proofOf([() => schedule.event(ev.id)]);
                const then = await schedule.event(ev.id).catch(() => null);
                await say("jarvis", lineCase(`Moved ${was.title}, Now ${slotWords(fix.slot)}`) + "\nNothing Overlaps", { kind: "action", refs: ref, ...(proof2 ? { proof: proof2 } : {}) });
                showToast({ message: lineCase(`Moved ${was.title}`), actionLabel: "Undo", onAction: () => { void (async () => {
                  if (!await stillAs(ev.id, then)) { await changedSince(was.title, ref); return; }
                  const back = await attemptWrite(async () => { if (!(await schedule.editTime(ev.id, to.start) && (!to.end || await schedule.editEnd(ev.id, to.end)))) throw new Error("not restored"); });
                  if (back) await say("jarvis", lineCase(`Undone, ${was.title} Is Back to ${slotWords(to)}`), { kind: "records", refs: ref });
                })(); } });
              }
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
            const matches = all.filter((p) => namePatterns(p.data.name).some((re) => re.test(cmd.query)));
            if (matches.length > 1) {
              await say("jarvis", "Which one?", { kind: "records", refs: matches.slice(0, 4).map((p) => ({ kind: "person", id: p.id, label: p.data.name })) });
              setChoice({ command: cmd, options: matches.slice(0, 4).map((p) => { const sub = chipArea(p.data.categoryIds?.[0])?.name ?? p.data.email; return { id: p.id, text: p.data.name, ...(sub ? { sub } : {}) }; }) });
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
              logAnswered("action");
              await runCommand(cmd, res.target);
              return;
            }
            // "Finish" and "complete" also open a task's own name. With no model to ask: the whole line being one of his tasks, or its
            // words naming exactly one, puts that task to him on the review card (never ticked on a guess); several are a chooser; and
            // one that names none of his goes on to be read as a new thing to do. Every other command with no exact task waits for the AI.
            const titled = cmd.kind === "complete" && !ai.available && /^\s*(?:finish|complete)\b/i.test(asked);
            if (!titled) handoff = true;
            else {
              const whole = open.filter((t) => exactTask(asked.replace(/[.!]+$/, ""), t.text));
              const one = whole.length === 1 ? whole[0]! : res.kind === "one" ? res.target : null;
              if (one) { logAnswered("action"); await runCommand(cmd, one); return; }
              if (res.kind === "choose") { await say("jarvis", "Which one?", { kind: "records" }); setChoice({ command: cmd, options: res.options }); return; }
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
            if (!await askFirst("Revoke This Decision?", revokePreview(target), "Revoke")) return;
            const ok = await attemptWrite(() => decisionsSvc.revoke(target.id));
            if (!ok) { await say("jarvis", "Couldn’t revoke it · Nothing changed", { kind: "error" }); return; }
            logAnswered("action");
            await say("jarvis", `Revoked · ${titleCase(target.data.decision)}`, { kind: "action", refs: [{ kind: "decision", id: target.id, label: target.data.decision }] });
            showToast({ message: "Revoked", actionLabel: "Undo", onAction: () => void attemptWrite(() => decisionsSvc.unrevoke(target.id)).then((back) => { if (back) void say("jarvis", `Back in Force · ${titleCase(target.data.decision)}`, { kind: "action", refs: [{ kind: "decision", id: target.id, label: target.data.decision }] }); }) });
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
          const ans = handoff || editAsk || chatter || !looksLikeQuestion(asked) ? null : await answerQuestion(asked, await snapshot());
          if (ans) {
            // The turn that a follow-up will resolve against next.
            if (!ans.choose) setPrior({ question: asked, ...(ans.provenance.refs ? { refs: ans.provenance.refs } : {}) });
            logAnswered("records");
            await say("jarvis", ans.text, ans.provenance);
            // UP-MIND-03: more than one person answers to that name. The
            // chips are the same bounded chooser the command path renders.
            if (ans.choose) setChoice({ question: text, options: ans.choose.map((o) => ({ id: o.id, text: o.text, ...(o.sub ? { sub: o.sub } : {}) })) });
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
          // What his own words saved as the turn went (dispatcher.ts, `own`). Said in ONE receipt with one Undo, and said whatever
          // became of the rest of the turn: a reply that failed half-way never hides a task that is already on his list.
          const ownMade: OwnMade[] = [];
          const flushOwn = () => ownReceipt(ownMade.splice(0));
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
              const version = tools.store.limits.version;
              const request = [...history].reverse().find(m => m.data.role === "user" && m.data.text === text);
              const reading = async (name: string) => {
                if (!request) throw new Error("Missing request");
                await chat.recordReads(request.id, [name]);
              };
              // HIS OWN TASKS SAVE AT ONCE (Dave, 26 December 2026). His own typed or spoken line that tells, lists or asks for a change:
              // a task the model reads out of it is saved by the app as it is read, and so is his correction of one he added minutes ago.
              // Pasted words may be somebody else's, and a question asked for nothing, so neither is this.
              const ownTurn = !pasted && !chatter && (handoff || !looksLikeQuestion(asked) || asksForChange(asked));
              // AS IT IS WRITTEN (line 19 of his list). Each telling of the answer so far is read by the rule the whole answer is read by
              // below (readingOf), and only its whole sentences that pass the claim filter are drawn (wordsSoFar): nothing unjudged
              // reaches the page. What is saved when the turn ends is worked out below exactly as it always was.
              const asks = asksForChange(text) || asksForChange(asked);
              const ask = (turns: ReturnType<typeof recentTurns>) => tools.run(turns, chatToolPrompt(contextToText(ctx), filedInstructions, ownTurn), reading, stop.signal, asOf,
                ownTurn ? (done, content) => { ownMade.push({ done, content }); } : undefined,
                (soFar, outs) => { const r = readingOf(outs, asks); arriving.hear(wordsSoFar(soFar, tools.tally(r.cardIds), r.strict, !r.reportOnly)); });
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
              // WHAT THE TURN ACTUALLY DID. The cards it put up, and where each stands now (the person may have tapped one while the model was
              // still writing). Nothing a tool does is a change until a tap, so a claim in the model's words that something was done is
              // never true: those sentences come out, and the thread says where the person really stands. A turn that is about changing
              // something is read strictly; one that only read the activity log is reporting earlier work, which is true and is left alone.
              const proposals = turn.outcomes.filter(o => o.state === "proposed");
              // What his own words saved in this turn is said first, in one receipt, by the app.
              const savedNow = await flushOwn();
              const lost = turn.outcomes.filter((o) => o.state === "failed" && o.code === "not_saved").length;
              if (lost) {
                setRetryText(text);
                await say("jarvis", lost === 1 ? "One task could not be saved · Try again" : `${lost} tasks could not be saved · Try again`, { kind: "error" });
              }
              if (!handoff && proposals.length === 1 && turn.ended === "answered" && (editAsk || asksForChange(text)) &&
                  await maybeFree(proposals[0]!.proposalId, version)) return;
              const { strict, reportOnly, cardIds } = readingOf(turn.outcomes, asks);
              const cards = tools.tally(cardIds);
              const said = reportOnly ? { text: turn.text, screened: false } : screenClaims(turn.text, cards, strict);
              if (turn.ended === "cap") {
                await answer("That took more lookups than one question gets · Try asking it a narrower way", { kind: "error" });
              } else if (said.screened || (!turn.text && cards.opened > 0)) {
                // Something is left to say, or the cards' own lines already said it all. What the model kept is still its answer; the line
                // after it is the app's.
                const line = notDoneLine(cards);
                const kept = said.screened ? said.text : line ?? "";
                if (kept) {
                  const cited = kept === line ? [] : citedRefs(kept, turn.outcomes);
                  await answer(kept, { kind: kept === line ? "records" : "ai", ...(cited.length ? { refs: cited } : {}) });
                }
              } else if (!turn.text) {
                // The receipt above is the answer when his tasks were saved and the model had nothing to add.
                if (!savedNow && !lost) {
                  setRetryText(text);
                  await answer("I didn't get an answer back · Try again", { kind: "error" });
                }
              } else {
                const cited = citedRefs(turn.text, turn.outcomes);
                await say("jarvis", turn.text, { kind: "ai", ...(cited.length ? { refs: cited } : {}) }, writtenId());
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
              // As it is written: whole sentences, as they will be saved. This lane saves the answer as it comes, so nothing is taken out here either.
              { kind: "chat", background: false, reads: [], asOf, signal: stop.signal, onWords: (soFar) => arriving.hear(wordsSoFar(soFar.trimStart(), tools.tally([]), false, false)) },
            ).catch((e: unknown) => { if (!stop.signal.aborted) arriving.hear(""); throw e; }), stop.signal);
            setPrior({ question: asked });
            logAnswered("ai");
            await answer(raw.trim(), { kind: "ai" });
          } catch (e) {
            await flushOwn().catch(() => 0);
            // HIS STOP KEEPS WHAT WAS WRITTEN: the sentences already on the page stay as the answer, and the line under them says it was
            // stopped, as it always has. Every other end takes them away: a half answer is never left looking finished.
            const written = arriving.take();
            if (stop.signal.aborted) {
              setRetryText(text);
              if (written && !ranOut) await say("jarvis", written, { kind: "ai" }, (wroteId.current = crypto.randomUUID()));
              await say("jarvis", ranOut ? "The AI took too long to answer · Try again" : "Stopped", { kind: ranOut ? "error" : "records" });
              return;
            }
            // 2026-10-24: this one sentence stood in for every way the AI can fail. Name the cause (credit, a spending limit, AI turned
            // off, a dropped connection); Try Again is offered only when a second try can actually help.
            const f = chatFailure(e);
            if (f.retryable) setRetryText(text);
            if (teamCanFix(e)) setHandText(f.text);
            // Long words are never lost to a failure: he can keep them as they are.
            if (text.length > 400) setUnread(text);
            await say("jarvis", text.length > 400 ? f.text + " · Your message is still here" : f.text, { kind: "error" });
          } finally {
            clearTimeout(limit);
            arriving.take();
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
          needTime.current = { text, at: Date.now() };
          await say("jarvis", "What time? · Nothing saved yet", { kind: "records" });
          return;
        }
        if (toolsOn && !ai.available && looksLikeEdit(asked)) {
          await saveLater(text, about);
          return;
        }
        // 4. Everything else is a capture: the Smart Paste pipeline, verbatim.
        const cats = await catsSvc.list().catch(() => []);
        // Phase 0.5 (behind memory_v1): Chat matches the same contacts Quick
        // Capture does, so a person named in a capture typed here is linked.
        const ps = flagOn("memory_v1") ? capturePeople(await peopleSvc.list().catch(() => [])) : undefined;
        let saved: Awaited<ReturnType<typeof smartPasteSave>> = [];
        let refusedFact = false;
        const unreadLines: string[] = [];
        // READ FIRST, THEN ASK, THEN SAVE (2026-12-22). The card is drawn from exactly what will be saved. One plain task for his own inbox
        // does not ask while his free grant is on: it goes the way "add X to my inbox" goes, with the same limit, receipt and Undo.
        let settledAs = null as "free" | "declined" | "never" | "parked" | null;
        // His own words save an event at once (Dave, 2026-12-22). Pasted words may be somebody else's, so they are shown.
        let receipt: string | null = null, billNote: string | null = null;
        const confirm = async (plan: PlannedSave[]) => {
          const all = await peopleSvc.list().catch(() => []);
          const names = { area: (id: string) => cats.find((c) => c.id === id)?.data.name, person: (id: string) => all.find((x) => x.id === id)?.data.name };
          // HIS OWN WORDS SAVE AT ONCE (Dave, 26 December 2026; his five calls of 21 December: "his own words save tasks, notes,
          // reminders and Waiting items at once"). A task, a reminder (a task with its time) or a note he typed or said himself is
          // saved as it was read, with the receipt and Undo, and no card. An event keeps his own tier just below; money, a fact for
          // the Brain, a decision and a contact's card were not in his list and still ask; pasted words still ask.
          if (!pasted && plan.length > 0 && plan.every((p) => p.kind === "task" || p.kind === "note")) { receipt = planLines(plan, names); return true; }
          const plain = tools.store.limits.remaining ? plainInboxTask(plan) : null;
          if (plain) {
            const version = tools.store.limits.version;
            const p = await tools.inbox(plain.text, plain.due);
            if (p.state === "proposed") {
              const made = await maybeFree(p.proposalId, version);
              if (typeof made === "object") lastCapture.current = { entity: { id: made.id, kind: "task", title: made.label, ...(plain.due ? { date: plain.due } : {}), raw: text }, at: Date.now() };
              // Not made free (the grant ended just now): its own card is up, and it is the one he answers.
              settledAs = "free";
              return false;
            }
          }
          // His own typed event: at once where HE set that to You're Free, a card at Ask Me, nothing at Never. Pasted words always ask.
          if (!pasted && typedEvents(plan)) {
            const tier = power.now().eventAdd;
            if (savesRightAway(plan, tier)) { receipt = planLines(plan, names); return true; }
            if (tier === "never") { settledAs = "never"; return false; }
          }
          const card = planCard(plan, names);
          const yes = await askFirst(card.title, card.preview);
          // His next line came in over the card: that is not a no. The words are kept, and nothing is saved until he says.
          if (!yes) settledAs = pushedAside.current ? "parked" : "declined";
          return yes;
        };
        const ok = await attemptWrite(async () => {
          // The genome rides along (Quick Add, handoff 5.0): "I never work out
          // on Sundays" typed into chat is a fact about the person, and the one
          // box that answers, acts and captures now also remembers.
          saved = await smartPasteSave(text, {
            ai, gather, tasks: tasksSvc, schedule, notes, categories: cats, today: todayISO(),
            ...(strands ? { strands } : {}),
            // UP-MIND-08 (2026-09-05): "we're going with Ridgeline" typed into
            // Chat lands in the Decisions log, and "Marco is my dentist"
            // updates his card, the same as through Quick Add.
            ...(decisionsSvc ? { decisions: decisionsSvc } : {}),
            peopleSvc,
            ...(ps ? { people: ps } : {}),
            ...money,
            onBillNote: (m) => { billNote = m; },
            onFactRefused: () => { refusedFact = true; },
            // J-01: where the rules cannot read a line and the AI cannot be asked, nothing is saved (it used to become a task).
            onUnread: (l) => { unreadLines.push(l); },
            ...(toolsOn ? { confirm } : {}),
          });
        });
        if (!ok || settledAs === "free") return;
        if (settledAs === "never") { await say("jarvis", POWER_NEVER.eventAdd, { kind: "records" }); return; }
        if (settledAs === "parked") return; // kept at the end of the turn, below
        if (settledAs === "declined") {
          if (liveOwner.current === owner) await say("jarvis", "Left It Alone · Nothing Was Saved", { kind: "records" });
          return;
        }
        if (saved.length === 0 && unreadLines.length > 0) {
          // THE BRAIN CANNOT RUN: SAY SO, AND OFFER THE MANUAL PATH. Try Again where a second try can work, and for one line the two
          // chips that let the person say what it is.
          // Kept for later, and still his to file by hand right now: the two chips save it as it is.
          if (await saveLater(text, about) && unreadLines.length === 1) setUnread(text);
          return;
        }
        if (saved.length === 0) {
          await say("jarvis", refusedFact ? "The Brain is full · Prune it in What HAiGEN Knows" : billNote ?? "Nothing to save in that", { kind: "records" });
          return;
        }
        logAnswered("capture");
        haptics.confirm();
        const first = saved[0]!;
        // The item a correction in the next turn would edit: one task or event, never a paste of several.
        lastCapture.current = saved.length === 1 && (first.kind === "task" || first.kind === "event") ? { entity: first, at: Date.now() } : null;
        // Read back what was just made: it is the proof on the receipt, and what an Undo must still find before it takes anything away.
        const readBack = (s: SavedEntity) => (s.kind === "event" ? schedule.event(s.id) : s.kind === "task" && !s.bill && !s.expense ? tasksSvc.task(s.id) : Promise.resolve(true as unknown)) as Promise<unknown>;
        const asSaved = new Map<string, string>();
        for (const s of saved) if (s.kind === "event" || (s.kind === "task" && !s.bill && !s.expense)) { const r = await readBack(s).catch(() => null); if (r) asSaved.set(s.id, JSON.stringify(r)); }
        const proof = await proofOf(saved.map((s) => () => readBack(s)));
        await say(
          "jarvis",
          saved.length === 1
            // A fact is not "saved" the way a task is: it was remembered. The
            // receipt says which, because the two land in different places.
            ? (first.kind === "fact" ? `HAiGEN will remember that: ${first.title}` : `Saved: ${receipt ?? first.title}`)
            : `Saved ${saved.length} items` + (receipt ? "\n\n" + receipt : ""),
          { kind: "action", refs: saved.map((s) => ({ kind: s.kind, id: s.id, label: s.title })), ...(receipt ? { free: true as const } : {}), ...(proof ? { proof } : {}) },
        );
        // THE FIRST THING A NEW PERSON SAVES is answered once with where it is, how to change it and the words that find it (10/10 item 28).
        if (newHere && main && owner) {
          setNewHere(false);
          closeFirstWin(owner);
          const made = saved.length === 1 && first.kind === "task" && !first.bill && !first.expense ? await tasksSvc.task(first.id).catch(() => null) : null;
          const line = saved.length === 1 ? firstWinLine({ kind: first.bill || first.expense ? "bill" : first.kind, title: first.title, due: made?.due ?? null, ...(first.date ? { date: first.date } : {}), ...(first.start ? { start: first.start } : {}) }, todayISO()) : null;
          if (line) await say("jarvis", line, { kind: "records" });
        }
        // J-01: some lines of a paste were read and some could not be; the ones that could not were not saved, and the thread says so.
        if (unreadLines.length > 0) {
          await say("jarvis", `Not saved · I couldn't read ${unreadLines.length === 1 ? "one line" : "more than one line"} without the AI`, { kind: "records" });
        }
        // S4-Q23 (2026-09-04): provLine below has always printed "Done · Undo
        // on the toast" for this reply, and nothing here ever raised one, on
        // every kind of capture chat can produce, facts included. A told-rank
        // fact is the highest-priority thing JARVIS remembers, which makes an
        // untappable Undo the most consequential case of this bug, not the
        // only one. undoSaved already handles every kind (Quick Capture's own
        // Undo button calls the same function), so this is wiring an existing
        // capability to the reply that already promised it, not new behaviour.
        const justSaved = saved;
        showToast({
          message: justSaved.length === 1 ? "Saved" : `Saved ${justSaved.length} items`,
          actionLabel: "Undo",
          onAction: async () => {
            await attemptWrite(async () => {
              // UP-MIND-08: the two new kinds undo too. A decision record
              // is removed; a person's card is put BACK to what it held,
              // never deleted, because it almost always existed first.
              let left = 0;
              for (const s of justSaved) {
                // Edited since it was saved: his newer edit stands, and the Undo says it left it alone.
                const kept = asSaved.get(s.id);
                if (kept !== undefined && JSON.stringify(await readBack(s).catch(() => null)) !== kept) {
                  left++;
                  if (liveOwner.current === owner) await say("jarvis", lineCase(`${s.title} Changed Since · Undo Left It Alone`), { kind: "records", refs: [{ kind: s.kind, id: s.id, label: s.title }] });
                  continue;
                }
                await undoSaved(s, {
                  tasks: tasksSvc, schedule, notes, ...money,
                  ...(strands ? { strands } : {}),
                  ...(decisionsSvc ? { decisions: decisionsSvc } : {}),
                  peopleSvc,
                });
              }
              if (receipt && left < justSaved.length && liveOwner.current === owner) await say("jarvis", left ? "Undone · The Rest Is Left as It Is" : "Undone · Nothing Is Saved", { kind: "records" });
            });
          },
        });
      } catch {
        // The bubble is in the thread; what failed is reading the records
        // behind the reply (listTasks, the snapshot, a reply's own write).
        // Silence here read as "JARVIS ignored me", so it says so instead.
        spoke.current = true;
        showToast({ error: true, message: "Couldn't reach your records · Try again" });
      } finally {
        // NEVER SILENCE. Whatever lane a line went down, it ends in words or a card.
        if (turn.current === mine && !spoke.current && liveOwner.current === owner && !tools.store.list().some((p) => p.state === "open") && (await chat.list().catch(() => [])).at(-1)?.data.role === "user") {
          setRetryText(text);
          await say("jarvis", "I don't have an answer for that yet · Nothing was changed", { kind: "records" }).catch(() => {});
        }
      }
    } finally {
      clearTimeout(clock);
      // HIS WORDS ARE NEVER LOST BECAUSE A CARD APPEARED (Dave, 26 December 2026). The card this line was waiting on was set aside by
      // his next line, not by his no: the line is kept as Saved for Later, and is offered again when he has stopped.
      if (pushedAside.current) {
        pushedAside.current = false;
        if (liveOwner.current === owner) await saveLater(text, about, true).catch(() => false);
      }
      if (turn.current === mine) { asking.current = false; setBusy(false); }
      // Whatever this turn did not file goes to its line.
      if (say_?.files.length) { releaseOwed(say_.id); payUp.current(); }
    }
  };
  const sendRef = useRef(send);
  sendRef.current = send;
  // One at a time, in the order he sent them.
  const next = said_.find((x) => x.state === "next");
  useEffect(() => { if (!busy && next) void sendRef.current(undefined, next); }, [busy, next?.id]);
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
      const read = screenClaims(raw, tools.tally([]), true).text.trim();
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
  const dayMs = dayStart.getTime();
  const isEarlier = useCallback((m: ChatMessage) => main && Date.parse(m.data.ts) < dayMs, [main, dayMs]);
  const earlier = msgs.filter(isEarlier);
  const openPast = useCallback(() => setPast(true), []);
  const shown = main ? msgs.filter((m) => !isEarlier(m)) : msgs;
  // The newest answer wears its actions. Try Again is there only for the AI's own words: a receipt or an answer read from his records
  // would come out the same, and asking twice for a change could make it twice.
  const newestAnswer = shown.at(-1)?.data.role === "jarvis" ? shown.at(-1) : undefined;
  const askedBefore = newestAnswer?.data.provenance?.kind === "ai" ? [...shown].reverse().find((m) => m.data.role === "user")?.data.text ?? null : null;
  // A KEY REDRAWS THE BOX, NEVER THE THREAD: the lines are kept as drawn until the conversation itself changes. What a line can do is read from
  // `now`, so a kept line never acts on an old page.
  const now = useRef({ send, openMessageFiling, checkHold, onOpen, putInBox, tap });
  now.current = { send, openMessageFiling, checkHold, onOpen, putInBox, tap };
  const onSend = useCallback((m: Sent) => now.current.tap(m), []);
  const onStop = useCallback(() => thinking?.abort(), [thinking]);
  const hold = useCallback((m: ChatMessage) => now.current.checkHold(m), []);
  const row = (m: ChatMessage) => (
    <ChatMessageRow
      key={m.id}
      m={m}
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
   
  const lines = useMemo(() => shown.map(row), [msgs, today, busy, main, !!onOpen, !!brainMemory]);
   
  const earlierLines = useMemo(() => (past ? earlier.map(row) : null), [past, msgs, today, busy, !!onOpen, !!brainMemory]);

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
          ...msgs.filter(m => m.data.reads?.length).slice(-5).reverse().map(m => ({ key: m.id, icon: "read" as const, label: "Read · " + m.data.reads!.join(", ").replaceAll("_", " "), value: new Date(m.data.ts).toLocaleDateString() })),
        ]} />}
      {/* The shell's own bar names the conversation, so only a chat drawn without one (a separate chat's tools stay with it) has a head. */}
      {thread === undefined ? <PageHeader title="Chat" headActions={toolsOn && <button type="button" className="nav-action-text" onClick={() => setPanel("tools")}>Chat Tools</button>} hero={<div className="pagehead-title">HAiGEN</div>} />
        : thread && <div className="core-tools chat-thread-tools">
          {toolsOn && <CoreDoor mark={lineMark("ai")} onClick={() => setPanel("tools")}>Chat Tools</CoreDoor>}
          {msgs.length > 0 && <CoreDoor mark={lineMark("search")} onClick={() => openChatTool("search")}>Search This Chat</CoreDoor>}
          {msgs.length > 0 && onDeleteThread && <CoreDoor mark={lineMark("trash")} onClick={() => setDeleting(true)}>Delete This Chat</CoreDoor>}
        </div>}
      {record && goTo && <RecordDoor open={record} onEdit={(r) => goTo(r.kind === "job" ? "room" : r.kind, r.id)} onClose={() => setRecord(null)} readJobs={readJobs} />}
      {deleting && onDeleteThread && <OptionsSheet title="Delete This Chat?" onClose={() => setDeleting(false)} rows={[
        { key: "delete", icon: "trash", label: "Delete Every Message in It", onClick: () => { setDeleting(false); onDeleteThread(); } },
        { key: "keep", icon: "back", label: "Keep It", onClick: () => setDeleting(false) },
      ]} />}
      {/* Outside the thread on purpose: the thread is a scroll box of its own (it never scrolls, but a pinned line inside it had nothing to
          stay against and slid away with the page). */}
      <ConversationTools msgs={msgs} thread={thread} isEarlier={isEarlier} openEarlier={openPast} {...(goTo ? { onRoom: () => goTo("room", "") } : {})} />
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
        {/* The answer as it is written (chat/LiveAnswer.tsx): where the saved answer will stand, in its own look, so the swap moves nothing. */}
        <LiveAnswer text={arriving.text} foot={atFoot} />
        {/* The handover (chat/HandoverLine.tsx): one line of what needs him first, when he opens the main conversation. Never while he is
            talking or typing, never over a card. Not a message: nothing of it is saved or sent to the model. */}
        {main && goTo && <HandoverLine hold={capturing || busy || anyCard} said={lastSaid(msgs)} open={() => goTo("needs", "")} />}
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
        {/* d · Clarification, B, Labeled rows (Dave's final picks, 2026-12-18) */}
        {choice && !capturing && (<>
          <ChooseRows rows={choice.options.map((o) => ({ id: o.id, label: o.text, ...(o.sub ? { sub: o.sub } : {}) }))}
            onPick={(id) => { const o = choice.options.find((x) => x.id === id); if (o) void pickChoice(o); }} />
          <div className="chip-row chip-picker-open">
            <div className="chip" role="button" tabIndex={0} onClick={() => setChoice(null)}>Never Mind</div>
          </div>
        </>)}
        {/* THE CARDS: a change the model asked for, shown whole, waiting for a tap. Not stored: they last five minutes and no longer. */}
        {approval && !capturing && <AskCard name="Approval Required" lines={[approval.title, ...approval.preview.split("\n")]} yes={approval.yes ?? "Approve"} danger={/^(delete|cancel)\b/i.test(approval.title)}
          onYes={() => approval.answer(true)} onNo={() => approval.answer(false)} {...(approval.also ? { also: approval.also, onAlso: () => approval.answer("also") } : {})} />}
        {/* SAVED FOR LATER, BROUGHT BACK (10/10 item 11): the oldest waiting line, with the day it meant. A day that has passed is never acted on. */}
        {(() => {
          const waiting = !busy && !approval && !review && !choice && !capturing ? laterOpen(msgs) : [];
          const w = ai.available ? waiting[0] : waiting.find((l) => l.later.aside);
          if (!w) return null;
          const r = readLater(w.later, todayISO(), hhmm());
          return <AskCard name="Saved for Later" lines={laterLines(w.later, r)} yes={r.stale ? "Say It Again" : "Do It Now"} no="Drop It"
            onYes={() => void answerLater(w.id, w.later.text, r.run, r.stale ? "box" : "do", !!w.later.aside)} onNo={() => void answerLater(w.id, w.later.text, null, "drop")} />;
        })()}
        {review && review.who === owner && !capturing && <AskCard name="Review Task Change" danger={review.cmd.kind === "deleteTask"}
          lines={[review.cmd.kind === "deleteTask" ? "Delete this task?" : review.cmd.kind === "reschedule" ? "Move to " + review.cmd.when + "?" : "Complete this task?",
            review.target.text, (review.before.category || "My Inbox") + " · " + (review.before.due || "No due date")]}
          yes={review.cmd.kind === "deleteTask" ? "Delete Task" : review.cmd.kind === "reschedule" ? "Move Task" : "Mark Done"}
          onYes={() => void runCommand(review.cmd, review.target, review)} onNo={() => setReview(null)} />}
        {/* e · Multiple requests, A, Next action (Dave's final picks, 2026-12-18): each card stays its own approval */}
        <NextAction steps={capturing || owning ? NO_CARDS : tools.proposals} label={(card) => cardLines(card.content)[1] ?? cardLines(card.content)[0] ?? "Change"} render={(card) => <ProposalCards key={card.id}
          proposals={[card]}
          onApprove={(p) => void approveCard(p)}
          onCancel={(p) => void cancelCard(p)}
          onDismiss={(p) => tools.dismiss(p.id)}
        />} />
        {/* While the model looks things up, one honest line of what is being looked at. Not stored: it is gone when the answer lands.
            The three dots before it move (27 December 2026): still words were the only sign of life for as long as an answer took, and a
            long one read as stuck. They are drawn, never read out, and stand still under Reduce Motion. */}
        {!arriving.text && (tools.working || thinking || (slow && !approval)) && (
          <div className="chat-bubble chat-jarvis chat-thinking" role="status" aria-live="polite"><div className="chat-text"><span className="chat-live" aria-hidden="true"><i /><i /><i /></span>{tools.working ?? (thinking ? "Thinking" : "Looking")}…</div></div>
        )}
        {/* 2026-10-24: Try Again only after a failure that asking again can fix: a button that cannot work would be the old "Try again"
            lying in a new place. 26 December 2026 ("Just don't give me problems without solutions all day"): a failure only the team can
            mend (the account out of credit, a refused key) carries Hand It to the Team instead of nothing. His own limit and his own
            switch carry neither: their words say where they are moved. */}
        {(retryText || unread || (handText && canHandOff())) && !busy && (
          <div className="chip-row chat-refs">
            {retryText && <button type="button" className="chip chip-act" onClick={() => void send(retryText)}>Try Again</button>}
            {handText && canHandOff() && <button type="button" className="chip chip-act" onClick={() => { const w = handText; void handOff(w, "The Conversation").then((ok) => { if (ok) setHandText(null); }); }}>{HAND_OFF}</button>}
            {unread && <button type="button" className="chip" onClick={() => void saveUnread("task")}>Save as Task</button>}
            {unread && <button type="button" className="chip" onClick={() => void saveUnread("note")}>Save as Note</button>}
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
        {shown.length === 0 && !coach && !busy && !approval && !review && !choice && !tools.proposals.length && (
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
      {replying && <div className="chat-about" data-replying>
        <button type="button" className="chat-about-name" onClick={() => jumpToMessage(replying.id)}><CornerUpLeft className="ic" /><span className="chat-about-words">Replying to {replying.role === "user" ? "You" : "HAiGEN"}: {replying.text}</span></button>
        <button type="button" className="shell-btn" aria-label="Stop Replying" onClick={() => clearReply(thread)}><XClose className="ic" /></button>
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
