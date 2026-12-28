// WHAT A CHANGE RUNS INTO, SAID BEFORE HE TAPS (changes.ts, clashesOf). A practice moved for good from a day on is a new series by the time the receipt is
// written, and "Overlaps Practice at 6:30 PM" was said of the very practice that had just been put there.
import { describe, expect, it } from "vitest";
import { addDays, todayISO } from "../../schedule/calendar";
import type { EventItem } from "../../schedule/ScheduleService";
import { clashesOf } from "./changes";

const HOME = "America/New_York", day = addDays(todayISO(), 7), dow = new Date(`${day}T12:00:00`).getDay(), ev = (id: string, title: string, start: string, end: string, more: object = {}): EventItem => ({ id, data: { title, category: "", date: day, start, end, ...more } }) as never;
const series = ev("old", "Practice", "17:00", "18:00", { recurrence: "weekly", days: [dow], until: addDays(day, -1), date: addDays(day, -14) }), moved = ev("new", "Practice", "18:30", "19:30", { recurrence: "weekly", days: [dow] });
const move = { kind: "move_event", id: "old", was: { title: "Practice", date: day, start: "17:00", end: "18:00" }, to: { date: day, start: "18:30", end: "19:30" }, scope: "all" };

describe("a series that was moved", () => {
  it("does not run into itself", () => { expect(clashesOf(move, [series, moved], HOME)).toEqual([]); });
  it("still says what else is there", () => { expect(clashesOf(move, [series, moved, ev("d", "Dinner", "19:00", "20:00")], HOME)[0]).toMatch(/^Overlaps Dinner/); });
  it("and one by the same name at another hour is another thing", () => { expect(clashesOf(move, [series, moved, ev("p", "Practice", "19:00", "20:00")], HOME)[0]).toMatch(/^Overlaps Practice/); });
});
