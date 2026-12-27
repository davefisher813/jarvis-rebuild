import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { Evidence } from "../gym/insights";
import { shortDate } from "../shared/dateFormat";

// THE EVIDENCE BEHIND A FINDING (Part 3 wave 3, 2026-09-13; handoff
// acceptance 13: "every real insight can trace its numbers to logs"). One
// quiet pill on every insight card opens the same seven rows: what kind of
// finding it is (Observation, Exploratory Pattern, Program Comparison), the
// dates it read, how many records, how the number was made, what it shows,
// what it does not show, and the minimum it had to clear and why. Nothing
// here is computed; it is the finding's own receipt, written by the
// derivation that produced it.
//
// Explain is the AI foundation Dave asked for (question 11): it hands these
// same rows to the model and shows the words back, under a line that says
// where they came from. The model is given no other number and asked to
// invent none; the answer explains, it never adds a record, a cause or a
// confidence.
//
// THE NOTE GOES UNDER THE CARD (§AK, 2026-09-26: "Caps is for a label, never
// a sentence"). The line saying where the words came from is a sentence, so
// it is not an 11px caps cite inside the card any more: it is the quiet note
// under the card, at the card's own edge as settings' Foot is. A component
// inside a card cannot draw below it, so InsightCard below draws the note.
//
// ONE STATE, ONE OWNER (27 December 2026). The receipt used to keep "open"
// and the words itself and tell the card afterwards, in an effect: the words
// were on screen for one render before the note that says what they are, and
// main's check caught that render. Now the card holds the one state, and the
// words and their note are both read from it in the same render, so the
// words cannot be shown without the note. A receipt drawn with no card (a
// lift's page) asks for no explanation and keeps its own.
//
// Open Records goes to the dated records the finding read (fine:92 "Link every claim to dated records").
export interface ReceiptState { open: boolean; explained: string | null }
const SHUT: ReceiptState = { open: false, explained: null };
/** The explanation is on screen: the receipt is open and it has words. */
export const explainShown = (s: ReceiptState): boolean => s.open && s.explained != null;

export default function InsightEvidence({ evidence, explain, onOpenRecords }: {
  evidence: Evidence;
  onOpenRecords?: (evidence: Evidence) => void;
  /** The explain seam, with the state its owner holds for it. */
  explain?: { run?: (evidence: Evidence) => Promise<string>; state: ReceiptState; set: Dispatch<SetStateAction<ReceiptState>> };
}) {
  const [own, setOwn] = useState<ReceiptState>(SHUT);
  const { open, explained } = explain ? explain.state : own;
  const set = explain ? explain.set : setOwn;
  const [busy, setBusy] = useState(false);
  const run = explain?.run;
  const ask = async () => {
    if (!run || busy) return;
    setBusy(true);
    let words: string | null = null;
    try { words = (await run(evidence)).trim() || null; } catch { words = null; }
    set((s) => ({ ...s, explained: words }));
    setBusy(false);
  };
  return (
    <>
      {/* The insight card's own action row: its words are the card's, so these are the settled notice-card home. */}
      <div className="ins-acts notice-actions">
        <button type="button" className="pill-act pill-quiet" aria-expanded={open} onClick={() => set((s) => ({ ...s, open: !s.open }))}>{open ? "Hide Evidence" : "Evidence"}</button>
        {open && onOpenRecords && <button type="button" className="pill-act pill-quiet" onClick={() => onOpenRecords(evidence)}>Open Records</button>}
        {open && run && !explained && (
          <button type="button" className="pill-act pill-quiet" disabled={busy} onClick={() => void ask()}>{busy ? "Explaining" : "Explain"}</button>
        )}
      </div>
      {open && (
        <div className="ins-rows ins-ev">
          <div className="ins-row"><span className="ins-k">Kind</span><span className="ins-sub">{evidence.label}</span></div>
          <div className="ins-row"><span className="ins-k">Range</span><span className="ins-sub">{`${shortDate(evidence.from)} to ${shortDate(evidence.to)}`}</span></div>
          <div className="ins-row"><span className="ins-k">Records</span><span className="ins-sub">{evidence.records}</span></div>
          <div className="ins-row"><span className="ins-k">Method</span><span className="ins-sub">{evidence.method}</span></div>
          <div className="ins-row"><span className="ins-k">Shows</span><span className="ins-sub">{evidence.supports}</span></div>
          <div className="ins-row"><span className="ins-k">Does Not Show</span><span className="ins-sub">{evidence.doesNot}</span></div>
          {/* A rule we chose, kept visibly apart from the method and from
              the cited source above the pill. */}
          {evidence.convention && (
            <div className="ins-row"><span className="ins-k">Our Convention</span><span className="ins-sub">{evidence.convention}</span></div>
          )}
          {evidence.minimum && (
            <div className="ins-row"><span className="ins-k">Minimum</span><span className="ins-sub">{`${evidence.minimum.name} ${evidence.minimum.value}, ${evidence.minimum.reason}`}</span></div>
          )}
          {explained && <div className="ins-line">{explained}</div>}
        </div>
      )}
    </>
  );
}

/** Where an explanation's words came from, drawn under the card. */
export const EXPLAIN_NOTE = "Explanation from your records + AI, adding nothing to the rows above.";

/** An insight card, its receipt, and the note it owes the reader.
 *
 *  The note is the card's one sentence, drawn UNDER the card as a bare
 *  .input-hint, never inside it: inside, it was a second grey under the
 *  finding's own line (§AK R1), and in caps it was a sentence shouting (§AK,
 *  2026-09-26). When the explanation is open its note joins the same line,
 *  so a card never grows two notes under it.
 *
 *  NO .pad-x OF ITS OWN. The card is drawn bare too: the caller's one .pad-x
 *  insets the card and its note together, so both sit 16px from the screen
 *  edge and the note lines up with the card's edge, where settings' Foot
 *  puts it beside its Card. A .pad-x here would stack on the caller's and
 *  push the note to 32px, inside the card's edge. */
export function InsightCard({ evidence, onExplain, onOpenRecords, note, children }: {
  evidence?: Evidence | null;
  onExplain?: (evidence: Evidence) => Promise<string>;
  onOpenRecords?: (evidence: Evidence) => void;
  note?: ReactNode;
  children: ReactNode;
}) {
  const [receipt, setReceipt] = useState<ReceiptState>(SHUT);
  const shown = !!evidence && explainShown(receipt);
  return (
    <>
      <div className="card ins-card rep-gap">
        {children}
        {evidence && <InsightEvidence evidence={evidence} onOpenRecords={onOpenRecords} explain={{ run: onExplain, state: receipt, set: setReceipt }} />}
      </div>
      {(note || shown) && (
        <div className="input-hint">
          {note}{note && shown ? " " : null}{shown ? EXPLAIN_NOTE : null}
        </div>
      )}
    </>
  );
}
