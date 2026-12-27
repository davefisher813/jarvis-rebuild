import { describe, it, expect } from "vitest";
import { MAX_WIRE_TOOLS, READ_TOOL_NAMES, REF_PATTERN, TALK_TOOL_NAMES, TOOL_NAMES, TOOL_REGISTRY, WRITE_TOOL_NAMES, isToolName, wireTools } from "./registry";
import { validateInput } from "./validate";

// THE MENU (chat box order, 2026-10-24). The model is offered tools by name from this registry and nowhere else; these hold the registry
// itself to its shape and the wire list to what the proxy may build from it. It held nine tools until 26 December 2026, when a plain event had no tool
// and Dave was told so: "Think about it all now give it all the ability to do everything now." It is still a closed menu, and every write is still a card
// or his own words under his tiers.

describe("the registry", () => {
  it("defines every name it lists, once, under its own name", () => {
    expect(new Set(TOOL_NAMES).size).toBe(TOOL_NAMES.length);
    for (const n of TOOL_NAMES) expect(TOOL_REGISTRY[n].name, n).toBe(n);
    expect(Object.keys(TOOL_REGISTRY).sort()).toEqual([...TOOL_NAMES].sort());
  });

  it("reads are tier 0 and the writes are tier 1: the menu has nothing above a card", () => {
    expect([...READ_TOOL_NAMES, ...WRITE_TOOL_NAMES, ...TALK_TOOL_NAMES]).toEqual([...TOOL_NAMES]);
    for (const n of READ_TOOL_NAMES) expect(TOOL_REGISTRY[n].tier, n).toBe(0);
    for (const n of WRITE_TOOL_NAMES) expect(TOOL_REGISTRY[n].tier, n).toBe(1);
    // Asking him, handing off and taking back what this chat did: none of them changes a record by itself that he did not already say yes to.
    for (const n of TALK_TOOL_NAMES) expect(TOOL_REGISTRY[n].tier, n).toBeLessThanOrEqual(1);
    expect([...WRITE_TOOL_NAMES].sort()).toEqual(["add_bill", "add_to_note", "capture_decision", "create_event", "create_note", "create_reminder", "create_task", "delete_items", "draft_message", "keep_free", "log_expense", "log_health", "remember", "save_contact", "set_money", "start_project", "track_waiting", "update_event", "update_record", "update_task"]);
    expect([...TALK_TOOL_NAMES].sort()).toEqual(["hand_off", "offer_choices", "undo_change"]);
  });

  it("nothing sends: the one that writes to somebody else ends in a draft he sends himself", () => {
    expect(TOOL_NAMES.filter((n) => /send|post|pay_|transfer|purchase|buy/.test(n))).toEqual([]);
    expect(TOOL_REGISTRY.draft_message.description).toMatch(/nothing is ever sent/i);
  });

  it("a write names a record only by a ref, so the id rule covers it; a new task names nothing it was not handed", () => {
    const refFieldsOf = (n: keyof typeof TOOL_REGISTRY) => Object.entries((TOOL_REGISTRY[n].input_schema.properties ?? {}) as Record<string, { pattern?: string }>).filter(([, v]) => v.pattern === REF_PATTERN).map(([k]) => k);
    expect(refFieldsOf("update_task")).toEqual(["ref", "person_ref"]);
    expect(refFieldsOf("create_task")).toEqual(["person_ref"]);
    // The decision it takes the place of, and nothing else.
    expect(refFieldsOf("capture_decision")).toEqual(["replaces_ref"]);
    for (const n of ["update_task", "update_event", "update_record", "add_to_note"] as const) expect(TOOL_REGISTRY[n].input_schema.required, n).toContain("ref");
    // A field called an id, a name or a title is never how a record is pointed at.
    for (const n of WRITE_TOOL_NAMES) for (const k of Object.keys((TOOL_REGISTRY[n].input_schema.properties ?? {}) as object)) expect(k, `${n}.${k}`).not.toMatch(/(?:^|_)ids?$/);
  });

  it("every tool says what it does, says what it is doing while it runs, and takes a closed object", () => {
    for (const n of TOOL_NAMES) {
      const d = TOOL_REGISTRY[n];
      expect(d.description.length, n).toBeGreaterThan(40);
      expect(d.working, n).toMatch(/^[A-Z][^.]*[^.]$/); // one fragment, no full stop
      expect(d.input_schema.type, n).toBe("object");
      expect(d.input_schema.additionalProperties, n).toBe(false);
    }
  });

  it("a ref is a kind and an id, and nothing a model could not have been handed", () => {
    const re = new RegExp(REF_PATTERN);
    expect(re.test("task:abc-123_X")).toBe(true);
    expect(re.test("thread:18f3a")).toBe(true);
    for (const bad of ["task", "task:", ":abc", "tasks:abc", "task:a b", "task:abc:def", "TASK:abc", "task:" + "a".repeat(81), "task:../../etc"]) {
      expect(re.test(bad), bad).toBe(false);
    }
  });

  it("recognises its own names and nothing else", () => {
    expect(isToolName("search_items")).toBe(true);
    for (const bad of ["run_query", "constructor", "__proto__", "", 7, null, undefined]) expect(isToolName(bad), String(bad)).toBe(false);
  });
});

describe("wireTools: what the proxy may build the provider's list from", () => {
  it("gives the definition for each name, in the order asked, and only name, description and schema", () => {
    const list = wireTools(["get_schedule", "search_items"])!;
    expect(list.map((t) => t.name)).toEqual(["get_schedule", "search_items"]);
    expect(Object.keys(list[0]!).sort()).toEqual(["description", "input_schema", "name"]);
    expect(list[1]!.input_schema).toBe(TOOL_REGISTRY.search_items.input_schema);
  });

  it("refuses the whole list when anything is not on the menu", () => {
    expect(wireTools(["search_items", "run_query"])).toBeNull();
    expect(wireTools(["search_items", "search_items"])).toBeNull();
    expect(wireTools([])).toBeNull();
    expect(wireTools("search_items")).toBeNull();
    expect(wireTools({ 0: "search_items", length: 1 })).toBeNull();
    expect(wireTools([{ name: "search_items" }])).toBeNull();
  });

  it("is short: a list longer than the limit is refused even when every name is real", () => {
    expect(MAX_WIRE_TOOLS).toBeGreaterThanOrEqual(TOOL_NAMES.length);
    expect(wireTools(new Array(MAX_WIRE_TOOLS + 1).fill("search_items"))).toBeNull();
  });

  it("every tool in the menu accepts a plain valid call under its own schema", () => {
    const fine: Record<string, Record<string, unknown>> = {
      search_items: { query: "plumber" },
      read_document: { ref: "note:abc-123" },
      get_schedule: { from: "2026-10-26", to: "2026-10-30" },
      search_email: { query: "invoice", limit: 3 },
      recall_facts: { query: "dentist" },
      get_activity: {},
      create_task: { text: "Call the plumber", due: "2026-10-30", priority: "high", person_ref: "person:m1" },
      update_task: { ref: "task:t1", due: "2026-10-30", priority: "none" },
      capture_decision: { decision: "Use Ridgeline", why: "Best warranty", ruled_out: "Summit" },
      check_records: { question: "How much did I spend on gas this month?" },
      search_conversation: { words: "roof quote", from: "2026-10-01", who: "me", limit: 5 },
      read_conversation: { minutes: 30 },
      create_reminder: { text: "Take vitamins", time: "08:00", repeat: "daily" },
      create_event: { title: "Practice", date: "2026-10-30", start: "17:00", end: "18:30", repeat: "weekly", days: [5] },
      update_event: { ref: "event:e1", date: "2026-10-31", start: "18:00", scope: "this_one", on: "2026-10-30" },
      create_note: { title: "Camp", text: "Archery", items: ["canoes"] },
      add_to_note: { ref: "note:n1", lines: ["Tents"] },
      remember: { text: "The gate code is 4417" },
      log_expense: { merchant: "Shell", amount: 42.5, date: "2026-10-26" },
      add_bill: { vendor: "Electric", amount: 95, due: "2026-11-05", repeat: "monthly" },
      set_money: { what: "budget", name: "Food", amount: 500 },
      track_waiting: { side: "they_owe", who: "Marco", what: "the roof quote", due: "2026-10-30" },
      save_contact: { name: "Kim Lee", phone: "555 201 3344" },
      draft_message: { medium: "text", to: "Marco", body: "Running late" },
      start_project: { kind: "project", title: "Summer Camp", tasks: ["Book the field"] },
      update_record: { ref: "bill:b1", done: true },
      log_health: { metric: "bodyweight", value: 205 },
      keep_free: { label: "Kids", start: "18:00", end: "20:00", days: [1, 3] },
      delete_items: { refs: ["task:t1", "task:t2"] },
      hand_off: { job: "Book a table for four on Friday at 7" },
      offer_choices: { question: "Which Josh?", choices: [{ label: "Josh Rudd", means: "Text Josh Rudd" }, { label: "Josh Miller", means: "Text Josh Miller" }] },
      undo_change: { refs: ["message:m1"] },
    };
    expect(Object.keys(fine).sort()).toEqual([...TOOL_NAMES].sort());
    for (const n of TOOL_NAMES) expect(validateInput(TOOL_REGISTRY[n].input_schema, fine[n]), n).toBeNull();
  });
});
