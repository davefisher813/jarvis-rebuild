// @vitest-environment jsdom
// WHAT HE SAYS TO AN EARLIER MESSAGE IS ABOUT THAT MESSAGE (quoted.ts; Dave, 26 December 2026: "Reply to that message, quoting it", and his order's item 6).
// The message menu puts the quote on his line; this is what his line then means. Every one of these has something else said since, so without the
// reply the same words would be about the wrong thing. The real conversation over a store in memory, with the AI on, off and out of reach.
import { answers, asked, earlier, fresh, held, open, reopen, s, say, script, sent, thread, thumb, wait, WAYS, writes } from "./battery.test.kit";
import { describe, expect, it } from "vitest";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { FakeRoom } from "../hub/room.test.kit";
import { replyTo } from "./replyTo";
import type { ChatMessageData } from "./types";

/** Reply, from a message's own menu, as he takes it: held (or its button), then Reply. */
async function reply(part: string) {
  const row = [...document.querySelectorAll<HTMLElement>(".chat-thread .chat-row")].filter((r) => r.textContent?.includes(part)).at(-1);
  if (!row) throw new Error(`no message says ${part}`);
  const buttons = row.querySelectorAll<HTMLElement>(".chat-row-menu .row-menu-btn");
  await act(async () => { fireEvent.click(buttons[buttons.length - 1]!); });
  await act(async () => { fireEvent.click(within(document.querySelector<HTMLElement>(".action-sheet")!).getByRole("button", { name: "Reply" })); });
  await wait(30);
}
const plain = { seed: { plain: true as const } };
const due = async (text: string) => (await s.tasks.listTasks()).find((t) => t.data.text.toLowerCase() === text.toLowerCase())?.data.due;
const startOf = async (title: string) => (await s.schedule.listEvents()).find((e) => e.data.title === title)?.data;

describe.each(WAYS)("a reply to an earlier message, AI %s", (way) => {
  it("a day said to a receipt is that task's day, whatever was added since", async () => {
    await open(way, plain);
    await say("add get the van washed");
    await say("add clean the garage");
    await reply("Get the Van Washed");
    fresh();
    await say("make it Friday");
    expect(writes()).toEqual(["~ task Get the Van Washed"]);
    expect(await due("Get the Van Washed")).toBe("2027-01-01");
    expect(await due("Clean the Garage")).toBeFalsy();
  });

  it("a time said to an event's receipt moves that event, with another one made since", async () => {
    await open(way, plain);
    await say("dentist Friday at 9");
    await say("lunch with Kim Wednesday at noon");
    await reply("Dentist");
    await say("make it 10");
    expect(await startOf("Dentist")).toMatchObject({ date: "2027-01-01", start: "10:00" });
    expect(await startOf("Lunch with Kim")).toMatchObject({ start: "12:00" });
  });

  it("undo, said to a receipt from this morning, is its Undo; delete is asked about", async () => {
    await open(way, plain);
    await say("add get the van washed");
    await say("add clean the garage");
    await say("note: Kim likes mornings");
    await reply("Get the Van Washed");
    fresh();
    await say("undo this");
    expect((await s.tasks.listTasks()).map((t) => t.data.text)).not.toContain("Get the Van Washed");
    expect((await s.tasks.listTasks()).map((t) => t.data.text)).toContain("Clean the Garage");
  });

  it("a question said to an answer goes on from that answer", async () => {
    await open(way, plain);
    const first = await say("what's on tomorrow");
    expect(first).toContain("Dinner with Marco");
    await say("add clean the garage");
    await reply("Dinner with Marco");
    const more = await say("and Monday?");
    expect(more).toContain("Team Practice");
    expect(more).not.toContain("Dinner with Marco");
  });

  it("\"do this\", said to a line of his that nothing came of, is that line", async () => {
    await open(way, plain);
    await earlier([["user", "pick up the uniforms Tuesday", 180], ["jarvis", "I didn't get an answer back · Try again", 179, { kind: "error" }], ["user", "what's late", 60], ["jarvis", "Nothing is late", 60, { kind: "records" }]]);
    await reopen();
    await reply("pick up the uniforms Tuesday");
    fresh();
    await say("do this please");
    expect(writes()).toEqual(["+ task Pick Up the Uniforms"]);
    expect(await due("Pick Up the Uniforms")).toBe("2026-12-29");
  });

  it("\"did you get this?\", said to a line of his, is answered about that line", async () => {
    await open(way, plain);
    await say("add get the van washed");
    await say("what's on tomorrow");
    await reply("add get the van washed");
    fresh();
    const said = await say("did you get this?");
    expect(said).toContain("Get the Van Washed");
    expect(writes()).toEqual([]);
  });

  it("the quote stands on his line, and the next line carries none", async () => {
    await open(way, plain);
    await say("add get the van washed");
    await say("add clean the garage");
    await reply("Get the Van Washed");
    expect(document.querySelector("[data-replying]")).toHaveTextContent("Replying to HAiGEN");
    await say("make it Friday");
    expect(document.querySelector("[data-replying]")).toBeNull();
    fresh();
    await say("make it Monday");
    // With nothing quoted it is about what was last done, which is that same change.
    expect(await due("Clean the Garage")).toBeFalsy();
    expect(await due("Get the Van Washed")).toBe("2026-12-28");
  });
});

describe("a reply that is somebody else's to read", () => {
  it("said to one of his agents it goes to that one, with the words it answers", async () => {
    const room = new FakeRoom();
    await open("on", { ...plain, room });
    await earlier([["user", "ask Alfred about the field permit", 240], ["jarvis", "The permit runs to June 30. Want me to renew it?", 200, { kind: "team", who: "Alfred" }], ["user", "add clean the garage", 30], ["jarvis", "Added: Clean the Garage", 30, { kind: "records" }]]);
    await reopen();
    await reply("The permit runs to June 30");
    fresh();
    await say("yes go ahead and do that");
    await wait(300);
    expect(room.his.at(-1)?.body).toContain("yes go ahead and do that");
    expect(room.his.at(-1)?.body).toContain("which Alfred said earlier in his chat");
    expect(room.his.at(-1)?.body).toContain("The permit runs to June 30");
    expect(writes()).toEqual([]);
    expect(asked()).toBe(0);
  });

  it("but what he only wants kept of it is kept here", async () => {
    const room = new FakeRoom();
    await open("on", { ...plain, room });
    await earlier([["user", "ask Alfred about the field permit", 240], ["jarvis", "Call the parks office about the permit", 200, { kind: "team", who: "Alfred" }], ["user", "what's late", 30], ["jarvis", "Nothing is late", 30, { kind: "records" }]]);
    await reopen();
    await reply("Call the parks office about the permit");
    const before = room.his.length;
    fresh();
    await say("add this to my tasks");
    expect(room.his.length).toBe(before);
    expect(writes().join()).toMatch(/^\+ task /);
  });

  it("said to an answer of the AI's, the AI is told which", async () => {
    await open("on", plain);
    script(answers("Three ideas: a clinic, a sponsor night, a raffle."));
    await say("give me fundraiser ideas for the team");
    script(answers("Two names: Wolves Night, Pack Night."));
    await say("what could we call it");
    script(answers("A sponsor night is a dinner where each sponsor gets a table."));
    await reply("Three ideas");
    await say("tell me more about the second one");
    const last = JSON.stringify(sent().at(-1)![0]);
    expect(last).toContain("Replying to your earlier message");
    expect(last).toContain("Three ideas: a clinic, a sponsor night, a raffle.");
    expect(thread()).toContain("A sponsor night is a dinner");
  });

  it("a card he left waiting is answered by a reply to it, and the newer one stands", async () => {
    await open("on", plain);
    await say("delete the milk task");
    await say("cancel dinner with Marco");
    const card = (await held(s.store!, "chat_message")).map((m) => ({ id: m.id, data: m.data as unknown as ChatMessageData })).find((m) => /delete this task/i.test(m.data.text))!;
    await act(async () => { replyTo(undefined, card); });
    await thumb();
    fresh();
    await say("yes");
    expect(writes()).toEqual(["- task Buy milk"]);
    expect(await startOf("Dinner with Marco")).toBeTruthy();
    expect(screen.getByText("Cancel Dinner with Marco?")).toBeInTheDocument();
  });
});
