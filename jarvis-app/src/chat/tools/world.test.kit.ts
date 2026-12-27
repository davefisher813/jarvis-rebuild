// EVERYTHING HE HAS, ON THE REAL SERVICES, IN MEMORY: what the tests of the changes the chat can make stand on (everyChange.test.ts, everyTool.test.ts).
// Nothing is a stand-in but the store under it, so what a test says is stored is what the app would store.
import { InMemoryAdapter, Store } from "@core";
import { BrainMemoryService } from "../../ai/brainMemoryService";
import { StrandsService } from "../../brain/strands/StrandsService";
import { CategoriesService } from "../../categories/CategoriesService";
import { DecisionService } from "../../decisions/DecisionService";
import { GymService } from "../../gym/GymService";
import { MetricsService } from "../../gym/MetricsService";
import { GoalService } from "../../life/GoalService";
import { LedgerService } from "../../money/ledger/LedgerService";
import { MoneyService } from "../../money/MoneyService";
import { TrackerService } from "../../money/TrackerService";
import { NotesService } from "../../notes/NotesService";
import { PeopleService } from "../../people/PeopleService";
import { ProjectsService } from "../../projects/ProjectsService";
import { RoutineService } from "../../routine/RoutineService";
import { addDays, todayISO } from "../../schedule/calendar";
import { ScheduleService } from "../../schedule/ScheduleService";
import type { PasteDeps } from "../../paste/smartPaste";
import { WaitingService } from "../../substrate/waiting/WaitingService";
import { TasksService } from "../../tasks/TasksService";
import { makeDesk } from "../desk";
import { approveAndRun, runOwnWords } from "./approval";
import { alwaysAsks } from "../ownRule";
import { playUndo, readLineUndo } from "./jobUndo";
import { ProposalStore, withIds, type ProposalContent } from "./proposals";
import { makeWriteDeps } from "./writeDeps";

export const today = todayISO(), day = (n: number) => addDays(today, n), THIS_MONTH = today.slice(0, 7);

export function world() {
  const db = new InMemoryAdapter(), store = new Store(db), u = "u";
  const s = {
    tasks: new TasksService(store, u), decisions: new DecisionService(store, u), schedule: new ScheduleService(store, u), notes: new NotesService(store, u), people: new PeopleService(store, u),
    projects: new ProjectsService(store, u), goals: new GoalService(store, u), areas: new CategoriesService(store, u), ledger: new LedgerService(store, u), tracker: new TrackerService(store, u),
    accounts: new MoneyService(store, u), strands: new StrandsService(store, u), memory: new BrainMemoryService(store, u), metrics: new MetricsService(store, u), routine: new RoutineService(store, u),
    gym: new GymService(store, u), waiting: new WaitingService(store, u),
  };
  const deps = makeWriteDeps({ tasks: s.tasks, decisions: s.decisions, own: {
    schedule: s.schedule, today: todayISO, gym: () => s.gym, waiting: () => s.waiting,
    paste: async (): Promise<PasteDeps> => ({ ai: { available: false } as never, tasks: s.tasks, schedule: s.schedule, notes: s.notes, categories: await s.areas.list(), today: todayISO(), peopleSvc: s.people, decisions: s.decisions, strands: s.strands, ledger: s.ledger, tracker: s.tracker } as unknown as PasteDeps),
    kept: { notes: s.notes, projects: s.projects, goals: s.goals, people: s.people, areas: s.areas, accounts: s.accounts, ledger: s.ledger, tracker: s.tracker, strands: s.strands, memory: s.memory, metrics: s.metrics, routine: s.routine },
  } });
  /** Everything he has, as it is stored. */
  const all = async () => Object.fromEntries((await db.listForUser(u)).map((i) => [`${i.entityType} ${i.id}`, i.data as Record<string, unknown>]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)));
  /** His own words, or a card he approved: the same two doors the conversation has. Not said which, the one the rule sends it to. */
  const run = async (asked: ProposalContent, door: "words" | "card" = alwaysAsks(asked) ? "card" : "words") => {
    const c = withIds(asked, () => crypto.randomUUID());
    if (door === "words") return runOwnWords(c, deps, () => true);
    const cards = new ProposalStore(), p = await cards.open("own", c);
    return approveAndRun(cards, p.id, p.hash, deps);
  };
  /** Its Undo as the line in the conversation keeps it: made text, read back, and played. What was left alone, by name. */
  const undo = async (kept: unknown) => {
    const u2 = readLineUndo(JSON.stringify(kept));
    if (!u2) throw new Error("no Undo was kept");
    return (await playUndo(u2, deps)).left;
  };
  const desk = (at?: Date) => makeDesk({ ...s, metrics: true }, { power: { eventAdd: "free", eventMove: "free" }, ai: true, ...(at ? { at } : {}) });
  return { ...s, all, run, undo, deps, desk };
}
export type World = ReturnType<typeof world>;

export const task = async (w: World, text: string, opts: object = {}) => ({ id: (await w.tasks.createTask(text, opts))!, title: text });
export const event = async (w: World, title: string, opts: object = {}) => { const id = (await w.schedule.createEvent(title, { date: day(2), start: "17:00", end: "18:00", category: "", ...opts } as never))!; return { id, title, data: (await w.schedule.event(id))! }; };

/** What a change may leave behind and still be undone. The record of what was done to money and the older versions of a note are kept on purpose; a
 *  month with no limits on it and a routine at its defaults are what the app reads when there is none; and a number he can log again keeps what it is
 *  called and counted in, with nothing logged under it. */
const LEFT = ["versions", "history", "updatedAt", "clientId"];
export const settled = (all: Record<string, Record<string, unknown>>) => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(all)
  .filter(([k, d]) => !k.startsWith("metric_def") && !(k.startsWith("money_budget ") && !Object.keys(d.allocations as object).length) && !(k.startsWith("routine ") && !(d.protectedBlocks as unknown[]).length))
  .map(([k, d]) => [k, Object.fromEntries(Object.entries(d).filter(([f]) => !LEFT.includes(f) && !(f === "at" && k.startsWith("metric_log"))))])))) as Record<string, unknown>;
