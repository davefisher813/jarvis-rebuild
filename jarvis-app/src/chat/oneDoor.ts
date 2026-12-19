import type { TaskItem } from "../tasks/TasksService";
import { pickNext, reasonFor } from "../upnext/upnext";
import { totalHits, type SearchResults } from "../search/search";
import { lineCase } from "../shared/casing";

// THE ONE DOOR (the remodel, stage 1; Alfred's audit on Dave's order, 2026-12-19). The Focus sheet ("What should I do now") and
// the Search sheet fold into the talk bar: "Asking is searching now. The talk bar does it." Both are read here from the records,
// before any model, so the talk bar answers them with AI off, the same way the old sheets did.

type Ref = { kind: string; id: string; label: string };

/** "What should I do now", "what now", "what's next for me", "what should I work on". */
export function readWhatNow(raw: string): boolean {
  const q = raw.trim().toLowerCase().replace(/[?.!]+$/, "");
  return /^(what should i (do|work on|tackle)( now| next| first)?|what now|what do i do( now| next)?|what('| i)?s my next (task|thing)|what('| i)?s next for me)$/.test(q);
}

/** The next task, as the Focus sheet picked it (upnext.pickNext), with its one-line reason. */
export function whatNowAnswer(tasks: TaskItem[], today: string): { text: string; refs: Ref[] } {
  const t = pickNext(tasks, today);
  if (!t) return { text: "Nothing Open · You're Clear", refs: [] };
  return { text: `Do This Next · ${reasonFor(t, today, false)}`, refs: [{ kind: "task", id: t.id, label: t.data.text }] };
}

/** "Search X", "search for X", "look up X", "find my X", "where did I put X". The words searched, or null. A bare "Find the
 *  passport" stays a capture: it is how people write a task. */
export function readFind(raw: string): string | null {
  const t = raw.trim().replace(/[?.!]+$/, "");
  const m = t.match(/^(?:search(?: for)?|look up|find my|where did i (?:put|save|leave))\s+(?:my\s+|the\s+)?(.+)$/i);
  const q = m?.[1]?.trim();
  return q ? q : null;
}

/** What a search found, as a thread answer: the count, then every hit as a ref the thread can open, most useful kinds first. */
export function findAnswer(r: SearchResults, query: string): { text: string; refs: Ref[] } {
  const n = totalHits(r);
  if (n === 0) return { text: lineCase(`Nothing matching "${query}"`), refs: [] };
  const refs: Ref[] = [
    ...r.tasks.map((x) => ({ kind: "task", id: x.id, label: x.text })),
    ...r.events.map((x) => ({ kind: "event", id: x.id, label: x.title })),
    ...r.people.map((x) => ({ kind: "person", id: x.id, label: x.name })),
    ...r.notes.map((x) => ({ kind: "note", id: x.id, label: x.title })),
    ...r.projects.map((x) => ({ kind: "project", id: x.id, label: x.title })),
    ...r.goals.map((x) => ({ kind: "goal", id: x.id, label: x.title })),
    ...r.decisions.map((x) => ({ kind: "decision", id: x.id, label: x.decision })),
    ...r.facts.map((x) => ({ kind: "fact", id: x.id, label: x.text })),
  ];
  return { text: n === 1 ? "1 Found" : `${n} Found`, refs: refs.slice(0, 12) };
}
