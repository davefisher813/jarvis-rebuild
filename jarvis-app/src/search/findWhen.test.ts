// @vitest-environment jsdom
// E4 (Dave, 28 December 2026: "Everything should be EASY for users."): the one finder reads a time and a state said in the words. The walk
// that asked for it: "last week" and "done" found nothing. Every day here is worked out from the clock, never written down.
import { describe, it, expect, beforeEach } from "vitest";
import { docsOf, find, readAsk, dayOfMs, type Sources } from "./find";
import { deletedNotes } from "../data/trashLabels";
import { TRASH_TYPES } from "../data/trash";
import { openTrash, recentOf } from "./everything";
import { ofKind } from "./kinds";
import { noteOpened, openedLately } from "./opened";
import { todayISO } from "../tasks/grouping";
import { addDays } from "../schedule/calendar";

const today = todayISO();
const noon = (iso: string) => new Date(iso + "T12:00:00").getTime();
const monday = addDays(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
const lastWeek = addDays(monday, -4), older = addDays(monday, -40);
const item = <D extends object>(id: string, data: D, made: string, changed = made) => ({ id, data, createdAt: noon(made), serverTime: noon(changed) });

const SRC = {
  tasks: [
    item("t-inv", { text: "Send the invoice", done: false, category: "" }, lastWeek),
    item("t-old", { text: "Invoice the printer", done: false, category: "" }, older),
    item("t-done", { text: "File the taxes", done: true, lastDone: lastWeek, category: "" }, older, lastWeek),
    // Finished today, never "yesterday": on a Monday yesterday is last week, and the last-week lines below would count it.
    item("t-done2", { text: "Buy the tickets", done: true, lastDone: today, category: "" }, older, today),
    item("t-named", { text: "Get it done by Friday", done: false, category: "" }, older),
    item("t-rem", { text: "Take the bins out", done: false, category: "", reminder: { time: "08:00" } }, older),
  ],
  events: [item("e-dent", { title: "Dentist", date: addDays(today, 3), start: "09:00", category: "" }, older)],
  notes: [item("n-inv", { title: "Invoice wording", blocks: [{ type: "text", text: "Net thirty" }], connections: [] }, older, lastWeek)],
  people: [item("p-sam", { name: "Sam Ortiz", group: "contacts" }, older)],
  projects: [item("pr-1", { title: "Spring fundraiser", status: "done", closedOn: older }, older)],
  goals: [item("g-1", { title: "Run a half marathon", state: "achieved", achievedOn: lastWeek }, older)],
  categories: [], accounts: [],
  trash: [{ id: "x-1", entityType: "task", data: { text: "Cancel the gym", done: false }, deletedAt: new Date(noon(addDays(today, -2))).toISOString() }],
} as unknown as Sources;
const docs = docsOf(SRC);
const ids = (q: string) => find(q, docs, SRC.people, { today }).hits.map((h) => h.id);

describe("a time said in the words", () => {
  it("last week: what was added, changed or dated then, and nothing older", () => {
    const f = find("invoice last week", docs, SRC.people, { today });
    expect(f.read).toEqual({ label: "Last Week", n: 2 });
    expect(f.hits.slice(0, 2).map((h) => h.id).sort()).toEqual(["n-inv", "t-inv"]);
    expect(f.hits.map((h) => h.id)).not.toContain("t-old");
    // Each hit says why it is here and carries the day that answers.
    const added = f.hits.find((h) => h.id === "t-inv")!, changed = f.hits.find((h) => h.id === "n-inv")!;
    expect([added.line, added.on]).toEqual(["Added", lastWeek]);
    expect([changed.line, changed.on]).toEqual(["Changed", lastWeek]);
  });
  it("the time alone lists everything of that time, newest first", () => {
    const f = find("last week", docs, SRC.people, { today });
    expect(f.read?.label).toBe("Last Week");
    expect(f.hits.map((h) => h.id).sort()).toEqual(["g-1", "n-inv", "t-done", "t-inv"].sort());
  });
  it("this week is the whole week, the days still to come included; today and yesterday are one day", () => {
    const week = readAsk("this week", today).spans![0]!;
    expect([week.from, week.to]).toEqual([monday, addDays(monday, 6)]);
    expect(readAsk("yesterday", today).spans).toEqual([{ from: addDays(today, -1), to: addDays(today, -1) }]);
    expect(readAsk("notes today", today)).toMatchObject({ words: "notes", label: "Today", spans: [{ from: today, to: today }] });
  });
  it("a month by name is the last one gone by and the next one coming, and last month is the month before this one", () => {
    const names = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    const now = Number(today.slice(5, 7)) - 1, other = names[(now + 6) % 12]!;
    const a = readAsk(`dentist in ${other}`, today);
    expect(a.words).toBe("dentist");
    expect(a.spans).toHaveLength(2);
    expect(a.spans![0]!.to < today && a.spans![1]!.from > today).toBe(true);
    expect(a.label).toBe(other.replace(/^./, (c) => c.toUpperCase()));
    expect(readAsk(`in ${names[now]}`, today).spans).toHaveLength(1);
    const last = readAsk("last month", today).spans![0]!;
    expect(last.to < today.slice(0, 8) + "01" && last.from.endsWith("-01")).toBe(true);
    // A month's name with nothing before it is still only a word: a contact called April is not a calendar.
    expect(readAsk("april", today)).toEqual({ words: "april" });
  });
});

describe("a state said in the words", () => {
  it("done alone is what he finished, newest first, each with the day", () => {
    const f = find("done", docs, SRC.people, { today });
    expect(f.read).toEqual({ label: "Done", n: 4 });
    expect(f.hits.slice(0, 4).map((h) => h.id)).toEqual(["t-done2", "t-done", "g-1", "pr-1"]);
    expect(f.hits[0]).toMatchObject({ line: "Done", on: today, state: "done" });
    // A task that only has the word in its name is still found, after them: the reading never hides it.
    expect(f.hits.slice(4).map((h) => h.id)).toEqual(["t-named"]);
  });
  it("finished and completed mean the same, and a time narrows it", () => {
    expect(ids("finished").slice(0, 4)).toEqual(ids("done").slice(0, 4));
    expect(ids("completed last week")).toEqual(["t-done", "g-1"]);
    expect(find("taxes done", docs, SRC.people, { today }).hits.map((h) => h.id)).toEqual(["t-done"]);
  });
  it("deleted alone is what is in the Trash, and nothing in the Trash is found any other way", () => {
    const f = find("deleted", docs, SRC.people, { today });
    expect(f.read).toEqual({ label: "In the Trash", n: 1 });
    expect(f.hits[0]).toMatchObject({ id: "x-1", label: "Cancel the gym", state: "deleted", line: "In the Trash", on: addDays(today, -2) });
    expect(ids("gym")).toEqual([]);
    expect(ids("cancel gym deleted")).toEqual(["x-1"]);
    expect(ids("deleted yesterday")).toEqual([]);
  });
  it("a caller that gives no day gets the words as words, as it always did", () => {
    expect(find("done", docs, SRC.people).read).toBeUndefined();
    expect(find("done", docs, SRC.people).hits.map((h) => h.id)).toEqual(["t-named"]);
    expect(find("gym", docs, SRC.people).hits).toEqual([]);
  });
});

describe("the kinds the menu narrows to", () => {
  it("a reminder is its own kind, apart from a task", () => {
    const bins = find("bins", docs, SRC.people, { today }).hits[0]!;
    expect(bins.reminder).toBe(true);
    expect([ofKind(bins, "reminder"), ofKind(bins, "task"), ofKind(bins, "all")]).toEqual([true, false, true]);
    const inv = find("invoice", docs, SRC.people, { today }).hits;
    expect(inv.filter((h) => ofKind(h, "task")).map((h) => h.id).sort()).toEqual(["t-inv", "t-old"]);
    expect(inv.filter((h) => ofKind(h, "note")).map((h) => h.id)).toEqual(["n-inv"]);
  });
});

describe("what is recent, before a letter is typed", () => {
  beforeEach(() => localStorage.clear());
  it("the last five added, newest first, and what he opened, in the order he opened them", () => {
    noteOpened("u-a", "task", "t-old");
    noteOpened("u-a", "event", "e-dent");
    noteOpened("u-a", "task", "gone-since");
    const r = recentOf(docs, openedLately("u-a"));
    expect(r.added).toHaveLength(5);
    expect(r.added[0]!.id).toBe("t-inv");
    expect(r.opened.map((h) => h.id)).toEqual(["e-dent", "t-old"]);
    // What is in the Trash is not something added.
    expect(r.added.map((h) => h.id)).not.toContain("x-1");
  });
  it("is kept under the account: another account on this phone reads none of it, and only ids are written", () => {
    noteOpened("u-a", "task", "t-old");
    expect(openedLately("u-b")).toEqual([]);
    expect(JSON.stringify(localStorage)).not.toMatch(/Invoice|invoice/);
    noteOpened("u-a", "job", "j-1");
    noteOpened("", "task", "t-old");
    expect(openedLately("u-a").map((o) => o.id)).toEqual(["t-old"]);
  });
  it("opening the same thing again moves it to the front, once", () => {
    noteOpened("u-a", "task", "t-old");
    noteOpened("u-a", "event", "e-dent");
    noteOpened("u-a", "task", "t-old");
    expect(openedLately("u-a").map((o) => o.id)).toEqual(["t-old", "e-dent"]);
  });
  it("uses the stored file date and receipt currency, leaving pending uploads out", () => {
    const data = { name: "Lease.pdf", path: "p/lease.pdf", mime: "application/pdf", bytes: 40, scope: "money" as const, addedAt: lastWeek };
    const rows = docsOf({ ...SRC, files: [item("pdf", data, today), item("pending", { ...data, path: "" }, today)],
      receipts: [{ id: "r", data: { vendor: "Cafe", transactionDate: today, currency: "EUR", amountCents: 2199 } }] });
    expect(rows.find((x) => x.id === "pdf")).toMatchObject({ date: lastWeek, made: noon(today) });
    expect(rows.some((x) => x.id === "pending")).toBe(false);
    expect(recentOf(rows, []).added.map((x) => x.id)).toContain("pdf");
    expect(rows.find((x) => x.id === "r")?.fields).toContainEqual(["Amount", "EUR 21.99"]);
  });

  it("a store that counts instead of keeping time says nothing about when", () => {
    expect(dayOfMs(7)).toBeUndefined();
    expect(recentOf(docsOf({ ...SRC, tasks: [{ id: "c", data: { text: "Counted", done: false }, createdAt: 3, serverTime: 4 }] } as unknown as Sources), []).added.map((h) => h.id)).not.toContain("c");
  });
});

describe("the Trash that both searches read", () => {
  const deletedAt = new Date(noon(today)).toISOString();
  const copy = (entityType: string, id: string, data: Record<string, unknown>) => ({ entityType, id, data, deletedAt });

  it("finds every restorable kind, a reminder and a deleted note by their own names", () => {
    const notes = deletedNotes([
      { id: "n", data: { title: "Packing list", blocks: [{ type: "text", text: "winter gloves" }], deletedAt: noon(today) } },
      { id: "live", data: { title: "Keep" } }, { id: "gone", data: { deletedAt: null } },
    ]);
    const trash = [
      ...TRASH_TYPES.map((k) => copy(k, k, { name: "General", merchantName: "Market" })),
      copy("task", "r", { text: "Refill", reminder: { time: "12:00" } }), ...notes,
    ];
    const all = docsOf({ ...SRC, trash });
    const seen = find("deleted", all, [], { today }).hits;
    expect(seen).toHaveLength(TRASH_TYPES.length + 2);
    expect(seen.every((h) => h.kind !== "item")).toBe(true);
    expect(seen.find((h) => h.id === "money_sub")).toMatchObject({ kind: "subscription", label: "Market" });
    expect(seen.find((h) => h.id === "money_account")).toMatchObject({ kind: "account", label: "General" });
    expect(seen.find((h) => h.id === "r")).toMatchObject({ reminder: true });
    expect(find("deleted notes", all, [], { today }).hits.map((h) => h.id)).toEqual(["n"]);
    expect(find("gloves deleted today", all, [], { today }).hits[0]).toMatchObject({ kind: "note", id: "n", label: "Packing list", on: today });
    expect(find("gloves", all, [], { today }).hits).toEqual([]);
  });

  it("leaves out deleted private areas, records under them and chains of links in any order", () => {
    const bin = [
      copy("task", "linked", { eventId: "event" }), copy("event", "event", { projectId: "project" }),
      copy("project", "project", { category: "private" }), copy("note", "n", { category: "private" }),
      copy("person", "p", { categoryIds: ["private"] }), copy("decision_record", "d", { links: [{ id: "p" }] }),
      copy("category", "private", { private: true }), copy("note", "b", { category: "still-private" }),
      copy("note", "open", { category: "visible" }),
    ];
    for (const rows of [bin, [...bin].reverse()]) expect(openTrash(rows, new Set(["still-private"])).map((r) => r.id)).toEqual(["open"]);
  });
});

describe("months with and without a person's name", () => {
  it("reads each bare month like its explicit form and protects real contact names and aliases", () => {
    for (const name of ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]) {
      expect(readAsk(name, today, [])).toEqual(readAsk("in " + name, today));
      for (const data of [{ name: name + " Lee" }, { name: "Lee", aliases: [name] }]) {
        expect(readAsk(name + " plans", today, [{ id: "c", data }])).toEqual({ words: name.toLowerCase() + " plans" });
      }
    }
  });
  it("keeps the exact year, last day of a leap month and a real month word in a title", () => {
    const year = Math.floor(Number(today.slice(0, 4)) / 4) * 4;
    const day = year + "-02-29";
    expect(readAsk("February " + year, today, []).spans).toEqual([{ from: year + "-02-01", to: day }]);
    const event = (id: string, date: string, label: string) => ({ kind: "event", id, date, label, fields: [] });
    const hits = find("February " + year, [event("a", day, "Class"), event("b", (year - 1) + "-02-04", "Trip"),
      event("c", today, "February " + year + " review")], [], { today }).hits;
    expect(hits.map((h) => h.id)).toEqual(["a", "c"]);
    expect(readAsk("March 12", today, [])).toEqual({ words: "march 12" });
  });
});
