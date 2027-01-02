// AN ASSISTANT'S DELETE REQUEST, AS HIS ONE CARD (migration 0121, 2 January 2027). Delete is never an assistant's to do: it asks, and this
// card is the whole of the ask. Every record it named is a line here, under its kind's icon and by the name the assistant saw, with where
// it stands now: one that is already gone or has changed says so and will be left alone. The delete is the card's one destructive button,
// it says how many will really go, and nothing goes without that tap. Not Now turns the ask down; Close leaves it waiting.

import { CoreSheet } from "../core/picks";
import { CoreLine } from "../core/CorePage";
import { kindMark } from "../shared/anatomy";
import { ErrorLine, Note } from "../shared/FormSheet";
import SkeletonRows from "../shared/SkeletonRows";
import { titleCase } from "../shared/casing";
import HubFacts from "./HubFacts";
import type { WorkRequest } from "./hubClient";
import { REQUEST_WORDS } from "./RequestSheet";
import { DELETE_WORDS, deleteCount, readDeletePayload, type DeleteLine } from "./deleteRequest";

export default function DeleteRequestSheet({ request: r, lines, busy = false, error, onApprove, onDecline, onCancel }: {
  request: WorkRequest;
  /** Each named record against the record as it is now; null while they are being read. */
  lines: DeleteLine[] | null;
  busy?: boolean; error?: string | null;
  onApprove: () => void; onDecline: () => void; onCancel: () => void;
}) {
  const asked = readDeletePayload(r.payload);
  const stale = r.stale_reason ? REQUEST_WORDS.stale[r.stale_reason] : null;
  const going = (lines ?? []).filter((l) => l.state === "there").length;
  const can = !!asked && !!lines && going > 0 && !stale && !busy;
  return (
    <CoreSheet title={DELETE_WORDS.title(asked ? asked.items.length : deleteCount(r.payload))} onClose={onCancel} closeLabel="Close">
      <div className="core-lines" data-request={r.id}>
        {/* Still being read: the lines' own places, unfilled (shared/SkeletonRows.tsx), one for each record asked for. */}
        {asked && !lines && !error && <SkeletonRows rows={asked.items.length} />}
        {asked && lines?.map((l) => (
          <CoreLine key={l.id} mark={kindMark(l.kind)} title={l.title} facts={[l.state === "there" ? DELETE_WORDS.kind[l.kind] : DELETE_WORDS.state[l.state]]} />
        ))}
      </div>
      <HubFacts facts={[stale ? { text: stale, tone: "warn" } : null, { text: DELETE_WORDS.asked(r.agent) }, r.work_title ? { text: titleCase(r.work_title) } : null]} />
      {asked && <Note>{DELETE_WORDS.why(asked.reason)}</Note>}
      {asked && lines && !stale && <Note>{going > 0 ? DELETE_WORDS.keeps : DELETE_WORDS.none}</Note>}
      {!asked && <ErrorLine text={DELETE_WORDS.bad} />}
      {error && <ErrorLine text={error} />}
      <div className="sheet-actions sheet-actions-pair">
        <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={onDecline}>{DELETE_WORDS.notNow}</button>
        <button type="button" className="btn btn-block btn-secondary destructive" disabled={!can} onClick={() => { if (can) onApprove(); }}>
          {busy ? DELETE_WORDS.working : DELETE_WORDS.act(going || (asked?.items.length ?? 0))}
        </button>
      </div>
    </CoreSheet>
  );
}
