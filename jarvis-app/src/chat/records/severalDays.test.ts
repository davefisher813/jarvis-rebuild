import { describe, expect, it } from "vitest";
import { asOne, eachDay } from "./severalDays";
import { readSpan } from "../askSpan";

// TWO DAYS IN ONE QUESTION (2 January 2027). "What do I have tomorrow and Monday" was answered with tomorrow alone.
describe("each day he names", () => {
  it("is asked by itself", () => {
    expect(eachDay("what do I have tomorrow and Monday")).toEqual({ asks: ["what do I have tomorrow", "what do I have monday"], or: false });
    expect(eachDay("am I free Friday, Saturday and Sunday")?.asks).toHaveLength(3);
    expect(eachDay("is practice Monday or Tuesday")).toEqual({ asks: ["is practice monday", "is practice tuesday"], or: true });
  });
  it("one day, a stretch and a change are not several", () => { for (const t of ["what do I have tomorrow", "what's between Monday and Wednesday", "Monday through Wednesday", "move practice from Monday to Tuesday", "every Monday and Wednesday"]) expect(eachDay(t), t).toBeNull(); });
  it("the answers stand under each other, and a day that had none leaves the question as it was", () => {
    const a = (text: string, id: string) => ({ kind: "answer" as const, text, refs: [{ kind: "event", id, label: text }] });
    expect(asOne([a("Tomorrow: Practice", "1"), a("Monday: Game", "2")], false)).toMatchObject({ text: "Tomorrow: Practice\nMonday: Game", refs: [{ id: "1" }, { id: "2" }] });
    expect(asOne([a("No \u00b7 Not on Monday", "1"), a("Yes \u00b7 Practice Is Tuesday", "2")], true)).toMatchObject({ text: "Yes \u00b7 Practice Is Tuesday" });
    expect(asOne([a("Tomorrow: Practice", "1"), null], false)).toBeNull();
  });
  it("a stretch is every day of it", () => {
    const today = "2026-12-26";
    expect(readSpan("what do i have between monday and wednesday", today)).toMatchObject({ from: "2026-12-28", to: "2026-12-30" });
    expect(readSpan("what's monday through friday look like", today)).toMatchObject({ from: "2026-12-28", to: "2027-01-01" });
  });
});
