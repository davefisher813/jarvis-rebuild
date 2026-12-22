import { createContext, useContext, type ReactNode } from "react";
import { EdgeMark, EdgeLabel } from "./picks";

// THE INSIDE PAGES SPEAK THE STACK'S LANGUAGE (the remodel's finish, Alfred 2026-12-19, 6:43 PM, on Dave's walk of the live app:
// "Doesn't look much different to me." The home was the new stack and the inside pages were the old app wearing the palette.)
// Every page the audit kept or rebuilt opens the way the stack opens: a quiet kicker, the page's name large, and one sentence in
// HAiGEN's words about what it sees there; then plain sections, each a heading and hairline lines, an area's edge mark where an
// area is meant (pick b). No folder tiles, no grouped-table chrome, no card per row. The working tools (an editor, the planner,
// a workout) stay one tap in, where the hands are. Palette roles only (styles/corePage.css), so all four palettes and both modes.

// THE LOOKS ON THE TABLE (Build Two, Alfred's ruling of 22 December 2026: the catalog lives in the app, "the options can be the real
// parts running on his real phone"). D3 the page head, D4 the section head and D5 the line are open until Dave signs them, so these three
// parts can draw every option of each. Nothing outside the Design Picks page provides a look: absent, every page draws what it always has.
export interface CoreLook { head: "A" | "B" | "C"; sect: "A" | "B"; line: "A" | "B" | "C" }
export const LOOK_NOW: CoreLook = { head: "A", sect: "A", line: "A" };
export const CoreLookContext = createContext<CoreLook>(LOOK_NOW);
/** What kind of thing a line is, for the options that draw it: its type's hue (cat-*) and its glyph. Unused while the line is plain. */
export interface CoreMark { hue: string; glyph: ReactNode }

export function CorePage({ kicker, title, lead, tools, children, className }: {
  kicker?: string;
  title: string;
  /** One sentence in HAiGEN's words about the page; absent says nothing. */
  lead?: ReactNode;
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
      {tools && <div className="core-tools core-tools-under">{tools}</div>}
      {children}
      <div className="screen-foot" />
    </div>
  );
  return (
    <div className={"screen core-page" + (className ? " " + className : "")}>
      <section className="core-hero">
        {kicker && <div className="core-micro">{kicker}</div>}
        <h1 className="core-title">{title}</h1>
        {lead && <p className="core-lead">{lead}</p>}
        {tools && <div className="core-tools">{tools}</div>}
      </section>
      {children}
      <div className="screen-foot" />
    </div>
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
  mark?: CoreMark;
}) {
  const { line } = useContext(CoreLookContext);
  const shown = (facts ?? []).filter((f): f is string => !!f);
  const body = <>
    {mark && line === "B" && <span className={"core-line-glyph cat-fg-" + mark.hue} aria-hidden="true">{mark.glyph}</span>}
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
export function CoreDoor({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" className="core-door" onClick={onClick}>{children}</button>;
}
