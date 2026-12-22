import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import { useState } from "react";
import { LOCKER_DOC_KINDS, LOCKER_DOC_LABEL, currentDocs, expiringDocs } from "../locker";
import type { LockerDocEntry, LockerDocKind } from "../types";
import { pressable } from "../../shared/pressable";
import { shortDate } from "../../shared/dateFormat";
import RowShell from "../../brain/RowShell";
import RowSheet from "../../brain/RowSheet";
import BackPill from "../../shared/BackPill";

// THE LOCKER (Part 8). Document storage with expiry tracking. Zero medical
// judgment, just storage: this screen never reads or shows what a document
// says, only that it exists and when it lapses.
export default function LockerScreen({
  docs, today, onAdd, onRemove, onBack, backLabel = "Health",
}: {
  docs: LockerDocEntry[];
  today: string;
  onAdd: (kind: LockerDocKind, expiresAt: string) => void;
  onRemove: (id: string) => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  const [addingKind, setAddingKind] = useState<LockerDocKind | null>(null);
  const [expiresAt, setExpiresAt] = useState("");
  const [onFile, setOnFile] = useState<LockerDocEntry | null>(null);
  const present = currentDocs(docs);
  const expiring = expiringDocs(docs, today);
  // Row tap (Dave 2026-09-15, "I want all rows clickable"): a document on
  // file opens the same form Add does, filled with its date. Saving files a
  // newer entry, which is the one the Locker reads; Remove stays a button.
  const openDoc = (kind: LockerDocKind, current?: string) => { setAddingKind(kind); setExpiresAt(current ?? ""); };
  const missing = LOCKER_DOC_KINDS.filter((k) => !present.some((d) => d.data.kind === k));

  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="The Locker" lead="Storage and expiry only, nothing read or judged." />

      {expiring.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Worth a Look</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {expiring.map((e) => (
              <div className="row" key={e.doc.id} {...pressable(() => openDoc(e.doc.data.kind, e.doc.data.expiresAt))}>
                {/* A lapsed document is late (red, §AM); one inside the window
                    needs you soon (the Health amber). Not the row's grey. */}
                <KindGlyph kind="note" />
                <div className="row-grow">
                  <div className="conn-name">{LOCKER_DOC_LABEL[e.doc.data.kind]}</div>
                  <div className="facts"><span className={"fact " + (e.daysUntil < 0 ? "red" : "amber")}>{e.daysUntil < 0 ? "Lapsed" : e.daysUntil + " Days Left"}</span></div>
                </div>
              </div>
            ))}
          </div></div>
        </>
      )}

      <div className="sh2 sh2-quiet"><span className="t">On File</span></div>
      <div className="pad-x"><div className="card list-card-ruled shell-rows">
        {present.length === 0 ? (
          <RowShell><div className="row"><div className="row-grow"><div className="conn-name">Nothing on File Yet</div></div></div></RowShell>
        ) : (
          present.map((d) => (
            // CLEAN ROWS (Dave 2026-10-05, locked): Remove is the swipe-left and an answer on the sheet a tap opens, not a
            // button on the row. HMN-F-22 (2026-09-05): a document still in the pending queue carries a placeholder id,
            // so Remove on it deleted nothing while looking like it had. It comes back the moment the write lands.
            <RowShell key={d.id} verb={d.pending ? undefined : { label: "Remove", run: () => onRemove(d.id), destructive: true }}>
              <div className="row" {...pressable(() => setOnFile(d))}>
                <KindGlyph kind="note" />
                <div className="row-grow">
                  <div className="conn-name">{LOCKER_DOC_LABEL[d.data.kind]}</div>
                  {/* The date itself is neutral, small caps (§AM F5). What it
                      means, lapsed or days left, is stated once, in its key
                      colour, on the Worth a Look row above. */}
                  {/* 2026-10-05 (the catalog gate): the day is said in words ("Oct 10"), not as the ISO string the log is keyed by. */}
                  {d.data.expiresAt && <div className="facts"><span className="fact date">Expires {shortDate(d.data.expiresAt)}</span></div>}
                </div>
                <div className="chev" />
              </div>
            </RowShell>
          ))
        )}
      </div></div>
      {onFile && (
        <RowSheet eyebrow="On File" text={LOCKER_DOC_LABEL[onFile.data.kind]}
          facts={onFile.data.expiresAt ? <span className="fact date">Expires {shortDate(onFile.data.expiresAt)}</span> : undefined}
          answers={[
            { label: "Change the Date", onPick: () => openDoc(onFile.data.kind, onFile.data.expiresAt) },
            ...(onFile.pending ? [] : [{ label: "Remove", destructive: true, onPick: () => onRemove(onFile.id) }]),
          ]}
          onClose={() => setOnFile(null)} />
      )}

      {missing.length > 0 && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Add a Document</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {missing.map((k) => (
              <div className="row" {...pressable(() => setAddingKind(k))} key={k}>
                <KindGlyph kind="note" />
                <div className="row-grow"><div className="conn-name">{LOCKER_DOC_LABEL[k]}</div></div>
              </div>
            ))}
          </div></div>
        </>
      )}

      {addingKind && (
        <div className="pad-x"><div className="card pad">
          <div className="conn-name">{LOCKER_DOC_LABEL[addingKind]}</div>
          <div className="field">
            <div className="input-label">Expires On</div>
            <input className="input" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </div>
          <button className="btn btn-primary btn-block" disabled={!expiresAt} onClick={() => { onAdd(addingKind, expiresAt); setAddingKind(null); setExpiresAt(""); }}>
            Save It
          </button>
        </div></div>
      )}
      <div className="screen-foot" />
    </div>
  );
}
