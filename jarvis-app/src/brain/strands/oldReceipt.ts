// A RECEIPT WRITTEN BEFORE RECEIPTS CARRIED AN ID (fine:92 "Link every claim to dated records", finished 28 December 2026).
//
// Since 29 December a watched fact's receipt holds the id of the record it stands on (`StrandEvidence.open`). One written before
// that holds only its day and its number, so it was plain words. This finds the record for such a receipt when the log can name it
// with certainty, at the moment the page is drawn. Nothing stored is rewritten.
//
// Certain means: the log still holds that day whole, every entry that could be behind the receipt names its record, they all name
// the SAME one, and that record is still there. None, several, an entry with no id, or a deleted record: the receipt stays words.
// The log is the last 30 days, so an older receipt stays words too.
import type { WindowRow } from "../window";
import type { DerivationKey, StrandEvidence } from "./types";

/** The window is cut at this many rows (window.ts WINDOW_LIMIT). A read that came back full may have lost part of a day. */
const FULL_READ = 2000;

function behind(derivation: DerivationKey | undefined, e: StrandEvidence, rows: readonly WindowRow[]): WindowRow[] | null {
  if (derivation === "completion_window" && typeof e.a === "number") {
    const from = e.a;
    // What the detector counted (derive.ts taskDone, and its three-hour band): a task finished, never a workout.
    return rows.filter((r) => r.day === e.day && r.type === "task.completed" && r.kind !== "workout" && r.h >= from && r.h < from + 3);
  }
  // The receipt does not hold which area slipped, so every push of that day is a candidate: one push that day, or it is not certain.
  if (derivation === "slip_category") return rows.filter((r) => r.day === e.day && r.type === "task.pushed");
  return null;
}

/** The task an old receipt stands on, or null when it cannot be named with certainty. A receipt that already holds one is left to it. */
export function oldReceiptRecord(
  derivation: DerivationKey | undefined, e: StrandEvidence, rows: readonly WindowRow[], liveTasks: ReadonlySet<string>,
): { kind: "task"; id: string } | null {
  if (e.open || rows.length >= FULL_READ) return null;
  const found = behind(derivation, e, rows);
  if (!found || found.length === 0) return null;
  const ids = new Set<string>();
  for (const r of found) { if (!r.entity_id) return null; ids.add(r.entity_id); }
  if (ids.size !== 1) return null;
  const id = [...ids][0]!;
  return liveTasks.has(id) ? { kind: "task", id } : null;
}
