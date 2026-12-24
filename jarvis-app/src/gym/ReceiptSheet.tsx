import { useEffect, useRef, useState } from "react";
import BackPill from "../shared/BackPill";
import { CoreSection, PageHero } from "../core/CorePage";
import { lineCase, liftTitle, workoutTitle } from "../shared/casing";
import MarkdownField from "../shared/MarkdownField";
import type { DraftStore } from "../shared/draftStore";
import type { Receipt } from "./prs";
import type { Workout, WorkoutExercise } from "./types";
import SetBySet from "./SetBySet";
import GymLine from "./GymLine";
import { doneCount } from "./history";

// THE FINISH, A PAGE OF ITS OWN (24 December 2026, the workout redesign, picture 18). It was a sheet that saved when he tapped beside it.
// Now it asks: the plan beside what he did, a filled cell where the two differ, and one button that saves. Keep Going is the way back and
// nothing is written until Save Workout, or one of the ways to keep it, is tapped.
//
// THE `done` BLIND SPOT (catalog §4.8): work with no number (mobility, cuff work) is named, each with a plain count from history. A count,
// never a streak, never red, never a target.
export default function ReceiptSheet({ dayName, receipt, workouts, exercises, onDone, onFinish, keep, onKeepTraining, onAchieveGoal, onRateSession, onLogSoreSpot, celebrations = true, noteDraft }: {
  dayName: string;
  receipt: Receipt;
  workouts: Workout[];
  /** Pick k, Set by Set: the session just finished, read back plan against
   *  what was logged. Absent, the section is not drawn. */
  exercises?: WorkoutExercise[];
  /** H-30 (Health Push B, 2026-09-12): Done commits the session, carrying
   *  the note if he wrote one. */
  onDone: (note?: string) => void;
  /** What Save Workout means. Absent means onDone. The gym hands in its own so a workout that keeps repeating can be offered as a program
   *  on the way out (gym/patterns.ts). */
  onFinish?: (note?: string) => void;
  /** KEEP THIS WORKOUT (Dave 2026-10-09, item 4: "connect the workout to a
   *  program OR save it as a new program. The program emerges from
   *  behavior"). Only for a workout that belongs to no program day. Each
   *  carries the note typed below, like every other way out of the receipt.
   *  Connect is absent when there is no program day to connect to. */
  keep?: { onConnect?: (note: string) => void; onSaveNew: (note: string) => void; onOneOff: (note: string) => void };
  /** H-30: the quiet way back into the session, before anything is saved. */
  onKeepTraining?: () => void;
  /** H-35 (Health Push C): with Celebrations off, no PR tile and no New Best. */
  celebrations?: boolean;
  /** Dave 2026-09-09: the close-out is his to make, so the goal-hit row ends
   *  in a button rather than the goal having already closed itself. */
  onAchieveGoal?: (id: string) => void;
  /** RATE IT WHERE IT HAPPENED (Dave 2026-09-10: "how hard it was, where it
   *  hurts, anything related to an actual workout should go where people are
   *  logging their workout data"). The moment after finishing is the moment a
   *  person actually knows the answer, so the receipt asks. Both close the
   *  receipt on the way, because each opens a full screen. */
  onRateSession?: () => void;
  onLogSoreSpot?: () => void;
  /** NOTHING TYPED IS LOST (Logging Standard rule 8, 2026-10-17): the note
   *  is written here on every keystroke and read back when the receipt
   *  opens again, so a kill between typing and Done loses no words. The gym
   *  hands in the session's own store (gym/sessionDrafts.ts) and clearLive
   *  spends it when the session is saved or let go. */
  noteDraft?: DraftStore;
}) {
  const [closed, setClosed] = useState<string[]>([]);
  const [note, setNoteState] = useState(() => noteDraft?.read() ?? "");
  const setNote = (v: string) => { setNoteState(v); noteDraft?.write(v); };
  // The page opens at its name, wherever the page before it was scrolled to.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = top.current?.closest(".app-scroll"); if (el) el.scrollTop = 0; }, []);
  const finish = onFinish ?? onDone;
  const work = (list: { warmup?: boolean; drop?: boolean; skipped?: boolean }[] | undefined) => (list ?? []).filter((x) => !x.warmup && !x.drop && !x.skipped).length;
  const did = (exercises ?? []).reduce((n, e) => n + (e.skipped ? 0 : work(e.sets)), 0);
  const asked = (exercises ?? []).reduce((n, e) => n + work(e.plan), 0);
  const plural = (n: number, one: string) => `${n} ${n === 1 ? one : one + "s"}`;
  const sets = did === 0 ? "" : asked > did ? `${did} of ${plural(asked, "set")}` : plural(did, "set");
  const lead = `You did ${sets || plural(receipt.exercises, "exercise")} in ${plural(receipt.minutes, "minute")}`
    + (receipt.volumeUnit ? ` and moved ${receipt.volume.toLocaleString()} ${receipt.volumeUnit}.` : ".") + (asked > 0 ? " Filled in means it changed." : "");
  const bests = celebrations ? receipt.prs : [];
  return (
    <div className="screen ruled health-ruled wo-screen wl-page gym-page gym-finish" ref={top}>
      <div className="nav-bar">
        {onKeepTraining && <BackPill label="Keep Going" onClick={onKeepTraining} />}
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title={`Finish ${workoutTitle(dayName)}?`} lead={lead} />
      <div className="wl-body">
        {exercises && exercises.length > 0 && (
          <div className="gym-beside">
            {asked > 0 && <div className="gym-beside-h" aria-hidden="true"><span>Plan</span><span>You Did</span></div>}
            <SetBySet exercises={exercises} inset={false} />
          </div>
        )}
        {bests.length > 0 && (
          <CoreSection title={bests.length === 1 ? "New Best" : "New Bests"}>
            {bests.map((p) => <GymLine key={p.name} icon="trend" title={liftTitle(p.name)} facts={[p.from ? `Up from ${lineCase(p.from)}` : "First Time"]} right={lineCase(p.text)} best />)}
          </CoreSection>
        )}
        {receipt.goalHits.length > 0 && (
          <CoreSection title="Goal Hit">
            {receipt.goalHits.map((g) => {
              // THE CLOSE-OUT IS HIS (Dave 2026-09-09): the line says he hit the number, and his tap closes it.
              const shut = closed.includes(g.id);
              const close = () => { setClosed((c) => [...c, g.id]); onAchieveGoal?.(g.id); };
              return <GymLine key={g.id} icon="goal" title={g.title} facts={[g.line]} right={shut ? "Done" : onAchieveGoal ? "Mark Done" : "Goal"} done={shut}
                {...(onAchieveGoal && !shut ? { onOpen: close, label: "Mark Done: " + g.title } : {})} />;
            })}
          </CoreSection>
        )}
        {receipt.doneNames.length > 0 && (
          <CoreSection title="Also Did">
            {receipt.doneNames.map((name) => {
              // The workout being finished is already in `workouts`, so this count is the true total, not one behind.
              const n = doneCount(workouts, name);
              return <GymLine key={name} icon="check" title={name} facts={[n > 1 ? lineCase(`Done ${n} times`) : "Done"]} />;
            })}
          </CoreSection>
        )}
        {keep && (
          <CoreSection title="Keep This Workout">
            {keep.onConnect && <GymLine icon="calendar" title="Connect to a Program" facts={["Add It to a Program Day"]} onOpen={() => keep.onConnect!(note)} />}
            <GymLine icon="layers" title="Save as a New Program" facts={["Make a Program from This Workout"]} onOpen={() => keep.onSaveNew(note)} />
            <GymLine icon="check" title="Keep as a One-Off" facts={["Save It Without a Program"]} onOpen={() => keep.onOneOff(note)} />
          </CoreSection>
        )}
        {(onRateSession || onLogSoreSpot) && (
          <CoreSection title="How It Went">
            {/* RATE IT WHERE IT HAPPENED (Dave 2026-09-10). Both save the workout on the way, because each opens a page of its own, so both carry
                the note typed below (2026-10-04). */}
            {onRateSession && <GymLine icon="gauge" title="Save and Rate It" facts={["1 to 10"]} onOpen={() => { onDone(note); onRateSession(); }} />}
            {onLogSoreSpot && <GymLine icon="warning" title="Save and Say What Hurts" onOpen={() => { onDone(note); onLogSoreSpot(); }} />}
          </CoreSection>
        )}
        <CoreSection title="Note">
          <MarkdownField value={note} docKey="receipt" level="quick" format="text" placeholder="Optional" ariaLabel="Workout note" onChange={setNote} />
        </CoreSection>
        <div className="gym-foot" />
      </div>
      <div className="logbar"><div className="wl-row"><button type="button" className="wl-btn go" onClick={() => finish(note)}>Save Workout</button></div></div>
    </div>
  );
}
