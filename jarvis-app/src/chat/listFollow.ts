// Resolve a reply against the rows in the conversation, never a second reading of a paste.
// The card holds the record ids, filing, titles and order across devices and reloads.
import { parseList, sureTask } from "../paste/deterministic";
import { readWhen } from "../paste/when";
import { actOf, askOf, type Ask } from "./ask";
import type { ChatMessage } from "./ChatService";
import { onList } from "./lastDone";
import type { LineContext } from "./oneThing";
import { pointsAt } from "./pointing";
import type { TaskItem } from "../tasks/TasksService";
import type { AppChange } from "./tools/changes";

type Save = Extract<AppChange, { kind: "save" }>;
export interface Displayed { id: string; ask: Ask; save: Save }

export function displayed(m: ChatMessage | undefined): Displayed | null {
  const ask = askOf(m), save = actOf(ask?.act);
  if (!m || !ask || ask.kind !== "approval" || ask.plan || save?.kind !== "save" || !save.list) return null;
  return { id: m.id, ask, save };
}

/** A second section beside an unanswered section makes one preview. A date on the new section
 * wins over any shared date. A different conversation turn ends the group. */
export async function listPreview(text: string, today: string, c: LineContext, prior: Displayed | null, /** His tasks as they stand: what is there already is not put there again. */ his: readonly TaskItem[] = []) {
  const parsed = parseList(text, today, c.ctx);
  if (!parsed) return null;
  const rows = await Promise.all(parsed.entities.map((e) => c.planned(e)));
  const all = rows.flatMap((r) => r ? [r.plan] : []);
  if (all.length !== rows.length) return null;
  const names = Object.assign({}, ...rows.map((r) => r?.names));
  // THERE ONCE. A list pasted twice, a line in it twice, and one that is on his list already each come to one task. What was there is said, and never written again.
  const plain = (p: (typeof all)[number]) => p.kind === "task" && !!p.result && !p.result.reminder && !p.result.recurrence && !p.result.bill && !p.result.expense;
  const key = (p: (typeof all)[number]) => `${p.title.trim().toLowerCase()} ${p.result?.date ?? ""}`, had: TaskItem[] = [], up = new Set(prior?.ask.state === "open" ? prior.save.plan.map(key) : []);
  const plan = all.filter((p) => {
    if (!plain(p)) return true;
    const old = onList(p.title, p.result!.date, his);
    if (old) { if (!had.includes(old)) had.push(old); return false; }
    return !up.has(key(p)) && !!up.add(key(p));
  });
  const tasks = plan.every((p) => p.kind === "task" && p.result && !p.result.reminder);
  // Pasted again before he has answered: what is up is the same rows, and stays the one card of them.
  const prev = tasks && prior?.ask.state === "open" && (plan.length > 0 || all.length > had.length) ? prior : null;
  const dates = new Set(prev?.save.plan.map((p) => p.result?.date));
  const day = dates.size === 1 ? prev?.save.plan[0]?.result?.date : undefined;
  const next = plan.map((p) => day && p.result && !p.result.date ? { ...p, result: { ...p.result, date: day } } : p);
  const save: Save = { kind: "save", plan: [...(prev?.save.plan ?? []), ...next], names: { ...prev?.save.names, ...names }, ...(tasks && (plan.length || prev) ? { list: true } : {}) };
  // Sure enough to save what he typed as it stands: it says it is a list, and nobody is talking in it. Kept whole as a note when he says that.
  return { save, over: prev?.id, had, sure: !parsed.things ? parsed.things === undefined : !!(parsed.structured || parsed.jobs), things: parsed.things !== false };
}

// ---- WHAT THE AI LISTED, AND HE WANTS (2 January 2027) ----
//
// "Here are six things you could do next: 1. Buy cones ... Want me to add them?", and "Add them all" was answered "Paste a List or Reply to One". Its own list, in the
// last thing it said, is a list on the screen like any other: the ones he points at are saved at once, because telling it to is his word.

/** One line of it, without what it says about the thing: "Buy cones: you're down to four" is to buy cones. */
const named = (line: string): string => {
  const t = line.replace(/\*\*|__/g, "").trim(), cut = /^(.{4,}?)(?:\s+[\u2013-\u2015-]\s+|:\s+|\s+\(|\s+\u00b7\s+|[.;]\s+)/.exec(t)?.[1]?.trim();
  return (cut && (sureTask(cut) || cut.split(/\s+/).length > 1) ? cut : t).replace(/[.;,:]+$/, "");
};
const ROW = /^(?:[-*+\u2022\u2013]|\(?\d{1,2}[.)])\s+(\S.*)$/, WOULD_ADD = /\b(?:want|like|need) me to\b|\b(?:should|shall|can|could) i\b|\bi can\b|\bsay the word\b|\blet me know\b/i, ADDS = /\b(?:add|save|put|create|make|set (?:them|these|those|it) up|track|tasks?|list)\b/i;
export interface Offered { id: string; rows: string[]; /** It asked whether to add them, so a plain yes is a yes to that. */ asked: boolean }
export function offeredIn(turn: readonly ChatMessage[]): Offered | null {
  const m = [...turn].reverse().find((x) => x.data.role === "jarvis" && !x.data.provenance?.ask);
  if (!m || m.data.provenance?.kind !== "ai") return null;
  const rows = m.data.text.split(/\n+/).flatMap((l) => { const x = ROW.exec(l.trim())?.[1]; return x ? [named(x)] : []; }).filter((x) => x.length > 1 && x.length <= 90 && !/\?$/.test(x));
  const ask = m.data.text.split(/(?<=[.!?])\s+|\n+/).filter((s) => /\?\s*$/.test(s) || WOULD_ADD.test(s)).at(-1) ?? "";
  return rows.length ? { id: m.id, rows, asked: WOULD_ADD.test(ask) && ADDS.test(ask) } : null;
}
const YES = /^(?:(?:ok(?:ay)?|yes|yeah|yep|yup|sure|please|great|perfect|cool|good|sounds good|do it|do that|do them|go ahead|go for it|absolutely|definitely|thanks|thank you|let['\u2019]?s do it|do those|do all of (?:them|those))[,.! ]*)+$/i;
const APART = /^(?:(?:ok(?:ay)?|yes|yeah|no|nope|please|just|and|sure|so|i want|i meant|they(?:['\u2019]re| are)|those are|these are|make (?:them|those|these|it|that)|add (?:them|those|these|it)|save (?:them|those|these|it)|put (?:them|those|these|it)(?: down)?|as|into|like|all)[,\s]+)*(?:(?:(?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s+)?(?:separate|different|individual|single|distinct)(?:\s+(?:tasks?|items?|things?|ones?|to-?dos?))?|(?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s+(?:tasks|items|to-?dos)|separately|individually|one task (?:each|per (?:item|line|thing))|(?:split|break) (?:it|them|that|those|this) (?:up|out|apart)|separate (?:it|them|that|those|these|this))(?:\s+(?:please|then|for me|instead))*$/i;
const AS_ONE = /^(?:(?:ok(?:ay)?|yes|yeah|no|please|just|and|so|make (?:them|those|these|it|that|all of (?:them|those))|add (?:them|those|these|it)|save (?:them|those|these|it)|put (?:them|those|these|it)(?: all)?(?: down)?|as|in|into|combine (?:them|those|these)(?: all)?|all)[,\s]+)*(?:just\s+)?(?:a single|only one|one|the same)\s+(?:single\s+|big\s+)?(?:task|item|to-?do)(?:\s+(?:please|then|for me|instead))*$/i;
const EXCEPT = /^(?:(?:ok(?:ay)?|yes|yeah|yep|sure|please|just)[,\s]+)*(?:(?:add|save|put|keep|do)\s+)?(?:all(?:\s+of\s+(?:them|those|these))?|everything|every one|them all|the rest|them|those|these|it all)(?:\s+(?:but\s+not|but|except|besides|other than|minus|without|not))(?:\s+for)?\s+(.+)$/i;
/** "Just the printer", "the cones and the net": the ones he names, where each name is in one line of it and no other. */
function byName(t: string, rows: readonly string[], asked: boolean): number[] | null {
  const m = /^((?:(?:ok(?:ay)?|yes|yeah|yep|sure|please|maybe|so)[,\s]+)*)((?:just|only)\s+)?((?:add|do|save|put)\s+)?((?:just|only)\s+)?(.+?)(?:\s+(?:please|for now|(?:on|to)\s+(?:my|the)\s+(?:list|tasks?)))*$/i.exec(t), only = !!(m?.[2] || m?.[4]);
  if (!m || !(only || asked)) return null;
  const names = m[5]!.split(/\s*,\s*(?:and\s+)?|\s+(?:and|&|plus)\s+/).filter(Boolean);
  // With nothing for "just", a name of one of them has "the" or "one" about it: "buy milk" is a new thing.
  if (!only && !names.every((x) => /^(?:the|that|this|those)\s/.test(x) || /\sones?$/.test(x))) return null;
  const at = names.map((x) => { const w = x.replace(/^(?:the|that|this|those|my)\s+/, "").replace(/\s+(?:ones?|task|thing|part)$/, "").split(/\s+/).filter((y) => y.length > 2), fit = w.length ? rows.flatMap((r, i) => (w.every((y) => new RegExp(`\\b${y.replace(/[^\w'-]/g, "").replace(/s$/, "")}`, "i").test(r)) ? [i] : [])) : []; return fit.length === 1 ? fit[0]! : -1; });
  return at.length && at.every((i) => i >= 0) ? [...new Set(at)].sort((a, b) => a - b) : null;
}
/** "Separate tasks", "as two tasks": how many of it he wants, and never the name of one. */
export const saysApart = (line: string): boolean => APART.test(line.trim().replace(/[.!?]+$/, ""));
export const saysOne = (line: string): boolean => AS_ONE.test(line.trim().replace(/[.!?]+$/, ""));
/** Which of these he takes. Null: his line is about something else. */
export function takes(line: string, today: string, o: Pick<Offered, "rows" | "asked">): { indices: number[]; day?: string; one?: true } | null {
  const t = line.trim().toLowerCase().replace(/\u2019/g, "'").replace(/[.!?]+$/, "").replace(/\s+/g, " "), n = o.rows.length, all = o.rows.map((_x, i) => i);
  if (!t || t.length > 160) return null;
  if (saysOne(t)) return { indices: all, one: true };
  if (saysApart(t) || (o.asked && YES.test(t))) return { indices: all };
  const but = EXCEPT.exec(t)?.[1]?.replace(/\s+(?:please|on my list|to my list|to my tasks)$/, "");
  if (but) {
    const at = pointsAt(but.replace(/^(?:the )?last$/, "the last one"), n), words = but.replace(/^(?:the|that|this)\s+/, "").replace(/\s+(?:one|task|thing)$/, "").split(/\s+/).filter((w) => w.length > 2);
    const out = at ?? all.filter((i) => words.length > 0 && words.every((w) => o.rows[i]!.toLowerCase().includes(w)));
    return out.length && out.length < n ? { indices: all.filter((i) => !out.includes(i)) } : { indices: [] };
  }
  const named = byName(t, o.rows, o.asked);
  if (named) return { indices: named };
  const r = listRequest(t, today, n);
  if (r) return r.check ? null : { indices: r.indices, ...(r.day ? { day: r.day } : {}) };
  // "Yes, all of them", "the first two", "both": which, with no word for adding, is only an answer where it asked.
  if (!o.asked) return null;
  const which = pointsAt(t.replace(/^(?:(?:ok(?:ay)?|yes|yeah|yep|sure|please|just|do|maybe|let's do)[,\s]+)+/, "").replace(/\s+please$/, ""), n);
  return which ? { indices: which } : null;
}
/** "Cones and jerseys for opening day" is two things for opening day, and "buy milk, eggs and bread" is three things to buy. Null: it is one thing. */
export function apart(words: string): string[] | null {
  const t = words.trim().replace(/[.!?]+$/, ""), tail = /\s(?:for|before|by|at|from)\s+[^,]+$/i.exec(t)?.[0] ?? "", body = tail ? t.slice(0, t.length - tail.length) : t;
  const bits = body.split(/\s*[,;]\s*(?:and\s+|&\s+|plus\s+)?|\s+(?:and|&|plus)\s+/i).map((x) => x.trim()).filter(Boolean);
  if (bits.length < 2 || bits.some((x) => x.split(/\s+/).length > 7)) return null;
  const verb = sureTask(bits[0]!) && bits[0]!.split(/\s+/).length > 1 ? bits[0]!.split(/\s+/)[0]! : "";
  return bits.map((x, i) => `${i && verb && !sureTask(x) ? `${verb} ` : ""}${x}${tail && !(sureTask(x) && i < bits.length - 1 && verb) ? tail : ""}`);
}

export const multiline = (text: string) => /[\r\n\v\f\u0085\u2028\u2029]/.test(text);
const START = /^(?:(?:ok(?:ay)?|please|yes|yeah|yep|yup|sure|alright|cool|great|perfect|then|so|just|now|go ahead(?: and)?|let's|(?:can|could|would|will) you)[, ]+)*(?:(did you|have you)(?: already)? )?(add(?:ed)?|sav(?:e|ed)|put|make|create|keep|turn|(?:throw|stick|toss|get|pop|drop)(?= .* (?:on|in|onto|into|to) (?:there|(?:my|the) (?:list|tasks?|to-?\s?do)))) (.+)$/;
const DEST = /\s+(?:on|in|onto|into|to) there$|\s+(?:(?:on|onto|in|into|to|as|for) )?(?:(?:the|my|our) )?(?:task list|to[ -]?do list|tasks?|to[ -]?dos?|list)$/;

/** A status question never authorizes a write. Both the question and the instruction use the
 * same positions ("first two", "second and fourth", "both") as other answers in chat. */
export function listRequest(line: string, today: string, n: number) {
  if (line.length > 220 || /[\r\n]/.test(line)) return null;
  const words = line.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?]+$/, "").replace(/,? (?:please|thanks|for me)$/, "").replace(/\s+/g, " ");
  const passive = /^(?:are|were|have) (?!you )(.+?) (?:been )?(?:added|saved)(.*)$/.exec(words);
  const match = START.exec(passive ? `did you add ${passive[1]}${passive[2]}` : words);
  if (!match) return null;
  const check = !!match[1] || /ed$/.test(match[2]!);
  let what = match[3]!.replace(/ (?:yet|already)$/, "");
  if (/\b(?:bills?|notes?|events?|reminders?|decisions?|people|calendar)\b/.test(what)) return null;
  const { day, time, repeat } = readWhen(what, today);
  if (time || repeat || day?.past || day?.through || day?.more || day?.clash) return null;
  if (day) what = what.replace(day.text, " ").replace(/\s+/g, " ").trim().replace(/ (?:due|for|by|on|to)$/, "");
  what = what.replace(/^(?:the )?(?:whole|entire) list$/, "all").replace(DEST, "").replace(/\s+(?:on|to|for|as|in|into)$/, "")
    .replace(/^(them|those|these|that|it|this|they) (all|both)$/, "$2")
    .replace(/^(?:all of (?:it|that|this)|everything|the (?:whole|entire) list|the rest|the remaining ones)$/, "all")
    .replace(/^(?:all (?:of )?)?(these|those|them) (?:items|ones|tasks|things)$/, "$1");
  const indices = pointsAt(what, n);
  return indices === null ? null : { check, indices, day: day?.iso, what };
}

/** Follow the immediately preceding answer, or a specific quoted one. A status reply
 * narrows the view by id. A changed list must never give those positions new meanings. */
export function listTarget(text: string, today: string, before: ChatMessage[], quoted?: ChatMessage[]) {
  const turn = quoted ?? before.slice(before.map((m) => m.data.role).lastIndexOf("user") + 1);
  const last = turn.at(-1), view = last?.data.provenance?.listView;
  const source = (id: string) => before.find((m) => m.id === id);
  const message = view ? source(view.id) : last;
  let shown = displayed(message);
  if (shown?.ask.state === "done" && shown.save.remaining && !quoted && !view) {
    const more = listRequest(text, today, shown.save.plan.length);
    if (more && !more.check && /^(?:all|all of (?:them|these|those))$/.test(more.what)) shown = displayed(source(shown.save.remaining));
  }
  // Several things done off one line are a message each ("add buy cones, call the printer and order jerseys"), and "them all" is every one of them. The last was
  // the only one read, so "make them all due Monday" moved one of three (1 January 2027).
  const plan = message?.data.provenance?.ask?.plan, n = (m: ChatMessage) => m.data.provenance?.ask?.plan?.n ?? 0;
  const together = plan ? before.filter((m) => m.data.provenance?.ask?.plan?.id === plan.id).sort((a, b) => n(a) - n(b)) : message ? [message] : [];
  const saves = together.map((m) => {
    const p = m.data.provenance, refs = p?.shown ?? p?.refs ?? [];
    return refs.length && refs.every((r) => r.kind === "task") && !p?.ask?.rest && (!p?.ask || p.ask.state === "done") ? refs : [];
  });
  const saved = saves.every((r) => r.length) ? saves.flat() : [];
  const rows = shown ? shown.save.plan.map((r) => ({ id: r.write?.id, title: r.title })) : saved.map((r) => ({ id: r.id, title: r.label }));
  const order = view ? view.ids.map((id) => rows.findIndex((r) => r.id === id)) : rows.map((_, i) => i);
  const request = listRequest(text, today, order.length);
  if (!request) return null;
  // With an event among them it is no list of tasks, and what was just done has a reader of its own (oneThing.ts, aboutJustDone).
  if (!shown && !request.check && together.length > 1 && !saved.length) return null;
  // Single saved records already have dedicated readers for "save that", reminders and edits.
  if (!shown && !view && !request.check && /^(?:that|it|this)(?: one)?$/.test(request.what)) return null;
  const indices = request.indices.map((i) => order[i]!);
  const selected = indices.flatMap((i) => rows[i] ? [rows[i]!] : []);
  const ids = selected.flatMap((r) => r.id ? [r.id] : []);
  return { shown, message, request, indices, selected, ids, day: request.day ?? view?.day, hasRows: !!rows.length };
}
