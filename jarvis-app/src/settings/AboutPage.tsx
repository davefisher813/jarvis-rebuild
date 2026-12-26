import { useRef } from "react";
import LargeTitleNav from "../shared/LargeTitleNav";
import { Head, Card, Row } from "./kit";

export default function AboutPage({ onBack, onTerms, onPrivacy, onSupport, onSecret, back = "System" }: { onBack: () => void; back?: string; onTerms?: () => void; onPrivacy?: () => void; onSupport?: () => void; onSecret?: () => void }) {
  // Five taps on the version opens the test bench, the way every phone
  // hides its developer door behind the build number.
  const taps = useRef(0);
  const bump = () => { taps.current += 1; if (taps.current >= 5) { taps.current = 0; onSecret?.(); } };
  return (
    <div className="screen ruled">
      <LargeTitleNav title="About" lead="What you are running, and the fine print." back={back} onBack={onBack} />
      <div className="pad-x"><div className="card list-card-ruled set-card about-hero">
        <div className="brand-mark">HAiGEN</div>
        {/* SHELL-F-26 (2026-09-05): this read "Version 1.0" forever, on every
            build, while Settings > Advanced showed the real one two taps
            away. There is no version number to show (package.json has none),
            so it shows what actually identifies a build, the same stamp
            Advanced shows. Still the door to the test bench at five taps. */}
        {/* Slice 09 QA (2026-10-04): fifteen taps on an iPhone opened nothing. The cause was
            MoreFlow, not this line: the door was wired only once the admin probe had already
            answered yes, so taps before that answer, or in a session where it failed, went
            nowhere. The line was also made a full control then (role, tab stop, Enter and
            Space, a pointer cursor).
            Issue 106 V5 (Dave, 2026-10-13): a plain build stamp must not look like a button, and
            the accessibility tree and the cursor both called it one. It is text again. The
            hidden door is a click handler and nothing else: no role, no tab stop, no key
            handler, no pointer cursor, so a click is all that reaches it. The cost, accepted:
            the Admin door can no longer be opened from a keyboard or a switch control through
            this line. The words stay exactly "Build <sha> <date>", which QA reads live, and the
            stylesheet leaves the line selectable so a long press copies the stamp natively. */}
        <div className="account-sub about-build" onClick={bump}>
          {typeof __BUILD_ID__ === "string" ? <><span className="fact">{`Build ${__BUILD_ID__}`}</span>{" "}<span className="fact date">{__BUILD_DATE__}</span></> : "Build dev"}
        </div>
      </div></div>
      <Head label="Legal" />
      <Card>
        <Row icon="file" label="Terms of Service" onClick={onTerms} chev />
        <Row icon="privacy" label="Privacy Policy" onClick={onPrivacy} chev />
        <Row icon="help" label="Support" onClick={onSupport} chev />
      </Card>
      <div className="screen-foot" />
    </div>
  );
}
