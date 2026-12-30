// @vitest-environment jsdom
// "LOOK BACK A FEW MINUTES AND ADD THE TASKS I ASKED FOR" (Dave, 26 December 2026). He had dictated them, a card cut in, two of his lines got "I didn't
// get an answer back", and then the chat told him it could not see any tasks he had asked it to add, in that same conversation. The lines below are
// that conversation as the build of that day left it, and this is what he says to the new one.
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { NEVER, WAYS, answers, asked, calls, earlier, fresh, open, s, say, script, sent, tap, thread, thumb, writes } from "./battery.test.kit";

const THAT_DAY: Parameters<typeof earlier>[0] = [
  ["user", "I need to call the accountant, pick up the uniforms and email the parents", 22], ["jarvis", "Left It Alone · Nothing Was Saved", 22, { kind: "action" }],
  ["user", "and order the trophies by Friday", 20], ["jarvis", "I didn't get an answer back · Try again", 20, { kind: "error" }],
  ["user", "buy a new whistle", 19], ["jarvis", "I didn't get an answer back · Try again", 19, { kind: "error" }],
  ["user", "look back and add the tasks I asked for", 18], ["jarvis", "I don't see any tasks you've asked me to add in our conversation.", 18, { kind: "ai" }],
];
const FIVE = ["Call the Accountant", "Pick Up the Uniforms", "Email the Parents", "Order the Trophies", "Buy a New Whistle"];
const list = async () => (await s.tasks.listTasks()).filter((t) => !t.data.done).map((t) => t.data.text);

describe("the conversation that failed him, said again", () => {
  for (const way of WAYS) it(`every task he asked for is on his list, once, with a receipt, the AI ${way}`, async () => {
    await open(way, { seed: { plain: true } });
    await earlier(THAT_DAY);
    fresh();
    const said = await say("Look back a few minutes and add the tasks I asked for");
    expect(said).not.toMatch(NEVER);
    expect(await list()).toEqual(expect.arrayContaining(FIVE));
    expect(writes()).toHaveLength(5);
    expect(thread()).toMatch(/All 5 Done/);
    expect((await s.tasks.listTasks()).find((t) => t.data.text === "Order the Trophies")!.data.due).toBe("2027-01-01");
    // Asked again, it is all there, and nothing is there twice.
    fresh();
    await say("add the tasks I asked for");
    expect(writes()).toEqual([]);
    expect(thread()).toMatch(/Everything You Asked For Is There Already There · Call the Accountant, Pick Up the Uniforms, Email the Parents, Order the Trophies, Buy a New Whistle/);
  });

  it("nothing of it goes to the AI, which is where it was lost", async () => {
    await open("on", { seed: { plain: true } });
    await earlier(THAT_DAY);
    await say("Look back a few minutes and add the tasks I asked for");
    expect(asked()).toBe(0);
  });

  for (const way of WAYS) it(`the two events it offered to save as tasks land as events, on the day he meant, even the morning after, the AI ${way}`, async () => {
    await open(way, { seed: { plain: true }, when: "2026-12-27T08:15:00" });
    await earlier([["user", "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30.", 14.5 * 60], ["jarvis", "I don't have a way to add events directly, only tasks. I can save these as tasks if you want reminders... Want me to do that?", 14.5 * 60, { kind: "ai" }]]);
    await say("add what I asked for last night");
    const on = (await s.schedule.listDisplayEvents()).filter((e) => /Elite Squad|Ryan Lem/.test(e.data.title)).map((e) => [e.data.title, e.data.date, e.data.start, e.data.end]);
    expect(on).toEqual([["Elite Squad Workout", "2026-12-27", "10:30", "12:30"], ["Lesson with Ryan Lem", "2026-12-27", "12:30", "13:30"]]);
    expect(await list()).not.toContain("Elite Squad Workout");
  });
});

describe("what it leaves alone", () => {
  it("what he took back stays off, and what he already has is said, not added twice", async () => {
    await open("off", { seed: { plain: true } });
    await say("buy eggs"); await tap("Undo"); await thumb();
    await say("buy bread"); await thumb();
    await earlier([["user", "buy milk", 3], ["jarvis", "I didn't get an answer back · Try again", 3, { kind: "error" }]]);
    fresh();
    const said = await say("add the tasks I asked for");
    expect(writes()).toEqual([]);
    expect(said).toMatch(/Saved: Buy Bread/);
    expect(said).toMatch(/Already There · Buy Milk/);
    expect(said).toMatch(/Left Out, You Said No · Buy Eggs/);
  });

  it("an old move that never happened is not made behind his back: it is his to say again, one tap", async () => {
    await open("off", { seed: { plain: true } });
    await earlier([["user", "move dinner with Marco to 8", 9], ["jarvis", "I didn't get an answer back · Try again", 9, { kind: "error" }]]);
    fresh();
    const said = await say("do what I asked");
    expect(writes()).toEqual([]);
    expect(said).toMatch(/Never Happened Either.*Move dinner with Marco to 8/);
    await thumb(); await tap(/^Move dinner with Marco to 8/);
    expect(thread()).toMatch(/Moved Dinner with Marco, Now Sun, Dec 27, 8:00 PM/);
  });

  it("words he pasted are still a card", async () => {
    await open("off", { seed: { plain: true } });
    await earlier([["user", "buy the new software license", 5, undefined, true], ["jarvis", "I didn't get an answer back · Try again", 5, { kind: "error" }]]);
    fresh();
    await say("add what I asked for");
    expect(writes()).toEqual([]);
    expect(screen.getByRole("group", { name: "Approval Required" })).toHaveTextContent(/Buy the New Software License/);
  });
});

describe("asked whether it got everything", () => {
  it("each thing with what became of it, and what was missed is one tap", async () => {
    await open("off", { seed: { plain: true } });
    await say("buy bread"); await thumb();
    await earlier([["user", "order the trophies", 2], ["jarvis", "I didn't get an answer back · Try again", 2, { kind: "error" }]]);
    const said = await say("did you get all that?");
    expect(said).toMatch(/1 Thing Not Saved.*Saved: Buy Bread.*Not Saved · Order the Trophies/);
    await thumb(); await tap("Add It");
    await screen.findByText(/Saved: Order the Trophies/);
    expect(await list()).toContain("Order the Trophies");
  });

  it("all of it saved is said, with the things themselves", async () => {
    await open("off", { seed: { plain: true } });
    await say("buy bread, call the vet and wash the van"); await thumb();
    expect(await say("did you get everything I said?")).toMatch(/All 3 Are Saved.*Buy Bread.*Call the Vet.*Wash the Van/);
  });

  it("one the app cannot read by itself goes to the AI with the words he used and when he said them", async () => {
    await open("on", { seed: { plain: true } });
    await earlier([["user", "put a pin in the uniform thing", 6], ["jarvis", "I didn't get an answer back · Try again", 6, { kind: "error" }], ["user", "buy bread", 5], ["jarvis", "I didn't get an answer back · Try again", 5, { kind: "error" }]]);
    script(calls(["create_task", { text: "Uniform Thing" }]), answers("The uniform thing is on your list for later."));
    await say("look back and add what I asked for");
    await screen.findByText(/Saved: Uniform Thing|Added: Uniform Thing/);
    expect(await list()).toEqual(expect.arrayContaining(["Buy Bread", "Uniform Thing"]));
    expect(JSON.stringify(sent())).toMatch(/At 5:39 PM he said: put a pin in the uniform thing/);
  });
});
