import { useEffect, useRef, useState, type ReactNode } from "react";
import PageHeader, { BarText } from "../../shared/PageHeader";
import SelectBar from "../../shared/SelectBar";
import { useSelection } from "../../shared/useSelection";
import { HeadAdd } from "../../shared/LifeHeader";
import SkeletonRows from "../../shared/SkeletonRows";
import LoadFailed from "../../shared/LoadFailed";
import RefreshLine from "../../shared/RefreshLine";
import { CoreDoor, CoreLine } from "../../core/CorePage";
import { lineMark } from "../../shared/lineIcons";
import { titleCase } from "../../shared/casing";
import { ENTITY_TASK } from "../../notes/types";
import type { WaitingItem } from "../../substrate/waiting/types";
import GymSwipeRow from "../../gym/GymSwipeRow";
import { TaskRow } from "./TasksPage";
import type { TaskItem } from "../TasksService";
import { allTasksLead, DONE_FIRST, openCount, type AllTasks } from "../allTasks";

// ALL TASKS (Dave, 28 December 2026: "And where is the full task list"; the same day: "Everything should be EASY for users."). One page
// that holds every task he has, drawn once, in one order: Overdue, Today, Later, No Date, Waiting, Done. No view is picked for him and no
// filter stands on when it opens, so what he sees is what there is, and each head carries its count from the same list it draws.
//
// The row is the app's own task row (the area pages', the old Tasks page's): its check, its kind, its words, its swipe and its menu, so a
// task behaves here as it does everywhere. What he is waiting on from somebody is a record of its own (Waiting On), and it stands in this
// list because "what is still open" is one question to a person: the line opens its own sheet, where it is marked handled or reopened.
// An empty group is not drawn (his rule of 23 December); the page's own Add and the first-run buttons are how the first one is made.
const REFRESH_TYPES = [ENTITY_TASK];

type RowProps = Parameters<typeof TaskRow>[0];
type Verb = (id: string) => void;
/** What a row can do, handed down from the flow that holds the services. Each is the row's own prop, so the two cannot drift. */
export interface AllTasksRows {
  onToggle: Verb; onOpen: Verb; onDelete: Verb; onSnooze: Verb; onStart?: Verb; onRename?: RowProps["onRename"]; onFirstStep?: Verb;
  startLabel?: RowProps["startLabel"];
  parentOf?: (t: TaskItem) => RowProps["parent"];
  burstSizeOf?: (t: TaskItem) => RowProps["burstSize"];
  openSourceFor?: RowProps["openSourceFor"];
  personFor?: (t: TaskItem) => RowProps["person"];
}

/** Several tasks at once (E18): each takes the picked ids and makes one change with one Undo. */
export interface AllTasksMany {
  onDelete: (ids: string[]) => void;
  onDone: (ids: string[]) => void;
  /** Where a selection can be moved: a day, then his projects. The value is handed back as it was given. */
  moves: { value: string; label: string }[];
  onMove: (ids: string[], value: string) => void;
}

export default function AllTasksPage({ groups, waiting, today, loading, loadFailed, onRetryLoad, onNew, onAddWaiting, onOpenWaiting, onHandleWaiting, onOpenPlace, rows, goTo, many, deleted }: {
  groups: AllTasks;
  /** What he is waiting on from somebody, still open, soonest follow-up first. */
  waiting: WaitingItem[];
  today: string;
  loading?: boolean; loadFailed?: boolean; onRetryLoad?: () => void;
  onNew: () => void;
  onAddWaiting: () => void;
  onOpenWaiting: (id: string) => void;
  /** A swipe right on a Waiting line, and its held menu: Mark Handled, as on the line's own sheet, with the caller's Undo. */
  onHandleWaiting?: (id: string) => void;
  rows: AllTasksRows;
  /** A door that asked for one group (the menu's Waiting On): the page opens with that head at the top, once. */
  goTo?: "waiting" | null;
  /** The two places a thing he is looking for here can be instead: a dated "remind me" is a reminder, and a deleted task waits in the Trash. */
  onOpenPlace?: (to: "reminders" | "trash") => void;
  many?: AllTasksMany;
  /** How many deleted tasks wait in the Trash. Null: it could not be counted, and the line stands without a number. */
  deleted?: number | null;
}) {
  const [allDone, setAllDone] = useState(false);
  const open = openCount(groups);
  const none = open === 0 && groups.done.length === 0 && waiting.length === 0;
  const done = allDone ? groups.done : groups.done.slice(0, DONE_FIRST);
  const owed = groups.waiting.length + waiting.length;
  // SELECT (E18, the easy-for-users list of 28 December 2026: "A visible word, not a long press"). The app's one select mode and its one
  // bar, over every task this page is drawing. A Waiting record is not a task and is not picked: its own sheet settles it.
  const shown = [...groups.overdue, ...groups.today, ...groups.later, ...groups.nodate, ...groups.email, ...groups.waiting, ...done];
  const sel = useSelection(shown.map((i) => i.id));
  const waitingHead = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (goTo !== "waiting" || loading) return;
    waitingHead.current?.scrollIntoView?.({ block: "start" });
  }, [goTo, loading]);
  const head = (title: string, count: number, action?: ReactNode, ref?: React.Ref<HTMLDivElement>) => (
    <div className="sh2 sh2-quiet" ref={ref}><span className="t">{title}</span><span className="n">{count}</span>{action}</div>
  );
  const list = (items: TaskItem[], muteToday = false) => (
    <div className="pad-x"><div className="card list-card-ruled">
      {items.map((it) => (
        <TaskRow key={it.id} item={it} today={today} muteToday={muteToday} selecting={sel.active} picked={sel.isSelected(it.id)} onPick={sel.toggle}
          onToggle={rows.onToggle} onOpen={rows.onOpen} onDelete={rows.onDelete} onSnooze={rows.onSnooze} onStart={rows.onStart} startLabel={rows.startLabel}
          onRename={rows.onRename} onFirstStep={rows.onFirstStep}
          parent={rows.parentOf?.(it) ?? null} burstSize={rows.burstSizeOf?.(it) ?? "small"} openSourceFor={rows.openSourceFor} person={rows.personFor?.(it) ?? null} />
      ))}
    </div></div>
  );
  const group = (title: string, items: TaskItem[], muteToday = false) => items.length > 0 && <>{head(title, items.length)}{list(items, muteToday)}</>;
  return (
    <div className="screen ruled">
      <PageHeader title="All Tasks" lead={loading || loadFailed ? "Every task you have, in one list." : allTasksLead(groups, waiting.length)}
        headActions={<HeadAdd label="New Task" onClick={onNew} />}
        actions={!many ? undefined : sel.active ? <BarText label="Done" strong onClick={sel.exit} /> : shown.length > 0 && !loading ? <BarText label="Select" onClick={() => sel.enter()} /> : undefined} />
      <RefreshLine types={REFRESH_TYPES} />
      {loadFailed && none ? <LoadFailed what="Your Tasks" onRetry={() => onRetryLoad?.()} />
        : loading ? <SkeletonRows />
        : none ? (
          <div className="empty-state empty-compact">
            <div className="empty-title">No Tasks Yet</div>
            <div className="empty-sub">Everything You Need to Do Will Be Listed Here</div>
            <button type="button" className="btn btn-primary" onClick={onNew}>Add a Task</button>
            <button type="button" className="btn btn-tertiary" onClick={onAddWaiting}>Track Something You’re Waiting On</button>
          </div>
        ) : (
          <>
            {group("Overdue", groups.overdue)}
            {group("Today", groups.today, true)}
            {group("Later", groups.later)}
            {group("No Date", groups.nodate)}
            {group("From Email", groups.email)}
            {/* WAITING IS DRAWN WHEN IT HOLDS SOMETHING, like every other group (the walk of 28 December 2026: a new account's first task
                brought up "Waiting · 0 · Add", an empty head on a page whose rule is that an empty group is not drawn). Its own Add still has
                to stand somewhere he can see it, because the page's Add makes a task: with nothing waiting it is a line at the page's foot,
                in the words the conversation uses, and the menu's Waiting On line lands on the answer and that same button. */}
            {owed > 0 && head("Waiting", owed, <button type="button" className="see-all pill-action" aria-label="Track Something You’re Waiting On" onClick={onAddWaiting}>Add</button>, waitingHead)}
            {owed === 0 && goTo === "waiting" && (
              <div className="empty-state empty-compact" ref={waitingHead}>
                <div className="empty-title">Nothing Owed to You</div>
                <div className="empty-sub">What You Are Waiting On From Somebody Is Listed Here</div>
                <button type="button" className="btn btn-secondary" onClick={onAddWaiting}>Track Something You’re Waiting On</button>
              </div>
            )}
            {groups.waiting.length > 0 && list(groups.waiting)}
            {waiting.length > 0 && (
              <div className="pad-x"><div className="core-lines">
                {/* A WAITING LINE SWIPES LIKE THE TASKS AROUND IT (Dave, 28 December 2026: "swipe actions ... On all items that make sense"): right is
                    its one finish, Handled, the same act as Mark Handled on the sheet its tap opens, with that act's Undo. No left: it has no delete. */}
                {waiting.map((w) => (
                  <GymSwipeRow key={w.id} name={titleCase(w.data.title)} enabled={!sel.active}
                    complete={onHandleWaiting ? { label: "Handled", run: () => onHandleWaiting(w.id) } : null}
                    menu={onHandleWaiting ? [{ label: "Open", onPick: () => onOpenWaiting(w.id) }, { label: "Mark Handled", onPick: () => onHandleWaiting(w.id) }] : []}>
                  <CoreLine mark={lineMark("clock")} title={titleCase(w.data.title)} onOpen={() => onOpenWaiting(w.id)}
                    {...(w.data.followUpOn && w.data.followUpOn <= today ? { tone: "due" as const } : {})}
                    facts={[w.data.counterpartyDisplay ? "From " + w.data.counterpartyDisplay : null, w.data.followUpOn ? (w.data.followUpOn <= today ? "Follow Up Now" : "Follow Up " + shortDay(w.data.followUpOn)) : null]} />
                  </GymSwipeRow>
                ))}
              </div></div>
            )}
            {groups.done.length > 0 && <>
              {head("Done", groups.done.length)}
              {list(done)}
              {!allDone && groups.done.length > DONE_FIRST && (
                <div className="pad-x conn-action"><button type="button" className="btn btn-tertiary btn-block" onClick={() => setAllDone(true)}>Show All {groups.done.length} Done Tasks</button></div>
              )}
            </>}
          </>
        )}
      {/* WHERE THE REST IS ("Everything should be EASY for users."): a task he cannot find here was either saved as a reminder or deleted.
          Reminders is drawn on an empty account too. Recently Deleted is the list's own last line (E1), drawn when the Trash holds a task of
          his, or when the Trash could not be counted: it opens the Trash on tasks. */}
      {!loading && !loadFailed && !sel.active && onOpenPlace && (
        <div className="core-tools core-tools-under">
          {owed === 0 && !none && goTo !== "waiting" && <CoreDoor mark={lineMark("clock")} onClick={onAddWaiting}>Track Something You’re Waiting On</CoreDoor>}
          <CoreDoor mark={lineMark("bell")} onClick={() => onOpenPlace("reminders")}>Reminders</CoreDoor>
          {deleted !== 0 && <CoreDoor mark={lineMark("trash")} onClick={() => onOpenPlace("trash")}>{deleted ? `${deleted} Recently Deleted` : "Recently Deleted"}</CoreDoor>}
        </div>
      )}
      {many && (
        <SelectBar sel={sel} noun="Task"
          onDelete={() => { many.onDelete(sel.selected); sel.exit(); }}
          extraLabel="Mark Done" onExtra={() => { many.onDone(sel.selected); sel.exit(); }}
          moves={many.moves} onMove={(ids, value) => { many.onMove(ids, value); sel.exit(); }} />
      )}
      <div className="screen-foot" />
    </div>
  );
}

/** "Jan 4": a date said short, on the phone's own calendar. */
function shortDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
