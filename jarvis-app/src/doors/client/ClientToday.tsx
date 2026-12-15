import PageHeader from "../../shared/PageHeader";
import { pressable } from "../../shared/pressable";
import { BarbellGlyph, MoonGlyph } from "../../shared/glyphs";
import { lineCase, workoutTitle } from "../../shared/casing";
import { monthDay } from "../../money/bills";
import { WEEKDAY_FULL } from "../../gym/pins";
import type { WorkoutData } from "../../gym/types";
import { logFor, shift, weekStart, type Assignment, type PlannedDay } from "../doorsModel";

// THE CLIENT'S DOOR, SCREEN 7: TODAY (Dave's order, 2026-12-14: "today's workout waiting; a rest day shown as a rest day"). Preview.
//
// The client's Today is built from the same pieces as Dave's own Health page (the Ready to Train card, its one red Start, the house rows):
// one module, two doors. What differs is who the plan is from, which the card's head says in words. The week under it is the plan's days
// with what the log says about each: Done in the colour code's green, Today in amber, a day ahead its weekday, a day that passed with
// nothing logged "Missed", once, in the row's one grey. No streak, no score, no red.

const CHEV = <div className="chev" />;

function weekday(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return WEEKDAY_FULL[(d.getDay() + 6) % 7] ?? "";
}

export default function ClientToday({ plan, log, today, fresh = false, onStart, onOpenDay }: {
  plan: Assignment | null; log: WorkoutData[]; today: string;
  /** The plan arrived since the last visit: the card's head says it is new, and who it is from. */
  fresh?: boolean;
  onStart: (day: PlannedDay) => void;
  onOpenDay: (day: PlannedDay) => void;
}) {
  const from = weekStart(today);
  const to = shift(from, 6);
  const week = (plan?.days ?? []).filter((d) => d.date >= from && d.date <= to);
  const todays = week.find((d) => d.date === today);
  const doneToday = todays ? logFor(todays, log) : undefined;
  const next = (plan?.days ?? []).find((d) => d.date > today);
  return (
    <div className="screen ruled health-ruled wo-screen">
      <PageHeader title="Today" hero={<div className="rem-hero"><div className="eyebrow">{`${weekday(today)}, ${monthDay(today)}`}</div><div className="pagehead-title">Today</div></div>} />
      <div className="pad-x h-hero-wrap"><div className="card list-card-ruled h-hero-card">
        <div className="h-hero-head">
          <span className="h-eyebrow">{!plan ? "Your Plan" : fresh ? "New Plan from " + plan.by : doneToday ? "Done Today" : todays ? "From " + plan.by : "Rest Day"}</span>
        </div>
        {!plan ? (
          <div className="h-hero h-hero-static">
            <div className="h-hero-b"><div className="h-hero-t">No Plan Yet</div></div>
          </div>
        ) : doneToday && todays ? (
          <div className="h-hero" {...pressable(() => onOpenDay(todays))}>
            <span className="h-hero-ico"><BarbellGlyph /></span>
            <div className="h-hero-b">
              <div className="h-hero-t">{workoutTitle(todays.dayName)}</div>
              <div className="facts h-hero-facts">
                <span className="fact st lime">Done</span>
                <span className="fact">{lineCase(`${Math.round((doneToday.endedAt - doneToday.startedAt) / 60_000)} min`)}</span>
              </div>
            </div>
            {CHEV}
          </div>
        ) : todays ? (
          <div className="h-hero-cta">
            <button type="button" className="btn btn-primary btn-launch btn-lg btn-block h-hero-go" onClick={() => onStart(todays)}>
              <span className="h-hero-go-t">{`Start ${workoutTitle(todays.dayName)}`}</span>
              <span className="facts">
                <span className="fact">{fresh ? plan.programName : "Today"}</span>
                <span className="fact">{lineCase(`${todays.exercises.length} ${todays.exercises.length === 1 ? "exercise" : "exercises"}`)}</span>
              </span>
            </button>
          </div>
        ) : (
          <div className="h-hero h-hero-static">
            <span className="h-hero-ico"><MoonGlyph /></span>
            <div className="h-hero-b">
              <div className="h-hero-t">Rest Day</div>
              {next && <div className="facts h-hero-facts"><span className="fact">{`Next: ${workoutTitle(next.dayName)}, ${weekday(next.date)}`}</span></div>}
            </div>
          </div>
        )}
      </div></div>

      {week.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">This Week</span></div>
          <div className="pad-x list-card"><div className="card list-card-ruled">
            {week.map((d) => {
              const logged = logFor(d, log);
              const state = logged ? "done" : d.date === today ? "today" : d.date < today ? "missed" : "ahead";
              return (
                <div className="row" key={d.date + d.dayId} {...pressable(() => onOpenDay(d))}>
                  <div className="row-grow">
                    <div className="conn-name truncate">{workoutTitle(d.dayName)}</div>
                    <div className="facts">
                      <span className={"fact" + (state === "today" ? " warn" : " date")}>{state === "today" ? "Today" : weekday(d.date)}</span>
                      {state === "done" && <span className="fact st lime">Done</span>}
                      {state === "missed" && <span className="fact">Missed</span>}
                    </div>
                  </div>
                  {CHEV}
                </div>
              );
            })}
          </div></div>
        </>
      )}
      <div className="screen-foot" />
    </div>
  );
}
