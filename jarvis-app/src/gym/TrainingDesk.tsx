import { KindGlyph } from "../shared/anatomy";
import { CoreSection, PageHero } from "../core/CorePage";
import GymLine from "./GymLine";
import { countOf } from "./homeWords";
import WorkoutMic from "./WorkoutMic";
import {spokenWorkout} from "./spokenWorkout";
import { useState,useEffect,useRef,type ReactNode } from "react";
import { useDictation,spokenInto } from "../shared/useDictation";
import BackPill from "../shared/BackPill";
import { monthDay } from "../money/bills";
import { todayISO } from "../tasks/grouping";
import { MUSCLE_GROUPS,MUSCLE_LABEL } from "./muscles";
import { COMPOUND_VERSION,JOINTS,JOINT_LABEL } from "./compound";
import { classify,definition,doneAt,FIELD,library,parsePlan,publicCopy,readPackage,ready,replacePlan,same,sentLine,shown,stopReceipt,unitWord,stamp,standing,trend,type Lift,type Plan,type Sent,type Session } from "./coaching";

type Book={source?:string;held?:Session[];plans:Plan[];logs:Session[];live?:Session;coaching?:boolean;draft?:Plan;copies:ReturnType<typeof publicCopy>[];count:number;undoBatch?:number;rest?:number;
  /** Prior plans, dated (fine:63). */ past?:Plan[];
  /** Lb or Kg for each client (fine:65). */ units?:Record<string,string>;
  /** What each client agreed to share with each coach, once (signup B, M089, fine:74). */ consent?:Record<string,{at:string;shares:boolean}>;
  /** A stall already answered with Repeat: the log it was answered on. */ answered?:Record<string,string>;
  /** Each signed session he handed over, by session: who for and when (fine:95). Kept on this phone. */ sent?:Record<string,Sent[]>};
const pair=(p:Plan)=>JSON.stringify([p.client,p.coach]);
/** fine:74, "Name coach and list each shared field". */
const SHARED=["Your Name and Your Coach's","The Plan, Its Date and Its Cues","Every Set, Its Weight and Reps","Who Logged Each Set","The Day and Time You Signed"];
const PRIVATE=["Workouts You Do Not Send","Your Own Notes and Programs","Your Saved Templates","Everything Else in HAiGEN"];
const sample=():Session=>{
  const plan={id:"sample",client:"You",coach:"Coach",date:todayISO(),lifts:parsePlan("Monday,Back Squat,3,8,100,lb,90,5"),lighter:false};
  return {id:"sample",plan,day:"Monday",signed:"You",time:new Date().toISOString(),actual:[8,8,7].map(reps=>({index:0,name:"Back Squat",load:100,reps,author:"You"}))};
};
const fresh=():Book=>({plans:[],logs:[],copies:[],count:2});
const id=()=>crypto.randomUUID();
const blank=():Plan=>({id:id(),coach:"",client:"",date:todayISO(),lifts:[],lighter:false});
const days=(p:Plan)=>Array.from(new Set(p.lifts.map(l=>l.day)));
const target=(x:Lift,want=x.unit)=>x.sets+" × "+x.low+(x.high!==x.low?"–"+x.high:"")+" · "+shown(x.load,x.unit,want);
function Strip({s,want}:{s:Session;want?:string}){
  const lines=s.plan.lifts.map((x,i)=>{
    const a=s.actual.filter(v=>v.index===i);
    return {x,a,i,diff:a.length!==x.sets||a.some(v=>v.name!==x.name||v.load!==x.load||v.reps<x.low||v.reps>x.high)};
  }).filter(r=>r.x.day===s.day);
  const changes=lines.filter(r=>r.diff);
  return <><a href={"#lift-"+s.id+"-"+(changes[0]?.i??lines[0]?.i)}>{changes.length} of {lines.length} Movements Differ</a>
    <div className="training-pair"><strong>Asked</strong><strong>Done</strong></div>
    {lines.map(({x,i,a})=><div className="training-pair" id={"lift-"+s.id+"-"+i} key={i}>
      <div>{x.name}<br/>{target(x,want)}</div>
      <div>{!a.length?"No sets logged":a.map((v,j)=><div key={j}>{v.name} · {shown(v.load,x.unit,want??x.unit)} × {v.reps} · {v.author}</div>)}</div>
    </div>)}</>;
}
function InputVoice({text,change,children}:{text:string;change:(s:string)=>void;children?:ReactNode}){
  const base=useRef<string|null>(null);
  const mic=useDictation({onText:(words,end)=>change(spokenInto(base,text,words,end))});
  return <><textarea className="input" rows={3} aria-label="Training entry" value={text} onChange={e=>{base.current=null;change(e.target.value)}}/>
    <div className="training-acts">{mic.supported&&<button className="chip" disabled={mic.status==="transcribing"} onClick={()=>mic.status==="listening"?mic.stop():mic.start()}>{mic.status==="listening"?"Stop Listening":"Speak"}</button>}
    {children}</div>
    {mic.error&&<p role="alert">{mic.error}</p>}</>;
}
function Entry({x,save,until,skip,heard,busy}:{heard:{words:string}|null;busy:boolean;x:Lift;save:(name:string,load:number,reps:number)=>void;until:number;skip:()=>void}){
  const [name,setName]=useState(x.name),[load,setLoad]=useState(String(x.load)),[reps,setReps]=useState(String(x.low)),[said,say]=useState("");
  const [now,tick]=useState(Date.now);
  const left=Math.max(0,Math.ceil((until-now)/1000));
  useEffect(()=>{if(!left)return;const t=setTimeout(()=>tick(Date.now()),500);return ()=>clearTimeout(t)},[left,now]);
  function nudge(label:string,value:string,set:(s:string)=>void,by:number){
    return <label>{label}<span className="training-step">
      <button aria-label={"Decrease "+label} className="chip" onClick={()=>set(String(Math.max(0,+(+value-by).toFixed(3))))}>−</button>
      <input aria-label={label} className="input" inputMode="decimal" value={value} onChange={e=>set(e.target.value)}/>
      <button aria-label={"Increase "+label} className="chip" onClick={()=>set(String(+(+value+by).toFixed(3)))}>+</button>
    </span></label>;
  }
  useEffect(()=>{
    if(!heard)return;
    const row=spokenWorkout(heard.words,[{name,unit:x.unit}],0)?.[0];
    if(!row){say("What weight in "+x.unit+" and how many reps?");return}
    setLoad(String(row.load));
    setReps(String(row.reps));
    say("");
  },[heard,x.unit]);
  return <>
    {left>0&&<div>Rest · {left}s <button className="chip" onClick={skip}>Skip Rest</button><progress max={x.rest} value={left}/></div>}
    <details><summary>Substitute · {name}</summary>
      {x.swaps.split("|").filter(Boolean).slice(0,3).map(n=><button key={n} className="chip" onClick={()=>setName(n)}>{n}</button>)}
      <input className="input" aria-label="Actual lift" value={name} onChange={e=>setName(e.target.value)}/></details>
    {said&&<p role="status">{said}</p>}
    {said&&<button className="chip" onClick={()=>say("")}>Edit Instead</button>}
    <div className="training-pair">{nudge(x.unit,load,setLoad,x.step)}{nudge("Reps",reps,setReps,1)}</div>
    <button className="btn btn-primary" disabled={busy||!!said||!name.trim()||!load.trim()||!(+load>=0&&+load<=5000)||!Number.isInteger(+reps)||+reps<1||+reps>999}
      onClick={()=>save(name.trim(),+load,+reps)}>Log Set</button></>;
}

export default function TrainingDesk({owner,back}:{owner:string;back:()=>void}){
  const key="haigen.training.v1."+owner;
  const [stored]=useState(()=>{try{return localStorage.getItem(key)}catch{return undefined}});
  const [book,set]=useState<Book>(()=>{try{return JSON.parse(stored??"null")??fresh()}catch{return fresh()}});
  const lastWrite=useRef(stored);
  const [error,warn]=useState(""),[page,go]=useState<"coach"|"client"|"edit"|"preview"|"session"|"sign"|"consent">("coach");
  const [source,write]=useState<string>(book.source??""),[incoming,receive]=useState<ReturnType<typeof readPackage>>(),[which,pick]=useState(0);
  const [floor,setFloor]=useState(!!book.coaching),[offer,ask]=useState<{plan:Plan;session?:Session}>();
  const [selected,select]=useState(""),[day,setDay]=useState("");
  const [transcript,describe]=useState("");
  const [note,tell]=useState("");
  const picker=useRef<HTMLInputElement>(null);
  function update(patch:Partial<Book>){
    const next={...book,...patch};
    try{
      if(lastWrite.current===undefined||lastWrite.current!==localStorage.getItem(key)){
        warn("Training changed in another window · Reopen before editing");return false;
      }
      const raw=JSON.stringify(next);
      localStorage.setItem(key,raw);lastWrite.current=raw;warn("");set(next);return true
    }
    catch{warn("Could not save on this device · Free space and try again.");return false}
  }
  const plans=[...book.plans].sort((a,b)=>a.client.localeCompare(b.client));
  const draft=book.draft, live=book.live;
  const first=plans.filter(t=>t.date>=todayISO()).sort((a,b)=>a.date.localeCompare(b.date))[0];
  const p=plans.find(v=>v.id===selected)??(page==="coach"?first:undefined)??plans[0];
  const logs=book.logs.filter(l=>{const plan=live&&(page==="session"||page==="sign")?live.plan:p;return plan&&same(l.plan,plan)}).sort((a,b)=>b.time.localeCompare(a.time));
  const next=p&&(days(p).find(d=>!logs.some(l=>l.plan.id===p.id&&l.day===d))??days(p)[0]);
  const current=p&&(days(p).includes(day)?day:next);
  const coach=page==="coach";
  const want=(client?:string)=>(client&&book.units?.[client])||"lb";
  const activeDay=p?.lifts.filter(x=>x.day===current)??[];
  function edit(patch:Partial<Plan>){if(draft)update({draft:{...draft,...patch}})}
  function start(agreed?:{shares:boolean}){
    if(!p||!current||live)return;
    if(!coach&&!agreed&&!book.consent?.[pair(p)]){go("consent");return}
    if(update({...(agreed?{consent:{...book.consent,[pair(p)]:{at:new Date().toISOString(),shares:agreed.shares}}}:{}),coaching:coach,undoBatch:1,live:{plan:p,id:id(),actual:[],day:current,time:"",signed:""},rest:0})){
      setFloor(coach);pick(p.lifts.findIndex(x=>x.day===current));hear(null);go("session");
    }
  }
  // AMEND A SIGNED LOG (M088, fine:70): the original is never edited. A copy opens, and signing it saves a new version beside the original.
  function amend(s:Session){
    if(live){warn("Finish your active session first.");return}
    if(update({coaching:false,undoBatch:1,rest:0,live:{...s,id:id(),signed:"",time:"",amends:s.id,done:doneAt(s)}})){
      setFloor(false);pick(s.plan.lifts.findIndex(x=>x.day===s.day));hear(null);go("session");
    }
  }
  function share(s:Session){
    if(book.consent?.[pair(s.plan)]?.shares===false){select(p?.id??"");go("consent");return}
    ask({plan:s.plan,session:s});
  }
  function accept(){
    if(!incoming)return;
    const {plan,session}=incoming;
    if(session&&!session.signed&&live){warn("Finish your active session first.");return}
    if(session?.signed&&!plans.some(v=>same(v,plan))){warn("This log does not match a client on this device");return}
    if(session?.signed&&book.logs.some(l=>l.id===session.id)){warn("Already in history.");return}
    const changes:Partial<Book>=session?.signed?{logs:[session,...book.logs],held:book.held?.filter(h=>h.id!==session.id)}:session?{live:session,coaching:false,rest:0}:replacePlan(plans,book.past,plan,new Date().toISOString());
    if(!update(changes))return;
    receive(undefined);select(plan.id);setDay("");setFloor(session?false:!!book.coaching);
    if(session&&!session.signed){pick(plan.lifts.findIndex(x=>x.day===session.day));go("sign")}
    else go(session?"coach":"client");
  }
  async function send(){
    if(!offer)return;
    const file=new File([JSON.stringify({version:definition,...offer})],"HAiGEN-training.json",{type:"application/json"});
    try{
      let how:Sent["how"]="file";
      if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});how="shared";tell("Handed to your share sheet · Delivery isn’t verified.")}
      else{const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);tell("File prepared · Send it only to the named recipient.")}
      ask(undefined);
      // WHO HOLDS THIS RECORD (fine:95). A signed session of his own that left for his coach is written down where it left from: who the
      // file was made for, when, and how. Only after the share sheet took it or the file was made; a share he backed out of throws above.
      const signed=offer.session?.signed?offer.session:undefined;
      if(signed&&!book.coaching)update({sent:{...book.sent,[signed.id]:[...(book.sent?.[signed.id]??[]),{to:offer.plan.coach,at:new Date().toISOString(),how}]}});
      if(offer.session&&!offer.session.signed&&book.coaching&&live?.id===offer.session.id){
        if(update({held:[offer.session,...(book.held??[]).filter(h=>h.id!==offer.session?.id)],live:undefined,rest:0,coaching:false}))go("coach");
      }
    }catch{warn("Sharing didn’t finish · Check before trying again.")}
  }
  const old=draft&&plans.find(t=>same(t,draft));
  const rowId=(x:Lift)=>x.day+" / "+x.name;
  const summary=draft?.lifts.map(x=>{
    const y=old?.lifts.find(v=>rowId(v)===rowId(x));
    return !y?"Added":JSON.stringify(x)!==JSON.stringify(y)?"Changed":"Kept";
  });
  const removed=draft&&old?old.lifts.filter(v=>!draft.lifts.some(x=>rowId(v)===rowId(x))):[];
  const kept=standing(logs).sort((a,b)=>doneAt(b).localeCompare(doneAt(a)));
  const last=kept.filter(l=>l.actual.length).slice(0,2);
  const recent=last[0]?.actual.at(-1);
  const history=(name:string,unit:string,reps?:number)=>kept.flatMap(l=>l.actual.filter(a=>a.name===name&&l.plan.lifts[a.index]?.unit===unit&&(reps===undefined||reps===a.reps)).map(a=>({l,a})));
  const unit=recent&&last[0]!.plan.lifts[recent.index]!.unit;
  const points=recent&&unit?history(recent.name,unit,recent.reps):[];
  const volume=new Map<string,number>();
  for(const x of p?.lifts??[]) if(x.muscle)volume.set(x.muscle,(volume.get(x.muscle)??0)+x.sets);
  const [heard,hear]=useState<{words:string}|null>(null);
  const [busy,hold]=useState(false);
  const active=live?.plan.lifts[which];
  const logged=live?.actual.filter(v=>v.index===which).length??0;
  /** What this client is waiting on, the most pressing one only (queue A: "Flag a required decision once"). */
  function decision(t:Plan):string{
    if(book.held?.some(h=>same(h.plan,t)))return "Awaiting Signature";
    const open=t.lifts.map((_,i)=>calls(t,i)).filter(c=>c.open);
    if(open.some(c=>c.t.stall))return "Two Below Target";
    if(open.length)return "Ready for a Step";
    return lighterDue(t)?"Lighter Week to Confirm":"";
  }
  function calls(t:Plan,i:number){
    const r=trend(book.logs.filter(l=>same(l.plan,t)),t,i,t.lifts[i]!.steps??book.count);
    return {t:r,open:(r.step||r.stall)&&book.answered?.[t.id+":"+i]!==r.rows[0]?.l.id};
  }
  function lighterDue(t:Plan){
    const five=standing(book.logs.filter(l=>same(l.plan,t))).sort((a,b)=>doneAt(b).localeCompare(doneAt(a))).filter(l=>l.actual.length).slice(0,5);
    return !t.lighter&&five.length===5&&five.every(l=>!l.plan.lighter);
  }
  const roster=(t:Plan)=><button className="hg-line" key={t.id} onClick={()=>{select(t.id);setDay("")}}><KindGlyph kind="gym" /><span className="training-who">{t.client} · {monthDay(t.date)} · {new Set(book.logs.filter(l=>l.plan.id===t.id).map(l=>l.day)).size}/{days(t).length} Days</span></button>;
  const front=coach||page==="client";
  // One sentence, as every page opens (D3 A).
  const lead=!p
    ?coach?"No plans yet, so build a week for someone you coach, or open one a coach sent you.":"No plan yet, so open the one your coach sent you."
    :!coach?"The plan from "+p.coach+", starting "+monthDay(p.date)+", and nothing is sent until you share it."
    :plans.length===1?"One plan, for "+p.client+", starting "+monthDay(p.date)+"."
    :countOf(plans.length,"plan")+(first?", and "+first.client+" starts next on "+monthDay(first.date):"")+".";
  const askedOf=(l:Session,index:number)=>l.plan.lifts[index]!.load;
  return <div className="screen ruled health-ruled wo-screen gym-page training-desk">
    {live&&page==="session"&&active&&<WorkoutMic key={live.id+":"+which} index={which}
      lifts={live.plan.lifts.map(x=>({name:x.name,unit:x.unit,skipped:x.day!==live.day}))}
      onBusy={hold} single={words=>hear({words})}
      save={rows=>{
        const added=rows.flatMap(({sets,index,name,load,reps})=>Array.from({length:sets},()=>({index,name,load,reps,author:floor?live.plan.coach:live.plan.client})));
        return update({undoBatch:added.length,live:{...live,actual:[...live.actual,...added]},rest:Date.now()+live.plan.lifts[added.at(-1)!.index]!.rest*1000});
      }}/> }
    <div className="nav-bar"><BackPill label={coach||page==="client"?"Training":"Overview"} onClick={()=>{if(coach||page==="client")back();else go(page==="edit"||page==="preview"||floor?"coach":"client")}}/></div>
    {/* ONE FRONT, WHICHEVER SIDE (drawing A, 30 December 2026): the page's name, one sentence of where things stand, one filled button, and
        the rest as lines under More. It was two chips and a button with nothing to say what any of them did. */}
    {front&&<PageHero className="hero-under-bar" title={coach?"Coach and Client":"My Training"} lead={lead}/>}
    <div className="pad-x">
    {!front&&<h1 className="core-title">{page==="edit"?"Build a Week":page==="preview"?"Review Week":page==="sign"?"Asked & Done":page==="consent"?"What Your Coach Sees":live?.day}</h1>}
    {error&&<p role="alert">{error}</p>}{note&&<p role="status">{note}</p>}
    {offer&&<section><h2 className="core-h2">Share with {offer.session?.signed?offer.plan.coach:offer.plan.client}?</h2>
      {offer.session?<Strip s={offer.session}/>:offer.plan.lifts.map((l,i)=><p key={i}>{l.day} · {l.name} · {target(l)}</p>)}
      <p>The file includes names, the dated plan and cues{offer.session?", these sets, authors and signature status":""}. Choose only this person in the share sheet.</p>
      <button className="btn btn-secondary" onClick={()=>void send()}>Approve and Share</button><button className="chip" onClick={()=>ask(undefined)}>Cancel</button>
    </section>}
    {front&&<>
      {incoming&&<section><h2 className="core-h2">{incoming.plan.coach} → {incoming.plan.client}</h2>
        <p>{monthDay(incoming.plan.date)} · Check the sender. Files are self-reported.</p>
        {incoming.session?<Strip s={incoming.session}/>:incoming.plan.lifts.map((l,i)=><p key={i}>{l.day} · {l.name} · {target(l)}</p>)}
        <button className="btn btn-secondary" onClick={accept}>Keep on This Device</button><button className="chip" onClick={()=>receive(undefined)}>Decline</button></section>}
      {live&&<button className="btn btn-primary btn-block" onClick={()=>{setFloor(!!book.coaching);pick(live.plan.lifts.findIndex(x=>x.day===live.day));hear(null);go("session")}}>Resume {live.day} · {live.plan.client}</button>}
      {coach&&
        <button className={"btn btn-block "+(live?"btn-secondary":"btn-primary")} onClick={()=>{if(draft||update({draft:blank()}))go("edit")}}>{draft?"Resume Draft":"New Plan"}</button>}
    </>}
    </div>
    {coach&&plans.length>0&&<CoreSection title="Clients">
      {[...(first?[first]:[]),...plans.filter(t=>t!==first)].map(t=>{
        const flag=decision(t),done=new Set(book.logs.filter(l=>l.plan.id===t.id).map(l=>l.day)).size;
        return <GymLine key={t.id} icon="account" title={t.client} on={t===p} current={t===p} onOpen={()=>{select(t.id);setDay("");requestAnimationFrame(()=>document.getElementById("desk-client")?.scrollIntoView?.({block:"center"}))}}
          facts={[t===first&&"Next","Starts "+monthDay(t.date),done+" of "+days(t).length+" "+(days(t).length===1?"Day":"Days"),flag&&<strong className="training-flag">{flag}</strong>]}/>;
      })}
    </CoreSection>}
    {front&&<CoreSection title="More">
      <GymLine icon="file" title="Open a Training File" facts={[coach?"A Plan or Results Someone Sent You":"The Plan Your Coach Sent You"]} onOpen={()=>picker.current?.click()}/>
      {coach?<GymLine icon="everyone" title="See It as a Client" facts={["Your Own Training, as Your Coach Sees It"]} onOpen={()=>go("client")}/>
        :<GymLine icon="everyone" title="See It as a Coach" facts={["The Plans You Write for Others"]} onOpen={()=>go("coach")}/>}
      <input ref={picker} hidden type="file" accept=".json" aria-label="Training File" onChange={async e=>{
        const f=e.target.files?.[0];e.target.value="";if(!f)return;
        try{receive(readPackage(await f.text()));warn("");document.querySelector(".training-desk")?.scrollIntoView?.()}catch{warn("Choose a valid HAiGEN training file.")}
      }}/>
    </CoreSection>}
    <div className="pad-x">
    {front&&<>
      {!coach&&<details open={!p}><summary>What a Coach Sees</summary>
        <section>Example · Squat<br/>Asked 3 × 8 · Done 2 × 8</section>
        Only files you choose to send include the plan, actual sets, names and signed date. Private notes and other sessions stay here. You can train without sharing.
        {plans.map(roster)}</details>}
      {/* REVOCATION (10/10 item 24, Astra: "Revocation stops new access"). The answer given once at the first session can be taken back
          here. It stops the next send, which is the only door a session leaves by; a file already sent is a copy the coach holds, and
          the line says so rather than promise to pull it back. */}
      {!coach&&p&&book.consent?.[pair(p)]&&(book.consent[pair(p)]!.shares
        ?<section>Sharing With {p.coach} · Since {stamp(book.consent[pair(p)]!.at)}
          <button className="btn btn-secondary" onClick={()=>{if(update({consent:{...book.consent,[pair(p)]:{at:new Date().toISOString(),shares:false}}}))tell("Sharing Stopped · Sessions Already Sent Stay With "+p.coach)}}>Stop Sharing With {p.coach}</button></section>
        :<section>Not Sharing With {p.coach} · Since {stamp(book.consent[pair(p)]!.at)}
          {/* THE RECEIPT (fine:75, "Revoke future access and show receipt"): what stopped and what stays where it already went, counted
              from this phone's own record of what it handed over. It stands here for as long as sharing is stopped. */}
          <p data-stop-receipt>{stopReceipt(book.sent,book.logs,p)}</p>
          <button className="btn btn-secondary" onClick={()=>go("consent")}>See What {p.coach} Would See</button></section>)}
      {p&&<>
        <section id="desk-client"><h2 className="core-h2">{p.client} · {current}</h2><p>{monthDay(p.date)} · {activeDay[0]?.equipment||"Equipment unspecified"} · {activeDay[0]?.name}</p>
        {!live&&(coach?<details><summary>Coach a Session</summary>Ask {p.client} for permission to record this unsigned draft.
          {SHARED.map(l=><p key={l}>{l}</p>)}
          <button className="btn btn-secondary" onClick={()=>start()}>Permission Given · Start</button></details>:<button className="btn btn-secondary" onClick={()=>start()}>Start</button>)}
        {coach&&book.held?.filter(h=>same(h.plan,p)).map(h=><button className="hg-line" key={h.id} onClick={()=>ask({plan:h.plan,session:h})}><KindGlyph kind="gym" />Send {h.day} Again</button>)}</section>
        <details><summary>Week · {p.coach}</summary>{days(p).map(d=><button className="hg-line" key={d} onClick={()=>setDay(d)}><KindGlyph kind="gym" />{d} · {p.lifts.filter(l=>l.day===d).map(x=>x.name).join(", ")}</button>)}
        {coach&&<button className="chip" onClick={()=>ask({plan:p})}>Send Plan</button>}
          <div role="group" aria-label={"Weights for "+p.client}>Weights In {["lb","kg"].map(u=><button key={u} className="chip" aria-pressed={want(p.client)===u} onClick={()=>update({units:{...book.units,[p.client]:u}})}>{u==="lb"?"Lb":"Kg"}</button>)}</div></details>
        {book.past?.some(t=>same(t,p))&&<details><summary>Earlier Plans · {book.past.filter(t=>same(t,p)).length}</summary>{book.past.filter(t=>same(t,p)).map((t,n)=><details key={n}><summary>{monthDay(t.date)} · Replaced {stamp(t.replaced??"")}</summary>
          {t.lifts.map((x,i)=><p key={i}>{x.day} · {x.name} · {target(x,want(p.client))}</p>)}</details>)}</details>}
        {coach&&<>
          {last.length===2&&recent&&unit&&points.some(q=>q.l.id===last[1]!.id)&&<details><summary>{recent.name} · {recent.load-points.find(q=>q.l.id===last[1]!.id)!.a.load} {unitWord(unit)} Change at {recent.reps} Reps</summary>
            {last.map(s=><Strip key={s.id} s={s} want={want(p.client)}/>)}</details>}
          {kept[0]&&<Strip s={kept[0]} want={want(p.client)}/>}
          {p.lifts.some(x=>x.kind)&&<details><summary>Movement Definitions · {definition}</summary>
            {p.lifts.map((x,i)=><p key={i}>{x.name} · {x.kind||"Unclassified"}</p>)}</details>}
          <details><summary>Weekly Sets · 10–14 Per Muscle</summary>{Array.from(volume).map(([m,n])=><p key={m}>{m} · {n}</p>)}{p.lifts.some(l=>!l.muscle)&&"Unclassified movements excluded."}</details>
          {lighterDue(p)&&!draft&&<section>Five Sessions Without a Lighter One
            <button className="btn btn-secondary" onClick={()=>{if(update({draft:{...p,id:id(),lighter:true}}))go("edit")}}>Plan a Lighter Week</button></section>}
          {!draft&&<button className="chip" onClick={()=>{if(update({draft:{...p,id:id()}}))go("edit")}}>Edit Next Week</button>}
          {p.lifts.map((x,i)=>{
            const {t,open}=calls(p,i);
            return open?<section key={i}>{x.name} · {t.step?"Consider "+shown(x.load+x.step,x.unit,want(p.client)):"Two Below Target"}
              {t.rows.map(({l})=><details key={l.id}><summary>{stamp(doneAt(l))}</summary><Strip s={l} want={want(p.client)}/></details>)}
              <div className="training-choices">{["Repeat","Edit Target","Review Range"].map(choice=><button key={choice} className="btn btn-secondary" onClick={()=>{
                if(choice==="Repeat"){if(update({answered:{...book.answered,[p.id+":"+i]:t.rows[0]!.l.id}})){setDay(x.day);tell("Same target retained.")}return}
                if(draft&&!same(draft,p)){warn("Finish the open draft first.");return}
                if(draft||update({draft:{...p,id:id()}})){go("edit");requestAnimationFrame(()=>document.getElementById(choice+(draft?draft.lifts.findIndex(y=>y.day===x.day&&y.name===x.name):i))?.focus())}
              }}>{choice}</button>)}</div></section>:null;
          })}
        </>}
        {recent&&<section><h2 className="core-h2">{recent.name} · {recent.reps} Reps</h2>{shown(recent.load,unit!,want(p.client))} · <strong className="training-best">Best {shown(Math.max(...points.map(q=>q.a.load)),unit!,want(p.client))}</strong>
          <p className="training-key"><span className="training-key-asked">Asked</span><span className="training-key-done">Done</span></p>
          <div className="training-chart">{Array.from({length:8},(_,i)=>{
            const week=points.filter(q=>Math.floor((Date.now()-Date.parse(doneAt(q.l)))/604800000)===7-i);
            const best=week.length?Math.max(...week.map(q=>q.a.load)):null;
            const asked=week.length?Math.max(...week.map(q=>askedOf(q.l,q.a.index))):null;
            const max=Math.max(1,...points.flatMap(q=>[q.a.load,askedOf(q.l,q.a.index)]));
            return <div key={i}>{best??"–"}<progress className="training-asked" aria-label={"Week "+(i+1)+" asked"} value={asked??0} max={max}/><progress aria-label={"Week "+(i+1)+" done"} value={best??0} max={max}/></div>
          })}</div>Last 8 Weeks
          <details><summary>All History · {points.length} Sets</summary>{points.map((q,i)=><p key={i}>{stamp(doneAt(q.l))} · Asked {shown(askedOf(q.l,q.a.index),unit!,want(p.client))} · Done {shown(q.a.load,unit!,want(p.client))}</p>)}</details></section>}
        <details><summary>History · {logs.length}</summary>{logs.map(s=><details key={s.id}><summary>{s.signed} · {stamp(s.time)} · {s.day}{s.amends?" · Amended Version":logs.some(m=>m.amends===s.id)?" · Original":""}</summary>
          {/* WHO HOLDS IT (fine:95): on his own records, the first line of each. A coach's copy of a client's log came from the client. */}
          {!coach&&<p data-seen-by>{sentLine(book.sent?.[s.id])}</p>}<Strip s={s} want={want(s.plan.client)}/>
          {!coach&&<><button className="chip" onClick={()=>share(s)}>Share with {s.plan.coach}</button>{kept.includes(s)&&<button className="chip" onClick={()=>amend(s)}>Amend</button>}</>}</details>)}</details>
        <details><summary>Private Template</summary>{publicCopy(p).map((x,i)=><p key={i}>Day {x.day} · {x.exercise} · {x.sets} × {x.low}–{x.high} · {x.load} {unitWord(x.unit)}</p>)}
          <button className="chip" onClick={()=>update({copies:[publicCopy(p),...book.copies]})}>Save Private Copy</button></details>
      </>}
      <p className="conn-meta">Training files stay in this browser. Keep a copy before clearing site data.</p>
    </>}
    {page==="edit"&&draft&&<>
      {/* A PAGE A COACH CAN FILL IN (31 December 2026): who, when, then the lifts, each said the way he would say it. It opened on a list of
          twelve column names to type in order. Those are for a sheet, so they stand with the sheet. */}
      <h2 className="core-h2">Who and When</h2>
      <div className="training-pair">{(["client","coach"] as const).map(k=><label key={k}>{k==="coach"?"Coach":"Client"}<input className="input" type="text" value={draft[k]} onChange={e=>edit({[k]:e.target.value})}/></label>)}</div>
      <div className="training-pair"><label>Starts<input className="input" type="date" value={draft.date} onChange={e=>edit({date:e.target.value})}/></label>
        <div className="training-acts" role="group" aria-label="Kind of Week">{[false,true].map(l=><button key={String(l)} className="chip" aria-pressed={draft.lighter===l} onClick={()=>edit({lighter:l})}>{l?"Lighter":"Standard"}</button>)}</div></div>
      <h2 className="core-h2">Add Lifts</h2>
      <p className="training-say">One lift to a line, like “Monday Squat 3 by 8 at 90 pounds”. Say the rest too, or it starts at 90 seconds.</p>
      <InputVoice text={source} change={s=>{write(s);update({source:s})}}>
        <button className="chip" disabled={!source.trim()} onClick={()=>{if(update({draft:{...draft,lifts:[...draft.lifts,...parsePlan(source).map(x=>x.unit?x:{...x,unit:want(draft.client)})]},source:""}))write("")}}>Add to the Week</button>
        <button className="chip" onClick={()=>edit({lifts:[...draft.lifts,...parsePlan(",").map(x=>({...x,unit:want(draft.client)}))]})}>Fill One In</button>
        {book.copies.map((copy,i)=><button key={i} className="chip" onClick={()=>edit({lifts:[...draft.lifts,...parsePlan(copy.map(x=>[x.day,x.exercise==="Custom movement"?"":x.exercise,x.sets,x.low+"-"+x.high,x.load,x.unit,x.rest,x.step].join(",")).join("\n"))]})}>Add Template {i+1}</button>)}
      </InputVoice>
      <details><summary>Use a Spreadsheet</summary>
        <p className="training-say">Paste the rows above or open the file. The columns, in this order:</p>
        <p className="training-say">Day, exercise, sets, reps, weight, unit, rest in seconds, weight step, equipment, cue, alternatives, demo link.</p>
        <label className="chip">Open a Sheet<input hidden type="file" accept=".csv,.tsv,.txt" onChange={async e=>{
          const f=e.target.files?.[0];if(f&&f.size<50000){const value=await f.text();write(value);update({source:value})}else warn("Choose a smaller text sheet.");
        }}/></label></details>
      {draft.lifts.map((x,i)=>{
        const group=draft.lifts.map((v,j)=>v.name===x.name&&v.unit===x.unit?j:-1).filter(j=>j>=0);
        function patch(patch:Partial<Lift>,all=false){edit({lifts:draft!.lifts.map((v,j)=>j===i||all&&group.includes(j)?{...v,...patch}:v)})}
        return <section key={i}><strong>{x.name.trim()||"Lift "+(i+1)}{x.day.trim()?" · "+x.day:""}</strong>
          {!ready(x)&&<div className="training-alert">Fill in the empty boxes</div>}
          {!library(x.name)&&<p className="training-say">This name is new, so check how it’s spelled.</p>}
          {group.length>1&&group[0]===i&&!library(x.name)&&<label>Resolve rows {group.map(j=>j+1).join(", ")} · {unitWord(x.unit)}
            <input className="input" defaultValue={x.name} onBlur={e=>patch({name:e.target.value,...classify(e.target.value)},true)}/></label>}
          {(()=>{const box=([k,label]:(typeof FIELD)[number])=>{
            const picks:[string,string][]|null=k==="unit"?[["lb","Lb"],["kg","Kg"]]:k==="steps"?[["2","2 Logs"],["1","1 Log"]]:k==="kind"?[["","Unclassified"],...JOINTS.map(j=>[JOINT_LABEL[j],JOINT_LABEL[j]] as [string,string])]
              :k==="muscle"?[["","Unclassified"],...MUSCLE_GROUPS.map(m=>[m,MUSCLE_LABEL[m]] as [string,string])]:null;
            return <label key={k}>{label}
            {picks?<select className="input" id={k+i} value={k==="steps"?String(x.steps??book.count):String(x[k])} onChange={e=>patch(k==="steps"?{steps:+e.target.value}:k==="kind"?{kind:e.target.value,kindVersion:COMPOUND_VERSION}:{[k]:e.target.value})}>
              {!picks.some(([v])=>v===(k==="steps"?String(x.steps??book.count):x[k]))&&<option value={String(x[k])}>{String(x[k])}</option>}
              {picks.map(([v,word])=><option key={v} value={v}>{word}</option>)}</select>:<input className="input" id={(k==="load"?"Edit Target":k==="low"?"Review Range":k)+i} type={typeof x[k]==="number"?"number":"text"}
              value={typeof x[k]==="number"&&Number(x[k])<0?"":x[k]??""} onChange={e=>{
                const v=e.target.value;
                patch({[k]:typeof x[k]==="number"?(v===""?-1:+v):v,...(k==="name"?classify(v):{})});
              }}/>}</label>};
          // What makes a set, with the rest and the step it opened on in plain sight, then what a coach adds when there is something to add.
          return <><div className="training-pair">{FIELD.slice(0,9).map(box)}</div>
            <details><summary>More About This Lift</summary><div className="training-pair">{FIELD.slice(9).map(box)}</div></details></>;})()}
          {(()=>{
            // M085: what this client did with this lift, open beside the numbers being written.
            const done=standing(book.logs.filter(l=>same(l.plan,draft))).sort((a,b)=>doneAt(b).localeCompare(doneAt(a))).map(l=>({l,sets:l.actual.filter(a=>a.name===x.name)})).filter(r=>r.sets.length).slice(0,3);
            return done.length?<div className="training-past"><strong>{draft.client}&#39;s Last {done.length===1?"Log":done.length+" Logs"}</strong>{done.map(({l,sets})=>{
              const was=l.plan.lifts[sets[0]!.index]!;
              return <p key={l.id}>{stamp(doneAt(l))} · Asked {target(was,want(draft.client))} · Done {shown(sets[0]!.load,was.unit,want(draft.client))} × {sets.map(a=>a.reps).join(", ")}</p>})}</div>:null;
          })()}
          <button className="chip" onClick={()=>edit({lifts:draft.lifts.filter((_,j)=>j!==i)})}>Remove This Lift</button></section>;
      })}
      {!(draft.client.trim()&&draft.coach.trim()&&draft.lifts.length)&&<p className="training-say">It’s ready to review once it has a client, a coach and one lift.</p>}
      <button className="btn btn-primary btn-block" disabled={!draft.client.trim()||!draft.coach.trim()||!draft.date||!draft.lifts.length||!draft.lifts.every(ready)} onClick={()=>go("preview")}>Review Week</button>
    </>}
    {page==="preview"&&draft&&<>
      <h2 className="core-h2">{draft.client} · {monthDay(draft.date)}</h2>
      {/* publish B, "Changes first": what is added, changed and removed by name, then the whole week, then who it goes to and when it starts. */}
      {(["Added","Changed"] as const).map(k=>draft.lifts.some((_,i)=>summary?.[i]===k)&&<section key={k}><h2 className="core-h2">{k}</h2>{draft.lifts.map((x,i)=>{
        const was=old?.lifts.find(v=>rowId(v)===rowId(x));
        return summary?.[i]===k&&<p key={i}>{x.day} · {x.name} · {k==="Changed"&&was&&target(was)!==target(x)?target(was)+" → ":""}{target(x)}</p>})}</section>)}
      {removed.length>0&&<section><h2 className="core-h2">Removed</h2>{removed.map((x,i)=><p key={i}>{x.day} · {x.name} · {target(x)}</p>)}</section>}
      <h2 className="core-h2">The Whole Week</h2>
      {draft.lifts.map((x,i)=><p key={i}>{x.day} · {x.name} · {target(x,want(draft.client))} · Rest {x.rest}s</p>)}
      <p>To {draft.client} · Starts {monthDay(draft.date)}</p>
      {live&&same(live.plan,draft)&&<p>The workout in progress keeps its plan.</p>}
      <button className="chip" onClick={()=>go("edit")}>Edit Draft</button>
      <button className="btn btn-secondary" onClick={()=>{if(update({...replacePlan(plans,book.past,draft,new Date().toISOString()),draft:undefined})){select(draft.id);setDay("");go("coach");ask({plan:draft})}}}>Send</button>
    </>}
    {page==="consent"&&p&&<>
      <p>{p.coach} would see this for a session you send.</p>
      <Strip s={{...sample(),plan:{...sample().plan,coach:p.coach}}}/>
      <h2 className="core-h2">{p.coach} Sees</h2>{SHARED.map(l=><p key={l}>{l}</p>)}
      <h2 className="core-h2">Stays Private</h2>{PRIVATE.map(l=><p key={l}>{l}</p>)}
      <p>Nothing is sent until you share a signed session yourself.</p>
      <div className="training-choices">
        <button className="btn btn-secondary" onClick={()=>{if(live){if(update({consent:{...book.consent,[pair(p)]:{at:new Date().toISOString(),shares:true}}}))go("client")}else start({shares:true})}}>{live?"Agree":"Agree and Start"}</button>
        {!live&&<button className="btn btn-secondary" onClick={()=>start({shares:false})}>Keep My Log Private and Start</button>}
      </div>
    </>}
    {live&&page==="session"&&active&&<>
      <h2 className="core-h2">{active.name} · {target(active)}</h2>
      <Entry heard={heard} busy={busy} key={which} x={active} until={book.rest??0} skip={()=>update({rest:0})} save={(name,load,reps)=>update({undoBatch:1,live:{...live,actual:[...live.actual,{index:which,name,load,reps,author:floor?live.plan.coach:live.plan.client}]},rest:Date.now()+active.rest*1000})}/>
      {live.plan.lifts.map((x,i)=>x.day===live.day&&<button className="chip" key={i} onClick={()=>{hear(null);pick(i);describe("")}}>{x.name} · {live.actual.filter(v=>v.index===i).length}/{x.sets}</button>)}
      <p>Logged · {logged} of {active.sets}</p>
      {live.amends&&live.actual.map((a,n)=>a.index===which&&<p key={n}>{shown(a.load,active.unit,want(live.plan.client))} × {a.reps} <button className="chip" onClick={()=>update({undoBatch:1,live:{...live,actual:live.actual.filter((_,m)=>m!==n)}})}>Remove Set</button></p>)}<p>{active.cue}</p>
      {active.demo.startsWith("https://")&&<button className="chip" onClick={()=>describe(transcript?"":active.demo)}>{transcript?"Close Demo":"View Demo"}</button>}
      {transcript===active.demo&&transcript&&<><video controls preload="none" src={active.demo}/><p>{active.cue}</p></>}
      <details><summary>Technique and History</summary>
        {history(active.name,active.unit).length>0&&<strong className="training-best">Best · {shown(Math.max(...history(active.name,active.unit).map(({a})=>a.load)),active.unit,want(live.plan.client))}</strong>}
        {history(active.name,active.unit).map(({a,l},i)=><p key={i}>{stamp(doneAt(l))} · {shown(a.load,active.unit,want(live.plan.client))} × {a.reps}</p>)}</details>

      {live.actual.length>0&&<button className="chip" onClick={()=>update({undoBatch:1,live:{...live,actual:live.actual.slice(0,-(book.undoBatch||1))},rest:0})}>{(book.undoBatch??1)>1?"Undo Last Sets":"Undo Last Set"}</button>}
      <button className="btn btn-secondary" onClick={()=>go("sign")}>Review Session</button>
    </>}
    {page==="sign"&&live&&<>
      {live.amends&&<p>This saves as a new version. The one you signed stays beside it.</p>}
      <Strip s={live} want={want(live.plan.client)}/><button className="chip" onClick={()=>{hear(null);go("session")}}>Keep Logging</button>
      {!floor&&<p>Your signature carries the date and the time you tap.</p>}
      {floor?<button className="btn btn-secondary" onClick={()=>ask({plan:live.plan,session:live})}>Send Unsigned Draft</button>:
        <button className="btn btn-secondary" onClick={()=>{
          if(book.coaching)return;
          const s={...live,signed:live.plan.client,time:new Date().toISOString()};
          if(update({logs:[s,...book.logs],live:undefined,rest:0,plans:plans.some(v=>same(v,s.plan))?plans:[s.plan,...plans]})){
            go("client");tell("Signed "+stamp(s.time)+" · Private until shared.");
          }
        }}>{live.amends?"Sign New Version":"Sign as "+live.plan.client}</button>}
    </>}
    </div>
  </div>;
}
