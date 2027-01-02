import type { Category } from "../categories/types";
import { closedKindAreas, inAnyArea, withoutAreas, withoutPrivate, type Lists } from "../categories/privateAreas";
import { closedIn, mayRead, type AIReads, type SeeKey } from "./aiGate";
import { getAIReads, getReadsClosedAt } from "./levelStore";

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
  return closedIn(reads);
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

/** What one record is about, for a call that is about that record alone: its own kind, and Money or Health when that is what it holds or the
 *  area it is filed in. So a step for "Pay Rent" is refused with Money closed, as "Pay Rent" on a list would have been left out. */
export function recordReads(data: object | null | undefined, ...own: SeeKey[]): SeeKey[] {
  if (!data) return own;
  const d = data as { bill?: unknown; gym?: unknown };
  const reads = new Set<SeeKey>(own);
  if (d.bill || inAnyArea(data, closedKindAreas({ money: true, health: false }))) reads.add("money");
  if (d.gym || inAnyArea(data, closedKindAreas({ money: false, health: true }))) reads.add("health");
  return [...reads];
}

/** The records a planner must give a slot to and may not name: private, or closed. It works out a day from the hours, not from the words. */
export function unnamed(lists: Lists, reads: AIReads = getAIReads()): Set<string> {
  const open = forAI(lists, reads);
  const kept = new Set([...(open.tasks ?? []), ...(open.events ?? [])].map((r) => r.id));
  return new Set([...(lists.tasks ?? []), ...(lists.events ?? [])].map((r) => r.id).filter((id) => !kept.has(id)));
}

/** Which switch a watched pattern belongs to, by what it was counted off. */
export function patternKind(derivation: string | undefined): SeeKey | null {
  if (!derivation || derivation === "principle") return null;
  if (/^(training|gym|sleep)/.test(derivation)) return "health";
  if (/^(email|gone_quiet|people_rhythm)/.test(derivation)) return "email";
  return "tasks";
}
/** What it noticed about him, less what it noticed in something he has closed: the pattern is that thing said in a line. */
export function openPatterns<T extends { data: { derivation?: string } }>(rows: readonly T[], reads: AIReads = getAIReads()): T[] {
  return rows.filter((x) => { const k = patternKind(x.data.derivation); return !k || mayRead(reads, k); });
}

type Named = { kind: string; id: string };
/** Every record a line of the conversation was made from. */
const namesIn = (p: { refs?: readonly Named[]; shown?: readonly Named[]; card?: { rows: readonly Named[] } } | undefined): Named[] => [...(p?.refs ?? []), ...(p?.shown ?? []), ...(p?.card?.rows ?? [])];
/** THE APP'S OWN ANSWERS OUT OF A PRIVATE AREA STAY ON THE SCREEN (fine:96). "What's today" reads out an appointment from an area he keeps private, and the next line he sends
 *  to the AI takes the conversation with it. An answer or a receipt that names one of those is not part of what goes. His own words always go. */
export function notFromPrivate<T extends { data: { role: string; provenance?: { refs?: readonly Named[]; shown?: readonly Named[]; card?: { rows: readonly Named[] } } } }>(thread: readonly T[], isPrivate: (r: Named) => boolean): T[] {
  return thread.filter((m) => m.data.role === "user" || !namesIn(m.data.provenance).some(isPrivate));
}

/** What the thread already says, for a call that sends the conversation back. The app's own answers from his records ("$412 left", the day's
 *  list) and what his assistants said are his things read aloud, so with anything closed they stay on the screen and are not sent. So does
 *  what the AI itself said before he closed it, which could be made of that very thing. His own words always go. */
export function saidForAI<T extends { data: { role: string; ts?: string; provenance?: { kind: string; once?: true } } }>(said: readonly T[], reads: AIReads = getAIReads()): T[] {
  // What came of one private item he sent one time (ai/sendOnce.ts) was for that one time, and does not go again with the conversation.
  const thread = said.filter((m) => m.data.role === "user" || !m.data.provenance?.once);
  if (closedKinds(reads).length === 0) return thread;
  const since = getReadsClosedAt();
  return thread.filter((m) => {
    if (m.data.role === "user") return true;
    const kind = m.data.provenance?.kind;
    return kind !== "records" && kind !== "action" && kind !== "team" && !(since && (m.data.ts ?? "") < since);
  });
}
