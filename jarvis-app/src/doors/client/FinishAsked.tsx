import { createPortal } from "react-dom";
import { workoutTitle } from "../../shared/casing";
import type { WorkoutData } from "../../gym/types";
import { askedAgainstDone, type PlannedDay } from "../doorsModel";
import AskedVsDone from "../AskedVsDone";

// THE CLIENT'S DOOR, SCREEN 10: FINISH, ASKED AGAINST DONE (Dave's order, 2026-12-14: "the receipt: what was asked vs what was done").
// Preview. The live receipt (gym/ReceiptSheet.tsx) states what was done (minutes, exercises, pounds moved, PRs); it does not set the plan
// beside it, because Dave's own workouts often have no plan. A client's workout always has one, so this is the receipt's head with the plan's
// sets beside the log's, exercise by exercise. A skipped exercise says Skipped and nothing else: the receipt states, it does not judge.

export default function FinishAsked({ day, logged, onDone }: { day: PlannedDay; logged: WorkoutData; onDone: () => void }) {
  return createPortal(
    <div className="sheet-scrim" onClick={onDone}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">Workout Complete</div></div>
        <div className="pad-x sheet-form">
          <div className="p3-q">{workoutTitle(day.dayName)}</div>
        </div>
        <div className="grp"><div className="eyebrow">Asked Against Done</div></div>
        <div className="pad-x"><div className="card list-card-ruled">
          {askedAgainstDone(day, logged).map((r) => (
            <div className="row" key={r.name}><AskedVsDone row={r} /></div>
          ))}
        </div></div>
        <div className="pad-x sheet-actions">
          <button type="button" className="btn btn-primary btn-launch btn-block" onClick={onDone}>Done</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
