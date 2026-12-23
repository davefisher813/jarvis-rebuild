// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "../tasks/TasksService";
import { PeopleService } from "../people/PeopleService";
import { TRASH_DAYS, withTrash, withoutTrash } from "./trash";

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
        if (del) for (const [k, r] of [...rows]) if ((key === null || k === key) && (before === null || r.at < before)) rows.delete(k);
        done({ data: [...rows.values()].map((r) => ({ value: r.value })), error: null });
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
