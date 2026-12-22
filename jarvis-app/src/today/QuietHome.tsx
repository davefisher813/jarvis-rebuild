import { HomeDoor } from "./Remodel";
import { KindGlyph, kindMark } from "../shared/anatomy";
import { filledIcon } from "../shared/filledIcons";
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { useOptionalNotes, useChat, useTasks, useUserId } from "../data/NotesProvider";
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
import { menuDestinations } from "../shell/destinations";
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

/** The menu's icons (D5 B; Alfred's live check, 22 December 2026: "The main menu lines ... have no icons"): each place's own glyph, in the
 *  colour its things wear everywhere else. */
const MENU_HUE: Record<string, string> = { tasks: "red", life: "blue", schedule: "sky", brain: "purple", messages: "teal", money: "green" };
const menuMark = (key: string) => ({ hue: MENU_HUE[key] ?? "graphite", glyph: filledIcon(key) });

export default function QuietHome({ openNote, doors, name, date, now, time, events, search, event, problem, needs, briefing, away }: {
  openNote?: (id: string) => void;
  needs?: (limit:number)=>ReactNode; briefing?:ReactNode; away?:ReactNode;
  doors: HomeDoors; name?: string | null; date: string; now: Date; time: string; events: EventItem[];
  search?: () => void; profile?: () => void; event: (id: string) => void; problem?: ReactNode;
}) {
  const owner = useUserId();
  const chat = useChat();
  const tasks = useTasks();
  const store = owner ? storeFor(owner) : null;
  const enabled = chatToolsOn() && !!store;
  const [panel, setPanel] = useState<"menu" | "tools" | "brief" | null>(null);
  const notes = useOptionalNotes();
  const [pins,setPins] = useState<{id:string;title:string}[]>([]);
  useEffect(() => {
    let current = true;
    if (panel === "menu" && notes && openNote) {
      void notes.listNotes().then(items => {
        if (current) setPins(items.filter(item => item.data.pinned).slice(0,3)
          .map(item => ({id:item.id,title:String(item.data.title || "Pinned Note")})));
      }).catch(() => { if (current) setPins([]); });
    }
    return () => { current = false; };
  }, [notes, panel, openNote]);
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
  const visible = waiting.filter(p => !later.includes(p.id)).slice(0,3);
  const decision = visible[0];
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
      <section className="sect"><h2>Needs You</h2>
      {visible.length ? visible.map((item,index) => <section className="sect" key={item.id}>
        <div className="secthead"><span className="micro">Decision</span><span className="detail">{index === 0 && waiting.length > 1 && waiting.length + " Waiting"}</span></div>
        <div className={index===0?"approval":"secondary-decision"}>{cardLines(item.content).map((s,i) => <div key={i} className={i === 0 ? "micro" : i === 1 ? "merchant" : "detail"}>{s}</div>)}
          <div className="note">Nothing changes until you approve in the conversation.</div>
          <div className="actions"><button className="action main" onClick={openChat}>Review</button>
            <button className="action" onClick={() => defer(ids => [...ids, item.id])}>Not now</button></div>
        </div>
      </section>) : waiting.length > 0 && <HomeDoor kind="decision" onClick={() => defer([])}>Show Waiting Decisions</HomeDoor>}
      {needs?.(3-visible.length)}
      </section>
      <section className="sect system-brief"><h2>The Briefing</h2>
      {next ? <button className="hg-line" onClick={() => event(upcoming[0]!.id)}><KindGlyph kind="event" /><span className="hg-line-words">{next.title}<span className="detail"><span className="core-fact">Coming Up at {clock(next.start)}</span>{leave && <span className="core-fact">Leave by {clock(leave)}</span>}</span></span></button>
        : <div className="hg-line"><KindGlyph kind="event" /><span className="hg-line-words">No More Events Today</span></div>}
      {briefing}
      </section>
      <section className="sect">
        <div className="secthead"><h2>Today</h2><button className="quietbtn" onClick={doors.full}>See full day</button></div>
        <ul className="agenda hg-marked">{upcoming.slice(0,3).map(({id,data}) => <li key={id}><span className="time">{clock(data.start)}</span>
          <EdgeMark category={data.category} />
          <button onClick={() => event(id)}><EdgeLabel category={data.category} />{data.title}{data.location && <span className="hint">{data.location}</span>}</button></li>)}</ul>
        {!upcoming.length && <HomeDoor kind="event" onClick={() => doors.visit("schedule")}>Open Schedule</HomeDoor>}
      </section>
      <section className="sect" id="handled">
        <div className="secthead"><h2>While You Were Away</h2>{records.length > 1 && <button className="quietbtn" onClick={() => expand(!all)}>{all ? "Show less" : "View all " + records.length}</button>}</div>
        {away}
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
      // Tasks opens Full Day, the view "All Tasks" opens (Alfred, 22 December 2026: "Add a Tasks entry to the main menu").
      {key:"tasks",icon:menuMark("tasks"),label:"Tasks",onClick:()=>{close();doors.full();}},
      ...menuDestinations().map(d=>({key:d.key,icon:menuMark(d.key),label:d.label,onClick:()=>{close();doors.visit(d.key);}})),
      {key:"aihub",icon:"ai",label:"AI Hub",onClick:()=>{close();doors.visit("aihub");}},
      {key:"more",icon:"gear",label:"Settings",onClick:()=>{close();doors.visit("more");}},
      ...pins.map(p=>({key:"pin-"+p.id,icon:kindMark("note"),label:p.title,onClick:()=>{close();openNote?.(p.id);}})),
    ]} />}
    {panel === "tools" && (enabled ? <ToolPanel store={store} close={close} agents={() => doors.visit("aihub")} history={()=>{
      close(); expand(true); document.getElementById("handled")?.scrollIntoView?.();
    }} /> : <OptionsSheet title="Permissions" onClose={close} rows={[
      {key:"off",icon:"off",label:"Chat tools are off for this build."},
      {key:"settings",icon:"ai",label:"Connected AIs",onClick:()=>doors.visit("aihub")},
    ]} />)}
  </div>;
}
