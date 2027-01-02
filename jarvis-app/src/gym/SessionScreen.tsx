import SwipeAway from "../shared/SwipeAway";
import { KindGlyph } from "../shared/anatomy";
import { LineGlyph } from "../shared/lineIcons";
import { openingFor } from "./opening";
import { SAID, askAgain, askChange, askFar, askReps, askRows, askSave, askTakeOff, askTwin, askUnit } from "./spokenLines";
import { SPOKEN_SAVE, type SpokenSave } from "./spokenSave";
import { useSetTalk } from "./useSetTalk";
import { oddSet, readHeard, twinReps, type SaidSet } from "./heardSet";
import { BigNumbers, DidIt, Field, LiveIcon, Marks, NumberPad, Pair, SetLine, StopTalk, TalkButton, useOnline, type NumKey, type NumPart } from "./LiveParts";
import WholeWorkout from "./WholeWorkout";
import { describeRows, type SpokenRow, type VoiceLift } from "./spokenWorkout";
import { Fragment, useEffect, useRef, useState } from "react";
import BackPill from "../shared/BackPill";
import { EQUIPMENT_LABEL, loadCalcFor, loadStyleOf, plateMath, styleSummary, weightLabel, weightStep, type LoadStyle } from "./equipment";
import { MUSCLE_LABEL } from "./muscles";
import MusclePickSheet, { type MusclePick } from "./MusclePickSheet";
import type { Exercise, MeasureKind, ProgramDay, SetEntry, SetLog, Workout } from "./types";
import { elapsedMs, type LiveSession } from "./liveSession";
import { nowDraftStore, readNowDraft, waitStore, writeNowDraft } from "./sessionDrafts";
import { overBudgetMin, nextLever, projectFinishMs, estimateDaySec, type FitPlan } from "./fit";
import { liftTitle, lineCase, workoutTitle } from "../shared/casing";
import { spanLabel } from "../shared/duration";
import { REST_FLOOR_SEC } from "./pacing";
import GymSwipeRow from "./GymSwipeRow";
import { shortSet, logButtonLabel, entryNoun, formatSet, fieldsFor, inUnit, isLoggable, notLoggableWhy } from "./measures";
import { fieldsOf, withDraft, type SetDraft } from "./nextSet";
import { newSetId, blankEntry, duplicateEntry, entryFrom, uniformStrip } from "./strip";
import { bestBefore, isSessionPR, lastHeader, lastWarmupsFor } from "./prs";
import { readGymSettings, rackFrom, overloadApplyOf, type CreatedLift } from "./settings";
import { readHealthSettings } from "../health/settings";
import { rackIn, rampFor, scaleWarmups, startsInWarmUp, warmupSeed } from "./ramp";
import { readClassStore, type Classification } from "./classify";
import { exerciseFromEntry } from "./fromLibrary";
import { suggestFor, fillable, planRangeOf, stallAnswer, type Suggestion } from "./progression";
import { StallQuestion, LighterQuestion } from "./PlanQuestion";
import HowSuggestionsSheet from "./HowSuggestionsSheet";
import VoiceSetSheet from "./VoiceSetSheet";
import { groupLabels, fillerFor, nextInGroup, nextTurnInGroup, groupOf, roundRestFor } from "./groups";
import { isLiveGroup, sessionExercises } from "./liveGroups";
import { useBarClearance } from "../shared/useBarClearance";
import type { LibraryEntry } from "./library";
import { newExerciseKey } from "./library";
import RestTimer, { RestLine } from "./RestTimer";
import ConditioningFace from "./ConditioningFace";
import CondReceipt from "./CondReceipt";
import { condResultEntry } from "./conditioning";
import LibraryPickSheet from "./LibraryPickSheet";
import PlateSheet from "./PlateSheet";
import LoadSheet from "./LoadSheet";
import ExerciseSheet from "./ExerciseSheet";
import ActionSheet, { PickSheet, type SheetAction, type PickItem } from "./ActionSheet";
import SetSheet from "./SetSheet";
import { setCount, workNumbers } from "./stateWord";
import { fmtTime } from "../schedule/calendar";
import MusicChip from "../music/MusicChip";
import { showToast } from "../shared/toast";
import { monthDay } from "../money/bills";
import { useWakeLock } from "../shared/useWakeLock";

const CHEV = (
  <div className="chev" />
);

// H-52 (Health Push B, 2026-09-12): the time the athlete has actually been in
// the gym, parked time excluded. Its own second tick, so one number does not
// re-render the whole screen once a second; visibilitychange re-reads the
// clock the moment the app is foregrounded, the RestTimer's own lesson.
function ElapsedClock({ live }: { live: LiveSession }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, []);
  const s = Math.floor(elapsedMs(live, now) / 1000);
  // m:ss, and h:mm:ss once past an hour (Dave 2026-09-26): 75:12 is not a
  // clock anybody reads.
  const mm = String(Math.floor(s / 60) % 60).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  const text = s >= 3600 ? `${Math.floor(s / 3600)}:${mm}:${ss}` : `${Math.floor(s / 60)}:${ss}`;
  const paused = (live.pausedMs ?? 0) > 0;
  // The running clock is the current reading, so it wears the Health "now"
  // ink (§AM). Parked time is excluded, and the clock says so to VoiceOver;
  // on screen the lift count carries it, not a second plain fact (§AK).
  return (
    <span className="fact now" role="timer" aria-label={paused ? `${text} elapsed, paused time excluded` : `${text} elapsed`}>
      {text}
    </span>
  );
}

// The in-gym screen. ONE exercise, huge type, readable from a bench, because
// standing there scrolling is the moment self-consciousness eats people. The
// big button carries the real numbers so a set that matched the plan is one
// tap; the set strip below is where a deviation gets corrected, in place,
// after the fact -- the same strip that planned the exercise now logs it.
export default function SessionScreen({
  live,
  exercise,
  dayExercises,
  programDay,
  history,
  library,
  onLog,
  onSetLogged,
  onWorkout,
  speechLifts,
  onSkip,
  onRemoveExercise,
  onMove,
  onGroupToday,
  onGroupProgram,
  onUngroup,
  onSwap,
  onSetLoad,
  musclesOf,
  onSetMuscles,
  onOpenHistory,
  onAddMidSession,
  onAdopt,
  onUpdateProgram,
  onAcceptSuggestion,
  onFit,
  onAdjustTime,
  onFinish,
  onCancel,
  onBack,
  backLabel = "Training",
  onPause,
  // UP-ATH-03 (2026-09-06): the Notifications page's rest switch, read once
  // by GymFlow. Off means the rest timer arms nothing, so the switch is a
  // real switch and not a label on a thing that buzzes anyway.
  restNotify = true,
  // H-35 (Health Push C): the PR mark renders only while Celebrations is on.
  celebrations = true,
  // UP-ATH-02 (2026-09-06): "Game Saturday 6 PM" when the program is in
  // season and the athlete has said which category means a game. A fact on
  // the header, stated once. Never a prescription: nothing in this app is
  // allowed to tell somebody to back off before a game.
  gameLine,
  // THE PROGRAM WEEK'S OWN WORD (2026-10-17, section 10): this session's week
  // is marked Back-Off in the program, so rule 4 applies whatever the log
  // says. GymFlow reads it off the week that holds the live day.
  backOffWeek = false,
  spokenSave = SPOKEN_SAVE,
}: {
  live: LiveSession;
  exercise: Exercise;
  /** The program day's own exercise list, for A1/A2 pairing and filler
   *  lookups (catalog §4.2). Empty for a custom/swapped/added exercise --
   *  those carry no plan-side pairing. */
  dayExercises: Exercise[];
  history: Workout[];
  library: LibraryEntry[];
  /** Writes one set on the lift at `at` (the one on screen when absent). False when the phone could not keep it: the page then keeps
   *  the numbers, says so, and starts no rest. `anyway` keeps it in the open app when the phone's storage will not take it. */
  onLog: (s: SetEntry, at?: number, anyway?: boolean) => boolean | void;
  /** Asks first, or saves and reads back (gym/spokenSave.ts). A prop so both are tested. */
  spokenSave?: SpokenSave;
  /** UP-ATH-04 (2026-09-06): `at` names the exercise the strip belongs to,
   *  which matters for an Undo taken LATE. Every write here is same-exercise
   *  and the caller's own live index answered for it until the toast made a
   *  gap: tap Log, walk to the pair partner, tap Undo, and the restore landed
   *  on whichever exercise the session had moved to. Omitted means the live
   *  index, exactly as before. */
  speechLifts?: VoiceLift[];
  onWorkout?: (rows:SpokenRow[])=>boolean;
  onSetLogged: (sets: SetEntry[], at?: number) => void;
  onSkip: () => void;
  /** SWIPE AN EXERCISE OUT OF TODAY (Dave, 2026-10-24): drops list row `i` from this session only, with an Undo from the owner. Absent, the
   *  list rows do not swipe. */
  onRemoveExercise?: (idx: number) => void;
  onMove: (idx: number) => void;
  /** SUPERSET, ONE ACTION (2026-09-26, the workout logging pass-off, Dave:
   *  "Superset linking between exercises is broken and hard to use"). The
   *  old door opened a multi-pick sheet and then a second sheet asking
   *  whether the pair was for today or for the program, from a chip in the
   *  header AND a red line under the strip. It is one line in the More sheet
   *  now, "Superset With <the next lift>", and it pairs THIS session (the
   *  ids are the session's own exerciseIds, see liveGroups.sessionExercises).
   *  Keeping it in the program is the separate, explicit line below, the way
   *  Also Update the Program is for a swap. Absent while no session write is
   *  possible. */
  onGroupToday?: (ids: string[]) => void;
  /** The same pair written to the program day ("Every Push Day"), offered
   *  only when both lifts are on the day. Dave's 2026-09-21 pick, "ask me
   *  each time", is the two-line sheet the Superset chip opens. */
  onGroupProgram?: (ids: string[]) => void;
  /** BREAK IT UP (2026-09-21; scoped 2026-09-26). Today's own pair is simply
   *  released. A pair the program owns asks the same two questions as making
   *  one: just this workout, or every one of this day. */
  onUngroup?: (scope: "today" | "program") => void;
  onSwap: (sub: { exerciseKey?: string; name: string; kind: MeasureKind; unit?: string; timeUnit?: string }) => void;
  /** HOW THIS LIFT LOADS, SET FROM IN HERE (2026-09-16, Dave: "I don't even
   *  have the option while I'm logging to select what type of weight system
   *  it is"). The equipment, the reading and the reps axis. Absent leaves the
   *  header chip a fact rather than a door, which is what it was. */
  onSetLoad?: (next: LoadStyle, at?: number) => void;
  /** WHAT AN EXERCISE TRAINS (Dave 2026-10-09, mockup 3 and 8): the
   *  classification the library keeps, read for the header's Primary and Also
   *  chips and for each list row's muscle fact. Absent, neither is drawn. */
  musclesOf?: (e: { exerciseKey?: string; name: string; kind: MeasureKind }) => MusclePick;
  /** The muscles picked on the header's sheet, written to that same
   *  classification. Absent, the chips are facts rather than doors. */
  onSetMuscles?: (next: MusclePick) => void;
  /** The exercise's own history page (mockup 3's History), from the More
   *  sheet. Absent, the line is absent. */
  onOpenHistory?: () => void;
  /** The draft, and whether it should also land on the program day. */
  onAddMidSession: (draft: Omit<Exercise, "id">, alsoOnDay: boolean) => void;
  /** A STARTER PICKED IN HERE BECOMES THE ATHLETE'S (S9; 2026-10-17). Swap
   *  and Add Exercise both list the preloaded catalog, and a pick from it is
   *  adopted (a fresh key, the catalog's muscles as its classification). The
   *  adoption goes to GymFlow, the one writer of classByKey and createdLifts,
   *  through this; the sheet writes nothing itself, so a lift adopted at the
   *  rack keeps its muscles past the next classification saved anywhere. */
  onAdopt: (adopted: { entry: LibraryEntry; seed: CreatedLift; cls: Classification }[]) => void;
  /** Part 3 wave 5 (Dave's 10a): a swapped or added exercise changes this
   *  session only; this is the one explicit way to carry it into the
   *  program. Absent on a planned exercise. */
  onUpdateProgram?: () => void;
  /** D6-A: the athlete accepted a suggestion, so the PROGRAM's own plan for
   *  this exercise moves. The only writer; a suggestion left alone changes
   *  nothing. IT HANDS BACK THE WAY BACK (2026-10-17, Logging Standard rule
   *  5: every write inside a logging flow has an Undo): a function that puts
   *  the plan back exactly as it was before the accept, or null when nothing
   *  moved (the lift is not in this day's plan). The set's one receipt
   *  carries one Undo, and that Undo reverts the set and the move together. */
  onAcceptSuggestion?: (s: Suggestion, at?: number, also?: { sug: Suggestion; at: number }[]) => (() => void) | null;
  /** The live day's program week is a back-off week (ProgramWeek.backOff),
   *  handed to the progression engine as its backOffWeek option. */
  backOffWeek?: boolean;
  /** The program day this session runs, whole -- warm-up and cool-down
   *  blocks, pairs, every lift's rest target -- for the D5 projection.
   *  Null when the day was deleted mid-session. */
  programDay: ProgramDay | null;
  /** D5-C: the one door for fit-state changes from in here -- a lever
   *  accepted from the catch-up banner, a block checked off, a budget
   *  loosened. GymFlow merges the patch into the live session. */
  onFit: (patch: Partial<LiveSession>) => void;
  /** 2026-09-14 (the reference's Adjust time): a budget chosen mid-session.
   *  Absent, the row is absent. */
  onAdjustTime?: () => void;
  onFinish: () => void;
  /** CANCEL THE WORKOUT (2026-09-27, Dave: "I need to be able to cancel a
   *  workout. There's no way to do that once you hit start"). Throws the
   *  session away without saving anything; GymFlow's toast carries the
   *  Undo. Absent, the row is absent. */
  onCancel?: () => void;
  onBack: () => void;
  /** The page a parked session lands on, said by the gym that mounts this (the program page, or the week it was opened from). */
  backLabel?: string;
  /** H-27 (Health Push B, 2026-09-12): Pause parks the session. Defaults to
   *  Back, which has parked since GYM-F-14. */
  onPause?: () => void;
  restNotify?: boolean;
  celebrations?: boolean;
  gameLine?: string;
}) {
  // S5-Q30 (2026-09-04): "the screen sleeps between sets." This screen stays
  // mounted for the whole session (GymFlow swaps its props, not the
  // component, as the athlete moves between exercises), so holding the lock
  // here -- not only inside ConditioningFace's own clock -- is what actually
  // covers the gaps between sets and during rest, where the old code held
  // nothing awake at all.
  useWakeLock();
  // NO CALENDAR LINE IN A WORKOUT (Dave 2026-10-17): the hyperfocus guard's
  // amber "next commitment" chip used to ride this header. No schedule or
  // suggestion banner renders inside a session; the hook is not called here.
  const idx = live.idx;
  const current = live.exercises[idx]!;
  const logged = current.sets;
  const noun = entryNoun(exercise.kind);
  // WHAT THIS THING LOADS WITH, read once. It drives the strip's own steppers
  // now (2026-09-16), not just the header chip and the calculator's door.
  const style = loadStyleOf(exercise);
  /** WHICH EXERCISE THE EQUIPMENT SHEET IS ANSWERING FOR (2026-10-09): the
   *  one on screen, from the header chip, or any row of the list, from that
   *  row's own chip. Null when it is closed. */
  const [loadAt, setLoadAt] = useState<number | null>(null);
  /** The Primary or Secondary chip's sheet, while it is open. */
  const [muscleRole, setMuscleRole] = useState<"primary" | "secondary" | null>(null);
  // THE MUSCLES ON THE HEADER (mockup 3). The library's classification first;
  // a lift only ever tagged on its program day still shows that one muscle.
  const muscles: MusclePick | null = musclesOf ? (() => {
    const c = musclesOf(exercise);
    return c.primary.length === 0 && c.secondary.length === 0 && exercise.muscleGroup
      ? { primary: [exercise.muscleGroup], secondary: [] }
      : c;
  })() : null;
  /** A list row's one muscle: its first primary, from the same places. */
  const rowMuscle = (e: LiveSession["exercises"][number]) => {
    if (!musclesOf) return null;
    return musclesOf(e).primary[0] ?? e.program?.muscleGroup ?? dayExercises.find((d) => d.id === e.exerciseId)?.muscleGroup ?? null;
  };
  /** ONE OVERFLOW (2026-09-26, Dave: "Overall format is cluttered. Dropdowns
   *  everywhere, not organized, not minimalist"). Every secondary move on
   *  the exercise -- a drop, the load calculator, the superset, time, swap,
   *  the program write, skip -- sat as its own red line under the strip,
   *  eight of them on a full screen. They are one More capsule on the
   *  strip's head and the app's own row-action sheet. */
  const [moreOpen, setMoreOpen] = useState(false);
  /** LOG ANOTHER SET OPENS A NOW ROW (2026-09-26). Once the plan is done the
   *  extra set used to be written on the spot, from a number nowhere on the
   *  screen. It opens the same Now row every other set is logged from, so
   *  the fields say what is about to land and the button says the same. */
  const [extraAsked, setExtraOpen] = useState(false);
  /** What the Now row's two fields say this moment, as the strings they
   *  hold, or null before a key is pressed (then the seed stands). Cleared on
   *  every write, and by the effect below when the athlete moves to another
   *  exercise. See nextSet.ts, SetDraft. */
  //
  // AND IT SURVIVES THE APP (the Logging Standard, rule 8, 2026-10-17:
  // "No entry is ever lost. Drafts persist per keystroke"). Every change to
  // the draft is also written to this session's store for this exercise
  // (sessionDrafts.ts), and a remount opens on what was typed. The log that
  // spends it clears it; clearLive sweeps the rest when the session ends. A
  // restored draft sits in the fields unselected: he was mid-typing, and
  // nothing here pretends otherwise.
  const nowStore = nowDraftStore(live.startedAt, current.exerciseId);
  const [draft, setDraft] = useState<SetDraft | null>(() => readNowDraft(nowStore));
  const putDraft = (d: SetDraft | null) => { setDraft(d); writeNowDraft(nowStore, d); };
  // LAST TIME, ALWAYS IN SIGHT -- D2 (Training Catalog V2, approved
  // 2026-08-31). One header line (whole last session, date, all-time best)
  // plus a per-position reference under every chip, with tap-to-match on
  // the ghosts. Defaults ON; the switch lives in Settings → Training.
  const showLast = readGymSettings().showLast;
  // GYM-F-04 (2026-09-05): the EXERCISE, not its current name, so a rename
  // keeps its Last line, its ghosts' "Last:" and its PR history.
  // THE WEEK PRIOR, FOR THIS DAY (2026-09-27): the last time this workout day
  // trained the lift, before any other day's session (prs.ts).
  const lastOpts = { preferDayId: live.dayId };
  const header = showLast ? lastHeader(history, exercise, exercise.kind, lastOpts) : null;
  // A STALL HE ANSWERED ON A LIFT THE PROGRAM DOES NOT HOLD (a swap, an add):
  // nothing is kept on a plan, so this screen remembers it for the workout.
  const [stallDone, setStallDone] = useState<string | null>(null);
  const gymSettings = readGymSettings();
  // WHAT THIS LIFT OPENS ITS NEXT SET AT (gym/opening.ts): the plan less the trim, his place in it, last time's session for this
  // workout day (whatever Show Last says), the step and its reason, and the numbers. Two lifts taking turns ask it twice.
  const openingOf = (ex: Exercise, exerciseId: string, sets: SetEntry[]) => openingFor({
    live, exercise: ex, exerciseId, logged: sets, history, settings: gymSettings, backOffWeek, stallDone: stallDone === exerciseId,
  });
  const opening = openingOf(exercise, current.exerciseId, logged);
  const { planEx, workLogged, count, seedHit, suggestOpts, suggestion, seededWork, prefillStep, workSeed } = opening;
  const prefillOn = overloadApplyOf(gymSettings) === "prefill";
  const lastHit = showLast ? seedHit : null;
  // THE RAMP (D3-A). Derived from the exercise's own first working weight,
  // never stored, so an edited plan re-ramps for free. AS OF 2026-09-29 IT IS
  // A SUGGESTION, NOT ROWS (Dave: "way too complicated... some automode"). It
  // used to draw itself as dashed Warm-Up rows counted off by how many
  // warm-ups were logged, so two warm-ups of his own (180, 270) left the
  // ramp's 160 and 225 sitting on screen. Now it only decides what the Now
  // card opens with: the next step above the heaviest warm-up logged, until
  // the first working set lands or the ramp runs out (ramp.ts).
  /** THE RACK IN THIS LIFT'S UNIT (2026-10-17, defect G): what the weight
   *  field steps by on anything plates go on. */
  const exRack = rackIn(rackFrom(gymSettings), exercise.unit);
  // THE NOW CARD SHOWS WHAT WILL ACTUALLY BE LOGGED (2026-09-21). It used to
  // show planEx.sets[workLogged] -- the template -- while the big red button
  // named plannedEntryAt() merged with a draft that every write cleared. Two
  // sources, one screen, and they drifted: his card read 225 lb x 2 while the
  // button read "Log 275 lb x 5".
  //
  // ONE ANSWER, THREE READERS (2026-09-26, the pass-off: "Bottom action
  // buttons do not update when numbers change. They show the wrong logged
  // weight"). `seed` is the app's own guess (nextSet.ts); `pending` is that
  // guess with the fields' typing laid over it. The fields SHOW pending, the
  // button NAMES pending, and log() WRITES pending. There is no plan merged
  // underneath any of them, and no copy the fields keep for themselves.
  //
  // WORK OR WARM-UP (2026-09-29). The Now card is on one of two sides. Its
  // default is startsInWarmUp (ramp on, no working set yet, a step left); the
  // Work | Warm-Up pill overrides it through the draft, and the override
  // survives typing and goes with the next write. Each side has its own
  // starting numbers, and `seed` is the one for the side it is on.
  //
  // PREFILL (Dave, 2026-10-17: "Fill it in for me, the next weight and reps
  // are already there, I just log it"; gym/settings.ts overloadApply). The
  // first set opens ON the step, and the set after set one opens on the
  // in-session adjustment when set one called for one. Logged untouched, the
  // first is the accept and moves the plan (log() below). Two never fill in:
  // a scheme change, which is a question and not a number, and a step he
  // changed last session (Suggestion.declined), which is offered with Use
  // instead, because the app never argues twice. "suggest", a stored value
  // only, opens where the screen did before: last session's set at this
  // position (or the plan), with the step beside it as Suggested and Use.
  // THE WARM-UPS CLIMB TO THE STEP (2026-10-17, item 5 behind Dave's prefill
  // answer). The computed ramp is built under the weight the first set opens
  // at; his own warm-ups from last time stay his, and only one that would sit
  // at or over a lighter top moves under it (ramp.ts scaleWarmups).
  const stepTop = prefillStep && workLogged === 0 && exercise.kind === "weight_reps" ? workSeed?.w ?? null : null;
  const ramp = !exercise.ramp ? [] : stepTop
    ? rampFor({ ...exercise, sets: [{ id: "step", w: stepTop }] }, rackFrom(gymSettings))
    : rampFor(exercise, rackFrom(gymSettings));
  // HIS OWN WARM-UPS FROM LAST TIME (Dave 2026-10-15; defect I): the same
  // session the Last line reads, its warm-ups in order, so the Warm-Up side
  // opens on what he actually did, and only falls back to the computed ramp
  // when there is no history at all.
  const warmFields = fieldsFor(exercise.kind, { ...style, unit: exercise.unit, rack: exRack });
  const ownWarmups = exercise.kind === "weight_reps" ? lastWarmupsFor(history, exercise, exercise.kind, lastOpts) : [];
  const priorWarmups = stepTop && suggestion?.from.w
    ? scaleWarmups(ownWarmups, { from: suggestion.from.w, to: stepTop, hasBar: !style.equipment || plateMath(style).hasBar, rack: rackFrom(gymSettings), unit: exercise.unit, step: warmFields.find((f) => f.key === "w")?.step ?? 0.5 })
    : ownWarmups;
  const warm = draft?.warm ?? startsInWarmUp(ramp, logged, priorWarmups);
  const warmGuess = exercise.kind === "weight_reps"
    ? warmupSeed({
      ramp, logged, work: workSeed?.w ?? null,
      // A lift nobody has classified reads as a barbell, the ramp's own reading.
      hasBar: !style.equipment || plateMath(style).hasBar,
      rack: rackFrom(gymSettings), unit: exercise.unit,
      step: warmFields.find((f) => f.key === "w")?.step ?? 0.5,
      priorWarmups,
    })
    : null;
  const warmSeed: SetEntry | null = warmGuess
    ? { id: "", ...(warmGuess.w !== undefined ? { w: warmGuess.w } : {}), ...(warmGuess.r !== undefined ? { r: warmGuess.r } : {}) }
    : workSeed;
  /** The Warm-Up side is the app's computed guess, not his history (defect
   *  I): the card labels it Suggested. */
  const warmComputed = !!warmGuess?.computed;
  const seed = warm ? warmSeed : workSeed;
  const pending = withDraft(seed, draft);
  const fields: SetDraft = draft ?? fieldsOf(seed);
  const planGhosts = planEx.sets.slice(workLogged);
  const nowEntry = { ...(pending ?? blankEntry()), id: planGhosts[0]?.id ?? `extra-${workLogged}` };
  // The Now row is on the screen whenever a set can be logged: the plan's
  // next set, the extra set once the plan is done and Log Another Set was
  // tapped, or the first set of a lift that planned none.
  // A LIFT WITH NO PLAN IS NEVER "ALL IN" (24 December 2026): there is no number to reach, so the page stays ready for one more set, and
  // the way on stands beside it as it does everywhere else.
  const extraOpen = extraAsked || (planEx.sets.length === 0 && logged.length > 0 && exercise.kind !== "done");
  const showNow = !exercise.cond && !current.skipped && exercise.kind !== "done" && (planGhosts.length > 0 || extraOpen || (planEx.sets.length === 0 && logged.length === 0));
  // The rows after it show the Now row's numbers (Dave's own "set before"
  // rule carried forward, so a row never changes numbers the moment it
  // becomes Now), each with its own Last chip.
  // On the Warm-Up side the rows after it still show the WORK's numbers, never
  // the warm-up's.
  const ahead = warm ? workSeed : pending;
  const carry = (g: SetEntry): SetEntry => { const { w: _w, r: _r, ...rest } = g; return { ...rest, ...(ahead?.w ? { w: ahead.w } : {}), ...(ahead?.r ? { r: ahead.r } : {}) }; };
  // ON THE WARM-UP SIDE THE NOW CARD IS A WARM-UP, NOT THE PLAN'S NEXT SET
  // (pass-off item 9). It used to stand in for planned Set 1, so the rows
  // under it started at Set 2 while the head said "0 of 3 Sets"; the plan's
  // sets all stay on screen under it now, numbered from 1.
  const ghost = !showNow ? [] : warm
    ? [{ ...nowEntry, id: `warm-${logged.length}` }, ...planGhosts.map(carry)]
    : [nowEntry, ...planGhosts.slice(1).map(carry)];
  // 2026-09-11: kept per exercise. This screen stays mounted as the athlete
  // moves through the session, so one flag meant Keep on Bench also dismissed
  // Squat's suggestion, and every lift after it, for the rest of the session.
  /** The set a Done row opened in the Set sheet (2026-09-26), by id. */
  const [openSetId, setOpenSetId] = useState<string | null>(null);
  /** THE PLANNED SET A DASHED ROW OPENED (2026-10-17, defect C), by its id in
   *  this session's plan. Saving writes the session's own plan
   *  (WorkoutExercise.plan, through the live-session writer); the program is
   *  never touched from here. */
  const [openPlanId, setOpenPlanId] = useState<string | null>(null);
  /** LOG BY VOICE, AS A TEST (2026-10-17, Alfred's ruling on Dave's "Whatever
   *  is standard"): the direct session button to VoiceSetSheet. */
  const [voiceOpen, setVoiceOpen] = useState(false);
  /** START REST BY HAND (2026-10-17, defect J): the More sheet's picks. */
  const [restPickOpen, setRestPickOpen] = useState(false);
  /** ADD EXERCISE, FROM THE LIBRARY FIRST (2026-10-17, defect K): the picker,
   *  then the full sheet only for a name the library does not know. */
  const [addPickOpen, setAddPickOpen] = useState(false);
  const [addName, setAddName] = useState<string | null>(null);
  /** The Superset chip's two questions (2026-09-26): which lift to pair
   *  with, and whether a program pair breaks for today or for good. */
  /** THE SUPERSET PICKER (2026-09-27): every lift in the session with a Pick
   *  chip, this one already picked; two or three picks and one button. */
  const [pickOpen, setPickOpen] = useState(false);
  /** The picked ids, while the "just today or every day" question is up. */
  const [scopeAsk, setScopeAsk] = useState<string[] | null>(null);
  const [breakAsk, setBreakAsk] = useState(false);
  const [cancelAsk, setCancelAsk] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  // Default yes: a lift you bothered to name mid-workout is usually one
  // you are doing again, and it is the answer that lets it be paired.
  const [addToDay, setAddToDay] = useState(true);
  const [platesOpen, setPlatesOpen] = useState(false);
  // GYM-F-01 (2026-09-05): the rest is a deadline on the live session, not a
  // tick counter in screen state -- see RestTimer.tsx and LiveSession.restEndsAt.
  const restEndsAt = live.restEndsAt ?? null;
  // THE CONDITIONING BLOCK (ruled 2026-09-01, built 2026-09-02): an exercise
  // that is a clock, not a strip. The big button opens the face; the face
  // writes one entry when it stops; the strip's place is taken by the
  // receipt. Two states, one exercise.
  const cond = exercise.cond ?? null;
  const [clockOpen, setClockOpen] = useState(false);

  // D5-C: "the session header shows projected finish against your budget the
  // whole time." Re-projected on a slow tick; only sessions that chose a
  // budget are paced at all -- aware, never nagged.
  const [, setPaceTick] = useState(0);
  useEffect(() => {
    if (!live.budgetMin) return;
    const t = setInterval(() => setPaceTick((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, [live.budgetMin]);
  const rack = rackFrom(gymSettings);
  const finishMs = live.budgetMin ? projectFinishMs(live, programDay, history, rack) : null;
  const over = live.budgetMin ? overBudgetMin(live, programDay, history, rack) : null;
  // A clock time reads the way every other one in the app does: 12-hour
  // with AM/PM, through the one formatter (Dave 2026-09-26).
  const clock = (ms: number) => { const d = new Date(ms); const t = fmtTime(`${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`); return `${t.time} ${t.ap}`; };
  // One quiet banner, one lever at a time, plus the loosener (D5-C: "A +5
  // min button loosens the budget without ceremony").
  const lever = over != null && over >= 3 ? nextLever(live, programDay, history) : null;
  // H-28 (Health Push B, 2026-09-12): the banner names the exact change and
  // what it saves, the capsule says the verb, and every lever has an Undo
  // that puts the session's own fit state back the way it was.
  const fitPlan: FitPlan = { restCut: !!live.restCut, superset: !!live.superset, skipCool: !!live.skipCool, trims: live.trims ?? {} };
  const leverPatch: Partial<LiveSession> | null = !lever ? null
    : lever.key === "restCut" ? { restCut: true }
    : lever.key === "trim" ? { trims: { ...(live.trims ?? {}), [lever.exerciseId]: (live.trims?.[lever.exerciseId] ?? 0) + 1 } }
    : { skipCool: true };
  const leverSave = lever && leverPatch && programDay
    ? Math.max(0, Math.round((estimateDaySec(programDay, history, rack, fitPlan) - estimateDaySec(programDay, history, rack, { ...fitPlan, ...leverPatch })) / 60))
    : 0;
  const leverName = !lever ? "" : lever.key === "restCut"
    ? (() => {
        const rests = (programDay?.exercises ?? []).filter((e) => !e.filler && e.restSec != null).map((e) => e.restSec!);
        const uniform = rests.length > 0 && rests.every((r) => r === rests[0]);
        return uniform ? `Rests ${rests[0]} → ${Math.max(REST_FLOOR_SEC, rests[0]! - 30)} Sec` : "Shorter Rests";
      })()
    : lever.key === "trim"
      ? (() => {
          const ex = programDay?.exercises.find((e) => e.id === lever.exerciseId);
          const planned = ex ? ex.sets.length - (live.trims?.[ex.id] ?? 0) : 0;
          return ex ? `Trim ${liftTitle(ex.name)} ${planned} → ${planned - 1} Sets` : `Trim ${liftTitle(lever.name)}`;
        })()
      : "Skip the Cool-Down";
  const leverVerb = !lever ? "" : lever.key === "restCut" ? "Shorten Rests" : lever.key === "trim" ? "Trim It" : "Skip It";
  const applyLever = () => {
    if (!lever || !leverPatch) return;
    const before: Partial<LiveSession> = { restCut: live.restCut, trims: live.trims, skipCool: live.skipCool };
    const undo = () => onFit(before);
    onFit(leverPatch);
    const message = lever.key === "restCut" ? "Rests Shortened Toward 45 Sec"
      : lever.key === "trim" ? `${liftTitle(lever.name)} Trimmed by a Set \u00b7 This Session Only`
      : "Cool-Down Skipped";
    showToast({ message, actionLabel: "Undo", onAction: undo });
  };
  // THE METER (2026-09-14, the reference's "4 of 17 planned working sets
  // logged"): working sets logged against the plan the session started with,
  // trims counted, warm-ups and drops excluded, across the whole day.
  const plannedFor = (e: LiveSession["exercises"][number]): number => {
    const pe = !e.custom && programDay ? programDay.exercises.find((x) => x.id === e.exerciseId) : undefined;
    return pe ? Math.max(0, pe.sets.length - (live.trims?.[pe.id] ?? 0)) : (e.plan?.length ?? 0);
  };
  // The same count as the strip's head (pass-off item 9), summed over the day.
  const dayCounts = live.exercises.filter((e) => !e.skipped).map((e) => setCount(e.sets, plannedFor(e)));
  const plannedTotal = dayCounts.reduce((n, c) => n + c.target, 0);
  const loggedTotal = dayCounts.reduce((n, c) => n + c.done, 0);
  // UP NEXT (2026-09-14): the next exercise in the day's order that still has
  // work in it, as one row under the strip. A group's own Next row wins.
  const upNextIdx = live.exercises.findIndex((e, i) => {
    if (i <= idx || e.skipped) return false;
    const c = setCount(e.sets, plannedFor(e));
    return c.done < Math.max(1, c.target);
  });
  const upNext = upNextIdx >= 0 ? live.exercises[upNextIdx] : undefined;
  /** THIS EXERCISE HAS NOTHING LEFT IN IT (Dave 2026-09-17: "when logging
   *  workouts there should be a done button for exercises right now it just
   *  goes on forever til I switch to another exercise").
   *
   *  The log bar has always held one button that says Log, at every moment of
   *  every exercise, so the plan running out looked exactly like the plan
   *  having two sets left: the only way on was to notice a row further down
   *  the screen and tap it. There was no way to SAY you were finished.
   *
   *  Finished means the planned working sets are logged -- or, for a lift with
   *  no plan at all (added mid-session, or a scratch session), that at least
   *  one set is. Warm-ups and drops are not the work and never have been. */
  const planComplete = !current.skipped && count.complete;
  // The load calculator opens at the weight in the fields (2026-09-26), the
  // one number this screen is about to write, never the plan's.
  const nextPlannedWeight = pending?.w ?? [...logged].reverse().find((x) => !x.warmup)?.w ?? 0;
  // The bar tells the foot below how much room it is taking. Its height moves
  // with the text scale, with how many buttons it is carrying, and with the
  // keyboard eating into the home-indicator inset, so it is measured rather
  // than written down. See shared/useBarClearance.ts.
  /** The whole workout, a page of its own behind the back button. Its bar is measured too: the ref used to be left on the log page's bar,
   *  which measured nothing once that page was gone, and the whole workout ended in a screen of blank (430 wide, 31 December 2026). */
  const [whole, setWhole] = useState(false);
  const logbarRef = useBarClearance("logbar", [planComplete, current.skipped, cond, whole]);

  // D3-C in session: the day's own blocks, checked off as they happen.
  const warmBlocks = programDay?.warmUp ?? [];
  const warmAllDone = warmBlocks.length > 0 && warmBlocks.every((b) => live.warmDone?.includes(b.id));
  const showWarm = idx === 0 && warmBlocks.length > 0 && !live.warmSkipped && !warmAllDone && !current.skipped;
  const allDone = live.exercises.every((e) => {
    if (e.skipped) return true;
    const pe = !e.custom && programDay ? programDay.exercises.find((x) => x.id === e.exerciseId) : undefined;
    const planned = pe ? Math.max(0, pe.sets.length - (live.trims?.[pe.id] ?? 0)) : (e.plan?.length ?? 0);
    return setCount(e.sets, planned).complete;
  });
  const coolBlocks = programDay?.coolDown ?? [];
  const coolAllDone = coolBlocks.length > 0 && coolBlocks.every((b) => live.coolDone?.includes(b.id));
  const showCool = allDone && coolBlocks.length > 0 && !live.skipCool && !live.coolSkipped && !coolAllDone;
  const toggleBlock = (which: "warm" | "cool", id: string) => {
    const cur = (which === "warm" ? live.warmDone : live.coolDone) ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    onFit(which === "warm" ? { warmDone: next } : { coolDone: next });
  };

  /** The WORKING position of the chip at strip position `i`, or null when
   *  that chip is a warm-up. Last session's strip holds working sets only,
   *  so pairing "Last: ..." by raw index would line the work up against the
   *  approach the moment a ramp is on. */
  const workPosAt = (i: number): number | null => {
    if (i < logged.length) {
      if (logged[i]!.warmup || logged[i]!.drop) return null;
      return logged.slice(0, i).filter((s) => !s.warmup && !s.drop).length;
    }
    // On the Warm-Up side the first ghost is the warm-up card, and the plan's
    // rows follow it one place down.
    const g = i - logged.length - (warm && showNow ? 1 : 0);
    return g < 0 ? null : workLogged + g;
  };
  const lastAt = (i: number): SetEntry | undefined => {
    const pos = workPosAt(i);
    return pos === null ? undefined : lastHit?.sets[pos];
  };

  // UP-ATH-17 (2026-09-06): a group, not a pair. Two members behave exactly
  // as they did; three or more finally can exist. `partner` is the next
  // member in day order, which for a pair is the same exercise it always was.
  // THE SESSION'S OWN LIST, WITH TODAY'S PAIRS LAID OVER IT (2026-09-26,
  // was the day's list with the overlay, 2026-09-21). Every group question
  // below is asked of the exercises this session actually runs, in its own
  // order, so a swapped or added lift can be in a superset like any other
  // and the list below the strip can show every pair it holds.
  const dayEx = sessionExercises(live.exercises, dayExercises, live.groups);
  const me = dayEx.find((e) => e.id === exercise.id) ?? exercise;
  const labels = groupLabels(dayEx);
  const pairLabel = labels.get(exercise.id);
  const members = groupOf(me, dayEx).filter((e) => !e.filler);
  const filler = fillerFor(me, dayEx);
  const fillerLiveIdx = filler ? live.exercises.findIndex((e) => e.exerciseId === filler.id) : -1;
  // The lifts the picker offers: every one in the session that is not
  // skipped, once each, in the session's own order.
  const pickable = live.exercises.filter((e, i, all) => !e.skipped && all.findIndex((x) => x.exerciseId === e.exerciseId) === i);

  // D5-C: the rest-cut lever shortens every stated rest toward the floor,
  // live, without touching the program's own number.
  const restSecEff = (() => {
    const stated = exercise.restSec ?? 0;
    if (stated <= 0) return 0;
    return live.restCut ? Math.max(REST_FLOOR_SEC, stated - 30) : stated;
  })();
  // REST AFTER THE ROUND (Part 3 wave 2, 2026-09-13; every superset, Dave
  // 2026-09-26). In a group a set that leaves another member behind starts
  // no rest: the session offers that member, and the rest comes once the
  // round is complete, at the round rest the program set or, failing that,
  // the shortest rest among the members -- which is what the fit sheet's
  // superset lever has priced since D5-C (fit.ts). `after` is the count with
  // the sets that just landed in it, and `who` the last of them. Outside a
  // group the lift's own rest runs after every set. Seconds, 0 for none.
  const restAfter = (after: Record<string, number>, who: Exercise = me, warmSet = false): number => {
    if (exercise.kind === "done" || cond) return 0;
    if (members.length <= 1) return restSecEff;
    if (warmSet || nextInGroup(who, dayEx, after)) return 0;
    const stated = members.map((m) => m.restSec ?? 0).filter((r) => r > 0);
    const round = roundRestFor(me, dayEx) || (stated.length ? Math.min(...stated) : 0);
    return round <= 0 ? 0 : live.restCut ? Math.max(REST_FLOOR_SEC, round - 30) : round;
  };
  /** The rest counts from when the set ended, which for a spoken one was before it was confirmed. */
  const startRest = (from: number, sec: number) => {
    if (sec > 0 && from + sec * 1000 > Date.now()) onFit({ restEndsAt: from + sec * 1000, restStartedAt: from });
    else if (restEndsAt != null) endRest();
  };
  const endRest = () => onFit({ restEndsAt: undefined, restStartedAt: undefined });
  // UP-ATH-03 (2026-09-06): what the lock screen says when the rest lands,
  // built from what actually just happened rather than from the plan: the
  // exercise by name, and the working set number, or the word warm-up when
  // the last thing logged was one of those.
  const lastLogged = logged[logged.length - 1];
  const restLine = liftTitle(exercise.name) + (lastLogged?.warmup ? " Warm-Up" : lastLogged?.drop ? " Drop" : " Set " + (workNumbers(logged)[logged.length - 1] ?? 1));

  // GYM-F-24 (2026-09-05): in the live session the strip writes straight
  // through to storage, so one tap on the swipe-revealed delete took the
  // 275 x 5 that had just happened with no toast and no undo -- while every
  // other delete in the app offers one, and the finished-workout editor keeps
  // its changes local until Save Changes. A change that only REMOVES entries
  // is a delete; an edit, a reorder, an add and a duplicate are not, and none
  // of them gets a toast.
  const changeSets = (next: SetEntry[]) => {
    const before = logged;
    onSetLogged(next);
    if (next.length >= before.length) return;
    const gone = before.filter((e) => !next.some((n) => n.id === e.id));
    if (gone.length === 0) return;
    // A conditioning entry is a whole run, not a round of one.
    const one = cond ? "Attempt" : entryNoun(exercise.kind, false);
    const many = cond ? "Attempts" : entryNoun(exercise.kind);
    showToast({
      message: gone.length === 1 ? `${one} Deleted` : `${gone.length} ${many} Deleted`,
      actionLabel: "Undo",
      onAction: () => onSetLogged(before, idx),
    });
  };

  // SUPERSET FLOW (D8-C). A true A1/A2 pair alternates, so once this half is
  // ahead the session offers the other one and the rest belongs to the pair.
  // Counts come from the LIVE log, not the plan, and warm-ups do not count
  // as a turn.
  const loggedByExerciseId: Record<string, number> = {};
  for (const e of live.exercises) {
    loggedByExerciseId[e.exerciseId] = e.sets.filter((x) => !x.warmup && !x.skipped && !x.drop).length;
  }
  // The bar's Next reads the whole rotation (nextTurnInGroup), so after A2's
  // set it goes back to A1 for the next round rather than down the list.
  const pairNextId = nextTurnInGroup(me, dayEx, loggedByExerciseId);
  const pairNextLiveIdx = pairNextId ? live.exercises.findIndex((e) => e.exerciseId === pairNextId && !e.skipped) : -1;
  // WHERE NEXT GOES (2026-09-26). Inside a superset the bar's Next used to
  // walk the day's order like everywhere else, so after A1's first set it
  // offered whatever sat below A1 in the list instead of A2, and the only
  // right door was a red line a screen up. The partner that is behind wins;
  // otherwise the next lift in the session with work left; otherwise Finish.
  const nextIdx = pairNextLiveIdx >= 0 ? pairNextLiveIdx : upNextIdx;
  const nextLabel = pairNextLiveIdx >= 0 ? `Next: ${labels.get(pairNextId!) ?? ""}`.trim() : nextIdx >= 0 ? "Next Exercise" : "Finish Workout";
  const goNext = () => (nextIdx >= 0 ? onMove(nextIdx) : onFinish());

  // UP-ATH-04 (2026-09-06): every set that is logged can be taken back in one
  // tap, against the lift it belongs to (the snapshot rule, SHARED-F-03), so
  // a late tap lands on the same answer. ONE UNDO, BOTH WRITES (2026-10-17,
  // Logging Standard rule 5): a first set logged at the suggested numbers
  // also moves the program's plan, and the Undo puts both back.
  //
  // IT IS ON THE SET (24 December 2026, the new page). It was a toast that
  // left after five seconds; it is a word on the set's own line now and
  // stays until the next set is in, so there is no clock on a second look.
  const [receipt, setReceipt] = useState<{ ids: string[]; note?: string; undo: () => void } | null>(null);
  // WHAT THE FIELDS SAY, RIGHT NOW (2026-09-16, Dave, mid-session: "when you
  // do see it, it just defaults to like whatever it originally was. So it'll
  // just say log eight reps when I put in a bunch of other info").
  //
  // He was right and it was worse than a label bug. There were TWO ways to log
  // one set and they logged different things: the small tick inside the open
  // set wrote what the fields said, and the big red Log Set -- the obvious one,
  // the one your thumb is already on -- wrote the PLAN and discarded the
  // typing. So the number that landed in his history was not the number he had
  // just entered, and the button had been telling him so the whole time.
  //
  // The open set's fields report upward as they are typed (SetStrip's
  // onGhostDraft). One draft, for the set he is ON, and both doors write it.
  // A draft belongs to ONE open set. Moving exercise leaves it behind rather
  // than carrying last exercise's numbers onto the next one's button.
  // Moving to another exercise opens ITS stored draft, if one was left
  // mid-typing (rule 8); a set landing on this one spent the draft, so the
  // fields fall back to the seed.
  const draftOwner = useRef<string | null>(null);
  useEffect(() => {
    const owner = `${current.exerciseId}\u0000${exercise.name}\u0000${exercise.kind}`;
    if (draftOwner.current === owner) putDraft(null);
    else { draftOwner.current = owner; setDraft(readNowDraft(nowStore)); }
    setExtraOpen(false);
    setTyping(null);
  }, [current.exerciseId, exercise.name, exercise.kind, workLogged]);

  /** THE WORK | WARM-UP PILL (2026-09-29). One tap, and the fields open at the
   *  new side's own numbers: the plan's working set for Work, the next ramp
   *  step (or a sensible default) for Warm-Up. Whatever was typed on the side
   *  being left is dropped; the choice itself survives typing on this one. */
  const flipMode = (toWarm: boolean) => {
    if (toWarm === warm) return;
    putDraft({ ...fieldsOf(toWarm ? warmSeed : workSeed), warm: toWarm });
  };

  /** CAN THE BUTTON WRITE (2026-10-17, defects B and H): the same answer
   *  disables the button and guards the write, so an empty set never lands. */
  const loggable = isLoggable(exercise.kind, style, pending);
  /** Any lift of the session as this page knows it: the one on screen, or a partner taking its turn. */
  const liftAt = (i: number): { ex: Exercise; o: typeof opening } => {
    const entry = live.exercises[i]!;
    if (i === idx) return { ex: exercise, o: opening };
    const base = dayEx.find((e) => e.id === entry.exerciseId)!;
    const ex: Exercise = { ...base, ...loadStyleOf(entry.equipment ? entry : base), ...(entry.plan ? { sets: entry.plan } : {}) };
    return { ex, o: openingOf(ex, entry.exerciseId, entry.sets) };
  };
  /** One set about to be written on one lift. `accept` is the step it was logged at, which moves the program's plan. */
  type Job = { idx: number; entry: SetEntry; accept?: Suggestion };
  const jobFor = (i: number, numbers: SetLog, how: { warm: boolean; performedAt?: number; heard?: SetEntry["heard"] }): Job => {
    const { ex, o } = liftAt(i);
    const sug = o.suggestion;
    const first = !how.warm && o.workLogged === 0;
    // Logged by his hand or his word, so reported (Logging Standard addendum
    // 1), and that holds for a prefill logged untouched (Dave, 2026-10-17).
    // A CHANGED STEP IS HIS BASELINE (never argues twice): the first working
    // set carries the step the app filled in, or offered again after he
    // changed it once, whenever he logs a different weight, so the next
    // session offers that step instead of filling it in.
    const turnedDown = first && prefillOn && fillable(sug) && sug.next.w !== undefined && (numbers.w ?? 0) > 0 && Math.abs((numbers.w ?? 0) - sug.next.w) >= 0.05;
    // D6-A, the accept (2026-09-26): the program's plan moves only when the
    // first working set is logged AT the suggested numbers.
    const accepts = first && fillable(sug) && (numbers.w ?? undefined) === sug.next.w && (numbers.r ?? undefined) === sug.next.r;
    // WHAT THE TWO-IN-A-ROW COUNTS READ BACK (System Picks "step" B and
    // "block" B): the range this lift was planned in, and that a proposed
    // lighter workout was passed over, on the first working set only.
    const reads = first && o.suggestOpts.mode !== "manual" && (ex.kind === "weight_reps" || ex.kind === "reps");
    const planRange = reads ? (accepts && sug ? sug.range : planRangeOf(ex)) : null;
    const passed = reads && (!!sug?.lighter || (o.suggestOpts.lighter === "no" && !!suggestFor(history, ex, { ...o.suggestOpts, lighter: undefined })?.lighter));
    return {
      idx: i,
      entry: {
        ...numbers, id: newSetId(), ...(how.warm ? { warmup: true } : {}), state: "reported",
        ...(turnedDown && sug ? { declined: { ...sug.next } } : {}),
        ...(planRange ? { planRange: { ...planRange } } : {}),
        ...(passed ? { passedLighter: true as const } : {}),
        ...(how.performedAt !== undefined ? { performedAt: how.performedAt } : {}),
        ...(how.heard ? { heard: how.heard } : {}),
      },
      ...(accepts && sug ? { accept: sug } : {}),
    };
  };
  /** THE ONE WRITER (2026-09-26). Did It, Save on the number pad, a spoken set that was confirmed and a typed sentence all land here.
   *  Nothing moves until the phone has kept the set: no rest, no next lift, no cleared numbers. `at` is when the set ended. */
  const write = (jobs: Job[], at: number, anyway = false): boolean => {
    const before = new Map(jobs.map((j) => [j.idx, live.exercises[j.idx]!.sets]));
    for (const j of jobs) {
      if (onLog(j.entry, j.idx, anyway) === false) {
        for (const [i, sets] of before) if (jobs[0] !== j) onSetLogged(sets, i);
        setWait((w) => ({ kind: "failed", at, jobs, tries: w?.kind === "failed" ? w.tries + 1 : 1 }));
        return false;
      }
    }
    const steps = jobs.flatMap((j) => (j.accept ? [{ sug: j.accept, at: j.idx }] : []));
    const undoAccept = steps.length ? onAcceptSuggestion?.(steps[0]!.sug, steps[0]!.at, steps.slice(1)) ?? null : null;
    putDraft(null); setWait(null); closePad(); setMiss(null);
    const after = { ...loggedByExerciseId };
    for (const j of jobs) if (!j.entry.warmup) { const id = live.exercises[j.idx]!.exerciseId; after[id] = (after[id] ?? 0) + 1; }
    const lastJob = jobs[jobs.length - 1]!;
    const who = dayEx.find((e) => e.id === live.exercises[lastJob.idx]!.exerciseId) ?? me;
    startRest(at, restAfter(after, who, !!lastJob.entry.warmup));
    // BACK AND FORTH, ON ITS OWN (2026-09-27, Dave: "it does not
    // automatically go back and forth from exercises during supersets"). In a
    // group the next member's turn is taken for him the moment a set lands:
    // A1, then A2, then A3, then back to A1 for the next round. The rest runs
    // after the round, and a member with nothing left is passed over. Undo
    // puts him back on this lift.
    const turnId = members.length > 1 && !lastJob.entry.warmup ? nextTurnInGroup(who, dayEx, after) : null;
    const turnIdx = turnId ? live.exercises.findIndex((x) => x.exerciseId === turnId && !x.skipped) : -1;
    const moved = turnIdx >= 0 && turnIdx !== idx;
    if (moved) onMove(turnIdx);
    setReceipt({
      ids: jobs.map((j) => j.entry.id), ...(undoAccept ? { note: "Program Updated" } : {}),
      undo: () => { for (const [i, sets] of before) onSetLogged(sets, i); undoAccept?.(); if (moved) onMove(idx); endRest(); setReceipt(null); },
    });
    return true;
  };
  /** What the fields say, written (Did It, Enter, Save). A set that was waiting keeps the moment it ended. */
  const log = (sure = false) => {
    if (exercise.kind === "done") { write([{ idx, entry: { id: newSetId(), done: true, state: "reported" } }], Date.now()); return; }
    if (!loggable || !pending) return;
    const { id: _id, ...numbers } = pending;
    const spoke = wait && "sets" in wait ? wait : null;
    const at = spoke?.at ?? Date.now();
    const why = sure ? null : oddSet(pending, { kind: exercise.kind, unit: exercise.unit, best: bestHere(idx), warm });
    if (why) { setTyping(null); setWait({ kind: "set", at, sets: [{ idx, set: numbers, warm }], why, ...(spoke ? { heard: spoke.heard, fixed: true } : {}) }); return; }
    write([jobFor(idx, numbers, { warm, ...(spoke ? { performedAt: at, heard: "fixed" as const } : {}) })], at);
  };
  /** His heaviest on a lift, today counted, in the lift's own unit: what a number that looks wrong is held against. */
  const bestHere = (i: number): number | null => {
    const { ex } = liftAt(i);
    if (ex.kind !== "weight_reps") return null;
    const b = bestBefore(history, ex, ex.kind);
    const was = b ? inUnit(ex.kind, b.set, b.unit, ex.unit).w ?? 0 : 0;
    const best = Math.max(was, ...live.exercises[i]!.sets.filter((x) => !x.skipped).map((x) => x.w ?? 0));
    return best > 0 ? best : null;
  };

  // A SET THAT IS NOT SAVED YET (M084 as he signed it: ask first. The Room, 24 December 2026). One at a time, on the page and in the
  // store, so a killed app opens on it again. `at` is when he stopped talking; the rest is shown from it while the set waits, and a
  // fix or a second try never starts it again. Only "save it", or the button, keeps the set: silence, a "yes" and a dropped signal
  // do not. Cancel is the one way it goes.
  type Said = { idx: number; set: SaidSet; warm?: boolean };
  type Wait = { at: number; heard?: string; fixed?: boolean } & (
    | { kind: "set"; sets: Said[]; why?: ReturnType<typeof oddSet> }
    | { kind: "twin"; sets: Said[]; pair: [number, number] }
    | { kind: "reps"; sets: Said[] }
    | { kind: "unit"; sets: Said[]; said: "lb" | "kg" }
    | { kind: "rows"; rows: SpokenRow[] }
    | { kind: "fix"; idx: number; id: string; to: { w?: number; r?: number } }
    | { kind: "off"; idx: number; id: string }
    | { kind: "which"; idx: number; id: string; n: number }
    | { kind: "failed"; jobs: Job[]; tries: number });
  const waiting = waitStore(live.startedAt);
  const [wait, putWait] = useState<Wait | null>(() => {
    try { const w = JSON.parse(waiting.read() || "null") as Wait | null; return w && typeof w.at === "number" && w.kind !== "failed" ? w : null; } catch { return null; }
  });
  const setWait = (next: Wait | null | ((w: Wait | null) => Wait)) => putWait((was) => {
    const w = typeof next === "function" ? next(was) : next;
    if (w && w.kind !== "failed") waiting.write(JSON.stringify(w)); else waiting.clear();
    return w;
  });
  /** What was heard and could not be read as anything here. */
  const [miss, setMiss] = useState<string | null>(null);
  /** The number the pad is typing into. */
  const [typing, setTyping] = useState<{ key: NumKey; fresh: boolean } | null>(null);
  const closePad = () => {
    setTyping(null);
    const on = document.activeElement;
    if (on instanceof HTMLElement && on.classList.contains("wl-in")) on.blur();
  };
  /** Add Weight, on a lift that takes none. */
  const [weightOpen, setWeightOpen] = useState(false);
  /** He tried to move on with a set still waiting. */
  const [held, setHeld] = useState(false);
  useEffect(() => { if (!wait) setHeld(false); }, [wait]);

  /** The set the words "actually six" are about: the last one kept, on whichever lift that was. */
  const lastKept = (): { idx: number; entry: SetEntry } | null => {
    const id = receipt?.ids[receipt.ids.length - 1];
    if (id) for (let i = 0; i < live.exercises.length; i++) { const e = live.exercises[i]!.sets.find((x) => x.id === id); if (e) return { idx: i, entry: e }; }
    const e = [...logged].reverse().find((x) => !x.skipped);
    return e ? { idx, entry: e } : null;
  };
  const aloud = (i: number, set: SetLog) => {
    const { ex } = liftAt(i);
    if (ex.kind === "weight_reps") return set.w ? `${set.w} for ${set.r}` : `${set.r} ${set.r === 1 ? "rep" : "reps"}`;
    return formatSet(ex, set).replace("×", "for");
  };
  /** Heard, read back, and waiting. */
  const weigh = (sets: Said[], heard: string, at: number, fixed: boolean) => {
    const one = sets.length === 1 ? sets[0]! : null;
    const base = { sets, heard, at, ...(fixed ? { fixed: true } : {}) };
    const planned = (s: Said) => (s.warm ? (s.idx === idx ? warmSeed : null) : s.idx === idx && !warm ? pending : liftAt(s.idx).o.workSeed);
    const named = (s: Said) => (sets.length > 1 || s.idx !== idx ? `${liftTitle(liftAt(s.idx).ex.name)}, ` : "");
    if (one && one.set.r === undefined && one.set.w !== undefined) { setWait({ kind: "reps", ...base }); talk.ask(askReps(one.set.w)); return; }
    const twin = one && !one.warm ? twinReps(one.set.r, planned(one)?.r) : null;
    if (one && twin && !fixed) { setWait({ kind: "twin", ...base, pair: twin }); talk.ask(askTwin(twin)); return; }
    let why: ReturnType<typeof oddSet> = null;
    for (const s of sets) { const { ex } = liftAt(s.idx); why ??= oddSet(s.set, { kind: ex.kind, unit: ex.unit, best: bestHere(s.idx), planned: planned(s) ?? null, spoken: true, ...(s.warm ? { warm: true } : {}) }); }
    const line = sets.map((s) => named(s) + (s.warm ? "warm-up, " : "") + aloud(s.idx, s.set)).join(", then ");
    if (spokenSave === "saves" && !why) {
      if (write(sets.map((s) => jobFor(s.idx, s.set, { warm: !!s.warm, performedAt: at, heard: fixed ? "fixed" : "right" })), at)) talk.say(SAID.savedLine(line));
      return;
    }
    setWait({ kind: "set", ...base, ...(why ? { why } : {}) });
    talk.ask(why === "never" ? askAgain(line) : why ? askFar(line) : askSave(line));
  };
  /** Keeps what is waiting. */
  const keep = (voice = false) => {
    if (!wait) return;
    let ok = false;
    if (wait.kind === "failed") ok = write(wait.jobs, wait.at);
    else if (wait.kind === "set" && wait.why !== "never") {
      ok = write(wait.sets.map((s) => jobFor(s.idx, s.set, { warm: !!s.warm, ...(wait.heard !== undefined ? { performedAt: wait.at, heard: wait.fixed ? "fixed" as const : "right" as const } : {}) })), wait.at);
    } else if (wait.kind === "rows") { ok = onWorkout?.(wait.rows) ?? false; if (ok) setWait(null); }
    else if (wait.kind === "fix" || wait.kind === "off") {
      const sets = live.exercises[wait.idx]!.sets, was = sets.find((x) => x.id === wait.id), at = wait.idx;
      if (was) {
        const to = wait.kind === "fix" ? { ...was, ...wait.to, ...(was.performedAt !== undefined ? { heard: "fixed" as const } : {}) } : null;
        onSetLogged(to ? sets.map((x) => (x.id === was.id ? to : x)) : sets.filter((x) => x.id !== was.id), at);
        const said = to && to.r !== was.r && to.w === was.w ? `It Said ${was.r}` : to ? `It Said ${lineCase(formatSet(liftAt(at).ex, was))}` : undefined;
        if (to) setReceipt({ ids: [was.id], ...(said ? { note: said } : {}), undo: () => { onSetLogged(sets, at); setReceipt(null); } });
        else { setReceipt(null); showToast({ message: "Set Taken Off", actionLabel: "Undo", onAction: () => onSetLogged(sets, at) }); }
      }
      setWait(null); ok = true;
    }
    if (ok && voice) talk.say(SAID.saved);
  };
  const drop = () => { talk.hush(); setWait(null); setMiss(null); };
  const pickReps = (r: number) => { if (wait && "sets" in wait) weigh([{ ...wait.sets[0]!, set: { ...wait.sets[0]!.set, r } }], wait.heard ?? "", wait.at, true); };

  const hear = (words: string, { endedAt, answer }: { endedAt: number; answer: boolean }) => {
    setMiss(null); setTyping(null);
    const kept = lastKept();
    const open = wait && "sets" in wait ? wait : null;
    const one = open?.sets.length === 1 ? open.sets[0]! : null;
    const turns = members.length > 1 ? turnIdxs.length : 1;
    const h = readHeard(words, {
      exercise: { kind: exercise.kind, unit: exercise.unit, timeUnit: exercise.timeUnit }, planned: warm ? warmSeed : pending,
      last: one ? one.set : kept?.entry ?? null, turns, lifts: speechLifts ?? live.exercises, index: idx,
    });
    // The words are about the set that waits, so its moment stands; a new set has its own.
    const at = open ? open.at : endedAt;
    switch (h.kind) {
      case "save": if (wait && !(open && open.kind !== "set")) keep(true); else setMiss(words); return;
      case "yes": if (wait?.kind === "failed") keep(true); else if (wait) talk.say(SAID.notYes); else setMiss(words); return;
      case "no": if (wait) drop(); return;
      case "undo": if (open) { drop(); return; } if (kept) { setWait({ kind: "off", idx: kept.idx, id: kept.entry.id, at, heard: words }); talk.ask(askTakeOff(aloud(kept.idx, kept.entry))); } return;
      case "fix":
        if (one) { weigh([{ ...one, set: { ...one.set, ...(h.w !== undefined ? { w: h.w } : {}), ...(h.r !== undefined ? { r: h.r } : {}) } }], words, at, true); return; }
        if (kept) { const to = { ...(h.w !== undefined ? { w: h.w } : {}), ...(h.r !== undefined ? { r: h.r } : {}) }; setWait({ kind: "fix", idx: kept.idx, id: kept.entry.id, to, at, heard: words }); talk.ask(askChange(aloud(kept.idx, { ...kept.entry, ...to }))); }
        return;
      case "which": if (kept && !one) setWait({ kind: "which", idx: kept.idx, id: kept.entry.id, n: h.n, at, heard: words }); else setMiss(words); return;
      case "go":
        if (wait) { talk.say(SAID.first); return; }
        if (h.to === "rest") { if (restEndsAt != null) endRest(); } else if (h.to === "finish") onFinish(); else goNext();
        return;
      case "planned": if (exercise.kind === "done" || !loggable || !pending) { setMiss(words); return; } weigh([{ idx, set: numbersOf(pending), ...(warm ? { warm: true } : {}) }], words, at, false); return;
      case "same": if (kept && kept.idx === idx) weigh([{ idx, set: numbersOf(kept.entry), ...(kept.entry.warmup ? { warm: true } : {}) }], words, at, false); else setMiss(words); return;
      case "weight": if (open && (open.kind === "reps" || open.kind === "twin")) { pickReps(h.w); return; } weigh([{ idx, set: { w: h.w } }], words, at, !!open); return;
      case "unit": setWait({ kind: "unit", sets: [{ idx, set: h.set }], said: h.said, heard: words, at }); talk.say(askUnit(exercise.unit)); return;
      case "lifts": setWait({ kind: "rows", rows: h.rows, heard: words, at }); talk.ask(askRows(h.rows)); return;
      case "sets": {
        // A lone number answers the question that was asked.
        if (open && (open.kind === "reps" || open.kind === "twin") && h.sets.length === 1 && h.sets[0]!.w === (pending?.w ?? undefined) && !/\b(?:for|by|x|at)\b/.test(words)) { pickReps(h.sets[0]!.r!); return; }
        const sets = h.sets.map((set, i): Said => {
          const at0 = h.sets.length > 1 ? turnIdxs[i]! : idx;
          const w = set.w === undefined && set.r !== undefined && at0 === idx ? pending?.w : set.w;
          // On the warm-up side a set is a warm-up until it is the work's own weight.
          const isWarm = !!h.warm || (h.sets.length === 1 && warm && !((w ?? 0) >= (workSeed?.w ?? Infinity) * 0.95));
          return { idx: at0, set: { ...set, ...(w !== undefined ? { w } : {}) }, ...(isWarm ? { warm: true } : {}) };
        });
        weigh(sets, words, at, !!open && (answer || open.kind !== "set" || !!open.why));
        return;
      }
      default: setMiss(words); if (wait) talk.say(SAID.missed);
    }
  };
  const talk = useSetTalk({ onHeard: hear });
  // LOG A DROP (Part 3 wave 2). A segment right after the last working set,
  // opened at that set's own numbers so the only thing to change is the
  // weight he actually dropped to (the chip is a tap away, and the brief's
  // 75 percent is not a training rule). No rest starts: a drop is the same
  // set continuing. Counted in tonnage, nowhere else.
  const lastWorkForDrop = exercise.kind === "weight_reps" ? [...logged].reverse().find((x) => !x.warmup && !x.drop && !x.skipped) : undefined;
  const logDrop = () => {
    if (!lastWorkForDrop) return;
    const e: SetEntry = { ...duplicateEntry(lastWorkForDrop), drop: true, state: "reported" };
    const before = logged;
    if (onLog(e) === false) { setWait({ kind: "failed", at: Date.now(), jobs: [{ idx, entry: e }], tries: 1 }); return; }
    setReceipt({ ids: [e.id], note: "Tap It to Set the Weight", undo: () => { onSetLogged(before, idx); setReceipt(null); } });
  };

  /** THE MORE SHEET'S LINES (2026-09-26): every secondary move on this lift,
   *  in one place, in the order they are reached for mid-set. Each is the
   *  same handler the old red line called; only the door moved. The superset
   *  is not here: its chip stays in the header (Dave, 2026-09-21 and
   *  2026-09-26), and Skip is offered only while nothing is logged, since
   *  skipping discards the sets that were done. */
  const moreActions: SheetAction[] = [
    // What he reaches for with a bar in front of him comes first; what the lift IS (its equipment, its muscles) is set once and stands
    // last. Swap and History were under four setup lines (31 December 2026).
    ...(lastWorkForDrop && !cond ? [{ label: "Log a Drop", onClick: logDrop }] : []),
    ...(loadCalcFor(style) && !cond ? [{ label: loadCalcFor(style)!, onClick: () => setPlatesOpen(true) }] : []),
    // REST BY HAND (2026-10-17, defect J): with the rest preset Off nothing
    // ever started a timer. One line, four picks, the same deadline the
    // automatic rest writes.
    ...(!cond && restEndsAt == null ? [{ label: "Start Rest", onClick: () => setRestPickOpen(true) }] : []),
    { label: "Swap Exercise", onClick: () => setSwapOpen(true) },
    ...(logged.length === 0 ? [{ label: "Skip This Exercise", onClick: onSkip }] : []),
    ...(onOpenHistory ? [{ label: "Exercise History", onClick: onOpenHistory }] : []),
    ...(!!onGroupToday && pickable.length >= 2 ? [{ label: pairLabel ? "Edit the Superset" : "Superset", onClick: () => setPickOpen(true) }] : []),
    ...(onUpdateProgram ? [{ label: "Also Update the Program", onClick: onUpdateProgram }] : []),
    // WHAT IT LOADS WITH AND WHAT IT TRAINS: the lift's own facts, each a door (they were chips under the set).
    ...(onSetLoad ? [{ label: `Equipment, ${style.equipment ? styleSummary(style) : "Not Set"}`, onClick: () => setLoadAt(idx) }] : []),
    ...(muscles && onSetMuscles ? [
      { label: `Main Muscle, ${muscles.primary.map((m) => MUSCLE_LABEL[m]).join(", ") || "Not Set"}`, onClick: () => setMuscleRole("primary") },
      { label: `Other Muscles, ${muscles.secondary.map((m) => MUSCLE_LABEL[m]).join(", ") || "None"}`, onClick: () => setMuscleRole("secondary") },
    ] : []),
  ];
  /** The Superset chip's two doors. Making a pair asks where it lives; a
   *  program pair asks the same on the way out; a pair made today is
   *  released on the spot, because there is nothing else it could mean. */
  /** "Every Push Day" is offered only when every picked lift is on the day. */
  const canLinkProgram = (ids: string[]) => !!onGroupProgram && ids.every((id) => dayExercises.some((e) => e.id === id));
  const dayWord = workoutTitle(programDay?.name ?? live.dayName);
  /** Breaking this lift's group: today's own is released on the spot, a
   *  program group asks today or every day. */
  const breakUp = onUngroup && pairLabel ? () => (isLiveGroup(live.groups, exercise.id) ? onUngroup("today") : setBreakAsk(true)) : null;
  const canSuperset = !!onGroupToday && pickable.length >= 2;
  const supersetChip = canSuperset ? () => setPickOpen(true) : null;
  const pickItems: PickItem[] = pickable.map((e) => ({ id: e.exerciseId, label: liftTitle(e.name), ...(labels.get(e.exerciseId) ? { sub: `Superset ${labels.get(e.exerciseId)}` } : {}) }));
  const nameOf = (id: string) => liftTitle(live.exercises.find((e) => e.exerciseId === id)?.name ?? "");
  const pickDone = (ids: string[]) => {
    setPickOpen(false);
    if (ids.length < 2) return;
    if (canLinkProgram(ids)) setScopeAsk(ids);
    else onGroupToday?.(ids);
  };
  /** The Set sheet's target and its writes, all through changeSets so a
   *  delete gets the app's standard receipt and Undo. */
  const openSet = openSetId ? logged.find((e) => e.id === openSetId) ?? null : null;
  const openSetNo = openSet ? workNumbers(logged)[logged.indexOf(openSet)] ?? 1 : 0;
  const patchSet = (id: string, p: Partial<SetEntry>) => changeSets(logged.map((e) => (e.id === id ? { ...e, ...p } : e)));
  /** THE SESSION'S PLAN, EDITED FROM A DASHED ROW (defect C). `exercise.sets`
   *  is this session's plan (GymFlow reads WorkoutExercise.plan into it), so
   *  the write goes back to that field on the live entry, and the program
   *  stays as it was. */
  const openPlan = openPlanId ? exercise.sets.find((e) => e.id === openPlanId) ?? null : null;
  const openPlanNo = openPlan ? planEx.sets.filter((e) => !e.warmup && !e.skipped).indexOf(openPlan) + 1 : 0;
  const writePlan = (next: SetEntry[]) => onFit({ exercises: live.exercises.map((e, i) => (i === idx ? { ...e, plan: next } : e)) });
  /** A dashed row's strip position, back to the planned set it stands for:
   *  the Now row is ghost[0] (and on the Warm-Up side is a warm-up, so the
   *  plan's rows sit one further down). */
  const openGhostAt = (pos: number) => {
    const g = pos - logged.length;
    const planned = planGhosts[warm ? g - 1 : g];
    if (planned) setOpenPlanId(planned.id);
  };
  /** The suggestion, folded into the Now row (2026-09-26). */
  const [whyOpen, setWhyOpen] = useState(false);
  /** The published rule (brief section 7), one tap from Why. */
  const [howOpen, setHowOpen] = useState(false);
  // THE OFFER AND ITS REASON (section 10, 2026-10-17). The reason is the line,
  // as facts: what he did last time, what that meant against the range, and
  // the step, plus the reps to expect after a jump. Use fills the fields and
  // hides once they already say it; under "prefill" they already do.
  const showSugg = !warm && !!suggestion && showNow;
  const suggests = showSugg && fillable(suggestion) && !((suggestion.next.w ?? 0) === (pending?.w ?? 0) && (suggestion.next.r ?? 0) === (pending?.r ?? 0));
  // FILLED IN, THE LINE SAYS WHY (2026-10-17, item 6 behind Dave's prefill
  // answer). With the step already in the fields, "Suggested 280 Lb × 6"
  // would say the fields twice. The line carries the because-clause and the
  // reps to expect instead, after Last and its Use Last, which is the one-tap
  // way back to what he did last time. Change the numbers and the line goes
  // back to Suggested with Use. Behind Why: his own last sets and the step.
  const filledIn = showSugg && prefillStep && !suggests;
  const because = filledIn ? suggestion.reason[1] : undefined;
  // WITH NO LAST LINE, THE WAY BACK IS STILL ONE TAP (Show Last off): Use and
  // the numbers the set would have opened at without the step.
  const revertTo = filledIn && !lastHit && seededWork && ((seededWork.w ?? 0) !== (suggestion.next.w ?? 0) || (seededWork.r ?? 0) !== (suggestion.next.r ?? 0)) ? seededWork : null;
  const nowExtra = suggestion && showSugg ? (
    <>
      {filledIn
        ? <>
            {because && <span className="fact est">{because}</span>}
            {suggestion.expect && <span className="fact est">{suggestion.expect}</span>}
            {revertTo && (
              <button type="button" className="set-last-act" aria-label={`Use ${lineCase(formatSet(exercise, revertTo))}, without the step`}
                onClick={(e) => { e.stopPropagation(); putDraft({ ...fieldsOf(revertTo), warm: false }); }}><span className="act">{`Use ${lineCase(formatSet(exercise, revertTo))}`}</span></button>
            )}
          </>
        : suggestion.kind === "stall" ? <span className="fact est">{suggestion.reason[1]}</span>
        : <span className="fact est">{`Suggested ${lineCase(formatSet(exercise, suggestion.next))}`}</span>}
      {suggests && (
        <button type="button" className="set-last-act" aria-label={`Use ${lineCase(formatSet(exercise, suggestion.next))}, the suggested set`}
          onClick={(e) => { e.stopPropagation(); putDraft({ ...fieldsOf({ id: "", ...suggestion.next }), warm: false }); }}><span className="act">Use</span></button>
      )}
      <button type="button" className="set-last-act" aria-expanded={whyOpen} onClick={(e) => { e.stopPropagation(); setWhyOpen((o) => !o); }}><span className="act">{whyOpen ? "Hide Why" : "Why"}</span></button>
      {whyOpen && suggestion.basis && (
        // THE REASON, BEHIND WHY (section 10): his own last sets, what they
        // meant against the range, the step, and the reps to expect.
        <div className="ins-rows ins-ev se-sugg-why">
          <div className="facts">
            {suggestion.reason.filter((part) => part !== because).map((part) => <span className="fact est" key={part}>{part}</span>)}
            {suggestion.expect && !filledIn && <span className="fact est">{suggestion.expect}</span>}
            {suggestion.sets !== undefined && <span className="fact est">{lineCase(`${suggestion.sets} ${suggestion.sets === 1 ? "set" : "sets"}`)}</span>}
            {suggestion.addSet && <span className="fact est">Room for One More Set This Week</span>}
            {suggestion.addSet && suggestion.addSetWhy?.map((part) => <span className="fact est" key={part}>{part}</span>)}
          </div>
          <div className="ins-row"><span className="ins-k">Why</span><span className="ins-sub">{suggestion.why}</span></div>
          <div className="ins-row"><span className="ins-k">Exercise</span><span className="ins-sub">{suggestion.basis.variant}</span></div>
          <div className="ins-row"><span className="ins-k">Read</span><span className="ins-sub">{suggestion.basis.source}</span></div>
          <div className="ins-row"><span className="ins-k">Sets</span><span className="ins-sub">{suggestion.basis.role}</span></div>
          <div className="ins-row"><span className="ins-k">Range</span><span className="ins-sub">{suggestion.basis.range}</span></div>
          <div className="ins-row"><span className="ins-k">Increment</span><span className="ins-sub">{suggestion.basis.increment}</span></div>
          <div className="ins-row"><span className="ins-k">Marks</span><span className="ins-sub">{suggestion.basis.marks}</span></div>
          {/* THE RULE ITSELF (brief section 7): the same words every session, one tap away from the reason. */}
          <button type="button" className="set-last-act" aria-haspopup="dialog" onClick={(e) => { e.stopPropagation(); setHowOpen(true); }}><span className="act">How Suggestions Work</span></button>
        </div>
      )}
    </>
  ) : warm && warmComputed && showNow && warmSeed ? (
    // A COMPUTED WARM-UP SAYS SO (defect I): with no warm-ups of his own to
    // open on, the ramp's step is a suggestion, in the suggestion's own ink.
    <span className="fact est">{`Suggested ${lineCase(formatSet(exercise, warmSeed))}`}</span>
  ) : null;
  // THE TWO QUESTIONS (gym/PlanQuestion.tsx), before the first working set
  // only. The lighter one goes first: a yes to it answers for the day.
  const askLighter = workLogged === 0 && showNow ? suggestion?.lighter ?? null : null;
  const askStall = workLogged === 0 && showNow && !askLighter && suggestion?.kind === "stall" ? suggestion : null;
  const answerLighter = (yes: boolean) => {
    if (!askLighter) return;
    const before = live.lighter;
    const key = askLighter.scope === "week" ? "week" : current.exerciseId;
    putDraft(null);
    onFit({ lighter: { ...before, [key]: yes ? "yes" : "no" } });
    showToast({ message: yes ? "Lighter Workout Set" : "Training as Planned", actionLabel: "Undo", onAction: () => { putDraft(null); onFit({ lighter: before }); } });
  };
  const answerStall = (to: SetLog, range: { low: number; high: number }) => {
    if (!askStall) return;
    const undo = onAcceptSuggestion?.(stallAnswer(askStall, to, range)) ?? null;
    setStallDone(current.exerciseId);
    putDraft({ ...fieldsOf({ id: "", ...to }), warm: false });
    showToast({
      message: `${undo ? "Plan Set to" : "Opens at"} ${lineCase(formatSet(exercise, to))}`,
      actionLabel: "Undo", onAction: () => { undo?.(); setStallDone(null); putDraft(null); },
    });
  };
  const numbersOf = ({ w, r, v, t, extra }: SetLog): SetLog => ({ ...(w !== undefined ? { w } : {}), ...(r !== undefined ? { r } : {}), ...(v !== undefined ? { v } : {}), ...(t !== undefined ? { t } : {}), ...(extra !== undefined ? { extra } : {}) });
  /** Whose sets the page asks for: this lift, then the partners still owed one this round. */
  const turnIdxs = members.length > 1 && !cond && !current.skipped
    ? [idx, ...[...members.slice(members.findIndex((m) => m.id === exercise.id) + 1), ...members.slice(0, members.findIndex((m) => m.id === exercise.id))]
      .filter((m) => (loggedByExerciseId[m.id] ?? 0) <= (loggedByExerciseId[exercise.id] ?? 0) && (m.sets.length === 0 || (loggedByExerciseId[m.id] ?? 0) < m.sets.length))
      .map((m) => live.exercises.findIndex((x) => x.exerciseId === m.id && !x.skipped)).filter((i) => i >= 0 && i !== idx)]
    : [idx];
  const online = useOnline();
  const top = useRef<HTMLDivElement>(null);
  // Another lift, or the page behind, opens at its top.
  useEffect(() => { top.current?.closest(".app-scroll")?.scrollTo?.({ top: 0 }); }, [idx, whole]);
  const untouched = !draft || (["w", "r", "v", "t"] as const).every((k) => (draft[k] ?? "") === (fieldsOf(seed)[k] ?? ""));
  /** Use Last hides once the fields already say it. */
  const nowLast = lastHit && !warm ? lastHit.sets[workLogged] : undefined;
  const nowMatchesLast = !!nowLast && (nowLast.w ?? 0) === (pending?.w ?? 0) && (nowLast.r ?? 0) === (pending?.r ?? 0) && (nowLast.v ?? 0) === (pending?.v ?? 0) && (nowLast.t ?? 0) === (pending?.t ?? 0);

  // ---- what the page says -------------------------------------------------
  const unit = exercise.unit ?? "";
  /** "535 × 5, 5, 5" when the weight held, each set whole when it did not. */
  const setsLine = (fx: { kind: MeasureKind; unit?: string; timeUnit?: string }, sets: SetEntry[]) => {
    const w = sets[0]?.w;
    if (fx.kind === "weight_reps" && w && sets.every((x) => x.w === w && x.r)) return `${w} × ${sets.map((x) => x.r).join(", ")}`;
    if (fx.kind === "weight_reps" && sets.every((x) => x.w && x.r)) return sets.map((x) => `${x.w} × ${x.r}`).join(", ");
    return sets.map((x) => lineCase(formatSet(fx, x))).join(", ");
  };
  const nums = workNumbers(logged);
  const setName = warm ? "Warm-Up" : `Set ${count.nowNo}`;
  const partWord = (label: string) => label;
  const parts: NumPart[] = [...fieldsFor(exercise.kind, { ...style, unit: exercise.unit, rack: exRack })].sort((a, b) => (a.key === "w" ? -1 : b.key === "w" ? 1 : 0))
    // A lift that takes no weight shows its reps alone; More, or saying "plus 25", adds some.
    .filter((f) => !(f.key === "w" && !fields.w && !!seed?.r && typing?.key !== "w" && !weightOpen))
    .map((f) => ({ key: f.key, label: `${setName} ${partWord(f.label)}`, ...(f.key === "w" ? { unit } : f.key === "r" ? {} : { unit: f.key === "t" ? exercise.timeUnit ?? "min" : unit }) }));
  if (parts.length === 1 && parts[0]!.key === "r") parts[0]!.unit = exercise.kind === "rounds" ? "Rounds" : "Reps";
  const counted = fieldsFor(exercise.kind, { ...style, unit: exercise.unit }).map((f) => f.label).filter((l) => !/^(?:Weight|Reps|Rounds|Time|Distance|Height)$/.test(l));
  const roundNo = Math.min(...turnIdxs.map((i) => setCount(live.exercises[i]!.sets, 0).done)) + 1;
  const both = turnIdxs.length > 1 && !warm;
  const mates = both ? turnIdxs.slice(1).map((i) => ({ i, ...liftAt(i) })) : [];
  const bothReady = both && loggable && mates.every((m) => isLoggable(m.ex.kind, loadStyleOf(m.ex), m.o.workSeed));
  const didBoth = () => {
    if (!pending) return;
    const at = Date.now();
    write([jobFor(idx, numbersOf(pending), { warm: false }), ...mates.map((m) => jobFor(m.i, numbersOf(m.o.workSeed!), { warm: false }))], at);
  };
  const typeKey = (k: string) => {
    if (!typing) return;
    const was = typing.fresh ? "" : fields[typing.key] ?? "";
    const next = k === "del" ? (fields[typing.key] ?? "").slice(0, -1) : k === "." && !was ? "0." : was + k;
    if (!/^\d{0,5}(\.\d{0,2})?$/.test(next)) return;
    putDraft({ ...fields, [typing.key]: next, warm });
    setTyping({ ...typing, fresh: false });
  };
  const openPad = (key: NumKey) => {
    if (wait && "sets" in wait && wait.sets.length === 1 && wait.sets[0]!.idx === idx) putDraft({ ...fieldsOf({ id: "", ...wait.sets[0]!.set }), warm: !!wait.sets[0]!.warm });
    talk.hush();
    setTyping((t) => (t?.key === key ? t : { key, fresh: true }));
  };
  const fixNumbers = () => {
    openPad(exercise.kind === "weight_reps" ? "w" : parts[0]!.key);
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".wl-in")?.focus());
  };
  const said = wait && "sets" in wait ? wait.sets : null;
  const shownSaid = said?.length === 1 ? fieldsOf({ id: "", ...said[0]!.set }) : null;
  const saidParts: NumPart[] = said?.length === 1 && liftAt(said[0]!.idx).ex.kind === "weight_reps" && said[0]!.set.w
    ? [{ key: "w", label: `${setName} Weight`, ...(wait?.kind === "unit" ? {} : { unit }) }, { key: "r", label: `${setName} Reps` }] : parts;
  const waitRest = wait && wait.kind !== "failed" && said && !said[0]!.warm
    ? restAfter(said.reduce<Record<string, number>>((m, x) => { const id = live.exercises[x.idx]!.exerciseId; return { ...m, [id]: (m[id] ?? 0) + 1 }; }, { ...loggedByExerciseId }), dayEx.find((e) => e.id === live.exercises[said[said.length - 1]!.idx]!.exerciseId) ?? me) : 0;
  const bestWord = (() => { const b = said ? bestHere(said[0]!.idx) : bestHere(idx); return b ? `Your Best Here Is ${Math.round(b * 10) / 10}` : ""; })();
  const nextEx = nextIdx >= 0 ? live.exercises[nextIdx]! : null;
  const nextNumbers = nextEx ? (() => { const { o } = liftAt(nextIdx); return o.workSeed && !liftAt(nextIdx).ex.cond ? shortSet(nextEx, o.workSeed) : ""; })() : "";
  /** After a superset: the next lift that is not in it and has work left. */
  const afterIdx = members.length > 1 ? live.exercises.findIndex((e, i) => i > idx && !e.skipped && !members.some((m) => m.id === e.exerciseId) && !setCount(e.sets, plannedFor(e)).complete) : -1;
  const planNext = planGhosts[warm ? 0 : 1];
  const planNextNo = count.nowNo + (warm ? 0 : 1);
  const planNextSet: SetEntry | null = planNext ? (() => { const { w: _w, r: _r, ...rest } = planNext; return { ...rest, ...(ahead?.w ? { w: ahead.w } : planNext.w ? { w: planNext.w } : {}), ...(ahead?.r ? { r: ahead.r } : planNext.r ? { r: planNext.r } : {}) }; })() : null;
  const leave = (go: () => void) => { if (wait) { setMiss(null); talk.say(SAID.first); setHeld(true); return; } go(); };
  const back = backLabel;
  // ---- the lines of sets that are in ---------------------------------------
  const lineFor = (i: number, e: SetEntry, name: string) => {
    const { ex } = i === idx ? { ex: exercise } : liftAt(i);
    const mine = receipt && receipt.ids[receipt.ids.length - 1] === e.id;
    const changing = wait && "id" in wait && wait.id === e.id;
    const best = celebrations && !e.warmup && isSessionPR(history, ex, ex.kind, live.exercises[i]!.sets, live.exercises[i]!.sets.indexOf(e));
    const plain = lineCase(formatSet({ ...ex, sided: loadStyleOf(ex).sided }, e, { bodyweight: true }));
    return (
      <SetLine key={e.id} name={name} lit={!!changing} best={best && !e.skipped} openLabel={`${name}, ${plain}, Tap to Edit`}
        value={e.skipped ? "Skipped" : e.done && !e.w && !e.r && !e.v ? "Done" : shortSet(ex, e)} onOpen={() => { if (i !== idx) onMove(i); setOpenSetId(e.id); }}
        note={mine ? receipt.note : e.moved === "grind" ? "Grind" : e.moved === "missed" ? "Missed" : undefined} onUndo={mine && !wait ? receipt.undo : undefined} />
    );
  };
  const warmDone = logged.filter((e) => e.warmup);
  const setLines = members.length > 1
    ? (() => {
        // Round by round: A1 then A2, each with the drops that followed it.
        const rows = members.flatMap((m, turn) => {
          const i = live.exercises.findIndex((x) => x.exerciseId === m.id), label = labels.get(m.id) ?? "";
          let round = 0;
          return i < 0 ? [] : live.exercises[i]!.sets.filter((x) => !x.warmup).map((e) => ({ i, turn, e, round: e.drop ? round : ++round, name: `${label} ${e.drop ? "Drop" : `Set ${round}`}` }));
        });
        return rows.sort((x, y) => x.round - y.round || x.turn - y.turn).map((r) => lineFor(r.i, r.e, r.name));
      })()
    : logged.map((e, i) => (e.warmup ? null : lineFor(idx, e, e.drop ? "Drop" : `Set ${nums[i]}`)));

  // ---- the set he is on, in every state it can be in -------------------------
  const typed = typing !== null;
  const outOf = members.length > 1 ? `Round ${roundNo}${me.sets.length ? ` of ${me.sets.length}` : ""}` : warm ? "Warm-Up" : count.target > 0 && count.nowNo <= count.target ? `Set ${count.nowNo} of ${count.target}` : `Set ${count.nowNo}`;
  const typeable = parts.map((p) => p.key);
  const saidLift = said && said[0]!.idx !== idx ? `${liftTitle(liftAt(said[0]!.idx).ex.name)}, ` : "";
  const field = !wait || wait.kind === "fix" || wait.kind === "off" || wait.kind === "which" || (wait.kind === "failed" && (wait.jobs.length > 1 || wait.jobs[0]!.idx !== idx)) ? null : wait;
  const showing: SetLog | null = field?.kind === "failed" ? field.jobs[0]!.entry : null;
  const inField = showNow && !typed && field?.kind !== "rows" && !(said && said.length > 1);
  const choice = (label: string, go: () => void, primary = false, name?: string) => <button type="button" className={"wl-btn" + (primary ? " go" : "")} onClick={go} {...(name ? { "aria-label": name } : {})}>{label}</button>;
  const why = field?.kind === "set" ? field.why : null;
  const question = !wait ? null : (
    <>
      <div className="wl-cap">
        {wait.kind === "failed" ? <span><b>That Didn’t Save</b> <span className="wl-br">Your Numbers Are Still Here</span></span>
          : wait.kind === "twin" ? <span><b>{`Was That ${wait.pair[0]} or ${wait.pair[1]}?`}</b></span>
          : wait.kind === "reps" ? <span><b>{`I Got ${wait.sets[0]!.set.w}, How Many Reps?`}</b></span>
          : wait.kind === "unit" ? <span><b>{`This Lift Is in ${unit === "kg" ? "Kilos" : "Pounds"}, Which Did You Mean?`}</b></span>
          : wait.kind === "which" ? <span><b>{`Is ${wait.n} the Reps or the Weight?`}</b></span>
          : wait.kind === "fix" ? <span><b>{`Change It to ${shortSet(liftAt(wait.idx).ex, { ...live.exercises[wait.idx]!.sets.find((x) => x.id === wait.id), ...wait.to })}?`}</b></span>
          : wait.kind === "off" ? <span><b>Take This Set Off?</b></span>
          : why === "never" ? <span><b>That Can’t Be Right</b>{bestWord && <span className="wl-br">{bestWord}</span>}</span>
          : why === "best" ? <span><b>That’s Over Twice Your Best</b>{bestWord && <span className="wl-br">{bestWord}</span>}</span>
          : why === "far" ? <span><b>{pending && saidLift === "" ? `That’s Far From ${shortSet(exercise, pending)}` : "That’s Far From the Plan"}</b><span className="wl-br">{`I Heard “${wait.heard}”`}</span></span>
          : wait.heard ? <span>I Heard <b>{`“${wait.heard}”`}</b></span> : null}
      </div>
      <Pair>
        {wait.kind === "failed" ? <>{choice("Try Again", () => keep(), true)}{wait.tries > 1 && choice("Keep It Open", () => { write(wait.jobs, wait.at, true); }, false, "Keep It in the Open App")}</>
          : wait.kind === "twin" ? wait.pair.map((n) => <Fragment key={n}>{choice(String(n), () => pickReps(n), false, `${n} Reps`)}</Fragment>)
          : wait.kind === "reps" ? choice(pending?.r ? `${pending.r} Reps` : "Type the Reps", () => (pending?.r ? pickReps(pending.r) : fixNumbers()))
          : wait.kind === "unit" ? (() => {
              const s = wait.sets[0]!.set, as = inUnit("weight_reps", { w: s.w! }, wait.said, unit || "lb").w!;
              const pick = (w: number) => weigh([{ idx: wait.sets[0]!.idx, set: { ...s, w } }], wait.heard ?? "", wait.at, true);
              return <>{choice(lineCase(`${s.w} ${unit || "lb"}`), () => pick(s.w!))}{choice(lineCase(`${s.w} ${wait.said}, so ${as}`), () => pick(as))}</>;
            })()
          : wait.kind === "which" ? <>{choice(`${wait.n} Reps`, () => setWait({ kind: "fix", idx: wait.idx, id: wait.id, to: { r: wait.n }, at: wait.at }))}{choice(lineCase(`${wait.n} ${unit}`), () => setWait({ kind: "fix", idx: wait.idx, id: wait.id, to: { w: wait.n }, at: wait.at }))}</>
          : why ? <>{choice("Fix the Number", fixNumbers, true)}{why !== "never" && choice("It’s Right", () => keep())}</>
          : choice("Save It", () => keep(), true)}
      </Pair>
    </>
  );

  const example = both ? `${pending ? aloud(idx, pending) : "130 for 12"}, then ${mates[0]!.o.workSeed ? aloud(mates[0]!.i, mates[0]!.o.workSeed) : "180 for 12"}`
    : loggable && pending ? aloud(idx, pending) : exercise.kind === "weight_reps" ? "135 for 10" : exercise.kind === "reps" ? "12 Reps" : "45 Seconds";
  const nextStep = nextEx ? `Next: ${liftTitle(nextEx.name)}` : "Finish Workout";
  const canTalk = !cond && !current.skipped && exercise.kind !== "done";
  const busyTalk = talk.state !== "off";
  const hint = held ? <b>Save or Cancel This Set First</b>
    : talk.error && !busyTalk ? <>{talk.error}{talk.canRetry && <> <button type="button" className="wl-link" onClick={talk.retry}>Send It Again</button></>}</>
    : talk.state === "listening" ? "Stops by Itself When You Do"
    : talk.state === "answering" ? "Silence Never Saves"
    : miss ? <>{`I Heard “${miss}”, Say It Like `}<b>“{example}”</b></>
    : wait?.kind === "unit" || wait?.kind === "which" ? "Tap the One You Meant" : wait ? <>Say <b>{wait.kind === "failed" ? "“Try Again”" : wait.kind === "twin" ? `“${wait.pair[0]}”` : wait.kind === "reps" ? "“5 Reps”" : why === "never" ? `“${example}”` : "“Save It”"}</b>{wait.kind === "failed" ? "" : " or Say It Again"}</>
    : !online && canTalk ? <>Talking Needs a Signal, Tap <b>Did It</b> or a Number</>
    : !loggable && showNow ? notLoggableWhy(exercise.kind, pending)
    : planComplete && !extraOpen ? null
    : showNow ? <>Say <b>“{example}”</b>{both ? "" : ", or Tap a Number"}</> : null;

  const talkButton = (label: string, small = false) => <TalkButton talk={talk.supported ? talk : { ...talk, start: () => setVoiceOpen(true) }} label={label} small={small} />;
  const dock = typed ? (
    <NumberPad onKey={typeKey}>
      {!loggable && <div className="wl-hint" role="status">{notLoggableWhy(exercise.kind, pending)}</div>}
      <div className="wl-row">
        <button type="button" className="wl-btn go" aria-label={"Save, " + logButtonLabel({ ...exercise, sided: style.sided }, pending, warm)} onClick={() => log()} disabled={!loggable}>{pending && loggable ? `Save ${shortSet(exercise, pending)}` : "Save"}</button>
        <button type="button" className="wl-btn" onClick={closePad}>Not Yet</button>
      </div>
    </NumberPad>
  ) : (
    <>
      <div className="wl-hint" role="status">{hint}</div>
      <div className="wl-row">
        {current.skipped ? <button type="button" className="wl-btn go" onClick={goNext}>{nextStep}</button>
          : cond ? <>
              <button type="button" className={"wl-btn" + (planComplete ? "" : " go")} onClick={() => setClockOpen(true)}>{logged.length === 0 ? "Start the Clock" : "Run It Again"}</button>
              {logged.length > 0 && <button type="button" className={"wl-btn" + (planComplete ? " go" : "")} onClick={goNext}>{nextStep}</button>}
            </>
          : wait ? <>{online && talkButton("Say It Again")}<button type="button" className="wl-did" onClick={drop}>Cancel</button></>
          : planComplete && !extraOpen ? <><button type="button" className="wl-btn go" onClick={goNext}>{nextStep}</button>{canTalk && online && talkButton("Say It", true)}</>
          : exercise.kind === "done" ? <button type="button" className="wl-btn go" onClick={() => log()}>{logButtonLabel(exercise, pending, warm)}</button>
          : online ? <>{talkButton(both ? "Say Your Sets" : warm ? "Say Your Warm-Up" : "Say Your Set")}{busyTalk && talk.state !== "writing" ? <StopTalk onClick={talk.hush} />
              : both ? <DidIt words="Did It" small={turnIdxs.length === 2 ? "Both" : `All ${turnIdxs.length}`} label="Did It, All of This Round" onClick={didBoth} disabled={!bothReady} />
              : <DidIt words="Did It" {...(loggable && pending ? { small: shortSet(exercise, pending) } : {})} label={`Did It, ${logButtonLabel({ ...exercise, sided: style.sided }, pending, warm)}`} onClick={() => log()} disabled={!loggable} />}</>
          : <><button type="button" className="wl-did wide" aria-label={`Did It, ${logButtonLabel({ ...exercise, sided: style.sided }, pending, warm)}`} disabled={!loggable} onClick={() => log()}><span>{pending && loggable ? `Did ${shortSet(exercise, pending)}` : "Did It"}</span></button>
              <button type="button" className="wl-did" onClick={fixNumbers}>Type</button></>}
      </div>
    </>
  );

  // THE WARM-UP AND THE COOL-DOWN (D3-C; Dave 2026-09-16: "you actually took the color out of warm up and cool down sections"): the
  // day's own checklists, each in its own tone, each with its Skip on the label row (Dave 2026-10-05). On the Whole Workout page.
  const blocks = (
    <div className="wl-blocks">
      {warmBlocks.length > 0 && !live.warmSkipped && (
        <div className="pad-x"><div className="card list-card-ruled banner-warn">
          <div className="grp"><div className="eyebrow eyebrow-warn">Warm-Up{programDay?.warmUpMin ? ` · ${spanLabel(programDay.warmUpMin)}` : ""}</div>
            <button type="button" className="see-all pill-action" aria-label="Skip the Warm-Up" onClick={() => onFit({ warmSkipped: true })}>Skip</button>
          </div>
          {warmBlocks.map((b) => {
            const done = !!live.warmDone?.includes(b.id);
            return (
              <div className="row" role="button" tabIndex={0} key={b.id} onClick={() => toggleBlock("warm", b.id)}>
                <KindGlyph kind="gym" />
                <div className="row-grow">
                  <div className="conn-name">{b.name}</div>
                  {b.amount && <div className="conn-meta">{b.amount}</div>}
                </div>
                {done && <span className="pill pill-good">Done</span>}
              </div>
            );
          })}
        </div></div>
      )}
      {coolBlocks.length > 0 && !live.skipCool && !live.coolSkipped && (
        <div className="pad-x"><div className="card list-card-ruled banner-cool">
          <div className="grp"><div className="eyebrow eyebrow-cool">Cool-Down{programDay?.coolDownMin ? ` · ${spanLabel(programDay.coolDownMin)}` : ""}</div>
            <button type="button" className="see-all pill-action" aria-label="Skip the Cool-Down" onClick={() => onFit({ coolSkipped: true })}>Skip</button>
          </div>
          {coolBlocks.map((b) => {
            const done = !!live.coolDone?.includes(b.id);
            return (
              <div className="row" role="button" tabIndex={0} key={b.id} onClick={() => toggleBlock("cool", b.id)}>
                <KindGlyph kind="gym" />
                <div className="row-grow">
                  <div className="conn-name">{b.name}</div>
                  {b.amount && <div className="conn-meta">{b.amount}</div>}
                </div>
                {done && <span className="pill pill-good">Done</span>}
              </div>
            );
          })}
        </div></div>
      )}
    </div>
  );

  const page = whole ? (
    <WholeWorkout
      title={workoutTitle(live.dayName)} back={back} onBack={onBack} onClose={() => setWhole(false)} closeTo={liftTitle(exercise.name)} barRef={logbarRef}
      onFinish={() => leave(onFinish)} onPause={onPause ?? onBack} {...(onCancel ? { onCancel: () => setCancelAsk(true) } : {})}
      done={loggedTotal} total={plannedTotal} {...(finishMs != null ? { finish: clock(finishMs), budget: clock(live.startedAt + (live.budgetMin ?? 0) * 60_000) } : {})}
      lifts={live.exercises.map((e, i) => {
        const work = e.sets.filter((x) => !x.warmup && !x.skipped), planned = plannedFor(e), c = setCount(e.sets, planned);
        const l = !e.skipped && !c.complete ? liftAt(i) : null, o = l && !l.ex.cond ? l.o.workSeed : null;
        const st = i === idx ? style : loadStyleOf(e), m = rowMuscle(e);
        return {
          key: e.exerciseId + i, name: liftTitle(e.name), on: i === idx, ...(labels.get(e.exerciseId) ? { pair: labels.get(e.exerciseId)! } : {}),
          facts: work.length ? setsLine(e, work) : planned ? lineCase(`${planned} ${entryNoun(e.kind, planned !== 1)}`) : "", ...(m ? { muscle: MUSCLE_LABEL[m] } : {}),
          state: e.skipped ? "Skipped" : c.complete ? "Done" : work.length ? lineCase(`${c.done} of ${c.target} sets`) : o ? shortSet(e, o) : "", complete: c.complete && !e.skipped,
          open: () => { onMove(i); setWhole(false); },
          ...(onSetLoad && e.kind === "weight_reps" ? { equipment: { word: st.equipment ? EQUIPMENT_LABEL[st.equipment] : "Not Set", open: () => setLoadAt(i) } } : {}),
          ...(onRemoveExercise && live.exercises.length > 1 ? { remove: () => onRemoveExercise(i) } : {}),
        };
      })}
      onAdd={() => (library.length > 0 ? setAddPickOpen(true) : setAddName(""))} onSwap={() => setSwapOpen(true)} swapName={liftTitle(exercise.name)}
      {...(canSuperset ? { onSuperset: () => setPickOpen(true) } : {})} {...(onAdjustTime ? { onTime: onAdjustTime } : {})}>
      {blocks}
    </WholeWorkout>
  ) : (
    <>
      <div className="nav-bar">
        {/* THE BACK BUTTON IS THE WHOLE WORKOUT (the new pages, picture 16): every lift, what is done, and the moves that are about the
            day (add, swap, superset, short on time, cancel) are a page behind it, so this one holds the set and nothing else. */}
        <BackPill label={workoutTitle(live.dayName)} onClick={() => { setTyping(null); setWhole(true); }} />
        <div className="nav-title"><ElapsedClock live={live} /></div>
        <div className="nav-actions"><button type="button" className="nav-action-text" onClick={() => leave(onFinish)}>Finish</button></div>
      </div>
      <Marks lifts={live.exercises.map((e, i) => { const c = setCount(e.sets, plannedFor(e)); return { done: c.done, total: c.target, on: i === idx, skipped: !!e.skipped }; })}
        label={`Exercise ${idx + 1} of ${live.exercises.length}${plannedTotal ? `, ${loggedTotal} of ${plannedTotal} Sets` : ""}`} />

      <div className="wl-body">
        {!online && <div className="wl-off"><LiveIcon name="cloud" /><span>No Signal, Your Sets Are Safe on This Phone</span></div>}
        {/* LOG IT LATER (catalog §3.8): a backdated session says which day it lands on. */}
        {(live.backdated || gameLine) && <div className="wl-kick">{[live.backdated ? `Logging for ${monthDay(live.date)}` : "", gameLine ?? ""].filter(Boolean).map((t) => <span className="fact" key={t}>{t}</span>)}</div>}
        <h1 className="wl-name p3-q">{liftTitle(exercise.name)}</h1>
        <div className="wl-lead">
          <span>{header && lastHit?.sets.length ? `Last Time ${setsLine(lastHit.fx, lastHit.sets)}` : showLast ? "Your First Time on This One" : ""}</span>
          {!current.skipped && <button type="button" className="wl-link se-more" aria-haspopup="dialog" onClick={() => setMoreOpen(true)}>More</button>}
        </div>
        {exercise.note && !current.skipped && <div className="wl-kick">{exercise.note}</div>}
        {/* THE SUPERSET, ONE TAP BETWEEN ITS LIFTS (2026-09-27, Dave: "or at least have a button to easily swap"). */}
        {members.length > 1 && (
          <div className="wl-then se-turns" role="group" aria-label="Superset">
            {members.map((m) => { const li = live.exercises.findIndex((x) => x.exerciseId === m.id), on = m.id === exercise.id; return <button type="button" key={m.id} aria-pressed={on} onClick={() => { if (!on && li >= 0) onMove(li); }}>{labels.get(m.id) ?? ""} {on ? <b>{liftTitle(m.name)}</b> : liftTitle(m.name)}</button>; })}
          </div>
        )}

        {/* THE CATCH-UP LINE (D5-C): "Fall behind and one quiet banner offers the next lever." One offer, one loosener. */}
        {over != null && over >= 3 && !wait && !typed && (
          <SwipeAway id={"gym.over:" + live.startedAt} sign={String(Math.floor(over / 15))} label={lineCase(`${spanLabel(over)} over`)} className="catchup">
            <LineGlyph name="timer" />
            <div className="grow">
              <div className="catchup-t">{lineCase(`${spanLabel(over)} over`)}</div>
              {lever && <div className="facts"><span className="fact">{leverName}</span>{leverSave > 0 && <span className="fact est">{`Saves ${spanLabel(leverSave)}`}</span>}</div>}
            </div>
            <div className="catchup-acts">
              {lever && <button className="pill-act" onClick={applyLever}>{leverVerb}</button>}
              <button className="pill-act pill-quiet" onClick={() => onFit({ budgetMin: (live.budgetMin ?? 0) + 5 })}>+5 Min</button>
            </div>
          </SwipeAway>
        )}
        {(showWarm || showCool) && !wait && !typed && <button type="button" className="wl-lift" onClick={() => setWhole(true)}><LiveIcon name="motion" /><span className="wl-t"><b>{showWarm ? "Warm-Up First" : "Cool-Down Next"}</b><small>{(showWarm ? warmBlocks : coolBlocks).map((b) => b.name).join(", ")}</small></span></button>}

        {clockOpen && cond && (
          <ConditioningFace
            name={exercise.name}
            cond={cond}
            onFinish={(r) => { onLog(condResultEntry(exercise, r.elapsed, r.splits)); setClockOpen(false); }}
            onCancel={() => setClockOpen(false)}
          />
        )}

        {current.skipped ? <Field title="Skipped Today" calm>{null}</Field> : cond ? (
          <CondReceipt exercise={exercise} entries={logged} onChange={changeSets} lastLine={header ? `Last: ${header.last} on ${monthDay(header.date)}` : null} />
        ) : (
          <>
            <div className="wl-sets">
              {warmDone.length > 0 && (
                <div className="wl-set">
                  <span className="wl-ok wl-blank" aria-hidden="true" /><span className="wl-n">Warm-Up</span>
                  <span className="wl-warm">{warmDone.map((e) => <button type="button" className="wl-v" key={e.id} aria-label={`Warm-Up, ${lineCase(formatSet(exercise, e, { bodyweight: true }))}, Tap to Edit`} onClick={() => setOpenSetId(e.id)}>{shortSet(exercise, e)}</button>)}</span>
                  {receipt && warmDone[warmDone.length - 1]!.id === receipt.ids[receipt.ids.length - 1] && !wait && <button type="button" className="wl-link" onClick={receipt.undo}>Undo</button>}
                </div>
              )}
              {setLines}
            </div>

            {wait && (wait.kind === "fix" || wait.kind === "off" || wait.kind === "which") && <Field title={wait.kind === "off" ? "Not Changed Yet" : "Fix the Last Set"} state="Not Saved Yet">{question}</Field>}

            {/* REST (catalog §4.3, §4.2; the second largest thing on the page). key={restEndsAt} remounts it on a new deadline. While a
                spoken set waits, its rest is shown running from when he finished, with no sound and no buttons. */}
            {waitRest > 0 && wait ? <RestLine endsAt={wait.at + waitRest * 1000} startedAt={wait.at} />
              : restEndsAt != null && !typed && (
              <RestTimer
                key={restEndsAt}
                endsAt={restEndsAt}
                startedAt={live.restStartedAt}
                fillerName={filler?.name}
                onLogFiller={filler && fillerLiveIdx >= 0 ? () => { onMove(fillerLiveIdx); endRest(); } : undefined}
                onDismiss={endRest}
                notifyLine={restNotify ? restLine : undefined}
                onExtend={() => onFit({ restEndsAt: restEndsAt + 30_000 })}
              />
            )}

            {wait?.kind === "failed" && !field && <Field title="Not Saved" state="Still Here">{question}</Field>}
            {field && (field.kind === "rows" || (said && said.length > 1)) ? (
              <Field title={field.kind === "rows" ? "What I Heard" : outOf} state="Not Saved Yet">
                <div className="wl-two">
                  {field.kind === "rows" ? field.rows.map((r, i) => <div key={i}>{`${r.load} × ${r.reps}`}<small>{liftTitle(r.name)}{r.sets > 1 ? `, ${r.sets} Sets` : ""}</small></div>)
                    : said!.map((s) => <div key={s.idx}>{shortSet(liftAt(s.idx).ex, s.set)}<small>{liftTitle(liftAt(s.idx).ex.name)}</small></div>)}
                </div>
                {question}
              </Field>
            ) : (showNow || field) && (
              <Field title={saidLift + (field && saidLift ? "One Set" : outOf)} state={field ? (field.kind === "failed" ? "Not Saved" : "Not Saved Yet") : typed ? "Typing" : talk.state === "listening" ? "Listening" : talk.state === "writing" ? "Writing It Down" : "Planned"}
                action={!field && !busyTalk && exercise.kind === "weight_reps" && !(members.length > 1) ? (
                  <span className="se-mode" role="group" aria-label="Set type"><button type="button" className="wl-link" onClick={() => flipMode(!warm)}>{warm ? "Work Set" : "Warm-Up"}</button></span>
                ) : undefined}>
                <BigNumbers
                  parts={shownSaid && !typed ? saidParts : parts} values={typed ? fields : field?.kind === "failed" ? fieldsOf({ ...showing!, id: "" }) : shownSaid ?? fields}
                  guess={!field && untouched && !typed} small={both} on={typing?.key ?? null}
                  onOpen={openPad} onChange={(k, v) => { putDraft({ ...fields, [k]: v, warm }); setTyping({ key: k, fresh: false }); }} onKey={typeKey} onEnter={() => log()}
                  onLeave={() => setTyping((t) => (t && typeable.includes(t.key) ? null : t))}
                />
                {both && !field && !typed && (
                  <div className="wl-two">
                    <div><small>{liftTitle(exercise.name)}</small><button type="button" className="wl-link" aria-label={"Just This One, " + logButtonLabel({ ...exercise, sided: style.sided }, pending, warm)} disabled={!loggable} onClick={() => log()}>Just This One</button></div>
                    {mates.map((m) => <div key={m.i}><button type="button" className="wl-v" onClick={() => onMove(m.i)} aria-label={`Change ${liftTitle(m.ex.name)}`}>{m.o.workSeed ? shortSet(m.ex, m.o.workSeed) : "–"}</button><small>{liftTitle(m.ex.name)}</small></div>)}
                  </div>
                )}
                {field ? question : !typed && (
                  <div className="wl-cap">
                    {counted.map((c) => <span className="fact" key={c}>{c}</span>)}
                    {nowExtra}
                    {nowLast && !nowMatchesLast && (
                      <button type="button" className="set-last-act" aria-label={`Use ${lineCase(formatSet(lastHit!.fx, nowLast))}, Same as Last Time`} onClick={() => putDraft({ ...fieldsOf(entryFrom(nowLast)), warm: false })}><span className="act">{`Use Last, ${shortSet(lastHit!.fx, nowLast)}`}</span></button>
                    )}
                    {exercise.kind === "weight_reps" && !parts.some((p) => p.key === "w") && <button type="button" className="set-last-act" onClick={() => { setWeightOpen(true); requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".wl-in")?.focus()); }}><span className="act">Add Weight</span></button>}
                  </div>
                )}
              </Field>
            )}
            {planComplete && !extraOpen && !field && (
              <Field title={exercise.kind === "done" ? "Done" : lineCase(`All ${count.done} ${entryNoun(exercise.kind, count.done !== 1)} in`)} calm
                action={<button type="button" className="wl-link" onClick={() => setExtraOpen(true)}>Add a Set</button>}>{null}</Field>
            )}
            {!wait && !typed && askLighter && <LighterQuestion key={"l" + current.exerciseId} proposal={askLighter} onAnswer={answerLighter} />}
            {!wait && !typed && askStall && <StallQuestion key={"s" + current.exerciseId} suggestion={askStall} unit={exercise.unit} onAnswer={answerStall} />}
          </>
        )}

        {/* WHAT COMES AFTER: the next planned set (a tap changes it for today), and the way on, there as soon as there is anything to keep
            (Dave, 2026-09-21: "I still can't make an exercise as done during a workout"). */}
        {!typed && !wait && !current.skipped && !cond && !(planComplete && !extraOpen) && (
          <div className="wl-then">
            {members.length > 1
              ? (afterIdx >= 0 || !both) && <button type="button" onClick={() => (afterIdx >= 0 ? onMove(afterIdx) : onFinish())}>Then <b>{afterIdx >= 0 ? liftTitle(live.exercises[afterIdx]!.name) : "Finish"}</b></button>
              : planNext && planNextSet && exercise.kind !== "done"
              ? <button type="button" aria-label={`Set ${planNextNo}, ${lineCase(formatSet(exercise, planNextSet))}, Tap to Edit`} onClick={() => setOpenPlanId(planNext.id)}>Then <b>{`Set ${planNextNo}`}</b> {shortSet(exercise, planNextSet)}</button>
              : <button type="button" onClick={goNext}>Then <b>{nextEx ? liftTitle(nextEx.name) : "Finish"}</b> {nextNumbers}</button>}
            {members.length <= 1 && logged.length > 0 && planNext && <button type="button" className="wl-link" onClick={goNext}>{nextLabel}</button>}
          </div>
        )}
        <div className="wl-foot se-foot" />
      </div>

      {/* THE LOG BAR (H-11 / R8, Health Push B, 2026-09-12): one bar owning the bottom edge. THE FIRST TOUCH ON IT MUST NOT MOVE IT
          (2026-10-17, defect D): keeping the pointer-down from taking focus keeps the cursor and the bar where they were. */}
      <div className="logbar" ref={logbarRef} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>{dock}</div>
    </>
  );

  return (
    <div className="screen ruled health-ruled screen-session wo-screen wl-page" ref={top}>
      {page}
      {howOpen && <HowSuggestionsSheet onClose={() => setHowOpen(false)} />}
      {voiceOpen && (
        // The sheet closes before it hands the set over, so the receipt's
        // Undo is never painted behind its scrim. The write is the big
        // button's: the set, the rest, the one receipt with Undo.
        <VoiceSetSheet name={liftTitle(exercise.name)} kind={exercise.kind} unit={exercise.unit} timeUnit={exercise.timeUnit} sided={style.sided}
          lastSet={[...logged].reverse().find((x) => !x.warmup)}
          draftScope={{ startedAt: live.startedAt, exerciseId: exercise.id }}
          onClose={() => setVoiceOpen(false)}
          onLog={(e) => write([{ idx, entry: e }], Date.now())} />
      )}
      {moreOpen && (
        <ActionSheet title={liftTitle(exercise.name)} actions={moreActions} onClose={() => setMoreOpen(false)} />
      )}
      {pickOpen && onGroupToday && (
        <PickSheet
          title="Superset"
          items={pickItems}
          multi
          minPick={2}
          initial={pairLabel ? members.map((m) => m.id) : [exercise.id]}
          confirmLabel={(n) => (n < 2 ? "Pick at Least Two" : n === 2 ? "Superset These Two" : lineCase(`Superset these ${n}`))}
          onPick={pickDone}
          onCancel={() => setPickOpen(false)}
          {...(breakUp ? { extraAction: { label: "Break Up the Superset", onClick: () => { setPickOpen(false); breakUp(); } } } : {})}
        />
      )}
      {scopeAsk && onGroupToday && (
        <ActionSheet
          title={lineCase(`Superset ${scopeAsk.map(nameOf).join(" + ")}`)}
          actions={[
            { label: "Just This Workout", onClick: () => onGroupToday(scopeAsk) },
            { label: `Every ${dayWord}`, onClick: () => onGroupProgram!(scopeAsk) },
          ]}
          onClose={() => setScopeAsk(null)}
        />
      )}
      {cancelAsk && onCancel && (
        <ActionSheet
          title={loggedTotal > 0 ? lineCase(`Cancel ${workoutTitle(live.dayName)}? ${loggedTotal} ${loggedTotal === 1 ? "set" : "sets"} will not be saved`) : lineCase(`Cancel ${workoutTitle(live.dayName)}?`)}
          actions={[{ label: "Cancel Workout", onClick: onCancel, destructive: true }]}
          dismissLabel="Keep Going"
          onClose={() => setCancelAsk(false)}
        />
      )}
      {breakAsk && onUngroup && (
        <ActionSheet
          title="Break Up the Superset"
          actions={[
            { label: "Just This Workout", onClick: () => onUngroup("today") },
            { label: `Every ${dayWord}`, onClick: () => onUngroup("program") },
          ]}
          onClose={() => setBreakAsk(false)}
        />
      )}
      {openSet && (
        <SetSheet
          title={openSet.warmup ? "Warm-Up" : openSet.drop ? "Drop" : `Set ${openSetNo}`}
          kind={exercise.kind}
          fields={fieldsFor(exercise.kind, { ...style, unit: exercise.unit })}
          entry={openSet}
          moveTracking
          onSave={(p) => { patchSet(openSet.id, p); setOpenSetId(null); }}
          onSkip={() => { patchSet(openSet.id, { skipped: !openSet.skipped, done: false }); setOpenSetId(null); }}
          onDuplicate={() => { const i = logged.indexOf(openSet); changeSets([...logged.slice(0, i + 1), duplicateEntry(openSet), ...logged.slice(i + 1)]); setOpenSetId(null); }}
          onDelete={() => { changeSets(logged.filter((e) => e.id !== openSet.id)); setOpenSetId(null); }}
          onCancel={() => setOpenSetId(null)}
        />
      )}
      {openPlan && (
        <SetSheet
          title={`Set ${openPlanNo}`}
          kind={exercise.kind}
          fields={fieldsFor(exercise.kind, { ...style, unit: exercise.unit, rack: exRack })}
          entry={openPlan}
          planned
          onSave={(p) => { writePlan(exercise.sets.map((e) => (e.id === openPlan.id ? { ...e, ...p } : e))); setOpenPlanId(null); }}
          onDuplicate={() => { const i = exercise.sets.indexOf(openPlan); writePlan([...exercise.sets.slice(0, i + 1), duplicateEntry(openPlan), ...exercise.sets.slice(i + 1)]); setOpenPlanId(null); }}
          onDelete={() => { writePlan(exercise.sets.filter((e) => e.id !== openPlan.id)); setOpenPlanId(null); }}
          onCancel={() => setOpenPlanId(null)}
        />
      )}
      {restPickOpen && (
        <ActionSheet
          title="Start Rest"
          actions={[60, 90, 120, 180].map((sec) => ({
            label: sec % 60 === 0 ? `${sec / 60} Min` : `${Math.floor(sec / 60)} Min ${sec % 60} Sec`,
            onClick: () => onFit({ restEndsAt: Date.now() + sec * 1000, restStartedAt: Date.now() }),
          }))}
          onClose={() => setRestPickOpen(false)}
        />
      )}
      {swapOpen && (
        <LibraryPickSheet
          title="Swap For"
          library={library}
          instead={exercise}
          kindFilter={exercise.kind}
          onAdopt={onAdopt}
          // The sheet closes BEFORE the swap writes: its receipt carries an
          // Undo, and a toast raised under an open sheet is painted behind
          // the scrim where the Undo cannot be tapped.
          onPick={(entry) => { setSwapOpen(false); onSwap({ exerciseKey: entry.exerciseKey, name: entry.name, kind: entry.kind, unit: entry.unit, timeUnit: entry.timeUnit }); }}
          onFreeText={(text) => { setSwapOpen(false); onSwap({ exerciseKey: newExerciseKey(), name: text, kind: exercise.kind, unit: exercise.unit, timeUnit: exercise.timeUnit }); }}
          onCancel={() => setSwapOpen(false)}
        />
      )}
      {platesOpen && (
        <PlateSheet total={nextPlannedWeight} unit={exercise.unit} rack={rack} style={style} onClose={() => setPlatesOpen(false)} />
      )}
      {loadAt != null && onSetLoad && live.exercises[loadAt] && (
        <LoadSheet
          name={loadAt === idx ? exercise.name : live.exercises[loadAt]!.name}
          initial={loadAt === idx ? style : loadStyleOf(live.exercises[loadAt]!)}
          onSave={(next) => { onSetLoad(next, loadAt); setLoadAt(null); }}
          onCancel={() => setLoadAt(null)}
        />
      )}
      {muscleRole && muscles && onSetMuscles && (
        <MusclePickSheet
          name={exercise.name}
          role={muscleRole}
          initial={muscles}
          onSave={(next) => { onSetMuscles(next); setMuscleRole(null); }}
          onCancel={() => setMuscleRole(null)}
        />
      )}
      {/* ADD EXERCISE, THE LIBRARY FIRST (2026-10-17, defect K; the empty
          workout's own door, EmptyWorkoutScreen). A lift he has done arrives
          with its key, its unit, its convention and its last strip, so the
          sets file under the history it already has; only a name the library
          has never seen opens the full sheet, prefilled with that name. */}
      {addPickOpen && (
        <LibraryPickSheet
          title="Add Exercise"
          library={library}
          onAdopt={onAdopt}
          onPick={(entry) => {
            setAddPickOpen(false);
            const { id: _id, ...draft } = exerciseFromEntry(entry, readClassStore(gymSettings.classByKey, gymSettings.muscleByKey), (prefix) => prefix + newSetId(), { mintKey: false });
            onAddMidSession(draft, !!programDay && addToDay);
          }}
          onFreeText={(text) => { setAddPickOpen(false); setAddName(text); }}
          onCancel={() => setAddPickOpen(false)}
        />
      )}
      {addName !== null && (
        <ExerciseSheet
          mode="new"
          initial={addName ? { id: "", name: addName, kind: "weight_reps", sets: uniformStrip(3, { r: 8 }) } : undefined}
          library={library}
          history={history}
          alsoOnDay={programDay ? { dayName: programDay.name, value: addToDay, onChange: setAddToDay } : undefined}
          // Starters in its typeahead adopt through the flow's one door (Dave
          // 2026-10-17: "It should be all exercises. Stock and custom").
          onAdopt={onAdopt}
          onSave={(draft) => { onAddMidSession(draft, !!programDay && addToDay); setAddName(null); }}
          onCancel={() => setAddName(null)}
        />
      )}
    </div>
  );
}
