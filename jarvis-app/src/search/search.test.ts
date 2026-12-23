import { describe, it, expect } from "vitest";
import { runSearch, totalHits, buildSuggestionIndex, suggest, noteBlockText, type SearchInput } from "./search";
import type { NoteData } from "../notes/types";

const data: SearchInput = {
  tasks: [{ id: "t1", data: { text: "Email Sam", done: false, category: "" } }],
  events: [{ id: "e1", data: { title: "Lunch with Sam", date: "2026-05-24", start: "13:00", category: "" } }],
  notes: [{ id: "n1", ownerId: "u", entityType: "note", serverTime: 0, data: { title: "Sam terms", blocks: [], connections: [], category: "" } as never }],
  people: [{ id: "p1", data: { name: "Sam Rivera", group: "inner_circle" } }],
  projects: [{ id: "pr1", data: { title: "Sam onboarding", status: "active" } }],
  accounts: [{ id: "a1", data: { name: "Sam savings", balance: 0, kind: "savings" } }],
  goals: [{ id: "g1", data: { title: "Call Sam weekly", state: "on_track" } }],
  categories: [{ id: "c1", data: { name: "Sam", color: "blue", icon: "tag", order: 0 } }],
};

describe("runSearch", () => {
  it("matches across all types, case-insensitive", () => {
    const r = runSearch("sam", data);
    expect(totalHits(r)).toBe(8);
    expect(r.people[0]!.name).toBe("Sam Rivera");
    expect(r.projects[0]!.title).toBe("Sam onboarding");
    expect(r.goals[0]!.title).toBe("Call Sam weekly");
    expect(r.accounts[0]!.name).toBe("Sam savings");
    expect(r.categories[0]!.name).toBe("Sam");
  });

  it("finds a note by text inside its blocks, not just the title", () => {
    const withBody: SearchInput = {
      ...data,
      notes: [{
        id: "n2", ownerId: "u", entityType: "note", serverTime: 0,
        data: {
          title: "Untitled thoughts",
          category: "",
          connections: [],
          blocks: [
            { id: "b1", type: "text", text: "call the venue about deposits" },
            { id: "b2", type: "checklist", items: [{ text: "book photographer", done: false }] },
          ],
        } as never,
      }],
    };
    expect(runSearch("deposits", withBody).notes.length).toBe(1);
    expect(runSearch("photographer", withBody).notes.length).toBe(1);
    expect(runSearch("nowhere", withBody).notes.length).toBe(0);
  });
  it("returns nothing for an empty query", () => {
    expect(totalHits(runSearch("   ", data))).toBe(0);
  });
  it("returns nothing when no match", () => {
    expect(totalHits(runSearch("zzz", data))).toBe(0);
  });
});

// S6-Q37 (2026-09-04): "in-page search ignores note bodies." noteBlockText
// is the shared haystack this file and the Notes tab's own in-page search
// both build a note's match against -- one extraction, so a note found
// here is always found there too.
describe("noteBlockText", () => {
  const note = (blocks: NoteData["blocks"]): NoteData => ({ title: "T", category: "", connections: [], blocks });

  it("flattens text, checklist items, list items, table cells, and attachment names", () => {
    const text = noteBlockText(note([
      { id: "b1", type: "text", text: "call the venue" },
      { id: "b2", type: "checklist", items: [{ text: "book photographer", done: false }] },
      { id: "b3", type: "bulleted_list", items: ["pack tents"] },
      { id: "b4", type: "table", columns: ["Item", "Qty"], rows: [["Chairs", "12"]] },
      { id: "b5", type: "file", name: "contract.pdf" },
    ]));
    for (const word of ["call the venue", "book photographer", "pack tents", "Item", "Chairs", "contract.pdf"]) {
      expect(text).toContain(word);
    }
  });

  it("never lets one field's ending fuse with the next field's start", () => {
    const text = noteBlockText(note([
      { id: "b1", type: "text", text: "call the venu" },
      { id: "b2", type: "text", text: "e about deposits" },
    ]));
    // The real words are "venu" and "e about deposits"; only string
    // concatenation with no separator would also read "venue" here.
    expect(text).not.toContain("venue about deposits");
  });

  it("is empty for a note with no blocks", () => {
    expect(noteBlockText(note([]))).toBe("");
  });
});

describe("type-ahead", () => {
  it("completes the word being typed from the user's content", () => {
    const idx = buildSuggestionIndex(data);
    expect(suggest("sa", idx)).toContain("sam");
    expect(suggest("lunch sa", idx)[0]).toBe("lunch sam");
    expect(suggest("s", idx)).toEqual([]); // needs 2+ chars
  });
});

// UP-CORE-04 (2026-09-05): "where did I put the dentist's number" is only
// answerable if search reads the fields the number was typed into. Each hit
// says which line matched, so a title that does not contain the query no
// longer reads as a mistake.
describe("search reaches inside things", () => {
  const deep: SearchInput = {
    ...data,
    tasks: [{ id: "t2", data: { text: "Sort the appointment", done: false, category: "", steps: [{ text: "call the dentist", done: false }] } }],
    events: [{ id: "e2", data: { title: "Practice", date: "2026-05-24", start: "17:00", category: "", location: "Rink 2" } }],
    people: [{ id: "p2", data: { name: "Ada", group: "contacts", phone: "555-0134", notes: "Dentist for the kids", relationship: "Neighbour" } }],
    projects: [], accounts: [], goals: [], categories: [], notes: [],
    files: [{ id: "f1", data: { name: "dentist-receipt.pdf", path: "u/f1/x.pdf", mime: "application/pdf", bytes: 100, scope: "money", addedAt: "2026-05-01" } }],
    strands: [{ id: "s1", data: { text: "Books the dentist in the morning", category: "routine", source: "watched", strength: "influence", status: "active", createdAt: "2026-05-01" } } as never],
  };

  // TRACE-02 (2026-09-07): this asserted the vocabulary leak. The app says
  // Checklist everywhere a person reads it (TaskSheet's own group); only the
  // types and props stay `step`.
  it("matches a task's checklist, an event's location and a person's fields, and says which", () => {
    const r = runSearch("dentist", deep);
    expect(r.tasks[0]!.id).toBe("t2");
    expect(r.tasks[0]!.why).toBe("Checklist: call the dentist");
    expect(r.people[0]!.why).toBe("Notes: Dentist for the kids");
    expect(r.files[0]!.name).toBe("dentist-receipt.pdf");
    expect(r.facts[0]!.text).toBe("Books the dentist in the morning");
    const loc = runSearch("rink", deep);
    expect(loc.events[0]!.id).toBe("e2");
    expect(loc.events[0]!.why).toBe("Location: Rink 2");
    const phone = runSearch("555-0134", deep);
    expect(phone.people[0]!.why).toBe("Phone: 555-0134");
  });

  it("says nothing about why when the title itself matched", () => {
    expect(runSearch("practice", deep).events[0]!.why).toBeUndefined();
    expect(runSearch("ada", deep).people[0]!.why).toBeUndefined();
  });

  it("a note hit carries the block line that matched", () => {
    const withBody: SearchInput = {
      ...deep,
      notes: [{
        id: "n3", ownerId: "u", entityType: "note", serverTime: 0,
        data: { title: "Kitchen remodel", category: "", connections: [], blocks: [{ id: "b1", type: "text", text: "the dentist called back" }] } as never,
      }],
    };
    expect(runSearch("dentist", withBody).notes[0]!.why).toBe("Note: the dentist called back");
  });
});

// Phase 0.5, the first magic loop (PHASE05-DESIGN.md): aliases, task Notes and
// the person a task or note is about, only with `links` on (memory_v1).
describe("runSearch links (Phase 0.5)", () => {
  const linked: SearchInput = {
    ...data,
    tasks: [
      { id: "t1", data: { text: "Summer Roster", done: false, category: "", personId: "m1", notes: "Mike and the summer roster" } },
      { id: "t2", data: { text: "Order jerseys", done: true, category: "", personId: "m1" } },
      { id: "t3", data: { text: "Order cones", done: false, category: "", personId: "p1" } },
    ],
    notes: [{ id: "n9", ownerId: "u", entityType: "note", serverTime: 0, data: { title: "Roster Thoughts", blocks: [], category: "", connections: [{ id: "c1", kind: "person", label: "Michael Rossi", targetId: "m1" }] } as never }],
    people: [
      { id: "m1", data: { name: "Michael Rossi", group: "inner_circle", aliases: ["Mike"] } },
      { id: "p1", data: { name: "Sam Rivera", group: "inner_circle", notes: "met through Mike" } },
    ],
  };

  it("off: none of it, exactly as before", () => {
    const r = runSearch("michael", linked);
    expect(r.tasks).toEqual([]);
    expect(r.notes).toEqual([]);
    expect(runSearch("mike", linked).people.map((p) => p.id)).toEqual(["p1"]);
  });

  it("an alias names the person, and says so", () => {
    const r = runSearch("mike", linked, { links: true });
    expect(r.people).toEqual([
      { id: "m1", name: "Michael Rossi", why: "Also Called: Mike" },
      { id: "p1", name: "Sam Rivera", why: "Notes: met through Mike" },
    ]);
  });

  it("a task or note about the person is found through the link, done ones too, with an About line", () => {
    const r = runSearch("michael", linked, { links: true });
    expect(r.tasks).toEqual([
      { id: "t1", text: "Summer Roster", why: "About: Michael Rossi" },
      { id: "t2", text: "Order jerseys", why: "About: Michael Rossi" },
    ]);
    expect(r.notes).toEqual([{ id: "n9", title: "Roster Thoughts", why: "About: Michael Rossi" }]);
  });

  it("a hit in someone's notes is not the query naming them: Sam's task is not pulled in by 'mike'", () => {
    expect(runSearch("mike", linked, { links: true }).tasks.map((t) => t.id)).toEqual(["t1", "t2"]);
  });

  it("a task's Notes are searched, and the Notes line wins over the About line", () => {
    const r = runSearch("summer roster", linked, { links: true });
    expect(r.tasks).toEqual([{ id: "t1", text: "Summer Roster" }]);
    expect(runSearch("mike and the", linked, { links: true }).tasks).toEqual([{ id: "t1", text: "Summer Roster", why: "Notes: Mike and the summer roster" }]);
  });
});

// The standard audit, 22 December 2026: words in any order, one slip forgiven, and a near miss only when nothing matches exactly.
describe("search finds what he meant", () => {
  const with1 = (...texts: string[]) => ({ tasks: texts.map((text, i) => ({ id: "t" + i, data: { text, done: false } })), events: [], notes: [], people: [], projects: [], accounts: [], goals: [], categories: [] }) as never;
  const ids = (q: string, ...texts: string[]) => runSearch(q, with1(...texts)).tasks.map((t) => t.id);
  it("takes the words in any order", () => { expect(ids("groceries weekly", "Weekly Groceries Run", "Weekly Review")).toEqual(["t0"]); });
  it("forgives one slip in a word long enough to have one", () => {
    expect(ids("dentsit", "Call the Dentist")).toEqual(["t0"]);
    expect(ids("grocries", "Weekly Groceries")).toEqual(["t0"]);
    expect(ids("gmy", "Gym Bag")).toEqual([]);
  });
  it("never adds near misses to a real match", () => { expect(ids("card", "Pay the Card", "Buy a Cart")).toEqual(["t0"]); });
  it("a word that is nothing like his stays not found", () => { expect(ids("passport", "Call the Dentist")).toEqual([]); });
});
