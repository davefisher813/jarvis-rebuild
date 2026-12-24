// "ACTUALLY SIX" FIXES THE SET HE JUST SAID, IT NEVER LOGS ANOTHER (10/10 item 23, Astra: "Say Actually six. Same set corrected. Undo
// restores five."). Read only right after a spoken or typed set, and only when the line opens the way a correction does. A bare number
// is the reps or the weight, whichever it is plainly nearer; when it is near both, he is asked (the speech box rule: ask, don't guess).
// "Scratch that" takes the set back. Anything else is not a correction and goes on to be read as a new line.
const NUM_WORD: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
};
const LEAD = /^(?:actually|no|nope|sorry|correction|i meant|i mean|make (?:it|that)|change (?:it|that) to|that was|it was|wait)\b[ ,:]*/;

export type SetFix =
  | { kind: "patch"; w?: number; r?: number }
  /** A bare number that could be either: the two readings, for two buttons. */
  | { kind: "ask"; n: number }
  | { kind: "undo" };

export function readSetCorrection(raw: string, last: { w?: number; r?: number }): SetFix | null {
  // A full stop ends a sentence; between two digits it is a decimal point and stays.
  let t = raw.toLowerCase().replace(/[!?]|\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();
  if (/^(?:scratch that|undo(?: that)?|delete that(?: set)?|never ?mind|not that)$/.test(t)) return { kind: "undo" };
  if (!LEAD.test(t)) return null;
  // More than one lead-in is still one correction ("no, actually six").
  for (let i = 0; i < 3 && LEAD.test(t); i++) t = t.replace(LEAD, "");
  t = t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\b/g, (w) => String(NUM_WORD[w] ?? w)).replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const num = "(\\d+(?:\\.\\d+)?)", unit = "(?:lbs?|pounds?|kgs?|kilos?|kilograms?)";
  const both = t.match(new RegExp(`^${num} ?${unit}? ?(?:for|x|by|times) ?(\\d+)(?: reps?)?$`));
  if (both) return { kind: "patch", w: Number(both[1]), r: Number(both[2]) };
  const reps = t.match(/^(\d+) reps?$/);
  if (reps) return { kind: "patch", r: Number(reps[1]) };
  const weight = t.match(new RegExp(`^${num} ?${unit}$`));
  if (weight) return { kind: "patch", w: Number(weight[1]) };
  const bare = t.match(new RegExp(`^${num}$`));
  if (!bare) return null;
  const n = Number(bare[1]);
  if (!(n > 0)) return null;
  // A decimal is never a rep count.
  if (!Number.isInteger(n)) return last.w !== undefined ? { kind: "patch", w: n } : null;
  if (last.r === undefined && last.w === undefined) return null;
  if (last.w === undefined) return { kind: "patch", r: n };
  if (last.r === undefined) return { kind: "patch", w: n };
  // How far the number is from each, as a ratio. Three times nearer one than the other is plain; less is a question.
  const far = (a: number, b: number) => Math.abs(Math.log(a / b));
  const toR = far(n, last.r), toW = far(n, last.w);
  if (toR * 3 <= toW) return { kind: "patch", r: n };
  if (toW * 3 <= toR) return { kind: "patch", w: n };
  return { kind: "ask", n };
}
