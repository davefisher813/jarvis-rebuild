import { describe, expect, it } from "vitest";
import { InMemoryAdapter, Store } from "@core";
import { ChatService, type ChatMessage } from "./ChatService";
import type { ChatMessageData } from "./types";
import type { Ask } from "./ask";
import { bareOf } from "./bare";
import { doneGroups, doneWithoutAsking, recordRows } from "./record";

const NOW = Date.parse("2026-12-26T18:00:00Z"), ago = (mins: number) => new Date(NOW - mins * 60_000).toISOString();
const line = (id: string, role: "user" | "jarvis", text: string, mins: number, more: Partial<ChatMessageData> = {}): ChatMessage => ({ id, data: { role, text, ts: ago(mins), ...more } });
const add = (text: string) => JSON.stringify({ kind: "create_task", text, due: null, priority: null });
const did = (text: string, mins: number, ask: Partial<Ask> = {}, free = true): Partial<ChatMessageData> => ({ provenance: { kind: "records", ...(free ? { free: true as const } : {}), ask: { kind: "approval", state: "done", at: NOW - mins * 60_000, title: "Save This Task?", act: add(text), undo: "{}", ...ask } } });
const own = { own: true as const };

describe("what stands in While You Were Away (his picks W1 to W4)", () => {
  it("what he said and watched happen is on the record and is not news; what was done after he had gone is", () => {
    const rows = recordRows([line("u1", "user", "add milk", 60), line("a1", "jarvis", "Added: Milk", 60, did("Milk", 60, own)),
      // Said with no signal, and gone through by itself forty minutes on.
      line("u2", "user", "add eggs", 50), line("a2", "jarvis", "Added: Eggs", 10, did("Eggs", 10, own))], NOW);
    expect(rows.map((r) => [r.text, r.news, r.undo])).toEqual([["Added: Eggs", true, true], ["Added: Milk", false, true]]);
  });
  it("HAiGEN's own idea done under his grant is news; one he tapped is not, and neither is a card he turned down", () => {
    const rows = recordRows([line("u1", "user", "what's late", 5), line("a1", "jarvis", "Moved: Report", 5, did("Report", 5)), line("a2", "jarvis", "Added: Call Kim", 5, did("Call Kim", 5, {}, false)),
      line("a3", "jarvis", "Left it alone", 5, did("X", 5, { state: "declined" })), line("a4", "jarvis", "What Time?", 5, { provenance: { kind: "records", ask: { kind: "question", state: "done", at: NOW, title: "What Time?" } } })], NOW);
    expect(rows.map((r) => [r.m.id, r.news])).toEqual([["a2", false], ["a1", true]]);
  });
  it("one group for each thing he asked, the one finished last first, each in the order it was done", () => {
    const plan = { id: "p1" };
    const g = doneGroups([line("u1", "user", "add a and b", 60), line("p1", "jarvis", "Add a and b", 60, { provenance: { kind: "records", plan: { title: "Add a and b", n: 2 } } }),
      line("j2", "jarvis", "Added: B", 59, did("B", 20, { ...own, plan: { ...plan, n: 1 } })), line("j1", "jarvis", "Added: A", 60, did("A", 59, { ...own, plan: { ...plan, n: 0 } })),
      line("u2", "user", "add c", 40), line("a2", "jarvis", "Added: C", 40, did("C", 40, own))], NOW);
    expect(g.map((x) => [x.title, x.rows.map((r) => r.text)])).toEqual([["Add a and b", ["Added: A", "Added: B"]], ["Added: C", ["Added: C"]]]);
    expect(g[0]!.at).toBe(NOW - 20 * 60_000);
  });
  it("a message made ready is prepared, never sent; what an agent brought back while he was gone is there with who", () => {
    const [kim, fields] = recordRows([line("u1", "user", "find a field", 200), line("h1", "jarvis", "Handed to your team", 200, { provenance: { kind: "team", hand: { job: "Find a field in Tampa", why: "past", key: "k", state: "answered", who: "Alfred", at: NOW - 100 * 60_000 } } }),
      line("a1", "jarvis", "Draft for Kim Lee · Not sent\n\nHi Kim", 90, did("x", 90, { act: JSON.stringify({ kind: "draft_message", personId: "p", name: "Kim Lee", email: "", subject: "", body: "Hi Kim" }) }, false))], NOW);
    expect(kim).toMatchObject({ text: "Prepared · Draft for Kim Lee", rest: [] });
    expect(fields).toMatchObject({ text: "Find a field in Tampa", rest: ["Alfred Answered"], news: true, undo: false });
  });
  it("one he took back says so and offers nothing more", () => {
    const [r] = recordRows([line("a1", "jarvis", "Undone · Nothing Is Saved", 5, did("Milk", 5, { ...own, state: "undone", undo: undefined as never }))], NOW);
    expect(r).toMatchObject({ text: "Undone · Nothing Is Saved", undo: false, news: false });
  });
  it("done without asking: his own words and his grant, never a card he tapped, never one he took back", () => {
    const rows = doneWithoutAsking([line("a1", "jarvis", "Saved: Dinner\nFri 7 PM", 50, did("Dinner", 50, own)), line("a2", "jarvis", "Moved: Report", 40, did("Report", 40)), line("a3", "jarvis", "Added: Call Kim", 30, did("Call Kim", 30, {}, false)),
      line("a4", "jarvis", "Undone · Milk", 20, did("Milk", 20, { ...own, state: "undone" }))], NOW);
    expect(rows.map((r) => r.text)).toEqual(["Moved: Report", "Saved: Dinner"]);
  });
});

// R1, his pick: "Keep minimal receipts". A chat he deletes takes his words and the way back with it; that something was changed stays.
describe("the bare record a deleted line leaves", () => {
  it("says what kind of thing was done and nothing of what it said", () => {
    const of = (act: object, state: Ask["state"] = "done") => bareOf("m1", { role: "jarvis", text: "Added: Call the lawyer", ts: ago(1), provenance: { kind: "records", ask: { kind: "approval", state, at: NOW, title: "Call the lawyer?", act: JSON.stringify(act) } } });
    expect(of({ kind: "create_task", text: "Call the lawyer" })).toEqual({ text: "Task Added", operation: { id: "m1", tool: "own", state: "saved" } });
    expect(of({ kind: "save", plan: [{ kind: "event", title: "Lawyer" }] })!.text).toBe("Event Added");
    expect(of({ kind: "save", plan: [{ kind: "event" }, { kind: "task" }] })!.text).toBe("2 Things Saved");
    expect(of({ kind: "move_event" }, "undone")).toEqual({ text: "Event Moved", operation: { id: "m1", tool: "own", state: "undone" } });
    expect(of({ kind: "create_task", text: "x" }, "open")).toBeNull();
    expect(bareOf("m2", { role: "jarvis", text: "2 Things Late", ts: ago(1), provenance: { kind: "records" } })).toBeNull();
  });
  it("a deleted chat keeps one for each change, with no word of his in it, and an open card goes with the chat", async () => {
    const store = new Store(new InMemoryAdapter()), all = new ChatService(store, "u"), chat = all.in("c1");
    await chat.append({ role: "user", text: "add call the lawyer" });
    await chat.append({ role: "jarvis", text: "Added: Call the Lawyer", ...did("Call the Lawyer", 1, own) });
    await chat.append({ role: "jarvis", text: "Delete This Task?", ...did("Buy milk", 1, { ...own, state: "open" }) });
    expect(await all.asks()).toHaveLength(1);
    await all.deleteThread("c1");
    expect(await all.list()).toEqual([]);
    expect(await all.asks()).toEqual([]);
    const kept = await all.receipts();
    expect(kept.map((m) => m.data.text)).toEqual(["Task Added"]);
    expect(JSON.stringify(kept)).not.toMatch(/lawyer|milk|undo/i);
    // It is still on the record, with nothing to open and nothing to take back.
    expect(recordRows(kept, Date.now()).map((r) => [r.text, r.undo, r.news])).toEqual([["Task Added", false, false]]);
  });
  it("one message deleted from its menu keeps its own, and put back it is there once", async () => {
    const store = new Store(new InMemoryAdapter()), chat = new ChatService(store, "u");
    const id = await chat.append({ role: "jarvis", text: "Added: Call the Lawyer", ...did("Call the Lawyer", 1, own) });
    const was = await chat.remove(id);
    expect((await chat.receipts()).map((m) => [m.data.text, m.data.stoodFor])).toEqual([["Task Added", id]]);
    await chat.putBack(was!);
    expect(await chat.receipts()).toEqual([]);
    expect((await chat.list()).map((m) => m.data.text)).toEqual(["Added: Call the Lawyer"]);
  });
});

it("expires a result at exactly 365 days from resolution even before the server sweep", () => {
  const m = line("r", "jarvis", "Added", 10, did("Task", 0));
  expect(recordRows([m], NOW + 365 * 86400000 - 1)).toHaveLength(1);
  expect(recordRows([m], NOW + 365 * 86400000)).toHaveLength(0);
});
