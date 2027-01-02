import type { AskNeed } from "../chat/askNeeds";
import { KindGlyph, type RowKind } from "../shared/anatomy";
import MailJobs from "../email/MailJobs";
import { useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { supabase } from "../auth/supabaseClient";
import { ackFlag, answerQuestion, questionSeen, roomState, settleFlag, type RoomState, type WorkQuestion, type RpcClient } from "../hub/hubClient";
import QuestionSheet from "../hub/QuestionSheet";
import { STATE_WORDS, flagLines, needsHim, type FlagLine } from "../hub/agentState";
import OptionsSheet from "../shared/OptionsSheet";
import { doorTrouble, roomDoors, type DoorTrouble } from "../hub/doors";
import { leaveMoments, momentsOf } from "../deliver/moments";
import { HAND_OFF, HANDED, handOff, wasHanded } from "../shared/handOff";
import { moveReceipts, reverseReceipt, SECTION_NAME } from "../email/sections";
import { setAsked, setListed } from "../shell/shelfCount";
import { useOptionalSession } from "../auth/AuthProvider";
import { currentStatus, enableWebPush, type WebPushStatus } from "../shared/webPush";
import { SAID_UNDO_MS, showToast } from "../shared/toast";
import { clearRaised, hearGone, intakeDigest, isGone, kindOfKey, raisedCalled, raisedHead, raisedLine, raisedNames, recordOfKey, settleRaised, stillThere, type RaisedFinding } from "../intake/ownerSide";
import { standingOf } from "../intake/standing";
import type { EventItem } from "../schedule/types";
import type { WaitingItem } from "../substrate/waiting/types";
import { nowHHMM } from "../tasks/rightNow";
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
import { fit, pressing, rankNeeds, type Need } from "./needsQueue";
import { laneOf } from "../deliver/lanes";
import { nextLikelyOpen, readOpens, usualGap } from "../deliver/opens";
import { handed, setHandover, type Handing } from "../deliver/handover";
import { dropNeedsNow, setNeedsNow, type NeedsNow } from "../deliver/queue";
import { urgencyFor } from "../tasks/grouping";
import { todayISO } from "../tasks/grouping";
import { shortDate } from "../shared/dateFormat";
import { titleCase } from "../shared/casing";
import { SPENT, WHEN_IT_RUNS_OUT, allowanceSpent, readAllowance, refusedAsSpent } from "../ai/allowance";
import { useSettingsDoors } from "../more/doors";
import { oweThing, owedThing, takeThing, useOwedThing } from "../push/pingOwed";
import { PING_WORDS } from "../push/pingTarget";
import { lineBy, showFound } from "../chat/foundLine";
import GymSwipeRow from "../gym/GymSwipeRow";
import { markHandled } from "../tasks/waitingHandled";
import { hearOpened, openReport } from "./digest";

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

/** A line of the queue, with what a tap on it does. */
type Line=Need&{open:()=>void;follow?:string;parts?:readonly string[];
  /** THE LINE'S ONE SAFE FINISH, AS A SWIPE RIGHT (Dave, 28 December 2026: "We should have swipe actions in Haigen. On all items that make sense.").
   *  Only his own task (Done) and a thing he is waiting on (Handled): each is the first button on the sheet the line's tap opens, and each has
   *  its Undo. Nothing that is an approval, an answer, a spend, a message or a delete is ever a swipe: those are a tap on their own card. */
  swipe?:{rail:string;menu:string;run:()=>void}};
const DAY_MS=86_400_000;

export function Needs({limit,tasks,everyTask,events,openEvent,open,finish,owner,hub,more,allTasks,waiting,today,openWaiting,addressesOf,above,onLead,clash,countOnly,also,onUnread,asks}:{limit:number;
  /** Tick one of the tasks listed here off, with the caller's own Undo: what a swipe right on its line does. Absent, a task line does not swipe. */
  finish?:(id:string)=>void;
  /** WHAT HE LEFT WAITING IN A CONVERSATION (Dave's order, 26 December 2026: "anything needing him parks in Needs You"): each card still open in any of
   *  his chats is one line here, the card itself and never a copy of it. Null: not read yet, so nothing is said about the count. */
  asks?:readonly AskNeed[]|null;tasks:TaskItem[];open:(id:string)=>void;owner:string;hub:()=>void;more:()=>void;
  /** The page that holds every task (All Tasks, 28 December 2026), at its Waiting group when asked. Absent, the rest of a list is on Full Day, as it was. */
  allTasks?:(at?:"waiting")=>void;
  /** EVERY ROW NAMES THE ACTUAL THING (Dave, 26 December 2026). What a flagged line is about is named from all he has: `everyTask` is every
   *  task and reminder (a reminder is never one of today's `tasks`, which is why seven rows once said "A Reminder"), `events` his calendar.
   *  Absent means not read, and then nothing is hidden on the strength of it. */
  everyTask?:readonly TaskItem[];events?:readonly EventItem[];openEvent?:(id:string)=>void;
  /** NEEDS YOU EARNS ITS SPACE (10/10 item 18). `above`: the things the page already drew a line for over this list (a clash), so what an
   *  assistant raised about the same thing is not said twice. `onLead`: the line that leads when it is a decision on a clock or trouble
   *  that must show, for the page's opening sentence. */
  above?:readonly string[];onLead?:(lead:{title:string;open:()=>void}|null)=>void;
  /** THE HANDOVER (deliver/handover.ts). The clash the page draws above this list, when there is one: it leads everything, and it has a
   *  clock time (the later event's start). Handed in because the page, not this list, knows the calendar. */
  clash?:{about:string;title:string;at:number}|null;
  /** ONE COUNT FROM EVERY WAY IN (item 19). `countOnly`: the list runs and draws nothing, behind the conversation, so the mark beside
   *  Needs You is the page's own number before he opens it. `also`: lines the page draws beside this list (trouble he set aside). */
  countOnly?:boolean;also?:number;
  /** NO FALSE ALL-CLEAR (item 21): told true when his assistants' state could not be read, so the page never says nothing needs him on
   *  the strength of a read that failed. */
  onUnread?:(unread:boolean)=>void;
  /** FOLLOW-UP THAT STOPS ITSELF (10/10 item 13). What he is waiting on, and the day; each open record gets at most one line here. */
  waiting?:WaitingService|null;today?:string;openWaiting?:(id:string)=>void;addressesOf?:(contactId:string)=>readonly string[]}) {
  const [follow,setFollow]=useState<{id:string;title:string;fact:{text:string;tone:"warn"|"red"};answered?:{at:string;from:string}}[]>([]);
  // Handled from the line, or its Undo: what he is waiting on is read again.
  const [handledAt,readWaiting]=useReducer((n:number)=>n+1,0);
  useEffect(()=>{
    if(!waiting || !today) return;
    let live=true;
    const read=()=>{ if(document.visibilityState==="hidden") return;
      void (async()=>{
        const list=await waiting.list();
        if(live) setWaits(list);
        const db=owner==="local" ? null : (supabase as unknown as RpcClient|null);
        const deps={...(db ? {token:()=>tokenOf(db)} : {}),...(addressesOf ? {addressesOf} : {})};
        const draw=async()=>{
          const prompts=await watchWaiting(db,list,today,deps);
          if(!live) return;
          setFollow(list.flatMap(w=>{ const p=prompts[w.id]; const fact=p ? promptFact(p) : null; return fact ? [{id:w.id,title:w.data.title,fact,late:p!.kind==="follow_up" && p!.overdue,...(p!.kind==="review" ? {answered:{at:p!.at,from:p!.from}} : {})}] : []; })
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
  },[waiting,today,owner,handledAt]);
  const [waits,setWaits]=useState<readonly WaitingItem[]|null>(null);
  const [questions,set]=useState<WorkQuestion[]>([]);
  const [state,setState]=useState<RoomState|null>(null);
  const [looking,look]=useState<FlagLine|null>(null);
  // A DOOR THAT CANNOT WAKE ITS ASSISTANT (0110). The server says which of its doors lacks a setting; no tap of his can set one, so the
  // line's fix is Hand It to the Team. A server that does not say (no 0110, or nothing reported) draws nothing.
  const [doorsOff,setDoorsOff]=useState<DoorTrouble[]>([]);
  const [doorOpen,setDoorOpen]=useState<DoorTrouble|null>(null);
  // THE INTAKE'S ONE LINE (Dave, 24 December 2026: "I don't see anybody going and looking at the schedule and then bringing it to my
  // attention, ever."). Everything his assistants raised is one line here, never one line each; a tap lists them.
  const [raisedAll,setRaised]=useState<RaisedFinding[]>([]);
  const [raisedOpen,setRaisedOpen]=useState(false);
  // Settled on its card in the conversation (chat/raised.ts), or cleared on another copy of this list: it is gone from this one now, not when the page opens again.
  const [,drawAgain]=useReducer((n:number)=>n+1,0);
  useEffect(()=>hearGone(drawAgain),[]);
  // His morning report, opened (today/MorningReport.tsx): the line that said it was waiting leaves now, as the server has already closed it (0114).
  useEffect(()=>hearOpened(()=>setState(s=>s && {...s,flags:s.flags.filter(f=>f.kind!=="digest_unread")})),[]);
  const [asking,ask]=useState<WorkQuestion|null>(null);
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const [unread,setUnread]=useState(false);
  useEffect(()=>{onUnread?.(unread);},[unread]);
  const client=supabase as unknown as RpcClient;
  // A phone that is not set to get pings is trouble of its own (Dave, 24 December 2026: "The ping system has to be flawless"; a failure shows
  // itself instead of going quiet). Said only where it can be mended with one tap: the installed app, alerts off, assistants connected.
  const session=useOptionalSession();
  const [phone,setPhone]=useState<WebPushStatus|null>(null);
  useEffect(()=>{ let live=true; void currentStatus({getToken:()=>undefined}).then(p=>{if(live) setPhone(p);},()=>{}); return ()=>{live=false;}; },[]);
  // A phone that blocks alerts is said too (10/10 item 21, "a closed app with notifications disabled makes no promise of delivery"): it
  // cannot be mended by the tap, so the tap says where it is mended. A Safari tab and a server with no key are not his phone's to fix.
  const blocked=phone==="denied";
  const quietPhone=(phone==="off" || blocked) && !!state && state.seats.length>0;
  // THE ALLOWANCE, SPENT (Dave's ruling, adopted 26 December 2026: "one Needs You line with three named doors"). Read from the server when the
  // list opens and when the app comes back into view; a refusal this session already met says it sooner. A balance nobody could read draws
  // nothing: the line is a fact or it is absent.
  const doors=useSettingsDoors();
  const [spent,setSpent]=useState(false);
  const [spentOpen,setSpentOpen]=useState(false);
  const token=session?.access_token;
  useEffect(()=>{
    let live=true;
    const read=()=>{ if(document.visibilityState==="hidden") return;
      void readAllowance(token).then(b=>{ if(live) setSpent(b ? allowanceSpent(b) : refusedAsSpent()); },()=>{}); };
    read();
    document.addEventListener("visibilitychange",read);
    return ()=>{live=false;document.removeEventListener("visibilitychange",read);};
  },[token]);
  const turnOn=()=>{
    if(blocked) { showToast({error:true,message:"Alerts Are Blocked · Allow Them in iPhone Settings"}); return; }
    // The permission dialog opens only from the tap itself, so the ask is the first thing the tap does.
    const asked=enableWebPush({getToken:()=>session?.access_token});
    void asked.then(r=>{
      if(r==="on") { setPhone("on"); showToast({message:"This Phone Gets Pings Now"}); }
      else if(r==="denied") { setPhone("denied"); showToast({error:true,message:"Alerts Are Blocked · Allow Them in iPhone Settings"}); }
      else if(r!=="dismissed") showToast({error:true,message:"Couldn't Turn On Alerts · Try Again"});
    });
  };
  // NO COUNT BEFORE IT HAS READ (found 26 December 2026, walking the page with nine flagged reminders and nothing else waiting). The page
  // draws this list in one place when something needs him and in another when nothing does. A copy that had just been put on the page
  // said "nothing" before its first read came back, the page moved it to the other place, the new copy said "nothing" again, and the two
  // took turns, asking the server about fifty times a second. A copy says nothing about the count until its own reads have answered.
  const [seen,setSeen]=useState(false);
  useEffect(()=>{
    if(!supabase || owner==="local") { setSeen(true); return; }
    let live=true;
    // The overview RPC would mark even the questions below the fold delivered.
    const db=supabase;
    async function load(){
      const {data}=await db.from("work_question").select("id,work_item_id,asked_by,decision_maker,question,alternatives,recommendation,delay_cost,deadline,fallback,blocked_work,status,answer_key")
        .eq("owner_id",owner).ilike("decision_maker","dave").in("status",["queued","delivered","seen"]).order("deadline",{nullsFirst:false}).order("created_at").limit(4);
      if(live && data) set(data.map(q=>({...q,overdue:!!q.deadline && Date.parse(q.deadline)<Date.now()})) as WorkQuestion[]);
    }
    // The one state (0084, 0085): what went wrong with a job and needs his eye. Read when the page opens and when it comes back into view.
    const looks=()=>{ if(document.visibilityState==="hidden") return Promise.resolve();
      const room=roomState(supabase as unknown as RpcClient).then(r=>{if(!live) return; if(r.ok) setState(r.value); setUnread(!r.ok);},()=>{if(live) setUnread(true);});
      // What his assistants raised from his own day at check-in (0093). A database without it answers an error and nothing is drawn.
      const digest=intakeDigest(supabase as unknown as RpcClient).then(r=>{if(live && r.ok) setRaised(r.value.raised);},()=>{});
      // Which doors the server says cannot work yet (0110). A server that tells no doors, or does not say, answers nothing and no line is drawn.
      const doors=roomDoors(supabase as unknown as RpcClient).then(d=>{if(live) setDoorsOff(doorTrouble(d));},()=>{});
      return Promise.all([room,digest,doors]);
    };
    // The allowance line above counts too, so its read (the same one, shared) is waited on with the rest.
    void Promise.all([load().catch(()=>{}),looks(),readAllowance(token).catch(()=>null)]).then(()=>{ if(live) setSeen(true); });
    const again=()=>{ void looks(); };
    document.addEventListener("visibilitychange",again);
    return ()=>{live=false;document.removeEventListener("visibilitychange",again);};
  },[owner]);
  async function answer(k:string,w:string) {
    if(!asking || busy) return;
    wait(true);
    try {
      const result=await answerQuestion(client,asking.id,k,w);
      if(!result.ok) {fail("Couldn’t save your answer · Check Assistants");return;}
      set(qs=>qs.filter(q=>q.id!==asking.id)); ask(null);
      settledHere("question:"+asking.id);
    } catch { fail("Couldn’t verify your answer · Check Assistants"); }
    finally { wait(false); }
  }
  async function settle(id:string,act:"happened"|"didNot"|"seen") {
    if(busy) return;
    wait(true);
    const r=await (act==="seen" ? ackFlag(client,id) : settleFlag(client,id,act==="happened"));
    wait(false);
    if(!r.ok) { fail("Couldn’t save that · Check Assistants"); return; }
    fail(""); look(null);
    setState(s=>s && {...s,flags:s.flags.filter(f=>f.id!==id)});
    settledHere("flag:"+id);
  }
  // Answered: what an assistant flagged about that very thing is answered with it, and does not come up as a line of its own where this one stood.
  function settledHere(key:string) { const rows=raisedAll.filter(r=>r.key===key); if(rows.length) void settleRaised(client,rows).catch(()=>{}); }
  // ONE QUEUE (item 18). Every line that could stand here is one shape, says what it is about and why now, and is ranked once: a
  // collision, then his decisions on a clock and trouble that must show, then what is late or due, then the rest.
  const looks=needsHim(flagLines(state));
  const due=tasks.filter(t=>!t.data.done && !t.data.bill);
  const day=today ?? todayISO(), now=Date.now();
  const dayStart=new Date(day+"T00:00:00").getTime(), dayEnd=dayStart+DAY_MS-1;
  const lines:Line[]=[];
  if(spent) lines.push({key:"allowance",about:"allowance",cls:"blocker",kind:"assistant",title:SPENT.title,why:SPENT.why,always:true,list:"allowance",open:()=>{fail("");setSpentOpen(true);}});
  if(quietPhone) lines.push({key:"phone",about:"phone",cls:"blocker",kind:"assistant",title:"This Phone Is Not Getting Pings",why:blocked ? "Alerts Are Blocked in iPhone Settings" : "Tap to Turn On Alerts",always:true,list:"phone",open:turnOn});
  for(const f of follow) lines.push({key:"follow:"+f.id,about:"waiting:"+f.id,cls:"consequence",kind:"mail",title:f.title,why:f.fact.text,tone:f.fact.tone,due:f.fact.tone==="red" ? dayStart : dayEnd,list:"follow",follow:f.id,open:()=>openWaiting?.(f.id),
    // Handled is the first button on the sheet this line opens; with their answer on the thread it keeps which message settled it, as that button does.
    ...(waiting && openWaiting ? {swipe:{rail:"Handled",menu:"Mark Handled",run:()=>{ setFollow(l=>l.filter(x=>x.id!==f.id)); void markHandled(waiting,f.id,{...(f.answered ? {by:{kind:"reply" as const,...f.answered}} : {}),after:readWaiting}).then(ok=>{ if(!ok) readWaiting(); }); }}} : {})});
  // An action nobody can check holds its job until he says which way it went; the watchdog stopping is trouble that must show.
  for(const d of doorsOff) lines.push({key:"door:"+d.key,about:"door:"+d.key,cls:"blocker",kind:"assistant",title:d.title,why:d.why,list:"look",open:()=>{fail("");setDoorOpen(d);}});
  for(const l of looks) lines.push({key:"flag:"+l.id,about:"flag:"+l.id,cls:l.act==="settle" ? "decision" : "blocker",kind:"assistant",title:l.lines[0],...(l.lines[1] ? {why:l.lines[1]} : {}),
    ...(l.act==="settle" ? {blocks:true} : {}),...(l.id==="watchdog" ? {always:true} : {}),list:"look",open:()=>{fail("");if(!(l.report && openReport())) look(l);}});
  for(const q of questions) { const at=q.deadline ? Date.parse(q.deadline) : NaN, held=(q.blocked_work?.length ?? 0)>0;
    const why=!Number.isNaN(at) ? (at<now ? "Answer Was Due " : "Answer by ")+shortDate(new Date(at).toLocaleDateString("en-CA")) : held ? "Work Is Waiting on It" : undefined;
    lines.push({key:"question:"+q.id,about:"question:"+q.id,cls:"decision",kind:"decision",title:q.question,...(why ? {why} : {}),...(!Number.isNaN(at) && at<now ? {tone:"red" as const} : {}),
      ...(!Number.isNaN(at) ? {due:at,clock:true} : {}),...(held ? {blocks:true} : {}),list:"question",open:()=>{fail("");ask(q);void questionSeen(client,q.id);}}); }
  for(const t of due) { const u=urgencyFor(t.data,day), late=u?.kind==="overdue" && t.data.due ? Math.round((dayStart-new Date(t.data.due+"T00:00:00").getTime())/DAY_MS) : 0;
    lines.push({key:"task:"+t.id,about:"task:"+t.id,cls:"consequence",kind:"task",title:titleCase(t.data.text),...(late>0 ? {why:`${late} Day${late===1?"":"s"} Late`,tone:"red" as const,due:dayStart-late*DAY_MS} : u?.kind==="today" ? {why:"Due Today",tone:"warn" as const,due:dayEnd} : {}),
      list:"task",open:()=>open(t.id),...(finish ? {swipe:{rail:"Done",menu:"Mark Done",run:()=>finish(t.id)}} : {})}); }
  // ONE LINE PER THING: what an assistant raised about something that already has its own line here, or just above, is that same thing.
  const said=new Set<string>([...(above ?? []),...lines.map(l=>l.about),...due.map(t=>"reminder:"+t.id)]);
  const titleOf=(key:string)=>{ const id=recordOfKey(key), kind=kindOfKey(key);
    // Two that run into each other are named by both of them.
    if(kind==="clash") { const two=key.slice(6).split("+").map(x=>events?.find(e=>e.id===x)?.data.title); return two.length===2 && two[0] && two[1] ? two[0]+" and "+two[1] : undefined; }
    if(!id) return undefined;
    if(kind==="task"||kind==="reminder") { const t=(everyTask ?? tasks).find(x=>x.id===id)?.data.text; return t ? titleCase(t) : undefined; }
    if(kind==="event") return events?.find(e=>e.id===id)?.data.title;
    return waits?.find(w=>w.id===id)?.data.title; };
  const known=(kind:string)=>kind==="task"||kind==="reminder" ? !!everyTask : kind==="event" ? !!events : !!waits;
  // WHAT HE HAS DONE SINCE IS NOT LISTED (27 December 2026): one he has ticked off, moved or let go by its day is over by his own records, the same rule the
  // conversation goes by (intake/standing.ts). A list that was not read hides nothing.
  const lists={tasks:everyTask,events,waiting:waits,today:day,now:nowHHMM(new Date(now)),at:now};
  const raised=raisedAll.filter(f=>!isGone(f) && !said.has(f.key) && stillThere(f,titleOf,known) && standingOf(f,lists)!=="over");
  if(raised.length) lines.push({key:"raised",about:"raised",cls:"blocker",kind:"assistant",title:raisedHead(raised.length),called:raisedCalled(raised),why:raisedNames(raised,titleOf),always:true,list:"raised",open:()=>{fail("");setRaisedOpen(true);}});
  for(const a of asks ?? []) lines.push({key:"ask:"+a.id,about:a.about,cls:"decision",kind:a.kind,title:a.title,...(a.why ? {parts:a.why} : {}),half:true,list:"ask",open:a.open});
  const {queue}=rankNeeds(lines,now);
  const byKey=new Map(lines.map(l=>[l.key,l]));
  const {shown,left}=fit(queue,limit);
  const listedTasks=queue.filter(n=>n.list==="task").length;
  // THE COUNTS ON ONE SCREEN AGREE (Dave, 26 December 2026: the page said "Eight things need you" over a line that said "Flagged 9 Things").
  // The one line for what his assistants flagged was counted as one thing. Each thing it holds is a thing that needs him.
  // The cards in his conversations are counted where every page can see them (shell/useWaiting.ts), so they are left out of this number.
  const asked=Math.max(0,queue.length-listedTasks-(asks?.length ?? 0))+(above?.length ?? 0)+(also ?? 0)+Math.max(0,raised.length-1);
  // It takes them out of his view and changes nothing of his, and it has its Undo like everything else he does.
  const clearThese=()=>{
    const back=clearRaised(client,raised,()=>fail("Couldn’t save that · Check Assistants"),SAID_UNDO_MS);
    setRaisedOpen(false);
    showToast({message:`Cleared ${raised.length} Thing${raised.length===1 ? "" : "s"}`,actionLabel:"Undo",onAction:()=>{ if(!back()) showToast({message:"That Undo Has Passed · A Change to One Brings It Back"}); }});
  };
  const openRaised=(f:RaisedFinding)=>{
    const id=recordOfKey(f.key), kind=kindOfKey(f.key);
    setRaisedOpen(false);
    if(id && (kind==="task"||kind==="reminder") && (everyTask ?? tasks).some(t=>t.id===id)) open(id); else if(id && kind==="event" && openEvent) openEvent(id);
    else if(id && kind==="waiting" && openWaiting) openWaiting(id); else if(kind==="question"||kind==="request"||kind==="flag") hub();
    // Two that run into each other: the later one opens, where its time is his to change.
    else if(kind==="clash" && openEvent) { const s=standingOf(f,lists), two=typeof s==="string" ? [] : [...(s.pair ?? [])].sort((x,y)=>x.data.start.localeCompare(y.data.start)); if(two[1]) openEvent(two[1].id); }
  };
  const ready=seen && asks!==null;
  useEffect(()=>{ if(ready) setAsked(asked); },[asked,ready]);
  // "WHAT NEEDS ME?" is answered in the conversation from this very list (deliver/queue.ts): its lines, in its order, with its count.
  const readOut=ready ? [...(clash ? [{title:clash.title}] : []),...queue.map(n=>{ const l=byKey.get(n.key)!, why=l.parts ?? (n.why ? [n.why] : []); return {title:n.title,about:n.about,...(why.length ? {why} : {})}; })] : null;
  const outKey=readOut ? JSON.stringify([asked,listedTasks,asks?.length ?? 0,unread,readOut]) : "";
  const told=useRef<NeedsNow|null>(null);
  useEffect(()=>{ if(!readOut) return; told.current={count:asked+listedTasks+(asks?.length ?? 0),lines:readOut,...(unread ? {unread:true as const} : {})}; setNeedsNow(told.current); },[outKey]);
  useEffect(()=>()=>dropNeedsNow(told.current),[]);
  useEffect(()=>{setListed(listedTasks);},[listedTasks]);
  useEffect(()=>()=>setListed(null),[]);
  // The line that leads, when it is more pressing than his next task: the page's opening sentence names it.
  const lead=queue[0] && pressing(queue[0],now) ? byKey.get(queue[0].key)! : null;
  const leadOpen=useRef<()=>void>(()=>{});
  leadOpen.current=lead?.open ?? (()=>{});
  useEffect(()=>{onLead?.(lead ? {title:lead.called ?? lead.title,open:()=>leadOpen.current()} : null);},[lead?.key,lead?.called ?? lead?.title]);
  // THE HANDOVER AND THE FOUR LANES (deliver/lanes.ts). The one thing that leads, in the page's own order: a clash, then the line that
  // presses, then his next task. It is left where the conversation can say it in one line, with its lane; everything else stays a line
  // here. A thing seen on this page has been handed over: the conversation does not say it again today.
  const top:Need|null=clash ? {key:"clash",about:clash.about,cls:"conflict",kind:"event",title:clash.title,due:clash.at,clock:true,list:"clash"} : lead ?? queue.find(n=>n.list==="task") ?? queue.find(n=>!n.half) ?? null;
  const lane=top ? laneOf(top,{now,nextOpen:nextLikelyOpen(owner,now),lead:true}) : "needs";
  // Its condition is the thing and its clock, never "2 Days Late": a day turning over is not news.
  const handing:Handing|null=top && ready && (lane==="handover"||lane==="interrupt") ? {about:top.about,sign:top.clock && top.due!==undefined ? String(top.due) : top.title,kind:top.kind,title:top.called ?? top.title,...(top.called ? {holds:true as const} : {}),...(top.why && !top.called?.includes(top.why) ? {why:top.why} : {}),lane} : null;
  const handKey=handing ? [handing.about,handing.sign,handing.title,handing.why,handing.lane].join("|") : "";
  useEffect(()=>{ setHandover(handing); if(handing && !countOnly) handed(owner,handing,day); },[handKey,countOnly,owner,day]);
  useEffect(()=>()=>setHandover(null),[]);
  // THE SAME LANE WITH THE APP SHUT (0112, deliver/moments.ts). Once this list has read everything, the moments at which a clock time would
  // interrupt him are left with the server: ids, times and a kind, never a word. The list replaces the last, so what is answered or moved is
  // taken off before it is sent. A server without 0112 is asked once and nothing here changes.
  const moments=ready ? momentsOf([...(clash ? [{about:clash.about,due:clash.at,clock:true,list:"clash"}] : []),...queue],now,usualGap(readOpens(owner))) : null;
  const momentsKey=moments ? moments.map(m=>m.kind+m.ref+m.due).join("|") : null;
  useEffect(()=>{ if(moments && supabase) void leaveMoments(client,owner,moments); },[momentsKey,owner]);
  // A TAPPED ALERT ABOUT TROUBLE OPENS THIS PAGE AT THAT LINE (27 December 2026, line 27 of his list; push/pingOwed.ts). The shell opened
  // Needs You; the flag the alert named is taken by the copy of this list that is drawn, never the one counting behind the conversation.
  // What needs a look is read once more first, because the page may be older than the alert. On the page, the line is gone to and
  // marked like a found message; in the queue but past what this page draws, its own sheet opens. Cleared since, or not his to settle
  // any more, is said in one line; a read that failed says so with Try Again. A tap settles nothing: Got It is still his own.
  const tapped=useOwedThing(), trouble=!countOnly && tapped?.kind==="trouble" ? tapped : null;
  const [found,setFound]=useState<string|null>(null);
  useEffect(()=>{
    if(!trouble || !supabase) return;
    let live=true;
    const missed=()=>{ takeThing(trouble); showToast({error:true,message:PING_WORDS.unread.trouble,actionLabel:PING_WORDS.again,onAction:()=>oweThing(trouble)}); };
    void roomState(client).then(r=>{
      if(!live || owedThing()!==trouble) return;
      if(!r.ok) { missed(); return; }
      takeThing(trouble);
      setState(r.value);
      if(needsHim(flagLines(r.value)).some(l=>l.id===trouble.id)) setFound(trouble.id); else showToast({message:PING_WORDS.gone.trouble});
    },()=>{ if(live && owedThing()===trouble) missed(); });
    return ()=>{live=false;};
  },[trouble]);
  useEffect(()=>{
    const l=found ? looks.find(x=>x.id===found) : undefined;
    if(!found || !l) return;
    setFound(null);
    const about="flag:"+found;
    if(shown.some(n=>n.key===about)) showFound(lineBy("data-about",about)); else { fail(""); look(l); }
  },[found,state]);
  if(countOnly) return null;
  return <>
    {shown.map(n=>{ const l=byKey.get(n.key)!; const sw=l.swipe; const at={...(l.follow ? {"data-follow":l.follow} : {}), ...(l.list==="look"||l.list==="question" ? {"data-about":l.about} : {})};
      const words=<span className="hg-line-words">{n.title}
      {l.parts ? <span className="detail">{l.parts.map((w,i)=><span className="core-fact" key={i}>{w}</span>)}</span> : n.why && <span className="detail">{n.tone ? <span className={"fact "+n.tone}>{n.why}</span> : n.why}</span>}</span>;
      // A SECOND WAY, NEVER THE ONLY ONE: the tap still opens the line's sheet, which leads with the same finish, and a hold lists both.
      return sw ? <GymSwipeRow key={n.key} name={n.title} complete={{label:sw.rail,run:sw.run}} menu={[{label:"Open",onPick:l.open},{label:sw.menu,onPick:sw.run}]}><button className="hg-line" {...at} onClick={l.open}><KindGlyph kind={n.kind} />{words}</button></GymSwipeRow>
        : <button className="hg-line" key={n.key} {...at} onClick={l.open}><KindGlyph kind={n.kind} />{words}</button>; })}
    {!!left.ask && <HomeDoor kind="decision" onClick={()=>byKey.get(queue.filter(n=>n.list==="ask" && !shown.includes(n))[0]!.key)?.open()} left={left.ask}>All Waiting in the Chat</HomeDoor>}
    {!!left.follow && <HomeDoor kind="mail" onClick={allTasks ? ()=>allTasks("waiting") : more} left={left.follow}>All You’re Waiting On</HomeDoor>}
    {!!left.look && <HomeDoor kind="assistant" onClick={hub} left={left.look}>{STATE_WORDS.all}</HomeDoor>}
    {!!left.question && <HomeDoor kind="decision" onClick={hub} left={left.question}>All Questions</HomeDoor>}
    {!!left.task && <HomeDoor kind="task" onClick={allTasks ? ()=>allTasks() : more} left={left.task}>All Tasks</HomeDoor>}
    {looking && <OptionsSheet title={looking.lines[0]} onClose={()=>look(null)} rows={[
      ...(looking.act==="settle" ? [{key:"yes",icon:"check" as const,label:STATE_WORDS.happened,onClick:()=>void settle(looking.id,"happened")},{key:"no",icon:"cancel" as const,label:STATE_WORDS.didNot,onClick:()=>void settle(looking.id,"didNot")}]
        : looking.act==="ack" ? [{key:"seen",icon:"check" as const,label:STATE_WORDS.gotIt,onClick:()=>void settle(looking.id,"seen")}] : []),
      {key:"hub",icon:"ai",label:STATE_WORDS.open,onClick:()=>{look(null);hub();}},
    ]} />}
    {doorOpen && <OptionsSheet title={doorOpen.title} onClose={()=>setDoorOpen(null)} rows={[
      {key:"hand",icon:"send" as const,label:wasHanded(doorOpen.says) ? HANDED : HAND_OFF,value:doorOpen.why,onClick:()=>{ const d=doorOpen; setDoorOpen(null); if(!wasHanded(d.says)) void handOff(d.says,"Needs You"); }},
      {key:"hub",icon:"ai",label:STATE_WORDS.open,onClick:()=>{setDoorOpen(null);hub();}},
    ]} />}
    {raisedOpen && raised.length>0 && <OptionsSheet title={raisedHead(raised.length)} onClose={()=>setRaisedOpen(false)} rows={[
      ...raised.map(f=>{ const l=raisedLine(f,titleOf,new Set(raised.map(r=>r.by)).size>1); const k=kindOfKey(f.key); return {key:f.key,icon:kindMark(k==="task"?"task":k==="reminder"?"reminder":k==="event"||k==="clash"?"event":k==="waiting"?"person":k==="question"||k==="request"?"decision":"assistant"),label:l.title,...(l.words ? {words:l.words} : {}),value:l.detail,onClick:()=>openRaised(f)}; }),
      {key:"clear",icon:"check" as const,label:"Clear These",onClick:clearThese},
    ]} />}
    {/* The two doors that are true today, then what does and does not happen. No door promises a reset date: nothing resets (ai/allowance.ts). */}
    {spentOpen && <OptionsSheet title={SPENT.title} onClose={()=>setSpentOpen(false)} rows={[
      {key:"more",icon:"add" as const,label:SPENT.more.label,value:SPENT.more.says,onClick:()=>{setSpentOpen(false);doors.onSubscription?.();}},
      {key:"own",icon:"link" as const,label:SPENT.own.label,value:SPENT.own.says,onClick:()=>{setSpentOpen(false);(doors.onAssistants ?? hub)();}},
      ...WHEN_IT_RUNS_OUT.map(l=>({key:l.label,icon:l.icon,label:l.label})),
    ]} />}
    {error && !asking && <div role="status">{error}</div>}
    {asking && <QuestionSheet question={asking} busy={busy} error={error} onAnswer={(k,w)=>void answer(k,w)} onCancel={()=>ask(null)} />}
  </>;
}

/** A way to the rest of a list: one more line of it, with the list's own icon (Alfred, 22 December 2026: "Home's 'All Tasks' line has no icon"). */
export function HomeDoor({kind,onClick,children,left}:{/** How many the list holds beyond what is drawn (N3). */ left?:number;kind:RowKind;onClick:()=>void;children:ReactNode}) {
  return <button className="hg-line hg-line-door" onClick={onClick}><KindGlyph kind={kind} /><span className="hg-line-words">{children}{!!left && <span className="detail">{left} More</span>}</span></button>;
}

export function Group({title,kind,rows,open,done}:{title:string;kind:RowKind;rows:BriefRow[];open?:(id:string)=>void;/** Finished work wears the green check before its icon, as on Full Day. */done?:boolean}) {
  if(!rows.length) return null;
  return <div className="hg-group"><div className="micro">{title}</div>
    {rows.map(r=><button key={r.id} className="hg-line" disabled={!open} onClick={()=>open?.(r.id)}>{done && <span className="task-check done" aria-hidden="true" />}<KindGlyph kind={kind} /><span className="hg-line-words">{kind==="task"||kind==="project"||kind==="goal" ? titleCase(r.title) : r.title}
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
    <Group title="Completed Today" kind="task" done open={open} rows={done.map(d=>({id:d.id,title:d.text,facts:d.next?[(d.count && d.count>1 ? d.count+" Times · ":"")+"Next "+d.next]:[]}))}/>
  </>;
}
