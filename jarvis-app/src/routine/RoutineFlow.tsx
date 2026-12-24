import { KindGlyph } from "../shared/anatomy";
import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "../shared/glyphs";
import { useRoutine, useOptionalStrands } from "../data/NotesProvider";
import type { Strand } from "../brain/strands/types";
import { lineCase, titleCase } from "../shared/casing";
import RowCtxAction from "../shared/RowCtxAction";
import { DEFAULT_ROUTINE, isOvernight, isWorkOutsideActive, defaultModeFor, freeOf, blendNote, MODE_LABEL, MODE_HELP, FREE_CHANNELS, type RoutineData, type ProtectedBlock, type BlockKind, type BlockMode, type FreeChannel } from "./types";
import { fmtTime } from "../schedule/calendar";
import { showToast } from "../shared/toast";
import { attemptWrite } from "../shared/guard";
import PageHeader from "../shared/PageHeader";
import { Head, Card, Row, Switch, Foot } from "../settings/kit";
import { FormSheet, Group, FieldRow, Strip, Note, ErrorLine, DeleteRow } from "../shared/FormSheet";
import { pressable } from "../shared/pressable";
import DeleteBlockSheet from "./DeleteBlockSheet";


// minutes-from-midnight <-> "HH:MM" for native time inputs.
function toHHMM(min: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, min));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
// BRAIN-F-25 (2026-09-05): the native time picker's Clear hands back "", and
// the old parser read that as 0, so clearing Wake Up set 12:00 AM and the
// planner started the day at midnight. An empty box is not a time: null says
// "nothing was picked" and every field below keeps the minutes it had.
function minutesOf(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

// --- Protected time (Phase 2) helpers ---
const DOW_LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const DOW_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// 12-hour label for a minutes value, via the shared calendar formatter.
function label12(min: number): string { const t = fmtTime(toHHMM(min)); return `${t.time} ${t.ap}`; }

// Human summary of the selected days: "Every day", "Weekdays", "Weekends", or
// a short list like "Mon Wed Fri".
function daysSummary(days: number[]): string {
  const s = [...new Set(days)].sort((a, b) => a - b);
  if (s.length === 7) return "Every day";
  if (s.length === 5 && [1, 2, 3, 4, 5].every((d) => s.includes(d))) return "Weekdays";
  if (s.length === 2 && s.includes(0) && s.includes(6)) return "Weekends";
  return s.map((d) => DOW_ABBR[d]).join(" ");
}

interface FormState { id: string | null; label: string; startMin: number; endMin: number; days: number[]; kind: BlockKind; soft: boolean; location: string; mode: BlockMode | null; free: FreeChannel[] }
interface Preset { label: string; startMin: number; endMin: number; days: number[]; kind: BlockKind; soft?: boolean }
// One-tap starting points. Every field stays editable after a preset is
// picked. Grown 2026-08-09 (Dave: the routine "does not account for times
// people eat, when they like to work, when they do hobbies"): all three
// meals and a hobby slot, each carrying its kind so the AI knows what the
// time IS, not just that it is taken. Meals and hobbies start flexible;
// gym and family start firm; every one of those is a tap to flip.
const PRESETS: Preset[] = [
  { label: "Breakfast", startMin: 7 * 60 + 30, endMin: 8 * 60, days: [0, 1, 2, 3, 4, 5, 6], kind: "meal", soft: true },
  { label: "Lunch", startMin: 12 * 60, endMin: 13 * 60, days: [1, 2, 3, 4, 5], kind: "meal", soft: true },
  { label: "Dinner", startMin: 18 * 60, endMin: 19 * 60, days: [0, 1, 2, 3, 4, 5, 6], kind: "meal", soft: true },
  { label: "Gym", startMin: 6 * 60, endMin: 7 * 60, days: [1, 3, 5], kind: "gym" },
  { label: "Family", startMin: 18 * 60, endMin: 19 * 60 + 30, days: [0, 1, 2, 3, 4, 5, 6], kind: "family" },
  { label: "Deep Work", startMin: 9 * 60, endMin: 11 * 60, days: [1, 2, 3, 4, 5], kind: "focus" },
  { label: "Hobby", startMin: 19 * 60 + 30, endMin: 20 * 60 + 30, days: [2, 4], kind: "hobby", soft: true },
  { label: "Commute", startMin: 8 * 60, endMin: 8 * 60 + 40, days: [1, 2, 3, 4, 5], kind: "commute" },
  { label: "Errands", startMin: 14 * 60, endMin: 16 * 60, days: [6], kind: "errand" },
];

const KINDS: { k: BlockKind; label: string }[] = [
  { k: "meal", label: "Meal" }, { k: "gym", label: "Gym" }, { k: "hobby", label: "Hobby" },
  { k: "family", label: "Family" }, { k: "focus", label: "Focus" }, { k: "errand", label: "Errand" },
  // Commute is the block almost everyone has twice a day and JARVIS could not
  // describe (2026-08-21). It is also, for the Student template, every drive
  // to practice: forty-five minutes where a parent's mouth and ears are free.
  { k: "commute", label: "Commute" }, { k: "work", label: "Work Hours" }, { k: "other", label: "Other" },
];

function pbId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return "pb_" + crypto.randomUUID();
  return "pb_" + Math.random().toString(36).slice(2);
}

// Phase 1 routine editor. Active hours (wake/sleep) set the planner's window;
// work hours give the AI context for sequencing. Lives in the Brain tab under
// "How You Live". Protected Time blocks are added and edited on the form
// sheet, same as any other record; only the top Save persists the whole
// routine, blocks included.
export default function RoutineFlow({ onBack, focusId, onFocusConsumed }: { onBack: () => void; focusId?: string; onFocusConsumed?: () => void }) {
  const routine = useRoutine();
  const [data, setData] = useState<RoutineData>(DEFAULT_ROUTINE);
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);

  // BRAIN-F-12 (2026-09-05): one failed read used to leave every field on
  // this page disabled for good, with no message and no way to retry.
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let on = true;
    setLoadFailed(false);
    routine.get()
      .then((r) => { if (on) { setData(r); savedRef.current = r; setLoaded(true); } })
      .catch(() => { if (!on) return; setLoadFailed(true); showToast({ error: true, message: "Couldn't Load · Check Your Connection" }); });
    return () => { on = false; };
  }, [routine, attempt]);

  const set = (patch: Partial<RoutineData>) => {
    setData((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  // Protected-time editor state. `form` is the block being added or edited on
  // the sheet, or null when it is closed. Saving a block only patches local
  // `data`: the top Save button persists it, same as every other field here.
  const [form, setForm] = useState<FormState | null>(null);
  const blocks = data.protectedBlocks ?? [];
  // Shown in time order (2026-08-28): the stored array is insertion order,
  // which turns into a shuffled list the moment two blocks are added out of
  // sequence. A day-shaped list reads at a glance; an insertion-order one
  // makes you check every row's time to find the one you came for.
  const sortedBlocks = [...blocks].sort((a, b) => a.startMin - b.startMin);
  const formValid = !!form && form.label.trim() !== "" && form.endMin > form.startMin && form.days.length > 0;

  const openAdd = () => setForm({ id: null, label: "", startMin: 12 * 60, endMin: 13 * 60, days: [1, 2, 3, 4, 5], kind: "other", soft: false, location: "", mode: null, free: [] });
  const openEdit = (b: ProtectedBlock) => setForm({ id: b.id, label: b.label, startMin: b.startMin, endMin: b.endMin, days: [...b.days], kind: b.kind ?? "other", soft: !!b.soft, location: b.location ?? "", mode: b.mode ?? null, free: b.free ?? [] });
  // Landing straight in the block someone tapped (2026-08-28). A tap on a
  // protected block anywhere else in the app hands its id here; once the
  // routine has loaded, that block's own sheet opens itself instead of
  // making the person scroll the whole list to find it again. One-shot: the
  // ref guards against reopening if they close the sheet and the id is still
  // sitting in props.
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!loaded || !focusId || focusedRef.current) return;
    const b = blocks.find((x) => x.id === focusId);
    if (!b) return;
    focusedRef.current = true;
    openEdit(b);
    // One-shot: tell the parent this id has done its job, so a later visit
    // to Routine that does not come from tapping a block (the hub row, a
    // second look at the whole list) opens on the list, not back on Gym.
    onFocusConsumed?.();
     
  }, [loaded, focusId, blocks]);
  const applyPreset = (p: Preset) => setForm((f) => ({ id: f?.id ?? null, label: p.label, startMin: p.startMin, endMin: p.endMin, days: [...p.days], kind: p.kind, soft: !!p.soft, location: f?.location ?? "", mode: null, free: [] }));
  const toggleDay = (d: number) => setForm((f) => (f ? { ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort((a, b) => a - b) } : f));
  // Shared by Save and Duplicate: the block the current form describes,
  // wearing whichever id it is given.
  const blockFromForm = (f: FormState, id: string): ProtectedBlock => ({
    id, label: f.label.trim(), startMin: f.startMin, endMin: f.endMin,
    days: [...f.days].sort((a, b) => a - b), kind: f.kind,
    ...(f.soft ? { soft: true } : {}),
    // Only an EXPLICIT choice is stored. Leaving it alone keeps the block on
    // its kind's default, which is what almost everyone should do.
    ...(f.mode ? { mode: f.mode } : {}),
    // 2026-10-05: the EFFECTIVE mode, not the stored one. A Commute or Gym
    // block is Can Blend by default, so f.mode stays null while the channel
    // chips are live; testing f.mode dropped every channel choice on save.
    ...((f.mode ?? defaultModeFor(f.kind, f.label)) === "blends" && f.free.length ? { free: f.free } : {}),
    ...(f.location.trim() ? { location: f.location.trim() } : {}),
  });
  // BRAIN-F-06 (2026-09-05, fork option A). A block used to be edited into
  // local state and left there until the header Save, while the very same
  // sheet on Today and Schedule saves the moment you tap (ScheduleFlow.tsx
  // :928-940). So the S5 deep link landed people in a sheet that looked like
  // every other immediate-save sheet in the app, and Back threw the change
  // away in silence: "Duplicated Gym" with nothing saved, a block deleted
  // that came back on Back and vanished for good on Save.
  //
  // Blocks now write through routine.save on the tap. The hour fields keep
  // their two-stage model (the header Save), so a block write must not carry
  // half-typed hours to the server: it merges onto the last PERSISTED
  // routine, which savedRef holds.
  const savedRef = useRef<RoutineData>(DEFAULT_ROUTINE);
  // C-62 (Astra, 2026-09-12): LEARNED RHYTHMS. The routine and energy facts
  // JARVIS watched, each with an Update Routine that moves the matching
  // block to the hour the fact names (a training band moves the gym block,
  // a work band the focus block) or adds one when there is none. Receipt
  // with Undo. Optional store, optional head.
  const strandsSvc = useOptionalStrands();
  const [rhythms, setRhythms] = useState<Strand[]>([]);
  useEffect(() => {
    if (!strandsSvc) return;
    let on = true;
    strandsSvc.list()
      .then((all) => { if (on) setRhythms(all.filter((s) => s.data.status === "active" && s.data.source === "watched" && (s.data.category === "routine" || s.data.category === "energy") && typeof s.data.evidence?.[0]?.a === "number")); })
      .catch(() => { /* the head simply does not render */ });
    return () => { on = false; };
  }, [strandsSvc]);
  const rhythmKind = (s: Strand): BlockKind => (s.data.derivation === "training_window" ? "gym" : s.data.derivation === "email_window" ? "work" : "focus");
  const rhythmHour = (s: Strand): number => Math.max(0, Math.min(23, Math.round(s.data.evidence?.[0]?.a ?? 0)));
  const rhythmFact = (s: Strand): string => {
    const n = s.data.evidence?.length ?? 0;
    const one = n === 1;
    const unit = s.data.derivation === "training_window" ? (one ? "session" : "sessions") : s.data.derivation === "email_window" ? (one ? "email day" : "email days") : (one ? "day" : "days");
    return lineCase(`${n} ${unit}`);
  };
  const updateRoutine = async (s: Strand) => {
    const kind = rhythmKind(s);
    const startMin = rhythmHour(s) * 60;
    const before = blocks;
    const hit = blocks.find((b) => (b.kind ?? "other") === kind);
    const next: ProtectedBlock[] = hit
      ? blocks.map((b) => (b.id === hit.id ? { ...b, startMin, endMin: startMin + Math.max(30, b.endMin - b.startMin) } : b))
      : [...blocks, { id: pbId(), label: kind === "gym" ? "Gym" : kind === "work" ? "Email" : "Deep Work", startMin, endMin: startMin + 180, days: [1, 2, 3, 4, 5], kind }];
    if (!(await writeBlocks(next))) return;
    const t = fmtTime(toHHMM(startMin));
    showToast({
      message: `${hit ? hit.label : kind === "gym" ? "Gym" : kind === "work" ? "Email" : "Deep Work"} ${hit ? "moved to" : "added at"} ${t.time} ${t.ap}`,
      actionLabel: "Undo",
      onAction: () => void writeBlocks(before),
    });
  };
  const writeBlocks = async (next: ProtectedBlock[]): Promise<boolean> => {
    const before = blocks;
    setData((d) => ({ ...d, protectedBlocks: next }));
    const base: RoutineData = { ...savedRef.current, protectedBlocks: next };
    const ok = await attemptWrite(() => routine.save(base));
    if (!ok) { setData((d) => ({ ...d, protectedBlocks: before })); return false; }
    savedRef.current = base;
    return true;
  };

  const commitForm = async () => {
    if (!form || !formValid) return;
    const block = blockFromForm(form, form.id ?? pbId());
    const next = form.id ? blocks.map((b) => (b.id === form.id ? block : b)) : [...blocks, block];
    // The sheet stays open on a failure, with the typing still in it.
    if (!await writeBlocks(next)) return;
    setForm(null);
  };
  // Duplicate (2026-08-28, Dave: "seamlessly adjust things on the fly"). Two
  // variants of one block - Gym at 6 AM Mon/Wed/Fri and a different Gym at 8
  // AM Saturday - used to mean typing the whole thing twice. This clones
  // whatever the form currently says (so a tweak made before duplicating
  // rides along) as a NEW block and leaves the original exactly as it was.
  const duplicateForm = async () => {
    if (!form || !formValid) return;
    const block = blockFromForm(form, pbId());
    if (!await writeBlocks([...blocks, block])) return;
    setForm(null);
    // True now: the toast follows the write, not the local edit.
    showToast({ message: `Duplicated ${block.label}` });
  };
  // Delete Block asks first (Dave 2026-10-01): a confirm sheet, then an Undo
  // after. This is the id being asked about.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const removeBlock = async (id: string) => {
    setConfirmDelete(null);
    const gone = blocks.find((b) => b.id === id);
    const next = blocks.filter((b) => b.id !== id);
    if (!await writeBlocks(next)) return;
    setForm(null);
    if (!gone) return;
    showToast({
      message: "Block deleted",
      actionLabel: "Undo",
      onAction: () => void writeBlocks([...next, gone]),
    });
  };

  // A failed save must never look like a dead button (audit 2026-07-30): on
  // any failure the user gets told and Save stays live to retry.
  const save = async () => {
    try {
      await routine.save(data);
      savedRef.current = data;
      setDirty(false);
      // The button's word flips from Save to Saved with nothing else changing; say it (Dave 2026-10-05, the review).
      showToast({ message: "Routine Saved" });
    } catch {
      showToast({ error: true, message: "Couldn't Save · Check Your Connection" });
    }
  };

  // Soft, non-blocking notes. They never turn red, never block Save: they just
  // confirm JARVIS understood an unusual setup. Shown only when relevant.
  const overnight = isOvernight(data);
  const workOutside = isWorkOutsideActive(data);

  return (
    <div className="screen ruled">
      <PageHeader
        title="Your Routine"
        lead="The shape of a normal day, so plans land where they fit."
        back="Brain"
        onBack={onBack}
        // Something to save rides the bar, in reach however far down he is; nothing to save stands beside the name.
        {...(dirty && loaded ? { actions: <button className="nav-action-text" onClick={() => void save()}>Save</button> }
          : { headActions: <button className="nav-action-text" disabled>{loaded ? "Saved" : "Save"}</button> })}
      />

      {/* A BUTTON NEVER STANDS ALONE IN A BOX (Dave 2026-10-05, rule 12). The retry sat by itself in a grey plate. The
          read failing is a thing to say, so the card keeps its own words, as the Schedule's load failure does. */}
      {loadFailed && !loaded && (
        <div className="pad-x"><div className="card list-card-ruled">
          <div className="empty-state">
            <div className="t-body">Couldn't Load Your Routine</div>
            <button className="btn btn-secondary" onClick={() => setAttempt((n) => n + 1)}>Try Again</button>
          </div>
        </div></div>
      )}

      <Head label="Active Hours" />
      <Card>
        <Row icon="morning" label="Wake Up"><input type="time" className="set-field set-field-well set-field-time" aria-label="Wake up" value={toHHMM(data.wakeMin)} disabled={!loaded} onChange={(e) => { const v = minutesOf(e.target.value); if (v != null) set({ wakeMin: v }); }} /></Row>
        <Row icon="sleep" label="Sleep"><input type="time" className="set-field set-field-well set-field-time" aria-label="Sleep" value={toHHMM(data.sleepMin)} disabled={!loaded} onChange={(e) => { const v = minutesOf(e.target.value); if (v != null) set({ sleepMin: v }); }} /></Row>
      </Card>
      {overnight && <Foot>Overnight · HAiGEN Plans the Day</Foot>}

      <Head label="Work Hours" />
      <Card>
        <Row icon="work" label="Work Starts"><input type="time" className="set-field set-field-well set-field-time" aria-label="Work starts" value={toHHMM(data.workStartMin)} disabled={!loaded} onChange={(e) => { const v = minutesOf(e.target.value); if (v != null) set({ workStartMin: v }); }} /></Row>
        <Row icon="work" label="Work Ends"><input type="time" className="set-field set-field-well set-field-time" aria-label="Work ends" value={toHHMM(data.workEndMin)} disabled={!loaded} onChange={(e) => { const v = minutesOf(e.target.value); if (v != null) set({ workEndMin: v }); }} /></Row>
      </Card>
      {workOutside && <Foot>Work Hours Outside Active Hours · Fine</Foot>}

      {/* THE SECTION'S ACTION IS IN ITS HEAD (Dave 2026-10-05, locked: Add lives in the section head, never in a card and never
          at the foot of a list). With no blocks yet the head and its capsule are the whole section: a card holding nothing
          but an action is not drawn (rule 12). */}
      <div className="sh2 sh2-quiet">
        <span className="t">Protected Time</span>
        {/* "Add", not "Add Protected Time": the head already says what it adds, and the long label was crowding the
            title ("PROTECTED TI..." in light; Dave 2026-10-05, the review). */}
        <button type="button" className="see-all pill-action" aria-label="Add Protected Time" onClick={openAdd}>Add</button>
      </div>
      {/* CRAFTED, SO THE HEAD IS NOT LEFT HOLDING NOTHING (Dave 2026-10-05, D9): with no block yet, a glyph, a title and one
          warm line say what this holds, and the head's Add is the one capsule that fills it. */}
      {sortedBlocks.length === 0 && (
        <div className="empty-state empty-compact">
          <div className="empty-icon"><ShieldCheck className="ic" weight="regular" /></div>
          <div className="empty-title">Nothing Protected Yet</div>
          <div className="empty-sub">Time You Protect Stays Free of Tasks and Plans</div>
        </div>
      )}
      {sortedBlocks.length > 0 && <Card>
        {/* §AM (2026-09-26): the meta line is a facts line, so its separators
            are drawn by the stylesheet, not baked into a string. Flexible is
            the block's state word, not part of its name; the hours and the
            days are neutral times in small caps; the place is the one grey.
            The facts go straight into the Row's own .conn-meta, which wraps
            unclamped (components.css: a meta line built of facts has no
            clamp): a settings row shows every fact, and a one-line
            .facts cut the day list mid-word and dropped the place. */}
        {sortedBlocks.map((b) => (
          <Row
            key={b.id}
            lead={<KindGlyph kind="event" />}
            label={titleCase(b.label)}
            meta={
              <>
                {b.soft && <span className="fact st gray">Flexible</span>}
                <span className="fact date">{label12(b.startMin)} to {label12(b.endMin)}</span>
                <span className="fact date">{daysSummary(b.days)}</span>
                {b.location && <span className="fact">{b.location}</span>}
              </>
            }
            onClick={() => openEdit(b)}
            chev
          />
        ))}
      </Card>}

      {rhythms.length > 0 && (
        <>
          <Head label="Learned Rhythms" count={rhythms.length} />
          <Card>
            {rhythms.map((s) => (
              // Row tap (Dave 2026-09-15, "I want all rows clickable"): this page
              // has no strand sheet, so the row does its pill's verb, which
              // carries its own Undo.
              <div className="row" key={s.id} {...pressable(() => void updateRoutine(s))}>
                <KindGlyph kind="insight" />
                <div className="row-grow">
                  <div className="conn-name">{titleCase(s.data.text)}</div>
                  {/* Every rhythm here was watched (the list is filtered to
                      source "watched" under the Learned Rhythms head), so the
                      word said nothing; the count is the one grey. */}
                  <div className="facts"><span className="fact">{rhythmFact(s)}</span></div>
                </div>
                {/* NO PILL ON A ROW (Dave 2026-10-05, locked). The row's one verb is the tap; a suggestion is a row waiting on
                    a decision, so its moment has always come and it says the verb in one quiet word (RowCtxAction). */}
                <RowCtxAction when label="Update" ariaLabel={"Update Routine from " + titleCase(s.data.text)} onAct={() => void updateRoutine(s)} />
              </div>
            ))}
          </Card>
        </>
      )}

      <Head label="Weekends" />
      <Card>
        <Switch icon="calendar" label="Different on Weekends" on={!!data.weekendDifferent} onToggle={() => set({ weekendDifferent: !data.weekendDifferent })} ariaLabel="Different hours on weekends" />
      </Card>
      {/* THE TOGGLE IS ITS OWN CARD, AND THE TWO TIMES ARE THEIRS, as Active Hours is (Dave 2026-10-05, the review: a switch row
          and two time rows in one card, and the screen growing under the thumb with no rhythm). */}
      {data.weekendDifferent && (
        <Card>
          <Row icon="morning" label="Weekend Wake"><input type="time" className="set-field set-field-well set-field-time" aria-label="Weekend wake" value={toHHMM(data.weekendWakeMin ?? data.wakeMin)} disabled={!loaded} onChange={(e) => { const v = minutesOf(e.target.value); if (v != null) set({ weekendWakeMin: v }); }} /></Row>
          <Row icon="sleep" label="Weekend Sleep"><input type="time" className="set-field set-field-well set-field-time" aria-label="Weekend sleep" value={toHHMM(data.weekendSleepMin ?? data.sleepMin)} disabled={!loaded} onChange={(e) => { const v = minutesOf(e.target.value); if (v != null) set({ weekendSleepMin: v }); }} /></Row>
        </Card>
      )}

      <div className="screen-foot" />

      {form && (() => {
        const eff = form.mode ?? defaultModeFor(form.kind, form.label);
        const dflt = defaultModeFor(form.kind, form.label);
        return (
          <FormSheet
            title={form.id ? "Edit Block" : "New Block"}
            onCancel={() => setForm(null)}
            onSave={() => void commitForm()}
            saveDisabled={!formValid}
            saveLabel={form.id ? "Save Block" : "Add Block"}
          >
            {!form.id && (
              <Group label="Quick Add">
                <Strip>
                  {PRESETS.map((p) => (
                    <div {...pressable(() => applyPreset(p))} className="chip" key={p.label}>{p.label}</div>
                  ))}
                </Strip>
              </Group>
            )}
            <Group label="Name">
              <FieldRow ariaLabel="Name" placeholder="Gym · Lunch · Deep Work" value={form.label} onChange={(v) => setForm({ ...form, label: v })} />
            </Group>
            <Group label="When">
              <FieldRow label="From" type="time" ariaLabel="Start time" value={toHHMM(form.startMin)} onChange={(v) => { const m = minutesOf(v); if (m != null) setForm({ ...form, startMin: m }); }} />
              <FieldRow label="To" type="time" ariaLabel="End time" value={toHHMM(form.endMin)} onChange={(v) => { const m = minutesOf(v); if (m != null) setForm({ ...form, endMin: m }); }} />
            </Group>
            <ErrorLine text={form.endMin <= form.startMin ? "End must be after start" : null} />

            <Group label="What Is It">
              <Strip>
                {KINDS.map(({ k, label: kl }) => (
                  <div {...pressable(() => setForm({ ...form, kind: k }))} className={"chip" + (form.kind === k ? " active" : "")} key={k} aria-pressed={form.kind === k}>{kl}</div>
                ))}
              </Strip>
            </Group>

            {/* WHAT HAPPENS IN THIS BLOCK (2026-08-21, Dave: "should be able
                to edit any category like this... some people might be fine
                putting tasks during eating hours"). The default comes from the
                kind, so this only has to be touched by someone who disagrees
                with it. Picking the default back is the same as never having
                chosen: nothing is stored. */}
            <Group label="What Happens in This Block">
              <Strip>
                {(["holds", "protects", "blends"] as BlockMode[]).map((m) => (
                  <div {...pressable(() => setForm({ ...form, mode: m === dflt ? null : m }))}
                    className={"chip" + (eff === m ? " active" : "")}
                    key={m}
                    aria-pressed={eff === m}
                  >{MODE_LABEL[m]}</div>
                ))}
              </Strip>
              <Note>{MODE_HELP[eff]}</Note>
              {eff === "blends" && (
                <>
                  <Strip>
                    {FREE_CHANNELS.map((c) => {
                      const on = (form.free.length ? form.free : freeOf({ kind: form.kind })).includes(c);
                      return (
                        <div {...pressable(() => {
                            const cur = form.free.length ? form.free : freeOf({ kind: form.kind });
                            const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c];
                            // Never let it reach zero: a block with nothing
                            // free can never receive anything, which is a
                            // dead setting wearing a live control.
                            setForm({ ...form, free: next.length ? next : cur });
                          })}
                          className={"chip" + (on ? " active" : "")}
                          key={c}
                          aria-pressed={on}
                        >{c === "mouth" ? "Mouth" : c === "hands" ? "Hands" : "Ears"}</div>
                      );
                    })}
                  </Strip>
                  {/* Says what the chosen channels mean (2026-10-04), not one
                      fixed line for every choice. */}
                  <Note>{blendNote(form.free.length ? form.free : freeOf({ kind: form.kind }))}</Note>
                </>
              )}
            </Group>

            <Group label="Where">
              <FieldRow ariaLabel="Location" placeholder="Cortland YMCA · home office (optional)" value={form.location} onChange={(v) => setForm({ ...form, location: v })} />
            </Group>

            <Group label="Flexible">
              {/* Row tap (Dave 2026-09-15): the row flips its switch. */}
              <div className="row xs-row" onClick={() => setForm({ ...form, soft: !form.soft })}>
                <div className="conn-name">Kept Clear When Possible</div>
                <div
                  className={"switch" + (form.soft ? "" : " off")}
                  role="switch"
                  aria-checked={form.soft}
                  aria-label="Flexible block"
                  tabIndex={0}
                  onClick={(e) => { e.stopPropagation(); setForm({ ...form, soft: !form.soft }); }}
                  onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setForm({ ...form, soft: !form.soft }); } }}
                />
              </div>
              <Note>Off Means Never</Note>
            </Group>

            <Group label="Days">
              <Strip>
                {DOW_LETTER.map((ltr, d) => (
                  <div {...pressable(() => toggleDay(d))} className={"chip" + (form.days.includes(d) ? " active" : "")} key={d} aria-pressed={form.days.includes(d)} aria-label={DOW_ABBR[d]}>{ltr}</div>
                ))}
              </Strip>
            </Group>

            {form.id && (
              <>
                <button type="button" className="btn btn-tertiary btn-block" disabled={!formValid} onClick={() => void duplicateForm()}>Duplicate as New Block</button>
                <DeleteRow label="Delete Block" onClick={() => setConfirmDelete(form.id!)} />
              </>
            )}
          </FormSheet>
        );
      })()}
      {confirmDelete && blocks.some((b) => b.id === confirmDelete) && (
        <DeleteBlockSheet
          block={blocks.find((b) => b.id === confirmDelete)!}
          onDelete={() => void removeBlock(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
