import { describe, expect, it } from "vitest";
import { playUndo, readUndo, undoSpec } from "./jobUndo";
import type { WriteDeps } from "./execute";
import type { TaskData } from "../../notes/types";

const before = { text: "Send the invoice", due: "2026-12-22", priority: "high", done: false, slips: 1 } as unknown as TaskData;
function deps(log: string[], ok = true): WriteDeps {
  const t = (name: string) => async (...a: unknown[]) => { log.push(`${name} ${JSON.stringify(a)}`); return ok; };
  return {
    task: async () => before, createTask: async () => "x", deleteTask: async (id) => { log.push(`deleteTask ${id}`); },
    restoreMove: t("restoreMove"), setDue: t("setDue"), completeTask: async () => ({ ok, rolled: false, changed: true }),
    restoreCompletion: t("restoreCompletion"), editText: t("editText"), setPriority: t("setPriority"),
    createDecision: async () => "d", removeDecision: async (id) => { log.push(`removeDecision ${id}`); },
  };
}

describe("a done job keeps its Undo as data", () => {
  it("an added task is removed, a saved decision is removed", async () => {
    const a = undoSpec({ kind: "create_task", text: "X" } as never, [{ kind: "task", id: "t1" }], null);
    const b = undoSpec({ kind: "capture_decision", decision: "Y" } as never, [{ kind: "decision", id: "d1" }], null);
    expect(a).toEqual({ kind: "delete_task", id: "t1" });
    expect(b).toEqual({ kind: "remove_decision", id: "d1" });
    const log: string[] = [];
    await playUndo(readUndo(JSON.parse(JSON.stringify(a)))!, deps(log));
    await playUndo(readUndo(JSON.parse(JSON.stringify(b)))!, deps(log));
    expect(log).toEqual(["deleteTask t1", "removeDecision d1"]);
  });

  it("a changed task gets back only the fields the change touched, as they were", async () => {
    const c = { kind: "update_task", taskId: "t2", title: "Send the invoice", basis: {}, change: { due: "2026-12-26", done: true } };
    const u = readUndo(JSON.parse(JSON.stringify(undoSpec(c as never, [{ kind: "task", id: "t2" }], before))))!;
    expect(u).toMatchObject({ kind: "restore_task", id: "t2", fields: ["due", "done"] });
    const log: string[] = [];
    await playUndo(u, deps(log));
    expect(log.map((l) => l.split(" ")[0])).toEqual(["restoreCompletion", "restoreMove"]);
    expect(log.join()).not.toMatch(/editText|setPriority/);
  });

  it("a step that will not go back throws, so the request stays done and the toast speaks", async () => {
    const u = { kind: "restore_task" as const, id: "t2", fields: ["priority" as const], before: { priority: "high" } as never };
    await expect(playUndo(u, deps([], false))).rejects.toThrow();
  });

  it("anything that is not one of the three shapes is no Undo, and an Undo too large to keep is not offered", () => {
    expect(readUndo(null)).toBeNull();
    expect(readUndo({ kind: "drop_table", id: "x" })).toBeNull();
    expect(readUndo({ kind: "restore_task", id: "x", fields: ["owner"], before: {} })).toBeNull();
    const huge = { ...before, text: "x".repeat(5000) } as TaskData;
    expect(undoSpec({ kind: "update_task", taskId: "t", change: { text: "y" } } as never, [], huge)).toBeNull();
  });
});
