// "THAT ONE", "THE SECOND ONE", "BOTH" (Dave's order, 26 December 2026, item 6: "It resolves references and corrections from context"). The
// words that name a thing by where it stood in what was just shown, and never by its name. What was shown is on the line that showed it
// (`provenance.refs`), so this holds after a reload and on his other device, with the AI on or off.
//
// Never a guess: "it" with three things on the screen is not known, and the caller asks. Pure.
import type { ChatMessage } from "./ChatService";
import { actOf, askOf } from "./ask";

export interface Shown { kind: string; id: string; label: string }

/** What a card that is still his to answer, or that he left alone, was about: "Cancel Dinner with Marco?", and "no, move it to 8" is about that dinner. */
function carded(m: ChatMessage): Shown[] {
  const a = askOf(m), c = a && a.kind !== "suggestion" ? actOf(a.act) : null;
  switch (c?.kind) {
    case "delete_tasks": return c.tasks.map((t) => ({ kind: "task", id: t.id, label: t.was.text }));
    case "update_task": return [{ kind: "task", id: c.taskId, label: c.title }];
    case "move_event": return [{ kind: "event", id: c.id, label: c.was.title }];
    case "cancel_events": return c.events.map((e) => ({ kind: "event", id: e.id, label: e.was.title }));
    case "edit": return c.items.map((i) => ({ kind: c.of, id: i.id, label: i.title }));
    case "delete_record": return [{ kind: c.of, id: c.id, label: c.title }];
    case "restore": return [{ kind: c.of === "reminder" ? "task" : c.of, id: c.id, label: c.title }];
    case "pay_bill": return [{ kind: "bill", id: c.id, label: c.vendor }];
    case "draft_message": return c.personId ? [{ kind: "person", id: c.personId, label: c.name }] : [];
    default: return [];
  }
}

const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const CARD = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const nth = (w: string): number => {
  const l = w.toLowerCase(), o = ORD.indexOf(l), c = CARD.indexOf(l);
  return o >= 0 ? o + 1 : c >= 0 ? c + 1 : Number(/^#?(\d{1,2})(?:st|nd|rd|th)?$/.exec(l)?.[1] ?? 0);
};
const O = `(?:${ORD.join("|")}|\\d{1,2}(?:st|nd|rd|th))`, C = `(?:${CARD.join("|")}|\\d{1,2})`;
const THING = "(?:\\s+(?:ones?|tasks?|events?|reminders?|notes?|items?|things?|bills?|decisions?|people|of (?:them|those|these)|on the list))*";

/** A PLACE IN A LIST, in any of his words for one: "the second one", "the last two", "number 3", "all of those", "both". For a reader that has to find it inside a line;
 *  what it comes to is `pointsAt`'s. */
export const PLACE = `(?:(?:(?:the|my)\\s+)?(?:very\\s+)?(?:${ORD.join("|")}|last|top|bottom|\\d{1,2}(?:st|nd|rd|th))\\s+(?:(?:couple(?:\\s+of)?|${C})(?:\\s+(?:of\\s+(?:them|those|these)|ones|tasks|things|items|events|reminders))?|ones?|tasks?|things?|items?|events?|reminders?)|(?:number\\s+|#)${C}|numbers\\s+${C}(?:\\s+and\\s+${C})+|(?:both|all(?:\\s+${C})?)\\s+(?:of\\s+)?(?:them|those|these)|(?:them|those|these)\\s+(?:all|both)|both)`;

/** Which of `n` things the words point at, counted from 0. null: they point at nothing, so they are a name. []: they point past what is there. */
export function pointsAt(words: string, n: number): number[] | null {
  const t = words.trim().toLowerCase().replace(/[.!?]+$/, "").replace(/^(?:just|only|to)\s+/, "")
    .replace(/^(?:that|this) (first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|\d{1,2}(?:st|nd|rd|th))\b/, "the $1")
    .replace(/^(?:the )?one (?:at )?(?:number |#)(\d{1,2})$/, "number $1")
    // "Them all", "those both" and "all six of them" are "all of them" the other way round.
    .replace(/^(?:them|those|these|they) (all|both)$/, "$1").replace(/^(?:them|those|these) (all (?:\w+))$/, "$1");
  if (t === "the other one" || t === "the other") return [];
  const inside = (list: number[]) => [...new Set(list)].filter((i) => i >= 0 && i < n);
  if (/^(?:it|that|this)(?:\s+(?:one|task|event|reminder|note|thing|bill|decision))?$|^the\s+(?:one|task|event|reminder|note|thing)$/.test(t)) return n === 1 ? [0] : [];
  if (new RegExp(`^(?:them|those|these)(?:\\s+(?:ones|tasks|events|reminders|notes|things))?$|^(?:all|every one|each)(?:\\s+(?:of\\s+)?(?:them|those|these))?$|^(?:all|the) (?:${C})(?:\\s+of (?:them|those|these))?$`).test(t)) {
    const k = nth(/^(?:all|the) (\w+)/.exec(t)?.[1] ?? "");
    return k && k !== n ? [] : inside(Array.from({ length: n }, (_, i) => i));
  }
  if (/^both(?:\s+(?:of\s+)?(?:them|those|these|tasks|events|reminders))?$/.test(t)) return n === 2 ? [0, 1] : [];
  const run = new RegExp(`^(?:the\\s+)?(first|last|top)\\s+(?:couple(?:\\s+of)?|(${C}))${THING}$`).exec(t);
  if (run) { const k = run[2] ? nth(run[2]) : 2; return k > n ? [] : inside(Array.from({ length: k }, (_, i) => (run[1] === "last" ? n - k + i : i))); }
  if (new RegExp(`^(?:the\\s+)?(?:last|bottom)${THING}$`).test(t)) return n ? [n - 1] : [];
  if (new RegExp(`^(?:the\\s+)?(?:second|next) to last${THING}$`).test(t)) return n > 1 ? [n - 2] : [];
  if (new RegExp(`^(?:the\\s+)?(?:top|very first)${THING}$`).test(t)) return n ? [0] : [];
  const list = new RegExp(`^(?:(?:the|numbers?|tasks?|items?)\\s+)*(#?\\d{1,2}|${O}|${C})((?:\\s*(?:,|and|&)+\\s*(?:the\\s+|number\\s+)?(?:#?\\d{1,2}|${O}|${C}))*)${THING}$`).exec(t);
  // "One" and "two" alone are how many; "the first", "number two" and "#2" are which. "2" alone is a time or a count, never this.
  if (list && (new RegExp(`^(?:the\\s+)?${O}\\b`).test(t) || /^(?:numbers?|tasks?|items?|#)/.test(t) || (list[2] && /^\d{1,2}(?:\s*(?:,|and|&)\s*\d{1,2})+$/.test(t)))) {
    const all = [list[1]!, ...(list[2]!.match(new RegExp(`#?\\d{1,2}(?:st|nd|rd|th)?|${O}|${C}`, "g")) ?? [])].map(nth);
    return all.every((k) => k >= 1 && k <= n) ? inside(all.map((k) => k - 1)) : [];
  }
  return null;
}

/** How far back "it" can still mean something: the line right before this one whenever that was, and beyond it only what was said in this sitting. */
const SITTING_MS = 30 * 60_000, SITTING_LINES = 8;
/** The newest thing this conversation showed or did that names records of these kinds, in the order it showed them. `many`: a list, not one thing.
 *  Everything it said back to one line of his is one showing: a list he gave is saved a line each, and "the first two" are the first two of them. */
export function lastShown(history: readonly ChatMessage[], kinds: readonly string[], many = false): Shown[] {
  let turn: ChatMessage[] = [];
  const shown = (): Shown[] => {
    const refs = turn.flatMap((m) => { const p = m.data.provenance; return p?.ask?.state === "undone" ? [] : (p?.shown ?? (p?.refs?.length ? p.refs : carded(m))); }).filter((r) => kinds.includes(r.kind));
    return [...new Map(refs.map((r) => [r.kind + ":" + r.id, { kind: r.kind, id: r.id, label: r.label }])).values()];
  };
  const now = Date.parse(history.at(-1)?.data.ts ?? "");
  let his = 0;
  for (const m of [...history].reverse()) {
    if (his > 1 && (his > SITTING_LINES || now - Date.parse(m.data.ts) > SITTING_MS)) return [];
    if (m.data.role === "jarvis") { turn = [m, ...turn]; continue; }
    his += 1;
    const refs = shown();
    if (refs.length > (many ? 1 : 0)) return refs;
    turn = [];
  }
  const refs = shown();
  return refs.length > (many ? 1 : 0) ? refs : [];
}

// "CROSS OFF 1, 3 AND 4", "2 IS DONE", "ALL BUT 2 ARE DONE" (2 January 2027). Said of a list he was just shown, a number is a place in it. "Do 2 and 3 tomorrow" had been kept as
// a task called Do 2 and 3, "1-3 are done" answered with "Got it", and the rest held for the AI. Only where a list of two or more was just shown, where every number is a
// place in it, and where nothing but what is done to them stands around them: "add 2 dozen eggs", "practice is at 5" and "move dinner to 2" are left as they are.
const NO = "#?\\d{1,2}", RANGE = `${NO}\\s*(?:-|\\u2013|to|thru|through)\\s*${NO}`, NOS = `(?:(?:numbers?|nos?\\.|#s?|items?)\\s*)?((?:${RANGE}|${NO})(?:\\s*(?:,\\s*(?:and\\s+)?|\\s+(?:and|&|plus)\\s+|&|\\s+)(?:${RANGE}|${NO}))*)`;
const ORDS = `(?:the\\s+)?((?:${O}|last)(?:\\s*(?:,\\s*(?:and\\s+)?|\\s+(?:and|&)\\s+)(?:the\\s+)?(?:${O}|last))+)(?:\\s+(?:ones?|tasks?|things?|items?|events?))?`;
const DONE_ = "(?:all\\s+|both\\s+|already\\s+|now\\s+|finally\\s+)*(?:done|finished|completed?|handled|sorted|taken\\s+care\\s+of|off)", A_DAY = "(?:(?:this|next)\\s+)?(?:today|tonight|tomorrow|week|(?:sun|mon|tues|wednes|thurs|fri|satur)day)";
const TO_IT = "(?:cross(?:ed)?\\s+off|check(?:ed)?\\s+off|tick(?:ed)?\\s+off|knock(?:ed)?\\s+out|cross|check|tick|uncheck|mark|delete|remove|erase|drop|finish(?:ed)?|completed?|did|do|done(?:\\s+with)?|move|push|bump|skip|cancel|snooze|star|pin|keep|make|set|put|take|clear|open|change|reschedule|get\\s+rid\\s+of)";
const ON_THE_WAY = "(?:(?:and|also|ok(?:ay)?|so|then|oh|hey|now|please|yeah|yes|actually|just|only|(?:can|could)\\s+you|(?:i|we)(?:['\\u2019]ve|\\s+have)?|i['\\u2019]?m|let['\\u2019]?s)[,\\s]+)*";
const AFTER_IT = `(?:\\s+(?:(?:as\\s+)?(?:not\\s+)?${DONE_}|out|up|away|back|(?:to|for|on|by|due|until|till|from|in|at|as)\\s+\\S.*|${A_DAY}\\b.*|(?:high|low|top)\\s+priority|too|as\\s+well|please))*`;
const LISTED: readonly RegExp[] = [NOS, ORDS].flatMap((which) => [new RegExp(`^(${ON_THE_WAY}${TO_IT}\\s+(?:off\\s+)?)${which}(${AFTER_IT})$`, "i"),
  new RegExp(`^(${ON_THE_WAY})${which}((?:\\s+(?:is|are|was|were|should\\s+be|needs?\\s+to\\s+be|can\\s+be|can)|['\\u2019]s)?\\s+(?:${DONE_}|(?:for|due|on|by)\\s+\\S.*|${A_DAY}\\b.*|(?:can\\s+)?(?:wait|go)\\b.*))$`, "i")]);
const ALL_BUT = new RegExp(`^(${ON_THE_WAY}(?:${TO_IT}\\s+(?:off\\s+)?)?)(?:all|everything|every\\s+one|all\\s+of\\s+(?:them|those|these))\\s+(?:but|except(?:\\s+for)?|besides|other\\s+than)\\s+(?:${NOS}|${ORDS}|(the\\s+(?:${O}|last)(?:\\s+(?:one|task|thing))?))(${AFTER_IT}|\\s+(?:is|are)\\s+${DONE_})$`, "i");

/** The places his words give, from 1, or null where one of them is no place in a list of `n`. */
function placesIn(words: string, n: number): number[] | null {
  const out: number[] = [];
  for (const m of words.toLowerCase().matchAll(new RegExp(`(#?\\d{1,2})\\s*(?:-|\\u2013|\\bto\\b|\\bthru\\b|\\bthrough\\b)\\s*(#?\\d{1,2})|#?\\d{1,2}(?:st|nd|rd|th)?|last|${ORD.join("|")}`, "g"))) {
    const at = (w: string) => (w === "last" ? n : nth(w));
    if (m[1]) { const a = at(m[1]), z = at(m[2]!); if (a >= z) return null; for (let k = a; k <= z; k++) out.push(k); } else out.push(at(m[0]));
  }
  return out.length && out.every((k) => k >= 1 && k <= n) ? [...new Set(out)] : null;
}
const numbers = (at: readonly number[]) => (at.length === 1 ? `number ${at[0]}` : `numbers ${at.join(" and ")}`);
/** His line with the places in the list he was just shown said as every reader knows them ("numbers 1 and 3"), or the line as it was. Several of them in one line are a line each. */
export function placesSaid(line: string, history: readonly ChatMessage[], kinds: readonly string[] = LISTS): string[] {
  const t = line.trim().replace(/[.!\s]+$/, "");
  if (t.length > 160 || /[\n?]/.test(t) || !/\d|\b(?:first|last|second|third|fourth|fifth)\b/i.test(t)) return [line];
  const n = lastShown(history, kinds, true).length;
  if (n < 2) return [line];
  const whole = inPlaces(t, n);
  if (whole) return [whole];
  // "1 is done but 2 isn't": the one that is not stands as it is.
  const but = NOT_THAT.exec(t), some = but && placesIn(but[2]!, n) ? inPlaces(t.slice(0, but.index), n) : null;
  if (some) return [some];
  // "1 and 3 are done, move 2 to Friday": each of them by itself.
  const each: string[] = [];
  let at = 0;
  // "1 and 3 are done" is one thing said of two of them.
  for (const m of t.matchAll(NEXT_ONE)) { if (ONLY_PLACES.test(t.slice(at, m.index))) continue; each.push(t.slice(at, m.index)); at = m.index + m[0].length; }
  each.push(t.slice(at));
  const said = each.map((s) => inPlaces(s, n) ?? s);
  return each.length > 1 && said.some((s, i) => s !== each[i]) ? said.filter((s) => s.trim()) : [line];
}
const NEXT_ONE = new RegExp(`\\s*[,;.]\\s+(?:(?:and|then|also)\\s+)*|\\s+(?:and|then)\\s+(?=(?:${TO_IT}|add|call|text|email|buy|get|grab|remind|tell|send|book|schedule|order|pay)\\s|${NOS}\\s+(?:is|are)\\b)`, "gi");
const ONLY_PLACES = new RegExp(`^${ON_THE_WAY}${NOS}$`, "i");
const NOT_THAT = new RegExp(`\\s*,?\\s+(?:but\\s+)?(not\\s+)?${NOS}(?:\\s+(?:(?:is|are)(?:n['\\u2019]?t|\\s+not)|still\\s+(?:needs?\\s+)?(?:doing|open|to\\s+do))(?:\\s+(?:done|finished|yet))*)?$`, "i");
function inPlaces(t: string, n: number): string | null {
  const but = ALL_BUT.exec(t);
  if (but) {
    const out = placesIn((but[2] ?? but[3] ?? but[4])!, n), rest = out && Array.from({ length: n }, (_, i) => i + 1).filter((k) => !out.includes(k));
    return rest?.length ? `${but[1]}${numbers(rest)}${but[5] ?? ""}`.trim() : null;
  }
  for (const r of LISTED) {
    const m = r.exec(t), at = m && placesIn(m[2]!, n);
    if (!at) continue;
    // "Do 2 and 3 tomorrow", "1 and 4 friday": when they are to be done, and so the day they go to.
    const day = PUT_TO.exec(m[3] ?? "")?.[1];
    return day && /(?:^|\s)(?:(?:do|finish|handle|put|keep|make|set|push|bump)\s+)?$/i.test(m[1]!) ? `move ${numbers(at)} to ${day}` : `${m[1]}${numbers(at)}${new RegExp(`^\\s+${DONE_}$`, "i").test(m[3] ?? "") && !/\S/.test(m[1]!.replace(new RegExp(`^${ON_THE_WAY}`, "i"), "")) ? (at.length > 1 ? " are" : " is") : ""}${m[3] ?? ""}`.trim();
  }
  return null;
}
const PUT_TO = new RegExp(`^\\s+(?:(?:is|are|can\\s+(?:be|wait))\\s+)?(?:(?:for|on|until|till|off\\s+(?:to|until))\\s+)?(${A_DAY})$`, "i");
const LISTS = ["task", "event", "note", "bill", "project", "goal", "person", "waiting", "decision", "fact"];

/** What was said back to the line before this one: what "no, it's 5512" and "forget that" are about, and nothing older. */
export function lastTurn(history: readonly ChatMessage[]): readonly ChatMessage[] {
  const his = history.flatMap((m, i) => (m.data.role === "user" ? [i] : []));
  return history.slice((his.at(-2) ?? -1) + 1, his.at(-1) ?? history.length);
}

/** What his words point at, of these kinds, from what was shown last. null: they are a name. []: they point at nothing that is known. */
export function pointed(words: string, history: readonly ChatMessage[], kinds: readonly string[]): Shown[] | null {
  if (pointsAt(words, 1) === null) return null;
  for (const many of [false, true]) {
    const shown = lastShown(history, kinds, many), at = pointsAt(words, shown.length);
    if (at?.length) return at.map((i) => shown[i]!);
  }
  return [];
}
