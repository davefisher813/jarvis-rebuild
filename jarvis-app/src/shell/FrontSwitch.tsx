// THE TWO CONVERSATIONS, SIDE BY SIDE (Dave, 22 December 2026, 11:38 PM: "that shit should be all the way at the front where the main chat is
// ... I should be able to get to either or very very easily ... use all my agents in one place"). Pinned under the top bar of the main screen:
// HAiGEN on one side, every agent he has connected on the other. One tap each way, nothing to find.
export default function FrontSwitch({ agents, onPick }: { agents: boolean; onPick: (agents: boolean) => void }) {
  const side = (on: boolean, label: string, to: boolean) =>
    <button type="button" role="tab" aria-selected={on} className={"seg" + (on ? " active" : "")} onClick={() => onPick(to)}>{label}</button>;
  return <div className="front-switch"><div className="segmented" role="tablist" aria-label="Who You Are Talking To">
    {side(!agents, "HAiGEN", false)}{side(agents, "Your Agents", true)}
  </div></div>;
}
