import type { ReactNode } from "react";
import tile from "../shared/haigen-tile.png";
import { List, PencilSimple } from "../shared/filledIcons";

/** How many things wait, as the mark on the menu. Nothing waiting, no mark. */
const mark = (n: number) => (n > 9 ? "9+" : String(n));

function MenuButton({ waiting, onMenu }: { waiting: number; onMenu: () => void }) {
  return <button type="button" className="shell-btn" aria-label={waiting ? `Menu, ${waiting} Waiting` : "Menu"} aria-haspopup="dialog" onClick={onMenu}>
    <List className="ic" />{waiting > 0 && <span className="shell-count" aria-hidden="true">{mark(waiting)}</span>}
  </button>;
}

// THE APP'S ONE TOP BAR (F1 A, F3 and F4 A as pictured; Dave 2026-12-22: "That screen is the app. Everything else ... lives in the pop-out
// sidebar"). On the conversation: the sidebar, the locked H mark, a new chat. On a place: the way back to the conversation, the place's
// name, the sidebar.
export default function TopBar({ waiting, onMenu, onNew, front, back, title }: {
  waiting: number;
  onMenu: () => void;
  /** The conversation's bar. */
  onNew?: () => void;
  /** Who he is talking to, HAiGEN or his agents, in the bar itself, so nothing stands between it and the conversation. */
  front?: ReactNode;
  /** A place's bar. */
  back?: ReactNode;
  title?: string;
}) {
  if (back) return <header className="shell-bar">
    <div className="shell-back">{back}</div>
    <div className="shell-title">{title}</div>
    <MenuButton waiting={waiting} onMenu={onMenu} />
  </header>;
  return <header className="shell-bar">
    <MenuButton waiting={waiting} onMenu={onMenu} />
    {front ?? <div className="shell-brand"><img src={tile} width={26} height={24} alt="" />HAiGEN</div>}
    <button type="button" className="shell-btn" aria-label="New Chat" onClick={onNew}><PencilSimple className="ic" /></button>
  </header>;
}
