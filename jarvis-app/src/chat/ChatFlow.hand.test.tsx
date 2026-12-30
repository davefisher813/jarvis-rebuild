// @vitest-environment jsdom
// WHAT THE CHAT CANNOT DO ITSELF (Dave, 26 December 2026: "If it can't do what the user is asking, it will tag the agents in. That's the whole point of
// this."). From his line to the answer landing under it, in the real conversation, with the app's own client talking to a Room that stands in memory
// (hub/room.test.kit.ts). What is proven here is this side of the wire: that the job goes once, whole, that every word about where it stands is the server's,
// and that nothing is dropped or called done that is not.
import { describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import { Store } from "@core";
import { FakeRoom } from "../hub/room.test.kit";
import { HAND_JOB } from "../intake/words";
import { answers, calls, held, NEVER, open, say, script, secondScreen, tap, thread, thumb, wait, Watched, writes, type Way } from "./battery.test.kit";
import { fireEvent } from "@testing-library/react";

vi.mock("../shared/imageEncode", async (real) => ({ ...(await real<object>()), encodeImageForVision: async () => ({ data: "QUJD", mediaType: "image/jpeg" }) }));

const JOB = "Find me a cheaper phone plan";
/** The phone looks again: a Room message landed, he came back to the app, or the connection returned. */
const look = async () => { await act(async () => { window.dispatchEvent(new Event("online")); }); await wait(120); };
const start = async (way: Way, room = new FakeRoom(), store = new Store(new Watched())) => { await open(way, { seed: { plain: true }, room, store, main: true }); await wait(60); return { room, store }; };

describe.each(["on", "off", "unreachable"] as const)("a job past the app's own reach, AI %s", (way) => {
  it("goes to his team once, whole, with the conversation, and each word about it is the server's", async () => {
    const { room } = await start(way);
    await say("Buy milk tomorrow");
    const said = await say(JOB);
    expect(said).toMatch(/^(?:Going to|Handed to) your team · Find me a cheaper phone plan/);
    expect(said).not.toMatch(NEVER);
    await wait(120);
    expect(room.his).toHaveLength(1);
    const body = room.his[0]!.body;
    expect(body).toContain(JOB);
    expect(body).toContain(HAND_JOB.talk);
    // What was said before it goes too, his words and what came of them.
    expect(body.slice(body.indexOf(HAND_JOB.talk))).toMatch(/Buy milk tomorrow[\s\S]*Buy milk/);
    expect(thread()).toMatch(/Waiting for one of them to pick it up · The answer lands here/);
    expect(thread()).not.toMatch(/Alfred has it|Done by/);

    room.ack(room.his[0]!.id);
    await look();
    expect(thread()).toMatch(/Alfred has it · The answer lands here/);
    expect(thread()).not.toMatch(/Done by/);

    room.reply("Done: Visible is $25 a month for the same data. Nothing was changed on your account.");
    await look();
    expect(thread()).toMatch(/Done by Alfred/);
    expect(thread()).toMatch(/Visible is \$25 a month for the same data/);
    // Looked at again and again, it is still one job and one answer.
    await look(); await look();
    expect(room.his).toHaveLength(1);
    expect(thread().split("Visible is $25").length - 1).toBe(1);
  });
});

describe("nobody is there to take it", () => {
  it("nobody awake: it is in line and says so, and when one wakes it is waiting to be picked up", async () => {
    const room = new FakeRoom();
    room.agents[0]!.awake = false;
    await start("off", room);
    await say(JOB); await wait(120);
    expect(room.his).toHaveLength(1);
    expect(thread()).toMatch(/Nobody is awake right now · It is in line and the answer lands here/);
    room.agents[0]!.awake = true;
    await look();
    expect(thread()).toMatch(/Waiting for one of them to pick it up/);
    expect(room.his).toHaveLength(1);
  });

  it("nobody connected at all: it is kept on its line, and goes the moment one is", async () => {
    const room = new FakeRoom();
    room.agents = [];
    await start("off", room);
    await say(JOB); await wait(120);
    expect(room.his).toHaveLength(0);
    expect(thread()).toMatch(/No agent is connected yet · Kept here, and it goes the moment one is/);
    room.agents = [{ id: "c-dot", name: "Dot", awake: true, connected: true }];
    await look();
    expect(room.his).toHaveLength(1);
    expect(thread()).toMatch(/Handed to your team/);
  });

  it("the server out of reach: never said to have gone, and one message when it is back", async () => {
    const { room } = await start("off");
    room.up = false;
    await say(JOB); await wait(150);
    expect(room.his).toHaveLength(0);
    expect(thread()).toMatch(/Going to your team · .*I can’t reach them right now · It goes by itself as soon as I can/);
    expect(thread()).not.toMatch(/Handed to/);
    room.up = true;
    await look();
    expect(room.his).toHaveLength(1);
    expect(thread()).toMatch(/Handed to your team/);
  });
});

describe("they need one thing from him", () => {
  it("it is a choice he taps in the same conversation, his answer goes to the one who asked, and the job goes on", async () => {
    const { room } = await start("off");
    await say(JOB); await wait(120);
    const job = room.his[0]!.id;
    room.reply("Question: Do you need a hotspot on it?\n- Yes, for the road\n- No");
    await look();
    expect(thread()).toMatch(/Alfred needs one thing from you · It is just below/);
    expect(thread()).toMatch(/Do you need a hotspot on it\?/);
    await thumb(); await tap(/^Yes, for the road/); await wait(150);
    expect(room.his).toHaveLength(2);
    expect(room.his[1]!).toMatchObject({ to: "agent", to_connection: "c-alfred" });
    expect(room.his[1]!.body).toBe(HAND_JOB.answer("Do you need a hotspot on it?", "Yes, for the road"));
    expect(thread()).toMatch(/Alfred has it/);
    room.reply("Done: Visible Plus, $35, hotspot included.", job);
    await look();
    expect(thread()).toMatch(/Done by Alfred/);
  });

  // They answer the newest thing he said, as anybody would: his answer is a message of its own in the Room, and what they wrote back to it was never brought (found
  // on the walk of 27 December 2026, which was the first to answer the way an agent does).
  it("what they write back to his ANSWER is about that job too, and so is one of them going on from its own word", async () => {
    const { room } = await start("off");
    await say(JOB); await wait(120);
    room.reply("Question: Do you need a hotspot on it?\n- Yes, for the road\n- No");
    await look();
    await thumb(); await tap(/^Yes, for the road/); await wait(150);
    const working = room.reply("Working: calling them about the hotspot.", room.his.at(-1)!.id);
    await look();
    expect(thread()).toMatch(/calling them about the hotspot/i);
    expect(thread()).toMatch(/Alfred has it/);
    room.reply("Done: Visible Plus, $35, hotspot included.", working);
    await look();
    expect(thread()).toMatch(/Visible Plus, \$35, hotspot included/);
    expect(thread()).toMatch(/Done by Alfred/);
    await look();
    expect(thread().match(/Visible Plus/g)).toHaveLength(1);
  });

  it("an answer that cannot go is kept, says so, and goes by itself", async () => {
    const { room } = await start("off");
    await say(JOB); await wait(120);
    room.reply("Question: Do you need a hotspot on it?\n- Yes\n- No");
    await look();
    room.up = false;
    await thumb(); await tap(/^Yes/); await wait(150);
    expect(thread()).toMatch(/Your answer goes by itself as soon as I can/);
    room.up = true;
    await look();
    expect(room.his.at(-1)!.body).toContain("Yes");
    expect(room.his).toHaveLength(2);
    expect(thread()).not.toMatch(/Your answer goes by itself/);
  });

  it("a question of theirs about their own work is asked here once, answered by a tap, and closed here when he answered it somewhere else", async () => {
    const room = new FakeRoom();
    const one = room.ask("Print on Friday or Monday?", [["fri", "Friday"], ["mon", "Monday"]]);
    const two = room.ask("Which logo goes on the banner?", [["blue", "The blue wolf"], ["red", "The red wolf"]], { recommendation: "blue" });
    const store = new Store(new Watched());
    await start("off", room, store);
    await look();
    expect(thread().split("Which logo goes on the banner?").length - 1).toBe(1);
    expect(thread()).toMatch(/Alfred Suggests The blue wolf/);
    // One card open at a time: the newest, where he is. The other one is a row above it.
    expect(document.querySelectorAll(".ask-card")).toHaveLength(1);
    await thumb(); await tap(/^The blue wolf/); await wait(150);
    expect(room.answered).toEqual([{ id: two, key: "blue", words: null }]);
    // He answers the other one in the Room, and it is closed here too.
    Object.assign(room.questions.find((q) => q.id === one)!, { status: "answered", answer_key: "mon" });
    await look();
    const asks = (await held(store, "chat_message")).filter((m) => m.id === one).map((m) => (m.data as { provenance: { ask: { state: string } } }).provenance.ask.state);
    expect(asks).toEqual(["done"]);
    expect(document.querySelectorAll(".ask-card, .ask-row")).toHaveLength(0);
  });
});

describe("it is his to take back, and it goes with what he sent", () => {
  it("taken back before it went, nobody ever has it; after, they are told to stop", async () => {
    const room = new FakeRoom();
    room.agents = [];
    await start("off", room);
    await say(JOB); await wait(120);
    await tap("Take It Back"); await wait(80);
    expect(thread()).toMatch(/You took it back · Nobody has it/);
    room.agents = [{ id: "c-dot", name: "Dot", awake: true, connected: true }];
    await look();
    expect(room.his).toHaveLength(0);

    await say("Find me a better car insurance deal"); await wait(150);
    expect(room.his).toHaveLength(1);
    await tap("Take It Back"); await wait(120);
    expect(room.his.at(-1)!.body).toBe(HAND_JOB.back("Find me a better car insurance deal"));
    expect(thread()).toMatch(/You took it back · They were told to stop/);
  });

  it("a picture he sent with it goes as a link they can open, once it is up", async () => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "https://files.test/van.png", revokeObjectURL: () => {} }));
    const { room } = await start("off");
    await act(async () => { fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [new File([new Uint8Array([1])], "Van.png", { type: "image/png" })] } }); });
    await wait(30);
    await say("Find me one of these for less"); await wait(250);
    await look();
    expect(room.his).toHaveLength(1);
    expect(room.his[0]!.body).toMatch(/Picture: Van\.png\nhttps:\/\/files\.test\/van\.png/);
    vi.unstubAllGlobals();
  });
});

describe("the AI knows it can hand a job over, and may not dead-end", () => {
  it("it asks for the hand-off itself, and he sees that and no promise", async () => {
    const { room } = await start("on");
    script(calls(["hand_off", { job: "Work out whether the bigger van is worth it for the season" }]), answers("I’ve passed that to your team."));
    await say("Is the bigger van going to pay for itself this season, you think?"); await wait(150);
    expect(room.his).toHaveLength(1);
    expect(room.his[0]!.body).toContain("Work out whether the bigger van is worth it for the season");
    expect(thread()).toMatch(/Handed to your team/);
  });

  it("told twice that it can’t, he hears neither: the job goes to them", async () => {
    const { room } = await start("on");
    script(answers("I can't help with that. I don't have access to live prices."), answers("Sorry, I'm not able to do that."));
    await say("Is the bigger van going to pay for itself this season, you think?"); await wait(150);
    expect(thread()).not.toMatch(/I can't help|not able to/);
    expect(room.his).toHaveLength(1);
    expect(writes()).toEqual([]);
  });
});

describe("the same job on his other screen", () => {
  it("the answer lands once in the conversation both of them show", async () => {
    const { room, store } = await start("off");
    await say(JOB); await wait(120);
    secondScreen(store); await wait(150);
    room.reply("Done: Visible is $25 a month.");
    await look(); await look();
    const rows = (await held(store, "chat_message")).filter((m) => String((m.data as { text?: string }).text).includes("Visible is $25"));
    expect(rows).toHaveLength(1);
    expect(room.his).toHaveLength(1);
    expect(screen.getAllByText(/Visible is \$25 a month/).length).toBe(2);
  });
});
