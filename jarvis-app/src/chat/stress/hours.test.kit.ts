// WHAT TWO SWEEPS OF EVERYDAY LINES TURNED UP (2 January 2027): 230 lines nobody had written for a test, played with the AI on, and every one the app settled by itself was
// read. These are the ones it was sure of and wrong about, each with its neighbours and with the lines it must leave alone.
import type { Exp, Scn } from "./run.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, ...(start ? { start } : {}), ...f }];
const note = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["note", name, f];
const TOM = "2026-12-27", MON = "2026-12-28", TUE = "2026-12-29", WED = "2026-12-30", THU = "2026-12-31", FRI = "2027-01-01", SAT = "2027-01-02", WEEKLY = { recurrence: "weekly" };
const EVERY: Scn["ways"] = ["on", "off", "unreachable"], BY_IT: Scn["ways"] = ["off", "unreachable"];
const H = "Each day with its own hour", K = "The hours a place keeps", O = "A note is kept whole", T = "Time set aside", F = "Said to their face", L = "A list by its own name", U = "Up in the morning", X = "Nothing by that name";
const S = (id: string, g: string, line: string, rest: Partial<Scn>, turns: Scn["turns"] = [line]): Scn => ({ id, g, t: line, turns, ways: EVERY, ...rest });
/** Nothing is saved, changed or taken away, whatever is said back. */
const none = (id: string, g: string, line: string, more: Partial<Scn> = {}) => S(id, g, line, { ask: true, ...more });
const P = /^practice$/i;
export const HOURS: Scn[] = [
  // ---- every day of it with its own hour: two or three that repeat, never one with a day in its name ----
  S("HA01", H, "practice mondays at 6 and wednesdays at 7", { add: [ev(P, MON, "18:00", WEEKLY), ev(P, WED, "19:00", WEEKLY)] }),
  S("HA02", H, "practice at 6 on mondays and 7 on wednesdays", { add: [ev(P, MON, "18:00", WEEKLY), ev(P, WED, "19:00", WEEKLY)] }),
  S("HA03", H, "Practice is Mondays at 6 and Wednesdays at 7", { add: [ev(P, MON, "18:00", WEEKLY), ev(P, WED, "19:00", WEEKLY)] }),
  S("HA04", H, "practice every monday at 6 and every wednesday at 7", { add: [ev(P, MON, "18:00", WEEKLY), ev(P, WED, "19:00", WEEKLY)] }),
  S("HA05", H, "practice monday at 6, wednesday at 7, friday at 5 every week", { add: [ev(P, MON, "18:00", WEEKLY), ev(P, WED, "19:00", WEEKLY), ev(P, FRI, "17:00", WEEKLY)] }),
  S("HA06", H, "practice mondays and wednesdays at 6 and fridays at 5", { add: [ev(P, MON, "18:00", WEEKLY), ev(P, FRI, "17:00", WEEKLY)] }),
  S("HA07", H, "team lift mondays 6 to 7 and thursdays 7 to 8", { add: [ev(/^team lift$/i, MON, "18:00", { ...WEEKLY, end: "19:00" }), ev(/^team lift$/i, THU, "19:00", { ...WEEKLY, end: "20:00" })] }),
  S("HA08", H, "I have class tuesdays at 6 and thursdays at 6:30", { add: [ev(/^class$/i, TUE, "18:00", WEEKLY), ev(/^class$/i, THU, "18:30", WEEKLY)] }),
  S("HA09", H, "put practice on my calendar mondays at 6 and wednesdays at 7", { add: [ev(P, MON, "18:00", WEEKLY), ev(P, WED, "19:00", WEEKLY)] }),
  S("HA10", H, "practice mondays at 6 and wednesdays at 7 at the rec", { add: [ev(/^practice/i, MON, "18:00", WEEKLY), ev(/^practice/i, WED, "19:00", WEEKLY)] }),
  S("HA11", H, "lifting monday wednesday friday at 6 and saturdays at 9", { add: [ev(/^lifting$/i, MON, "18:00", WEEKLY), ev(/^lifting$/i, SAT, "09:00", WEEKLY)] }),
  S("HA12", H, "remind me to stretch mondays at 7 and fridays at 8", { add: [task(/^stretch$/i, { reminder: { time: "07:00", days: [1] } }), task(/^stretch$/i, { reminder: { time: "08:00", days: [5] } })] }),
  S("HA13", H, "remind me to take my meds at 8 on weekdays and 10 on weekends", { add: [task(/^take my meds$/i, { reminder: { time: "08:00", days: [1, 2, 3, 4, 5] } }), task(/^take my meds$/i, { reminder: { time: "10:00", days: [0, 6] } })] }),
  S("HA14", H, "practice is mondays at 6 and wednesdays at 7 until march", { add: [ev(P, MON, "18:00", { ...WEEKLY, until: "2027-03-31" }), ev(P, WED, "19:00", { ...WEEKLY, until: "2027-03-31" })] }),
  // Left alone: one hour for all of them, one repeat beside another thing, days that do not come round again, a question, and one he has being moved.
  S("HA20", H, "practice mondays and wednesdays at 6", { add: [ev(P, MON, "18:00", WEEKLY)] }),
  S("HA21", H, "practice mondays at 6, games saturdays at 10", { add: [ev(P, MON, "18:00", WEEKLY), ev(/^games$/i, SAT, "10:00", WEEKLY)] }),
  S("HA22", H, "dentist at 3 monday and haircut at 5 tuesday", { add: [ev(/^dentist$/i, MON, "15:00"), ev(/^haircut$/i, TUE, "17:00")] }),
  none("HA23", H, "is practice mondays at 6 or wednesdays at 7"), none("HA24", H, "move practice to mondays at 6 and wednesdays at 7"), none("HA25", H, "practice monday at 5 and wednesdays at 6"),
  // Somebody else's words, and his own about it, keep every word and every "and".
  none("HA26", H, "tell the parents practice is mondays at 6 and wednesdays at 7", { says: /Practice is mondays at 6 and wednesdays at 7/i }),
  S("HA27", H, "note: practice is mondays at 6 and wednesdays at 7", { add: [note(/^practice is mondays at 6/i, { blocks: /mondays at 6 and wednesdays at 7/i })] }),
  S("HA28", H, "remember practice is mondays at 6 and wednesdays at 7", { anyNew: true, says: /mondays at 6 and wednesdays at 7/i }),

  // ---- the hours a place keeps are a thing to know, never something on his calendar ----
  ...["the gym closes at 9", "the gym opens at 6 on weekdays", "the gym closes at 6 on weekdays and noon on saturdays", "the store opens at 10", "the rec is open 8 to 9 on weekdays"].map((line, i) =>
    S(`HB0${i + 1}`, K, line, { anyNew: true, says: /will remember/i, never: /Every Week|Open Event|Open Reminder/ })),
  S("HB10", K, "the gym closes at 9 tonight", { add: [ev(/gym closes/i, "2026-12-26", "21:00")] }), S("HB11", K, "registration closes at 5 friday", { add: [ev(/^registration closes$/i, FRI, "17:00")] }),
  S("HB12", K, "registration opens monday at 9", { add: [ev(/^registration opens$/i, MON, "09:00")] }),

  // ---- a note is all of what he said, until he orders something ----
  S("HC01", O, "note: the printer on Main closes at 6 on weekdays and noon on saturdays", { add: [note(/^the printer on main/i, { blocks: /noon on saturdays/i })] }),
  S("HC02", O, "note: practice is 5 to 7 and film is at 8", { add: [note(/^practice is 5 to 7/i, { blocks: /film is at 8/i })] }),
  S("HC03", O, "remember the gym closes at 6 on weekdays and noon on saturdays", { anyNew: true, says: /noon on saturdays/i, never: /Open Event/ }),
  S("HC04", O, "note: field lights are out on court 2", { add: [note(/^field lights are out on court 2$/i)] }),
  S("HC05", O, "idea: saturday skills camp for 8 to 10s", { add: [note(/^saturday skills camp for 8 to 10s$/i)] }),
  S("HC06", O, "note: call the printer and buy cones", { add: [note(/^call the printer and buy cones$/i)] }),
  S("HC10", O, "note: gate code is 4417 and remind me to call the printer friday", { add: [note(/^gate code is 4417$/i), task(/^call the printer$/i, { due: FRI })] }),
  S("HC11", O, "note: gate code is 4417, and add buy cones", { add: [note(/^gate code is 4417$/i), task(/^buy cones$/i)] }),

  // ---- time set aside is for something, and that is what it is called ----
  S("HD01", T, "set aside 2 hours for the report tomorrow", { add: [task(/^work on the report$/i, { due: TOM, estimateMin: 120 })] }),
  S("HD02", T, "block 2 hours tomorrow for the budget", { add: [task(/^work on the budget$/i, { due: TOM, estimateMin: 120 })] }),
  S("HD03", T, "set aside an hour for the report at 2 tomorrow", { add: [ev(/^work on the report$/i, TOM, "14:00", { end: "15:00" })] }),
  S("HD04", T, "carve out an hour to write the proposal monday", { add: [task(/^write the proposal$/i, { due: MON, estimateMin: 60 })] }),
  S("HD10", T, "block 2 to 4 tomorrow for the report", { add: [ev(/^report$/i, TOM, "14:00", { end: "16:00" })] }),
  none("HD11", T, "do the report first"),

  // ---- turned to face the one it is said to ----
  ...([["ask marco what he wants to eat", /what you want to eat\?/], ["ask marco where he is", /where you are\?/], ["ask marco if it works for him", /if it works for you\?/], ["ask kim when she gets off work", /when you get off work\?/], ["ask kim if she has the keys", /do you have the keys\?/i],
    ["ask marco if he called the printer", /if you called the printer\?/], ["ask kim what she watches", /what you watch\?/], ["ask kim if she's coming", /are you coming\?/i]] as [string, RegExp][])
    .map(([line, says], i) => none(`HE0${i + 1}`, F, line, { says, never: /you (?:wants|gets|has|watches|is)\b|you're\?/ })),

  // ---- a list goes by its own name ----
  S("HF01", L, "add tape to the camp list", { add: [note(/^camp list$/i, { blocks: /tape/i })] }), S("HF02", L, "add chicken to groceries", { add: [note(/^grocery list$/i, { blocks: /chicken/i })] }),
  S("HF03", L, "add chicken to groceries, with one begun", { add: [note(/^grocery list$/i, { blocks: /eggs[^]*chicken/i })] }, ["start a grocery list: eggs", "add chicken to groceries"]),
  S("HF10", L, "add tape to camp ideas", { change: [["note", /^camp ideas$/i, { blocks: /tape/i }]] }), S("HF11", L, "add tape to the ideas list", { change: [["note", /^camp ideas$/i, { blocks: /tape/i }]] }),
  none("HF12", L, "add 42 to groceries"),

  // ---- six to get up is the morning ----
  S("HG01", U, "be up by 6 monday", { add: [ev(/up$/i, MON, "06:00")] }), S("HG02", U, "get up at 6 monday", { add: [ev(/^get up$/i, MON, "06:00")] }), S("HG03", U, "wake up at 5 tomorrow", { add: [ev(/^wake up$/i, TOM, "05:00")] }),
  S("HG10", U, "pick up the kids by 6 monday", { add: [task(/^pick up the kids/i, { due: MON })] }),

  // ---- said, and never the name of a thing ----
  ...["no calls before 10 tomorrow", "nothing after 3 friday", "thinking about practice at 6 instead of 5 monday", "we might do red instead of blue", "skipped my meds", "missed the bus", "school pickup at 3 tomorrow, kim's doing it"].map((line, i) => none(`HH0${i + 1}`, X, line)),
  S("HH10", X, "lunch monday with jesse, noon, his treat", { add: [ev(/^lunch with jesse/i, MON, "12:00")], never: /at his treat/i, ways: BY_IT }), S("HH11", X, "dinner with kim, friday 7, Alba", { add: [ev(/^dinner with kim at alba$/i, FRI, "19:00")] }),
  S("HH12", X, "almost out of tape", { add: [task(/^get tape$/i)], ways: BY_IT }), S("HH13", X, "low on tape", { add: [task(/^get tape$/i)] }),
  ...(["feed the dog", "shred the old files", "weed the garden"].map((line, i) => S(`HH2${i}`, X, line, { add: [task(new RegExp(`^${line}$`, "i"))] }))),
  S("HH23", X, "bring the bats friday", { add: [task(/^bring the bats$/i, { due: FRI })] }),
];
