import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import { useState } from "react";
import { draftStore } from "../../shared/draftStore";
import type { CheckInEntry, CheckInEnergy, CheckInMood } from "../types";
import { clockOf } from "../meds";
import { ENERGY_WORDS, MOOD_WORDS, checkInLine } from "../checkin";
import { pressable } from "../../shared/pressable";
import RowShell from "../../brain/RowShell";
import RowSheet from "../../brain/RowSheet";
import BackPill from "../../shared/BackPill";

// CHECK IN (2026-09-14, the reference's Energy and Mood check-in; Dave: "Do
// all of this"). Two words and a note, nothing scored. Energy and mood are
// words a person picks, never a number, so nothing here can feed a
// correlation surface or a composite (D11's rule on mood stands: this is a
// log, and it is read back only as itself). Skip is a real answer.
const NOTE_DRAFT = draftStore("jarvis.checkin.note.draft.v1");

export default function CheckInScreen({ today, onLog, onUndo, onBack, backLabel = "Health" }: {
  today: (CheckInEntry & { pending?: boolean })[];
  onLog: (d: { energy?: CheckInEnergy; mood?: CheckInMood; note?: string }) => void;
  onUndo?: (entry: CheckInEntry) => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  const [energy, setEnergy] = useState<CheckInEnergy | undefined>(undefined);
  const [mood, setMood] = useState<CheckInMood | undefined>(undefined);
  // The note survives a kill or a back (the Logging Standard, rule 8); the Save that logs it spends it.
  const [note, setNoteState] = useState(() => NOTE_DRAFT.read());
  const setNote = (v: string) => { setNoteState(v); NOTE_DRAFT.write(v); };
  const [open, setOpen] = useState<(CheckInEntry & { pending?: boolean }) | null>(null);
  const valid = !!energy || !!mood || note.trim().length > 0;
  const submit = () => {
    if (!valid) return;
    onLog({ ...(energy ? { energy } : {}), ...(mood ? { mood } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
    setEnergy(undefined);
    setMood(undefined);
    setNote("");
    NOTE_DRAFT.clear();
  };
  const rows = [...today].sort((a, b) => b.data.at - a.data.at);
  const chips = <T extends string>(name: string, words: { value: T; label: string }[], value: T | undefined, pick: (v: T | undefined) => void) => (
    <div className="field">
      <div className="input-label">{name}</div>
      <div className="chip-row chip-wrap-row" role="group" aria-label={name}>
        {words.map((w) => (
          <div key={w.value} {...pressable(() => pick(value === w.value ? undefined : w.value))} className={"chip" + (value === w.value ? " active" : "")} aria-pressed={value === w.value}>{w.label}</div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="Check In" lead="How you are feeling, in a tap or two." />
      <div className="pad-x"><div className="card pad">
        <div className="p3-q">How Are You Feeling?</div>
        {chips("Energy", ENERGY_WORDS, energy, setEnergy)}
        {chips("Mood", MOOD_WORDS, mood, setMood)}
        <div className="field">
          <div className="input-label">Note</div>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" aria-label="Note"
            onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
        </div>
        <button className="btn btn-primary btn-block" disabled={!valid} onClick={submit}>Save Check In</button>
        <button className="btn btn-tertiary btn-block" onClick={onBack}>Skip Today</button>
      </div></div>
      {rows.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Today</span></div>
          <div className="pad-x"><div className="card list-card-ruled shell-rows">
            {rows.map((c) => {
              const undoable = !!onUndo && !c.pending;
              return (
                // CLEAN ROWS (Dave 2026-10-05, locked): Undo is the swipe-left and the answer on the sheet a tap opens,
                // not a capsule on the row. A check in still on its way to the store has no real id, so it has neither.
                <RowShell key={c.id} verb={undoable ? { label: "Undo", run: () => onUndo!(c) } : undefined}>
                  <div className="row" role="button" tabIndex={0} onClick={() => { if (undoable) setOpen(c); }} onKeyDown={(e) => { if (undoable && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setOpen(c); } }}>
                    <KindGlyph kind="health" />
                    <div className="row-grow">
                      <div className="conn-name">{checkInLine(c.data) ?? "Check In"}</div>
                      {/* A check in logged earlier is a neutral time, small caps
                          (§AM F5); cyan in Health means now, the live set. */}
                      <div className="facts"><span className="fact date">{clockOf(c.data.at)}</span>{c.data.note && (c.data.energy || c.data.mood) && <span className="fact">{c.data.note}</span>}</div>
                    </div>
                  </div>
                </RowShell>
              );
            })}
          </div></div>
        </>
      )}
      {open && onUndo && (
        <RowSheet eyebrow="Check In" text={checkInLine(open.data) ?? "Check In"} facts={<span className="fact date">{clockOf(open.data.at)}</span>}
          answers={[{ label: "Undo", onPick: () => onUndo(open) }]} onClose={() => setOpen(null)} />
      )}
      <div className="screen-foot" />
    </div>
  );
}
