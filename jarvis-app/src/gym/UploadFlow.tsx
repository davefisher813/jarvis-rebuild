import { KindGlyph } from "../shared/anatomy";
import { PageHero } from "../core/CorePage";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AIService } from "../ai/AIService";
import { JARVIS_VOICE } from "../ai/voice";
import { EXTRACT_PROMPT, parseProgramExtract, cleanPastedText } from "./extract";
import { targetLine } from "./measures";
import { MEASURE_LABEL, type ProgramData, type Exercise } from "./types";
import ExerciseSheet from "./ExerciseSheet";
import { showToast } from "../shared/toast";
import { readWhole } from "../files/readWhole";
import BackPill from "../shared/BackPill";

const CHEV = (
  <div className="chev" />
);

// Upload a program (gym session 2). Photo/screenshot or pasted text -> the
// model extracts -> the user REVIEWS every piece before anything commits.
// The raw file is never retained: it is read, sent once, and dropped.
export default function UploadFlow({ ai, initialFile, onSave, onCancel }: {
  ai: AIService;
  // UP-PLAT-08 (2026-09-06): a file Chat's router already read as a workout.
  // Same contract as the schedule uploader: extraction starts on mount and
  // the person still reviews every line before anything is saved.
  initialFile?: File;
  onSave: (p: ProgramData) => void;
  onCancel: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<ProgramData | null>(null);
  const [fix, setFix] = useState<{ dayIdx: number; exIdx: number } | null>(null);

  const extract = async (message: Parameters<AIService["complete"]>[0][number], tier?: "chat") => {
    setBusy(true);
    try {
      // JARVIS_VOICE as the system prompt, same as every other AI surface
      // (voice.ts: "Any new AI feature MUST prepend this"). This call shipped
      // without one entirely, caught by the 2026-08-07 audit. Extraction
      // output is parsed, not prose, but the voice rules still bound whatever
      // the model writes into note fields.
      const out = await ai.complete([message], JARVIS_VOICE, { reads: [], ...(tier ? { tier } : {}) });
      const parsed = parseProgramExtract(out);
      if (!parsed) {
        showToast({ error: true, message: "Couldn't Read That · Try a Clearer Photo" });
        return;
      }
      setDraft(parsed);
    } catch {
      showToast({ error: true, message: "Couldn't Reach HAiGEN · Try Again" });
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File) => {
    try {
      const read = await readWhole(EXTRACT_PROMPT, file);
      await extract(read.message, read.tier);
    } catch {
      showToast({ error: true, message: /^image\//.test(file.type) ? "Couldn't Open That Image \u00b7 Try Another File" : "Couldn't Open That File \u00b7 Try Another One" });
    }
  };

  // Once, on the file this flow was opened with (see initialFile above).
  const seeded = useRef(false);
  useEffect(() => {
    if (!initialFile || seeded.current) return;
    seeded.current = true;
    void onFile(initialFile);
  }, [initialFile]);

  // ---- review ----
  // Extraction always produces one week (extract.ts): a coach's sheet or
  // text is not a photo of a set strip, so the model still speaks the
  // simple sets+target vocabulary, expanded into real strips on the way in.
  // Weeks are something the athlete adds afterward, once the plan is theirs.
  if (draft) {
    const week = draft.weeks[0];
    const days = week?.days ?? [];
    const fixing: Exercise | null = fix ? days[fix.dayIdx]?.exercises[fix.exIdx] ?? null : null;
    return (
      <>
        <div className="screen ruled health-ruled">
          <div className="nav-bar">
            <BackPill label="Upload a Program" onClick={() => setDraft(null)} />
            <div className="nav-title" />
          </div>
          <PageHero className="hero-under-bar" title={draft.name} lead="What was read from your program, ready to check." />
          {/* Derived and conditional: this line changes what the user does
              (check before saving), so the NUDGE earns its place -- but it
              names the job, not the gesture (Dave 2026-08-22: no directions
              in the app unless essential). Editability shows through the
              rows themselves. */}
          <div className="pad-x"><div className="card pad">
            <div className="conn-name">What I Read · Fix Anything</div>
          </div></div>
          {days.map((day, di) => (
            <div key={day.id}>
              {/* One head grammar across the gym pages (reformat 2026-08-31). */}
              <div className="sh2 sh2-quiet"><span className="t">{day.name}</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {day.exercises.map((e, ei) => (
                  <div className="row" role="button" tabIndex={0} key={e.id} onClick={() => setFix({ dayIdx: di, exIdx: ei })}>
                    <KindGlyph kind="gym" />
                    <div className="row-grow">
                      <div className="conn-name truncate">{e.name}</div>
                      {/* Two facts, the separator drawn by CSS (§AM F2/F3,
                          2026-09-26). The plan is the reading, so it wears
                          the reading hue the program's own rows give it
                          (GymFlow's exercise row); how it is measured is the
                          row's one grey. It stays a .conn-meta, which wraps
                          to two lines, rather than a one-line .facts: this
                          screen exists to check every number, and a pyramid's
                          full reading is longer than a row. */}
                      <div className="conn-meta">
                        <span className="fact cyan">{targetLine(e)}</span>
                        <span className="fact">{MEASURE_LABEL[e.kind]}</span>
                      </div>
                    </div>
                    {CHEV}
                  </div>
                ))}
              </div></div>
            </div>
          ))}
          <div className="pad-x sheet-actions">
            <button className="btn btn-primary btn-launch btn-block" onClick={() => onSave(draft)}>Looks Right, Save It</button>
            <button className="btn btn-secondary btn-block" onClick={onCancel}>Cancel</button>
          </div>
          <div className="screen-foot" />
        </div>
        {fixing && fix && week && (
          <ExerciseSheet
            mode="edit"
            initial={fixing}
            onSave={(d) => {
              const nextDays = days.map((day, di) => (di === fix.dayIdx
                ? { ...day, exercises: day.exercises.map((e, ei) => (ei === fix.exIdx ? { ...d, id: e.id } : e)) }
                : day));
              setDraft({ ...draft, weeks: [{ ...week, days: nextDays }] });
              setFix(null);
            }}
            onDelete={() => {
              const nextDays = days
                .map((day, di) => (di === fix.dayIdx ? { ...day, exercises: day.exercises.filter((_, ei) => ei !== fix.exIdx) } : day))
                .filter((day) => day.exercises.length > 0);
              setDraft({ ...draft, weeks: [{ ...week, days: nextDays }] });
              setFix(null);
            }}
            onCancel={() => setFix(null)}
          />
        )}
      </>
    );
  }

  // ---- source pick ----
  return createPortal(
    <div className="sheet-scrim" onClick={onCancel}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">Upload a Program</div></div>
        <div className="pad-x sheet-form">
          <input ref={fileRef} className="visually-hidden-input" type="file" accept="image/*"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
          <button className="btn btn-primary btn-launch btn-block" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? "Reading..." : "Photo or Screenshot"}
          </button>
          <div className="field">
            <div className="input-label">Or Paste It</div>
            <textarea className="input input-multiline" rows={5} placeholder="Paste the Program · a message or spreadsheet works" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <button className="btn btn-secondary btn-block" disabled={busy || !text.trim()}
            onClick={() => void extract({ role: "user", content: EXTRACT_PROMPT + "\n\nCONTENT:\n" + cleanPastedText(text.trim()).slice(0, 12000) })}>
            {busy ? "Reading..." : "Read the Pasted Text"}
          </button>
        </div>
        <div className="pad-x sheet-actions">
          <button className="btn btn-tertiary btn-block" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
