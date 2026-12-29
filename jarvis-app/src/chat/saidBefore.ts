// WHAT WAS SAID, READ BACK (Dave, 26 December 2026: "For me to just tell it to look back a few minutes and it can't means it's not going to operate in
// a way that's beneficial to users"). He told the chat to look back and add the tasks he had asked for, in the conversation he had asked for them in,
// and it answered that it could not see any.
//
// Every line of every conversation, found by its words or read in order, his own with what became of each: made, waiting for him, or never done. The
// app's own look-back (lookBack.ts) and the model's two tools for it (tools/readTools.ts) both read it here, so they cannot disagree about what he
// asked for. Pure: the lines are handed in.
import type { ChatMessage } from "./ChatService";
import { askOf } from "./ask";
import { askedWords } from "../search/find";
import { todayISO } from "../schedule/calendar";

const nowOf = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
/** "2026-12-26 17:45", where he is. */
export const stampOf = (iso: string): string => { const d = new Date(iso); return `${todayISO(d)} ${nowOf(d)}`; };
export const dayOf = (m: ChatMessage): string => todayISO(new Date(m.data.ts));
const first = (s: string) => s.trim().split("\n").filter(Boolean).slice(0, 2).join(" · ");

/** One line of his with everything that came back to it before he spoke again. */
export interface Turn { his: ChatMessage; after: ChatMessage[] }
export function turnsOf(msgs: readonly ChatMessage[]): Turn[] {
  const out: Turn[] = [];
  // The all-chats timeline interleaves threads. A delayed answer belongs only to
  // the most recent question in its own thread, even if another chat spoke last.
  const latest = new Map<string, Turn>();
  for (const m of msgs) {
    // One he forwarded here from another conversation was said there, and was answered there.
    if (m.data.receipt || m.data.fwd) continue;
    const thread = m.data.chat ?? "";
    if (m.data.role === "user") {
      const turn: Turn = { his: m, after: [] };
      latest.set(thread, turn);
      out.push(turn);
    } else latest.get(thread)?.after.push(m);
  }
  return out;
}

/** What became of what he said: what was made of it, what is waiting for him or for his agents, and what was left undone. */
export interface Fate { made: string[]; waiting: string[]; not: string[] }
/** The app's words for a change that did not happen, from every build that wrote one. */
export const NOT_DONE = /^(?:left (?:it|them) alone|not (?:saved|moved|cancelled|tracked|logged|changed|sent)|nothing\b|undone\b|kept for later|couldn['’]?t|i can(?:['’]?t|not)|no draft|what (?:did you mean|time)\b)/i;
export function fateOf(t: Turn): Fate {
  const f: Fate = { made: [], waiting: [], not: [] };
  for (const m of t.after) {
    const p = m.data.provenance, a = askOf(m), text = first(m.data.text);
    if (!p || p.plan) continue;
    if (a) {
      if (a.state === "done") (a.act || a.undo ? f.made : []).push(text);
      else if (a.state === "open" || a.state === "queued" || a.state === "running" || a.state === "blocked") f.waiting.push(a.title);
      else f.not.push(a.title);
    } else if (p.hand || p.later) f.waiting.push(text);
    else if (p.kind === "action") (NOT_DONE.test(text) || p.operation?.state === "undone" ? f.not : f.made).push(text);
    else if (p.kind === "error") f.not.push(text);
  }
  return f;
}

export interface Span { /** Days, both included. */ from?: string; to?: string; /** Or only what was said since then (ms). */ since?: number }
const inside = (m: ChatMessage, s: Span) => (!s.from || dayOf(m) >= s.from) && (!s.to || dayOf(m) <= s.to) && (!s.since || Date.parse(m.data.ts) >= s.since);
const spoken = (m: ChatMessage) => !m.data.receipt && !!m.data.text.trim();

const words = (s: string) => s.toLowerCase().replace(/[’']/g, "").split(/[^\p{L}\p{N}@.$]+/u).map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean);
const has = (all: readonly string[], w: string) => all.some((x) => x === w || (w.length > 3 && x.length > 3 && (x.startsWith(w) || w.startsWith(x))));
/** The lines that hold what he is looking for, oldest first. `loose`: no line holds all of it, so these are the ones that hold the most of it. */
export function saidWith(msgs: readonly ChatMessage[], query: string, o: Span & { who?: "me" | "haigen" | "any"; limit?: number } = {}): { hits: ChatMessage[]; total: number; loose?: true } {
  const need = askedWords(query), pool = msgs.filter((m) => spoken(m) && inside(m, o) && (o.who === "me" ? m.data.role === "user" : o.who === "haigen" ? m.data.role === "jarvis" : true));
  const scored = pool.map((m) => { const all = words(m.data.text); return { m, n: need.filter((w) => has(all, w)).length }; }).filter((x) => x.n > 0);
  const whole = scored.filter((x) => x.n === need.length), top = Math.max(0, ...scored.map((x) => x.n)), rows = whole.length ? whole : top * 2 >= need.length ? scored.filter((x) => x.n === top) : [];
  // The newest are the likeliest when there are more than are asked for, and they are read in the order they were said.
  const kept = rows.sort((a, b) => a.m.data.ts.localeCompare(b.m.data.ts)).slice(-(o.limit ?? 8)).map((x) => x.m);
  return { hits: kept, total: rows.length, ...(whole.length || !rows.length ? {} : { loose: true as const }) };
}

/** A stretch of the conversation in order. `around`: the lines on both sides of one. */
export function linesOf(msgs: readonly ChatMessage[], o: Span & { around?: string; limit?: number }): { lines: ChatMessage[]; more: number } {
  const all = msgs.filter(spoken), limit = o.limit ?? 40;
  if (o.around) {
    const at = all.findIndex((m) => m.id === o.around);
    if (at < 0) return { lines: [], more: 0 };
    const thread = all[at]!.data.chat ?? "";
    const same = all.filter((m) => (m.data.chat ?? "") === thread);
    const index = same.indexOf(all[at]!);
    const from = Math.max(0, Math.min(index - Math.floor(limit / 2), same.length - limit));
    const lines = same.slice(from, from + limit);
    return { lines, more: same.length - lines.length };
  }
  const rows = all.filter((m) => inside(m, o));
  return { lines: rows.slice(-limit), more: Math.max(0, rows.length - limit) };
}
