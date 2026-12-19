import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { useChat, useTasks, useUserId } from "../data/NotesProvider";
import { chatToolsOn, storeFor } from "../chat/tools/useChatTools";
import { cardLines } from "../chat/tools/proposals";
import { recordRows, undoRecord } from "../chat/record";
import type { ChatMessage } from "../chat/ChatService";
import ToolPanel from "../chat/ToolPanel";
import OptionsSheet from "../shared/OptionsSheet";
import { retireOperation } from "../shared/toast";
import { Search, MoreHorizontal } from "../shared/icons";
import tile from "../shared/haigen-tile.png";
import type { EventItem } from "../schedule/types";
import { fmtTime } from "../schedule/calendar";
import { leaveByOf } from "../schedule/leaveBy";
import { DESTINATIONS } from "../shell/destinations";
import { greetingFor } from "./greeting";
import { CoreSheet, DecisionFirst, EdgeLabel, EdgeMark } from "../core/picks";

const clock = (s: string) => {
  const { time, ap } = fmtTime(s);
  return time + " " + ap;
};

export interface HomeDoors {
  full: () => void;
  visit: (key: string) => void;
  focus: () => void;
}

export default function QuietHome({ doors, name, date, now, time, events, search, profile, event, problem }: {
  doors: HomeDoors; name?: string | null; date: string; now: Date; time: string; events: EventItem[];
  search?: () => void; profile?: () => void; event: (id: string) => void; problem?: ReactNode;
}) {
  const owner = useUserId();
  const chat = useChat();
  const tasks = useTasks();
  const store = owner ? storeFor(owner) : null;
  const enabled = chatToolsOn() && !!store;
  const [panel, setPanel] = useState<"menu" | "tools" | "brief" | null>(null);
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
      const rows = await chat.list();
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
  const decision = waiting.find(p => !later.includes(p.id));
  const records = recordRows(history ?? []);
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
    waiting.length ? "You have " + waiting.length + " decisions waiting." : "No decisions waiting.";
  const status = error ? "Couldn’t load the conversation" : !history ? "Loading…" : "";
  return <div className="quietHome">
    <div className="viewport">
      <header className="hdr"><div className="brand"><img src={tile} width={32} height={30} alt="" />HAiGEN</div>
        <div>{search && <button className="round" aria-label="Search" onClick={search}><Search size={17} /></button>}
        <button className="round" aria-label="Menu" onClick={() => setPanel("menu")}><MoreHorizontal size={18} /></button></div>
      </header>
      <section className="hero">
        <div className="micro">{date}</div>
        <h1>{greet}{name && <>,<br />{name}</>}.</h1>
        <p className="lead">{line}</p>
        <button className="proof" onClick={() => setPanel("brief")}><span className="dot" />{navigator.onLine ? "Open your day briefing" : "Offline · Open your day briefing"}</button>
      </section>
      {problem}
      <div className="context"><b>Coming up: </b>{next ? <button onClick={() => event(upcoming[0]!.id)}>{next.title} at {clock(next.start)}.{leave && " Leave by " + clock(leave) + "."}</button> : "No more scheduled events today."}</div>
      <button className="chat" aria-label="Open conversation" onClick={openChat}>
        {history?.length ? history.slice(-2).map(({ id, data }) =>
          <span key={id} className={"msg " + data.role}><span className={"who" + (data.role === "user" ? "" : " ai")}>{data.role === "user" ? "YOU" : "HAiGEN"}</span>
          <span className="words">{data.text}</span></span>) :
          <span className="msg"><span className="who ai">HAiGEN</span><span>{status || "What would you like to take care of?"}</span></span>}
      </button>
      {decision ? <section className="sect">
        <div className="secthead"><span className="micro">One decision</span><span className="detail">{waiting.length > 1 && waiting.length + " Waiting"}</span></div>
        <div className="approval">{cardLines(decision.content).map((s,i) => <div key={i} className={i === 0 ? "micro" : i === 1 ? "merchant" : "detail"}>{s}</div>)}
          <div className="note">Nothing changes until you approve in the conversation.</div>
          <div className="actions"><button className="action main" onClick={openChat}>Review</button>
            <button className="action" onClick={() => defer(ids => [...ids, decision.id])}>Not now</button></div>
        </div>
      </section> : waiting.length > 0 && <button className="quietbtn" onClick={() => defer([])}>Show Waiting Decisions</button>}
      <section className="sect">
        <div className="secthead"><h2>Today</h2><button className="quietbtn" onClick={doors.full}>See full day</button></div>
        <ul className="agenda hg-marked">{upcoming.slice(0,3).map(({id,data}) => <li key={id}><span className="time">{clock(data.start)}</span>
          <EdgeMark category={data.category} />
          <button onClick={() => event(id)}><EdgeLabel category={data.category} />{data.title}{data.location && <span className="hint">{data.location}</span>}</button></li>)}</ul>
        {!upcoming.length && <button className="quietbtn" onClick={() => doors.visit("schedule")}>Open Schedule</button>}
      </section>
      <section className="sect" id="handled">
        <div className="secthead"><h2>Already handled</h2>{records.length > 1 && <button className="quietbtn" onClick={() => expand(!all)}>{all ? "Show less" : "View all " + records.length}</button>}</div>
        {!records.length && <div className="detail">{error ? <button onClick={() => void reload()}>Retry</button> : status || "No actions recorded yet."}</div>}
        {records.slice(0, all ? undefined : 1).map(({m,text,undo}) => <div key={m.id} className="away">
          <div><strong>{text}</strong><div className="sub">HAiGEN · {new Date(m.data.ts).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</div></div>
          {undo && <button onClick={() => void undoRecord(m,chat,tasks,() => live.current,reload)}>Undo</button>}
        </div>)}
      </section>
      <div className="aispeek"><span>{enabled && records.length ? "Your AIs are working within your rules." : "You set the rules for your AIs."}</span>
        <button onClick={() => setPanel("tools")}>See permissions ↗</button></div>
    </div>
    {panel === "brief" && <CoreSheet title="Your Briefing" onClose={close}>
      <DecisionFirst
        decision={decision ? <><div className="hg-brief-title">{cardLines(decision.content)[1] ?? cardLines(decision.content)[0]}</div>
          <div className="actions"><button className="btn btn-primary btn-sm" onClick={() => { close(); openChat(); }}>Review</button></div></> : null}
        changes={records.slice(0, 3).map(({ m, text }) => ({ key: m.id, text, when: new Date(m.data.ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) }))}
        more={<button className="hg-steps-toggle" onClick={() => { close(); doors.full(); }}>See Full Day</button>} />
    </CoreSheet>}
    {panel === "menu" && <OptionsSheet title="Your space" onClose={close} rows={[
      {key:"day",label:"Full Day",onClick:()=>{close();doors.full();}},
      {key:"focus",label:"What should I do now",onClick:()=>{close();doors.focus();}},
      ...DESTINATIONS.filter(d=>d.key!=="today"&&!d.under).map(d=>({key:d.key,label:d.label,onClick:()=>doors.visit(d.key)})),
      {key:"profile",label:"Account",onClick:profile},
      {key:"more",label:"More",onClick:()=>doors.visit("more")},
    ]} />}
    {panel === "tools" && (enabled ? <ToolPanel store={store} close={close} agents={() => doors.visit("aihub")} history={()=>{
      close(); expand(true); document.getElementById("handled")?.scrollIntoView?.();
    }} /> : <OptionsSheet title="Permissions" onClose={close} rows={[
      {key:"off",label:"Chat tools are off for this build."},
      {key:"settings",label:"Connected AIs",onClick:()=>doors.visit("aihub")},
    ]} />)}
  </div>;
}
