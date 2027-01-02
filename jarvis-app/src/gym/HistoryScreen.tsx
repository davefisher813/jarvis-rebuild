import { CoreSection, PageHero } from "../core/CorePage";
import { LineGlyph } from "../shared/lineIcons";
import GymLine, { Gold } from "./GymLine";
import { headLifts, newBests } from "./sessionSummary";
import { historyLead } from "./homeWords";
import SwipeDelete from "../shared/SwipeDelete";
import { useMemo, useState } from "react";
import type { Workout, MeasureKind } from "./types";
import { exerciseHistory, lastShort, trendFrom, doneCount, sessionGroups } from "./history";
import { liftSessions, chartValue } from "./chartData";
import { sameLiftAnyKind } from "./identity";
import { monthDay } from "../money/bills";
import { liftTitle, lineCase, workoutTitle } from "../shared/casing";
import { spanLabel } from "../shared/duration";
import { durationOf } from "../insights/analytics";
import { todayISO } from "../tasks/grouping";
import SkeletonRows from "../shared/SkeletonRows";
import ActionSheet from "./ActionSheet";
import BackPill from "../shared/BackPill";

/** The door's own visual: the last few workouts as bars from zero, no axis, no labels -- the row already says the trend in words
 *  (trendLine); this just makes "there's a chart in here" legible before you tap. Bars, not a line: M033, "Vertical bars". */
function TrendBars({ workouts, name, exerciseKey, kind }: { workouts: Workout[]; name: string; exerciseKey?: string; kind: MeasureKind }) {
  const vals = useMemo(() => liftSessions(workouts, { name, exerciseKey }, kind).slice(-8).map(chartValue), [workouts, name, exerciseKey, kind]);
  if (vals.length < 2) return null;
  const max = Math.max(1, ...vals), step = 44 / vals.length;
  return (
    <svg className="row-sparkline" viewBox="0 0 44 16" role="img" aria-label="Trend">
      {vals.map((v, i) => { const h = Math.max(1.5, (v / max) * 16); return <rect key={i} x={i * step + 1} y={16 - h} width={step - 2} height={h} rx={1} fill="var(--hl-cyan-ink)" />; })}
    </svg>
  );
}

// History (gym session 2): one row per exercise, the trend as plain numbers.
// D9-A: the row itself is now the door to the lift's own chart, weekly
// bars, metric lane, goal, plateau and dated receipts (LiftDetailScreen) --
// what used to unfold inline here (the day-by-day list) lives there now, so
// there is one place a lift's whole story reads, not two. Gaps between
// dates are just gaps.
//
// Health Push E (H-32, Dave's picks 2026-09-12): a Lifts / Sessions control
// at the top. Lifts is this screen as it was; Sessions is every workout,
// newest first, grouped by the week it fell in, each row a door to that
// workout's own editor.
/** LOADING IS NOT EMPTY, AND A FAILED LOAD IS NOT EMPTY EITHER (Dave
 *  2026-09-27, on this screen reading "No Numbers Yet" over a full history:
 *  "My history is all gone too"). The gym's lists start empty and fill when
 *  the read lands, so an empty list means nothing until the read has
 *  answered. While it has not, this says it is loading; if it failed, it
 *  says the history did not load, that nothing was changed, and offers the
 *  retry. Shared with the program page, which had the same false empty. */
export function GymLoadState({ status, what, onRetry }: { status: "loading" | "failed"; what: "Your History" | "Your Training"; onRetry: () => void }) {
  // A load is the shimmer every other list uses (law L7), never an empty
  // state that says there is nothing here on a screen that does not know yet.
  if (status === "loading") {
    return <div className="pad-x" role="status" aria-label={`Loading ${what}`}><SkeletonRows /></div>;
  }
  return (
    <div className="empty-state" role="alert">
      <div className="empty-title">{what === "Your History" ? "Your History Didn't Load" : "Your Training Didn't Load"}</div>
      <div className="empty-sub">Nothing Was Changed · Check Your Connection</div>
      <button className="btn btn-primary" onClick={onRetry}>Try Again</button>
    </div>
  );
}

export default function HistoryScreen({ workouts, status = "ready", onRetry, onBack, backLabel = "Training", onOpenLift, onOpenWorkout, onSameAsLastTime, onLogPast, onDelete, start, mode: modeProp, onMode }: {
  workouts: Workout[]; onBack: () => void;
  /** The page the back returns to, said by the gym (its program page). */
  backLabel?: string;
  /** Whether `workouts` is the answer yet (see GymLoadState). Defaults to
   *  ready for callers that hand in a list they already hold. */
  status?: "loading" | "failed" | "ready";
  onRetry?: () => void;
  // GYM-F-04 (2026-09-05): the key rides along so the lift detail derives the
  // lift's WHOLE history, across a rename, not just what its current name
  // happens to match.
  onOpenLift: (row: { name: string; exerciseKey?: string; kind: MeasureKind; unit?: string; timeUnit?: string }) => void;
  /** H-32: a session row opens that workout. Absent, the Sessions segment
   *  still lists them; the rows just do not open. */
  onOpenWorkout?: (workout: Workout) => void;
  /** 2026-09-13 (Dave's 18a): the host may hold the segment, so coming back
   *  from a workout opened under Sessions lands on Sessions. */
  mode?: "lifts" | "sessions";
  onMode?: (mode: "lifts" | "sessions") => void;
  /** TWO WAYS TO LOG, FROM HISTORY (Dave 2026-10-16, T): Same as Last Time
   *  and Log a Past Workout were reachable only from inside a program day.
   *  Both sit behind the nav bar's one Log action here, two taps from the
   *  screen that lists what was logged. Absent, the action is not drawn. */
  onSameAsLastTime?: () => void;
  onLogPast?: () => void;
  /** A workout logged by mistake goes from here (Dave 2026-09-10); absent, the row only opens. */
  onDelete?: (workout: Workout) => void;
  /** The next workout, offered while there is no history to read. */
  start?: { label: string; onStart: () => void };
}) {
  const [logOpen, setLogOpen] = useState(false);
  const [modeState, setModeState] = useState<"lifts" | "sessions">(modeProp ?? "lifts");
  const mode = modeProp ?? modeState;
  const setMode = (m: "lifts" | "sessions") => { setModeState(m); onMode?.(m); };
  const rows = exerciseHistory(workouts);
  const groups = useMemo(() => sessionGroups(workouts, todayISO()), [workouts]);
  /** GOLD MEANS A RECORD (the board, screen 4): the workouts in which a set
   *  beat every earlier session of its lift, judged against the history
   *  before that workout, the count that workout's own page says. */
  const prWorkouts = useMemo(() => {
    const sorted = [...workouts].sort((a, b) => a.data.date.localeCompare(b.data.date) || a.data.startedAt - b.data.startedAt);
    const out = new Map<string, number>();
    sorted.forEach((w, i) => {
      const n = newBests(w, sorted.slice(0, i)).length;
      if (n > 0) out.set(w.id, n);
    });
    return out;
  }, [workouts]);
  /** Older months fold into one summary row until tapped (the board: "October · 29 Workouts"). */
  const [openMonths, setOpenMonths] = useState<Set<string>>(() => new Set());
  const toggleMonth = (label: string) => setOpenMonths((m) => { const n = new Set(m); if (n.has(label)) n.delete(label); else n.add(label); return n; });

  // THE `done` BLIND SPOT FIX (catalog §4.8): exerciseHistory skips done-kind
  // work entirely (it produces no number to rank), so without this a whole
  // category of real training -- cuff work, mobility, prehab -- never showed
  // up here at all. A plain count per name, newest-name-first is not tracked;
  // this is not a log, just "you've done this N times".
  const doneRows = useMemo(() => {
    // GYM-F-04: one row per LIFT, so a renamed piece of done work does not
    // show up twice; the row wears the newest name it was logged under.
    const rows: { name: string; exerciseKey?: string }[] = [];
    for (const w of workouts) {
      for (const ex of w.data.exercises) {
        if (ex.kind !== "done" || ex.skipped) continue;
        if (!ex.sets.some((s) => s.done && !s.skipped)) continue;
        const seen = rows.find((r) => sameLiftAnyKind(r, ex));
        if (seen) { seen.name = ex.name; if (ex.exerciseKey) seen.exerciseKey = ex.exerciseKey; continue; }
        rows.push({ name: ex.name, ...(ex.exerciseKey ? { exerciseKey: ex.exerciseKey } : {}) });
      }
    }
    return rows.map((r) => ({ name: r.name, key: r.exerciseKey ?? r.name, n: doneCount(workouts, r) }));
  }, [workouts]);

  return (
    <div className="screen ruled health-ruled wo-screen screen-history gym-page">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
        {(onSameAsLastTime || onLogPast) && (
          <button type="button" className="nav-action-text" onClick={() => setLogOpen(true)}>Log</button>
        )}
      </div>
      <PageHero className="hero-under-bar" title="Workout History" lead={historyLead(workouts, todayISO())} />
      {logOpen && (
        <ActionSheet
          title="Log a Workout"
          actions={[
            ...(onSameAsLastTime ? [{ label: "Same as Last Time", onClick: onSameAsLastTime }] : []),
            ...(onLogPast ? [{ label: "Log a Past Workout", onClick: onLogPast }] : []),
          ]}
          onClose={() => setLogOpen(false)}
        />
      )}

      <div className="pad-x">
        <div className="segmented">
          <button type="button" className={"seg" + (mode === "sessions" ? " active" : "")} onClick={() => setMode("sessions")}>Workouts</button>
          <button type="button" className={"seg" + (mode === "lifts" ? " active" : "")} onClick={() => setMode("lifts")}>Exercises</button>
        </div>
      </div>

      {status !== "ready" && workouts.length === 0 ? (
        <GymLoadState status={status} what="Your History" onRetry={onRetry ?? (() => {})} />
      ) : workouts.length === 0 ? (
        // Nothing yet is not a dead end: the two ways to put something here (picture 22).
        <div className="gym-lines">
          {start && <GymLine icon="barbell" title={start.label} facts={["Today's Plan"]} onOpen={start.onStart} />}
          {onLogPast && <GymLine icon="calendar" title="Log a Past Workout" facts={["One You Already Did"]} onOpen={onLogPast} />}
          {!start && !onLogPast && <div className="empty-state"><div className="empty-title">No Workouts Yet</div></div>}
        </div>
      ) : mode === "sessions" ? (
        groups.map((g, gi) => {
          // The newest group is always open: a page of history never opens on nothing but a count.
          const week = g.label === "This Week" || g.label === "Last Week" || gi === 0;
          const open = week || openMonths.has(g.label);
          return (
            <CoreSection key={g.label} title={g.label}>
              {!week && (
                <button type="button" className="core-line wl-lift" aria-expanded={open} onClick={() => toggleMonth(g.label)}>
                  <LineGlyph name="calendar" />
                  <span className="wl-t"><b>{lineCase(`${g.rows.length} ${g.rows.length === 1 ? "workout" : "workouts"}`)}</b></span>
                  <span className="wl-r">{open ? "Hide" : "Show"}</span>
                </button>
              )}
              {open && g.rows.map((r) => {
                const d = durationOf(r.workout.data), bests = prWorkouts.get(r.workout.id) ?? 0, name = workoutTitle(r.workout.data.dayName);
                // WHAT HE LIFTED, NOT HOW LONG IT TOOK (drawing A, 30 December 2026): the first two lifts and their best sets, a new best in
                // gold, and the day at the right edge. A workout with no number in it says its sets and its length instead.
                const lifts = headLifts(r.workout);
                const line = <GymLine icon="barbell" title={name} label={"Open " + name + " " + monthDay(r.date)} right={monthDay(r.date)}
                  facts={[...(lifts.length > 0 ? lifts : [lineCase(`${r.sets} ${r.sets === 1 ? "set" : "sets"}`), !d.flagged && spanLabel(r.minutes)]),
                    bests > 0 && <Gold>{`${bests} ${bests === 1 ? "Best" : "Bests"}`}</Gold>, d.flagged && spanLabel(d.activeMin), d.flagged && "Worth Reviewing"]}
                  {...(onOpenWorkout ? { onOpen: () => onOpenWorkout(r.workout) } : {})} />;
                return onDelete
                  ? <SwipeDelete key={r.workout.id} label={r.workout.data.dayName} onDelete={() => onDelete(r.workout)}>{line}</SwipeDelete>
                  : <div key={r.workout.id}>{line}</div>;
              })}
            </CoreSection>
          );
        })
      ) : rows.length === 0 ? (
        <div className="empty-state"><div className="empty-title">No Numbers Yet</div>
          {/* B14: not a button, because history is earned in the gym, but the
              bare title read as broken instead of as new. */}
          <div className="empty-sub">Log a Set in Any Workout and It Shows Up Here</div></div>
      ) : (
        <CoreSection title="Exercises">
          {rows.map((r) => (
            <button type="button" className="core-line wl-lift" key={(r.exerciseKey ?? r.name) + r.kind}
              onClick={() => onOpenLift({ name: r.name, exerciseKey: r.exerciseKey, kind: r.kind, unit: r.unit, timeUnit: r.timeUnit })}>
              <LineGlyph name="barbell" />
              {/* The trend is the whole reason this line exists, so it wears the reading hue (Dave 2026-09-10). */}
              <span className="wl-t"><b>{liftTitle(r.name)}</b><small>
                <span className="fact">{lineCase(`${r.sessions} ${r.sessions === 1 ? "workout" : "workouts"}`)}</span>
                {trendFrom(r) && <span className="fact cyan">{trendFrom(r)}</span>}
              </small></span>
              <TrendBars workouts={workouts} name={r.name} exerciseKey={r.exerciseKey} kind={r.kind} />
              <span className="wl-r">{lastShort(r)}</span>
            </button>
          ))}
        </CoreSection>
      )}

      {mode === "lifts" && doneRows.length > 0 && (
        <CoreSection title="Done Work">
          {doneRows.map((d) => <GymLine key={d.key} icon="check" title={liftTitle(d.name)} facts={[d.n > 1 ? lineCase(`${d.n} times`) : "Done"]} />)}
        </CoreSection>
      )}
      <div className="screen-foot" />
    </div>
  );
}
