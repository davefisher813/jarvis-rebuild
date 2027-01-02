// One receipt row per write, paired by the id the service returned. The card is only a preview. A store can
// trim a title, drop a field or return a record already made on a previous attempt.
import type { CaptureResult } from "../../ai/capture";
import type { BillData } from "../../money/ledger/types";
import type { TrackerTxData } from "../../money/tracker";
import type { NoteData, TaskData } from "../../notes/types";
import type { PlannedSave, SavedEntity } from "../../paste/smartPaste";
import type { EventData } from "../../schedule/types";
import { plain } from "./plain";

export type Written = TaskData | EventData | NoteData | BillData | TrackerTxData | { decision: string };

export function writtenLine(p: PlannedSave, s: SavedEntity, row: Written | null | undefined): PlannedSave {
  // Keep the source for grouping a reminder with two clocks. Do not echo a proposed day that the record
  // does not have. When a read is unavailable the write result itself still names what the service took.
  const { kind } = s;
  let title = s.title;
  let result: CaptureResult | undefined;
  let details: string | undefined;
  if (row && kind === "task" && "text" in row) {
    title = plain(row.text);
    result = { kind, title, date: row.due ?? undefined, category: row.category, personId: row.personId, projectId: row.projectId,
      recurrence: row.recurrence, reminder: row.reminder, estimateMin: row.estimateMin, priority: row.priority };
    if (p.write?.details) details = row.notes;
  } else if (row && kind === "event" && "start" in row) {
    title = plain(row.title);
    result = { kind, title, date: row.date, start: row.start, end: row.end, category: row.category, personId: row.personId,
      recurrence: row.recurrence === "none" ? undefined : row.recurrence, days: row.days, interval: row.interval, until: row.until,
      nth: row.nth, place: row.location, alertMin: row.remindMin };
    if (p.write?.details) details = row.notes;
  } else if (row && kind === "note" && "blocks" in row) {
    title = plain(row.title);
    result = { kind, title, category: row.category, notes: row.blocks.map((b) => b.text).filter(Boolean).join("\n") };
  } else if (row && kind === "expense" && "merchant" in row) {
    title = plain(row.merchant);
    // What he had it for is its own word on the row, and only where it is not the place said again.
    const what = plain(row.name ?? "");
    result = { kind: "task", title, expense: { merchant: row.merchant, amountCents: row.amountCents, ...(what && what.toLowerCase() !== title.toLowerCase() ? { what } : {}) }, date: row.date };
  } else if (row && kind === "bill" && "vendor" in row) {
    title = plain(row.vendor);
    result = { kind: "task", title, bill: { amount: row.amountCents / 100 }, date: row.dueDate, ...(row.recurrence ? { recurrence: s.recurrence, interval: p.result?.interval } : {}) };
  } else if (row && kind === "decision" && "decision" in row) {
    title = row.decision;
  } else if (kind === "task" || kind === "note" || kind === "event" || kind === "bill" || kind === "expense") {
    result = { kind: kind === "event" || kind === "note" ? kind : "task", title, date: s.date, start: s.start, end: s.end, category: s.category,
      recurrence: s.recurrence, days: s.days, reminder: s.reminder, bill: s.bill, expense: s.expense, personId: s.personId, projectId: s.projectId };
  }
  return { kind, title, result, rule: s.rule, alt: p.alt, write: { id: s.id, raw: s.raw ?? p.write?.raw ?? "", details } };
}
