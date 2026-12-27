// A PIECE OF WORK'S PROOF (the agent layer, Phase 4, migration 0077). Each stage it has reached, in order, with the words that prove
// it and who gave them; a failure in the key's warn colour with what failed (Astra's addition: never buried). When the next stage is
// one that is his to give (his approval, or his own check that it works), the sheet takes his words and saves it. Nothing else here
// is a control: the stages are the agents' to record, and verification is never the maker's own word (the database holds that).

import { KindGlyph } from "../shared/anatomy";
import { useState } from "react";
import { FormSheet, Group, Row, TextRow, DeleteRow, ErrorLine, Note } from "../shared/FormSheet";
import { titleCase } from "../shared/casing";
import HubFacts from "./HubFacts";
import { whenFacts } from "./format";
import { APPROVED_BY_TAP, FAILED_WORDS, HIS_SAVE, STAGE_WORDS, STANDING_REF, hisStage, proofCase } from "./stages";
import type { TrackState, WorkItem } from "./hubClient";

export const STAGE_SHEET_WORDS = {
  title: "The Proof",
  software: "The Work",
  schedule: "The Calendar",
  by: (who: string) => titleCase(`By ${who}`),
  /** An approval the assistant gave itself because he set it free to start builds (0102). Said on the stage, never hidden. */
  standing: "Free to Start Builds",
  /** An approval an assistant recorded by citing one of his rulings, from before 0102: the database no longer takes one. It says what the
   *  assistant did, never that the ruling covered the job, because nothing checked that. */
  ruling: "Cited Your Ruling",
  yours: "Your Words",
  hint: {
    // His approval is his tap; the words are his to add (27 December 2026). The line must not read as a toll.
    approved: "Add a Note If You Like",
    verified: "What You Checked",
    read_back: "What You Saw on the Calendar",
  },
  close: "Done",
  saving: "Saving…",
  stop: "Stop This Job",
  stopSure: "Tap Again to Stop It",
  stopping: "Stopping…",
  stopNote: "What Is Already Done Stays Recorded",
} as const;

/** How an approval that was not his own tap came to be: under his switch, or, on a record from before 0102, with a ruling of his cited by id. */
const RULING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function approvalFact(s: TrackState["stages"][number]): Array<{ text: string }> {
  if (s.stage !== "approved" || !s.evidence_ref) return [];
  if (s.evidence_ref === STANDING_REF) return [{ text: STAGE_SHEET_WORDS.standing }];
  return RULING_ID.test(s.evidence_ref) ? [{ text: STAGE_SHEET_WORDS.ruling }] : [];
}

export default function StageSheet({ work, tracks, busy = false, error, startsHere = false, onGive, onStop, onCancel }: {
  work: WorkItem; tracks: TrackState[]; busy?: boolean; error?: string | null;
  /** Only against a database from before 0102, where a job cannot say it is a build: a job the assistant put in front of him, with no
   *  step yet, is his to start as a build. With 0102 the job says what it is and this is never set. */
  startsHere?: boolean;
  onGive: (track: TrackState["track"], stage: "approved" | "verified" | "read_back", words: string) => void;
  /** He stops the job (0085). Asked twice, because it ends an assistant's work. Absent on work that is finished. */
  onStop?: () => void; onCancel: () => void;
}) {
  // The one stage he can give, on the first track that has one. A build that said it is a build comes here with its track at nothing
  // reached (hubClient.tracksFor), so its first step, his approval, is offered like any other stage of his. A job that never said what
  // it is gets no Approve from this sheet: before 0102 every open job with no step was offered one, and a job that was no build could
  // have been given a build's tracker (Dot's review, 27 December 2026).
  const open = work.status !== "done" && work.status !== "cancelled";
  const first: { track: TrackState["track"]; s: "approved" | "verified" | "read_back" | null } | null = startsHere && tracks.length === 0 && open ? { track: "software", s: "approved" } : null;
  const mine = tracks.map((t) => ({ track: t.track, s: hisStage(t) })).find((x) => x.s !== null) ?? first;
  const [words, setWords] = useState("");
  const [sure, setSure] = useState(false);
  // His approval is his tap: words are his to add, never a toll. A check is evidence, so what he checked is still asked for.
  const can = !!mine && !busy && (mine.s === "approved" || words.trim().length > 0);
  return (
    <FormSheet title={STAGE_SHEET_WORDS.title} onCancel={onCancel}
      saveLabel={busy ? STAGE_SHEET_WORDS.saving : mine?.s ? HIS_SAVE[mine.s] : STAGE_SHEET_WORDS.close}
      saveDisabled={mine ? !can : false} dirty={words.trim().length > 0}
      onSave={() => { if (!mine) { onCancel(); return; } if (can && mine.s) onGive(mine.track, mine.s, words.trim() || APPROVED_BY_TAP); }}>
      <Group>
        <div className="row" data-work={work.id}>
          <KindGlyph kind="assistant" />
          <div className="row-grow"><div className="conn-name work-q">{titleCase(work.title)}</div></div>
        </div>
      </Group>
      {/* A track with no stage yet has nothing to list: an empty section is not drawn. */}
      {tracks.filter((t) => t.stages.length > 0).map((t) => (
        <Group key={t.track} label={STAGE_SHEET_WORDS[t.track]}>
          {t.stages.map((s) => (
            <Row key={s.stage}>
              <div className="row-grow" data-stage={s.stage}>
                <div className="conn-name">{s.outcome === "failed" ? FAILED_WORDS[s.stage] : STAGE_WORDS[s.stage]}</div>
                {/* The proof in the words it was given, never cut; who gave it and when, one grey. */}
                <HubFacts facts={[s.outcome === "failed" ? { text: proofCase(s.evidence), tone: "warn" } : { text: proofCase(s.evidence) }]} />
                <HubFacts facts={[{ text: STAGE_SHEET_WORDS.by(s.by) }, ...whenFacts(s.at).slice(0, 1), ...approvalFact(s)]} wrap={false} />
              </div>
            </Row>
          ))}
        </Group>
      ))}
      {mine?.s && (
        <Group label={STAGE_SHEET_WORDS.yours}>
          <TextRow value={words} onChange={setWords} placeholder={STAGE_SHEET_WORDS.hint[mine.s]} ariaLabel="Your words" rows={2} />
        </Group>
      )}
      {work.goal && <Note>{titleCase(work.goal)}</Note>}
      {onStop && work.status !== "done" && work.status !== "cancelled" && (
        <Group className="xs-actions">
          <DeleteRow label={busy ? STAGE_SHEET_WORDS.stopping : sure ? STAGE_SHEET_WORDS.stopSure : STAGE_SHEET_WORDS.stop}
            onClick={() => { if (busy) return; if (sure) onStop(); else setSure(true); }} />
        </Group>
      )}
      {sure && <Note>{STAGE_SHEET_WORDS.stopNote}</Note>}
      {error && <ErrorLine text={error} />}
    </FormSheet>
  );
}
