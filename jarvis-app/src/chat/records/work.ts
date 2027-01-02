// WHAT HE HAS TO DO, WHAT COMES FIRST AND WHAT IS SLIPPING, ASKED ANY WAY (Dave, 26 December 2026: "priorities ... answered from his real
// records"). His own tasks and reminders, narrowed by whatever the question says: late, due on some days, an area, a person, a priority. What
// is due holds his bills too, wherever they are kept. "What am I forgetting" is read across everything that waits on a day.
import type { Read, Refs } from "../oneThing";
import type { TaskItem } from "../../tasks/TasksService";
import { addDays, daysBetween, isAllDay } from "../../schedule/calendar";
import { describeRepeat, effectiveTime, missedReminders, nextOccurrence, repeatRuleOf, scheduleKindOf, todaysReminders } from "../../tasks/reminders";
import { pickNext, rankOpen, reasonFor } from "../../upnext/upnext";
import { mergedBills, billAmount } from "../../money/billView";
import { billStatus } from "../../money/ledger/status";
import { formatMoney } from "../../money/types";
import { homeZone, trueClashes, clashWords } from "../../schedule/reality";
import { lineCase } from "../../shared/casing";
import { againWords, type Again } from "../../shared/rhythm";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import { doneToday } from "../../today/stackLife";
import { dayLabel, readSpan, type AskSpan } from "../askSpan";
import { whichNamed } from "../matching";
import { taskListAnswer, whatNowAnswer } from "../oneDoor";
import { answered, several, subjectOf } from "./question";
import { ringsWhen } from "../reminderPile";
import { nameWords, peopleSaid } from "./who";
import { clock, OFTEN } from "./days";
import type { World } from "./world";

export const taskRef = (t: TaskItem) => ({ kind: "task", id: t.id, label: t.data.text });
const down = (w: World) => (w.desk.missed.has("tasks") ? answered(["Couldn’t read your tasks · Nothing is worked out from them"]) : null);
const dueWord = (due: string | null | undefined, today: string) => (!due ? "No Date" : due === today ? "Due Today" : due < today ? `Late Since ${shortDate(due)}` : due === addDays(today, 1) ? "Due Tomorrow" : `Due ${weekdayShortDate(due)}`);
/** "Every Tuesday", said in an answer; a row of his list says "Tue". */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const howIt = (rule: ReturnType<typeof repeatRuleOf>) => (rule.kind === "weekdays" && rule.days.length === 1 ? `Every ${DAYS[rule.days[0]!]}` : describeRepeat(rule));
/** When one of his comes up: the day and the hour it rings, how often it comes back and what is next, or the day it is due. */
function comesUp(t: TaskItem, desk: { today: string; now: string }): string {
  const r = t.data.reminder, today = desk.today;
  if (!r) return t.data.recurrence ? `${t.data.recurrence === "weekdays" ? "Every Weekday" : againWords({ recurrence: t.data.recurrence }, t.data.due ?? today)} · ${dueWord(t.data.due, today)}` : dueWord(t.data.due, today);
  if (r.paused) return "Off for Now";
  if (scheduleKindOf(r) === "unscheduled" || !r.time) return t.data.due ? dueWord(t.data.due, today) : "No Time";
  const next = nextOccurrence(r, today, desk.now), rule = repeatRuleOf(r);
  if (rule.kind !== "once") return [`${howIt(rule)}, ${clock(r.time)}`, next ? `Next ${weekdayShortDate(next.date)}${next.time === r.time ? "" : `, ${clock(next.time)}`}` : ""].filter(Boolean).join(" · ");
  const on = next?.date ?? r.startDate ?? today;
  return `${dayLabel(on, today)}, ${clock(next?.time ?? effectiveTime(r, on))}`;
}

// ---- WHAT COMES FIRST ----

const FIRST = /\b(?:priority|priorities|most important|top (?:task|thing|item)|focus on|matters? (?:the )?most|biggest thing|tackle|(?:should|do) i (?:do|start|work on|be (?:doing|working on)|start with|knock out|get to|begin)(?: (?:first|next|now))?|start with|what (?:do i do )?now|next task|most urgent|urgent)\b/;
async function first(w: World): Promise<Read> {
  const { desk } = w, tasks = await desk.tasks(), today = desk.today, top = pickNext(tasks, today);
  if (!top) return answered(["Nothing Open · You're Clear"]);
  const a = whatNowAnswer(tasks, today), rest = rankOpen(tasks, today).filter((t) => t.id !== top.id).slice(0, 2);
  const next = (await desk.eventsOn(today)).filter((e) => !isAllDay(e.data) && e.data.start > desk.now).sort((x, y) => x.data.start.localeCompare(y.data.start))[0];
  return answered([`${top.data.text} · ${reasonFor(top, today, false)}`, rest.length ? `Then ${rest.map((t) => t.data.text).join(", ")}` : null, next ? `Before ${next.data.title} at ${clock(next.data.start)}` : null], [...a.refs, ...rest.map(taskRef)]);
}

// ---- WHAT IS SLIPPING ----

const SLIP = /\b(?:forget(?:ting)?|forgot(?:ten)?|slip(?:ping|ped)?|cracks|dropp(?:ing|ed)|drop the ball|overlook(?:ing|ed)?|neglect(?:ing|ed)?|missing|(?:did i|have i) miss(?:ed)?|behind(?: on)?|left hanging|loose ends)\b|^(?:any|is there any|what is the|what is|give me the) (?:news|update|updates|latest|new|word)(?: (?:today|for me|on my end|with me|around here))?$|^(?:anything|what is) new(?: (?:today|for me))?$/;
async function slipping(w: World): Promise<Read> {
  const { desk } = w, today = desk.today, tasks = await desk.tasks(), refs: Refs = [], lines: string[] = [];
  const say = (head: string, rows: { text: string; ref: Refs[number] }[]) => { if (!rows.length) return; lines.push(`${head} · ${rows.slice(0, 3).map((r) => r.text).join(", ")}${rows.length > 3 ? ` and ${rows.length - 3} More` : ""}`); refs.push(...rows.map((r) => r.ref)); };
  const late = tasks.filter((t) => !t.data.done && !!t.data.due && t.data.due < today && !t.data.reminder).sort((a, b) => a.data.due!.localeCompare(b.data.due!));
  say(lineCase(`${several(late.length, "task")} late`), late.map((t) => ({ text: t.data.text, ref: taskRef(t) })));
  const waiting = (await desk.waiting()).filter((x) => x.data.status === "open" && !!(x.data.followUpOn ?? x.data.dueOn) && (x.data.followUpOn ?? x.data.dueOn)! <= today);
  say("Time to Follow Up", waiting.map((x) => ({ text: `${x.data.counterpartyDisplay}, ${x.data.waitingFor || x.data.title}`, ref: { kind: "waiting", id: x.id, label: x.data.title } })));
  const bills = (await dueBills(w, addDays(today, 7)));
  say("Bills in the Next Week", bills.map((b) => ({ text: `${b.name} ${b.when}`, ref: b.ref })));
  say("Reminders You Missed Today", missedReminders(tasks, today, desk.now).map((r) => ({ text: r.text, ref: { kind: "task", id: r.id, label: r.text } })));
  const events = await desk.events(), clash = new Set<string>();
  for (const day of [today, addDays(today, 1)]) for (const e of await desk.eventsOn(day)) {
    if (isAllDay(e.data)) continue;
    for (const c of trueClashes(events, e.data, { date: day, start: e.data.start, ...(e.data.end ? { end: e.data.end } : {}) }, homeZone(), e.id)) {
      const key = [e.id, c.with.id].sort().join();
      if (!clash.has(key)) { clash.add(key); lines.push(`${e.data.title} ${clashWords(c)}`); refs.push({ kind: "event", id: e.id, label: e.data.title }); }
    }
  }
  const pushed = tasks.filter((t) => !t.data.done && (t.data.slips ?? 0) >= 3 && !late.some((l) => l.id === t.id));
  say("Put Off Three Times or More", pushed.map((t) => ({ text: t.data.text, ref: taskRef(t) })));
  const missed = [...desk.missed];
  if (missed.length) lines.push(`Couldn’t read your ${missed.join(" or ")} · There may be more`);
  return answered(lines.length ? lines : ["Nothing Is Slipping · Nothing late, nothing to chase, no bill this week"], refs);
}

/** Bills not paid, due by a day, wherever they are kept: the ledger's and the older ones on his task list. */
export async function dueBills(w: World, by: string, from?: string): Promise<{ id: string; name: string; when: string; due?: string; amount: string; cents: number; currency: string; late: boolean; autopay: boolean; ref: Refs[number] }[]> {
  const { desk } = w, today = desk.today;
  return mergedBills([...await desk.bills()], [...await desk.tasks()], today).flatMap((b) => {
    const paid = b.kind === "ledger" ? billStatus(b.bill.data, today) === "paid" : b.task.data.done;
    if (paid || (b.due && (b.due > by || (from && b.due < from)))) return [];
    if (!b.due && by < "9999") return [];
    const name = b.kind === "ledger" ? b.bill.data.vendor : b.task.data.text, late = !!b.due && b.due < today, n = b.kind === "legacy" ? b.task.data.bill?.amount : undefined;
    return [{ id: b.id, name, due: b.due, late, when: !b.due ? "No Date" : late ? `Was Due ${shortDate(b.due)}` : b.due === today ? "Today" : b.due === addDays(today, 1) ? "Tomorrow" : shortDate(b.due),
      amount: b.kind === "ledger" ? billAmount(b.bill.data) : typeof n === "number" ? formatMoney(n) : "No Amount", cents: b.kind === "ledger" ? b.bill.data.amountCents : Math.round((n ?? 0) * 100), currency: b.kind === "ledger" ? b.bill.data.currency : "USD",
      autopay: b.kind === "ledger" ? !!b.bill.data.autopay : !!b.task.data.bill?.autopay, ref: { kind: b.kind === "ledger" ? "bill" : "task", id: b.id, label: name } }];
  });
}

// ---- WHAT HE GOT DONE ----

const DID = /\b(?<!\bto )(?:did i|have i|i have|i|we|did we) (?:get |got |gotten )?(?:done|do|finish(?:ed)?|accomplish(?:ed)?|complete(?:d)?|knock(?:ed)? out|check(?:ed)? off|get through|got through|tick(?:ed)? off)\b|\bgot (?:done|finished)\b|(?<!\bto )\bget done\b/;
async function gotDone(w: World, s: AskSpan): Promise<Read> {
  const { desk } = w, tasks = await desk.tasks(), from = new Date(s.from + "T00:00:00").getTime(), to = new Date(addDays(s.to, 1) + "T00:00:00").getTime();
  const rows = doneToday([...tasks], [...(w.ticked?.() ?? [])], from, to);
  const seen = new Set(rows.map((r) => r.id)), also = tasks.filter((t) => !seen.has(t.id) && !!t.data.lastDone && t.data.lastDone >= s.from && t.data.lastDone <= s.to);
  const all = [...rows.map((r) => ({ id: r.id, text: r.text })), ...also.map((t) => ({ id: t.id, text: t.data.text }))];
  const went: Refs = [], lines: string[] = [];
  for (let d = s.from; d <= s.to && d <= desk.today && went.length < 12; d = addDays(d, 1)) for (const e of await desk.eventsOn(d)) if (d < desk.today || (e.data.end ?? e.data.start) <= desk.now) { went.push({ kind: "event", id: e.id, label: e.data.title }); lines.push(`${e.data.title}${s.from === s.to ? ` · ${isAllDay(e.data) ? "All Day" : clock(e.data.start)}` : ` · ${shortDate(d)}`}`); }
  const head = `${s.label} · ${all.length ? lineCase(`${several(all.length, "task")} done`) : "Nothing Ticked Off"}${went.length ? ` · ${several(went.length, "Event")}` : ""}`;
  return answered([head, ...all.slice(0, 10).map((r) => r.text), ...(all.length > 10 ? [`${all.length - 10} More`] : []), ...lines.slice(0, 8)], [...all.map((r) => ({ kind: "task", id: r.id, label: r.text })), ...went]);
}

// ---- WHO TO CALL, WHAT TO BUY ----

const VERBS: [RegExp, RegExp, string][] = [
  [/\b(?:call|phone|ring)\b/, /^(?:call|phone|ring|call back)\b/i, "Call"], [/\b(?:e-?mail|write to|reply to)\b/, /^(?:e-?mail|write|reply)\b/i, "Email"], [/\btext\b/, /^text\b/i, "Text"],
  [/\bpay\b/, /^pay\b/i, "Pay"], [/\b(?:get back to|respond to|reply to|answer)\b/, /^(?:call|text|e-?mail|reply|respond|write|get back|follow up|answer)\b/i, "Get Back To"], [/\b(?:buy|get(?! back)|pick up|shop for)\b/, /^(?:buy|get|pick up|grab|order)\b/i, "Get"], [/\b(?:order)\b/, /^order\b/i, "Order"], [/\b(?:meet|see|talk to)\b/, /^(?:meet|see|talk to|speak to|visit)\b/i, "See"], [/\b(?:fix|repair)\b/, /^(?:fix|repair)\b/i, "Fix"],
];
const HAVE_TO = /^(?:who|whom|what|which|anyone|anybody|anything|is there (?:anyone|anybody|anything)|do i have (?:anyone|anybody|anything)) .*?\b(?:need|have|got|supposed|should|owe|left|want|meant)\b.*?\bto (.+)$/;
/** "Who do I need to call": the ones on his list that start with it. */
export async function toDoTo(w: World): Promise<Read | null> {
  const m = HAVE_TO.exec(w.ask.q), v = m && VERBS.find(([asked]) => new RegExp(`^(?:${asked.source})`).test(m[1]!));
  if (!m || !v || /\bget (?:\w+ )?done\b/.test(m[1]!) || subjectOf(m[1]!, new RegExp(`${v[0].source}|\\b(?:back|today|tomorrow|this|week|now|still|up|anyone|someone|soon|next|at|from|store|stores|shop|grocery|groceries|market|supermarket)\\b`)).length) return null;
  const gone = down(w); if (gone) return gone;
  const s = readSpan(w.ask.q, w.desk.today), rows = rankOpen([...await w.desk.tasks()].filter((t) => !t.data.done && v[1].test(t.data.text) && (!s || (!!t.data.due && t.data.due <= s.to))), w.desk.today), more = (await w.desk.tasks()).filter((t) => !t.data.done && !!t.data.reminder && v[1].test(t.data.text) && !rows.some((r) => r.id === t.id) && !s);
  const all = [...rows, ...more];
  return answered(all.length ? [`To ${v[2]} · ${all.length}`, ...all.slice(0, 10).map((t) => `${t.data.text}${t.data.due ? ` · ${dueWord(t.data.due, w.desk.today)}` : ""}`)] : [`Nothing on Your List to ${v[2]}${s ? ` ${s.label}` : ""}`], all.map(taskRef));
}
const SPARE = /\b(?:have|got|with|in|spare|only)\b.*?\b(\d{1,3}|an?|half an?|a couple(?: of)?|a few)\s*(?:spare |free |extra |open )?(min(?:ute)?s?|hours?|hrs?)\b/;
/** "I have 20 minutes, what can I knock out": what he said would take that long or less, then the quick kinds of thing. */
async function fits(w: World): Promise<Read | null> {
  const { q } = w.ask, m = SPARE.exec(q);
  if (!m || !/\b(?:what|which|anything|something)\b.*\b(?:can|could|should|do|knock|get|quick|fit|finish)\b/.test(q)) return null;
  const n = /^\d/.test(m[1]!) ? Number(m[1]) : /^half/.test(m[1]!) ? 0.5 : /couple/.test(m[1]!) ? 2 : /few/.test(m[1]!) ? 3 : 1, mins = Math.round(n * (/^h/.test(m[2]!) ? 60 : 1));
  const gone = down(w); if (gone) return gone;
  const open = rankOpen(await w.desk.tasks(), w.desk.today), sized = open.filter((t) => !!t.data.estimateMin && t.data.estimateMin <= mins), quick = open.filter((t) => !t.data.estimateMin && /^(?:call|text|e-?mail|pay|reply|book|order|buy|send|sign|confirm|cancel|renew|schedule)\b/i.test(t.data.text)), rows = [...sized, ...quick].slice(0, 3);
  if (!open.length) return answered(["Nothing Open · You're Clear"]);
  if (!rows.length) return answered([`Nothing on Your List Is Marked ${mins} Min or Less`, `Next Up · ${open[0]!.data.text}`], [taskRef(open[0]!)]);
  return answered([`For ${mins} Min`, ...rows.map((t) => `${t.data.text}${t.data.estimateMin ? ` · ${t.data.estimateMin} Min` : ""}${t.data.due ? ` · ${dueWord(t.data.due, w.desk.today)}` : ""}`), sized.length ? null : "None Has a Length Set · These Are the Quick Kind"], rows.map(taskRef));
}

// ---- HIS LIST ----

const TASKS = /\b(?:tasks?|to ?dos?|to ?do list|task list|chores|assignments?|homework|reminders?|remind(?:ed|ing) (?:me )?(?:of|about)|plate|on my list|my list|the list|overdue|past due|late|due|deadlines?|need to (?:do|get done|finish|handle)|have to (?:do|get done|finish|handle)|supposed to (?:do|finish|have (?:done|finished))|left to do|still (?:to do|open|need)|get done|got to do|open)\b/;
const VOCAB = new RegExp(`${TASKS.source}|\\b(?:high|low|important|urgent|priority|count|total|number|list|finish(?:ed)?|done|complete(?:d)?|do|get|today'?s?|day|undated|date|deadline|for|show|outstanding|left)\\b`);
const PRONE = /^(?:what|which|show|list|my|how many|do i|are there|is there|any|anything|when|is|are|did|have i|has|am i|who|open|late|overdue|due|all|tasks|reminders|everything|high|low|important|urgent|undated)\b/;

async function list(w: World): Promise<Read | null> {
  const { desk } = w, { q } = w.ask, today = desk.today, tasks = await desk.tasks(), areas = await desk.areas(), people = peopleSaid(q, await desk.people());
  const area = areas.find((a) => new RegExp(`\\b${a.data.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(q));
  const off = new Set([...(area ? area.data.name.toLowerCase().split(/\s+/) : []), ...nameWords(...people)]);
  const words = subjectOf(q, VOCAB).filter((x) => !off.has(x)), s = readSpan(q, today);
  if (words.length) return null;
  // "What do I have open tomorrow afternoon", "anything open Friday": the open time, which the calendar answers.
  if (/\bopen\b/.test(q) && s && (s.part || /\b(?:have|got|is there|anything|what is) (?:i |we )?(?:have )?open\b/.test(q)) && !/\b(?:tasks?|to ?dos?|reminders?|list|due|late|overdue)\b/.test(q)) return null;
  const reminders = /\breminders?|remind(?:ed|ing)\b/.test(q), late = /\b(?:late|overdue|past due|behind)\b/.test(q), high = /\b(?:high|important|urgent)\b/.test(q), low = /\blow\b/.test(q), undated = /\bundated\b|\b(?:no|without an?|not have an?) (?:due )?(?:date|deadline)s?\b/.test(q), count = /^how many\b/.test(q);
  const scoped = !!(area || people.length || high || low || undated || reminders);
  // The three plain lists keep the answer they have: the whole list, grouped, with the way to the page.
  if (!scoped && !s && !count) return listOf(w, late ? "late" : /\bdue\b/.test(q) ? "due" : "open", tasks);
  if (!scoped && !late && s && s.from === s.to && s.from === today && !count) return listOf(w, "due", tasks);
  let rows = tasks.filter((t) => !t.data.done);
  const words_: string[] = [], owed = !!s && (!!s.by || (s.from === today && s.to > today));
  if (reminders) { rows = s && s.from === s.to ? todaysReminders([...tasks], s.from, s.from === today ? desk.now : "00:00").flatMap((v) => tasks.filter((t) => t.id === v.id)) : tasks.filter((t) => !!t.data.reminder && (!t.data.done || !!t.data.reminder.repeat)); } else if (count && !s && !late) rows = rows.filter((t) => !t.data.reminder);
  if (area) { rows = rows.filter((t) => t.data.category === area.id); words_.push(`in ${area.data.name}`); }
  if (people.length) { rows = rows.filter((t) => people.some((p) => t.data.personId === p.id || peopleSaid(t.data.text.toLowerCase(), [p]).length > 0)); words_.push(`with ${people.map((p) => p.data.name).join(" or ")}`); }
  if (high || low) rows = rows.filter((t) => (t.data.priority ?? null) === (high ? "high" : "low"));
  if (undated) rows = rows.filter((t) => !t.data.due && !t.data.reminder);
  if (late) rows = rows.filter((t) => !!t.data.due && t.data.due < today);
  // Asked about days that begin now ("this week", "by Friday"), what is already late is still owed in them. "No Tasks Due" stood over one three days late.
  else if (s && !reminders) rows = rows.filter((t) => !!t.data.due && (owed || t.data.due >= s.from) && t.data.due <= s.to);
  const bills = s && !scoped ? (await dueBills(w, s.to, owed ? undefined : s.from)).filter((b) => b.ref.kind === "bill") : [];
  const noun = reminders ? "reminder" : "task", state = late ? "late" : s && !reminders ? "due" : high ? "high priority" : low ? "low priority" : undated ? "with no date" : reminders ? "" : "open";
  const n = rows.length + bills.length, where = words_.length ? ` ${words_.join(" ")}` : "", label = s && !late ? `${s.label} · ` : "";
  if (!n) return answered([label + lineCase(`no ${high || low ? `${state} ${noun}s` : `${noun}s ${state}`}`.trim()) + where]);
  const ranked = reminders ? rows : [...rankOpen(rows, today), ...rows.filter((t) => t.data.reminder || t.data.bill)].filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i);
  const many = lineCase(`${several(rows.length, high || low ? `${state} ${noun}` : noun)}${high || low ? "" : ` ${state}`}`.trim());
  const rem = count && !s && !late && !reminders ? tasks.filter((t) => !t.data.done && !!t.data.reminder).length : 0;
  const head = label + [rows.length ? many + where : null, rem ? several(rem, "Reminder") : null, bills.length ? lineCase(`${several(bills.length, "bill")} due`) : null].filter(Boolean).join(" · ");
  // Reminders are drawn as a list, each line with the day or the hour it is for. Asked about one day, the hour is enough.
  if (reminders) return { kind: "answer", text: head, refs: ranked.map((t) => ({ ...taskRef(t), as: "reminder" as const, when: s && s.from === s.to && t.data.reminder?.time ? clock(t.data.reminder.time) : ringsWhen(t, today), ...(t.data.category ? { area: t.data.category } : {}) })) };
  const line = (t: TaskItem) => { const r = t.data.reminder; return `${t.data.text} · ${r ? (scheduleKindOf(r) === "unscheduled" || !r.time ? "No Time" : clock(r.time)) : late && t.data.due ? lineCase(several(daysBetween(t.data.due, today), "day") + " late") : s && s.from === s.to ? "Due" : dueWord(t.data.due, today)}`; };
  return answered([head, ...ranked.slice(0, 12).map(line), ...(ranked.length > 12 ? [`${ranked.length - 12} More in Tasks`] : []), ...bills.map((b) => `${b.name} · ${b.amount}${s && s.from === s.to ? "" : `, ${b.when}`}`)], [...ranked.map(taskRef), ...bills.map((b) => b.ref)]);
}
function listOf(w: World, which: "due" | "late" | "open", tasks: readonly TaskItem[]): Read {
  const a = taskListAnswer(which, [...tasks], w.desk.today);
  return { kind: "answer", text: a.text, refs: a.refs };
}

// ---- ONE TASK ----

/** "Did I finish the report", "is the plumber done", "when is the report due", "did I call the plumber": where one thing of his stands. */
const STATUS = /^(?:did i|have i|is|are|when is|when are|was|did we|has)\b.*\b(?:done|finish(?:ed)?|complete(?:d)?|due|call(?:ed)?|send|sent|email(?:ed)?|text(?:ed)?|buy|bought|order(?:ed)?|book(?:ed)?|submit(?:ted)?|pick(?:ed)? up|drop(?:ped)? off|sign(?:ed)?|fix(?:ed)?|clean(?:ed)?|take|took|do|did|check(?:ed)?|open|still|start(?:ed)?|remember(?:ed)?|mail(?:ed)?|return(?:ed)?|schedule(?:d)?|write|wrote|make|made|reply|replied|respond(?:ed)?|get|got)\b/;
/** "Is practice still on": whether a thing is still to happen is his calendar's to say, whatever task has the word in it. */
const STILL_ON = /\bstill (?:on|happening|a go|going on|scheduled)(?! (?:my|the|a) )\b/;
async function standing(w: World): Promise<Read | null> {
  const { desk } = w, { q } = w.ask;
  if (!STATUS.test(q) || STILL_ON.test(q)) return null;
  const tasks = await desk.tasks(), base = q.replace(/^(?:did i|have i|is|are|when is|when are|was|did we|has)\s+/, "").replace(/\b(?:done|finished|completed?|due|yet|already|still|open|remember to|ever|over|finish)\b/g, " ").replace(/\b(?:called)\b/g, "call").replace(/\b(?:sent)\b/g, "send").replace(/\bbought\b/g, "buy").replace(/\bwrote\b/g, "write").replace(/\bmade\b/g, "make").replace(/\btook\b/g, "take");
  if (!subjectOf(base).length) return null;
  const hits = whichNamed(base, tasks, (t) => t.data.text).map((h) => h.row), t = hits.find((x) => !x.data.done) ?? hits[0];
  if (!t) return null;
  const when = t.data.done ? [...(w.ticked?.() ?? [])].filter((x) => x.id === t.id).sort((a, b) => b.t - a.t)[0]?.t : undefined, day = when ? shortDate(localDay(when)) : t.data.lastDone ? shortDate(t.data.lastDone) : null;
  if (/^when\b/.test(q) || /\bdue\b/.test(q)) return answered([`${t.data.text} · ${t.data.done ? (day ? `Done ${day}` : "Done") : comesUp(t, desk)}`], hits.slice(0, 3).map(taskRef));
  const same = hits.filter((x) => x.id !== t.id).slice(0, 2);
  return answered([`${t.data.done ? "Yes" : "Not Yet"} · ${t.data.text} Is ${t.data.done ? (day ? `Done, ${day}` : "Done") : `Still Open, ${comesUp(t, desk)}`}`, ...same.map((x) => `${x.data.text} · ${x.data.done ? "Done" : comesUp(x, desk)}`)], [t, ...same].map(taskRef));
}
export const localDay = (ms: number): string => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const NOT_TASKS = /\b(?:spen[dt]|spending|cost|weather|bills?|rent|mail|emails?|notes?|goals?|projects?|decide|decided|talk(?:ed)?|spoke|gym|workouts?|train(?:ed|ing)?|lift(?:ed)?|sleep|slept|money|balance)\b/;

/** "How often do I take vitamins", "what days is trash": one of his that comes back, and how. */
async function comesBack(w: World): Promise<Read | null> {
  const { q } = w.ask, { desk } = w, words = OFTEN.test(q) ? subjectOf(q, /\b(?:often|days?|times|repeat\w*|recur\w*|weekly|monthly|daily|every|other|week|month|year|per|supposed|reminder|task)\b/) : [];
  if (!words.length) return null;
  const rows = whichNamed(words.join(" "), (await desk.tasks()).filter((t) => !t.data.done && (t.data.recurrence || (t.data.reminder && repeatRuleOf(t.data.reminder).kind !== "once"))), (t) => t.data.text).map((h) => h.row).slice(0, 4);
  if (!rows.length) return null;
  const how = (t: TaskItem) => (t.data.recurrence === "weekdays" ? "Every Weekday" : againWords({ recurrence: t.data.recurrence as Again["recurrence"] }, t.data.due ?? desk.today));
  return answered(rows.map((t) => {
    const r = t.data.reminder, next = r ? nextOccurrence(r, desk.today, desk.now)?.date : t.data.due;
    return [t.data.text, `${r ? howIt(repeatRuleOf(r)) : how(t)}${r?.time ? `, ${clock(r.time)}` : ""}`, r?.paused ? "Off for Now" : next ? `Next ${weekdayShortDate(next)}` : ""].filter(Boolean).join(" · ");
  }), rows.map((t) => ({ kind: "task", id: t.id, label: t.data.text })));
}

/** "When is the trash", "what time are my vitamins", "when do I have to call mom": one of his, when nothing on his calendar goes by that name. */
const WHENS = /^(?:when|what time|what day|which day)(?:'?s| is| are| am i| do (?:i|we)| does| will i| will)\b(?!.*\b(?:last|did)\b)/;
export async function whenItIs(w: World): Promise<Read | null> {
  const { q } = w.ask, { desk } = w;
  if (!WHENS.test(q) || NOT_TASKS.test(q)) return null;
  const words = subjectOf(q, /\b(?:time|days?|date|reminders?|tasks?|supposed|gotta|need|needs|have|has|next|due|goes?|off|ring|rings|remind|reminded|going)\b/);
  if (!words.length) return null;
  const rows = whichNamed(words.join(" "), (await desk.tasks()).filter((t) => !t.data.done), (t) => t.data.text), best = rows.some((r) => r.exact) ? rows.filter((r) => r.exact) : rows, hits = best.map((h) => h.row).slice(0, 3);
  return hits.length ? answered(hits.map((t) => `${t.data.text} · ${comesUp(t, desk)}`), hits.map(taskRef)) : null;
}

export async function aboutWork(w: World): Promise<Read | null> {
  const { q, asks } = w.ask, { desk } = w, today = desk.today;
  if (!asks && !PRONE.test(q) && !SPARE.test(q)) return null;
  const only = (re: RegExp, more = "") => subjectOf(q, new RegExp(`${re.source}|\\b(?:first|next|now|number|top|one|day|morning|my|work|week|today|today's|miss|in|big|main|single|absolute${more})\\b`)).length === 0;
  await desk.tasks();
  if (SLIP.test(q) && asks && only(SLIP, "|important|late|calendar|schedule|through|falling|fall|ball|list")) return down(w) ?? slipping(w);
  if (FIRST.test(q) && asks && only(FIRST, "|thing|priority|urgent")) return down(w) ?? first(w);
  const by = await fits(w);
  if (by) return by;
  if (NOT_TASKS.test(q)) return null;
  if (DID.test(q) && asks && only(DID, "|done|far|accomplish")) { const s = readSpan(q, today, { past: true }) ?? { from: today, to: today, label: "Today" }; return down(w) ?? gotDone(w, s); }
  if (asks) { const s = (await comesBack(w)) ?? (await standing(w)); if (s) return s; }
  if (/^(?:is|are) .*\bopen\b/.test(q) && readSpan(q, today) && !/\b(?:tasks?|reminders?)\b/.test(q)) return null;
  if (TASKS.test(q) && (asks || /^(?:my|all|open|late|overdue|due|tasks|reminders|high|low|important|urgent|undated)\b.*\b(?:tasks?|to dos?|reminders?|list)\b/.test(q) || /^(?:tasks|reminders)$/.test(q))) { const l = await list(w); if (l) return down(w) ?? l; }
  return null;
}
