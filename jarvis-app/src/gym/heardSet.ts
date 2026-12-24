// WHAT HE SAID AT THE RACK (Dave, 24 December 2026, the new workout pages: voice first, "the best workout logging app there is").
//
// The live page has one button, Say Your Set. What comes back from the microphone is words, with no word on how sure the
// transcriber was (speech/transcribeClient.ts), so everything that is not plainly a set is asked about here and never saved in
// silence. Deterministic, no AI call, and it writes nothing: the page decides what to do with the answer.
//
// It leans on what the app already reads: parseSetPhrase for the shapes, readSetCorrection for "actually six", spokenWorkout for a
// set of another lift by name, unlikelySet for a number nobody lifts. What is new is that a number may be said as words ("five
// forty for five"), that "for" is often heard as "4", and that a set far from what was planned is a question.

import type { Exercise, SetEntry } from "./types";
import { normalizeHeard } from "./voiceSet";
import { parseSetPhrase } from "./parseSet";
import { readSetCorrection } from "../capture/setCorrection";
import { unlikelySet } from "../capture/spokenSet";
import { spokenWorkout, type SpokenRow, type VoiceLift } from "./spokenWorkout";

const UNIT: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEEN: Record<string, number> = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** Number words into digits, the way a weight is said: "five forty" is 540, "one oh five" 105, "two twenty five" 225, "five hundred
 *  forty" 540, "twenty two point five" 22.5. A word that is no number is left where it stands, so "for" stays "for". */
export function sayDigits(text: string): string {
  const w = text.split(" ");
  const out: string[] = [];
  let i = 0;
  const under100 = (): number | null => {
    const t = w[i] ?? "";
    if (t in TEEN) { i++; return TEEN[t]!; }
    if (t in TENS) { i++; const u = UNIT[w[i] ?? ""]; if (u) { i++; return TENS[t]! + u; } return TENS[t]!; }
    return null;
  };
  while (i < w.length) {
    const t = w[i]!;
    let n: number | null = null;
    if (t in UNIT) {
      const u = UNIT[t]!;
      const next = w[i + 1] ?? "";
      if (u > 0 && next === "hundred") {
        i += 2;
        if (w[i] === "and") i++;
        const rest = under100() ?? (UNIT[w[i] ?? ""] ? UNIT[w[i++]!]! : 0);
        n = u * 100 + rest;
      } else if (u > 0 && (next === "oh" || next === "o") && UNIT[w[i + 2] ?? ""]) {
        n = u * 100 + UNIT[w[i + 2]!]!; i += 3;
      } else if (u > 0 && (next in TEEN || next in TENS)) {
        i++; n = u * 100 + under100()!;
      } else { i++; n = u; }
    } else n = under100();
    if (n === null) { out.push(t); i++; continue; }
    // "point five", "and a half"
    if (w[i] === "point" && (w[i + 1] ?? "") in UNIT) { n = Number(`${n}.${UNIT[w[i + 1]!]}`); i += 2; }
    else if (w[i] === "and" && w[i + 1] === "a" && w[i + 2] === "half") { n += 0.5; i += 3; }
    out.push(String(n));
  }
  return out.join(" ");
}

/** The words as the set readers want them: lower case, digits, the talk around the set gone, and the two ways "540 for 5" comes back
 *  wrong put right ("5:40 for 5", "540 4 5"). */
export function heardWords(raw: string, kind: Exercise["kind"]): string {
  let t = sayDigits(normalizeHeard(raw).replace(/-/g, " ").replace(/\s+/g, " ").trim());
  if (kind === "weight_reps") {
    t = t.replace(/\b(\d):(\d\d)\b/g, "$1$2").replace(/\b(\d) (\d\d) (for|x|by|times)\b/g, "$1$2 $3")
      .replace(/^(\d{2,4}(?:\.\d+)?) 4 (\d{1,2})$/, "$1 for $2").replace(/\btimes\b/g, "x").replace(/\b(\d+) to (\d+)$/, "$1 for $2")
      .replace(/\b(for|x|by) (\d+) reps?$/, "$1 $2");
  }
  t = t.replace(/^(?:(?:ok|okay|um|uh|so|and|alright|all right|log|logged|log it|that was|i just did|i did|i got|got|just did|did|put(?: in)?|save)\b ?)+(?=.*\d)/, "");
  return t.replace(/ (?:please|thanks|thank you|easy|hard)$/, "").trim();
}

export type SaidSet = Pick<SetEntry, "w" | "r" | "v" | "t" | "extra">;
export type Heard =
  | { kind: "sets"; sets: SaidSet[]; warm?: boolean }
  | { kind: "lifts"; rows: SpokenRow[] }
  /** Only the weight was heard: the reps are asked for. */
  | { kind: "weight"; w: number }
  /** The words of the button beside it: log what is planned. */
  | { kind: "planned" }
  /** The set before, once more. */
  | { kind: "same" }
  /** The words that keep a set that waits for him, and the only ones (the Room, 24 December 2026): a stray "yes" in a gym is not a save. */
  | { kind: "save" }
  | { kind: "yes" }
  | { kind: "no" }
  /** The other weight unit from the one this lift is logged in: which one he meant is asked. */
  | { kind: "unit"; said: "lb" | "kg"; set: SaidSet }
  | { kind: "undo" }
  | { kind: "fix"; w?: number; r?: number }
  | { kind: "which"; n: number }
  | { kind: "go"; to: "next" | "rest" | "finish" }
  | { kind: "none" };

export interface HeardAt {
  exercise: Pick<Exercise, "kind" | "unit" | "timeUnit">;
  /** What the page is about to log. */
  planned?: { w?: number; r?: number } | null;
  /** The last set written, for a correction. */
  last?: { w?: number; r?: number } | null;
  /** More than one lift takes its turn here (a superset): "130 for 12, then 180 for 12". */
  turns?: number;
  lifts?: readonly VoiceLift[];
  index?: number;
}

const near = (n: number, a: number, b: number) => Math.abs(Math.log(n / a)) <= Math.abs(Math.log(n / b));

export function readHeard(raw: string, at: HeardAt): Heard {
  const flat = normalizeHeard(raw);
  const { exercise, planned, last } = at;
  if (!flat) return { kind: "none" };
  if (/^(?:save it|save that|save the set|save this|save)$/.test(flat)) return { kind: "save" };
  if (/^(?:yes|yeah|yep|yup|ok|okay|that s right|that's right|right|correct|log it|confirm|try again)$/.test(flat)) return { kind: "yes" };
  if (/^(?:cancel|no|nope|never mind|nevermind|forget it|don t save|don't save|don t save it|don't save it|stop)$/.test(flat)) return { kind: "no" };
  if (/^(?:did it|i did it|done|got it|as planned|same as planned|hit it)$/.test(flat)) return { kind: "planned" };
  if (/^(?:same|same again|again|repeat|one more|same thing)$/.test(flat)) return { kind: "same" };
  if (/^(?:next|next lift|next exercise|move on)$/.test(flat)) return { kind: "go", to: "next" };
  if (/^(?:skip rest|skip the rest|rest over|i'm ready|i m ready|ready)$/.test(flat)) return { kind: "go", to: "rest" };
  if (/^(?:finish|finish workout|finish the workout|i'm done|i m done|end workout)$/.test(flat)) return { kind: "go", to: "finish" };

  // "Actually six", about the set he just logged. Digits first, so "actually two twenty five" reads.
  const fix = readSetCorrection(sayDigits(flat), last ?? {});
  if (fix) {
    if (fix.kind === "undo") return { kind: "undo" };
    if (!last) return { kind: "none" };
    if (fix.kind === "ask") return { kind: "which", n: fix.n };
    return { kind: "fix", ...(fix.w !== undefined ? { w: fix.w } : {}), ...(fix.r !== undefined ? { r: fix.r } : {}) };
  }

  const warm = /\bwarm ?up\b/.test(flat.replace(/-/g, " "));
  const body = warm ? raw.replace(/\bwarm[ -]?up\b/gi, " ") : raw;

  // Two lifts taking turns, in one breath, in their order.
  if ((at.turns ?? 1) > 1) {
    const parts = body.split(/\s*[,;]?\s*\b(?:and then|then|and)\b\s*|\s*;\s*/i).filter((p) => p.trim());
    if (parts.length > 1 && parts.length <= at.turns!) {
      const sets = parts.map((p) => parseSetPhrase(heardWords(p, exercise.kind), exercise));
      if (sets.every((s) => s?.kind === "set")) return { kind: "sets", sets: sets.map((s) => (s as { entry: SaidSet }).entry) };
    }
  }

  const text = heardWords(body, exercise.kind);
  const one = parseSetPhrase(text, exercise);
  if (one?.kind === "set") return { kind: "sets", sets: [one.entry], ...(warm ? { warm: true } : {}) };

  if (exercise.kind === "weight_reps") {
    const said = /\d ?(?:kgs?|kilos?|kilograms?)\b/.test(text) ? "kg" : /\d ?(?:lbs?|pounds?)\b/.test(text) ? "lb" : null;
    if (said && said !== (exercise.unit ?? "lb")) {
      const set = parseSetPhrase(text.replace(/(\d) ?(?:kgs?|kilos?|kilograms?|lbs?|pounds?)\b/g, "$1"), exercise);
      if (set?.kind === "set" && set.entry.w) return { kind: "unit", said, set: set.entry };
    }
    // "12 plus 25" on a lift that needs no weight.
    const plus = /^(?:(\d+)(?: reps?)? )?(?:plus|with|at) (\d+(?:\.\d+)?)(?: (?:lbs?|pounds?|kgs?|kilos?))?$/.exec(text);
    if (plus) {
      const r = plus[1] ? Number(plus[1]) : planned?.r;
      return r ? { kind: "sets", sets: [{ w: Number(plus[2]), r }] } : { kind: "weight", w: Number(plus[2]) };
    }
    // One bare number: the reps or the weight, whichever it is plainly nearer; with no weight planned it is the reps.
    const bare = /^(\d+(?:\.\d+)?)(?: (lbs?|pounds?|kgs?|kilos?|kilograms?))?$/.exec(text);
    if (bare) {
      const n = Number(bare[1]);
      if (!bare[2] && Number.isInteger(n) && n > 0) {
        if (!planned?.w) { if (n <= 60) return { kind: "sets", sets: [{ r: n }] }; }
        else if (planned.r && near(n, planned.r, planned.w)) return { kind: "sets", sets: [{ w: planned.w, r: n }] };
      }
      if (n > 0) return { kind: "weight", w: n };
    }
    // Another lift by its name, or several sets at once: the page's own list decides which lift.
    if (at.lifts) {
      const rows = spokenWorkout(body.split(/([,;])/).map((p) => (/[,;]/.test(p) ? p : heardWords(p, "weight_reps") || p)).join(" "), at.lifts, at.index);
      if (rows) return rows.length === 1 && rows[0]!.sets === 1 && rows[0]!.index === at.index ? { kind: "sets", sets: [{ w: rows[0]!.load, r: rows[0]!.reps }] } : { kind: "lifts", rows };
    }
  }
  return { kind: "none" };
}

const TWINS: [number, number][] = [[13, 30], [14, 40], [15, 50], [16, 60], [17, 70], [18, 80], [19, 90]];
/** "Fifteen" and "fifty" sound alike. When the one heard is far from the plan and its twin is not, both are offered. */
export function twinReps(r: number | undefined, planned: number | undefined): [number, number] | null {
  if (!r || !planned) return null;
  const pair = TWINS.find((p) => p.includes(r));
  if (!pair) return null;
  const other = pair[0] === r ? pair[1] : pair[0];
  return Math.abs(Math.log(other / planned)) * 1.6 < Math.abs(Math.log(r / planned)) ? pair : null;
}

/** WHY A SET IS ASKED ABOUT BEFORE IT IS KEPT, or null when it looks like his. A number nobody lifts, one past twice his best, or,
 *  for words only (`spoken`), one far from what stood on the page: a phone in a loud gym mishears by a digit. */
export function oddSet(set: SaidSet, at: { kind: Exercise["kind"]; unit?: string; best?: number | null; planned?: { w?: number; r?: number } | null; spoken?: boolean; warm?: boolean }): "never" | "best" | "far" | null {
  if (at.kind !== "weight_reps" && at.kind !== "reps") return null;
  const why = unlikelySet({ w: set.w, r: set.r, unit: at.unit === "kg" ? "kg" : "lb" }, at.best ? { w: at.best } : null);
  if (why) return why === "best" ? "best" : "never";
  if (!at.spoken || !at.planned) return null;
  const { w, r } = at.planned;
  if (!at.warm && w && set.w && (set.w > w * 1.35 || set.w < w * 0.55)) return "far";
  if (r && set.r && set.r > Math.max(r * 3, r + 10)) return "far";
  return null;
}
