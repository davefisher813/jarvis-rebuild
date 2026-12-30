import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import { useEffect, useRef, useState } from "react";
import { onPressKey } from "../../shared/pressable";
import BackPill from "../../shared/BackPill";
import { createPortal } from "react-dom";
import type { AIService } from "../../ai/AIService";
import { JARVIS_VOICE } from "../../ai/voice";
import { readWhole } from "../../files/readWhole";
import { todayISO } from "../../tasks/grouping";
import { scheduleExtractPrompt, parseScheduleExtract, readPlainSentences, buildScheduleRows, type ExtractedEvent, type ScheduleRow } from "../scheduleExtract";
import { fmtRange } from "../calendar";
import { showToast } from "../../shared/toast";
import { WRITE_FAILED_MESSAGE, attemptWrite } from "../../shared/guard";
import { lineCase, titleCase } from "../../shared/casing";
import EventSheet, { type SheetCategory, type EventDraft } from "./EventSheet";
import type { EventItem, EventData, EventRecurrence } from "../types";
import type { ScheduleService } from "../ScheduleService";
import { weekdayShortDate } from "../../shared/dateFormat";

// How long a read may take before it is called failed. A schedule read normally answers in under ten seconds.
const READ_DEADLINE_MS = 45_000;
// A whole document is read by the model that reads one, which thinks first and takes longer.
const DOCUMENT_DEADLINE_MS = 150_000;

const CHEV = (
  <div className="chev" />
);

// A row the user reviews before anything saves: the resolved ScheduleRow plus
// the UI-only bits (category/recurrence come from the edit sheet defaults;
// skip is local to this screen and never persisted).
interface Row extends ScheduleRow {
  category: string;
  recurrence: EventRecurrence;
  skip: boolean;
  // What the fix sheet can set beyond the columns a parsed schedule has
  // (2026-10-04): the series end and cadence, the meeting, the trip and the
  // training door. applyFix used to read none of them, so they were drawn,
  // accepted and thrown away on import. Absent means the sheet never set it.
  until?: string;
  interval?: number;
  /** Which weekday of the month, for a monthly one ("the first Monday"). */
  nth?: number[] | undefined;
  url?: string;
  notes?: string;
  travelMin?: number | null;
  bufferMin?: number | null;
  gym?: boolean;
  remindMin?: number | null;
  /** fine:37: the zone it happens in, set on the fix sheet. */
  zone?: string;
}

/** The rhythms that can skip: every other week, every three months, every third day. */
const SKIPS: ReadonlySet<EventRecurrence> = new Set<EventRecurrence>(["daily", "weekly", "monthly"]);

function toRows(extracted: ExtractedEvent[], fallbackYear: number, existing: EventItem[], defaultCategory: string): Row[] {
  return buildScheduleRows(extracted, fallbackYear, existing.map((e) => ({ id: e.id, title: e.data.title, date: e.data.date })))
    // UP-CORE-11 (2026-09-05): a row the source showed as a weekly grid
    // arrives with its repeat already on, so a printed timetable imports as
    // repeating classes rather than one week of dated events. It is a chip,
    // so the read is visible and one tap from wrong to right.
    .map((r) => {
      const was = r.matchId ? existing.find((e) => e.id === r.matchId)?.data : undefined;
      return {
      ...r, category: defaultCategory, recurrence: (r.repeats ? "weekly" : "none") as EventRecurrence, skip: false,
      // A row that updates a 2 Weeks series starts on that cadence (2026-10-04):
      // the fix sheet opens on this row, and the write below would otherwise
      // read its blank as "every week" and quietly clear the cadence.
      ...((was?.interval ?? 1) > 1 ? { interval: was!.interval! } : {}), ...(was?.nth?.length ? { nth: was.nth } : {}),
      };
    });
}

// Upload a schedule (photo or pasted text). The model extracts what it can
// read; nothing reaches the calendar until the user reviews every row here.
// The raw photo is never retained: it is downscaled, sent once, and dropped
// once the calendar has the review data.
export default function ScheduleUploadFlow({
  ai, svc, categories, existingEvents, initialFile, onDone, onCancel, backLabel,
}: {
  /** Where the review's back returns to, said by the flow that opened it (Schedule, Chat): two flows do, so this cannot know. */
  backLabel: string;
  ai: AIService;
  svc: ScheduleService;
  categories: SheetCategory[];
  existingEvents: EventItem[];
  // UP-PLAT-08 (2026-09-06): a file the person already picked somewhere else
  // (Chat's attach button, whose router decided this is a schedule). Reading
  // it starts on mount, so they are not asked to find the same file twice.
  initialFile?: File;
  onDone: (r: { createdCount: number; updatedCount: number; undo: () => Promise<void> }) => void;
  onCancel: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  // WHY A READ FAILED, ON THE SHEET (Alfred's deep audit 2026-10-13: "Read the Pasted Text" sat on "Reading…" for 30+ seconds and never
  // answered: no events, no error). A toast alone is missed, and a read that never returns never raises one. The failure is said on the
  // sheet itself, beside the button that tries again.
  const [failure, setFailure] = useState<string | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedEvent[] | null>(null);
  const [needsYear, setNeedsYear] = useState(false);
  const [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState<Row[] | null>(null);
  const [fixIdx, setFixIdx] = useState<number | null>(null);

  const defaultCategory = categories[0]?.id ?? "";

  const afterExtract = (found: ExtractedEvent[], resolveYear: number) => {
    setExtracted(found);
    if (found.some((e) => e.year === null)) {
      setNeedsYear(true);
    } else {
      setRows(toRows(found, resolveYear, existingEvents, defaultCategory));
    }
  };

  const runExtract = async (message: Parameters<AIService["complete"]>[0][number], source: "photo" | "text" = "photo", pasted = "", tier?: "chat") => {
    setBusy(true);
    setFailure(null);
    // THE READ HAS A DEADLINE. Without one, a request that never comes back leaves the sheet on "Reading…" for good.
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), tier ? DOCUMENT_DEADLINE_MS : READ_DEADLINE_MS);
    const say = (m: string) => { setFailure(m); showToast({ message: m }); };
    try {
      // Same fix as the gym uploader (audit 2026-08-07): this call had no
      // system prompt at all, the one thing voice.ts says no AI surface may
      // skip. Titles stay the source's own words; the voice rules govern the
      // model's side of the exchange.
      const out = await ai.complete([message], JARVIS_VOICE, { signal: ctl.signal, reads: [], ...(tier ? { tier } : {}) });
      // A plain sentence with a day and a time is an event whatever the model's reply looked like; the pasted lines are read directly
      // when it found nothing (readPlainSentences). Photos have no text to fall back on.
      const found = parseScheduleExtract(out) ?? (source === "text" ? readPlainSentences(pasted, todayISO()) : null);
      if (!found || found.length === 0) {
        say(source === "text" ? "Couldn't Find Any Events in That Text · Check It and Try Again" : "Couldn't Read That · Try a Clearer Photo");
        return;
      }
      afterExtract(found, year);
    } catch {
      // The model did not answer, but the sentence still can: read it here before saying so.
      const plain = source === "text" ? readPlainSentences(pasted, todayISO()) : null;
      if (plain) { afterExtract(plain, year); return; }
      say(ctl.signal.aborted ? "That Took Too Long · Try Again" : "Couldn't Reach HAiGEN · Try Again");
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  const onFile = async (file: File) => {
    try {
      const read = await readWhole(scheduleExtractPrompt(todayISO()), file);
      if (read.thumb) setThumb(read.thumb);
      await runExtract(read.message, read.words ? "text" : "photo", read.words ?? "", read.tier);
    } catch {
      showToast({ error: true, message: /^image\//.test(file.type) ? "Couldn't Open That Image \u00b7 Try Another File" : "Couldn't Open That File \u00b7 Try Another One" });
    }
  };

  // Once, on the file this flow was opened with. A ref rather than a dep so
  // a re-render cannot make the app read (and pay for) the same photo twice.
  const seeded = useRef(false);
  useEffect(() => {
    if (!initialFile || seeded.current) return;
    seeded.current = true;
    void onFile(initialFile);
  }, [initialFile]);

  const confirmYear = () => {
    if (!extracted) return;
    setNeedsYear(false);
    setRows(toRows(extracted, year, existingEvents, defaultCategory));
  };

  const toggleSkip = (i: number) => setRows((cur) => cur && cur.map((r, ri) => (ri === i ? { ...r, skip: !r.skip } : r)));
  // UP-CORE-11: weekly or once, per row.
  const toggleRepeat = (i: number) => setRows((cur) => cur && cur.map((r, ri) => (
    ri === i ? { ...r, recurrence: (r.recurrence === "weekly" ? "none" : "weekly") as EventRecurrence, repeats: r.recurrence !== "weekly" } : r)));

  const applyFix = (i: number, draft: EventDraft) => {
    setRows((cur) => cur && cur.map((r, ri) => (ri === i
      ? {
        ...r, title: draft.title, date: draft.date, start: draft.start, end: draft.end, location: draft.location, category: draft.category, recurrence: draft.recurrence, days: draft.days ?? r.days, repeats: draft.recurrence === "weekly", noTime: false,
        // Every field the sheet hands back, set or cleared as it left the
        // sheet, so a fix reopened shows what was chosen and the import
        // writes it. The sheet leaves a key out when it is unset, which is
        // why each is assigned rather than spread.
        // 2026-10-05: a Once draft carries no interval, and writing undefined
        // here erased the 2 Weeks cadence toRows seeded from the matched
        // series, so Fix, Save, then Repeats imported every week.
        until: draft.until || undefined, interval: SKIPS.has(draft.recurrence) ? (draft.interval ?? 1) : r.interval, nth: draft.recurrence === "monthly" ? draft.nth : r.nth,
        url: draft.url, notes: draft.notes, travelMin: draft.travelMin, bufferMin: draft.bufferMin, gym: draft.gym, remindMin: draft.remindMin, zone: draft.zone || undefined,
      }
      : r)));
    setFixIdx(null);
  };

  const [saving, setSaving] = useState(false);
  const doImport = async () => {
    if (!rows || saving) return;
    const active = rows.filter((r) => !r.skip);
    // SCHED-F-08 (2026-09-05): a row the source gave no time for is not
    // importable. The 09:00 in the row is a SEED for the fix sheet, and it
    // used to be written to the calendar as if the schedule had said so.
    if (!active.length || active.some((r) => r.noTime)) return;
    setSaving(true);
    const created: string[] = [];
    const updated: { id: string; prev: EventData }[] = [];
    // Which rows actually reached the calendar, so a retry after a failure
    // partway through cannot write any of them a second time.
    const landed = new Set<string>();
    let failed = false;
    try {
      for (const r of active) {
        if (r.matchId) {
          const prev = existingEvents.find((e) => e.id === r.matchId)?.data;
          if (!prev) continue;
          // Every field the fix sheet can change is written here, not just the
          // ones a bare schedule usually carries: a "fix" the user made (a
          // corrected title, a set recurrence) must not be silently dropped
          // just because this row happens to be an update instead of a create.
          updated.push({ id: r.matchId, prev });
          await svc.editTitle(r.matchId, r.title);
          await svc.editTime(r.matchId, r.start);
          await svc.editEnd(r.matchId, r.end);
          await svc.editRecurrence(r.matchId, r.recurrence);
          if (r.recurrence === "weekly") await svc.editWeekdays(r.matchId, r.days, r.interval ?? 1);
          else if (SKIPS.has(r.recurrence)) await svc.editEvery(r.matchId, { interval: r.interval ?? 1, ...(r.nth ? { nth: r.nth } : {}) });
          await svc.editLocation(r.matchId, r.location);
          await svc.editCategory(r.matchId, r.category);
          // The rest is written only where the fix set it. The sheet opens on
          // the extracted columns, not on the matched event, so a blank here
          // is "never touched", and clearing would erase the event's own.
          if (r.recurrence !== "none" && r.until) await svc.editUntil(r.matchId, r.until);
          if (r.travelMin != null) await svc.editTravel(r.matchId, r.travelMin, r.bufferMin ?? null);
          if (r.url !== undefined || r.notes !== undefined) await svc.editMeeting(r.matchId, { ...(r.url !== undefined ? { url: r.url } : {}), ...(r.notes !== undefined ? { notes: r.notes } : {}) });
          if (r.gym) await svc.editGymDoor(r.matchId, true);
          if (r.remindMin != null) await svc.editRemind(r.matchId, r.remindMin);
          if (r.zone) await svc.editZone(r.matchId, r.zone);
        } else {
          const id = await svc.createEvent(r.title, {
            date: r.date, start: r.start, end: r.end || undefined,
            category: r.category || undefined, location: r.location || undefined, recurrence: r.recurrence,
            // UP-CORE-11: the weekdays the grid showed, on a weekly row.
            days: r.recurrence === "weekly" ? r.days : undefined,
            // The rest of what the fix sheet set (createEvent drops the ones
            // that mean nothing here: an end on a one-off, travel with no place).
            until: r.until || undefined, interval: SKIPS.has(r.recurrence) ? r.interval : undefined, nth: r.recurrence === "monthly" ? r.nth : undefined,
            url: r.url, notes: r.notes, travelMin: r.travelMin ?? undefined, bufferMin: r.bufferMin ?? undefined, gym: r.gym, remindMin: r.remindMin ?? undefined, zone: r.zone,
          });
          if (id) created.push(id);
        }
        landed.add(r.key);
      }
    } catch {
      // SCHED-F-08: the loop had no catch, so a write that threw skipped
      // setSaving(false) and the button said "Adding…" for good, with rows
      // already on the calendar and nothing said about them.
      failed = true;
    } finally {
      setSaving(false);
    }
    // A ROLLBACK THAT FAILS SILENTLY LEAVES THE IMPORT HALF IN (states sweep,
    // 2026-09-20). This is the Undo on a bulk import receipt: it deletes what
    // the run created. Every call inside was unguarded, so a failure partway
    // through left rows behind with the toast already gone and nothing said.
    const undo = async () => {
      await attemptWrite(async () => {
        for (const id of created) await svc.deleteEvent(id);
        for (const u of updated) {
          await svc.editTitle(u.id, u.prev.title);
          await svc.editTime(u.id, u.prev.start);
          await svc.editEnd(u.id, u.prev.end ?? "");
          await svc.editRecurrence(u.id, u.prev.recurrence ?? "none");
          await svc.editLocation(u.id, u.prev.location ?? "");
          await svc.editCategory(u.id, u.prev.category ?? "");
          // And every field the import now writes (2026-10-04), so Undo puts
          // back the whole event and not just the columns it used to touch.
          // After the recurrence and the place, which clear their dependants.
          await svc.editWeekdays(u.id, u.prev.days ?? [], u.prev.interval ?? 1);
          await svc.editEvery(u.id, { interval: u.prev.interval ?? 1, ...(u.prev.nth ? { nth: u.prev.nth } : {}) });
          await svc.editUntil(u.id, u.prev.until ?? null);
          await svc.editTravel(u.id, u.prev.travelMin ?? null, u.prev.bufferMin ?? null);
          await svc.editMeeting(u.id, { url: u.prev.url ?? "", notes: u.prev.notes ?? "" });
          await svc.editGymDoor(u.id, !!u.prev.gym);
        }
      });
    };
    if (failed) {
      const done = created.length + updated.length;
      // The rows that landed are marked done here, so the review stays open
      // on exactly what is left and Add cannot double-write them.
      if (done > 0) setRows((cur) => cur && cur.map((r) => (landed.has(r.key) ? { ...r, skip: true } : r)));
      showToast(done > 0
        ? { message: lineCase(`Couldn't add them all · ${done} added before it stopped`), actionLabel: "Undo", onAction: () => { void undo(); } }
        : { message: WRITE_FAILED_MESSAGE });
      return;
    }
    onDone({ createdCount: created.length, updatedCount: updated.length, undo });
  };

  // ---- year: the ONE question, asked once, applied to every date that had none ----
  if (needsYear) {
    return createPortal(
      <div className="sheet-scrim" onClick={onCancel}>
        <div className="card" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-handle" />
          <div className="grp"><div className="eyebrow">What Year Is This?</div></div>
          <div className="pad-x sheet-form">
            <div className="field">
              <label className="input-label">Year</label>
              <input type="number" className="input" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} />
              <div className="input-hint">Schedule Didn&rsquo;t Say · Applies to Undated Rows</div>
            </div>
          </div>
          <div className="pad-x sheet-actions">
            <button className="btn btn-primary btn-block" onClick={confirmYear}>Use This Year</button>
            <button className="btn btn-secondary btn-block" onClick={onCancel}>Cancel</button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  // ---- review: nothing has saved yet ----
  if (rows) {
    const active = rows.filter((r) => !r.skip).length;
    // SCHED-F-08 (2026-09-05): the rows that still have no time. Add waits
    // for them, because "No time found" on the review and a 9:00 AM event on
    // the calendar were the same row telling two different stories.
    const needTime = rows.filter((r) => !r.skip && r.noTime).length;
    return (
      <>
        <div className="screen ruled">
          <div className="nav-bar">
            <BackPill label={backLabel} onClick={onCancel} />
            <div className="nav-title" />
          </div>
          <PageHero className="hero-under-bar" title="Review the Schedule" lead="What was read from your schedule, ready to check." />
          {thumb && (
            <div className="pad-x"><div className="card list-card-ruled pad row">
              <img className="upload-thumb" src={thumb} alt="Uploaded schedule" />
              <div className="row-grow">
                {/* 2026-10-05: "2 Events Found", the number rule (it was "2 events found"). */}
                <div className="conn-name">{lineCase(`${rows.length} ${rows.length === 1 ? "event" : "events"} found`)}</div>
              </div>
            </div></div>
          )}
          <div className="pad-x"><div className="card list-card-ruled">
            {rows.map((r, i) => (
              // THE WHOLE ROW IS THE DOOR (Dave 2026-09-15: "I want all rows
              // clickable"): the row opens the fix sheet; Repeats and Skip keep
              // their own taps.
              <div className="row" key={r.key} role="button" tabIndex={0} aria-label={"Fix " + r.title}
                onClick={() => setFixIdx(i)}
                onKeyDown={(e) => { if (e.target === e.currentTarget) onPressKey(() => setFixIdx(i))(e); }}>
                <KindGlyph kind="event" />
                <div className="row-grow">
                  <div className={"conn-name truncate" + (r.skip ? " upload-row-skipped" : "")}>{titleCase(r.title)}</div>
                  {/* This screen exists to check the times it read, so every
                      fact must show: they sit in the wrapping, unclamped
                      .conn-meta (components.css: a meta line built of facts
                      has no clamp), not the one-line .facts whose last fact
                      gives way (2026-09-26, as gym/UploadFlow's review row).
                      The stylesheet still draws the dots between them. */}
                  <div className="conn-meta">
                    <span className="fact date">{weekdayShortDate(r.date)}</span>
                    {r.noTime
                      ? <span className="fact warn">No Time Found</span>
                      : <span className="fact date">{fmtRange(r.start, r.end)}</span>}
                    {r.matchId ? <span className="fact">Updates Existing</span> : null}
                  </div>
                </div>
                {/* UP-CORE-11: the repeat, said out loud and flippable here.
                    "Repeats weekly" beside a row is the difference between a
                    semester of classes and one week of them. */}
                <button
                  type="button"
                  className={"note-fix" + (r.recurrence === "weekly" ? " on" : "")}
                  aria-pressed={r.recurrence === "weekly"}
                  onClick={(e) => { e.stopPropagation(); toggleRepeat(i); }}
                >{r.recurrence === "weekly" ? "Repeats" : "Once"}</button>
                {CHEV}
                <button type="button" className="note-fix" onClick={(e) => { e.stopPropagation(); toggleSkip(i); }}>{r.skip ? "Skipped" : "Skip"}</button>
              </div>
            ))}
          </div></div>
          {needTime > 0 && (
            <div className="pad-x"><div className="input-hint xs-note">
              <span>{lineCase(`${needTime} ${needTime === 1 ? "row has" : "rows have"} no time yet · Tap one to set it, or skip it`)}</span>
            </div></div>
          )}
          <div className="pad-x sheet-actions">
            <button className="btn btn-primary btn-block" disabled={active === 0 || saving || needTime > 0} onClick={() => void doImport()}>
              {saving ? "Adding…" : `Add ${active} to Calendar`}
            </button>
            <button className="btn btn-secondary btn-block" onClick={onCancel}>Cancel</button>
          </div>
          <div className="screen-foot" />
        </div>
        {fixIdx !== null && rows[fixIdx] && (
          <EventSheet
            mode="edit"
            initial={{
              title: rows[fixIdx]!.title, date: rows[fixIdx]!.date, start: rows[fixIdx]!.start, end: rows[fixIdx]!.end,
              category: rows[fixIdx]!.category, location: rows[fixIdx]!.location, recurrence: rows[fixIdx]!.recurrence,
              days: rows[fixIdx]!.days,
              // What an earlier fix set, so reopening the row shows it.
              ...(rows[fixIdx]!.until ? { until: rows[fixIdx]!.until } : {}),
              ...(rows[fixIdx]!.interval ? { interval: rows[fixIdx]!.interval } : {}),
              ...(rows[fixIdx]!.nth ? { nth: rows[fixIdx]!.nth } : {}),
              ...(rows[fixIdx]!.url ? { url: rows[fixIdx]!.url } : {}),
              ...(rows[fixIdx]!.notes ? { notes: rows[fixIdx]!.notes } : {}),
              ...(rows[fixIdx]!.travelMin != null ? { travelMin: rows[fixIdx]!.travelMin } : {}),
              ...(rows[fixIdx]!.bufferMin != null ? { bufferMin: rows[fixIdx]!.bufferMin } : {}),
              ...(rows[fixIdx]!.gym ? { gym: true } : {}),
              ...(rows[fixIdx]!.remindMin != null ? { remindMin: rows[fixIdx]!.remindMin } : {}),
              zone: rows[fixIdx]!.zone ?? "",
            }}
            categories={categories}
            // A staged row has no other occurrences to apply to.
            noScope
            onSave={(draft) => applyFix(fixIdx, draft)}
            onCancel={() => setFixIdx(null)}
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
        <div className="grp"><div className="eyebrow">Upload a Schedule</div></div>
        <div className="pad-x sheet-form">
          <input ref={fileRef} className="visually-hidden-input" type="file" accept="image/*"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
          <button className="btn btn-primary btn-block" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? "Reading…" : "Photo or Screenshot"}
          </button>
          <div className="field">
            <div className="input-label">Or Paste It</div>
            <textarea className="input input-multiline" rows={5} placeholder="Paste the Schedule · A Message or Email Works" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <button className="btn btn-secondary btn-block" disabled={busy || !text.trim()}
            onClick={() => void runExtract({ role: "user", content: scheduleExtractPrompt(todayISO()) + "\n\nCONTENT:\n" + text.trim().slice(0, 12000) }, "text", text.trim().slice(0, 12000))}>
            {busy ? "Reading…" : failure ? "Try Again" : "Read the Pasted Text"}
          </button>
          {failure && <div className="input-error" role="alert">{failure}</div>}
        </div>
        <div className="pad-x sheet-actions">
          <button className="btn btn-tertiary btn-block" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
