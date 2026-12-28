// SEVERAL REMINDERS AT ONCE, BY WHY THEY SIT (Dave, 24 December 2026: "I have a bunch of reminders I need to clear out"). Until 27 December 2026 that line was
// saved as a task to do it, "delete my old reminders" looked for one with that name, and "what reminders did I never do" had no answer without the AI.
//
// Which ones he means is read from his words and worked out from the reminders themselves, by the one rule his assistants go by (tasks/reminders.ts,
// dayGoneBy), so what he asks for and what they flag are the same ones. Marking them done, off or on is at once, with one receipt and one Undo. Deleting is a
// card with their names on it. When he did not say which ("I need to clear out my reminders") he is shown what there is, with a tap for each way. One day of them
// ("clear my reminders for tomorrow") is that day and no more: what repeats is skipped on it and stays, and only what was for that one day would be deleted.
//
// One of his by its name ("clear my dentist reminder") is never read here. Pure but for the desk's own reads.
import type { TaskItem } from "../tasks/TasksService";
import { dayGoneBy, describeRepeat, repeatRuleOf, runsOn, scheduleKindOf, viewOf } from "../tasks/reminders";
import { addDays, fmtTime } from "../schedule/calendar";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";
import { keepAct, type AskOption } from "./ask";
import { readSpan, type AskSpan } from "./askSpan";
import type { Desk } from "./desk";
import { tidyAsk } from "./eventChange";
import type { Read } from "./oneThing";
import { subjectOf } from "./records/question";
import { taskFacts } from "./tools/changes";
import type { RecordSet } from "./tools/edits";
import type { ProposalContent } from "./tools/proposals";

/** Why they sit. "all": he said all of them. "some": he did not say which. */
export type PileSort = "old" | "missed" | "off" | "untimed" | "done" | "all" | "some";
export interface PileAsk { do: "delete" | "clear" | "done" | "off" | "on" | "look"; which: PileSort; /** The days he named: "for tomorrow", "from last week". */ days?: AskSpan; }

const OLD = "old(?:er)?|past|expired|stale|out-?dated|out of date|left ?over|lingering|dead|ancient|passed|undone|unfinished|never[- ]done|forgotten|neglected|useless|pointless|unneeded|unnecessary|irrelevant";
const SORTS: [PileSort, string][] = [["done", "done|finished|completed?|checked[- ]off|ticked[- ]off"], ["missed", "missed|late|over ?due|past due"], ["old", OLD], ["off", "paused|muted|silenced|turned[- ]off|switched[- ]off|inactive"], ["untimed", "untimed|timeless"]];
const ANY = SORTS.map(([, w]) => w).join("|");
const SOME = "(?:(?:a\\s+(?:bunch|lot|ton|few|couple|pile|stack|handful|whole bunch)(?:\\s+of)?|lots\\s+of|tons\\s+of|some|all(?:\\s+of)?|every\\s+one\\s+of|every|each\\s+of|the\\s+rest\\s+of|these|those|any|\\d{1,3}|two|three|four|five|six|seven|eight|nine|ten)\\s+)?(?:(?:my|the|our|these|those)\\s+)?";
/** What he says after them: "that already passed", "I never did", "with no time", "from last month". */
const AFTER: [PileSort, RegExp][] = [
  ["untimed", /^(?:(?:that|which)\s+)?(?:(?:have|has|with|without|got)\s+)?(?:no|any|a|n[o']t have a)\s*(?:set\s+)?times?(?:\s+(?:set|on them))?$|^without\s+(?:a\s+)?times?$|^(?:that|which)\s+(?:do\s*n['o]?t|do not)\s+have\s+(?:a\s+|any\s+)?times?(?:\s+set)?$/i],
  ["missed", /^(?:(?:that|which)\s+)?(?:i(?:['\s]?ve)?\s+)?(?:have\s+)?missed$|^(?:that|which)\s+(?:are|were)\s+(?:late|overdue|missed)$/i],
  ["old", /^(?:(?:that|which)\s+)?(?:(?:i|we)\s+)?(?:have\s+)?(?:never|did\s*n['o]?t|did not|have\s*n['o]?t|have not)\s+(?:(?:ever|actually)\s+)?(?:do|did|done|get to|got to|gotten to|got around to|finish(?:ed)?|check(?:ed)?(?:\s+off)?|complete[d]?|mark(?:ed)?(?:\s+(?:as\s+)?done)?|tick(?:ed)?(?:\s+off)?)$|^(?:(?:that|which)\s+)?(?:(?:are|have|were|is|has)\s+)?(?:(?:already|long|all|just|way)\s+)*(?:old|passed|past|gone(?: by)?|expired|over with|out of date|went by|stale)$|^(?:whose|where the)\s+(?:day|date|time)s?\s+(?:(?:has|have)\s+)?(?:already\s+)?(?:passed|gone(?: by)?)$|^from\s+(?:before|(?:days|weeks|months|a while|ages)\s+ago|a while back|way back|earlier this (?:week|month)|the past)$|^(?:(?:from|for|that (?:are|were) (?:from|for|due))\s+)?before\s+(?:today|now|this\s+(?:morning|week|month))$/i],
  ["off", /^(?:(?:that|which)\s+)?(?:are\s+)?(?:paused|muted|(?:turned|switched)\s+off|off)$/i],
  ["done", /^(?:(?:that|which)\s+)?(?:(?:are|i(?:['\s]?ve)?|have)\s+)*(?:already\s+)?(?:done|did|finished|completed|checked off)$/i],
  ["some", /^(?:(?:that|which)\s+)?(?:i\s+)?(?:do\s*n['o]?t|do not|no longer)\s+(?:need|want|use|care about)(?:\s+(?:any\s?more|now))?$/i],
];
const VERBS: [PileAsk["do"], string][] = [
  ["delete", "delete|remove|erase|trash|get\\s+rid\\s+of|throw\\s+(?:out|away)|toss(?:\\s+out)?|scrap|ditch|lose|kill"],
  ["clear", "clear(?:\\s+(?:out|off|away|up))?|clean(?:\\s+(?:out|up|off))?|wipe(?:\\s+(?:out|away))?|empty(?:\\s+out)?|purge|dump|cancel"],
  ["look", "go\\s+(?:through|over)|deal\\s+with|sort(?:\\s+(?:out|through))?|tidy(?:\\s+up)?|review|catch\\s+up\\s+on|handle|take\\s+care\\s+of|look\\s+(?:at|over|through)|figure\\s+out\\s+what\\s+to\\s+do\\s+with"],
  ["off", "turn\\s+off|switch\\s+off|pause|mute|silence|stop|disable|skip"],
  ["on", "turn\\s+(?:back\\s+)?on|switch\\s+(?:back\\s+)?on|un-?pause|un-?mute|resume|restart|enable"],
  ["done", "check\\s+off|tick\\s+off|cross\\s+off|complete|close\\s+out"],
];
/** What comes before the asking: "I need to", "time to", "help me". */
const WANT = "(?:(?:so|and|also|then|well|ok(?:ay)?|hey|let['\u2019]?s|let\\s+us|(?:it['\u2019]?s\\s+)?(?:about\\s+)?time\\s+to|help\\s+me(?:\\s+to)?|just|go\\s+ahead\\s+and|please|can\\s+(?:you|we)|could\\s+(?:you|we))[,\\s]+)*(?:(?:i|we)(?:['\u2019](?:d|ll|ve|m))?\\s+(?:(?:really|just|still|also|probably|definitely|seriously|should)\\s+)*(?:(?:want|need|have|got|gotta|ought|would\\s+like|like|am\\s+going|going|gonna|wanna)(?:\\s+to)?\\s+)?)?(?:(?:finally|just|really|quickly|go\\s+ahead\\s+and)\\s+)*";
const NOUN = `${SOME}((?:(?:${ANY}|one-?time|single)\\s+(?:(?:and|or)\\s+)?)*)reminders`;
const STARTS = VERBS.map(([to, v]) => [to, new RegExp(`^${WANT}(?:${v})\\s+(${NOUN})(?:\\s+(.+))?$`, "i")] as const);
const MARKED = new RegExp(`^${WANT}(?:mark|check|tick|cross|set)\\s+(?:off\\s+)?(${NOUN})\\s+(.*?)\\s*(?:as\\s+|to\\s+)?(?:done|complete|completed|finished|off)$`, "i");
/** "Turn my reminders back on", "clear my old reminders out": the verb with them in the middle of it. */
const SPLIT: [PileAsk["do"], RegExp][] = [["off", new RegExp(`^${WANT}(?:turn|switch)\\s+(${NOUN})\\s+(.*?)\\s*off$`, "i")], ["on", new RegExp(`^${WANT}(?:turn|switch)\\s+(${NOUN})\\s+(.*?)\\s*(?:back\\s+)?on(?:\\s+again)?$`, "i")], ["clear", new RegExp(`^${WANT}(?:clear|clean|wipe|empty|throw|toss)\\s+(${NOUN})\\s+(.*?)\\s*(?:out|away|up|off)$`, "i")]];
/** "I have a bunch of old reminders I need to clear out", "my old reminders need to go". */
const HAVE = new RegExp(`^(?:(?:(?:i|we)(?:['\u2019]ve)?\\s+)?(?:(?:still|also|just|realized\\s+i|noticed\\s+i)\\s+)*(?:have|got|have\\s+got|see)|there(?:['\u2019]?s|\\s+is|\\s+are))\\s+(?:still\\s+)?(${NOUN})(?:\\s+(.+?))?$`, "i");
const TO_DO = new RegExp(`^(?:(?:(?:that|which)\\s+)?(?:(?:i|we)\\s+)?(?:(?:really|still|just)\\s+)*(?:need|needs|want|have|got|gotta|should|must)(?:\\s+to)?|(?:that\\s+(?:are|is)\\s+)?to)(?:\\s+(?:be|get))?\\s+(${VERBS.map(([, v]) => v).join("|")}|cleared(?:\\s+(?:out|up))?|cleaned(?:\\s+(?:out|up))?|deleted|removed|gone|go|clearing(?:\\s+(?:out|up))?|cleaning(?:\\s+(?:out|up))?|deleting)$`, "i");
const NEED = new RegExp(`^(${NOUN})\\s+(.+)$`, "i");
/** "My reminders are a mess": what there is, and a tap for each way. */
const MESS = /^(?:are|keep|just keep|have been|have gotten)\s+(?:(?:still|just|really|all|so|getting|totally)\s+)*(?:piling up|stacking up|building up|adding up|out of control|out of hand|a (?:total |complete |hot )?mess|in (?:the|my) way|annoying(?: me)?|too much|driving me (?:crazy|nuts|insane)|cluttered|overwhelming)$/i;
/** "I did all my reminders today". */
const TOLD = new RegExp(`^(?:i|we)(?:['\u2019]ve|\\s+have)?\\s+(?:(?:just|already|finally)\\s+)*(?:did|done|finished|completed|took\\s+care\\s+of|checked\\s+off|knocked\\s+out|got\\s+through)\\s+(${NOUN})(?:\\s+(.+))?$`, "i");
/** "Clear the old ones out of my reminders". */
const ONES = new RegExp(`^${WANT}(delete|remove|clear|clean|get\\s+rid\\s+of|take|wipe|throw)\\s+(?:out\\s+)?(?:all\\s+(?:of\\s+)?)?(?:the\\s+)?((?:${ANY}))\\s+(?:ones|stuff|things|reminders)\\s+(?:out\\s+of|from|off(?:\\s+of)?|in|on)\\s+(?:my|the)\\s+reminders$`, "i");

const sortsIn = (words: string): PileSort | null => SORTS.find(([, w]) => new RegExp(`\\b(?:${w})\\b`, "i").test(words))?.[0] ?? null;
const ALL = /^(?:all|every|each|the\s+rest)\b/i;
/** "Some reminders", "a bunch of reminders": he said there are several, and not that it is every one. */
const NOT_ALL = /^(?:a|lots|tons|some|any)\b/i;
type Which = Pick<PileAsk, "which" | "days">;
/** Which of them the words name. Null: words are left that name something else, so it is not about a pile at all. */
function whichOnes(noun: string, sort: string, after: string, today: string, whole = false): Which | null {
  const rest = after.replace(/\s*\b(?:(?:in|on|from) (?:here|there|(?:my|the) (?:list|app|phone))|right now|lately|sitting around|just sitting(?: here| there)?|piling up|piled up)$/i, "").trim(), said = rest ? AFTER.find(([, re]) => re.test(rest))?.[0] : undefined, first = sortsIn(sort ?? "");
  if (rest && !said) {
    const day = rest.toLowerCase().replace(/^(?:(?:that|which)\s+(?:are|is|were)\s+)?(?:(?:due|set|scheduled)\s+)?(?:for|on|from|in|due)?\s*/, ""), days = /\b(?:before|after|until|till|since|by|except|but|not|or|and|through|every|each|starting)\b/.test(day) ? null : readSpan(day, today, { past: /^(?:(?:that|which)\s+were\s+|from\b)/i.test(rest) });
    // "Clear out my old reminders tomorrow" is a thing to do tomorrow.
    return days && !days.part && !subjectOf(day).length && !(first && days.to > today) ? { which: first ?? "all", days } : null;
  }
  // "Delete my reminders" says all of them. "I need to delete some reminders" does not.
  return { which: first ?? (said && said !== "some" ? said : null) ?? (said ? "some" : ALL.test(noun.trim()) || (whole && !NOT_ALL.test(noun.trim())) ? "all" : "some") };
}
const VERB_OF = (v: string): PileAsk["do"] => VERBS.find(([, w]) => new RegExp(`^(?:${w})$`, "i").test(v.trim()))?.[0] ?? (/^delet|^remov/i.test(v) ? "delete" : "clear");

/** What he wants done with several of his reminders, or null. */
export function readPile(raw: string, today: string): PileAsk | null {
  // "Can you clear out my old reminders?" asks for it. "Should I clear out my old reminders?" asks him nothing of the kind.
  if (raw.length > 160 || /\n/.test(raw.trim()) || !/\breminders?\b/i.test(raw) || (/\?\s*$/.test(raw.trim()) && !/^(?:(?:hey|hi|ok|okay|so|haigen|jarvis)[,\s]+)*(?:please\s+)?(?:can|could|would|will)\s+(?:you|we)\b/i.test(raw.trim()))) return null;
  const t = tidyAsk(raw).replace(/[\u2019]/g, "'").replace(/\s+/g, " ").trim().replace(/\b(?:every|each|any)(?:\s+single)?((?:\s+[\w-]+){0,3})\s+reminder\b/i, "all my$1 reminders")
    .replace(/\b(?:list\s+of\s+((?:[\w-]+\s+){0,2})reminders|reminders?\s+(?:list|page|app|section))\b/i, "$1reminders");
  const of = (to: PileAsk["do"], m: RegExpExecArray | null): PileAsk | null => { const w = m && whichOnes(m[1]!, m[2]!, m[3] ?? "", today, to === "delete" || to === "off" || to === "on" || to === "done" || /\b(?:empty|wipe)\b/i.test(t)); return w ? { do: to, ...w } : null; };
  const marked = of("done", MARKED.exec(t));
  if (marked) return marked;
  // "Skip my reminders" is today's, and never all of them for good.
  for (const [to, re] of [...SPLIT, ...STARTS]) { const got = of(to, re.exec(t)); if (got) return to === "off" && !got.days && /\bskip\b/i.test(t) ? { ...got, days: { from: today, to: today, label: "Today" } } : got; }
  // "I did all my reminders" says it: a statement is the instruction, with one receipt that names them and one Undo.
  const told = of("done", TOLD.exec(t));
  if (told) return told;
  const ones = ONES.exec(t);
  if (ones) return { do: VERB_OF(ones[1]!), which: sortsIn(ones[2]!) ?? "some" };
  // He has them, and says what they need or only that they are there. "I have a bunch of reminders" alone is news, and asks for nothing.
  const has = HAVE.exec(t) ?? NEED.exec(t);
  if (!has) return null;
  const tail = (has[3] ?? "").trim();
  if (MESS.test(tail)) { const which = whichOnes(has[1]!, has[2]!, "", today)!; return which.which === "some" || which.which === "all" ? { do: "clear", which: "some" } : { do: "look", ...which }; }
  const needs = TO_DO.exec(tail) ?? (/^(?:need|should|have|gotta|must)\b/i.test(tail) ? null : TO_DO.exec(tail.replace(/^.*?\s+(?=(?:(?:that|which)\s+)?(?:(?:i|we)\s+)?(?:need|should|have to|want|gotta)\b)/i, "")));
  if (needs) { const which = whichOnes(has[1]!, has[2]!, tail.slice(0, tail.length - needs[0].length).trim(), today); return which && { do: VERB_OF(needs[1]!), ...which }; }
  const which = HAVE.test(t) ? whichOnes(has[1]!, has[2]!, tail, today) : null;
  return which && !which.days && which.which !== "some" && which.which !== "all" ? { do: "look", ...which } : null;
}

/** The sort a question about them names: "what reminders did I never do", "any old reminders", "which ones are off". Null: it names none. */
export function pileAsked(q: string): Exclude<PileSort, "all" | "some"> | null {
  if (!/\breminders?\b/.test(q)) return null;
  if (/\b(?:no|without an?|with no|not have an?) (?:set )?times?\b|\buntimed\b/.test(q)) return "untimed";
  if (/\b(?:paused|muted|silenced|(?:turned|switched) off|inactive)\b|\b(?:are|is) off\b/.test(q)) return "off";
  if (/\bmiss(?:ed|ing)?\b|\b(?:late|overdue|past due)\b|\b(?:wrong|going on|up|the matter|the deal) with (?:my|the|all my) reminders\b/.test(q)) return "missed";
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
/** The ones that come up on those days: what rings on each day from now on, and what was only for a day already gone by. */
export function pileOn(days: AskSpan, tasks: readonly TaskItem[], today: string, now: string): TaskItem[] {
  const live = pileOf("all", tasks, today, now), on = new Set(live.filter((t) => { const was = dayGoneBy(t.data.reminder!, today); return !!was && was >= days.from && was <= days.to; }).map((t) => t.id));
  for (let d = days.from < today ? today : days.from, i = 0; d <= days.to && i < 62; d = addDays(d, 1), i++) for (const t of live) { const v = viewOf(t, d, d === today ? now : "00:00"); if (v && !v.unscheduled && !v.done) on.add(t.id); }
  return live.filter((t) => on.has(t.id));
}
/** "Old Reminders", "Reminders Turned Off": what there are several of. */
export const pileName = (which: PileSort, n: number): string => { const r = n === 1 ? "Reminder" : "Reminders"; return { old: `Old ${r}`, missed: `Missed ${r}`, off: `${r} Turned Off`, untimed: `${r} With No Time`, done: `Finished ${r}`, all: r, some: r }[which]; };
const clock = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
/** What makes it one of them: the day it was for, the hour it was missed, how often it would ring. */
export function pileWhy(t: TaskItem, today: string): string {
  const r = t.data.reminder!, gone = dayGoneBy(r, today), once = repeatRuleOf(r).kind === "once";
  return over(t) ? (r.lastDone ? `Done ${shortDate(r.lastDone)}` : "Done") : gone ? weekdayShortDate(gone) : scheduleKindOf(r) === "unscheduled" || !r.time ? "No Time" : r.paused ? (once ? "Off" : `${describeRepeat(repeatRuleOf(r))}, ${clock(r.time)}`) : runsOn(r, today) ? `Today, ${clock(r.time)}` : clock(r.time);
}
/** When one of his comes up, in a list of them: how often and the hour, or the one day it is for. */
export function ringsWhen(t: TaskItem, today: string): string {
  const r = t.data.reminder!, rule = repeatRuleOf(r), gone = dayGoneBy(r, today);
  if (over(t) || gone || r.paused || scheduleKindOf(r) === "unscheduled" || !r.time) return r.paused && !gone && !over(t) ? "Off" : pileWhy(t, today);
  return rule.kind === "once" ? `${!r.startDate || r.startDate === today ? "Today" : weekdayShortDate(r.startDate)}, ${clock(r.time)}` : `${describeRepeat(rule)}, ${clock(r.time)}`;
}
const pileLine = (t: TaskItem, today: string): string => `${t.data.text} \u00b7 ${pileWhy(t, today)}`;

// ---- WHAT IS DONE ABOUT THEM ----

const NAMED = 5;
const NONE: Record<PileSort, string> = { old: "No Old Reminders", missed: "No Missed Reminders", off: "None of Your Reminders Is Turned Off", untimed: "Every Reminder Has a Time", done: "No Finished Reminders", all: "You Have No Reminders", some: "You Have No Reminders" };
export const pileNone = (which: PileSort): string => NONE[which];
/** What to say next about the ones just shown. */
export function pileSays(which: PileSort, n: number): string {
  const it = n === 1 ? "it" : "them", first = which === "off" ? `turn ${it} back on` : which === "old" || which === "missed" ? `mark ${it} done` : null;
  return `Say ${first ? `\u201c${first}\u201d or ` : ""}\u201cdelete ${it}\u201d`;
}
const say = (text: string): Read => ({ kind: "answer", text });
const edit = (rows: readonly TaskItem[], set: RecordSet): ProposalContent => ({ kind: "edit", of: "task", items: rows.map((t) => ({ id: t.id, title: t.data.text })), set, reminders: true });
const drop = (rows: readonly TaskItem[]): ProposalContent => ({ kind: "delete_tasks", tasks: rows.map((t) => ({ id: t.id, was: taskFacts(t.data) })) });
const now_ = (...jobs: ProposalContent[]): Read => ({ kind: "do", jobs: jobs.map((content) => ({ content, own: true })), whole: true });
const way = (key: string, label: string, content: ProposalContent): AskOption => ({ key, label, act: keepAct(content) });
const names = (rows: readonly TaskItem[], today: string): string[] => [...rows.slice(0, NAMED).map((t) => lineCase(pileLine({ ...t, data: { ...t.data, text: titleCase(t.data.text) } }, today))), ...(rows.length > NAMED ? [`${rows.length - NAMED} More`] : [])];

/** What he said about several of his reminders, worked out. Null: it is not about several of them. `ask`: read already, by whoever could not say which. */
export async function clearing(text: string, desk: Desk, answer: (asked: string) => Promise<Read | null>, ask: PileAsk | null = readPile(text, desk.today)): Promise<Read | null> {
  if (!ask) return null;
  const tasks = await desk.tasks(), { today, now } = desk;
  if (desk.missed.has("tasks")) return { kind: "unread", lists: ["tasks"] };
  const every = tasks.filter((t) => !!t.data.reminder && !t.data.bill), to = ask.do, still = to === "delete" || to === "clear" ? "Nothing was deleted" : "Nothing was changed";
  const none = (words: string): Read => say(`${words} \u00b7 ${still}`), ticked = (rows: readonly TaskItem[]): Read => ({ kind: "do", jobs: [{ content: edit(rows, { act: "done" }), own: true }], whole: true });
  if (!every.length) return none(NONE.all);
  if (ask.days) {
    const { days } = ask, on = pileOn(days, tasks, today, now), rows = ask.which === "all" ? on : on.filter((t) => pileOf(ask.which, tasks, today, now).includes(t)), one = days.from === days.to;
    if (!rows.length) return none(`No Reminders ${days.label}`);
    const again = rows.filter((t) => repeatRuleOf(t.data.reminder!).kind !== "once"), once = rows.filter((t) => !again.includes(t));
    if (to === "done") return days.from > today ? none(`${days.label} Is Still to Come`) : ticked(rows);
    if (to === "on" || to === "look") return answer(`what reminders do i have ${days.label.toLowerCase()}`);
    // What repeats is skipped that one day and stays as it is. What was only for that day is off, or is asked about before it is deleted.
    if (one && days.from >= today) return now_(...(again.length ? [edit(again, { act: "skip", day: days.from })] : []), ...(once.length ? [to === "off" ? edit(once, { act: "pause", paused: true }) : drop(once)] : []));
    if (!again.length && to !== "off") return now_(drop(rows));
    const those = rows.length === 1 ? "It" : "Them";
    return { kind: "choose", title: lineCase(`${rows.length} ${pileName("all", rows.length)} ${days.label}`), lines: names(rows, today), options: [way("off", `Turn ${those} Off`, edit(rows, { act: "pause", paused: true })), way("drop", `Delete ${those} for Good`, drop(rows))] };
  }
  const of = (which: PileSort) => pileOf(which, tasks, today, now), any = ask.which === "all" || ask.which === "some";
  if (to === "on") { const rows = of("off").filter((t) => any || of(ask.which).includes(t)); return rows.length ? now_(edit(rows, { act: "pause", paused: false })) : none(NONE.off); }
  if (to === "off") { const rows = of(ask.which).filter((t) => !t.data.reminder!.paused); return rows.length ? now_(edit(rows, { act: "pause", paused: true })) : none(any ? "They Are All Off Already" : NONE[ask.which]); }
  if (to === "done") {
    // "Mark my reminders done": today's, and the ones whose day went by. One that is for next week is not done.
    const rows = any ? [...of("old"), ...of("all").filter((t) => { const v = viewOf(t, today, now); return !!v && !v.done && !dayGoneBy(t.data.reminder!, today); })] : of(ask.which);
    return rows.length ? ticked(rows) : none(any ? "Nothing to Check Off Today" : NONE[ask.which]);
  }
  if (!any) {
    const rows = of(ask.which);
    if (!rows.length) return none(NONE[ask.which]);
    // One that repeats and was missed this morning is let go for today and rings again tomorrow. It is never thrown away for good because he said "missed".
    const daily = ask.which === "missed" ? rows.filter((t) => !dayGoneBy(t.data.reminder!, today) && repeatRuleOf(t.data.reminder!).kind !== "once") : [], rid = rows.filter((t) => !daily.includes(t));
    if (to !== "look") return now_(...(daily.length ? [edit(daily, { act: "skip", day: today })] : []), ...(rid.length ? [drop(rid)] : []));
    const those = rows.length === 1 ? "It" : "Them", first = ask.which === "off" ? way("on", `Turn ${those} Back On`, edit(rows, { act: "pause", paused: false })) : ask.which === "old" || ask.which === "missed" ? way("done", `Mark ${those} Done`, edit(rows, { act: "done" })) : null;
    return { kind: "choose", title: lineCase(`You Have ${rows.length} ${pileName(ask.which, rows.length)}`), lines: names(rows, today), options: [...(first ? [first] : []), ...(daily.length && !rid.length ? [way("go", `Let ${those} Go for Today`, edit(daily, { act: "skip", day: today }))] : [way("drop", daily.length ? `Delete the ${rid.length === 1 ? "Old One" : `${rid.length} Old Ones`}` : `Delete ${those}`, drop(rid))])] };
  }
  if (to === "look") return answer("what are my reminders");
  if (ask.which === "all") return now_(drop(every));
  // HE DID NOT SAY WHICH: what there is, and a tap for each way. The old ones are what "clear out" is nearly always about.
  const old = of("old"), n = old.length, rest = every.length - n;
  return { kind: "choose", title: lineCase(`You Have ${every.length} ${pileName("all", every.length)}`), lines: [n ? lineCase(`${n} ${n === 1 ? "Is" : "Are"} Old \u00b7 ${n === 1 ? "Its Day" : "Their Days"} Went By`) : "None of Them Is Old", "Nothing Is Deleted Yet"], options: [
    ...(n ? [way("old", n === 1 ? "Delete the Old One" : `Delete the ${n} Old Ones`, drop(old)), way("done", n === 1 ? "Mark the Old One Done" : `Mark the ${n} Old Ones Done`, edit(old, { act: "done" }))] : []),
    ...(rest ? [way("all", every.length === 1 ? "Delete It" : `Delete All ${every.length}`, drop(every))] : []), { key: "show", label: "Show Me All of Them", say: "show me my reminders", pin: "" }] };
}
