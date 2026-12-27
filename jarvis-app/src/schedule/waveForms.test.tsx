// @vitest-environment jsdom
// Dave, 22 December 2026: fine:53 (a reminder per event), fine:79 (this one or future ones), fine:37 (the event's own zone), M050 (the confirm).
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Store, InMemoryAdapter } from "@core";
import { ScheduleService } from "./ScheduleService";
import { addDays, todayISO } from "./calendar";
import { NO_REMINDER, remindWord } from "./eventRemind";
import { buildEventReminders } from "../shared/notifications";
import { mapGoogleEvent } from "../connections/google/map";
import DeleteEventSheet, { deleteGoes } from "./DeleteEventSheet";

const day = addDays(todayISO(), 3);
const now = Date.now();

describe("fine:53: a reminder per event", () => {
  const ev = (remindMin?: number) => ({ id: "e", date: day, start: "10:00", end: "12:00", title: "Golf", ...(remindMin === undefined ? {} : { remindMin }) });
  it("one chosen time rings once at that time, No Reminder is silent, and nothing chosen keeps the usual steps", () => {
    const one = buildEventReminders([ev(120)], now);
    expect(one.map((r) => r.at.getTime())).toEqual([new Date(`${day}T08:00:00`).getTime()]);
    expect(one[0]!.body).toBe("In 2 Hours");
    expect(buildEventReminders([ev(NO_REMINDER)], now)).toEqual([]);
    expect(buildEventReminders([ev()], now).length).toBeGreaterThan(1);
  });
  it("is saved, and Usual takes it off", async () => {
    const svc = new ScheduleService(new Store(new InMemoryAdapter()), "remind");
    const id = (await svc.createEvent("Golf", { date: day, start: "10:00", remindMin: 30 }))!;
    expect((await svc.event(id))!.remindMin).toBe(30);
    await svc.editRemind(id, null);
    expect((await svc.event(id))!.remindMin).toBeUndefined();
    expect([remindWord(null), remindWord(0), remindWord(60), remindWord(1440)]).toEqual(["Usual", "When It Starts", "1 Hour Before", "1 Day Before"]);
  });
});

describe("fine:79: this and future", () => {
  it("splits the series at the day: the past keeps its days, the rest is a series of its own with its skipped days", async () => {
    const svc = new ScheduleService(new Store(new InMemoryAdapter()), "split");
    const id = (await svc.createEvent("Lift", { date: todayISO(), start: "17:00", recurrence: "daily", until: addDays(todayISO(), 30) }))!;
    await svc.addExdate(id, addDays(todayISO(), 1)); await svc.addExdate(id, addDays(day, 2));
    const made = (await svc.splitFrom(id, day))!;
    expect(made).not.toBe(id);
    const was = (await svc.event(id))!, next = (await svc.event(made))!;
    expect(was.until).toBe(addDays(day, -1));
    expect([next.date, next.until, next.recurrence, next.exdates]).toEqual([day, addDays(todayISO(), 30), "daily", [addDays(day, 2)]]);
    expect(await svc.splitFrom(id, todayISO()), "from its first day it is the whole series").toBe(id);
  });
  it("a delete from a day on ends it the day before; from its first day it goes", async () => {
    const svc = new ScheduleService(new Store(new InMemoryAdapter()), "end");
    const id = (await svc.createEvent("Lift", { date: todayISO(), start: "17:00", recurrence: "daily" }))!;
    expect((await svc.endBefore(id, day))!.until).toBeUndefined();
    expect((await svc.event(id))!.until).toBe(addDays(day, -1));
    await svc.endBefore(id, todayISO());
    expect(await svc.event(id)).toBeNull();
  });
});

describe("fine:37 and M050", () => {
  it("Google's zone is kept only when its clock differs from the time shown", () => {
    const g = (tz: string) => mapGoogleEvent({ id: "g", summary: "Call", start: { dateTime: "2026-06-01T09:30:00-04:00", timeZone: tz }, end: { dateTime: "2026-06-01T10:00:00-04:00" } })!;
    // The time shown is the phone's own clock (the travel pass, 27 December 2026), so the phone is put where the first calendar is.
    const was = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      expect(g("America/New_York").zone).toBeUndefined();
      expect(g("America/Los_Angeles").zone).toBe("America/Los_Angeles");
    } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  });
  it("the confirm names the event and what goes, Cancel first", () => {
    const onDelete = vi.fn(), onCancel = vi.fn();
    render(<DeleteEventSheet ask={{ name: "Golf", goes: deleteGoes(true, "future") }} onDelete={onDelete} onCancel={onCancel} />);
    expect(screen.getByText("The Days Before It Stay")).toBeInTheDocument();
    const [a, b] = document.querySelectorAll(".sheet-actions-pair button");
    fireEvent.click(a!); expect(onCancel).toHaveBeenCalled(); expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(b!); expect(onDelete).toHaveBeenCalled();
  });
});
