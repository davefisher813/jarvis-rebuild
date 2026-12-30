import { describe, it, expect } from "vitest";
import { counted, daySays } from "./daySays";
import type { EventItem } from "../schedule/types";

// WHAT A SHUT SECTION OF FULL DAY SAYS (26 December 2026): one sentence and one number, read from what the page already holds.

const ev = (title: string, start: string): EventItem => ({ id: title, data: { title, start } } as unknown as EventItem);
const base = { summary: { events: 0, due: 0, overdue: 0, moves: 0 }, evening: false, tasks: [], events: [], now: "09:00", tomorrowEvents: [], tomorrowTasks: 0, done: 0, birthdays: [], rows: 0 };

describe("what a shut section says", () => {
  it("First Up says what is late before what is due, and its number wears that colour", () => {
    expect(daySays({ ...base, summary: { ...base.summary, overdue: 1, due: 4 } }).first).toEqual(["One thing is late, and four are due today.", "1 Late", "late"]);
    expect(daySays({ ...base, summary: { ...base.summary, due: 2 } }).first).toEqual(["Two things are due today.", "2 Today", "due"]);
    expect(daySays({ ...base, rows: 3 }).first).toEqual(["Three things to look at.", 3]);
    expect(daySays(base).first).toEqual(["Nothing needs you first."]);
  });

  it("While You Were Away says nothing when nothing was done", () => {
    expect(daySays(base).away).toEqual([null]);
    expect(daySays({ ...base, done: 7 }).away).toEqual(["Seven things got done today.", 7, "good"]);
    expect(daySays({ ...base, done: 1 }).away[0]).toBe("One thing got done today.");
  });

  it("the day names what is next and counts only what is still ahead", () => {
    const events = [ev("Morning standup", "08:30"), ev("Call with Nadia", "10:00"), ev("Deep work", "13:00")];
    expect(daySays.day(events, "09:00", false)).toEqual(["Call with Nadia is next, at 10:00 AM.", "2 To Go"]);
    expect(daySays.day(events, "18:00", false)).toEqual(["Everything on the calendar today is behind you."]);
    expect(daySays.day(events, "18:00", true)).toEqual(["Nothing else is on tonight."]);
    expect(daySays.day([], "09:00", false)).toEqual(["Nothing is on the calendar today."]);
  });

  it("tasks name the first and count the rest; an empty list says nothing", () => {
    expect(daySays.tasks(["pay ticket", "a", "b", "c", "d"], true)).toEqual(["Pay Ticket and four more.", 5, undefined]);
    expect(daySays.tasks(["pay ticket"], false)).toEqual(["Pay Ticket.", 1, "due"]);
    expect(daySays.tasks([], false)).toEqual([null]);
  });

  it("tomorrow, reminders and birthdays each say one true thing", () => {
    expect(daySays.tomorrow([ev("Morning standup", "08:30"), ev("Lunch", "12:00")], 1)).toEqual(["Tomorrow starts with Morning Standup, at 8:30 AM.", 3]);
    expect(daySays.tomorrow([], 2)).toEqual(["Two things due tomorrow.", 2]);
    expect(daySays.tomorrow([], 0)).toEqual(["Nothing is planned for tomorrow yet."]);
    expect(daySays.reminders([{ text: "night meds", time: "21:00" }], 2)).toEqual(["Two were missed, and Night Meds is next, at 9:00 PM.", "2 Missed", "late"]);
    expect(daySays.reminders([{ text: "night meds", time: "21:00" }], 0)).toEqual(["Night Meds is next, at 9:00 PM.", 1]);
    expect(daySays.reminders([], 0)).toEqual([null]);
    expect(daySays.birthdays(["Marco"])).toEqual(["Marco has a birthday today.", 1]);
    expect(daySays.birthdays([])).toEqual([null]);
  });

  it("no sentence opens on a digit, however many there are", () => {
    for (const n of [1, 5, 12, 13, 40]) {
      expect(counted(n)).toMatch(/^[A-Z]/);
      expect(daySays({ ...base, summary: { ...base.summary, overdue: n, due: n } }).first[0]).toMatch(/^[A-Z]/);
      expect(daySays({ ...base, done: n }).away[0]).toMatch(/^[A-Z]/);
    }
  });
});
