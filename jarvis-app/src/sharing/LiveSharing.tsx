import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { stamp } from "../gym/coaching";
import { available, publication, sharing, type Audience, type Command, type Entry, type Link, type Package, type Snapshot } from "./account";
import { HealthSelection, healthLine } from "./HealthSelection";

type Props = {
  owner: string; audience: Audience; offer?: Package; live?: Package;
  review?: (p: Package) => void; sent?: (link: Link) => void;
  renderPackage?: (p: Package) => ReactNode;
};
const empty: Snapshot = { choices: [], links: [] };
const names = { plan: "Plan", log: "Signed Log", draft: "Unsigned Draft", health: "Health Entry" };

export default function LiveSharing(props: Props) {
  const [open, toggle] = useState(false);
  if (!available(props.owner)) return null;
  const label = props.audience === "parent" ? "Parent Sharing" : "Coach and Client Sharing";
  return <section>
    {!props.offer && <button className="btn btn-secondary btn-block" aria-expanded={open}
      onClick={() => toggle(!open)}>{open ? "Close Sharing" : label}</button>}
    {(open || props.offer) && <Connections key={props.owner + props.audience} {...props} />}
  </section>;
}

// Received records stay in memory only while this screen is visible. A client
// can explicitly take a plan or an unsigned draft into their own training book.
function Connections({ owner, audience, offer, live, renderPackage, review, sent }: Props) {
  const [snapshot, display] = useState(empty);
  const [busy, pending] = useState(false);
  const [error, warn] = useState("");
  const [receipt, confirm] = useState("");
  const [invitation, issued] = useState("");
  const [code, enter] = useState("");
  const [candidate, found] = useState("");
  const [ending, disconnect] = useState("");
  const [stream, broadcast] = useState<{ link: string; peer: string; session: string; revision: string; last: string }>();
  const lock = useRef(false), request = useRef(0);
  const streamVersion = useRef(0);
  // An acknowledgement may still arrive after Stop. It may refresh the
  // receipt for that set, but it must never start the stream again.
  const stopLive = useCallback(() => {
    ++streamVersion.current;
    broadcast(undefined);
  }, []);
  const refresh = useCallback(async () => {
    if (lock.current || document.hidden) return;
    const n = ++request.current;
    const next = await sharing(owner, audience, "list");
    if (n !== request.current) return;
    display(next ?? empty);
    if (!next) { stopLive(); warn("Couldn’t check shared records · Try again"); }
  }, [owner, audience, stopLive]);
  useEffect(() => {
    const changed = () => {
      if (document.hidden) {
        ++request.current;
        display(empty);
        stopLive();
        issued("");
        found("");
        enter("");
        confirm("");
      } else void refresh();
    };
    void refresh();
    const timer = window.setInterval(refresh, 8000);
    document.addEventListener("visibilitychange", changed);
    window.addEventListener("focus", changed);
    return () => {
      ++request.current;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", changed);
      window.removeEventListener("focus", changed);
    };
  }, [refresh, stopLive]);
  const run = useCallback(async (command: Command, input: object, message: string) => {
    if (lock.current || document.hidden) return null;
    lock.current = true;
    const n = ++request.current;
    pending(true);
    warn("");
    confirm("");
    const next = await sharing(owner, audience, command, input);
    lock.current = false;
    pending(false);
    if (n !== request.current) return null;
    if (!next) {
      stopLive();
      display(empty);
      warn("Couldn’t confirm this change · Refresh and check before trying again");
      void refresh();
      return null;
    }
    if (command !== "check") display(next);
    confirm(message);
    return next;
  }, [owner, audience, refresh, stopLive]);

  // A live session begins with a named recipient and an explicit tap. Only
  // that session on this device follows along, with no background retries.
  const sendLive = useCallback(async (link: Link, pack: Package) => {
    const input = publication(link, pack);
    if (!input || !link.peer || !pack.session || input.kind !== "draft") return;
    const session = pack.session.id, version = streamVersion.current;
    const next = await run("publish", input, "Unsigned draft shared with " + link.peer);
    const row = next?.links.find(l => l.id === link.id)?.entries.find(e => e.kind === "draft" && e.source === session);
    if (row && version === streamVersion.current) broadcast({ link: link.id, peer: link.peer, session, revision: row.revision, last: JSON.stringify(pack.session.actual) });
  }, [run]);
  useEffect(() => {
    if (!stream || busy) return;
    const link = snapshot.links.find(l => l.id === stream.link && l.peer === stream.peer);
    const input = link && live && publication(link, live);
    if (!link || !live || live.session?.id !== stream.session || !input || input.revision !== stream.revision) {
      stopLive();
      confirm("Live sharing ended · Check the latest draft before continuing");
      return;
    }
    if (stream.last !== JSON.stringify(live.session.actual)) void sendLive(link, live);
  }, [stream, live, busy, snapshot, sendLive, stopLive]);

  function record(link: Link, entry: Entry) {
    const id = { link: link.id, peer: link.peer, id: entry.id, revision: entry.revision };
    const incoming = link.client ? entry.kind === "plan" || entry.kind === "draft" : entry.kind === "log" || entry.kind === "health";
    return <details key={entry.id}>
      <summary>{names[entry.kind]} · {stamp(entry.sent)} · {incoming ? "From " : "Visible to "}{link.peer}</summary>
      {entry.kind === "health" ? <p>{healthLine(entry.body)}</p> : <>
        <p>{entry.body.plan.coach} → {entry.body.plan.client} · {entry.body.plan.date}</p>
        {renderPackage?.(entry.body)}
        {entry.body.session?.signed && <p>Signed by {entry.body.session.signed} · {stamp(entry.body.session.time)}</p>}
        {entry.accepted && <p>Opened for review · {stamp(entry.accepted)}</p>}
        {link.client && entry.kind === "plan" && link.permission !== entry.id &&
          <button className="btn btn-secondary" disabled={busy} onClick={() => void run("permit", id, "One unsigned session allowed")}>
            Allow One Live Session for 8 Hours</button>}
        {link.client && entry.kind !== "log" && <button className="btn btn-secondary" disabled={busy}
          onClick={async () => {
            const result = await run("accept", id, "");
            const accepted = result?.links.find(l => l.id === link.id)?.entries.find(r => r.id === entry.id && r.revision === entry.revision);
            if (accepted && accepted.kind !== "health") review?.(accepted.body);
          }}>{entry.kind === "plan" ? "Keep Plan on This Device" : "Finish Draft and Review to Sign"}</button>}
      </>}
      <button className="chip" disabled={busy} onClick={() => void run("withdraw", id, "Shared access removed")}>
        {incoming ? "Remove Shared Entry" : "Stop Sharing This Entry"}</button>
    </details>;
  }

  function connection(link: Link) {
    const ref = { link: link.id, peer: link.peer };
    if (link.ended) return <p key={link.id}>Disconnected · {link.peer} · {stamp(link.ended)}</p>;
    const out = offer && publication(link, offer);
    const floor = live && publication(link, live);
    return <section key={link.id}>
      <h3 className="core-h2">{link.peer ?? "Account Unavailable"}</h3>
      <p>{link.client ? audience === "coach" ? "Your Coach" : "Your Parent" : audience === "coach" ? "Your Client" : "Your Athlete"}</p>
      {out && <button className="btn btn-secondary btn-block" disabled={busy} onClick={async () => {
        if (await run("publish", out, "Shared with " + link.peer)) sent?.(link);
      }}>Share {names[out.kind as "plan" | "log" | "draft"]} with {link.peer}</button>}
      {link.permission && link.until && <p>One live draft allowed until {stamp(link.until)}</p>}
      {link.permission && link.client && <button className="chip" disabled={busy}
        onClick={() => void run("stop", ref, "Live permission removed")}>Stop Live Logging</button>}
      {stream?.link === link.id ? <button className="btn btn-secondary" onClick={stopLive}>
        Stop Sending New Sets</button> : !stream && floor && live &&
        <button className="btn btn-secondary" disabled={busy} onClick={() => void sendLive(link, live)}>
          Share Sets Live with {link.peer}</button>}
      {audience === "parent" && link.client && link.peer && <HealthSelection key={link.peer} choices={snapshot.choices} link={link} busy={busy}
        send={async records => !!await run("health", { ...ref, records }, "Selected entries shared with " + link.peer)} />}
      {link.entries.length ? link.entries.map(entry => record(link, entry)) : <p>Nothing Shared Yet</p>}
      {ending === link.id ? <>
        <p>Disconnecting removes access to {link.entries.length} shared entries and ends live permission</p>
        <p>Files and copies already kept stay on their devices</p>
        <button className="btn btn-secondary" disabled={busy} onClick={() => void run("disconnect", ref, "Access revoked")}>Revoke Access</button>
        <button className="chip" onClick={() => disconnect("")}>Keep Connection</button>
      </> : <button className="chip" onClick={() => disconnect(link.id)}>Disconnect {link.peer}</button>}
    </section>;
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {receipt && <p role="status">{receipt}</p>}
    {stream && <p>New sets go to {stream.peer} until you stop or leave sharing</p>}
    {snapshot.links.map(connection)}
    {offer?.session && !offer.session.signed && <p>Your client must allow live logging on the shared plan first</p>}
    <details open={!snapshot.links.some(l => !l.ended)}>
      <summary>Connect by Code</summary>
      <p>Connecting shows both account emails and shares no records</p>
      <button className="btn btn-secondary" disabled={busy} onClick={async () => {
        issued((await run("invite", {}, ""))?.code ?? "");
      }}>{audience === "coach" ? "Create Coach Code" : "Create Parent Code"}</button>
      {invitation && <>
        <p>Give only your intended recipient this single-use code within 15 minutes</p>
        <input className="input" readOnly aria-label="Your Code" value={invitation} onFocus={e => e.target.select()} />
      </>}
      <label>{audience === "coach" ? "Enter Your Coach’s Code" : "Enter Your Parent’s Code"}
        <input className="input" value={code} onChange={e => { enter(e.target.value.trim()); found(""); }} /></label>
      {candidate ? <button className="btn btn-secondary" disabled={busy} onClick={async () => {
        if (await run("connect", { code, peer: candidate }, "Connected")) { found(""); enter(""); }
      }}>Connect to {candidate}</button> :
        <button className="btn btn-secondary" disabled={busy || !code} onClick={async () => {
          found((await run("check", { code }, ""))?.peer ?? "");
        }}>Check Account</button>}
    </details>
    <button className="chip" disabled={busy} onClick={() => { warn(""); void refresh(); }}>Refresh Sharing</button>
  </>;
}
