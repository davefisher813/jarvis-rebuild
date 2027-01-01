import type { ReactNode } from "react";
import { createPortal } from "react-dom";

// SHELL-F-22 + BROWSER-F-14 (2026-09-05): the tap-alternative for gesture-only
// row actions, and the ONE menu behind every one of them.
//
// A notification could be opened or marked Done by tap but only waved off by
// swiping left, and tabs and areas could only be reordered by dragging a
// grip: no menu, no up/down control, no keyboard path. A swipe is
// undiscoverable on a screen whose rows also open on tap, so the person who
// never tries one never learns the action exists at all.
//
// The gestures stay exactly as they are. This is the second door, and every
// row that has one opens THIS sheet: a long press anywhere on the row, a tap
// on the reorder grip, or Enter and Space on that grip, all land here (see
// ReorderList.tsx). Two menus offering the same actions would be two things
// to keep in step, so there is one.
//
// Built from the app's own .action-sheet atoms, so it looks like every
// other sheet in the app and nothing new was styled for it.
export interface RowAction {
  label: string;
  onPick: () => void;
  destructive?: boolean;
  // An action this row cannot take right now (Move Up on the first row).
  // Shown and greyed rather than dropped, so the buttons do not move around
  // under the thumb from one row to the next.
  disabled?: boolean;
  // An optional glyph before the label (2026-09-29, Brain "Log It" on a chat
  // message). Absent means the plain centred label every other menu draws, so
  // no existing caller changes. The caller owns the glyph's colour class.
  icon?: ReactNode;
  // The pick goes on inside the same sheet (a language picked, and the answer shown where the list was): the sheet is not closed first.
  stay?: boolean;
}

export default function RowActionSheet({
  title,
  actions,
  onCancel,
  cancelFirst = false,
  head,
}: {
  // Something of the row's own above its actions (a message's reactions). Only a menu of two or more draws it.
  head?: ReactNode;
  // What the sheet is about, so a menu that opened over a list says which row
  // it belongs to.
  title?: string;
  actions: RowAction[];
  onCancel: () => void;
  // A confirmation before something is deleted: Cancel holds the focus when
  // the sheet opens, so the safe answer is the default one (Enter, a
  // keyboard, a switch). Absent, every existing menu is unchanged.
  cancelFirst?: boolean;
}) {
  // ACTIONS SIDE BY SIDE (M029, Dave, 22 December 2026): one action and a way out is a question, not a menu, so the two answers share
  // one line, Cancel first and the act at the right. Two or more actions stay the list they were.
  if (actions.length === 1) {
    const a = actions[0]!;
    return createPortal(
      <div className="sheet-scrim" onClick={onCancel}>
        <div className="card" role="dialog" aria-label={title ?? a.label} onClick={(e) => e.stopPropagation()}>
          <div className="sheet-handle" />
          {title && <div className="grp"><div className="eyebrow">{title}</div></div>}
          <div className="pad-x sheet-actions sheet-actions-pair">
            <button type="button" className="btn btn-block btn-secondary" autoFocus={cancelFirst} onClick={onCancel}>Cancel</button>
            <button type="button" className={"btn btn-block btn-secondary" + (a.destructive ? " destructive" : "")} disabled={a.disabled}
              onClick={() => { if (a.disabled) return; onCancel(); a.onPick(); }}>{a.icon}{a.label}</button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }
  return createPortal(
    <div className="sheet-scrim" onClick={onCancel}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        {title && <div className="grp"><div className="eyebrow">{title}</div></div>}
        {head}
        <div className="action-sheet">
          {actions.map((a) => (
            <button
              key={a.label}
              className={[a.destructive ? "destructive" : "", a.icon ? "has-icon" : ""].filter(Boolean).join(" ") || undefined}
              disabled={a.disabled}
              onClick={() => { if (a.disabled) return; if (!a.stay) onCancel(); a.onPick(); }}
            >
              {a.icon}{a.label}
            </button>
          ))}
        </div>
      </div>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="action-sheet">
          <button className="cancel" autoFocus={cancelFirst} onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
