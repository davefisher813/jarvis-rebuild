import { KindGlyph } from "../shared/anatomy";
import { NAME_FIELD } from "../shared/nameField";
import { lineCase, liftTitle } from "../shared/casing";
import { minutesLabel } from "../shared/duration";
import { createPortal } from "react-dom";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { own, rowDoor } from "../shared/rowDoor";
import { MEASURE_KINDS, MEASURE_LABEL, unitsFor, defaultUnit, TIME_UNITS, COND_FORMATS, COND_LABEL, type CondBlock, type CondFormat, type Exercise, type MeasureKind, type SetEntry, type Workout } from "./types";
import { EQUIPMENT_KINDS, EQUIPMENT_LABEL, EQUIPMENT_NOTE, COUNTED_LABEL, asksCount, countsFor, defaultCount, loadStyleOf, cleanExerciseName, fixNameTypos, weightless, type Counted, type Equipment, type LoadStyle } from "./equipment";
import { condCap, condLength, mmss } from "./conditioning";
import { fieldsFor, formatSet, isUniformStrip } from "./measures";
import { uniformStrip, resizeStrip, applyToAll } from "./strip";
import { rampFor } from "./ramp";
import { lastSessionFor } from "./prs";
import { readGymSettings, rackFrom } from "./settings";
import SetStrip from "./SetStrip";
import Stepper from "../shared/Stepper";
import SheetBar from "../shared/SheetBar";
import { useKeptDraft, useKeepDraft } from "../shared/keptDraft";
import DraftNote from "../shared/DraftNote";
import HeadMenu from "../shared/HeadMenu";
import { Trash2, Dumbbell, Gauge, Timer, PersonStanding, Hourglass, Flame, Shuffle, StickyNote, Link2, ArrowUp } from "../shared/icons";
import { STEP_AFTER } from "./progression";
import { searchLibrary, newExerciseKey, type LibraryEntry } from "./library";
import { MUSCLE_GROUPS, MUSCLE_LABEL, type MuscleGroup } from "./muscles";
import { adoptStarter, starterEntries, type Adoption } from "./libraryView";
import { normalizeExerciseName } from "./starterLibrary";

// The count row in the user's language, never "How many" (Dave, 2026-08-15).
const countLabel = (kind: MeasureKind): string => {
  if (kind === "done") return "Times";
  if (kind === "time_faster" || kind === "distance_time") return "Attempts";
  return "Sets";
};

// REST IS A MENU (2026-09-14, the reference editor's "Rest between sets"
// and Stepper's own rule: chips or a menu for a value with a preset set).
// A stepper from 0 in fifteens was the wrong control for 2:00. A rest the
// presets do not name (an older 0:45) stays offered as itself.
const REST_PRESETS = [0, 60, 90, 120, 180, 300];
function restOptions(current: number): { value: string; label: string }[] {
  const all = REST_PRESETS.includes(current) ? REST_PRESETS : [...REST_PRESETS, current].sort((a, b) => a - b);
  return all.map((s) => ({ value: String(s), label: s === 0 ? "Off" : mmss(s) }));
}

// A clock block as the sheet's five fields (2026-10-04), shared by the opening
// state and by picking a created lift, so a clock set on one reads back the
// same on the other.
function condFields(cond?: CondBlock): { format: CondFormat | null; min: number; interval: number; rest: number; rounds: number } {
  return {
    format: cond?.format ?? null,
    min: cond && (cond.format === "amrap" || cond.format === "for_time") ? Math.round(cond.capSec / 60) : 12,
    interval: cond?.intervalSec ?? (cond?.format === "tabata" ? 20 : 60),
    rest: cond?.restSec ?? 10,
    rounds: cond?.rounds ?? (cond?.format === "tabata" ? 8 : 10),
  };
}

function freshTarget(kind: MeasureKind): { w?: number; r?: number; v?: number; t?: number } {
  const fresh: { w?: number; r?: number; v?: number; t?: number } = {};
  for (const f of fieldsFor(kind)) fresh[f.key] = f.key === "r" ? 8 : 0;
  return fresh;
}

// THE ROW'S TILE (Fewer Buttons, Dave 2026-09-02: "Add a little color or
// something to the exercise page too"). Each row of the table leads with
// the glyph that names it in a coloured tile, iOS Settings' own anatomy
// (shared/anatomy's .row-ico and the nav-tile palette), one hue per row so
// the eye lands on Clock or Rest without reading. Colour on the tile only;
// the words stay in the row's ink.
function Tile({ tone, children }: { tone: string; children: ReactNode }) {
  return <div className={"row-ico nav-tile-" + tone}>{children}</div>;
}

// Any exercise, in the user's words. The kind carries its own direction, so a
// sprint and a plank are both "time" without a separate which-way-wins toggle.
//
// ONE EDITOR, NOT TWO -- D1 (Training Catalog V2, approved 2026-08-31).
// Dave: "What purpose does the quick set up serve? It makes no sense having
// that and the sets section underneath." The strip is the ONLY editor now:
// a summary row on top speaks the whole plan, and its Edit All Sets
// steppers write count / reps / weight across every chip at once
// (resizeStrip / applyToAll). A new exercise opens with the bulk editor
// expanded so creation stays as fast as the old convenience section ever
// was; that section and its Generate button are gone.
//
// A GROUPED TABLE, NOT A FORM OF PILLS (Fewer Buttons, Dave 2026-09-02:
// "the workout exercise modal has way too many pills as well. I also hate
// the entire design it looks outdated now compared to the rest of the
// app"; picked "iOS grouped rows, value on the right"). Counted on his
// screenshot: nine kind chips, five clock chips, a filler chip, eight
// muscle chips, plus a stepper card and a switch card. Every chip row is
// one row now that states its current value, and the value opens a menu
// (shared/HeadMenu, the Tasks head's own dropdown). Four groups: Sets (the
// summary row, the bulk editor, the strip), Tracks (Measure, Clock, Muscle),
// In the Session (Rest Timer, Warm-Up Ramp, Filler), Note. The header is
// the ruled sheet bar (Cancel, the name, Save); Delete sits alone at the
// very bottom. The set strip keeps its chips, which he approved.
interface KeptExercise {
  name: string; kind: MeasureKind; unit: string | undefined; timeUnit: string; sets: SetEntry[]; note: string; exerciseKey: string | undefined; restSec: number;
  filler: boolean; ramp: boolean; stepAfter: 1 | 2; muscleGroup: MuscleGroup | undefined; equipment: Equipment | ""; counted: Counted | undefined; sided: boolean;
  condFormat: CondFormat | null; condMin: number; condInterval: number; condRest: number; condRounds: number;
}

export default function ExerciseSheet({ mode, initial, library, history, onSave, onDelete, onCancel, partner, onPairWith, alsoOnDay, record, onAdopt }: {
  mode: "new" | "edit";
  initial?: Exercise;
  /** THE EXERCISE LIBRARY (catalog §3.5): every exercise name ever used,
   *  offered as autocomplete while typing. Optional -- a caller with no
   *  library yet (or a context where it does not apply) just gets a plain
   *  name field, same as before the library existed. */
  library?: LibraryEntry[];
  /** LAST TIME, D2: finished workouts, for the per-chip "Last: 250 × 3"
   *  reference lines. Optional -- with no history the sheet just plans. */
  history?: Workout[];
  onSave: (e: Omit<Exercise, "id">) => void;
  onDelete?: () => void;
  onCancel: () => void;
  /** Health Push E (H-24): who this exercise is grouped with today, as a
   *  name or names, and the door to the day's own Group With picker. Both
   *  absent on a new exercise and on a day with nothing else to pair. */
  partner?: string | null;
  onPairWith?: () => void;
  /** WHERE A MID-SESSION ADD LANDS (Dave 2026-09-17: "when I add a new
   *  exercise during a workout it doesn't save. It also doesn't allow me to
   *  pair with another one").
   *
   *  Catalog §3.10 says an add mid-session does not touch the program, and
   *  that is still a real thing to want -- one-off accessory work you are
   *  never doing again. But it was the ONLY thing on offer, so the lift lived
   *  inside one session and nowhere else: it could not be paired (a pair is a
   *  program construct the live screen reads off the day) and it was not in
   *  the library until the workout was finished. Now the sheet asks, with the
   *  common answer already chosen. Absent when there is no day to add to. */
  alsoOnDay?: { dayName: string; value: boolean; onChange: (v: boolean) => void };
  /** A LIFT ADDED TO A FINISHED SESSION (2026-10-04). A saved workout has no
   *  clock to start, rest to ring or ramp to offer, and no note field to put
   *  a line in, so those rows are not drawn: they were accepted here and
   *  dropped on save. What the record does keep (the strip, the measure, the
   *  equipment and the muscle) stays. */
  record?: boolean;
  /** THE CATALOG IN THE TYPEAHEAD (Dave 2026-10-17: the stock exercises in
   *  search-as-you-type). With it, the name's suggestions reach the preloaded
   *  catalog after the athlete's own, and a starter picked there is adopted
   *  the way a picker adopts one: a fresh key, its primary on the Muscle row,
   *  and its primary and secondaries handed to the flow's one door. The
   *  adoption goes AFTER onSave, so whatever the caller's save writes for
   *  the lift (its seed, its equipment) is in the store first and the door
   *  only fills in what the catalog adds. Never on a pick alone: Cancel
   *  leaves nothing behind. Absent, the catalog is not offered here, since a
   *  starter picked with no way back to the flow would be a lift with no
   *  muscles (the same reason LibraryPickSheet.onAdopt is required). */
  onAdopt?: (adopted: Adoption[]) => void;
}) {
  // M048 / fine:55 (Dave, 22 December 2026): a new exercise's setup is kept as it is filled in, with its time. One opened on a name he
  // typed or picked is already a start of its own.
  const kept = useKeptDraft<KeptExercise>("haigen.exercise.draft.v1", mode === "new" && !initial);
  const [name, setName] = useState(kept.v.name ?? initial?.name ?? "");
  const [kind, setKind] = useState<MeasureKind>(kept.v.kind ?? initial?.kind ?? "weight_reps");
  const [unit, setUnit] = useState<string | undefined>(kept.at !== null ? kept.v.unit : initial?.unit ?? defaultUnit(initial?.kind ?? "weight_reps"));
  const [timeUnit, setTimeUnit] = useState<string>(kept.v.timeUnit ?? initial?.timeUnit ?? "min");
  const [sets, setSets] = useState<SetEntry[]>(kept.v.sets ?? initial?.sets ?? uniformStrip(3, { r: 8 }));
  const [note, setNote] = useState(kept.v.note ?? initial?.note ?? "");
  const [touched, setTouched] = useState(false);
  const [armDelete, setArmDelete] = useState(false);
  // The stable identity (catalog §3.5): carried forward when the athlete
  // picks a library suggestion, kept as-is when editing an exercise that
  // already had one, and minted fresh on save otherwise.
  const [exerciseKey, setExerciseKey] = useState<string | undefined>(kept.v.exerciseKey ?? initial?.exerciseKey);
  const [nameFocused, setNameFocused] = useState(false);
  const [restSec, setRestSec] = useState(kept.v.restSec ?? initial?.restSec ?? 0);
  const [filler, setFiller] = useState(kept.v.filler ?? !!initial?.filler);
  const [ramp, setRamp] = useState(kept.v.ramp ?? !!initial?.ramp);
  // One good workout or two before a step up, per lift (System Pick "step" B).
  const [stepAfter, setStepAfter] = useState<1 | 2>(kept.v.stepAfter ?? initial?.stepAfter ?? STEP_AFTER);
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | undefined>(kept.v.muscleGroup ?? initial?.muscleGroup);
  // EQUIPMENT AND READING (2026-09-14), two rows where there was one. The
  // initial value runs through loadStyleOf, so an exercise saved under the
  // old single menu -- including the two options that were never equipment --
  // opens with the right answer already in both rows.
  const [equipment, setEquipment] = useState<Equipment | "">(kept.v.equipment ?? (initial ? (loadStyleOf(initial).equipment ?? "") : ""));
  const [counted, setCounted] = useState<Counted | undefined>(kept.v.counted ?? (initial ? loadStyleOf(initial).counted : undefined));
  // THE REPS AXIS (2026-09-16, Dave: "you cannot tell me the module that
  // renders when you click on an exercise has everything you need... I still
  // don't see enough options with various weight loading"). He is right: the
  // live session's own sheet has asked this since this morning and the sheet
  // that PLANS the exercise never did, so a lift could be set up here and
  // still be wrong about its reps until it was corrected at the rack.
  const [sided, setSided] = useState<boolean>(kept.v.sided ?? (initial ? !!loadStyleOf(initial).sided : false));
  const loadStyle: LoadStyle = {
    ...(equipment ? { equipment } : {}),
    ...(counted ? { counted } : {}),
  };
  // Picking the equipment moves the reading to that equipment's own default,
  // so choosing Dumbbells says "Each Hand" without a second tap and choosing
  // Assisted flips the whole lift's direction of progress on its own. The
  // athlete can still override it on the row below, where one exists.
  const pickEquipment = (e: Equipment | "") => {
    setEquipment(e);
    setCounted(e ? defaultCount(e) : undefined);
  };
  // Part 3 wave 2: the rest after a full round of the group this belongs to.
  const [roundRestSec, setRoundRestSec] = useState(initial?.roundRestSec ?? 0);
  // THE CONDITIONING BLOCK (ruled 2026-09-01, built 2026-09-02). Off means
  // this is a strip; a format makes it a clock. The kind follows the format
  // (an AMRAP scores rounds, a For Time scores time, EMOM and Tabata count
  // the intervals they complete), so the athlete never has to know that.
  const cf0 = condFields(initial?.cond);
  const [condFormat, setCondFormat] = useState<CondFormat | null>(kept.v.condFormat ?? cf0.format);
  const [condMin, setCondMin] = useState<number>(kept.v.condMin ?? cf0.min);
  const [condInterval, setCondInterval] = useState<number>(kept.v.condInterval ?? cf0.interval);
  const [condRest, setCondRest] = useState<number>(kept.v.condRest ?? cf0.rest);
  const [condRounds, setCondRounds] = useState<number>(kept.v.condRounds ?? cf0.rounds);
  useKeepDraft(kept, { name, kind, unit, timeUnit, sets, note, exerciseKey, restSec, filler, ramp, stepAfter, muscleGroup, equipment, counted, sided, condFormat, condMin, condInterval, condRest, condRounds });
  const condBlock: CondBlock | null = condFormat ? {
    format: condFormat,
    capSec: condCap(condFormat, { minutes: condMin, intervalSec: condFormat === "tabata" ? condInterval : condFormat === "emom" ? condInterval : undefined, restSec: condRest, rounds: condRounds }),
    ...(condFormat === "emom" || condFormat === "tabata" ? { intervalSec: condInterval, rounds: condRounds } : {}),
    ...(condFormat === "tabata" ? { restSec: condRest } : {}),
  } : null;
  const pickFormat = (f: CondFormat | null) => {
    setCondFormat(f);
    if (f === "tabata") { setCondInterval(20); setCondRest(10); setCondRounds(8); }
    if (f === "emom") { setCondInterval(60); setCondRounds(10); }
    if (f === "for_time") { setKind("time_faster"); setUnit("sec"); }
    else if (f) { setKind("rounds"); setUnit(undefined); }
  };

  // HIS OWN FIRST, THEN THE CATALOG (2026-10-17), five in all. The catalog's
  // entries are the pickers' own (libraryView.starterEntries: only the ones he
  // has not got, by name or alias). A starter whose name is exactly what was
  // typed stays offered, unlike his own: typing "Bench Press" in full is
  // exactly when the tap that brings its muscles is wanted.
  const typed = name.trim().toLowerCase();
  const suggestions = library && nameFocused && typed.length > 0
    ? [
      ...searchLibrary(library, name, 5, readGymSettings().hiddenKeys ?? []).filter((s) => s.name.toLowerCase() !== typed),
      ...(onAdopt ? starterEntries(library).filter((s) => s.name.toLowerCase().includes(typed)) : []),
    ].slice(0, 5)
    : [];
  /** The starter the last pick adopted, held until Save. */
  const pendingAdopt = useRef<Adoption | null>(null);

  // ONE EDITOR (D1): the count and target rows write straight into the
  // strip. The strip itself is out only when it has something to show that
  // the rows cannot: an edit of a plan that already varies by set.
  const [stripOpen, setStripOpen] = useState(mode === "edit" && !isUniformStrip(kind, sets));
  // REORDER IS A MODE (Health Preview): the strip's grips come out from the
  // group's own Reorder pill and go away on Done.
  const [reorderSets, setReorderSets] = useState(false);
  // Form rows land their tap on their own field (Dave 2026-09-15: "I want all rows clickable").
  const nameRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLInputElement>(null);
  // The note the last suggestion pick wrote, so a second pick can tell it from
  // one the athlete typed.
  const pickedNote = useRef("");
  const toggleStrip = () => { setStripOpen((o) => !o); setReorderSets(false); };

  // Picking a suggestion carries kind, unit and the last-used target forward
  // (catalog §3.5) -- exactness, not just proximity, is what stops the fork.
  const pickSuggestion = (picked: LibraryEntry) => {
    // A starter becomes the athlete's exercise here exactly as it does in a
    // picker (libraryView.adoptStarter): a fresh key the sheet saves under,
    // and the catalog's primary on the Muscle row. The write waits for Save.
    const adoption = picked.starter ? adoptStarter(picked) : null;
    pendingAdopt.current = adoption;
    const entry = adoption ? adoption.entry : picked;
    if (adoption) setMuscleGroup(adoption.cls.primary[0]);
    setName(entry.name);
    setKind(entry.kind);
    setUnit(entry.unit ?? defaultUnit(entry.kind));
    if (entry.timeUnit) setTimeUnit(entry.timeUnit);
    setExerciseKey(entry.exerciseKey);
    if (entry.lastSets.length > 0) {
      setSets(entry.lastSets.map((s) => ({ ...s, id: `${s.id}p` })));
    }
    // A lift made on the library page carries what its sheet planned
    // (2026-10-04): the strip, rest, ramp, filler, note and clock. The sheet
    // that made it showed all of them, and this is where they take effect.
    // A typed note is the athlete's, so only a blank one is filled.
    const plan = entry.plan;
    if (plan) {
      if (plan.sets?.length && entry.lastSets.length === 0) setSets(plan.sets.map((s) => ({ ...s, id: `${s.id}p` })));
      if (plan.timeUnit) setTimeUnit(plan.timeUnit);
    }
    // The session-side half is for a day or a live session, not a record.
    // 2026-10-05: only the fields the plan NAMES are applied. A plan holds no
    // zero rest, false flag or clock, so resetting the absent ones wiped what
    // the athlete had already set on the open sheet.
    if (plan && !record) {
      if (plan.restSec !== undefined) setRestSec(plan.restSec);
      if (plan.ramp) setRamp(true);
      if (plan.filler) setFiller(true);
      if (plan.cond) {
        const c = condFields(plan.cond);
        setCondFormat(c.format); setCondMin(c.min); setCondInterval(c.interval); setCondRest(c.rest); setCondRounds(c.rounds);
      }
      // The note an earlier pick put here is that pick's, not the athlete's:
      // it is replaced (or cleared) by the next pick, a typed one is kept.
      const prev = pickedNote.current;
      const next = plan.note ?? "";
      setNote((n) => (!n || n === prev ? next : n));
      pickedNote.current = next;
    }
    setNameFocused(false);
  };

  const pickKind = (k: MeasureKind) => {
    setKind(k);
    setUnit(defaultUnit(k));
    // A leftover weight or time should never ride along onto a new kind: the
    // strip regenerates uniformly, same count, the new kind's own fields.
    setSets((s) => uniformStrip(s.length, k === "done" ? {} : freshTarget(k)));
  };

  const units = unitsFor(kind);
  // The Weight field now takes its NAME and its INCREMENT from the equipment
  // (2026-09-14), so the row reads "Weight Per Hand" on dumbbells and
  // "Assistance" on an assist machine, and steps 10 on a stack and 2.5 on a
  // dip belt instead of 5 on everything.
  const fields = fieldsFor(kind, { ...loadStyle, unit });
  const noWeight = kind === "weight_reps" && weightless(loadStyle);
  const shownFields = noWeight ? fields.filter((f) => f.key !== "w") : fields;
  // A clock has no strip to plan: its plan is the format.
  const valid = name.trim().length > 0 && (sets.length > 0 || condBlock != null);

  // LAST TIME, D2: the same per-position reference the live session shows,
  // here as quiet planning context ("Last: 250 × 3" under each chip). Reads
  // the name as typed, so picking a library suggestion lights it up.
  // GYM-F-04 (2026-09-05): keyed, so renaming an exercise in the editor keeps
  // showing the same lift's real last session instead of going blank.
  const lastHit = history && readGymSettings().showLast && name.trim()
    ? lastSessionFor(history, { name: name.trim(), exerciseKey }, kind)
    : null;

  const draft: Exercise = {
    id: "draft", name: name.trim() || "Exercise", kind,
    ...(unit ? { unit } : {}),
    ...(kind === "distance_time" ? { timeUnit } : {}),
    sets,
  };
  const rampPreview = ramp ? rampFor(draft, rackFrom(readGymSettings())) : [];

  const save = () => {
    if (!valid) { setTouched(true); return; }
    // EQUIPMENT IS A PROPERTY, NOT PART OF THE NAME (Dave 2026-10-09, pass-off
    // item 5). "Chest Flys (Machine)" lands as "Chest Flys" with Machine as
    // its equipment, unless an equipment was picked on the sheet, which wins.
    // Only on a weighted lift, the one kind the sheet saves an equipment for,
    // so the word is never dropped without its answer being kept.
    // And a known misspelling is put right on the way in (pass-off item 6,
    // "Tri Entension"), whatever the kind.
    const split = kind === "weight_reps" ? cleanExerciseName(name.trim()) : { name: fixNameTypos(name.trim()) };
    const eq = equipment || split.equipment || "";
    const ct = equipment ? counted : split.equipment ? defaultCount(split.equipment) : counted;
    const emit = (name: string) => onSave({
      // CASED ON THE WAY IN (Dave 2026-09-17: "Case those too"). This is
      // where a name is minted or rewritten outright, so the record set
      // converges on the spelling the app draws rather than the app
      // redrawing a spelling the record set never agrees with.
      name: liftTitle(name.trim()), kind, sets: condBlock ? [] : sets,
      ...(unit ? { unit } : {}),
      ...(kind === "distance_time" ? { timeUnit } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      // A stable identity, never derived from the name: keep the one
      // carried from a picked suggestion or an edited exercise's own
      // key, else mint a fresh one now (catalog §3.5).
      exerciseKey: exerciseKey ?? newExerciseKey(),
      ...(restSec > 0 ? { restSec } : {}),
      ...(filler ? { filler: true } : {}),
      ...(ramp ? { ramp: true } : {}),
      ...(stepAfter === 1 && (kind === "weight_reps" || kind === "reps") ? { stepAfter: 1 as const } : {}),
      ...(muscleGroup ? { muscleGroup } : {}),
      ...(kind === "weight_reps" && eq ? { equipment: eq } : {}),
      // The reading rides with the equipment, and is saved even when it is
      // that equipment's default: a set logged today has to keep meaning
      // what it meant if the defaults are ever revised.
      ...(kind === "weight_reps" && ct ? { counted: ct } : {}),
      // Not gated on weight_reps: a bodyweight lift measured in reps alone is
      // exactly the case where per-side matters most (a pistol squat, a
      // single-arm row on a band).
      ...(sided ? { sided: true as const } : {}),
      ...(partner && roundRestSec > 0 ? { roundRestSec } : {}),
      ...(condBlock ? { cond: condBlock } : {}),
    });
    emit(split.name);
    kept.spend();
    // THE ADOPTION, IF THE STARTER IS STILL WHAT IS SAVED. A pick renamed to
    // something else, or moved off weight and reps, is the athlete's own lift
    // and no longer the catalog's, so the catalog's muscles do not follow it.
    // The Muscle row is his answer: it leads, and the catalog's secondaries
    // fill in behind it.
    const a = pendingAdopt.current;
    if (a && onAdopt && kind === "weight_reps" && (exerciseKey === a.seed.key)
      && normalizeExerciseName(split.name) === normalizeExerciseName(a.seed.name)) {
      const primary = muscleGroup ? [muscleGroup] : a.cls.primary;
      onAdopt([{ ...a, cls: { ...a.cls, primary, secondary: a.cls.secondary.filter((m) => !primary.includes(m)) } }]);
    }
  };

  return createPortal(
    <div className="sheet-scrim" onClick={onCancel}>
      <div className="card xs" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <SheetBar title={mode === "new" ? "New Exercise" : "Edit Exercise"} onCancel={() => { kept.spend(); onCancel(); }} onSave={save} saveDisabled={!valid} />
        <div className="sheet-form">
          <DraftNote at={kept.at} />
          {/* THE NAME is the first group, and it wears the same anatomy as
              the others (Dave 2026-09-02: "I don't like the way the container
              at the top of the exercise modal renders. Make it render like
              the rest design wise"): a caps label, a tile with the lift's own
              glyph in the gym's orange, the field as the row. */}
          <div className="grp xs-grp"><div className="eyebrow">Name</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div className="row xs-row" onClick={() => nameRef.current?.focus()}>
              <Tile tone="orange"><Dumbbell className="ic" /></Tile>
              <input
                ref={nameRef}
                className={"xs-input" + (touched && !name.trim() ? " input-error" : "")}
                {...NAME_FIELD}
                placeholder="Exercise Name"
                aria-label="Exercise name"
                value={name}
                // Typing (including renaming an existing exercise) never
                // touches exerciseKey -- a rename must keep the SAME history,
                // which is the entire bug the library exists to fix (catalog
                // §1.3). The key only ever changes by picking a suggestion.
                onChange={(e) => setName(e.target.value)}
                onFocus={() => setNameFocused(true)}
                onBlur={() => setTimeout(() => setNameFocused(false), 150)}
              />
            </div>
            {/* THE EXERCISE LIBRARY (catalog §3.5): offered the moment there is
                anything to match against. Picking one carries the EXACT name
                forward, which is what stops "Trap Bar Deadlift" and "Trap bar
                DL" from ever becoming two histories in the first place. */}
            {suggestions.map((s) => (
              // GYM-F-26 (2026-09-05): onMouseDown fires before the name
              // field's blur eats the row, which is why it is mouse-down and
              // not click. But it announced itself as a button with no key
              // path at all, so a keyboard or VoiceOver user could not pick a
              // suggestion. Enter and Space now do what the tap does.
              <div className="row xs-row" role="button" tabIndex={0} key={s.key}
                onMouseDown={() => pickSuggestion(s)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickSuggestion(s); } }}>
                <KindGlyph kind="gym" />
                <div className="row-grow">
                  <div className="conn-name truncate">{s.name}</div>
                  <div className="conn-meta">{MEASURE_LABEL[s.kind]}</div>
                </div>
              </div>
            ))}
          </div></div>
          {touched && !name.trim() && <div className="input-error xs-error">Add a name.</div>}

          {/* SETS (2026-09-14, to the reference editor): the count, the
              target and the unit are the rows, always out, and the per-set
              strip sits behind one Customize Individual Sets row. The old
              summary-plus-Edit-All-Sets toggle hid the three fields most
              edits are for behind a pill. The strip is still the one editor
              (D1): these rows write into it through resizeStrip and
              applyToAll, and the row says Uniform or Varies by Set. */}
          {!condBlock && (
            <>
              <div className="grp xs-grp">
                <div className="eyebrow">{countLabel(kind)}</div>
                {stripOpen && sets.length > 1 && (
                  <button type="button" className="see-all pill-action" onClick={() => setReorderSets((r) => !r)}>{reorderSets ? "Done" : "Reorder"}</button>
                )}
              </div>
              <div className="pad-x"><div className="card xs-group">
                <div className="row xs-row">
                  <div className="row-grow"><div className="conn-name">{countLabel(kind)}</div></div>
                  <Stepper value={sets.length} step={1} min={1} label={countLabel(kind)} onChange={(n) => setSets((s) => resizeStrip(s, n))} />
                </div>
                {kind !== "done" && shownFields.map((f) => (
                  <Fragment key={f.key}>
                    {/* EQUIPMENT COMES BEFORE WEIGHT (2026-09-14). It used to
                        sit two groups further down, under Tracks, which put
                        the thing that DEFINES what the weight means below the
                        weight itself: you typed 100 and only later said
                        whether that was a barbell's total, one dumbbell, or
                        one side of a machine. Reading down the group now goes
                        Sets, Reps, Equipment, Weight Per Hand, lb -- each row
                        making sense of the next. */}
                    {f.key === "w" && (
                      <>
                        <div className="row xs-row">
                          <div className="row-grow">
                            <div className="conn-name">Equipment</div>
                            {equipment && EQUIPMENT_NOTE(equipment) && <div className="conn-meta">{EQUIPMENT_NOTE(equipment)}</div>}
                          </div>
                          <HeadMenu variant="value" ariaLabel="Equipment" value={equipment} off={!equipment}
                            options={[{ value: "", label: "Not Set" }, ...EQUIPMENT_KINDS.map((k) => ({ value: k, label: EQUIPMENT_LABEL[k] }))]}
                            onPick={(v) => pickEquipment(EQUIPMENT_KINDS.includes(v as Equipment) ? (v as Equipment) : "")} />
                        </div>
                        {/* ONLY WHEN IT IS ACTUALLY A QUESTION. A weight stack
                            has exactly one reading, so it costs no row and no
                            tap; dumbbells and plate machines have two. */}
                        {asksCount(equipment || undefined) && (
                          <div className="row xs-row">
                            <div className="conn-name">Counted As</div>
                            <HeadMenu variant="value" ariaLabel="Counted as" value={counted ?? "total"}
                              options={countsFor(equipment || undefined).map((c) => ({ value: c, label: COUNTED_LABEL[c] }))}
                              onPick={(v) => setCounted(v as Counted)} />
                          </div>
                        )}
                        {/* AND WHAT THE REPS MEAN, which is the other half and
                            has never been askable here. Counted As says what
                            the WEIGHT is; this says whether 8 is 8 or 8 a
                            side.
                            A VALUE, NOT A SWITCH: every other row in this
                            group states its answer in the right slot
                            (Dumbbells, Each Hand, lb), and a bare toggle
                            would need a grey line under it explaining which
                            way is on -- which is the exact sentence this pass
                            is removing everywhere else. */}
                        <div className="row xs-row">
                          <div className="conn-name">Reps Count</div>
                          <HeadMenu variant="value" ariaLabel="Reps count" value={sided ? "side" : "both"}
                            options={[{ value: "both", label: "Both Sides" }, { value: "side", label: "Per Side" }]}
                            onPick={(v) => setSided(v === "side")} />
                        </div>
                      </>
                    )}
                    {/* SAY THE UNIT ONCE (2026-09-16, the polish handoff:
                        "Weight plus unit share a row; no redundant 'lb' under
                        label"). The unit was printed under the Weight label
                        AND again as the value of the Unit row directly below
                        it, so the sheet said lb twice in two rows -- and the
                        one that could be changed was the second. The row that
                        OWNS the unit keeps it; this one is the label alone. */}
                    <div className="row xs-row">
                      <div className="row-grow">
                        <div className="conn-name">{f.label}</div>
                      </div>
                      <Stepper value={sets.find((s) => !s.skipped)?.[f.key] ?? 0} step={f.step} label={f.label}
                        onChange={(n) => setSets((s) => applyToAll(kind, s, f.key, n))} />
                    </div>
                  </Fragment>
                ))}
                {/* A BAND HAS NO NUMBER. Its Weight row is gone rather than
                    sitting there at 0 asking to be filled in with a fiction;
                    the equipment chooser still has to be reachable, so it
                    stands on its own here. */}
                {noWeight && (
                  <div className="row xs-row">
                    <div className="row-grow">
                      <div className="conn-name">Equipment</div>
                      <div className="conn-meta">{EQUIPMENT_NOTE("band")}</div>
                    </div>
                    <HeadMenu variant="value" ariaLabel="Equipment" value={equipment}
                      options={[{ value: "", label: "Not Set" }, ...EQUIPMENT_KINDS.map((k) => ({ value: k, label: EQUIPMENT_LABEL[k] }))]}
                      onPick={(v) => pickEquipment(EQUIPMENT_KINDS.includes(v as Equipment) ? (v as Equipment) : "")} />
                  </div>
                )}
                {units.length > 1 && !noWeight && (
                  <div className="row xs-row">
                    <div className="conn-name">Unit</div>
                    <HeadMenu variant="value" ariaLabel="Unit" value={unit ?? units[0]!}
                      options={units.map((u) => ({ value: u, label: u }))} onPick={setUnit} />
                  </div>
                )}
                {kind === "distance_time" && (
                  <div className="row xs-row">
                    <div className="conn-name">Time Unit</div>
                    <HeadMenu variant="value" ariaLabel="Time unit" value={timeUnit}
                      options={TIME_UNITS.map((u) => ({ value: u, label: u }))} onPick={setTimeUnit} />
                  </div>
                )}
                {/* A DISCLOSURE ROW, NOT A BUTTON ON A ROW (Dave 2026-10-05, locked: no pill in a row). The row is the whole
                    control and its chevron turns to say open or shut. */}
                <div className="row xs-row" {...rowDoor(toggleStrip)} aria-expanded={stripOpen}>
                  <div className="row-grow">
                    <div className="conn-name">Customize Individual Sets</div>
                    <div className="conn-meta">{isUniformStrip(kind, sets) ? "Uniform" : "Varies by Set"}</div>
                  </div>
                  <div className={"chev chev-down" + (stripOpen ? " chev-open" : "")} />
                </div>
                {stripOpen && (
                  <div className="row xs-strip">
                    <SetStrip kind={kind} unit={unit} timeUnit={timeUnit} style={loadStyle} entries={sets} onChange={setSets} handles={reorderSets}
                      lastFor={lastHit ? (i) => (lastHit.sets[i] ? lineCase(`Last: ${formatSet(lastHit.fx, lastHit.sets[i]!)}`) : null) : undefined} />
                  </div>
                )}
              </div></div>
              {touched && sets.length === 0 && <div className="input-error xs-error">Add at least one set.</div>}
            </>
          )}

          {/* TRACKS: what a set records, whether a clock runs it, which
              muscle it feeds. Each a row whose value opens a menu. */}
          <div className="grp xs-grp"><div className="eyebrow">Tracks</div></div>
          <div className="pad-x"><div className="card xs-group">
            {!condBlock && (
              <div className="row xs-row">
                <Tile tone="blue"><Gauge className="ic" /></Tile>
                <div className="conn-name">Measure</div>
                <HeadMenu variant="value" ariaLabel="Measure" value={kind}
                  options={MEASURE_KINDS.map((k) => ({ value: k, label: MEASURE_LABEL[k] }))} onPick={(k) => pickKind(k as MeasureKind)} />
              </div>
            )}
            {/* THE CONDITIONING BLOCK (2026-09-02). A format turns the strip
                into a clock: the session offers Start the Clock instead of a
                set to log, and writes a receipt with round splits after. */}
            {!record && <div className="row xs-row">
              <Tile tone="green"><Timer className="ic" /></Tile>
              <div className="row-grow">
                <div className="conn-name">Clock</div>
                {/* The menu beside it already names the format, so the line
                    carries only the length (condLength, the receipt's own). */}
                {condBlock && <div className="conn-meta">{condLength(condBlock)}</div>}
              </div>
              <HeadMenu variant="value" ariaLabel="Clock" value={condFormat ?? "off"} off={!condFormat}
                options={[{ value: "off", label: "Off" }, ...COND_FORMATS.map((f) => ({ value: f, label: COND_LABEL[f] }))]}
                onPick={(v) => pickFormat(v === "off" ? null : (v as CondFormat))} />
            </div>}
            {(condFormat === "amrap" || condFormat === "for_time") && (
              <div className="row xs-row">
                <div className="row-grow"><div className="conn-name">{condFormat === "amrap" ? "Window" : "Time Cap"}</div><div className="conn-meta">{minutesLabel(condMin)}</div></div>
                <Stepper value={condMin} step={1} min={1} label="Minutes" onChange={setCondMin} />
              </div>
            )}
            {(condFormat === "emom" || condFormat === "tabata") && (
              <>
                <div className="row xs-row">
                  <div className="row-grow"><div className="conn-name">{condFormat === "emom" ? "Interval" : "Work"}</div><div className="conn-meta">{mmss(condInterval)}</div></div>
                  <Stepper value={condInterval} step={condFormat === "tabata" ? 5 : 15} min={5} label="Interval" onChange={setCondInterval} />
                </div>
                {condFormat === "tabata" && (
                  <div className="row xs-row">
                    <div className="row-grow"><div className="conn-name">Rest</div><div className="conn-meta">{mmss(condRest)}</div></div>
                    <Stepper value={condRest} step={5} min={5} label="Rest" onChange={setCondRest} />
                  </div>
                )}
                <div className="row xs-row">
                  <div className="row-grow"><div className="conn-name">Rounds</div><div className="conn-meta">{condRounds}</div></div>
                  <Stepper value={condRounds} step={1} min={1} label="Rounds" onChange={setCondRounds} />
                </div>
              </>
            )}
            {/* PUBLISHED RANGES, D13-C: set by hand, same doctrine as
                gameCategoryId and the Training Door -- the app never guesses a
                lift's muscle from its free-text name. None means the weekly
                hard-set row simply never claims this lift. */}
            <div className="row xs-row">
              <Tile tone="pink"><PersonStanding className="ic" /></Tile>
              <div className="row-grow">
                <div className="conn-name">Muscle</div>
              </div>
              <HeadMenu variant="value" ariaLabel="Muscle" value={muscleGroup ?? "none"} off={!muscleGroup}
                options={[{ value: "none", label: "None" }, ...MUSCLE_GROUPS.map((m) => ({ value: m, label: MUSCLE_LABEL[m] }))]}
                onPick={(v) => setMuscleGroup(v === "none" ? undefined : (v as MuscleGroup))} />
            </div>
            {/* EQUIPMENT MOVED OUT OF TRACKS (2026-09-14) and up beside the
                Weight row it defines. Tracks is for what a set RECORDS;
                equipment is what the recorded number MEANS, which belongs
                next to the number. */}
          </div></div>

          {/* IN THE SESSION: what the live screen does with this exercise. */}
          {!record && <>
          <div className="grp xs-grp"><div className="eyebrow">In This Workout</div></div>
          <div className="pad-x"><div className="card xs-group">
            {/* REST TIMER (catalog §4.3), optional and per-exercise. 0 means no
                timer offered in-session -- most "done" and reps work has none. */}
            {kind !== "done" && (
              <div className="row xs-row">
                <Tile tone="teal"><Hourglass className="ic" /></Tile>
                <div className="row-grow">
                  <div className="conn-name">Rest Timer</div>
                </div>
                <HeadMenu variant="value" ariaLabel="Rest Timer" value={String(restSec)} off={restSec === 0}
                  options={restOptions(restSec)} onPick={(v) => setRestSec(Number(v))} />
              </div>
            )}
            {/* THE RAMP (D3-A). Warm-up sets are DERIVED from the first working
                weight, never stored here: the plan stays the work, and editing
                the weight re-ramps for free. The preview below is the real
                derivation, so what it says is what the session offers. */}
            {kind === "weight_reps" && (
              <div className="row xs-row" onClick={() => setRamp((r) => !r)}>
                <Tile tone="yellow"><Flame className="ic" /></Tile>
                <div className="row-grow">
                  <div className="conn-name">Warm-Up Ramp</div>
                  {/* The preview is data, so it shows; Off needs no sentence. */}
                  {ramp && (
                    <div className="conn-meta">
                      {rampPreview.length ? lineCase(rampPreview.map((r) => formatSet(draft, r)).join(", ")) : "Nothing to Ramp at This Weight"}
                    </div>
                  )}
                </div>
                <div className={"switch" + (ramp ? "" : " off")} role="switch" aria-checked={ramp} aria-label="Warm-up ramp" tabIndex={0}
                  onClick={own(() => setRamp((r) => !r))} />
              </div>
            )}
            {/* PAIR WITH (Health Push E, H-24): who this one alternates with,
                and the door to the day's own Group With picker, so pairing no
                longer hides behind a long press on the day list. */}
            {onPairWith && (
              <div className="row xs-row" {...rowDoor(onPairWith)}>
                <Tile tone="teal"><Link2 className="ic" /></Tile>
                <div className="row-grow">
                  <div className="conn-name">Pair With</div>
                  {/* Unpaired says nothing (§AK). The row is the door to the picker, so its chevron says so. */}
                  {partner && <div className="conn-meta">{partner}</div>}
                </div>
                <div className="chev" />
              </div>
            )}
            {/* REST AFTER THE ROUND (Part 3 wave 2): only once the exercise
                is in a group. Off means the session rests after every set. */}
            {onPairWith && partner && (
              <div className="row xs-row">
                <Tile tone="teal"><Hourglass className="ic" /></Tile>
                <div className="row-grow">
                  <div className="conn-name">Rest After the Round</div>
                  <div className="conn-meta">{roundRestSec > 0 ? "Once Every Member Has Gone" : "Rest After Every Set"}</div>
                </div>
                <HeadMenu variant="value" ariaLabel="Rest After the Round" value={String(roundRestSec)} off={roundRestSec === 0}
                  options={restOptions(roundRestSec)} onPick={(v) => setRoundRestSec(Number(v))} />
              </div>
            )}
            {(kind === "weight_reps" || kind === "reps") && (
              <div className="row xs-row">
                <Tile tone="green"><ArrowUp className="ic" /></Tile>
                <div className="row-grow">
                  <div className="conn-name">Step Up After</div>
                  <div className="conn-meta">Every Set at the Top of the Range</div>
                </div>
                <HeadMenu variant="value" ariaLabel="Step Up After" value={String(stepAfter)}
                  options={[{ value: "2", label: "2 Workouts" }, { value: "1", label: "1 Workout" }]} onPick={(v) => setStepAfter(v === "1" ? 1 : 2)} />
              </div>
            )}
            {/* FILLER (catalog §4.2): offered during the rest of whatever it is
                paired with, instead of the athlete standing around. Pairing
                itself is set from the day list's long-press menu, once both
                exercises exist. */}
            <div className="row xs-row" onClick={() => setFiller((f) => !f)}>
              <Tile tone="purple"><Shuffle className="ic" /></Tile>
              <div className="row-grow">
                <div className="conn-name">Filler</div>
                <div className="conn-meta">Offered During a Pair's Rest</div>
              </div>
              <div className={"switch" + (filler ? "" : " off")} role="switch" aria-checked={filler} aria-label="Filler" tabIndex={0}
                onClick={own(() => setFiller((f) => !f))} />
            </div>
          </div></div>
          </>}

          {alsoOnDay && (
            <>
              <div className="grp xs-grp"><div className="eyebrow">Where It Lands</div></div>
              <div className="pad-x"><div className="card xs-group">
                <div className="row xs-row" onClick={() => alsoOnDay.onChange(!alsoOnDay.value)}>
                  <Tile tone="blue"><Dumbbell className="ic" /></Tile>
                  <div className="row-grow">
                    <div className="conn-name">{`Add to ${alsoOnDay.dayName}`}</div>
                    <div className="facts">
                      <span className="fact">{alsoOnDay.value ? "Kept for Next Time, Can Be Paired" : "This Workout Only"}</span>
                    </div>
                  </div>
                  <div className={"switch" + (alsoOnDay.value ? "" : " off")} role="switch" aria-checked={alsoOnDay.value}
                    aria-label="Add to the day" tabIndex={0} onClick={own(() => alsoOnDay.onChange(!alsoOnDay.value))} />
                </div>
              </div></div>
            </>
          )}

          {!record && <>
          <div className="grp xs-grp"><div className="eyebrow">Note</div></div>
          <div className="pad-x"><div className="card xs-group">
            <div className="row xs-row" onClick={() => noteRef.current?.focus()}>
              <Tile tone="graphite"><StickyNote className="ic" /></Tile>
              {/* Reference, never coaching: the app does not tell anyone how to lift. */}
              <input ref={noteRef} className="xs-input" placeholder="Optional" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div></div>
          </>}

          {mode === "edit" && onDelete && (
            // DELETE SITS ALONE AT THE VERY BOTTOM (ruled 2026-09-01). THE
            // PREVIEW IS THE SPEC: destructive text is bare red words, not
            // Cancel's grey pill with a warning sticker on it.
            <div className="pad-x xs-delete">
              {!armDelete
                ? <button className="btn btn-ghost-danger btn-block" onClick={() => setArmDelete(true)}><Trash2 className="ic" />Delete Exercise</button>
                : <button className="btn btn-danger btn-block" onClick={onDelete}>Tap Again to Confirm</button>}
            </div>
          )}
          {!(mode === "edit" && onDelete) && <div className="xs-foot" />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
