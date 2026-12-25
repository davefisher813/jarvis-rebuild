import { useState } from "react";
import type { BrainMemoryRow } from "../ai/brainMemory";
import type { BrainMemoryService } from "../ai/brainMemoryService";
import { FormSheet, Group, Note, SwitchRow } from "../shared/FormSheet";
import { LineGlyph } from "../shared/lineIcons";
import { lineCase } from "../shared/casing";

// THE LIST BEFORE THE CLEAR (M4 "Show affected preferences before clearing. Keep only individually selected ones as newly confirmed
// standalone preferences. Remove old source text"; Dave, 22 December 2026: where a pick and the current app disagree, the pick wins).
// One sheet for both clears, the brain's and the chat's. Nothing is on until he turns it on, and nothing goes until the bar's own verb.
export default function ClearMemorySheet({ title, verb, rows, note, onCancel, onConfirm }: {
  title: string; verb: string; rows: readonly { id: string; data: { text: string } }[]; note: string;
  onCancel: () => void; onConfirm: (keep: Set<string>) => void;
}) {
  const [keep, setKeep] = useState<Set<string>>(() => new Set());
  const flip = (id: string) => setKeep((k) => { const n = new Set(k); if (!n.delete(id)) n.add(id); return n; });
  return (
    <FormSheet title={title} onCancel={onCancel} onSave={() => onConfirm(keep)} saveLabel={verb}>
      {rows.length > 0 && (
        <div className="say-list"><Group label="Turn On What to Keep">
          {rows.map((r) => (
            <SwitchRow key={r.id} tone="cat-fg-purple" glyph={<LineGlyph name="brain" />} label={lineCase(r.data.text)}
              on={keep.has(r.id)} onToggle={() => flip(r.id)} ariaLabel={`Keep ${r.data.text}`} />
          ))}
        </Group></div>
      )}
      <Note>{note}</Note>
    </FormSheet>
  );
}

/** Clears the rows, and leaves each kept one standing alone: his own words, confirmed now, with nothing of where they came from. */
export async function clearMemory(svc: BrainMemoryService, rows: BrainMemoryRow[], keep: Set<string>): Promise<{ failed: number }> {
  let failed = 0;
  for (const r of rows) {
    try {
      if (!keep.has(r.id)) await svc.unfile(r.id);
      // Written empty, never left out: a field that is only missing survives the server's merge.
      else if (!(await svc.update(r.id, { source: "brain", why: "", linkedItemIds: [], ...(r.data.supersedes ? { supersedes: "" } : {}), ...(r.data.supersededBy ? { supersededBy: "" } : {}) }))) failed++;
    } catch { failed++; }
  }
  return { failed };
}
