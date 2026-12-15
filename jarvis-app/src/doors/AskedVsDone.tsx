import { formatSet } from "../gym/measures";
import { lineCase, liftTitle } from "../shared/casing";
import type { AskedDone } from "./doorsModel";
import type { SetEntry } from "../gym/types";

// ASKED AGAINST DONE: one exercise, the plan's sets beside the log's, the same block on the coach's client page (surface 2) and on the
// client's receipt (surface 10). The plan and the log are two objects (doors/model.ts); this only sets them side by side.
//   - Asked is what the plan prescribed, set by set, white.
//   - Done is what was logged, set by set, green. Skipped says Skipped, in the row's one grey. Nothing logged yet says nothing.
// Runs of identical sets are counted ("3 × 230 Lb × 5"), so a long strip stays one line per distinct set.

function runs(ex: Pick<AskedDone, "kind" | "unit">, sets: SetEntry[]): string[] {
  const out: { text: string; n: number }[] = [];
  for (const s of sets) {
    const text = lineCase(formatSet({ kind: ex.kind, unit: ex.unit }, s));
    const last = out[out.length - 1];
    if (last && last.text === text) last.n++;
    else out.push({ text, n: 1 });
  }
  return out.map((r) => (r.n > 1 ? `${r.n} × ${r.text}` : r.text));
}

export default function AskedVsDone({ row, showDone = true }: { row: AskedDone; showDone?: boolean }) {
  return (
    <div className="row-grow">
      <div className="conn-name truncate">{liftTitle(row.name)}</div>
      <div className="k-vs">
        <div className="k-vs-col">
          <span className="k-vs-k">Asked</span>
          {runs(row, row.asked).map((t) => <span className="k-vs-v asked" key={t}>{t}</span>)}
        </div>
        {showDone && (row.skipped || row.done) && (
          <div className="k-vs-col">
            <span className="k-vs-k">Done</span>
            {row.skipped
              ? <span className="k-vs-v quiet">Skipped</span>
              : runs(row, row.done ?? []).map((t) => <span className="k-vs-v done" key={t}>{t}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}
