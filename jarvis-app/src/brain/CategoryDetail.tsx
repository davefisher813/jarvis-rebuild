import { useOpened } from "../search/useOpened";
import { mayRead } from "../ai/aiGate";
import { getAIReads } from "../ai/levelStore";
import { currentProgram } from "../gym/activeProgram";
import { isIn } from "../tasks/categories";
import { promptsDue, shownNow, snoozedForADay } from "../tasks/contextPrompts";
import ContextPromptSheet from "../tasks/screens/ContextPromptSheet";
import type { LinkedItem, ContextTriggerConfig } from "../notes/types";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTasks, useSchedule, useNotes, useCategories, useProjects, useGoals, useRoutine, usePeople, useProfile, useOptionalRules } from "../data/NotesProvider";
import NoticeCard from "../today/NoticeCard";
import { AUTOMATION_LABEL, tuningAllows, tuningScope, tuningsFrom, type TuningChoice } from "../rules/tuning";
import { DOW_FULL, DOW_PLURAL, nextDow } from "../categories/record";
import { Nums } from "../bigger/GoalRowRuled";
import { CalendarGlyph } from "../shared/glyphs";
import { useOptionalGoogle } from "../connections/google/GoogleSession";
import type { Person } from "../people/types";
import { personInitials, avatarClass } from "../people/types";
import { upcomingBirthdays } from "../people/birthdays";
import { lastContactFor, agoLabel, isQuiet, checkinPrompt } from "../people/lastContact";
import { findWaiting, nudgePrompt, type WaitingRow } from "../messages/waiting";
import { useAI } from "../ai/useAI";
import { useOptionalAIContext } from "../ai/useAIContext";
import { voiceToText } from "../ai/context";
import { noDashes } from "../ai/suggestions";
import type { Category } from "../categories/types";
import type { NoteData, Recurrence } from "../notes/types";
import { displayTitle } from "../notes/docModel";
import type { Project } from "../projects/types";
import type { Goal } from "../life/types";
import { showToast } from "../shared/toast";
import { sendThisOnce } from "../ai/sendOnce";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";
import type { TaskItem } from "../tasks/TasksService";
import { repetitionsLine } from "../tasks/automaticity";
import { effectiveKind } from "../categories/kinds";
import { weekReceipt, afterHoursLine, uniqueCompletions, type WeekEvent } from "../categories/receipts";
import { categoryRecord, type RecordEntry } from "../categories/record";
import { DayDivide, kindMark, RowMark, KindGlyph } from "../shared/anatomy";
import { Plus } from "../shared/icons";
import BackPill from "../shared/BackPill";
import { useLeaveVia, useNavOrigin } from "../shell/navOrigin";
import { eventLog } from "../events";
import { completionSamples } from "../events/completions";
import { areaWords } from "../life/areaWords";
import { healthBrief } from "../today/healthBrief";
import { CoreLine } from "../core/CorePage";
import { AreaAbove } from "../core/picks";
import { lineMark } from "../shared/lineIcons";
import { todayISO } from "../tasks/grouping";
import { timeLabelFor, isDone } from "../tasks/reminders";
import { nextActionOf } from "../bigger/related";
import { dayPhrase } from "../money/bills";
import { dayTone } from "../messages/factsLine";
import { toneFor as waitRung } from "../messages/mailAction";
import { loadNudgeCounts } from "../messages/escalate";
import { fmtTime, addMinutes, addDays, eventsForDate } from "../schedule/calendar";
import { comingUpFor, gymDoorOn, type UpcomingRow } from "./comingUp";
import { FIFTEEN } from "../tasks/rightNow";
import { attemptWrite } from "../shared/guard";
import { changeReminder } from "../tasks/reminderActions";
import { moveWithUndo } from "../tasks/moveWithUndo";
import { unfileArea, refileArea, type Unfiled } from "../categories/unfile";
import { buildParentIndex, parentForTask } from "../life/parent";
import { sheetEvents } from "../schedule/sheetEvents";
import TaskSheet, { type SheetCategory, type TaskDraft } from "../tasks/screens/TaskSheet";
import ProjectSheet from "../projects/ProjectSheet";
import GoalSheet from "../life/GoalSheet";
import CategorySheet, { type CategoryDraft } from "../categories/screens/CategorySheet";
import EventSheet from "../schedule/screens/EventSheet";
import GymFlow from "../gym/GymFlow";
import { useGym, useMetrics, useHealth } from "../data/NotesProvider";
// S5-Q29 (2026-09-04): the four highest-value loggers grafted from the
// dormant Health module. See HealthBody.tsx's HealthLoggerKey doc comment
// for why these four and not the fifth (Ate Before).
import LightsOutScreen from "../health/screens/LightsOutScreen";
import TookItScreen from "../health/screens/TookItScreen";
import CallItScreen from "../health/screens/CallItScreen";
import PointAtItScreen from "../health/screens/PointAtItScreen";
// Health Push D (2026-09-13): medication by name with its own page, and the
// Meal shortcut.
import MedicationScreen from "../health/screens/MedicationScreen";
import MealScreen from "../health/screens/MealScreen";
// 2026-09-14: the reference's check-in.
import CheckInScreen from "../health/screens/CheckInScreen";
import { doseRows, doseToast } from "../health/meds";
import type { LightsOutEntry, TookItEntry, CallItEntry, PointAtItEntry, MedDefEntry, MealEntry, CheckInEntry } from "../health/types";
import { stillThere, stillThereSummary, stillThereMessage } from "../health/timelines";
import { healthComebackMessage } from "../health/healthComeback";
// HMN-F-06 (2026-09-05), fork option A: the other fourteen screens of the
// health module, mounted behind the More row on this page. See the
// HEALTH_MORE list below for the three that stay dormant and why.
import HealthFlow, { type ScreenKey as HealthScreenKey } from "../health/HealthFlow";
import type { SportSession } from "../health/loadCandidates";
import type { FixedCommitment } from "../health/nightBefore";
import type { DayBlock } from "../health/eatingWindows";
import type { SessionStartCandidate } from "../health/medWindow";
import type { EventItem } from "../schedule/types";
import type { TemplateKey } from "../categories/defaults";
import { localDayParts } from "../events/serverSink";
import type { HealthLoggerKey, LogAction, RecordsOpen } from "./HealthBody";
import { periodFor, periodOverview, muscleBreakdown } from "../insights/analytics";
import { findings, type Finding, type LiftId } from "../insights/findings";
import type { HealthView } from "../insights/HealthNav";
import type { Program } from "../gym/types";
import { lineCase, titleCase } from "../shared/casing";
import { ProjectPie } from "../shared/glyphs";
import GoalRowRuled from "../bigger/GoalRowRuled";
import { TaskRow } from "../tasks/screens/TasksPage";
import RowCtxAction from "../shared/RowCtxAction";
import RowActionSheet from "../shared/RowActionSheet";
import ActionSheet from "../gym/ActionSheet";
import { catIcon } from "../categories/icons";
import RowShell from "./RowShell";
import { trainingSummary, agoPhrase } from "../gym/summary";
import type { Workout } from "../gym/types";
import { buildGoalIndex, liveGoals, reachOf, reachLine, sheetGoals } from "../bigger/reach";
import { sheetProjects, sheetPeople } from "../tasks/screens/sheetLinks";
import { measureState, healthOf, HEALTH_LABEL, type MeasureContext } from "../bigger/measure";
import { goalTone } from "../shared/categories";
import HealthBody from "./HealthBody";
import { openWorkOf } from "../today/goalPulse";
import { MetricLogSheet, AddMetricSheet } from "../gym/MetricsCard";
import MetricGoalSheet from "../gym/MetricGoalSheet";
import type { MetricMeasure } from "../gym/metricGoals";
import { metricMeasureState } from "../gym/metricGoals";
import type { MetricDef, MetricLog } from "../gym/metrics";
import { newMetricDefData, activeMetrics, pulsePlan, logOn } from "../gym/metrics";
import { readLive, isStillActive, readPending as readGymPending } from "../gym/liveSession";
import { readPending as readHealthPending } from "../health/offlineQueue";
import { InsightCard } from "./InsightEvidence";
import { explainEvidence } from "./explainInsight";
import { readHealthSettings } from "../health/settings";
import HealthSettingsPage from "../settings/HealthSettingsPage";
import { chartableExercises, liftSessions } from "../gym/chartData";
import { correlate, plateauFlag, hardSetRows, muscleMapFrom, backOffSignal, shouldOfferLighterWeek, correlationProgress, hardSetEvidence, volumeBreakdown, coverageGap } from "../gym/insights";
import { readGymSettings, writeGymSettings } from "../gym/settings";
import InsightsPage from "../insights/InsightsPage";
import { notEnoughDaysLine } from "./insightCopy";
import AllDataPage from "../insights/AllDataPage";
import ExportSheet from "../insights/ExportSheet";
import AssignMusclesSheet from "../insights/AssignMusclesSheet";
import { allRecords, type DataCategory, type DataRecord, type RecordFilter } from "../insights/records";
import type { Period, RangeKey } from "../insights/analytics";
import { shortDate } from "../shared/dateFormat";
import { MUSCLE_LABEL, type MuscleGroup } from "../gym/muscles";
import { onPressKey, pressable } from "../shared/pressable";
import RuledSwipe from "../shared/RuledSwipe";
import { useDeleteAsk } from "../shared/useDeleteAsk";
import { madeBy, type Source } from "../shared/provenance";
import { OFFER_RECEIPT, type HealthOffer } from "../health/offers";
import { hoursLabel } from "../shared/duration";
import { RecordDoor } from "../core/recordViews";
import type { RecordRef } from "../core/RecordSheet";

// UP-ATH-10 (2026-09-06): the three small facts applyHealthOffer needs.
// pbId mints a protected-block id the same way the routine editor does
// (routine/RoutineFlow.tsx); WIND_DOWN_MIN is how long the block runs, which
// is the catalog's own wind-down buffer rather than a number invented here;
// healthSource stamps what made the row so the card can say so.
function pbId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return "pb_" + crypto.randomUUID();
  return "pb_" + Math.random().toString(36).slice(2);
}
const WIND_DOWN_MIN = 30;
/** A local calendar day from an instant. Never toISOString: that reads UTC
 *  and lands on the wrong day for anyone west of Greenwich. */
function localDayOf(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function healthSource(): Source {
  return madeBy("health");
}

const CHEV = (
  <div className="chev" />
);
const UP_NEXT_CAP = 6;

// V2 anatomy: one day label per group, not one per row.
function groupByDay(recent: RecordEntry[]): { day: string; rows: RecordEntry[] }[] {
  const out: { day: string; rows: RecordEntry[] }[] = [];
  for (const r of recent) {
    const last = out[out.length - 1];
    if (last && last.day === r.when) last.rows.push(r);
    else out.push({ day: r.when, rows: [r] });
  }
  return out;
}
const NOTES_CAP = 4;

type SheetState = { kind: "closed" } | { kind: "task" } | { kind: "project"; goalId?: string } | { kind: "goal" } | { kind: "event" } | { kind: "edit" } | { kind: "add" };


// The category page (2026-08-03), replacing the read-only archive. Pages are
// RECEIPTS for behavior happening elsewhere: the Record is derived from real
// completions and events, Up Next is the real open tasks, adds are born
// tagged. The org kind adds Projects (6.6 machinery scoped here) and the
// Season / Work hours settings via the editor.
export default function CategoryDetail({
  categoryId,
  onBack,
  onOpenNote,
  onOpenProject,
  onOpenPerson,
  onOpenContacts,
  onOpenTask,
  onOpenGoal,
  onOpenEvent,
  onChanged,
  autoOpenGym,
  gymNonce,
  onGymConsumed,
  openWorkoutId,
  workoutNonce,
  onWorkoutConsumed,
  autoOpenLog,
  logNonce,
  onLogConsumed,
}: {
  categoryId: string;
  onBack: () => void;
  onOpenNote?: (id: string) => void;
  onOpenProject?: (id: string) => void;
  onOpenPerson?: (id: string) => void;
  onOpenContacts?: () => void;
  onOpenTask?: (id: string) => void;
  onOpenGoal?: (id: string) => void;
  /** An event's own editor, on the Schedule. */
  onOpenEvent?: (id: string) => void;
  onChanged?: () => void;
  // S5-Q31: "Back to <day>" on Today lands here already knowing a live
  // session is waiting.
  autoOpenGym?: boolean;
  // BRAIN-F-04 (2026-09-05): seeding gymOpen at mount was not enough. The
  // shell kept the flag until a bottom-tab tap, so every later open of the
  // Health area walked straight back into the live session, and a SECOND
  // "Back to <day>" while this page was already open did nothing. The effect
  // below opens on the flag (nonce included, so a repeat still counts) and
  // consumes it.
  gymNonce?: number;
  onGymConsumed?: () => void;
  /** A workout to open on arrival, on its Session Summary. */
  openWorkoutId?: string;
  workoutNonce?: number;
  onWorkoutConsumed?: () => void;
  /** Push D: a health log to open on arrival (a ShortcutKey), from a reminder's link. */
  autoOpenLog?: string;
  logNonce?: number;
  onLogConsumed?: () => void;
}) {
  // THE ONE BACK (Dave 2026-10-18): this page opens from the Brain hub; Life's Areas lens, a search hit or a notice jump here and the
  // back names where that came from (useLeaveVia), so there is one labeled pill on the page and the shell's own stands down.
  const leave = useLeaveVia("Brain", onBack);
  const nav = useNavOrigin();
  const tasksSvc = useTasks();
  const schedule = useSchedule();
  const notesSvc = useNotes();
  // A note's Delete from its line on this page (the swipe and the held menu) asks once, by name, as the Notes list does.
  const askNote = useDeleteAsk();
  const catsSvc = useCategories();
  const projectsSvc = useProjects();
  const goalsSvc = useGoals();
  const routine = useRoutine();
  const peopleSvc = usePeople();
  const google = useOptionalGoogle();

  const [cat, setCat] = useState<Category | null>(null);
  useOpened("category", cat?.id);
  // A person, an event and a finished task are read in the one sheet, over the page he is on.
  const [peek, setPeek] = useState<RecordRef | null>(null);
  const [allCats, setAllCats] = useState<Category[]>([]);
  const [open, setOpen] = useState<TaskItem[]>([]);
  const [allTasks, setAllTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [notes, setNotes] = useState<{ id: string; title: string }[]>([]);
  // The Notes section shows at most NOTES_CAP; the delete cost counts them all.
  const [noteCount, setNoteCount] = useState(0);
  const [events, setEvents] = useState<WeekEvent[]>([]);
  // Full event rows for the Coming Up section (WeekEvent above is the thin
  // shape the receipt needs; this keeps titles and times).
  const [upcoming, setUpcoming] = useState<UpcomingRow[]>([]);
  // BRAIN-F-07 (2026-09-05): today's gym block, read from the `gym` flag
  // across every category rather than picked out of this page's own upcoming
  // list. The old lookup took the first Health-tagged event of the day, so a
  // dentist appointment became "the gym block", and the daily recurring block
  // Dave actually has (anchored weeks ago) was never in that list at all.
  const [gymDoor, setGymDoor] = useState<{ id: string; start: string } | null>(null);
  // The people in this category (person.categoryIds, set from the person's
  // own card). Written since the person-pass; READ for the first time here.
  const [catPeople, setCatPeople] = useState<Person[]>([]);
  // UP-ATH-07 (2026-09-06): every person, not only this area's, because the
  // adult you would call in a crisis is not necessarily filed under Health.
  const [allPeople, setAllPeople] = useState<Person[]>([]);
  // Last mail contact per person id, derived from Gmail when connected.
  const [contact, setContact] = useState<Record<string, number | null>>({});
  // Sent-and-unanswered threads keyed by person id (waiting.ts derivation).
  const [waitingBy, setWaitingBy] = useState<Record<string, WaitingRow>>({});
  // Person id currently having a nudge drafted (disables the button).
  const [nudging, setNudging] = useState<string | null>(null);
  const [work, setWork] = useState<{ startMin: number; endMin: number } | null>(null);
  const [pushedWeek, setPushedWeek] = useState(0);
  const [sheet, setSheet] = useState<SheetState>({ kind: "closed" });
  const gymSvc = useGym();
  const metricsSvc = useMetrics();
  const [programs, setPrograms] = useState<Program[]>([]);
  // Active and archived: the Exercises count reads the same set the page does.
  const [libraryPrograms, setLibraryPrograms] = useState<Program[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [gymOpen, setGymOpen] = useState(!!autoOpenGym);
  // 2026-09-14: the coverage insight hands you Your Lifts directly, rather
  // than telling you which three screens to go through to find it.
  const [gymLibrary, setGymLibrary] = useState(false);
  // The approved Health design (2026-09-14): which of the three Health
  // views is up, and the three ways a finding walks into the gym.
  const [healthView, setHealthView] = useState<HealthView>("health");
  const [gymLift, setGymLift] = useState<LiftId | null>(null);
  const [gymHistory, setGymHistory] = useState<"lifts" | "sessions" | null>(null);
  const [gymWorkoutId, setGymWorkoutId] = useState<string | null>(null);
  // Sent here to fix its length: the editor, not the summary.
  const [gymWorkoutEdit, setGymWorkoutEdit] = useState(false);
  // Opened over this page from somewhere else (the coach's answer): its back goes there, not to Health.
  const [gymVia, setGymVia] = useState(false);
  // ALL DATA (2026-09-14, item 8): the filters and the scroll position live
  // here, so coming back from a record lands where he left.
  const [allDataFilter, setAllDataFilter] = useState<RecordFilter & { range: RangeKey | "all" }>(() => ({ category: "all", range: "30d", period: periodFor("30d", todayISO()), date: null, query: "" }));
  const allDataScroll = useRef(0);
  /** Log Something, from All Data (Health's first page holds its own). */
  const [logOpen, setLogOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState<{ period: Period; category: DataCategory | "all" } | null>(null);
  const [assignOpen, setAssignOpen] = useState<{ name: string; exerciseKey?: string; sets: number }[] | null>(null);
  // A muscle assignment saved from the sheet re-reads the map on the next render.
  const [muscleTick, setMuscleTick] = useState(0);
  // Which Weekly Volume row is showing its lifts. One at a time: the point is
  // to answer "where did this number come from", not to unfold the whole card.
  const [volumeOpen, setVolumeOpen] = useState<MuscleGroup | null>(null);
  useEffect(() => {
    if (!autoOpenGym) return;
    setGymOpen(true);
    // Training on the menu opens the gym over this page, so its back is the conversation, not Health, where he has not been (navOrigin's hub).
    if (nav.origin?.hub) setGymVia(true);
    onGymConsumed?.();
     
  }, [autoOpenGym, gymNonce]);
  useEffect(() => {
    if (!openWorkoutId) return;
    setGymWorkoutId(openWorkoutId);
    setGymWorkoutEdit(false);
    setGymVia(true);
    setGymOpen(true);
    onWorkoutConsumed?.();
  }, [openWorkoutId, workoutNonce]);
  // The Health hero's Start names the day; the gym walks into it (2026-09-02).
  const [gymStartDay, setGymStartDay] = useState<string | null>(null);
  // 2026-09-14: Have Less Time? on the hero hands the gym a budget with the day.
  const [gymStartBudget, setGymStartBudget] = useState<number | null>(null);
  // The Health card's Quick Log (Dave 2026-10-16): Same as Last Time, or Log a Past Workout.
  const [gymQuick, setGymQuick] = useState<"repeat" | "backdate" | null>(null);
  // D10-B/D11-C/D13-C: the metric strip and the insight cards, health-kind
  // pages only. Reloaded alongside the gym read (gymOpen dep) so a metric
  // logged from the strip and a set logged in the gym both show up fresh.
  const [metricDefs, setMetricDefs] = useState<MetricDef[]>([]);
  const [metricLogs, setMetricLogs] = useState<MetricLog[]>([]);
  const [metricSheet, setMetricSheet] = useState<{ kind: "log"; def: MetricDef; date?: string } | { kind: "add" } | null>(null);
  // A GOAL OPTION WHERE THE DATA IS (Dave 2026-09-12): a second, independent
  // sheet rather than a third `metricSheet` kind, mirroring how GymFlow keeps
  // `liftGoalSheetOpen` beside `liftDetailFor` -- the goal sheet opens FROM
  // the log sheet (see MetricLogSheet's onSetGoal) without closing it, the
  // same nested-sheet shape the gym already uses.
  const [metricGoalFor, setMetricGoalFor] = useState<MetricDef | null>(null);
  // S5-Q29 (2026-09-04): the four grafted Health loggers, health-kind pages
  // only, same read/reload shape as the metric strip just above.
  const healthSvc = useHealth();
  const profileSvc = useProfile();
  const [healthScreen, setHealthScreen] = useState<HealthLoggerKey | null>(null);
  // H-40 (Health Push C): the Health Settings page, opened from the doors card.
  const [healthSettingsOpen, setHealthSettingsOpen] = useState(false);
  // HMN-F-06 (2026-09-05), option A: the rest of the health module, behind
  // the More row. `healthMore` is the menu, `healthDeep` is the screen it
  // opened. Student only: this is the student-athlete track, and a Personal
  // or Business page has no use for The Third Practice or The Bag.
  const [template, setTemplate] = useState<TemplateKey | null>(null);
  // MEDICATION IS ITS OWN PAGE (Dave 2026-09-10: "medication related stuff
  // should all be its own page"). It was scattered: the dose logger sat in the
  // daily-log rows, while Refill Runway, The Med Window and Take This to the
  // Doctor sat three levels down under More > Medication. Four things about
  // one subject, in two different places, neither of which says "medication"
  // on the way in. One door now, and everything about it behind that door.
  const [medPage, setMedPage] = useState(false);
  const [healthDeep, setHealthDeep] = useState<HealthScreenKey | null>(null);
  // Part 3 wave 4: a screen opened from Health Settings comes back to it.
  const deepFromSettings = useRef(false);
  // 2026-09-14: the moment of the last discomfort tap, for its details.
  const lastDiscomfortAt = useRef<number | null>(null);
  // Full event rows (the `events` state above is the thin shape the week
  // receipt needs); the health candidates below are built from these.
  const [allEvents, setAllEvents] = useState<EventItem[]>([]);
  const [lightsOut, setLightsOut] = useState<(LightsOutEntry & { pending?: boolean })[]>([]);
  const [tookIt, setTookIt] = useState<(TookItEntry & { pending?: boolean })[]>([]);
  const [medDefs, setMedDefs] = useState<MedDefEntry[]>([]);
  const [meals, setMeals] = useState<(MealEntry & { pending?: boolean })[]>([]);
  const [checkins, setCheckins] = useState<(CheckInEntry & { pending?: boolean })[]>([]);
  // Health Push D: a write from the medication page or a toast's Undo bumps
  // this, so the health read below runs again without a screen changing.
  const [healthTick, setHealthTick] = useState(0);
  const bumpHealth = () => setHealthTick((t) => t + 1);
  const [callIt, setCallIt] = useState<CallItEntry[]>([]);
  const [pointAtIt, setPointAtIt] = useState<PointAtItEntry[]>([]);
  // UP-ATH-05 (2026-09-06): the dated Still There? summary, in flight from
  // Point at It to Say It to Someone. BRAIN-F-26's question (who does this
  // button actually reach) moved with it: the destination is a screen that
  // holds the athlete's own person, the share sheet, and the line for their
  // region, and hides the last of those when there is none to state, rather
  // than this page dialling a bare number from anywhere on earth.
  const [handOff, setHandOff] = useState<string | null>(null);
  // Full project list, unfiltered: goal reach is computed across ALL
  // projects (a goal tagged here can be filed anywhere).
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  // This Week's day groups start capped; See All opens the rest.
  const [weekOpen, setWeekOpen] = useState(false);
  // The Up Next head: the learned-day card's door lands on the tasks it
  // would line up.
  const upNextRef = useRef<HTMLDivElement>(null);
  // THE LEARNED DAY IS TUNABLE (Dave's pass-off, 2026-09-26), like every
  // other automation: a long-press on its card writes a rule in What JARVIS
  // Learned, read here the way Today reads its own.
  const rulesSvc = useOptionalRules();
  const [tunings, setTunings] = useState<Record<string, TuningChoice>>({});
  const [tuneTick, setTuneTick] = useState(0);
  useEffect(() => {
    if (!rulesSvc) return;
    let on = true;
    void rulesSvc.list().then((rules) => { if (on) setTunings(tuningsFrom(rules)); });
    return () => { on = false; };
  }, [rulesSvc, tuneTick]);
  const tune = async (name: string, choice: TuningChoice, evidence: string) => {
    if (!rulesSvc) return;
    const ok = await attemptWrite(async () => {
      const existing = (await rulesSvc.list()).find((r) => r.data.scope === tuningScope(name) && r.data.from === "frequency");
      if (existing) await rulesSvc.delete(existing.id);
      await rulesSvc.create("tuning", tuningScope(name), "frequency", choice, evidence);
    });
    if (!ok) return;
    setTuneTick((n) => n + 1);
    const label = AUTOMATION_LABEL[name] ?? name;
    showToast({
      message: choice === "never" ? `${label} · Off · Change It in Settings`
        : choice === "less" ? `${label} · Less Often · Change It in Settings`
        : `${label} · More Often · Change It in Settings`,
    });
  };
  const today = todayISO();

  const reload = useCallback(async () => {
    const [c, cs, tk, pj, gl, nt, ev, rt, ppl, prof] = await Promise.all([
      catsSvc.get(categoryId),
      catsSvc.list(),
      tasksSvc.listTasks(),
      projectsSvc.list(),
      goalsSvc.list(),
      notesSvc.listNotes(),
      schedule.listEvents(),
      routine.get(),
      peopleSvc.list(),
      profileSvc.get(),
    ]);
    // HMN-F-06: which template this account is on, for the More row's gate.
    setTemplate(prof?.template ?? "personal");
    setAllEvents(ev);
    setCat(c);
    setAllCats(cs);
    setAllTasks(tk);
    setOpen(
      // A tagged task belongs on this page too (2026-08-21): membership is
      // "carries this category in any position", not "has it as primary".
      tk.filter((t) => isIn(t.data, categoryId) && !t.data.done)
        .sort((a, b) => (a.data.due ?? "9999").localeCompare(b.data.due ?? "9999"))
        .slice(0, UP_NEXT_CAP),
    );
    setProjects(pj.filter((p) => p.data.category === categoryId && p.data.status !== "done"));
    setAllProjects(pj);
    setGoals(gl);
    const mineNotes = tk && nt ? nt.filter((n) => (n.data as unknown as NoteData).category === categoryId) : [];
    setNoteCount(mineNotes.length);
    setNotes(mineNotes.slice(0, NOTES_CAP).map((n) => ({ id: n.id, title: displayTitle(n.data as unknown as NoteData) })));
    setEvents(ev.map((e) => ({ date: e.data.date, start: e.data.start, category: e.data.category })));
    const nowIso = todayISO();
    // Coming Up walks the next days through occursOn (brain/comingUp.ts), so
    // a weekly practice or a standing meeting shows its NEXT date instead of
    // being dropped for having an anchor date in the past.
    setUpcoming(comingUpFor(ev, categoryId, nowIso));
    const door = gymDoorOn(ev, nowIso);
    setGymDoor(door ? { id: door.id, start: door.data.start } : null);
    setCatPeople(ppl.filter((p) => (p.data.categoryIds ?? []).includes(categoryId)));
    setAllPeople(ppl);
    // Pushed-forward count for the week (2026-08-10): the receipt told half
    // the story (what got done); this is the honest other half, read from the
    // same local event log the pushes already write to.
    const weekAgo = Date.now() - 7 * 86400000;
    setPushedWeek(eventLog.all().filter((e) => e.type === "task.pushed" && e.ts >= weekAgo && e.props?.category === categoryId).length);
    setWork(rt ? { startMin: rt.workStartMin, endMin: rt.workEndMin } : null);
  }, [catsSvc, tasksSvc, projectsSvc, goalsSvc, notesSvc, schedule, routine, peopleSvc, profileSvc, categoryId]);

  useEffect(() => { void reload(); }, [reload]);

  // Training lives behind the health kind (gym track, 2026-08-04).
  useEffect(() => {
    let on = true;
    gymSvc.listPrograms().then((p) => { if (on) setPrograms(p); }).catch(() => {});
    gymSvc.listPrograms(true).then((p) => { if (on) setLibraryPrograms(p); }).catch(() => {});
    // The page reads the gym, it does not open it: last session, the week's
    // dots, a fresh PR and a climber all come from the workout list.
    gymSvc.listWorkouts().then((w) => { if (on) setWorkouts(w); }).catch(() => {});
    return () => { on = false; };
  }, [gymSvc, gymOpen]);

  // D10-B: the metric strip's own read, alongside the gym read (same
  // gymOpen dep) so a set logged in the gym and a metric logged from the
  // strip both show up fresh without a second trigger to track.
  useEffect(() => {
    let on = true;
    metricsSvc.listDefs().then((d) => { if (on) setMetricDefs(d); }).catch(() => {});
    metricsSvc.listLogs().then((l) => { if (on) setMetricLogs(l); }).catch(() => {});
    return () => { on = false; };
  }, [metricsSvc, gymOpen]);

  // S5-Q29: reloaded on the same healthScreen-closes dep gymOpen's read uses,
  // so a tap logged from any of the four screens shows up fresh the moment
  // its screen closes, with no separate trigger to track.
  useEffect(() => {
    let on = true;
    healthSvc.listLightsOut().then((l) => { if (on) setLightsOut(l); }).catch(() => {});
    healthSvc.listTookIt().then((l) => { if (on) setTookIt(l); }).catch(() => {});
    healthSvc.listCallIt().then((l) => { if (on) setCallIt(l); }).catch(() => {});
    healthSvc.listPointAtIt().then((l) => { if (on) setPointAtIt(l); }).catch(() => {});
    healthSvc.listMedDefs().then((l) => { if (on) setMedDefs(l); }).catch(() => {});
    healthSvc.listMeal().then((l) => { if (on) setMeals(l); }).catch(() => {});
    healthSvc.listCheckIn().then((l) => { if (on) setCheckins(l); }).catch(() => {});
    return () => { on = false; };
  }, [healthSvc, healthScreen, healthTick]);

  // A WRITE THAT FAILS SAYS SO (Dave 2026-09-02, "the metrics page literally
  // doesn't work"). For weeks every switch on Add a Metric threw at the
  // database (the entity types were never registered, migration 0029) and
  // the sheet swallowed it, so a dead button was all he could see. Same
  // rule the Routine save learned on 2026-07-30: try, catch, toast.
  // EVERY HEALTH WRITE REPORTS ITS FAILURE (states sweep, 2026-09-20).
  // Seventeen health writes on this screen ran as `void healthSvc.x().then(
  // bumpHealth)`: `void` discards the promise, so a rejection went nowhere.
  // Fourteen of them were UNDO handlers, which is the worst place for it --
  // the toast says Undo, the tap does nothing, and the app says nothing
  // either. Two sites already carried `.catch(WRITE_FAILED_MESSAGE)` and
  // fifteen did not, which is the same drift the toast sweep found the same
  // day: a convention followed most of the time behaves like a coin toss.
  // Shaped like metricWrite below, which has had this right all along.
  const healthWrite = (write: () => Promise<unknown>, then?: () => void) => {
    void write()
      .then(() => { bumpHealth(); then?.(); })
      .catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE }));
  };

  const metricWrite = async (write: () => Promise<unknown>, then?: () => void) => {
    try {
      await write();
      then?.();
      await reloadMetrics();
    } catch (e) {
      showToast({ error: true, message: "Couldn't Save That Metric · Check Your Connection" });
    }
  };
  const reloadMetrics = async () => {
    const [d, l] = await Promise.all([metricsSvc.listDefs(), metricsSvc.listLogs()]);
    setMetricDefs(d);
    setMetricLogs(l);
  };
  // H-43 (Health Push C, 2026-09-12): the Water shortcut is a metric preset
  // seeded the first time the shortcut is turned on (a count of glasses), or
  // un-hidden when he had hidden it. Its tile is a +1 with Undo.
  const ensureWater = async () => {
    const existing = metricDefs.find((d) => d.data.presetKey === "water");
    if (existing) { if (existing.data.hidden) await metricWrite(() => metricsSvc.updateDef(existing.id, { hidden: false })); return; }
    await metricWrite(() => metricsSvc.createDef(newMetricDefData("Water", "number", "glasses", "water", today, metricDefs.length)));
  };
  // 2026-09-14: last night's hours from the Sleep screen go to his Sleep
  // metric (the library's own preset), seeded or un-hidden on first use.
  const logSleepHours = async (hours: number, night: string) => {
    let def = metricDefs.find((d) => d.data.presetKey === "sleep") ?? null;
    if (def?.data.hidden) await metricWrite(() => metricsSvc.updateDef(def!.id, { hidden: false }));
    if (!def) {
      await metricWrite(() => metricsSvc.createDef(newMetricDefData("Sleep", "number", "hrs", "sleep", today, metricDefs.length)));
      def = (await metricsSvc.listDefs()).find((d) => d.data.presetKey === "sleep") ?? null;
    }
    if (!def) return;
    const id = def.id;
    await metricWrite(() => metricsSvc.logMetric(id, night, { value: hours }), () => showToast({ message: lineCase(`${hoursLabel(hours)} logged`) }));
  };
  const sleepDefForRecent = metricDefs.find((d) => d.data.presetKey === "sleep" && !d.data.hidden) ?? null;
  const recentSleep = sleepDefForRecent
    ? metricLogs.filter((l) => l.data.metricId === sleepDefForRecent.id && l.data.value != null).sort((a, b) => b.data.date.localeCompare(a.data.date)).slice(0, 5).map((l) => ({ date: l.data.date, hours: l.data.value! }))
    : [];
  const ensureWaterDef = async (): Promise<MetricDef | null> => {
    await ensureWater();
    const defs = await metricsSvc.listDefs();
    return defs.find((d) => d.data.presetKey === "water" && !d.data.hidden) ?? null;
  };
  const waterPlus = async (def: MetricDef, n: number) => {
    const unit = def.data.unit ?? "glasses";
    await metricWrite(() => metricsSvc.logMetric(def.id, today, { value: n + 1 }), () => {
      showToast({
        message: lineCase(`${n + 1} ${n === 0 && unit === "glasses" ? "glass" : unit} today`),
        actionLabel: "Undo",
        onAction: () => void metricWrite(async () => {
          if (n > 0) { await metricsSvc.logMetric(def.id, today, { value: n }); return; }
          const mine = (await metricsSvc.listLogs()).find((l) => l.data.metricId === def.id && l.data.date === today);
          if (mine) await metricsSvc.removeLog(mine.id);
        }),
      });
    });
  };

  // Last contact (2026-08-10): one cached Gmail lookup per person with an
  // email. Silent degrade: no Google session or no email means the subline
  // simply is not there, never an error and never a spinner.
  useEffect(() => {
    const api = google?.api();
    if (!api || catPeople.length === 0) return;
    let on = true;
    (async () => {
      const now = Date.now();
      for (const p of catPeople.slice(0, 15)) {
        const email = p.data.email;
        if (!email) continue;
        const ms = await lastContactFor(api, email, now);
        if (!on) return;
        setContact((prev) => ({ ...prev, [p.id]: ms }));
      }
      // Waiting On, scoped to these people: emails the user sent them that
      // never got a reply. One derivation call, matched by address.
      try {
        const rows = await findWaiting(api, now, 15);
        if (!on) return;
        const byId: Record<string, WaitingRow> = {};
        for (const p of catPeople) {
          const e = p.data.email?.trim().toLowerCase();
          if (!e) continue;
          const row = rows.find((r) => r.toEmail.toLowerCase() === e);
          if (row) byId[p.id] = row;
        }
        setWaitingBy(byId);
      } catch { /* silent: the section just shows less */ }
    })();
    return () => { on = false; };
  }, [google, catPeople]);

  // One-tap nudge (2026-08-10): drafts a short message in the user's voice
  // (follow-up when they owe a reply, check-in when things just went quiet)
  // and opens the mail app with it, via mailto. Nothing sends without the
  // user hitting send in their own mail app. AI unavailable = a blank
  // compose, still useful, never an error.
  const ai = useAI();
  const gatherCtx = useOptionalAIContext();
  const nudge = async (p: Person) => {
    const email = p.data.email;
    if (!email || nudging) return;
    setNudging(p.id);
    try {
      const wrow = waitingBy[p.id];
      let body = "";
      if (ai.available) {
        // A contact in a private area asks first, each time; his Cancel opens nothing (fine:96; ai/sendOnce.ts).
        if (!(await sendThisOnce(p.data))) return;
        const voice = await gatherCtx().then((c) => (c ? voiceToText(c, { channel: "email" }) : "")).catch(() => "");
        const prompt = wrow
          ? nudgePrompt(wrow, voice)
          : checkinPrompt(p.data.name, contact[p.id] != null && mayRead(getAIReads(), "email") ? agoLabel(contact[p.id]!, Date.now()) : "a while ago", voice);
        body = noDashes((await ai.complete([{ role: "user", content: prompt.user }], prompt.system, { tier: "write", reads: wrow ? ["email"] : [] })).trim());
      }
      const subject = wrow ? "Re: " + wrow.subject : "";
      const q = [
        subject ? "subject=" + encodeURIComponent(subject) : "",
        body ? "body=" + encodeURIComponent(body) : "",
      ].filter(Boolean).join("&");
      window.location.href = "mailto:" + email + (q ? "?" + q : "");
    } catch {
      window.location.href = "mailto:" + email;
    } finally {
      setNudging(null);
    }
  };

  // The gym block's Start and the paused banner's Wake Up, shared by each
  // pill and the row that holds it.
  const startGymFromBlock = () => { setGymStartDay(null); setGymOpen(true); };
  const wakeUp = async () => {
    const ok = await attemptWrite(() => catsSvc.update(categoryId, { season: undefined }));
    if (!ok) return;
    onChanged?.();
    await reload();
  };

  // CONTEXT PROMPTS (push D): the reminders that asked to be shown when
  // this area opens, cooled down and never a gate. Written back to the
  // trigger on Continue Anyway or Snooze, and dropped from the list at once.
  const prompts = promptsDue(allTasks, { areaId: categoryId }, today, Date.now());
  const writePrompt = async (id: string, next: (ct: ContextTriggerConfig, nowMs: number) => ContextTriggerConfig) => {
    const t = allTasks.find((x) => x.id === id);
    const ct = t?.data.reminder?.contextTrigger;
    if (!t || !ct) return;
    const written = next(ct, Date.now());
    setAllTasks((prev) => prev.map((x) => (x.id === id && x.data.reminder ? { ...x, data: { ...x.data, reminder: { ...x.data.reminder, contextTrigger: written } } } : x)));
    await attemptWrite(() => tasksSvc.markPromptShown(id, written));
  };
  const doorFor = (link: LinkedItem | undefined): ((l: LinkedItem) => void) | undefined => {
    if (!link) return undefined;
    if (link.type === "task" && onOpenTask) return (l) => onOpenTask(l.id);
    if (link.type === "note" && onOpenNote) return (l) => onOpenNote(l.id);
    if (link.type === "contact" && onOpenPerson) return (l) => onOpenPerson(l.id);
    return undefined;
  };

  if (!cat) return <div className="screen" />;
  // reload() on the way back out, not just gymOpen's own workouts/programs
  // effect: a lift/training goal set from inside the gym (D12-A/C) writes
  // straight to GoalService, bypassing this page's own goals state, so
  // without this the new goal is invisible under Goals Here until some
  // OTHER trigger happens to reload the page.
  // B5 (2026-09-04): a session started from here never carried the calendar
  // gym block's event id, so finishing it had nothing to stamp -- the block
  // sat offering Start on a session already logged, open to a double entry.
  // BRAIN-F-07 (2026-09-05): the door is gymDoor, the block marked `gym`,
  // not "whatever this page had first on today's list".
  // WORKOUT LOGGING BELONGS WITH THE WORKOUT (Dave 2026-09-10: "how hard it
  // was, where it hurts, anything related to an actual workout should go where
  // people are logging their workout data. It makes no sense for someone to
  // open up a workout, log it in one section, and then log the intensity of it
  // on the home page. That's not it").
  //
  // Both screens are still THESE screens -- same HealthService, same records,
  // same Back On Track handling -- they are simply reached from the gym now.
  // Which means the gym's own return has to move BELOW them: it used to be the
  // first return in this function, so a health screen opened from inside the
  // gym could never render. It sits after them now, and closing one lands back
  // in the gym because gymOpen is still true. (See the block below.)
  // S5-Q29: the four grafted Health screens, unmodified from the dormant
  // module -- they were always presentational (props in, callbacks out),
  // never wired to a store of their own. onBack just closes the screen;
  // the effect above already refetches everything on that same dep.
  // UP-ATH-22 (2026-09-06): BACK ON TRACK reaches the grafted loggers too.
  // healthComebackMessage has existed and been tested since the module
  // shipped, and only HealthFlow's own copies of these screens called it, so
  // the four loggers actually reachable from this page said nothing when
  // somebody came back after a fortnight away. Read BEFORE the tap lands, the
  // same ordering TodayFlow.onToggleTask uses for tasks, so the gap being
  // judged is the real one rather than one this tap has already closed. The
  // helper itself refuses to say anything about what was skipped: it names
  // the run that came before, never the days that were not logged.
  // Health Push D: returns the line rather than toasting it, because the
  // loggers raise a receipt with Undo a beat later and toast.ts keeps one
  // toast; the receipt carries the comeback line when there is one.
  const celebrateHealthLog = (marksBefore: { at: number }[]): string | null => healthComebackMessage(marksBefore, today);
  const healthReceipt = (cheer: string | null, said: string, undo: () => void) =>
    showToast({ message: cheer ?? said, actionLabel: "Undo", onAction: undo });
  // Health Push D (H-38): the medication page's dose logger. The Took It
  // screen below spells the same three steps out inline, in the order the
  // comeback law reads them (celebrate, then write).
  const logDose = (med?: MedDefEntry) => {
    const cheer = celebrateHealthLog(tookIt.map((e) => ({ at: e.data.at })));
    const d = healthSvc.logTookIt(undefined, undefined, med ? { medId: med.id, amount: med.data.amount } : undefined);
    healthReceipt(cheer, doseToast(med?.data.amount), () => { healthWrite(() => healthSvc.removeTookIt(d.at)); });
    bumpHealth();
  };
  if (healthScreen === "lightsOut") {
    return (
      <LightsOutScreen
        last={lightsOut[lightsOut.length - 1] ?? null}
        // Health Push D (H-41): Undo on the receipt, Edit Time on the last row.
        onLog={() => {
          const cheer = celebrateHealthLog(lightsOut.map((e) => ({ at: e.data.at })));
          const d = healthSvc.logLightsOut();
          healthReceipt(cheer, "Bedtime Logged", () => { healthWrite(() => healthSvc.removeLightsOut(d.at)); });
          bumpHealth();
        }}
        onEditTime={(id, at) => { healthWrite(() => healthSvc.updateLightsOut(id, at)); }}
        onLogSleep={(hours, night) => void logSleepHours(hours, night)}
        recentSleep={recentSleep}
        onBack={() => setHealthScreen(null)}
      />
    );
  }
  if (healthScreen === "tookIt") {
    return (
      <TookItScreen
        doses={doseRows(tookIt, medDefs)}
        meds={medDefs}
        onLog={(med, at) => {
          const cheer = celebrateHealthLog(tookIt.map((e) => ({ at: e.data.at })));
          const d = healthSvc.logTookIt(at, undefined, med ? { medId: med.id, amount: med.data.amount } : undefined);
          healthReceipt(cheer, doseToast(med?.data.amount), () => { healthWrite(() => healthSvc.removeTookIt(d.at)); });
          bumpHealth();
        }}
        onUndo={(row) => { healthWrite(() => healthSvc.removeTookIt(row.at)); }}
        onBack={() => setHealthScreen(null)}
      />
    );
  }
  if (healthScreen === "meal") {
    return (
      <MealScreen
        today={meals.filter((m) => localDayParts(m.data.at).day === today)}
        recent={[...new Set([...meals].sort((a, b) => b.data.at - a.data.at).map((m) => m.data.text))]}
        onLog={(text, at) => {
          const d = healthSvc.logMeal(text, at);
          showToast({ message: "Meal Logged", actionLabel: "Undo", onAction: () => { healthWrite(() => healthSvc.removeMeal(d.at)); } });
          bumpHealth();
        }}
        onUndo={(m) => { healthWrite(() => healthSvc.removeMeal(m.data.at)); }}
        onBack={() => setHealthScreen(null)}
      />
    );
  }
  if (healthScreen === "checkin") {
    return (
      <CheckInScreen
        today={checkins.filter((c) => localDayParts(c.data.at).day === today)}
        onLog={(d) => {
          const w = healthSvc.logCheckIn(d);
          showToast({ message: "Check In Saved", actionLabel: "Undo", onAction: () => { healthWrite(() => healthSvc.removeCheckIn(w.at)); } });
          bumpHealth();
        }}
        onUndo={(c) => { healthWrite(() => healthSvc.removeCheckIn(c.data.at)); }}
        onBack={() => setHealthScreen(null)}
      />
    );
  }
  if (healthScreen === "callIt") {
    return (
      <CallItScreen
        history={callIt.map((e) => ({ at: e.data.at, rpe: e.data.rpe, durationMin: e.data.durationMin }))}
        // ZERO CONFIRMATIONS, UNDO INSTEAD (the Logging Standard, rule 5, 2026-10-17): the one tap is final and the
        // receipt is the way back, the same receipt HealthFlow raises for this screen. The screen is a page, not a
        // sheet, so the toast dock is in view when it fires.
        onLog={(rpe) => {
          const cheer = celebrateHealthLog(callIt.map((e) => ({ at: e.data.at })));
          const d = healthSvc.logCallIt({ rpe });
          healthReceipt(cheer, "Effort Logged", () => { healthWrite(() => healthSvc.removeCallIt(d.at)); });
          bumpHealth();
        }}
        onBack={() => setHealthScreen(null)}
      />
    );
  }
  if (healthScreen === "pointAtIt") {
    const patterns = stillThere(pointAtIt);
    const summaries = patterns.map((p) => stillThereSummary(pointAtIt, p));
    return (
      <PointAtItScreen
        patterns={patterns}
        // UP-ATH-05 (2026-09-06): this page showed the pattern's count and
        // withheld the dates behind it, then handed the button a bare tel:
        // link, so the one action on the screen placed a call with no summary
        // in it. The dates are on the screen, and they travel with the tap.
        summaries={summaries}
        // The tap is final and its receipt carries Undo (rule 5), the same receipt every other logger here raises.
        onLog={(x, y, side, region) => {
          const d = healthSvc.logPointAtIt({ x, y, side, ...(region ? { region } : {}) });
          lastDiscomfortAt.current = d.at;
          healthReceipt(null, "Spot Logged", () => { healthWrite(() => healthSvc.removePointAtIt(d.at)); });
          bumpHealth();
        }}
        onDetail={(detail) => { const at = lastDiscomfortAt.current; if (at != null) healthWrite(() => healthSvc.updatePointAtIt(at, detail)); }}
        onHandToSomeone={() => {
          setHandOff(stillThereMessage(patterns, summaries));
          setHealthScreen(null);
          setHealthDeep("sayItToSomeone");
        }}
        onBack={() => setHealthScreen(null)}
      />
    );
  }
  if (gymOpen) {
    return (
      <GymFlow
        backLabel={gymVia && nav.origin ? (nav.origin.key === "chat" ? "Conversation" : nav.origin.label) : cat?.data.name ?? "Health"}
        areaId={categoryId}
        startLibrary={gymLibrary}
        startLift={gymLift ?? undefined}
        startHistory={gymHistory ?? undefined}
        key={gymWorkoutId ?? "gym"}
        startWorkoutId={gymWorkoutId ?? undefined}
        startWorkoutEdit={gymWorkoutEdit}
        startDayId={gymStartDay ?? undefined}
        startBudgetMin={gymStartBudget ?? undefined}
        startSameAsLast={gymQuick === "repeat"}
        startBackdate={gymQuick === "backdate"}
        startDoorEventId={gymDoor?.id}
        // The two workout-shaped loggers, offered where the workout is: on the
        // receipt the moment it is finished, and on any logged session opened
        // from Recent or History ("if somebody wants to rate their workout or
        // describe what it was like they can go back to that day, log into the
        // history and put it there").
        onRateSession={() => setHealthScreen("callIt")}
        onLogSoreSpot={() => setHealthScreen("pointAtIt")}
        onBack={() => { setGymOpen(false); setGymLibrary(false); setGymLift(null); setGymHistory(null); setGymWorkoutId(null); setGymWorkoutEdit(false); setGymVia(false); setGymStartDay(null); setGymStartBudget(null); setGymQuick(null); void reload(); if (gymVia) nav.back(); }}
      />
    );
  }
  const kind = effectiveKind(cat.data);
  const isOrg = kind === "org";
  const paused = isOrg && cat.data.season === "paused";

  // HMN-F-06 (2026-09-05), fork option A. The health module shipped 21
  // screens. S5-Q29 grafted four loggers onto this page; the other seventeen
  // were written, tested, and had no path into the app at all. Fourteen open
  // from here now, behind one More row, on the Student template only: this
  // is the student-athlete track, and a Personal or Business page has no use
  // for The Third Practice or The Bag.
  //
  // Every candidate below is real calendar data, never a stand-in. Three
  // screens stay dormant for reasons this page cannot argue away:
  //   Ate Before   asks about "today's practice or game", and nothing marks
  //                an event as either. That question IS the whole screen.
  //   The Age Rule states facts about an athlete's hours for their age, and
  //                nothing stores an age or a season length. Its defaults
  //                (15 years, 9 months) would be invented facts about a person.
  //   Season Feed  commits a whole season off an extraction, and its receipt
  //                announces the events before anything writes them
  //                (HMN-F-22). It waits for that.
  // Only the health page asks any of this, and this component renders on
  // every area, so the calendar walk below is gated rather than run and
  // thrown away.
  const healthOn = kind === "health";
  const DEFAULT_EVENT_MIN = 60; // ScheduleFlow's own length when it makes one
  const endOf = (e: EventItem) => e.data.end ?? addMinutes(e.data.start, DEFAULT_EVENT_MIN);
  const msOf = (date: string, hhmm: string) => new Date(date + "T" + hhmm + ":00").getTime();
  // An ORG area IS a team or a program: that is what the kind means, so the
  // org is that area's name. Read from the kind, never from what it is called.
  const orgName = new Map(allCats.filter((c) => effectiveKind(c.data) === "org").map((c) => [c.id, c.data.name] as const));
  // Through eventsForDate, so a weekly practice anchored months ago counts on
  // the day it actually happens rather than only on its anchor date.
  const dayEvents = (date: string) => eventsForDate(allEvents, date);
  const healthWeek = healthOn ? Array.from({ length: 7 }, (_, i) => addDays(today, i)) : [];
  const sportSessions: SportSession[] = healthWeek.flatMap((date) =>
    dayEvents(date)
      .filter((e) => orgName.has(e.data.category))
      .map((e) => ({
        date,
        org: orgName.get(e.data.category)!,
        title: e.data.title,
        durationMin: Math.max(0, Math.round((msOf(date, endOf(e)) - msOf(date, e.data.start)) / 60000)),
      })),
  );
  const tomorrow = addDays(today, 1);
  const tomorrowEvents = healthOn ? dayEvents(tomorrow) : [];
  const nightBeforeCommitments: FixedCommitment[] = tomorrowEvents
    .map((e) => ({ title: e.data.title, at: msOf(tomorrow, e.data.start) }));
  const eatingWindowBlocks: DayBlock[] = tomorrowEvents
    .map((e) => ({ title: e.data.title, start: msOf(tomorrow, e.data.start), end: msOf(tomorrow, endOf(e)) }));
  const sessionStarts: SessionStartCandidate[] = (healthOn ? dayEvents(today) : [])
    .filter((e) => orgName.has(e.data.category))
    .map((e) => ({ date: today, at: msOf(today, e.data.start), title: e.data.title }));
  // The Bag binds a checklist to ONE event: the next session on the calendar.
  // No session, no row, because a checklist bound to nothing packs nothing.
  const bagSource = healthWeek
    .flatMap((d) => dayEvents(d).filter((e) => orgName.has(e.data.category)).map((e) => ({ e, date: d })))[0];
  const bagEvent = bagSource ? { eventId: bagSource.e.id, eventTitle: bagSource.e.data.title, date: bagSource.date } : undefined;
  // An offer taken on a health screen lands where everything else this page
  // makes lands: a task on this area's list. The answer travels back so the
  // screen's receipt waits for the write instead of announcing on the tap.
  const landHealthTask = async (line: string): Promise<boolean> => {
    const ok = await attemptWrite(() => tasksSvc.createTask(line, { category: categoryId, source: healthSource() }));
    if (ok) await reload();
    return ok;
  };
  // UP-ATH-10 (2026-09-06): the offers make the thing they name. Every health
  // screen ends in an offer (rail 6) and HMN-F-06 made all five of them land
  // as the same untimed task, so "Add Wind Down" produced a row on a list
  // instead of an hour the planner will not fill, and "Place a Rest Block"
  // produced one instead of a day on the calendar. Each kind writes through
  // the primitive that already exists for it, carries provenance so the row
  // can say where it came from, and offers an Undo through the same delete
  // path the rest of the app uses. The receipt still waits for the write:
  // attemptWrite answers, and HealthFlow's `take` only toasts on true.
  const applyHealthOffer = async (offer: HealthOffer): Promise<false | { undo: () => void }> => {
    if (offer.kind === "task") {
      let id: string | null = null;
      const ok = await attemptWrite(async () => { id = await tasksSvc.createTask(offer.line, { category: categoryId, source: healthSource() }); });
      if (!ok) return false;
      await reload();
      return { undo: () => void (async () => { if (id) await attemptWrite(() => tasksSvc.deleteTask(id!)); await reload(); })() };
    }

    if (offer.kind === "reminder") {
      const at = new Date(offer.at);
      const time = String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0");
      let id: string | null = null;
      const ok = await attemptWrite(async () => {
        id = await tasksSvc.createTask(offer.line, {
          category: categoryId,
          due: localDayOf(at),
          reminder: { time, days: [at.getDay()] },
          source: healthSource(),
        });
      });
      if (!ok) return false;
      await reload();
      return { undo: () => void (async () => { if (id) await attemptWrite(() => tasksSvc.deleteTask(id!)); await reload(); })() };
    }

    if (offer.kind === "windDown") {
      // A protected block, on the one weekday this wind-down is for. The
      // routine is a weekly shape, so a block lands on the day the offer is
      // about and no others: turning one night's offer into every night's
      // rule would be the app deciding how somebody lives.
      const at = new Date(offer.at);
      const startMin = at.getHours() * 60 + at.getMinutes();
      const rt = await routine.get();
      const before = rt.protectedBlocks ?? [];
      const block = {
        id: pbId(),
        label: "Wind Down",
        startMin,
        endMin: Math.min(24 * 60 - 1, startMin + WIND_DOWN_MIN),
        days: [at.getDay()],
        kind: "other" as const,
        mode: "protects" as const,
      };
      const ok = await attemptWrite(() => routine.save({ protectedBlocks: [...before, block] }));
      if (!ok) return false;
      await reload();
      return { undo: () => void (async () => { await attemptWrite(() => routine.save({ protectedBlocks: before })); await reload(); })() };
    }

    // The two calendar kinds. A rest day anchors at the athlete's own wake
    // time rather than a number this page made up; a protected gap sits in
    // the real hole between the day's own commitments, and there is nothing
    // honest to place when the day has no hole, so that falls back to a task.
    const rt = await routine.get();
    const wake = rt.wakeMin;
    let start = String(Math.floor(wake / 60)).padStart(2, "0") + ":" + String(wake % 60).padStart(2, "0");
    let end: string | undefined;
    let title = offer.line;
    if (offer.kind === "protectGap") {
      const onDay = dayEvents(offer.date)
        .map((e) => ({ s: e.data.start, e: endOf(e) }))
        .sort((a, b) => a.s.localeCompare(b.s));
      const hole = onDay.slice(0, -1).map((x, i) => ({ from: x.e, to: onDay[i + 1]!.s })).find((g) => g.to > g.from);
      if (!hole) return applyHealthOffer({ kind: "task", line: offer.line });
      start = hole.from;
      end = hole.to;
      title = "Protected Gap";
    }
    let id: string | null = null;
    const ok = await attemptWrite(async () => {
      id = await schedule.createEvent(title, {
        date: offer.date,
        start,
        ...(end ? { end } : {}),
        category: categoryId,
        source: healthSource(),
      });
    });
    if (!ok) return false;
    await reload();
    return { undo: () => void (async () => { if (id) await attemptWrite(() => schedule.deleteEvent(id!)); await reload(); })() };
  };
  // UP-ATH-01 (2026-09-06): `everyone` marks the rows that are about a person
  // and their own medication, which is not a student-athlete question: an
  // adult on a monthly script has exactly the same use for a dose runway, a
  // med window and a dated log to hand a prescriber. HMN-F-06 gated the whole
  // menu on the Student template, which meant a Personal account (the default,
  // and the one this app is used on today) could not open a single one of the
  // fourteen screens. The rest stay Student: The Share Line and What They See
  // are about what crosses to a parent, The Bag and The Third Practice are
  // about a season, and neither question exists on a Personal page.
  type HealthMoreRow = { group: string; key: HealthScreenKey; label: string; sub: string; everyone?: boolean };
  const healthMoreRows: HealthMoreRow[] = ([
    { group: "Sharing", key: "share", label: "The Share Line", sub: "What Crosses to a Parent, One Switch at a Time" },
    { group: "Sharing", key: "whatTheySee", label: "What They See", sub: "The Same List, from Their Side" },
    { group: "Sharing", key: "sayItToSomeone", label: "Say It to Someone", sub: "The Adult Point at It Hands To", everyone: true },
    { group: "Medication", key: "refillRunway", label: "Refill Runway", sub: "Doses Left in This Fill", everyone: true },
    { group: "Medication", key: "medWindow", label: "The Med Window", sub: "Dose, Food, Session Start, Lights Out, by Day", everyone: true },
    { group: "Medication", key: "doctorReport", label: "Take This to the Doctor", sub: "The Last Few Weeks on One Page", everyone: true },
    { group: "Tomorrow", key: "nightBefore", label: "The Night Before", sub: "A Wind-Down Before Tomorrow's First Fixed Thing" },
    { group: "Tomorrow", key: "eatingWindows", label: "Eating Windows", sub: "Where Tomorrow Leaves No Room" },
    ...(bagEvent ? [{ group: "Tomorrow", key: "theBag" as HealthScreenKey, label: "The Bag", sub: bagEvent.eventTitle }] : []),
    { group: "The Week", key: "thirdPractice", label: "The Third Practice", sub: "Days That Carry Two Teams" },
    { group: "The Week", key: "weekShape", label: "Week Shape", sub: "Workouts and Hours, Day by Day" },
    { group: "The Week", key: "twoDaysOff", label: "Two Days Off", sub: "Where a Rest Day Fits" },
    { group: "Keeping", key: "locker", label: "The Locker", sub: "Forms and the Dates They Run Out" },
    { group: "Keeping", key: "handoff", label: "The Handoff", sub: "What the Next Adult Needs to Know" },
  ] as HealthMoreRow[]).filter((r) => template === "student" || r.everyone === true);

  // 2026-09-14 (the reference's Reminders): one workout reminder, a reminder
  // task named Workout and filed to this area, every day at the time chosen.
  // Every copy, not the first (2026-10-17): a second Workout reminder that slipped in (a replayed create) was never removed,
  // so Health drew "Workout 5:30 PM" twice for good. Setting the time replaces them all with one.
  const workoutReminderTasks = allTasks.filter((t) => t.data.category === categoryId && !!t.data.reminder && t.data.text === "Workout" && !t.data.done);
  const workoutReminderTask = workoutReminderTasks[0] ?? null;
  const setWorkoutReminder = async (time: string | null) => {
    const ok = await attemptWrite(async () => {
      for (const t of workoutReminderTasks) await tasksSvc.deleteTask(t.id);
      if (!time) return;
      await tasksSvc.createReminder("Workout", { time, ...(workoutReminderTask?.data.reminder?.doneCount ? { doneCount: workoutReminderTask.data.reminder.doneCount } : {}) }, categoryId);
    });
    if (ok) await reload();
  };
  if (healthSettingsOpen) {
    // Part 3 wave 4 (Dave 15a): the Student template's other screens open
    // from here now; the page's More door is gone.
    return (
      <HealthSettingsPage
        onBack={() => setHealthSettingsOpen(false)}
        onEnableWater={() => void ensureWater()}
        workoutReminder={workoutReminderTask ? { time: workoutReminderTask.data.reminder!.time } : null}
        onWorkoutReminder={(time) => void setWorkoutReminder(time)}
        doors={healthMoreRows.filter((r) => r.group !== "Medication").map((r) => ({ key: r.key, group: r.group, label: r.label, sub: r.sub }))}
        onOpenDoor={(key) => { setHealthSettingsOpen(false); deepFromSettings.current = true; setHealthDeep(key as HealthScreenKey); }}
      />
    );
  }

  if (healthDeep) {
    return (
      <HealthFlow
        service={healthSvc}
        initialScreen={healthDeep}
        backLabel={deepFromSettings.current ? "Health Settings" : (cat?.data.name ?? "Health")}
        initialHandOff={handOff ?? undefined}
        onExit={() => { setHealthDeep(null); setHandOff(null); if (deepFromSettings.current) { deepFromSettings.current = false; setHealthSettingsOpen(true); } void reload(); }}
        sportSessions={sportSessions}
        weekDates={healthWeek}
        nightBeforeCommitments={nightBeforeCommitments}
        eatingWindowBlocks={eatingWindowBlocks}
        sessionStarts={sessionStarts}
        bagEvent={bagEvent}
        onOffer={applyHealthOffer}
        onLandParentTask={landHealthTask}
        // Health Push D (H-49): the Refill Runway's receipt names the list.
        parentList={template === "student"}
        // UP-ATH-07 (2026-09-06): Say It to Someone picks from the people
        // this account already keeps, so the number that has to work in a
        // crisis is the one Contacts enrichment keeps fresh rather than a
        // second copy typed into a box. Everyone with a number, not just
        // this area's people: the adult you would call is not necessarily
        // filed under Health.
        people={allPeople.filter((p) => p.data.phone?.trim()).map((p) => ({ id: p.id, name: p.data.name, phone: p.data.phone!.trim() }))}
      />
    );
  }
  if (medPage) {
    const last = tookIt[tookIt.length - 1];
    const lastWord = last ? (() => { const p = agoPhrase(localDayParts(last.data.at).day, today); return p.charAt(0).toUpperCase() + p.slice(1); })() : null;
    // Health Push D (H-38): the page is its own screen now, with the meds by
    // name, Took It on each, the timeline with Undo, and the Keeping Track
    // doors. A write that fails says so (Dave 2026-09-02).
    const medWrite = (write: () => Promise<unknown>) => { write().then(bumpHealth).catch(() => showToast({ error: true, message: WRITE_FAILED_MESSAGE })); };
    return (
      <MedicationScreen
        title={cat.data.name}
        meds={medDefs}
        doses={doseRows(tookIt, medDefs)}
        lastWord={lastWord}
        tracks={healthMoreRows.filter((r) => r.group === "Medication").map((r) => ({ key: r.key, label: r.label, sub: r.sub }))}
        onTook={logDose}
        onLogDose={() => setHealthScreen("tookIt")}
        onUndo={(row) => { healthWrite(() => healthSvc.removeTookIt(row.at)); }}
        onAddMed={(name, amount) => medWrite(() => healthSvc.addMedDef({ name, amount }))}
        onEditMed={(id, name, amount) => medWrite(() => healthSvc.updateMedDef(id, { name, amount }))}
        onRemoveMed={(id) => medWrite(() => healthSvc.removeMedDef(id))}
        onOpenTrack={(key) => setHealthDeep(key as HealthScreenKey)}
        onBack={() => setMedPage(false)}
      />
    );
  }
  // Done, the Record, and the weekday insight now read the SAME log the
  // Pushed tile reads (2026-08-29, Brain wiring audit): one source, one cap,
  // numbers on this screen can no longer disagree with each other.
  const samples = completionSamples();
  const receipt = weekReceipt(categoryId, samples, events, today, cat.data.workHours ? work : null);
  // (The receipt sentence itself retired with the tinted tiles, 2026-09-02.)
  const ahLine = cat.data.workHours ? afterHoursLine(receipt) : null;
  // The Record (2026-08-10, Dave: "records and insight... tracking what
  // someone has done is important"). Named history that survives the Monday
  // reset, plus the week-over-week compare and the pattern in the data.
  const rec = categoryRecord(categoryId, samples, allTasks, today);
  // People-kind page derivations (2026-08-10).
  const bdayById = new Map(upcomingBirthdays(catPeople, today).map((b) => [b.id, b] as const));
  const nowMs = Date.now();
  // WHAT KEEPS HAPPENING HERE (2026-08-10, rewritten for BAN-1 2026-09-05).
  // This shipped as "N in a row · Best M" off runLen/bestRun, which is a run,
  // and the D1 ruling is a count, never a run: nothing resets, there is no
  // best to lose, a gap costs one day. It reads doneCount now, which
  // TasksService.toggleDone keeps the same idempotent-per-day way reminders
  // have kept theirs since D1. The alive gate went with the run: a count does
  // not go stale, so a fortnightly task that lapsed still says what it did.
  const repeats = allTasks
    .filter((t) => t.data.category === categoryId && t.data.recurrence && repetitionsLine(t.data.doneCount) !== null)
    .sort((a, b) => (b.data.doneCount ?? 0) - (a.data.doneCount ?? 0))
    .slice(0, 5);

  // Training summary (2026-08-25): the health page reads the gym without
  // opening it. Null on every other kind, and every row degrades to absent.
  const training = kind === "health" ? trainingSummary(workouts, today) : null;

  // S5-Q29 (2026-09-04): the four grafted loggers' rows, health-kind pages
  // only. Same "Logged <when>" phrasing agoPhrase already gives the training
  // summary above, so a fact about today reads the same everywhere on this
  // page. Call It's row also carries the number the screen itself already
  // shows in its own history (session-RPE, never a verdict on it).
  // SAY WHAT THE ROW DOES (Dave 2026-09-10: "the log it names make no sense
  // and there has to be a much cleaner way to do that. Right now I won't even
  // attempt to use it").
  //
  // The four rows were named after the GESTURE -- Lights Out, Took It, Call
  // It, Point at It -- which is how the health module talks to itself, not how
  // a person scanning a page decides whether to tap something. Worse, the
  // second line only appeared once he had ALREADY logged one, so the state
  // where he most needed to know what a row was is the state where the row
  // explained nothing.
  //
  // Now the name is the noun ("Medication", not "Took It") and the second line
  // always says what tapping it does, with the last log appended when there is
  // one. Nothing about the stored records or their keys changes: this is the
  // label, and the label is the whole complaint.
  // (2026-10-04: the logger tiles this paragraph described are gone, see THE
  // SHORTCUTS below. Medication stays a page of its own, "medication related
  // stuff should all be its own page" (Dave 2026-09-10), a door and not a
  // one-tap log; whenLogged now feeds only that door's last-dose line.)
  const whenLogged = (at: number | undefined) => {
    if (at == null) return null;
    const p = agoPhrase(localDayParts(at).day, today);
    return p.charAt(0).toUpperCase() + p.slice(1);
  };
  // WHAT STAYS ON THE HOME PAGE IS WHAT YOU LOG DAILY (Dave 2026-09-10:
  // "anything related to an actual workout should go where people are logging
  // their workout data... anything that someone will log daily you can leave
  // on the home page that's fine"). Bedtime is a daily fact about the day.
  // How Hard It Was and Where It Hurts are facts about a SESSION, and a
  // session is a thing you open, so they moved into the gym: the receipt, and
  // any logged session reopened from Recent or History. His own metrics
  // (sleep, bodyweight, protein) are his to place and stay where he put them.
  // THE SHORTCUTS (2026-10-04): the Daily Log tiles these once built were
  // replaced by the rows of Log Something (the approved design of 2026-09-14,
  // every logger always listed), and the array that mapped the Bedtime, Meal,
  // Check In, Session Effort and Discomfort chips to them was built and never
  // rendered, so those chips changed nothing. Health Settings now offers only
  // the chip that still does: Water, which adds its row below.
  const hs = kind === "health" ? readHealthSettings() : null;
  const waterDef = hs?.shortcuts.includes("water") ? metricDefs.find((d) => d.data.presetKey === "water" && !d.data.hidden) ?? null : null;
  const waterToday = waterDef ? (logOn(metricLogs, waterDef.id, today)?.data.value ?? 0) : 0;
  // With the shortcut on and no metric yet (the reference's default set),
  // the first + seeds the metric and logs the first glass in one tap.
  const water = waterDef
    ? { name: waterDef.data.name, today: waterToday, unit: waterDef.data.unit ?? "glasses", onPlus: () => void waterPlus(waterDef, waterToday) }
    : hs?.shortcuts.includes("water")
      ? { name: "Water", today: 0, unit: "glasses", onPlus: () => { void ensureWaterDef().then((d) => (d ? waterPlus(d, 0) : undefined)); } }
      : null;
  // H-12: the session in flight, live or parked, read straight off storage
  // the way GymFlow reads it. Read per render: one localStorage read.
  const liveSession = kind === "health" ? readLive() : null;
  const liveHero = liveSession && isStillActive(liveSession, today) ? (() => {
    const ex = liveSession.exercises[liveSession.idx];
    const day = programs[0]?.data.weeks.flatMap((w) => w.days).find((d) => d.id === liveSession.dayId);
    const planned = ex ? (day?.exercises.find((e) => e.id === ex.exerciseId)?.sets.length ?? ex.plan?.length ?? 0) : 0;
    const working = ex ? ex.sets.filter((s) => !s.warmup && !s.skipped).length : 0;
    const logged = liveSession.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.skipped).length, 0);
    return { dayName: liveSession.dayName, nextExercise: ex?.name ?? null, setNo: Math.min(working + 1, Math.max(planned, working + 1)), setTotal: planned, logged };
  })() : null;
  // H-53: what is still waiting to sync, health logs and workouts alike.
  // (H-48's chronological "today's log" and its row-to-screen router were
  // computed here and read by nothing once the page became the week, the next
  // workout and the findings; removed 2026-10-04 with health/log.ts.)
  const pendingCount = kind === "health" ? readHealthPending().length + readGymPending().length : 0;
  // The Medication door says when the last dose was, and nothing else
  // (Dave 2026-09-13: no grey sentence under a door).
  const medSub = whenLogged(tookIt[tookIt.length - 1]?.data.at);

  // D11-C/D13-A/C: the insight surfaces, health-kind pages only. Every piece
  // degrades to absent on its own (INSIGHT_MIN_PAIRED inside correlate(),
  // PLATEAU_MIN_SESSIONS inside plateauFlag(), zero-is-a-verdict inside
  // hardSetRows()) -- this block just gathers what already qualified.
  const activeDefs = kind === "health" ? activeMetrics(metricDefs) : [];
  const correlations = kind === "health"
    ? chartableExercises(workouts).flatMap((ex) => {
        const sessions = liftSessions(workouts, ex, ex.kind);
        return activeDefs
          .map((def) => correlate(sessions, ex.kind, ex.name, def, metricLogs))
          .filter((c): c is NonNullable<typeof c> => c != null);
      })
    : [];
  const plateaus = kind === "health"
    ? chartableExercises(workouts)
        .map((ex) => {
          const sessions = liftSessions(workouts, ex, ex.kind);
          const metricsFor = activeDefs.map((def) => ({ def, logs: metricLogs }));
          const flag = plateauFlag(sessions, ex.kind, ex, workouts, metricsFor);
          return flag ? { ...flag, name: ex.name } : null;
        })
        .filter((p): p is NonNullable<typeof p> => p != null)
    : [];
  // EVERY program and the per-lift tags (2026-09-14). Reading programs[0]
  // alone meant a lift tagged in any other program counted for nothing, and
  // the tags set on Your Lifts did not exist yet.
  // muscleTick is bumped by a save from the Assign Muscles sheet so the map
  // below re-reads the store on that render.
  const muscleByKeyNow = muscleTick >= 0 ? (readGymSettings().muscleByKey ?? {}) : {};
  const muscleMap = kind === "health" ? muscleMapFrom(programs, muscleByKeyNow, readGymSettings().classByKey ?? {}) : new Map();
  // The band he set in Health Settings replaces the default target (Dave
  // 2026-09-13: nothing hard wired that should not be), and says so.
  const hsBand = kind === "health" ? readHealthSettings().volumeBand : null;
  const rangeRows = kind === "health" ? hardSetRows(workouts, muscleMap, nowMs, hsBand ? { ...hsBand, note: `Your Band ${hsBand.low}-${hsBand.high} · Set in Health Settings`, source: "Your Band, from Health Settings" } : undefined) : [];
  const backOff = kind === "health" ? backOffSignal(workouts, nowMs) : null;
  const offerLighter = kind === "health" && shouldOfferLighterWeek(backOff);
  // WHY THE SECTION IS THIN, as its own card. Weekly Volume can only see
  // lifts that have been tagged by hand, and until now it simply went quiet
  // about everything that has not been -- which is what "providing virtually
  // nothing" looks like from the outside. Disappears for good once there is
  // nothing untagged left.
  const coverage = kind === "health" ? coverageGap(workouts, muscleMap, nowMs) : null;
  const hasInsights = plateaus.length > 0 || correlations.length > 0 || rangeRows.length > 0 || offerLighter || !!coverage;
  // Part 3 wave 3 (Dave 12a): short of the minimum the page says so instead
  // of guessing. The pair closest to the line is the one line shown.
  const nearest = kind === "health" && hasInsights
    ? chartableExercises(workouts).flatMap((ex) => {
        const sessions = liftSessions(workouts, ex, ex.kind);
        return activeDefs.map((def) => ({ ex: ex.name, def: def.data.name, p: correlationProgress(sessions, ex.kind, def, metricLogs) }));
      }).filter((x): x is { ex: string; def: string; p: { paired: number; needed: number } } => x.p != null)
        .sort((a, b) => b.p.paired - a.p.paired)[0] ?? null
    : null;
  // The AI foundation (Dave 11a): only when there is an AI, and it is handed
  // nothing but the evidence rows.
  const explain = ai.available ? (ev: Parameters<typeof explainEvidence>[1]) => explainEvidence(ai, ev) : undefined;
  // The head's count chip: how many findings there actually are, so the
  // section says its own size like every other head on the page does.
  const insightCount = plateaus.length + correlations.length + (rangeRows.length > 0 ? 1 : 0) + (offerLighter ? 1 : 0) + (coverage ? 1 : 0);

  // Goals reaching this category through tags (Architecture C). The page
  // shows their pulse; Bigger Picture owns the goal itself. Health earns a
  // word only when the eye should catch it, the same law as the BP list.
  const goalIdx = buildGoalIndex(allProjects, liveGoals(goals));
  // The goal a project climbs to, by title, for the task sheet's derived Goal
  // row. Dropped and achieved goals do not answer: a task filed today is not
  // "for" something he abandoned or already finished.
  const goalTitleOf = (id: string | undefined) => {
    if (!id) return undefined;
    const g = goals.find((x) => x.id === id);
    return g && !g.data.dropped && g.data.state !== "achieved" ? g.data.title : undefined;
  };
  // HEALTH GOALS ARE A DIFFERENT ANIMAL (Dave 2026-09-10: "health specific
  // goals are like workout goals and like in the health page. That should be a
  // little bit different to me. It shouldn't just be like everything else").
  //
  // The difference is real and it is not cosmetic: a lift or training goal is
  // measured BY THE APP, off the workout log, so it never needs a human to
  // update it -- liftMeasureState and trainingMeasureState read it straight
  // out of the sessions. A business goal has to be told where it stands. So
  // the row says which kind it is, and the section on a health area is named
  // for what it holds.
  //
  // The cap of three went with it. It was a preview cap from when Goals Here
  // was a teaser under the fold; since 09-09 this is the SECTION, and a cap on
  // a section silently hides goals with nothing offering to show the rest.
  //
  // THE KIND IS A LABEL, SO IT WEARS NO HUE (§AM, 2026-09-26). Each kind had
  // a Health ink of its own (lime, cyan, violet), which made the ink say
  // WHICH KIND -- a meaning the Colour Key does not have -- and put Health
  // inks on a Work or Family page too. The chip's caps are what set it apart
  // from the facts beside it; the colour is left for done, due and late.
  const goalKindChip = (m: Goal["data"]["measure"]) => {
    if (!m) return null;
    if (m.kind === "lift") return { text: "Exercise", hue: "" };
    if (m.kind === "training") return { text: "Workouts", hue: "" };
    if (m.kind === "cadence") return { text: "Rhythm", hue: "" };
    // A goal set on a reading (Dave's ask 2026-09-12).
    if (m.kind === "metric") return { text: "Metric", hue: "" };
    return null;
  };
  const goalsHere = (goalIdx.byCategory.get(categoryId) ?? [])
    .map((id) => goals.find((g) => g.id === id))
    .filter((g): g is Goal => !!g)
    .map((g) => {
      const reach = reachOf(allTasks, allProjects, g);
      const ctx: MeasureContext = { reach, tasks: allTasks, projects: allProjects.filter((p) => p.data.goalId === g.id), samples, today, now: nowMs, workouts, metricLogs };
      const ms = measureState(g.data.measure, ctx);
      const h = healthOf(g, ms, g.data.measure, ctx, openWorkOf(reach));
      return {
        id: g.id, title: g.data.title, line: ms ? ms.line : reachLine(reach), flag: h === "behind" || h === "idle" ? h : null,
        // The ruled goal row's facts (the Health page, 2026-09-02): the
        // home colour, the capsule, the bar. Same words the Goals lens uses.
        tone: goalTone(g.data.tags),
        status: (h === "behind" || h === "idle") ? { text: HEALTH_LABEL[h], tone: "warn" as const }
          : (h === "on_track" || h === "done") ? { text: HEALTH_LABEL[h], tone: "good" as const } : null,
        bar: ms ? { done: ms.done, total: ms.target, pct: ms.pct } : reach.progress,
        kind: goalKindChip(g.data.measure),
      };
    });

  // This Week's completion groups, capped until See All (2026-08-25): a busy
  // week was pushing Training below the fold.
  const dayGroups = groupByDay(rec.recent);
  const shownGroups = weekOpen ? dayGroups : dayGroups.slice(0, 2);

  // BRAIN-F-12 (2026-09-05): a check that failed used to fail silently, so
  // the row came back unchecked with nothing said. Same guard the deletes and
  // snoozes on this page already run through.
  //
  // A REMINDER ROW TICKS, IT DOES NOT FINISH (Dave 2026-09-16: a reminder
  // showed fine on Today but was gone from Life > Reminders). Up Next shares
  // TaskRow with plain tasks -- Snooze and Start are already disabled below
  // for a reminder row because those verbs are not its own, and this same
  // toggle called the generic toggleDone regardless, setting the TASK's own
  // done outright on what is meant to recur (tickReminder/untickReminder use
  // lastDone, the per-day mark; nothing else ever meant data.done to apply
  // to a reminder). A reminder checked here now ticks or unticks today's
  // occurrence, the same as its own row everywhere else.
  //
  // EVERY TICK HERE HAS ITS UNDO (31 December 2026, the basic-actions sweep). The line left the list the moment it was ticked and nothing
  // was said, so a tap on the wrong one could only be taken back from All Tasks. The same receipt the task list gives.
  const toggle = async (id: string) => {
    const t = allTasks.find((x) => x.id === id);
    if (t?.data.reminder) {
      const done = isDone(t.data.reminder, today);
      await changeReminder(tasksSvc, id, () => done ? tasksSvc.untickReminder(id) : tasksSvc.tickReminder(id, today),
        done ? "Occurrence Reopened" : "Reminder Completed", reload);
      return;
    }
    const before = await tasksSvc.task(id);
    if (!before) return;
    const ok = await attemptWrite(async () => {
      // Completing is a SET, not a flip (Dave's six taps, 30 December 2026;
      // see TasksFlow.onToggle): a re-tap cannot reopen what the first tap
      // finished. Only a row already finished flips back open.
      if (!before.done) { if (!(await tasksSvc.completeTask(id)).ok) throw new Error("not written"); }
      else if (!(await tasksSvc.toggleDone(id))) throw new Error("not written");
    });
    await reload();
    if (ok) showToast({ message: before.done ? "Task Reopened" : "Task Completed", actionLabel: "Undo", onAction: async () => { await attemptWrite(() => tasksSvc.restoreCompletion(id, before)); await reload(); } });
  };

  // THE SAME CLEARING AS EVERYWHERE (Dave 2026-09-02, the Health page's Up
  // Next: "the same clearing ability as well"). Delete with an Undo that
  // brings the task back, Tomorrow on the swipe, Start on the row: the
  // Tasks page's own three, with the same receipts.
  const deleteTask = async (id: string) => {
    const t = await tasksSvc.task(id);
    const ok = await attemptWrite(() => tasksSvc.deleteTask(id));
    await reload();
    if (ok && t) {
      showToast({
        message: "Task Deleted",
        actionLabel: "Undo",
        onAction: async () => {
          await attemptWrite(() => tasksSvc.recreateFrom(t, id));
          await reload();
        },
      });
    }
  };
  const snoozeTask = async (id: string) => {
    // BRAIN-F-02 (2026-09-05): tomorrow used to be local midnight run
    // through toISOString(), which reads the UTC date and is still today
    // anywhere east of Greenwich. "Moved to tomorrow" then moved nothing.
    // addDays steps with setDate and formats from local getters.
    const tomorrow = addDays(today, 1);
    await moveWithUndo(tasksSvc, id, tomorrow, "Moved to Tomorrow", reload);
  };
  // THE LEARNED DAY'S ONE MOVE (Dave's pick, 2026-09-26). Up to three of
  // this area's undated open tasks, oldest first as the list stands, take
  // the next such weekday as their due date, in one write, with one Undo
  // that puts every prior due back. Never a reminder or a bill: those keep
  // their own clocks.
  const learnedDay = (() => {
    const d = rec.insightDetail;
    if (!d || !tuningAllows(tunings, "learned-day", today)) return null;
    const lineUp = open.filter((t) => !t.data.done && !t.data.due && !t.data.reminder && !t.data.bill).slice(0, 3);
    if (lineUp.length === 0) return null;
    return { ...d, lineUp, date: nextDow(today, d.dow) };
  })();
  const lineUpForDay = async () => {
    if (!learnedDay) return;
    const { lineUp, date, dow } = learnedDay;
    const prior = lineUp.map((t) => ({ id: t.id, due: t.data.due ?? null }));
    const ok = await attemptWrite(async () => { for (const t of lineUp) await tasksSvc.setDue(t.id, date); });
    await reload();
    if (!ok) return;
    showToast({
      message: lineCase(`Lined up ${lineUp.length} for ${DOW_FULL[dow]}`),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => { for (const p of prior) await tasksSvc.setDue(p.id, p.due); });
        await reload();
      },
    });
  };
  const startTask = async (id: string) => {
    const t = await tasksSvc.task(id);
    if (!t) return;
    const now = new Date();
    const start = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const ok = await attemptWrite(() => schedule.createEvent(t.text, {
      date: today, start, end: addMinutes(start, FIFTEEN),
      category: t.category || undefined, sourceTaskId: id,
    }));
    if (ok) showToast({ message: lineCase(`Fifteen minutes on ${t.text}`) });
  };
  // The parent line every task row wears (life/parent.ts), from the same
  // three lists the Life tab reads.
  const parentIdx = buildParentIndex(allProjects, goals, allTasks, allEvents);

  // BRAIN-F-09 (2026-09-05): every sheet on this page latches its Save button
  // on the first tap, and none of these three writes was guarded, so a failed
  // one left "Saving" lit forever with the only exit throwing the edit away.
  // Each returns the boolean the sheet needs to unlatch, and closes only once
  // the write actually landed.
  const saveTask = async (draft: TaskDraft) => {
    const rec = (draft.repeat || "") as "" | Recurrence;
    const ok = await attemptWrite(() => tasksSvc.createTask(draft.text, { category: draft.category || undefined, extraCategories: draft.extraCategories, due: draft.due || null, recurrence: rec || undefined, projectId: draft.projectId, goalId: draft.goalId, eventId: draft.eventId, personId: draft.personId, plan: draft.plan, steps: draft.steps, notes: draft.notes, estimateMin: draft.estimateMin, priority: draft.priority, reminder: draft.reminder }));
    if (!ok) return false;
    setSheet({ kind: "closed" });
    await reload();
    return true;
  };

  const dueLabel = (t: TaskItem): string | null => {
    const due = t.data.due;
    if (!due) return null;
    if (due < today) return "Overdue";
    const p = dayPhrase(due, today);
    return "Due " + p;
  };

  const sheetCats: SheetCategory[] = allCats.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color }));

  // BRAIN-F-10 (option c, kept alongside a): what the delete costs, counted
  // before it happens and said on the armed step. Absent when nothing carries
  // this area, because "Untags 0 tasks" is noise.
  const deleteCost = (() => {
    const parts: string[] = [];
    const t = allTasks.filter((x) => isIn(x.data, categoryId)).length;
    const n = noteCount;
    const p = allProjects.filter((x) => x.data.category === categoryId).length;
    const pe = catPeople.length;
    if (t) parts.push(`${t} ${t === 1 ? "task" : "tasks"}`);
    if (n) parts.push(`${n} ${n === 1 ? "note" : "notes"}`);
    if (p) parts.push(`${p} ${p === 1 ? "project" : "projects"}`);
    if (pe) parts.push(`${pe} ${pe === 1 ? "person" : "people"}`);
    return parts.length ? lineCase(`Untags ${parts.join(", ")}`) : null;
  })();

  // EVERY AREA PAGE SHOWS ALL FOUR, AND EVERY ONE HAS AN ADD (Dave 2026-09-09,
  // ruling it directly: "every single page that shows your categories shows
  // goals shows projects shows tasks it should show events and they should all
  // have an add button and that's it").
  // Held as one piece so a health area (which renders HealthBody instead of the
  // ordinary body) gets exactly the same four sections rather than a second
  // copy that drifts. Nothing here is gated on the area's kind or on the
  // section already holding something: every one stands, every one ends in its
  // own create row, and the count chip is the only thing that hides.
  // A WHOLLY EMPTY AREA IS ONE CRAFTED STATE, NOT A COLUMN OF BARE HEADS (Dave 2026-10-05, the perfect bar; the round-2 review:
  // Personal was four section heads and four identical Add capsules over 400px of blank page). A glyph in the area's own
  // colour, a title, one warm line and the one capsule, which opens the four things an area holds (so every door Dave's
  // 2026-09-09 ruling asked for is still one tap away). The moment the area holds anything, all four sections stand as before.
  const areaEmpty = kind !== "health" && kind !== "people" && projects.length === 0 && goalsHere.length === 0 && upcoming.length === 0
    && open.length === 0 && notes.length === 0 && catPeople.length === 0 && rec.recent.length === 0 && repeats.length === 0
    && !learnedDay;
  const areaSections = (
    <>
      {/* WHAT IS DUE LEADS, AND WHAT IS DONE GOES LAST (26 December 2026, the hierarchy sweep; Dave: "finish brainstorming then apply all of them").
          The calendar and the tasks stood under Projects and Goals, and a week of finished work stood over all four, so the page opened on
          what was already behind him. The order is now what is on the calendar, what is next, then the projects and goals they move, and
          finished work after everything open. The calendar still stands above the task list, as he ruled on 9 September 2026. */}
      {/* WHAT IS ON THE CALENDAR FOR THIS PART OF LIFE (Dave 2026-09-09:
          "there's also no events section on these pages").
          There was one, and two things were wrong with it: it was gated on
          this area already HAVING an event, so an area with none showed
          nothing and offered no way to make one, and it sat below Up Next,
          Notes and People, which is under the fold on every phone. An event is
          the most time-bound thing an area owns, so it goes above the task
          list, and it stands whether or not it holds anything, the way
          Projects and Goals Here now do.
          Every row opens the event's own sheet, over this page (31 December
          2026, the basic-actions sweep: they looked like every other line
          here and did nothing when pressed); its Edit goes to the Schedule's
          editor. Add Event opens the same EventSheet it does, with the area
          filled in. comingUpFor walks the days through occursOn, so a weekly
          practice shows its NEXT date rather than being dropped for having an
          anchor in the past (BRAIN-F-07). */}
      {/* ONE SHAPE FOR ALL FOUR (Dave 2026-09-10: "I can also tell that events
          is going to render differently on that page. It's clear as day
          because that that has a glass look where it says add event and the
          rest don't").
          He read it right off the screen. An empty Projects / Goals / Up Next
          section is a card holding ONE create row, and `.card:has(>
          .row-create:only-child)` strips the ground so it reads as a line of
          red text. Coming Up always rendered its .sched-list wrapper, empty or
          not, so the create row was never an only child and the slab stayed.
          The wrapper renders only when it has rows now, so all four sections
          are the same shape empty and the same shape full. */}
      <>
      {upcoming.length > 0 && <div className="sh2 sh2-quiet">
        <span className="t">Coming Up</span>{upcoming.length > 0 && <span className="n">{upcoming.length}</span>}
        <button type="button" className="see-all pill-action" onClick={() => setSheet({ kind: "event" })}>Add Event</button>
      </div>}
      {upcoming.length > 0 && <div className="pad-x"><div className="card list-card-ruled sched-card sched-coming"><div className="sched-list">
        {upcoming.map((e) => {
          const when = dayPhrase(e.date, today);
          const whenTone = dayTone(e.date, today);
          const t = e.start ? fmtTime(e.start) : null;
          return (
            // Row tap (Dave 2026-09-15, "I want all rows clickable"): the gym
            // block's row starts the session, as its Start pill does.
            <div className="sched-row sched-row-bare" key={e.id} {...pressable(gymDoor?.id === e.id ? startGymFromBlock : () => setPeek({ kind: "event", id: e.id }))}>
              <KindGlyph kind="event" />
              <div className="sched-time">{t ? <>{t.time}{" "}<span className="ampm">{t.ap}</span></> : <span className="ampm">All Day</span>}</div>
              <div className="sched-body">
                <AreaAbove area={{ name: cat.data.name, slot: cat.data.color }} />
                {/* THE TITLE IS THE ROW'S .sched-t, SO IT TAKES THE TWO-LINE WRAP AND ENDS IN AN ELLIPSIS, NEVER A CUT LETTER (Dave
                    2026-09-26; the round-2 review: "Fall Clinic Walkthrou"). The bare div had no clamp to take. */}
                <div className="sched-title"><span className="sched-t">{titleCase(e.title)}</span></div>
                {/* The area stands above the title. The day wears the key where it has a meaning: today and tomorrow are due, so
                    amber; a day behind us is late, red; a later one is a neutral date, small caps (§AM F5, R8). Each is a .fact, so the
                    dot between them is the facts line's own (.fact + .fact::before), never a typed middle dot. */}
                <div className="sched-cat">{whenTone === "date" ? <span className="fact date">{when}</span> : <span className={"fact " + whenTone}>{when}</span>}</div>
              </div>
              {/* THE GYM BLOCK IS NOT A NOTICE, IT IS A DOOR (Dave 2026-09-10,
                  on making the health page read as training). Today's gym
                  block sat here as an inert calendar row while the card at the
                  top of the same page offered Start on the same session --
                  two renderings of one thing, one of which did nothing. It
                  starts the session, carrying the block's own event id so
                  finishing stamps the block, which is the whole reason
                  gymDoor exists (B5). */}
              {/* CLEAN ROW (Dave 2026-10-05): the capsule is gone. Today's block has come, so its one action is the quiet word
                  on the row, and the row's own tap starts it as it always did. */}
              <RowCtxAction when={gymDoor?.id === e.id} label="Start" ariaLabel={"Start " + e.title} onAct={startGymFromBlock} />
            </div>
          );
        })}
      </div></div></div>}
      </>

      <>
      {open.length > 0 && <div className="sh2 sh2-quiet" ref={upNextRef}>
        <span className="t">Up Next</span>{open.length > 0 && <span className="n">{open.length}</span>}
        <button type="button" className="see-all pill-action" onClick={() => setSheet({ kind: "task" })}>Add Task</button>
      </div>}
      {/* THE SAME ROW AS EVERYWHERE (Dave 2026-09-02, on the Health page:
          "should render as a task there like it does everywhere else. It
          should have the same clearing ability as well"). */}
      {open.length > 0 && <div className="pad-x"><div className="card list-card-ruled">
        {/* WHAT IS TAKEN GOES UNDER WHAT IS NEXT (26 December 2026, the hierarchy sweep: "Medicine already taken stands above what is next").
            A reminder ticked today keeps its line and its check, below the ones still to do; the order among each is as it was. */}
        {[...open].sort((a, b) => Number(!!a.data.reminder && isDone(a.data.reminder, today)) - Number(!!b.data.reminder && isDone(b.data.reminder, today))).map((t) => {
          // THE INVARIANT (the reminders rebuild): an unscheduled reminder
          // prints no clock, here as everywhere.
          const rem = t.data.reminder ? timeLabelFor(t.data.reminder, today) : null;
          // TaskRow's checkbox reads item.data.done, which a reminder row
          // never sets true (its completion is lastDone, per day, never the
          // task's own done -- see toggle() above). Displaying the real
          // item would leave the checkbox permanently unchecked even right
          // after ticking it today, so a reminder row shows a clone whose
          // done mirrors today's actual tick; toggle() itself still reads
          // the real task, so the write is unaffected by this clone.
          const displayItem = t.data.reminder ? { ...t, data: { ...t.data, done: isDone(t.data.reminder, today) } } : t;
          return (
            <TaskRow
              key={t.id}
              item={displayItem}
              today={today}
              kicker={t.data.reminder && rem ? `${fmtTime(rem).time} ${fmtTime(rem).ap}` : null}
              parent={(() => { const par = parentForTask(parentIdx, t); return par && par.kind !== "category" ? par : null; })()}
              inArea={categoryId}
              onToggle={(id) => toggle(id)}
              onOpen={onOpenTask}
              onDelete={(id) => void deleteTask(id)}
              onSnooze={t.data.reminder ? undefined : (id) => void snoozeTask(id)}
              onStart={t.data.reminder ? undefined : (id) => void startTask(id)}
            />
          );
        })}
      </div></div>}
      </>

      {/* EVERY AREA PAGE SHOWS ALL FOUR, AND EVERY ONE HAS AN ADD (Dave
          2026-09-09, ruling it directly: "every single page that shows your
          categories shows goals shows projects shows tasks it should show
          events and they should all have an add button and that's it").
          Projects used to be gated on the area being an ORG, which is why a
          plain area had no Projects section and no way to start one. The gate
          is gone: Projects, Goals Here, Coming Up and Up Next now stand on
          every area page whether or not they hold anything, each ending in its
          own create row. The count chip is the only thing that hides. */}
      {/* Project health, not a project list (2026-08-10, Dave: "make it
              more than just a list"). The Projects lens's own row: the pie
              in the area's colour, the state and what it moves on the
              second line, the next action under it, the week's count as a
              chip. A project with no open task says Stalled out loud. */}
          {/* HEALTH, WHERE AN EMPTY SECTION USED TO BE HIDDEN (Dave 2026-09-13: "add goals add projects add this add that that
              should be at the very very bottom shouldn't take up a lot of space"). The creates were one compact row of
              three capsules at the foot. They are the sections' own heads now (Dave 2026-10-05), so a section with nothing
              in it is a head and its capsule and takes one line, which is what he asked it to cost. */}
          {/* THE SECTION'S ACTION IS IN ITS HEAD (Dave 2026-10-05, locked: Add lives in the section head, never in a card and
              never at the foot of a list). Every section stands on every area page, health included, and with nothing in it
              the head and its capsule are the whole of it: a card holding nothing but an action is not drawn (rule 12). */}
          {projects.length > 0 && <div className="sh2 sh2-quiet">
            <span className="t">Projects</span>{projects.length > 0 && <span className="n">{projects.length}</span>}
            <button type="button" className="see-all pill-action" onClick={() => setSheet({ kind: "project" })}>Add Project</button>
          </div>}
          {projects.length > 0 && (<>
          <div className="pad-x"><div className="card list-card-ruled">
            {projects.map((p) => {
              const next = nextActionOf(allTasks, p.id);
              const projTasks = allTasks.filter((t) => t.data.projectId === p.id);
              const taskIds = new Set(projTasks.map((t) => t.id));
              const weekAgoMs = nowMs - 7 * 86400000;
              const doneWeek = uniqueCompletions(completionSamples()).filter((s) => s.t >= weekAgoMs && s.id && taskIds.has(s.id)).length;
              const doneAll = projTasks.filter((t) => t.data.done).length;
              const pct = projTasks.length > 0 ? Math.round((doneAll / projTasks.length) * 100) : null;
              const overdue = projTasks.filter((t) => !t.data.done && !!t.data.due && t.data.due < today).length;
              // ONE GREY LINE (Dave 2026-09-02, from the area page: "way too
              // much sub grey text. Reformat it"). The title, then one line:
              // the next move, or the one word for a project that has none
              // (Paused, Stalled in the warning ink). The week's count and
              // any overdue ride as chips ahead of it; the goal it moves is
              // the Goals Here card two sections down, not a third line.
              //
              // ONE RUN PER FACT (§AM, 2026-09-26). The line baked its own
              // middots ("Next: Email sponsors · tomorrow", "Stalled · No
              // next action"), so the day and the reason sat inside the one
              // grey. Each is its own span now: Stalled in the warning ink
              // (never also .r-cat, whose Health rule outranks it and turned
              // it grey) and nothing after it; the next move as the
              // one grey and its day by the window -- today or tomorrow is an
              // amber chip with the other chips ahead of the line (a chip
              // keeps its width where the line's facts ellipse), later a
              // small-caps date after it. A late one says nothing more:
              // nextActionOf takes the earliest due task, so a late next
              // move is the task the red "late" chip already counts.
              //
              // STALLED SAYS IT ONCE (2026-09-26). Stalled means no next
              // action, so a grey "No next action" after the amber word only
              // restated it: a stalled row draws the amber word and no grey.
              const stalled = !next && p.data.status !== "on_hold";
              // THE WHOLE NEXT STEP, ON ITS OWN LINE (Dave's pass-off,
              // 2026-09-26). Beside the chips the step lost to the
              // ellipsis after a word or two ("Next: Go to Bradfor..."),
              // and it said "Next:" in the one grey while the Projects lens
              // says NEXT in amber with the step in white. It is the lens's
              // form now (.r-next-in, ruled.css), on line two, the step in
              // Title Case (his typed task, stored unchanged) and free to
              // wrap; the toned chips and the date sit on line three, the
              // short toned facts first. A row with no next step keeps one
              // line: Paused grey, Stalled amber. Each row is about 22px
              // taller for it; accepted.
              const line = !next && p.data.status === "on_hold" ? "Paused" : null;
              const nextDue = next?.data.due ?? null;
              const nextTone = nextDue ? dayTone(nextDue, today) : null;
              return (
                <div {...pressable(() => onOpenProject?.(p.id))} className="task-row p2 proj-row-ruled" key={p.id}>
                  <div className="task-check-tap"><span className="pp-slot"><ProjectPie pct={pct} /></span></div>
                  <div className="task-title">
                    <span className="task-name">{titleCase(p.data.title)}</span>
                    {next && (
                      <div className="r-k goal-sub proj-next-line">
                        <span className="r-next-in"><span className="r-next-k">Next</span><span className="r-next-v">{titleCase(next.data.text)}</span></span>
                      </div>
                    )}
                    {(doneWeek > 0 || overdue > 0 || (nextDue && nextTone !== "red") || stalled || line) && (
                      <div className="r-k">
                        {/* TEXT IN THE KEY, NEVER A FILL (Dave 2026-10-05, D10: no filled chip inside a row). Done is the key's
                            green, late its red, today or tomorrow its amber, and a later day a neutral small-caps date; all four
                            are plain facts in the row's own line, the same as the Tasks list draws them. */}
                        {doneWeek > 0 && <span className="r-goal fact good">{`${doneWeek} Done`}</span>}
                        {overdue > 0 && <span className="r-goal fact red">{`${overdue} Late`}</span>}
                        {nextDue && nextTone === "warn" && <span className="r-goal fact warn">{nextDue === today ? "Today" : "Tomorrow"}</span>}
                        {nextDue && nextTone === "date" && <span className="fact date">{dayPhrase(nextDue, today).replace(/ /g, "\u00a0")}</span>}
                        {stalled && <span className="r-goal r-stalled">Stalled</span>}
                        {line && <span className="r-goal r-cat">{line}</span>}
                      </div>
                    )}
                  </div>
                  {CHEV}
                </div>
              );
            })}
          </div></div>
          </>)}

      {/* A GOAL STARTS WHERE IT LIVES (Dave 2026-09-09, from the Bridge area:
          "I should be able to add goals from the screen in the pic. I can with
          tasks and projects only").
          Projects and Up Next both end in their own create row, and this
          section had none -- and, worse, the whole section was gated on there
          already being a goal, so an area with none offered no door at all and
          the only way to start one was to leave for Bigger Picture and tag it
          back. The section now stands whether or not it holds anything, the
          way Projects does, and the count chip is what hides when it is empty.
          A goal reaches an area through its TAGS (reach.ts's byCategory), so
          the new goal opens already tagged with this one; the sheet still
          shows the tag, so it can be changed or joined by another before it
          saves. Nothing about how a goal is stored moves: this is the same
          GoalSheet Bigger Picture opens, with the area filled in. */}
      {/* ...and on a health area it is named for what it holds (Dave
          2026-09-10). Same records, same sheet, same tags: a training goal is
          an ordinary goal with a lift or training measure on it, which is why
          it can appear on the Life > Goals lens too. What changes here is that
          the section says what these goals ARE, and each row wears the kind of
          measurement behind it.
          THE DOOR MOVED, THE LIST DID NOT (Dave 2026-09-12: "I had said I
          wanted actual health goals elsewhere... wherever you can enter data
          would be a better idea"). Add Goal and Set a Lift Goal in the Gym
          were both generic dashboard buttons standing in front of a sheet
          that had to ask "which lift" or "which kind of goal" all over
          again -- the exact second-guess D12-A/C's LiftMeasure already
          answered by moving lift goals onto the lift itself. Now every
          health-kind goal starts at the reading it is about: a lift goal
          from Your Lifts or a lift's own page (LiftGoalSheet), a metric goal
          from that metric's own log sheet (MetricGoalSheet, gym/metricGoals.ts).
          This section keeps doing what a section always does here -- showing
          what is filed under this area -- and stops being a second, worse
          door to the same sheets. Every other category still gets its Add
          Goal row; only health's redundant doors are gone. */}
      {goalsHere.length > 0 && (<>
      <div className="sh2 sh2-quiet">
        <span className="t">{kind === "health" ? "Training Goals" : "Goals Here"}</span>{goalsHere.length > 0 && <span className="n">{goalsHere.length}</span>}
        {kind !== "health" && <button type="button" className="see-all pill-action" onClick={() => setSheet({ kind: "goal" })}>Add Goal</button>}
      </div>
      {/* B3-5 (2026-09-04): the project rows above open; these had no
          onOpen at all, so GoalRowRuled (gated on that prop) never
          rendered a role, a handler or the chevron. */}
      {goalsHere.length > 0 && <div className="pad-x"><div className="card list-card-ruled">
        {goalsHere.map((g) => (
          <GoalRowRuled key={g.id} title={g.title} tone={g.tone} body={g.line} status={g.status} bar={g.bar} kind={g.kind}
            onOpen={onOpenGoal ? () => onOpenGoal(g.id) : undefined} />
        ))}
      </div></div>}
      </>)}
    </>
  );
  // AN EMPTY SECTION IS NOT DRAWN (Dave, 23 December 2026: "Empty sections do not render at all"), so the way to start any of them is one line. It
  // is the page's last line (26 December 2026), under everything open and everything done, and on Health under the page's own sections: "should
  // be at the very very bottom" (Dave, 13 September 2026).
  // A NOTE'S LINE SWIPES HERE AS IT DOES IN NOTES (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make
  // sense."). Left is Delete, the same delete the note's own page and the Notes list have: it asks once by name, the note goes to Recently
  // Deleted for 30 days, and Undo brings it straight back. A note has nothing to finish, so the line does not move right.
  const deleteNote = async (n: { id: string; title: string }) => {
    if (!(await attemptWrite(async () => { if (!(await notesSvc.trashNote(n.id))) throw new Error("not written"); }))) return;
    await reload();
    showToast({ message: "Note Deleted", actionLabel: "Undo", onAction: async () => { await attemptWrite(async () => { await notesSvc.untrashNote(n.id); }); await reload(); } });
  };
  const noteLine = (n: { id: string; title: string }, cls: string) => {
    const open = () => onOpenNote?.(n.id);
    return (
      /* row-tap: RuledSwipe's onOpen is the row's door */
      <RuledSwipe key={n.id} label={titleCase(n.title)} className={cls} onOpen={open}
        rowProps={{ role: "button", tabIndex: 0, onKeyDown: (e) => { if (e.target === e.currentTarget) onPressKey(open)(e); } }}
        onDelete={() => askNote.ask({ name: n.title, verb: "Delete Note", run: () => void deleteNote(n) })}>
        <RowMark kind="note" /><div className="task-title"><span className="task-name">{titleCase(n.title)}</span></div>
        {CHEV}
      </RuledSwipe>
    );
  };
  const areaAdd = <div className="pad-x area-add"><CoreLine mark={lineMark("add")} title={"Add to " + cat.data.name} onOpen={() => setSheet({ kind: "add" })} /></div>;
  // THE CREATES, AT THE FOOT (Dave 2026-09-13). One compact row of three
  // capsules, the last thing on the health page, so starting a task, an event
  // or a project is always one tap and never costs a section of height. The
  // + says Add, so the word is the noun alone and the three fit one line on a
  // phone; the full "Add Task" is the button's accessible name.
  // THE WEEK, THE FINDINGS, THE OPENS (2026-09-14). One period, the same
  // functions Insights reads (insights/analytics.ts).
  const weekPeriod = periodFor("7d", today);
  const sleepDefH = metricDefs.find((d) => d.data.presetKey === "sleep" && !d.data.hidden) ?? null;
  const weekOverview = periodOverview(workouts, sleepDefH, metricLogs, weekPeriod);
  const healthFindings = kind === "health" ? findings({ workouts, sleepDef: sleepDefH, logs: metricLogs, period: weekPeriod, muscleMap, now: nowMs }) : [];
  const records: DataRecord[] = kind === "health" ? allRecords({ workouts, metricDefs, metricLogs, lightsOut, tookIt, medDefs, callIt, pointAtIt, meals, checkins }) : [];
  const showData = (category: DataCategory | "all", range: RangeKey | "all", date: string | null = null, period?: Period) => {
    setAllDataFilter({ category, range, period: date ? null : range === "all" ? null : period ?? periodFor(range, today), date, query: "" });
    allDataScroll.current = 0;
    setHealthView("data");
  };
  const openRecords = (o: RecordsOpen) => {
    if (o.kind === "day") { showData("all", "all", o.date); return; }
    showData(o.kind, "7d");
  };
  const openEvidence = (e: { from: string; to: string }) => showData("workouts", "custom", null, periodFor("custom", today, { from: e.from, to: e.to }));
  const openRecord = (r: DataRecord) => {
    const o = r.open;
    if (o.kind === "workout") { setGymWorkoutId(o.id); setGymOpen(true); return; }
    if (o.kind === "metric") { setMetricSheet({ kind: "log", def: o.def, date: o.log.data.date }); return; }
    if (o.kind === "tookIt") { setMedPage(true); return; }
    setHealthScreen(o.kind);
  };
  // DELETE WITH UNDO (item 8): the entry leaves by the moment it was logged,
  // the toast's Undo logs it back with every field it had.
  const deleteRecord = (r: DataRecord) => {
    const o = r.open;
    const done = (undo: () => void) => { bumpHealth(); showToast({ message: lineCase(`${r.title} deleted`), actionLabel: "Undo", onAction: () => { undo(); bumpHealth(); } }); };
    if (o.kind === "lightsOut") { healthWrite(() => healthSvc.removeLightsOut(o.at), () => done(() => { healthSvc.logLightsOut(o.at); })); return; }
    if (o.kind === "meal") { const e = meals.find((m) => m.data.at === o.at); healthWrite(() => healthSvc.removeMeal(o.at), () => done(() => { if (e) healthSvc.logMeal(e.data.text, e.data.at); })); return; }
    if (o.kind === "checkin") { const e = checkins.find((c) => c.data.at === o.at); healthWrite(() => healthSvc.removeCheckIn(o.at), () => done(() => { if (e) healthSvc.logCheckIn(e.data, e.data.at); })); return; }
    if (o.kind === "tookIt") { const e = tookIt.find((t) => t.data.at === o.at); healthWrite(() => healthSvc.removeTookIt(o.at), () => done(() => { if (e) healthSvc.logTookIt(e.data.at, undefined, { medId: e.data.medId, amount: e.data.amount }); })); return; }
    if (o.kind === "callIt") { const e = callIt.find((c) => c.data.at === o.at); healthWrite(() => healthSvc.removeCallIt(o.at), () => done(() => { if (e) healthSvc.logCallIt({ rpe: e.data.rpe, ...(e.data.durationMin != null ? { durationMin: e.data.durationMin } : {}), ...(e.data.eventId ? { eventId: e.data.eventId } : {}) }, e.data.at); })); return; }
    if (o.kind === "pointAtIt") { const e = pointAtIt.find((p) => p.data.at === o.at); healthWrite(() => healthSvc.removePointAtIt(o.at), () => done(() => { if (e) { const d = healthSvc.logPointAtIt({ x: e.data.x, y: e.data.y, side: e.data.side, ...(e.data.region ? { region: e.data.region } : {}) }, e.data.at); healthWrite(() => healthSvc.updatePointAtIt(d.at, { feel: e.data.feel, level: e.data.level, note: e.data.note })); } })); return; }
  };
  // ASSIGN MUSCLES (item 6): saved as one write to the per-lift map, with
  // the map it replaced on the Undo.
  const saveMuscles = (next: Record<string, string[]>) => {
    const gs = readGymSettings();
    const before = gs.muscleByKey ?? {};
    writeGymSettings({ ...gs, muscleByKey: next });
    setAssignOpen(null);
    setMuscleTick((t) => t + 1);
    const n = Object.keys(next).filter((k) => !(k in before)).length;
    showToast({ message: lineCase(`${n} ${n === 1 ? "exercise" : "exercises"} assigned`), actionLabel: "Undo", onAction: () => { writeGymSettings({ ...readGymSettings(), muscleByKey: before }); setMuscleTick((t) => t + 1); } });
  };
  const openFinding = (f: Finding) => {
    const o = f.open;
    if (o.kind === "lift") { setGymLift(o.lift); setGymOpen(true); return; }
    if (o.kind === "sleep") { showData("sleep", "7d"); return; }
    if (o.kind === "sets") { showData("sets", "7d"); return; }
    if (o.kind === "assign") { setAssignOpen(muscleBreakdown(workouts, muscleMap, weekPeriod).untagged); return; }
    if (o.kind === "duration") { setGymWorkoutId(o.workoutId); setGymWorkoutEdit(true); setGymOpen(true); return; }
    setHealthView("insights");
  };
  // LOG SOMETHING: every logger, then his metrics, then the library.
  const logActions: LogAction[] = [
    { label: "Bedtime", onPick: () => setHealthScreen("lightsOut") },
    { label: "Meal", onPick: () => setHealthScreen("meal") },
    { label: "Check In", onPick: () => setHealthScreen("checkin") },
    { label: "Session Effort", onPick: () => setHealthScreen("callIt") },
    { label: "Discomfort", onPick: () => setHealthScreen("pointAtIt") },
    { label: medSub ? `Medication · Last ${medSub}` : "Medication", onPick: () => setMedPage(true) },
    ...(water ? [{ label: water.unit === "glasses" ? "Water · Add a Glass" : lineCase(`Water · Add 1 ${water.unit}`), onPick: water.onPlus }] : []),
    ...activeMetrics(metricDefs).filter((d) => !(water && d.data.presetKey === "water")).map((d) => ({ label: d.data.name, onPick: () => setMetricSheet({ kind: "log", def: d }) })),
    { label: "Add a Metric", onPick: () => setMetricSheet({ kind: "add" }) },
  ];
  // THE INSIGHT CARDS (2026-09-14): they render on the Insights page now,
  // the landing page keeps its three findings. Same cards, same evidence.
  const insightCards: ReactNode = hasInsights ? (
            <>
              {/* INSIGHTS, NOT A WALL OF GREY (Dave 2026-09-10: "I hate the
                  look of the insights... it just looks like pure text. It's
                  just all gray text. The alignment's off... They use pills.
                  They use chips. They use color coding. They use dots. They
                  italicize. They shade. And you are just so lazy with it").
                  Every card was a title in one grey and a sentence in another,
                  with facts joined by middots -- so the eye had nothing to
                  land on and every card looked like every other card. Each one
                  now leads with a coloured dot and a chip that says what KIND
                  of finding it is, the numbers are lifted out of the prose
                  into their own aligned slots, and the citation shades back to
                  a footnote. Same facts, same honesty, same "correlation not
                  cause" -- read in a glance instead of a paragraph. */}
              <div className="sh2 sh2-quiet"><span className="t">Insights</span><span className="n">{insightCount}</span></div>
              {/* ONE .pad-x FOR THE WHOLE STACK. It insets every card AND the
                  note under it, so each note sits 16px from the screen edge,
                  level with its card's edge, as settings' Foot does beside
                  its Card. InsightCard and the nearest-pair note carry no
                  .pad-x of their own; one would stack on this and push the
                  note to 32px. */}
              <div className="pad-x">
                {/* H-33 (Health Push C): what the count is made of, and whose
                    band it is. CAPS IS FOR A LABEL, NEVER A SENTENCE (§AK,
                    2026-09-26): this was an 11px caps cite of four facts and
                    a citation inside the card. It is a sentence, so it is
                    the note under the card now, with commas where the
                    middots were. */}
                {rangeRows.length > 0 && (
                  <InsightCard evidence={hardSetEvidence(rangeRows, nowMs, hsBand ? rangeRows[0]!.range : undefined)} onExplain={explain} onOpenRecords={openEvidence}
                    note={["Last 7 days, working sets only, warm-ups excluded.", `${rangeRows[0]!.range.source}.`].join(" ")}>
                    <div className="ins-head">
                      <span className="ins-dot hue-hl-lime" />
                      <span className="ins-t">Weekly Volume</span>
                      <span className="ins-chip hue-hl-lime">{lineCase(`${rangeRows[0]!.range.low}-${rangeRows[0]!.range.high} ${hsBand ? "yours" : "target"}`)}</span>
                    </div>
                    {/* THE ROW OPENS -- Dave, 2026-09-14: "I can't even click
                        on them" -- a bare "Quads 6" cannot be checked or
                        argued with; tapping it lists the lifts behind the 6,
                        their dates and whether each counted whole or half. */}
                    {rangeRows.map((r) => {
                      const band = r.sets < r.range.low ? "under" : r.sets > r.range.high ? "over" : "in";
                      // The track runs 0 to one-and-a-half times the top of the
                      // band, so "well over" still lands ON the track instead of
                      // running off the end of it.
                      const span = r.range.high * 1.5;
                      const open = volumeOpen === r.muscle;
                      return (
                        <div key={r.muscle}>
                          <div className="vol-row" role="button" tabIndex={0} aria-expanded={open}
                            onClick={() => setVolumeOpen(open ? null : r.muscle)}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setVolumeOpen(open ? null : r.muscle); } }}>
                            <div className="vol-name">{MUSCLE_LABEL[r.muscle]}</div>
                            <div className="vol-track">
                              <span className="vol-band" style={{ left: `${(r.range.low / span) * 100}%`, width: `${((r.range.high - r.range.low) / span) * 100}%` }} />
                              <span className={"vol-dot vol-" + band} style={{ left: `${Math.min(100, (r.sets / span) * 100)}%` }} />
                            </div>
                            <div className={"vol-n vol-" + band}>{r.sets}</div>
                          </div>
                          {open && (
                            <div className="ins-rows">
                              {volumeBreakdown(workouts, muscleMap, r.muscle, nowMs).map((lift, i) => (
                                <div className="ins-row" key={lift.name + lift.date + i}>
                                  <span className="ins-k">{lift.name}</span>
                                  {/* §AM (2026-09-26): the date is a neutral date,
                                      so small caps, and the separators are
                                      drawn by .fact + .fact rather than baked
                                      into the string. The facts sit inline in
                                      the one value run, which wraps under the
                                      name when it cannot fit beside it.
                                      ONE GREY FACT, NOT TWO (R5): the count and
                                      how it counts are one fact. A primary lift
                                      is the default and says nothing; only a
                                      secondary one owes the reader its half,
                                      and the reason for it. */}
                                  <span className="ins-sub">
                                    <span className="fact date">{shortDate(lift.date)}</span>
                                    <span className="fact"><b>{lift.sets}</b> {lift.sets === 1 ? "Set" : "Sets"}{lift.primary ? "" : ", Secondary, Counted Half"}</span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </InsightCard>
                )}
                {/* WHY THE REST IS QUIET. Not a finding about training -- a
                    finding about the app's own blind spot, and the only card
                    here that is useful on day one and gone by design once the
                    work behind it is done. */}
                {coverage && (
                  <InsightCard key="coverage" note="Assign Muscles on Exercises and These Join the Count">
                    <div className="ins-head">
                      <span className="ins-dot hue-hl-amber" />
                      <span className="ins-t">Sets Weekly Volume Can't See</span>
                      <span className="ins-chip hue-hl-amber">{lineCase(`${coverage.hiddenSets} hidden`)}</span>
                    </div>
                    <div className="ins-line">
                      {coverage.untagged.length === 1
                        ? lineCase(`${coverage.untagged[0]!.name} has no muscle set, so its sets are left out of the band above`)
                        : lineCase(`${coverage.untagged.length} exercises you trained this week have no muscle set, so their sets are left out of the band above`)}
                    </div>
                    <div className="ins-rows">
                      {coverage.untagged.slice(0, 6).map((u) => (
                        <div className="ins-row" key={u.exerciseKey ?? u.name}>
                          <span className="ins-k">{u.name}</span>
                          <span className="ins-sub">{u.sets} {u.sets === 1 ? "set" : "sets"}</span>
                        </div>
                      ))}
                    </div>
                    <div className="ins-acts notice-actions">
                      <button type="button" className="pill-act pill-quiet" onClick={() => { setGymLibrary(true); setGymOpen(true); }}>Open Exercises</button>
                    </div>
                  </InsightCard>
                )}
                {plateaus.map((p) => (
                  <InsightCard key={"plateau-" + p.name} evidence={p.evidence} onExplain={explain} onOpenRecords={openEvidence}>
                    <div className="ins-head">
                      <span className="ins-dot hue-hl-amber" />
                      <span className="ins-t">{p.name}</span>
                      <span className="ins-chip hue-hl-amber">{lineCase(`${p.flatSessions} flat`)}</span>
                    </div>
                    {/* The two numbers that matter, side by side and aligned,
                        rather than a sentence you have to read to compare. */}
                    <div className="ins-pair">
                      <div className="ins-cell"><span className="ins-k">Best</span><span className="ins-v">{p.peakValue}</span><span className="fact date">{shortDate(p.peakDate)}</span></div>
                      <div className="ins-cell"><span className="ins-k">Now</span><span className="ins-v ins-v-warn">{p.currentValue}</span></div>
                    </div>
                    {p.whatChanged.length > 0 && (
                      <div className="ins-rows">
                        {p.whatChanged.map((r) => (
                          <div className="ins-row" key={r.label}>
                            <span className="ins-k">{r.label}</span>
                            <span className="ins-move"><b>{r.moving}{r.unit ? ` ${r.unit}` : ""}</b><i className="ins-arrow" /><b>{r.flat}{r.unit ? ` ${r.unit}` : ""}</b></span>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* A caveat LABEL, three words: the one cite that stays an
                        11px caps kicker (§AK, 2026-09-26). It is about what
                        changed, so it stands only under something that did
                        (2026-12-26). */}
                    {p.whatChanged.length > 0 && <div className="ins-cite">Correlation, not cause</div>}
                  </InsightCard>
                ))}
                {correlations.map((c) => (
                  <InsightCard key={c.exerciseName + "-" + c.metricName} evidence={c.evidence} onExplain={explain} onOpenRecords={openEvidence}>
                    <div className="ins-head">
                      {/* A correlation is a PAIRING, which is Health's violet
                          (§AM); cyan is now, the live set. */}
                      <span className="ins-dot hue-hl-violet" />
                      <span className="ins-t">{c.exerciseName}</span>
                      <span className="ins-chip hue-hl-violet">{c.metricName}</span>
                    </div>
                    {/* The line ends "(correlation, not cause)" itself (correlate()
                        writes it in), so no cite repeats it under the line. */}
                    <div className="ins-line">{c.line}</div>
                  </InsightCard>
                ))}
                {/* Bare: the one .pad-x above insets it, level with the cards. */}
                {nearest && (
                  <div className="input-hint">{notEnoughDaysLine(nearest)}</div>
                )}
                {offerLighter && (
                  <InsightCard key="lighter" evidence={backOff?.evidence} onExplain={explain} onOpenRecords={openEvidence} note="Never a Prescription, Just an Offer">
                    <div className="ins-head">
                      {/* Pink is no meaning in Health's key (§AM). A lighter
                          week offered after grinds and misses is a guard,
                          which is Health's amber, as the plateau cards are. */}
                      <span className="ins-dot hue-hl-amber" />
                      <span className="ins-t">A Lighter Week, If You Want It</span>
                      <span className="ins-chip hue-hl-amber">Offer</span>
                    </div>
                    <div className="ins-line">Several grinds and misses lately.</div>
                  </InsightCard>
                )}
              </div>
            </>
          ) : null;
  // The quiet tail (Repetitions, Done This Week), under the landing page.
  const healthMore: ReactNode = 
            <>
              {repeats.length > 0 && (
                <>
                  <div className="sh2 sh2-quiet"><span className="t">Repetitions</span><span className="n">{repeats.length}</span></div>
                  <div className="pad-x"><div className="card list-card-ruled">
                    {repeats.map((t) => (
                      <div {...pressable(() => onOpenTask?.(t.id))} className="task-row p2" key={t.id}>
                        <RowMark kind="task" /><div className="task-title">
                          <span className="task-name">{titleCase(t.data.text)}</span>
                          <div className="r-k"><span className="r-goal r-cat">{repetitionsLine(t.data.doneCount)}</span></div>
                        </div>
                      </div>
                    ))}
                  </div></div>
                </>
              )}
              {rec.recent.length > 0 && (
                <>
                  {/* DONE THIS WEEK, not "This Week" (Dave 2026-09-14, on the
                      health page's hierarchy). The training section at the top
                      of this page is also called This Week, so the page had
                      two identical headings over two unrelated subjects --
                      sessions up there, finished tasks down here. The heading
                      now says which one it is. */}
                  <div className="sh2 sh2-quiet"><span className="t">Done This Week</span><span className="n">{rec.recent.length}</span>
                    {!weekOpen && dayGroups.length > 2 && <button className="see-all" onClick={() => setWeekOpen(true)}>See All</button>}</div>
                  {/* One card, the day at the right edge (2026-09-13): a
                      card per day made two ticks cost half a screen. */}
                  <div className="pad-x"><div className="card list-card-ruled">
                    {shownGroups.flatMap((g) => g.rows.map((r) => (
                      <div {...pressable(() => setPeek({ kind: "task", id: r.id }))} className="task-row p2 completed" key={r.key}>
                        <div className="task-check-tap"><div className="task-check done" /></div>
                        <KindGlyph kind="task" />
                        <div className="task-title"><span className="task-name">{titleCase(r.text)}</span></div>
                        <span className="h-when">{g.day}</span>
                      </div>
                    )))}
                  </div></div>
                </>
              )}
              {notes.length > 0 && (
                <>
                  <div className="sh2 sh2-quiet"><span className="t">Notes</span><span className="n">{notes.length}</span></div>
                  <div className="pad-x"><div className="card list-card-ruled">
                    {notes.map((n) => noteLine(n, "p2"))}
                  </div></div>
                </>
              )}
            </>;
  return (
    // THE HEALTH PAGE WEARS THE RULINGS (2026-09-02, Check, Health, Stop):
    // glass cards, quiet caps heads, ruled rows, and its own composition
    // (HealthBody). The gym's own screens wear the rulings too now (the
    // training skin retired 2026-09-03). Other categories keep the app's
    // default card.
    // .wo-screen on the Health hub only: the board's geometry (screen 6), scoped in ruled.css with the gym's five screens.
    <div className={"screen ruled" + (kind === "health" ? " health-ruled wo-screen" : " area-ruled")}>
      <div className="nav-bar">
        <BackPill label={leave.label} onClick={leave.onBack} />
        <div className="nav-title" />
        <button className="nav-action-text" onClick={() => setSheet({ kind: "edit" })}>Edit</button>
      </div>
      {/* THE AREA OPENS IN HAiGEN'S WORDS (the remodel's finish, Alfred 2026-12-19, on Dave's walk: "Health is the old workout page";
          audit items 6, 11 and 14). The stack's opening on every area page: the area's name large and one sentence about what HAiGEN
          sees there; on Health, the week read to him in words (today/healthBrief, the Briefing's own lines). The working tool below
          (his program, his week, his lifts) stays as the audit kept it. */}
      {(() => {
        const words = areaWords(categoryId, allTasks, samples, today, nowMs);
        const brief = kind === "health" ? healthBrief(workouts, metricDefs, metricLogs, today) : [];
        const next = words.next ? `, and next is ${titleCase(words.next)}` : "";
        // NOTHING IS WAITING HERE stood over a workout on today's calendar and two reminders still open (Dave's critique order, 24 December 2026).
        const todays = upcoming.filter((e) => e.date === today);
        const at = todays[0]?.start ? `${fmtTime(todays[0].start).time} ${fmtTime(todays[0].start).ap}` : "";
        const openRem = allTasks.filter((t) => !t.data.done && isIn(t.data, categoryId) && t.data.reminder && !isDone(t.data.reminder, today)).length;
        const lead = words.late > 0 ? `Here, ${words.late === 1 ? "one thing is" : `${words.late} things are`} late${next}.`
          : words.due > 0 ? `Here, ${words.due === 1 ? "one thing is" : `${words.due} things are`} due today${next}.`
            : words.next ? `Nothing is late here${next}.` : todays.length > 0 ? `${todays.length === 1 ? "One thing is" : `${todays.length} things are`} on the calendar here today: ${titleCase(todays[0]!.title)}${at ? ` at ${at}` : ""}${todays.length > 1 ? " is first" : ""}.`
              : kind === "health" && brief.length > 0 ? "Here is your week in words." : openRem > 0 ? `Nothing is late here. ${openRem === 1 ? "One reminder is" : `${openRem} reminders are`} still open today.` : "Nothing is late or due here.";
        return (
          <>
            <section className={"core-hero" + (kind === "health" ? "" : " role-" + cat.data.color)}>
              <div className="core-micro">{kind === "health" ? "Your Health" : "Your Area"}</div>
              <h1 className="core-title">{cat.data.name}</h1>
              <p className="core-lead">{lead}</p>
            </section>
            {brief.length > 0 && (
              <section className="core-sect">
                <div className="core-secthead"><h2 className="core-h2"><span>This Week</span></h2></div>
                <div className="core-lines">{brief.map((r) => <CoreLine key={r.id} mark={kindMark("gym")} title={r.title} facts={r.facts} />)}</div>
              </section>
            )}
          </>
        );
      })()}

      {prompts[0] && (
        <ContextPromptSheet item={prompts[0]} eyebrow={"Opening " + cat.data.name} onOpenLinked={doorFor(prompts[0].data.reminder?.linkedItem)}
          onContinue={(id) => void writePrompt(id, shownNow)} onSnooze={(id) => void writePrompt(id, snoozedForADay)}
          onTurnOff={(id) => void (async () => {
            setAllTasks((prev) => prev.map((x) => (x.id === id && x.data.reminder ? { ...x, data: { ...x.data, reminder: { ...x.data.reminder, contextTrigger: undefined } } } : x)));
            await attemptWrite(() => tasksSvc.clearPrompt(id));
          })()} />
      )}
      {autoOpenLog && kind === "health" && (
        <RunOnce key={logNonce ?? 0} run={() => {
          switch (autoOpenLog) {
            case "bedtime": setHealthScreen("lightsOut"); break;
            case "meal": setHealthScreen("meal"); break;
            case "checkin": setHealthScreen("checkin"); break;
            case "effort": setHealthScreen("callIt"); break;
            case "discomfort": setHealthScreen("pointAtIt"); break;
            case "medication": setMedPage(true); break;
            case "water": if (water) water.onPlus(); else setMetricSheet({ kind: "add" }); break;
            default: break;
          }
          onLogConsumed?.();
        }} />
      )}

      {paused && (
        <div className="pad-x"><div className="card">
          {/* Row tap (Dave 2026-09-15): the banner's only verb is Wake Up. */}
          <div className="row" {...pressable(() => void wakeUp())}>
            <div className="row-grow"><div className="conn-name">Paused for Now</div></div>
            {/* BRAIN-F-12 (2026-09-05): Wake Up did nothing and said nothing
                when the write failed; the banner just stayed. */}
            {/* Clean rows (Dave 2026-10-05): no capsule; the banner is asking now, so its one action is the quiet word. */}
            <RowCtxAction when label="Wake Up" onAct={() => void wakeUp()} />
          </div>
        </div></div>
      )}

      {kind === "health" && healthView === "insights" ? (
        <InsightsPage
          view={healthView}
          onView={setHealthView}
          today={today}
          workouts={workouts}
          metricDefs={metricDefs}
          metricLogs={metricLogs}
          logs={{ callIt, pointAtIt, meals, tookIt, checkins }}
          muscleMap={muscleMap}
          cards={insightCards}
          onOpenLift={(lift) => { setGymLift(lift); setGymOpen(true); }}
          onOpenWorkout={(id) => { setGymWorkoutId(id); setGymOpen(true); }}
          onOpenAllData={(category, period) => showData(category, period.key, null, period)}
          onAssignMuscles={(untagged) => setAssignOpen(untagged)}
          onExport={(period) => setExportOpen({ period, category: "all" })}
        />
      ) : kind === "health" && healthView === "data" ? (
        <AllDataPage
          view={healthView}
          onView={setHealthView}
          records={records}
          filter={allDataFilter}
          onFilter={setAllDataFilter}
          today={today}
          scrollRef={allDataScroll}
          onOpen={openRecord}
          onDelete={deleteRecord}
          onExport={() => setExportOpen({ period: allDataFilter.period ?? periodFor("90d", today), category: allDataFilter.category })}
          onLog={() => setLogOpen(true)}
          pendingCount={pendingCount}
        />
      ) : kind === "health" ? (
        <HealthBody
          program={currentProgram(programs)}
          libraryPrograms={libraryPrograms}
          workouts={workouts}
          overview={weekOverview}
          today={today}
          isEvening={new Date().getHours() >= 17}
          gymEvent={gymDoor ? { start: gymDoor.start } : null}
          findings={healthFindings}
          live={liveHero}
          onResume={() => setGymOpen(true)}
          onStart={(dayId) => { setGymStartDay(dayId); setGymStartBudget(null); setGymOpen(true); }}
          // Adjust Time opens the fit sheet already priced to a shorter
          // budget: every lever and its saving is previewed there, and
          // nothing starts until its own Start is tapped.
          onAdjustTime={(dayId) => { setGymStartDay(dayId); setGymStartBudget(30); setGymOpen(true); }}
          // Quick Log (Dave 2026-10-16): the two other ways to log, two taps from the card where Start lives.
          onSameAsLastTime={() => { setGymQuick("repeat"); setGymOpen(true); }}
          onLogPast={() => { setGymQuick("backdate"); setGymOpen(true); }}
          onOpenGym={() => setGymOpen(true)}
          onOpenRecords={openRecords}
          onOpenFinding={openFinding}
          // THE THREE DOORS (Cowork 2026-09-14, Dave: "Exercises must open the
          // complete library in one tap"). Exercises is the library page,
          // History opens on its sessions segment.
          onOpenExercises={() => { setGymLibrary(true); setGymOpen(true); }}
          onOpenHistory={() => { setGymHistory("sessions"); setGymOpen(true); }}
          // Recent Workouts (the workout-first Health page, 2026-10-10): a
          // row opens that workout, the same door Insights' rows use.
          onOpenWorkout={(id) => { setGymWorkoutId(id); setGymOpen(true); }}
          logActions={logActions}
          onOpenSettings={() => setHealthSettingsOpen(true)}
          // Projects, Goals Here, Coming Up, Up Next: the SAME block every
          // other area page renders, handed in rather than re-declared, so
          // the health page cannot show two of any of them (Dave 2026-09-10).
          sections={areaSections}
          more={<>{healthMore}{areaAdd}</>}
          view={healthView}
          onView={setHealthView}
        />
      ) : null}
      {/* (The health page gets areaSections through HealthBody's `sections`
          prop, so it lands above the quiet tail instead of after it, and there
          is exactly one render of it. Dave 2026-09-10: "there's duplicate add
          buttons on the page".) */}
      {kind !== "health" && (
        <>
      {/* THE AREA PAGE WEARS THE RULINGS (Brain onto the rulings, Dave
          2026-09-02, picked "Today's own tiles, then the receipt" and "The
          quiet caps head every ruled page wears"). Under the name: the home
          page's quiet number tiles, each earning its place with a real
          number (zeros go silent, 2026-08-25), then This Week as a card of
          done rows under one day divider each. Then the quiet caps head
          every ruled page wears over the rows the rest of the app already
          has: the Schedule's event row, the Projects lens's pie row, the
          goal row, the task row with its check and swipe, the note row. The
          filled section tiles and the tinted stat tiles are gone.
          AMENDED 2026-09-26 (§AM, the Colour Key): done is the key's green, so
          the done tile wears the green tile Today's goals tile wears. Events
          and the week-on-week delta carry no state and stay quiet; pushed is
          amber, work that needs you soon. */}
      {(receipt.done > 0 || receipt.events > 0 || pushedWeek > 0 || rec.lastWeek > 0) && (
        <div className="pad-x"><div className="stat-tiles area-tiles">
          {receipt.done > 0 && <span className="stat-tile st-goal"><span className="st-n">{receipt.done}</span><span className="st-w">done</span></span>}
          {receipt.events > 0 && <span className="stat-tile st-quiet"><span className="st-n">{receipt.events}</span><span className="st-w">{receipt.events === 1 ? "event" : "events"}</span></span>}
          {pushedWeek > 0 && <span className="stat-tile st-warn"><span className="st-n">{pushedWeek}</span><span className="st-w">pushed</span></span>}
          {rec.lastWeek > 0 && <span className="stat-tile st-quiet"><span className="st-n">{(receipt.done - rec.lastWeek >= 0 ? "+" : "") + (receipt.done - rec.lastWeek)}</span><span className="st-w">vs last week</span></span>}
        </div></div>
      )}
      {ahLine && (
        <div className="pad-x"><div className="area-facts">
          <div className="area-fact">{ahLine}</div>
        </div></div>
      )}
      {/* A LEARNED PATTERN IS A NOTICE WITH ONE DECISION (Dave's pick,
          2026-09-26: "Most gets done on Wednesdays" read flat, a statistic
          with nothing to do about it). The app's one notification
          component: the calendar in the area's colour, "Wednesdays Get the
          Most Done", the count it rests on with white numbers (record.ts's
          own numbers, never a guess), and one red capsule that lines this
          area's undated open tasks up for the next such day, with Undo. It
          shows only when there is something to line up (§R.4: no dead
          ends), and a long-press tunes it like every other automation. */}
      {learnedDay && (
        <div className="pad-x heads-up-stream stream-grouped one-ask-row"><div className="card stream-card">
          <NoticeCard
            icon={<CalendarGlyph />}
            tone={"cat-fg-" + cat.data.color}
            title={`${DOW_PLURAL[learnedDay.dow]} Get the Most Done`}
            // One fact, so a plain run (the numbers white, the rest the
            // line's grey), not a .facts line: the stacked card lets a plain
            // run wrap at large type where a facts line would clip its last
            // word ("Done on Wed...").
            sub={<span><Nums text={lineCase(`${learnedDay.count} of ${learnedDay.total} done on ${DOW_PLURAL[learnedDay.dow]}`)} /></span>}
            action={{ label: `Line Up ${learnedDay.lineUp.length} for ${DOW_FULL[learnedDay.dow]}`, onClick: () => void lineUpForDay() }}
            // The capsule names the count and the day ("Line Up 3 for
            // Wednesday", Dave's words), which is too long to sit beside a
            // title on a 390 screen without crushing it to "Wedne..."; the
            // stacked form puts it full-width under the words, and the card
            // is not the uniform one-line row (that form caps the capsule at
            // 9.5rem beside a nowrap title, which is the crush this avoids).
            stack
            uniform={false}
            onOpen={() => upNextRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            automation="learned-day"
            // Less and Never only (2026-10-04): the card is not in Today's
            // stream, so no reader ever lifted it for a "more" rule.
            tuneChoices={["less", "never"]}
            onTune={(choice) => void tune("learned-day", choice, `${DOW_PLURAL[learnedDay.dow]} Get the Most Done`)}
          />
        </div></div>
      )}
      {areaEmpty ? (
        <div className="pad-x"><div className="empty-state empty-compact">
          <div className={"empty-icon cat-fg-" + cat.data.color}>{catIcon(cat.data.icon)}</div>
          <div className="empty-title">{titleCase(`nothing in ${cat.data.name} yet`)}</div>
          <div className="empty-sub">{titleCase("add a task, an event, a project or a goal and it lands here")}</div>
          <button type="button" className="pill-act" onClick={() => setSheet({ kind: "add" })}>Add</button>
        </div></div>
      ) : areaSections}

      {rec.recent.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">This Week</span><span className="n">{rec.recent.length}</span>
            {!weekOpen && dayGroups.length > 2 && <button className="see-all pill-action" onClick={() => setWeekOpen(true)}>See All</button>}</div>
          <div className="pad-x">
            {shownGroups.map((g) => (
              <div key={g.day}>
                <DayDivide label={g.day} />
                <div className="card list-card-ruled">
                  {g.rows.map((r) => (
                    <div {...pressable(() => setPeek({ kind: "task", id: r.id }))} className="task-row p2 completed" key={r.key}>
                      <div className="task-check-tap"><div className="task-check done" /></div>
                      <KindGlyph kind="task" />
                      <div className="task-title"><span className="task-name">{titleCase(r.text)}</span></div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {repeats.length > 0 && (
        <>
          {/* What keeps happening here: how many times this category's
              recurring work has actually been done. Scoreboard, not a to-do
              list, and a count rather than a run (BAN-1). */}
          <div className="sh2 sh2-quiet"><span className="t">Repetitions</span><span className="n">{repeats.length}</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {repeats.map((t) => (
              <div {...pressable(() => onOpenTask?.(t.id))} className="task-row p2" key={t.id}>
                <RowMark kind="task" /><div className="task-title">
                  <span className="task-name">{titleCase(t.data.text)}</span>
                  <div className="r-k"><span className="r-goal r-cat">{repetitionsLine(t.data.doneCount)}</span></div>
                </div>
              </div>
            ))}
          </div></div>
        </>
      )}

      {(kind === "people" || (isOrg && catPeople.length > 0)) && (
        <>
          {/* The point of a Family page is the family (2026-08-10, Dave:
              "actual features with real value not a place for tasks"). The
              people tagged to this category, with the two facts a person page
              can act on: a birthday coming, and how long since you talked
              (derived from Gmail when connected, silent when not). Orgs get
              the same section when they have tagged people (clients, a team);
              on an org it stays hidden while empty instead of nagging. */}
          {/* Open Contacts is a door out of the section, and the head's one action is a capsule on every page (Dave 2026-10-05,
              D1/D9: one action style in section heads; the review: it was bare red text beside two capsules on Family). */}
          {catPeople.length > 0 && <div className="sh2 sh2-quiet">
            <span className="t">{isOrg ? "People" : "Your People"}</span>{catPeople.length > 0 && <span className="n">{catPeople.length}</span>}
            {onOpenContacts && <button type="button" className="see-all pill-action" onClick={onOpenContacts}>Open Contacts</button>}
          </div>}
          {catPeople.length > 0 && <div className="pad-x"><div className="card list-card-ruled shell-rows">
            {catPeople.map((p) => {
              const bday = bdayById.get(p.id);
              const last = contact[p.id];
              const wrow = waitingBy[p.id];
              const quiet = last != null && isQuiet(last, nowMs);
              // ONE RUN PER FACT (§AM, 2026-09-26). The relationship and the
              // state were one grey run joined by baked middots ("Client ·
              // Waiting on their reply · 3 days"). The relationship is the
              // row's one grey now, and the state wears its meaning: a
              // birthday today or tomorrow and a line gone quiet need him
              // soon, so amber; a later birthday and a plain last-talked are
              // neutral times, so small caps.
              //
              // A REPLY OWED WEARS THE MAIL LADDER (2026-09-26). The wait age
              // is the same fact the rail, the wait card and the ledger show,
              // so it takes their one ladder (toneFor): a firm wait red, a
              // direct one amber, a gentle one a neutral time in small caps.
              // It was amber at any age, so "8 days" read amber here and red
              // nowhere, or the reverse, depending on the screen. The ladder
              // climbs on nudges as well as days (one sent is direct, two is
              // firm), so the count goes in too, exactly as the rail passes
              // it: a 3-day wait chased twice is red there and red here.
              //
              // THE STATE LEADS AND STAYS SHORT (sweep r2 #5, 2026-09-26). A
              // facts line never clips a word: the short toned fact goes
              // first and the free-text relationship last, where it is the
              // one that gives way. Beside the Nudge pill the line is 179px
              // at 390, so "Waiting 12 days on their reply" wrapped onto a
              // line of its own and ellipsized there. The pill already says
              // who owes the next move, so the wait is "Waiting 12 days".
              // Gone quiet is said the way the person page says it: the same
              // last-talked words, in the key's amber (stalled needs him),
              // not a "Gone quiet:" prefix in front of them.
              const waitTone = wrow ? waitRung(wrow.waitingDays, loadNudgeCounts()[wrow.threadId] ?? 0) : null;
              const state: { text: string; tone: "red" | "warn" | "date" } | null =
                bday ? (bday.inDays <= 1
                  ? { text: bday.inDays === 0 ? "Birthday today" : "Birthday tomorrow", tone: "warn" }
                  : { text: lineCase(`Birthday ${bday.label}`), tone: "date" })
                : wrow ? { text: lineCase(`Waiting ${wrow.waitingDays} ${wrow.waitingDays === 1 ? "day" : "days"}`),
                    tone: waitTone === "firm" ? "red" : waitTone === "direct" ? "warn" : "date" }
                : last != null ? { text: lineCase(`Last talked ${agoLabel(last, nowMs)}`), tone: quiet ? "warn" : "date" }
                : null;
              const nudgeable = !!p.data.email && (quiet || !!wrow);
              return (
                // A reply owed, or a line gone quiet, is a row whose moment has come: Nudge is its swipe-left AND the one
                // quiet word on it (Dave 2026-10-05, locked), never a capsule; the tap opens the person.
                <RowShell key={p.id} verb={nudgeable ? { label: "Nudge", run: () => void nudge(p) } : undefined}>
                <div {...pressable(() => setPeek({ kind: "person", id: p.id }))} className="task-row p2 person-row-ruled">
                  <div className="task-check-tap"><div className={"av " + avatarClass(p.data.color)}>{personInitials(p.data.name)}</div></div>
                  <div className="task-title">
                    <span className="task-name">{p.data.name}</span>
                    {(p.data.relationship || state) && (
                      <div className="r-k">
                        {state && (state.tone === "date"
                          ? <span className="fact date">{state.text}</span>
                          : <span className={"r-goal fact " + state.tone}>{state.text}</span>)}
                        {p.data.relationship && <span className="r-goal r-cat">{p.data.relationship}</span>}
                      </div>
                    )}
                  </div>
                  {nudgeable
                    ? <RowCtxAction when label={nudging === p.id ? "Drafting" : "Nudge"} ariaLabel={"Nudge " + p.data.name} onAct={() => { if (nudging !== p.id) void nudge(p); }} />
                    : CHEV}
                </div>
                </RowShell>
              );
            })}
          </div></div>}
        </>
      )}


      {notes.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Notes</span><span className="n">{notes.length}</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {notes.map((n) => noteLine(n, "p2 note-row"))}
          </div></div>
        </>
      )}
      {!areaEmpty && areaAdd}
        </>
      )}
      <div className="screen-foot" />
      {askNote.sheet}

      {/* THE SAME SHEET EVERYWHERE (Dave 2026-09-09: "task modals need to
          include events and goals as well"). This one was handing over
          categories and events and no projects, so the area page was the one
          door where a new task could not be filed to the project it belongs
          to, and the derived Goal row had nothing to derive from. */}
 {sheet.kind === "add" && (
        <RowActionSheet title={"Add to " + cat.data.name} onCancel={() => setSheet({ kind: "closed" })} actions={[
          { label: "Add Task", onPick: () => setSheet({ kind: "task" }) },
          { label: "Add Event", onPick: () => setSheet({ kind: "event" }) },
          { label: "Add Project", onPick: () => setSheet({ kind: "project" }) },
          { label: "Add Goal", onPick: () => setSheet({ kind: "goal" }) },
        ]} />
      )}
      {sheet.kind === "task" && (
        <TaskSheet mode="new" categories={sheetCats} events={sheetEvents(allEvents, today)}
          projects={sheetProjects(projects, goals)}
          people={sheetPeople(allPeople)}
          goals={sheetGoals(goals)}
          /* saveTask writes draft.reminder, so a clock time in the words is read here (rule 3, 2026-10-17), as TasksFlow does. */
          readsReminder
          initial={{ category: categoryId }} onSave={saveTask} onCancel={() => setSheet({ kind: "closed" })} />
      )}
      {sheet.kind === "project" && (
        <ProjectSheet mode="new" categories={allCats} goals={goals} initial={{ category: categoryId, ...(sheet.goalId ? { goalId: sheet.goalId } : {}) }}
          onSave={async (d) => {
            const ok = await attemptWrite(() => projectsSvc.create(d));
            if (!ok) return false;
            setSheet({ kind: "closed" });
            await reload();
            return true;
          }}
          onCancel={() => setSheet({ kind: "closed" })} />
      )}
      {sheet.kind === "event" && (
        <EventSheet
          mode="new"
          categories={sheetCats}
          projects={sheetProjects(projects, goals)}
          people={sheetPeople(allPeople)}
          initial={{ date: today, category: categoryId }}
          onSave={async (d) => {
            // Field for field with ScheduleFlow's own createEvent. This call
            // used to pass seven of EventSheet's eighteen, so an event made
            // from an area could be given a meeting link, a weekday set,
            // travel time or the Training Door and lose every one on Save.
            let made: string | null = null;
            const ok = await attemptWrite(async () => {
              made = await schedule.createEvent(d.title, {
                date: d.date, start: d.start, end: d.end || undefined, category: d.category,
                location: d.location || undefined, recurrence: d.recurrence === "none" ? undefined : d.recurrence,
                until: d.until || undefined, days: d.days, interval: d.interval, nth: d.nth,
                travelMin: d.travelMin ?? undefined, bufferMin: d.bufferMin ?? undefined,
                url: d.url, notes: d.notes,
                projectId: d.projectId || undefined,
                personId: d.personId || undefined,
                remindMin: d.remindMin ?? undefined,
                zone: d.zone || undefined,
              });
              if (made && d.gym) await schedule.editGymDoor(made, true);
            });
            if (!ok) return false;
            setSheet({ kind: "closed" });
            await reload();
            return true;
          }}
          onCancel={() => setSheet({ kind: "closed" })} />
      )}
      {sheet.kind === "goal" && (
        <GoalSheet mode="new" categories={allCats} initial={{ title: "", state: "on_track", tags: [categoryId] }}
          onSave={async (d) => {
            const ok = await attemptWrite(() => goalsSvc.create(d));
            if (!ok) return false;
            setSheet({ kind: "closed" });
            await reload();
            return true;
          }}
          onCancel={() => setSheet({ kind: "closed" })} />
      )}
      {sheet.kind === "edit" && (
        <CategorySheet mode="edit"
          initial={{ name: cat.data.name, color: cat.data.color, icon: cat.data.icon ?? "folder", kind: cat.data.kind, season: cat.data.season, workHours: cat.data.workHours, private: cat.data.private }}
          onSave={async (d: CategoryDraft) => {
            const ok = await attemptWrite(() => catsSvc.update(categoryId, { name: d.name, color: d.color, icon: d.icon, kind: d.kind, season: d.season, workHours: d.workHours, private: d.private }));
            if (!ok) return false;
            setSheet({ kind: "closed" });
            onChanged?.();
            await reload();
            return true;
          }}
          // BRAIN-F-10 (2026-09-05, fork option A): Undo restores the area
          // under its ORIGINAL id, so every task, note, event, project and
          // person that carried it is tagged again and the org's Paused /
          // Work Hours settings and its kind come back with it. create()
          // minted a new id and took three fields, which is why the area used
          // to return empty.
          deleteCost={deleteCost}
          onDelete={async () => {
            const gone = cat ? { ...cat.data } : null;
            // The cost line above says "Untags N Tasks, Notes, Projects,
            // People". Until today nothing untagged any of them: the area
            // row went and every one kept pointing at an id that no longer
            // resolves.
            let prior: Unfiled = { tasks: [], events: [], notes: [], projects: [], people: [] };
            const ok = await attemptWrite(async () => {
              prior = await unfileArea(categoryId, tasksSvc, schedule, notesSvc, projectsSvc, peopleSvc);
              await catsSvc.remove(categoryId);
            });
            if (!ok) return;
            onChanged?.();
            onBack();
            showToast({
              message: "Area Deleted",
              actionLabel: "Undo",
              onAction: async () => {
                // The area returns under its own id, so the rows go back
                // exactly where they were rather than approximately.
                if (gone) await attemptWrite(() => catsSvc.restore(categoryId, gone));
                await attemptWrite(() => refileArea(prior, tasksSvc, schedule, notesSvc, projectsSvc, peopleSvc));
                onChanged?.();
              },
            });
          }}
          onCancel={() => setSheet({ kind: "closed" })} />
      )}

      {logOpen && (
        <ActionSheet title="Log Something" actions={logActions.map((a) => ({ label: a.label, onClick: a.onPick }))} onClose={() => setLogOpen(false)} />
      )}
      {exportOpen && (
        <ExportSheet records={records} workouts={workouts} sleepDef={sleepDefH} logs={metricLogs} today={today} period={exportOpen.period} category={exportOpen.category} onClose={() => setExportOpen(null)} />
      )}
      {assignOpen && (
        <AssignMusclesSheet untagged={assignOpen} current={readGymSettings().muscleByKey ?? {}} onSave={saveMuscles} onClose={() => setAssignOpen(null)} />
      )}
      {metricSheet?.kind === "log" && (() => {
        const logDay = metricSheet.date ?? today;
        const existingLog = metricLogs.find((l) => l.data.metricId === metricSheet.def.id && l.data.date === logDay);
        // A goal makes sense on a number moving toward or away from
        // somewhere (weight, minutes slept) and not on a yes/no or a 1-5
        // scale, which has no "target" that means anything more than the
        // scale itself already says.
        const goalable = metricSheet.def.data.type === "number" || metricSheet.def.data.type === "minutes";
        const metricGoal = goalable
          ? goals.find((g) => g.data.state !== "achieved" && g.data.measure?.kind === "metric" && (g.data.measure as MetricMeasure).metricId === metricSheet.def.id)
          : undefined;
        const goalLine = metricGoal ? metricMeasureState(metricGoal.data.measure as MetricMeasure, metricLogs).line : null;
        return (
          <MetricLogSheet
            def={metricSheet.def}
            date={logDay}
            initial={existingLog}
            goalLine={goalLine}
            onSetGoal={goalable ? () => setMetricGoalFor(metricSheet.def) : undefined}
            onSave={(value) => void metricWrite(() => metricsSvc.logMetric(metricSheet.def.id, logDay, value), () => setMetricSheet(null))}
            // B3-8 (2026-09-04): removeLog existed, tested, with no caller.
            // Undo re-logs the same value, matching every other delete's Undo.
            // BRAIN-F-15 (2026-09-05): the receipt lives INSIDE metricWrite's
            // success callback. Outside it, a failed delete showed both
            // "Log deleted · Undo" and "Couldn't save that metric", and the
            // Undo then re-logged a value that had never been removed.
            onDelete={existingLog ? () => {
              const kept = { ...existingLog.data };
              void metricWrite(() => metricsSvc.removeLog(existingLog.id), () => {
                setMetricSheet(null);
                showToast({
                  message: "Log Deleted",
                  actionLabel: "Undo",
                  onAction: () => void metricWrite(() => metricsSvc.logMetric(kept.metricId, kept.date, { value: kept.value, yes: kept.yes })),
                });
              });
            } : undefined}
            onCancel={() => setMetricSheet(null)}
          />
        );
      })()}
      {metricGoalFor && (() => {
        const def = metricGoalFor;
        const goal = goals.find((g) => g.data.state !== "achieved" && g.data.measure?.kind === "metric" && (g.data.measure as MetricMeasure).metricId === def.id);
        const latest = metricLogs.filter((l) => l.data.metricId === def.id).sort((a, b) => a.data.date.localeCompare(b.data.date)).pop();
        return (
          <MetricGoalSheet
            metricId={def.id}
            metricName={def.data.name}
            unit={def.data.unit}
            currentValue={latest?.data.value}
            {...(goal ? { initial: { title: goal.data.title, measure: goal.data.measure as MetricMeasure, ...(goal.data.by ? { by: goal.data.by } : {}) } } : {})}
            healthCategoryIds={[categoryId]}
            onSave={async (data) => {
              const ok = await attemptWrite(() => (goal ? goalsSvc.update(goal.id, data) : goalsSvc.create(data)));
              if (!ok) return;
              setMetricGoalFor(null);
              await reload();
            }}
            {...(goal ? {
              onDelete: async () => {
                // Reversible without a confirm, like every other delete in
                // this app: create() takes an explicit id, so Undo puts back
                // the SAME goal rather than a copy of it.
                const snapshot = goal.data;
                const goalId = goal.id;
                const ok = await attemptWrite(() => goalsSvc.remove(goalId));
                if (!ok) return;
                setMetricGoalFor(null);
                await reload();
                showToast({
                  message: "Goal Deleted",
                  actionLabel: "Undo",
                  onAction: () => void (async () => {
                    const back = await attemptWrite(() => goalsSvc.create(snapshot, goalId));
                    if (back) await reload();
                  })(),
                });
              },
            } : {})}
            onCancel={() => setMetricGoalFor(null)}
          />
        );
      })()}
      {metricSheet?.kind === "add" && (
        <AddMetricSheet
          defs={metricDefs}
          onEnablePreset={(preset) => void metricWrite(() => metricsSvc.createDef(newMetricDefData(preset.name, preset.type, preset.unit, preset.key, today, metricDefs.length)))}
          onToggleHidden={(def) => void metricWrite(() => metricsSvc.updateDef(def.id, { hidden: !def.data.hidden }))}
          onCreateCustom={(name, type, unit) => void metricWrite(() => metricsSvc.createDef(newMetricDefData(name, type, unit || undefined, undefined, today, metricDefs.length)))}
          // THE DAILY PULSE (handoff item 11, option A). One tap turns on the
          // four the pulse is made of. pulsePlan splits the work because "not
          // on" is two different states: a key with an existing def is
          // un-hidden and keeps its logged history, and only a key with no def
          // at all is created. Creating a second def for a hidden one would
          // strand the first one's history, which is the opposite of HIDE,
          // NEVER DELETE.
          onEnablePulse={() => void metricWrite(async () => {
            const plan = pulsePlan(metricDefs);
            let order = metricDefs.length;
            for (const d of plan.unhide) await metricsSvc.updateDef(d.id, { hidden: false });
            for (const p of plan.create) await metricsSvc.createDef(newMetricDefData(p.name, p.type, p.unit, p.key, today, order++));
            return true;
          })}
          onCancel={() => setMetricSheet(null)}
        />
      )}
      {/* A person on an area's page is read in the one sheet first (his pick, detail B), here, over the page he is on. Edit goes on to
          the contact's own page. */}
      {peek && <RecordDoor open={peek} onClose={() => setPeek(null)} onChanged={() => void reload()}
        onEdit={(r) => { setPeek(null); if (r.kind === "person") onOpenPerson?.(r.id); else if (r.kind === "task") onOpenTask?.(r.id); else if (r.kind === "event") onOpenEvent?.(r.id); }} />}
    </div>
  );
}

// One effect, on mount, for a page whose hooks all sit above its first
// early return: the log a reminder asked for opens once the page is up.
function RunOnce({ run }: { run: () => void }) {
  useEffect(() => { run(); }, []);
  return null;
}
