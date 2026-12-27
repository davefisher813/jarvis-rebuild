import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CoreGlyph } from "../core/CorePage";
import { lineMark } from "../shared/lineIcons";
import { Pin } from "../shared/icons";
import { clock12 } from "../shared/clock";
import { weekdayShortDate } from "../shared/dateFormat";
import { nearWord } from "../search/search";
import { useOptionalChat, useUserId } from "../data/NotesProvider";
import type { ChatMessage } from "./ChatService";
import { quoteOf } from "./types";
import { openChat } from "./aboutRecord";
import { closeChatTool, markUnread, openChatTool, oweJump, setJumper, takeOwedJump, useChatTool } from "./chatTools";
import { showToast } from "../shared/toast";
import { oweRoomJump, useRoomMarks } from "../hub/roomMarks";

// THE CONVERSATION'S OWN TOOLS, AND ITS PINNED LINE (Dave, 26 December 2026). Search inside this conversation, results as he types and one
// slip forgiven; jump to a day; every starred message in one place; and a message he pinned, named at the top of its own conversation.
//
// THE PINNED LINE IS HIS OWN DOING, AND IT IS ONE LINE. Nothing is drawn until he pins a message, and Unpin takes it away. It is the one
// thing above the thread that the app did not put there. It sits close to the 23 December redesign ("nothing is stacked on it"), and it is
// here on his later word ("Pin a message to the top of the conversation"). If he calls it stacking, it comes out by removing `pinned` below.
//
// Everything here reads what the conversation already holds. Nothing is asked of a model and nothing of his is changed, but the mark that
// says a conversation is to be come back to.

const WORD = /[^\p{L}\p{N}]+/u;
/** Every word asked is in the message, in any order; `near` forgives one slip in a word of four letters or more. */
export function saidMatches(query: string, text: string, near: boolean): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const t = text.toLowerCase();
  let own: string[] | null = null;
  return words.every((w) => t.includes(w) || (near && w.length >= 4 && (own ??= t.split(WORD)).some((x) => !!x && nearWord(w, x))));
}
/** The newest first. A near miss is looked for only when nothing matches as typed, the app's one rule for search. */
export function searchSaid(query: string, msgs: readonly ChatMessage[]): { hits: ChatMessage[]; near: boolean } {
  const q = query.trim();
  if (q.length < 2) return { hits: [], near: false };
  const exact = msgs.filter((m) => saidMatches(q, m.data.text, false));
  const hits = exact.length ? exact : msgs.filter((m) => saidMatches(q, m.data.text, true));
  return { hits: [...hits].reverse().slice(0, 60), near: !exact.length && hits.length > 0 };
}
/** The line of a message that holds what was asked, so a hit shows why it is one. */
export function lineThatMatched(query: string, text: string): string {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const hit = lines.find((l) => words.some((w) => l.toLowerCase().includes(w))) ?? lines[0] ?? "";
  const at = Math.max(0, Math.min(...words.map((w) => { const i = hit.toLowerCase().indexOf(w); return i < 0 ? Infinity : i; })));
  const from = Number.isFinite(at) && at > 60 ? at - 30 : 0;
  const cut = hit.slice(from, from + 140);
  return (from > 0 ? "…" : "") + cut + (from + 140 < hit.length ? "…" : "");
}
const dayOf = (m: ChatMessage) => { const d = new Date(m.data.ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const whoOf = (m: ChatMessage) => (m.data.role === "user" ? "You" : m.data.provenance?.kind === "team" ? m.data.provenance.who ?? "An Assistant" : "HAiGEN");
const stamp = (m: ChatMessage) => (Number.isFinite(Date.parse(m.data.ts)) ? `${weekdayShortDate(dayOf(m))}, ${clock12(m.data.ts)}` : "");

function ToolSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <div className="sheet-scrim" onClick={onClose}>
      <div className="card chat-tool-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="opt-bar"><div className="opt-title">{title}</div><button type="button" className="opt-done" onClick={onClose}>Done</button></div>
        {children}
        <div className="xs-foot" />
      </div>
    </div>, document.body);
}

function SaidRow({ m, line, where, onPick }: { m: ChatMessage; line: string; where?: string; onPick: () => void }) {
  return <button type="button" className="row chat-said-row" onClick={onPick}>
    <CoreGlyph mark={lineMark(m.data.role === "user" ? "account" : "chat")} />
    <span className="hg-line-words"><span className="chat-said-line">{line}</span>
      <span className="facts rep-facts"><span className="fact">{whoOf(m)}</span>{stamp(m) && <span className="fact date">{stamp(m)}</span>}{where && <span className="fact">{where}</span>}</span></span>
  </button>;
}

/** His starred Room messages, as lines of the same list: the Room's record has no star, so they are read from this phone (hub/roomMarks.ts). */
const ROOM = "room";
export const roomStarred = (marks: ReturnType<typeof useRoomMarks>): ChatMessage[] => Object.entries(marks).filter(([, k]) => !!k.star)
  .map(([id, k]) => ({ id, data: { role: k.who === "You" ? "user" : "jarvis", text: k.text, ts: k.at, star: k.star, chat: ROOM, ...(k.who === "You" ? {} : { provenance: { kind: "team", who: k.who } }) } }) as ChatMessage);

export default function ConversationTools({ msgs, thread, isEarlier, openEarlier, onRoom }: {
  /** The way to the Room, for a starred message that was said there. */
  onRoom?: (() => void) | undefined;
  /** Every message of the conversation on the screen, the folded earlier days included. */
  msgs: readonly ChatMessage[];
  thread: string | null | undefined;
  isEarlier: (m: ChatMessage) => boolean;
  openEarlier: () => void;
}) {
  const tool = useChatTool();
  const chat = useOptionalChat();
  const owner = useUserId();
  const [q, setQ] = useState("");
  const [starred, setStarred] = useState<ChatMessage[] | null>(null);
  const inRoom = useRoomMarks(owner);
  const [none, setNone] = useState<string | null>(null);

  // Opening a conversation is what reads it.
  useEffect(() => { markUnread(owner, thread, false); }, [owner, thread]);

  const jump = useCallback((id: string): boolean => {
    const m = msgs.find((x) => x.id === id);
    if (!m) return false;
    const folded = isEarlier(m);
    if (folded) openEarlier();
    let tries = 0;
    const go = () => {
      const el = document.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`);
      if (!el) { if (++tries < 120) requestAnimationFrame(go); return; }
      // Only the page is moved. scrollIntoView also moves every clipped box above the line, and the conversation slid out of its own frame.
      const page = el.closest<HTMLElement>(".app-scroll");
      if (page) {
        const r = el.getBoundingClientRect(), p = page.getBoundingClientRect();
        page.scrollTop += r.top - p.top - Math.max(0, (p.height - r.height) / 2);
        // The conversation keeps itself at its foot while he is there (ChatFlow's atFoot), and it learns he has left from a scroll event. The
        // browser sends that a frame late: the unfolding days resized the thread first, and the page was pulled back to the foot under the
        // jump, some of the time. Said now, in the same breath as the move.
        page.dispatchEvent(new Event("scroll"));
      }
      else el.scrollIntoView({ block: "center" });
      el.classList.add("chat-row-found");
      setTimeout(() => el.classList.remove("chat-row-found"), 1800);
    };
    // A line already on the page is gone to at once; one in the folded days waits for them to be drawn.
    if (folded) requestAnimationFrame(go); else go();
    return true;
  }, [msgs, isEarlier, openEarlier]);
  useEffect(() => { setJumper(jump); return () => setJumper(null); }, [jump]);
  // A message picked in another conversation's Starred list: this is the conversation it is in.
  useEffect(() => { if (msgs.length) { const id = takeOwedJump(); if (id && !jump(id)) oweJump(id); } }, [msgs.length, jump]);

  useEffect(() => { if (tool !== "search") setQ(""); setNone(null); }, [tool]);
  useEffect(() => {
    if (tool !== "starred" || !chat) return;
    let on = true;
    setStarred(null);
    // The Room's are with the rest, the newest star first.
    const all = (s: ChatMessage[]) => [...s, ...roomStarred(inRoom)].sort((a, b) => (b.data.star ?? "").localeCompare(a.data.star ?? ""));
    void chat.starred().then((s) => { if (on) setStarred(all(s)); }, () => { if (on) setStarred(all([])); });
    return () => { on = false; };
  }, [tool, chat, inRoom]);

  const found = useMemo(() => searchSaid(q, msgs), [q, msgs]);
  const days = useMemo(() => [...new Set(msgs.map(dayOf))].sort().reverse(), [msgs]);
  const pins = useMemo(() => msgs.filter((m) => !!m.data.pin).sort((a, b) => (b.data.pin ?? "").localeCompare(a.data.pin ?? "")), [msgs]);
  const pick = (id: string) => { closeChatTool(); jump(id); };
  const toDay = (day: string) => {
    // The first thing said that day. A day with nothing said says so, and the days that have something are listed under it.
    const on = msgs.find((m) => dayOf(m) === day);
    if (!on) { setNone(`Nothing Was Said on ${weekdayShortDate(day)}`); return; }
    pick(on.id);
  };
  const sameThread = (m: ChatMessage) => (m.data.chat ?? null) === (thread ?? null);

  const pinned = pins.length > 0 && (
    <button type="button" className="chat-pinned" aria-label={pins.length > 1 ? `${pins.length} Pinned Messages` : `Pinned: ${quoteOf(pins[0]!.data.text)}`}
      onClick={() => (pins.length > 1 ? openChatTool("pins") : jump(pins[0]!.id))}>
      <Pin className="ic" /><span className="chat-pinned-words">{quoteOf(pins[0]!.data.text)}</span>{pins.length > 1 && <span className="chat-pinned-more">{pins.length}</span>}
    </button>
  );

  return <>
    {pinned}
    {tool === "search" && <ToolSheet title="Search This Conversation" onClose={closeChatTool}>
      <div className="pad-x"><input className="input" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search this conversation" enterKeyHint="search" /></div>
      <div className="chat-tool-list" aria-live="polite">
        {found.near && <div className="input-hint xs-note">Nothing Matched Exactly. These Are Close.</div>}
        {found.hits.map((m) => <SaidRow key={m.id} m={m} line={lineThatMatched(q, m.data.text)} onPick={() => pick(m.id)} />)}
        {q.trim().length >= 2 && !found.hits.length && <>
          <div className="input-hint xs-note">Nothing in This Conversation Says That</div>
          <button type="button" className="row chat-said-row" onClick={() => openChatTool("date")}><CoreGlyph mark={lineMark("calendar")} /><span className="hg-line-words">Jump to a Date</span></button>
        </>}
        {q.trim().length < 2 && <>
          <button type="button" className="row chat-said-row" onClick={() => openChatTool("date")}><CoreGlyph mark={lineMark("calendar")} /><span className="hg-line-words">Jump to a Date</span></button>
          <button type="button" className="row chat-said-row" onClick={() => openChatTool("starred")}><CoreGlyph mark={lineMark("flag")} /><span className="hg-line-words">Starred Messages</span></button>
          {/* Only a chat of its own has a line in the menu to wear the mark; the main conversation is where the app opens. */}
          {thread && <button type="button" className="row chat-said-row" onClick={() => { markUnread(owner, thread, true); closeChatTool(); showToast({ message: "Marked Unread", actionLabel: "Undo", onAction: () => markUnread(owner, thread, false) }); }}><CoreGlyph mark={lineMark("bell")} /><span className="hg-line-words">Mark This Chat Unread</span></button>}
        </>}
      </div>
    </ToolSheet>}
    {tool === "date" && <ToolSheet title="Jump to a Date" onClose={closeChatTool}>
      {days.length > 0 && <div className="pad-x chat-tool-date">
        <label className="chat-tool-label" htmlFor="chat-jump-day">Pick a Day</label>
        <input id="chat-jump-day" className="input" type="date" min={days.at(-1)} max={days[0]} onChange={(e) => { if (e.target.value) toDay(e.target.value); }} />
      </div>}
      <div className="chat-tool-list" aria-live="polite">
        {none && <div className="input-hint xs-note">{none}</div>}
        {!days.length && <div className="input-hint xs-note">Nothing Has Been Said Here Yet</div>}
        {days.slice(0, 30).map((d) => <button type="button" className="row chat-said-row" key={d} onClick={() => toDay(d)}>
          <CoreGlyph mark={lineMark("calendar")} /><span className="hg-line-words">{weekdayShortDate(d)}</span><span className="opt-val"><b>{msgs.filter((m) => dayOf(m) === d).length}</b></span></button>)}
      </div>
    </ToolSheet>}
    {tool === "starred" && <ToolSheet title="Starred Messages" onClose={closeChatTool}>
      <div className="chat-tool-list" aria-live="polite">
        {starred === null && <div className="input-hint xs-note">Reading Your Starred Messages</div>}
        {starred?.length === 0 && <div className="input-hint xs-note">No Starred Messages Yet. Hold a Message and Pick Star.</div>}
        {starred?.map((m) => m.data.chat === ROOM
          ? <SaidRow key={m.id} m={m} line={quoteOf(m.data.text)} where="The Room" onPick={() => { closeChatTool(); if (onRoom) { oweRoomJump(m.id); onRoom(); } }} />
          : <SaidRow key={m.id} m={m} line={quoteOf(m.data.text)} {...(sameThread(m) ? {} : { where: "Another Chat" })}
            onPick={() => { if (sameThread(m)) { pick(m.id); return; } closeChatTool(); oweJump(m.id); openChat(m.data.chat ?? null); }} />)}
      </div>
    </ToolSheet>}
    {tool === "pins" && <ToolSheet title="Pinned Messages" onClose={closeChatTool}>
      <div className="chat-tool-list">{pins.map((m) => <SaidRow key={m.id} m={m} line={quoteOf(m.data.text)} onPick={() => pick(m.id)} />)}</div>
    </ToolSheet>}
  </>;
}
