import { createRoot } from "react-dom/client";
import ProblemRow from "../today/ProblemRow";
import ConnectionBanner from "../email/ConnectionBanner";
import EmailFacts from "../email/EmailFacts";
import type { BannerModel, RecoveryNote } from "../connections/incidentView";
import AlertWords from "../shared/AlertWords";
import SwipeAway from "../shared/SwipeAway";
import BoxNote from "../box/BoxNote";
import ToastHost from "../shared/ToastHost";
import { LineGlyph } from "../shared/lineIcons";
import { showToast } from "../shared/toast";
import { setHandOffDoor } from "../shared/handOff";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "../styles/jarvis-design-system.css";
import "../styles/uniformity.css";
import "../styles/components.css";
import "../styles/editor.css";
import "../styles/ruled.css";
import "../styles/hub.css";
import "../styles/email.css";
import "../styles/glass-light.css";
import "../styles/glass-dark.css";
import "../styles/quietHome.css";
import "../styles/corePage.css";
import "../styles/palettes.css";
import "../styles/selection.css";
import "../styles/shell.css";
import "../styles/liveLog.css";
import "../styles/haigen-kit.css";

// The alerts bench (dev only; run by laws/alertLine.test.ts in a real browser): every alert the app draws, by its own parts and through the app's own
// sheets in the app's own order. ?to= is the address they name. Layout is the one thing jsdom cannot see: on 24 December 2026 "Mail Not Updating"
// stood with its icon at one edge of his phone and its words at the other, and every test passed.
const TO = new URLSearchParams(location.search).get("to") ?? "dave@example.test";
const noop = () => {};
const model = (o: Partial<BannerModel>): BannerModel => ({
  incidentId: "JC-" + (o.title ?? "") + String(o.strip), email: TO, kind: "auth", title: "Gmail Needs Reconnecting", address: TO,
  lines: ["Mail last updated Dec 23 at 9:12 AM.", "New mail may be missing."], paused: null, pausedCount: 0, reconnect: true, strip: false, ...o,
});
const notes: RecoveryNote[] = [
  { incidentId: "JC-R", email: TO, state: "restored", title: "Access Restored", detail: `${TO} · Catching Up` },
  { incidentId: "JC-U", email: TO, state: "caught_up", title: "Mail Up to Date", detail: `${TO} · Checked Just Now` },
];
// A problem always carries its fix (26 December 2026): the bench cannot draw one without a verb either.
const problem = (key: string, parts: string[], label: string) => <ProblemRow problems={[{ key, notice: key, sign: "1", parts, action: { label, run: noop } }]} />;

createRoot(document.getElementById("root")!).render(
  <div className="app-shell"><div className="app-scroll" style={{ overflow: "visible" }}>
    <div className="screen core-page quietHome needs-page"><div className="needs-body">
      {problem("mail", ["Mail Not Updating", TO], "Reconnect")}
      {problem("offline", ["Offline"], "Check Again")}
      {problem("refused", ["Can't Read Mail", TO], "Hand It to the Team")}
      {problem("auth", ["Gmail Needs Reconnecting", TO], "Reconnect")}
      {problem("sweep", ["Couldn't Move Yesterday's Tasks", "2 Tasks Did Not Move"], "Retry")}
    </div></div>
    <div className="screen ruled">
      {problem("full-day", ["Mail Not Updating", TO], "Reconnect")}
      <ConnectionBanner models={[model({ paused: "2 Replies Unsent · 1 Other Action Paused" }), model({ kind: "degraded", title: "Gmail Isn't Updating", reconnect: false }), model({ strip: true }), model({ kind: "degraded", title: "Gmail Isn't Updating", reconnect: false, strip: true })]}
        notes={notes} checking outcome={{ status: "failed", copy: { title: "Reconnect Not Finished", lines: ["Google did not grant mail access."], actions: ["finish", "not_now"] } } as never}
        onReconnect={noop} onViewPaused={noop} onAcknowledge={noop} onSeen={noop} />
      <SwipeAway id="b.offline" label="Offline" className="email-note quiet"><LineGlyph name="cloud" /><AlertWords text="Offline · Showing Saved Mail" /></SwipeAway>
      <SwipeAway id="b.zone" label="Your Phone's Time Zone" className="email-note quiet"><LineGlyph name="clock" /><AlertWords text="Your Phone Is on Pacific Time · Times Are Shown There" /><button className="quiet-action">Open Full Day</button></SwipeAway>
      <SwipeAway id="b.handover" label="What Needs You" className="email-note quiet" data-handover=""><LineGlyph name="task" /><span className="handover-says">Three things need you. Start with <span className="said-name">Pay the Electrician</span>, 2 Days Late.</span></SwipeAway>
      <SwipeAway id="b.auth" label="Auth" className="email-note"><LineGlyph name="warning" /><AlertWords text="Gmail Needs Reconnecting · Saved Mail Is Still Here" /><button className="quiet-action">Reconnect Gmail</button></SwipeAway>
      <SwipeAway id="b.failed" label="Failed" className="email-note"><LineGlyph name="warning" /><AlertWords text={"Sync Failed · " + TO} /><button className="quiet-action">Retry Sync</button></SwipeAway>
      <SwipeAway id="b.bulk" label="Bulk" className="email-note email-bulk-note"><LineGlyph name="warning" />
        <div className="email-bulk-lines"><AlertWords text="12 Archived · 3 Need Attention" /><EmailFacts wrap facts={[{ text: "3", strong: true }, { text: "Gmail Is Busy" }]} /></div><button className="quiet-action">Retry Failed</button></SwipeAway>
      <SwipeAway id="b.issue" label="Issue" className="email-note"><LineGlyph name="warning" /><AlertWords text={`Didn't Refresh · ${TO} · Couldn't reach Gmail.`} /><button className="quiet-action">Retry</button></SwipeAway>
    </div>
    <div className="screen ruled health-ruled wo-screen wl-page" style={{ minHeight: 0 }}><div className="wl-body">
      <SwipeAway id="b.over" label="Over" className="catchup"><LineGlyph name="timer" />
        <div className="grow"><div className="catchup-t">15 Min Over</div><div className="facts"><span className="fact">Shorter Rests</span></div></div>
        <div className="catchup-acts"><button className="pill-act">Use It</button><button className="pill-act pill-quiet">+5 Min</button></div></SwipeAway>
    </div></div>
    <div className="ruled chat-dock">
      <BoxNote note={{ id: "voice", text: "Voice Is Busy · Not Your Recording", act: { label: "Try Again", onClick: noop }, onAway: noop }} />
      <BoxNote note={{ id: "back", text: "Not Sent · Your Words Are in the Box", onAway: noop }} />
    </div>
    <ToastHost />
  </div></div>,
);
// ?toast=team draws the failure that carries no fix of its own: its button is Hand It to the Team.
if (new URLSearchParams(location.search).get("toast") === "team") {
  setHandOffDoor(async () => true, "bench");
  setTimeout(() => showToast({ message: "Couldn't Read That · Try a Clearer Photo", error: true }), 0);
} else setTimeout(() => showToast({ message: "Couldn't Save the Task", error: true, actionLabel: "Retry", onAction: noop }), 0);
