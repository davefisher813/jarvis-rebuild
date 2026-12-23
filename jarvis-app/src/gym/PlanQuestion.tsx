import { useState } from "react";
import { FormSheet, Group, FieldRow, Note } from "../shared/FormSheet";
import { CoreSection, CoreLine } from "../core/CorePage";
import { kindMark } from "../shared/anatomy";
import { monthDay } from "../money/bills";
import { lineCase } from "../shared/casing";
import type { Suggestion } from "./progression";
import type { SetLog } from "./types";

// THE TWO THINGS THE ENGINE ASKS INSTEAD OF DOING (Dave's System Picks of 18
// December 2026, in the build by his ruling of 22 December).
//
//   stall B: "Show the two logs and three choices. Repeat, edit target or
//   review range. No preselected change. Skipped sessions never count." Drawn
//   as he asked, "separate full-width actions with no preselection".
//   block B: "mark the next as a proposed lighter session. Coach confirms. A
//   manual flag wins."
//
// Both sit under the Now card, so nothing above the fields moves, and neither
// fills a field until he taps.

const num = (s: string) => { const n = Number(s); return s.trim() !== "" && Number.isFinite(n) ? n : NaN; };

export function StallQuestion({ suggestion, unit, onAnswer }: {
  suggestion: Suggestion;
  unit?: string;
  /** The target he chose, inside the range he chose. */
  onAnswer: (to: SetLog, range: { low: number; high: number }) => void;
}) {
  const [sheet, setSheet] = useState<"target" | "range" | null>(null);
  const { stall, next, range } = suggestion;
  const [w, setW] = useState(next.w !== undefined ? String(next.w) : "");
  const [r, setR] = useState(String(next.r ?? range.low));
  const [low, setLow] = useState(String(range.low));
  const [high, setHigh] = useState(String(range.high));
  if (!stall) return null;
  const weighted = next.w !== undefined;
  const targetOk = (!weighted || num(w) > 0) && Number.isInteger(num(r)) && num(r) >= 1;
  const rangeOk = Number.isInteger(num(low)) && Number.isInteger(num(high)) && num(low) >= 1 && num(high) >= num(low);
  const cut = weighted ? `${stall.cut.w} ${unit ?? "lb"}` : `${stall.cut.r} ${stall.cut.r === 1 ? "rep" : "reps"}`;
  return (
    <CoreSection title="Two Workouts Under the Target">
      {stall.logs.map((l) => <CoreLine key={l.date} mark={kindMark("gym")} title={l.line} facts={[monthDay(l.date)]} />)}
      <div className="plan-ask">
        <button type="button" className="btn btn-secondary btn-block" onClick={() => onAnswer(next, range)}>Repeat</button>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setSheet("target")}>Edit Target</button>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setSheet("range")}>Review Rep Range</button>
      </div>
      {sheet === "target" && (
        <FormSheet title="Edit Target" onCancel={() => setSheet(null)} saveDisabled={!targetOk}
          onSave={() => {
            const reps = num(r);
            setSheet(null);
            // Reps outside the range are a new target, so the range goes with them.
            onAnswer(weighted ? { w: num(w), r: reps } : { r: reps }, { low: Math.min(range.low, reps), high: Math.max(range.high, reps) });
          }}>
          <Group>
            {weighted && <FieldRow label="Weight" value={w} onChange={setW} inputMode="decimal" ariaLabel="Target weight" enterKeyHint="next" />}
            <FieldRow label="Reps" value={r} onChange={setR} inputMode="numeric" ariaLabel="Target reps" enterKeyHint="done" />
          </Group>
          <Note>{lineCase(weighted ? `A ${Math.round(stall.cutShare * 100)}% cut is ${cut}` : `One rep fewer is ${cut}`)}</Note>
        </FormSheet>
      )}
      {sheet === "range" && (
        <FormSheet title="Review Rep Range" onCancel={() => setSheet(null)} saveDisabled={!rangeOk}
          onSave={() => { setSheet(null); onAnswer({ ...next, r: num(low) }, { low: num(low), high: num(high) }); }}>
          <Group>
            <FieldRow label="Lowest Reps" value={low} onChange={setLow} inputMode="numeric" ariaLabel="Lowest reps" enterKeyHint="next" />
            <FieldRow label="Highest Reps" value={high} onChange={setHigh} inputMode="numeric" ariaLabel="Highest reps" enterKeyHint="done" />
          </Group>
        </FormSheet>
      )}
    </CoreSection>
  );
}

export function LighterQuestion({ proposal, onAnswer }: {
  proposal: NonNullable<Suggestion["lighter"]>;
  onAnswer: (yes: boolean) => void;
}) {
  const s = proposal.suggestion;
  return (
    <CoreSection title="A Lighter Workout?">
      {/* The reason as the engine gives it: what asked for it, then what it would be. */}
      <CoreLine mark={kindMark("gym")} title={s.reason[2]} facts={[s.reason[1]]} />
      <div className="plan-ask">
        <button type="button" className="btn btn-secondary btn-block" onClick={() => onAnswer(true)}>Go Lighter</button>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => onAnswer(false)}>Train as Planned</button>
      </div>
    </CoreSection>
  );
}
