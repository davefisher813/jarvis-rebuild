import { KindGlyph, kindOf } from "../shared/anatomy";
import { PageHero } from "../core/CorePage";
import { useCallback, useEffect, useRef, useState, Suspense, useMemo } from "react";
import { lazyWithRecovery } from "../shell/chunkRecovery";
import PageHeader from "../shared/PageHeader";
import { HeadAdd } from "../shared/LifeHeader";
import { Mail, Archive, Trash2, Brain, CornerUpLeft, Forward, Send, Tag, Clock, MessageSquare, Volume2, Hourglass, ListChecks, CalendarClock, FolderKanban } from "../shared/icons";
import { leadFor, faceSlot } from "./rowAnatomy";
import { Facts, ruleStateFact, dayTone, type FactTone } from "./factsLine";
import { useEmailFiling } from "./useEmailFiling";
import { useEmailSections } from "./useEmailSections";
import { filterBySection } from "./emailSections";
import SectionFilterBar, { SectionNoMatch } from "./SectionFilterBar";
import { emailFilingPreview } from "./emailFilingText";
import { loadOverrides, saveOverride, clearOverride, applyOverrides, type ThreadOverrides } from "./threadOverride";
import type { TaskItem } from "../tasks/TasksService";
import { attemptWrite } from "../shared/guard";
import RowActionSheet from "../shared/RowActionSheet";
import RowCtxAction from "../shared/RowCtxAction";
import WhoIsThisSheet from "../ai/WhoIsThisSheet";
import { UNDO_MS, VOICE_SAMPLE_CAP, filedContactToastText, type BrainMemoryRow } from "../ai/brainMemory";
import SkeletonRows from "../shared/SkeletonRows";
import NoticeCard from "../today/NoticeCard";
import "../styles/mail-rows.css";
import EntityStar from "../shared/EntityStar";
import type { AIService } from "../ai/AIService";
import { useGoogle } from "../connections/google/GoogleSession";

import { googleConfigured } from "../connections/google/config";
import {
  mapThread, mapThreadFull, mapGmailFull, buildReply, buildReplyAll, encodeEmail,
  type ThreadRow, type ThreadFull, type MailFull, type EmailAttachment,
} from "../connections/google/map";
import { selfBlankGuard,
  loadTriageView, saveTriageView, dropLegacyTriage, triageDelta, isAnalysed,
  splitByBucket, noiseLine, sortByDeadline, byRank, applyKnownPeople, knownSenderEmails,
  type TriageMap, type Bucket,
} from "./triage";
import { loadRules, saveRule, clearRule, applyRules, setRuleEnabled, setRuleAccount, type SenderRules } from "./rules";
import { ruleApplies } from "./ruleScope";
import DeckFlow from "./DeckFlow";
import MailSwipe from "./MailSwipe";
import LetGoSwipe from "./LetGoSwipe";
import { loadMuted, mute, unmute, dropMuted } from "./mute";
import { parseUnsub, unsubLabel, unsubLine, type Unsub } from "./unsubscribe";
import { requestUnsubscribe } from "./unsubscribeAction";
import { openExternal } from "./openExternal";
import { briefFor, isCurrentBrief, loadBriefs, type Brief } from "./brief";
import { ensureThreadBrief } from "./threadBrief";
import { revisionOf } from "./briefSource";
import MeetingFinishCard, { type MeetingNotice } from "./MeetingFinishCard";
import ReplyCoverage from "./coverage/ReplyCoverage";
import { useReplyRequirements, replySourceOf } from "./useReplyRequirements";
import { addEmailMeetingOnce, icsToCandidate } from "./emailSchedule";
import { proposedFromBrief } from "./meetingOffers";
import type { CoverageOverride } from "./replyCoverage";
import { loadRows, loadAccount, mirrorRows, isFresh, markRead, invalidate as invalidateReads, dropLegacyMailCache, FRESH_MS, type ReadKind } from "./mailCache";
import { refreshInboxAccounts, loadMoreInbox, ensureThreadAnalysis, loadFullInboxIndex, markGone, unmarkGone, MAIL_PAGE } from "./inboxRefresh";
import { useUserId } from "../data/NotesProvider";
import { emit } from "../events";
import { usePushDepth } from "../shared/pushNav";
import { Burst } from "../shared/Burst";
import { useOptionalSession } from "../auth/AuthProvider";
import { shortDate, shortDateFromMs } from "../shared/dateFormat";
import { findWaiting, nudgePrompt, type WaitingRow } from "./waiting";
import { loadTracks, trackForThread, newTrackId, checkOpens } from "./tracking";
import { loadNetted, saveNetted, netCandidates, guardLine, seedFirstRun } from "./safetyNet";
import { madeBy } from "../shared/provenance";
import { effectiveLevel } from "../ai/aiGate";
import { getAIControl } from "../ai/levelStore";
import { cleanBody, isLong, leadIn, wordCount } from "./bodyText";
import MailHtmlView from "./MailHtmlView";
import { recordToss, markAsked, tossOffer, tossName, loadTossed } from "./selfClean";
import { loadUnsubs, recordUnsub, askedSenders, stillSending, unsubReceipt, canBlock, BLOCK_AFTER, type UnsubRecord } from "./unsubRecords";
import { sweepCandidates, sweepTitle, sweepSub, sweepReceipt, type SweepCandidate } from "./unsubSweep";
import { PRESETS, loadMinutes, saveMinutes, clampMinutes } from "./drain";
import { handoffTargets, defaultNote, handoffPrompt, forwardSubject, forwardDraft, type HandoffTarget } from "./handoff";
import { alreadyPromised, loadPromised } from "./commitments";
import { saveMailSnapshot, mailNotices, loadMailSnapshot, byLabel, type MailMeeting } from "./home";
import { buildNotificationSnapshot, classificationFrom, redactCodes } from "./notificationActions";
import { notificationLookup, scanNotifications } from "./notificationScan";
import EvidenceChip from "./EvidenceChip";
import ThreadStateCard from "./ThreadStateCard";
import DecisionCaptureSheet from "../decisions/DecisionCaptureSheet";
import { anchorNeedsYou, needsAnchor, ANCHOR_CAP } from "./evidencePass";
import { makePersonIdFor, noPersonId, type PersonIdFor } from "./personFor";
import { labelFor, autoArchivable } from "./confidence";
import { expandQuery, groupByPerson, loadRecents, rememberSearch, MIN_CHARS, DEBOUNCE_MS, type SearchPerson } from "./mailSearch";
import { takeComposeDraft } from "../chat/composeDraft";
import { buildLedger, ledgerFloor, ledgerTone, type Ledger, type LedgerRow } from "./ledger";
import { settleAll, settleLine, type SettleWords } from "./settle";
import { recordSweepDay, loadSweepDays, sweepWeek, receiptLines, sweepEstimate, type SweepReceipts } from "./sweep";
import ListFloor from "../shared/ListFloor";
import { senderPiles, selectedCount, selectedRows, purgeLabel, purgePromise, defaultPicks } from "./purge";
import { buildTrashPlan, trashSelection, undoTrashSelection, confirmCopy, receiptLine, type EnsureApi, type TrashPlan } from "./bulkMail";
import { readIcs } from "./ics";
import { isNoReply, isBulk , isMachineAddress } from "./noReply";
import { humanError } from "../connections/google/humanError";
import { aiFailureLine } from "../ai/failureLine";
import { endOfAct } from "./mailAct";
import { dayPhrase, monthDay } from "../money/bills";
import { fileEmailBill, noteFor, type FiledBill } from "../money/ledger/emailBill";
import { heldBy, heldLine, type HardLine } from "../brain/hardLines";
import Dictate from "../shared/Dictate";
import DocEditor, { type DocEditorHandle, type Doc } from "../shared/DocEditor";
import { textToParagraphs, docToPlainText } from "../notes/markdown";
import { Head, Card, Switch } from "../settings/kit";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";

// EMAIL-F-18 (2026-09-05): one page of the inbox. Load More asks for one
// page more (each account, newest first), which is the shape Gmail's threads
// list gives us without a page token.
// UP-MIND-17 (2026-09-05): how far Clean Out walks. Six pages of thirty is
// most real inboxes and a bounded number of requests; past that the screen
// still says "there may be more", which it already knew how to say.

// The words every mail-archive receipt uses, in one place, because the four
// batch sites used to phrase the same outcome four ways.
const ARCHIVE_WORDS: SettleWords = {
  one: "conversation", many: "conversations",
  did: "archived", doing: "archive", stuck: "still in your inbox",
};

// For an Undo that could not put everything back. An undo that silently fails
// is worse than no undo: the rows return to the list and the mail does not.
const DELETE_WORDS: SettleWords = {
  one: "conversation", many: "conversations",
  did: "in the trash", doing: "delete", stuck: "still in your inbox",
};

// Undo on a delete: the mail comes BACK, so the words are about return.
const UNTRASH_WORDS: SettleWords = {
  one: "conversation", many: "conversations",
  did: "back in your inbox", doing: "put those back", stuck: "still in the trash",
};

const RESTORE_WORDS: SettleWords = {
  one: "conversation", many: "conversations",
  did: "back in your inbox", doing: "put those back", stuck: "still archived in Gmail",
};
import { inboxSentence } from "./inboxBrief";
import { dueChases, loadChases, CHASE_DAYS, CHASE_DEFAULT } from "./followUp";
import { answeredThreadIds } from "./snapshotRefresh";
import { loadVips, toggleVip, isVip, applyVips, vipLine, VIP_MAX } from "./vip";
import { mailSnapshot, hydrateMailFromProfile } from "./mailSync";
import { collapseNoise, collapseLine } from "./collapse";
import { loadNudgeCounts } from "./escalate";
import { decide, type Decision, type MailAction } from "./mailAction";
import MailMoreSheet from "./MailMoreSheet";
import { phoneBook, phoneFor, telLink, smsLink, colleagueBook, altFor, firstName,
  type PhoneBook, type Colleague } from "./reachBy";
import { nameBook, nameFor, prettyHandle, type NameBook, displayName } from "./names";
import { clearedToday, bumpCleared, closeOut } from "./cleared";
import { railClass, markWord, railToneForWaiting, railToneForDeadline, ageBands, showBandHeads } from "./rows";
import { DEFAULT_ANSWERS } from "./quickAnswers";
import { loadLetGo, letGo, undoLetGo } from "./letGo";
import { loadDesk, setAtDesk, clearAtDesk, deskCount, deskLine, dropAtDesk, deskRows, isDeskNow, minsOfDay, DESK_WIDE_MIN_PX, type DeskMap } from "./desk";
import { closeCandidates, closeWho, amnestyDue, amnestyLine, amnestyPromise, markClosed, lastClose,
  saveClosedBatch, loadClosedBatch, clearClosedBatch, closedBatchLive, putBackLine, type ClosedBatch } from "./weeklyClose";
import { speakable, canSpeak, speak, stopSpeaking, pauseSpeaking, resumeSpeaking, nextSentence } from "./readAloud";
import { attachOffer, amountIn } from "./attachmentKind";
import { enqueueOutbox, removeFromOutbox, patchOutbox, holdUntil, sendSlots, holdLine, whenLabel, INTERRUPTED_LINE, type OutboxItem } from "./outbox";
import { useOutbox } from "./useOutbox";
import { subscribeSent } from "./sendPump";
import { loadWindows, saveWindows, isOpenNow, closedLine, peekLine, windowStatusLine, loadWindowsMirror, saveWindowsMirror, loadPeek, savePeek, clearPeek, peekUntil, type WindowSettings } from "./batching";
import WindowsSheet from "./WindowsSheet";
import { loadLinks, linkThread, type LinkMap } from "./threadLink";
import { saidEmpty, askSaid } from "./saidWhat";
import { autoReplyEnabled, setAutoReplyEnabled, AUTO_REPLY_EXPLAINER } from "./autoReply";
import { protectedRangesOn, isFocusRange } from "../routine/types";
import { fmtTime, todayISO, addDays, eventsForDate } from "../schedule/calendar";
import { nextOpening, BOOK_MIN } from "./bookTime";

import { suggestAttachment, suggestLine, noteAsText, attachmentFilename, type AttachSuggestion, type Candidate } from "./attachSuggest";
import { staleDrafts, staleLine, loadOffered } from "./staleDrafts";
import { draftKey, loadLocalDraft, loadLocalDrafts, saveLocalDraft, clearLocalDraft, continuableReply, restoreInto, carriedOverrides, type LocalDrafts } from "./composeDraft";
import { findTaskForThread, taskTitleOf } from "./dupTaskGuard";
import LaterSheet, { TONIGHT_HHMM, type LaterPick } from "./LaterSheet";
import { snoozeNotice } from "./snoozeNotice";
import { mightProposeTimes, meetingPrompt, parseMeetingTimes, optionsAgainst, firstFree, meetingLine, MEETING_SYSTEM } from "./meetingTimes";
import { liveSweep, loadSweep } from "./sentSweep";
import { runSentSweep } from "./sweepRun";
import { pressable } from "../shared/pressable";
import { rowDoor } from "../shared/rowDoor";
import { fullThreadsFor, SENT_BODY_CAP } from "./sentBodies";
import { laterTaskTitle } from "./deck";

// Demo fixtures never reach a real build (see vite.config.ts). The constant
// has to guard the IMPORT, not just the render: a lazy import that is always
// constructed still emits a fetchable chunk, so the fixtures would sit on the
// server for anyone who knew the filename.
const DemoMail = __DEMO_SEED__ ? lazyWithRecovery(() => import("./DemoMail")) : null;
import { noDashes } from "../ai/suggestions";
import { useOptionalAIContext } from "../ai/useAIContext";
import { voiceToText } from "../ai/context";
import { useOptionalLedger, useOptionalTasks, useOptionalSchedule, useOptionalPeople, useOptionalProfile, useOptionalNotes, useOptionalProjects, useOptionalRoutine, useOptionalBrainDocs, useOptionalDecisions, useOptionalBrainMemory } from "../data/NotesProvider";
import { b64urlDecodeBytes } from "../connections/google/map";
import { lineCase } from "../shared/casing";
import { clockLabel, minutesLabel, secondsLabel, spanLabel } from "../shared/duration";
import { clock12 } from "../shared/clock";
import BackPill from "../shared/BackPill";

// sourceRevision and overrides are REPLY COVERAGE'S: the conversation revision a
// reply was started against (with threadId and account, the source it answers),
// and the marks made by hand on its checklist. A new compose and a forward
// carry neither; they are not replies.
type Draft = { to: string; cc?: string; subject: string; body: string; html?: string; inReplyTo?: string; threadId?: string; fromDeck?: boolean; account?: string; handoffTo?: string; attachment?: EmailAttachment; modelBody?: string; sourceRevision?: string; overrides?: Record<string, CoverageOverride> };
// EMAIL-F-13 (2026-09-05): a draft belongs to the account that listed it.
// Without the tag, opening a second-account draft went through the first
// account's api and 404'd, and a legacy draft sent from the wrong address.
type DraftRow = { id: string; to: string; subject: string; snippet: string; dateMs?: number; threadId?: string; account?: string };
type View = "list" | "detail" | "compose" | "deck" | "dead" | "rules" | "purge" | "ledger";
type Filter = "triage" | "all" | "drafts";
type Outcome = "needs" | "waiting" | "owed";
let lastOutcome: Outcome = "needs";
const OUTCOME_LABEL: Record<Outcome, string> = { needs: "Needs You", waiting: "Waiting On", owed: "Nothing Owed" };
// The selection, or the first outcome that has anything when the selected
// one is empty. The same rule the switch draws by, so the two agree.
function outcomeShown<W>(sel: Outcome, needsYou: unknown[], waiting: W[], decide: (w: W) => { ask: string }): Outcome | null {
  const owed = waiting.filter((w) => decide(w).ask !== "nothing").length;
  const unowed = waiting.length - owed;
  const counts: Record<Outcome, number> = { needs: needsYou.length, waiting: owed, owed: unowed };
  if (counts[sel] > 0) return sel;
  return (["needs", "waiting", "owed"] as Outcome[]).find((o) => counts[o] > 0) ?? null;
}
type TriageState = "idle" | "pending" | "ready" | "failed";

// One recipient's name, or "3 people" when a draft has several. The raw To
// header is a transport artefact and never belongs in a name slot.
function draftTo(raw: string): string {
  const t = (raw || "").trim();
  if (!t) return "(no recipient)";
  const parts = t.split(",").map((x) => x.trim()).filter(Boolean);
  if (parts.length > 1) return parts.length + " people";
  const one = parts[0]!;
  const m = one.match(/^(.*?)\s*<.*>$/);
  return displayName(m?.[1] ?? one) || one;
}

// 8A's faceSlot lives in rowAnatomy.ts now (EM3, 2026-09-12), beside the
// rest of the leading-column decision; re-exported so nothing that imported
// it from here has to move.
export { faceSlot };

const AUTONOISE_KEY = "jarvis.mail.autonoise.v1";
// Small enough that one request is fast and well under the proxy's input cap.
const TRIAGE_BATCH = 12;
const TRIAGE_TIMEOUT_MS = 20000;

// A promise that cannot hang forever. Without this the calm pending screen has
// no exit, which is the exact failure it was built to prevent.
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("Sorting took too long.")), ms)),
  ]);
}
// Transport quotes around display names ("Marcus Delaney") are wire
// format, not UI. Strip them everywhere a sender renders (V4 email pass).


const BUCKET_LABEL: Record<Bucket, string> = { needs_you: "Needs You", worth_knowing: "Worth Knowing", noise: "Noise" };

// How long the deck took, in the rule's own shapes (casing sweep 3,
// 2026-09-27): a count of seconds under a minute ("45 Sec"), and from a
// minute up the same m:ss clock he just watched count down ("2:30").
function fmtDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? secondsLabel(s) : clockLabel(s);
}

// "northlake.org" for work-style domains, "gmail" for the big ones: the shortest
// string that still tells the accounts apart.
function acctLabel(email: string): string {
  const domain = email.split("@")[1] || email;
  return /gmail|googlemail/.test(domain) ? "gmail" : domain;
}

// E9 (2026-08-24): this was a second copy of quickAnswers' DEFAULT_ANSWERS,
// identical today and free to drift tomorrow. One list now.

function header(msg: { payload?: { headers?: { name: string; value: string }[] } }, name: string): string {
  const h = (msg.payload?.headers || []).find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h?.value || "";
}

// "7:41 AM" today, "Aug 4" otherwise. Cosmetic, so the wall clock is fine.
function fmtWhen(ms: number): string {
  if (!ms) return "";
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return clock12(d);
  }
  return shortDateFromMs(ms);
}

// Email (rebuild, session Email 1): not an inbox, a status report. One AI
// pass buckets every thread (needs you / worth knowing / noise) with a gist,
// so junk is never opened. The headline counts what needs Dave, never unread.
// Threads are the unit throughout; search is server-side over the whole
// mailbox. Without AI the tab is an honest threaded list, no fake triage.
export default function MessagesFlow({ ai, configured = googleConfigured(), token, onOpenConnections , onOpenTask, demoMail = false, openThreadId, threadNonce, onThreadConsumed, openDraftId, draftNonce, onDraftConsumed, composeNonce, onComposeConsumed }: { demoMail?: boolean; ai: AIService; configured?: boolean; token?: string; onOpenConnections?: () => void;
  // E-30: where "Open Task" goes when a thread already has one.
  onOpenTask?: (id: string) => void; openThreadId?: string; openDraftId?: string;
  // EMAIL-F-06 (2026-09-05): the shell's one-shot shape (shell/intents.ts).
  // These two ids were the only intents the tab bar did not clear, and the
  // jump refs below live inside a flow the shell remounts on every tab
  // switch, so after one tap on a Today email card, every later visit to the
  // Email tab dropped straight back into that thread (or, for a draft that
  // had since been sent, into "Could not open draft"). The nonce also makes a
  // second tap on the same card a real navigation.
  threadNonce?: number; onThreadConsumed?: () => void;
  draftNonce?: number; onDraftConsumed?: () => void;
  // UP-MIND-22 (2026-09-05): Chat wrote a message and asked for the
  // composer. The words travel in chat/composeDraft.ts, not in this prop,
  // because a one-shot intent is a pointer and never a payload.
  composeNonce?: number; onComposeConsumed?: () => void }) {
  const g = useGoogle();
  const tasks = useOptionalTasks();
  // Bills live in Money and never become tasks (ledger hard rule 1).
  const moneyLedger = useOptionalLedger();
  const scheduleSvc = useOptionalSchedule();
  const notesSvc = useOptionalNotes();
  const projectsSvc = useOptionalProjects();
  const routineSvc = useOptionalRoutine();
  const people = useOptionalPeople();
  const brain = useOptionalBrainMemory();
  // Brain Manual v1 (2026-09-27): "Save My Voice" confirm + "Who Is This?"
  // triage. voiceConfirm holds the short sample awaiting its "save anyway";
  // triageSender the unknown sender being triaged; triagedEmails keeps the
  // just-triaged addresses reading as known until the contact list reloads.
  const [voiceConfirm, setVoiceConfirm] = useState<string | null>(null);
  const [triageSender, setTriageSender] = useState<{ name: string; email: string } | null>(null);
  const [triagedEmails, setTriagedEmails] = useState<string[]>([]);

  // "Save My Voice" (§4.4): the guardrails answer first -- duplicate skips
  // with a notice, too-short offers "save anyway", ok files. Filing is the
  // user's tap, so it bypasses aiGate at every AI Control level.
  const fileVoiceSample = async (text: string) => {
    if (!brain) return;
    let id: string | null = null;
    let replaced: BrainMemoryRow | null = null;
    let count = 0;
    const ok = await attemptWrite(async () => {
      const r = await brain.saveVoiceSample(text);
      id = r.id; replaced = r.replaced; count = r.count;
    });
    if (!ok || !id) return;
    const filedId: string = id;
    const replacedRow: BrainMemoryRow | null = replaced;
    // Offline or queued, the sample is on this phone only: it says so
    // instead of "Saved" (Dave 2026-09-28).
    say(brain.pending()
      ? `Filed to How You Write · Voice Sample ${count} of ${VOICE_SAMPLE_CAP} · Will Sync`
      : `Saved to How You Write · Voice Sample ${count} of ${VOICE_SAMPLE_CAP} ✓`, {
      label: "Undo",
      // writeGuard: the restore runs before the delete (undoFiling), and a
      // failure says so instead of vanishing.
      run: () => void attemptWrite(() => (replacedRow ? brain.restoreVoiceSample(filedId, replacedRow) : brain.unfile(filedId))),
    }, UNDO_MS);
  };
  const saveVoice = (text: string) => {
    if (!brain) return;
    void (async () => {
      const check = await brain.voiceCheck(text);
      if (check === "duplicate") { say("Already in Your Voice Samples"); return; }
      if (check === "too-short") { setVoiceConfirm(text); return; }
      await fileVoiceSample(text);
    })();
  };

  // "Who Is This?": the unknown sender becomes a contact AND gets triaged
  // in one go. Undo removes the row the tap created.
  const saveSenderTriage = async (s: { name: string; email: string }, roles: string[], note: string) => {
    if (!brain || !people) return;
    let personId: string | null = null;
    const ok = await attemptWrite(async () => {
      personId = await people.create({ name: s.name, group: "contacts", email: s.email });
      if (personId) await brain.triagePerson(personId, roles, note.trim() ? note.trim() : undefined, "email");
    });
    if (!ok || !personId) return;
    const pid: string = personId;
    setTriagedEmails((prev) => (prev.includes(s.email.toLowerCase()) ? prev : [...prev, s.email.toLowerCase()]));
    say(filedContactToastText(brain.pending()), {
      label: "Undo",
      run: () => {
        // writeGuard: an Undo whose delete fails must say so. The remove
        // rides attemptWrite, and the local triage mark only clears once the
        // row is actually gone, so a failed Undo cannot orphan a contact.
        void attemptWrite(async () => {
          await people.remove(pid);
          setTriagedEmails((prev) => prev.filter((e) => e !== s.email.toLowerCase()));
        });
      },
    }, UNDO_MS);
  };
  const brainDocs = useOptionalBrainDocs();
  const decisionsSvc = useOptionalDecisions();
  // UP-MIND-10 (2026-09-05): Contacts by address, rebuilt when Contacts
  // change and read by the snapshot build and every email-born task. Address
  // equality only: a wrong person id on a promise is worse than none.
  const [personIdFor, setPersonIdFor] = useState<PersonIdFor>(() => noPersonId);
  useEffect(() => {
    if (!people) return;
    let live = true;
    void people.list()
      .then((list) => {
        if (!live) return;
        const fn = makePersonIdFor(list.map((p) => ({ id: p.id, ...(p.data.email ? { email: p.data.email } : {}) })));
        setPersonIdFor(() => fn);
      })
      .catch(() => { /* no ids this session; every row reads as it did before */ });
    return () => { live = false; };
  }, [people]);
  const session = useOptionalSession();
  // Phase 3: anything drafted here goes out over the user's name, so it gets
  // their voice and the people guardrail. Optional on purpose, matching the
  // Optional task and people services above: this tab renders without
  // NotesProvider, and a missing context means a plain prompt, never a crash.
  const gatherContext = useOptionalAIContext();
  const voiceText = useCallback(
    // Brain Manual v1: drafts are the one place voice samples may ride
    // along (isDraft), and retrieval keys off the draft's subject so the
    // samples match the topic, not the last thing filed.
    (message = "") =>
      gatherContext(undefined, { message, isDraft: true })
        .then((c) => (c ? voiceToText(c, { channel: "email" }) : ""))
        .catch(() => ""),
    [gatherContext],
  );
  const authToken = token ?? session?.access_token;
  // Open tracking is a setting (2026-08-09), not a constant; EMAIL-F-01
  // moved its read to MailOutboxPump, which is where the pixel is now added.
  const profileSvc = useOptionalProfile();
  const [view, setView] = useState<View>("list");
  // BRAIN "FILE IT" (2026-09-29): all of it lives in useEmailFiling.
  const emailFiling = useEmailFiling(view === "detail");
  // A PUSHED SCREEN STARTS AT THE TOP (2026-08-25, caught by a browser walk
  // of the Clean Out). Nothing in the app resets scroll between views, so
  // opening a screen from a link at the FOOT of a long list lands you
  // already scrolled past its first rows. On the Clean Out that is fatal to
  // the whole design: it sorts biggest-offender-first, and the two senders
  // worth deciding about first were the two hidden under the nav bar.
  //
  // Pushing goes to the top; popping back to the list deliberately does NOT,
  // because returning to where you were is the point of going back. That is
  // the iOS push/pop contract, and it is the reason this is not just a blunt
  // reset on every change.
  //
  // SCOPED TO EMAIL, AND THAT TURNS OUT TO BE THE RIGHT SCOPE.
  //
  // An earlier version of this note claimed the bug was app-wide, reasoning
  // that one shared .app-scroll stays mounted and nothing resets it, so a
  // tab switch must inherit the previous screen's offset. That was read off
  // the code and never measured, and measuring it says otherwise: scroll
  // Schedule to 400 and tap Today, and Today lands at 0 with 1631px of room
  // it could have carried into. Switching tabs swaps the screen INSIDE this
  // container, and the height collapsing through zero during the swap
  // resets the offset for free.
  //
  // The real distinction is mount, not container. A TAB change unmounts the
  // old screen and resets by accident. A VIEW change inside one flow keeps
  // the same component mounted, so the offset survives, which is exactly
  // how the Clean Out arrived scrolled past its top two senders.
  //
  // So this belongs here, in the flow that changes views without
  // unmounting, and there is no app-wide fix owed. Other multi-view flows
  // have the same shape and have not been measured; if one of them is ever
  // reached from a link low on a long list, it will want this same effect.
  useEffect(() => {
    if (view === "list") return;
    const el = document.querySelector(".app-scroll");
    if (el) el.scrollTop = 0; else window.scrollTo(0, 0);
  }, [view]);
  const [rows, setRows] = useState<ThreadRow[]>([]);
  // WHOSE MAIL (2026-09-29). Every cache this screen touches is keyed by the
  // signed-in owner and the Google account, so a second account, or a second
  // sign-in on the same phone, can never read the first one's rows. "local"
  // only in a harness with no provider.
  const userId = useUserId() ?? "local";
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const scopeOf = useCallback((account: string) => ({ userId, account }), [userId]);
  // True for the one render after rows came FROM the server or the cache (as
  // opposed to being edited here by an archive or a trash), and until the
  // first paint or load has happened (so the empty initial state never
  // overwrites a good cache).
  const serverRows = useRef(false);
  const mirrorArmed = useRef(false);
  const satelliteBusy = useRef(new Set<ReadKind>());
  const [triage, setTriage] = useState<TriageMap>({});
  const [triaged, setTriaged] = useState(false);
  // Never show the wall: For You has three honest states besides "ready".
  // The fallback for a failed sort is a calm screen with one way out, never
  // the raw list dumped back in Dave's face.
  const [triageState, setTriageState] = useState<TriageState>("idle");
  // E13 (2026-08-23): how much of the sort is done. Not a guess and not a
  // fake bar: `triageDelta` already says exactly how many threads need
  // sorting, and the loop below already runs them in batches of
  // TRIAGE_BATCH, so both numbers were sitting there unread.
  const [sortProg, setSortProg] = useState<{ done: number; total: number } | null>(null);
  const [triageWhy, setTriageWhy] = useState<string>("");
  // How each message's body is shown: as sent (the mail's own layout, when
  // it has one), the text lead-in, or the whole text. Unset means the
  // default for that message: as sent when it can be, else the lead-in.
  const [bodyMode, setBodyMode] = useState<Record<string, "sent" | "text" | "full">>({});
  const [restOpen, setRestOpen] = useState(false);
  // E10 (2026-08-24): select mode for the fold. Null when off; a set of
  // thread ids when on. Scoped to Worth Knowing and Noise on purpose: bulk
  // matters most where the count is highest and the stakes are lowest, and a
  // multi-select on Needs You would be a tool for ignoring things that need
  // you.
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  // EMAIL SECTIONS (2026-09-29): the person's own saved filters over the
  // loaded mail (messages/emailSections.ts). `sectionId` is which chip is on;
  // null is All. onSectionChange is the ONE place a change of section also
  // resets anything else, so a selection made under one section can never
  // reach across into another: add further selection state to it.
  const emailSections = useEmailSections();
  const [sectionId, setSectionId] = useState<string | null>(null);
  const onSectionChange = (id: string | null) => {
    setSectionId(id);
    setPicked(null);
  };
  // 11A: the Clean Out screen's selection, keyed by SENDER rather than by
  // thread. Nobody wants to make four hundred decisions; everybody can make
  // eight.
  const [purgePicks, setPurgePicks] = useState<ReadonlySet<string> | null>(null);
  const [purging, setPurging] = useState(false);
  const [toss, setToss] = useState<{ sender: string; n: number } | null>(null);
  // The drain. minutes is the user's number, remembered between runs.
  const [minutes, setMinutes] = useState<number>(() => loadMinutes());
  // EMAIL-F-26 (2026-09-05): what is IN the box while he types, which is not
  // always a number (it is "" for the moment between backspace and the first
  // digit). The clamped number above stays the one the drain runs on.
  const [minutesText, setMinutesText] = useState<string>(() => String(loadMinutes()));
  const [drainOpen, setDrainOpen] = useState(false);
  const [drainMs, setDrainMs] = useState<number | undefined>(undefined);
  // Hand off: null = closed, [] = open and loading the people list.
  const [handTargets, setHandTargets] = useState<HandoffTarget[] | null>(null);
  const [handing, setHanding] = useState(false);
  const [muted, setMuted] = useState<string[]>(() => loadMuted());
  // UP-MIND-09: threads set aside for a desk, and whether this open IS one.
  const [desk, setDesk] = useState<DeskMap>(() => loadDesk());
  const [atADesk, setAtADesk] = useState(false);
  // Undo: the last destructive action, and how to put it back. One deep, which
  // is all anyone ever uses, and it expires with the toast.
  const [undo, setUndo] = useState<{ label: string; run: () => void } | null>(null);
  const [netted, setNetted] = useState(0);
  const [rules, setRules] = useState<SenderRules>(() => loadRules());
  const [noiseOpen, setNoiseOpen] = useState(false);
  const [autoNoise, setAutoNoise] = useState<boolean>(() => {
    try { return localStorage.getItem(AUTONOISE_KEY) === "1"; } catch { return false; }
  });
  const [autoOffer, setAutoOffer] = useState(false);
  const [deadStats, setDeadStats] = useState<{ n: number; ms: number; receipts: SweepReceipts } | null>(null);
  // The deck runs on a SNAPSHOT of needs-you taken when it opens. Passing the
  // live-filtered list while the deck advances its own index double-advanced
  // and silently skipped an email (caught by the email 2 walk). A skipped
  // email nobody decided on is this feature's worst failure.
  const [deckRows, setDeckRows] = useState<ThreadRow[] | null>(null);
  const [waiting, setWaiting] = useState<(WaitingRow & { account?: string })[]>([]);
  // Bumps when the promise sweep finishes, so the home snapshot picks it up.
  const [sweepTick, setSweepTick] = useState(0);
  // N1: meetings with at least one open slot, found by one gated AI pass.
  const [meetings, setMeetings] = useState<MailMeeting[]>([]);
  const [vips, setVips] = useState<string[]>(() => loadVips());
  // S2-5 (2026-09-04): "Everything JARVIS learns about your mail is
  // device-only." VIPs, sender rules, mutes, and let-go all live in
  // localStorage alone, so a second phone or a reinstall started from zero.
  // `mailHydrated` gates the mirror-out direction (below) until this device
  // has had its one chance to pull down whatever another device already
  // mirrored -- otherwise a fresh, empty local state could race ahead and
  // write itself over real cross-device data before ever reading it.
  const [mailHydrated, setMailHydrated] = useState(false);
  useEffect(() => {
    let on = true;
    profileSvc?.get().then((p) => {
      if (!on) return;
      const grown = hydrateMailFromProfile(p?.mail);
      if (grown.vips) setVips(grown.vips);
      if (grown.rules) setRules(grown.rules);
      if (grown.muted) setMuted(grown.muted);
      // EMAIL-F-19: project links hydrate like the rest now.
      if (grown.links) setLinks(grown.links);
      if (grown.desk) setDesk(grown.desk);
      // E-14: only lands when this device opted into the windows mirror.
      if (grown.windows) setWindows(grown.windows);
      setMailHydrated(true);
      // EMAIL-F-30 (2026-09-05): mirror the MERGED result straight back, so
      // the next device to hydrate gets both sides rather than whichever one
      // wrote last. Only when the merge actually grew something: an
      // unchanged profile is not worth a write.
      if (Object.keys(grown).length > 0) void profileSvc?.save({ mail: mailSnapshot() }).catch(() => {});
    }).catch(() => { if (on) setMailHydrated(true); });
    return () => { on = false; };
  }, [profileSvc]);
  // The mirror-out direction: local storage stays the one source of truth
  // for reads (instant, works offline); the profile is only ever a bridge
  // for another device to hydrate from. Called after every local write to
  // any of the four stores.
  const mirrorMail = useCallback(() => {
    if (!mailHydrated) return;
    void profileSvc?.save({ mail: mailSnapshot() }).catch(() => {});
  }, [profileSvc, mailHydrated]);

  // UP-MIND-09: is THIS open a desk? Decided once per mount and on a width
  // change, never on a timer: a section that appears under the person's thumb
  // while they are reading is the nagging this feature promised not to do.
  //
  // The hour half uses desk.ts's default end-of-day. Reading the person's own
  // routine work-end is the better answer and the store already takes it as an
  // argument; MessagesFlow has no routine service in scope today, so that is a
  // wire-up waiting for one, not a redesign.
  useEffect(() => {
    // matchMedia is feature-detected, not assumed: it is absent under jsdom
    // and its listener API is the old addListener on Safari before 14. Width
    // is the fallback and answers the same question; losing the live update
    // on a resize costs a section that appears on the next open instead.
    const mq = typeof window.matchMedia === "function"
      ? window.matchMedia(`(min-width: ${DESK_WIDE_MIN_PX}px)`)
      : null;
    const wide = () => (mq ? mq.matches : window.innerWidth >= DESK_WIDE_MIN_PX);
    const read = () => setAtADesk(isDeskNow(wide() ? DESK_WIDE_MIN_PX : 0, minsOfDay(new Date())));
    read();
    if (!mq) return;
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", read);
      return () => mq.removeEventListener("change", read);
    }
    const legacy = mq as MediaQueryList & {
      addListener?: (fn: () => void) => void;
      removeListener?: (fn: () => void) => void;
    };
    legacy.addListener?.(read);
    return () => legacy.removeListener?.(read);
  }, []);
  const [noiseGroups, setNoiseGroups] = useState<Record<string, boolean>>({});
  const [closeDone, setCloseDone] = useState(false);
  // The amnesty row's tap lists the threads it would close, never closes them.
  const [amnestyOpen, setAmnestyOpen] = useState(false);
  // EMAIL-F-08 (2026-09-05): what the last Close It Out archived, for the
  // week the card promises it can be put back in.
  const [closedBatch, setClosedBatch] = useState<ClosedBatch | null>(() => loadClosedBatch());
  const [closeBusy, setCloseBusy] = useState(false);
  // E-22 (Push D): idle, playing, or paused at a sentence. Stop and the
  // natural end both return it to idle; Pause keeps the place.
  const [speaking, setSpeaking] = useState<"idle" | "playing" | "paused">("idle");
  const [attachDone, setAttachDone] = useState(false);
  const [attachBusy, setAttachBusy] = useState(false);
  // S2-8: fetching the note's full content (title + blocks) to render it as
  // a real attachment happens on tap, not while myFiles loads -- 60 titles
  // cost nothing to list, but reading every one of them up front would.
  const [attachingHint, setAttachingHint] = useState(false);
  const [nudgeCounts, setNudgeCounts] = useState<Record<string, number>>(() => loadNudgeCounts());
  const [chaseDays, setChaseDays] = useState<number>(CHASE_DEFAULT);
  // N15: what he actually owns, by name. Loaded once when compose opens, so
  // the suggestion can only ever point at a real file.
  const [myFiles, setMyFiles] = useState<Candidate[]>([]);
  // N9: senders he has repeatedly binned unread, with whether they published
  // a machine-readable way to stop. Computed when the inbox loads.
  const [sweep, setSweep] = useState<SweepCandidate[]>([]);
  const [unsubbable, setUnsubbable] = useState<Record<string, Unsub>>({});
  const [links, setLinks] = useState<LinkMap>(() => loadLinks());
  // E-16 (2026-09-12): this thread's own correction to triage, apart from
  // the sender rules. Same shape, keyed by thread.
  const [overrides, setOverrides] = useState<ThreadOverrides>(() => loadOverrides());
  // E-32: the tasks born from the open thread, read on open for the Linked
  // head. Read-only surfacing of data that already exists.
  const [threadTasks, setThreadTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<{ id: string; title: string; category?: string }[]>([]);
  const [said, setSaid] = useState<{ quote: string; dateISO: string; subject: string; threadId: string }[] | null>(null);
  const [saidBusy, setSaidBusy] = useState(false);
  // N8: the ONLY thing in this app that sends without a tap, so it is opt-in,
  // per-device, and off until he says otherwise.
  const [autoReplyOn, setAutoReplyOn] = useState<boolean>(() => autoReplyEnabled());
  const [opens, setOpens] = useState<Record<string, string>>({}); // threadId -> first-open ISO
  // Phones for the people who owe replies, so the top rung can actually dial
  // instead of promising a call and opening a compose window.
  const [book, setBook] = useState<PhoneBook>({ byEmail: {}, byName: {} });
  // Who ELSE we know at the same organisation. Fifty-three days of silence
  // from one address is not fifty-three days of silence from the company,
  // and routing around a quiet person is the move no other mail app can
  // offer because no other mail app knows your people.
  const [colleagues, setColleagues] = useState<Record<string, Colleague[]>>({});
  // Real names for the addresses on Waiting On rows. Same list, same load,
  // one more book: a row that says "jrubino" is a row you have to decode.
  const [names, setNames] = useState<NameBook>({ byEmail: {} });
  // S2-6: senders with a real relationship on file, same list, same load, one
  // more book -- triage.ts's deterministic rescue out of Noise for someone
  // the model has never met but the user has.
  const [knownSenders, setKnownSenders] = useState<Set<string>>(new Set());
  // E12: what actually got cleared today, counted where the archives happen.
  const clearedKey = todayISO();
  const [cleared, setCleared] = useState<number>(() => clearedToday(clearedKey));
  const countCleared = (n: number) => setCleared(bumpCleared(clearedKey, n));
  // The rest of the moves for one Waiting On row, opened from its swipe.
  const [more, setMore] = useState<{ row: WaitingRow & { account?: string }; d: Decision } | null>(null);
  // UP-MIND-20 (2026-09-05): the user's stated hard lines, read once. Values
  // is never written by the app; this only ever reads it.
  const [hardLines, setHardLines] = useState<HardLine[]>([]);
  // UP-MIND-17 (2026-09-05): who has been asked to stop, when, and how.
  const [unsubs, setUnsubs] = useState<UnsubRecord[]>(() => loadUnsubs());
  useEffect(() => {
    if (!brainDocs) return;
    let live = true;
    void brainDocs.hardLines().then((l) => { if (live) setHardLines(l); }).catch(() => { /* no lines: the paths behave as before */ });
    return () => { live = false; };
  }, [brainDocs]);
  // E6 (2026-08-24): Waiting On, one decision at a time. An index into the
  // owed list, or null for the list view. Not a copy of the rows: Let It Go
  // shrinks the list under the index and the next card simply surfaces.
  const [waitDeck, setWaitDeck] = useState<number | null>(null);
  // UP-MIND-11 (2026-09-05): the ledger is a VIEW. Nothing is stored: it is
  // rebuilt from the task list, Waiting On, the swept promises and the
  // chases every time it opens, so finishing a task anywhere clears it here.
  const [ledger, setLedger] = useState<Ledger | null>(null);
  // The ledger row whose sheet is open (Dave 2026-10-05: tap a row, its sheet holds every action).
  const [ledgerRow, setLedgerRow] = useState<LedgerRow | null>(null);
  // The Standing Rules row whose sheet is open: the sender it governs.
  const [ruleSheet, setRuleSheet] = useState<string | null>(null);
  // The muted thread whose sheet is open.
  const [mutedSheet, setMutedSheet] = useState<string | null>(null);
  // The compose screen's attachment sheet.
  const [attachSheet, setAttachSheet] = useState(false);
  // The thread page's offer row (a bill or an event read off the mail): its sheet.
  const [offerSheet, setOfferSheet] = useState(false);
  // Read It to Me, while the voice is going: its sheet.
  const [readSheet, setReadSheet] = useState(false);
  const [nudging, setNudging] = useState<string | null>(null);
  const [acctFilter, setAcctFilter] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [draftsLoaded, setDraftsLoaded] = useState(false);
  // E-25: true once any account answered with its 25-per-account cap, at
  // which point the real count is unknown and the chip says "25+".
  const [draftsCapped, setDraftsCapped] = useState(false);
  // E-26: the device's own autosaved drafts, re-read whenever the view
  // changes so the "Continue Your Reply" offer is never stale.
  const [localDrafts, setLocalDrafts] = useState<LocalDrafts>(() => loadLocalDrafts());
  // No AI build: there is no For You chip at all, so the tab opens on All.
  const [filter, setFilter] = useState<Filter>(ai.available ? "triage" : "all");
  // THE OUTCOME SWITCH (ruled 2026-09-01: "a segmented switch across the top
  // for the outcome sections"). For You showed Needs You, Waiting On and
  // Nothing Owed stacked down one screen; it shows one at a time now, the
  // switch says which and how many, and The Rest stays the one row under
  // it. Remembered within the session, reset on launch.
  const [outcome, setOutcome] = useState<Outcome>(lastOutcome);
  const pickOutcome = (o: Outcome) => { lastOutcome = o; setOutcome(o); };
  const [search, setSearch] = useState("");
  // UP-MIND-15 (2026-09-05): who the search can be ABOUT. Contacts with an
  // address, plus the senders already loaded, so a name that is not in
  // Contacts still resolves to the person who wrote. Rebuilt when either
  // changes, never on every keystroke.
  const [searchPeople, setSearchPeople] = useState<SearchPerson[]>([]);
  // Which person the current search resolved to, when it resolved to one.
  const [searchWho, setSearchWho] = useState<SearchPerson | null>(null);
  const [recents, setRecents] = useState<string[]>(() => loadRecents());
  const [searchFocus, setSearchFocus] = useState(false);
  const [results, setResults] = useState<ThreadRow[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  // EMAIL-F-28: the drafts fetch is its own errand now (it runs on every
  // visit, not on a tap of the Drafts chip), so it gets its own flag.
  const [draftsBusy, setDraftsBusy] = useState(false);
  // EMAIL-F-18 (2026-09-05): "Only 30 threads per account are ever loaded;
  // empty-state copy speaks for the whole inbox." How many this screen has
  // asked each account for, and whether the last answer came back short (the
  // proof there is nothing more). Until that proof arrives, every empty state
  // here speaks for what is loaded, never for the inbox.
  const pageRef = useRef(MAIL_PAGE);
  // Audit 2026-09-11 item 8 (fixed 2026-09-13): the request that is allowed
  // to set results is the newest one; an older, slower answer is dropped.
  const searchSeq = useRef(0);
  const [atEnd, setAtEnd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // EMAIL (Dave 2026-09-06, from his phone: "Email has an error"). Two
  // accounts connected, one of them answering 403, and the line under the
  // chips read "Google refused that · Reconnect in Settings to update
  // permissions" while naming NEITHER of them. A sentence that sells
  // reconnecting and will not say what to reconnect is not actionable.
  //
  // A load failure belongs to the ACCOUNT it happened to, so the fact is one
  // per account and so is the line. That also settles the shape question: one
  // page-level banner cannot be true when one of two inboxes loaded, and two
  // failures with two different causes cannot be one sentence either.
  //
  // `error` stays the page's own error (search, opening a thread, a compose
  // that would not send). Whether the PAGE is down is `mailDown` below, which
  // is only true when every connected mail account failed.
  const [mailFailures, setMailFailures] = useState<{ email: string; why: string }[]>([]);
  const [mailDown, setMailDown] = useState(false);
  // THE COMPOSE BODY ON THE SHARED EDITOR (the writing system, wave 3c).
  // The draft keeps the words (every reader of draft.body is unchanged) and
  // the HTML beside them for the wire. The editor's document is built from
  // the words once per composeKey, which moves whenever code opens a compose
  // or restores a draft, never while the person types.
  const composeRef = useRef<HTMLElement | null>(null);
  const composeEditor = useRef<DocEditorHandle>(null);
  const [composeKey, setComposeKey] = useState(0);
  // Speak targets the editor surface itself: focus lands where the words go.
  const dictateTarget = useMemo<React.RefObject<HTMLElement | null>>(() => ({ get current() { return composeEditor.current?.getDom() ?? null; } }), []);
  // DICTATION INTO THE COMPOSE BODY (2026-10-17). The phrase being said is one
  // range in the document, replaced as it changes and left where it is when it
  // settles; a range the person has since edited is not touched, and the next
  // phrase goes in at the caret. Nothing here sends: Send is still the tap.
  const spokenRange = useRef<{ from: number; to: number; text: string } | null>(null);
  const speakInto = (words: string, final: boolean) => {
    const h = composeEditor.current;
    const ed = h?.editor;
    if (!h || !ed) return;
    const r = spokenRange.current;
    const atRange = !!r && h.textAt(r.from, r.to) === r.text;
    const from = atRange ? r.from : ed.state.selection.to;
    const before = ed.state.doc.textBetween(Math.max(1, from - 1), from, "\n", " ");
    const text = before && !/\s$/.test(before) ? " " + words : words;
    const content = [{ type: "paragraph", content: [{ type: "text", text }] }];
    if (atRange) h.replaceRange(r.from, r.to, content); else h.insertAtCaret(content);
    spokenRange.current = final ? null : { from, to: from + text.length, text };
  };
  const beginCompose = (d: Draft) => { setDraft(d); setComposeKey((k) => k + 1); };
  const [thread, setThread] = useState<ThreadFull | null>(null);
  // UP-MIND-12: the message an evidence chip sent us to, for one open.
  const [focusMsg, setFocusMsg] = useState<string | null>(null);
  // UP-MIND-19 (2026-09-05): the "Worth remembering?" offer, taken. Nothing
  // is written here: this opens the same capture sheet the Decisions tab
  // uses, prefilled with the thread's own sentence and linked to whoever the
  // thread is with (UP-MIND-10).
  const [keepDecision, setKeepDecision] = useState<{ decision: string; threadId: string } | null>(null);
  // True when the ledger sent us into this thread, which is the one place
  // the state card IS the landing view rather than a fold above the mail.
  const [fromLedger, setFromLedger] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [replies, setReplies] = useState<string[]>(DEFAULT_ANSWERS);
  const [draft, setDraft] = useState<Draft>({ to: "", subject: "", body: "" });
  const composeDoc = useMemo<Doc>(() => ({ type: "doc", content: textToParagraphs(draft.body) }), [composeKey]);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  // EMAIL-F-14: the write Cancel makes on the way out, so the button cannot
  // be tapped twice into two drafts.
  const [savingDraft, setSavingDraft] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const triageBusy = useRef(false);

  // Triage in SMALL BATCHES, each with a hard timeout, rendering as they land.
  //
  // The first version sent every thread in one request with no timeout. With a
  // real inbox that request is huge and slow, and if it never came back the
  // calm "Reading Your Inbox" screen sat there forever, a nicer looking wall
  // is still a wall. Now: 12 threads per request, 20s ceiling each, one silent
  // retry per batch, and the sorted view appears as soon as the FIRST batch
  // lands instead of waiting for the whole inbox.
  const runTriage = useCallback(async (threads: ThreadRow[], force = false) => {
    if (!ai.available || triageBusy.current) return;
    // THE SORT NOW LIVES IN inboxRefresh.ensureThreadAnalysis (2026-09-29), one
    // implementation shared with the home snapshot and the pump, scoped by
    // owner and account, joined when two callers ask at once. This is only
    // the screen's half: progress, and what to show when it fails.
    const accounts = [...new Set(threads.map((t) => t.account).filter((a): a is string => !!a))];
    const cache = loadTriageView(userId, accounts);
    const delta = triageDelta(threads, cache, { retryFallback: force });
    if (delta.length === 0) {
      setTriage(cache);
      setTriaged(true);
      // A sort that failed leaves visible FALLBACK entries behind so nothing is
      // hidden, and the next visit finds nothing left to ask. That must not
      // read as "sorted": when NOTHING was ever actually analysed, the calm
      // failed state (with Try Again) stays.
      const allFallback = threads.length > 0 && threads.every((t) => cache[t.id]?.fallback);
      if (allFallback) {
        setTriageWhy((w) => w || "The sort didn't come back");
        setTriageState((s) => (s === "ready" ? s : "failed"));
      } else {
        setTriageState("ready");
      }
      return;
    }
    triageBusy.current = true;
    setTriageState((s) => (s === "ready" ? s : "pending"));
    setSortProg({ done: 0, total: delta.length });
    let anyOk = false;
    let lastErr = "";
    let base = 0;
    try {
      // One account at a time: each has its own cache and its own cooldown,
      // and a refusal (budget, sign-in) applies to the rest, so it ends the loop.
      for (const account of accounts) {
        const mine = threads.filter((t) => t.account === account);
        const before = base;
        const res = await ensureThreadAnalysis({ userId, account }, mine, {
          ai, force,
          onProgress: (p) => setSortProg({ done: Math.min(before + p.done, delta.length), total: delta.length }),
          onBatch: () => {
            // Render progress immediately: partial sorted beats a spinner.
            setTriage(loadTriageView(userId, accounts));
            setTriaged(true);
            setTriageState("ready");
          },
        });
        base += triageDelta(mine, cache, { retryFallback: force }).length;
        const stillBlank = mine.some((t) => !loadTriageView(userId, [account])[t.id]);
        if (res.status === "ok" || res.status === "partial" || res.status === "idle") anyOk = true;
        else if (res.status === "cooldown" && !stillBlank) anyOk = true;
        else lastErr = res.status === "cooldown" ? "Sorting is paused for a few minutes" : (res.message ?? "The sort didn't come back");
        if (res.status === "budget" || res.status === "auth") break;
      }
      if (!anyOk) {
        setTriageWhy(lastErr);
        setTriageState((s) => (s === "ready" ? s : "failed"));
        return;
      }
      // Anything a failed batch left behind is surfaced (as a visible
      // fallback), never hidden.
      setTriage(loadTriageView(userId, accounts));
      setTriaged(true);
      setTriageState("ready");
    } finally {
      triageBusy.current = false;
      // Cleared on every exit path, including the early return above, so a
      // sort that died never leaves a strip claiming it is still working.
      setSortProg(null);
    }
  }, [ai, userId]);

  const loadThreads = useCallback(async (max?: number, force = false) => {
    const list = g.apis("mail");
    if (list.length === 0) return;
    dropLegacyMailCache();
    dropLegacyTriage();
    const accounts = list.map((a) => a.email);
    // WHAT WAS ALREADY READ PAINTS AT ONCE, from each account's own cache
    // (2026-09-16, and again 2026-09-29). A tab switch remounts this screen;
    // the mount used to re-read the whole mailbox every time. Now: the cached
    // window is on screen immediately, and what happens next is a CHEAP
    // question to Gmail (one list, one history read), not a re-read. Nothing
    // changed means no thread reads, no bodies and no AI, and no "Reading Your
    // Inbox" screen, because the rows are already there.
    const cachedPer = list.map(({ email }) => ({ email, c: loadRows(scopeOf(email)) }));
    const haveAll = cachedPer.every((p) => p.c !== null);
    const paint = () => {
      const cachedRows = cachedPer.flatMap((p) => p.c?.rows ?? []).sort((a, b) => b.dateMs - a.dateMs);
      pageRef.current = Math.max(MAIL_PAGE, ...cachedPer.map((p) => p.c?.page ?? 0));
      serverRows.current = true;
      setRows(cachedRows);
      setTriage(loadTriageView(userId, accounts));
      return cachedRows;
    };
    if (!force && max === undefined && haveAll && list.every(({ email }) => isFresh(scopeOf(email), "threads"))) {
      const cachedRows = paint();
      mirrorArmed.current = true;
      // CACHED IS NOT SORTED. The rows come back without a request; whether
      // they are SORTED is a separate question with its own cache, and only
      // runTriage may answer it.
      void runTriage(cachedRows);
      setLoading(false);
      return;
    }
    // EMAIL-F-18 (2026-09-05): the page size is state, not a literal. A ref
    // rather than a dep so Load More can raise it without rebuilding the
    // callback (and re-running the load effect keyed on it).
    const want = max ?? pageRef.current;
    pageRef.current = want;
    if (haveAll) { paint(); mirrorArmed.current = true; setLoading(false); } else setLoading(true);
    setError(null);
    setMailFailures([]);
    setMailDown(false);
    try {
      // One inbox across every account: each thread remembers which account
      // it lives in, and that account is where its reply will leave from.
      //
      // EMAIL-F-04 (2026-09-05): "An expired token or a dead network reads as
      // Inbox Is Quiet and wipes the Today email band." Fetched zero and
      // fetch failed are different facts. A failed account keeps its last
      // good rows (the refresh returns them, marked stale) and reports why; if
      // every account failed the screen is left exactly as it was.
      const out = await refreshInboxAccounts(userId, list, {
        reason: force ? "manual" : "mount", ...(max !== undefined ? { want: max } : {}),
        isCurrent: () => userIdRef.current === userId,
      });
      const failures = out.filter((o) => !o.result.ok);
      // One line per account that failed, each carrying its own cause: an
      // expired token on one and a refusal on the other are two facts.
      setMailFailures(failures.map((f) => ({ email: f.email, why: humanError(f.result.error, "Could not load mail") })));
      // The page is down only when nothing answered.
      setMailDown(failures.length === list.length);
      if (failures.length === list.length) return;
      const mapped = out.flatMap((o) => o.result.rows).sort((a, b) => b.dateMs - a.dateMs);
      // Everything, only when every account said so and none of them failed.
      setAtEnd(failures.length === 0 && out.every((o) => o.result.complete));
      serverRows.current = true;
      setRows(mapped);
      mirrorArmed.current = true;
      // A pass is FRESH only once it finished: a clock set ahead of the work
      // is how a failed read used to pass for a fresh one.
      for (const o of out) if (o.result.ok) markRead(scopeOf(o.email), "threads");
      setTriage(loadTriageView(userId, accounts));
      void runTriage(mapped);
      // Each satellite costs its own pile of requests and answers a question
      // that moves far more slowly than the inbox does, so each one keeps
      // its own clock, per account, and is marked only when it SUCCEEDED.
      // One pass at a time each: two loads overlapping (mount and the token
      // effect both fire) must not both start the same expensive read just
      // because neither has finished and marked its clock yet.
      const stale = (k: ReadKind) => !satelliteBusy.current.has(k) && (force || list.some(({ email }) => !isFresh(scopeOf(email), k)));
      const runPass = (k: ReadKind, go: () => Promise<boolean>) => {
        satelliteBusy.current.add(k);
        void go()
          .then((ok) => { if (ok) for (const { email } of list) markRead(scopeOf(email), k); })
          .catch(() => { /* a failed pass sets no clock */ })
          .finally(() => { satelliteBusy.current.delete(k); });
      };
      if (stale("waiting")) runPass("waiting", () => loadWaiting());
      if (stale("sweep")) runPass("sweep", () => runSweep());
      if (stale("meetings")) {
        const needs = splitByBucket(mapped, loadTriageView(userId, accounts)).needsYou;
        runPass("meetings", () => findMeetings(needs));
      }
    } catch (e) {
      setError(humanError(e, "Could not load mail"));
    } finally {
      setLoading(false);
    }
    // EMAIL-F-12 (2026-09-05): keyed on the one field this reads (g.apis,
    // which changes only when a token or the account list does), not on the
    // whole session object, so a shell re-render cannot re-run the inbox load.
     
  }, [g.apis, runTriage, userId]);

  // THE CACHE FOLLOWS THE LIST (2026-09-16). Archive, trash and Close It Out
  // all edit `rows` in place, and a cache that missed them would hand back
  // mail he has already dealt with on the next visit. The timestamp is not
  // touched: none of this was a fresh read, so the next expiry is still owed.
  //
  // 2026-09-29: per account, and an emptied list is mirrored too. The old
  // guard (`rows.length > 0`) meant deleting the last thread left it in the
  // cache to come back on the next visit. It is armed only after the first
  // paint or load, so the empty initial state never overwrites a good cache.
  //
  // Everything removed here that the SERVER did not remove is also marked
  // gone, so a read that began before an archive or trash cannot put the
  // thread back; an Undo (rows coming back) lifts the mark.
  const prevRows = useRef<ThreadRow[]>([]);
  useEffect(() => {
    const before = prevRows.current;
    prevRows.current = rows;
    if (!mirrorArmed.current) return;
    const accounts = g.apis("mail").map((a) => a.email);
    for (const email of accounts) mirrorRows(scopeOf(email), rows.filter((r) => r.account === email));
    if (serverRows.current) { serverRows.current = false; return; }
    const now = new Set(rows.map((r) => (r.account ?? "") + "\u001f" + r.id));
    const then = new Set(before.map((r) => (r.account ?? "") + "\u001f" + r.id));
    const byAccount = (list: ThreadRow[]) => {
      const m = new Map<string, string[]>();
      for (const r of list) if (r.account) m.set(r.account, [...(m.get(r.account) ?? []), r.id]);
      return m;
    };
    for (const [email, ids] of byAccount(before.filter((r) => !now.has((r.account ?? "") + "\u001f" + r.id)))) markGone(scopeOf(email), ids);
    for (const [email, ids] of byAccount(rows.filter((r) => !then.has((r.account ?? "") + "\u001f" + r.id)))) unmarkGone(scopeOf(email), ids);
  }, [rows]);

  // EMAIL-F-18 (2026-09-05): the floor tells the truth about which of the two
  // things it is. "That's everything." is a statement about his inbox, and
  // this screen only earns it once every account has answered with fewer
  // threads than it asked for. Until then the floor says what it is showing
  // and offers the next page, which is also the only way to reach thread 31.
  // Load More follows Gmail's cursor from where the last page ended: the
  // pages already on screen are not listed or read again.
  const loadMore = () => void (async () => {
    const list = g.apis("mail");
    if (list.length === 0 || loading) return;
    setLoading(true);
    try {
      const out = await Promise.all(list.map(async ({ email, api }) => ({
        email, result: await loadMoreInbox(scopeOf(email), api, MAIL_PAGE, { isCurrent: () => userIdRef.current === userId }),
      })));
      const failures = out.filter((o) => !o.result.ok);
      setMailFailures(failures.map((f) => ({ email: f.email, why: humanError(f.result.error, "Could not load mail") })));
      if (failures.length === list.length) return;
      const mapped = out.flatMap((o) => o.result.rows).sort((a, b) => b.dateMs - a.dateMs);
      pageRef.current += MAIL_PAGE;
      setAtEnd(failures.length === 0 && out.every((o) => o.result.complete));
      serverRows.current = true;
      setRows(mapped);
      void runTriage(mapped);
    } catch (e) {
      setError(humanError(e, "Could not load mail"));
    } finally {
      setLoading(false);
    }
  })();
  const mailFloor = () => (atEnd ? <ListFloor>That&rsquo;s Everything.</ListFloor> : (
    <ListFloor>
      <>
        <div>Showing What&rsquo;s Loaded So Far.</div>
        <button className="quiet-action" disabled={loading} onClick={loadMore}>{loading ? "Loading…" : "Load More"}</button>
      </>
    </ListFloor>
  ));

  // A bulk move that empties the list has not emptied the inbox, it has
  // emptied the page. Pull the next one in rather than leaving him looking at
  // a screen that says he is done when 370 threads are still there.
  const refillIfEmptied = (remaining: number) => {
    if (remaining === 0 && !atEnd) void loadThreads();
  };

  // PICK A TIME, FROM THE REAL CALENDAR (N1, 2026-08-20).
  //
  // An email proposing times is three decisions wearing a hat: read the
  // options, remember your week, pick one, write back, remember to put it in.
  // JARVIS owns the calendar, so it can do all four.
  //
  // Gated hard on cost: only threads that NEED him, only ones whose words
  // look like a proposal at all, and at most two calls per load. Almost no
  // mail proposes a time, and the mail that does always says so.
  const findMeetings = async (needsYou: ThreadRow[]) => {
    // Returns true only when the pass FINISHED, so its clock is set by success
    // and never by an attempt. With no AI or no schedule it did not run.
    if (!ai.available || !scheduleSvc) { setMeetings([]); return false; }
    const candidates = needsYou
      .filter((r) => mightProposeTimes((r.subject || "") + " " + (r.snippet || "")))
      .slice(0, 2);
    if (candidates.length === 0) { setMeetings([]); return true; }
    const todayIso = todayISO();
    const out: MailMeeting[] = [];
    let complete = true;
    for (const r of candidates) {
      try {
        const api = apiFor(accountOfThread(r.id));
        if (!api) continue;
        const full = mapThreadFull(await api.getThread(r.id));
        const last = full.messages[full.messages.length - 1];
        if (!last) continue;
        // ONE READING, NOT TWO (2026-09-29). When the thread's brief was read
        // by the v4 call, the times the sender PROPOSED are already in it
        // (meetingCandidates, checked in code), so this pass does not ask the
        // model the same question of the same message a second time.
        const read = briefFor(last.id, loadBriefs(), scopeOf(accountOfThread(r.id) ?? ""));
        const times = isCurrentBrief(read) && read.meetingCandidates
          ? proposedFromBrief(read.meetingCandidates)
          : parseMeetingTimes(await ai.complete(
            [{ role: "user", content: meetingPrompt(displayName(r.from), full.subject, cleanBody(last.body), todayIso) }],
            MEETING_SYSTEM,
            { reads: ["email"] },
          ), todayIso);
        if (times.length === 0) continue;
        // Every day the sender named, checked against what is actually there.
        const days = [...new Set(times.map((t) => t.date))];
        const events = (await Promise.all(days.map((d) => scheduleSvc.eventsOn(d)))).flat();
        const options = optionsAgainst(times, events);
        const free = firstFree(options);
        // No open slot means no home-page card. It is a real answer, but it
        // is not a ONE-TAP answer, so it stays in the tab.
        if (!free) continue;
        out.push({
          threadId: r.id, from: displayName(r.from), label: free.label,
          date: free.date, start: free.start, end: free.end, line: meetingLine(options),
        });
      } catch { complete = false; /* one unreadable thread never stops the rest */ }
    }
    setMeetings(out);
    return complete;
  };

  // THE PROMISE SWEEP (E5). The commitment catcher already handles anything
  // sent FROM this app. This is the rest: promises he made in the Gmail web
  // client, on his phone, or before JARVIS existed. One capped AI pass, and
  // only when new mail has actually gone out since the last one.
  // UP-MIND-13 (2026-09-05): the pass itself moved to messages/sweepRun.ts,
  // so the connect screen can run the same one before this tab has ever
  // existed. Two implementations of one AI pass is how they drift.
  const runSweep = async (): Promise<boolean> => {
    if (!ai.available) return false;
    const n = await runSentSweep({
      apis: () => g.apis("mail"),
      complete: (messages, system) => ai.complete(messages as { role: "user" | "assistant"; content: string }[], system, { reads: ["email"] }),
    });
    if (n !== null) setSweepTick((x) => x + 1);
    return n !== null;
  };

  // Waiting On is a bonus layer: it loads after the inbox and fails to
  // nothing. Opens are looked up only for threads we actually tracked.
  const loadWaiting = async (): Promise<boolean> => {
    let complete = true;
    try {
      const per = await Promise.all(g.apis("mail").map(async ({ email, api }) => {
        const rows = await findWaiting(api, Date.now()).catch(() => { complete = false; return []; });
        return rows.map((r) => ({ ...r, account: email }));
      }));
      // A thread he let go stops counting days. Filter BEFORE the slice, or
      // letting one go just promotes the next dead one into its seat.
      const dropped = loadLetGo();
      const w = per.flat()
        .filter((r) => !dropped.includes(r.threadId))
        .sort((a, b) => b.waitingDays - a.waitingDays)
        .slice(0, 5);
      setWaiting(w);
      // Best effort: no phones just means no Call buttons, never an error.
      if (people) {
        try {
          const list = await people.list();
          setBook(phoneBook(list));
          setColleagues(colleagueBook(list));
          setNames(nameBook(list));
          setKnownSenders(knownSenderEmails(list.map((p) => p.data)));
        } catch { /* no phones, no Call */ }
      }
      const tracks = loadTracks();
      const pairs = w
        .map((row) => ({ threadId: row.threadId, trackId: trackForThread(row.threadId, tracks) }))
        .filter((p): p is { threadId: string; trackId: string } => !!p.trackId);
      if (pairs.length) {
        const found = await checkOpens(pairs.map((p) => p.trackId), authToken);
        const byThread: Record<string, string> = {};
        for (const p of pairs) if (found[p.trackId]) byThread[p.threadId] = found[p.trackId]!;
        setOpens(byThread);
      }
      return complete;
    } catch { setWaiting([]); return false; }
  };

  // ONE PLACE DECIDES (2026-08-21).
  //
  // The row's button, the tone of the draft behind it, and the sheet's list
  // of alternates all have to agree, and they only agree if they are the same
  // call with the same options. Three separate decide() calls with three
  // different opts is how a button ends up saying Call Them while the handler
  // opens a compose window.
  const decideFor = useCallback((row: WaitingRow): Decision => {
    const alt = altFor(colleagues, row.toEmail);
    return decide(row.subject ?? "", "", row.waitingDays, nudgeCounts[row.threadId] ?? 0, {
      hasPhone: !!phoneFor(book, row.toEmail, row.to),
      altContact: alt ? firstName(alt.name) : null,
      // Money only from the sender's own words, never from an order number
      // (attachmentKind's rule, and the reason a bill for $2,565 never
      // appears out of a subject line reading "Order #D2565").
      billable: amountIn(row.subject ?? "") != null,
      canTask: !!tasks,
      canBill: !!moneyLedger,
      canSchedule: !!scheduleSvc,
    });
  }, [book, colleagues, nudgeCounts, tasks, moneyLedger, scheduleSvc]);

  // A thread he let go stops counting days. Hoisted out of the Waiting On
  // render (2026-08-21) because the swipe sheet closes rows too, and two
  // copies of this would drift.
  const dropRow = (threadId: string, said = "Stopped tracking") => {
    setWaiting((ws) => ws.filter((x) => x.threadId !== threadId));
    letGo(threadId);
    mirrorMail();
    // EMAIL-F-27 (2026-09-05): "N Cleared Today" used to rise here, and
    // letting go archives nothing (letGo.ts is explicit: the mail is
    // untouched, it only stops counting the days). That counter is a count of
    // real archives, incremented where the archive actually happens.
    say(said, { label: "Undo", run: () => {
      undoLetGo(threadId);
      mirrorMail();
      void loadWaiting();
    } });
  };

  // E14 (2026-08-23): the one batch move that is safe on this list.
  //
  // A Nothing Owed row is a receipt: `decideFor(w).ask === "nothing"` is the
  // whole definition of the section. Archiving them owes nobody a reply and
  // sends nobody an email, which is exactly why Waiting On does NOT get a
  // head verb: the batch move there would be sending six real emails on one
  // tap. One Undo covers the whole batch.
  //
  // B3-1 (2026-09-04): this used to only clear local state and call letGo,
  // which letGo.ts's own header is explicit is NOT archiving ("the mail is
  // untouched. It only says stop counting the days on this one"). The button
  // reads "Archive These" and the receipt said "N cleared"; every one of
  // those conversations stayed in the Gmail inbox. Now it makes the same
  // real modifyThread call archivePicked already makes on the general inbox
  // list, counted the same honest way, with an Undo that puts INBOX back.
  //
  // EMAIL-F-07 (2026-09-05): "Archive These archives in Gmail, then the rows
  // come back on the next load." Waiting On and Nothing Owed derive from
  // "last message is mine" over in:sent plus a persistent cache
  // (waiting.ts:87-131); removing INBOX changes nothing they read, so the
  // same three rows returned forever with Archive These offered again. The
  // single-row path (dropRow) always recorded letGo; this batch path forgot
  // to. Every row that actually archived is let go too (and un-let-go on
  // Undo), then mirrored, so the list agrees with Gmail on the next load.
  const dropAll = async (rows: (WaitingRow & { account?: string })[]) => {
    if (!rows.length) return;
    const ids = new Set(rows.map((w) => w.threadId));
    setWaiting((ws) => ws.filter((x) => !ids.has(x.threadId)));
    const { ok, failed } = await settleAll(rows, (w) => apiFor(w.account)?.modifyThread(w.threadId, [], ["INBOX"]));
    if (failed.length) setWaiting((ws) => [...failed, ...ws]);
    for (const w of ok) letGo(w.threadId);
    if (ok.length) mirrorMail();
    countCleared(ok.length);
    say(lineCase(settleLine(ok.length, failed.length, ARCHIVE_WORDS)), {
      label: "Undo",
      run: () => void (async () => {
        setWaiting((ws) => [...rows, ...ws]);
        for (const w of ok) undoLetGo(w.threadId);
        if (ok.length) mirrorMail();
        const back = await settleAll(rows, (w) => apiFor(w.account)?.modifyThread(w.threadId, ["INBOX"], []));
        if (back.failed.length) say(settleLine(back.ok.length, back.failed.length, RESTORE_WORDS));
        void loadWaiting();
      })(),
    });
  };

  // EMAIL-F-07: the same agreement for the single-thread moves. A thread on
  // Waiting On that he archives or trashes from anywhere else has been dealt
  // with, so the days stop counting on it too; putting it back (Undo) counts
  // them again.
  const letGoIfWaiting = (id: string): boolean => {
    if (!waiting.some((w) => w.threadId === id)) return false;
    letGo(id);
    setWaiting((ws) => ws.filter((x) => x.threadId !== id));
    mirrorMail();
    return true;
  };
  const undoLetGoFor = (id: string) => {
    undoLetGo(id);
    mirrorMail();
    void loadWaiting();
  };

  // Tap a Waiting On row: JARVIS drafts the nudge, the user gets it in
  // compose. It never auto-sends: a nudge is a relationship move.
  //
  // `act` is the action the user actually chose. The row's own button passes
  // nothing and gets the primary; the More sheet passes whichever alternate
  // was tapped, and its instruction is what the drafter is told.
  const startNudge = async (row: WaitingRow & { account?: string }, act?: MailAction, toOverride?: string) => {
    // The label promised a phone call; honour it. Dialing is the whole point
    // of the top rung, and drafting a sixth email is what made these buttons
    // useless in the first place.
    const phone = phoneFor(book, row.toEmail, row.to);
    const chosen = act ?? decideFor(row).primary;
    // A label may only promise what the handler performs: if the button said
    // Call, this dials, and if it said anything else it drafts.
    if (chosen.channel === "call") {
      if (phone) window.location.href = telLink(phone);
      return;
    }
    if (chosen.channel === "text") {
      if (phone) window.location.href = smsLink(phone);
      return;
    }
    const api = apiFor(row.account);
    if (!api || nudging) return;
    setNudging(row.threadId);
    try {
      const full = mapThreadFull(await api.getThread(row.threadId));
      const last = full.messages[full.messages.length - 1];
      if (!last) return;
      let body = "";
      if (ai.available) {
        try {
          // N13 (2026-08-20): 55 days deserves a different tone than 3, and
          // the last rung changes CHANNEL rather than raising its voice.
          // The tone escalates; the blame never does.
          // The WAIT sets the tone, the ASK sets what the draft is for.
          const p = nudgePrompt(row, await voiceText(row.subject));
          // PLUMB-F-13 (2026-09-05): this drafts an email, so it rides the
          // Email Drafts pin. Without it the pin gated the background card
          // job alone, and turning Email Drafts off still wrote a draft the
          // moment he tapped one. The catch below is what makes a refusal
          // safe: an empty body is compose with his own words in it.
          body = noDashes((await ai.complete([{ role: "user", content: p.user }], p.system + "\n" + (chosen.instruction ?? ""), { tier: "write", pin: "emailDrafts", reads: ["email"] })).trim());
        } catch { body = ""; }
      }
      setEditingDraftId(null);
      // No thread state: a nudge starts from HOME, so compose's Cancel must
      // land back on the list, not on a detail view the user never visited.
      setThread(null);
      // Routing around a quiet person starts a NEW conversation with somebody
      // else, so it must not reply into the old thread: threading it would
      // put the colleague inside a chain they were never part of, and Gmail
      // would show the silent person the whole history.
      const routed = !!toOverride && toOverride !== row.toEmail;
      beginCompose({
        to: toOverride ?? row.toEmail,
        subject: routed
          ? last.subject.replace(/^(re|fwd):\s*/i, "")
          : (/^re:/i.test(last.subject) ? last.subject : "Re: " + last.subject),
        body,
        ...(routed ? {} : { inReplyTo: last.messageId, threadId: full.id }),
        account: (row as { account?: string }).account,
      });
      setView("compose");
    } catch {
      setError("Couldn't open that conversation.");
    } finally {
      setNudging(null);
    }
  };

  // THE REST OF THE MOVES, actually performed.
  //
  // decide() has always returned a list of alternates and nothing could
  // reach them. This is the other half: every key it can emit has a handler
  // here, and every handler does the thing its label promises. The two lists
  // are kept honest by a law test (mailAction.test.ts) that walks every ask
  // and every tone and asserts no key escapes without a case here.
  const runAction = async (row: WaitingRow & { account?: string }, a: MailAction) => {
    setMore(null);
    // A THROW USED TO CLOSE THE SHEET AND SAY NOTHING (2026-08-25). This is
    // called as `void runAction(...)`, so a rejected write produced an
    // unhandled rejection and the only observable effect of tapping "Add as
    // Bill" was the sheet disappearing.
    //
    // The switch stays INSIDE this function rather than moving to a helper: a
    // law test scans runAction's own body for a case per action key, and a
    // split put every case out of its reach.
    try {
    switch (a.key) {
      case "stop":
        dropRow(row.threadId);
        return;
      case "handled":
        dropRow(row.threadId, "Marked handled");
        return;
      // UP-MIND-09. Nothing is archived, nothing is sent, nothing leaves the
      // account: the thread stops being HERE and starts being THERE. The
      // toast says where it went, because a row that just vanished with the
      // word "Later" is the mark-unread black hole wearing a nicer label.
      case "at_desk": {
        setDesk(setAtDesk(row.threadId));
        mirrorMail();
        setWaiting((ws) => ws.filter((x) => x.threadId !== row.threadId));
        say("Waiting for a Desk", { label: "Undo", run: () => {
          setDesk(clearAtDesk(row.threadId));
          mirrorMail();
          void loadWaiting();
        } });
        return;
      }
      case "quiet":
        // Future mail from this address sorts to Noise. The thread itself is
        // untouched, same as every other exit in this section.
        setRules(saveRule(row.toEmail, "noise"));
        mirrorMail();
        dropRow(row.threadId, "Quieted " + displayName(row.to));
        return;
      case "someone_else": {
        const alt = altFor(colleagues, row.toEmail);
        if (alt) await startNudge(row, a, alt.email);
        return;
      }
      case "forward": {
        // EMAIL-F-20 (2026-09-05): "Forward It from More Moves opens an empty
        // compose." The label says "Starts a forward" and this opened a blank
        // one: the waiting row carries a subject and no body, and this case
        // never fetched the thread the way startNudge two cases up does. It
        // fetches now, and hands the same body shape the detail view's
        // Forward builds, so the two buttons cannot behave differently.
        const api = apiFor(row.account);
        if (!api) return;
        const full = mapThreadFull(await api.getThread(row.threadId));
        const m = full.messages[full.messages.length - 1];
        if (!m) return;
        setEditingDraftId(null);
        setThread(null);
        beginCompose({ ...forwardDraft(m), account: row.account });
        setView("compose");
        return;
      }
      case "add_bill": {
        const amount = amountIn(row.subject ?? "");
        // Silent returns, both of them (2026-08-25). A label that promises
        // "Files it under Money" may not answer a tap with nothing.
        // A bill is filed in the Money ledger and never becomes a task
        // (ledger hard rule 1). No due date is passed: the subject states
        // none, and a guessed one is worse than a blank (rule 3).
        if (!moneyLedger) { say("Money Isn't Available Right Now"); return; }
        if (amount == null) { say("No Amount in That One · Nothing to File"); return; }
        try {
          sayFiled(await fileEmailBill(moneyLedger, { vendor: displayName(row.to), amount, notes: row.subject ?? "" }, row.threadId));
        } catch {
          say("Couldn't File It · Nothing Was Saved");
        }
        return;
      }
      case "add_task": {
        if (!tasks) { say("Tasks Aren't Available Right Now"); return; }
        // E-30: one task per thread. An open one is offered, not doubled.
        const dup = await findTaskForThread(tasks, row.threadId);
        if (dup) { sayAlreadyTask(dup); return; }
        const id = await tasks.createTask(laterTaskTitle(displayName(row.to), row.subject ?? ""), {
          due: todayISO(),
          fromThread: row.threadId,
          source: madeBy("email", row.threadId),
          ...(personIdFor(row.toEmail) ? { personId: personIdFor(row.toEmail)! } : {}),
        });
        say(id ? "Added to your tasks" : "Couldn't Add It · Nothing Was Saved");
        return;
      }
      case "block_time": {
        if (!scheduleSvc) return;
        const now = new Date();
        const today = todayISO(now);
        const tmr = addDays(today, 1);
        const all = await scheduleSvc.listEvents();
        // ONE DEFINITION OF BUSY. Same rule the Schedule tab's Open rows use:
        // events and hard routine blocks are busy, a focus block is not,
        // because focus time is time set aside FOR work like this.
        const busyFor = async (date: string) => {
          const r = await routineSvc?.get().catch(() => null);
          if (!r) return [];
          return protectedRangesOn(r, date).filter((l) => !isFocusRange(l)).map((l) => ({ s: l.s, e: l.e }));
        };
        const slot = nextOpening(
          { date: today, events: eventsForDate(all, today), busy: await busyFor(today) },
          { date: tmr, events: eventsForDate(all, tmr), busy: await busyFor(tmr) },
          now.getHours() * 60 + now.getMinutes(),
        );
        if (!slot) { say("No Open Slot in the Next Two Days"); return; }
        const id = await scheduleSvc.createEvent(laterTaskTitle(displayName(row.to), row.subject ?? ""), {
          date: slot.date,
          start: slot.start,
          end: slot.end,
          source: madeBy("email", row.threadId),
        });
        // fmtTime returns { time, ap }, not a string. Concatenating it raw
        // printed "Booked [object Object] · 30 min" (2026-08-25); this was
        // the only site in the app that did not destructure it.
        say(id
          ? (slot.date === today ? "Booked " : "Booked tomorrow ") + fmtTime(slot.start).time + " " + fmtTime(slot.start).ap + " · " + spanLabel(BOOK_MIN)
          : "Couldn't book that");
        return;
      }
      default:
        // Everything left is a draft or a dial, and startNudge knows the
        // difference from the action's own channel.
        await startNudge(row, a);
    }
    } catch {
      say("Couldn't Save · Nothing Was Lost");
    }
  };

  // Every account's drafts, not just the first's (2026-08-09).
  const loadDrafts = useCallback(async () => {
    const list = g.apis("mail");
    if (list.length === 0) return;
    // EMAIL-F-28 (2026-09-05): its own busy flag, not the inbox's. This runs
    // beside the thread load now rather than on a tap, and a background fetch
    // must not decide whether the inbox is showing its spinner.
    setDraftsBusy(true);
    try {
      // EMAIL-F-13: each draft keeps the account it was listed from, so
      // opening it reads through that account and its send leaves from it.
      const okAccounts: string[] = [];
      const per = await Promise.all(list.map(async ({ email, api }) => {
        const got = await api.listDrafts(25).then((x) => { okAccounts.push(email); return x; }).catch(() => []);
        return got.map((d) => ({ d, email }));
      }));
      setDraftsCapped(per.some((l) => l.length >= 25));
      setDrafts(per.flat().map(({ d, email }) => ({
        id: d.id,
        to: header(d.message, "To"),
        subject: header(d.message, "Subject"),
        snippet: d.message.snippet || "",
        // N10 needs an age. internalDate is Gmail's own receive/save stamp,
        // which is the only honest answer to "how long has this sat".
        dateMs: Number((d.message as { internalDate?: string }).internalDate || 0),
        threadId: (d.message as { threadId?: string }).threadId,
        account: email,
      })));
      setDraftsLoaded(true);
      // Only the accounts whose list actually ANSWERED get a clock.
      for (const email of okAccounts) markRead(scopeOf(email), "drafts");
    } catch (e) {
      setError(humanError(e, "Could not load drafts"));
    } finally {
      setDraftsBusy(false);
    }
  }, [g.apis, scopeOf]);

  useEffect(() => {
    if (g.hasToken) void loadThreads();
  }, [g.hasToken, loadThreads]);

  // EMAIL-F-28 (2026-09-05): "Stale drafts (N10) only reach Today if the
  // Drafts chip was tapped this session." This was gated on `filter ===
  // "drafts"`, and the Today snapshot's Unsent card is built from the same
  // state, so the card only ever appeared if he had happened to open the
  // Drafts filter during that visit: the one thing an unsent draft is for is
  // being remembered when you are NOT looking for it. Once per visit, 25
  // metadata rows per account, beside the inbox load.
  useEffect(() => {
    // EMAIL (2026-09-16): draftsLoaded is React state, so it de-duped within
    // one mount and never across them, and a tab switch re-listed every
    // draft (1 + up to 25 gets per account). The clock survives the unmount.
    if (g.hasToken && !draftsLoaded && !g.apis("mail").every(({ email }) => isFresh(scopeOf(email), "drafts"))) void loadDrafts();
  }, [g.hasToken, draftsLoaded, loadDrafts]);

  // Arriving from a home-page notice: open that exact thread once the inbox
  // has loaded. Once only, so backing out of the thread does not bounce him
  // straight back into it.
  const jumped = useRef<string | null>(null);
  useEffect(() => {
    if (!openThreadId || rows.length === 0) return;
    // EMAIL-F-06: keyed on the nonce too, so the same thread tapped twice on
    // Today opens twice; onThreadConsumed then spends it in the shell.
    const key = `${openThreadId}|${threadNonce ?? 0}`;
    if (jumped.current === key) return;
    if (!rows.some((r) => r.id === openThreadId)) return;
    jumped.current = key;
    void openThread(openThreadId);
    onThreadConsumed?.();
     
  }, [openThreadId, threadNonce, rows]);

  // "Finish It" lands HERE, in the draft, with the unsent words loaded
  // (2026-08-25). It used to hand a draft id to the thread jump above, which
  // found no matching row and returned silently.
  const jumpedDraft = useRef<string | null>(null);
  useEffect(() => {
    if (!openDraftId) return;
    const key = `${openDraftId}|${draftNonce ?? 0}`;
    if (jumpedDraft.current === key) return;
    jumpedDraft.current = key;
    void openDraft(openDraftId);
    onDraftConsumed?.();
     
  }, [openDraftId, draftNonce]);

  // UP-MIND-22 (2026-09-05): Chat wrote a message and asked for the
  // composer. Same one-shot shape as the two above: act on the nonce, then
  // say it was consumed. The draft itself is read AND cleared in one go, so
  // coming back to this tab tomorrow cannot reopen a composer over words
  // that were already sent.
  const jumpedCompose = useRef<number | null>(null);
  useEffect(() => {
    if (composeNonce === undefined || composeNonce === 0) return;
    if (jumpedCompose.current === composeNonce) return;
    jumpedCompose.current = composeNonce;
    const d = takeComposeDraft();
    onComposeConsumed?.();
    if (!d) return;
    setEditingDraftId(null);
    setThread(null);
    beginCompose({ to: d.to, subject: d.subject, body: d.body });
    setView("compose");
     
  }, [composeNonce]);

  // UP-MIND-11 (2026-09-05): THE LEDGER, built. Every half of "what did I
  // promise, to whom, by when" already existed and none of it was ever on
  // one screen. Read fresh on every open, from the same stores every other
  // surface reads, so nothing here can drift from them.
  const openLedger = useCallback(async () => {
    const todayIso = todayISO();
    const answered = answeredThreadIds(rows, g.accounts.map((a) => a.email));
    const ts = tasks ? await tasks.listTasks().catch(() => []) : [];
    setLedger(buildLedger({
      today: todayIso,
      tasks: ts.map((t) => ({
        id: t.id,
        text: t.data.text,
        done: t.data.done,
        due: t.data.due ?? null,
        ...(t.data.fromThread ? { fromThread: t.data.fromThread } : {}),
        ...(t.data.personId ? { personId: t.data.personId } : {}),
        ...(t.data.source?.type ? { sourceKind: t.data.source.type } : {}),
      })),
      // The nudges already sent ride with each wait, so a ledger row's age
      // and its Late lens climb the same ladder the rail does.
      waiting: waiting.map((w) => ({
        threadId: w.threadId, to: displayName(w.to), subject: w.subject, days: w.waitingDays,
        nudges: nudgeCounts[w.threadId] ?? 0,
        ...(personIdFor(w.toEmail) ? { personId: personIdFor(w.toEmail)! } : {}),
      })),
      chases: dueChases(loadChases(), todayIso, answered).map((c) => ({ threadId: c.threadId, to: c.to, subject: c.subject })),
      promises: liveSweep(loadSweep(), loadPromised()),
    }));
    setView("ledger");
     
  }, [rows, waiting, tasks, personIdFor, nudgeCounts]);

  // THE HOME SNAPSHOT (Dave 2026-08-20). Today must render instantly, so it
  // never touches Gmail: the Email tab leaves behind everything the home page
  // needs the moment it knows it. Sender, subject, gist and the deadline the
  // sender stated, plus who owes him a reply and what he promised. See
  // messages/home.ts for what the home page does with it.
  //
  // S6-Q34 (2026-09-04): this was the snapshot's ONLY writer, which meant it
  // only ever refreshed as a side effect of opening this tab -- connect
  // Gmail and stay on Today, and the band never filled. snapshotRefresh.ts
  // now rebuilds the same MailSnapshot headlessly (MailSnapshotPump, mounted
  // once in AppShell) so the band fills whether or not this tab is ever
  // opened. That module is a second implementation of the assembly below,
  // not a refactor of it: extracting a shared assembler would mean routing
  // this file's live rows/triage/waiting state through a return value
  // instead of setState, a far larger change than this one catalog item
  // calls for. A field added to MailSnapshot needs the matching line added
  // in both places.
  //
  // B6-8 (2026-09-04): "Demo email fixtures show on the real home page."
  // rows.length === 0 used to gate this write too, on top of triaged. Before
  // triage settles, rows really is empty AND triaged is still false, so
  // triaged alone already covers "still loading." But a real, connected
  // account whose inbox is genuinely empty also reaches triaged === true
  // with rows.length === 0 (runTriage's cache-hit branch sets it regardless
  // of how many rows it triaged), and the old guard treated that exactly
  // like still-loading: it never wrote the honest empty snapshot, so
  // DemoMail's fixture snapshot (written before any real account connected)
  // sat there looking current, with live Add Task and Reply buttons on
  // threads that were never real, until its 36-hour TTL happened to expire.
  // triaged is the real signal here; rows.length was never doing anything
  // triaged didn't already cover, except this.
  // NOTIFICATION ACTIONS (2026-09-29). Reads the body of a thread only when its
  // latest message is new to the notification cache AND it looks like a
  // notification, and caches the answer ("nothing to do" included). A visit
  // that finds nothing new reads nothing. When it did write, the snapshot below
  // is rebuilt from the cache. See notificationScan.ts.
  const [notifTick, setNotifTick] = useState(0);
  useEffect(() => {
    if (!triaged || rows.length === 0) return;
    let live = true;
    void (async () => {
      let wrote = false;
      for (const { email, api } of g.apis("mail")) {
        const mine = rows.filter((r) => r.account === email);
        if (mine.length === 0) continue;
        const res = await scanNotifications({
          userId, account: email, api, rows: mine, triage,
          classificationFor: (r) => classificationFrom(triage[r.id]?.action, briefFor(r.lastMsgId, undefined, r.account ? { userId, account: r.account } : undefined)?.notification ?? undefined),
          isCurrent: () => userIdRef.current === userId,
        }).catch(() => null);
        if (res?.wrote) wrote = true;
      }
      if (live && wrote) setNotifTick((t) => t + 1);
    })();
    return () => { live = false; };
  }, [triaged, rows, triage]);

  useEffect(() => {
    if (!triaged) return;
    const todayIso = todayISO();
    // A thread whose last message is no longer HIS has answered itself, which
    // is the same derivation Waiting On uses, so the two can never disagree.
    // 2026-09-11: read off the last sender, not "not in waiting" (see
    // answeredThreadIds: waiting is capped and skips anything under 2 days).
    const answeredThreads = answeredThreadIds(rows, g.accounts.map((a) => a.email));
    const map = selfBlankGuard(
      applyRules(triage, rows, rules),
      rows,
      g.accounts.map((a) => a.email),
    );
    const { needsYou } = splitByBucket(rows, map);
    const ordered = sortByDeadline(needsYou, map);
    // The one helper the pump uses too (notificationActions.ts): the actionable
    // threads kept apart from the six rows, and each row's account, revision
    // and action. Reads the cache only.
    const notif = buildNotificationSnapshot({
      owner: userId, rows, map,
      entryFor: notificationLookup(userId, g.accounts.map((a) => a.email)),
      asked: unsubs,
      excludeIds: new Set(ordered.slice(0, 6).map((r) => r.id)),
    });
    saveMailSnapshot({
      ts: Date.now(),
      owner: userId,
      needsYou: needsYou.length,
      actionable: notif.actionable,
      threads: ordered.slice(0, 6).map((r) => ({
        id: r.id,
        from: displayName(r.from),
        fromEmail: r.fromEmail,
        subject: r.subject,
        gist: redactCodes(map[r.id]?.gist ?? r.snippet ?? ""),
        ...notif.fields(r),
        by: map[r.id]?.by,
        // Unresolved on purpose: mailNotices validates it against the day it
        // is actually being read on, not the day this snapshot was written.
        act: map[r.id]?.act,
        account: (r as ThreadRow & { account?: string }).account,
        ...(personIdFor(r.fromEmail) ? { personId: personIdFor(r.fromEmail)! } : {}),
        snippet: redactCodes(r.snippet ?? ""),
        lastMsgId: r.lastMsgId,
        // Reuse the quick replies this thread already has. Regenerating them
        // for the home page would be a second AI call for an answer we own.
        replies: briefFor(r.lastMsgId)?.replies,
      })),
      waiting: waiting.slice(0, 3).map((w) => ({
        threadId: w.threadId, to: displayName(w.to), subject: w.subject, days: w.waitingDays,
        ...(personIdFor(w.toEmail) ? { personId: personIdFor(w.toEmail)! } : {}),
      })),
      promises: liveSweep(loadSweep(), loadPromised()).slice(0, 3),
      // N1: only meetings with an open slot travel to the home page. "You're
      // busy for all of them" is a real answer, but it is not a one-tap one,
      // so it stays in the tab rather than becoming an interruption.
      meetings: meetings.slice(0, 2),
      // N3: chases HE set, come due, and still unanswered. A thread whose
      // last message is no longer his has answered itself out of the list.
      chases: dueChases(loadChases(), todayIso, answeredThreads).slice(0, 2).map((c) => ({
        threadId: c.threadId, to: c.to, subject: c.subject,
      })),
      // N10: drafts he started and never sent, offered once each.
      drafts: staleDrafts(drafts.filter((d) => !!d.dateMs).map((d) => ({
        id: d.id, to: d.to, subject: d.subject, snippet: d.snippet, dateMs: d.dateMs!,
      })), Date.now(), loadOffered()).slice(0, 1).map((d) => ({
        id: d.id, threadId: (drafts.find((x) => x.id === d.id)?.threadId) || "", to: d.to, subject: d.subject,
        line: staleLine(d, Date.now()),
      })),
    });
  }, [triaged, rows, triage, rules, waiting, sweepTick, meetings, drafts, personIdFor, notifTick, unsubs]);

  // Nothing-slips net: anything that has needed Dave for 3+ days becomes a
  // task, exactly once. This is what earns the right to fold the rest away.
  useEffect(() => {
    if (!tasks || !triaged || rows.length === 0) return;
    const { needsYou: nagging } = splitByBucket(rows, applyRules(triage, rows, rules));
    // First ever pass on this inbox: absorb the backlog silently.
    if (seedFirstRun(nagging)) return;
    const already = loadNetted();
    const due = netCandidates(nagging, already, Date.now());
    if (due.length === 0) return;
    // Mark BEFORE the awaits: a failed createTask must not queue the same
    // thread up to be netted again on every render.
    saveNetted([...already, ...due.map((r) => r.id)]);
    void (async () => {
      // EMAIL-F-27 (2026-09-05): "2 emails over 3 days old · Now tasks" used
      // to print off the count of CANDIDATES, before the writes, with every
      // failure swallowed by an empty catch: the line claimed tasks that do
      // not exist. It counts what came back with an id now, and a write that
      // failed says so rather than disappearing (this runs with nobody
      // looking, which is exactly when silence is worst).
      let made = 0;
      for (const r of due) {
        const id = await tasks
          .createTask(laterTaskTitle(r.from, r.subject), {
            due: todayISO(),
            source: madeBy("email", r.id),
            ...(personIdFor(r.fromEmail) ? { personId: personIdFor(r.fromEmail)! } : {}),
          })
          .catch(() => null);
        if (id) made += 1;
      }
      if (made > 0) {
        setNetted((n) => n + made);
        emit({ type: "action", props: { name: "email.net.caught", n: made } });
      }
      const lost = due.length - made;
      if (lost > 0) say(lineCase(lost + (lost === 1 ? " email couldn't become a task" : " emails couldn't become tasks") + " · Still in your inbox"));
    })();
  }, [tasks, triaged, rows, triage, rules]);

  const connect = async () => {
    setError(null);
    try {
      await g.connect();
      await loadThreads();
    } catch (e) {
      setError(humanError(e, "Could not connect"));
    }
  };

  // The api for a specific account, falling back to any live one so legacy
  // single-account data (no account tag) keeps working.
  // EMAIL-F-10 (2026-09-05): stable on the session, not remade every render.
  // As a plain arrow it sat in DeckFlow's prepare deps and re-prepared the
  // card on screen every time this component re-rendered. EMAIL-F-12: keyed
  // on g.api, the one field it reads.
  const apiFor = useCallback((account?: string) => (account ? g.api(account) : null) ?? g.api(), [g.api]);
  // EMAIL-F-09: search hits know their account too (runSearch tags them the
  // same way loadThreads does), so a thread opened from a hit is read,
  // archived and trashed through the account it actually lives in.
  // EMAIL-F-13 (2026-09-05): and the deck's own copy of the rows, which is
  // the list still on screen after a swept thread has left `rows`.
  const accountOfThread = (id: string) =>
    rows.find((r) => r.id === id)?.account
    ?? results?.find((r) => r.id === id)?.account
    ?? deckRows?.find((r) => r.id === id)?.account;
  // The conversation's latest message id as far as this screen knows it: the
  // inbox row, a search hit, or the thread on screen. Undefined when it holds
  // none of them, which is what a draft restored cold looks like.
  const currentRevisionOf = (id: string): string | undefined =>
    rows.find((r) => r.id === id)?.lastMsgId
    ?? results?.find((r) => r.id === id)?.lastMsgId
    ?? (thread && thread.id === id ? revisionOf(thread.messages, thread.id) : undefined);
  // Every address the reader sends from. "You" in a conversation is decided by
  // these, never by the model (briefSource.sourceMessages).
  const selfEmailsFor = (account?: string): string[] =>
    [...new Set([account ?? "", ...g.accounts.map((a) => a.email)].map((e) => e.trim().toLowerCase()).filter(Boolean))];
  // EMAIL-F-13: which account a sender's mail lands in, for the moves that
  // start from an address rather than from a thread (the unsubscribe sweep).
  const accountOfSender = (email: string) =>
    rows.find((r) => (r.fromEmail || "").toLowerCase() === email.toLowerCase())?.account;

  // UP-MIND-12 (2026-09-05): THE ANCHOR PASS. Triage was shown a 200-char
  // snippet, so most of its deadlines and dated commitments have no sentence
  // behind them. This fetches the full body for the threads that need him,
  // finds the sentence (free when the sender's own phrase is in it, one
  // model call when it is not), and writes the triple back into the same
  // cache the tab and the headless refresh both read.
  //
  // Its own effect rather than a step inside runTriage: runTriage's deps are
  // [ai] and apiFor is declared below it, so pulling apiFor into that
  // callback would evaluate it during render, before its own const runs.
  // Keyed on the ids still needing an anchor, so it moves on as they are
  // filled and stops dead when a pass finds nothing.
  const anchorKey = useRef("");
  useEffect(() => {
    if (!ai.available || !triaged) return;
    const pending = rows.filter((r) => needsAnchor(triage, r.id)).slice(0, ANCHOR_CAP).map((r) => r.id);
    if (pending.length === 0) return;
    const key = pending.join(",");
    if (anchorKey.current === key) return;
    anchorKey.current = key;
    let live = true;
    void (async () => {
      const next = await anchorNeedsYou(
        rows,
        triage,
        async (id, account) => {
          const api = apiFor(account);
          if (!api) return null;
          const full = mapThreadFull(await api.getThread(id));
          return { id: full.id, messages: full.messages.map((m) => ({ id: m.id, body: m.body })) };
        },
        (messages, system) => ai.complete(messages as { role: "user" | "assistant"; content: string }[], system, { reads: ["email"] }),
      ).catch(() => triage);
      if (!live || next === triage) return;
      saveTriageView(userId, rows, next);
      setTriage(next);
    })();
    return () => { live = false; };
     
  }, [ai.available, triaged, rows, triage]);

  // UP-MIND-12: land on the sentence, not on the thread. Runs once per open
  // that carried a focus message; a message that is not in the thread we
  // fetched simply leaves the view where it was.
  useEffect(() => {
    if (!thread || !focusMsg) return;
    const el = document.getElementById("msgturn-" + focusMsg);
    el?.scrollIntoView({ block: "center" });
  }, [thread, focusMsg]);

  // Fans out across EVERY mail account (2026-08-09): it used to quietly
  // cover only the first, so a hit in the second account came back as "No
  // matches" with no hint anything was skipped. Same shape as loadThreads.
  // UP-MIND-15 (2026-09-05): a bare name becomes a question about that
  // person ("from:them OR to:them"), which is what 40% of mail searches
  // actually are; everything else is the raw query, unchanged. Nothing here
  // is an AI call: Gmail search is what already ran.
  const runSearch = useCallback(async (raw?: string) => {
    // E-33: an account chip narrows the search the way it narrows the list.
    const list = g.apis("mail").filter((a) => !acctFilter || a.email === acctFilter);
    const typed = (raw ?? search).trim();
    if (list.length === 0 || !typed) return;
    const { query, person } = expandQuery(typed, searchPeople);
    setSearchWho(person ?? null);
    setSearching(true);
    setError(null);
    const seq = ++searchSeq.current;
    try {
      const perAccount = await Promise.all(list.map(async ({ email, api }) => {
        const metas = await api.searchThreads(query, 20).catch(() => []);
        return metas.map(mapThread).filter((t): t is ThreadRow => t !== null).map((t) => ({ ...t, account: email }));
      }));
      if (seq !== searchSeq.current) return;
      const hits = perAccount.flat().sort((a, b) => b.dateMs - a.dateMs);
      setResults(hits);
      // Remembered only when it found something: a list of dead ends is not
      // a list worth showing on focus.
      if (hits.length > 0) setRecents(rememberSearch(typed));
    } catch (e) {
      if (seq === searchSeq.current) setError(humanError(e, "Search failed"));
    } finally {
      if (seq === searchSeq.current) setSearching(false);
    }
     
  }, [g, search, searchPeople, acctFilter]);

  // A sender row's door (Dave 2026-09-15: "I want all rows clickable"). A
  // rule, a receipt or a noise offer is ABOUT a sender, so its tap shows that
  // sender's mail: the threads the rule governs. Nothing is filed or sent.
  const showFrom = (senders: string[]) => {
    const q = senders.map((x) => "from:" + x).join(" OR ");
    if (!q) return;
    setView("list");
    setSearch(q);
    void runSearch(q);
  };

  // UP-MIND-15: it answers as you type, from three characters. Debounced so
  // walking to "marco" is one request, not four.
  useEffect(() => {
    const q = search.trim();
    if (q.length < MIN_CHARS) return;
    const t = setTimeout(() => { void runSearch(q); }, DEBOUNCE_MS);
    return () => clearTimeout(t);
     
  }, [search, searchPeople]);

  // Who a search can be about: Contacts with an address, then the senders
  // already on screen. A person's label and whether a thread with them is
  // linked to a live project decide where their group ranks.
  useEffect(() => {
    let live = true;
    void (async () => {
      const contacts = people ? await people.list().catch(() => []) : [];
      const projectThreads = new Set(
        Object.entries(links).filter(([, l]) => l.type === "project").map(([threadId]) => threadId),
      );
      const onProject = new Set(
        rows.filter((r) => projectThreads.has(r.id)).map((r) => (r.fromEmail || "").toLowerCase()),
      );
      const out: SearchPerson[] = [];
      const seen = new Set<string>();
      for (const c of contacts) {
        const email = (c.data.email || "").trim().toLowerCase();
        if (!email || seen.has(email)) continue;
        seen.add(email);
        out.push({
          name: c.data.name, email,
          ...(c.data.relationship ? { label: c.data.relationship } : {}),
          ...(onProject.has(email) ? { onProject: true } : {}),
        });
      }
      for (const r of rows) {
        const email = (r.fromEmail || "").trim().toLowerCase();
        if (!email || seen.has(email)) continue;
        seen.add(email);
        out.push({ name: displayName(r.from), email, ...(onProject.has(email) ? { onProject: true } : {}) });
      }
      if (live) setSearchPeople(out);
    })();
    return () => { live = false; };
  }, [people, rows, links]);

  // HEADS-DOWN AUTO-REPLY (N8, 2026-08-20) LIVES IN A PUMP NOW.
  //
  // EMAIL-F-16 (2026-09-05): "only runs while the Email tab is open, on
  // threads already loaded." The pass used to be an effect right here, over
  // this tab's `rows`, which meant the one courtesy that exists for the time
  // he is NOT looking at his email only ran while he was. It is
  // autoReplyPass.ts now, ticked from AppShell by AutoReplyPump.tsx, which
  // polls the inbox during a focus block, keys the block on the LOCAL day,
  // and holds a busy flag so two passes cannot answer the same VIP twice.
  // This tab keeps the switch (Settings, below) and nothing else.

  // N11 (2026-08-20): "what did I tell Wei about the invoice". Before a call
  // the question is never "show me the thread"; it is the sentence he wrote.
  //
  // It QUOTES him. The parser refuses any quote that is not verbatim in what
  // he actually sent, because a paraphrased commitment is how you walk into a
  // call wrong, and no match is a real answer rather than a failure to hide.
  const askWhatISaid = async () => {
    const question = search.trim();
    const list = g.apis("mail");
    if (!question || list.length === 0 || !ai.available || saidBusy) return;
    setSaidBusy(true);
    setSaid(null);
    try {
      // EMAIL-F-13 (2026-09-05): every mail account, not just the first. What
      // he told Wei is no less his sentence for having been sent from the
      // other address. The 8-thread ceiling holds: it is split between the
      // accounts rather than raised.
      // UP-MIND-21 (2026-09-05): the pass itself moved to saidWhat.ts, so
      // Chat can ask the same question from the box people already use. The
      // 8-thread ceiling still holds and is still SPLIT between accounts
      // rather than raised (EMAIL-F-13), and the bodies are still really
      // fetched (EMAIL-F-03) rather than mapped from metadata.
      const share = Math.max(1, Math.ceil(SENT_BODY_CAP / list.length));
      setSaid(await askSaid("", question, {
        search: async (query, cap) => {
          const per = await Promise.all(list.map(async ({ api }) => {
            const metas = await api.searchThreads(query, cap).catch(() => []);
            return fullThreadsFor(api, metas, cap);
          }));
          return per.flat();
        },
        complete: (messages, system) => ai.complete(messages as { role: "user" | "assistant"; content: string }[], system, { reads: ["email"] }),
        localDay: (d) => todayISO(d),
        clean: cleanBody,
        cap: share,
      }));
    } catch {
      setSaid([]);
    } finally {
      setSaidBusy(false);
    }
  };

  // EMAIL WINDOWS. A curtain, never a lock: one tap opens it anyway, with no
  // friction and no scolding.
  //
  // A peek used to last "this visit", where a visit meant this MOUNT, and a
  // tab switch unmounts the whole screen: he opened anyway, went to Today,
  // came back, and the door was shut again (Dave 2026-09-16). It lasts until
  // the curtain would lift on its own now, which is what a person means by
  // "I am working outside my windows right now". The habit still re-forms
  // at the next opening rather than being switched off.
  const [windows, setWindows] = useState(() => loadWindows());
  // The peek survives the unmount a tab switch causes (batching.ts).
  const [peeked, setPeeked] = useState(() => loadPeek());
  const openAnyway = () => {
    savePeek(peekUntil(windows, new Date()));
    setPeeked(true);
  };
  // THE THREAD'S ONE READING (2026-09-29). What the brief made of the open
  // thread: the summary, the state card, and the three readings the appointment
  // card and Reply Coverage stand on. It comes from ensureThreadBrief, the one
  // door openThread and startReply share, and a reading that lands after Dave
  // has opened another thread is ignored (activeThreadRef), so a slow answer
  // for the last thread can never draw over this one.
  //
  // The appointment itself (Dave 2026-09-16: "this should be EXTREMELY easy to
  // add to the Jarvis calendar ... It should take ACTION if I want it to") is
  // MeetingFinishCard's: read on opening, written only on the tap.
  const [threadBriefOf, setThreadBrief] = useState<{ id: string; brief: Brief } | null>(null);
  // Only ever the open thread's own: a reading set for another thread is not this one's.
  const threadBrief = thread && threadBriefOf?.id === thread.id ? threadBriefOf.brief : null;
  const activeThreadRef = useRef<string | null>(null);
  const [editWindows, setEditWindows] = useState(false);
  // E-14: the sheet's Save also carries the mirror choice; a change to
  // either is pushed to the profile so an opted-in device sees it next load.
  const [windowsMirror, setWindowsMirror] = useState(() => loadWindowsMirror());
  const applyWindows = (next: WindowSettings, mirror?: boolean) => {
    setWindows(next);
    saveWindows(next);
    if (mirror !== undefined) { setWindowsMirror(mirror); saveWindowsMirror(mirror); }
    setEditWindows(false);
    if (!next.on) { clearPeek(); setPeeked(false); }
    mirrorMail();
  };
  const curtained = windows.on && !peeked && !isOpenNow(windows, new Date());

  // S2-1 (2026-09-04): "A failed send destroys the message." Send used to
  // switch straight to the list and send on a bare setTimeout; a failure
  // twelve seconds later had nowhere to land -- setError fired at a screen
  // the user had already left, the draft existed only in React state, and
  // startCompose clears that state the moment a new message is opened. The
  // outbox module (outbox.ts) was written for exactly this, tested, and
  // never wired to anything but its HOLD_SECONDS constant. It is wired here.
  //
  // EMAIL-F-01 (2026-09-05): "Send and Schedule Send only leave while the
  // Email tab is open." The queue was React state here and the pump was an
  // effect here, and AppShell unmounts this component on every tab switch
  // (AppShell.tsx: `{active === "messages" && <MessagesFlow/>}`), so a held
  // send only left if he stayed on this tab for twelve seconds, and a
  // Schedule Send fired whenever Email was next opened after its moment.
  // todayOutbox.ts diagnosed this exact failure a day earlier and built a
  // second always-mounted pump for the Today card's sends; the original
  // queue kept the tab-local one. Now: outbox.ts is a module-level store,
  // MailOutboxPump (mounted once in AppShell, beside TodayOutboxPump) does
  // the sending through sendPump.ts, and this tab only SUBSCRIBES, for its
  // hold cards. Everything processSend used to read from this component's
  // closure (chaseDays, whether the thread was on Waiting On, the draft id,
  // the handoff name, the deck flag) rides on the queued item instead.
  const outbox = useOutbox();
  // Schedule Send popover on the compose screen: a handful of human slots
  // (sendSlots), never a raw date/time picker.
  const [showSchedule, setShowSchedule] = useState(false);

  // What this screen still owes once a message has ACTUALLY left: the sent
  // draft leaves the Drafts list, the ladder count refreshes, a handed-off
  // thread leaves the inbox rows and Waiting On reloads. The pump does the
  // Gmail side of each of those; this is the on-screen half, and it simply
  // does not run when the tab is not mounted, which is correct -- the next
  // mount loads fresh.
  useEffect(() => subscribeSent((item, sent) => {
    if (item.editingDraftId) {
      const id = item.editingDraftId;
      setDrafts((ds) => ds.filter((d) => d.id !== id));
    }
    if (item.nudge) setNudgeCounts(loadNudgeCounts());
    if (item.handoffTo) {
      const tid = item.threadId || sent.threadId;
      if (tid) setRows((rs) => rs.filter((r) => r.id !== tid));
      void loadWaiting();
    }
  }), []);

  // EMAIL-F-14 (2026-09-05): the way out of compose that does not throw the
  // message away. A body with anything in it is written to Gmail as a draft
  // (updated in place when he opened one from the Drafts list), and the
  // receipt only claims it after the write resolved; a failed save keeps him
  // in the composer with his words, because navigating away on a failure is
  // the bug this item is about.
  // E-26: the composer autosaves to this device on every change, debounced
  // a beat behind the keystroke. Local only; Gmail Drafts is still written
  // only by cancelCompose below (laws/email.test.ts, law 1).
  useEffect(() => {
    if (view !== "compose") return;
    const t = setTimeout(() => {
      saveLocalDraft(draftKey(editingDraftId), {
        to: draft.to, subject: draft.subject, body: draft.body,
        ...(draft.cc !== undefined ? { cc: draft.cc } : {}),
        ...(draft.threadId ? { threadId: draft.threadId } : {}),
        ...(draft.account ? { account: draft.account } : {}),
        ...(draft.inReplyTo ? { inReplyTo: draft.inReplyTo } : {}),
        ...(draft.sourceRevision ? { sourceRevision: draft.sourceRevision } : {}),
        ...(draft.overrides ? { overrides: draft.overrides } : {}),
      });
    }, 400);
    return () => clearTimeout(t);
  }, [view, editingDraftId, draft.to, draft.cc, draft.subject, draft.body, draft.threadId, draft.account, draft.inReplyTo, draft.sourceRevision, draft.overrides]);
  useEffect(() => { setLocalDrafts(loadLocalDrafts()); }, [view]);

  const closeCompose = () => setView(thread && !editingDraftId ? "detail" : "list");

  const cancelCompose = async () => {
    if (!draft.body.trim()) { clearLocalDraft(draftKey(editingDraftId)); closeCompose(); return; }
    const api = apiFor(draft.account);
    if (!api) { closeCompose(); return; }
    setSavingDraft(true);
    try {
      const raw = encodeEmail({
        to: draft.to, cc: draft.cc, subject: draft.subject, body: draft.body, inReplyTo: draft.inReplyTo,
      });
      if (editingDraftId) await api.updateDraft(editingDraftId, raw, draft.threadId);
      else await api.createDraft(raw, draft.threadId);
      setDraftsLoaded(false); // the list is stale now; it reloads on the next visit
      // E-26: Gmail holds it now; the local copy has done its job.
      clearLocalDraft(draftKey(editingDraftId));
      setEditingDraftId(null);
      closeCompose();
      say("Saved to Drafts");
    } catch {
      // The app's one write-failure sentence (shared/guard.ts), rendered as
      // the composer's own error line rather than as a toast: this screen
      // does not render toasts, and it has to STAY open with his words in it,
      // which is the whole point of the item.
      setError(WRITE_FAILED_MESSAGE);
    } finally {
      setSavingDraft(false);
    }
  };

  // Queues the current compose, held for the standard window, and returns to
  // the list where its hold banner lives. `scheduledAt` overrides the hold
  // with a chosen future moment (Schedule Send).
  const send = (scheduledAt?: number) => {
    if (!draft.to.trim()) { setError("Add a recipient"); return; }
    setError(null);
    const item: OutboxItem = {
      id: newTrackId(),
      account: draft.account,
      to: draft.to.trim(),
      cc: draft.cc?.trim() || undefined,
      subject: draft.subject,
      body: draft.body,
      ...(draft.html ? { html: draft.html } : {}),
      inReplyTo: draft.inReplyTo,
      threadId: draft.threadId,
      fromDeck: draft.fromDeck,
      attachment: draft.attachment,
      ...(draft.fromDeck && draft.modelBody ? { modelBody: draft.modelBody } : {}),
      trackId: newTrackId(),
      dueMs: scheduledAt ?? holdUntil(Date.now()),
      scheduled: scheduledAt !== undefined,
      state: "held",
      handoffTo: draft.handoffTo,
      editingDraftId: editingDraftId ?? undefined,
      chaseDays: draft.threadId ? chaseDays : 0,
      // The ladder climbs on what was actually SENT (escalate.ts's law), and
      // "was this a nudge" is decided by the thread being on Waiting On at
      // the moment he sent, not twelve seconds later.
      nudge: !!draft.threadId && waiting.some((w) => w.threadId === draft.threadId),
      // UP-MIND-16 (2026-09-05): who it is going to, when they are in
      // Contacts. Resolved here because the pump runs with no component
      // above it and cannot look one up. The first address only: a send to
      // five people is not a fact about any one of them.
      ...(personIdFor(draft.to.split(",")[0]?.trim()) ? { personId: personIdFor(draft.to.split(",")[0]?.trim())! } : {}),
    };
    enqueueOutbox(item);
    // A sent mail changes who owes whom, so the two passes that answer that
    // stop being fresh (2026-09-16).
    for (const { email } of g.apis("mail")) invalidateReads(scopeOf(email), ["waiting", "sweep"]);
    clearLocalDraft(draftKey(editingDraftId)); // E-26: queued, so the safety copy goes
    setView("list");
  };

  // S2-2: the same queue, for DeckFlow's Send & Next. No draft, no view
  // change -- the Sweep advances the card itself the moment it calls this;
  // only the mail's actual departure is held.
  const queueDeckSend = (input: { to: string; subject: string; body: string; inReplyTo?: string; threadId?: string; account?: string }) => {
    enqueueOutbox({
      id: newTrackId(),
      account: input.account,
      to: input.to,
      subject: input.subject,
      body: input.body,
      inReplyTo: input.inReplyTo,
      threadId: input.threadId,
      fromDeck: true,
      deckVerbatim: true,
      ...(personIdFor(input.to) ? { personId: personIdFor(input.to)! } : {}),
      trackId: newTrackId(),
      dueMs: holdUntil(Date.now()),
      scheduled: false,
      state: "held",
    });
  };

  // Undo (still held) and Edit (already failed) are the same move: pull the
  // message back out of the outbox and into the composer exactly as it was
  // queued, not whatever `draft` currently holds (a later compose may have
  // overwritten it by now).
  const pullBackToCompose = (id: string) => {
    const item = outbox.find((o) => o.id === id);
    if (!item) return;
    removeFromOutbox(id);
    beginCompose({
      to: item.to, cc: item.cc, subject: item.subject, body: item.body, inReplyTo: item.inReplyTo,
      threadId: item.threadId, fromDeck: item.fromDeck, account: item.account, handoffTo: item.handoffTo,
      attachment: item.attachment, modelBody: item.modelBody,
    });
    setEditingDraftId(item.editingDraftId ?? null);
    if (item.chaseDays !== undefined) setChaseDays(item.chaseDays);
    setView("compose");
  };

  // Send Now: skip the rest of the hold. Retry: a failed item goes straight
  // back to held, due immediately, so the pump picks it up on its next tick.
  const sendNowFor = (id: string) => patchOutbox(id, { dueMs: Date.now() });
  const retrySend = (id: string) => patchOutbox(id, { state: "held", dueMs: Date.now(), error: undefined });
  // EMAIL-F-05 (2026-09-05): Discard, for a failed or interrupted send he
  // has checked on and does not want to send again. Reversible without a
  // confirm: the card goes and the toast's Undo puts it back exactly as it
  // was, failed, with its words intact.
  const discardSend = (id: string) => {
    const item = outbox.find((o) => o.id === id);
    if (!item) return;
    removeFromOutbox(id);
    say("Discarded", { label: "Undo", run: () => enqueueOutbox(item) });
  };

  // UP-MIND-12 (2026-09-05): `focusMsgId` is the message an evidence chip
  // pointed at. The thread opens scrolled to it and marks it, so "show me
  // where that came from" lands on the sentence rather than on the thread.
  const openThread = async (id: string, focusMsgId?: string, opts?: { fromLedger?: boolean }) => {
    const api = apiFor(accountOfThread(id));
    if (!api) return;
    setFocusMsg(focusMsgId ?? null);
    // UP-MIND-19: the state card is the landing view only when the ledger
    // sent us here. Set on EVERY open, so a thread opened from the list
    // afterwards folds again rather than inheriting the last visit.
    setFromLedger(!!opts?.fromLedger);
    // A new thread gets a fresh attachment offer; the last one's dismissal
    // must not silence this one.
    setAttachDone(false);
    setSummary(null);
    setReplies(DEFAULT_ANSWERS);
    // A new thread, a fresh reading. Set on EVERY open so the last thread's
    // appointment and checklist cannot be read as this one's.
    setThreadBrief(null);
    activeThreadRef.current = id;
    try {
      const full = mapThreadFull(await api.getThread(id));
      if (full.messages.length === 0) return;
      setThread(full);
      setView("detail");
      // E-32: what this thread already produced, for the Linked head.
      setThreadTasks([]);
      if (tasks) void tasks.listTasks().then((ts) => setThreadTasks(ts.filter((t) => t.data.fromThread === id))).catch(() => {});
      // Remember who CAN be unsubscribed from, for the batch sweep. Read off
      // a thread already fetched; the sweep never triggers a fetch of its own.
      const um = full.messages[full.messages.length - 1];
      if (um?.fromEmail) {
        const u = parseUnsub(um.listUnsubscribe);
        if (u) setUnsubbable((prev) => (prev[um.fromEmail.toLowerCase()] ? prev : { ...prev, [um.fromEmail.toLowerCase()]: u }));
      }
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, unread: false } : r)));
      // Deliberately unreported. Nothing on screen claims the thread was
      // marked read, so a failure here costs a bold row and nothing else.
      // Routed through settleAll so the choice is visible rather than an
      // empty catch that reads like every other one that WAS a bug.
      void settleAll([id], () => api.modifyThread(id, [], ["UNREAD"]));
      // ONE reading of the thread: the summary, the replies, the state card, the
      // appointments and what is being asked, from one call cached against the
      // account and the latest message id (threadBrief.ts). Reply asks for the
      // same reading and joins it, so the thread is never read twice.
      const account = accountOfThread(id) ?? "";
      const scope = scopeOf(account);
      const lastId = revisionOf(full.messages, id);
      // A v3 summary still paints at once; the reading below upgrades it.
      const shown = briefFor(lastId, loadBriefs(), scope);
      if (shown) {
        setThreadBrief({ id, brief: shown });
        setSummary(shown.summary || null);
        if (shown.replies.length) setReplies(shown.replies);
      }
      if (ai.available) {
        const r = await ensureThreadBrief({
          ai, scope, threadId: id, subject: full.subject, messages: full.messages, selfEmails: selfEmailsFor(account),
        });
        // Dave has opened something else since: this answer is not for the screen.
        if (activeThreadRef.current !== id) return;
        if (r.brief) {
          setThreadBrief({ id, brief: r.brief });
          setSummary(r.brief.summary || null);
          if (r.brief.replies.length) setReplies(r.brief.replies);
        }
      }
    } catch (e) {
      setError(humanError(e, "Could not open conversation"));
    }
  };

  // Attachments open in a new tab (or download when the browser can't render
  // the type). Bytes travel Gmail -> this device only, nothing is uploaded.
  // Fetch a .ics and read it. Separate from openAttachment because that one
  // hands the bytes to the browser to download; this one keeps them.
  const readIcsAttachment = async (messageId: string, attachmentId?: string) => {
    if (!attachmentId) return null;
    const api = apiFor(thread ? accountOfThread(thread.id) : undefined);
    if (!api) return null;
    try {
      const { data } = await api.getAttachment(messageId, attachmentId);
      const bytes = b64urlDecodeBytes(data);
      if (bytes.length === 0) return null;
      return readIcs(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  };

  const openAttachment = async (messageId: string, attachmentId: string, filename: string, mime: string) => {
    const api = apiFor(thread ? accountOfThread(thread.id) : undefined);
    if (!api) return;
    try {
      const { data } = await api.getAttachment(messageId, attachmentId);
      const bytes = b64urlDecodeBytes(data);
      if (bytes.length === 0) throw new Error("empty");
      const url = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: mime }));
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError("Couldn't fetch " + filename);
    }
  };

  // Detail-view archive rides the list row's path (2026-08-09): the same
  // gesture used to teach two contracts, toast+Undo from the list and dead
  // silence from the open thread.
  //
  // EMAIL-F-09 (2026-09-05): "Detail-view Archive is a silent no-op for any
  // thread not in the loaded inbox list." It looked the row up in `rows`
  // only; search hits live in `results` (most are older than the 30 loaded
  // inbox threads), and a thread opened from a What Did I Say hit or the
  // curtain's VIP list after a reload has no row anywhere. Tapping Archive
  // popped back to the list with no toast, no Undo, and the thread still in
  // the inbox. Now: `results` is searched too, and failing both, a minimal
  // ThreadRow is built from the open thread itself (Trash already worked
  // without a row; Archive now does the same work through the same path).
  const archiveThread = (id: string) => {
    const row = rows.find((r) => r.id === id)
      ?? results?.find((r) => r.id === id)
      ?? (thread && thread.id === id ? rowFromThread(thread) : undefined);
    setView("list");
    if (row) archiveRow(row);
  };

  // The least a ThreadRow needs for archiveRow to do its job: the id, who it
  // was from (the toss offer is per sender), when, and which account it lives
  // in. Everything else is display bookkeeping the list never gets to show
  // for a row it does not hold.
  const rowFromThread = (t: ThreadFull): ThreadRow => {
    const last = t.messages[t.messages.length - 1];
    return {
      id: t.id,
      from: last?.from ?? "",
      fromEmail: last?.fromEmail ?? "",
      subject: t.subject,
      snippet: last?.snippet ?? "",
      unread: false,
      inInbox: true,
      dateMs: last?.dateMs ?? 0,
      count: t.messages.length,
      lastMsgId: last?.id ?? t.id,
      account: accountOfThread(t.id),
    };
  };

  // How many loaded threads share this sender. Only offered when it is more
  // than the one you are looking at, otherwise it is just Archive with extra
  // words.
  const sweepCount = (fromEmail: string) =>
    rows.filter((r) => r.fromEmail.toLowerCase() === fromEmail.toLowerCase()).length;

  const sweepSender = async (fromEmail: string) => {
    const hit = rows.filter((r) => r.fromEmail.toLowerCase() === fromEmail.toLowerCase());
    if (hit.length === 0) return;
    setRows((rs) => rs.filter((r) => r.fromEmail.toLowerCase() !== fromEmail.toLowerCase()));
    setView("list");
    // COUNTED, NOT ASSUMED (2026-08-25). This printed hit.length archived
    // while every failure went into an empty catch, so a sender whose sweep
    // half-failed reported a clean number and the rest came back on the next
    // load. The rows that did not move go back in the list where they were.
    const { ok, failed } = await settleAll(hit, (r) => apiFor(r.account)?.modifyThread(r.id, [], ["INBOX"]));
    // One act per thread that actually moved (handoff item 1). Counted from
    // `ok`, never from the attempt: the log records what happened.
    for (let i = 0; i < ok.length; i++) emit({ type: "email.handled", props: { kind: "sweep" } });
    if (failed.length) setRows((rs) => [...failed, ...rs.filter((x) => !failed.some((f) => f.id === x.id))].sort((a, b) => b.dateMs - a.dateMs));
    say(settleLine(ok.length, failed.length, ARCHIVE_WORDS), ok.length ? {
      label: "Undo",
      run: () => {
        void (async () => {
          setRows((rs) => [...ok, ...rs].sort((a, b) => b.dateMs - a.dateMs));
          const back = await settleAll(ok, (r) => apiFor(r.account)?.modifyThread(r.id, ["INBOX"], []));
          if (back.failed.length) say(settleLine(back.ok.length, back.failed.length, RESTORE_WORDS));
        })();
      },
    } : undefined);
  };

  // Unsubscribe using the sender's own header. mailto is sent (on this tap);
  // an http endpoint is opened, because only the sender's page can finish it.
  // The receipt never claims success: some senders ignore it.
  const doUnsub = async (t: ThreadFull) => {
    const m = lastMsg(t);
    const u = parseUnsub(m.listUnsubscribe);
    if (!u) return;
    // The receipt was careful not to claim the sender would comply, and then
    // claimed the REQUEST was made whether or not it was (2026-08-25): the
    // send failure went into an empty catch and window.open's null was never
    // read. Both are now the thing the receipt is about.
    // 2026-10-04: and this was a hand-rolled copy of requestUnsub, so it had
    // drifted from it twice. Its window.open carried "noopener", which makes
    // window.open return null, so an opened page read as a blocked tab; and it
    // never wrote the record, so a sender asked from the thread was not under
    // Asked to Stop and was offered to the sweep again. It asks through the
    // shared path now, called before any await so an http link still opens
    // inside the tap.
    const sent = await requestUnsub(u, accountOfThread(t.id), m.fromEmail);
    if (!sent) {
      say(u.kind === "mailto" ? "Couldn't Send It · Nothing Was Asked" : "Your Browser Blocked That Tab · Nothing Was Asked");
      return;
    }
    setView("list");
    // A page opened is not an ask sent (unsubscribeAction.ts records it as
    // opened), so only a mailto says "Asked".
    say(u.kind === "mailto" ? unsubLine(m.from) : "Opened Unsubscribe Page · Finish It There");
  };

  // N9: one sender's unsubscribe, without opening their mail. Same two forms
  // and the same honesty as doUnsub: mailto is sent, https is OPENED, because
  // without List-Unsubscribe-Post a URL may be a page needing a click and
  // pretending otherwise is a false receipt.
  // Returns whether the ASK actually left the building. It used to return
  // nothing and swallow both failures (2026-08-25), which let the sweep above
  // count an unsubscribe that never happened.
  //
  // The https branch is the interesting one: a sweep opens these in a loop
  // from a single tap, and every browser blocks all but the first popup.
  // window.open returns null when it is blocked, so that is the check. There
  // is no way to make the second tab open, and the honest move is to say so
  // rather than to report three asks and send one.
  // UP-MIND-17 (2026-09-05): THE COUNT IS THE ACCOUNT, not the first page.
  // Clean Out used to speak for whatever thirty threads happened to be
  // loaded, and then, once it walked Gmail's cursor, for whatever six pages
  // that got it (about 180 threads), which is still not the account.
  //
  // 2026-09-29: it now walks the cursor until it RUNS OUT (loadFullInboxIndex),
  // reading metadata only, asking the model nothing, with progress, Stop and a
  // Resume that continues from where it got to. It calls the inbox complete
  // only when the cursor ran out and what changed during the walk was
  // reconciled; until then the screen says it is still checking and shows no
  // sender inventory, because a partial one would read as the whole.
  const [scan, setScan] = useState<{ status: "idle" | "running" | "partial" | "failed" | "complete"; loaded: number; at: number }>({ status: "idle", loaded: 0, at: 0 });
  const scanCtl = useRef<AbortController | null>(null);
  const runScan = async (force = false) => {
    if (scanCtl.current) return;
    const list = g.apis("mail");
    if (list.length === 0) return;
    // A complete scan a moment ago is still the answer.
    if (!force && scan.status === "complete" && Date.now() - scan.at < FRESH_MS.threads) return;
    const ctl = new AbortController();
    scanCtl.current = ctl;
    const seen: Record<string, number> = {};
    setScan({ status: "running", loaded: 0, at: 0 });
    try {
      const results = await Promise.all(list.map(async ({ email, api }) => ({
        email,
        r: await loadFullInboxIndex(scopeOf(email), api, {
          signal: ctl.signal,
          onProgress: (p) => { seen[email] = p.loaded; setScan((s) => ({ ...s, loaded: Object.values(seen).reduce((n, v) => n + v, 0) })); },
        }),
      })));
      const complete = results.every((x) => x.r.complete);
      const scanned = results.flatMap((x) => x.r.rows);
      serverRows.current = true;
      setRows((cur) => {
        // A finished account's rows ARE its inbox: they replace what was
        // there. An unfinished one only adds what it found.
        const done = new Set(results.filter((x) => x.r.complete).map((x) => x.email));
        const kept = cur.filter((r) => !(r.account && done.has(r.account)));
        const have = new Set(kept.map(rowKey));
        return [...kept, ...scanned.filter((r) => !have.has(rowKey(r)))].sort((a, b) => b.dateMs - a.dateMs);
      });
      if (complete) setAtEnd(true);
      setScan({
        status: complete ? "complete" : ctl.signal.aborted || results.every((x) => x.r.ok) ? "partial" : "failed",
        loaded: scanned.length, at: Date.now(),
      });
    } catch {
      setScan((s) => ({ ...s, status: "failed" }));
    } finally {
      scanCtl.current = null;
    }
  };

  // Extracted to unsubscribeAction.ts (2026-09-29) so Today's Unsubscribe
  // button asks in exactly the same way. The tab keeps its own list in state.
  const requestUnsub = async (u: Unsub, account?: string, sender?: string): Promise<boolean> => {
    const { sent } = await requestUnsubscribe(u, account, sender, {
      apiFor,
      open: openExternal,
      record: (r) => setUnsubs(recordUnsub(r)),
      emit: (kind) => emit({ type: "action", props: { name: "email.unsubscribe", kind } }),
      today: todayISO,
    });
    return sent;
  };

  // Which of the binned senders published a machine-readable way to stop.
  // Read off the threads already in hand: no extra fetches for an offer.
  useEffect(() => {
    if (rows.length === 0) return;
    const names: Record<string, string> = {};
    for (const r of rows) if (r.fromEmail) names[r.fromEmail.toLowerCase()] = r.from;
    // 2026-10-05: reads the unsubs STATE, not storage, and reruns on it. The
    // thread's Unsubscribe writes the record through setUnsubs and changes
    // neither rows nor unsubbable, so a sender just asked stayed in the card
    // and Yes asked them a second time.
    const cands = sweepCandidates(loadTossed(), askedSenders(unsubs), names, Object.keys(unsubbable));
    setSweep(cands);
  }, [rows, unsubbable, unsubs]);

  // Archive from the list. Same effect as the detail-view archive, without
  // making him open something he already knows he is done with.
  // Every reversible action goes through here so the offer to undo is never
  // forgotten on one path and present on another.
  // EMAIL-F-21 (2026-09-05): "A stale Undo button can attach itself to an
  // unrelated toast." The toast was two pieces of state and only this
  // function set both, so the eight callers that reached for setToast
  // directly (a sweep receipt, "Sent", a commitment catch) left `undo`
  // pointing at whatever was archived six seconds ago, and the new toast grew
  // a button that un-archived it. Every toast on this screen comes through
  // here now, and the timer is held so one toast cannot clear the next one
  // early either: one toast, one timer, one undo.
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 2026-09-12: and released with the screen. A toast timer that outlived the
  // page called setState six seconds after unmount; on CI the test environment
  // had been torn down by then too, and the whole suite went red on "window
  // is not defined" from a timer nobody was waiting for.
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  const say = (msg: string, undoable?: { label: string; run: () => void }, ms = 6000) => {
    setToast(msg);
    setUndo(undoable ?? null);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => { setToast(null); setUndo(null); }, ms);
  };
  // E-30: the one receipt every guarded path prints. Open Task rides the
  // toast's action slot when the shell gave us somewhere to go.
  const sayAlreadyTask = (dup: TaskItem) => {
    say("Already a Task \u00b7 " + taskTitleOf(dup), onOpenTask ? { label: "Open Task", run: () => onOpenTask(dup.id) } : undefined);
  };

  // THE ONE RECEIPT FOR A BILL FILED FROM MAIL. Where it went (Money), what
  // it was, and the one tap that goes with it: Undo for a new bill, Update
  // for a thread whose bill is already in Money at another amount or date.
  const sayFiled = (f: FiledBill, ms?: number) => {
    const n = noteFor(f, moneyLedger!);
    const a = n.action;
    say(n.message, a ? { label: a.label, run: () => { void a.run().then((m) => say(m), () => say("Couldn't Save It · Nothing Was Changed")); } } : undefined, ms ?? (a?.label === "Update" ? 12000 : undefined));
  };

  // E-28: Later from a Needs You row. The sheet asks when; the task is made
  // exactly as the Sweep's Later makes it (fromThread, no archive), guarded
  // by E-30, and Tonight also snoozes the thread's Today notices until the
  // evening so it visibly comes back.
  const [laterFor, setLaterFor] = useState<ThreadRow | null>(null);
  const laterRow = async (r: ThreadRow, pick: LaterPick) => {
    setLaterFor(null);
    if (!tasks) { say("Tasks Aren't Available Right Now"); return; }
    try {
      const dup = await findTaskForThread(tasks, r.id);
      if (dup) { sayAlreadyTask(dup); return; }
      const id = await tasks.createTask(laterTaskTitle(displayName(r.from), r.subject), {
        due: pick.due,
        fromThread: r.id,
        source: madeBy("email", r.id),
        ...(personIdFor(r.fromEmail) ? { personId: personIdFor(r.fromEmail)! } : {}),
      });
      if (!id) { say("Couldn't Save It \u00b7 Nothing Lost"); return; }
      if (pick.when === "tonight") {
        const today = todayISO();
        snoozeNotice("reply:" + r.id, TONIGHT_HHMM, today);
        snoozeNotice("deadline:" + r.id, TONIGHT_HHMM, today);
        say("Saved for Tonight \u00b7 Back on Today at 6 PM");
      } else if (pick.when === "tomorrow") {
        say("Saved for Tomorrow");
      } else {
        say("Saved for " + dayPhrase(pick.due, todayISO()));
      }
    } catch (e) {
      say(humanError(e, "Couldn't Save It \u00b7 Nothing Lost"));
    }
  };

  // 11C: BULK DELETE, and now ONE PATH TO TRASH for every delete in this tab
  // (2026-09-29): the row swipe, the thread's Delete, the fold's selection and
  // Clean Out all come through moveToTrash. Trash, never the permanent-delete
  // endpoint (the standing law, and Clean Out is where it matters most): label
  // changes through Gmail's batchModify, recoverable for 30 days, one Undo.
  //
  // What that path guarantees, each one a thing the old per-thread loop got wrong:
  //   - an account it cannot write through is REFUSED by name, never quietly
  //     sent through another (the old `apiFor(x)?.trashThread` resolved to
  //     nothing and the count called it a success);
  //   - rows leave the list only for what Gmail CONFIRMED, and come back for
  //     the rest, so the list, the cache and Today agree with Gmail;
  //   - a batch that includes mail that may need him is asked about ONCE, not
  //     per chunk, and a single explicit delete is one tap with an Undo;
  //   - a selection survives a failed preflight, and only what moved is cleared.
  const ensureMail: EnsureApi = async (account) => {
    const r = await g.ensureGoogleSession(account, { forMutation: true });
    return r.ok ? { ok: true, api: r.api } : { ok: false, message: r.message, code: r.code, retryable: r.retryable };
  };
  const rowKey = (r: { id: string; account?: string }) => (r.account ?? "") + "\u001f" + r.id;
  // A row read moments ago is trusted without a re-read; anything older is read.
  const rowTrusted = (r: ThreadRow) => {
    if (!r.account) return false;
    const c = loadAccount(scopeOf(r.account));
    return !!c && Date.now() - c.checkedAt < FRESH_MS.threads;
  };
  // Mail that may need him: judged needs-you, never analysed (an unknown is
  // not safe), or a VIP.
  const mayNeedYou = (r: ThreadRow) => {
    const t = effTriage[r.id];
    return !t || t.fallback === true || t.bucket === "needs_you" || isVip(r.fromEmail, vips);
  };
  const [trashAsk, setTrashAsk] = useState<{ plan: TrashPlan; chosen: ThreadRow[]; after?: (moved: ThreadRow[]) => void; copy: NonNullable<ReturnType<typeof confirmCopy>> } | null>(null);
  const [trashing, setTrashing] = useState(false);
  const trashBusy = useRef(false);

  const runTrash = async (plan: TrashPlan, chosen: ThreadRow[], after?: (moved: ThreadRow[]) => void) => {
    trashBusy.current = true;
    setTrashing(true);
    try {
      const sent = new Set(plan.accounts.flatMap((a) => a.threads.map((t) => rowKey({ id: t.threadId, account: a.account }))));
      const sentRows = chosen.filter((r) => sent.has(rowKey(r)));
      // Hidden at once, for exactly what is about to be sent. Whatever Gmail
      // does not confirm comes back below.
      setRows((rs) => rs.filter((x) => !sent.has(rowKey(x))));
      setResults((rs) => (rs ? rs.filter((x) => !sent.has(rowKey(x))) : rs));
      setView("list");
      const res = await trashSelection(plan, { ensure: ensureMail });
      const moved = new Set(res.outcomes.filter((o) => o.status === "trashed").map((o) => rowKey({ id: o.threadId, account: o.account })));
      const movedRows = sentRows.filter((r) => moved.has(rowKey(r)));
      const back = sentRows.filter((r) => !moved.has(rowKey(r)));
      if (back.length) {
        setRows((rs) => [...back, ...rs.filter((x) => !back.some((b) => rowKey(b) === rowKey(x)))].sort((a, b) => b.dateMs - a.dateMs));
      }
      // What was read about the inbox is no longer good for the accounts that changed.
      for (const a of new Set(movedRows.map((r) => r.account))) if (a) invalidateReads(scopeOf(a), ["waiting", "sweep"]);
      // EMAIL-F-07: a trashed thread is dealt with, so Waiting On stops counting it.
      const wasWaiting = movedRows.filter((r) => letGoIfWaiting(r.id));
      // EMAIL-F-18: a purge that emptied the page pulls the next one in.
      refillIfEmptied(rows.filter((r) => !sent.has(rowKey(r))).length + back.length);
      say(receiptLine(res), movedRows.length ? {
        label: "Undo",
        run: () => void (async () => {
          setRows((rs) => [...movedRows, ...rs.filter((x) => !moved.has(rowKey(x)))].sort((a, b) => b.dateMs - a.dateMs));
          for (const r of wasWaiting) undoLetGoFor(r.id);
          const u = await undoTrashSelection(res, { ensure: ensureMail });
          if (u.failed.length) {
            // Only what really came back stays in the list.
            const stuck = new Set(u.failed);
            setRows((rs) => rs.filter((x) => !(moved.has(rowKey(x)) && stuck.has(x.id))));
            say(u.message ?? "Couldn't Put It All Back \u00b7 What's Left Is in Your Trash");
          }
        })(),
      } : undefined, 8000);
      after?.(movedRows);
    } finally {
      trashBusy.current = false;
      setTrashing(false);
    }
  };

  /**
   * Moves conversations to Trash. `confirm` asks once, for the whole batch,
   * only when it holds mail that may need him. Returns whether it went ahead
   * (false: nothing moved yet, because it was refused, is waiting on the
   * person's answer, or there was nothing to move).
   */
  const moveToTrash = async (chosen: ThreadRow[], opts: { confirm: boolean; after?: (moved: ThreadRow[]) => void }): Promise<boolean> => {
    if (chosen.length === 0 || trashBusy.current) return false;
    trashBusy.current = true;
    setTrashing(true);
    let handedOn = false;
    try {
      const plan = await buildTrashPlan(chosen, { ensure: ensureMail, trusted: rowTrusted });
      if (plan.conversations === 0) {
        // Refused by name, or nothing left to do. The selection stays as it was.
        if (plan.blocked.length) say(plan.blocked[0]!.message);
        else { say("Already Gone \u00b7 Nothing to Move"); void loadThreads(undefined, true); }
        return false;
      }
      const inPlan = new Set(plan.accounts.flatMap((a) => a.threads.map((t) => rowKey({ id: t.threadId, account: a.account }))));
      const risky = chosen.filter((r) => inPlan.has(rowKey(r)) && (mayNeedYou(r) || plan.changed.includes(r.id))).length;
      const copy = opts.confirm ? confirmCopy(plan.conversations, risky) : null;
      if (copy) {
        trashBusy.current = false;
        setTrashing(false);
        setTrashAsk({ plan, chosen, copy, ...(opts.after ? { after: opts.after } : {}) });
        return false;
      }
      handedOn = true;
      await runTrash(plan, chosen, opts.after);
      return true;
    } catch (e) {
      say(humanError(e, "Couldn't Move It \u00b7 Nothing Changed"));
      return false;
    } finally {
      if (!handedOn && !trashAsk) { trashBusy.current = false; setTrashing(false); }
    }
  };

  // The one confirmation, whole batch, never per chunk.
  const trashSheet = trashAsk ? (
    <RowActionSheet
      title={trashAsk.copy.title}
      actions={[{ label: trashAsk.copy.confirm, destructive: true, onPick: () => { const a = trashAsk; setTrashAsk(null); void runTrash(a.plan, a.chosen, a.after); } }]}
      onCancel={() => setTrashAsk(null)}
    />
  ) : null;

  const deleteThreads = (chosen: ThreadRow[], after?: (moved: ThreadRow[]) => void) => moveToTrash(chosen, { confirm: true, ...(after ? { after } : {}) });

  // The selection is keyed by account AND thread id: a thread id means nothing
  // without its mailbox.
  const deletePicked = async (all: ThreadRow[]) => {
    const chosen = all.filter((r) => picked?.has(rowKey(r)));
    await deleteThreads(chosen, (moved) => {
      // Only what moved leaves the selection; a refused or failed one stays picked.
      const gone = new Set(moved.map(rowKey));
      setPicked((cur) => (cur === null ? cur : new Set([...cur].filter((k) => !gone.has(k)))));
    });
  };

  // E10: archive every picked row in one move, one Undo for the lot. Same
  // optimistic shape as archiveRow; a failed write un-hides its own row.
  const archivePicked = async (all: ThreadRow[]) => {
    const chosen = all.filter((r) => picked?.has(rowKey(r)));
    setPicked(null);
    if (!chosen.length) return;
    const ids = new Set(chosen.map((r) => r.id));
    setRows((rs) => rs.filter((x) => !ids.has(x.id)));
    // COUNTED, LIKE EVERY OTHER BATCH (2026-08-25). This still looped with a
    // per-row catch that put the row back and told nobody, then reported
    // chosen.length regardless.
    const { failed } = await settleAll(chosen, (r) => apiFor(r.account)?.modifyThread(r.id, [], ["INBOX"]));
    if (failed.length) setRows((rs) => [...failed, ...rs.filter((x) => !failed.some((f) => f.id === x.id))].sort((a, b) => b.dateMs - a.dateMs));
    // EMAIL-F-18: a batch archive that emptied the page pulls the next one in.
    refillIfEmptied(rows.filter((r) => !ids.has(r.id)).length + failed.length);
    countCleared(chosen.length - failed.length);
    say(lineCase(settleLine(chosen.length - failed.length, failed.length, ARCHIVE_WORDS)), {
      label: "Undo",
      // AN UNDO THAT DOES NOT UNDO IS THE WORST ONE (2026-08-25): the rows
      // come back in the list, the mail stays archived in Gmail, and the next
      // load quietly takes them away again.
      run: () => void (async () => {
        setRows((rs) => [...chosen, ...rs.filter((x) => !ids.has(x.id))].sort((a, b) => b.dateMs - a.dateMs));
        const { failed } = await settleAll(chosen, (r) => apiFor(r.account)?.modifyThread(r.id, ["INBOX"], []));
        if (failed.length) say(settleLine(chosen.length - failed.length, failed.length, RESTORE_WORDS));
      })(),
    });
  };

  const archiveRow = (r: ThreadRow) => {
    // THE BRAIN IS LISTENING NOW (handoff item 1, 2026-09-04). Email did the
    // most daily work in the app and emitted the least meaning, so a month of
    // it taught the Brain nothing. One typed act, no free text: an hour and a
    // day, which is all the email_window band reads.
    emit({ type: "email.handled", props: { kind: "archive" } });
    setToss(tossOffer(recordToss(r.fromEmail, r.unread)));
    setRows((rs) => rs.filter((x) => x.id !== r.id));
    setResults((rs) => (rs ? rs.filter((x) => x.id !== r.id) : rs));
    // EMAIL-F-07: archived is dealt with, so Waiting On stops counting too.
    const wasWaiting = letGoIfWaiting(r.id);
    // A failed write un-hides the row and says so (2026-08-09): pretending it
    // worked meant the "archived" mail quietly reappeared on the next load.
    apiFor(r.account)?.modifyThread(r.id, [], ["INBOX"]).catch(() => {
      setRows((rs) => [r, ...rs.filter((x) => x.id !== r.id)].sort((a, b) => b.dateMs - a.dateMs));
      if (wasWaiting) undoLetGoFor(r.id);
      say("Couldn't Archive · Still in Inbox");
    });
    say("Archived", { label: "Undo", run: () => void (async () => {
      setRows((rs) => [r, ...rs.filter((x) => x.id !== r.id)].sort((a, b) => b.dateMs - a.dateMs));
      if (wasWaiting) undoLetGoFor(r.id);
      const { failed } = await settleAll([r], (x) => apiFor(x.account)?.modifyThread(x.id, ["INBOX"], []));
      if (failed.length) say("Couldn't Put It Back · Still Archived in Gmail");
    })() });
  };

  // Delete goes to Gmail's Trash, recoverable for 30 days. The permanent
  // delete endpoint is never called from this app. One explicit delete is one
  // tap with an Undo, and goes through the same path as a batch (no
  // confirmation: a single deliberate act is not a batch).
  const trashThread = async (id: string, account?: string) => {
    const acct = account ?? accountOfThread(id);
    const row = rows.find((r) => r.id === id && (!acct || r.account === acct))
      ?? { id, from: "", fromEmail: "", subject: "", snippet: "", unread: false, inInbox: true, dateMs: 0, count: 2, lastMsgId: "", ...(acct ? { account: acct } : {}) };
    await moveToTrash([row], { confirm: false });
  };

  const archiveAllNoise = async (noise: ThreadRow[], manual = true) => {
    if (noise.length === 0) return;
    const ids = new Set(noise.map((r) => r.id));
    setRows((rs) => rs.filter((r) => !ids.has(r.id)));
    setNoiseOpen(false);
    let counts;
    for (const r of noise) counts = recordToss(r.fromEmail, r.unread);
    if (counts) setToss(tossOffer(counts));
    // THE NUMBER THIS FEEDS IS CALLED "COUNTED, NEVER ESTIMATED" (2026-08-25).
    // It was an estimate: every write's failure went into an empty catch and
    // the receipt printed noise.length. This one runs UNATTENDED from the
    // auto-clear effect, so nobody was watching the inbox it did not clear.
    const { ok, failed } = await settleAll(noise, (r) => apiFor(r.account)?.modifyThread(r.id, [], ["INBOX"]));
    if (failed.length) setRows((rs) => [...failed, ...rs.filter((x) => !ids.has(x.id) || !failed.some((f) => f.id === x.id))].sort((a, b) => b.dateMs - a.dateMs));
    // E12: an auto-clear the user did not ask for is not something the user
    // cleared, so only the manual sweep counts toward today's number.
    if (manual && ok.length) countCleared(ok.length);
    const what = lineCase(settleLine(ok.length, failed.length, ARCHIVE_WORDS));
    // Undo (2026-08-09): this was the one archive without it, and it is the
    // one that takes the most at once, including when the opt-in auto-clear
    // runs it unattended.
    say(manual || !ok.length ? what : what + " · " + noiseLine(ok), ok.length ? {
      label: "Undo",
      run: () => {
        void (async () => {
          setRows((rs) => [...ok, ...rs].sort((a, b) => b.dateMs - a.dateMs));
          const back = await settleAll(ok, (r) => apiFor(r.account)?.modifyThread(r.id, ["INBOX"], []));
          if (back.failed.length) say(settleLine(back.ok.length, back.failed.length, RESTORE_WORDS));
        })();
      },
    } : undefined, manual ? 6000 : 8000);
    if (manual && !autoNoise) setAutoOffer(true);
  };

  const enableAutoNoise = () => {
    try { localStorage.setItem(AUTONOISE_KEY, "1"); } catch { /* stays manual */ }
    setAutoNoise(true);
    setAutoOffer(false);
  };

  // Auto-clear noise (opt-in): runs once per triage result. The receipt names
  // what was archived, so nothing is ever silently hidden.
  const autoRan = useRef(false);
  useEffect(() => {
    // Push 15 (auto-file, folded into the Everything AI level): auto-clear
    // runs at Everything without the manual opt-in; the opt-in still works
    // at any level. Receipt + undo either way; nothing is silently hidden.
    const autoOn = autoNoise || effectiveLevel(getAIControl()) === "everything";
    if (!triaged || !autoOn || autoRan.current) return;
    // S2-6: a known sender never gets auto-filed as noise, whatever the
    // model thought -- the same rescue the visible list gets (effTriage,
    // below), computed the same way, so nothing archives here that the list
    // would not also have called Noise.
    const { noise } = splitByBucket(rows, applyKnownPeople(applyRules(triage, rows, rules), rows, knownSenders));
    // UP-MIND-18 (2026-09-05): the unattended sweep takes only the rows the
    // app can ground outside the model: a machine address, or the user's own
    // sender rule. Anything the model alone called noise stays in the pile
    // and still archives on a tap. Nobody is watching this one, which is
    // exactly why it may not act on a guess.
    // E-24: a rule that is off or scoped to another inbox grounds nothing.
    const ruled = new Set(rows.filter((r) => {
      const rule = rules[r.fromEmail.toLowerCase()];
      return !!rule && rule.bucket === "noise" && ruleApplies(rule, r.account);
    }).map((r) => r.id));
    const safe = autoArchivable(noise, (id) => ruled.has(id));
    // UP-MIND-20 (2026-09-05): the gate order is confidence, then Values.
    // A stated hard line ("never file anything from the school") outranks
    // both the level and the confidence, and a held row leaves a receipt
    // rather than quietly staying put.
    const held = safe.map((r) => ({ r, l: heldBy(hardLines, { action: "file", fromEmail: r.fromEmail, fromName: r.from }) }));
    const allowed = held.filter((x) => !x.l).map((x) => x.r);
    const first = held.find((x) => x.l);
    if (first?.l) say(heldLine(first.l));
    if (allowed.length === 0) return;
    autoRan.current = true;
    void archiveAllNoise(allowed, false);
     
  }, [triaged, autoNoise, rows, triage, rules, knownSenders, hardLines]);

  // N15: only ever something he ALREADY has. Nothing is generated, nothing is
  // guessed at, and nothing is attached without him.
  useEffect(() => {
    if (view !== "compose" || !notesSvc || myFiles.length > 0) return;
    void notesSvc.listNotes()
      .then((ns) => setMyFiles(ns.slice(0, 60).map((n) => ({ id: n.id, name: String(n.data.title ?? ""), kind: "note" })).filter((c) => c.name.trim() !== "")))
      .catch(() => setMyFiles([]));
  }, [view, notesSvc, myFiles.length]);

  // N7: the open projects a thread can belong to. Read once; a tab that
  // renders without the provider simply offers nothing, same as every other
  // optional service here.
  useEffect(() => {
    if (!projectsSvc || projects.length > 0) return;
    void projectsSvc.list()
      .then((ps) => setProjects(ps
        .filter((p) => p.data.status !== "done")
        .slice(0, 8)
        .map((p) => ({ id: p.id, title: String(p.data.title ?? ""), category: p.data.category as string | undefined }))
        .filter((p) => p.title.trim() !== "")))
      .catch(() => setProjects([]));
  }, [projectsSvc, projects.length]);

  const lastMsg = (t: ThreadFull): MailFull => t.messages[t.messages.length - 1]!;

  const attachHint: AttachSuggestion | null =
    view === "compose" && thread && thread.messages.length > 0
      ? suggestAttachment(cleanBody(lastMsg(thread).body), draft.body, myFiles)
      : null;

  const startReply = (t: ThreadFull) => {
    const r = buildReply(lastMsg(t), "");
    setEditingDraftId(null);
    // E-26: a reply he was mid-way through on this thread comes back.
    beginCompose(restoreInto<Draft>({ to: r.to, subject: r.subject, body: r.body, inReplyTo: r.inReplyTo, threadId: r.threadId, account: accountOfThread(t.id), sourceRevision: revisionOf(t.messages, t.id) }, loadLocalDraft("new")));
    setView("compose");
  };
  // S2-4: everyone else on the thread stays on the thread, as Cc, instead of
  // a plain Reply quietly dropping them to just the last sender.
  const startReplyAll = (t: ThreadFull) => {
    const account = accountOfThread(t.id);
    const self = account || g.accounts[0]?.email || "";
    const r = buildReplyAll(lastMsg(t), self, "");
    setEditingDraftId(null);
    beginCompose({ to: r.to, cc: r.cc, subject: r.subject, body: r.body, inReplyTo: r.inReplyTo, threadId: r.threadId, account, sourceRevision: revisionOf(t.messages, t.id) });
    setView("compose");
  };
  const startForward = (t: ThreadFull) => {
    const m = lastMsg(t);
    setEditingDraftId(null);
    // EMAIL-F-20: the same shape the waiting row's Forward It uses.
    beginCompose({ ...forwardDraft(m), account: accountOfThread(t.id) });
    setView("compose");
  };
  // Hand off. Opens the people list; picking a person drafts the note and puts
  // it in compose, where he still has to tap Send. Delegation, one gesture,
  // zero surprises.
  const openHandoff = async () => {
    if (!people) return;
    setHandTargets([]);
    try {
      setHandTargets(handoffTargets(await people.list()));
    } catch {
      setHandTargets([]);
    }
  };

  const handOffTo = async (t: ThreadFull, target: HandoffTarget) => {
    if (handing) return;
    setHanding(true);
    try {
      const m = lastMsg(t);
      let note = defaultNote(target, t.subject);
      if (ai.available) {
        try {
          const p = handoffPrompt(target, t.subject, effTriage[t.id]?.gist || "", await voiceText(t.subject + " " + (effTriage[t.id]?.gist || "")));
          // PLUMB-F-13 (2026-09-05): the hand-off note is an email draft too.
          // Refused, the plain note stands, which is what the catch says.
          const written = noDashes((await ai.complete([{ role: "user", content: p.user }], p.system, { tier: "write", pin: "emailDrafts", reads: ["email"] })).trim());
          if (written) note = written;
        } catch { /* the plain note is a fine note */ }
      }
      setEditingDraftId(null);
      beginCompose({
        to: target.email,
        subject: forwardSubject(t.subject),
        body: note + "\n\n---------- Forwarded ----------\n" + cleanBody(m.body),
        account: accountOfThread(t.id),
        handoffTo: target.name,
      });
      setHandTargets(null);
      setView("compose");
    } finally {
      setHanding(false);
    }
  };

  const startCompose = () => {
    setEditingDraftId(null);
    // E-26: a fresh compose the tab lost comes back; a saved reply does not
    // (it has a thread, this does not).
    beginCompose(restoreInto<Draft>({ to: "", subject: "", body: "" }, loadLocalDraft("new")));
    setView("compose");
  };
  // E-25: open the autosaved reply from the For You offer.
  const continueLocalDraft = (key: string) => {
    const d = localDrafts[key];
    if (!d) return;
    setEditingDraftId(key === "new" ? null : key);
    // Its checklist marks come back only if the conversation has not moved on
    // since (composeDraft.carriedOverrides); the words always do.
    beginCompose({
      to: d.to, cc: d.cc, subject: d.subject, body: d.body, inReplyTo: d.inReplyTo, threadId: d.threadId, account: d.account,
      ...(d.threadId ? carriedOverrides(d, currentRevisionOf(d.threadId)) : {}),
    });
    setView("compose");
  };
  const quickReply = (t: ThreadFull, text: string) => {
    const r = buildReply(lastMsg(t), text);
    setEditingDraftId(null);
    beginCompose({ to: r.to, subject: r.subject, body: text, inReplyTo: r.inReplyTo, threadId: r.threadId, account: accountOfThread(t.id), sourceRevision: revisionOf(t.messages, t.id) });
    setView("compose");
  };
  // EMAIL-F-13 (2026-09-05): read the draft through the account that holds
  // it. The Drafts row passes its own tag; the Today "Unsent" jump only knows
  // an id, so the loaded list is the lookup, and a legacy untagged draft
  // still falls back to any live account through apiFor.
  const openDraft = async (draftId: string, account?: string) => {
    const acct = account ?? drafts.find((d) => d.id === draftId)?.account;
    const api = apiFor(acct);
    if (!api) return;
    try {
      const res = await api.getDraft(draftId);
      const full = mapGmailFull(res.message);
      setEditingDraftId(draftId);
      // EMAIL-F-14 (2026-09-05): a reply draft came back stripped of its Cc
      // and its thread, so finishing one from the Drafts list started a new
      // conversation with only the first recipient on it.
      const fresh = {
        to: full.to || "", cc: full.cc || undefined, subject: full.subject, body: full.body,
        threadId: full.threadId || undefined, inReplyTo: full.inReplyTo || undefined, account: acct,
      };
      // E-26: an edit of this Gmail draft the tab lost wins over what Gmail
      // still holds; it is the newer of the two by construction.
      const local = loadLocalDraft(draftId);
      const source = fresh.threadId ? carriedOverrides(local ?? {}, currentRevisionOf(fresh.threadId)) : {};
      beginCompose(local ? { ...fresh, to: local.to, cc: local.cc ?? fresh.cc, subject: local.subject, body: local.body, ...source } : { ...fresh, ...source });
      setView("compose");
    } catch (e) {
      setError(humanError(e, "Could not open draft"));
    }
  };

  const pushCls = usePushDepth(view === "compose" ? 2 : view === "detail" || view === "deck" ? 1 : 0);

  // REPLY COVERAGE (2026-09-29). A reply is answering one conversation at one
  // revision in one mailbox: its source. What that conversation asked comes from
  // the same one reading openThread made (cache, or the open thread through
  // ensureThreadBrief, which joins a read already in flight), and it is looked
  // up when the SOURCE changes, never as the words are typed. A new compose
  // and a forward have no source: they are not replies.
  const coverageSource = view === "compose" && draft.threadId
    ? replySourceOf(draft, { account: accountOfThread(draft.threadId) ?? g.accounts[0]?.email ?? "", ...(currentRevisionOf(draft.threadId) ? { revision: currentRevisionOf(draft.threadId)! } : {}) })
    : null;
  const replyReqs = useReplyRequirements({
    ai, userId, source: coverageSource, thread,
    loadThread: async (account, threadId) => {
      const api = apiFor(account);
      return api ? mapThreadFull(await api.getThread(threadId)) : null;
    },
    selfEmails: selfEmailsFor(coverageSource?.account),
  });
  // A mark belongs to the revision it was made on. When the reading turns out
  // to be for a newer one, the marks go and the words stay.
  useEffect(() => {
    if (view !== "compose" || !replyReqs) return;
    if (draft.sourceRevision !== replyReqs.sourceRevision) {
      setDraft((d) => {
        const next: Draft = { ...d, sourceRevision: replyReqs.sourceRevision };
        delete next.overrides;
        return next;
      });
    }
  }, [replyReqs?.sourceRevision, view]);
  const draftFiles = useMemo(
    () => (draft.attachment ? [{ filename: draft.attachment.filename, mime: draft.attachment.mimeType }] : []),
    [draft.attachment],
  );
  const setCoverageMark = (key: string, mark: CoverageOverride | null) => setDraft((d) => {
    const next: Draft = { ...d, overrides: { ...(d.overrides ?? {}) } };
    if (mark) next.overrides![key] = mark;
    else delete next.overrides![key];
    if (Object.keys(next.overrides!).length === 0) delete next.overrides;
    return next;
  });

  // Muted threads never surface, however many replies land. The mail itself is
  // untouched in Gmail.
  const unmutedRows = dropMuted(rows, muted);
  const acctRows = acctFilter ? unmutedRows.filter((r) => r.account === acctFilter) : unmutedRows;
  // UP-MIND-09: a thread set aside for a desk leaves the list HERE, so it is
  // gone from every downstream reader at once (the buckets, the deck, the
  // sweep piles) rather than each one having to remember. The removal has to
  // be visible or the deferral is not trustworthy enough to use twice.
  const deskWaiting = deskRows(acctRows, desk);
  const visibleRows = dropAtDesk(acctRows, desk);
  // N4 (2026-08-20): VIPs come LAST, because a VIP is the one rule allowed to
  // overrule both the model and his own filing. Mail from his attorney
  // surfaces the moment it lands whatever anything else thinks.
  // S2-6: a known sender (someone with a real relationship on file) is
  // rescued out of Noise before VIP has its say. VIP always wins on top of
  // that regardless of order (it force-sets needs_you unconditionally for
  // its own short, opted-in list); this pass only ever lifts an ordinary
  // known contact into visibility, never past it.
  // E-16: a thread's own correction beats the sender rule for that thread
  // and nothing else; the VIP pass stays last, the one rule allowed to
  // overrule everything (N4).
  const effTriage = applyVips(applyKnownPeople(applyOverrides(applyRules(triage, rows, rules), overrides), rows, knownSenders), rows, vips);

  if (view === "deck") {
    if (!g.hasToken || !deckRows || deckRows.length === 0) { setView("list"); return null; }
    return (
      <div className={"screen " + pushCls} key="deck">
        <DeckFlow
          ai={ai}
          apiFor={apiFor}
          threads={deckRows}
          limitMs={drainMs}
          queueSend={queueDeckSend}
          onDone={(n, ms, receipts) => {
            setDeckRows(null); setDrainMs(undefined);
            // 10A: the day colors in when at least one card truly died.
            // Recorded here, at the finish, never during render.
            recordSweepDay(todayISO(), n);
            setDeadStats({ n, ms, receipts }); setView("dead");
          }}
          onPark={(n) => {
            // E-19 (Push D): backing out parks the hand; no finish screen.
            // What this sitting truly cleared still colours the day (10A).
            setDeckRows(null); setDrainMs(undefined);
            recordSweepDay(todayISO(), n);
            setView("list");
          }}
          onOpenThread={(id) => void openThread(id)}
          onEditReply={(t, body) => {
            const r = buildReply(t.messages[t.messages.length - 1]!, body);
            setThread(t);
            setEditingDraftId(null);
            // EMAIL-F-13 (2026-09-05): the edited reply leaves from the
            // account the thread lives in. Without this it went out on the
            // first account carrying the second account's threadId, which
            // fails on send and fails again on every Retry.
            // C-56: the model's draft rides along so the send can say what
            // he changed, in one word, and nothing else.
            beginCompose({ to: r.to, subject: r.subject, body, inReplyTo: r.inReplyTo, threadId: r.threadId, fromDeck: true, account: accountOfThread(t.id), modelBody: body, sourceRevision: revisionOf(t.messages, t.id) });
            setView("compose");
          }}
          onHandled={(threadId, archived) => {
            if (archived) {
              setRows((rs) => rs.filter((r) => r.id !== threadId));
              // E12: counted here, one per thread as it actually leaves,
              // rather than in a lump at the end. A deck the user abandons
              // half way still counts what it cleared.
              countCleared(1);
            }
          }}
        />
      </div>
    );
  }

  // 7A: THE FINISH IS A PLACE (Dave 2026-08-25, the Anti-Inbox catalog).
  // Gmail has no done state, so no session ever feels finished, so every
  // session feels like failure. This screen is the payoff and the proof in
  // one: a full-screen Done, the true receipts (counted as they happened,
  // never estimated), and the honest record (10A): squares that color in and
  // never, ever reset. BAN-2 (2026-09-05): "Best run" sat beside them until
  // Dave ruled on 2026-08-31 that this is a count, never a run. The squares
  // and "Cleared N of the last 7" are the count, and they are all that is
  // left.
  if (view === "dead" && deadStats) {
    const sv = sweepWeek(loadSweepDays(), todayISO());
    const lines = receiptLines(deadStats.receipts);
    // E-20 (Push D): what is still waiting, counted exactly the way the
    // Sweep card's own number is (splitByBucket over the visible rows under
    // the effective triage), so the finish screen and the list agree.
    const stillNeed = splitByBucket(visibleRows, effTriage).needsYou.length;
    return (
      <div className={"screen sweep-finish " + pushCls} key="dead">
        <div className="sweep-finish-body">
          <div className="deck-dead-burst"><Burst show size="big" /></div>
          <div className="sweep-finish-done">{deadStats.n > 0 ? "Done." : "Nothing needed you."}</div>
          <div className="sweep-finish-sub">
            {deadStats.n > 0
              ? lineCase(deadStats.n + " handled in " + fmtDuration(deadStats.ms))
              : "The deck is holding the rest for next time"}
          </div>
          {lines.length > 0 && (
            <div className="sweep-receipts">
              {lines.map((l) => <div className="sweep-receipt" key={l}>→ {lineCase(l)}</div>)}
            </div>
          )}
          {(stillNeed > 0 || deadStats.n > 0) && (
            // §AM R3: what still needs him is amber, the way its sibling
            // "Nothing else needs you" is green.
            <Facts className="sweep-finish-facts" facts={[
              stillNeed > 0
                ? { text: lineCase(stillNeed === 1 ? "1 still needs you" : stillNeed + " still need you"), tone: "warn" }
                : { text: "Nothing else needs you", tone: "good" },
            ]} />
          )}
          <div className="sweep-streak">
            <div className="sweep-streak-row" aria-label={"Cleared " + sv.cleared + " of the last 7 days"}>
              {sv.last7.map((hit, i) => <span className={"sweep-sq" + (hit ? " on" : "")} key={i} />)}
            </div>
            <div className="sweep-streak-line">
              {lineCase("Cleared " + sv.cleared + " of the last 7")}
            </div>
          </div>
        </div>
        <div className="pad-x conn-action">
          <button className="btn btn-secondary btn-block" onClick={() => { setDeadStats(null); setView("list"); }}>Back to Email</button>
        </div>
      </div>
    );
  }

  // 11A: THE CLEAN OUT (Dave 2026-08-25: "cleaning it out and mass deletion").
  //
  // The sweep is about the DAY. This is about the ACCOUNT: hundreds of
  // threads, grouped by sender, biggest offender first, deleted in one move.
  // The count beside each sender is what tells you which single decision
  // removes the most, which is the whole reason grouping beats a list.
  //
  // Safety is visible rather than assumed: a sender with even one needs-you
  // thread is shown but never pre-picked, and a VIP is not in the list at
  // all. Delete means Gmail's trash. This app has never called the
  // permanent-delete endpoint and this screen does not either.
  // UP-MIND-11 (2026-09-05): THE LEDGER. Three sections, one row each, one
  // prepared action per row. Every action comes from the same handlers the
  // rest of this tab uses: runAction for a drafted move (through decide, the
  // one action-decider), MailMoreSheet for its alternates, openThread for
  // everything else. Nothing new writes anything.
  if (view === "ledger") {
    const l = ledger ?? { youOwe: [], theyOweYou: [], late: [], total: 0 };
    const openRow = (r: LedgerRow) => {
      // UP-MIND-19: from the ledger, the state card IS the landing view.
      if (r.threadId) { void openThread(r.threadId, undefined, { fromLedger: true }); return; }
      if (r.taskId) say("That One Lives in Your Tasks");
    };
    const act = (r: LedgerRow) => {
      // A promise becomes a task here, the same write the home page's
      // promise card performs, with the same receipt and the same failure
      // path: a toast that only claims a save once the write resolved.
      if (r.action === "Add Task") {
        if (!tasks) { say("Tasks Aren't Available Right Now"); return; }
        void (async () => {
          // E-30: one task per thread.
          const dup = r.threadId ? await findTaskForThread(tasks, r.threadId) : null;
          if (dup) { sayAlreadyTask(dup); return; }
          const id = await tasks.createTask(r.what, {
            ...(r.threadId ? { fromThread: r.threadId } : {}),
            ...(r.personId ? { personId: r.personId } : {}),
            source: madeBy("email", r.threadId ?? ""),
          }).catch(() => null);
          say(id ? "Added to your tasks" : "Couldn't Add It · Nothing Was Saved");
          if (id) void openLedger();
        })();
        return;
      }
      const w = waiting.find((x) => x.threadId === r.threadId);
      if (w && r.decision) { void runAction(w, r.decision.primary); return; }
      openRow(r);
    };
    // 2026-10-05 (Dave, locked: clean rows, no pills): a ledger row is a door. Tap opens its sheet, which holds the prepared
    // action (the primary), its other moves and the thread itself; no capsule sits on the row. A row whose moment has come
    // (a Late one) quietly shows the same primary action as text, never a capsule.
    const section = (title: string, rows2: LedgerRow[], late = false) => rows2.length === 0 ? null : (
      <div key={title}>
        <div className="sh2 sh2-quiet"><span className="t">{title}</span><span className="n">{rows2.length}</span></div>
        <div className="pad-x"><div className="card list-card-ruled">
          {rows2.map((r) => (
            <div className="row" key={title + ":" + r.key} {...rowDoor(() => setLedgerRow(r))}>
              <KindGlyph kind="mail" />
              <div className="row-grow">
                <div className="conn-name truncate">{r.who || r.what}</div>
                {/* The row's age and the subject are two facts, and .facts
                    draws the dot between them (§AM R6). The short, toned age
                    goes first and the subject last, because only the last
                    fact may shrink: a long subject ellipsizes rather than
                    pushing the age off the line. An empty one is skipped, so
                    an undated row with no `who` has no line at all -- never
                    a stranded dot. */}
                <Facts facts={[
                  { text: r.since, tone: ledgerTone(r, todayISO()) },
                  r.who ? { text: r.what } : null,
                ]} />
              </div>
              <RowCtxAction when={late} label={r.action} onAct={() => act(r)} ariaLabel={r.action + " " + (r.who || r.what)} />
              <div className="chev" />
            </div>
          ))}
        </div></div>
      </div>
    );
    const ledgerSheetActions = (r: LedgerRow) => {
      const w = waiting.find((x) => x.threadId === r.threadId);
      return [
        { label: r.action, onPick: () => act(r) },
        ...(w && r.decision && r.decision.alternates.length > 0 ? [{ label: "More Moves", onPick: () => setMore({ row: w, d: r.decision! }) }] : []),
        ...(r.threadId ? [{ label: "Open the Thread", onPick: () => openRow(r) }] : []),
      ];
    };
    return (
      <div className={"screen ruled " + pushCls} key="ledger">
        <div className="nav-bar">
          <BackPill label="Email" onClick={() => { setLedger(null); setView("list"); }} />
          <span className="nav-title" />
        </div>
        <PageHero className="hero-under-bar" title="Still Open" lead="What you promised, and what you are waiting on." />
        {l.total === 0 ? (
          <div className="pad-x"><div className="card list-card-ruled"><div className="empty-state empty-compact">
            {/* Calm, not an apology. An empty ledger is the good outcome. */}
            <div className="empty-title">Nothing Is Open</div>
            <div className="empty-sub">Nothing you promised and nothing you're waiting on.</div>
          </div></div></div>
        ) : (
          <>
            {section("You Owe", l.youOwe)}
            {section("They Owe You", l.theyOweYou)}
            {section("Late", l.late, true)}
            {/* Every list says when it is showing everything. */}
            <ListFloor>{ledgerFloor(l)}</ListFloor>
          </>
        )}
        {ledgerRow && <RowActionSheet title={ledgerRow.who || ledgerRow.what} actions={ledgerSheetActions(ledgerRow)} onCancel={() => setLedgerRow(null)} />}
        {more && (
          <MailMoreSheet
            who={displayName(more.row.to)}
            days={more.row.waitingDays}
            decision={more.d}
            onPick={(a) => void runAction(more.row, a)}
            onClose={() => setMore(null)}
          />
        )}
      </div>
    );
  }

  if (view === "purge") {
    // E-29: the same rows the list shows (account chip and desk honoured),
    // so Clean Out never counts what the Sweep does not.
    // A thread nobody analysed is UNKNOWN, and unknown is never pre-picked:
    // the scan reads the whole inbox without asking the model about any of it.
    const piles = senderPiles(visibleRows, effTriage, vips, (id) => isAnalysed(effTriage[id]));
    const picks = purgePicks ?? defaultPicks(piles);
    const n = selectedCount(piles, picks);
    const checking = scan.status !== "complete";
    const toggle = (email: string) => {
      const next = new Set(picks);
      if (next.has(email)) next.delete(email); else next.add(email);
      setPurgePicks(next);
    };
    return (
      <div className={"screen ruled " + pushCls} key="purge">
        <div className="nav-bar">
          <BackPill label="Email" onClick={() => { scanCtl.current?.abort(); setPurgePicks(null); setView("list"); }} />
          <span className="nav-title" />
          <button className="nav-action" onClick={() => setPurgePicks(new Set())}>None</button>
        </div>
        <PageHero className="hero-under-bar" title="Clean Out" lead="Pick the senders to clear, all at once." />
        {checking ? (
          /* PARTIAL NEVER SPEAKS FOR THE ACCOUNT (2026-09-29). Until the walk
             has reached the end of the cursor there is no sender list, only
             what is happening and, if it stopped, a way to continue. */
          <div className="pad-x"><div className="card list-card-ruled"><div className="empty-state empty-compact">
            <div className="empty-title">Checking Your Inbox</div>
            <div className="empty-sub">
              {scan.status === "running" || scan.status === "idle"
                ? (scan.loaded > 0 ? lineCase(scan.loaded + " found so far") : "Reading every page")
                : scan.status === "failed" ? "Stopped early " + "\u00b7 " + scan.loaded + " Found" : "Paused " + "\u00b7 " + scan.loaded + " Found"}
            </div>
            {scan.status === "running" || scan.status === "idle" ? (
              <button className="quiet-action" onClick={() => scanCtl.current?.abort()}>Stop</button>
            ) : (
              <button className="quiet-action" onClick={() => void runScan(true)}>Resume</button>
            )}
          </div></div></div>
        ) : piles.length === 0 ? (
          <div className="pad-x"><div className="card list-card-ruled"><div className="empty-state empty-compact">
            {/* EMAIL-F-18 (2026-09-05): this used to speak for the whole
                inbox off a page of 30. Delete the 30 and it said "already
                down to what matters" with 370 still in Gmail. It only claims
                the inbox once an account has actually answered short. */}
            <div className="empty-title">{atEnd ? "Nothing to Clean Out" : "Nothing More Loaded"}</div>
            <div className="empty-sub">
              {atEnd ? "Your Inbox Is Already Down to What Matters." : "What's Loaded Is Cleaned Out \u00b7 There May Be More in Your Inbox"}
            </div>
            {!atEnd && <button className="quiet-action" disabled={loading} onClick={loadMore}>{loading ? "Loading…" : "Load More"}</button>}
          </div></div></div>
        ) : (
          <>
            <div className="sh2 sh2-quiet"><span className="t">Who Fills Your Inbox</span></div>
            <div className="pad-x"><div className="card list-card-ruled">
              {piles.map((p) => (
                <div className="row" {...pressable(() => toggle(p.email))} key={p.email}
                  aria-pressed={picks.has(p.email)}>
                  <span className={"cb" + (picks.has(p.email) ? " on" : "")} aria-label={picks.has(p.email) ? "Picked" : "Not picked"}>
                    {picks.has(p.email) ? "\u2713" : ""}
                  </span>
                  <KindGlyph kind="person" />
                  <div className="row-grow">
                    <div className="conn-name">{p.name}</div>
                    {/* The safety line is on the ROW that is unsafe, not in a
                        legend somewhere. It is the reason not to tick it. */}
                    {p.needsYou && <div className="conn-meta purge-warn">Some of These Needed You</div>}
                    {!p.needsYou && p.unknown && <div className="conn-meta purge-warn">Not Checked Yet</div>}
                  </div>
                  <span className="purge-count">{p.count}</span>
                </div>
              ))}
            </div></div>
            {mailFloor()}
            <div className="pad-x conn-action purge-foot">
              {/* L1 LITERALLY: red is a VERB. With nothing picked there is no
                  verb, so a full-width red pill reading "Pick Some Senders"
                  is red announcing a danger that does not exist yet, on the
                  one screen where the eye most needs red to mean something.
                  It goes red the moment it will actually delete, and not one
                  render before. */}
              <button className={"btn btn-block " + (n === 0 ? "btn-secondary" : "btn-danger")} disabled={n === 0 || purging || trashing}
                onClick={() => void (async () => {
                  setPurging(true);
                  try {
                    // Matched on account AND id: a thread id is only
                    // unique inside its own mailbox.
                    await deleteThreads(selectedRows(piles, picks, unmutedRows), () => { setPurgePicks(null); setView("list"); });
                  } finally { setPurging(false); }
                })()}>
                {purging ? "Deleting…" : purgeLabel(n)}
              </button>
              <div className="conn-meta purge-promise">{purgePromise()}</div>
            </div>
          </>
        )}
        {trashSheet}
        <div className="screen-foot" />
      </div>
    );
  }

  // Every standing decision, in one place, each one undoable. A rule that is
  // permanent and invisible is not a rule, it is a haunting.
  if (view === "rules") {
    const filed = Object.entries(rules);
    const flipAutoReply = () => {
      const next = !autoReplyOn;
      setAutoReplyOn(next);
      // EMAIL-F-16: the switch the AppShell pump reads, so turning it
      // on here starts the background pass rather than an effect that
      // dies with this screen.
      setAutoReplyEnabled(next);
    };
    const putBack = async () => {
      if (closeBusy || !closedBatch) return;
      setCloseBusy(true);
      try {
        const threads = closedBatch.threads;
        const put = await settleAll(threads, (t) => apiFor(t.account)?.modifyThread(t.id, ["INBOX"], []));
        if (put.ok.length) {
          clearClosedBatch();
          setClosedBatch(null);
          setCloseDone(false);
          void loadThreads(undefined, true);
        }
        say(settleLine(put.ok.length, put.failed.length, RESTORE_WORDS));
      } finally {
        setCloseBusy(false);
      }
    };
    return (
      <div className={"screen ruled " + pushCls} key="rules">
        <div className="nav-bar"><BackPill label="Email" onClick={() => setView("list")} />
          <span className="nav-title" /><span className="nav-action"></span></div>
        <PageHero className="hero-under-bar" title="Standing Rules" lead="What HAiGEN does with mail before you see it." />
        {/* §AK R1: a section with nothing in it shows nothing. The
            "Nothing filed yet." row was a placeholder that stated nothing. */}
        {filed.length > 0 && (<>
        <Head label="Senders You Filed" />
        <Card>
          {filed.map(([sender, rule]) => {
            const mailAccts = g.accounts.filter((a) => a.mail);
            return (
            // A rule row opens the rule: the sender's mail it governs.
            // 2026-10-05 (Dave, locked: clean rows, no pills): tap opens the rule's sheet (turn it off or on, see the mail it
            // governs, remove it). Its scope chips are a choice, not a command, so they stay on the row.
            <div className={"row rule-row" + (rule.enabled ? "" : " rule-off")} key={sender} {...rowDoor(() => setRuleSheet(sender))}>
              <KindGlyph kind="person" />
              <div className="row-grow">
                <div className="line-between">
                  {/* The rule's storage key is an address. The row underneath
                    a Waiting On entry has used nameFor since August; this one
                    printed the key (2026-08-25). */}
                <span className="conn-name truncate">{nameFor(names, sender, prettyHandle(sender.split("@")[0] ?? "") ?? sender)}</span>
                  <span className="conn-meta">{BUCKET_LABEL[rule.bucket]}</span>
                </div>
                {/* E-24: the rule's switch, as one green fact. The bucket
                    beside the name is the row's one grey (§AM R1); the
                    account is the chips' to show, and they appear only when
                    there is more than one inbox to choose between. */}
                <Facts facts={[ruleStateFact(rule.enabled)]} />
              </div>
              <div className="chev" />
              {/* The chips take a full line under the row so no account
                  label is ever clipped behind the controls. */}
              {mailAccts.length > 1 && (
                <div className="msg-chips rule-scope">
                  <button className={"chip" + (!rule.account ? " on" : "")} aria-pressed={!!(!rule.account)} onClick={(e) => { e.stopPropagation(); setRules(setRuleAccount(sender, undefined)); mirrorMail(); }}>All</button>
                  {mailAccts.map((a) => (
                    <button key={a.email} className={"chip" + (rule.account === a.email.toLowerCase() ? " on" : "")} aria-pressed={!!(rule.account === a.email.toLowerCase())} onClick={(e) => { e.stopPropagation(); setRules(setRuleAccount(sender, a.email)); mirrorMail(); }}>
                      {acctLabel(a.email)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            );
          })}
        </Card>
        </>)}
        {/* UP-MIND-17 (2026-09-05): the receipt for every sender asked to
            stop. It says when, and whether it worked, and only offers the
            Block once a sender has sent three more since being asked: one
            more mail after an unsubscribe is the queue draining, which is
            what "takes a few days" means. */}
        {unsubs.length > 0 && (
          <>
            <Head label="Asked to Stop" />
            <Card>
              {unsubs.map((r) => {
                const s2 = stillSending([r], rows)[0];
                return (
                  // Row tap shows what they still send; Block stays button-only.
                  <div className="row" key={r.sender} {...rowDoor(() => showFrom([r.sender]))}>
                    <KindGlyph kind="mail" />
                    <div className="row-grow">
                      <div className="conn-name truncate">{nameFor(names, r.sender, prettyHandle(r.sender.split("@")[0] ?? "") ?? r.sender)}</div>
                      {/* When he asked, then whether it worked, as two facts
                          (§AM R5, R6). The receipt says only when, so it
                          carries no dot of its own; a sender still sending
                          after the ask has stalled, which is amber. */}
                      <Facts facts={[
                        { text: unsubReceipt(r, todayISO()) },
                        s2 ? { text: "Still Sending", tone: "warn" } : null,
                      ]} />
                    </div>
                    {/* Its moment has come (they kept sending after being asked to stop): the one action, as text. */}
                    <RowCtxAction when={!!s2 && canBlock(s2)} label="Block" onAct={() => { void (async () => {
                        // The app doing what the sender would not: file them
                        // to noise from now on, and archive what is here.
                        setRules(saveRule(r.sender, "noise"));
                        const theirs = rows.filter((x) => (x.fromEmail || "").toLowerCase() === r.sender);
                        const { ok, failed } = await settleAll(theirs, (t) => apiFor(t.account)?.modifyThread(t.id, [], ["INBOX"]));
                        if (ok.length) setRows((rs) => rs.filter((x) => !ok.some((o) => o.id === x.id)));
                        say(settleLine(ok.length, failed.length, ARCHIVE_WORDS));
                        mirrorMail();
                      })(); }} ariaLabel={"Block " + nameFor(names, r.sender, prettyHandle(r.sender.split("@")[0] ?? "") ?? r.sender)} />
                  </div>
                );
              })}
            </Card>
          </>
        )}
        {/* EMAIL-F-08 (2026-09-05): the week half of "Undo for a week". The
            toast's Undo is gone in six seconds; this is where the promise
            lives out its seven days. It puts every thread the close archived
            back in the inbox, through the account each one lives in, and
            says so honestly if some could not be restored. */}
        {closedBatchLive(closedBatch, todayISO()) && closedBatch && (
          <>
            <Head label="Last Close" />
            <Card>
              {/* Row tap is Put It Back: it only restores, never removes
                  (Dave 2026-09-15: "I want all rows clickable"). */}
              <div className="row" {...rowDoor(() => void putBack())}>
                <div className="row-grow">
                  <div className="conn-name">{putBackLine(closedBatch)}</div>
                  {/* One fact (§AM R1): "archived" in the name above already
                      says it is still in Gmail. */}
                  <div className="conn-meta">{closeBusy ? "Putting Back…" : "Can Go Back for a Week"}</div>
                </div>
                <div className="chev" />
              </div>
            </Card>
          </>
        )}
        {/* N8 (2026-08-20). The ONLY thing in this app that sends without a
            tap, so the promise and the guard are the same sentence and it
            lives OFF until he turns it on. */}
        <Head label="Heads-Down Auto-Reply" />
        <Card>
          {/* A switch is state, not a command (Dave 2026-10-05): the row flips it and no pill sits on the row. */}
          <Switch icon="mail" label="Auto-Reply During Focus Blocks" meta={AUTO_REPLY_EXPLAINER} on={autoReplyOn} onToggle={flipAutoReply} />
          {vips.length === 0 && (
            <div className="row"><div className="row-grow">
              <div className="conn-meta">Nobody Is a VIP Yet, Mark Someone from Their Thread</div>
            </div></div>
          )}
        </Card>

        {/* §AK R1: no "Nothing muted." placeholder row; an empty section
            is simply not drawn. */}
        {muted.length > 0 && (<>
        <Head label="Muted Threads" />
        <Card>
          {muted.map((id) => {
            const r = rows.find((x) => x.id === id);
            return (
              // An email row opens its thread; Unmute stays on its button.
              <div className="row" key={id} {...rowDoor(() => setMutedSheet(id))}>
                <KindGlyph kind="mail" />
                <div className="row-grow"><div className="conn-name truncate">{r ? r.subject : "A thread"}</div></div>
                <div className="chev" />
              </div>
            );
          })}
        </Card>
        </>)}
        {autoNoise && (
          <div className="pad-x conn-action">
            <button className="btn btn-secondary btn-block" onClick={() => {
              try { localStorage.removeItem(AUTONOISE_KEY); } catch { /* ignore */ }
              setAutoNoise(false);
              say("Auto-Clear Off · Noise Stays");
            }}>Stop Clearing Noise Automatically</button>
          </div>
        )}
        {ruleSheet && rules[ruleSheet] && (
          <RowActionSheet
            title={nameFor(names, ruleSheet, prettyHandle(ruleSheet.split("@")[0] ?? "") ?? ruleSheet)}
            actions={[
              { label: rules[ruleSheet]!.enabled ? "Turn Off This Rule" : "Turn On This Rule", onPick: () => { setRules(setRuleEnabled(ruleSheet, !rules[ruleSheet]!.enabled)); mirrorMail(); } },
              { label: "Show Their Mail", onPick: () => showFrom([ruleSheet]) },
              { label: "Remove This Rule", destructive: true, onPick: () => { setRules(clearRule(ruleSheet)); mirrorMail(); } },
            ]}
            onCancel={() => setRuleSheet(null)}
          />
        )}
        {mutedSheet && (
          <RowActionSheet
            title={rows.find((x) => x.id === mutedSheet)?.subject ?? "A Thread"}
            actions={[
              { label: "Unmute", onPick: () => { setMuted(unmute(mutedSheet)); mirrorMail(); } },
              { label: "Open the Thread", onPick: () => void openThread(mutedSheet) },
            ]}
            onCancel={() => setMutedSheet(null)}
          />
        )}
      </div>
    );
  }

  // THE CURTAIN. An early return, the same shape as the not-connected screen:
  // outside a window the Email tab simply is not an inbox. One tap opens it
  // anyway, because an app that refuses to show a man his own email is a toy.
  if (view === "list" && curtained) {
    // A VIP is never behind the curtain (the feature's own second law, which
    // v1 broke: the early return hid EVERYTHING). Unread VIP threads show
    // through, alone; tapping one opens exactly that thread.
    const vipRows = rows.filter((r) => r.unread && isVip(r.fromEmail, vips)).slice(0, 3);
    return (
      <div className="screen ruled">
        <PageHeader title="Email" lead="What came in, and who it came from." />
        {/* 1B: THE DOOR. It used to be a card in a stack of cards, which is
            the wrong shape for the idea: a curtain that looks like one more
            row is a curtain you scroll past. Sealed means the screen is the
            door and there is nothing behind it to squint at.

            Three lines, in the order a person actually asks them. WHEN it
            opens. WHO is behind it, in people and names rather than a count.
            And WHOSE choice this was, because Dave once found this screen and
            did not recognise it as his own. */}
        <div className="mail-door">
          <div className="mail-door-seal cat-fg-teal"><Mail className="ic" /></div>
          <div className="mail-door-when">{closedLine(windows, new Date())}</div>
          {/* The peek may not claim an empty inbox it has not seen. On a
              fresh open the row load takes seconds (30 threads, one meta
              fetch each), and Dave's 2026-08-26 screenshot caught the door
              saying "Nothing from a person" while Joe Pareres sat in Needs
              You: the peek had read a list that simply had not arrived yet.
              While loading with nothing in hand it says it is looking, and
              on a failed load it does not pretend the silence is peace. */}
          <div className="mail-door-peek">
            {rows.length === 0 && loading ? "Seeing who wrote…"
              : rows.length === 0 && (error || mailDown) ? "Couldn't check the inbox"
              : peekLine(rows, effTriage, vips)}
          </div>
          <div className="mail-door-acts">
            {/* Early, not "anyway". It is his door and he is allowed through
                it; the word should not imply he is breaking a rule.

                SECONDARY, not primary. The first draft made this a filled
                red pill, which put the loudest object in the app on its
                calmest screen and recommended the one action the screen
                exists to make unnecessary. The recommended action here is
                to WAIT, and nothing recommends waiting like the escape
                hatch being quiet. */}
            {/* E-13: the sheet promises "Open Anyway always works"; the
                button says the same words. */}
            <button className="btn btn-secondary" onClick={openAnyway}>Open Anyway</button>
            <button className="quiet-action" onClick={() => setEditWindows(true)}>Adjust My Windows</button>
          </div>
          <div className="mail-door-who">You close email outside your windows</div>
        </div>
        {vipRows.length > 0 && (
          <div className="pad-x"><div className="card list-card-ruled">
            {vipRows.map((r) => (
              <div className="row" {...pressable(() => { openAnyway(); void openThread(r.id); })} key={r.id}>
                <KindGlyph kind="mail" />
                <div className="row-grow">
                  <div className="conn-name truncate">{displayName(r.from)}</div>
                  {/* VIP is the mail row's own star, a MARK, so the subject
                      is the line's one grey (§AM R1). */}
                  <div className="conn-meta truncate"><span className="mstar" role="img" aria-label="VIP">{"\u2605"}</span> <span data-sentence>{r.subject}</span></div>
                </div>
                <div className="chev" />
              </div>
            ))}
          </div></div>
        )}
        {editWindows && (
          <WindowsSheet
            initial={windows}
            mirror={windowsMirror}
            onSave={applyWindows}
            onTurnOff={() => applyWindows({ ...windows, on: false })}
            onClose={() => setEditWindows(false)}
          />
        )}
        <div className="screen-foot" />
      </div>
    );
  }

  if (view === "list" && (!configured || !g.hasToken)) {
    // Demo build: show the real anatomy with fixture mail so previews and
    // the App Store demo read as a working inbox. Off unless the shell says
    // this session is the seeded demo (tests and real builds keep the honest
    // connect state).
    // THE BLANK EMAIL PAGE (2026-09-02, found by the CLEAN=1 build). A build
    // with no backend mounts the shell with seedDemo on, and that flag
    // arrives here as demoMail. In a demo build the fixtures render; in a
    // CLEAN build the fixture module does not exist, and this branch used
    // to return null on the flag alone, so a new user opening Email got a
    // black screen with no words on it. The flag only means something when
    // the module is here; otherwise fall through to the honest connect
    // screen, which is what a real user without mail should see.
    if (demoMail && DemoMail) {
      // Lazy AND behind the build constant: the fixtures live in that module,
      // so a static import would ship them to every real user.
      return (
        <div className={pushCls} key="demo">
          <Suspense fallback={null}>
            <DemoMail onConnect={configured ? connect : onOpenConnections} />
          </Suspense>
        </div>
      );
    }
    return (
      <div className={"screen ruled " + pushCls} key="connect">
        <PageHeader title="Email" lead="What came in, and who it came from." />
        {/* Catalog V3.1: the empty state carries its action. Directions to a
            button somewhere else are illegal; the button is here. */}
        <div className="pad-x"><div className="card list-card-ruled"><div className="empty-state">
          <div className="empty-icon"><Mail className="ic cat-fg-teal" /></div>
          <div className="empty-title">Connect Your Email</div>
          {/* Under its own words (31 December 2026): it stood at the foot of the screen, half a page below what it answers. */}
          {configured
            ? <button className="btn btn-primary" onClick={connect}>Connect Google</button>
            : <button className="btn btn-primary" onClick={onOpenConnections}>Open Connections</button>}
        </div></div></div>
        {error && <div className="pad-x conn-error">{error}</div>}
      </div>
    );
  }

  if (view === "compose") {
    const attachHinted = async () => {
      if (!attachHint) return;

      if (attachingHint || !notesSvc) return;
      setAttachingHint(true);
      try {
        const note = await notesSvc.note(attachHint.candidate.id);
        if (!note) {
          say("Couldn't Find That Note Anymore", undefined, 4000);
        } else {
          const filename = attachmentFilename(note.title);
          setDraft((d) => ({ ...d, attachment: { filename, mimeType: "text/plain", content: noteAsText(note) } }));
          say("Attached · " + filename, undefined, 4000);
        }
      } catch {
        say("Couldn't Attach That File", undefined, 4000);
      } finally {
        setAttachingHint(false);
      }
    };
    // The attached file's own door: it opens what will ride along, as text.
    const openDraftAttachment = () => {
      const a = draft.attachment;
      if (!a) return;
      const url = URL.createObjectURL(new Blob([a.content], { type: a.mimeType }));
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    };
    // Off, then each chase length, then Off again.
    const nextChase = () => {
      const order = [0, ...CHASE_DAYS];
      setChaseDays(order[(order.indexOf(chaseDays) + 1) % order.length] ?? 0);
    };
    return (
      <div className={"screen ruled " + pushCls} key="compose">
        <div className="nav-bar">
          {/* EMAIL-F-14 (2026-09-05): "Compose Cancel discards the message
              with no confirm and no draft save." Cancel only changed `view`,
              so five minutes of writing went with one tap of the top-left
              button, and tapping Edit on a Could Not Send card and then
              Cancel lost the message that had already failed once. Anything
              with words in it goes to Gmail Drafts on the way out, where the
              Drafts chip already lists it: no new screen to learn, and no
              confirm sheet in front of a button that is not destructive any
              more. An empty compose still just closes. */}
          <BackPill label={savingDraft ? "Saving…" : "Cancel"} disabled={savingDraft} onClick={() => void cancelCompose()} />
          <span className="nav-title">{editingDraftId ? "Draft" : "New message"}</span>
          <div className="nav-actions">
            <button className="nav-action" onClick={() => setShowSchedule((s) => !s)} aria-label="Schedule Send"><Clock className="ic" /></button>
            <button className="nav-action" onClick={() => send()}>Send</button>
          </div>
        </div>
        {showSchedule && (
          <div className="pad-x"><div className="card list-card-ruled">
            {/* Clean rows (Dave 2026-10-05): each send time is a row, and the row is the door; no capsule sits in the card. */}
            {sendSlots(Date.now()).map((slot) => (
              <div
                key={slot.label}
                className="row"
                {...rowDoor(() => { setShowSchedule(false); send(slot.at); })}
              >
                <div className="row-grow">
                  <div className="conn-name">{slot.label}</div>
                  <Facts facts={[{ text: whenLabel(slot.at), tone: "date" }]} />
                </div>
                <div className="chev" />
              </div>
            ))}
          </div></div>
        )}
        <div className="pad-x msg-compose">
          {/* E-11: which inbox it leaves from, chosen rather than inferred,
              shown only when there is more than one to choose. The chip
              that is on is the account the send would use either way. */}
          {(() => {
            const accts = g.accounts.filter((a) => a.mail);
            if (accts.length < 2) return null;
            const from = draft.account ?? accts[0]!.email;
            return (
              <div className="msg-chips compose-from" aria-label="From">
                <span className="compose-from-label">From</span>
                {accts.map((a) => (
                  <button key={a.email} className={"chip" + (from === a.email ? " on" : "")} aria-pressed={from === a.email} onClick={() => setDraft({ ...draft, account: a.email })}>
                    {acctLabel(a.email)}
                  </button>
                ))}
              </div>
            );
          })()}
          <input className="msg-input" placeholder="To" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
          {/* S2-4: only shown once there is a Cc to review -- Reply All fills
              this in; a plain Reply or a fresh compose never shows an empty
              row. Still editable: a name gathered off the original To/Cc
              lines is a starting point, not a decision already made. */}
          {draft.cc !== undefined && (
            <input className="msg-input" placeholder="Cc" value={draft.cc} onChange={(e) => setDraft({ ...draft, cc: e.target.value })} />
          )}
          <input className="msg-input" placeholder="Subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
          <div className="msg-compose-body" ref={composeRef as React.RefObject<HTMLDivElement>}>
            <DocEditor
              ref={composeEditor}
              doc={composeDoc}
              docKey={"compose:" + composeKey}
              level="compact"
              placeholder="Message"
              ariaLabel="Message"
              onChange={(d) => setDraft((cur) => ({ ...cur, body: docToPlainText(d, { includeTitle: false }).trimEnd(), html: composeEditor.current?.getHtml() ?? undefined }))}
            />
          </div>
          {/* UP-MIND-26 (2026-09-05): speak it instead of thumbing it. The
              words land in this box and go out on the same tap they always
              did. */}
          <div className="row mail-chips"><Dictate target={dictateTarget} onText={speakInto} /></div>

          {/* REPLY COVERAGE: "Answered 3 of 4", a checklist behind a tap. It
              reads the words already typed, locally, and never blocks Send. */}
          {coverageSource && (
            <ReplyCoverage
              requirements={replyReqs}
              text={draft.body}
              attachments={draftFiles}
              overrides={draft.overrides ?? {}}
              onOverride={setCoverageMark}
            />
          )}

          {/* N15 (2026-08-20): they asked for the waiver, he has a waiver.
              Every mail client waits until Send and then asks if he forgot;
              none of them offers the file he actually owns. Only ever
              something he ALREADY has, by name, and never attached on its
              own -- the tap is what attaches it (S2-8, 2026-09-04: this used
              to just type the filename into the body and tell him to attach
              it himself). Hidden once something is actually attached, so the
              offer does not keep sitting there after it has been taken. */}
          {attachHint && !draft.attachment && (
            // Row tap attaches, the same as the pill; nothing is sent
            // (Dave 2026-09-15: "I want all rows clickable").
            <div className="card"><div className="row" {...rowDoor(() => void attachHinted())}>
              <KindGlyph kind="file" />
              <div className="row-grow">
                <div className="conn-name">You Have That File</div>
                <div className="conn-meta">{attachingHint ? "Attaching…" : suggestLine(attachHint)}</div>
              </div>
              <div className="chev" />
            </div></div>
          )}
          {draft.attachment && (
            // Row tap opens its sheet (Open, Remove): no pill on the row (Dave 2026-10-05, locked).
            <div className="card"><div className="row" {...rowDoor(() => setAttachSheet(true))}>
              <KindGlyph kind="file" />
              <div className="row-grow">
                <div className="conn-name">Attached</div>
                <div className="conn-meta">{draft.attachment.filename}</div>
              </div>
              <div className="chev" />
            </div></div>
          )}

          {/* N3: set the chase when he SENDS, which is the only moment he
              remembers he is owed anything. It cancels itself the instant
              they write back. */}
          {draft.threadId && (
            // Form row: the tap steps to the next chase length. It sends nothing.
            <div className="card"><div className="row" {...rowDoor(nextChase)}>
              <div className="row-grow">
                <div className="conn-name">Chase If No Reply</div>
                <div className="conn-meta">{chaseDays === 0 ? "Off" : `In ${chaseDays} days`}</div>
              </div>
              <div className="msg-chips">
                <button className={"chip" + (chaseDays === 0 ? " on" : "")} aria-pressed={chaseDays === 0} onClick={(e) => { e.stopPropagation(); setChaseDays(0); }}>Off</button>
                {CHASE_DAYS.map((d) => (
                  <button key={d} className={"chip" + (chaseDays === d ? " on" : "")} aria-pressed={chaseDays === d} onClick={(e) => { e.stopPropagation(); setChaseDays(d); }}>{d}d</button>
                ))}
              </div>
            </div></div>
          )}
          {error && <div className="conn-error">{error}</div>}
        </div>
        {attachSheet && draft.attachment && (
          <RowActionSheet
            title={draft.attachment.filename}
            actions={[
              { label: "Open Attachment", onPick: openDraftAttachment },
              { label: "Remove Attachment", destructive: true, onPick: () => setDraft((d) => ({ ...d, attachment: undefined })) },
            ]}
            onCancel={() => setAttachSheet(false)}
          />
        )}
      </div>
    );
  }

  if (view === "detail" && thread) {
    const noReply = isNoReply(lastMsg(thread).fromEmail, cleanBody(lastMsg(thread).body), lastMsg(thread).listUnsubscribe);
    // BULK LICENSES MORE THAN NO-REPLY (Dave 2026-08-25, on a marketing blast
    // carrying the full stack: Reply, quick answers, Hand This to Someone,
    // and four project chips). A blast belongs to no project and is nobody's
    // to hand off. An automated appointment reminder is neither of those, so
    // the two questions stay separate.
    const bulk = isBulk(lastMsg(thread).listUnsubscribe);
    const worthSummarising = thread.messages.length > 1 || isLong(cleanBody(lastMsg(thread).body));
    // S2-4: Reply All only earns a button when it would actually differ from
    // Reply -- someone else was on the To/Cc line besides the user.
    // EMAIL-F-15 (2026-09-05): a message whose Reply-To redirects the answer
    // now has its own sender in that cc, so the button appears there too,
    // which is the one case where it used to hide.
    const replyAllSelf = accountOfThread(thread.id) || g.accounts[0]?.email || "";
    const hasOthers = buildReplyAll(lastMsg(thread), replyAllSelf, "").cc.trim() !== "";
    return (
      <div className={"screen ruled " + pushCls} key="detail">
        <div className="nav-bar">
          <BackPill label="Email" onClick={() => setView("list")} />
          <span className="nav-title"></span>
          <div className="nav-actions">
            {/* BRAIN "FILE IT" (2026-09-29): beside Archive and Delete, only
                when the Brain service exists. Subject plus the current
                snippet (or the plain text of the latest message); no AI. */}
            {emailFiling.available && (
              <button className="nav-action" aria-label="File It" onClick={() => emailFiling.open({
                threadId: thread.id,
                account: accountOfThread(thread.id),
                subject: thread.subject,
                preview: emailFilingPreview({
                  lastSnippet: lastMsg(thread).snippet,
                  rowSnippet: rows.find((r) => r.id === thread.id)?.snippet,
                  lastBody: lastMsg(thread).body,
                }),
              })}><Brain className="ic cat-fg-purple" /></button>
            )}
            <button className="nav-action danger" onClick={() => void trashThread(thread.id)} aria-label="Delete"><Trash2 className="ic" /></button>
            <button className="nav-action" onClick={() => archiveThread(thread.id)} aria-label="Archive"><Archive className="ic" /></button>
          </div>
        </div>
        <div className="pad-x">
          <div className="msg-detail-head">
            <div className="msg-detail-subj" data-sentence>{thread.subject}</div>
            <div className="conn-meta">{thread.messages.length === 1 ? lastMsg(thread).from : thread.messages.length + " Messages"}</div>
          </div>
          {(() => {
            // Brain Manual v1 "Who Is This?" (2026-09-27): inline in the
            // thread when the sender isn't a contact -- the address lookup
            // is the same one every email-born task uses, so a wrong person
            // id is never attached.
            if (!brain || !people) return null;
            const first = thread.messages[0];
            const senderEmail = (first?.fromEmail ?? "").trim().toLowerCase();
            if (!senderEmail) return null;
            // Never ask who he is: his own connected account addresses are not
            // unknown. The thread's account first, then every connected one.
            const ownAddrs = new Set(
              [replyAllSelf, ...g.accounts.map((a) => a.email)].map((e) => (e || "").trim().toLowerCase()).filter(Boolean),
            );
            if (ownAddrs.has(senderEmail)) return null;
            if (personIdFor(senderEmail) || triagedEmails.includes(senderEmail)) return null;
            return (
              <div className="msg-more-row">
                <button className="quiet-action msg-more" onClick={() => setTriageSender({ name: first?.from || senderEmail, email: senderEmail })}>Who Is This?</button>
              </div>
            );
          })()}
          {/* FOUR LAYERS OF ONE APPOINTMENT REMINDER (Dave 2026-08-25). His
              screenshot: the subject, then a HAiGEN Summary, then the raw
              body opening with the same sentence, then "Read the whole thing
              · 141 words".

              A summary earns its place when there is something to summarise.
              One short message is already the shortest version of itself, and
              a paraphrase of two visible lines is furniture. */}
          {/* THE APPOINTMENT, FIRST (2026-09-29). Above the summary and the
              state card, outside both, so the one thing this feature exists
              for is not behind a tap. Only with a Schedule service to write
              to; the card reads on open and writes only on a tap. */}
          {scheduleSvc && (
            <MeetingFinishCard
              key={thread.id}
              scheduleSvc={scheduleSvc}
              threadId={thread.id}
              account={accountOfThread(thread.id) ?? ""}
              candidates={threadBrief?.meetingCandidates}
              order={thread.messages.map((m) => m.id)}
              onNotice={(n: MeetingNotice) => say(n.message, n.undo)}
            />
          )}
          {summary && worthSummarising && (
            <div className="card msg-summary">
              <div className="eyebrow">HAiGEN Summary</div>
              <div className="msg-summary-text">{summary}</div>
            </div>
          )}
          {/* UP-MIND-19 (2026-09-05): where the thread stands, above the
              messages. Collapsed from the inbox, open when the ledger sent
              us here, and absent entirely when the pass could not establish
              anything. */}
          {(() => {
            // The reading the open thread has: the fresh one from
            // ensureThreadBrief, or the cached one (v3 included) until it lands.
            const b = threadBrief ?? briefFor(revisionOf(thread.messages, thread.id), loadBriefs(), scopeOf(accountOfThread(thread.id) ?? ""));
            if (!b && !triaged) return null;
            const ev = effTriage[thread.id]?.byEv;
            return (
              <ThreadStateCard
                brief={b ?? null}
                {...(ev ? { evidence: ev } : {})}
                defaultOpen={fromLedger}
                onOpenSource={(msgId) => setFocusMsg(msgId)}
                onRemember={(decision) => setKeepDecision({ decision, threadId: thread.id })}
                {...(triaged ? {
                  override: overrides[thread.id] ?? null,
                  // E-16: this thread only. No sender rule is written here;
                  // the chips under the messages are the only way to set one.
                  onOverride: (b) => {
                    setOverrides(b ? saveOverride(thread.id, b) : clearOverride(thread.id));
                    say(b === "needs_you" ? "Needs You \u00b7 This Thread Only" : b === "worth_knowing" ? "Not for You \u00b7 This Thread Only" : "Back to what the sort said", undefined, 2500);
                  },
                } : {})}
              />
            );
          })()}
          {thread.messages.map((m) => {
            // No text walls: strip the plumbing, and fold anything long behind
            // one tap. The words are never altered, only what is shown first.
            const clean = cleanBody(m.body);
            const long = isLong(clean);
            // AS SENT (Dave 2026-09-02, "I can't read emails or see pics";
            // then, with his Gmail beside it: "Need to fix the email"). A
            // mail with an HTML version opens AS SENT, pictures and layout,
            // in a frame that cannot run anything (MailHtmlView), the way
            // his Gmail shows it. The text is one tap away, and a long text
            // folds behind its lead-in the way it always did.
            const asSent = !!m.html;
            const mode = bodyMode[m.id] ?? (asSent ? "sent" : "text");
            const setMode = (v: "sent" | "text" | "full") => setBodyMode((o) => ({ ...o, [m.id]: v }));
            // Brain Manual v1 "Save My Voice" (2026-09-27): on the messages
            // Dave sent himself -- his words, his voice. The thread's account
            // email is the same "self" the reply-all builder uses, so the
            // comparison is the one the app already trusts.
            const selfEmail = (replyAllSelf || "").trim().toLowerCase();
            const ownSent = !!brain && !!selfEmail && (m.fromEmail ?? "").trim().toLowerCase() === selfEmail;
            return (
            <div className={"msg-turn" + (focusMsg === m.id ? " ev-target" : "")} id={"msgturn-" + m.id} key={m.id}>
              <div className="msg-turn-head">
                <span className="msg-turn-from">{m.from}</span>
                {/* A neutral time is small caps (§AM R8). */}
                <span className="fact date">{m.date}</span>
              </div>
              {mode === "sent"
                ? <MailHtmlView html={m.html!} />
                : <div className="msg-body">{long && mode === "text" ? leadIn(clean) : clean}</div>}
              {(long || asSent || ownSent) && (
                <div className="msg-more-row">
                  {mode === "sent" && <button className="quiet-action msg-more" onClick={() => setMode("text")}>Show as Text</button>}
                  {mode === "text" && long && (
                    <button className="quiet-action msg-more" onClick={() => setMode("full")}>Read the Whole Thing · {wordCount(clean)} words</button>
                  )}
                  {mode === "full" && <button className="quiet-action msg-more" onClick={() => setMode("text")}>Fold It Back</button>}
                  {mode !== "sent" && asSent && <button className="quiet-action msg-more" onClick={() => setMode("sent")}>Show as Sent</button>}
                  {ownSent && (
                    <button className="quiet-action msg-more" onClick={() => saveVoice(clean)}>Save My Voice</button>
                  )}
                </div>
              )}
              {m.attachments.length > 0 && (
                <div className="msg-quick">
                  {m.attachments.map((a) => (
                    <button key={a.attachmentId} className="chip" onClick={() => void openAttachment(m.id, a.attachmentId, a.filename, a.mime)}>
                      {a.filename}
                    </button>
                  ))}
                </div>
              )}
            </div>
            );
          })}
          {/* NOBODY IS READING THAT MAILBOX (Dave 2026-08-25). His screenshot
              had "Got it, thanks." and "Will I need to reschedule?" under an
              email whose first line is "This is an automated message. Please
              do not reply." Both bounce, and the second is a question he
              would then believe he had asked.

              Forward survives, because forwarding an automated notice to a
              person is a real move. Reply does not, and the line says why
              rather than leaving a hole where a button was. */}
          {/* E-32 LINKED (Dave's picks 2026-09-12): what this thread has
              already become, above the reply block. The tasks born from it
              (fromThread), and the project it was linked to. Read-only:
              every one of these writes exists already, this only shows them
              where the thread is. A decision kept from a thread carries no
              thread id on its record, so it is not listed here; that is a
              data-model change section 5 does not make. */}
          {(threadTasks.length > 0 || links[thread.id]) && (() => {
            const link = links[thread.id];
            return (
              <>
                <div className="sh2 sh2-quiet"><span className="t">Linked</span><span className="n">{threadTasks.length + (link ? 1 : 0)}</span></div>
                <div className="card list-card-ruled">
                  {/* 2026-09-15 (Dave: "if there's a task being highlighted,
                      you can't even clear it if you've completed it").
                      This row already SAID whether the task was done -- the
                      fact line below reads "Done" or its due date -- and
                      offered no way to make it so. You are looking at the
                      email that produced the task, with the task in front of
                      you, and the only route to finishing it was another tab.
                      The app's own ring, in the lead slot, same as every
                      other task row. */}
                  {threadTasks.map((t) => (
                    // The whole row is the door (the row-tap law), and the
                    // ring inside it stops the event so ticking off never
                    // navigates on the way.
                    <div className="row" key={t.id} {...rowDoor(() => onOpenTask?.(t.id))}>
                      {tasks ? (
                        <><div className="task-check-tap" role="checkbox" aria-checked={!!t.data.done}
                          aria-label={t.data.done ? `Mark ${t.data.text} not done` : `Mark ${t.data.text} done`}
                          onClick={() => void (async () => {
                            // Completing is a SET, not a flip (Dave's six
                            // taps, 30 December 2026; see TasksFlow.onToggle):
                            // an open task goes through completeTask, which
                            // cannot reopen what is already finished.
                            const ok = await attemptWrite(async () => {
                              if (!t.data.done) { if (!(await tasks.completeTask(t.id)).ok) throw new Error("not written"); return true; }
                              return tasks.toggleDone(t.id);
                            });
                            if (!ok) return;
                            const ts = await tasks.listTasks();
                            setThreadTasks(ts.filter((x) => x.data.fromThread === thread.id));
                          })()}>
                          <div className={"task-check" + (t.data.done ? " on" : "")} />
                        </div><KindGlyph kind="task" /></>
                      ) : (
                        <span className="row-ico cat-bg-red" aria-hidden="true"><ListChecks className="ic" /></span>
                      )}
                      <div className="row-grow">
                        <div className="conn-name">{t.data.text}</div>
                        {/* §AM (R8): the second fact is not a second grey.
                            Done is green; a due day wears the reminder
                            window (past red, today or tomorrow amber,
                            later a small-caps date); a date the sender only
                            proposed is a neutral date. */}
                        <Facts facts={[
                          { text: "Task" },
                          t.data.done ? { text: "Done", tone: "good" }
                            : t.data.due ? { text: dayPhrase(t.data.due, todayISO()), tone: dayTone(t.data.due, todayISO()) }
                            : t.data.proposedDate ? { text: t.data.proposedDate + " (proposed)", tone: "date" } : null,
                        ]} />
                      </div>
                    </div>
                  ))}
                  {link && (
                    <div className="row">
                      <span className="row-ico cat-bg-indigo" aria-hidden="true"><FolderKanban className="ic" /></span>
                      <div className="row-grow">
                        <div className="conn-name">{link.label}</div>
                        <Facts facts={[{ text: link.type === "project" ? "Project" : link.type === "goal" ? "Goal" : "Organization" }]} />
                      </div>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
          {noReply ? (
            <>
              <div className="msg-actions">
                <button className="btn btn-secondary" onClick={() => startForward(thread)}><Forward className="ic" /> Forward</button>
              </div>
              <div className="conn-meta msg-noreply">{bulk ? "Bulk mail" : "No-reply sender"}</div>
            </>
          ) : (
            <>
              <div className="msg-quick">
                {replies.map((q) => (
                  <button key={q} className="chip" onClick={() => quickReply(thread, q)}>{q}</button>
                ))}
              </div>
              <div className="msg-actions">
                <button className="btn btn-secondary" onClick={() => startReply(thread)}><CornerUpLeft className="ic" /> Reply</button>
                {hasOthers && (
                  <button className="btn btn-secondary" onClick={() => startReplyAll(thread)}><CornerUpLeft className="ic" /> Reply All</button>
                )}
                <button className="btn btn-secondary" onClick={() => startForward(thread)}><Forward className="ic" /> Forward</button>
              </div>
            </>
          )}
          {/* Mute, sweep, unsubscribe: the three ways to make a sender stop
              costing you attention, strongest last. */}
          <div className="msg-quiet-acts">
            <button className="quiet-action" onClick={() => {
              setMuted(mute(thread.id));
              mirrorMail();
              setView("list");
              say("Muted · Won't Come Back", { label: "Undo", run: () => { setMuted(unmute(thread.id)); mirrorMail(); } });
            }}>Mute This Thread</button>
            {sweepCount(lastMsg(thread).fromEmail) > 1 && (
              <button className="quiet-action" onClick={() => void sweepSender(lastMsg(thread).fromEmail)}>
                {/* The sender's name used to sit INSIDE this button, so
                    "Archive all 2 from Northside Clinic Client
                    Portal" ran to two lines (2026-08-25). The name is on
                    every message above; the button only has to say which
                    sender it means. */}
                Archive all {sweepCount(lastMsg(thread).fromEmail)} from this sender
              </button>
            )}
            {parseUnsub(lastMsg(thread).listUnsubscribe) && (
              <button className="quiet-action" onClick={() => void doUnsub(thread)}>
                {unsubLabel(lastMsg(thread).from)}
              </button>
            )}
          </div>

          {/* Hand off: one gesture for "this is not mine". */}
          {people && handTargets === null && !bulk && (
            <button className="btn btn-secondary btn-block msg-hand" onClick={() => void openHandoff()}>
              <Forward className="ic" /> Hand This to Someone
            </button>
          )}
          {handTargets !== null && (
            <div className="msg-hand-pick">
              <div className="eyebrow">Hand This To</div>
              <div className="card list-card-ruled">
                {handTargets.length === 0 ? (
                  <div className="row"><div className="row-grow">
                    <div className="conn-meta">No emails in People yet</div>
                  </div></div>
                ) : handTargets.map((t) => (
                  <div className="row" {...pressable(() => void handOffTo(thread, t))} key={t.email}>
                    <KindGlyph kind="person" />
                    <div className="row-grow">
                      <div className="line-between">
                        <span className="conn-name">{t.name}</span>
                        {t.relationship && <span className="conn-meta">{t.relationship}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <button className="quiet-action" onClick={() => setHandTargets(null)}>
                {handing ? "Writing the note…" : "Never mind"}
              </button>
            </div>
          )}
          {/* Sender rule: filing a sender is a RULE, not a hint. Deterministic,
              wins over triage, forever. Only shown when triage is live. */}
          {triaged && (
            <div className="msg-filed">
              <span className="conn-meta">This sender goes to</span>
              <div className="msg-chips">
                {(["needs_you", "worth_knowing", "noise"] as Bucket[]).map((b) => {
                  const senderEmail = lastMsg(thread).fromEmail;
                  const current = rules[senderEmail.toLowerCase()]
                    ?? applyRules(triage, rows, rules)[thread.id]?.bucket;
                  return (
                    <button
                      key={b}
                      className={"chip" + (current === b ? " on" : "")} aria-pressed={current === b}
                      onClick={() => {
                        setRules(saveRule(senderEmail, b));
                        mirrorMail();
                        say(lastMsg(thread).from + " · " + BUCKET_LABEL[b] + " from now on", undefined, 2500);
                      }}
                    >{BUCKET_LABEL[b]}</button>
                  );
                })}
              </div>
            </div>
          )}
          {/* N7 (2026-08-20): he asked for this on the projects page rounds
              ago. The link lives on THIS device and is a VIEW, not a
              mutation: nothing is written to Gmail and nothing is written to
              the project, so unlinking leaves no trace anywhere. One home
              per thread, because a thread in two projects is in neither. */}
          {projects.length > 0 && !bulk && (
            <div className="msg-filed">
              <span className="conn-meta">{links[thread.id] ? "Part of " + links[thread.id]!.label : "Not linked to anything"}</span>
              <div className="msg-chips">
                {projects.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    className={"chip" + (links[thread.id]?.id === p.id ? " on" : "")}
                    aria-pressed={links[thread.id]?.id === p.id}
                    onClick={() => {
                      const on = links[thread.id]?.id === p.id;
                      // EMAIL-F-19 (2026-09-05): the link carries the thread's
                      // own words now, so the project page has something to
                      // show for it besides its own name.
                      setLinks(linkThread(thread.id, on ? null : {
                        type: "project", id: p.id, label: p.title, category: p.category,
                        subject: thread.subject, from: displayName(lastMsg(thread).from),
                      }));
                      mirrorMail();
                      say(on ? "Unlinked" : "Filed under " + p.title, undefined, 2500);
                    }}
                  >{p.title}</button>
                ))}
              </div>
            </div>
          )}

          {/* N4 (2026-08-20): the one rule allowed to overrule the model AND
              his own filing. Short on purpose: a VIP list with twenty people
              on it is an inbox with extra steps. */}
          <div className="msg-filed">
            <span className="conn-meta">{isVip(lastMsg(thread).fromEmail, vips) ? "Always gets through" : vipLine(vips.length)}</span>
            <div className="msg-chips">
              <button
                className={"chip" + (isVip(lastMsg(thread).fromEmail, vips) ? " on" : "")} aria-pressed={!!(isVip(lastMsg(thread).fromEmail, vips))}
                onClick={() => {
                  // B3-7 (2026-09-04): a capped toggle is neither an add nor
                  // a removal; saying so, honestly, beats a lying "back to
                  // normal" about someone who was never a VIP.
                  const { list, capped } = toggleVip(lastMsg(thread).fromEmail);
                  if (capped) {
                    say(`VIP Is Full at ${VIP_MAX} · Remove One First`, undefined, 2500);
                  } else {
                    setVips(list);
                    mirrorMail();
                    say(isVip(lastMsg(thread).fromEmail, list)
                      ? displayName(lastMsg(thread).from) + " always gets through now"
                      : displayName(lastMsg(thread).from) + " is back to normal", undefined, 2500);
                  }
                }}
              >VIP</button>
            </div>
          </div>

          {/* N2 and N6: a file in an inbox is a chore in a costume. An
              invoice with a real amount becomes a bill; a .ics becomes
              events; anything else he has to deal with becomes a task.
              Money is never guessed from a filename. */}
          {(() => {
            const m = lastMsg(thread);
            const offer = attachOffer({ from: displayName(m.from), subject: thread.subject, body: cleanBody(m.body), attachments: m.attachments });
            if (!offer || attachDone) return null;
            const addIt = async () => {
              if (attachBusy) return;
              setAttachBusy(true);
              try {
                // THE BUTTON DOES THE THING (2026-08-25). This branch used
                // to fire "Open the attachment to add it · Your Calendar
                // handles .ics", mark the card done, and hide it: a button
                // labelled Add whose entire effect was to hand the job
                // back and withdraw the offer. The file states the title,
                // the date and the time; ics.ts reads them.
                if (offer.kind === "calendar") {
                  const read = await readIcsAttachment(m.id, offer.attachmentId);
                  if (!read?.event) {
                    // Law 1: unreadable means unreadable. It opens the
                    // file rather than inventing an appointment, and the
                    // card STAYS so the offer is not silently spent.
                    say("Couldn't Read That Invite · Opening the File", undefined, 3500);
                    if (offer.attachmentId) void openAttachment(m.id, offer.attachmentId, offer.filename ?? "invite.ics", "text/calendar");
                    return;
                  }
                  const { event: ev, count } = read;
                  const extra = count > 1 ? " · " + (count - 1) + " more in the file" : "";
                  if (ev.start && scheduleSvc) {
                    // THE ONE DOOR (2026-09-29): the same idempotent add the
                    // appointment card uses, keyed by the invitation's own UID
                    // when it has one, so a second tap, a reload or an updated
                    // invitation never makes a second event. A cancellation is
                    // reported and never written, and an update is NOT applied
                    // over an event that is already there.
                    const account = accountOfThread(thread.id) ?? "";
                    const cand = icsToCandidate(ev, { account, threadId: thread.id, messageId: m.id });
                    if (cand?.status === "cancelled") {
                      say("Invite Is Cancelled \u00b7 Nothing Added" + extra, undefined, 3500);
                      setAttachDone(true);
                      return;
                    }
                    const r = cand ? await addEmailMeetingOnce({ scheduleSvc, candidate: cand, threadId: thread.id, account, title: ev.title }) : null;
                    if (!r || r.status === "failed") { say(r?.message ?? "Couldn't Add It \u00b7 Nothing Was Saved", undefined, 3000); return; }
                    // The file left the time or the zone open: the card stays, and the file opens.
                    if (r.status === "incomplete") {
                      say(r.message + " \u00b7 Opening the File", undefined, 3500);
                      if (offer.attachmentId) void openAttachment(m.id, offer.attachmentId, offer.filename ?? "invite.ics", "text/calendar");
                      return;
                    }
                    say(r.message + extra, undefined, 3500);
                  } else if (tasks) {
                    // Law 2: an all-day invite has a date and no time.
                    // It stays a date rather than becoming a 9am nobody
                    // wrote down. E-30: one task per thread.
                    const dup = await findTaskForThread(tasks, thread.id);
                    if (dup) { sayAlreadyTask(dup); return; }
                    const id = await tasks.createTask(ev.title, { due: ev.date, fromThread: thread.id, source: madeBy("email", thread.id) });
                    if (!id) { say("Couldn't Add It · Nothing Was Saved", undefined, 3000); return; }
                    say("Added to Your Tasks · " + dayPhrase(ev.date, todayISO()) + extra, undefined, 3500);
                  } else {
                    return;
                  }
                  setAttachDone(true);
                  return;
                }
                // A bill is Money's, never a task (ledger hard rule 1): the
                // card files it in the ledger, keyed to this thread, with no
                // due date because the subject and body state none here.
                if (offer.kind === "bill" && offer.amount != null) {
                  if (!moneyLedger) { say("Money Isn't Available Right Now", undefined, 3000); return; }
                  const f = await fileEmailBill(moneyLedger, { vendor: displayName(m.from), amount: offer.amount, notes: offer.title }, thread.id);
                  sayFiled(f, f.status === "update" ? 12000 : 3000);
                  // An offer waiting on an answer stays; everything else is spent.
                  if (f.status === "added" || f.status === "duplicate") setAttachDone(true);
                  return;
                }
                // A card offering a write with no service behind it is a
                // button that does nothing, silently. The sheet's own file
                // legislated against this shape; this card never got it.
                if (!tasks) { say("Tasks Aren't Available Right Now", undefined, 3000); return; }
                // E-30: one task per thread.
                const dup = await findTaskForThread(tasks, thread.id);
                if (dup) { sayAlreadyTask(dup); return; }
                const id = await tasks.createTask(offer.title, { fromThread: thread.id, source: madeBy("email", thread.id) });
                // createTask returns null for blank text without throwing.
                if (!id) { say("Couldn't Add It · Nothing Was Saved", undefined, 3000); return; }
                say("Added to your tasks", undefined, 3000);
                setAttachDone(true);
              } catch {
                // Unwrapped before (2026-08-25): a throwing write produced
                // an unhandled rejection, no toast, and a card that stayed
                // put with no explanation.
                say("Couldn't Add It · Nothing Was Saved", undefined, 3000);
              } finally {
                setAttachBusy(false);
              }
            };
            // The row opens the file itself, when there is one to open; a
            // bill read off the subject has no file, so its row does the Add
            // (Dave 2026-09-15: "I want all rows clickable").
            const file = m.attachments.find((a) => a.filename === offer.filename);
            // 2026-10-05 (Dave, locked: clean rows, no pills): with a file to open, the row's sheet holds the offer's own
            // action first and the file beneath it; with none, the row's tap IS the action.
            const openIt = () => (file ? setOfferSheet(true) : void addIt());
            return (
              <div className="pad-x"><div className="card"><div className="row" {...rowDoor(openIt)}>
                <KindGlyph kind={kindOf(offer.kind)} />
                <div className="row-grow">
                  <div className="conn-name">{offer.title}</div>
                  <div className="conn-meta">{attachBusy ? "Adding…" : offer.sub}</div>
                </div>
                <div className="chev" />
              </div>
              {offerSheet && file && (
                <RowActionSheet
                  title={offer.title}
                  actions={[
                    { label: offer.action, onPick: () => void addIt() },
                    { label: "Open the File", onPick: () => void openAttachment(m.id, file.attachmentId, file.filename, file.mime) },
                  ]}
                  onCancel={() => setOfferSheet(false)}
                />
              )}
              </div></div>
            );
          })()}

          {/* The thread page's receipt carries the follow-up too (Update, for a
              bill already in Money at another amount): a toast whose action
              is not drawn is an offer nobody can take. */}
          {toast && (
            <div className="conn-status">
              <span>{toast}</span>
              {undo && (
                <button className="quiet-action msg-undo" onClick={() => { undo.run(); setUndo(null); setToast(null); }}>
                  {undo.label}
                </button>
              )}
            </div>
          )}
          {/* The page ends above the floating dock. */}
          <div className="msg-detail-tail" aria-hidden="true" />
        </div>
        {/* Brain Manual v1: the short-sample "save anyway" confirm, in the
            app's one action-sheet atoms. */}
        {voiceConfirm !== null && (
          <RowActionSheet
            title="Too short to learn much from - save anyway?"
            actions={[
              { label: "Save", onPick: () => { const t = voiceConfirm; setVoiceConfirm(null); void fileVoiceSample(t); } },
              { label: "Discard", onPick: () => setVoiceConfirm(null) },
            ]}
            onCancel={() => setVoiceConfirm(null)}
          />
        )}
        {emailFiling.sheet}
        {trashSheet}
        {triageSender && (
          <WhoIsThisSheet
            name={triageSender.name}
            onSave={(roles, note) => void saveSenderTriage(triageSender, roles, note)}
            onClose={() => setTriageSender(null)}
          />
        )}
      </div>
    );
  }

  // ---- list ----
  // EMAIL SECTIONS: the rows are narrowed to the chosen section BEFORE the
  // bucket split, so Needs You, Worth Knowing and Noise each show their share
  // of it and every thread keeps the bucket the sort gave it. A section that
  // was deleted since it was chosen reads as All. Local only: no AI, no Gmail.
  const activeSection = emailSections.sections.find((x) => x.id === sectionId) ?? null;
  const sectionRows = filterBySection(visibleRows, activeSection);
  const split = splitByBucket(sectionRows, effTriage);
  // Real deadlines: Needs You is ordered by when the sender said they need it.
  const needsYou = sortByDeadline(split.needsYou, effTriage);
  const { worthKnowing, noise } = split;
  // For You is a promise: it either shows sorted mail or it shows a calm
  // state. It never falls through to the wall.
  const forYou = filter === "triage" && results === null && ai.available;
  const showTriage = forYou && triaged;
  const restCount = worthKnowing.length + noise.length;
  const listRows = results !== null ? results : sectionRows;

  // A triaged row shows the gist and NOTHING else: the thread count is inbox
  // bookkeeping, and bookkeeping is exactly what the fold is removing.
  // E11 (2026-08-24): GIST FIRST. What the email wants from you leads the
  // row; who sent it drops to the eyebrow. The gist was already AI-written,
  // already scrubbed, already on the row, but it sat in the metadata slot
  // under the sender's name, so the eye caught "Nadia Brandt" and had to
  // read on to learn whether Nadia mattered today. Rows without a gist lead
  // with the subject, which is the same promise the catalog frame made: the
  // AI goes first only when it has something to say.
  //
  // E3: the unread dot becomes the rail, which also carries the deadline's
  // heat, so urgency is felt in the left margin before anything is read.
  // Picks are keyed by account AND thread id.
  const togglePick = (r: ThreadRow) => setPicked((cur) => {
    const next = new Set(cur ?? []);
    const k = rowKey(r);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });

  // `selectable` marks the fold's rows. In select mode their left column
  // swaps the rail for a checkbox and the row tap toggles instead of
  // opening; everything outside the fold is untouched, so select mode can
  // never archive something that needs you.
  const threadRow = (r: ThreadRow, gist?: string, _selectable = false, alwaysStrong = false) => {
    // SELECT IS ON THE MAIN LIST NOW (2026-09-29). It used to live inside the
    // expanded fold, so it could only ever reach Worth Knowing and Noise; in
    // select mode every row is a checkbox and a tap toggles. Nothing outside
    // select mode changes: tap opens, swipe acts. The safety is no longer "you
    // cannot select what needs you" but "selecting it, and deleting it, asks
    // once" (see moveToTrash).
    const selecting = picked !== null;
    // NEEDS YOU IS ALREADY A VERDICT (alwaysStrong). Gmail's raw unread flag
    // used to be the only thing that made a subject line pop; three of
    // Dave's four Needs You rows had already been read elsewhere and so
    // rendered in the same dim tone as their meta line. A section built by
    // triage, not by read status, should not let an unrelated flag decide
    // which of its own rows look important. Everything in it earned its
    // bold. Unread is WEIGHT, never a dot (EM2).
    const strong = r.unread || alwaysStrong;
    // EM3: the leading column is one decision, made in rowAnatomy.ts and
    // tested there, not a three-branch expression in JSX.
    const lead = leadFor({ from: r.from, fromEmail: r.fromEmail, bucket: effTriage[r.id]?.bucket, by: effTriage[r.id]?.by, displayName: displayName(r.from) });
    return (
    <MailSwipe
      key={r.id}
      label={displayName(r.from) || r.from}
      onArchive={() => archiveRow(r)}
      onDelete={() => void trashThread(r.id, r.account)}
      // E-28: only a Needs You row (alwaysStrong is that section's mark)
      // carries Later; a search hit or an All Mail row keeps two actions.
      {...(alwaysStrong && !selecting ? { onLater: () => setLaterFor(r) } : {})}
    >
    {/* THE MAIL ROW (EM2 to EM4, Dave's picks 2026-09-12, against the
        approved harness): one anatomy wherever a thread row renders. A 34px
        lead slot; line one is the sender, the VIP star, and either the time
        or the deadline chip at the right, never both; line two is the gist
        or the subject, bold only when unread, with the account as small
        caps after it, text and not a pill. Still a .row, so the card's
        hairlines, press state and tap height are the same as every grouped
        list in the app; mail-rows.css only says what sits inside. */}
    <div className="row mrow" {...pressable(() => (selecting ? togglePick(r) : void openThread(r.id)))}
      aria-pressed={selecting ? picked!.has(rowKey(r)) : undefined}>
      {/* C-50 (Astra, 2026-09-12): the Remember star leads the row. */}
      {!selecting && <EntityStar entityType="mail_thread" entityId={r.id} title={r.subject} />}
      <span className="mlead">
        {selecting ? (
          <span className={"cb" + (picked!.has(rowKey(r)) ? " on" : "")} aria-label={picked!.has(rowKey(r)) ? "Picked" : "Not picked"}>{picked!.has(rowKey(r)) ? "\u2713" : ""}</span>
        ) : lead.kind === "rail" ? (
          // 8A: a machine keeps the rail, lit only for a DEADLINE the sender
          // stated and never for mere unreadness. It sits centred in the
          // same slot a face would, so a list that mixes people and machines
          // shares one text edge (the Custom Ink / GitHub stagger).
          <><KindGlyph kind="mail" /><span className={"mrail" + (lead.railTone === "warn" ? " due" : "")} aria-label={r.unread ? "unread" : undefined}></span></>
        ) : (
          // 8A: a person gets a face. Warm, stable per sender, and big
          // enough that your eyes triage the list before your brain reads.
          <span className={"mface cat-bg-" + lead.face} aria-hidden="true">{lead.initial}</span>
        )}
      </span>
      <div className="ms">
        <div className="mline1">
          <span className={"mfrom" + (strong ? " strong" : "")}>{displayName(r.from)}</span>
          {/* N4: a VIP is marked where he reads, not buried in a setting. */}
          {isVip(r.fromEmail, vips) && <span className="mstar" aria-label="Always gets through">{"\u2605"}</span>}
          {/* ONE VOCABULARY FOR ONE FIELD (2026-08-25): the deadline runs
              through byLabel, the same words the Today card uses. UP-MIND-12:
              the deadline IS the chip, and when the sentence behind it was
              found verbatim the chip takes a tap and shows those words. It
              stands in the time's place; the two never render together. */}
          {effTriage[r.id]?.by
            ? <EvidenceChip
                className={"mdue" + (byRank(effTriage[r.id]!.by) >= 900 ? " soft" : "")}
                label={labelFor(byLabel(effTriage[r.id]!.by), effTriage[r.id]!.byEv)}
                evidence={effTriage[r.id]!.byEv}
                onOpenSource={(msgId) => void openThread(r.id, msgId)}
              />
            : <span className="mwhen">{fmtWhen(r.dateMs)}</span>}
        </div>
        <div className={"mline2" + (strong ? " strong" : "")}>
          {gist ?? <span data-sentence>{r.subject}</span>}{!gist && r.count > 1 && <><span className="sched-sep">{"\u00b7"}</span><b>{r.count}</b></>}
          {g.accounts.length > 1 && r.account && <span className="macct">{acctLabel(r.account)}</span>}
        </div>
      </div>
    </div>
    </MailSwipe>
    );
  };

  return (
    <div className={"screen ruled " + pushCls} key="list">
      {/* THE COMPOSE DOOR IS THE HEAD'S ONE CAPSULE, NOT A 32px CIRCLE IN THE BAR (Dave 2026-10-05): the same HeadAdd every
          Life page and Notes draw, beside the large title where their options control sits. Its accessible name stays "New Message". */}
      <PageHeader title="Email" lead="What came in, and who it came from." headActions={<HeadAdd label="New Message" onClick={startCompose} />} />
      {/* The hold(s). It is the whole point of undo-send that this is loud,
          reachable, and honest about what is happening: a held or scheduled
          message has NOT gone yet, and Undo puts him back in the composer
          where he was. Failed items stay visible too, with a Retry, rather
          than vanishing -- nothing in the outbox is ever silently dropped. */}
      {outbox.map((item) => (
        <SendHold
          key={item.id}
          item={item}
          onUndo={() => pullBackToCompose(item.id)}
          onNow={() => sendNowFor(item.id)}
          onRetry={() => retrySend(item.id)}
          onEdit={() => pullBackToCompose(item.id)}
          onDiscard={() => discardSend(item.id)}
        />
      ))}
      {/* E-38 (Dave's picks 2026-09-12): while windows are on, one quiet
          line under the title says the next thing that happens to the door.
          The control itself (the tripwire defused 2026-08-22: it opens the
          editor, never turns anything on) lives in Tools at the foot of the
          page now, with the other things that are not today's mail. */}
      {windows.on && windowStatusLine(windows, new Date()) && (
        <div className="mwin">{windowStatusLine(windows, new Date())}</div>
      )}
      {/* E-28: the Later picker for a Needs You row. */}
      {trashSheet}
      {laterFor && (
        <LaterSheet
          who={displayName(laterFor.from)}
          today={todayISO()}
          onPick={(p) => void laterRow(laterFor, p)}
          onClose={() => setLaterFor(null)}
        />
      )}
      {editWindows && !curtained && (
        <WindowsSheet
          initial={windows}
          mirror={windowsMirror}
          onSave={applyWindows}
          onTurnOff={windows.on ? () => applyWindows({ ...windows, on: false }) : undefined}
          onClose={() => setEditWindows(false)}
        />
      )}
      {/* THE FIRST SCREEN ASKS ONE QUESTION (EM1, Dave's picks 2026-09-12).
          Search and the account chips draw on the All view, where the
          harness puts them; For You opens on the outcome switch. An account
          filter already set stays visible on For You so the counts it
          narrows (EM8) are never narrowed by something off screen. */}
      {!forYou && <div className="pad-x">
        <input
          className="msg-input msg-search" placeholder="Search All Mail" value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (!e.target.value.trim()) setResults(null);
          }}
          onFocus={() => setSearchFocus(true)}
          onBlur={() => setTimeout(() => setSearchFocus(false), 150)}
          onKeyDown={(e) => { if (e.key === "Enter") void runSearch(); }}
        />
        {/* UP-MIND-15: what you looked for before, on focus, before you have
            typed anything. Only searches that actually found something. */}
        {searchFocus && !search.trim() && recents.length > 0 && (
          <div className="chip-row">
            {recents.map((r) => (
              <button key={r} type="button" className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => { setSearch(r); void runSearch(r); }}>{r}</button>
            ))}
          </div>
        )}
        {/* N11 (2026-08-20): the same box answers a different question. Search
            finds threads; this finds the sentence HE wrote, with the date. */}
        {search.trim() && ai.available && (
          <button className="row-act" disabled={saidBusy} onClick={() => void askWhatISaid()}>
            {saidBusy ? "Reading your sent mail…" : "What Did I Say About This?"}
          </button>
        )}
      </div>}
      {said !== null && (
        <div>
        {/* The clear is on the section head, never at the foot of the card (Dave 2026-10-05, locked). */}
        <div className="sh2 sh2-quiet"><span className="t">What You Said</span><button className="see-all pill-action" onClick={() => setSaid(null)}>Clear</button></div>
        <div className="pad-x"><div className="card">
          {said.length === 0 ? (
            <div className="row"><div className="row-grow"><div className="conn-meta">{saidEmpty("")}</div></div></div>
          ) : said.map((h, i) => (
            <div className="row" {...pressable(() => void openThread(h.threadId))} key={h.threadId + i}>
              <KindGlyph kind="mail" />
              <div className="row-grow">
                <div className="conn-name">&ldquo;{h.quote}&rdquo;</div>
                {/* A neutral date is small caps (§AM R8), and .facts draws
                    the dot (R6). */}
                <Facts facts={[{ text: monthDay(h.dateISO), tone: "date" }, { text: h.subject }]} />
              </div>
              <div className="chev" />
            </div>
          ))}
        </div></div>
        </div>
      )}
      {g.accounts.length > 1 && (!forYou || acctFilter !== null) && (
        <div className="pad-x msg-chips">
          <button className={"chip" + (acctFilter === null ? " on" : "")} aria-pressed={acctFilter === null} onClick={() => setAcctFilter(null)}>All Accounts</button>
          {g.accounts.filter((a) => a.mail).map((a) => (
            <button key={a.email} className={"chip" + (acctFilter === a.email ? " on" : "")} aria-pressed={acctFilter === a.email} onClick={() => setAcctFilter(a.email)}>
              {acctLabel(a.email)}
            </button>
          ))}
        </div>
      )}
      <div className="pad-x msg-chips msg-views">
        {ai.available && (
          <button className={"chip" + (filter === "triage" ? " on" : "")} aria-pressed={filter === "triage"} onClick={() => setFilter("triage")}>For You</button>
        )}
        <button className={"chip" + (filter === "all" ? " on" : "")} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</button>
        <button className={"chip" + (filter === "drafts" ? " on" : "")} aria-pressed={filter === "drafts"} onClick={() => setFilter("drafts")}>
          {/* E-25: the real count, or 25+ once any account hit its cap. */}
          Drafts {draftsLoaded && drafts.length > 0 ? "(" + (draftsCapped ? "25+" : drafts.length) + ")" : ""}
        </button>
        {/* SELECT, ON THE MAIN LIST (2026-09-29). It opens the fold too, so
            every bucket is reachable: Needs You, Worth Knowing and Noise. */}
        {filter !== "drafts" && results === null && (
          <button className={"chip" + (picked !== null ? " on" : "")} aria-pressed={picked !== null}
            onClick={() => { if (picked === null) { setPicked(new Set()); setRestOpen(true); } else setPicked(null); }}>Select</button>
        )}
      </div>
      {picked !== null && filter !== "drafts" && results === null && (() => {
        // Only what is on screen: a fold that is shut, or a section filter
        // that hides a row, hides it from Select All Shown too. (Clean Out is
        // the whole-inbox tool; this is the list in front of you.)
        // 2026-10-04: and the outcome switch hides it too. Needs You is drawn
        // only while its outcome is the one showing, so with Waiting On or
        // Nothing Owed up, Select All Shown picked rows nobody could see and
        // Archive N moved them. The same test the list is drawn by.
        const needsDrawn = outcomeShown(outcome, needsYou, waiting, decideFor) === "needs";
        // 2026-10-05: and Worth Knowing and Noise are drawn only behind the
        // fold (restOpen), the machines line (noiseOpen) and, for a sender
        // with 3+ rows, the group (noiseGroups). Select opens the fold but
        // not the others, so Select All Shown picked Noise nobody could see
        // and Archive N moved it. Same gates as the list below.
        const noiseDrawn = (() => {
          if (!restOpen || !noiseOpen) return [];
          const { groups, loose } = collapseNoise(noise);
          return [...groups.flatMap((g) => (noiseGroups[g.key] ? g.rows : [])), ...loose];
        })();
        const shown = forYou && showTriage
          ? [...(needsDrawn ? needsYou : []), ...(restOpen ? worthKnowing : []), ...noiseDrawn]
          : listRows;
        const mine = shown.filter((r) => picked.has(rowKey(r)));
        return (
          <div className="pad-x mail-select-bar">
            <span className="conn-meta sel-count">{lineCase(mine.length + " selected")}</span>
            <button className="quiet-action" onClick={() => setPicked(new Set(shown.map(rowKey)))} disabled={shown.length === 0}>Select All Shown</button>
            <button className="quiet-action" onClick={() => setPicked(null)}>Done</button>
            <div className="sel-acts">
              <button className="btn btn-secondary" onClick={() => void archivePicked(shown)} disabled={mine.length === 0 || trashing}>
                {mine.length === 0 ? "Archive" : lineCase("Archive " + mine.length)}
              </button>
              {/* 11B: the other half of the job. Archive keeps it in the
                  account; delete moves it to Trash (30 days, one Undo). */}
              <button className={"btn " + (mine.length === 0 ? "btn-secondary" : "btn-danger")} onClick={() => void deletePicked(shown)} disabled={mine.length === 0 || trashing}>
                {mine.length === 0 ? "Delete" : lineCase("Delete " + mine.length)}
              </button>
            </div>
          </div>
        );
      })()}
      {/* EMAIL SECTIONS: All plus one chip per saved section; nothing at all
          until one exists. Not on Drafts or a search, which are not this
          list. */}
      {filter !== "drafts" && results === null && (
        <SectionFilterBar sections={emailSections.sections} activeId={activeSection?.id ?? null} onChange={onSectionChange} />
      )}
      {error && <div className="pad-x conn-error">{error}</div>}
      {/* One line per account that could not be read, each naming the account
          it is about. The full address, not acctLabel: two gmail accounts
          both shorten to "gmail", which is the ambiguity this is here to end.
          Named only when there is more than one account to tell apart, the
          same condition every other account label on this screen uses. */}
      {mailFailures.map((f) => (
        <div className="pad-x conn-error" key={f.email}>
          {g.accounts.length > 1 ? f.email + " · " + f.why : f.why}
        </div>
      ))}
      {searching && <div className="pad-x conn-status">Searching everything…</div>}
      {/* E13: the sort renders the first batch and keeps working, so the list
          below is real but incomplete. Saying so is the difference between
          "that is everything" and "that is everything so far". Disappears the
          moment the count catches up. */}
      {sortProg && sortProg.done < sortProg.total && triageState === "ready" && (
        <div className="pad-x sort-strip">
          <div className="conn-meta">{lineCase(sortProg.done + " of " + sortProg.total + " sorted")}</div>
          <div className="sort-bar" role="presentation">
            <span className="sort-bar-fill" style={{ width: (sortProg.done / sortProg.total) * 100 + "%" }} />
          </div>
        </div>
      )}

      {/* UP-MIND-09: THE THREADS THAT WERE WAITING FOR THIS.
          Two states, and both matter.

          At a desk: they come back TOGETHER, at the top, longest-waiting
          first, before the person starts triaging anything new. That is the
          whole promise -- the thread deferred on the phone is the first thing
          on the laptop.

          Not at a desk: one quiet line, so the count is never invisible.
          NEVER LOST is the law; a set-aside thread the person cannot see the
          shape of is mark-unread with extra steps. It does not link, badge,
          or escalate, because the person already said "not here" and
          answering that with a prod is the nagging this feature refuses. */}
      {results === null && filter !== "drafts" && deskCount(desk) > 0 && (
        atADesk && deskWaiting.length > 0 ? (
          <>
            <div className="sh2 sh2-quiet"><span className="t">For a Desk</span><span className="n">{deskWaiting.length}</span></div>
            <div className="list-flat">{deskWaiting.map((r) => threadRow(r))}</div>
          </>
        ) : (
          <div className="pad-x conn-meta">{deskLine(desk)}</div>
        )
      )}

      {filter === "drafts" ? (
        draftsBusy && !draftsLoaded ? (
          /* A LOAD IS NOT AN EMPTY STATE (2026-09-20, the states sweep). Both
             of these were an .empty-state whose title was the literal word
             "Loading...", which is the one thing an empty state must never
             say: it reports that there is nothing here, on a screen that does
             not know yet. The app has had SkeletonRows for this since the
             first iOS pass and sixteen other lists use it. The file knew the
             law too -- the B14 note about the empty state carrying its action
             is four lines below this one. */
          <SkeletonRows />
        ) : drafts.length === 0 ? (
          <div className="pad-x"><div className="card"><div className="empty-state">
            <div className="empty-icon"><Mail className="ic cat-fg-teal" /></div>
            <div className="empty-title">No Drafts</div>
            {/* B14: the empty state carries its action (the app's own law). */}
            <button className="btn btn-secondary" onClick={startCompose}>New Email</button>
          </div></div></div>
        ) : (
          <div><div className="list-flat">
            {drafts.map((d) => (
              <div className="row" {...pressable(() => void openDraft(d.id, d.account))} key={d.id}>
                <KindGlyph kind="mail" />
                <div className="row-grow">
                  {/* The raw To header used to sit here: "Marcus Delaney
                      <marcus@northlake.org>", and the whole comma-joined
                      header for a multi-recipient draft (2026-08-25). */}
                  <div className="conn-name">{draftTo(d.to)}</div>
                  {/* §AK R1: a draft with no subject has no line, never a
                      "(no subject)" placeholder. */}
                  {d.subject.trim() !== "" && <div className="conn-meta" data-sentence>{d.subject}</div>}
                </div>
              </div>
            ))}
          </div></div>
        )
      ) : loading && rows.length === 0 ? (
        <SkeletonRows />
      ) : (error || mailDown) && rows.length === 0 && results === null ? (
        // EMAIL-F-04 (2026-09-05): a load that FAILED with nothing in hand is
        // an error state, never "Inbox Is Quiet" or "Inbox Empty" (For You
        // would otherwise sit on "Reading Your Inbox" for good, since a
        // failed fetch never starts a sort). The sentence itself is the
        // conn-error line above this; the card carries the way back.
        // 2026-09-06: `mailDown`, not any mail failure. One of two accounts
        // refusing is not "couldn't reach your mail", and this card used to
        // claim it was whenever the account that DID answer was empty.
        <div className="pad-x"><div className="card"><div className="empty-state">
          <div className="empty-icon"><Mail className="ic cat-fg-teal" /></div>
          <div className="empty-title">Couldn’t Reach Your Mail</div>
          <div className="empty-sub">Nothing Lost · Nothing Here Was Changed</div>
          <div className="conn-action">
            <button className="btn btn-secondary btn-block" onClick={() => void loadThreads(undefined, true)}>Try Again</button>
            {onOpenConnections && <button className="quiet-action" onClick={onOpenConnections}>Open Connections</button>}
          </div>
        </div></div></div>
      ) : forYou && !triaged ? (
        // The two calm states. Neither one ever shows unsorted mail.
        triageState === "failed" ? (
          <div className="pad-x"><div className="card"><div className="empty-state">
            <div className="empty-icon"><Mail className="ic cat-fg-teal" /></div>
            <div className="empty-title">Couldn’t Sort Your Mail</div>
            <div className="empty-sub">Nothing Lost · All Still Here</div>
            {triageWhy && <div className="msg-guard">{triageWhy}</div>}
            <div className="conn-action">
              {/* 2026-09-02: a failed sort had no way to run again short of
                  leaving the tab. Try Again re-runs the same sort over the
                  rows already loaded; Show All Mail stays the way out. */}
              <button className="btn btn-secondary btn-block" onClick={() => { setTriageWhy(""); setTriageState("pending"); void runTriage(rows, true); }}>Try Again</button>
              <button className="quiet-action" onClick={() => setFilter("all")}>Show All Mail</button>
            </div>
          </div></div></div>
        ) : (
          <div className="pad-x"><div className="card"><div className="empty-state">
            <div className="empty-icon"><Mail className="ic cat-fg-teal" /></div>
            <div className="empty-title">Reading Your Inbox</div>
            {/* E13: the wait was open-ended, which is the part that made it
                feel long. The number is real: `total` is how many threads
                actually need sorting and `done` counts batches attempted. */}
            <div className="empty-sub">
              {sortProg ? lineCase(sortProg.done + " of " + sortProg.total + " sorted") : "Sorting your mail"}
            </div>
            {sortProg && sortProg.total > 0 && (
              <div className="sort-bar" role="presentation">
                <span className="sort-bar-fill" style={{ width: (sortProg.done / sortProg.total) * 100 + "%" }} />
              </div>
            )}
            {/* Never trapped: the way out is on screen the whole time. */}
            <button className="quiet-action" onClick={() => setFilter("all")}>Show All Mail Instead</button>
          </div></div></div>
        )
      ) : activeSection && results === null && visibleRows.length > 0 && sectionRows.length === 0 ? (
        // EMAIL SECTIONS: only the loaded mail was searched, and the way to
        // load more stays here.
        <SectionNoMatch atEnd={atEnd} busy={loading} onLoadMore={loadMore} onShowAll={() => onSectionChange(null)} />
      ) : results !== null || !showTriage ? (
        // Search results, the All chip, or triage unavailable: honest threaded list.
        listRows.length === 0 ? (
          <div className="pad-x"><div className="card"><div className="empty-state">
            <div className="empty-icon"><Mail className="ic cat-fg-teal" /></div>
            {/* EMAIL-F-18 (2026-09-05): "Inbox Empty" off a page of 30 was a
                claim about Gmail this screen had no way to make. It waits
                for an account to answer short before making it. */}
            <div className="empty-title">{results !== null ? "No Matches" : atEnd ? "Inbox Empty" : "Nothing More Loaded"}</div>
            {results === null && !atEnd && (
              <>
                <div className="empty-sub">Everything loaded is dealt with {"\u00b7"} There may be more in your inbox</div>
                <button className="quiet-action" disabled={loading} onClick={loadMore}>{loading ? "Loading…" : "Load More"}</button>
              </>
            )}
            {/* B14: a failed search that offers nothing is a dead end six
                inches from the box that caused it. */}
            {results !== null && (
              <button className="quiet-action" onClick={() => { setSearch(""); setResults(null); }}>Clear the Search</button>
            )}
          </div></div></div>
        ) : (
          <>
            {/* UP-MIND-15 (2026-09-05): when the query was a name, the hits
                are grouped under the people they are with, best-known
                first, so "marco" answers "here is Marco" rather than
                "here are eighteen strings". A plain query keeps the plain
                list, which is most searches. */}
            {results !== null && results.length > 0 && searchWho ? (
              groupByPerson(results, searchPeople).map((grp) => (
                <div key={grp.email || grp.name}>
                  <div className="sh2 sh2-quiet"><span className="t">{grp.name}</span><span className="n">{grp.rows.length}</span></div>
                  <div className="list-flat">{grp.rows.map((r) => threadRow(r))}</div>
                </div>
              ))
            ) : (
              <div><div className="list-flat">{listRows.map((r) => threadRow(r))}</div></div>
            )}
            {/* EMAIL-F-18: search results are their own complete answer, so
                they keep the plain floor; the inbox gets the honest one. */}
            {results !== null
              ? <ListFloor>{"That\u2019s Everything" + (g.accounts.length > 1 ? " in " + (acctFilter ? acctLabel(acctFilter) : "All Accounts") : "") + "."}</ListFloor>
              : mailFloor()}
          </>
        )
      ) : (
        <>
          {rows.length === 0 && (
            <div className="pad-x"><div className="card"><div className="empty-state">
              <div className="empty-icon"><Mail className="ic cat-fg-teal" /></div>
              {/* EMAIL-F-18: quiet is a fact about the inbox; this screen
                  only knows it once an account has answered short. */}
              <div className="empty-title">{atEnd ? "Inbox Is Quiet" : "Nothing More Loaded"}</div>
              {!atEnd && <button className="quiet-action" disabled={loading} onClick={loadMore}>{loading ? "Loading…" : "Load More"}</button>}
            </div></div></div>
          )}
          {/* N14: once a week, everything nobody chased. Needs-you is NEVER
              in the set, whatever its age, and neither is unsorted mail:
              not having read something is not evidence about it. */}
          {(() => {
            if (closeDone) return null;
            const set = closeCandidates(visibleRows, effTriage, vips, Date.now()); // E-29
            // 9A: the clock OR the pile. Three weeks of avoidance should not
            // have to wait for Sunday; that wait is the avoidance loop with
            // the app's help.
            if (!amnestyDue(set, todayISO(), lastClose())) return null;
            return (
              // 9A: THE AMNESTY. The offer names the AGE, never a verdict on
              // the person: "17 threads older than two weeks", not "17 you
              // ignored". The promise under it is the whole reason a one-tap
              // bulk action is safe to take, so it is stated in full.
              // Row tap LISTS what would close; only the pill archives
              // (Dave 2026-09-15: "I want all rows clickable").
              //
              // §AK R1 (2026-09-26): the row spends its one grey on WHO, by
              // name (the title already carries the count). The promise is a
              // note, not a second grey under the title, so it sits under the
              // card as the group-footer note, still stated in full.
              <>
              {/* THE ACTION IS ON THE HEAD (Dave 2026-10-05, locked: a section-level action lives in the section head, never
                  inside a card). The card below is the list the row opens; the capsule beside the title closes it. */}
              <div className="sh2 sh2-quiet">
                <span className="t">Old Mail</span>
                <button className="see-all pill-action" onClick={() => { void (async () => {
                  const ids = set.ids;
                  const kept = rows.filter((r) => ids.includes(r.id));
                  setRows((rs) => rs.filter((r) => !ids.includes(r.id)));
                  // THE WRITES DECIDE, NOT THE OFFER (2026-08-25). This marked
                  // the week closed BEFORE the awaits and reported set.count,
                  // which is the size of the offer. Every per-thread failure
                  // went into an empty catch, so a fortnight of mail could
                  // stay exactly where it was and the offer would not come
                  // back for another week to say so.
                  const { ok, failed } = await settleAll(ids, (id) => apiFor(accountOfThread(id))?.modifyThread(id, [], ["INBOX"]));
                  if (failed.length) {
                    const back = kept.filter((r) => failed.includes(r.id));
                    setRows((rs) => [...back, ...rs.filter((x) => !failed.includes(x.id))].sort((a, b) => b.dateMs - a.dateMs));
                  }
                  // Only a week that actually closed counts as closed.
                  if (ok.length) { markClosed(todayISO()); setCloseDone(true); }
                  // EMAIL-F-08 (2026-09-05): "Close It Out promises Undo for
                  // a week and has no undo." The card says "Undo for a week"
                  // and this was a bare toast for four seconds. Both halves
                  // of the promise are here now: the Undo button every other
                  // batch archive in this file offers (same shape as
                  // archivePicked), and the batch remembered for seven days
                  // so Standing Rules can put it back long after the toast.
                  const back = kept.filter((r) => ok.includes(r.id));
                  if (ok.length) saveClosedBatch(todayISO(), back.map((r) => ({ id: r.id, account: r.account })));
                  say(
                    settleLine(ok.length, failed.length, ARCHIVE_WORDS) + (ok.length && !failed.length ? " · Still searchable in Gmail" : ""),
                    ok.length ? {
                      label: "Undo",
                      run: () => void (async () => {
                        setRows((rs) => [...back, ...rs.filter((x) => !ok.includes(x.id))].sort((a, b) => b.dateMs - a.dateMs));
                        const put = await settleAll(back, (r) => apiFor(r.account)?.modifyThread(r.id, ["INBOX"], []));
                        clearClosedBatch();
                        setClosedBatch(null);
                        setCloseDone(false);
                        if (put.failed.length) say(settleLine(put.ok.length, put.failed.length, RESTORE_WORDS));
                      })(),
                    } : undefined,
                  );
                  setClosedBatch(loadClosedBatch());
                })(); }}>Close It Out</button>
              </div>
              <div className="pad-x"><div className="card"><div className="row" {...rowDoor(() => setAmnestyOpen((v) => !v))}>
                <div className="row-grow">
                  <div className="conn-name">{amnestyLine(set)}</div>
                  <div className="conn-meta">{closeWho(set)}</div>
                </div>
                <div className="chev" />
              </div>
              {amnestyOpen && rows.filter((r) => set.ids.includes(r.id)).map((r) => (
                <div className="row" key={r.id} {...pressable(() => void openThread(r.id))}>
                  <KindGlyph kind="mail" />
                  <div className="row-grow">
                    <div className="conn-name truncate" data-sentence>{r.subject}</div>
                    <div className="conn-meta truncate">{displayName(r.from)}</div>
                  </div>
                  <div className="chev" />
                </div>
              ))}
              </div></div>
              <div className="pad-x"><div className="input-hint">{amnestyPromise()}</div></div>
              </>
            );
          })()}

          {/* E-25: the reply he was in the middle of, first. The device's
              own autosave (E-26) with a thread and words in it; Gmail
              Drafts is not consulted, because this is the one that would
              otherwise be lost. */}
          {(() => {
            const cont = continuableReply(localDrafts);
            if (!cont) return null;
            const who = displayName(cont.draft.to.split(",")[0]?.trim() || "");
            // §AM R5: "To Marcus" and the subject were two greys on one
            // line. The person moves up into the title, so the sub is the
            // subject alone.
            return (
              <NoticeCard
                icon={<CornerUpLeft className="ic" />}
                tone="cat-fg-graphite"
                uniform={false}
                title={who ? "Your Reply to " + who : "Continue Your Reply"}
                sub={cont.draft.subject.trim() ? <Facts facts={[{ text: cont.draft.subject }]} /> : undefined}
                action={{ label: "Open It", onClick: () => continueLocalDraft(cont.key) }}
                onOpen={() => continueLocalDraft(cont.key)}
                alt={{ label: "Throw it away", onClick: () => { clearLocalDraft(cont.key); setLocalDrafts(loadLocalDrafts()); } }}
              />
            );
          })()}
          {(() => {
            // The switch: only outcomes that have anything, counts on the
            // labels, and a selection that has emptied falls to the first
            // live one. Never renders a zero.
            const rungsAll = waiting.map((w) => ({ w, d: decideFor(w) }));
            const counts: Record<Outcome, number> = {
              needs: needsYou.length,
              waiting: rungsAll.filter((r) => r.d.ask !== "nothing").length,
              owed: rungsAll.filter((r) => r.d.ask === "nothing").length,
            };
            const live = (Object.keys(OUTCOME_LABEL) as Outcome[]).filter((o) => counts[o] > 0);
            if (live.length === 0) return null;
            const cur = live.includes(outcome) ? outcome : live[0]!;
            return (
              <div className="pad-x outcome-seg">
                <div className="segmented" role="tablist" aria-label="Outcome">
                  {live.map((o) => (
                    <button key={o} role="tab" aria-selected={o === cur}
                      className={"seg" + (o === cur ? " active" : "")}
                      onClick={() => { if (o !== cur) pickOutcome(o); }}>
                      {OUTCOME_LABEL[o]}<span className="seg-n">{counts[o]}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
          {needsYou.length > 0 && outcomeShown(outcome, needsYou, waiting, decideFor) === "needs" && (
            <>
              {/* E14 (2026-08-23): the verb rides the head.
                  It used to live in a promo card above the whole list that
                  spent a badge, a title and a sub saying three things: the
                  count (which the head can carry), "everything else is filed
                  below" (which the fold below already says by existing), and
                  the verb. A whole card of height for one button. */}
              {/* E14's verb moved again (2026-08-26): off the head and onto
                  the Mission Deck above, where it is the biggest thing on
                  the tab instead of the smallest. The head keeps the count. */}
              {/* I3 REACHES EMAIL (Dave 2026-08-29, approved off a rendered
                  before/after). That law -- "SIX identical red heads down one
                  screen; when every head shouts, none of them does" -- was
                  written in August and applied to Today, which keeps exactly
                  one accent head (Now). Email was never swept: three bare
                  .sh2 heads, three accent labels, three dotted red rules,
                  none of them the reason you opened the tab. The mode deck
                  above already says where to start, so no head here needs to
                  compete with it and all three recede into a spine. */}
              {/* E-02 (Dave's picks 2026-09-12): the Sweep is the section's
                  head action, a capsule at the far right carrying its own
                  estimate, in place of the Mission Deck card that used to
                  sit above the whole page. The switch above counts the
                  section; the head names it and holds its one verb, which
                  is the shape every other head with an action wears. */}
              <div className="sh2 sh2-quiet">
                <span className="t">Needs You</span>
                {/* The estimate is a fact beside the capsule, and the capsule is the verb alone (Dave 2026-10-05: no dot typed
                    into a capsule label). The aria-label keeps the whole promise for a screen reader. */}
                <span className="n fact est">{sweepEstimate(needsYou.length)}</span>
                <button className="see-all pill-action" aria-label={"Sweep, " + sweepEstimate(needsYou.length)} onClick={() => { setDeckRows(needsYou); setView("deck"); }}>Sweep</button>
              </div>
              <div className="pad-x"><div className="card list-card-ruled">
                {needsYou.map((r) => threadRow(r, effTriage[r.id]?.gist, false, true))}
              </div></div>
              {/* L2: the list ends somewhere and says so. This floor once
                  carried count={restCount}, which printed "27 more are
                  waiting for next time" under a COMPLETE list of three:
                  those 27 were The Rest, a different list with its own pill
                  a scroll below. A floor may only count what it is the
                  floor OF.
                  E-04 (2026-09-12): and it may only claim "every one" once
                  an account has answered short. Off a full page it says what
                  it is showing and offers the next page, the same honesty
                  the All list's floor already keeps (EMAIL-F-18). */}
              {atEnd ? (
                <ListFloor>That&rsquo;s Every One That Needs You.</ListFloor>
              ) : (
                <ListFloor>
                  <>
                    <div>That&rsquo;s Every One Loaded So Far.</div>
                    <button className="quiet-action" disabled={loading} onClick={loadMore}>{loading ? "Loading…" : "Load More"}</button>
                  </>
                </ListFloor>
              )}
            </>
          )}
          {waiting.length > 0 && (() => {
            const shown = outcomeShown(outcome, needsYou, waiting, decideFor);
            if (shown !== "waiting" && shown !== "owed") return null;
            // Dave, 2026-08-21: "Email buttons suck. Make them useful."
            // They were useless for two reasons, both visible here.
            //
            // One: every thread in a real inbox is weeks old, so every row
            // hit the top rung and five rows wore the same button. Now the
            // top rung splits on whether a phone number exists, so a Call
            // dials and an Ask To Call admits it is writing an email.
            //
            // Two: the reason ("Email isn't working here") was printed on
            // every row. A sentence that is true of the whole section is
            // said once, by the section.
            // THE ASK DECIDES THE ACTION (2026-08-21, Dave: "the email buttons
            // are not working properly they will all say the exact same action
            // instead of appropriate ones"). Every row in a real inbox is weeks
            // old, so a ladder keyed on the WAIT put every row on the same rung
            // and printed the same button four times. The wait now sets the
            // tone of the draft; what you are OWED sets the button.
            const rungs = waiting.map((w) => ({ w, d: decideFor(w) }));
            // A receipt owes you nothing and was never a thread you are waiting
            // on. It leaves the list rather than wearing a button that lies.
            const owed = rungs.filter((r) => r.d.ask !== "nothing");
            const unowed = rungs.filter((r) => r.d.ask === "nothing");
            return (
            <>
              {shown === "waiting" && owed.length > 0 && (<>
              {/* E1 (2026-08-23): the count moved onto the head and the
                  standing sentence under it went away. It said "all of these
                  are past the point where another email helps" on every
                  render where every row was firm, which in a real aged inbox
                  is every render. Permanent helper text is not help.
                  2026-09-02: the switch above names and counts the section;
                  the head stays only as the slot the deck's controls use. */}
              <div className="sh2 sh2-quiet outcome-head">
                <span className="t">Waiting On</span>
                {/* E-35: the list is capped at five (waiting.ts); at the cap,
                    the rest is one search away, on the same sent-mail read. */}
                {waiting.length >= 5 && (
                  <button className="see-all pill-action" onClick={() => { setFilter("all"); setSearch("in:sent newer_than:90d"); void runSearch("in:sent newer_than:90d"); }}>See All</button>
                )}
                {/* E6: one decision on screen, nothing else. Not a batch
                    verb, which this head is forbidden (a batch here would
                    send real emails); each card still takes its own tap. */}
                {/* WAVE 4, DUPLICATE DOORS (2026-08-29). "One at a Time"
                    used to sit here AND as a launcher row a few hundred
                    lines up, same label, same setWaitDeck(0), same gate
                    (owed.length > 1 both times, computed from the identical
                    filter). Two buttons, one destination, one screen. The
                    launcher wins because it carries the count and the oldest
                    wait, which is the fact that decides whether you start;
                    this one carried nothing but its own name. */}
              </div>
              {/* E5: banded by age, because age is this section's organizing
                  fact, and the label on the band is what lets the number
                  leave every row. E2: THE ASK LEADS. The verb was a pill at
                  the row's far edge; it is the headline now, because "Open a
                  Dispute" is the decision and "Summitgear" is only context.
                  The tone that used to color a number colors the rail. */}
              {waitDeck !== null && owed.length > 0 ? (() => {
                const i = Math.min(waitDeck, owed.length - 1);
                const { w, d } = owed[i]!;
                const advance = () => setWaitDeck(i + 1 < owed.length ? i + 1 : null);
                // §AM R3/R8: the wait takes the rail's heat. Past the point
                // an email helps is red, weeks is amber, and a calm wait is a
                // neutral time in small caps. The dot between the facts is
                // drawn by .facts, never typed (R6). The toned age goes
                // FIRST and the name last: only the last fact shrinks, and a
                // name can be a whole email address, which used to squeeze
                // the age to "5..." and, at type scale 1.4, off the line.
                const waitTone: FactTone = d.tone === "firm" ? "red" : d.tone === "direct" ? "warn" : "date";
                const opened = opens[w.threadId];
                return (
                  <div className="pad-x">
                    <div className="card pad wait-card">
                      <Facts facts={[
                        { text: w.waitingDays === 1 ? "1 Day" : lineCase(w.waitingDays + " days"), tone: waitTone },
                        { text: nameFor(names, w.toEmail, w.to) },
                      ]} />
                      <div className="wait-card-subj" data-sentence>{w.subject}</div>
                      {/* A neutral date is small caps (R8). "No reply" went:
                          the whole deck is threads with no reply. */}
                      {opened && <Facts facts={[{ text: "Opened " + shortDate(opened), tone: "date" }]} />}
                      <div className="momentum-actions wait-card-acts">
                        <button className="pill-act" onClick={() => void startNudge(w)}>{nudging === w.threadId ? "Drafting…" : d.primary.label}</button>
                        {d.alternates.length > 0 && <button className="btn-sm" onClick={() => setMore({ row: w, d })}>More Moves</button>}
                        <button className="btn-sm" onClick={() => dropRow(w.threadId)}>Let It Go</button>
                        <button className="btn-sm" onClick={advance}>Skip</button>
                      </div>
                      <div className="wait-card-count">
                        {lineCase((i + 1) + " of " + owed.length)}
                        <button className="quiet-action" onClick={() => setWaitDeck(null)}>Show the List</button>
                      </div>
                    </div>
                  </div>
                );
              })() : (() => {
                const bands = ageBands(owed, ({ w }) => w.waitingDays);
                const heads = showBandHeads(bands);
                return bands.map((band) => (
                <div key={band.label}>
                  {/* R10 (§AM F7, 2026-09-26): a band head is a section
                      head, so it is the one section-head primitive, count
                      and all, not a second caps style of its own. */}
                  {heads && <div className="sh2 sh2-quiet"><span className="t">{band.label}</span><span className="n">{band.rows.length}</span></div>}
                  <div className="pad-x"><div className="card list-card-ruled">
                  {band.rows.map(({ w, d }) => (
                    <LetGoSwipe
                      key={w.threadId}
                      label={displayName(w.to)}
                      onMore={d.alternates.length ? () => setMore({ row: w, d }) : undefined}
                      onLetGo={() => dropRow(w.threadId)}
                      menu={[
                        { label: d.primary.label, onPick: () => void startNudge(w) },
                        ...d.alternates.map((a) => ({ label: a.label, onPick: () => void runAction(w, a) })),
                        { label: "Let Go", onPick: () => dropRow(w.threadId) },
                      ]}
                    >
                    {/* E-17 (2026-09-12): the two lists stay disjoint sources
                        (section 0), but a thread that is in BOTH says so here
                        and opens rather than nudges: they wrote back, and a
                        nudge would answer a reply he has not read. E-35: what
                        this thread is waiting FOR, as a fact, from the same
                        askKindOf that picked the verb. */}
                    {(() => { const also = needsYou.some((r) => r.id === w.threadId); const word = markWord(d.tone, w.waitingDays, nudgeCounts[w.threadId] ?? 0, heads); return (
                    <div className="row" {...pressable(() => (also ? void openThread(w.threadId) : d.alternates.length > 0 ? setMore({ row: w, d }) : void startNudge(w)))}>
                      <KindGlyph kind="mail" /><span className={railClass(false, railToneForWaiting(d.tone))}></span>
                      <div className="row-grow">
                        <div className="msg-line">
                          <span className="conn-name truncate">{nudging === w.threadId ? "Drafting…" : d.primary.label}</span>
                        </div>
                        {/* §AK R1 / §AM R5 (2026-09-26): one grey run, who
                            then what, the way the demo row reads. The flag
                            leads so the who-and-what is the fact that gives
                            way on a narrow screen. The open date stays on
                            the one-at-a-time card; "Waiting for:" restated
                            the verb above it. With more than one inbox
                            connected, which one the thread is in is said at
                            the end of the same run, not as a second grey. */}
                        <Facts facts={[
                          also ? { text: "Also needs you", tone: "warn" } : null,
                          word ? { text: word, tone: d.tone === "firm" ? "red" : "warn" } : null,
                          { text: nameFor(names, w.toEmail, w.to) + ": " + w.subject
                            + (g.accounts.length > 1 && w.account ? " in " + acctLabel(w.account) : "") },
                        ]} />
                      </div>
                      {/* EMAIL-F-22 (2026-09-05): "Waiting On alternates are
                          swipe-only in the common single-row case; swipe is
                          touch-only." Let It Go, Ask To Call, Add as Task,
                          Block Time For It and Forward It all lived behind a
                          horizontal swipe, and the card that carries them as
                          buttons only appeared at two rows or more, so with
                          one person owing a reply there was no way to reach
                          them at all, and on a desktop browser there was no
                          way to reach them ever. The swipe still works; this
                          is the same sheet, on a control that can be
                          tapped, clicked and tabbed to. */}
                      {/* 2026-10-05 (Dave, locked: clean rows, no pills): the More pill is gone. A row with other moves
                          opens its sheet on tap (the primary first, the rest beneath), and the swipe still reveals More
                          and Let Go. A row with only its one ask just does it. */}
                    </div>
                    ); })()}
                    </LetGoSwipe>
                  ))}
                  </div></div>
                </div>
                ));
              })()}
              </>)}
              {/* Nothing is owed on these, so they get their own quiet band
                  and an honest button instead of sitting in Waiting On
                  pretending somebody is late. */}
              {shown === "owed" && unowed.length > 0 && (
                <>
                  <div className="sh2 sh2-quiet outcome-head">
                    <span className="t">Nothing Owed</span>
                    <button className="see-all pill-action" onClick={() => void dropAll(unowed.map(({ w }) => w))}>Archive These</button>
                  </div>
                  <div className="pad-x"><div className="card list-card-ruled">
                    {unowed.map(({ w, d }) => (
                      <LetGoSwipe
                        key={w.threadId}
                        label={displayName(w.to)}
                        onMore={d.alternates.length ? () => setMore({ row: w, d }) : undefined}
                        onLetGo={() => dropRow(w.threadId)}
                      >
                      <div className="row" {...pressable(() => (d.alternates.length > 0 ? setMore({ row: w, d }) : dropRow(w.threadId)))}>
                        <KindGlyph kind="mail" />
                        <div className="row-grow">
                          <div className="msg-line">
                            <span className="conn-name truncate">{d.primary.label}</span>
                          </div>
                          {/* One grey run (§AM R1, R6): who, then what, the
                              way a mail header reads. */}
                          <div className="conn-meta msg-gist">{nameFor(names, w.toEmail, w.to) + (w.subject ? ": " + w.subject : "")}</div>
                        </div>
                        {/* EMAIL-F-22: same reach here, by the row's own sheet now (Always Quiet This Sender and Add as Task
                            were swipe-only), not by a pill on the row. */}
                      </div>
                      </LetGoSwipe>
                    ))}
                  </div></div>
                </>
              )}
            </>
            );
          })()}
          {/* THE FOLD. Everything that does not need Dave collapses to one
              line. Worth Knowing and Noise live behind it and expand in
              place, so the tab is never a scroll of mail he did not ask for.

              R10 (§AM F7, 2026-09-26): the fold's card holds the fold row and
              its tools, and nothing else. Worth Knowing and Noise are
              sections, so their heads sit OUTSIDE a card, each over its own
              list card, the way the Waiting On band heads do; a section head
              inside a card was a label wearing a section's rule. */}
          {restCount > 0 && (() => {
            // The guard line keeps its place: under the last block of the
            // fold, the fold card when it is shut, the last list when open.
            const guard = netted > 0 ? <div className="msg-guard">{guardLine(netted)}</div> : null;
            const guardAfter = !restOpen ? "fold" : noise.length > 0 ? "noise" : "worth";
            return (
            <>
            <div className="pad-x msg-fold">
              <div className="card">
                <div className="row" {...pressable(() => { setRestOpen(!restOpen); setPicked(null); })}>
                  <KindGlyph kind="mail" />
                  <div className="row-grow">
                    <div className="conn-name">The Rest</div>
                    {/* No line under it (§AK R1): a line that is the same on
                        every inbox says nothing, and the count is the pill. */}
                  </div>
                  {/* V2 anatomy: the count is a pill, never buried in the line. */}
                  <span className="fact"><b>{restCount}</b></span>
                  <div className="chev" />
                </div>
              </div>
              {/* The guard line: proof that folding is safe, derived or absent. */}
              {guardAfter === "fold" && guard}
            </div>
            {restOpen && worthKnowing.length > 0 && (
              <>
                <div className="sh2 sh2-quiet"><span className="t">Worth Knowing</span><span className="n">{worthKnowing.length}</span></div>
                <div className="pad-x">
                  <div className="card list-card-ruled">
                    {worthKnowing.map((r) => threadRow(r, effTriage[r.id]?.gist, true))}
                  </div>
                  {guardAfter === "worth" && guard}
                </div>
              </>
            )}
            {restOpen && noise.length > 0 && (
              <>
                {/* No count on this head: the machines line under it
                    already says how many, and one number twice is noise. */}
                <div className="sh2 sh2-quiet">
                  <span className="t">Noise</span>
                  {/* The one action that ends the lot is on the head (Dave 2026-10-05, locked), not a pill inside the card. */}
                  <button className="see-all pill-action" onClick={() => void archiveAllNoise(noise)}>Sweep</button>
                </div>
                <div className="pad-x">
                  <div className="card list-card-ruled">
                    {/* 8A: ONE GREY LINE FOR ALL OF THEM. This was a
                        full row with a bold name, which is the sensory
                        flatness the catalog is against: a shipping promo
                        wearing the same weight as a person. The count is
                        a fact, not an alarm, and the one action ends the
                        lot. Tap the line to unfold if you want to look. */}
                    <div className="msg-machines" {...pressable(() => setNoiseOpen(!noiseOpen))} aria-expanded={noiseOpen}>
                      <span className="msg-machines-icon" aria-hidden="true"><Tag className="ic" /></span>
                      <span className="msg-machines-text">
                        {lineCase(noise.length === 1 ? "1 machine wrote" : noise.length + " machines wrote")}
                      </span>
                      <div className="chev" />
                    </div>
                    {/* N5 (2026-08-20): a sender who writes six times a
                        week about things he will never act on is not six
                        decisions. It is one, repeated. Collapsing is
                        presentation only: nothing is archived or filed,
                        and only NOISE ever collapses. */}
                    {noiseOpen && (() => {
                      const { groups, loose } = collapseNoise(noise);
                      return (
                        <>
                          {groups.map((g) => (
                            <div key={g.key}>
                              <div className="row" {...pressable(() => setNoiseGroups((s) => ({ ...s, [g.key]: !s[g.key] })))}>
                                <KindGlyph kind="mail" />
                                <div className="row-grow">
                                  <div className="conn-name">{g.from}</div>
                                  <div className="conn-meta msg-gist">{collapseLine(g)}</div>
                                </div>
                                {/* Open the group and its one action surfaces, as text: a pill never sits on the row. */}
                                <RowCtxAction when={!!noiseGroups[g.key]} label="Archive All" onAct={() => void archiveAllNoise(g.rows)} ariaLabel={"Archive All From " + g.from} />
                                <div className="chev" />
                              </div>
                              {noiseGroups[g.key] && g.rows.map((r) => threadRow(r, effTriage[r.id]?.gist, true))}
                            </div>
                          ))}
                          {loose.map((r) => threadRow(r, effTriage[r.id]?.gist, true))}
                        </>
                      );
                    })()}
                  </div>
                  {guardAfter === "noise" && guard}
                </div>
              </>
            )}
            </>
            );
          })()}
          {restCount === 0 && netted > 0 && <div className="pad-x msg-guard">{guardLine(netted)}</div>}
          {/* ONE offer at a time. Three stacked offers is a form, and the law
              is one line, one action, one quiet dismiss. Self-cleaning wins
              because it ends a sender for good. */}
          {/* ONE SHAPE FOR EVERY OFFER (EM7 / E-09, Dave's picks 2026-09-12).
              These three were three different shapes: a card with a full-width
              red button and a text link under it, twice, and a bare pair of
              buttons once. Every offer is a NoticeCard now, the same one Today
              makes its offers with: the question is the title, the facts are
              a facts line, the one capsule is the yes, and the quiet no is
              the alt, on the swipe reveal and on the expanded row. */}
          {/* N9 (2026-08-20): the BATCH version of self-cleaning, and it does
              the better thing. Filing hides mail; unsubscribing ends it. Only
              senders he has already thrown away by hand, asked once each,
              and it NEVER claims it worked: some senders ignore the header,
              and a false receipt is worse than no receipt. */}
          {sweep.length > 1 && !toss ? (
            <NoticeCard
              icon={<Tag className="ic" />}
              tone="cat-fg-graphite"
              uniform={false}
              title={sweepSub(sweep)}
              // §AM R5: one fact, not two greys. The senders ride on the
              // count as "from", so the names are what gives way.
              sub={<Facts facts={[{ text: sweepTitle(sweep) + " from " + sweep.map((c) => c.name).slice(0, 3).join(", ") + (sweep.length > 3 ? " +" + (sweep.length - 3) : "") }]} />}
              action={{
                // In his voice, like every yes and no on an offer (the casing law's
                // USER_VOICE list): a decline is not a command.
                label: sweep.every((c) => c.canUnsub) ? "Yes, end them" : sweep.some((c) => c.canUnsub) ? "Yes, do both" : "Yes, file them",
                onClick: () => void (async () => {
                  // ASKED MEANS ASKED (2026-08-25). This incremented `ended`
                  // off an un-awaited call, so the receipt said "Asked 3
                  // senders to stop" whether or not a single one went out.
                  // The file's own header says NEVER CLAIMS IT WORKED; the
                  // count of asks was itself the claim.
                  //
                  // A sender whose ask did NOT go out is not left in limbo:
                  // it falls through to the Noise rule, which is the outcome
                  // that does not depend on anyone else's server.
                  let ended = 0;
                  // E-23: the receipt names who was filed, and its Undo
                  // takes back every rule THIS batch wrote, one clearRule
                  // each, never a rule from before it.
                  const filed: SweepCandidate[] = [];
                  for (const c of sweep) {
                    markAsked(c.sender);
                    const u = c.canUnsub ? unsubbable[c.sender] : undefined;
                    if (u && await requestUnsub(u, accountOfSender(c.sender), c.sender)) { ended++; continue; }
                    setRules(saveRule(c.sender, "noise"));
                    filed.push(c);
                  }
                  if (filed.length) mirrorMail();
                  setSweep([]);
                  say(sweepReceipt(ended, filed.map((c) => c.name)), filed.length ? {
                    label: "Undo",
                    run: () => {
                      let next = rules;
                      for (const c of filed) next = clearRule(c.sender);
                      setRules(next);
                      mirrorMail();
                    },
                  } : undefined, 6000);
                })(),
              }}
              alt={{ label: "Leave them", onClick: () => { sweep.forEach((c) => markAsked(c.sender)); setSweep([]); } }}
              onOpen={() => showFrom(sweep.map((c) => c.sender))}
            />
          ) : toss ? (
            <NoticeCard
              icon={<Tag className="ic" />}
              tone="cat-fg-graphite"
              uniform={false}
              title={"File " + tossName(toss.sender) + " as Noise?"}
              // §AM R5: "Never opened" only restated "unread".
              sub={<Facts facts={[{ text: lineCase(toss.n + " archived unread") }]} />}
              action={{
                label: "Yes, file them",
                onClick: () => {
                  setRules(saveRule(toss.sender, "noise"));
                  mirrorMail();
                  markAsked(toss.sender);
                  setToss(null);
                  say("Straight to Noise from Now On", undefined, 2500);
                },
              }}
              alt={{ label: "No thanks", onClick: () => { markAsked(toss.sender); setToss(null); } }}
              onOpen={() => showFrom([toss.sender])}
            />
          ) : autoOffer ? (
            <NoticeCard
              icon={<Tag className="ic" />}
              tone="cat-fg-graphite"
              uniform={false}
              title="Clear Noise Automatically?"
              // §AM R5: "From now on" only restated "Automatically".
              sub={<Facts facts={[{ text: "Named on the receipt each time" }]} />}
              action={{ label: "Turn It On", onClick: enableAutoNoise }}
              alt={{ label: "Keep it manual", onClick: () => setAutoOffer(false) }}
              onOpen={() => setView("rules")}
            />
          ) : null}
          {/* E12 (2026-08-23): the close-out. It goes at the bottom because
              that is where you arrive having finished, and it is the only
              thing on this tab that says the day went anywhere.
              Two derived facts, no confetti and no advice. Every number here
              is counted, never estimated: `cleared` is incremented where the
              archives actually happen, and the other two are the lists on
              this screen. A zero is not dressed up as an achievement. */}
          {triageState === "ready" && (() => {
            const line = closeOut(cleared, sectionRows.length, needsYou.length); // E-29
            // Null means there is nothing true to say: nothing cleared and
            // things still owed. The Needs You section already carries that.
            if (!line) return null;
            return (
              <div className="pad-x close-out">
                <div className="close-title">{line.title}</div>
                <div className="close-sub">{line.sub}</div>
              </div>
            );
          })()}
        </>
      )}
      {toast && (
        <div className="pad-x conn-status msg-toast">
          <span>{toast}</span>
          {undo && (
            <button className="quiet-action msg-undo" onClick={() => { undo.run(); setUndo(null); setToast(null); }}>
              {undo.label}
            </button>
          )}
        </div>
      )}
      {/* TOOLS (EM1 / E-01, Dave's picks 2026-09-12, against the approved
          harness). Everything on this tab that is not today's mail, in one
          quiet head at the foot of the page: the Mission Deck's two cards,
          the three launcher rows and the foot links used to be four
          different shapes for the same kind of thing, stacked ABOVE the
          list they were tools for. Dave's screenshot opened on a red card
          and three launchers before the first thread. The first screen
          asks one question now (the outcome switch and the Needs You list);
          these are the drawers under it, every one the same row. */}
      {filter !== "drafts" && results === null && (() => {
        const sweepReady = triageState === "ready" && needsYou.length > 0;
        const owed = waiting.filter((w) => decideFor(w).ask !== "nothing");
        const mine = loadMailSnapshot().promises.length;
        const ruleCount = Object.keys(rules).length;
        const showRules = ruleCount > 0 || muted.length > 0;
        // The oldest owed wait, rated on the ONE ladder with its own nudges
        // (2026-09-26), the same decideFor call its rail and the deck read:
        // by its age alone, a 3-day wait nudged twice was red there and a
        // neutral date here.
        const oldestRow = owed.length ? owed.reduce((a, b) => (b.waitingDays > a.waitingDays ? b : a)) : null;
        const oldest = oldestRow?.waitingDays ?? 0;
        const oldestRung = oldestRow ? decideFor(oldestRow).tone : "gentle";
        const oldestTone: FactTone = oldestRung === "firm" ? "red" : oldestRung === "direct" ? "warn" : "date";
        const piles = senderPiles(visibleRows, effTriage, vips).length;
        return (
          <>
            <div className="sh2 sh2-quiet sh2-label"><span className="t">Tools</span></div>
            <div className="pad-x"><div className="card list-card-ruled">
              {/* 11C: the account rather than the day. EM8: this count is
                  unmuted and NOT account-filtered, unlike the Sweep's, and
                  the row says so rather than silently disagreeing with the
                  number above it. EMAIL-F-18: and says where the number
                  came from until the inbox has been read to the bottom. */}
              {visibleRows.length > 0 && (
                <div className="row" {...pressable(() => { setPurgePicks(null); void runScan(); setView("purge"); })}>
                  <span className="row-ico cat-bg-teal" aria-hidden="true"><Archive className="ic" /></span>
                  <div className="row-grow">
                    <div className="conn-name">Clean Out</div>
                    {/* E-29: counted over visibleRows and names its
                        accounts, so a disagreement with the Sweep is
                        legible. R6: one sentence, no typed dots. */}
                    <div className="conn-meta">{lineCase(
                      visibleRows.length + (visibleRows.length === 1 ? " thread" : " threads")
                      + " from " + piles + (piles === 1 ? " sender" : " senders")
                      + (g.accounts.length > 1 ? " in " + (acctFilter ? acctLabel(acctFilter) : "all accounts") : "")
                      + (atEnd ? "" : " so far"),
                    )}</div>
                  </div>
                  <div className="chev" />
                </div>
              )}
              {/* The timed drain. The picker it opens is the same one it
                  always opened, under the card. */}
              {sweepReady && (
                <div className="row" {...pressable(() => setDrainOpen((v) => !v))} aria-expanded={drainOpen}>
                  <span className="row-ico cat-bg-orange" aria-hidden="true"><Clock className="ic" /></span>
                  <div className="row-grow">
                    <div className="conn-name">Only a Few Minutes?</div>
                    {/* 2026-10-05 (the catalog gate): Title Case, like every meta line. */}
                    <div className="conn-meta">A Timed Drain That Stops Itself</div>
                  </div>
                  <div className="chev" />
                </div>
              )}
              {/* UP-MIND-11: THE LEDGER. The promise on the row is the
                  count, because the count is the fact that decides whether
                  you open it, and it is honest about being a view: it is
                  built when you tap. */}
              {owed.length + mine > 0 && (
                <div className="row" {...pressable(() => void openLedger())}>
                  <span className="row-ico cat-bg-purple" aria-hidden="true"><Hourglass className="ic" /></span>
                  <div className="row-grow">
                    <div className="conn-name">Still Open</div>
                    {/* Two counts, two facts (§AM R5, R6): what he owes
                        needs him, so it is amber; what he is owed is the
                        line's one grey. */}
                    <Facts facts={[
                      mine > 0 ? { text: lineCase(mine + " you owe"), tone: "warn" } : null,
                      owed.length > 0 ? { text: lineCase(owed.length + " owed to you") } : null,
                    ]} />
                  </div>
                  <div className="chev" />
                </div>
              )}
              {/* One at a Time, when there is a real run of them to walk. */}
              {owed.length >= 2 && (
                <div className="row" {...pressable(() => setWaitDeck(0))}>
                  <span className="row-ico cat-bg-teal" aria-hidden="true"><MessageSquare className="ic" /></span>
                  <div className="row-grow">
                    <div className="conn-name">One at a Time</div>
                    {/* The oldest wait wears the nudge ladder's heat (§AM
                        R5, R8): firm is red, direct amber, and gentle a
                        neutral time, small caps. The toned age leads and
                        the count, grey, is the fact that gives way
                        (2026-09-26). */}
                    <Facts facts={[
                      { text: lineCase("Oldest " + oldest + (oldest === 1 ? " day" : " days")), tone: oldestTone },
                      { text: lineCase(owed.length + " waiting on answers") },
                    ]} />
                  </div>
                  <div className="chev" />
                </div>
              )}
              {/* N12: thirty seconds of speech for the car or the gym. It
                  says the SAME things the cards say, and never reads a body
                  aloud. The play control is the trailing pill, because this
                  row performs rather than navigates and a chevron would lie
                  about that. EMAIL-F-25: the pill follows the voice. */}
              {sweepReady && canSpeak() && (() => {
                // E-22: the row plays; while the voice is going its sheet holds Pause or Resume, Next and Stop.
                const play = () => {
                  if (speaking === "paused") { setSpeaking(resumeSpeaking() ? "playing" : "idle"); return; }
                  const notices = mailNotices(loadMailSnapshot(), todayISO(), new Date(), 3, [], [], nudgeCounts);
                  const ok = speak(speakable(notices, inboxSentence(notices, loadMailSnapshot())), () => setSpeaking("idle"));
                  setSpeaking(ok ? "playing" : "idle");
                };
                const pause = () => { pauseSpeaking(); setSpeaking("paused"); };
                const stop = () => { stopSpeaking(); setSpeaking("idle"); };
                // Clean rows (Dave 2026-10-05, locked): no Play, Next or Stop capsule on the row. Idle, the tap plays. While
                // the voice is going, the tap opens the row's sheet (Pause or Resume, Next, Stop) and the quickest of them,
                // Stop, shows on the row as text for as long as it is wanted.
                return (
                  <>
                    <div className="row" {...pressable(() => (speaking === "idle" ? play() : setReadSheet(true)))}>
                      <span className="row-ico cat-bg-purple" aria-hidden="true"><Volume2 className="ic" /></span>
                      <div className="row-grow">
                        <div className="conn-name">Read It to Me</div>
                        <div className="conn-meta">{speaking === "idle" ? "Gists, Never the Message" : speaking === "playing" ? "Playing" : "Paused"}</div>
                      </div>
                      <RowCtxAction when={speaking !== "idle"} label="Stop" onAct={stop} ariaLabel="Stop Reading" />
                    </div>
                    {readSheet && speaking !== "idle" && (
                      <RowActionSheet
                        title="Read It to Me"
                        actions={[
                          speaking === "playing" ? { label: "Pause", onPick: pause } : { label: "Resume", onPick: play },
                          { label: "Next", onPick: () => setSpeaking(nextSentence() ? "playing" : "idle") },
                          { label: "Stop", destructive: true, onPick: stop },
                        ]}
                        onCancel={() => setReadSheet(false)}
                      />
                    )}
                  </>
                );
              })()}
              {/* Standing Rules is what you built; it was a foot link and is
                  a row like the rest now (EM7's first half, ahead of Push
                  B, because a foot with one link left in it is not a foot). */}
              {showRules && (
                <div className="row" {...pressable(() => setView("rules"))}>
                  <span className="row-ico cat-bg-teal" aria-hidden="true"><ListChecks className="ic" /></span>
                  <div className="row-grow">
                    <div className="conn-name">Standing Rules</div>
                    {/* One count, one grey (§AM R1, R6): the filed senders
                        lead, and the muted count shows here only when
                        nothing is filed. The screen lists both. */}
                    <div className="conn-meta">{lineCase(ruleCount > 0
                      ? ruleCount + (ruleCount === 1 ? " sender filed" : " senders filed")
                      : muted.length + (muted.length === 1 ? " thread muted" : " threads muted"))}</div>
                  </div>
                  <div className="chev" />
                </div>
              )}
              {/* The tripwire, defused (2026-08-22): this row opens the
                  editor and nothing closes until Start is tapped inside it,
                  with every window on screen. E-38 moved it here from the
                  top of the page. */}
              <div className="row" {...pressable(() => setEditWindows(true))}>
                <span className="row-ico cat-bg-sky" aria-hidden="true"><CalendarClock className="ic" /></span>
                <div className="row-grow">
                  <div className="conn-name">Email Windows</div>
                  {/* On is a state, so it is green; when the next open or
                      close follows, it is the line's one grey (§AM R1, R6). */}
                  {/* Off, it has nothing to say: "Open Email on a Schedule" restated the title (Dave 2026-10-05). */}
                  {windows.on
                    ? <Facts facts={[{ text: "On", tone: "good" }, { text: windowStatusLine(windows, new Date()) }]} />
                    : null}
                </div>
                <div className="chev" />
              </div>
            </div></div>
      {triageState === "ready" && needsYou.length > 0 && drainOpen && (
        <div className="pad-x drain-pick">
          <div className="eyebrow">Give Me</div>
          <div className="msg-chips">
            {PRESETS.map((m) => (
              <button key={m} className={"chip" + (minutes === m ? " on" : "")} aria-pressed={minutes === m}
                onClick={() => { setMinutes(saveMinutes(m)); setMinutesText(String(m)); }}>{minutesLabel(m)}</button>
            ))}
            {/* EMAIL-F-26 (2026-09-05): "Drain minutes field snaps to 5
                the moment it is cleared." Every keystroke used to be
                clamped, and clampMinutes(NaN) is 5, so backspacing the 5
                of "5" put a 5 straight back and typing 15 gave 51. The
                field holds what he typed while he is typing; the clamp
                happens when he leaves it, which is when the number is
                finished. An empty box falls back to the saved number
                rather than inventing one. */}
            <input
              className="msg-input drain-input" type="number" min={1} max={60} value={minutesText}
              aria-label="Minutes"
              onChange={(e) => {
                setMinutesText(e.target.value);
                const n = parseInt(e.target.value, 10);
                if (isFinite(n)) setMinutes(clampMinutes(n));
              }}
              onBlur={() => {
                const n = parseInt(minutesText, 10);
                const saved = saveMinutes(isFinite(n) ? n : minutes);
                setMinutes(saved);
                setMinutesText(String(saved));
              }}
            />
          </div>
          <div className="promo-acts">
            <button className="promo-pill" onClick={() => {
              saveMinutes(minutes);
              setDrainMs(minutes * 60000);
              setDeckRows(needsYou);
              setDrainOpen(false);
              setView("deck");
            }}>Start the Drain</button>
          </div>
        </div>
      )}
          </>
        );
      })()}
      {/* Everything else this thread could become, one swipe from the row. */}
      {/* UP-MIND-19: the capture sheet, prefilled. The decision is the
          thread's own sentence, the link is the person it is with, and the
          why stays empty because the why is the record's whole point and
          only the user has it. */}
      {keepDecision && decisionsSvc && (
        <DecisionCaptureSheet
          initial={(() => {
            const t = rows.find((r) => r.id === keepDecision.threadId);
            const pid = t ? personIdFor(t.fromEmail) : undefined;
            return {
              decision: keepDecision.decision,
              ...(pid && t ? { linkedType: "person" as const, linkedId: pid, linkedLabel: displayName(t.from) } : {}),
            };
          })()}
          attachOptions={[]}
          onCancel={() => setKeepDecision(null)}
          onSave={(draft) => {
            const k = keepDecision;
            setKeepDecision(null);
            void (async () => {
              const id = await decisionsSvc.create(draft).catch(() => null);
              if (!id) { say("Couldn't Save · Check Your Connection and Try Again"); return; }
              // UP-MIND-05's intake: a decision act, with where it came from
              // in the kind and nothing else. No free text on this path.
              emit({ type: "decision.recorded", entityType: "decision", entityId: id, props: { kind: "email" } });
              say("Kept in Your Decisions");
              void k;
            })();
          }}
        />
      )}
      {more && (
        <MailMoreSheet
          who={displayName(more.row.to)}
          days={more.row.waitingDays}
          decision={more.d}
          onPick={(a) => void runAction(more.row, a)}
          onClose={() => setMore(null)}
        />
      )}
    </div>
  );
}

// The send hold, counting down. Deliberately a bar and not a toast: a toast
// that vanishes while he is still deciding is the same as not offering undo.
//
// S2-1 (2026-09-04): now one card per outbox item, branching on its state --
// held (or scheduled): Undo + Send Now, counting down or naming the moment.
// sending: no actions, it is already in flight. failed: the error, plus
// Retry (send again as-is) and Edit (pull it back into the composer).
// EMAIL-F-05 (2026-09-05): a send interrupted by a reload or a kill comes
// back FAILED with outbox.ts's INTERRUPTED_LINE, and its card may not claim
// "Could Not Send" (it may well have gone): it says Send Interrupted, and
// every failed card also offers Discard, for the case where he checks Sent
// and finds it there.
function SendHold({
  item, onUndo, onNow, onRetry, onEdit, onDiscard,
}: { item: OutboxItem; onUndo: () => void; onNow: () => void; onRetry: () => void; onEdit: () => void; onDiscard: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (item.state !== "held") return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [item.state]);

  if (item.state === "failed") {
    const interrupted = item.error === INTERRUPTED_LINE;
    return (
      <div className="pad-x">
        <div className="card send-hold">
          {/* The failed message's row opens it in the composer, like Edit. */}
          <div className="row" {...rowDoor(onEdit)}>
            <div className="row-glyph cat-fg-red"><Send className="ic" /></div>
            <div className="row-grow">
              <div className="conn-name">{interrupted ? "Send Interrupted" : "Could Not Send"}</div>
              <div className="conn-meta">{item.error || "Try again"}</div>
            </div>
          </div>
          {/* row-tap: the failed card's verbs line (Edit, Retry, Discard); the row above it is the door */}
          <div className="row row-acts">
            <button className="pill-act" onClick={onEdit}>Edit</button>
            <button className="btn-sm" onClick={onRetry}>Retry</button>
            <button className="quiet-action" onClick={onDiscard}>Discard</button>
          </div>
        </div>
      </div>
    );
  }

  if (item.state === "sending") {
    return (
      <div className="pad-x">
        <div className="card send-hold">
          <div className="row">
            <div className="row-glyph cat-fg-blue"><Send className="ic" /></div>
            <div className="row-grow">
              <div className="conn-name">Sending</div>
              <div className="conn-meta">On Its Way</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pad-x">
      <div className="card send-hold">
        {/* The held message's row pulls it back into the composer (Undo);
            it never sends. Send Now stays button-only
            (Dave 2026-09-15: "I want all rows clickable"). */}
        <div className="row" {...rowDoor(onUndo)}>
          <div className="row-glyph cat-fg-blue"><Send className="ic" /></div>
          <div className="row-grow">
            <div className="conn-name">{holdLine(item, now)}</div>
            <div className="conn-meta">Nothing Has Left Yet</div>
          </div>
          <button className="pill-act" onClick={(e) => { e.stopPropagation(); onUndo(); }}>Undo</button>
        </div>
        {/* row-tap: the held card's verbs line, only Send Now, which must stay a deliberate button */}
        <div className="row row-acts">
          <button className="btn-sm" onClick={onNow}>Send Now</button>
        </div>
      </div>
    </div>
  );
}
