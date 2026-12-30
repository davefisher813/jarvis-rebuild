// Resolve a reply against the rows in the conversation, never a second reading of a paste.
// The card holds the record ids, filing, titles and order across devices and reloads.
import { parseList } from "../paste/deterministic";
import { readWhen } from "../paste/when";
import { actOf, askOf, type Ask } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { LineContext } from "./oneThing";
import { pointsAt } from "./pointing";
import type { AppChange } from "./tools/changes";

type Save = Extract<AppChange, { kind: "save" }>;
export interface Displayed { id: string; ask: Ask; save: Save }

export function displayed(m: ChatMessage | undefined): Displayed | null {
  const ask = askOf(m), save = actOf(ask?.act);
  if (!m || !ask || ask.kind !== "approval" || ask.plan || save?.kind !== "save" || !save.list) return null;
  return { id: m.id, ask, save };
}

/** A second section beside an unanswered section makes one preview. A date on the new section
 * wins over any shared date. A different conversation turn ends the group. */
export async function listPreview(text: string, today: string, c: LineContext, prior: Displayed | null) {
  const parsed = parseList(text, today, c.ctx);
  if (!parsed) return null;
  const rows = await Promise.all(parsed.entities.map((e) => c.planned(e)));
  const plan = rows.flatMap((r) => r ? [r.plan] : []);
  if (plan.length !== rows.length) return null;
  const names = Object.assign({}, ...rows.map((r) => r?.names));
  const tasks = plan.length > 0 && plan.every((p) => p.kind === "task" && p.result && !p.result.reminder);
  const prev = tasks && prior?.ask.state === "open" ? prior : null;
  const dates = new Set(prev?.save.plan.map((p) => p.result?.date));
  const day = dates.size === 1 ? prev?.save.plan[0]?.result?.date : undefined;
  const next = plan.map((p) => day && p.result && !p.result.date ? { ...p, result: { ...p.result, date: day } } : p);
  const save: Save = { kind: "save", plan: [...(prev?.save.plan ?? []), ...next], names: { ...prev?.save.names, ...names }, ...(tasks ? { list: true } : {}) };
  return { save, over: prev?.id };
}

const START = /^(?:(?:ok(?:ay)?|please|yes|just|now|go ahead(?: and)?|(?:can|could|would|will) you)[, ]+)*(?:(did you|have you|have you already) )?(?:add(?:ed)?|sav(?:e|ed)|put|make|create|keep|schedule|turn) (.+)$/;
const DEST = /\s+(?:(?:on|onto|in|into|to|as|for) )?(?:(?:the|my|our) )?(?:task list|to[ -]?do list|tasks?|to[ -]?dos?|list)$/;

/** A status question never authorizes a write. Both the question and the instruction use the
 * same positions ("first two", "second and fourth", "both") as other answers in chat. */
export function listRequest(line: string, today: string, n: number) {
  if (line.length > 220 || /[\r\n]/.test(line)) return null;
  const words = line.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?]+$/, "").replace(/,? (?:please|thanks|for me)$/, "").replace(/\s+/g, " ");
  const match = START.exec(words);
  if (!match) return null;
  let what = match[2]!;
  const { day, time, repeat } = readWhen(what, today);
  if (time || repeat || day?.past || day?.through || day?.more || day?.clash) return null;
  if (day) what = what.replace(day.text, " ").replace(/\s+/g, " ").trim().replace(/ (?:due|for|by|on|to)$/, "");
  what = what.replace(DEST, "").replace(/\s+(?:on|to|for|as|in|into)$/, "")
    .replace(/^(them|those|these|that|it|this|they) (all|both)$/, "$2")
    .replace(/^(?:all of (?:it|that|this)|everything|the (?:whole|entire) list|the rest|the remaining ones)$/, "all")
    .replace(/^(?:all (?:of )?)?(these|those|them) (?:items|ones|tasks|things)$/, "$1");
  const indices = pointsAt(what, n);
  return indices === null ? null : { check: !!match[1], indices, day: day?.iso, what };
}
