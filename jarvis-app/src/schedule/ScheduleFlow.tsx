import { readsStamp } from "../ai/levelStore";
import DesignPicksPage from "../picks/DesignPicksPage";
import SettingsGuest from "../more/SettingsGuest";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sourceOpener } from "../shared/openSource";
import { rowSource } from "../shared/provenance";
import { useSchedule, useCategories, useTasks, useRoutine, useProjects, useGoals, useProfile, useNotes, useOptionalStrands, useOptionalRules, useOptionalGym } from "../data/NotesProvider";
import { rememberTravel, type TravelMemory } from "./leaveBy";
import { usePeople, useOptionalBrainMemory } from "../data/NotesProvider";
import type { Person } from "../people/types";
import CallPrepSheet from "../people/CallPrepSheet";
import GymFlow from "../gym/GymFlow";
import { readActiveProgramId } from "../gym/activeProgram";
import { useGymDoor } from "../gym/useGymDoor";
import { readGymSettings, rackFrom } from "../gym/settings";
import type { Program, Workout } from "../gym/types";
import { pausedCategoryIds } from "../categories/kinds";
import { workWindowOf } from "./planMeta";
import { buildGoalIndex, liveGoals, goalTitleForTask, sheetGoals } from "../bigger/reach";
import { sheetProjects, sheetPeople } from "../tasks/screens/sheetLinks";
import { buildParentIndex, parentForTask } from "../life/parent";
import EventDetailPage from "./screens/EventDetailPage";
import RecordSheet, { type RecordRef, type RecordView } from "../core/RecordSheet";
import { taskView, eventView, personView } from "../core/recordViews";
import { takeEditor } from "../core/openAs";
import { kindMark } from "../shared/anatomy";
import { useDeleteEventAsk, deleteGoes } from "./DeleteEventSheet";
import { weekRowsFor } from "./weekRows";
import type { Category } from "../categories/types";
import type { Project } from "../projects/types";
import type { Goal } from "../life/types";
import ScheduleCore from "./ScheduleCore";
import SchedulePage from "./screens/SchedulePage";
import EventSheet, { type SheetCategory, type EventDraft, type EventScope } from "./screens/EventSheet";
import DeleteBlockSheet from "../routine/DeleteBlockSheet";
import BlockSheet, { type BlockDraft, type BlockDay } from "./screens/BlockSheet";
import ScheduleUploadFlow from "./screens/ScheduleUploadFlow";
import { todayISO, weekOf, addDays, addMinutes, fmtTime, eventsForDate, nextFreeSlot, fmtRange, minToHHMM, nextOccurrence, daysBetween, shiftFitsDay, minutesBetween } from "./calendar";
import { weekdayShortDate } from "../shared/dateFormat";
import { durLabel } from "./durations";
import { isKept, keepBoth } from "./overlapAck";
import OverlapSheet from "./screens/OverlapSheet";
import { useConflictGuard } from "./useConflictGuard";
import { bookedTaskIds } from "./planDedupe";
import { shiftNewConflicts, nextFreeSlot as nextFreeTime } from "./conflicts";
import { planDay } from "./planDay";
import { anytimeTasksForDay } from "./anytime";
import { gapOptions, gapBlock, type GapOption } from "./gapOffer";
import { useCategoryEstimates } from "./useTaskEstimate";
import GapSheet from "./screens/GapSheet";
import { suggestTitles, suggestLocations, repeatCandidate } from "./memory";
import { attachInfo, firstMoveOf, followUpCandidate, type AttachInfo } from "./attachments";
import { bestPerBlock, blockKind, recordBlend, loadBlendMemory } from "./blend";
import type { EventItem, EventData } from "./types";
import { showToast } from "../shared/toast";
import { catColor } from "../shared/categories";
import { attemptWrite } from "../shared/guard";
import PlanDaySheet from "./screens/PlanDaySheet";
import { readDraft, writeDraft, acceptInto, seedFrom, editDraft, liveBlocks, plannedTaskIds as draftClaims } from "../dayloop/dayLoop";
import { aiPlanDay } from "./planDayAI";
import { DEFAULT_ROUTINE, planWindowFor, protectedRangesOn, blockForDate, exceptionOn, splitProtectedRanges, type RoutineData } from "../routine/types";
import { chronotypeFor, peakWindowFor } from "./energy";
import { isSuggested, rankCandidates } from "./planMeta";
import { shiftFutureEvents, shiftPlan, restoreShift, type ShiftResult } from "./runningLate";
import {
  type MoveOutcome,
  resizeEvent as resizeEventAdjust, undoResizeEvent as undoResizeEventAdjust, type ResizeOutcome,
  skipEventToday as skipEventTodayAdjust, undoSkipEventToday as undoSkipEventTodayAdjust,
  pushEventTomorrow as pushEventTomorrowAdjust, undoPushEventTomorrow as undoPushEventTomorrowAdjust, type PushOutcome,
} from "./eventAdjust";
import { shiftBlockForDate, blockShiftFits, retimeBlockForDate, resizeBlockForDate, retimeBlockOn, skipBlockOn, setBlockException, editBlockBasics, removeBlock as removeBlockAdjust } from "../routine/blockAdjust";
import { useAI } from "../ai/useAI";
import { useAIContext } from "../ai/useAIContext";
import { openPatterns, unnamed } from "../ai/whatItSees";
import { contextToText } from "../ai/context";
import FilingSheet from "../ai/FilingSheet";
import type { TaskItem } from "../tasks/TasksService";
import { saveTaskEdit } from "../tasks/saveTaskEdit";
import { repeatRows } from "./repeats";
import { overlapsOn, overlapLine, copyDay, carriedFields, durationOf, type Overlap } from "./dayEdit";
import { lineCase, titleCase } from "../shared/casing";
import { useFreshLists } from "../data/useFreshLists";
import { useRecentlyDeleted } from "../shared/RecentlyDeleted";
import { recordSpot } from "../restore/whereYouWere";
import { ENTITY_EVENT } from "./types";
import { ENTITY_TASK } from "../notes/types";
import { moveEventToAnytime, undoMoveToAnytime, duplicateEvent as duplicateEventMove, commitRetime, undoRetime } from "./eventMoves";
import TaskSheet, { type TaskDraft } from "../tasks/screens/TaskSheet";
import { sheetEvents } from "./sheetEvents";
import type { Recurrence } from "../notes/types";
import { spanLabel } from "../shared/duration";

// SCHED-F-03 (2026-09-05): an edit is of ONE OCCURRENCE, so the sheet state
// carries which day was tapped. Without it "This Event" split the day that
// happened to be selected while the sheet showed, and saved to, the series
// anchor.
type SheetState = { mode: "new" } | { mode: "edit"; id: string; occurrence: string; initial: EventDraft; source?: import("../shared/provenance").Source } | null;

export default function ScheduleFlow({ onEditRoutine, openId, openNonce, onOpenConsumed, onNavigate, onFocus, core }: { /** The shell opens Schedule as HAiGEN's view (ScheduleCore); the planner is one tap in. */ core?: boolean; onEditRoutine?: (blockId?: string) => void; openId?: string; openNonce?: number; onOpenConsumed?: () => void; onNavigate?: (kind: string, id: string) => void; /** The Focus door, for the gap sheet's Focus option (item 7, 2026-10-01). */ onFocus?: () => void } = {}) {
  // UP-CORE-05 (2026-09-05): one map from a provenance stamp to a route,
  // shared with every other surface that shows the line (shared/openSource).
  const openSourceFor = useMemo(() => (onNavigate ? sourceOpener(onNavigate) : undefined), [onNavigate]);
  const svc = useSchedule();
  const rulesSvc = useOptionalRules();
  // The chosen day cap (monthly report's one change): seeds the sheet.
  // S4-Q26 (2026-09-04): read through the rules list, not the profile
  // field, so deleting the row in What JARVIS Learned genuinely un-caps
  // the day.
  const [planCap, setPlanCap] = useState<number | undefined>(undefined);
  useEffect(() => {
    let on = true;
    rulesSvc?.resolve("plan.cap", "day").then(async (r) => {
      // create() pre-announces, so this is a no-op in the normal case; see
      // that method's comment for why a second, generic announcement here
      // would say less than the toast already shown at creation.
      if (r) await rulesSvc.announceIfFirstUse(r);
      if (on) setPlanCap(r ? Number(r.data.to) || undefined : undefined);
    }).catch(() => {});
    return () => { on = false; };
  }, [rulesSvc]);
  // UP-CORE-07 (2026-09-05): the travel times already typed, keyed by place.
  // On the profile so they sync, and read once here for the sheet to prefill
  // from. Never in the Brain: no place is learned, nothing is inferred.
  const profileSvc = useProfile();
  const [travelMemory, setTravelMemory] = useState<TravelMemory>({});
  useEffect(() => {
    let on = true;
    profileSvc.get().then((p) => { if (on) setTravelMemory(p?.travel ?? {}); }).catch(() => {});
    return () => { on = false; };
  }, [profileSvc]);
  // The place's minutes are remembered on save, and the Forget row empties
  // them. One writer, called from both save paths.
  const rememberPlace = async (location: string, minutes: number | null, forget: boolean) => {
    const next = rememberTravel(travelMemory, location, forget ? null : minutes);
    if (!next) return;
    setTravelMemory(next);
    try { await profileSvc.save({ travel: next }); } catch { /* the event still saved; the memory is a convenience */ }
  };

  // UP-CORE-08 (2026-09-05): which of the day's events already have a note.
  // ONE read per day, not one per row: notesLinkedTo scans the note list, so
  // asking it per row would scan it per row.
  const notesSvc = useNotes();
  const [notedEvents, setNotedEvents] = useState<ReadonlySet<string>>(new Set());
  // UP-CORE-10 (2026-09-05): the contacts, so a guest on an imported event
  // can be matched by email to a person the app already knows. One people
  // store, PeopleService, the same one every other surface reads.
  const peopleSvc = usePeople();
  const [people, setPeople] = useState<Person[]>([]);
  const [peopleTick, setPeopleTick] = useState(0);
  const [prepPerson, setPrepPerson] = useState<{ id: string; about: string } | null>(null);
  useEffect(() => {
    let on = true;
    peopleSvc.list().then((ps) => { if (on) setPeople(ps); }).catch(() => {});
    return () => { on = false; };
  }, [peopleSvc, peopleTick]);
  const [noteTick, setNoteTick] = useState(0);
  // UP-CORE-10: a guest who is not in Contacts is one tap to add, with the
  // real name and address off the invite and nothing invented.
  const addGuest = async (a: { email: string; name?: string }) => {
    const ok = await attemptWrite(() => peopleSvc.create({ name: a.name?.trim() || a.email, group: "contacts", email: a.email }));
    setPeopleTick((n) => n + 1);
    if (ok) showToast({ message: "Added to Contacts" });
  };

  const cats = useCategories();
  const today = todayISO();
  const t0 = new Date(today + "T00:00:00");
  const [view, setView] = useState({ y: t0.getFullYear(), m: t0.getMonth() });
  const [selected, setSelected] = useState(today);
  const [dots, setDots] = useState<Record<number, string[]>>({});
  const [dayEvents, setDayEvents] = useState<EventItem[]>([]);
  useEffect(() => {
    let on = true;
    const ids = dayEvents.map((e) => e.id);
    notesSvc.eventsWithNotes(ids).then((set) => { if (on) setNotedEvents(set); }).catch(() => {});
    return () => { on = false; };
  }, [notesSvc, dayEvents, noteTick]);

  // The meeting's own page: made titled and linked the first time, opened
  // every time after. onNavigate is the shell's route to a note, the same one
  // a provenance line uses.
  const openEventNote = async (e: EventItem) => {
    const existing = await notesSvc.notesLinkedTo(e.id);
    if (existing[0]) { onNavigate?.("note", existing[0].id); return; }
    let noteId: string | null = null;
    const ok = await attemptWrite(async () => {
      noteId = await notesSvc.createForEvent({ id: e.id, title: e.data.title, date: selected, category: e.data.category });
    });
    setNoteTick((n) => n + 1);
    if (ok && noteId) onNavigate?.("note", noteId);
  };

  const [categories, setCategories] = useState<SheetCategory[]>([]);
  const [pausedCats, setPausedCats] = useState<ReadonlySet<string>>(new Set());
  const [catsFull, setCatsFull] = useState<Category[]>([]);
  const projectsSvc = useProjects();
  const goalsSvc = useGoals();
  const [projList, setProjList] = useState<Project[]>([]);
  const [goalList, setGoalList] = useState<Goal[]>([]);
  useEffect(() => {
    let on = true;
    Promise.all([projectsSvc.list(), goalsSvc.list()]).then(([p, g]) => { if (on) { setProjList(p); setGoalList(g); } });
    return () => { on = false; };
  }, [projectsSvc, goalsSvc]);
  const [sheet, setSheet] = useState<SheetState>(null);
  const brain = useOptionalBrainMemory();
  // Brain Manual v1 "Log the Decision": the event being decided on, so the
  // decision sheet prefills its title and links back to it.
  const [logDecision, setLogDecision] = useState<{ id: string; title: string } | null>(null);
  // THE SAME TAP AS AN EVENT (2026-08-28, Dave: "when I click on something in
  // the schedule it should allow me to edit it like a normal scheduled
  // event"). Tapping a protected block used to open the whole Your Routine
  // screen. This is its own small sheet state, same shape as `sheet` above,
  // so a tap opens a short form instead of leaving the screen.
  const [blockSheet, setBlockSheet] = useState<{ id: string; initial: BlockDraft; day?: BlockDay } | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  // SCHEDULE AUDIT 2026-08-29: opens on DAY, not month. The tab's whole
  // day machinery -- the timeline, gaps, proposals, Accept, scroll-to-now
  // (which is day-mode-gated) -- answers "what is my day", and the month
  // grid answers "what is my month", which is the browsing question, not
  // the landing one. Landing on month meant the most-used view was always
  // one extra tap away and the scroll-to-next-event never fired on arrival.
  const [mode, setMode] = useState<"day" | "week" | "month" | "repeats">("day");
  // THE VIEW FIRST (the remodel's finish): opened by the shell, Schedule reads his day to him; the planner is one tap in.
  const [planner, setPlanner] = useState(!core);
  const [picksOpen, setPicksOpen] = useState(false);
  // Booking left Settings (Dave's W18 ruling, adopted 26 December 2026) and opens from the page it is about.
  const [bookingOpen, setBookingOpen] = useState(false);
  const [allEvents, setAllEvents] = useState<EventItem[]>([]);
  const tasksSvc = useTasks();
  const [taskItems, setTaskItems] = useState<TaskItem[]>([]);
  const [planOpen, setPlanOpen] = useState(false);
  // ONE SCHEDULE (blend, 2026-08-22). The standing proposal for the selected
  // date is drawn among this day's real rows, editable here exactly as on
  // Today, over the SAME stored draft.
  const [proposalDraft, setProposalDraft] = useState(() => readDraft(todayISO()));
  const [tuning, setTuning] = useState<string | null>(null);
  const ai = useAI();
  // Brain Personalization Phase 1 (2026-08-06): the same assembled context
  // every other AI feature already reads (Life Philosophy, Values, How You
  // Write, habits, completion patterns, etc.), now also reaching the day
  // planner instead of it reasoning from work hours and energy alone.
  const gatherContext = useAIContext();
  const routine = useRoutine();
  const strandsSvc = useOptionalStrands();
  const [routineData, setRoutineData] = useState<RoutineData>(DEFAULT_ROUTINE);
  const [routineSet, setRoutineSet] = useState(true);
  // WARN, THEN ALLOW (2026-10-01, the audit's P0 #2): every commit that puts
  // something at a time asks first what that time lands on. See conflicts.ts.
  const { guard: conflictGuard, guardBatch, moveToast, lineFor, itemsFor, conflictSheet } = useConflictGuard(allEvents, routineData);
  const { askDelete, deleteSheet } = useDeleteEventAsk();
  const [loading, setLoading] = useState(true);
  // SCHED-F-14 (2026-09-05): the last reload failed. The page renders what it
  // has and a quiet row says so, with the retry on it.
  const [loadFailed, setLoadFailed] = useState(false);
  const [newStart, setNewStart] = useState<string | null>(null);
  // THE TRAINING DOOR (D4-C). The gym's programs and history, read only so a
  // door event can name the day's lift and price it -- and the overlay that
  // opens when the athlete walks through.
  //
  // UP-ATH-02 (2026-09-06): the forty lines that used to live here are
  // gym/useGymDoor.ts now, because Today renders the same DayRow off the same
  // calendar and had no door at all. One seam, two surfaces.
  const gymDoor = useGymDoor(allEvents, selected, today);
  // Soft anchor guard (roadmap v2): the one gentle nudge, at most once per day.
  const [guard, setGuard] = useState<{ id: string; date: string } | null>(null);
  const nudgedDays = useRef<Set<string>>(new Set());

  // SCHED-F-14 (2026-09-05): four awaits that can each throw sat in front of
  // setLoading(false) with no catch, and the mount effect dropped the
  // rejection, so a cold start with no preload cache and no signal (or an
  // RLS or token error) showed SkeletonRows for good with no message; the
  // per-tab error boundary does not see a rejected promise. Loading now
  // clears either way and a failure is a row on the page, not silence.
  const reload = useCallback(async () => {
    setProposalDraft(readDraft(selected));
    try {
      // Self-healing dedupe (hotfix 2026-08-21): a task never keeps two plan
      // events on the viewed day. Runs on what this read actually sees, so a
      // cold read heals nothing rather than deleting on absence.
      const d = new Date();
      const healNow = selected === todayISO() ? d.getHours() * 60 + d.getMinutes() : null;
      await svc.healPlanDuplicates(selected, healNow);
      // Audit #3: the importer's own copy of an appointment another door wrote
      // goes, and any twin that remains is drawn once (eventTwins.ts).
      await svc.healTwinEvents();
      setDots(await svc.daysWithEvents(view.y, view.m));
      setDayEvents(await svc.eventsOn(selected));
      setAllEvents(await svc.listDisplayEvents());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [svc, view.y, view.m, selected]);

  useEffect(() => {
    reload();
  }, [reload]);
  // A background refresh that found real changes repaints this surface
  // (2026-08-24). CachedAdapter has reported these since it shipped and
  // nothing was listening, so a day edited on another device sat wrong until
  // something else happened to trigger a reload. Events only here; the task
  // refresh has its own reloader below (SCHED-F-16).
  useFreshLists([ENTITY_EVENT], reload);
  // The page's last line, and the Trash it opens, standing on events (E1, E6).
  const deletedEvents = useRecentlyDeleted(core ? ENTITY_EVENT : null, "Schedule", allEvents, () => void reload());


  useEffect(() => {
    let on = true;
    tasksSvc.listTasks().then((t) => { if (on) setTaskItems(t); });
    return () => { on = false; };
  }, [tasksSvc, planOpen]);

  useEffect(() => {
    let on = true;
    routine.get().then((r) => { if (on) setRoutineData(r); });
    routine.isConfigured().then((c) => { if (on) setRoutineSet(c); });
    return () => { on = false; };
  }, [routine]);

  useEffect(() => {
    let on = true;
    cats.list().then((list) => {
      if (!on) return;
      setCategories(list.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color })));
      setPausedCats(pausedCategoryIds(list));
      setCatsFull(list);
    });
    return () => { on = false; };
  }, [cats]);

  const stepMonth = (delta: number) =>
    setView((v) => {
      const m = v.m + delta;
      return { y: v.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 };
    });

  const syncView = (iso: string) => { const d = new Date(iso + "T00:00:00"); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const onPrev = () => {
    if (mode === "month") stepMonth(-1);
    else { const next = addDays(selected, mode === "week" ? -7 : -1); setSelected(next); syncView(next); }
  };
  const onNext = () => {
    if (mode === "month") stepMonth(1);
    else { const next = addDays(selected, mode === "week" ? 7 : 1); setSelected(next); syncView(next); }
  };

  // ONE OVERLAP MODEL (hotfix 2026-08-21): the badges, the collide card, and
  // the clash count all read this same pair list, minus the pairs Dave has
  // deliberately kept, so no two surfaces can tell different stories about
  // the same day. Container blocks (focus, protected) are routine ranges,
  // not events, and are never collision partners here.
  const dayOverlaps = overlapsOn(allEvents, selected).filter((o) => !isKept(o, selected));
  const conflicts = new Set<string>(dayOverlaps.flatMap((o) => [o.a.id, o.b.id]));
  const [fixing, setFixing] = useState<Overlap | null>(null);
  // EVENTS ARE FIRST-CLASS (Dave, on the list since 2026-09-07; built
  // 2026-09-09). Tapping an event opens its PAGE now, the way tapping a
  // project or a goal has always opened theirs. The sheet is still the only
  // place a field is edited; it is one tap away on the page's Edit.
  const [detail, setDetail] = useState<{ id: string; occurrence?: string } | null>(null);
  const [record, setRecord] = useState<{ ref: RecordRef; occurrence?: string } | null>(null);
  const [detailNotes, setDetailNotes] = useState<{ id: string; title: string }[]>([]);
  // What has been written about this event. Read when the page opens rather
  // than kept for every event on the calendar: notesLinkedTo is one query and
  // the page is one event.
  useEffect(() => {
    const about = detail?.id ?? record?.ref.id;
    setDetailNotes([]);
    if (!about) return;
    let on = true;
    notesSvc.notesLinkedTo(about)
      .then((rows) => { if (on) setDetailNotes(rows.map((n) => ({ id: n.id, title: n.title }))); })
      .catch(() => { if (on) setDetailNotes([]); });
    return () => { on = false; };
  }, [detail?.id, record?.ref.id, notesSvc, noteTick]);
  const toMin = (hhmm: string) => { const p = hhmm.split(":"); return Number(p[0] ?? 0) * 60 + Number(p[1] ?? 0); };
  const checkConflict = (date: string, startT: string, endT: string) => {
    const others = eventsForDate(allEvents, date).filter((e) => !(sheet && sheet.mode === "edit" && e.id === sheet.id));
    const s = toMin(startT), en = endT ? toMin(endT) : s + 60;
    return others.some((e) => { const es = toMin(e.data.start), ee = e.data.end ? toMin(e.data.end) : es + 60; return s < ee && es < en; });
  };

  // PICK 23: one upward index per render pass, the same shape Today builds.
  const goalIdx = buildGoalIndex(projList, liveGoals(goalList));
  const parentIdx = useMemo(() => buildParentIndex(projList, goalList, taskItems, allEvents), [projList, goalList, taskItems, allEvents]);
  const realToday = todayISO();
  // Booked on ANY day from today on, not only the one being planned: a task
  // already scheduled for today is not a Friday pick (P0 #2, 2026-10-01).
  const plannedTaskIds = new Set([
    ...dayEvents.map((e) => e.data.sourceTaskId).filter((x): x is string => !!x),
    ...bookedTaskIds(allEvents, realToday),
  ]);
  const planCandidates = taskItems
    // A reminder is not a task (catalog Q1): never a plan candidate.
    .filter((t) => !t.data.done && !t.data.reminder && !plannedTaskIds.has(t.id) && (!t.data.due || (t.data.due as string) <= selected))
    // Season pause: paused categories are not offered; bills are exempt.
    .filter((t) => !pausedCats.has(t.data.category ?? "") || !!t.data.bill)
    .map((t) => {
      const due = (t.data.due as string) || "";
      const win = workWindowOf(catsFull, t.data.category, routineData);
      return {
        id: t.id, text: t.data.text, category: t.data.category ?? "", due,
        suggested: isSuggested(due, selected, t.data.recurrence), overdue: !!due && due < realToday,
        // PICK 23: the same upward index Today uses, so the two surfaces
        // that both build plan candidates cannot rank them differently.
        goal: goalTitleForTask(goalIdx, t),
        ...(win ? { windowS: win.s, windowE: win.e } : {}),
      };
    })
    .sort(rankCandidates);
  const planDow = (() => { const p = selected.split("-"); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getDay(); })();
  const planWindow = planWindowFor(routineData, planDow);
  const planStart = selected === todayISO()
    ? (() => { const d = new Date(); const now = Math.ceil((d.getHours() * 60 + d.getMinutes()) / 15) * 15; return Math.max(now, planWindow.wakeMin); })()
    : planWindow.wakeMin;
  const planEnd = planWindow.endMin;
  // Phase 2: protected ranges and the inferred energy peak for the selected
  // day. Mood sizing is a Today-surface behavior, so it is not applied here.
  const blocked = protectedRangesOn(routineData, selected);
  // The blocks this date skips: not walls (the planner sees none of them), but
  // still drawn so Back to Normal can be reached (JUST THIS DAY, 2026-10-01).
  const skippedBlocks = protectedRangesOn(routineData, selected, { withSkipped: true }).filter((r) => r.skipped);
  const chrono = chronotypeFor(routineData);
  const peak = peakWindowFor(routineData, chrono);
  const energy = chrono !== "neutral" ? { chronotype: chrono, peakStartMin: peak.s, peakEndMin: peak.e } : undefined;
  // The proposal for the day being LOOKED AT. A draft is stored per date, so
  // browsing to another day simply finds none, which is the honest answer.
  const standingDraft = proposalDraft && proposalDraft.date === selected
    && !proposalDraft.accepted && !proposalDraft.dismissed && proposalDraft.blocks.length > 0
    ? proposalDraft : null;
  // SCHEDULE AUDIT 2026-08-29: the live view of the standing draft. Blocks
  // whose task the day has already answered (a committed event with its
  // sourceTaskId -- a Start Fifteen block, a sheet commit), or whose task is
  // done or gone, do not render and do not commit. See liveBlocks() for why
  // the STORED draft is left alone.
  const liveDraftBlocks = standingDraft ? liveBlocks(standingDraft.blocks, dayEvents, taskItems) : [];

  const applyProposalEdit = (op: { minutes?: Record<string, number>; drop?: string; add?: string }) => {
    setProposalDraft((cur) => {
      if (!cur) return cur;
      const ids = cur.blocks.map((b) => b.taskId);
      const m = (hhmm: string) => { const q = hhmm.split(":"); return Number(q[0] ?? 0) * 60 + Number(q[1] ?? 0); };
      const minutes: Record<string, number> = {};
      for (const b of cur.blocks) minutes[b.taskId] = m(b.end) - m(b.start);
      let next = ids;
      if (op.drop) next = ids.filter((id) => id !== op.drop);
      if (op.add && !ids.includes(op.add)) next = [...ids, op.add];
      Object.assign(minutes, op.minutes ?? {});
      const edited = editDraft(cur, {
        ids: next, minutes,
        pool: planCandidates.map((c) => ({ id: c.id, text: c.text, category: c.category })),
        events: dayEvents,
        startMin: planStart,
        endMin: planEnd,
        blocked,
        estimateFor: () => 45,
      });
      writeDraft(edited);
      return edited;
    });
  };

  // ACCEPT, FROM HERE TOO. Same write door as Today (commitPlan sweeps a
  // task's prior block before writing), same resolution (acceptInto marks
  // the one draft), so which tab he was looking at cannot change what the
  // day becomes.
  // B12 (2026-08-23): FIRES EXACTLY ONCE.
  //
  // commitPlan creates one event per block, so two taps landing before the
  // first write resolves produced a full duplicate day. There was no
  // disabled state and no label change, and on a phone the button sits
  // exactly where an impatient thumb taps twice.
  //
  // A ref, not state, and deliberately: a state flag re-renders and the
  // second tap can still enter before React commits it. This is the same
  // guard UpNextFlow uses on its completion path, for the same reason.
  const accepting = useRef(false);
  const acceptProposal = async () => {
    if (!standingDraft || liveDraftBlocks.length === 0 || accepting.current) return;
    accepting.current = true;
    try {
    // The draft may be stale (an event landed since it was made) or hand
    // edited, so ask once before the whole day is written. The blocks this
    // commit replaces are not things it can clash with.
    const replacing = new Set(dayEvents.filter((e) => liveDraftBlocks.some((b) => b.taskId === e.data.sourceTaskId)).map((e) => e.id));
    if (!(await guardBatch(selected, liveDraftBlocks, replacing))) return;
    let ids: string[] = [];
    const ok = await attemptWrite(async () => {
      ids = (await svc.commitPlan(selected, liveDraftBlocks.map((b) => ({
        taskId: b.taskId, text: b.text, category: b.category, start: b.start, end: b.end,
        // Accepting the card IS committing a day plan: the picks ride the
        // same event door as a hand-built one (audit 2026-08-25). Block
        // order is the card's own order.
      })), undefined, { picks: liveDraftBlocks.map((b) => b.taskId) })).created;
    });
    if (!ok) return;
    const resolved = acceptInto(readDraft(selected), selected, liveDraftBlocks, ids);
    if (resolved) { writeDraft(resolved); setProposalDraft(resolved); }
    setTuning(null);
    await reload();
    showToast({
      message: lineCase(`Planned ${liveDraftBlocks.length} ${liveDraftBlocks.length === 1 ? "block" : "blocks"}`),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(async () => { for (const id of ids) await svc.deleteEvent(id); }); await reload(); },
    });
    } finally {
      accepting.current = false;
    }
  };

  const dismissProposal = () => {
    if (!standingDraft) return;
    const next = { ...standingDraft, dismissed: true };
    writeDraft(next);
    setProposalDraft(next);
    setTuning(null);
  };

  // ONE FILLED PRIMARY UNDER THE DAY (round-1 review, 2026-10-05; Dave's decision D2): Accept the Day is the proposal's own
  // question, in its own words, so it may stand under the card. Not Today was its second capsule; it is a line in the day
  // head's overflow now (SchedulePage's onDismissProposal), so nothing but the question hangs under the card.
  const proposalFooter = standingDraft && liveDraftBlocks.length > 0 ? (
    <div className="day-foot">
      <button className="btn btn-primary btn-sm" onClick={() => void acceptProposal()}>Accept the Day</button>
    </div>
  ) : null;

  // C-32 (Astra, 2026-09-12): accept ONE block from the row it nests in.
  // The same write door as Accept the Day (commitPlan), for one block, and
  // then the draft simply no longer proposes it: the block is a real event
  // now and liveBlocks already drops a proposal whose task has one. The
  // whole-day Accept still marks the draft accepted; this does not, because
  // the rest of the day is still a proposal.
  const acceptOne = async (taskId: string) => {
    const b = liveDraftBlocks.find((x) => x.taskId === taskId);
    if (!b || accepting.current) return;
    accepting.current = true;
    try {
      let ids: string[] = [];
      // Book It asks what the time lands on first: Book Anyway, Use the next
      // free slot, or Cancel (conflicts.ts).
      const checked = await conflictGuard({ date: selected, start: b.start, end: b.end, forTask: true }, async (slot) =>
        attemptWrite(async () => {
          ids = (await svc.commitPlan(selected, [{ taskId: b.taskId, text: b.text, category: b.category, start: slot.start, end: slot.end ?? b.end }], undefined, { picks: [b.taskId] })).created;
        }));
      if (checked.status === "cancelled" || !checked.value) return;
      setTuning(null);
      await reload();
      showToast({
        message: "Planned 1 Block",
        actionLabel: "Undo",
        onAction: async () => { await attemptWrite(async () => { for (const id of ids) await svc.deleteEvent(id); }); await reload(); },
      });
    } finally {
      accepting.current = false;
    }
  };

  const standingProposal = standingDraft && liveDraftBlocks.length > 0 ? {
    blocks: liveDraftBlocks,
    openId: tuning,
    onToggle: (id: string) => setTuning((t) => (t === id ? null : id)),
    onDuration: (id: string, minutes: number) => applyProposalEdit({ minutes: { [id]: minutes } }),
    onDrop: (id: string) => { setTuning(null); applyProposalEdit({ drop: id }); },
    onAccept: (id: string) => void acceptOne(id),
    // The same door a nested proposed task opens (item 5, 2026-10-01).
    onOpen: (id: string) => void onOpenTask(id),
    // TICK IT OFF FROM THE DAY (Dave 2026-10-05, locked: swipe right completes): the ring and the right swipe on a proposed block.
    onComplete: (id: string) => void onToggleTask(id),
  } : undefined;

  const onAIPlan = ai.available
    ? async (picks: { id: string; text: string; category: string; overdue: boolean }[], s: number, e: number, background: boolean) => {
        const asOf = readsStamp();
        const ctx = await gatherContext();
        // Strands ride with their real ids so the model can HONESTLY say
        // which fact changed the plan (item 04 attribution). Best-effort.
        // Strength rides along too (S4-Q24), so planDayUserMessage can split
        // a user-declared rule from an ordinary influence instead of
        // rendering every strand as one equally-weighted list.
        let strandList: { id: string; text: string; strength?: "influence" | "rule" }[] = [];
        try {
          strandList = strandsSvc ? openPatterns(await strandsSvc.active()).map((x) => ({ id: x.id, text: x.data.text, strength: x.data.strength })) : [];
        } catch { /* a plan without attribution beats no plan */ }
        return aiPlanDay(ai, picks, dayEvents, s, e, {
          work: { startMin: routineData.workStartMin, endMin: routineData.workEndMin },
          energy,
          profile: contextToText(ctx),
          strands: strandList,
          asOf,
          unnamed: unnamed({ tasks: taskItems, events: dayEvents, projects: projList }),
          background,
        });
      }
    : undefined;
  const onPlanCommit = async (blocks: { taskId: string; text: string; category: string; start: string; end: string; sitting?: number }[], picks: string[]) => {
    // The planner routes around events and walls itself, so only a pick he
    // placed by hand reaches this prompt. Back out and the sheet stays open.
    const replacing = new Set(dayEvents.filter((e) => blocks.some((b) => b.taskId === e.data.sourceTaskId)).map((e) => e.id));
    if (!(await guardBatch(selected, blocks, replacing))) return false;
    // Replace, never add (hotfix 2026-08-21): commitPlan sweeps each task's
    // prior plan event on this day before writing, against a fresh read.
    let ids: string[] = [];
    const ok = await attemptWrite(async () => {
      ids = (await svc.commitPlan(selected, blocks, undefined, { picks })).created;
    });
    // ONE PROPOSED DAY (merge phase 1). Schedule commits through the same
    // door, so it resolves the same standing draft; otherwise Today would
    // still be showing a card for a day this tab has already written.
    if (ok) {
      const resolved = acceptInto(readDraft(selected), selected, blocks, ids);
      if (resolved) { writeDraft(resolved); setProposalDraft(resolved); }
    }
    setPlanOpen(false);
    await reload();
    if (!ok) return;
    showToast({
      message: lineCase(`Planned ${blocks.length} ${blocks.length === 1 ? "block" : "blocks"}`),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(async () => { for (const id of ids) await svc.deleteEvent(id); }); await reload(); },
    });
  };

  const suggestSlot = (date: string) => {
    const exclude = sheet && sheet.mode === "edit" ? sheet.id : null;
    // "Use Next Free Slot" clears the routine's blocks too, not only events
    // (P0 #2, 2026-10-01): the same free-time rule Add to Schedule uses.
    const now = new Date();
    const floor = date === todayISO(now) ? Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30 : 0;
    const free = nextFreeTime(itemsFor(date), 60, Math.max(9 * 60, floor), { ignoreId: exclude ?? undefined });
    return free !== null ? minToHHMM(free) : nextFreeSlot(allEvents.filter((e) => e.id !== exclude), date, now);
  };

  // THE WEEK (D2): seven rows from the same window and open-slot rule the
  // Day view uses. Sorted by the flow, painted by the page.
  const weekRows = weekRowsFor(weekOf(selected), allEvents, routineData, { date: today, nowMin: (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); })() });
  const weekCells = weekOf(selected).map((date) => {
    const evs = eventsForDate(allEvents, date);
    const day = new Date(date + "T00:00:00").getDate();
    const colors = Array.from(new Set(evs.map((e) => e.data.category))).slice(0, 3);
    return { date, day, colors };
  });

  // SCHED-F-03 (2026-09-05): the occurrence that was tapped, not the record's
  // anchor date. A weekly event opened from Thursday used to seed the sheet
  // with the series' own start date (ScheduleFlow.tsx:429-436 in the audit),
  // so the Date field named a day he was not looking at and "This Event"
  // dropped its split there. Row taps pass the day they render; a tap with no
  // day behind it (the Repeats list, a connection, the attach follow-up)
  // resolves to the next occurrence from today, which is the one a person
  // means by "this event" when no day is on screen.
  const openEdit = async (id: string, occurrenceDate?: string) => {
    const e = await svc.event(id);
    if (!e) return;
    const repeating = (e.recurrence ?? "none") !== "none";
    const occurrence = occurrenceDate ?? (repeating ? nextOccurrence(e, todayISO()) ?? e.date : e.date);
    // Use the occurrence's date, not the currently selected day: editing an
    // event from another day must not silently move it to the selected date.
    // B1-2 (2026-09-04): "until" has to travel into the sheet too, or the
    // sheet's own default of "" reads as "forever" and onSave below writes
    // that back, silently erasing a real end date on any unrelated edit.
    setSheet({ mode: "edit", id, occurrence, source: rowSource(e.source, e.moved), initial: { title: e.title, date: occurrence, start: e.start, end: e.end ?? "", category: e.category ?? "", location: e.location ?? "", recurrence: e.recurrence ?? "none", until: e.until ?? "", taskIds: e.taskIds ?? [], gym: !!e.gym, travelMin: e.travelMin ?? null, bufferMin: e.bufferMin ?? null, url: e.url ?? "", notes: e.notes ?? "", attendees: e.attendees ?? [], days: e.days ?? [], interval: e.interval ?? 1, nth: e.nth ?? [], projectId: e.projectId ?? "", personId: e.personId ?? "", remindMin: e.remindMin ?? null, zone: e.zone ?? "" } });
    // UP-PLAT-26 (2026-09-06): Where You Were declared four kinds and only
    // two ever fired (restore/whereYouWere.ts:8-13). This is the third: an
    // event sheet opened is a spot, the same way a note editor opened is one
    // (notes/NotesFlow.tsx:333). The restore door already existed at the
    // other end, so nothing else changes.
    recordSpot({ kind: "event", id, label: e.title });
  };

  // THE READING SHEET (detail B, Dave, 22 December 2026): a tap on an event or a task reads it first. Edit opens the editor above, and an
  // event's own page (prep tasks to add, its notes, Duplicate) is one of the sheet's lines.
  const openRecord = (ref: RecordRef, occurrence?: string, label?: string) => {
    setRecord({ ref, ...(occurrence ? { occurrence } : {}) });
    const said = label ?? allEvents.find((e) => e.id === ref.id)?.data.title;
    if (ref.kind === "event" && said) recordSpot({ kind: "event", id: ref.id, label: said });
  };

  // When arriving via a note connection, jump to the event's own date and open
  // it once on mount. Uses the event's real date, not the current selection.
  //
  // ONE-SHOT, LIKE EVERY OTHER TAB (audit 2026-09-29): this effect keyed on the
  // id alone and never handed it back, so the shell kept it. Opening the same
  // event a second time (a search hit, a notification, a note's link) changed
  // nothing the effect could see, and the tap did nothing at all. It now keys
  // on the nonce too and clears the intent once the sheet is up (shell/intents.ts).
  useEffect(() => {
    if (!openId) return;
    let on = true;
    (async () => {
      const e = await svc.event(openId);
      if (!on || !e) return;
      // SCHED-F-03: a series arrived at from a note opens on the day it next
      // happens, and the tab lands there, so the sheet and the list agree.
      const repeating = (e.recurrence ?? "none") !== "none";
      const occurrence = repeating ? nextOccurrence(e, todayISO()) ?? e.date : e.date;
      setSelected(occurrence);
      syncView(occurrence);
      if (takeEditor("event", openId)) await openEdit(openId, occurrence);
      else {
        // The link can beat the list (a first open, an event another page just made): the sheet reads the list, so it goes in first.
        setAllEvents((l) => (l.some((x) => x.id === openId) ? l : [...l, { id: openId, data: e }]));
        openRecord({ kind: "event", id: openId }, occurrence, e.title);
      }
      onOpenConsumed?.();
    })();
    return () => { on = false; };
     
  }, [openId, openNonce]);

  // SCHED-F-09 (2026-09-05): Undo puts the WHOLE event back, under its own
  // id. The hand-listed opts here dropped the series end, the skipped days,
  // the attached tasks, the Training Door and its receipts, so undoing a
  // deleted gym block gave back a block that was no longer the door and ran
  // forever.
  const offerUndoEvent = (e: EventData, id: string) => {
    showToast({
      message: "Event Deleted",
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(() => svc.recreateFrom(e, id));
        await reload();
      },
    });
  };

  const onSave = async (draft: EventDraft, scope?: EventScope) => {
    // WARN, THEN ALLOW (2026-10-01): a time that lands on something asks
    // first. An edit that did not touch the day or the times stays quiet, so
    // renaming an event that was already overlapping never re-asks.
    const retimed = !sheet || sheet.mode === "new" || draft.date !== sheet.initial.date
      || draft.start !== sheet.initial.start || (draft.end || "") !== (sheet.initial.end ?? "");
    if (sheet && retimed) {
      const checked = await conflictGuard(
        { date: draft.date, start: draft.start, end: draft.end || undefined, ignoreId: sheet.mode === "edit" ? sheet.id : undefined },
        async (slot) => slot,
      );
      if (checked.status === "cancelled") return false;
      if (checked.status === "moved" && checked.value) draft = { ...draft, start: checked.value.start, end: checked.value.end ?? draft.end };
    }
    let newEventId: string | null = null;
    let newEventDate: string | null = null;
    if (sheet?.mode === "new") {
      const created = await attemptWrite(async () => {
        newEventId = await svc.createEvent(draft.title, { date: draft.date, start: draft.start, end: draft.end || undefined, category: draft.category || undefined, location: draft.location || undefined, recurrence: draft.recurrence, until: draft.until || undefined, days: draft.days, interval: draft.interval, nth: draft.nth, taskIds: draft.taskIds, travelMin: draft.travelMin ?? undefined, bufferMin: draft.bufferMin ?? undefined, url: draft.url, notes: draft.notes, projectId: draft.projectId || undefined, personId: draft.personId || undefined, remindMin: draft.remindMin ?? undefined, zone: draft.zone || undefined });
        if (newEventId && draft.gym) await svc.editGymDoor(newEventId, true);
      });
      if (!created) newEventId = null;
      newEventDate = draft.date;
    } else if (sheet?.mode === "edit") {
      let id = sheet.id;
      const recurring = (sheet.initial.recurrence ?? "none") !== "none";
      if (recurring && scope === "this") {
        // Split one occurrence off the series into a standalone event.
        // SCHED-F-03 (2026-09-05): the occurrence the sheet was opened on,
        // never the selected day. The exdate and the copy have to name the
        // same occurrence or the tapped day keeps the series copy and a
        // duplicate lands on some other day.
        await attemptWrite(async () => {
          await svc.addExdate(id, sheet.occurrence);
          // TODAY-F-19 (2026-09-19): and the meeting rides along. Splitting
          // one occurrence off a recurring Zoom used to stand it up with no
          // link and no notes, so the call he was about to join lost the way
          // in at the moment he edited it.
          const splitId = await svc.createEvent(draft.title, { date: draft.date, start: draft.start, end: draft.end || undefined, category: draft.category || undefined, location: draft.location || undefined, travelMin: draft.travelMin ?? undefined, bufferMin: draft.bufferMin ?? undefined, url: draft.url, notes: draft.notes, projectId: draft.projectId || undefined, personId: draft.personId || undefined, remindMin: draft.remindMin ?? undefined, zone: draft.zone || undefined });
          if (splitId && draft.gym) await svc.editGymDoor(splitId, true);
        });
      } else {
        await attemptWrite(async () => {
          // fine:79: This and Future edits the later days as their own series; the days before keep what they were.
          if (recurring && scope === "future") id = (await svc.splitFrom(id, sheet.occurrence)) ?? id;
          await svc.editTitle(id, draft.title);
          if (!recurring) await svc.moveDay(id, draft.date);
          // SCHED-F-11 (2026-09-05): All Events plus a new date MOVES THE
          // SERIES. Tapping Tomorrow on a weekly series and saving used to do
          // nothing at all, with no message (:489, `if (!recurring)`). The
          // whole series slides by the number of days the occurrence moved,
          // which is what changes the anchor and therefore every occurrence.
          else if (draft.date !== sheet.occurrence) {
            const cur = await svc.event(id);
            if (cur) await svc.moveDay(id, addDays(cur.date, daysBetween(sheet.occurrence, draft.date)));
          }
          await svc.editTime(id, draft.start);
          await svc.editEnd(id, draft.end);
          await svc.editRecurrence(id, draft.recurrence);
          // UP-CORE-11: after the recurrence, because editRecurrence clears
          // the weekday set for anything that is not weekly.
          if (draft.recurrence === "weekly") await svc.editWeekdays(id, draft.days ?? [], draft.interval ?? 1);
          else if (draft.interval || draft.nth) await svc.editEvery(id, { interval: draft.interval, nth: draft.nth });
          await svc.editUntil(id, draft.until || null);
          await svc.editCategory(id, draft.category);
          await svc.editLocation(id, draft.location);
          await svc.editTravel(id, draft.travelMin ?? null, draft.bufferMin ?? null);
          await svc.editMeeting(id, { url: draft.url ?? "", notes: draft.notes ?? "" });
          await svc.editTaskIds(id, draft.taskIds ?? []);
          await svc.editGymDoor(id, !!draft.gym);
          await svc.editProject(id, draft.projectId || null);
          if (draft.personId !== undefined) await svc.editPerson(id, draft.personId || null);
          await svc.editRemind(id, draft.remindMin ?? null);
          if (draft.zone !== undefined) await svc.editZone(id, draft.zone);
        });
      }
    }
    // UP-CORE-07: the place's minutes are typed once and offered every time
    // after. Outside attemptWrite: the event itself is what a failure here
    // must not take down.
    if (draft.location.trim()) await rememberPlace(draft.location, draft.travelMin ?? null, !!draft.forgetTravel);
    setSheet(null);
    setNewStart(null);
    await reload();
    if (newEventId && newEventDate) {
      const guarded = await maybeAnchorGuard(newEventDate, newEventId);
      // Memory layer: third same-weekday in a row -> offer to make it repeat.
      // One nudge at a time (the guard wins), asked once (only at exactly 3),
      // and never applied silently.
      if (!guarded) {
        const cand = repeatCandidate(allEvents, { title: draft.title, date: newEventDate, recurrence: draft.recurrence });
        if (cand && cand.count === 3) {
          const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
          const evId = newEventId;
          showToast({
            message: lineCase(`Third ${WD[cand.weekday]} running · Repeat weekly?`),
            actionLabel: "Make It Repeat",
            onAction: async () => { await attemptWrite(() => svc.editRecurrence(evId, "weekly")); await reload(); },
          });
        }
      }
    }
  };

  // BULK DELETE FOR A DAY (Dave 2026-08-24). Snapshots first, or Undo has
  // nothing to put back.
  //
  // A repeating event is deleted as the SERIES here, not as one day, and the
  // toast says so. Every other quiet path in this flow moves a single
  // occurrence precisely because touching a series by accident is the
  // footgun; a selection is not an accident, but it is also not the place to
  // ask six separate questions about scope, so the honest answer is to say
  // plainly what happened and offer the way back.
  const onDeleteManyEvents = async (ids: string[]) => {
    if (ids.length === 0) return;
    // SCHED-F-09: the snapshot keeps each event's id, so Undo brings the same
    // records back rather than lookalikes with new ids.
    const kept: { id: string; data: EventData }[] = [];
    for (const id of ids) {
      const e = await svc.event(id);
      if (e) kept.push({ id, data: e });
    }
    // M050: asked once for the whole selection, naming the repeats it takes with it.
    const series = kept.filter((e) => (e.data.recurrence ?? "none") !== "none").length;
    if (!(await askDelete({
      name: kept.length === 1 ? titleCase(kept[0]!.data.title) : `${kept.length} Events`,
      goes: series > 0 ? [series === 1 ? "1 Repeats, and Its Whole Series Goes" : `${series} Repeat, and Their Whole Series Go`] : deleteGoes(false),
      verb: kept.length === 1 ? "Delete Event" : "Delete Events",
    }))) return;
    let gone = 0;
    await attemptWrite(async () => { for (const id of ids) { await svc.deleteEvent(id); gone++; } });
    await reload();
    if (gone === 0) return;
    const n = gone;
    const repeats = kept.slice(0, n).filter((e) => (e.data.recurrence ?? "none") !== "none").length;
    showToast({
      message: lineCase((n === 1 ? "Event deleted" : n + " events deleted")
        + (repeats > 0 ? " \u00b7 " + (repeats === 1 ? "1 was a repeat" : repeats + " were repeats") : "")),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => {
          for (const e of kept.slice(0, n)) await svc.recreateFrom(e.data, e.id);
        });
        await reload();
      },
    });
  };

  const offerUndoSkip = (id: string, day: string) => showToast({
    message: "Skipped That Day · The Series Stays",
    actionLabel: "Undo",
    onAction: async () => { await attemptWrite(() => svc.removeExdate(id, day)); await reload(); },
  });

  const onDelete = async (scope?: EventScope) => {
    if (sheet?.mode === "edit") {
      const recurring = (sheet.initial.recurrence ?? "none") !== "none";
      if (recurring && scope === "this") {
        // SCHED-F-03: the occurrence that was opened, not the selected day.
        const { id, occurrence } = sheet;
        const ok = await attemptWrite(() => svc.addExdate(id, occurrence));
        if (ok) offerUndoSkip(id, occurrence);
      } else if (recurring && scope === "future") {
        const { id, occurrence } = sheet;
        let was: EventData | null = null;
        const ok = await attemptWrite(async () => { was = await svc.endBefore(id, occurrence); });
        const back = was as EventData | null;
        if (ok && back) showToast({
          message: "Deleted From That Day On",
          actionLabel: "Undo",
          onAction: async () => {
            await attemptWrite(async () => { if (await svc.event(id)) await svc.editUntil(id, back.until ?? null); else await svc.recreateFrom(back, id); });
            await reload();
          },
        });
      } else {
        const e = await svc.event(sheet.id);
        const deletedId = sheet.id;
        const ok = await attemptWrite(() => svc.deleteEvent(deletedId));
        if (ok && e) offerUndoEvent(e, deletedId);
      }
    }
    setSheet(null);
    setNewStart(null);
    await reload();
  };

  // THE ROW'S OWN DELETE (Dave 2026-09-20: "should be able to delete always").
  // onDelete above answers the SHEET, which knows the Apply To scope and the
  // occurrence that was opened. A rail has neither, so a repeating row skips
  // the day and never touches the series: a gesture must not remove something
  // the finger cannot see. offerUndoEvent is the same Undo the sheet gets.
  const onDeleteEventRow = async (id: string, occurrence?: string) => {
    const e = await svc.event(id);
    if (!e) return;
    if ((e.recurrence ?? "none") !== "none") {
      // The day he was looking at. It was the series' own first date, so skipping next Tuesday skipped a Tuesday long past.
      const day = occurrence ?? e.date;
      const ok = await attemptWrite(() => svc.addExdate(id, day));
      await reload();
      // UNDO, WHICH THIS SHIPPED WITHOUT (toast sweep, same day). A skip is a
      // write: it puts the date in the event's exdates and the occurrence
      // leaves the calendar. Fifty-two of the app's sixty destructive toasts
      // offer a way back and this one did not, so the only route out of a
      // mis-swipe was opening the series and editing it by hand.
      // removeExdate is the exact inverse and was already on the service.
      if (ok) offerUndoSkip(id, day);
      return;
    }
    if (!(await askDelete({ name: titleCase(e.title), goes: deleteGoes(false) }))) return; // M050
    const ok = await attemptWrite(() => svc.deleteEvent(id));
    await reload();
    if (ok) offerUndoEvent(e, id);
  };

  const onDeleteSeries = async (id: string) => {
    const e = await svc.event(id);
    if (!e || !(await askDelete({ name: titleCase(e.title), goes: deleteGoes(true, "series"), verb: "Delete Every Day" }))) return; // M050
    const ok = await attemptWrite(() => svc.deleteEvent(id));
    await reload();
    if (ok) offerUndoEvent(e, id);
  };

  const onPickSlot = (start: string) => { setNewStart(start); setSheet({ mode: "new" }); };

  // --- Session 4 connections: attachments + the event-end follow-up ---
  // SCHED-F-10 (2026-09-05): ONLY A ONE-OFF HOLDS TASKS. The rule is the
  // sheet's (EventSheet.tsx:144, "links live on the event and die with it; a
  // whole series sharing one link list is a footgun"), and it is enforced
  // here as well, on the surface that OFFERS the attach. Anything already on
  // a series from before is not counted either, because the sheet hides it
  // and wipes it on the next save: a row claiming "1 task attached" that the
  // editor then denies is the same fact told two ways.
  const holdsTasks = (e: EventItem) => (e.data.recurrence ?? "none") === "none";
  const attachMap: Record<string, AttachInfo> = {};
  // S6-Q36: same per-event lookup as attachMap, alongside it.
  const firstMoveMap: Record<string, string> = {};
  for (const e of dayEvents) {
    const info = holdsTasks(e) ? attachInfo(e, taskItems) : null;
    if (info) attachMap[e.id] = info;
    const move = firstMoveOf(e, taskItems);
    if (move) firstMoveMap[e.id] = move;
  }
  const attachableTasks = taskItems
    .filter((t) => !t.data.done || dayEvents.some((e) => holdsTasks(e) && e.data.taskIds?.includes(t.id)))
    .map((t) => ({ id: t.id, text: t.data.text, category: t.data.category ?? "", done: t.data.done, due: t.data.due ?? null, projectId: t.data.projectId }));
  // Completing is a SET, not a flip (Dave's six taps, 30 December 2026; see
  // TasksFlow.onToggle): an open task goes through completeTask, which cannot
  // reopen what is already finished; only a task read as finished reopens.
  const settleToggle = async (id: string) => {
    const t = await tasksSvc.task(id);
    await attemptWrite(async () => {
      if (t && !t.done) { if (!(await tasksSvc.completeTask(id)).ok) throw new Error("not written"); }
      else if (!(await tasksSvc.toggleDone(id))) throw new Error("not written");
    });
    await reloadTasks();
  };
  const onToggleAttached = settleToggle;

  // BLENDING (Dave, 2026-08-21). Attaching a task to a block already worked;
  // it was just buried six fields deep in an editor. The offer now comes to
  // the block, on the day list, one tap, no sheet.
  //
  // Only ONE offer per block and only when it is clearly the best fit. A
  // suggestion that is a coin flip between two tasks is worse than silence,
  // because tapping it stops being a shortcut and starts being a gamble.
  const blendMem = loadBlendMemory();
  const blendTap = async (e: EventItem, taskId: string, categoryId: string) => {
    const prior = e.data.taskIds ?? [];
    const ok = await attemptWrite(() => svc.editTaskIds(e.id, [...prior, taskId]));
    if (!ok) return;
    // The vote is only cast when the blend actually lands. Learning from an
    // attach that failed to write would teach the app a habit he never had.
    recordBlend(blockKind(e.data), categoryId);
    await reload();
    showToast({
      message: lineCase("Added to " + e.data.title),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(() => svc.editTaskIds(e.id, prior));
        await reload();
      },
    });
  };
  const blendMap: Record<string, { text: string; why: string; onAdd: () => void }> = {};
  {
    // A block that already holds something is not asking for more. One
    // suggestion at a time, or the day list turns into a second to-do list.
    // SCHED-F-10: and a repeating block is never asking, because it cannot
    // hold a task at all. The tuck used to appear under a weekly commute,
    // attach on every week's copy, and be wiped by the next save.
    const open = dayEvents.filter((e) => holdsTasks(e) && (e.data.taskIds ?? []).length === 0);
    // A TASK THE PROPOSED DAY ALREADY PLACES IS NOT OFFERED AGAIN (round-1 review, 2026-10-05): "Reply to Nadia Re: Invoice"
    // sat under Deep Work as a suggestion and, in the same list, as its own Proposed row at 6:30 PM. One task, one place
    // on the day; the offer is for work the day has not spoken for.
    const planned = new Set(liveDraftBlocks.map((b) => b.taskId));
    const byEvent = bestPerBlock(open, attachableTasks.filter((t) => !planned.has(t.id)), blendMem);
    for (const e of open) {
      const fit = byEvent[e.id];
      if (!fit) continue;
      blendMap[e.id] = {
        text: fit.task.text,
        why: fit.why,
        onAdd: () => { void blendTap(e, fit.task.id, fit.task.category); },
      };
    }
  }

  // "N tasks were attached. Any done?": once per event, ever. Asked ids live in
  // localStorage so the question never comes back.
  const ASKED_KEY = "jarvis.attach.asked";
  const readAsked = (): string[] => { try { const v = JSON.parse(localStorage.getItem(ASKED_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const followUpBusy = useRef(false);
  useEffect(() => {
    if (loading || selected !== today || followUpBusy.current) return;
    const asked = readAsked();
    const cand = followUpCandidate(allEvents, taskItems, today, nowHHMM, new Set(asked));
    if (!cand) return;
    followUpBusy.current = true;
    try { localStorage.setItem(ASKED_KEY, JSON.stringify([...asked, cand.eventId].slice(-200))); } catch { /* private mode */ }
    showToast({
      message: lineCase(`${cand.title} · ${cand.openCount} attached ${cand.openCount === 1 ? "task" : "tasks"} · Any done?`),
      actionLabel: "Review",
      onAction: () => { followUpBusy.current = false; openEdit(cand.eventId); },
    });
    // One question at a time: the next candidate (if any) waits half a minute.
    setTimeout(() => { followUpBusy.current = false; }, 30000);
     
  }, [loading, selected, allEvents, taskItems]);

  // --- Roadmap v2 Anytime row ---
  // Tasks with no time for the selected day, shown as a strip above the grid.
  const reloadTasks = useCallback(async () => { setTaskItems(await tasksSvc.listTasks()); }, [tasksSvc]);
  // SCHED-F-16 (2026-09-05): the task subscription used to point at `reload`,
  // which refreshes events only, so a task completed on the iPad stayed under
  // Anytime on the phone until Plan My Day opened. Fresh tasks re-read tasks.
  useFreshLists([ENTITY_TASK], reloadTasks);
  const anytimeItems = mode === "day"
    // SCHED-F-06 (2026-09-05): the same two carve-outs planCandidates makes
    // above, now made by the strip's own builder: no reminders, and nothing
    // from a paused category except a bill.
    // A task with a block on ANOTHER day is not Anytime on this one either:
    // Drop would book it a second time (P0 #2, 2026-10-01).
    ? anytimeTasksForDay(taskItems, dayEvents, selected, new Set([...draftClaims(standingDraft), ...bookedTaskIds(allEvents, realToday)]), pausedCats)
    : [];

  // SCHEDULE SOMETHING HERE (schedule audit 2026-10-01, item 7). A tap on an
  // Open row used to open a blank New Event form, so the invitation to use the
  // time never said what could go in it. It opens a sheet of the tasks that
  // fit instead, one tap each to book, with New Event (the old door) and
  // Focus beside them. The pool is the strip's own, so nothing already on the
  // day or held by the standing proposal is offered; the ranking is the Now
  // card's (schedule/gapOffer.ts).
  const catEstimates = useCategoryEstimates();
  const [gapOffer, setGapOffer] = useState<{ start: string; end: string } | null>(null);
  const gapMinutes = gapOffer ? toMin(gapOffer.end) - toMin(gapOffer.start) : 0;
  const gapChoices = gapOffer
    ? gapOptions(
        anytimeTasksForDay(taskItems, dayEvents, selected, draftClaims(standingDraft), pausedCats)
          .map((t) => ({ id: t.id, text: t.data.text, category: t.data.category ?? "", done: !!t.data.done, due: (t.data.due as string) || null, bill: t.data.bill, reminder: t.data.reminder, estimateMin: t.data.estimateMin })),
        gapMinutes, selected, (cat) => catEstimates[cat] ?? 45,
      )
    : [];
  const bookIntoGap = async (o: GapOption) => {
    const g = gapOffer;
    if (!g) return;
    setGapOffer(null);
    const { start, end } = gapBlock(g.start, o.minutes);
    let made: string[] = [];
    const ok = await attemptWrite(async () => {
      const r = await svc.commitPlan(selected, [{ taskId: o.id, text: o.text, category: o.category, start, end }]);
      made = r.created;
    });
    await reload();
    await reloadTasks();
    if (!ok) return;
    showToast({
      message: `Scheduled ${fmtRange(start, end)}`,
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => { for (const id of made) await svc.deleteEvent(id); });
        await reload();
        await reloadTasks();
      },
    });
  };

  // Tap the circle: complete the task (it leaves the strip).
  // Make a task from inside the planner, due on the day being planned.
  const addPlanTask = async (text: string) => {
    let made: string | null = null;
    const ok = await attemptWrite(async () => { made = await tasksSvc.createTask(text, { due: selected }); });
    if (!ok || !made) return null;
    await reloadTasks();
    return { id: made as string, text, category: "", suggested: false, overdue: false, due: selected };
  };

  const onToggleTask = settleToggle;

  // THE WHOLE ROW IS THE DOOR (Dave 2026-09-15: "I want all rows clickable.
  // How is the first thing that renders on the app not clickable?"). An
  // Anytime row opens its task in the SAME TaskSheet Today and the Tasks tab
  // open, loading and saving the same fields (B1-4), so nothing set elsewhere
  // vanishes when the task is edited from here. Drop stays the schedule verb.
  const [taskSheet, setTaskSheet] = useState<{ id: string; initial: TaskDraft } | null>(null);
  const onOpenTask = async (id: string) => { openRecord({ kind: "task", id }); };
  const editTask = async (id: string) => {
    const t = await tasksSvc.task(id);
    if (t) setTaskSheet({ id, initial: { text: t.text, category: t.category ?? "", extraCategories: t.extraCategories, due: t.due ?? "", repeat: t.recurrence ?? "", projectId: t.projectId ?? "", goalId: t.goalId ?? "", eventId: t.eventId ?? "", plan: t.plan, steps: t.steps, notes: t.notes, estimateMin: t.estimateMin, priority: t.priority, personId: t.personId } });
  };
  const onSaveTask = async (draft: TaskDraft): Promise<boolean> => {
    if (taskSheet) {
      // The one shared chain (saveTaskEdit.ts): a write that did not land keeps
      // the sheet open and answers false; Mark Done sets, never flips (issue 102).
      const saved = await saveTaskEdit(tasksSvc, taskSheet.id, draft, { closeNow: draft.closeNow, reload: reloadTasks });
      if (!saved) return false;
    }
    setTaskSheet(null);
    await reloadTasks();
    return true;
  };
  // From the task's sheet (its own id) or from a swipe on an Anytime row (the id it was swiped on).
  const onDeleteTask = async (rowId?: string) => {
    const id = rowId ?? taskSheet?.id;
    if (!id) return;
    const t = await tasksSvc.task(id);
    setTaskSheet(null);
    const ok = await attemptWrite(() => tasksSvc.deleteTask(id));
    await reloadTasks();
    // Back under its own id (LIFE-F-15), so note links hold.
    if (ok && t) showToast({ message: "Task Deleted", actionLabel: "Undo", onAction: async () => { await attemptWrite(() => tasksSvc.recreateFrom(t, id)); await reloadTasks(); } });
  };
  // EVENTS ARE FIRST-CLASS (2026-09-09): a task added from an event's own page
  // is FILED to it (eventId), born in the event's area, and due on the day it
  // has to be ready for. Those three are what make it the event's task rather
  // than a loose one that happens to mention it.
  const addEventStep = async (eventId: string, ev: EventItem, text: string) => {
    const ok = await attemptWrite(() => tasksSvc.createTask(text, { eventId, category: ev.data.category, due: ev.data.date }));
    await reloadTasks();
    if (!ok) return;
    showToast({ message: lineCase("Added to " + ev.data.title) });
  };

  // Give-back: move a timed block back to Anytime. If it came from a task the
  // task still exists, so deleting the block returns it to the strip; a manual
  // event becomes a fresh task first. Undo restores the block either way.
  const onUnschedule = async (id: string) => {
    // The move itself is in schedule/eventMoves.ts so Today can make it too.
    type MoveRes = Awaited<ReturnType<typeof moveEventToAnytime>>;
    let res: MoveRes | null = null;
    const ok = await attemptWrite(async () => { res = await moveEventToAnytime(id, svc, tasksSvc); });
    await reload();
    await reloadTasks();
    const r = res as MoveRes | null;
    if (!ok || !r?.ok || !r.event) return;
    const kept = r.event;
    const keptId = r.eventId;
    const madeTaskId = r.madeTaskId;
    showToast({
      message: "Moved to Anytime",
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(() => undoMoveToAnytime(kept, madeTaskId, svc, tasksSvc, keptId));
        await reload(); await reloadTasks();
      },
    });
  };

  // The nudge: at most once per day, when a manual/tapped add reaches a 4th
  // timed item. Plan My Day is exempt (it schedules on purpose).
  const maybeAnchorGuard = async (date: string, newId: string): Promise<boolean> => {
    if (nudgedDays.current.has(date)) return false;
    if ((await svc.countOn(date)) >= 4) { nudgedDays.current.add(date); setGuard({ id: newId, date }); return true; }
    return false;
  };

  // Tap the name: give the task a time. Drops a 60-minute block at the next open
  // slot, carrying the task id so the strip and grid stay in sync. Undo removes it.
  const onScheduleTask = async (id: string, droppedAt?: string) => {
    const t = await tasksSvc.task(id);
    if (!t) return;
    // C3 (audit 2026-08-21): a drag that ignores WHERE you dropped is a
    // long-winded way to press a button. When the finger landed on real open
    // time, that IS the answer and the planner does not get a vote.
    if (droppedAt) {
      let landedAt = droppedAt;
      const dropped = await conflictGuard({ date: selected, start: droppedAt, end: addMinutes(droppedAt, 60), forTask: true }, (slot) => {
        landedAt = slot.start;
        return attemptWrite(() => svc.commitPlan(selected, [{
          taskId: id, text: t.text, category: t.category ?? "",
          start: slot.start, end: slot.end ?? addMinutes(slot.start, 60),
        }]));
      });
      if (dropped.status === "cancelled") return;
      await reload();
      if (dropped.value) showToast({ message: `Scheduled ${fmtTime(landedAt).time}${fmtTime(landedAt).ap}` });
      return;
    }
    // Land the block through the SAME ladder Plan My Day uses (2026-08-10),
    // so one tapped task behaves exactly like a planned pick: focus zones
    // first, then open time, routing around events and protected blocks,
    // inside the routine window. planStart already begins at "now" when the
    // selected day is today, so it never proposes the past.
    const split = splitProtectedRanges(blocked);
    const drop = planDay(
      [{ id, text: t.text, category: t.category ?? "", durationMin: 60 }],
      eventsForDate(allEvents, selected), planStart, planEnd, 10, split.hard, split.soft, split.focus,
    );
    let start = drop.blocks[0]?.start ?? nextFreeSlot(allEvents, selected, new Date());
    let end = addMinutes(start, 60);
    let evId: string | null = null;
    // The ladder routes around events and walls, so this asks only when the
    // day truly had no room (a soft block it had to sit on) or the fallback
    // slot was the best it could do.
    const placed = await conflictGuard({ date: selected, start, end, forTask: true }, (slot) =>
      attemptWrite(async () => {
        start = slot.start;
        end = slot.end ?? addMinutes(slot.start, 60);
        const r = await svc.commitPlan(selected, [{ taskId: id, text: t.text, category: t.category ?? "", start, end }]);
        evId = r.created[0] ?? null;
      }));
    if (placed.status === "cancelled") return;
    const ok = !!placed.value;
    await reload();
    await reloadTasks();
    if (!ok) return;
    const guarded = evId ? await maybeAnchorGuard(selected, evId) : false;
    if (!guarded) showToast({
      message: `Scheduled ${fmtRange(start, end)}`,
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(async () => { if (evId) await svc.deleteEvent(evId); }); await reload(); await reloadTasks(); },
    });
  };


  // PUT A TASK IN THIS BLOCK (2026-08-21). Blending only ever attached to real
  // calendar EVENTS, and a routine block is not an event, so the one block
  // built to receive tasks was the one block a task could not be dropped into.
  // This opens a picker of the day's unplaced tasks and lands the chosen one
  // in the block's first free stretch, through the same planner ladder
  // everything else uses.
  const [filling, setFilling] = useState<{ s: number; e: number } | null>(null);
  const onFillBlock = (s: number, e: number) => setFilling({ s, e });
  const fillWith = async (taskId: string) => {
    const win = filling;
    setFilling(null);
    if (!win) return;
    const t = await tasksSvc.task(taskId);
    if (!t) return;
    // Inside the block only, around anything already in it. planStart keeps
    // today's placements at or after now, so this never proposes the past.
    const from = Math.max(win.s, selected === todayISO() ? planStart : win.s);
    const drop = planDay(
      [{ id: taskId, text: t.text, category: t.category ?? "", durationMin: 45 }],
      eventsForDate(allEvents, selected), from, win.e, 10, [], [], [{ s: win.s, e: win.e }],
    );
    const block = drop.blocks[0];
    if (!block) { showToast({ message: "That Block Is Full" }); return; }
    const ok = await attemptWrite(() => svc.commitPlan(selected, [{
      taskId, text: t.text, category: t.category ?? "", start: block.start, end: block.end,
    }]));
    await reload();
    await reloadTasks();
    if (ok) showToast({ message: lineCase(`${t.text} at ${fmtRange(block.start, block.end)}`) });
  };

  // --- Roadmap v2 schedule basics ---
  const nowHHMM = (() => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; })();

  // MOVING IS THE WHOLE FEATURE (Dave 2026-08-19: "the schedule is still way
  // too difficult to move things around. Locked in stuff should be moveable
  // with no issue").
  //
  // Every move goes through here, including repeating events. A repeating
  // event used to be excluded from every quick action outright, which is why
  // "locked in" things felt immovable: the only way to shift one was the full
  // editor. Blocking was never the right answer. Moving a SERIES from a swipe
  // is the footgun; moving ONE DAY of it is not, and the split-one-occurrence
  // path the editor already uses does exactly that. So:
  //   one-off   -> edit the times in place
  //   repeating -> exclude this date and drop a standalone copy at the new
  //                time, labelled "just today", with the series untouched
  // Both paths return a single Undo that restores the world exactly.
  //
  // 2026-08-28: the actual reads and writes for all five quick adjustments
  // (shift, retime, resize, skip-today, push-tomorrow) moved to
  // ./eventAdjust.ts so Today can offer the identical actions instead of a
  // second implementation of each. This function keeps the label wording and
  // the toast/undo wiring, which legitimately differ per surface.
  const moveEvent = async (id: string, toStart: string, label: string, end?: string, asked = false) => {
    // A nudge stays one tap and is never refused. What it lands on is said in
    // the toast instead (conflicts.moveNote), and only when the move CREATES
    // the clash, so nudging out of one never scolds. `end` is the picker's
    // new length when it set one. A time the person CHOSE (onMoveTo) has
    // already been asked about, so it carries no second word (`asked`).
    const cur = asked ? null : await svc.event(id);
    const note = cur ? moveToast(selected, { id, start: cur.start, end: cur.end, forTask: !!cur.sourceTaskId }, toStart, end) : "";
    let outcome: MoveOutcome | null = null;
    const ok = await attemptWrite(async () => { outcome = await commitRetime(id, { start: toStart, ...(end ? { end } : {}) }, selected, svc); });
    await reload();
    const o = outcome as MoveOutcome | null;
    if (!ok || !o?.ok) return;
    showToast({
      message: [label, o.repeating ? "Just Today" : "", note].filter(Boolean).join(" · "),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => undoRetime(id, selected, o, svc)); await reload(); },
    });
  };

  // Shift by a relative amount: the quick actions. Negative shifts exist
  // because until now nothing in the app could move an event EARLIER.
  const onShift = async (id: string, mins: number) => {
    const e = await svc.event(id);
    if (!e) return;
    // SCHED-F-18 (2026-09-05): refuse rather than clamp. addMinutes stops at
    // 23:59, so +1 hr on a 23:15-23:45 event used to leave 23:59-23:59, a
    // zero-length row. The event sheet already refuses this move; the swipe
    // now says the same thing out loud.
    if (!shiftFitsDay(e.start, e.end, mins)) { showToast({ message: "That would run past midnight" }); return; }
    const word = mins < 0
      ? `Back ${spanLabel(Math.abs(mins))}`
      : `Forward ${spanLabel(mins)}`;
    await moveEvent(id, addMinutes(e.start, mins), word);
  };

  // B3/B5 (2026-08-23): RESIZE, from the row. Until now the only way to change
  // how long something is was the full editor, on a row that already let you
  // change WHEN it is from two different controls. Same undo as every other
  // move, because a length change is as easy to fat-finger as a time change.
  //
  // A repeating event resizes for the whole series, which is correct and is
  // not the same footgun as MOVING one: the series keeps its slot, every
  // instance just gets longer or shorter. The toast says the new length so
  // there is no guessing what happened.
  const onSetEnd = async (id: string, end: string) => {
    let r: ResizeOutcome | null = null;
    const ok = await attemptWrite(async () => { r = await resizeEventAdjust(id, end, svc); });
    await reload();
    const res = r as ResizeOutcome | null;
    if (!ok || !res?.ok) return;
    const before = res.before;
    showToast({
      message: durLabel(res.minutes ?? 0),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => undoResizeEventAdjust(id, before, svc)); await reload(); },
    });
  };

  // Move to an exact time (the time tap, and later the drag drop).
  const onMoveTo = async (id: string, start: string, end?: string) => {
    // A time he picked asks what it lands on first (P0 #2, 2026-10-01): the
    // retime sheet commits here, through commitRetime like every other move.
    const cur = await svc.event(id);
    const kept = cur?.end ? Math.max(15, minutesBetween(cur.start, cur.end)) : 60;
    const checked = await conflictGuard(
      { date: selected, start, end: end ?? (cur?.end ? addMinutes(start, kept) : undefined), ignoreId: id, forTask: !!cur?.sourceTaskId },
      async (slot) => slot,
    );
    if (checked.status === "cancelled") return;
    const at = checked.value ?? { start, end };
    const t = fmtTime(at.start);
    await moveEvent(id, at.start, `Moved to ${t.time} ${t.ap}`, end ? at.end : undefined, true);
  };

  // SKIP JUST THIS ONE: a repeating thing you are not doing today should not
  // need deleting or an editor visit. The series never notices.
  const onSkipToday = async (id: string) => {
    const ok = await attemptWrite(() => skipEventTodayAdjust(id, selected, svc));
    await reload();
    if (!ok) return;
    showToast({
      message: "Skipped Today",
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => undoSkipEventTodayAdjust(id, selected, svc)); await reload(); },
    });
  };

  // Swipe: push one event to tomorrow, same time.
  //
  // SCHED-F-05 (2026-09-05): a repeating event pushes JUST THIS OCCURRENCE
  // (exdate here, standalone copy tomorrow), the same split every other quiet
  // move makes, and the toast says so. It used to move the series anchor, so
  // Tomorrow from the Overlaps sheet put every future Team sync on Wednesday.
  const onPushTomorrow = async (id: string) => {
    let outcome: PushOutcome | null = null;
    const ok = await attemptWrite(async () => { outcome = await pushEventTomorrowAdjust(id, selected, svc); });
    await reload();
    const o = outcome as PushOutcome | null;
    if (!ok || !o?.ok) return;
    showToast({
      message: o.repeating ? "Moved to Tomorrow · Just Today" : "Moved to Tomorrow",
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => undoPushEventTomorrowAdjust(id, o, svc)); await reload(); },
    });
  };

  /** A task opened from the calendar, given a new due day or none, with an Undo that puts back the day it had. */
  const onTaskDay = async (id: string, iso: string) => {
    const before = await tasksSvc.task(id);
    if (!before) return;
    const ok = await attemptWrite(async () => { if (!(await tasksSvc.setDue(id, iso || null))) throw new Error("not written"); });
    await reloadTasks();
    if (ok) showToast({ message: iso ? "Moved to " + weekdayShortDate(iso) : "Date Removed", actionLabel: "Undo", onAction: async () => { await attemptWrite(() => tasksSvc.restoreMove(id, before)); await reloadTasks(); } });
  };
  /** An event that does not repeat, put on another day at its own time, with an Undo that puts it back. */
  const onMoveDay = async (id: string, iso: string) => {
    const before = await svc.event(id);
    if (!before || !iso) return;
    const ok = await attemptWrite(async () => { if (!(await svc.moveDay(id, iso))) throw new Error("not written"); });
    await reload();
    if (ok) showToast({ message: "Moved to " + weekdayShortDate(iso), actionLabel: "Undo", onAction: async () => { await attemptWrite(() => svc.moveDay(id, before.date)); await reload(); } });
  };

  // THE SAME MOVES, FOR A PROTECTED BLOCK (2026-08-28, Dave: "It should
  // allow me to edit ALL schedule items THE FUCKING SAME"). Shift by the
  // swipe actions, retime from the time tap, resize from the "Until" tap -
  // all writing straight to the routine record instead of leaving this
  // screen for Your Routine. The whole routine is one record, so the write
  // is always "save the record back with this one block patched"; the undo
  // is always "save the record from before the patch."
  const onShiftBlock = async (id: string, mins: number) => {
    const before = routineData;
    // SCHED-F-18: the same refusal a late event gets, for a protected block.
    const cur = (before.protectedBlocks ?? []).find((b) => b.id === id);
    const curDay = cur ? (blockForDate(cur, selected) ?? cur) : undefined;
    if (curDay && !blockShiftFits(curDay.startMin, curDay.endMin, mins)) { showToast({ message: "That would run past midnight" }); return; }
    const after = shiftBlockForDate(before, id, selected, mins);
    if (!after) return;
    const ok = await attemptWrite(() => routine.save(after));
    if (!ok) return;
    setRoutineData(after);
    const word = mins < 0
      ? `Back ${spanLabel(Math.abs(mins))}`
      : `Forward ${spanLabel(mins)}`;
    showToast({
      message: word,
      actionLabel: "Undo",
      onAction: async () => { if (await attemptWrite(() => routine.save(before))) setRoutineData(before); },
    });
  };

  const onRetimeBlock = async (id: string, startMin: number, endMin?: number) => {
    const before = routineData;
    const after = retimeBlockForDate(before, id, selected, startMin, endMin);
    if (!after) return;
    const ok = await attemptWrite(() => routine.save(after));
    if (!ok) return;
    setRoutineData(after);
    const t = fmtTime(minToHHMM(startMin));
    showToast({
      message: `Moved to ${t.time} ${t.ap}`,
      actionLabel: "Undo",
      onAction: async () => { if (await attemptWrite(() => routine.save(before))) setRoutineData(before); },
    });
  };

  const onResizeBlock = async (id: string, endMin: number) => {
    const before = routineData;
    const beforeBlock = (before.protectedBlocks ?? []).find((b) => b.id === id);
    const after = resizeBlockForDate(before, id, selected, endMin);
    if (!after || !beforeBlock) return;
    const ok = await attemptWrite(() => routine.save(after));
    if (!ok) return;
    setRoutineData(after);
    showToast({
      message: durLabel(endMin - beforeBlock.startMin),
      actionLabel: "Undo",
      onAction: async () => { if (await attemptWrite(() => routine.save(before))) setRoutineData(before); },
    });
  };

  // THE QUICK SHEET ITSELF (2026-08-28). Opens on a tap instead of leaving for
  // Your Routine; Save patches only name/time/days, same fields BlockSheet
  // exposes, and everything else on the block (kind, mode, Flexible,
  // location) rides along untouched.
  const onOpenBlock = (id: string) => {
    const b = (routineData.protectedBlocks ?? []).find((x) => x.id === id);
    if (!b) return;
    // The day the sheet opened from, with the block's times as that day
    // shows them (JUST THIS DAY, 2026-10-01). A block the day skips has no
    // row to tap, so the resolved block is always there.
    const here = blockForDate(b, selected) ?? b;
    setBlockSheet({
      id,
      initial: { label: b.label, startMin: b.startMin, endMin: b.endMin, days: [...b.days] },
      day: { date: selected, startMin: here.startMin, endMin: here.endMin, edited: exceptionOn(b, selected) !== null },
    });
  };
  const onSaveBlock = async (draft: BlockDraft) => {
    if (!blockSheet) return;
    const before = routineData;
    const after = editBlockBasics(before, blockSheet.id, draft);
    setBlockSheet(null);
    if (!after) return;
    const ok = await attemptWrite(() => routine.save(after));
    if (ok) setRoutineData(after);
  };
  // Written once, reached from two doors: the block sheet's Delete Block and
  // the row's swipe rail (2026-09-20). The sheet closes itself first because
  // it is the thing being left; the rail has nothing to close.
  const deleteBlockById = async (id: string) => {
    const before = routineData;
    const removed = (before.protectedBlocks ?? []).find((b) => b.id === id);
    const after = removeBlockAdjust(before, id);
    if (!after) return;
    const ok = await attemptWrite(() => routine.save(after));
    if (!ok) return;
    setRoutineData(after);
    showToast({
      message: (removed?.label ?? "Block") + " deleted",
      actionLabel: "Undo",
      onAction: async () => { if (await attemptWrite(() => routine.save(before))) setRoutineData(before); },
    });
  };
  // Delete Block asks first (Dave 2026-10-01): the sheet stays open under the
  // confirm, so Cancel lands back on the block rather than on nothing.
  const [confirmBlockDelete, setConfirmBlockDelete] = useState<string | null>(null);
  const onDeleteBlock = () => {
    if (!blockSheet) return;
    setConfirmBlockDelete(blockSheet.id);
  };
  const confirmedDeleteBlock = async () => {
    const id = confirmBlockDelete;
    setConfirmBlockDelete(null);
    if (!id) return;
    setBlockSheet(null);
    await deleteBlockById(id);
  };
  // JUST THIS DAY (2026-10-01). The sheet's This Day scope writes one date's
  // exception on the block and never the weekly rule; Every Day (onSaveBlock
  // above) is the rule and never an exception. One writer per scope, one
  // Undo for each.
  const commitBlockDay = async (after: RoutineData | null, message: string) => {
    if (!after) return;
    const before = routineData;
    if (!(await attemptWrite(() => routine.save(after)))) return;
    setRoutineData(after);
    showToast({
      message: lineCase(message),
      actionLabel: "Undo",
      onAction: async () => { if (await attemptWrite(() => routine.save(before))) setRoutineData(before); },
    });
  };
  const labelOfBlock = (id: string) => (routineData.protectedBlocks ?? []).find((b) => b.id === id)?.label ?? "Block";
  const onSaveBlockDay = async (win: { startMin: number; endMin: number }) => {
    if (!blockSheet) return;
    const id = blockSheet.id;
    setBlockSheet(null);
    await commitBlockDay(retimeBlockOn(routineData, id, selected, win.startMin, win.endMin), labelOfBlock(id) + " changed for just today");
  };
  const onSkipBlockDay = async () => {
    if (!blockSheet) return;
    const id = blockSheet.id;
    setBlockSheet(null);
    await commitBlockDay(skipBlockOn(routineData, id, selected), labelOfBlock(id) + " skipped today");
  };
  const backToNormalFor = async (id: string) => {
    await commitBlockDay(setBlockException(routineData, id, selected, null), labelOfBlock(id) + " back to normal");
  };
  const onBackToNormalSheet = async () => {
    if (!blockSheet) return;
    const id = blockSheet.id;
    setBlockSheet(null);
    await backToNormalFor(id);
  };
  const onEditBlockFull = () => {
    if (!blockSheet) return;
    const id = blockSheet.id;
    setBlockSheet(null);
    onEditRoutine?.(id);
  };

  // Running Late: one tap shifts everything left in today as a unit. Recurring
  // events are skipped (shifting a series from one bad morning is wrong); the
  // toast says what moved and Undo restores every prior time.
  const onRunningLate = async (mins: number) => {
    let shift: ShiftResult | null = null;
    // What the push will land on that did NOT move (a repeating event that
    // stayed, a protected block), worked out before the writes, said after.
    const clash = shiftNewConflicts(dayEvents, selected, shiftPlan(dayEvents, nowHHMM, mins).future, mins, blocked);
    const ok = await attemptWrite(async () => { shift = await shiftFutureEvents(svc, dayEvents, nowHHMM, mins); });
    await reload();
    if (!ok || !shift) return;
    const { moved, skipped, crossed, prior } = shift;
    // SCHED-F-18: an event the shift would carry past midnight stayed where
    // it was, and the receipt says so rather than leaving a silent hole.
    if (moved === 0) { if (crossed) showToast({ message: "Nothing Moved · The Rest Would Run Past Midnight" }); return; }
    showToast({
      message: lineCase(`${moved} ${moved === 1 ? "event" : "events"} +${spanLabel(mins)}${skipped ? ` · ${skipped} repeating stayed` : ""}${crossed ? ` · ${crossed} would pass midnight` : ""}${clash.count ? ` · ${clash.count} new ${clash.count === 1 ? "overlap" : "overlaps"}` : ""}`),
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => restoreShift(svc, prior)); await reload(); },
    });
  };

  // N5: the worst collision on the selected day. Worst, not first: if two
  // things clash by five minutes and two clash by an hour, the hour is the
  // one he actually needs told about. Reads the same acknowledged-filtered
  // list as the badges.
  const worstOverlap = [...dayOverlaps].sort((a, b) => b.byMin - a.byMin)[0] ?? null;

  // Badge tap (N5 completion): open the fix sheet on the pair this event is
  // part of. The later event of the pair is the one the sheet moves.
  const openOverlapFix = (eventId: string) => {
    const o = dayOverlaps.find((x) => x.a.id === eventId || x.b.id === eventId) ?? null;
    if (o) setFixing(o);
  };
  // The named landing slot for Move to Next Free: the first slot that clears
  // the collision, so the search starts where the earlier event ends (an
  // evening clash must not be offered a morning slot). Null when the day has
  // nothing honest to offer: nextFreeSlot's fallback re-proposes its own
  // start, so the result is re-checked against the day before the button is
  // allowed to promise it.
  const overlapNextFree = (o: Overlap): string | null => {
    const dur = durationOf(o.b.data);
    const aEnd = toMin(o.a.data.start) + durationOf(o.a.data);
    const now = new Date();
    const floor = selected === todayISO(now) ? Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30 : 0;
    // Events AND the routine's blocks, so the offered slot is free of both
    // (P0 #2, 2026-10-01). Null when the day has nothing honest to offer.
    const free = nextFreeTime(itemsFor(selected), dur, Math.max(aEnd, floor), { ignoreId: o.b.id, forTask: !!o.b.data.sourceTaskId });
    return free !== null && free + dur <= 24 * 60 ? minToHHMM(free) : null;
  };
  const overlapMoveToFree = async (o: Overlap) => {
    const slot = overlapNextFree(o);
    if (!slot) return;
    const before = { start: o.b.data.start, end: o.b.data.end };
    const dur = durationOf(o.b.data);
    const ok = await attemptWrite(async () => {
      await svc.editTime(o.b.id, slot);
      if (before.end) await svc.editEnd(o.b.id, addMinutes(slot, dur));
    });
    await reload();
    if (ok) showToast({
      message: lineCase(`${o.b.data.title} moved to ${fmtRange(slot, before.end ? addMinutes(slot, dur) : undefined)}`),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => {
          await svc.editTime(o.b.id, before.start);
          if (before.end) await svc.editEnd(o.b.id, before.end);
        });
        await reload();
      },
    });
  };

  // N7: yesterday's one-offs, on today. Repeats are left alone: they already
  // appear here by themselves and copying one would double it.
  // E2: duplicate this event as a fresh one-off.
  const duplicateEvent = async (id: string) => {
    let made: string | undefined;
    const ok = await attemptWrite(async () => {
      made = (await duplicateEventMove(id, allEvents, selected, svc)).madeId;
    });
    setSheet(null);
    await reload();
    if (!ok || !made) return;
    const madeId = made;
    showToast({
      message: "Duplicated",
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(() => svc.deleteEvent(madeId));
        await reload();
      },
    });
  };

  const copyYesterday = async () => {
    const prev = addDays(selected, -1);
    const copies = copyDay(allEvents, prev, selected);
    if (copies.length === 0) { showToast({ message: "Nothing to Copy from Yesterday" }); return; }
    const made: string[] = [];
    const ok = await attemptWrite(async () => {
      for (const c of copies) {
        const id = await svc.createEvent(c.title, { date: c.date, start: c.start, end: c.end, category: c.category || undefined, location: c.location, ...carriedFields(c) });
        if (id) made.push(id);
      }
    });
    await reload();
    if (ok) showToast({
      message: lineCase(`${made.length} ${made.length === 1 ? "event" : "events"} copied`),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => { for (const id of made) await svc.deleteEvent(id); });
        await reload();
      },
    });
  };

  // WHAT THE READING SHEET SHOWS, for this page's own rows. Every verb is one the row, the page or the editor already runs.
  const recordData = { today, tasks: taskItems, events: allEvents, people };
  const noteDoors = () => onNavigate ? detailNotes.map((n) => ({ mark: kindMark("note"), title: n.title || "Untitled", why: "Note", onOpen: () => onNavigate("note", n.id) })) : [];
  const resolveRecord = (ref: RecordRef): RecordView | null => {
    if (ref.kind === "task") {
      const t = taskItems.find((x) => x.id === ref.id);
      return t ? taskView(t, recordData, {
        edit: (id) => void editTask(id),
        toggle: (id) => void tickFromRecord(id),
        toggleStep: (id, i, done) => void (async () => { await attemptWrite(() => tasksSvc.setStepDone(id, i, t.data.steps?.[i]?.text ?? "", done)); await reloadTasks(); })(),
        openSource: openSourceFor,
        setDay: (id, iso) => void onTaskDay(id, iso),
        actions: () => [
          ...(t.data.done || t.data.bill ? [] : [{ label: "Add to Schedule", icon: "booking" as const, onRun: () => void onScheduleTask(t.id) }]),
          { label: "Delete Task", icon: "trash" as const, onRun: () => void onDeleteTask(t.id) },
        ],
        doors: () => ref.id === record?.ref.id ? noteDoors() : [],
      }) : null;
    }
    if (ref.kind === "person") {
      const p = people.find((x) => x.id === ref.id);
      const about = allEvents.find((x) => x.id === record?.ref.id)?.data.title ?? "";
      return p ? personView(p, recordData, {
        edit: (id) => onNavigate?.("person", id),
        actions: () => p.data.phone ? [{ label: "Get Ready to Call", icon: "device", onRun: () => setPrepPerson({ id: p.id, about }) }] : [],
      }) : null;
    }
    const e = allEvents.find((x) => x.id === ref.id);
    if (!e) return null;
    const occurrence = ref.id === record?.ref.id ? record.occurrence : undefined;
    const repeats = (e.data.recurrence ?? "none") !== "none";
    return eventView(e, recordData, {
      edit: (id) => void openEdit(id, occurrence),
      toggleTask: (id) => void onToggleTask(id),
      openSource: openSourceFor,
      // CHANGE THE DAY (E2, 28 December 2026), in the place it stands on every kind. Tomorrow is the move the swipe makes, with its own care.
      setDay: (id, iso) => void (iso === addDays(e.data.date, 1) && e.data.date === selected ? onPushTomorrow(id) : onMoveDay(id, iso)),
      actions: () => [
        { label: "Prep Tasks and Notes", icon: "full", onRun: () => setDetail({ id: e.id, ...(occurrence ? { occurrence } : {}) }) },
        ...(onNavigate ? [{ label: notedEvents.has(e.id) ? "Open Notes" : "Add Notes", icon: "words" as const, onRun: () => void openEventNote(e) }] : []),
        { label: "Duplicate", icon: "layers", onRun: () => void duplicateEvent(e.id) },
        { label: repeats ? "Skip This Day" : "Delete Event", icon: "trash", onRun: () => void onDeleteEventRow(e.id, occurrence) },
        // ONE THAT REPEATS CAN BE ENDED FROM ITS SHEET TOO (31 December 2026, the basic-actions sweep): the sheet offered the one day alone,
        // and stopping the whole thing was at the foot of the editor behind Apply To. It is asked first, says every day goes, and has Undo.
        ...(repeats ? [{ label: "Delete Every Day of It", icon: "trash" as const, onRun: () => void onDeleteSeries(e.id) }] : []),
      ],
      doors: () => ref.id === record?.ref.id ? noteDoors() : [],
    }, occurrence);
  };
  const tickFromRecord = async (id: string) => {
    const before = await tasksSvc.task(id);
    if (!before) return;
    const ok = await attemptWrite(async () => {
      if (!before.done) { if (!(await tasksSvc.completeTask(id)).ok) throw new Error("not written"); }
      else if (!(await tasksSvc.toggleDone(id))) throw new Error("not written");
    });
    await reloadTasks();
    if (ok) showToast({
      message: before.done ? "Task Reopened" : "Task Completed",
      actionLabel: "Undo",
      onAction: async () => { await attemptWrite(() => tasksSvc.restoreCompletion(id, before)); await reloadTasks(); },
    });
  };

  // Walking through the door mounts the gym whole, as an overlay -- same
  // pattern Brain uses. Coming back re-reads events so a fresh stamp shows.
  if (gymDoor.opened) {
    return <GymFlow door={gymDoor.opened} backLabel="Schedule" onBack={() => { gymDoor.close(); void reload(); }} />;
  }

  // THE EVENT'S OWN PAGE (2026-09-09). Same shape the gym door above uses and
  // the same one Brain's category page uses: a pushed screen, not a route.
  // Everything it renders is read here and handed down, so the page holds no
  // service of its own and cannot disagree with the list that pushed it.
  if (detail) {
    const ev = allEvents.find((x) => x.id === detail.id);
    if (ev) {
      const steps = taskItems
        .filter((t) => t.data.eventId === detail.id)
        .map((t) => ({ id: t.id, text: t.data.text, done: !!t.data.done }));
      const linked = detailNotes;
      return (
        <EventDetailPage
          event={ev}
          occurrence={detail.occurrence}
          onBack={() => setDetail(null)}
          backLabel="Schedule"
          onEdit={() => { const d = detail; setDetail(null); void openEdit(d.id, d.occurrence); }}
          steps={steps}
          onToggleStep={(id) => void onToggleTask(id)}
          onOpenStep={onNavigate ? (id) => onNavigate("task", id) : undefined}
          onAddStep={(text) => void addEventStep(detail.id, ev, text)}
          linkedNotes={linked}
          onOpenNote={onNavigate ? (id) => onNavigate("note", id) : undefined}
          openSourceFor={openSourceFor}
          onDuplicate={() => { const id = detail.id; setDetail(null); void duplicateEvent(id); }}
          onDelete={() => { const id = detail.id; setDetail(null); void onDeleteEventRow(id, detail.occurrence); }}
        />
      );
    }
  }

  if (deletedEvents.page) return deletedEvents.page;
  if (picksOpen) return <DesignPicksPage back="Schedule" onBack={() => setPicksOpen(false)} />;
  if (bookingOpen) return <SettingsGuest route="booking" back="Schedule" onLeave={() => setBookingOpen(false)} />;

  return (
    <>
      {!planner ? (
        <ScheduleCore today={today} dateLong={new Date(today + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          events={allEvents} nowHHMM={nowHHMM}
          onOpenEvent={(id, date) => openRecord({ kind: "event", id }, date)}
          onOpenPlanner={(date, m) => { setSelected(date); syncView(date); setMode(m); setPlanner(true); }}
          onNew={() => setSheet({ mode: "new" })} onRemove={(id, d) => void onDeleteEventRow(id, d)} onDesignPicks={() => setPicksOpen(true)} onBooking={() => setBookingOpen(true)}
          foot={deletedEvents.line}
          loadFailed={loadFailed} onRetryLoad={() => { setLoading(true); void reload(); }} />
      ) : (
      <SchedulePage
        onBackToView={core ? () => setPlanner(false) : undefined}
        openSourceFor={openSourceFor}
        notedEvents={notedEvents}
        onNotes={onNavigate ? (e) => void openEventNote(e) : undefined}
        proposed={standingProposal}
        dayFooter={proposalFooter}
        {...(standingDraft && liveDraftBlocks.length > 0 ? { onDismissProposal: dismissProposal } : {})}
        year={view.y}
        month={view.m}
        selected={selected}
        todayDate={today}
        dots={dots}
        dayEvents={dayEvents}
        gymDoorFor={gymDoor.doorFor}
        conflicts={conflicts}
        loading={loading}
        loadFailed={loadFailed}
        onRetryLoad={() => { setLoading(true); void reload(); }}
        mode={mode}
        onMode={setMode}
        repeats={repeatRows(allEvents)}
        overlap={worstOverlap ? { line: overlapLine(worstOverlap) } : null}
        onFixOverlap={worstOverlap ? () => openOverlapFix(worstOverlap.b.id) : undefined}
        clashCount={dayOverlaps.length}
        onOverlapBadge={openOverlapFix}
        onCopyDay={() => void copyYesterday()}
        weekCells={weekCells}
        weekRows={weekRows}
        onPrev={onPrev}
        onNext={onNext}
        onSelect={(iso) => { setSelected(iso); syncView(iso); }}
        onNew={() => setSheet({ mode: "new" })}
        onOpenEvent={(id, occurrenceDate) => openRecord({ kind: "event", id }, occurrenceDate)}
        onPickSlot={onPickSlot}
        onGapOffer={(start, end) => setGapOffer({ start, end })}
        onPlanDay={() => setPlanOpen(true)}
        onUpload={ai.available ? () => setUploadOpen(true) : undefined}
        onDeleteMany={onDeleteManyEvents}
        locked={blocked}
        windowStartMin={planWindow.wakeMin}
        windowEndMin={planWindow.endMin}
        now={selected === today ? nowHHMM : null}
        onEditRoutine={onEditRoutine}
        onOpenBlock={onOpenBlock}
        skippedBlocks={skippedBlocks}
        onBackToNormal={(id) => void backToNormalFor(id)}
        onShift={onShift}
        onMoveTo={onMoveTo}
        onSetEnd={onSetEnd}
        onSkipToday={onSkipToday}
        onPushTomorrow={onPushTomorrow}
        onDeleteEvent={(id, day) => void onDeleteEventRow(id, day)}
        onDeleteBlock={(id) => void deleteBlockById(id)}
        onShiftBlock={onShiftBlock}
        onRetimeBlock={onRetimeBlock}
        onResizeBlock={onResizeBlock}
        onRunningLate={onRunningLate}
        onFillBlock={onFillBlock}
        anytimeItems={anytimeItems}
        parentOf={(t) => parentForTask(parentIdx, t)}
        onToggleTask={onToggleTask}
        onScheduleTask={onScheduleTask}
        onDeleteTask={(id) => void onDeleteTask(id)}
        onOpenTask={(id) => void onOpenTask(id)}
        attachMap={attachMap}
        firstMoveMap={firstMoveMap}
        blendMap={blendMap}
      />
      )}
      {record && <RecordSheet open={record.ref} resolve={resolveRecord} onClose={() => setRecord(null)} />}
      {taskSheet && (
        <TaskSheet
          events={sheetEvents(allEvents, today)}
          // THE SAME SHEET EVERYWHERE (2026-09-26): Schedule's copy handed
          // over no projects and no goals; now the Where group is whole here.
          projects={sheetProjects(projList, goalList)}
          people={sheetPeople(people)}
          goals={sheetGoals(goalList, taskSheet.initial.goalId)}
          mode="edit"
          initial={taskSheet.initial}
          selfId={taskSheet.id}
          categories={categories}
          completed={taskItems.find((x) => x.id === taskSheet.id)?.data.done === true}
          onSave={onSaveTask}
          onDelete={() => void onDeleteTask()}
          onSchedule={() => { const id = taskSheet.id; setTaskSheet(null); void onScheduleTask(id); }}
          onCancel={() => setTaskSheet(null)}
        />
      )}
      {fixing && (
        <OverlapSheet
          overlap={fixing}
          nextFree={overlapNextFree(fixing)}
          onNudge={(m) => { const o = fixing; setFixing(null); void onShift(o.b.id, m); }}
          onTomorrow={() => { const o = fixing; setFixing(null); void onPushTomorrow(o.b.id); }}
          onMoveToFree={() => { const o = fixing; setFixing(null); void overlapMoveToFree(o); }}
          onKeepBoth={() => { keepBoth(fixing, selected); setFixing(null); }}
          onClose={() => setFixing(null)}
        />
      )}
      {filling && (
        <div className="sheet-scrim" onClick={() => setFilling(null)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="grp"><div className="eyebrow">Put a Task in This Block</div></div>
            <div className="pad-x sheet-form">
              {anytimeItems.length === 0 ? (
                <div className="empty-state"><div className="t-body">Nothing Waiting to Be Scheduled</div></div>
              ) : (
                <div className="p3-list">
                  {anytimeItems.slice(0, 12).map((t) => (
                    <div className="p3-row" key={t.id} role="button" tabIndex={0} onClick={() => void fillWith(t.id)}>
                      <span className={"cat-dot cat-bg-" + catColor(t.data.category)} />
                      <div className="row-grow"><div className="p3-name truncate">{titleCase(t.data.text)}</div></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="pad-x sheet-actions">
              <button className="btn btn-tertiary btn-block" onClick={() => setFilling(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      {planOpen && (
        /* P7 wired here too (2026-08-24): making a task without leaving the
           planner is useful wherever the planner was opened from, and this
           entry point simply never passed it.

           `onTarget` and `sizing` stay absent, and that is NOT the same kind
           of gap. Today needs a today/tomorrow switch because it has no date
           picker; this tab IS a date picker. And the comment at the top of
           this file records mood sizing as a Today-surface behaviour on
           purpose. Two of the three "missing" props were correct all along. */
        <PlanDaySheet
          chosenCap={planCap}
          events={dayEvents}
          tasks={planCandidates}
          startMin={planStart}
          endMin={planEnd}
          date={selected}
          dayLabel={selected === todayISO() ? "Today" : new Date(selected + "T12:00:00").toLocaleDateString([], { weekday: "long" })}
          alreadyPlanned={dayEvents.filter((e) => !!e.data.sourceTaskId).map((e) => e.data.title)}
          // Plan My Day opens the standing draft for this date, not a
          // competing pick (merge phase 1).
          seed={seedFrom(readDraft(selected), planCandidates.map((c) => c.id))}
          routineConfigured={routineSet}
          blocked={blocked}
          onEditRoutine={onEditRoutine ? () => { setPlanOpen(false); onEditRoutine(); } : undefined}
          onAddTask={addPlanTask}
          onCommit={onPlanCommit}
          onAIPlan={onAIPlan}
          energy={energy}
          onClose={() => setPlanOpen(false)}
        />
      )}
      {uploadOpen && (
        <ScheduleUploadFlow
          ai={ai}
          svc={svc}
          categories={categories}
          existingEvents={allEvents}
          backLabel="Schedule"
          onDone={async ({ createdCount, updatedCount, undo }) => {
            setUploadOpen(false);
            await reload();
            const parts: string[] = [];
            if (createdCount) parts.push(`${createdCount} added`);
            if (updatedCount) parts.push(`${updatedCount} updated`);
            showToast({
              message: lineCase(parts.join(", ")),
              actionLabel: "Undo",
              onAction: async () => { await undo(); await reload(); },
            });
          }}
          onCancel={() => setUploadOpen(false)}
        />
      )}
      {sheet && (
        <EventSheet
          mode={sheet.mode}
          initial={sheet.mode === "edit" ? sheet.initial : { date: selected, start: newStart ?? nextFreeSlot(dayEvents, selected, new Date()) }}
          categories={categories}
          checkConflict={checkConflict}
          conflictLine={(d, st, en) => lineFor(d, st, en, sheet && sheet.mode === "edit" ? sheet.id : undefined)}
          suggestSlot={suggestSlot}
          onSave={onSave}
          projects={sheetProjects(projList, goalList)}
          people={sheetPeople(people)}
          onDelete={sheet.mode === "edit" ? onDelete : undefined}
          onDuplicate={sheet.mode === "edit" ? () => void duplicateEvent(sheet.id) : undefined}
          onLogDecision={sheet.mode === "edit" && brain ? () => setLogDecision({ id: sheet.id, title: sheet.initial.title }) : undefined}
          onMoveToAnytime={sheet.mode === "edit" ? () => { const id = sheet.id; setSheet(null); onUnschedule(id); } : undefined}
          onCancel={() => { setSheet(null); setNewStart(null); }}
          suggestTitles={(typed) => suggestTitles(allEvents, typed)}
          suggestLocations={(t) => suggestLocations(allEvents, t)}
          attachTasks={attachableTasks}
          onToggleTask={onToggleAttached}
          onBlend={(kind, categoryId) => recordBlend(kind, categoryId)}
          source={sheet.mode === "edit" ? sheet.source : undefined}
          openSourceFor={openSourceFor}
          travelMemory={travelMemory}
          knownPeople={people.map((p) => ({ id: p.id, name: p.data.name, email: p.data.email }))}
          onOpenPerson={(id) => setPrepPerson({ id, about: sheet.mode === "edit" ? sheet.initial.title : "" })}
          onAddPerson={(a) => void addGuest(a)}
        />
      )}
      {gapOffer && (
        <GapSheet
          start={gapOffer.start}
          end={gapOffer.end}
          minutes={gapMinutes}
          options={gapChoices}
          onBook={(o) => void bookIntoGap(o)}
          onNewEvent={() => { const start = gapOffer.start; setGapOffer(null); onPickSlot(start); }}
          onFocus={onFocus ? () => { setGapOffer(null); onFocus(); } : undefined}
          onClose={() => setGapOffer(null)}
        />
      )}
      {logDecision && (
        <FilingSheet
          mode="decision"
          initialText={logDecision.title}
          linkedItemIds={[logDecision.id]}
          source="event"
          onClose={() => setLogDecision(null)}
        />
      )}
      {/* UP-CORE-10 (2026-09-05): MEETING PREP IS THE CARD THE APP ALREADY
          HAS. The coverage map's anti-drift rule is explicit that any surface
          offering a person action opens CallPrepSheet, so a guest tapped on
          the event sheet opens THAT, with the meeting as the reason, rather
          than a second card saying the same things in a different order. */}
      {prepPerson && people.find((p) => p.id === prepPerson.id) && (
        <CallPrepSheet
          person={people.find((p) => p.id === prepPerson.id)!}
          reason={prepPerson.about || undefined}
          onCall={async () => {
            const out = await peopleSvc.logCallAttempt(prepPerson.id);
            setPeopleTick((n) => n + 1);
            return out;
          }}
          onUndoCall={async (prior) => { await attemptWrite(async () => { await peopleSvc.restoreCallAttempt(prepPerson.id, prior); setPeopleTick((n) => n + 1); }); }}
          onClose={() => setPrepPerson(null)}
        />
      )}
      {conflictSheet}
      {deleteSheet}
      {blockSheet && (
        <BlockSheet
          initial={blockSheet.initial}
          day={blockSheet.day}
          onSave={onSaveBlock}
          onSaveDay={onSaveBlockDay}
          onSkipDay={onSkipBlockDay}
          onBackToNormal={onBackToNormalSheet}
          onDelete={onDeleteBlock}
          onEditFull={onEditRoutine ? onEditBlockFull : undefined}
          onCancel={() => setBlockSheet(null)}
        />
      )}
      {confirmBlockDelete && (routineData.protectedBlocks ?? []).some((b) => b.id === confirmBlockDelete) && (
        <DeleteBlockSheet
          block={(routineData.protectedBlocks ?? []).find((b) => b.id === confirmBlockDelete)!}
          onDelete={() => void confirmedDeleteBlock()}
          onCancel={() => setConfirmBlockDelete(null)}
        />
      )}
      {guard && (
        <div className="ag-scrim" onClick={() => setGuard(null)}>
          <div className="ag-card" onClick={(e) => e.stopPropagation()}>
            <div className="ag-title">That&rsquo;s Four Anchors</div>
            <div className="ag-body">A lighter day tends to stick. Want to keep this one in Anytime instead?</div>
            <div className="ag-acts">
              <button className="btn btn-primary btn-block" onClick={async () => { const g = guard; setGuard(null); if (g) await onUnschedule(g.id); }}>Keep in Anytime</button>
              <button className="btn btn-tertiary btn-block" onClick={() => setGuard(null)}>Leave It Scheduled</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
