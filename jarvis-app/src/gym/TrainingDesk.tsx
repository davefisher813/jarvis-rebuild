import { KindGlyph } from "../shared/anatomy";
import WorkoutMic from "./WorkoutMic";
import {spokenWorkout} from "./spokenWorkout";
import { useState,useEffect,useRef } from "react";
import { useDictation,spokenInto } from "../shared/useDictation";
import BackPill from "../shared/BackPill";
import { todayISO } from "../tasks/grouping";
import { classify,definition,library,parsePlan,publicCopy,readPackage,ready,trend,type Lift,type Plan,type Session } from "./coaching";

type Book={source?:string;held?:Session[];plans:Plan[];logs:Session[];live?:Session;coaching?:boolean;draft?:Plan;copies:ReturnType<typeof publicCopy>[];count:number;undoBatch?:number;rest?:number};
const fresh=():Book=>({plans:[],logs:[],copies:[],count:2});
const id=()=>crypto.randomUUID();
const blank=():Plan=>({id:id(),coach:"",client:"",date:todayISO(),lifts:[],lighter:false});
const days=(p:Plan)=>Array.from(new Set(p.lifts.map(l=>l.day)));
const target=(x:Lift)=>x.sets+" × "+x.low+(x.high!==x.low?"–"+x.high:"")+" · "+x.load+" "+x.unit;
const same=(a:Plan,b:Plan)=>a.client===b.client&&a.coach===b.coach;
function Strip({s}:{s:Session}){
  const lines=s.plan.lifts.map((x,i)=>{
    const a=s.actual.filter(v=>v.index===i);
    return {x,a,i,diff:a.length!==x.sets||a.some(v=>v.name!==x.name||v.load!==x.load||v.reps<x.low||v.reps>x.high)};
  }).filter(r=>r.x.day===s.day);
  const changes=lines.filter(r=>r.diff);
  return <><a href={"#lift-"+s.id+"-"+(changes[0]?.i??lines[0]?.i)}>{changes.length} of {lines.length} movements differ</a>
    <div className="training-pair"><strong>Asked</strong><strong>Done</strong></div>
    {lines.map(({x,i,a})=><div className="training-pair" id={"lift-"+s.id+"-"+i} key={i}>
      <div>{x.name}<br/>{target(x)}</div>
      <div>{!a.length?"No sets logged":a.map((v,j)=><div key={j}>{v.name} · {v.load} {x.unit} × {v.reps} · {v.author}</div>)}</div>
    </div>)}</>;
}
function InputVoice({text,change}:{text:string;change:(s:string)=>void}){
  const base=useRef<string|null>(null);
  const mic=useDictation({onText:(words,end)=>change(spokenInto(base,text,words,end))});
  return <><textarea className="input" rows={3} aria-label="Training entry" value={text} onChange={e=>{base.current=null;change(e.target.value)}}/>
    {mic.supported&&<button className="chip" disabled={mic.status==="transcribing"} onClick={()=>mic.status==="listening"?mic.stop():mic.start()}>{mic.status==="listening"?"Stop Listening":"Speak"}</button>}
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
  const [error,warn]=useState(""),[page,go]=useState<"coach"|"client"|"edit"|"preview"|"session"|"sign">("coach");
  const [source,write]=useState<string>(book.source??""),[incoming,receive]=useState<ReturnType<typeof readPackage>>(),[which,pick]=useState(0);
  const [floor,setFloor]=useState(!!book.coaching),[offer,ask]=useState<{plan:Plan;session?:Session}>();
  const [selected,select]=useState(""),[day,setDay]=useState("");
  const [transcript,describe]=useState("");
  const [note,tell]=useState("");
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
  const p=plans.find(v=>v.id===selected)??plans[0];
  const draft=book.draft, live=book.live;
  const logs=book.logs.filter(l=>{const plan=live&&(page==="session"||page==="sign")?live.plan:p;return plan&&same(l.plan,plan)}).sort((a,b)=>b.time.localeCompare(a.time));
  const first=plans.filter(t=>t.date>=todayISO()).sort((a,b)=>a.date.localeCompare(b.date))[0];
  const next=p&&(days(p).find(d=>!logs.some(l=>l.plan.id===p.id&&l.day===d))??days(p)[0]);
  const current=p&&(days(p).includes(day)?day:next);
  const coach=page==="coach";
  const activeDay=p?.lifts.filter(x=>x.day===current)??[];
  function edit(patch:Partial<Plan>){if(draft)update({draft:{...draft,...patch}})}
  function start(){
    if(!p||!current||live)return;
    if(update({coaching:coach,undoBatch:1,live:{plan:p,id:id(),actual:[],day:current,time:"",signed:""},rest:0})){
      setFloor(coach);pick(p.lifts.findIndex(x=>x.day===current));hear(null);go("session");
    }
  }
  function accept(){
    if(!incoming)return;
    const {plan,session}=incoming;
    if(session&&!session.signed&&live){warn("Finish your active session first.");return}
    if(session?.signed&&!plans.some(v=>same(v,plan))){warn("This log does not match a client on this device");return}
    if(session?.signed&&book.logs.some(l=>l.id===session.id)){warn("Already in history.");return}
    const changes:Partial<Book>=session?.signed?{logs:[session,...book.logs],held:book.held?.filter(h=>h.id!==session.id)}:session?{live:session,coaching:false,rest:0}:{plans:[plan,...plans.filter(x=>!same(x,plan))]};
    if(!update(changes))return;
    receive(undefined);select(plan.id);setDay("");setFloor(session?false:!!book.coaching);
    if(session&&!session.signed){pick(plan.lifts.findIndex(x=>x.day===session.day));go("sign")}
    else go(session?"coach":"client");
  }
  async function send(){
    if(!offer)return;
    const file=new File([JSON.stringify({version:definition,...offer})],"HAiGEN-training.json",{type:"application/json"});
    try{
      if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});tell("Handed to your share sheet · Delivery isn’t verified.")}
      else{const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);tell("File prepared · Send it only to the named recipient.")}
      ask(undefined);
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
  const last=logs.filter(l=>l.actual.length).slice(0,2);
  const recent=last[0]?.actual.at(-1);
  const history=(name:string,unit:string,reps?:number)=>logs.flatMap(l=>l.actual.filter(a=>a.name===name&&l.plan.lifts[a.index]?.unit===unit&&(reps===undefined||reps===a.reps)).map(a=>({l,a})));
  const unit=recent&&last[0]!.plan.lifts[recent.index]!.unit;
  const points=recent&&unit?history(recent.name,unit,recent.reps):[];
  const volume=new Map<string,number>();
  for(const x of p?.lifts??[]) if(x.muscle)volume.set(x.muscle,(volume.get(x.muscle)??0)+x.sets);
  const [heard,hear]=useState<{words:string}|null>(null);
  const [busy,hold]=useState(false);
  const active=live?.plan.lifts[which];
  const logged=live?.actual.filter(v=>v.index===which).length??0;
  const roster=(t:Plan)=><button className="hg-line" key={t.id} onClick={()=>{select(t.id);setDay("")}}><KindGlyph kind="gym" />{t.client} · {t.date} · {new Set(book.logs.filter(l=>l.plan.id===t.id).map(l=>l.day)).size}/{days(t).length} days</button>;
  return <div className="screen ruled training-desk">
    {live&&page==="session"&&active&&<WorkoutMic key={live.id+":"+which} index={which}
      lifts={live.plan.lifts.map(x=>({name:x.name,unit:x.unit,skipped:x.day!==live.day}))}
      onBusy={hold} single={words=>hear({words})}
      save={rows=>{
        const added=rows.flatMap(({sets,index,name,load,reps})=>Array.from({length:sets},()=>({index,name,load,reps,author:floor?live.plan.coach:live.plan.client})));
        return update({undoBatch:added.length,live:{...live,actual:[...live.actual,...added]},rest:Date.now()+live.plan.lifts[added.at(-1)!.index]!.rest*1000});
      }}/> }
    <div className="nav-bar"><BackPill label={coach||page==="client"?"Training":"Overview"} onClick={()=>{if(coach||page==="client")back();else go(page==="edit"||page==="preview"||floor?"coach":"client")}}/></div>
    <div className="pad-x">
    <h1 className="core-title">{coach?"Coach":page==="client"?"My Training":page==="edit"?"Build a Week":page==="preview"?"Review Week":page==="sign"?"Asked & Done":live?.day}</h1>
    {error&&<p role="alert">{error}</p>}{note&&<p role="status">{note}</p>}
    {offer&&<section><h2 className="core-h2">Share with {offer.session?.signed?offer.plan.coach:offer.plan.client}?</h2>
      {offer.session?<Strip s={offer.session}/>:offer.plan.lifts.map((l,i)=><p key={i}>{l.day} · {l.name} · {target(l)}</p>)}
      <p>The file includes names, the dated plan and cues{offer.session?", these sets, authors and signature status":""}. Choose only this person in the share sheet.</p>
      <button className="btn btn-secondary" onClick={()=>void send()}>Approve and Share</button><button className="chip" onClick={()=>ask(undefined)}>Cancel</button>
    </section>}
    {(coach||page==="client")&&<>
      <div className="core-tools"><button className="chip" onClick={()=>go(coach?"client":"coach")}>{coach?"Client View":"Coach View"}</button>
      <label className="chip">Open Training File<input hidden type="file" accept=".json" onChange={async e=>{
        const f=e.target.files?.[0];e.target.value="";if(!f)return;
        try{receive(readPackage(await f.text()));warn("")}catch{warn("Choose a valid HAiGEN training file.")}
      }}/></label></div>
      {incoming&&<section><h2 className="core-h2">{incoming.plan.coach} → {incoming.plan.client}</h2>
        <p>{incoming.plan.date} · Check the sender. Files are self-reported.</p>
        {incoming.session?<Strip s={incoming.session}/>:incoming.plan.lifts.map((l,i)=><p key={i}>{l.day} · {l.name} · {target(l)}</p>)}
        <button className="btn btn-secondary" onClick={accept}>Keep on This Device</button><button className="chip" onClick={()=>receive(undefined)}>Decline</button></section>}
      {live&&<button className="btn btn-secondary" onClick={()=>{setFloor(!!book.coaching);pick(live.plan.lifts.findIndex(x=>x.day===live.day));hear(null);go("session")}}>Resume {live.day} · {live.plan.client}</button>}
      {coach?<>{book.held?.map(h=><button className="hg-line" key={h.id} onClick={()=>ask({plan:h.plan,session:h})}><KindGlyph kind="gym" />Awaiting Signature · {h.plan.client} · {h.day}</button>)}
        {first&&<section>Next · {roster(first)}</section>}{plans.map(roster)}
        <button className="btn btn-secondary" onClick={()=>{if(draft||update({draft:blank()}))go("edit")}}>{draft?"Resume Draft":"New Plan"}</button>
        <p>Suggest a step after {[1,2].map(n=><button key={n} aria-pressed={book.count===n} className="chip" onClick={()=>update({count:n})}>{n} {n===1?"Log":"Logs"}</button>)}</p>
      </>:<details open={!p}><summary>What a Coach Sees</summary>
        <section>Example · Squat<br/>Asked 3 × 8 · Done 2 × 8</section>
        Only files you choose to send include the plan, actual sets, names and signed date. Private notes and other sessions stay here. You can train without sharing.
        {plans.map(roster)}</details>}
      {p&&<>
        <section><h2 className="core-h2">{p.client} · {current}</h2><p>{p.date} · {activeDay[0]?.equipment||"Equipment unspecified"} · {activeDay[0]?.name}</p>
        {!live&&(coach?<details><summary>Coach a Session</summary>Ask {p.client} for permission to record this unsigned draft.
          <button className="btn btn-secondary" onClick={start}>Permission Given · Start</button></details>:<button className="btn btn-secondary" onClick={start}>Start</button>)}</section>
        <details><summary>Week · {p.coach}</summary>{days(p).map(d=><button className="hg-line" key={d} onClick={()=>setDay(d)}><KindGlyph kind="gym" />{d} · {p.lifts.filter(l=>l.day===d).map(x=>x.name).join(", ")}</button>)}
        {coach&&<button className="chip" onClick={()=>ask({plan:p})}>Send Plan</button>}</details>
        {coach&&<>
          {last.length===2&&recent&&unit&&points.some(q=>q.l.id===last[1]!.id)&&<details><summary>{recent.name} · {recent.load-points.find(q=>q.l.id===last[1]!.id)!.a.load} {unit} change at {recent.reps} Reps</summary>
            {last.map(s=><Strip key={s.id} s={s}/>)}</details>}
          {logs[0]&&<Strip s={logs[0]}/>}
          {p.lifts.some(x=>x.kind)&&<details><summary>Movement Definitions · {definition}</summary>
            {p.lifts.map((x,i)=><p key={i}>{x.name} · {x.kind||"Unclassified"}</p>)}</details>}
          <details><summary>Weekly Sets · 10–14 per Muscle</summary>{Array.from(volume).map(([m,n])=><p key={m}>{m} · {n}</p>)}{p.lifts.some(l=>!l.muscle)&&"Unclassified movements excluded."}</details>
          {logs.filter(l=>l.actual.length).slice(0,5).filter(l=>!l.plan.lighter).length===5&&!p.lighter&&<p>Five accumulation sessions. Consider a lighter week.</p>}
          {!draft&&<button className="chip" onClick={()=>{if(update({draft:{...p,id:id()}}))go("edit")}}>Edit Next Week</button>}
          {p.lifts.map((x,i)=>{
            const t=trend(logs,p,i,book.count);
            return t.step||t.stall?<section key={i}>{x.name} · {t.step?"Consider "+(x.load+x.step)+" "+x.unit:"Two Below Target"}
              {t.rows.map(({l})=><details key={l.id}><summary>{l.time.slice(0,10)}</summary><Strip s={l}/></details>)}
              <div className="training-choices">{!draft&&["Repeat","Edit Target","Review Range"].map(choice=><button key={choice} className="btn btn-secondary" onClick={()=>{
                if(choice==="Repeat"){setDay(x.day);tell("Same target retained.");return}
                if(update({draft:{...p,id:id()}})){go("edit");requestAnimationFrame(()=>document.getElementById(choice+i)?.focus())}
              }}>{choice}</button>)}</div></section>:null;
          })}
        </>}
        {recent&&<section><h2 className="core-h2">{recent.name} · {recent.reps} Reps</h2>{recent.load} {unit} · <strong className="training-best">Best {Math.max(...points.map(q=>q.a.load))} {unit}</strong>
          <div className="training-chart">{Array.from({length:8},(_,i)=>{
            const week=points.filter(q=>Math.floor((Date.now()-Date.parse(q.l.time))/604800000)===7-i);
            const best=week.length?Math.max(...week.map(q=>q.a.load)):null;
            return <div key={i}>{best??"–"}<progress aria-label={"Week "+(i+1)} value={best??0} max={Math.max(1,...points.map(q=>q.a.load))}/></div>
          })}</div>Last eight weeks</section>}
        <details><summary>History · {logs.length}</summary>{logs.map(s=><details key={s.id}><summary>{s.signed} · {s.time.slice(0,10)} · {s.day}</summary><Strip s={s}/>
          {!coach&&<button className="chip" onClick={()=>ask({plan:s.plan,session:s})}>Share with {s.plan.coach}</button>}</details>)}</details>
        <details><summary>Private Template</summary>{publicCopy(p).map((x,i)=><p key={i}>Day {x.day} · {x.exercise} · {x.sets} × {x.low}–{x.high} · {x.load} {x.unit}</p>)}
          <button className="chip" onClick={()=>update({copies:[publicCopy(p),...book.copies]})}>Save Private Copy</button></details>
      </>}
      <p className="conn-meta">Training files stay in this browser. Keep a copy before clearing site data.</p>
    </>}
    {page==="edit"&&draft&&<>
      <div className="training-pair">{(["coach","client","date"] as const).map(k=><label key={k}>{k}<input className="input" type={k==="date"?"date":"text"} value={draft[k]} onChange={e=>edit({[k]:e.target.value})}/></label>)}</div>
      <button className="chip" aria-pressed={draft.lighter} onClick={()=>edit({lighter:!draft.lighter})}>{draft.lighter?"Lighter Week":"Standard Week"}</button>
      {book.copies.map((copy,i)=><button key={i} className="chip" onClick={()=>edit({lifts:[...draft.lifts,...parsePlan(copy.map(x=>[x.day,x.exercise==="Custom movement"?"":x.exercise,x.sets,x.low+"-"+x.high,x.load,x.unit,x.rest,x.step].join(",")).join("\n"))]})}>Add Template {i+1}</button>)}
      <p>Say “Monday Squat 3 by 8 at 90 pounds rest 60 seconds” or paste one row per lift.</p>
      <p>Day, exercise, sets, reps, load, unit, rest seconds, increment, equipment, cue, alternatives separated by |, demo URL.</p>
      <InputVoice text={source} change={s=>{write(s);update({source:s})}}/>
      <label className="chip">Read Sheet<input hidden type="file" accept=".csv,.tsv,.txt" onChange={async e=>{
        const f=e.target.files?.[0];if(f&&f.size<50000){const value=await f.text();write(value);update({source:value})}else warn("Choose a smaller text sheet.");
      }}/></label>
      <button className="chip" onClick={()=>{if(update({draft:{...draft,lifts:[...draft.lifts,...parsePlan(source||",")]},source:""}))write("")}}>Add Rows</button>
      {draft.lifts.map((x,i)=>{
        const group=draft.lifts.map((v,j)=>v.name===x.name&&v.unit===x.unit?j:-1).filter(j=>j>=0);
        function patch(patch:Partial<Lift>,all=false){edit({lifts:draft!.lifts.map((v,j)=>j===i||all&&group.includes(j)?{...v,...patch}:v)})}
        return <section key={i}><strong>Row {i+1} · {ready(x)?"Ready":"Check values and units"}</strong>
          {!library(x.name)&&<div className="training-alert">Custom or ambiguous · Check the name</div>}
          {group.length>1&&group[0]===i&&!library(x.name)&&<label>Resolve rows {group.map(j=>j+1).join(", ")} · {x.unit}
            <input className="input" defaultValue={x.name} onBlur={e=>patch({name:e.target.value,...classify(e.target.value)},true)}/></label>}
          <div className="training-pair">{(Object.keys(x) as (keyof Lift)[]).map(k=><label key={k}>{k}
            <input className="input" id={(k==="load"?"Edit Target":k==="low"?"Review Range":k)+i} type={typeof x[k]==="number"?"number":"text"}
              value={typeof x[k]==="number"&&Number(x[k])<0?"":x[k]} onChange={e=>{
                const v=e.target.value;
                patch({[k]:typeof x[k]==="number"?(v===""?-1:+v):v,...(k==="name"?classify(v):{})});
              }}/></label>)}</div>
          <button className="chip" onClick={()=>edit({lifts:draft.lifts.filter((_,j)=>j!==i)})}>Remove Row</button></section>;
      })}
      <button className="btn btn-secondary" disabled={!draft.client.trim()||!draft.coach.trim()||!draft.date||!draft.lifts.length||!draft.lifts.every(ready)} onClick={()=>go("preview")}>Review Week</button>
    </>}
    {page==="preview"&&draft&&<>
      <h2 className="core-h2">{draft.client} · {draft.date}</h2>
      {["Added","Changed","Kept"].map(k=><span key={k}>{k} {summary?.filter(z=>z===k).length} · </span>)}
      Removed {old?.lifts.filter(v=>!draft.lifts.some(x=>rowId(x)===rowId(v))).length??0}
      {draft.lifts.map((x,i)=><p key={i}>{summary?.[i]} · {x.day} · {x.name} · {target(x)} · {x.rest}s</p>)}
      <button className="chip" onClick={()=>go("edit")}>Edit Draft</button>
      <button className="btn btn-secondary" onClick={()=>{if(update({plans:[draft,...plans.filter(t=>!same(t,draft))],draft:undefined})){select(draft.id);setDay("");go("coach");ask({plan:draft})}}}>Save and Review Sharing</button>
    </>}
    {live&&page==="session"&&active&&<>
      <h2 className="core-h2">{active.name} · {target(active)}</h2>
      <Entry heard={heard} busy={busy} key={which} x={active} until={book.rest??0} skip={()=>update({rest:0})} save={(name,load,reps)=>update({undoBatch:1,live:{...live,actual:[...live.actual,{index:which,name,load,reps,author:floor?live.plan.coach:live.plan.client}]},rest:Date.now()+active.rest*1000})}/>
      {live.plan.lifts.map((x,i)=>x.day===live.day&&<button className="chip" key={i} onClick={()=>{hear(null);pick(i);describe("")}}>{x.name} · {live.actual.filter(v=>v.index===i).length}/{x.sets}</button>)}
      <p>Logged · {logged} of {active.sets}</p><p>{active.cue}</p>
      {active.demo.startsWith("https://")&&<button className="chip" onClick={()=>describe(transcript?"":active.demo)}>{transcript?"Close Demo":"View Demo"}</button>}
      {transcript===active.demo&&transcript&&<><video controls preload="none" src={active.demo}/><p>{active.cue}</p></>}
      <details><summary>Technique and History</summary>
        {history(active.name,active.unit).length>0&&<strong className="training-best">Best · {Math.max(...history(active.name,active.unit).map(({a})=>a.load))} {active.unit}</strong>}
        {history(active.name,active.unit).map(({a,l},i)=><p key={i}>{l.time.slice(0,10)} · {a.load} {active.unit} × {a.reps}</p>)}</details>

      {live.actual.length>0&&<button className="chip" onClick={()=>update({undoBatch:1,live:{...live,actual:live.actual.slice(0,-(book.undoBatch||1))},rest:0})}>{(book.undoBatch??1)>1?"Undo Last Sets":"Undo Last Set"}</button>}
      <button className="btn btn-secondary" onClick={()=>go("sign")}>Review Session</button>
    </>}
    {page==="sign"&&live&&<>
      <Strip s={live}/><button className="chip" onClick={()=>{hear(null);go("session")}}>Keep Logging</button>
      {floor?<button className="btn btn-secondary" onClick={()=>ask({plan:live.plan,session:live})}>Send Unsigned Draft</button>:
        <button className="btn btn-secondary" onClick={()=>{
          if(book.coaching)return;
          const s={...live,signed:live.plan.client,time:new Date().toISOString()};
          if(update({logs:[s,...book.logs],live:undefined,rest:0,plans:plans.some(v=>same(v,s.plan))?plans:[s.plan,...plans]})){
            go("client");tell("Signed on "+s.time.slice(0,10)+" · Private until shared.");
          }
        }}>Sign as {live.plan.client} · {todayISO()}</button>}
    </>}
    </div>
  </div>;
}
