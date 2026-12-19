// THE AGENT LAYER ON THE AI HUB (Phase 1, migration 0074; Alfred's order, 2026-12-19). Dave's balance rule: "visible as a
// benefit, invisible as machinery. The user sees the scoreboard, never the playbook." So this is the scoreboard and nothing
// else: what is waiting on him, what the agents have in hand and who owns each next step (Alfred 4), what is on hold (Alfred
// 8), and the rulings every agent reads the same way (Alfred 2). No checkpoint, no cursor, no artifact list. An uncertainty an
// agent recorded is always on its row (Astra's addition: a consequential failure or uncertainty is never buried).
//
// Nothing to show, nothing drawn (a row with nothing to say shows nothing). Read only: a hold or a ruling of his own goes in
// through the talk bar in a later phase, never through a form here.

import HubFacts from "./HubFacts";
import { titleCase } from "../shared/casing";
import { whenFacts } from "./format";
import type { ContinuityOverview, Ruling, WorkItem } from "./hubClient";

export const WORK_WORDS = {
  yours: "Waiting on You",
  inHand: "In Hand",
  holds: "On Hold",
  rulings: "Your Rulings",
  held: "On Hold",
  blocked: "Blocked",
  relayed: (by: string) => `Relayed by ${titleCase(by)}`,
  yourWords: "Your Words",
} as const;

const isYours = (w: WorkItem) => w.next_owner.trim().toLowerCase() === "dave";

/** The one grey line a work row says: the actual question if it waits on one, otherwise who owns the next step. */
function workFacts(w: WorkItem, yours: boolean) {
  return [
    // The key colour, only for meaning: a hold, else a block. An uncertainty has its own line, in its own words, below.
    w.held ? { text: WORK_WORDS.held, tone: "warn" as const } : w.blocked_by.length > 0 ? { text: WORK_WORDS.blocked, tone: "red" as const } : null,
    { text: titleCase(yours ? (w.waiting_on ?? w.goal) : w.next_owner) },
  ];
}

function rulingFacts(r: Ruling) {
  return [...whenFacts(r.ruled_at).slice(0, 1), { text: r.source_kind === "direct" ? WORK_WORDS.yourWords : r.relayed_by ? WORK_WORDS.relayed(r.relayed_by) : titleCase(r.source_kind) }];
}

export default function WorkSection({ work }: { work: ContinuityOverview | null }) {
  if (!work) return null;
  const yours = work.items.filter(isYours);
  const inHand = work.items.filter((w) => !isYours(w));
  const rulings = work.rulings.slice(0, 5);
  const block = (label: string, rows: React.ReactNode[], key: string) => rows.length === 0 ? null : (
    <div key={key}>
      <div className="sh2 sh2-quiet"><span className="t">{label}</span><span className="n">{rows.length}</span></div>
      <div className="pad-x"><div className="card list-card-ruled">{rows}</div></div>
    </div>
  );
  const workRow = (w: WorkItem, mine: boolean) => (
    <div className="row" key={w.id} data-work={w.id}>
      <div className="row-grow">
        <div className="conn-name">{titleCase(w.title)}</div>
        {/* What waits on him wraps in full: the actual question is the payload, never cut to an ellipsis (Alfred 5). */}
        <HubFacts facts={workFacts(w, mine)} wrap={mine} />
        {/* The uncertainty itself, in the agent's words, never only a badge. */}
        {w.uncertain && <HubFacts facts={[{ text: titleCase(w.uncertain), tone: "warn" }]} />}
      </div>
    </div>
  );
  return (
    <>
      {block(WORK_WORDS.yours, yours.map((w) => workRow(w, true)), "yours")}
      {block(WORK_WORDS.inHand, inHand.map((w) => workRow(w, false)), "inhand")}
      {block(WORK_WORDS.holds, work.holds.map((h) => (
        <div className="row" key={h.id}>
          <div className="row-grow">
            <div className="conn-name">{titleCase(h.words)}</div>
            <HubFacts facts={[{ text: titleCase(h.work_title ?? h.scope ?? "") }]} wrap={false} />
          </div>
        </div>
      )), "holds")}
      {block(WORK_WORDS.rulings, rulings.map((r) => (
        <div className="row" key={r.id}>
          <div className="row-grow">
            <div className="conn-name">{titleCase(r.title)}</div>
            <HubFacts facts={rulingFacts(r)} wrap={false} />
          </div>
        </div>
      )), "rulings")}
    </>
  );
}
