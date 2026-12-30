import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "./agent";
import { standIn, type StandIn } from "../src/intake/standin.test.kit";
import { wallClock } from "../src/intake/build";

// AN ASSISTANT COMES IN, THROUGH THE REAL DOOR (api/agent.ts, the edge function as it is deployed, with a stand-in for the database it asks). What it is
// handed, what it can answer, and that no answer is a dead end. Dave through Alfred, 26 December 2026: "it automatically checks the schedule, reminders,
// and idle or due items, and surfaces what matters", "built for the agents themselves ... under the same rules as the rest of your build".

const TZ = "America/New_York", DAY = 86_400_000;
let db: StandIn, day = "", clock = 0, visit = 0;
const plus = (n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const pass = (ms: number) => { clock += ms; vi.setSystemTime(clock); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Ten in the morning on his clock, on a day of its own: this server's memory of the last test's visits is long past.
  const base = Date.now() + ++visit * 3 * DAY, d = wallClock(base, TZ)!.date;
  clock = Date.parse(`${d}T15:00:00Z`);
  if (wallClock(clock, TZ)!.time !== "10:00") clock -= 3_600_000;
  vi.setSystemTime(clock);
  day = wallClock(clock, TZ)!.date;
  db = standIn();
  vi.stubEnv("SUPABASE_URL", "https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key-for-tests");
  vi.stubGlobal("fetch", db.fetch);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

type Body = Record<string, unknown> & { intake?: { first: { key: string; rev: string; title: string; why: string }[]; piles: { key: string; rev: string; count: number; say: string }[]; counts?: Record<string, unknown>; raised: { said: string; now: string }[]; blocks?: Record<string, { findings: { key: string; rev: string; title: string }[] }> } };
async function call(method: string, params: unknown = {}, as = 0): Promise<{ status: number; body: Body }> {
  const res = await handler(new Request("https://app.example/api/agent", { method: "POST", headers: { authorization: `Bearer ${db.seats[as]!.token}`, "content-type": "application/json" }, body: JSON.stringify({ protocol_version: 1, method, params }) }));
  return { status: res.status, body: (await res.json()) as Body };
}
async function tool(name: string, args: unknown = {}, as = 0): Promise<string[]> {
  const res = await handler(new Request("https://app.example/mcp", { method: "POST", headers: { authorization: `Bearer ${db.seats[as]!.token}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }));
  return ((await res.json()) as { result: { content: { text: string }[] } }).result.content.map((c) => c.text);
}
/** His day as Dave described it: a clash, a late task, missed pills, and the pile of old reminders. */
function hisDay() {
  const interview = db.put("event", { title: "Interview", date: day, start: "14:00", end: "15:00" }), dentist = db.put("event", { title: "Dentist", date: day, start: "14:30", end: "15:00" });
  const late = db.put("task", { text: "Renew Passport", due: plus(-9), done: false }), meds = db.put("task", { text: "Morning Meds", reminder: { time: "08:00" } });
  const old = Array.from({ length: 4 }, (_, i) => db.put("task", { text: `Old ${i}`, reminder: { time: "09:00", repeat: { kind: "once" }, startDate: plus(-6 - i) } }, 6 + i));
  return { interview, dentist, late, meds, old };
}

describe("coming in", () => {
  it("by reading the board: the clash, the missed pills, the late task, and the old reminders as one pile, before the board", async () => {
    hisDay();
    const { status, body } = await call("board");
    expect(status).toBe(200);
    expect(Object.keys(body)[0]).toBe("intake");
    expect(body.intake!.first.map((f) => [f.title, f.why])).toEqual([["Interview and Dentist", "Overlap by 30 Min"], ["Morning Meds", "Missed Today"], ["Renew Passport", "Late 9 Days"], ["Interview", "On His Schedule"], ["Dentist", "On His Schedule"]]);
    expect(body.intake!.piles.map((p) => p.say)).toEqual(["4 Old Reminders, Their Day Gone, Never Done"]);
    expect(body.intake!.counts).toEqual({ now: 3, late_and_due: 2, idle: 4, waiting_on_him: 0 });
    expect(body.items).toEqual([]);
    expect((await call("board")).body).not.toHaveProperty("intake");
  });
  it("the visit is one small row of his settings that holds times and not a word of his", async () => {
    hisDay();
    await call("board");
    expect([...db.settings.keys()]).toEqual([`agent.entry.v1:${db.seats[0]!.id}`]);
    expect(db.settings.get(`agent.entry.v1:${db.seats[0]!.id}`)!.value).toEqual({ seats: { "": new Date(clock).toISOString() } });
    pass(61 * 60_000);
    expect((await call("board")).body).toHaveProperty("intake");
    expect(db.settings.size).toBe(1);
  });
  it("each assistant comes in for itself", async () => {
    hisDay();
    expect((await call("board", {}, 0)).body).toHaveProperty("intake");
    expect((await call("board", {}, 1)).body).toHaveProperty("intake");
  });
  it("at the connector door it is words first, then the answer", async () => {
    hisDay();
    const said = await tool("board");
    expect(said).toHaveLength(2);
    expect(said[0]!.split("\n").slice(0, 4)).toEqual(["What matters to Dave right now, read for you:", "1) Overlap by 30 Min: Interview and Dentist (Today 2:30 PM)", "2) Missed Today: Morning Meds (Today 8:00 AM)", `3) Late 9 Days: Renew Passport (Due ${plus(-9)})`]);
    expect(said[0]).toContain("4 Old Reminders, Their Day Gone, Never Done: Old 3, Old 2, Old 1, Old 0");
  });
  it("his switch off for one assistant: that one is told where he turns it on, and reads nothing of his", async () => {
    hisDay();
    db.seats[0]!.day = "never";
    const { body } = await call("board");
    expect(body.intake).toMatchObject({ state: "off", reason: expect.stringMatching(/on this assistant's page/) });
    expect(JSON.stringify(body)).not.toMatch(/Passport|Interview|Meds|Old 1/);
  });
  it("a database that does not answer the reading, or the row, or either write: the call stands and says what it could not read", async () => {
    hisDay();
    db.down.add("intake_rows");
    expect((await call("board")).body.intake).toMatchObject({ state: "unavailable" });
    db.down.clear();
    pass(2 * 60_000);
    db.down.add("scalar_setting").add("intake_finding");
    const { status, body } = await call("board");
    expect(status).toBe(200);
    expect(body.intake!.first.length).toBeGreaterThan(0);
    expect((await call("board")).body).not.toHaveProperty("intake");
    expect((await call("checkin")).body.intake!.blocks).toBeTruthy();
  });
});

describe("answering", () => {
  const first = async (as = 0) => (await call("intake", {}, as)).body.intake!;
  it("several at once: each its own receipt with a way back, one that cannot be done says why, and nothing of his changed", async () => {
    const { late } = hisDay(), before = JSON.stringify([...db.recs.values()]);
    const i = await first(), clash = i.first[0]!, meds = i.first[1]!, passport = i.first[2]!, pile = i.piles[0]!;
    db.edit(late.id, { due: plus(-1) });
    const { status, body } = await call("intake.answer", { answers: [
      { key: clash.key, rev: clash.rev, disposition: "raised", reason: "He cannot be at both" },
      { key: pile.key, rev: pile.rev, disposition: "raised", reason: "All four are long past" },
      { key: passport.key, rev: passport.rev, disposition: "raised" },
      { key: meds.key, rev: meds.rev, disposition: "no_action" },
      { key: `task:${"9".repeat(8)}-0000-4000-8000-000000000000`, rev: "1", disposition: "raised" },
    ] });
    expect(status).toBe(200);
    const r = body.receipts as { key: string; ok: boolean; said: string; next?: string; title?: string; count?: number; now?: { title: string; rev: string; why: string }; undo?: { method: string; params: { keys: string[] } } }[];
    expect([body.ok, body.done, body.not_done]).toEqual([false, 2, 3]);
    expect(r[0]).toMatchObject({ ok: true, title: "Interview and Dentist", undo: { method: "intake.undo", params: { keys: [clash.key] } } });
    expect(r[1]).toMatchObject({ ok: true, count: 4, title: "Old 3, Old 2, Old 1, Old 0" });
    expect(r[1]!.undo!.params.keys).toHaveLength(4);
    expect(r[2]).toMatchObject({ ok: false, said: "It changed since you read it.", now: { title: "Renew Passport", why: "Late 1 Day" } });
    expect(r[3]).toMatchObject({ ok: false, said: "no_action needs a reason." });
    expect(r[4]).toMatchObject({ ok: false, said: expect.stringMatching(/^Not open any more/) });
    // No refusal is a dead end: each says what to do instead.
    for (const x of r.filter((y) => !y.ok)) expect(x.next, x.key).toBeTruthy();
    expect([...db.findings.values()].filter((f) => f.disposition === "raised")).toHaveLength(5);
    // The one that had changed is answered as it is now, with what came back.
    expect((await call("intake.answer", { key: passport.key, rev: r[2]!.now!.rev, disposition: "raised" })).body).toMatchObject({ ok: true, title: "Renew Passport" });
    db.recs.get(late.id)!.data.due = plus(-9);
    expect(JSON.stringify([...db.recs.values()].map((x) => x.data))).toBe(JSON.stringify((JSON.parse(before) as { data: unknown }[]).map((x) => x.data)));
  });
  it("what another assistant has is theirs, by name and until when; what it let go is open", async () => {
    hisDay();
    const mine = (await first()).first[1]!;
    await call("intake.answer", { key: mine.key, rev: mine.rev, disposition: "looking" }, 0);
    const theirs = (await call("intake.answer", { key: mine.key, rev: mine.rev, disposition: "raised" }, 1)).body;
    expect(theirs).toMatchObject({ ok: false, held_by: "Dot", disposition: "looking", said: "Dot has this one (looking).", next: expect.stringContaining(new Date(clock + 30 * 60_000).toISOString()) });
    pass(31 * 60_000);
    expect((await call("intake.answer", { key: mine.key, rev: mine.rev, disposition: "raised" }, 1)).body).toMatchObject({ ok: true });
  });
  it("taken back: open again for everyone and off his list; only by the one who said it; nothing to take back is said", async () => {
    hisDay();
    const i = await first(), pile = i.piles[0]!, clash = i.first[0]!;
    await call("intake.answer", { answers: [{ key: pile.key, rev: pile.rev, disposition: "raised" }, { key: clash.key, rev: clash.rev, disposition: "handled" }] });
    expect(((await db.run("intake_digest", {})).data as { raised: unknown[] }).raised).toHaveLength(4);
    const keys = [...db.findings.keys()];
    const other = (await call("intake.undo", { keys: [keys[0]] }, 1)).body.receipts as { ok: boolean; said: string; next: string }[];
    expect(other[0]).toMatchObject({ ok: false, said: "Dot answered this one. Only they can take it back." });
    const { body } = await call("intake.undo", { keys });
    expect(body).toMatchObject({ ok: true, done: 5, not_done: 0 });
    expect((body.receipts as { said: string }[]).map((x) => x.said)).toEqual([...Array(4).fill("Off his list, and open again for everyone."), "Open again for everyone."]);
    expect(((await db.run("intake_digest", {})).data as { raised: unknown[] }).raised).toEqual([]);
    expect((await first(1)).piles[0]!.count).toBe(4);
    expect((await first(0)).first[0]!.key).toBe(clash.key);
    expect(((await call("intake.undo", { keys: [`task:${"9".repeat(8)}-0000-4000-8000-000000000000`] })).body.receipts as { said: string; next: string }[])[0]).toMatchObject({ said: "No answer stands on it, so there is nothing to take back.", next: expect.any(String) });
  });
  it("what became of what it raised is told on its next visit: with him, taken off his list, done", async () => {
    const { late, meds, interview } = hisDay(), i = await first();
    await call("intake.answer", { answers: i.first.slice(0, 3).map((f) => ({ key: f.key, rev: f.rev, disposition: "raised" })) });
    pass(2 * 60 * 60_000);
    const told = async () => (await call("board")).body.intake!.raised.map((r) => [r.said, r.now]);
    expect(await told()).toEqual(expect.arrayContaining([["Renew Passport", "With him. He has not settled it yet."]]));
    pass(2 * 60 * 60_000);
    await db.run("intake_digest_dismiss", { p_key: `task:${late.id}` });
    db.edit(meds.id, { reminder: { time: "08:00", lastDone: day } });
    db.edit(interview.id, { start: "16:00", end: "17:00" });
    expect(await told()).toEqual(expect.arrayContaining([["Renew Passport", "He took it off his list and left the record as it was."], ["Morning Meds", "Done."], ["Interview and Dentist", "The record changed since you raised it."]]));
  });
  it("Never: an answer says where he turns it on; a shape that is wrong says which part", async () => {
    hisDay();
    const f = (await first()).first[2]!;
    db.seats[0]!.day = "never";
    expect(await call("intake.answer", { key: f.key, rev: f.rev, disposition: "raised" })).toMatchObject({ status: 403, body: { code: "POLICY_NEVER", safe_message: expect.stringMatching(/on this assistant's page/) } });
    expect((await call("intake.undo", { keys: [f.key] })).status).toBe(403);
    db.seats[0]!.day = "free";
    expect(await call("intake.answer", { answers: [{ key: f.key, rev: f.rev, disposition: "raised" }, { key: f.key, rev: f.rev, disposition: "done" }] })).toMatchObject({ status: 422, body: { safe_message: expect.stringContaining("answers[1].disposition") } });
    expect(await call("intake.answer", {})).toMatchObject({ status: 422, body: { safe_message: expect.stringContaining("several in answers") } });
    expect(await call("intake.answer", { key: f.key, rev: f.rev, disposition: "raised", answers: [] })).toMatchObject({ status: 422 });
    expect(await call("intake.undo", { keys: [] })).toMatchObject({ status: 422, body: { safe_message: expect.stringContaining("keys") } });
  });
  it("a database that stops answering: none written is said as one thing to send again whole; the reading down, an answer is still taken", async () => {
    hisDay();
    const f = (await first()).first[2]!;
    db.down.add("intake_answer");
    expect(await call("intake.answer", { key: f.key, rev: f.rev, disposition: "raised" })).toMatchObject({ status: 503, body: { retryable: true } });
    expect(await call("intake.undo", { keys: [f.key] })).toMatchObject({ status: 200, body: { done: 0 } });
    db.down.clear();
    db.down.add("intake_rows");
    expect(await call("intake.answer", { key: f.key, rev: f.rev, disposition: "raised" })).toMatchObject({ status: 200, body: { ok: true } });
    expect((await call("intake.undo", { keys: [f.key] })).status).toBe(503);
  });
});
