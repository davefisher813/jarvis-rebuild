import { describe, it, expect } from "vitest";
import { clockOf, dayWord, digestOf, isEmpty, issueLine, readDigest, reportFacts, setDigest, settingFacts, showsReport, ackDigest, openReport, hearOpenReport, type Digest } from "./digest";

// THE MORNING REPORT'S READ AND ITS WORDS (migration 0114; his picks K1 to K5). Every day here is built from the clock.
const now = new Date();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => { const d = new Date(now); d.setDate(now.getDate() - n); return d; };
const F = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1", Q = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2", R = "dddddddd-dddd-4ddd-8ddd-ddddddddddd3";
const rule = { on: true, at: "07:00", tz: "America/New_York", live: true, push: true };
const answer = (over: Record<string, unknown> = {}, ruleOver: Record<string, unknown> = {}) => ({ ok: true, rule: { ...rule, ...ruleOver }, paused: false,
  report: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", day: iso(now), due_at: now.toISOString(), since_at: daysAgo(1).toISOString(), state: "built", acknowledged_at: null, paused: false,
    count: 5, more: 2, changes: [
      { seq: 9, kind: "checkpoint", summary: "Sent the draft over", who: "Dot", at: now.toISOString(), work_id: "w1", work_title: "the bus booking" },
      { seq: 8, kind: "status", summary: "Started the job", who: "Dot", at: now.toISOString(), work_id: null, work_title: null },
      { seq: 7, kind: "artifact", summary: "Saved the notes", who: "Duet", at: now.toISOString(), work_id: "w2", work_title: "trip notes" },
    ],
    issues: [
      { is: "flag", id: F, kind: "stalled", subject: "w1", who: "Dot", work_id: "w1", work_title: "the bus booking", raised_at: now.toISOString(), acknowledged_at: null },
      { is: "question", id: Q, title: "Which venue?" },
      { is: "request", id: R, who: "Duet", title: "Add a task" },
    ], ...over } });

describe("the answer, read strictly", () => {
  it("a whole answer is taken as it is", () => {
    const d = digestOf(answer())!;
    expect(d.rule).toEqual(rule);
    expect(d.report!.changes.map((c) => c.summary)).toEqual(["Sent the draft over", "Started the job", "Saved the notes"]);
    expect(d.report!.changes[0]).toMatchObject({ who: "Dot", workId: "w1", workTitle: "the bus booking" });
    expect([d.report!.count, d.report!.more, d.report!.acknowledged, d.report!.paused]).toEqual([5, 2, false, false]);
    expect(d.report!.issues.map((i) => i.is + ":" + i.id)).toEqual([`flag:${F}`, `question:${Q}`, `request:${R}`]);
  });
  it("no report yet is a rule and nothing else", () => {
    const d = digestOf({ ok: true, rule, report: null, paused: false })!;
    expect(d.report).toBeNull();
    expect(showsReport(d, now)).toBe(false);
  });
  it("anything that is not an answer is nothing: a refusal, a missing rule, a time that is not one, a report with no lists", () => {
    expect(digestOf(null)).toBeNull();
    expect(digestOf({ ok: false, code: "AUTH_REQUIRED" })).toBeNull();
    expect(digestOf({ ok: true })).toBeNull();
    expect(digestOf({ ok: true, rule: { ...rule, at: "7am" } })).toBeNull();
    expect(digestOf({ ok: true, rule, report: { id: "x", day: iso(now), due_at: now.toISOString() } })!.report).toBeNull();
  });
  it("a change or an issue that is not whole is left out, never drawn half", () => {
    const d = digestOf(answer({ changes: [{ seq: 1, summary: "", at: now.toISOString() }, { seq: 2, summary: "Kept", who: "Dot", at: now.toISOString() }], issues: [{ is: "question", id: Q }, { is: "other", id: R }] }))!;
    expect(d.report!.changes.map((c) => c.summary)).toEqual(["Kept"]);
    expect(d.report!.issues).toEqual([]);
  });
});

describe("a server with no 0114", () => {
  const missing = { rpc: async () => ({ data: null, error: { code: "PGRST202" } }) };
  const throwing = { rpc: async () => { throw new Error("offline"); } };
  it("every read is nothing, and nothing throws", async () => {
    expect(await readDigest(missing)).toBeNull();
    expect(await readDigest(throwing)).toBeNull();
    expect(await ackDigest(missing)).toBe(false);
    expect(await setDigest(missing, true, "07:00")).toBeNull();
  });
});

describe("what the phone sends", () => {
  it("opening it says opened; a time is sent only when it is one, with the phone's own zone", async () => {
    const calls: { fn: string; args: unknown }[] = [];
    const db = { rpc: async (fn: string, args?: Record<string, unknown>) => { calls.push({ fn, args }); return { data: fn === "digest_set" ? { ok: true, rule: { ...rule, at: "09:30" } } : { ok: true, acknowledged: 1 }, error: null }; } };
    expect(await ackDigest(db)).toBe(true);
    expect((await setDigest(db, true, "09:30"))?.at).toBe("09:30");
    await setDigest(db, false, "half past");
    expect(calls[0]).toEqual({ fn: "digest_ack", args: { p_how: "opened" } });
    expect(calls[1]!.args).toMatchObject({ p_on: true, p_at: "09:30" });
    expect(calls[2]!.args).toMatchObject({ p_on: false, p_at: null });
    const zone = (calls[1]!.args as { p_tz: unknown }).p_tz;
    expect(zone === null || typeof zone === "string").toBe(true);
  });
});

describe("the words", () => {
  const report = (over: Record<string, unknown> = {}) => digestOf(answer(over))!.report!;
  it("a 24-hour time is read as he reads it", () => {
    expect(clockOf("07:00")).toBe("7:00 AM");
    expect(clockOf("19:05")).toBe("7:05 PM");
    expect(clockOf("00:30")).toBe("12:30 AM");
  });
  it("its day is a word: Today, Yesterday, then the day's own name", () => {
    expect(dayWord(iso(now), now)).toBe("Today");
    expect(dayWord(iso(daysAgo(1)), now)).toBe("Yesterday");
    expect(dayWord(iso(daysAgo(3)), now)).toMatch(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/);
  });
  it("the facts beside its name are its day and what it holds", () => {
    expect(reportFacts(report(), now)).toEqual(["Today", "5 Changes", "3 Need You"]);
    expect(reportFacts(report({ count: 1, more: 0, issues: [{ is: "question", id: Q, title: "Which venue?" }] }), now)).toEqual(["Today", "1 Change", "1 Needs You"]);
    expect(reportFacts(report({ count: 0, more: 0, changes: [] }), now)).toEqual(["Today", "3 Need You"]);
  });
  it("K1: a day nothing ran says so, in one line", () => {
    const r = report({ count: 0, more: 0, changes: [], issues: [] });
    expect(isEmpty(r)).toBe(true);
    expect(reportFacts(r, now)).toEqual(["Today", "Nothing Ran Since the Last Report"]);
  });
  it("it is drawn while it has not been opened, and for the rest of its own day after", () => {
    const d = (over: Record<string, unknown>) => digestOf(answer(over)) as Digest;
    expect(showsReport(d({}), now)).toBe(true);
    expect(showsReport(d({ acknowledged_at: now.toISOString() }), now)).toBe(true);
    expect(showsReport(d({ day: iso(daysAgo(1)) }), now)).toBe(true);
    expect(showsReport(d({ day: iso(daysAgo(1)), acknowledged_at: now.toISOString() }), now)).toBe(false);
    expect(showsReport(null, now)).toBe(false);
  });
  it("K3: each unresolved thing is named, and carries the line of Needs You it belongs to", () => {
    const [f, q, r] = report().issues.map((i) => issueLine(i, now));
    expect(f).toMatchObject({ title: "Dot Stopped Making Progress", detail: "The Bus Booking", about: `flag:${F}`, his: false });
    expect(q).toMatchObject({ title: "Which venue?", about: `question:${Q}`, his: true });
    expect(r).toMatchObject({ title: "Add a task", detail: "Request From Duet", about: null });
  });
  it("a request with no words of its own still has a name", () => {
    const r = report({ issues: [{ is: "request", id: R, who: null, title: null }] }).issues[0]!;
    expect(issueLine(r, now)).toMatchObject({ title: "A Request Is Waiting on You", detail: "Request", his: false });
  });
  it("the setting says On with its time, or Off", () => {
    expect(settingFacts({ ...rule, at: "09:30" })).toEqual(["On", "9:30 AM"]);
    expect(settingFacts({ ...rule, on: false })).toEqual(["Off"]);
  });
});

describe("the line in the list that says the report is waiting", () => {
  it("asks for it to be opened, and hears whether a report was there to open", () => {
    expect(openReport()).toBe(false);
    const stop = hearOpenReport(() => true);
    expect(openReport()).toBe(true);
    stop();
    const none = hearOpenReport(() => false);
    expect(openReport()).toBe(false);
    none();
  });
});
