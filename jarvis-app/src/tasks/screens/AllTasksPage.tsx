import { useEffect, useRef, useState, type ReactNode } from "react";
import PageHeader from "../../shared/PageHeader";
import { HeadAdd } from "../../shared/LifeHeader";
import SkeletonRows from "../../shared/SkeletonRows";
import LoadFailed from "../../shared/LoadFailed";
import RefreshLine from "../../shared/RefreshLine";
import { CoreDoor, CoreLine } from "../../core/CorePage";
import { lineMark } from "../../shared/lineIcons";
import { titleCase } from "../../shared/casing";
import { ENTITY_TASK } from "../../notes/types";
import type { WaitingItem } from "../../substrate/waiting/types";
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

export default function AllTasksPage({ groups, waiting, today, loading, loadFailed, onRetryLoad, onNew, onAddWaiting, onOpenWaiting, onOpenPlace, rows, goTo }: {
  groups: AllTasks;
  /** What he is waiting on from somebody, still open, soonest follow-up first. */
  waiting: WaitingItem[];
  today: string;
  loading?: boolean; loadFailed?: boolean; onRetryLoad?: () => void;
  onNew: () => void;
  onAddWaiting: () => void;
  onOpenWaiting: (id: string) => void;
  rows: AllTasksRows;
  /** A door that asked for one group (the menu's Waiting On): the page opens with that head at the top, once. */
  goTo?: "waiting" | null;
  /** The two places a thing he is looking for here can be instead: a dated "remind me" is a reminder, and a deleted task waits in the Trash. */
  onOpenPlace?: (to: "reminders" | "trash") => void;
}) {
  const [allDone, setAllDone] = useState(false);
  const open = openCount(groups);
  const none = open === 0 && groups.done.length === 0 && waiting.length === 0;
  const done = allDone ? groups.done : groups.done.slice(0, DONE_FIRST);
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
        <TaskRow key={it.id} item={it} today={today} muteToday={muteToday}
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
        headActions={<HeadAdd label="New Task" onClick={onNew} />} />
      <RefreshLine types={REFRESH_TYPES} />
      {loadFailed && none ? <LoadFailed what="Your Tasks" onRetry={() => onRetryLoad?.()} />
        : loading ? <SkeletonRows />
        : none ? (
          <div className="empty-state empty-compact">
            <div className="empty-title">No Tasks Yet</div>
            <div className="empty-sub">Everything You Need to Do Will Be Listed Here</div>
            <button type="button" className="btn btn-primary" onClick={onNew}>Add a Task</button>
            <button type="button" className="btn btn-tertiary" onClick={onAddWaiting}>Add Something You’re Waiting On</button>
          </div>
        ) : (
          <>
            {group("Overdue", groups.overdue)}
            {group("Today", groups.today, true)}
            {group("Later", groups.later)}
            {group("No Date", groups.nodate)}
            {group("From Email", groups.email)}
            {/* WAITING IS DRAWN EVEN WHEN IT HOLDS NOTHING, on a page that holds anything: it is the one group whose first record cannot be
                made by the page's Add (that makes a task), so its own Add has to stand somewhere he can see it. */}
            {head("Waiting", groups.waiting.length + waiting.length, <button type="button" className="see-all pill-action" aria-label="Add Something You’re Waiting On" onClick={onAddWaiting}>Add</button>, waitingHead)}
            {groups.waiting.length > 0 && list(groups.waiting)}
            {waiting.length > 0 && (
              <div className="pad-x"><div className="core-lines">
                {waiting.map((w) => (
                  <CoreLine key={w.id} mark={lineMark("clock")} title={titleCase(w.data.title)} onOpen={() => onOpenWaiting(w.id)}
                    {...(w.data.followUpOn && w.data.followUpOn <= today ? { tone: "due" as const } : {})}
                    facts={[w.data.counterpartyDisplay ? "From " + w.data.counterpartyDisplay : null, w.data.followUpOn ? (w.data.followUpOn <= today ? "Follow Up Now" : "Follow Up " + shortDay(w.data.followUpOn)) : null]} />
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
          Both pages were reached only from the menu or its search. Drawn on an empty account too. */}
      {!loading && !loadFailed && onOpenPlace && (
        <div className="core-tools core-tools-under">
          <CoreDoor mark={lineMark("bell")} onClick={() => onOpenPlace("reminders")}>Reminders</CoreDoor>
          <CoreDoor mark={lineMark("trash")} onClick={() => onOpenPlace("trash")}>Trash</CoreDoor>
        </div>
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
