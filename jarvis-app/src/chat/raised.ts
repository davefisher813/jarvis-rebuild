// WHAT HIS ASSISTANTS FLAG, PUT TO HIM WHERE HE IS (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule,
// reminders, and idle or due items, and surfaces what matters", "in the same conversation, under the same rules as the rest of your build (receipts, Undo, no dead
// ends)"). The reading is theirs (intake/build.ts); this is his half. What one of them raised used to be one line in Needs You that he could open or clear and
// do nothing else with. Here it is the card everything else in this conversation uses: who it is from, what it is, their reason as they wrote it, and the ways
// to settle it, each with its receipt and its Undo, or its own card where the thing is a delete or a message.
//
// WHAT IT SAYS IS WORKED OUT FROM HIS OWN RECORDS, NOW. An assistant raised a thing as it stood when it looked. By the time he sees it he may have ticked it,
// moved it or thrown it away, and then it is over: it leaves his list by itself and no card is made of it. So a card never says "late" about something he did an
// hour ago, whatever the assistant wrote. A list that could not be read says nothing, settles nothing and takes nothing away.
//
// NINE OLD REMINDERS ARE ONE CARD. What sits for one reason stands together, with one way to settle all of it. Two clashes are two problems and are two cards.
// Each finding is put to him once. What he leaves stays in Needs You, where everything flagged is one line; a change to the record is news, and is a new one.
//
// NEVER HERE: a question, an approval and trouble with a job have cards of their own (useTeam.ts, the Assistants page), and a record in a private area is not
// spoken of. Nothing an assistant wrote is an instruction, and nothing here is his yes: he taps.
//
// Pure but for the desk's own reads.
import { kindOfKey, type RaisedFinding } from "../intake/ownerSide";
import { standingOf, type OpenWork, type RaisedCause, type Standing } from "../intake/standing";
import type { WaitingItem } from "../substrate/waiting/types";
import type { Prompt } from "../email/followUp";
import type { ChatMessage } from "./ChatService";
import type { Desk } from "./desk";
import type { Ask, AskOption } from "./ask";
import type { RecordSet } from "./tools/edits";
import type { ProposalContent } from "./tools/proposals";
import { act, clashes, clock, dayWord, everRaised, moment, spokenFor, thingOf, waitingWays, type FlagRef, type Idea } from "./ideas";
import { taskFacts } from "./tools/changes";
import { fingerprint } from "../intake/mark";
import { describeRepeat, repeatRuleOf } from "../tasks/reminders";
import { addDays, daysBetween, isAllDay } from "../schedule/calendar";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";

const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** One that still stands. Two of his at once are the app's own card for that pair (ideas.ts), so what it says and the repair it offers are the same whoever
 *  found it. */
type Found = Standing & { clash?: Idea };

export interface RaisedLook {
  desk: Desk;
  /** What the mail says about the people he is waiting on (email/followUpRead.ts). */
  watch?: (list: readonly WaitingItem[]) => Promise<Record<string, Prompt>>;
  /** Asked only when a question, an approval or trouble was flagged. */
  work?: () => Promise<OpenWork>;
}
/** Every finding, by where it stands. Null: something it rests on could not be read, and then nothing is said and nothing is settled. */
async function standings(rows: readonly RaisedFinding[], { desk, work }: RaisedLook): Promise<{ stands: Found[]; over: FlagRef[] } | null> {
  const kinds = new Set(rows.map((f) => kindOfKey(f.key))), any = (...k: string[]) => k.some((x) => kinds.has(x));
  // His areas say what is private, so they are read before anything is looked at.
  await desk.areas();
  const tasks = any("task", "reminder") ? await desk.tasks() : null, events = any("event", "clash") ? await desk.events() : null, waiting = any("waiting") && desk.has.waiting ? await desk.waiting() : null;
  if (waiting) await desk.people();
  const found = any("clash") ? await clashes(desk) : [], open = work && any("question", "request", "flag") ? await work().catch(() => null) : null;
  if (["areas", "tasks", "calendar", "waiting", "contacts"].some((l) => desk.missed.has(l))) return null;
  const lists = { tasks, events, waiting, work: open, today: desk.today, now: desk.now, at: desk.at.getTime() }, stands: Found[] = [], over: FlagRef[] = [];
  for (const f of rows) {
    const is = standingOf(f, lists);
    if (is === "over") over.push({ key: f.key, rev: f.rev });
    if (typeof is === "string") continue;
    const clash = is.cause === "clash" ? found.find((i) => i.key.startsWith(`${f.key}:${is.on}:`)) : undefined;
    // One of the two is on already, or there is really no clash once the drive and the time zones are counted: nothing to put to him (ideas.ts).
    if (is.cause !== "clash" || clash) stands.push({ ...is, ...(clash ? { clash } : {}) });
  }
  return { stands, over };
}

// ---- THE CARD ----

/** What is one thing once there are two of it. */
const TOGETHER: ReadonlySet<RaisedCause> = new Set(["missed", "late", "due", "spent", "no_date", "no_time", "paused"]);
const RANK: Record<RaisedCause, number> = { clash: 0, event: 1, next: 2, missed: 2, late: 3, due: 4, old: 4, spent: 5, no_date: 6, no_time: 6, paused: 6 };
const groupOf = (s: Found) => (TOGETHER.has(s.cause) ? `${kindOfKey(s.f.key)}.${s.cause}` : s.f.key);
const NAMED = 5;
const and = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Later today, while there is a later: this evening, or in about an hour. Null: the day is as good as over. */
function laterToday(now: string): { to: string; label: string } | null {
  if (now < "18:00") return { to: "19:00", label: `Remind Me Tonight, ${clock("19:00")}` };
  const at = Math.ceil((mins(now) + 60) / 15) * 15;
  return at <= 23 * 60 ? { to: hhmm(at), label: `Remind Me at ${clock(hhmm(at))}` } : null;
}

/** Several are named in the order of their own days, the longest gone first. */
const inOrder = (of: readonly Found[]): Found[] => { const when = (s: Found) => s.on ?? s.task?.data.due ?? ""; return [...of].sort((x, y) => when(x).localeCompare(when(y))); };

/** One card for what stands together. `why`: a fact from his records, for when the assistant gave no reason; `facts` go under the name when it did. */
function face(of: readonly Found[], desk: Desk, people: Parameters<typeof waitingWays>[1], prompts: Record<string, Prompt> | null): { title: string; lines?: string[]; fact?: string; why: string; options: AskOption[]; about: Idea["about"]; refs: Idea["refs"]; day?: string } | null {
  const s = of[0]!, n = of.length, one = n === 1, today = desk.today;
  if (s.clash) { const { title, lines, why, options, about, refs, day } = s.clash; return { title, ...(lines ? { lines } : {}), fact: why, why, options, about, refs, ...(day ? { day } : {}) }; }
  if (s.waiting) {
    const ways = waitingWays(s.waiting, people), w = s.waiting.data, p = prompts?.[s.waiting.id];
    if (!ways) return null;
    const since = `Since ${shortDate(w.startedAt.slice(0, 10))}`;
    if (p?.kind === "review") return { title: lineCase(`${p.from} Replied About ${ways.thing}`), why: `Their Mail Came ${shortDate(p.at.slice(0, 10))}`, options: [{ ...ways.came, label: "Take It Off My List" }], about: ways.about, refs: ways.refs };
    // Where the answer would come by mail, "write to them again" is only offered when that mail was really looked at.
    return { title: lineCase(`Still Waiting on ${ways.name} for ${ways.thing}`), fact: since, why: since, options: w.threadId && p?.kind !== "follow_up" ? [ways.came] : [ways.write, ways.came], about: ways.about, refs: ways.refs };
  }
  if (s.event) {
    const e = s.event.data, on = s.on!, going = on === today && !isAllDay(e) && e.start <= desk.now, when = dayWord(on, today);
    return { title: lineCase(going ? `${e.title} Is On Now` : `${e.title} Is ${when}${isAllDay(e) ? "" : ` at ${clock(e.start)}`}`), why: "It Is on Your Calendar", day: on, about: { kind: "event", id: s.event.id }, refs: [{ kind: "event", id: s.event.id, label: e.title }],
      options: [{ key: "got", label: "Got It" }, { key: "day", label: `Show Me ${when}`, say: `what's on ${on === today ? "today" : "tomorrow"}`, pin: "" }] };
  }
  // ONE OF HIS TASKS OR REMINDERS, OR SEVERAL THAT SIT FOR THE SAME REASON.
  const rows = of.map((x) => x.task!), rings = s.f.key.startsWith("reminder:"), t = rows[0]!, name = titleCase(t.data.text), items = rows.map((x) => ({ id: x.id, title: x.data.text }));
  const set = (key: string, label: string, to: RecordSet) => act(key, label, { kind: "edit", of: "task", items, set: to, ...(rings ? { reminders: true as const } : {}) });
  const drop = (label: string) => act("drop", label, { kind: "delete_tasks", tasks: rows.map((x) => ({ id: x.id, was: taskFacts(x.data) })) } satisfies ProposalContent);
  const show = (say: string): AskOption => ({ key: "show", label: "Show Me Them", say, pin: "" });
  const it = one ? "It" : "Them", names = one ? undefined : [...rows.slice(0, NAMED).map((x) => titleCase(x.data.text)), ...(n > NAMED ? [`${n - NAMED} More`] : [])];
  const done = (label: string) => set("done", label, { act: "done" }), oldest = of.map((x) => x.on ?? x.task!.data.due ?? "").filter(Boolean).sort()[0];
  const kept = { ...(names ? { lines: names } : {}), about: { kind: rings ? "reminder" : "task", id: t.id }, refs: rows.map((x) => ({ kind: "task", id: x.id, label: x.data.text })) };
  switch (s.cause) {
    case "missed": { const later = laterToday(desk.now), was = `It Was for ${clock(s.on!)} Today`;
      return { ...kept, title: one ? `${name} Is Not Checked Off` : `You Have ${n} Reminders Not Checked Off`, ...(one ? { fact: was } : {}), why: one ? was : "Their Times Went By Today", options: [done(one ? "I Did It" : "I Did Them"), ...(later ? [set("later", later.label, { act: "snooze", to: later.to })] : [])] }; }
    case "next": return { ...kept, title: `${name} Is at ${clock(s.on!)} Today`, why: "It Has Not Gone Off Yet", options: [{ key: "got", label: "Got It" }, done("It\u2019s Done")] };
    // One of them: it was done, or it is still to do. A card has room for two taps; the third is there for his words, and "delete it" reaches it.
    case "spent": { const was = one ? "It Was Never Marked Done" : `The Oldest Was for ${weekdayShortDate(oldest!)}`;
      return { ...kept, title: one ? `${name} Was for ${weekdayShortDate(s.on!)}` : `You Have ${n} Old Reminders`, why: was, options: [done(`Mark ${it} Done`), ...(one ? [set("again", moment(desk).label, { act: "remind", time: moment(desk).time, date: moment(desk).date })] : []), drop(`Delete ${it}`)] }; }
    case "late": { const evening = desk.now >= "18:00", days = daysBetween(t.data.due!, today), was = one ? `It Was Due ${weekdayShortDate(t.data.due!)}` : `The Oldest Was Due ${weekdayShortDate(oldest!)}`;
      return { ...kept, title: one ? `${name} Is ${days} Day${days === 1 ? "" : "s"} Late` : `You Have ${n} Late Tasks`, ...(one ? { fact: was } : {}), why: was, options: [set("day", `Move ${it} to ${evening ? "Tomorrow" : "Today"}`, { act: "due", due: evening ? addDays(today, 1) : today }), done(one ? "It\u2019s Done" : "They\u2019re Done")] }; }
    case "due": return { ...kept, title: one ? `${name} Is Due Today` : `You Have ${n} Tasks Due Today`, why: one ? "It Is Still Open" : "They Are Still Open", options: [done(one ? "It\u2019s Done" : "They\u2019re Done"), set("day", `Move ${it} to Tomorrow`, { act: "due", due: addDays(today, 1) })] };
    case "no_date": { const m = moment(desk);
      return { ...kept, title: one ? `${name} Has No Day` : `You Have ${n} Tasks With No Day`, why: one ? "Nothing Will Bring It Up by Itself" : "Nothing Will Bring Them Up by Itself", options: [one ? set("set", m.label, { act: "remind", time: m.time, date: m.date }) : show("show me my tasks with no date"), drop(`Let ${it} Go`)] }; }
    case "no_time": { const m = moment(desk);
      return { ...kept, title: one ? `${name} Has No Time Set` : `You Have ${n} Reminders With No Time`, why: one ? "It Will Not Go Off Without One" : "They Will Not Go Off Without One", options: [one ? set("set", m.label, { act: "remind", time: m.time, date: m.date }) : show("show me my reminders with no time"), drop(`Delete ${it}`)] }; }
    case "paused": { const r = t.data.reminder!, was = one ? `${describeRepeat(repeatRuleOf(r))}${r.time ? `, ${clock(r.time)}` : ""}` : "They Will Not Go Off Until They Are Back On";
      return { ...kept, title: one ? `${name} Is Turned Off` : `You Have ${n} Reminders Turned Off`, ...(one ? { fact: was } : {}), why: was, options: [set("on", `Turn ${it} Back On`, { act: "pause", paused: false }), drop(`Delete ${it}`)] }; }
    default: return null;
  }
}

/** What they wrote, as they wrote it: one reason for all of it, or the first two that differ. */
function reasonOf(of: readonly Found[]): string {
  const said = [...new Set(of.map((s) => (s.f.reason ?? "").replace(/\s+/g, " ").trim().replace(/^["\u201c]+|["\u201d]+$/g, "")).filter(Boolean))];
  return said.slice(0, 2).join("\n");
}

function cardOf(group: readonly Found[], desk: Desk, people: Parameters<typeof waitingWays>[1], prompts: Record<string, Prompt> | null): Idea | null {
  const of = inOrder(group), f = face(of, desk, people, prompts), said = reasonOf(of), raised = of.map((s) => ({ key: s.f.key, rev: s.f.rev }));
  if (!f) return null;
  const { fact, why, lines, ...rest } = f, under = said && fact ? [...(lines ?? []), fact] : lines;
  return { kind: "raised", key: `raised:${fingerprint(raised)}`, rank: RANK[of[0]!.cause], raised, by: and([...new Set(of.map((s) => s.f.by))]), ...rest, ...(under?.length ? { lines: under } : {}), why: said || why, ...(said ? { quoted: true as const } : {}) };
}

export interface Raised {
  /** Worth putting to him, the one that bites first at the top. */
  ideas: Idea[];
  /** Over by his own records, or by his answer to its card: to be taken off the list in Needs You. */
  over: FlagRef[];
}

/** Everything his assistants have in front of him now. `all`: his conversations' lines, which hold every card there has been and what he said to it. */
export async function readRaised(rows: readonly RaisedFinding[], all: readonly ChatMessage[], look: RaisedLook, dayOf: (ms: number) => string): Promise<Raised | null> {
  const read = await standings(rows, look);
  if (!read) return null;
  const { desk } = look, put = everRaised(all), heard = settledIn(all), said = spokenFor(all, desk.today, dayOf, "app"), mark = (r: FlagRef) => `${r.key} ${r.rev}`;
  // Settled on its card and still on the list: the word for it did not get there, so it is sent again.
  const over = [...read.over, ...read.stands.map((s) => ({ key: s.f.key, rev: s.f.rev })).filter((r) => heard.has(mark(r)))];
  // Put to him already, in either voice: it waits in Needs You.
  const fresh = read.stands.filter((s) => { const r = { key: s.f.key, rev: s.f.rev }; return !put.has(mark(r)) && !said.has(thingOf(r)); });
  const groups = new Map<string, Found[]>();
  for (const s of fresh) groups.set(groupOf(s), [...(groups.get(groupOf(s)) ?? []), s]);
  const people = fresh.some((s) => s.waiting) ? await desk.people() : [], prompts = look.watch && fresh.some((s) => s.waiting) ? await look.watch(fresh.flatMap((s) => (s.waiting ? [s.waiting] : []))).catch(() => null) : null;
  return { over, ideas: [...groups.values()].flatMap((g) => cardOf(g, desk, people, prompts) ?? []).sort((x, y) => x.rank - y.rank || (x.day ?? "9999").localeCompare(y.day ?? "9999")) };
}

/** The findings whose card he has answered: said to be all right, or done. What he left for now is not one, and neither is a list he only asked to see. */
function settledIn(all: readonly ChatMessage[]): Set<string> {
  return new Set(all.flatMap((m) => {
    const a = m.data.provenance?.ask;
    if (!a?.idea?.raised) return [];
    const over = a.state === "declined" ? a.idea.why === "fine" : a.state === "done" && (!!a.undo || !!a.act || (a.about?.kind === "event" && !!a.answer));
    return over ? a.idea.raised.map((r) => `${r.key} ${r.rev}`) : [];
  }));
}

/** THE CARD THAT IS UP, AS ITS RECORDS STAND NOW: what is left of it, or null when all of it is settled. "unread": that is not known just now, and it stays as it is. */
export async function stillRaised(rows: readonly RaisedFinding[], shown: Ask, look: RaisedLook): Promise<Idea | null | "unread"> {
  const of = shown.idea?.raised ?? [], mine = rows.filter((f) => of.some((r) => r.key === f.key && r.rev === f.rev));
  if (!mine.length) return null;
  const read = await standings(mine, look);
  if (!read) return "unread";
  // Several that no longer sit for one reason: what most of them are is the card, and the others wait in Needs You.
  const groups = new Map<string, Found[]>();
  for (const s of read.stands) groups.set(groupOf(s), [...(groups.get(groupOf(s)) ?? []), s]);
  const most = [...groups.values()].sort((x, y) => y.length - x.length)[0];
  if (!most) return null;
  const people = await look.desk.people(), prompts = look.watch && most[0]!.waiting ? await look.watch([most[0]!.waiting]).catch(() => null) : null, card = cardOf(most, look.desk, people, prompts);
  return card && { ...card, key: shown.idea!.key };
}
