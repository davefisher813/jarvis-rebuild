// A CHANGE OF MIND IN THE MIDDLE OF A SENTENCE (Dave's order, 26 December 2026, item 6: "a mid-sentence change of mind takes the final meaning").
// "Dinner with Marco tomorrow, actually Friday at 7" is dinner on Friday at 7. "Call Kim, no wait, text Kim I'm late" is a text. His line stays in the
// conversation as he said it; only what it is read as changes, and the receipt shows the final meaning.
//
// It swaps like for like and nothing else: a day for a day, a clock for a clock, an amount for an amount, one of his people for another, one
// instruction for another. Words that only look like a change of mind ("I actually like Friday") are left alone. Pure.
import { normalizeSpoken } from "../paste/spoken";
import { onlyWhen, readWhen } from "../paste/when";

const HM = "(?:(?:oh|um+|uh+|er|ah|hmm+)[,\\s]+)*";
/** Said between two pauses, these take back what stands before them. */
const MARK = new RegExp(`(?:\\s*[,;.\\u2014\\u2026-]+\\s*|\\s+)${HM}(scratch that|strike that|never ?mind(?: that)?|forget (?:that|it)|no[,\\s]+wait|wait[,\\s]+no|no[,\\s]+actually|actually[,\\s]+no|no[,\\s]+sorry|sorry[,\\s]+no|or rather|i mean|i meant|correction|make (?:that|it)|actually|sorry|wait|no)\\b(?:[,\\s]+(?:i meant?|make (?:it|that)|let'?s (?:do|say|make it)|change (?:it|that) to|it'?s|that'?s))*[,:.\\s]+(?=\\S)`, "gi");
const DROPS = /^(?:scratch|strike|never|forget)/i, SURE = /^(?:no[,\s]+wait|wait[,\s]+no|no[,\s]+actually|actually[,\s]+no|no[,\s]+sorry|sorry[,\s]+no|or rather|i mean|i meant|correction|scratch|strike|never|forget)/i;
const VERB = /^(?:add|call|text|email|message|tell|ping|buy|get|pick up|order|book|schedule|move|push|cancel|delete|remind|set|make|create|send|pay|log|note|mark|finish|do|clean|fix|ask|write|draft|start|put|meet|go|drop|plan|check|return|wash|print|submit|sign|renew|remember)\b/i;
const SPENT = /\b(?:spent|spend|paid|pay|cost|bought|owes?|lent|for \$)\b/i, SUM = /\$?\s?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:dollars|bucks))?/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const low = (s: string) => normalizeSpoken(s).toLowerCase().trim();
/** The last place `words` stand in `t`, replaced. */
const swapLast = (t: string, words: string, to: string): string | null => {
  const all = [...t.matchAll(new RegExp(`(?<![\\w:])${esc(words)}(?!\\w)`, "gi"))], m = all.at(-1);
  return m ? t.slice(0, m.index) + to + t.slice(m.index! + m[0].length) : null;
};

/** The day and the clock he ends on, in the place of the ones before. `head`: how much of `after` says when. */
function when(before: string, after: string, today: string): string | null {
  const toks = after.split(/\s+/);
  for (let n = Math.min(8, toks.length); n > 0; n--) {
    // "Tuesday at 11 in the gym": the "in the" belongs to the gym.
    if (n > 1 && /^(?:at|on|from|for|and|again|too|also|the|in)$/i.test(toks[n - 1]!)) continue;
    const head = toks.slice(0, n).join(" "), said = head.replace(/[,.;!]+$/, ""), spoken = low(said), at = /^\d{1,2}(?::\d{2})?$/.test(spoken) ? `at ${spoken}` : spoken;
    if (!onlyWhen(at, today)) continue;
    const now = readWhen(at, today), was = readWhen(low(before), today), rest = toks.slice(n).join(" ");
    if (!now.day && !now.time) return null;
    let out: string | null = before;
    // The words of the old one go, wherever they stand, and the new ones stand in their place. His clock is kept as he said it, both ends of it.
    const day = now.day?.text ?? "", clock = (day ? said.replace(new RegExp(esc(day), "i"), " ") : said).replace(/^\s*(?:at|on|from|and)\s+/i, "").replace(/\s+(?:at|on|from|and)\s*$/i, "").replace(/\s+/g, " ").trim();
    for (const [has, had, words] of [[!!now.day, was.day?.text, day], [!!now.time, was.time?.text, clock]] as const) {
      if (!has || !words) continue;
      const lead = /^(?:at|around|from|by)\s+/i.exec(had ?? "")?.[0] ?? "", put = words === clock && lead ? lead + words : words;
      out = (had && swapLast(out!, had, put)) || (had ? null : `${out} ${/^\d/.test(put) ? `at ${put}` : put}`);
      if (!out) return null;
    }
    return [out, rest].filter(Boolean).join(" ").replace(/\s{2,}/g, " ").replace(/\b(at|on)\s+(at|on)\b/gi, "$2");
  }
  return null;
}
/** One name for another: both are people of his. */
function person(before: string, after: string, names: readonly string[]): string | null {
  const at = (t: string, start: boolean) => names.flatMap((n) => [n, n.split(/\s+/)[0]!]).filter((n) => n.length > 1).sort((a, b) => b.length - a.length).find((n) => new RegExp(start ? `^${esc(n)}(?!\\w)` : `(?<!\\w)${esc(n)}(?!\\w)`, "i").test(t));
  const now = at(after, true), was = now && at(before, false);
  if (!now || !was || was.toLowerCase() === now.toLowerCase()) return null;
  const out = swapLast(before, was, after.slice(0, now.length));
  return out && [out, after.slice(now.length).replace(/^\s*,\s*/, " ")].join("").replace(/\s{2,}/g, " ");
}

/** What he means by the end of the line. The line itself when he never changed his mind. */
export function finalMeaning(line: string, today: string, names: readonly string[] = []): string {
  let t = line;
  if (t.length > 600) return t;
  for (let i = 0; i < 4; i++) {
    // "No, actually 5:30": nothing stands before it in this line to change. It is about the last thing, which is read elsewhere.
    const all = [...t.matchAll(MARK)].filter((m) => m.index! > 0 && !/^(?:(?:no|nope|oh|ok|okay|yes|yeah|yep|hey|hmm+|um+|uh+|wait|sorry|actually|well|so|and|but)\b[,.\s]*)*$/i.test(t.slice(0, m.index)));
    let next: string | null = null;
    for (const m of all) {
      const before = t.slice(0, m.index).trimEnd(), after = t.slice(m.index! + m[0].length).trim(), mark = m[1]!, pause = /[,;.\u2014\u2026-]/.test(m[0].slice(0, m[0].toLowerCase().indexOf(mark.toLowerCase())));
      if (!after) continue;
      if (DROPS.test(mark)) {
        // "Milk and bread, scratch that, milk and eggs": the one thing before it goes, not the whole line.
        const keep = /^(.*(?:,|;|\.|\band\b)\s*)\S.*$/is.exec(before)?.[1] ?? "";
        next = VERB.test(after) || !keep ? (keep && !VERB.test(before.slice(keep.length)) ? null : keep + after) : keep + after;
        next ??= after;
        break;
      }
      // "No" and "sorry" are only words until a pause makes them a change of mind.
      if (/^(?:no|sorry|wait|make (?:it|that))$/i.test(mark) && !pause) continue;
      next = SPENT.test(before) && SUM.test(before) && new RegExp(`^${SUM.source}(?![\\d:]|\\s*(?:am|pm)\\b)`, "i").test(after) && !/^\d{1,2}(?::\d{2})?\s*(?:am|pm|o'?clock)/i.test(after)
        ? (() => { const amount = new RegExp(`^${SUM.source}`).exec(after)![0], was = [...before.matchAll(new RegExp(SUM.source, "g"))].at(-1)!; return before.slice(0, was.index) + (was[0].startsWith(" ") ? " " : "") + amount.trim() + before.slice(was.index! + was[0].length) + after.slice(amount.length).replace(/^\s*,\s*/, " "); })()
        : when(before, after, today) ?? person(before, after, names);
      // A whole new instruction, said over the old one: "remind me to call Kim, no wait, email Kim".
      if (!next && SURE.test(mark) && VERB.test(after)) {
        const words = [...before.matchAll(/\S+/g)].filter((w) => VERB.test(before.slice(w.index)) && (w.index === 0 || /(?:^|\s)$/.test(before.slice(0, w.index)))), last = words.at(-1);
        next = last ? before.slice(0, last.index) + after : after;
      }
      if (next) break;
    }
    if (!next || next === t) return t;
    t = next.trim();
  }
  return t;
}
