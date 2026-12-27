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
import type { Category } from "../categories/types";
import type { WaitingService } from "../substrate/waiting/WaitingService";
import type { NoteData } from "../notes/types";
import { eventsForDate, todayISO } from "../schedule/calendar";
import { dedupeEvents } from "../schedule/eventTwins";
import { EMPTY_TRACKER } from "../money/tracker";
import { nowHHMM } from "../tasks/rightNow";
import type { Power } from "./power";

export interface DeskServices {
  tasks: Pick<TasksService, "listTasks">; schedule: Pick<ScheduleService, "listEvents">; notes: Pick<NotesService, "listNotes">; people: Pick<PeopleService, "list">;
  areas: { list(): Promise<Category[]> };
  decisions?: Pick<DecisionService, "listAll"> | null; waiting?: Pick<WaitingService, "list"> | null; projects?: Pick<ProjectsService, "list"> | null; goals?: Pick<GoalService, "list"> | null;
  ledger?: Pick<LedgerService, "listBills"> | null; tracker?: Pick<TrackerService, "load"> | null;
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
    people: once("contacts", () => s.people.list(), []),
    areas: once("areas", () => s.areas.list(), []),
    decisions: once("decisions", () => s.decisions?.listAll(), []),
    waiting: once("waiting", () => s.waiting?.list(), []),
    projects: once("projects", () => s.projects?.list(), []),
    goals: once("goals", () => s.goals?.list(), []),
    bills: once("bills", () => s.ledger?.listBills(), []),
    money: once("money", () => s.tracker?.load(), EMPTY_TRACKER),
    has: { decisions: !!s.decisions, waiting: !!s.waiting, projects: !!s.projects, goals: !!s.goals, ledger: !!s.ledger, tracker: !!s.tracker },
    fresh: () => { held.clear(); },
  };
}
export type Desk = ReturnType<typeof makeDesk>;
