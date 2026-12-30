import { useState, type ReactNode } from "react";
import SettingsGuest from "../more/SettingsGuest";
import { CoreDoor } from "../core/CorePage";
import { lineMark } from "./lineIcons";
import { useDeleted } from "../data/useDeleted";

// EVERY LIST ENDS THE SAME WAY (E1, the easy-for-users list of 28 December 2026): "at the foot of All Tasks, Reminders, Notes, Goals,
// Projects and Contacts, two quiet lines, each drawn only when it has something." This is the second of the two, written once: the line
// that says how many of this list's own things were deleted, and the Trash it opens, standing on that kind (E6).
//
// A list hands in its kind and its own name. It gets back the line for its foot and, while the line has been tapped, the page to draw in
// its place; the host stays where it was underneath, as every guest page does (more/SettingsGuest.tsx). Nothing deleted: no line. A Trash
// that could not be counted: the line stands without a number, because unread is never said as empty.
export function useRecentlyDeleted(kind: string | null, back: string, stamp?: unknown, onReturn?: () => void): { page: ReactNode; line: ReactNode } {
  const [open, setOpen] = useState(false);
  const [looked, setLooked] = useState(0);
  const count = useDeleted(open ? null : kind, stamp === undefined ? looked : `${looked}:${String(Array.isArray(stamp) ? stamp.length : stamp)}`);
  const page = open && kind
    ? <SettingsGuest route="trash" kind={kind} back={back} onLeave={() => { setOpen(false); setLooked((n) => n + 1); onReturn?.(); }} />
    : null;
  const line = kind && count !== 0
    ? <div className="core-tools core-tools-under"><CoreDoor mark={lineMark("trash")} onClick={() => setOpen(true)}>{count ? `${count} Recently Deleted` : "Recently Deleted"}</CoreDoor></div>
    : null;
  return { page, line };
}
