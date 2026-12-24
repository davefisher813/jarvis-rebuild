import { Trash2 } from "../shared/icons";

// ONE CARD FOR EVERY YES HE IS ASKED FOR IN THE CHAT (Duet's markup of 23 December 2026, on Dave's pop-up brief). The question leads, the
// thing it is about under it, then what changes. What acts on it stands inside it on its left edge: the change solid and named for what it
// does, the other one words only. A delete wears its own mark and colour, so it never reads as one more suggestion. While the change is
// being made the card says so and takes no second tap.
export default function AskCard({ name, lines, yes, no = "Not Now", danger = false, working = false, ended, onYes, onNo, also, onAlso }: {
  /** What a screen reader calls it. */
  name: string;
  lines: readonly string[];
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
}) {
  return (
    <div className="ask-card" role="group" aria-label={name} aria-busy={working}>
      <div className="ask-card-words chat-text">{lines.map((l, i) => <div key={i} className={i === 0 ? "ask-card-title" : undefined}>{i === 0 && danger && <Trash2 className="ic" />}{l}{i < lines.length - 1 ? "\n" : ""}</div>)}</div>
      {ended && <div className="chat-prov">{ended}</div>}
      <div className="ask-card-acts">
        {yes && <button type="button" className={"btn " + (danger ? "btn-danger" : "btn-primary")} disabled={working} onClick={onYes}>{working ? "Working…" : yes}</button>}
        {!working && also && onAlso && <button type="button" className="ask-card-no" onClick={onAlso}>{also}</button>}
        {!working && <button type="button" className="ask-card-no" onClick={onNo}>{no}</button>}
      </div>
    </div>
  );
}
