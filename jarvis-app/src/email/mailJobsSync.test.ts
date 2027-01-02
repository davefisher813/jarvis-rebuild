// @vitest-environment jsdom
// A MAIL MOVE HE CAN TAKE BACK, ON EVERY DEVICE (migration 0116). The tab's own list stays what the page draws; this holds that a
// move made here reaches the account, that one taken back leaves it, that the other phone reads it, that no signal loses nothing and
// that a server with no 0116 changes nothing. Ids here are made up; every time is built from the clock.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ client: null as null | { rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> } }));
vi.mock("../auth/supabaseClient", () => ({ get supabase() { return h.client; } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => null }));

import { mailJobs, pullJobs, updateJobs } from "./MailJobs";
import { oweMailJobs, syncMailJobs, type MailJob } from "./mailJobsSync";

const ME = "owner-one";
function server() {
  const jobs = new Map<string, { op: string; ids: string[]; at: string }>(), calls: string[] = [];
  const s = { jobs, calls, down: false, missing: false,
    rpc: async (fn: string, a: Record<string, unknown> = {}) => {
      calls.push(fn);
      if (s.down) throw new TypeError("Failed to fetch");
      if (s.missing) return { data: null, error: { code: "PGRST202" } };
      if (fn === "mail_receipts_put") { const key = a.p_key as string; if (!/^\d{10,16}:(archive|trash)$/.test(key)) return { data: { ok: false, code: "BAD_RECEIPT" }, error: null }; if (!jobs.has(key)) jobs.set(key, { op: a.p_op as string, ids: [...(a.p_ids as string[])], at: a.p_at as string }); return { data: { ok: true }, error: null }; }
      if (fn === "mail_receipts_drop") { const gone = new Set(a.p_ids as string[]); for (const [k, j] of [...jobs]) { j.ids = j.ids.filter((i) => !gone.has(i)); if (!j.ids.length) jobs.delete(k); } return { data: { ok: true }, error: null }; }
      if (fn === "mail_receipts_read") return { data: { ok: true, jobs: [...jobs].map(([key, j]) => ({ key, ...j })) }, error: null };
      return { data: null, error: { code: "404" } };
    } };
  return s;
}
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
const onOtherPhone = async <T,>(f: () => Promise<T>): Promise<T> => {
  const kept = [Object.entries({ ...sessionStorage }), Object.entries({ ...localStorage })] as const;
  sessionStorage.clear(); localStorage.clear();
  try { return await f(); } finally { sessionStorage.clear(); localStorage.clear(); kept[0].forEach(([k, v]) => sessionStorage.setItem(k, v)); kept[1].forEach(([k, v]) => localStorage.setItem(k, v)); }
};
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); h.client = null; });

describe("a move made here", () => {
  it("is the tab's at once, and the account's as soon as it is sent: what move, when, which messages, and nothing else", async () => {
    const s = server(); h.client = s;
    updateJobs(ME, ["m1", "m2"], "archive");
    expect(mailJobs(ME).map((j) => [j.op, j.ids])).toEqual([["archive", ["m1", "m2"]]]);
    await settle();
    const [key, job] = [...s.jobs][0]!;
    expect(key).toBe(`${mailJobs(ME)[0]!.at}:archive`);
    expect(Object.keys(job).sort()).toEqual(["at", "ids", "op"]);
    expect(job.ids).toEqual(["m1", "m2"]);
    expect(localStorage.getItem("haigen.mail.jobs.out.v1:" + ME)).toBeNull();
  });
  it("his other phone reads it, and can take one message back, which leaves this one's list too", async () => {
    const s = server(); h.client = s;
    updateJobs(ME, ["m1", "m2"], "trash");
    await settle();
    await onOtherPhone(async () => {
      expect(mailJobs(ME)).toEqual([]);
      expect(await pullJobs(ME)).toBe(true);
      expect(mailJobs(ME).map((j) => [j.op, j.ids])).toEqual([["trash", ["m1", "m2"]]]);
      updateJobs(ME, ["m1"]); // taken back there
      await settle();
    });
    expect(await pullJobs(ME)).toBe(true);
    expect(mailJobs(ME).map((j) => j.ids)).toEqual([["m2"]]);
  });
  it("the last message taken back, the move is gone from the account", async () => {
    const s = server(); h.client = s;
    updateJobs(ME, ["m1"], "archive");
    await settle();
    updateJobs(ME, ["m1"]);
    await settle();
    expect(s.jobs.size).toBe(0);
    expect(mailJobs(ME)).toEqual([]);
  });
});

describe("when the server cannot be asked", () => {
  it("no signal: the move is the tab's, stays owed, and goes when the server is back", async () => {
    const s = server(); h.client = s; s.down = true;
    updateJobs(ME, ["m1"], "archive");
    await settle();
    expect(mailJobs(ME).length).toBe(1);
    expect(JSON.parse(localStorage.getItem("haigen.mail.jobs.out.v1:" + ME)!).map((o: { t: string }) => o.t)).toEqual(["drop", "put"]);
    expect(await pullJobs(ME)).toBe(false);
    expect(mailJobs(ME).length).toBe(1);
    s.down = false;
    expect(await pullJobs(ME)).toBe(true);
    expect(s.jobs.size).toBe(1);
    expect(mailJobs(ME).map((j) => j.ids)).toEqual([["m1"]]);
  });
  it("a server with no 0116: the tab's list is the whole truth, as before", async () => {
    const s = server(); h.client = s; s.missing = true;
    updateJobs(ME, ["m1"], "archive");
    await settle();
    expect(await pullJobs(ME)).toBe(false);
    expect(mailJobs(ME).map((j) => j.ids)).toEqual([["m1"]]);
  });
  it("no backend at all, or the stand-in account: nothing is asked and nothing breaks", async () => {
    updateJobs(ME, ["m1"], "archive");
    expect(await pullJobs(ME)).toBe(false);
    h.client = server();
    expect(await pullJobs("local")).toBe(false);
    expect(mailJobs(ME).length).toBe(1);
  });
});

describe("the read", () => {
  const local = (): MailJob[] => [];
  it("a move made in this tab while the read was on its way is not dropped by it", async () => {
    const s = server(), at = Date.now() - 1000;
    const mine: MailJob[] = [{ at, op: "archive", ids: ["m9"] }];
    const slow = { rpc: async (fn: string, a?: Record<string, unknown>) => { if (fn === "mail_receipts_read") oweMailJobs(ME, ["m9"], "archive", at); return s.rpc(fn, a); } };
    const got = await syncMailJobs(slow, ME, () => mine);
    expect(got!.map((j) => j.ids)).toEqual([["m9"]]);
  });
  it("what the server sends is read strictly, and a move past its day is not taken", async () => {
    const now = Date.now();
    const odd = { rpc: async () => ({ data: { ok: true, jobs: [{ key: `${now - 5000}:trash`, op: "trash", ids: ["m1", 7] }, { key: "soon:trash", op: "trash", ids: ["m2"] }, { key: `${now - 90_000_000}:archive`, op: "archive", ids: ["m3"] }, { key: `${now}:send`, op: "send", ids: ["m4"] }, null] }, error: null }) };
    expect(await syncMailJobs(odd, ME, local)).toEqual([{ at: now - 5000, op: "trash", ids: ["m1"] }]);
  });
  it("a move the server refuses for good is not owed for ever", async () => {
    const s = server();
    localStorage.setItem("haigen.mail.jobs.out.v1:" + ME, JSON.stringify([{ t: "put", at: 5, op: "archive", ids: ["m1"] }, { t: "put", at: Date.now() - 2000, op: "trash", ids: ["m2"] }]));
    await syncMailJobs(s, ME, local);
    await settle();
    expect(localStorage.getItem("haigen.mail.jobs.out.v1:" + ME)).toBeNull();
    expect([...s.jobs.values()].map((j) => j.ids)).toEqual([["m2"]]);
  });
  it("a tab that held moves from before it could send them owes each once, so the first read does not drop them", async () => {
    const s = server(); h.client = s;
    const at = Date.now() - 60_000;
    sessionStorage.setItem("haigen.mail.jobs.v1:" + ME, JSON.stringify([{ at, op: "archive", ids: ["m1", "m2"] }]));
    expect(await pullJobs(ME)).toBe(true);
    expect(mailJobs(ME)).toEqual([{ at, op: "archive", ids: ["m1", "m2"] }]);
    expect(s.jobs.get(`${at}:archive`)!.ids).toEqual(["m1", "m2"]);
    s.calls.length = 0;
    await pullJobs(ME);
    expect(s.calls).toEqual(["mail_receipts_read"]);
  });
});
