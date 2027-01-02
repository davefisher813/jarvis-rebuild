import { describe, expect, it, vi } from "vitest";
import type { PlannedSave } from "../../paste/smartPaste";
import { world } from "./world.test.kit";
import { executeProposal, type Executed } from "./execute";

const ok = (r: Executed) => {
  if (!r.ok) throw new Error(r.message);
  return r;
};
const taskLine = (title: string): PlannedSave => ({ kind: "task", title, result: { kind: "task", title, date: "2026-12-29" }, write: { raw: title } });

describe("a receipt describes the records, even when the preview is stale", () => {
  it("uses each persisted title and date, and retries only the failed entry", async () => {
    const w = world();
    const create = w.tasks.createTask.bind(w.tasks);
    vi.spyOn(w.tasks, "createTask").mockImplementation(async (title, opts, id) => {
      if (title === "Middle") return null;
      return create(`Final ${title}`, { ...opts, due: title === "Last" ? null : "2026-12-30" }, id);
    });
    const r = ok(await w.run({ kind: "save", plan: ["First", "Middle", "Last"].map(taskLine) }));
    expect(r.receipt).toBe("Saved 2 Tasks\n\nFinal First\nDue Wed, Dec 30\n\nFinal Last\nNot Saved: Middle");
    expect(r.refs.map((x) => x.label)).toEqual(["Final First", "Final Last"]);
    expect(r.written?.map((p) => p.write?.id)).toEqual(r.refs.map((x) => x.id));
    expect(r.rest).toMatchObject({ kind: "save", plan: [{ title: "Middle" }] });
    expect(await w.undo(r.kept)).toEqual([]);
    expect(await w.tasks.listTasks()).toHaveLength(0);
  });

  it("never combines two distinct rows that happen to share words", async () => {
    const w = world();
    const r = ok(await w.run({ kind: "save", plan: [taskLine("Review"), taskLine("Review")] }));
    expect(r.receipt).toBe("Saved 2 Tasks\n\nReview\nDue Tue, Dec 29\n\nReview\nDue Tue, Dec 29");
    expect(new Set(r.refs.map((x) => x.id)).size).toBe(2);
  });

  it("says which tasks failed when none landed", async () => {
    const w = world();
    vi.spyOn(w.tasks, "createTask").mockRejectedValue(new Error("unavailable"));
    expect(await w.run({ kind: "save", plan: ["First", "Last"].map(taskLine) })).toMatchObject({
      ok: false, message: "Couldn't Save · Check Your Connection\nNot Saved: First\nNot Saved: Last",
    });
    expect(await w.tasks.listTasks()).toHaveLength(0);
  });

  it("a direct task write and its update also read back the saved name", async () => {
    const w = world();
    const r = ok(await executeProposal({ kind: "create_task", text: "  First  " }, w.deps));
    expect(r.receipt).toBe("Added: First");
    expect(r.refs[0]!.label).toBe("First");
    const u = ok(await executeProposal({ kind: "update_task", taskId: r.refs[0]!.id, title: "Preview", basis: { text: "First", due: null, done: false, priority: null }, change: { done: true } }, w.deps));
    expect(u.receipt).toBe("Done: First");
    expect(u.refs[0]!.label).toBe("First");
  });

  it("retains Undo but marks a missing read-back as unverified", async () => {
    const w = world();
    vi.spyOn(w.deps.own!, "readSaved").mockResolvedValue(null);
    const r = ok(await w.run({ kind: "save", plan: [taskLine("Check")] }));
    expect(r.unverified).toBe(true);
    expect(r.kept).toBeDefined();
  });
});
