// @vitest-environment jsdom
// THE MODEL'S OWN HANDS, IN THE REAL CONVERSATION (Dave, 26 December 2026, 5:45 PM, after the live chat told him "I don't have a way to add events
// directly, only tasks": "Things like this are just unacceptable these are basic functions of the app"). Clear lines never reach the model; the
// battery and the everyday lines hold those. This holds the rest: a sentence only the model can read, what it asks the app to do, and what he sees.
// Only the model is scripted. The dispatcher, the approval path, the records and the screen are the real ones.
import { describe, expect, it } from "vitest";
import { answers, asked, calls, NEVER, open, s, say, script, sent, tap, thread, thumb, wait, writes } from "./battery.test.kit";

const SUNDAY = "2026-12-27";
/** Dave's two events, said a way no rule of the app's reads. */
const HARD = "Picture this, elite squad runs tomorrow half past ten til half past twelve, straight into an hour with Ryan Lem";
const SQUAD: [string, Record<string, unknown>] = ["create_event", { title: "Elite Squad", date: SUNDAY, start: "10:30", end: "12:30" }];
const RYAN: [string, Record<string, unknown>] = ["create_event", { title: "Ryan Lem", date: SUNDAY, start: "12:30", end: "13:30" }];
const onSunday = async () => (await s.schedule.eventsOn(SUNDAY)).filter((e) => /elite|ryan/i.test(e.data.title)).map((e) => `${e.data.title} ${e.data.start} ${e.data.end}`).sort();

describe("two events in one sentence, read by the model", () => {
  it("both are on his calendar at once, with one way to take them both back and no question", async () => {
    await open("on", { seed: { plain: true } });
    script(calls(SQUAD, RYAN), answers("Elite Squad and Ryan Lem are both on Sunday."));
    const said = await say(HARD);
    expect(asked()).toBeGreaterThan(0);
    expect(await onSunday()).toEqual(["Elite Squad 10:30 12:30", "Ryan Lem 12:30 13:30"]);
    expect(said).toMatch(/Saved: Elite Squad .*Sun, Dec 27, 10:30 AM to 12:30 PM/);
    expect(said).toMatch(/Saved: Ryan Lem .*Sun, Dec 27, 12:30 PM to 1:30 PM/);
    expect(said).toMatch(/Undo All 2/);
    expect(said).not.toMatch(/Approve|Not Now|\?/);
    expect(said).not.toMatch(NEVER);
    // And they come back off together.
    await tap("Undo All 2"); await wait(200);
    expect(await onSunday()).toEqual([]);
  });

  it("the model was handed the whole menu, the conversation and the clock, and told what came of each call", async () => {
    await open("on", { seed: { plain: true } });
    script(calls(SQUAD, RYAN), answers("Both are on Sunday."));
    await say(HARD);
    const [first, system, opts] = sent()[0]!;
    expect(first.at(-1)).toMatchObject({ role: "user" });
    expect(JSON.stringify(first.at(-1))).toContain("elite squad runs tomorrow");
    expect(opts.tools).toEqual(expect.arrayContaining(["create_event", "update_event", "create_task", "create_reminder", "hand_off", "search_conversation"]));
    expect(JSON.stringify(system)).toMatch(/December 26, 2026/);
    const results = (sent()[1]![0].at(-1)!.content as { type: string; content: string; is_error?: boolean }[]).filter((b) => b.type === "tool_result");
    expect(results).toHaveLength(2);
    for (const r of results) expect(JSON.parse(r.content)).toMatchObject({ ok: true, status: "done" });
  });

  it("one of the two that cannot be made leaves the other standing, and the model is told which", async () => {
    await open("on", { seed: { plain: true } });
    script(calls(SQUAD, ["create_event", { title: "Ryan Lem", date: "2026-02-31", start: "12:30", end: "13:30" }]), answers("Elite Squad is on Sunday. I could not read the day for Ryan Lem."));
    await say(HARD);
    expect(await onSunday()).toEqual(["Elite Squad 10:30 12:30"]);
    const results = (sent()[1]![0].at(-1)!.content as { is_error?: boolean }[]);
    expect(results.map((r) => !!r.is_error)).toEqual([false, true]);
  });

  it("an event he never said is the model's idea, and that one waits for his tap", async () => {
    await open("on", { seed: { plain: true } });
    script(calls(SQUAD, ["create_event", { title: "Stretch and Recovery", date: SUNDAY, start: "14:00", end: "14:30" }]), answers("Elite Squad is on Sunday. Stretching after is on a card."));
    await say(HARD);
    expect((await s.schedule.eventsOn(SUNDAY)).map((e) => e.data.title)).toEqual(expect.arrayContaining(["Elite Squad"]));
    expect((await s.schedule.eventsOn(SUNDAY)).map((e) => e.data.title)).not.toContain("Stretch and Recovery");
    expect(thread()).toMatch(/Stretch and Recovery/);
    await thumb(); await tap("Approve"); await wait(150);
    expect((await s.schedule.eventsOn(SUNDAY)).map((e) => e.data.title)).toContain("Stretch and Recovery");
  });

  it("an account set to Ask Me gets both on cards, and nothing is written before a tap", async () => {
    await open("on", { seed: { plain: true }, power: { eventAdd: "ask", eventMove: "ask" } });
    script(calls(SQUAD, RYAN), answers("Both are on cards for you."));
    await say(HARD);
    expect(await onSunday()).toEqual([]);
    expect(thread()).toMatch(/Elite Squad/); expect(thread()).toMatch(/Ryan Lem/); expect(thread()).toMatch(/Approve/);
  });
});

describe("the answer that started this", () => {
  const REFUSAL = "I don't have a way to add events directly, only tasks. I can save these as tasks if you want reminders. Want me to do that?";
  it("is never shown: the model is told it has the tool, and the events are made", async () => {
    await open("on", { seed: { plain: true } });
    script(answers(REFUSAL), calls(SQUAD, RYAN), answers("Both are on Sunday."));
    const said = await say(HARD);
    expect(await onSunday()).toEqual(["Elite Squad 10:30 12:30", "Ryan Lem 12:30 13:30"]);
    expect(said).not.toMatch(/don't have a way|only tasks|Want me to/);
    expect(thread()).not.toMatch(/don't have a way|only tasks|Want me to/);
  });

  it("said twice, it still does not reach him: the line is kept and goes on, and nothing is made up", async () => {
    await open("on", { seed: { plain: true } });
    script(answers(REFUSAL), answers(REFUSAL));
    await say(HARD);
    expect(await onSunday()).toEqual([]);
    expect(thread()).not.toMatch(/don't have a way|only tasks|Want me to/);
    expect(thread()).toMatch(/Holding this|your team/i);
    expect(writes()).toEqual([]);
  });

  it("a claim with nothing behind it is not believed: no event, and he is not told there is one", async () => {
    await open("on", { seed: { plain: true } });
    script(answers("Done! I added Elite Squad and Ryan Lem to Sunday."), answers("I added both of them."));
    await say(HARD);
    expect(await onSunday()).toEqual([]);
    expect(thread()).not.toMatch(/I added/);
  });
});
