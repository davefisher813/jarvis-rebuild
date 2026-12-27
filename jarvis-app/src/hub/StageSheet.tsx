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
import { FAILED_WORDS, HIS_SAVE, STAGE_WORDS, hisStage, proofCase } from "./stages";
import type { TrackState, WorkItem } from "./hubClient";

export const STAGE_SHEET_WORDS = {
  title: "The Proof",
  software: "The Work",
  schedule: "The Calendar",
  by: (who: string) => titleCase(`By ${who}`),
  yours: "Your Words",
  hint: {
    approved: "What You’re Approving, or Why",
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

export default function StageSheet({ work, tracks, busy = false, error, onGive, onStop, onCancel }: {
  work: WorkItem; tracks: TrackState[]; busy?: boolean; error?: string | null;
  onGive: (track: TrackState["track"], stage: "approved" | "verified" | "read_back", words: string) => void;
  /** He stops the job (0085). Asked twice, because it ends an assistant's work. Absent on work that is finished. */
  onStop?: () => void; onCancel: () => void;
}) {
  // The one stage he can give, on the first track that has one. A job with no step yet has one too: his approval is the work's first
  // step, and his own hand is the only one that can give it where no ruling of his covers the job. The database refuses an assistant's
  // Approved unless it cites one of his direct rulings by id (0088; found live on 27 December 2026, when no job could start its steps).
  const open = work.status !== "done" && work.status !== "cancelled";
  const first: { track: TrackState["track"]; s: "approved" | "verified" | "read_back" | null } | null = tracks.length === 0 && open ? { track: "software", s: "approved" } : null;
  const mine = tracks.map((t) => ({ track: t.track, s: hisStage(t) })).find((x) => x.s !== null) ?? first;
  const [words, setWords] = useState("");
  const [sure, setSure] = useState(false);
  const can = !!mine && words.trim().length > 0 && !busy;
  return (
    <FormSheet title={STAGE_SHEET_WORDS.title} onCancel={onCancel}
      saveLabel={busy ? STAGE_SHEET_WORDS.saving : mine?.s ? HIS_SAVE[mine.s] : STAGE_SHEET_WORDS.close}
      saveDisabled={mine ? !can : false} dirty={words.trim().length > 0}
      onSave={() => { if (!mine) { onCancel(); return; } if (can && mine.s) onGive(mine.track, mine.s, words.trim()); }}>
      <Group>
        <div className="row" data-work={work.id}>
          <KindGlyph kind="assistant" />
          <div className="row-grow"><div className="conn-name work-q">{titleCase(work.title)}</div></div>
        </div>
      </Group>
      {tracks.map((t) => (
        <Group key={t.track} label={STAGE_SHEET_WORDS[t.track]}>
          {t.stages.map((s) => (
            <Row key={s.stage}>
              <div className="row-grow" data-stage={s.stage}>
                <div className="conn-name">{s.outcome === "failed" ? FAILED_WORDS[s.stage] : STAGE_WORDS[s.stage]}</div>
                {/* The proof in the words it was given, never cut; who gave it and when, one grey. */}
                <HubFacts facts={[s.outcome === "failed" ? { text: proofCase(s.evidence), tone: "warn" } : { text: proofCase(s.evidence) }]} />
                <HubFacts facts={[{ text: STAGE_SHEET_WORDS.by(s.by) }, ...whenFacts(s.at).slice(0, 1)]} wrap={false} />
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
