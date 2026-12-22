import { KindGlyph } from "../shared/anatomy";
import { createPortal } from "react-dom";
import SheetBar from "../shared/SheetBar";
import { pressable } from "../shared/pressable";
import { own, rowDoor } from "../shared/rowDoor";
import { CircleSlash } from "../shared/icons";
import GymSwipeRow from "./GymSwipeRow";
import { shortDate } from "../shared/dateFormat";
import { pairId, type DuplicatePair } from "./duplicates";
import { classConflicts, identityLine, valueLine, type Classification } from "./classify";
import { movesLine, remainingLine, type MergeState } from "./merge";
import type { LibraryRow } from "./libraryEdit";
import { liftTitle, lineCase } from "../shared/casing";

// DUPLICATE REVIEW, OFF THE LIST AND INTO ITS OWN ROOM (handoff §6).
//
// The suggestions used to be three full cards stacked above the library, each
// with two buttons and a sentence: on a phone that is the entire first screen,
// so the page opened on a chore instead of on the thing the athlete came for.
// "Duplicate suggestions must not push the exercise library offscreen."
//
// Now the list carries ONE compact row with the real unresolved count, and
// this is what it opens.
//
// AND A MATCHING NAME IS NOT A PROOF. "Different machines or variations may
// share names." So every pair here shows what actually separates the two --
// equipment, the machine's own identity, when each one started, and how much
// is recorded under each -- before it offers to weld them together. Names are
// never truncated, because the name is the evidence.

function Side({ row, c }: { row: LibraryRow; c: Classification }) {
  // ONE GREY ON THE CARD (§AK, 2026-09-26). The record counts are logged
  // work, so they wear the logged hue; the dates are neutral, so they are
  // small caps; the equipment and the machine's identity are one plain fact,
  // the card's one grey. A side with nothing recorded, or no equipment set,
  // shows nothing there rather than a line saying so. The muscles are not
  // repeated here: where the two sides differ the Conflicts card names both,
  // and where they agree they separate nothing.
  const kit = [valueLine(c, "equipment"), identityLine(c)].filter(Boolean).join(", ");
  const count = row.sessions > 0
    ? lineCase(`${row.sessions} ${row.sessions === 1 ? "workout" : "workouts"}` + (row.sets > 0 ? `, ${row.sets} ${row.sets === 1 ? "set" : "sets"}` : ""))
    : null;
  const one = row.firstDate ?? row.lastDate;
  const span = row.firstDate && row.lastDate && row.lastDate !== row.firstDate
    ? `${shortDate(row.firstDate)} to ${shortDate(row.lastDate)}`
    : one ? shortDate(one) : null;
  return (
    <div className="dup-side">
      {/* The name wraps. It is the one thing on this sheet that must never be
          clipped, since clipping it is how two different exercises look
          identical (acceptance criterion 12). */}
      <div className="dup-name">{liftTitle(row.name)}</div>
      {(count || span) && (
        <div className="facts">
          {count && <span className="fact lime">{count}</span>}
          {span && <span className="fact date">{span}</span>}
        </div>
      )}
      {kit && <div className="facts"><span className="fact">{kit}</span></div>}
      {/* The merged-away names came off every surface on 2026-09-18 (Dave:
          "also (other title) needs to be deleted and never render"). What
          separates two exercises is still all here: the name, the sessions,
          the sets, the dates, the equipment and the machine's identity. */}
    </div>
  );
}

/**
 * THE MERGE REVIEW, ALL EIGHT STEPS (§5).
 *
 * Both exercises in full, the survivor chosen by tap, the conflicts resolved
 * one row at a time, the summary of what moves, then one button that goes
 * pending and cannot be tapped twice. A failure stays on this sheet with a
 * Retry, because the one thing worse than a failed merge is a failed merge
 * that looks like it worked.
 */
export function MergeReviewSheet({ state, onSwap, onTake, onMerge, onCancel }: {
  state: MergeState;
  /** Choose the other exercise as the survivor; rebuilds the plan upstream. */
  onSwap: () => void;
  onTake: (field: string) => void;
  onMerge: () => void;
  onCancel: () => void;
}) {
  const { plan, stage } = state;
  const conflicts = classConflicts(plan.keep.classification, plan.fold.classification);
  const pending = stage === "pending";
  const failed = stage === "failed";
  const left = remainingLine(state);

  return createPortal(
    <div className="sheet-scrim" onClick={pending ? () => undefined : onCancel}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <SheetBar
          title="Review Merge"
          onCancel={pending ? () => undefined : onCancel}
          saveLabel={pending ? "Merging" : failed ? "Retry" : "Merge Exercises"}
          saveDisabled={pending}
          onSave={() => { if (!pending) onMerge(); }}
        />
        <div className="sheet-form">
          {failed && (
            <div className="pad-x"><div className="card pad banner-warn">
              <div className="conn-name">Merge Failed</div>
              {/* A HALF-WRITTEN MERGE IS NOT AN UNTOUCHED ONE. Saying "both
                  exercises are exactly as they were" after two of four writes
                  landed would be the same lie in a kinder voice, so the card
                  says which of the two it actually is. One line, not three
                  (§AK): it said Retry three times, and Retry is the sheet's
                  own button. */}
              <div className="conn-meta">{left}</div>
            </div></div>
          )}

          <div className="grp xs-grp"><div className="eyebrow">Keeping</div></div>
          <div className="pad-x"><div className="card pad">
            <Side row={plan.keep.row} c={plan.keep.classification} />
          </div></div>

          <div className="grp xs-grp"><div className="eyebrow">Folding In</div></div>
          <div className="pad-x"><div className="card pad">
            <Side row={plan.fold.row} c={plan.fold.classification} />
          </div></div>
          {/* What happens to the folded name is a sentence, so it sits under
              the card as its foot (the group-footer pattern) rather than as a
              second grey inside it. The kept side needs no line: its head
              already says Keeping. */}
          <div className="pad-x"><div className="input-hint">This name becomes a searchable alias</div></div>

          <div className="pad-x">
            <button type="button" className="btn btn-secondary btn-block" disabled={pending} onClick={onSwap}>
              {`Keep ${plan.fold.row.name} Instead`}
            </button>
          </div>

          {conflicts.length > 0 && (
            <>
              <div className="grp xs-grp"><div className="eyebrow">Conflicts</div></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {conflicts.map((k) => {
                  const taken = state.take.includes(k.field);
                  return (
                    // CLEAN ROW (Dave 2026-10-05, locked: no pill in a row). The row is the whole control: a tap flips
                    // which answer the merged exercise keeps, the lime fact says which, and nothing is written until
                    // Merge.
                    <div className="row" key={k.field} {...(pending ? {} : rowDoor(() => onTake(k.field)))}>
                      <KindGlyph kind="gym" />
                      <div className="row-grow">
                        <div className="conn-name">{k.label}</div>
                        <div className="facts">
                          <span className={"fact" + (taken ? "" : " lime")}>{k.keep}</span>
                          <span className={"fact" + (taken ? " lime" : "")}>{k.fold}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div></div>
              <div className="pad-x"><div className="bp-sub">
                The highlighted answer is the one the merged exercise keeps. Anything only one side answered is kept either way.
              </div></div>
            </>
          )}

          <div className="grp xs-grp"><div className="eyebrow">What Moves</div></div>
          <div className="pad-x"><div className="card pad">
            <div className="conn-name">{movesLine(plan)}</div>
            {/* One line under the count, not three (§AK). With nothing
                logged the count already says only the name moves, and a line
                about how the records come across would describe nothing. */}
            {(plan.sessions > 0 || plan.sets > 0 || plan.programDays > 0 || plan.goals.length > 0) && (
              <div className="conn-meta">{`All of it reads as ${plan.keep.row.name} afterwards, exactly as it is`}</div>
            )}
          </div></div>

          <div className="xs-foot" />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** THE LIST OF PAIRS. One row each, opened from the compact summary row on
 *  the library. Review opens the sheet above; Keep Separate persists a
 *  dismissal so an unchanged pair never comes back. */
export function DuplicatesSheet({ pairs, sideOf, onReview, onKeepSeparate, onClose }: {
  pairs: DuplicatePair[];
  sideOf: (row: LibraryRow) => Classification;
  onReview: (p: DuplicatePair) => void;
  onKeepSeparate: (id: string) => void;
  onClose: () => void;
}) {
  return createPortal(
    <div className="sheet-scrim" onClick={onClose}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <SheetBar title="Possible Duplicates" onCancel={onClose} saveLabel="Done" onSave={onClose} />
        <div className="sheet-form">
          {pairs.length === 0 ? (
            <div className="empty-state">
              <div className="empty-title">Nothing Left to Review</div>
              <div className="empty-sub">Every pair has been merged or kept separate</div>
            </div>
          ) : (
            <div className="pad-x"><div className="card list-card-ruled">
              {pairs.map((d) => {
                const id = pairId(d.keep.key, d.fold.key);
                const a = sideOf(d.keep);
                const b = sideOf(d.fold);
                const ea = valueLine(a, "equipment");
                const eb = valueLine(b, "equipment");
                // The one fact that most often proves they are NOT the same
                // thing, said before the suggestion rather than after it.
                const differs = ea && eb && ea !== eb;
                const pairName = `${liftTitle(d.fold.name)} and ${liftTitle(d.keep.name)}`;
                return (
                  // CLEAN ROW (Dave 2026-10-05, locked: no button on a row). The row's tap opens the merge review, which
                  // writes nothing until its own Merge; swipe left is Keep Separate, the pair's one quick verb; and the
                  // long press is the menu with both. Review Merge and Keep Separate were two buttons inside the row.
                  <GymSwipeRow key={id} name={pairName}
                    verb={{ label: "Keep Separate", icon: <CircleSlash className="ic" />, run: () => onKeepSeparate(id) }}
                    menu={[
                      { label: "Review Merge", onPick: () => onReview(d) },
                      { label: "Keep Separate", onPick: () => onKeepSeparate(id) },
                    ]}>
                    <div className="row dup-row" {...rowDoor(() => onReview(d))}>
                      <KindGlyph kind="gym" />
                      <div className="row-grow">
                        <div className="dup-name">{liftTitle(d.fold.name)}</div>
                        <div className="dup-name">{liftTitle(d.keep.name)}</div>
                        <div className="facts">
                          <span className="fact">{d.why}</span>
                          {differs && <span className="fact amber">{`${ea} and ${eb}`}</span>}
                        </div>
                        <div className="facts">
                          <span className="fact lime">{`${d.fold.sessions} and ${d.keep.sessions} ${d.keep.sessions === 1 && d.fold.sessions === 1 ? "Workout" : "Workouts"}`}</span>
                          {d.fold.firstDate && <span className="fact date">{`${d.fold.name} from ${shortDate(d.fold.firstDate)}`}</span>}
                          {d.keep.firstDate && <span className="fact date">{`${d.keep.name} from ${shortDate(d.keep.firstDate)}`}</span>}
                        </div>
                      </div>
                      <div className="chev" />
                    </div>
                  </GymSwipeRow>
                );
              })}
            </div></div>
          )}
          <div className="pad-x"><div className="bp-sub">
            A matching name is not a proof. Two machines can wear one name, and Keep Separate says so for good.
          </div></div>
          <div className="xs-foot" />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The compact summary row that replaces the three stacked cards. */
export function DuplicateBar({ count, onOpen }: { count: number; onOpen: () => void }) {
  if (count <= 0) return null;
  return (
    <div className="pad-x"><div className="card list-card-ruled">
      <div className="row" {...pressable(onOpen)}>
        <KindGlyph kind="gym" />
        <div className="row-grow">
          <div className="conn-name">Possible Duplicates</div>
          <div className="facts"><span className="fact amber">{lineCase(`${count} ${count === 1 ? "pair" : "pairs"}`)}</span></div>
        </div>
        <div className="chev" />
      </div>
    </div></div>
  );
}
