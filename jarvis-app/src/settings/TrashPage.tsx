import { useCallback, useEffect, useState } from "react";
import type { OneShot } from "../shell/intents";
import { useOptionalChat, useOptionalNotes, useTrash } from "../data/NotesProvider";
import { KIND_FINANCES, KIND_REMINDER, KIND_TRACKER, ofKind } from "../data/useDeleted";
import { ENTITY_NOTE } from "../notes/types";
import { NO_LINKS, TRASH_DAYS, linksBackWords, type LinksBack, type TrashEntry } from "../data/trash";
import LargeTitleNav from "../shared/LargeTitleNav";
import LoadFailed from "../shared/LoadFailed";
import RowActionSheet from "../shared/RowActionSheet";
import GymSwipeRow from "../gym/GymSwipeRow";
import { attemptWrite } from "../shared/guard";
import { deletedNotes, kindOf, nameOf } from "../data/trashLabels";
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
/** What a list calls its own deleted things, for the head when the Trash was opened from that list. */
const MANY: Record<string, string> = {
  task: "Tasks", [KIND_REMINDER]: "Reminders", event: "Events", project: "Projects", goal: "Goals", money_bill: "Bills", person: "Contacts",
  category: "Areas", [KIND_FINANCES]: "Bills and Accounts", [KIND_TRACKER]: "Accounts and Subscriptions",
  decision_record: "Decisions", chat_message: "Messages", [ENTITY_NOTE]: "Notes",
};
export default function TrashPage({ onBack, back = "System", kind, target }: { target?: OneShot<string>; onBack: () => void; back?: string; /** The one kind a list opened it on. */ kind?: string }) {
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
      setAll([...kept, ...deletedNotes(gone)].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)));
      setFailed(false);
    } catch { setFailed(true); }
  }, [trash, notes]);
  const rows = all && only ? all.filter((e) => ofKind(e, only)) : all;
  const rest = all && only ? all.length - (rows?.length ?? 0) : 0;
  const isNote = (e: TrashEntry) => e.entityType === ENTITY_NOTE;
  // The links other records lost when it was deleted come back with it, where they still can (M050; data/trash.ts), and the receipt
  // says how many did and how many could not.
  const restore = async (e: TrashEntry): Promise<LinksBack> => {
    if (isNote(e)) { if (!(await notes?.untrashNote(e.id))) throw new Error("not written"); return NO_LINKS; }
    const links = await trash.restore(e);
    if (e.entityType === "chat_message") await chat?.heard(e.id);
    return links;
  };
  const forever = async (e: TrashEntry) => { if (isNote(e)) await notes?.deleteNote(e.id); else await trash.gone(e); };
  useEffect(() => { void load(); }, [load]);
  // A hit opens the exact row's Restore action. A stale link must never open a namesake.
  const targetId = target?.value, clearTarget = target?.clear;
  useEffect(() => {
    if (!targetId || !all || failed) return;
    const row = all.find((e) => e.id === targetId);
    setActing(row ?? null);
    if (!row) showToast({ error: true, message: "That Item Is No Longer in the Trash" });
    clearTarget?.();
  }, [all, failed, targetId, target?.nonce, clearTarget]);
  const run = async (what: () => Promise<LinksBack | void>, said: string) => {
    let links = "";
    if (!(await attemptWrite(async () => { const r = await what(); links = r ? linksBackWords(r) : ""; }))) return;
    showToast({ message: links ? `${said} \u00b7 ${links}` : said });
    await load();
  };
  const putBack = (e: TrashEntry) => void run(() => restore(e), `${kindOf(e).word} Restored`);
  // What was sent with a message goes with it: the bytes are his, and for good means for good. A file that will not go is asked again
  // at the next look (`TrashService.gone`); it never holds up the delete.
  const goneForGood = (e: TrashEntry) => void run(() => forever(e), "Deleted for Good");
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
          {/* A SWIPE RIGHT RESTORES (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense."). The same
              Restore the line's own sheet leads with, one gesture sooner; it says what it restored, and the thing is back on its own list, where
              its delete (and that delete's Undo) is the way back. Delete Forever has no Undo, so it is never a swipe: it stays on the sheet. */}
          {rows.map((e) => <GymSwipeRow key={e.id} name={lineCase(nameOf(e))} complete={{ label: "Restore", run: () => putBack(e) }}
            menu={[{ label: "Restore", onPick: () => putBack(e) }, { label: "Delete Forever", destructive: true, onPick: () => goneForGood(e) }]}>
            <Row icon={kindOf(e).icon} label={lineCase(nameOf(e))} meta={kindOf(e).word}
              value={<span className="fact date">{shortDateFromMs(Date.parse(e.deletedAt))}</span>} chev onClick={() => setActing(e)} /></GymSwipeRow>)}
        </Card>
      </>}
      {!failed && only && rest > 0 && (rows?.length ?? 0) > 0 && (
        <div className="pad-x conn-action"><button type="button" className="btn btn-tertiary btn-block" onClick={() => setOnly(null)}>Show Everything in the Trash</button></div>
      )}
      {!notes && <Foot>Deleted notes wait in Notes, under Recently Deleted</Foot>}
      {acting && <RowActionSheet title={lineCase(nameOf(acting))} onCancel={() => setActing(null)} actions={[
        { label: "Restore", onPick: () => { const e = acting; setActing(null); putBack(e); } },
        { label: "Delete Forever", destructive: true, onPick: () => { const e = acting; setActing(null); goneForGood(e); } },
      ]} />}
    </Wrap>
  );
}
