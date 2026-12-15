import type { WorkoutData, Exercise } from "../gym/types";
import type { Assignment, Client, PlannedDay } from "../doors/doorsModel";
import { shift, weekStart } from "../doors/doorsModel";
import { LOWER, UPPER } from "./catalogSeed";

// THE CATALOG'S PEOPLE (bench only, never shipped). Invented clients for the coach's and the client's door, each with a plan (prescribed, by
// whom) and a log (what happened), built as two objects the way doors/model.ts keeps them. Everything is relative to the clock the catalog
// pins (tools/catalog/render.mjs), so a render is the same picture every time it is taken.

export const COACH = "Coach Dave";

const withWeight = (e: Exercise, w: number): Exercise => ({ ...e, sets: e.sets.map((s) => (s.w != null ? { ...s, w } : s)) });

/** A plan's days for the week holding `today`, by weekday (Mon=0), alternating the block's two days. */
function planWeek(today: string, dows: number[], weeksBack = 3): PlannedDay[] {
  const out: PlannedDay[] = [];
  for (let wk = weeksBack; wk >= 0; wk--) {
    const mon = shift(weekStart(today), -7 * wk);
    dows.forEach((dow, i) => {
      const day = i % 2 === 0 ? LOWER : UPPER;
      out.push({ date: shift(mon, dow), dayId: day.id, dayName: day.name, exercises: day.exercises.map((e, ei) => (ei === 0 ? withWeight(e, day === LOWER ? 230 : 185) : e)) });
    });
  }
  return out;
}

function logged(day: PlannedDay, squat: number, opts: { skip?: number } = {}): WorkoutData {
  const at = new Date(day.date + "T17:30:00").getTime();
  return {
    programId: "client-plan", dayId: day.dayId, dayName: day.dayName, date: day.date, startedAt: at, endedAt: at + 56 * 60_000,
    exercises: day.exercises.map((e, i) => ({
      exerciseId: e.id, name: e.name, kind: e.kind, unit: e.unit, exerciseKey: e.exerciseKey, equipment: e.equipment, plan: e.sets,
      skipped: opts.skip === i || undefined,
      sets: opts.skip === i ? [] : e.sets.map((s, si) => ({
        id: `${day.date}-${i}-${si}`, state: "reported" as const, at: at + (i * 4 + si) * 180_000,
        ...(s.w != null ? { w: i === 0 && day.dayId === LOWER.id ? squat : s.w } : {}), ...(s.r != null ? { r: i === 1 && si === 2 ? s.r - 1 : s.r } : {}),
      })),
    })),
  };
}

export interface Person { client: Client; plan: Assignment | null; log: WorkoutData[] }

/** The roster on `today`. `missed` adds the client with a planned day that passed unlogged. */
export function roster(today: string, opts: { missed?: boolean } = {}): Person[] {
  const mon = weekStart(today);
  const sent = shift(mon, -21);
  const plan = (id: string, clientId: string, dows: number[]): Assignment => ({ id, clientId, programName: "Strength Block", by: COACH, sentAt: sent, days: planWeek(today, dows) });
  // Maya: four days a week, three behind her, today's still to do; her squat has climbed 10 lb in two weeks.
  const maya = plan("a-maya", "c-maya", [0, 1, 3, 4]);
  const mayaLog = maya.days.filter((d) => d.date < today).map((d) => logged(d, d.date >= mon ? 230 : d.date >= shift(mon, -7) ? 225 : 220));
  // Jordan: three days, all done.
  const jordan = plan("a-jordan", "c-jordan", [0, 2, 3]);
  const jordanLog = jordan.days.filter((d) => d.date <= today).map((d) => logged(d, 205));
  // Sam: three days; Wednesday passed with nothing logged.
  const sam = plan("a-sam", "c-sam", [0, 2, 4]);
  const samLog = sam.days.filter((d) => d.date < today && d.date !== shift(mon, 2)).map((d) => logged(d, 185));
  const people: Person[] = [
    { client: { id: "c-maya", name: "Maya Chen", sharedAt: sent }, plan: maya, log: mayaLog },
    { client: { id: "c-jordan", name: "Jordan Reyes", sharedAt: sent }, plan: jordan, log: jordanLog },
    ...(opts.missed ? [{ client: { id: "c-sam", name: "Sam Okafor", sharedAt: sent }, plan: sam, log: samLog }] : []),
    { client: { id: "c-priya", name: "Priya Nair", sharedAt: shift(today, -1) }, plan: null, log: [] },
  ];
  return people;
}

/** Priya's first plan, starting today: what Assign sends and what lands on her Today. */
export function firstPlan(today: string): Assignment {
  const days: PlannedDay[] = [0, 3, 7, 10].map((n, i) => {
    const day = i % 2 === 0 ? LOWER : UPPER;
    return { date: shift(today, n), dayId: day.id, dayName: day.name, exercises: day.exercises };
  });
  return { id: "a-priya", clientId: "c-priya", programName: "Strength Block", by: COACH, sentAt: today, days };
}

export { logged as loggedDay };
