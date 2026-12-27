import { useState } from "react";
import type { BrainMemoryRow } from "../ai/brainMemory";
import ClearMemorySheet, { clearMemory } from "./ClearMemorySheet";
import LargeTitleNav from "../shared/LargeTitleNav";
import { useBrainMemory, usePeople } from "../data/NotesProvider";
import { attemptWrite } from "../shared/guard";
import { showToast, hideToast } from "../shared/toast";
import { saveTextFile } from "../shared/saveTextFile";
import { writeTriageCursor } from "../brain/manual/triage";
import { Head, Card, Row, Foot } from "./kit";
import { todayISO } from "../schedule/calendar";

/**
 * Settings → Brain (Brain Manual v1). Export hands every brain_memory row
 * to the OS as JSON; Erase deletes them all and sends every contact back
 * to unsorted. An erased brain degrades cleanly: the pages read zero rows
 * and the prompt assembler falls back to DNA-only, with no errors.
 */
export default function BrainSettingsPage({ onBack }: { onBack: () => void }) {
  const brainSvc = useBrainMemory();
  const peopleSvc = usePeople();
  // What the erase would take, once he asks for it (M4). Null: nothing asked.
  const [clearing, setClearing] = useState<BrainMemoryRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    hideToast();
    if (!(await attemptWrite(async () => { setClearing(await brainSvc.list()); }))) setClearing(null);
  };

  const doExport = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await attemptWrite(async () => {
      const rows = await brainSvc.list();
      const day = todayISO();
      const sent = await saveTextFile(
        JSON.stringify(rows, null, 2),
        `jarvis-brain-${day}.json`,
        { title: "My Brain Export", mime: "application/json;charset=utf-8" },
      );
      if (sent) showToast({ message: "Brain Exported" });
    });
    setBusy(false);
    if (!ok) return;
  };

  // RETRY-SAFE (Dave 2026-09-28): every row is tried, a failure never stops
  // the rest, and anything left standing is counted and said out loud. The
  // erase re-reads what is left each time, so tapping it again finishes the
  // job instead of starting over. Only contacts that carry triage fields are
  // written, and their triage state is cleared rather than set, so a person
  // added by hand reads as sorted again and an import as unsorted.
  const doErase = async (rows: BrainMemoryRow[], keep: Set<string>) => {
    if (busy) return;
    setBusy(true);
    let left = 0;
    const ok = await attemptWrite(async () => {
      const brain = await clearMemory(brainSvc, rows, keep);
      left += brain.failed;
      const all = await peopleSvc.list();
      for (const p of all) {
        const roles = p.data.roles ?? [];
        const areaRoles = roles.filter((r) => typeof r !== "string");
        const hasTriage = areaRoles.length !== roles.length || p.data.roleNote != null || p.data.triageState !== undefined;
        if (!hasTriage) continue;
        // Triage strings go; the person sheet's per-area roles stay.
        try {
          await peopleSvc.update(p.id, {
            roles: areaRoles.length ? areaRoles : undefined,
            roleNote: undefined,
            triageState: undefined,
          });
        } catch { left++; }
      }
      writeTriageCursor(null);
    });
    setBusy(false);
    setClearing(null);
    if (!ok) return;
    if (left > 0) { showToast({ message: `Erase Stopped Short · ${left} Left · Erase Again to Finish` }); return; }
    showToast({ message: keep.size ? `Brain Erased · ${keep.size} Kept` : "Brain Erased" });
  };

  return (
    <div className="screen ruled">
      <LargeTitleNav title="Brain" lead="What HAiGEN remembers, and what it leaves alone." back="What It Remembers" onBack={onBack} />

      <Head label="Your Data" />
      <Card>
        <Row icon="export" label="Export My Brain" meta="Every Filed Row, as JSON" chev
          onClick={() => void doExport()} />
      </Card>

      {/* THE ACTION IS THE HEAD'S (Dave 2026-10-05, locked: an action never sits alone in a box). The card that held only Erase
          Brain Data is gone; the head carries the one capsule in the system red. It opens the list of what goes, each line his to keep (M4,
          22 December), and that sheet's own bar is the confirm. */}
      <Head label="Danger Zone"
        actions={[{ label: "Erase Brain Data", tone: "danger", onClick: () => void ask(), disabled: busy }]} />
      {/* Two plain notes, sentence case (field notes), no dot typed between them. */}
      <Foot>Decisions, principles, values, writing samples and facts are deleted</Foot>
      <Foot>Contacts stay, but their roles go back to Unsorted</Foot>
      {clearing && <ClearMemorySheet title="Erase Brain Data" verb="Erase" rows={clearing}
        note={clearing.length ? "Everything left off is erased for good" : "Nothing is filed, so only contact roles are reset"}
        onCancel={() => setClearing(null)} onConfirm={(keep) => void doErase(clearing, keep)} />}
    </div>
  );
}
