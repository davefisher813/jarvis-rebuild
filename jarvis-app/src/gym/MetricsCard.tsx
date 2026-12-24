import { KindGlyph } from "../shared/anatomy";
import { useState } from "react";
import { createPortal } from "react-dom";
import {
  METRIC_PRESETS, METRIC_TYPE_LABEL, activeMetrics, logOn, formatMetric,
  pulseState, pulsePresets,
  type MetricDef, type MetricLog, type MetricType, type MetricPreset,
} from "./metrics";
import Stepper from "../shared/Stepper";
import { lineCase } from "../shared/casing";
import { own } from "../shared/rowDoor";
import { shortDate } from "../shared/dateFormat";
import { PulseGlyph } from "../shared/glyphs";

const CHEV = <div className="chev" />;
const PULSE_ICO = <PulseGlyph />;

// HEALTH DATA, EVERYONE'S CALL -- D10-B. One tap on the strip logs today;
// the sheet behind "Add a Metric" is also where hide lives (HIDE, NEVER
// DELETE): a preset's switch and a custom metric's switch are the SAME
// control, on the same row shape, because turning one off is never a
// different action from turning the other off.

// GYM-F-28 (2026-09-05): the MetricsCard strip itself is gone. Nothing ever
// imported it: brain/HealthBody.tsx draws its own metrics strip, and
// CategoryDetail mounts only the two sheets below. The file keeps its name
// because the sheets are what everybody imports from it.

/** One metric, one day, one control shaped for its type: a stepper for a
 *  number or minutes, five chips for a 1-5 scale, a switch for yes/no --
 *  never a bare number pad guessing what the type means. */
export function MetricLogSheet({ def, date, initial, goalLine, onSetGoal, onSave, onDelete, onCancel }: {
  def: MetricDef; date: string; initial?: MetricLog;
  /** THE GOAL OPTION, WHERE THE DATA IS (Dave 2026-09-12, from the Health
   *  category page: "wherever you can enter data would be a better idea...
   *  when you enter your weight there's an option"). Present only for a
   *  metric a goal makes sense on (number and minutes; see the caller) --
   *  absent, the row is absent with it. `goalLine` is the running state
   *  ("176 of 170 lb") when a goal already exists, so this sheet never
   *  computes it itself: like everything in this folder, it takes state in
   *  and hands taps out. */
  goalLine?: string | null;
  onSetGoal?: () => void;
  onSave: (value: { value?: number; yes?: boolean }) => void;
  /** B3-8 (2026-09-04): the delete this sheet always should have offered.
   *  removeLog existed in the service, tested, with no caller; this sheet had
   *  Save and Cancel only. Only rendered when there is something to delete. */
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const [num, setNum] = useState(initial?.data.value ?? 0);
  const [scale, setScale] = useState(initial?.data.value ?? 0);
  const [yes, setYes] = useState(!!initial?.data.yes);
  const step = def.data.type === "minutes" ? 5 : 0.5;
  // GYM-F-25 (2026-09-05): the scale starts at 0 because there is no such
  // chip, and Save wrote that 0 straight through -- the strip read "0/5" and
  // insights and correlations ingested a zero on a 1-5 scale. A scale with
  // nothing picked has nothing to say (EMPTY IS LEGAL), so it cannot be
  // saved until a chip is.
  const scalePicked = def.data.type !== "scale5" || scale >= 1;
  return createPortal(
    <div className="sheet-scrim" onClick={onCancel}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">{def.data.name}</div></div>
        <div className="pad-x sheet-form">
          {/* 2026-10-05 (the catalog gate): the day is said the way a person says it
              ("Oct 5") as a neutral date in small caps (R8). It printed the ISO
              string the log is keyed by, "2026-10-05", in a plain grey line. */}
          <div className="facts"><span className="fact date">{shortDate(date)}</span></div>
          {def.data.type === "yesno" ? (
            <div className="field">
              {/* The whole row flips the answer (Dave 2026-09-15: "I want all rows clickable"). */}
              <div className="row" onClick={() => setYes((y) => !y)}>
                <div className="row-grow"><div className="conn-name">{yes ? "Yes" : "No"}</div></div>
                <div className={"switch" + (yes ? "" : " off")} role="switch" aria-checked={yes} tabIndex={0}
                  onClick={own(() => setYes((y) => !y))} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setYes((y) => !y); }} />
              </div>
            </div>
          ) : def.data.type === "scale5" ? (
            <div className="field">
              <div className="chip-row">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className={"chip" + (scale === n ? " active" : "")} aria-pressed={scale === n} role="button" tabIndex={0} onClick={() => setScale(n)}>{n}</div>
                ))}
              </div>
              {!scalePicked && <div className="input-hint">Pick a number to save.</div>}
            </div>
          ) : (
            <div className="field">
              <div className="row">
                <div className="row-grow"><div className="conn-name">{lineCase(`${num}${def.data.unit ? ` ${def.data.unit}` : ""}`)}</div></div>
                <Stepper value={num} step={step} min={0} label={def.data.name} onChange={setNum} />
              </div>
            </div>
          )}
        </div>
        {onSetGoal && (
          <div className="pad-x">
            <button className="row-create row-create-quiet" onClick={onSetGoal}>{goalLine ? `${goalLine} · Edit Goal` : "Set a Goal"}</button>
          </div>
        )}
        <div className="pad-x sheet-actions">
          <button className="btn btn-primary btn-launch btn-block" disabled={!scalePicked} onClick={() => {
            if (!scalePicked) return;
            if (def.data.type === "yesno") onSave({ yes });
            else if (def.data.type === "scale5") onSave({ value: scale });
            else onSave({ value: num });
          }}>Save</button>
          {initial && onDelete && (
            <button className="btn btn-danger btn-block" onClick={onDelete}>Delete</button>
          )}
          <button className="btn btn-secondary btn-block" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The library, plus a build-your-own field. A preset already on shows its
 *  switch lit; tapping it off HIDES the def (its history stays); tapping an
 *  unstarted preset on creates it. Existing custom metrics get the same
 *  switch, listed below the library under their own name. */
export function AddMetricSheet({ defs, onEnablePreset, onToggleHidden, onCreateCustom, onEnablePulse, onCancel }: {
  defs: MetricDef[];
  onEnablePreset: (preset: MetricPreset) => void;
  onToggleHidden: (def: MetricDef) => void;
  onCreateCustom: (name: string, type: MetricType, unit: string) => void;
  /** Optional: no handler means no pulse row, and the sheet is exactly what
   *  it was. The four are all reachable one at a time from the library below
   *  either way, so this row is a shortcut, never the only door. */
  onEnablePulse?: () => void;
  onCancel: () => void;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<MetricType>("number");
  const [unit, setUnit] = useState("");
  const custom = defs.filter((d) => !d.data.presetKey);
  const defFor = (key: string) => defs.find((d) => d.data.presetKey === key);
  // THE DAILY PULSE (handoff item 11). Four presets that are already in the
  // library below, grouped so they come on together. The row disappears once
  // they are all on, rather than sitting there as a dead control; while some
  // are on it offers only the rest, and it never switches anything off.
  const pulse = pulseState(defs);
  const pulseNames = pulsePresets().map((p) => p.name).join(", ");
  return createPortal(
    <div className="sheet-scrim" onClick={onCancel}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">Add a Metric</div></div>
        <div className="pad-x sheet-form">
          <div className="input-hint">No targets, no streaks, just your own numbers</div>
          {onEnablePulse && pulse !== "on" && (
            <div className="field">
              <div className="input-label">The Daily Pulse</div>
              <div className="card">
                <div className="row" role="button" tabIndex={0} onClick={onEnablePulse}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onEnablePulse(); }}>
                  <div className="row-grow">
                    <div className="conn-name">{pulse === "partial" ? "Turn On the Rest" : "Turn On All Four"}</div>
                    <div className="conn-meta">{pulseNames}</div>
                  </div>
                  {CHEV}
                </div>
              </div>
            </div>
          )}
          <div className="field">
            <div className="input-label">The Library</div>
            <div className="card">
              {METRIC_PRESETS.map((p) => {
                const d = defFor(p.key);
                const on = !!d && !d.data.hidden;
                return (
                  // The row flips its switch; off only hides, never deletes (Dave 2026-09-15: "I want all rows clickable").
                  <div className="row" key={p.key} onClick={() => (d ? onToggleHidden(d) : onEnablePreset(p))}>
                    <KindGlyph kind="health" />
                    <div className="row-grow"><div className="conn-name">{p.name}</div><div className="conn-meta">{METRIC_TYPE_LABEL[p.type]}</div></div>
                    <div className={"switch" + (on ? "" : " off")} role="switch" aria-checked={on} tabIndex={0}
                      onClick={own(() => (d ? onToggleHidden(d) : onEnablePreset(p)))}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") (d ? onToggleHidden(d) : onEnablePreset(p)); }} />
                  </div>
                );
              })}
            </div>
          </div>
          {custom.length > 0 && (
            <div className="field">
              <div className="input-label">Your Own</div>
              <div className="card">
                {custom.map((d) => (
                  // Same row, same switch, same hide-never-delete.
                  <div className="row" key={d.id} onClick={() => onToggleHidden(d)}>
                    <KindGlyph kind="health" />
                    <div className="row-grow"><div className="conn-name">{d.data.name}</div><div className="conn-meta">{METRIC_TYPE_LABEL[d.data.type]}</div></div>
                    <div className={"switch" + (d.data.hidden ? " off" : "")} role="switch" aria-checked={!d.data.hidden} tabIndex={0}
                      onClick={own(() => onToggleHidden(d))} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onToggleHidden(d); }} />
                  </div>
                ))}
              </div>
            </div>
          )}
          {!customOpen ? (
            <button className="btn btn-secondary btn-block" onClick={() => setCustomOpen(true)}>Build Your Own</button>
          ) : (
            <div className="field">
              <div className="input-label">Name</div>
              <input className="input" placeholder="e.g. Screen Time" value={name} onChange={(e) => setName(e.target.value)} />
              <div className="segmented field-gap">
                {(["number", "scale5", "yesno", "minutes"] as MetricType[]).map((t) => (
                  <button key={t} className={"seg" + (type === t ? " active" : "")} onClick={() => setType(t)}>{METRIC_TYPE_LABEL[t]}</button>
                ))}
              </div>
              {type === "number" && (
                <input className="input field-gap" placeholder="Unit, e.g. mg" value={unit} onChange={(e) => setUnit(e.target.value)} />
              )}
              <button className="btn btn-primary btn-launch btn-block field-gap" disabled={!name.trim()} onClick={() => {
                onCreateCustom(name.trim(), type, unit.trim());
                setName(""); setUnit(""); setType("number"); setCustomOpen(false);
              }}>Add {name.trim() || "Metric"}</button>
            </div>
          )}
        </div>
        <div className="pad-x sheet-actions">
          <button className="btn btn-secondary btn-block" onClick={onCancel}>Done</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
