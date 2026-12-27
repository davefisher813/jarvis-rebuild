// THE ROOM'S PINNED LINE, AND A MESSAGE TO GO TO (Dave through Alfred, 26 December 2026: pin, star, in the Room as in his conversations).
// A message he pinned in the Room is named in one line at the top of the Room, only when he pins, and a tap goes to it. It is the
// conversation's own pinned line (chat/ConversationTools.tsx), under the same warning: if he calls it stacking, take this out of the Room.
// A Room message picked in Starred Messages is gone to here, once the Room is on the screen.
// It also hands the Room's way to the server to the list of who he has quieted (hub/roomQuiet.ts): a message's menu reads it when it opens.
import { useEffect, useMemo, useState } from "react";
import RowActionSheet from "../shared/RowActionSheet";
import { Pin } from "../shared/icons";
import { showToast } from "../shared/toast";
import { quoteOf } from "../chat/types";
import { useUserId } from "../data/NotesProvider";
import type { RpcClient } from "./hubClient";
import type { RoomLineMsg } from "./roomEdits";
import { takeRoomJump, useRoomJumpOwed, useRoomMarks } from "./roomMarks";
import { quietDoor } from "./roomQuiet";

export const FURTHER_BACK = "That Message Is Further Back Than the Room Shows";

/** Goes to one line of the Room. False when the Room is not showing it. */
export function jumpInRoom(id: string): boolean {
  const el = document.querySelector<HTMLElement>(`.hub-room [data-mid="${CSS.escape(id)}"]`);
  if (!el) return false;
  el.scrollIntoView?.({ block: "center" });
  el.classList.add("chat-row-found");
  // The mark comes off at his next touch: a clock here would be a timer the Hub does not run.
  window.addEventListener("pointerdown", () => el.classList.remove("chat-row-found"), { once: true });
  return true;
}

export default function RoomTools({ client, lines }: { client: RpcClient; lines: readonly RoomLineMsg[] }) {
  useEffect(() => { quietDoor(client); }, [client]);
  const owner = useUserId() ?? "local";
  const marks = useRoomMarks(owner);
  const [listing, setListing] = useState(false);
  const pins = useMemo(() => Object.entries(marks).filter(([, k]) => !!k.pin).sort((a, b) => (b[1].pin ?? "").localeCompare(a[1].pin ?? "")).map(([id, k]) => ({ id, text: k.text })), [marks]);
  const go = (id: string) => { if (!jumpInRoom(id)) showToast({ message: FURTHER_BACK }); };

  const owed = useRoomJumpOwed();
  const read = lines.length > 0;
  useEffect(() => { if (owed && read) { const id = takeRoomJump(); if (id) go(id); } }, [owed, read]);

  if (!pins.length) return null;
  const first = pins[0]!;
  return <>
    <button type="button" className="chat-pinned" aria-label={pins.length > 1 ? `${pins.length} Pinned Messages` : `Pinned: ${quoteOf(first.text)}`}
      onClick={() => (pins.length > 1 ? setListing(true) : go(first.id))}>
      <Pin className="ic" /><span className="chat-pinned-words">{quoteOf(first.text)}</span>{pins.length > 1 && <span className="chat-pinned-more">{pins.length}</span>}
    </button>
    {listing && <RowActionSheet title="Pinned Messages" onCancel={() => setListing(false)}
      actions={pins.slice(0, 12).map((p, i, all) => {
        const words = quoteOf(p.text).slice(0, 60), before = all.slice(0, i).filter((x) => quoteOf(x.text).slice(0, 60) === words).length;
        return { label: before ? `${words} (${before + 1})` : words, onPick: () => go(p.id) };
      })} />}
  </>;
}
