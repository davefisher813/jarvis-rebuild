// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { noteReload, noteStart, startLines, starts, STARTS_KEY } from "./startNote";

const seen = (state: "visible" | "hidden") => { vi.spyOn(document, "visibilityState", "get").mockReturnValue(state); document.dispatchEvent(new Event("visibilitychange")); };

describe("why the app started", () => {
  beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
  it("a first start has nothing before it", () => { expect(noteStart(1000, "navigate")).toEqual({ at: 1000, why: "opened", before: null }); });
  it("put away and opened again is not a crash", () => { noteStart(1000, "navigate"); seen("hidden"); expect(noteStart(2000, "navigate").before).toBe("away"); });
  it("gone while it was in front is said as stopped while open: the exit to the Home Screen he saw", () => {
    noteStart(1000, "navigate"); seen("hidden"); seen("visible");
    expect(noteStart(2000, "navigate").before).toBe("stopped");
    expect(startLines()[0]!.parts).toContain("Had Stopped While Open");
  });
  it("an error first is said, and never its text", () => {
    noteStart(1000, "navigate"); window.dispatchEvent(new ErrorEvent("error", { error: new Error("dinner with Marco"), message: "dinner with Marco" }));
    expect(noteStart(2000, "navigate").before).toBe("error");
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Marco/);
  });
  it("the app's own reload names itself and is no crash; an old mark is not believed", () => {
    noteStart(1000, "navigate"); noteReload("deploy", 1500);
    expect(noteStart(2000, "reload")).toMatchObject({ why: "deploy", before: null });
    noteReload("worker", 3000);
    expect(noteStart(3000 + 61_000, "navigate").why).toBe("opened");
  });
  it("keeps twelve, newest first, and a barred store never stops the app", () => {
    for (let i = 1; i <= 15; i++) noteStart(i * 1000, "navigate");
    expect(starts()).toHaveLength(12); expect(starts()[0]!.at).toBe(15_000);
    localStorage.setItem(STARTS_KEY, "not json"); expect(starts()).toEqual([]);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    expect(() => noteStart(99_000, "navigate")).not.toThrow();
  });
});
