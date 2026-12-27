// Notes feature types. A note is stored as an engine item (entity_type "note");
// its content lives in the item's data. Tasks created from checklists are
// separate items (entity_type "task") linked one-way via fromNote.

export const ENTITY_NOTE = "note";
export const ENTITY_TASK = "task";

export type BlockType =
  | "heading"
  | "text"
  | "meta"
  | "bulleted_list"
  | "numbered_list"
  | "checklist"
  | "table"
  | "photo"
  | "file"
  // C-17 (Astra, 2026-09-12): a quote, a hairline, a callout.
  | "quote"
  | "divider"
  | "callout";

export interface ChecklistItem {
  text: string;
  done: boolean;
  taskId?: string; // set when this item has been promoted to a real task; keeps them in sync
}

// STEP (catalog: jarvis-lifetasks-final.html data model, FOCUS_PAGE
// COMPREHENSIVE_HANDOFF's hierarchy chain Category -> Goal -> Project ->
// Task -> Step). "A checklist line inside one task. No dates, no category,
// no independent existence." Deliberately narrower than ChecklistItem: a
// step never gets promoted to its own task, so it carries no taskId.
export interface TaskStep {
  text: string;
  done: boolean;
}

// WORKED ON IT (ADHD Reward Design Brief, 2026-10-04): partial progress that
// is recorded without being completion. A person who spent an hour on a big
// task and did not finish a step still did something, and the app says so in
// a line of its own. It never ticks a step, never ticks the task, and has no
// weight: nothing counts these up into a score.
export interface WorkedOn {
  /** ISO timestamp of when it was logged. */
  at: string;
  /** What the person said, if they said anything. Never required. */
  note?: string;
}

export interface Block {
  id: string;
  type: BlockType;
  text?: string;
  items?: ChecklistItem[] | string[];
  columns?: string[];
  rows?: string[][];
  name?: string;
  size?: string;
  // A photo or file block with real bytes (2026-09-02): where they live in
  // the user's private storage, and what they are. A block without a path
  // is the old placeholder and renders as its name alone.
  path?: string;
  mime?: string;
}

// (Audit 2026-08-10: the always-null `category` field was removed. Every
// caller passed null and the UI dropped it before render; old records that
// still carry it in JSONB are ignored harmlessly.)
export interface Connection {
  id: string;
  kind: string; // "category" | "event" | "task" | ...
  label: string;
  targetId?: string; // id of the linked entity (event/task), when applicable
}

export interface NoteData {
  title: string;
  category: string;
  blocks: Block[];
  // THE DOCUMENT (the writing system, 2026-09-14): the note as one
  // continuous ProseMirror tree, the truth when present. `blocks` is its
  // projection, written alongside it on every save (see docModel.ts), so
  // every existing reader of blocks and every older build keeps working.
  // A note without one is built from its blocks on open.
  doc?: import("@tiptap/core").JSONContent;
  // VERSION HISTORY (the writing system, wave 3b): the document as it was,
  // kept when a save lands more than ten minutes after the last version,
  // newest last, twenty at most. Restoring one keeps the current document
  // as a version first, so nothing is ever lost to a restore.
  versions?: NoteVersion[];
  // RECENTLY DELETED (wave 3b): a deleted note keeps its record with the
  // moment it was deleted; it leaves every list but Recently Deleted, comes
  // back whole on Restore, and is removed for good after thirty days or on
  // Delete Forever.
  deletedAt?: number | null;
  connections: Connection[];
  // UP-CORE-05 (2026-09-05): provenance on notes too. A note born from a
  // paste, a capture or a file said nothing about where it came from, while
  // the identical line has been under auto-created tasks since item 8.
  // Absent on hand-made notes, which is most of them.
  source?: import("../shared/provenance").Source;
  // C-18 (Astra, 2026-09-12): pinned notes lead the list under their own
  // head; archived notes leave every list except the Archived filter and
  // search; tags are the user's own words, each one a filter chip.
  pinned?: boolean;
  archived?: boolean;
  tags?: string[];
  // C-20: what JARVIS found in the note on its last pass, and which of it
  // he has already added or linked. Candidates only; nothing here is a
  // record until the tap that makes it one.
  found?: FoundCandidate[];
  // TEMPLATE PAGES (issue #115): a note with structure. Records with stable
  // ids, typed fields with labels he names, the originals it came from and
  // dated snapshots, all on this one item. A note without it is a document.
  page?: import("./pages/pageModel").PageData;
}

export interface NoteVersion { at: number; doc: import("@tiptap/core").JSONContent }

export interface FoundCandidate {
  kind: "task" | "decision" | "person" | "project";
  text: string;
  due?: string;
  targetId?: string;
  added?: boolean;
}

export type Recurrence = "daily" | "weekly" | "monthly" | "weekdays";

// Money v1 (2026-08-03): a bill is a task wearing money facts. Riding the task
// entity means bills surface on Today when due with zero extra plumbing, and
// needs no registry migration. Presence of `bill` is the ONE switch every
// carve-out checks: bills are excluded from Set Aside, First Step, and
// swipe-snooze (see lifecycle.ts and TasksPage), because behaviors that
// protect feelings on tasks hide rent on bills.
export interface BillInfo {
  amount: number;
  // Autopay means the app never claims "paid": it cannot know a payment
  // cleared. Copy is always "Set to autopay" / "Autopay scheduled".
  autopay?: boolean;
  // The pay link is First Step for money: "find the website" is where
  // initiation dies, so the bill stores it once.
  payUrl?: string;
}

// REMINDERS (Dave 2026-08-19: "taking meds should just be a set reminder").
//
// A reminder is a task wearing reminder facts, the same trick bills use, and
// for the same reason: riding the task entity needs no registry migration and
// inherits every sync path that already works. What makes it NOT a task is
// behavioural, and enforced everywhere `reminder` is checked: it never enters
// a task list, never counts toward the day's numbers, and is never "overdue".
// It pings, you tap it, it comes back tomorrow.
export interface ReminderInfo {
  // When it pings, "HH:MM".
  time: string;
  // Weekdays it runs on, 0=Sun..6=Sat. Absent means every day.
  days?: number[];
  // The last date it was ticked. Done-ness is DERIVED from this against
  // today, so a reminder resets itself at midnight with no write and no job.
  lastDone?: string;
  // Pushed later within today only. The date is stored alongside so a snooze
  // set last night cannot silently move this morning's ping.
  snoozedTo?: string;
  snoozeDate?: string;
  // D1 (2026-08-20): how many times this has actually been enacted, and the
  // day last counted so ticking twice cannot farm it. This is the honest
  // version of a streak: nothing ever resets, so a gap costs one day rather
  // than the whole run.
  doneCount?: number;
  lastCounted?: string;
  // WHAT HAPPENS WHEN IT IS MISSED (2026-08-21, Dave: "improve the reminder
  // widget, there should be more functionality"). "nag" asks once more a
  // quarter of an hour later; "let_go" stops for the day. Absent means nag,
  // which is what the strip already did, so every existing reminder keeps
  // behaving exactly as it does today.
  onMiss?: "nag" | "let_go";

  // THE REMINDERS REBUILD (2026-09-15, Dave's brief). Everything below is
  // additive: a reminder written before this carries none of it and reads
  // exactly as it did. See tasks/reminders.ts for how each is read.
  //
  // Timed or unscheduled, said explicitly rather than inferred from which
  // fields happen to be filled (the "selected time, No Date and Every Day at
  // once" bug). Absent means timed.
  scheduleKind?: "timed" | "unscheduled";
  // The day the schedule starts, ISO. Mirrors the task's own due when the
  // sheet writes both; the rules below anchor on it.
  startDate?: string;
  // The rhythm, richer than days[]: when present it wins over days, which is
  // kept written alongside for every older reader.
  repeat?: RepeatRule;
  // The last day it runs, inclusive ("twice a day for 10 days", 26 December 2026). Absent means it does not end.
  until?: string;
  // The record this reminder is about. One way: deleting the reminder never
  // touches the record.
  linkedItem?: LinkedItem;
  // Asking again after it fires. Absent means the old onMiss decides (nag is
  // one ask fifteen minutes on, let_go is none); null means none; a config
  // is explicit and capped.
  followUp?: FollowUpConfig | null;
  // An in-app prompt tied to what is on screen, never to another app.
  contextTrigger?: ContextTriggerConfig;
  // A paused series produces no occurrences and no alerts until resumed.
  paused?: boolean;
  // Occurrences skipped on purpose, by date; the series continues.
  skippedDates?: string[];
  // One occurrence moved to another time, by date; the series untouched.
  movedTimes?: Record<string, string>;
  // An occurrence moved onto a day the rule would not run (push E): that
  // day runs once, at movedTimes[day] or the reminder's time.
  extraDates?: string[];
  // "local" keeps the clock time through a timezone change; an IANA zone
  // pins the moment. Absent means local.
  tz?: string;
  // What actually happened, newest last, capped. Replaces "Done N times"
  // as the record; doneCount stays for the repetitions line.
  history?: ReminderEvent[];
}

export type RepeatRule =
  | { kind: "once" }
  | { kind: "daily" }
  | { kind: "weekdays"; days: number[] }
  | { kind: "weekly" }
  // Every `n` months (12 is every year), or on a weekday of the month: `nth` 1 to 4, -1 for the last, of `day` (26 December 2026).
  | { kind: "monthly"; n?: number; nth?: number[]; day?: number }
  | { kind: "everyNDays"; n: number }
  | { kind: "afterCompletion"; days: number };

export type LinkedType = "task" | "note" | "email" | "decision" | "event" | "healthItem" | "contact";
export interface LinkedItem { type: LinkedType; id: string; label?: string }

export interface FollowUpConfig {
  delayMinutes: number;
  maxCount: number;
  stopAt: string | null;
}

export interface ContextTriggerConfig {
  kind: "onOpenArea" | "afterCompleteTask";
  targetId: string | null;
  cooldownMinutes: number;
  lastShownAt: string | null;
}

export interface ReminderEvent {
  at: string;
  kind: "completed" | "notificationOpened" | "notificationDismissed" | "snoozed" | "skipped" | "rescheduled" | "edited" | "paused" | "resumed" | "keptSchedule";
  meta?: Record<string, unknown>;
}

export interface TaskData {
  text: string;
  // THE PRIMARY CATEGORY. Still a single string, still the one that owns the
  // dot, the colour, the work hours and the season pause, so all 192 places
  // that read it keep working untouched.
  category: string;
  // EXTRA CATEGORIES (2026-08-21, Dave: "make it so I can assign multiple
  // categories to tasks"). Tags, not co-primaries: a task appears on their
  // pages and in their filters, but exactly one category decides anything
  // that needs a single answer. That rule is what makes this additive rather
  // than a rewrite of the whole app.
  //
  // Storage note: the primary is NEVER duplicated in here. Reading code
  // should use categoriesOf(), which returns primary-first and de-duped, so
  // no caller has to remember the convention.
  extraCategories?: string[];
  done: boolean;
  fromNote?: string;
  // Provenance (addendum item 8): set on every AUTO-created task, absent on
  // hand-made ones. Lives in JSONB, no migration needed.
  source?: import("../shared/provenance").Source;
  // PICK 26 (2026-08-24): the email thread this task was born from. Stored so
  // the SECOND task off a thread can inherit what the first one was filed
  // under (see messages/threadTasks.ts), and so a task can find its way back
  // to the conversation that produced it. Optional and additive.
  fromThread?: string;
  // EVENTS ARE FIRST-CLASS (Dave, on the list since 2026-09-07: "events
  // aren't first-class entities"; built 2026-09-09). A task can belong to an
  // EVENT, the same way it can belong to a project: "print the roster" hangs
  // off Saturday's tournament and the tournament can say what has to happen
  // before it. Until this existed an event was the one thing in the app that
  // could be linked TO from a note and never own anything itself.
  // The id is the event's, not an occurrence's: a task belongs to the series
  // the way it belongs to a project, and the row reads the next occurrence.
  // Optional and additive, like projectId below.
  eventId?: string;
  projectId?: string; // the project this task belongs to (Session 6). Optional
  // field on the existing task entity, so no registry migration is needed.
  // THE GOAL IS A PICK (Dave's pass-off, 2026-09-26: the Goal row "has no
  // chevron and does nothing"). It used to be derived from the project
  // alone; a task can now be filed to a goal directly, the way a project
  // can. A project pick still fills it. Optional and additive, like the two
  // ids above; reach.ts reads it ahead of the project chain.
  goalId?: string;
  due?: string | null;
  /** E-31 (2026-09-12): the day the user named in their own reply when it
   *  could not be resolved to a date ("next week"). A proposal on the row,
   *  never a due date, and never present alongside one (law 6). */
  proposedDate?: string;
  recurrence?: Recurrence;
  // Lifecycle policy (ADHD strategy Phase 1). All optional and additive.
  slips?: number; // times the due date was pushed later
  asideFrom?: string | null; // previous due when Set Aside cleared it
  lastDone?: string; // recurring: last completion date (streaks; bills: paid receipt)
  runLen?: number; // recurring: current run length
  bestRun?: number; // recurring: best run ever (never shrinks)
  // BAN-1 (2026-09-05): the honest counterpart to the two fields above, the
  // same pair ReminderInfo has carried since D1. Nothing here ever resets, so
  // a gap costs one day rather than the whole run, and this is what area
  // pages render. runLen/bestRun stay because the Back On Track comeback
  // still reads them; they are simply no longer shown to anyone.
  doneCount?: number; // recurring: times actually enacted, one per day at most
  lastCounted?: string; // the day doneCount last moved, so a re-tick cannot farm it
  bill?: BillInfo; // Money v1: this task is a bill (see BillInfo)
  reminder?: ReminderInfo; // this task is a reminder (see ReminderInfo)
  // A1 (2026-08-20): the if-then plan. "If [cue], then I'll [≤5 words]."
  // Rides the task entity like bill and reminder do, so no registry
  // migration. Optional and additive: a task without one behaves exactly as
  // it always has.
  plan?: import("../tasks/ifThen").IfThen;
  // STEPS (2026-09-04, "isn't there supposed to be an option to assign
  // steps to a task?"): the checklist the catalog spec'd but never built.
  // Rides the task entity the same way; display-only rollup, never
  // auto-completes the task (TasksService.setSteps, TaskSheet's Steps group).
  steps?: TaskStep[];
  // Partial progress, newest last, capped. See WorkedOn.
  worked?: WorkedOn[];
  // THE TASK'S NOTES (the writing system, wave 3c): the longer text under a
  // task, as Markdown from the shared editor's compact level.
  notes?: string;
  // HOW LONG THIS ONE TAKES (UP-CORE-02, 2026-09-05). Minutes, his number,
  // for this task alone. Every place that sizes work (Gap Fill, Plan My Day,
  // the Day Loop draft, What Now, Just This One) asked the category median
  // and got the same answer for "call the dentist" as for "write the board
  // report". The task's own number wins over the category's wherever one is
  // set, and its absence leaves the learned median exactly as it was
  // (schedule/useTaskEstimate.ts). Optional and additive, no migration.
  estimateMin?: number;
  // HOW MUCH THIS ONE MATTERS (Dave, 2026-10-13: "weren't we supposed to be
  // able to mark if it was important or high priority"). Absent means Normal,
  // which is every task made before this field existed, so no migration and
  // no backfill. "high" floats to the top of its group and wears a flag;
  // "low" is stored so the choice sticks, and sorts exactly as Normal does.
  priority?: "high" | "low";
  // UP-CORE-05 (2026-09-05): WHO MOVED THIS, TODAY. Auto-Sweep pulls overdue
  // work to today and re-flow re-times slipped blocks, both silently, and a
  // task whose date jumped overnight with nothing saying why is the exact
  // "did I do that?" moment provenance exists to end. Written only by an
  // automated move (TasksService.setDue's movedBy), and cleared by the next
  // move he makes himself, because from then on the date is his.
  moved?: import("../shared/provenance").Source;
  // WHO THIS IS ABOUT (UP-CORE-17, 2026-09-05). "Call Marco about the
  // invoice" should open Marco's Call Prep card from the task, and Marco's
  // card should list the task without having to guess from spelling. A real
  // contact's id, chosen from a bounded chooser, never free text: a name
  // typed into a task is exactly the guessing this replaces.
  //
  // UP-MIND-10 (2026-09-05) fills the same field from the other direction:
  // when a task is born off a thread whose counterpart is in Contacts, the
  // sender's id is written at creation, because a link that was never
  // written cannot be recovered from a title later. One field, two writers.
  personId?: string;
  /** Who he owes this to, as he said it, when no saved contact was picked (10/10 item 12). A name, never an address. */
  owedTo?: string;
  // WHAT IS IN THE WAY (Start Now, 2026-09-16, Dave: "A blocked task may say
  // Unblock rather than pretend it is ready"). Written ONLY by Something's
  // in the Way on the start screen, in the user's own words, and cleared
  // only by the user. Nothing in the app infers it, so a task reading as
  // blocked always means a person said it was. Optional and additive, and
  // read through startAction.ts's blockerOf so a malformed value is simply
  // not a blocker.
  // fine:78 (Dave, 22 December 2026: "Show blocking task and shortcut"): the task it waits on, when what is in the way IS a task. `what`
  // keeps its words, so every older reader still says something true.
  blockedBy?: { what: string; since: string; taskId?: string };
}

export type TemplateKey =
  | "blank"
  | "meeting"
  | "todo"
  | "tracker"
  | "brief"
  | "journal";

// Mirrors the locked Templates screen.
// Templates create the structure their card promises (Dave 2026-08-19,
// "I meant all of these"): Meeting Notes really has agenda, decisions, and
// action items; Brief really has objective, key dates, tasks, notes. Dated
// pieces (meeting date line, journal's first entry) are added by
// applyTemplate, because a template literal can't know today.
export const TEMPLATES: Record<TemplateKey, Omit<Block, "id">[]> = {
  blank: [],
  meeting: [
    { type: "heading", text: "Agenda" },
    { type: "bulleted_list", items: [""] },
    { type: "heading", text: "Decisions" },
    { type: "text", text: "" },
    { type: "heading", text: "Action Items" },
    { type: "checklist", items: [""] },
  ],
  // ONE EMPTY ITEM, NEVER NONE (Alfred 2026-10-16: To-Do / Checklist opened blank). The document's task list needs at least
  // one item, so an empty checklist rendered as nothing; one empty item is a checklist with the cursor ready on its first line.
  todo: [{ type: "checklist", items: [""] }],
  tracker: [{ type: "table", columns: ["", ""], rows: [["", ""]] }],
  brief: [
    { type: "heading", text: "Objective" },
    { type: "text", text: "" },
    { type: "heading", text: "Key Dates" },
    { type: "bulleted_list", items: [""] },
    { type: "heading", text: "Tasks" },
    { type: "checklist", items: [""] },
    { type: "heading", text: "Notes" },
    { type: "text", text: "" },
  ],
  journal: [{ type: "heading", text: "Log" }],
};
