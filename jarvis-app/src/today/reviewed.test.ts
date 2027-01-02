// @vitest-environment jsdom
// W1'S MARKS, THE SAME ON EVERY DEVICE (migration 0116): a mark is instant and the phone's own, is sent once and never lost, and a
// mark made on his other phone is read here. A server with no 0116 changes nothing. Every time is built from the clock.
import { beforeEach, describe, expect, it } from "vitest";
import { MARK_DAYS, markReviewed, reviewed, syncReviewed } from "./reviewed";

const ME = "owner-one", KEY = `jarvis.away.reviewed.${ME}`;
const held = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as { v: number; marks: { id: string; at: number; how: string }[]; out: string[]; since: string | null };
/** A stand-in for the account's marks on the server, shared by every "phone" in a test. */
function server() {
  const rows = new Map<string, { at: string; how: string }>(), calls: { fn: string; args: Record<string, unknown> }[] = [];
  const s = { rows, calls, down: false, missing: false,
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      calls.push({ fn, args });
      if (s.down) throw new TypeError("Failed to fetch");
      if (s.missing) return { data: null, error: { code: "PGRST202" } };
      if (fn === "receipt_marks_put") { for (const m of args.p_marks as { id: string; at: string; how: string }[]) { const had = rows.get(m.id); if (!had || m.at < had.at) rows.set(m.id, had ? { at: m.at, how: had.how } : { at: m.at, how: m.how }); } return { data: { ok: true, taken: (args.p_marks as unknown[]).length }, error: null }; }
      if (fn === "receipt_marks_read") return { data: { ok: true, at: new Date().toISOString(), marks: [...rows].map(([id, r]) => ({ id, ...r })) }, error: null };
      return { data: null, error: { code: "404" } };
    } };
  return s;
}
/** His other phone: the same account, its own storage. */
const onOtherPhone = async <T,>(f: () => Promise<T> | T): Promise<T> => { const mine = localStorage.getItem(KEY); localStorage.removeItem(KEY); try { return await f(); } finally { if (mine === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, mine); } };
beforeEach(() => localStorage.clear());

describe("on this phone", () => {
  it("a mark is there at once, with when and how, and is owed to the account", () => {
    const before = Date.now();
    expect([...markReviewed(ME, ["r1", "r2"], "opened")].sort()).toEqual(["r1", "r2"]);
    expect([...reviewed(ME)].sort()).toEqual(["r1", "r2"]);
    const h = held();
    expect(h.marks.every((m) => m.how === "opened" && m.at >= before)).toBe(true);
    expect(h.out.sort()).toEqual(["r1", "r2"]);
  });
  it("a receipt reviewed twice keeps its first review", () => {
    markReviewed(ME, ["r1"], "opened");
    const first = held().marks[0]!.at;
    markReviewed(ME, ["r1", "r1"], "marked");
    expect(held().marks).toEqual([{ id: "r1", at: first, how: "opened" }]);
    expect(held().out).toEqual(["r1"]);
  });
  it("what the phone held before 0116, a bare list of ids, is kept and every one of them is owed", () => {
    localStorage.setItem(KEY, JSON.stringify(["old-1", "old-2"]));
    expect([...reviewed(ME)].sort()).toEqual(["old-1", "old-2"]);
    markReviewed(ME, ["new-1"]);
    expect(held().out.sort()).toEqual(["new-1", "old-1", "old-2"]);
    expect([...reviewed(ME)].sort()).toEqual(["new-1", "old-1", "old-2"]);
  });
  it("R2: a mark past its 365 days is not kept", () => {
    const now = Date.now(), day = 86_400_000;
    localStorage.setItem(KEY, JSON.stringify({ v: 2, marks: [{ id: "old", at: now - (MARK_DAYS + 1) * day, how: "marked" }, { id: "young", at: now - (MARK_DAYS - 1) * day, how: "marked" }], out: ["old"], since: null }));
    expect([...reviewed(ME)]).toEqual(["young"]);
    markReviewed(ME, ["r1"]);
    expect(held().marks.map((m) => m.id).sort()).toEqual(["r1", "young"]);
    expect(held().out).toEqual(["r1"]);
  });
  it("what cannot be read is no marks, and the page still works", () => {
    localStorage.setItem(KEY, "{not json");
    expect(reviewed(ME).size).toBe(0);
    expect([...markReviewed(ME, ["r1"])]).toEqual(["r1"]);
  });
  it("never grows without end, and what is still owed is never what is cut", () => {
    markReviewed(ME, ["owed-first"]);
    const now = Date.now();
    const h = held();
    localStorage.setItem(KEY, JSON.stringify({ ...h, marks: [...h.marks.map((m) => ({ ...m, at: now - 1000 })), ...Array.from({ length: 600 }, (_, i) => ({ id: `sent-${i}`, at: now, how: "marked" }))] }));
    markReviewed(ME, ["one-more"]);
    expect(held().marks.length).toBe(200);
    expect(reviewed(ME).has("owed-first")).toBe(true);
  });
});

describe("across his devices", () => {
  it("reviewed on one phone is reviewed on the other", async () => {
    const s = server();
    markReviewed(ME, ["r1", "r2"], "opened");
    expect([...(await syncReviewed(s, ME))!].sort()).toEqual(["r1", "r2"]);
    expect(held().out).toEqual([]);
    const there = await onOtherPhone(async () => { markReviewed(ME, ["r3"], "marked"); return [...(await syncReviewed(s, ME))!].sort(); });
    expect(there).toEqual(["r1", "r2", "r3"]);
    expect([...(await syncReviewed(s, ME))!].sort()).toEqual(["r1", "r2", "r3"]);
    expect(held().marks.find((m) => m.id === "r3")!.how).toBe("marked");
  });
  it("a mark is sent once: the next sync sends nothing and asks only since the last answer", async () => {
    const s = server();
    markReviewed(ME, ["r1"]);
    await syncReviewed(s, ME);
    s.calls.length = 0;
    await syncReviewed(s, ME);
    expect(s.calls.map((c) => c.fn)).toEqual(["receipt_marks_read"]);
    expect(typeof s.calls[0]!.args.p_since).toBe("string");
  });
  it("no signal loses nothing: the mark stands here, stays owed, and goes when the server is back", async () => {
    const s = server();
    s.down = true;
    markReviewed(ME, ["r1"]);
    expect(await syncReviewed(s, ME)).toBeNull();
    expect(held().out).toEqual(["r1"]);
    expect(reviewed(ME).has("r1")).toBe(true);
    s.down = false;
    await syncReviewed(s, ME);
    expect([...s.rows.keys()]).toEqual(["r1"]);
    expect(held().out).toEqual([]);
  });
  it("a server with no 0116: the phone's marks are as they were, and wait", async () => {
    const s = server();
    s.missing = true;
    markReviewed(ME, ["r1"]);
    expect(await syncReviewed(s, ME)).toBeNull();
    expect([...reviewed(ME)]).toEqual(["r1"]);
    expect(held().out).toEqual(["r1"]);
  });
  it("the first review stands: the other phone's earlier time replaces this one's, and the later never does", async () => {
    const s = server();
    const early = new Date(Date.now() - 3_600_000).toISOString();
    s.rows.set("r1", { at: early, how: "opened" });
    markReviewed(ME, ["r1"], "marked");
    await syncReviewed(s, ME);
    expect(held().marks).toEqual([{ id: "r1", at: Date.parse(early), how: "opened" }]);
    expect(s.rows.get("r1")).toEqual({ at: early, how: "opened" });
  });
  it("a mark made while the sync was on its way is not written over", async () => {
    const s = server();
    markReviewed(ME, ["r1"]);
    const slow = { rpc: async (fn: string, args?: Record<string, unknown>) => { if (fn === "receipt_marks_read") markReviewed(ME, ["r2"]); return s.rpc(fn, args); } };
    expect([...(await syncReviewed(slow, ME))!].sort()).toEqual(["r1", "r2"]);
    expect(held().out).toEqual(["r2"]);
  });
  it("what the server sends is read strictly: a row with no id or no time is left out", async () => {
    const odd = { rpc: async (fn: string) => (fn === "receipt_marks_read" ? { data: { ok: true, at: new Date().toISOString(), marks: [{ id: "good", at: new Date().toISOString(), how: "opened" }, { id: "bad id" }, { at: "x" }, null] }, error: null } : { data: { ok: true }, error: null }) };
    expect([...(await syncReviewed(odd, ME))!]).toEqual(["good"]);
  });
});
