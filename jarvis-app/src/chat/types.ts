// Chat (addendum item 23). One box that answers, acts, and captures.
// Messages are entities (registry migration 0024) so history syncs and the
// Settings delete button really deletes. Files routing is the follow-up pass
// (the bucket from 0020 is live); nothing here pretends otherwise.

export const ENTITY_CHAT = "chat_message";

// Where an answer came from, rendered as the bubble's provenance line.
// Grounded answers cite records; AI answers say so; action receipts say what
// changed. Facts, not editable.
export interface InboxReversal {
  effect: "add" | "move" | "complete";
  task: string;
  version: string;
  before?: Pick<import("../notes/types").TaskData, "done" | "due" | "slips" | "moved" | "lastDone" | "runLen" | "bestRun" | "doneCount" | "lastCounted">;
}

export interface ChatProvenance {
  inverse?: InboxReversal;
  // "error" marks a turn that failed (the AI could not answer, a draft was not written). It is shown, and it is never sent back to
  // the model as if it were part of the conversation.
  // "team" is one of his agents, brought back from the Room in their own words; `who` is their name.
  kind: "records" | "ai" | "action" | "error" | "team";
  /** Done at once on his own words because he set that to You're Free (chat/power.ts): no card was shown. What HAiGEN May Do counts these. */
  free?: true;
  who?: string;
  /** It answers about one private item he sent one time (ai/sendOnce.ts), so it is never sent back with the conversation. */
  once?: true;
  /** His words went to his agents and an answer is owed here (chat/team.ts). `id` is the Room message. `has`: it is confirmed. */
  asked?: { id: string; at: string; to: string | null; name: string | null; has?: boolean; also?: string[] };
  /** A job of his that his agents have, or are to have (chat/hand.ts). `asked` is added once it is in the Room. */
  hand?: import("./hand").Hand;
  operation?: { id: string; tool: import("./tools/proposals").ProposalTool | "delete_task"; state: "saved" | "undone" };
  /** `sub`: the exact line that put the record in a search answer, with the field it came from. `when`: its day. */
  refs?: { kind: string; id: string; label: string; area?: string; sub?: string; when?: string; /** What it is called and drawn as, where that is not its kind: a reminder is kept as a task. */ as?: "reminder" }[];
  /** Everything an answer showed, in its order, when it is more than the few it draws: "the fifth one" is one of these (chat/pointing.ts). */
  shown?: { kind: string; id: string; label: string }[];
  /** A check of a displayed list is still about those exact rows after a reload. */
  listView?: { id: string; ids: string[]; day?: string };
  /** What his assistants flagged, as it stood when this answer showed it (chat/records/flagged.ts). */
  flags?: { key: string; rev: string }[];
  /** Who may see his day was just changed here, and to what: "turn it back on" is about these. */
  grant?: { see: { id: string; name: string }[]; to: "free" | "never" };
  /** A line kept for when the AI is back (10/10 item 11; chat/later.ts): his words, when he said them and what he was looking at. */
  later?: import("./later").Later;
  /** The saved-for-later line (its message id) this one picks up or drops. Written before anything is done with it. */
  laterDone?: string;
  /** How far a change got (10/10 item 10). Absent: read back from his records and the same as what was meant. `queued`: kept on this
   *  phone and not on the server yet. `uncertain`: written, and the read-back did not show it. `version` is the record as read back. */
  proof?: { state: "confirmed" | "queued" | "uncertain"; version?: string };
  /** i · Unconfirmed actions, C, Hold card (Dave's final picks, 2026-12-18): a change whose outcome could not be confirmed. What it was
   *  meant to do, so a status check can read the record and say whether it landed. Never a reason to send it again. */
  hold?: HoldExpect;
  /** Something this line needs of him, or did (chat/ask.ts): the card, and then its receipt, in one record. */
  ask?: import("./ask").Ask;
  /** One ask of his that holds several jobs (chat/ask.ts, "Several jobs in one ask"). */
  plan?: import("./ask").Plan;
  /** F5 A (Dave, 2026-12-20): an answer that shows a place carries the way to it. The rows are drawn on one card with the door beside its name. */
  card?: AnswerCard;
}

export interface AnswerCard {
  title: string;
  door: { kind: string; id: string; label: string };
  rows: { kind: string; id: string; label: string; when?: string; area?: string; sub?: string }[];
}

export interface HoldExpect {
  what: string;
  since: number;
  taskId?: string;
  text?: string;
  done?: boolean;
  due?: string | null;
  /** For a new task: how many tasks already had these words when the hold began. */
  had?: number;
}

export interface ChatMessageData {
  role: "user" | "jarvis";
  text: string;
  reads?: string[];
  /** The words, or some of them, were pasted. They may be somebody else's, so nothing in them is ever taken for his own (tools/own.ts). */
  pasted?: true;
  /** What he sent with the words. `path` is where it is in his storage, once it is there. */
  files?: { name: string; mime: string; path?: string; /** Until then: which file on this phone it is. */ held?: string;
    /** The earlier line whose folder it is in: this one was sent in that one's place and took the picture on (chat/inPlaceOf.ts). */ of?: string }[];
  ts: string; // ISO
  /** The bare record of a change whose chat was deleted (R1). It is never drawn in a conversation. */
  receipt?: true;
  /** A receipt left where ONE message was deleted names that message, so bringing the message back takes the receipt away again. */
  stoodFor?: string;
  /** The separate chat this belongs to (F6). Absent: the main conversation. */
  chat?: string;
  provenance?: ChatProvenance;
  // WHAT HE DID TO A MESSAGE (Dave, 26 December 2026: "edit options on messages, and all options like that"). All of it is his own, on his
  // own conversation; none of it is sent anywhere, and none of it changes a record of his.
  /** When he last changed its words. The line says "Edited". */
  edited?: string;
  /** The message his line answers: enough of it to quote, and its id to go back to it. */
  reply?: ChatQuote;
  /** He changed an earlier line and sent it again: that line's id, until this one has taken its place (chat/inPlaceOf.ts). */
  instead?: string;
  /** When he starred it. Starred messages are listed in one place, across every chat. */
  star?: string;
  /** When he pinned it. A pinned message is named at the top of its own conversation. */
  pin?: string;
  /** His reactions to it, in the order he gave them. */
  react?: string[];
  /** A copy he brought here from another conversation. */
  fwd?: true;
}
export interface ChatQuote { id: string; role: "user" | "jarvis"; text: string }
/** The words of a quote: one line of it, short enough to sit over a message. */
export const quoteOf = (text: string): string => { const one = text.trim().split("\n")[0] ?? ""; return one.length > 140 ? one.slice(0, 137).trimEnd() + "…" : one; };
