// Dave, 24 December 2026: "when an agent goes into HAiGEN there's a handful of things it automatically does initially, right away." The
// reading every assistant gets at check-in, held to the same rules his own screens use. Every date here is built from the clock.
import { describe, it, expect } from "vitest";
import { BLOCK_CAP, IDLE_DAYS, INTAKE_HOW, buildIntake, readRows, wallClock, type IntakeAnswer, type IntakeItem, type IntakeRows } from "./build";

const TZ = "America/New_York";
const DAY = 86_400_000;
// A fixed time of day on today's date in his zone: 10:00 AM there, whatever the server's own clock says.
const wallNow = wallClock(Date.now(), TZ)!;
const NOW = Date.parse(`${wallNow.date}T15:00:00Z`) + (wallClock(Date.parse(`${wallNow.date}T15:00:00Z`), TZ)!.time === "10:00" ? 0 : -3_600_000);
const today = wallClock(NOW, TZ)!.date;
const plus = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const ago = (n: number) => new Date(NOW - n * DAY).toISOString();
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const item = (type: IntakeItem["type"], data: Record<string, unknown>, updated = ago(1)): IntakeItem => ({ id: id(), type, rev: `r${n}`, updated_at: updated, data });
const rows = (items: IntakeItem[], over: Partial<IntakeRows> = {}): IntakeRows => ({ version: 1, as_of: new Date(NOW).toISOString(), timezone: TZ, zone_from: "owner", items, more: false, waiting: [], answers: [], section: [], ...over });
const answer = (i: { key: string; rev: string }, over: Partial<IntakeAnswer>): IntakeAnswer => ({ key: i.key, rev: i.rev, disposition: "handled", by: "Dot", mine: false, until: null, expires_at: null, answered_at: ago(0), ...over });

describe("his clock", () => {
  it("is 10:00 AM in his zone for these tests, on his date", () => {
    expect(wallClock(NOW, TZ)).toEqual({ date: today, time: "10:00" });
  });
  it("a zone nobody knows is no clock at all", () => {
    expect(wallClock(NOW, "Mars/Olympus")).toBeNull();
  });
});

describe("NOW: the next 24 hours", () => {
  it("lists what is still ahead today and tomorrow morning, in his own times, and leaves out what is over", () => {
    const over = item("event", { title: "Breakfast", date: today, start: "07:00", end: "08:00" });
    const on = item("event", { title: "Standup", date: today, start: "09:45", end: "10:30" });
    const later = item("event", { title: "Dinner with Marco", date: today, start: "19:00", end: "20:00", travelMin: 30 });
    const early = item("event", { title: "Gym", date: plus(1), start: "06:30", end: "07:30" });
    const beyond = item("event", { title: "Lunch Tomorrow", date: plus(1), start: "12:00", end: "13:00" });
    const b = buildIntake(rows([over, on, later, early, beyond]), NOW).blocks.now;
    expect(b.state).toBe("ok");
    expect(b.findings.map((f) => [f.title, f.when, f.why])).toEqual([
      ["Standup", "Today 9:45 AM", "Happening Now"],
      ["Dinner with Marco", "Today 7:00 PM · Leave by 6:30 PM", "On His Schedule"],
      ["Gym", "Tomorrow 6:30 AM", "On His Schedule"],
    ]);
    expect(b.findings[0]!.key).toBe(`event:${on.id}`);
  });
  it("a weekly event is read by the app's own rule, and a skipped date is skipped", () => {
    const weekly = item("event", { title: "Practice", date: plus(-7), start: "17:00", end: "18:00", recurrence: "weekly" });
    const skipped = item("event", { title: "Class", date: plus(-7), start: "18:30", end: "19:00", recurrence: "weekly", exdates: [today] });
    expect(buildIntake(rows([weekly, skipped]), NOW).blocks.now.findings.map((f) => f.title)).toEqual(["Practice"]);
  });
  it("a clash leads the block, keyed to both events so a change to either makes it new", () => {
    const a = item("event", { title: "Interview", date: today, start: "14:00", end: "15:00" });
    const b = item("event", { title: "Dentist", date: today, start: "14:30", end: "15:00" });
    const f = buildIntake(rows([a, b]), NOW).blocks.now.findings[0]!;
    expect(f.kind).toBe("clash");
    expect(f.title).toBe("Interview and Dentist");
    expect(f.why).toBe("Overlap by 30 Min");
    expect(f.key).toBe(`clash:${[a.id, b.id].sort().join("+")}`);
    expect(f.rev).toContain("+");
  });
  it("a reminder still to come today is in it; one already ticked is not", () => {
    const meds = item("reminder", { text: "Evening Meds", reminder: { time: "21:00" } });
    const done = item("reminder", { text: "Vitamins", reminder: { time: "20:00", lastDone: today } });
    expect(buildIntake(rows([meds, done]), NOW).blocks.now.findings.map((f) => [f.title, f.when])).toEqual([["Evening Meds", "Today 9:00 PM"]]);
  });
});

describe("LATE AND DUE", () => {
  it("the most late first, then missed reminders, then what is due today; a slipped daily is today's, never late", () => {
    const veryLate = item("task", { text: "Renew Passport", due: plus(-9) });
    const late = item("task", { text: "Call the Bank", due: plus(-1) });
    const dueToday = item("task", { text: "Send Invoice", due: today });
    const daily = item("task", { text: "Walk", due: plus(-3), recurrence: "daily" });
    const future = item("task", { text: "Taxes", due: plus(20) });
    const missed = item("reminder", { text: "Morning Meds", reminder: { time: "08:00", followUp: { delayMinutes: 15, maxCount: 1, stopAt: null } } });
    const b = buildIntake(rows([dueToday, late, future, veryLate, daily, missed]), NOW).blocks.late_and_due;
    expect(b.findings.map((f) => [f.title, f.why])).toEqual([
      ["Renew Passport", "Late 9 Days"], ["Call the Bank", "Late 1 Day"], ["Morning Meds", "Missed Today"], ["Send Invoice", "Due Today"], ["Walk", "Due Today"],
    ]);
  });
});

describe("IDLE: what has sat", () => {
  it("a dateless task untouched two weeks, a one-time reminder whose day passed, a long pause and an old waiting-on", () => {
    const stale = item("task", { text: "Look Into Solar" }, ago(IDLE_DAYS + 7));
    const fresh = item("task", { text: "Buy Milk" }, ago(2));
    const dated = item("task", { text: "Has a Date", due: plus(30) }, ago(40));
    const spent = item("reminder", { text: "Call Mom", reminder: { time: "17:00", repeat: { kind: "once" }, startDate: plus(-10) } }, ago(10));
    const paused = item("reminder", { text: "Stretch", reminder: { time: "07:00", paused: true } }, ago(30));
    const waiting = item("waiting", { title: "Quote from Roofer", counterpartyDisplay: "Sam", startedAt: ago(25) });
    const followed = item("waiting", { title: "Refund", startedAt: ago(25), followUpOn: plus(3) });
    const b = buildIntake(rows([stale, fresh, dated, spent, paused, waiting, followed]), NOW).blocks.idle;
    expect(b.findings.map((f) => [f.title, f.why])).toEqual([
      ["Stretch", "Paused 30 Days"], ["Quote from Roofer", "Waiting 25 Days"], ["Look Into Solar", `Untouched ${IDLE_DAYS + 7} Days · No Date`], ["Call Mom", "Its Day Passed · Never Done"],
    ]);
    expect(b.findings.find((f) => f.title === "Call Mom")!.when).toBe(`Was for ${plus(-10)}`);
  });
});

describe("unavailable is never empty", () => {
  it("with no time zone the two blocks that need his clock say so, and idle and waiting are still read", () => {
    const stale = item("task", { text: "Look Into Solar" }, ago(40));
    const i = buildIntake(rows([stale, item("task", { text: "Late", due: plus(-2) })], { timezone: null, zone_from: null, waiting: [{ key: `question:${id()}`, kind: "question", rev: "q1", at: ago(0), title: "Which quote?" }] }), NOW);
    expect(i.blocks.now).toEqual({ state: "unavailable", reason: "His time zone is not known yet. It is saved the next time he opens the app.", findings: [], more: 0, settled: 0 });
    expect(i.blocks.late_and_due.state).toBe("unavailable");
    expect(i.blocks.idle.findings.map((f) => f.title)).toEqual(["Look Into Solar"]);
    expect(i.blocks.waiting_on_him.findings.map((f) => [f.title, f.why])).toEqual([["Which quote?", "A Question for Him"]]);
  });
  it("a cut read says it may be short", () => {
    expect(buildIntake(rows([], { more: true }), NOW).blocks.idle.reason).toBe("Not every record was read, so this may be short.");
  });
  it("what the database handed over is checked: a refusal is a refusal, junk is unreadable, a bad row is dropped", () => {
    expect(readRows({ blocked: "day" })).toEqual({ blocked: "day" });
    expect(readRows(null)).toBeNull();
    expect(readRows({ version: 2, as_of: "x", items: [], waiting: [], answers: [] })).toBeNull();
    const good = item("task", { text: "A" });
    const r = readRows({ version: 1, as_of: "2026-01-01T00:00:00Z", timezone: "", items: [good, { id: 5 }, { ...good, type: "note" }], waiting: [], answers: [], section: ["One", 2] }) as IntakeRows;
    expect(r.items).toEqual([good]);
    expect(r.timezone).toBeNull();
    expect(r.section).toEqual(["One"]);
  });
});

describe("one assistant raises a thing, once", () => {
  const late = () => item("task", { text: "Call the Bank", due: plus(-1) });
  it("answered by anyone, it is not handed out again, and it is counted", () => {
    const t = late();
    const b = buildIntake(rows([t], { answers: [answer({ key: `task:${t.id}`, rev: t.rev }, { disposition: "raised" })] }), NOW).blocks.late_and_due;
    expect(b.findings).toEqual([]);
    expect(b.settled).toBe(1);
  });
  it("the record changed since the answer: it is a new finding", () => {
    const t = late();
    expect(buildIntake(rows([t], { answers: [answer({ key: `task:${t.id}`, rev: "older" }, { disposition: "handled" })] }), NOW).blocks.late_and_due.findings).toHaveLength(1);
  });
  it("another assistant is on it: it is shown as theirs", () => {
    const t = late();
    expect(buildIntake(rows([t], { answers: [answer({ key: `task:${t.id}`, rev: t.rev }, { disposition: "looking", by: "Duet" })] }), NOW).blocks.late_and_due.findings[0]!.held).toEqual({ by: "Duet", disposition: "looking" });
  });
  it("'not mine' clears it for the one who said so and for nobody else", () => {
    const t = late();
    const a = { key: `task:${t.id}`, rev: t.rev };
    expect(buildIntake(rows([t], { answers: [answer(a, { disposition: "not_mine", mine: true })] }), NOW).blocks.late_and_due.findings).toEqual([]);
    expect(buildIntake(rows([t], { answers: [answer(a, { disposition: "not_mine", mine: false })] }), NOW).blocks.late_and_due.findings).toHaveLength(1);
  });
});

describe("the shape every assistant gets", () => {
  // Dot's note (24 December 2026): a cap must never hide an urgent thing behind a count, and a capped block must never read as clear.
  it("every urgent finding is shown past twelve; the rest wait behind a cursor, twelve at a time, and nothing is dropped", () => {
    const lateOnes = Array.from({ length: BLOCK_CAP + 5 }, (_, k) => item("task", { text: `Late ${k}`, due: plus(-1 - k) }));
    const dueToday = Array.from({ length: 30 }, (_, k) => item("task", { text: `Today ${k}`, due: today }));
    const all = rows([...lateOnes, ...dueToday]);
    const b = buildIntake(all, NOW).blocks.late_and_due;
    // All seventeen late ones, though the cap is twelve; none of today's fit, and all thirty are counted and reachable.
    expect(b.findings).toHaveLength(17);
    expect(b.findings.every((f) => f.urgent && f.why.startsWith("Late"))).toBe(true);
    expect(b).toMatchObject({ more: 30, next: "late_and_due:0" });
    const seen = new Set(b.findings.map((f) => f.key));
    let next = b.next, reads = 0;
    while (next) {
      const page = buildIntake(all, NOW, { after: next }).blocks.late_and_due;
      expect(page.findings.length).toBeLessThanOrEqual(BLOCK_CAP);
      for (const f of page.findings) { expect(seen.has(f.key), "read twice: " + f.key).toBe(false); seen.add(f.key); }
      next = page.next; reads++;
      if (!next) expect(page.more).toBe(0);
    }
    expect(reads).toBe(3);
    expect(seen.size).toBe(47);
  });
  it("with few urgent, the rest fill what is left of twelve", () => {
    const many = [item("task", { text: "Late", due: plus(-2) }), ...Array.from({ length: 20 }, (_, k) => item("task", { text: `Today ${k}`, due: today }))];
    const b = buildIntake(rows(many), NOW).blocks.late_and_due;
    expect(b.findings).toHaveLength(BLOCK_CAP);
    expect(b.findings[0]).toMatchObject({ title: "Late", urgent: true });
    expect(b).toMatchObject({ more: 9, next: "late_and_due:11" });
    const page = buildIntake(rows(many), NOW, { after: b.next }).blocks.late_and_due;
    expect(page.findings).toHaveLength(9);
    expect(page.more).toBe(0);
    expect(page.next).toBeUndefined();
  });
  it("a cursor pages its own block only, a bad one is no cursor, and one past the end is empty with nothing more", () => {
    const many = Array.from({ length: 20 }, (_, k) => item("task", { text: `Today ${k}`, due: today }));
    const first = buildIntake(rows(many), NOW);
    expect(buildIntake(rows(many), NOW, { after: "idle:12" }).blocks.late_and_due).toEqual(first.blocks.late_and_due);
    for (const bad of ["late_and_due", "late_and_due:-1", "everything:0", 12, null, "late_and_due:12; drop"]) expect(buildIntake(rows(many), NOW, { after: bad }).blocks.late_and_due).toEqual(first.blocks.late_and_due);
    expect(buildIntake(rows(many), NOW, { after: "late_and_due:500" }).blocks.late_and_due).toMatchObject({ state: "ok", findings: [], more: 0 });
  });
  it("a block that fits says no more and offers no cursor", () => {
    const b = buildIntake(rows([item("task", { text: "One", due: today })]), NOW).blocks.late_and_due;
    expect(b.more).toBe(0);
    expect("next" in b).toBe(false);
  });
  it("the routine is said every time, with the assistant's own section lines, and a title is one clean line", () => {
    const i = buildIntake(rows([item("task", { text: "  Call\n the   Bank  ", due: today })], { section: [" Recruiting and work email ", ""] }), NOW);
    expect(i.how).toBe(INTAKE_HOW);
    expect(i.how.join(" ")).toMatch(/UNAVAILABLE means it could not be read/);
    expect(i.yours).toEqual(["Recruiting and work email"]);
    expect(i.blocks.late_and_due.findings[0]!.title).toBe("Call the Bank");
    expect(i.version).toBe(1);
  });
  it("a row with a date or a time that is not one is left out, never a crash", () => {
    const bad = [item("event", { title: "Broken", date: "soon", start: "09:00" }), item("event", { title: "No Start", date: today }), item("task", { text: "Odd Due", due: "whenever" }), item("reminder", { text: "No Rule" })];
    expect(() => buildIntake(rows(bad), NOW)).not.toThrow();
    const i = buildIntake(rows(bad), NOW);
    expect(i.blocks.now.findings).toEqual([]);
    expect(i.blocks.late_and_due.findings).toEqual([]);
  });
});
