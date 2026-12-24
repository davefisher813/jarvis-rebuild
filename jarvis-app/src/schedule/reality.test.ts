// 10/10 ITEM 20 (Astra): "Move a training session across a commute, a recurring meeting and a daylight-saving boundary. Flag the true
// conflict." The dates here are fixed on purpose: they are the nights the clocks change in 2026 (8 March in New York, 29 March in
// London), handed to pure functions with the zone named. Nothing below reads today's date.
import { describe, it, expect } from "vitest";
import { clashWords, instantOf, repairFor, spanOf, trueClashes } from "./reality";
import { dayItemsFor, findConflicts, hhmmToMin } from "./conflicts";
import type { EventData, EventItem } from "./types";

const NY = "America/New_York";
const ev = (id: string, title: string, date: string, start: string, end: string, more: Partial<EventData> = {}): EventItem =>
  ({ id, rev: "1", data: { title, date, start, end, category: "", ...more } } as unknown as EventItem);
const TRAINING = ev("t", "Training", "2026-03-06", "17:00", "18:00").data;
/** What the older wall-clock check says about the same move. */
const wallSays = (events: EventItem[], to: { date: string; start: string; end: string }) =>
  findConflicts(dayItemsFor(events, to.date), { start: hhmmToMin(to.start), end: hhmmToMin(to.end), ignoreId: "t" }).map((c) => c.item.title);

describe("the true conflict", () => {
  it("across a commute: the hour is free on the clock and he would be driving", () => {
    const events = [ev("d", "Dentist", "2026-03-07", "11:00", "12:00", { location: "Main St", travelMin: 25, bufferMin: 5 })];
    const to = { date: "2026-03-07", start: "10:00", end: "11:00" };
    expect(wallSays(events, to)).toEqual([]);
    const c = trueClashes(events, TRAINING, to, NY, "t");
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ why: "toThem", minutes: 30 });
    expect(clashWords(c[0]!)).toBe("Runs Into the 30 Min Drive to Dentist");
    // An hour earlier there is room to leave on time.
    expect(trueClashes(events, TRAINING, { date: "2026-03-07", start: "09:30", end: "10:30" }, NY, "t")).toEqual([]);
  });

  it("the drive to the thing being moved counts too", () => {
    const gym = { ...TRAINING, location: "Gym", travelMin: 20 };
    const events = [ev("m", "Board Call", "2026-03-07", "09:00", "10:00")];
    const c = trueClashes(events, gym, { date: "2026-03-07", start: "10:10", end: "11:10" }, NY, "t");
    expect(c.map(clashWords)).toEqual(["No Time to Get There After Board Call"]);
  });

  it("across a recurring meeting: the one that is on that day only because it repeats", () => {
    const events = [ev("s", "Staff Meeting", "2026-01-05", "09:00", "10:00", { recurrence: "weekly" })];
    const c = trueClashes(events, TRAINING, { date: "2026-03-09", start: "09:30", end: "10:30" }, NY, "t");
    expect(c.map(clashWords)).toEqual(["Overlaps Staff Meeting at 9:00 AM"]);
    expect(c[0]!.with.repeats).toBe(true);
    expect(c[0]!.minutes).toBe(30);
    // The day before, it is not on.
    expect(trueClashes(events, TRAINING, { date: "2026-03-08", start: "09:30", end: "10:30" }, NY, "t")).toEqual([]);
    // A day the series skips is free.
    const skipped = [ev("s", "Staff Meeting", "2026-01-05", "09:00", "10:00", { recurrence: "weekly", exdates: ["2026-03-09"] })];
    expect(trueClashes(skipped, TRAINING, { date: "2026-03-09", start: "09:30", end: "10:30" }, NY, "t")).toEqual([]);
  });

  it("across a daylight-saving boundary: a series on London's clock is an hour later on his for three weeks", () => {
    // Written in January as 9:00 AM his time, which is 2:00 PM in London. New York's clocks go forward on 8 March and London's on 29 March.
    const call = ev("l", "London Call", "2026-01-07", "09:00", "10:00", { recurrence: "weekly", zone: "Europe/London" });
    expect(spanOf("l", call.data, "2026-03-04", NY)).toMatchObject({ clock: "09:00", shifted: false });
    expect(spanOf("l", call.data, "2026-03-11", NY)).toMatchObject({ clock: "10:00", shifted: true });
    expect(spanOf("l", call.data, "2026-04-01", NY)).toMatchObject({ clock: "09:00", shifted: false });

    const at10 = { date: "2026-03-11", start: "10:00", end: "11:00" }, at9 = { date: "2026-03-11", start: "09:00", end: "10:00" };
    // The clock on the series says 9 to 10, so the older check clears 10 and flags 9. Both are wrong that week.
    expect(wallSays([call], at10)).toEqual([]);
    expect(wallSays([call], at9)).toEqual(["London Call"]);
    expect(trueClashes([call], TRAINING, at10, NY, "t").map(clashWords)).toEqual(["Overlaps London Call at 10:00 AM That Day"]);
    expect(trueClashes([call], TRAINING, at9, NY, "t")).toEqual([]);
    // A week before the change, 9 is the conflict.
    expect(trueClashes([call], TRAINING, { date: "2026-03-04", start: "09:00", end: "10:00" }, NY, "t").map(clashWords)).toEqual(["Overlaps London Call at 9:00 AM"]);
  });

  it("the night the clocks go forward: the hour that is skipped is the hour after it", () => {
    expect(instantOf("2026-03-08", "02:30", NY)).toBe(instantOf("2026-03-08", "03:30", NY));
    const events = [ev("n", "Night Shift Call", "2026-03-08", "03:30", "04:00")];
    const to = { date: "2026-03-08", start: "02:30", end: "03:00" };
    expect(wallSays(events, to)).toEqual([]);
    expect(trueClashes(events, TRAINING, to, NY, "t").map(clashWords)).toEqual(["Overlaps Night Shift Call at 3:30 AM"]);
    // His own events with no zone keep their clock across the change: 9 AM is 9 AM on both sides.
    const daily = ev("b", "Breakfast", "2026-03-01", "09:00", "09:30", { recurrence: "daily" });
    expect(spanOf("b", daily.data, "2026-03-07", NY)!.clock).toBe("09:00");
    expect(spanOf("b", daily.data, "2026-03-08", NY)!.clock).toBe("09:00");
    expect(spanOf("b", daily.data, "2026-03-08", NY)!.start - spanOf("b", daily.data, "2026-03-07", NY)!.start).toBe(23 * 3_600_000);
  });

  it("the event being moved never collides with itself, and a zone this phone does not know changes nothing", () => {
    const self = ev("t", "Training", "2026-03-07", "10:00", "11:00");
    expect(trueClashes([self], TRAINING, { date: "2026-03-07", start: "10:30", end: "11:30" }, NY, "t")).toEqual([]);
    const odd = ev("o", "Odd", "2026-01-07", "09:00", "10:00", { recurrence: "weekly", zone: "Mars/Olympus" });
    expect(spanOf("o", odd.data, "2026-03-11", NY)).toMatchObject({ clock: "09:00", shifted: false });
  });
});

describe("one repair, with what it costs", () => {
  it("the first start later that day that collides with nothing, drives included", () => {
    const events = [ev("d", "Dentist", "2026-03-07", "11:00", "12:00", { location: "Main St", travelMin: 30 }), ev("x", "Lunch", "2026-03-07", "12:00", "12:45")];
    const r = repairFor(events, TRAINING, { date: "2026-03-07", start: "10:00", end: "11:00" }, NY, "t");
    expect(r).toEqual({ slot: { date: "2026-03-07", start: "12:45", end: "13:45" }, costs: ["165 Min Later", "Ends 1:45 PM"] });
  });
  it("says when he would have to leave, when the thing being moved has a drive", () => {
    const gym = { ...TRAINING, location: "Gym", travelMin: 20 };
    const events = [ev("m", "Board Call", "2026-03-07", "09:00", "10:00")];
    const r = repairFor(events, gym, { date: "2026-03-07", start: "09:30", end: "10:30" }, NY, "t");
    expect(r).toEqual({ slot: { date: "2026-03-07", start: "10:30", end: "11:30" }, costs: ["60 Min Later", "Ends 11:30 AM", "Leave by 10:10 AM"] });
  });
  it("offers nothing when the day has no room", () => {
    const events = [ev("a", "All Day Clinic", "2026-03-07", "08:00", "22:00")];
    expect(repairFor(events, TRAINING, { date: "2026-03-07", start: "10:00", end: "11:00" }, NY, "t")).toBeNull();
  });
});
