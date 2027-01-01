import { useState } from "react";
import { HEALTH_CATEGORY_LABEL } from "../health/shareLine";
import { stamp } from "../gym/coaching";
import { shortDate } from "../shared/dateFormat";
import type { Choice, HealthLine, Link } from "./account";

export function healthLine(line: HealthLine) {
  const when = line.date ? shortDate(line.date) : stamp(new Date(line.at).toISOString());
  const value = line.category === "load" ? line.rpe + "/10" : line.category === "body" ? line.side :
    line.category === "fuel" ? line.ate ? "Ate" : "Did Not Eat" : "";
  return [HEALTH_CATEGORY_LABEL[line.category], when, value].filter(Boolean).join(" · ");
}

export function HealthSelection({ choices, link, busy, send }: {
  choices: Choice[]; link: Link; busy: boolean; send: (records: Choice[]) => Promise<boolean>;
}) {
  const [chosen, choose] = useState<string[]>([]);
  const [preview, show] = useState<Choice[]>();
  const available = choices.filter(c => !link.entries.some(r => r.source === c.id));
  const selected = available.filter(c => chosen.includes(c.id));
  if (preview) return <section>
    <h3 className="core-h2">Share with {link.peer}?</h3>
    {preview.map(c => <p key={c.id}>{healthLine(c.body)}</p>)}
    <button className="btn btn-secondary" disabled={busy} onClick={async () => {
      if (await send(preview)) choose([]);
      show(undefined);
    }}>Confirm Selected Entries</button>
    <button className="chip" onClick={() => show(undefined)}>Back to Entries</button>
  </section>;
  return <details>
    <summary>Choose Entries</summary>
    {!available.length && <p>Turn on an area and sync a new entry to choose it here</p>}
    {available.map(c => <button className="chip" key={c.id} aria-pressed={chosen.includes(c.id)}
      disabled={!chosen.includes(c.id) && selected.length >= 100}
      onClick={() => choose(chosen.includes(c.id) ? chosen.filter(id => id !== c.id) : [...chosen, c.id])}>
      {chosen.includes(c.id) ? "Selected · " : ""}{healthLine(c.body)}</button>)}
    {!!selected.length && <button className="btn btn-secondary" onClick={() => show(selected)}>Preview {selected.length}</button>}
  </details>;
}
