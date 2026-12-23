import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { chipArea } from "../shared/CatChipLine";

// THE AI-CORE PICKS (Dave's final picks, edition quiet-5, 2026-12-18; Alfred's order 2026-12-19: "build the eight AI pick screens
// first"). One kit component per pick, each drawn from the pick's own words, quoted beside it. They read palette roles only
// (styles/haigen-kit.css, "AI-CORE PICKS"), so all four palettes and both modes get them at once.

/** b · Color coding, C, Edge marks: "Use a 3px × 32px area mark and a 10px uppercase area label." The label carries the meaning; a
 *  row with no area draws no mark and no label (a row with nothing to say shows nothing). */
export function EdgeMark({ category }: { category?: string | null }): ReactNode {
  const area = chipArea(category);
  if (!area) return <span className="hg-edge hg-edge-none" aria-hidden="true" />;
  return <span className={"hg-edge cat-bg-" + area.slot} aria-hidden="true" />;
}
export function EdgeLabel({ category }: { category?: string | null }): ReactNode {
  const area = chipArea(category);
  return area ? <span className="hg-edge-label">{area.name}</span> : null;
}

/** c · Active workspace, A, At the composer: "Show one 12px target line 8px above the composer. Tap it to inspect the scope." */
export function TargetLine({ target, scope }: { target: string; scope: readonly string[] }): ReactNode {
  const [open, setOpen] = useState(false);
  return <div className="hg-target">
    <button type="button" className="hg-target-line" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="hg-target-to">To</span> {target}
    </button>
    {open && <ul className="hg-target-scope" aria-label="What this conversation can use">{scope.map((s) => <li key={s}>{s}</li>)}</ul>}
  </div>;
}

/** d · Clarification, B, Labeled rows: "Show up to 3 rows with a full name and workspace. Each row is 56.5px high." */
export function ChooseRows({ rows, onPick }: { rows: readonly { id: string; label: string; sub?: string }[]; onPick: (id: string) => void }): ReactNode {
  // Three at a time; a fourth match is one tap away rather than dropped (the chooser has always offered up to four).
  const [more, setMore] = useState(false);
  return <div className="hg-choose" role="list" aria-label="Choose One">
    {rows.length > 3 && !more && <button type="button" className="hg-choose-more" onClick={() => setMore(true)}>Show {rows.length - 3} More</button>}
    {(more ? rows : rows.slice(0, 3)).map((r) => <button key={r.id} type="button" role="listitem" className="hg-choose-row" onClick={() => onPick(r.id)}>
      <span className="hg-choose-name">{r.label}</span>{r.sub && <span className="hg-choose-sub">{r.sub}</span>}
    </button>)}
  </div>;
}

/** e · Multiple requests, A, Next action: "Show one current step and a count. Expand to see the full sequence." Every approval stays
 *  its own card: this only decides how many are drawn at once. */
export function NextAction<T>({ steps, render, label }: { steps: readonly T[]; render: (s: T) => ReactNode; label: (s: T) => string }): ReactNode {
  const [all, setAll] = useState(false);
  if (steps.length <= 1) return <>{steps.map(render)}</>;
  return <div className="hg-steps">
    <div className="hg-steps-head"><span>Step 1 of {steps.length}</span>
      <button type="button" className="hg-steps-toggle" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show Next Only" : "See All Steps"}</button></div>
    {render(steps[0]!)}
    {all ? steps.slice(1).map(render) : <ol className="hg-steps-rest" start={2}>{steps.slice(1).map((s, i) => <li key={i}>{label(s)}</li>)}</ol>}
  </div>;
}

/** f · Returning to drafts, C, Draft preview: "Show 2 lines of text and one Resume action. Open the full editor on tap." Nothing sends
 *  from here: Resume puts the words back in the box, and only Send sends. */
export function DraftPreview({ text, onResume, onDiscard }: { text: string; onResume: () => void; onDiscard: () => void }): ReactNode {
  return <div className="hg-draft" role="group" aria-label="Unsent Draft">
    <div className="hg-draft-k">Unsent Draft</div>
    <div className="hg-draft-text">{text}</div>
    <div className="hg-draft-acts"><button type="button" className="btn btn-primary btn-sm" onClick={onResume}>Resume</button>
      <button type="button" className="hg-draft-discard" onClick={onDiscard}>Discard</button></div>
  </div>;
}

/** g · Sources, C, Quoted evidence: "Show one excerpt of up to 64 characters with a 3px rule and one source link." */
export const EXCERPT_MAX = 64;
export function excerpt(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= EXCERPT_MAX ? t : t.slice(0, EXCERPT_MAX - 1).replace(/\s+\S*$/, "") + "…";
}
export function QuotedEvidence({ quote, source, onOpen }: { quote: string; source: string; onOpen?: () => void }): ReactNode {
  return <div className="hg-evidence">
    <blockquote className="hg-evidence-q">{excerpt(quote)}</blockquote>
    {onOpen ? <button type="button" className="hg-evidence-src" onClick={onOpen}>{source}</button> : <span className="hg-evidence-src">{source}</span>}
  </div>;
}

/** h · Permissions, A, By freedom: "Show Free first, then Ask me and Never. Expand the exact account and actions in each." */
export type Freedom = "free" | "ask" | "never";
export const FREEDOM_ORDER: readonly Freedom[] = ["free", "ask", "never"];
export const FREEDOM_WORDS: Record<Freedom, string> = { free: "You’re Free", ask: "Ask Me", never: "Never" };
export interface FreedomRow { freedom: Freedom; account: string; action: string; key: string; onTap?: () => void }
export function ByFreedom({ rows, empty }: { rows: readonly FreedomRow[]; empty?: Record<Freedom, string> }): ReactNode {
  const [open, setOpen] = useState<Freedom | null>("free");
  return <div className="hg-freedom">
    {FREEDOM_ORDER.map((f) => {
      const mine = rows.filter((r) => r.freedom === f);
      const accounts = [...new Set(mine.map((r) => r.account))];
      return <section key={f} className={"hg-freedom-grp hg-freedom-" + f}>
        <button type="button" className="hg-freedom-head" aria-expanded={open === f} onClick={() => setOpen(open === f ? null : f)}>
          <span className="hg-freedom-name">{FREEDOM_WORDS[f]}</span><span className="hg-freedom-n">{mine.length}</span>
        </button>
        {open === f && (mine.length ? accounts.map((a) => <div key={a} className="hg-freedom-acct">
          <div className="hg-freedom-acct-name">{a}</div>
          {mine.filter((r) => r.account === a).map((r) => r.onTap
            ? <button key={r.key} type="button" className="hg-freedom-act" onClick={r.onTap}>{r.action}</button>
            : <div key={r.key} className="hg-freedom-act">{r.action}</div>)}
        </div>) : <div className="hg-freedom-none">{empty?.[f] ?? "Nothing Here"}</div>)}
      </section>;
    })}
  </div>;
}

/** i · Unconfirmed actions, C, Hold card: "Keep one labeled hold card with the next check time and a link to the original record."
 *  Context: "Status checks run at 30 seconds and 5 minutes. No automatic resend." */
export const HOLD_CHECKS_MS = [30_000, 300_000] as const;
export type HoldVerdict = "confirmed" | "unknown";
export function HoldCard({ what, since, check, onOpen, record = "Open the Record", clock }: {
  what: string; since: number; check?: () => Promise<HoldVerdict>; onOpen?: () => void; record?: string;
  clock: (ms: number) => string;
}): ReactNode {
  const [done, setDone] = useState(0);
  const [verdict, setVerdict] = useState<HoldVerdict>("unknown");
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  useEffect(() => {
    if (!check || verdict === "confirmed" || done >= HOLD_CHECKS_MS.length) return;
    const at = since + HOLD_CHECKS_MS[done]!;
    const id = setTimeout(() => { void check().then((v) => { if (live.current) { setVerdict(v); setDone((n) => n + 1); } }, () => { if (live.current) setDone((n) => n + 1); }); }, Math.max(0, at - Date.now()));
    return () => clearTimeout(id);
  }, [check, done, since, verdict]);
  const next = done < HOLD_CHECKS_MS.length ? since + HOLD_CHECKS_MS[done]! : null;
  return <div className={"hg-hold" + (verdict === "confirmed" ? " hg-hold-ok" : "")} role="status">
    <div className="hg-hold-k">{verdict === "confirmed" ? "Confirmed" : "On Hold · Not Confirmed"}</div>
    <div className="hg-hold-what">{what}</div>
    <div className="hg-hold-when">{verdict === "confirmed" ? "The Record Shows the Change" :
      next ? "Next Check " + clock(next) + " · It Will Not Be Sent Again" : "Still Not Confirmed · Check the Record · It Will Not Be Sent Again"}</div>
    {onOpen && <button type="button" className="hg-hold-open" onClick={onOpen}>{record}</button>}
  </div>;
}

/** j · Morning briefing, A, Decision first: "Place the unresolved item above a compact list of up to 3 changes." */
export function DecisionFirst({ decision, changes, more }: {
  decision: ReactNode | null; changes: readonly { key: string; text: string; when: string }[]; more?: ReactNode;
}): ReactNode {
  return <div className="hg-brief">
    <section className="hg-brief-decision"><div className="hg-brief-k">Needs You</div>
      {decision ?? <div className="hg-brief-none">Nothing Waiting on You</div>}</section>
    <section className="hg-brief-changes"><div className="hg-brief-k">What Changed</div>
      {changes.length ? <ul>{changes.slice(0, 3).map((c) => <li key={c.key}><span className="hg-brief-text">{c.text}</span><span className="hg-brief-when">{c.when}</span></li>)}</ul>
        : <div className="hg-brief-none">Nothing Handled Yet</div>}</section>
    {more}
  </div>;
}

/** The kit's sheet shell (the same scrim, card, handle and Done bar as shared/OptionsSheet), holding a pick instead of option rows.
 *  `tall` is detail B's reading sheet, 76% of the viewport; `back` is its one-tap return from a related record. */
export function CoreSheet({ title, onClose, children, tall = false, back }: {
  title: string; onClose: () => void; children: ReactNode; tall?: boolean; back?: { label: string; onBack: () => void };
}): ReactNode {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = document.activeElement;
    if (tall) card.current?.focus({ preventScroll: true });
    return () => { if (row instanceof HTMLElement && row.isConnected) row.focus({preventScroll:true}); };
  }, []);
  return createPortal(<div className="sheet-scrim" onClick={onClose}>
    <div ref={card} tabIndex={-1} className={"card" + (tall ? " hg-sheet-tall" : "")} role="dialog" aria-modal={tall || undefined} aria-label={title} onClick={(e) => e.stopPropagation()}>
      <div className="sheet-handle" />
      {back && <div className="pad-x"><button type="button" className="hg-sheet-back" onClick={back.onBack}><span className="chev" aria-hidden="true" />{back.label}</button></div>}
      <div className="opt-bar"><div className="opt-title">{title}</div><button type="button" className="opt-done" onClick={onClose}>Done</button></div>
      <div className="pad-x hg-sheet-body">{children}</div>
      <div className="xs-foot" />
    </div>
  </div>, document.body);
}
