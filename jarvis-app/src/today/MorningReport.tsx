import { useCallback, useEffect, useRef, useState } from "react";
import { inboxAccount, hasAccount, type Digest, type DigestLink } from "../data/inboxAccount";
import { goToAsk } from "../chat/askOpen";
import type { ChatMessage } from "../chat/ChatService";
import { oweThing, owedThing, takeThing, useOwedThing, type Owed } from "../push/pingOwed";
import { PING_WORDS } from "../push/pingTarget";
import { KindGlyph } from "../shared/anatomy";
import { amountsHidden } from "../money/amountView";
import { showToast } from "../shared/toast";

export function useMorning(owner: string | null, refreshGrant: () => void) {
  const [current, set] = useState<{ owner: string; reports: Digest[]; checked: Owed | null }>();
  const owed = useOwedThing();
  const tapped = owed?.kind === "digest" ? owed : null;
  const version = useRef(0);
  const load = useCallback(async (ack?: string) => {
    if (!owner || !hasAccount(owner)) return;
    const request = ++version.current;
    const r = await inboxAccount(owner, ack ? "ack" : "read", ack);
    if (request !== version.current) return;
    if (r) {
      set({ owner, reports: r.reports, checked: tapped });
      if (ack) refreshGrant();
    } else if (ack) showToast({ error: true, message: "Couldn’t Mark That Report Reviewed · Try Again" });
    else if (tapped && owedThing() === tapped) {
      takeThing(tapped);
      showToast({ error: true, message: PING_WORDS.unread.digest, actionLabel: PING_WORDS.again, onAction: () => oweThing(tapped) });
    }
  }, [owner, refreshGrant, tapped]);
  useEffect(() => {
    const read = () => { if (!document.hidden) void load(); };
    read();
    const timer = setInterval(read, 60000);
    window.addEventListener("focus", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      ++version.current;
      clearInterval(timer);
      window.removeEventListener("focus", read);
      document.removeEventListener("visibilitychange", read);
    };
  }, [load]);
  const reports = current?.owner === owner ? current.reports : [];
  useEffect(() => {
    // A different device may already have reviewed the report. Only a
    // successful account read made for this tap can answer that question.
    if (!tapped || current?.checked !== tapped || current.owner !== owner || owedThing() !== tapped) return;
    if (!current.reports.some(r => r.id === tapped.id)) {
      takeThing(tapped);
      showToast({ message: PING_WORDS.gone.digest });
      return;
    }
    const el = document.getElementById("digest-" + tapped.id);
    if (el instanceof HTMLDetailsElement) {
      el.open = true;
      el.scrollIntoView?.({ block: "nearest" });
      takeThing(tapped);
    }
  }, [tapped, current, owner]);
  return { reports, ack: (id: string) => load(id) };
}

const kindName = { chat: "Review in Chat", question: "Open Question", request: "Open Request", trouble: "Open Issue" };
export function MorningReport({ report, history, ack }: { report: Digest; history: readonly ChatMessage[]; ack: (id: string) => void }) {
  const { day, incident, changes, issues } = report;
  const row = (link: DigestLink, i: number) => {
    const kind = link.kind ?? "chat";
    const title = kind === "chat" && !amountsHidden() ? history.find(m => m.id === link.id)?.data.text.split("\n")[0] : "";
    const label = title || kindName[kind] + " " + (i + 1);
    return kind === "chat"
      ? <button className="hg-line" key={link.id} onClick={() => goToAsk(link.id, link.thread ?? null)}>
          <KindGlyph kind="assistant" /><span className="hg-line-words">{label}</span></button>
      : <a className="hg-line" key={link.id} href={`/?open=hub&what=${kind}&id=${encodeURIComponent(link.id)}`}>
          <KindGlyph kind="insight" /><span className="hg-line-words">{label}</span></a>;
  };
  return <details className="hg-group" id={"digest-" + report.id}>
    <summary>Morning Report · {new Date(day + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</summary>
    {incident && <p role="status">{incident === "retry" ? "Inbox changes paused · Retrying the report in five minutes" :
      incident === "missing" ? "Inbox changes paused · Report delivery failed twice" : "Inbox changes paused · Report awaiting review"}</p>}
    {report.published && <>
      {changes.length ? changes.map(row) : <p>No Changes</p>}
      {!!issues.length && <><h3 className="core-h2">Needs You</h3>{issues.map(row)}</>}
    </>}
    {(report.published || incident === "missing") &&
      <button className="btn btn-secondary btn-block" onClick={() => ack(report.id)}>{report.published ? "Mark Reviewed" : "Acknowledge Missing Report"}</button>}
  </details>;
}
