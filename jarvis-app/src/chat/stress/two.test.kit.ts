// TWO THINGS IN ONE BREATH, AND TALK AROUND THE ONE THAT MATTERS (31 December 2026). Written with the right answer first. Every name is made up.
import type { Exp, Scn } from "./run.test.kit";
const ways: Scn["ways"] = ["off", "unreachable"];
const TOM = "2026-12-27", MON = "2026-12-28", TUE = "2026-12-29", WED = "2026-12-30", FRI = "2027-01-01";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start: string): Exp => ["event", name, { date, start }];
const rows = (id: string, g: string, seed: Scn["seed"], all: [string | string[], Partial<Scn>][]): Scn[] => all.map(([line, x], i) => { const turns = typeof line === "string" ? [line] : line; return { id: `${id}${String(i + 1).padStart(2, "0")}`, g, t: turns.join(" >> "), ways, seed, turns, ...x }; });
const CONES = task(/^buy cones$/i), PRINT = task(/^call the printer$/i), KIM = /Session with Kim/i;
const noNew = { add: [] as Exp[], change: [] as Exp[] };
export const TWO: Scn[] = [
  // He asks, and gives it something to do.
  ...rows("VA", "A question and a job", "plain", [
    ["what do I have tomorrow, and add buy cones", { add: [CONES], says: KIM }],
    ["what do I have tomorrow and add buy cones to my list", { add: [CONES], says: KIM }],
    ["what's tomorrow look like and add buy cones", { add: [CONES], says: KIM }],
    ["what's on tomorrow, also add call the printer", { add: [PRINT], says: KIM }],
    ["what do I have tomorrow? and remind me to buy cones at 9am", { add: [["task", /buy cones/i, { reminder: { time: "09:00", startDate: TOM } }]], says: KIM }],
    ["what do I have tomorrow, then add dentist tuesday at 3pm", { add: [ev(/^dentist$/i, TUE, "15:00")], says: KIM }],
    ["add buy cones and what do I have tomorrow", { add: [CONES], says: KIM }],
    ["add buy cones, what do I have tomorrow", { add: [CONES], says: KIM }],
    ["what do I have tomorrow, and put call the printer on my list", { add: [PRINT], says: KIM }],
    ["what do I have tomorrow and also remind me to call the printer", { add: [["task", /call the printer/i, {}]], says: KIM }],
    ["do I have anything tomorrow, and add buy cones", { add: [CONES], says: KIM }],
    ["show me tomorrow and add buy cones", { add: [CONES], says: KIM }],
  ]),
  // One question, however many things it asks about.
  ...rows("VB", "One question", "plain", [
    ["what do I need to buy and pick up", noNew], ["what should I pack and bring", noNew], ["who do I need to call and text", noNew], ["what do I have to add and fix", noNew], ["should I call Kim and add her to the list", noNew], ["when can I call the printer and order jerseys", noNew], ["how do I add a note and put it in a project", noNew], ["did I add buy cones and call the printer", noNew],
  ]),
  // The one thing that matters, with talk around it.
  ...rows("VC", "Talk around it", "none", [
    ["man what a day, anyway the thing I can't forget is to send the insurance form monday", { add: [["task", /^send the insurance form$/i, { due: MON }]] }],
    ["long day. the one thing I need to do tomorrow is call the printer", { add: [["task", /^call the printer$/i, { due: TOM }]] }],
    ["the main thing I have to do is call the printer", { add: [PRINT] }],
    ["the only thing I need to remember is to buy cones", { add: [CONES] }],
    ["anyway I need to call the printer monday", { add: [["task", /^call the printer$/i, { due: MON }]] }],
    ["ugh what a week, I have to call the printer", { add: [PRINT] }],
    ["ok so basically I need to buy cones", { add: [CONES] }],
    ["one thing I can't forget, call the printer", { add: [PRINT] }],
    ["what I need to do is call the printer", { add: [PRINT] }],
    ["what I really need to do tomorrow is buy cones", { add: [["task", /^buy cones$/i, { due: TOM }]] }],
    ["I'm wiped but I need to call the printer monday", { add: [["task", /^call the printer$/i, { due: MON }]] }],
    ["before I forget, buy cones", { add: [CONES] }],
    ["the thing I keep forgetting is to call the printer", { add: [PRINT] }],
    ["biggest thing for monday is call the printer", { add: [["task", /^call the printer$/i, { due: MON }]] }],
    ["man I almost forgot, I need to buy cones", { add: [CONES] }],
    ["crazy day, don't let me forget to buy cones", { add: [CONES] }],
  ]),
  // What somebody else is doing is said, and only his is his.
  ...rows("VD", "Somebody else's job", "plain", [
    ["Marco is buying the cones, I need to call the printer", { add: [PRINT] }],
    ["Kim is bringing snacks and I have to buy cones", { add: [CONES] }],
    ["Marco's handling the jerseys, I need to call the printer", { add: [PRINT] }],
    ["Kim will do the roster, I need to call the printer", { add: [PRINT] }],
    ["Marco is getting the cones so I need to call the printer", { add: [PRINT] }],
    ["I need to call the printer, Marco is buying the cones", { add: [PRINT] }],
    ["Marco has the cones, I just need to call the printer", { add: [PRINT] }],
    ["Kim is taking care of the bus, remind me to call the printer tomorrow at 9am", { add: [["task", /call the printer/i, { reminder: { time: "09:00", startDate: TOM } }]] }],
    ["Marco's going to buy the cones and I'll call the printer", { add: [PRINT] }],
    ["Marco is buying the cones", { add: [], change: [] }],
  ]),
  // The day after the one just said.
  ...rows("VE", "The day after", "none", [
    ["Monday lift at 9am, film at 11am, and the day after send the clips", { add: [ev(/^lift$/i, MON, "09:00"), ev(/^film$/i, MON, "11:00"), ["task", /^send the clips$/i, { due: TUE }]] }],
    ["dentist monday at 3pm and the day after call the printer", { add: [ev(/^dentist$/i, MON, "15:00"), ["task", /^call the printer$/i, { due: TUE }]] }],
    ["dentist tuesday at 3pm and the next day haircut at 11am", { add: [ev(/^dentist$/i, TUE, "15:00"), ev(/^haircut$/i, WED, "11:00")] }],
    ["dentist tuesday at 3pm, then the day before call the printer", { add: [ev(/^dentist$/i, TUE, "15:00"), ["task", /^call the printer$/i, { due: MON }]] }],
    ["dentist tuesday at 3pm and the following day buy cones", { add: [ev(/^dentist$/i, TUE, "15:00"), ["task", /^buy cones$/i, { due: WED }]] }],
    ["call the printer monday and buy cones the day after", { add: [["task", /^call the printer$/i, { due: MON }], ["task", /^buy cones$/i, { due: TUE }]] }],
    ["lift monday at 9am and film the day after at 11am", { add: [ev(/^lift$/i, MON, "09:00"), ev(/^film$/i, TUE, "11:00")] }],
    ["the day after tomorrow dentist at 3pm", { add: [ev(/^dentist$/i, MON, "15:00")] }],
    ["buy cones the day before new year's day", { add: [["task", /buy cones/i, { due: "2026-12-31" }]], ask: true }],
  ]),
  // More for a note he just made or named.
  ...rows("VF", "More for a note", "none", [
    [["note: ideas for camp food", "add pizza friday to that note", "and salad"], { add: [["note", /camp food/i, { blocks: /pizza[\s\S]*salad/i }]] }],
    [["note: ideas for camp food", "add pizza to that note"], { add: [["note", /camp food/i, { blocks: /pizza/i }]] }],
    [["note: ideas for camp food", "add pizza to it"], { add: [["note", /camp food/i, { blocks: /pizza/i }]] }],
    [["note: ideas for camp food", "add pizza and salad to the note"], { add: [["note", /camp food/i, { blocks: /pizza[\s\S]*salad/i }]] }],
    [["note: ideas for camp food", "add to that: pizza"], { add: [["note", /camp food/i, { blocks: /pizza/i }]] }],
    [["note: ideas for camp food", "put pizza in that note too"], { add: [["note", /camp food/i, { blocks: /pizza/i }]] }],
    [["note: ideas for camp food", "add pizza to my camp food note"], { add: [["note", /camp food/i, { blocks: /pizza/i }]] }],
    [["note: ideas for camp food", "add pizza to that note", "add salad too"], { add: [["note", /camp food/i, { blocks: /pizza[\s\S]*salad/i }]] }],
    [["note: ideas for camp food", "add pizza to that note", "also salad"], { add: [["note", /camp food/i, { blocks: /pizza[\s\S]*salad/i }]] }],
    [["note: ideas for camp food", "add buy cones"], { add: [["note", /camp food/i, {}], CONES] }],
    [["note: ideas for camp food", "add pizza to that note", "add buy cones to my list"], { add: [["note", /camp food/i, { blocks: /pizza/i }], CONES] }],
  ]),
  // It ends after midnight.
  ...rows("VG", "Past midnight", "none", [
    ["game friday 10pm to 1am", { add: [ev(/^game$/i, FRI, "22:00")], says: /1:00 AM/ }],
    ["party friday from 9pm to midnight", { add: [ev(/^party$/i, FRI, "21:00")], says: /12:00 AM/ }],
    ["shift tuesday 11pm-2am", { add: [ev(/^shift$/i, TUE, "23:00")], says: /2:00 AM/ }],
  ]),
  // Said twice.
  ...rows("VH", "The same expense twice", "none", [
    [["spent 42 on gas", "spent 42 on gas"], { add: [["money_tx", /gas/i, { amountCents: 4200 }]], ask: true }],
    [["spent 42 on gas", "spent 30 on gas"], { add: [["money_tx", /gas/i, { amountCents: 4200 }], ["money_tx", /gas/i, { amountCents: 3000 }]] }],
    [["spent 42 on gas", "spent another 42 on gas"], { add: [["money_tx", /gas/i, { amountCents: 4200 }], ["money_tx", /gas/i, { amountCents: 4200 }]] }],
  ]),
];
