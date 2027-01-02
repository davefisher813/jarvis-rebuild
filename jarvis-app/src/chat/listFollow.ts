// Resolve a reply against the rows in the conversation, never a second reading of a paste.
// The card holds the record ids, filing, titles and order across devices and reloads.
import { parseList } from "../paste/deterministic";
import { readWhen } from "../paste/when";
import { actOf, askOf, type Ask } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { LineContext } from "./oneThing";
import { pointsAt } from "./pointing";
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
export async function listPreview(text: string, today: string, c: LineContext, prior: Displayed | null) {
  const parsed = parseList(text, today, c.ctx);
  if (!parsed) return null;
  const rows = await Promise.all(parsed.entities.map((e) => c.planned(e)));
  const plan = rows.flatMap((r) => r ? [r.plan] : []);
  if (plan.length !== rows.length) return null;
  const names = Object.assign({}, ...rows.map((r) => r?.names));
  const tasks = plan.length > 0 && plan.every((p) => p.kind === "task" && p.result && !p.result.reminder);
  const prev = tasks && prior?.ask.state === "open" ? prior : null;
  const dates = new Set(prev?.save.plan.map((p) => p.result?.date));
  const day = dates.size === 1 ? prev?.save.plan[0]?.result?.date : undefined;
  const next = plan.map((p) => day && p.result && !p.result.date ? { ...p, result: { ...p.result, date: day } } : p);
  const save: Save = { kind: "save", plan: [...(prev?.save.plan ?? []), ...next], names: { ...prev?.save.names, ...names }, ...(tasks ? { list: true } : {}) };
  return { save, over: prev?.id };
}

export const multiline = (text: string) => /[\r\n\v\f\u0085\u2028\u2029]/.test(text);
const START = /^(?:(?:ok(?:ay)?|please|yes|just|now|go ahead(?: and)?|(?:can|could|would|will) you)[, ]+)*(?:(did you|have you)(?: already)? )?(add(?:ed)?|sav(?:e|ed)|put|make|create|keep|turn) (.+)$/;
const DEST = /\s+(?:(?:on|onto|in|into|to|as|for) )?(?:(?:the|my|our) )?(?:task list|to[ -]?do list|tasks?|to[ -]?dos?|list)$/;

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
