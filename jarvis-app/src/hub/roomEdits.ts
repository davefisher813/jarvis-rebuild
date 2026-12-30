// HIS EDIT OF A ROOM MESSAGE, AND HIS TAKING ONE BACK (Dave through Alfred, 26 December 2026: "he wants edit options on messages, and all
// options like that"; lines 1 and 2 of his list, in the Room).
//
// The Room's record is the server's and it is append-only, and an assistant may already have been handed the first words. So nothing is
// changed there. An edit is a NEW message from him that says it corrects the first (purpose `correction`, in reply to it), and taking one
// back is a `cancellation` in reply to it. His assistants are handed each as an ordinary message. THIS is where the app reads them back:
// the first line is drawn with the corrected words and the word Edited, a line taken back is not drawn, and neither the correction nor the
// cancellation is ever a line of its own.
//
// What he has just done counts at once, from the list on the phone (box/outbox.ts), before the Room holds it. One that could not be posted
// puts the line back as the Room holds it, with the way to try again.
import type { Outgoing } from "../box/outbox";
import { joinParts, splitBody } from "../box/roomBody";
import { ROOM_SAYS } from "../intake/words";
import { quoteOf } from "../chat/types";
import type { RoomMessage } from "./hubClient";

export type AboutPurpose = "correction" | "cancellation";
export interface RoomLineMsg extends RoomMessage {
  /** His correction stands in place of the first words. */
  edited?: boolean;
  /** His edit or his taking back that could not be posted: the line is as the Room holds it, and says so. */
  trouble?: { id: string; purpose: AboutPurpose; why?: string | undefined };
}
export const EDIT_WORDS = {
  edited: "Edited",
  editNote: "Changes your words where they stand, and your assistants are sent the correction.",
  editDone: "Message Edited",
  editFailed: "Edit Not Sent",
  backAsk: "Delete This Message?",
  backAct: "Delete Message",
  backDone: "Message Deleted · Assistants Who Read It Are Told",
  backFailed: "Not Taken Back",
  notYet: "The Room Cannot Take That Yet",
  gone: "Already Sent · Edit It Again to Change It",
  goneBack: "Already Taken Back · It Cannot Be Undone",
  again: "Try Again",
  leave: "Leave It",
} as const;

const isAbout = (m: RoomMessage): boolean => m.from_kind === "user" && !!m.reply_to && (m.purpose === "correction" || m.purpose === "cancellation");

/** The Room as he reads it: every message but his corrections and cancellations, each of those read into the line it is about. */
export function roomView(room: readonly RoomMessage[], sent: readonly Outgoing[]): RoomLineMsg[] {
  const by = new Map(room.map((m) => [m.id, m]));
  // One about an assistant's message is not his edit of his own words: it stays the plain line it is. One whose first message has dropped
  // off the page read is his all the same, and is not drawn.
  const reads = (m: RoomMessage) => isAbout(m) && (by.get(m.reply_to!)?.from_kind ?? "user") === "user";
  const said = new Map<string, { purpose: AboutPurpose; body: string }>();
  const say = (about: string, purpose: AboutPurpose, body: string) => { if (said.get(about)?.purpose !== "cancellation") said.set(about, { purpose, body }); };
  for (const m of [...room].sort((a, b) => a.at.localeCompare(b.at))) if (reads(m)) say(m.reply_to!, m.purpose as AboutPurpose, m.body);
  const trouble = new Map<string, NonNullable<RoomLineMsg["trouble"]>>();
  for (const o of sent) {
    if (!o.about) continue;
    if (o.state === "failed") trouble.set(o.about.id, { id: o.id, purpose: o.about.purpose, why: o.why }); else say(o.about.id, o.about.purpose, o.text);
  }
  return joinParts(room.filter((m) => !reads(m))).flatMap((m): RoomLineMsg[] => {
    const s = said.get(m.id), t = trouble.get(m.id);
    if (s?.purpose === "cancellation") return [];
    return [{ ...m, ...(s ? { body: s.body, edited: true } : {}), ...(t ? { trouble: t } : {}) }];
  });
}

/** What his assistants are sent for an edit: the new words, and under them the files the first message carried, as it carried them. */
export function editBody(words: string, was: string): string {
  return [words.trim(), ...splitBody(was).files.map((f) => `${f.picture ? "Picture" : "File"}: ${f.name}\n${f.url}`)].filter(Boolean).join("\n\n");
}
/** What his assistants are sent when he takes a message back. No screen draws it. */
export const backBody = (was: string): string => `${ROOM_SAYS.tookBack}\n> ${quoteOf(splitBody(was).text) || "A file"}`;
