import { STARTER_EXERCISES } from "./starterLibrary";
import { COMPOUND_VERSION, JOINT_LABEL, suggestJoint } from "./compound";
import { inUnit } from "./measures";
const convertLoad=(w:number,from:string,to:string)=>inUnit("weight_reps",{w,r:1},from,to).w!;

export interface Lift {
  day:string; name:string; sets:number; low:number; high:number; load:number; unit:string;
  rest:number; step:number; muscle:string; kind:string; equipment:string; cue:string; demo:string; swaps:string;
  /** One good log or two before a step is offered (System Pick "step" B). Absent reads as two. */
  steps?:number;
  /** Which list "kind" was answered against (System Pick "compound" B). */
  kindVersion?:string;
}
export interface Plan { id:string; client:string; coach:string; date:string; lifts:Lift[]; lighter:boolean;
  /** When a newer plan for the same two people took its place (fine:63). */
  replaced?:string }
export interface Actual { index:number; name:string; load:number; reps:number; author:string }
export interface Session { plan:Plan; day:string; actual:Actual[]; signed:string; time:string; id:string;
  /** The signed log this one corrects, and when that work was done (M088, fine:70): the original stays beside it. */
  amends?:string; done?:string }
/** One hand-over of a signed session (fine:95, "Show viewers on each record"): who it was made for, when, and whether the phone's share sheet
 *  took it or a file was made on this phone. It is kept on the phone that sent it. It never says a file arrived or was opened: nothing knows that. */
export interface Sent { to:string; at:string; how:"shared"|"file" }
export const definition = "20261220.1";
export const library = (name:string) => STARTER_EXERCISES.find(x=>x.name.toLowerCase()===name.trim().toLowerCase());
export function classify(name:string) {
  const found=library(name);
  return {muscle:found?.primary??"", kind:suggestJoint(name)?JOINT_LABEL.compound:"",kindVersion:COMPOUND_VERSION};
}
/** A plan's columns in plain words, in the order the row draws them. */
export const FIELD:[keyof Lift,string][]=[["day","Day"],["name","Exercise"],["sets","Sets"],["low","Lowest Reps"],["high","Highest Reps"],["load","Weight"],["unit","Unit"],
  ["rest","Rest Seconds"],["step","Weight Step"],["steps","Step Up After"],["muscle","Muscle"],["kind","Movement"],["equipment","Equipment"],["cue","Cue"],["swaps","Alternatives"],["demo","Demo Link"]];
/** Two people, whatever the week. */
export const same=(a:Plan,b:Plan)=>a.client===b.client&&a.coach===b.coach;
/** The logs that stand: one that was amended gives way to its newer signed version. */
export const standing=(logs:Session[])=>logs.filter(l=>!logs.some(m=>m.signed&&m.amends===l.id));
export const doneAt=(l:Session)=>l.done??l.time;
/** A weight in the client's own unit, the number as written kept beside it (fine:65). */
export const unitWord=(unit:string)=>unit==="kg"?"Kg":unit==="lb"?"Lb":unit;
export const shown=(load:number,unit:string,want:string)=>unit===want||load<0?load+" "+unitWord(unit):convertLoad(load,unit,want)+" "+unitWord(want)+" ("+load+" "+unitWord(unit)+")";
/** "Dec 23, 2026, 3:10 PM": a signature carries its time (fine:69). */
export const stamp=(iso:string)=>iso.length>10?new Date(iso).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}):iso;
/** A newer plan goes in front and the one it replaces is kept with its dates (fine:63). */
export function replacePlan(plans:Plan[],past:Plan[]|undefined,plan:Plan,now:string):{plans:Plan[];past:Plan[]}{
  const old=plans.filter(x=>same(x,plan)&&x.id!==plan.id).map(x=>({...x,replaced:now}));
  return {plans:[plan,...plans.filter(x=>!same(x,plan))],past:[...old,...(past??[])]};
}
export function parsePlan(text:string):Lift[] {
  return text.trim().split(/[;\n]+/).filter(x=>x.trim()).map(line=>{
    const [day="",name="",sets="",reps="",load="",unit="",rest="",step="",equipment="",cue="",swaps="",demo=""]=line
      .replace(/^(\w+)\s*:?\s+(.+?)\s+(\d+)\s*(?:x|sets? of|by)\s*(\d+(?:-\d+)?)\s*(?:reps? )?(?:at )?([\d.]+)\s*(kg|lbs?|pounds?|kilos?)(?:,?\s*(?:rest )?(\d+)\s*(?:s|sec|seconds?)?)?\.?$/i,"$1,$2,$3,$4,$5,$6,$7")
      .split(/[,\t]/).map(s=>s.trim());
    const [low="",high=low]=reps.split("-");
    const u=unit.toLowerCase().replace(/^(?:pounds?|lbs)$/,"lb").replace(/^kilos?$/,"kg");
    // A lift said in the page's own example words was marked not ready: it names no weight step, and a rest is often left out too. Both open
    // on the usual number, in their own boxes, for the coach to change (31 December 2026).
    const whole=!!(name&&sets&&reps&&load&&u);
    return {day,name,sets:+sets,low:+low,high:+high,load:load?+load:-1,unit:u,
      rest:rest?+rest:whole?90:-1,step:+step||(whole?u==="kg"?2.5:5:0),equipment,cue,swaps,demo,...classify(name)};
  });
}
const valid=(v:number,min:number,max:number)=>Number.isFinite(v)&&v>=min&&v<=max;
export function ready(x:Lift){
  return !!x.day.trim()&&!!x.name.trim()&&["kg","lb"].includes(x.unit)&&valid(x.load,0,5000)&&valid(x.step,.01,500)
    &&[x.sets,x.low,x.high,x.rest].every(Number.isInteger)&&valid(x.sets,1,100)&&valid(x.low,1,999)&&valid(x.high,x.low,999)&&valid(x.rest,0,3600);
}
export function trend(logs:Session[], plan:Plan,index:number,count=plan.lifts[index]?.steps??2) {
  const x=plan.lifts[index]!;
  const rows=standing(logs).filter(l=>l.signed&&l.plan.id===plan.id&&l.day===x.day&&JSON.stringify(l.plan.lifts[index])===JSON.stringify(x))
    .map(l=>({l,sets:l.actual.filter(a=>a.index===index&&a.name===x.name)})).filter(r=>r.sets.length)
    .sort((a,b)=>doneAt(b.l).localeCompare(doneAt(a.l))).slice(0,2);
  const hit=rows.map(r=>r.sets.length>=x.sets&&r.sets.slice(0,x.sets).every(a=>a.load===x.load&&a.reps>=x.high));
  const missed=rows.every(r=>r.sets.length>=x.sets&&r.sets.slice(0,x.sets).some(a=>a.load<x.load||a.reps<x.low));
  return {rows,step:hit.length>=count&&hit.slice(0,count).every(Boolean),stall:rows.length===2&&missed};
}
export function publicCopy(p:Plan){
  return p.lifts.map(({name,sets,low,high,unit,load,rest,step,day})=>({
    day:1+Array.from(new Set(p.lifts.map(l=>l.day))).indexOf(day),exercise:library(name)?.name??"Custom movement",sets,low,high,unit,load,rest,step
  }));
}
export function readPackage(raw:string):{plan:Plan;session?:Session}{
  if(raw.length>500000) throw Error();
  const {version,plan:p,session:s}=JSON.parse(raw);
  const str=(v:unknown)=>typeof v==="string"&&v.length<1000;
  if(version!==definition||![p.id,p.client,p.coach,p.date].every(v=>str(v)&&v.trim())||!Number.isFinite(Date.parse(p.date))||
    typeof p.lighter!=="boolean"||!Array.isArray(p.lifts)||!p.lifts.length||p.lifts.length>200||
    !p.lifts.every((l:Lift)=>[l.day,l.name,l.unit,l.kind,l.muscle,l.cue,l.demo,l.swaps,l.equipment].every(str)&&(l.steps===undefined||l.steps===1||l.steps===2)&&ready(l)))throw Error();
  if(s&&(![s.day,s.id,s.signed,s.time].every(str)||!s.id||!p.lifts.some((x:Lift)=>x.day===s.day)||!Array.isArray(s.actual)||
    ![s.amends??"",s.done??""].every(str)||(s.done&&!Number.isFinite(Date.parse(s.done)))||
    (s.signed&&(s.signed!==p.client||!Number.isFinite(Date.parse(s.time))))||
    !s.actual.every((a:Actual)=>Number.isInteger(a.index)&&p.lifts[a.index]?.day===s.day&&str(a.name)&&a.name.trim()&&[p.coach,p.client].includes(a.author)
      &&valid(a.load,0,5000)&&Number.isInteger(a.reps)&&valid(a.reps,1,999))))throw Error();
  return {plan:p,...(s?{session:{...s,plan:p}}:{})};
}

// WHO HOLDS A RECORD (fine:95), AS FAR AS THIS PHONE KNOWS. A session leaves only as a file he sends himself (his picks M085 to M089), so the
// only viewer a record can have is the person a file of it was made for. What is said is what happened here: the share sheet took it, or a
// file was made. Never "seen", "opened" or "delivered".
export function sentLine(list:Sent[]|undefined):string{
  if(!list?.length)return "Only on This Phone";
  const last=list[list.length-1]!;
  const first=(last.how==="shared"?"Handed to Your Share Sheet for ":"File Made for ")+last.to+" · "+stamp(last.at);
  return list.length>1?first+" · "+list.length+" Times":first;
}
/** The signed sessions of one client and coach that were handed over, newest first: what a coach already holds when sharing stops (fine:75). */
export function handedOver(sent:Record<string,Sent[]>|undefined,logs:Session[],plan:Plan):Session[]{
  return logs.filter(l=>same(l.plan,plan)&&!!sent?.[l.id]?.length).sort((a,b)=>b.time.localeCompare(a.time));
}
/** The receipt under Stop Sharing (fine:75, "Revoke future access and show receipt"): what stopped, and what stays where it already went. */
export function stopReceipt(sent:Record<string,Sent[]>|undefined,logs:Session[],plan:Plan):string{
  const n=handedOver(sent,logs,plan).length;
  if(!n)return "No Session Was Handed Over · "+plan.coach+" Holds Nothing From This Phone";
  return (n===1?"1 Session":n+" Sessions")+" Already Handed Over "+(n===1?"Stays":"Stay")+" With "+plan.coach+" · Nothing New Is Sent";
}
