// H1 AGENTS (IMPLEMENTATION-SPEC.md 09). The AI switch, the brief, the
// assistants as cards with their mode and project, Add assistant. No
// verified adapter exists for this deployment, so Add makes a manual
// assistant (export and import); a Connect button that cannot connect is a
// false sign, so there is none.

import { KindGlyph } from "../shared/anatomy";
import { Card, Foot, Switch } from "../settings/kit";
import { pressable } from "../shared/pressable";
import { ADMIN_OFF, AI_OFF, AI_OFF_STILL_WORKS, BRIEF, EMPTY_AGENTS, MODES, MODE_LABEL, STATUS_WORD, SWEEP_ROW } from "./copy";
import type { HubConnection } from "./hubClient";
import HubFacts from "./HubFacts";
import { whenFacts } from "./format";
import WorkSection from "./WorkSection";
import type { AgentHub, ContinuityOverview, RoomState, TrackState, WakeProofBoard, WorkItem, WorkQuestion, WorkRequest } from "./hubClient";
import { lookFact, proofLines, PROOF_WORDS } from "./agentState";
import { CHECKIN_WORDS, ROOM_WORDS, lastWords, momentFacts } from "./hubWords";

// 2026-10-05 (catalog gate, R1 and R3): an assistant's row is its name, ONE
// grey (what it may do), and a status word that wears the key only when it
// MEANS something: Connected is green, an expired link is red (ran out), an
// unavailable one amber (stalled). "Manual" is how every assistant here is
// added, so it said nothing and sat beside the mode as a second grey; it
// shows nothing now (the detail page still names the transport). The project
// and the open-share count left the row for the same reason (a third and a
// fourth grey, "No Project Yet" a placeholder): the detail page carries both.
const STATUS_TONE: Record<string, string> = { connected: " fg-good", expired: " fact red", unavailable: " fact warn" };

const Chev = () => <div className="chev" />;

export default function AgentsTab({ connections, aiOn, adminOff, canToggle, onToggleAI, onOpenAgent, onAdd, onSweep, sweeping, work = null, onOpenQuestion, onOpenRequest, onOpenWork, hub = null, state = null, onOpenRoom, proof = null }: {
  connections: HubConnection[];
  aiOn: boolean;
  adminOff: boolean;
  /** False when there is no profile to write the switch to (a build with no backend). */
  canToggle: boolean;
  onToggleAI: () => void;
  onOpenAgent: (id: string) => void;
  onAdd: () => void;
  /** Runs the context sweep: expire what has run out, delete the copies whose time has come. */
  onSweep: () => void;
  sweeping: boolean;
  /** The agents' scoreboard (Phase 1 of the agent layer). Null draws nothing. */
  work?: ContinuityOverview | null;
  /** A question routed to him (Phase 2): opens it to answer. */
  onOpenQuestion?: (q: WorkQuestion) => void;
  onOpenRequest?: (r: WorkRequest) => void;
  onOpenWork?: (w: WorkItem, tracks: TrackState[]) => void;
  /** The hub (0078): the room and each assistant's check-in. Null: the room says it opens once assistants are connected. */
  hub?: AgentHub | null;
  /** The one state (0084, 0085): the Room's row says when something in it needs a look. */
  state?: RoomState | null;
  onOpenRoom?: () => void;
  /** Last night's wake check (0111). Null, on a server without it or when it could not be read, draws nothing. */
  proof?: WakeProofBoard | null;
}) {
  // Permissions by freedom: the assistant that may do the most leads.
  const live = connections.filter((c) => c.status !== "revoked").sort((a, b) => MODES.indexOf(b.mode) - MODES.indexOf(a.mode));
  const gone = connections.filter((c) => c.status === "revoked");
  const sayLocked = () => onToggleAI();
  const last = hub?.room.at(-1) ?? null;
  const look = lookFact(state);
  const roomFacts = look ? [look] : !hub ? [{ text: ROOM_WORDS.closed }] : last
    ? [{ text: lastWords(last) }, { text: momentFacts(last.at).join(" "), tone: "date" as const }] : [];
  const agentOf = (id: string) => hub?.agents.find((a) => a.connection_id === id) ?? null;
  const checked = proofLines(proof).filter((l) => live.some((c) => c.id === l.id));
  return (
    <>
      {/* THE HUB'S ORDER (hub A, "Show the last three verified jobs first, then Waiting For, Room and permissions by freedom"; Dave, 22 December
          2026: "Where a pick and the current app disagree, the pick wins."). HubFlow draws the checked work above this; the AI switch and the
          assistants are the permissions, so they close the page. */}
      <WorkSection part="yours" work={work} onOpenQuestion={onOpenQuestion} onOpenRequest={onOpenRequest} onOpenWork={onOpenWork} />

      {/* THE ROOM (Dave, 18 Dec: "One chat room inside the app where Dave and the agents talk to each other"). Its row says the last
          word in it; before the hub is live it says when it opens. */}
      {onOpenRoom && <div className="pad-x"><div className="card list-card-ruled">
        <div {...pressable(onOpenRoom)} className="row">
          <KindGlyph kind="assistant" />
          <div className="row-grow">
            <div className="conn-name">{ROOM_WORDS.row}</div>
            <HubFacts facts={roomFacts} />
          </div>
          <Chev />
        </div>
      </div></div>}

      <WorkSection part="rest" work={work} onOpenQuestion={onOpenQuestion} onOpenRequest={onOpenRequest} onOpenWork={onOpenWork} />

      <Foot>{BRIEF}</Foot>
      {/* Card carries its own .pad-x: wrapping it again put the card 16px in from every other card on the screen. */}
      <Card>
        <Switch icon="ai" label="AI" meta={adminOff ? ADMIN_OFF : aiOn ? undefined : AI_OFF} on={aiOn} onToggle={onToggleAI} ariaLabel="AI on or off" locked={adminOff || !canToggle} onLocked={sayLocked} />
      </Card>

      {live.length === 0 && (
        <div className="empty-state">
          <div className="empty-title">{EMPTY_AGENTS.title}</div>
          <div className="empty-sub">{EMPTY_AGENTS.sub}</div>
          <button className="btn btn-primary" onClick={onAdd}>{EMPTY_AGENTS.action}</button>
        </div>
      )}

      {live.length > 0 && (
        <>
          {/* Add Assistant is the section's own action, so it is the head's capsule (Dave 2026-10-05, locked). */}
          <div className="sh2 sh2-quiet"><span className="t">Assistants</span><button type="button" className="see-all pill-action" onClick={onAdd}>Add Assistant</button></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {live.map((c) => (
              <div {...pressable(() => onOpenAgent(c.id))} className="row" key={c.id}>
                <KindGlyph kind="assistant" />
                <div className="row-grow">
                  <div className="conn-name">{c.display_name}</div>
                  {/* A missed check-in beside its mode, in the warn colour (Astra: a consequential failure is always surfaced). On time says
                      nothing here: the next time is on the assistant's own page, and a third line squeezed the row. */}
                  <HubFacts facts={[{ text: MODE_LABEL[c.mode] }, agentOf(c.id)?.late && { text: CHECKIN_WORDS.late, tone: "warn" }]} />
                </div>
                {STATUS_TONE[c.status] && <span className={"row-status" + STATUS_TONE[c.status]}>{STATUS_WORD[c.status] ?? c.status}</span>}
                <Chev />
              </div>
            ))}
          </div></div>
        </>
      )}

      {/* THE NIGHTLY WAKE CHECK (0111; Dave, 27 December 2026: "Response time has got to be under a minute in here for all"). Once a night
          the server asks each assistant's door one question and times the answer. One line a name: the seconds, or that it took over a
          minute, or that nothing can wake it yet. A miss is also a line in Needs a Look. */}
      {checked.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">{PROOF_WORDS.head}</span></div>
          <div className="pad-x"><div className="card list-card-ruled" data-wake-proof>
            {checked.map((l) => (
              <div {...pressable(() => onOpenAgent(l.id))} className="row" key={l.key}>
                <KindGlyph kind="assistant" />
                <div className="row-grow">
                  <div className="conn-name">{l.name}</div>
                  <HubFacts facts={[l.fact]} />
                </div>
                <Chev />
              </div>
            ))}
          </div></div>
        </>
      )}

      {gone.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Revoked</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {gone.map((c) => (
              <div {...pressable(() => onOpenAgent(c.id))} className="row" key={c.id}>
                <KindGlyph kind="assistant" />
                <div className="row-grow">
                  <div className="conn-name">{c.display_name}</div>
                  <HubFacts facts={c.revoked_at ? whenFacts(c.revoked_at) : []} />
                </div>
                <Chev />
              </div>
            ))}
          </div></div>
        </>
      )}

      {/* The sweep's one door (slice 09 QA, 2026-10-04): nothing here runs on a timer, so clearing what has expired is the
          person's own tap. Always shown, because the person's own exports leave packages with no assistant at all. */}
      {/* AN ACTION NEVER SITS ALONE IN A BOX (Dave 2026-10-05, rule 12): the capsule stands by itself, and its note is under it. */}
      <div className="notice-clear-row">
        <button className="row-act hub-quiet" disabled={sweeping} onClick={onSweep}>{sweeping ? SWEEP_ROW.working : SWEEP_ROW.label}</button>
      </div>
      <Foot>{SWEEP_ROW.meta}</Foot>

      <Foot>{AI_OFF_STILL_WORKS}</Foot>
    </>
  );
}
