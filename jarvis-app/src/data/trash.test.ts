// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "../tasks/TasksService";
import { PeopleService } from "../people/PeopleService";
import { TRASH_DAYS, withTrash, withoutTrash } from "./trash";
import { ChatService } from "../chat/ChatService";
import { MemoryFileStore, SupabaseFileStore } from "../files/FileStore";

// M050 "Confirm > Move to trash > Restore available".
const U = "u-trash";
const rig = () => { const store = new Store(new InMemoryAdapter()); return { store, trash: withTrash(store, null, U), tasks: new TasksService(store, U) }; };

/** The four calls the trash makes on scalar_setting, over a Map. `down` answers every one with an error, as no signal does. */
function account() {
  const rows = new Map<string, { value: unknown; at: number }>();
  const state = { down: false };
  const table = () => {
    let del = false; let key: string | null = null; let before: number | null = null;
    const q: Record<string, unknown> = {
      upsert: async (r: { key: string; value: unknown }) => { if (state.down) return { error: new Error("no signal") }; rows.set(r.key, { value: r.value, at: Date.now() }); return { error: null }; },
      select: () => q, delete: () => { del = true; return q; },
      eq: (c: string, v: string) => { if (c === "key") key = v; return q; }, like: () => q,
      lt: (_c: string, v: string) => { before = Date.parse(v); return q; },
      then: (done: (r: unknown) => void) => {
        if (state.down) { done({ data: null, error: new Error("no signal") }); return; }
        const hit = (k: string, r: { at: number }) => (key === null || k === key) && (before === null || r.at < before);
        if (del) { for (const [k, r] of [...rows]) if (hit(k, r)) rows.delete(k); done({ data: null, error: null }); return; }
        done({ data: [...rows].filter(([k, r]) => hit(k, r)).map(([, r]) => ({ value: r.value })), error: null });
      },
    };
    return q;
  };
  return { rows, state, client: { from: table } as never };
}

describe("the trash", () => {
  beforeEach(() => localStorage.clear());

  it("a deleted task waits, and Restore brings the same record back under the same id", async () => {
    const { trash, tasks } = rig();
    const id = await tasks.createTask("Call the plumber", { due: null, notes: "Side gate" });
    await tasks.deleteTask(id!);
    expect(await tasks.listTasks()).toEqual([]);
    const [entry] = await trash.list();
    expect(entry).toMatchObject({ id, entityType: "task" });
    await trash.restore(entry!);
    expect((await tasks.listTasks())[0]).toMatchObject({ id, data: { text: "Call the plumber", notes: "Side gate" } });
    expect(await trash.list()).toEqual([]);
  });

  it("an Undo takes it out again, and Delete Forever leaves nothing", async () => {
    const { store, trash } = rig();
    const people = new PeopleService(store, U);
    const a = await people.create({ name: "Sam", group: "contacts" });
    const was = (await store.read(U, a!))!;
    await store.delete(U, a!);
    await store.create(U, "person", was.data, a!);
    expect(await trash.list()).toEqual([]);
    await store.delete(U, a!);
    await trash.forget(a!);
    expect(await trash.list()).toEqual([]);
  });

  it("keeps no copy of a type outside the list, of a rollback, or past its days", async () => {
    const { store, trash } = rig();
    await store.delete(U, await store.create(U, "chat_message", { text: "hi" }));
    const t = await store.create(U, "task", { text: "Imported" });
    await withoutTrash(() => store.delete(U, t));
    expect(await trash.list()).toEqual([]);
    await trash.keep({ id: "old", entityType: "task", data: { text: "Old" }, deletedAt: new Date(Date.now() - (TRASH_DAYS + 1) * 86_400_000).toISOString() });
    expect(await trash.list()).toEqual([]);
  });

  it("with an account the copy lives there, and one deleted offline goes up when the signal is back", async () => {
    const a = account();
    const store = new Store(new InMemoryAdapter());
    const trash = withTrash(store, a.client, U);
    a.state.down = true;
    const id = await store.create(U, "task", { text: "Buy tape" });
    await store.delete(U, id);
    await vi.waitFor(() => expect(localStorage.getItem("jarvis.trash.v1." + U)).toContain("Buy tape"));
    await expect(trash.list(), "never Empty about a trash it could not read").rejects.toThrow();
    a.state.down = false;
    expect((await trash.list()).map((e) => e.id)).toEqual([id]);
    expect([...a.rows.keys()]).toEqual(["trash." + id]);
    expect(localStorage.getItem("jarvis.trash.v1." + U)).toBe("[]");
  });
});

// WHAT A MESSAGE CARRIED GOES WHEN THE MESSAGE IS GONE FOR GOOD, AND NOT BEFORE (27 December 2026). The record of his 34 lines said it:
// "One that ages out of the Trash after 30 days leaves its file in storage. Not cleaned up yet."
describe("the file a deleted message carried", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());
  const DAY = 86_400_000;
  /** Only the clock is stubbed, and it starts at the real now: no date is written down here. */
  const later = (days: number) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + days * DAY); };

  /** A conversation, its storage and the Trash, with one message that carries a picture, deleted the way the message menu deletes it. */
  async function deleted(a: ReturnType<typeof account> | null = null, files: { name: string; mime: string; path?: string }[] = [{ name: "receipt.png", mime: "image/png", path: `${U}/m/receipt.png` }]) {
    const store = new Store(new InMemoryAdapter());
    const trash = withTrash(store, a ? a.client : null, U);
    const chat = new ChatService(store, U);
    const go = vi.fn(async (_id: string) => {});
    trash.dropsFiles(go);
    const id = await chat.append({ role: "user", text: "Here is the receipt", ...(files.length ? { files } : {}) });
    const was = (await chat.remove(id))!;
    await trash.keep({ id, entityType: "chat_message", data: was.data as never, deletedAt: new Date().toISOString() });
    return { store, trash, chat, go, id, was };
  }

  it("stays while the message waits in the Trash, and a Restore inside the thirty days keeps it", async () => {
    const { trash, chat, go, id } = await deleted();
    later(TRASH_DAYS - 1);
    await trash.tidy();
    const [entry] = await trash.list();
    expect(entry).toMatchObject({ id, entityType: "chat_message" });
    await trash.restore(entry!);
    await trash.tidy();
    expect((await chat.list()).map((m) => m.data.files?.[0]?.name)).toEqual(["receipt.png"]);
    // Past the day it would have aged out on, and it is still his: the file was never asked to go.
    later(TRASH_DAYS + 5);
    await trash.tidy();
    await vi.waitFor(() => expect(trash.filesOwed()).toEqual([]));
    expect(go).not.toHaveBeenCalled();
  });

  it("an Undo keeps it too", async () => {
    const { trash, chat, go, id, was } = await deleted();
    await chat.putBack(was).then(() => trash.forget(id));
    later(TRASH_DAYS + 1);
    await trash.tidy();
    expect(go).not.toHaveBeenCalled();
    expect(trash.filesOwed()).toEqual([]);
  });

  it("is removed once the message ages out on this phone, once", async () => {
    const { trash, go, id } = await deleted();
    later(TRASH_DAYS + 1);
    await trash.tidy();
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith(id));
    await vi.waitFor(() => expect(trash.filesOwed()).toEqual([]));
    expect(await trash.list()).toEqual([]);
    await trash.tidy();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("is removed once the message ages out of the account's Trash, and a message that carried nothing asks for nothing", async () => {
    const a = account();
    const { trash, go, id } = await deleted(a);
    const plain = await deleted(a, []);
    expect([...a.rows.keys()].sort()).toEqual(["trash." + id, "trash." + plain.id].sort());
    later(TRASH_DAYS + 1);
    await trash.tidy();
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith(id));
    expect(go).toHaveBeenCalledTimes(1);
    expect(a.rows.size).toBe(0);
    expect(plain.go).not.toHaveBeenCalled();
  });

  it("a file that will not go does not hold up the purge, and is asked again at the next look", async () => {
    const a = account();
    const { trash, go, id } = await deleted(a);
    go.mockRejectedValueOnce(new Error("storage did not answer"));
    later(TRASH_DAYS + 1);
    await trash.tidy();
    await vi.waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    // The message is gone for good all the same, and the Trash reads as empty.
    expect(a.rows.size).toBe(0);
    expect(await trash.list()).toEqual([]);
    await vi.waitFor(() => expect(go).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(trash.filesOwed()).toEqual([]));
  });

  it("what is owed outlives the app closing: a new visit removes it", async () => {
    const a = account();
    const first = await deleted(a);
    first.go.mockRejectedValue(new Error("storage did not answer"));
    later(TRASH_DAYS + 1);
    await first.trash.tidy();
    await vi.waitFor(() => expect(first.go).toHaveBeenCalled());
    expect(first.trash.filesOwed()).toEqual([first.id]);
    // The app is opened again: a new store, a new Trash, the same phone.
    const store = new Store(new InMemoryAdapter());
    const trash = withTrash(store, a.client, U);
    const go = vi.fn(async (_id: string) => {});
    trash.dropsFiles(go);
    await trash.tidy();
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith(first.id));
    await vi.waitFor(() => expect(trash.filesOwed()).toEqual([]));
  });

  it("an aged copy that could not be read is not cleared, so no file is left behind unknown", async () => {
    const a = account();
    const { trash, go, id } = await deleted(a);
    later(TRASH_DAYS + 1);
    a.state.down = true;
    await trash.tidy();
    expect(a.rows.has("trash." + id)).toBe(true);
    expect(go).not.toHaveBeenCalled();
    a.state.down = false;
    await trash.tidy();
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith(id));
    expect(a.rows.size).toBe(0);
  });

  it("Delete Forever removes it, and never before the copy itself is gone", async () => {
    const a = account();
    const { trash, go, id } = await deleted(a);
    const [entry] = await trash.list();
    a.state.down = true;
    await expect(trash.gone(entry!)).rejects.toThrow();
    expect(go, "the copy is still in the Trash, so the file is still his").not.toHaveBeenCalled();
    expect(trash.filesOwed()).toEqual([]);
    a.state.down = false;
    await (await trash.gone(entry!)).settled;
    expect(go).toHaveBeenCalledWith(id);
    expect(trash.filesOwed()).toEqual([]);
    expect(await trash.list()).toEqual([]);
  });

  it("a message that is back in the conversation is never asked for its file, whatever was owed", async () => {
    const { trash, chat, go, was } = await deleted();
    const [entry] = await trash.list();
    go.mockRejectedValueOnce(new Error("storage did not answer"));
    await (await trash.gone(entry!)).settled;
    expect(trash.filesOwed()).toEqual([entry!.id]);
    // The Undo that was still on the screen is tapped after Delete Forever.
    await chat.putBack(was);
    await trash.tidy();
    await vi.waitFor(() => expect(trash.filesOwed()).toEqual([]));
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("the real shelf loses the picture only then, and storage that fails says so to the one caller that asks", async () => {
    const shelf = new MemoryFileStore(U);
    const store = new Store(new InMemoryAdapter());
    const trash = withTrash(store, null, U);
    trash.dropsFiles((id) => shelf.clear(id));
    const chat = new ChatService(store, U);
    const id = await chat.append({ role: "user", text: "The floor plan" });
    const up = await shelf.upload(id, new File([new Uint8Array([1, 2, 3])], "plan.pdf", { type: "application/pdf" }));
    await chat.keepFiles(id, [{ name: up.name, mime: up.mime, path: up.path }]);
    const was = (await chat.remove(id))!;
    await trash.keep({ id, entityType: "chat_message", data: was.data as never, deletedAt: new Date().toISOString() });
    await trash.tidy();
    expect(await shelf.url(up.path), "in the Trash: still there").not.toBeNull();
    later(TRASH_DAYS + 1);
    await trash.tidy();
    await vi.waitFor(async () => expect(await shelf.url(up.path)).toBeNull());

    const bucket = { list: vi.fn(async () => ({ data: [{ name: "a.png" }], error: null as Error | null })), remove: vi.fn(async () => ({ error: new Error("busy") as Error | null })) };
    const real = new SupabaseFileStore({ storage: { from: () => bucket } } as never, "uid-9");
    await expect(real.clear("m1")).rejects.toThrow();
    bucket.remove.mockResolvedValueOnce({ error: null });
    await expect(real.clear("m1")).resolves.toBeUndefined();
    expect(bucket.remove).toHaveBeenLastCalledWith(["uid-9/m1/a.png"]);
    bucket.list.mockResolvedValueOnce({ data: null as never, error: new Error("no signal") });
    await expect(real.clear("m1")).rejects.toThrow();
  });
});

it("restores a deleted project’s filing after reloading without overwriting a later move", async () => {
  localStorage.clear();
  const { store, trash } = rig();
  const { ProjectsService } = await import("../projects/ProjectsService");
  const p = await store.create(U, "project", { title: "Example" });
  const tasks = await Promise.all(["", "another"].map(projectId => store.create(U, "task", { text: "Changed", projectId })));
  await new ProjectsService(store, U).remove(p, { project: { tasks: tasks.map(id => ({ id })) } });
  await trash.restore(JSON.parse(JSON.stringify((await trash.list())[0])));
  expect((await store.read(U, tasks[0]!))?.data).toMatchObject({ text: "Changed", projectId: p });
  expect((await store.read(U, tasks[1]!))?.data.projectId).toBe("another");
});

it("restores area order and decision links but leaves a refiled note alone", async () => {
  const { restoreFiling } = await import("./trashLinks");
  const { store } = rig();
  const t = await store.create(U, "task", { category: "b" });
  const n = await store.create(U, "note", { category: "c" });
  const d = await store.create(U, "decision_record", {});
  await restoreFiling(store, U, "a", { area: { tasks: [{ id: t, categories: ["a", "b"] }], notes: [{ id: n, category: "a" }], events: [], projects: [], people: [] } });
  expect((await store.read(U, t))?.data).toMatchObject({ category: "a", extraCategories: ["b"] });
  expect((await store.read(U, n))?.data.category).toBe("c");
  await restoreFiling(store, U, "p", { person: { tasks: [], decisions: [{ id: d, label: "Example" }] } });
  expect((await store.read(U, d))?.data.linkedId).toBe("p");
});

it("can finish the links after a failed restore without recreating the goal or undoing later edits", async () => {
  localStorage.clear();
  const { store, trash } = rig();
  const { GoalService } = await import("../life/GoalService");
  const goal = await store.create(U, "goal", { title: "Goal" });
  const project = await store.create(U, "project", { title: "Plan" });
  await new GoalService(store, U).remove(goal, { goal: { projects: [{ id: project }] } });
  const [entry] = await trash.list();
  const update = vi.spyOn(store, "update").mockRejectedValueOnce(new Error("Offline"));
  await expect(trash.restore(entry!)).rejects.toThrow("Offline");
  update.mockRestore();
  const [retry] = await trash.list();
  expect(retry?.retryFiling).toBe(true);
  await store.update(U, goal, { title: "Edited since restore" });
  await trash.restore(JSON.parse(JSON.stringify(retry)));
  expect((await store.read(U, goal))?.data.title).toBe("Edited since restore");
  expect((await store.read(U, project))?.data.goalId).toBe(goal);
  expect(await trash.list()).toHaveLength(0);
});
