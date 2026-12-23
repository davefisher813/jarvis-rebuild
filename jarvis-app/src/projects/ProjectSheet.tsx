import { useState } from "react";
import { PROJECT_META, PROJECT_STATES, type ProjectData, type ProjectStatus } from "./types";
import type { Category } from "../categories/types";
import type { Goal } from "../life/types";
import { FormSheet, Group, FieldRow, MenuRow, DeleteRow } from "../shared/FormSheet";
import { FolderKanban, Tag, Calendar } from "../shared/icons";
import { TargetGlyph, PulseGlyph } from "../shared/glyphs";
import { fileableGoals } from "../bigger/reach";
import { titleCase } from "../shared/casing";
import { listInAreas, homeArea, keepIfTied, useWhenAreasChange } from "../shared/areaLinks";
import { useKeptDraft, useKeepDraft } from "../shared/keptDraft";
import DraftNote from "../shared/DraftNote";
import { DateChipsRow } from "../shared/DateChips";

// THE PROJECT SHEET ON THE SHEET BAR (2026-09-02, the form sheets after the
// task sheet): the name as the row, Status, Back On when it is on hold, Area
// and Goal as values that open the dropdown, Delete as the last group.
export default function ProjectSheet({ mode, categories, goals = [], initial, onSave, onDelete, onCancel }: {
  mode: "new" | "edit"; categories: Category[]; goals?: Goal[]; initial?: Partial<ProjectData>;
  // LIFE-F-17 (2026-09-05): a save that resolves false is a write that did
  // not land, and the sheet takes its latch back instead of sitting on
  // "Saving" for good with the draft trapped behind Cancel.
  onSave: (d: ProjectData) => void | Promise<boolean | void>; onDelete?: () => void; onCancel: () => void;
}) {
  // M048 / fine:55: a new project's fields are kept as they are typed, with their time. A title handed in is a new start, not a draft,
  // and a project started from an Area or a goal has a draft of its own, so one from elsewhere cannot move it.
  const draft = useKeptDraft<{ title: string; status: ProjectStatus; category: string; goalId: string; holdUntil: string; due: string }>("haigen.project.draft.v1" + [initial?.category, initial?.goalId].filter(Boolean).map((x) => ":" + x).join(""), mode === "new" && !initial?.title);
  // Shown in Title Case and saved in Title Case (Dave 2026-10-05): a project named "create ai financial advisor" reads right here.
  const [title, setTitle] = useState(draft.v.title ?? (initial?.title ? titleCase(initial.title) : ""));
  const [status, setStatus] = useState<ProjectStatus>(draft.v.status ?? initial?.status ?? "active");
  const [category, setCategory] = useState<string>(draft.v.category ?? initial?.category ?? "");
  const [goalId, setGoalId] = useState<string>(draft.v.goalId ?? initial?.goalId ?? "");
  // PICK 20: a hold with no end is a project that disappeared.
  const [holdUntil, setHoldUntil] = useState<string>(draft.v.holdUntil ?? initial?.holdUntil ?? "");
  // UP-CORE-18 (2026-09-05): the day this is due. Optional, and empty is the
  // normal state: most projects are work, not deadlines.
  const [due, setDue] = useState<string>(draft.v.due ?? initial?.due ?? "");
  const [touched, setTouched] = useState(false);
  // B12's fix (MoneyFlow's Account/Payday sheets), generalized: Save creates
  // a project, so two taps created two. The first valid tap latches.
  const [saving, setSaving] = useState(false);
  // LIFE-F-26 (2026-09-05): this menu offered every goal, achieved and
  // dropped included, and filing a project under one of those put it under a
  // goal that no longer counts, so it read as unfiled on its category page.
  // The goal it is already under stays listed so the value still resolves.
  const goalOptions = fileableGoals(goals, initial?.goalId);
  // THE GOAL MENU FOLLOWS THE AREA, BOTH WAYS (Dave 2026-10-22, shared/areaLinks): with an Area it lists the goals tied to it (None on
  // top, the one already under stays listed); with none, picking a goal brings its Area in; and changing the Area sends a goal that no
  // longer fits back to None. The row itself stays while any goal exists, so an Area with no goals says None rather than losing the row.
  const chosenAreas = category ? [category] : [];
  const goalsHere = listInAreas(goalOptions, (g) => g.data.tags, chosenAreas, goalId);
  const pickGoal = (id: string) => {
    setGoalId(id);
    if (!id || category) return;
    const home = homeArea(goalOptions.find((g) => g.id === id)?.data.tags, categories.map((c) => c.id));
    if (home) setCategory(home);
  };
  useWhenAreasChange(chosenAreas, (chosen) => {
    const next = keepIfTied(goalId, goalOptions, (g) => g.data.tags, chosen);
    if (next !== goalId) setGoalId(next);
  });
  useKeepDraft(draft, { title, status, category, goalId, holdUntil, due });
  const cancel = () => { draft.spend(); onCancel(); }; // the explicit discard; a tap outside keeps it
  const valid = title.trim().length > 0;
  const save = () => {
    if (!valid) { setTouched(true); return; }
    if (saving) return;
    setSaving(true);
    const r = onSave({ title: titleCase(title.trim()), status, category: category || undefined, goalId: goalId || undefined, holdUntil: status === "on_hold" && holdUntil ? holdUntil : undefined, due: due || undefined });
    // BRAIN-F-09 (2026-09-05): a parent whose write THROWS unlatches too; the
    // false branch only ever covered parents that already caught for themselves.
    void Promise.resolve(r).then((ok) => { if (ok === false) setSaving(false); else draft.spend(); }, () => setSaving(false));
  };
  return (
    <FormSheet title={mode === "new" ? "New Project" : "Edit Project"} onCancel={cancel} onDismiss={onCancel} onSave={save} saveDisabled={!valid} saveLabel={saving ? "Saving" : "Save"}>
      <DraftNote at={draft.at} />
      <Group label="Project">
        <FieldRow tone="indigo" glyph={<FolderKanban className="ic" />} value={title} onChange={setTitle} placeholder="e.g. Q3 launch plan"
          ariaLabel="Project title" why={touched && !valid ? "Add a title." : null} right={false} />
      </Group>
      <Group label="State">
        <MenuRow tone="orange" glyph={<PulseGlyph />} label="Status" value={status} ariaLabel="Status"
          options={PROJECT_STATES.map((s) => ({ value: s, label: PROJECT_META[s].label }))} onPick={(v) => setStatus(v as ProjectStatus)} />
        {status === "on_hold" && (
          <DateChipsRow tone="sky" glyph={<Calendar className="ic" />} label="Back On" optional value={holdUntil} onChange={setHoldUntil} ariaLabel="When it comes back" dateLabel="Back on" clearable />
        )}
        {/* UP-CORE-18 (2026-09-05): a project could hold a status, an order,
            a goal and a hold date, and no deadline at all, so "3 of 8 left,
            due Friday" was arithmetic the app had every number for and no
            date to do it against. */}
        <DateChipsRow tone="orange" glyph={<Calendar className="ic" />} label="Due" optional value={due} onChange={setDue} ariaLabel="When it is due" dateLabel="Due" clearable />
      </Group>
      {status === "on_hold" && <div className="input-hint xs-note">The day it comes back. A hold with no date is a project that disappeared.</div>}
      {(categories.length > 0 || goalOptions.length > 0) && (
        <Group label="Where" optional>
          {categories.length > 0 && (
            <MenuRow tone="blue" glyph={<Tag className="ic" />} label="Area" value={category} ariaLabel="Area" off={category === ""}
              options={[{ value: "", label: "None" }, ...categories.map((c) => ({ value: c.id, label: c.data.name, dot: c.data.color as string }))]}
              onPick={setCategory} />
          )}
          {goalOptions.length > 0 && (
            <MenuRow tone="red" glyph={<TargetGlyph />} label="Goal" value={goalId} ariaLabel="Goal" off={goalId === ""}
              options={[{ value: "", label: "None" }, ...goalsHere.map((g) => ({ value: g.id, label: titleCase(g.data.title) }))]}
              onPick={pickGoal} />
          )}
        </Group>
      )}
      {mode === "edit" && onDelete && (
        <Group className="xs-actions"><DeleteRow label="Delete Project" onClick={onDelete} /></Group>
      )}
    </FormSheet>
  );
}
