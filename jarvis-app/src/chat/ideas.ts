// WHAT IS WORTH PUTTING TO HIM BEFORE HE ASKS (Dave's order, 26 December 2026: "Suggestions from his real data (late tasks, bills coming up, clashes,
// patterns), one at a time, at a sensible moment, each with its reason, and a memory of what he waved off."). The team's agreement of 22 December 2026 is
// how: "Suggestions start from what the app already knows ... each with a real record behind it, and the system remembers what he waved off and why;
// anything with a due date can be quieted but never hidden."
//
// EACH ONE IS A RECORD OF HIS, SAID PLAINLY: what it is, why now, and one or two ways to settle it. Nothing here asks a model, nothing is estimated, and a
// list that could not be read offers nothing. None of it changes what stands on his lists, on his calendar or in Needs You: waving one off quiets this voice
// about it and touches nothing else, and a dated one speaks once more on its day.
//
// WHAT HE WAVED OFF IS READ FROM THE CONVERSATION ITSELF. A suggestion is an ask (ask.ts, kind "suggestion"), so his answer to it, and why, is on its own
// line, on every device he has. Only "Stop Suggesting This Kind" is a setting, and it is the one the page in his settings turns back on (suggest/behaviour.ts).
//
// Pure but for the desk's own reads: the clock is the desk's.
import type { SuggestKind } from "../suggest/behaviour";
import type { Prompt } from "../email/followUp";
import type { WaitingItem } from "../substrate/waiting/types";
import type { Person } from "../people/types";
import type { EventItem } from "../schedule/types";
import type { TaskItem } from "../tasks/TasksService";
import type { Desk } from "./desk";
import type { ChatMessage } from "./ChatService";
import type { World } from "./records/world";
import { askOf, keepAct, type AskOption } from "./ask";
import { moveOf, taskChange } from "./build";
import { dueBills } from "./records/work";
import { whichNamed } from "./matching";
import { inPrivateArea } from "../categories/privateAreas";
import { checkIn } from "../people/messageDraft";
import { upcomingBirthdays } from "../people/birthdays";
import { morningTime } from "../tasks/quickReminder";
import { rankOpen } from "../upnext/upnext";
import { addDays, daysBetween, fmtTime, isAllDay } from "../schedule/calendar";
import { dayOfRev } from "../intake/mark";
import { clashWords, homeZone, repairFor, trueClashes, type TrueClash } from "../schedule/reality";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";
import type { ProposalContent } from "./tools/proposals";

/** The kinds this voice has. "Stop Suggesting This Kind" stops one of them. */
// "ownEvents" (suggest/ownEvents.ts, 28 December 2026) is the page's one offer about his own settings, like the two before it: the conversation puts none of the three.
export type IdeaKind = Exclude<SuggestKind, "planning" | "weekday" | "ownEvents">;
/** TWO VOICES, ONE CARD (27 December 2026). What the app noticed by itself, and what one of his assistants found in his day and flagged to him
 *  (kind "raised", raised.ts). They take turns, each with a daily limit of its own, and neither says what the other is already saying. */
export type Voice = "app" | "team";
export const voiceOf = (i: { kind: IdeaKind }): Voice => (i.kind === "raised" ? "team" : "app");
/** One of the findings a flagged card stands for, as the server knows it (intake/ownerSide.ts). */
export interface FlagRef { key: string; rev: string }
export interface Idea {
  kind: IdeaKind;
  /** The same suggestion has the same key: the record, and what about it brought it up. Moved to another day, it is another one. */
  key: string;
  title: string;
  lines?: string[];
  /** Why now. */
  why: string;
  /** One or two ways to settle it. */
  options: AskOption[];
  about: { kind: string; id: string };
  /** The records it is about, by name: "it's done" or "text him", said right under it, is about these. */
  refs: { kind: string; id: string; label: string }[];
  /** The day it bites, for one that has a day. */
  day?: string;
  /** Lower comes first. */
  rank: number;
  /** Which of his assistants flagged it, and what it flagged, exactly. */
  by?: string;
  raised?: FlagRef[];
  /** `why` is that assistant's own words, and is shown as a quote of them. */
  quoted?: true;
}
/** Why he waved it off. later: not now. fine: it is all right as it is. stop: no more of this kind. ignored: it stood a day and he never touched it. */
export type Waved = "later" | "fine" | "stop" | "ignored";
/** What the suggestion's own line remembers (Ask.idea). */
export interface IdeaMark { kind: IdeaKind; key: string; day?: string; why?: Waved; /** Quiet until this day. */ until?: string; /** What a flagged one stands for. */ raised?: FlagRef[] }

export const clock = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const minutes = (n: number) => (n < 60 ? `${n} Min` : n % 60 ? `${Math.floor(n / 60)} Hr ${n % 60} Min` : n === 60 ? "1 Hour" : `${n / 60} Hours`);
export const dayWord = (day: string, today: string) => (day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : weekdayShortDate(day));
export const act = (key: string, label: string, c: ProposalContent): AskOption => ({ key, label, act: keepAct(c) });

/** The next good moment to be reminded: his own morning, or this evening while there is evening left. */
export function moment(desk: Pick<Desk, "today" | "now">, on?: string): { date: string; time: string; label: string } {
  const morning = morningTime(), evening = "19:00";
  if (on && on > desk.today) return { date: on, time: morning, label: `Remind Me ${dayWord(on, desk.today)}, ${clock(morning)}` };
  if (desk.now < "18:00") return { date: desk.today, time: evening, label: `Remind Me Tonight, ${clock(evening)}` };
  const next = addDays(desk.today, 1);
  return { date: next, time: morning, label: `Remind Me Tomorrow, ${clock(morning)}` };
}
const reminder = (title: string, m: { date: string; time: string }): ProposalContent => ({ kind: "save", plan: [{ kind: "task", title, result: { kind: "task", title, date: m.date, reminder: { time: m.time, repeat: { kind: "once" }, startDate: m.date } }, write: { raw: title } }] });

/** Two things of his at once, today or tomorrow. The one named first is the one that would move. */
export async function clashes(desk: Desk): Promise<Idea[]> {
  const events = await desk.events(), out: Idea[] = [], seen = new Set<string>(), home = homeZone();
  const open = (e: EventItem) => !isAllDay(e.data) && !inPrivateArea(e.data);
  for (const [n, day] of [desk.today, addDays(desk.today, 1)].entries()) {
    const list = (await desk.eventsOn(day)).filter((e) => open(e) && (n > 0 || e.data.start > desk.now));
    for (const e of list) for (const c of trueClashes(events, e.data, { date: day, start: e.data.start, ...(e.data.end ? { end: e.data.end } : {}) }, home, e.id)) {
      const other = list.find((x) => x.id === c.with.id), key = [e.id, c.with.id].sort().join("+");
      if (!other || seen.has(key)) continue;
      seen.add(key);
      // The one that is easier to move: one that stands by itself before one of a repeat, then the one with the shorter wait.
      const ways = ([[e, other], [other, e]] as [EventItem, EventItem][]).map(([a, b]) => {
        const at = { date: day, start: a.data.start, ...(a.data.end ? { end: a.data.end } : {}) };
        return { a, b, fix: repairFor(events, a.data, at, home, a.id), repeats: (a.data.recurrence ?? "none") !== "none" };
      }).filter((w) => w.fix).sort((x, y) => Number(x.repeats) - Number(y.repeats) || x.fix!.slot.start.localeCompare(y.fix!.slot.start));
      const best = desk.power.eventMove === "never" ? undefined : ways[0], a = best?.a ?? e, b = best?.b ?? other;
      const it: TrueClash = { ...c, why: c.why };
      out.push({
        kind: "clash", key: `clash:${key}:${day}:${[e, other].map((x) => `${x.data.start}-${x.data.end ?? ""}`).sort().join()}`, rank: n, day, about: { kind: "event", id: a.id }, refs: [a, b].map((x) => ({ kind: "event", id: x.id, label: x.data.title })),
        title: lineCase(`${a.data.title} Runs Into ${b.data.title}`), lines: [`${dayWord(day, desk.today)} · ${clock(a.data.start)} and ${clock(b.data.start)}`],
        why: it.why === "overlap" ? `They Overlap by ${minutes(it.minutes)}` : clashWords(it),
        options: [
          best ? act("move", `Move It to ${clock(best.fix!.slot.start)}`, moveOf(a, best.fix!.slot, best.repeats ? { scope: "one", on: day } : undefined)) : { key: "day", label: `Show Me ${dayWord(day, desk.today)}`, say: `what's on ${day === desk.today ? "today" : "tomorrow"}`, pin: "" },
          { key: "fine", label: "They’re Both Fine" }],
      });
    }
  }
  return out;
}

/** A bill he has not paid, due within three days or past it. One that pays itself is left alone, and so is one he already has a reminder or a task for. */
async function bills(desk: Desk): Promise<Idea[]> {
  const rows = (await dueBills({ desk } as World, addDays(desk.today, 3))).filter((b) => !b.autopay && !!b.due), tasks = (await desk.tasks()).filter((t) => !t.data.done);
  return rows.filter((b) => !whichNamed(b.name.toLowerCase(), tasks.filter((t) => t.id !== b.id), (t) => t.data.text).length).map((b) => {
    const late = daysBetween(b.due!, desk.today), m = moment(desk, b.due), old = b.ref.kind === "task" ? tasks.find((t) => t.id === b.id) : undefined;
    const paid = old ? taskChange({ kind: "complete", query: "" }, old.id, old.data, desk.today) : { kind: "pay_bill" as const, id: b.id, vendor: b.name, amountCents: b.cents, on: desk.today };
    const pay = paid ? [act("paid", "It’s Paid", paid)] : [], remind = [act("remind", m.label, reminder(`Pay ${b.name}`, m))];
    return {
      kind: "bill" as const, key: `bill:${b.id}:${b.due}`, day: b.due!, rank: late > 0 || b.due === desk.today ? 1 : b.due === addDays(desk.today, 1) ? 2 : 4, about: { kind: b.ref.kind, id: b.id }, refs: [{ kind: b.ref.kind, id: b.id, label: b.name }],
      title: lineCase(late > 0 ? `${b.name} Is ${late} Day${late === 1 ? "" : "s"} Late` : `${b.name} Is Due ${dayWord(b.due!, desk.today)}`),
      ...(b.cents > 0 ? { lines: [b.amount] } : {}), why: late > 0 ? `It Was Due ${weekdayShortDate(b.due!)}` : "It Is Not Marked Paid",
      options: late >= 0 ? [...pay, ...remind] : [...remind, ...pay],
    };
  });
}

/** One thing he is waiting on, as what can be done about it: who it is, what it is, a message to them ready to look over, and that it came. Null where the
 *  person is in a private area. */
export function waitingWays(w: WaitingItem, people: readonly Person[]): { name: string; thing: string; about: Idea["about"]; refs: Idea["refs"]; write: AskOption; came: AskOption } | null {
  const d = w.data, who = people.find((x) => x.id === d.contactId), name = who?.data.name ?? d.counterpartyDisplay, first = name.split(/\s+/)[0] ?? name;
  if (who && inPrivateArea(who.data)) return null;
  const thing = (d.waitingFor || d.title).trim();
  const bare = thing.replace(/^(?:the|a|an|his|her|their)\s+/i, ""), said = /^(?:the|a|an|his|her|their)\s/i.test(thing) ? thing.charAt(0).toLowerCase() + thing.slice(1) : `the ${/^[A-Z][a-z]/.test(bare) ? bare.charAt(0).toLowerCase() + bare.slice(1) : bare}`;
  const text = !!who?.data.phone || !who?.data.email, medium = text ? "text" as const : "email" as const;
  return {
    name, thing, about: { kind: "waiting", id: w.id }, refs: [{ kind: "waiting", id: w.id, label: d.title }, ...(who ? [{ kind: "person", id: who.id, label: who.data.name }] : [])],
    write: act("ask", `Write a ${text ? "Text" : "Mail"} to ${first}`, { kind: "draft_message", medium, personId: who?.id ?? "", name, email: who?.data.email ?? "", ...(who?.data.phone ? { phone: who.data.phone } : {}), subject: titleCase(bare), body: checkIn(first, said, medium) }),
    came: act("came", "It Came In", { kind: "edit", of: "waiting", items: [{ id: w.id, title: d.title }], set: { act: "done" } }),
  };
}

/** Somebody he set a day to follow up with, and the day is here. Where the answer would come by mail, the mail is checked first (email/followUp.ts). */
async function follows(desk: Desk, watch?: (list: readonly WaitingItem[]) => Promise<Record<string, Prompt>>): Promise<Idea[]> {
  const open = (await desk.waiting()).filter((w) => w.data.status === "open"), people = await desk.people(), prompts = watch ? await watch(open).catch(() => null) : null;
  return open.flatMap((w): Idea[] => {
    const d = w.data, on = d.followUpOn ?? d.dueOn, p = prompts?.[w.id], ways = waitingWays(w, people);
    if (!ways) return [];
    const { name, thing, about, refs, write, came } = ways;
    if (p?.kind === "review") return [{ kind: "follow", key: `replied:${w.id}:${p.at}`, rank: 3, about, refs, title: lineCase(`${p.from} Replied About ${thing}`), why: `Their Mail Came ${shortDate(p.at.slice(0, 10))}`, options: [{ ...came, label: "Take It Off My List" }] }];
    if (!on || on > desk.today) return [];
    // A record that follows a mail thread is only spoken of when that thread was really looked at.
    if (d.threadId && p?.kind !== "follow_up") return [];
    return [{
      kind: "follow", key: `follow:${w.id}:${on}`, rank: 3, day: on, about, refs, title: lineCase(`Still Waiting on ${name} for ${thing}`), lines: [`Since ${shortDate(d.startedAt.slice(0, 10))}`],
      why: on === desk.today ? "You Set Today to Follow Up" : `Follow Up Was Due ${weekdayShortDate(on)}`,
      options: [write, came],
    }];
  });
}

const DAY_OR_TWO = 1;
async function birthdays(desk: Desk): Promise<Idea[]> {
  const people = (await desk.people()).filter((p) => !inPrivateArea(p.data));
  return upcomingBirthdays([...people], desk.today, DAY_OR_TWO).map((b) => {
    const p = people.find((x) => x.id === b.id)!, on = addDays(desk.today, b.inDays), first = b.name.split(/\s+/)[0] ?? b.name, m = moment(desk, on);
    return {
      kind: "birthday" as const, key: `birthday:${b.id}:${on}`, day: on, rank: b.inDays === 0 ? 1 : 3, about: { kind: "person", id: b.id }, refs: [{ kind: "person", id: b.id, label: b.name }], title: `${b.name}’s Birthday Is ${dayWord(on, desk.today)}`, why: "It Is on Their Contact Card",
      options: [act("text", `Write a Text to ${first}`, { kind: "draft_message", medium: "text", personId: b.id, name: b.name, email: p.data.email ?? "", ...(p.data.phone ? { phone: p.data.phone } : {}), subject: "Happy birthday", body: `Happy birthday, ${first}!` }),
        act("remind", m.label, reminder(`Wish ${first} a Happy Birthday`, m))],
    };
  });
}

const daysLate = (t: TaskItem, today: string) => daysBetween(t.data.due!, today);
/** What he put off three times or more is not late, it is stuck. */
export const MOVED_OFTEN = 3;
async function tasks(desk: Desk): Promise<Idea[]> {
  const mine = (await desk.tasks()).filter((t) => !t.data.done && !t.data.bill && !t.data.reminder && !t.data.recurrence && !inPrivateArea(t.data)), out: Idea[] = [];
  const open = [...rankOpen(mine, desk.today), ...mine].filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i), evening = desk.now >= "18:00";
  for (const t of open) {
    const name = titleCase(t.data.text), item = [{ id: t.id, title: t.data.text }], moved = t.data.slips ?? 0, about = { kind: "task", id: t.id }, refs = [{ ...about, label: t.data.text }];
    if (t.data.due && t.data.due < desk.today) {
      const n = daysLate(t, desk.today), to = taskChange({ kind: "reschedule", query: "", when: evening ? "tomorrow" : "today" }, t.id, t.data, desk.today), done = taskChange({ kind: "complete", query: "" }, t.id, t.data, desk.today);
      out.push({ kind: "late", key: `late:${t.id}:${t.data.due}`, rank: t.data.priority === "high" ? 2 : 5, about, refs, title: `${name} Is ${n} Day${n === 1 ? "" : "s"} Late`, why: moved >= MOVED_OFTEN ? `It Was Due ${weekdayShortDate(t.data.due)} · Moved ${moved} Times` : `It Was Due ${weekdayShortDate(t.data.due)}`,
        options: [...(to ? [act("day", evening ? "Move It to Tomorrow" : "Move It to Today", to)] : []), ...(done ? [act("done", "It’s Done", done)] : [])] });
    } else if (moved >= MOVED_OFTEN) {
      const on = addDays(desk.today, 1), m = moment(desk, on);
      out.push({ kind: "moved", key: `moved:${t.id}:${moved}`, rank: 6, about, refs, title: `${name} Keeps Moving`, why: `Moved ${moved} Times`,
        options: [act("set", m.label, { kind: "edit", of: "task", items: item, set: { act: "remind", time: m.time, date: on } }), act("drop", "Let It Go", taskChange({ kind: "deleteTask", query: "" }, t.id, t.data, desk.today)!)] });
    }
  }
  return out;
}

/** Everything worth putting to him now, the one that bites first at the top. A list that could not be read offers nothing. */
export async function findIdeas(desk: Desk, watch?: (list: readonly WaitingItem[]) => Promise<Record<string, Prompt>>): Promise<Idea[]> {
  const safe = (p: Promise<Idea[]>, from: string) => p.then((all) => (desk.missed.has(from) ? [] : all), () => []);
  // His areas say what is private, so they are read before anything is looked at.
  await desk.areas();
  if (desk.missed.has("areas")) return [];
  const all = await Promise.all([safe(clashes(desk), "calendar"), safe(bills(desk), "bills"), safe(follows(desk, watch), "waiting"), safe(birthdays(desk), "contacts"), safe(tasks(desk), "tasks")]);
  return all.flat().map((idea, n) => ({ idea, n })).sort((a, b) => a.idea.rank - b.idea.rank || (a.idea.day ?? "9999").localeCompare(b.idea.day ?? "9999") || a.n - b.n).map((x) => x.idea);
}

/** Is one that is up no longer worth his while: done some other way, or its time gone by? Only when everything it rests on was read; and a follow-up whose
 *  mail cannot be checked just now is still a follow-up. */
export async function over(desk: Desk, idea: IdeaMark, about: Idea["about"] | undefined): Promise<boolean> {
  if (desk.missed.size) return false;
  if (idea.kind !== "follow") return true;
  const w = (await desk.waiting()).find((x) => x.id === about?.id);
  return !w || w.data.status !== "open" || (!!idea.day && (w.data.followUpOn ?? w.data.dueOn) !== idea.day);
}

// ---- WHAT HE WAVED OFF ----

/** How long each kind stays quiet after "Not Now", in days. */
const QUIET: Record<IdeaKind, number> = { clash: 1, bill: 2, follow: 2, late: 3, moved: 14, birthday: 1, raised: 3 };
const FINE_DAYS = 30;
/** Quiet until when. A dated one is never quiet past its own day: on that day it may be said once more. */
export function quietUntil(kind: IdeaKind, why: Waved, today: string, day?: string): string {
  // Said to be all right by him, two things at once stay all right: moved to another hour they are another clash, with a key of its own.
  if (why === "fine" && kind === "clash" && day) return addDays(day, 1);
  const until = addDays(today, why === "fine" ? FINE_DAYS : QUIET[kind]);
  return day && day > today && day < until ? day : until;
}

const suggested = (all: readonly ChatMessage[]) => all.flatMap((m) => { const a = askOf(m); return a?.kind === "suggestion" && a.idea ? [{ m, a, idea: a.idea }] : []; }).sort((x, y) => x.a.at - y.a.at);
/** Three of one kind in a row that he waved off or never touched: that kind is not helping, and is quiet for two weeks. */
const TIRED = 3, TIRED_DAYS = 14;

/** WHAT ONE IS ABOUT, SO THE TWO VOICES NEVER SAY THE SAME THING. A late task the app would speak of and the same task flagged by an assistant are one thing; a
 *  practice flagged for tomorrow and that practice running into another one are two. */
export const thingOf = ({ key, rev }: FlagRef): string => { const day = dayOfRev(rev); return key.startsWith("reminder:") ? `task:${key.slice(9)}` : (key.startsWith("clash:") || key.startsWith("event:")) && day ? `${key}:${day}` : key; };
const thingsOf = (i: Pick<IdeaMark, "kind" | "key" | "raised">, about?: Idea["about"]): string[] => (i.raised ? i.raised.map(thingOf) : i.kind === "clash" ? [i.key.split(":").slice(0, 3).join(":")] : about ? [`${about.kind}:${about.id}`] : []);
type Said = ReturnType<typeof suggested>[number];
/** It is up, or he waved it off and that still holds, or he settled it today. */
const inHand = (x: Said, today: string, dayOf: (ms: number) => string): boolean => (x.a.state === "open" || x.a.state === "running" ? true
  : x.a.state === "declined" ? today < (x.idea.until ?? quietUntil(x.idea.kind, x.idea.why ?? "later", dayOf(x.a.at), x.idea.day)) : dayOf(x.a.at) >= today);
/** Everything one voice, or either, has in hand now. */
export const spokenFor = (all: readonly ChatMessage[], today: string, dayOf: (ms: number) => string, voice?: Voice): Set<string> =>
  new Set(suggested(all).filter((x) => (!voice || voiceOf(x.idea) === voice) && inHand(x, today, dayOf)).flatMap((x) => thingsOf(x.idea, x.a.about)));
/** Every finding that has ever stood on a card here, as it was then. It is put to him once: what he left stays in Needs You, and a change to the record is news. */
export const everRaised = (all: readonly ChatMessage[]): Set<string> => new Set(suggested(all).flatMap((x) => (x.idea.raised ?? []).map((r) => `${r.key} ${r.rev}`)));

/** Would this one be news to him? `all`: his conversations' lines; `stopped`: the kinds he turned off. */
export function mayOffer(idea: Idea, all: readonly ChatMessage[], stopped: readonly SuggestKind[], today: string, dayOf: (ms: number) => string): boolean {
  if (stopped.includes(idea.kind)) return false;
  const mine = suggested(all), same = mine.filter((x) => x.idea.key === idea.key).at(-1), team = voiceOf(idea) === "team";
  if (same) {
    if (team || same.a.state === "open" || same.a.state === "running") return false;
    if (same.a.state === "declined" && today < (same.idea.until ?? quietUntil(idea.kind, "later", dayOf(same.a.at), idea.day))) return false;
    // He took it up. If the same thing is still there on another day, it can be said again.
    if (same.a.state !== "declined" && dayOf(same.a.at) >= today) return false;
  }
  const other = spokenFor(all, today, dayOf, team ? "app" : "team");
  if (other.size && thingsOf(idea, idea.about).some((t) => other.has(t))) return false;
  // "Got It" under what an assistant flagged is hearing it, not waving it off.
  const kind = mine.filter((x) => x.idea.kind === idea.kind).slice(-TIRED), waved = (x: Said) => x.a.state === "declined" && !(team && x.idea.why === "fine");
  return !(kind.length === TIRED && kind.every(waved) && today < addDays(dayOf(kind.at(-1)!.a.at), TIRED_DAYS));
}

// ---- WHEN ----

const HOUR = 3_600_000;
export const IDEAS_A_DAY = 3;
/** Long enough after the last one, whoever it was from, and no more than three in a day from either voice. One he took up leaves less of a gap than one he waved off. */
export function ideaDue(all: readonly ChatMessage[], now: number, dayOf: (ms: number) => string, voice: Voice = "app"): boolean {
  const mine = suggested(all), last = mine.at(-1);
  if (mine.some((x) => x.a.state === "open" || x.a.state === "running")) return false;
  if (mine.filter((x) => voiceOf(x.idea) === voice && dayOf(Date.parse(x.m.data.ts)) === dayOf(now)).length >= IDEAS_A_DAY) return false;
  if (!last) return true;
  const heard = last.a.state !== "declined" || (voiceOf(last.idea) === "team" && last.idea.why === "fine");
  return now - last.a.at >= (heard ? (voice === "team" ? HOUR / 4 : HOUR) : last.idea.why === "ignored" ? 12 * HOUR : 4 * HOUR);
}
/** It stood this long and he never touched it. */
export const IGNORED_MS = 24 * HOUR;
