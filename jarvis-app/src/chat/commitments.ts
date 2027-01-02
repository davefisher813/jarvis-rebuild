// A COMMITMENT WITH AN END CONDITION (10/10 item 12, Astra: "The app keeps track of what still needs to happen after the first action
// succeeds."). Three states, in plain speech: I owe, I'm waiting, Handled. Nothing new is stored for it: what he is waiting on is a
// Waiting record, what he owes somebody is his own task with that person on it, and a job he handed to an assistant is its work item.
// This file is the one reading of all three, so "Who owes me something this week?" is answered from the records and each line opens
// what it rests on. Pure: no service, no clock but the one handed in.
import type { WaitingItem } from "../substrate/waiting/types";
import type { TaskItem } from "../tasks/TasksService";
import type { WorkItem } from "../hub/hubClient";
import type { AnswerCard } from "./types";
import { lineCase } from "../shared/casing";
import { weekdayShortDate } from "../shared/dateFormat";
import { addDays } from "../schedule/calendar";

export type Side = "owed" | "owe" | "handled";
/** `to`: the last local day asked about, inclusive. Anything owed before it is still owed, so there is no first day. */
export interface OwesAsk { side: Side; to: string | null; from: string | null; span: string }

const tidy = (raw: string) => raw.trim().toLowerCase().replace(/’/g, "'").replace(/[?.!]+$/, "").replace(/\s+/g, " ");
const OWED = /^(?:who (?:still )?owes me(?: (?:something|anything|stuff|a reply|an answer))?|(?:what|who|whom) am i (?:still )?waiting (?:on|for)|what(?:'s| is) (?:owed to me|outstanding)|who (?:still )?(?:needs|has) to get back to me|who hasn't (?:replied|answered|gotten back|got back)(?: to me)?|what are people getting back to me (?:on|about)|(?:show|list) (?:me )?(?:my )?waiting)$/;
const OWE = /^(?:what do i (?:still )?owe(?: (?:anyone|anybody|people|others))?|who do i (?:still )?owe(?: (?:something|anything|a reply|an answer))?|what (?:have|did) i promise(?:d)?(?: (?:anyone|anybody|people))?|what did i say i(?:'d| would) do|what am i on the hook for|who am i supposed to get back to)$/;
const HANDLED = /^(?:what(?:'s| has| is)?(?: been| got| gotten)? handled|what did i (?:handle|close out|get back)|what got (?:handled|answered|resolved)|who got back to me)$/;

/** The days a question is about, from its last words. Monday starts the week. */
function spanOf(q: string, today: string): { rest: string; to: string | null; from: string | null; span: string } {
  const dow = (new Date(today + "T12:00:00").getDay() + 6) % 7;
  const sunday = addDays(today, 6 - dow);
  const cut = (re: RegExp) => q.replace(re, "").trim();
  if (/ (?:this|the) week$/.test(q)) return { rest: cut(/ (?:this|the) week$/), to: sunday, from: null, span: "This Week" };
  if (/ next week$/.test(q)) return { rest: cut(/ next week$/), to: addDays(sunday, 7), from: addDays(sunday, 1), span: "Next Week" };
  if (/ (?:today|right now|now)$/.test(q)) return { rest: cut(/ (?:today|right now|now)$/), to: today, from: null, span: "Today" };
  if (/ tomorrow$/.test(q)) return { rest: cut(/ tomorrow$/), to: addDays(today, 1), from: null, span: "By Tomorrow" };
  return { rest: q, to: null, from: null, span: "" };
}

/** "Who owes me something this week?", "what do I owe", "what got handled this week". Null for anything else. */
export function readOwes(raw: string, today: string): OwesAsk | null {
  const s = spanOf(tidy(raw), today);
  const side: Side | null = OWED.test(s.rest) ? "owed" : OWE.test(s.rest) ? "owe" : HANDLED.test(s.rest) ? "handled" : null;
  if (!side) return null;
  // What was handled is looked back on: "this week" is the week so far.
  if (side === "handled" && s.to) return { side, from: s.span === "Today" ? today : addDays(s.to, -6), to: s.to, span: s.span };
  return { side, to: s.to, from: s.from, span: s.span };
}

/** One thing somebody owes: who, what, when, and the record a tap opens. `kind` is the record's own kind. */
export interface Commitment { kind: "waiting" | "task" | "job"; id: string; who: string; what: string; due: string | null; late: boolean; settled?: string }

export interface Records {
  waiting: readonly WaitingItem[];
  tasks: readonly TaskItem[];
  /** Null when the assistants' work could not be read: said, never shown as none. */
  jobs: readonly WorkItem[] | null;
  people: readonly { id: string; data: { name: string } }[];
  /** The names he goes by in his assistants' work, so a job that waits on him is not counted as one he handed off. */
  mine?: readonly string[];
}

const localDay = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const OPEN_JOB = new Set(["ready", "in_progress", "blocked", "waiting"]);

/** Everything on one side, the latest first when it is late, then by its day, the undated last. */
export function commitmentsOf(side: Side, r: Records, today: string): Commitment[] {
  const out: Commitment[] = [];
  const me = new Set(["dave", "you", "me", "owner", ...(r.mine ?? []).map((n) => n.trim().toLowerCase())]);
  const name = (id: string | undefined) => r.people.find((p) => p.id === id)?.data.name ?? null;
  if (side === "owed") {
    for (const w of r.waiting) {
      if (w.data.status !== "open") continue;
      const due = w.data.dueOn ?? w.data.followUpOn ?? null;
      out.push({ kind: "waiting", id: w.id, who: w.data.counterpartyDisplay || "Someone", what: w.data.waitingFor || w.data.title, due, late: !!due && due < today });
    }
    for (const j of r.jobs ?? []) {
      if (!OPEN_JOB.has(j.status) || me.has(j.next_owner.trim().toLowerCase())) continue;
      const due = localDay(j.due_at);
      out.push({ kind: "job", id: j.id, who: j.next_owner, what: j.title, due, late: !!due && due < today });
    }
  } else if (side === "owe") {
    for (const t of r.tasks) {
      const who = name(t.data.personId) ?? (t.data.owedTo?.trim() || null);
      if (t.data.done || !who) continue;
      const due = t.data.due ?? null;
      out.push({ kind: "task", id: t.id, who, what: t.data.text, due, late: !!due && due < today });
    }
  } else {
    for (const w of r.waiting) {
      if (w.data.status !== "resolved") continue;
      out.push({ kind: "waiting", id: w.id, who: w.data.counterpartyDisplay || "Someone", what: w.data.waitingFor || w.data.title, due: localDay(w.data.resolvedAt), late: false,
        settled: w.data.evidence?.kind === "reply" ? "They Answered" : "You Said So" });
    }
  }
  const key = (c: Commitment) => c.due ?? "9999-99-99";
  return out.sort((a, b) => side === "handled" ? key(b).localeCompare(key(a)) : key(a).localeCompare(key(b)) || a.what.localeCompare(b.what));
}

const dayWord = (iso: string, today: string) => iso === today ? "Today" : iso === addDays(today, 1) ? "Tomorrow" : iso === addDays(today, -1) ? "Yesterday" : weekdayShortDate(iso);
const HEAD: Record<Side, [string, string]> = { owed: ["owed to you", "Nothing Owed to You"], owe: ["you owe", "Nothing You Owe"], handled: ["handled", "Nothing Handled"] };
const CAP = 8;

/** The answer: one line of count, and a card whose every row opens the record it rests on. With days asked for, what has no day is
 *  counted and said, never folded in as if it were due and never dropped. Unread jobs are said as unread. */
export function owesAnswer(ask: OwesAsk, r: Records, today: string): { text: string; card?: AnswerCard } {
  const all = commitmentsOf(ask.side, r, today);
  const inSpan = (c: Commitment) => !ask.to || (!!c.due && c.due <= ask.to && (!ask.from || c.due >= ask.from));
  const shown = all.filter(inSpan);
  const undated = ask.to ? all.filter((c) => !c.due).length : 0;
  const [word, none] = HEAD[ask.side];
  const tail = [
    undated ? lineCase(`${undated} more with no date`) : "",
    ask.side === "owed" && r.jobs === null ? "Your assistants’ jobs could not be read" : "",
  ].filter(Boolean);
  const span = ask.span ? ` ${ask.span}` : "";
  if (shown.length === 0) return { text: [none + span, ...tail].join(" · ") };
  const late = shown.filter((c) => c.late).length;
  const head = lineCase(`${shown.length} ${word}`) + span + (late && ask.side !== "handled" ? " · " + lineCase(`${late} late`) : "");
  return {
    text: [head, ...(shown.length > CAP ? [lineCase(`${shown.length - CAP} more on the list`)] : []), ...tail].join(" · "),
    card: {
      title: ask.side === "owed" ? "Waiting On" : ask.side === "owe" ? "You Owe" : "Handled",
      door: ask.side === "owe" ? { kind: "place", id: "task", label: "Open Tasks" } : { kind: "place", id: "waiting", label: "Open Waiting" },
      rows: shown.slice(0, CAP).map((c) => ({
        kind: c.kind, id: c.id, label: c.what,
        when: c.due ? dayWord(c.due, today) : "No Date",
        sub: c.settled ? `${c.who} · ${c.settled}` : c.late ? `${c.who} · Late` : c.who,
      })),
    },
  };
}

// ---- A COMMITMENT HE MENTIONS IS A SUGGESTION UNTIL HE SAYS SO ("Surface inferred commitments as suggestions until authorized") ----

/** What a line seems to promise, read from its words alone. It is put to him on a card; nothing is tracked until he taps. */
export interface Suggested { side: "owed" | "owe"; who: string; what: string; rest: string }

const NAME = "([A-Z][\\p{L}'’-]+(?: [A-Z][\\p{L}'’-]+)?|(?:[Tt]he|[Mm]y|[Oo]ur) [\\p{L}'’-]+(?: [\\p{L}'’-]+)??)";
const PRONOUN = /^(?:He|She|They|It|We|You|I|Who|That|This|There)$/;
/** "I told Kim I'd call her": what he said he would do is call Kim. */
const inWords = (s: Suggested | null): Suggested | null => { const as = s && OWES_A.find(([r]) => r.test(s.what))?.[1](s.who); return s && as ? { ...s, what: as, rest: as } : s; };
const facing = (s: Suggested | null): Suggested | null => { if (!s) return null; const what = s.what.replace(/^(call|text|email|phone|ring|see|meet|pay|visit|help|send|give|bring|get|show|tell|ask|let|take|buy|make|drive|pick) (?:her|him|them)\b/i, (_m, v: string) => `${v} ${s.who}`); return { ...s, what, rest: what }; };
// WHO HAS WHAT (2 January 2027). "Marco has my clippers" and "I borrowed Kim's drill" were heard and let go, and "Jesse borrowed my projector" was a task with that for a name.
// A thing of his that somebody has is one he is waiting to get back, and a thing of theirs is one he owes. What nobody hands back is not one: "Kim has my number", "Marco has my back".
const THING = "([\\p{L}][\\p{L}\\p{N}'-]*(?: (?!(?:to|for|at|on|and|or|but|in|if|when|so|that|this|who|from|until|till|by|with|because|tomorrow|today|tonight|next|last)\\b)[\\p{L}\\p{N}'-]+){0,3})";
const NO_THING = /^(?:(?:phone |cell )?number|back|heart|vote|word|permission|attention|email|e-?mail|address|info(?:rmation)?|contact(?: info)?|schedule|respect|support|trust|sympathy|blessing|love|thanks|apolog\w+|answer|reply|okay|ok|go-?ahead|name|birthday|full|undivided|eye|ear|best|money|share|side|game|practice|session|lesson|appointment|meeting|class|turn|spot|slot|time|day|kids?|son|daughter|boys?|girls?|wife|husband|family|dog|cat)\b/i;
function whoHas(t: string): Suggested | null {
  const theirs = new RegExp(`^(?:(?:ok|okay|so|oh|and|btw|hey|fyi|also)[, ]+)*${NAME} (?:(?:still|already|just) )?(?:has|have|'s got|has got|borrowed|is borrowing|took|kept|walked off with|never (?:returned|gave back|brought back))(?: back)? (my|our) ${THING}(?: back)?(?: (?:still|now|again))?$`, "u").exec(t);
  if (theirs && !PRONOUN.test(theirs[1]!) && !NO_THING.test(theirs[3]!)) return { side: "owed", who: theirs[1]!, what: `${theirs[2]} ${theirs[3]}`, rest: `${theirs[2]} ${theirs[3]}` };
  const his = new RegExp(`^(?:(?:ok|okay|so|oh|and|btw|hey|fyi|also)[, ]+)*(?:[Ii]|[Ww]e) (?:(?:still|just) )?(?:borrowed|have to (?:return|give back)|need to give back|'ve still got|still (?:have|got)) ${NAME.replace("(", "(?<who>")}'s ${THING}(?: back)?$`, "u").exec(t), who = his?.groups?.who, thing = his?.at(-1);
  return who && thing && !PRONOUN.test(who) && !NO_THING.test(thing) ? { side: "owe", who, what: `return ${who}'s ${thing}`, rest: `return ${who}'s ${thing}` } : null;
}
/** "I owe Kim a call" is to call Kim. It went on his list as "A Call". */
const OWES_A: readonly [RegExp, (who: string) => string][] = [[/^a (?:phone )?call(?: back)?$/i, (w) => `call ${w}`], [/^a (?:text|message|text back)$/i, (w) => `text ${w}`], [/^an? e-?mail(?: back)?$/i, (w) => `email ${w}`], [/^an? (?:reply|response|answer)$/i, (w) => `reply to ${w}`],
  [/^a visit$/i, (w) => `visit ${w}`], [/^an apology$/i, (w) => `apologize to ${w}`], [/^a (?:big )?thank[- ]you(?: (?:note|card|letter))?$/i, (w) => `thank ${w}`]];
/** "Kim said she'd send the contract by Friday", "waiting on Kim for the contract", "I told Kim I'd send the roster Friday",
 *  "I owe Kim the roster by Friday", "I promised Kim I would call her Monday". The person is the name as written, never looked up here. */
export function readCommitment(raw: string): Suggested | null {
  const t = raw.trim().replace(/’/g, "'").replace(/[.!]+$/, "");
  if (t.length > 160 || t.includes("\n") || /\?$/.test(t)) return null;
  const hit = (re: RegExp, side: "owed" | "owe", who = 1, what = 2): Suggested | null => {
    const m = new RegExp(re.source.replace(/NAME/g, NAME), "u").exec(t);
    if (!m || PRONOUN.test(m[who]!) || !m[what]?.trim()) return null;
    return { side, who: m[who]!, what: m[what]!.trim(), rest: m[what]!.trim() };
  };
  return hit(/^(?:[Ii]'m |[Ii] am |[Ss]till )?[Ww]aiting (?:on|for) NAME (?:for|to (?:send|get|give|bring|confirm|sign|return|approve|review|finish|share|pay)(?: me| us)?) (.+)$/, "owed")
    ?? hit(/^NAME (?:said|says|promised|agreed|told me) (?:(?:that )?(?:he|she|they)(?:'d|'ll| would| will)|to) (?:send|get|give|bring|confirm|sign|return|approve|review|finish|share|pay|call|email|text)(?: me| us)? (.+)$/, "owed")
    ?? hit(/^NAME (?:still )?owes me (.+)$/, "owed")
    ?? hit(/^[Ii] (?:just |already )?(?:lent|loaned|spotted|fronted|let) NAME (?:borrow )?(.+)$/, "owed")
    ?? facing(hit(/^[Ii] (?:told|promised) NAME (?:(?:that )?[Ii](?:'d|'ll| would| will)|to) (.+)$/, "owe"))
    ?? whoHas(t)
    ?? inWords(hit(/^[Ii] owe NAME (.+)$/, "owe"));
}
