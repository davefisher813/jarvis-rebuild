import type { ReactNode } from "react";
import { LineGlyph, type LineIcon } from "../shared/lineIcons";

// ONE LINE FOR EVERY WORKOUT PAGE (24 December 2026, the workout redesign). A small icon for what it is, its name, the facts under it in
// the one grey, and on the right the number or the word he came for. Training, the program, the whole workout, the summary and the
// history all draw this one, so a lift looks the same wherever it stands. With nowhere to go it is text, never a dead button. Two numbers
// on the right break between them, never inside one.
/** The one gold word in a line of facts: a new best. Nothing else is gold. */
export const Gold = ({ children }: { children: ReactNode }) => <span className="wl-gold">{children}</span>;

export default function GymLine({ icon, title, facts = [], right, best, on, done, late, onOpen, label, current }: {
  icon: LineIcon;
  title: ReactNode;
  facts?: ReactNode[];
  right?: ReactNode;
  /** The number on the right is a new best: gold, and nothing else is. */
  best?: boolean;
  /** The one he is on, or the one that is next. */
  on?: boolean;
  done?: boolean;
  /** A line that erases. */
  late?: boolean;
  onOpen?: () => void;
  label?: string;
  current?: boolean;
}) {
  const cls = "core-line wl-lift" + (on ? " on" : "") + (done ? " done" : "") + (late ? " late" : "");
  const shown = facts.filter(Boolean);
  const body = <>
    <LineGlyph name={icon} />
    <span className="wl-t"><b>{title}</b>{shown.length > 0 && <small>{shown.map((f, i) => <span className="fact" key={i}>{f}</span>)}</small>}</span>
    {right && <span className={"wl-r" + (best ? " best" : "")}>{typeof right === "string" ? right.split(", ").map((x, i, all) => <span key={i}>{x}{i < all.length - 1 ? ", " : ""}</span>) : right}</span>}
  </>;
  return onOpen
    ? <button type="button" className={cls} onClick={onOpen} aria-label={label} aria-current={current ? "step" : undefined}>{body}</button>
    : <div className={cls}>{body}</div>;
}
