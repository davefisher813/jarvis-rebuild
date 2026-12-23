import { useEffect, useState } from "react";
import type { Store } from "@core";
import { FormSheet, Group, Note, Row } from "../shared/FormSheet";
import { LineGlyph } from "../shared/lineIcons";
import { titleCase } from "../shared/casing";
import { heldText, savedToastText } from "../shared/saved";
import { hideToast, showToast } from "../shared/toast";
import { notifyFreshLists, ALL_LISTS } from "./store";
import { KEPT_EVENT, dropKept, keptFields, readKept, type KeptVersion } from "./keptVersions";

// BOTH VERSIONS, THEN HIS PICK (fine:56 "Compare both before merging"; Dave, 22 December 2026). The message stays up until he looks, and it
// comes back at the next open while anything waits. Closing the sheet decides nothing.
export default function KeptVersions({ store, userId }: { store: Store; userId: string }) {
  const [open, setOpen] = useState<KeptVersion | null>(null);
  useEffect(() => {
    const ask = (e?: Event) => {
      const n = readKept(userId).length;
      if (n === 0) return;
      e?.preventDefault();
      showToast({ error: true, message: n === 1 ? "1 Older Edit Kept to Compare" : `${n} Older Edits Kept to Compare`,
        actionLabel: "Compare", onAction: () => { hideToast(); setOpen(readKept(userId)[0] ?? null); } });
    };
    ask();
    window.addEventListener(KEPT_EVENT, ask);
    return () => window.removeEventListener(KEPT_EVENT, ask);
  }, [userId]);

  if (!open) return null;
  const next = () => {
    dropKept(userId, open.id);
    setOpen(readKept(userId)[0] ?? null);
  };
  const saveMine = async () => {
    try {
      const r = await store.update(open.ownerId, open.id, open.mine);
      if (r === false) { showToast({ message: "That Record Is Gone" }); next(); return; }
      notifyFreshLists(ALL_LISTS);
      showToast({ message: savedToastText("Your Edit Is Saved", heldText("Your Edits"), r === "queued") });
      next();
    } catch { showToast({ error: true, message: "Couldn't Save · Try Again" }); }
  };
  return (
    <FormSheet title="Compare Edits" onCancel={() => setOpen(null)} onSave={() => void saveMine()} saveLabel="Use Mine">
      <Note>{titleCase(open.name)}</Note>
      {keptFields(open).map((f) => (
        <Group key={f.key} label={f.label}>
          <Row lead={<LineGlyph name="device" />} label={f.mine} meta="Yours, Made Earlier" />
          <Row lead={<LineGlyph name="cloud" />} label={f.saved} meta="Saved Now, Made Later" />
        </Group>
      ))}
      <Group label="Your Choice">
        <Row lead={<LineGlyph name="check" />} label="Keep What Is Saved" onClick={() => { next(); showToast({ message: "Kept the Newer Edit" }); }} chev />
      </Group>
    </FormSheet>
  );
}
