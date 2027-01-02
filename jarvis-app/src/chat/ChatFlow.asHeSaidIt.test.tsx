// @vitest-environment jsdom
// THE WAY HE REALLY PUTS IT (28 December 2026). Lines of the shapes a person who had never seen the app wrote for it, and what the app made of them: a sentence
// taken for the name of a thing, a deposit that came in saved as something to do, a price he had said asked for. Each goes through the real chat with his
// records behind it. Beside them are lines with the same words in them that mean something else.
import { answers, calls, me, open, s, say, script, sent, tap, thenModel, thread, writes } from "./battery.test.kit";
import { describe, expect, it } from "vitest";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { act } from "@testing-library/react";

const MORNING = "2026-12-28T08:00:00";
const tasks = async () => (await s.tasks.listTasks()).map((t) => t.data), events = async () => (await s.schedule.listEvents()).map((e) => e.data);

describe("done at once, as he said it", () => {
  it("a morning he wants cleared is that morning's, behind one yes, and not the whole day", async () => {
    await open("off", { when: MORNING });
    expect(await say("I feel like shit clear my morning")).toContain("Cancel Session with Kim?");
    expect(writes()).toEqual([]);
  });
  it("how much it matters goes on the one he has, and one is not made beside it", async () => {
    await open("off");
    await say("call the plumber, that's my top priority");
    const plumber = (await tasks()).filter((t) => /plumber/i.test(t.text));
    expect(plumber).toHaveLength(1);
    expect(plumber[0]).toMatchObject({ priority: "high" });
  });
  it("and on a new one, with its day", async () => {
    await open("off");
    await say("I gotta call the tent people tomorrow like that is the number one thing");
    expect((await tasks()).find((t) => /tent/i.test(t.text))).toMatchObject({ text: "Call the Tent People", due: "2026-12-27", priority: "high" });
  });
  it("moved and renamed in one breath is one event, twice changed, and one Undo", async () => {
    await open("off");
    await say("move the dentist to 10 and call it Eye Doctor");
    expect((await events()).find((e) => e.date === "2027-01-01" && e.start === "10:00")?.title).toBe("Eye Doctor");
    expect((await events()).some((e) => e.title === "Dentist")).toBe(false);
    await tap(/^Undo/);
    expect((await events()).find((e) => e.title === "Dentist")).toMatchObject({ date: "2027-01-01", start: "09:00" });
  });
  it("days run together that come round every week are one repeat, with its hours and its place", async () => {
    await open("off");
    await say("I'm back to lifting Monday Wednesday Friday six to seven in the morning at the Y every week so get that on there");
    expect((await events()).find((e) => /lifting/i.test(e.title))).toMatchObject({ date: "2026-12-28", start: "06:00", end: "07:00", recurrence: "weekly", days: [1, 3, 5] });
  });
  it("money that came in closes what he was waiting on, by the surname alone, and is never something to do", async () => {
    await open("off");
    await act(async () => { await s.people.create({ name: "Chris Boyle" } as never); await new WaitingService(s.store!, me()).create({ title: "$300 spring deposit", waitingFor: "the $300 spring deposit", counterpartyDisplay: "Chris Boyle", status: "open", startedAt: "2026-12-10T12:00:00Z" } as never); });
    const had = (await tasks()).length;
    expect(await say("boyle paid the deposit")).toContain("$300 spring deposit");
    expect((await new WaitingService(s.store!, me()).list()).find((w) => /deposit/.test(w.data.title))?.data.status).toBe("resolved");
    expect(await tasks()).toHaveLength(had);
  });
  it("a price he said is not asked for", async () => {
    await open("off");
    const said = await say("I signed up for that swing video app so it's twelve ninety nine a month starting today");
    expect(said).toContain("Swing Video App");
    expect(said).toContain("$12.99");
    expect(said).not.toContain("How Much");
  });
  it("a call he wants made for him goes to his team, and is not a task with the rest of the sentence for a name", async () => {
    await open("off");
    expect(await say("call Eastside Auto for me and see if they can squeeze the van in this week the brakes are squealing")).toMatch(/going to your team/i);
    expect((await tasks()).some((t) => /eastside/i.test(t.text))).toBe(false);
  });
});

describe("answered from his records, however he puts it", () => {
  it.each([
    ["what's the next Friday I've got with absolutely nothing on it", /First Free Friday · Fri, Jan 8/], ["when's my next free friday", /First Free Friday · Fri, Jan 8/],
    ["what exactly did Kim say about January", /January works, Tuesdays and Thursdays are yours/], ["what were Kim's exact words about January", /January works, Tuesdays and Thursdays are yours/],
    ["is practice still on Tuesday or did I already call that off", /Team Practice/], ["what am I at on gas since Thanksgiving", /\$42/], ["do I have anything the weekend of the twenty third cause my buddy wants to go skiing", /Jan 23/],
    ["marco diaz phone #", /555-201-3344|\(555\) 201-3344/], ["marco's cell", /555-201-3344|\(555\) 201-3344/],
  ] as const)("%s", async (line, says) => {
    await open("off");
    expect(await say(line)).toMatch(says);
    expect(writes()).toEqual([]);
  });
});

describe("nothing is made of what is about one he has, or of half of what he said", () => {
  it.each([
    "the 4pm reminder needs to be 5pm", "that thing on the first isn't a dentist it's the Wexford Convention so call it what it is", "flights to tampa feb 18-21 for 2, whats cheapest", "I want embroidered hats for like thirty kids who does that around here and what's it run",
    "I forgot the tip on that Chipotle charge so it's really forty eight sixty", "you've got Theo as a four on that uniform list and the kid's a fourteen", "take back the mountain view thing, they apologized",
  ])("%s", async (line) => {
    await open("off");
    const had = [(await tasks()).length, (await events()).length];
    await say(line);
    expect([(await tasks()).length, (await events()).length]).toEqual(had);
    expect(thread()).not.toContain("Got it");
  });
});

describe("a thing code made a moment ago, in the same line", () => {
  it("is there for the model to change or take away", async () => {
    await open("on");
    script();
    let ref = "";
    thenModel((m) => { ref = /(event:[\w-]+)[^\n]{0,80}?Lunch with Kim/.exec(m)?.[1] ?? ""; return calls(["delete_items", { refs: [ref] }]); });
    thenModel(() => answers("That one waits for your yes."));
    await say("lunch with Kim Sunday at noon and what's the deal with all this rain");
    expect(ref).toMatch(/^event:/);
    expect(JSON.stringify(sent().at(-1)?.[0])).not.toMatch(/not there any more|isn't there/);
    expect(thread()).toContain("Delete Lunch with Kim?");
  });
});
