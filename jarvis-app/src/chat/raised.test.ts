// @vitest-environment jsdom
// WHAT HIS ASSISTANTS FLAG, AS THE CARD HE IS SHOWN (raised.ts; Dave through Alfred, 26 December 2026). Real records on the real services. What a card says is
// worked out from them now, never from what the assistant wrote; what it wrote is shown as a quote of it.
import { beforeEach, describe, expect, it } from "vitest";
import { day, event, task, today, world, type World } from "./tools/world.test.kit";
import { readRaised, stillRaised } from "./raised";
import { ideaDue, mayOffer, type Idea, type IdeaMark } from "./ideas";
import { actOf, askWords, type Ask } from "./ask";
import { alwaysAsks } from "./ownRule";
import type { ChatMessage } from "./ChatService";
import type { RaisedFinding } from "../intake/ownerSide";
import { todayISO } from "../schedule/calendar";
import { weekdayShortDate } from "../shared/dateFormat";
import { rememberPrivateAreas } from "../categories/privateAreas";

const noon = new Date(`${today}T12:00:00`), night = new Date(`${today}T20:30:00`), HOUR = 3_600_000, dayOf = (ms: number) => todayISO(new Date(ms));
const flag = (kind: string, id: string, o: Partial<RaisedFinding> & { hoursAgo?: number } = {}): RaisedFinding => ({ key: `${kind}:${id}`, rev: "1", by: "Dot", reason: null, at: new Date(noon.getTime() - (o.hoursAgo ?? 2) * HOUR).toISOString(), ...o });
const read = async (w: World, rows: RaisedFinding[], all: ChatMessage[] = [], at = noon) => (await readRaised(rows, all, { desk: w.desk(at) }, dayOf))!;
const face = (i: Idea | undefined) => i && { by: i.by, title: i.title, ...(i.lines ? { lines: i.lines } : {}), why: i.why, ...(i.quoted ? { quoted: true } : {}), ways: i.options.map((o) => o.label) };
const old = async (w: World, text: string, days: number) => (await w.tasks.createReminder(text, { time: "09:00", repeat: { kind: "once" }, startDate: day(-days) } as never))!;
const content = (i: Idea, key: string) => actOf(i.options.find((o) => o.key === key)?.act);
beforeEach(() => { localStorage.clear(); rememberPrivateAreas([]); });

describe("nine old reminders are one card", () => {
  it("one: what it was for, that nobody marked it, and both ways out", async () => {
    const w = world(), id = await old(w, "call mom", 9);
    const { ideas, over } = await read(w, [flag("reminder", id, { hoursAgo: 40 })]);
    expect(over).toEqual([]);
    expect(ideas.map(face)).toEqual([{ by: "Dot", title: `Call Mom Was for ${weekdayShortDate(day(-9))}`, why: "It Was Never Marked Done", ways: ["Mark It Done", expect.stringMatching(/^Remind Me /), "Delete It"] }]);
    expect(content(ideas[0]!, "done")).toMatchObject({ kind: "edit", of: "task", items: [{ id, title: "call mom" }], set: { act: "done" }, reminders: true });
    // Still worth doing: it goes off again, at a time that has not gone by.
    const again = content(ideas[0]!, "again") as { set: { act: string; date: string } };
    expect(again).toMatchObject({ kind: "edit", of: "task", items: [{ id, title: "call mom" }], set: { act: "remind" } });
    expect(again.set.date >= day(0)).toBe(true);
    expect(alwaysAsks(content(ideas[0]!, "again")!)).toBe(false);
    expect(content(ideas[0]!, "drop")).toMatchObject({ kind: "delete_tasks", tasks: [{ id }] });
    // Marking his own done is done at the tap; taking one away never is.
    expect(alwaysAsks(content(ideas[0]!, "done")!)).toBe(false);
    expect(alwaysAsks(content(ideas[0]!, "drop")!)).toBe(true);
  });
  it("nine, from two of them: five names, how many more, the oldest, and one way to settle them all", async () => {
    const w = world(), ids: string[] = [];
    for (let n = 1; n <= 9; n++) ids.push(await old(w, `old thing ${n}`, n + 2));
    const { ideas } = await read(w, ids.map((id, n) => flag("reminder", id, { hoursAgo: 40, by: n % 2 ? "Claude" : "Dot" })));
    expect(ideas.map(face)).toEqual([{ by: "Dot and Claude", title: "You Have 9 Old Reminders", lines: ["Old Thing 9", "Old Thing 8", "Old Thing 7", "Old Thing 6", "Old Thing 5", "4 More"], why: `The Oldest Was for ${weekdayShortDate(day(-11))}`, ways: ["Mark Them Done", "Delete Them"] }]);
    expect((content(ideas[0]!, "done") as { items: unknown[] }).items).toHaveLength(9);
    expect(ideas[0]!.raised).toHaveLength(9);
  });
  it("what the assistant wrote is a quote of it, and never the app's own words", async () => {
    const w = world(), id = await old(w, "call mom", 9), [i] = (await read(w, [flag("reminder", id, { hoursAgo: 40, reason: "  Its day passed\n nine days ago " })])).ideas;
    expect(face(i)).toMatchObject({ why: "Its day passed nine days ago", quoted: true });
    const ask = { kind: "suggestion", state: "open", at: 0, title: i!.title, ...(i!.lines ? { lines: i!.lines } : {}), why: i!.why, quoted: true, by: i!.by } as Ask;
    expect(askWords(ask)).toBe(`Call Mom Was for ${weekdayShortDate(day(-9))}\nDot: \u201cIts day passed nine days ago\u201d`);
  });
});

describe("each kind of thing, and what settles it", () => {
  it("late, due today, and without a day", async () => {
    const w = world(), late = await task(w, "renew passport", { due: day(-3) }), due = await task(w, "send invoice", { due: today }), idle = await task(w, "sort the garage");
    const { ideas } = await read(w, [flag("task", idle.id, { hoursAgo: 60 }), flag("task", late.id, { reason: "Holds up the trip" }), flag("task", due.id, { rev: `1@${today}` })]);
    expect(ideas.map(face)).toEqual([
      { by: "Dot", title: "Renew Passport Is 3 Days Late", lines: [`It Was Due ${weekdayShortDate(day(-3))}`], why: "Holds up the trip", quoted: true, ways: ["Move It to Today", "It\u2019s Done"] },
      { by: "Dot", title: "Send Invoice Is Due Today", why: "It Is Still Open", ways: ["It\u2019s Done", "Move It to Tomorrow"] },
      { by: "Dot", title: "Sort the Garage Has No Day", why: "Nothing Will Bring It Up by Itself", ways: ["Remind Me Tonight, 7:00 PM", "Let It Go"] },
    ]);
    expect(content(ideas[0]!, "day")).toMatchObject({ kind: "edit", set: { act: "due", due: today } });
    expect(content(ideas[2]!, "set")).toMatchObject({ kind: "edit", set: { act: "remind", time: "19:00", date: today } });
    // In the evening today is no help.
    expect((await read(w, [flag("task", late.id)], [], night)).ideas[0]!.options[0]!.label).toBe("Move It to Tomorrow");
  });
  it("several late ones together", async () => {
    const w = world(), a = await task(w, "renew passport", { due: day(-3) }), b = await task(w, "book the bus", { due: day(-12) });
    expect((await read(w, [flag("task", a.id), flag("task", b.id)])).ideas.map(face)).toEqual([{ by: "Dot", title: "You Have 2 Late Tasks", lines: ["Book the Bus", "Renew Passport"], why: `The Oldest Was Due ${weekdayShortDate(day(-12))}`, ways: ["Move Them to Today", "They\u2019re Done"] }]);
  });
  it("a reminder missed, still to come, turned off, and with no time", async () => {
    const w = world(), make = async (text: string, r: object) => (await w.tasks.createReminder(text, r as never))!;
    const missed = await make("morning meds", { time: "08:00", followUp: { delayMinutes: 15, maxCount: 1, stopAt: null } }), next = await make("stretch", { time: "15:00" }), off = await make("water the plants", { time: "09:00", paused: true }), none = await make("oil change", { time: "", scheduleKind: "unscheduled" });
    const rows = [flag("reminder", missed, { rev: `1@${today}/missed` }), flag("reminder", next, { rev: `1@${today}` }), flag("reminder", off, { hoursAgo: 50 }), flag("reminder", none, { hoursAgo: 50 })];
    expect((await read(w, rows)).ideas.map(face)).toEqual([
      { by: "Dot", title: "Morning Meds Is Not Checked Off", why: "It Was for 8:00 AM Today", ways: ["I Did It", "Remind Me Tonight, 7:00 PM"] },
      { by: "Dot", title: "Stretch Is at 3:00 PM Today", why: "It Has Not Gone Off Yet", ways: ["Got It", "It\u2019s Done"] },
      { by: "Dot", title: "Water the Plants Is Turned Off", why: "Every Day, 9:00 AM", ways: ["Turn It Back On", "Delete It"] },
      { by: "Dot", title: "Oil Change Has No Time Set", why: "It Will Not Go Off Without One", ways: ["Remind Me Tonight, 7:00 PM", "Delete It"] },
    ]);
    // Late in the evening there is an hour or so left to be reminded in, and near midnight there is not.
    expect((await read(w, [rows[0]!], [], night)).ideas[0]!.options.map((o) => o.label)).toEqual(["I Did It", "Remind Me at 9:30 PM"]);
    expect((await read(w, [rows[0]!], [], new Date(`${today}T22:40:00`))).ideas[0]!.options.map((o) => o.label)).toEqual(["I Did It"]);
  });
  it("two at once is the app's own card for it, with the repair, said as the assistant's find", async () => {
    const w = world(), a = await event(w, "Interview", { date: day(1), start: "10:00", end: "11:00" }), b = await event(w, "Dentist", { date: day(1), start: "10:30", end: "11:30" });
    const [i, ...rest] = (await read(w, [{ ...flag("clash", ""), key: `clash:${[a.id, b.id].sort().join("+")}`, rev: `1+2@${day(1)}`, reason: "You cannot be at both" }])).ideas;
    expect(rest).toEqual([]);
    expect(i).toMatchObject({ kind: "raised", by: "Dot", quoted: true, why: "You cannot be at both", rank: 0 });
    expect(i!.title).toMatch(/^(Interview Runs Into Dentist|Dentist Runs Into Interview)$/);
    expect(i!.lines!.at(-1)).toBe("They Overlap by 30 Min");
    expect(i!.options[0]!.label).toMatch(/^Move It to /);
    // His calendar is moved by its own yes.
    expect(alwaysAsks(actOf(i!.options[0]!.act)!)).toBe(false);
    expect(i!.options[1]!.label).toBe("They\u2019re Both Fine");
  });
  it("something on tomorrow is heard or looked at; somebody he waits on is written to, or it came", async () => {
    const w = world(), e = await event(w, "Team Bus", { date: day(1), start: "09:00", end: "10:00" });
    const who = (await w.people.create({ name: "Marco Diaz", phone: "555-201-3344" } as never))!, id = await w.waiting.create({ title: "Signed waiver", waitingFor: "the signed waiver", counterpartyDisplay: "Marco Diaz", contactId: who, status: "open", startedAt: `${day(-12)}T12:00:00Z` } as never);
    const { ideas } = await read(w, [flag("waiting", String(id), { hoursAgo: 50 }), flag("event", e.id, { rev: `1@${day(1)}`, reason: "Leave early, the lot fills up" })]);
    expect(ideas.map(face)).toEqual([
      { by: "Dot", title: "Still Waiting on Marco Diaz for the Signed Waiver", why: expect.stringMatching(/^Since /), ways: ["Write a Text to Marco", "It Came In"] },
      { by: "Dot", title: "Team Bus Is Tomorrow at 9:00 AM", why: "Leave early, the lot fills up", quoted: true, ways: ["Got It", "Show Me Tomorrow"] },
    ].sort((x) => (x.title.startsWith("Team") ? -1 : 1)));
  });
});

describe("what is over by his own records is taken off the list, and nothing is on a guess", () => {
  it("done since, thrown away since: over, and no card", async () => {
    const w = world(), a = await task(w, "renew passport", { due: day(-3) }), b = await task(w, "book the bus", { due: day(-2) });
    await w.tasks.completeTask(a.id); await w.tasks.deleteTask(b.id);
    expect(await read(w, [flag("task", a.id), flag("task", b.id)])).toEqual({ ideas: [], over: [{ key: `task:${a.id}`, rev: "1" }, { key: `task:${b.id}`, rev: "1" }] });
  });
  it("a list that cannot be read: nothing is said and nothing is taken away", async () => {
    const w = world(), a = await task(w, "renew passport", { due: day(-3) });
    const desk = w.desk(noon);
    w.tasks.listTasks = async () => { throw new Error("down"); };
    expect(await readRaised([flag("task", a.id)], [], { desk }, dayOf)).toBeNull();
  });
  it("no Waiting list on this phone is not the same as nothing waiting", async () => {
    const w = world(), desk = w.desk(noon);
    const blind = { ...desk, has: { ...desk.has, waiting: false }, waiting: async () => [] } as typeof desk;
    expect(await readRaised([flag("waiting", "10000000-0000-4000-8000-00000000000a", { hoursAgo: 50 })], [], { desk: blind }, dayOf)).toEqual({ ideas: [], over: [] });
  });
  it("a question he has answered is off the list; one that could not be asked about stays", async () => {
    const w = world(), q = flag("question", "10000000-0000-4000-8000-00000000000a"), go = (question: Set<string> | null) => readRaised([q], [], { desk: w.desk(noon), work: async () => ({ question, request: null, flag: null }) }, dayOf);
    expect((await go(new Set()))!.over).toHaveLength(1);
    expect((await go(new Set([q.key.slice(9)])))!).toEqual({ ideas: [], over: [] });
    expect((await go(null))!.over).toEqual([]);
  });
  it("a private area is never spoken of", async () => {
    const w = world(), area = await w.areas.create("Quiet", "blue"), a = await task(w, "book the scan", { due: day(-3), category: area! });
    expect((await read(w, [flag("task", a.id)])).ideas).toHaveLength(1);
    await w.areas.update(area!, { private: true });
    expect(await read(w, [flag("task", a.id)])).toEqual({ ideas: [], over: [] });
  });
});

describe("put to him once, and only once by either voice", () => {
  const said = (i: Idea, state: Ask["state"], o: Partial<Ask> & { mark?: Partial<IdeaMark>; hoursAgo?: number } = {}): ChatMessage => {
    const { mark, hoursAgo = 1, ...more } = o, at = noon.getTime() - hoursAgo * HOUR;
    const ask: Ask = { kind: "suggestion", state, at, title: i.title, about: i.about, idea: { kind: i.kind, key: i.key, ...(i.raised ? { raised: i.raised } : {}), ...mark }, ...more };
    return { id: `${i.key}:${at}`, data: { role: "jarvis", text: askWords(ask), ts: new Date(at).toISOString(), provenance: { kind: "records", ask } } };
  };
  it("left for now, it stays on his list and is not put to him again; what joins it later is a card of its own", async () => {
    const w = world(), a = await old(w, "call mom", 9), b = await old(w, "pay the ref", 8), rows = [flag("reminder", a, { hoursAgo: 40 })];
    const [i] = (await read(w, rows)).ideas, left = said(i!, "declined", { mark: { why: "later" } });
    expect(await read(w, rows, [left])).toEqual({ ideas: [], over: [] });
    expect((await read(w, [...rows, flag("reminder", b, { hoursAgo: 40 })], [left])).ideas.map((x) => x.title)).toEqual([`Pay the Ref Was for ${weekdayShortDate(day(-8))}`]);
    // The record changed, so it is news.
    expect((await read(w, [{ ...rows[0]!, rev: "2" }], [left])).ideas).toHaveLength(1);
  });
  it("heard or done and still on the list: the word for it is sent again", async () => {
    const w = world(), a = await old(w, "call mom", 9), rows = [flag("reminder", a, { hoursAgo: 40 })], [i] = (await read(w, rows)).ideas;
    for (const m of [said(i!, "declined", { mark: { why: "fine" } }), said(i!, "done", { act: "{}" })]) expect(await read(w, rows, [m])).toEqual({ ideas: [], over: [{ key: `reminder:${a}`, rev: "1" }] });
    // Opened a delete card, or asked to see the list: not settled by that.
    expect((await read(w, rows, [said(i!, "done", { answer: { key: "drop", words: "Delete It", at: noon.getTime() } })])).over).toEqual([]);
  });
  it("a late task the app already spoke of today is not said again in an assistant's voice, and the other way round", async () => {
    const w = world(), t = await task(w, "renew passport", { due: day(-3) }), rows = [flag("task", t.id)], [i] = (await read(w, rows)).ideas;
    const own: Idea = { ...i!, kind: "late", key: `late:${t.id}:${day(-3)}` };
    delete own.raised;
    expect((await read(w, rows, [said(own, "declined", { mark: { why: "later" } })])).ideas).toEqual([]);
    expect(mayOffer(own, [said(i!, "declined", { mark: { why: "later" } })], [], today, dayOf)).toBe(false);
    expect(mayOffer(own, [], [], today, dayOf)).toBe(true);
  });
  it("three in a day from each voice, a quarter of an hour after one he took up, hours after one he waved off", async () => {
    const w = world(), i = (await read(w, [flag("reminder", await old(w, "call mom", 9), { hoursAgo: 40 })])).ideas[0]!, now = noon.getTime();
    const team = (state: Ask["state"], hoursAgo: number, mark: Partial<IdeaMark> = {}) => said({ ...i, key: `raised:${hoursAgo}` }, state, { hoursAgo, mark });
    expect(ideaDue([team("done", 0.2)], now, dayOf, "team")).toBe(false);
    expect(ideaDue([team("done", 0.3)], now, dayOf, "team")).toBe(true);
    expect(ideaDue([team("done", 0.3)], now, dayOf)).toBe(false);
    expect(ideaDue([team("declined", 0.3, { why: "fine" })], now, dayOf, "team")).toBe(true);
    expect(ideaDue([team("declined", 3, { why: "later" })], now, dayOf, "team")).toBe(false);
    const three = [3, 4, 5].map((h) => team("done", h));
    expect(ideaDue(three, now, dayOf, "team")).toBe(false);
    expect(ideaDue(three, now, dayOf)).toBe(true);
  });
  it("three waved off in a row and it goes quiet; \u201cgot it\u201d is hearing it", async () => {
    const w = world(), i = (await read(w, [flag("reminder", await old(w, "call mom", 9), { hoursAgo: 40 })])).ideas[0]!;
    const three = (why: "later" | "fine") => [30, 54, 78].map((h) => said({ ...i, key: `raised:${h}`, raised: [{ key: `task:${h}`, rev: "1" }] }, "declined", { hoursAgo: h, mark: { why } }));
    expect(mayOffer(i, three("later"), [], today, dayOf)).toBe(false);
    expect(mayOffer(i, three("fine"), [], today, dayOf)).toBe(true);
    expect(mayOffer(i, [], ["raised"], today, dayOf)).toBe(false);
  });
});

describe("the card that is up says what is true now", () => {
  it("one of three done some other way: two are left on it; all of them: not needed; not known: as it is", async () => {
    const w = world(), ids = [await old(w, "call mom", 9), await old(w, "pay the ref", 8), await old(w, "book the bus", 7)], rows = ids.map((id) => flag("reminder", id, { hoursAgo: 40 })), [i] = (await read(w, rows)).ideas;
    const shown = { kind: "suggestion", state: "open", at: noon.getTime(), title: i!.title, idea: { kind: "raised", key: i!.key, raised: i!.raised } } as Ask, now = () => stillRaised(rows, shown, { desk: w.desk(noon) });
    expect(await now()).toMatchObject({ key: i!.key, title: "You Have 3 Old Reminders" });
    await w.tasks.completeTask(ids[0]!);
    expect(await now()).toMatchObject({ key: i!.key, title: "You Have 2 Old Reminders", lines: ["Pay the Ref", "Book the Bus"] });
    await w.tasks.deleteTask(ids[1]!); await w.tasks.deleteTask(ids[2]!);
    expect(await now()).toBeNull();
    // Cleared from the list in Needs You meanwhile.
    expect(await stillRaised([], shown, { desk: w.desk(noon) })).toBeNull();
  });
});
