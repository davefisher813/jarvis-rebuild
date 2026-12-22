import { KindGlyph } from "../shared/anatomy";
import { lineCase, liftTitle, workoutTitle } from "../shared/casing";
import { useState } from "react";
import MarkdownField from "../shared/MarkdownField";
import { createPortal } from "react-dom";
import type { Receipt } from "./prs";
import type { Workout, WorkoutExercise } from "./types";
import SetBySet from "./SetBySet";
import { doneCount } from "./history";
import { pressable } from "../shared/pressable";
import { CalendarDays, Check, FileText, RotateCcw } from "../shared/icons";
import { Tile } from "../shared/FormSheet";
import type { DraftStore } from "../shared/draftStore";

const CHEV = <div className="chev" />;

// The finish moment. Volume is the star when it exists: a real number that
// feels enormous, and a beginner racks it up on day one, so the reward works
// before strength does. When no weight moved, the tile simply is not there.
//
// THE `done` BLIND SPOT FIX (catalog §4.8): a session built entirely of
// mobility, cuff work, or conditioning used to land here with nothing but an
// exercise count -- the same receipt whether the work was real or skipped.
// `otherSets` gives non-weight_reps logging its own tile, and `doneNames`
// names the done-kind work instead of folding it into a number. Each name
// also gets a plain count fact ("done N times") pulled from history plus this
// session -- a count, never a streak, never red, never a target.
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
  /** Done and a tap outside the sheet: what closing the receipt means. Absent
   *  means onDone. The gym hands in its own so a workout that keeps repeating
   *  can be offered as a program on the way out (gym/patterns.ts). */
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
  const tiles: { num: string; label: string }[] = [
    { num: String(receipt.minutes), label: receipt.minutes === 1 ? "Minute" : "Minutes" },
    { num: String(receipt.exercises), label: receipt.exercises === 1 ? "Exercise" : "Exercises" },
  ];
  if (receipt.volumeUnit) tiles.push({ num: receipt.volume.toLocaleString(), label: lineCase(`${receipt.volumeUnit} moved`) });
  if (receipt.otherSets > 0) tiles.push({ num: String(receipt.otherSets), label: receipt.otherSets === 1 ? "Set" : "Sets" });
  if (receipt.prs.length && celebrations) tiles.push({ num: String(receipt.prs.length), label: receipt.prs.length === 1 ? "PR" : "PRs" });

  const finish = onFinish ?? onDone;
  return createPortal(
    <div className="sheet-scrim" onClick={() => finish(note)}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">Workout Complete</div></div>
        <div className="pad-x sheet-form">
          <div className="p3-q">{workoutTitle(dayName)}</div>
          <div className="stat-row">
            {tiles.slice(0, 2).map((t) => (
              <div className="stat-tile" key={t.label}><div className="stat-num">{t.num}</div><div className="stat-label">{t.label}</div></div>
            ))}
          </div>
          {tiles.length > 2 && (
            <div className="stat-row stat-row-gap">
              {tiles.slice(2).map((t) => (
                <div className="stat-tile" key={t.label}><div className="stat-num">{t.num}</div><div className="stat-label">{t.label}</div></div>
              ))}
            </div>
          )}
          {exercises && exercises.length > 0 && (
            <>
              <div className="grp"><div className="eyebrow">Set by Set</div></div>
              <SetBySet exercises={exercises} inset={false} />
            </>
          )}
          {keep && (
            <>
              {/* Rows, not option cards (the style spec, screen 9): no red
                  border and no tint, because red is a verb and the one filled
                  red on this sheet is Done. Each tile wears its row's hue, and
                  the card is the one the receipt's other groups sit in. */}
              <div className="grp"><div className="eyebrow">Keep This Workout</div></div>
              <div className="card">
                {keep.onConnect && (
                  <div className="row" {...pressable(() => keep.onConnect!(note))}>
                    <Tile tone="sky"><CalendarDays className="ic" /></Tile>
                    <div className="row-grow">
                      <div className="conn-name">Connect to a Program</div>
                      <div className="conn-meta">Add It to a Program Day</div>
                    </div>
                    {CHEV}
                  </div>
                )}
                <div className="row" {...pressable(() => keep.onSaveNew(note))}>
                  <Tile tone="green"><FileText className="ic" /></Tile>
                  <div className="row-grow">
                    <div className="conn-name">Save as a New Program</div>
                    <div className="conn-meta">Make a Program from This Workout</div>
                  </div>
                  {CHEV}
                </div>
                <div className="row" {...pressable(() => keep.onOneOff(note))}>
                  <Tile tone="graphite"><RotateCcw className="ic" /></Tile>
                  <div className="row-grow">
                    <div className="conn-name">Keep as a One-Off</div>
                    <div className="conn-meta">Save It Without a Program</div>
                  </div>
                  {CHEV}
                </div>
              </div>
            </>
          )}
          {receipt.doneNames.length > 0 && (
            <>
              <div className="grp"><div className="eyebrow">Also Did</div></div>
              <div className="card">
                {receipt.doneNames.map((name) => {
                  // The just-finished workout is already in `workouts` by the
                  // time this sheet renders (GymFlow reloads before opening
                  // it), so this count is the true total, not one behind.
                  const n = doneCount(workouts, name);
                  return (
                    <div className="row" key={name}>
                      <KindGlyph kind="gym" />
                      <div className="row-grow">
                        <div className="conn-name truncate">{name}</div>
                        {/* Row meta is quiet sentence case (gym reformat
                            2026-08-31); eyebrows are kickers. */}
                        <div className="conn-meta">{n > 1 ? lineCase(`Done ${n} times`) : "Done"}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {receipt.goalHits.length > 0 && (
            <>
              {/* D12: the celebration. Styled exactly like New Best below --
                  the app's one established "dopamine" pattern (stat tiles,
                  pills) -- rather than a separate full-screen confetti
                  moment the preview mocked but the real app has no
                  precedent for. */}
              <div className="grp"><div className="eyebrow">Goal Hit</div></div>
              <div className="card banner-good">
                {receipt.goalHits.map((g) => {
                  const done = closed.includes(g.id);
                  const close = () => { setClosed((c) => [...c, g.id]); onAchieveGoal?.(g.id); };
                  const canClose = !!onAchieveGoal && !done;
                  return (
                    // CLEAN ROW (Dave 2026-10-05, locked: no pill in a row). The close-out is the row's tap, and the check
                    // at its edge says so; once taken, the quiet Done state replaces it. No goal page is reachable from
                    // inside the finish, and closing a goal stays here, which is the receipt for taking it.
                    <div className="row" key={g.id} {...(canClose ? { ...pressable(close), "aria-label": "Mark Done: " + g.title } : {})}>
                      <KindGlyph kind="goal" />
                      <div className="row-grow">
                        <div className="conn-name truncate">{g.title}</div>
                        <div className="conn-meta">{g.line}</div>
                      </div>
                      {/* THE CLOSE-OUT IS HIS (Dave 2026-09-09). The goal used to be written achieved before this sheet
                          even opened. Now the row says he hit the number and offers the close. */}
                      {canClose
                        ? <Check className="ic row-verb-ic" aria-hidden="true" />
                        : <span className="pill pill-good">{done ? "Done" : "Goal"}</span>}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {(onRateSession || onLogSoreSpot) && (
            <>
              <div className="grp"><div className="eyebrow">How It Went</div></div>
              <div className="card">
                {/* Both close the receipt, which commits the session, so both carry
                    the note typed below (2026-10-04): onDone() with no argument
                    saved the workout without it and the typing was silently lost. */}
                {onRateSession && (
                  <div className="row" {...pressable(() => { onDone(note); onRateSession(); })}>
                    <div className="row-grow"><div className="conn-name">Rate It, 1 to 10</div></div>
                    {CHEV}
                  </div>
                )}
                {onLogSoreSpot && (
                  <div className="row" {...pressable(() => { onDone(note); onLogSoreSpot(); })}>
                    <div className="row-grow"><div className="conn-name">Something Hurts</div></div>
                    {CHEV}
                  </div>
                )}
              </div>
            </>
          )}
          {receipt.prs.length > 0 && celebrations && (
            <>
              <div className="grp"><div className="eyebrow">New Best</div></div>
              <div className="card">
                {receipt.prs.map((p) => (
                  <div className="row" key={p.name}>
                    <KindGlyph kind="gym" />
                    <div className="row-grow">
                      <div className="conn-name truncate">{liftTitle(p.name)}</div>
                      {/* §AM (2026-09-26): two facts, the separator drawn by
                          CSS. The new best is logged work, so the ramp's
                          lime; what it beat is the line's one grey. */}
                      <div className="facts">
                        <span className="fact lime">{lineCase(p.text)}</span>
                        <span className="fact">{p.from ? `Up from ${lineCase(p.from)}` : "First Time"}</span>
                      </div>
                    </div>
                    <span className="pill pill-good">PR</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {/* H-30: a line of his own on the record. Optional; reference,
              never coaching, the same as an exercise note. */}
          <div className="grp"><div className="eyebrow">Note</div></div>
          <MarkdownField value={note} docKey="receipt" level="quick" format="text" placeholder="Optional" ariaLabel="Workout note" onChange={setNote} />
        </div>
        <div className="pad-x sheet-actions">
          <button className="btn btn-primary btn-launch btn-block" onClick={() => finish(note)}>Done</button>
          {onKeepTraining && <button className="btn btn-block" onClick={onKeepTraining}>Keep Training</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
