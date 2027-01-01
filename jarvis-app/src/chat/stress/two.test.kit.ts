// TWO THINGS IN ONE BREATH, AND TALK AROUND THE ONE THAT MATTERS (31 December 2026). Written with the right answer first. Every name is made up.
import type { Exp, Scn } from "./run.test.kit";
const ways: Scn["ways"] = ["off", "unreachable"];
const TOM = "2026-12-27", MON = "2026-12-28", TUE = "2026-12-29", WED = "2026-12-30", FRI = "2027-01-01";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start: string): Exp => ["event", name, { date, start }];
const rows = (id: string, g: string, seed: Scn["seed"], all: [string | string[], Partial<Scn>][]): Scn[] => all.map(([line, x], i) => { const turns = typeof line === "string" ? [line] : line; return { id: `${id}${String(i + 1).padStart(2, "0")}`, g, t: turns.map((x) => (typeof x === "string" ? x : "tap")).join(" >> "), ways, seed, turns, ...x }; });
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
    ["tuesday call the printer", { add: [["task", /^call the printer$/i, { due: TUE }]] }],
    ["dentist monday at 3pm and tuesday call the printer", { add: [ev(/^dentist$/i, MON, "15:00"), ["task", /^call the printer$/i, { due: TUE }]] }],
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
    ["party friday from 9pm to midnight", { add: [["event", /^party$/i, { date: FRI, start: "21:00", end: "23:59" }]] }],
    ["camp tuesday 10am to noon", { add: [["event", /^camp$/i, { date: TUE, start: "10:00", end: "12:00" }]] }],
    ["lunch with Kim tuesday noon to 2", { add: [["event", /^lunch with kim$/i, { date: TUE, start: "12:00", end: "14:00" }]] }],
    ["practice tuesday from 5 until midnight", { add: [["event", /^practice$/i, { date: TUE, start: "17:00", end: "23:59" }]] }],
    ["shift tuesday 11pm-2am", { add: [ev(/^shift$/i, TUE, "23:00")], says: /2:00 AM/ }],
    ["movie friday 11pm to 1:30am", { add: [ev(/^movie$/i, FRI, "23:00")], says: /1:30 AM/ }],
    ["work friday from 6pm to 2am", { add: [ev(/^work$/i, FRI, "18:00")], says: /2:00 AM/ }],
    ["party friday 8pm until 1am at Marco's", { add: [ev(/^party/i, FRI, "20:00")], says: /1:00 AM/ }],
    ["game friday 7 to 9", { add: [["event", /^game$/i, { date: FRI, start: "19:00", end: "21:00" }]], never: /Ends at/ }],
    ["camp tuesday 8 to 3", { add: [["event", /^camp$/i, { date: TUE, start: "08:00", end: "15:00" }]], never: /Ends at/ }],
    ["class tuesday 10am to 11am", { add: [["event", /^class$/i, { date: TUE, start: "10:00", end: "11:00" }]], never: /Ends at/ }],
    ["class tuesday 11 to 1", { add: [["event", /^class$/i, { date: TUE, start: "11:00", end: "13:00" }]], never: /Ends at/ }],
  ]),
  // Said twice.
  ...rows("VH", "The same expense twice", "none", [
    [["spent 42 on gas", "spent 42 on gas"], { add: [["money_tx", /gas/i, { amountCents: 4200 }]], ask: true }],
    [["spent 42 on gas", "spent 30 on gas"], { add: [["money_tx", /gas/i, { amountCents: 4200 }], ["money_tx", /gas/i, { amountCents: 3000 }]] }],
    [["spent 42 on gas", "spent another 42 on gas"], { add: [["money_tx", /gas/i, { amountCents: 4200 }], ["money_tx", /gas/i, { amountCents: 4200 }]] }],
  ]),
];
/** Fresh lines, run once before any of them was looked at: other ways to say it, and what only sounds like it. */
export const AGAIN: Scn[] = [
  ...rows("WA", "A question and a job", "plain", [
    ["am I free tomorrow and add dentist tuesday at 3pm", { add: [ev(/^dentist$/i, TUE, "15:00")] }],
    ["what's going on tomorrow. add buy cones", { add: [CONES], says: KIM }],
    ["what's on my calendar tomorrow, plus add buy cones", { add: [CONES], says: KIM }],
    ["remind me to buy cones tomorrow at 9am and what do I have tomorrow", { add: [["task", /buy cones/i, { reminder: { time: "09:00", startDate: TOM } }]], says: KIM }],
    ["who am I meeting tomorrow and put buy cones on my list", { add: [CONES] }],
    ["when is dinner with Marco and add buy cones", { add: [CONES], says: /marco/i }],
    ["what do I have tomorrow and what do I have monday", { ...noNew, says: KIM }],
    ["what do I need to add to my list", noNew],
    ["should I add buy cones or call the printer", noNew],
  ]),
  ...rows("WB", "Talk around it", "none", [
    ["what a night. anyways I gotta call the printer tomorrow", { add: [["task", /^call the printer$/i, { due: TOM }]] }],
    ["the biggest thing I need to get done monday is order the jerseys", { add: [["task", /^order (?:the )?jerseys$/i, { due: MON }]] }],
    ["most important thing tomorrow is to pay the printer", { add: [["task", /^pay the printer$/i, { due: TOM }]] }],
    ["what I can't forget is to call the printer", { add: [PRINT] }],
    ["I'm so behind but I have to call the printer", { add: [PRINT] }],
    ["running late but don't let me forget to buy cones", { add: [CONES] }],
    ["the thing I need to do is buy cones and call the printer", { add: [CONES, PRINT] }],
    ["the main thing is to have fun", { add: [], change: [] }],
    ["the best thing I did today was call my mom", { add: [], change: [] }],
    ["the one thing I need is sleep", { add: [], ask: true }],
    ["the only thing I have tomorrow is dentist at 3pm", { add: [ev(/dentist/i, TOM, "15:00")] }],
  ]),
  ...rows("WC", "Somebody else's job", "plain", [
    ["Marco is picking up the jerseys so I just have to call the printer", { add: [PRINT] }],
    ["my mom is making the cake, I have to buy cones", { add: [CONES] }],
    ["Kim's got the snacks, I need to buy cones tomorrow", { add: [["task", /^buy cones$/i, { due: TOM }]] }],
    ["remind me to call the printer tomorrow at 9am, Marco is doing the cones", { add: [["task", /call the printer/i, { reminder: { time: "09:00", startDate: TOM } }]] }],
    ["tell Kim Marco is buying the cones and I need to call the printer", { add: [], ask: true }],
    ["Marco is coming tomorrow at 5pm and I need to call the printer", { add: [PRINT], anyNew: true }],
    ["add buy cones, Marco is getting the jerseys", { add: [CONES] }],
    ["Marco has the flu, I need to call the printer", { add: [PRINT] }],
  ]),
  ...rows("WD", "The day after", "none", [
    ["game friday at 7pm and the day after wash the jerseys", { add: [ev(/^game$/i, FRI, "19:00"), ["task", /^wash the jerseys$/i, { due: "2027-01-02" }]] }],
    ["dentist wednesday at 9am, day before confirm the appointment", { add: [ev(/^dentist$/i, WED, "09:00"), ["task", /confirm (?:the )?appointment/i, { due: TUE }]] }],
    ["practice monday at 5pm and the next day at 6pm", { add: [ev(/^practice$/i, MON, "17:00"), ev(/^practice$/i, TUE, "18:00")] }],
    ["dentist tuesday at 3pm and the day after that call the printer", { add: [ev(/^dentist$/i, TUE, "15:00"), ["task", /^call the printer$/i, { due: WED }]] }],
    ["call the printer the day after practice", { add: [], anyNew: true, never: /Tue|Wed/ }],
    ["tomorrow call the printer", { add: [["task", /^call the printer$/i, { due: TOM }]] }],
    ["tuesday call Marco", { add: [["task", /^call marco$/i, { due: TUE }]] }],
    ["tuesday call with Marco at 3pm", { add: [ev(/call.*marco/i, TUE, "15:00")] }],
    ["tuesday call Marco at 3pm", { add: [], anyNew: true }],
  ]),
  ...rows("WE", "More for a note", "none", [
    [["note: things to ask the printer", "add the price to that note", "and the colors"], { add: [["note", /ask the printer/i, { blocks: /price[\s\S]*colors/i }]] }],
    [["note: things to ask the printer", "add call Kim to my list"], { add: [["note", /ask the printer/i, {}], ["task", /^call kim$/i, {}]] }],
    [["add buy cones", "add milk too"], { add: [CONES, ["task", /^(?:buy )?milk$/i, {}]] }],
    [["add buy cones", "and milk"], { add: [CONES, ["task", /^(?:buy )?milk$/i, {}]] }],
    [["note: things to ask the printer", "add the price to that note", "and remind me to call Kim tomorrow at 9am"], { add: [["note", /ask the printer/i, { blocks: /price/i }], ["task", /call kim/i, { reminder: { time: "09:00", startDate: TOM } }]] }],
    [["note: things to ask the printer", "dentist tuesday at 3pm", "add the price to that note"], { add: [["note", /ask the printer/i, { blocks: /price/i }], ev(/^dentist$/i, TUE, "15:00")] }],
    [["add buy cones", "add blue ones to it"], { add: [["task", /buy cones/i, {}]], anyNew: true }],
  ]),
  ...rows("WF", "The same expense twice", "none", [
    [["spent 12 on lunch", "spent 12 on lunch", { tap: /^Save Another/ } as never], { add: [["money_tx", /lunch/i, { amountCents: 1200 }], ["money_tx", /lunch/i, { amountCents: 1200 }]] }],
    [["spent 12 on lunch", "spent 12 on lunch again"], { add: [["money_tx", /lunch/i, { amountCents: 1200 }], ["money_tx", /lunch/i, { amountCents: 1200 }]] }],
    [["spent 12 on lunch", "spent 12 on coffee"], { add: [["money_tx", /lunch/i, { amountCents: 1200 }], ["money_tx", /coffee/i, { amountCents: 1200 }]] }],
    [["spent 12 on lunch yesterday", "spent 12 on lunch"], { add: [["money_tx", /lunch/i, { date: "2026-12-25" }], ["money_tx", /lunch/i, { date: "2026-12-26" }]] }],
  ]),
];
