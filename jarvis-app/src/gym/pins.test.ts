import { describe, it, expect } from "vitest";
import { pinLabel, nextPinnedDay, WEEKDAY_ABBR, missedDays } from "./pins";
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
  it("uses a logged week across Monday, skips trained days and stops at the end of the block", () => {
    const second = { id: "two", label: "Week 2", days: [day("d2", [1, 3])] };
    const block = { ...program, data: { ...program.data, weeks: [...program.data.weeks, second] } };
    const dates = (logs: ReturnType<typeof done>[]) => missedDays(block, logs, week, week[6]!).map(m => m.date);
    expect(dates([done("2026-12-13")])).toEqual([week[1], week[3]]);
    expect(dates([done("2026-12-07"), done(week[1]!, "other")])).toEqual([week[3]]);
    expect(dates([done("2026-12-06")])).toEqual([]);
    expect(dates([done("2026-12-07"), done(week[0]!)])).toEqual([week[2]]);
    second.days = [day("d1", [1])];
    expect(dates([done("2026-12-07")])).toEqual([]);
  });
});
