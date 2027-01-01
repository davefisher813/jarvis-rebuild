import { MorningReport, useMorning } from "./MorningReport";
import { receiptFresh } from "../data/receiptQueue";
import { PageHero } from "../core/CorePage";
import { HomeDoor } from "./Remodel";
import { KindGlyph, kindOf, type RowKind } from "../shared/anatomy";
import { Fragment, useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { useChat, useUserId } from "../data/NotesProvider";
import { chatToolsOn, storeFor } from "../chat/tools/useChatTools";
import { askOf } from "../chat/ask";
import { kindOfAsk } from "../chat/askRow";
import { goToAsk } from "../chat/askOpen";
import { doneGroups, type DoneRow } from "../chat/record";
import { useUndo } from "../chat/useUndo";
import type { ChatMessage } from "../chat/ChatService";
import ToolPanel from "../chat/ToolPanel";
import OptionsSheet from "../shared/OptionsSheet";
import { retireOperation } from "../shared/toast";
import type { EventItem } from "../schedule/types";
import { titleCase } from "../shared/casing";
import { fmtTime } from "../schedule/calendar";
import { leaveByOf } from "../schedule/leaveBy";
import { greetingFor } from "./greeting";
import { useOptionalNotes } from "../data/NotesProvider";
import { DAY_PARTS, useDayOrder, type DayPart } from "./dayOrder";
import { clashWords, imminentClash } from "./imminent";
import { needsSays } from "../deliver/words";
import { setHandoverOn, useHandoverOn } from "../deliver/handover";
import { cannotVouch, type MailState } from "../shared/freshness";
import { onDayPanel, takeDayPanel } from "./dayPanels";
import { useWaiting } from "../shell/useWaiting";
import { reviewed, markReviewed } from "./reviewed";
import SettingsGuest from "../more/SettingsGuest";
import SuggestionSeam from "../suggest/SuggestionSeam";
import { LineGlyph } from "../shared/lineIcons";

/** A count inside a sentence is a word; the same count is the mark on the menu. */
const clock = (s: string) => {
  const { time, ap } = fmtTime(s);
  return time + " " + ap;
};

const whenDone = (at: number) => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** What a result is about, for its icon: an ask names it itself, a job is his agents', and an older receipt has the record it cites. */
const doneKind = (r: DoneRow): RowKind => { const a = askOf(r.m); return a ? kindOfAsk(a) : r.m.data.provenance?.hand ? "assistant" : kindOf(r.m.data.provenance?.refs?.[0]?.kind ?? "task"); };
/** One result, or the thing he asked that several came of: a line like every other on this page. Its words open its receipt where it stands in the
 *  conversation, or unfold the several; its Undo stands at the right. */
function DoneLine({ row, kind, title, facts, onTap, open, undo }: { row: DoneRow | null; kind: RowKind; title: string; facts: readonly string[]; onTap?: (() => void) | undefined; open?: boolean; undo?: (() => void) | undefined }) {
  const his = !row || !!row.m.data.provenance?.hand || !!askOf(row.m);
  const words = <><span {...(his ? { "data-user-text": "" } : {})}>{title}</span>{facts.length > 0 && <span className="detail">{facts.map((f, i) => <span className="core-fact" key={i}>{f}</span>)}</span>}</>;
  return <div className="hg-line away-line">
    <KindGlyph kind={kind} />
    {onTap ? <button type="button" className="hg-line-words" onClick={onTap} {...(open === undefined ? {} : { "aria-expanded": open })}>{words}</button> : <div className="hg-line-words">{words}</div>}
    {undo && <button type="button" className="hg-line-act" onClick={undo}>Undo</button>}
  </div>;
}

export interface HomeDoors {
  full: () => void;
  visit: (key: string) => void;
  focus: () => void;
  /** Every task he has, on its own page (All Tasks); `at` opens it at one group. Absent on a surface with no shell behind it. */
  tasks?: (at?: "waiting") => void;
}

// NEEDS YOU, A PLACE IN THE SIDEBAR (Dave's order of 23 December 2026, 12:41 AM: the app opens on the chat with "nothing stacked on top of it.
// No greeting dashboard, no Needs You block, no Your Day, no Briefing, no Goals/Projects/Health sections, no While You Were Away on the opening
// screen", and "Nothing existing is deleted. It moves."). What stood above the conversation is this page: what needs him, the briefing, and what
// happened while he was away, in the signed form (D3 A, D4 A, D5 B). His day is on Full Day. A section with nothing in it is not drawn.
export default function QuietHome({ doors, name, date, now, time, events, event, problem, needs, briefing, briefSays, away, first, note, parked, mail }: {
  /** Trouble he swiped out of view that still needs him: it waits here, as a plain line. */
  parked?: ReactNode;
  /** The one thing to start with (his Today pick, "one next action"). */
  first?: { title: string; open: () => void } | null;
  /** Opens a pinned note. */
  note?: (id: string) => void;
  /** `more.above`: what this page already drew a line for, so the list does not say it again. `more.onLead`: the list's most pressing line. */
  needs?: (limit:number, more?:{above:readonly string[];onLead:(lead:{title:string;open:()=>void}|null)=>void;onUnread:(unread:boolean)=>void;countOnly?:boolean})=>ReactNode; briefing?:ReactNode; /** The Briefing in two short sentences, said under its name before anything is listed (today/briefing/push.ts). */ briefSays?:string; away?:ReactNode;
  /** NO FALSE ALL-CLEAR (10/10 item 21): his mailboxes as the server last proved them, or null when that is not known. */
  mail?: readonly MailState[] | null;
  doors: HomeDoors; name?: string | null; date: string; now: Date; time: string; events: EventItem[];
  event: (id: string) => void; problem?: ReactNode;
}) {
  const owner = useUserId();
  const chat = useChat();
  const store = owner ? storeFor(owner) : null;
  const enabled = chatToolsOn() && !!store;
  const refreshGrant = useCallback(() => {
    if (store) void store.limits.syncGrant().then(ok => { if (ok) store.invalidate(); });
  }, [store]);
  const morning = useMorning(owner, refreshGrant);
  const [panel, setPanel] = useState<"tools" | "arrange" | null>(null);
  // When It Interrupts You left Settings (Dave's W18 ruling, adopted 26 December 2026: "Never in Settings: ... notification or check-in rhythm
  // controls") and opens from the page it is about, with Arrange Needs You beside it.
  const [interrupts, setInterrupts] = useState(false);
  const handing = useHandoverOn(owner ?? "local");
  useEffect(() => { const take = () => { const p = takeDayPanel(); if (p && p !== "all") setPanel(p); }; take(); return onDayPanel(take); }, []);
  const needing = useWaiting();
  const [history, setHistory] = useState<ChatMessage[] | null>(null);
  const [error, failed] = useState(false);
  const [all, expand] = useState(false);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const live = useRef(false);
  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const seq = ++sequence.current;
    try {
      const [said, kept] = await Promise.all([chat.list(), chat.receipts()]);
      const rows = [...said, ...kept].sort((a, b) => a.data.ts.localeCompare(b.data.ts));
      if (live.current && seq === sequence.current) { setHistory(rows); failed(false); }
    } catch {
      if (live.current && seq === sequence.current) { setHistory(null); failed(true); }
    }
  }, [chat]);
  useEffect(() => {
    live.current = true;
    void reload();
    const stop = chat.subscribe(reload);
    const resume = () => { if (!document.hidden) { void reload(); store?.invalidate(); } };
    document.addEventListener("visibilitychange", resume);
    return () => { live.current = false; stop(); sequence.current++; document.removeEventListener("visibilitychange", resume); };
  }, [chat, reload, store]);
  useEffect(() => {
    if (!enabled) return;
    const unsub = store.subscribe(refresh);
    const changed = () => store.invalidate();
    window.addEventListener("storage", changed);
    return () => { unsub(); window.removeEventListener("storage", changed); };
  }, [enabled, store]);
  const undo = useUndo(useCallback(() => live.current, []), reload);
  // What was done, one group for each thing he asked (his pick W3). W1, "Until reviewed": a result stands here until its receipt is opened or he says he
  // has seen it, and opening the page changes nothing. What he watched happen in the conversation was in front of him as it was done (record.ts, `news`):
  // it is on the record, behind View All.
  const records = doneGroups(history ?? []);
  const [seen, setSeen] = useState(() => reviewed(owner ?? ""));
  useEffect(() => {
    const refresh = (e: Event) => { if ((e as CustomEvent).detail === owner) setSeen(reviewed(owner ?? "")); };
    window.addEventListener(receiptFresh, refresh);
    return () => window.removeEventListener(receiptFresh, refresh);
  }, [owner]);
  const [unfolded, unfold] = useState<string | null>(null);
  const fresh = records.filter((g) => g.news && g.rows.some((r) => r.news && !seen.has(r.m.id)));
  const shown = all ? records : fresh.slice(0, 3);
  const see = (rows: readonly DoneRow[]) => setSeen(markReviewed(owner ?? "", rows.map((r) => r.m.id)));
  const { order, up, reset } = useDayOrder();
  const clash = imminentClash(events, time);
  // ONE LEAD (10/10 item 18): a collision leads; then the list's own most pressing line; then his next task (his Today pick).
  const [pressing, setPressing] = useState<{ title: string; open: () => void } | null>(null);
  const above = clash ? [`clash:${[clash.first.id, clash.second.id].sort().join("+")}`] : [];
  // Two that are on at once, or one that ends after he has to leave for the next.
  const clashTitle = clash ? clashWords(clash) : "";
  const lead = clash ? { title: clashTitle, open: () => event(clash.second.id) } : pressing ?? first ?? null;
  const grantEnds = enabled ? store.limits.ends : 0;
  const grantSoon = grantEnds > 0 && grantEnds - Date.now() < 86400000;
  const notes = useOptionalNotes();
  const [pins, setPins] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    let on = true;
    void notes?.listNotes().then((l) => { if (on) setPins(l.filter((n) => n.data.pinned).slice(0, 3).map((n) => ({ id: n.id, title: String(n.data.title || "Pinned Note") }))); }, () => { /* no pins to show */ });
    return () => { on = false; };
  }, [notes]);
  useEffect(() => {
    for (const m of history ?? []) {
      const op = m.data.provenance?.operation;
      if (m.data.role === "jarvis" && op?.state === "undone") retireOperation(op.id);
    }
  }, [history]);
  const upcoming = events.filter(e => e.data.start && e.data.start >= time).sort((a,b) => a.data.start.localeCompare(b.data.start));
  const next = upcoming[0]?.data;
  const leave = next && leaveByOf(next);
  const greet = greetingFor(now).replace(/ [A-Z]/, s => s.toLowerCase());
  const quiet = !clash && !grantSoon && !needing && !parked && !morning.reports.length;
  // What an all-clear cannot vouch for: mail that is not connected or not read lately, assistants that could not be read.
  const [unread, setUnread] = useState(false);
  const doubt = cannotVouch({ mail: mail ?? null, assistantsUnread: unread }, now.getTime());
  const close = () => setPanel(null);
  const line = needing ? needsSays(needing) : morning.reports.length ? "Your morning report needs review." : doubt.length ? "Nothing needs you that HAiGEN can see. " + doubt.join(" ") : "Nothing needs you right now.";
  const status = error ? "Couldn’t load the conversation" : !history ? "Loading…" : "";
  const parts: Record<DayPart, ReactNode> = {
    needs: !quiet && <section className="sect" id="needs-you" aria-label="Waiting on You">{/* First on the page, the page's own name is its heading; saying Needs You twice said nothing (25 December 2026). */ order[0] !== "needs" && <h2>Waiting on You</h2>}
      {clash && <button className="hg-line" onClick={() => event(clash.second.id)}><KindGlyph kind="event" /><span className="hg-line-words">{clashTitle}<span className="detail">{clash.drive && clash.leaveBy ? `Leave by ${clock(clash.leaveBy)} · ${clash.drive} Min Drive` : `Starts at ${clock(clash.second.data.start)}`}</span></span></button>}
      {grantSoon && <button className="hg-line" onClick={() => setPanel("tools")}><KindGlyph kind="assistant" /><span className="hg-line-words">Free Inbox Changes End Soon<span className="detail">{new Date(grantEnds).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</span></span></button>}
      {morning.reports.map(report => <MorningReport key={report.id} report={report} history={history ?? []} ack={morning.ack} />)}
      {parked}
      {needs?.(8, { above, onLead: setPressing, onUnread: setUnread })}
      </section>,
    brief: <section className="sect"><h2>The Briefing</h2>
      {briefSays && <p className="hg-brief-says">{briefSays}</p>}
      {pins.map((p) => <button key={p.id} className="hg-line" onClick={() => note?.(p.id)}><KindGlyph kind="note" /><span className="hg-line-words">{titleCase(p.title)}<span className="detail">Pinned</span></span></button>)}
      {next ? <button className="hg-line" onClick={() => event(upcoming[0]!.id)}><KindGlyph kind="event" /><span className="hg-line-words">{titleCase(next.title)}<span className="detail"><span className="core-fact">Coming Up at {clock(next.start)}</span>{leave && <span className="core-fact">Leave by {clock(leave)}</span>}</span></span></button>
        : null}
      {briefing}
      </section>,
    away: <section className="sect" id="handled">
        <div className="secthead"><h2>While You Were Away</h2>{(records.length > shown.length || all) && <button className="quietbtn" onClick={() => expand(!all)}>{all ? "Show less" : "View all " + records.length}</button>}</div>
        {away}
        {!records.length && (error || status) && <div className={"detail" + (error || status ? "" : " away-none")}>{error ? <button onClick={() => void reload()}>Retry</button> : status}</div>}
        {shown.map((g) => { const one = g.rows.length === 1 ? g.rows[0]! : null, open = unfolded === g.id;
          return <Fragment key={g.id}>
            <DoneLine row={one} kind={one || g.rows.every((r) => doneKind(r) === doneKind(g.rows[0]!)) ? doneKind(g.rows[0]!) : "insight"} title={one ? one.text : g.title}
              onTap={one ? (one.m.data.receipt ? undefined : () => { see(g.rows); goToAsk(one.m.id, one.m.data.chat ?? null); }) : () => unfold(open ? null : g.id)} {...(one ? {} : { open })}
              facts={[...(one ? one.rest : [`${g.rows.length} Changes`]), whenDone(g.at)]} undo={one?.undo ? () => void undo(one.m) : undefined} />
            {open && g.rows.map((r) => <DoneLine key={r.m.id} row={r} kind={doneKind(r)} title={r.text} facts={r.rest} undo={r.undo ? () => void undo(r.m) : undefined} />)}
          </Fragment>; })}
        {fresh.length > 0 && <HomeDoor kind="insight" onClick={() => see(fresh.flatMap((g) => g.rows))}>Mark These Reviewed</HomeDoor>}
      </section>,
  };
  if (interrupts) return <SettingsGuest route="notifsettings" back="Needs You" onLeave={() => setInterrupts(false)} />;
  return <div className="screen core-page quietHome needs-page">
    <PageHero title="Needs You" kicker={<><span className="core-fact">{date}</span>{!navigator.onLine && <span className="core-fact">Offline</span>}</>}
      lead={<>{greet}{name && <>, {name}</>}. {line}{lead && <> Start with <button className="day-first" onClick={lead.open}>{titleCase(lead.title)}</button>.</>}</>} />
    <div className="needs-body">
      {problem}
      {order.map((k) => <Fragment key={k}>{parts[k]}</Fragment>)}
      {/* With nothing to draw, the list still runs and draws nothing: a question that lands while he is here, or a read that failed, is
          not missed because the section was not on the page (10/10 items 19 and 21). */}
      {quiet && needs?.(0, { above, onLead: setPressing, onUnread: setUnread, countOnly: true })}
      {/* The one suggestion, at the seam: after what needs him and what was done, before the page's own controls (suggest/SuggestionSeam.tsx). */}
      <SuggestionSeam wrap={(line) => <section className="sect" id="noticed"><h2>Something I Noticed</h2>{line}</section>} />
      <section className="sect" id="this-page"><h2>This Page</h2>
        <button className="hg-line" onClick={() => setInterrupts(true)}><LineGlyph name="bell" /><span className="hg-line-words">When It Interrupts You<span className="detail"><span className="core-fact">Alerts</span><span className="core-fact">Quiet Hours</span></span></span></button>
        <button className="hg-line" onClick={() => setPanel("arrange")}><LineGlyph name="full" /><span className="hg-line-words">Arrange Needs You</span></button>
        {/* THE HANDOVER'S SWITCH (chat/HandoverLine.tsx): the one line the conversation says when he opens it. His, per phone, on until he turns it off. */}
        <button className="hg-line" role="switch" aria-checked={handing} onClick={() => setHandoverOn(owner ?? "local", !handing)}><LineGlyph name="chat" /><span className="hg-line-words">Say What Needs You in the Chat<span className="detail">{handing ? "On" : "Off"}</span></span></button>
      </section>
    </div>
    <div className="screen-foot" />
    {panel === "arrange" && <OptionsSheet title="Arrange Needs You" onClose={close} rows={[
      ...order.map((k, i) => ({ key: k, icon: "full" as const, label: DAY_PARTS.find((p) => p.key === k)!.name, value: i ? "Move Up" : "First", ...(i ? { onClick: () => up(k) } : {}) })),
      { key: "reset", icon: "redo" as const, label: "Back to the Usual Order", onClick: reset },
    ]} />}
    {panel === "tools" && (enabled ? <ToolPanel store={store} close={close} agents={() => doors.visit("aihub")} history={()=>{
      close(); expand(true); document.getElementById("handled")?.scrollIntoView?.();
    }} /> : <OptionsSheet title="Permissions" onClose={close} rows={[
      {key:"off",icon:"off",label:"Changes From Chat Are Off for Now"},
      {key:"settings",icon:"ai",label:"Connected AIs",onClick:()=>doors.visit("aihub")},
    ]} />)}
  </div>;
}
