// ONE FIX OF HIS THAT IS A RULE FROM NOW ON (W8, Dave's ruling relayed 1 January 2027: "corrections stick ... remembered as his standing rule, shown and editable, never
// silently generalised beyond its scope"). The conversation puts one on the change it came with (chat/lesson.ts), so the change, its receipt and its Undo carry it: what he put
// right and what was learned from it are one thing to take back.
import type { LearnedRulesService } from "./LearnedRulesService";
import type { LearnedRuleData } from "./types";
import { SPELLING_SCOPE } from "./spelling";

/** The area a thing that names this goes to. Quick Capture's own scope, and the same rules answer both doors. */
export const LABEL_SCOPE = "capture.category";
export interface Lesson {
  scope: typeof LABEL_SCOPE | typeof SPELLING_SCOPE;
  from: string;
  to: string;
  /** What he did, for the rule's own record. */
  evidence: string;
  /** The line on the receipt: "Remembered · Elite Squad Goes to Work". */
  says: string;
}
/** What came of it, for the way back: the rule it made, and the ones it took the place of. */
export interface Kept { id: string; gone: LearnedRuleData[] }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What a file that only learns from his fixes is handed: it can keep one and take it back, and it can never act on one. */
export type Learns = Pick<LearnedRulesService, "list" | "recordCorrection" | "delete" | "restore">;

/** Keep it. Null when nothing was added: it stood already, or he has turned Keep Learning off. */
export async function keepLesson(rules: Pick<LearnedRulesService, "list" | "recordCorrection" | "delete">, l: Lesson, thread?: string | null): Promise<Kept | null> {
  const all = (await rules.list()).filter((r) => r.data.scope === l.scope), was = all.find((r) => r.data.from === l.from);
  const made = await rules.recordCorrection("alias", l.scope, l.from, l.to, l.evidence, Date.now(), { ...(thread ? { thread } : {}), sticks: true });
  if (!made) return null;
  // "Kerrigan, not Carrigan", and later "Carrigan, not Kerrigan": he changed his mind, and the two would answer each other.
  const back = l.scope === SPELLING_SCOPE ? all.find((r) => same(r.data.from, l.to) && same(r.data.to, l.from)) : undefined;
  if (back) await rules.delete(back.id);
  return { id: made.id, gone: [was, back].flatMap((r) => (r ? [r.data] : [])) };
}

/** Take it back: the rule goes, and what it took the place of stands again. "changed": he has pointed it somewhere else since, and that is his. */
export async function dropLesson(rules: Pick<LearnedRulesService, "list" | "delete" | "restore">, k: Kept, to: string): Promise<true | "changed"> {
  const now = (await rules.list()).find((r) => r.id === k.id);
  if (now && now.data.to !== to) return "changed";
  // Forgotten by him already: what stood before it is not brought back behind him.
  if (!now) return true;
  await rules.delete(k.id);
  for (const d of k.gone) await rules.restore(d);
  return true;
}
