// WHAT THE MODEL ASKS TO HAVE MADE (Dave, 26 December 2026: "I don't want this to be a thing where every day or so I'm sending another
// screenshot like that to you of something the app can't do. Think about it all now give it all the ability to do everything now.").
//
// He told the live chat about a workout and a lesson and it answered that it had no way to add events, only tasks. Everything the app can keep
// for him is one of these now. Each reads the call against his records and hands back the exact change, in the very shapes the app's own readers
// make of his words (changes.ts), so an event the model asked for and an event the app read are the same card, the same receipt and the same Undo.
//
// Nothing here writes, and nothing here decides whether it asks: that is own.ts and ownRule.ts.
import type { PlannedSave } from "../../paste/smartPaste";
import type { CaptureResult } from "../../ai/capture";
import type { ReminderInfo } from "../../notes/types";
import { personReceipt, type PersonField } from "../../paste/personLine";
import { DEFAULT_BUDGET_CATEGORIES } from "../../money/ledger/types";
import { METRIC_PRESETS } from "../../gym/metrics";
import { addDays, eventsForDate } from "../../schedule/calendar";
import { titleCase } from "../../shared/casing";
import { namedBy } from "../matching";
import { whichAccount } from "../accountNamed";
import { alertFor } from "../alertFor";
import { askTime } from "../build";
import { meets, readFact } from "../memory";
import { ToolFailure } from "./dispatcher";
import type { Every } from "./otherChanges";
import type { Priority, ProposalContent } from "./proposals";
import type { WriteToolName } from "./registry";
import { reminderRule } from "../../paste/when";
import { above, againOf, areaNamed, called, centsOf, checkDay, checkPast, clean, cleanLines, cleanList, contact, dayOr, deskOf, idOf, startsOn, weekOf, type ProposeDeps, type Proposer } from "./proposeKit";

export type NewName = Exclude<WriteToolName, "update_task" | "capture_decision" | "update_event" | "add_to_note" | "update_record" | "delete_items">;

/** "Friday January 8": a day as his own line would say it. */
const longDay = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).replace(",", "");
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const dow = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay();
/** What adds up over a day; the rest is one number for the day, and a newer one takes its place. */
const ADDS_UP = new Set(["hydration", "protein", "caffeine"]);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The kinds of spending his budgets and his records name, and the ones every account starts with. */
export const kindsOf = (m: { budgets: readonly { data: { allocations: Record<string, number> } }[]; txs: readonly { data: { category: string } }[] }) => [...new Set([...m.budgets.flatMap((b) => Object.keys(b.data.allocations)), ...m.txs.map((x) => x.data.category), ...DEFAULT_BUDGET_CATEGORIES])];

type Named = Record<string, string>;
const save = (plan: PlannedSave[], names: Named = {}): ProposalContent => ({ kind: "save", plan, ...(Object.keys(names).length ? { names } : {}) });
const thing = (kind: PlannedSave["kind"], title: string, result: Omit<CaptureResult, "kind" | "title">, raw: string, details?: string): PlannedSave =>
  ({ kind, title, result: { kind: kind === "event" || kind === "note" ? kind : "task", title, ...result }, write: { raw, ...(details ? { details } : {}) } });

export function makeNew(deps: ProposeDeps): Record<NewName, Proposer> {
  const today = () => deps.today(), byRule = async (words: string) => await deps.filedBy?.(words) ?? null;
  /** The rule that filed it is named on it, so it is told the first time it is used (rules/types.ts). */
  const by = (r: { by: string } | null, p: PlannedSave): PlannedSave => (r ? { ...p, by: r.by } : p);

  const create_task: Proposer = async (input) => {
    const text = clean(input.text);
    if (!text) throw new ToolFailure("bad_input", "The task has no words.");
    const due = dayOr(input.due, today());
    const priority = input.priority === "high" || input.priority === "low" ? (input.priority as Priority) : undefined;
    let personId: string | undefined;
    let personName: string | undefined;
    if (input.person_ref !== undefined) {
      personId = idOf(input.person_ref, "person");
      const p = await deps.person(personId);
      if (!p) throw new ToolFailure("not_found", "That person is no longer in Contacts.");
      personName = p.name;
    }
    const note = cleanLines(input.note), repeat = input.repeat as CaptureResult["recurrence"] | undefined;
    // Where he put the last thing with that name in it is where this one goes (W8), whoever reads the line.
    const ruled = input.area === undefined ? await byRule(text) : null;
    if (input.area === undefined && !ruled && !note && !repeat) return { kind: "create_task", text, ...(due ? { due } : {}), ...(priority ? { priority } : {}), ...(personId ? { personId, personName } : {}) };
    // An area, a repeat or a note makes it more than a line for his inbox: it is saved the way a line that says all that is.
    const area = ruled ?? await areaNamed(input.area, deskOf(deps));
    return save([by(ruled, thing("task", text, { ...(due ? { date: due } : {}), ...(repeat ? { recurrence: repeat } : {}), ...(priority ? { priority } : {}), ...(personId ? { personId } : {}), ...(area ? { category: area.id } : {}) }, text, note))],
      { ...(area ? { [area.id]: area.name } : {}), ...(personId && personName ? { [personId]: personName } : {}) });
  };

  const create_reminder: Proposer = async (input) => {
    const text = clean(input.text), t = today(), on = dayOr(input.date, t), rule = againOf(input), until = dayOr(input.until, t);
    if (!text) throw new ToolFailure("bad_input", "The reminder has no words.");
    if (on && on < t) throw new ToolFailure("bad_input", `That day has gone, and today is ${t}.`);
    const time = (input.time as string | undefined) ?? deps.morning?.() ?? "08:00", now = deps.desk?.().now ?? "00:00";
    // Said for today at an hour that has gone, it could never go off.
    if (on === t && input.time !== undefined && time <= now && !rule) throw new ToolFailure("past_time", `It is ${now} already, so ${time} today has gone. Take the next time that fits what they said, or ask.`);
    const from = startsOn(rule, on ?? (time > now ? t : addDays(t, 1))), days = rule?.recurrence === "weekly" ? rule.days ?? [dow(from)] : undefined;
    if (until && until < from) throw new ToolFailure("bad_input", "The last day is before the first one.");
    // One that counts keeps the day it counts from; one on weekdays, or every day, only when they said when it starts or ends.
    const last = until && rule ? { until } : {}, starts = on || until ? { startDate: from } : {};
    const reminder: Pick<ReminderInfo, "days" | "repeat" | "startDate" | "until"> & { time: string } = !rule ? { time, repeat: { kind: "once" }, startDate: from }
      : rule.interval || rule.recurrence === "monthly" ? { time, repeat: reminderRule(rule), startDate: from, ...last }
        : days ? { time, days, ...starts, ...last }
          : { time, ...(on || until ? { repeat: { kind: "daily" as const } } : {}), ...starts, ...last };
    const who = input.person_ref === undefined ? null : await contact(input.person_ref, deskOf(deps)), ruled = await byRule(text);
    return save([by(ruled, thing("task", text, { reminder, ...(who ? { personId: who.id } : {}), ...(ruled ? { category: ruled.id } : {}) }, text))], { ...(who ? { [who.id]: who.data.name } : {}), ...(ruled ? { [ruled.id]: ruled.name } : {}) });
  };

  const create_event: Proposer = async (input) => {
    const title = clean(input.title), t = today(), desk = deskOf(deps), until = dayOr(input.until, t);
    if (!title) throw new ToolFailure("bad_input", "The event has no name.");
    let date = checkDay(String(input.date), t);
    const start = input.start as string | undefined, whole = input.all_day === true && !start;
    // A stay of several days is one day after another; so is anything with a last day and no repeat said.
    const rule = againOf(input) ?? (until && until > date ? { recurrence: "daily" as const } : undefined);
    date = startsOn(rule, date);
    if (until && until < date) throw new ToolFailure("bad_input", "The last day is before the first one.");
    const again = rule ? { recurrence: rule.recurrence, ...(rule.recurrence === "weekly" && (rule.days?.length ?? 0) > 0 ? { days: rule.days } : {}), ...(rule.interval ? { interval: rule.interval } : {}), ...(rule.nth ? { nth: rule.nth } : {}) } : {};
    // The calendar holds one day at a time, so an end past midnight is left off, as it is when the app reads his words itself.
    const given = input.end as string | undefined, end = whole ? undefined : given && start && minutes(given) > minutes(start) ? given : start === "00:00" ? "01:00" : undefined;
    const place = clean(input.location), note = cleanLines(input.note), who = input.person_ref === undefined ? null : await contact(input.person_ref, desk);
    // A day and no hour is not a reason to make one up, and it is never a reason to call it a task: the app asks for the hour, with the rest of it kept.
    if (!start && !whole) return { choose: { ...askTime(title, [date], await desk.events(), title, { ...again, ...(rule && until ? { until } : {}), ...(place ? { place } : {}), ...(who ? { personId: who.id } : {}) }, note || undefined), ...(rule || place || note || who ? {} : { fill: `${title} on ${longDay(date)} at ` }) } };
    const at = whole ? "00:00" : start!;
    const had = eventsForDate(await desk.events(), date).find((e) => e.data.start === at && same(e.data.title, title));
    if (had) throw new ToolFailure("already_there", `${had.data.title} is on their calendar at that time already. Nothing was added.`, [{ kind: "event", id: had.id, label: had.data.title }]);
    const mins = input.alert_minutes as number | undefined;
    // An event's own alert reaches back a day at most. Further back, or on something that lasts the whole day, it is a reminder beside it (alertFor.ts).
    const alert = mins === undefined ? null : alertFor({ id: "new", data: { title, date, start: at, category: "", ...(end ? { end } : {}), ...again } }, date, mins, { today: t, now: desk.now, morning: deps.morning?.() ?? "08:00" });
    if (alert && "past" in alert) throw new ToolFailure("past_alert", `${alert.past}, so that alert can never go off. Add the event without alert_minutes and say so, or ask when they want to hear.`);
    const ruled = await byRule(title), beside = alert && alert.change.kind !== "edit" ? alert.change : null, made = save([by(ruled, thing("event", title, {
      date, start: at, ...(end ? { end } : {}), ...again, ...(rule && until ? { until } : {}),
      ...(place ? { place } : {}), ...(alert && !beside ? { alertMin: mins } : {}), ...(who ? { personId: who.id } : {}), ...(ruled ? { category: ruled.id } : {}),
    }, title, note))], { ...(who ? { [who.id]: who.data.name } : {}), ...(ruled ? { [ruled.id]: ruled.name } : {}) });
    return beside ? [made, beside] : made;
  };

  const create_note: Proposer = async (input) => {
    const title = clean(input.title), text = cleanLines(input.text), items = cleanList(input.items), desk = deskOf(deps);
    if (!title) throw new ToolFailure("bad_input", "The note has no name.");
    const had = (await desk.notes()).find((n) => !n.data.deletedAt && same(n.data.title || "", title));
    if (had && items.length) throw new ToolFailure("already_there", `They have a note called ${had.data.title} already. Add to that one with add_to_note.`, [{ kind: "note", id: had.id, label: had.data.title }]);
    if (items.length) return { kind: "add_to_note", title, lines: [...(text ? [text] : []), ...items], make: true };
    const ruled = input.area === undefined ? await byRule(title) : null, area = ruled ?? await areaNamed(input.area, desk);
    return save([by(ruled, thing("note", title, { ...(text && !same(text, title) ? { notes: text } : {}), ...(area ? { category: area.id } : {}) }, text || title))], area ? { [area.id]: area.name } : {});
  };

  const remember: Proposer = async (input) => {
    const text = clean(input.text).replace(/\.+$/, ""), desk = deskOf(deps), kept = await desk.facts(), t = today();
    if (!text) throw new ToolFailure("bad_input", "There are no words to keep.");
    const f = readFact(text, t), met = f ? meets(f, kept, t) : { same: kept.find((k) => same(k.text, text)) };
    const known = met.same;
    if (known) throw new ToolFailure("already_there", `That is kept already, as: ${known.text}`, [{ kind: "fact", id: known.id, label: known.text }]);
    let was = "was" in met ? met.was : undefined;
    if (input.replaces_ref !== undefined) {
      was = kept.find((k) => k.id === idOf(input.replaces_ref, "fact"));
      if (!was) throw new ToolFailure("not_found", "What it takes the place of is not kept any more. Keep it as something new.");
    }
    const self = f?.self ?? (input.about_them === true || input.rule === true ? "values" as const : undefined);
    return { kind: "remember", text: text.charAt(0).toUpperCase() + text.slice(1), ...(self ? { self } : {}), ...(input.rule === true ? { rule: true as const } : {}), ...(was ? { was: { of: was.of, id: was.id, text: was.text } } : {}) };
  };

  const log_expense: Proposer = async (input) => {
    const merchant = titleCase(clean(input.merchant)), cents = above(centsOf(input.amount)), date = input.date === undefined ? today() : checkPast(String(input.date), today());
    if (!merchant) throw new ToolFailure("bad_input", "Say where it was, or what it was for.");
    // One of his own kinds of spending, or none: a new kind is never made out of a guess.
    const said = clean(input.category), what = titleCase(clean(input.what_for)), category = said ? kindsOf(await deskOf(deps).money()).find((k) => same(k, said)) : undefined;
    return save([thing("expense", merchant, { date, expense: { amountCents: input.came_in === true ? -cents : cents, merchant, ...(category ? { category } : {}), ...(what && !same(what, merchant) ? { what } : {}) } }, merchant)]);
  };

  const add_bill: Proposer = async (input) => {
    const vendor = titleCase(clean(input.vendor)).replace(/\s+Bill$/, ""), cents = above(centsOf(input.amount)), due = dayOr(input.due, today()), repeat = input.repeat as string | undefined, months = { every_2_months: 2, quarterly: 3, every_6_months: 6, yearly: 12 }[repeat ?? ""];
    if (!vendor) throw new ToolFailure("bad_input", "Say who the bill is paid to.");
    return save([thing("bill", vendor, { bill: { amount: cents / 100 }, ...(due ? { date: due } : {}), ...(repeat ? { recurrence: repeat === "weekly" ? "weekly" as const : "monthly" as const, ...(months ? { interval: months } : {}) } : {}) }, vendor)]);
  };

  const set_money: Proposer = async (input) => {
    const desk = deskOf(deps), name = clean(input.name), t = today();
    if (!name) throw new ToolFailure("bad_input", "Say which one.");
    if (input.what === "budget") {
      if (input.amount === undefined && input.no_limit !== true) throw new ToolFailure("bad_input", "Give the amount, or no_limit to take the limit off.");
      const known = kindsOf(await desk.money());
      const hit = known.find((k) => same(k, name)) ?? known.find((k) => namedBy(name, k)?.exact) ?? titleCase(name);
      return { kind: "set_budget", month: t.slice(0, 7), name: hit, cents: input.no_limit === true ? null : centsOf(input.amount) };
    }
    if (input.amount === undefined) throw new ToolFailure("bad_input", "Ask them how much. Never guess an amount.");
    if (input.what === "subscription") return { kind: "add_sub", name: titleCase(name), cents: above(centsOf(input.amount)), every: ({ weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" } as Record<string, Every>)[String(input.every ?? "monthly")]! };
    const cents = centsOf(input.amount), rows = await whichAccount(name, desk);
    if (rows.length === 1) return { kind: "set_balance", ...rows[0]!, cents, on: t };
    if (rows.length) throw new ToolFailure("which_one", `More than one account fits that: ${rows.map((r) => r.name).join(", ")}. Ask which with offer_choices.`);
    if (!desk.has.accounts) throw new ToolFailure("not_available", "There is nowhere to keep a balance here.");
    return { kind: "set_balance", where: "new", id: "", name: titleCase(name), cents, on: t };
  };

  const track_waiting: Proposer = async (input) => {
    const what = clean(input.what), said = clean(input.who), desk = deskOf(deps), due = dayOr(input.due, today());
    if (!what || !said) throw new ToolFailure("bad_input", "Say who it is and what is owed.");
    // A saved contact only when exactly one fits the name, as it is when the app reads his words itself.
    const fits = input.person_ref !== undefined ? [await contact(input.person_ref, desk)] : await called(said, desk), who = fits.length === 1 ? fits[0]! : null;
    return { kind: "track", side: input.side === "i_owe" ? "owe" : "owed", what, title: titleCase(what), who: who?.data.name ?? titleCase(said), ...(who ? { personId: who.id } : {}), ...(due ? { due } : {}), at: desk.at.toISOString() };
  };

  const save_contact: Proposer = async (input) => {
    const said = clean(input.name), desk = deskOf(deps), fits = await called(said, desk);
    if (!said) throw new ToolFailure("bad_input", "Say whose contact it is.");
    if (fits.length > 1) throw new ToolFailure("which_one", `More than one contact fits that: ${fits.slice(0, 4).map((p) => p.data.name).join(", ")}. Ask which with offer_choices, then give the whole name.`);
    const name = fits[0]?.data.name ?? titleCase(said), known = fits.length === 1;
    // A card keeps the day of the year (people/birthdays.ts), as it does when he types it.
    const birthday = input.birthday === undefined ? "" : spokenDay(String(input.birthday).slice(-5));
    const lines: [PersonField, string][] = [["phone", clean(input.phone)], ["email", clean(input.email)], ["birthday", birthday], ["relationship", clean(input.relationship)], ["note", clean(input.note)]];
    const told = lines.filter(([, v]) => v);
    if (!told.length && known) throw new ToolFailure("nothing_to_change", `${name} is in their contacts already, and nothing new was given.`, [{ kind: "person", id: fits[0]!.id, label: name }]);
    const all: [PersonField, string][] = told.length ? told : [["name", name]];
    return save(all.map(([field, value]): PlannedSave => ({ kind: "person", title: personReceipt({ name, field, value }), ...(known ? { known: true } : {}), write: { raw: `${name} ${value}`, person: { name, field, value } } })));
  };

  const draft_message: Proposer = async (input) => {
    const desk = deskOf(deps), to = clean(input.to), body = cleanLines(input.body), medium = input.medium === "email" ? "email" as const : "text" as const;
    if (!body) throw new ToolFailure("bad_input", "The message has no words.");
    const fits = input.person_ref !== undefined ? [await contact(input.person_ref, desk)] : await called(to, desk);
    if (fits.length > 1) throw new ToolFailure("which_one", `More than one contact fits that: ${fits.slice(0, 4).map((p) => p.data.name).join(", ")}. Ask which with offer_choices.`);
    const p = fits[0]?.data;
    return { kind: "draft_message", medium, personId: fits[0]?.id ?? "", name: p?.name ?? titleCase(to), email: p?.email ?? "", ...(p?.phone ? { phone: p.phone } : {}), subject: clean(input.subject) || body.split("\n")[0]!.replace(/[.!?]+$/, "").slice(0, 60), body };
  };

  const start_project: Proposer = async (input) => {
    const desk = deskOf(deps), title = titleCase(clean(input.title)), of = input.kind as "project" | "goal" | "area", tasks = cleanList(input.tasks);
    if (!title) throw new ToolFailure("bad_input", "It has no name.");
    const rows = of === "project" ? (await desk.projects()).filter((x) => x.data.status !== "done").map((x) => ({ id: x.id, title: x.data.title })) : of === "goal" ? (await desk.goals()).filter((x) => x.data.state !== "achieved").map((x) => ({ id: x.id, title: x.data.title })) : (await desk.areas()).map((x) => ({ id: x.id, title: x.data.name }));
    const had = rows.find((r) => same(r.title, title));
    if (had) throw new ToolFailure("already_there", `They have ${of === "area" ? "an" : "a"} ${of} called ${had.title} already.`, [{ kind: of === "area" ? "category" : of, id: had.id, label: had.title }]);
    const area = of === "area" ? null : await areaNamed(input.area, desk), due = of === "area" ? undefined : dayOr(input.due, today()), target = input.target_amount === undefined || of !== "goal" ? undefined : above(centsOf(input.target_amount)) / 100;
    if (tasks.length && of !== "project") throw new ToolFailure("bad_input", "Tasks go in a project. Start the project, or add them as tasks of their own.");
    return { kind: "create_record", of, title, ...(area ? { area: area.id, areaName: area.name } : {}), ...(due ? { due } : {}), ...(target ? { target } : {}), ...(tasks.length ? { tasks: tasks.map((x) => titleCase(x)) } : {}) };
  };

  const log_health: Proposer = async (input) => {
    const key = String(input.metric), value = input.value as number, on = input.date === undefined ? today() : checkPast(String(input.date), today());
    if (!deskOf(deps).has.metrics) throw new ToolFailure("not_available", "There is nowhere to log that here.");
    if (key === "custom") {
      const name = titleCase(clean(input.name));
      if (!name) throw new ToolFailure("bad_input", "Say what the number is of.");
      return { kind: "log_metric", key, name, value, unit: clean(input.unit), on, ...(input.add === true ? { add: true as const } : {}) };
    }
    const p = METRIC_PRESETS.find((x) => x.key === key);
    if (!p) throw new ToolFailure("bad_input", "That is not a number that can be logged.");
    if (p.type === "scale5" && (value < 1 || value > 5 || !Number.isInteger(value))) throw new ToolFailure("bad_input", `${p.name} is a whole number from 1 to 5.`);
    if (key === "sleep" && value > 24) throw new ToolFailure("bad_input", "Sleep is in hours.");
    if (value <= 0) throw new ToolFailure("bad_input", "The number has to be more than nothing.");
    return { kind: "log_metric", key, name: p.name, value, unit: p.type === "scale5" ? "of 5" : p.unit ?? "", on, ...(ADDS_UP.has(key) && input.add !== false ? { add: true as const } : {}) };
  };

  const keep_free: Proposer = async (input) => {
    const label = titleCase(clean(input.label)), startMin = minutes(String(input.start)), endMin = minutes(String(input.end));
    if (!label) throw new ToolFailure("bad_input", "Say what the time is for.");
    if (endMin <= startMin) throw new ToolFailure("bad_input", "It has to end after it starts, on the same day.");
    return { kind: "protect", label, startMin, endMin, days: weekOf(input.days) };
  };

  return { create_task, create_reminder, create_event, create_note, remember, log_expense, add_bill, set_money, track_waiting, save_contact, draft_message, start_project, log_health, keep_free };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "03-15" as a birthday is kept on a card: "March 15". */
function spokenDay(mmdd: string): string {
  const m = Number(mmdd.slice(0, 2)), d = Number(mmdd.slice(3));
  if (m < 1 || m > 12 || d < 1 || d > 31) throw new ToolFailure("bad_input", "That is not a real day of the year.");
  return `${MONTHS[m - 1]} ${d}`;
}
