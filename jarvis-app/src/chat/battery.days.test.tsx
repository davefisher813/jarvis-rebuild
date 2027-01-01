// @vitest-environment jsdom
// A DAY IT CAN'T READ IS NEVER SAVED AS ANOTHER DAY (30 December 2026, Duet's stress test). "Dinner with Kim New Year's Day at 6pm", said December 29, was
// saved for December 30, and the receipt said Saved. The readers are proven in paste/noDay.test.ts; this is the conversation, and what is in the records.
// The clock is the bench's own evening, Saturday December 26 2026.
import { describe, expect, it } from "vitest";
import { at, open, s, say, tap, thumb, writes, WAYS } from "./battery.test.kit";

const events = async () => (await s.schedule.listEvents()).map((e) => `${e.data.title} ${e.data.date} ${e.data.start}`);

describe("a named day is its own day", () => {
  for (const way of WAYS) it(`New Year's Day, the AI ${way}`, async () => {
    await open(way, { seed: false });
    expect(await say("dinner with Kim New Year's Day at 6pm")).toContain("Saved: Dinner with Kim");
    expect(await events()).toEqual(["Dinner with Kim 2027-01-01 18:00"]);
  }, 30_000);
  it("the first Monday in February, 5 January and the day after Christmas", async () => {
    await open("off", { seed: false });
    await say("haircut the first Monday in February at 11am");
    await say("dentist 5 January at 3pm");
    expect((await events()).sort()).toEqual(["Dentist 2027-01-05 15:00", "Haircut 2027-02-01 11:00"]);
  }, 30_000);
});

describe("a day with no date is asked for, and nothing is saved until he says", () => {
  for (const way of WAYS) it.each(["dentist February 29 at 3pm", "dentist next month at 3pm", "dentist in June at 3pm"])(`%s, the AI ${way}`, async (line) => {
    await open(way, { seed: false });
    expect(await say(line)).toContain("What Day?");
    expect(writes()).toEqual([]);
  }, 30_000);
  it("his answer finishes his own sentence", async () => {
    await open("off", { seed: false });
    expect(await say("dentist February 29 at 3pm")).toContain("There Is No February 29 in 2027");
    await say("February 26");
    expect(await events()).toEqual(["Dentist 2027-02-26 15:00"]);
  }, 30_000);
  it("a date just gone is two days, and the one he taps is the one", async () => {
    await open("off", { seed: false });
    expect(await say("dentist December 20 at 3pm")).toContain("Which Day?");
    expect(writes()).toEqual([]);
    await thumb();
    await tap(/December 20, 2027/);
    expect(await events()).toEqual(["Dentist 2027-12-20 15:00"]);
  }, 30_000);
  it("what has happened is not put on tomorrow", async () => {
    await open("off", { seed: false });
    await say("I had lunch with Kim yesterday at noon");
    await say("the game last Friday at 7pm was a good one");
    expect(writes()).toEqual([]);
  }, 30_000);
});

it("asked before midnight and answered after, it is the day he meant", async () => {
  await open("off", { seed: false, when: "2026-12-26T23:58:00" });
  expect(await say("lunch with Kim tomorrow")).toContain("What Time?");
  // Four minutes: a question five minutes old is not answered by a bare line (CARD_MS), so 12:03 would stand on the edge of that.
  at("2026-12-27T00:02:00");
  await say("1pm");
  expect(await events()).toEqual(["Lunch with Kim 2026-12-27 13:00"]);
}, 30_000);
