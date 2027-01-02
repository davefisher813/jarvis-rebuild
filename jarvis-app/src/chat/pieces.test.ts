// WAS ALL OF IT READ, AND WHAT IS DONE WHEN IT WAS NOT (accounted.ts, wholeLine.ts, 28 December 2026). Everything he said has to come out somewhere: done, asked
// about, answered, or handed on whole. A line that runs several things together is cut where he stopped for breath, and only when every piece can stand by itself.
// The records are the real services in memory; the day is the clock's.
import { describe, expect, it } from "vitest";
import { fromRecords } from "./askRecords";
import { plannedFor, type PasteDeps } from "../paste/smartPaste";
import { day, event, task, today, world, type World } from "./tools/world.test.kit";
import { wholeLine, type Part } from "./wholeLine";

const LAST = { saved: null, made: [], lately: [], moved: null } as never;
const read = async (line: string, w: World): Promise<Part[]> => {
  const desk = w.desk(), deps = { ai: { available: false }, tasks: w.tasks, schedule: w.schedule, notes: w.notes, categories: await w.areas.list(), today, peopleSvc: w.people, decisions: w.decisions, strands: w.strands, ledger: w.ledger, tracker: w.tracker } as unknown as PasteDeps;
  const history = [{ id: "m1", serverTime: 1, data: { role: "user", text: line, ts: desk.at.toISOString() } }] as never;
  const answer = (q: string) => fromRecords(q, desk, { history, prior: null, everything: async () => ({ src: {}, unread: [] }), mail: async () => ({ rows: [], accounts: [], searched: false }), lastMail: async () => null, letter: async () => null, jobs: async () => [], sleep: async () => null, workouts: async () => [], left: async () => null, kept: async () => [], ticked: () => [], allSaid: async () => [] } as never);
  return wholeLine(line, desk, { history, prior: null, last: LAST, from: "x", ctx: {} as never, planned: async (e: Parameters<typeof plannedFor>[0]) => { const plan = await plannedFor(e, deps); return plan ? { plan } : null; }, answer } as never);
};
/** What came of each part, in a word, and the names of what is made. */
const kinds = (parts: Part[]) => parts.map((p) => (p.read.kind === "unsure" && p.read.stands ? "stands" : p.read.kind));
const made = (parts: Part[]) => parts.flatMap((p) => (p.read.kind === "do" ? p.read.jobs.flatMap((j) => (j.content.kind === "save" ? j.content.plan.map((x) => `${x.kind} ${x.title}`) : [j.content.kind])) : []));
const his = async () => {
  const w = world();
  for (const t of ["Finish the monthly report", "Call the plumber", "Buy milk"]) await task(w, t);
  await event(w, "Dinner with Marco", { date: day(1), start: "19:00", end: "20:00" }); await event(w, "Session with Kim", { date: day(1), start: "10:00", end: "11:00" });
  for (const name of ["Marco Diaz", "Kim Lee"]) await w.people.create({ name } as never);
  return w;
};

describe("several things in one breath", () => {
  it("each piece is sure, so all of it is done", async () => {
    const d = await his();
    expect(made(await read("need bases, chalk, a rake", d))).toEqual(["task Get Bases", "task Chalk", "task A Rake"]);
    const all = await read("monthly report is done, 45 on pizza, remind me tomorrow at 9 am to call mom", d);
    expect(kinds(all)).toEqual(["do", "do", "do"]); expect(made(all)).toEqual(expect.arrayContaining(["expense Pizza", "task Call Mom"]));
  });
  it("said of what came just before it, the two are one", async () => {
    const parts = await read("monthly report is done, take it off", await his());
    expect(kinds(parts)).toEqual(["do"]); expect(parts[0]!.read.kind === "do" && parts[0]!.read.jobs).toHaveLength(1);
  });
  it("a stop in front of when is no new thing: one reminder, one move, one dinner", async () => {
    const d = await his();
    expect(made(await read("Remind me to call the vet. Tomorrow. 9 a.m.", d))).toEqual(["task Call the Vet"]);
    expect(made(await read("move dinner to 8, Friday", d))).toEqual(["move_event"]);
    expect(made(await read("Dentist. Friday at 2.", d))).toEqual(["event Dentist"]);
  });
  it("a place his calendar has already is where it is, and no part of what it is called; any other stays as he said it", async () => {
    const d = await his(); await event(d, "Team Practice", { date: day(2), start: "17:00", end: "18:00", location: "Kerrigan Park" });
    const where = async (line: string, w = d) => (await read(line, w)).flatMap((p) => (p.read.kind === "do" ? p.read.jobs.flatMap((j) => (j.content.kind === "save" ? j.content.plan.map((x) => [x.title, x.result?.place ?? null, x.result?.title]) : [])) : []));
    for (const line of ["team photos tomorrow 5:15 to 6 at Kerrigan", "team photos tomorrow 5:15 to 6 at kerrigan park"]) expect(await where(line)).toEqual([["Team Photos", "Kerrigan Park", "Team Photos"]]);
    expect(await where("team photos tomorrow 5:15 to 6 at Kerrigan", await his())).toEqual([["Team Photos at Kerrigan", null, "Team Photos at Kerrigan"]]);
    // Two places that fit are no place he can be taken to mean.
    await event(d, "Film", { date: day(2), start: "19:00", end: "20:00", location: "Kerrigan Gym" });
    expect((await where("team photos tomorrow 5:15 to 6 at Kerrigan"))[0]![1]).toBeNull();
  });
  it("a list of days is one breath, and is never cut in the middle", async () => {
    const parts = await read("hitters group mon wed fri 4 to 530 next week only", await his());
    expect(kinds(parts)).toEqual(["do"]); expect(made(parts)).toEqual(["event Hitters Group", "event Hitters Group", "event Hitters Group"]);
  });
  it("what he decided is kept, and told as well", async () => {
    const parts = await read("I decided that lessons are 80 now, and text Kim that", await his());
    expect(made(parts)).toEqual(expect.arrayContaining(["draft_message"])); expect(kinds(parts)).toEqual(["do", "do"]);
  });
  it("two codes in one breath are two things to know", async () => { const parts = await read("The gate code is 4471. The door code is 1212.", await his()); expect(kinds(parts)).toEqual(["do", "do"]); expect(JSON.stringify(parts.map((p) => (p.read as { jobs: unknown }).jobs))).toMatch(/gate code is 4471".*door code is 1212"/); });
  it("the same thing twice over is made once", async () => { expect(made(await read("add eggs. add eggs", await his()))).toEqual(["task Eggs"]); });
  it("a message is his to say, however many stops are in it", async () => { expect(made(await read("text Kim practice is at the barn not the rec center", await his()))).toEqual(["draft_message"]); });
  it("a job for his team goes whole, with all he said about it", async () => {
    const line = "The truck's making that noise again find me a shop that can take it Monday I don't care which", parts = await read(line, await his());
    expect(kinds(parts)).toEqual(["errand"]);
  });
});

describe("a thing left out is never lost in silence", () => {
  it("what he says he made is not a paycheck, and is not \"nothing was saved\"", async () => { expect(kinds(await read("And the raffle, we made two hundred and ten dollars, I want that number written down", await his()))).toEqual(["unsure"]); });
  it("an order about one of his that could not be read is never made into a new thing", async () => {
    const d = await his();
    expect(kinds(await read("flip Kim and Marco", d))).toEqual(["unsure"]); expect(made(await read("move the couch", d))).toEqual(["task Move the Couch"]);
  });
  it("one order with its steps is whole as it stands", async () => {
    const parts = await read("move dinner to 7:30, tell Marco, and watch for a reply", await his());
    expect(parts).toHaveLength(1); expect(parts[0]!.chain).toBe(true); expect(made(parts)).not.toContain("task Tell Marco");
  });
  it("his own words to somebody are not the words about the change", async () => {
    const parts = await read("move dinner to 7:30 and text Kim I'm running late", await his());
    expect(JSON.stringify(parts)).toMatch(/I'm running late/); expect(JSON.stringify(parts)).not.toMatch(/work for you/);
  });
});

describe("what he usually does with somebody", () => {
  it("a name and an hour is what it always is with that person, and only where there is a habit", async () => {
    const w = world(); for (const name of ["Marco Diaz", "Eli Park"]) await w.people.create({ name } as never);
    await event(w, "Dinner with Marco", { date: day(1), start: "19:00", end: "20:00" }); for (const n of [4, 11]) await event(w, "Lesson with Eli", { date: day(n), start: "15:00", end: "16:00" });
    expect(made(await read("Eli tomorrow at 4 pm", w))).toEqual(["event Lesson with Eli"]);
    expect(made(await read("Marco tomorrow at 5 pm", w))).toEqual(["event Marco"]);
  });
});
