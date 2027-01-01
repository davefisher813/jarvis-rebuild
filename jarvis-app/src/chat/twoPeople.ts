// TWO PEOPLE WITH ONE NAME (31 December 2026, from the stress bench). "Jesse's number is 555-201-9999", with Jesse Reed and Jesse Miller both in his
// contacts, was saved as a task by that name. It is a fact about one of them, and which one is his to say. The rest of the app already leaves a name that
// two people answer to alone (an event with "Jesse" is on nobody's record), so this is only for the lines that mean nothing without knowing whose it is.
//
// Pure. What he picks is the same line with the whole name in it, so it is read and done exactly as if he had said it that way.
import type { Read } from "./oneThing";

type Someone = { id: string; data: { name: string; aliases?: string[] } };
const FACT = /^((?:save|add|put|note|store|update|change|set|fix|correct)\s+)?([A-Za-z][\w-]*)(['\u2019]s\s+(?:(?:new|current|correct|right|cell|work|home)\s+)*(?:phone(?:\s+number)?|number|cell|mobile|e-?mail(?:\s+address)?|address|birthday)\s*(?:\s(?:is(?:\s+now)?|to|as)\s|\s*[:,=]\s*|\s(?=\+?[\d(]|\S+@))\s*\S.*|\s+lives\s+(?:at|in|on)\s+\S.*)$/i;
const GONE = /^((?:please\s+)?(?:delete|remove|erase)\s+(?:my\s+contact\s+)?)([A-Za-z][\w-]*)()[.!]*$/i;

export function whichOf(line: string, people: readonly Someone[]): Read | null {
  const t = line.trim(), gone = GONE.exec(t), m = FACT.exec(t) ?? gone;
  if (!m) return null;
  const said = m[2]!.toLowerCase(), one = (n: string) => n.trim().toLowerCase() === said;
  // Somebody whose whole name, or a name he gave them, is that word is the one he means.
  if (people.some((p) => one(p.data.name) || (p.data.aliases ?? []).some(one))) return null;
  const them = people.filter((p) => p.data.name.trim().split(/\s+/)[0]!.toLowerCase() === said);
  if (them.length < 2 || them.length > 8 || new Set(them.map((p) => p.data.name.toLowerCase())).size < them.length) return null;
  const name = them[0]!.data.name.trim().split(/\s+/)[0]!;
  return { kind: "choose", title: `Which ${name}?`, lines: [gone ? "Nothing Deleted Yet" : "Nothing saved yet"], options: them.map((p) => ({ key: p.id, label: p.data.name, say: `${m[1] ?? ""}${p.data.name}${m[3]!}` })) };
}
