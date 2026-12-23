import { useState } from "react";
import { FormSheet, FieldRow, Group } from "../shared/FormSheet";
import { titleCase } from "../shared/casing";
import type { MilestoneItem } from "./measure";

// WHAT WAS REALLY REACHED (M079, Dave, 22 December 2026: "Goal > Milestone > Record actual"). Opened by the tick, and by a tap on a
// milestone already done. The number may stay empty; the day starts on today and cannot be one that has not come.
export default function MilestoneActualSheet({ item, today, onSave, onCancel }: { item: MilestoneItem; today: string; onSave: (actual: string, on: string) => void; onCancel: () => void }) {
  const [actual, setActual] = useState(item.actual ?? "");
  const [on, setOn] = useState(item.done ?? today);
  const [touched, setTouched] = useState(false);
  const bad = !on ? "Pick the day" : on > today ? "Pick today or a day before it" : null;
  const save = () => { if (bad) { setTouched(true); return; } onSave(actual.trim(), on); };
  return (
    <FormSheet title="What You Reached" onCancel={onCancel} onSave={save}>
      <Group label={titleCase(item.text)}>
        <FieldRow label="Actual" optional ariaLabel="What you reached" value={actual} onChange={setActual} placeholder="Where You Landed" autoFocus enterKeyHint="go" onEnter={save} />
        <FieldRow label="Date" type="date" ariaLabel="The day you reached it" value={on} onChange={setOn} why={touched ? bad : null} />
      </Group>
    </FormSheet>
  );
}
