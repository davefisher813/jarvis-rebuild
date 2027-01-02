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
export const PLACE = `(?:(?:(?:the|my)\\s+)?(?:very\\s+)?(?:${ORD.join("|")}|last|top|bottom|\\d{1,2}(?:st|nd|rd|th))\\s+(?:(?:couple(?:\\s+of)?|${C})(?:\\s+(?:of\\s+(?:them|those|these)|ones|tasks|things|items|events|reminders))?|ones?|tasks?|things?|items?|events?|reminders?)|(?:number\\s+|#)${C}|(?:both|all(?:\\s+${C})?)\\s+(?:of\\s+)?(?:them|those|these)|(?:them|those|these)\\s+(?:all|both)|both)`;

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
