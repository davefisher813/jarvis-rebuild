import { lineCase } from "../shared/casing";
import { normalizeExerciseName } from "../gym/starterLibrary";

// A WORKOUT SET SAID IN WORDS (the speech box, 2026-10-31).
//
// The speech box test of 2026-10-28 filed both workout lines as Notes ("Log a
// set. Deadlift, 405 pounds, 5 reps." and "I did 3 sets of 10 kettlebell
// swings at 53 pounds."), and Dave's own "Most Recent Set: 540 Lbs X 3 Reps"
// landed as a Note on his phone the same night. The only text-to-set path was
// the live session's, and it reads "225 for 5" against the lift on screen; it
// never takes a lift's NAME, so a set said anywhere else had nowhere to go.
//
// This reads the whole sentence: which lift (matched against his own library
// and the starter list, never invented from nothing), the weight with its
// unit, the reps, and how many sets. It answers null unless a lift is named
// AND the line carries a set's own words (reps, sets, a unit, "log"), so a
// note that mentions a bench press is still a note.

export interface SpokenSet {
  /** The lift as he calls it: his own library's spelling when it matched one. */
  name: string;
  /** True when the name is one he has logged or created before, or a starter. */
  known: boolean;
  w?: number;
  r?: number;
  /** How many identical sets ("3 sets of 10"); 1 when not said. */
  sets: number;
  unit: "lb" | "kg";
  /** What kind of set he said it was ("warm-up", "drop set"). Not said, it is a working set and nothing is stored. */
  kind?: "warmup" | "drop";
}

const NUM_WORD: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", fifteen: "15", twenty: "20",
};
// Words a lift is often said with that no library name carries. Kept in front of a matched name so "kettlebell swings"
// is filed as Kettlebell Swing, not as a bare Swing.
const EQUIPMENT = /\b(kettlebell|dumbbell|barbell|cable|machine|smith|trap bar|ez bar|landmine|band)\s+$/;
// How a lift is done, said in front of its name ("Front Hack Squat" where the library has Hack Squat). Kept, as the equipment is, so
// the set is filed under the lift he said and not a different one (10/10 item 23).
const VARIANT = /\b((?:front|reverse|incline|decline|seated|standing|paused|tempo|single leg|single arm|close grip|wide grip|low bar|high bar|deficit)(?:\s+(?:front|reverse|incline|decline|seated|standing|paused|tempo))?)\s+$/;

const singular = (w: string): string => (w.length > 2 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const fold = (s: string): string => normalizeExerciseName(s).split(" ").map(singular).join(" ");

/** "I benched 225 for 5": the lift is in the verb. Read as the lift it is, and only with his numbers after it. */
const DID: [RegExp, string][] = [[/\bbenched\b/, "bench press"], [/\bsquatted\b/, "squat"], [/\bdeadlifted\b/, "deadlift"], [/\b(?:ohp['\u2019]?d|overhead pressed|shoulder pressed)\b/, "overhead press"], [/\bcurled\b/, "curl"], [/\bincline benched\b/, "incline bench press"]];
const did = (t: string) => t.replace(/^(?:log that i|log that|i just|i) (?=(?:just )?(?:bench|squat|deadlift|ohp|overhead|shoulder|curl|incline)\w* ?\w*ed\b)/, "").replace(/\b(?:incline )?(?:benched|squatted|deadlifted|ohp['\u2019]?d|overhead pressed|shoulder pressed|curled)\b(?= \d)/, (w) => [...DID].reverse().find(([re]) => re.test(w))?.[1] ?? w);
export function readSpokenSet(raw: string, names: readonly string[]): SpokenSet | null {
  let t = raw.toLowerCase().replace(/[.,;:!?]/g, " ").replace(/\bwarm[ -]up\b/g, "warmup").replace(/\bdrop[ -]set\b/g, "dropset");
  t = t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b/g, (w) => NUM_WORD[w] ?? w);
  t = did(t).replace(/\s+/g, " ").trim();
  if (!t) return null;
  // A set's own words. Without one of these a line naming a lift is talk about the lift, not a set.
  const setWords = /\b(sets?|reps?|log|logged|lbs?|pounds?|kgs?|kilos?|kilograms?)\b|\d+\s*(?:x|for|by)\s*\d+/.test(t);
  if (!setWords) return null;

  const unitKg = /\b\d+(?:\.\d+)?\s*(?:kgs?|kilos?|kilograms?)\b/.test(t);
  const unit: "lb" | "kg" = unitKg ? "kg" : "lb";
  let w: number | undefined;
  let r: number | undefined;
  let sets = 1;

  // "3 sets of 10": the number after "sets of" is reps, unless a unit follows it ("2 sets of 50 lb" names a weight).
  const setsOf = t.match(/\b(\d+)\s*sets?\b(?:\s*(?:of\s+)?(\d+)(?!\d)(?!\s*(?:lbs?|pounds?|kgs?|kilos?|kilograms?)\b)(?!\.\d))?/);
  if (setsOf) {
    sets = Math.min(20, Math.max(1, Number(setsOf[1])));
    if (setsOf[2]) r = Number(setsOf[2]);
  }
  const withUnit = t.match(/\b(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?|kgs?|kilos?|kilograms?)\b/);
  if (withUnit) w = Number(withUnit[1]);
  const at = t.match(/\bat\s+(\d+(?:\.\d+)?)\b/);
  if (w === undefined && at) w = Number(at[1]);
  const repsWord = t.match(/\b(\d+)\s*reps?\b/);
  if (repsWord) r = Number(repsWord[1]);
  const pair = t.match(/\b(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?|kgs?|kilos?)?\s*(?:x|for|by|times)\s*(\d+)\b/);
  if (pair) {
    if (w === undefined) w = Number(pair[1]);
    if (r === undefined) r = Number(pair[2]);
  }
  // "50 lb curls for 10": the weight came first, the reps follow "for" after the lift's name.
  if (r === undefined && w !== undefined) {
    const forR = t.match(/\b(?:for|x|times)\s+(\d+)(?!\d)(?!\s*(?:lbs?|pounds?|kgs?|kilos?|min|mins|minutes|sec|secs|seconds|miles?|meters?)\b)/);
    if (forR) r = Number(forR[1]);
  }
  if (r === undefined && w === undefined) return null;

  // Which lift. The longest library or starter name whose words all appear in the line, singular or plural.
  const line = " " + fold(t) + " ";
  let best: string | null = null;
  for (const n of names) {
    const f = fold(n);
    if (!f) continue;
    if (line.includes(" " + f + " ") && (!best || f.length > fold(best).length)) best = n;
  }
  if (!best) return null;
  // "Kettlebell swings": keep the equipment word he said in front of a name that does not carry it.
  const at0 = line.indexOf(" " + fold(best) + " ");
  const before = line.slice(0, at0 + 1);
  const eq = before.match(EQUIPMENT) ?? before.match(VARIANT);
  const name = eq && !fold(best).includes(eq[1]!) ? titleWords(eq[1]! + " " + best) : best;
  const kind = /\bwarmups?\b/.test(t) ? "warmup" as const : /\bdropsets?\b/.test(t) ? "drop" as const : undefined;
  return { name, known: name === best, ...(w !== undefined ? { w } : {}), ...(r !== undefined ? { r } : {}), sets, unit, ...(kind ? { kind } : {}) };
}

function titleWords(s: string): string {
  return s.split(" ").map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" ");
}

// A directly reported lift can be logged from the microphone without a
// command prefix. Do not turn a plan, comparison or question into a set.
export function reportedLift(raw: string, set: SpokenSet): boolean {
  if (!set.r || !set.w || /[?]|\d[.,]\d/.test(raw)) return false;
  const line = did(raw.toLowerCase().replace(/[.,!]/g," ").replace(/\s+/g," ").trim())
    .replace(/^(?:i (?:just )?(?:did|logged)|log|logged) /,"");
  const name = set.name.toLowerCase();
  if (!line.startsWith(name+" ")) return false;
  // "Front Hack Squat, warm-up, 270 for five": the kind of set may sit between the lift and its numbers, and "for" stands in for a unit.
  const detail = line.slice(name.length+1).replace(/^(?:warm[ -]?up|drop[ -]?set|working set) /,"")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b/g,(w)=>NUM_WORD[w]??w);
  return /^(?:\d+ sets? (?:of )?)?\d+ ?(?:lb|lbs|pounds?|kg|kgs|kilograms?) (?:for |x |by |times )?\d+(?: reps?)?$/.test(detail)
    || /^\d+ (?:for|x|by|times) \d+(?: reps?)?$/.test(detail);
}

// AN UNLIKELY SET IS ASKED ABOUT, NEVER SAVED IN SILENCE (10/10 item 23, Astra: "No ... silent implausible saves"; Dave's recording of
// 23 December 2026, where 270 became 1618 one tap from saved). Two kinds of unlikely: a number no person lifts, and a number far from
// what HE lifts on this lift. The second needs his own best; without one only the first applies. The cut-offs are wide on purpose: this
// is for a misheard or mistyped number, not for coaching.
export function unlikelySet(set: Pick<SpokenSet, "w" | "r" | "unit">, best?: { w: number } | null): string | null {
  const lb = set.w === undefined ? undefined : set.unit === "kg" ? set.w * 2.2046 : set.w;
  if (set.r !== undefined && (set.r < 1 || set.r > 100)) return "reps";
  if (lb !== undefined && (lb <= 0 || lb > 1500)) return "weight";
  if (lb !== undefined && best && best.w >= 20 && lb > best.w * 2) return "best";
  return null;
}

// "Deadlift 405 lb × 5", "Kettlebell Swing 3 × 10 at 53 lb": the set as it will be written, in the gym's own words.
export function setWords(s: SpokenSet, name: string): string {
  const w = s.w !== undefined ? `${s.w} ${s.unit}` : "";
  const r = s.r !== undefined ? String(s.r) : "";
  const kind = s.kind === "warmup" ? " Warm-Up" : s.kind === "drop" ? " Drop Set" : "";
  if (s.sets > 1) return `${name}${kind} ${s.sets} × ${r || "?"}${w ? " at " + w : ""}`;
  return `${name}${kind} ${w && r ? `${w} × ${r}` : w || `${r} Reps`}`.trim();
}

/** "Your Heaviest Is 315 lb": what an unlikely set is asked against, said the same in both doors. */
export function heaviestWords(lb: number): string {
  return lineCase(`Your Heaviest Is ${Math.round(lb)} lb`);
}
