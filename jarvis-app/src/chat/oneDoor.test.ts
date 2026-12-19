import { describe, it, expect } from "vitest";
import { readWhatNow, whatNowAnswer, readFind, findAnswer } from "./oneDoor";
import { runSearch } from "../search/search";
import type { TaskItem } from "../tasks/TasksService";

// The remodel, stage 1 (Alfred's audit on Dave's order, 2026-12-19): "What should I do now is the Briefing's job and the talk
// bar's job." "Asking is searching now. The talk bar does it." Both answer from the records, with no model.
const today = new Date().toISOString().slice(0, 10);
const task = (id: string, text: string, due?: string): TaskItem => ({ id, data: { text, done: false, ...(due ? { due } : {}) } } as unknown as TaskItem);

describe("the one door", () => {
  it("reads what-now in the ways people ask it", () => {
    for (const q of ["What should I do now?", "what now", "What should I work on next", "what's my next task"]) expect(readWhatNow(q), q).toBe(true);
    expect(readWhatNow("What should I eat")).toBe(false);
  });

  it("answers what-now with the Focus sheet's pick and its reason", () => {
    const a = whatNowAnswer([task("a", "Call the plumber", today), task("b", "Someday thing")], today);
    expect(a.text).toBe("Do This Next · Due Today");
    expect(a.refs).toEqual([{ kind: "task", id: "a", label: "Call the plumber" }]);
    expect(whatNowAnswer([], today).text).toBe("Nothing Open · You're Clear");
  });

  it("reads a search, and leaves a bare Find as a capture", () => {
    expect(readFind("Search plumber")).toBe("plumber");
    expect(readFind("search for the invoice")).toBe("invoice");
    expect(readFind("Where did I put my passport?")).toBe("passport");
    expect(readFind("Find the passport")).toBeNull();
  });

  it("answers a search with every hit as a ref the thread opens", () => {
    const r = runSearch("plumber", { tasks: [task("a", "Call the plumber")], events: [], notes: [], people: [], projects: [], accounts: [], goals: [], categories: [] });
    expect(findAnswer(r, "plumber")).toEqual({ text: "1 Found", refs: [{ kind: "task", id: "a", label: "Call the plumber" }] });
    const none = runSearch("zzz", { tasks: [], events: [], notes: [], people: [], projects: [], accounts: [], goals: [], categories: [] });
    expect(findAnswer(none, "zzz").text).toBe('Nothing Matching "Zzz"');
  });
});
