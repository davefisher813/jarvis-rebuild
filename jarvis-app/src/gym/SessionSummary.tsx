import { useState } from "react";
import BackPill from "../shared/BackPill";
import { CoreDoor, CorePage, CoreSection } from "../core/CorePage";
import { lineMark } from "../shared/lineIcons";
import { FormSheet, Group, TextRow } from "../shared/FormSheet";
import { weekdayLongDate } from "../shared/dateFormat";
import { spanLabel } from "../shared/duration";
import { lineCase } from "../shared/casing";
import SetBySet from "./SetBySet";
import GymLine, { Gold } from "./GymLine";
import type { Workout } from "./types";
import type { LiftLine, NextLine, SessionSummary as Summary } from "./sessionSummary";

/** The number at the right edge, without the unit his own lift never changes. The words under the name keep it. */
const mark = (fact?: string) => fact?.replace(/ (?:Lb|Kg) \u00d7/, " \u00d7");

/** What it was last time, in as few words as it takes. How far it went up is the two numbers, and today's own stand in What You Did above. */
const since = (facts: string[]) => facts.slice(1).filter((f) => !/^Up /.test(f)).map((f) => mark(f.replace(/^.* Was /, "Was ")));

/** ONE LINE A LIFT (drawing A, 30 December 2026): last time and next time were the same names listed twice, one under the other. */
function paired(s: Summary): { key: string; name: string; lift?: LiftLine; next?: NextLine }[] {
  const rows = s.lifts.map((lift) => { const next = s.next.find((n) => n.key === lift.key); return { key: lift.key, name: lift.name, lift, ...(next ? { next } : {}) }; });
  return [...rows, ...s.next.filter((n) => !s.lifts.some((l) => l.key === n.key)).map((next) => ({ key: next.key, name: next.name, next }))];
}

// SESSION SUMMARY (Dave's order of 24 December 2026: "build the two missing screens, AI Coach Chat and Session Summary, as one pack"). The
// page a finished workout opens on, the moment it is saved and any time after from History. It reads; every change is one door on: Edit is
// the set by set editor it always was, the note is his own line, and Talk It Over is the coach with this workout named.
export default function SessionSummary({ workout, summary, backLabel, onBack, onEdit, onTalk, onNote, onRate, onSore, onOpenNext }: {
  workout: Workout;
  summary: Summary;
  backLabel: string;
  onBack: () => void;
  onEdit: () => void;
  /** Absent with no account to keep a conversation for. */
  onTalk?: () => void;
  /** Resolves true once the note is saved, so a failed write keeps his words on the screen. */
  onNote: (note: string) => Promise<boolean>;
  onRate?: () => void;
  onSore?: () => void;
  onOpenNext?: () => void;
}) {
  const [writing, setWriting] = useState<string | null>(null);
  const rows = paired(summary);
  const note = workout.data.note?.trim();
  const save = async () => { if (writing !== null && await onNote(writing.trim())) setWriting(null); };
  return (
    <>
      <div className="nav-bar"><BackPill label={backLabel} onClick={onBack} /></div>
      <CorePage className="ruled health-ruled gym-page" kicker={weekdayLongDate(workout.data.date)} title={summary.title} lead={summary.lead}
        tools={<>
          {onTalk && <CoreDoor mark={lineMark("chat")} onClick={onTalk}>Talk It Over</CoreDoor>}
          <CoreDoor mark={lineMark("edit")} onClick={onEdit}>Edit Workout</CoreDoor>
        </>}>
        <CoreSection title="What You Did"><div className="gym-beside"><SetBySet exercises={workout.data.exercises} inset={false} /></div></CoreSection>
        {rows.length > 0 && <CoreSection title={summary.next.length > 0 ? "Last Time and Next" : "Against Last Time"}>
          {rows.map(({ key, name, lift, next }) => <GymLine key={key} icon="barbell" title={name}
            facts={[lift?.best && <Gold>New Best</Gold>, ...(lift ? since(lift.facts) : []), next?.call && next.facts[1]]}
            right={next ? (next.call ? "Your Call" : `Next ${mark(next.facts[0])}`) : mark(lift?.facts[0])} />)}
        </CoreSection>}
        {(summary.lighter || summary.upNext) && <CoreSection title="Up Next">
          {summary.lighter && <GymLine icon="history" title="A Lighter Workout Is Offered First" facts={["Your Call on the Day"]} />}
          {summary.upNext && <GymLine icon="barbell" title={summary.upNext.name} facts={summary.upNext.facts.slice(1)} {...(onOpenNext ? { onOpen: onOpenNext } : {})} />}
        </CoreSection>}
        <CoreSection title="How It Went">
          {summary.flagged && <GymLine icon="timer" title="Check How Long This Took" facts={[`${spanLabel(Math.round((workout.data.endedAt - workout.data.startedAt - (workout.data.pausedMs ?? 0)) / 60000))} Recorded`]} onOpen={onEdit} />}
          {onRate && <GymLine icon="gauge" title="How Hard It Was" onOpen={onRate} />}
          {onSore && <GymLine icon="warning" title="Where It Hurts" onOpen={onSore} />}
          <GymLine icon="edit" title={note || "Add a Note"} {...(note ? { facts: ["Your Note"], label: `Edit Your Note, ${note}` } : {})} onOpen={() => setWriting(note ?? "")} />
        </CoreSection>
      </CorePage>
      {writing !== null && (
        <FormSheet title="Workout Note" onCancel={() => setWriting(null)} onSave={() => void save()} dirty={writing.trim() !== (note ?? "")}>
          <Group><TextRow value={writing} onChange={setWriting} placeholder={lineCase("how it felt, what to change")} ariaLabel="Workout Note" rows={5} autoFocus /></Group>
        </FormSheet>
      )}
    </>
  );
}
