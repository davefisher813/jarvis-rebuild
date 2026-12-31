// 10/10 ITEM 17 (Astra): "Run 50 known-answer retrieval tasks. At least 45 correct in the first three results, zero cross-client results.
// Open the original within two taps. Show unknown or incomplete coverage on missing evidence."
//
// The fifty are below, each with the one record that answers it. "The first three results" is measured as what he SEES: the three rows
// of the group the answer opens on (search-overflow C draws the best group open with three links), not three anywhere in a ranked list.
import { describe, it, expect } from "vitest";
import { docsOf, find, namedIn, askedWords, type Sources } from "./find";
import { coverageOf } from "./coverage";
import { foundAnswer, LISTED } from "../chat/oneDoor";

const person = (id: string, name: string, d: object = {}) => ({ id, data: { name, group: "contacts", ...d } });
const task = (id: string, text: string, d: object = {}) => ({ id, data: { text, done: false, category: "", ...d } });
const event = (id: string, title: string, date: string, d: object = {}) => ({ id, data: { title, date, start: "18:00", category: "", ...d } });
const note = (id: string, title: string, lines: string[], d: object = {}) => ({ id, data: { title, blocks: lines.map((text) => ({ type: "text", text })), connections: [], ...d } });
const SRC = {
  people: [
    person("kim-lee", "Kim Lee", { phone: "555-0101", email: "kim@lee.example", categoryIds: ["a-f"] }), person("kim-park", "Kim Park", { email: "kim@park.example" }),
    person("dana", "Dana Park", { relationship: "Donor", email: "dana@park.example" }), person("marco", "Marco Ruiz"),
    person("linda", "Linda Fisher", { aliases: ["Mom"], phone: "555-0142" }), person("patel", "Dr. Patel", { relationship: "Dentist", phone: "555-0199" }),
    person("sam", "Sam Ortiz", { notes: "allergic to peanuts" }),
  ],
  tasks: [
    task("t1", "Renew passport", { notes: "bring two photos" }), task("t2", "Call the plumber", { notes: "leak under the sink" }),
    task("t3", "Send contract", { personId: "kim-lee" }), task("t4", "Send contract", { personId: "dana" }), task("t5", "Buy stamps"),
    task("t6", "Book flights", { notes: "Denver for the conference", due: "2026-03-02" }), task("t7", "Order team jerseys", { steps: [{ id: "1", text: "Collect sizes", done: false }, { id: "2", text: "Pay deposit", done: false }] }),
    task("t8", "Email the grant budget", { personId: "dana" }), task("t9", "Fix the gate latch"), task("t10", "Renew car registration", { due: "2026-05-10" }),
    task("t11", "Send contract", { personId: "kim-park" }),
  ],
  events: [
    event("e1", "Dinner with Marco", "2026-03-12", { location: "Lupa", personId: "marco" }), event("e2", "Dentist", "2026-04-02", { location: "400 Oak St" }),
    event("e3", "Board meeting", "2026-03-20"), event("e4", "Practice", "2026-03-14", { location: "Rink 2" }),
    event("e5", "Kickoff", "2026-03-05", { personId: "kim-lee" }), event("e6", "Kickoff", "2026-03-06", { personId: "kim-park" }),
  ],
  notes: [
    note("n1", "Wifi", ["The password is tangerine42"]), note("n2", "Gate code", ["4471 for the side gate"]), note("n3", "Grant ideas", ["Youth hockey scholarships", "Rink time for beginners"]),
    note("n4", "Meeting notes", ["Wants the logo bigger"], { connections: [{ kind: "person", targetId: "kim-lee" }] }),
    note("n5", "Meeting notes", ["Prefers the blue logo"], { connections: [{ kind: "person", targetId: "kim-park" }] }), note("n6", "Packing list", ["Skates", "Tape", "Passport"]),
  ],
  projects: [{ id: "p1", data: { title: "Rebuild Calder site", category: "" } }, { id: "p2", data: { title: "Spring fundraiser", category: "a-f" } }],
  goals: [{ id: "g1", data: { title: "Run a half marathon" } }],
  categories: [{ id: "a-f", data: { name: "Foundation" } }, { id: "a-p", data: { name: "Personal" } }, { id: "a-e", data: { name: "Elite Squad" } }],
  accounts: [{ id: "acc", data: { name: "Checking" } }],
  decisions: [
    { id: "d1", data: { decision: "Scan receipts and shred the paper", why: "the drawer is full", createdAt: "2026-01-05T10:00:00Z", updatedAt: "" } },
    { id: "d2", data: { decision: "Use Stripe for donations", why: "lower fees", ruledOut: ["PayPal"], createdAt: "2026-02-01T10:00:00Z", updatedAt: "" } },
    { id: "d3", data: { decision: "Mail the original receipts back", links: [{ type: "person", id: "kim-lee", label: "Kim Lee" }], createdAt: "2026-02-03T10:00:00Z", updatedAt: "" } },
  ],
  files: [{ id: "f1", data: { name: "Lease-2026.pdf" } }, { id: "f2", data: { name: "W2-2025.pdf" } }],
  strands: [{ id: "s1", data: { text: "Marco is allergic to shellfish" } }, { id: "s2", data: { text: "The car takes 5W-30 oil" } }],
  waiting: [
    { id: "w1", data: { title: "Signed agreement", waitingFor: "the signed agreement", counterpartyDisplay: "Acme Co", status: "open", startedAt: "2026-03-01T10:00:00Z" } },
    { id: "w2", data: { title: "Reply on the pledge", waitingFor: "a reply on the pledge", counterpartyDisplay: "Dana Park", contactId: "dana", said: "Dana said she'd confirm the pledge", status: "open", startedAt: "2026-03-02T10:00:00Z", followUpOn: "2026-03-10" } },
  ],
  bills: [{ id: "b1", data: { vendor: "Comcast", amountCents: 8900, dueDate: "2026-03-15" } }, { id: "b2", data: { vendor: "State Farm", amountCents: 14250 } }],
  receipts: [
    { id: "r1", data: { vendor: "Marriott", amountCents: 31240, transactionDate: "2026-03-09", category: "Travel" } }, { id: "r2", data: { vendor: "Home Depot", amountCents: 4712, transactionDate: "2026-02-20" } },
    { id: "r3", data: { vendor: "Marriott", amountCents: 18000, transactionDate: "2026-01-04", category: "Travel" } },
  ],
  mail: [
    { thread_id: "m1", subject: "Invoice 2231", from_name: "Kim Lee", from_address: "kim@lee.example", snippet: "Attached is the invoice for March", internal_date: "2026-03-03T09:00:00Z" },
    { thread_id: "m2", subject: "Invoice 889", from_name: "Kim Park", from_address: "kim@park.example", snippet: "Invoice for the banner work", internal_date: "2026-03-04T09:00:00Z" },
    { thread_id: "m3", subject: "Pledge confirmation", from_name: "Dana Park", from_address: "dana@park.example", snippet: "Confirming our pledge for spring", internal_date: "2026-03-08T09:00:00Z" },
  ],
  said: [{ id: "x1", data: { role: "user", text: "The alarm code is 9921", ts: "2026-03-01T08:00:00" } }, { id: "x2", data: { role: "jarvis", text: "Saved", ts: "2026-03-01T08:00:01" } }],
} as unknown as Sources;
// Mail is searched where it lives, for the words asked, and only what it returns reaches the finder. This stands in for that search:
// every word asked is in the subject, the sender or the opening words.
const MAIL = SRC.mail!;
const asMail = (q: string) => MAIL.filter((m) => { const text = `${m.subject} ${m.from_name} ${m.snippet}`.toLowerCase(); return askedWords(q).every((w) => text.includes(w)); });
const ALL = docsOf(SRC);
const docsFor = (q: string) => docsOf({ ...SRC, mail: asMail(q) });
const search = (q: string) => find(q, docsFor(q), SRC.people);
const DOCS = ALL;
const see = (q: string) => { const a = foundAnswer(search(q), q); const first = a.refs[0]?.kind; return a.refs.filter((r) => r.kind === first).slice(0, 3); };

// Fifty questions, each with the record that answers it.
const KNOWN: [string, string][] = [
  ["passport", "t1"], ["renew passport", "t1"], ["passport photos", "t1"], ["plumber", "t2"], ["leak sink", "t2"], ["stamps", "t5"], ["denver", "t6"], ["flights march", "t6"],
  ["jerseys", "t7"], ["deposit", "t7"], ["gate latch", "t9"], ["car registration", "t10"], ["dinner marco", "e1"], ["lupa", "e1"], ["oak st", "e2"], ["dentist phone", "patel"],
  ["board meeting", "e3"], ["rink", "e4"], ["practice", "e4"], ["wifi password", "n1"], ["tangerine", "n1"], ["gate code", "n2"], ["4471", "n2"], ["scholarships", "n3"],
  ["packing", "n6"], ["mom", "linda"], ["linda", "linda"], ["555-0142", "linda"], ["donor", "dana"], ["peanuts", "sam"], ["calder", "p1"], ["fundraiser", "p2"],
  ["half marathon", "g1"], ["stripe", "d2"], ["paypal", "d2"], ["shred receipts", "d1"], ["lease", "f1"], ["w2", "f2"], ["shellfish", "s1"], ["oil", "s2"],
  ["comcast", "b1"], ["state farm", "b2"], ["marriott march", "r1"], ["home depot", "r2"], ["signed agreement", "w1"], ["acme", "w1"], ["pledge", "w2"],
  ["kim lee contract", "t3"], ["kim lee invoice", "m1"], ["alarm code", "x1"],
];

describe("fifty known answers", () => {
  it("there are fifty, and every one names a real record", () => {
    expect(KNOWN).toHaveLength(50);
    for (const [, id] of KNOWN) expect(DOCS.some((d) => d.id === id), id).toBe(true);
  });
  it("at least 45 are in the first three rows he sees", () => {
    const missed = KNOWN.filter(([q, id]) => !see(q).some((r) => r.id === id)).map(([q]) => q);
    expect(missed, `missed: ${missed.join(" | ")}`).toHaveLength(Math.min(missed.length, 5));
    expect(50 - missed.length).toBeGreaterThanOrEqual(45);
    // As built, all fifty. A later change that loses one fails here by name, before it can hide inside the allowance of five.
    expect(missed).toEqual([]);
  });
  it("and the answer is the first row for the ones with one clear answer", () => {
    for (const [q, id] of [["wifi password", "n1"], ["dinner marco", "e1"], ["marriott march", "r1"], ["dentist phone", "patel"], ["kim lee contract", "t3"], ["passport photos", "t1"]] as const) expect(see(q)[0]?.id, q).toBe(id);
  });
});

describe("zero cross-client results", () => {
  const linked = (id: string) => DOCS.find((d) => d.id === id)!.people;
  it("a query that names a client never returns a record linked to somebody else", () => {
    for (const [q, who] of [["kim lee contract", "kim-lee"], ["kim lee invoice", "kim-lee"], ["kim lee logo", "kim-lee"], ["kim lee kickoff", "kim-lee"], ["kim park contract", "kim-park"], ["kim park logo", "kim-park"],
      ["dana contract", "dana"], ["dana pledge", "dana"], ["kim lee receipts", "kim-lee"], ["marco dinner", "marco"]] as const) {
      const f = search(q);
      expect(f.who?.id, q).toBe(who);
      expect(f.hits.length, q).toBeGreaterThan(0);
      for (const h of f.hits) { const p = linked(h.id); expect(!p || p.includes(who), `${q} returned ${h.kind} ${h.id}`).toBe(true); }
    }
  });
  it("the same words find each client's own", () => {
    expect(search("kim lee contract").hits.map((h) => h.id)).toEqual(["t3"]);
    expect(search("kim park contract").hits.map((h) => h.id)).toEqual(["t11"]);
    expect(search("dana contract").hits.map((h) => h.id)).toEqual(["t4"]);
    expect(search("kim lee logo").hits.map((h) => h.id)).toEqual(["n4"]);
    expect(search("kim park invoice").hits.map((h) => h.id)).toEqual(["m2"]);
    // Linked by id: her decision is found though her name is nowhere in its words.
    expect(search("kim lee receipts").hits.map((h) => h.id)).toEqual(["d3"]);
  });
  it("a name two contacts fit is asked about, and nothing of either is shown", () => {
    const f = search("kim contract");
    expect(f.hits).toEqual([]);
    expect(f.ask).toEqual({ said: "kim", people: [{ id: "kim-lee", name: "Kim Lee" }, { id: "kim-park", name: "Kim Park" }] });
    const a = foundAnswer(f, "kim contract");
    expect(a.text).toBe("2 Fit “Kim” · Kim Lee, Kim Park · Say Which");
    expect(a.refs.map((r) => r.id)).toEqual(["kim-lee", "kim-park"]);
    // "Park" is two people too.
    expect(search("park pledge").ask?.people.map((p) => p.id)).toEqual(["kim-park", "dana"]);
  });
  it("the name alone finds the contacts themselves, and one whole name finds what is linked to that contact", () => {
    expect(search("kim").hits.filter((h) => h.kind === "person").map((h) => h.id)).toEqual(["kim-lee", "kim-park"]);
    const k = search("Kim Lee");
    expect(k.hits[0]).toMatchObject({ kind: "person", id: "kim-lee" });
    expect(k.hits.map((h) => h.id).sort()).toEqual(["d3", "e5", "kim-lee", "m1", "n4", "t3"]);
    expect(k.hits.find((h) => h.id === "t3")!.line).toBe("About: Kim Lee");
  });
});

describe("the exact supporting line, its day and its source", () => {
  const one = (q: string, id: string) => search(q).hits.find((h) => h.id === id)!;
  it("a hit found by what is inside it says the line, with the field it came from", () => {
    expect(one("tangerine", "n1").line).toBe("Note: The password is tangerine42");
    expect(one("leak sink", "t2").line).toBe("Notes: leak under the sink");
    expect(one("deposit", "t7").line).toBe("Checklist: Pay deposit");
    expect(one("lupa", "e1")).toMatchObject({ line: "Location: Lupa", date: "2026-03-12" });
    expect(one("dentist phone", "patel").line).toBe("Phone: 555-0199");
    expect(one("paypal", "d2").line).toBe("Ruled Out: PayPal");
    expect(one("acme", "w1").line).toBe("From: Acme Co");
    expect(one("kim lee invoice", "m1")).toMatchObject({ kind: "thread", line: "Email: Attached is the invoice for March", date: "2026-03-03" });
    expect(one("marriott march", "r1")).toMatchObject({ kind: "receipt", date: "2026-03-09" });
  });
  it("a hit found by its own name says nothing more than its day", () => {
    expect(one("stamps", "t5").line).toBeUndefined();
    expect(one("board meeting", "e3")).toMatchObject({ date: "2026-03-20" });
  });
  it("the answer carries both to the row, and is drawn as a list however short", () => {
    const a = foundAnswer(search("lupa"), "lupa");
    expect(a.text).toBe("1 Found");
    expect(a.refs).toEqual([{ kind: "event", id: "e1", label: "Dinner with Marco", sub: "Location: Lupa", when: "Mar 12" }]);
    expect(LISTED.test(a.text)).toBe(true);
    expect(LISTED.test("3 Found · Mail Read to Mar 9")).toBe(true);
  });
});

describe("the reader", () => {
  it("one slip is forgiven only when nothing matches as typed", () => {
    expect(search("dentsit").hits.map((h) => h.id)).toContain("e2");
    expect(search("pasport").hits[0]?.id).toBe("t1");
  });
  it("a field's name alone finds nothing: every contact has a phone", () => {
    expect(search("phone").hits).toEqual([]);
    expect(search("zzzz").hits).toEqual([]);
  });
  it("small words are dropped, plurals fold, and the longest name said is the one meant", () => {
    expect(askedWords("the receipts for my taxes")).toEqual(["receipt", "taxe"]);
    expect(namedIn("kim lee contract", SRC.people).people.map((p) => p.id)).toEqual(["kim-lee"]);
    expect(namedIn("call mom tomorrow", SRC.people).people.map((p) => p.id)).toEqual(["linda"]);
    expect(namedIn("flights", SRC.people).people).toEqual([]);
  });
  it("his own earlier line is found and says where it is, and the app's answers are not", () => {
    expect(search("alarm code").hits.map((h) => [h.kind, h.id, h.line])).toEqual([["said", "x1", "In This Chat"]]);
    expect(DOCS.some((d) => d.id === "x2")).toBe(false);
  });
  it("a line he typed that became a record is that record, never a second hit", () => {
    const src = { ...SRC, mail: [], said: [{ id: "y1", data: { role: "user", text: "Dinner with Marco Thursday 7pm at Lupa", ts: "2026-03-01T08:00:00" } }, { id: "y2", data: { role: "user", text: "Lupa takes cash only", ts: "2026-03-02T08:00:00" } }] } as unknown as Sources;
    const hits = find("lupa", docsOf(src), src.people).hits.map((h) => [h.kind, h.id]);
    // The event his first line made, and the second line, which made nothing.
    expect(hits).toEqual([["event", "e1"], ["said", "y2"]]);
  });
});

describe("what was not covered is said", () => {
  const TODAY = "2026-03-11";
  const none = search("zzzz");
  it("nothing found, with everything read: one plain line", () => {
    expect(foundAnswer(none, "zzzz", coverageOf([], [{ state: "connected", last_sync_at: "2026-03-11T08:00:00Z" }], true, TODAY)).text).toBe('Nothing Matching "Zzzz"');
  });
  it("nothing found is never left to mean nothing exists: an unread list, mail not connected, mail not asked", () => {
    expect(foundAnswer(none, "zzzz", coverageOf(["Notes"], [], false, TODAY)).text).toMatch(/ · Couldn’t Read Notes · Mail Not Connected$/);
    expect(foundAnswer(none, "zzzz", coverageOf([], null, false, TODAY)).text).toMatch(/ · Mail Not Searched$/);
  });
  it("a found answer says only what makes it incomplete", () => {
    const some = search("passport");
    const n = some.hits.length;
    expect(foundAnswer(some, "passport", coverageOf([], [], false, TODAY)).text).toBe(`${n} Found`);
    expect(foundAnswer(some, "passport", coverageOf([], null, false, TODAY)).text).toBe(`${n} Found`);
    expect(foundAnswer(some, "passport", coverageOf(["Notes"], [{ state: "connected", last_sync_at: "2026-03-09T08:00:00Z" }], true, TODAY)).text).toBe(`${n} Found · Couldn’t Read Notes · Mail Read to Mar 9`);
    expect(foundAnswer(some, "passport", coverageOf([], [{ state: "reauth" }, { state: "connected", last_sync_at: "2026-03-11T08:00:00Z" }], true, TODAY)).text).toBe(`${n} Found · 1 Mailbox Not Connected`);
    expect(foundAnswer(some, "passport", coverageOf([], [{ state: "connected", last_sync_at: "2026-03-11T08:00:00Z" }], false, TODAY)).text).toBe(`${n} Found · Mail Not Searched`);
    expect(foundAnswer(some, "passport", coverageOf([], [{ state: "connected", last_sync_at: null }], true, TODAY)).text).toBe(`${n} Found · Mail Not Read Yet`);
  });
});

describe("bills and authorized mail in the same search", () => {
  const paid = { vendor: "Harbor Electric", amountCents: 7800, notes: "Garden office", paidAt: "2026-03-04", paidEvidence: { type: "user_confirmed" as const } };
  const src: Sources = { ...SRC, mail: [], bills: [
    { id: "paid", data: paid },
    { id: "unconfirmed", data: { ...paid, vendor: "Harbor Storage", paidNeedsReconfirm: true } },
    { id: "other", data: { vendor: "Garden Electric", amountCents: 78000, notes: "Cabin account" } },
  ] };
  const ids = (q: string) => find(q, docsOf(src), src.people).hits.map((h) => h.id);
  it("finds reordered words across a single bill and never guesses an amount or payment", () => {
    expect(ids("office elecrtic bill")).toEqual(["paid"]);
    expect(ids("electric 78")).toEqual(["paid"]);
    expect(ids("$780 electric")).toEqual(["other"]);
    expect(ids("electric 78.10")).toEqual([]);
    expect(ids("cabin harbor")).toEqual([]);
    expect(ids("paid harbor")).toEqual(["paid"]);
    expect(ids("bills")).toEqual(expect.arrayContaining(["paid", "unconfirmed", "other"]));
  });
  it("keeps two mailboxes distinct and opens the matching message in each", () => {
    const mail = ["a", "b"].map((account_id) => ({ ...MAIL[0]!, account_id, id: "row-" + account_id }));
    const docs = docsOf({ ...src, mail: [...mail, { ...mail[0]!, id: "earlier" }], mailByMessage: true });
    expect(find("lee invoice kim", docs, src.people).hits.map((h) => h.id).sort()).toEqual(["row-a", "row-b"]);
    expect(find("invoice yesterday", docs, src.people, { today: "2026-03-12" }).hits.some((h) => h.kind === "thread")).toBe(false);
  });
  it("shows only literal results before considering near matches in another list", () => {
    const docs = docsOf({ ...src, mail: [MAIL[1]!], mailNear: true });
    expect(find("garden", docs, src.people).hits.some((h) => h.kind === "thread")).toBe(false);
    expect(find("inovice", docs, src.people).hits.some((h) => h.kind === "thread")).toBe(true);
    expect(coverageOf([], [{ state: "connected", last_sync_at: "2026-03-12" }], true, "2026-03-12", true).always).toEqual(["Some Saved Mail Not Checked"]);
  });
});
