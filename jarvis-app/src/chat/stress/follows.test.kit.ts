// WHAT HE SAYS NEXT (2 January 2027): about a list he has just put in, about one the AI has just put to him, lines typed under each other, names that only
// point back, questions about more than one day, and lists that are not tasks.
import type { Exp, Scn } from "./run.test.kit";
import { answers, calls } from "./run.test.kit";
const task = (name: RegExp, f: Record<string, unknown> = {}): Exp => ["task", name, { done: false, ...f }];
const ev = (name: RegExp, date: string, start?: string, f: Record<string, unknown> = {}): Exp => ["event", name, { date, ...(start ? { start } : {}), ...f }];
const money = (name: RegExp, cents: number): Exp => ["money_tx", name, { amountCents: cents }];
const OK = { tap: /^Approve/ }, TOM = "2026-12-27", MON = "2026-12-28", TUE = "2026-12-29", FRI = "2027-01-01";
const THREE = "Buy cones\nCall the printer\nOrder jerseys", [C, P, J] = [/^buy cones$/i, /^call the printer$/i, /^order jerseys$/i];
const SIX = (tail = "Want me to add them?") => answers(`Here are six things you could do next:\n\n1. Buy cones\n2. Call the printer\n3. Order jerseys\n4. Email the umpires\n5. Fix the net\n6. Print the roster\n\n${tail}`);
const on = { ways: ["on"] as Scn["ways"] };
const S = (id: string, g: string, t: string, turns: Scn["turns"], rest: Partial<Scn>): Scn => ({ id, g, t, turns, ...rest });
const A = "After a list he typed", B = "Lines under each other", D = "After the AI's own list", N = "Names that point back", Q = "More than one day", M = "Lists that are not tasks";
export const FOLLOWS: Scn[] = [
  // ---- after a list ----
  S("NA01", A, "take the second one off", [THREE, "take the second one off", { maybe: /^Delete/ }], { add: [task(C), task(J)] }),
  S("NA02", A, "the first one is for tomorrow", [THREE, "the first one is for tomorrow"], { add: [task(C, { due: TOM }), task(P), task(J)] }),
  S("NA03", A, "call the printer is done", [THREE, "call the printer is done"], { add: [task(C), ["task", P, { done: true }], task(J)] }),
  S("NA04", A, "move the last one to friday", [THREE, "move the last one to friday"], { add: [task(C), task(P), task(J, { due: FRI })] }),
  S("NA05", A, "change jerseys to uniforms", [THREE, "change jerseys to uniforms"], { add: [task(C), task(P), task(/^order uniforms$/i)] }),
  S("NA06", A, "delete all of those", [THREE, "delete all of those", { maybe: /^(Approve|Delete)/ }], { add: [] }),
  S("NA07", A, "add one more", [THREE, "and wash the van"], { add: [task(C), task(P), task(J), task(/^wash the van$/i)] }),
  S("NA08", A, "make them all due tomorrow", [THREE, "make them all due tomorrow"], { add: [task(C, { due: TOM }), task(P, { due: TOM }), task(J, { due: TOM })] }),
  S("NA09", A, "the first two are for monday", [THREE, "the first two are for monday"], { add: [task(C, { due: MON }), task(P, { due: MON }), task(J)] }),
  S("NA10", A, "did the first two", [THREE, "did the first two"], { add: [["task", C, { done: true }], ["task", P, { done: true }], task(J)] }),
  S("NA11", A, "undo", [THREE, "undo"], { add: [] }),
  S("NA12", A, "never mind the printer", [THREE, "never mind the printer", { maybe: /^(Approve|Delete|Take)/ }], { add: [task(C), task(J)] }),
  S("NA13", A, "what did I just add", [THREE, "what did I just add"], { add: [task(C), task(P), task(J)], says: /Buy Cones/ }),
  S("NA14", A, "thanks", [THREE, "thanks"], { add: [task(C), task(P), task(J)] }),
  S("NA15", A, "same list again", [THREE, THREE], { add: [task(C), task(P), task(J)], says: /Already/ }),
  // ---- lines under each other ----
  S("NB01", B, "a day, and two things on it", ["Tomorrow I have dentist at 3\nand pick up Ryan at 5"], { add: [ev(/^dentist$/i, TOM, "15:00"), ev(/pick up ryan/i, TOM, "17:00")] }),
  S("NB02", B, "two things he spent", ["spent 45 on cones\nspent 12 on lunch"], { add: [money(/cones/i, 4500), money(/lunch/i, 1200)] }),
  S("NB03", B, "a number and a task", ["Kim's number is 555-201-9999\nbuy cones"], { add: [task(C)], change: [["person", /kim lee/i, { phone: /555.?201.?9999/ }]] }),
  S("NB04", B, "a question and a task", ["what's tomorrow\nadd buy cones"], { add: [task(C)], says: /Session with Kim/ }),
  S("NB05", B, "two reminders", ["remind me to call mom tomorrow at 8am\nremind me to call dad tomorrow at 9am"], { add: [["task", /call mom/i, { reminder: { time: "08:00", startDate: TOM } }], ["task", /call dad/i, { reminder: { time: "09:00", startDate: TOM } }]] }),
  S("NB06", B, "two events with a gap", ["lunch with Kim tomorrow at noon\n\ndinner with the Lees friday at 7"], { add: [ev(/lunch with kim/i, TOM, "12:00"), ev(/dinner with the lees/i, FRI, "19:00")] }),
  S("NB07", B, "one sentence he broke in two", ["dentist\ntuesday at 3pm"], { add: [ev(/^dentist$/i, TUE, "15:00")] }),
  S("NB08", B, "one sentence, broken after to", ["remind me to call Kim\ntomorrow at 9am"], { add: [["task", /call kim/i, { reminder: { time: "09:00", startDate: TOM } }]] }),
  S("NB09", B, "a cancel and an add", ["cancel dinner with Marco\nbuy cones", { maybe: /^(Approve|Cancel|Delete)/ }], { add: [task(C)], remove: [/dinner with marco/i] }),
  S("NB10", B, "done and new", ["I called the plumber\nbuy cones"], { add: [task(C)], change: [["task", /call the plumber/i, { done: true }]] }),
  S("NB11", B, "thanks, then a task", ["thanks\nbuy cones"], { add: [task(C)] }),
  S("NB12", B, "a note over lines", ["write this down:\ncones are in the shed\nthe code is 4411"], { add: [["note", /./, { blocks: /shed[\s\S]*4411/i }]] }),
  S("NB13", B, "a text to somebody over lines", ["text Kim:\nrunning late\nstart without me"], { add: [], ask: true }),
  S("NB14", B, "four, every kind", ["dentist tuesday at 3pm\nbuy cones\nspent 20 on gas\nremind me to call mom tomorrow at 8am"], { add: [ev(/^dentist$/i, TUE, "15:00"), task(C), money(/gas/i, 2000), ["task", /call mom/i, { reminder: { time: "08:00", startDate: TOM } }]] }),
  S("NB15", B, "a list with no marks after a lead", ["I need to\nbuy cones\ncall the printer"], { add: [task(C), task(P)] }),
  S("NB16", B, "for today, with a lead", ["today:\nbuy cones\ncall the printer"], { add: [task(C, { due: "2026-12-26" }), task(P, { due: "2026-12-26" })] }),
  // ---- after the AI's own list ----
  S("ND01", D, "add the second one for tomorrow", [{ model: [SIX()] }, "give me ideas for opening day", "add the second one for tomorrow"], { ...on, add: [task(P, { due: TOM })] }),
  S("ND02", D, "just the printer", [{ model: [SIX()] }, "give me ideas for opening day", "just the printer"], { ...on, add: [task(P)] }),
  S("ND03", D, "not the jerseys", [{ model: [SIX()] }, "give me ideas for opening day", "add them but not the jerseys"], { ...on, add: [C, P, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n)) }),
  S("ND04", D, "one and four", [{ model: [SIX()] }, "give me ideas for opening day", "1 and 4"], { ...on, add: [task(C), task(/^email the umpires$/i)] }),
  S("ND05", D, "the last two", [{ model: [SIX()] }, "give me ideas for opening day", "the last two"], { ...on, add: [task(/^fix the net$/i), task(/^print the roster$/i)] }),
  S("ND06", D, "no", [{ model: [SIX()] }, "give me ideas for opening day", "no"], { ...on, add: [], ask: true }),
  S("ND07", D, "yes please", [{ model: [SIX()] }, "give me ideas for opening day", "yes please"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n)) }),
  S("ND08", D, "yeah add em", [{ model: [SIX()] }, "give me ideas for opening day", "yeah add em"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n)) }),
  S("ND09", D, "put those on my list", [{ model: [SIX()] }, "give me ideas for opening day", "put those on my list"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n)) }),
  S("ND10", D, "twice", [{ model: [SIX()] }, "give me ideas for opening day", "add them all", { model: [answers("They are on your list already.")] }, "add them all"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n)) }),
  S("ND11", D, "then the day for all of them", [{ model: [SIX()] }, "give me ideas for opening day", "add them all", "make them all due friday"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n, { due: FRI })) }),
  S("ND12", D, "no asking in it", [{ model: [SIX("Those are the big ones.")] }, "what am I forgetting for opening day", "add them"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n)) }),
  S("ND13", D, "a new thing, not the list", [{ model: [SIX()] }, "give me ideas for opening day", "buy milk for the coaches tomorrow"], { ...on, add: [task(/buy milk for the coaches/i, { due: TOM })] }),
  S("ND14", D, "a list of who, no offer", [{ model: [answers("Three people asked about camp:\n1. Jesse Reed\n2. Marco Diaz\n3. Kim Lee")] }, "who asked about camp again", { model: [answers("Which of them do you mean?")] }, "add the first two"], { ...on, add: [], ask: true, anyNew: true }),
  // ---- names that point back ----
  S("NN01", N, "put the jobs on my list", ["put the jobs on my list"], { add: [], ask: true }),
  S("NN02", N, "put everything on my list", ["put everything on my list"], { add: [], ask: true }),
  S("NN03", N, "add the important ones", ["add the important ones to my list"], { add: [], ask: true }),
  S("NN04", N, "save the steps", ["save the steps"], { add: [], ask: true }),
  S("NN05", N, "go through it all", ["go through everything we said about opening day and put the jobs on my list"], { add: [], ask: true }),
  S("NN06", N, "a real one with those words", ["sort the things in the garage"], { add: [task(/^sort the things in the garage$/i)] }),
  S("NN07", N, "the cones, a thing", ["put cones on my list"], { add: [task(/^cones$/i)] }),
  S("NN08", N, "one there already, two new", ["add buy milk, eggs and bread to my list"], { add: [task(/^eggs$/i), task(/^bread$/i)], says: /Already/ }),
  // ---- more than one day ----
  S("NQ01", Q, "tomorrow and monday", ["what do I have tomorrow and monday"], { says: /Session with Kim[\s\S]*Team Practice/ }),
  S("NQ02", Q, "between", ["what's on between sunday and monday"], { says: /Session with Kim[\s\S]*Team Practice/ }),
  S("NQ03", Q, "monday through wednesday", ["what do I have monday through wednesday"], { says: /Team Practice/, never: /Session with Kim/ }),
  S("NQ04", Q, "free tomorrow or monday", ["am I free tomorrow or monday"], { says: /Session with Kim[\s\S]*Team Practice/ }),
  // ---- lists that are not tasks ----
  S("NM01", M, "games to the calendar", ["games:\nsaturday 10am vs Lions\nsunday 2pm vs Bears"], { add: [["event", /lions/i, { date: "2027-01-02", start: "10:00" }], ["event", /bears/i, { date: TOM, start: "14:00" }]] }),
  S("NM02", M, "what he spent, on lines", ["gas 40\nlunch 12\ncones 45"], { add: [money(/gas/i, 4000), money(/lunch/i, 1200), money(/cones/i, 4500)] }),
  S("NM05", M, "under a heading for money", ["spent today:\n- gas 40\n- $12 lunch\n- 45 on cones"], { add: [money(/gas/i, 4000), money(/lunch/i, 1200), money(/cones/i, 4500)] }),
  S("NM06", M, "numbers that are no money", ["practice 40\ngame 60"], { add: [], ask: true }),
  S("NA16", A, "never mind the second one", [THREE, "never mind the second one", { maybe: /^Delete/ }], { add: [task(C), task(J)] }),
  S("NA17", A, "what was the second one", [THREE, "what was the second one"], { add: [task(C), task(P), task(J)], says: /Call the Printer · No Date/ }),
  S("NA18", A, "move the second one to an hour", [THREE, "move the second one to 3 tomorrow"], { add: [task(C), ["task", P, { reminder: { time: "15:00", startDate: TOM } }], task(J)] }),
  S("NA19", A, "remove the last two", [THREE, "remove the last two", { maybe: /^Delete/ }], { add: [task(C)] }),
  S("NB17", B, "a number, and, a task", ["Kim's number is 555-201-9999 and buy cones"], { add: [task(C)], change: [["person", /kim lee/i, { phone: /^555.?201.?9999$/ }]] }),
  S("NB18", B, "a task, then an email", ["buy cones. Kim's email is kim2@example.com"], { add: [task(C)], change: [["person", /kim lee/i, { email: /^kim2@example.com$/ }]], ask: true }),
  S("NB19", B, "something to know, and a task", ["Kim likes oat milk. buy cones"], { add: [["brain_memory", /./, { text: /oat milk$/i }], task(C)] }),
  S("NM03", M, "his week", ["monday film at 9am\ntuesday lift at 7am\nfriday game at 6pm"], { add: [ev(/film/i, MON, "09:00"), ev(/lift/i, TUE, "07:00"), ev(/game/i, FRI, "18:00")] }),
  S("NM04", M, "ingredients under a name stay with the name", ["chili:\nbeans\nbeef\ntomatoes"], { add: [task(/^beans$/i), task(/^beef$/i), task(/^tomatoes$/i)], ask: true, anyNew: true }),
  // ---- "too" on the end joins it on to the last one ----
  S("NT01", A, "the same thing, for another day too", ["buy cones", "buy cones for Saturday too"], { add: [task(C), task(C, { due: "2027-01-02" })] }),
  S("NT02", A, "and for somebody else as well", ["buy cones", "buy cones for the 10U kids as well"], { add: [task(C), task(/^buy cones for the 10U kids$/i)] }),
  S("NT03", A, "money, twice", ["spent 20 on gas", "spent 12 on coffee too"], { add: [money(/^gas$/i, 2000), money(/^coffee$/i, 1200)] }),
  S("NT04", A, "two on one day", ["dentist friday at 3pm", "haircut friday at 5pm too"], { add: [ev(/^dentist$/i, FRI, "15:00"), ev(/^haircut$/i, FRI, "17:00")] }),
  S("NT06", A, "the same thing for another day too, two lines later", ["buy cones", "call the printer", "buy cones for Saturday too"], { add: [task(C), task(P), task(C, { due: "2027-01-02" })] }),
  S("NT05", A, "one he has already, with a day, said after something else", ["buy tape tomorrow", "call the plumber tomorrow too"], { add: [task(/^buy tape$/i, { due: TOM })], change: [["task", /^call the plumber$/i, { due: TOM }]] }),
  // ---- turned down ----
  S("NR01", A, "nah just forget it, right after", ["buy cones", "nah just forget it"], { add: [] }),
  S("NR02", A, "never mind all that", [THREE, "never mind all that"], { add: [] }),
  S("NR03", A, "forget I said anything, with nothing just done", ["forget I said anything"], { add: [] }),
  S("NR04", A, "nvm forget it, with nothing just done", ["nvm forget it"], { add: [] }),
  S("NR05", D, "skip it, said to an offer", [{ model: [SIX()] }, "give me ideas for opening day", "skip it"], { ...on, add: [] }),
  S("NR06", D, "nah just forget it, said to an offer", [{ model: [SIX()] }, "give me ideas for opening day", "nah just forget it"], { ...on, add: [] }),
  S("NR07", D, "sure, throw them on there", [{ model: [SIX()] }, "give me ideas for opening day", "sure throw them on there"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n)) }),
  S("NR08", D, "add them all for friday", [{ model: [SIX()] }, "give me ideas for opening day", "add them all for friday"], { ...on, add: [C, P, J, /^email the umpires$/i, /^fix the net$/i, /^print the roster$/i].map((n) => task(n, { due: FRI })) }),
];
void calls; void OK;
