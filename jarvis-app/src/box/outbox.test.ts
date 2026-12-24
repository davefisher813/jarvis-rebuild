// @vitest-environment jsdom
// ASTRA'S TESTS FOR A MESSAGE IN FLIGHT (10/10 spec, items 02 to 04): a late answer may touch only its own message, a hung send lets the next one through,
// a retry never says a thing twice, and what was waiting is still there, for the same person only, when the app is opened again.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RpcClient } from "../hub/hubClient";
import { TRY_MS, forgetOutbox, openOutbox, outbox, post, tryAgain } from "./outbox";

type Call = { body: string; to: string | null; key: string };
/** A Room that keeps what it is given under its key, as 0090 does, and answers each post the way the test says. */
function room(answer: (c: Call, n: number) => "ok" | "hang" | "lost" | "refuse") {
  const posts: Call[] = [], saved = new Map<string, { id: string; body: string; to_connection: string | null; from_kind: "user"; at: string }>();
  const client: RpcClient = { rpc: (fn, args) => {
    if (fn === "agent_hub_overview") return Promise.resolve({ data: { agents: [], room: [...saved.values()] }, error: null });
    const c = { body: String(args!.p_body), to: (args!.p_to as string | null) ?? null, key: String(args!.p_key) };
    posts.push(c);
    const how = answer(c, posts.filter((p) => p.key === c.key).length);
    if (how === "refuse") return Promise.resolve({ data: { error: "NOT_FOUND" }, error: null });
    if (how === "hang") return new Promise(() => {});
    if (!saved.has(c.key)) saved.set(c.key, { id: "m-" + c.key, body: c.body, to_connection: c.to, from_kind: "user", at: new Date().toISOString() });
    return how === "lost" ? new Promise(() => {}) : Promise.resolve({ data: saved.get(c.key), error: null });
  } };
  return { client, posts, saved };
}
const say = (text: string, to: string | null = null) => post({ text, files: [], to, toName: to && "Dot" });
const state = (id: string) => outbox().find((o) => o.id === id)?.state;
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); forgetOutbox(); });
afterEach(() => { forgetOutbox(); vi.useRealTimers(); });

describe("two messages in flight", () => {
  it("A answers late and well: B is untouched, and each went to the one it was for", async () => {
    let free: (() => void) | null = null;
    const r = room(() => "ok");
    const slow: RpcClient = { rpc: (fn, a) => fn === "room_post_once" && a!.p_body === "A" ? new Promise((done) => { free = () => void r.client.rpc(fn, a).then(done); }) : r.client.rpc(fn, a) };
    openOutbox("dave", slow, null);
    const a = say("A", "c-dot");
    await run(50);
    const b = say("B");
    await run(5_000);
    expect([state(a), state(b)]).toEqual(["sending", "waiting"]);
    free!();
    await run(100);
    expect([state(a), state(b)]).toEqual(["sent", "sent"]);
    expect(r.posts).toEqual([{ body: "A", to: "c-dot", key: a }, { body: "B", to: null, key: b }]);
  });

  it("A is refused: it says so and stays his, and B still goes", async () => {
    const r = room((c) => (c.body === "A" ? "refuse" : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("A", "c-gone"), b = say("B");
    await run(200);
    expect([state(a), state(b)]).toEqual(["failed", "sent"]);
    expect(outbox().find((o) => o.id === a)).toMatchObject({ text: "A", to: "c-gone" });
    expect(r.posts.filter((p) => p.body === "A").every((p) => p.to === "c-gone"), "never to everyone").toBe(true);
  });

  it("A hangs: it is given up on in time, B goes through, and A waits with his words whole", async () => {
    const r = room((c) => (c.body === "A" ? "hang" : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("A"), b = say("B");
    await run(TRY_MS * 2 + 9_000);
    expect([state(a), state(b)]).toEqual(["failed", "sent"]);
    expect(outbox().find((o) => o.id === a)!.text).toBe("A");
  });
});

describe("a retry never says it twice", () => {
  it("the Room saved it and the answer was lost: it is found by reading, and nothing is posted again", async () => {
    const r = room(() => "lost");
    openOutbox("dave", r.client, null);
    const a = say("Hold the release");
    await run(TRY_MS + 500);
    expect(state(a)).toBe("sent");
    expect(r.posts).toHaveLength(1);
    expect(r.saved.size).toBe(1);
  });

  it("ten more taps on Try Again, every one under the same key: one message in the Room", async () => {
    const r = room((_c, n) => (n < 12 ? "hang" : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("Once");
    for (let i = 0; i < 10; i++) { await run(TRY_MS * 2 + 9_000); if (state(a) === "failed") tryAgain(a); }
    await run(TRY_MS * 2 + 9_000);
    expect(new Set(r.posts.map((p) => p.key))).toEqual(new Set([a]));
    expect(r.saved.size).toBeLessThanOrEqual(1);
  });
});

describe("closed and opened again", () => {
  it("what was waiting goes on for the same person, and another account sees none of it", async () => {
    const down = room(() => "hang");
    openOutbox("dave", down.client, null);
    const a = say("Still mine", "c-dot");
    await run(100);
    forgetOutbox();
    const up = room(() => "ok");
    openOutbox("someone-else", up.client, null);
    await run(200);
    expect(outbox()).toEqual([]);
    expect(up.posts).toEqual([]);
    openOutbox("dave", up.client, null);
    await run(200);
    expect(up.posts).toEqual([{ body: "Still mine", to: "c-dot", key: a }]);
  });

  it("a message more than an hour old is held for him, never sent by itself", async () => {
    localStorage.setItem("haigen.outbox.v1:dave", JSON.stringify([{ id: "old", text: "Move it to Friday", files: [], to: null, toName: null, at: Date.now() - 2 * 3600e3, state: "waiting", tries: 0 }]));
    const r = room(() => "ok");
    openOutbox("dave", r.client, null);
    await run(500);
    expect(r.posts).toEqual([]);
    expect(state("old")).toBe("failed");
  });
});
