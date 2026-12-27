import { useCallback, useEffect, useState } from "react";
import { useOptionalChat, useTrash } from "../data/NotesProvider";
import { TRASH_DAYS, type TrashEntry } from "../data/trash";
import LargeTitleNav from "../shared/LargeTitleNav";
import LoadFailed from "../shared/LoadFailed";
import RowActionSheet from "../shared/RowActionSheet";
import { attemptWrite } from "../shared/guard";
import type { LineIcon } from "../shared/lineIcons";
import { showToast } from "../shared/toast";
import { lineCase } from "../shared/casing";
import { shortDateFromMs } from "../shared/dateFormat";
import { Trash2 } from "../shared/icons";
import { Card, Foot, Head, Row, Wrap } from "./kit";

// THE TRASH (M050 "Confirm > Move to trash > Restore available"). What was deleted anywhere but Notes, newest first, thirty days each. A row
// opens its two answers; Restore puts the record back as it was, under its own id.
const KIND: Record<string, { word: string; icon: LineIcon; name: string }> = {
  task: { word: "Task", icon: "task", name: "text" }, event: { word: "Event", icon: "calendar", name: "title" },
  project: { word: "Project", icon: "project", name: "title" }, goal: { word: "Goal", icon: "goal", name: "title" },
  money_bill: { word: "Bill", icon: "receipt", name: "vendor" }, person: { word: "Contact", icon: "account", name: "name" },
  decision_record: { word: "Decision", icon: "check", name: "decision" },
  // A message he deleted from a conversation (26 December 2026). A whole chat he deletes is still deleted for good, as it always was.
  chat_message: { word: "Message", icon: "words", name: "text" },
};
const kindOf = (e: TrashEntry) => KIND[e.entityType] ?? { word: "Item", icon: "trash" as LineIcon, name: "title" };
const nameOf = (e: TrashEntry) => { const v = e.data[kindOf(e).name]; const one = typeof v === "string" ? v.trim().split("\n")[0]! : ""; return one ? (one.length > 90 ? one.slice(0, 88).trimEnd() + "…" : one) : `Untitled ${kindOf(e).word}`; };

export default function TrashPage({ onBack, back = "System" }: { onBack: () => void; back?: string }) {
  const trash = useTrash();
  const chat = useOptionalChat();
  const [rows, setRows] = useState<TrashEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [acting, setActing] = useState<TrashEntry | null>(null);
  const load = useCallback(() => trash.list().then((r) => { setRows(r); setFailed(false); }, () => setFailed(true)), [trash]);
  useEffect(() => { void load(); }, [load]);
  const run = async (what: () => Promise<void>, said: string) => {
    if (!(await attemptWrite(what))) return;
    showToast({ message: said });
    await load();
  };
  return (
    <Wrap>
      <LargeTitleNav title="Trash" lead={`What you delete waits here for ${TRASH_DAYS} days.`} back={back} onBack={onBack} />
      {failed && <LoadFailed what="the Trash" onRetry={() => void load()} />}
      {!failed && rows?.length === 0 && (
        <div className="empty-state">
          <div className="empty-icon cat-fg-slate"><Trash2 className="ic" /></div>
          <div className="empty-title">Nothing in the Trash</div>
          <div className="empty-sub">Deleted Tasks, Events, Projects, Goals, Bills, Contacts, Decisions and Messages Show Here</div>
        </div>
      )}
      {!failed && rows && rows.length > 0 && <>
        <Head label="Deleted" count={rows.length} />
        <Card>
          {rows.map((e) => <Row key={e.id} icon={kindOf(e).icon} label={lineCase(nameOf(e))} meta={kindOf(e).word}
            value={<span className="fact date">{shortDateFromMs(Date.parse(e.deletedAt))}</span>} chev onClick={() => setActing(e)} />)}
        </Card>
      </>}
      <Foot>Deleted notes wait in Notes, under Recently Deleted</Foot>
      {acting && <RowActionSheet title={lineCase(nameOf(acting))} onCancel={() => setActing(null)} actions={[
        { label: "Restore", onPick: () => { const e = acting; setActing(null); void run(() => trash.restore(e).then(() => { if (e.entityType === "chat_message") return chat?.heard(e.id); return undefined; }), `${kindOf(e).word} Restored`); } },
        // What was sent with a message goes with it: the bytes are his, and for good means for good. A file that will not go is asked again
        // at the next look (`TrashService.gone`); it never holds up the delete.
        { label: "Delete Forever", destructive: true, onPick: () => { const e = acting; setActing(null); void run(() => trash.gone(e).then(() => undefined), "Deleted for Good"); } },
      ]} />}
    </Wrap>
  );
}
