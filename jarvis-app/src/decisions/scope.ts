// WHICH DECISION GOVERNS HERE (10/10 item 16, 24 December 2026). Astra: "Keep explicit decisions with scope, source, effective date and
// replacement history ... Give conflicting personal and foundation rules. Override one for one client. Start a fresh thread. Retrieve the
// right rule."
//
// A decision applies where its homes say: a person, a project or goal, an area, or (with no home) everywhere. Asked about one person, the
// decision made for that person wins over one made for their area, which wins over one made for everywhere. A decision made for another
// person or another area never applies, however well its words fit. Nothing here guesses: asked with no place named, two decisions that
// apply in different places are both shown, by place. Pure, so the chat, the tests and any later reader decide the same way.
import { linksOf, type DecisionRecord, type DecisionRecordData } from "./types";

/** In force on a day: not replaced, not revoked, and started. */
export const inForce = (d: DecisionRecordData, today: string): boolean => !d.supersededById && !d.revokedAt && (!d.effectiveOn || d.effectiveOn <= today);
/** Recorded, with a first day still ahead. */
export const startsLater = (d: DecisionRecordData, today: string): boolean => !d.supersededById && !d.revokedAt && !!d.effectiveOn && d.effectiveOn > today;
/** The day it took, or takes, effect. */
export const effectiveDay = (d: DecisionRecordData): string => d.effectiveOn ?? d.createdAt.slice(0, 10);

/** Where a question is asked about. `areas` are the areas the person named is in, so a decision for their area reaches them. */
export interface Where { personId?: string; area?: string; areas?: readonly string[] }

const SMALL = new Set(["a", "an", "the", "my", "our", "of", "on", "to", "for", "in", "at", "and", "or", "with", "about", "is", "are", "do", "we", "i", "any", "all", "that", "this"]);
const stem = (w: string): string => (w.length > 3 && w.endsWith("ies") ? w.slice(0, -3) + "y" : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
export const topicWords = (s: string): string[] => [...new Set(s.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter((w) => w && !SMALL.has(w)).map(stem))];

/** A decision is about a topic when every word of the topic is in what was decided or why. */
export function isAbout(d: DecisionRecordData, topic: string): boolean {
  const want = topicWords(topic);
  if (want.length === 0) return false;
  const have = new Set(topicWords(`${d.decision} ${d.why ?? ""}`));
  return want.every((w) => have.has(w));
}

/** How narrow a decision's place is: 3 a person, 2 a project, goal or task, 1 an area, 0 everywhere. */
export function reach(d: DecisionRecordData): 0 | 1 | 2 | 3 {
  const l = linksOf(d);
  if (l.some((x) => x.type === "person")) return 3;
  if (l.some((x) => x.type === "project" || x.type === "goal" || x.type === "task")) return 2;
  return l.length > 0 ? 1 : 0;
}

/** Where it applies, in his words: the names of its homes, or nothing for everywhere. */
export const placeNames = (d: DecisionRecordData): string[] => linksOf(d).map((l) => l.label).filter(Boolean);

/** Does a decision reach the place asked about? One with no home reaches everywhere; one for a person only that person; one for an area
 *  that area and the people in it. A project, goal or task decision is about that thing and reaches no person or area question. */
export function reaches(d: DecisionRecordData, where: Where): boolean {
  const l = linksOf(d);
  if (l.length === 0) return true;
  const people = l.filter((x) => x.type === "person"), areas = l.filter((x) => x.type === "org");
  if (people.length > 0) return !!where.personId && people.some((x) => x.id === where.personId);
  if (areas.length > 0) {
    const asked = [...(where.area ? [where.area] : []), ...(where.areas ?? [])];
    return areas.some((x) => asked.includes(x.id));
  }
  return false;
}

export interface Governing {
  /** The decision that governs, or null: none fits, or two fit in different places and no place was named. */
  rule: DecisionRecord | null;
  /** In force, about the same thing, reaching the same place, and set aside by a narrower one. Widest last. */
  over: DecisionRecord[];
  /** As narrow as the rule and about the same thing: two decisions that disagree in one place. He settles those. */
  tied: DecisionRecord[];
  /** No place was named and these apply in different places. Never chosen between. */
  split: DecisionRecord[];
  /** About it, recorded, and not started yet. */
  later: DecisionRecord[];
  /** About it and revoked: said, so "nothing in force" is never taken for "never decided". */
  revoked: DecisionRecord[];
}

const newest = (a: DecisionRecord, b: DecisionRecord): number => effectiveDay(b.data).localeCompare(effectiveDay(a.data)) || b.data.createdAt.localeCompare(a.data.createdAt);

/** The decision that governs a topic in a place. `all` is every record (listAll), so a revoked one can be named as revoked. */
export function governing(all: readonly DecisionRecord[], topic: string, where: Where | null, today: string): Governing {
  const about = all.filter((r) => isAbout(r.data, topic));
  const live = about.filter((r) => inForce(r.data, today));
  const later = about.filter((r) => startsLater(r.data, today)).sort(newest);
  const revoked = about.filter((r) => !!r.data.revokedAt && !r.data.supersededById);
  const none: Governing = { rule: null, over: [], tied: [], split: [], later, revoked };
  if (!where) {
    if (live.length === 0) return none;
    // One place between them (the same homes, or none): the newest governs. Different places: both are shown and none is picked.
    const key = (r: DecisionRecord) => linksOf(r.data).map((l) => l.id).sort().join(",");
    if (new Set(live.map(key)).size > 1) return { ...none, split: [...live].sort((a, b) => reach(b.data) - reach(a.data) || newest(a, b)) };
    const [rule, ...tied] = [...live].sort(newest);
    return { ...none, rule: rule!, tied };
  }
  const fit = live.filter((r) => reaches(r.data, where)).sort((a, b) => reach(b.data) - reach(a.data) || newest(a, b));
  if (fit.length === 0) return { ...none, later: later.filter((r) => reaches(r.data, where)), revoked: revoked.filter((r) => reaches(r.data, where)) };
  const top = reach(fit[0]!.data);
  return { rule: fit[0]!, tied: fit.slice(1).filter((r) => reach(r.data) === top), over: fit.filter((r) => reach(r.data) < top), split: [],
    later: later.filter((r) => reaches(r.data, where)), revoked: revoked.filter((r) => reaches(r.data, where)) };
}
