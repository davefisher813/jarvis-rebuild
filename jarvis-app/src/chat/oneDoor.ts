import type { TaskItem } from "../tasks/TasksService";
import { openTasks } from "../tasks/allTasks";
import { pickNext, reasonFor, rankOpen } from "../upnext/upnext";
import { totalHits, type SearchResults } from "../search/search";
import type { AnswerCard } from "./types";
import { lineCase, titleCase } from "../shared/casing";
import { shortDate, weekdayShortDate } from "../shared/dateFormat";
import { daysBetween } from "../schedule/calendar";
import type { Found as FoundAll } from "../search/find";
import type { Coverage } from "../search/coverage";

// THE ONE DOOR (the remodel, stage 1; Alfred's audit on Dave's order, 2026-12-19). The Focus sheet ("What should I do now") and
// the Search sheet fold into the talk bar: "Asking is searching now. The talk bar does it." Both are read here from the records,
// before any model, so the talk bar answers them with AI off, the same way the old sheets did.

/** `sub` is the exact line that put a thing in an answer, with the field it came from; `when` is its day. */
type Ref = { kind: string; id: string; label: string; area?: string; sub?: string; when?: string; as?: "reminder" };

/** "What should I do now", "what now", "what's next for me", "what should I work on". */
export function readWhatNow(raw: string): boolean {
  const q = raw.trim().toLowerCase().replace(/[?.!]+$/, "");
  return /^(what should i (do|work on|tackle)( now| next| first)?|what now|what do i do( now| next)?|what('| i)?s my next (task|thing)|what('| i)?s next for me)$/.test(q);
}

/** The next task, as the Focus sheet picked it (upnext.pickNext), with its one-line reason. */
export function whatNowAnswer(tasks: TaskItem[], today: string): { text: string; refs: Ref[] } {
  const t = pickNext(tasks, today);
  if (!t) return { text: "Nothing Open · You're Clear", refs: [] };
  return { text: `Do This Next · ${reasonFor(t, today, false)}`, refs: [{ kind: "task", id: t.id, label: t.data.text }] };
}

/** "Search X", "search for X", "look up X", "find my X", "where did I put X". The words searched, or null. A bare "Find the
 *  passport" stays a capture: it is how people write a task. */
export function readFind(raw: string): string | null {
  const t = raw.trim().replace(/[?.!]+$/, "");
  const m = t.match(/^(?:search(?: for)?|look up|find my|where did i (?:put|save|leave))\s+(?:my\s+|the\s+)?(.+)$/i);
  const q = m?.[1]?.trim();
  return q ? q : null;
}

/** How well a name answers the words searched: the name itself, its start, the start of a word in it, inside it, or only its details. */
function closeness(label: string, query: string): number {
  const l = label.trim().toLowerCase(), q = query.trim().toLowerCase();
  if (l === q) return 0;
  if (l.startsWith(q)) return 1;
  if (l.includes(" " + q)) return 2;
  return l.includes(q) ? 3 : 4;
}

/** What a search found, as a thread answer: the count, then every hit as a ref the thread can open. The group holding the best match
 *  leads (search-overflow C, "Open the best group first"; Dave, 22 December 2026), the most useful kind first where two are as close. */
export function findAnswer(r: SearchResults, query: string): { text: string; refs: Ref[] } {
  const n = totalHits(r);
  if (n === 0) return { text: lineCase(`Nothing matching "${query}"`), refs: [] };
  const ref = (kind: string, x: { id: string; area?: string }, label: string): Ref => ({ kind, id: x.id, label, ...(x.area ? { area: x.area } : {}) });
  const groups: Ref[][] = [
    r.tasks.map((x) => ref("task", x, x.text)),
    r.events.map((x) => ref("event", x, x.title)),
    r.people.map((x) => ref("person", x, x.name)),
    r.notes.map((x) => ref("note", x, x.title)),
    r.projects.map((x) => ref("project", x, x.title)),
    r.goals.map((x) => ref("goal", x, x.title)),
    r.decisions.map((x) => ref("decision", x, x.decision)),
    r.categories.map((x) => ref("category", x, x.name)),
    r.accounts.map((x) => ref("account", x, x.name)),
    r.files.map((x) => ref("file", x, x.name)),
    r.facts.map((x) => ref("fact", x, x.text)),
  ].filter((g) => g.length > 0).map((g) => [...g].sort((a, b) => closeness(a.label, query) - closeness(b.label, query)));
  groups.sort((a, b) => closeness(a[0]!.label, query) - closeness(b[0]!.label, query));
  return { text: n === 1 ? "1 Found" : `${n} Found`, refs: groups.flat() };
}

/** ONE SEARCH (10/10 item 17): the ranked answer. The group holding the best match leads, best first inside it; every hit carries the
 *  exact line that matched and its day; what the search could not cover is said beside the count, and in full when nothing was found.
 *  A name two contacts fit is asked about, and neither one's records are shown until he says which. */
export function foundAnswer(f: FoundAll, query: string, cover: Coverage = { always: [], onMiss: [] }): { text: string; refs: Ref[] } {
  if (f.ask) return { text: `${lineCase(`${f.ask.people.length} fit “${f.ask.said}”`)} · ${f.ask.people.map((p) => titleCase(p.name)).join(", ")} · Say Which`, refs: f.ask.people.map((p) => ({ kind: "person", id: p.id, label: p.name })) };
  if (f.hits.length === 0) return { text: [lineCase(`Nothing matching "${query}"`), ...cover.always, ...cover.onMiss].join(" · "), refs: [] };
  const order: string[] = [];
  for (const h of f.hits) if (!order.includes(h.kind)) order.push(h.kind);
  const refs = order.flatMap((k) => f.hits.filter((h) => h.kind === k)).map((h): Ref => {
    const day = h.on ?? h.date;
    // A deleted row can only be opened in Trash. Never give it a live record's action.
    return { kind: h.state === "deleted" ? "trash" : h.kind, id: h.id, label: h.label, ...(h.area ? { area: h.area } : {}),
      ...(h.line ? { sub: h.line } : {}), ...(day ? { when: shortDate(day) } : {}) };
  });
  return { text: [f.hits.length === 1 ? "1 Found" : `${f.hits.length} Found`, ...cover.always].join(" · "), refs };
}

/** An answer that lists its things: the thread draws it as groups with three links and the way to the full list, so nothing is cut. What he can say next may stand
 *  under its head ("Say “mark them done”"). */
export const LISTED = /^(?:(?:.{1,40} · )?\d+ (?:\w+ ){0,2}reminders?(?: .{1,60})?|\d+ (?:found|late|late or due today|due today|open|waiting|notes?|goals?|projects?)(?: · .+)?|(?:.{1,60} · )?.{1,60} flagged \d+ things?|.{1,60} needs? you for \d+ things?|.{1,60} ha(?:s|ve) \d+ jobs? in hand|\d+ things? (?:is|are) waiting for your ok|\w+ things? needs? you|nothing is late or due today)(?:\nSay .+)?$/i;
/** One whose order is the point: the most pressing first, whatever kind each is. */
export const IN_ORDER = / flagged \d+ things?\b|^\w+ things? needs? you\b| needs? you for \d+ things?\b| ha(?:s|ve) \d+ jobs? in hand\b|\bwaiting for your ok\b/i;

// THE TASK LISTS FOLD IN TOO (remodel stage 2b; Alfred's audit item 10: "anything else is a question for the talk bar"). The Tasks
// page's three filters a door on Today opened (due today, late, everything open) are asked here, and answered from the records with
// every task as a ref to open. Repeating and done tasks are counted the way the Tasks page counted them: by the task's own due.
export type TaskList = "due" | "late" | "open";

/** "What's due today", "what's late", "what's overdue", "what's open", "what's still open", "show my tasks". */
export function readTaskList(raw: string): TaskList | null {
  const q = raw.trim().toLowerCase().replace(/[?.!]+$/, "").replace(/’/g, "'");
  if (/^(what('| i)?s|what is) (due( today)?|on my plate today)$/.test(q)) return "due";
  if (/^(what('| i)?s|what is|what am i) (late|overdue|behind on)$/.test(q)) return "late";
  // The same three asked the other ways round ("What tasks are late?" went to the AI, 22 December 2026).
  const m = q.match(/^(?:(?:what|which)(?: of my)? tasks are|(?:do i have|have i got|are there|is there)(?: any(?:thing)?)?(?: tasks?)?|any(?:thing)?(?: tasks?)?|(?:show|list)(?: me)?(?: my| all my| all| the)?|what am i|what are(?: my)?|what tasks do i have|what do i have|what(?:'?s| is)(?: my)?)(?: still)? (late(?: on)?|overdue|past due|due today|due|for today|today|open|left(?: today| to do)?)(?: tasks?| things)?(?: today)?$/);
  if (m && (/task|due|late/.test(q) || m[1] === "open")) return /late|overdue|past/.test(m[1]!) ? "late" : /open|left/.test(m[1]!) ? "open" : "due";
  if (/^(what('| i)?s|what is) (still )?open$|^(show|list) (me )?(my|all my|all) tasks$|^what are my tasks$/.test(q)) return "open";
  return null;
}

export function taskListAnswer(list: TaskList, tasks: TaskItem[], today: string): { text: string; refs: Ref[] } {
  const open = tasks.filter((t) => !t.data.done);
  // HOW MANY ARE OPEN IS THE ALL TASKS PAGE'S NUMBER (tasks/allTasks.ts, openTasks; Dave's walk of 28 December 2026: this said 17 and the page said 14). His
  // reminders were counted in here, and the page has never called one a task. They are still said, as their own number, the way "how many tasks" says them.
  const rings = list === "open" ? open.filter((t) => !!t.data.reminder) : [];
  const pick = list === "late" ? open.filter((t) => !!t.data.due && t.data.due < today)
    : list === "due" ? open.filter((t) => !!t.data.due && t.data.due <= today)
    : openTasks(tasks, today);
  const word = list === "late" ? "late" : list === "due" ? "due today" : "open";
  if (pick.length === 0 && !rings.length) return { text: lineCase(`nothing ${word}`), refs: [] };
  const ranked = rankOpenFirst(pick, today);
  const when = (due: string | null | undefined) => (!due ? null : due < today ? `${daysBetween(due, today)} ${daysBetween(due, today) === 1 ? "Day" : "Days"} Late` : due === today ? "Due Today" : `Due ${weekdayShortDate(due)}`);
  const head = lineCase(pick.length ? `${pick.length} ${word}` : `nothing ${word}`) + (rings.length ? ` \u00b7 ${rings.length} ${rings.length === 1 ? "Reminder" : "Reminders"}` : "");
  return { text: head, refs: [...ranked.map((t): Ref => { const w = when(t.data.due); return { kind: "task", id: t.id, label: t.data.text, ...(t.data.category ? { area: t.data.category } : {}), ...(w ? { when: w } : {}) }; }),
    ...rings.map((t): Ref => ({ kind: "task", id: t.id, label: t.data.text, as: "reminder", ...(t.data.category ? { area: t.data.category } : {}) }))] };
}

function rankOpenFirst(tasks: TaskItem[], today: string): TaskItem[] {
  // Late first, then the order the Focus sheet would deal them; nothing is dropped.
  const r = rankOpen(tasks, today);
  const seen = new Set(r.map((t) => t.id));
  return [...r, ...tasks.filter((t) => !seen.has(t.id))];
}

/** "How are my goals", "where do my projects stand", "show my goals". */
export function readBigger(raw: string): "goals" | "projects" | null {
  const q = raw.trim().toLowerCase().replace(/[?.!]+$/, "").replace(/’/g, "'");
  const m = q.match(/^(?:how are|where (?:are|do)|show(?: me)?|list|what are) my (goals|projects)(?: going| doing| at| stand)?$/);
  return m ? (m[1] as "goals" | "projects") : null;
}

/** Each live goal or active project, opened from the thread (today/stackLife's rows, the same The Briefing draws). */
export function biggerAnswer(kind: "goals" | "projects", rows: { id: string; title: string; facts: string[] }[]): { text: string; refs: Ref[] } {
  const ref = kind === "goals" ? "goal" : "project";
  if (rows.length === 0) return { text: kind === "goals" ? "No Goals Yet" : "No Active Projects", refs: [] };
  return {
    text: lineCase(`${rows.length} ${rows.length === 1 ? ref : kind}`),
    refs: rows.map((r) => ({ kind: ref, id: r.id, label: r.title })),
  };
}

// WAITING FOLDS IN (remodel stage 3, Alfred's audit 2026-12-19, item 17). The Waiting list in Email is gone: a due follow-up is in
// Needs You, and the whole list is asked here. Open records only, the follow-up that is due or late first, then by its date.
type WaitingLike = { id: string; data: { title: string; status: string; followUpOn?: string } };

/** "What am I waiting on", "what am I waiting for", "who owes me", "show my waiting". */
export function readWaiting(raw: string): boolean {
  const q = raw.trim().toLowerCase().replace(/[?.!]+$/, "").replace(/’/g, "'");
  return /^((what|who|whom) am i (still )?waiting (on|for)|what('| i)?s outstanding|who owes me( anything)?|(show|list) (me )?(my )?waiting)$/.test(q);
}

export function waitingAnswer(items: readonly WaitingLike[]): { text: string; refs: Ref[] } {
  const open = items.filter((w) => w.data.status === "open");
  if (open.length === 0) return { text: "Nothing You're Waiting On", refs: [] };
  const key = (w: WaitingLike) => w.data.followUpOn ?? "9999-99-99";
  const sorted = [...open].sort((a, b) => key(a).localeCompare(key(b)) || a.id.localeCompare(b.id));
  return { text: lineCase(`${open.length} waiting`), refs: sorted.map((w) => ({ kind: "waiting", id: w.id, label: w.data.title })) };
}

// NOTES MOVE INTO THE BRAIN (remodel stage 4, Alfred's audit 2026-12-19, item 18: "Notes are memory. HAiGEN keeps them in the Brain
// and Dave asks the talk bar. Nothing is deleted; it moves."). The talk bar asks for them: every note, newest first, or the notes
// about something. Read before the general find, so "find my notes about X" answers notes, not every kind.
/** null: not a notes ask. "": the notes themselves. Otherwise the words they are about. */
export function readNotes(raw: string): string | null {
  const q = raw.trim().replace(/[?.!]+$/, "").replace(/’/g, "'");
  if (/^(?:show|open|list)?\s*(?:me\s+)?(?:all\s+)?(?:of\s+)?my notes$/i.test(q)) return "";
  const m = q.match(/^(?:(?:find|show|open|search)\s+(?:me\s+)?)?(?:my\s+|the\s+)?notes?\s+(?:about|on|for|from)\s+(.+)$/i)
    ?? q.match(/^what did i (?:write|note|jot)(?: down)? (?:about|on) (.+)$/i);
  const w = m?.[1]?.trim();
  return w ? w : null;
}

type NoteLike = { id: string; serverTime?: number; data: { title?: string } };

/** The notes, newest first (or the ones a search found), each a ref that opens it. */
export function notesAnswer(notes: readonly NoteLike[], about: string): { text: string; refs: Ref[] } {
  if (notes.length === 0) return { text: about ? lineCase(`No notes about "${about}"`) : "No Notes Yet", refs: [] };
  const sorted = about ? [...notes] : [...notes].sort((a, b) => (b.serverTime ?? 0) - (a.serverTime ?? 0));
  return {
    text: lineCase(`${notes.length} ${notes.length === 1 ? "note" : "notes"}`),
    refs: sorted.map((n) => ({ kind: "note", id: n.id, label: n.data.title?.trim() || "Untitled" })),
  };
}

// SCHEDULE AS A VIEW (remodel stage 5, audit item 15: "A view HAiGEN opens for him"). "Show my week", "open my calendar": the answer
// is the door to the view. What is on a day is answered by the deterministic answers (chat/answers.ts).
export function readOpenSchedule(raw: string): boolean {
  const q = raw.trim().toLowerCase().replace(/[?.!]+$/, "");
  return /^(?:show|open|pull up|see)\s+(?:me\s+)?(?:my\s+|the\s+)?(?:week|calendar|schedule|month)$/.test(q);
}
type EventLike = { id: string; data: { title: string; start: string; end?: string; category?: string; location?: string } };

/** "Show my week" (F5 A, Dave 2026-12-20: HAiGEN answers with a card, "and gives access to open the full thing"): today's events on one
 *  card, and the way to the whole Schedule beside its name. */
export function openScheduleAnswer(events: readonly EventLike[] = [], clock: (t: string) => string = (t) => t): { text: string; refs: Ref[]; card: AnswerCard } {
  const rows = [...events].sort((a, b) => a.data.start.localeCompare(b.data.start));
  return {
    text: rows.length === 0 ? "Nothing on today, then your week." : `${rows.length} ${rows.length === 1 ? "thing" : "things"} today, then your week.`,
    refs: [{ kind: "schedule", id: "week", label: "Your Week, Month and Day" }],
    card: {
      title: "Today",
      door: { kind: "schedule", id: "week", label: "Open Schedule" },
      rows: rows.slice(0, 6).map((e) => ({ kind: "event", id: e.id, label: e.data.title, when: clock(e.data.start), ...(e.data.category ? { area: e.data.category } : {}), ...(e.data.location ? { sub: e.data.location } : {}) })),
    },
  };
}

/** The page a records answer came from, when it named more than one of its things: the answer carries the way there (F5 A). */
export function placeOf(refs: readonly Ref[]): Ref | null {
  if (refs.length < 2 || refs.some((r) => r.kind !== refs[0]!.kind)) return null;
  const PLACE: Record<string, string> = { task: "All Tasks", event: "Schedule", note: "Notes", waiting: "All Tasks", thread: "Email", bill: "Finances", receipt: "Finances", file: "Finances", account: "Finances", person: "Contacts", decision: "Decisions" };
  const label = PLACE[refs[0]!.kind];
  return label ? { kind: "place", id: refs[0]!.kind, label } : null;
}
