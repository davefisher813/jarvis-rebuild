import type { MouseEvent, ReactNode } from "react";
import tile from "../shared/haigen-tile.png";
import { barChanged } from "../shared/backBar";
import { List, PencilSimple } from "../shared/filledIcons";
import { LineGlyph } from "../shared/lineIcons";

/** How many things wait, as the mark on the menu. Nothing waiting, no mark. */
const mark = (n: number) => (n > 9 ? "9+" : String(n));

function MenuButton({ waiting, onMenu }: { waiting: number; onMenu: () => void }) {
  return <button type="button" className="shell-btn" aria-label={waiting ? `Menu, ${waiting} Waiting` : "Menu"} aria-haspopup="dialog" onClick={onMenu}>
    <List className="ic" />{waiting > 0 && <span className="shell-count" aria-hidden="true">{mark(waiting)}</span>}
  </button>;
}

/** QUICK CAPTURE, ALWAYS THERE (Dave's order of 24 December 2026, relayed by Alfred: "Quick Capture leaves the list and becomes an always-there
 *  button"). It stands in the bar because nothing is ever typed or logged there, so it covers nothing. */
const CaptureButton = ({ onCapture }: { onCapture: () => void }) => <button type="button" className="shell-btn" aria-label="Quick Capture" onClick={onCapture}><LineGlyph name="add" /></button>;

/** A TAP ON THE BAR'S OWN GROUND GOES TO THE TOP (the standard list, Duet, 23 December 2026, item 3: "tap top to jump to top"). iOS does
 *  this for a page that scrolls as a whole; this app's pages scroll inside the shell, so the bar does it itself. Only the bar's blank
 *  ground: a tap on a button, the switch or the way back is that control's and nothing else. Still for a phone asked to keep still. */
export function toTop(e: MouseEvent<HTMLElement>): void {
  if ((e.target as Element).closest("button, a, input, [role=button], [role=tab]")) return;
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelector(".app-scroll")?.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
}

// THE APP'S ONE TOP BAR (F1 A, F3 and F4 A as pictured; Dave 2026-12-22: "That screen is the app. Everything else ... lives in the pop-out
// sidebar"). On the conversation: the sidebar, the locked H mark, a new chat. On a place: the way back to the conversation, the place's
// name, the sidebar.
export default function TopBar({ waiting, onMenu, onCapture, onNew, front, back, title }: {
  waiting: number;
  onMenu: () => void;
  onCapture: () => void;
  /** The conversation's bar. */
  onNew?: () => void;
  /** Who he is talking to, HAiGEN or his agents, in the bar itself, so nothing stands between it and the conversation. */
  front?: ReactNode;
  /** A place's bar. */
  back?: ReactNode;
  title?: string;
}) {
  if (back) return <header className="shell-bar" onClick={toTop}>
    <div className="shell-back" ref={barChanged}>{back}</div>
    <div className="shell-title">{title}</div>
    <div className="shell-ends"><CaptureButton onCapture={onCapture} /><MenuButton waiting={waiting} onMenu={onMenu} /></div>
  </header>;
  return <header className="shell-bar" onClick={toTop}>
    <MenuButton waiting={waiting} onMenu={onMenu} />
    {front ?? <div className="shell-brand"><img src={tile} width={26} height={24} alt="" />HAiGEN</div>}
    <div className="shell-ends"><CaptureButton onCapture={onCapture} /><button type="button" className="shell-btn" aria-label="New Chat" onClick={onNew}><PencilSimple className="ic" /></button></div>
  </header>;
}
