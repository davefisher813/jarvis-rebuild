// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { ToolLimits } from "./limits";
import { READ_TOOL_NAMES, TALK_TOOL_NAMES, TOOL_NAMES, WRITE_TOOL_NAMES, type ToolName } from "./registry";
import { fromTheFirstNine, TOOL_GROUPS } from "./toolGroups";

// HIS SWITCHES OVER THE CHAT'S TOOLS (26 December 2026). One to a kind of work. A tool that is in no group is one he could never turn off, and one in two
// is one he could turn off and still have.

describe("the switches", () => {
  it("every tool is in exactly one group", () => {
    const all = TOOL_GROUPS.flatMap((g) => [...g.tools]);
    expect([...all].sort()).toEqual([...TOOL_NAMES].sort());
    expect(new Set(all).size).toBe(all.length);
  });
  it("a group that only reads holds no write", () => {
    for (const g of TOOL_GROUPS) for (const t of g.tools) expect((WRITE_TOOL_NAMES as readonly string[]).includes(t), `${g.key}: ${t}`).toBe(!g.reads);
    expect(TOOL_GROUPS.filter((g) => g.reads).flatMap((g) => [...g.tools]).sort()).toEqual([...READ_TOOL_NAMES, ...TALK_TOOL_NAMES].sort());
  });
});

describe("what he had turned off before there were more than nine", () => {
  beforeEach(() => localStorage.clear());
  const kept = (blocked: ToolName[], v?: number) => { localStorage.setItem("k", JSON.stringify({ ...(v ? { v } : {}), blocked, until: 0, count: 5 })); const l = new ToolLimits("k"); return (n: ToolName) => l.allows(n, l.version); };

  it("tasks turned off then keeps reminders off now: a new tool never opens a door he had closed", () => {
    const may = kept(["create_task"]);
    for (const n of ["create_task", "update_task", "create_reminder"] as const) expect(may(n), n).toBe(false);
    for (const n of ["create_event", "remember", "search_items"] as const) expect(may(n), n).toBe(true);
  });
  it("all nine off is everything off, and nothing off is nothing off", () => {
    expect(fromTheFirstNine(["search_items", "read_document", "get_schedule", "search_email", "recall_facts", "get_activity", "create_task", "update_task", "capture_decision"]).sort()).toEqual([...TOOL_NAMES].sort());
    expect(fromTheFirstNine([])).toEqual([]);
  });
  it("one written since is read as it says, tool by tool", () => {
    const may = kept(["create_task"], 2);
    expect(may("create_task")).toBe(false); expect(may("create_reminder")).toBe(true);
  });
  it("a record that cannot be read turns everything off", () => {
    localStorage.setItem("k", "{not json"); const l = new ToolLimits("k");
    for (const n of TOOL_NAMES) expect(l.allows(n, l.version), n).toBe(false);
  });
});
