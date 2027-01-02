import { KindGlyph } from "../shared/anatomy";
import { PageHero } from "../core/CorePage";
import { useMemo, useState } from "react";
import { readHealthSettings } from "../health/settings";
import type { Workout, MeasureKind } from "./types";
import type { Goal } from "../life/types";
import { formatSet, inUnit, LB_PER_KG } from "./measures";
import { movedFact } from "./history";
import { liftSessions, chartValue, chartLabel, prIndexes, weeklySetCounts, weeklyVolume, daysAgo } from "./chartData";
import { bestBefore } from "./prs";
import { plateauFlag, hardSetRows, volumeBreakdown, estimateEvidence, type MuscleMap } from "./insights";
import { liftMeasureState, type LiftMeasure } from "./goalMeasures";
import { activeMetrics, numericValue, type MetricDef, type MetricLog } from "./metrics";
import { MUSCLE_LABEL, type MuscleGroup } from "./muscles";
import { JOINT_LABEL, jointOf } from "./compound";
import { identityLine, valueLine, BATCH_LABEL, type Chip, type Classification } from "./classify";
import { lineCase, liftTitle } from "../shared/casing";
import { agoPhrase, agoPhraseLower } from "./summary";
import { todayISO } from "../tasks/grouping";
import { shortDate } from "../shared/dateFormat";
import InsightEvidence from "../brain/InsightEvidence";
import { comparableGain, gainLine } from "../insights/findings";
import { own, rowDoor } from "../shared/rowDoor";
import BackPill from "../shared/BackPill";

const CHEV = <div className="chev" />;

// LIFT DETAIL, D9-A + D11-A + D12-A/C + D13-A/C (Training Catalog V2,
// approved 2026-08-31). One screen: the trend, the weekly work, an aligned
// metric lane on the SAME weekly axis (never a second axis on the trend
// chart itself -- two measures of different scale get two small charts, the
// oldest rule in the dataviz playbook), the goal riding the bar, the
// plateau card with a COMPUTED what-changed (never a guessed why), the
// published range row for this lift's own muscle, and the dated receipts.

const CHART_W = 300, CHART_H = 100, PAD = 10;
// THE PLOT AREA (Alfred's live audit of 2dfafd4, 2026-10-17: "the Progress trend
// chart line runs down and clips at the bottom edge of the chart card"). The
// lowest value sat exactly on the baseline, both at CHART_H - PAD, with its
// gold dot hanging under the line and the svg's edge ten units below; on the
// phone that read as the line running off the card. Bars since 23 December
// (M033): each stands on BASELINE and none is taller than PLOT_TOP allows.
const PLOT_TOP = PAD, BASELINE = CHART_H - 8;
// fine:72, "Last 8 weeks", his note "Should be able to access all history".
const TREND_DAYS = 56;
// Six past weeks and the one you are in (the board's W1 to W6 and Now).
const WEEKS = 7;

/** One bar a workout, from zero, so twice the bar is twice the number (M033, "Vertical bars"). */
function trendBars(vals: number[]): { x: number; w: number; y: number; h: number; slot: number; left: number }[] {
  const max = Math.max(1, ...vals), slot = (CHART_W - 2 * PAD) / Math.max(1, vals.length);
  return vals.map((v, i) => {
    const h = Math.max(3, (v / max) * (BASELINE - PLOT_TOP)), w = Math.min(28, slot * 0.72), left = PAD + i * slot;
    return { x: left + (slot - w) / 2, w, y: BASELINE - h, h, slot, left };
  });
}

// Live-render audit 2026-09-01 (Dave's screenshot): a week axis where empty
// weeks render NOTHING collapses to one lone square floating in a blank
// card. Empty weeks now draw their own faint baseline tick, and a hairline
// base runs under all eight, so one logged week still reads as one week out
// of eight rather than as a rendering accident.
function Bars({ vals, now = false }: { vals: number[]; now?: boolean }) {
  const max = Math.max(1, ...vals);
  const H = 56;
  return (
    <svg className="lift-bars" viewBox={`0 0 ${CHART_W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Weekly bars">
      <line x1={PAD} y1={H - 1.5} x2={CHART_W - PAD} y2={H - 1.5} stroke="currentColor" opacity={0.1} />
      {vals.map((v, i) => {
        const w = (CHART_W - 2 * PAD) / vals.length;
        const h = v <= 0 ? 4 : Math.max(5, (v / max) * (H - 8));
        // THIS WEEK IN RED, PAST WEEKS IN THE WARM GREY (Dave's board 2026-10-16, screen 5):
        // red is now; a past week is a count with no state.
        const last = now && i === vals.length - 1;
        return (
          <rect key={i} x={PAD + i * w + w * 0.12} y={H - 2 - h} width={w * 0.76} height={h} rx={3}
            fill={last ? "var(--hg-ink)" : "var(--tx-4)"} opacity={v > 0 || last ? 1 : 0.35} />
        );
      })}
    </svg>
  );
}

/** Each week's average of a metric's logged values, same rolling-from-now
 *  bucketing chartData.ts's own weeklySetCounts uses, so the lane lines up
 *  under the same bars. Presentation-only bucketing (the underlying reads --
 *  logOn, numericValue -- are the tested engine); undefined where a week
 *  has no logs at all rather than a fabricated zero. */
function weeklyMetricAvg(def: MetricDef, logs: MetricLog[], weeks: number, now: number): (number | undefined)[] {
  const out: number[][] = Array.from({ length: weeks }, () => []);
  for (const l of logs) {
    if (l.data.metricId !== def.id) continue;
    const days = daysAgo(l.data.date, now);
    const bucket = Math.floor(days / 7);
    if (bucket < 0 || bucket >= weeks) continue;
    const v = numericValue(def.data, l);
    if (v == null) continue;
    out[weeks - 1 - bucket]!.push(v);
  }
  return out.map((xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined));
}

export default function LiftDetailScreen({
  name, exerciseKey, kind, unit, timeUnit, workouts, muscleGroup, muscleMap, defs, logs, goal, onSetGoal,
  classification, onEditClass, onOpenLogs, note, onBack, backLabel = "Training",
}: {
  name: string;
  /** GYM-F-04 (2026-09-05): the library key, so every derivation on this
   *  screen reads the lift's whole history rather than restarting at a
   *  rename. Absent for a lift logged before the library. */
  exerciseKey?: string;
  kind: MeasureKind;
  unit?: string;
  timeUnit?: string;
  workouts: Workout[];
  muscleGroup?: MuscleGroup;
  /** GYM-F-15 (2026-09-05): the PROGRAM's whole exercise-to-muscle map, the
   *  same one the Health page's range row is built from
   *  (insights.muscleMapFromProgram). Without it this screen could only count
   *  the one lift it is showing while labelling the number as the muscle's
   *  weekly total. */
  muscleMap?: MuscleMap;
  defs: MetricDef[];
  logs: MetricLog[];
  goal?: Goal;
  onSetGoal: () => void;
  /** WHAT THIS EXERCISE IS (2026-09-14, handoff §8: "Make classifications
   *  editable here and directly from the library using the same shared
   *  editor"). Optional so a caller with no classification wiring renders the
   *  page exactly as it did before. */
  classification?: Classification;
  onEditClass?: (open: Chip["field"]) => void;
  /** §7: "Not enough days yet renders as no line, never a guess" becomes
   *  "Not enough records" with a way to go and look at them. */
  onOpenLogs?: () => void;
  /** The note the athlete left on this exercise in the program. Read from the
   *  program by the caller: a logged WorkoutExercise carries no note field,
   *  and inventing one here would have meant a migration for a read. */
  note?: string;
  onBack: () => void;
  /** The page the back returns to, said by the gym: History or Exercises when the lift was opened from one, else where the gym was opened from. */
  backLabel?: string;
}) {
  const now = Date.now();
  // GYM-F-04: one identity for every derivation on this screen.
  const lift = useMemo(() => ({ name, exerciseKey }), [name, exerciseKey]);
  const sessions = useMemo(() => liftSessions(workouts, lift, kind), [workouts, lift, kind]);
  // GYM-F-06 (2026-09-05): chartValue is in pounds so the line is continuous
  // across a unit change; the axis is shown in the unit this screen is in.
  const chartVals = useMemo(
    () => sessions.map((x) => (unit === "kg" ? Math.round(chartValue(x) / LB_PER_KG) : chartValue(x))),
    [sessions, unit],
  );
  /** A session's own top set, spoken in the unit this screen is showing. */
  const shownTop = (x: { top: import("./types").SetLog; unit?: string }) => inUnit(kind, x.top, x.unit, unit);
  const prs = useMemo(() => new Set(prIndexes(sessions, kind)), [sessions, kind]);
  // The chart opens on the last eight weeks when they hold a trend; all of it is one tap away. A PR is still judged against everything before it.
  const from8 = useMemo(() => { const i = sessions.findIndex((x) => daysAgo(x.date, now) < TREND_DAYS); return i < 0 ? sessions.length : i; }, [sessions, now]);
  const [allPicked, setAllPicked] = useState<boolean | null>(null);
  const showAll = allPicked ?? sessions.length - from8 < 2;
  const start = showAll ? 0 : from8;
  const bars = useMemo(() => trendBars(chartVals.slice(start)), [chartVals, start]);
  const setBars = useMemo(() => weeklySetCounts(workouts, lift, WEEKS, now), [workouts, lift, now]);
  const volBars = useMemo(() => weeklyVolume(workouts, lift, kind, WEEKS, now), [workouts, lift, kind, now]);
  const plateau = useMemo(() => plateauFlag(sessions, kind, lift, workouts), [sessions, kind, lift, workouts]);
  const shown = activeMetrics(defs);
  const [metricIdx, setMetricIdx] = useState(0);
  // Health Push E (H-34): the point he tapped, read out under the chart.
  const [sel, setSel] = useState<number | null>(null);
  const lane = shown[metricIdx];
  const laneVals = useMemo(() => (lane ? weeklyMetricAvg(lane, logs, WEEKS, now) : []), [lane, logs, now]);
  // GYM-F-15 (2026-09-05): this row is about the MUSCLE and cites a published
  // range that is about the muscle, so it has to sum every lift that trains
  // it, exactly as the Health page does. Counting only the lift on screen made
  // Incline Press read "Chest: 4 sets this week" against the Health page's own
  // "Chest 14", under-reporting the muscle against the range it names. The
  // lift's own entry is folded in on top of the program map so a lift since
  // renamed or removed from the plan still counts itself.
  const muscleRow = useMemo(() => {
    if (!muscleGroup) return null;
    const map = new Map(muscleMap ?? []);
    map.set(name, [muscleGroup]);
    // The band he set in Health Settings replaces the default target here too
    // (Dave 2026-09-13), so the lift page and the Health page agree.
    const hb = readHealthSettings().volumeBand;
    const band = hb ? { ...hb, note: `Your band ${hb.low}-${hb.high}`, source: "Your band, from Health Settings" } : undefined;
    return hardSetRows(workouts, map, now, band).find((r) => r.muscle === muscleGroup) ?? null;
  }, [muscleGroup, muscleMap, name, workouts, now]);
  /** This lift's own share of that total, so the row can say both numbers
   *  rather than leaving the athlete to wonder which one it means. */
  const liftShare = useMemo(() => {
    if (!muscleGroup) return 0;
    return hardSetRows(workouts, new Map([[name, [muscleGroup]]]), now)[0]?.sets ?? 0;
  }, [muscleGroup, name, workouts, now]);

  // WHAT CHANGED, THE ONE NUMBER (Dave 2026-10-16, V). This line used to be
  // the change in the chart's ESTIMATE between its two ends ("Up 161 Lb")
  // while the Health hub's finding on the same lift said "+140 Lb", the
  // comparable gain at one rep count. Two series, two numbers, one lift. The
  // line reads the hub's series now (insights/findings.comparableGain: same
  // lift, same rep count, same equipment, same unit) and names the rep count,
  // so the page and the hub say the same thing in the same words. The
  // estimate stays the headline above it and is labelled as one.
  const gain = useMemo(
    () => (kind === "weight_reps" ? comparableGain(workouts, { name, exerciseKey, kind, unit, timeUnit }) : null),
    [workouts, name, exerciseKey, kind, unit, timeUnit],
  );

  const joint = jointOf(name, classification?.joint);
  const goalState = goal?.data.measure?.kind === "lift" ? liftMeasureState(goal.data.measure as LiftMeasure, workouts) : null;

  const receipts = [...sessions].reverse().slice(0, 24);
  // BEST RECORDED SET (2026-09-14, the reference's Exercise progress page):
  // the one set that beat every other, its date, and how many sessions
  // stand behind it. The same bestBefore the PR mark reads, so the two can
  // never disagree. The Epley estimate has ONE home on this page since
  // pass-off item 7 (2026-09-26): the Trend card, whose headline it is. The
  // second capsule this card carried ("Estimated One-Rep Max", from the
  // best set) could disagree with the headline (from the latest session),
  // and its caveat clipped at 390.
  const best = useMemo(() => bestBefore(workouts, lift, kind), [workouts, lift, kind]);
  const bestShown = best ? inUnit(kind, best.set, best.unit, unit) : null;
  const [contribOpen, setContribOpen] = useState(false);
  const [rangeOpen, setRangeOpen] = useState(false);
  /** WHICH SETS MADE THAT NUMBER (§8: "View contributing sets"). The same
   *  breakdown the Health page's weekly volume row opens, so the two can
   *  never tell different stories about the same seven days. */
  const contributions = useMemo(() => {
    if (!muscleGroup) return [];
    const map = new Map(muscleMap ?? []);
    if (!map.has(name) && !(exerciseKey && map.has(exerciseKey))) map.set(name, [muscleGroup]);
    return volumeBreakdown(workouts, map, muscleGroup, now);
  }, [muscleGroup, muscleMap, name, exerciseKey, workouts, now]);
  /** The seven-day window the volume numbers cover, stated rather than
   *  implied by the words "this week". */
  const weekFrom = useMemo(() => {
    const d = new Date(now - 6 * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, [now]);

  const celebrate = readHealthSettings().celebrations;
  const label = chartLabel(kind);
  const latest = chartVals.length ? chartVals[chartVals.length - 1]! : null;
  const todayIso = todayISO();
  /** A number in this screen's unit, cased by the whole rule ("320 Lb"). */
  const withUnit = (n: number | string) => lineCase(unit ? `${n} ${unit}` : `${n}`);
  /** The set, cased for display ("185 Lb × 5"); formatSet itself stays
   *  lowercase for the strip's own chips and the receipts that read it. */
  const setLine = (x: import("./types").SetLog) => lineCase(formatSet({ kind, unit, timeUnit }, x, { bodyweight: true }));
  /** The comparable gain, in words ("Up 10 Lb at 5 Reps Since Aug 31"). */
  const moved = gain && gain.delta !== 0 ? gainLine(gain, "word") : null;

  return (
    <div className="screen ruled health-ruled wo-screen gym-page lift-page">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
        <span className="nav-action"></span>
      </div>
      <PageHero className="hero-under-bar" title={liftTitle(name)} lead={sessions.length === 0 ? "Log it once and its numbers live here."
        : `Last trained ${agoPhraseLower(sessions[sessions.length - 1]!.date, todayIso)}.${moved ? ` ${moved}.` : ""}`} />

      {sessions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-title">No Numbers Yet</div>
          <div className="empty-sub">Log a set on this exercise and it shows up here</div>
        </div>
      ) : (
        <>
          {/* Live-render audit 2026-09-01: one session drew a giant empty
              plot around a single dot pinned to a corner, headlined by an
              e1RM that read as a contradiction of the PR below it. A line
              needs two points; until then the card states the facts and
              says when the chart starts. */}
          {/* THE PAGE AS THE BOARD DRAWS IT (Dave's approved board, 2026-10-16,
              screen 5): the name large, then ONE card with the standing best
              in purple on the left and the estimate in white on the right,
              with the workout count, the PR count (gold) and the span as pills
              under them; then Progress (teal line, gold dot on a PR); then
              Weekly Work (six past weeks grey, this week in ink: a red bar read as something wrong); then the goal
              and the milestones in one card. Best and max agree everywhere:
              the best is prs.bestBefore, the same read the PR mark and the
              milestone row use. */}
          <div className="pad-x"><div className="card pad lift-top">
            <div className="lift-cells">
              <div className="lift-cell">
                <div className="eyebrow eyebrow-best">Best</div>
                <div className="lift-big lift-big-best">{best && bestShown ? setLine(bestShown) : setLine(shownTop(sessions[sessions.length - 1]!))}</div>
              </div>
              {kind === "weight_reps" && latest != null && (
                <div className="lift-cell lift-cell-r">
                  <div className="eyebrow">Estimated Max</div>
                  <div className="lift-big">{withUnit(latest)}</div>
                </div>
              )}
            </div>
            <div className="se-chips">
              <span className="se-chip se-chip-when">{lineCase(`${sessions.length} ${sessions.length === 1 ? "workout" : "workouts"}`)}</span>
              {prs.size > 0 && celebrate && <span className="se-chip se-chip-pr">{lineCase(`${prs.size} ${prs.size === 1 ? "PR" : "PRs"}`)}</span>}
              {sessions.length > 1
                ? <span className="se-chip se-chip-when">{`${shortDate(sessions[0]!.date)} to ${shortDate(sessions[sessions.length - 1]!.date)}`}</span>
                : <span className="se-chip se-chip-when">{`Logged ${agoPhrase(sessions[0]!.date, todayIso)}`}</span>}
            </div>
          </div></div>

          <div className="sh2 sh2-quiet"><span className="t">Progress</span></div>
          <div className="pad-x"><div className="card pad lift-progress">
            {sessions.length < 2 ? (
              // A line needs two points; until then the card says when the chart starts.
              <div className="facts"><span className="fact">Trend Starts at Workout 2</span></div>
            ) : (
              <>
                {from8 > 0 && sessions.length - from8 >= 2 && (
                  <div className="segmented" role="group" aria-label="Trend range">
                    <button type="button" className={"seg" + (showAll ? "" : " active")} aria-pressed={!showAll} onClick={() => { setSel(null); setAllPicked(false); }}>Last 8 Weeks</button>
                    <button type="button" className={"seg" + (showAll ? " active" : "")} aria-pressed={showAll} onClick={() => { setSel(null); setAllPicked(true); }}>All History</button>
                  </div>
                )}
                <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="lift-chart" role="img"
                  aria-label={`${name} ${label} trend over ${bars.length} workouts`}>
                  <line x1={PAD} y1={BASELINE} x2={CHART_W - PAD} y2={BASELINE} stroke="currentColor" opacity={0.12} />
                  {/* Progression in teal (the previous workouts' numbers), the record in gold, the tapped one in the key's white. */}
                  {bars.map((b, i) => (
                    <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={Math.min(3, b.w / 2)}
                      fill={sel === start + i ? "var(--tx-1)" : prs.has(start + i) ? "var(--hl-gold)" : "var(--hl-cyan-ink)"}>{prs.has(start + i) && <title>PR</title>}</rect>
                  ))}
                  {/* Each workout's whole column answers a tap and the keyboard (H-34). */}
                  {bars.map((b, i) => (
                    <rect key={"h" + i} className="lift-hit" x={b.left} y={0} width={b.slot} height={CHART_H} fill="transparent" role="button" tabIndex={0}
                      aria-label={`Workout ${start + i + 1} of ${sessions.length}`} onClick={() => setSel(start + i)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(start + i); } }} />
                  ))}
                </svg>
                {/* The two ends of the line, as the axis: the first date on the left, the latest date and its top set on the right. */}
                <div className="lift-axis">
                  <span className="facts"><span className="fact date">{shortDate(sessions[start]!.date)}</span></span>
                  <span className="facts">
                    <span className="fact date">{shortDate(sessions[sessions.length - 1]!.date)}</span>
                    <span className="fact">{setLine(shownTop(sessions[sessions.length - 1]!))}</span>
                  </span>
                </div>
                {sel != null && sessions[sel] && (
                  <div className="facts">
                    {/* THREE FACTS, THREE SPANS (2026-09-16). §AM (2026-09-26): the date is a neutral date, so
                        small caps; the set is the line's one grey; the estimate is sky. A non-weight kind's chart
                        value is the set again, so it is not said twice. */}
                    <span className="fact date">{shortDate(sessions[sel]!.date)}</span>
                    <span className="fact">{setLine(shownTop(sessions[sel]!))}</span>
                    {kind === "weight_reps" && <span className="fact est">{`Est ${withUnit(chartVals[sel]!)}`}</span>}
                    {/* A tapped gold point says what it is: gold is a PR and nothing else (2026-10-17). */}
                    {prs.has(sel) && <span className="fact pr">PR</span>}
                  </div>
                )}
                {/* The comparable gain, a recorded fact and not an estimate, so the row's one grey (Dave 2026-10-16, V). */}
                {moved && <div className="facts"><span className="fact">{moved}</span></div>}
                {/* Epley, and what the number is not, one tap away (polish rule 3, 2026-09-16). */}
                {kind === "weight_reps" && <InsightEvidence evidence={estimateEvidence(sessions)} />}
              </>
            )}
          </div></div>

          <div className="sh2 sh2-quiet"><span className="t">Weekly Work</span></div>
          <div className="pad-x"><div className="card pad">
            <Bars vals={setBars} now />
            <div className="lift-bar-labels" aria-hidden="true">
              {setBars.map((_, i) => <span key={i}>{i === setBars.length - 1 ? "Now" : `W${i + 1}`}</span>)}
            </div>
            <div className="conn-meta">{`Working Sets, Last ${WEEKS} Weeks`}</div>
            {volBars && (
              <>
                <Bars vals={volBars} />
                {/* The unit spelled out as a word, since it leads the line. */}
                <div className="conn-meta">{`${unit === "kg" ? "Kilograms" : "Pounds"} Moved, Last ${WEEKS} Weeks`}</div>
              </>
            )}
          </div></div>

          {/* THE GOAL AND THE MILESTONES, ONE CARD (the board, screen 5). The goal
              row opens the sheet that made it (GYM-F-28); Done in the key's
              green once it is hit, the amount left in white until then, the
              bar neutral. The milestones are the first workout and the best
              set, dated, the best wearing the gold PR mark. */}
          <div className="pad-x"><div className="card list-card-ruled lift-goals">
            {goal && goalState ? (() => {
              const m = goal.data.measure as LiftMeasure;
              const wr = m.measureKind === "weight_reps";
              const r = wr && m.target.r != null && m.target.r > 1 ? ` × ${m.target.r}` : "";
              const left = Math.max(0, Math.round((goalState.target - goalState.done) * 10) / 10);
              return (
                <div className="row" role="button" tabIndex={0} aria-label="Edit Goal" onClick={onSetGoal}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSetGoal(); } }}>
                  <KindGlyph kind="goal" />
                  <div className="row-grow">
                    <div className="conn-name">{goal.data.title}</div>
                    {wr
                      ? <div className="facts"><span className="fact"><b>{goalState.done}</b>{` of ${lineCase(`${goalState.target}${m.unit ? " " + m.unit : ""}`)}${r}`}</span></div>
                      : <div className="conn-meta">{goalState.line}</div>}
                    <div className="bp-bar"><div className="bp-bar-fill" style={{ width: `${Math.min(100, Math.round((goalState.done / Math.max(1, goalState.target)) * 100))}%` }} /></div>
                  </div>
                  {wr && (goalState.met
                    ? <div className="row-value"><span className="fact st lime">Done</span></div>
                    : <div className="row-value"><span className="fact"><b>{lineCase(`${left}${m.unit ? " " + m.unit : ""} to go`)}</b></span></div>)}
                </div>
              );
            })() : (
              // §7: the action is the row, and the type is picked inside the sheet it opens.
              <div className="row" role="button" tabIndex={0} onClick={onSetGoal}>
                <KindGlyph kind="goal" />
                <div className="row-grow"><div className="conn-name">Set Goal</div></div>
                {CHEV}
              </div>
            )}
            <div className="row">
              <KindGlyph kind="gym" />
              <div className="row-grow"><div className="conn-name">Milestone</div><div className="facts"><span className="fact">First Workout</span><span className="fact date">{shortDate(sessions[0]!.date)}</span></div></div>
            </div>
            {best && bestShown && (
              <div className="row">
                <KindGlyph kind="gym" />
                <div className="row-grow">
                  <div className="conn-name">Milestone{celebrate && <span className="se-pr">PR</span>}</div>
                  <div className="facts"><span className="fact">{setLine(bestShown)}</span><span className="fact date">{shortDate(best.date)}</span></div>
                </div>
              </div>
            )}
          </div></div>

          {shown.length > 0 && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">Aligned With</span></div>
              <div className="pad-x"><div className="card pad">
                <div className="chip-row">
                  {shown.map((d, i) => (
                    <div key={d.id} className={"chip" + (i === metricIdx ? " active" : "")} aria-pressed={i === metricIdx} role="button" tabIndex={0} onClick={() => setMetricIdx(i)}>{d.data.name}</div>
                  ))}
                </div>
                {lane && <Bars vals={laneVals.map((v) => v ?? 0)} />}
                {/* §7: the old caption explained the app's own honesty rule in
                    grey, mid-card. The rule has not changed; it just says the
                    fact instead of the policy, and offers the logs. */}
                {lane && (
                  // The row opens the logs, same as its pill (Dave 2026-09-15: "I want all rows clickable").
                  <div className="row" {...(onOpenLogs ? rowDoor(onOpenLogs) : {})}>
                    <KindGlyph kind="insight" />
                    <div className="row-grow">
                      {/* One grey line, not two (§AK): an empty lane says so
                          in the caption itself. */}
                      <div className="conn-meta">{lineCase(laneVals.every((v) => v == null)
                        ? `Not enough ${lane.data.name} records in these ${WEEKS} weeks`
                        : `${lane.data.name}, same ${WEEKS} weeks`)}</div>
                    </div>
                    {/* A TEXT ACTION, NOT A CAPSULE (2026-09-16, polish rule
                        2, which names this family by name: View Sets, View
                        Sleep Logs). It only ever navigated to the records
                        behind the lane, and a .pill-act is this app's word for
                        a verb that acts on the row it sits in. The rest of
                        this family became .see-all in September; this one was
                        missed. */}
                    {onOpenLogs && <button type="button" className="see-all" onClick={own(onOpenLogs)}>View Logs</button>}
                  </div>
                )}
              </div></div>
            </>
          )}

          {plateau && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">Plateau</span></div>
              {/* Plain card (2026-10-16): amber means warm-up on a workout screen, and the stalled value is a number with no state. */}
              <div className="pad-x"><div className="card list-card-ruled">
                <div className="row">
                  <KindGlyph kind="insight" />
                  <div className="row-grow">
                    <div className="conn-name">{lineCase(`${plateau.flatSessions} workouts with no new best`)}</div>
                    {/* §AM (2026-09-26): three facts, the separator drawn by
                        CSS. The stalled current value is amber, the same
                        reading the Brain plateau card gives, and it leads:
                        last, it was the fact cut mid-number at type scale
                        1.4. The best is the line's one grey, and its date,
                        small caps, is the fact that gives way. */}
                    <div className="facts">
                      <span className="fact"><b>{`Now ${plateau.currentValue}`}</b></span>
                      <span className="fact">{`Best ${plateau.peakValue}`}</span>
                      <span className="fact date">{shortDate(plateau.peakDate)}</span>
                    </div>
                  </div>
                </div>
                {plateau.whatChanged.length > 0 && (
                  // Bare .eyebrow, not .grp: inside a card the .grp kicker
                  // paints itself accent-red, and red is a verb, not a label.
                  <div className="row"><div className="row-grow"><div className="eyebrow">What Changed</div></div></div>
                )}
                {plateau.whatChanged.map((r) => (
                  <div className="row" key={r.label}>
                    <div className="row-grow"><div className="conn-name">{r.label}</div></div>
                    <div className="conn-meta">{r.moving}{r.unit ? ` ${r.unit}` : ""} to {r.flat}{r.unit ? ` ${r.unit}` : ""}</div>
                  </div>
                ))}
                {plateau.whatChanged.length > 0 && <div className="row"><div className="row-grow"><div className="conn-meta">Correlation, not cause</div></div></div>}
                <div className="row"><div className="row-grow"><InsightEvidence evidence={plateau.evidence} /></div></div>
              </div></div>
            </>
          )}

          {/* CLASSIFICATION (§8). The same shared editor the library opens,
              reached from the same chips, so the two surfaces cannot drift
              into two different answers. */}
          {classification && onEditClass && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">Classification</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {/* TWO MUSCLE ROWS (pass-off item 8, 2026-09-26), named the
                    way Select mode already names them (BATCH_LABEL), each
                    value its row's one grey; one line holding both would
                    have put two plain greys on one line (§AK). Both open the
                    same Muscles question of the shared editor. */}
                {([
                  { field: "muscles" as const, key: "muscles-primary", label: BATCH_LABEL.primary,
                    value: classification.primary.length ? classification.primary.map((m) => MUSCLE_LABEL[m]).join(", ") : null },
                  { field: "muscles" as const, key: "muscles-secondary", label: BATCH_LABEL.secondary,
                    value: classification.secondary.length ? classification.secondary.map((m) => MUSCLE_LABEL[m]).join(", ") : null },
                  { field: "equipment" as const, key: "equipment", label: "Equipment", value: valueLine(classification, "equipment") },
                  { field: "measure" as const, key: "measure", label: "Measurement", value: valueLine(classification, "measure") },
                  { field: "movement" as const, key: "movement", label: "Movement", value: valueLine(classification, "movement") },
                  { field: "type" as const, key: "type", label: "Type", value: valueLine(classification, "type") },
                  // System Pick "compound" B: his answer, else what the library says; a name of his own claims nothing.
                  { field: "type" as const, key: "joint", label: "Compound or Single Joint", value: joint ? JOINT_LABEL[joint] : null },
                  { field: "execution" as const, key: "execution", label: "Execution", value: valueLine(classification, "execution") },
                  { field: "tag" as const, key: "tag", label: "Tags", value: valueLine(classification, "tag") },
                ]).map((f) => {
                  const v = f.value;
                  return (
                    <div className="row" key={f.key} role="button" tabIndex={0}
                      onClick={() => onEditClass(f.field)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onEditClass(f.field); } }}>
                      <div className="row-grow">
                        <div className="conn-name">{f.label}</div>
                        {/* An unset field says nothing (§AK: a placeholder
                            is not a fact). Primary Muscles alone asks, and
                            only when neither list has anything, because the
                            volume row cannot count without it. */}
                        {v
                          ? <div className="facts"><span className="fact">{v}</span></div>
                          : f.key === "muscles-primary" && classification.secondary.length === 0
                            ? <div className="facts"><span className={"fact amber"}>Assign Muscles</span></div>
                            : null}
                      </div>
                      {CHEV}
                    </div>
                  );
                })}
              </div></div>
            </>
          )}

          {/* MUSCLE VOLUME (§8: "show separate values such as Back: 17
              working sets. This exercise: 8 sets. Explicit date range. View
              contributing sets").

              WORKING sets, never the harder word (§8's own last line).
              Nothing in this app records whether a set was taken anywhere near
              failure, so the harder word would assert a fact the records do
              not carry. Warm-ups and drops are excluded, which the app does
              know, and the published range keeps its own wording where it is
              cited, as research rather than as a total. */}
          {muscleRow && (
            <>
              {/* THE DISCLOSURES ARE THE HEAD'S (Dave 2026-10-05, locked: no capsule inside a card). View Contributing Sets
                  and Evidence and Calculation were two capsules inside the card; they are the head's own two toggles, named
                  in full for a screen reader. */}
              <div className="sh2 sh2-quiet"><span className="t">Muscle Volume</span>
                <span className="sec-left">
                  {contributions.length > 0 && (
                    <button type="button" className="see-all pill-action" aria-expanded={contribOpen}
                      aria-label={contribOpen ? "Hide Contributing Sets" : "View Contributing Sets"}
                      onClick={() => setContribOpen((o) => !o)}>
                      Sets
                    </button>
                  )}
                  <button type="button" className="see-all pill-action" aria-expanded={rangeOpen}
                    aria-label={rangeOpen ? "Hide Evidence and Calculation" : "Evidence and Calculation"}
                    onClick={() => setRangeOpen((o) => !o)}>
                    Evidence
                  </button>
                </span>
              </div>
              <div className="pad-x"><div className="card pad">
                <div className="ex-cells">
                  <div className="ex-cell">
                    <div className="ex-cell-n">{muscleRow.sets}</div>
                    <div className="ex-cell-k">{`${MUSCLE_LABEL[muscleRow.muscle]} Working Sets`}</div>
                  </div>
                  <div className="ex-cell">
                    <div className="ex-cell-n">{liftShare}</div>
                    <div className="ex-cell-k">This Exercise</div>
                  </div>
                </div>
                <div className="facts">
                  <span className="fact date">{`${shortDate(weekFrom)} to ${shortDate(todayIso)}`}</span>
                  <span className="fact">Warm-Ups and Drop Sets Left Out</span>
                </div>
                {contributions.length > 0 && (
                  <>
                    {contribOpen && contributions.map((v, i) => (
                      <div className="row" key={v.name + v.date + i}>
                        <KindGlyph kind="gym" />
                        <div className="row-grow">
                          <div className="conn-name">{v.name}</div>
                          {/* §AM (2026-09-26), the same reading the Brain
                              volume card gives: the date is a neutral date,
                              so small caps, and the count and how it counts
                              are ONE grey fact with the number in white. A
                              primary lift is the default and says nothing;
                              only a secondary one owes the reader its half. */}
                          <div className="facts">
                            <span className="fact date">{shortDate(v.date)}</span>
                            <span className="fact"><b>{v.sets}</b> {v.sets === 1 ? "Set" : "Sets"}{v.primary ? "" : ", Secondary, Counted Half"}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </>
                )}
                {/* RESEARCH, KEPT SEPARATE FROM THE RECORDED TOTAL (§8). */}
                {/* §AK (2026-09-26): three grey facts on one line that
                    ellipsized are three labelled rows, the Evidence table
                    InsightEvidence draws: a caps label and one grey value
                    each, a long value wrapping under its label. */}
                {rangeOpen && (
                  <div className="ins-rows ins-ev">
                    <div className="ins-row"><span className="ins-k">Range</span><span className="ins-sub">{muscleRow.range.note}</span></div>
                    <div className="ins-row"><span className="ins-k">Source</span><span className="ins-sub">{muscleRow.range.source}</span></div>
                    <div className="ins-row"><span className="ins-k">Our Convention</span><span className="ins-sub">A primary muscle counts a whole set, a secondary counts half</span></div>
                  </div>
                )}
              </div></div>
            </>
          )}

          {/* NOTES AND EQUIPMENT (§8's fifth section). The machine's own
              identity, and the most recent note the athlete left on this
              exercise in a session. */}
          {(classification && (identityLine(classification) || valueLine(classification, "execution"))) || note ? (
            <>
              <div className="sh2 sh2-quiet"><span className="t">Notes and Equipment</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {classification && identityLine(classification) && (
                  <div className="row"><div className="row-grow">
                    <div className="conn-name">Equipment Identity</div>
                    <div className="facts"><span className="fact">{identityLine(classification)}</span></div>
                  </div></div>
                )}
                {classification && valueLine(classification, "execution") && (
                  <div className="row"><div className="row-grow">
                    <div className="conn-name">Execution</div>
                    <div className="facts"><span className="fact">{valueLine(classification, "execution")}</span></div>
                  </div></div>
                )}
                {note && (
                  <div className="row"><KindGlyph kind="note" /><div className="row-grow">
                    <div className="conn-name">Note</div>
                    <div className="conn-meta">{note}</div>
                  </div></div>
                )}
              </div></div>
            </>
          ) : null}

          <div className="sh2 sh2-quiet"><span className="t">Workouts</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {(() => {
              // HOW IT MOVED (catalog §4.5): a fact once there is history to
              // feed, never a headline. Lives INSIDE the card now: floating
              // between a head and a card it read as a stray line (live
              // screenshot, 2026-09-01).
              const fact = movedFact(workouts, lift);
              return fact ? <div className="row"><div className="row-grow"><div className="conn-meta">{lineCase(fact)}</div></div></div> : null;
            })()}
            {receipts.map((s) => (
              // GYM-F-30 (2026-09-05): keyed by the workout, not the date --
              // two sessions can land on one day.
              <div className="row" key={s.workoutId}>
                <KindGlyph kind="gym" />
                <div className="row-grow">
                  <div className="conn-name">{setLine(shownTop(s))}</div>
                  <div className="conn-meta">{agoPhrase(s.date, todayIso)}</div>
                </div>
                {/* Gold is a PR and nothing else (Dave 2026-10-16); it wore the done green. */}
                {prs.has(sessions.indexOf(s)) && <span className="se-pr">PR</span>}
              </div>
            ))}
          </div></div>
        </>
      )}
    </div>
  );
}
