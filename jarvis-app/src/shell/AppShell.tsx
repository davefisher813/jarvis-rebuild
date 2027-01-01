import { useReceiptSync } from "../data/receiptSync";
import { useOpened } from "../search/useOpened";
import { Suspense, useCallback, useEffect, useRef, useState, useLayoutEffect } from "react";
import { watchScreenEntrances } from "../shared/screenEntrance";
import { lazyWithRecovery, warmPages } from "./chunkRecovery";
import ErrorBoundary from "../monitoring/ErrorBoundary";
// TODAY IS EAGER, THE REST ARE NOT (2026-08-26, build queue item 13).
// Today is the landing tab, so its code is needed to paint the first screen
// and lazy-loading it would only buy a skeleton nobody asked for. The other
// four are reached by a deliberate tap, and they already render inside the
// Suspense boundary below with a real SkeletonScreen fallback, so splitting
// them costs a skeleton frame on first visit and saves everyone the bytes
// on every cold load.
import TodayFlow from "../today/TodayFlow";
import type { HomeDoors } from "../today/QuietHome";
const HubFlow = lazyWithRecovery(() => import("../hub/HubFlow"));
const MoreFlow = lazyWithRecovery(() => import("../more/MoreFlow"));
// LIFE (2026-09-01): Tasks and Your Life are one tab. LifeFlow owns the
// segment and mounts TasksFlow or BiggerPictureFlow under it.
const LifeFlow = lazyWithRecovery(() => import("../life/LifeFlow"));
const ScheduleFlow = lazyWithRecovery(() => import("../schedule/ScheduleFlow"));
const BrainFlow = lazyWithRecovery(() => import("../brain/BrainFlow"));
import { dismissSplashAfter } from "../shared/splash";
import SkeletonScreen from "../shared/SkeletonScreen";
import { DESTINATIONS } from "./destinations";
import type { MoreRoute } from "../more/routes";
import { NavOriginProvider, originPlace, type NavOrigin } from "./navOrigin";
import ReturnPill from "./ReturnPill";
import TopBar from "./TopBar";
import { useWide } from "./useWide";
import { answerSearchAll } from "../shared/searchAll";
import { askThread, useAboutAsks } from "../chat/aboutRecord";
import { COACH_THREAD } from "../chat/coachThread";
import { effectiveKind } from "../categories/kinds";
import { doorBy } from "../chat/doors";
import Sidebar, { type SideDoors } from "./Sidebar";
import FrontSwitch from "./FrontSwitch";
import { useAgentsUnread } from "../hub/useAgentsUnread";
import { openOutbox } from "../box/outbox";
import { watchSheets } from "../shared/sheetDialog";
import { usePhonePings } from "../push/usePhonePings";
import { saveOwnerClock } from "../intake/ownerSide";
import { openTrace } from "../box/trace";
import { newChatId } from "../box/keep";
import { roomPostOnce, type RpcClient } from "../hub/hubClient";
import { askDayPanel } from "../today/dayPanels";
import { SettingsDoorsContext, type SettingsDoors } from "../more/doors";
import { useWaiting } from "./useWaiting";
import { useChat, useTasks, useSchedule, useCategories, useProfile, useAreas, useGoals, useProjects, useMoney, usePeople, useDecisions, useOptionalSeal, useOptionalLedger, useGym, useSettings, useFileStore, useUserId, useStore } from "../data/NotesProvider";
import { useAuth, useOptionalSession } from "../auth/AuthProvider";
import { useAdminAiGate } from "../ai/useAdminAiGate";
import { onNotificationTap, registerNotificationActions, ACTION_DONE, ACTION_TOMORROW, ACTION_SNOOZE, BANNER_SNOOZE_MIN } from "../shared/notifications";
import { useConnectionStatus } from "../connections/useConnectionStatus";
import { useMailCatchUp } from "./useMailCatchUp";
import { useConnectionAnnouncements, useIncidentLedger } from "../connections/useConnectionAnnouncements";
import { bannerModels } from "../connections/incidentView";
import { nowHHMM } from "../today/todayData";
import { armTaskReminders } from "../tasks/armReminders";
import type { LifeSegment } from "../life/LifeFlow";
import { addDays } from "../schedule/calendar";
import { isDone as isReminderDone, snoozeTime } from "../tasks/reminders";
import { useDayKey } from "./useDayKey";
import { useAI } from "../ai/useAI";
import { GoogleSessionProvider } from "../connections/google/GoogleSession";
import GoogleAutoImport from "../connections/google/AutoImport";
import BookingImportPump from "../booking/BookingImportPump";
import TodayOutboxPump from "../messages/TodayOutboxPump";
import MailOutboxPump from "../messages/MailOutboxPump";
import MailSnapshotPump from "../messages/MailSnapshotPump";
import { flagOn } from "../substrate/flags";
import BrainPump from "../brain/BrainPump";
import AutoReplyPump from "../messages/AutoReplyPump";

// Heavier, less-visited surfaces load on demand so the startup bundle stays
// small: the default tabs (Today, Tasks, Schedule, Brain) plus More are enough
// to launch. Everything else fetches its chunk on first open.
const NotesFlow = lazyWithRecovery(() => import("../notes/NotesFlow"));
const MessagesFlow = lazyWithRecovery(() => import("../messages/MessagesFlow"));
// THE UNIFIED EMAIL TAB (docs/jarvis-unified, slice 05): behind email_intake_v1
// the Email tab is the new flow; off, it is exactly the MessagesFlow it was.
const EmailFlow = lazyWithRecovery(() => import("../email/EmailFlow"));
type EmailFocus = import("../email/waiting").EmailFocus;
const MoneyFlow = lazyWithRecovery(() => import("../money/MoneyFlow"));
const ChatFlow = lazyWithRecovery(() => import("../chat/ChatFlow"));

const QuickCapture = lazyWithRecovery(() => import("../capture/QuickCapture"));

import { setCategoryRegistry } from "../shared/categories";
import ToastHost from "../shared/ToastHost";
import { bus } from "../events";
import { sealPreviousMonthIfDue } from "../review/seal";
import { oldestWaitDays } from "../review/ReportPage";
import { peopleForDerivation } from "../brain/peopleFacts";
import { supabase } from "../auth/supabaseClient";
import type { WindowClient } from "../brain/window";
import { ENTITY_CATEGORY } from "../categories/types";
import { todayISO } from "../tasks/grouping";
import { setOverwhelmed } from "../tasks/overwhelmed";
import { showToast } from "../shared/toast";
import { setHandOffDoor } from "../shared/handOff";
import { noteScreenChange } from "../shared/screenChange";
import { useOneShot } from "./intents";
import { usePlaceOpen, placesOpen } from "./whereOpen";
import { RECORD_CHECK_MS, destinationAsked, explicitDestinationAtBoot, keepPlace, returnPlace, useSpotOpen, type Kept, type LifeList, type OpenRecord, type Place } from "./lastPlace";
import { useSessionOpen } from "../gym/sessionChrome";
import { attemptWrite } from "../shared/guard";
import { changeReminder } from "../tasks/reminderActions";
import { moveWithUndo } from "../tasks/moveWithUndo";
import { useAppearance, type Appearance } from "../appearance/AppearanceProvider";
import { SETTING_APPEARANCE, SETTING_DONE_CLEARING, SETTING_EMAIL_TASKS, SETTING_FEEDBACK } from "../data/SettingsService";
import { useFeedback } from "../encourage/FeedbackProvider";
import { minutesLabel } from "../shared/duration";
import { readCaptureLink, withoutCaptureLink, type CaptureMode } from "../capture/captureLink";
import { onAppUrl } from "../native/appUrl";

// Hosts the app. THE TAB BAR IS GONE (remodel stage 7, Alfred's audit item 26: "Edit Tabs goes (the tab bar goes)"): the stack
// is home, the menu sheet on it is the small map, the talk bar is the one door, and every other page carries the way home (the
// return pill, or Home where nothing jumped there).
/** How long the boot may take before the shell opens on what the phone holds. The splash lifts itself at ten seconds; this is well inside it. */
export const BOOT_LIMIT_MS = 4_000;
/** How long a phone that holds neither waits for the account's appearance and feedback style. A phone that holds one does not wait. They are still taken when they land. */
export const SETTINGS_WAIT_MS = 1_500;
/** How long a page he is put back in is held at the place he was reading while it arrives (shell/lastPlace.ts). His touch ends it sooner. */
const RETURN_SETTLE_MS = 6_000;
/** A promise, or the limit, whichever is first. It never rejects and leaves no timer behind. */
function within(p: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((done) => {
    const t = setTimeout(done, ms);
    void p.then(() => { clearTimeout(t); done(); }, () => { clearTimeout(t); done(); });
  });
}

/** An answer inside the limit, or null for a read that did not answer or failed: asked, never waited on. */
function answered<T>(p: Promise<T>, ms: number): Promise<{ is: T } | null> {
  return new Promise((done) => {
    const t = setTimeout(() => done(null), ms);
    void p.then((is) => { clearTimeout(t); done({ is }); }, () => { clearTimeout(t); done(null); });
  });
}
/** The code of the first screen when he is put back in a place (shell/lastPlace.ts): the launch screen lifts on that page, drawn. Never rejects. */
function firstScreenCode(back: Kept): Promise<void> {
  const r = back.record, p = back.place;
  if (r) return r.kind === "note" ? NotesFlow.preload() : r.kind === "project" || r.kind === "goal" ? LifeFlow.preload() : BrainFlow.preload();
  switch (p.at) {
    case "room": return HubFlow.preload();
    case "chat": return ChatFlow.preload();
    case "list": return LifeFlow.preload();
    case "brain": case "area": case "training": return BrainFlow.preload();
    case "setting": return MoreFlow.preload();
    case "place": return ({ life: LifeFlow, schedule: ScheduleFlow, brain: BrainFlow, notes: NotesFlow, money: MoneyFlow, messages: flagOn("email_intake_v1") ? EmailFlow : MessagesFlow } as Record<string, { preload: () => Promise<void> } | undefined>)[p.key]?.preload() ?? Promise.resolve();
    // Needs You, Full Day and Reminders are the day's flow, which is already here.
    default: return Promise.resolve();
  }
}

export default function AppShell({ seedDemo = false }: { seedDemo?: boolean }) {
  const tasks = useTasks();
  const schedule = useSchedule();
  const categories = useCategories();
  const profile = useProfile();
  const areas = useAreas();
  const goals = useGoals();
  const projects = useProjects();
  const money = useMoney();
  const people = usePeople();
  const decisions = useDecisions();
  const gym = useGym();
  const chatSvc = useChat();
  const sealSvc = useOptionalSeal();
  // The demo's bills are seeded into Money's ledger, not as tasks.
  const ledgerSvc = useOptionalLedger();
  const settings = useSettings();
  const { signOut, backendConfigured } = useAuth();
  const ai = useAI();
  // The admin switch for this account (Dave 2026-09-30): asked of the server on
  // mount and on every return to the foreground. See ai/useAdminAiGate.ts.
  const session = useOptionalSession();
  const userId = useUserId(), fileStore = useFileStore(), store = useStore();
  useReceiptSync(userId);
  useAdminAiGate(session?.access_token);
  // THE LOUD CONNECTION ANNOUNCEMENT (Foundation Fix Spec 3). The shell outlives every screen, so it is the one place that reads the
  // proven status for the life of the session: it posts the one incident notification, takes it down on recovery, and marks the
  // Email tab while a mailbox is lost. The Email and Today surfaces read the same ledger for their own banner and alert.
  const connStatus = useConnectionStatus(session?.access_token, session?.user.id);
  useConnectionAnnouncements(connStatus.answer?.accounts ?? null, session?.user.id);
  const incidents = useIncidentLedger(session?.user.id);
  // The notification's tap re-proves the status first, so the screen it opens is current and never the answer the banner was posted from.
  const refreshStatus = useRef(connStatus.refresh);
  refreshStatus.current = connStatus.refresh;

  // THE CONVERSATION IS THE APP (Dave, 2026-12-22: "conversation first, one screen. The app opens on one huge chat screen. That screen is
  // the app. Everything else, every page and list and setting, lives in the pop-out sidebar and opens from there."). "chat" is the root;
  // every other key is a place that opens full screen over it (F4 A) with the way back at its top left.
  const [active, setActive] = useState<string>("chat");
  // Mail is read when he opens HAiGEN, on whatever page, and not only while the Email page is open (25 December 2026).
  useMailCatchUp({ client: supabase as unknown as RpcClient | null, token: session?.access_token, on: flagOn("email_intake_v1"), inEmail: active === "messages", onRead: () => void refreshStatus.current() });
  // F6: null is the main conversation, an id is one of his separate chats. Kept while he is in a place, so back lands in the chat he left.
  const [thread, setThread] = useState<string | null>(null);
  // Which of the two conversations of the main screen is up: HAiGEN, or every agent in one place (shell/FrontSwitch.tsx).
  const [withAgents, setWithAgents] = useState(false);
  const [side, setSide] = useState(false);
  const closeSide = useCallback(() => { setSide(false); setArrange(0); }, []);
  /** Settings asked for the sidebar in its arranging state; a new number each time, so asking twice opens it twice. */
  const [arrange, setArrange] = useState(0);
  const waiting = useWaiting();
  // AN AREA OPENED FROM LIFE IS LIFE'S PAGE (Dave 2026-10-05, the round-2 review: on Health, Work or Family reached from Life's
  // Areas list the bar lit More and left Life grey). The page itself is Brain's CategoryDetail, so `active` is "brain", which is
  // no tab; this remembers that Life opened it so the bar keeps Life lit, and forgets it the moment the shell leaves Brain.
  const [areaFromLife, setAreaFromLife] = useState(false);
  useEffect(() => { if (active !== "brain") setAreaFromLife(false); }, [active]);
  // TAPPING THE TAB YOU ARE ON GOES BACK TO ITS ROOT (2026-09-29 click-through
  // audit: "five taps on Brain did not navigate"). The Health area is a screen
  // INSIDE the Brain tab (Life > Areas > Health jumps to it), so from Health
  // the Brain tab already reads as active and setActive("brain") changed
  // nothing: the flow kept its own open screen, and only a reload got out.
  // iOS's own rule for a tab bar is that a second tap pops to the root, so a
  // tap on the active tab bumps this, which is part of the flow's key below
  // and remounts it fresh (the same thing any other tab's tap already does to
  // the tab you leave).
  const [rootNonce, setRootNonce] = useState(0);

  // WHERE YOU CAME FROM (Dave 2026-09-21: "There are a bunch that take you to
  // other pages and not the previous page"). See shell/navOrigin.tsx for what
  // the audit found and why this is carried with the jump rather than kept as
  // an app-wide history stack. `jump` is the one door every CROSS-TAB
  // navigation goes through; a tab tap is a new root and clears it.
  const [origin, setOrigin] = useState<NavOrigin | null>(null);
  // Reminders opened from the foot of All Tasks: its Back says All Tasks and goes there ("Back is where you came from"). Any root move forgets it.
  const [remFromTasks, setRemFromTasks] = useState(false);
  const placeRef = useRef<{ key: string; seg: LifeSegment | undefined }>({ key: "chat", seg: undefined });
  const jump = (run: () => void) => {
    const { key } = placeRef.current;
    const d = DESTINATIONS.find((x) => x.key === key);
    setOrigin({ key, label: d?.label ?? (key === "more" ? "Settings" : "Back") });
    run();
  };
  const clearAllRef = useRef<() => void>(() => {});
  // THE CONVERSATION, FROM ANYWHERE: a new root, every pending intent cleared, in the main one. No door of the menu leads there (Dave, 25
  // December 2026: "talking is the app itself"), so "Conversation" at the top left always does.
  const goHome = () => {
    clearAllRef.current();
    setRemFromTasks(false);
    setOrigin(null);
    setThread(null);
    setWithAgents(false);
    setActive("chat");
  };
  // How many mounted pages are offering the way home through their own back
  // control. While one is, the shell's return pill stands down rather than
  // drawing a second back beside it.
  const [claims, setClaims] = useState(0);
  // Stable by construction: useLeaveVia's effect depends on it, and a claim
  // that changed identity every render would claim in a loop.
  const claim = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);
  // The page a jump opened has closed to its own root: end the origin so the
  // return pill is not left with nothing to be the way home from. Stable.
  const clearOrigin = useCallback(() => setOrigin(null), []);
  const navBack = (): boolean => {
    const o = origin;
    if (!o) return false;
    // Back to the conversation is the conversation: the same root the way back opens.
    if (o.key === "chat") { goHome(); return true; }
    setOrigin(null);
    clearAllRef.current();
    setActive(o.key);
    return true;
  };
  // Deep-link into a More subpage (Email's Open Connections, Catalog V3.1).
  const [moreRoute, setMoreRoute] = useState<MoreRoute | null>(null);
  // THE ONE-SHOT INTENTS (the B5 group, 2026-09-05). Every one of these used
  // to be a bare id read once by a child at its own mount and cleared only by
  // a manual tab tap, which is why a deep link into the tab you were already
  // on did nothing and a link you had already followed re-fired on every later
  // visit. They are all useOneShot now: a value plus a nonce, cleared by the
  // screen that opens the thing. See shell/intents.ts for the whole reasoning.
  //
  // Which Brain door to open (e.g. the routine editor from the Plan sheet).
  const brainIntent = useOneShot<string>();
  // S5-Q31: "Back to <day>" on Today needs the Brain tab to land IN the live
  // session, not just on the health category's page. Consumed by the category
  // page itself, not by BrainFlow: the flag has to survive until the page it
  // belongs to is mounted.
  const gymIntent = useOneShot<true>();
  const workoutIntent = useOneShot<string>();
  // Which protected block to land straight into editing, when the tap that
  // opened the routine screen was ON a specific block (Today, Schedule).
  const routineBlockIntent = useOneShot<string>();
  const goToRoutine = (blockId?: string) => jump(() => { brainIntent.fire("routine"); if (blockId) routineBlockIntent.fire(blockId); else routineBlockIntent.clear(); setActive("brain"); });
  // One-shot deep-link into a target tab from a note connection, search, or
  // Quick Capture.
  const taskIntent = useOneShot<string>();
  // START NOW FROM TODAY (Dave 2026-09-17): the Start screen lives on the
  // Tasks tab, so Today hands it the task and goes there.
  const startIntent = useOneShot<string>();
  // One-shot filter intent for the Tasks tab (Up Next's See All lands on All).
  const projectIntent = useOneShot<string>();
  const eventIntent = useOneShot<string>();
  // THE REMINDERS REBUILD (push C): a reminder banner's Open lands on the
  // reminder itself, on Today, when it has no linked item to open instead.
  const reminderIntent = useOneShot<string>();
  /** The sidebar's Reminders line: the whole list. */
  const remindersIntent = useOneShot<true>();
  /** Opens Focus, from anywhere: the bolt, or the Tasks list. */
  const focusIntent = useOneShot<boolean>();
  // Push D: a reminder linked to a health log opens that log on the Health
  // page (BrainFlow finds the health area itself).
  const healthLogIntent = useOneShot<string>();
  const goalIntent = useOneShot<string>();
  // Which Life segment a deep link wants. Undefined lets the tab remember.
  const [lifeSegment, setLifeSegment] = useState<LifeSegment | undefined>(undefined);
  // The nonce makes a repeat of the same segment a navigation too: LifeFlow
  // may already be mounted on another lens, and a stale prop is not a move.
  const [lifeNav, setLifeNav] = useState(0);
  // SHELL-F-12 (2026-09-05): every plain trip to the Life tab drops a filter
  // nobody asked for on this trip. The two doors that DO want one (Today's
  // See All and Overdue) fire it straight after this.
  const [lifeList, setLifeList] = useState<LifeList | null>(null);
  /** All Tasks opened at one of its groups (the menu's Waiting On). */
  const [lifeAt, setLifeAt] = useState<"waiting" | null>(null);
  const goLife = (seg: LifeSegment, list: LifeList | null = null, at: "waiting" | null = null) => { setLifeList(list); setLifeAt(at); setLifeSegment(seg); setLifeNav((n) => n + 1); setActive("life"); };
  // Person deep-link: BrainFlow opens Contacts, PeopleFlow opens the person.
  // The group came out with it (2026-09-05): there is one people list, so the
  // key never said anything the id did not.
  const personIntent = useOneShot<string>();
  const noteIntent = useOneShot<string>();
  // A home-page email notice opens THE THREAD, never the inbox. Landing in a
  // list he then has to search is the trip the old count line made him take.
  const mailIntent = useOneShot<string>();
  // Slice 08: Today's review line and a Waiting record open the Email tab on a focus, not a thread.
  const emailFocusIntent = useOneShot<EmailFocus>();
  // "Finish It" on an unsent draft, which is a different destination from a
  // thread: a draft composed from scratch has no thread to open.
  const draftIntent = useOneShot<string>();
  // UP-MIND-22 (2026-09-05): Chat wrote a message and wants the composer
  // open on it. The words travel in chat/composeDraft.ts; this carries only
  // the ask, the same way every other intent here carries only a pointer.
  const composeIntent = useOneShot<string>();
  // UP-MIND-24 (2026-09-05): "what did you say" about this person, asked in
  // Chat, which is where that question already has an answer (UP-MIND-21).
  const chatAskIntent = useOneShot<string>();
  // A question from the speech box, asked in Chat (2026-10-31).
  const chatQuestionIntent = useOneShot<string>();
  // Decision deep-link: BrainFlow opens Decisions, DecisionsFlow opens the record.
  const decisionIntent = useOneShot<string>();
  // S6-Q35: a fact captured through Quick Add lives in the Brain's "What
  // JARVIS Knows" list, not on a list a tab already renders -- same one-shot
  // shape as decisionIntent, just one door further in (Brain -> knows ->
  // the strand itself).
  const factIntent = useOneShot<string>();
  // SHELL-F-21: which account the Money tab should open.
  const accountIntent = useOneShot<string>();
  const receiptIntent = useOneShot<{ kind: "receipt" | "file"; id: string }>();
  const waitingIntent = useOneShot<string>();
  const trashIntent = useOneShot<string>();
  // Every intent the shell owns, for the one place that cancels them all.
  const allIntents = [remindersIntent, brainIntent, gymIntent, workoutIntent, routineBlockIntent, taskIntent, projectIntent, eventIntent, goalIntent, personIntent, noteIntent, mailIntent, draftIntent, composeIntent, chatAskIntent, chatQuestionIntent, decisionIntent, factIntent, accountIntent, receiptIntent, waitingIntent, trashIntent];
  // Going back closes whatever the jump opened, so the tab you return to is
  // the tab, not the tab with a stranger's sheet still on top of it.
  clearAllRef.current = () => { for (const i of allIntents) i.clear(); };
  // THE LIFE LISTS FOLD (remodel stage 2b, Alfred's audit item 10: "anything else is a question for the talk bar"). The doors that
  // opened the Tasks page on a filter, or the Goals list, ask the question the list answered, in the conversation.
  const askTalkBar = (q: string) => jump(() => { setThread(null); chatQuestionIntent.fire(q); setActive("chat"); });
  const navigateToNote = (id: string) => jump(() => { noteIntent.fire(id); setActive("notes"); });
  // B3-4 (2026-09-04): search does full text over note bodies and hands its
  // hits to this function with kind "note" (SearchFlow.tsx's open("note", id)),
  // but this had no note branch, so tapping a note in a search result closed
  // the overlay and went nowhere. navigateToNote, one line up, was already
  // the exact function every other note-opening path in this shell uses.
  const navigateToEntity = async (kind: string, targetId: string) => {
    if (kind === "note") { navigateToNote(targetId); return; }
    if (kind !== "person") return jumpToEntity(kind, targetId);
    const p = await people.get(targetId);
    if (!p) return; // deleted person: the link goes nowhere, quietly
    // One people list now: every person opens through Contacts.
    jump(() => { personIntent.fire(targetId); brainIntent.fire("contacts"); setActive("brain"); });
  };
  const jumpToEntity = (kind: string, targetId: string) => jump(() => {
    // UP-MIND-02 (2026-09-05): a Chat answer can cite an email thread, and
    // the shell already knows how to open one: the same one-shot Today's
    // mail notices ride. Without this branch a cited thread chip did nothing.
    if (kind === "trash") { trashIntent.fire(targetId); setMoreRoute("trash"); setActive("more"); return; }
    if (kind === "thread") { mailIntent.fire(targetId); draftIntent.clear(); setActive("messages"); return; }
    if (kind === "waiting") { emailFocusIntent.fire({ kind: "waiting", id: targetId }); setActive("messages"); return; }
    if (kind === "task") { taskIntent.fire(targetId); goLife("tasks"); }
    else if (kind === "project") { projectIntent.fire(targetId); goLife("projects"); }
    else if (kind === "event") { eventIntent.fire(targetId); setActive("schedule"); }
    // The way to the page an answer came from (F5 A).
    else if (kind === "place") {
      // The link under an answer about his tasks says All Tasks. It opened Full Day, which is today alone, until 28 December 2026.
      if (targetId === "task") goLife("tasks", "tasks");
      else if (targetId === "event") setActive("schedule");
      else if (targetId === "note") setActive("notes");
      else if (targetId === "waiting") goLife("tasks", "tasks", "waiting");
      else if (targetId === "thread") setActive("messages");
      else if (targetId === "bill" || targetId === "account" || targetId === "receipt" || targetId === "file") setActive("money");
      else { brainIntent.fire(targetId === "person" ? "contacts" : "decisions"); setActive("brain"); }
    }
    // Schedule as a view (remodel stage 5, audit item 15): HAiGEN opens it when he asks for his week.
    else if (kind === "schedule") { setActive("schedule"); }
    else if (kind === "goal") { goalIntent.fire(targetId); goLife("goals"); }
    else if (kind === "decision") {
      decisionIntent.fire(targetId);
      brainIntent.fire("decisions");
      setActive("brain");
    }
    else if (kind === "fact") {
      factIntent.fire(targetId);
      brainIntent.fire("knows");
      setActive("brain");
    }
    else if (kind === "email") { mailIntent.fire(targetId); setActive("messages"); }
    // A workout the coach answered from: its own Session Summary, inside the Health area that holds it.
    else if (kind === "workout") { void categories.list().then((l) => { const h = l.find((c) => effectiveKind(c.data) === "health"); if (h) { workoutIntent.fire(targetId); brainIntent.fire(h.id); setActive("brain"); } }); }
    else if (kind === "healthItem") { healthLogIntent.fire(targetId); setActive("brain"); }
    else if (kind === "receipt" || kind === "file") {
      if (targetId) receiptIntent.fire({ kind, id: targetId });
      setActive("money");
    }
    else if (kind === "account" || kind === "bill" || kind === "money") { if (targetId) accountIntent.fire(targetId); setActive("money"); }
    // LIFE_AREAS_TAB_HANDOFF (2026-09-16): the Areas tab opens a category's
    // own page the same way a search hit always has (SHELL-F-21) -- this was
    // missing from the shared function itself, so wiring the Areas tab to
    // navigateToEntity("category", id) silently did nothing (Dave: "I also
    // can't click on anything"). SearchFlow's own inline case below still
    // works and is now just one of two callers of the same branch.
    else if (kind === "category") { brainIntent.fire(targetId); setActive("brain"); }
  });
  const [notesChrome, setNotesChrome] = useState(true);
  const [ready, setReady] = useState(false);
  const [bootLate, setBootLate] = useState(false);
  const [, bumpCatVer] = useState(0);

  // ONE DOOR, AND IT IS FOCUS (2026-09-18, Dave: "why don't we combine focus
  // and pick one and roll it all under focus").
  //
  // This used to hold a second answer to the same question: rightNow picked a
  // task, RightNowSheet showed it with Just Fifteen / Just This One /
  // Something Else / Not Now, and Focus showed the same pick with Start Now /
  // Focus 15 Minutes / Done / Not This One. Two ranks, two vocabularies, two
  // shapes. The sheet is gone and every door -- the capture bar's bolt, the
  // Tasks list's own control -- opens Focus, which is still global: being
  // stuck happens wherever you are.
  // THE ONE DOOR (remodel stage 1, Alfred's audit item 3): "What should I do now" is the talk bar's job, so every Focus door asks Chat.
  const openFocus = () => askTalkBar("What should I do now?");


  const [captureOpen, setCaptureOpen] = useState(false);
  // THE SPEECH BOX (2026-10-31): the box opens typing or already recording. A link (capture/captureLink.ts) or the dock's mic
  // asks for recording; the words in the dock ask for typing.
  const [captureListen, setCaptureListen] = useState(false);
  const openCapture = (mode: CaptureMode) => { setCaptureListen(mode === "voice"); setCaptureOpen(true); };
  // A LINK OPENS THE BOX (approved 2026-10-28): the address the app was opened at, once, and a native app link while it runs.
  useEffect(() => {
    const take = (url: URL): boolean => {
      const mode = readCaptureLink(url);
      if (!mode) return false;
      try { window.history.replaceState(window.history.state, "", withoutCaptureLink(url)); } catch { /* a sandboxed frame: the box still opens */ }
      destinationAsked();
      openCapture(mode);
      return true;
    };
    try { take(new URL(window.location.href)); } catch { /* no address to read */ }
    return onAppUrl(take);

  }, []);
  // A TOAST BELONGS TO ITS SCREEN (2026-10-05). A receipt about the last screen's action does not ride along into the
  // next one: the tab, Search and Quick Capture each count as a screen. See shared/screenChange.ts and dismissForNavigation (shared/toast.ts).
  useEffect(() => { noteScreenChange(); }, [active, captureOpen]);

  // FIRST TAP, FIRST FETCH (audit 2026-09-29). Quick Capture and Search are
  // lazy chunks reached from the always-visible dock, so the first tap was
  // also the first network fetch of the chunk, and a slow or stale one threw
  // straight past every boundary to the root "Reload Fixes It" card. Warm both
  // shortly after boot (best effort; the real mount still runs the full
  // recovery ladder), so the tap finds them already in the module cache.
  useEffect(() => {
    // THE FIRST SCREEN'S CODE IS ASKED FOR AS THE SHELL MOUNTS (27 December 2026). The app opens on the conversation, which is a file of its
    // own, and it was only asked for when the boot ended: the boot's reads and that download ran one after the other. Now they run together.
    void ChatFlow.preload();
    // And the page he is about to be put back in, when this open is a return (shell/lastPlace.ts): asked for with the boot, not after it.
    const back = explicitDestinationAtBoot() ? null : returnPlace(userId);
    if (back) void firstScreenCode(back);
    const t = setTimeout(() => { void QuickCapture.preload(); }, 1500);
    const w = import.meta.env.PROD ? setTimeout(() => void warmPages(), 8000) : undefined;
    return () => { clearTimeout(t); clearTimeout(w); };
  }, []);

  // Bootstrap: seed default categories, publish them to the resolver, optionally
  // seed demo data, and load the saved tab layout. Runs before anything renders.
  //
  // B6-3 (2026-09-04): "A token refresh throws you back to Today." Supabase
  // silently rotates the access token roughly once an hour; NotesProvider's
  // services are memoized on [userId, accessToken] (correctly, since the
  // store needs the live token), so every refresh hands this effect a brand
  // new tasks/schedule/categories/... identity and it reran in full,
  // including the unconditional setActive(keys[0]) below. AppShell itself
  // never unmounts for a same-user token rotation (App.tsx keeps rendering
  // the same <NotesProvider><AppGate/></NotesProvider> tree), so firstBoot
  // survives across it and only a real remount (sign out, sign back in as
  // anyone) resets it. The rest of the bootstrap still reruns on every
  // identity change, which is harmless: seeding defaults and loading tabs
  // are idempotent.
  // UP-PLAT-09: held in a ref so the bootstrap effect can apply the stored
  // text size without taking the appearance context as a dependency, which
  // would re-run seeding on every theme change.
  const appearance = useAppearance();
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  // The account's feedback style (encourage/): adopted once at boot, the same
  // way the appearance is, so a new phone is already as he left it.
  const feedback = useFeedback();
  const feedbackRef = useRef(feedback);
  feedbackRef.current = feedback;

  // A RETURN IS NOT A FRESH OPEN (shell/lastPlace.ts). What the boot asks and does when this open is him coming back: both are set further
  // down, where the doors they walk through are, and are read here when the boot ends.
  const comeBackRef = useRef<(areasNow: { id: string }[] | null) => Promise<Kept | null>>(async () => null);
  const walkBackRef = useRef<(back: Kept) => void>(() => {});
  /** The code of the page he is put back in, for the launch screen. Null on a fresh open: the conversation's. */
  const firstCode = useRef<Promise<void> | null>(null);
  /** How far down that page he was, until it has been put back or he has gone somewhere else. */
  const returning = useRef<{ top: number; spot: string | null } | null>(null);
  const firstBoot = useRef(true);
  useEffect(() => {
    let on = true;
    // THE SHELL OPENS WHETHER OR NOT THE SERVER ANSWERS (27 December 2026, live, signed in as Dave: "only the Loading HAiGEN splash, then a
    // completely blank white page", for thirty seconds and more). The server had stopped answering. Everything this boot reads was already
    // on the phone except the two account settings below, which were asked of the server one after the other with fifteen seconds each,
    // and nothing was drawn until both gave up: the splash lifts itself at ten. So the settings get a moment and are taken late if they
    // come late, and the whole boot has a limit after which the shell opens on what the phone holds while the rest goes on behind it.
    // Past the limit the shell is opened by the effect under this one (bootLate), and this boot goes on to its end as before.
    let late = false;
    const limit = setTimeout(() => { late = true; if (on) setBootLate(true); }, BOOT_LIMIT_MS);
    (async () => {
      // Audit 2026-09-11 item 6 (fixed 2026-09-13): the whole boot in one
      // guard. Any read here throwing used to skip setReady, which is a
      // blank screen until relaunch. The shell now opens on whatever loaded,
      // says so, and the tab bar falls back to the stored or default keys.
      let prof: Awaited<ReturnType<typeof profile.get>> | null = null;
      // His areas as the boot read them, for a return to one of them: null when they could not be read.
      let areasNow: { id: string }[] | null = null;
      try {
      prof = await profile.get();
      // SHELL-F-15 (2026-09-05): seeding used to run on every boot with "no
      // categories" as its signal for a first run, so an account whose owner
      // deliberately removed every area in intake got all six back on the
      // first screen. The marker on the profile is the signal now. It is
      // written here too, so an account that predates the marker stops being
      // ambiguous after one boot.
      if (!prof?.areasSeeded) {
        await categories.seedDefaults(prof?.template ?? "personal");
        if (prof) {
          try { await profile.save({ areasSeeded: true }); }
          catch { /* the next boot marks it; seeding is idempotent either way */ }
        }
      }
      const cats = await categories.list();
      areasNow = cats;
      if (!on) return;
      setCategoryRegistry(cats.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color })));
      // The shell is already up: the lines on it are told the names have arrived.
      if (late) bumpCatVer((v) => v + 1);
      // Dynamic, and behind the build constant, so the real bundle never
      // contains the seed module at all (see vite.config.ts).
      if (__DEMO_SEED__ && seedDemo) {
        const seed = await import("../data/seed");
        await seed.seedDemoData(tasks, schedule, cats, { areas, goals, projects, money, people, decisions, seal: sealSvc ?? undefined, ledger: ledgerSvc ?? undefined, gym });
        seed.seedDemoMail();
      }
      if (!on) return;
      // UP-PLAT-09 / UP-PLAT-10 (2026-09-06): the account's appearance wins
      // over whatever this phone happened to have stored, so signing in on a
      // new device is already the theme and the text size he chose. pull()
      // reconciles the two by the server's own monotonic stamp and returns
      // the winner, so an offline change made here is not thrown away by a
      // launch that reaches the network.
      // Both at once, a moment's wait, and taken whenever they land: what this phone holds is already on the screen, so a server that
      // is slow or silent costs him nothing but the account's copy arriving late.
      const account = <T,>(key: string, take: (v: T) => void): Promise<void> =>
        Promise.resolve(settings?.pull<T>(key)).then((v) => { if (on && v) take(v); }, () => { /* the phone's copy stands */ });
      // A PHONE THAT HOLDS HIS SETTINGS DOES NOT WAIT FOR THEM (27 December 2026; Dave: "loading, processing, ect still are subpar", and
      // the builder seat's measure: every open waited on this round trip before the first screen). The wait is only for a phone that
      // holds neither, a new device, so it does not open in a look that is not his and then change. Either way both are taken when they land.
      const held = settings?.local(SETTING_APPEARANCE) !== undefined || settings?.local(SETTING_FEEDBACK) !== undefined;
      const both = Promise.all([
        account<Partial<Appearance>>(SETTING_APPEARANCE, (v) => appearanceRef.current.applyAppearance(v)),
        account<unknown>(SETTING_FEEDBACK, (v) => feedbackRef.current.adopt(v)),
      ]);
      if (!held) await within(both, SETTINGS_WAIT_MS);
      // 2026-09-12: and the same for whether a finished thing closes itself
      // (bigger/doneClearing.ts). Pulled for the mirror's sake only: every
      // reader takes it synchronously off the mirror, so there is nothing to
      // apply here. A phone that has not synced reads Ask First, which is the
      // half that cannot close anything behind him.
      void settings?.pull<string>(SETTING_DONE_CLEARING);
      // 2026-09-13: and where a task made from an email goes (tasks/emailTasks.ts).
      void settings?.pull<string>(SETTING_EMAIL_TASKS);
      } catch (e) {
        if (!on) return;
        console.error("boot", e);
        showToast({ error: true, message: "Couldn't Load Everything · Try Again in a Moment" });
      }
      if (!on) return;
      // A RETURN IS NOT A FRESH OPEN (shell/lastPlace.ts). Read from the phone; a record is asked after for a moment and no longer, and the
      // boot's own limit still stands over it: past it the shell is opened by the effect under this one.
      const back = firstBoot.current ? await comeBackRef.current(areasNow) : null;
      if (!on) return;
      clearTimeout(limit);
      // A tap may already have opened its page during the reads above.
      // Check again after awaiting a saved record, including on a late boot.
      if (firstBoot.current) {
        if (!explicitDestinationAtBoot()) {
          setActive("chat");
          if (back) walkBackRef.current(back);
        }
        firstBoot.current = false;
      }
      setReady(true);
    })();
    return () => { on = false; clearTimeout(limit); };
  }, [seedDemo, tasks, schedule, categories, profile, areas, goals, projects, money, people, decisions, sealSvc, ledgerSvc, gym, settings]);
  // The boot ran past its limit: the shell opens on what the phone holds, on the conversation, while the boot goes on behind it.
  useEffect(() => {
    if (!bootLate || ready) return;
    if (firstBoot.current) {
      if (!explicitDestinationAtBoot()) {
        setActive("chat");
        // On a late boot only use the place the phone already holds.
        const back = comeBackLate();
        if (back) walkBackRef.current(back);
      }
      firstBoot.current = false;
    }
    setReady(true);
  }, [bootLate, ready]);

  // Keep the category name/color resolver in sync when a category is created,
  // renamed, recolored, or deleted, so edits reflect live everywhere (schedule,
  // today, tasks) without an app restart.
  useEffect(() => {
    let on = true;
    const unsub = bus.subscribe((e) => {
      if (e.entityType !== ENTITY_CATEGORY) return;
      void (async () => {
        const cats = await categories.list();
        if (!on) return;
        setCategoryRegistry(cats.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color })));
        bumpCatVer((v) => v + 1);
      })();
    });
    return () => { on = false; unsub(); };
  }, [categories]);

  // UP-PLAT-01 (2026-09-06): DONE FROM THE LOCK SCREEN.
  //
  // Explicit state, never a toggle (SHARED-F-03): the banner button says
  // Done, so a task already done stays done and a second press is a no-op,
  // instead of un-ticking whatever the row happens to be now. A reminder is
  // a task wearing reminder facts, and "done" for that shape is the tick the
  // Reminders strip writes (a dated lastDone plus one counted enactment), not
  // task.done, so each shape goes to its own writer. attemptWrite carries the
  // failure path: a Done pressed with no signal says so rather than lying.
  const doneFromBanner = async (taskId: string) => {
    const t = await tasks.task(taskId);
    if (!t) return; // deleted since the banner was scheduled
    if (t.reminder) {
      if (isReminderDone(t.reminder, todayISO())) return;
      await changeReminder(tasks, taskId, () => tasks.tickReminder(taskId, todayISO()), `Ticked ${t.text}`);
      return;
    }
    if (t.done) return;
    // A SET, NOT A FLIP (issue 102): finished elsewhere since the banner was
    // read stays finished, and a refused write never says Completed.
    let changed = false;
    const ok = await attemptWrite(async () => {
      const result = await tasks.completeTask(taskId);
      if (!result.ok) throw new Error("not written");
      changed = result.changed;
    });
    if (ok && changed) showToast({
      message: `Completed ${t.text}`, actionLabel: "Undo",
      onAction: () => void attemptWrite(async () => {
        if (!(await tasks.restoreCompletion(taskId, t))) throw new Error("not restored");
      }),
    });
  };

  // SNOOZE FROM THE BANNER (the reminders rebuild, push C): fifteen minutes
  // from the clock, the reminder's own snooze, logged as one; the ensure
  // effect below reschedules the alert from the new time.
  const snoozeFromBanner = async (taskId: string) => {
    const t = await tasks.task(taskId);
    if (!t?.reminder) return;
    const today = todayISO();
    if (isReminderDone(t.reminder, today)) return;
    const to = snoozeTime(nowHHMM(), BANNER_SNOOZE_MIN);
    await changeReminder(tasks, taskId, () => tasks.snoozeReminder(taskId, to, today), `Snoozed ${t.text} · ${minutesLabel(BANNER_SNOOZE_MIN)}`);
  };
  // OPEN FROM THE BANNER: the linked item when there is one (opening never
  // completes the reminder), otherwise the reminder on Today. Either way
  // the open is written to its history.
  const openFromBanner = async (taskId: string) => {
    const t = await tasks.task(taskId);
    if (!t?.reminder) { setActive("chat"); return; }
    void tasks.logReminderEvent(taskId, "notificationOpened");
    const link = t.reminder.linkedItem;
    if (link) { void navigateToEntity(link.type === "contact" ? "person" : link.type, link.id); return; }
    reminderIntent.fire(taskId);
    setThread(null);
    setActive("chat");
  };

  // TOMORROW, through the one push path. Auto-Sweep moves a task with
  // TasksService.setDue and nothing else (tasks/autoSweep.ts:103), which is
  // where the slips counter advances and task.pushed fires, so the banner
  // uses the same call and the two stay one system.
  const tomorrowFromBanner = async (taskId: string) => {
    const t = await tasks.task(taskId);
    if (!t || t.done) return;
    const to = addDays(todayISO(), 1);
    if (t.due === to) return; // already there: pressing again is not a second slip
    await moveWithUndo(tasks, taskId, to, `Moved ${t.text} to Tomorrow`, undefined, t);
  };

  // S1-04 (2026-09-04): "A notification tap lands nowhere." AppShell is the
  // one place that owns tab navigation and outlives every screen, so it is
  // the single subscriber that turns a tap into a real destination.
  // Check-ins land on Today (both the morning nudge into Up Next and the
  // evening mood ask are things Today itself surfaces).
  //
  // UP-PLAT-01 (2026-09-06): and the two reminder blocks now land on the
  // THING, not its tab. The banner carries the id in `extra`, so a task
  // reminder opens that task's sheet on the Life tab and an event rung opens
  // that event's sheet on Schedule. A banner from an older build carries no
  // extra and still lands on the tab, exactly as it did before.
  useEffect(() => {
    void registerNotificationActions();
    return onNotificationTap((tap) => {
      if (tap.actionId === ACTION_DONE && tap.taskId) { void doneFromBanner(tap.taskId); return; }
      if (tap.actionId === ACTION_TOMORROW && tap.taskId) { void tomorrowFromBanner(tap.taskId); return; }
      if (tap.actionId === ACTION_SNOOZE && tap.taskId) { void snoozeFromBanner(tap.taskId); return; }
      // A tap that opens something is him saying where he wants to be: a return stands down (shell/lastPlace.ts).
      destinationAsked();
      if (tap.kind === "reminder") {
        if (tap.taskId) void openFromBanner(tap.taskId);
        else setActive("chat");
        return;
      }
      if (tap.kind === "event") {
        if (tap.eventId) eventIntent.fire(tap.eventId);
        setActive("schedule");
        return;
      }
      if (tap.kind === "morning" || tap.kind === "evening") setActive("today"); // the check-ins are asked on Full Day
      // THE CONNECTION INCIDENT (Spec 3): the Email tab, where the banner is. It re-proves the status on arrival.
      if (tap.kind === "connection") { void refreshStatus.current(true); setActive("messages"); }
    });
    // The intents' fire/clear are stable (shell/intents.ts) and setState is
    // stable, so the only real dependency here is the service identity, which
    // rotates with the access token.
  }, [tasks]);

  // Leaving Notes always restores the dock.
  useEffect(() => {
    if (active !== "notes") setNotesChrome(true);
  }, [active]);

  // TODAY-F-02: the local date, watched. Today's key below hangs off it.
  const dayKey = useDayKey();

  // TODAY-F-15 (2026-09-05): reminders were armed by ONE effect inside
  // TodayFlow, so a user who lived in the Tasks tab, or was away for the
  // weekend, ran out of scheduled fire times with no warning. The seam
  // expands a week now, and this re-arms that week from wherever he is: once
  // the shell is up, again whenever the app comes back to the foreground,
  // and again when the day rolls over. Same queue as every other scheduler
  // call (SHARED-F-06), so it cannot interleave with Today's own.
  // 2026-10-04: the arguments come from armTaskReminders (tasks/armReminders),
  // the same builder Today and the Reminder Settings save use, so whichever
  // of them runs last arms with the person's Hide Sensitive Details and Quiet
  // Hours instead of undoing them.
  useEffect(() => {
    if (!ready) return;
    const arm = () => void armTaskReminders({ tasks, profile, categories }, todayISO());
    arm();
    const onVisible = () => { if (document.visibilityState === "visible") arm(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [ready, tasks, profile, categories, dayKey]);

  // BROWSER-F-12 (2026-09-05), option A. Chat rendered its own "Ask · tell ·
  // paste" composer AND the shell kept the capture dock under it, so one
  // screen carried two fields making nearly the same promise. Chat keeps its
  // own composer, which is the one that belongs to the conversation, and the
  // dock steps aside the way it already does for the note editor. The TAB BAR
  // is not the dock and stays: hiding it on a tab you can open from the tab
  // bar would strand you there, which is why these are two flags now and not
  // one.
  // H-11 / R8 (Health Push B, 2026-09-12): a live gym session hides the tab
  // bar and the dock the way the note editor does; see gym/sessionChrome.ts.
  // "Ask HAiGEN About This" on any record: the conversation comes up with that record named above the box (T1).
  const asks = useAboutAsks();
  const asksSeen = useRef(asks);
  useEffect(() => { if (asksSeen.current !== asks) { asksSeen.current = asks; jump(() => { setWithAgents(false); setThread(askThread()); setActive("chat"); }); } });
  const wide = useWide();
  const askRef = useRef(askTalkBar);
  askRef.current = askTalkBar;
  useEffect(() => answerSearchAll((w) => askRef.current("Search for " + w)), []);
  const sessionOpen = useSessionOpen();
  // A NEW SCREEN STARTS AT ITS TOP (2026-09-21, measured on a real render).
  //
  // .app-scroll is ONE scroller for the whole app, and it keeps its
  // scrollTop when the thing inside it is replaced. Walk down a program day
  // to reach Start, and the live session opens with the scroller still 34px
  // down -- which puts the exercise dots and the "1 of 7" under the sticky
  // nav bar, half-drawn and unreadable, on the first frame of a workout.
  //
  // It is not specific to the gym: any screen swapped in under a scroller
  // that has been scrolled inherits somebody else's position. The tab and
  // the live session are the two changes this component can see, so they are
  // the two it answers for. `instant` because this is not a movement the
  // person made and animating it would look like a glitch.
  const scroller = useRef<HTMLDivElement>(null);
  // THE CONVERSATION KEEPS ITS PLACE (M051): back from a place lands where he was reading, not at the top of the day. The day message fills
  // in as its reads land, so the place is put back as the page grows, and stops the moment he touches it.
  const kept = useRef<Record<string, number>>({});
  const asking = !!chatQuestionIntent.value || !!chatAskIntent.value;
  useEffect(() => { if (asking) setWithAgents(false); }, [asking]);
  const agents = active === "chat" && withAgents && !asking;
  const agentsUnread = useAgentsUnread(supabase as unknown as RpcClient | null, agents);
  // What he sent his agents goes on sending whatever page he is on, and from where it was when the app was closed.
  useEffect(() => { if (supabase) { openTrace(userId, supabase as unknown as RpcClient); openOutbox(userId, supabase as unknown as RpcClient, fileStore); } }, [userId, fileStore]);
  // A PROBLEM NEVER JUST SITS THERE (Dave, 26 December 2026; shared/handOff.ts). The one way a problem line or a failure toast anywhere
  // hands itself to his agents: a post to his own Room, under a key, so the same problem handed twice in a day is one message.
  useEffect(() => {
    if (!supabase || !session || !userId) { setHandOffDoor(null); return; }
    const client = supabase as unknown as RpcClient;
    setHandOffDoor(async (body, key) => (await roomPostOnce(client, body, null, key)).ok, typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "");
    return () => setHandOffDoor(null);
  }, [userId, !!session]);
  // His own clock, for the intake his assistants read at check-in (0093): "today" is his, never a server's guess.
  useEffect(() => { if (supabase && session && userId) void saveOwnerClock(supabase as unknown as RpcClient, userId); }, [userId, session]);
  // A tap on a ping lands where it pointed (24 December 2026): the Room for a message, the Hub for a question, a request or trouble.
  // Every sheet says it is a dialog (10/10 item 22; shared/sheetDialog.ts).
  useEffect(() => watchSheets(), []);
  // And on the exact thing (27 December 2026): the page that opens takes what the alert named (push/pingOwed.ts). Trouble is a line on
  // Needs You, so an alert that names one opens that page; one that names nothing opens the Hub, as before.
  usePhonePings(session?.access_token, (where, thing) => {
    destinationAsked();
    closeSide();
    if (where === "room") { goHome(); setWithAgents(true); }
    else if (thing?.kind === "trouble" || thing?.kind === "digest") sideDoors.needs();
    else jump(() => { brainIntent.fire("aihub"); setActive("brain"); });
  });
  const spot = active + ":" + (agents ? "agents" : thread ?? "");
  // Before paint: the old page's place has to be let go of before the shorter new page drags the scroll to its top and that is taken for him.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    // A RETURN (shell/lastPlace.ts): the page he is put back in opens as far down as he was. It belongs to the first place drawn after
    // the boot and to no other, and it is let go of once it has held or he has touched the page.
    let back = returning.current;
    if (back && back.spot === null) back.spot = spot;
    if (back && back.spot !== spot) back = returning.current = null;
    const want = back ? back.top : active === "chat" ? kept.current[spot] ?? 0 : 0;
    box.scrollTo?.({ top: want, behavior: "instant" as ScrollBehavior });
    const keep = () => { kept.current[spot] = box.scrollTop; };
    let settling = want > 0 && typeof ResizeObserver !== "undefined";
    const hold = () => { if (settling && box.scrollTop < want) box.scrollTop = want; };
    const ro = settling ? new ResizeObserver(hold) : null;
    if (ro && box.firstElementChild) ro.observe(box.firstElementChild);
    // The page come back to is still arriving, its code and then its lines, and what stands in the scroller is replaced under it: each
    // thing that takes its place is watched as well, or the place is lost with the skeleton that was measured.
    const mo = back && settling && typeof MutationObserver !== "undefined" ? new MutationObserver(() => { for (const c of Array.from(box.children)) ro?.observe(c); hold(); }) : null;
    mo?.observe(box, { childList: true, subtree: true });
    const stop = () => { settling = false; mo?.disconnect(); if (back && returning.current === back) returning.current = null; keep(); };
    const t = setTimeout(stop, !settling ? 0 : back ? RETURN_SETTLE_MS : 2500);
    const onScroll = () => { if (!settling) keep(); };
    box.addEventListener("scroll", onScroll, { passive: true });
    box.addEventListener("touchstart", stop, { passive: true });
    box.addEventListener("wheel", stop, { passive: true });
    // A return is held longer, so any press on the page ends it as well: a scroll bar dragged with a mouse is him too.
    if (back) box.addEventListener("pointerdown", stop, { passive: true });
    return () => { clearTimeout(t); ro?.disconnect(); mo?.disconnect(); box.removeEventListener("scroll", onScroll); box.removeEventListener("touchstart", stop); box.removeEventListener("wheel", stop); box.removeEventListener("pointerdown", stop); };
  }, [active, spot, sessionOpen, rootNonce]);
  // THE FIRST OPEN (Dave 2026-10-11, visual catalog, Motion): the first time a screen opens in a launch its cards rise
  // and fade in; never again on a visit. See shared/screenEntrance.ts.
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (!ready || !scroller.current) return;
    return watchScreenEntrances(scroller.current, () => activeRef.current);
  }, [ready]);
  const showChrome = active === "notes" ? notesChrome : !sessionOpen;
  const main = active === "chat" && thread === null;

  // The boot splash (index.html) stays up until the shell is ready AND the first screen's own code has arrived and drawn, then fades: it
  // used to lift on an empty page (shared/splash.ts, dismissSplashAfter). The wait has its own limit, so a file that never comes holds nothing.
  // On a return the first screen is the page he is put back in, so it is that page's code the launch screen waits for, under the same limit.
  useEffect(() => { if (ready) return dismissSplashAfter(firstCode.current ?? ChatFlow.preload()); }, [ready]);

  // THE MONTHLY SEAL (2026-08-25): once the shell is up, check whether the
  // previous month still needs its record and write it silently. Fire and
  // forget, guarded twice (localStorage marker, then the Store) so the cost
  // on an ordinary open is one localStorage read. Nothing renders from this
  // yet; the record just has to exist before the first report can say
  // "vs last month" honestly.
  useEffect(() => {
    if (!ready || !sealSvc) return;
    // v4 (2026-09-26, the pass-off): the bills, decisions, people and the
    // mail wait ride along, best-effort, so the sealed month can say what
    // Money, Mail, People and Decisions did. A failed read costs the seal
    // those cards, never the seal.
    const more = () => Promise.all([
      tasks.listTasks().catch(() => []),
      decisions.listAll().catch(() => []),
      categories.list().catch(() => []).then((cats) => peopleForDerivation(people, cats.map((c) => ({ id: c.id, name: c.data.name })))),
    ]).then(([t, d, p]) => ({ tasks: t, decisions: d.map((x) => x.data), people: p, waitDays: oldestWaitDays(Date.now()) }));
    void sealPreviousMonthIfDue(sealSvc, supabase as unknown as WindowClient | null, gym, goals, undefined, undefined, schedule, more)
      .catch(() => { /* a missed boundary retries on the next open */ });
  }, [ready, sealSvc, gym, goals, tasks, decisions, people, categories, schedule]);

  const newChat = () => { setOrigin(null); setWithAgents(false); setThread(newChatId(userId)); setActive("chat"); };
  // A line of the sidebar is a fresh start: the place opens at its own root with the way back to the conversation, never to the last place.
  // `hub` is the place the page lives inside (Contacts in Brain): its back leads to the conversation too, never to a place he was not in.
  const open = (run: () => void, hub?: string) => { clearAllRef.current(); setOrigin(hub ? { key: "chat", label: "Conversation", hub } : null); setRemFromTasks(false); setMoreRoute(null); setRootNonce((n) => n + 1); run(); };
  const sideDoors: SideDoors = {
    main: goHome,
    needs: () => open(() => setActive("needs")),
    newChat,
    chat: (id) => { setOrigin(null); setWithAgents(false); setThread(id); setActive("chat"); },
    place: (k) => open(() => { if (k === "life") setLifeList(null); setActive(k); }),
    list: (k, at) => open(() => goLife(k, k, at ?? null)),
    brain: (k) => k === "room" ? open(() => { setThread(null); setWithAgents(true); setActive("chat"); }) : open(() => { brainIntent.fire(k); setActive("brain"); }, "Brain"),
    area: (id) => open(() => { brainIntent.fire(id); setActive("brain"); }, "Brain"),
    training: (id) => open(() => { brainIntent.fire(id); gymIntent.fire(true); setActive("brain"); }, "Brain"),
    coach: () => { setOrigin(null); setWithAgents(false); setThread(COACH_THREAD); setActive("chat"); },
    reminders: () => open(() => { remindersIntent.fire(true); setActive("today"); }, "Full Day"),
    ask: askTalkBar,
    capture: () => openCapture("type"),
    setting: (r) => open(() => { setMoreRoute(r); setActive("more"); }, r === "settings" ? undefined : "Settings"),
    note: navigateToNote,
    record: (kind, id) => {
      if (kind === "category") open(() => { brainIntent.fire(id); setActive("brain"); }, "Brain");
      // Open the same sheet All Tasks uses. Only a record with a thread can then offer Open in Email.
      else if (kind === "waiting") open(() => { waitingIntent.fire(id); goLife("tasks", "tasks", "waiting"); });
      else void navigateToEntity(kind, id);
    },
  };

  /** A page he asked the conversation for by name (chat/doors.ts), opened the way its line in the sidebar opens it. */
  const openDoor = (key: string) => {
    const door = doorBy(key), go = (health?: string) => door?.open(sideDoors, health);
    void categories.list().then((l) => go(l.find((c) => effectiveKind(c.data) === "health")?.id), () => go());
  };

  // A RETURN IS NOT A FRESH OPEN (Dave's list of 26 December 2026, line 25; shell/lastPlace.ts). His redesign stands: a fresh open is the
  // conversation with nothing stacked on it. But a page iOS threw away while he was in another app loads from nothing when he is back, and
  // to him he never left. So where he stands is kept on the phone as he moves and as the page is hidden, and a load that finds a place
  // newer than the window walks back into it through the menu's own doors: the back, the lit line and the page are what a tap would have made.
  const lineOpen = usePlaceOpen(), spotOpen = useSpotOpen();
  // Detail pages publish the same record that a return to this page would reopen.
  const seen = spotOpen && "record" in spotOpen ? spotOpen.record : null;
  useOpened(seen?.kind, seen?.id);
  const here: Place | null = (() => {
    // The main conversation is where every fresh open lands: nothing is kept, so nothing is returned to.
    if (active === "chat") return agents ? { at: "room" } : thread === null ? null : { at: "chat", id: thread };
    if (active === "needs") return { at: "needs" };
    if (active === "more") return { at: "setting", route: spotOpen && "route" in spotOpen ? spotOpen.route : "settings" };
    if (active === "today") return lineOpen === "reminders" ? { at: "reminders" } : { at: "place", key: "today" };
    if (active === "life") return lineOpen === "goals" || lineOpen === "projects" ? { at: "list", key: lineOpen } : lineOpen === "tasks" || lineOpen === "waiting" ? { at: "list", key: "tasks" } : { at: "place", key: "life" };
    if (active !== "brain") return { at: "place", key: active };
    // A page inside the Brain names its own line (shell/whereOpen.ts). Training stands inside its area, and its door needs the area.
    const area = placesOpen().find((k) => k.startsWith("area-"))?.slice(5);
    if (area) return lineOpen === "training" ? { at: "training", id: area } : { at: "area", id: area };
    if (lineOpen === "room") return { at: "room" };
    return lineOpen ? { at: "brain", key: lineOpen === "triage" ? "contacts" : lineOpen } : { at: "place", key: "brain" };
  })();
  const hereRef = useRef<{ place: Place | null; record: OpenRecord | null }>({ place: null, record: null });
  hereRef.current = { place: here, record: here && here.at !== "room" && here.at !== "chat" && spotOpen && "record" in spotOpen ? spotOpen.record : null };
  const hereKey = JSON.stringify(hereRef.current);
  // Written when the place changes and when the page is hidden, never as he scrolls. Not before the boot has read it: until the shell is
  // up, what the phone holds is the place he is coming back to.
  useEffect(() => {
    if (!ready) return;
    const keep = () => keepPlace(userId, hereRef.current.place, hereRef.current.record, returning.current?.top ?? scroller.current?.scrollTop ?? 0);
    keep();
    const hidden = () => { if (document.visibilityState === "hidden") keep(); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", keep);
    return () => { document.removeEventListener("visibilitychange", hidden); window.removeEventListener("pagehide", keep); };
  }, [ready, userId, hereKey]);
  /** The place to put him back in on a boot that ran late: what the phone holds, with nothing asked of a server that is not answering. */
  const comeBackLate = (): Kept | null => {
    if (explicitDestinationAtBoot()) return null;
    const back = returnPlace(userId);
    return back?.record ? { place: back.place, scroll: 0, when: back.when } : back;
  };
  comeBackRef.current = async (areasNow) => {
    // AN EXPLICIT DESTINATION WINS: a link or a notification's tap that named where to go is where he is going (lastPlace's one check).
    if (explicitDestinationAtBoot()) return null;
    const back = returnPlace(userId);
    if (!back) return null;
    const p = back.place;
    // An area that is gone is no place any more: the conversation, and nothing said.
    if ((p.at === "area" || p.at === "training") && areasNow && !areasNow.some((c) => c.id === p.id)) return null;
    if (!back.record) return back;
    const there = store && userId ? await answered(store.read(userId, back.record.id), RECORD_CHECK_MS) : null;
    // No answer in the moment: the place the record was in, without it. An answer of nothing: it was deleted, so the conversation.
    if (!there) return { place: p, scroll: 0, when: back.when };
    return there.is ? back : null;
  };
  walkBackRef.current = (back) => {
    const r = back.record;
    // A record's own page stands over its list, whichever page he reached it from: the menu's door to that list, then the record on it.
    // So its own back leads to its list and that list's leads to the conversation, as if he had walked there.
    const p: Place = !r ? back.place : r.kind === "note" ? { at: "place", key: "notes" } : r.kind === "person" ? { at: "brain", key: "contacts" }
      : r.kind === "decision" ? { at: "brain", key: "decisions" } : { at: "list", key: r.kind === "goal" ? "goals" : "projects" };
    if (p.at === "room") sideDoors.brain("room");
    else if (p.at === "chat") { if (p.id === COACH_THREAD) sideDoors.coach(); else sideDoors.chat(p.id); }
    else if (p.at === "needs") sideDoors.needs();
    else if (p.at === "reminders") sideDoors.reminders();
    else if (p.at === "place") sideDoors.place(p.key);
    else if (p.at === "list") sideDoors.list(p.key);
    else if (p.at === "brain") sideDoors.brain(p.key);
    else if (p.at === "area") sideDoors.area(p.id);
    else if (p.at === "training") sideDoors.training(p.id);
    else sideDoors.setting(p.route as MoreRoute);
    if (r) ({ note: noteIntent, person: personIntent, decision: decisionIntent, project: projectIntent, goal: goalIntent })[r.kind].fire(r.id);
    // A conversation stands on its newest line by its own rule (chat/ChatFlow.tsx); a page is put back as far down as he was.
    returning.current = back.scroll > 0 && p.at !== "room" && p.at !== "chat" ? { top: back.scroll, spot: null } : null;
    firstCode.current = firstScreenCode(back);
  };

  if (!ready) return <div className="app-shell"><div className="app-scroll" /></div>;

  // The place a jump would return TO is the place you are standing in now.
  placeRef.current = { key: originPlace(active, areaFromLife), seg: lifeSegment };

  // THE DAY'S FLOW, NEVER TWICE AT ONCE. As Needs You and as Full Day it is a page; on the opening screen only its once-a-day jobs run (the sweep,
  // autopay, the draft), because the chat stands alone there (Dave, 23 December 2026, 12:41 AM: "Nothing stacked on top of it").
  const dayFlow = (home: HomeDoors | undefined, jobsOnly = false) => <TodayFlow home={home} jobsOnly={jobsOnly}{...(remFromTasks ? { remindersFrom: { label: "All Tasks", onBack: () => { setRemFromTasks(false); setActive("life"); } } } : {})} remindersOpen={remindersIntent.value} remindersNonce={remindersIntent.nonce} onRemindersOpened={remindersIntent.clear} onOpenAgents={() => jump(() => { brainIntent.fire("aihub"); setActive("brain"); })} key={dayKey} focusOpen={focusIntent.value === true} focusNonce={focusIntent.nonce} onFocusOpened={focusIntent.clear} onStartNow={(id) => jump(() => { startIntent.fire(id); goLife("tasks"); })} reminderOpenId={reminderIntent.value} reminderNonce={reminderIntent.nonce} onReminderOpened={reminderIntent.clear} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onGoSchedule={() => jump(() => setActive("schedule"))} onGoTasks={() => askTalkBar("What's due today?")} onGoTasksAll={() => jump(() => goLife("tasks", "tasks"))} onGoTasksOverdue={() => askTalkBar("What's late?")} onProfile={() => { setMoreRoute("account"); setActive("more"); }} onEditRoutine={goToRoutine} onGoEmail={(threadId?: string, draftId?: string) => jump(() => { if (threadId) mailIntent.fire(threadId); else mailIntent.clear(); if (draftId) draftIntent.fire(draftId); else draftIntent.clear(); setActive("messages"); })} onGoEmailFocus={(focus) => jump(() => { emailFocusIntent.fire(focus); setActive("messages"); })} onGoConnections={() => jump(() => { setMoreRoute("connections"); setActive("more"); })} onOpenNote={navigateToNote} onOpenProject={(id) => void navigateToEntity("project", id)} onRestoreSpot={(kind, id) => { if (kind === "note") navigateToNote(id); else if (kind === "gym") { brainIntent.fire(id); gymIntent.fire(true); setActive("brain"); } else void navigateToEntity(kind, id); }}
          /* UP-MIND-24 (2026-09-05): the meeting line's two taps. Both go to
             screens that already answer the question: the person's own card
             for what is open, and Chat for what you told them. */
          onOpenPerson={(personId) => void navigateToEntity("person", personId)}
          onAskSaid={(personId) => jump(() => { setThread(null); chatAskIntent.fire(personId); setActive("chat"); })} onGoBigger={(goalId?: string) => { if (goalId) jump(() => { goalIntent.fire(goalId); goLife("goals"); }); else askTalkBar("How are my goals?"); }} />;
  const dayDoors: HomeDoors = {
    full: () => jump(() => setActive("today")),
    tasks: (at) => jump(() => goLife("tasks", "tasks", at ?? null)),
    focus: openFocus,
    visit: (k) => {
      // A decision is reviewed in the conversation, where its card is.
      if (k === "chat") { goHome(); return; }
      jump(() => { if (k === "aihub") { brainIntent.fire("aihub"); setActive("brain"); return; } if (k === "more") setMoreRoute(null); setActive(k); });
    },
  };
  // The shell's own doors a settings page asks for, wherever that page is opened from (more/doors.tsx): Settings itself, or the page of its
  // subject since Settings became a closed list of five (26 December 2026).
  const settingsDoors: SettingsDoors = {
    onSignOut: backendConfigured ? signOut : undefined,
    onArrangeSidebar: () => { setArrange((n) => n + 1); setSide(true); },
    onArrange: () => jump(() => { setActive("needs"); askDayPanel("arrange"); }),
    onPermissions: () => jump(() => { setActive("needs"); askDayPanel("tools"); }),
    onAssistants: () => jump(() => { brainIntent.fire("aihub"); setActive("brain"); }),
    onSubscription: () => sideDoors.setting("subscription"),
  };

  return (
    <NavOriginProvider value={{ origin, back: navBack, claim, claimed: claims > 0, clear: clearOrigin }}>
    <SettingsDoorsContext.Provider value={settingsDoors}>
    <GoogleSessionProvider>
    <GoogleAutoImport />
    {/* TRACK 3 (2026-09-19): a stranger books an hour through the public link
        and until now the host had no way to find out. Here rather than in a
        tab, so the schedule is right whether or not he opens the right
        screen. */}
    <BookingImportPump />
    {/* THE OLD MAIL PUMPS STAY OFF WHILE THE UNIFIED EMAIL TAB IS ON
        (docs/jarvis-unified, slice 09; IMPLEMENTATION-SPEC.md 00, 16, 17).
        Each of the four below runs on a timer: the Today and Email outboxes
        send what the old screens queued, the auto-reply answers mail by
        itself during a focus block, and the snapshot pump reads Gmail and
        asks the model every few hours. The unified tab promises that nothing
        reads, proposes or sends without a tap, so with email_intake_v1 on
        none of them mounts; their switches live in screens the flag replaces,
        and their queues are left exactly as they were for the flag going off
        again. With the flag off this block is what it was. */}
    {!flagOn("email_intake_v1") && <TodayOutboxPump />}
    {/* EMAIL-F-01 (2026-09-05): the Email tab's own outbox (Send, Schedule
        Send, Send & Next) is pumped here, where nothing unmounts on a tab
        switch, instead of inside MessagesFlow, which does. */}
    {!flagOn("email_intake_v1") && <MailOutboxPump ai={ai} />}
    {/* EMAIL-F-16 (2026-09-05): the heads-down auto-reply is a courtesy for
        the time he is NOT looking at his email, so it runs here rather than
        inside the Email tab, which is only mounted when he is. */}
    {!flagOn("email_intake_v1") && <AutoReplyPump />}
    {!flagOn("email_intake_v1") && <MailSnapshotPump />}
    {/* UP-MIND-05 (2026-09-05): the once-a-day consolidation ran from inside
        TodaySuggestions, so a day that screen never rendered was a day the
        Brain never reviewed. Keyed on the local day, mounted where the mail
        pump is, for the same reason. */}
    <BrainPump dayKey={dayKey} />
    {wide && showChrome && <Sidebar docked arrange={arrange} doors={sideDoors} waiting={waiting} {...(active === "chat" && !agents ? { thread } : { here: agents ? "room" : active })} onClose={closeSide} />}
    <div className={"app-shell" + (active === "chat" ? " quiet-shell" : "") + (wide && showChrome ? " shell-split" : "")}>
      {/* The one bar of the app (shell/TopBar.tsx). A live workout and an open note own the whole screen, as they always have. */}
      {showChrome && <TopBar waiting={waiting} onMenu={() => setSide(true)} onCapture={() => openCapture("type")}
        {...(active === "chat" && !agents && thread !== null ? { back: <ReturnPill home={goHome} />, title: thread === COACH_THREAD ? "AI Coach Chat" : "" } : active === "chat" ? { onNew: newChat, front: <FrontSwitch agents={agents} unread={agentsUnread} onPick={setWithAgents} /> } : { back: <ReturnPill home={goHome} />, title: active === "more" ? "Settings" : active === "life" && lifeList ? (lifeList === "goals" ? "Goals" : lifeList === "tasks" ? "All Tasks" : "Projects") : DESTINATIONS.find((d) => d.key === active)?.label ?? "" })} />}
      <div className="app-scroll" ref={scroller}>
        {/* key remounts the flow per tab; no transition class: tab switches
            are instant, like native iOS (RDB, Dave 2026-07-29) */}
        {/* S3-Q19 (2026-09-04): ErrorBoundary here is keyed on `active`, same
            as the div it wraps -- a crash in one tab's flow shows its own
            "Something Went Wrong" card while VoiceBar/TabBar (siblings,
            outside this boundary) keep working, and tapping any other tab
            remounts a fresh boundary for free (the key change unmounts the
            tripped instance). The root boundary in main.tsx stays as the
            outermost fallback for pre-shell crashes (Sign In, onboarding),
            where no tab bar exists yet. */}
        <Suspense fallback={<SkeletonScreen />}>
        <ErrorBoundary key={active + ":" + rootNonce}>
        <div key={active + ":" + rootNonce}>
        {/* TODAY-F-02 (2026-09-05): keyed on the local date as well as the
            tab, so a day change while the app sits on Today remounts it and
            every once-per-open job (the sweep, the autopay roll, the spot,
            the Day Loop draft, Fresh Start, the mail dismissals) runs for
            the new day instead of yesterday's. See shell/useDayKey.ts. */}
        {active === "today" && dayFlow(undefined)}
        {active === "needs" && dayFlow(dayDoors)}
        {active === "chat" && dayFlow(undefined, true)}
        {active === "life" && <LifeFlow waitingIntent={waitingIntent} list={lifeList} listAt={lifeAt} segment={lifeSegment} segmentNav={lifeNav} taskOpenId={taskIntent.value} taskNonce={taskIntent.nonce} onTaskOpened={taskIntent.clear} startOpenId={startIntent.value} startNonce={startIntent.nonce} onStartConsumed={startIntent.clear} projectOpenId={projectIntent.value} projectNonce={projectIntent.nonce} onProjectOpened={projectIntent.clear} goalOpenId={goalIntent.value} goalNonce={goalIntent.nonce} onGoalOpened={goalIntent.clear} onOpenNote={navigateToNote} onWhatNow={openFocus} onOpenDecision={(id) => void navigateToEntity("decision", id)} onGoEmail={(threadId) => jump(() => { mailIntent.fire(threadId); setActive("messages"); })} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onOpenCategory={(id) => { setAreaFromLife(true); void navigateToEntity("category", id); }} onOpenPlace={() => { setRemFromTasks(true); remindersIntent.fire(true); setActive("today"); }} />}
        {active === "schedule" && <ScheduleFlow core onEditRoutine={goToRoutine} openId={eventIntent.value} openNonce={eventIntent.nonce} onOpenConsumed={eventIntent.clear} onNavigate={(kind, id) => void navigateToEntity(kind, id)} onFocus={openFocus} />}
        {active === "brain" && <BrainFlow openKey={brainIntent.value} openNonce={brainIntent.nonce} onKeyConsumed={brainIntent.clear} routineBlockId={routineBlockIntent.value} onRoutineBlockConsumed={routineBlockIntent.clear} personOpenId={personIntent.value} personNonce={personIntent.nonce} onPersonConsumed={personIntent.clear} decisionOpenId={decisionIntent.value} decisionNonce={decisionIntent.nonce} onDecisionConsumed={decisionIntent.clear} factOpenId={factIntent.value} factNonce={factIntent.nonce} onFactConsumed={factIntent.clear} onOpenNote={navigateToNote} onOpenNotes={() => jump(() => setActive("notes"))} onOpenProject={(id) => void navigateToEntity("project", id)} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onOpenMoney={() => jump(() => setActive("money"))} autoOpenGym={gymIntent.value === true} gymNonce={gymIntent.nonce} onGymConsumed={gymIntent.clear} openWorkoutId={workoutIntent.value} workoutNonce={workoutIntent.nonce} onWorkoutConsumed={workoutIntent.clear} healthLogKey={healthLogIntent.value} healthLogNonce={healthLogIntent.nonce} onHealthLogConsumed={healthLogIntent.clear} />}
        {active === "notes" && <NotesFlow seed={seedDemo} onChrome={(c) => setNotesChrome(c.tabBar)} onNavigate={navigateToEntity} openId={noteIntent.value} openNonce={noteIntent.nonce} onOpenConsumed={noteIntent.clear} />}

        {active === "messages" && flagOn("email_intake_v1") && <EmailFlow briefAI={ai} openId={mailIntent.value} openNonce={mailIntent.nonce} onOpenConsumed={mailIntent.clear} focus={emailFocusIntent.value} focusNonce={emailFocusIntent.nonce} onFocusConsumed={emailFocusIntent.clear} onOpenConnections={() => jump(() => { setMoreRoute("connections"); setActive("more"); })} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onOpenModule={(m) => jump(() => { if (m === "Money") setActive("money"); else if (m === "Tasks") { setThread(null); chatQuestionIntent.fire("What's open?"); setActive("chat"); } else if (m === "Schedule") setActive("schedule"); })} />}
        {active === "messages" && !flagOn("email_intake_v1") && <MessagesFlow ai={ai} demoMail={seedDemo} openThreadId={mailIntent.value} threadNonce={mailIntent.nonce} onThreadConsumed={mailIntent.clear} openDraftId={draftIntent.value} draftNonce={draftIntent.nonce} onDraftConsumed={draftIntent.clear} composeNonce={composeIntent.nonce} onComposeConsumed={composeIntent.clear} onOpenConnections={() => jump(() => { setMoreRoute("connections"); setActive("more"); })} onOpenTask={(id) => void navigateToEntity("task", id)} />}
        {active === "money" && <MoneyFlow inTabBar onOpenTask={(id) => void navigateToEntity("task", id)} onOpenEntity={(k, id) => void navigateToEntity(k, id)} receiptIntent={receiptIntent} openAccountId={accountIntent.value} openNonce={accountIntent.nonce} onOpenConsumed={accountIntent.clear} />}
        {agents && <HubFlow initialScreen="room" front={{ onConnect: () => jump(() => { brainIntent.fire("aihub"); setActive("brain"); }) }} onBack={() => setWithAgents(false)} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} />}
        {active === "chat" && !agents && <ChatFlow
          key={thread ?? "main"}
          thread={thread}
          {...(main ? { main: true } : { onDeleteThread: () => { const id = thread; if (!id) return; void attemptWrite(() => chatSvc.deleteThread(id)).then((ok) => { if (ok) { setThread(null); showToast({ message: "Chat Deleted" }); } }); } })}
          askPersonId={chatAskIntent.value}
          askNonce={chatAskIntent.nonce}
          onAskConsumed={chatAskIntent.clear}
          askText={chatQuestionIntent.value}
          askTextNonce={chatQuestionIntent.nonce}
          onAskTextConsumed={chatQuestionIntent.clear}
          onOpen={(kind, id) => { if (kind === "room") setWithAgents(true); else if (kind === "door") openDoor(id); else if (kind === "needs") sideDoors.needs(); else void navigateToEntity(kind, id); }}
          // UP-MIND-22: the draft is already written and stored; this opens
          // the composer on it. Nothing sends without the user's tap there.
          onCompose={() => jump(() => { composeIntent.fire("chat"); setActive("messages"); })}
        />}

        {active === "more" && (
          <MoreFlow
            openRoute={moreRoute}
            trashIntent={trashIntent}
            onRouteConsumed={() => setMoreRoute(null)}
          />
        )}
        </div>
        </ErrorBoundary>
        </Suspense>
      </div>
      <ToastHost />
      {/* Where a page's select bar lands (2026-08-24). A page owns its own
          select mode, but the bar belongs in the fixed footer stack above the
          tab bar, not inside .app-scroll where it would scroll away from the
          selection it describes. A portal target rather than fixed
          positioning with an offset, because the tab bar has no fixed height:
          it is content plus the safe-area inset, so any number here would be
          wrong on some device. */}
      <div id="select-bar-host" />
      {/* THE BOX (Dave, 2026-12-22: "The small talk bar at the bottom of the old pages is not his design and it goes."). The conversation's
          own box stands here, pinned, and nowhere else. ChatFlow draws it, because its words are Chat's. */}
      <div id="chat-dock-host" hidden={active !== "chat"} />
      {side && !wide && <Sidebar arrange={arrange} doors={sideDoors} waiting={waiting} {...(active === "chat" && !agents ? { thread } : { here: agents ? "room" : active })} onClose={closeSide} />}
      {/* Each overlay wears its own boundary (audit 2026-09-29): they mount
          outside the tab boundary above, so a failed chunk or a render crash
          used to reach the root card. Now the sheet closes, a toast says so,
          and the next tap starts a clean import (see lazyWithRecovery). */}
      {captureOpen && <ErrorBoundary fallback={null} onFail={() => { setCaptureOpen(false); showToast({ error: true, message: "Couldn't Open Quick Capture · Try Again" }); }}><Suspense fallback={null}><QuickCapture ai={ai} screen={active} listen={captureListen} onClose={() => { setCaptureOpen(false); setCaptureListen(false); }} onOpen={(kind, id) => void navigateToEntity(kind, id)} onAsk={(q) => { setCaptureOpen(false); askTalkBar(q); }} /></Suspense></ErrorBoundary>}
    </div>
    </GoogleSessionProvider>
    </SettingsDoorsContext.Provider>
    </NavOriginProvider>
  );
}
