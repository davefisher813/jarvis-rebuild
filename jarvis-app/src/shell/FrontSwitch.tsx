import type { ReactNode } from "react";
import tile from "../shared/haigen-tile.png";

// THE TWO CONVERSATIONS, SIDE BY SIDE (Dave, 22 December 2026, 11:38 PM: "that shit should be all the way at the front where the main chat is
// ... I should be able to get to either or very very easily ... use all my agents in one place"). In the top bar of the main screen, so the conversation starts right under it:
// HAiGEN on one side, every agent he has connected on the other. One tap each way, nothing to find.
export default function FrontSwitch({ agents, unread = 0, onPick }: { agents: boolean; /** Messages his agents left him. */ unread?: number; onPick: (agents: boolean) => void }) {
  const side = (on: boolean, label: ReactNode, to: boolean, n = 0) =>
    <button type="button" role="tab" aria-selected={on} className={"seg" + (on ? " active" : "")} onClick={() => onPick(to)}>{label}{n > 0 && <span className="front-count" aria-label={n + " New"}>{n > 9 ? "9+" : n}</span>}</button>;
  return <div className="front-switch"><div className="segmented" role="tablist" aria-label="Who You Are Talking To">
    {side(!agents, <><img src={tile} width={18} height={17} alt="" />HAiGEN</>, false)}{side(agents, <span><span className="front-your">Your </span>Agents</span>, true, unread)}
  </div></div>;
}
