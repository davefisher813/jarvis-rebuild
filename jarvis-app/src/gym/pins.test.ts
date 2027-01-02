import { describe, it, expect } from "vitest";
import { pinLabel, nextPinnedDay, WEEKDAY_ABBR, missedDays, programWeekNow, todayDow } from "./pins";
import type { ProgramDay } from "./types";

const day = (id: string, pinDays?: number[]): ProgramDay =>
  ({ id, name: id, exercises: [{ id: id + "e", name: "X", kind: "weight_reps", sets: [{ id: "s" }] }], ...(pinDays ? { pinDays } : {}) });

// PINS, D4 (approved 2026-08-31). Mon=0..Sun=6, the module's own convention.
describe("pinLabel", () => {
  it("speaks the days in week order, however they were stored", () => {
    expect(pinLabel([4, 1])).toBe("Tue, Fri");
    expect(pinLabel([0])).toBe("Mon");
    expect(pinLabel([])).toBe("");
    expect(pinLabel(undefined)).toBe("");
  });
});

describe("nextPinnedDay", () => {
  it("today's pin wins outright", () => {
    const days = [day("a", [0]), day("b", [2])]; // Mon, Wed
    expect(nextPinnedDay(days, 2)).toMatchObject({ day: { id: "b" }, inDays: 0 });
  });

  it("otherwise the soonest upcoming pin, wrapping the week", () => {
    const days = [day("a", [0]), day("b", [4])]; // Mon, Fri
    // On Saturday (5): Monday is 2 days out, Friday is 6.
    expect(nextPinnedDay(days, 5)).toMatchObject({ day: { id: "a" }, inDays: 2 });
  });

  it("a tie goes to the earlier day in the program, the athlete's own order", () => {
    const days = [day("a", [3]), day("b", [3])];
    expect(nextPinnedDay(days, 1)!.day.id).toBe("a");
  });

  it("null when nothing is pinned: rotation keeps its job", () => {
    expect(nextPinnedDay([day("a"), day("b")], 2)).toBeNull();
  });

  it("an empty day is never offered, pinned or not", () => {
    const empty: ProgramDay = { id: "e", name: "Leg Day", exercises: [], pinDays: [2] };
    const days = [empty, day("b", [4])];
    expect(nextPinnedDay(days, 2)!.day.id).toBe("b");
  });

  it("pinnedTo finds the day trained on a given weekday", async () => {
    const { pinnedTo } = await import("./pins");
    const days = [day("a", [0, 3]), day("b", [4])];
    expect(pinnedTo(days, 3)!.id).toBe("a");
    expect(pinnedTo(days, 6)).toBeNull();
  });
});

describe("WEEKDAY_ABBR", () => {
  it("is Mon-first, matching the week dots", () => {
    expect(WEEKDAY_ABBR[0]).toBe("Mon");
    expect(WEEKDAY_ABBR[6]).toBe("Sun");
  });
});

// M090, "Missed, plain secondary text" (Dave, 18 December 2026).
describe("missedDays", () => {
  const program = { id: "p", data: { name: "P", weeks: [{ id: "w", label: "Week 1", days: [{ id: "d1", name: "Push", pinDays: [0, 2], exercises: [{ id: "e", name: "Bench", kind: "weight_reps" as const, sets: [] }] }] }] } };
  const done = (date: string, programId = "p") => ({ id: date, data: { programId, dayId: "d1", dayName: "Push", date, startedAt: 0, endedAt: 0, exercises: [] } });
  // Monday 14 to Sunday 20 December 2026.
  const week = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"];
  it("is a pinned day that passed with no workout, never today, never before the program was used", () => {
    expect(missedDays(program, [done("2026-12-07")], week, "2026-12-20").map((m) => m.date)).toEqual(["2026-12-14", "2026-12-16"]);
    expect(missedDays(program, [done("2026-12-14")], week, "2026-12-16")).toEqual([]);
    expect(missedDays(program, [done("2026-12-07"), done("2026-12-16", "other")], week, "2026-12-20").map((m) => m.date)).toEqual(["2026-12-14"]);
    expect(missedDays(program, [], week, "2026-12-20")).toEqual([]);
    expect(missedDays(null, [], week, "2026-12-20")).toEqual([]);
  });
});

// M090 on a plan of several weeks (29 December 2026). Every date is built from the clock: the Wednesday of the week it is run in is "today",
// so Monday and Tuesday are always this calendar week's earlier days.
describe("missedDays on a program of several weeks", () => {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  const mon = new Date(noon); mon.setDate(mon.getDate() - todayDow(mon));
  /** A day of this calendar week (0 = Monday), or of a week before it (`weeksBack`). */
  const at = (dow: number, weeksBack = 0) => { const d = new Date(mon); d.setDate(d.getDate() + dow - 7 * weeksBack); return iso(d); };
  const today = at(2); // Wednesday
  const lastSeven = [at(3, 1), at(4, 1), at(5, 1), at(6, 1), at(0), at(1), at(2)];
  const ex = [{ id: "e", name: "Bench", kind: "weight_reps" as const, sets: [] }];
  const pday = (id: string, name: string, pinDays?: number[]) => ({ id, name, exercises: ex, ...(pinDays ? { pinDays } : {}) });
  const three = { id: "p", data: { name: "Block", weeks: [
    { id: "w1", label: "Week 1", days: [pday("a1", "Push One", [0]), pday("b1", "Pull One", [1]), pday("c1", "Legs One", [3])] },
    { id: "w2", label: "Week 2", days: [pday("a2", "Push Two", [0]), pday("b2", "Pull Two", [1]), pday("c2", "Legs Two", [3])] },
    { id: "w3", label: "Week 3", days: [pday("a3", "Push Three", [0]), pday("b3", "Pull Three", [1]), pday("c3", "Legs Three", [3])] },
  ] } };
  const done = (date: string, dayId: string, programId = "p") => ({ id: date + dayId, data: { programId, dayId, dayName: dayId, date, startedAt: 0, endedAt: 0, exercises: [] } });

  it("the week today is: the newest workout's week while it is this calendar week", () => {
    expect(programWeekNow(three, [done(at(0, 1), "a1"), done(at(0), "a2")], today)).toBe(1);
    expect(programWeekNow(three, [done(at(0), "a1")], today)).toBe(0);
  });

  it("the week rolls over with the calendar: last trained in an earlier week, today is the week after it", () => {
    expect(programWeekNow(three, [done(at(3, 1), "c1")], today)).toBe(1);
    expect(programWeekNow(three, [done(at(3, 1), "c2")], today)).toBe(2);
    // After the last week the first comes round again.
    expect(programWeekNow(three, [done(at(3, 1), "c3")], today)).toBe(0);
    // A calendar week with nothing in it does not move the plan on by itself: he picks up at the next week.
    expect(programWeekNow(three, [done(at(3, 3), "c1")], today)).toBe(1);
  });

  it("no week is claimed for a program he has never trained from, or whose logged day is gone", () => {
    expect(programWeekNow(three, [], today)).toBeNull();
    expect(programWeekNow(three, [done(at(0), "x", "other")], today)).toBeNull();
    expect(programWeekNow(three, [done(at(0), "removed-day")], today)).toBeNull();
    expect(programWeekNow(null, [], today)).toBeNull();
  });

  it("Missed is a day of the current program week, pinned earlier in this calendar week, with no workout that day", () => {
    // Trained Thursday of last week from week 1, nothing yet this week: this is week 2, and Monday and Tuesday of it passed.
    const m = missedDays(three, [done(at(3, 1), "c1")], lastSeven, today);
    expect(m.map((x) => [x.date, x.day.name])).toEqual([[at(0), "Push Two"], [at(1), "Pull Two"]]);
  });

  it("a day he trained on is not missed, whichever workout it was, and today never is", () => {
    const m = missedDays(three, [done(at(3, 1), "c1"), done(at(0), "a2")], lastSeven, today);
    expect(m.map((x) => [x.date, x.day.name])).toEqual([[at(1), "Pull Two"]]);
    expect(missedDays(three, [done(at(3, 1), "c1"), done(at(0), "a2"), done(at(1), "b2")], lastSeven, today)).toEqual([]);
    // Wednesday's own pin is today: not missed until the day is over.
    const wed = { id: "p", data: { name: "Block", weeks: [{ id: "w1", label: "Week 1", days: [pday("a1", "Push One", [2])] }, { id: "w2", label: "Week 2", days: [pday("a2", "Push Two", [2])] }] } };
    expect(missedDays(wed, [done(at(2, 1), "a1")], lastSeven, today)).toEqual([]);
  });

  it("says nothing about an earlier calendar week: which program week that was is not known", () => {
    // Last trained Thursday a fortnight ago. Last week's days are in the seven handed in and are left alone.
    const m = missedDays(three, [done(at(3, 2), "c1")], lastSeven, today);
    expect(m.every((x) => x.date >= at(0))).toBe(true);
    expect(m.map((x) => x.day.name)).toEqual(["Push Two", "Pull Two"]);
  });

  it("nothing is missed in a program he has not started, and a program with no pins never has a missed day", () => {
    expect(missedDays(three, [], lastSeven, today)).toEqual([]);
    const loose = { id: "p", data: { name: "Loose", weeks: [{ id: "w1", label: "Week 1", days: [pday("a1", "Push One"), pday("b1", "Pull One")] }, { id: "w2", label: "Week 2", days: [pday("a2", "Push Two")] }] } };
    expect(missedDays(loose, [done(at(3, 1), "a1")], lastSeven, today)).toEqual([]);
    const looseOne = { id: "p", data: { name: "Loose", weeks: [{ id: "w1", label: "Week 1", days: [pday("a1", "Push One")] }] } };
    expect(missedDays(looseOne, [done(at(3, 2), "a1")], lastSeven, today)).toEqual([]);
  });

  it("a one-week program is read as it always was, last week's days included", () => {
    const one = { id: "p", data: { name: "One", weeks: [{ id: "w", label: "Week 1", days: [pday("d1", "Push", [0, 3])] }] } };
    expect(programWeekNow(one, [], today)).toBe(0);
    // Used a fortnight ago: last Thursday and this Monday both passed with nothing.
    expect(missedDays(one, [done(at(0, 2), "d1")], lastSeven, today).map((x) => x.date)).toEqual([at(3, 1), at(0)]);
    expect(missedDays(one, [done(at(0, 2), "d1"), done(at(3, 1), "d1")], lastSeven, today).map((x) => x.date)).toEqual([at(0)]);
    expect(missedDays(one, [], lastSeven, today)).toEqual([]);
  });
});
