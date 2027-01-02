// "ADD THEM ALL", "SEPARATE TASKS", "MAKE IT ONE TASK" (listTake.ts, 2 January 2027): what he says about a list on the screen is about that list, and is never the name of a task. What
// each does to the records is in chat/stress/lists.test.kit.ts. Here it is the order of it, and what is left alone: the new ones go in first, and only then does what they take the
// place of come out, so a save that did not get there loses nothing.
import { describe, expect, it } from "vitest";
import type { ChatMessage } from "./ChatService";
import type { LineContext } from "./oneThing";
import { takeFromList, type ListRead } from "./listTake";

const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
let n = 0;
const line = (role: "user" | "jarvis", text: string, provenance?: object): ChatMessage => ({ id: `m${++n}`, serverTime: n, data: { role, text, ts: now.toISOString(), ...(provenance ? { provenance } : {}) } } as unknown as ChatMessage);
const LAST = { saved: null, made: [], lately: [], moved: null, spent: null };
/** Runs his line, and gives back everything it asked for, in order. `saves` is whether the save gets there. */
async function take(text: string, thread: ChatMessage[], saves = true) {
  const did: string[] = [], rows = (l: ListRead) => l.save.plan.map((p) => (p.result ?? p).title).join(", ");
  const took = await takeFromList(text, today, thread, thread, now.getTime(), {
    ready: async () => ({ today, c: { history: thread, prior: null, last: LAST, ctx: {}, planned: async (e: { kind: string; title: string }) => ({ plan: { kind: e.kind, title: e.title, result: e } }) } as unknown as LineContext, tasks: [] }),
    save: async (l) => { did.push(`save ${rows(l)}`); return saves; },
    one: async (title) => { did.push(`one ${title}`); return saves; },
    undo: async (id) => { did.push(`undo ${id}`); },
    filed: async (id) => { did.push(`filed ${id}`); },
    say: async (words) => { did.push(`say ${words.split("\n")[0]}`); },
  });
  return { took, did };
}
const offered = () => [line("user", "what do I need for the cookout"), line("jarvis", "You could get:\n- Buy buns\n- Buy ice\n- Borrow the grill", { kind: "ai" })];

describe("what he says about a list the AI gave him", () => {
  it("all of them, or the ones he points at, from its own lines", async () => {
    expect(await take("add them all", offered())).toEqual({ took: true, did: ["save Buy Buns, Buy Ice, Borrow the Grill"] });
    expect(await take("add the first two", offered())).toEqual({ took: true, did: ["save Buy Buns, Buy Ice"] });
    expect(await take("all but the last one", offered())).toEqual({ took: true, did: ["save Buy Buns, Buy Ice"] });
  });
  it("as one, when he says one", async () => {
    expect((await take("add them all as one task", offered())).did).toEqual(["one Buy Buns, Buy Ice and Borrow the Grill"]);
  });
});

describe("a line that waited for the AI", () => {
  const held = () => { const m = line("user", "cones and jerseys"); return [m, line("jarvis", "Saved for Later", { kind: "records", later: { text: "cones and jerseys", at: now.toISOString() } })]; };
  it("is the tasks he says it is, and then waits no more", async () => {
    const t = held(), r = await take("separate tasks", t);
    expect(r).toEqual({ took: true, did: ["save Cones, Jerseys", `filed ${t[1]!.id}`] });
  });
  it("still waits when the save did not get there", async () => {
    expect((await take("separate tasks", held(), false)).did).toEqual(["save Cones, Jerseys"]);
  });
});

describe("what is not about a list", () => {
  it("is not taken, and nothing is asked of anybody", async () => {
    for (const text of ["buy milk", "add cones", "thanks", "what's on today?", "call them all tomorrow"]) expect(await take(text, [line("user", "hi"), line("jarvis", "Hi", { kind: "ai" })]), text).toEqual({ took: false, did: [] });
    // With nothing on the screen to be about, these are somebody else's to answer.
    for (const text of ["separate tasks", "make it one task"]) expect((await take(text, [])).took, text).toBe(false);
  });
});
