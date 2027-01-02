import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/agentClient";
import { KindGlyph } from "../shared/anatomy";
import { LineGlyph } from "../shared/lineIcons";
import OptionsSheet from "../shared/OptionsSheet";
import { showToast } from "../shared/toast";
import { titleCase } from "../shared/casing";
import { clock12 } from "../shared/clock";
import { lineBy, showFound } from "../chat/foundLine";
import { oweThing, takeThing, useOwedThing } from "../push/pingOwed";
import { HomeDoor } from "./Remodel";
import {
  DIGEST_WORDS, ackDigest, hearDigest, hearOpenReport, heldDigest, holdDigest, isEmpty, issueLine, readDigest, reportFacts, setDigest, settingFacts,
  showsReport, toldOpened, type Digest, type DigestIssue,
} from "./digest";

// THE MORNING REPORT ON NEEDS YOU (Dave's picks of 18 December 2026, K1 to K5; migration 0114).
//
// It stands where While You Were Away stands, as that day's report, never on the conversation: one line with its day and what it holds.
// A tap opens it, and OPENING IT IS THE ACKNOWLEDGMENT: the server is told at once, and a pause on new work lifts with it. Under it are
// the three newest changes his assistants made, each with what it belongs to, and everything unresolved, each going to its own line in
// Needs You above (or to its card on Assistants when that is where it waits). A day nothing ran is one line that says so.
//
// Its time and its switch are on this page's own controls (This Page), beside "Say What Needs You in the Chat", and never in Settings.
// A server with no 0114, or one whose clock for reports is not running, draws neither: no control is offered that cannot work.

const client = () => supabase as unknown as RpcClient | null;

/** The one answer both parts read. Asked when the page opens and when the app comes back to the front. */
function useDigest(owner: string): { digest: Digest | null; reload: () => Promise<void> } {
  const digest = useSyncExternalStore(hearDigest, () => heldDigest(owner) ?? null);
  const reload = useCallback(async () => {
    const db = client();
    if (!db || !owner || owner === "local") return;
    holdDigest(owner, await readDigest(db));
  }, [owner]);
  return { digest, reload };
}

export function MorningReport({ owner, hub }: { owner: string; hub: () => void }) {
  const { digest, reload } = useDigest(owner);
  const [open, setOpen] = useState(false);
  const line = useRef<HTMLButtonElement>(null);
  const now = new Date();
  useEffect(() => {
    void reload();
    const again = () => { if (!document.hidden) void reload(); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [reload]);
  const shows = showsReport(digest, now);
  const report = shows ? digest.report : null;
  const acked = useRef<string | null>(null);
  const openIt = useCallback(() => {
    if (!report) return;
    setOpen(true);
    if (report.acknowledged || acked.current === report.id) return;
    acked.current = report.id;
    const db = client();
    if (!db) return;
    // He is told nothing when it takes: the pause line leaves and the report stays open. One that did not take is asked again at the next tap.
    void ackDigest(db).then((ok) => { if (ok) { toldOpened(); void reload(); } else acked.current = null; });
  }, [report, reload]);
  // The line in the list above that says the report is waiting, and a tapped alert for it, both open it here.
  const opener = useRef({ openIt, has: !!report });
  opener.current = { openIt, has: !!report };
  useEffect(() => hearOpenReport(() => { if (!opener.current.has) return false; opener.current.openIt(); showFound(() => line.current); return true; }), []);
  const owed = useOwedThing();
  useEffect(() => {
    if (!owed || owed.kind !== "digest" || !report) return;
    takeThing(owed);
    openIt();
    showFound(() => line.current);
  }, [owed, report, openIt]);
  if (!report) return null;
  const empty = isEmpty(report);
  const facts = reportFacts(report, now);
  const go = (i: DigestIssue) => {
    const l = issueLine(i, now), at = l.about ? lineBy("data-about", l.about) : null;
    if (at && at()) { showFound(at); return; }
    // Not a line on this page (a request waits on Assistants; a list longer than the page draws): its own card there.
    if (i.is !== "flag") oweThing({ kind: i.is, id: i.id });
    hub();
  };
  return <>
    <button ref={line} type="button" className="hg-line away-line" data-digest={report.id} onClick={() => (open && !empty ? setOpen(false) : openIt())} {...(empty ? {} : { "aria-expanded": open })}>
      <LineGlyph name="morning" />
      <span className="hg-line-words">{DIGEST_WORDS.title}
        <span className="detail">{facts.map((f) => <span className="core-fact" key={f}>{f}</span>)}{report.paused && <span className="core-fact"><span className="fact warn">{DIGEST_WORDS.paused}</span></span>}</span>
      </span>
    </button>
    {open && !empty && <>
      {report.changes.map((c) => <button type="button" className="hg-line away-line" key={c.seq} onClick={hub}>
        <KindGlyph kind="assistant" />
        <span className="hg-line-words"><span data-user-text="">{c.summary}</span>
          <span className="detail">{[c.who, c.workTitle ? titleCase(c.workTitle) : "", clock12(c.at)].filter(Boolean).map((f, i) => <span className="core-fact" key={i} {...(i === 0 ? { "data-user-text": "" } : {})}>{f}</span>)}</span>
        </span>
      </button>)}
      {report.more > 0 && <HomeDoor kind="assistant" onClick={hub} left={report.more}>{DIGEST_WORDS.allChanges}</HomeDoor>}
      {report.issues.map((i) => { const l = issueLine(i, now); return <Fragment key={i.is + i.id}>
        <button type="button" className="hg-line away-line" data-digest-issue={i.is + ":" + i.id} onClick={() => go(i)}>
          <KindGlyph kind={i.is === "flag" ? "assistant" : "decision"} />
          <span className="hg-line-words"><span {...(l.his ? { "data-user-text": "" } : {})}>{l.title}</span>
            {l.detail && <span className="detail"><span className="core-fact" data-user-text="">{l.detail}</span></span>}
          </span>
          <span className="hg-line-act">Open</span>
        </button>
      </Fragment>; })}
    </>}
  </>;
}

/** Its line among the page's own controls, and the sheet behind it: on or off, and the time. Drawn only where the server can make a report. */
export function MorningReportSetting({ owner }: { owner: string }) {
  const { digest, reload } = useDigest(owner);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rule = digest?.rule;
  if (!rule || !rule.live) return null;
  const save = (on: boolean, at?: string) => {
    const db = client();
    if (!db || busy) return;
    setBusy(true);
    void setDigest(db, on, at).then((r) => {
      setBusy(false);
      // A toast under an open sheet is painted behind it (the dock is below the scrim), so the sheet closes before it is said.
      if (!r) { setOpen(false); showToast({ error: true, message: DIGEST_WORDS.notSaved }); return; }
      // Off acknowledges what was open on the server, so the pause line above goes with it.
      if (!on) toldOpened();
      void reload();
    });
  };
  return <>
    <button className="hg-line" onClick={() => setOpen(true)}><LineGlyph name="morning" /><span className="hg-line-words">{DIGEST_WORDS.setting}<span className="detail">{settingFacts(rule).map((f) => <span className="core-fact" key={f}>{f}</span>)}</span></span></button>
    {open && <OptionsSheet title={DIGEST_WORDS.setting} onClose={() => setOpen(false)} rows={[
      { key: "on", icon: "morning" as const, label: DIGEST_WORDS.send, value: rule.on ? "On" : "Off", onClick: () => save(!rule.on) },
      ...(rule.on ? [{ key: "time", icon: "clock" as const, label: DIGEST_WORDS.time,
        // The sheet is drawn on the body, outside the page, so the field is given the page's own scope and wears the app's time field.
        right: <span className="ruled"><input className="set-field set-field-well set-field-time" type="time" aria-label={DIGEST_WORDS.setting + " " + DIGEST_WORDS.time} value={rule.at} disabled={busy}
          onChange={(e) => { if (/^\d{2}:\d{2}$/.test(e.target.value) && e.target.value !== rule.at) save(true, e.target.value); }} /></span> }] : []),
    ]} />}
  </>;
}
