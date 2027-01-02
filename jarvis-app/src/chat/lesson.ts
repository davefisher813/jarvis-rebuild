// WHAT A FIX OF HIS TEACHES (W8, Dave's ruling relayed 1 January 2027: "corrections stick. A fix Dave makes to a translation, a label, or a name's spelling is remembered as his
// standing rule, shown and editable, never silently generalised beyond its scope").
//
// Three fixes, and nothing else he does:
//
// - A LABEL. "Put that under Elite Squad", about a thing this conversation made from his words: the name in those words goes there from now on. It is Quick Capture's own rule,
//   keyed the same way (rules/triggers.ts), so a thing captured at either door is filed by it. A thing made somewhere else was not filed by the app's reading, so moving it teaches nothing.
// - A NAME'S SPELLING. "It's spelled Kerrigan", or a thing renamed by one name that sounds the same (rules/spelling.ts).
// - WHAT HE DICTATED, PUT RIGHT: one name in his line changed for one that sounds the same, before it was sent or by changing the line and sending it again.
//
// It is said on the receipt of the change it came with, in words, and that receipt's one Undo takes back both. With no change there is no receipt to say it on, and then nothing is
// learned: a rule is never made in silence. Only his own words teach.
//
// Pure.
import { LABEL_SCOPE, type Lesson } from "../rules/lesson";
import { SPELLING_SCOPE, spellingFix, type Spelling } from "../rules/spelling";
import { triggerOf } from "../rules/triggers";
import { titleCase } from "../shared/casing";
import { actOf, askOf } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { ProposalContent } from "./tools/proposals";

/** What he said that this record was made from: the part of his line it was read out of, or the line itself. Null: this conversation did not make it. */
function saidFor(id: string, msgs: readonly ChatMessage[]): string | null {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]!, a = askOf(m), did = a?.state === "done" ? actOf(a.act) : null, at = did ? (m.data.provenance?.refs ?? []).findIndex((r) => r.id === id) : -1;
    if (at < 0 || (did!.kind !== "save" && did!.kind !== "create_task")) continue;
    const raw = did!.kind === "save" ? did!.plan[did!.plan.length > 1 ? at : 0]?.write?.raw : undefined;
    return raw ?? msgs.slice(0, i).reverse().find((x) => x.data.role === "user")?.data.text ?? null;
  }
  return null;
}

/** The area he puts a thing in is where the name in its words goes. `known`: his own names (areas, people, projects), for a line he typed small. */
function areaLesson(c: Extract<ProposalContent, { kind: "edit" }>, msgs: readonly ChatMessage[], known: readonly string[]): Lesson | null {
  if (c.set.act !== "area" || !c.set.area || !c.items.length || c.on || (c.of !== "task" && c.of !== "event" && c.of !== "note")) return null;
  // Several put there together say it once, when every one of them has that same name in it.
  const names = c.items.map((x) => { const said = saidFor(x.id, msgs); return said ? triggerOf(said, known) : null; }), from = names.every((n) => n === names[0]) ? names[0]! : null;
  return from ? { scope: LABEL_SCOPE, from, to: c.set.area, evidence: `"${c.items[0]!.title}" moved to ${c.set.name}`, says: `Remembered \u00b7 ${titleCase(from)} Goes to ${c.set.name}` } : null;
}

export const spellingLesson = (s: Spelling, about: string): Lesson => ({ scope: SPELLING_SCOPE, from: s.from, to: s.to, evidence: `"${about}" put right to ${s.to}`, says: `Remembered \u00b7 ${s.to}, Not ${s.from}` });

const wordsOf = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu) ?? [];
/** The one name that is different between what was there and what he made of it, when it is the same name to the ear. Anything else he changed as well, and it is no fix of a name:
 *  words he put before it, after it or took out leave it one. */
export function nameFixed(was: string, now: string, people: readonly string[] = []): Spelling | null {
  const a = wordsOf(was), b = wordsOf(now), low = (w: string) => w.toLowerCase();
  if (!a.length || !b.length || a.length > 80 || b.length > 80) return null;
  // The words that are in both, in their order. What is between two of them on both sides was changed for something else.
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i]![j] = low(a[i]!) === low(b[j]!) ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const changed: [string[], string[]][] = [];
  let out: string[] = [], in_: string[] = [], i = 0, j = 0;
  const close = () => { if (out.length && in_.length) changed.push([out, in_]); out = []; in_ = []; };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && low(a[i]!) === low(b[j]!)) { close(); i++; j++; }
    else if (j >= b.length || (i < a.length && len[i + 1]![j]! >= len[i]![j + 1]!)) out.push(a[i++]!);
    else in_.push(b[j++]!);
  }
  close();
  const [one] = changed;
  if (changed.length !== 1 || !one || one[0].length > 2) return null;
  // What he added right beside it is not the name: "Carrigan" changed for "Kerrigan Today".
  const from = one[0].join(" "), to = one[1].slice(0, one[0].length).join(" ");
  // A name has its capital where he put it right.
  return one[1].length >= one[0].length && /^\p{Lu}/u.test(to) ? spellingFix(from, to, { people }) : null;
}

/** What can carry one: a thing with a receipt of its own and its Undo. */
export type Teaches = Extract<ProposalContent, { kind: "save" | "create_task" | "edit" | "correct" }>;
export const canTeach = (c: ProposalContent): c is Teaches => c.kind === "save" || c.kind === "create_task" || c.kind === "edit" || c.kind === "correct";
/** The change as it is placed: with what it teaches on it, when it is his own, and with nothing on it when it is not. */
export function withLesson(c: ProposalContent, o: { own: boolean; msgs: readonly ChatMessage[]; known: readonly string[]; people: readonly string[]; /** What he put right in the line itself. */ line?: Spelling | null }): ProposalContent {
  if (!canTeach(c)) return c;
  const { learn, ...bare } = c;
  if (!o.own) return bare as ProposalContent;
  const named = c.kind === "edit" && c.set.act === "rename" && c.items.length === 1 ? nameFixed(c.items[0]!.title, c.set.to, o.people) : null;
  const got = learn ?? (c.kind === "edit" ? areaLesson(c, o.msgs, o.known) : null) ?? (named && c.kind === "edit" ? spellingLesson(named, c.items[0]!.title) : null) ?? (o.line ? spellingLesson(o.line, o.line.from) : null);
  return got ? { ...bare, learn: got } as ProposalContent : bare as ProposalContent;
}
