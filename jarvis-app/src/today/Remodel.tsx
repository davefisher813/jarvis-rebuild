import MailJobs from "../email/MailJobs";
import { useEffect, useState } from "react";
import { supabase } from "../auth/supabaseClient";
import { answerQuestion, questionSeen, type WorkQuestion, type RpcClient } from "../hub/hubClient";
import QuestionSheet from "../hub/QuestionSheet";
import { moveReceipts, reverseReceipt, SECTION_NAME } from "../email/sections";
import { dayGap, isRealDate } from "../money/ledger/dates";
import { isPaid } from "../money/ledger/status";
import { mergedBills } from "../money/billView";
import type { TaskItem } from "../tasks/TasksService";
import type { BriefRow, DoneRow } from "./stackLife";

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

export function Needs({limit,tasks,open,owner,hub,more}:{limit:number;tasks:TaskItem[];open:(id:string)=>void;owner:string;hub:()=>void;more:()=>void}) {
  const [questions,set]=useState<WorkQuestion[]>([]);
  const [asking,ask]=useState<WorkQuestion|null>(null);
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const client=supabase as unknown as RpcClient;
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
    void load().catch(()=>{});
    return ()=>{live=false;};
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
  const due=tasks.filter(t=>!t.data.done && !t.data.bill);
  const room=Math.max(0,limit-questions.length);
  return <>
    {questions.slice(0,limit).map(q=><button className="hg-line" key={q.id} onClick={()=>{fail("");ask(q);void questionSeen(client,q.id);}}>{q.question}</button>)}
    {questions.length>limit && <button className="quietbtn" onClick={hub}>All Questions</button>}
    {due.slice(0,room).map(t=><button className="hg-line" key={t.id} onClick={()=>open(t.id)}>{t.data.text}</button>)}
    {due.length>room && <button className="quietbtn" onClick={more}>All Tasks</button>}
    {!due.length && !questions.length && limit===3 && <div className="detail">Nothing waiting.</div>}
    {asking && <QuestionSheet question={asking} busy={busy} error={error} onAnswer={(k,w)=>void answer(k,w)} onCancel={()=>ask(null)} />}
  </>;
}

export function Group({title,rows,open}:{title:string;rows:BriefRow[];open?:(id:string)=>void}) {
  if(!rows.length) return null;
  return <div className="hg-group"><div className="micro">{title}</div>
    {rows.map(r=><button key={r.id} className="hg-line" disabled={!open} onClick={()=>open?.(r.id)}>{r.title}
      {r.facts.map((f,i)=><span className="detail" key={i}>{f}</span>)}</button>)}</div>;
}

export function Away({owner,done,open}:{owner:string;done:DoneRow[];open:(id:string)=>void}) {
  const [mail,set]=useState(()=>moveReceipts(owner));
  const [error,fail]=useState(false);
  return <>
    <MailJobs owner={owner}/>
    {!!mail.length && <details className="hg-group"><summary>Mail · {mail.length} Moved</summary>
      {mail.map(m=><div className="hg-line" key={m.id}><span>{m.subject || m.from || "Message"} · {SECTION_NAME[m.key]}</span>
        <button className="quietbtn" onClick={()=>{fail(!reverseReceipt(owner,m));set(moveReceipts(owner));}}>Undo</button></div>)}</details>}
    {error && <div role="status">Move changed or expired · Check Email</div>}
    <Group title="Completed today" open={open} rows={done.map(d=>({id:d.id,title:d.text,facts:d.next?[(d.count && d.count>1 ? d.count+" Times · ":"")+"Next "+d.next]:[]}))}/>
  </>;
}
