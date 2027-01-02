import { holdReload } from "../shared/reloadWhenSafe";
import { isProviderError } from "../ai/providerFailure";
import { KindGlyph, kindOf } from "../shared/anatomy";
import { LEAVE_IT } from "./smallTalk";
import { readJustDone } from "./justDone";
import { fitForAI, FIT_PLAIN, FIT_STEPS, FIT_TOOLS, readNeverMind, readOffIt, readTakeBack, readUndo } from "./readLine";
import { weekdayShortDate } from "../shared/dateFormat";
import { displayed, listPreview, listTarget, multiline } from "./listFollow";
import { takeFromList, type ListRead } from "./listTake";
import { onLines } from "../paste/listRows";
import { wroteToHim } from "../paste/block";
import { ruleFor } from "./ownRule";
import { lineCase } from "../shared/casing";
import type { TaskItem } from "../tasks/TasksService";
import { wholeLine, jobsIn, type Part } from "./wholeLine";
import { otherWay } from "./otherWay";
import { loaded } from "./accounted";
import { asTyped, bareWords } from "./plainWords";
import { alike, stem, wordsIn } from "./stems";
import { tailOff } from "./toThePoint";
import { datedFrom } from "../paste/when";
import { wantsDone } from "./alsoHeard";
import { HEARD, type LineContext, type Refs } from "./oneThing";
import { makeDesk, namesOf, startsOf, whoOf, type Desk } from "./desk";
import { fromRecords, theirSide } from "./askRecords";
import { PLACE_JOB } from "./records/weather";
import { writeCoords } from "../weather/weather";
import { useElsewhere } from "./useElsewhere";
import type { Elsewhere } from "./records/world";
import { meant } from "./meant";
import { namedIn, threadFor } from "./thread";
import { isLong, longPaste, longPick } from "./longPaste";
import { handOpen, handWords, wantsAnswer, type Hand, type HandWhy } from "./hand";
import { useHeld } from "./useHeld";
import { beginTurn, endTurn, unfinished } from "./turnMark";
import { idsFrom } from "./sameId";
import { asksForWords, deadEnd, holdsSomething } from "./tools/deadEnds";
import { doneGroups, recordRows, undoRecord } from "./record";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, useMemo } from "react";
import { createPortal } from "react-dom";
import { refileWith, type Undo } from "./refile";
import PageHeader from "../shared/PageHeader";
import { ArrowDown, CornerUpLeft, Type, Volume2, X as XClose } from "../shared/icons";
import { RecordDoor, type JobProof } from "../core/recordViews";
import { continuityOverview } from "../hub/hubClient";
import { STAGE_WORDS } from "../hub/stages";
import type { RecordRef } from "../core/RecordSheet";
import { clearAbout, openChat, readAbout, useAboutRecord, type AboutRecord } from "./aboutRecord";
import ConversationTools from "./ConversationTools";
import { jumpToMessage, openChatTool, oweJump } from "./chatTools";
import { clearReply, giveReply, replyForModel, takeReply, useReply } from "./replyTo";
import { answeredWith, cameToNothing, insteadOf, onlySaid, setInstead, takesOn, takeThePlaceOf, turnOf, useInstead } from "./inPlaceOf";
import { readFrom, type Quoted } from "./quoted";
import { readKeepThat } from "./keepThat";
import HandoverLine from "./HandoverLine";
import { lastSaid } from "../deliver/handover";
import { useFreshLists } from "../data/useFreshLists";
import { COACH_THREAD } from "./coachThread";
import { COACH_PRIVATE, COACH_UNREAD, coachInstructions, coachScene } from "../gym/coach";
import { healthIsPrivate } from "../categories/privateAreas";
import { actOf, askOf, canUndo, CARD_MS, CUT_OFF_MS, didThings, filledIn, isOpen, jobsOf, keepAct, saidBy, wasCutOff, type Ask, type AskOption } from "./ask";
import AskLine, { PlanLine, type LineAct } from "./AskLine";
import { useAsks } from "./useAsks";
import { useIdeas } from "./useIdeas";
import { askedOf, flaggedBy, withThem } from "./flagged";
import { handLines } from "./records/flagged";
import { answerAndMore, saidToCard } from "./saidToCard";
import { pullMemory, readMemory, resumed as suggestAgain, stopped as stopSuggesting, writeMemory } from "../suggest/behaviour";
import { recheckStale, watchWaiting } from "../email/followUpRead";
import { tokenOf } from "../today/EmailToday";
import { emailsOf } from "../people/contactMethods";
import type { Placed, PlanJob } from "./asks";
import { addsOf, filedAs, keepAs, outcomeOf } from "./build";
import { planLines } from "./capturePlan";
import { whichNamed } from "./matching";
import { lastDone, madeJustNow, onList } from "./lastDone";
import { eventFacts } from "./tools/changes";
import { slotOf, type ProposalContent, type ProposalTool } from "./tools/proposals";
import type { Executed } from "./tools/execute";
import { asHis, asksBack, leftOff } from "./tools/own";
import { shortDate, weekdayLongDate } from "../shared/dateFormat";
import { canSpeak, speak, stopSpeaking } from "../messages/readAloud";
import { useUserId, useSettings, useChat, useTasks, useSchedule, useNotes, useCategories, useOptionalStrands, useOptionalDecisions, useOptionalLedger, useOptionalTracker, useOptionalMoney, useOptionalMetrics, usePeople, useOptionalFiles, useFileStore, useOptionalGym, useOptionalBrainMemory, useOptionalGoals, useOptionalProjects, useOptionalTrash, useOptionalRules, useStore } from "../data/NotesProvider";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { routeFile, saidWhere, parseRouteAnswer, ROUTE_PROMPT, DESTINATION_LABEL, isPdf, type FileDestination } from "../files/route";
import { fileStem, sizeLabel } from "../files/types";
import { buildVisionMessage, type AIBlock, type AIMessage } from "../ai/AIService";
import { encodeImageForVision } from "../shared/imageEncode";
import { getAIControl, getAIReads, readsStamp } from "../ai/levelStore";
import { notFromPrivate, refsOpen, saidForAI } from "../ai/whatItSees";
import { anyPrivateArea } from "../categories/privateAreas";
import { SEND_ONCE, sendThisOnce } from "../ai/sendOnce";
import { privateOn } from "./tools/sharedDesk";
import { onlyThis } from "./tools/atHand";
import { effectiveLevel, isUnavailableError, mayRead } from "../ai/aiGate";
import { isBudgetError } from "../ai/aiBudget";
import ScheduleUploadFlow from "../schedule/screens/ScheduleUploadFlow";
import GymUploadFlow from "../gym/UploadFlow";
import { useAI } from "../ai/useAI";
import { useAIContext, todayISO, gatherFiledMemory } from "../ai/useAIContext";
import { isAllDay } from "../schedule/calendar";
import { contextToText } from "../ai/context";
import { alreadyDone, chatSystemPrompt, documentAsk, saidThen, teamForModel, sentOnce } from "./chatPrompt";
import { backOver, besides, failedName, readAgain, readLookBack, tallyLines, type Back, type LookBack, nothingIn } from "./lookBack";
import { chatFailure, teamCanFix } from "./failureWords";
import { HAND_OFF, canHandOff, handOff } from "../shared/handOff";
import { readProblem } from "./readProblem";
import type { RpcClient } from "../hub/hubClient";
import { notConnected, canWords, carry as carryWords, onMessage, readTeam, saidWords, TEAM_WORDS, whoWords, type Ability } from "./team";
import { useTeam } from "./useTeam";
import { clock12 } from "../shared/clock";
import { supabase } from "../auth/supabaseClient";
import OptionsSheet from "../shared/OptionsSheet";
import ToolPanel from "./ToolPanel";
import { ASKED_NOT_DONE, beforeHisLine, chatToolPrompt, FILED_ALREADY, LOOK_AT_THIS, HANDED, NOT_AN_END, NOT_DONE_YET, NOTHING_LEFT, REFUSAL_TEXT, UNDO_TEXT } from "./tools/toolPrompt";
import { citedRefs } from "./tools/turn";
import { chatToolsOn, useChatTools, type TurnOpts } from "./tools/useChatTools";
import AskCard from "./AskCard";
import { clashWords, homeZone, repairFor, trueClashes } from "../schedule/reality";
import type { HoldVerdict } from "../core/picks";
import { canShow, FILES_ROOM, goesByLink, lately, show, type SentFile } from "./pictures";
import { mostlyPasted, takePasted } from "./pastedWords";
import { changedSince } from "./heldSince";
import ChatBox, { type ChatBoxHandle, type Sent } from "../box/ChatBox";
import { chatBegun, fileOf, dropFile, type BoxFile } from "../box/keep";
import { useCapturing } from "../box/capturing";
import { stepAgain, stepHeard } from "../ai/again";
import { LiveAnswer, useLiveAnswer } from "./LiveAnswer";
import { cameOf, plainSoFar, readingOf, wordsSoFar } from "./tools/liveWords";
import { bringOver, cameBack, hearSaying, saidIt, savedIt, saying, sayNext, setSaying, type Saying } from "../box/saying";
import { mark, modelTook } from "../box/trace";
import { CoreDoor } from "../core/CorePage";
import { lineMark } from "../shared/lineIcons";

/** Something still waiting on him, or still being done, stands in today whenever it was asked. */
const going = (msgs: readonly ChatMessage[], m: ChatMessage): boolean => {
  const a = askOf(m);
  if (a?.plan) return false;
  return (isOpen(a) && !a.quiet) || (!!m.data.provenance?.plan && jobsOf(msgs, m.id).some((j) => j.ask.state === "open" || j.ask.state === "queued" || j.ask.state === "running"));
};
/** What is said today in the main conversation, or everything in a separate chat. */
const shownOf = (msgs: ChatMessage[], today: boolean) => { if (!today) return msgs; const d = new Date(); d.setHours(0, 0, 0, 0); return msgs.filter((m) => Date.parse(m.data.ts) >= d.getTime()); };

import { asksForChange, besideTheCard, notDoneLine, screenClaims, tallyOf } from "./tools/turnWords";
import { nowHHMM } from "../today/todayData";
import { looksLikeQuestion, type Prior } from "./answers";
import { slotWords, type Slot } from "./eventChange";
import { respelled } from "../rules/spelling";
import { canTeach, nameFixed, withLesson } from "./lesson";
import { contextFor, plannedFor, smartPasteSave, type PasteDeps, type PlannedSave } from "../paste/smartPaste";
import { onlyAnswer } from "./onlyAnswer";
import { saysNever, usePower } from "./power";
import { attemptWrite, WRITE_FAILED_MESSAGE } from "../shared/guard";
import { showToast, takeLastUndo } from "../shared/toast";
import { holdOwed, owe, owes, payOwed, releaseOwed, settleOwed, storable } from "../box/owed";
import { FIRST_WIN_ASK, FIRST_WIN_HINT, FIRST_WIN_HINT_SHORT, closeFirstWin, firstWinDone, firstWinLine } from "./firstWin";
import { heaviestWords, readSpokenSet, reportedLift, setWords, unlikelySet } from "../capture/spokenSet";
import { readSetCorrection } from "../capture/setCorrection";
import { forgetSet, recallSet, rememberSet } from "../capture/lastSet";
import { removeLogged, setScene } from "../capture/logSpokenSet";
import type { ChatMessage } from "./ChatService";
import { hashPayload } from "../substrate/canonical";
import type { Json } from "../substrate/contracts";
import type { ItemData } from "@core";
import { ENTITY_CHAT, quoteOf, type ChatProvenance } from "./types";
import type { EventItem } from "../schedule/types";
import type { SheetCategory } from "../tasks/screens/TaskSheet";
import { emit } from "../events";
import { putComposeDraft } from "./composeDraft";
import { againIn, HELD_FOR_MS, heldWords, isAsked, LATER_ASIDE, laterLines, laterOpen, readLater, type HeldFor, type Later } from "./later";
import { draftSystemPrompt, smsLink } from "../people/messageDraft";
import { voiceToText } from "../ai/context";
import MessageDraftSheet from "../people/MessageDraftSheet";
import type { Person } from "../people/types";
import ChatMessageRow from "./ChatMessageRow";
import { LISTED } from "./oneDoor";
import { haptics } from "../shared/haptics";
import { readChatter } from "./chatter";
import { sureTask, titleCase } from "../paste/deterministic";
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
/** How long after a picture did not get to its line it is tried again. */
/** What his agents were asked for, he will do. */
const MINE_NOW = /^(?:(?:no|never\s?mind|nah|actually|ok|okay|wait|you know what)[,.\s]+)*(?:(?:i['\u2019]ll|i will|i can|let me|i['\u2019]m going to)(?:\s+just)?\s+(?:do|handle|take care of|find|book|get|order|call|figure|sort)\s+(?:it|that|this|one|them)(?:\s+(?:out|myself|instead|on my own))*|i(?:['\u2019]ve)?\s+got\s+(?:it|this|that))[.!]*$/i;
const OWED_AGAIN_MS = 15_000;
/** Said to a line of his own, it is that line again: "do this", "add that", "try it again". */
const THIS_ONE = /^(?:(?:ok(?:ay)?|yes|yeah|please|now|so|just|hey|can you|could you|go ahead and|let['\u2019]?s)[,\s]+)*(?:(?:do|add|save|handle|put|log|get|try|run|make|answer|ask)\s+(?:this|that|it|these|those|them|this one|that one|all of (?:this|that|it|them))(?:\s+(?:again|now|please|in|down|for me|too))*|again|try again|once more|this(?: one)?)[\s.!?]*$/i;
/** The longest a turn may wait on his records, and on the AI, before it says so. A long answer comes in up to five parts, each its own request. */
const TURN_MS = 15_000, ASK_MS = 60_000, ASK_TOOLS_MS = 240_000;
/** What the proxy takes of a conversation beside a call with no tools. */
const PLAIN_ROOM = 6_000;
/** "Undo that", in words, is about something just done. A change from this morning is undone on its own line, where it says what it is. */
const UNDO_WORDS_MS = 30 * 60_000;
/** "Cancel that" is about what was just done only while it is what he is looking at. */
const JUST_NOW_MS = 2 * 60_000;
/** What is said back to "ok" or "got it". Right under something he just had done, it is not said that nothing was saved. */
const heardAfter = (history: readonly ChatMessage[]): string => {
  const last = [...history].reverse().find((m) => m.data.role === "jarvis"), ask = askOf(last);
  return ask?.state === "done" && Date.now() - ask.at < JUST_NOW_MS ? "Got it" : HEARD;
};
/** Marks an answer read from his training log, so it can be left out of what the model is sent while his Health area is private. */
const TRAINING = "training";
const ROOM = [{ kind: "room", id: "room", label: "Open The Room" }];

const offline = () => navigator.onLine === false;
const NONE_GONE: ReadonlySet<string> = new Set();
/** A job in his words. The rest of a long one is in the conversation that goes with it. */
const LONG_JOB = 4_000;
/** Things one card holds: the longest season on one sheet of paper, and then some. */
const SHEET_MOST = 60;
const tooLong = (e: unknown) => (isProviderError(e) && e.code === "AI_PROVIDER_TOO_LARGE") || /\(413\)/.test(e instanceof Error ? e.message : "");

/** One line of his being answered, with everything it is read against as things stood when he said it. */
interface Line {
  text: string;
  /** The same words with what "him", "that" and "and tomorrow?" stand for put in (meant.ts). */
  asked: string;
  /** The message that holds it. What it makes takes its ids from it. */
  from: string;
  at: Date;
  pasted: boolean;
  about: AboutRecord | null;
  pin?: string;
  /** It was being held, and is going again (later.ts). */
  held?: { l: Later; id: string };
  /** A long document of his, and what he picked to have done with it (longPaste.ts). */
  doc?: "pull" | "sum";
  /** The pictures and documents he sent with it (pictures.ts). `filed`: they are with his receipts already, and the line is read for what they say. */
  files?: readonly SentFile[];
  filed?: true;
  history: ChatMessage[];
  desk: Desk;
  /** What the desk does not hold: his mail, the other conversations, the rest (useElsewhere.ts). */
  off: Elsewhere;
  c: LineContext;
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
  const owner = useUserId(), settings = useSettings();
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
  const rules = useOptionalRules();
  // Where a bill and a payment already made go. Without them "spent 42 on gas" was answered "Nothing to save in that" (23 December 2026).
  const ledger = useOptionalLedger(), tracker = useOptionalTracker(), moneySvc = useOptionalMoney(), metricsSvc = useOptionalMetrics();
  const money = { ...(ledger ? { ledger } : {}), ...(tracker ? { tracker } : {}) };
  const decisionsSvc = useOptionalDecisions();
  const goalsSvc = useOptionalGoals();
  // What he deleted and can still take back: "bring back buy milk" looks there (getBack.ts).
  const trash = useOptionalTrash();
  // Waiting folds into the talk bar (remodel stage 3): the same store Today and Email read.
  const waitingStore = useStore();
  const waitingUid = owner;
  const projectsSvc = useOptionalProjects();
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
  /** The message his next line answers (replyTo.ts), named above the box until he sends it or takes it off. */
  const replying = useReply(thread);
  /** The earlier line his next one is sent in place of (inPlaceOf.ts), named above the box until he sends it or keeps both. */
  const changing = useInstead(boxKey);
  /** What is being taken the place of, out of sight while what takes its place is on the way. */
  const [gone, setGone] = useState<ReadonlySet<string>>(NONE_GONE);
  // DETAIL B: a task, an event or a person named in the conversation opens in the one reading sheet, over it, and Close comes back to this line.
  const [record, setRecord] = useState<RecordRef | null>(null);
  const open = useCallback((kind: string, id: string) => {
    // A line he said earlier in this conversation is the conversation itself: it is brought into view where it stands.
    if (kind === "said") {
      if (jumpToMessage(id)) return;
      const line = document.querySelector(`[data-mid="${CSS.escape(id)}"]`);
      if (line) { line.scrollIntoView({ block: "center" }); return; }
      // Said in another of his conversations: that one opens on it.
      void allChat.list().then((all) => { const m = all.find((x) => x.id === id); if (m) { oweJump(id); openChat(m.data.chat ?? null); } }, () => {});
      return;
    }
    if (kind === "task" || kind === "event" || kind === "person" || kind === "waiting" || kind === "job") setRecord({ kind, id }); else goTo?.(kind, id); }, [goTo, allChat]);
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
  const putInBox = (text: string, pasted?: true) => {
    const was = box.current?.draft();
    if (!box.current?.give({ text, ...(pasted ? { pasted: text } : {}) }, true)) return;
    box.current.focus();
    if (was && (was.text.trim() || was.files.length) && was.text !== text) showToast({ message: "Your Unsent Words Were Set Aside", actionLabel: "Undo", onAction: () => { box.current?.give(was, true); } });
  };
  // THE ASKS (26 December 2026). Everything here that needs him, or did, is one line of this conversation (ask.ts) and is done by one engine
  // (asks.ts): a card, a choice, a question, each job of a plan. Nothing waits on a promise in this screen, so nothing is lost when it closes.
  /** His line being answered. What it makes takes its ids from it (sameId.ts), so the same line answered twice makes nothing twice. */
  const lineNow = useRef<{ id: string; n: number; text: string; /** The message, when he sent a picture or a document with it: whoever has the job gets that too. */ sent?: string }>({ id: crypto.randomUUID(), n: 0, text: "" });
  const seed = () => `${lineNow.current.id}:${lineNow.current.n++}`;
  /** The ask he is answering in his own words: the one box is his, with the question over it. `answers`: which line was said to which ask. */
  const [answering, setAnswering] = useState<{ id: string; title: string } | null>(null);
  const answers = useRef(new Map<string, string>());
  /** Of several his words fit, the one he picked: the same words are answered again, about that one. `line`: the message of his it all came from. */
  const [picked, setPicked] = useState<{ words: string; key: string; line?: string } | null>(null);
  /** The card that was open when he said the line being read. "Never mind" is about that one and no other. */
  const upThen = useRef<{ id: string; his: boolean } | null>(null);
  /** A change is being made. That is not a hang, and not a moment for the app to load a new version of itself. */
  const making = useRef(0);
  /** One of them is over. One that was let go of before it ended is not counted twice. */
  const made_ = () => { making.current = Math.max(0, making.current - 1); };
  // Did this turn put anything in front of him: words, or a card? A turn may never end in silence (Dave, 22 December 2026).
  const spoke = useRef(false);
  // The words last pasted into the box. A line that holds them is not taken as his own command to save or move.
  const pastedWords = useRef<string | null>(null);
  /** When he said the line that is going now, if it had been held. Null: he is saying it now. */
  const heldAt = useRef<number | null>(null);
  /** The line that was being held and is going again: the first thing said now is its answer, and is said where it stands. */
  const inPlace = useRef<{ id: string; used: boolean } | null>(null);
  /** What this line said before he put it right: as his phone wrote it down, or as he sent it the first time. One name changed for one that sounds the same is how he spells it
   *  (lesson.ts), and it is kept with the first thing the line makes. */
  const putRight = useRef<{ was: string; now: string } | null>(null);
  /** THE ANSWER AS IT IS WRITTEN (line 19 of his list of 26 December 2026; LiveAnswer.tsx): the judged sentences of the one on its way. Not a message. `wrote` is
   *  the saved answer that took its place, so the page does not jump to the top of one he has just watched arrive. */
  const arriving = useLiveAnswer(), wrote = useRef<string | null>(null);
  /** The line this phone remembers until something has come of it (turnMark.ts). */
  const marked = useRef<string | null>(null);
  /** How many of his lines are being gone through right now: one, and one inside it when his answer is sent on as a line of its own. */
  const underway = useRef(0);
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
  /** The answer is on the page and is only being saved: nothing under it says it is still being worked on. */
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    if (!busy) { setSlow(false); setLanded(false); return; }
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
  // Read in the background: with no signal and nothing kept on the phone, what is on screen stands until the next one gets through.
  const reloadQuietly = useCallback(() => { reload().catch(() => {}); }, [reload]);
  useEffect(() => { reloadQuietly(); }, [reloadQuietly]);
  // A line that changed anywhere is drawn as it stands: a card answered in Needs You, an Undo on another page, his agents' answer.
  useEffect(() => chat.subscribe(reloadQuietly), [chat, reloadQuietly]);
  // And anywhere else he has it open: said, answered or undone on his computer, it is so on his phone (item 13).
  useFreshLists([ENTITY_CHAT], reload);
  // Where he is on the page: at the foot, a little up, or far enough that the way back down is worth a button.
  const atFoot = useRef(true), leftFoot = useCallback(() => { atFoot.current = false; }, []);
  const [away, setAway] = useState(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const page = endRef.current?.closest<HTMLElement>(".app-scroll");
    if (!page) return;
    let top = page.scrollTop, tall = page.scrollHeight;
    const look = () => {
      const left = page.scrollHeight - page.clientHeight - page.scrollTop;
      // Only his own scroll up leaves the foot. An answer that lands makes the page longer under him, and that is not him leaving; nor is a card
      // that folds as the next one opens, which makes it shorter for a moment and moves the page up by itself (seen at 430, 27 December 2026: a
      // plan's last card stood half under the box, with "New Answer" over its buttons).
      if (left < 80) atFoot.current = true; else if (page.scrollTop < top && page.scrollHeight === tall) atFoot.current = false;
      top = page.scrollTop; tall = page.scrollHeight;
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
  const say = async (role: "user" | "jarvis", text: string, provenance?: ChatProvenance, id?: string) => {
    if (role === "user") atFoot.current = true;
    if (role === "jarvis") spoke.current = true;
    const here = role === "jarvis" ? inPlace.current : null, data = { role, text, ...(provenance ? { provenance } : {}) };
    if (here && !here.used) { here.used = true; await chat.revise(here.id, text, provenance ?? { kind: "records" }); } else await chat.append(data, draw(data, id));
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
  const afterDone = async (c: ProposalContent, ran: Extract<Executed, { ok: true }>, id: string, byTap: boolean): Promise<void> => {
    logAnswered(c.kind === "save" ? "capture" : "action");
    // A message nobody has sent is no success to feel. The draft he said yes to opens, with the very words he read; a text opened in his tap (openDraft).
    if (c.kind === "draft_message") { if (!c.medium) setEmailDraft({ to: c.email, name: c.name, body: c.body }); else if (c.medium === "email" && byTap) onCompose?.(); return; }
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
      const words = ref && (!p || (c.kind === "save" && c.plan.length === 1)) ? firstWinLine({ kind: ref.kind === "expense" ? "bill" : ref.kind, title: ref.label, due, ...(r?.date ? { date: r.date } : {}), ...(r?.start && !isAllDay({ start: r.start, ...(r.end ? { end: r.end } : {}) }) ? { start: r.start } : {}) }, todayISO()) : null;
      if (words) await say("jarvis", words, { kind: "records" });
    }
    // ONE REPAIR, WITH WHAT IT COSTS (10/10 item 20). A card, so nothing more moves without his tap; no room that day, no offer.
    if (c.kind === "move_event" && !c.scope && !c.instead) {
      // While his line is still being gone through, what this ran into may be the next thing to move: "slide both of those" (28 December 2026).
      moved.current.set(c.id, { to: c.to, seed: id });
      if (!underway.current) await repairs();
    }
  };
  /** Where his moves ended up, looked at once the whole of what he said is done. */
  const moved = useRef(new Map<string, { to: Slot; seed: string }>());
  const repairs = async (): Promise<void> => {
    const were = [...moved.current], home = homeZone();
    moved.current.clear();
    for (const [id, { to, seed: of }] of were) {
      const all = await schedule.listEvents().catch(() => []), after = await schedule.event(id).catch(() => null);
      const hits = after && after.date === to.date && after.start === to.start ? trueClashes(all, after, to, home, id) : [], fix = after && hits.length ? repairFor(all, after, to, home, id) : null;
      // One offer is enough: where that leaves the rest is seen when it is taken.
      if (after && fix) return void await asks.place({ kind: "move_event", id, was: eventFacts(after), to: fix.slot, instead: { clash: clashWords(hits[0]!) + (hits.length > 1 ? ` · ${hits.length - 1} More` : ""), costs: fix.costs } }, { own: false, seed: `${of}:repair` });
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
  // What his assistants found in his day and put in front of him (raised.ts). It is his, and it is said in the main conversation and nowhere else.
  const flagged = useMemo(() => (main && owner && supabase ? flaggedBy(supabase as unknown as RpcClient) : null), [main, owner]);
  const { asks, openId, held, on, now: at, said: heSpoke, up, saidTo } = useAsks({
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
    proof: async (ran) => {
      const gone = ran.kept?.kind === "steps" ? ran.kept.steps.flatMap((x) => (x.act === "put" ? [async () => !(await readRef({ kind: x.of, id: x.id })())] : [])) : [];
      const reads = [...ran.refs.map(readRef), ...gone];
      return reads.length ? proofOf(reads) : undefined;
    },
    teaches: async (c, own) => {
      const fix = own && rules ? putRight.current : null;
      if (!canTeach(c) || ((c.kind === "save" || c.kind === "create_task") && !fix)) return c;
      if (fix) putRight.current = null;
      const [said, cats, who, plans] = await Promise.all([chat.list(), catsSvc.list().catch(() => []), peopleSvc.list().catch(() => []), projectsSvc?.list().catch(() => []) ?? []]), people = who.flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])]);
      return withLesson(c, { own: own && !!rules, msgs: said, people, known: [...cats.map((x) => x.data.name), ...people, ...plans.map((x) => x.data.title)], line: fix ? nameFixed(fix.was, fix.now, people) : null });
    },
    done: afterDone, undone: afterUndone, settled: (rows, undo) => (undo ? flagged?.hold(rows) : flagged?.settle(rows)),
    // The conversation cannot hold what happened to its own receipt, so the screen says it, and it stays until he closes it.
    unsaid: (back) => showToast({ error: true, message: back ? "Receipt failed · Change reversed" : "Receipt failed · Check it before you try again" }),
  }, msgs, {
    turn: (words, key, m) => {
      const long = longPick(key);
      if (long) { void withDocument(long, m); return; }
      const line = [...msgs.slice(0, Math.max(0, msgs.findIndex((x) => x.id === m.id)))].reverse().find((x) => x.data.role === "user")?.id;
      setPicked({ words, key: askOf(m)?.options?.find((o) => o.key === key)?.pin ?? key, ...(line ? { line } : {}) });
    },
    // His tap on Hand It to the Team, and his answer to one of them.
    hand: (job, m) => {
      // The place for the weather is his to give: this tap is what asks his phone, and the same question is answered once it says.
      if (job.startsWith(PLACE_JOB)) {
        const words = job.slice(PLACE_JOB.length), on = (why: string) => { showToast({ error: true, message: why }); void handOver(words, "past", { seed: `${m.id}:hand` }).catch(() => {}); };
        if (!("geolocation" in navigator)) { on("This Phone Can’t Share a Place · Your Team Has the Question"); return; }
        navigator.geolocation.getCurrentPosition((p) => { writeCoords({ lat: p.coords.latitude, lon: p.coords.longitude }); setPicked({ words, key: "" }); },
          (e) => on(e.code === 1 ? "Your Place Is off for HAiGEN · Your Team Has the Question" : "Couldn’t Get Your Place · Your Team Has the Question"), { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 });
        return;
      }
      void handOver(job, "past", { seed: `${m.id}:hand` }).catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE }));
    },
    tell: (a, option, m) => { void team.tell(a, option, m.id).catch(() => {}); },
    answerIn: (m, a) => { clearReply(thread); setAnswering({ id: m.id, title: a.title }); box.current?.focus(); },
    tapped: (a) => { const c = actOf(a.act); if (c?.kind === "draft_message" && c.medium === "text") openDraft(a); },
    show: (a) => openDraft(a),
    allow: () => setPanel("tools"),
    // The same list his settings turn a kind back on from (settings/WhatItRemembersPage.tsx).
    kind: (kind, stop) => writeMemory(owner ?? "local", (stop ? stopSuggesting : suggestAgain)(readMemory(owner ?? "local"), kind), settings),
    busy: capturing,
  });
  // The box answers one thing at a time: a message he picks to reply to takes the place of the question he had opened.
  useEffect(() => { if (replying) { setAnswering(null); setInstead(boxKey, null); } }, [replying]);
  // The ask he was answering has been settled, here or on his other device: the box is only the box again.
  useEffect(() => { if (answering && !isOpen(askOf(msgs.find((m) => m.id === answering.id)))) setAnswering(null); }, [msgs, answering]);
  // What was being done when the app went away goes on from where its record stands (asks.ts, resume). Once for each conversation opened.
  // A tool he turns off takes its waiting card with it.
  useEffect(() => tools.store.subscribe(() => { const l = tools.store.limits; void asks.turnedOff((t) => t === "own" || l.allows(t, l.version)).catch(() => {}); }), [tools.store, asks]);
  const resumed = useRef<unknown>(null);
  useEffect(() => { if (!msgs.length || resumed.current === chat) return; resumed.current = chat; void asks.resume(msgs).catch(() => {}); }, [msgs, chat, asks]);
  // One that still says "Working" and is not this phone's gets its minute, and is then looked at again: it was only ever looked at once, on opening.
  const cutAt = Math.min(...msgs.flatMap((m) => { const a = askOf(m); return a?.state === "running" ? [a.at + CUT_OFF_MS] : []; }));
  useEffect(() => {
    if (!Number.isFinite(cutAt) || cutAt < Date.now()) return;
    const t = setTimeout(() => { void chat.list().then((l) => asks.resume(l)).catch(() => {}); }, cutAt - Date.now() + 500);
    return () => clearTimeout(t);
  }, [cutAt, chat, asks]);
  const newestSeen = useRef<string | undefined>(undefined);
  const toFoot = () => { setFresh(false); endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); };
  useEffect(() => {
    // HE IS READING (22 December 2026): an answer that lands while he is up the page never pulls him down; the way down says it is there. A card he opened up
    // there is not an answer that landed.
    const last = msgs.at(-1), isNew = newestSeen.current !== undefined && last?.id !== newestSeen.current;
    newestSeen.current = last?.id;
    if (last && !atFoot.current) { if (isNew && last.data.role === "jarvis") setFresh(true); return; }
    const page = endRef.current?.closest<HTMLElement>(".app-scroll");
    const answer = page && last?.data.role === "jarvis" ? page.querySelector<HTMLElement>(`[data-mid="${last.id}"]`) : null;
    // An answer longer than the page starts at its first line, not its last. One he watched being written is where he is reading it already.
    if (page && answer && last?.id !== wrote.current && answer.offsetHeight > page.clientHeight * 0.7) { atFoot.current = false; answer.scrollIntoView({ block: "start" }); return; }
    endRef.current?.scrollIntoView({ block: "end" });
    // The chips under an answer (Try Again, Save as Task) are drawn once the turn is over, so the foot is brought up for them too.
  }, [msgs.length, openId, !!thinking, tools.working, !busy && !!(retryText || handText)]);

  /** A message he has read and said yes to, where he sends it from: Messages, or the composer. It is never sent from here. */
  const openDraft = (a: Ask) => {
    const c = actOf(a.act);
    if (c?.kind !== "draft_message") return;
    if (c.medium === "text") { window.location.href = smsLink(c.phone, c.body); return; }
    putComposeDraft({ to: c.email, subject: c.subject, body: c.body });
    onCompose?.();
  };
  /** The line going now was held, and what it would change was written after he said it (heldSince.ts): it is put to him, not done. */
  const stale = async (c: ProposalContent): Promise<boolean> => (heldAt.current === null ? false : changedSince(c, heldAt.current, async (id) => (waitingStore && owner ? (await waitingStore.read(owner, id))?.serverTime : undefined)));
  /** A change from his line: done at once or put up as a card, by his own settings (ownRule.ts). Pasted words are never his own. */
  const put = async (c: ProposalContent, o: { own: boolean; tool?: ProposalTool; why?: string; over?: string; pasted?: true }): Promise<Placed> => {
    making.current++;
    try {
      const p = await asks.place(c, { ...o, own: o.own && !pastedWords.current && !(await stale(c)), seed: seed() });
      spoke.current = true;
      if (p.state === "never") await say("jarvis", p.text, { kind: "records" });
      return p;
    } finally { made_(); }
  };
  const askWhich = (title: string, options: AskOption[], lines?: string[], clash?: string[]) => asks.choose(title, options, { seed: seed(), ...(lines ? { lines } : {}), ...(clash?.length ? { clash } : {}) });
  /** Several jobs from one line of his: the outcome in his words, and a line of its own for each job (asks.ts, plan). */
  const planOf = async (text: string, jobs: PlanJob[], refs?: { kind: string; id: string; label: string }[]): Promise<void> => {
    making.current++;
    try { spoke.current = true; await asks.plan({ title: outcomeOf(text), n: jobs.length }, outcomeOf(text), await Promise.all(jobs.map(async (j) => (j.own && await stale(j.content) ? { ...j, own: false } : j))), lineNow.current.id, refs); } finally { made_(); }
  };
  /** Is this tool on? He can turn any of them off (Chat Tools). */

  // SAVED FOR LATER (10/10 item 11; chat/later.ts). The line is written into his conversation first, with when he said it, and the
  // words "Saved for later" are shown only once that write has landed. One that cannot be written says so and gives him his words back.
  const hhmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  /** A line kept for later, filed by his own hand: exactly as he said it, as the one thing he says it is. */
  const fileByHand = async (m: ChatMessage, kind: "task" | "note"): Promise<void> => {
    const l = m.data.provenance?.later;
    if (!l || laterDoing.current.has(m.id) || busy) return;
    laterDoing.current.add(m.id);
    try {
      const p = await asks.place(filedAs(kind, l.left ?? l.text), { own: true, seed: `${m.id}:${kind}` });
      if (p.state === "never") { await say("jarvis", p.text, { kind: "records" }); return; }
      // Filed, so it is not brought back: the line that kept it says so, on every device.
      if (p.state !== "failed") await chat.revise(m.id, "Filed by Hand", { kind: "records" });
    } catch { showToast({ error: true, message: WRITE_FAILED_MESSAGE }); } finally { laterDoing.current.delete(m.id); }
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

  // UP-MIND-22 (2026-09-05): "draft a note to Sarah saying I'll send the
  // roster Friday". Writes the words in the user's voice, in the recipient's
  // register, and hands them over. NOTHING here sends: the email path opens
  // the composer and the text path opens the system message sheet, and both
  // end in a tap the user makes.
  const runDraft = async ({ medium, person, about }: { medium: "text" | "email"; person: Person; about: string }) => {
    const ref = [{ kind: "person", id: person.id, label: person.data.name }], first = person.data.name.split(/\s+/)[0]!;
    logAnswered("action");
    // A text goes to the sheet that already exists for exactly this, with
    // the topic passed in: the sheet drafts, shows the words, and hands them
    // to the system composer.
    if (medium === "text") {
      setTextTo({ person, about });
      await say("jarvis", `Drafting a text to ${person.data.name}`, { kind: "action", refs: ref });
      return;
    }
    if (!onCompose) { await say("jarvis", "Email isn't available from here", { kind: "records" }); return; }
    const to = person.data.email ?? "", subject = about ? about.slice(0, 80) : "";
    /** The draft is open with whatever there is: his to finish, and never "I can't". */
    const opened = async (body: string, why: string) => {
      putComposeDraft({ to, subject, body });
      setEmailDraft({ to, name: person.data.name, body });
      await say("jarvis", [body, why, to ? "" : `No email saved for ${first} · Add it in the draft`].filter(Boolean).join("\n"), { kind: "action", refs: ref });
    };
    if (!aiOn() || offline()) { await opened("", `A draft to ${first} is ready · The words are yours, the AI isn’t on right now`); return; }
    // UP-MIND-23 (2026-09-05): scoped to the person being written to, so
    // the draft knows what is already decided with them and does not
    // re-open it. Brain Manual v1: this drafts an email, so voice samples
    // ride along (isDraft).
    // Somebody in an area he keeps private: their name and what is known of them go only on his Send This Once. Without it the draft is his to write.
    if (!await sendThisOnce(person.data)) { await opened("", `${SEND_ONCE.kept.split(" · ")[0]} · A draft to ${first} is ready for your own words`); return; }
    const voice = await gather({ personId: person.id, personName: person.data.name }, { message: about, isDraft: true })
      .then((c) => voiceToText(c, { styleRule: false, channel: "text" }))
      .catch(() => "");
    let body = "";
    const stop = new AbortController(), limit = setTimeout(() => stop.abort(), ASK_MS);
    asking.current = true;
    try {
      body = (await stepAgain(() => ai.complete(
        [{ role: "user", content: about || `Draft an email to ${person.data.name}.` }],
        draftSystemPrompt(person.data, "direct", about || undefined, { medium: "email", voice }),
        { kind: "message", pin: "messageDrafts", tier: "write", reads: [], signal: stop.signal },
      ), stop.signal)).trim();
    } catch (e) {
      // Say what actually failed (credit, AI off, a dropped connection), and the draft is open all the same.
      const f = chatFailure(e);
      if (teamCanFix(e)) setHandText(f.text);
      await opened("", `${f.text.split(" · ")[0]} · A draft to ${first} is ready for your own words`);
      return;
    } finally { clearTimeout(limit); }
    await opened(body, body ? "" : `A draft to ${first} is ready for your own words`);
  };

  const reverseReceipt = (m: ChatMessage) => {
    setPanel(null);
    return undoRecord(m, chat, tasksSvc, () => owner === liveOwner.current, reload);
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
  const team = useTeam(supabase as unknown as RpcClient | null, chat, reload, owner, { ...(main ? { all: allChat } : {}), shareable: (said) => toSend(said), link: async (path, seconds) => (await fileStore?.link(path, seconds)) ?? null });
  const elsewhere = useElsewhere(supabase as unknown as RpcClient | null, ai, async () => (await team.known()).members);
  const toTheTeam = async (text: string, history: ChatMessage[], from: string, about?: { kind: string } | null, of?: Quoted | null): Promise<boolean> => {
    const now = await team.known(), plain = bareWords(text, todayISO());
    // An account with no sign-in has no register to ask: nothing here is for agents. One whose register answered with nobody, or did
    // not answer, still has its lines about "my agents" read, so the answer is an honest none or an honest unknown and never a guess.
    if (!supabase) return false;
    // Said to one of them, or to the line of a job they have, it goes to who that is: he does not have to say their name again. What he only wants kept
    // of it ("add this to my tasks") is the app's to do.
    const said = of?.to.data.provenance, with_ = said?.kind === "team" ? said.who : said?.hand && handOpen(said.hand) ? said.hand.who ?? said.hand.to?.name ?? "" : null;
    const theirs = with_ === null || with_ === undefined || !now.members.length || readKeepThat(plain, todayISO()) ? null : now.members.find((m) => m.name === with_);
    const line = readTeam(plain, now.members) ?? (theirs ? { kind: "one" as const, member: theirs } : theirs === undefined ? { kind: "all" as const } : now.members.length && readProblem(plain) ? { kind: "all" as const } : null);
    // Something wrong with the app, and nobody in the Room to hear it yet: it is kept for them, and goes the moment one is there.
    if (!line && readProblem(plain)) { await handOver(asTyped(text, plain), "past"); return true; }
    if (!line) return false;
    if (line.kind === "can") {
      // WHO CAN DO THIS (10/10 item 06): answered from his tiers as the server holds them now, read fresh, never from an earlier read.
      const fresh = await team.read();
      // "This" is the record he named above the box: a task is a change an assistant may ask for; a calendar event is never theirs.
      const what: Ability | null = line.what === "this" ? (about?.kind === "event" ? "calendar" : "request") : line.what;
      const member = line.member ? fresh.members.find((m) => m.name === line.member!.name) : undefined;
      logAnswered("records");
      await say("jarvis", line.member && fresh.reached && !member ? `${line.member.name} is not one of your agents now` : canWords(fresh.members, what, fresh.reached, member), { kind: "records", refs: ROOM });
      return true;
    }
    if (!now.members.length && (line.kind === "who" || line.kind === "all")) {
      const fresh = await team.read();
      if (!fresh.members.length) {
        logAnswered("records");
        await say("jarvis", fresh.reached ? TEAM_WORDS.none : TEAM_WORDS.unknown, { kind: "records", refs: ROOM });
        return true;
      }
    }
    if (line.kind === "who" || line.kind === "said") {
      const fresh = await team.read();
      const at = (iso: string) => (new Date(iso).toDateString() === new Date().toDateString() ? "at " + clock12(iso) : weekdayLongDate(iso.slice(0, 10)));
      const member = fresh.members.find((m) => m.name === line.member?.name) ?? line.member;
      // What it has in hand is on the board, and its last words are in the Room: asked what it is doing, he is told both.
      const hand = line.kind === "said" && supabase && /\b(?:doing|working on|up to)\b/i.test(text) ? handLines(await askedOf(supabase as unknown as RpcClient).asked().catch(() => null), line.member) : [];
      logAnswered("records");
      await say("jarvis", hand.map((x) => `${x}\n`).join("") + (line.kind === "said" ? saidWords(line.member, fresh.room, fresh.members, at) : whoWords(fresh.members, fresh.room, at, member)) + (fresh.reached ? "" : "\nI can’t reach the Room right now · This may be out of date"), { kind: "records", refs: ROOM });
      return true;
    }
    const to = line.kind === "one" ? line.member : null;
    const last = [...history].reverse().find((m) => m.data.role === "jarvis" && m.data.provenance?.kind !== "error");
    const before = last?.data.provenance?.kind === "ai" && Date.now() - Date.parse(last.data.ts) < 6 * 3600_000 ? last.data.text : null;
    // Two of them can share a connection, so the one he named is named in the words too.
    const body = (to?.seat && !new RegExp("\\b" + to.name + "\\b", "i").test(text) ? to.name + ": " : "") + (of ? onMessage(text, of.to.data.role === "user" ? "he" : said?.kind === "team" ? said.who ?? "an agent" : "HAiGEN", of.to.data.text) : carryWords(text, before));
    // One he has not revoked whose connection is down is not posted to where nobody reads. His words wait on their own line, which says so, and go by
    // themselves the moment they can (Dave, 26 December 2026: "If no agent is awake, the job queues and the chat says so; it is never dropped").
    const down = notConnected(to), asked = down ? null : await team.post(body, to, from);
    if (!asked) {
      const hand: Hand = { job: text, why: "asked", key: from, state: "waiting", at: Date.now(), to: to ? { connection: to.connection, name: to.name } : null, body, ...(down ? { off: true as const } : {}) };
      await say("jarvis", handWords(hand), { kind: "records", refs: ROOM, hand });
      void team.go();
      return true;
    }
    logAnswered("action");
    const words = TEAM_WORDS.sent(asked.name);
    await say("jarvis", words, { kind: "records", refs: ROOM, asked });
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
  /** The conversation as it may leave the phone, for the AI and for his agents: less what he has closed, and less the app's own answers out of an area he keeps private. */
  const toSend = async (said: ChatMessage[]) => {
    const hidden = anyPrivateArea() ? await privateOn(deskAt(new Date())).catch(() => () => true) : null, list = saidForAI(hidden ? notFromPrivate(said, hidden) : said);
    return list.some((m) => m.data.provenance?.who === TRAINING) && await trainingHidden().catch(() => true) ? list.filter((m) => m.data.provenance?.who !== TRAINING) : list;
  };
  const coachWords = async (aboutId?: string | null): Promise<string> => {
    if (!gymSvc) return coachInstructions("");
    return await trainingHidden() ? COACH_PRIVATE : coachInstructions((await coachScene(gymSvc, todayISO())).pack(aboutId));
  };
  // The turn being answered. One that has run out of time is let go of, and says nothing more over the next.
  const turn = useRef(0);
  /** The tap. It always takes the words: they are on the phone and in the thread before anything is asked of the network. */
  const tap = (m: Sent) => {
    atFoot.current = true;
    setBack(null);
    // The message it answers goes with it from here, so what he picks while this one waits its turn is the next line's.
    // Sent in place of an earlier line (inPlaceOf.ts). One from another day is only where its words came from, and somebody else's words that he put right in a place are
    // still somebody else's.
    const reply = takeReply(thread), on = insteadOf(boxKey), first = on ? msgs.find((x) => x.id === on.id) : undefined, was = first && !isEarlier(first) ? first : undefined;
    let s: Saying;
    try { s = sayNext(boxKey, { ...m, pasted: m.pasted ?? (was?.data.pasted && mostlyPasted(m.text, was.data.text) ? m.text : null), reply, instead: was ? takesOn(was) : null }, m.again?.id, true); }
    catch (e) { if (reply) giveReply(thread, reply); throw e; }
    setInstead(boxKey, null);
    // WHAT HE SAYS IS NEVER AN ANSWER TO A CARD (26 December 2026: his next message turned down every card he had not got to). A card stays
    // where it is until he taps it, or tells it never mind. Words he sends while he is answering one belong to that one.
    if (answering) { answers.current.set(s.id, answering.id); setAnswering(null); }
    upThen.current = up();
    heSpoke();
    chatBegun(owner, thread);
  };
  /** His words as they are read: every name he put right before is spelled the way he spells it (W8; rules/spelling.ts). What he typed stays as he typed it. `people`: who he has. */
  const spelling = async (people?: readonly string[]): Promise<(words: string) => string> => {
    const fixes = rules ? await rules.spellings().catch(() => []) : [];
    if (!fixes.length) return (words) => words;
    const names = people ?? (await peopleSvc.list().catch(() => [])).flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])]);
    return (words) => respelled(words, fixes, names);
  };
  /** His words read whole and written nowhere: what each part of them would be saved as (paste/smartPaste.ts). */
  const readOnly = async (text: string): Promise<{ plan: PlannedSave[]; unread: string[]; note: string | null; full: boolean; names: Record<string, string> }> => {
    const got: { plan: PlannedSave[]; unread: string[]; note: string | null; full: boolean } = { plan: [], unread: [], note: null, full: false };
    const [cats, all] = await Promise.all([catsSvc.list().catch(() => []), peopleSvc.list().catch(() => [])]);
    // Phase 0.5 (behind memory_v1): Chat matches the same contacts Quick Capture does, so a person named in a capture typed here is linked.
    const ps = flagOn("memory_v1") ? capturePeople(all) : undefined;
    await smartPasteSave(text, {
      ai, gather, tasks: tasksSvc, schedule, notes, categories: cats, today: todayISO(), peopleSvc, ...money,
      ...(strands ? { strands } : {}), ...(decisionsSvc ? { decisions: decisionsSvc } : {}), ...(ps ? { people: ps } : {}), ...(rules ? { rules } : {}),
      onBillNote: (m) => { got.note = m; }, onFactRefused: () => { got.full = true; },
      // J-01: where the rules cannot read a line and the AI cannot be asked, nothing is saved (it used to become a task).
      onUnread: (l) => { got.unread.push(l); },
      confirm: async (plan) => { got.plan = plan; return false; },
    });
    const names = Object.fromEntries([...cats.map((c) => [c.id, c.data.name] as const), ...all.map((p) => [p.id, p.data.name] as const)]);
    const used = JSON.stringify(got.plan);
    return { ...got, names: Object.fromEntries(Object.entries(names).filter(([id]) => used.includes(id))) };
  };

  // ONE LINE OF HIS, FROM THE BOX TO WHAT CAME OF IT (Dave, 26 December 2026: "It's like if I asked you to do it why doesn't it feel like that?").
  // It is read whole by code first, against his own records (wholeLine.ts), so a plain thing he says is done at once and never waits on a model.
  // What code is not sure of goes to the AI with the conversation behind it. What the AI cannot be asked, or cannot do, is put to him, held until
  // it can go, or handed to his agents. No road through here ends in "I can't", in an offer of something less, or in silence.

  /** The AI can be asked: this build has one and he has it on. */
  const aiOn = () => ai.available && effectiveLevel(getAIControl()) !== "off";
  const records = (words: string, refs?: Refs) => say("jarvis", words, { kind: "records", ...(refs?.length ? { refs } : {}) });

  /** A LIST, READ WHOLE. In his own words it is saved at once, with one Undo for all of it, and only what his settings ask about is on a card (ownRule.ts). One he pasted
   *  is one card. What he has already is said, and is not put there again. True: everything of it that could be saved at once is saved. */
  const putList = async (list: ListRead, own: boolean): Promise<boolean> => {
    const { had, save: { plan, names } } = list, more = had.length - 5, due = (t: TaskItem) => (t.data.due ? `Due ${weekdayShortDate(t.data.due)}` : "No Date");
    if (had.length) await records([...had.slice(0, 5).map((t) => lineCase(`${t.data.text} Is on Your List Already · ${due(t)}`)), ...(more > 0 ? [`And ${more} More of These`] : [])].join("\n"), had.map((t) => ({ kind: "task", id: t.id, label: t.data.text })));
    if (!plan.length) { if (!had.length) await records("All Items Checked Off · Nothing Added"); return true; }
    if (!own) { await put(list.save, { own: false, pasted: true, over: list.over }); return false; }
    const free = plan.filter((p) => ruleFor({ kind: "save", plan: [p] }, power.now(), true).rule === "free"), rest = plan.filter((p) => !free.includes(p));
    const some = (of: PlannedSave[]): ProposalContent => ({ kind: "save", plan: of, ...(names ? { names } : {}), ...(of.every((p) => p.kind === "task" && p.result && !p.result.reminder) ? { list: true as const } : {}) });
    const done = free.length ? (await put(some(free), { own: true })).state === "done" : true;
    if (rest.length) await put(some(rest), { own: true });
    return done;
  };

  // A status check is read-only. Its reply points back to the displayed ids, so a later
  // instruction can use exactly those rows and that day without parsing the answer as a title.
  const followList = async (text: string, before: ChatMessage[], of: Quoted | null, ready: () => Promise<Line>): Promise<boolean> => {
    const said = of?.turn ?? before.slice(before.map((m) => m.data.role).lastIndexOf("user") + 1);
    if (await takeFromList(text, todayISO(), before, said, Date.now(), {
      ready: async () => { const l = await ready(); return { today: l.desk.today, c: l.c, tasks: await l.desk.tasks() }; },
      save: (list) => putList(list, true), one: async (title, due) => (await put({ kind: "create_task", text: title, ...(due ? { due } : {}) }, { own: true })).state === "done",
      undo: (id) => asks.undo(id).then(() => undefined), filed: (id) => chat.revise(id, "Filed by Hand", { kind: "records" }).then(() => undefined), say: records,
    })) return true;
    const target = listTarget(text, todayISO(), before, of?.turn);
    if (!target) return false;
    const { shown, message, request, indices, selected, ids, day, hasRows } = target;
    if (!hasRows) {
      if (!/^(?:all|both|them|these|those|they|all of (?:them|these|those))$/.test(request.what)) return false;
      if (message && readKeepThat(text, todayISO()) && !request.check && !/\b(?:them|these|those) (?:both|all)\b/i.test(text)) return false;
      await records("Paste a List or Reply to One");
      return true;
    }
    if (!indices.length || ids.length !== indices.length) { await records("Which Items? · Choose by Number"); return true; }
    if (!shown || shown.ask.state === "done") {
      const tasks = await tasksSvc.listTasks(), found = ids.map((id) => tasks.find((t) => t.id === id));
      const present = found.flatMap((t) => t ? [{ id: t.id, title: t.data.text, due: t.data.due }] : []);
      const move = present.filter((t) => day && t.due !== day);
      if (!request.check && day && move.length && present.length === ids.length) {
        await put({ kind: "edit", of: "task", items: move.map(({ id, title }) => ({ id, title })), set: { act: "due", due: day } }, { own: true });
        return true;
      }
      await say("jarvis", found.map((t, i) => t ? `Already Saved: ${t.data.text}${t.data.due ? " · Due " + weekdayShortDate(t.data.due) : " · No Date"}` : `Not Found: ${selected[i]!.title}`).join("\n"),
        { kind: "records", listView: { id: message!.id, ids, day }, refs: present.map((t) => ({ kind: "task", id: t.id, label: t.title })) });
      return true;
    }
    if (shown.ask.state !== "open") { await records("List Closed · Nothing Changed"); return true; }
    if (request.check) {
      await say("jarvis", ["Not Saved Yet", ...selected.map((p) => p.title), day ? `Say “Add them all” to add these for ${weekdayShortDate(day)}.` : "Say “Add them all” to save these tasks."].join("\n"),
        { kind: "records", listView: { id: shown.id, ids, day } });
      return true;
    }
    const result = await asks.selectList(shown, indices, day, seed());
    if (!result) await records("Check the Latest List · Nothing Changed");
    return true;
  };

  /** Answered before the line is read for what it holds: a no to the card that was open, a bare mark, an undo. */
  const settle = async (text: string, history: ChatMessage[], of: Quoted | null, lineId: string): Promise<boolean | string> => {
    // WHAT HE SAYS TO THE CARD THAT WAS OPEN WHEN HE BEGAN THE LINE answers it, typed or spoken, as the tap does (saidToCard.ts). The ones folded under it are
    // left where they are. A yes is only the card's when nothing else was said after it, or when he opened it himself.
    // Said to one message, it is about that one: the card he answers is that card, wherever it stands, and what is taken back is what that line did.
    const was = of ? { id: of.to.id, his: true } : upThen.current, open = was ? history.find((m) => m.id === was.id) : undefined, asked = askOf(open), whole = open && isOpen(asked) ? saidToCard(asked, text) : null, more = open && isOpen(asked) && !whole ? answerAndMore(asked, text) : null, to = whole ?? more?.how ?? null;
    const since = open ? history.slice(history.indexOf(open) + 1).some((m) => m.data.role === "jarvis" && !askOf(m)) : false;
    if (open && asked && to && !(since && !was!.his && "yes" in to)) {
      spoke.current = true;
      await saidTo(open, saidBy(asked, lineId), to);
      if ("which" in to) await records(asked.options ? "Which one? · Tap it, or say it" : `${asked.title} · Yes or no`);
      if ("wait" in to) await records("Take your time · Nothing has changed");
      // "Yes, and add buy eggs": the card is answered, and the rest is a line of his like any other.
      return more?.rest || true;
    }
    if (more?.rest && !more.how) return more.rest;
    if (/^[\s?!.]+$/.test(text)) { await records("What do you want to ask?"); return true; }
    // Under a job his agents have, "never mind" takes it back, and "I'll do it myself" puts it on his list instead.
    if (LEAVE_IT.test(text.trim().toLowerCase().replace(/[.!]+$/, ""))) return false;
    const near: readonly ChatMessage[] = of ? of.turn : history, job = [...near].reverse().find((m) => m.data.role === "jarvis"), hand = job?.data.provenance?.hand;
    if (job && hand && handOpen(hand) && (MINE_NOW.test(text) || readNeverMind(text) || readTakeBack(text))) {
      const his = MINE_NOW.test(text);
      await handAct(job, his ? "task" : "back");
      if (!his) await records(`Taken Back · ${hand.job}`); else spoke.current = true;
      return true;
    }
    // The last thing said here is the receipt of something just done, and he takes it straight back.
    // "Delete it", said to something from this morning, is about the thing and asks first, as it always does; "undo this" is its Undo however old it is.
    const under = askOf(job), justDone = !!under && canUndo(under, Date.now()) && (Date.now() - under.at < JUST_NOW_MS || (!!of && !/\b(?:delete|remove|erase|cancel)\b/i.test(text)));
    // Under a change, "delete it" is about the thing and not the change, and so is "cancel it" of an event: both are asked about on a card.
    const did = under ? actOf(under.act) : null, changed = did?.kind === "move_event" || did?.kind === "edit" ? !!readOffIt(text) || (did.kind === "move_event" || did.of === "event" ? /^\W*(?:\w+,?\s+)?(?:cancel|delete|remove|erase)\s+(?:it|that)\b/i : /^\W*(?:\w+,?\s+)?(?:delete|remove|erase)\s+(?:it|that)\b/i).test(text) : false;
    // "Put it back", right after an Undo, is the change he took back and wants after all (justDone.ts).
    if (readJustDone(text)?.do === "redo" && [...near].reverse().map(askOf).find((a) => a?.state === "done" || a?.state === "undone")?.state === "undone") return false;
    // "That last change, undo it" is "undo that last change" (toThePoint.ts, otherWay.ts).
    if (!readUndo(text) && !readUndo(otherWay(text)) && !(justDone && !changed && (readTakeBack(text) || readNeverMind(text)))) return false;
    // The newest thing done, here or on another page. One from hours ago is not undone on three words.
    const line = [...near].reverse().find((m) => canUndo(askOf(m), Date.now()) && (!!of || Date.now() - askOf(m)!.at < UNDO_WORDS_MS)), took = of ? null : takeLastUndo(line ? askOf(line)!.at : 0);
    if (took) { await records(`Undoing: ${took}`); return true; }
    if (line) {
      spoke.current = true;
      // Several things done from one line of his are one thing to take back, as its Undo All is. "Undo the last one" is about the last one.
      const plan = askOf(line)!.plan?.id, all = plan && of?.to.id !== line.id && !/\blast\b/i.test(text) ? jobsOf(history, plan).filter((j) => canUndo(j.ask, Date.now())) : [];
      for (const id of all.length > 1 ? all.map((j) => j.id).reverse() : [line.id]) await asks.undo(id);
      return true;
    }
    await records(of ? "Nothing there to undo · Tell me what to change back" : "Nothing recent to undo · Tell me what to change back");
    return true;
  };

  /** His records, each read once, as of a moment. */
  const deskAt = (at: Date) => makeDesk({ tasks: tasksSvc, schedule, notes, people: peopleSvc, areas: catsSvc, decisions: decisionsSvc, waiting: waitingStore && waitingUid ? new WaitingService(waitingStore, waitingUid) : null, projects: projectsSvc, goals: goalsSvc, ledger, tracker, accounts: moneySvc, metrics: !!metricsSvc, strands, memory: brainMemory, trash }, { power: power.now(), ai: aiOn(), at });
  /** His line with everything it is read against, as things stood when he said it. */
  const readied = async (text_: string, o: Omit<Line, "text" | "asked" | "desk" | "off" | "c">, /** A line from before: what was last asked now is not what it was about. */ earlier = false): Promise<Line> => {
    const of = readFrom(o.history, o.from, o.at.getTime()), history = of?.history ?? o.history, before = of ? of.prior : earlier ? null : prior;
    const desk = deskAt(o.at);
    const [people, areas, projects] = await Promise.all([desk.people(), desk.areas(), multiline(text_) ? desk.projects() : []]);
    const active = projects.filter((p) => p.data.status === "active").map(({ id, data }) => ({ id, title: data.title, category: data.category }));
    // A name he put right before is read the way he spells it (W8; rules/spelling.ts). What is somebody else's is left as they wrote it.
    const text = o.pasted ? text_ : (await spelling(people.flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])])))(text_);
    // His line is put into plain words before anything reads it (plainWords.ts). The line itself stays as he typed it.
    const plain = o.pasted ? text : bareWords(text, desk.today), asked = o.pasted ? text : o.about ? readAbout(plain, o.about) : meant(plain, { prior: before, history, people, now: o.at.getTime() });
    const pin = o.pin ?? (o.about && asked !== plain ? o.about.id : undefined), given = { history, prior: before, about: o.about, ...(pin ? { pin } : {}) };
    const deps: PasteDeps = { ai, gather, tasks: tasksSvc, schedule, notes, categories: areas, projects: active, today: desk.today, peopleSvc, ...money, ...(strands ? { strands } : {}), ...(decisionsSvc ? { decisions: decisionsSvc } : {}), ...(flagOn("memory_v1") ? { people: capturePeople(people) } : {}), ...(rules ? { rules } : {}) };
    const off = elsewhere(given);
    return { ...o, text, asked, desk, off, c: { ...given, last: lastDone(history, o.at.getTime()), from: o.from, asks: aiOn() && !offline(), ctx: { ...await contextFor(deps), now: desk.now, knows: people.flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])]) },
      planned: async (e) => {
        // Nowhere for it here is said by whoever asked, never saved as something else.
        if ((e.bill && !ledger) || (e.expense && !tracker)) return null;
        const plan = await plannedFor(e, deps), used = JSON.stringify(plan);
        return plan ? { plan, names: Object.fromEntries([...areas.map((x) => [x.id, x.data.name] as const), ...people.map((x) => [x.id, x.data.name] as const), ...active.map((x) => [x.id, x.title] as const)].filter(([id]) => used.includes(id))) } : null;
      },
      ...(off.kept ? { kept: off.kept } : {}), answer: (q) => fromRecords(q, desk, off), theirs: (t) => theirSide(t, desk, off) } };
  };

  /** What each part of his line came to, carried out: everything sure is done first, in its order, and then what there is to say or to ask. One part
   *  that goes wrong never takes the others with it. What is left is what code was not sure of. */
  const carry = async (l: Line, parts: readonly Part[]): Promise<Part[]> => {
    let wrong: { e: unknown } | null = null;
    const safe = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { wrong ??= { e }; } };
    const { jobs, refs, undo } = jobsIn(parts), one = jobs.length === 1 ? jobs[0]! : null;
    // SEVERAL THINGS HE SAID ARE SEVERAL JOBS: each its own line, its own permission and its own receipt, and one that fails leaves the rest standing.
    if (one) await safe(() => put(one.content, { own: one.own, ...(one.tool ? { tool: one.tool } : {}), ...(one.over ? { over: one.over } : {}) }));
    else if (jobs.length) await safe(() => planOf(l.text, jobs, refs));
    // What it takes the place of goes back once the new one stands, so nothing is lost in between.
    if (!wrong) for (const id of undo) await safe(async () => { spoke.current = true; await asks.undo(id); });
    // Whatever reads his records next for this line reads them as they are after it: a thing just added was "not there any more" to the change behind it.
    if (jobs.length || undo.length) l.desk.fresh();
    // "Thanks" beside something done is answered by the thing done, and two of them by one reply.
    const more = parts.some((p) => p.read.kind !== "talk" && !(p.read.kind === "answer" && p.read.talk)), reply = more ? undefined : parts.find((p) => p.read.kind === "answer");
    // "The drill plan's finished and what else is due by Wednesday": the answer is what is so after the thing is done, never the list from before it.
    const since = async (p: Part): Promise<Part["read"]> => {
      if (!jobs.length || p.read.kind !== "answer" || p.read.talk || p.read.open) return p.read;
      const now = await l.c.answer(p.text).catch(() => null);
      return now?.kind === "answer" && !now.talk ? now : p.read;
    };
    for (const part of parts) await safe(async () => {
      const { text } = part, r = await since(part);
      switch (r.kind) {
        case "answer":
          if (r.talk && part !== reply) return;
          // "Got it" under a receipt: something was saved, so nothing here says otherwise.
          if (r.talk && r.text === HEARD) { await say("jarvis", heardAfter(l.history), { kind: "records" }); return; }
          if (!r.talk) setPrior({ question: text, ...(r.refs ? { refs: r.refs } : {}) });
          logAnswered("records");
          await say("jarvis", r.text, { kind: "records", ...(r.refs?.length ? { refs: r.refs } : {}), ...(r.shown?.length ? { shown: r.shown } : {}), ...(r.flags?.length ? { flags: r.flags.map((f) => ({ key: f.key, rev: f.rev })) } : {}), ...(r.card ? { card: r.card } : {}), ...(r.who ? { who: r.who } : {}) });
          // "Open my calendar" opens it. A line that waited for something and went by itself moves nothing under him.
          if (r.open && !l.held && !l.pasted && box.current && !box.current.draft().text.trim() && !box.current.draft().files.length) onOpen?.(r.open.kind, r.open.id);
          return;
        case "choose": {
          // Nothing it offers is allowed by his own settings, so there is nothing to pick between.
          const shut = asks.shut(r.options);
          if (shut) return records(shut);
          return void await asks.choose(r.title, r.options, { seed: seed(), ...(r.lines ? { lines: r.lines } : {}), ...(r.clash ? { clash: r.clash } : {}), ...(r.quiet ? { quiet: true } : {}), ...(r.fill !== undefined ? { fill: r.fill } : {}) });
        }
        case "question": return void await asks.question(r.title, r.fill, { seed: seed(), ...(r.lines ? { lines: r.lines } : {}) });
        case "draft": return runDraft(r);
        // Turned round to be read, it is not what he said: his own line goes to them.
        // Put another way it is plainer to whoever picks it up, and where that let go of anything he said they get his own line, whole.
        case "errand": return handOver(l.text.toLowerCase().includes(r.text.toLowerCase()) || parts.length > 1 || loaded(tailOff(l.text)).every((w) => wordsIn(r.text).some((x) => alike(stem(w), stem(x)))) ? asTyped(l.text, r.text) : l.text, "past");
        case "theirs": { const done = await withThem(supabase as unknown as RpcClient, r); return void await say("jarvis", done.text, { kind: "records", refs: [done.door], ...("see" in r ? { grant: { see: r.see.map((g) => ({ id: g.id, name: g.name })), to: r.to } } : {}) }); }
        default: return;
      }
    });
    if (wrong) throw (wrong as { e: unknown }).e;
    // News and nothing else ("practice went late"): it asks for nothing and files nothing, and he is still answered.
    if (!more && !reply) return parts.map((p) => ({ ...p, read: wantsDone(l.text) ? { kind: "unsure" } : { kind: "unsure", otherwise: { kind: "answer", text: HEARD, talk: true } } }));
    return parts.filter((p) => p.read.kind === "unsure" || p.read.kind === "unread");
  };

  /** PAST WHAT THE CHAT DOES ITSELF, HIS AGENTS HAVE IT (hand.ts). The line is written before the job is sent, with the key it goes under, so it is
   *  never lost in between, and the same line of his handed on twice is one job. */
  const handOver = async (job: string, why: HandWhy, o: { cause?: string; seed?: string } = {}): Promise<string> => {
    if (job.length > LONG_JOB) job = `${job.slice(0, LONG_JOB)}…`;
    spoke.current = true;
    const [id, key] = await idsFrom(o.seed ?? `${lineNow.current.id}:hand:${job}`, 2);
    const had = (await chat.list()).find((m) => m.data.provenance?.hand?.key === key);
    if (had) return had.data.text;
    const now = await team.known(), sent = lineNow.current.sent, hand: Hand = { job, why, key: key!, state: "waiting", at: Date.now(), ...(sent ? { line: sent } : {}), ...(o.cause ? { cause: o.cause } : {}), ...(!supabase || (now.reached && !now.members.length) ? { alone: true as const } : {}) };
    logAnswered("action");
    await say("jarvis", handWords(hand), { kind: "records", hand, refs: ROOM }, id);
    void team.go();
    return handWords(hand);
  };

  /** NOTHING HE SAYS IS LOST, AND NOTHING ENDS IN "TRY AGAIN" (later.ts). What could not go through is written on its own line, with when he said it and
   *  what of it is left, and goes by itself. This phone remembers the line until that is written, so there is no moment when nothing holds it. */
  const hold = async (l: Pick<Line, "text" | "from" | "at" | "about" | "pasted" | "held" | "doc" | "filed">, left: string[] | undefined, why: HeldFor, cause?: string): Promise<"held"> => {
    spoke.current = true;
    const was = l.held?.l, tries = was && was.why === why ? (was.tries ?? 0) + 1 : 0, about = l.about;
    const later: Later = { text: was?.text ?? l.text, saidAt: l.at.toISOString(), day: todayISO(l.at), clock: nowHHMM(l.at), why, line: l.from, tries, tried: Date.now(), next: Date.now() + againIn(why, tries),
      ...(about ? { about: { kind: about.kind, id: about.id, label: about.label, ...(about.once ? { once: true as const } : {}) } } : {}), ...(left ?? was?.left ? { left: left ?? was!.left! } : {}), ...(l.pasted ? { pasted: true as const } : {}), ...(l.doc ? { doc: l.doc } : {}), ...(l.filed ? { filed: true as const } : {}) };
    const text = heldWords(why, cause), provenance: ChatProvenance = { kind: "records", later };
    if (l.held) { inPlace.current = null; await chat.revise(l.held.id, text, provenance); return "held"; }
    const unmarked = marked.current === l.from;
    marked.current = null;
    // Said again while the first is still held: it is held once, and he is told so.
    if (laterOpen(await chat.list().catch(() => [])).some((x) => x.later.why && x.later.day === later.day && x.later.text === later.text)) {
      if (unmarked) endTurn(boxKey, l.from);
      await records(`I have that one already\n${heldWords(why)}`);
      return "held";
    }
    await chat.append({ role: "jarvis", text, provenance }, draw({ role: "jarvis", text, provenance }), (ok) => {
      if (unmarked) endTurn(boxKey, l.from);
      if (ok) return;
      putInBox(l.text);
      void say("jarvis", "Couldn’t hold that · Your words are back in the box", { kind: "error" }).catch(() => {});
    });
    await reload();
    return "held";
  };

  /** What code was not sure of. The AI reads it when it can be asked. When it cannot, what his words can still mean is put to him; a thing somebody
   *  has to do or answer is handed to his agents; and anything else is held and goes by itself. */
  const theRest = async (l: Line, left: readonly Part[], did: readonly string[]): Promise<"held" | "went"> => {
    let words = did.length ? left.map((p) => p.text).join("\n") : l.text;
    const instead = async (): Promise<boolean> => {
      const others = left.flatMap((p) => (p.read.kind === "unsure" && p.read.otherwise ? [{ text: p.text, read: p.read.otherwise }] : []));
      if (others.length < left.length) {
        // One part of it that cannot be read holds up no other: what the app read whole by itself is done, and only what is left waits (accounted.ts).
        const own = left.filter((p) => p.read.kind === "unsure" && p.read.stands);
        if (own.length) {
          await carry(l, own.flatMap((p) => (p.read.kind === "unsure" && p.read.otherwise ? [{ text: p.text, read: p.read.otherwise }] : [])));
          left = left.filter((p) => !own.includes(p)); did = [...did, ...own.map((p) => p.text)]; words = left.map((p) => p.text).join("\n");
        }
        return false;
      }
      // "January practice is inside, so write that down" is never answered "Got it · Nothing was saved": he asked for something, and it is held.
      if (wantsDone(words) && others.some((o) => o.read.kind === "answer" && o.read.text === HEARD)) return false;
      await carry(l, others);
      return true;
    };
    const keep = (why: HeldFor, cause?: string) => hold(l, did.length ? left.map((p) => p.text) : undefined, why, cause);
    // A list of his it needs could not be read: it waits for that, and nothing is guessed from what was left.
    const unread = [...new Set(left.flatMap((p) => (p.read.kind === "unread" ? p.read.lists : [])))];
    if (unread.length) return keep(offline() ? "net" : "busy", `I couldn’t read your ${unread.join(" or your ")}`);
    const theirs = async (why: HandWhy, cause?: string): Promise<"went"> => { await handOver(words, why, cause ? { cause } : {}); return "went"; };
    /** There is somebody to hand it to, and it is something they can do or tell him. */
    const able = async () => (l.doc === "sum" || (!l.pasted && wantsAnswer(words))) && (await team.known()).members.length > 0;
    if (!aiOn()) {
      if (l.pasted && l.doc !== "sum") return byRules(l);
      if (await instead()) return "went";
      return await able() ? theirs("off") : keep("off");
    }
    if (offline()) return await instead() ? "went" : keep("net");
    const r = await askModel(l, words, left, did);
    if (r.ended === "done") return "went";
    if (r.ended === "stopped") { setRetryText(l.text); await records("Stopped"); return "went"; }
    // It was asked and it is not something it does: somebody else has it. One it had nothing to say to goes to them too, or again by itself. What the app
    // can still make of his words by itself comes before either.
    if (r.ended === "none" && !l.pasted && await instead()) return "went";
    if (r.ended === "none") return r.why === "cannot" ? theirs("past") : await able() ? theirs("none") : keep("busy", "I didn’t get an answer back");
    const f = r.ranOut ? { text: "The AI took too long to answer", retryable: true } : chatFailure(r.e);
    // Nothing his words could mean without the AI is held up by it being out.
    if (!tooLong(r.e) && !l.pasted && !r.made && await instead()) return "went";
    if (f.retryable) return keep(offline() ? "net" : "busy", f.text);
    if (tooLong(r.e)) return theirs("past", f.text);
    if (teamCanFix(r.e)) {
      if (await able()) return theirs("down", f.text);
      setHandText(f.text);
      return keep("down", f.text);
    }
    // His own limit or his own switch: it is his to move, and its words say where.
    return await able() ? theirs("off", f.text) : keep(isUnavailableError(r.e) || isBudgetError(r.e) ? "off" : "down", f.text);
  };

  /** "LOOK BACK A FEW MINUTES AND ADD THE TASKS I ASKED FOR" (lookBack.ts; it could not see any, 26 December 2026). His own lines in that stretch, in every
   *  conversation; the ones nothing came of are read again as he meant them when he said them, and done the way they would have been then. */
  const goBack = async (text: string, line: Omit<Line, "text" | "asked" | "desk" | "off" | "c">, of: Quoted | null): Promise<"held" | "went" | null> => {
    // "Did you get this?", said to a line, is "did you get that?".
    const plain = bareWords(text, todayISO(line.at)), read = readLookBack(of ? plain.replace(/\b(?:this|that)(?: (?:one|line|message))?\b/i, "that") : plain, todayISO(line.at), line.at), own = of?.turn[0]?.data.role === "user" ? of.turn[0] : null;
    // Said to one line, it is that line, however long ago it was: "you didn't add this", "did you get that?", and to a line of his own, "do this".
    const asked: LookBack | null = own && (read ? read.label === "The Last Day" : of!.to === own && THIS_ONE.test(plain)) ? { want: read?.want ?? "add", label: "That Message", only: own.id, ...(read?.soft ? { soft: true as const } : {}) } : read;
    if (!asked) return null;
    const today = todayISO(line.at), all = [...await chat.list()].sort((a, b) => a.data.ts.localeCompare(b.data.ts));
    const over = (l: LookBack) => backOver(all, l, line.from, today, line.at), none = (b: Back) => !b.made.length && !b.waiting.length && !b.no.length && !b.failed.length && !b.owed.length;
    let l = asked, b = over(l);
    // He said a few minutes and it was longer ago than that: the last day, then the last week, before he is told there is nothing.
    for (const days of [1, 7]) if (none(b) && !asked.from && !asked.last && !asked.only) { l = { ...asked, since: line.at.getTime() - days * 86_400_000, label: days === 1 ? "The Last Day" : "The Last Week" }; b = over(l); }
    if (asked.soft && none(b)) return null;
    const now_ = await readied(text, line);
    const again = await readAgain(b.owed, now_.desk, async (m) => {
      if (m.data.pasted && (m.data.text.length > 300 || m.data.text.includes("\n"))) return [{ text: m.data.text, read: { kind: "unsure" } }];
      const there = all.filter((x) => (x.data.chat ?? "") === (m.data.chat ?? "")), then = await readied(m.data.text, { from: m.id, at: new Date(m.data.ts), pasted: !!m.data.pasted, about: null, history: there.slice(0, there.findIndex((x) => x.id === m.id) + 1) }, true);
      return wholeLine(then.text, then.desk, then.c, then.asked);
    });
    const tally = tallyLines(b, again, l, today), said = [tally.title, ...tally.lines].join("\n");
    if (asked.want === "check") {
      if (!tally.missed) { await records(none(b) && b.heard ? `Heard · “${outcomeOf(b.heard)}”\nThere Was Nothing in It to Save` : said, tally.refs); return "went"; }
      const day = /^(?:today|yesterday|this week|last week)$/i.test(l.label) ? ` ${l.label.toLowerCase()}` : "";
      spoke.current = true;
      await asks.choose(tally.title, [{ key: "add", label: tally.missed === 1 ? "Add It" : `Add All ${tally.missed}`, say: `add the tasks I asked for${asked.about ? ` about ${asked.about}` : ""}${day}` }], { seed: seed(), lines: tally.lines });
      return "went";
    }
    // Worked out already and it did not get there: that very step again, on its own line.
    for (const m of b.failed) { spoke.current = true; await asks.retry(m.id, askOf(m)!); }
    const after = b.failed.length ? await chat.list() : [], tried = b.failed.map((m) => { const a = askOf(after.find((x) => x.id === m.id)); return a?.state === "done" ? after.find((x) => x.id === m.id)!.data.text.split("\n")[0]! : `Not Saved Yet · ${failedName(m)}`; });
    const done = again.parts.filter((p) => p.read.kind === "do").map((p) => p.text), left = again.parts.length ? await carry(now_, again.parts) : [];
    if (again.changes.length) await asks.choose(again.changes.length === 1 ? "This One Never Happened Either" : "These Never Happened Either", again.changes.slice(0, 4).map((c, i) => ({ key: `c${i}`, label: outcomeOf(c), say: c, pin: "" })), { seed: seed(), lines: ["Nothing Changed Yet"], quiet: true });
    if (!again.parts.length && !tried.length && !again.changes.length) {
      if (!none(b) || again.there.length) { await records(said, tally.refs); return "went"; }
      // Nothing he asked for was found by its lines. The AI has the whole conversation in front of it; without one, he is told what was looked at.
      return theRest(now_, [{ text, read: { kind: "unsure", otherwise: { kind: "answer", text: [nothingIn(l.label), ...(b.heard ? [`The Last Thing You Said Was “${outcomeOf(b.heard)}”`] : [])].join("\n") } } }], []);
    }
    const more = [...tried, ...besides(b, again)];
    if (more.length) await records(more.join("\n"));
    return left.length ? theRest(now_, left, done) : "went";
  };

  /** Words he pasted, with no AI to read them: whatever the rules are sure of is one card, and nothing in them is done on its own say. */
  const byRules = async (l: Line): Promise<"went"> => {
    const got = await readOnly(l.text);
    if (got.plan.length) await put({ kind: "save", plan: got.plan, names: got.names }, { own: false });
    if (got.unread.length) await records(got.plan.length ? `Not saved · I couldn't read ${got.unread.length === 1 ? "one line" : "more than one line"} without the AI` : "I can’t read that one without the AI · Nothing was saved");
    else if (!got.plan.length) await records(got.note ?? "Nothing to save in that");
    return "went";
  };

  /** What he sent with a line, each where it is now: one too heavy to go inside a request has to be in his storage before it can go as a link. */
  const inReach = async (l: Line): Promise<readonly SentFile[]> => {
    const files = l.files ?? [];
    if (!fileStore || !files.some(goesByLink)) return files;
    let there: NonNullable<ChatMessage["data"]["files"]> = [];
    // The first of these may only be the end of a run that began before this line was let go.
    for (let n = 0; n < 2 && files.some((f, i) => goesByLink(f) && !there[i]?.path); n++) {
      await payOwed(boxKey, fileStore, chat).catch(() => false);
      there = (await chat.list()).find((m) => m.id === l.from)?.data.files ?? [];
    }
    return files.map((f, i) => { const path = f.path ?? there[i]?.path; return { ...f, ...(path ? { path } : {}) }; });
  };

  type FromModel = { ended: "done" } | { ended: "stopped" } | { ended: "none"; why: "cap" | "empty" | "cannot" } | { ended: "failed"; e: unknown; ranOut: boolean; made?: true };
  /** The AI reads it, with the conversation behind it and his records in reach, and what it asks for is placed like everything else. */
  const askModel = async (l: Line, words: string, left: readonly Part[], did: readonly string[]): Promise<FromModel> => {
    const { asked, pasted } = l, stop = new AbortController(), askedAt = Date.now();
    /** Something is wanted, so somebody has to do or answer it. "I can't believe it either" under small talk is only talk. */
    const needs = !!l.doc || (!!l.files?.length && !l.filed) || wantsAnswer(words) || asksForChange(asked) || (!readChatter(asked) && holdsSomething(asked, l.desk.today));
    let ranOut = false, made = false, laySheet = async () => {};
    /** One that goes into a line that is there already is not written out at the foot first. */
    const aloud = !inPlace.current || inPlace.current.used;
    /** The turn's own answer, said once: it takes the place of the words he watched arrive, in the same breath. */
    const answer = (text: string, provenance: ChatProvenance) => {
      const id = crypto.randomUUID();
      if (arriving.take()) wrote.current = id;
      setLanded(true);
      return say("jarvis", text, provenance, id);
    };
    setThinking(stop);
    asking.current = true;
    const limit = setTimeout(() => { ranOut = true; stop.abort(); }, toolsOn ? ASK_TOOLS_MS : ASK_MS);
    try {
      // A very long line looks for its records by its opening, and goes to the AI in a size it takes.
      const fit = fitForAI(l.text, toolsOn ? FIT_TOOLS : FIT_PLAIN);
      const asOf = readsStamp();
      const ctx = await gather(undefined, { message: l.text.slice(0, 2000) });
      const about = l.about, late = Date.now() - l.at.getTime() > 10 * 60_000, reply = l.history.find((m) => m.id === l.from)?.data.reply;
      // The conversation as it stands now: what this line has done already has its receipts in it.
      const now = did.length ? await chat.list() : l.history;
      // What it is told beside the cached context: the filed memory's citation rule, who his agents are, the coach's own words, the record he named, and
      // what of this very line is done already. Each read is best effort.
      const instructions = [
        await gatherFiledMemory(brainMemory, await peopleSvc.list().catch(() => []), { message: l.text.slice(0, 2000) }).then((f) => f.instructions).catch(() => ""),
        await team.known().then((t) => teamForModel(t.members, t.reached)),
        coach ? await coachWords(about?.kind === "workout" ? about.id : null).catch(() => COACH_UNREAD) : "",
        about && about.kind !== "workout" && refsOpen([about]) ? ["The person named one of their own records as what this message is about.", `Kind: ${about.kind}.`, `Its name, as data: ${JSON.stringify(about.label)}.`, about.once ? sentOnce(JSON.stringify(await onlyThis(about, l.desk))) : "Look it up before answering about it."].join(" ") : "",
        did.length ? alreadyDone(did, left.map((p) => p.text), now.filter((m) => m.data.role === "jarvis" && !l.history.some((h) => h.id === m.id)).map((m) => m.data.text.slice(0, 600))) : "",
        l.doc ? documentAsk(l.doc) : "",
        l.filed ? FILED_ALREADY : "",
        late ? saidThen(`${weekdayLongDate(todayISO(l.at))} at ${clock12(l.at)}`) : "",
      ].filter(Boolean).join("\n");
      // WHAT HE SENT WITH IT STANDS IN FRONT OF HIS WORDS (pictures.ts), and so does what he sent a moment before.
      const spell = await spelling(), shared = (await toSend(now)).map((m) => (m.data.role === "user" && !m.data.pasted ? { ...m, data: { ...m.data, text: spell(m.data.text) } } : m)), mine_ = await show(await inReach(l), fileStore), earlier = await show(lately(shared, l.from, l.at.getTime(), l.text), fileStore, FILES_ROOM - mine_.size);
      let room = FILES_ROOM - mine_.size - earlier.size;
      const laid = (turns: { role: "user" | "assistant"; content: string }[], before: string, files: AIBlock[]): AIMessage[] => {
        const last = turns.at(-1)!.content;
        return [...turns.slice(0, -1), { role: "user", content: before || files.length ? [...(before ? [{ type: "text" as const, text: before }] : []), ...files, { type: "text", text: last }] : last }];
      };
      if (!toolsOn) {
        // A request that died on the way is asked again before he is told anything (ai/again.ts). The proxy takes a small conversation without tools.
        const turns = laid(threadFor(shared, { id: l.from, text: replyForModel(reply, fit.text) }, PLAIN_ROOM), "", [...earlier.blocks, ...mine_.blocks]), seen = mine_.blocks.length + earlier.blocks.length > 0;
        const read = { question: looksLikeQuestion(asked), needs };
        const raw = (await stepHeard((heard) => ai.complete(turns, chatSystemPrompt(contextToText(ctx), instructions), { kind: "chat", background: false, reads: [], asOf, signal: stop.signal, ...(seen ? { tier: "chat" as const } : {}), ...(heard ? { onWords: heard } : {}) }),
          aloud ? (soFar) => arriving.hear(plainSoFar(soFar, read)) : undefined, stop.signal)).trim();
        if (did.length && NOTHING_LEFT.test(raw)) return { ended: "done" };
        if (!raw) return { ended: "none", why: "empty" };
        if (deadEnd(raw, { made: false, ...read }) === "cannot") return { ended: "none", why: "cannot" };
        setPrior({ question: asked });
        logAnswered("ai");
        await answer(raw, { kind: "ai", ...(about?.once ? { once: true as const } : {}) });
        return { ended: "done" };
      }
      // THE MODEL MAY LOOK THINGS UP (2026-10-24, chat box order), through the dispatcher and nothing else.
      const request = now.find((m) => m.id === l.from && m.data.role === "user") ?? [...now].reverse().find((m) => m.data.role === "user" && m.data.text === l.text);
      const reading = async (name: string) => { if (request) await chat.recordReads(request.id, [name]); };
      // WHAT IT ASKS FOR IS PLACED LIKE EVERYTHING ELSE. The model is how his words are read, so a change it asks for may be his own words or its own
      // idea, and code says which (tools/own.ts): his own goes by his settings, with a receipt and an Undo, and anything else is a card. A second change
      // makes it a plan, each job with its own permission (asks.ts, together).
      const mineBefore = now.filter((m) => m.data.role === "user" && !m.data.pasted && m.id !== request?.id).slice(-40).reverse().map((m) => m.data.text);
      const lookedAt = now.slice(-8).flatMap((m) => m.data.provenance?.refs ?? []), near = lookedAt.map((r) => r.label), shown = new Set(lookedAt.map((r) => r.id));
      let first: string | null = null, plan: string | null = null, called: Promise<string[]> | null = null, withWhom: ReturnType<typeof whoOf> | null = null, at_: ReturnType<typeof startsOf> | null = null;
      // The ids of what it makes come from his line and from what is being made, never from the order it was asked for in: the same line answered again
      // finds what it made, however the model lists it the second time.
      const times = new Map<string, number>();
      const seedOf = (c: ProposalContent) => { const k = slotOf(c), n = times.get(k) ?? 0; times.set(k, n + 1); return `${lineNow.current.id}:ai:${k}:${n}`; };
      // ONE PAPER IS ONE YES. What is added off a picture, a document or pasted words is gathered while it reads, and goes up as one card with every part of
      // it on it, each still his to change: a season of fourteen games is not fourteen cards. What touches something he has already is a line of its own.
      const sheet = { seed: `${lineNow.current.id}:ai:sheet`, plan: [] as PlannedSave[], names: {} as Record<string, string>, tool: "own" as ProposalTool }, [sheetId] = await idsFrom(sheet.seed, 1);
      const alone = (names: Record<string, string>) => ({ area: (id: string) => names[id], person: (id: string) => names[id] });
      const lay = async (content: ProposalContent, o: { own: boolean; tool: ProposalTool; pasted?: true }, seed_: string): Promise<Placed> => {
        making.current++;
        made = true;
        try {
          if (!first) { const p = await asks.place(content, { ...o, seed: seed_ }); if ("id" in p) first = p.id; return p; }
          plan ??= await asks.together(outcomeOf(words), first, lineNow.current.id);
          return await asks.add(plan, { content, ...o }, seed_);
        } finally { made_(); }
      };
      laySheet = async () => {
        const all = sheet.plan.splice(0);
        if (all.length) await lay({ kind: "save", plan: all, ...(Object.keys(sheet.names).length ? { names: sheet.names } : {}) }, { own: false, tool: sheet.tool, pasted: true }, sheet.seed);
      };
      const place = async (tool: ProposalTool, asked_: ProposalContent): Promise<Placed> => {
        const his = pasted ? null : asHis(asked_, { line: l.text, plain: asked, before: mineBefore, near, shown, known: await (called ??= namesOf(l.desk)), whose: await (withWhom ??= whoOf(l.desk)), starts: await (at_ ??= startsOf(l.desk)), today: l.desk.today }), content = his ?? asked_, own = !!his, left = his ? leftOff(asked_, his) : [];
        // The same thing asked for twice in a few minutes is on his list once.
        const there = madeJustNow(await chat.list(), content, Date.now());
        if (there) return { state: "done", id: there.id, text: there.data.text, refs: there.data.provenance?.refs ?? [] };
        const had = content.kind === "create_task" ? onList(content.text, content.due, await tasksSvc.listTasks().catch(() => [])) : null;
        if (had) return { state: "done", id: l.from, text: `${had.data.text} is on the list already`, refs: [{ kind: "task", id: had.id, label: had.data.text }] };
        // What was read off a picture or a document is somebody else's words, like anything pasted.
        const theirs = pasted || (!own && mine_.blocks.length + earlier.blocks.length > 0), adds = theirs ? addsOf(content) : null;
        if (!adds) { const p = await lay(content, { own, tool, ...(theirs ? { pasted: true as const } : {}) }, seedOf(content)); return left.length && (p.state === "done" || p.state === "open") ? { ...p, left } : p; }
        const no = asks.refused(content, false);
        if (no) return { state: "never", text: no };
        if (sheet.plan.length + adds.plan.length > SHEET_MOST) return { state: "failed", id: "", text: REFUSAL_TEXT.too_many_cards };
        // The same thing read off it twice is one thing on the card.
        const same = (p: PlannedSave) => JSON.stringify([p.kind, p.title.trim().toLowerCase(), p.result ?? null]), had_ = new Set(sheet.plan.map(same));
        sheet.plan.push(...adds.plan.filter((p) => !had_.has(same(p))));
        Object.assign(sheet.names, adds.names);
        sheet.tool = tool;
        return { state: "open", id: sheetId!, lines: planLines(adds.plan, alone(adds.names)).split("\n") };
      };
      // "Can you please move it?" is an order with manners, whatever mark it ends on.
      const own = !pasted && (asksForChange(asked) || (!readChatter(asked) && !looksLikeQuestion(asked)));
      // What he has stands in front of his line with a ref on each thing (tools/atHand.ts), in place of the bare names the context carries.
      const hand = await tools.inHand(l.desk, [asked, l.text, ...l.history.slice(-3).map((m) => m.data.text.slice(0, 400))].join("\n")), known = hand.text ? { ...ctx, openTasks: [], events: [], billsLine: "" } : ctx;
      const system = chatToolPrompt(), before = beforeHisLine(contextToText(known), [hand.text, instructions].filter(Boolean).join("\n"), own);
      const talk: TurnOpts["talk"] = {
        // What it can't do here is a job for his agents, with the conversation behind it. The same job asked for twice in one line is one job.
        handOff: (job) => handOver(job, "past"),
        choose: async (c) => { making.current++; try { await asks.choose(c.title, c.options, { seed: `${lineNow.current.id}:ask:${c.title.toLowerCase()}`, ...(c.lines ? { lines: c.lines } : {}), ...(c.fill !== undefined ? { fill: c.fill } : {}) }); } finally { made_(); } },
        undoes: !pasted && (asksBack(l.text) || asksBack(asked)),
        async undo(id) {
          const at = async () => (await chat.list()).find((m) => m.id === id), was = askOf(await at());
          if (!canUndo(was, Date.now())) return { ok: false, text: was?.state === "undone" ? UNDO_TEXT.already : UNDO_TEXT.not_here };
          await asks.undo(id);
          const now_ = await at();
          return { ok: askOf(now_)?.state === "undone", text: now_?.data.text ?? "" };
        },
      };
      const change = asksForChange(l.text) || asksForChange(asked), inWords = asksForWords(asked);
      // AS IT IS WRITTEN. Each telling of the answer so far is judged by what the whole of it is judged by below (liveWords.ts), and what is said at the end is
      // worked out there exactly as it always was. `past`: what the first asking had done, when this is the second.
      let past: Parameters<NonNullable<TurnOpts["writing"]>>[1] | null = null;
      const writing: TurnOpts["writing"] = aloud ? (soFar, outs) => arriving.hear(wordsSoFar(soFar, [...(past ?? []), ...outs], { change, own, needs, words: inWords, again: !!past })) : undefined;
      const ask = (turns: AIMessage[]) => tools.run(turns, system, { recordRead: reading, place, soon: (ids) => asks.soon(ids), talk, signal: stop.signal, asOf, ...(writing ? { writing } : {}), line: { id: l.from, desk: l.desk, elsewhere: l.off, send: toSend, named: [...namedIn(shared), ...hand.refs], show: async (files) => { const s = await show(files, fileStore, room); room -= s.size; return s.blocks; } } });
      // Too much to send at once: once more by itself and shorter, before he is told anything.
      const smaller = async (e: unknown, sent: number): Promise<Awaited<ReturnType<typeof ask>>> => {
        const room = FIT_STEPS.find((n) => n < sent);
        if (stop.signal.aborted || !tooLong(e) || !room) throw e;
        const less = fitForAI(l.text, room);
        fit.cut = fit.cut || less.cut;
        return ask(laid([{ role: "user", content: less.text }], before, mine_.blocks)).catch((again) => smaller(again, room));
      };
      const thread = laid(threadFor(shared, { id: l.from, text: replyForModel(reply, fit.text) }), before, [...earlier.blocks, ...mine_.blocks]);
      let turn = await ask(thread).catch((e) => smaller(e, Math.min(fit.text.length + 1, FIT_TOOLS + 1)));
      /** WHAT THE TURN ACTUALLY DID: what it asked for, and where each of those stands now (he may have tapped a card while the model was writing). */
      const stands = async () => { const list = await chat.list().catch(() => [] as ChatMessage[]); return tallyOf(turn.outcomes, (id) => askOf(list.find((m) => m.id === id))?.state); };
      let cards = await stands();
      const { strict } = readingOf(turn.outcomes, change);
      // The app did the part of it that was asked for, and what was left was only talk ("what was it, oh yeah"): nothing more is said about it.
      if (NOTHING_LEFT.test(turn.text)) { if (did.length && !cameOf(turn.outcomes, cards)) return { ended: "done" }; turn = { ...turn, text: "" }; }
      // NEVER "I CAN'T", NEVER AN OFFER OF THE THING HE JUST ASKED FOR (tools/deadEnds.ts). It is told once what it missed; after that it is somebody
      // else's job, and never his to say again.
      const came = () => cameOf(turn.outcomes, cards);
      // A turn that only read what was done before is a report of it, and a true one.
      const report = () => !strict && readingOf(turn.outcomes, change).report;
      const end = deadEnd(turn.text, { made: came(), question: !own, needs, words: inWords }) ?? (!own && !came() && !report() && screenClaims(turn.text, cards, strict).screened ? "claimed" : null);
      if (end) {
        const before = turn;
        // What was up of it is not going to stand.
        arriving.hear("");
        past = before.outcomes;
        const once = await ask([...thread, { role: "assistant", content: turn.text }, { role: "user", content: end !== "claimed" ? NOT_AN_END[end] : own ? NOT_DONE_YET : ASKED_NOT_DONE }]);
        turn = { ...once, outcomes: [...before.outcomes, ...once.outcomes] };
        cards = await stands();
        if (!came() && (HANDED.test(turn.text) || deadEnd(turn.text, { made: false, question: !own, words: inWords }))) return { ended: "none", why: "cannot" };
        if (HANDED.test(turn.text)) turn = { ...turn, text: "" };
      }
      if (turn.ended === "cap" && !came()) return { ended: "none", why: "cap" };
      await laySheet();
      // The choices are the question and the job's line is where it stands: neither is said a second time in the model's words.
      for (const kind of ["asked", "handed"] as const) if (turn.outcomes.some((o) => o.talk === kind)) turn = { ...turn, text: besideTheCard(turn.text, kind) };
      setPrior({ question: asked });
      logAnswered("ai");
      // What it says it did is shown only when all of it is so; otherwise those sentences come out, and the thread says where he really stands. A turn
      // that only read the activity log is reporting earlier work, which is true and is left alone.
      const said = report() ? { text: turn.text, screened: false } : screenClaims(turn.text, cards, strict);
      if (said.screened || (!turn.text && cards.opened > 0)) {
        // Something is left to say, or the cards' own lines already said it all. What the model kept is still its answer; the line after it is the app's.
        const line = notDoneLine(cards), kept = said.screened ? said.text : line ?? "", cited = !kept || kept === line ? [] : citedRefs(kept, turn.outcomes);
        if (kept) await answer(kept, { kind: kept === line ? "records" : "ai", ...(cited.length ? { refs: cited } : {}) });
      } else if (!turn.text) {
        if (!cards.made && !turn.outcomes.some((o) => o.talk)) return { ended: "none", why: "empty" };
      } else {
        const cited = citedRefs(turn.text, turn.outcomes);
        await answer(turn.text, { kind: "ai", ...(cited.length ? { refs: cited } : {}), ...(l.about?.once ? { once: true as const } : {}) });
      }
      if (fit.cut) await records("I read the start and the end of that · The middle was too long");
      if (turn.cut) await records("That answer stopped short · Say go on for the rest");
      return { ended: "done" };
    } catch (e) {
      // HIS STOP KEEPS WHAT WAS WRITTEN: the sentences on the page stay as the answer, and the line under them says it was stopped. Every other end takes them
      // away: a half answer is never left looking like a whole one.
      if (stop.signal.aborted && !ranOut) {
        const written = arriving.take();
        if (written) await say("jarvis", written, { kind: "ai" }, (wrote.current = crypto.randomUUID()));
        return { ended: "stopped" };
      }
      // What it had read by then is not lost with it.
      await laySheet().catch(() => {});
      return { ended: "failed", e, ranOut, ...(made ? { made: true as const } : {}) };
    } finally {
      clearTimeout(limit);
      arriving.take();
      modelTook(l.from, Date.now() - askedAt);
      asking.current = false;
      setThinking(null);
    }
  };

  /** An earlier line is being taken the place of in this turn. */
  const replacing = useRef(false);
  /** What an earlier line did is taken back and it leaves, with this one in its place. A line that was itself waiting to take one hands that on. Where `ready` says no,
   *  what the first did stands for now, and this one still has its place to take. Hands back the card the first was the answer to, which asks again. */
  const standFor = async (first: string, line: string, ready: () => Promise<boolean>): Promise<string | undefined> => {
    replacing.current = true;
    let at: string | undefined = first, able: boolean | undefined, asksAgain: string | undefined;
    for (let n = 0; at && n < 20; n++) {
      const list = await chat.list(), was = list.find((m) => m.id === at), told = answeredWith(list, at);
      if (was && !cameToNothing(list, at) && !(able ??= await ready())) break;
      setGone((g) => new Set([...g, ...turnOf(list, at!).map((m) => m.id)]));
      if (was) await takeThePlaceOf(at, { list: () => chat.list(), undo: (id) => asks.undo(id), now: Date.now, leave: async (m) => {
        // One that will not go stays where it is, said to be undone, and the new line is done all the same.
        const left = await chat.remove(m.id).catch(() => null);
        // His own words are never gone for good: they wait in the Trash with everything else he took out. What he sent with them goes on with the new line.
        if (left && m.data.role === "user") await trash?.keep({ id: m.id, entityType: ENTITY_CHAT, data: { ...left.data, files: undefined } as unknown as ItemData, deletedAt: new Date().toISOString() });
      } });
      if (told && await asks.reopen(told.id)) asksAgain = told.id;
      at = was?.data.instead;
    }
    await chat.mark(line, { instead: at });
    return asksAgain;
  };
  /** Somebody can read this line now: the AI can be asked, or code is sure of it. */
  const canRead = async (text: string, line: Parameters<typeof readied>[1]): Promise<boolean> => {
    if ((aiOn() && !offline()) || multiline(text)) return true;
    const l = await readied(text, line);
    return (await wholeLine(l.text, l.desk, l.c, l.asked)).every((p) => p.read.kind !== "unsure" && p.read.kind !== "unread");
  };
  /** `retryOf` answers words that are in the thread already: a line tried again, one that was being held (`held`), or one the app was closed on. `pin`:
   *  the one he picked, of several his words fit. `line`: the message they came from. `at`: when he said them. */
  const send = async (retryOf?: string, say_?: Saying, o: { pin?: string; line?: string; at?: number; held?: { l: Later; id: string }; doc?: "pull" | "sum" } = {}): Promise<"held" | "went" | "there"> => {
    const text = retryOf ?? (say_ ? say_.text || say_.files.map((f) => f.name).join(", ") : "");
    if (!text || busy) return "held";
    if (say_) pastedWords.current = say_.pasted;
    if (o.held) pastedWords.current = o.held.l.pasted ? text : null;
    heldAt.current = o.held ? Date.parse(o.held.l.saidAt) : null;
    if (o.doc) pastedWords.current = text;
    const pasted = !!pastedWords.current && text.includes(pastedWords.current);
    if (!pasted) pastedWords.current = null;
    const from = o.line ?? say_?.id ?? [...msgs].reverse().find((m) => m.data.role === "user" && m.data.text === text)?.id ?? crypto.randomUUID();
    // Sent in place of an earlier line, it still answers what that one answered, the picture that went with it goes with this one, and so do his marks.
    const was = say_?.instead, along = was?.files ?? [];
    if (was) setGone(new Set(turnOf(msgs, was.id).map((m) => m.id)));
    const before = pasted ? undefined : say_?.heard ?? (was ? msgs.find((m) => m.id === was.id)?.data.text : undefined);
    putRight.current = before ? { was: before, now: text } : null;
    const with_ = o.doc ? [] : (say_ ? along : msgs.find((m) => m.id === from)?.data.files ?? []).filter(canShow);
    lineNow.current = { id: [from, o.pin, o.doc, o.held?.l.left?.join("\n")].filter(Boolean).join(":"), n: 0, text, ...(say_?.files.length || with_.length ? { sent: from } : {}) };
    const line = { text, from, pasted, at: new Date(o.at ?? Date.now()), about: o.held ? (o.held.l.about ?? null) : about, ...(o.pin ? { pin: o.pin } : {}), ...(o.held ? { held: o.held } : {}), ...(o.doc ? { doc: o.doc } : {}) };
    // His Send This Once was for one send (ai/sendOnce.ts): this is it, and the record is not named on the next one.
    if (line.about?.once && !o.held) clearAbout();
    spoke.current = false;
    inPlace.current = null;
    // He spoke: from here the foot is what he is looking at, the first words of the day included. A line that goes by itself moves nothing.
    if (!o.held) atFoot.current = true;
    setBusy(true);
    setRetryText(null);
    setHandText(null);
    // This phone remembers the line until something has come of it (turnMark.ts). One with files is looked after by its files.
    if (say_ && !say_.files.length) { beginTurn(boxKey, { id: from, text, at: Date.now(), ...(pasted ? { pasted: true as const } : {}) }); marked.current = from; }
    // NO TURN HANGS (Dave, 23 December 2026: "It's just froze not doing anything?"). Whatever it is waiting on, a turn ends in an answer or in
    // a plain line that says what went wrong. A card he has not answered and an answer he can stop are not hangs.
    const mine = ++turn.current;
    // A save under way is given longer, since each request gives up by itself. One that neither lands nor fails is let go of too: what it was making has its
    // own id, so the line going again makes nothing twice, and the line he said after it stops waiting (27 December 2026).
    let waited = 0, clock = setTimeout(function late() {
      if (turn.current !== mine) return;
      if (asking.current || (making.current && ++waited < 3)) { clock = setTimeout(late, TURN_MS); return; }
      making.current = 0;
      turn.current++;
      // "Looking…" stands until the line that takes its place is there: never a moment with nothing under his words.
      let free = false;
      const over = () => { if (!free) { free = true; setBusy(false); } };
      void hold(line, undefined, "busy", "I couldn’t reach your records in time").catch(() => {}).then(over);
      setTimeout(over, 3_000);
    }, TURN_MS);
    let ended: "held" | "went" = "went";
    underway.current++;
    try {
      if (say_) {
        setSaying(boxKey, say_.id, "saving");
        const files = [...say_.files.map((f) => ({ name: f.name, mime: f.mime, held: f.id })), ...along], reply = say_.reply ?? was?.reply;
        // Pasted words are kept as pasted: they may be somebody else's, and nothing in them is ever taken for his own (tools/own.ts).
        const said = { role: "user" as const, text, ...(files.length ? { files } : {}), ...(pasted ? { pasted: true as const } : {}), ...(reply ? { reply } : {}), ...(was ? { instead: was.id, ...(was.star ? { star: was.star } : {}), ...(was.pin ? { pin: was.pin } : {}) } : {}) };
        if (say_.files.length) holdOwed(say_.id);
        // Saved with a picture: the picture is owed to the line before the line leaves this list, so there is no moment when nothing holds it.
        const stored = await chat.append(said, draw(said, say_.id), (ok) => { if (!ok) { setSaying(boxKey, say_.id, "failed"); return; } if (say_.files.length) owe(boxKey, say_.id, [...say_.files, ...along.map((f) => ({ ...f, id: f.path!, bytes: 0 }))]); savedIt(boxKey, say_.id); }).then(() => true, () => false);
        // Refused: the line comes off the page and goes back to him (the effect below), and the one note above the box says so. A second notice for
        // the same thing stood over the first and told him to check a connection that was fine.
        if (!stored) { setMsgs((list) => list.filter((m) => m.id !== say_.id)); setSaying(boxKey, say_.id, "failed"); return "went"; }
      }
      try {
        let history = await reload();
        if (turn.current !== mine) return "went";
        // HE CHANGED AN EARLIER LINE AND SENT IT AGAIN (inPlaceOf.ts). Where nobody can read the new one yet, what the first did stands until somebody can.
        const first = history.find((m) => m.id === from)?.data.instead;
        let toldTo: string | undefined;
        if (first) {
          const again_ = await standFor(first, from, async () => !!o.held || pasted || canRead(text, { ...line, history }));
          history = await reload();
          if (turn.current !== mine) return "went";
          // The first one was his answer to a card, which asks again: this one is said to it. A question with no gap to fill takes whatever he says.
          const a = askOf(history.find((m) => m.id === again_));
          if (again_ && a) { if (a.kind === "question" && a.fill === undefined) toldTo = again_; else upThen.current = { id: again_, his: true }; }
        }
        // What every reader below is given: his line spelled out, with the talk around it gone (plainWords.ts). `text` is what he typed, and is what is kept, held and
        // sent on. Read only here: his words are on the screen by now, and nothing he sends waits to be drawn until it has been read.
        const heard = pasted ? text : bareWords(text, todayISO());
        // Its answer takes the place of the line that was holding it, unless he has said something since: then it lands at the foot, where he is.
        const over = o.held && history.slice(history.findIndex((m) => m.id === from) + 1).some((m) => m.data.role === "user");
        if (o.held && !over) inPlace.current = { id: o.held.id, used: false };
        // SAID TO A QUESTION. He opened it and answered in his own words, or what he said is only what it asked for (onlyAnswer.ts).
        const of = readFrom(history, from, line.at.getTime()), card = askOf(of?.to);
        // A question of the app's that he answers from its own message, in words that are not one of its ways on, is answered with them.
        const askedId = toldTo ?? (say_ ? answers.current.get(say_.id) : undefined) ?? (of && card && isOpen(card) && (card.kind === "question" || card.kind === "choice") && !saidToCard(card, heard) ? of.to.id : undefined);
        if (say_) answers.current.delete(say_.id);
        let bare: string | null = null;
        const before = history.slice(0, history.findIndex((m) => m.id === from)), last = before.map((m) => m.data.role).lastIndexOf("user");
        const to_ = history.find((m) => m.id === askedId) ?? (pasted || !say_ || of ? undefined : [...before].reverse().find((m) => {
          const a = askOf(m);
          if (!a || !isOpen(a) || a.by || !a.fill || Date.now() - a.at >= CARD_MS || bare) return false;
          bare = onlyAnswer(a, heard, todayISO(), before.indexOf(m) > last);
          return !!bare;
        })), said_to = askOf(to_);
        if (to_ && isOpen(said_to) && !pasted) {
          await asks.words(to_.id, saidBy(said_to, from), text);
          // One of his agents asked it: the answer is theirs.
          if (said_to.by) { spoke.current = true; await team.tell(said_to, { key: "", label: text, say: text }, to_.id); return "went"; }
          if (said_to.fill !== undefined) return (await send(filledIn(todayISO(new Date(said_to.at)) === todayISO() ? said_to.fill : datedFrom(said_to.fill, todayISO(new Date(said_to.at))), bare ?? text), undefined, { line: from })) === "held" ? "held" : "went";
        }
        const whole = !o.held?.l.left && !o.doc, there = () => (inPlace.current?.used ? "there" as const : "went" as const);
        if (say_?.files.length) { const done = await withFiles(say_, { ...line, history }); if (done) { ended = done; return done; } }
        // A line that came with a picture, gone through again: it is read with the picture, as it was the first time.
        if (with_.length) {
          ended = await theRest(await readied(text, { ...line, history, files: with_, ...(o.held?.l.filed ? { filed: true as const } : {}) }), (o.held?.l.left ?? [text]).map((t) => ({ text: t, read: { kind: "unsure" as const } })), []);
          return ended === "held" ? ended : there();
        }
        if (!pasted && whole && !line.about && await followList(heard, before, of, () => readied(text, { ...line, history }))) return there();
        if (!pasted && !line.about && await sayASet(heard)) return there();
        const settled = !pasted && whole ? await settle(heard, history, of, from) : false;
        if (settled === true) return there();
        if (settled) return (await send(settled, undefined, { line: from })) === "held" ? "held" : "went";
        // "Ask this again", said to a question of his, is that question.
        if (!pasted && of?.to.data.role === "user" && THIS_ONE.test(heard) && looksLikeQuestion(of.to.data.text)) return (await send(of.to.data.text, undefined, { line: from })) === "held" ? "held" : "went";
        // Before his team hears of it: "you didn't save my tasks" is mended by saving them.
        const back = !pasted && whole && !line.about ? await goBack(text, { ...line, history }, of) : null;
        if (back) { ended = back; return back === "held" ? back : there(); }
        if (!pasted && whole && await toTheTeam(text, history, from, line.about, of)) return there();
        if (turn.current !== mine) return "went";
        if (!pasted && await coachSays(heard, line.about?.kind === "workout" ? line.about.id : null)) return there();
        if (!o.pin && !o.held && !o.doc) void sideBySide(text);
        // A document with nothing said about it is kept whole, and what to do with it is his to say.
        const long = whole ? longPaste(text, pasted ? pastedWords.current : null, from) : null;
        if (long) { await asks.choose(long.title, long.options, { seed: seed(), lines: long.lines }); return "went"; }
        const l = await readied(text, { ...line, history });
        if (o.doc) { ended = await theRest(l, [{ text, read: { kind: "unsure" } }], []); return ended === "held" ? ended : there(); }
        // A list is read by its lines, with the AI on or off (paste/listRows.ts). One he typed is his own words, and it is saved as they are.
        const lines = whole && !line.about ? (multiline(l.text) ? l.text : onLines(l.text, !!pasted, sureTask)) : null, list = lines ? await listPreview(lines, l.desk.today, l.c, pasted ? displayed(before.at(-1)) : null, await l.desk.tasks()) : null;
        if (list && (pasted || list.sure)) { await putList(list, !pasted); return there(); }
        // PASTED WORDS ARE SOMEBODY ELSE'S until he says otherwise. One short line of them is read like any other, so a question is answered and a
        // move is a move, and every change in it is a card (`own`, in the asks). More than that is one approval for all of it, with nothing acted on.
        // A message somebody wrote him is for whoever can read it: a hello and a name are not the start of an event.
        const short = pasted && text.length <= 300 && !text.includes("\n") && !wroteToHim(text) ? await wholeLine(l.text, l.desk, l.c, l.asked) : null;
        const known = short?.length === 1 && ["do", "answer", "choose", "talk"].includes(short[0]!.read.kind) ? short : null;
        const parts: Part[] = pasted || isLong(text) ? known ?? [{ text, read: { kind: "unsure" } }] : await wholeLine(l.text, l.desk, l.c, l.asked);
        if (turn.current !== mine) return "went";
        // Lines with nothing in front of them ("uniform sizes", "van keys") that no reader is sure of one by one are still a list when every one of them is a thing.
        if (list?.things && !pasted && parts.some((p) => p.read.kind === "unsure")) { await putList(list, true); return there(); }
        const left = await carry(l, parts);
        if (left.length) ended = await theRest(l, left, parts.filter((p) => !left.includes(p) && p.read.kind !== "talk").map((p) => p.text));
      } catch {
        // The line is in the thread; what failed is reading the records behind the answer, or writing it. It is held like anything else that could not go.
        if (turn.current === mine) ended = await hold(line, undefined, offline() ? "net" : "busy", "I couldn’t reach your records").catch(() => { spoke.current = true; showToast({ error: true, message: "Couldn't reach your records · Your words are still here" }); return "went" as const; });
      } finally {
        if (underway.current === 1) await repairs().catch(() => {});
        // NEVER SILENCE. Whatever road a line went down, it ends in words, a card, or somebody who has it.
        if (turn.current === mine && !spoke.current && (await chat.list().catch(() => [])).at(-1)?.data.role === "user") await handOver(text, "none").catch(() => {});
      }
      return ended === "went" && inPlace.current ? (inPlace.current as { used: boolean }).used ? "there" : "went" : ended;
    } finally {
      underway.current--;
      if (was || replacing.current) { replacing.current = false; setGone(NONE_GONE); }
      clearTimeout(clock);
      if (marked.current === from) { marked.current = null; endTurn(boxKey, from); }
      inPlace.current = null;
      putRight.current = null;
      if (turn.current === mine) { asking.current = false; setBusy(false); }
      // Whatever this turn did not file goes to its line.
      if (say_?.files.length) { releaseOwed(say_.id); payUp.current(); }
    }
  };
  /** EDIT AND RESEND: his words are in the box again, and what he sends stands for the line they came from. One from another day is only a start for a new one. */
  const changeLine = (m: ChatMessage) => {
    clearReply(thread);
    setAnswering(null);
    putInBox(m.data.text, m.data.pasted);
    setInstead(boxKey, isEarlier(m) || m.data.files?.some((f) => !f.path) ? null : { id: m.id, text: quoteOf(m.data.text) });
  };
  /** TRY AGAIN: what the first try said leaves when there is a second. What it did, and what it asks of him, stands. */
  const again = async (line: ChatMessage) => {
    const had = new Set(msgs.map((m) => m.id)), first = onlySaid(msgs, line.id);
    setGone(new Set(first.map((m) => m.id)));
    try {
      await send(line.data.text, undefined, { line: line.id });
      const came = turnOf(await chat.list(), line.id).filter((m) => !had.has(m.id));
      if (came.length && !came.some((m) => m.data.provenance?.later || m.data.provenance?.kind === "error" || m.data.text === "Stopped")) for (const m of first) await chat.remove(m.id);
    } catch { /* the first answer is there as it was */ } finally { setGone(NONE_GONE); }
  };
  // The line his next one is for is gone, or is another day's by now, or he cleared the box and left: what he says next is a new line.
  const opened_ = useRef(false);
  useEffect(() => {
    if (!msgs.length) return;
    const on = insteadOf(boxKey), l = on ? msgs.find((m) => m.id === on.id) : undefined;
    if (on && (!l || isEarlier(l) || (!opened_.current && !box.current?.draft().text.trim()))) setInstead(boxKey, null);
    opened_.current = true;
  }, [msgs, boxKey]);
  const sendRef = useRef(send);
  sendRef.current = send;
  // One he picked that stands for words is answered like a line of his, once nothing else is being answered.
  useEffect(() => { if (!busy && picked) { setPicked(null); void sendRef.current(picked.words, undefined, { pin: picked.key, ...(picked.line ? { line: picked.line } : {}) }); } }, [busy, picked]);
  // One at a time, in the order he sent them.
  const next = said_.find((x) => x.state === "next");
  useEffect(() => { if (!busy && !picked && next) void sendRef.current(undefined, next); }, [busy, !!picked, next?.id]);
  // Not saved: the words and files go back in the box, where the arrow is the retry. If he has started on something else, the line waits in the thread.
  const [back, setBack] = useState<"words" | "file" | null>(null);
  useEffect(() => {
    const s = said_.find((x) => x.state === "failed");
    if (s && box.current?.give({ text: s.text, files: s.files, pasted: s.pasted, was: { id: s.id, text: s.text, files: s.files.map((f) => f.id), to: null } })) { saidIt(boxKey, s.id); if (s.reply) giveReply(thread, s.reply); if (s.instead) setInstead(boxKey, { id: s.instead.id, text: quoteOf(s.instead.text) }); setBack(s.text ? "words" : "file"); }
  }, [said_, boxKey, thread]);
  // The app was closed while a line was being saved. It is said again as it was, under the same id, so it is the same line however often it is done, and
  // what it makes is made once. One that got there and has something under it is only let go of here.
  useEffect(() => {
    for (const s of saying(boxKey).filter((x) => x.state === "again")) {
      setSaying(boxKey, s.id, "saving");
      void (async () => {
        const list = await chat.list(), at = list.findIndex((m) => m.id === s.id);
        if (at < 0 || at === list.length - 1) { setSaying(boxKey, s.id, Date.now() - s.at > HELD_FOR_MS ? "failed" : "next"); return; }
        if (s.files.length) owe(boxKey, s.id, s.files);
        savedIt(boxKey, s.id);
        payUp.current();
      })().catch(() => setSaying(boxKey, s.id, "failed"));
    }
  }, [boxKey]);
  // The app was closed on a line before anything had come of it: it goes on from there by itself (turnMark.ts). Looked for once, when the conversation opens.
  const opened = useRef<unknown>(null);
  useEffect(() => {
    if (!msgs.length || opened.current === chat) return;
    opened.current = chat;
    const m = busy ? null : unfinished(boxKey);
    if (!m || saying(boxKey).some((x) => x.id === m.id)) return;
    if (msgs.at(-1)?.id !== m.id || Date.now() - m.at > HELD_FOR_MS) { endTurn(boxKey, m.id); return; }
    if (m.pasted) pastedWords.current = m.text;
    marked.current = m.id;
    void sendRef.current(m.text, undefined, { line: m.id, at: m.at });
  }, [msgs, busy, chat, boxKey]);
  // WHAT IS BEING HELD GOES AGAIN BY ITSELF (later.ts): back online, back in the app, the AI on again, and every so often in between.
  const runHeld = async (l: Later, id: string): Promise<"held" | "went" | "there"> => {
    const words = l.left?.join("\n") ?? l.text;
    // Its day or its hour has gone by since. Nothing is done with it now, and it is put to him.
    if (!looksLikeQuestion(words) && readLater({ ...l, text: words }, todayISO(), hhmm()).stale) {
      const { why: _w, going: _g, next: _n, ...rest } = l;
      await chat.revise(id, LATER_ASIDE, { kind: "records", later: { ...rest, aside: true } });
      return "held";
    }
    return sendRef.current(words, undefined, { ...(l.line ? { line: l.line } : {}), at: Date.parse(l.saidAt), held: { l, id }, ...(l.doc ? { doc: l.doc } : {}) });
  };
  /** One of the three things he can have done with a long document of his. The words are read from the message that holds them. */
  const withDocument = async (p: { what: "note" | "pull" | "sum"; line: string }, m: ChatMessage) => {
    const words = (await chat.list()).find((x) => x.id === p.line)?.data.text;
    if (!words) return;
    if (p.what !== "note") { await sendRef.current(words, undefined, { line: p.line, doc: p.what }); return; }
    const saved = await asks.place(filedAs("note", words), { own: true, seed: `${m.id}:note` });
    if (saved.state === "never") await records(saved.text);
  };
  /** Under a job his agents have: his to keep for himself, to take back, or to say to all of them when the one he named cannot be reached. */
  const handAct = async (m: ChatMessage, how: "task" | "back" | "all"): Promise<void> => {
    const h = m.data.provenance?.hand;
    if (!h || laterDoing.current.has(m.id)) return;
    laterDoing.current.add(m.id);
    try {
      if (how === "all") {
        const next: Hand = { ...h, to: null, state: "waiting", at: Date.now() };
        await chat.revise(m.id, handWords(next), { ...m.data.provenance!, hand: next });
        void team.go();
        return;
      }
      if (how === "task") {
        const p = await asks.place(filedAs("task", h.job), { own: true, seed: `${m.id}:task` });
        if (p.state === "never") { await records(p.text); return; }
        if (p.state === "failed") return;
      }
      // One owner: what he keeps for himself is not left with them as well.
      if (handOpen(h) && !(await team.takeBack(m))) showToast({ error: true, message: "I can’t reach them right now · They still have it" });
    } catch { showToast({ error: true, message: WRITE_FAILED_MESSAGE }); } finally { laterDoing.current.delete(m.id); }
  };
  /** The one line that says what needs him is on the page (HandoverLine.tsx): a suggestion waits until it has gone. */
  const [handing, setHanding] = useState(false);
  // BEFORE HE ASKS (item 11 of his order, 26 December 2026; ideas.ts, useIdeas.ts): one thing worth settling, at a quiet moment, in the main conversation and
  // nowhere else. A follow-up is only spoken of over mail that was just checked, the way Needs You does it (email/followUpRead.ts).
  useIdeas({
    on: !!main && !!owner && msgs.length > 0 && !newHere, idle: !busy && !capturing && !handing && (!openId || askOf(msgs.find((m) => m.id === openId))?.kind === "suggestion") && !picked && !next && !pending && !attaching && !answering && !textTo && !record && !panel, msgs, list: () => chat.list(), asks,
    desk: () => deskAt(new Date()), stopped: () => readMemory(owner ?? "local").stopped, flagged,
    watch: async (list) => {
      const db = supabase as unknown as RpcClient | null, people = await peopleSvc.list().catch(() => []), today = todayISO();
      const deps = { ...(db ? { token: () => tokenOf(db) } : {}), addressesOf: (id: string) => emailsOf(people.find((p) => p.id === id)?.data ?? {}).map((m) => m.value) };
      await recheckStale(db, list, today, deps);
      return watchWaiting(db, list, today, deps);
    },
  });
  useEffect(() => { if (main) void pullMemory(owner ?? "local", settings).catch(() => {}); }, [main, owner, settings]);

  const { goNow } = useHeld({ msgs, chat, ready: msgs.length > 0 && !busy && !capturing && !openId && !picked && !next, ai: aiOn(), run: runHeld });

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
      // A job waiting for its files can go as soon as they are saved.
      if (any) { void team.go(); return reload(); }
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

  /** `into`: the note he named for it, or the one the first of several files went to. `made`: that one was made for these. */
  const fileToNote = async (file: File, why: string, into?: { id?: string; title: string; made?: boolean }): Promise<Undo | null> => {
    if (!fileStore) { await say("jarvis", "Files need a signed-in account", { kind: "records" }); return null; }
    // Born unfiled, same rule every other note creation follows.
    const title = into?.title || fileStem(file.name), noteId = into?.id ?? await notes.createNote(title, ""), own = !into?.id;
    if (!noteId) throw new Error("Couldn't make a note for that file.");
    let blockId: string | null = null, path = "";
    try {
      const stored = await fileStore.upload(noteId, ...storable(file));
      path = stored.path;
      blockId = await notes.addBlock(noteId, {
        type: stored.mime.startsWith("image/") ? "photo" : "file",
        name: stored.name, size: sizeLabel(stored.bytes), path: stored.path, mime: stored.mime,
      });
      if (!blockId) throw new Error("That note is gone · Nothing was attached");
    } catch (e) {
      if (own) await notes.deleteNote(noteId).catch(() => undefined);
      else if (path) void fileStore.remove([path]);
      throw e;
    }
    if (into && own) { into.id = noteId; into.made = true; }
    await say("jarvis", own ? `Attached to a new note · ${why}` : `Attached to your note · ${why}`, {
      kind: "action",
      refs: [{ kind: "note", id: noteId, label: title }],
    });
    // 2026-10-04: same as the receipt above: "Note removed" and the attached
    // files going are earned by the note being gone, not by the tap.
    const takeBack = async (): Promise<boolean> => {
      // A note of his that was there before keeps everything else in it.
      const gone = await attemptWrite(() => (own ? notes.deleteNote(noteId) : notes.deleteBlock(noteId, blockId!)));
      if (gone) void (own ? fileStore.removeAll(noteId) : fileStore.remove([path]));
      return gone;
    };
    const remove: Undo = async () => { await takeBack(); };
    showToast({
      message: "Saved to Notes",
      actionLabel: "Undo",
      onAction: async () => {
        if (await takeBack()) showToast({ message: own ? "Note removed" : "Taken out of the note" });
      },
    });
    return remove;
  };

  const deliver = async (file: File, to: FileDestination, why: string, into?: { id?: string; title: string }): Promise<Undo | null> => {
    setLastTo(to);
    if (to === "schedule" || to === "gym") {
      setPending({ to, file });
      await say("jarvis", `Reading it as a ${to === "schedule" ? "schedule" : "workout"} · ${why}`, { kind: "records" });
      return null;
    }
    if (to === "money") return fileToMoney(file, why);
    return fileToNote(file, why, into);
  };

  // WHAT HE SENT WITH HIS WORDS. It was filed the moment it was picked, and the words stayed behind in the box (23 December 2026); then a question about it was
  // answered by something that knew nothing of the conversation and could change nothing. His words and what he sent are one line now, read together
  // (pictures.ts), so what he asks about it is answered from it and what he wants done with it is done (26 December 2026: "pictures and files included in what
  // it reads before answering"). What he says to keep is kept where he said (files/route.ts, saidWhere), and a file with no words is looked at once to see where
  // it belongs. Null: nothing of it is on this phone any more, and his words go on by themselves.
  const withFiles = async (s: Saying, line: Omit<Line, "text" | "asked" | "desk" | "off" | "c">): Promise<"held" | "went" | null> => {
    asking.current = true;
    const got = await Promise.all(s.files.map(async (f) => ({ f, file: await fileOf(f) }))), files = got.flatMap((x) => (x.file ? [{ f: x.f, file: x.file }] : []));
    if (files.length < got.length) await say("jarvis", "One of those files isn’t on this phone any more · Attach it again", { kind: "error" });
    if (!files.length) return s.text ? null : "went";
    const sent = got.map(({ f, file }): SentFile => ({ name: f.name, mime: f.mime, held: f.id, ...(file ? { file } : {}) })), on = aiOn(), asksIt = looksLikeQuestion(s.text) && !asksForChange(s.text);
    /** From here his line is being answered, so this phone remembers it. What is owed to it goes up beside that, so his other screens have it and so has whoever is
     *  handed the job. */
    const begin = async (words: string, filed?: true): Promise<Line> => {
      releaseOwed(s.id);
      payUp.current();
      beginTurn(boxKey, { id: s.id, text: s.text, at: Date.now(), ...(line.pasted ? { pasted: true as const } : {}) });
      marked.current = s.id;
      return readied(words, { ...line, files: sent, ...(filed ? { filed } : {}) });
    };
    /** The line, read with what he sent. */
    const read = async (filed?: true): Promise<"held" | "went"> => { const words = s.text || LOOK_AT_THIS; return theRest(await begin(words, filed), [{ text: words, read: { kind: "unsure" } }], []); };
    /** A whole schedule or a whole workout has a page that reads it and shows it to him first. It takes the AI, and a file that can be handed to it whole. */
    const onItsPage = (to: FileDestination, f: SentFile) => (to !== "schedule" && to !== "gym") || (on && canShow(f) && !goesByLink(f));
    const where = s.text && !asksIt ? saidWhere(s.text) : null;
    if (s.text && (where ? sent.some((f) => f.file && !onItsPage(where.to, f)) : on || asksIt)) {
      const ended = await read();
      // Asked about, it is not filed anywhere yet, and it is still in hand.
      if (asksIt && ended === "went") { setLastFile(files[0]!.file); setLastTo(null); setLastUndo(null); }
      return ended;
    }
    if (s.text && !where) {
      // With the AI off, a line that says what it wants by itself is done, and what he sent stays with it.
      if (!routeFile({ name: "", mime: "", text: s.text }) && !/\b(?:this|these|that|it|them)\b/i.test(s.text)) {
        const l = await readied(s.text, { ...line, files: sent }), parts = await wholeLine(l.text, l.desk, l.c, l.asked);
        if (parts.length && parts.every((p) => p.read.kind === "do")) { await carry(l, parts); return "went"; }
      }
      // One that wants something of what he sent takes eyes: his team has it with the picture, or it waits for the AI. Filed away, what he asked was never done.
      if (wantsAnswer(s.text)) return read();
    }
    // The note he named: one of his when exactly one fits, else a new one under that name.
    let into: { id?: string; title: string; made?: boolean } | undefined;
    if (where?.to === "note") {
      const name = (n: { data: unknown }) => String((n.data as { title?: string }).title ?? ""), fits = where.note ? whichNamed(where.note, await notes.listNotes().catch(() => []), name) : [];
      into = fits.length === 1 ? { id: fits[0]!.row.id, title: name(fits[0]!.row) } : { title: where.note ? titleCase(where.note) : "" };
    }
    const notFiled: BoxFile[] = [];
    let receipts = !!where && where.to === "money", unread = false;
    // Move to is offered once the file is where it was going: tapped before that, there was nothing yet to take back, and it was filed in both places.
    setAttaching(true);
    for (const { f, file } of files) {
      setLastFile(file);
      try {
        const decided = where ?? routeFile({ name: file.name, mime: file.type, text: s.text }), to = decided?.to ?? await askWhere(file, s.text), can = onItsPage(to, { name: f.name, mime: f.mime, file });
        // Too big for that page: it is read here, as it would be if he had asked. With no AI to read it, it is kept in a note, and it can be moved from there.
        if (!can && on && canShow(f)) { unread = true; continue; }
        if (to === "money") receipts = true;
        const undo = await deliver(file, can ? to : "note", decided?.why ?? "Read from the file itself", into);
        // Held in an object with its file: setState calls a bare function.
        setLastUndo(undo ? { file, undo } : null);
      } catch (e) {
        notFiled.push(f);
        await say("jarvis", e instanceof Error && e.message ? e.message : "Couldn't save that file", { kind: "error" });
      }
    }
    setAttaching(false);
    // What was filed stays with its line too (owed.ts), so every screen of his shows it and it can be opened when he asks about it. What was not is his again,
    // with the words it came with: it was dropped from the phone, and he had to find it again.
    for (const f of s.files) if (notFiled.includes(f) || !fileStore) settleOwed(boxKey, s.id, f.id);
    if (!fileStore) s.files.forEach((f) => { if (!notFiled.includes(f)) dropFile(f.id); });
    if (notFiled.length) { cameBack(boxKey, { text: s.text, files: notFiled }); return "went"; }
    // A receipt is kept, and what it says he spent goes up as a card.
    if (on && (receipts || unread)) return read(receipts ? true : undefined);
    if (!where?.more) return "went";
    // What else he asked for, once it is where he said: read like any line of his.
    const l = await begin(where.more, true), parts = await wholeLine(where.more, l.desk, l.c, l.asked), left = await carry(l, parts);
    return left.length ? theRest(l, left, ["What they sent is in the note they named", ...parts.filter((p) => !left.includes(p) && p.read.kind !== "talk").map((p) => p.text)]) : "went";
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
  const newestWords = [...shownOf(msgs, main)].reverse().find((m) => m.data.role === "jarvis" && m.data.text.trim());
  // A list is read out with what is in it: on the page its things are lines of their own, under the count.
  const lastAnswer = newestWords && (LISTED.test(newestWords.data.text) ? [newestWords.data.text, ...(newestWords.data.provenance?.refs ?? []).slice(0, 12).map((r) => r.label)].join(", ") : newestWords.data.text);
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

  // The main conversation reads forward from today: what was said before folds into one line. The day turns at five, as it does for the days he names (when.ts,
  // sameNight): he is up past midnight, and what he said at 11:58 folded away in front of him two minutes later.
  const dayStart = new Date(Date.now() - 5 * 3_600_000); dayStart.setHours(0, 0, 0, 0);
  const morning = dayStart.getTime();
  const isEarlier = useCallback((m: ChatMessage) => main && Date.parse(m.data.ts) < morning && !going(msgs, m), [main, morning, msgs]);
  const openPast = useCallback(() => setPast(true), []);
  const earlier = msgs.filter(isEarlier);
  const shown = (main ? msgs.filter((m) => !isEarlier(m)) : msgs).filter((m) => !gone.has(m.id));
  // The newest answer wears its actions. Try Again is there only for the AI's own words: a receipt or an answer read from his records
  // would come out the same, and asking twice for a change could make it twice.
  const newestAnswer = shown.at(-1)?.data.role === "jarvis" ? shown.at(-1) : undefined;
  const askedBefore = newestAnswer?.data.provenance?.kind === "ai" ? [...shown].reverse().find((m) => m.data.role === "user") ?? null : null;
  // A KEY REDRAWS THE BOX, NEVER THE THREAD: the lines are kept as drawn until the conversation itself changes. What a line can do is read from
  // `now`, so a kept line never acts on an old page.
  const now = useRef({ again, openMessageFiling, checkHold, onOpen, changeLine, tap, fileByHand, goNow, handAct });
  now.current = { again, openMessageFiling, checkHold, onOpen, changeLine, tap, fileByHand, goNow, handAct };
  const onSend = useCallback((m: Sent) => now.current.tap(m), []);
  const onStop = useCallback(() => thinking?.abort(), [thinking]);
  const lookAgain = useCallback((m: ChatMessage) => now.current.checkHold(m), []);
  const row = (m: ChatMessage, acts?: readonly LineAct[]) => (
    <ChatMessageRow
      key={m.id}
      m={m}
      {...(acts?.length ? { acts } : {})}
      prov={provLine(m)}
      refs={refsOf(m)}
      {...(onOpen ? { onOpen: (k: string, id: string) => now.current.onOpen?.(k, id) } : {})}
      {...(brainMemory ? { onFile: (x: ChatMessage) => now.current.openMessageFiling(x) } : {})}
      {...(m.data.role === "user" ? { onEdit: (x: ChatMessage) => now.current.changeLine(x) } : {})}
      {...(m.id === newestAnswer?.id && !busy ? { onAgain: askedBefore ? () => void now.current.again(askedBefore) : null } : {})}
      holdCheck={lookAgain}
    />
  );
  const today = dayStart.getTime();
  const byId = new Map(msgs.map((m) => [m.id, m])), above = new Map(msgs.map((m, i) => [m.id, msgs[i - 1]]));
  /** Being held, or kept for when the AI is back, and still his to file by hand: the ways on stand on its own line. */
  const later = new Map(laterOpen(msgs).map((l) => [l.id, l.later] as const));
  const byHand = (m: ChatMessage): LineAct[] => keepAs("").map((o) => ({ label: o.label, onTap: () => void now.current.fileByHand(m, o.key as "task" | "note") }));
  /** What is under a line that says something is waiting: a held line goes now if he says so, and a job is his to take back or keep for himself. */
  // A receipt an older build wrote keeps its Undo on its line for its seven days, like every other.
  const olderUndo = useMemo(() => (msgs.some((m) => m.data.provenance?.inverse) ? new Set(recordRows(msgs).filter((r) => r.undo && !askOf(r.m)).map((r) => r.m.id)) : null), [msgs]);
  const waysOn = (m: ChatMessage): LineAct[] | undefined => {
    const l = later.get(m.id), h = m.data.provenance?.hand;
    if (olderUndo?.has(m.id)) return [{ label: "Undo", onTap: () => void reverseReceipt(m) }];
    // A question is nothing to file.
    if (l) return [...(l.why && !l.going ? [{ label: "Try Now", onTap: () => now.current.goNow(m.id) }] : []), ...(looksLikeQuestion(l.text) || looksLikeQuestion(bareWords(l.text, todayISO())) || l.doc ? [] : byHand(m))];
    // Turned down by a setting of his own: the line that says so carries the way to it.
    if (saysNever(m.data.text)) return [{ label: "Open AI Permissions", onTap: () => setPanel("tools") }];
    if (!h || h.state === "done" || h.state === "answered" || h.state === "back") return undefined;
    const act = (how: "task" | "back" | "all") => () => void now.current.handAct(m, how);
    // What he said to one of them himself is no task of his.
    return [...(h.why === "asked" ? (h.to ? [{ label: "Send to the Whole Team", onTap: act("all") }] : []) : [{ label: "Add to My Tasks", onTap: act("task") }]), ...(handOpen(h) ? [{ label: "Take It Back", onTap: act("back") }] : [])];
  };
  // ONE LINE OF THE CONVERSATION, WHATEVER IT IS: words, a card in any of its states, or a plan with its jobs in it (AskLine.tsx).
  const lineOf = (m: ChatMessage): ReactNode => {
    if (held.has(m.id)) return null;
    const a = askOf(m), plan = m.data.provenance?.plan;
    if (plan) return <PlanLine key={m.id} m={m} plan={plan} said={above.get(m.id)?.data.role === "user" && outcomeOf(above.get(m.id)!.data.text) === plan.title} jobs={jobsOf(msgs, m.id).filter((j) => !held.has(j.id))} openId={openId} now={at} on={on} line={row} find={(id) => byId.get(id)} />;
    if (a?.plan && byId.has(a.plan.id)) return null;
    if (a) return <AskLine key={m.id} m={m} a={a} open={openId === m.id} now={at} on={on} line={row} />;
    return row(m, waysOn(m));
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
          // A tap goes to the line itself, where what it did, and its Undo, stand.
          ...doneGroups(msgs).filter((g) => g.rows[0]!.m.data.role === "jarvis").slice(0, 25).map((g) => ({ key: g.id, icon: "check" as const, label: g.title, value: shortDate(todayISO(new Date(g.at))), onClick: () => { setPanel(null); jumpToMessage(g.id); } })),
          ...(msgs.some((m) => didThings(m)) ? [] : [{ key: "none", icon: "info" as const, label: "Nothing Changed in This Chat Yet" }]),
          ...msgs.filter(m => m.data.reads?.length).slice(-5).reverse().map(m => ({ key: m.id, icon: "read" as const, label: "Read · " + m.data.reads!.join(", ").replaceAll("_", " "), value: shortDate(todayISO(new Date(m.data.ts))) })),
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
      {/* Search inside it, a day, what is starred, and the one line he pinned (ConversationTools.tsx). Outside the thread: what stands in the thread was said. */}
      <ConversationTools msgs={msgs} thread={thread} isEarlier={isEarlier} openEarlier={openPast} left={leftFoot} {...(goTo ? { onRoom: () => goTo("room", "") } : {})} />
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
        {/* The answer as it is written, where the saved one will stand and in its own look, so the swap moves nothing (LiveAnswer.tsx). */}
        <LiveAnswer text={arriving.text} foot={atFoot} />
        {/* THE HANDOVER (Alfred's order of 26 December 2026; HandoverLine.tsx): one line, when something needs him, as the newest thing he sees on an open. */}
        {main && goTo && <HandoverLine hold={capturing || busy || !!openId || !!pending || attaching || !!answering || !!picked} said={lastSaid(msgs)} open={() => goTo("needs", "")} onUp={setHanding} />}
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
          const waiting = !busy && !openId && !capturing ? laterOpen(msgs).filter((l) => isAsked(l.later, Date.now())) : [], w = ai.available ? waiting[0] : waiting.find((l) => l.later.aside);
          if (!w) return null;
          const r = readLater(w.later, todayISO(), hhmm());
          return <AskCard name="Saved for Later" lines={laterLines(w.later, r)} yes={r.stale ? "Say It Again" : "Do It Now"} no="Drop It"
            onYes={() => void answerLater(w.id, w.later.text, r.run, r.stale ? "box" : "do", !!w.later.aside)} onNo={() => void answerLater(w.id, w.later.text, null, "drop")} />;
        })()}
        {/* While the model looks things up, one honest line of what is being looked at. Not stored: it is gone when the answer lands, or has begun to. */}
        {!arriving.text && !landed && (tools.working || thinking || (slow && !openId)) && (
          <div className="chat-bubble chat-jarvis chat-thinking" role="status" aria-live="polite"><div className="chat-text"><span className="chat-live" aria-hidden="true"><i /><i /><i /></span>{tools.working ?? (thinking ? "Thinking" : "Looking")}…</div></div>
        )}
        {/* 2026-10-24: Try Again only after a failure that asking again can fix: a button that cannot work would be the old "Try again"
            lying in a new place. 26 December 2026 ("Just don't give me problems without solutions all day"): a failure only the team can
            mend (the account out of credit, a refused key) carries Hand It to the Team instead of nothing. His own limit and his own
            switch carry neither: their words say where they are moved. */}
        {(retryText || (handText && canHandOff())) && !busy && (
          <div className="chip-row chat-refs">
            {retryText && <button type="button" className="chip chip-act" onClick={() => { const l = [...shown].reverse().find((m) => m.data.role === "user" && m.data.text === retryText); void (l ? again(l) : send(retryText)); }}>Try Again</button>}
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
      {/* The message his next line answers, by its own words: a tap goes to it, and the X takes it off. */}
      {replying && <div className="chat-about" data-replying>
        <button type="button" className="chat-about-name" onClick={() => jumpToMessage(replying.id)}><CornerUpLeft className="ic" /><span className="chat-about-words">Replying to {replying.role === "user" ? "You" : "HAiGEN"}: {replying.text}</span></button>
        <button type="button" className="shell-btn" aria-label="Stop Replying" onClick={() => clearReply(thread)}><XClose className="ic" /></button>
      </div>}
      {/* The line his next one is sent in place of. The X keeps both. */}
      {changing && <div className="chat-about" data-changing>
        <button type="button" className="chat-about-name" onClick={() => jumpToMessage(changing.id)}><Type className="ic" /><span className="chat-about-words">In Place of: {changing.text}</span></button>
        <button type="button" className="shell-btn" aria-label="Keep Both" onClick={() => setInstead(boxKey, null)}><XClose className="ic" /></button>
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
