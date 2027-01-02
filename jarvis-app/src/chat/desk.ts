// WHAT A LINE IS READ AGAINST (26 December 2026). His records, each list read once for one line however many readers look at it, with the day and
// the clock fixed when he said it. A list that could not be read answers with nothing AND is named in `missed`, so an answer can say so: a failed
// read is never an empty list (10/10 item 17).
import type { TasksService } from "../tasks/TasksService";
import type { ScheduleService } from "../schedule/ScheduleService";
import type { NotesService } from "../notes/NotesService";
import type { PeopleService } from "../people/PeopleService";
import type { DecisionService } from "../decisions/DecisionService";
import type { ProjectsService } from "../projects/ProjectsService";
import type { GoalService } from "../life/GoalService";
import type { LedgerService } from "../money/ledger/LedgerService";
import type { TrackerService } from "../money/TrackerService";
import type { MoneyService } from "../money/MoneyService";
import type { Category } from "../categories/types";
import type { WaitingService } from "../substrate/waiting/WaitingService";
import type { StrandsService } from "../brain/strands/StrandsService";
import type { BrainMemoryService } from "../ai/brainMemoryService";
import { standing, type Kept } from "./memory";
import type { NoteData } from "../notes/types";
import { eventsForDate, todayISO } from "../schedule/calendar";
import { dedupeEvents } from "../schedule/eventTwins";
import { EMPTY_TRACKER } from "../money/tracker";
import { nowHHMM } from "../tasks/rightNow";
import type { Power } from "./power";
import type { TrashEntry } from "../data/trash";

export interface DeskServices {
  tasks: Pick<TasksService, "listTasks">; schedule: Pick<ScheduleService, "listEvents">; notes: Pick<NotesService, "listNotes">; people: Pick<PeopleService, "list">;
  areas: { list(): Promise<Category[]> };
  decisions?: Pick<DecisionService, "listAll"> | null; waiting?: Pick<WaitingService, "list"> | null; projects?: Pick<ProjectsService, "list"> | null; goals?: Pick<GoalService, "list"> | null;
  ledger?: Pick<LedgerService, "listBills"> | null; tracker?: Pick<TrackerService, "load"> | null; accounts?: Pick<MoneyService, "list"> | null;
  /** There is somewhere to log a number about his body. */
  metrics?: boolean;
  /** What he told it to know: about himself, and everything else (chat/memory.ts). */
  strands?: Pick<StrandsService, "list"> | null; memory?: Pick<BrainMemoryService, "list"> | null;
  /** What he deleted and can still take back (data/trash.ts). A note keeps its own deleted day and is read with the notes. */
  trash?: { list(): Promise<TrashEntry[]> } | null;
}
export type NoteRow = { id: string; serverTime?: number; data: NoteData };

export function makeDesk(s: DeskServices, o: { power: Power; ai: boolean; at?: Date }) {
  const at = o.at ?? new Date(), today = todayISO(at), missed = new Set<string>(), held = new Map<string, Promise<unknown>>();
  /** One read, kept for this line. `fresh` reads it again after something was written. */
  const once = <T>(name: string, read: () => Promise<T> | undefined | null, none: T) => (): Promise<T> => {
    const had = held.get(name) as Promise<T> | undefined;
    if (had) return had;
    const p = Promise.resolve().then(read).then((v) => v ?? none, () => { missed.add(name); return none; });
    held.set(name, p);
    return p;
  };
  const events = once("calendar", () => s.schedule.listEvents(), []);
  return {
    at, today, now: nowHHMM(at), power: o.power, ai: o.ai, missed,
    tasks: once("tasks", () => s.tasks.listTasks(), []),
    events,
    /** One day as he sees it: a twin an importer made is one event, as on the Schedule page. */
    eventsOn: async (day: string) => eventsForDate(dedupeEvents(await events()), day),
    notes: once("notes", async () => (await s.notes.listNotes()) as unknown as NoteRow[], []),
    /** The notes in Recently Deleted: a note is never in the Trash, it carries the day it was deleted (NotesService.trashNote). */
    goneNotes: once("goneNotes", async () => ((await s.notes.listNotes({ includeDeleted: true })) as unknown as NoteRow[]).filter((n) => !!n.data.deletedAt), []),
    people: once("contacts", () => s.people.list(), []),
    areas: once("areas", () => s.areas.list(), []),
    decisions: once("decisions", () => s.decisions?.listAll(), []),
    waiting: once("waiting", () => s.waiting?.list(), []),
    projects: once("projects", () => s.projects?.list(), []),
    goals: once("goals", () => s.goals?.list(), []),
    bills: once("bills", () => s.ledger?.listBills(), []),
    money: once("money", () => s.tracker?.load(), EMPTY_TRACKER),
    accounts: once("accounts", () => s.accounts?.list(), []),
    /** Newest first. Read only by a line that asks for something back, or names a thing that is nowhere else. */
    trash: once<TrashEntry[]>("trash", () => s.trash?.list(), []),
    /** One list of what he told it, wherever it is kept. What the app worked out for itself is not his word, and is not here. */
    facts: once<Kept[]>("facts", async () => {
      const [a, b] = await Promise.all([s.strands?.list() ?? [], s.memory?.list() ?? []]);
      return standing([...a.filter((x) => x.data.status === "active" && !x.data.derivation).map((x): Kept => ({ id: x.id, of: "strand", text: x.data.text, at: x.data.lastConfirmed || x.data.createdAt, ...(x.data.strength === "rule" ? { rule: true } : {}) })),
        ...b.filter((x) => x.data.category === "fact" && !x.data.supersededBy && x.data.status !== "archived").map((x): Kept => ({ id: x.id, of: "memory", text: x.data.text, at: x.data.date ?? x.updated_at }))], today);
    }, []),
    has: { decisions: !!s.decisions, waiting: !!s.waiting, projects: !!s.projects, goals: !!s.goals, ledger: !!s.ledger, tracker: !!s.tracker, accounts: !!s.accounts, metrics: !!s.metrics, facts: !!s.memory || !!s.strands },
    fresh: () => { held.clear(); },
  };
}
export type Desk = ReturnType<typeof makeDesk>;
/** Who each open record of his is with, by its id: who he is waiting on, who an event or a task is for. */
export async function whoOf(d: Desk): Promise<Map<string, string[]>> {
  const [waiting, events, tasks, people] = await Promise.all([d.waiting(), d.events(), d.tasks(), d.people()]), named = new Map(people.map((p) => [p.id, [p.data.name, ...(p.data.aliases ?? [])]]));
  const with_ = (id: string, who: readonly (string | undefined)[]): [string, string[]] => [id, who.filter((x): x is string => !!x)];
  return new Map([...waiting.map((w) => with_(w.id, [w.data.counterpartyDisplay])), ...[...events, ...tasks].flatMap((x) => { const n = named.get(String((x.data as { personId?: string }).personId ?? "")); return n ? [with_(x.id, n)] : []; })]);
}
/** The hour each event of his starts, by its id. All day has none. */
export async function startsOf(d: Desk): Promise<Map<string, string>> {
  return new Map((await d.events()).filter((x) => x.data.start && !(x.data.start === "00:00" && !x.data.end)).map((x) => [x.id, x.data.start]));
}
/** What his own things are called, to tell a word of his from somebody else's (tools/hisWords.ts). Names only: never a word of what is written in one, because a
 *  note, a mail or a calendar he follows can hold anybody's. A decision's words are its name. */
export async function namesOf(d: Desk): Promise<string[]> {
  const [tasks, events, people, waiting, projects, goals, bills, money, notes, decisions] = await Promise.all([d.tasks(), d.events(), d.people(), d.waiting(), d.projects(), d.goals(), d.bills(), d.money(), d.notes(), d.decisions()]);
  return [...new Set([
    ...tasks.map((x) => x.data.text), ...events.flatMap((x) => [x.data.title, x.data.location ?? ""]), ...people.flatMap((x) => [x.data.name, ...(x.data.aliases ?? [])]), ...waiting.flatMap((x) => [x.data.title, x.data.counterpartyDisplay ?? ""]),
    ...projects.map((x) => x.data.title), ...goals.map((x) => x.data.title), ...bills.map((x) => x.data.vendor), ...money.txs.map((x) => x.data.merchant), ...notes.map((x) => x.data.title), ...decisions.flatMap((x) => [x.data.decision, x.data.why ?? ""]),
  ])].filter(Boolean);
}
