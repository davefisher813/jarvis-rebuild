// WHAT MATTERS, FIRST (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and idle
// or due items, and surfaces what matters"). The order it is taken in, the piles, where a raised thing stands, and the desk an answer is checked at.
// Every date is built from the clock.
import { describe, it, expect } from "vitest";
import { BLOCK_CAP, ENTRY_HOW, FIRST_CAP, RAISED_DAYS, buildEntry, buildIntake, entryFromRows, intakeDesk, wallClock, type DeskSays, type IntakeAnswer, type IntakeDesk, type IntakeItem, type IntakeRows } from "./build";
import { INTAKE_SAYS, RAISED_SAYS } from "./words";

const TZ = "America/New_York";
const DAY = 86_400_000;
const NOW = (() => { const d = wallClock(Date.now(), TZ)!.date, t = Date.parse(`${d}T15:00:00Z`); return wallClock(t, TZ)!.time === "10:00" ? t : t - 3_600_000; })();
const today = wallClock(NOW, TZ)!.date;
const plus = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const ago = (n: number) => new Date(NOW - n * DAY).toISOString();
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const item = (type: IntakeItem["type"], data: Record<string, unknown>, updated = ago(1)): IntakeItem => ({ id: id(), type, rev: `r${n}`, updated_at: updated, data });
const rows = (items: IntakeItem[], over: Partial<IntakeRows> = {}): IntakeRows => ({ version: 1, as_of: new Date(NOW).toISOString(), timezone: TZ, zone_from: "owner", items, more: false, waiting: [], answers: [], section: [], ...over });
const answer = (i: { key: string; rev: string }, over: Partial<IntakeAnswer> = {}): IntakeAnswer => ({ key: i.key, rev: i.rev, disposition: "handled", by: "Dot", mine: false, until: null, expires_at: null, answered_at: ago(0), ...over });
const flag = { key: `flag:${id()}`, kind: "flag" as const, rev: "f1", at: ago(0), title: "stalled" };
const question = { key: `question:${id()}`, kind: "question" as const, rev: "q1", at: ago(0), title: "Which Hotel?" };
const missedMeds = () => item("reminder", { text: "Morning Meds", reminder: { time: "08:00", followUp: { delayMinutes: 15, maxCount: 1, stopAt: null } } });
const oldReminder = (text: string, days = 5) => item("reminder", { text, reminder: { time: "09:00", repeat: { kind: "once" }, startDate: plus(-days) } }, ago(days));
const at = (days: number) => NOW + days * DAY;
const desk = (r: IntakeRows, now = NOW) => intakeDesk(r, now) as IntakeDesk;

describe("a thing that belongs to one day is that day's", () => {
  const all = (r: IntakeRows, now: number) => { const b = buildIntake(r, now).blocks; return [...b.now.findings, ...b.late_and_due.findings]; };
  it("this week's practice and today's missed pills, answered, are handed over again next week and tomorrow", () => {
    const practice = item("event", { title: "Practice", date: plus(-7), start: "17:00", end: "18:00", recurrence: "weekly" }), meds = missedMeds();
    const first = all(rows([practice, meds]), NOW);
    expect(first.map((f) => f.title)).toEqual(["Practice", "Morning Meds"]);
    const answers = first.map((f) => answer(f, { disposition: "raised" }));
    expect(all(rows([practice, meds], { answers }), NOW)).toEqual([]);
    // Tomorrow the pills are missed again: a new thing, though nothing about the record changed.
    expect(all(rows([practice, meds], { answers }), at(1)).map((f) => f.title)).toEqual(["Morning Meds"]);
    expect(all(rows([practice, meds], { answers }), at(7)).map((f) => f.title)).toEqual(["Practice", "Morning Meds"]);
  });
  it("a reminder answered while it was still to come is new again once it is missed", () => {
    const meds = item("reminder", { text: "Midday Meds", reminder: { time: "11:00", followUp: { delayMinutes: 15, maxCount: 1, stopAt: null } } });
    const before = buildIntake(rows([meds]), NOW).blocks.now.findings[0]!;
    expect(before.why).toBe("Reminder Still to Come");
    const later = buildIntake(rows([meds], { answers: [answer(before)] }), NOW + 4 * 3_600_000).blocks.late_and_due.findings;
    expect(later.map((f) => [f.title, f.why])).toEqual([["Midday Meds", "Missed Today"]]);
  });
  it("a late task answered stays answered day after day; one due today that slips is new as late", () => {
    const late = item("task", { text: "Renew Passport", due: plus(-9) }), due = item("task", { text: "Send Invoice", due: today });
    const found = buildIntake(rows([late, due]), NOW).blocks.late_and_due.findings, answers = found.map((f) => answer(f));
    expect(buildIntake(rows([late, due], { answers }), at(1)).blocks.late_and_due.findings.map((f) => [f.title, f.why])).toEqual([["Send Invoice", "Late 1 Day"]]);
  });
  it("every revision is one the database takes: no spaces, under 120", () => {
    const micros = "1798329601123456", items = [item("event", { title: "A", date: today, start: "14:00", end: "15:00" }), item("event", { title: "B", date: today, start: "14:30", end: "15:00" }), missedMeds()].map((i) => ({ ...i, rev: micros }));
    for (const f of all(rows(items), NOW)) { expect(f.rev).toMatch(/^[!-~]+$/); expect(f.rev.length).toBeLessThanOrEqual(120); }
  });
});

describe("first: what matters, in order, across the blocks", () => {
  it("a clash, what is on now, trouble, what was missed, what is late, a question, what is due, what is next", () => {
    const a = item("event", { title: "Interview", date: today, start: "14:00", end: "15:00" }), b = item("event", { title: "Dentist", date: today, start: "14:30", end: "15:00" });
    const on = item("event", { title: "Standup", date: today, start: "09:45", end: "10:30" });
    const got = buildIntake(rows([a, b, on, missedMeds(), item("task", { text: "Renew Passport", due: plus(-9) }), item("task", { text: "Send Invoice", due: today })], { waiting: [question, flag] }), NOW).first;
    expect(got.map((f) => [f.block, f.title])).toEqual([
      ["now", "Interview and Dentist"], ["now", "Standup"], ["waiting_on_him", "stalled"], ["late_and_due", "Morning Meds"], ["late_and_due", "Renew Passport"], ["waiting_on_him", "Which Hotel?"],
    ]);
    // It is the same finding as in its block, key and rev, so an answer from either place is one answer.
    expect(got[4]).toMatchObject({ key: expect.stringMatching(/^task:/), rev: expect.any(String), why: "Late 9 Days" });
    expect(got[0]).not.toHaveProperty("cause");
  });
  it("holds six when nothing is urgent, and never more than two of what is only next", () => {
    const events = ["11:00", "12:00", "13:00", "14:00"].map((t) => item("event", { title: `At ${t}`, date: today, start: t, end: `${t.slice(0, 2)}:30` }));
    const due = ["a", "b", "c", "d"].map((t) => item("task", { text: t, due: today }));
    const got = buildIntake(rows([...events, ...due]), NOW).first;
    expect(got.length).toBeLessThanOrEqual(FIRST_CAP);
    expect(got.map((f) => f.title)).toEqual(["a", "b", "c", "At 11:00", "At 12:00"]);
  });
  it("never leaves an urgent one out: each is here by name, or in a pile that counts it", () => {
    const late = Array.from({ length: 20 }, (_, i) => item("task", { text: `Late ${i}`, due: plus(-1 - i) })), on = Array.from({ length: 4 }, (_, i) => item("event", { title: `On ${i}`, date: today, start: "09:30", end: "11:00" }));
    const r = rows([...late, ...on], { waiting: [flag] }), i = buildIntake(r, NOW);
    const urgent = [...i.blocks.now.findings, ...i.blocks.late_and_due.findings, ...i.blocks.waiting_on_him.findings].filter((f) => f.urgent), named = new Set(i.first.map((f) => f.key));
    const pile = i.piles.find((p) => p.key === "pile:task.late")!;
    expect(pile.count).toBe(20);
    expect(urgent.filter((f) => !named.has(f.key) && f.kind !== "task")).toEqual([]);
    // The two that lead the pile are named: the most late.
    expect(i.first.filter((f) => f.kind === "task").map((f) => f.title)).toEqual(["Late 19", "Late 18"]);
    expect(BLOCK_CAP).toBeLessThan(urgent.length);
  });
  it("leaves out what another assistant is on, and what was answered", () => {
    const a = item("task", { text: "Theirs", due: plus(-2) }), b = item("task", { text: "Done With", due: plus(-2) }), c = item("task", { text: "Open", due: plus(-2) });
    const answers = [answer({ key: `task:${a.id}`, rev: a.rev }, { disposition: "looking" }), answer({ key: `task:${b.id}`, rev: b.rev })];
    expect(buildIntake(rows([a, b, c], { answers }), NOW).first.map((f) => f.title)).toEqual(["Open"]);
  });
});

describe("piles: what sits for one reason is one thing", () => {
  it("his nine old reminders are one line with five names, and none of them is in first", () => {
    const old = Array.from({ length: 9 }, (_, i) => oldReminder(`Old ${i}`, 5 + i)), i = buildIntake(rows(old), NOW);
    expect(i.piles).toEqual([{ key: "pile:reminder.spent", rev: expect.stringMatching(/^9\.[0-9a-f]{16}$/), count: 9, say: "9 Old Reminders, Their Day Gone, Never Done", names: ["Old 8", "Old 7", "Old 6", "Old 5", "Old 4"] }]);
    expect(i.first).toEqual([]);
    expect(i.blocks.idle.findings).toHaveLength(9);
  });
  it("one he ticks days later is done with, and so is one finished outright: neither is said to be never done again", () => {
    const left = oldReminder("Left"), ticked = oldReminder("Ticked"), finished = oldReminder("Finished");
    (ticked.data.reminder as { lastDone?: string }).lastDone = today;
    finished.data.done = true;
    expect(buildIntake(rows([left, ticked, finished]), NOW).blocks.idle.findings.map((f) => f.title)).toEqual(["Left"]);
  });
  it("two are not a pile, and stand by name", () => {
    const i = buildIntake(rows([oldReminder("One"), oldReminder("Two", 6)]), NOW);
    expect(i.piles).toEqual([]);
    expect(i.first.map((f) => f.title)).toEqual(["Two", "One"]);
  });
  it("its revision is exactly what is in it: the same again when read again, another when one joins, changes or is answered", () => {
    const old = [oldReminder("A"), oldReminder("B"), oldReminder("C"), oldReminder("D")], rev = (r: IntakeRows) => buildIntake(r, NOW).piles[0]!.rev, was = rev(rows(old));
    expect(rev(rows([...old].reverse()))).toBe(was);
    expect(rev(rows([...old, oldReminder("E")]))).not.toBe(was);
    expect(rev(rows(old.map((o, i) => (i ? o : { ...o, rev: "changed" }))))).not.toBe(was);
    expect(rev(rows(old, { answers: [answer({ key: `reminder:${old[0]!.id}`, rev: old[0]!.rev })] }))).not.toBe(was);
  });
});

describe("the short one, for whoever comes in by another door", () => {
  it("is what matters, the piles, how many are open, and how to go on", () => {
    const e = buildEntry(rows([item("task", { text: "Renew Passport", due: plus(-9) }), item("event", { title: "Dinner", date: today, start: "19:00", end: "20:00" }), oldReminder("A"), oldReminder("B"), oldReminder("C")], { waiting: [question], section: ["Recruiting email"] }), NOW);
    expect(e).toMatchObject({ short: true, counts: { now: 1, late_and_due: 1, idle: 3, waiting_on_him: 1 }, yours: ["Recruiting email"], raised: [] });
    expect(e.first.map((f) => f.title)).toEqual(["Renew Passport", "Which Hotel?", "Dinner"]);
    expect(e.piles.map((p) => p.count)).toEqual([3]);
    expect(e.how).toBe(ENTRY_HOW);
    expect(e).not.toHaveProperty("blocks");
    expect(e).not.toHaveProperty("cut");
  });
  it("a title too long to hand over ends at a word and says so, and one the server cut already does too", () => {
    const long = "Set the wake sender: RESEND_API_KEY and JARVIS_WAKE_EMAIL_TO are configured in the project, then send one test wake to every seat and read back what each of them answered";
    const titles = (title: string) => buildEntry(rows([], { waiting: [{ ...question, title }] }), NOW).first.map((f) => f.title);
    for (const t of [long, long.slice(0, 160)]) {
      const [said] = titles(t);
      expect(said!.length).toBeLessThanOrEqual(160);
      expect(said).toMatch(/\w…$/);
      expect(long.split(" ")).toContain(said!.slice(0, -1).split(" ").at(-1));
    }
    expect(titles("Which Hotel?")).toEqual(["Which Hotel?"]);
  });
  it("says why where a count should be when a block could not be read, and says when the reading was cut", () => {
    const e = buildEntry(rows([item("task", { text: "Renew Passport", due: plus(-9) }), oldReminder("A")], { timezone: null, more: true }), NOW);
    expect(e.counts).toEqual({ now: INTAKE_SAYS.zoneUnknown, late_and_due: INTAKE_SAYS.zoneUnknown, idle: 1, waiting_on_him: 0 });
    expect(e.cut).toBe(INTAKE_SAYS.cut);
  });
  it("a refusal is a refusal and junk is unreadable, as for the whole one", () => {
    expect(entryFromRows({ blocked: "day" }, NOW)).toEqual({ state: "off", reason: INTAKE_SAYS.dayOff });
    expect(entryFromRows({ blocked: "read" }, NOW)).toEqual({ state: "off", reason: INTAKE_SAYS.readOff });
    expect(entryFromRows("nonsense", NOW)).toEqual({ state: "unavailable", reason: INTAKE_SAYS.unreadable });
  });
});

describe("raised: what became of what this assistant put to him", () => {
  const mine = (i: { key: string; rev: string }, over: Partial<IntakeAnswer> = {}) => answer(i, { mine: true, disposition: "raised", ...over });
  const of = (i: IntakeItem, rev = i.rev) => ({ key: `${i.type}:${i.id}`, rev });
  const stands = (r: IntakeRows, left: ReadonlySet<string> | null = new Set()) => buildIntake(r, NOW, { left }).raised.map((x) => [x.said, x.now]);
  it("with him, taken off his list, changed, done, gone, over, gone by: each said as what it is", () => {
    const open = item("task", { text: "Renew Passport", due: plus(-9) }), left = item("task", { text: "Taxes", due: plus(-2) }), moved = item("task", { text: "Call Bank", due: plus(3) });
    const clash = [item("event", { title: "A", date: plus(-1), start: "14:00", end: "15:00" }), item("event", { title: "B", date: plus(-1), start: "14:30", end: "15:00" })];
    const slipped = item("task", { text: "Send Invoice", due: plus(-1) }), done = item("reminder", { text: "Meds", reminder: { time: "08:00", lastDone: today } });
    const answers = [mine(of(open)), mine(of(left)), mine(of(moved, "older")), mine({ key: `task:${id()}`, rev: "x" }), mine(of(slipped, `${slipped.rev}@${plus(-1)}`)), mine(of(done, `older@${today}/missed`)),
      mine({ key: `clash:${clash.map((c) => c.id).sort().join("+")}`, rev: `${clash[0]!.rev}+${clash[1]!.rev}@${plus(-1)}` })];
    expect(stands(rows([open, left, moved, slipped, done, ...clash], { answers }), new Set([`task:${left.id}`]))).toEqual([
      ["Renew Passport", RAISED_SAYS.open], ["Taxes", RAISED_SAYS.left], ["Call Bank", RAISED_SAYS.changed], ["Something you raised (task)", RAISED_SAYS.gone],
      ["Send Invoice", RAISED_SAYS.wentBy], ["Meds", RAISED_SAYS.done], ["A and B", RAISED_SAYS.over],
    ]);
  });
  it("says it does not know whether he saw it when that could not be read, and never calls gone what was only not read", () => {
    const open = item("task", { text: "Renew Passport", due: plus(-9) });
    expect(stands(rows([open], { answers: [mine(of(open))] }), null)).toEqual([["Renew Passport", RAISED_SAYS.same]]);
    expect(stands(rows([], { more: true, answers: [mine(of(open))] }))).toEqual([["Something you raised (task)", RAISED_SAYS.unread]]);
  });
  it("three that stand alike are one line; another assistant's are not told; an old one is not told", () => {
    const three = ["A", "B", "C"].map((t) => item("task", { text: t, due: plus(-3) })), other = item("task", { text: "Theirs", due: plus(-3) }), old = item("task", { text: "Old", due: plus(-9) });
    const answers = [...three.map((t) => mine(of(t))), answer(of(other), { disposition: "raised" }), mine(of(old), { answered_at: ago(RAISED_DAYS + 1) })];
    expect(buildIntake(rows([...three, other, old], { answers }), NOW, { left: new Set() }).raised).toEqual([{ said: "3 tasks you raised", at: ago(0), now: RAISED_SAYS.open, count: 3 }]);
  });
  it("a question he has since answered is gone, and one still open is with him by its own words", () => {
    const answers = [mine({ key: question.key, rev: "q1" }), mine({ key: `question:${id()}`, rev: "q9" })];
    expect(stands(rows([], { waiting: [question], answers }))).toEqual([["Which Hotel?", RAISED_SAYS.open], ["Something you raised (question)", RAISED_SAYS.gone]]);
  });
});

describe("the desk an answer is checked at", () => {
  const late = item("task", { text: "Renew Passport", due: plus(-9) }), key = `task:${late.id}`;
  it("open as he read it; changed, with what it is now; gone when it is", () => {
    expect(desk(rows([late])).of(key, late.rev)).toEqual({ state: "open", of: [{ key, rev: late.rev, title: "Renew Passport" }] });
    expect(desk(rows([late])).of(key, "older")).toMatchObject({ state: "changed", now: { key, rev: late.rev, title: "Renew Passport", why: "Late 9 Days" } });
    expect(desk(rows([])).of(key, late.rev)).toEqual({ state: "gone" });
  });
  it("nothing is called gone when not everything was read, or his clock is not known; what waits on him is always all there", () => {
    expect(desk(rows([], { more: true })).of(key, late.rev)).toEqual({ state: "unseen" });
    expect(desk(rows([late], { timezone: null })).of(key, late.rev)).toEqual({ state: "unseen" });
    expect(desk(rows([], { more: true })).of(question.key, "q1")).toEqual({ state: "gone" });
  });
  it("held by the one who has it, and until when; not by one who said it is not theirs, and not by this one", () => {
    const until = new Date(NOW + 1_800_000).toISOString(), says = (over: Partial<IntakeAnswer>): DeskSays["state"] => desk(rows([late], { answers: [answer({ key, rev: late.rev }, over)] })).of(key, late.rev).state;
    expect(desk(rows([late], { answers: [answer({ key, rev: late.rev }, { disposition: "looking", expires_at: until })] })).of(key, late.rev)).toEqual({ state: "held", by: "Dot", disposition: "looking", until });
    expect(says({ disposition: "raised" })).toBe("held");
    expect(says({ disposition: "not_mine" })).toBe("open");
    expect(says({ disposition: "unavailable" })).toBe("open");
    expect(says({ disposition: "raised", mine: true })).toBe("open");
    expect(says({ disposition: "raised", rev: "older" })).toBe("open");
  });
  it("a pile is every one of it, changed when it is not the pile that was read, gone when it is no pile", () => {
    const old = Array.from({ length: 7 }, (_, i) => oldReminder(`Old ${i}`)), r = rows(old), pile = buildIntake(r, NOW).piles[0]!;
    const open = desk(r).of(pile.key, pile.rev) as Extract<DeskSays, { state: "open" }>;
    expect(open.of.map((o) => o.title).sort()).toEqual(old.map((o) => String(o.data.text)).sort());
    expect(open.of.every((o) => o.key.startsWith("reminder:") && o.rev)).toBe(true);
    expect(desk(rows(old.slice(1))).of(pile.key, pile.rev)).toMatchObject({ state: "changed", now: { key: pile.key, count: 6 } });
    expect(desk(rows(old.slice(5))).of(pile.key, pile.rev)).toEqual({ state: "gone" });
  });
  it("what stands on a key, whoever gave it, by its name even when it is no finding any more; nothing for nothing", () => {
    const far = item("task", { text: "Moved to Next Month", due: plus(30) });
    const d = desk(rows([far], { answers: [answer({ key: `task:${far.id}`, rev: "older" }, { disposition: "raised", mine: true })] }));
    expect(d.standing(`task:${far.id}`)).toEqual({ rev: "older", mine: true, by: "Dot", disposition: "raised", title: "Moved to Next Month" });
    expect(d.standing(key)).toBeNull();
  });
  it("is off when he has not opened his day, in the words that say where he does; null when it could not be read", () => {
    expect(intakeDesk({ blocked: "day" }, NOW)).toEqual({ off: INTAKE_SAYS.dayOff });
    expect(intakeDesk(null, NOW)).toBeNull();
  });
});
