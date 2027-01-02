import { useEffect, useState, type ReactNode } from "react";
import { CoreSheet } from "./picks";
import { CoreLine, CoreSection, type CoreMark } from "./CorePage";
import { lineMark, type LineIcon } from "../shared/lineIcons";
import { KindGlyph, kindMark } from "../shared/anatomy";
import { useUserId } from "../data/NotesProvider";
import { askAbout } from "../chat/aboutRecord";
import { keptFromAI, sendThisOnce } from "../ai/sendOnce";
import { noteOpened } from "../search/opened";
import DateChips from "../shared/DateChips";

// DETAIL B (Dave's pick, 22 December 2026): "Open the full record in one sheet at 76% of the viewport. Related records replace its
// content with a one-tap return. Close always returns to the original row." One sheet for every kind of thing: its facts, then what can
// be done with it (the primary first, Edit beside it), then what it is tied to, then the quieter actions. It reads; changing a field is
// still the editor's job, one tap away on Edit. It holds no service: whoever opens it hands down a way to look a record up, so the
// sheet cannot disagree with the list under it, and a tick made here is drawn from the reloaded record.

// A thing he is waiting on and a job an assistant holds open here too (10/10 item 12): a commitment opens what it rests on in one tap.
export type RecordKind = "task" | "event" | "person" | "waiting" | "job";
export interface RecordRef { kind: RecordKind; id: string }
export interface RecordFact { label: string; value: string; mark: CoreMark; tone?: "late" | "due" | "good"; onOpen?: () => void }
export interface RecordAction {
  label: string;
  icon: LineIcon;
  onRun: () => void;
  /** The sheet stays up (a tick, a step). Everything else closes it first, because a toast under an open sheet cannot be seen. */
  stays?: boolean;
}
export interface RecordView extends RecordRef {
  title: string;
  facts: RecordFact[];
  /** The one thing this record is most likely open for. */
  primary?: RecordAction | undefined;
  /** An event's day and time: what he opened it for, said large above the lines and not repeated in them. */
  lead?: { day: string; time?: string | undefined } | undefined;
  /** The record itself, as stored: what the one question is asked of before a private one is named to the AI (ai/sendOnce.ts). */
  of?: object | undefined;
  /** Today's editor or page. */
  edit: () => void;
  /** What that button says when the record has no editor of its own, only a page it lives on. */
  editLabel?: string;
  /** Its editor is drawn by whoever drew this sheet, so the sheet is not closed for it: closing would take the editor with it. */
  editStays?: boolean;
  actions?: RecordAction[];
  /** A kind that has a day: where it stands, and how a new one is set. The sheet draws Change the Day for it, in the same place on every kind. */
  day?: { value: string; set: (iso: string) => void; clearable?: boolean } | undefined;
  checks?: { title: string; items: { text: string; done: boolean; onToggle?: (() => void) | undefined; /** The task behind the line, opened in this sheet. */ ref?: RecordRef }[] } | undefined;
  /** His own words on it, drawn as written. */
  notes?: string | undefined;
  /** Records this sheet can show itself. */
  related?: { ref: RecordRef; title: string; why: string }[];
  /** Things that open somewhere else (a note's editor, a project's page). */
  doors?: { mark: CoreMark; title: string; why: string; onOpen: () => void }[];
}

// THE SAME ACTIONS IN THE SAME ORDER, ON EVERY KIND (E2, the easy-for-users list of 28 December 2026): the primary (Mark Done) beside
// Edit, then Change the Day for a kind that has one, then what only this kind has, then Delete, then Ask HAiGEN About This. Whoever opens
// the sheet still hands down what can be done; the order is decided here, once, so a task opened from a receipt, a list or the calendar
// cannot disagree about where Delete is.
const isDay = (a: RecordAction) => /^(Move to|Change the Day)/.test(a.label);
const isDelete = (a: RecordAction) => /^(Delete|Skip This Day)/.test(a.label);
/** The finish, when the sheet's filled button is something else (a task that can be started leads with Start): it is the first line. */
export const isFinish = (a: RecordAction) => /^Mark (Done|Not Done|Paid|Achieved|Handled)$/.test(a.label);
export function inOrder(actions: readonly RecordAction[]): RecordAction[] {
  const mid = (a: RecordAction) => !isFinish(a) && !isDay(a) && !isDelete(a);
  return [...actions.filter(isFinish), ...actions.filter(isDay), ...actions.filter(mid), ...actions.filter(isDelete)];
}

export default function RecordSheet({ open, resolve, onClose }: {
  open: RecordRef;
  /** The live record, or null when it is gone. */
  resolve: (ref: RecordRef) => RecordView | null;
  onClose: () => void;
}): ReactNode {
  const owner = useUserId();
  const [trail, setTrail] = useState<RecordRef[]>([]);
  const [dayOpen, setDayOpen] = useState(false);
  const here = trail[trail.length - 1] ?? open;
  const view = resolve(here);
  // WHAT HE OPENED LATELY (E4, 28 December 2026): the open search offers the last five under Just Opened. This sheet is the one door a
  // task, an event, a contact and a waiting item are read through, so it is the one place that says so (search/opened.ts: ids only).
  const found = !!view;
  useEffect(() => { if (found) noteOpened(owner, here.kind, here.id); }, [owner, here.kind, here.id, found]);
  const before = trail.length > 0 ? resolve(trail[trail.length - 2] ?? open) : null;
  const back = trail.length > 0 ? { label: before?.title ?? "Back", onBack: () => setTrail((t) => t.slice(0, -1)) } : undefined;
  if (!view) return (
    <CoreSheet title="Not Here Anymore" onClose={onClose} tall closeLabel="Close" {...(back ? { back } : {})}>
      <CoreLine mark={lineMark("trash")} title="It Was Moved or Deleted" />
    </CoreSheet>
  );
  const run = (a: RecordAction) => { if (!a.stays) onClose(); a.onRun(); };
  const related = view.related ?? [];
  const doors = view.doors ?? [];
  return (
    <CoreSheet title={view.title} onClose={onClose} tall closeLabel="Close" {...(back ? { back } : {})}>
      {/* Keyed by the record, so a related one opens at its top; the shell around it stays, so Close still knows the first row. */}
      <div className="rec-scroll" key={here.kind + here.id}>
      {view.lead && (
        <p className="rec-lead">
          <span className={view.lead.time ? "rec-lead-day" : "rec-lead-main"}>{view.lead.day}</span>
          {view.lead.time && <span className="rec-lead-main">{view.lead.time}</span>}
        </p>
      )}
      <div className="core-lines">
        {view.facts.map((f) => <CoreLine key={f.label} mark={f.mark} title={f.value} facts={[f.label]} {...(f.tone ? { tone: f.tone } : {})}
          {...(f.onOpen ? { onOpen: f.onOpen, label: `${f.label}: ${f.value}` } : {})} />)}
      </div>
      {view.notes && <p className="rec-notes">{view.notes}</p>}
      <div className={"sheet-actions rec-acts" + (view.primary ? " sheet-actions-pair" : "")}>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => { if (!view.editStays) onClose(); view.edit(); }}>{view.editLabel ?? "Edit"}</button>
        {view.primary && <button type="button" className="btn btn-primary btn-block" onClick={() => run(view.primary!)}>{view.primary.label}</button>}
      </div>
      {view.checks && view.checks.items.length > 0 && (
        <CoreSection title={view.checks.title}>
          {view.checks.items.map((c, i) => (
            <div className="core-line rec-check" key={i}>
              <button type="button" className="task-check-tap" role="checkbox" aria-checked={c.done} aria-label={c.text} disabled={!c.onToggle}
                onClick={c.onToggle}><span className={"task-check" + (c.done ? " done" : "")} /></button>
              <KindGlyph kind="task" />
              {c.ref
                ? <button type="button" className="rec-check-open" aria-label={`Open ${c.text}`} onClick={() => setTrail((t) => [...t, c.ref!])}><span className={"core-line-title" + (c.done ? " pick-done" : "")}>{c.text}</span></button>
                : <span className="core-line-body"><span className={"core-line-title" + (c.done ? " pick-done" : "")}>{c.text}</span></span>}
            </div>
          ))}
        </CoreSection>
      )}
      {related.length + doors.length > 0 && (
        <CoreSection title="Connected">
          {related.map((r) => <CoreLine key={r.ref.kind + r.ref.id} mark={kindMark(r.ref.kind === "waiting" ? "mail" : r.ref.kind === "job" ? "assistant" : r.ref.kind)} title={r.title} facts={[r.why]} label={`Open ${r.title}`}
            onOpen={() => setTrail((t) => [...t, r.ref])} />)}
          {doors.map((d) => <CoreLine key={d.why + d.title} mark={d.mark} title={d.title} facts={[d.why]} label={`Open ${d.title}`} onOpen={() => { onClose(); d.onOpen(); }} />)}
        </CoreSection>
      )}
      {(owner || view.day || (view.actions?.length ?? 0) > 0) && (
        <CoreSection title="More">
          {inOrder(view.actions ?? []).filter(isFinish).map((a) => <CoreLine key={a.label} mark={lineMark(a.icon)} title={a.label} onOpen={() => run(a)} />)}
          {view.day && <CoreLine mark={lineMark("calendar")} title="Change the Day" onOpen={() => setDayOpen((v) => !v)} />}
          {view.day && dayOpen && (
            <div className="rec-day">
              <DateChips ariaLabel="Change the Day" value={view.day.value} clearable={!!view.day.clearable}
                onChange={(iso) => { const d = view.day!; if (iso === d.value) return; onClose(); d.set(iso); }} />
            </div>
          )}
          {inOrder(view.actions ?? []).filter((a) => !isFinish(a)).map((a) => <CoreLine key={a.label} mark={lineMark(a.icon)} title={a.label} onOpen={() => run(a)} />)}
          {/* T1, T3: the record on screen is named above the conversation's box, and "it" means this one. A record in a private area asks
              first, and is named only on his Send This Once (fine:96; ai/sendOnce.ts). */}
          {owner && <CoreLine mark={lineMark("ai")} title="Ask HAiGEN About This" onOpen={() => void sendThisOnce(view.of).then((yes) => { if (!yes) return; onClose(); askAbout(owner, { kind: view.kind, id: view.id, label: view.title, ...(keptFromAI(view.of) ? { once: true as const } : {}) }); })} />}
        </CoreSection>
      )}
      </div>
    </CoreSheet>
  );
}
