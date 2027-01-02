// A SUM, WORKED OUT IN CODE (Dave, 26 December 2026: "Think about it all now give it all the ability to do everything now."). A percentage, a tip,
// a bill split, arithmetic, one unit in another. None of it needs a model or a record, and a number worked out by arithmetic is never a guess, so
// it answers with the AI on, off or out of reach. What it cannot parse whole it leaves alone. Pure.
import { lineCase } from "../../shared/casing";

const N = "\\$?\\s?(\\d[\\d,]*(?:\\.\\d+)?|\\.\\d+)(k)?";
const num = (s: string, k?: string) => Number(s.replace(/,/g, "")) * (k ? 1000 : 1);
/** "1,234.5", never more than two places. */
const show = (n: number) => (Math.round((n + Number.EPSILON) * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const cash = (n: number) => "$" + (Math.round((n + Number.EPSILON) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---- ONE UNIT IN ANOTHER ----

interface Unit { names: string; kind: "length" | "weight" | "volume" | "time" | "speed" | "temp"; per: number; one: string; many: string }
const UNITS: Unit[] = [
  { names: "miles?|mi", kind: "length", per: 1609.344, one: "Mile", many: "Miles" }, { names: "kilomet(?:er|re)s?|kms?|k", kind: "length", per: 1000, one: "Kilometer", many: "Kilometers" },
  { names: "met(?:er|re)s?|m", kind: "length", per: 1, one: "Meter", many: "Meters" }, { names: "centimet(?:er|re)s?|cms?", kind: "length", per: 0.01, one: "Centimeter", many: "Centimeters" }, { names: "millimet(?:er|re)s?|mm", kind: "length", per: 0.001, one: "Millimeter", many: "Millimeters" },
  { names: "yards?|yds?", kind: "length", per: 0.9144, one: "Yard", many: "Yards" }, { names: "feet|foot|ft", kind: "length", per: 0.3048, one: "Foot", many: "Feet" }, { names: "inch(?:es)?|in", kind: "length", per: 0.0254, one: "Inch", many: "Inches" },
  { names: "pounds?|lbs?", kind: "weight", per: 453.59237, one: "Pound", many: "Pounds" }, { names: "kilograms?|kilos?|kgs?", kind: "weight", per: 1000, one: "Kilogram", many: "Kilograms" }, { names: "grams?|g", kind: "weight", per: 1, one: "Gram", many: "Grams" },
  { names: "ounces?|oz", kind: "weight", per: 28.349523125, one: "Ounce", many: "Ounces" }, { names: "stones?", kind: "weight", per: 6350.29318, one: "Stone", many: "Stone" }, { names: "tons?", kind: "weight", per: 907184.74, one: "Ton", many: "Tons" },
  { names: "(?:fl\\.? ?|fluid )(?:oz|ounces?)|ounces?|oz", kind: "volume", per: 29.5735295625, one: "Ounce", many: "Ounces" }, { names: "cups?", kind: "volume", per: 236.5882365, one: "Cup", many: "Cups" }, { names: "tablespoons?|tbsps?", kind: "volume", per: 14.78676478125, one: "Tablespoon", many: "Tablespoons" },
  { names: "teaspoons?|tsps?", kind: "volume", per: 4.92892159375, one: "Teaspoon", many: "Teaspoons" }, { names: "pints?", kind: "volume", per: 473.176473, one: "Pint", many: "Pints" }, { names: "quarts?", kind: "volume", per: 946.352946, one: "Quart", many: "Quarts" },
  { names: "gallons?|gals?", kind: "volume", per: 3785.411784, one: "Gallon", many: "Gallons" }, { names: "millilit(?:er|re)s?|mls?", kind: "volume", per: 1, one: "Milliliter", many: "Milliliters" }, { names: "lit(?:er|re)s?|l", kind: "volume", per: 1000, one: "Liter", many: "Liters" },
  { names: "seconds?|secs?", kind: "time", per: 1, one: "Second", many: "Seconds" }, { names: "minutes?|mins?", kind: "time", per: 60, one: "Minute", many: "Minutes" }, { names: "hours?|hrs?", kind: "time", per: 3600, one: "Hour", many: "Hours" },
  { names: "days?", kind: "time", per: 86400, one: "Day", many: "Days" }, { names: "weeks?", kind: "time", per: 604800, one: "Week", many: "Weeks" },
  { names: "mph|miles (?:an|per) hour", kind: "speed", per: 0.44704, one: "Mph", many: "Mph" }, { names: "kph|km\\/?h|kilometers (?:an|per) hour", kind: "speed", per: 0.277777778, one: "Km/h", many: "Km/h" },
  { names: "(?:degrees? )?(?:fahrenheit|f)", kind: "temp", per: 0, one: "Fahrenheit", many: "Fahrenheit" }, { names: "(?:degrees? )?(?:celsius|centigrade|c)", kind: "temp", per: 1, one: "Celsius", many: "Celsius" },
];
const ANY = `(${UNITS.map((u) => u.names).sort((a, b) => b.length - a.length).join("|")})`;
const fits = (said: string) => UNITS.filter((u) => new RegExp(`^(?:${u.names})$`).test(said));
const CONVERT = [new RegExp(`^(?:convert |change |what is |how much is |what are )?${N} ?${ANY} (?:to|in|into|as|equals how many) ${ANY}$`), new RegExp(`^how many ${ANY} (?:is|are|in|are in|is in|are there in|make|equals?) (?:${N}|an?|one) ?${ANY}$`)];
function convert(q: string): string[] | null {
  const a = CONVERT[0]!.exec(q), b = a ? null : CONVERT[1]!.exec(q);
  if (!a && !b) return null;
  const n = a ? num(a[1]!, a[2]) : b![2] ? num(b![2], b![3]) : 1, froms = fits((a ? a[3] : b![4])!), tos = fits((a ? a[4] : b![1])!);
  const pair = froms.flatMap((f) => tos.filter((t) => t.kind === f.kind && t !== f).map((t) => [f, t] as const))[0];
  if (!pair) return null;
  const [f, t] = pair, out = f.kind === "temp" ? (f.per ? n * 9 / 5 + 32 : (n - 32) * 5 / 9) : n * f.per / t.per;
  // A tiny answer keeps the digits that make it one.
  const said = Math.abs(out) > 0 && Math.abs(out) < 0.01 ? Number(out.toPrecision(2)).toString() : show(out);
  return [`${show(n)} ${n === 1 ? f.one : f.many} Is ${said} ${said === "1" ? t.one : t.many}`];
}

// ---- PERCENT, TIP, SPLIT ----

const PCT = new RegExp(`^(?:what is |how much is |calculate )?(\\d+(?:\\.\\d+)?) ?(?:%|percent) (?:of|off(?: of)?) ${N}$`);
const TIP = new RegExp(`^(?:(?:what is |how much is |calculate |figure (?:out )?)?(?:the |a )?(?:(\\d{1,2})(?:%| percent) )?tip|(?:how much|what) (?:do i|should i|to) tip) (?:on|for) (?:a )?${N}(?: (?:dollars?|bill|check|dinner|lunch|meal))*$`);
const SPLIT = new RegExp(`^(?:what is |how much is )?(?:split |divide )?${N}(?: dollars?| bucks?)? (?:split )?(?:(\\d{1,2}|two|three|four|five|six|seven|eight|ten) ways|(?:between|among|by) (\\d{1,2}|two|three|four|five|six|seven|eight|ten)(?: people| of us)?)$`);
const PEOPLE: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 };
function shares(q: string, dollars: boolean): string[] | null {
  const p = PCT.exec(q);
  if (p) {
    const of = num(p[2]!, p[3]), part = of * Number(p[1]) / 100, put = dollars ? cash : show;
    return / off(?: of)? /.test(q) ? [`${p[1]}% off ${put(of)} Is ${put(of - part)}`, `You Save ${put(part)}`] : [`${p[1]}% of ${put(of)} Is ${put(part)}`];
  }
  const t = TIP.exec(q);
  if (t) {
    const bill = num(t[2]!, t[3]), one = (n: number) => `${n}% Is ${cash(bill * n / 100)}, ${cash(bill * (1 + n / 100))} in All`;
    return t[1] ? [`Tip on ${cash(bill)} · ${one(Number(t[1]))}`] : [`Tip on ${cash(bill)}`, ...[15, 18, 20].map(one)];
  }
  const s = SPLIT.exec(q), ways = s ? Number(s[3] ?? s[4]) || PEOPLE[(s[3] ?? s[4])!]! : 0;
  return s && ways > 1 ? [`${cash(num(s[1]!, s[2]) / ways)} Each`, `${cash(num(s[1]!, s[2]))} Split ${ways} Ways`] : null;
}

// ---- ARITHMETIC ----

/** "240 plus 15%" is the 240 and fifteen percent more: a percent after a plus or a minus is of what stands before it. */
function work(words: string): number | null {
  const said = words.replace(/\u2212/g, "-"), toks = said.replace(/[$,]/g, "").replace(/(\d)\s*%/g, "$1%").match(/\d+(?:\.\d+)?%?|\.\d+%?|[-+*/^()]/g);
  if (!toks || toks.join("") !== said.replace(/[$,\s]/g, "")) return null;
  let i = 0;
  const atom = (): number => {
    const t = toks[i++];
    if (t === "(") { const v = sum(); if (toks[i++] !== ")") throw 0; return v; }
    if (t === "-") return -atom();
    if (!t || !/^[.\d]/.test(t)) throw 0;
    return t.endsWith("%") ? Number(t.slice(0, -1)) / 100 : Number(t);
  };
  const power = (): number => { const a = atom(); return toks[i] === "^" ? (i++, a ** power()) : a; };
  const product = (): number => { let a = power(); while (toks[i] === "*" || toks[i] === "/") { const op = toks[i++], b = power(); a = op === "*" ? a * b : a / b; } return a; };
  const sum = (): number => {
    let a = product();
    while (toks[i] === "+" || toks[i] === "-") { const op = toks[i++], pct = /%$/.test(toks[i] ?? "") && !/[*/^]/.test(toks[i + 1] ?? ""), b = product(), by = pct ? a * b : b; a = op === "+" ? a + by : a - by; }
    return a;
  };
  try { const v = sum(); return i === toks.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
const SAID: [RegExp, string][] = [[/ ?\b(?:multiplied by|times|x)\b ?|(?<=\d) ?x ?(?=\d)|×/g, " * "], [/\b(?:divided by|over)\b|÷/g, " / "], [/\bplus\b/g, " + "], [/\bminus\b|\bless\b|(?<=[\d)%]) -(?= [\d($.])/g, " \u2212 "], [/\bpercent\b/g, "%"], [/\bsquared\b/g, " ^ 2"], [/\bcubed\b/g, " ^ 3"], [/\bto the power of\b/g, " ^ "]];
const PART: [RegExp, number][] = [[/^(?:what is )?(?:a |one )?half of (.+)$/, 1 / 2], [/^(?:what is )?(?:a |one )?third of (.+)$/, 1 / 3], [/^(?:what is )?(?:a |one )?quarter of (.+)$/, 1 / 4], [/^(?:what is )?(?:double|twice) (.+)$/, 2]];
function arithmetic(q: string, dollars: boolean): string[] | null {
  const put = dollars ? cash : show;
  for (const [re, by] of PART) { const m = re.exec(q), n = m && new RegExp(`^${N}$`).exec(m[1]!); if (n) return [put(num(n[1]!, n[2]) * by)]; }
  const root = new RegExp(`^(?:what is )?(?:the )?square root of ${N}$`).exec(q);
  if (root) return [show(Math.sqrt(num(root[1]!, root[2])))];
  const asked = /^(?:what is|how much is|calculate|solve|add up|work out)\s+/.exec(q), words = SAID.reduce((s, [re, to]) => s.replace(re, to), q.slice(asked?.[0].length ?? 0)).trim();
  // "10/12", "7-3", "5-7" and "555-1212" are a day, a score, two hours and a number to ring. A sum is asked for, or has its sign standing by itself.
  if (!/\d/.test(words) || !/[+*/^\u2212-]/.test(words) || (!asked && !/\d\s+[+*/\u2212-]\s+[\d($.]|\*/.test(words)) || (/^\d{1,2}\s?\/\s?\d{1,2}$/.test(words) && !/ (?:divided by|over) | \/ |÷/.test(q))) return null;
  const v = work(words);
  return v === null ? null : [put(v), `${lineCase(words.replace(/\s*\*\s*/g, " × ").replace(/\s*\/\s*/g, " ÷ ").replace(/\s{2,}/g, " "))}`];
}

// ---- SAID AS PEOPLE SAY IT (2 January 2027) ----
//
// "The hotel was 640, split it 4 ways" was "Got it", and "how much is that each for 4 of us", said after it, was answered with his bills. "60 a lesson and I do 12 lessons, how
// much is that", and how long it is from one clock to another, were past it too.
const COUNT = "(\\d{1,3}|two|three|four|five|six|seven|eight|ten)", SAY_EACH = "(?:how much (?:is|would) (?:that|it)(?: be)?|what is (?:that|it)|that is how much|how much)";
const BILL_SPLIT = [new RegExp(`^(?:the |my |our |a )?[a-z][a-z' -]{1,30}? (?:was|is|came to|comes to|cost|costs) ${N}(?: dollars?| bucks?)?[,;. ]+(?:so |and )?(?:split (?:it|that) |divide (?:it|that) )(?:(?:up )?(?:between|among|by) )?${COUNT}(?: ways| people| of us)?$`),
  new RegExp(`^(?:split|divide) (?:the |my |our |a )?[a-z][a-z' -]{1,30}? (?:(?:between|among|by) )?${COUNT}(?: ways| people| of us)?[,;. ]+(?:it|that) (?:was|is|came to|comes to|cost|costs) ${N}(?: dollars?| bucks?)?$`),
  new RegExp(`^(?:the |my |our |a )?[a-z][a-z' -]{1,30}? (?:was|is|came to|comes to|cost|costs) ${N}(?: dollars?| bucks?)?[,;. ]+(?:so |and )?${SAY_EACH} each (?:for|with|between|among|if (?:there are|it is)) ${COUNT}(?: of us| people| ways)?$`)];
const EACH_OF = new RegExp(`^(?:(?:if |so |say )?(?:i |we )?(?:charge|get|make|pay|am paid|got|earn|sell(?: them)? (?:for|at)) )?${N}(?: dollars?| bucks?)? (?:a|an|per|each|for each|every) ([a-z]+)[,;. ]+(?:and |times |for |with |at |if )?(?:(?:i |we )?(?:do|did|teach|taught|sell|sold|have|had|work|worked|run|ran|book|booked|give|gave) )?${COUNT} (?:of them|[a-z]+)(?:[,;. ]+(?:so )?(?:${SAY_EACH}|what does that (?:come|add up) to|total)(?: total| altogether| in all)?)?$`);
const AT_EACH = new RegExp(`^(?:what is |how much is |how much are |how much would )?${COUNT} [a-z]+ (?:at|for|times) ${N}(?: dollars?| bucks?)? (?:each|apiece|a piece|per [a-z]+|an? [a-z]+)(?: be)?$`);
const SPAN = /^(?:how (?:long|many hours|much time) (?:is (?:it|that|there)|are there) (?:from|between)|what is the time between) (\d{1,2})(?::(\d{2}))? ?(am|pm)? (?:to|until|till|and) (\d{1,2})(?::(\d{2}))? ?(am|pm)?$/;
const many = (w: string) => Number(w) || PEOPLE[w]!;
function plainly(q: string): string[] | null {
  for (const [i, re] of BILL_SPLIT.entries()) {
    const m = re.exec(q), total = m && (i === 1 ? num(m[2]!, m[3]) : num(m[1]!, m[2])), ways = m ? many(i === 1 ? m[1]! : m[3]!) : 0;
    if (total && ways > 1) return [`${cash(total / ways)} Each`, `${cash(total)} Split ${ways} Ways`];
  }
  const e = EACH_OF.exec(q), a = e ? null : AT_EACH.exec(q), one = e ? num(e[1]!, e[2]) : a ? num(a[2]!, a[3]) : 0, n = e ? many(e[4]!) : a ? many(a[1]!) : 0;
  if (one && n) return [cash(one * n), `${n} \u00d7 ${cash(one)}`];
  const s = SPAN.exec(q);
  if (!s) return null;
  // With no morning or evening said, the second is the next time that clock comes round after the first.
  const at = (h: string, m: string | undefined, half: string | undefined) => (Number(h) % 12 + (half === "pm" ? 12 : 0)) * 60 + Number(m ?? 0), from = at(s[1]!, s[2], s[3] ?? s[6]), to = at(s[4]!, s[5], s[6] ?? s[3]), day = s[3] || s[6] ? 1440 : 720;
  if (Number(s[1]) > 23 || Number(s[4]) > 23) return null;
  const mins = (((to - from) % day) + day) % day, h = Math.floor(mins / 60), left = mins % 60;
  return mins ? [[h ? `${h} ${h === 1 ? "Hour" : "Hours"}` : "", left ? `${left} ${left === 1 ? "Minute" : "Minutes"}` : ""].filter(Boolean).join(" ")] : null;
}

/** What a sum comes to, in the app's own words. Null: it is not one, or not one that reads whole. */
export function sum(question: string): string[] | null {
  const q = question.replace(/^(?:hey |ok |so )*/, "").replace(/\s+/g, " ").trim(), dollars = /\$|\bdollars?\b|\bbucks\b/.test(q);
  return /\d|\b(?:half|third|quarter|a|an|one)\b/.test(q) ? convert(q) ?? shares(q, dollars) ?? plainly(q) ?? arithmetic(q, dollars) : null;
}
