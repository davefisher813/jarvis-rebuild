import { KindGlyph, type RowKind } from "../shared/anatomy";
import MailJobs from "../email/MailJobs";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "../auth/supabaseClient";
import { ackFlag, answerQuestion, questionSeen, roomState, settleFlag, type RoomState, type WorkQuestion, type RpcClient } from "../hub/hubClient";
import QuestionSheet from "../hub/QuestionSheet";
import { STATE_WORDS, flagLines, needsHim, type FlagLine } from "../hub/agentState";
import OptionsSheet from "../shared/OptionsSheet";
import { moveReceipts, reverseReceipt, SECTION_NAME } from "../email/sections";
import { setAsked } from "../shell/shelfCount";
import { useOptionalSession } from "../auth/AuthProvider";
import { currentStatus, enableWebPush, type WebPushStatus } from "../shared/webPush";
import { showToast } from "../shared/toast";
import { intakeDigest, intakeDismiss, kindOfKey, raisedHead, raisedLine, recordOfKey, type RaisedFinding } from "../intake/ownerSide";
import { kindMark } from "../shared/anatomy";
import { dayGap, isRealDate } from "../money/ledger/dates";
import { isPaid } from "../money/ledger/status";
import { mergedBills } from "../money/billView";
import type { TaskItem } from "../tasks/TasksService";
import type { BriefRow, DoneRow } from "./stackLife";
import type { WaitingService } from "../substrate/waiting/WaitingService";
import { recheckStale, watchWaiting } from "../email/followUpRead";
import { promptFact } from "../email/followUp";
import { tokenOf } from "./EmailToday";

/** How many follow-up lines Needs You draws before the rest go behind one door. */
const FOLLOW_CAP=3;

export function timing(ledger:Parameters<typeof mergedBills>[0], tasks:TaskItem[], today:string) {
  const due=mergedBills(ledger,tasks,today).filter(b=>{
    if (!b.due || !isRealDate(b.due) || (b.kind==="ledger" ? isPaid(b.bill.data) : b.task.data.done)) return false;
    const gap=dayGap(today,b.due);
    return gap>=0 && gap<7;
  });
  const first=due[0]?.due;
  if(!first) return;
  const date=first===today ? "Today" : new Date(first+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
  return {title:due.length+" Bill"+(due.length===1?"":"s")+" Due",sub:(due.length===1?"Due ":"Next ")+date};
}

export function Needs({limit,tasks,open,owner,hub,more,waiting,today,openWaiting,addressesOf}:{limit:number;tasks:TaskItem[];open:(id:string)=>void;owner:string;hub:()=>void;more:()=>void;
  /** FOLLOW-UP THAT STOPS ITSELF (10/10 item 13). What he is waiting on, and the day; each open record gets at most one line here. */
  waiting?:WaitingService|null;today?:string;openWaiting?:(id:string)=>void;addressesOf?:(contactId:string)=>readonly string[]}) {
  const [follow,setFollow]=useState<{id:string;title:string;fact:{text:string;tone:"warn"|"red"}}[]>([]);
  useEffect(()=>{
    if(!waiting || !today) return;
    let live=true;
    const read=()=>{ if(document.visibilityState==="hidden") return;
      void (async()=>{
        const list=await waiting.list();
        const db=owner==="local" ? null : (supabase as unknown as RpcClient|null);
        const deps={...(db ? {token:()=>tokenOf(db)} : {}),...(addressesOf ? {addressesOf} : {})};
        const draw=async()=>{
          const prompts=await watchWaiting(db,list,today,deps);
          if(!live) return;
          setFollow(list.flatMap(w=>{ const p=prompts[w.id]; const fact=p ? promptFact(p) : null; return fact ? [{id:w.id,title:w.data.title,fact,late:p!.kind==="follow_up" && p!.overdue}] : []; })
            .sort((x,y)=>Number(y.late)-Number(x.late)));
        };
        await draw();
        // A stale mailbox is really read, and the lines decided again. Until then they say they cannot verify.
        if(live && await recheckStale(db,list,today,deps)) await draw();
      })().catch(()=>{});
    };
    read();
    document.addEventListener("visibilitychange",read);
    return ()=>{live=false;document.removeEventListener("visibilitychange",read);};
  },[waiting,today,owner]);
  const [questions,set]=useState<WorkQuestion[]>([]);
  const [state,setState]=useState<RoomState|null>(null);
  const [looking,look]=useState<FlagLine|null>(null);
  // THE INTAKE'S ONE LINE (Dave, 24 December 2026: "I don't see anybody going and looking at the schedule and then bringing it to my
  // attention, ever."). Everything his assistants raised is one line here, never one line each; a tap lists them.
  const [raisedAll,setRaised]=useState<RaisedFinding[]>([]);
  const [raisedOpen,setRaisedOpen]=useState(false);
  const [asking,ask]=useState<WorkQuestion|null>(null);
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const client=supabase as unknown as RpcClient;
  // A phone that is not set to get pings is trouble of its own (Dave, 24 December 2026: "The ping system has to be flawless"; a failure shows
  // itself instead of going quiet). Said only where it can be mended with one tap: the installed app, alerts off, assistants connected.
  const session=useOptionalSession();
  const [phone,setPhone]=useState<WebPushStatus|null>(null);
  useEffect(()=>{ let live=true; void currentStatus({getToken:()=>undefined}).then(p=>{if(live) setPhone(p);},()=>{}); return ()=>{live=false;}; },[]);
  const quietPhone=phone==="off" && !!state && state.seats.length>0;
  const turnOn=()=>{
    // The permission dialog opens only from the tap itself, so the ask is the first thing the tap does.
    const asked=enableWebPush({getToken:()=>session?.access_token});
    void asked.then(r=>{
      if(r==="on") { setPhone("on"); showToast({message:"This Phone Gets Pings Now"}); }
      else if(r==="denied") { setPhone("denied"); showToast({error:true,message:"Alerts Are Blocked · Allow Them in iPhone Settings"}); }
      else if(r!=="dismissed") showToast({error:true,message:"Couldn't Turn On Alerts · Try Again"});
    });
  };
  useEffect(()=>{
    if(!supabase || owner==="local") return;
    let live=true;
    // The overview RPC would mark even the questions below the fold delivered.
    const db=supabase;
    async function load(){
      const {data}=await db.from("work_question").select("id,work_item_id,asked_by,decision_maker,question,alternatives,recommendation,delay_cost,deadline,fallback,blocked_work,status,answer_key")
        .eq("owner_id",owner).ilike("decision_maker","dave").in("status",["queued","delivered","seen"]).order("deadline",{nullsFirst:false}).order("created_at").limit(4);
      if(live && data) set(data.map(q=>({...q,overdue:!!q.deadline && Date.parse(q.deadline)<Date.now()})) as WorkQuestion[]);
    }
    // The one state (0084, 0085): what went wrong with a job and needs his eye. Read when the page opens and when it comes back into view.
    const looks=()=>{ if(document.visibilityState==="hidden") return;
      void roomState(supabase as unknown as RpcClient).then(r=>{if(live && r.ok) setState(r.value);},()=>{});
      // What his assistants raised from his own day at check-in (0093). A database without it answers an error and nothing is drawn.
      void intakeDigest(supabase as unknown as RpcClient).then(r=>{if(live && r.ok) setRaised(r.value.raised);},()=>{});
    };
    void load().catch(()=>{});
    looks();
    document.addEventListener("visibilitychange",looks);
    return ()=>{live=false;document.removeEventListener("visibilitychange",looks);};
  },[owner]);
  async function answer(k:string,w:string) {
    if(!asking || busy) return;
    wait(true);
    try {
      const result=await answerQuestion(client,asking.id,k,w);
      if(!result.ok) {fail("Couldn’t save your answer · Check AI Hub");return;}
      set(qs=>qs.filter(q=>q.id!==asking.id)); ask(null);
    } catch { fail("Couldn’t verify your answer · Check AI Hub"); }
    finally { wait(false); }
  }
  async function settle(id:string,act:"happened"|"didNot"|"seen") {
    if(busy) return;
    wait(true);
    const r=await (act==="seen" ? ackFlag(client,id) : settleFlag(client,id,act==="happened"));
    wait(false);
    if(!r.ok) { fail("Couldn’t save that · Check AI Hub"); return; }
    fail(""); look(null);
    setState(s=>s && {...s,flags:s.flags.filter(f=>f.id!==id)});
  }
  // ONE PROMPT PER THING (item 13): what an assistant flagged about a record that already has its own line above is that same thing, said twice.
  const prompted=new Set(follow.map(f=>f.id));
  const raised=raisedAll.filter(f=>!(kindOfKey(f.key)==="waiting" && prompted.has(recordOfKey(f.key) ?? "")));
  const looks=needsHim(flagLines(state));
  const due=tasks.filter(t=>!t.data.done && !t.data.bill);
  const room=Math.max(0,limit-questions.length-looks.length);
  const asked=questions.length+looks.length+(quietPhone?1:0)+(raised.length?1:0)+follow.length;
  const titleOf=(id:string)=>tasks.find(t=>t.id===id)?.data.text;
  const clearRaised=(gone:RaisedFinding[])=>{
    const keys=gone.map(g=>g.key);
    setRaised(rs=>rs.filter(r=>!keys.includes(r.key)));
    for(const g of gone) void intakeDismiss(client,g.key,g.rev).then(r=>{ if(!r.ok) fail("Couldn’t save that · Check AI Hub"); },()=>{});
  };
  const openRaised=(f:RaisedFinding)=>{
    const id=recordOfKey(f.key), kind=kindOfKey(f.key);
    setRaisedOpen(false);
    if(id && (kind==="task"||kind==="reminder") && tasks.some(t=>t.id===id)) open(id); else if(kind==="question"||kind==="request"||kind==="flag") hub();
  };
  useEffect(()=>{setAsked(asked);},[asked]);
  return <>
    {quietPhone && <button className="hg-line" onClick={turnOn}><KindGlyph kind="assistant" /><span className="hg-line-words">This Phone Is Not Getting Pings<span className="detail">Tap to Turn On Alerts</span></span></button>}
    {raised.length>0 && <button className="hg-line" onClick={()=>{fail("");setRaisedOpen(true);}}><KindGlyph kind="assistant" /><span className="hg-line-words">{raisedHead(raised.length)}<span className="detail">{[...new Set(raised.map(r=>r.by))].join(", ")}</span></span></button>}
    {follow.slice(0,FOLLOW_CAP).map(f=><button className="hg-line" key={f.id} data-follow={f.id} onClick={()=>openWaiting?.(f.id)}><KindGlyph kind="mail" /><span className="hg-line-words">{f.title}<span className="detail"><span className={"fact "+f.fact.tone}>{f.fact.text}</span></span></span></button>)}
    {follow.length>FOLLOW_CAP && <HomeDoor kind="mail" onClick={more} left={follow.length-FOLLOW_CAP}>All You’re Waiting On</HomeDoor>}
    {looks.slice(0,limit).map(l=><button className="hg-line" key={l.id} onClick={()=>{fail("");look(l);}}><KindGlyph kind="assistant" /><span className="hg-line-words">{l.lines[0]}{l.lines[1] && <span className="detail">{l.lines[1]}</span>}</span></button>)}
    {looks.length>limit && <HomeDoor kind="assistant" onClick={hub} left={looks.length-limit}>{STATE_WORDS.all}</HomeDoor>}
    {questions.slice(0,Math.max(0,limit-looks.length)).map(q=><button className="hg-line" key={q.id} onClick={()=>{fail("");ask(q);void questionSeen(client,q.id);}}><KindGlyph kind="decision" /><span className="hg-line-words">{q.question}</span></button>)}
    {questions.length>Math.max(0,limit-looks.length) && <HomeDoor kind="decision" onClick={hub} left={questions.length-Math.max(0,limit-looks.length)}>All Questions</HomeDoor>}
    {due.slice(0,room).map(t=><button className="hg-line" key={t.id} onClick={()=>open(t.id)}><KindGlyph kind="task" /><span className="hg-line-words">{t.data.text}</span></button>)}
    {due.length>room && <HomeDoor kind="task" onClick={more} left={due.length-room}>All Tasks</HomeDoor>}
    {looking && <OptionsSheet title={looking.lines[0]} onClose={()=>look(null)} rows={[
      ...(looking.act==="settle" ? [{key:"yes",icon:"check" as const,label:STATE_WORDS.happened,onClick:()=>void settle(looking.id,"happened")},{key:"no",icon:"cancel" as const,label:STATE_WORDS.didNot,onClick:()=>void settle(looking.id,"didNot")}]
        : looking.act==="ack" ? [{key:"seen",icon:"check" as const,label:STATE_WORDS.gotIt,onClick:()=>void settle(looking.id,"seen")}] : []),
      {key:"hub",icon:"ai",label:STATE_WORDS.open,onClick:()=>{look(null);hub();}},
    ]} />}
    {raisedOpen && raised.length>0 && <OptionsSheet title={raisedHead(raised.length)} onClose={()=>setRaisedOpen(false)} rows={[
      ...raised.map(f=>{ const l=raisedLine(f,titleOf); const k=kindOfKey(f.key); return {key:f.key,icon:kindMark(k==="task"?"task":k==="reminder"?"reminder":k==="event"||k==="clash"?"event":k==="waiting"?"person":k==="question"||k==="request"?"decision":"assistant"),label:l.title,value:f.by,onClick:()=>openRaised(f)}; }),
      {key:"clear",icon:"check" as const,label:"Clear These",onClick:()=>{clearRaised(raised);setRaisedOpen(false);}},
    ]} />}
    {error && !asking && <div role="status">{error}</div>}
    {asking && <QuestionSheet question={asking} busy={busy} error={error} onAnswer={(k,w)=>void answer(k,w)} onCancel={()=>ask(null)} />}
  </>;
}

/** A way to the rest of a list: one more line of it, with the list's own icon (Alfred, 22 December 2026: "Home's 'All Tasks' line has no icon"). */
export function HomeDoor({kind,onClick,children,left}:{/** How many the list holds beyond what is drawn (N3). */ left?:number;kind:RowKind;onClick:()=>void;children:ReactNode}) {
  return <button className="hg-line hg-line-door" onClick={onClick}><KindGlyph kind={kind} /><span className="hg-line-words">{children}{!!left && <span className="detail">{left} More</span>}</span></button>;
}

export function Group({title,kind,rows,open}:{title:string;kind:RowKind;rows:BriefRow[];open?:(id:string)=>void}) {
  if(!rows.length) return null;
  return <div className="hg-group"><div className="micro">{title}</div>
    {rows.map(r=><button key={r.id} className="hg-line" disabled={!open} onClick={()=>open?.(r.id)}><KindGlyph kind={kind} /><span className="hg-line-words">{r.title}
      {r.facts.map((f,i)=><span className="detail" key={i}>{f}</span>)}</span></button>)}</div>;
}

export function Away({owner,done,open}:{owner:string;done:DoneRow[];open:(id:string)=>void}) {
  const [mail,set]=useState(()=>moveReceipts(owner));
  const [error,fail]=useState(false);
  return <>
    <MailJobs owner={owner}/>
    {!!mail.length && <details className="hg-group"><summary>Mail · {mail.length} Moved</summary>
      {mail.map(m=><div className="hg-line" key={m.id}><KindGlyph kind="mail" /><span>{m.subject || m.from || "Message"} · {SECTION_NAME[m.key]}</span>
        <button className="quietbtn" onClick={()=>{fail(!reverseReceipt(owner,m));set(moveReceipts(owner));}}>Undo</button></div>)}</details>}
    {error && <div role="status">Move changed or expired · Check Email</div>}
    <Group title="Completed today" kind="task" open={open} rows={done.map(d=>({id:d.id,title:d.text,facts:d.next?[(d.count && d.count>1 ? d.count+" Times · ":"")+"Next "+d.next]:[]}))}/>
  </>;
}
