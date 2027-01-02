import type { LearnedRule, LearnedRulesService } from "../rules/LearnedRulesService";
import type { StrandsService } from "./strands/StrandsService";
import type { Strand, StrandSource } from "./strands/types";
import type { BrainMemoryService } from "../ai/brainMemoryService";
import { filedFromLabel, type BrainMemoryRow } from "../ai/brainMemory";
import type { BrainDocService } from "./docs/BrainDocService";
import { needsReview, scopeWords } from "../rules/scope";
import { SPELLING_SCOPE } from "../rules/spelling";
import { tuningLine } from "../rules/tuning";
import { shortDate } from "../shared/dateFormat";
import { lineCase, titleCase } from "../shared/casing";

// EVERYTHING IT LEARNED, IN ONE LIST (Settings B, Dave 25 December 2026: "Memory says where it came from. Tap one to fix it or forget it").
// What HAiGEN has learned about him sits in four stores, each with its own page: rules earned from his corrections, facts it noticed or he
// told it, what he filed, and the habits he said yes to. This reads them into one shape, each with where it came from in plain words, and
// forgets one, or all, through the store that owns it. It holds nothing itself.

export type LearnedThing =
  | { kind: "rule"; id: string; text: string; from: string; at: string; due: boolean; row: LearnedRule }
  | { kind: "strand"; id: string; text: string; from: string; at: string; due: false; row: Strand }
  | { kind: "memory"; id: string; text: string; from: string; at: string; due: false; row: BrainMemoryRow }
  | { kind: "habit"; id: string; text: string; from: string; at: string; due: false; row: string };

export interface LearnedStores {
  rules: Pick<LearnedRulesService, "list" | "delete" | "restore" | "clearPending" | "change">;
  strands: Pick<StrandsService, "list" | "edit" | "remove" | "letGo" | "putBack"> | null;
  memory: Pick<BrainMemoryService, "list" | "update" | "unfile" | "file"> | null;
  docs: Pick<BrainDocService, "get" | "save"> | null;
}

const HABITS = "habits";
const on = (iso: string): string => { const d = iso.slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? ` on ${shortDate(d)}` : ""; };
const STRAND_FROM: Record<StrandSource, (at: string) => string> = {
  watched: (at) => `It Noticed${on(at)}`,
  asked: (at) => `You Answered${on(at)}`,
  told: (at) => `You Said So${on(at)}`,
  uploaded: (at) => `From a File You Shared${on(at)}`,
};
/** A habit line is "2026-12-03: finishes most before noon" (today/patterns.appendHabit); one he typed on the page has no date. */
const HABIT = /^(\d{4}-\d{2}-\d{2}):\s*(.+)$/;

/** A name he put right, and how he spells it (rules/spelling.ts). */
const isSpelling = (r: LearnedRule) => r.data.scope === SPELLING_SCOPE;

/** `areaName` turns the area ids a rule is keyed on back into names; anything else is said as recorded. */
export async function readLearned(s: LearnedStores, areaName: (v: string) => string): Promise<LearnedThing[]> {
  const [rules, strands, memory, habits] = await Promise.all([s.rules.list(), s.strands?.list() ?? [], s.memory?.list() ?? [], s.docs?.get(HABITS) ?? ""]);
  const all: LearnedThing[] = [
    ...rules.map((r): LearnedThing => ({ kind: "rule", id: r.id, at: r.data.createdAt, due: needsReview(r.data), row: r,
      text: tuningLine(r) ?? (isSpelling(r) ? `${r.data.to}, Not ${r.data.from}` : titleCase(`${areaName(r.data.from)} means ${areaName(r.data.to)}`)), from: `Your Corrections${on(r.data.createdAt)}, ${scopeWords(r.data.scope)}` })),
    ...strands.map((x): LearnedThing => ({ kind: "strand", id: x.id, at: x.data.createdAt, due: false, row: x, text: lineCase(x.data.text), from: STRAND_FROM[x.data.source](x.data.createdAt) })),
    ...memory.map((m): LearnedThing => ({ kind: "memory", id: m.id, at: m.data.date ?? m.created_at, due: false, row: m, text: lineCase(m.data.text), from: `From ${filedFromLabel(m.data.source)}${on(m.data.date ?? m.created_at)}` })),
    ...habits.split("\n").map((l) => l.trim()).filter(Boolean).map((l): LearnedThing => {
      const m = HABIT.exec(l);
      return { kind: "habit", id: l, at: m?.[1] ?? "", due: false, row: l, text: lineCase(m?.[2] ?? l), from: m ? `You Agreed${on(m[1]!)}` : "Your Habits Page" };
    }),
  ];
  return all.sort((a, b) => b.at.localeCompare(a.at));
}

/** The words that may be fixed, as he would edit them: for a name he put right, how it is spelled. Null for any other rule, whose two sides are the app's own keys (forget it and
 *  correct again). */
export function wordsOf(t: LearnedThing): string | null {
  if (t.kind === "rule" && isSpelling(t.row)) return t.row.data.to;
  if (t.kind === "strand") return t.row.data.text;
  if (t.kind === "memory") return t.row.data.text;
  if (t.kind === "habit") return HABIT.exec(t.row)?.[2] ?? t.row;
  return null;
}

const withHabits = async (s: LearnedStores, change: (lines: string[]) => string[]) => {
  if (!s.docs) return;
  const now = (await s.docs.get(HABITS)).split("\n");
  await s.docs.save(HABITS, change(now).join("\n"));
};

/** The lines that went, back in the page as it is now, so whatever he wrote since stays. */
const habitsBack = (s: LearnedStores, lines: string[]) => withHabits(s, (l) => [...l.filter((x) => x.trim()), ...lines.filter((x) => !l.some((y) => y.trim() === x))]);

export async function fixLearned(s: LearnedStores, t: LearnedThing, words: string, today: string): Promise<void> {
  const text = words.trim();
  if (!text) return;
  if (t.kind === "rule") { if (isSpelling(t.row)) await s.rules.change(t.row, text); }
  else if (t.kind === "strand") await s.strands?.edit(t.row, text, today);
  else if (t.kind === "memory") { if (!(await s.memory?.update(t.id, { text }))) throw new Error("not written"); }
  else if (t.kind === "habit") await withHabits(s, (l) => l.map((x) => (x.trim() === t.row ? (HABIT.exec(t.row) ? `${HABIT.exec(t.row)![1]}: ${text}` : text) : x)));
}

/** Forget one. Returns the way back. */
export async function forgetLearned(s: LearnedStores, t: LearnedThing): Promise<() => Promise<void>> {
  if (t.kind === "rule") { await s.rules.delete(t.id); return async () => { await s.rules.restore(t.row.data); }; }
  if (t.kind === "strand") { await s.strands?.remove(t.row); return async () => { await s.strands?.putBack(t.row); }; }
  if (t.kind === "memory") { await s.memory?.unfile(t.id); return async () => { await s.memory?.file(t.row.data, t.id); }; }
  await withHabits(s, (l) => l.filter((x) => x.trim() !== t.row));
  return () => habitsBack(s, [t.row]);
}

/** Forget everything but what he turned on to keep. Every one is tried: one that will not go never stops the rest, and is counted. */
export async function forgetAll(s: LearnedStores, all: readonly LearnedThing[], keep: ReadonlySet<string>): Promise<{ left: number; back: () => Promise<void> }> {
  const undo: (() => Promise<void>)[] = [];
  let left = 0;
  for (const t of all) {
    if (keep.has(t.id) || t.kind === "habit") continue;
    try {
      // Starting over says nothing about whether a pattern was right, so a strand goes without counting against what noticed it.
      if (t.kind === "strand") { await s.strands?.letGo(t.id); undo.push(async () => { await s.strands?.putBack(t.row); }); }
      else undo.push(await forgetLearned(s, t));
    } catch { left++; }
  }
  // His habits are one page, so they go in one write.
  const gone = new Set(all.filter((t) => t.kind === "habit" && !keep.has(t.id)).map((t) => t.id));
  if (gone.size) try {
    await withHabits(s, (l) => l.filter((x) => !gone.has(x.trim())));
    undo.push(() => habitsBack(s, [...gone]));
  } catch { left += gone.size; }
  // A correction still waiting for its second is something it was about to learn.
  try { undo.push(await s.rules.clearPending()); } catch { /* it lapses by itself in thirty days */ }
  return { left, back: async () => {
    // Every one is put back that can be; one that fails is said after, and never keeps the rest away.
    const lost = (await Promise.all(undo.map((u) => u().then(() => false, () => true)))).filter(Boolean).length;
    if (lost) throw new Error(`${lost} not put back`);
  } };
}
