// @vitest-environment jsdom
// A MESSAGE TO A NAMED AGENT (27 December 2026, a door per named agent). It goes by the one post that can carry a name, under the same
// key every try, and a name the server will not take is his to pick again: it is never sent to someone else in its place.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RpcClient } from "../hub/hubClient";
import { forgetOutbox, named, openOutbox, outbox, post, postWhole } from "./outbox";

type Call = [string, Record<string, unknown>];
function room(say: (a: Record<string, unknown>) => unknown) {
  const calls: Call[] = [];
  const client: RpcClient = { rpc: (fn, args) => {
    calls.push([fn, args as Record<string, unknown>]);
    if (fn === "agent_hub_overview") return Promise.resolve({ data: { agents: [], room: [] }, error: null });
    if (fn === "room_say") { const r = say(args as Record<string, unknown>); return Promise.resolve(r instanceof Error ? { data: null, error: { code: "PGRST202", message: "no function" } } : { data: r, error: null }); }
    return Promise.resolve({ data: { id: "plain-" + String(args!.p_key), body: args!.p_body, at: new Date().toISOString() }, error: null });
  } };
  return { client, calls };
}
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const posts = (calls: Call[]) => calls.filter(([fn]) => fn === "room_say" || fn === "room_post_once" || fn === "room_post");

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); forgetOutbox(); });
afterEach(() => { forgetOutbox(); vi.useRealTimers(); });

describe("a message to a named agent", () => {
  it("goes by name, to that agent's connection, under its own key, and no other way", async () => {
    const r = room((a) => ({ id: "m1", body: a.p_body, to_seat: a.p_seat, at: new Date().toISOString() }));
    openOutbox("dave", r.client, null);
    const id = post({ text: "P1, where is the build?", files: [], to: "c-claude", toName: "P1", seat: "P1" });
    await run(50);
    expect(posts(r.calls)).toEqual([["room_say", { p_body: "P1, where is the build?", p_to: "c-claude", p_key: id, p_seat: "P1", p_purpose: "information", p_reply_to: null }]]);
    expect(outbox().find((o) => o.id === id)).toMatchObject({ state: "sent", msg: "m1", seat: "P1" });
  });
  it("a message with no name goes as it always has", async () => {
    const r = room(() => ({}));
    openOutbox("dave", r.client, null);
    post({ text: "to all of Claude", files: [], to: "c-claude", toName: "Claude" });
    await run(50);
    expect(posts(r.calls).map(([fn]) => fn)).toEqual(["room_post_once"]);
  });
  it("a name the server has none like now is his again at once: not sent to the connection, not tried again", async () => {
    const r = room(() => ({ error: "NOT_FOUND" }));
    openOutbox("dave", r.client, null);
    const id = post({ text: "for Builder", files: [], to: "c-claude", toName: "Builder", seat: "Builder" });
    await run(50);
    expect(outbox().find((o) => o.id === id)).toMatchObject({ state: "failed", why: "SEAT_GONE", text: "for Builder" });
    await run(60_000);
    expect(posts(r.calls).map(([fn]) => fn)).toEqual(["room_say"]);
  });
  it("a server that cannot be told a name at all: it goes to that agent's connection with the name leading his words, once", async () => {
    const r = room(() => new Error("no 0107"));
    openOutbox("dave", r.client, null);
    const id = post({ text: "where is the build", files: [], to: "c-claude", toName: "P1", seat: "P1" });
    await run(50);
    expect(outbox().find((o) => o.id === id)).toMatchObject({ state: "sent" });
    expect(posts(r.calls).map(([fn, a]) => [fn, a.p_body, a.p_to, a.p_key])).toEqual([["room_say", "where is the build", "c-claude", id], ["room_post_once", "@P1 where is the build", "c-claude", id]]);
  });
  it("the name is never doubled when his words already lead with it", () => {
    expect(named("P1", "@p1 one more thing")).toBe("@p1 one more thing");
    expect(named("P1", "one more thing")).toBe("@P1 one more thing");
  });
});

describe("the main conversation's line to a named agent", () => {
  it("is sent by name", async () => {
    const r = room((a) => ({ id: "m2", body: a.p_body, at: "2026-01-01T00:00:00Z" }));
    const p = postWhole(r.client, "ask P1 this", "c-claude", "k1", "P1");
    await run(10);
    expect((await p)?.id).toBe("m2");
    expect(posts(r.calls).map(([fn, a]) => [fn, a.p_seat])).toEqual([["room_say", "P1"]]);
  });
  it("where the server cannot be told a name it goes to that agent's connection, as before, and is said once", async () => {
    const r = room(() => new Error("no 0107"));
    const p = postWhole(r.client, "ask P1 this", "c-claude", "k2", "P1");
    await run(10);
    expect((await p)?.id).toBe("plain-k2");
    expect(posts(r.calls).map(([fn, a]) => [fn, a.p_body])).toEqual([["room_say", "ask P1 this"], ["room_post_once", "@P1 ask P1 this"]]);
  });
  it("a failure that is not about the name is not sent a second way", async () => {
    const r = room(() => ({ error: "POLICY_NEVER" }));
    const p = postWhole(r.client, "ask P1 this", "c-claude", "k3", "P1");
    await run(10);
    expect(await p).toBeNull();
    expect(posts(r.calls).map(([fn]) => fn)).toEqual(["room_say"]);
  });
});
