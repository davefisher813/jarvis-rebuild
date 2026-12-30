// WHAT HE CAN DO WITH ONE ROOM MESSAGE (Dave through Alfred, 26 December 2026: "edit options on messages, and all options like that").
// The menu is the one every message has (chat/MessageMenu.tsx). This says how each thing in it is done in the Room, where the record is
// the server's and append-only:
//   - Edit his own message: a correction posted in reply to it (hub/roomEdits.ts). The line reads the new words and says Edited.
//   - Delete his own message: asked once (his pick M050), then it is gone from his page with Undo, and once Undo has left the screen a
//     cancellation is posted in reply to it. Assistants who already read it are told it was taken back; nothing is erased on the server.
//   - React, star, pin: his own marks, kept on this phone per account (hub/roomMarks.ts). Nothing is posted for a mark.
//   - Quiet This Assistant: his switch for that assistant's buzz (hub/roomQuiet.ts, migration 0106), offered only while the server reads it.
// An edit or a taking back that could not be posted leaves the line as the Room holds it, says so, and carries Try Again.
import { useMemo, type ReactNode } from "react";
import type { ChatMessage } from "../chat/ChatService";
import type { MarkOf, RoomMenu } from "../chat/MessageMenu";
import { postAbout, take, tryAgain, unsend } from "../box/outbox";
import { useUserId } from "../data/NotesProvider";
import { showToast } from "../shared/toast";
import HubFacts from "./HubFacts";
import { EDIT_WORDS, backBody, editBody, type RoomLineMsg } from "./roomEdits";
import { markRoom, useRoomMarks } from "./roomMarks";
import { QUIET_WORDS, askQuiet, setRoomQuiet, useQuietList } from "./roomQuiet";

export function useRoomLine(m: RoomLineMsg, who: string, text: string, onReply: () => void): {
  /** The message as the menu and its marks read it. */
  as: ChatMessage;
  room: RoomMenu;
  onMark: (fields: MarkOf) => void;
  /** Under the line: an edit or a taking back that did not go, with the way to try again. */
  under: ReactNode;
} {
  const owner = useUserId() ?? "local";
  const mine = m.from_kind === "user";
  const marked = useRoomMarks(owner)[m.id];
  const quiet = useQuietList();
  const as = useMemo<ChatMessage>(() => ({ id: m.id, data: {
    role: mine ? "user" : "jarvis", text, ts: m.at, ...(mine ? {} : { provenance: { kind: "team", who } }),
    ...(m.edited ? { edited: m.at } : {}), ...(marked?.star ? { star: marked.star } : {}), ...(marked?.pin ? { pin: marked.pin } : {}), ...(marked?.react ? { react: marked.react } : {}),
  } }) as ChatMessage, [m.id, m.at, m.edited, mine, text, who, marked]);

  const onMark = (fields: MarkOf) => markRoom(owner, m.id, { who, text, at: m.at }, fields);
  const about = (purpose: "correction" | "cancellation", body: string, done: string, late: string) => {
    const id = postAbout({ about: m.id, purpose, text: body, to: m.to_connection, toName: m.to_name, seat: m.to_seat ?? null });
    // Undo takes it out of the list before anything was posted. Past that it is in the Room, and that is said, never papered over.
    showToast({ message: done, operationId: id, actionLabel: "Undo", onAction: () => { if (!unsend(id)) showToast({ error: true, message: late }); } });
  };
  const conn = mine ? null : m.from_connection;
  const room: RoomMenu = {
    reply: onReply,
    ...(conn ? { opened: askQuiet } : {}),
    mark: onMark,
    ...(mine && text ? {
      edit: (next: string) => about("correction", editBody(next, m.body), EDIT_WORDS.editDone, EDIT_WORDS.gone),
      takeBack: () => about("cancellation", backBody(m.body), EDIT_WORDS.backDone, EDIT_WORDS.goneBack),
    } : {}),
    quiet: conn && quiet.live ? { on: quiet.quiet.has(conn), set: (on: boolean) => {
      void setRoomQuiet(conn, on).then((ok) => showToast(ok
        ? { message: on ? QUIET_WORDS.made(m.from) : QUIET_WORDS.unmade(m.from), actionLabel: "Undo", onAction: () => void setRoomQuiet(conn, !on) }
        : { error: true, message: QUIET_WORDS.failed }));
    } } : null,
    words: { editNote: EDIT_WORDS.editNote, backAsk: EDIT_WORDS.backAsk, backAct: EDIT_WORDS.backAct },
  };

  const t = m.trouble;
  const under = t ? <>
    <HubFacts facts={[{ text: t.purpose === "correction" ? EDIT_WORDS.editFailed : EDIT_WORDS.backFailed, tone: "warn" }, t.why === "MODULE_UNAVAILABLE" && { text: EDIT_WORDS.notYet }]} />
    <div className="chip-row chat-refs">
      <button type="button" className="chip chip-act" onClick={() => tryAgain(t.id)}>{EDIT_WORDS.again}</button>
      <button type="button" className="chip" onClick={() => take(t.id)}>{EDIT_WORDS.leave}</button>
    </div>
  </> : null;
  return { as, room, onMark, under };
}
