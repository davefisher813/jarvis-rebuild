import { todayISO } from "../tasks/grouping";
import { missedDays } from "../gym/pins";
import { kindMark } from "../shared/anatomy";
import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Program, Workout } from "../gym/types";
import { nextDayFor, SCRATCH_DAY_ID } from "../gym/nextDay";
import { seedsFromSettings, shownLibraryCount, shownSignature } from "../gym/libraryView";
import { todayDow } from "../gym/pins";
import { estimateDay } from "../gym/fit";
import { readGymSettings, rackFrom } from "../gym/settings";
import ActionSheet from "../gym/ActionSheet";
import { lineCase, workoutTitle } from "../shared/casing";
import { spanLabel } from "../shared/duration";
import { fmtTime } from "../schedule/calendar";
import { monthDay } from "../money/bills";
import { durationOf, hoursLabel, weekdayShort, type PeriodOverview } from "../insights/analytics";
import type { Finding } from "../insights/findings";
import HealthNav, { type HealthView } from "../insights/HealthNav";
import { CoreSection, CoreLine, CoreDoor } from "../core/CorePage";

/** H-12 (Health Push C): the session waiting to be resumed, as the hero. */
export interface LiveHero { dayName: string; nextExercise: string | null; setNo: number; setTotal: number; logged: number }

// THE HEALTH LANDING PAGE, TO THE APPROVED DESIGN (Dave 2026-09-14, "Your
// week, in view."), WORKOUT FIRST (Dave 2026-10-09). The order: Start Workout
// as the first card (Resume, and no Start, while a workout is open; a
// program's next day as a row under it when there is one), the week as one
// card (the range, the workout count, seven bars for seven real dates,
// working sets, training time, sleep over logged nights), the doors, the
// three most recent workouts, then up to three findings under Your Progress.
//
// CLEAN ROWS, NO PILLS (Dave 2026-10-05, locked). The next workout is a ROW:
// tap it and its sheet holds every action, Start first and filled, then
// Adjust Time and Change Workout beneath it. Start Workout stays on the card
// as this screen's one filled primary. Log Something is the Your Progress
// head's own capsule (a section-level action lives in the head); Insights and
// All Data are door rows like Exercises and Program; Customize is a door in
// the first card. Add Task, Add Event and Add Project are their sections'
// heads (CategoryDetail). Every number on the week
// card opens the records behind it; a bar opens that day. Every value is
// one of insights/analytics.ts's, the same functions Insights and the
// record browser read, so the page cannot disagree with them.
//
// The dress is the app's: black, charcoal cards, white text at full ink,
// and colour only for a meaning in the Colour Key (§AM, 2026-09-22): lime
// for what is logged, sky for what the app estimated, and a measured number
// with no state in white. Time and sleep used to wear amber and violet for
// WHAT they were, which the key does not give a colour to.

// S5-Q29 (2026-09-04): the one-tap loggers, now the rows of Log Something.
export type HealthLoggerKey = "lightsOut" | "tookIt" | "callIt" | "pointAtIt" | "meal" | "checkin";
/** One row of the Log Something sheet: a label and what tapping it does. */
export interface LogAction { label: string; onPick: () => void }

export type RecordsOpen =
  | { kind: "workouts" }
  | { kind: "sets" }
  | { kind: "sleep" }
  | { kind: "day"; date: string };

export default function HealthBody({
  program, libraryPrograms, workouts, overview, today, isEvening, gymEvent, findings,
  live = null, onResume, onStart, onAdjustTime, onOpenGym, onOpenRecords, onOpenFinding,
  logActions, onOpenSettings, sections, more, view, onView, onOpenExercises, onOpenHistory, onOpenWorkout, onSameAsLastTime, onLogPast,
}: {
  program: Program | null;
  /** Every program, archived ones too: what the Exercises page builds from.
   *  Optional so a caller that only has the active one still counts honestly. */
  libraryPrograms?: Program[];
  workouts: Workout[];
  /** The last seven days, from insights/analytics.periodOverview. */
  overview: PeriodOverview;
  today: string;
  isEvening: boolean;
  gymEvent: { start: string } | null;
  findings: Finding[];
  live?: LiveHero | null;
  onResume?: () => void;
  /** Start a day by id (SCRATCH_DAY_ID for an empty session). */
  onStart: (dayId: string) => void;
  /** TWO MORE WAYS TO LOG, FROM THE CARD WHERE START LIVES (Dave 2026-10-16,
   *  T): Same as Last Time repeats the last workout; Log a Past Workout
   *  backdates one. Both sit behind the card head's Quick Log capsule, two
   *  taps from Health. Absent, the capsule is not drawn. */
  onSameAsLastTime?: () => void;
  onLogPast?: () => void;
  /** Adjust Time: the fit sheet, which previews the changes before the start. */
  onAdjustTime: (dayId: string) => void;
  onOpenGym: () => void;
  /** THE THREE DOORS (Cowork 2026-09-14, Dave: "Add a visible shortcut row
   *  near the top of Health, immediately below the weekly overview:
   *  Exercises · Program · History. Exercises must open the complete library
   *  in one tap. Do not bury it inside a program or More menu."). Optional:
   *  a caller without gym wiring renders no doors to nothing. */
  onOpenExercises?: () => void;
  onOpenHistory?: () => void;
  /** RECENT WORKOUTS (mockup 1): a tap opens that workout. Absent draws no
   *  Recent Workouts section, so a caller without gym wiring shows no dead rows. */
  onOpenWorkout?: (id: string) => void;
  onOpenRecords: (o: RecordsOpen) => void;
  onOpenFinding: (f: Finding) => void;
  /** The rows of Log Something, built by the caller from what he tracks. */
  logActions: LogAction[];
  onOpenSettings?: () => void;
  /** Projects, Training Goals, Coming Up and Up Next, handed in once. */
  sections?: ReactNode;
  more?: ReactNode;
  view: HealthView;
  onView: (v: HealthView) => void;
}) {
  const [logOpen, setLogOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [nextOpen, setNextOpen] = useState(false);
  const dow = todayDow();
  const next = nextDayFor(program, workouts, dow, todayISO());
  const est = next ? estimateDay(next.day, workouts, rackFrom(readGymSettings())).min : 0;
  const when = gymEvent
    ? `${isEvening ? "Tonight" : "Today"} ${fmtTime(gymEvent.start).time}\u00a0${fmtTime(gymEvent.start).ap}`
    : next?.when === "today" ? "Today" : next?.when === "tomorrow" ? "Tomorrow" : next?.when ? next.when : null;
  // TODAY AND TOMORROW ARE DUE, SO AMBER; a later day is a neutral date in small caps (R8, D4; the round-2 review: "Health . TODAY"
  // drawn grey on the Next Workout card while the same word was amber on a task row). The time is never split from AM or PM.
  const whenTone = when && /^(Today|Tonight|Tomorrow)\b/.test(when) ? "warn" : "date";
  const days = (program?.data.weeks ?? []).flatMap((w) => w.days);
  // The count beside the Exercises door is the number of rows the Exercises
  // page lists when it opens (gym/libraryView.shownLibraryCount, the same
  // default view the page draws): every program, archived ones included, every
  // finished workout and the lifts added by hand, less the ones archived or
  // hidden, which sit behind the page's Archived and Hidden chips. It counted
  // only the active program's lifts and logged workouts, so a tester who added
  // four exercises by hand saw "0 Exercises" beside a list of four
  // (2026-09-30), and then it counted an archived exercise the page had
  // already taken off the list (2026-10-01). The hand-made, hidden and archived
  // state live in GymSettings, so they are read here the way the page reads
  // them and the memo is keyed on a signature of them.
  const gymSeeds = seedsFromSettings(readGymSettings());
  const seedSig = shownSignature(gymSeeds);
  const exerciseCount = useMemo(
    () => shownLibraryCount(libraryPrograms ?? (program ? [program] : []), workouts, gymSeeds),
    // gymSeeds is re-read every render; seedSig is its signature.
    [libraryPrograms, program, workouts, seedSig],
  );
  const recentWorkouts = useMemo(
    () => [...workouts].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.data.startedAt - a.data.startedAt).slice(0, 3),
    [workouts],
  );
  const missed = useMemo(() => missedDays(program, workouts, overview.days.map((d) => d.date), today), [program, workouts, overview, today]);
  const maxMin = Math.max(1, ...overview.days.map((d) => d.activeMin));
  const range = `${monthDay(overview.period.from)} to ${monthDay(overview.period.to)}`;

  // THE STACK'S FORM (the remodel, Alfred's order of 19 Dec relaying Dave: "Health is the old workout page ... The inside pages get
  // the remodel for real"; audit item 11, Health home STAYS as a working tool). The jobs are the board's and Dave's rulings, in their
  // order: Start first and the one filled action (2026-10-09), the week, the doors right under it (2026-09-14), Recent Workouts, Your
  // Progress with Log Something on its head. The form is the stack's: section heads and plain lines on the page, no cards.
  const startLine = live ? null : next ? (
    <div className="h-hero-cta core-act">
      <button type="button" className="btn btn-primary btn-launch btn-lg btn-block h-hero-go" onClick={() => onStart(next.day.id)}>
        <span className="h-hero-go-t">{`Start ${workoutTitle(next.day.name)}`}</span>
        <span className="facts">
          <span className="fact">Next in Your Program</span>
          {when && <span className="fact">{when}</span>}
          <span className="fact">{lineCase(`${next.day.exercises.length} ${next.day.exercises.length === 1 ? "exercise" : "exercises"}`)}</span>
          {est > 0 && <span className="fact">{spanLabel(est)}</span>}
        </span>
      </button>
      <div className="core-tools h-hero-acts">
        <CoreDoor onClick={() => onStart(SCRATCH_DAY_ID)}>Log a New Workout</CoreDoor>
        <CoreDoor onClick={() => setNextOpen(true)}>Change Workout</CoreDoor>
      </div>
    </div>
  ) : (
    <div className="h-hero-cta core-act">
      {/* No glyph: the session's Log button carries none, and the two are one weight. */}
      <button type="button" className="btn btn-primary btn-launch btn-lg btn-block" onClick={() => onStart(SCRATCH_DAY_ID)}>Start Workout</button>
      <div className="core-tools h-hero-acts">
        <CoreDoor onClick={() => setChangeOpen(true)}>Change Workout</CoreDoor>
      </div>
    </div>
  );
  const trainMin = overview.trainingMin < 60 ? `${overview.trainingMin} Min` : spanLabel(overview.trainingMin);

  return (
    <>
      <HealthNav view={view} onView={onView} />

      <CoreSection title={live ? "Workout in Progress" : "Ready to Train"}
        action={!live && (onSameAsLastTime || onLogPast) ? <CoreDoor onClick={() => setQuickOpen(true)}>Quick Log</CoreDoor> : undefined}>
        {live ? (
          <>
            <CoreLine mark={kindMark("gym")} title={workoutTitle(live.dayName)} onOpen={onResume ?? onOpenGym}
              facts={[live.nextExercise && `Next: ${live.nextExercise}`, lineCase(`${live.logged} logged`)]} />
            <div className="h-hero-cta core-act">
              <button type="button" className="btn btn-primary btn-launch btn-lg btn-block" onClick={onResume ?? onOpenGym}>Resume Workout</button>
            </div>
          </>
        ) : startLine}
      </CoreSection>

      {/* THIS WEEK: the last seven days in words, each line opening the records behind it, then the seven days as bars (a trained
          day's bar in the done green, a rest day's low), each bar opening that day. */}
      <CoreSection title="This Week" action={<span className="core-sect-note">{range}</span>}>
        {/* A week with nothing logged says so once; three lines of zeros said it three times (25 December 2026). */}
        {overview.workouts === 0 ? <CoreLine mark={kindMark("gym")} title="No Workouts in the Last 7 Days" /> : <>
        <CoreLine mark={kindMark("gym")} title={lineCase(`${overview.workouts} ${overview.workouts === 1 ? "workout" : "workouts"}`)} label={`${overview.workouts} workouts, open the workouts`}
          onOpen={() => onOpenRecords({ kind: "workouts" })} />
        {overview.workingSets > 0 && <CoreLine mark={kindMark("gym")} title={lineCase(`${overview.workingSets} working ${overview.workingSets === 1 ? "set" : "sets"}`)} onOpen={() => onOpenRecords({ kind: "sets" })} />}
        {overview.trainingMin > 0 && <CoreLine mark={kindMark("gym")} title={trainMin} facts={["Training Time"]} onOpen={() => onOpenRecords({ kind: "workouts" })} />}
        </>}
        <div className="h-bars core-bars" role="group" aria-label="Workouts by day">
          {overview.days.map((d) => (
            <button type="button" key={d.date} className={"h-bar" + (d.workouts > 0 ? " on" : "") + (d.date === today ? " today" : "")}
              {...(d.date === today ? { "aria-current": "date" as const } : {})}
              aria-label={`${weekdayShort(d.date)} ${monthDay(d.date)}${d.workouts > 0 ? `, ${d.workouts} ${d.workouts === 1 ? "workout" : "workouts"}` : ""}`}
              onClick={() => onOpenRecords({ kind: "day", date: d.date })}>
              <i style={{ height: d.workouts > 0 ? `${30 + Math.round((d.activeMin / maxMin) * 12)}px` : undefined }} />
              {weekdayShort(d.date).slice(0, 1)}
            </button>
          ))}
        </div>
        {/* A scheduled day that passed with no workout, said once in the line's plain secondary text (M090): several are one line, not one each. */}
        {missed.length > 0 && <CoreLine mark={kindMark("gym")} title={[...new Set(missed.map((m) => workoutTitle(m.day.name)))].join(", ")}
          facts={["Missed", missed.length === 1 ? `${weekdayShort(missed[0]!.date)}, ${monthDay(missed[0]!.date)}` : missed.map((m) => weekdayShort(m.date)).join(", ")]} />}
      </CoreSection>

      {/* THE DOORS, immediately under the week (Dave 2026-09-14: "Do not bury it"), in the board's order: Program, History, Exercises.
          The exercise count is the Exercises page's own default view (gym/libraryView.shownLibraryCount). */}
      {(onOpenExercises || onOpenHistory || onOpenSettings) && (
        <CoreSection title="Your Training">
          <CoreLine mark={kindMark("gym")} title="Program" facts={[lineCase(`${days.length} ${days.length === 1 ? "day" : "days"}`)]} onOpen={onOpenGym} />
          {onOpenHistory && <CoreLine mark={kindMark("gym")} title="History" facts={[lineCase(`${workouts.length} ${workouts.length === 1 ? "workout" : "workouts"}`)]} onOpen={onOpenHistory} />}
          {onOpenExercises && <CoreLine mark={kindMark("gym")} title="Exercises" facts={[String(exerciseCount)]} onOpen={onOpenExercises} />}
          {onOpenSettings && <CoreLine mark={kindMark("gym")} title="Customize" onOpen={onOpenSettings} />}
        </CoreSection>
      )}

      {/* WHAT IS ON THE CALENDAR AND WHAT IS NEXT STAND ABOVE WHAT IS ALREADY DONE (26 December 2026, the hierarchy sweep). The doors stay immediately
          under the week, as he ruled ("Do not bury it"); Coming Up, Up Next and the goals come next, then the workouts behind him and his progress. */}
      {sections}

      {/* RECENT WORKOUTS: up to three, newest first; See All is History. Drawn only when there is a workout. */}
      {onOpenWorkout && recentWorkouts.length > 0 && (
        <CoreSection title="Recent Workouts" action={onOpenHistory ? <CoreDoor onClick={onOpenHistory}>See All</CoreDoor> : undefined}>
          {recentWorkouts.map((w) => {
            const n = w.data.exercises.filter((e) => !e.skipped && e.sets.some((x) => !x.skipped)).length;
            const d = durationOf(w.data);
            return (
              <CoreLine key={w.id} mark={kindMark("gym")} title={workoutTitle(w.data.dayName)} onOpen={() => onOpenWorkout(w.id)}
                facts={[monthDay(w.data.date), n > 0 && lineCase(`${n} ${n === 1 ? "exercise" : "exercises"}`), !d.flagged && spanLabel(d.activeMin)]} />
            );
          })}
        </CoreSection>
      )}

      {/* YOUR PROGRESS: up to three findings, each a door to its records. Log Something is the section's own action, on its head. */}
      <CoreSection title="Your Progress" action={<CoreDoor onClick={() => setLogOpen(true)}>Log Something</CoreDoor>}>
        {findings.length === 0
          // "Nothing to Read Yet" stood over fourteen logged workouts (25 December 2026): with something to read, what is missing is a pattern.
          ? workouts.length > 0
            ? <CoreLine mark={null} title="No Patterns Yet" facts={["More Workouts or Sleep Show One"]} />
            : <CoreLine mark={null} title="Nothing to Read Yet" facts={["A Workout or a Night of Sleep Starts It"]} />
          : findings.map((f) => (
            <CoreLine key={f.id} mark={kindMark("insight")} title={f.title} tone={f.hue === "lime" ? "good" : undefined} onOpen={() => onOpenFinding(f)}
              facts={[f.value, ...f.context]} />
          ))}
      </CoreSection>

      {more}

      {logOpen && (
        <ActionSheet title="Log Something" actions={logActions.map((a) => ({ label: a.label, onClick: a.onPick }))} onClose={() => setLogOpen(false)} />
      )}
      {quickOpen && (
        <ActionSheet
          title="Log a Workout"
          actions={[
            ...(onSameAsLastTime ? [{ label: "Same as Last Time", onClick: onSameAsLastTime }] : []),
            ...(onLogPast ? [{ label: "Log a Past Workout", onClick: onLogPast }] : []),
          ]}
          onClose={() => setQuickOpen(false)}
        />
      )}
      {nextOpen && next && createPortal(
        <div className="sheet-scrim" onClick={() => setNextOpen(false)}>
          <div className="card" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="grp"><div className="eyebrow">Next Workout</div></div>
            <div className="pad-x sheet-form">
              <div className="strand-head">{next.day.name}</div>
              <div className="facts">
                {when && <span className={"fact " + whenTone}>{when}</span>}
                <span className="fact"><b>{lineCase(`${next.day.exercises.length} ${next.day.exercises.length === 1 ? "exercise" : "exercises"}`)}</b></span>
                {est > 0 && <span className="fact est">{spanLabel(est)}</span>}
              </div>
            </div>
            <div className="pad-x sheet-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={() => { setNextOpen(false); onStart(next.day.id); }}>Start Workout</button>
              {est > 0 && <button type="button" className="btn btn-secondary btn-block" onClick={() => { setNextOpen(false); onAdjustTime(next.day.id); }}>Adjust Time</button>}
              <button type="button" className="btn btn-secondary btn-block" onClick={() => { setNextOpen(false); setChangeOpen(true); }}>Change Workout</button>
              <button type="button" className="btn btn-secondary btn-block" onClick={() => { setNextOpen(false); onOpenGym(); }}>Open Program</button>
              <button type="button" className="btn btn-tertiary btn-block" onClick={() => setNextOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {changeOpen && (
        <ActionSheet
          title="Change Workout"
          actions={[
            ...days.filter((d) => d.id !== next?.day.id).map((d) => ({ label: d.name, onClick: () => onStart(d.id) })),
            { label: "Empty Workout", onClick: () => onStart(SCRATCH_DAY_ID) },
            // With no program there is no other day to change to: the two ways to start from a workout already done are the change.
            ...(days.length === 0 && onSameAsLastTime ? [{ label: "Same as Last Time", onClick: onSameAsLastTime }] : []),
            ...(days.length === 0 && onLogPast ? [{ label: "Log a Past Workout", onClick: onLogPast }] : []),
          ]}
          onClose={() => setChangeOpen(false)}
        />
      )}
    </>
  );
}
