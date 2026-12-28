import { useRef, type ReactNode } from "react";
import { AlertTriangle, Trash2 } from "../shared/icons";
import type { CardPart, CardRow } from "./capturePlan";

// ONE CARD FOR EVERY YES HE IS ASKED FOR IN THE CHAT (Duet's markup of 23 December 2026, on Dave's pop-up brief). The question leads, the
// thing it is about under it, then what changes. What acts on it stands inside it on its left edge: the change solid and named for what it
// does, the other one words only. A delete wears its own mark and colour, so it never reads as one more suggestion. While the change is
// being made the card says so and takes no second tap.
//
// NEARLY RIGHT IS ENOUGH (the team's agreement, 22 December 2026): the day or the time in a line can be tapped, and the phone's own picker
// opens over it (DateChips' pattern: the input lies on the words). What he picks is a new card, in place, and that is what the button does.
// What it runs into is said on it, before the tap.
export default function AskCard({ name, mid, by, lines, rows, clash, why, quoted = false, yes, no = "Not Now", danger = false, working = false, ended, onYes, onNo, also, onAlso, onOther, onEdit, children }: {
  /** What a screen reader calls it. */
  name: string;
  /** The line of the conversation it is, so a search or a quote can go to it. */
  mid?: string;
  /** Which of his assistants it is from. */
  by?: string;
  lines: readonly string[];
  /** The lines after the first, with the parts of them he can change. Absent: `lines` as they are. */
  rows?: readonly CardRow[];
  /** What it runs into on his calendar. */
  clash?: readonly string[];
  /** Why it is being asked now. */
  why?: string;
  /** `why` is that assistant's own words: they stand in quotes, and the app has not touched them. */
  quoted?: boolean;
  /** Absent once nothing can be approved any more. */
  yes?: string;
  no?: string;
  danger?: boolean;
  working?: boolean;
  /** Why there is nothing left to approve. */
  ended?: string;
  onYes?: () => void;
  onNo: () => void;
  /** A second way to say yes (this one or every one of a repeat), in words only: the card still has one solid action. */
  also?: string;
  onAlso?: () => void;
  /** None of these: he says it in his own words, in the one box. */
  onOther?: () => void;
  onEdit?: (key: string, value: string) => void;
  /** A longer choice, under the words, and what stands beside Not Now. */
  children?: ReactNode;
}) {
  const under: readonly CardRow[] = rows ?? lines.slice(1).map((text) => [{ text }]);
  const last = under.length;
  return (
    <div className="ask-card" role="group" aria-label={name} aria-busy={working} {...(mid ? { "data-mid": mid } : {})}>
      <div className="ask-card-words chat-text">
        {by && <div className="chat-who">From {by}</div>}
        <div className="ask-card-title">{danger && <Trash2 className="ic" />}{lines[0]}{last > 0 ? "\n" : ""}</div>
        {under.map((r, i) => <div key={i}>{r.map((p, k) => <Part key={k} p={p} lead={k > 0} {...(onEdit && !working ? { onEdit } : {})} />)}{i < last - 1 ? "\n" : ""}</div>)}
        {clash?.map((l) => <div key={l} className="ask-card-clash"><AlertTriangle className="ic" /><span>{l}</span></div>)}
        {why && (quoted ? <div className="ask-card-why" data-user-text="">{`\u201c${why}\u201d`}</div> : <div className="ask-card-why">{why}</div>)}
      </div>
      {ended && <div className="chat-prov">{ended}</div>}
      {children}
      <div className="ask-card-acts">
        {yes && <button type="button" className={"btn " + (danger ? "btn-danger" : "btn-primary")} disabled={working} onClick={onYes}>{working ? "Working…" : yes}</button>}
        {!working && also && onAlso && <button type="button" className="ask-card-no" onClick={onAlso}>{also}</button>}
        {!working && onOther && <button type="button" className="ask-card-no" onClick={onOther}>Something Else</button>}
        {!working && <button type="button" className="ask-card-no" onClick={onNo}>{no}</button>}
      </div>
    </div>
  );
}

/** One part of a line: plain words, or a day or a time he can change where it stands. */
function Part({ p, lead, onEdit }: { p: CardPart; lead: boolean; onEdit?: (key: string, value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const e = p.edit;
  if (!e || !onEdit) return <>{lead ? " " : ""}{p.his ? <span data-user-text="">{p.text}</span> : p.text}</>;
  return <>{lead ? " " : ""}<span className="ask-edit">{p.text}
    <input ref={input} type={e.kind === "day" ? "date" : "time"} className="date-chip-in" aria-label={e.label} value={e.value}
      onChange={(x) => { if (x.target.value) onEdit(e.key, x.target.value); }}
      onClick={() => { try { input.current?.showPicker?.(); } catch { /* the native tap opens it */ } }} />
  </span></>;
}
