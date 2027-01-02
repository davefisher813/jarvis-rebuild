import { describe, it, expect, vi, beforeEach } from "vitest";
import { forgetMoments, leaveMoments, momentsOf, MOMENTS_AHEAD_MS, MOMENTS_MOST } from "./moments";
import { beatsNextOpen } from "./lanes";
import { exactUrl, placeOf, targetOf } from "../push/pingTarget";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RpcClient } from "../substrate/commands/errors";

const H = 3_600_000, GAP = 4 * H;
const now = Date.now();
const Q = "11111111-2222-4333-8444-555555555555";
const need = (about: string, list: string, due?: number, clock = true) => ({ about, list, ...(due === undefined ? {} : { due }), ...(clock ? { clock: true } : {}) });

describe("the moments his phone leaves the server", () => {
  it("a question with a deadline and a clash are each one moment: an id, the thing's time, and the time to ping, his usual gap before", () => {
    const m = momentsOf([need("question:" + Q, "question", now + 10 * H), need("clash:a1+b2", "clash", now + 6 * H)], now, GAP);
    expect(m).toEqual([
      { kind: "clash", ref: "clash:a1+b2", at: new Date(now + 2 * H).toISOString(), due: new Date(now + 6 * H).toISOString() },
      { kind: "question", ref: Q, at: new Date(now + 6 * H).toISOString(), due: new Date(now + 10 * H).toISOString() },
    ]);
  });
  it("the moment is exactly where the lane's own rule turns true", () => {
    const due = now + 9 * H, [m] = momentsOf([need("question:" + Q, "question", due)], now, GAP);
    const at = Date.parse(m!.at);
    expect(beatsNextOpen({ clock: true, due }, { now: at - 1000, nextOpen: at - 1000 + GAP })).toBe(false);
    expect(beatsNextOpen({ clock: true, due }, { now: at, nextOpen: at + GAP })).toBe(true);
  });
  it("a day-grain due date, a task, and a thing with no time are never moments", () => {
    expect(momentsOf([need("task:t1", "task", now + 9 * H), need("question:" + Q, "question", now + 9 * H, false), need("question:" + Q, "question")], now, GAP)).toEqual([]);
  });
  it("a thing already inside its stretch while the app is open is the app's own to say, and one past two days is not left yet", () => {
    expect(momentsOf([need("clash:a+b", "clash", now + 2 * H)], now, GAP)).toEqual([]);
    expect(momentsOf([need("clash:a+b", "clash", now + MOMENTS_AHEAD_MS + GAP + H)], now, GAP)).toEqual([]);
  });
  it("what is left is never a word: an about that is not an id is left out, and no title could ride", () => {
    const list = momentsOf([need("clash:Dinner with somebody at seven", "clash", now + 9 * H), need("question:" + Q, "question", now + 9 * H)], now, GAP);
    expect(list.map((m) => m.ref)).toEqual([Q]);
    expect(Object.keys(list[0]!).sort()).toEqual(["at", "due", "kind", "ref"]);
  });
  it("the same thing twice is one moment, and the list is never longer than the server takes", () => {
    expect(momentsOf([need("clash:a+b", "clash", now + 9 * H), need("clash:a+b", "clash", now + 9 * H)], now, GAP).length).toBe(1);
    const many = Array.from({ length: 80 }, (_, i) => need("clash:a+" + i, "clash", now + 9 * H + i * 1000));
    expect(momentsOf(many, now, GAP).length).toBe(MOMENTS_MOST);
  });
});

describe("leaving them", () => {
  beforeEach(forgetMoments);
  const list = momentsOf([need("question:" + Q, "question", now + 10 * H)], now, GAP);
  it("the list goes once; the same list is not sent again; a changed one is", async () => {
    const rpc = vi.fn(async () => ({ data: { ok: true, waiting: 1 }, error: null }));
    const c: RpcClient = { rpc };
    expect(await leaveMoments(c, "o", list)).toBe(true);
    expect(await leaveMoments(c, "o", list)).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("owner_moments_set", { p_moments: list });
    await leaveMoments(c, "o", []);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenLastCalledWith("owner_moments_set", { p_moments: [] });
  });
  it("a server without 0112 is asked once and never again this visit, and the app goes on as it did", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function" } }));
    expect(await leaveMoments({ rpc }, "o", list)).toBe(false);
    expect(await leaveMoments({ rpc }, "o", [])).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("a refusal or a dead connection is tried again at the next list, and nothing throws", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { error: "INVALID_INPUT" }, error: null }).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ data: { ok: true }, error: null });
    expect(await leaveMoments({ rpc }, "o", list)).toBe(false);
    expect(await leaveMoments({ rpc }, "o", list)).toBe(false);
    expect(await leaveMoments({ rpc }, "o", list)).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(3);
  });
  it("one account's list is never taken for another's", async () => {
    const rpc = vi.fn(async () => ({ data: { ok: true }, error: null }));
    await leaveMoments({ rpc }, "o", list); await leaveMoments({ rpc }, "other", list);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe("a tap on a moment's alert opens the exact thing", () => {
  it("a question's address is that question's own sheet, as every question alert's is", () => {
    expect(targetOf(`/?open=hub&what=question&id=${Q}`)).toEqual({ place: "hub", thing: { kind: "question", id: Q } });
  });
  it("a clash's address is Needs You, which it leads; the sender adds nothing to it", () => {
    expect(placeOf("/?open=needs")).toBe("needs");
    expect(targetOf("/?open=needs")).toEqual({ place: "needs", thing: null });
    expect(exactUrl("/?open=needs", "moment", Q)).toBe("/?open=needs");
    expect(exactUrl(`/?open=hub&what=question&id=${Q}`, "moment", Q)).toBe(`/?open=hub&what=question&id=${Q}`);
  });
  it("a locked screen says the kind and nothing else for a moment too", () => {
    const sw = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
    const body = sw.slice(sw.indexOf("function plainWords"), sw.indexOf("function receipt"));
    const plain = new Function(body + "; return plainWords;")() as (t: string, b: string, tag: string) => { title: string; body: string };
    expect(plain("A Question Is Due Soon", "Open HAiGEN to See It", "moment:" + Q)).toEqual({ title: "A Question Is Due Soon", body: "Open HAiGEN to See It" });
    expect(plain("Dot", "Practice moved to five", "message:" + Q)).toEqual({ title: "New Message", body: "Open HAiGEN to See It" });
  });
});
