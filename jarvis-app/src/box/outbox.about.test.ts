// @vitest-environment jsdom
// HIS EDIT OF A ROOM MESSAGE AND HIS TAKING ONE BACK, IN FLIGHT (27 December 2026). Each waits out his Undo before anything is posted,
// so Undo truly un-sends; each goes by the one post that can say what it is about (room_say, 0105) and never as a plain post; and one
// that cannot be posted is his, with the reason.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RpcClient } from "../hub/hubClient";
import { HOLD_MS, forgetOutbox, openOutbox, outbox, post, postAbout, tryAgain, unsend } from "./outbox";

type Call = { fn: string; body: string; to: string | null; key: string; purpose?: string; reply?: string | null };
function room(o: { say?: "ok" | "missing" | "refuse" } = {}) {
  const calls: Call[] = [];
  let say = o.say ?? "ok";
  const client: RpcClient = { rpc: (fn, a) => {
    calls.push({ fn, body: String(a!.p_body), to: (a!.p_to as string | null) ?? null, key: String(a!.p_key), ...(fn === "room_say" ? { purpose: String(a!.p_purpose), reply: a!.p_reply_to as string | null } : {}) });
    if (fn === "room_say" && say === "missing") return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function" } });
    if (fn === "room_say" && say === "refuse") return Promise.resolve({ data: { error: "NOT_FOUND" }, error: null });
    return Promise.resolve({ data: { id: "m-" + String(a!.p_key), body: a!.p_body, from_kind: "user", at: new Date().toISOString() }, error: null });
  } };
  return { client, calls, set: (to: "ok" | "missing" | "refuse") => { say = to; } };
}
const state = (id: string) => outbox().find((o) => o.id === id)?.state;
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const edit = (text = "Land it today.") => postAbout({ about: "m2", purpose: "correction", text, to: null, toName: null });
const back = () => postAbout({ about: "m2", purpose: "cancellation", text: "I took this message back.", to: "c-dot", toName: "Dot" });

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); forgetOutbox(); });
afterEach(() => { forgetOutbox(); vi.useRealTimers(); });

describe("an edit and a taking back wait out his Undo", () => {
  it("nothing is posted while Undo is on the screen, and then it goes as a correction in reply to the message", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    const id = edit();
    await run(HOLD_MS - 100);
    expect(r.calls).toEqual([]);
    expect(state(id)).toBe("waiting");
    await run(300);
    expect(r.calls).toEqual([{ fn: "room_say", body: "Land it today.", to: null, key: id, purpose: "correction", reply: "m2" }]);
    expect(outbox().find((o) => o.id === id)).toMatchObject({ state: "sent", msg: "m-" + id });
  });

  it("a taking back goes to whoever the message was for, as a cancellation", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    const id = back();
    await run(HOLD_MS + 200);
    expect(r.calls).toEqual([{ fn: "room_say", body: "I took this message back.", to: "c-dot", key: id, purpose: "cancellation", reply: "m2" }]);
  });

  it("Undo inside the window un-sends: it is out of the list and nothing is ever posted", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    const id = back();
    await run(HOLD_MS - 500);
    expect(unsend(id)).toBe(true);
    await run(60_000);
    expect(r.calls).toEqual([]);
    expect(outbox()).toEqual([]);
    expect(localStorage.getItem("haigen.outbox.v1:dave")).toBeNull();
  });

  it("Undo after it has gone says no, and nothing is taken out", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    const id = edit();
    await run(HOLD_MS + 200);
    expect(unsend(id)).toBe(false);
    expect(state(id)).toBe("sent");
  });

  it("a plain message sent behind it does not wait for it", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    edit();
    const said = post({ text: "And one more thing", files: [], to: null, toName: null });
    await run(300);
    expect(state(said)).toBe("sent");
    expect(r.calls.map((c) => c.fn)).toEqual(["room_post_once"]);
  });

  it("a second edit of the same message inside the window replaces the first: one correction is posted, the last", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    edit("Land it today.");
    await run(2_000);
    const second = edit("Land it tomorrow.");
    await run(HOLD_MS + 200);
    expect(r.calls.map((c) => [c.body, c.key])).toEqual([["Land it tomorrow.", second]]);
  });

  it("closed inside the window and opened again, it still goes: Undo was never tapped", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    const id = back();
    await run(1_000);
    forgetOutbox();
    await run(HOLD_MS);
    openOutbox("dave", r.client, null);
    await run(200);
    expect(r.calls.map((c) => [c.fn, c.key, c.purpose])).toEqual([["room_say", id, "cancellation"]]);
  });

  it("and it is never the next person's: another account opening the app posts nothing of his", async () => {
    const r = room();
    openOutbox("dave", r.client, null);
    back();
    await run(1_000);
    forgetOutbox();
    openOutbox("someone-else", r.client, null);
    await run(HOLD_MS * 2);
    expect(r.calls).toEqual([]);
  });
});

describe("one that cannot be posted", () => {
  it("a database without the post is not worked around: it fails at once with the reason, and no plain post is made", async () => {
    const r = room({ say: "missing" });
    openOutbox("dave", r.client, null);
    const id = edit();
    await run(HOLD_MS + 200);
    expect(outbox().find((o) => o.id === id)).toMatchObject({ state: "failed", why: "MODULE_UNAVAILABLE" });
    expect(r.calls.map((c) => c.fn)).toEqual(["room_say"]);
  });

  it("refused, it is his with the Room's reason, and Try Again posts it under the same key", async () => {
    const r = room({ say: "refuse" });
    openOutbox("dave", r.client, null);
    const id = back();
    await run(HOLD_MS + 200);
    expect(outbox().find((o) => o.id === id)).toMatchObject({ state: "failed", why: "NOT_FOUND" });
    r.set("ok");
    tryAgain(id);
    await run(200);
    expect(state(id)).toBe("sent");
    expect(r.calls.map((c) => c.key)).toEqual([id, id]);
  });
});

describe("the hold", () => {
  it("is Undo's time on the screen and half a second, so nothing is posted while Undo can still be tapped", async () => {
    const { UNDO_TOAST_MS } = await import("../shared/toast");
    const { HOLD_MS } = await import("./outbox");
    expect(HOLD_MS).toBe(UNDO_TOAST_MS + 500);
  });
});
