import { HomeDoor } from "./Remodel";
import { KindGlyph } from "../shared/anatomy";
import { Fragment, useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { useChat, useTasks, useUserId } from "../data/NotesProvider";
import { chatToolsOn, storeFor } from "../chat/tools/useChatTools";
import { cardLines } from "../chat/tools/proposals";
import { recordRows, undoRecord } from "../chat/record";
import type { ChatMessage } from "../chat/ChatService";
import ToolPanel from "../chat/ToolPanel";
import OptionsSheet from "../shared/OptionsSheet";
import { retireOperation } from "../shared/toast";
import tile from "../shared/haigen-tile.png";
import type { EventItem } from "../schedule/types";
import { fmtTime } from "../schedule/calendar";
import { leaveByOf } from "../schedule/leaveBy";
import { greetingFor } from "./greeting";
import { CoreSheet, DecisionFirst } from "../core/picks";
import { useOptionalNotes } from "../data/NotesProvider";
import { DAY_PARTS, useDayOrder, type DayPart } from "./dayOrder";
import { imminentClash } from "./imminent";
import { onDayPanel, takeDayPanel } from "./dayPanels";
import { useWaiting } from "../shell/useWaiting";
import { reviewed, markReviewed } from "./reviewed";

/** A count inside a sentence is a word; the same count is the mark on the menu. */
const opened = { day: "" };
const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const clock = (s: string) => {
  const { time, ap } = fmtTime(s);
  return time + " " + ap;
};

export interface HomeDoors {
  full: () => void;
  visit: (key: string) => void;
  focus: () => void;
}

// THE DAY, AS HAiGEN'S FIRST MESSAGE (F1 A, signed by Dave 2026-12-20; in the build on his ruling of 2026-12-22: "conversation first, one
// screen. The app opens on one huge chat screen. That screen is the app."). What was the home page is the first thing HAiGEN says in the
// main conversation, in the picture's order: what needs him, his day (the TV guide, moved here exactly as it is), the briefing, and what
// happened while he was away. Every place it used to open from its own menu opens from the sidebar (shell/Sidebar.tsx).
export default function QuietHome({ doors, name, date, now, time, events, event, problem, needs, briefing, away, guide, first, note, parked }: {
  /** Trouble he swiped out of view that still needs him: it waits here, as a plain line. */
  parked?: ReactNode;
  /** The one thing to start with (his Today pick, "one next action"). */
  first?: { title: string; open: () => void } | null;
  /** Opens a pinned note. */
  note?: (id: string) => void;
  /** His day: the TV guide, unchanged. */
  guide?: ReactNode;
  needs?: (limit:number)=>ReactNode; briefing?:ReactNode; away?:ReactNode;
  doors: HomeDoors; name?: string | null; date: string; now: Date; time: string; events: EventItem[];
  event: (id: string) => void; problem?: ReactNode;
}) {
  const owner = useUserId();
  const chat = useChat();
  const tasks = useTasks();
  const store = owner ? storeFor(owner) : null;
  const enabled = chatToolsOn() && !!store;
  const [panel, setPanel] = useState<"tools" | "brief" | "arrange" | null>(null);
  // THE CHAT, NOT A DASHBOARD WITH A CHAT UNDER IT (Dave, 22 December 2026, 11:38 PM). HAiGEN's first message is a greeting, what needs him in
  // one sentence, and the moving day card he asked never to lose. Everything else the day holds is inside the same message, one tap away and
  // in his own order; the sidebar's Needs You opens it there. It stays open for the rest of the visit.
  const [whole, setWhole] = useState(opened.day === date);
  const open = (on: boolean) => { opened.day = on ? date : ""; setWhole(on); };
  useEffect(() => { const take = () => { const p = takeDayPanel(); if (p === "all") open(true); else if (p) setPanel(p); }; take(); return onDayPanel(take); }, []);
  const needing = useWaiting();
  const [history, setHistory] = useState<ChatMessage[] | null>(null);
  const [error, failed] = useState(false);
  const [all, expand] = useState(false);
  const [later, defer] = useState<string[]>([]);
  const [tick, refresh] = useReducer((n: number) => n + 1, 0);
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
  useEffect(() => {
    if (!enabled) return;
    store.sweep();
    const next = Math.min(...store.list().filter(p => p.state === "open").map(p => p.expiresAt));
    const id = setTimeout(() => { store.sweep(); refresh(); }, Math.max(50, Math.min(60000, next - Date.now() + 10)));
    return () => clearTimeout(id);
  }, [store, enabled, tick]);
  const waiting = enabled ? store.list().filter(p => p.state === "open" && p.expiresAt > Date.now() && store.allowed(p)) : [];
  const visible = waiting.filter(p => !later.includes(p.id)).slice(0,3);
  const decision = visible[0];
  const records = recordRows(history ?? []);
  // W1, "Until reviewed": a result stands here until he says he has seen it. Opening the page changes nothing.
  const [seen, setSeen] = useState(() => reviewed(owner ?? ""));
  const fresh = records.filter((r) => !seen.has(r.m.id));
  const shown = all ? records : fresh.slice(0, 3);
  const { order, up, reset } = useDayOrder();
  const clash = imminentClash(events, time);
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
  const openChat = () => doors.visit("chat");
  const close = () => setPanel(null);
  const line = waiting.length === 1 ? "One decision needs you. The rest of your day is already taking shape." :
    waiting.length ? "You have " + waiting.length + " decisions waiting." : needing ? (needing === 1 ? "One thing needs you." : (COUNT[needing] ?? "More than twelve") + " things need you.") : "Nothing needs you right now.";
  const status = error ? "Couldn’t load the conversation" : !history ? "Loading…" : "";
  const parts: Record<DayPart, ReactNode> = {
    needs: <section className="sect" id="needs-you"><h2>Needs You</h2>
      {clash && <button className="hg-line" onClick={() => event(clash.second.id)}><KindGlyph kind="event" /><span className="hg-line-words">{clash.second.data.title} Overlaps {clash.first.data.title}<span className="detail">Starts at {clock(clash.second.data.start)}</span></span></button>}
      {grantSoon && <button className="hg-line" onClick={() => setPanel("tools")}><KindGlyph kind="assistant" /><span className="hg-line-words">Free Inbox Changes End Soon<span className="detail">{new Date(grantEnds).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</span></span></button>}
      {visible.length ? visible.map((item,index) => <section className="sect" key={item.id}>
        <div className="secthead"><span className="micro">Decision</span><span className="detail">{index === 0 && waiting.length > 1 && waiting.length + " Waiting"}</span></div>
        <div className={index===0?"approval":"secondary-decision"}>{cardLines(item.content).map((s,i) => <div key={i} className={i === 0 ? "micro" : i === 1 ? "merchant" : "detail"}>{s}</div>)}
          <div className="note">Nothing changes until you approve in the conversation.</div>
          <div className="actions"><button className="action main" onClick={openChat}>Review</button>
            <button className="action" onClick={() => defer(ids => [...ids, item.id])}>Not now</button></div>
        </div>
      </section>) : waiting.length > 0 && <HomeDoor kind="decision" onClick={() => defer([])}>Show Waiting Decisions</HomeDoor>}
      {parked}
      {needs?.(3-visible.length)}
      </section>,
    day: guide && <section className="sect day-guide">
        <div className="secthead"><h2>Your Day</h2><button className="quietbtn" onClick={doors.full}>See full day</button></div>
        <div className="ruled">{guide}</div>
      </section>,
    brief: <section className="sect"><h2>The Briefing</h2>
      {pins.map((p) => <button key={p.id} className="hg-line" onClick={() => note?.(p.id)}><KindGlyph kind="note" /><span className="hg-line-words">{p.title}<span className="detail">Pinned</span></span></button>)}
      {next ? <button className="hg-line" onClick={() => event(upcoming[0]!.id)}><KindGlyph kind="event" /><span className="hg-line-words">{next.title}<span className="detail"><span className="core-fact">Coming Up at {clock(next.start)}</span>{leave && <span className="core-fact">Leave by {clock(leave)}</span>}</span></span></button>
        : <div className="hg-line"><KindGlyph kind="event" /><span className="hg-line-words">No More Events Today</span></div>}
      {briefing}
      </section>,
    away: <section className="sect" id="handled">
        <div className="secthead"><h2>While You Were Away</h2>{(records.length > shown.length || all) && <button className="quietbtn" onClick={() => expand(!all)}>{all ? "Show less" : "View all " + records.length}</button>}</div>
        {away}
        {!records.length && <div className={"detail" + (error || status ? "" : " away-none")}>{error ? <button onClick={() => void reload()}>Retry</button> : status || "HAiGEN has changed nothing yet."}</div>}
        {shown.map(({m,text,undo}) => <div key={m.id} className="away">
          <div><strong>{text}</strong><div className="sub">HAiGEN · {new Date(m.data.ts).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</div></div>
          {undo && <button onClick={() => void undoRecord(m,chat,tasks,() => live.current,reload)}>Undo</button>}
        </div>)}
        {fresh.length > 0 && <HomeDoor kind="insight" onClick={() => setSeen(markReviewed(owner ?? "", records.map((r) => r.m.id)))}>Mark These Reviewed</HomeDoor>}
      </section>,
  };
  return <div className="quietHome day-message">
    <div className="viewport">
      <div className="day-line"><span>{date}</span></div>
      <div className="day-who"><img src={tile} width={18} height={17} alt="" />HAiGEN</div>
      <div className="day-says"><h1>{greet}{name && <>, {name}</>}.</h1> {waiting.length || needing ? <button className="day-first" aria-expanded={whole} onClick={() => open(true)}>{line}</button> : <span>{line}</span>}{first && <> <span>Start with <button className="day-first" onClick={first.open}>{first.title}</button>.</span></>}</div>
      {whole && <button className="proof" onClick={() => setPanel("brief")}><span className="dot" />{navigator.onLine ? "Open your day briefing" : "Offline · Open your day briefing"}</button>}
      {!navigator.onLine && !whole && <div className="detail">Offline</div>}
      {problem}
      {order.map((k) => k === "day" ? <Fragment key={k}>{parts[k]}</Fragment> : <div key={k} className="day-rest" hidden={!whole}>{parts[k]}</div>)}
      <HomeDoor kind="insight" onClick={() => open(!whole)}>{whole ? "Show Less" : "Everything for Today"}</HomeDoor>
    </div>
    {panel === "brief" && <CoreSheet title="Your Briefing" onClose={close}>
      <DecisionFirst
        decision={decision ? <><div className="hg-brief-title">{cardLines(decision.content)[1] ?? cardLines(decision.content)[0]}</div>
          <div className="actions"><button className="btn btn-primary btn-sm" onClick={() => { close(); openChat(); }}>Review</button></div></> : null}
        changes={records.slice(0, 3).map(({ m, text }) => ({ key: m.id, text, when: new Date(m.data.ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) }))}
        more={<button className="hg-steps-toggle" onClick={() => { close(); doors.full(); }}>See Full Day</button>} />
    </CoreSheet>}
    {panel === "arrange" && <OptionsSheet title="Arrange This Page" onClose={close} rows={[
      ...order.map((k, i) => ({ key: k, icon: "full" as const, label: DAY_PARTS.find((p) => p.key === k)!.name, value: i ? "Move Up" : "First", ...(i ? { onClick: () => up(k) } : {}) })),
      { key: "reset", icon: "redo" as const, label: "Back to the Usual Order", onClick: reset },
    ]} />}
    {panel === "tools" && (enabled ? <ToolPanel store={store} close={close} agents={() => doors.visit("aihub")} history={()=>{
      close(); expand(true); document.getElementById("handled")?.scrollIntoView?.();
    }} /> : <OptionsSheet title="Permissions" onClose={close} rows={[
      {key:"off",icon:"off",label:"Chat tools are off for this build."},
      {key:"settings",icon:"ai",label:"Connected AIs",onClick:()=>doors.visit("aihub")},
    ]} />)}
  </div>;
}
