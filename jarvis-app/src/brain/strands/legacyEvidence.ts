import type { WindowRow } from "../window";
import type { DerivationKey, StrandEvidence } from "./types";

// Only the recorded event can identify an old receipt. Never join by a
// similar title, present-day state, or the nearest date. A day with two
// possible targets, even one unnamed, is not enough.
export function datedEvidence(key: DerivationKey | undefined, e: StrandEvidence, rows: WindowRow[]): StrandEvidence {
  if (e.open || (key !== "completion_window" && key !== "slip_category")) return e;
  const hits = rows.filter(row => row.day === e.day && (key === "completion_window"
    ? row.type === "task.completed" && row.kind !== "workout" && e.a !== undefined && row.h >= e.a && row.h < e.a + 3
    : row.type === "task.pushed" && !!row.category));
  const id = hits[0]?.entity_id;
  return id && hits.every(row => row.entity_id === id) ? { ...e, open: { kind: "task", id } } : e;
}
