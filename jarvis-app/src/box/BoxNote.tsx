import { useEffect, useState } from "react";
import AlertWords from "../shared/AlertWords";
import SwipeAway from "../shared/SwipeAway";
import { StripGlyph } from "../shared/lineIcons";

// WHAT THE BOX HAS TO SAY, ON ONE LINE OF ITS OWN (Dave, 24 December 2026, his picture of "Voice Is Busy" run into its own Try Again button over the talk
// bar). It is an alert like any other (one shape, haigen-kit.css; it swipes away), and there is never more than one: what is happening in the box now, then
// what came back from a send. It stands above who the message is for, so nothing comes between the names and the box.
export interface Note { id: string; text: string; act?: { label: string; onClick: () => void } | undefined; onAway: () => void }

export default function BoxNote({ note }: { note: Note }) {
  return <SwipeAway id={"box:" + note.id} sign={note.text} label={note.text} onAway={note.onAway} className="conn-strip" role="alert">
    <StripGlyph name="warning" />
    <span className="conn-strip-text"><AlertWords text={note.text} /></span>
    {note.act && <button type="button" className="conn-strip-act" onMouseDown={(e) => e.preventDefault()} onClick={note.act.onClick}>{note.act.label}</button>}
  </SwipeAway>;
}

/** The microphone is on, or what he said is being written down. The box's own words are often his, so its placeholder cannot be the one to say it. */
export function VoiceLine({ writing, again, sending = false, startedAt, onCancel }: { writing: boolean; again: boolean; /** He tapped Send while talking: it goes when the words are in. */ sending?: boolean; startedAt: number | null; onCancel: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [startedAt]);
  const secs = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  return <div className="box-live" role="status">
    <span className={"box-live-dot" + (writing || startedAt === null ? " writing" : "")} aria-hidden="true" />
    {/* Listening is said when the microphone is open, and not a moment before: said early, it is the word that costs him his first one. */}
    <span className="box-live-words">{writing ? again ? "Still Writing It Down" : sending ? "Writing It Down, Then Sending" : "Writing It Down" : startedAt === null ? "Starting" : "Listening"}</span>
    {!writing && startedAt !== null && <span className="box-live-clock" aria-hidden="true">{`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}</span>}
    <button type="button" className="conn-strip-act box-live-act" onMouseDown={(e) => e.preventDefault()} onClick={onCancel}>Cancel</button>
  </div>;
}
