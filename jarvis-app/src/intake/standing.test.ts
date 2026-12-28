// WHERE A FLAGGED THING STANDS NOW (standing.ts): over by his own records, still standing and why, or not known and so left alone. Every date is built from a
// fixed noon of the machine's own day.
import { beforeEach, describe, expect, it } from "vitest";
import { standingOf, type Lists } from "./standing";
import type { RaisedFinding } from "./ownerSide";
import type { TaskItem } from "../tasks/TasksService";
import type { EventItem } from "../schedule/types";
import type { WaitingItem } from "../substrate/waiting/types";
import { addDays, todayISO } from "../schedule/calendar";
import { rememberPrivateAreas } from "../categories/privateAreas";

const today = todayISO(), day = (n: number) => addDays(today, n), noon = new Date(`${today}T12:00:00`).getTime(), HOUR = 3_600_000;
const A = "10000000-0000-4000-8000-00000000000a", B = "10000000-0000-4000-8000-00000000000b";
const task = (data: object, id = A) => ({ id, data: { text: "Renew Passport", done: false, ...data } }) as unknown as TaskItem;
const event = (data: object, id = A) => ({ id, data: { title: "Practice", date: today, start: "17:00", end: "18:00", category: "", ...data } }) as unknown as EventItem;
const wait = (data: object) => ({ id: A, data: { title: "Signed Waiver", status: "open", startedAt: new Date(noon - 9 * 24 * HOUR).toISOString(), ...data } }) as unknown as WaitingItem;
const raise = (kind: string, rev = "1", hoursAgo = 2, id = A): RaisedFinding => ({ key: `${kind}:${id}`, rev, by: "Dot", reason: null, at: new Date(noon - hoursAgo * HOUR).toISOString() });
const lists = (o: Partial<Lists>): Lists => ({ today, now: "12:00", at: noon, ...o });
const said = (f: RaisedFinding, o: Partial<Lists>) => { const s = standingOf(f, lists(o)); return typeof s === "string" ? s : s.cause; };
beforeEach(() => { rememberPrivateAreas([]); });

describe("a task", () => {
  it("late, due today or without a day stands; done, moved on, or given a reminder is over", () => {
    expect(said(raise("task"), { tasks: [task({ due: day(-3) })] })).toBe("late");
    expect(said(raise("task", `1@${today}`), { tasks: [task({ due: today })] })).toBe("due");
    expect(said(raise("task", "1", 200), { tasks: [task({})] })).toBe("no_date");
    expect(said(raise("task"), { tasks: [task({ due: day(-3), done: true })] })).toBe("over");
    expect(said(raise("task"), { tasks: [task({ due: day(4) })] })).toBe("over");
    expect(said(raise("task"), { tasks: [task({ due: today, reminder: { time: "19:00" } })] })).toBe("over");
  });
  it("one flagged for yesterday is over today, and one that says no day was about the day it was flagged", () => {
    expect(said(raise("task", `1@${day(-1)}`, 20), { tasks: [task({ due: day(-1) })] })).toBe("over");
    expect(said(raise("task", "1", 3), { tasks: [task({ due: today })] })).toBe("due");
    expect(said(raise("task", "1", 30), { tasks: [task({ due: today })] })).toBe("over");
  });
});

describe("a reminder", () => {
  const rings = (r: object) => [task({ text: "Morning Meds", reminder: r })];
  it("missed today, or still to come today; ticked, it is over", () => {
    expect(said(raise("reminder", `1@${today}/missed`), { tasks: rings({ time: "08:00", followUp: { delayMinutes: 15, maxCount: 1, stopAt: null } }) })).toBe("missed");
    expect(said(raise("reminder", `1@${today}`), { tasks: rings({ time: "15:00" }) })).toBe("next");
    expect(said(raise("reminder", `1@${today}/missed`), { tasks: rings({ time: "08:00", lastDone: today }) })).toBe("over");
  });
  it("its one day gone by, turned off, or with no time: each stands for as long as it is so", () => {
    expect(said(raise("reminder", "1", 90), { tasks: rings({ time: "09:00", repeat: { kind: "once" }, startDate: day(-9) }) })).toBe("spent");
    expect(said(raise("reminder", "1", 90), { tasks: rings({ time: "09:00", paused: true }) })).toBe("paused");
    expect(said(raise("reminder", "1", 90), { tasks: rings({ time: "", scheduleKind: "unscheduled" }) })).toBe("no_time");
    // A repeat no build of the app has written: not known, so it is not said to be over.
    expect(said(raise("reminder", "1", 90), { tasks: rings({ time: "09:00", repeat: "once", startDate: day(-9) }) })).toBe("leave");
    // Ticked since, turned back on since, or a daily one that was only about that day.
    expect(said(raise("reminder", "1", 90), { tasks: rings({ time: "09:00", repeat: { kind: "once" }, startDate: day(-9), lastDone: today }) })).toBe("over");
    expect(said(raise("reminder", "1", 90), { tasks: rings({ time: "09:00" }) })).toBe("over");
    expect(said(raise("reminder"), { tasks: [task({})] })).toBe("over");
  });
});

describe("the calendar", () => {
  it("still ahead stands; ended, moved off that day, or the day gone by is over", () => {
    expect(said(raise("event", `1@${today}`), { events: [event({})] })).toBe("event");
    expect(said(raise("event", `1@${day(1)}`), { events: [event({ date: day(1) })] })).toBe("event");
    expect(said(raise("event", `1@${today}`), { events: [event({ start: "09:00", end: "10:00" })] })).toBe("over");
    expect(said(raise("event", `1@${today}`), { events: [event({ date: day(2) })] })).toBe("over");
    expect(said(raise("event", `1@${day(-1)}`, 20), { events: [event({ date: day(-1), recurrence: "daily" })] })).toBe("over");
    // Flagged for a day that is further off than he needs to hear about now: it waits on the list.
    expect(said(raise("event", `1@${day(3)}`), { events: [event({ date: day(3) })] })).toBe("leave");
  });
  it("two at once stands until one is moved, or both have begun", () => {
    const f = { ...raise("clash", `1+2@${today}`), key: `clash:${A}+${B}` }, two = (b: object, a: object = {}) => [event(a), event({ title: "Dentist", start: "17:30", end: "18:30", ...b }, B)];
    expect(said(f, { events: two({}) })).toBe("clash");
    expect(said(f, { events: two({ start: "18:00", end: "19:00" }) })).toBe("over");
    expect(said(f, { events: two({ start: "11:30", end: "12:30" }, { start: "11:00", end: "13:00" }) })).toBe("over");
    // The build before this one gave a clash no day: today and tomorrow are looked at.
    expect(said({ ...f, rev: "1+2" }, { events: two({ date: day(1) }, { date: day(1) }) })).toBe("clash");
  });
});

describe("the rest", () => {
  it("somebody he is waiting on stands until it came in or he put it off", () => {
    expect(said(raise("waiting"), { waiting: [wait({})] })).toBe("old");
    expect(said(raise("waiting"), { waiting: [wait({ status: "resolved" })] })).toBe("over");
    expect(said(raise("waiting"), { waiting: [wait({ followUpOn: day(3) })] })).toBe("over");
  });
  it("a question, an approval or trouble is over when the server no longer holds it open, and only then", () => {
    const work = { question: new Set<string>(), request: null, flag: new Set([A]) };
    expect(said(raise("question"), { work })).toBe("over");
    expect(said(raise("request"), { work })).toBe("leave");
    expect(said(raise("flag"), { work })).toBe("leave");
    expect(said(raise("question"), {})).toBe("leave");
  });
});

describe("not known is left alone", () => {
  it("a list that was not read, a record too new for this phone, a time nobody can read, a private area, a bill", () => {
    for (const kind of ["task", "reminder", "event", "waiting"]) expect(said(raise(kind), {})).toBe("leave");
    expect(said(raise("task", "1", 0.5), { tasks: [] })).toBe("leave");
    expect(said(raise("task", "1", 2), { tasks: [] })).toBe("over");
    expect(said({ ...raise("reminder"), at: "x" }, { tasks: [task({ reminder: { time: "09:00" } })] })).toBe("leave");
    expect(said(raise("task"), { tasks: [task({ due: day(-3), bill: true })] })).toBe("leave");
    rememberPrivateAreas([{ id: "health", data: { name: "Health", color: "red", order: 0, private: true } }]);
    expect(said(raise("task"), { tasks: [task({ due: day(-3), category: "health" })] })).toBe("leave");
  });
});
