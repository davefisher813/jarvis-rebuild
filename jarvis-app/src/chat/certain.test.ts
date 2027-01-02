// WHAT THE APP MAY SETTLE BY ITSELF (certain.ts, 28 December 2026): only what is plain, all of it. The rest is read by the AI, and with nobody to ask, what is plainly a
// misreading is held and never done. The records are the real services in memory; the day is the clock's.
import { describe, expect, it } from "vitest";
import { fromRecords } from "./askRecords";
import { doubt, misread, notAName, type His } from "./certain";
import { plannedFor, type PasteDeps } from "../paste/smartPaste";
import { day, event, task, today, world, type World } from "./tools/world.test.kit";
import { wholeLine, type Part } from "./wholeLine";

const part = (text: string, r: unknown): Part => ({ text, read: r } as Part), T = "2026-04-05";
const saves = (plan: unknown[]) => ({ kind: "do", jobs: [{ own: true, content: { kind: "save", plan } }] });
const an = (kind: string, title: string, result: object = {}) => ({ kind, title, result: { kind, title, ...result }, write: { raw: "" } });
const LAST = { saved: null, made: [], lately: [], moved: null } as never;
const read = async (line: string, w: World, asks: boolean): Promise<Part[]> => {
  const desk = w.desk(), deps = { ai: { available: false }, tasks: w.tasks, schedule: w.schedule, notes: w.notes, categories: await w.areas.list(), today, peopleSvc: w.people, decisions: w.decisions, strands: w.strands, ledger: w.ledger, tracker: w.tracker } as unknown as PasteDeps;
  const history = [{ id: "m1", serverTime: 1, data: { role: "user", text: line, ts: desk.at.toISOString() } }] as never;
  const answer = (q: string) => fromRecords(q, desk, { history, prior: null, everything: async () => ({ src: {}, unread: [] }), mail: async () => ({ rows: [], accounts: [], searched: false }), lastMail: async () => null, letter: async () => null, jobs: async () => [], threads: async () => ({ list: [], first: null }) } as never);
  return wholeLine(line, desk, { history, prior: null, last: LAST, from: "x", asks, ctx: { now: desk.now } as never, planned: async (e: Parameters<typeof plannedFor>[0]) => { const plan = await plannedFor(e, deps); return plan ? { plan } : null; }, answer } as never);
};
const kinds = (parts: Part[]) => parts.map((p) => (p.read.kind === "unsure" && p.read.stands ? "asked, and stands" : p.read.kind));
const his = async () => {
  const w = world();
  for (const t of ["Finish the monthly report", "Call the plumber", "Fix the ball machine"]) await task(w, t);
  await event(w, "Dinner with Marco", { date: day(1), start: "19:00", end: "20:00" }); await event(w, "Session with Kim", { date: day(1), start: "10:00", end: "11:00" });
  for (const name of ["Marco Diaz", "Kim Lee"]) await w.people.create({ name } as never);
  return w;
};

describe("with an AI to ask", () => {
  it("what he said plainly never waits on it", async () => {
    const d = await his();
    expect(kinds(await read("Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30.", d, true))).toEqual(["do", "do"]);
    for (const line of ["call the dentist again on Friday", "get 2 or 3 cones", "map out the spring season", "circle back with the sponsor", "I haven't called the plumber yet", "if I charge 60 a lesson and do 12 lessons how much is that", "how long is it from 3:15 to 5:40", "dentist Friday at 2", "remind me tomorrow at 9 am to call mom", "remind me in 20 minutes to switch the laundry", "move dinner to 8", "cancel dinner with Marco", "buy milk, eggs and bread", "add call the vet to my list", "45 on pizza", "gas was 52.10",
      "monthly report is done", "pay the ref $40", "text Kim practice is at 5", "remember the gate code is 4471", "what's due tomorrow?", "do I have anything Saturday?", "thanks", "get new tires for the van", "plan the week Sunday at 7 pm", "pick up 3 dozen balls tomorrow", "remind me tomorrow at 9 to find out who fixes the scoreboard"])
      expect(kinds(await read(line, d, true)).filter((k) => k.startsWith("unsure") || k.startsWith("asked")), line).toEqual([]);
  });
  it("and a day said any way is a day it has read: by its name, by how far off it is, by the holiday it is (2 January 2027)", async () => {
    const d = await his();
    for (const line of ["dentist the day after tomorrow at 2", "dinner with Kim on Valentine's Day at 7 pm", "remind me the day after tomorrow at 9 am to call mom", "practice a week from tomorrow at 5 pm", "call the printer two days from now"])
      expect(kinds(await read(line, d, true)), line).toEqual(["do"]);
    // One it cannot date is never the app's to settle.
    for (const line of ["dentist sometime next month at 2", "practice the week after the tournament at 5"]) expect(kinds(await read(line, d, true)).includes("do"), line).toBe(false);
  });
  it("what is not plain is the AI's to read, and the app's own reading is what stands if it cannot be reached", async () => {
    const d = await his();
    for (const line of ["buy cones again", "if Kim cancels remind me to call Jesse", "dentist but only this week Friday at 2", "get a notary that comes to you by Friday", "practice is gonna be weird this month so plan on it"])
      expect(kinds(await read(line, d, true)).some((k) => k === "asked, and stands" || k === "unsure"), line).toBe(true);
  });
  it("news, or a thing he wants to know, is not taken for something to do", () => {
    for (const [text, title] of [["Boyle paid the deposit", "Boyle Paid the Deposit"], ["hangar door code", "Hangar Door Code"]]) expect(doubt(part(text!, saves([an("task", title!)])), text!, true, { people: [] }, T), text).toBe("nothing in it is to do");
    for (const [text, title] of [["buy milk", "Buy Milk"], ["add hangar door code to my list", "Hangar Door Code"], ["we need chalk", "Chalk"], ["milk", "Milk"], ["baked ziti", "Baked Ziti"], ["lost dog posters", "Lost Dog Posters"], ["feed the dog", "Feed the Dog"], ["venmo Josh $15", "Venmo Josh $15"]])
      expect(doubt(part(text!, saves([an("task", title!)])), text!, true, { people: [] }, T), text).toBeNull();
    // Somebody of his, said by himself, is not a thing to do.
    expect(doubt(part("marchetti", saves([an("task", "Marchetti")])), "marchetti", true, { people: ["Steve Marchetti"] }, T)).toBe("nothing in it is to do");
  });
  it("with nobody to ask, those are done as they were", async () => {
    const d = await his();
    for (const line of ["remind me tomorrow at 9 to find out who fixes the scoreboard", "get a notary that comes to you by Friday"]) expect(kinds(await read(line, d, false)), line).toEqual(["do"]);
  });
});

describe("what a thing may be called", () => {
  it("words that name one", () => {
    for (const [name, kind] of [["Dentist", "event"], ["Lesson with Ryan Lem", "event"], ["12U Practice", "event"], ["Dinner at Mom's", "event"], ["Buy Milk, Eggs and Bread", "task"], ["Get 4 New Tires", "task"], ["Pay the Ref $40", "task"], ["Do the Laundry", "task"],
      ["Plan the Week", "task"], ["Book Field 3", "task"], ["The Banner", "thing"], ["Mill Pond, Field 2", "place"], ["Dr. Patel", "who"]] as const) expect(notAName(name, kind), name).toBeNull();
    expect(notAName("Lesson with Will", "event", { people: ["Will Hart"] })).toBeNull(); expect(notAName("Lesson with Will", "event")).not.toBeNull();
  });
  it("so do these, which only look like a piece of a sentence", () => {
    for (const [name, kind] of [["No School", "event"], ["Rest Day", "event"], ["Turn in the Timesheet by 5", "task"], ["Get New Batteries Before Practice", "task"], ["Finish the Report and Email It to Kim", "task"], ["Pick Up the Uniforms and Drop Them Off at the School", "task"], ["Find Out Who Can Drive", "task"],
      ["Make Sure the Gate Is Locked", "task"], ["Send Kim a Thank You", "task"], ["Kim Needs the Roster", "task"], ["Move That Couch to the Garage", "task"], ["Ask Josh About the $40", "task"], ["Don't Forget the Milk", "task"], ["Meet with All the Trainers", "task"], ["Text Everyone", "task"], ["The Roster Is Due Monday", "ring"], ["I Owe Kim 40", "ring"], ["Practice Got Moved to 6", "ring"],
      ["The Gate Code Is 4417", "note"], ["Coach Said Practice Is Indoors", "note"], ["Save 3000 for Hawaii", "goal"], ["Camp 2027", "thing"]] as const) expect(notAName(name, kind), name).toBeNull();
    // Where he is going to be, when that is how he said it.
    expect(notAName("At the Gym", "event", { people: [] }, "i'll be at the gym from 5 to 6 tomorrow")).toBeNull(); expect(notAName("At Barnhill", "event", { people: [] }, "a first session friday, over at barnhill")).not.toBeNull();
    // "The dentist" may be one he has. When nothing of his is called that, it is a new one.
    expect(notAName("The Raffle", "event", { people: [], names: ["Raffle Baskets"] })).toBe("one he may have"); expect(notAName("The Raffle", "event", { people: [], names: ["Call the plumber"] })).toBeNull();
  });
  it("and pieces of a sentence, days and loose numbers do not", () => {
    for (const [name, kind] of [["Hitting Clinic 24th at Lakeside", "event"], ["Just This Week, Practice", "event"], ["Over at Barnhill", "event"], ["Swim Signup To", "task"], ["230 To Get the Kids", "task"], ["Tell Me to Eat Something", "event"], ["Water Bill Came, 78.20", "task"],
      ["Take the Garage Off My List It's Not Happening", "task"], ["Reminder Lock the Shed", "event"], ["Walt Pruitt Phone #", "task"], ["The Dentist", "event"], ["Practice Thirty", "event"]] as const) expect(notAName(name, kind), name).not.toBeNull();
  });
});

describe("is all of it in there", () => {
  const why = (text: string, r: unknown, his: Partial<His> = {}) => doubt(part(text, r), text, true, { people: ["Dom Ferrante"], ...his }, T);
  it("a number, a day and how long it is", () => {
    const at = (date: string, start: string, end: string) => saves([an("event", "Clinic", { date, start, end })]);
    expect(why("clinic sat 10am 2 hrs", at("2026-04-11", "10:00", "12:00"))).toBeNull();
    expect(why("clinic sat 24th 10am 2 hrs", at("2026-04-11", "10:00", "12:00"))).toMatch(/number left: 24/);
    expect(why("clinic sat 10am 2 hrs", at("2026-04-11", "10:00", "11:00"))).toMatch(/number left: 2/);
    expect(why("clinic sun 10am", at("2026-04-11", "10:00", "11:00"))).toMatch(/day left/);
    expect(why("clinic tomorrow at 10 for half an hour", at("2026-04-06", "10:00", "10:30"))).toBeNull();
  });
  it("a word that turns it round", () => {
    const r = saves([an("event", "Practice", { date: "2026-04-05", start: "18:00", end: "19:00" })]);
    expect(why("practice at 6 today", r)).toBeNull();
    for (const w of ["just this week practice at 6 today", "practice at 6 today unless it rains", "practice at 6 today not the other one"]) expect(why(w, r), w).toMatch(/let go of/);
    expect(why("don't forget practice at 6 today", r)).toBeNull();
  });
  it("and what he said is looked for as what it comes to", () => {
    const ev = (o: object) => saves([an("event", "Practice", { date: "2026-04-07", start: "17:00", end: "18:00", ...o })]);
    const change = (content: object) => ({ kind: "do", jobs: [{ own: true, content }] }), edit = (set: object, title = "Practice") => change({ kind: "edit", of: "event", items: [{ id: "e1", title }], set });
    const at = (o: object = {}) => ({ at: () => ({ date: "2026-04-07", start: "17:00", end: "18:00", ...o }) });
    // Every pair is his line, with a change that holds what he said and one that let go of it.
    for (const [line, right, wrong, his] of [
      ["practice every other tuesday at 5", ev({ recurrence: "weekly", days: [2], interval: 2 }), ev({ recurrence: "weekly", days: [2] })],
      ["practice the third tuesday of every month at 5", ev({ recurrence: "monthly", nth: [3] }), ev({ recurrence: "monthly" })],
      ["practice tuesdays at 5 for 6 weeks", ev({ recurrence: "weekly", days: [2], until: "2026-05-12" }), ev({ recurrence: "weekly", days: [2] })],
      ["practice tuesdays at 5 until june", ev({ recurrence: "weekly", days: [2], until: "2026-06-30" }), ev({ recurrence: "weekly", days: [2], date: "2026-04-07" })],
      ["practice at 5 tuesday not 4", ev({}), ev({ start: "16:00" })],
      ["push practice back an hour", change({ kind: "move_event", id: "e1", was: { title: "Practice", date: "2026-04-07", start: "17:00" }, to: { date: "2026-04-07", start: "18:00" } }), change({ kind: "move_event", id: "e1", was: { title: "Practice", date: "2026-04-07", start: "17:00" }, to: { date: "2026-04-07", start: "19:00" } })],
      ["move practice to wednesday same time", change({ kind: "move_event", id: "e1", was: { title: "Practice", date: "2026-04-07", start: "17:00" }, to: { date: "2026-04-08", start: "17:00" } }), change({ kind: "move_event", id: "e1", was: { title: "Practice", date: "2026-04-07", start: "17:00" }, to: { date: "2026-04-08", start: "12:00" } })],
      ["make practice 90 minutes", edit({ act: "length", end: "18:30" }), edit({ act: "length", end: "19:00" }), at()],
      ["give practice an extra half hour", edit({ act: "length", end: "18:30" }), edit({ act: "length", end: "19:00" }), at({ end: undefined })],
      ["practice tuesday is in the big gym", edit({ act: "place", to: "Big Gym" }), edit({ act: "place", to: "Big Gym" }), [at(), at({ date: "2026-04-09" })]],
      ["mark the first two done", change({ kind: "edit", of: "task", items: [{ id: "a", title: "A" }, { id: "b", title: "B" }], set: { act: "done" } }), change({ kind: "edit", of: "task", items: [{ id: "a", title: "A" }], set: { act: "done" } })],
      ["don't call the plumber", change({ kind: "delete_tasks", tasks: [{ id: "a", was: { text: "Call the Plumber" } }] }), saves([an("task", "Call the Plumber")])],
      ["we don't have any milk", saves([an("task", "Get Milk")]), saves([an("task", "Milk")])],
      ["my mom's birthday is next friday", change({ kind: "remember", text: "My mom's birthday is April 10" }), change({ kind: "remember", text: "My mom's birthday is April 12" })],
    ] as [string, unknown, unknown, unknown?][]) {
      const [one, two] = Array.isArray(his) ? his : [his, his];
      expect(why(line, right, (one ?? {}) as Partial<His>), line).toBeNull(); expect(why(line, wrong, (two ?? {}) as Partial<His>), `${line} (let go of)`).not.toBeNull();
    }
  });
  it("a message reads as one, to somebody, and starts at its start", () => {
    const m = (personId: string | null, body: string) => ({ kind: "do", jobs: [{ own: true, content: { kind: "draft_message", medium: "text", personId, name: "Dom", email: "", phone: "", subject: "", body } }] });
    expect(why("text Dom practice moved to 5", m("p1", "Practice moved to 5."))).toBeNull();
    // Nobody he has a number for is still somebody. A piece of a sentence is not.
    const to = (name: string) => ({ kind: "do", jobs: [{ own: true, content: { kind: "draft_message", medium: "text", personId: null, name, email: "", phone: "", subject: "", body: "Practice moved to 5." } }] });
    expect(why("tell the team practice moved to 5", to("the Team"))).toBeNull(); expect(why("text Steve practice moved to 5", to("Steve"))).toBeNull(); expect(why("shoot Pria a text uh Dev's gotta bring practice moved to 5", to("Pria Dev's"))).toBe("nobody he has");
    expect(why("email Dom when is the bracket coming out. keep it short", m("p1", "When is the bracket coming out. keep it short?"))).toBe("how it was to be said");
    expect(why("let Dom know by email that he'll get it tonight", m("p1", "By email that he'll get it tonight."))).toBe("it starts in the middle");
    expect(why("ask Dom if he can drive", m("p1", "Can he drive?"))).toMatch(/said about somebody/);
  });
  it("an answer covers what he asked", () => {
    const a = (text: string) => ({ kind: "answer", text });
    expect(why("who owes me money", a("Dom owes you $40"))).toBeNull(); expect(why("who still owes me money", a("Dom owes you $40"))).toBeNull();
    expect(why("anybody I haven't heard back from yet", a("1 Handled in the Last Two Weeks"))).toMatch(/asked/);
    expect(why("what did I spend on gas since january", a("This Month \u00b7 $40"))).toMatch(/asked with: since/);
    // What it says it looked for is what he named, and what kind of thing he asked for is what he is told.
    expect(why("what'd I spend at batters box in january", a("January \u00b7 Nothing Recorded on Batters Box"))).toBeNull(); expect(why("what'd I spend at batters box back in january it was a lot", a("January \u00b7 Nothing Recorded on Batters Box Back Lot"))).toMatch(/looked for/);
    expect(why("when was the last time Eli came in", a("This Month \u00b7 No Money In Recorded\nFrom Your Finances"))).toBe("he asked when"); expect(why("who am I still waiting on", a("1 Handled in the Last Two Weeks"))).toBe("he asked who has not");
    expect(why("I'm bleeding money on equipment what's that up to since like april", a("Since April \u00b7 Nothing Scheduled"))).toBe("he asked about money"); expect(why("what's on since april", a("Since April \u00b7 Nothing Scheduled"))).not.toBe("he asked about money"); expect(why("what's that up to since april", a("Since April \u00b7 Nothing Scheduled"), { line: "I feel like I'm bleeding money on equipment what's that up to since like April" })).toBe("he asked about money");
    // Whoever reads the whole conversation may find what a search of it did not.
    expect(why("I keep telling you stuff and it comes out wrong", a("I Can\u2019t Find It \u00b7 Say it once more and I\u2019ll keep it"))).toBe("he told it already"); expect(why("i told you this already", a("I Can\u2019t Find It \u00b7 Say it once more and I\u2019ll keep it"), { first: true })).toBeNull(); expect(why("i told you this already", a("I Can\u2019t Find It \u00b7 Say it once more and I\u2019ll keep it"))).toBe("he told it already"); expect(why("I keep telling you stuff and it comes out wrong", a("I Can\u2019t Find It \u00b7 Say it once more and I\u2019ll keep it"), { first: true })).toBe("he told it already");
    expect(why("I told you this already", a("You Said It on Tuesday \u00b7 \u201cthe gym opens at six\u201d"))).toBeNull();
    expect(why("remind me the day before that's due", a("1 Due Today"))).toBe("he wanted to be reminded"); expect(why("remind me what's due today", a("1 Due Today"))).toBeNull();
    for (const [line, text] of [["is practice still on", "Yes \u00b7 Practice \u00b7 Tuesday, Apr 7, 5:00 PM"], ["how long till practice", "Practice \u00b7 Tuesday, 5:00 PM \u00b7 In 2 Days"], ["what's the total on gas in march", "Gas in March \u00b7 $40"], ["who hasn't gotten back to me yet", "2 Owed to You"], ["anything else today", "The Rest of Today \u00b7 Nothing Scheduled"], ["first thing tomorrow?", "Nothing Scheduled Tomorrow"], ["show me my reminders with no time", "Every Reminder Has a Time"],
      ["what reminders did I never do", "3 Old Reminders"], ["why did Dot flag the van", "Dot Flagged Book the Van \u00b7 Today at 5:45 PM\n\u201cNobody has booked it\u201d"]]) expect(why(line!, a(text!)), line).toBeNull();
  });
  it("he is asked only for what he did not say", () => {
    const q = (lines: string[], options: string[], title = "What Time?") => ({ kind: "choose", title, lines, options: options.map((label) => ({ label })) });
    expect(why("dentist friday", q(["Dentist \u00b7 Fri, Apr 10"], ["9:00 AM", "1:00 PM"]))).toBeNull();
    expect(why("a heads up an hour before I see Dom", q(["An Hour"], ["5:30 PM", "7:00 PM"]))).not.toBeNull();
    expect(why("text Steve", q([], ["Steve Marchetti", "Steve Pruett"], "Which One?"))).toBeNull();
    expect(why("move the second one to 5", q([], ["Lesson with Wyatt"], "Which One?"))).not.toBeNull();
    // Nothing was said before it: nobody could tell what "it" is.
    const none = { kind: "choose", title: "What Did You Mean?", lines: ["I can't find Banquet in your tasks", "Nothing was deleted"], options: [] };
    expect(why("delete the banquet", none)).toBeNull(); expect(why("delete that thing with the banquet", none)).not.toBeNull();
    expect(why("cancel it", q([], ["Dentist", "Practice"], "Which One?"), { first: true })).toBeNull(); expect(why("cancel it", q([], ["Dentist", "Practice"], "Which One?"))).not.toBeNull();
    expect(doubt(part("paid the rent", { kind: "question", title: "How Much Was the Rent?", fill: "" }), "paid the rent", true, { people: [] }, T)).toBeNull();
  });
});

describe("with nobody to ask", () => {
  it("a piece of a sentence is held, never made into a thing", async () => {
    const d = await his();
    // "Just this week" is no day, so the day is asked for and nothing is saved.
    expect(kinds(await read("just this week, practice starts at 6", d, false))).toEqual(["question"]);
    for (const line of ["every weekday at 230 remind me to get the kids", "tell me to eat something at 12:30 tomorrow", "Theo has tball every thursday now, 515 at mill pond park"])
      expect(kinds(await read(line, d, false)).filter((k) => k !== "unsure"), line).toEqual([]);
  });
  it("a name by itself, right after he was asked something, is his answer and never a new thing", () => {
    const asked = (text: string, r: unknown) => misread(part(text, r), text, true);
    for (const text of ["Mateo's dad", "the tall one", "Sunday's fine"]) { expect(asked(text, saves([an("task", text)])), text).toBe(true); expect(misread(part(text, saves([an("task", text)])), text), text).toBe(false); }
    // With a day, an hour, an amount or an order in it, it is said for itself.
    expect(asked("buy milk", saves([an("task", "Buy Milk")]))).toBe(false); expect(asked("dentist friday", saves([an("task", "Dentist", { date: "2026-04-10" })]))).toBe(false); expect(asked("gas 40", saves([an("expense", "Gas", { expense: { amountCents: 4000, merchant: "Gas" } })]))).toBe(false);
  });
  it("what has happened, a change to one he has, and a piece of the line are no new thing and no name", () => {
    const held = (text: string, r: unknown) => misread(part(text, r), text), told = (text: string) => ({ kind: "answer", text }), when = (line: string) => ({ kind: "choose", title: "What Time?", lines: [line], options: [] });
    expect(held("Lou's proofs came in", saves([an("task", "Lou's Proofs Came In")]))).toBe(true); expect(held("get the proofs to Lou", saves([an("task", "Get the Proofs to Lou")]))).toBe(false);
    expect(held("put it back, it just jammed again", saves([an("task", "Put Back the Machine, It Just Jammed Again")]))).toBe(true);
    expect(held("after Kenji today say five", saves([an("event", "After Kenji Say Five")]))).toBe(true); expect(held("afternoon practice at five", saves([an("event", "Afternoon Practice")]))).toBe(false);
    expect(held("push the lesson back half an hour friday", when("Push the Lesson Back Half an Hour \u00b7 Fri, Apr 10"))).toBe(true); expect(held("push day friday", when("Push Day \u00b7 Fri, Apr 10"))).toBe(false);
    expect(held("is there any chance we did that already", told("I can\u2019t find Any Chance We Did That Already in your records"))).toBe(true); expect(held("where is the ladder", told("I can\u2019t find Ladder in your records"))).toBe(false); expect(held("take it off my waiting list", told("I can\u2019t find that on your waiting list \u00b7 Nothing Was Changed"))).toBe(false);
  });
  it("what is only a long way of saying it is done all the same", () => {
    for (const [text, title] of [["find out who fixes the scoreboard", "Find Out Who Fixes the Scoreboard"], ["get new tires before the tournament", "Get New Tires Before the Tournament"], ["get a notary that comes to you", "Get a Notary That Comes to You"]])
      expect(misread(part(text!, saves([an("task", title!)])), text!), title).toBe(false);
  });
  it("an hour he gave that is not the one it was given is no reading of it", () => {
    const ring = (time: string) => ({ kind: "do", jobs: [{ own: true, content: { kind: "edit", of: "task", items: [], set: { act: "remind", time } } }] });
    const line = "the meds one move that to like 7 because I'm out the door by 7:30 now";
    expect(misread(part(line, ring("07:30")), line)).toBe(true); expect(misread(part(line, ring("07:00")), line)).toBe(false);
    const changed = "remind me at 5, no 6, to call Kim"; expect(misread(part(changed, ring("18:00")), changed)).toBe(false);
  });
  it("he is told \"Got it\" only when there is nothing in it to save", async () => {
    const d = await his();
    for (const line of ["The ball machine's up and running again.", "camp went up, its 235 a kid now", "I was just at the depot and that was what a hundred and eighty five bucks for baseballs"]) expect(kinds(await read(line, d, false)), line).toEqual(["unsure"]);
    for (const line of ["thanks", "lol", "good morning"]) expect(kinds(await read(line, d, false)), line).toEqual(["answer"]);
  });
});
