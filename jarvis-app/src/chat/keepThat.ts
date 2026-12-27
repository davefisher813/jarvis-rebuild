// "PUT IT ON MY LIST", "REMIND ME ABOUT THAT TOMORROW", "SAVE THAT", "REMEMBER THAT" (Dave's order, 26 December 2026: "it's like if I asked you to do it"). The
// thing is what was just said or shown, whole: his own words, the record on the screen, the job he had just asked for, or the answer he was given. Each of
// these used to save a thing named "It" or "That".
//
// What it is, is never guessed at. With nothing before it that it could be, he is asked for the one word that is missing and nothing is saved.
import type { Desk } from "./desk";
import type { LineContext, Read, Refs } from "./oneThing";
import type { Shown } from "./pointing";
import type { ProposalContent } from "./tools/proposals";
import { askOf, keepAct } from "./ask";
import { handOpen } from "./hand";
import { filedAs, ringTask } from "./build";
import { isAllDay, addDays, fmtTime, nextOccurrence } from "../schedule/calendar";
import { aheadOf, isAhead } from "./remindBefore";
import { eventsNamed } from "./eventChange";
import { namedBy, whichNamed } from "./matching";
import { isPaid } from "../money/ledger/status";
import { birthdayMonthDay } from "../people/birthdays";
import { namePatterns } from "../people/mentions";
import { lastShown, pointed } from "./pointing";
import { lineBefore } from "./itThat";
import { onlyWhen, readWhen } from "../paste/when";
import { classifyLine, stripDateWords } from "../paste/deterministic";
import { morningTime } from "../tasks/quickReminder";
import { normalizeSpoken } from "../paste/spoken";
import { weekdayShortDate } from "../shared/dateFormat";
import { lineCase, titleCase } from "../shared/casing";

/** Read a line in full words. `pin`: the one record it is about, when its name would fit another of his too. */
type Reader = (words: string, pin?: string) => Promise<Read>;
type As = "task" | "remind" | "note" | "fact" | "event" | "due" | "show";
export interface KeepThat { as: As; /** The words that point: "it", "the first one". Empty: he did not even say those. */ that: string; /** The day or the clock beside it. */ when: string }

const LEAD = "(?:(?:please|can\\s+you|could\\s+you|would\\s+you|will\\s+you|ok(?:ay)?|yes|yeah|yep|sure|so|and|also|then|actually|just|oh|hey|go\\s+ahead\\s+and|let['\\u2019]s|you\\s+(?:can|should)|i\\s+(?:want|need)\\s+(?:you\\s+)?to|(?:maybe\\s+)?you\\s+better)[,\\s]+)*";
const NTH = "(?:the\\s+)?(?:(?:very\\s+)?(?:first|second|third|fourth|fifth|sixth|last|top|bottom|\\d(?:st|nd|rd|th))(?:\\s+(?:ones?|two|three|four|couple|tasks?|events?|items?|things?))?)";
const THAT = `(?:it|that|this|them|those|these|(?:that|this)\\s+one|all\\s+of\\s+(?:it|that|them|those|these)|both(?:\\s+of\\s+(?:them|those))?|${NTH})`;
const TOO = "(?:\\s+(?:too|also|as\\s+well|instead|please|for\\s+me|then|now|real\\s+quick))*";
const WHEN = "(?:\\s+(.+?))?";
const LIST = "(?:my|the|our)\\s+(?:to-?\\s?do(?:s|\\s+list)?|tasks?(?:\\s+list)?|list|inbox|reminders?(?:\\s+list)?)", CAL = "(?:my|the|our)\\s+(?:calendar|schedule|agenda|planner)";
const re = (body: string) => new RegExp(`^${LEAD}${body}$`, "i");
const SAYS: readonly (readonly [As, RegExp])[] = [
  ["event", re(`(?:put|add|stick|throw|get|save|book|log|drop|block)\\s+(${THAT})\\s+(?:down\\s+)?(?:on|to|in|onto|into)\\s+${CAL}${TOO}${WHEN}${TOO}`)],
  ["event", re(`(?:schedule|calendar)\\s+(${THAT})${TOO}${WHEN}${TOO}`)],
  ["task", re(`(?:put|add|stick|throw|get|save|keep|write|log|drop|move)\\s+(${THAT})\\s+(?:down\\s+)?(?:on|to|in|onto|into|as)\\s+(?:${LIST}|a\\s+(?:task|to-?\\s?do))${TOO}${WHEN}${TOO}`)],
  ["task", re(`(?:make|turn)\\s+(${THAT})\\s+(?:into\\s+)?a\\s+(?:task|to-?\\s?do)${TOO}${WHEN}${TOO}`)],
  ["remind", re(`remind\\s+me(?:\\s+(?:about|of|to\\s+do|again\\s+about)\\s+(${THAT})|\\s+again)?${WHEN}${TOO}`)],
  ["remind", re(`(?:set|make|create|add|give\\s+me)\\s+(?:me\\s+)?a\\s+reminder(?:\\s+(?:for|about|on|of)\\s+(${THAT}))?${WHEN}${TOO}`)],
  ["remind", re(`(?:make|turn)\\s+(${THAT})\\s+(?:into\\s+)?a\\s+reminder${WHEN}${TOO}`)],
  ["remind", re(`(?:don['\\u2019]?t|do\\s+not)\\s+let\\s+me\\s+forget(?:\\s+(?:about\\s+)?(${THAT}))?${WHEN}${TOO}`)],
  ["note", re(`(?:save|keep|note|write\\s+down|jot\\s+down|record|copy\\s+down|hold\\s+on\\s+to|(?:make|take)\\s+a\\s+note\\s+of)\\s+(it|that|this|them|those|these|all\\s+of\\s+(?:it|that))(?:\\s+down)?(?:\\s+(?:as|in|to)\\s+(?:a|my|the)\\s+notes?)?(?:\\s+for\\s+(?:later|me))?${TOO}`)],
  ["note", re(`(?:put|add|write|jot)\\s+(it|that|this|them|those|these|all\\s+of\\s+(?:it|that))\\s+(?:down|(?:in|to|as)\\s+(?:a|my|the)\\s+notes?)${TOO}`)],
  ["fact", re(`(?:remember|keep)\\s+(it|that|this)(?:\\s+in\\s+mind)?(?:\\s+for\\s+(?:later|next\\s+time|me))?${TOO}`)],
  ["fact", re(`(?:don['\\u2019]?t|do\\s+not)\\s+forget\\s+(it|that|this)${TOO}`)],
  ["due", re(`(?:do|get\\s+to|handle|finish|tackle|knock\\s+out)\\s+(${THAT})${WHEN}`)],
  ["show", re(`(?:(?:show\\s+me|open|what\\s+about)\\s+)?(${NTH}|both(?:\\s+of\\s+(?:them|those))?|(?:that|this)\\s+one)`)],
];
const isWhen = (words: string, today: string) => isAhead(words) || onlyWhen(normalizeSpoken(words).toLowerCase(), today);

/** Null: these words are about something they name themselves. */
export function readKeepThat(raw: string, today: string): KeepThat | null {
  const t = raw.trim().replace(/[.!?]+$/, "").replace(/\s+/g, " ");
  for (const [as, says] of SAYS) {
    const m = says.exec(t);
    if (!m) continue;
    const that = (m[1] ?? "").trim(), when = (m[2] ?? "").trim();
    if (when && !isWhen(when, today)) continue;
    // "Do it" by itself is read where it always was.
    if ((as === "due" && (!when || !/\b(?:first|second|third|fourth|fifth|sixth|last|top|bottom|both|\d(?:st|nd|rd|th))\b/i.test(that)))) continue;
    return { as, that, when };
  }
  return null;
}

const KINDS = ["task", "event", "bill", "note", "project", "goal", "waiting", "decision", "thread", "fact", "strand", "memory", "receipt", "expense", "person"];
const tell = (text: string, refs?: Refs): Read => ({ kind: "answer", text, ...(refs?.length ? { refs } : {}) }), doing = (content: ProposalContent): Read => ({ kind: "do", jobs: [{ content, own: true }] });
const ask = (title: string, fill: string, lines: string[] = ["Nothing saved yet"]): Read => ({ kind: "question", title, fill, lines });
const clock = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const plain = (s: string) => s.trim().replace(/[.!?]+$/, "").replace(/^(?:(?:ok(?:ay)?|so|and|also|oh|well|man|ugh|hey|yeah)[,\s]+)+/i, "");

export async function keepThat(text: string, desk: Desk, c: LineContext, read: Reader): Promise<Read | null> {
  const k = readKeepThat(text, desk.today);
  if (!k) return null;
  const b = lineBefore(c.history), nth = /\b(?:first|second|third|fourth|fifth|sixth|last|top|bottom|both|\d(?:st|nd|rd|th))\b/i.test(k.that);
  const list = nth ? pointed(k.that, c.history, KINDS) ?? [] : b ? lastShown(b.turn, KINDS) : [], several = /^(?:them|those|these|all)\b/i.test(k.that);
  // "It", with one thing on the screen, is that thing. With several it could be any of them, and only a note of the answer is about all of it.
  const refs: Shown[] = nth || several || list.length === 1 ? list : [], one = refs.length === 1 ? refs[0]! : null;
  const said = b && !b.asks ? plain(b.line.data.text) : null, told = b?.turn.filter((m) => { const a = askOf(m); return !a || a.state !== "open"; }).map((m) => m.data.text.trim()).filter(Boolean) ?? [];
  const open = b?.turn.map(askOf).find((a) => a?.state === "open") ?? null, hand = b?.turn.map((m) => m.data.provenance?.hand).find((h) => h && handOpen(h)), job = hand?.job ?? open?.options?.find((o) => o.job)?.job ?? null;
  const asksAi = (otherwise: Read): Read => ({ kind: "unsure", otherwise });
  const tasks = refs.filter((r) => r.kind === "task"), rest = refs.filter((r) => r.kind !== "task" && r.kind !== "person" && r.kind !== "fact" && r.kind !== "strand" && r.kind !== "memory");

  if (k.as === "show") {
    if (!nth && !one) return asksAi(ask("Which One?", "", ["Nothing Was Changed"]));
    if (!refs.length) return asksAi(ask("Which One?", "", ["Nothing Was Changed"]));
    return (await c.answer(`show me ${refs[0]!.label}`)) ?? tell(refs.map((r) => r.label).join("\n"), refs);
  }
  if (k.as === "due") {
    if (!tasks.length) return refs.length ? null : asksAi(ask("Which One?", "", ["Nothing Changed Yet"]));
    const due = classifyLine(`x ${k.when}`, desk.today, c.ctx).date;
    return due ? doing({ kind: "edit", of: "task", items: tasks.map((r) => ({ id: r.id, title: r.label })), set: { act: "due", due } }) : null;
  }
  if (k.as === "task") {
    const day = k.when ? classifyLine(`x ${k.when}`, desk.today, c.ctx).date ?? null : null;
    const add = (words: string): Read => doing(day ? { kind: "create_task", text: titleCase(words), due: day } : filedAs("task", words));
    if (job) return add(job);
    if (tasks.length) return day ? doing({ kind: "edit", of: "task", items: tasks.map((r) => ({ id: r.id, title: r.label })), set: { act: "due", due: day } }) : tell(tasks.map((r) => lineCase(`${r.label} Is on Your List Already`)).join("\n"), tasks);
    // A record he was shown or just made goes on by its name, on its day.
    if (rest.length) { const ev = rest[0]!.kind === "event" ? (await desk.events()).find((e) => e.id === rest[0]!.id) : undefined, on = day ?? (ev ? nextOccurrence(ev.data, desk.today) ?? ev.data.date : null); return rest[0]!.kind === "note" && said ? add(said) : doing(on ? { kind: "create_task", text: titleCase(rest[0]!.label), due: on } : filedAs("task", rest[0]!.label)); }
    if (said) return add(said);
    return b ? asksAi(ask("Put What on Your List?", "add ")) : ask("Put What on Your List?", "add ");
  }
  if (k.as === "event") {
    if (open?.fill !== undefined && open.kind !== "approval") return { kind: "question", title: open.title, fill: open.fill, lines: open.lines ?? ["Nothing saved yet"] };
    const ev = one?.kind === "event" ? (await desk.events()).find((e) => e.id === one.id) : undefined;
    if (ev && !k.when) { const on = nextOccurrence(ev.data, desk.today) ?? ev.data.date; return tell(lineCase(`${ev.data.title} Is on Your Calendar Already · ${weekdayShortDate(on)}${isAllDay(ev.data) ? "" : `, ${clock(ev.data.start)}`}`), [one!]); }
    const words = (job ?? (one && one.kind !== "note" ? one.label : said))?.replace(/^(?:[\w'\u2019-]+\s+){1,3}(?:said|says|told\s+me|heard|thinks?)\s+(?:that\s+)?/i, "");
    // A day and no clock: all of that day, which is what "put it on my calendar" can mean without a question.
    const on = words ? readWhen(normalizeSpoken(`${words} ${k.when}`).toLowerCase(), desk.today) : null;
    if (words && on?.day && !on.day.past && !on.time && !on.repeat) { const title = titleCase(plain(stripDateWords(words, [on.day.text]).replace(/^(?:the|my|our)\s+/i, "")).replace(/\s+(?:on|by|for|at|in)$/i, "")); return doing({ kind: "save", plan: [{ kind: "event", title, result: { kind: "event", title, date: on.day.iso, start: "00:00" }, write: { raw: words } }] }); }
    if (words && on?.day) return read(`add ${words}${k.when ? ` ${k.when}` : ""} to my calendar`);
    if (words) return ask("What Day?", `add ${words} to my calendar on `, [lineCase(titleCase(words)), "Nothing saved yet"]);
    return b ? asksAi(ask("Put What on Your Calendar?", "")) : ask("Put What on Your Calendar?", "");
  }
  if (k.as === "note") {
    // "Put it in a note" is a note, whatever else it was saved as.
    const asNote = /\bnotes?\b/i.test(text) && one?.kind !== "note";
    if (one && !asNote && ["fact", "strand", "memory"].includes(one.kind)) return tell(`I have that one already \u00b7 ${one.label}`, [one]);
    if (one && !asNote && !b!.asks && b!.turn.some((m) => askOf(m)?.state === "done")) return tell(lineCase(`${one.label} Is Saved Already`), [one]);
    if (b?.asks && told.length) { const title = titleCase(plain(b.line.data.text)).slice(0, 80), body = told.join("\n"); return doing({ kind: "save", plan: [{ kind: "note", title, result: { kind: "note", title, notes: body }, write: { raw: body } }] }); }
    return said ? doing(filedAs("note", said)) : ask("What Should the Note Say?", "note: ");
  }
  if (k.as === "fact") {
    if (one && ["fact", "strand", "memory"].includes(one.kind)) return tell(`I have that one already · ${one.label}`, [one]);
    if (said) return read(`remember that ${said}`);
    return b ? asksAi(told.length ? await keepThat("save that", desk, c, read) ?? ask("What Should I Remember?", "remember that ") : ask("What Should I Remember?", "remember that ")) : ask("What Should I Remember?", "remember that ");
  }
  // ---- Reminded of it ----
  // "Remind me", and nothing more, is about what he just said or was shown. With neither, he is asked what of.
  if (!k.that && !k.when && !/\bagain\b|\breminder\b/i.test(text) && !job && !tasks.length && !rest.length && !said) return null;
  if (tasks.length || rest.some((r) => r.kind !== "note")) { const r = await remindOf(tasks.length ? tasks : rest.filter((x) => x.kind !== "note"), k.when, text, desk, c, read); if (r) return r; }
  const about = job ?? said ?? (rest[0]?.label ? plain(rest[0].label) : null);
  if (about && !isAhead(k.when)) {
    const title = titleCase(about), save = (r: { time: string; date: string }): ProposalContent => ({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: r.date, reminder: { time: r.time, repeat: { kind: "once" }, startDate: r.date } }, write: { raw: text } }] });
    const ring = k.when ? ringOf(k.when, desk, c) : null, day = readWhen(normalizeSpoken(about).toLowerCase(), desk.today).day;
    if (ring) return doing(save(ring));
    // The day is in what he said: "Kim said the gym is closed Friday" rings that morning.
    if (!k.when && day && !day.past) return read(`remind me that ${about}`);
    if (!k.when) return whenToRing(title, desk, (at) => save(at), `remind me about ${about} `, monthSaid(about, desk.today));
  }
  const fill = `remind me ${k.when ? `${k.when} ` : ""}to `;
  return b ? asksAi(ask("Remind You of What?", fill)) : ask("Remind You of What?", fill);
}

/** The clock and the day he named, or his morning on a day with no clock. Null: neither, or one that comes round again. */
function ringOf(when: string, desk: Desk, c: LineContext): { time: string; date: string } | null {
  const e = classifyLine(`remind me to x ${when}`, desk.today, c.ctx), r = e.reminder;
  if (r?.repeat && r.repeat.kind !== "once") return null;
  if (r?.time) return { time: r.time, date: r.startDate ?? desk.today };
  return e.date ? { time: morningTime(), date: e.date } : null;
}
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** "The permit runs out in March": the first of that month, the next time it comes. */
function monthSaid(words: string, today: string): string | null {
  const m = new RegExp(`\\b(?:in|by|before|until|early|late|mid|end\\s+of)\\s+(${MONTHS.join("|")})\\b(?!\\s+\\d)`, "i").exec(words), n = m ? MONTHS.indexOf(m[1]!.toLowerCase()) + 1 : 0;
  if (!n) return null;
  const year = Number(today.slice(0, 4)), on = `${year}-${String(n).padStart(2, "0")}-01`;
  return on > today ? on : `${year + 1}${on.slice(4)}`;
}
/** "Remind me about it at 5", and it is dinner on Friday at 7: 5 on that day. An hour that has no day beside it and comes after the thing is the next one. */
function dayOfIt(when: string, on: string, start: string | null, desk: Desk): { time: string; date: string } | null {
  const w = readWhen(normalizeSpoken(when).toLowerCase(), desk.today);
  return w.time && !w.day && !w.repeat && on > desk.today && start && w.time.hhmm < start ? { time: w.time.hhmm, date: on } : null;
}
/** Asked for the one thing that is missing, with the two times most people want, and the month he named when he named one. */
function whenToRing(title: string, desk: Desk, make: (at: { time: string; date: string }) => ProposalContent, fill: string, then: string | null = null): Read {
  const morning = morningTime(), next = addDays(desk.today, 1);
  return { kind: "choose", title: "Remind You When?", lines: [lineCase(title), "Nothing Changed Yet"], fill, options: [
    ...(desk.now < "18:00" ? [{ key: "tonight", label: `Tonight, ${clock("19:00")}`, act: keepAct(make({ time: "19:00", date: desk.today })) }] : []),
    { key: "morning", label: `Tomorrow, ${clock(morning)}`, act: keepAct(make({ time: morning, date: next })) },
    ...(then && then > next ? [{ key: "then", label: `${weekdayShortDate(then)}, ${clock(morning)}`, act: keepAct(make({ time: morning, date: then })) }] : [])] };
}
/** Reminded of things he has: a task rings itself, and an event gives its own alert or a reminder ahead of it. There are never two of one thing. */
async function remindOf(refs: readonly Shown[], when: string, text: string, desk: Desk, c: LineContext, read: Reader): Promise<Read | null> {
  const tasks = refs.filter((r) => r.kind === "task"), one = refs.length === 1 ? refs[0]! : null, gone = (at: { date: string; time: string }) => at.date < desk.today || (at.date === desk.today && at.time <= desk.now);
  const passed = (at: { date: string; time: string }) => tell(`${weekdayShortDate(at.date)}, ${clock(at.time)} Has Passed\nNothing Was Changed`, one ? [one] : undefined);
  const all = tasks.length ? await desk.tasks() : [], ring = (t: Shown, at: { time: string; date: string }): ProposalContent => ringTask({ id: t.id, text: t.label, due: all.find((x) => x.id === t.id)?.data.due }, at, text);
  if (tasks.length) {
    const row = one ? all.find((t) => t.id === one.id) : undefined;
    const at = when ? (isAhead(when) ? (row?.data.due ? aheadOf(when, { date: row.data.due, start: null }, morningTime()) : null) : ringOf(when, desk, c)) : null;
    if (at) return gone(at) ? passed(at) : { kind: "do", jobs: tasks.map((t) => ({ content: ring(t, at), own: true })) };
    if (when && !isAhead(when)) return read(`remind me about ${tasks[0]!.label} ${when}`, one?.id);
    return whenToRing(tasks[0]!.label, desk, (x) => ring(tasks[0]!, x), `remind me about ${tasks[0]!.label} `);
  }
  if (!one) return { kind: "do", jobs: (await Promise.all(refs.map((r) => remindOf([r], when, text, desk, c, read)))).flatMap((r) => (r?.kind === "do" ? r.jobs : [])) };
  const e = one.kind === "event" ? (await desk.events()).find((x) => x.id === one.id) : undefined;
  if (e) {
    const on = nextOccurrence(e.data, desk.today) ?? e.data.date, all = isAllDay(e.data);
    // Minutes and hours ahead are the event's own alert. The night before is a reminder of its own, at that hour.
    if (!all && (!when || /\b(?:minutes?|mins?|hours?|hrs?)\b/i.test(when)) && (!when || isAhead(when))) return read(`remind me about ${e.data.title} ${when || "an hour before"}`, e.id);
    const at = !when || isAhead(when) ? aheadOf(when || "the morning of", { date: on, start: all ? null : e.data.start }, morningTime()) : dayOfIt(when, on, all ? null : e.data.start, desk) ?? ringOf(when, desk, c);
    if (!at) return null;
    if (gone(at)) return passed(at);
    return doing({ kind: "save", plan: [{ kind: "task", title: e.data.title, result: { kind: "task", title: e.data.title, date: at.date, reminder: { time: at.time, repeat: { kind: "once" }, startDate: at.date } }, write: { raw: text } }] });
  }
  const bill = one.kind === "bill" ? (await desk.bills()).find((b) => b.id === one.id) : undefined, at = when && !isAhead(when) ? ringOf(when, desk, c) : bill?.data.dueDate ? aheadOf(when || "the morning of", { date: bill.data.dueDate, start: null }, morningTime()) : null;
  const title = titleCase(bill ? `Pay ${one.label.split(" \u00b7 ")[0]}` : one.label), save = (x: { time: string; date: string }): ProposalContent => ({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: x.date, reminder: { time: x.time, repeat: { kind: "once" }, startDate: x.date } }, write: { raw: text } }] });
  return at ? (gone(at) ? passed(at) : doing(save(at))) : whenToRing(title, desk, save, `remind me about ${one.label} `);
}

/** "A week before my mom's birthday": when that is, by what he told it or by her card. */
async function dayTold(name: string, text: string, when: string, desk: Desk): Promise<Read | null> {
  const who = /^(.+?)['\u2019]s\s+(?:birthday|b-?day)$/i.exec(name)?.[1], card = who ? (await desk.people()).filter((p) => p.data.birthday && namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(who))) : [];
  const md = card.length === 1 ? birthdayMonthDay(card[0]!.data.birthday) : null, year = Number(desk.today.slice(0, 4));
  const told = md ? null : (await desk.facts()).map((f) => ({ f, day: readWhen(normalizeSpoken(f.text).toLowerCase(), desk.today).day })).filter((x) => x.f.text.toLowerCase().includes(name.toLowerCase()) && x.day && !x.day.past);
  const date = md ? (`${year}-${md}` >= desk.today ? `${year}-${md}` : `${year + 1}-${md}`) : told?.length === 1 ? told[0]!.day!.iso : null, at = date ? aheadOf(when, { date, start: null }, morningTime()) : null;
  if (!at) return null;
  if (at.date < desk.today || (at.date === desk.today && at.time <= desk.now)) return tell(`${weekdayShortDate(at.date)}, ${clock(at.time)} Has Passed\nNothing Was Changed`);
  const title = titleCase(name);
  return doing({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: at.date, reminder: { time: at.time, repeat: { kind: "once" }, startDate: at.date } }, write: { raw: text } }] });
}
const NAMED = new RegExp(`^${LEAD}(?:remind\\s+me\\s+(?:about|of)|(?:set|make|create|add|give\\s+me)\\s+(?:me\\s+)?a\\s+reminder\\s+(?:for|about|on|of))\\s+(.+)$`, "i");
/** "Remind me about the dentist", "remind me about the report tomorrow at 9": one thing of his by its name, and only when exactly one fits. With a clock of its
 *  own beside an event it is a thing to be reminded of then, and is read as one. */
export async function remindNamed(text: string, desk: Desk, c: LineContext, read: Reader): Promise<Read | null> {
  const body = NAMED.exec(text.trim().replace(/[.!?]+$/, ""))?.[1];
  if (!body || /^(?:it|that|this|them|to|my\s+rules?)\b/i.test(body)) return null;
  const w = body.split(/\s+/), at = w.findIndex((_x, i) => i > 0 && isWhen(w.slice(i).join(" "), desk.today)), name = (at < 0 ? w : w.slice(0, at)).join(" ").replace(/^(?:the|my|our)\s+/i, ""), when = at < 0 ? "" : w.slice(at).join(" ");
  const open = (await desk.tasks()).filter((t) => !t.data.done && !t.data.bill && !t.data.recurrence && (!t.data.reminder || t.data.reminder.scheduleKind === "unscheduled"));
  const tasks = whichNamed(name, open, (t) => t.data.text), events = eventsNamed(name, await desk.events(), desk.today).filter((n) => namedBy(name, n.ev.data.title)?.sure), ids = [...new Set(events.map((n) => n.ev.id))];
  const bills = whichNamed(name.replace(/\s+bill$/i, ""), (await desk.bills()).filter((b) => !isPaid(b.data)), (b) => b.data.vendor);
  if (tasks.length + ids.length + bills.length !== 1) {
    // "The night before the dentist", and which dentist, or when it is, is the one thing missing.
    if (!when || !isAhead(when)) return null;
    const all = [...events.filter((n, i) => events.findIndex((x) => x.ev.id === n.ev.id) === i).map((n) => ({ id: n.ev.id, label: n.ev.data.title, sub: weekdayShortDate(n.on) })), ...tasks.map(({ row }) => ({ id: row.id, label: row.data.text, sub: row.data.due ? `Due ${weekdayShortDate(row.data.due)}` : "No Date" }))];
    return all.length > 1 ? { kind: "choose", title: "Which One?", lines: ["Nothing saved yet"], options: all.slice(0, 4).map((o) => ({ key: o.id, label: o.label, sub: o.sub, say: `remind me about ${o.label} ${when}`, pin: o.id })) }
      : (await dayTold(name, text, when, desk)) ?? { kind: "question", title: `When Is ${/^(?:the|my|our)\s/i.test(body) ? `${titleCase(body.split(/\s+/)[0]!)} ` : ""}${titleCase(name)}?`, fill: `${name} \u2026 and remind me ${when}`, lines: ["Nothing saved yet"] };
  }
  if (ids.length && when && !isAhead(when)) return null;
  return remindOf([tasks[0] ? { kind: "task", id: tasks[0].row.id, label: tasks[0].row.data.text } : ids[0] ? { kind: "event", id: ids[0], label: events[0]!.ev.data.title } : { kind: "bill", id: bills[0]!.row.id, label: bills[0]!.row.data.vendor }], when, text, desk, c, read);
}
