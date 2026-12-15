import BackPill from "../../shared/BackPill";
import { lineCase, liftTitle, workoutTitle } from "../../shared/casing";
import { monthDay } from "../../money/bills";
import { formatSet } from "../../gym/measures";
import { WEEKDAY_FULL } from "../../gym/pins";
import type { WorkoutData, WorkoutExercise, SetEntry } from "../../gym/types";
import { askedAgainstDone, logFor, shift, weekStart, type Assignment, type Client } from "../doorsModel";
import AskedVsDone from "../AskedVsDone";

// THE COACH'S DOOR, SCREEN 2: ONE CLIENT (Dave's order, 2026-12-14: "current plan, log, progress; plan vs log side by side"). Preview.
//
// Three sections, in the order a coach reads them: the plan (what was prescribed, by whom, since when); this week, each planned day with
// what it asked beside what the log says was done; and progress, read back from the log alone. A day that passed with nothing logged says
// Missed once, in words, and still shows what it asked: no streak, no score, no red. Progress is numbers the client logged, never a verdict.

function weekday(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return WEEKDAY_FULL[(d.getDay() + 6) % 7] ?? "";
}

const working = (e: WorkoutExercise): SetEntry[] => e.sets.filter((s) => !s.warmup && !s.drop && !s.skipped && (s.w ?? 0) > 0);

/** Each weighted lift's newest top set and how far its top weight has moved over the last four weeks of the log. */
function progress(log: WorkoutData[], today: string) {
  const from = shift(today, -28);
  const byLift = new Map<string, { name: string; ex: WorkoutExercise; sets: { date: string; top: SetEntry }[] }>();
  for (const w of [...log].sort((a, b) => a.date.localeCompare(b.date))) {
    if (w.date < from) continue;
    for (const e of w.exercises) {
      const ws = working(e);
      if (!ws.length || !e.unit) continue;
      const top = ws.reduce((a, b) => ((b.w ?? 0) > (a.w ?? 0) ? b : a));
      const key = e.exerciseKey ?? e.name;
      const cur = byLift.get(key) ?? { name: e.name, ex: e, sets: [] };
      cur.sets.push({ date: w.date, top });
      byLift.set(key, cur);
    }
  }
  // A lift that has not moved has nothing to say, so it is not listed (the house rule: a row with nothing to say shows nothing).
  return [...byLift.values()].filter((l) => l.sets.length > 1).map((l) => {
    const first = l.sets[0]!;
    const last = l.sets[l.sets.length - 1]!;
    return { name: l.name, ex: l.ex, top: last.top, by: (last.top.w ?? 0) - (first.top.w ?? 0), since: first.date };
  }).filter((l) => l.by !== 0);
}

export default function ClientPage({ client, plan, log, today, onBack }: {
  client: Client; plan: Assignment | null; log: WorkoutData[]; today: string; onBack: () => void;
}) {
  const from = weekStart(today);
  const to = shift(from, 6);
  const week = (plan?.days ?? []).filter((d) => d.date >= from && d.date <= to);
  const moved = progress(log, today);
  return (
    <div className="screen ruled health-ruled wo-screen">
      <div className="nav-bar">
        <BackPill label="Clients" onClick={onBack} />
        <div className="nav-title truncate">{client.name}</div>
      </div>

      {plan && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Plan</span></div>
          <div className="pad-x list-card"><div className="card list-card-ruled">
            <div className="row">
              <div className="row-grow">
                <div className="conn-name truncate">{plan.programName}</div>
                <div className="facts">
                  <span className="fact">{"By " + plan.by}</span>
                  <span className="fact date">{"Since " + monthDay(plan.sentAt)}</span>
                </div>
              </div>
            </div>
          </div></div>
        </>
      )}

      {week.map((day) => {
        const logged = logFor(day, log);
        const past = day.date < today;
        const missed = past && !logged;
        return (
          <div key={day.date + day.dayId}>
            <div className="sh2 sh2-quiet"><span className="t">{`${weekday(day.date)}, ${workoutTitle(day.dayName)}`}</span></div>
            <div className="pad-x list-card"><div className="card list-card-ruled">
              {missed && (
                <div className="row"><div className="row-grow"><div className="conn-name">Missed</div></div></div>
              )}
              {askedAgainstDone(day, logged).map((r) => (
                <div className="row" key={r.name}><AskedVsDone row={r} showDone={!!logged} /></div>
              ))}
            </div></div>
          </div>
        );
      })}

      {moved.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Progress</span></div>
          <div className="pad-x list-card"><div className="card list-card-ruled">
            {moved.map((m) => (
              <div className="row" key={m.name}>
                <div className="row-grow">
                  <div className="conn-name truncate">{liftTitle(m.name)}</div>
                  <div className="facts">
                    <span className="fact">{lineCase(`${m.by > 0 ? "up" : "down"} ${Math.abs(m.by)} ${m.ex.unit} since ${monthDay(m.since)}`)}</span>
                  </div>
                </div>
                <div className="row-value"><span className="fact">{lineCase(formatSet(m.ex, m.top))}</span></div>
              </div>
            ))}
          </div></div>
        </>
      )}
      <div className="screen-foot" />
    </div>
  );
}
