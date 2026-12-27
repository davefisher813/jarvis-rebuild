// SEVERAL REMINDERS AT ONCE, BY WHY THEY SIT (Dave, 24 December 2026: "I have a bunch of reminders I need to clear out"). Until 27 December 2026 that line was
// saved as a task to do it, "delete my old reminders" looked for one with that name, and "what reminders did I never do" had no answer without the AI.
//
// Which ones he means is read from his words and worked out from the reminders themselves, by the one rule his assistants go by (tasks/reminders.ts,
// dayGoneBy), so what he asks for and what they flag are the same ones. Marking them done, off or on is at once, with one receipt and one Undo. Deleting is a
// card with their names on it. One of his by its name ("clear my dentist reminder") is never read here. Pure.
import type { TaskItem } from "../tasks/TasksService";
import { dayGoneBy, repeatRuleOf, scheduleKindOf, viewOf } from "../tasks/reminders";
import { tidyAsk } from "./eventChange";

/** Why they sit. "all": he said all of them. "some": he did not say which. */
export type PileSort = "old" | "missed" | "off" | "untimed" | "done" | "all" | "some";
export interface PileAsk { do: "delete" | "clear" | "done" | "off" | "on" | "look"; which: PileSort }

const OLD = "old(?:er)?|past|expired|stale|out-?dated|out of date|left ?over|lingering|dead|ancient|passed|undone|unfinished|never[- ]done|forgotten|neglected|useless|pointless|unneeded|unnecessary|irrelevant";
const SORTS: [PileSort, string][] = [["done", "done|finished|completed?|checked[- ]off|ticked[- ]off"], ["missed", "missed|late|over ?due|past due"], ["old", OLD], ["off", "paused|muted|silenced|turned[- ]off|switched[- ]off|inactive"], ["untimed", "untimed|timeless"]];
const ANY = SORTS.map(([, w]) => w).join("|");
const SOME = "(?:(?:a\\s+(?:bunch|lot|ton|few|couple|pile|stack|handful|whole bunch)(?:\\s+of)?|lots\\s+of|tons\\s+of|some|all(?:\\s+of)?|every\\s+one\\s+of|every|each\\s+of|the\\s+rest\\s+of|these|those|any)\\s+)?(?:(?:my|the|our|these|those)\\s+)?";
/** What he says after them: "that already passed", "I never did", "with no time", "from last month". */
const AFTER: [PileSort, RegExp][] = [
  ["untimed", /^(?:(?:that|which)\s+)?(?:(?:have|has|with|without|got)\s+)?(?:no|any|a|n[o']t have a)\s*(?:set\s+)?times?(?:\s+(?:set|on them))?$|^without\s+(?:a\s+)?times?$|^(?:that|which)\s+(?:do\s*n['o]?t|do not)\s+have\s+(?:a\s+|any\s+)?times?(?:\s+set)?$/i],
  ["missed", /^(?:(?:that|which)\s+)?(?:i(?:['\s]?ve)?\s+)?(?:have\s+)?missed$|^(?:that|which)\s+(?:are|were)\s+(?:late|overdue|missed)$/i],
  ["old", /^(?:(?:that|which)\s+)?(?:(?:i|we)\s+)?(?:have\s+)?(?:never|did\s*n['o]?t|did not|have\s*n['o]?t|have not)\s+(?:(?:ever|actually)\s+)?(?:do|did|done|get to|got to|gotten to|got around to|finish(?:ed)?|check(?:ed)?(?:\s+off)?|complete[d]?|mark(?:ed)?(?:\s+(?:as\s+)?done)?|tick(?:ed)?(?:\s+off)?)$|^(?:(?:that|which)\s+)?(?:(?:are|have|were|is|has)\s+)?(?:(?:already|long|all|just|way)\s+)*(?:old|passed|past|gone(?: by)?|expired|over with|out of date|went by|stale)$|^(?:whose|where the)\s+(?:day|date|time)s?\s+(?:(?:has|have)\s+)?(?:already\s+)?(?:passed|gone(?: by)?)$|^from\s+(?:before|(?:last|past)\s+(?:week|month|year)|(?:days|weeks|months|a while|ages)\s+ago|a while back|way back|earlier this (?:week|month)|the past)$/i],
  ["off", /^(?:(?:that|which)\s+)?(?:are\s+)?(?:paused|muted|(?:turned|switched)\s+off|off)$/i],
  ["done", /^(?:(?:that|which)\s+)?(?:(?:are|i(?:['\s]?ve)?|have)\s+)*(?:already\s+)?(?:done|did|finished|completed|checked off)$/i],
  ["some", /^(?:(?:that|which)\s+)?(?:i\s+)?(?:do\s*n['o]?t|do not|no longer)\s+(?:need|want|use|care about)(?:\s+(?:any\s?more|now))?$/i],
];
const VERBS: [PileAsk["do"], string][] = [
  ["delete", "delete|remove|erase|trash|get\\s+rid\\s+of|throw\\s+(?:out|away)|toss(?:\\s+out)?|scrap|ditch|lose|kill"],
  ["clear", "clear(?:\\s+(?:out|off|away|up))?|clean(?:\\s+(?:out|up|off))?|wipe(?:\\s+(?:out|away))?|empty(?:\\s+out)?|purge|dump"],
  ["look", "go\\s+(?:through|over)|deal\\s+with|sort(?:\\s+(?:out|through))?|tidy(?:\\s+up)?|review|catch\\s+up\\s+on|handle|take\\s+care\\s+of|look\\s+(?:at|over|through)|figure\\s+out\\s+what\\s+to\\s+do\\s+with"],
  ["off", "turn\\s+off|switch\\s+off|pause|mute|silence|stop|disable"],
  ["on", "turn\\s+(?:back\\s+)?on|switch\\s+(?:back\\s+)?on|un-?pause|un-?mute|resume|restart|enable"],
  ["done", "check\\s+off|tick\\s+off|cross\\s+off|complete|finish|close\\s+out"],
];
/** What comes before the asking: "I need to", "time to", "help me". */
const WANT = "(?:(?:so|and|also|then|well|ok(?:ay)?|hey|let['\u2019]?s|let\\s+us|(?:it['\u2019]?s\\s+)?(?:about\\s+)?time\\s+to|help\\s+me(?:\\s+to)?|just|go\\s+ahead\\s+and|please|can\\s+(?:you|we)|could\\s+(?:you|we))[,\\s]+)*(?:(?:i|we)(?:['\u2019](?:d|ll|ve|m))?\\s+(?:(?:really|just|still|also|probably|definitely|seriously|should)\\s+)*(?:(?:want|need|have|got|gotta|ought|would\\s+like|like|am\\s+going|going|gonna|wanna)(?:\\s+to)?\\s+)?)?(?:(?:finally|just|really|quickly|go\\s+ahead\\s+and)\\s+)*";
const NOUN = `${SOME}((?:(?:${ANY}|one-?time|single)\\s+(?:(?:and|or)\\s+)?)*)reminders`;
const STARTS = VERBS.map(([to, v]) => [to, new RegExp(`^${WANT}(?:${v})\\s+(${NOUN})(?:\\s+(.+))?$`, "i")] as const);
const MARKED = new RegExp(`^${WANT}(?:mark|check|tick|cross|set)\\s+(?:off\\s+)?(${NOUN})\\s+(.*?)\\s*(?:as\\s+|to\\s+)?(?:done|complete|completed|finished|off)$`, "i");
/** "Turn my reminders back on", "clear my old reminders out": the verb with them in the middle of it. */
const SPLIT: [PileAsk["do"], RegExp][] = [["off", new RegExp(`^${WANT}(?:turn|switch)\\s+(${NOUN})\\s+(.*?)\\s*off$`, "i")], ["on", new RegExp(`^${WANT}(?:turn|switch)\\s+(${NOUN})\\s+(.*?)\\s*(?:back\\s+)?on(?:\\s+again)?$`, "i")], ["clear", new RegExp(`^${WANT}(?:clear|clean|wipe|empty|throw|toss)\\s+(${NOUN})\\s+(.*?)\\s*(?:out|away|up|off)$`, "i")]];
/** "I have a bunch of old reminders I need to clear out", "my old reminders need to go". */
const HAVE = new RegExp(`^(?:(?:i|we)(?:['\u2019]ve)?\\s+(?:(?:still|also|just|realized\\s+i|noticed\\s+i)\\s+)*(?:have|got|have\\s+got|see)|there(?:['\u2019]?s|\\s+is|\\s+are))\\s+(?:still\\s+)?(${NOUN})(?:\\s+(.+?))?$`, "i");
const TO_DO = new RegExp(`^(?:(?:that|which)\\s+)?(?:(?:i|we)\\s+)?(?:(?:really|still|just)\\s+)*(?:need|needs|want|have|got|gotta|should|must)(?:\\s+to)?(?:\\s+(?:be|get))?\\s+(${VERBS.map(([, v]) => v).join("|")}|cleared(?:\\s+(?:out|up))?|cleaned(?:\\s+(?:out|up))?|deleted|removed|gone|go|clearing(?:\\s+(?:out|up))?|cleaning(?:\\s+(?:out|up))?|deleting)$`, "i");
const NEED = new RegExp(`^(${NOUN})\\s+(.+)$`, "i");

const sortsIn = (words: string): PileSort | null => SORTS.find(([, w]) => new RegExp(`\\b(?:${w})\\b`, "i").test(words))?.[0] ?? null;
const ALL = /^(?:all|every|each|the\s+rest)\b/i;
/** Which of them the words name. Null: words are left that name something else, so it is not about a pile at all. */
function whichOnes(noun: string, sort: string, after: string): PileSort | null {
  const rest = after.trim();
  const said = rest ? AFTER.find(([, re]) => re.test(rest))?.[0] : undefined;
  if (rest && !said) return null;
  const first = sortsIn(sort ?? "");
  return first ?? (said && said !== "some" ? said : null) ?? (said ? "some" : ALL.test(noun.trim()) ? "all" : "some");
}
const VERB_OF = (v: string): PileAsk["do"] => VERBS.find(([, w]) => new RegExp(`^(?:${w})$`, "i").test(v.trim()))?.[0] ?? (/^delet|^remov/i.test(v) ? "delete" : "clear");

/** What he wants done with several of his reminders, or null. */
export function readPile(raw: string): PileAsk | null {
  if (raw.length > 160 || /\n/.test(raw.trim()) || !/\breminders\b/i.test(raw) || /\?\s*$/.test(raw.trim())) return null;
  const t = tidyAsk(raw).replace(/[\u2019]/g, "'").replace(/\s+/g, " ").trim();
  const marked = MARKED.exec(t), done = marked && whichOnes(marked[1]!, marked[2]!, marked[3] ?? "");
  if (done) return { do: "done", which: done };
  for (const [to, re] of SPLIT) { const m = re.exec(t), which = m && whichOnes(m[1]!, m[2]!, m[3] ?? ""); if (which) return { do: to, which }; }
  for (const [to, re] of STARTS) { const m = re.exec(t), which = m && whichOnes(m[1]!, m[2]!, m[3] ?? ""); if (which) return { do: to, which }; }
  // He has them, and says what they need or only that they are there. "I have a bunch of reminders" alone is news, and asks for nothing.
  const has = HAVE.exec(t) ?? NEED.exec(t);
  if (!has) return null;
  const tail = (has[3] ?? "").trim(), needs = TO_DO.exec(tail) ?? (/^(?:need|should|have|gotta|must)\b/i.test(tail) ? null : TO_DO.exec(tail.replace(/^.*?\s+(?=(?:(?:that|which)\s+)?(?:(?:i|we)\s+)?(?:need|should|have to|want|gotta)\b)/i, "")));
  if (needs) { const between = tail.slice(0, tail.length - needs[0].length).trim(), which = whichOnes(has[1]!, has[2]!, between); return which && { do: VERB_OF(needs[1]!), which }; }
  const which = HAVE.test(t) ? whichOnes(has[1]!, has[2]!, tail) : null;
  return which && which !== "some" && which !== "all" ? { do: "look", which } : null;
}

/** The sort a question about them names: "what reminders did I never do", "any old reminders", "which ones are off". Null: it names none. */
export function pileAsked(q: string): Exclude<PileSort, "all" | "some"> | null {
  if (!/\breminders?\b/.test(q)) return null;
  if (/\b(?:no|without an?|with no|not have an?) (?:set )?times?\b|\buntimed\b/.test(q)) return "untimed";
  if (/\b(?:paused|muted|silenced|(?:turned|switched) off|inactive)\b|\b(?:are|is) off\b/.test(q)) return "off";
  if (/\bmiss(?:ed|ing)?\b|\b(?:late|overdue|past due)\b/.test(q)) return "missed";
  if (new RegExp(`\\b(?:${OLD})\\b`).test(q) || /\b(?:never|did not|have not) (?:ever |actually )?(?:do|did|done|get to|got to|finish(?:ed)?|check(?:ed)? off|complete[d]?|mark(?:ed)?)\b|\b(?:already )?(?:passed|gone by|expired)\b|\bfrom (?:last|past) (?:week|month|year)\b/.test(q)) return "old";
  return null;
}

/** Ticked for good: a one-time one is over the day he ticks it, and is not there to be cleared as an old one. */
const over = (t: TaskItem): boolean => { const r = t.data.reminder!; return !!t.data.done || (repeatRuleOf(r).kind === "once" && !!r.lastDone && r.lastDone >= (r.startDate ?? "")); };
/** The ones that sit for that reason, the longest gone first. */
export function pileOf(which: PileSort, tasks: readonly TaskItem[], today: string, now: string): TaskItem[] {
  const all = tasks.filter((t) => !!t.data.reminder && !t.data.bill), live = all.filter((t) => !over(t));
  const old = live.filter((t) => dayGoneBy(t.data.reminder!, today)).sort((a, b) => a.data.reminder!.startDate!.localeCompare(b.data.reminder!.startDate!));
  switch (which) {
    case "old": return old;
    case "missed": return [...old, ...live.filter((t) => { const v = viewOf(t, today, now); return !!v?.missed && !v.letGo; }).sort((a, b) => a.data.reminder!.time.localeCompare(b.data.reminder!.time))];
    case "off": return live.filter((t) => t.data.reminder!.paused);
    case "untimed": return live.filter((t) => !t.data.reminder!.paused && (scheduleKindOf(t.data.reminder!) === "unscheduled" || !t.data.reminder!.time));
    case "done": return all.filter(over);
    default: return live;
  }
}
/** "Old Reminders", "Reminders Turned Off": what there are several of. */
export const pileName = (which: PileSort, n: number): string => { const r = n === 1 ? "Reminder" : "Reminders"; return { old: `Old ${r}`, missed: `Missed ${r}`, off: `${r} Turned Off`, untimed: `${r} With No Time`, done: `Finished ${r}`, all: r, some: r }[which]; };
