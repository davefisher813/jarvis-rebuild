// WHAT A CHANGE IS MADE OF (build.ts), where the rest of the chat leans on it: a paper that is read is one card only when everything on it is new (his order, 26
// December 2026), and his own words kept as he said them are a name he can read and the whole of what he said.
import { describe, expect, it } from "vitest";
import { addsOf, filedAs } from "./build";
import type { AppChange } from "./tools/changes";

describe("what a paper adds, apart from what it would change", () => {
  it("a task it asks for is one thing on the card, with its day and its person", () => {
    const a = addsOf({ kind: "create_task", text: "Pay the entry fee", due: "2027-03-01", priority: "high", personId: "p1", personName: "Kim Lee" });
    expect(a).toEqual({ plan: [{ kind: "task", title: "Pay the entry fee", result: { kind: "task", title: "Pay the entry fee", date: "2027-03-01", priority: "high", personId: "p1" }, write: { raw: "Pay the entry fee" } }], names: { p1: "Kim Lee" } });
  });
  it("what is a plan already joins it as it is", () => {
    const save: AppChange = { kind: "save", plan: [{ kind: "event", title: "Game 1", result: { kind: "event", title: "Game 1", date: "2027-03-01", start: "18:00" } }] };
    expect(addsOf(save)).toEqual({ plan: save.plan, names: {} });
  });
  it("anything that touches what he has already is never folded in with it", () => {
    expect(addsOf({ kind: "delete_tasks", tasks: [] } as unknown as AppChange)).toBeNull();
    expect(addsOf({ kind: "edit", of: "event", items: [{ id: "e", title: "Practice" }], set: { act: "done" } } as unknown as AppChange)).toBeNull();
  });
});

describe("his words kept as he said them", () => {
  const one = (c: AppChange) => (c.kind === "save" ? c.plan[0]! : null)!;
  it("a task is named by its first line, and the rest goes under it", () => {
    const t = one(filedAs("task", "Book me a flight to Boston\nmorning if there is one"));
    expect(t.title).toBe("Book a Flight to Boston");
    expect(t.write).toMatchObject({ raw: "Book me a flight to Boston\nmorning if there is one", details: "Book me a flight to Boston\nmorning if there is one" });
  });
  it("several lines are several tasks, and one note", () => {
    const c = filedAs("task", ["call Kim", "order shirts"]), n = filedAs("note", ["call Kim", "order shirts"]);
    expect(c.kind === "save" && c.plan.map((p) => p.title)).toEqual(["Call Kim", "Order Shirts"]);
    expect(n.kind === "save" && n.plan).toHaveLength(1);
    expect(one(n).result).toMatchObject({ notes: "call Kim\norder shirts" });
  });
});
