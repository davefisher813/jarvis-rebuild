// @vitest-environment jsdom
// A REMINDER'S EDIT IS THE REMINDER'S EDITOR (27 December 2026). "Remind me every morning at 8 to stretch until June 1", then Open and Edit, opened
// the task's editor, which has no time, no rhythm and no end day on it: what he said could be changed nowhere he was sent.
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { askEditor } from "../core/openAs";
import { NotesProvider, useTasks } from "../data/NotesProvider";
import { addDays, todayISO } from "../schedule/calendar";
import type { TasksService } from "./TasksService";
import TasksFlow from "./TasksFlow";

let svc: TasksService, id = "";
const reminder = { time: "08:00", repeat: { kind: "daily" as const }, startDate: addDays(todayISO(), 1), until: addDays(todayISO(), 90) };
function Page({ steps, edit }: { steps?: { text: string; done: boolean }[]; edit: boolean }) {
  svc = useTasks();
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => { void (async () => {
    id = (await svc.createTask("Stretch", { reminder }))!;
    if (steps) await svc.setSteps(id, steps);
    if (edit) askEditor("task", id);
    setAt(id);
  })(); }, []);
  return at ? <TasksFlow openId={at} onOpenConsumed={() => {}} /> : null;
}
const open = (user: string, o: { steps?: { text: string; done: boolean }[]; edit: boolean }) => render(<NotesProvider userId={user}><Page {...o} /></NotesProvider>);
beforeEach(() => { localStorage.clear(); });

describe("a reminder opened from its receipt", () => {
  it("Edit is its own editor, with its time and its rhythm, and leaving it leaves the page as it was", async () => {
    open("u-rem-edit-1", { edit: true });
    expect(await screen.findByText("Edit Reminder")).toBeInTheDocument();
    expect(screen.queryByText("Edit Task")).toBeNull();
    expect(screen.getByDisplayValue("Stretch")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
    await waitFor(() => expect(screen.queryByText("Edit Reminder")).toBeNull());
    expect((await svc.task(id))?.reminder).toMatchObject(reminder);
  });
  it("what he changes there is saved, once, on the same reminder", async () => {
    open("u-rem-edit-2", { edit: true });
    fireEvent.change(await screen.findByDisplayValue("Stretch"), { target: { value: "Stretch and Breathe" } });
    fireEvent.click(screen.getByText("Save", { selector: ".sheet-bar-save" }));
    await waitFor(async () => expect((await svc.task(id))?.text).toBe("Stretch and Breathe"));
    await waitFor(() => expect(screen.queryByText("Edit Reminder")).toBeNull());
    expect((await svc.listTasks()).length).toBe(1); expect((await svc.task(id))?.reminder).toMatchObject({ time: "08:00", repeat: { kind: "daily" } });
  });
  it("from the record: Edit goes there, and nothing offers to move a day it does not have", async () => {
    open("u-rem-edit-3", { edit: false });
    expect(await screen.findByText("Tomorrow, 8:00 AM")).toBeInTheDocument();
    expect(screen.getByText("Every Day")).toBeInTheDocument(); expect(screen.queryByText("Move to Tomorrow")).toBeNull();
    fireEvent.click(screen.getByText("Edit", { selector: ".sheet-actions-pair button" }));
    expect(await screen.findByText("Edit Reminder")).toBeInTheDocument();
  });
  it("a task that has a reminder and more keeps the task's editor, and its reminder line opens the reminder's", async () => {
    open("u-rem-edit-4", { edit: false, steps: [{ text: "Warm up", done: false }] });
    fireEvent.click(await screen.findByLabelText("Reminder: Tomorrow, 8:00 AM"));
    expect(await screen.findByText("Edit Reminder")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
    await waitFor(() => expect(screen.queryByText("Edit Reminder")).toBeNull());
  });
});
