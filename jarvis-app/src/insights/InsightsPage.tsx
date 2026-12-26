import { KindGlyph } from "../shared/anatomy";
import { useMemo, useState, type ReactNode } from "react";
import type { Workout } from "../gym/types";
import type { MetricDef, MetricLog } from "../gym/metrics";
import { activeMetrics } from "../gym/metrics";
import { chartableExercises } from "../gym/chartData";
import { MUSCLE_LABEL } from "../gym/muscles";
import type { MuscleMap } from "../gym/insights";
import type { CallItEntry, PointAtItEntry, MealEntry, TookItEntry, CheckInEntry } from "../health/types";
import { monthDay } from "../money/bills";
import { clock12 } from "../shared/clock";
import { pressable } from "../shared/pressable";
import { lineCase } from "../shared/casing";
import { PickSheet } from "../gym/ActionSheet";
import HealthNav, { type HealthView } from "./HealthNav";
import { periodFor, periodOverview, muscleBreakdown, liftTable, hoursLabel, weekdayShort, inPeriod, type RangeKey, type Period } from "./analytics";
import { comparableGain, comparableSeries, gainLine, type LiftId, type RepGain } from "./findings";
import type { DataCategory } from "./records";

// INSIGHTS (the approved Health design, 2026-09-14, items 3 to 7). A real
// page: the period (7, 30, 90 days or two dates) drives every card that
// reads the period; a card that reads a different span says so on its
// face. Overview leads with the best comparable change, where the sets
// went (with the unassigned sets shown, never dropped) and sleep over the
// nights logged. Strength is any exercise's sessions, sets and comparable
// trend, with the chart's table beside it. The third section is the
// tracked metrics and the health logs as records: values, dates, counts,
// gaps. Nothing here claims a cause, and nothing invents a value for a day
// with no log.

export type InsightsSection = "overview" | "strength" | "rest";

export interface HealthLogsInput {
  callIt: CallItEntry[];
  pointAtIt: PointAtItEntry[];
  meals: MealEntry[];
  tookIt: TookItEntry[];
  checkins: CheckInEntry[];
}

const CHEV = <div className="chev" />;
const CW = 300, CH = 90, PAD = 12;
// THE DATE LABELS FIT, OR THEY ARE NOT DRAWN (2026-09-16, the polish handoff
// asks for a check on clipped chart labels; the arithmetic says they were).
//
// Two ways this broke, both of them measurable rather than a matter of taste:
//
//  1. THE ENDS. Every label was textAnchor="middle", and the first and last
//     points sit at x = PAD and x = CW - PAD. "Sep 16" is about 32 user units
//     wide, so half of it hung 4 units past each edge of the viewBox and the
//     SVG clipped it. The end labels anchor to their own edge now.
//  2. THE MIDDLE. With eight or more sessions the points are closer together
//     than a date is wide, so the labels overlapped into a grey smear. Only
//     labels that clear their neighbour are drawn, and the last session always
//     is: which sessions those are changes with the count, but every label on
//     screen is readable, which is the whole job of an axis.
//
// LABEL_W is deliberately generous (--type-scale goes to 1.4, and these are
// SVG user units that scale with it), because an axis that omits one date is
// fine and an axis that prints two on top of each other is not.
const LABEL_W = 46;

/** The indices whose date is drawn: the last session always, then backwards
 *  while each one clears the one after it. Takes the real x of every point,
 *  because they are not evenly spaced (see chartX below). */
export function axisTicks(xs: number[]): number[] {
  if (xs.length <= 1) return xs.length === 1 ? [0] : [];
  const keep = [xs.length - 1];
  for (let i = xs.length - 2; i >= 0; i--) {
    if (xs[keep[keep.length - 1]!]! - xs[i]! >= LABEL_W) keep.push(i);
  }
  return keep.reverse();
}

/** WHERE A SESSION SITS ON THE AXIS (2026-09-16, the polish handoff: "Use real
 *  temporal spacing and preserve multiple points with identical dates; do not
 *  misrepresent repeated Aug 24 entries as separate evenly spaced dates").
 *
 *  The chart spaced its points by INDEX, so a lift trained twice on one
 *  morning and then not again for six weeks drew three evenly spaced dots and
 *  read as steady fortnightly progress. That is the chart inventing a shape
 *  the data does not have, which is the one thing a chart must not do.
 *
 *  x is the day itself now. Two sessions on one date land on one x and stack
 *  by their weight, which is what actually happened: two readings, one day.
 *  A set of points that all share a date has no span to scale, so they sit
 *  together in the middle rather than dividing by zero.
 *
 *  `dates` are ISO days, oldest first. */
export function chartX(dates: string[], w = CW, pad = PAD): number[] {
  const day = (d: string) => Date.parse(d + "T00:00:00Z") / 86_400_000;
  const ds = dates.map(day);
  const first = ds[0] ?? 0, last = ds[ds.length - 1] ?? 0;
  const span = last - first;
  const inner = w - 2 * pad;
  if (!Number.isFinite(span) || span <= 0) return ds.map(() => pad + inner / 2);
  return ds.map((d) => pad + (inner * (d - first)) / span);
}

/** WHEN THE NEWEST ENTRY WAS MADE (fine:90 "Show source and timestamp"; Dave, 22 December 2026). A reading typed in later for an earlier day
 *  says its day alone: the clock on it is when it was typed, not when it happened. */
function latestAt(logs: readonly { data: { at: number } }[]): string {
  const at = Math.max(...logs.map((l) => l.data.at));
  return `Latest ${monthDay(localDay(at))}, ${clock12(new Date(at))}`;
}
function readingWhen(d: { date: string; at: number }): string {
  return localDay(d.at) === d.date ? latestAt([{ data: d }]) : `Latest ${monthDay(d.date)}`;
}
function localDay(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The comparable sessions behind a gain, oldest first, one point per date,
 *  for the chart: findings.comparableSeries, the same list the gain was
 *  measured on (Dave 2026-10-16, W: the chart plotted every session at the
 *  rep count, comparable or not, and a date three times over). */
const gainSeries = comparableSeries;

export default function InsightsPage({
  view, onView, today, workouts, metricDefs, metricLogs, logs, muscleMap, cards,
  onOpenLift, onOpenWorkout, onOpenAllData, onAssignMuscles, onExport,
}: {
  view: HealthView;
  onView: (v: HealthView) => void;
  today: string;
  workouts: Workout[];
  metricDefs: MetricDef[];
  metricLogs: MetricLog[];
  logs: HealthLogsInput;
  muscleMap: MuscleMap;
  /** The evidence cards (Weekly Volume, plateaus, correlations, the
   *  lighter week), built by the caller from the same records. */
  cards: ReactNode;
  onOpenLift: (lift: LiftId) => void;
  onOpenWorkout: (id: string) => void;
  onOpenAllData: (category: DataCategory | "all", period: Period) => void;
  onAssignMuscles: (untagged: { name: string; exerciseKey?: string; sets: number }[]) => void;
  onExport: (period: Period) => void;
}) {
  const [range, setRange] = useState<RangeKey>("7d");
  const [custom, setCustom] = useState({ from: periodFor("30d", today).from, to: today });
  const [section, setSection] = useState<InsightsSection>("overview");
  const period = periodFor(range, today, custom);
  const sleepDef = metricDefs.find((d) => d.data.presetKey === "sleep" && !d.data.hidden) ?? null;
  const overview = useMemo(() => periodOverview(workouts, sleepDef, metricLogs, period), [workouts, sleepDef, metricLogs, period]);
  const breakdown = useMemo(() => muscleBreakdown(workouts, muscleMap, period), [workouts, muscleMap, period]);
  const lifts = useMemo(() => chartableExercises(workouts), [workouts]);
  /** Which picker is open, or none. Two cards on this page choose a lift and
   *  they choose independently, so the flag says which one asked. */
  const [picking, setPicking] = useState<"overview" | "strength" | null>(null);
  const [liftIdx, setLiftIdx] = useState(0);
  const lift = lifts[liftIdx] ?? null;
  /** THE OVERVIEW CARD IS A CHOICE, NOT ONLY A VERDICT (Dave 2026-09-18: "I
   *  have no way to select exercises").
   *
   *  It picked the biggest comparable change and showed it, full stop: the
   *  one exercise on the page you could not change. The pick is still the
   *  default -- it is a good answer to "what is changing" and it is what the
   *  card is for -- but it is a default now, and null means it. */
  const [ovIdx, setOvIdx] = useState<number | null>(null);
  // The headline: the best comparable change on a lift trained in the period.
  const autoHeadline = useMemo(() => {
    let best: RepGain | null = null;
    for (const ex of lifts) {
      if (ex.kind !== "weight_reps") continue;
      const g = comparableGain(workouts, ex);
      if (!g || !inPeriod(g.to.date, period)) continue;
      if (!best || g.sessions > best.sessions || (g.sessions === best.sessions && Math.abs(g.delta) > Math.abs(best.delta))) best = g;
    }
    return best;
  }, [lifts, workouts, period]);
  /** The lift the overview card is about: the chosen one, or the auto pick.
   *  A chosen lift is NOT gated on the period the way the auto pick is --
   *  you asked for that exercise, so the card spans its sessions and says so
   *  on its face, exactly as it already did for the automatic one. */
  const ovLift = ovIdx != null ? lifts[ovIdx] ?? null : autoHeadline?.lift ?? null;
  const headline = useMemo(() => {
    if (ovIdx == null) return autoHeadline;
    const ex = lifts[ovIdx];
    return ex && ex.kind === "weight_reps" ? comparableGain(workouts, ex) : null;
  }, [ovIdx, lifts, workouts, autoHeadline]);
  const series = useMemo(() => (headline ? gainSeries(workouts, headline) : []), [workouts, headline]);
  /** The overview picker's options: the default first, then every chartable
   *  lift. "Biggest Gain" is a real row rather than a Clear button, because
   *  it is one of the answers, not the absence of one. */
  const ovPickItems = [{ id: "auto", label: "Biggest Gain" }, ...lifts.map((l, i) => ({ id: String(i), label: l.name }))];
  const ovPick = (ids: string[]) => {
    const id = ids[0];
    if (id === "auto") setOvIdx(null);
    else { const i = Number(id); if (Number.isFinite(i)) setOvIdx(i); }
    setPicking(null);
  };
  const empty = workouts.length === 0 && metricLogs.length === 0 && logs.callIt.length + logs.pointAtIt.length + logs.meals.length + logs.tookIt.length + logs.checkins.length === 0;
  const rangeLabel = `${monthDay(period.from)} to ${monthDay(period.to)}`;
  const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "-" : "") + Math.abs(n);

  const chart = (pts: { date: string; w: number; workoutId: string }[], unit: string) => {
    if (pts.length < 2) return null;
    const min = Math.min(...pts.map((p) => p.w)), max = Math.max(...pts.map((p) => p.w));
    const span = max - min || 1;
    const xs = chartX(pts.map((p) => p.date));
    const xy = pts.map((p, i) => ({ x: xs[i]!, y: PAD + (CH - 2 * PAD) * (1 - (p.w - min) / span) }));
    const path = xy.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const ticks = new Set(axisTicks(xs));
    return (
      <svg viewBox={`0 0 ${CW} ${CH + 16}`} className="ins-chart" role="img" aria-label={`Best set at this rep count over ${pts.length} workouts, in ${unit}`}>
        <line x1={PAD} y1={CH - PAD} x2={CW - PAD} y2={CH - PAD} stroke="currentColor" opacity={0.12} />
        {/* The line is the sessions behind the best, the exercise page's own teal; lime on these screens means logged or
            done, so it never draws a trend (Alfred's verification of 7fa0e64, 2026-10-17). */}
        <path d={path} fill="none" stroke="var(--hl-cyan)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {xy.map((p, i) => (
          <g key={pts[i]!.workoutId}>
            {/* A point wears the line's teal: lime is done, and a session on a trend is not a thing done (Alfred's second pass, 2026-10-17). */}
            <circle cx={p.x} cy={p.y} r={4} fill="var(--hl-cyan)" />
            <circle cx={p.x} cy={p.y} r={11} fill="transparent" role="button" tabIndex={0} aria-label={`${monthDay(pts[i]!.date)}, ${pts[i]!.w} ${unit}, open the workout`}
              onClick={() => onOpenWorkout(pts[i]!.workoutId)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenWorkout(pts[i]!.workoutId); } }} />
            {ticks.has(i) && (
              <text x={p.x} y={CH + 10} className="ins-axis"
                textAnchor={p.x <= PAD + 1 ? "start" : p.x >= CW - PAD - 1 ? "end" : "middle"}>
                {monthDay(pts[i]!.date)}
              </text>
            )}
          </g>
        ))}
      </svg>
    );
  };

  const rangeChips = (
    <div className="pad-x">
      <div className="chip-row chip-wrap-row" role="group" aria-label="Period">
        {(["7d", "30d", "90d", "custom"] as RangeKey[]).map((k) => (
          <div key={k} {...pressable(() => setRange(k))} className={"chip" + (range === k ? " active" : "")} aria-pressed={range === k}>
            {k === "7d" ? "7 Days" : k === "30d" ? "30 Days" : k === "90d" ? "90 Days" : "Custom"}
          </div>
        ))}
        <span className="fact date ins-range">{rangeLabel}</span>
      </div>
      {range === "custom" && (
        <div className="ins-dates">
          <input className="input" type="date" aria-label="From" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
          <input className="input" type="date" aria-label="Through" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
        </div>
      )}
    </div>
  );

  // SAID ONCE, AT THE TOP (2026-09-16, the polish handoff: "No repeated full
  // date range on every card when shared section heading is sufficient"). The
  // period chips above already print the range, and then every card head
  // printed it again, so one screen said "Sep 10 to Sep 16" three times and
  // the only card whose scope is DIFFERENT -- the headline lift, which spans
  // every session and says so -- was the one with no label at all. The chips
  // are the heading; a card labels its scope only when it is not the page's.
  //
  // THE AVERAGE IS WHITE (§AM, 2026-09-26). It wore violet, which is a
  // budget or a pair in the Health key, and sleep is neither: an average of
  // logged nights is a number with no state, the key's white, the same ink
  // the Health tile and the Health finding give it. The card's dot is the
  // logged mark every other card here wears.
  const sleepId = metricDefs.find((d) => d.data.presetKey === "sleep")?.id;
  const lastSleep = metricLogs.filter((l) => l.data.metricId === sleepId && l.data.value != null && inPeriod(l.data.date, period))
    .sort((a, b) => b.data.date.localeCompare(a.data.date))[0];
  const sleepCard = (
    <div className="pad-x"><div className="card ins-card">
      <div className="ins-head">
        <span className="ins-dot hue-hl-lime" />
        <span className="ins-t">Sleep</span>
      </div>
      {/* A card with no night to report says nothing under its name (§AK:
          a placeholder is not a fact); its door to the sleep logs stays. */}
      {overview.sleep.nights === 0 ? null : (
        <>
          <div className="ins-big">{hoursLabel(overview.sleep.avgHours!)}</div>
          <div className="facts"><span className="fact">{lineCase(`Average across ${overview.sleep.nights} logged ${overview.sleep.nights === 1 ? "night" : "nights"} of ${period.days}`)}</span>{lastSleep && <span className="fact date">{readingWhen(lastSleep.data)}</span>}</div>
          {period.days <= 31 && (
            <div className="ins-nights" role="img" aria-label={`${overview.sleep.nights} of ${period.days} nights logged`}>
              {overview.sleep.byDay.map((d) => (
                <div key={d.date} className={"ins-night" + (d.hours != null ? " on" : "")} title={d.hours != null ? `${monthDay(d.date)} · ${hoursLabel(d.hours)}` : `${monthDay(d.date)} · Not logged`}>
                  <i />{period.days <= 7 ? weekdayShort(d.date) : ""}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <div className="ins-acts">
        <button type="button" className="see-all" onClick={() => onOpenAllData("sleep", period)}>View Sleep Logs</button>
      </div>
    </div></div>
  );

  // THE CARD FEET ARE LINKS, NOT PILLS (health polish 2026-09-16, rule 2 names
// four of these by name: View Sets, View Sleep Logs). Every one of them only
// ever navigated to the records behind its card, and a .pill-act is this app's
// word for a verb that ACTS on the row it sits in -- so a grey capsule here
// promised a control and delivered a page change. They are .see-all now, the
// same red text action a section head uses, which is what the catalog already
// had for "go and look at this".
//
// What did NOT change: Assign Muscles stays a real .pill-act, because it
// writes; and the disclosures keep their capsules, because aria-expanded is a
// control and rule 3 wants methodology behind a labelled one.
//
// A period with no working sets has nothing to say here, and a card that
// would hold only its own name is not drawn (§AK: a placeholder is not a
// fact, and the card's one door, View Sets, lived in the other branch).
const musclesCard = breakdown.total === 0 ? null : (
    <div className="pad-x"><div className="card ins-card">
      <div className="ins-head">
        <span className="ins-dot hue-hl-lime" />
        <span className="ins-t">Where Your Sets Went</span>
      </div>
      {breakdown.rows.map((r) => (
        <div className="ins-bar" key={r.muscle}>
          <span className="ins-bar-k">{MUSCLE_LABEL[r.muscle]}</span>
          <span className="ins-bar-track"><i className="lime" style={{ width: `${Math.min(100, (r.sets / Math.max(1, breakdown.total)) * 100)}%` }} /></span>
          <span className="fact lime">{Number.isInteger(r.sets) ? r.sets : r.sets.toFixed(1)}</span>
        </div>
      ))}
      {breakdown.unassigned > 0 && (
        <div className="ins-bar">
          <span className="ins-bar-k">Unassigned</span>
          <span className="ins-bar-track"><i className="amber" style={{ width: `${Math.min(100, (breakdown.unassigned / Math.max(1, breakdown.total)) * 100)}%` }} /></span>
          <span className="fact amber">{breakdown.unassigned}</span>
        </div>
      )}
      {/* THE METHOD GOES IN A DISCLOSURE (health polish rule 3: "Do not
          turn every grey paragraph into a colored badge. Essential
          metadata gets one short readable line. Methodology, citations,
          limitations and edit effects remain available in labeled
          disclosures. No meaning may be silently removed").

          Two grey lines sat under every reading of this card, on every
          visit, saying the same thing they said last time. The first is
          the fact -- how much of the period is actually mapped -- and it
          stays on the face, because it is what makes the bars above it
          mean anything. The second is the counting convention, which you
          need once and then never again, so it is behind a summary that
          names it. Nothing is removed. */}
      <div className="facts">
        <span className="fact">{lineCase(`${breakdown.assigned} of ${breakdown.total} working sets mapped`)}</span>
      </div>
      <details className="ins-table">
        <summary>How Sets Are Counted</summary>
        {/* One fact per line (§AK): each line was a rule and its gloss as
            two plain greys, so the gloss joins the rule it glosses. */}
        <div className="facts"><span className="fact">First Muscle Whole, the Rest Half, by the App's Convention</span></div>
        <div className="facts"><span className="fact">Working Sets Only, Warm-Ups Not Counted</span></div>
      </details>
      {/* The card has its own words and its own answers, so its action row is the settled notice-card home (Dave 2026-10-05). */}
      <div className="ins-acts notice-actions">
        {breakdown.unassigned > 0 && <button type="button" className="pill-act" onClick={() => onAssignMuscles(breakdown.untagged)}>Assign Muscles</button>}
        <button type="button" className="see-all" onClick={() => onOpenAllData("sets", period)}>View Sets</button>
      </div>
    </div></div>
  );

  /** THE CARD, AND THE ONE CONTROL IT WAS MISSING. The head row chooses the
   *  exercise; "View Sets" at the foot is still the way into its page, so
   *  nothing that used to be one tap away is two now. */
  const ovHead = (
    <div {...pressable(() => setPicking("overview"))} className="ins-head" aria-label="Choose exercise">
      <span className="ins-dot hue-hl-lime" />
      <span className="ins-t">{ovLift ? ovLift.name : "Choose an Exercise"}</span>
      {CHEV}
    </div>
  );
  const ovSheet = picking === "overview" ? (
    <PickSheet title="Exercise" searchLabel="Search Exercises" items={ovPickItems} onPick={ovPick} onCancel={() => setPicking(null)} />
  ) : null;

  const headlineCard = headline ? (
    <div className="pad-x"><div className="card ins-card">
      {ovHead}
      <div className="facts">
        {/* WHY THIS ONE, WHEN NOBODY PICKED IT. The default is the biggest
            comparable change, and a card that chose its own subject has to
            say so or it reads as the only exercise you have. */}
        {ovIdx == null && <span className="fact">Biggest Gain</span>}
        {/* THE ONE CARD THAT IS NOT THE PAGE'S PERIOD (polish: "Trend period
            clearly 'All history'... Do not imply every card follows the same
            date scope"). Every other card on this screen reads the chips at
            the top; this one spans every comparable session there has ever
            been, and that difference has to be on its face, not only in the
            basis line at its foot. A span of time is a neutral date, so
            small caps (§AM, 2026-09-26), and the rep count it compares at
            rides on the number as the set it is, rather than as a third
            grey fact on this line. */}
        <span className="fact date">All History</span>
      </div>
      {/* The biggest gain's value is a standing best, so it wears the best purple, never the done green (Dave 2026-10-17). */}
      <div className="ins-big best">{lineCase(`${headline.to.w} ${headline.lift.unit ?? "lb"} × ${headline.reps}`)}</div>
      <div className="facts">
        {/* One number, said the hub's way (Dave 2026-10-16, V): the gain names the rep count it was measured at.
            A gain is a standing best, so it wears the colour code's best purple (workoutColourCode.test.ts); the lime
            it wore means logged or done on these screens. */}
        <span className="fact best">{gainLine(headline, "sign")}</span>
        {/* A count with no state is white (§AM, 2026-09-26), so "Biggest
            gain" above stays the card's one grey. */}
        <span className="fact"><b>{lineCase(`${headline.sessions} comparable workouts`)}</b></span>
      </div>
      {chart(series, headline.lift.unit ?? "lb")}
      <details className="ins-table">
        <summary>As a List</summary>
        <table>
          <thead><tr><th>Date</th><th>{lineCase(`Best at ${headline.reps} reps`)}</th></tr></thead>
          <tbody>{series.map((p) => <tr key={p.workoutId}><td>{monthDay(p.date)}</td><td>{lineCase(`${p.w} ${headline.lift.unit ?? "lb"}`)}</td></tr>)}</tbody>
        </table>
      </details>
      {/* THE BASIS IS KEPT, NOT PRINTED (2026-09-16, Dave: "this is not a
          manual, we don't need instructions everywhere"; polish rule 3:
          "Methodology... remains available in labeled disclosures"). Two
          clauses of grey under the chart, on every visit, saying what the
          comparison holds constant. It is the answer to one question asked
          once, so it sits behind the question. */}
      <details className="ins-table">
        <summary>What Is Being Compared</summary>
        <div className="facts"><span className="fact">Same Exercise, Same Equipment, Same Unit, Same Rep Count</span></div>
        <div className="facts"><span className="fact">Spans the Workouts, Not Only This Period</span></div>
      </details>
      <div className="ins-acts"><button type="button" className="see-all" onClick={() => onOpenLift(headline.lift)}>View Sets</button></div>
    </div></div>
  ) : (
    /* A LIFT YOU PICKED THAT HAS NO COMPARISON YET IS NOT AN EMPTY PAGE
       (2026-09-18). It keeps its head, so the choice you made is on screen
       and changeable, and it says what is missing rather than what is
       wrong. Nothing is claimed from one session. */
    <div className="pad-x"><div className="card ins-card">
      {ovHead}
      {/* NO INSTRUCTIONS (Dave 2026-09-18: "Instructional subtext. It
          shouldn't be anywhere"). The card used to explain what a comparison
          needs -- two sessions at the same rep count, equipment and unit --
          every time it could not make one. That is a manual, and the absence
          of a chart already says there is nothing to compare. What is left is
          what the card knows: how many sessions it has. */}
      {ovLift && (() => {
        const t = liftTable(workouts, ovLift);
        const n = t.filter((r) => inPeriod(r.date, period)).length;
        return (
          <div className="facts">
            <span className="fact lime">{lineCase(`${n} ${n === 1 ? "workout" : "workouts"} in the period`)}</span>
            <span className="fact">{lineCase(`${t.length} recorded in all`)}</span>
          </div>
        );
      })()}
      {ovLift && <div className="ins-acts"><button type="button" className="see-all" onClick={() => onOpenLift(ovLift)}>View Sets</button></div>}
    </div></div>
  );

  const strength = (
    <>
      {lifts.length === 0 ? (
        <div className="empty-state"><div className="empty-title">No Sets Logged Yet</div><div className="empty-sub">A Logged Workout Puts Its Exercises Here</div></div>
      ) : (
        <>
          {/* ONE SELECTOR, NOT A CLOUD (health polish 2026-09-16: "Replace
              giant multirow exercise pill cloud with one full-width selector
              and searchable sheet. Keep selected exercise title immediately
              above its metrics").

              Every chartable lift was a chip, so a real library wrapped four
              or five rows deep and the reading you came for started below the
              fold. The chip row was also lying about its own kind: a .chip
              cloud in this app is a filter you combine, and this is a single
              choice of one. It is the app's own picker now -- the sheet the
              gym rows already open -- behind a row that names the current
              choice, so the card under it starts at the top of the screen
              however many lifts you have. */}
          <div className="sh2 sh2-quiet"><span className="t">Exercise</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            <div {...pressable(() => setPicking("strength"))} className="row" aria-label="Choose exercise">
              <KindGlyph kind="gym" />
              <div className="row-grow"><div className="conn-name">{lift ? lift.name : "Choose an Exercise"}</div></div>
              {lifts.length > 1 && <span className="row-value">{lineCase(`${lifts.length} logged`)}</span>}
              {CHEV}
            </div>
          </div></div>
          {picking === "strength" && (
            <PickSheet
              title="Exercise"
              searchLabel="Search Exercises"
              items={lifts.map((l, i) => ({ id: String(i), label: l.name }))}
              onPick={(ids) => { const i = Number(ids[0]); if (Number.isFinite(i)) setLiftIdx(i); setPicking(null); }}
              onCancel={() => setPicking(null)}
            />
          )}
          {lift && (() => {
            const table = liftTable(workouts, lift);
            const g = lift.kind === "weight_reps" ? comparableGain(workouts, lift) : null;
            const pts = g ? gainSeries(workouts, g) : [];
            const inRange = table.filter((r) => inPeriod(r.date, period));
            return (
              <>
                <div className="pad-x"><div className="card ins-card">
                  <div className="ins-head"><span className="ins-dot hue-hl-lime" /><span className="ins-t">{lift.name}</span></div>
                  <div className="facts">
                    <span className="fact lime">{lineCase(`${inRange.length} ${inRange.length === 1 ? "workout" : "workouts"} in the period`)}</span>
                    <span className="fact">{lineCase(`${table.length} recorded in all`)}</span>
                  </div>
                  {g ? (
                    <>
                      <div className="facts">
                        {/* A standing best, so the best purple, as on the overview card above. */}
                        <span className="fact best">{lineCase(`${sign(g.delta)} ${lift.unit ?? "lb"} at ${g.reps} reps`)}</span>
                        <span className="fact date">{`${monthDay(g.from.date)} to ${monthDay(g.to.date)}`}</span>
                        {/* A count with no state is white (§AM, 2026-09-26):
                            "recorded in all" above is the card's one grey. */}
                        <span className="fact"><b>{lineCase(`${g.sessions} comparable workouts`)}</b></span>
                      </div>
                      {chart(pts, lift.unit ?? "lb")}
                    </>
                  ) : null /* No instructions (2026-09-18). The counts above
                      are the facts; a missing chart is not a thing to
                      apologise for in a sentence. */}
                  <div className="ins-acts"><button type="button" className="see-all" onClick={() => onOpenLift(lift)}>Open Exercise Page</button></div>
                </div></div>
                <div className="sh2 sh2-quiet"><span className="t">Workouts</span><span className="n">{table.length}</span></div>
                <div className="pad-x"><div className="card list-card-ruled">
                  {table.map((r) => (
                    <div {...pressable(() => onOpenWorkout(r.workoutId))} className="row" key={r.workoutId}>
                      <KindGlyph kind="gym" />
                      <div className="row-grow">
                        <div className="conn-name">{monthDay(r.date)}</div>
                        {/* The count is the fact; the sets are a table behind
                            it, the same answer All Data took (2026-09-16).
                            "120 lb × 6, 130 lb × 8, 140 lb × 6, 150 lb × 6"
                            wrapped two grey lines on every row of this list. */}
                        {/* "3 Working Sets", "1 Working Set" (Dave 2026-10-16, W: the row read "Oct 16 3 Working The Sets"). */}
                        <div className="facts"><span className="fact lime">{lineCase(`${r.working} working ${r.working === 1 ? "set" : "sets"}`)}</span></div>
                        <details className="exp-more ad-sets" onClick={(e) => e.stopPropagation()}>
                          <summary>Show Sets</summary>
                          <div className="ins-rows">
                            {r.sets.map((x, i) => (
                              <div className="ins-row" key={x + i}><span className="ins-k">{`Set ${i + 1}`}</span><span className="ins-sub">{x}</span></div>
                            ))}
                          </div>
                        </details>
                      </div>
                      {CHEV}
                    </div>
                  ))}
                </div></div>
              </>
            );
          })()}
        </>
      )}
    </>
  );

  // The third section: every tracked thing as records, with its gaps.
  //
  // THE KEY, NOT THE KIND (§AM, 2026-09-26). Each value wore the hue of what
  // the record IS -- violet sleep, cyan metrics, pink discomfort, amber meals,
  // blue doses -- which is a category colour on words, and amber on a meal
  // count read as "over". Now a count of things logged is lime, the key's
  // logged; a reading is a number with no state, so white. The date it was
  // last read is a neutral date, small caps, in its own fact rather than
  // behind a baked middot; the coverage is the row's one grey.
  const restRows = (() => {
    const rows: { key: string; title: string; logged: boolean; value: string; when: string; context: string; category: DataCategory }[] = [];
    const daysIn = (dates: string[]) => new Set(dates.filter((d) => inPeriod(d, period))).size;
    for (const def of activeMetrics(metricDefs)) {
      const mine = metricLogs.filter((l) => l.data.metricId === def.id && inPeriod(l.data.date, period) && (l.data.value != null || l.data.yes != null));
      const latest = mine.sort((a, b) => a.data.date.localeCompare(b.data.date))[mine.length - 1];
      const days = daysIn(mine.map((l) => l.data.date));
      // A metric with no reading in the period says nothing under its name
      // (§AK: "Not logged" is a placeholder, not a fact).
      const value = !latest ? "" : def.data.type === "yesno" ? (latest.data.yes ? "Yes" : "No") : lineCase(`${latest.data.value}${def.data.type === "scale5" ? "/5" : def.data.unit ? " " + def.data.unit : ""}`);
      const isSleep = def.data.presetKey === "sleep";
      // SAY IT ONCE, AND DO NOT PRINT ARITHMETIC (2026-09-16, Dave's Rest and
      // Readings screenshot: "Not logged · No log in 7 days"). The value
      // already says Not logged; the context said it again in other words.
      // And the logged version ran to three clauses, the third of which was
      // the second subtracted from the period -- a number the reader can do
      // and did not ask for.
      rows.push({ key: def.id, title: def.data.name, logged: false, value, when: latest ? readingWhen(latest.data) : "", context: latest ? lineCase(`${days} of ${period.days} days`) : "", category: isSleep ? "sleep" : def.data.presetKey === "bodyweight" ? "body" : "other" });
    }
    const effort = logs.callIt.filter((e) => inPeriod(localDay(e.data.at), period));
    if (effort.length) rows.push({ key: "effort", title: "Session Effort", logged: false, value: `${effort[effort.length - 1]!.data.rpe}/10 Latest`, when: latestAt(effort), context: lineCase(`${effort.length} rated ${effort.length === 1 ? "session" : "sessions"} over ${daysIn(effort.map((e) => localDay(e.data.at)))} days`), category: "effort" });
    const sore = logs.pointAtIt.filter((e) => inPeriod(localDay(e.data.at), period));
    if (sore.length) rows.push({ key: "discomfort", title: "Discomfort", logged: true, when: latestAt(sore), value: lineCase(`${sore.length} ${sore.length === 1 ? "entry" : "entries"}`), context: [...new Set(sore.map((e) => e.data.region).filter(Boolean))].join(", ") || "Spots on the Map", category: "effort" });
    const meals = logs.meals.filter((e) => inPeriod(localDay(e.data.at), period));
    if (meals.length) rows.push({ key: "meals", title: "Meals", logged: true, when: latestAt(meals), value: lineCase(`${meals.length} logged`), context: lineCase(`${daysIn(meals.map((e) => localDay(e.data.at)))} of ${period.days} days`), category: "nutrition" });
    const doses = logs.tookIt.filter((e) => inPeriod(localDay(e.data.at), period));
    if (doses.length) rows.push({ key: "doses", title: "Medication", logged: true, when: latestAt(doses), value: lineCase(`${doses.length} ${doses.length === 1 ? "dose" : "doses"} logged`), context: lineCase(`${daysIn(doses.map((e) => localDay(e.data.at)))} of ${period.days} days`), category: "medication" });
    const checks = logs.checkins.filter((e) => inPeriod(localDay(e.data.at), period));
    if (checks.length) rows.push({ key: "checkins", title: "Check Ins", logged: true, when: latestAt(checks), value: lineCase(`${checks.length} logged`), context: lineCase(`${daysIn(checks.map((e) => localDay(e.data.at)))} of ${period.days} days`), category: "checkins" });
    return rows;
  })();
  const rest = (
    <>
      {sleepCard}
      {restRows.length === 0 ? (
        <div className="empty-state"><div className="empty-title">Nothing Tracked in This Period</div><div className="empty-sub">Sleep, effort, discomfort, meals, doses and your metrics list here as they are logged</div></div>
      ) : (
        <div className="pad-x"><div className="card list-card-ruled">
          {restRows.map((r) => (
            <div {...pressable(() => onOpenAllData(r.category, period))} className="row" key={r.key}>
              <KindGlyph kind="insight" />
              <div className="row-grow">
                <div className="conn-name">{r.title}</div>
                {r.value && (
                  <div className="facts">
                    {r.logged ? <span className="fact lime">{r.value}</span> : <span className="fact"><b>{r.value}</b></span>}
                    {r.when && <span className="fact date">{r.when}</span>}
                    {r.context && <span className="fact">{r.context}</span>}
                  </div>
                )}
              </div>
              {CHEV}
            </div>
          ))}
        </div></div>
      )}
      {/* A caveat under the list is a note below the card, the group-footer
          pattern, not a facts line of two plain greys (§AK). */}
      <div className="pad-x"><div className="input-hint">Logged by you, as records, dates and counts, with no cause read into a coincidence</div></div>
    </>
  );

  return (
    <>
      <HealthNav view={view} onView={onView} />
      {/* ONE PAGE TITLE (the hierarchy sweep, 26 December 2026: "A second page title under the first"). Health names the page above; this
          is a section of it, so it wears a section's head. */}
      <div className="sh2 sh2-quiet"><span className="t">See What Is Changing</span></div>
      <div className="pad-x ins-lead">
        {section==="overview" && headline && <p className="core-lead">{headline.lift.name} · {headline.reps} Reps · {headline.from.w} → {headline.to.w} {headline.lift.unit??"lb"} · All History</p>}
      </div>
      {rangeChips}
      <div className="pad-x">
        <div className="segmented" role="tablist" aria-label="Insights sections">
          {(["overview", "strength", "rest"] as InsightsSection[]).map((s) => (
            <button type="button" role="tab" aria-selected={section === s} className={"seg" + (section === s ? " active" : "")} key={s} onClick={() => setSection(s)}>
              {s === "overview" ? "Overview" : s === "strength" ? "Strength" : "Rest and Readings"}
            </button>
          ))}
        </div>
      </div>
      {empty ? (
        <div className="empty-state"><div className="empty-title">Nothing Logged Yet</div><div className="empty-sub">Finish a workout or log a night of sleep and the numbers start here</div></div>
      ) : section === "overview" ? (
        <>
          {headlineCard}
          {ovSheet}
          {musclesCard}
          {sleepCard}
          {cards}
        </>
      ) : section === "strength" ? strength : rest}
      {/* THE RECORDS, AS A SECTION (Dave 2026-10-05, locked: a section-level action lives in the section head, never in a
          card and never in a button row at the foot). Export Data is the head's capsule; All Data is a door row, the same
          row as Exercises and Program on the Health page. */}
      <div className="sh2 sh2-quiet">
        <span className="t">Your Data</span>
        <button type="button" className="see-all pill-action" onClick={() => onExport(period)}>Export Data</button>
      </div>
      <div className="pad-x"><div className="card list-card-ruled h-doors">
        <button type="button" className="h-door" onClick={() => onOpenAllData("all", period)}><span className="h-door-k">All Data</span><div className="chev" /></button>
      </div></div>
      <div className="screen-foot" />
    </>
  );
}
