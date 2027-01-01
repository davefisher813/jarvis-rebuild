// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { ScheduleService } from "../schedule/ScheduleService";
import { TasksService } from "../tasks/TasksService";
import { addDays, daysBetween, eventsForDate, todayISO } from "../schedule/calendar";
import { instantOf } from "../schedule/reality";
import { wallIn } from "../schedule/eventZone";
import { fireAt, nextOccurrence } from "../tasks/reminders";
import { birthdayLabel, birthdaysOn } from "../people/birthdays";
import { mapGoogleEvent, type GCalEvent } from "../connections/google/map";
import { importCalendar } from "../connections/google/sync";
import { makeFakeGoogleApi } from "../connections/google/fakeApi";
import { keepCalendarZone } from "./calendarZone";
import { phoneZone, zoneName } from "./zones";
import type { EventData } from "../schedule/types";

// THE TRAVEL PASS (line 33 of his 34: "Dates, times and zones across travel"). The standard, each line of it run with the phone in New York,
// Los Angeles, London and Tokyo and across both clock changes of the year:
//
//   a timed event is one real instant and shows in the zone the phone is in now;
//   an all-day event, a due date and a birthday stay on their calendar day wherever he is;
//   a reminder set for 9 AM is 9 AM where he is;
//   nothing shifts by a day at midnight or at a clock change.
//
// The phone's zone is the process's own (TZ), moved the way a flight moves it. No date is typed here: every day is counted from the clock.
const NY = "America/New_York", LA = "America/Los_Angeles", LONDON = "Europe/London", TOKYO = "Asia/Tokyo";
const ZONES = [NY, LA, LONDON, TOKYO];
const OWNER = "u";
const home = process.env.TZ;
const fly = (zone: string) => { process.env.TZ = zone; };

/** The two days of this year a zone's clock changes on (none in Tokyo), found by asking the zone itself. */
function clockChanges(zone: string, year: number): string[] {
  const off = (ms: number) => { const w = wallIn(new Date(ms), zone)!; return Date.UTC(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10), +w.slice(11, 13), +w.slice(14, 16)) - ms; };
  const days: string[] = [];
  for (let d = Date.UTC(year, 0, 1, 12); d < Date.UTC(year + 1, 0, 1); d += 86_400_000) if (off(d) !== off(d + 86_400_000)) days.push(new Date(d + 86_400_000).toISOString().slice(0, 10));
  return days;
}
const YEAR = new Date().getFullYear() + 1;
/** A plain winter weekday with no clock change near it, and the days the clocks change in New York and in London. */
const WINTER = `${YEAR}-01-14`;
const [NY_SPRING, NY_FALL] = clockChanges(NY, YEAR) as [string, string];
const [LONDON_SPRING, LONDON_FALL] = clockChanges(LONDON, YEAR) as [string, string];

const services = () => { const store = new Store(new InMemoryAdapter()); return { store, schedule: new ScheduleService(store, OWNER), tasks: new TasksService(store, OWNER) }; };
const raw = async (store: Store, id: string) => (await store.read(OWNER, id))!.data as unknown as EventData;

beforeEach(() => { localStorage.clear(); fly(NY); keepCalendarZone(OWNER, NY); });
afterEach(() => { vi.useRealTimers(); if (home === undefined) delete process.env.TZ; else process.env.TZ = home; });

describe("the ground this stands on", () => {
  it("the phone's zone follows the phone, and the year has the clock changes this file crosses", () => {
    for (const z of ZONES) { fly(z); expect(phoneZone()).toBe(z); }
    expect(clockChanges(TOKYO, YEAR)).toEqual([]);
    expect(NY_SPRING < LONDON_SPRING && LONDON_FALL < NY_FALL).toBe(true);
  });
  it("a zone is called what a person calls it, summer and winter alike", () => {
    const winter = new Date(Date.UTC(YEAR, 0, 14, 12)), summer = new Date(Date.UTC(YEAR, 6, 14, 12));
    for (const at of [winter, summer]) {
      expect(zoneName(LA, at)).toBe("Pacific Time");
      expect(zoneName(NY, at)).toBe("Eastern Time");
      expect(zoneName(TOKYO, at)).toMatch(/^Japan /);
      expect(zoneName(LONDON, at)).toMatch(/Time$/);
    }
    expect(zoneName(LONDON, winter)).toBe(zoneName(LONDON, summer));
  });
});

describe("a timed event is one real instant, shown on the clock the phone is on", () => {
  it("dinner at 7 PM made in New York is 4 PM in Los Angeles, midnight in London and 9 AM the next day in Tokyo, and it is the same moment in all four", async () => {
    const { schedule } = services();
    const id = (await schedule.createEvent("Dinner With Marco", { date: WINTER, start: "19:00", end: "20:30" }))!;
    const seen: Record<string, [string, string, string | undefined]> = {}, instants = new Set<number>();
    for (const z of ZONES) {
      fly(z);
      const e = (await schedule.event(id))!;
      seen[z] = [e.date, e.start, e.end];
      instants.add(instantOf(e.date, e.start, z)!);
      // The list every page reads says the same as the one record.
      expect((await schedule.listEvents()).find((x) => x.id === id)!.data.start).toBe(e.start);
    }
    expect(seen[NY]).toEqual([WINTER, "19:00", "20:30"]);
    expect(seen[LA]).toEqual([WINTER, "16:00", "17:30"]);
    expect(seen[LONDON]).toEqual([addDays(WINTER, 1), "00:00", "01:30"]);
    expect(seen[TOKYO]).toEqual([addDays(WINTER, 1), "09:00", "10:30"]);
    expect(instants.size).toBe(1);
  });

  it("it is on the day list of the day it falls on where he is, and on no other", async () => {
    const { schedule } = services();
    await schedule.createEvent("Dinner With Marco", { date: WINTER, start: "19:00" });
    fly(TOKYO);
    expect((await schedule.eventsOn(WINTER)).map((e) => e.data.title)).toEqual([]);
    expect((await schedule.eventsOn(addDays(WINTER, 1))).map((e) => e.data.title)).toEqual(["Dinner With Marco"]);
  });

  it("at home nothing is read differently and nothing is written beside the event", async () => {
    const { schedule, store } = services();
    const id = (await schedule.createEvent("Standup", { date: WINTER, start: "09:30", end: "10:00" }))!;
    expect(await schedule.event(id)).toEqual(await raw(store, id));
    expect((await raw(store, id)).tz).toBeUndefined();
  });

  it("one made while he is away says where its clock is, reads as typed there, and is the same moment at home", async () => {
    const { schedule, store } = services();
    fly(LA);
    const id = (await schedule.createEvent("Lunch on the Pier", { date: WINTER, start: "12:00", end: "13:00" }))!;
    expect(await raw(store, id)).toMatchObject({ date: WINTER, start: "12:00", end: "13:00", tz: LA });
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "12:00", end: "13:00" });
    fly(NY);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "15:00", end: "16:00" });
    expect((await schedule.event(id))!.tz).toBeUndefined();
  });

  it("a change that is not about when leaves the clock alone; a change of time is written on the clock he made it on", async () => {
    const { schedule, store } = services();
    const id = (await schedule.createEvent("Call the Bank", { date: WINTER, start: "10:00", end: "10:30" }))!;
    fly(LA);
    expect(await schedule.event(id)).toMatchObject({ start: "07:00", end: "07:30" });
    await schedule.editLocation(id, "Phone");
    expect(await raw(store, id)).toMatchObject({ date: WINTER, start: "10:00", end: "10:30", location: "Phone" });
    expect((await raw(store, id)).tz).toBeUndefined();
    // He moves it to 8 AM, reading Pacific time. That is 11 AM at home.
    await schedule.editTime(id, "08:00");
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "08:00" });
    expect((await raw(store, id)).tz).toBe(LA);
    fly(NY);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "11:00" });
    // Moved again at home, it is the calendar's own clock again and carries no stamp.
    await schedule.editTime(id, "12:00");
    expect(await raw(store, id)).toMatchObject({ date: WINTER, start: "12:00" });
    expect((await raw(store, id)).tz).toBeUndefined();
  });

  it("a whole record put back by Undo while he is away is the moment it was", async () => {
    const { schedule } = services();
    const id = (await schedule.createEvent("Dentist", { date: WINTER, start: "14:00", end: "15:00" }))!;
    fly(TOKYO);
    const was = (await schedule.event(id))!;
    await schedule.deleteEvent(id);
    await schedule.recreateFrom(was, id);
    fly(NY);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "14:00", end: "15:00" });
  });

  it("a weekly event keeps its weekday where it is held, and reads as the day it falls on where he is", async () => {
    const { schedule } = services();
    const id = (await schedule.createEvent("Team Call", { date: WINTER, start: "20:00", recurrence: "weekly" }))!;
    const next = addDays(WINTER, 7);
    expect(eventsForDate(await schedule.listEvents(), next).map((e) => e.id)).toEqual([id]);
    fly(TOKYO);
    const there = await schedule.listEvents();
    expect(eventsForDate(there, next)).toEqual([]);
    expect(eventsForDate(there, addDays(next, 1)).map((e) => [e.id, e.data.start])).toEqual([[id, "10:00"]]);
    // A day skipped while he is there is skipped at home too.
    await schedule.addExdate(id, addDays(next, 1));
    fly(NY);
    const back = await schedule.listEvents();
    expect(eventsForDate(back, next)).toEqual([]);
    expect(eventsForDate(back, addDays(next, 7)).map((e) => e.data.start)).toEqual(["20:00"]);
  });
});

describe("nothing shifts by a day at midnight or when the clocks change", () => {
  it.each(ZONES)("with the phone in %s: every day of the year follows the one before, and the days the clocks change are days like any other", (zone) => {
    fly(zone);
    // Walk a common year and a leap year against an independent UTC calendar.
    const leap = (y: number) => new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;
    let other = YEAR + 1;
    while (leap(other) === leap(YEAR)) other++;
    for (const year of [YEAR, other]) {
      let day = `${year}-01-01`;
      for (let i = 1; i <= (leap(year) ? 366 : 365); i++) {
        const next = addDays(day, 1);
        expect(daysBetween(day, next), day).toBe(1);
        expect(next).toBe(new Date(Date.UTC(year, 0, 1 + i)).toISOString().slice(0, 10));
        day = next;
      }
      expect(day).toBe(`${year + 1}-01-01`);
    }
    // 2028 has a day more than 2027.
    expect(daysBetween(`${YEAR}-01-01`, `${YEAR + 1}-01-01`)).toBe(new Date(Date.UTC(YEAR, 1, 29)).getUTCMonth() === 1 ? 366 : 365);
    for (const change of [NY_SPRING, NY_FALL, LONDON_SPRING, LONDON_FALL]) {
      expect(addDays(addDays(change, -1), 1)).toBe(change);
      expect(daysBetween(addDays(change, -1), addDays(change, 1))).toBe(2);
    }
  });

  it.each(ZONES)("with the phone in %s: a minute before midnight is today and a minute after is tomorrow", (zone) => {
    fly(zone);
    for (const day of [WINTER, NY_SPRING, NY_FALL, LONDON_SPRING, LONDON_FALL]) {
      const [y, m, d] = day.split("-").map(Number) as [number, number, number];
      expect(todayISO(new Date(y, m - 1, d, 23, 59))).toBe(day);
      expect(todayISO(new Date(y, m - 1, d + 1, 0, 1))).toBe(addDays(day, 1));
      expect(todayISO(new Date(y, m - 1, d, 0, 1))).toBe(day);
    }
  });

  it.each([["New York", NY, () => [NY_SPRING, NY_FALL]], ["London", LONDON, () => [LONDON_SPRING, LONDON_FALL]]] as const)("a 9 AM event in %s is 9 AM the day before, the day of and the day after each clock change", async (_n, zone, days) => {
    fly(zone); keepCalendarZone(OWNER, zone);
    const { schedule } = services();
    for (const change of days()) for (const by of [-1, 0, 1]) {
      const day = addDays(change, by);
      const id = (await schedule.createEvent("Morning Run", { date: day, start: "09:00" }))!;
      expect(await schedule.event(id)).toMatchObject({ date: day, start: "09:00" });
      expect(wallIn(new Date(instantOf(day, "09:00", zone)!), zone)).toBe(`${day}T09:00`);
    }
  });

  it("seen from another zone, an event on a clock-change day is still the one moment (New York's spring change, read in London, which changes later)", async () => {
    const { schedule } = services();
    const id = (await schedule.createEvent("Brunch", { date: NY_SPRING, start: "11:00" }))!;
    const before = (await schedule.createEvent("Brunch", { date: addDays(NY_SPRING, -1), start: "11:00" }))!;
    fly(LONDON);
    // New York has moved its clock and London has not: four hours apart that day, five the day before.
    expect(await schedule.event(id)).toMatchObject({ date: NY_SPRING, start: "15:00" });
    expect(await schedule.event(before)).toMatchObject({ date: addDays(NY_SPRING, -1), start: "16:00" });
  });
});

describe("what is a day, not a moment, stays on its day wherever he is", () => {
  it("an all-day event from Google is on its own day in every zone, and so is the day it is listed on", async () => {
    const { schedule } = services();
    const all = mapGoogleEvent({ id: "g-holiday", summary: "Company Holiday", start: { date: WINTER } })!;
    const id = (await schedule.createEvent(all.title, { date: all.date, start: all.start, gcalId: all.gcalId }))!;
    for (const z of ZONES) {
      fly(z);
      expect(await schedule.event(id), z).toMatchObject({ date: WINTER, start: "00:00" });
      expect((await schedule.eventsOn(WINTER)).map((e) => e.id), z).toEqual([id]);
    }
  });

  it("a due date is the day he gave it, in every zone", async () => {
    const { tasks } = services();
    const id = (await tasks.createTask("Renew the Passport", { due: WINTER }))!;
    for (const z of ZONES) {
      fly(z);
      expect((await tasks.listTasks()).find((t) => t.id === id)!.data.due, z).toBe(WINTER);
    }
  });

  it("a birthday is its month and day in every zone", () => {
    const people = [{ id: "p1", data: { name: "Nadia", birthday: WINTER } }] as never;
    for (const z of ZONES) {
      fly(z);
      expect(birthdayLabel(WINTER), z).toBe("Jan 14");
      expect(birthdaysOn(people, WINTER).map((p) => p.name), z).toEqual(["Nadia"]);
      expect(birthdaysOn(people, addDays(WINTER, -1)), z).toEqual([]);
      expect(birthdaysOn(people, addDays(WINTER, 1)), z).toEqual([]);
    }
  });
});

describe("a reminder set for 9 AM is 9 AM where he is", () => {
  it.each(ZONES)("with the phone in %s it fires at 9 on that zone's clock, on a plain day and on each side of a clock change", (zone) => {
    fly(zone);
    for (const day of [WINTER, NY_SPRING, addDays(NY_SPRING, 1), NY_FALL, LONDON_SPRING, LONDON_FALL, addDays(LONDON_FALL, 1)]) {
      const at = fireAt(day, "09:00");
      expect(wallIn(at, zone), `${zone} ${day}`).toBe(`${day}T09:00`);
      expect([at.getHours(), at.getMinutes(), todayISO(at)]).toEqual([9, 0, day]);
    }
  });

  it("a daily 9 AM reminder is next due at 9 on the phone's own day, whichever side of midnight home is on", () => {
    const daily = { time: "09:00" };
    for (const z of ZONES) {
      fly(z);
      // Seven in the morning where he is: today, at 9. Ten at night: tomorrow, at 9.
      const [y, m, d] = WINTER.split("-").map(Number) as [number, number, number];
      const morning = new Date(y, m - 1, d, 7, 0), night = new Date(y, m - 1, d, 22, 0);
      expect(nextOccurrence(daily, todayISO(morning), "07:00"), z).toEqual({ date: WINTER, time: "09:00" });
      expect(nextOccurrence(daily, todayISO(night), "22:00"), z).toEqual({ date: addDays(WINTER, 1), time: "09:00" });
    }
  });
});

describe("a timed event from Google is the moment Google says, on the phone's clock", () => {
  const meeting = { id: "g1", summary: "Standup", start: { dateTime: `${WINTER}T09:30:00-08:00`, timeZone: LA }, end: { dateTime: `${WINTER}T10:00:00-08:00` } };
  it("9:30 Pacific is 12:30 on a phone in New York and 2:30 the next morning on one in Tokyo", () => {
    fly(LA);
    expect(mapGoogleEvent(meeting)).toMatchObject({ date: WINTER, start: "09:30", end: "10:00" });
    expect(mapGoogleEvent(meeting)!.zone).toBeUndefined();
    fly(NY);
    expect(mapGoogleEvent(meeting)).toMatchObject({ date: WINTER, start: "12:30", end: "13:00", zone: LA });
    fly(TOKYO);
    expect(mapGoogleEvent(meeting)).toMatchObject({ date: addDays(WINTER, 1), start: "02:30", end: "03:00", zone: LA });
  });
  it("a time Google gives with no offset names no moment, so its digits are kept, and an all-day event is its day", () => {
    for (const z of ZONES) {
      fly(z);
      expect(mapGoogleEvent({ id: "g2", summary: "Focus", start: { dateTime: `${WINTER}T09:00:00` } }), z).toMatchObject({ date: WINTER, start: "09:00" });
      expect(mapGoogleEvent({ id: "g3", summary: "Holiday", start: { date: WINTER } }), z).toMatchObject({ date: WINTER, start: "00:00" });
    }
  });
});

describe("the Google check after a flight", () => {
  const at = (day: string, hhmm: string) => `${day}T${hhmm}:00-05:00`;
  const google = (events: GCalEvent[]) => makeFakeGoogleApi({ listUpcomingEvents: async () => events, listRecentMessages: async () => [] });
  const [y, m, d] = WINTER.split("-").map(Number) as [number, number, number];
  const check = (schedule: ScheduleService, events: GCalEvent[]) => importCalendar(google(events), schedule, undefined, localStorage, async () => undefined, new Date(y, m - 1, d - 3, 12));
  const review = (hhmm: string, end: string): GCalEvent => ({ id: "g-review", summary: "Budget Review", start: { dateTime: at(WINTER, hhmm), timeZone: NY }, end: { dateTime: at(WINTER, end) } });

  it("makes no second copy, changes no moment, and does not take the new clock for an edit of his", async () => {
    const { schedule } = services();
    expect((await check(schedule, [review("10:00", "11:00")])).created).toBe(1);
    const id = (await schedule.listEvents())[0]!.id;
    fly(LA);
    const again = await check(schedule, [review("10:00", "11:00")]);
    expect([again.created, (await schedule.listEvents()).length]).toEqual([0, 1]);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "07:00", end: "08:00" });
    // Google moves it an hour later while he is away: it follows, because the time was never his edit.
    await check(schedule, [review("11:00", "12:00")]);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "08:00", end: "09:00" });
    fly(NY);
    await check(schedule, [review("11:00", "12:00")]);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "11:00", end: "12:00" });
    expect((await schedule.listEvents()).length).toBe(1);
  });

  it("a time Google changes in the same check that first sees the new zone is still followed", async () => {
    const { schedule } = services();
    await check(schedule, [review("10:00", "11:00")]);
    const id = (await schedule.listEvents())[0]!.id;
    fly(LA);
    await check(schedule, [review("13:00", "14:00")]);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "10:00", end: "11:00" });
  });

  it("a time he changed himself stays his, at home and after the flight", async () => {
    const { schedule } = services();
    await check(schedule, [review("10:00", "11:00")]);
    const id = (await schedule.listEvents())[0]!.id;
    await schedule.editTime(id, "15:00");
    fly(LA);
    await check(schedule, [review("10:00", "11:00")]);
    await check(schedule, [review("10:00", "11:00")]);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "12:00" });
    fly(NY);
    await check(schedule, [review("10:00", "11:00")]);
    expect(await schedule.event(id)).toMatchObject({ date: WINTER, start: "15:00" });
  });
});
