import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "./icons";
import { onBarChange } from "./backBar";
import { useNavOrigin } from "../shell/navOrigin";

// THE ONE BACK CONTROL (Dave 2026-10-18: "We don't need both of these. The labeled one should take place of the regular one
// everywhere. Just needs to make sure it adjusts accordingly."). The app had two: a bare red chevron in a screen's bar, and the
// shell's labeled return pill ("< Life"). There is one now, the labeled capsule, and it cannot be drawn without a label: the
// label is the screen it returns to (Life, Today, Schedule, Health, a note's name), said by whoever knows the destination, never
// a default that is right for one parent and wrong for another (laws/backNav.test.ts holds that).
//
// A bar draws it with the default class (.nav-back, kept as the bar's name for it so the places that find the back by it keep
// finding it); the shell's return pill passes its own class for where it stands. The look is the same capsule either way.
export default function BackPill({ label, onClick, className = "nav-back", disabled }: { label: string; onClick: () => void; className?: string; disabled?: boolean }) {
  // ONE BACK, IN THE ONE BAR (23 December 2026; the standard-pattern audit: two back buttons stood stacked on every inside page). Inside the app a
  // page's own back stands in the shell's top bar, in the place of the way to the conversation. Without that bar it is drawn where it is.
  const [bar, setBar] = useState<Element | null>(null);
  useLayoutEffect(() => {
    if (className !== "nav-back") return;
    setBar(document.querySelector(".shell-back"));
    return onBarChange(setBar);
  }, [className]);
  // Opened straight from the menu, a page that lives inside another place says where he came from, not that place's name. The page's own
  // back still runs first, as it does for every jump (navOrigin's useLeaveVia), and then the shell goes there.
  const nav = useNavOrigin();
  const fromMenu = className === "nav-back" && !!nav.origin?.hub && nav.origin.hub === label;
  const pill = (
    <button type="button" className={"back-pill " + className} onClick={fromMenu ? () => { onClick(); nav.back(); } : onClick} {...(disabled ? { disabled: true } : {})}>
      <ChevronLeft className="ic" />
      <span className="back-pill-t">{fromMenu ? nav.origin!.label : label}</span>
    </button>
  );
  return bar?.isConnected ? createPortal(pill, bar) : pill;
}
