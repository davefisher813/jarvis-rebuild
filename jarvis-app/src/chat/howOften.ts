// HOW OFTEN, WHEN HIS WORDS LEAVE IT OPEN (26 December 2026). "Work out three times a week" does not say which days, and "every few weeks" does not
// say how many. It was saved as every week, or as a thing called Three Times a Week. The app can only hold a repeat it can work out, so the likeliest
// ones are put to him to tap, each of them his own line with that one part said whole. Pure.
import type { AskOption } from "./ask";
import { matchRepeat } from "../paste/when";
import { titleCase } from "../shared/casing";

const COUNTS: Record<string, number> = { once: 1, twice: 2, two: 2, three: 3, four: 4, five: 5, six: 6 };
const countOf = (often: string): number => { const m = /\b(once|twice|two|three|four|five|six|\d+)\b/.exec(often); return m ? COUNTS[m[1]!] ?? Number(m[1]) : 1; };
const WEEK: Record<number, string[]> = {
  2: ["every Monday and Thursday", "every Tuesday and Friday"],
  3: ["every Monday, Wednesday and Friday", "every Tuesday, Thursday and Saturday"],
  4: ["every Monday, Tuesday, Thursday and Friday"],
  5: ["every weekday"],
};

/** The ways of saying it that can be kept, likeliest first. */
export function waysToSay(often: string): string[] {
  if (!often) return ["every week", "every other week", "every month"];
  const o = often.toLowerCase(), n = countOf(o), nth = /\b(third|3rd|fourth|4th|fifth|5th)\s+(\w+day)/.exec(o);
  if (nth) {
    const k = /third|3/.test(nth[1]!) ? 3 : /fourth|4/.test(nth[1]!) ? 4 : 5;
    return [...(k < 5 ? [`the ${nth[1]} ${nth[2]} of every month`] : []), `every ${k} weeks on ${nth[2]}`];
  }
  const few = /\bfew\s+(day|week|month|year|hour|minute|night|morning)/.exec(o);
  if (few) return few[1] === "minute" ? ["every hour", "every 2 hours"] : [2, 3, 4].map((k) => `every ${k} ${few[1]}s`);
  if (/half\s+hour|\bmin/.test(o)) return ["every hour", "every 2 hours"];
  if (/semi-?weekly/.test(o)) return WEEK[2]!;
  if (/semi-?monthly/.test(o)) return ["the 1st and 15th of every month", "every other week"];
  if (/semi-?annually/.test(o)) return ["every 6 months"];
  if (/bi-?monthly/.test(o)) return ["every other month", "the 1st and 15th of every month"];
  if (/bi-?annually/.test(o)) return ["every 6 months", "every 2 years"];
  if (/week/.test(o)) return WEEK[n] ?? ["every day"];
  if (/month/.test(o)) return n === 2 ? ["every other week", "the 1st and 15th of every month"] : ["every week"];
  return n > 1 && n <= 6 ? [`every ${Math.round(12 / n)} months`] : ["every year"];
}

/** His line with that part said whole. */
const saidWhole = (text: string, often: string, how: string): string => {
  const at = often ? text.toLowerCase().indexOf(often.toLowerCase()) : -1;
  return at < 0 ? `${text} ${how}` : text.slice(0, at) + how + text.slice(at + often.length);
};
/** `about`: the record it is said about, when it is one he has. */
export function howOften(text: string, often: string, about = "", ways = waysToSay(often)): { title: string; options: AskOption[]; fill: string } {
  const which = /\bweek/.test(often) && !/\bfew\b|every\s+\S+\s+\w+day/.test(often);
  return {
    title: which ? "Which Days?" : "How Often?",
    options: ways.map((how, i) => ({ key: `often${i}`, label: titleCase(how), say: saidWhole(text, often, how), pin: about })),
    // What he types finishes the same line.
    fill: `${saidWhole(text, often, "").replace(/\s{2,}/g, " ").trim().replace(/[.!]+$/, "")} every `,
  };
}

/** "Monday, Wednesday and Friday", "3 weeks", "every other Friday": an answer to it, in the words that follow "every". Null: it is about something else. */
export function saidHowOften(plain: string): string | null {
  const t = plain.trim().replace(/^(?:on|do|make it|let'?s do|let\u2019s do|how about)\s+/i, "").replace(/[.!]+$/, "");
  const one = { daily: "day", weekly: "week", monthly: "month", yearly: "year", nightly: "night" }[t.toLowerCase()] ?? t.replace(/^every\s+/i, "");
  const said = `every ${one}`.toLowerCase(), r = matchRepeat(said);
  return r && !r.odd && r.text.trim() === said ? one : null;
}
