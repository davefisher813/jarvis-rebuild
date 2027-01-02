import { useState } from "react";
import { COLOR_GROUPS, swatchName, CATEGORY_KINDS, KIND_LABEL, type ColorSlot, type CategoryKind } from "../types";
import { suggestKind } from "../kinds";
import { useKeptDraft, useKeepDraft } from "../../shared/keptDraft";
import DraftNote from "../../shared/DraftNote";
import { catIcon, ICON_GROUPS } from "../icons";
import { FormSheet, Group, MenuRow, SwitchRow, Strip, DeleteRow, ErrorLine, fieldDoor } from "../../shared/FormSheet";
import { FolderGlyph, ClockGlyph, MoonGlyph } from "../../shared/glyphs";
import { LineGlyph } from "../../shared/lineIcons";
import { Check } from "../../shared/icons";

export interface CategoryDraft {
  name: string;
  color: ColorSlot;
  icon: string;
  kind: CategoryKind;
  season?: "paused";
  workHours?: boolean;
  private?: boolean;
}

// THE AREA SHEET ON THE SHEET BAR (2026-09-02, the last form sheets). The
// name row's tile IS the area as it will look (the picked icon in the
// picked colour), so the two grids below change something he can see
// while he picks. Kind is a menu; the org settings are switches; colour
// and icon stay grids (grouped, 2026-08-21: twenty-four in one grid is
// unscannable), as strips of their group.
export default function CategorySheet({
  mode,
  initial,
  onSave,
  onDelete,
  deleteCost,
  onCancel,
}: {
  mode: "new" | "edit";
  initial?: Partial<CategoryDraft>;
  // BRAIN-F-09 and SHELL-F-11 (2026-09-05): a parent that writes hands back
  // whether the write landed, so the Saving latch can let go when it did not.
  // false unlatches the Save button so the edit can be tried again; anything
  // else (including the void a test double returns) keeps the latch, because
  // on success this sheet is on its way off screen.
  onSave: (draft: CategoryDraft) => void | Promise<boolean | void>;
  onDelete?: () => void;
  // BRAIN-F-10 (2026-09-05): what the delete actually costs, in the caller's
  // own count ("Untags 14 tasks, 3 notes"). Shown on the armed step, where it
  // can still change the answer; absent when nothing is tagged.
  deleteCost?: string | null;
  onCancel: () => void;
}) {
  // M048 / fine:55: a new area's fields are kept as they are picked, with their time.
  const draft = useKeptDraft<{ name: string; color: ColorSlot; icon: string; kind: CategoryKind }>("haigen.area.draft.v1", mode === "new" && !initial?.name);
  const [name, setName] = useState(draft.v.name ?? initial?.name ?? "");
  const [delArmed, setDelArmed] = useState(false);
  const [color, setColor] = useState<ColorSlot>(draft.v.color ?? initial?.color ?? "blue");
  const [icon, setIcon] = useState<string>(draft.v.icon ?? initial?.icon ?? "folder");
  // Kind defaults from the name (never silently written; saving makes it real).
  const [kind, setKind] = useState<CategoryKind>(draft.v.kind ?? initial?.kind ?? suggestKind(initial?.name ?? ""));
  const [season, setSeason] = useState<"paused" | undefined>(initial?.season);
  const [workHours, setWorkHours] = useState(!!initial?.workHours);
  const [hidden, setHidden] = useState(!!initial?.private);
  const [touched, setTouched] = useState(false);
  // B12's fix (MoneyFlow's Account/Payday sheets), generalized: Save creates
  // an area, so two taps created two. The first valid tap latches.
  const [saving, setSaving] = useState(false);

  useKeepDraft(draft, { name, color, icon, kind });
  const cancel = () => { draft.spend(); onCancel(); }; // the explicit discard; a tap outside keeps it
  const valid = name.trim().length > 0;
  const save = () => {
    if (!valid) {
      setTouched(true);
      return;
    }
    if (saving) return;
    setSaving(true);
    // BRAIN-F-09 and SHELL-F-11 (2026-09-05): saving was latched true with
    // nothing to set it back, so a write that failed left the button reading
    // "Saving" forever and every further tap was swallowed by the guard above.
    // Cancel was the only way out and it took the edit with it. Unlatch when
    // the parent's write did not land instead.
    const r = onSave({
      name: name.trim(),
      color,
      icon,
      kind,
      // Org settings only mean something on an org category; leaving org
      // clears them so a paused Work category cannot haunt a renamed one.
      season: kind === "org" ? season : undefined,
      workHours: kind === "org" ? workHours : undefined,
      // Off is written as false: an absent field is not cleared by a merge.
      private: hidden || (initial?.private ? false : undefined),
    });
    void Promise.resolve(r).then((ok) => { if (ok === false) setSaving(false); else draft.spend(); }, () => setSaving(false));
  };

  return (
    <FormSheet title={mode === "new" ? "New Area" : "Edit Area"} onCancel={cancel} onDismiss={onCancel} onSave={save} saveDisabled={!valid} saveLabel={saving ? "Saving" : "Save"}>
      <DraftNote at={draft.at} />
      <Group label="Area">
        <div className="row xs-row xs-row-name" {...fieldDoor}>
          <div className={"row-ico cat-bg-" + color}>{catIcon(icon)}</div>
          <input className={"xs-input" + (touched && !valid ? " input-error" : "")} placeholder="Area Name" aria-label="Area name"
            value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <MenuRow tone="graphite" glyph={<FolderGlyph />} label="Kind" value={kind} ariaLabel="Kind"
          options={CATEGORY_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} onPick={(v) => setKind(v as CategoryKind)} />
      </Group>
      <ErrorLine text={touched && !valid ? "Add an area name." : null} />
      {kind === "org" && (
        <Group label="Season">
          {/* Paused = suggestions leave it alone until you wake it.
              Bills never pause; a low month cannot silence rent. */}
          {/* WHAT THE SWITCH DOES, NOT A STATUS (2026-10-05, the review: "Paused" over "In Season" said two opposite things). The title
              is the action and the grey line under it is always the same sentence; both tiles are the one neutral graphite, since a
              colour here meant nothing. */}
          <SwitchRow tone="graphite" glyph={<MoonGlyph />} label="Pause This Area" meta="Suggestions Leave It Alone"
            on={season === "paused"} onToggle={() => setSeason(season === "paused" ? undefined : "paused")} ariaLabel="Paused" />
          <SwitchRow tone="graphite" glyph={<ClockGlyph />} label="Follow My Work Hours" meta="Only Suggest in Work Hours"
            on={workHours} onToggle={() => setWorkHours((w) => !w)} ariaLabel="Work hours" />
        </Group>
      )}
      {/* fine:96. What it does, in the row's one grey line: the area's own page and the day still show everything in it. */}
      <Group label="Privacy">
        <SwitchRow tone="graphite" glyph={<LineGlyph name="lock" />} label="Private Area" meta="Kept Out of Search and AI"
          on={hidden} onToggle={() => setHidden((h) => !h)} ariaLabel="Private area" />
      </Group>
      <Group label="Color">
        {COLOR_GROUPS.map((g) => (
          <Strip plain key={g.label}>
            <div className="pick-fam">{g.label}</div>
            <div className="swatch-pick">
              {g.slots.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={"swatch cat-bg-" + s + (s === color ? " sel" : "")}
                  aria-label={swatchName(s)}
                  aria-pressed={s === color}
                  onClick={() => setColor(s)}
                >{s === color && <Check className="ic" aria-hidden="true" />}</button>
              ))}
            </div>
          </Strip>
        ))}
      </Group>
      <Group label="Icon">
        {ICON_GROUPS.map((g) => (
          <Strip plain key={g.label}>
            <div className="pick-fam">{g.label}</div>
            <div className="icon-pick">
              {g.keys.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={"icpick" + (k === icon ? " sel" : "")}
                  aria-label={k}
                  aria-pressed={k === icon}
                  onClick={() => setIcon(k)}
                >
                  {catIcon(k)}
                </button>
              ))}
            </div>
          </Strip>
        ))}
      </Group>
      {/* Armed two-tap (2026-08-09): deleting a category orphans every
          task, note, and project tagged with it, and it fired on ONE tap
          of a red button. Same pattern as Redo Setup. */}
      {mode === "edit" && onDelete && (
        <Group className="xs-actions">
          <DeleteRow label={delArmed ? "Tap Again to Delete" : "Delete Area"} onClick={() => { if (delArmed) { onDelete(); } else { setDelArmed(true); } }} />
          {delArmed && deleteCost && <div className="input-help">{deleteCost}</div>}
        </Group>
      )}
    </FormSheet>
  );
}
