import { beforeEach, describe, expect, it, vi } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "./TasksService";
import { changeReminder, saveReminder } from "./reminderActions";
import { showToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";

vi.mock("../shared/toast", () => ({ showToast: vi.fn() }));
const last = () => vi.mocked(showToast).mock.lastCall?.[0];
const day = "2027-02-12", later = "2027-02-15";
const ring = { time: "10:00", startDate: day, repeat: { kind: "once" as const } };
const extra = { category: "work", due: day, receipt: "Reminder Set" };
const reload = async () => {};

async function setup() {
  const store = new Store(new InMemoryAdapter());
  const tasks = new TasksService(store, "u");
  const id = (await tasks.createReminder("Post letters", ring, "office"))!;
  return { tasks, id, store };
}

describe("a reminder from its list, Full Day, area or notification", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it("an offline change or addition says it still has to sync and keeps Undo", async () => {
    const { tasks, id, store } = await setup();
    vi.spyOn(store, "pending").mockReturnValue(true);
    await changeReminder(tasks, id, () => tasks.tickReminder(id, day), "Done · In Done for Today");
    expect(last()).toMatchObject({ message: "On This Device · Will Sync", actionLabel: "Undo" });
    await saveReminder(tasks, null, "Post letters", ring, extra, reload);
    expect(last()).toMatchObject({ message: "On This Device · Will Sync", actionLabel: "Undo" });
  });
  it("only removes the added row, even with another of the same name", async () => {
    const { tasks, id } = await setup();
    expect(await saveReminder(tasks, null, "Post letters", ring, extra, reload)).toBe(true);
    expect(await tasks.listTasks()).toHaveLength(2);
    expect(last()?.actionLabel).toBe("Undo");
    await last()!.onAction!();
    expect((await tasks.listTasks()).map(t => t.id)).toEqual([id]);
  });
  it("a refused save keeps every old field and has no success receipt", async () => {
    const { tasks, id, store } = await setup();
    const before = await tasks.task(id);
    vi.spyOn(store, "update").mockResolvedValueOnce(false);
    expect(await saveReminder(tasks, id, "Check orders", { ...ring, time: "12:00" }, extra, reload)).toBe(false);
    expect(last()?.message).toBe(WRITE_FAILED_MESSAGE);
    expect(await tasks.task(id)).toEqual(before);
    vi.spyOn(tasks, "createTask").mockResolvedValueOnce(null);
    expect(await saveReminder(tasks, null, "Check orders", ring, extra, reload)).toBe(false);
    expect(last()?.onAction).toBeUndefined();
  });
  it("undoes the edit in one piece while keeping later activity", async () => {
    const { tasks, id } = await setup();
    await saveReminder(tasks, id, "Get stamps", { ...ring, time: "12:00" }, extra, reload);
    expect(await tasks.task(id)).toMatchObject({ text: "Get stamps", category: "work", reminder: { time: "12:00" } });
    await tasks.pauseReminder(id, true);
    await last()!.onAction!();
    expect(await tasks.task(id)).toMatchObject({ text: "Post letters", category: "office", reminder: { ...ring, paused: true } });
  });
  it("undoes a one-time move including the due date but keeps a later rename", async () => {
    const { tasks, id } = await setup();
    await changeReminder(tasks, id, () => tasks.moveOccurrence(id, day, later, "14:00"), "Moved");
    expect(await tasks.task(id)).toMatchObject({ due: later, reminder: { startDate: later, time: "14:00" } });
    await tasks.editText(id, "Post invoices");
    await last()!.onAction!();
    expect(await tasks.task(id)).toMatchObject({ due: day, text: "Post invoices", reminder: ring });
  });
  it("keeps later snoozes and never offers Undo when a tick was refused", async () => {
    const { tasks, id, store } = await setup();
    vi.spyOn(store, "update").mockResolvedValueOnce(false);
    expect(await changeReminder(tasks, id, () => tasks.tickReminder(id, day), "Done")).toBe(false);
    expect(last()?.message).toBe(WRITE_FAILED_MESSAGE);
    await changeReminder(tasks, id, () => tasks.snoozeReminder(id, "11:00", day), "Snoozed");
    await tasks.snoozeReminder(id, "11:30", day);
    await last()!.onAction!();
    expect((await tasks.task(id))?.reminder?.snoozedTo).toBe("11:30");
    expect(last()?.error).toBe(true);
  });
  it("a tick and a reopen both have Undo without double counting", async () => {
    const { tasks, id } = await setup();
    await changeReminder(tasks, id, () => tasks.tickReminder(id, day), "Done");
    await last()!.onAction!();
    expect((await tasks.task(id))?.reminder?.lastDone).toBeUndefined();
    await tasks.tickReminder(id, day);
    await changeReminder(tasks, id, () => tasks.untickReminder(id), "Reopened");
    await last()!.onAction!();
    expect((await tasks.task(id))?.reminder).toMatchObject({ lastDone: day, doneCount: 1 });
  });
});
