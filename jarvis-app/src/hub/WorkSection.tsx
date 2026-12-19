// THE AGENT LAYER ON THE AI HUB (Phase 1, migration 0074; Alfred's order, 2026-12-19). Dave's balance rule: "visible as a
// benefit, invisible as machinery. The user sees the scoreboard, never the playbook." So this is the scoreboard and nothing
// else: what is waiting on him, what the agents have in hand and who owns each next step (Alfred 4), what is on hold (Alfred
// 8), and the rulings every agent reads the same way (Alfred 2). No checkpoint, no cursor, no artifact list. An uncertainty an
// agent recorded is always on its row (Astra's addition: a consequential failure or uncertainty is never buried).
//
// Nothing to show, nothing drawn (a row with nothing to say shows nothing). A hold or a ruling of his own goes in through the talk
// bar in a later phase, never through a form here. Phase 2 (0075): a question routed to him leads Waiting on You, and a tap opens
// it to answer (QuestionSheet).

import HubFacts from "./HubFacts";
import { pressable } from "../shared/pressable";
import { titleCase } from "../shared/casing";
import { whenFacts } from "./format";
import type { ContinuityOverview, Ruling, WorkItem, WorkQuestion } from "./hubClient";

export const WORK_WORDS = {
  yours: "Waiting on You",
  inHand: "In Hand",
  holds: "On Hold",
  rulings: "Your Rulings",
  held: "On Hold",
  blocked: "Blocked",
  relayed: (by: string) => `Relayed by ${titleCase(by)}`,
  yourWords: "Your Words",
  asked: (by: string) => titleCase(`Asked by ${by}`),
  overdue: "Past Its Deadline",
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

export default function WorkSection({ work, onOpenQuestion }: { work: ContinuityOverview | null; onOpenQuestion?: (q: WorkQuestion) => void }) {
  if (!work) return null;
  const questions = work.questions ?? [];
  // An item that waits on one of his questions is drawn once, as the question.
  const asked = new Set(questions.flatMap((q) => [q.work_item_id, ...q.blocked_work]).filter((x): x is string => !!x));
  const yours = work.items.filter((w) => isYours(w) && !(w.status === "waiting" && asked.has(w.id)));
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
  const questionRow = (q: WorkQuestion) => (
    <div className="row" key={q.id} data-question={q.id} {...(onOpenQuestion ? pressable(() => onOpenQuestion(q)) : {})}>
      <div className="row-grow">
        <div className="conn-name work-q">{titleCase(q.question)}</div>
        <HubFacts facts={[q.overdue ? { text: WORK_WORDS.overdue, tone: "warn" } : null, { text: WORK_WORDS.asked(q.asked_by) }]} />
      </div>
      {onOpenQuestion && <div className="chev"></div>}
    </div>
  );
  return (
    <>
      {block(WORK_WORDS.yours, [...questions.map(questionRow), ...yours.map((w) => workRow(w, true))], "yours")}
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
