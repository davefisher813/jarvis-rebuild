import { useState } from "react";
import { titleCase } from "../shared/casing";
import type { GoalData } from "./types";
import type { Category } from "../categories/types";
import type { Measure, Cadence } from "../bigger/measure";
import { todayISO } from "../tasks/grouping";
import { draftStore } from "../shared/draftStore";
import { FormSheet, Group, Row, FieldRow, MenuRow, DeleteRow, Note } from "../shared/FormSheet";
import HeadMenu from "../shared/HeadMenu";
import { Tag, Calendar } from "../shared/icons";
import { TargetGlyph, BullseyeGlyph, RepeatGlyph, DollarGlyph } from "../shared/glyphs";
import { DateChipsRow } from "../shared/DateChips";

// NO ENTRY IS EVER LOST (the Logging Standard, rule 8; the research standard, 2026-10-19: Goal sheets had no draft store). A new goal's title is kept as it
// is typed, reopens on the sheet, and is spent by the save that used it. Cancel is the explicit discard; a tap outside keeps it.
const GOAL_DRAFT = draftStore("jarvis.goal.draft.v1");

type MeasureKind = "none" | "count" | "cadence" | "projects" | "milestones";
const KINDS: { key: MeasureKind; label: string }[] = [
  { key: "none", label: "None" },
  { key: "count", label: "Count" },
  { key: "cadence", label: "Rhythm" },
  { key: "projects", label: "Projects" },
  // C-36 (Astra, 2026-09-12): named steps, ticked on the goal page.
  { key: "milestones", label: "Milestones" },
];

// A goal is just a name plus the projects pointing at it. Session 6 removed
// BOTH self-reported controls that used to live here:
//   - Area: Life Areas were retired (state nobody maintained).
//   - Status: progress is now DERIVED from the goal's projects and their tasks,
//     so asking the user to also declare "on track" was a decision that changed
//     nothing they would ever see.
// Stored values for both are preserved on save rather than destroyed.
//
// ARCHITECTURE C (2026-08-22): plus the areas it covers. This is the one field
// that lets a goal see work nobody filed, which in Dave's data is nearly all of
// it. It is a WATCH LIST, not a move: nothing is refiled, nothing is copied,
// and unpicking an area changes only what the goal can see.
//
// ON THE SHEET BAR (2026-09-02, the last form sheets): the name as the row,
// the areas as the task sheet's multi menu, the finish line as a menu whose
// choice reveals only the fields that choice needs, the date and the dollar
// target typed at the right of their labels.
export default function GoalSheet({ mode, initial, categories = [], onSave, onDelete, onCancel }: {
  mode: "new" | "edit"; initial?: GoalData; categories?: Category[];
  // LIFE-F-17 (2026-09-05): a save that resolves false is a write that did
  // not land, and the sheet takes its latch back instead of sitting on
  // "Saving" for good with the draft trapped behind Cancel.
  onSave: (d: GoalData) => void | Promise<boolean | void>; onDelete?: () => void; onCancel: () => void;
}) {
  // Shown in Title Case and saved in Title Case (Dave 2026-10-05).
  const [title, setTitleState] = useState(() => (initial?.title ? titleCase(initial.title) : mode === "new" ? GOAL_DRAFT.read() : ""));
  const setTitle = (v: string) => { setTitleState(v); if (mode === "new") GOAL_DRAFT.write(v); };
  // Money v1: an optional dollar target turns this into a savings goal.
  // Progress stays DERIVED (from logged entries), so this is a target, not a
  // self-reported status; it earns its field.
  const [target, setTarget] = useState(initial?.moneyTarget ? String(initial.moneyTarget) : "");
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  // D12 (2026-08-31): a lift or training measure is set FROM THE GYM (its
  // own sheet knows how to pick an exercise and a target set; this one does
  // not). This sheet neither edits nor destroys one: it is carried through
  // on save exactly as it arrived, and the menu below reads "None" for it
  // rather than pretending the goal has no finish line. A metric measure
  // (Dave's ask 2026-09-12) is the same story one level over: it is set from
  // the metric's own log sheet, which knows the unit and the running
  // history, and this generic sheet is no better equipped to edit it than it
  // is a lift target.
  const externalMeasure = initial?.measure?.kind === "lift" || initial?.measure?.kind === "training" || initial?.measure?.kind === "metric" ? initial.measure : undefined;
  // PICKS 13 + 14: the finish line and the date. Both optional, both derived
  // once set: nothing here asks him to report a status, only to say what
  // "done" means and when he wants it.
  const initialKind: MeasureKind =
    initial?.measure?.kind === "count" || initial?.measure?.kind === "cadence" || initial?.measure?.kind === "projects" || initial?.measure?.kind === "milestones"
      ? initial.measure.kind : "none";
  const [kind, setKind] = useState<MeasureKind>(initialKind);
  const [count, setCount] = useState(initial?.measure?.kind === "count" ? String(initial.measure.target) : "");
  const [times, setTimes] = useState(initial?.measure?.kind === "cadence" ? String(initial.measure.times) : "3");
  const [per, setPer] = useState<Cadence>(initial?.measure?.kind === "cadence" ? initial.measure.per : "week");
  const [by, setBy] = useState(initial?.by ?? "");
  const [touched, setTouched] = useState(false);
  // B12's fix (MoneyFlow's Account/Payday sheets), generalized: Save creates
  // a goal, so two taps created two. The first valid tap latches.
  const [saving, setSaving] = useState(false);
  const targetOk = target.trim() === "" || (Number.isFinite(Number(target)) && Number(target) > 0);
  const countOk = kind !== "count" || (Number.isFinite(Number(count)) && Number(count) > 0);
  const timesOk = kind !== "cadence" || (Number.isFinite(Number(times)) && Number(times) > 0);
  const valid = title.trim().length > 0 && targetOk && countOk && timesOk;
  const measureOf = (): Measure | undefined => {
    if (kind === "count") return {
      kind: "count", target: Number(count),
      // Stamped so a count NEVER inherits the tagged history behind it. Kept
      // when the target is only edited, so editing does not reset progress.
      since: initial?.measure?.kind === "count" ? initial.measure.since ?? todayISO() : todayISO(),
    };
    if (kind === "cadence") return { kind: "cadence", times: Number(times), per };
    if (kind === "projects") return { kind: "projects" };
    // C-36: the list is kept across an edit; the items themselves are
    // added and ticked on the goal page, not here.
    if (kind === "milestones") return { kind: "milestones", items: initial?.measure?.kind === "milestones" ? initial.measure.items : [] };
    return externalMeasure; // "None" here means "untouched", not "cleared", when a gym goal owns it
  };
  const toggleTag = (id: string) => setTags((t) => (id === "" ? [] : t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const areaNames = tags.map((id) => categories.find((c) => c.id === id)?.data.name).filter((n): n is string => !!n);
  const areaWord = areaNames.length === 0 ? "None" : areaNames.length === 1 ? areaNames[0]! : `${areaNames[0]} +${areaNames.length - 1}`;
  const dated = kind !== "none" || !!externalMeasure;
  const save = () => {
    if (!valid) { setTouched(true); return; }
    if (saving) return;
    setSaving(true);
    const r = onSave({
      title: titleCase(title.trim()),
      state: initial?.state ?? "on_track",
      ...(initial?.areaId ? { areaId: initial.areaId } : {}),
      ...(initial?.saved ? { saved: initial.saved } : {}),
      ...(initial?.dropped ? { dropped: initial.dropped } : {}),
      // 2026-09-11: the key is always written. Left out, the service's merge
      // kept the old areas when the last one was unpicked; undefined is the
      // clear (the store sends it as null), same as measure and by below.
      tags: tags.length ? tags : undefined,
      measure: measureOf(),
      by: dated && by ? by : undefined,
      moneyTarget: target.trim() ? Number(target) : undefined,
    });
    void Promise.resolve(r).then((ok) => { if (ok === false) setSaving(false); else if (mode === "new") GOAL_DRAFT.clear(); });
  };
  const cancel = () => { if (mode === "new") GOAL_DRAFT.clear(); onCancel(); };
  return (
    <FormSheet title={mode === "new" ? "New Goal" : "Edit Goal"} onCancel={cancel} onDismiss={onCancel} onSave={save} saveDisabled={!valid} saveLabel={saving ? "Saving" : "Save"}>
      <Group label="Goal">
        <FieldRow tone="red" glyph={<TargetGlyph />} value={title} onChange={setTitle} placeholder="e.g. Run a half marathon"
          ariaLabel="Goal title" why={touched && !title.trim() ? "Add a goal." : null} right={false} />
      </Group>
      {categories.length > 0 && (
        <>
          <Group label="Areas It Covers" optional>
            <Row tone="blue" glyph={<Tag className="ic" />} label="Areas" forwardTo=".dd">
              <HeadMenu variant="value" ariaLabel="Areas" value={tags[0] ?? ""} label={areaWord} off={tags.length === 0} multi picked={tags}
                options={[{ value: "", label: "None" }, ...categories.map((c) => ({ value: c.id, label: c.data.name, dot: c.data.color as string }))]}
                onPick={toggleTag} />
            </Row>
          </Group>
          <Note>Tasks in these areas count toward this goal without being filed under a project.</Note>
        </>
      )}
      <Group label="Finish Line">
        <MenuRow tone="orange" glyph={<BullseyeGlyph />} label="Done Means" value={kind} ariaLabel="Finish line" off={kind === "none"}
          options={KINDS.map((k) => ({ value: k.key, label: k.label }))} onPick={(v) => setKind(v as MeasureKind)} />
        {kind === "count" && (
          <FieldRow tone="green" glyph={<RepeatGlyph />} label="How Many" value={count} onChange={setCount} placeholder="e.g. 12" inputMode="numeric"
            ariaLabel="How many" why={touched && !countOk ? "A whole number above zero" : null} />
        )}
        {kind === "cadence" && (
          <>
            <FieldRow tone="green" glyph={<RepeatGlyph />} label="Times" value={times} onChange={setTimes} placeholder="e.g. 3" inputMode="numeric"
              ariaLabel="How many times" why={touched && !timesOk ? "A whole number above zero" : null} />
            <MenuRow tone="sky" glyph={<Calendar className="ic" />} label="Per" value={per} ariaLabel="Per"
              options={[{ value: "week", label: "A Week" }, { value: "month", label: "A Month" }]} onPick={(v) => setPer(v as Cadence)} />
          </>
        )}
        {dated && (
          <DateChipsRow tone="indigo" glyph={<Calendar className="ic" />} label="Wanted By" optional value={by} onChange={setBy} ariaLabel="When you want it" dateLabel="Wanted by" clearable />
        )}
      </Group>
      <Note>
        {externalMeasure
          ? "Set from the gym · Picking one of these replaces it"
          : kind === "milestones"
            ? "Named steps, added and ticked on the goal page · A date turns them into a rate"
            : dated
              ? "Counted from real completions, never typed in · A date turns it into a rate"
              : "What finished looks like · Counted from real completions, never typed in"}
      </Note>
      <Group label="Money">
        <FieldRow tone="green" glyph={<DollarGlyph />} label="Dollar Target" value={target} onChange={setTarget} optional placeholder="e.g. 5000" inputMode="numeric"
          ariaLabel="Dollar target" why={touched && !targetOk ? "A number, or empty" : null} />
      </Group>
      {mode === "edit" && onDelete && (
        <Group className="xs-actions"><DeleteRow label="Delete Goal" onClick={onDelete} /></Group>
      )}
    </FormSheet>
  );
}
