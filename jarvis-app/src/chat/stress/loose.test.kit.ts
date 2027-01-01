// TYPED FAST AND SAID OUT LOUD (31 December 2026): slips of the thumb, what a phone hears wrong, numbers in words, no punctuation. Written with the right
// answer first and run once before any of it was looked at. Every name is made up.
import type { Exp, Scn } from "./run.test.kit";
const SUN = "2026-12-27", MON = "2026-12-28", TUE = "2026-12-29", WED = "2026-12-30", THU = "2026-12-31", FRI = "2027-01-01", SAT = "2027-01-02";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, start, ...f }];
const rem = (name: RegExp, date: string, time: string): Exp => ["task", name, { reminder: { time, startDate: date } }];
const rows = (id: string, g: string, all: [string, Partial<Scn>][]): Scn[] => all.map(([line, x], i) => ({ id: `${id}${String(i + 1).padStart(2, "0")}`, g, t: line, ways: ["off", "unreachable"], seed: "none", turns: [line], ...x }));
const DEN = /^dentist$/i, PRINT = /^call the printer$/i, CONES = /^buy cones$/i;
export const LOOSE: Scn[] = [
  ...rows("YA", "Slips of the thumb", [
    ["dentist tuesdya at 3pm", { add: [ev(DEN, TUE, "15:00")] }], ["dentist tommorow at 3pm", { add: [ev(DEN, SUN, "15:00")] }], ["dentist wensday at 3pm", { add: [ev(DEN, WED, "15:00")] }], ["remnd me to call the printer tomorrow at 9am", { add: [rem(PRINT, SUN, "09:00")] }],
    ["dentist teusday 3 pm", { add: [ev(DEN, TUE, "15:00")] }], ["dentist tues 3p", { add: [ev(DEN, TUE, "15:00")] }], ["dentist thrusday at 11 am", { add: [ev(DEN, THU, "11:00")] }], ["buy cones tmrw", { add: [task(CONES, { due: SUN })] }], ["buy cones by firday", { add: [task(CONES, { due: FRI })] }], ["dentist mon @ 330pm", { add: [ev(DEN, MON, "15:30")] }],
    ["dentist satruday at noon", { add: [ev(DEN, SAT, "12:00")] }], ["dentist tuesday at 3;30pm", { add: [ev(DEN, TUE, "15:30")] }], ["ad buy cones to my list", { add: [task(CONES)] }], ["add buy cones to my lsit", { add: [task(CONES)] }], ["dentist tuesday 3pmm", { add: [ev(DEN, TUE, "15:00")] }],
  ]),
  ...rows("YB", "Said out loud", [
    ["dentist tuesday at three", { add: [ev(DEN, TUE, "15:00")] }], ["dentist tuesday at three thirty", { add: [ev(DEN, TUE, "15:30")] }], ["dentist tuesday at half past three", { add: [ev(DEN, TUE, "15:30")] }], ["dentist tuesday at quarter to four", { add: [ev(DEN, TUE, "15:45")] }], ["dentist tuesday at nine fifteen in the morning", { add: [ev(DEN, TUE, "09:15")] }],
    ["um dentist tuesday at 3 pm", { add: [ev(DEN, TUE, "15:00")] }], ["uh remind me to uh call the printer tomorrow at nine am", { add: [rem(PRINT, SUN, "09:00")] }], ["dentist tuesday at 3 o'clock", { add: [ev(DEN, TUE, "15:00")] }], ["dentist on tuesday the twenty ninth at three pm", { add: [ev(DEN, TUE, "15:00")] }], ["dentist january fifth at two pm", { add: [ev(DEN, "2027-01-05", "14:00")] }],
    ["i have a dentist appointment on tuesday at three pm", { add: [ev(/^dentist(?: appointment)?$/i, TUE, "15:00")] }], ["set up a dentist appointment for tuesday at three pm", { add: [ev(/^dentist(?: appointment)?$/i, TUE, "15:00")] }], ["practice from five to six thirty on tuesday", { add: [ev(/^practice$/i, TUE, "17:00", { end: "18:30" })] }], ["i spent forty two dollars on gas", { add: [["money_tx", /gas/i, { amountCents: 4200 }]] }], ["i spent twelve fifty on lunch", { add: [["money_tx", /lunch/i, { amountCents: 1250 }]] }],
    ["i spent a hundred and twenty on cones", { add: [["money_tx", /cones/i, { amountCents: 12000 }]] }], ["note to self the gate code is on the fridge", { add: [["note", /gate code|fridge/i, {}]] }], ["remind me in twenty minutes to call the printer", { add: [rem(PRINT, "2026-12-26", "18:05")] }], ["remind me in an hour and a half to call the printer", { add: [rem(PRINT, "2026-12-26", "19:15")] }], ["wake me up at six thirty tomorrow", { add: [["task", /wake/i, { reminder: { time: "06:30", startDate: SUN } }]] }],
  ]),
  ...rows("YC", "No punctuation", [
    ["dentist tuesday at 3 pm haircut thursday at 11 am", { add: [ev(DEN, TUE, "15:00"), ev(/^haircut$/i, THU, "11:00")] }], ["buy cones call the printer", { add: [task(CONES), task(PRINT)] }], ["remind me to call the printer tomorrow at 9 am and remind me to buy cones monday at 10 am", { add: [rem(PRINT, SUN, "09:00"), rem(CONES, MON, "10:00")] }],
    ["i need to buy cones and i need to call the printer and i need to order jerseys", { add: [task(CONES), task(PRINT), task(/^order jerseys$/i)] }], ["tomorrow i need to buy cones and call the printer", { add: [task(CONES, { due: SUN }), task(PRINT, { due: SUN })] }], ["dentist tuesday at 3 pm and i need to call the printer before that", { add: [ev(DEN, TUE, "15:00"), task(/^call the printer/i, {})] }],
  ]),
  ...rows("YD", "How long, and how often", [
    ["dentist tuesday at 3pm for 45 minutes", { add: [ev(DEN, TUE, "15:00", { end: "15:45" })] }], ["dentist tuesday at 3pm for an hour and a half", { add: [ev(DEN, TUE, "15:00", { end: "16:30" })] }], ["practice every tuesday and thursday at 5pm until march", { add: [["event", /^practice$/i, { start: "17:00", recurrence: "weekly" }]], anyNew: true }], ["take my vitamins every morning at 8", { add: [["task", /vitamins/i, { reminder: { time: "08:00" } }]] }], ["pay rent on the 1st of every month", { add: [["task", /pay rent/i, {}]], anyNew: true }],
    ["dentist in two weeks at 3pm", { add: [ev(DEN, "2027-01-09", "15:00")], ask: true }], ["dentist a week from tuesday at 3pm", { add: [ev(DEN, "2027-01-05", "15:00")] }], ["dentist first tuesday of february at 3pm", { add: [ev(DEN, "2027-02-02", "15:00")] }], ["call the printer end of the week", { add: [task(PRINT, {})], ask: true }], ["trip from friday to sunday", { add: [["event", /trip/i, { date: FRI }]], ask: true, anyNew: true }],
  ]),
];
/** A second lot, run once before it was looked at: more of the same, and what only looks like a slip. */
export const LOOSER: Scn[] = [
  ...rows("ZA", "Slips and sounds", [
    ["haircut thrsday 11;15am", { add: [ev(/^haircut$/i, THU, "11:15")] }], ["haircut @ 11am thursday", { add: [ev(/^haircut$/i, THU, "11:00")] }], ["haircut thursday @11", { add: [ev(/^haircut$/i, THU, "11:00")] }], ["haircut friday the first at ten am", { add: [ev(/^haircut$/i, FRI, "10:00")] }], ["haircut saturday the second at ten am", { add: [ev(/^haircut$/i, SAT, "10:00")] }],
    ["paid sixty for cones", { add: [["money_tx", /cones/i, { amountCents: 6000 }]] }], ["spent nine ninety nine on coffee", { add: [["money_tx", /coffee/i, { amountCents: 999 }]], ask: true }], ["spent twenty five on gas", { add: [["money_tx", /gas/i, { amountCents: 2500 }]] }], ["spent eighteen seventy five on lunch", { add: [["money_tx", /lunch/i, { amountCents: 1875 }]] }], ["spent two hundred and fifty on jerseys", { add: [["money_tx", /jerseys/i, { amountCents: 25000 }]] }],
    ["practice monday at 5pm dentist tuesday at 3pm game friday at 7pm", { add: [ev(/^practice$/i, MON, "17:00"), ev(DEN, TUE, "15:00"), ev(/^game$/i, FRI, "19:00")] }], ["monday i have to call the printer and order jerseys", { add: [task(PRINT, { due: MON }), task(/^order jerseys$/i, { due: MON })] }], ["tomorrow i gotta pay the printer", { add: [task(/^pay the printer$/i, { due: SUN })] }],
  ]),
  ...rows("ZB", "No slip", [
    ["ad for the camp is due friday", { add: [task(/ad for the camp/i, { due: FRI })], anyNew: true }], ["spent two days on the roster", { add: [], ask: true, never: /\$/ }], ["spent one hour on film", { add: [], ask: true, never: /\$/ }], ["paid Marco back", { add: [], ask: true, anyNew: true }], ["email me @ noon", { add: [], ask: true, anyNew: true }],
    ["dentist tuesday at 3pm with Marco", { add: [ev(/^dentist with marco$/i, TUE, "15:00")] }], ["lunch tuesday 12pm to 1pm", { add: [ev(/^lunch$/i, TUE, "12:00", { end: "13:00" })] }], ["practice tuesday at 5pm at Main Street field", { add: [ev(/^practice/i, TUE, "17:00")] }], ["fix the net call box", { add: [task(/fix the net call box/i)] }], ["buy paint pay phone", { add: [task(/buy paint pay phone/i)] }],
    ["the third game is tuesday at 3pm", { add: [ev(/third game/i, TUE, "15:00")] }], ["call the printer before that game", { add: [task(/call the printer before that game/i)], ask: true }], ["practice tuesday 5pm bring the cones", { add: [ev(/practice/i, TUE, "17:00")], anyNew: true }],
  ]),
];
/** A day that says which one it is about, and a day it is to be done on. */
export const ABOUT: Scn[] = rows("ZC", "About a day", [
  ["email Josh about Friday's game", { add: [task(/^email josh about friday['\u2019]s game$/i, { due: null })] }], ["call Kim about tomorrow's practice", { add: [task(/^call kim about tomorrow['\u2019]s practice$/i, { due: null })] }], ["ask Marco about Monday's film", { add: [task(/^ask marco about monday['\u2019]s film$/i, { due: null })] }],
  ["email Josh about Friday's game tomorrow", { add: [task(/^email josh about friday['\u2019]s game$/i, { due: SUN })] }], ["tomorrow email Josh about Friday's game", { add: [task(/^email josh about friday['\u2019]s game$/i, { due: SUN })] }], ["remind me tomorrow at 9am to email Josh about Friday's game", { add: [rem(/email josh about friday['\u2019]s game/i, SUN, "09:00")] }],
  ["buy cones for Friday's game", { add: [task(/buy cones/i)], ask: true }], ["email Josh about the game Friday", { add: [task(/email josh about the game/i)], ask: true }], ["email Josh about the roster by Friday", { add: [task(/^email josh about the roster$/i, { due: FRI })] }],
]);
/** HE SAID FRIDAY, ON A FRIDAY (1 January 2027): at ten past midnight, when that is today, and at ten in the morning, when it is next week's. The name keeps his word at both. */
const both = (id: string, g: string, all: [string, (today: boolean) => Partial<Scn>][]): Scn[] => ["00:10:00", "10:00:00"].flatMap((at, k) => rows(`${id}${k}`, g, all.map(([line, x]) => [line, { when: `2027-01-01T${at}`, ...x(k === 0) }])));
const NEXT = "2027-01-08", MON4 = "2027-01-04", clock = (date: string, night: string, day = night) => (today: boolean, name: RegExp): Partial<Scn> => ({ add: [["task", name, { reminder: { time: today ? night : day, startDate: date } }]] });
export const HIS_DAY: Scn[] = [
  ...both("ZD", "The day he said stays in the name", [
    ...(["email Josh about Friday", "email Josh re Friday", "email Josh regarding Friday", "email Josh about this Friday", "text Kim about Friday night"] as const).map((line): [string, () => Partial<Scn>] => [line, () => ({ add: [task(new RegExp(`^${line}$`, "i"), { due: null })] })]),
    ...(["finish Friday's report", "write up Friday's plan"] as const).map((line): [string, (t: boolean) => Partial<Scn>] => [line, (t) => ({ add: [task(new RegExp(`^${line}$`, "i"), { due: t ? FRI : NEXT })] })]),
    ["send Friday's film to Kim by Monday", () => ({ add: [task(/^send friday's film to kim$/i, { due: MON4 })] })], ["email Josh tomorrow about Friday", () => ({ add: [task(/^email josh about friday$/i, { due: SAT })] })],
    ["remind me at 9 to email Josh about Friday", (t) => clock(FRI, "09:00", "21:00")(t, /^email josh about friday$/i)], ["remind me in an hour to text Kim about Friday", (t) => clock(FRI, "01:10", "11:00")(t, /^text kim about friday$/i)],
    ["call Kim at 3 about Friday", () => ({ add: [ev(/^call kim about friday$/i, FRI, "15:00")] })], ["remind me to call Kim about Friday at 9", () => clock(NEXT, "09:00")(true, /^call kim$/i)],
  ]),
  ...both("ZE", "Said about today, and not the date asked for", [
    ["note: today is the big one", () => ({ add: [["note", /today is the big one/i, {}]] })], ["note: Friday is the big one", () => ({ add: [["note", /friday is the big one/i, {}]] })], ["rest day today", () => ({ add: [["event", /^rest day$/i, { date: FRI }]] })], ["day off today", () => ({ add: [["event", /^day off$/i, { date: FRI }]] })], ["today's 3pm practice is at the gym", () => ({ ask: true, anyNew: true, never: /Friday, January 1, 2027/ })],
    ...["what's the day today", "what day is it again", "date today", "what day of the week is today", "today is the 1st right"].map((line): [string, () => Partial<Scn>] => [line, () => ({ says: /Friday, January 1, 2027/ })]),
  ]),
];
