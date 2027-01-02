// CORRECTIONS, HOWEVER HE SAYS THEM (31 December 2026): what he says about what was just done. Written with the right answer first. Every name is made up.
import type { Exp, Scn } from "./run.test.kit";
const none = { seed: "none" as const, ways: ["off" as const, "unreachable" as const] };
const TOM = "2026-12-27", MON = "2026-12-28", TUE = "2026-12-29", THU = "2026-12-31", FRI = "2027-01-01";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, start, ...f }];
/** A spelling he put right is kept as his own rule with the fix (W8, 2 January 2027; rules/spelling.ts). */
const spelled = (from: string, to: string): Exp => ["learned_rule", /^$/, { scope: "name.spelling", from, to }];
const G = { undo: "Take one back by name", name: "A name put right", kind: "The other kind", redo: "Put it back", other: "The other one", more: "Where, and once more", never: "Not about it" };
const PAIR = "dentist tuesday at 3pm and haircut thursday at 11am", THREE = "add buy cones, call the printer and order jerseys";
const DEN = ev(/^dentist$/i, TUE, "15:00"), HAIR = ev(/^haircut$/i, THU, "11:00"), CONES = task(/^buy cones$/i), PRINT = task(/^call the printer$/i), JERS = task(/^order jerseys$/i);
const many = (id: string, g: string, before: string[], lines: string[], rest: Partial<Scn>): Scn[] => lines.map((line, i) => ({ id: `${id}${String(i + 1).padStart(2, "0")}`, g, t: line, ...none, turns: [...before, line], ...rest }));

export const TAKEN: Scn[] = [
  ...many("CA", G.undo, [THREE], ["take off the printer one", "undo the printer", "scratch the printer one", "take the printer one off", "take back the printer", "no, undo the printer one", "nix the printer", "actually take out the printer one", "remove the printer one", "lose the printer one"], { add: [CONES, JERS] }),
  ...many("CB", G.undo, ["dentist tuesday at 3pm", "haircut thursday at 11am"], ["undo the dentist", "take the dentist off", "undo dentist", "take back the dentist one", "wait, undo the dentist"], { add: [HAIR] }),
  ...many("CC", G.undo, ["dentist tuesday at 3pm", "move the dentist to noon"], ["undo the dentist"], { add: [DEN] }),
  ...many("CD", G.undo, ["add buy cones"], ["undo the haircut", "undo the printer"], { add: [CONES], says: /nothing was changed/i }),
];
export const NAMES: Scn[] = [
  ...many("CE", G.name, ["lunch with Kim tuesday at noon"], ["I meant Marco", "no, I meant Marco", "it's Marco, not Kim", "Marco not Kim", "not Kim, Marco", "with Marco, not Kim", "sorry, I meant with Marco", "it should be Marco", "change Kim to Marco", "that's Marco, not Kim"], { add: [ev(/^lunch with marco$/i, TUE, "12:00")] }),
  ...many("CF", G.name, ["lunch with Kym tuesday at noon"], ["it's spelled Kim", "spelled Kim", "Kim not Kym", "that's spelled Kim", "it's Kim, not Kym"], { add: [ev(/^lunch with kim$/i, TUE, "12:00"), spelled("Kym", "Kim")] }),
  ...many("CG", G.name, ["call Marko about the bus"], ["it's spelled Marco", "Marco, not Marko"], { add: [task(/^call marco about the bus$/i), spelled("Marko", "Marco")] }),
  ...many("CH", G.name, ["add buy cones"], ["it's cups, not cones", "cups not cones", "change cones to cups"], { add: [task(/^buy cups$/i)] }),
  ...many("CI", G.name, ["dentist tuesday at 3pm", "haircut thursday at 11am"], ["orthodontist, not dentist"], { add: [ev(/^orthodontist$/i, TUE, "15:00"), HAIR] }),
];
export const KINDS: Scn[] = [
  ...many("CJ", G.kind, ["field permit number is 4821"], ["make that a note", "that should be a note", "save that as a note", "no, make it a note", "put that down as a note", "that's a note"], { add: [["note", /field permit/i, {}]] }),
  ...many("CK", G.kind, ["note: call the printer"], ["that should be a task", "make that a task", "turn it into a task", "a task, not a note", "that was supposed to be a task", "I meant that as a task", "make it a to-do"], { add: [PRINT] }),
  ...many("CL", G.kind, ["add buy cones"], ["make that a note"], { add: [["note", /buy cones/i, {}]] }),
  ...many("CM", G.kind, ["buy cones friday"], ["make that an event"], { add: [ev(/buy cones/i, FRI, "00:00")] }),
  ...many("CN", G.kind, ["add buy cones"], ["make that a task"], { add: [CONES], says: /already/i }),
];
export const BACK: Scn[] = [
  ...many("CO", G.redo, ["add buy cones", "undo that"], ["put it back", "redo that", "redo", "add it back", "bring it back", "actually put it back", "undo the undo", "I want it back"], { add: [CONES] }),
  ...many("CP", G.redo, [THREE, "undo that"], ["put them back"], { add: [CONES, PRINT, JERS] }),
  ...many("CQ", G.redo, ["dentist tuesday at 3pm", "move the dentist to noon", "undo that"], ["redo that"], { add: [ev(/^dentist$/i, TUE, "12:00")] }),
  ...many("CR", G.other, [PAIR, "move the dentist to noon"], ["not that one, the other one", "the other one", "no, the other one", "I meant the other one", "wrong one, the haircut", "not that one, the haircut"], { add: [DEN, ev(/^haircut$/i, THU, "12:00")] }),
  ...many("CS", G.other, ["add buy cones and call the printer", "buy cones is due monday"], ["not that one, the other one"], { add: [CONES, task(/^call the printer$/i, { due: MON })] }),
];
export const MORE: Scn[] = [
  ...many("CT", G.more, ["haircut thursday at 11am", "make it noon"], ["it's at Main Street", "it's at the Main Street shop", "it'll be at Main Street", "at Main Street"], { add: [ev(/^haircut$/i, THU, "12:00", { location: /main street/i })] }),
  ...many("CU", G.more, ["haircut thursday at 11am"], ["same thing the week after", "same again next week", "do the same the week after", "same thing a week later"], { add: [HAIR, ev(/^haircut$/i, "2027-01-07", "11:00")] }),
  ...many("CV", G.more, ["haircut thursday at 11am"], ["same thing the next day"], { add: [HAIR, ev(/^haircut$/i, FRI, "11:00")] }),
];
/** Said right after something was added, and about something else. What was added stands exactly as it was. */
export const APART: Scn[] = many("CW", G.never, ["add buy cones"], ["undo the laces on the ball bag", "take the trash out", "take out the trash", "drop the kids off at 3", "lose five pounds", "remove the old signs", "it's in the car", "it's at risk", "I meant well", "it should be fun", "not now, later", "change the oil", "swap tires for the truck", "Tigers not Yankees", "make a note", "put the cones back in the shed", "bring back the jerseys", "the other coach called", "I want pizza", "turn it down", "scratch my back", "take off friday", "same", "that's a good one", "that's a task and a half"], { add: [CONES], anyNew: true, never: /Undone|Fixed|Renamed/ });
/** A second lot, written when the first was right, to see how it does on words it has never been shown. */
export const SECOND: Scn[] = [
  ...many("CX", G.undo, [THREE], ["forget the printer one", "I don't need the printer one", "never mind the printer", "skip the printer one", "not the printer one", "leave out the printer", "kill the printer one", "everything but the printer", "get the printer off there", "undo just the printer"], { add: [CONES, JERS], ask: true }),
  ...many("CY", G.name, ["lunch with Kim tuesday at noon"], ["oops, Marco", "Marco I mean", "wrong person, it's Marco", "it's with Marco", "Marco, sorry", "no not Kim, Marco", "should say Marco", "swap Kim for Marco", "make it Marco", "replace Kim with Marco"], { add: [ev(/^lunch with marco$/i, TUE, "12:00")] }),
  ...many("CZ", G.name, ["call Marko about the bus"], ["Marco with a c", "M-A-R-C-O", "that's Marco with a c", "fix the spelling, Marco", "typo, Marco"], { add: [task(/^call marco about the bus$/i), spelled("Marko", "Marco")] }),
  ...many("DA", G.kind, ["note: call the printer"], ["put that on my list", "I need to do that", "make it a to do", "convert that to a task", "no that's a task", "that's something I need to do"], { add: [PRINT], ask: true }),
  ...many("DB", G.redo, ["add buy cones", "undo that"], ["wait put it back", "no I want that", "oops, undo that undo", "actually keep it", "never mind, keep it", "add that again"], { add: [CONES], ask: true }),
  ...many("DC", G.other, [PAIR, "move the dentist to noon"], ["sorry, the haircut", "I meant the haircut", "no, the haircut", "not the dentist, the haircut", "oops I meant the haircut", "haircut, not dentist"], { add: [DEN, ev(/^haircut$/i, THU, "12:00")], ask: true }),
  ...many("DD", G.more, ["haircut thursday at 11am"], ["the address is 12 Main Street", "location is Main Street", "that's at Main Street", "it's over at Main Street", "place: Main Street"], { add: [ev(/^haircut$/i, THU, "11:00", { location: /main street/i })] }),
  ...many("DE", G.more, ["haircut thursday at 11am"], ["and the week after too", "again the following week", "one more the week after", "same time the week after"], { add: [HAIR, ev(/^haircut$/i, "2027-01-07", "11:00")] }),
];
/** A third lot, run once before anything it shows is touched. */
export const THIRD: Scn[] = [
  ...many("DF", G.undo, [THREE], ["scratch that printer one", "oh take the printer off", "you can take off the printer one", "actually I don't need to call the printer", "just the cones and jerseys, not the printer", "undo printer please", "the printer one can go", "delete that printer one"], { add: [CONES, JERS], ask: true }),
  ...many("DG", G.name, ["lunch with Kim tuesday at noon"], ["oh wait it's Marco", "Marco not Kim sorry", "I said Marco", "you put Kim, it's Marco", "it's supposed to be Marco", "wrong name, Marco", "with Marco I mean", "no it's with Marco", "Kim should be Marco", "nope, Marco"], { add: [ev(/^lunch with marco$/i, TUE, "12:00")] }),
  ...many("DH", G.kind, ["field permit number is 4821"], ["actually that's a note", "can you make that a note", "I want that as a note", "put it in my notes", "note, not a fact", "save it as a note instead"], { add: [["note", /field permit/i, {}]] }),
  ...many("DI", G.redo, ["dentist tuesday at 3pm", "undo that"], ["put it back on my calendar", "wait no, keep it", "I didn't mean to undo that", "add it again", "bring that back please"], { add: [DEN] }),
  ...["wrong one, I meant the haircut", "no the other one"].map((line, i): Scn => ({ id: `DJ0${i + 1}`, g: G.other, t: line, ...none, turns: [PAIR, "cancel the dentist", { maybe: /^Approve/ }, line, { maybe: /^Approve/ }], add: [DEN] })),
  ...many("DK", G.other, [PAIR, "move the dentist to noon"], ["wrong one", "that's the wrong one", "I said the haircut", "the haircut, not the dentist"], { add: [DEN, ev(/^haircut$/i, THU, "12:00")], ask: true }),
  ...many("DL", G.never, ["add buy cones"], ["no idea", "sorry, I'm late", "oops wrong chat", "wait for Marco", "actually Marco is coming", "no Marco today", "forget about work", "not today", "skip practice friday", "I don't want to go", "wrong turn on route 9", "make it work", "with Marco", "Marco", "it's with the dentist", "where: the gym", "fix the fence", "sorry Marco", "no problem", "no, seriously"], { add: [CONES], anyNew: true, never: /Undone|Fixed|Renamed/ }),
];
/** Changed his mind before it was done, several at once, and one put there a few lines ago. */
export const LAST: Scn[] = [
  ...many("DM", "Never mind", [], ["add buy cones, actually never mind", "buy cones, never mind", "add buy cones never mind", "remind me to buy cones tomorrow, no wait, forget it", "dentist friday at 3, scratch that", "add buy cones... nvm", "buy cones, you know what, never mind", "add buy cones. actually don't bother"], { add: [], says: /nothing was saved|got it/i }),
  ...many("DN", "Never mind", [], ["tell Kim never mind", "I'll never forget it"], { anyNew: true, never: /Nothing was saved/ }),
  ...many("DO", "All of them", [THREE], ["all of those by monday", "all of them by monday", "those are for monday", "all due monday", "make them all due monday", "put them all on monday", "make all of them due monday", "make these due monday", "put all three on monday"], { add: [task(/^buy cones$/i, { due: MON }), task(/^call the printer$/i, { due: MON }), task(/^order jerseys$/i, { due: MON })] }),
  ...many("DP", "One from a few lines ago", ["dentist tuesday at 3pm", "haircut thursday at 11am"], ["the dentist is actually at 4pm", "dentist is actually at 4pm", "actually the dentist is at 4pm", "the dentist is supposed to be at 4pm"], { add: [ev(/^dentist$/i, TUE, "16:00"), HAIR] }),
];
/** The clock: an hour that has gone, one that is not there, and hours counted across the night it changes. */
const rem = (name: RegExp, startDate: string, time: string): Exp => ["task", name, { done: false, reminder: { startDate, time } }];
const SPRING = "2027-03-13T23:30:00", FALL = "2027-11-06T23:30:00";
export const CLOCK: Scn[] = [
  ...many("DQ", "An hour that has gone", [], ["remind me today at 3pm to call the bank", "remind me at 3pm today to call the bank", "remind me this afternoon at 3 to call the bank", "remind me today at noon to call the bank"], { add: [], says: /has passed/i }),
  { id: "DR01", g: "An hour that has gone", t: "and tomorrow is one tap", ...none, turns: ["remind me today at 3pm to call the bank", { tap: /Tomorrow/ }], add: [rem(/call the bank/i, TOM, "15:00")] },
  { id: "DR02", g: "An hour that has gone", t: "still to come today", ...none, turns: ["remind me today at 8pm to call the bank"], add: [rem(/call the bank/i, "2026-12-26", "20:00")] },
  { id: "DS01", g: "The clocks change", t: "in 3 hours, going forward", ...none, when: SPRING, turns: ["remind me in 3 hours to check the pump"], add: [rem(/check the pump/i, "2027-03-14", "03:30")] },
  { id: "DS02", g: "The clocks change", t: "in 90 minutes, before it changes", ...none, when: SPRING, turns: ["remind me in 90 minutes to check the pump"], add: [rem(/check the pump/i, "2027-03-14", "01:00")] },
  { id: "DS03", g: "The clocks change", t: "in 3 hours, going back", ...none, when: FALL, turns: ["remind me in 3 hours to check the pump"], add: [rem(/check the pump/i, "2027-11-07", "01:30")] },
  { id: "DS04", g: "The clocks change", t: "2:30 that night", ...none, when: "2027-03-13T17:00:00", turns: ["remind me tomorrow at 2:30am to check the pump"], add: [rem(/check the pump/i, "2027-03-14", "03:30")] },
  { id: "DS05", g: "The clocks change", t: "an event at 2:30 that night", ...none, when: "2027-03-13T17:00:00", turns: ["flight tomorrow at 2:30am"], add: [ev(/flight/i, "2027-03-14", "03:30")] },
  { id: "DS06", g: "The clocks change", t: "every night at 2:30 keeps its hour", ...none, when: "2027-03-13T17:00:00", turns: ["remind me every day at 2:30am to check the pump"], add: [["task", /check the pump/i, { reminder: { time: "02:30" } }]] },
  { id: "DS07", g: "The clocks change", t: "an ordinary night", ...none, turns: ["remind me in 3 hours to check the pump"], add: [rem(/check the pump/i, "2026-12-26", "20:45")] },
];
/** A fourth lot: what comes next in a real conversation, with people and things of his around, and none of it about what was just done. Run once before it was looked at. */
export const FOURTH: Scn[] = [
  ...["no, Kim is coming too", "it's at 7 right?", "Kim said the gym is closed", "I meant to tell you Kim called", "it's Kim's birthday Friday", "sorry, one more thing, buy tape", "make it a good one", "not Marco, he's away", "the other day was fun", "wait what time is practice", "it should be warm", "change the filter", "swap shifts with Marco", "it's in my calendar", "keep the receipts", "bring back milk", "add milk back to the list", "that's Marco's number", "wrong size cones, return them", "fix the net", "the same day as the game", "a note from Kim came", "take Marco off the list", "forget what Marco said", "I need to do that thing for Kim"].map((line, i): Scn => ({ id: `DT${String(i + 1).padStart(2, "0")}`, g: G.never, t: line, seed: "plain", ways: ["off", "unreachable"], turns: ["dentist tuesday at 3pm", line], add: [DEN], anyNew: true, never: /Undone|Fixed|Renamed/ })),
  ...many("DU", G.never, ["note: ideas for camp food"], ["it's at the camp", "no beans", "that's a lot of food", "I said no beans", "not beans, rice", "put it in the fridge", "it's Marco's idea"], { add: [["note", /camp food/i, {}]], anyNew: true, never: /Undone|Fixed|Renamed/ }),
];
/** Just after midnight the day he names is the one that has begun. What a thing is about keeps the word he said. */
export const AFTER_MIDNIGHT: Scn[] = ["email Josh about Friday", "call Kim about Friday", "text Kim about Friday's game"].map((line, i): Scn => ({ id: `DV0${i + 1}`, g: "Just after midnight", t: line, ...none, when: "2027-01-01T00:10:00", turns: [line], add: [["task", /about friday/i, {}]], ask: true }));
export const ALL = [...TAKEN, ...NAMES, ...KINDS, ...BACK, ...MORE, ...APART, ...SECOND, ...THIRD, ...LAST, ...CLOCK, ...FOURTH, ...AFTER_MIDNIGHT];
void TOM;
