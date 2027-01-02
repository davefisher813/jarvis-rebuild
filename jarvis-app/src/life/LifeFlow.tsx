import type { OneShot } from "../shell/intents";
import { useNamesPlace } from "../shell/whereOpen";
import type { LifeList } from "../shell/lastPlace";
import { useEffect, useState } from "react";
import TasksFlow from "../tasks/TasksFlow";
import BiggerPictureFlow from "../bigger/BiggerPictureFlow";
import AreasTab from "./tabs/AreasTab";
import CategoriesFlow from "../categories/CategoriesFlow";

// LIFE (ruled 2026-09-01; remodel stage 2b, 2026-12-19): the Life tab is Areas. The deep links a task, a project or a goal arrive
// by still name the lens they used to open, so the type stays.
export type LifeSegment = "areas" | "tasks" | "reminders" | "projects" | "goals";

export default function LifeFlow({
  list, listAt, waitingIntent, segment, segmentNav, taskOpenId, taskNonce, onTaskOpened, projectOpenId, projectNonce, onProjectOpened, goalOpenId, goalNonce, onGoalOpened, onOpenNote, onWhatNow, onOpenDecision, onGoEmail, onOpenEntity, onOpenCategory, startOpenId, startNonce, onStartConsumed, onOpenPlace,
}: {
  /** Start Now from Today: open this task's Start screen on arrival. */
  startOpenId?: string; startNonce?: number; onStartConsumed?: () => void;
  /** Push E: the Reminders segment's door to any linked record. */
  onOpenEntity?: (kind: string, id: string) => void;
  /** Areas tab: opens a category's own detail page (Brain's CategoryDetail,
   *  the same page BrainFlow already renders for a category deep link). */
  onOpenCategory?: (id: string) => void;
  segment?: LifeSegment;
  /** The whole list, opened from the sidebar (Dave, 22 December 2026: "every page and list and setting ... opens from there"). */
  list?: LifeList | null;
  /** The door to the Reminders page at the foot of All Tasks (the Trash opens inside the list's own flow). */
  listAt?: "waiting" | null;
  waitingIntent?: OneShot<string>;
  /** Bumped by the shell on every deep link, so a link to the lens already
   *  remembered still moves a page that has since changed lens. */
  segmentNav?: number;
  taskOpenId?: string;
  // SHELL-F-12 (2026-09-05): the nonce and the callback each lens flow needs
  // to consume its own one-shot. LifeFlow only forwards them.
  taskNonce?: number; onTaskOpened?: () => void;
  projectOpenId?: string; goalOpenId?: string;
  // LIFE-F-07 (2026-09-05): the shell's one-shot nonces, passed straight
  // through. A deep link to the lens you are already on has to look like a
  // change to the lens flow, or nothing happens (shell/intents.ts).
  projectNonce?: number; goalNonce?: number;
  // LIFE-F-08 (2026-09-05): each lens flow tells the shell its link is spent,
  // so a segment round trip is a round trip and not a replay.
  onProjectOpened?: () => void; onGoalOpened?: () => void;
  onOpenNote?: (id: string) => void;
  onWhatNow?: () => void;
  /** All Tasks' two doors at its foot: the Reminders page and the Trash. */
  onOpenPlace?: (to: "reminders") => void;
  onOpenDecision?: (id: string) => void;
  // EMAIL-F-19: a conversation filed under a project opens in the Email tab.
  onGoEmail?: (threadId: string) => void;
}) {
  // THE LIFE PAGES FOLD (remodel stage 2b, Alfred's audit 2026-12-19, items 6 to 10). Goals, Projects, Reminders and Tasks were five
  // lenses on one strip; their jobs are in the stack now (Needs You, The Briefing, While You Were Away) and in the talk bar, and an
  // area's own page holds its projects, goals and tasks with every Add. Life is Areas, rebuilt (item 6: "Areas become how HAiGEN
  // shows its work, not shelves he browses"). A link to one task, project or goal still opens it, over Areas: a task's sheet or
  // Start screen through the Tasks flow hosted with no list, a project or a goal page through the Bigger Picture flow hosted with
  // no list, and Back comes home to Areas. The reminders segment is gone; a reminder opens on Today, where its band lives.
  const [bigger, setBigger] = useState<{ lens: "projects" | "goals"; nav: number } | null>(
    // The same nav the effect below would set, so arriving with the link already in hand does not remount the host after the link is spent.
    segment === "projects" && projectOpenId ? { lens: "projects", nav: segmentNav ?? 0 } : segment === "goals" && goalOpenId ? { lens: "goals", nav: segmentNav ?? 0 } : null,
  );
  const [taskHost, setTaskHost] = useState(!!(taskOpenId || startOpenId));
  const [covered, setCovered] = useState(false);
  // AREAS LIVE ON LIFE (remodel stage 7, Alfred's audit item 19: "What survives moves to its real home"): the Settings row that
  // reordered and edited them is gone, and its page opens from the Areas head here.
  const [managing, setManaging] = useState(false);
  useNamesPlace(list === "tasks" && listAt === "waiting" ? "waiting" : list ?? bigger?.lens ?? null, 1);
  useEffect(() => {
    if (segment === "projects" && projectOpenId) setBigger({ lens: "projects", nav: segmentNav ?? 0 });
    else if (segment === "goals" && goalOpenId) setBigger({ lens: "goals", nav: segmentNav ?? 0 });
    if (taskOpenId || startOpenId) setTaskHost(true);
  }, [segment, segmentNav, projectOpenId, goalOpenId, taskOpenId, startOpenId]);
  // ALL TASKS (Dave, 28 December 2026: "And where is the full task list"): the flow that holds every task write, drawing its one whole list.
  if (list === "tasks") return (
    <TasksFlow all waitingIntent={waitingIntent} key={"all-tasks" + (segmentNav ?? 0)} goTo={listAt ?? null} openId={taskOpenId} openNonce={taskNonce} onOpenConsumed={onTaskOpened} startId={startOpenId} startNonce={startNonce}
      onStartConsumed={onStartConsumed} onOpenNote={onOpenNote} onGoEmail={onGoEmail} onOpenEntity={onOpenEntity} onWhatNow={onWhatNow}{...(onOpenPlace ? { onOpenPlace } : {})} />
  );
  if (list) return (
    <BiggerPictureFlow key={"list-" + list + (segmentNav ?? 0)} lens={list} title={list === "goals" ? "Goals" : "Projects"} onOpenNote={onOpenNote} onOpenDecision={onOpenDecision} onGoEmail={onGoEmail}
      // A project or a goal named while its list is up opens over the list (a return to its page, shell/lastPlace.ts): its back is the list.
      openId={list === "projects" ? projectOpenId : undefined} openNonce={projectNonce} onOpenConsumed={onProjectOpened}
      openGoalId={list === "goals" ? goalOpenId : undefined} goalNonce={goalNonce} onGoalConsumed={onGoalOpened} />
  );
  if (bigger) {
    return (
      <BiggerPictureFlow
        key={bigger.lens + bigger.nav}
        lens={bigger.lens}
        title="Life"
        openId={bigger.lens === "projects" ? projectOpenId : undefined}
        openNonce={projectNonce}
        onOpenConsumed={onProjectOpened}
        openGoalId={bigger.lens === "goals" ? goalOpenId : undefined}
        goalNonce={goalNonce}
        onGoalConsumed={onGoalOpened}
        onOpenNote={onOpenNote}
        onOpenDecision={onOpenDecision}
        onGoEmail={onGoEmail}
        onExit={() => setBigger(null)}
      />
    );
  }
  return (
    <>
      {!covered && !managing && <AreasTab onOpenCategory={onOpenCategory ?? (() => {})} onManage={() => setManaging(true)} onOpenTask={onOpenEntity ? (id) => onOpenEntity("task", id) : undefined} />}
      {!covered && managing && <CategoriesFlow onBack={() => setManaging(false)} />}
      {taskHost && (
        <TasksFlow host onCover={setCovered} title="Life" openId={taskOpenId} openNonce={taskNonce} onOpenConsumed={onTaskOpened} startId={startOpenId} startNonce={startNonce} onStartConsumed={onStartConsumed} onOpenNote={onOpenNote} onGoEmail={onGoEmail} onOpenEntity={onOpenEntity} onWhatNow={onWhatNow} />
      )}
    </>
  );
}
