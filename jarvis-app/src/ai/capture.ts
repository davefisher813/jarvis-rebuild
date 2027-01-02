import { JARVIS_VOICE } from "./voice";
import { noDashes } from "./suggestions";
import type { AIContext } from "./context";
import type { AISystem } from "./systemPrompt";
import { contextToText } from "./context";
import type { Category } from "../categories/types";
import type { TasksService } from "../tasks/TasksService";
import type { ScheduleService } from "../schedule/ScheduleService";
import { newConnection, type NotesService } from "../notes/NotesService";
import { suggestCategory } from "../schedule/memory";
import { todayISO as isoOf } from "../schedule/calendar";
import { noDayIn } from "../paste/noDay";
import { readWhen } from "../paste/when";
import type { Recurrence, RepeatRule } from "../notes/types";
import type { LedgerService } from "../money/ledger/LedgerService";
import { fileManualBill, noteFor } from "../money/ledger/emailBill";
import { BILL_MONTHS, type BillRecurrence } from "../money/ledger/types";
import type { TrackerService } from "../money/TrackerService";
import { fileTrackerPayment } from "../money/paymentTx";

const RECURRENCES: Recurrence[] = ["daily", "weekly", "monthly", "weekdays"];

export interface CaptureResult {
  kind: "task" | "event" | "note";
  title: string;
  date?: string; // yyyy-mm-dd
  start?: string; // HH:MM 24h
  // A category NAME from the AI path, or a category ID from a learned rule
  // (smartPaste.ts categoryFromRule). applyCapture accepts either; see
  // SHELL-F-06 below.
  category?: string;
  notes?: string;
  // UP-CORE-01 (2026-09-05): the four shapes the deterministic layer can now
  // read and the AI fallback is allowed to fill in. Every one is a field
  // TasksService already takes; applyCapture passes them straight through.
  recurrence?: Recurrence;
  reminder?: { time: string; days?: number[]; repeat?: RepeatRule; startDate?: string; until?: string; /** Said with no time: it stands on his list until he gives it one. */ scheduleKind?: "timed" | "unscheduled" };
  // The model's own doubt (the speech box, 2026-10-31). Read by smartPaste to ask instead of guessing; never stored.
  confidence?: "high" | "low";
  alternative?: "task" | "event" | "note";
  bill?: { amount: number };
  // A payment already made, filed in Money's tracker as a transaction.
  expense?: { amountCents: number; merchant: string; category?: string; /** What it was for, when he said that as well as where. */ what?: string };
  personId?: string;
  projectId?: string;
  // The Logging Standard, rule 3 (2026-10-17): a length read from the words.
  // A task keeps it as its estimate; an event keeps it as its end. Filled by
  // the deterministic layer only (toCaptureResult); the model is not asked.
  estimateMin?: number;
  end?: string; // HH:MM 24h
  // What a repeat said beyond its word (26 December 2026): the weekdays it runs on, every so many of its own unit, which weekday of the month,
  // and the last day of it. An event's; a bill keeps the count alone, and twelve months of it are a year.
  days?: number[];
  interval?: number;
  nth?: number[];
  until?: string; // yyyy-mm-dd
  // Said of it to the chat's model (26 December 2026): where an event is, how long before it he wants to hear, and how much a task matters.
  place?: string;
  alertMin?: number;
  priority?: "high" | "low";
}

// Structured-output schema (item 12): sent with the capture call so the proxy
// forces a tool reply in exactly this shape. parseCapture stays as the belt to
// this suspender: it still validates and still applies noDashes.
export const CAPTURE_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["task", "event", "note"] },
    // ASK, DON'T GUESS (the speech box, 2026-10-31): the model says how sure it is, and its second choice, so a close call is
    // put to him as two buttons instead of being filed wrong in silence ("Dinner with Marco" landed as a Note).
    confidence: { type: "string", enum: ["high", "low"], description: "low when another kind is nearly as likely" },
    alternative: { type: "string", enum: ["task", "event", "note"], description: "the second most likely kind, only when confidence is low" },
    title: { type: "string" },
    date: { type: "string", description: "yyyy-mm-dd" },
    start: { type: "string", description: "HH:MM 24h" },
    category: { type: "string", description: "category NAME from the provided list" },
    notes: { type: "string" },
    // UP-CORE-01: the model may only fill these from words the person wrote.
    // The person and project links are NOT offered to it: those are ids, and
    // a model guessing at an id is the one failure mode this whole pipeline
    // is built to avoid. The deterministic layer matches them, or nobody does.
    recurrence: { type: "string", enum: ["daily", "weekly", "monthly", "weekdays"], description: "only when the text says it repeats" },
    reminder: {
      type: "object",
      description: "only when the text asks to be reminded at a clock time",
      properties: {
        time: { type: "string", description: "HH:MM 24h" },
        days: { type: "array", items: { type: "number" }, description: "weekdays 0=Sun..6=Sat; omit for every day" },
      },
      required: ["time"],
    },
    bill: {
      type: "object",
      description: "only when the text names a money amount still to pay",
      properties: { amount: { type: "number" } },
      required: ["amount"],
    },
    // A payment already made is never a bill (the live audit, 2026-10-19).
    expense: {
      type: "object",
      description: "only when the text says it was already paid or spent (past tense): the amount in dollars and who was paid",
      properties: { amount: { type: "number" }, merchant: { type: "string" } },
      required: ["amount", "merchant"],
    },
  },
  required: ["kind", "title"],
};

// System prompt: route a quick note to task/event/note, return ONLY JSON.
//
// UP-PLAT-02 (2026-09-06): split into the shared context and this feature's
// instructions so the proxy can cache the first half (ai/systemPrompt.ts).
// The context was already last in the old single string, so what reaches the
// model is unchanged apart from the "User context:" label moving above it.
export function captureSystemPrompt(ctx: AIContext, today: string): AISystem {
  const cats = ctx.categories.length ? ctx.categories.join(", ") : "none";
  return {
    context: contextToText(ctx),
    instructions: [
      JARVIS_VOICE,
      "Task: you are, a personal assistant that files quick notes.",
      "The user's context is above.",
      `Today is ${today} (ISO). Resolve relative dates ("tomorrow", "Friday") against it.`,
      "Decide if the input is a task, an event (has a time or specific day), or a note (a thought to keep).",
      "Set confidence to low, and name the alternative kind, when another kind is nearly as likely; the user is then asked to choose. Set it to high otherwise.",
      `Pick a category by NAME from this list when one clearly fits: ${cats}.`,
      // UP-CORE-01 (2026-09-05): the four extra shapes stay named in the
      // reply shape and stay fenced by the line under it. Splitting the
      // prompt for caching moved the context out; it did not narrow what
      // the model is allowed to fill in.
      'Reply with ONLY a JSON object, no prose, no code fences: {"kind":"task|event|note","title":string,"date":"yyyy-mm-dd"(optional),"start":"HH:MM"(optional, 24h),"category":string(optional),"notes":string(optional),"recurrence":"daily|weekly|monthly|weekdays"(optional),"reminder":{"time":"HH:MM","days":[0-6]}(optional),"bill":{"amount":number}(optional),"expense":{"amount":number,"merchant":string}(optional)}.',
      "Only fill recurrence, reminder, bill or expense from words the person actually wrote. Never invent a repeat, a time, or an amount.",
      'A bill is money still owed. If the text says it was already paid or spent ("paid", "spent", "already paid"), it is NOT a bill: fill expense with the amount and who was paid, and use kind "task".',
    ].join("\n"),
  };
}

export function parseCapture(raw: string): CaptureResult | null {
  const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    const o = JSON.parse(cleaned) as Partial<CaptureResult>;
    if (o && (o.kind === "task" || o.kind === "event" || o.kind === "note") && typeof o.title === "string" && o.title.trim()) {
      // Model-authored, human-read, persisted as a title: the noDashes
      // invariant in suggestions.ts applies. This parser skipped it until the
      // 2026-08-07 audit, so an em-dash title could land in the DB and every
      // list view with no way for the voice rules to stop it.
      const out = o as CaptureResult;
      out.title = noDashes(out.title);
      if (typeof out.notes === "string") out.notes = noDashes(out.notes);
      // UP-CORE-01 (2026-09-05): the same belt-and-suspenders the title gets.
      // A reply carrying a malformed reminder or a nonsense amount drops
      // that field rather than writing a reminder with no time or a bill for
      // NaN; the capture still lands, one fact lighter.
      if (out.recurrence && !RECURRENCES.includes(out.recurrence)) delete out.recurrence;
      if (out.reminder && !/^\d{2}:\d{2}$/.test(out.reminder.time ?? "")) delete out.reminder;
      if (out.reminder?.days && !out.reminder.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) delete out.reminder.days;
      if (out.bill && !(Number.isFinite(out.bill.amount) && out.bill.amount > 0)) delete out.bill;
      if (out.confidence !== "high" && out.confidence !== "low") delete out.confidence;
      if (out.alternative !== "task" && out.alternative !== "event" && out.alternative !== "note" || out.alternative === out.kind) delete out.alternative;
      // The model speaks dollars and a payee; the record is cents. A payment already made is never also a bill.
      const said = (o as { expense?: { amount?: number; merchant?: string } }).expense;
      delete out.expense;
      if (said && Number.isFinite(said.amount) && said.amount! > 0 && typeof said.merchant === "string" && said.merchant.trim()) {
        out.expense = { amountCents: Math.round(said.amount! * 100), merchant: noDashes(said.merchant.trim()) };
        out.kind = "task";
        delete out.bill;
      }
      return out;
    }
  } catch {
    /* not JSON */
  }
  return null;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

// PLUMB-F-06 (2026-09-05): the day-word test used to be
// /\b(today|tomorrow|mon|tue|wed|thu|fri|sat|sun)/ with no closing boundary,
// so "monthly", "money", "wedding" and "sunlight" all read as a weekday and a
// new user's first priority ("Finish the monthly report") landed as an event
// next Monday. One bounded pattern, used by the detector and the resolver
// alike, so the two cannot disagree about what counts as a day word.
const DAY_WORD = /\b(today|tomorrow|sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/;

// Offline fallback used when the AI layer is not configured (e.g. the in-memory
// demo). A light heuristic: a time or day word makes it an event, else a task.
export function localParse(text: string, today: string): CaptureResult {
  const t = text.trim();
  const lower = t.toLowerCase();
  const timeMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || lower.match(/\b(\d{1,2}):(\d{2})\b/);
  const hasDay = DAY_WORD.test(lower);
  // A day said some other way ("New Year's Day at 6pm", "January 5 at 3pm") was put on today. One with no date to it stays in his words.
  const day = hasDay ? null : readWhen(lower, today).day;
  if (timeMatch && !hasDay && (day?.past || (!day && noDayIn(lower, today)))) return { kind: "task", title: t };
  if (timeMatch || hasDay) {
    let start: string | undefined;
    if (timeMatch) {
      let h = parseInt(timeMatch[1] ?? "9", 10);
      const m = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const ap = timeMatch[3];
      if (ap === "pm" && h < 12) h += 12;
      if (ap === "am" && h === 12) h = 0;
      start = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
    return { kind: "event", title: t, date: day?.iso ?? dayToISO(lower, today), start: start ?? "09:00" };
  }
  return { kind: "task", title: t };
}

// The date is formatted from local getters (calendar.ts todayISO). It used to
// go through toISOString(), which reads the UTC day; in Berlin "Ship it
// today" came out as yesterday and the very first Today showed it Overdue.
function dayToISO(lower: string, today: string): string {
  const base = new Date(today + "T00:00:00");
  const word = DAY_WORD.exec(lower)?.[1];
  if (!word) return today;
  if (word === "tomorrow") { base.setDate(base.getDate() + 1); return isoOf(base); }
  if (word === "today") return today;
  const i = WEEKDAYS.findIndex((w) => w.startsWith(word.slice(0, 3)));
  const diff = (i - base.getDay() + 7) % 7 || 7;
  base.setDate(base.getDate() + diff);
  return isoOf(base);
}

interface ApplyServices {
  tasks: TasksService;
  schedule: ScheduleService;
  notes: NotesService;
  // Where a bill goes (ledger hard rule 1). Optional: without it the bill
  // lane is closed and says so; it is never made a task instead.
  ledger?: Pick<LedgerService, "addBill" | "removeBill">;
  // Where a payment already made goes: Money's tracker, as a transaction. The
  // same rule as the ledger: without it the lane is closed and says so.
  tracker?: Pick<TrackerService, "saveTx" | "load">;
}

/** A task's repeat word as a bill's. A bill is not daily and has no weekdays; one every five weeks or five months is no bill's repeat at all. */
export function billRecurrenceOf(r: Recurrence | undefined, every = 1): BillRecurrence | undefined {
  if (r === "weekly") return every === 1 ? r : undefined;
  return r === "monthly" ? (Object.keys(BILL_MONTHS) as (keyof typeof BILL_MONTHS)[]).find((k) => BILL_MONTHS[k] === every) : undefined;
}

/** The vendor a captured line names: its title without the leading verb. */
export function billVendorOf(title: string): string {
  const t = title.trim();
  const bare = t.replace(/^(pay|bill)\s+/i, "").trim();
  return bare || t;
}

export interface Applied {
  id: string | null;
  /** "bill" or "expense" when the line was filed in Money. */
  kind: CaptureResult["kind"] | "bill" | "expense";
  /** What to tell the person when nothing was made: already in Money, what is
   *  missing, or that Money is not available. */
  note?: string;
}

// The area a capture lands in: what was chosen, else what history teaches. Its own function so the chat's card can show the area
// before anything is saved (2026-12-22), and the save uses the very one that was shown.
export async function areaFor(r: CaptureResult, svc: Pick<ApplyServices, "schedule" | "tasks">, categories: Category[]): Promise<string | undefined> {
  // SHELL-F-06 (2026-09-05): the AI path fills `category` with a NAME (the
  // prompt asks for one), a learned rule fills it with an ID (rules key on
  // ids so a renamed area keeps its rule). This matched by name only, so a
  // rule announced itself, lit the receipt chip, and the stored task still
  // had no category. Either convention resolves here.
  const want = r.category?.toLowerCase();
  let catId = want
    ? categories.find((c) => c.id === r.category || c.data.name.toLowerCase() === want)?.id
    : undefined;
  // Memory layer (Session 3): when nothing chose a category, learn one from
  // history (exact-title match, then shared significant words across past
  // events and tasks). A default at creation, never a silent edit later.
  if (!catId && r.kind !== "note") {
    try {
      const [events, tasks] = await Promise.all([svc.schedule.listEvents(), svc.tasks.listTasks()]);
      const learned = suggestCategory(events, tasks.map((t) => ({ text: t.data.text, category: t.data.category })), r.title);
      if (learned && categories.some((c) => c.id === learned)) catId = learned;
    } catch {
      /* memory is best-effort; capture must never fail because of it */
    }
  }
  return catId;
}

export async function applyCapture(
  r: CaptureResult,
  svc: ApplyServices,
  categories: Category[],
  today: string,
  source?: import("../shared/provenance").Source,
  // Who or which project a bill is for, already resolved by the caller, so the
  // ledger bill's notes keep what the line named.
  who?: string,
  // Phase 0.5 (behind memory_v1, passed only by smartPaste): the person's name
  // for a note's person connection, and the line kept on a task's Notes.
  // Absent, every write below is exactly what it was.
  extra?: { personName?: string; taskNotes?: string; /** The same, on an event's own notes. */ eventNotes?: string },
  // The id the record is made under, when a card waiting for his answer already chose it: a second yes or a retry is the same record.
  given?: string,
): Promise<Applied> {
  // Handed on only when there is one, so every other caller's write is exactly the call it was.
  const as = given ? [given] as const : [];
  // A PAYMENT ALREADY MADE IS MONEY'S TOO: one transaction in the tracker, on
  // the day he named (today when none), under the category this merchant last
  // had and the first account, the same defaults the New Transaction sheet opens on.
  if (r.kind === "task" && r.expense) {
    if (!svc.tracker) return { id: null, kind: "expense", note: "Money Isn't Available Right Now" };
    const id = await fileTrackerPayment(svc.tracker, { merchant: r.expense.merchant, amountCents: r.expense.amountCents, date: r.date ?? today, ...(r.expense.category ? { category: r.expense.category } : {}), ...(r.expense.what ? { what: r.expense.what } : {}) }, ...as);
    return id ? { id, kind: "expense" } : { id: null, kind: "expense", note: "That Payment Could Not Be Saved" };
  }
  // A BILL IS MONEY'S, NEVER A TASK (ledger hard rule 1). A line that read as a
  // bill is filed in the ledger as typed or pasted: source manual, the due
  // date only when the person wrote one (rule 3), a repeat only when they
  // wrote that too. TasksService.createTask would refuse it anyway.
  if (r.kind === "task" && r.bill) {
    if (!svc.ledger) return { id: null, kind: "bill", note: "Money Isn't Available Right Now" };
    const notes = [r.notes?.trim(), who ? "For " + who : ""].filter(Boolean).join(". ");
    const filed = await fileManualBill(svc.ledger, {
      vendor: billVendorOf(r.title),
      amount: r.bill.amount,
      dueDate: r.date ?? null,
      notes: notes || null,
      recurrence: billRecurrenceOf(r.recurrence, r.interval) ?? null,
    }, ...as);
    if (filed.status === "added") return { id: filed.id, kind: "bill" };
    return { id: null, kind: "bill", note: noteFor(filed, svc.ledger).message };
  }
  const catId = await areaFor(r, svc, categories);
  let id: string | null = null;
  if (r.kind === "event") {
    // UP-CORE-01: a repeating event ("practice every Tuesday at 5") keeps its
    // repeat. EventRecurrence has no "weekdays", so that one stays a task's
    // word and is not translated into something the calendar would misread.
    const evRepeat = r.recurrence && r.recurrence !== "weekdays" ? r.recurrence : undefined;
    id = await svc.schedule.createEvent(r.title, {
      date: r.date ?? today, start: r.start ?? "09:00", category: catId, source, recurrence: evRepeat, ...(r.end ? { end: r.end } : {}),
      ...(evRepeat ? { ...(r.days ? { days: r.days } : {}), ...(r.interval ? { interval: r.interval } : {}), ...(r.nth ? { nth: r.nth } : {}), ...(r.until ? { until: r.until } : {}) } : {}),
      ...(r.place ? { location: r.place } : {}), ...(r.alertMin !== undefined ? { remindMin: r.alertMin } : {}), ...(r.personId ? { personId: r.personId } : {}), ...(extra?.eventNotes ? { notes: extra.eventNotes } : {}),
    }, ...as);
  } else if (r.kind === "note") {
    // UP-CORE-05 (2026-09-05): a captured note carries the same provenance
    // stamp a captured task and event have carried since item 8.
    const conns = r.personId && extra?.personName ? [newConnection("person", extra.personName, r.personId)] : [];
    id = await svc.notes.createNote(r.title, catId ?? "", conns, source, ...as);
    // A paste-born note keeps the copied text VERBATIM as its body (Smart
    // Paste law: copied text is never rewritten).
    if (id && r.notes) await svc.notes.addBlock(id, { type: "text", text: r.notes });
  } else {
    // UP-CORE-01 (2026-09-05): the reminder, the repeat, the money and the
    // links ride through to the fields TasksService has always had. A
    // reminder is a task wearing reminder facts (notes/types.ts), so this is
    // one call either way.
    id = await svc.tasks.createTask(r.title, {
      category: catId,
      due: r.date ?? null,
      source,
      ...(r.recurrence ? { recurrence: r.recurrence } : {}),
      ...(r.reminder ? { reminder: r.reminder } : {}),
      ...(r.priority ? { priority: r.priority } : {}),
      ...(r.personId ? { personId: r.personId } : {}),
      ...(r.projectId ? { projectId: r.projectId } : {}),
      ...(extra?.taskNotes ? { notes: extra.taskNotes } : {}),
      ...(r.estimateMin ? { estimateMin: r.estimateMin } : {}),
    }, ...as);
  }
  return { id, kind: r.kind };
}
