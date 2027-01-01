import { useCallback, useEffect, useState } from "react";
import { useOptionalChat, useOptionalNotes, useTrash } from "../data/NotesProvider";
import { KIND_FINANCES, KIND_REMINDER, KIND_TRACKER, ofKind } from "../data/useDeleted";
import { ENTITY_NOTE, type NoteData } from "../notes/types";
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

// THE TRASH (M050 "Confirm > Move to trash > Restore available"). What was deleted, newest first, thirty days each. A row opens its two
// answers; Restore puts the record back as it was, under its own id.
//
// ONE TRASH (E6, the easy-for-users list of 28 December 2026: "Deleted notes show in it with everything else"). A deleted note keeps its
// own deleted date and still shows in Notes under Recently Deleted; it is listed here as well, from that same date, and its two answers are
// the notes' own (un-delete, delete for good), so there is one place to look and neither copy can disagree with the other.
//
// OPENED FROM ONE LIST (E1), it stands on that list's kind of thing, with everything else one tap away at its foot.
const KIND: Record<string, { word: string; icon: LineIcon; name: string }> = {
  task: { word: "Task", icon: "task", name: "text" }, event: { word: "Event", icon: "calendar", name: "title" },
  project: { word: "Project", icon: "project", name: "title" }, goal: { word: "Goal", icon: "goal", name: "title" },
  money_bill: { word: "Bill", icon: "receipt", name: "vendor" }, person: { word: "Contact", icon: "account", name: "name" },
  decision_record: { word: "Decision", icon: "check", name: "decision" },
  category: { word: "Area", icon: "project", name: "name" }, account: { word: "Account", icon: "money", name: "name" },
  money_account: { word: "Tracker Account", icon: "money", name: "name" }, money_sub: { word: "Subscription", icon: "receipt", name: "merchantName" },
  // A message he deleted from a conversation (26 December 2026). A whole chat he deletes is still deleted for good, as it always was.
  chat_message: { word: "Message", icon: "words", name: "text" },
  [ENTITY_NOTE]: { word: "Note", icon: "words", name: "title" },
};
/** What a list calls its own deleted things, for the head when the Trash was opened from that list. */
const MANY: Record<string, string> = {
  task: "Tasks", [KIND_REMINDER]: "Reminders", event: "Events", project: "Projects", goal: "Goals", money_bill: "Bills", person: "Contacts",
  category: "Areas", [KIND_FINANCES]: "Bills and Accounts", [KIND_TRACKER]: "Accounts and Subscriptions",
  decision_record: "Decisions", chat_message: "Messages", [ENTITY_NOTE]: "Notes",
};
const kindOf = (e: TrashEntry) => KIND[e.entityType] ?? { word: "Item", icon: "trash" as LineIcon, name: "title" };
const nameOf = (e: TrashEntry) => { const v = e.data[kindOf(e).name]; const one = typeof v === "string" ? v.trim().split("\n")[0]! : ""; return one ? (one.length > 90 ? one.slice(0, 88).trimEnd() + "…" : one) : `Untitled ${kindOf(e).word}`; };

export default function TrashPage({ onBack, back = "System", kind }: { onBack: () => void; back?: string; /** The one kind a list opened it on. */ kind?: string }) {
  const trash = useTrash();
  const chat = useOptionalChat();
  const notes = useOptionalNotes();
  const [all, setAll] = useState<TrashEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [acting, setActing] = useState<TrashEntry | null>(null);
  const [only, setOnly] = useState(kind ?? null);
  const load = useCallback(async () => {
    try {
      const [kept, gone] = await Promise.all([trash.list(), notes ? notes.listNotes({ includeDeleted: true }) : Promise.resolve([])]);
      const deleted: TrashEntry[] = gone.flatMap((n) => { const at = (n.data as unknown as NoteData).deletedAt; return at ? [{ id: n.id, entityType: ENTITY_NOTE, data: n.data, deletedAt: new Date(at).toISOString() }] : []; });
      setAll([...kept, ...deleted].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)));
      setFailed(false);
    } catch { setFailed(true); }
  }, [trash, notes]);
  const rows = all && only ? all.filter((e) => ofKind(e, only)) : all;
  const rest = all && only ? all.length - (rows?.length ?? 0) : 0;
  const isNote = (e: TrashEntry) => e.entityType === ENTITY_NOTE;
  const restore = async (e: TrashEntry) => {
    if (isNote(e)) { if (!(await notes?.untrashNote(e.id))) throw new Error("not written"); return; }
    await trash.restore(e);
    if (e.entityType === "chat_message") await chat?.heard(e.id);
  };
  const forever = async (e: TrashEntry) => { if (isNote(e)) await notes?.deleteNote(e.id); else await trash.gone(e); };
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
      {!failed && rows?.length === 0 && !only && (
        <div className="empty-state">
          <div className="empty-icon cat-fg-slate"><Trash2 className="ic" /></div>
          <div className="empty-title">Nothing in the Trash</div>
          <div className="empty-sub">Deleted Tasks, Events, Notes, Areas, Contacts, Accounts and the Rest Show Here</div>
        </div>
      )}
      {/* Opened on one list's kind with none of that kind in it: it says so, and the whole Trash is the one next step. */}
      {!failed && rows?.length === 0 && only && (
        <div className="empty-state">
          <div className="empty-icon cat-fg-slate"><Trash2 className="ic" /></div>
          <div className="empty-title">Nothing Deleted Here</div>
          <div className="empty-sub">{`No Deleted ${MANY[only] ?? "Items"} in the Last 30 Days`}</div>
          <button type="button" className="btn btn-secondary" onClick={() => setOnly(null)}>Show Everything in the Trash</button>
        </div>
      )}
      {!failed && rows && rows.length > 0 && <>
        <Head label={only ? `Deleted ${MANY[only] ?? "Items"}` : "Deleted"} count={rows.length} />
        <Card>
          {rows.map((e) => <Row key={e.id} icon={kindOf(e).icon} label={lineCase(nameOf(e))} meta={kindOf(e).word}
            value={<span className="fact date">{shortDateFromMs(Date.parse(e.deletedAt))}</span>} chev onClick={() => setActing(e)} />)}
        </Card>
      </>}
      {!failed && only && rest > 0 && (rows?.length ?? 0) > 0 && (
        <div className="pad-x conn-action"><button type="button" className="btn btn-tertiary btn-block" onClick={() => setOnly(null)}>Show Everything in the Trash</button></div>
      )}
      {!notes && <Foot>Deleted notes wait in Notes, under Recently Deleted</Foot>}
      {acting && <RowActionSheet title={lineCase(nameOf(acting))} onCancel={() => setActing(null)} actions={[
        { label: "Restore", onPick: () => { const e = acting; setActing(null); void run(() => restore(e), `${kindOf(e).word} Restored`); } },
        // What was sent with a message goes with it: the bytes are his, and for good means for good. A file that will not go is asked again
        // at the next look (`TrashService.gone`); it never holds up the delete.
        { label: "Delete Forever", destructive: true, onPick: () => { const e = acting; setActing(null); void run(() => forever(e), "Deleted for Good"); } },
      ]} />}
    </Wrap>
  );
}
