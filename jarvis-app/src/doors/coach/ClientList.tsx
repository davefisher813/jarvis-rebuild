import PageHeader from "../../shared/PageHeader";
import { pressable } from "../../shared/pressable";
import { lineCase } from "../../shared/casing";
import { weekPicture, type Assignment, type Client } from "../doorsModel";
import type { WorkoutData } from "../../gym/types";
import { WEEKDAY_FULL } from "../../gym/pins";

// THE COACH'S DOOR, SCREEN 1: THE CLIENT LIST (Dave's order, 2026-12-14: "roster, each client with this week's one-line picture ('3 of 4
// done; squat up 10 lb')"). Preview: the app does not open it yet.
//
// Each row is the house row: the name, then ONE line of facts the CSS separates (never a dot in a string). The line is read from the plan
// (how many days) and the log (how many done, what moved), never a score. A missed day is said once, on that client's line, as its weekday
// and nothing else: no streak, no count of misses, no colour of blame. The add is the head's capsule (Dave 2026-10-05, locked).

export interface Roster { client: Client; plan: Assignment | null; log: WorkoutData[] }

const CHEV = <div className="chev" />;

function dayName(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return WEEKDAY_FULL[(d.getDay() + 6) % 7] ?? "";
}

export function WeekLine({ plan, log, today }: { plan: Assignment | null; log: WorkoutData[]; today: string }) {
  if (!plan) return <div className="facts"><span className="fact">No Plan Yet</span></div>;
  const p = weekPicture(plan, log, today);
  const missed = p.missed[p.missed.length - 1];
  return (
    <div className="facts">
      {p.planned > 0 && <span className={"fact" + (p.done === p.planned ? " good" : "")}>{`${p.done} of ${p.planned} Done`}</span>}
      {p.change && <span className="fact">{lineCase(`${p.change.lift} up ${p.change.by} ${p.change.unit}`)}</span>}
      {missed && <span className="fact">{"Missed " + dayName(missed.date)}</span>}
    </div>
  );
}

export default function ClientList({ roster, today, onOpen, onAdd }: { roster: Roster[]; today: string; onOpen: (id: string) => void; onAdd: () => void }) {
  return (
    <div className="screen ruled health-ruled wo-screen">
      <PageHeader title="Clients" />
      <div className="sh2 sh2-quiet"><span className="t">This Week</span>
        <button type="button" className="see-all pill-action" onClick={onAdd}>Add Client</button>
      </div>
      {roster.length > 0 && (
        <div className="pad-x list-card"><div className="card list-card-ruled">
          {roster.map(({ client, plan, log }) => (
            <div className="row" key={client.id} {...pressable(() => onOpen(client.id))} aria-label={"Open " + client.name}>
              <div className="row-grow">
                <div className="conn-name truncate">{client.name}</div>
                <WeekLine plan={plan} log={log} today={today} />
              </div>
              {CHEV}
            </div>
          ))}
        </div></div>
      )}
      <div className="screen-foot" />
    </div>
  );
}
