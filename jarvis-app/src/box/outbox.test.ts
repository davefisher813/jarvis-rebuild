// @vitest-environment jsdom
// ASTRA'S TESTS FOR A MESSAGE IN FLIGHT (10/10 spec, items 02 to 04): a late answer may touch only its own message, a hung send lets the next one through,
// a retry never says a thing twice, and what was waiting is still there, for the same person only, when the app is opened again.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RpcClient } from "../hub/hubClient";
import { UploadError, type FileStore } from "../files/FileStore";
import { GIVE_UP_MS, STILL_MS, TRY_MS, forgetOutbox, heldAlready, openOutbox, outbox, post, take, tryAgain, tryNow } from "./outbox";
import { keepFile, sameAgain } from "./keep";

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

  it("A hangs: B goes through, A goes on being tried with his words whole, and only after ten minutes is it his", async () => {
    const r = room((c) => (c.body === "A" ? "hang" : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("A"), b = say("B");
    await run(TRY_MS * 2 + 9_000);
    expect(state(b)).toBe("sent");
    expect(["waiting", "sending"]).toContain(state(a));
    expect(outbox().find((o) => o.id === a)).toMatchObject({ text: "A", slow: true });
    await run(GIVE_UP_MS + TRY_MS);
    expect(state(a)).toBe("failed");
    expect(outbox().find((o) => o.id === a)!.text).toBe("A");
  });
});

describe("a retry never says it twice", () => {
  it("the Room saved it and the answer was lost: the next try, under the same key, is answered with that same message", async () => {
    const r = room((_c, n) => (n === 1 ? "lost" : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("Hold the release");
    await run(TRY_MS + 1_500);
    expect(state(a)).toBe("sent");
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

// Dave, 24 December 2026, 8:39 PM: "This page is still extremely buggy." "Uploads don't upload." The server had stopped answering for seven minutes.
describe("the Room has it, and the answer was lost", () => {
  it("only the Room's copy is drawn until the next try is answered; the same words sent twice are still two", async () => {
    const r = room((_c, n) => (n === 1 ? "lost" : "hang"));
    openOutbox("dave", r.client, null);
    const a = say("Ok"), b = say("Ok");
    await run(TRY_MS + STILL_MS);
    const there = [...r.saved.values()] as unknown as Parameters<typeof heldAlready>[1];
    expect(there).toHaveLength(2);
    expect(heldAlready(outbox(), there)).toEqual(new Set([a, b]));
    expect(heldAlready(outbox(), there.slice(0, 1)).size).toBe(1);
    expect(heldAlready(outbox(), [])).toEqual(new Set());
    // One that failed is his to see and to send again, whatever the Room holds.
    await run(GIVE_UP_MS + TRY_MS * 3);
    expect([state(a), state(b)]).toEqual(["failed", "failed"]);
    expect(heldAlready(outbox(), there)).toEqual(new Set());
  });

  it("a message to one assistant is not taken for the same words said to everyone, and one just sent is never hidden", async () => {
    const r = room(() => "lost");
    openOutbox("dave", r.client, null);
    const a = say("Ok", "c-dot");
    await run(100);
    const mine = (to: string | null) => [{ id: "m", body: "Ok", from_kind: "user", to_connection: to, at: new Date().toISOString() }] as unknown as Parameters<typeof heldAlready>[1];
    expect(heldAlready(outbox(), mine("c-dot")).size).toBe(0);
    await run(STILL_MS);
    expect(heldAlready(outbox(), mine(null)).size).toBe(0);
    expect(heldAlready(outbox(), mine("c-dot"))).toEqual(new Set([a]));
  });
});

describe("a bad seven minutes", () => {
  /** A store whose uploads go the way the test says. */
  function shelf(how: (n: number) => "ok" | "blink" | "no" | "hang") {
    const ups: string[] = [], links: string[] = [];
    let linkWorks = true;
    const store = {
      upload: async (_e: string, f: File, o?: { uniq?: string }) => {
        const path = `u/room/${o?.uniq}-${f.name}`; ups.push(path);
        const h = how(ups.length);
        if (h === "hang") return new Promise(() => {});
        if (h !== "ok") throw new UploadError("Couldn't upload that file.", h === "blink");
        return { path, name: f.name, mime: f.type, bytes: f.size };
      },
      link: async (path: string) => { links.push(path); return linkWorks ? `https://x.test/object/sign/user-files/${path}?token=t` : null; },
    } as unknown as FileStore;
    return { store, ups, links, breakLinks: (b: boolean) => { linkWorks = !b; } };
  }
  const pic = () => keepFile(new File([new Uint8Array([1, 2, 3])], "van.gif", { type: "image/gif" }));

  it("the message lands by itself when the server is back, once, with nothing asked of him", async () => {
    let down = true;
    const r = room((_c, n) => (down ? (n === 1 ? "lost" : "hang") : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("Is there a way to fold some of these together?");
    await run(7 * 60_000);
    expect(state(a), "still his list's work, never handed back").not.toBe("failed");
    down = false;
    await run(TRY_MS + 16_000);
    expect(state(a)).toBe("sent");
    expect(r.saved.size, "one message in the Room").toBe(1);
  });

  it("the Room answering, or the phone coming back, sends what was waiting at once", async () => {
    let down = true;
    const r = room(() => (down ? "hang" : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("Now");
    await run(TRY_MS + 100);
    expect(state(a)).toBe("waiting");
    down = false;
    tryNow();
    await run(10);
    expect(state(a)).toBe("sent");
  });

  it("a dropped upload goes up again to the same place, and one that is turned down is said at once", async () => {
    const r = room(() => "ok"), s = shelf((n) => (n === 1 ? "blink" : "ok"));
    openOutbox("dave", r.client, s.store);
    const a = post({ text: "Look", files: [pic()], to: null, toName: null });
    await run(3_000);
    expect(state(a)).toBe("sent");
    expect(new Set(s.ups).size, "one place, so never two copies").toBe(1);
    expect(r.posts[0]!.body).toMatch(/^Look\n\nPicture: van\.gif\nhttps:/);
    const no = shelf(() => "no");
    openOutbox("dave", r.client, no.store);
    const b = post({ text: "", files: [pic()], to: null, toName: null });
    await run(500);
    expect(outbox().find((o) => o.id === b)).toMatchObject({ state: "failed", why: "FILE_REFUSED" });
    expect(no.ups).toHaveLength(1);
  });

  it("the picture that is up is never sent up again: only the step that failed is tried again", async () => {
    let down = true;
    const r = room(() => (down ? "hang" : "ok")), s = shelf(() => "ok");
    s.breakLinks(true);
    openOutbox("dave", r.client, s.store);
    const a = post({ text: "", files: [pic()], to: null, toName: null });
    await run(2_500);
    expect([s.ups.length, r.posts.length]).toEqual([1, 0]);
    expect(s.links.length).toBeGreaterThan(1);
    s.breakLinks(false);
    await run(60_000);
    down = false;
    await run(30_000);
    expect(state(a)).toBe("sent");
    expect(s.ups).toHaveLength(1);
  });

  it("the app opening with a picture still to send waits for its storage, and does not call the picture gone", async () => {
    const r = room(() => "ok"), f = pic();
    openOutbox("dave", r.client, null);
    const a = post({ text: "Look", files: [f], to: null, toName: null });
    await run(200);
    expect(state(a)).toBe("waiting");
    openOutbox("dave", r.client, shelf(() => "ok").store);
    await run(2_000);
    expect(state(a)).toBe("sent");
  });

  it("what came back to the box and is sent as it was is the same message; changed, it is a new one", async () => {
    let down = true;
    const r = room((_c, n) => (down ? (n === 1 ? "lost" : "hang") : "ok"));
    openOutbox("dave", r.client, null);
    const a = say("Hold the van");
    await run(GIVE_UP_MS + 2 * TRY_MS);
    expect(state(a)).toBe("failed");
    const was = { id: a, text: "Hold the van", files: [], to: null };
    take(a);
    down = false;
    expect(sameAgain(was, "Hold the van ", [])).toBe(was);
    expect(sameAgain(was, "Hold the bus", [])).toBeNull();
    expect(post({ text: "Hold the van", files: [], to: null, toName: null }, a)).toBe(a);
    await run(100);
    expect(r.saved.size, "never twice in the Room").toBe(1);
    say("Hold the bus");
    await run(100);
    expect(r.saved.size).toBe(2);
  });
});
