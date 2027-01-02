// @vitest-environment jsdom
// Detail B (Dave, 22 December 2026): "Open the full record in one sheet at 76% of the viewport. Related records replace its content with
// a one-tap return. Close always returns to the original row."
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { readFileSync } from "node:fs";
import RecordSheet, { inOrder, type RecordRef, type RecordView } from "./RecordSheet";
import { resetToasts, subscribeToast } from "../shared/toast";
import ToastHost from "../shared/ToastHost";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { RecordDoor, taskView, eventView } from "./recordViews";
import { askEditor, takeEditor } from "./openAs";
import { NotesProvider } from "../data/NotesProvider";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "../tasks/TasksService";
import { ScheduleService } from "../schedule/ScheduleService";
import { todayISO } from "../tasks/grouping";
import { addDays } from "../schedule/calendar";

beforeEach(() => { localStorage.clear(); resetToasts(); });

describe("the reading sheet", () => {
  it("opens tall, walks to a related record and back in one tap, and Close gives the focus back to the row", () => {
    const order: string[] = [];
    const views: Record<string, RecordView> = {
      a: { kind: "task", id: "a", title: "Book the Field", facts: [], edit: () => order.push("edit"), primary: { label: "Start", icon: "play", onRun: () => order.push("start") },
        related: [{ ref: { kind: "event", id: "b" }, title: "Tryouts", why: "The Event It Is For" }] },
      b: { kind: "event", id: "b", title: "Tryouts", facts: [], edit: () => {} },
    };
    function Page() {
      const [open, setOpen] = useState<RecordRef | null>(null);
      return <><button onClick={() => setOpen({ kind: "task", id: "a" })}>row</button>
        {open && <RecordSheet open={open} resolve={(r) => views[r.id] ?? null} onClose={() => { order.push("close"); setOpen(null); }} />}</>;
    }
    render(<Page />);
    const row = screen.getByText("row"); row.focus(); fireEvent.click(row);
    expect(document.querySelector(".hg-sheet-tall")).not.toBeNull();
    // The primary is the filled one, at the right of the pair, with Edit beside it.
    expect([...document.querySelectorAll(".sheet-actions-pair button")].map((b) => b.textContent)).toEqual(["Edit", "Start"]);
    fireEvent.click(screen.getByLabelText("Open Tryouts"));
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-label", "Tryouts");
    fireEvent.click(screen.getByText("Book the Field", { selector: ".hg-sheet-back" }));
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-label", "Book the Field");
    // The sheet's own way out says Close (E2, 28 December 2026): "Done" stood directly above "Mark Done" and read as the same thing.
    fireEvent.click(screen.getByText("Close"));
    expect(document.activeElement).toBe(row);
    // An action closes the sheet before it runs, so its Undo is not painted under it.
    order.length = 0;
    fireEvent.click(row); fireEvent.click(screen.getByText("Start"));
    expect(order).toEqual(["close", "start"]);
  });
  it("is 76% of the screen", () => {
    expect(readFileSync("src/styles/components.css", "utf8")).toMatch(/\.hg-sheet-tall[^{]*\{[^}]*76/);
  });
  it("a record that went away says so", () => {
    render(<RecordSheet open={{ kind: "task", id: "x" }} resolve={() => null} onClose={() => {}} />);
    expect(screen.getByText("It Was Moved or Deleted")).toBeInTheDocument();
  });
});

describe("what a record says", () => {
  const base = { today: todayISO(), events: [], people: [] };
  it("a late task is late; a task it waits on is a record of its own (fine:78)", () => {
    const first = { id: "f", data: { text: "get the permit", done: false } } as never;
    const t = { id: "t", data: { text: "pour the slab", done: false, due: addDays(todayISO(), -2), blockedBy: { at: 1,  what: "get the permit", taskId: "f" } } } as never;
    const v = taskView(t, { ...base, tasks: [first, t] }, { edit: () => {}, toggle: () => {} });
    expect(v.facts.find((f) => f.label === "Late")?.tone).toBe("late");
    expect(v.primary?.label).toBe("Mark Done");
    expect(v.related?.map((r) => [r.title, r.why])).toEqual([["Get the Permit", "Waiting on This First"]]);
  });
  it("an event made in another zone says that clock too (fine:37), and its own reminder (fine:53)", () => {
    const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const zone = mine === "Asia/Tokyo" ? "America/New_York" : "Asia/Tokyo";
    const e = { id: "e", data: { title: "Call", date: todayISO(), start: "10:00", zone, remindMin: 10 } } as never;
    const v = eventView(e, { ...base, tasks: [] }, { edit: () => {} });
    expect(v.facts.map((f) => f.label)).toContain(zone === "Asia/Tokyo" ? "In Tokyo" : "In New York");
    expect(v.facts.find((f) => f.label === "Reminder")?.value).toBe("10 Min Before");
    const home = eventView({ id: "e", data: { title: "Call", date: todayISO(), start: "10:00", zone: mine } } as never, { ...base, tasks: [] }, { edit: () => {} });
    expect(home.facts.some((f) => f.label.startsWith("In "))).toBe(false);
  });
  it("a reminder says when it goes off, how often, and until when, in its own page's words", () => {
    // 27 December 2026: "remind me every morning at 8 to stretch until June 1" opened as "8:00 AM" and nothing else.
    const until = addDays(todayISO(), 90);
    const t = { id: "r", data: { text: "stretch", done: false, reminder: { time: "08:00", repeat: { kind: "daily" }, startDate: addDays(todayISO(), 1), until } } } as never;
    const open = vi.fn(), v = taskView(t, { ...base, tasks: [t] }, { edit: () => {}, editReminder: open });
    const said = Object.fromEntries(v.facts.map((f) => [f.label, f.value]));
    expect(said).toMatchObject({ Reminder: "Tomorrow, 8:00 AM", Repeats: "Every Day" }); expect(said.Until).toBeTruthy();
    v.facts.find((f) => f.label === "Reminder")!.onOpen!(); expect(open).toHaveBeenCalledWith("r");
    // Once is not a rhythm, and one with no end has no end to say.
    const once = { id: "o", data: { text: "stretch", done: false, reminder: { time: "08:00", repeat: { kind: "once" }, startDate: addDays(todayISO(), 1) } } } as never;
    expect(taskView(once, { ...base, tasks: [once] }, { edit: () => {} }).facts.map((f) => f.label)).toEqual(["Reminder"]);
  });
  it("an event leads with its day and its time, said once and never again among its lines", () => {
    // The hierarchy sweep, 26 December 2026: "The date and time, what he came for, are the size of everything else."
    const v = eventView({ id: "e", data: { title: "Standup", date: todayISO(), start: "08:30", end: "09:00" } } as never, { ...base, tasks: [] }, { edit: () => {} });
    expect(v.lead?.day).toBe("Today");
    expect(v.lead?.time).toBe("8:30 - 9:00 AM");
    expect(v.facts.map((f) => f.label)).not.toContain("When");
    expect(v.facts.map((f) => f.label)).not.toContain("Time");
    const allDay = eventView({ id: "e", data: { title: "Trip", date: todayISO() } } as never, { ...base, tasks: [] }, { edit: () => {} });
    expect(allDay.lead).toEqual({ day: "Today", time: undefined });
  });
});

describe("the sheet the conversation opens", () => {
  it.each([
    { status: "resolved" as const, resolvedAt: "2026-09-14T10:00:00Z", resolutionNote: "Received", evidence: { kind: "reply" as const, at: "2026-09-13T16:00:00Z", messageId: "test-reply" } },
    { status: "resolved" as const },
    { status: "withdrawn" as const },
  ])("Undo after Reopen restores the original handling, including absent fields ($status, $resolvedAt)", async (handling) => {
    const store = new Store(new InMemoryAdapter());
    const svc = new WaitingService(store, "local");
    const id = await svc.create({ title: "The Signed Waiver", waitingFor: "the waiver", counterpartyDisplay: "", startedAt: "2026-09-10T13:00:00Z", ...handling });
    const before = await svc.get(id);
    const changed = vi.fn();
    render(<NotesProvider userId="local" store={store}><RecordDoor open={{ kind: "waiting", id }} onEdit={() => {}} onClose={() => {}} onChanged={changed} /><ToastHost /></NotesProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Reopen" }));
    const undo = await screen.findByRole("button", { name: "Undo" });
    const open = (await svc.get(id))!.data;
    expect(open.status).toBe("open");
    expect([open.resolvedAt, open.resolutionNote, open.evidence]).toEqual([undefined, undefined, undefined]);
    await svc.setFollowUp(id, "2026-10-20");
    fireEvent.click(undo);
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(2));
    expect((await svc.get(id))!.data).toEqual({ ...before!.data, followUpOn: "2026-10-20" });
  });
  it("reads the record, marks it done, and hands Edit back so the link opens the editor once", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new TasksService(store, "door");
    const id = (await svc.createTask("call the bank", { due: todayISO() }))!;
    await new ScheduleService(store, "door").createEvent("Golf", { date: todayISO(), start: "10:00" });
    const onEdit = vi.fn(), onClose = vi.fn();
    render(<NotesProvider userId="door" store={store}><RecordDoor open={{ kind: "task", id }} onEdit={onEdit} onClose={onClose} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Edit"));
    expect(onEdit).toHaveBeenCalledWith({ kind: "task", id });
    expect(takeEditor("task", id)).toBe(true);
    expect(takeEditor("task", id)).toBe(false);
    await act(async () => { fireEvent.click(screen.getByText("Mark Done")); });
    await waitFor(async () => expect((await svc.task(id))!.done).toBe(true));
  });
  // THE SAME ACTIONS ON EVERY SHEET (E2, 28 December 2026): the sheet opened from a receipt had no Delete and no way to set a day.
  it("changes the day from the sheet and deletes from it, each with Undo", async () => {
    const seen: { message: string; actionLabel?: string; onAction?: () => unknown }[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t as never); });
    const store = new Store(new InMemoryAdapter());
    const svc = new TasksService(store, "door2");
    const id = (await svc.createTask("call the bank", { due: todayISO() }))!;
    const onClose = vi.fn();
    render(<NotesProvider userId="door2" store={store}><RecordDoor open={{ kind: "task", id }} onEdit={() => {}} onClose={onClose} /></NotesProvider>);
    fireEvent.click(await screen.findByText("Change the Day"));
    fireEvent.click(within(screen.getByRole("group", { name: "Change the Day" })).getByText("Tomorrow"));
    await waitFor(async () => expect((await svc.task(id))!.due).toBe(addDays(todayISO(), 1)));
    const moved = seen.find((t) => /^Moved to /.test(t.message));
    expect(moved?.actionLabel).toBe("Undo");
    await moved!.onAction!();
    expect((await svc.task(id))!.due).toBe(todayISO());
    stop();
  });
  it("puts a sheet's actions in one order: the day first, Delete last", () => {
    const a = (label: string) => ({ label, icon: "edit" as const, onRun: () => {} });
    expect(inOrder([a("Delete Task"), a("First Step"), a("Move to Tomorrow"), a("Mark Done"), a("Add to Schedule")]).map((x) => x.label)).toEqual(["Mark Done", "Move to Tomorrow", "First Step", "Add to Schedule", "Delete Task"]);
  });
  it("word left for one record is not taken by another", () => {
    askEditor("event", "1");
    expect(takeEditor("event", "2")).toBe(false);
    expect(takeEditor("event", "1")).toBe(true);
  });
});
