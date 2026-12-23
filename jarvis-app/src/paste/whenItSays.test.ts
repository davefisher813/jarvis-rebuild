import { describe, expect, it } from "vitest";
import { classifyLine, nowFor, withClock } from "./deterministic";

// WHEN A LINE SAYS (22 December 2026, Duet's find). A 3:45 haircut was saved for the middle of the night, a range lost its start, and one
// call to the bank rang every day for good. Each line is pinned by its own words; the day is fixed so the weekdays are.
const WED = "2026-12-23"; // a Wednesday
const read = (line: string, now?: string) => { const { title, date, start, end, reminder, kind, clocks } = classifyLine(line, WED, now ? { now } : {}); return { kind, title, date, start, end, reminder, asks: !!clocks }; };

describe("a time with no AM or PM", () => {
  it.each([
    ["haircut tomorrow at 3:45", "Haircut", "2026-12-24", "15:45"],
    ["dentist next Tuesday at 2:30", "Dentist", "2026-12-29", "14:30"],
    ["dinner Friday 7:30", "Dinner", "2026-12-25", "19:30"],
    ["Zoom w/ Karen Wed 1:30", "Zoom w/ Karen", "2026-12-30", "13:30"],
    ["breakfast with Ana Friday 7:30", "Breakfast with Ana", "2026-12-25", "07:30"],
    ["lunch Friday at 12:30", "Lunch", "2026-12-25", "12:30"],
    ["call Sam tomorrow at 15:30", "Call Sam", "2026-12-24", "15:30"],
    ["flight Friday 06:15", "Flight", "2026-12-25", "06:15"],
    ["dinner Friday at 7", "Dinner", "2026-12-25", "19:00"],
  ])("%s", (line, title, date, start) => {
    expect(read(line)).toMatchObject({ kind: "event", title, date, start, asks: false });
  });

  it("asks when it could be either, with both readings whole", () => {
    const e = classifyLine("gym tomorrow at 6:30", WED);
    expect(e.clocks).toEqual([{ start: "06:30" }, { start: "18:30" }]);
    expect(withClock(e, e.clocks![0])).toMatchObject({ title: "Gym", date: "2026-12-24", start: "06:30" });
    expect(withClock(e, e.clocks![0]).clocks).toBeUndefined();
  });

  it("each reading knows its own day when none was said", () => {
    expect(classifyLine("call mom at 9:15", WED, { now: "12:00" }).clocks).toEqual([{ start: "09:15", date: "2026-12-24" }, { start: "21:15", date: WED }]);
  });

  it("a count is not a clock", () => {
    for (const line of ["practice at 3 fields Friday", "look at 10% off Friday", "invite 6-8 people Friday"]) expect(read(line).start, line).toBeUndefined();
  });
});

describe("a start and an end", () => {
  it.each([
    ["practice 6-8pm Saturday", "18:00", "20:00"],
    ["practice 4:30-6 tomorrow", "16:30", "18:00"],
    ["camp Friday 11-1pm", "11:00", "13:00"],
    ["meeting Friday from 9 to 11am", "09:00", "11:00"],
    ["meeting Friday 3pm to 4:15pm", "15:00", "16:15"],
    ["film Friday 10am-12", "10:00", "12:00"],
  ])("%s", (line, start, end) => {
    expect(read(line)).toMatchObject({ kind: "event", start, end, asks: false });
    expect(read(line).title).not.toMatch(/\d|-|from/i);
  });
});

describe("remind me", () => {
  it("with only a time is once, the next time it comes round", () => {
    expect(read("remind me to call the bank at 3:45", "10:00").reminder).toEqual({ time: "15:45", repeat: { kind: "once" }, startDate: WED });
    expect(read("remind me to call the bank at 3:45", "16:00").reminder).toEqual({ time: "15:45", repeat: { kind: "once" }, startDate: "2026-12-24" });
  });
  it("every Monday is a reminder on Mondays with a whole title", () => {
    expect(read("remind me every Monday at 6:30pm to lift")).toMatchObject({ kind: "task", title: "Lift", reminder: { time: "18:30", days: [1] } });
  });
  it("every day still repeats", () => {
    expect(read("remind me every day at 9pm to take my meds").reminder).toEqual({ time: "21:00" });
  });
});

describe("which day", () => {
  it.each([
    ["call Sam day after tomorrow", "2026-12-25"],
    ["call Sam next Friday", "2027-01-01"],
    ["call Sam this Friday", "2026-12-25"],
    ["call Sam Friday", "2026-12-25"],
    ["call Sam next Monday", "2026-12-28"],
  ])("%s", (line, date) => {
    expect(read(line)).toMatchObject({ title: "Call Sam", date });
  });
  it("a time that has passed today is tomorrow's", () => {
    expect(read("gym 6am", "22:40")).toMatchObject({ kind: "event", title: "Gym", start: "06:00", date: "2026-12-24" });
    expect(read("gym 6am", "05:00").date).toBe(WED);
  });
  it("the clock is only today's", () => {
    expect(nowFor("2026-12-20", new Date(2026, 11, 23, 9, 5))).toEqual({});
    expect(nowFor(WED, new Date(2026, 11, 23, 9, 5))).toEqual({ now: "09:05" });
  });
});
