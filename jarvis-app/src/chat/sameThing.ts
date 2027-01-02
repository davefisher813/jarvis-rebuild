// THE SECOND HALF OF A LINE IS OFTEN ABOUT THE FIRST (27 December 2026). "Add call the vet and make it high priority" was saved as a task called "Call the
// Vet and Make It High Priority", "dentist Friday at 9 and put it at the Main Street office" was an event with all of that for a name, and "move dinner to 8
// and add a note to it" moved dinner and let the note go without a word.
//
// What "it" is has only just been said. Where the first half makes something new, the second is one more thing about it, so it is saved once, whole, under
// one receipt. Where the first half changes something he has, the second is a change to that same one, with a line and an Undo of its own.
//
// Only what the app can surely do to it is read here: how much it matters, where it is, where it is filed, a note on it, its day, how often it comes back.
// Anything else said about "it" stays on the line for whoever reads that.
import { readComesBack, readRecordEdit, placeName, type RecordEdit } from "./changeWords";
import type { ProposalContent } from "./tools/proposals";
import type { PlannedSave } from "../paste/smartPaste";
import { readWhen } from "../paste/when";
import { NO_REMINDER } from "../schedule/eventRemind";
import { titleCase } from "../shared/casing";
import { minutesAhead } from "./remindBefore";
import { normalizeSpoken } from "../paste/spoken";

const SEAM = /\s*,\s*(?:(?:and|but)\s+)?(?:(?:then|also)\s+)?|\s+(?:and|then|so|but)\s+(?:(?:then|also)\s+)?|\s+(?=(?:with\s+no|no|without\s+(?:an?|any))\s+(?:reminders?|alerts?|notifications?)\s*[.!]*$)/gi;
/** Nothing is to ring for it. */
const QUIET = /^(?:(?:with\s+)?no|without\s+(?:an?|any)|(?:i\s+)?(?:don['\u2019]?t|do\s+not)\s+(?:need|want)\s+(?:an?|any|the))\s+(?:reminders?|alerts?|notifications?)(?:\s+(?:for|on|about)\s+(?:it|that|this))?$|^(?:don['\u2019]?t|do\s+not|no\s+need\s+to)\s+(?:remind|alert|ping|notify|warn)\s+me(?:\s+(?:about|of|for)\s+(?:it|that|this))?$/i;
const IT = /^(?:it|that|this|them|those|these|(?:that|this)\s+one)$/i;
const ACTS = new Set<RecordEdit["act"]>(["priority", "area", "place", "note", "due", "repeat", "alert", "done", "rename"]);
/** "Make it due the 29th and call it practice plan": another name for the same one. "Call it a day" is no name, and "call it off" is no name either. */
const CALL_IT = /^(?:call|name|rename|title|retitle)\s+(?:it|that|this)\s+(?:to\s+|as\s+)?(?!(?:a\s+(?:day|night|week|wash|draw|wrap)|quits|even|off|in|back|up|out)\b)(\S.*)$/i;
const CLOCK = "(?:\\d|noon\\b|midnight\\b|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter)\\b)";
const PUT_AT = new RegExp(`^(?:(?:put|have|hold|do)\\s+(?:it|that|this)|(?:it|that)(?:['\\u2019]s|\\s+is|\\s+will\\s+be))\\s+at\\s+(?!${CLOCK})(\\S.*)$`, "i");
const A_NOTE = /^(?:add|put|leave|make)\s+(?:an?\s+)?(?:quick\s+)?note\s*(?:(?:to|on)\s+(?:it|that|this)\s*)?(?::|,|\s(?:saying|that\s+says|that))\s*(\S.*)$/i;

export interface Half {
  /** The first half, whole. */
  head: string;
  /** What is said of the same thing, and in his words. */
  edit: RecordEdit; words: string;
  /** What he went on to say after it. */
  rest: string;
}

function about(words: string, areas: readonly string[]): RecordEdit | null {
  const t = words.trim().replace(/[.!]+$/, "").replace(/^(?:(?:so|please|just|also|now|go\s+ahead\s+and|you\s+can|can\s+you|could\s+you)\s+)+/i, ""), at = PUT_AT.exec(t)?.[1], note = A_NOTE.exec(t)?.[1];
  if (note) return { act: "note", query: "it", add: note };
  const called = CALL_IT.exec(t)?.[1];
  if (called) return { act: "rename", query: "it", to: called };
  if (QUIET.test(t)) return { act: "alert", query: "it", mins: NO_REMINDER };
  const mins = minutesAhead(t);
  if (mins) return { act: "alert", query: "it", mins };
  if (at) { const w = readWhen(normalizeSpoken(at).toLowerCase(), "2026-01-05"); return w.day || w.time ? null : { act: "place", query: "it", to: placeName(at) }; }
  const e = readRecordEdit(t) ?? readComesBack(t);
  if (!e || !IT.test(e.query) || !ACTS.has(e.act) || e.bulk || (e.act === "repeat" && (!e.how || e.ask || e.days))) return null;
  // "Put it in the fridge" is no area of his.
  if (e.act === "area") { const to = e.to.toLowerCase().replace(/^(?:my|the)\s+/, "").replace(/\s+(?:area|category|folder)$/, "").trim(); if (!areas.some((a) => a.toLowerCase() === to)) return null; }
  return e;
}

/** The last of a line that is about the thing said before it. Null: it says no more about it. */
export function secondHalf(text: string, areas: readonly string[]): Half | null {
  if (text.length > 400 || /\n|\?\s*$/.test(text) || /\b(?:if|unless|maybe|don['\u2019]?t|do not)\b/i.test(text.replace(/\b(?:don['\u2019]?t|do\s+not)\s+(?=(?:remind|alert|ping|notify|warn)\s+me\b|(?:need|want)\s+(?:an?|any|the)\s+(?:reminder|alert|notification)s?\b)/gi, ""))) return null;
  const cuts = [...text.matchAll(SEAM)].filter((m) => m.index! > 0), ends = [...cuts.map((m) => m.index!), text.length];
  for (let i = cuts.length - 1; i >= 0; i--) {
    const from = cuts[i]!.index! + cuts[i]![0].length;
    // The whole of what is left first: a note may hold an "and" of its own.
    for (const to of [...new Set(ends.filter((e) => e > from))].reverse()) {
      const words = text.slice(from, to), edit = about(words, areas);
      if (edit) return { head: text.slice(0, cuts[i]!.index!), edit, words, rest: text.slice(to).replace(/^(?:\s*,\s*(?:and\s+)?|\s+(?:and|then)\s+)/i, "").trim() };
    }
  }
  return null;
}

/** A thing not saved yet, with one more thing said of it. Null: it cannot carry that. */
export function withIt(c: ProposalContent, e: RecordEdit, area: { id: string; name: string } | null, day: string | null): ProposalContent | null {
  if (c.kind === "create_task") {
    if (e.act === "priority") return e.to ? { ...c, priority: e.to } : c;
    if (e.act === "due") return day ? { ...c, due: day } : null;
    const plan: PlannedSave = { kind: "task", title: c.text, result: { kind: "task", title: c.text, ...(c.due ? { date: c.due } : {}), ...(c.priority ? { priority: c.priority } : {}), ...(c.personId ? { personId: c.personId } : {}) }, write: { raw: c.text } };
    return withIt({ kind: "save", plan: [plan], ...(c.personId && c.personName ? { names: { [c.personId]: c.personName } } : {}) }, e, area, day);
  }
  if (c.kind !== "save" || c.plan.length !== 1) return null;
  const p = c.plan[0]!, r = p.result, as = (result: Partial<NonNullable<PlannedSave["result"]>>, names?: Record<string, string>): ProposalContent => ({ ...c, plan: [{ ...p, result: { ...r!, ...result } }], ...(names ? { names: { ...(c.names ?? {}), ...names } } : {}) });
  if (!r || r.bill || r.expense || (r.kind !== "task" && r.kind !== "event" && r.kind !== "note")) return null;
  switch (e.act) {
    case "priority": return r.kind === "task" ? (e.to ? as({ priority: e.to }) : c) : null;
    case "place": return r.kind === "event" ? as({ place: titleCase(e.to) }) : null;
    // A task with no hour of its own rings for nothing as it is.
    case "alert": return e.mins < 0 && r.kind === "task" && !r.reminder ? c : r.kind === "event" && r.start && !(r.start === "00:00" && !r.end) ? as({ alertMin: e.mins }) : null;
    case "area": return area ? as({ category: area.id }, { [area.id]: area.name }) : null;
    case "due": return r.kind === "task" && day && !r.reminder && !r.recurrence ? as({ date: day }) : null;
    case "note": return r.kind === "note" ? null : { ...c, plan: [{ ...p, write: { ...(p.write ?? { raw: p.title }), details: [p.write?.details, e.add.charAt(0).toUpperCase() + e.add.slice(1)].filter(Boolean).join("\n") } }] };
    default: return null;
  }
}
/** The record a change is made to, when it is one that is there already. */
export function oneOf(c: ProposalContent | undefined): string | null {
  if (c?.kind === "move_event") return c.scope ? null : c.id;
  if (c?.kind === "update_task") return c.taskId;
  if (c?.kind === "edit" && c.items.length === 1 && (c.of === "task" || c.of === "event")) return c.items[0]!.id;
  return null;
}
