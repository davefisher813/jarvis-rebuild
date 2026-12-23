import type { ReactNode } from "react";

// THE SHEET HEADER (ruled 2026-09-01, "Sheets, the shared chrome": "Cancel,
// title, Save bar"; first worn by the exercise sheet 2026-09-02). Cancel on
// the left in the quiet ink, the sheet's name in the middle, the one verb on
// the right in the tint. Built once here so every sheet that ports to the
// ruling gets the same bar, the way PageHeader is one bar for every page.
export default function SheetBar({
  title,
  onCancel,
  onSave,
  saveLabel = "Save",
  saveDisabled = false,
}: {
  title: string;
  onCancel: () => void;
  onSave: () => void;
  saveLabel?: string;
  /** Dimmed, still tappable: the tap is what surfaces the missing thing. */
  saveDisabled?: boolean;
}) {
  return (
    <div className="sheet-bar">
      <button type="button" className="sheet-bar-cancel" onClick={onCancel}>Cancel</button>
      <div className="sheet-bar-title">{title}</div>
      <button type="button" className={"sheet-bar-save" + (saveDisabled ? " dim" : "")} onClick={onSave}>{saveLabel}</button>
    </div>
  );
}

/** THE BAR OF A SHEET WITH NOTHING TO SAVE (M028 "Done at right", Dave, 22 December 2026): its name at the left and the one way out at
    the right, the bar the Options sheet and the reading sheets already wear. A sheet that saves keeps SheetBar above. */
export function DoneBar({ title, onDone, disabled = false }: { title: ReactNode; onDone: () => void; disabled?: boolean }) {
  return (
    <div className="opt-bar">
      <div className="opt-title">{title}</div>
      <button type="button" className="opt-done" disabled={disabled} onClick={onDone}>Done</button>
    </div>
  );
}
