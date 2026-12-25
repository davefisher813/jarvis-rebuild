import { createContext, useContext, type ReactNode } from "react";
import { EdgeMark, EdgeLabel } from "./picks";
import { ordered } from "./orders";

// THE INSIDE PAGES SPEAK THE STACK'S LANGUAGE (the remodel's finish, Alfred 2026-12-19, 6:43 PM, on Dave's walk of the live app:
// "Doesn't look much different to me." The home was the new stack and the inside pages were the old app wearing the palette.)
// Every page the audit kept or rebuilt opens the way the stack opens: a quiet kicker, the page's name large, and one sentence in
// HAiGEN's words about what it sees there; then plain sections, each a heading and hairline lines, an area's edge mark where an
// area is meant (pick b). No folder tiles, no grouped-table chrome, no card per row. The working tools (an editor, the planner,
// a workout) stay one tap in, where the hands are. Palette roles only (styles/corePage.css), so all four palettes and both modes.

// THE LOOKS ON THE TABLE (Build Two, Alfred's ruling of 22 December 2026: the catalog lives in the app, "the options can be the real
// parts running on his real phone"). These three parts can draw every
// option of D3, D4 and D5. Dave signed all three in the app on 22 December 2026: D3 A, Large Name and a Sentence; D4 A, Large Words;
// D5 B, Line With a Small Icon. LOOK_NOW is read from those signed orders (core/orders.ts), and only the Design Picks page provides any other look.
export interface CoreLook { head: "A" | "B" | "C"; sect: "A" | "B"; line: "A" | "B" | "C" }
export const LOOK_NOW: CoreLook = { head: ordered("head"), sect: ordered("sect") as CoreLook["sect"], line: ordered("line") };
export const CoreLookContext = createContext<CoreLook>(LOOK_NOW);
/** What kind of thing a line is: its type's hue (cat-*) and its glyph (D5 B). */
export interface CoreMark { hue: string; glyph: ReactNode }

export function CorePage({ kicker, title, lead, acts, tools, children, className }: {
  kicker?: string;
  title: string;
  /** One sentence in HAiGEN's words about the page; absent says nothing. */
  lead?: ReactNode;
  /** The page's own control, beside its name. */
  acts?: ReactNode;
  /** Quiet page-level doors, drawn under the lead (Edit, Add, Open the planner). */
  tools?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const { head } = useContext(CoreLookContext);
  if (head !== "A") return (
    <div className={"screen core-page" + (className ? " " + className : "")}>
      {head === "B"
        ? <div className="pagehead"><div className="pagehead-title">{title}</div></div>
        : <div className="core-namebar">{title}</div>}
      {acts && <div className="core-tools core-tools-under">{acts}</div>}
      {tools && <div className="core-tools core-tools-under">{tools}</div>}
      {children}
      <div className="screen-foot" />
    </div>
  );
  return (
    <div className={"screen core-page" + (className ? " " + className : "")}>
      <PageHero title={title} lead={lead}{...(kicker ? { kicker } : {})}{...(acts ? { acts } : {})}>{tools && <div className="core-tools">{tools}</div>}</PageHero>
      {children}
      <div className="screen-foot" />
    </div>
  );
}

/** HOW EVERY PAGE OPENS (D3 A, signed 22 December 2026): its name large and one sentence about what matters there. The page header
 *  (shared/PageHeader.tsx) and every pushed screen under a nav-bar draw this same part. */
export function PageHero({ kicker, title, lead, acts, children, className = "" }: {
  kicker?: ReactNode; title: ReactNode;
  /** The one sentence. Required, so no page opens without deciding it. */
  lead: ReactNode;
  /** The page's own controls, beside its name (Options, Add). */
  acts?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <section className={"core-hero" + (className ? " " + className : "")}>
      {kicker && <div className="core-micro">{kicker}</div>}
      {acts
        ? <div className="core-namerow"><h1 className="core-title">{title}</h1><div className="pagehead-acts">{acts}</div></div>
        : <h1 className="core-title">{title}</h1>}
      {lead && <p className="core-lead">{lead}</p>}
      {children}
    </section>
  );
}

export function CoreSection({ title, area, action, children }: { title: string; area?: string | null; action?: ReactNode; children?: ReactNode }) {
  const { sect, line } = useContext(CoreLookContext);
  return (
    <section className={"core-sect" + (sect === "B" ? " core-sect-caps" : "")}>
      <div className="core-secthead">
        <h2 className={"core-h2" + (area !== undefined ? " core-h2-marked" : "")}>{area !== undefined && <EdgeMark category={area} />}<span>{title}</span></h2>
        {action}
      </div>
      <div className={"core-lines" + (line === "C" ? " core-lines-card" : "")}>{children}</div>
    </section>
  );
}

/** The line's small icon, on its own for a line whose facts need more than words (the Room's Who Is Here). */
export function CoreGlyph({ mark }: { mark: CoreMark }) {
  return <span className={"core-line-glyph cat-fg-" + mark.hue} aria-hidden="true">{mark.glyph}</span>;
}

/** One line: its words, the facts under them in the one grey, a time or a word on the left when it has one. A line with nowhere to
 *  go is text, never a dead button. */
export function CoreLine({ title, facts, lead, tone, onOpen, label, area, mark }: {
  title: ReactNode;
  /** An area's edge mark and its 10px label (pick b), where the line belongs to one; absent draws neither. */
  area?: string | null;
  facts?: (string | null | undefined | false)[];
  lead?: string;
  tone?: "late" | "due" | "good";
  onOpen?: () => void;
  label?: string;
  /** Every line says its kind (D5 B, signed). null only for a line that is no thing at all: a state said in words ("Loading"). */
  mark: CoreMark | null;
}) {
  const { line } = useContext(CoreLookContext);
  const shown = (facts ?? []).filter((f): f is string => !!f);
  const body = <>
    {mark && line === "B" && <CoreGlyph mark={mark} />}
    {mark && line === "C" && <span className={"row-ico nav-tile-" + mark.hue} aria-hidden="true">{mark.glyph}</span>}
    {lead && <span className="core-line-lead">{lead}</span>}
    {area !== undefined && <EdgeMark category={area} />}
    <span className="core-line-body">
      {area !== undefined && <EdgeLabel category={area} />}
      <span className={"core-line-title" + (tone ? " core-tone-" + tone : "")}>{title}</span>
      {shown.length > 0 && <span className="core-line-facts">{shown.map((f) => <span className="core-fact" key={f}>{f}</span>)}</span>}
    </span>
    {line === "C" && onOpen && <span className="chev" aria-hidden="true" />}
  </>;
  return onOpen
    ? <button type="button" className={"core-line" + (lead ? " core-line-timed" : "")} onClick={onOpen} aria-label={label}>{body}</button>
    : <div className={"core-line" + (lead ? " core-line-timed" : "")}>{body}</div>;
}

/** A quiet page or section door: underlined words, the stack's own "See full day". */
export function CoreDoor({ children, onClick, mark }: { children: ReactNode; onClick: () => void; /** With an icon it reads as a small line, and the underline goes. */ mark?: CoreMark }) {
  return <button type="button" className={"core-door" + (mark ? " core-door-marked" : "")} onClick={onClick}>{mark && <CoreGlyph mark={mark} />}{children}</button>;
}
