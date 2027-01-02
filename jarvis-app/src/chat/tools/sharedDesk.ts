// HIS LISTS AS THE AI MAY SEE THEM (Settings, "a switch that says what the AI may read must really stop that reading"). The tools that answer from his
// records, and the ones that check a change against them, read through this: a kind he has closed and an area he has made private are not there, and
// a closed list is named as one that was not read, so nothing is ever answered as if it were empty.
import { closedKinds, forAI, openPatterns } from "../../ai/whatItSees";
import { mayRead, type SeeKey } from "../../ai/aiGate";
import { getAIReads } from "../../ai/levelStore";
import { eventsForDate } from "../../schedule/calendar";
import { dedupeEvents } from "../../schedule/eventTwins";
import { EMPTY_TRACKER } from "../../money/tracker";
import type { Sources } from "../../search/find";
import type { Desk } from "../desk";
import { anyPrivateArea } from "../../categories/privateAreas";
import type { Elsewhere } from "../records/world";

const may = (k: SeeKey) => mayRead(getAIReads(), k);

export function deskForAI(d: Desk): Desk {
  const missed = new Set(d.missed), shut = <T>(k: SeeKey, name: string, read: () => Promise<T>, none: T) => async (): Promise<T> => { if (!may(k)) { missed.add(name); return none; } const v = await read(); for (const m of d.missed) missed.add(m); return v; };
  const events = shut("schedule", "calendar", async () => forAI({ events: await d.events(), categories: await d.areas() }).events, []);
  return {
    ...d, missed, events,
    tasks: shut("tasks", "tasks", async () => forAI({ tasks: await d.tasks(), categories: await d.areas() }).tasks, []),
    eventsOn: async (day) => eventsForDate(dedupeEvents(await events()), day),
    notes: shut("notes", "notes", async () => forAI({ notes: await d.notes(), categories: await d.areas() }).notes, []),
    people: async () => forAI({ people: await d.people(), categories: await d.areas() }).people,
    areas: async () => forAI({ categories: await d.areas() }).categories,
    decisions: async () => forAI({ decisions: await d.decisions(), categories: await d.areas() }).decisions,
    projects: async () => forAI({ projects: await d.projects(), categories: await d.areas() }).projects,
    goals: async () => forAI({ goals: await d.goals(), categories: await d.areas() }).goals,
    bills: shut("money", "bills", d.bills, []),
    money: shut("money", "money", d.money, EMPTY_TRACKER),
    accounts: shut("money", "accounts", d.accounts, []),
  };
}

/** Which of his records sit in an area he keeps private, for what the app itself has said about them (ai/whatItSees.ts, notFromPrivate). With no private area nothing is read. */
export async function privateOn(d: Desk): Promise<(r: { id: string }) => boolean> {
  if (!anyPrivateArea()) return () => false;
  const lists = { tasks: await d.tasks(), events: await d.events(), notes: await d.notes(), people: await d.people(), projects: await d.projects(), goals: await d.goals(), decisions: await d.decisions(), categories: await d.areas() };
  const open = forAI(lists), kept = new Set(Object.values(lists).flatMap((l) => l.map((x) => x.id)));
  for (const l of Object.values(open)) for (const x of l as readonly { id: string }[]) kept.delete(x.id);
  return (r) => kept.has(r.id);
}

/** The lists the one finder reads, the same way. */
export function sourcesForAI(s: Sources): Sources {
  const open = forAI(s), money = may("money");
  // What is off, or let go, is not something he stands by today.
  const live = (x: { data: { status?: string } }) => !x.data.status || x.data.status === "active";
  return { ...open, ...(money ? {} : { accounts: [], files: [], bills: [], receipts: [] }), ...(s.strands ? { strands: openPatterns(open.strands ?? []).filter(live) } : {}) };
}

/** What does not come off his lists, for a question the model asks. His mail has a tool of its own, and the conversation is the one it may be sent. */
export function elsewhereForAI(e: Elsewhere, said: () => Promise<readonly import("../ChatService").ChatMessage[]>): Elsewhere {
  const { mail: _m, lastMail: _l, inbox: _i, wrote: _w, letter: _t, ...rest } = e, health = may("health"), money = may("money");
  return {
    ...rest, history: [], prior: null, about: null, pin: undefined, allSaid: said,
    // Needs You draws everything of his, what he keeps from the AI too, and the Room is his and his assistants' own: neither goes. What waits for his OK names tasks.
    needs: undefined, room: undefined, ...(may("tasks") ? {} : { asked: async () => null }),
    everything: async () => { const r = await e.everything(); return { src: sourcesForAI(r.src), unread: r.unread }; },
    ...(money ? {} : { accounts: async () => null, left: async () => null }), ...(health ? {} : { sleep: async () => null, workouts: async () => null }), ...(may("schedule") ? {} : { kept: async () => [] }), ...(may("tasks") ? {} : { ticked: () => [] }),
  };
}
export const notShared = () => { const c = closedKinds(); return c.length ? { notShared: c } : {}; };
