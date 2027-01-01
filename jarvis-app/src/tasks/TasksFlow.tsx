import { recordReads } from "../ai/whatItSees";
import SettingsGuest from "../more/SettingsGuest";
import { useDeleted } from "../data/useDeleted";
import { weekdayShortDate } from "../shared/dateFormat";
import type { SeeKey } from "../ai/aiGate";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTasks, useCategories, useSchedule, useRoutine, useNotes, usePeople, useOptionalBrainMemory, useStore, useUserId } from "../data/NotesProvider";
import AllTasksPage from "./screens/AllTasksPage";
import { allTasks } from "./allTasks";
import WaitingSheet, { waitingPatch, type WaitingFields } from "./WaitingSheet";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { ENTITY_WAITING, type WaitingItem } from "../substrate/waiting/types";
import { orderWaiting } from "../email/waiting";
import { RecordDoor } from "../core/recordViews";
import type { Person } from "../people/types";
import CallPrepSheet from "../people/CallPrepSheet";
import SyllabusUploadFlow from "../life/SyllabusUploadFlow";
import MessageDraftSheet from "../people/MessageDraftSheet";
import { pausedCategoryIds, offHoursCategoryIds } from "../categories/kinds";
import TasksPage, { MomentumRow } from "./screens/TasksPage";
import StartScreen, { type StartAck } from "./screens/StartScreen";
import { stepCounts, lastWorked as lastWorkedOf, whenWorked } from "./progress";
import { stepDoneLine, allDoneLine, workedLine, stopLine, undoLine } from "../encourage/messages";
import { playCompletion } from "../encourage/effects";
import { useFeedback } from "../encourage/FeedbackProvider";
import { startAction, shapeOf, blockerOf, type StartAction, type StartTarget, type InTheWay } from "./startAction";
import { contextFor, type StartRecords } from "./startGround";
import { loadSession, saveSession, clearSession, sessionHasWork, loadSessions } from "./startStore";
import { topPick, startReason } from "./startPick";
import StartCard from "./screens/StartCard";
import TaskSheet, { type SheetCategory, type TaskDraft } from "./screens/TaskSheet";
import { useProjects, useGoals } from "../data/NotesProvider";
import type { Goal } from "../life/types";
import { buildGoalIndex, liveGoals, goalTitleForTask, sheetGoals } from "../bigger/reach";
import { sheetProjects, sheetPeople } from "../tasks/screens/sheetLinks";
import { buildParentIndex, parentForTask } from "../life/parent";
import { sheetEvents, type SheetEvent as SheetEventRow } from "../schedule/sheetEvents";
import { rowSource, type Source } from "../shared/provenance";
import { sourceOpener } from "../shared/openSource";
import { movedBy, burstSize, celebrationLine, type Moved } from "../shared/completion";
import type { Project } from "../projects/types";
import { partition, byCategory, filterOf, FILTERS, FILTER_LABEL, type Partitioned, type TaskFilter } from "./filters";
import type { Recurrence, TaskData } from "../notes/types";
import type { TaskItem, StepWrite } from "./TasksService";
import type { EventItem } from "../schedule/types";
import RecordSheet, { type RecordRef, type RecordView } from "../core/RecordSheet";
import { askEditor, takeEditor } from "../core/openAs";
import { taskView, eventView, personView, type RecordData } from "../core/recordViews";
import BlockingTaskSheet from "./screens/BlockingTaskSheet";
import RemindersFlow from "./screens/RemindersFlow";
import { onlyAReminder } from "./reminders";
import { kindMark } from "../shared/anatomy";
import { readTasksView, writeTasksView } from "./tasksView";
import { saveTaskEdit } from "./saveTaskEdit";
import { todayISO } from "./grouping";
import { nextFreeSlot, addMinutes, addDays } from "../schedule/calendar";
import { showToast } from "../shared/toast";
import { cardAway } from "../shared/cardAway";
import { attemptWrite } from "../shared/guard";
import { heldText, savedToastText } from "../shared/saved";
import { flagOn } from "../substrate/flags";
import { setAsideCandidates, firstStepCandidate, isFirstStepDismissed, dismissFirstStep, FS_DISMISS_KEY, backOnTrackMessage, slidingLine, SLIDING_TAG } from "./lifecycle";
import { useCategoryEstimates, useTaskEstimate } from "../schedule/useTaskEstimate";
import FilingSheet from "../ai/FilingSheet";
import { useAI } from "../ai/useAI";
import { useAIContext } from "../ai/useAIContext";
import { identityToText, voiceToText } from "../ai/context";
import { firstStepPrompt, parseFirstStep } from "./firstStep";
import { rankOpen } from "../upnext/upnext";
import { FIFTEEN } from "./rightNow";
import { useConflictAsk } from "../schedule/screens/ConflictSheet";
import { scheduleTask, breakDownTask, undoBreakdown, splitLine, type BreakdownResult } from "./taskMoves";
import { emit } from "../events";
import { chainQuietToday, dismissChain, nextBest, chainReason } from "./momentum";
import { touchActivity, recordSpot } from "../restore/whereYouWere";
import { lineCase, titleCase } from "../shared/casing";
import { loadOverwhelmed, setOverwhelmed as setOverwhelmedFlag, subscribeOverwhelmed, theOneThing } from "./overwhelmed";
import NoticeCard from "../today/NoticeCard";
import { TargetGlyph } from "../shared/glyphs";
import { haptics } from "../shared/haptics";
import { useFreshLists } from "../data/useFreshLists";
import { ENTITY_TASK } from "../notes/types";

const EMPTY: Partitioned = { all: [], today: [], tomorrow: [], overdue: [], nodate: [], email: [], done: [] };
type SheetState = { mode: "new"; initial?: Partial<TaskDraft> } | { mode: "edit"; id: string; initial: TaskDraft; source?: import("../shared/provenance").Source } | null;

export default function TasksFlow({ openId, openNonce, onOpenConsumed, startId, startNonce, onStartConsumed, openFilter, filterNonce, onFilterApplied, onOpenNote, onGoEmail, onOpenEntity, onWhatNow, title, segments, host, onCover, all, goTo, onOpenPlace }: {
  /** ALL TASKS (Dave, 28 December 2026: "And where is the full task list"). The flow draws the one page that holds every task, in one
   *  list, with no view picked for him (screens/AllTasksPage.tsx). goTo opens it at one group, once (the menu's Waiting On). */
  all?: boolean; goTo?: "waiting" | null; onOpenPlace?: (to: "reminders") => void;
  /** THE TASKS PAGE FOLDS (remodel stage 2b, Alfred's audit item 10: "Done work is While You Were Away, what is waiting on Dave is
   *  Needs You, and anything else is a question for the talk bar"). Hosted, this flow draws no list: only a task's sheet and the
   *  Start screen, over whatever page hosts it. onCover says when the Start screen holds the whole screen. */
  host?: boolean; onCover?: (covered: boolean) => void;
  openId?: string; openFilter?: string; onOpenNote?: (id: string) => void;
  // SHARED-F-17 (2026-09-05): the mail route, so a task made from an email
  // can open the thread it came from.
  onGoEmail?: (threadId: string) => void;
  /** The shell's one door to a record by kind and id: what a source that is
   *  not a note or a thread (a task, an event, a file) opens through. */
  onOpenEntity?: (kind: string, id: string) => void;
  // SHELL-F-12 (2026-09-05): the shell's one-shot shape (shell/intents.ts).
  // Both of these were read once per mount and cleared only by a bottom-tab
  // tap, and LifeFlow remounts this list on every segment change: arrive on a
  // task from a note, close its sheet, tap Projects, tap Tasks, and the same
  // sheet popped open by itself. Arriving through Today's Overdue link, every
  // return to Tasks snapped the filter back to Overdue.
  openNonce?: number; onOpenConsumed?: () => void;
  /** Start Now from Today (2026-09-17): the Start screen for this task, on arrival. */
  startId?: string; startNonce?: number; onStartConsumed?: () => void;
  filterNonce?: number; onFilterApplied?: () => void;
  // LIFE (2026-09-01): when this list is the Tasks segment of the Life tab,
  // the head says Life and carries the segment control. Alone, it is Tasks.
  title?: string; segments?: React.ReactNode;
  // TASKS AUDIT 2026-08-29, FINDING #1: "Pick One" used to call openEdit(),
  // landing on the full metadata form -- title, category, due date, project,
  // recurrence, plan -- for a button whose whole job was to remove a
  // decision. AppShell already has the right primitive one tap over on the
  // capture bar's lightning bolt: openFocus -> Focus, one task,
  // Start or Something Else, no form. Two "give me one task" buttons a few
  // hundred pixels apart doing different things was the bug the 2026-08-21
  // ADHD audit named and it was only ever fixed at the shell level. This
  // prop is how Tasks' own Pick One reaches the same single mechanism
  // instead of running a second, weaker one.
  onWhatNow?: () => void;
} = {}) {
  const svc = useTasks();
  const cats = useCategories();
  const schedule = useSchedule();
  // THE TRUST CHECKPOINT (Phase 0 D4, 2026-10-10), behind trust_v1. The
  // TasksService's store is private, so the New Task sheet asks the Store
  // through useStore (null outside a provider means not pending). While it
  // is pending the "Saved to <Filter>" toast says Will Sync instead, through
  // shared/saved.ts, and a new row that did not move the filter is still
  // announced, because a row appearing with no word is the lie the
  // checkpoint names. Flag off: today's words and today's silence.
  const store = useStore();
  const storePending = () => flagOn("trust_v1") && (store?.pending() ?? false);
  // EVENTS ARE FIRST-CLASS (2026-09-09): the task sheet can file a task to an
  // event, so this page has to know what is coming. Read once, the same shape
  // every other sheet uses (schedule/sheetEvents.ts).
  const [sheetEventList, setSheetEventList] = useState<SheetEventRow[]>([]);
  const [eventItems, setEventItems] = useState<EventItem[]>([]);
  useEffect(() => {
    let on = true;
    schedule.listEvents()
      .then((all) => { if (on) { setSheetEventList(sheetEvents(all, todayISO())); setEventItems(all); } })
      .catch(() => { if (on) setSheetEventList([]); });
    return () => { on = false; };
  }, [schedule]);
  const notesSvc = useNotes();
  const ai = useAI();
  const gatherContext = useAIContext();
  const today = todayISO();
  // LIFE-F-23 (2026-09-05): what "smallest" is measured with. See
  // schedule/useTaskEstimate.
  const estimateOf = useTaskEstimate();
  // UP-CORE-02: what each area usually takes, for the Length row's fact line.
  const categoryMinutes = useCategoryEstimates();
  // UP-CORE-17 (2026-09-05): the real contacts, for the task sheet's bounded
  // Person chooser and for the two person surfaces a linked task can open.
  // One people store, PeopleService, the same one the People tab reads.
  const peopleSvc = usePeople();
  const [people, setPeople] = useState<Person[]>([]);
  const [peopleTick, setPeopleTick] = useState(0);
  useEffect(() => {
    let on = true;
    peopleSvc.list().then((ps) => { if (on) setPeople(ps); }).catch(() => {});
    return () => { on = false; };
  }, [peopleSvc, peopleTick]);
  const [personSheet, setPersonSheet] = useState<{ kind: "call" | "text"; personId: string; about: string; reads?: SeeKey[] } | null>(null);
  // UP-MIND-01 class (2026-09-07): the How You Write doc plus the
  // Writing-bucket facts, same as every other place that opens
  // MessageDraftSheet (PeopleFlow.tsx, DeckFlow.tsx). This one never gathered
  // it, so a text drafted from a task sounded like nobody while the same
  // reply drafted from People sounded like him.
  const [msgVoice, setMsgVoice] = useState("");
  useEffect(() => {
    const person = personSheet?.kind === "text" ? people.find((p) => p.id === personSheet.personId) : undefined;
    if (!person) { setMsgVoice(""); return; }
    let live = true;
    // Brain Manual v1: the sheet drafts texts, so voice samples ride along
    // (isDraft) and retrieval keys off what the message is about.
    void gatherContext({ personId: person.id, personName: person.data.name }, { message: personSheet?.about ?? "", isDraft: true })
      .then((c) => (c ? voiceToText(c, { styleRule: false }) : ""))
      .catch(() => "")
      .then((v) => { if (live) setMsgVoice(v); });
    return () => { live = false; };
     
  }, [personSheet?.kind, personSheet?.personId]);
  // UP-CORE-12 (2026-09-05): the syllabus door. A photographed syllabus is a
  // semester of work in one page, and the app could read a schedule photo and
  // a gym program while the shape that produces TASKS had no extractor.
  const [uploadOpen, setUploadOpen] = useState(false);
  // LIFE-F-01 (2026-09-05): this used to serialise local midnight with
  // toISOString(), which reads the UTC date. East of Greenwich that is still
  // today, so swiping Tomorrow set the due date to today, the row stayed put
  // and the toast still said "Moved to tomorrow". addDays walks with setDate
  // and formats from local getters (B2-1 fixed it there; this copy missed).
  const tomorrow = addDays(today, 1);
  const [parts, setParts] = useState<Partitioned>(EMPTY);
  const [allItems, setAllItems] = useState<TaskItem[]>([]);
  const [overwhelmed, setOverwhelmed] = useState(() => loadOverwhelmed(todayISO()));
  // The door in is on the What Now sheet now (Fewer Buttons, 2026-09-02),
  // which lives in the shell; when it writes the flag, this page re-reads it.
  useEffect(() => subscribeOverwhelmed(() => setOverwhelmed(loadOverwhelmed(todayISO()))), []);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TaskFilter>(
    openFilter && (FILTERS as string[]).includes(openFilter) ? (openFilter as TaskFilter) : readTasksView().filter,
  );
  const [catFilter, setCatFilter] = useState(() => readTasksView().area);
  // M052 / fine:32 (Dave, 22 December 2026: "Remember per screen"): the view and the Area he left this list on are the ones it opens on.
  // A view a link asked for is where he was sent, not what he chose, so only his own pick is kept (pickFilter, pickArea).
  const pickFilter = (f: TaskFilter) => { setFilter(f); writeTasksView({ filter: f }); };
  const pickArea = (a: string) => { setCatFilter(a); writeTasksView({ area: a }); };
  const projectsSvc = useProjects();
  const [projects, setProjects] = useState<Project[]>([]);
  useEffect(() => { let on = true; projectsSvc.list().then((p) => { if (on) setProjects(p); }); return () => { on = false; }; }, [projectsSvc]);
  // THE RULED ROW NAMES THE GOAL (2026-09-01). One index, the same
  // derivation Today and Schedule read (buildGoalIndex over live goals), so
  // a task cannot say one goal here and another on the home page.
  const goalsSvc = useGoals();
  const [goals, setGoals] = useState<Goal[]>([]);
  useEffect(() => { let on = true; goalsSvc.list().then((g) => { if (on) setGoals(g); }); return () => { on = false; }; }, [goalsSvc]);
  const goalIdx = buildGoalIndex(projects, liveGoals(goals));
  // The goal a project climbs to, by title, for the task sheet's derived Goal
  // row (Dave 2026-09-09: "task modals need to include events and goals as
  // well... it should autofill when it can"). Dropped and achieved goals do
  // not answer: a task filed today is not "for" something he abandoned or
  // already finished.
  const goalTitleOf = (id: string | undefined) => {
    if (!id) return undefined;
    const g = goals.find((x) => x.id === id);
    return g && !g.data.dropped && g.data.state !== "achieved" ? g.data.title : undefined;
  };

  // WHERE A TASK LIVES (The Row and Health, 2026-09-02): project, goal or
  // category, with the project's progress for its pie. Built once per pass.
  const parentIdx = useMemo(() => buildParentIndex(projects, goals, allItems), [projects, goals, allItems]);

  // SHARED-F-17 (2026-09-05): PROVENANCE OPENS ITS SOURCE. ProvenanceLine.tsx has
  // rendered a button since it was written, for any caller that could supply
  // the navigation, and no caller ever did: "From an email · Aug 12" under a
  // task was a line you could tap forever. The routes exist, they were just
  // never handed over. This returns a handler only for the source types this
  // flow can actually reach, so Provenance keeps rendering a plain fact for
  // the rest (Smart Paste, the recorder, a sweep) rather than a button that
  // does nothing, which is the bug in a different costume.
  // UP-CORE-17 (2026-09-05): the contact a task names, and the door to their
  // card. Only for a person who still exists: a deleted contact leaves the
  // task's personId pointing at nothing, and a chip that opens nothing is
  // worse than no chip.
  const personFor = useCallback((t: TaskItem): { name: string; onOpen?: () => void } | null => {
    const p = t.data.personId ? people.find((x) => x.id === t.data.personId) : undefined;
    if (!p) return null;
    return {
      name: p.data.name,
      onOpen: () => setPersonSheet({ kind: "call", personId: p.id, about: t.data.text }),
    };
  }, [people]);

  const openSourceFor = useCallback((source: Source): (() => void) | undefined => {
    const ref = source.ref;
    if (!ref) return undefined;
    if (source.type === "note" && onOpenNote) return () => onOpenNote(ref);
    if ((source.type === "email" || source.type === "gmail") && onGoEmail) return () => onGoEmail(ref);
    // Everything else the app can show (a task, an event, a file) goes through
    // the one shared map, so this flow cannot disagree with the Schedule tab
    // about where a source lives. Mail never gets here: it was answered above.
    if (source.type === "email" || source.type === "gmail") return undefined;
    return onOpenEntity ? sourceOpener(onOpenEntity)(source) : undefined;
  }, [onOpenNote, onGoEmail, onOpenEntity]);
  const [categories, setCategories] = useState<SheetCategory[]>([]);
  const [pausedCats, setPausedCats] = useState<ReadonlySet<string>>(new Set());
  // Work-hours quiet set (audit 2026-08-10): after hours, work-category tasks
  // get no First Step offers. Same exclusion mechanics as the season pause.
  const [offHoursCats, setOffHoursCats] = useState<ReadonlySet<string>>(new Set());
  const routineSvc = useRoutine();
  const { ask: askConflict, sheet: conflictSheet } = useConflictAsk();
  const [sheet, setSheet] = useState<SheetState>(null);
  const brain = useOptionalBrainMemory();
  // Brain Manual v1 "Log the Decision": the task being decided on, so the
  // decision sheet prefills its text and links back to it.
  const [logDecision, setLogDecision] = useState<{ id: string; text: string } | null>(null);
  // LINKED NOTES (Dave 2026-08-28, "very very easy to connect things"): same
  // reverse lookup Person/Project/Goal detail already use, kept in sync with
  // whichever task the sheet has open.
  const [linkedNotes, setLinkedNotes] = useState<{ id: string; title: string; category: string }[]>([]);
  // THE READING SHEET (detail B, Dave, 22 December 2026): a tap on a task reads it first; Edit is one tap further. The id of the task open.
  const [record, setRecord] = useState<string | null>(null);
  // A reminder's Edit is the reminder's editor, whichever page its record was opened from.
  const [reminderEdit, setReminderEdit] = useState<string | null>(null);
  const [blockFor, setBlockFor] = useState<string | null>(null);
  // WHAT HE IS WAITING ON FROM SOMEBODY, on the page that holds everything still open (All Tasks). A record of its own, read from its
  // own store; a failed read leaves the group empty and the tasks as they are.
  const owner = useUserId();
  const waitingSvc = useMemo(() => (all && store && owner ? new WaitingService(store, owner) : null), [all, store, owner]);
  const [waiting, setWaiting] = useState<WaitingItem[]>([]);
  const [waitingOpen, setWaitingOpen] = useState<string | null>(null);
  const [waitingAdd, setWaitingAdd] = useState(false);
  // The Trash, opened from the foot of All Tasks as a guest of it: its Back says All Tasks and lands where he was.
  const [trashOpen, setTrashOpen] = useState(false);
  // How many deleted tasks wait in the Trash, for the page's last line. Counted again whenever the list is (a delete, an Undo, a restore).
  const deleted = useDeleted(all ? ENTITY_TASK : null, allItems);
  const reloadWaiting = useCallback(async () => {
    if (!waitingSvc) return;
    try { setWaiting(orderWaiting(await waitingSvc.list(), today).open); } catch { /* the group says nothing rather than something wrong */ }
  }, [waitingSvc, today]);
  useEffect(() => { void reloadWaiting(); }, [reloadWaiting]);
  useFreshLists([ENTITY_WAITING], reloadWaiting);
  const addWaiting = async (f: WaitingFields) => {
    if (!waitingSvc) return false;
    let made: string | null = null;
    if (!(await attemptWrite(async () => { made = await waitingSvc.create({ ...waitingPatch(f), status: "open", startedAt: new Date().toISOString() }); }))) return false;
    setWaitingAdd(false);
    await reloadWaiting();
    showToast({ message: savedToastText("Added to Waiting", heldText("Waiting"), storePending()), actionLabel: "Undo", onAction: async () => { if (made) await attemptWrite(async () => { await waitingSvc.remove(made!); }); await reloadWaiting(); } });
    return true;
  };
  const linkedTo = record ?? (sheet?.mode === "edit" ? sheet.id : null);
  useEffect(() => {
    let on = true;
    setLinkedNotes([]);
    if (!linkedTo) return;
    notesSvc.notesLinkedTo(linkedTo).then((n) => { if (on) setLinkedNotes(n); }).catch(() => {});
    return () => { on = false; };
  }, [linkedTo, notesSvc]);
  // Momentum Chain: the suggestion occupying a just-finished task's slot.
  // `afterCategory` is the FINISHED task's area, kept with the pick because
  // it is what "Same category" is measured against: nextBest falls through
  // to other areas, and the suggestion's own area proves nothing.
  const [momentum, setMomentum] = useState<{ afterId: string; afterCategory: string; task: TaskItem } | null>(null);
  const [loading, setLoading] = useState(true);
  // First Step offer state: the AI-drafted step, keyed to the sliding task.
  const [fsStep, setFsStep] = useState<{ taskId: string; step: string } | null>(null);
  const [fsBusy, setFsBusy] = useState(false);
  const [fsHidden, setFsHidden] = useState(false);
  const sweptRef = useRef(false);

  // The first read failed with nothing yet on screen (research standard, section 5 rule 18, 2026-10-19): the list used to sit on its
  // skeleton for good. It says what could not be read and offers Retry; a refresh that fails with tasks on screen keeps them.
  const [loadFailed, setLoadFailed] = useState(false);
  const reload = useCallback(async () => {
    try {
      const items = await svc.listTasks();
      setParts(partition(items, today));
      setAllItems(items);
      setLoading(false);
      setLoadFailed(false);
      return items;
    } catch {
      setLoadFailed(true);
      setLoading(false);
      return [];
    }
  }, [svc, today]);

  useEffect(() => {
    reload();
  }, [reload]);
  // A background refresh that found real changes repaints this surface
  // (2026-08-24). CachedAdapter has reported these since it shipped and
  // nothing was listening, so a list edited on another device sat wrong until
  // something else happened to trigger a reload.
  useFreshLists([ENTITY_TASK], reload);


  // Set Aside (lifecycle): once per day, long-overdue tasks quietly leave the
  // red wall for Someday territory, transparently and reversibly. The app
  // never shows a graveyard.
  useEffect(() => {
    if (loading || sweptRef.current) return;
    sweptRef.current = true;
    try {
      if (localStorage.getItem("jarvis.setaside.last") === today) return;
    } catch { /* private mode: sweep anyway */ }
    const cands = setAsideCandidates(allItems, today);
    if (cands.length === 0) return;
    const ids = cands.map((t) => t.id);
    void (async () => {
      // Silent automation law (corrections pack item 3): a failed automation
      // may never fail silently. On failure the line renders in error form
      // with a retry, louder than the success receipt.
      const runSweep = async (): Promise<void> => {
        try {
          await svc.setAside(ids);
        } catch {
          showToast({ error: true, message: "Couldn't Set Aside Quiet Tasks", actionLabel: "Retry", onAction: () => { void runSweep(); } });
          return;
        }
        try { localStorage.setItem("jarvis.setaside.last", today); } catch { /* ok */ }
        // LIFE-F-13 (2026-09-05): the second clause used to be the fixed
        // string "Nothing overdue" while the Overdue filter still held every
        // task 1 to 14 days late plus every overdue bill (setAsideCandidates
        // only takes quiet ones over 14 days, lifecycle.ts:20-29). It is
        // counted off the reloaded list now, and says nothing when nothing
        // is left.
        const left = partition(await reload(), today).overdue.length;
        showToast({
          message: lineCase(`Set aside ${ids.length} quiet ${ids.length === 1 ? "task" : "tasks"}` + (left > 0 ? ` · ${left} still overdue` : "")),
          actionLabel: "Undo",
          onAction: async () => { await attemptWrite(() => svc.restoreAside(ids)); await reload(); },
        });
      };
      await runSweep();
    })();
  }, [loading, allItems, svc, today, reload]);

  useEffect(() => {
    let on = true;
    void (async () => {
      const [list, rt] = await Promise.all([cats.list(), routineSvc.get()]);
      if (!on) return;
      setCategories(list.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color })));
      setPausedCats(pausedCategoryIds(list));
      const now = new Date();
      setOffHoursCats(offHoursCategoryIds(list, rt, now.getHours() * 60 + now.getMinutes()));
    })();
    return () => { on = false; };
  }, [cats, routineSvc]);

  // Fall back to "All" if the selected category no longer exists.
  useEffect(() => {
    if (catFilter !== "all" && categories.length && !categories.some((c) => c.id === catFilter)) setCatFilter("all");
  }, [categories, catFilter]);

  // LIFE-F-11 (2026-09-05): the Area cut used to reach the LIST only, so with
  // Area = Work the lead capsule said "Today 2" while the menu behind it said
  // "Today 5", "Clear 5 Completed" sat over two rows and deleted three tasks
  // from areas the filter was hiding, and Move All to Today re-dated them
  // too. One reader for what is on screen: counts, both bulk verbs and the
  // empty line all come through it, so the label, the list and the write can
  // no longer disagree.
  const visible = (f: TaskFilter): TaskItem[] => byCategory(parts[f], catFilter);
  const counts = {
    all: visible("all").length,
    today: visible("today").length,
    overdue: visible("overdue").length,
    tomorrow: visible("tomorrow").length,
    nodate: visible("nodate").length,
    email: visible("email").length,
    done: visible("done").length,
  };

  // Which project this tick just moved, and how close it now is. Mirrors
  // TodayFlow exactly; the shared judgement lives in shared/completion.
  // Counts the tick that JUST happened. React state is still the pre-toggle
  // snapshot inside this handler, so counting only `done` reports the project
  // one task behind: ticking the last one said "One left". Counting the id
  // explicitly is correct whether the list is stale or fresh.
  const movedByTask = (t: { projectId?: string } | null, justDoneId: string): { moved: Moved; projectId: string } | null => {
    const pid = t?.projectId;
    if (!pid) return null;
    const proj = projects.find((x) => x.id === pid);
    if (!proj || proj.data.status === "done") return null;
    const mine = allItems.filter((x) => x.data.projectId === pid);
    const done = mine.filter((x) => x.data.done || x.id === justDoneId).length;
    const moved = movedBy(proj.data.title, done, mine.length);
    return moved ? { moved, projectId: pid } : null;
  };

  // ONE TOGGLE IN FLIGHT PER TASK (Dave, 30 December 2026: "I had to click
  // the done box 6 times for this to clear"). A second entry while the first
  // is still reading, writing and reloading is dropped, never queued: queued
  // it would run against the state the first one just changed and undo it.
  // The service joins concurrent calls too (TasksService.oneCompletion);
  // this guard covers the whole flow, reload included.
  const toggleInFlight = useRef(new Set<string>());
  const onToggle = async (id: string) => {
    if (toggleInFlight.current.has(id)) return;
    toggleInFlight.current.add(id);
    try { await onToggleInner(id); } finally { toggleInFlight.current.delete(id); }
  };
  const onToggleInner = async (id: string) => {
    const before = await svc.task(id);
    // Back On Track: completing a recurring task after a real gap gets the
    // comeback line instead of the stock toast. The old run still counts.
    const comeback = before ? backOnTrackMessage(before, today) : null;
    // COMPLETING IS A SET, NOT A FLIP (issue 102's rule, extended to the ring
    // by Dave's six taps, 30 December 2026). The ring used to call toggleDone
    // both ways, so any second tap that landed before the reload -- and the
    // row's own tick had already emptied, inviting one -- flipped the task
    // back open. An open task now goes through completeTask, which cannot
    // reopen what is already finished; only a task read as finished reopens,
    // through the flip, which is that tap's whole meaning. A write the store
    // refused is a failure, said once, never a success toast over nothing.
    const ok = await attemptWrite(async () => {
      if (before && !before.done) { if (!(await svc.completeTask(id)).ok) throw new Error("not written"); }
      else if (!(await svc.toggleDone(id))) throw new Error("not written");
    });
    await reload();
    if (!ok) return;
    touchActivity(); // completing things is being HERE (Where You Were)
    if (before && !before.done) {
      // Momentum Chain (addendum item 7): the next best thing slides into
      // the finished slot, unless the chain was quieted for today.
      if (!chainQuietToday(today)) {
        const items = await svc.listTasks();
        const next = nextBest(items, id, before.category ?? "");
        setMomentum(next ? { afterId: id, afterCategory: before.category ?? "", task: next } : null);
      }
    }
    // The progress toast is UNIVERSAL, not a Today-page trick. A tick means
    // the same thing whichever screen it happened on, and a reward that only
    // appears on one surface teaches nothing.
    const advanced = before && !before.done ? movedByTask(before, id) : null;
    // LIFE-F-02 (2026-09-05): Undo restores the snapshot read above, never a
    // second toggleDone. On a weekly task the second toggle rolled it out
    // another week and read the run as 2 (see TasksService.restoreCompletion).
    const undoTick = async () => {
      if (!before) return;
      await attemptWrite(() => svc.restoreCompletion(id, before));
      await reload();
    };
    if (comeback) {
      // A tick that says something kinder than "Task Completed" is still a tick he can take back (28 December 2026).
      showToast({ message: comeback, actionLabel: "Undo", onAction: undoTick });
    } else if (advanced?.moved.cleared) {
      // Delayed rewards are the ones ADHD discounts hardest, so finishing the
      // project is one tap from HERE rather than four taps through a form.
      showToast({
        message: lineCase(titleCase(advanced.moved.projectTitle) + " · " + advanced.moved.line),
        actionLabel: "Finish It",
        onAction: async () => {
          const proj = projects.find((x) => x.id === advanced.projectId);
          if (!proj) return;
          // 2026-10-04: the celebration was unconditional, so a failed write
          // ("Couldn't Save") was overwritten by it, and so was update()
          // answering false for a project deleted elsewhere in the toast's
          // five seconds. Only a write that landed celebrates.
          const ok = await attemptWrite(async () => { if (!(await projectsSvc.update(proj.id, { ...proj.data, status: "done" }))) throw new Error("project missing"); });
          await reload();
          if (!ok) return;
          showToast({ message: lineCase(celebrationLine("project", proj.id) + " · " + titleCase(proj.data.title)) });
        },
      });
    } else if (advanced) {
      showToast({ message: lineCase(titleCase(advanced.moved.projectTitle) + " · " + advanced.moved.line), actionLabel: "Undo", onAction: undoTick });
    } else if (before && !before.done) {
      showToast({ message: "Task Completed", actionLabel: "Undo", onAction: undoTick });
    }
  };

  // First Step (lifecycle): one offer at a time for the task that keeps
  // sliding. The AI drafts the smallest possible opening move; accepting adds
  // it to Today and sets the big task aside, out of the red.
  const fsCandidate = (() => {
    if (!ai.available || fsHidden || loading) return null;
    const c = firstStepCandidate(allItems, today, new Set([...pausedCats, ...offHoursCats]));
    return c && !isFirstStepDismissed(c.id, today) ? c : null;
  })();

  // THE TASK A DRAFTED STEP IS FOR. Usually the one that keeps sliding (fsCandidate),
  // but First Step is also a line in every task's sheet and long-press menu (Dave
  // 2026-10-05: the pill left the rows), so any task can be asked about.
  const fsTask = fsStep ? allItems.find((t) => t.id === fsStep.taskId) ?? null : null;

  const fsAsk = async (id?: string) => {
    const target = id ? allItems.find((t) => t.id === id) ?? null : fsCandidate;
    if (!target || fsBusy) return;
    setFsBusy(true);
    try {
      // Phase 3: the step is drafted with JARVIS's voice and what the app
      // knows about this person, not from the task text alone. Context
      // failure must not block the offer, a generic step beats no step.
      const identity = await gatherContext().then(identityToText).catch(() => "");
      const p = firstStepPrompt(target.data.text, "task", identity);
      const step = parseFirstStep(await ai.complete([{ role: "user", content: p.user }], p.system, { reads: recordReads(target.data, "tasks") }));
      if (!step) throw new Error("empty");
      setFsStep({ taskId: target.id, step });
    } catch {
      showToast({ error: true, message: "Couldn't Reach HAiGEN \u00b7 Try Again" });
    } finally {
      setFsBusy(false);
    }
  };

  const fsAccept = async () => {
    if (!fsStep || !fsTask) return;
    const ok = await attemptWrite(async () => {
      // LIFE-F-24 (2026-09-05): the drafted step inherited the area but not
      // the project, so a first step for a stalled project task landed on
      // Today filed nowhere: the project page never showed it and the project
      // still read stalled, which is the state this offer exists to leave.
      await svc.createTask(titleCase(fsStep.step), { category: fsTask.data.category || undefined, projectId: fsTask.data.projectId, due: today });
      await svc.setAside([fsTask.id]);
    });
    if (!ok) return;
    dismissFirstStep(fsTask.id, today);
    setFsStep(null);
    setFsHidden(true);
    emit({ type: "suggestion.accepted", props: { kind: "first_step" } });
    await reload();
    showToast({ message: "First Step on Today · Big One Waits" });
  };

  const fsDismiss = () => {
    cardAway(FS_DISMISS_KEY, () => { if (fsTask) dismissFirstStep(fsTask.id, today); setFsStep(null); setFsHidden(true); }, () => { setFsStep(fsStep); setFsHidden(false); });
    emit({ type: "suggestion.dismissed", props: { kind: "first_step" } });
  };

  // The quick-add box is GONE (2026-08-21, Dave: "the add task type box makes
  // no sense"). It was a third way to make a task on a screen that already had
  // the nav-bar "+" and the capture path, and a box that duplicates a button
  // is a decision the user has to make for no gain. The date parsing it used
  // was never the problem and was never its own: localParse lives in the
  // capture path and is still used there.
  // Bulk-remove finished tasks from the Done list. With Undo (2026-08-09):
  // this was the ONE delete on the page without it, and it is the delete
  // that takes the most at once.
  const onClearDone = async () => {
    // LIFE-F-11: only what the Area filter is showing, which is what the
    // button's count says.
    const done = visible("done");
    const snapshot = done.map((t) => ({ id: t.id, data: { ...t.data } }));
    const ok = await attemptWrite(async () => { for (const t of done) await svc.deleteTask(t.id); });
    await reload();
    if (!ok) return;
    showToast({
      message: lineCase(`Cleared ${snapshot.length} completed`),
      actionLabel: "Undo",
      onAction: async () => {
        // 2026-09-11: recreateFrom restores the whole record, done and
        // lastDone included, under the old id; a second toggleDone would
        // re-open them and log a fresh completion.
        await attemptWrite(async () => {
          for (const d of snapshot) await svc.recreateFrom(d.data, d.id);
        });
        await reload();
      },
    });
  };

  const openEdit = async (id: string) => {
    const t = await svc.task(id);
    if (!t) return;
    recordSpot({ kind: "task", id, label: t.text }); // Where You Were
    if (onlyAReminder(t)) { setReminderEdit(id); return; } // the task's editor has no time, repeat or end day to change
    // plan rides into the sheet (2026-08-25): without it the sheet's fields
    // start empty, save() sees an untouched plan, and setPlan(id, null) below
    // silently erased the task's if-then on EVERY edit.
    setSheet({ mode: "edit", id, initial: { text: t.text, category: t.category ?? "", extraCategories: t.extraCategories, due: t.due ?? "", repeat: t.recurrence ?? "", projectId: t.projectId ?? "", goalId: t.goalId ?? "", eventId: t.eventId ?? "", plan: t.plan, steps: t.steps, notes: t.notes, estimateMin: t.estimateMin, priority: t.priority, personId: t.personId }, source: rowSource(t.source, t.moved) });
  };

  /** The tap on a task, wherever it was tapped. The editor below is its Edit. */
  const openRecord = async (id: string) => {
    const t = await svc.task(id);
    if (!t) return;
    recordSpot({ kind: "task", id, label: t.text }); // Where You Were
    await reload(); // a link can name a task newer than the list
    setRecord(id);
  };

  // When arriving via a note connection, open that task. SHELL-F-12: on the
  // nonce as well, so the same task linked twice opens twice, and consumed
  // the moment it opens so a later visit to this segment is just the list.
  useEffect(() => {
    if (!openId) return;
    if (takeEditor("task", openId)) void openEdit(openId); else void openRecord(openId);
    onOpenConsumed?.();
     
  }, [openId, openNonce]);
  useEffect(() => {
    if (!startId) return;
    void openStart(startId);
    onStartConsumed?.();
  }, [startId, startNonce]);

  // SHELL-F-12: the same for the filter a link asks for (Today's Overdue and
  // See All). Applied when it arrives, then spent.
  useEffect(() => {
    if (!openFilter || !(FILTERS as string[]).includes(openFilter)) return;
    setFilter(openFilter as TaskFilter);
    onFilterApplied?.();
     
  }, [openFilter, filterNonce]);

  const onSave = async (draft: TaskDraft): Promise<boolean> => {
    const rec = (draft.repeat || "") as "" | Recurrence;
    let saved = true;
    if (sheet?.mode === "new") {
      saved = await attemptWrite(() => svc.createTask(titleCase(draft.text), { category: draft.category || undefined, extraCategories: draft.extraCategories, due: draft.due || null, recurrence: rec || undefined, projectId: draft.projectId, goalId: draft.goalId, eventId: draft.eventId, plan: draft.plan, steps: draft.steps, notes: draft.notes, estimateMin: draft.estimateMin, priority: draft.priority, personId: draft.personId, reminder: draft.reminder }));
    } else if (sheet?.mode === "edit") {
      // One chain for every screen that opens this sheet (saveTaskEdit.ts).
      // Close Task / Mark Done (closeNow) sets the task done and says what it
      // did; a write that did not land keeps the sheet open (issue 102).
      saved = await saveTaskEdit(svc, sheet.id, { ...draft, text: titleCase(draft.text) }, { closeNow: draft.closeNow, reload });
      if (!saved) return false;
    }
    if (saved && sheet && !draft.closeNow) haptics.confirm();
    const wasNew = sheet?.mode === "new" && saved;
    // ENTER SAVES, THE COMPOSER STAYS (the Logging Standard, rule 4,
    // 2026-10-17): Return in the name wrote the task and the sheet stays up
    // for the next one. No toast either: a toast under an open sheet is
    // painted behind it (CLAUDE.md, 2026-10-13), and the emptied field is the
    // receipt. The list behind the sheet still reloads.
    if (draft.another && wasNew) { await reload(); return true; }
    setSheet(null);
    await reload();
    // A saved task must always be visible (audit 2026-07-30: a new task with
    // no due date landed in Upcoming while the user watched Today, which read
    // as "Save is broken"). Jump to the filter where it landed and clear a
    // category filter that would hide it, with a toast naming the move.
    if (wasNew) {
      const landed = filterOf({ text: draft.text, category: draft.category, done: false, due: draft.due || undefined, recurrence: rec || undefined }, today);
      if (draft.category && catFilter !== "all" && draft.category !== catFilter) setCatFilter("all");
      const pending = storePending();
      // All Tasks draws every group at once, so there is no view to move him to and nothing to say about one.
      if (all) { if (pending) showToast({ message: heldText() }); }
      else if (landed !== filter) {
        setFilter(landed);
        showToast({ message: savedToastText(`Saved to ${FILTER_LABEL[landed]}`, heldText(FILTER_LABEL[landed]), pending) });
      } else if (pending) {
        showToast({ message: heldText() });
      }
    }
    return true;
  };

  const onDelete = async () => {
    if (sheet?.mode === "edit") {
      const t = await svc.task(sheet.id);
      const ok = await attemptWrite(() => svc.deleteTask(sheet.id));
      if (ok && t) offerUndoTask(sheet.id, t);
    }
    setSheet(null);
    await reload();
  };

  const onDeleteRow = async (id: string) => {
    const t = await svc.task(id);
    const ok = await attemptWrite(() => svc.deleteTask(id));
    if (ok && t) offerUndoTask(id, t);
    await reload();
  };

  // BULK DELETE (Dave 2026-08-24: "It should be very easy to clear and
  // delete stuff. Also in bulk").
  //
  // Read the whole selection BEFORE deleting any of it, or Undo has nothing
  // to restore: by the time the first delete lands the rest are still there,
  // but by the time the toast is tapped none of them are.
  //
  // A partial failure is reported honestly rather than rounded up. Deleting
  // four of six and saying "6 tasks deleted" is the kind of lie that costs
  // trust in the Undo as well, since the two numbers have to agree.
  const onDeleteMany = async (ids: string[]) => {
    if (ids.length === 0) return;
    const kept: { id: string; data: TaskData }[] = [];
    for (const id of ids) {
      const t = await svc.task(id);
      if (t) kept.push({ id, data: t });
    }
    let gone = 0;
    await attemptWrite(async () => {
      for (const id of ids) { await svc.deleteTask(id); gone++; }
    });
    await reload();
    if (gone === 0) return;
    const n = gone;
    showToast({
      message: n === 1 ? "Task Deleted" : lineCase(n + " tasks deleted"),
      actionLabel: "Undo",
      onAction: async () => {
        // All of them, in one go, so one tap puts the list back exactly as
        // it was rather than leaving the user to undo six times.
        await attemptWrite(async () => {
          for (const t of kept.slice(0, n)) {
            await svc.recreateFrom(t.data, t.id);
          }
        });
        await reload();
      },
    });
  };

  // Completing a selection is the other thing anyone wants in bulk, and it
  // is the NON-destructive one, so it needs no undo beyond the check itself.
  //
  // B3-3 (2026-09-04): "Mark Done" is offered on every filter, including the
  // Done list itself, but toggleDone truly toggles. Selecting already-done
  // tasks and tapping it silently un-completed them while the toast still
  // said "N marked done". Only tasks that are not already done get touched
  // now, so re-selecting done ones is a no-op for them, never a reversal.
  const onDoneMany = async (ids: string[]) => {
    if (ids.length === 0) return;
    const targets: string[] = [];
    // M057 (Dave, 22 December 2026: "Inline receipt > Undo if reversible"): each task as it was, so one tap puts the selection back.
    const before = new Map<string, TaskData>();
    for (const id of ids) {
      const t = await svc.task(id);
      if (t && !t.done) { targets.push(id); before.set(id, t); }
    }
    if (targets.length === 0) { showToast({ message: "Already Done" }); return; }
    // Mark Done on a selection is a SET (issue 102): each one is made
    // finished, never flipped, and one the store refused fails the batch's
    // toast instead of claiming it.
    const ok = await attemptWrite(async () => { for (const id of targets) if (!(await svc.completeTask(id)).ok) throw new Error("not written"); });
    await reload();
    if (ok) showToast({
      message: targets.length === 1 ? "Done" : lineCase(targets.length + " marked done"),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(async () => { for (const [id, t] of before) await svc.restoreCompletion(id, t); }); await reload(); },
    });
  };

  // S6-Q39 (2026-09-05): "a project cannot adopt a task you already have."
  // Filing five taps and a hunt (leave, find it in the list, open its sheet,
  // set Project, save) is why a backlog stays unfiled. No undo, same as
  // Mark Done just above: re-picking a project (or None, on the task's own
  // sheet) undoes this in one tap too.
  const onMoveMany = async (ids: string[], projectId: string) => {
    if (ids.length === 0) return;
    const before: { id: string; projectId: string | null }[] = []; // M057
    for (const id of ids) { const t = await svc.task(id); if (t) before.push({ id, projectId: t.projectId ?? null }); }
    const ok = await attemptWrite(async () => { for (const id of ids) await svc.setProject(id, projectId); });
    await reload();
    if (!ok) return;
    const name = projects.find((p) => p.id === projectId)?.data.title ?? "the project";
    showToast({
      message: lineCase((ids.length === 1 ? "Task moved to " : ids.length + " tasks moved to ") + titleCase(name)),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(async () => { for (const b of before) await svc.setProject(b.id, b.projectId); }); await reload(); },
    });
  };

  // Recreate a just-deleted task if the user taps Undo, under its old id
  // (LIFE-F-15) so a note linked to it still opens it.
  const offerUndoTask = (id: string, t: TaskData) => {
    showToast({
      message: "Task Deleted",
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(() => svc.recreateFrom(t, id));
        await reload();
      },
    });
  };

  // Push a task to tomorrow without opening the editor.
  const onSnooze = async (id: string) => {
    const before = await svc.task(id); // M057: the date it had, and the slip count with it
    const ok = await attemptWrite(() => svc.setDue(id, tomorrow));
    await reload();
    if (ok) showToast({
      message: "Moved to Tomorrow",
      ...(before ? { actionLabel: "Undo", onAction: async () => { await attemptWrite(() => svc.restoreMove(id, before)); await reload(); } } : {}),
    });
  };

  // CHANGE THE DAY, from the record's sheet (E2, 28 December 2026): any day, or none, in one place on every kind. Tomorrow is the same
  // move the swipe makes, in the same words.
  const onSetDay = async (id: string, iso: string) => {
    if (iso === tomorrow) { await onSnooze(id); return; }
    const before = await svc.task(id);
    const ok = await attemptWrite(async () => { if (!(await svc.setDue(id, iso || null))) throw new Error("not written"); });
    await reload();
    if (ok) showToast({
      message: !iso ? "Date Removed" : iso === today ? "Moved to Today" : "Moved to " + weekdayShortDate(iso),
      ...(before ? { actionLabel: "Undo", onAction: async () => { await attemptWrite(() => svc.restoreMove(id, before)); await reload(); } } : {}),
    });
  };
  // SEVERAL AT ONCE, TO ONE DAY (E18): one write each, one toast, one Undo that puts every one of them back where it was.
  const onDayMany = async (ids: string[], iso: string) => {
    const before = new Map<string, TaskData>();
    for (const id of ids) { const t = await svc.task(id); if (t && !t.done && !t.bill && !onlyAReminder(t)) before.set(id, t); }
    if (before.size === 0) { showToast({ message: "Nothing to Move" }); return; }
    const ok = await attemptWrite(async () => { for (const id of before.keys()) if (!(await svc.setDue(id, iso))) throw new Error("not written"); });
    await reload();
    if (ok) showToast({
      message: lineCase((before.size === 1 ? "Task moved to " : before.size + " tasks moved to ") + (iso === today ? "today" : iso === tomorrow ? "tomorrow" : weekdayShortDate(iso))),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(async () => { for (const [id, t] of before) await svc.restoreMove(id, t); }); await reload(); },
    });
  };

  // Drop the task into the next free slot on its due day (or today) as a 1h event.
  // The move itself lives in taskMoves.ts so Today can make it too; this
  // keeps only what is local: which sheet is open, and what to say after.
  const onScheduleTask = async (rowId?: string) => {
    const id = rowId ?? (sheet?.mode === "edit" ? sheet.id : null);
    if (!id) return;
    let landed = false;
    let cancelled = false;
    // One tap still books it, now in the next FREE slot (events and routine
    // blocks both). Only a day with no free hour asks first (P0 #2, 2026-10-01).
    const ok = await attemptWrite(async () => {
      const r = await scheduleTask(id, today, svc, schedule, new Date(), { routine: await routineSvc.get(), ask: askConflict });
      landed = r.ok;
      cancelled = !!r.cancelled;
    });
    if (cancelled) return;
    setSheet(null);
    if (ok) showToast({ error: !landed, message: landed ? "Added to Schedule" : "Couldn't Find That Task" });
  };

  // A2 (audit 2026-08-21): the Tasks tab could not start anything. Same move
  // as Today's Start pill, deliberately identical: fifteen minutes, right
  // now, as a REAL block on the real day. Not an in-app timer, because a
  // timer dies when he closes JARVIS, which is exactly the moment starting
  // goes wrong.
  const onStartTask = async (id: string) => { await openStart(id); };

  // START OPENS SOMETHING (Start Now, 2026-09-16, Dave: "a large Start
  // button implies useful assistance, yet it merely starts a clock").
  //
  // Start used to be the fifteen-minute block below. It still exists, one
  // tap further in, under Optional Support on the working surface: booking
  // time is a real thing people want, it is simply not what the word Start
  // should mean. What Start means now is that the resolver went and found
  // whatever is already openable on this task and put it on screen.
  const [starting, setStarting] = useState<{ target: StartTarget; action: StartAction; tags: string[]; progress: { done: number; total: number }; worked: string | null } | null>(null);
  // What the last thing done on the working surface made true. It lives here,
  // not in the screen, because finishing a step re-resolves the screen to the
  // next move and the sentence has to survive that.
  const [startAck, setStartAck] = useState<(StartAck & { undo?: () => Promise<void> }) | null>(null);
  const { prefs: feedbackPrefs } = useFeedback();
  const ackNonce = useRef(0);
  const acknowledge = (a: Omit<StartAck, "nonce" | "canUndo"> & { undo?: () => Promise<void> }) => {
    ackNonce.current += 1;
    setStartAck({ ...a, canUndo: !!a.undo, nonce: ackNonce.current });
  };
  // Choosing another HIDES this one for the visit; nothing is written, and
  // nothing is deferred. Same posture the What Now sheet's Something Else
  // already takes.
  const [skippedStarts] = useState<string[]>([]);

  /** The label the row's pill wears, from the same resolver the screen uses,
   *  so a row can never say Start about something it is about to call
   *  blocked. Cheap on purpose: no records are read to paint a list. */
  const startLabelFor = useCallback((id: string): "Start" | "Resume" | "Unblock" => {
    const t = parts.all.find((x) => x.id === id);
    if (t && blockerOf(t.data)) return "Unblock";
    const saved = loadSession(id);
    return saved && sessionHasWork(saved) ? "Resume" : "Start";
  }, [parts.all]);

  /** Load only the links this task actually claims, then resolve. Nothing
   *  is fetched that the task does not already point at. */
  const openStart = useCallback(async (id: string, keepAck = false) => {
    const t = await svc.task(id);
    if (!t) return;
    const target: StartTarget = { kind: "task", id, title: t.text, data: t };
    const records: StartRecords = {};
    if (t.fromNote) {
      const n = await notesSvc.note(t.fromNote).catch(() => null);
      if (n) records.note = { id: t.fromNote, title: n.title };
    }
    // The event is loaded only where it is GROUNDING for a message. A door
    // this screen cannot open is a door it must not draw (law L4), and the
    // task list has no route to the calendar.
    const comms = shapeOf(t.text) === "comms";
    if (t.eventId && comms) {
      const e = await schedule.event(t.eventId).catch(() => null);
      if (e) records.event = { id: t.eventId, title: e.title, date: e.date, start: e.start, ...(e.location ? { location: e.location } : {}) };
    }
    if (t.personId) {
      const person = await peopleSvc.get(t.personId).catch(() => null);
      if (person) records.person = { id: t.personId, name: person.data.name };
    }
    const ctx = contextFor(target, {
      records,
      saved: loadSession(id),
      today,
      shapeIsComms: comms,
    });
    const w = lastWorkedOf(t);
    setStarting({
      target, action: startAction(target, ctx), tags: tagsForTask(id, t),
      progress: stepCounts(t.steps),
      worked: w ? lastWorkedLine(whenWorked(w.at, today), w.note) : null,
    });
    // A fresh Start from the list begins with a clean slate; re-resolving
    // after a tick keeps the sentence that was just earned.
    if (!keepAck) setStartAck(null);
  }, [svc, notesSvc, schedule, peopleSvc, today, projects, goalIdx]);

  /** The chips over the title: what this belongs to, from real records. */
  const tagsForTask = (id: string, t: TaskData): string[] => {
    const out: string[] = [];
    const proj = t.projectId ? projects.find((p) => p.id === t.projectId) : undefined;
    if (proj) out.push(proj.data.title);
    const goal = goalTitleForTask(goalIdx, { id, data: t });
    if (goal && goal !== proj?.data.title) out.push(goal);
    return out;
  };

  /** The fifteen-minute block, exactly as it was, now chosen rather than
   *  implied. Nothing else on the start path touches the schedule. */
  const bookBlock = async (id: string, text: string, category?: string) => {
    const now = new Date();
    const start = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const ok = await attemptWrite(() => schedule.createEvent(text, {
      date: today, start, end: addMinutes(start, FIFTEEN),
      category: category || undefined, sourceTaskId: id,
    }));
    if (ok) { haptics.selection(); showToast({ message: lineCase(`Fifteen minutes on ${titleCase(text)}`) }); }
  };

  /** The one primary on the working surface. Each branch writes exactly the
   *  field its verb named, and not one of them ticks the task. */
  const runStartPrimary = async (text: string): Promise<string | null> => {
    if (!starting) return null;
    const { target, action } = starting;
    const id = target.id;
    const words = text.trim();
    // Writing a draft, a note or a first step needs words; ticking the step
    // already on screen does not, and must work with the box empty.
    if (!words && action.completion.saves !== "step_tick") return null;
    switch (action.completion.saves) {
      case "draft":
      case "note": {
        // APPENDED, NEVER REPLACED (2026-09-16 audit). setNotes takes the
        // whole field, so writing the draft straight into it erased any
        // notes the task already had. A person who saves a draft onto a
        // task with notes on it must not lose the notes.
        const t = await svc.task(id);
        if (!t) return null;
        const had = (t.notes ?? "").trim();
        const ok = await attemptWrite(() => svc.setNotes(id, had ? had + "\n\n" + words : words));
        if (!ok) return null;
        clearSession(id);
        await reload();
        return action.completion.saves === "draft" ? "Saved to This Task \u00b7 Not Sent" : "Saved to This Task";
      }
      case "step_new": {
        // HIS words become step one, undone, because naming a step is not
        // doing it. Next time Start opens, the step branch hands this back
        // as the opening move, and it is his sentence rather than one the
        // app wrote for him.
        const t = await svc.task(id);
        if (!t) return null;
        const steps = [...(t.steps ?? []), { text: words, done: false }];
        const ok = await attemptWrite(() => svc.setSteps(id, steps));
        if (!ok) return null;
        clearSession(id);
        await reload();
        return "Saved as the First Step \u00b7 The Task Stays Open";
      }
      case "step_tick": {
        // Ticks the step that is already there. Nothing is ever invented to
        // tick: if there is no open step, there is nothing to report done.
        // The step is the one the screen SHOWED (its place and its words), so
        // a second tap, a stale screen or a second device ticks nothing twice
        // and never ticks a different one (TasksService.setStepDone).
        const t = await svc.task(id);
        if (!t) return null;
        const steps = [...(t.steps ?? [])];
        const at = action.step ? action.step.index : steps.findIndex((x) => !x.done && x.text.trim());
        if (at < 0) return null;
        const words = action.step?.text ?? steps[at]?.text ?? "";
        let wrote = null as StepWrite | null;
        const ok = await attemptWrite(async () => { wrote = await svc.setStepDone(id, at, words, true); });
        if (!ok) return null;
        clearSession(id);
        if (!wrote) { await reload(); await openStart(id, true); return "Already Up to Date"; }
        // Saved. Now, and only now, the acknowledgment (the effects follow
        // the write, never the tap; and only for a real change of state).
        const { changed, before, steps: after } = wrote as StepWrite;
        const counts = stepCounts(after);
        if (changed) {
          playCompletion();
          const left = after.some((x) => !x.done && x.text.trim());
          acknowledge({
            line: left ? stepDoneLine(feedbackPrefs.encouragement, counts.done, counts.total) : allDoneLine(feedbackPrefs.encouragement),
            done: counts.done, total: counts.total, allDone: !left,
            undo: () => undoStepTick(id, before, after),
          });
        }
        await reload();
        await openStart(id, true);
        return null;
      }
      default:
        return null;
    }
  };

  /** "Last Worked on Today", and the note if there was one. */
  const lastWorkedLine = (when: string, note?: string): string =>
    lineCase(`last worked on ${when.toLowerCase()}`) + (note ? ` \u00b7 ${note}` : "");

  /** A signature of the steps that matter: words and state, blank lines out. */
  const stepSig = (steps: import("../notes/types").TaskStep[] | undefined): string =>
    JSON.stringify((steps ?? []).filter((x) => x.text.trim()).map((x) => [x.text.trim(), x.done]));

  /** Put a tick back by SETTING the exact list it came from, never by
   *  toggling. If the list has moved on since (another edit, another device)
   *  nothing is overwritten. No shame either way: the line just says so. */
  const undoStepTick = async (id: string, before: import("../notes/types").TaskStep[], after: import("../notes/types").TaskStep[]): Promise<void> => {
    const t = await svc.task(id);
    if (!t || stepSig(t.steps) !== stepSig(after)) { showToast({ message: lineCase("already changed \u00b7 nothing to undo") }); return; }
    const ok = await attemptWrite(() => svc.setSteps(id, before));
    if (!ok) return;
    const counts = stepCounts(before);
    await reload();
    await openStart(id, true);
    acknowledge({ line: undoLine(feedbackPrefs.encouragement), done: counts.done, total: counts.total, allDone: false });
  };

  /** Reword the step on screen. */
  const editStep = async (text: string): Promise<boolean> => {
    const st = starting?.action.step;
    if (!starting || !st) return false;
    const id = starting.target.id;
    let wrote = null as StepWrite | null;
    const ok = await attemptWrite(async () => { wrote = await svc.setStepText(id, st.index, st.text, text); });
    if (!ok) return false;
    if (!wrote) { showToast({ message: lineCase("this move changed \u00b7 reopen it to edit") }); return false; }
    const counts = stepCounts((wrote as StepWrite).steps);
    await reload();
    await openStart(id, true);
    acknowledge({ line: lineCase("saved \u00b7 your move is updated"), done: counts.done, total: counts.total, allDone: false });
    return true;
  };

  /** Make This Smaller, on a step that exists: the person's own smaller
   *  first move goes in front of it. The app never writes the step. */
  const smallerStep = async (text: string): Promise<boolean> => {
    const st = starting?.action.step;
    if (!starting || !st) return false;
    const id = starting.target.id;
    let wrote = null as StepWrite | null;
    const ok = await attemptWrite(async () => { wrote = await svc.insertStepBefore(id, st.index, text); });
    if (!ok) return false;
    if (!wrote) return false;
    const counts = stepCounts((wrote as StepWrite).steps);
    clearSession(id);
    await reload();
    await openStart(id, true);
    acknowledge({ line: lineCase("saved \u00b7 a smaller move is next"), done: counts.done, total: counts.total, allDone: false });
    return true;
  };

  /** Worked on It: partial progress, kept apart from completion. */
  const workedOn = async (note: string): Promise<boolean> => {
    if (!starting) return false;
    const id = starting.target.id;
    let wrote = null as { changed: boolean } | null;
    const ok = await attemptWrite(async () => { wrote = await svc.logWorkedOn(id, note || undefined); });
    if (!ok || !wrote) return false;
    if (!(wrote as { changed: boolean }).changed) return true; // the same tap twice is one entry
    const t = await svc.task(id);
    const counts = stepCounts(t?.steps);
    await reload();
    await openStart(id, true);
    acknowledge({ line: workedLine(feedbackPrefs.encouragement), done: counts.done, total: counts.total, allDone: false });
    return true;
  };

  /** Stop for now. Saved where it stands, nothing asked, nothing scolded. */
  const doneForNow = (stopPoint: string) => {
    leaveStart(stopPoint);
    showToast({ message: stopLine(feedbackPrefs.encouragement) });
  };

  /** Something's in the Way, answered. Only Missing Information writes a
   *  blocker, and it writes the user's own words. */
  const answerInTheWay = (answer: InTheWay, text: string) => {
    if (!starting) return;
    const id = starting.target.id;
    if (answer === "Stop Here") { leaveStart(text); return; }
    if (answer === "Different Task") { setStarting(null); pickOne(); return; }
    if (answer === "Too Big") return; // the screen already shrank what it could
    // Missing Information: what he is waiting on, in his words, from the box
    // he already typed in. An empty box asks for the words rather than
    // inventing a blocker nobody named.
    const what = text.trim();
    if (!what) { showToast({ message: "Name What Is Missing First" }); return; }
    void (async () => {
      const ok = await attemptWrite(() => svc.setBlocked(id, { what, since: today }));
      if (!ok) return;
      clearSession(id);
      setStarting(null);
      await reload();
      showToast({ message: "Marked Blocked \u00b7 " + what });
    })();
  };

  // A PLACE TO BEGIN. The card is built here because this is where the
  // services are; the page only renders what it is handed.
  //
  // The resolver runs WITHOUT loading linked records for the card: painting
  // a list must not fetch the world, so the card says what is ready from
  // what the task itself carries, and the working surface does the real
  // reading on the tap. The two never disagree about the launch label,
  // which is the only thing both of them claim.
  const sessions = loadSessions();
  /** THE CARD PICKS OUT OF WHAT YOU ARE LOOKING AT (Dave 2026-09-17: "the huge
   *  start now container is the same for all of the pages. Like setting up
   *  Jarvis has NOTHING to do with emails").
   *
   *  It read `parts.all` on every view, so the card sitting on top of seven
   *  email tasks proposed a task from somewhere else entirely -- the same
   *  card, the same suggestion, whichever chip was chosen. A card that
   *  answers "what should I start" has to answer it about the list it is
   *  sitting on, or it is answering a question nobody asked.
   *
   *  It reads the SELECTED view, through the same Area cut the list below it
   *  is under. Two things follow for free: Done has no open task in it, so
   *  topPick returns null and the card is simply gone there; and a view with
   *  nothing startable in it shows no card rather than a card about
   *  somewhere else. */
  const startFrom = visible(filter);
  const pick = topPick(startFrom, today, sessions, { skip: skippedStarts });
  const startCard = pick ? (
    <StartCard
      pick={pick}
      action={startAction(
        { kind: "task", id: pick.task.id, title: pick.task.data.text, data: pick.task.data },
        { saved: loadSession(pick.task.id) },
      )}
      reason={startReason(pick, today)}
      onStart={(id) => void openStart(id)}
    />
  ) : null;

  /** The doors this flow can really open. Anything else returns null and
   *  the working surface simply does not draw a door (law L4). */
  const routeFor = (d: StartAction["destination"]): (() => void) | null => {
    if (!d) return null;
    if (d.kind === "url") return () => { window.open(d.id, "_blank", "noopener,noreferrer"); };
    if (d.kind === "note" && onOpenNote) return () => { setStarting(null); onOpenNote(d.id); };
    if (d.kind === "thread" && onGoEmail) return () => { setStarting(null); onGoEmail(d.id); };
    return null;
  };

  /** Leaving keeps the place, and never demands a note to do it. */
  const leaveStart = (stopPoint: string) => {
    if (starting) {
      const draft = loadSession(starting.target.id)?.draft ?? "";
      saveSession(starting.target.id, { kind: starting.action.kind, draft, stopPoint });
    }
    setStarting(null);
    setStartAck(null);
  };

  // THE KEEPS SLIDING ROW (Fewer Buttons, Dave 2026-09-02: "I don't like all
  // those floating buttons"). The offer stops floating above the list as a
  // card and is the list's first row, the same notice row the one ask on
  // Goals wears: the tile in orange (the tile is what says "stalled"), the
  // task's name, one line of why, one pill. Not Now is the swipe. Once the
  // answer lands the step takes the name slot and the task demotes to the
  // For: line, because the step is what the pill adds. Verbs unchanged
  // (B15 2026-08-23 still applies: this row acts on ONE stalled task; the
  // screen's own red stays Pick One). The 08-31 rule that the card must say
  // what it is before anything else survives as the line under the name.
  //
  // ONE ROW PER TASK (Dave 2026-09-02: "'email Danielle' shows up twice,
  // kill the bug"). The offer is no longer a notice row beside the task's
  // own row; it IS the task's row, hoisted to the top of the first card
  // (TasksPage `stalled`), the sliding line in the warning ink and First
  // Step in place of Start. Once the step is drafted it is a new thing,
  // not the task, so that state keeps the notice row: the step's words,
  // "First step for" the task, Add, and the swipe to decline.
  const fsOn = !!fsCandidate && (filter === "today" || filter === "overdue" || filter === "all");
  const fsStalled = fsOn && fsCandidate && !(fsStep && fsStep.taskId === fsCandidate.id)
    // ONE NEGATIVE PER ROW (Dave 2026-09-11: "We also don't need 'pushed 8
    // times', it's two negative notifications. It's too much. It can be inside
    // the task but not there"). The chip is the whole message on the row --
    // "Keeps Sliding" already implies it has been pushed, so printing the
    // count beside it scolds twice for one fact, and at iPhone width the
    // second half truncated to "Pushed 8 ti..." anyway. The count moves into
    // the task's own sheet, under Due, where someone who wants the history
    // can find it while they are actually changing the date.
    //
    // NO PILL ON THE ROW (Dave 2026-10-05): its First Step moved to the row's
    // sheet and long-press menu, and its swipe-left is Move.
    ? { id: fsCandidate.id, tag: SLIDING_TAG, line: null }
    : null;
  const fsNotice = fsStep && fsTask ? (
    <NoticeCard
      form="card"
      icon={<TargetGlyph />}
      tone="cat-fg-orange"
      title={titleCase(fsStep.step)}
      sub={lineCase("First step for: " + titleCase(fsTask.data.text))}
      action={{ label: "Add", onClick: () => void fsAccept() }}
      // THE WHOLE ROW IS THE DOOR (Dave 2026-09-15: "I want all rows
      // clickable"): the drafted step is for this task, so the row opens it.
      onOpen={() => void openRecord(fsTask.id)}
      onDismiss={fsDismiss}
      dismissButton
    />
  ) : null;

  // JUST PICK ONE FOR ME (Dave 2026-08-19). The point is that he never
  // reads a list: one tap goes from "Tasks" straight to a task that is
  // already moving. TASKS AUDIT 2026-08-29: "already moving" means the
  // What Now sheet (Start / Something Else), not the edit form, so this
  // hands off to the same mechanism the lightning bolt uses whenever the
  // shell has wired it up. The old rankOpen-then-openEdit path survives
  // only as the fallback for a caller that mounts TasksFlow without
  // onWhatNow (tests, or a future embed), so Pick One is never a dead
  // button; it is just the weaker of the two behaviours instead of the
  // only one.
  const pickOne = () => {
    if (onWhatNow) { onWhatNow(); return; }
    const best = rankOpen(parts.all, today)[0];
    if (!best) { showToast({ message: "Nothing Open · Enjoy It" }); return; }
    void openRecord(best.id);
  };

  // MOVE ALL TO TODAY: an overdue pile is where the shame lives. One tap
  // resets it, with a single Undo that puts every original date back.
  const moveAllToToday = async () => {
    // LIFE-F-11: the pile this moves is the pile on screen, never the tasks
    // the Area filter is hiding.
    const stuck = visible("overdue");
    if (stuck.length === 0) return;
    const before = stuck.map((t) => ({ id: t.id, due: t.data.due ?? null }));
    const ok = await attemptWrite(async () => {
      for (const t of stuck) await svc.setDue(t.id, today);
    });
    await reload();
    if (!ok) return;
    showToast({
      message: lineCase(`${stuck.length} ${stuck.length === 1 ? "task" : "tasks"} moved to today`),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => {
          for (const b of before) await svc.setDue(b.id, b.due);
        });
        await reload();
      },
    });
  };

  // BREAK IT DOWN: one big task becomes three or four startable ones. The
  // original is replaced by its steps (keeping both would mean the scary
  // version still sits in the list), and one Undo puts it back and removes
  // them. toggleDone is deliberately NOT used to retire the original: on a
  // recurring task it would roll the due date forward instead of closing it.
  const breakDown = async (text: string) => {
    const editingId = sheet?.mode === "edit" ? sheet.id : null;
    setSheet(null);
    showToast({ message: "Breaking It Down\u2026" });
    const original = editingId ? parts.all.find((t) => t.id === editingId) ?? null : null;
    if (!original && editingId) { showToast({ error: true, message: "Couldn't Find That Task \u00b7 Nothing Was Changed" }); return; }
    const identity = await gatherContext().then(identityToText).catch(() => "");
    let res: Awaited<ReturnType<typeof breakDownTask>> | null = null;
    const ok = await attemptWrite(async () => { res = await breakDownTask(text, original, today, ai, svc, identity); });
    await reload();
    if (!ok || !res) return;
    const r = res as BreakdownResult;
    if (r.reason === "no-ai") { showToast({ error: true, message: "Couldn't Reach HAiGEN \u00b7 Try Again" }); return; }
    showToast({
      message: splitLine(r.made.length),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(() => undoBreakdown(r.made, r.original, svc));
        await reload();
      },
    });
  };

  // What it waits on (fine:78). The words are the blocking task's own, so a reader that knows no ids still says something true.
  const setBlocker = async (id: string, by: TaskItem | null) => {
    setBlockFor(null);
    const before = (await svc.task(id))?.blockedBy ?? null;
    const ok = await attemptWrite(() => svc.setBlocked(id, by ? { what: titleCase(by.data.text), since: today, taskId: by.id } : null));
    await reload();
    if (ok) showToast({
      message: by ? lineCase("waiting on " + by.data.text) : "Not Waiting on Anything",
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => svc.setBlocked(id, before)); await reload(); },
    });
  };
  const deleteWithUndo = (id: string) => void onDeleteRow(id);

  // WHAT THE READING SHEET SHOWS. Every verb here is the one the row and the editor already run.
  const recordData: RecordData = { today, tasks: allItems, events: eventItems, people };
  const resolveRecord = (ref: RecordRef): RecordView | null => {
    if (ref.kind === "event") {
      const e = eventItems.find((x) => x.id === ref.id);
      return e ? eventView(e, recordData, { edit: (id) => { askEditor("event", id); onOpenEntity?.("event", id); }, toggleTask: (id) => void onToggle(id), openSource: openSourceFor }) : null;
    }
    if (ref.kind === "person") {
      const p = people.find((x) => x.id === ref.id);
      const of = allItems.find((x) => x.id === record);
      const about = of?.data.text ?? "";
      return p ? personView(p, recordData, {
        edit: (id) => onOpenEntity?.("person", id),
        actions: () => p.data.phone ? [
          { label: "Get Ready to Call", icon: "device", onRun: () => setPersonSheet({ kind: "call", personId: p.id, about }) },
          { label: "Write a Text", icon: "chat", onRun: () => setPersonSheet({ kind: "text", personId: p.id, about, reads: recordReads(of?.data, ...(of ? ["tasks" as const] : [])) }) },
        ] : [],
      }) : null;
    }
    const t = allItems.find((x) => x.id === ref.id);
    if (!t) return null;
    const project = projects.find((p) => p.id === t.data.projectId);
    const goal = goals.find((g) => g.id === t.data.goalId);
    return taskView(t, recordData, {
      edit: (id) => void openEdit(id),
      editReminder: setReminderEdit,
      toggle: (id) => void onToggle(id),
      toggleStep: (id, i, done) => void (async () => {
        const text = t.data.steps?.[i]?.text ?? "";
        await attemptWrite(() => svc.setStepDone(id, i, text, done));
        await reload();
      })(),
      start: { word: startLabelFor(t.id), run: (id) => void onStartTask(id) },
      openSource: openSourceFor,
      setDay: (id, iso) => void onSetDay(id, iso),
      actions: () => t.data.done ? [{ label: "Delete Task", icon: "trash", onRun: () => deleteWithUndo(t.id) }] : [
        // Moving a reminder's due day would not move when it goes off: its own editor does that.
        ...(t.data.bill || onlyAReminder(t.data) ? [] : [{ label: "Add to Schedule", icon: "booking" as const, onRun: () => void onScheduleTask(t.id) }]),
        ...(ai.available && !t.data.bill ? [{ label: "First Step", icon: "idea" as const, onRun: () => void fsAsk(t.id) }] : []),
        { label: t.data.blockedBy?.taskId ? "Change What It Waits On" : "Choose What It Waits On", icon: "hand", onRun: () => setBlockFor(t.id) },
        { label: "Delete Task", icon: "trash", onRun: () => deleteWithUndo(t.id) },
      ],
      doors: () => [
        ...(project && onOpenEntity ? [{ mark: kindMark("project"), title: titleCase(project.data.title), why: "Project", onOpen: () => onOpenEntity("project", project.id) }] : []),
        ...(goal && onOpenEntity ? [{ mark: kindMark("goal"), title: titleCase(goal.data.title), why: "Goal", onOpen: () => onOpenEntity("goal", goal.id) }] : []),
        ...(onOpenNote ? linkedNotes.map((n) => ({ mark: kindMark("note"), title: n.title || "Untitled", why: "Note", onOpen: () => onOpenNote(n.id) })) : []),
      ],
    });
  };

  useEffect(() => { onCover?.(!!starting); }, [starting, onCover]);
  // The working surface replaces the list while it is open, the same way
  // every other full screen in this flow does.
  if (starting) {
    return (
      <StartScreen
        target={starting.target}
        action={starting.action}
        tags={starting.tags}
        onDraftChange={(text) => saveSession(starting.target.id, { kind: starting.action.kind, draft: text })}
        onPrimary={runStartPrimary}
        {...(routeFor(starting.action.destination) ? { onOpenDestination: routeFor(starting.action.destination)! } : {})}
        onBack={leaveStart}
        onInTheWay={answerInTheWay}
        onFinish={() => { const id = starting.target.id; setStarting(null); void onToggle(id); }}
        onStartTimer={() => void bookBlock(starting.target.id, starting.target.title, starting.target.data?.category)}
        timerLabel="Fifteen Minutes, as a Real Block"
        progress={starting.progress}
        lastWorked={starting.worked}
        ack={startAck}
        onUndoAck={() => void startAck?.undo?.()}
        onEditStep={editStep}
        onSmallerStep={smallerStep}
        onWorked={workedOn}
        onDoneForNow={doneForNow}
      />
    );
  }

  if (!host && all && trashOpen) return <SettingsGuest route="trash" kind={ENTITY_TASK} back="All Tasks" onLeave={() => { setTrashOpen(false); void reload(); }} />;

  return (
    <>
      {conflictSheet}
      {!host && all && <AllTasksPage
        groups={allTasks(allItems, today)} waiting={waiting} today={today} loading={loading} loadFailed={loadFailed} onRetryLoad={() => { setLoading(true); void reload(); }}
        onNew={() => setSheet({ mode: "new", initial: undefined })} onAddWaiting={() => setWaitingAdd(true)} onOpenWaiting={setWaitingOpen} goTo={goTo ?? null} onOpenPlace={(to) => to === "trash" ? setTrashOpen(true) : onOpenPlace?.(to)}
        deleted={deleted}
        many={{
          onDelete: (ids) => void onDeleteMany(ids), onDone: (ids) => void onDoneMany(ids),
          moves: [{ value: "day:" + today, label: "To Today" }, { value: "day:" + tomorrow, label: "To Tomorrow" }, ...projects.map((p) => ({ value: "project:" + p.id, label: "To " + titleCase(p.data.title) }))],
          onMove: (ids, v) => void (v.startsWith("day:") ? onDayMany(ids, v.slice(4)) : onMoveMany(ids, v.slice(8))),
        }}
        rows={{
          onToggle, onOpen: (id) => void openRecord(id), onDelete: (id) => void onDeleteRow(id), onSnooze: (id) => void onSnooze(id),
          onStart: (id) => void onStartTask(id), startLabel: startLabelFor,
          onRename: (id, text) => void (async () => { if (await attemptWrite(() => svc.editText(id, titleCase(text)))) await reload(); })(),
          ...(ai.available ? { onFirstStep: (id: string) => void fsAsk(id) } : {}),
          parentOf: (t) => parentForTask(parentIdx, t),
          burstSizeOf: (t) => (t.data.done ? "small" : burstSize(movedByTask(t.data, t.id)?.moved ?? null)),
          openSourceFor, personFor,
        }} />}
      {waitingAdd && <WaitingSheet onCancel={() => setWaitingAdd(false)} onSave={addWaiting} />}
      {waitingOpen && <RecordDoor open={{ kind: "waiting", id: waitingOpen }} onEdit={(ref) => onOpenEntity?.(ref.kind, ref.id)} onClose={() => { setWaitingOpen(null); void reloadWaiting(); }} onChanged={() => { void reloadWaiting(); void reload(); }} />}
      {!host && !all && <TasksPage
        title={title}
        segments={segments}
        // THE HEADER'S SEARCH (2026-09-17, Unified Headers). Held by the flow
        // rather than the page so it survives opening a task and coming back,
        // which is rule 4's "Preserve query, selected chip, Area and scroll
        // position when returning from details".
        query={query}
        onQuery={setQuery}
        onPickOne={pickOne}
        onJustThisOne={() => { haptics.selection(); setOverwhelmed(setOverwhelmedFlag(true, today)); }}
        startLabel={startLabelFor}
        startCard={startCard}
        overwhelmed={overwhelmed}
        onCalm={() => { haptics.selection(); setOverwhelmed(setOverwhelmedFlag(false, today)); }}
        onMoveAllToToday={() => void moveAllToToday()}
        filter={filter}
        counts={counts}
        items={overwhelmed
          // F1: the list IS the one thing. Nothing is deleted, deferred or
          // rescheduled; this is a view, and everything returns on one tap.
          // LIFE-F-23 (2026-09-05): a real per-category length, not a
          // constant that made every task tie and left this oldest-due.
          ? [theOneThing(allItems, estimateOf)].filter((t): t is TaskItem => !!t)
          : visible(filter)}
        notice={fsNotice}
        stalled={fsStalled}
        categories={categories}
        catFilter={catFilter}
        onCatFilter={pickArea}
        today={today}
        onFilter={pickFilter}
        onToggle={onToggle}
        onOpenTask={(id) => void openRecord(id)}
        // B6: a rename is one field, so it does not cost a sheet. Undo comes
        // free with the row still on screen showing the old text if the
        // write fails.
        onRenameTask={(id, text) => void (async () => {
          // The write door casing (Dave 2026-10-05): a renamed title is stored in Title Case.
          const ok = await attemptWrite(() => svc.editText(id, titleCase(text)));
          if (ok) await reload();
        })()}
        onStartTask={(id) => void onStartTask(id)}
        onFirstStepTask={ai.available ? (id) => void fsAsk(id) : undefined}
        goalOf={(t) => goalTitleForTask(goalIdx, t)}
        parentOf={(t) => parentForTask(parentIdx, t)}
        // SHARED-F-16 (2026-09-05): the escalating burst finally reaches a
        // row. burstSize has existed in shared/completion since the dopamine
        // layer landed and nothing called it, because movedBy was computed
        // AFTER the toggle, by which time the row had already burst. It is a
        // pure read of tasks and projects already in hand, so it can be
        // answered before the tap instead.
        burstSizeOf={(t) => (t.data.done ? "small" : burstSize(movedByTask(t.data, t.id)?.moved ?? null))}
        openSourceFor={openSourceFor}
        personFor={personFor}
        onUpload={ai.available ? () => setUploadOpen(true) : undefined}
        momentum={momentum && {
          afterId: momentum.afterId,
          taskId: momentum.task.id,
          el: (
            // MomentumRow IS the suggested task's own row (2026-09-16): the
            // check, the swipe and the open it always had elsewhere. Its
            // swipe-left is Start (the pill it wore is gone, 2026-10-05).
            <MomentumRow
              task={momentum.task}
              reason={chainReason(momentum.task, momentum.afterCategory)}
              // The due chip is measured against the same day the rest of
              // this flow uses, not a second clock read.
              today={today}
              onOpen={(id) => void openRecord(id)}
              onToggle={(id) => { setMomentum(null); void onToggle(id); }}
              onStart={(id) => { setMomentum(null); void onStartTask(id); }}
              onNotNow={() => { dismissChain(today); setMomentum(null); }}
            />
          ),
        }}
        onDeleteTask={onDeleteRow}
        onDeleteMany={onDeleteMany}
        onDoneMany={onDoneMany}
        projects={projects.map((p) => ({ id: p.id, title: p.data.title, category: p.data.category || undefined, goalTitle: goalTitleOf(p.data.goalId) }))}
        onMoveMany={onMoveMany}
        onSnoozeTask={onSnooze}
        onClearDone={onClearDone}
        onNew={() => setSheet({
          mode: "new",
          // Prefill from the filter being viewed, so a task made while looking
          // at Today is due today by default (audit 2026-07-30).
          initial: filter === "today" || filter === "overdue" || filter === "all" ? { due: today } : filter === "tomorrow" ? { due: addDays(today, 1) } : undefined,
        })}
        loading={loading}
        loadFailed={loadFailed}
        onRetryLoad={() => { setLoading(true); void reload(); }}
      />}
      {sheet && (
        <TaskSheet
          projects={sheetProjects(projects, goals)}
          goals={sheetGoals(goals, sheet.mode === "edit" ? sheet.initial?.goalId : undefined)}
          events={sheetEventList}
          mode={sheet.mode}
          initial={sheet.initial}
          /* This flow writes draft.reminder (onSave), so a clock time in the words is read here (rule 3, 2026-10-17). */
          readsReminder
          source={sheet.mode === "edit" ? sheet.source : undefined}
          openSourceFor={openSourceFor}
          categories={categories}
          categoryMinutes={categoryMinutes}
          people={sheetPeople(people)}
          // A finished task offers no Quick Actions (issue 102): every verb in
          // that group is meaningless on it, and Mark Done used to reopen it.
          completed={sheet.mode === "edit" && allItems.find((x) => x.id === sheet.id)?.data.done === true}
          onReopen={sheet.mode === "edit" ? () => { const id = sheet.id; setSheet(null); void onToggle(id); } : undefined}
          onSave={onSave}
          otherPlans={allItems.map((t) => ({ id: t.id, text: t.data.text, plan: t.data.plan }))}
          selfId={sheet.mode === "edit" ? sheet.id : undefined}
          // The evidence the row gave up: stated where the date is changed.
          slidingNote={(() => {
            if (sheet.mode !== "edit") return null;
            const t = allItems.find((x) => x.id === sheet.id);
            return t ? slidingLine(t, today) : null;
          })()}
          onSchedule={sheet.mode === "edit" ? () => void onScheduleTask() : undefined}
          // THE SHEET HOLDS EVERY ACTION (Dave 2026-10-05): the same verbs the row's
          // swipe and long-press menu run. Each closes the sheet first, as Add to
          // Schedule does, and acts on the stored task.
          onStart={sheet.mode === "edit" ? () => { const id = sheet.id; setSheet(null); void onStartTask(id); } : undefined}
          startWord={sheet.mode === "edit" ? startLabelFor(sheet.id) : undefined}
          onFirstStep={sheet.mode === "edit" && ai.available ? () => { const id = sheet.id; setSheet(null); void fsAsk(id); } : undefined}
          onMove={sheet.mode === "edit" ? () => { const id = sheet.id; setSheet(null); void onSnooze(id); } : undefined}
          onBreakDown={sheet.mode === "edit" && ai.available ? (t) => void breakDown(t) : undefined}
          onLogDecision={sheet.mode === "edit" && brain ? () => {
            const t = allItems.find((x) => x.id === sheet.id);
            if (t) setLogDecision({ id: t.id, text: t.data.text });
          } : undefined}
          onTextPerson={(() => {
            // UP-CORE-17: only when the task names a person who still exists
            // and has a number: MessageDraftSheet's own door out is an sms:
            // link, so without one the row would promise nothing.
            if (sheet.mode !== "edit") return undefined;
            const t = allItems.find((x) => x.id === sheet.id);
            const p = t?.data.personId ? people.find((x) => x.id === t.data.personId) : undefined;
            if (!p?.data.phone) return undefined;
            return { name: p.data.name, onOpen: () => { const { text } = t!.data, reads = recordReads(t!.data, "tasks"); setSheet(null); setPersonSheet({ kind: "text", personId: p.id, about: text, reads }); } };
          })()}
          onDelete={sheet.mode === "edit" ? onDelete : undefined}
          onCancel={() => setSheet(null)}
          linkedNotes={sheet.mode === "edit" ? linkedNotes : []}
          onOpenNote={sheet.mode === "edit" ? onOpenNote : undefined}
          onAddNote={sheet.mode === "edit" && onOpenNote ? () => void (async () => {
            // Born connected, then opened (PICK 27's pattern): the title is
            // the task's own, so there's nothing to type before you can
            // write the note.
            const s = sheet;
            // BROWSER-F-01 (2026-09-05): this read the id off attemptWrite,
            // which resolves a BOOLEAN (guard.ts:21). `typeof true` is never
            // "string", so the note was created and never opened: a dead tap
            // that quietly filed a note per press. The id is captured inside
            // the closure now, the way NotesFlow's creates already do it.
            let noteId: string | null = null;
            await attemptWrite(async () => {
              noteId = await notesSvc.createNote(
                titleCase(s.initial.text),
                s.initial.category,
                [{ id: "task-" + s.id, kind: "task", label: titleCase(s.initial.text), targetId: s.id }],
              );
            });
            if (noteId) onOpenNote(noteId);
          })() : undefined}
        />
      )}
      {record && !reminderEdit && <RecordSheet open={{ kind: "task", id: record }} resolve={resolveRecord} onClose={() => setRecord(null)} />}
      {reminderEdit && <RemindersFlow key={reminderEdit} pageless editId={reminderEdit} onEditDone={() => { setReminderEdit(null); setRecord(null); void reload(); }} onOpenEntity={onOpenEntity} />}
      {blockFor && (() => {
        const t = allItems.find((x) => x.id === blockFor);
        return t ? <BlockingTaskSheet task={t} tasks={allItems} onPick={(b) => void setBlocker(t.id, b)} onClose={() => setBlockFor(null)} /> : null;
      })()}
      {logDecision && (
        <FilingSheet
          mode="decision"
          initialText={logDecision.text}
          linkedItemIds={[logDecision.id]}
          source="task"
          onClose={() => setLogDecision(null)}
        />
      )}
      {uploadOpen && (
        <SyllabusUploadFlow
          ai={ai}
          tasks={svc}
          schedule={schedule}
          categoryId={catFilter !== "all" ? catFilter : undefined}
          onDone={async ({ taskCount, eventCount, undo }) => {
            setUploadOpen(false);
            await reload();
            const parts: string[] = [];
            if (taskCount) parts.push(`${taskCount} ${taskCount === 1 ? "task" : "tasks"}`);
            if (eventCount) parts.push(`${eventCount} ${eventCount === 1 ? "event" : "events"}`);
            showToast({
              message: lineCase(parts.join(" and ") + " added"),
              actionLabel: "Undo",
              onAction: async () => { await undo(); await reload(); },
            });
          }}
          onCancel={() => setUploadOpen(false)}
        />
      )}
      {/* UP-CORE-17 (2026-09-05): the two person surfaces, opened from a task
          that names someone. CallPrepSheet is THE person card by law, so this
          mounts the same component the People tab does, with the same
          PeopleService wiring, and hands it the task's own words as the
          reason it is open. */}
      {personSheet && people.find((p) => p.id === personSheet.personId) && (
        personSheet.kind === "call" ? (
          <CallPrepSheet
            person={people.find((p) => p.id === personSheet.personId)!}
            reason={personSheet.about}
            onCall={async () => {
              const out = await peopleSvc.logCallAttempt(personSheet.personId);
              setPeopleTick((n) => n + 1);
              return out;
            }}
            onUndoCall={async (prior) => { await attemptWrite(async () => { await peopleSvc.restoreCallAttempt(personSheet.personId, prior); setPeopleTick((n) => n + 1); }); }}
            onCaptureNote={async (text) => {
              const person = people.find((p) => p.id === personSheet.personId);
              if (!person) return false;
          /* THE CAPTURE WRITES THREE RECORDS AND REPORTED NONE OF THEM
             (states sweep, 2026-09-20). A note, its first block and its link
             back to the person: if the second or third threw, the sheet had
             already been told true and a half-built note stayed behind.
             attemptWrite gives the standard failure toast AND the boolean
             this handler's contract already returns. */
              let noteId: string | null = null;
              const ok = await attemptWrite(async () => {
                noteId = await notesSvc.createNote("Call with " + person.data.name, "");
                if (!noteId) throw new Error("no note");
                await notesSvc.addBlock(noteId, { type: "text", text });
                await notesSvc.addConnection(noteId, "person", person.data.name, person.id);
              });
              return ok;
            }}
            onClose={() => setPersonSheet(null)}
          />
        ) : (
          <MessageDraftSheet
            person={people.find((p) => p.id === personSheet.personId)!}
            ai={ai}
            about={personSheet.about}
            reads={personSheet.reads}
            voice={msgVoice}
            onClose={() => setPersonSheet(null)}
          />
        )
      )}
    </>
  );
}
