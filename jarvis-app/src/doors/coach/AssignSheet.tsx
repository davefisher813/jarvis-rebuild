import { FormSheet, Group, Row } from "../../shared/FormSheet";
import { workoutTitle } from "../../shared/casing";
import { monthDay } from "../../money/bills";
import { WEEKDAY_FULL } from "../../gym/pins";
import type { Assignment, Client } from "../doorsModel";

// THE COACH'S DOOR, SCREEN 4: ASSIGN (Dave's order, 2026-12-14: "send a plan to a client; what lands on the client's side"). Preview.
//
// The house form sheet: what is sent (the plan and its days), to whom, from which day. Nothing is sent until Send; the receipt after it is
// the house toast with Undo (the snapshot rule), and what lands is the client's Today with the plan's source said in words (ClientToday,
// `fresh`). The client sees only the plan; the coach sees the client's log only as far as the client agreed at signup.

function weekday(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return WEEKDAY_FULL[(d.getDay() + 6) % 7] ?? "";
}

export default function AssignSheet({ plan, client, onSend, onCancel, onPickPlan, onPickClient, onPickStart }: {
  /** The plan as it will be sent: its first day is the start. */
  plan: Assignment; client: Client;
  onSend: () => void; onCancel: () => void;
  onPickPlan: () => void; onPickClient: () => void; onPickStart: () => void;
}) {
  const first = plan.days[0];
  const dayNames = [...new Set(plan.days.map((d) => workoutTitle(d.dayName)))];
  return (
    <FormSheet title="Send a Plan" saveLabel="Send" onSave={onSend} onCancel={onCancel}>
      <Group>
        <Row label="Plan" onClick={onPickPlan} chev><div className="row-value"><span className="fact">{plan.programName}</span></div></Row>
        <Row label="To" onClick={onPickClient} chev><div className="row-value"><span className="fact">{client.name}</span></div></Row>
        {first && <Row label="Starts" onClick={onPickStart} chev><div className="row-value"><span className="fact">{`${weekday(first.date)}, ${monthDay(first.date)}`}</span></div></Row>}
      </Group>
      <Group label="What Lands on Their Today">
        {dayNames.map((n) => (
          <Row key={n} label={n}><div className="row-value"><span className="fact">{weekdaysOf(plan, n)}</span></div></Row>
        ))}
      </Group>
    </FormSheet>
  );
}

function weekdaysOf(plan: Assignment, name: string): string {
  const days = [...new Set(plan.days.filter((d) => workoutTitle(d.dayName) === name).map((d) => weekday(d.date).slice(0, 3)))];
  return days.join(", ");
}
