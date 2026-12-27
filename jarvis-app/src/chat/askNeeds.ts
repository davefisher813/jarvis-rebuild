// WHAT IS STILL WAITING ON HIM IN HIS CONVERSATIONS, FOR NEEDS YOU (Dave's order, 26 December 2026: "anything needing him parks in Needs You").
// The card stays the one record there is, in the conversation it came up in; this is that record as a line, read once for every page that counts it
// or draws it. A tap goes to the very card, in whichever of his conversations it stands. Answered on his phone, it is gone from here on his computer.
import { useSyncExternalStore } from "react";
import { useOptionalChat } from "../data/NotesProvider";
import { ALL_LISTS, subscribeFreshLists } from "../data/store";
import type { RowKind } from "../shared/anatomy";
import { titleCase } from "../shared/casing";
import { askOf } from "./ask";
import { goToAsk } from "./askOpen";
import { kindOfAsk, underAsk } from "./askRow";
import type { ChatMessage, ChatService } from "./ChatService";
import { ENTITY_CHAT } from "./types";

export interface AskNeed {
  id: string;
  /** What it is about underneath. A question one of his assistants asked is that question, wherever else it is listed. */
  about: string;
  kind: RowKind;
  title: string;
  why?: string[];
  open: () => void;
}

export function askNeed(m: ChatMessage): AskNeed {
  const a = askOf(m)!, why = underAsk(a);
  return {
    id: m.id, about: a.question ? `question:${a.question}` : `ask:${m.id}`, kind: kindOfAsk(a), title: a.by ? a.title : titleCase(a.title),
    ...(why ? { why } : {}), open: () => goToAsk(m.id, m.data.chat ?? null),
  };
}
const sign = (l: readonly AskNeed[] | null) => (l ? JSON.stringify(l.map((n) => [n.id, n.title, n.why])) : null);

/** One read for every page that asks, kept up as the conversation changes here and on his other devices. */
class Feed {
  now: AskNeed[] | null = null;
  private ears = new Set<() => void>();
  private stop: (() => void) | null = null;
  private turn = 0;
  constructor(private chat: ChatService) {}
  private put(next: AskNeed[]): void {
    if (sign(next) === sign(this.now)) return;
    this.now = next;
    this.ears.forEach((f) => f());
  }
  private read = (): void => {
    const n = ++this.turn;
    // One that cannot be read is not an empty one: what was last known stands, and with nothing known yet the count goes on without it.
    void this.chat.asks().then((l) => { if (n === this.turn) this.put(l.map(askNeed)); }, () => { if (n === this.turn && !this.now) this.put([]); });
  };
  hear = (f: () => void): (() => void) => {
    this.ears.add(f);
    if (!this.stop) {
      const a = this.chat.subscribe(this.read), b = subscribeFreshLists((t) => { if (t === ENTITY_CHAT || t === ALL_LISTS) this.read(); });
      this.stop = () => { a(); b(); };
      this.read();
    }
    return () => { this.ears.delete(f); if (!this.ears.size) { this.stop?.(); this.stop = null; } };
  };
}
const feeds = new WeakMap<ChatService, Feed>();
const feedOf = (chat: ChatService): Feed => { let f = feeds.get(chat); if (!f) { f = new Feed(chat); feeds.set(chat, f); } return f; };
const NOTHING: AskNeed[] = [], deaf = () => () => {};

/** Null until they have been read. */
export function useAskNeeds(): readonly AskNeed[] | null {
  const chat = useOptionalChat(), feed = chat ? feedOf(chat) : null;
  return useSyncExternalStore(feed ? feed.hear : deaf, () => (feed ? feed.now : NOTHING), () => null);
}
