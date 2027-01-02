import {expect,it} from "vitest";
import {parsePlan,trend,publicCopy,definition,readPackage,ready,replacePlan,shown,standing,type Session} from "./coaching";

const x=parsePlan("Monday,Bench Press,2,8-10,100,lb,90,5,bench,private,swap,https://private")[0]!;
const plan={id:"week",client:"Athlete",coach:"Trainer",date:"2026-12-20",lifts:[x],lighter:false};
const log=(reps:number,id:string):Session=>({id,plan,day:x.day,time:"2026-12-20",signed:plan.client,actual:[0,1].map(()=>({index:0,name:x.name,author:plan.coach,reps,load:x.load}))});
// 31 December 2026: Build a Week's own example ("Monday Squat 3 by 8 at 90 pounds") came back marked not ready, because it names no step.
it("a lift said the way the page asks for it is ready, with the usual rest and step in their boxes to change",()=>{
  const said=parsePlan("Monday Squat 3 by 8 at 90 pounds")[0]!;
  expect(said).toMatchObject({day:"Monday",name:"Squat",sets:3,low:8,high:8,load:90,unit:"lb",rest:90,step:5});
  expect(ready(said)).toBe(true);
  expect(parsePlan("Friday Row 4 sets of 6-8 at 60 kilos rest 120 seconds")[0]).toMatchObject({name:"Row",sets:4,low:6,high:8,load:60,unit:"kg",rest:120,step:2.5});
  // Nothing is filled in for a line that is not a whole lift.
  expect(parsePlan(",")[0]).toMatchObject({rest:-1,step:0});
});
it("keeps missing units unresolved and preserves unknown exercises",()=>{
  expect(ready(x)).toBe(true);
  expect(x.kind).toBe("Compound");
  expect(ready(parsePlan("Monday,Custom,2,8,90,,40")[0]!)).toBe(false);
  expect(parsePlan("Monday Custom 2 by 8 at 90 pounds rest 40 seconds")[0]).toMatchObject({kind:"",unit:"lb",rest:40,sets:2,load:90});
});
it("only proposes increases from comparable signed work",()=>{
  const a=log(10,"a"),b=log(10,"b");
  expect(trend([a],plan,0,1).step).toBe(true);
  for(const other of [{...b,signed:""},{...b,actual:[]},{...b,plan:{...plan,id:"next"}}]){
    expect(trend([a,other],plan,0,2).step).toBe(false);
  }
  expect(trend([a,b],plan,0,2).step).toBe(true);
  expect(trend([log(6,"a"),log(7,"b")],plan,0,2).stall).toBe(true);
  expect(trend([log(6,"a"),log(9,"b")],plan,0,2).stall).toBe(false);
});
it("rejects malformed handoffs and strips private fields from templates",()=>{
  const session=log(8,"a");
  expect(readPackage(JSON.stringify({version:definition,plan,session})).session).toEqual(session);
  expect(()=>readPackage(JSON.stringify({version:definition,plan,session:{...session,signed:"Trainer"}}))).toThrow();
  expect(JSON.stringify(publicCopy(plan))).not.toMatch(/private|swap|Trainer|Athlete|Monday|2026/);
});

// THE DESK'S PICKS (Dave, 18 December 2026, in the build by the ruling of 22 December).
it("counts one or two good logs per lift, two unless the coach says (step B)",()=>{
  const once={...plan,lifts:[{...x,steps:1}]};
  expect(trend([{...log(10,"a"),plan:once}],once,0).step).toBe(true);
  expect(trend([log(10,"a")],plan,0).step).toBe(false);
});
it("an amended log gives way to its signed version, and neither is lost (M088, fine:70)",()=>{
  const a=log(10,"a"),fix:Session={...log(8,"b"),amends:"a",done:a.time,time:"2026-12-22T15:10:00.000Z"};
  expect(standing([a,fix])).toEqual([fix]);
  expect(standing([a,{...fix,signed:""}]).map(l=>l.id)).toContain("a");
  expect(readPackage(JSON.stringify({version:definition,plan,session:fix})).session).toEqual(fix);
});
it("keeps the plan it replaces, dated, and other people's plans alone (fine:63)",()=>{
  const next={...plan,id:"next"},other={...plan,id:"o",client:"Someone Else"};
  const r=replacePlan([plan,other],undefined,next,"2026-12-23T09:00:00.000Z");
  expect(r.plans).toEqual([next,other]);
  expect(r.past).toEqual([{...plan,replaced:"2026-12-23T09:00:00.000Z"}]);
  expect(replacePlan(r.plans,r.past,next,"2026-12-24T09:00:00.000Z").past).toEqual(r.past);
});
it("shows a weight in the client's unit with the number as written beside it (fine:65)",()=>{
  expect(shown(100,"lb","lb")).toBe("100 Lb");
  expect(shown(100,"kg","lb")).toBe("220.5 Lb (100 Kg)");
});
