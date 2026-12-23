import { useState, type ReactNode } from "react";
import RowActionSheet from "./RowActionSheet";
import { titleCase } from "./casing";

// EVERY DELETE ASKS ONCE, BY NAME (M050 "Confirm > Move to trash > Restore available"; Dave, 22 December 2026: "Where a pick and the
// current app disagree, the pick wins."). A row's swipe, its menu and its sheet all ask the one question here, Cancel the default, and
// the caller's own delete runs only on the tap. Its Undo stays as the way back.
export interface DeleteAsk {
  /** The record's own name, as typed. */
  name: string;
  /** What the button says: "Delete Bill". */
  verb: string;
  run: () => void;
}

export function useDeleteAsk(): { ask: (a: DeleteAsk) => void; sheet: ReactNode } {
  const [at, setAt] = useState<DeleteAsk | null>(null);
  return {
    ask: setAt,
    sheet: at && (
      <RowActionSheet cancelFirst title={`Delete “${titleCase(at.name.trim() || "Untitled")}”`}
        actions={[{ label: at.verb, destructive: true, onPick: at.run }]} onCancel={() => setAt(null)} />
    ),
  };
}
