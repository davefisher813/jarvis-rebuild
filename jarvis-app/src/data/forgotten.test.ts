// @vitest-environment jsdom
// WHAT HE FORGOT IS GONE FROM THIS PHONE TOO (his pick M5; migration 0115). A second phone that still holds a copy does not hand it
// back: the lists of what HAiGEN remembers are the server's first, and the ids he forgot elsewhere are dropped from this phone's copy.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryAdapter, type Item } from "@core";
import { CachedAdapter } from "./CachedAdapter";
import { readPreload } from "./preloadCache";
import { ASK_EVERY_MS, FORGET_KINDS, FRESH_FIRST_MS, dropLocal, purgeForgotten, readForgotten, watchForgotten } from "./forgotten";
import { ENTITY_STRAND } from "../brain/strands/types";
import { BRAIN_MEMORY_ENTITY } from "../ai/brainMemory";
import { ENTITY_LEARNED_RULE } from "../rules/types";

const ME = "owner-one";
/** A server whose list can be held back, or cut off. */
class Slow extends InMemoryAdapter {
  hold: Promise<void> | null = null; fail: Error | null = null;
  override async listForUser(...a: Parameters<InMemoryAdapter["listForUser"]>) { if (this.hold) await this.hold; if (this.fail) throw this.fail; return super.listForUser(...a); }
}
/** Two phones on one server: each its own adapter, and this test's localStorage is phone two's. */
const twoPhones = async () => {
  const server = new Slow(), two = new CachedAdapter(server);
  const id = await two.create(ME, ENTITY_STRAND, { text: "Likes the window seat" }, crypto.randomUUID());
  const task = await two.create(ME, "task", { text: "Water the plants" });
  await two.listForUser(ME, ENTITY_STRAND); await two.listForUser(ME, "task");
  return { server, two, id, task };
};
const texts = (rows: Item[]) => rows.map((r) => r.data.text);
beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe("the kinds", () => {
  it("are the three stores of what HAiGEN remembers, by the app's own names", () => {
    expect([...FORGET_KINDS].sort()).toEqual([BRAIN_MEMORY_ENTITY, ENTITY_LEARNED_RULE, ENTITY_STRAND].sort());
  });
});

describe("a list of what it remembers is the server's first", () => {
  it("forgotten on his other phone: this phone, holding a copy, does not hand it back", async () => {
    const { server, two, id } = await twoPhones();
    await server.del(ME, id); // phone one forgot it
    expect(readPreload(ME, ENTITY_STRAND)!.length).toBe(1); // phone two's copy still holds it
    expect(await two.listForUser(ME, ENTITY_STRAND)).toEqual([]);
    expect(readPreload(ME, ENTITY_STRAND)).toEqual([]);
  });
  it("every other list still answers from the phone's copy at once", async () => {
    const { server, two, task } = await twoPhones();
    await server.del(ME, task);
    expect(texts(await two.listForUser(ME, "task"))).toEqual(["Water the plants"]);
  });
  it("a server that does not answer inside the moment: the copy answers, and the fresh list lands behind it", async () => {
    vi.useFakeTimers();
    const { server, two, id } = await twoPhones();
    await server.del(ME, id);
    let let_go = () => {};
    server.hold = new Promise<void>((r) => { let_go = r; });
    const asked = two.listForUser(ME, ENTITY_STRAND);
    await vi.advanceTimersByTimeAsync(FRESH_FIRST_MS + 1);
    expect(texts(await asked)).toEqual(["Likes the window seat"]);
    let_go();
    await vi.advanceTimersByTimeAsync(1);
    expect(readPreload(ME, ENTITY_STRAND)).toEqual([]);
  });
  it("no signal: the copy answers, because a phone that is cut off cannot know", async () => {
    const { server, two } = await twoPhones();
    server.fail = new TypeError("Failed to fetch");
    expect(texts(await two.listForUser(ME, ENTITY_STRAND))).toEqual(["Likes the window seat"]);
  });
  it("his own write made while the list was on its way is never undone by it", async () => {
    const { server, two } = await twoPhones();
    let let_go = () => {};
    server.hold = new Promise<void>((r) => { let_go = r; });
    const asked = two.listForUser(ME, ENTITY_STRAND);
    server.hold = null;
    await two.create(ME, ENTITY_STRAND, { text: "Takes the early train" });
    let_go();
    expect(texts(await asked).sort()).toEqual(["Likes the window seat", "Takes the early train"]);
  });
});

describe("the ids he forgot elsewhere", () => {
  const client = (answer: unknown, calls: unknown[] = []) => ({ rpc: async (fn: string, args?: Record<string, unknown>) => { calls.push({ fn, args }); return answer as { data: unknown; error: unknown }; } });
  const at = () => new Date().toISOString();
  it("are dropped from this phone's copy, and only they are", async () => {
    const { two, id } = await twoPhones();
    const keep = await two.create(ME, ENTITY_STRAND, { text: "Takes the early train" });
    expect(dropLocal(ME, [id, "00000000-0000-4000-8000-000000000000"])).toEqual([ENTITY_STRAND]);
    expect(readPreload(ME, ENTITY_STRAND)!.map((i) => i.id)).toEqual([keep]);
    expect(readPreload(ME, "task")!.length).toBe(1);
    expect(dropLocal(ME, [id])).toEqual([]);
  });
  it("the answer is read strictly: ids that are ids, and the server's own time", async () => {
    const good = await readForgotten(client({ data: { ok: true, at: at(), ids: ["11111111-1111-4111-8111-111111111111", "not an id", 7] }, error: null }), null);
    expect(good!.ids).toEqual(["11111111-1111-4111-8111-111111111111"]);
    expect(await readForgotten(client({ data: null, error: { code: "PGRST202" } }), null)).toBeNull();
    expect(await readForgotten(client({ data: { ok: true, ids: "all" }, error: null }), null)).toBeNull();
    expect(await readForgotten({ rpc: async () => { throw new Error("offline"); } }, null)).toBeNull();
  });
  it("asked once whole, then only since the last answer, a minute early", async () => {
    const { id } = await twoPhones();
    const calls: { fn: string; args: { p_since: string | null } }[] = [], when = at();
    const db = client({ data: { ok: true, at: when, ids: [id] }, error: null }, calls);
    expect(await purgeForgotten(db, ME)).toEqual([ENTITY_STRAND]);
    expect(await purgeForgotten(db, ME)).toEqual([]);
    expect(calls.map((c) => c.fn)).toEqual(["forgotten_list", "forgotten_list"]);
    expect(calls[0]!.args.p_since).toBeNull();
    expect(new Date(when).getTime() - new Date(calls[1]!.args.p_since!).getTime()).toBe(60_000);
  });
  it("a server with no 0115 changes nothing and remembers nothing", async () => {
    await twoPhones();
    expect(await purgeForgotten(client({ data: null, error: { code: "404" } }), ME)).toEqual([]);
    expect(readPreload(ME, ENTITY_STRAND)!.length).toBe(1);
    expect(Object.keys(localStorage).some((k) => k.startsWith("haigen.forgotten."))).toBe(false);
  });
  it("is asked when the app opens and when it comes back to the front, no more than once a minute, and the pages are told", async () => {
    const { id } = await twoPhones();
    const calls: unknown[] = [], told: string[] = [];
    let clock = 1_000_000;
    const stop = watchForgotten(client({ data: { ok: true, at: at(), ids: [id] }, error: null }, calls), ME, (k) => told.push(k), () => clock);
    await vi.waitFor(() => expect(told).toEqual([ENTITY_STRAND]));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(calls.length).toBe(1);
    clock += ASK_EVERY_MS + 1;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(calls.length).toBe(2);
    stop();
    clock += ASK_EVERY_MS + 1;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(calls.length).toBe(2);
  });
  it("nobody signed in, or the stand-in account, asks nothing", () => {
    const calls: unknown[] = [];
    watchForgotten(client({ data: null, error: null }, calls), null, () => {})();
    watchForgotten(client({ data: null, error: null }, calls), "local", () => {})();
    watchForgotten(null, ME, () => {})();
    expect(calls).toEqual([]);
  });
});
