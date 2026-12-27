// @vitest-environment jsdom
// THE BATTERY, FOR SEVERAL REMINDERS AT ONCE (Dave, 24 December 2026: "I have a bunch of reminders I need to clear out"; through Alfred, two days later: his
// assistants go through "reminders, and idle or due items" on the way in). What he asks for in his own words and what they flag are the same ones, by one rule
// (tasks/reminders.ts, dayGoneBy). He has six: three from days that went by and were never marked, one he missed this morning, one for tonight, one turned off.
// Each line goes through the real conversation three times: the AI on, off, and out of reach. Marking and turning off are at once with an Undo. Deleting asks.
import { describe, expect, it } from "vitest";
import { room, talk, told, WAYS, type Step } from "./agentRoom.test.kit";
import { asked, fresh, s, tap, thread, writes } from "./battery.test.kit";

const ROWS = "Call Mom Sat, Dec 12 Pay the Ref Mon, Dec 14 Book the Bus Wed, Dec 16", SAY = "Say “mark them done” or “delete them”";
const OLD = new RegExp(`^3 Old Reminders ${SAY} ${ROWS} All Tasks$`), ALL = new RegExp(`^6 Reminders ${ROWS} Take Vitamins Every Day, 8:00 AM Stretch Every Day, 9:00 PM Water the Plants Off All Tasks$`);
const DELETE3 = /^Delete 3 Reminders\? Call Mom Pay the Ref Book the Bus Delete 3 Reminders Not Now$/, DELETE6 = /^Delete 6 Reminders\? Call Mom Pay the Ref Book the Bus Take Vitamins Stretch 1 More Delete 6 Reminders Not Now$/;
const MESS = /^You Have 6 Reminders 3 Are Old · Their Days Went By Nothing Is Deleted Yet Show 1 More Delete the 3 Old Ones Mark the 3 Old Ones Done Delete All 6 Something Else Not Now$/;
const GO = /^You Have 3 Old Reminders Call Mom · Sat, Dec 12 Pay the Ref · Mon, Dec 14 Book the Bus · Wed, Dec 16 Mark Them Done Delete Them Something Else Not Now$/;
const THREE = ["~ task Call Mom", "~ task Pay the Ref", "~ task Book the Bus"], TWO = ["~ task Take Vitamins", "~ task Stretch"], card = { card: true } as const;

const lines = (...rows: [says: RegExp, does: Step[2], ...lines: string[]][]) => { for (const [says, does, ...said] of rows) for (const line of said) for (const way of WAYS) it(`"${line}", the AI ${way}`, async () => { await talk(way, [[line, says, does]], { raise: false }); }); };
const talks = (...all: [name: string, ...steps: Step[]][]) => { for (const [name, ...steps] of all) for (const way of WAYS) it(`${name}, the AI ${way}`, async () => { await talk(way, steps, { raise: false }); }); };

describe("what there is, each with the day or the hour that makes it one", () => lines(
  [OLD, {}, "what reminders did I never do", "show me my old reminders", "any old reminders?", "how many old reminders do I have"],
  [/^1 Missed Reminder · Today Say “mark it done” or “delete it” Take Vitamins Today, 8:00 AM$/, {}, "what reminders did I miss today"],
  [new RegExp(`^4 Missed Reminders ${SAY} ${ROWS} Take Vitamins Today, 8:00 AM All Tasks$`), {}, "did I miss any reminders"],
  [/^1 Reminder Turned Off Say “turn it back on” or “delete it” Water the Plants Every Day, 10:00 AM$/, {}, "which reminders are off"],
  [/^Every Reminder Has a Time$/, {}, "show me my reminders with no time"],
  [ALL, {}, "show me my reminders", "how many reminders do I have"],
  [/^Tomorrow · 2 Reminders Take Vitamins 8:00 AM Stretch 9:00 PM All Tasks$/, {}, "what reminders do I have tomorrow"],
));

describe("said as done, off or skipped: at once, with one receipt that names them", () => lines(
  [/^Done: 3 Reminders Call Mom Pay the Ref Book the Bus Undo/, { writes: THREE }, "mark my old reminders done"],
  [/^Done: 2 Reminders Take Vitamins Stretch Undo/, { writes: TWO }, "I did all my reminders today"],
  [/^Done: 5 Reminders Call Mom Pay the Ref Book the Bus Take Vitamins Stretch Undo/, { writes: [...THREE, ...TWO] }, "mark all my reminders done"],
  [/^Turned Off: 5 Reminders Call Mom Pay the Ref Book the Bus Take Vitamins Stretch Done Undo/, { writes: [...THREE, ...TWO] }, "turn off all my reminders"],
  [/^Water the Plants · Reminder On Done Undo Open Task$/, { writes: ["~ task Water the Plants"] }, "turn my reminders back on"],
  [/^Skipped Sun, Dec 27: 2 Reminders Take Vitamins Stretch Done Undo/, { writes: TWO }, "clear my reminders for tomorrow"],
  [/^Skipped Sat, Dec 26: 2 Reminders Take Vitamins Stretch Done Undo/, { writes: TWO }, "skip my reminders today"],
));

describe("deleting is a card with their names on it, and nothing is gone before his tap", () => lines(
  [DELETE3, card, "clear out my old reminders", "delete my old reminders", "delete all my old reminders", "I need to clear out a bunch of old reminders"],
  [DELETE6, card, "delete all my reminders", "empty my reminders list"],
  [/^Delete This Reminder\? Call Mom Sat, Dec 12, 9:00 AM Delete Reminder Not Now$/, card, "delete the call mom reminder"],
  // The one he missed this morning rings again tomorrow: it is let go for today and never thrown away.
  [/^1 of 2 Done Take Vitamins · Skipped Sat, Dec 26 Delete 3 Reminders\? Call Mom Pay the Ref Book the Bus Delete 3 Reminders Not Now$/, { ...card, writes: ["~ task Take Vitamins"] }, "clear out my missed reminders"],
));

describe("he did not say which: what there is, and a tap for each way", () => lines(
  [MESS, card, "I have a bunch of reminders I need to clear out", "clear my reminders", "my reminders are a mess"],
  [GO, card, "go through my old reminders", "I have old reminders"],
));

describe("what he says next is about those ones", () => {
  talks(
    ["never did them, marks them done, and takes it back", ["what reminders did I never do", OLD], ["mark them done", /^Done: 3 Reminders Call Mom Pay the Ref Book the Bus Undo/, { writes: THREE }], ["undo", /^$/, { writes: THREE }], ["what reminders did I never do", OLD]],
    ["never did them, and wants them gone", ["what reminders did I never do", OLD], ["delete them", DELETE3, card]],
    ["the second of them, and only that one", ["show me my old reminders", OLD], ["delete the second one", /^Delete This Reminder\? Pay the Ref/, card]],
    ["the first of them is done", ["show me my old reminders", OLD], ["mark the first one done", /^Done: Call Mom/, { writes: ["~ task Call Mom"] }]],
    ["the one that is off comes back on", ["which reminders are off", /^1 Reminder Turned Off/], ["turn it back on", /^Water the Plants · Reminder On/, { writes: ["~ task Water the Plants"] }]],
    ["the card answered in words: the old ones", ["I have a bunch of reminders I need to clear out", MESS, card], ["the old ones", DELETE3, card]],
    ["the card answered in words: every one", ["I have a bunch of reminders I need to clear out", MESS, card], ["all of them", DELETE6, card]],
  );
});

describe("a tap on the card is the whole of it, and so is saying it: the card turns into its own receipt where it stands", () => {
  for (const way of WAYS) it(`"mark them done", said to the card, the AI ${way}`, async () => {
    await talk(way, [["I have a bunch of reminders I need to clear out", MESS, card], ["mark them done", /^$/, { writes: THREE }]], { raise: false });
    expect(thread()).toMatch(/Done: 3 Reminders.*Call Mom.*Pay the Ref.*Book the Bus.*Undo/);
    expect(thread()).not.toContain("You Have 6 Reminders");
  });
  for (const way of WAYS) it(`Mark the 3 Old Ones Done, the AI ${way}`, async () => {
    await room(way, { raise: false });
    await told("I have a bunch of reminders I need to clear out");
    await tap("Show 1 More");
    fresh();
    await tap("Mark the 3 Old Ones Done");
    expect(writes()).toEqual(THREE);
    expect((await s.tasks.listTasks()).filter((t) => t.data.reminder?.lastDone).map((t) => t.data.text).sort()).toEqual(["Book the Bus", "Call Mom", "Pay the Ref"]);
    expect(asked()).toBe(0);
  });
});
