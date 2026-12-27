import { KindGlyph, kindOf } from "../shared/anatomy";
import { EdgeLabel, EdgeMark, HoldCard, QuotedEvidence, type HoldVerdict } from "../core/picks";
import { useRef, useState } from "react";
import EntityStar from "../shared/EntityStar";
import RowActionSheet from "../shared/RowActionSheet";
import RowMenuButton from "../shared/RowMenuButton";
import { Brain, Copy, PenLine, RotateCcw, Volume2 } from "../shared/icons";
import { clock12 } from "../shared/clock";
import { showToast } from "../shared/toast";
import { canSpeak, speak } from "../messages/readAloud";
import MessageText from "./MessageText";
import { useLongPress } from "../shared/useLongPress";
import type { ChatMessage } from "./ChatService";
import { LISTED, placeOf } from "./oneDoor";
import { useFileStore } from "../data/NotesProvider";
import { useFileUrl } from "../files/useFileUrl";
import { usePicture } from "../box/usePicture";
import { chipArea } from "../shared/CatChipLine";

// ONE CHAT BUBBLE, WITH ITS OWN MENU (Brain "Log It", 2026-09-29).
//
// This was inline in ChatFlow's msgs.map. The long press is a hook, and a hook
// cannot live inside a map callback, so the bubble is a component: each row
// owns its press timer and its menu, and ChatFlow only says whether Brain
// exists (onFile) and what to do with the message once someone picks Log It.
//
// EVERY MESSAGE HAS A MENU (the standard audit, 22 December 2026: ChatGPT, Claude and Messages all copy a message, edit and resend his own,
// and try an answer again). Log It joins it only when Brain exists. The newest answer wears its actions in a line under it; any other
// message is held, or reached by its button, which a keyboard and VoiceOver find and the eye does not (the floating dots are gone).
//
// TWO DOORS TO ONE MENU (shared/RowActionSheet, the app's only
// row menu):
//   - a long press on the bubble (touch). A scroll is not a press: the shared
//     hook cancels on movement past 8px and on touchcancel, which is what the
//     browser sends when it takes the gesture to scroll.
//   - a real button beside the bubble (shared/RowMenuButton). Quiet until the
//     row is hovered or focused on a pointer that hovers, and out of the way
//     but still reachable for VoiceOver on a touch screen (components.css,
//     .chat-row-menu). Enter and Space are free because it is a button.
//
// WHAT THE PRESS LEAVES ALONE: text selection (the native context menu is not
// suppressed, and a press that finds a selection inside the bubble does not
// open the menu over it), the ref chips, the star and the provenance line (a
// press that starts on any control inside the bubble is that control's).
// Mouse presses never start the timer: a desktop click-and-hold is how text
// gets selected, and the button is the desktop door.

function pressStartsOnControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button, a, input, textarea, select, [role='button']") !== null;
}

function selectionInside(el: HTMLElement | null): boolean {
  if (!el || typeof window === "undefined" || !window.getSelection) return false;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
  return !!sel.anchorNode && el.contains(sel.anchorNode);
}

const KIND_WORDS: Record<string, string> = { category: "Area", fact: "Fact", account: "Account", file: "File", task: "Task", person: "Contact", event: "Event", note: "Note", decision: "Decision", email: "Email", project: "Project", goal: "Goal", reminder: "Reminder", bill: "Bill", waiting: "Waiting", schedule: "Schedule", thread: "Email", receipt: "Receipt", said: "Chat Line", job: "Job", workout: "Workout" };
const kindWord = (k: string) => KIND_WORDS[k] ?? "Record";

export default function ChatMessageRow({ m, prov, refs: given, onOpen, onFile, holdCheck, onEdit, onAgain, acts }: {
  m: ChatMessage;
  /** What can still be done with a finished change, on the line that says what was done: Undo, Try Again (chat/AskLine.tsx). */
  acts?: readonly { label: string; onTap: () => void }[];
  // The provenance line's words, worked out by ChatFlow (it owns the wording).
  prov: string | null;
  refs: Found[];
  onOpen?: (kind: string, id: string) => void;
  // Present only when the Brain service exists.
  onFile?: (m: ChatMessage) => void;
  /** His own message, put back in the box to change and send again. */
  onEdit?: (m: ChatMessage) => void;
  /** The newest answer only: ask the same thing again. Its presence is what draws the line of actions. */
  onAgain?: (() => void) | null;
  /** Reads the record behind a hold card (i): did the change land? */
  holdCheck?: (m: ChatMessage) => Promise<HoldVerdict>;
}) {
  // An answer FROM records (or the AI citing them) shows its evidence; a receipt and a "Which one?" keep their chips.
  const kind = m.data.provenance?.kind;
  // The Room is a place, not a record, and so is any page he asks for by name (chat/doors.ts): one plain door to it, never quoted as evidence.
  const room = given.find((r) => r.kind === "room" || r.kind === "door"), refs = given.filter((r) => r !== room);
  // His pills at 8 AM and 8 PM are two reminders of one name: one door to it, never the same word twice.
  const doors = refs.filter((r, i) => refs.findIndex((x) => x.kind === r.kind && x.label === r.label) === i);
  // A search answer is always drawn as its list, however short: each hit shows the line that matched and its day (10/10 item 17).
  const grouped = kind === "records" && LISTED.test(m.data.text) && (refs.length > 3 || refs.some((r) => r.sub || r.when));
  const evidence = m.data.role === "jarvis" && (kind === "records" || kind === "ai") && m.data.text !== "Which one?";
  // F5 A: an answer that shows a place is a card with the door on it, and an answer that lists its things carries the way to their page.
  const card = m.data.provenance?.card;
  const place = evidence && onOpen ? placeOf(refs) : null;
  const bubble = useRef<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState(false);
  // What one of his agents wrote can run long, and several may answer: the opening, then the rest on a tap.
  const [all, setAll] = useState(false);
  const long = kind === "team" && m.data.text.length > 460;
  const shownText = long && !all ? m.data.text.slice(0, 380).replace(/\s+\S*$/, "") + "…" : m.data.text;
  const canFile = m.data.text.trim() !== "";
  const mine = m.data.role === "user";
  const newest = onAgain !== undefined && !mine;
  // A question he answered in words is the question and then his words, as he said them.
  const answered = mine ? undefined : m.data.provenance?.ask?.answer?.words;
  const what = mine ? "Your Message" : "HAiGEN Message";
  const copy = () => { void navigator.clipboard?.writeText(m.data.text).then(() => showToast({ message: "Copied" }), () => showToast({ error: true, message: "Couldn't copy that" })); };
  const press = useLongPress({
    enabled: canFile,
    onLongPress: () => { if (!selectionInside(bubble.current)) setMenu(true); },
  });

  const body = (
    <div
      ref={bubble}
      className={"chat-bubble " + (m.data.role === "user" ? "chat-user" : "chat-jarvis")}
      {...(canFile ? {
        onTouchStart: (e: React.TouchEvent) => { if (!pressStartsOnControl(e.target)) press.onTouchStart(e); },
        onTouchMove: press.onTouchMove,
        onTouchEnd: press.onTouchEnd,
        onTouchCancel: press.onTouchCancel,
        // Pen only: a mouse press-and-hold is text selection, and touch is
        // handled by the touch events above (the hook says why).
        onPointerDown: (e: React.PointerEvent) => { if (e.pointerType === "pen" && !pressStartsOnControl(e.target)) press.onPointerDown(e); },
        onPointerMove: press.onPointerMove,
        onPointerUp: press.onPointerUp,
        onPointerLeave: press.onPointerLeave,
        onClickCapture: press.onClickCapture,
      } : {})}
    >
      {kind === "team" && <div className="chat-who">{m.data.provenance?.who}</div>}
      {m.data.files?.map((f, i) => <RowFile key={i} f={f} />)}
      {!(m.data.files?.length && m.data.text === m.data.files.map((f) => f.name).join(", ")) && <div className="chat-text" {...(mine ? { "data-user-text": "" } : {})}>{answered && shownText.endsWith(answered) ? <>{shownText.slice(0, -answered.length)}<span data-user-text="">{answered}</span></> : <MessageText text={shownText} {...(mine ? {} : { marks: true })} />}</div>}
      {long && <button type="button" className="answer-door chat-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show Less" : "Read All"}</button>}
      {/* C-50: an AI answer can be remembered; the star leads its
          provenance line and writes the answer's first line. */}
      {m.data.role === "jarvis" && prov && (
        <div className="chat-prov">
          {m.data.provenance?.kind === "ai" && <EntityStar entityType="chat_message" entityId={m.id} title={m.data.text.split("\n")[0] ?? ""} />}
          {/* §AM: an action receipt's "Done" is a done state, so it
              takes the key's green; the two source lines stay grey. */}
          {m.data.provenance?.kind === "action"
            // Green is for a change read back from his records. One still on the phone, or one the read-back did not show, is not done yet.
            ? <span className={!m.data.provenance.proof || m.data.provenance.proof.state === "confirmed" ? "fact good" : m.data.provenance.proof.state === "uncertain" ? "fact warn" : "fact"}>{prov}</span>
            : prov}
        </div>
      )}
      {acts && acts.length > 0 && <div className="chat-acts">{acts.map((a) => <button key={a.label} type="button" className="answer-door" onClick={a.onTap}>{a.label}</button>)}</div>}
      {/* i · Hold card: the outcome could not be confirmed. Checks at 30 seconds and 5 minutes; never sent again. */}
      {m.data.provenance?.hold && <HoldCard what={m.data.provenance.hold.what} since={m.data.provenance.hold.since}
        clock={(ms) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
        {...(holdCheck ? { check: () => holdCheck(m) } : {})}
        {...(onOpen && m.data.provenance.hold.taskId ? { onOpen: () => onOpen("task", m.data.provenance!.hold!.taskId!), record: "Open the Task" } : {})} />}
      {/* g · Sources, C, Quoted evidence: "Show one excerpt of up to 64 characters with a 3px rule and one source link." An answer
          drawn from records quotes the first record and links to it; any further records stay one tap away. */}
      {onOpen && room && <button type="button" className="answer-door chat-more" onClick={() => onOpen(room.kind, room.id)}>{room.label}</button>}
      {onOpen && card && <div className="answer-card">
        <div className="answer-card-head"><span>{card.title}</span><button type="button" className="answer-door" onClick={() => onOpen(card.door.kind, card.door.id)}>{card.door.label}</button></div>
        {card.rows.map((r) => <button type="button" className="answer-row" key={r.kind + r.id} onClick={() => onOpen(r.kind, r.id)}>
          <span className="answer-time">{r.when}</span><EdgeMark category={r.area} />
          <span className="answer-words"><EdgeLabel category={r.area} />{r.label}{r.sub && <span className="answer-sub">{r.sub}</span>}</span></button>)}
      </div>}
      {onOpen && grouped && <FoundGroups hits={refs} open={onOpen} />}
      {onOpen && grouped && place && <button type="button" className="hg-line answer-place" onClick={() => onOpen(place.kind, place.id)}><KindGlyph kind={kindOf(place.id)} /><span className="hg-line-words">{place.label}</span></button>}
      {onOpen && !card && !grouped && refs.length > 0 && evidence && (<>
        <QuotedEvidence quote={refs[0]!.label} source={"Open " + kindWord(refs[0]!.kind)} onOpen={() => onOpen(refs[0]!.kind, refs[0]!.id)} />
        {refs.length > 1 && <details className="hg-evidence-more"><summary>{refs.length - 1} More {refs.length === 2 ? "Source" : "Sources"}</summary>
          <div className="chip-row chat-refs">{refs.slice(1).map((r) => <button key={r.kind + ":" + r.id} type="button" className="chip" onClick={() => onOpen(r.kind, r.id)}>{r.label}</button>)}</div>
        </details>}
        {place && <button type="button" className="hg-line answer-place" onClick={() => onOpen(place.kind, place.id)}><KindGlyph kind={kindOf(place.id)} /><span className="hg-line-words">{place.label}</span></button>}
      </>)}
      {onOpen && !grouped && refs.length > 0 && !evidence && (
        <div className="chip-row chat-refs">
          {doors.map((r) => (
            <button
              key={r.kind + ":" + r.id}
              type="button"
              className="chip"
              onClick={() => onOpen(r.kind, r.id)}
            >{r.label}</button>
          ))}
        </div>
      )}
    </div>
  );

  if (!canFile) return body;
  return (
    <div className={"chat-row " + (mine ? "chat-row-user" : "chat-row-jarvis") + (newest ? " chat-row-newest" : "")} data-mid={m.id}>
      {body}
      <span className="chat-row-menu">
        {newest && <button type="button" className="row-menu-btn" aria-label="Copy" onClick={copy}><Copy className="ic" /></button>}
        {newest && onAgain && <button type="button" className="row-menu-btn" aria-label="Try Again" onClick={onAgain}><RotateCcw className="ic" /></button>}
        <RowMenuButton what={what} onMenu={() => setMenu(true)} />
      </span>
      {menu && (
        <RowActionSheet
          title={what + (Number.isFinite(Date.parse(m.data.ts)) ? ", " + clock12(m.data.ts) : "")}
          actions={[
            { label: "Copy", icon: <Copy className="ic" />, onPick: copy },
            ...(mine && onEdit ? [{ label: "Edit and Resend", icon: <PenLine className="ic" />, onPick: () => onEdit(m) }] : []),
            ...(onAgain ? [{ label: "Try Again", icon: <RotateCcw className="ic" />, onPick: onAgain }] : []),
            ...(!mine && canSpeak() ? [{ label: "Read Aloud", icon: <Volume2 className="ic" />, onPick: () => speak(m.data.text, () => {}) }] : []),
            ...(onFile ? [{ label: "Log It", icon: <Brain className="ic cat-fg-purple" />, onPick: () => onFile(m) }] : []),
          ]}
          onCancel={() => setMenu(false)}
        />
      )}
    </div>
  );
}

/** What he sent with the line: from this phone until it is in his storage, and its name when neither has it. */
function RowFile({ f }: { f: NonNullable<ChatMessage["data"]["files"]>[number] }) {
  const here = usePicture(f.held ? { id: f.held, name: f.name, mime: f.mime } : null);
  const src = useFileUrl(useFileStore(), f.path);
  if (!src && here) return <span className="room-file"><img src={here} alt={f.name} /></span>;
  if (!src) return <div className="chat-text">{f.name}</div>;
  return <a className="room-file" href={src} target="_blank" rel="noreferrer">{f.mime.startsWith("image/") ? <img src={src} alt={f.name} loading="lazy" /> : f.name}</a>;
}

type Found = { id: string; kind: string; label: string; area?: string; sub?: string; when?: string };
const plural = (w: string) => (w === "Waiting" || w === "Schedule" ? w : w + "s");
/** Every match, grouped by what it is, the best group open with three links and its full list one tap away (search-overflow C), narrowed
 *  to one area where the matches live in more than one (M095, fine:31). */
export function FoundGroups({ hits, open }: { hits: Found[]; open: (kind: string, id: string) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  const areas = [...new Set(hits.flatMap((h) => (h.area ? [h.area] : [])))].flatMap((id) => { const a = chipArea(id); return a ? [{ id, name: a.name }] : []; });
  const groups = new Map<string, Found[]>();
  for (const hit of hits) {
    if (area && hit.area !== area) continue;
    const group = groups.get(hit.kind) ?? [];
    group.push(hit);
    groups.set(hit.kind, group);
  }
  const kinds = [...groups.keys()];
  const shown = active && groups.has(active) ? active : kinds[0] ?? "";
  const rows = groups.get(shown) ?? [];
  const pickArea = (id: string | null) => { setArea(id); setAll(false); };
  return <div className="hg-found">
    {areas.length > 1 && <div className="chip-row chat-refs" role="group" aria-label="Area">
      <button type="button" className="chip" aria-pressed={area === null} onClick={() => pickArea(null)}>All Areas</button>
      {areas.map((a) => <button type="button" className="chip" key={a.id} aria-pressed={area === a.id} onClick={() => pickArea(a.id)}>{a.name}</button>)}
    </div>}
    {(kinds.length > 1 || area) && <div className="chip-row chat-refs" role="group" aria-label="Kind">{Array.from(groups, ([k, items]) =>
      <button type="button" className="chip" key={k} aria-pressed={k === shown} onClick={() => { setActive(k); setAll(false); }}>
        {items.length === 1 ? kindWord(k) : plural(kindWord(k))} · {items.length}
      </button>)}</div>}
    {rows.slice(0, all ? undefined : 3).map((r) => <button type="button" className="row" key={r.kind + r.id} onClick={() => open(r.kind, r.id)}><KindGlyph kind={kindOf(r.kind)} />
      {/* The day, then the exact line that matched with the field it came from. A hit found by its own name says nothing more. */}
      {r.sub || r.when ? <span className="hg-line-words"><span>{r.label}</span><span className="facts rep-facts">{r.when && <span className="fact date">{r.when}</span>}{r.sub && <span className="fact">{r.sub}</span>}</span></span> : r.label}</button>)}
    {rows.length > 3 && <button type="button" className="see-all" onClick={() => setAll(!all)}>{all ? "Show Less" : `Show All ${rows.length}`}</button>}
  </div>;
}
