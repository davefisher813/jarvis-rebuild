import { STARTER_EXERCISES } from "./starterLibrary";

export interface Lift {
  day:string; name:string; sets:number; low:number; high:number; load:number; unit:string;
  rest:number; step:number; muscle:string; kind:string; equipment:string; cue:string; demo:string; swaps:string;
}
export interface Plan { id:string; client:string; coach:string; date:string; lifts:Lift[]; lighter:boolean }
export interface Actual { index:number; name:string; load:number; reps:number; author:string }
export interface Session { plan:Plan; day:string; actual:Actual[]; signed:string; time:string; id:string }
export const definition = "20261220.1";
export const library = (name:string) => STARTER_EXERCISES.find(x=>x.name.toLowerCase()===name.trim().toLowerCase());
export function classify(name:string) {
  const found=library(name);
  return {muscle:found?.primary??"", kind:found && /squat|deadlift|bench press|overhead press|row\b|lunge|pull.up|chin.up|push.up|leg press|dip\b/i.test(name)?"Compound":""};
}
export function parsePlan(text:string):Lift[] {
  return text.trim().split(/[;\n]+/).filter(x=>x.trim()).map(line=>{
    const [day="",name="",sets="",reps="",load="",unit="",rest="",step="",equipment="",cue="",swaps="",demo=""]=line
      .replace(/^(\w+)\s*:?\s+(.+?)\s+(\d+)\s*(?:x|sets? of|by)\s*(\d+(?:-\d+)?)\s*(?:reps? )?(?:at )?([\d.]+)\s*(kg|lb|pounds?|kilos?)\s*(?:rest )?(\d+)\s*(?:s|seconds?)?$/i,"$1,$2,$3,$4,$5,$6,$7")
      .split(/[,\t]/).map(s=>s.trim());
    const [low="",high=low]=reps.split("-");
    return {day,name,sets:+sets,low:+low,high:+high,load:load?+load:-1,unit:unit.toLowerCase().replace(/^pounds?$/,"lb").replace(/^kilos?$/,"kg"),
      rest:rest?+rest:-1,step:+step||0,equipment,cue,swaps,demo,...classify(name)};
  });
}
const valid=(v:number,min:number,max:number)=>Number.isFinite(v)&&v>=min&&v<=max;
export function ready(x:Lift){
  return !!x.day.trim()&&!!x.name.trim()&&["kg","lb"].includes(x.unit)&&valid(x.load,0,5000)&&valid(x.step,.01,500)
    &&[x.sets,x.low,x.high,x.rest].every(Number.isInteger)&&valid(x.sets,1,100)&&valid(x.low,1,999)&&valid(x.high,x.low,999)&&valid(x.rest,0,3600);
}
export function trend(logs:Session[], plan:Plan,index:number,count:number) {
  const x=plan.lifts[index]!;
  const rows=logs.filter(l=>l.signed&&l.plan.id===plan.id&&l.day===x.day&&JSON.stringify(l.plan.lifts[index])===JSON.stringify(x))
    .map(l=>({l,sets:l.actual.filter(a=>a.index===index&&a.name===x.name)})).filter(r=>r.sets.length)
    .sort((a,b)=>b.l.time.localeCompare(a.l.time)).slice(0,2);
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
    !p.lifts.every((l:Lift)=>[l.day,l.name,l.unit,l.kind,l.muscle,l.cue,l.demo,l.swaps,l.equipment].every(str)&&ready(l)))throw Error();
  if(s&&(![s.day,s.id,s.signed,s.time].every(str)||!s.id||!p.lifts.some((x:Lift)=>x.day===s.day)||!Array.isArray(s.actual)||
    (s.signed&&(s.signed!==p.client||!Number.isFinite(Date.parse(s.time))))||
    !s.actual.every((a:Actual)=>Number.isInteger(a.index)&&p.lifts[a.index]?.day===s.day&&str(a.name)&&a.name.trim()&&[p.coach,p.client].includes(a.author)
      &&valid(a.load,0,5000)&&Number.isInteger(a.reps)&&valid(a.reps,1,999))))throw Error();
  return {plan:p,...(s?{session:{...s,plan:p}}:{})};
}
