import type { Category } from "../categories/types";
import { closedKindAreas, withoutAreas, withoutPrivate, type Lists } from "../categories/privateAreas";
import { SEE_KEYS, mayRead, type AIReads, type SeeKey } from "./aiGate";
import { getAIReads } from "./levelStore";

// WHAT IT SEES, WHERE A PROMPT IS PUT TOGETHER (Settings B, Dave 25 December 2026; "a switch that says what the AI may read must really stop
// that reading"). One switch per kind of thing. aiGate.ts refuses a call that is ABOUT a closed kind; this file is the other half: whatever is
// gathered around a call leaves a closed kind out. Every list the AI is handed goes through `forAI`, which also keeps his private areas out,
// so there is one door and not two.
//
//   tasks     no task, no reminder, and nothing counted off them (a goal's standing, the month's numbers)
//   schedule  no event, no place, no routine
//   notes     no note, by title or by text
//   email     no thread: the mail screens' own calls name it and are refused; the chat's email lookup answers that it is closed
//   money     no account, bill, payday or file of a bill, and nothing in his money area
//   health    no workout, no number, no training line, and nothing in his health area
//
// What has no switch and is always there: his name, his areas, people, goals and projects by name, and how he likes to talk. The page says so.
// What he types, pastes or photographs for it in the moment is his to hand over and is not one of these.

/** The kinds he has closed, in the page's order. */
export function closedKinds(reads: AIReads = getAIReads()): SeeKey[] {
  return SEE_KEYS.filter((k) => !mayRead(reads, k));
}

/** The lists with everything he has closed, and everything private, left out. */
export function forAI<T extends Lists>(lists: T, reads: AIReads = getAIReads()): T {
  const open = withoutPrivate(lists);
  const shut = closedKinds(reads);
  if (shut.length === 0) return open;
  const areas = closedKindAreas({ money: shut.includes("money"), health: shut.includes("health") }, lists.categories as readonly Pick<Category, "id" | "data">[] | undefined);
  // The area itself keeps its name; what is inside it goes.
  const kept = { ...withoutAreas(open, areas), ...(open.categories ? { categories: open.categories } : {}) };
  const d = (r: { data: object }) => r.data as { bill?: unknown; gym?: unknown };
  if (kept.tasks) kept.tasks = shut.includes("tasks") ? [] : shut.includes("money") ? kept.tasks.filter((t) => !d(t).bill) : kept.tasks;
  if (kept.events) kept.events = shut.includes("schedule") ? [] : shut.includes("health") ? kept.events.filter((e) => !d(e).gym) : kept.events;
  if (kept.notes && shut.includes("notes")) kept.notes = [];
  return kept as T;
}

/** A thing's kind, for a line of text that carries only a reference to it (a receipt, a lookup's row). */
const KIND: Record<string, SeeKey> = { task: "tasks", event: "schedule", note: "notes", thread: "email", bill: "money", expense: "money", account: "money", file: "money", workout: "health", metric: "health" };
export function refsOpen(refs: readonly { kind: string }[] | undefined, reads: AIReads = getAIReads()): boolean {
  return !refs?.some((r) => { const k = KIND[r.kind]; return !!k && !mayRead(reads, k); });
}

/** What the thread already says, for a call that sends the conversation back. The app's own answers from his records ("$412 left", the day's
 *  list) are his things read aloud, so with anything closed they stay on the screen and are not sent. */
export function saidForAI<T extends { data: { provenance?: { kind: string } } }>(thread: readonly T[], reads: AIReads = getAIReads()): T[] {
  if (closedKinds(reads).length === 0) return [...thread];
  return thread.filter((m) => m.data.provenance?.kind !== "records" && m.data.provenance?.kind !== "action");
}
