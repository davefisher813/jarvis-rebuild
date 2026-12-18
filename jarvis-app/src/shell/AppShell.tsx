import HomeTalk from "../today/HomeTalk";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { watchScreenEntrances } from "../shared/screenEntrance";
import { lazyWithRecovery } from "./chunkRecovery";
import TabBar from "./TabBar";
import VoiceBar from "./VoiceBar";
import ErrorBoundary from "../monitoring/ErrorBoundary";
// TODAY IS EAGER, THE REST ARE NOT (2026-08-26, build queue item 13).
// Today is the landing tab, so its code is needed to paint the first screen
// and lazy-loading it would only buy a skeleton nobody asked for. The other
// four are reached by a deliberate tap, and they already render inside the
// Suspense boundary below with a real SkeletonScreen fallback, so splitting
// them costs a skeleton frame on first visit and saves everyone the bytes
// on every cold load.
import TodayFlow from "../today/TodayFlow";
const MoreFlow = lazyWithRecovery(() => import("../more/MoreFlow"));
// LIFE (2026-09-01): Tasks and Your Life are one tab. LifeFlow owns the
// segment and mounts TasksFlow or BiggerPictureFlow under it.
const LifeFlow = lazyWithRecovery(() => import("../life/LifeFlow"));
const ScheduleFlow = lazyWithRecovery(() => import("../schedule/ScheduleFlow"));
const BrainFlow = lazyWithRecovery(() => import("../brain/BrainFlow"));
import { dismissSplash } from "../shared/splash";
import SkeletonScreen from "../shared/SkeletonScreen";
import { DEFAULT_TABS, DESTINATIONS, MAX_TABS, extrasFor, migrateTabs } from "./destinations";
import type { MoreRoute } from "../more/MorePage";
import { NavOriginProvider, originPlace, type NavOrigin } from "./navOrigin";
import ReturnPill from "./ReturnPill";
import { useTasks, useSchedule, useCategories, useProfile, useAreas, useGoals, useProjects, useMoney, usePeople, useDecisions, useOptionalSeal, useOptionalLedger, useGym, useSettings } from "../data/NotesProvider";
import { useAuth, useOptionalSession } from "../auth/AuthProvider";
import { useAdminAiGate } from "../ai/useAdminAiGate";
import { onNotificationTap, registerNotificationActions, ACTION_DONE, ACTION_TOMORROW, ACTION_SNOOZE, BANNER_SNOOZE_MIN } from "../shared/notifications";
import { useConnectionStatus } from "../connections/useConnectionStatus";
import { useConnectionAnnouncements, useIncidentLedger } from "../connections/useConnectionAnnouncements";
import { bannerModels } from "../connections/incidentView";
import { nowHHMM } from "../today/todayData";
import { armTaskReminders } from "../tasks/armReminders";
import type { LifeSegment } from "../life/LifeSegments";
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
const NotificationsFlow = lazyWithRecovery(() => import("../notifications/NotificationsFlow"));
const MoneyFlow = lazyWithRecovery(() => import("../money/MoneyFlow"));
const ChatFlow = lazyWithRecovery(() => import("../chat/ChatFlow"));

const QuickCapture = lazyWithRecovery(() => import("../capture/QuickCapture"));
const SearchFlow = lazyWithRecovery(() => import("../search/SearchFlow"));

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
import { noteScreenChange } from "../shared/screenChange";
import { useOneShot } from "./intents";
import { useSessionOpen } from "../gym/sessionChrome";
import { attemptWrite } from "../shared/guard";
import { useAppearance, type Appearance } from "../appearance/AppearanceProvider";
import { SETTING_APPEARANCE, SETTING_DONE_CLEARING, SETTING_EMAIL_TASKS, SETTING_FEEDBACK } from "../data/SettingsService";
import { useFeedback } from "../encourage/FeedbackProvider";
import { minutesLabel } from "../shared/duration";
import { readCaptureLink, withoutCaptureLink, type CaptureMode } from "../capture/captureLink";
import { onAppUrl } from "../native/appUrl";

// Hosts the app. The bottom tab bar is user-editable: tabKeys (from the profile)
// decides which pages are tabs; everything else lives in More. Any page can be
// the active content, whether reached from a tab or opened from More.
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
  const sealSvc = useOptionalSeal();
  // The demo's bills are seeded into Money's ledger, not as tasks.
  const ledgerSvc = useOptionalLedger();
  const settings = useSettings();
  const { signOut, backendConfigured } = useAuth();
  const ai = useAI();
  // The admin switch for this account (Dave 2026-09-30): asked of the server on
  // mount and on every return to the foreground. See ai/useAdminAiGate.ts.
  const session = useOptionalSession();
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
  const tabWarn = connStatus.answer && bannerModels(connStatus.answer.accounts, incidents.ledger).length > 0 ? ["messages"] : [];

  const [tabKeys, setTabKeys] = useState<string[]>(DEFAULT_TABS);
  const [fullDay, setFullDay] = useState(false);
  const [active, setActive] = useState<string>("today");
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
  const placeRef = useRef<{ key: string; seg: LifeSegment | undefined }>({ key: "today", seg: undefined });
  const jump = (run: () => void) => {
    const { key } = placeRef.current;
    const d = DESTINATIONS.find((x) => x.key === key);
    setOrigin({ key, label: d?.label ?? "Back" });
    run();
  };
  const clearAllRef = useRef<() => void>(() => {});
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
  const taskFilterIntent = useOneShot<string>();
  const projectIntent = useOneShot<string>();
  const eventIntent = useOneShot<string>();
  // THE REMINDERS REBUILD (push C): a reminder banner's Open lands on the
  // reminder itself, on Today, when it has no linked item to open instead.
  const reminderIntent = useOneShot<string>();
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
  const goLife = (seg: LifeSegment) => { taskFilterIntent.clear(); setLifeSegment(seg); setLifeNav((n) => n + 1); setActive("life"); };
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
  // Every intent the shell owns, for the one place that cancels them all.
  const allIntents = [brainIntent, gymIntent, routineBlockIntent, taskIntent, taskFilterIntent, projectIntent, eventIntent, goalIntent, personIntent, noteIntent, mailIntent, draftIntent, composeIntent, chatAskIntent, chatQuestionIntent, decisionIntent, factIntent, accountIntent];
  // Going back closes whatever the jump opened, so the tab you return to is
  // the tab, not the tab with a stranger's sheet still on top of it.
  clearAllRef.current = () => { for (const i of allIntents) i.clear(); };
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
    if (kind === "thread") { mailIntent.fire(targetId); draftIntent.clear(); setActive("messages"); return; }
    if (kind === "waiting") { emailFocusIntent.fire({ kind: "waiting", id: targetId }); setActive("messages"); return; }
    if (kind === "task") { taskIntent.fire(targetId); goLife("tasks"); }
    else if (kind === "project") { projectIntent.fire(targetId); goLife("projects"); }
    else if (kind === "event") { eventIntent.fire(targetId); setActive("schedule"); }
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
    // UP-CORE-05 (2026-09-05): the two routes a provenance line needs and
    // navigateToEntity did not have. An email source opens the thread it
    // names; a file source lands where its files live (FileScope has exactly
    // one value today, files/types.ts: "money", so the Money tab IS the
    // file's page, and a second scope needs a map here).
    else if (kind === "email") { mailIntent.fire(targetId); setActive("messages"); }
    else if (kind === "healthItem") { healthLogIntent.fire(targetId); setActive("brain"); }
    else if (kind === "file") { setActive("money"); }
    // MONEY LEDGER: a bill opens its own page in Money (the id rides the same
    // one-shot an account does); no id is the Money tab itself.
    // "money" is what the AI Hub's Open It sends for a captured bill or receipt
    // (hub/hubClient destinationKindOf), and it had no branch, so the tap set a
    // Back pill and opened nothing (2026-10-04). A bill's id opens its page; a
    // receipt's lands on the Money tab, where Receipts live.
    else if (kind === "bill" || kind === "money") { if (targetId) accountIntent.fire(targetId); setActive("money"); }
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
  const openFocus = () => jump(() => { setActive("today"); focusIntent.fire(true); });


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
      openCapture(mode);
      return true;
    };
    try { take(new URL(window.location.href)); } catch { /* no address to read */ }
    return onAppUrl(take);

  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  // A TOAST BELONGS TO ITS SCREEN (2026-10-05). A receipt about the last screen's action does not ride along into the
  // next one: the tab, Search and Quick Capture each count as a screen. See shared/screenChange.ts and dismissForNavigation (shared/toast.ts).
  useEffect(() => { noteScreenChange(); }, [active, searchOpen, captureOpen]);

  // FIRST TAP, FIRST FETCH (audit 2026-09-29). Quick Capture and Search are
  // lazy chunks reached from the always-visible dock, so the first tap was
  // also the first network fetch of the chunk, and a slow or stale one threw
  // straight past every boundary to the root "Reload Fixes It" card. Warm both
  // shortly after boot (best effort; the real mount still runs the full
  // recovery ladder), so the tap finds them already in the module cache.
  useEffect(() => {
    const t = setTimeout(() => { QuickCapture.preload(); SearchFlow.preload(); }, 1500);
    return () => clearTimeout(t);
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

  const firstBoot = useRef(true);
  useEffect(() => {
    let on = true;
    (async () => {
      // Audit 2026-09-11 item 6 (fixed 2026-09-13): the whole boot in one
      // guard. Any read here throwing used to skip setReady, which is a
      // blank screen until relaunch. The shell now opens on whatever loaded,
      // says so, and the tab bar falls back to the stored or default keys.
      let prof: Awaited<ReturnType<typeof profile.get>> | null = null;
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
      if (!on) return;
      setCategoryRegistry(cats.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color })));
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
      const storedAppearance = await settings?.pull<Partial<Appearance>>(SETTING_APPEARANCE);
      if (storedAppearance) appearanceRef.current.applyAppearance(storedAppearance);
      const storedFeedback = await settings?.pull<unknown>(SETTING_FEEDBACK);
      if (storedFeedback) feedbackRef.current.adopt(storedFeedback);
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
        showToast({ message: "Couldn't Load Everything · Try Again in a Moment" });
      }
      if (!on) return;
      const keys = migrateTabs(prof?.tabs?.length ? prof.tabs : DEFAULT_TABS);
      setTabKeys(keys);
      if (firstBoot.current) {
        setActive(keys[0] ?? "today");
        firstBoot.current = false;
      }
      setReady(true);
    })();
    return () => { on = false; };
  }, [seedDemo, tasks, schedule, categories, profile, areas, goals, projects, money, people, decisions, sealSvc, ledgerSvc, gym, settings]);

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
      const ok = await attemptWrite(() => tasks.tickReminder(taskId, todayISO()));
      if (ok) showToast({ message: `Ticked ${t.text}` });
      return;
    }
    if (t.done) return;
    // A SET, NOT A FLIP (issue 102): finished elsewhere since the banner was
    // read stays finished, and a refused write never says Completed.
    const ok = await attemptWrite(async () => { if (!(await tasks.completeTask(taskId)).ok) throw new Error("not written"); });
    if (ok) showToast({ message: `Completed ${t.text}` });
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
    const ok = await attemptWrite(() => tasks.snoozeReminder(taskId, to, today));
    if (ok) showToast({ message: `Snoozed ${t.text} · ${minutesLabel(BANNER_SNOOZE_MIN)}` });
  };
  // OPEN FROM THE BANNER: the linked item when there is one (opening never
  // completes the reminder), otherwise the reminder on Today. Either way
  // the open is written to its history.
  const openFromBanner = async (taskId: string) => {
    const t = await tasks.task(taskId);
    if (!t?.reminder) { setActive("today"); return; }
    void tasks.logReminderEvent(taskId, "notificationOpened");
    const link = t.reminder.linkedItem;
    if (link) { void navigateToEntity(link.type === "contact" ? "person" : link.type, link.id); return; }
    reminderIntent.fire(taskId);
    setActive("today");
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
    const ok = await attemptWrite(() => tasks.setDue(taskId, to));
    if (ok) showToast({ message: `Moved ${t.text} to Tomorrow` });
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
      if (tap.kind === "reminder") {
        if (tap.taskId) void openFromBanner(tap.taskId);
        else setActive("today");
        return;
      }
      if (tap.kind === "event") {
        if (tap.eventId) eventIntent.fire(tap.eventId);
        setActive("schedule");
        return;
      }
      if (tap.kind === "morning" || tap.kind === "evening") setActive("today");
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

  // SHELL-F-14 (2026-09-05): these two predate the attemptWrite convention
  // every other user-initiated write in the app goes through. The tab bar
  // moved on screen, the profile write failed silently, and the next launch
  // had the old bar back with nothing ever having said so.
  const toggleTab = (key: string) => {
    const has = tabKeys.includes(key);
    if (has && tabKeys.length === 1) return;
    if (!has && tabKeys.length >= MAX_TABS) return;
    const prev = tabKeys;
    const next = has ? tabKeys.filter((k) => k !== key) : [...tabKeys, key];
    setTabKeys(next);
    void attemptWrite(() => profile.save({ tabs: next })).then((ok) => { if (!ok) setTabKeys(prev); });
  };

  // Returns whether the write landed, so the drag list puts the rows back
  // itself (SHELL-F-11 taught ReorderList to listen for exactly this).
  const reorderTabs = async (next: string[]): Promise<boolean> => {
    const prev = tabKeys;
    setTabKeys(next);
    const ok = await attemptWrite(() => profile.save({ tabs: next }));
    if (!ok) setTabKeys(prev);
    return ok;
  };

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
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [active, sessionOpen, rootNonce]);
  // THE FIRST OPEN (Dave 2026-10-11, visual catalog, Motion): the first time a screen opens in a launch its cards rise
  // and fade in; never again on a visit. See shared/screenEntrance.ts.
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (!ready || !scroller.current) return;
    return watchScreenEntrances(scroller.current, () => activeRef.current);
  }, [ready]);
  const showTabBar = active === "notes" ? notesChrome : !sessionOpen;
  const home = active === "today" && !fullDay && showTabBar;
  const showCapture = showTabBar && active !== "chat";

  // The boot splash (index.html) stays up until the shell is actually ready,
  // then fades. This is the first real UI of a signed-in launch.
  useEffect(() => { if (ready) dismissSplash(); }, [ready]);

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

  if (!ready) return <div className="app-shell"><div className="app-scroll" /></div>;

  // The place a jump would return TO is the place you are standing in now.
  placeRef.current = { key: originPlace(active, areaFromLife), seg: lifeSegment };

  return (
    <NavOriginProvider value={{ origin, back: navBack, claim, claimed: claims > 0, clear: clearOrigin }}>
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
    <div className={"app-shell" + (home ? " quiet-shell" : "")}>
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
        <Suspense fallback={<SkeletonScreen hero={false} />}>
        <ErrorBoundary key={active + ":" + rootNonce}>
        <div key={active + ":" + rootNonce}>
        {/* TODAY-F-02 (2026-09-05): keyed on the local date as well as the
            tab, so a day change while the app sits on Today remounts it and
            every once-per-open job (the sweep, the autopay roll, the spot,
            the Day Loop draft, Fresh Start, the mail dismissals) runs for
            the new day instead of yesterday's. See shell/useDayKey.ts. */}
        {active === "today" && <TodayFlow home={home ? {
          full: () => { setFullDay(true); if (scroller.current) scroller.current.scrollTop = 0; },
          focus: openFocus, visit: k => jump(() => { if (k === "aihub") { brainIntent.fire("aihub"); setActive("brain"); return; } if (k === "more") setMoreRoute(null); setActive(k); }),
        } : undefined} onReviewChat={() => jump(() => setActive("chat"))} key={dayKey} focusOpen={focusIntent.value === true} focusNonce={focusIntent.nonce} onFocusOpened={focusIntent.clear} onStartNow={(id) => jump(() => { startIntent.fire(id); goLife("tasks"); })} reminderOpenId={reminderIntent.value} reminderNonce={reminderIntent.nonce} onReminderOpened={reminderIntent.clear} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onGoSchedule={() => jump(() => setActive("schedule"))} onGoTasks={() => jump(() => goLife("tasks"))} onGoTasksAll={() => jump(() => { goLife("tasks"); taskFilterIntent.fire("all"); })} onGoTasksOverdue={() => jump(() => { goLife("tasks"); taskFilterIntent.fire("overdue"); })} onSearch={() => setSearchOpen(true)} onProfile={() => { setMoreRoute("account"); setActive("more"); }} onEditRoutine={goToRoutine} onGoEmail={(threadId?: string, draftId?: string) => jump(() => { if (threadId) mailIntent.fire(threadId); else mailIntent.clear(); if (draftId) draftIntent.fire(draftId); else draftIntent.clear(); setActive("messages"); })} onGoEmailFocus={(focus) => jump(() => { emailFocusIntent.fire(focus); setActive("messages"); })} onGoConnections={() => jump(() => { setMoreRoute("connections"); setActive("more"); })} onOpenNote={navigateToNote} onOpenProject={(id) => void navigateToEntity("project", id)} onRestoreSpot={(kind, id) => { if (kind === "note") navigateToNote(id); else if (kind === "gym") { brainIntent.fire(id); gymIntent.fire(true); setActive("brain"); } else void navigateToEntity(kind, id); }}
          /* UP-MIND-24 (2026-09-05): the meeting line's two taps. Both go to
             screens that already answer the question: the person's own card
             for what is open, and Chat for what you told them. */
          onOpenPerson={(personId) => void navigateToEntity("person", personId)}
          onAskSaid={(personId) => jump(() => { chatAskIntent.fire(personId); setActive("chat"); })} onGoBigger={(goalId?: string) => jump(() => { if (goalId) goalIntent.fire(goalId); else goalIntent.clear(); goLife("goals"); })} />}
        {active === "life" && <LifeFlow segment={lifeSegment} segmentNav={lifeNav} taskOpenId={taskIntent.value} taskNonce={taskIntent.nonce} onTaskOpened={taskIntent.clear} startOpenId={startIntent.value} startNonce={startIntent.nonce} onStartConsumed={startIntent.clear} taskFilter={taskFilterIntent.value} filterNonce={taskFilterIntent.nonce} onFilterApplied={taskFilterIntent.clear} projectOpenId={projectIntent.value} projectNonce={projectIntent.nonce} onProjectOpened={projectIntent.clear} goalOpenId={goalIntent.value} goalNonce={goalIntent.nonce} onGoalOpened={goalIntent.clear} onOpenNote={navigateToNote} onWhatNow={openFocus} onOpenDecision={(id) => void navigateToEntity("decision", id)} onGoEmail={(threadId) => jump(() => { mailIntent.fire(threadId); setActive("messages"); })} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onOpenCategory={(id) => { setAreaFromLife(true); void navigateToEntity("category", id); }} />}
        {active === "schedule" && <ScheduleFlow onEditRoutine={goToRoutine} openId={eventIntent.value} openNonce={eventIntent.nonce} onOpenConsumed={eventIntent.clear} onNavigate={(kind, id) => void navigateToEntity(kind, id)} onFocus={openFocus} />}
        {active === "brain" && <BrainFlow openKey={brainIntent.value} openNonce={brainIntent.nonce} onKeyConsumed={brainIntent.clear} routineBlockId={routineBlockIntent.value} onRoutineBlockConsumed={routineBlockIntent.clear} personOpenId={personIntent.value} personNonce={personIntent.nonce} onPersonConsumed={personIntent.clear} decisionOpenId={decisionIntent.value} decisionNonce={decisionIntent.nonce} onDecisionConsumed={decisionIntent.clear} factOpenId={factIntent.value} factNonce={factIntent.nonce} onFactConsumed={factIntent.clear} onOpenNote={navigateToNote} onOpenProject={(id) => void navigateToEntity("project", id)} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onOpenMoney={() => jump(() => setActive("money"))} autoOpenGym={gymIntent.value === true} gymNonce={gymIntent.nonce} onGymConsumed={gymIntent.clear} healthLogKey={healthLogIntent.value} healthLogNonce={healthLogIntent.nonce} onHealthLogConsumed={healthLogIntent.clear} />}
        {active === "notes" && <NotesFlow seed={seedDemo} onChrome={(c) => setNotesChrome(c.tabBar)} onNavigate={navigateToEntity} openId={noteIntent.value} openNonce={noteIntent.nonce} onOpenConsumed={noteIntent.clear} />}

        {active === "messages" && flagOn("email_intake_v1") && <EmailFlow briefAI={ai} openId={mailIntent.value} openNonce={mailIntent.nonce} onOpenConsumed={mailIntent.clear} focus={emailFocusIntent.value} focusNonce={emailFocusIntent.nonce} onFocusConsumed={emailFocusIntent.clear} onOpenConnections={() => jump(() => { setMoreRoute("connections"); setActive("more"); })} onOpenEntity={(kind, id) => void navigateToEntity(kind, id)} onOpenModule={(m) => jump(() => { if (m === "Money") setActive("money"); else if (m === "Tasks") goLife("tasks"); else if (m === "Schedule") setActive("schedule"); })} />}
        {active === "messages" && !flagOn("email_intake_v1") && <MessagesFlow ai={ai} demoMail={seedDemo} openThreadId={mailIntent.value} threadNonce={mailIntent.nonce} onThreadConsumed={mailIntent.clear} openDraftId={draftIntent.value} draftNonce={draftIntent.nonce} onDraftConsumed={draftIntent.clear} composeNonce={composeIntent.nonce} onComposeConsumed={composeIntent.clear} onOpenConnections={() => jump(() => { setMoreRoute("connections"); setActive("more"); })} onOpenTask={(id) => void navigateToEntity("task", id)} />}
        {active === "notifications" && <NotificationsFlow onOpen={(kind, id) => void navigateToEntity(kind, id)} onBack={() => setActive("more")} />}
        {active === "money" && <MoneyFlow onBack={() => setActive("more")} inTabBar={tabKeys.includes("money")} onOpenTask={(id) => void navigateToEntity("task", id)} onOpenEntity={(k, id) => void navigateToEntity(k, id)} openAccountId={accountIntent.value} openNonce={accountIntent.nonce} onOpenConsumed={accountIntent.clear} />}
        {active === "chat" && <ChatFlow
          askPersonId={chatAskIntent.value}
          askNonce={chatAskIntent.nonce}
          onAskConsumed={chatAskIntent.clear}
          askText={chatQuestionIntent.value}
          askTextNonce={chatQuestionIntent.nonce}
          onAskTextConsumed={chatQuestionIntent.clear}
          onOpen={(kind, id) => void navigateToEntity(kind, id)}
          // UP-MIND-22: the draft is already written and stored; this opens
          // the composer on it. Nothing sends without the user's tap there.
          onCompose={() => jump(() => { composeIntent.fire("chat"); setActive("messages"); })}
        />}

        {active === "more" && (
          <MoreFlow
            extras={extrasFor(tabKeys)}
            onOpenExtra={(k) => setActive(k)}
            tabKeys={tabKeys}
            onToggleTab={toggleTab}
            onReorderTabs={reorderTabs}
            onSignOut={backendConfigured ? signOut : undefined}
            openRoute={moreRoute}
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
      {/* The way home from anything a jump opened: see ReturnPill. It stands
          down while a workout session is open (Dave 2026-09-26): the session
          owns the bottom edge (§AB R8), and the pill floated over its set list. */}
      {!sessionOpen && <ReturnPill />}
      {home && <HomeTalk key={session?.user.id} mic={() => openCapture("voice")}
        send={text => jump(() => { chatQuestionIntent.fire(text); setActive("chat"); })} />}
      {showCapture && !home && (
        <VoiceBar screen={active} onTap={() => openCapture("type")} onMic={() => openCapture("voice")} onSearch={() => setSearchOpen(true)} onWhatNow={openFocus} />
      )}
      {showTabBar && !home && (
        <>
          {/* BROWSER-F-12 moved VoiceBar out to showCapture above, so Chat's
              own composer is the only field on that screen. The tab bar is not
              the dock and stays either way. */}
          <TabBar warn={tabWarn} tabKeys={tabKeys} active={active === "brain" && areaFromLife && tabKeys.includes("life") ? "life" : active} onTab={(k) => {
            // A tab tap is a fresh visit: anything still pending is cancelled
            // here. Each intent also clears itself the moment its own screen
            // consumes it (shell/intents.ts), so this is the belt, not the
            // braces: it only ever catches an intent nothing acted on.
            for (const i of allIntents) i.clear();
            setLifeSegment(undefined);
            // A TAB TAP IS A NEW ROOT (2026-09-21). Whatever jumped you here
            // is no longer where you came from, so the origin goes with it
            // and the back buttons that were borrowing it go back to their
            // own behaviour.
            setOrigin(null);
            // The tab already open: back to its root, not a no-op. Today
            // (its once-per-open jobs re-run on a mount) and Chat (a draft
            // in the composer) keep their old behaviour: nothing nests inside
            // them that a tab tap needs to pop.
            if (k === active && k !== "today" && k !== "chat") setRootNonce((n) => n + 1);
            setFullDay(false);
            setActive(k);
          }} />
        </>
      )}
      {/* Each overlay wears its own boundary (audit 2026-09-29): they mount
          outside the tab boundary above, so a failed chunk or a render crash
          used to reach the root card. Now the sheet closes, a toast says so,
          and the next tap starts a clean import (see lazyWithRecovery). */}
      {captureOpen && <ErrorBoundary fallback={null} onFail={() => { setCaptureOpen(false); showToast({ message: "Couldn't Open Quick Capture · Try Again" }); }}><Suspense fallback={null}><QuickCapture ai={ai} screen={active} listen={captureListen} onClose={() => { setCaptureOpen(false); setCaptureListen(false); }} onOpen={(kind, id) => void navigateToEntity(kind, id)} onAsk={(q) => { setCaptureOpen(false); jump(() => { chatQuestionIntent.fire(q); setActive("chat"); }); }} /></Suspense></ErrorBoundary>}
      {searchOpen && <ErrorBoundary fallback={null} onFail={() => { setSearchOpen(false); showToast({ message: "Couldn't Open Search · Try Again" }); }}><Suspense fallback={null}><SearchFlow onClose={() => setSearchOpen(false)} onOpen={(kind, id) => {
        // A search hit becomes the open thing (2026-08-09). SHELL-F-21
        // (2026-09-05): an account is now one of them, so the only surface
        // still landing on its tab rather than its item is a category, which
        // IS the surface. Everything else opens the exact item. The category
        // case moved into navigateToEntity itself (2026-09-16) once the
        // Areas tab needed the same door; one branch, two callers.
        if (kind === "account") jump(() => { accountIntent.fire(id); setActive("money"); });
        else void navigateToEntity(kind, id);
      }} /></Suspense></ErrorBoundary>}
    </div>
    </GoogleSessionProvider>
    </NavOriginProvider>
  );
}
