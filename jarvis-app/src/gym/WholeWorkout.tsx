import type { ReactNode, Ref } from "react";
import BackPill from "../shared/BackPill";
import MusicChip from "../music/MusicChip";
import GymSwipeRow from "./GymSwipeRow";
import type { RowAction } from "../shared/RowActionSheet";
import { CoreSection } from "../core/CorePage";
import { LineGlyph, type LineIcon } from "../shared/lineIcons";
import { lineCase } from "../shared/casing";

// THE WHOLE WORKOUT (24 December 2026; picture 16). The page behind the one he logs on: every lift with what is done and what is
// left, and the moves that are about the day rather than the set. They used to stand around the set he was logging. "Just for Today"
// means it: nothing here writes the program without asking.

export interface WholeLift {
  key: string; name: string; on: boolean; complete: boolean; pair?: string;
  facts: string; muscle?: string; state: string;
  open: () => void; remove?: () => void;
  equipment?: { word: string; open: () => void };
}

export default function WholeWorkout({ title, back, onBack, onClose, closeTo, onFinish, onPause, onCancel, done, total, finish, budget, lifts, onAdd, onSwap, swapName, onSuperset, onTime, barRef, children }: {
  title: string; back: string; onBack: () => void; onClose: () => void; closeTo: string;
  onFinish: () => void; onPause: () => void; onCancel?: () => void;
  done: number; total: number; finish?: string; budget?: string;
  lifts: WholeLift[];
  onAdd: () => void; onSwap: () => void; swapName: string; onSuperset?: () => void; onTime?: () => void;
  /** The bar at the foot, measured so nothing is left behind it. */
  barRef?: Ref<HTMLDivElement>;
  /** The day's warm-up and cool-down, checked off here. */
  children?: ReactNode;
}) {
  const row = (icon: LineIcon, name: string, facts: string, go: () => void, late = false) => (
    <button type="button" className={"core-line wl-lift" + (late ? " late" : "")} aria-label={name} onClick={go}><LineGlyph name={icon} /><span className="wl-t"><b>{name}</b>{facts && <small>{facts}</small>}</span></button>
  );
  return (
    <>
      <div className="nav-bar">
        <BackPill label={back} onClick={onBack} />
        <div className="nav-title" />
        <div className="nav-actions"><button type="button" className="nav-action-text" onClick={onFinish}>Finish</button></div>
      </div>
      <div className="wl-body">
        <h1 className="wl-name">{title}</h1>
        <div className="wl-lead"><span>
          {total > 0 && <span className="fact">{lineCase(`${done} of ${total} sets done`)}</span>}
          {finish && <span className="fact">{`Done About ${finish}`}</span>}
          {budget && <span className="fact">{`You Planned ${budget}`}</span>}
        </span></div>
        <div className="wl-list" role="group" aria-label="This Workout">
          {lifts.map((l) => {
            const menu: RowAction[] = [
              ...(l.equipment ? [{ label: `Equipment, ${l.equipment.word}`, onPick: l.equipment.open }] : []),
              ...(l.remove ? [{ label: "Remove From This Workout", destructive: true, onPick: l.remove }] : []),
            ];
            return (
              <GymSwipeRow key={l.key} name={l.name} enabled={menu.length > 0} {...(l.remove ? { onDelete: l.remove } : {})} deleteLabel="Remove" menu={menu}>
                <button type="button" className={"core-line wl-lift" + (l.on ? " on" : "") + (l.complete ? " done" : "")} aria-current={l.on ? "step" : undefined} onClick={l.open}>
                  <LineGlyph name={l.complete ? "check" : l.pair ? "link" : "barbell"} />
                  <span className="wl-t"><b>{l.pair ? `${l.pair} ${l.name}` : l.name}</b><small>{[l.facts, l.muscle].filter(Boolean).map((f) => <span className="fact" key={f}>{f}</span>)}</small></span>
                  <span className="wl-r">{l.state}</span>
                </button>
              </GymSwipeRow>
            );
          })}
        </div>
        {children}
        <CoreSection title="Just for Today">
          {row("add", "Add Exercise", "From Your Lifts, or a New One", onAdd)}
          {row("sync", "Swap Exercise", swapName, onSwap)}
          {onSuperset && row("link", "Superset", "Two or Three, Back to Back", onSuperset)}
          {onTime && row("clock", "Short on Time", "Cuts Rest, Keeps the Sets", onTime)}
          {row("quiet", "Pause and Leave", "Your Sets Stay, the Clock Stops", onPause)}
          {onCancel && row("trash", "Cancel Workout", "Asks First, Nothing Is Saved", onCancel, true)}
        </CoreSection>
        <div className="wl-music"><MusicChip context="gym" /></div>
        <div className="wl-foot se-foot" />
      </div>
      <div className="logbar" ref={barRef}><div className="wl-row"><button type="button" className="wl-btn go" onClick={onClose}>{`Back to ${closeTo}`}</button></div></div>
    </>
  );
}
