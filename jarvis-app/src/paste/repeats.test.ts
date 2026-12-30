import { describe, it, expect } from "vitest";
import { parsePaste, type CaptureContext } from "./deterministic";
import { clocksOf, firstDay, matchDue, matchRepeat, matchStretch, matchUntil, reminderRule } from "./when";

// HOW OFTEN, BY WHEN, AND FOR HOW LONG (Dave, 26 December 2026: "add, move, cancel, and ask about events, any wording, one-time and repeating, with
// times worked out in code"). A repeat the calendar had no shape for used to be asked about; one it half had was saved as every week. Each line here
// is what a person means by it. The day is fixed, because "next week" is only a day once today is known: 26 December 2026 was a Saturday.
const TODAY = "2026-12-26", NOW = "17:45";
const read = (line: string, ctx: CaptureContext = {}) => parsePaste(line, TODAY, { now: NOW, morning: "08:00", ...ctx });
const one = (line: string) => { const r = read(line); expect(r.confident, line).toBe(true); expect(r.entities.length, line).toBe(1); return r.entities[0]!; };

describe("how often", () => {
  it("counts days, weeks, months and years, and never makes one into another", () => {
    const says: [string, Record<string, unknown>][] = [
      ["every day", { recurrence: "daily" }],
      ["every other day", { recurrence: "daily", interval: 2 }],
      ["every 3 days", { recurrence: "daily", interval: 3 }],
      ["every other week", { recurrence: "weekly", interval: 2 }],
      ["every 6 weeks", { recurrence: "weekly", interval: 6 }],
      ["every month", { recurrence: "monthly" }],
      ["every 3 months", { recurrence: "monthly", interval: 3 }],
      ["every year", { recurrence: "monthly", interval: 12 }],
      ["every weekday", { recurrence: "weekdays" }],
      ["every other tuesday", { recurrence: "weekly", days: [2], interval: 2 }],
      ["the third tuesday of every month", { recurrence: "monthly", days: [2], nth: [3] }],
      ["the first monday of every month", { recurrence: "monthly", days: [1], nth: [1] }],
      ["the last friday of the month", { recurrence: "monthly", days: [5], nth: [-1] }],
      ["on the 1st of every month", { recurrence: "monthly", dates: [1] }],
    ];
    for (const [line, want] of says) expect(matchRepeat(line), line).toMatchObject(want);
  });
  it("is one event with that repeat, starting on the first day it lands", () => {
    expect(one("Practice every other day at 5")).toMatchObject({ kind: "event", title: "Practice", recurrence: "daily", interval: 2, start: "17:00" });
    expect(one("Board meeting the first Monday of every month at 9am")).toMatchObject({ kind: "event", title: "Board Meeting", recurrence: "monthly", nth: [1], date: "2027-01-04", start: "09:00" });
    expect(one("Practice the third Tuesday of every month at 5")).toMatchObject({ kind: "event", title: "Practice", recurrence: "monthly", nth: [3], date: "2027-01-19", start: "17:00" });
    expect(one("Practice every other Tuesday at 5")).toMatchObject({ kind: "event", recurrence: "weekly", interval: 2, date: "2026-12-29" });
  });
  it("every third Tuesday may be the third one of the month or every three weeks, so it is asked", () => {
    expect(read("Practice every third Tuesday at 5").confident).toBe(false);
  });
  it("a reminder holds the same rule", () => {
    expect(reminderRule({ recurrence: "monthly", days: [1], nth: [1] })).toMatchObject({ kind: "monthly", nth: [1], day: 1 });
    expect(reminderRule({ recurrence: "daily", interval: 3 })).toEqual({ kind: "everyNDays", n: 3 });
    expect(reminderRule({ recurrence: "weekly", interval: 2 })).toEqual({ kind: "everyNDays", n: 14 });
    expect(reminderRule({ recurrence: "monthly", interval: 12 })).toMatchObject({ kind: "monthly", n: 12 });
  });
  it("twice a day is two clocks, every two hours is his waking day, and a dose every eight hours is three of them", () => {
    expect(clocksOf({ times: 2 })).toEqual(["08:00", "20:00"]);
    expect(clocksOf({ hours: 2 })).toEqual(["08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00"]);
    expect(clocksOf({ hours: 8 })).toEqual(["00:00", "08:00", "16:00"]);
    expect(clocksOf({ parts: ["morning", "night"] })).toEqual(["08:00", "20:00"]);
  });
  it("the first day is the first one that fits, today included", () => {
    expect(firstDay({ recurrence: "weekly", days: [6], text: "" }, TODAY)).toBe(TODAY);
    expect(firstDay({ recurrence: "monthly", dates: [31], text: "" }, "2027-02-02")).toBe("2027-02-28");
  });
  it("on Tuesday, every Tuesday includes today even when a bare Tuesday means next week", () => {
    const tuesday = "2026-12-29";
    const task = (when: string) => parsePaste(`take out the trash ${when}`, tuesday, { now: NOW }).entities[0];
    expect(task("every Tuesday")).toMatchObject({ kind: "task", title: "Take Out the Trash", date: tuesday, recurrence: "weekly" });
    expect(task("Tuesday")).toMatchObject({ kind: "task", title: "Take Out the Trash", date: "2027-01-05" });
    expect(task("Tuesday")?.recurrence).toBeUndefined();
  });
});

describe("until when", () => {
  it("a day, a count and the end of a month", () => {
    expect(matchUntil("practice every monday until march 1", TODAY)?.iso).toBe("2027-03-01");
    expect(matchUntil("practice every monday through the end of january", TODAY)?.iso).toBe("2027-01-31");
    const six = matchUntil("practice every monday for 6 weeks", TODAY);
    expect(six).not.toBeNull();
  });
  it("six weeks of Mondays is six Mondays", () => {
    const e = one("Practice every Monday at 5 for 6 weeks");
    expect(e).toMatchObject({ recurrence: "weekly", date: "2026-12-28" });
    const days = (new Date(e.until! + "T12:00:00").getTime() - new Date(e.date! + "T12:00:00").getTime()) / 864e5;
    expect(Math.floor(days / 7) + 1).toBe(6);
  });
});

describe("by when", () => {
  it("next week is its Monday, as the app's own Next Week is, and the rest are their last days", () => {
    const says: [string, string][] = [
      ["call the bank next week", "2026-12-28"], ["finish the roster by the end of next week", "2027-01-01"], ["pay the league next month", "2027-01-01"],
      ["finish the budget this month", "2026-12-31"], ["send it by the end of the day", TODAY], ["send it by eod", TODAY], ["redo the site by the end of the year", "2026-12-31"],
    ];
    for (const [line, iso] of says) expect(matchDue(line, TODAY)?.iso, line).toBe(iso);
  });
  it("a week he is only talking about is nobody's deadline", () => {
    for (const line of ["get the snacks for next week", "print next week's schedule", "talk about next month"]) expect(matchDue(line, TODAY), line).toBeNull();
  });
  it("a to-do due by an hour is a task due that day, with the hour kept in its name", () => {
    expect(one("call the bank by 7")).toMatchObject({ kind: "task", title: "Call the Bank by 7", date: TODAY });
    // Five o'clock has gone at 5:45 PM, so the next one is tomorrow's.
    expect(one("call the bank by 5")).toMatchObject({ kind: "task", title: "Call the Bank by 5", date: "2026-12-27" });
    expect(one("send the roster by noon tomorrow")).toMatchObject({ kind: "task", date: "2026-12-27" });
    expect(one("submit the grant by January 31 at 5pm")).toMatchObject({ kind: "task", title: "Submit the Grant by 5pm", date: "2027-01-31" });
    expect(one("I have to call the bank before 7")).toMatchObject({ kind: "task", title: "Call the Bank Before 7", date: TODAY });
  });
  it("somewhere to be by an hour is on the calendar at that hour", () => {
    expect(one("pick up the kids by 3")).toMatchObject({ kind: "event", start: "15:00" });
    expect(one("get to the airport by 5")).toMatchObject({ kind: "event", start: "17:00" });
  });
  it("a number that is no hour is left alone", () => {
    for (const line of ["cut the budget by 5", "we won by 5"]) expect(read(line).entities[0]?.date, line).toBeUndefined();
  });
});

describe("for how long", () => {
  it("a week off is Monday to Friday, and a week away is all of it", () => {
    expect(matchStretch("i'm off next week", TODAY)).toMatchObject({ from: "2026-12-28", through: "2027-01-01" });
    expect(matchStretch("vacation the first week of march", TODAY)).toMatchObject({ from: "2027-03-01", through: "2027-03-07" });
  });
  it("is one all-day event on each of those days", () => {
    expect(one("I'm off next week")).toMatchObject({ kind: "event", title: "Off", allDay: true, recurrence: "daily", date: "2026-12-28", until: "2027-01-01" });
    expect(one("no school next week")).toMatchObject({ kind: "event", title: "No School", allDay: true, date: "2026-12-28", until: "2027-01-01" });
    expect(one("spring break is March 8 to 14")).toMatchObject({ kind: "event", title: "Spring Break", allDay: true, date: "2027-03-08", until: "2027-03-14" });
    expect(one("Kim is on vacation next week")).toMatchObject({ kind: "event", title: "Kim on Vacation", until: "2027-01-03" });
  });
  it("the tournament weekend is what it is called, and no day anybody said", () => {
    expect(read("find a babysitter for the tournament weekend").entities[0]).toMatchObject({ title: "Find a Babysitter for the Tournament Weekend" });
    expect(read("find a babysitter for the tournament weekend").entities[0]?.date).toBeUndefined();
  });
});

describe("half a day said in words wins over the hour alone", () => {
  it("morning, evening, bed, a table and locking up", () => {
    expect(one("put the kids to bed at 8")).toMatchObject({ start: "20:00" });
    expect(one("lock the gym at 9")).toMatchObject({ start: "21:00" });
    expect(one("breakfast with Marco tomorrow at 8")).toMatchObject({ start: "08:00", date: "2026-12-27" });
  });
});
