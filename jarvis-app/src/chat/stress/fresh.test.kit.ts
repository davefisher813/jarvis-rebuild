// WHAT A HUNDRED AND TWENTY NEW LINES TURNED UP (2 January 2027). They were written, each with what it means, by somebody who had opened none of the code, and played with the AI
// on and off before anything was mended. These are the ones the app was sure of and wrong about, or waved off with "Got it", each class with its neighbours and with the lines it
// must leave alone. Once mended they are no measure of anything: a new measure needs new lines.
import type { Exp, Scn } from "./run.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const rem = (name: RegExp, date: string, time: string): Exp => ["task", name, { done: false, reminder: { time, startDate: date } }];
const ev = (name: RegExp, date: string, start?: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, ...(start ? { start } : {}), ...f }];
const money = (name: RegExp, dollars: number, f: Record<string, unknown> = {}): Exp => ["money_tx", name, { amountCents: dollars * 100, ...f }];
/** Money in is kept as less than nothing, under Income, the way his Finances page already reads it. */
const came = (name: RegExp, dollars: number, date: string): Exp => ["money_tx", name, { amountCents: -dollars * 100, category: "Income", date }];
const SAT = "2026-12-26", TOM = "2026-12-27", MON = "2026-12-28", TUE = "2026-12-29", FRI = "2027-01-01", SAT2 = "2027-01-02", SUN2 = "2027-01-03";
const EVERY: Scn["ways"] = ["on", "off", "unreachable"], BY_IT: Scn["ways"] = ["off", "unreachable"];
const B = "Taken back in the same breath", R = "Put right in the same breath", V = "Called off and set again", I = "Money that came in", D = "Still to do", G = "The same thing to get", N = "An evening thing at seven",
  Q = "Asked of somebody", W = "Days, hours and places said once", L = "Later, and when he leaves", A = "Both halves kept", Z = "What he says to somebody, and what it is";
const S = (id: string, g: string, line: string, rest: Partial<Scn>, turns: Scn["turns"] = [line]): Scn => ({ id, g, t: line, turns, ways: EVERY, ...rest });
/** Nothing is saved, changed or taken away, whatever is said back. */
const none = (id: string, g: string, line: string, more: Partial<Scn> = {}) => S(id, g, line, { ask: true, ...more });
const HEARD = /Got it · Nothing was saved/, WRITES = /Open in Messages/, TEAM = /team practice/i, P = /^practice$/i;
export const FRESH: Scn[] = [
  // ---- a message, a fact or a thing to do, taken back before he stopped talking ----
  ...["tell marco 8 is better. nah never mind leave it", "text kim I'm running late, actually never mind", "tell jesse reed practice is off. never mind, it's fine"].map((line, i) => none(`JA0${i + 1}`, B, line, { says: HEARD, never: WRITES })),
  // Left alone: "never mind" is what Kim is told, and "forget it" is a thing not to forget.
  none("JA10", B, "tell kim never mind", { says: WRITES }),
  ...["My anniversary is June 12 and I better not forget it this year", "my anniversary is june 12, don't let me forget it"].map((line, i) => S(`JA1${i + 1}`, B, line, { anyNew: true, says: /anniversary is june 12/i, never: /June 12 and this year|forget/i })),
  S("JA13", B, "owens allergic to peanuts dont let me forget that", { anyNew: true, says: /will remember/i }),

  // ---- the other thing, or the other number, said right after ----
  S("JB01", R, "Remind me to call the plumber. I mean the electrician Tuesday", { add: [["task", /^call the electrician$/i, { done: false, reminder: { startDate: TUE } }]] }),
  S("JB02", R, "call the plumber, I mean the electrician, tuesday", { add: [task(/^call the electrician$/i, { due: TUE })] }),
  S("JB03", R, "buy two no three cases of water for saturday", { add: [task(/^buy three cases of water$/i, { due: SAT2 })] }),
  S("JB04", R, "move practice to 7 no 6", { change: [["event", TEAM, { start: "18:00" }]] }),
  S("JB10", R, "buy two or three cases of water", { add: [task(/^buy two or three cases of water$/i)], ways: BY_IT }),

  // ---- called off on one day and set on another is a move, and nothing is lost ----
  S("JC01", V, "Scratch practice Monday, do it Tuesday same time", { change: [["event", TEAM, { date: TUE, start: "17:00" }]], ways: BY_IT }),
  S("JC02", V, "cancel practice monday, do it tuesday at 6", { change: [["event", TEAM, { date: TUE, start: "18:00" }]] }),

  // ---- money in is money in, with who it came from ----
  S("JD01", I, "Riverside check finally came in, 1500", { add: [came(/^riverside$/i, 1500, SAT)], never: HEARD }),
  S("JD02", I, "kim's payment came in yesterday, 200", { add: [came(/^kim$/i, 200, "2026-12-25")], never: HEARD }),
  none("JD03", I, "the last check came in, 1500", { never: HEARD, ways: BY_IT }),
  none("JD10", I, "what should i make for dinner i got ground beef and rice", { never: /Money In/i, ways: BY_IT }),
  S("JD11", I, "how much did I make this month", { ask: true, says: /Money In|This Month/i, ways: BY_IT }),

  // ---- a thing still to do or to keep is never only heard ----
  S("JE01", D, "oh shoot i never got back to the insurance lady about the van", { add: [task(/^get back to the insurance lady about the van$/i)], never: HEARD, ways: BY_IT }),
  ...["were almost out of cones and pinnies gotta order more before the season starts", "was gonna do the march tournament but were skipping it", "Flying out to my brother's the 15th, back the 18th"].map((line, i) => none(`JE0${i + 2}`, D, line, { never: HEARD, ways: BY_IT })),
  // Left alone: nothing in either is a thing to do.
  none("JE10", D, "i never got back to sleep", { says: HEARD, ways: BY_IT }), none("JE11", D, "gotta say that was a great practice", { says: HEARD, ways: BY_IT }),

  // ---- "need", "grab" and "buy" are one thing to get, and it is on his list already ----
  ...["need milk", "grab some milk", "pick up milk"].map((line, i) => none(`JF0${i + 1}`, G, line, { says: /Is on Your List Already/i })),
  S("JF10", G, "buy oat milk", { add: [task(/^buy oat milk$/i)] }), S("JF11", G, "need tape", { add: [task(/tape$/i)] }),

  // ---- a recital at seven is in the evening, and at ten it is not ----
  S("JG01", N, "mias recital is the 22nd at 7 and i gotta get flowers before that", { add: [ev(/^mia'?s recital$/i, "2027-01-22", "19:00"), task(/^get flowers$/i, { due: "2027-01-22" })] }),
  S("JG02", N, "school play friday at 7", { add: [ev(/^school play$/i, FRI, "19:00")] }),
  S("JG10", N, "recital the 23rd at 10", { add: [ev(/^recital$/i, "2027-01-23", "10:00")] }), S("JG11", N, "breakfast friday at 7", { add: [ev(/^breakfast$/i, FRI, "07:00")] }),

  // ---- "see if he's in" is asked of him, and turned to face him ----
  ...([["text marco see if hes still good for tomorrow", /Are you still good for tomorrow\?/], ["text Marco see if he's good for tomorrow", /Are you good for tomorrow\?/], ["Send the team a message that practice is canceled Monday", /Practice is canceled Monday/]] as [string, RegExp][])
    .map(([line, says], i) => none(`JH0${i + 1}`, Q, line, { says })),
  S("JH10", Q, "call marco and see if he's in", { add: [task(/^call marco and see if he's in$/i)], ways: BY_IT }), none("JH11", Q, "text marco see you tomorrow", { says: /See you tomorrow/ }),

  // ---- a list with its day at the head, a week said in order, one place for both, the days it comes round on ----
  S("JI01", W, "Three things for Monday. Pay the ref, print the roster, wash the practice jerseys.", { add: [task(/^pay the ref$/i, { due: MON }), task(/^print the roster$/i, { due: MON }), task(/^wash the practice jerseys$/i, { due: MON })] }),
  S("JI02", W, "three things for tomorrow: call the bank, buy tape, print the roster", { add: [task(/^call the bank$/i, { due: TOM }), task(/^buy tape$/i, { due: TOM }), task(/^print the roster$/i, { due: TOM })] }),
  S("JI03", W, "games friday at 6 and sunday at 2 both at eastside", { add: [ev(/^game at eastside$/i, FRI, "18:00"), ev(/^game at eastside$/i, SUN2, "14:00")] }),
  S("JI04", W, "we got games saturday at 11 and sunday at 2 both at eastside", { add: [ev(/^game at eastside$/i, SAT2, "11:00"), ev(/^game at eastside$/i, SUN2, "14:00")] }),
  S("JI05", W, "practice friday at 6 and sunday at 2", { add: [ev(P, FRI, "18:00"), ev(P, SUN2, "14:00")] }),
  S("JI06", W, "games friday at 6", { add: [ev(/^games$/i, FRI, "18:00")] }),
  S("JI07", W, "Starting January 5th practice is Tuesdays and Thursdays 5:30 to 7", { add: [ev(P, "2027-01-05", "17:30", { end: "19:00", recurrence: "weekly" })] }),
  S("JI08", W, "practice is tuesdays and thursdays at 5:30", { add: [ev(P, TUE, "17:30", { recurrence: "weekly" })] }),
  S("JI09", W, "trash goes out every sunday night can you remind me", { add: [task(/^trash goes out$/i, { reminder: { time: "20:00", days: [0] } })] }),
  // Left alone: "tomorrow" and "this Sunday" say which, two different things are each on the nearest day, and nothing with no hour of its own is being told.
  S("JI10", W, "practice friday at 6 and tomorrow at 2", { add: [ev(P, FRI, "18:00"), ev(P, TOM, "14:00")] }),
  S("JI11", W, "games saturday at 11 and this sunday at 2", { add: [ev(/^games?$/i, SAT2, "11:00"), ev(/^games?$/i, TOM, "14:00")] }),
  S("JI12", W, "call the bank friday and call kim sunday", { add: [task(/^call the bank$/i, { due: FRI }), task(/^call kim$/i, { due: TOM })] }),
  none("JI13", W, "games about eastside", { ways: BY_IT }), none("JI14", W, "practices this week?", { ways: BY_IT }), none("JI15", W, "what games do I have friday at 6?", { ways: BY_IT }),

  // ---- "later" is no hour, and neither is when he leaves: asked for, with hours that have not gone by ----
  ...([["remind me later to check on dad", /What Time\?.*Check on Dad/], ["remind me to call the bank later", /What Time\?.*Call the Bank\b(?! Later)/], ["remind me to call the bank later today", /What Time\?.*Call the Bank\b(?! Later).*6:00 PM/],
    ["remind me tomorrow when I leave work to get gas", /What Time\?.*Get Gas/], ["remind me when I get home today to call the bank", /What Time\?.*Call the Bank/]] as [string, RegExp][])
    .map(([line, says], i) => none(`JJ0${i + 1}`, L, line, { says, never: /Has Passed|When I Leave Work to/ })),
  S("JJ06", L, "remind me later today to call the bank, then seven", { add: [rem(/^call the bank$/i, SAT, "19:00")] }, ["remind me later today to call the bank", "7"]),
  S("JJ07", L, "ping me monday before practice to grab the first aid kit", { add: [rem(/^grab the first aid kit$/i, MON, "16:30")] }),
  S("JJ10", L, "remind me when I leave tonight that the gym bag is in the car", { add: [rem(/gym bag is in the car/i, SAT, "20:00")] }),
  S("JJ11", L, "remind me at 5 when I leave work to get gas", { add: [rem(/^get gas$/i, TOM, "17:00")] }), none("JJ12", L, "see you later"),

  // ---- the second half of what he said is done, or held, and never dropped ----
  S("JK01", A, "spent 62 at the hardware store and tonys paying me back half", { add: [money(/^hardware store$/i, 62)], says: /Holding this/, ways: BY_IT }),
  S("JK02", A, "email kim the december invoice and remind me friday to see if she paid", { add: [task(/^email kim the december invoice$/i), rem(/^see if kim paid$/i, FRI, "08:00")] }),
  S("JK03", A, "bought cones. when it rains cancel practice. call kim", { add: [task(/^call kim$/i)], says: /Holding this/, ways: BY_IT }),
  S("JK04", A, "Called the plumber and left a message. If he doesn't call back by Tuesday remind me to try the other guy", { add: [["task", /^try the other guy/i, { done: false, reminder: { startDate: TUE } }]], anyNew: true, ways: BY_IT }),
  S("JK10", A, "bought cones. call kim", { add: [task(/^call kim$/i)], never: /Holding this/ }),

  // ---- what the read-back of these found ----
  // What he tells somebody is his word for word, and so is a note: only his own thing loses the reason on the end of it.
  none("JL01", Z, "tell marco the game is at 5 and I can't miss it", { says: /game is at 5 and I can['\u2019]t miss it/i }),
  none("JL02", Z, "text kim I can't miss it", { says: /I can['\u2019]t miss it/i }),
  S("JL03", Z, "note: the gala is friday and I better not forget it", { add: [["note", /^the gala is friday$/i, { blocks: /gala is friday and I better not forget it/i }]] }),
  S("JL04", Z, "dentist tuesday at 9 and I can't miss it", { add: [ev(/^dentist$/i, TUE, "09:00")] }),
  // "It", later: what it is has to be known before the hour is asked for, and a thing called It Later is nobody's.
  ...["remind me about it later", "remind me to do it later", "remind me about that when I get home"].map((line, i) => S(`JL1${i}`, Z, line, { add: [task(/^buy tape$/i)], says: /Holding this/, never: /It Later|Do It|That When/, ways: BY_IT }, ["buy tape", line])),
  none("JL13", Z, "remind me to do it later", { says: /Do What/, never: /Do It/, ways: BY_IT }),
  ...([["remind me about the gym bag when I get home", /What Time\?[\s\S]*Gym Bag/], ["remind me of the permission slip later", /What Time\?[\s\S]*Permission Slip/]] as [string, RegExp][]).map(([line, says], i) => none(`JL2${i}`, Z, line, { says, never: /About the|Of the/ })),
  none("JL22", Z, "remind me later that kim is out tomorrow", { says: /What Time\?[\s\S]*Kim Is Out/, ways: BY_IT }),
  // With the mark on the end of it he is asking, and without it he is telling.
  none("JL30", Z, "games friday at 6?", { ways: BY_IT }), S("JL31", Z, "games friday at 6", { add: [ev(/^games$/i, FRI, "18:00")] }),
];
