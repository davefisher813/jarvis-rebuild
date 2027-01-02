// GETTING A THING BACK, IN HIS OWN WORDS (Dave, 28 December 2026: "Everything should be EASY for users"). "Bring back buy milk" answered "I Can't Find Buy Milk in
// Your Tasks · Nothing Was Changed": it had been deleted a minute before, it was in the Trash, and the Trash is on no menu. "Restore buy milk" was saved as a
// task called Restore Buy Milk.
//
// What he deleted is in one of two places: the Trash (data/trash.ts: a copy of every task, reminder, event, project, goal, bill, contact and decision, for
// thirty days), or, for a note, the note itself with the day it was deleted on it (Notes' own Recently Deleted). This reads the words that ask for one back
// and finds it by its name. Putting it back is the conversation's (oneThing.ts): at once, with a receipt and Undo, because a restore is not on the list of
// what asks (ownRule.ts). A delete still asks.
//
// A sure reading has to be SURE. "Undelete X" and "X from the trash" can only mean this, so they are always answered, found or not. "Restore the deck" and
// "bring the ladder back" are things people do: they are read as this only when something by that name really is deleted. Pure but for the desk it is handed.
import type { ItemData } from "@core";
import { ENTITY_TASK } from "../notes/types";
import { ENTITY_EVENT } from "../schedule/types";
import { ENTITY_PROJECT } from "../projects/types";
import { ENTITY_GOAL } from "../life/types";
import { ENTITY_PERSON } from "../people/types";
import { ENTITY_DECISION } from "../decisions/types";
import { ENTITY_MONEY_BILL } from "../money/ledger/types";
import { weekdayShortDate } from "../shared/dateFormat";
import { todayISO } from "../schedule/calendar";
import type { Desk } from "./desk";
import { whichNamed } from "./matching";
import { RESTORED_WORD, type AppChange, type RestoredOf } from "./tools/changes";

/** One thing he deleted that can still come back. */
export interface Gone { of: RestoredOf; id: string; title: string; /** The day it was deleted. */ on: string }

const KIND: Record<string, { of: RestoredOf; name: (d: ItemData) => unknown }> = {
  [ENTITY_TASK]: { of: "task", name: (d) => d.text }, [ENTITY_EVENT]: { of: "event", name: (d) => d.title }, [ENTITY_PROJECT]: { of: "project", name: (d) => d.title },
  [ENTITY_GOAL]: { of: "goal", name: (d) => d.title }, [ENTITY_MONEY_BILL]: { of: "bill", name: (d) => d.vendor }, [ENTITY_PERSON]: { of: "person", name: (d) => d.name },
  [ENTITY_DECISION]: { of: "decision", name: (d) => d.decision },
};
const day = (at: string | number): string => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : todayISO(d); };

/** Everything deleted that can still be put back, newest first. A Trash that could not be read is named in `desk.missed`, and is never an empty one. */
export async function goneThings(desk: Desk): Promise<Gone[]> {
  const [trash, notes] = await Promise.all([desk.trash(), desk.goneNotes()]);
  const out: Gone[] = [];
  for (const e of trash) {
    const k = KIND[e.entityType], title = k ? k.name(e.data) : null;
    if (!k || typeof title !== "string" || !title.trim()) continue;
    // A reminder is kept as a task, and is called what it is.
    out.push({ of: k.of === "task" && e.data.reminder ? "reminder" : k.of, id: e.id, title, on: day(e.deletedAt) });
  }
  for (const n of notes) out.push({ of: "note", id: n.id, title: n.data.title || "Untitled", on: day(n.data.deletedAt!) });
  return out.sort((a, b) => b.on.localeCompare(a.on));
}

/** The deleted things his words name: the one called exactly that when there is one, and otherwise every one they surely fit. */
export function goneNamed(query: string, of: RestoredOf | undefined, gone: readonly Gone[], o: { /** Only one called exactly that. */ exactly?: boolean } = {}): Gone[] {
  const kind = (g: Gone) => !of || g.of === of || (of === "task" && g.of === "reminder");
  const hits = whichNamed(query, gone.filter(kind), (g) => g.title).filter((h) => h.sure), exact = hits.filter((h) => h.exact);
  return (exact.length || o.exactly ? exact : hits).map((h) => h.row);
}

export const restoreOf = (g: Gone): Extract<AppChange, { kind: "restore" }> => ({ kind: "restore", of: g.of, id: g.id, title: g.title });
/** "Task · Deleted Mon, Dec 28": which one, when two fit. */
export const goneSays = (g: Gone): string => `${RESTORED_WORD[g.of]} · Deleted${g.on ? ` ${weekdayShortDate(g.on)}` : ""}`;

export interface GetBack {
  query: string;
  of?: RestoredOf;
  /** It can only mean this, so it is answered whether or not the thing is found. */
  must: boolean;
  /** "Bring back": said of a finished task too, and of a reminder that is turned off (changeWords.ts). */
  reopens: boolean;
}

const LEAD = "(?:(?:no|wait|oops|whoops|oh|ugh|sorry|ok|okay|hey|actually|please|pls|just|can\\s+you|could\\s+you|would\\s+you|you\\s+can|go\\s+ahead\\s+and|i\\s+(?:want|need)\\s+(?:you\\s+)?to|i\\s+(?:want|need)\\s+to)[,\\s]+)*";
const TAIL = "(?:\\s+(?:please|pls|for\\s+me|now|again))*";
const FROM = "(?:\\s+(?:from|out\\s+of|off)\\s+(?:the\\s+|my\\s+)?(?:trash|bin|recently\\s+deleted|deleted\\s+(?:things|items|notes)))";
const ONTO = "(?:\\s+(?:on|onto|to|in|into)\\s+(?:my|the)\\s+(?:list|lists|tasks?|to-?\\s?dos?|calendar|schedule|notes|reminders|contacts|goals|projects))";
/** The thing named first: "restore buy milk", "get back the camp ideas note". */
const VERB_FIRST = new RegExp(`^${LEAD}(un-?delete|un-?trash|un-?erase|recover|restore|bring\\s+back|get\\s+back|put\\s+back|i\\s+(?:want|need)\\s+back)\\s+(\\S.*?)(${FROM})?${ONTO}?${TAIL}$`, "i");
/** The thing in the middle: "bring buy milk back", "I want the camp ideas note back". */
const VERB_ROUND = new RegExp(`^${LEAD}(?:bring|get|put|i\\s+(?:want|need)|give\\s+me)\\s+(\\S.*?)\\s+back(${FROM})?${ONTO}?${TAIL}$`, "i");
/** "Get buy milk out of the trash". With nothing by that name there, it is something he does with his hands. */
const OUT_OF_IT = new RegExp(`^${LEAD}(?:get|take|pull|grab|fish|dig|move|bring|put)\\s+(\\S.*?)(${FROM})${ONTO}?${TAIL}$`, "i");
const KIND_SAID: readonly [RegExp, RestoredOf][] = [[/\s+(?:task|to-?\s?do)$/i, "task"], [/\s+reminder$/i, "reminder"], [/\s+(?:event|appointment|meeting)$/i, "event"], [/\s+(?:note|list)$/i, "note"], [/\s+project$/i, "project"], [/\s+goal$/i, "goal"],
  [/\s+(?:contact|card)$/i, "person"], [/\s+bill$/i, "bill"], [/\s+decision$/i, "decision"]];
/** A word that points and names nothing. "Put it back" is the last change taken back, and is read where that is (readLine.ts, readUndo). */
const POINTS = /^(?:it|that|this|them|those|these|everything|all|both|that\s+one|this\s+one|the\s+last\s+one|what\s+i\s+(?:just\s+)?deleted)$/i;

/** His words, when they ask for something deleted to come back. Null: they do not, or they point at a thing in place of naming it. */
export function readGetBack(line: string): GetBack | null {
  const t = line.trim().replace(/[?.!]+$/, "").replace(/\s+/g, " ");
  if (!t || t.length > 120 || /\n/.test(line.trim())) return null;
  const first = VERB_FIRST.exec(t), round = first ? null : VERB_ROUND.exec(t), out = first || round ? null : OUT_OF_IT.exec(t);
  if (!first && !round && !out) return null;
  const verb = first ? first[1]!.toLowerCase().replace(/\s+/g, " ") : "", from = !!(first ? first[3] : round?.[2]);
  let query = (first ? first[2]! : (round ?? out)![1]!).trim(), deleted = false;
  query = query.replace(/^(?:the|my|our|that|this)\s+/i, "");
  if (/^(?:deleted|trashed|erased|removed)\s+/i.test(query)) { deleted = true; query = query.replace(/^(?:deleted|trashed|erased|removed)\s+/i, ""); }
  query = query.replace(/\s+(?:i|we|you)\s+(?:just\s+)?(?:deleted|trashed|erased|removed|got\s+rid\s+of)$/i, () => { deleted = true; return ""; }).trim();
  let of: RestoredOf | undefined;
  for (const [re, k] of KIND_SAID) if (re.test(query) && query.replace(re, "").trim()) { of = k; query = query.replace(re, "").trim(); break; }
  // "Get back to Marco", "recover from the flu": where he is going, and no name for a thing.
  if (!query || POINTS.test(query) || /^(?:to|from|at|on|in|into|with|for|by|up|home|here|there|soon|later)\b/i.test(query)) return null;
  return { query, ...(of ? { of } : {}), must: from || deleted || /^un/.test(verb), reopens: verb === "bring back" };
}
