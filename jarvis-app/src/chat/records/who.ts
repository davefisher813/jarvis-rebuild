// WHICH OF HIS PEOPLE A QUESTION NAMES. Reading who a question is about is looking somebody up, and files nothing (CLAUDE.md: "a name in the
// words never picks a person" is about filing). A whole name said wins over everyone who shares a part of it. More than one that fits comes back
// as more than one: the caller asks.
import type { Person } from "../../people/types";
import { namePatterns } from "../../people/mentions";

export function peopleSaid(q: string, people: readonly Person[]): Person[] {
  const t = q.toLowerCase();
  const whole = people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((n) => { const l = n.trim().toLowerCase(); return l.length > 2 && new RegExp(`\\b${l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:'s)?\\b`).test(t); }));
  const longest = Math.max(0, ...whole.map((p) => p.data.name.length));
  if (whole.some((p) => p.data.name.includes(" "))) return whole.filter((p) => p.data.name.length === longest || !whole.some((o) => o !== p && o.data.name.toLowerCase().includes(p.data.name.toLowerCase())));
  return people.filter((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(t)));
}
/** The words of these people's names, to take out of what is asked about them ("Marcos number" is Marco's). */
export const nameWords = (...people: Person[]): string[] => people.flatMap((p) => [p.data.name, ...(p.data.aliases ?? [])]).flatMap((n) => n.toLowerCase().split(/\s+/)).flatMap((n) => [n, n + "s"]);
