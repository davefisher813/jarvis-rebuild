import type { WindowRow } from "../window";
import type { DerivationKey, StrandEvidence } from "./types";

export const evidenceType: Partial<Record<DerivationKey, string>> = {
  completion_window: "task.completed", training_window: "task.completed", slip_category: "task.pushed",
  plan_rate: "plan.outcome", task_timing: "plan.duration_corrected",
  email_window: "email.handled", people_rhythm: "email.handled",
};

// Only the recorded event can identify an old receipt. Never join by a
// similar title, present-day state, or the nearest date. A day with two
// possible targets, even one unnamed, is not enough.
export function datedEvidence(key: DerivationKey | undefined, e: StrandEvidence, rows: WindowRow[]): StrandEvidence {
  if (e.open || !key || !evidenceType[key]) return e;
  const hits = rows.filter(row => {
    if (row.type !== evidenceType[key] || row.day !== e.day) return false;
    const inBand = e.a !== undefined && row.h >= e.a && row.h < e.a + 3;
    switch (key) {
      case "completion_window": return inBand && row.kind !== "workout";
      case "training_window": return inBand && row.kind === "workout";
      case "slip_category": return !!row.category;
      case "plan_rate": return typeof row.flag === "boolean";
      case "task_timing": return !!row.category && typeof e.a === "number" && row.n === e.a;
      case "email_window": return inBand;
      case "people_rhythm": return true;
      default: return false;
    }
  });
  if (key === "plan_rate" && (hits.length !== e.b || hits.filter(row => row.flag).length !== e.a)) return e;
  const id = hits[0]?.entity_id;
  if (!id || !hits.every(row => row.entity_id === id)) return e;
  const kind = key === "training_window" ? "workout" : key === "email_window" || key === "people_rhythm" ? "person" : "task";
  return { ...e, open: { kind, id } };
}
