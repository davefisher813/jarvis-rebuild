import { describe, it, expect, beforeEach } from "vitest";
import { countOf, historyLead, homeLead, homeLifts, weekLead } from "./homeWords";
import { nextDayFor } from "./nextDay";
import { readGymSettings } from "./settings";
import type { Exercise, Program, ProgramDay, SetEntry, Workout } from "./types";

// WHAT TRAINING SAYS BEFORE HE STARTS (24 December 2026, the workout redesign): the next workout by name, each lift with the number the
// page he logs on will open at, and one sentence that promises nothing the bar will not be asked for.
const TODAY = "2026-12-24"; // a Thursday
beforeEach(() => { localStorage.clear(); });
const store = new Map<string, string>();
if (typeof localStorage === "undefined") Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k), clear: () => store.clear() } });

const sets = (w: number, r: number, n = 3): SetEntry[] => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, w, r }));
const ex = (id: string, name: string, s: SetEntry[], more: Partial<Exercise> = {}): Exercise => ({ id, name, kind: "weight_reps", unit: "lb", exerciseKey: "k-" + id, sets: s, ...more });
const did = (id: string, date: string, dayId: string, list: Exercise[]): Workout => ({
  id, data: { programId: "p", dayId, dayName: dayId, date, startedAt: Date.parse(date + "T12:00:00Z"), endedAt: Date.parse(date + "T12:50:00Z"),
    exercises: list.map((e) => ({ exerciseId: e.id, name: e.name, kind: e.kind, unit: e.unit, exerciseKey: e.exerciseKey, plan: e.sets, sets: e.sets })) },
} as Workout);
const at = (day: ProgramDay, history: Workout[]) => ({ dayId: day.id, date: TODAY, history, settings: readGymSettings() });

describe("the lifts on Training", () => {
  it("each line says its sets and the number it opens at", () => {
    const day: ProgramDay = { id: "d", name: "Leg", exercises: [ex("a", "hack squat", sets(540, 5))] };
    expect(homeLifts(day, at(day, []))).toEqual([{ key: "a", pair: false, name: "Hack Squat", facts: ["3 Sets"], right: "540 × 5" }]);
  });
  it("two lifts back to back stand on one line, the weight of each said once when the reps match", () => {
    const pair = (r: number): ProgramDay => ({ id: "d", name: "Leg", exercises: [ex("a", "Leg Curl", sets(130, 12), { groupId: "g" }), ex("b", "Leg Extension", sets(180, r), { groupId: "g" })] });
    const same = homeLifts(pair(12), at(pair(12), []));
    if (same.length === 1) {
      expect(same[0]).toMatchObject({ pair: true, name: "Leg Curl and Leg Extension", facts: ["3 Rounds, Back to Back"], right: "130, 180 × 12" });
      expect(homeLifts(pair(15), at(pair(15), []))[0]!.right).toBe("130 × 12, 180 × 15");
    } else throw new Error("the two were not read as a pair");
  });
});

describe("the sentence", () => {
  const day: ProgramDay = { id: "d", name: "Leg", exercises: [ex("a", "Hack Squat", sets(540, 5)), ex("b", "Leg Curl", sets(130, 12))] };
  it("counts in words and says about how long", () => {
    expect(homeLead(day, at(day, []), { minutes: 52 })).toBe("Two exercises, about 52 minutes.");
    expect(homeLead(day, at(day, []), { minutes: 1 })).toBe("Two exercises, about 1 minute.");
  });
  it("says when a day is planned for later, and never says today", () => {
    expect(homeLead(day, at(day, []), { minutes: 0, when: "Friday" })).toBe("Two exercises. Planned for Friday.");
    expect(homeLead(day, at(day, []), { minutes: 0, when: "today" })).toBe("Two exercises.");
  });
  it("names a lift that goes up only when the page he logs on opens it there", () => {
    const history = [did("w1", "2026-12-10", "d", day.exercises), did("w2", "2026-12-17", "d", day.exercises)];
    const said = homeLead(day, at(day, history), { minutes: 0 });
    const opened = homeLifts(day, at(day, history))[0]!.right;
    expect(said.includes("Hack Squat goes up") || /exercises go up/i.test(said)).toBe(opened !== "540 × 5");
  });
});

describe("the week, and the history", () => {
  const w = (id: string, date: string, dayId: string) => did(id, date, dayId, []);
  it("counts the days trained since Monday, each once", () => {
    const days = ["a", "b", "c"];
    expect(weekLead([], [], TODAY)).toMatch(/first day/);
    expect(weekLead(days, [w("0", "2026-12-20", "a")], TODAY)).toBe("Three days, none trained yet this week.");
    expect(weekLead(days, [w("1", "2026-12-21", "a"), w("2", "2026-12-22", "a")], TODAY)).toBe("One workout done this week, two to go.");
    expect(weekLead(days, days.map((d, i) => w(d, "2026-12-2" + (1 + i), d)), TODAY)).toBe("Every day trained this week.");
  });
  it("never opens a sentence on a digit", () => {
    const many = (n: number, date: string) => Array.from({ length: n }, (_, i) => w("x" + i, date, "a"));
    for (const h of [many(1, "2026-12-03"), many(14, "2026-11-03"), many(40, "2026-12-03"), many(214, "2026-01-03")]) expect(historyLead(h, TODAY)).not.toMatch(/^\d/);
    expect(historyLead(many(11, "2026-12-03"), TODAY)).toBe("Eleven workouts in December so far.");
    expect(historyLead(many(14, "2026-11-03"), TODAY)).toBe("Fourteen workouts logged, none yet this month.");
    expect(countOf(1, "day")).toBe("One day");
  });
});

describe("what comes next, once today is trained", () => {
  const program = (pins: (number[] | undefined)[]): Program => ({ id: "p", data: { name: "P", weeks: [{ id: "w", label: "Week 1", days: pins.map((pinDays, i) => ({ id: "d" + i, name: "Day " + i, exercises: [ex("e" + i, "Lift", sets(100, 5))], ...(pinDays ? { pinDays } : {}) })) }] } } as Program);
  it("a day pinned to today leads until it is done, then the next pin does", () => {
    const p = program([[3], [4]]); // Thursday, Friday
    expect(nextDayFor(p, [], 3, TODAY)).toMatchObject({ day: { id: "d0" }, when: "today" });
    expect(nextDayFor(p, [did("w", TODAY, "d0", [])], 3, TODAY)).toMatchObject({ day: { id: "d1" }, when: "tomorrow" });
  });
  it("the only pinned day comes round again next week, never today", () => {
    const hit = nextDayFor(program([[3]]), [did("w", TODAY, "d0", [])], 3, TODAY);
    expect(hit).toMatchObject({ day: { id: "d0" }, when: "Thu" });
  });
});
