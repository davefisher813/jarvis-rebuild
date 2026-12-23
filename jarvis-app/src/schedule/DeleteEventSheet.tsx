import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";

// DELETE EVENT, THE CONFIRM (M050, Dave's pick: "Confirm > Move to trash > Restore available"; 22 December 2026). Deleting an event was
// one tap and a toast. It is asked first now, in the same shape as Delete Block: what the event is, what goes with it, Cancel on the
// left and the delete on the right. It writes nothing; the caller deletes and offers its Undo afterwards. Skipping one day of a repeat
// from a row is not a delete and is not asked.

export interface DeleteEventAsk {
  /** The event's name, or "3 Events" for a selection. */
  name: string;
  /** What goes with it, one plain Title Case line each. */
  goes: string[];
  /** The button's own words. */
  verb?: string;
}

export default function DeleteEventSheet({ ask, onDelete, onCancel }: { ask: DeleteEventAsk; onDelete: () => void; onCancel: () => void }): ReactElement {
  const verb = ask.verb ?? "Delete Event";
  return createPortal(
    <div className="sheet-scrim" onClick={onCancel}>
      <div className="card" role="dialog" aria-modal="true" aria-label={`Delete ${ask.name}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">{verb}</div></div>
        <div className="pad-x"><div className="card pad">
          <div className="dup-name">{ask.name}</div>
          {ask.goes.map((l) => <div className="conn-meta" key={l}>{l}</div>)}
        </div></div>
        <div className="pad-x"><div className="input-hint">You can undo it right after</div></div>
        <div className="pad-x sheet-actions sheet-actions-pair">
          <button type="button" className="btn btn-secondary btn-block" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-block btn-secondary destructive" onClick={onDelete}>{verb}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** What a delete of this event takes with it. */
export function deleteGoes(recurring: boolean, scope?: "this" | "future" | "series"): string[] {
  if (!recurring) return ["It Leaves Your Schedule"];
  if (scope === "future") return ["This Day and Every One After It Goes", "The Days Before It Stay"];
  return scope === "this" ? ["Only This Day Goes", "The Rest of the Series Stays"] : ["Every Day It Repeats On Goes"];
}

/** Ask, then answer true or false. One sheet at a time; a second ask answers the first with no. */
export function useDeleteEventAsk(): { askDelete: (a: DeleteEventAsk) => Promise<boolean>; deleteSheet: ReactElement | null } {
  const [ask, setAsk] = useState<DeleteEventAsk | null>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  const settle = useCallback((yes: boolean) => { const r = answer.current; answer.current = null; setAsk(null); r?.(yes); }, []);
  const askDelete = useCallback((a: DeleteEventAsk) => new Promise<boolean>((resolve) => { answer.current?.(false); answer.current = resolve; setAsk(a); }), []);
  // A flow that unmounts with the sheet up must not leave a delete hanging.
  useEffect(() => () => { answer.current?.(false); answer.current = null; }, []);
  return { askDelete, deleteSheet: ask ? <DeleteEventSheet ask={ask} onDelete={() => settle(true)} onCancel={() => settle(false)} /> : null };
}
