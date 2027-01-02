// AN AGENT'S REQUEST, AS HIS CARD (the agent layer, Phase 3, migration 0076). Dave's ruling of 18 December: an agent never writes on its
// own; it asks, and the change waits for his tap. The card shows exactly what will change (the task, the date, the priority, before and
// after), who asked, for which work, why, and (M076, 0108) what the assistant does otherwise. Approve makes it through the chat's own executor, with the record and Undo; Decline stands
// by itself under the card. A request the record has moved past says so in words and cannot be approved (Astra: a stale approval never runs).

import { KindGlyph } from "../shared/anatomy";
import { FormSheet, Group, Row, Note, ErrorLine } from "../shared/FormSheet";
import { titleCase } from "../shared/casing";
import { cardLines, confirmLabel, type ProposalContent } from "../chat/tools/proposals";
import type { AgentCard } from "../chat/tools/agentRequests";
import HubFacts from "./HubFacts";
import type { WorkRequest } from "./hubClient";

export const REQUEST_WORDS = {
  title: "Your Call",
  asked: (by: string) => titleCase(`Asked by ${by}`),
  change: "The Change",
  why: (w: string) => `Why: ${titleCase(w)}`,
  /** M076: what the assistant does instead if he says no. One plain line under the why; no tap on it does anything, and Approve never runs it. */
  otherwise: (w: string) => `Otherwise: ${titleCase(w)}`,
  decline: "Decline",
  working: "Working…",
  loading: "Reading the Record…",
  /** Why a card cannot be approved, from the record as it is now. */
  cannot: {
    gone: "That Task Is Gone · Nothing Can Change",
    done: "That Task Is Already Done · Nothing Can Change",
    changed: "That Task Changed Since It Was Asked · Nothing Can Change",
  },
  /** Why the server says a request can no longer be approved (0076's stale reasons). */
  stale: {
    expired: "Its Seven Days Ran Out",
    revoked: "That Assistant’s Access Was Revoked",
    held: "That Work Is On Hold",
    ruling: "A Newer Ruling Came First",
    changed: "The Record Changed First",
    // 0094: he set this assistant's asks to Never while its card waited. The same words the door answers a Never with.
    never: "Set to Never for This Assistant",
  },
} as const;

export type StaleReason = keyof typeof REQUEST_WORDS.stale;

/** The request's alternative, or null: absent on a server without 0108, and never drawn as an empty line. */
export const alternativeOf = (r: Pick<WorkRequest, "alternative">): string | null => (typeof r.alternative === "string" && r.alternative.trim() ? r.alternative.trim() : null);

export default function RequestSheet({ request: r, card, busy = false, error, onApprove, onDecline, onCancel }: {
  request: WorkRequest; card: AgentCard | null; busy?: boolean; error?: string | null;
  onApprove: (content: ProposalContent) => void; onDecline: () => void; onCancel: () => void;
}) {
  const content = card?.ok ? card.content : null;
  const stale = r.stale_reason ? REQUEST_WORDS.stale[r.stale_reason] : null;
  const lines = content ? cardLines(content) : [];
  const can = !!content && !stale && !busy;
  return (
    <FormSheet title={REQUEST_WORDS.title} onCancel={onCancel}
      saveLabel={busy ? REQUEST_WORDS.working : content ? confirmLabel(content) : REQUEST_WORDS.title}
      saveDisabled={!can} dirty={false} onSave={() => { if (can && content) onApprove(content); }}>
      <Group>
        <div className="row" data-request={r.id}>
          <KindGlyph kind="assistant" />
          <div className="row-grow">
            {/* What will change is the payload: in full, never cut. The first card line is the chat's question; the subject follows it. */}
            <div className="conn-name work-q">{lines[1] ? titleCase(lines[1]) : card ? REQUEST_WORDS.title : REQUEST_WORDS.loading}</div>
            <HubFacts facts={[stale ? { text: stale, tone: "warn" } : null, { text: REQUEST_WORDS.asked(r.agent) }, r.work_title ? { text: titleCase(r.work_title) } : null]} />
          </div>
        </div>
      </Group>
      {lines.length > 2 && (
        <Group label={REQUEST_WORDS.change}>
          {lines.slice(2).map((l) => <Row key={l}><div className="row-grow"><div className="conn-name work-q">{titleCase(l)}</div></div></Row>)}
        </Group>
      )}
      {r.reason && <Note>{REQUEST_WORDS.why(r.reason)}</Note>}
      {alternativeOf(r) && <Note>{REQUEST_WORDS.otherwise(alternativeOf(r)!)}</Note>}
      {card && !card.ok && <Note>{REQUEST_WORDS.cannot[card.why]}</Note>}
      {error && <ErrorLine text={error} />}
      <div className="notice-clear-row">
        <button type="button" className="row-act hub-quiet" disabled={busy} onClick={onDecline}>{REQUEST_WORDS.decline}</button>
      </div>
    </FormSheet>
  );
}
