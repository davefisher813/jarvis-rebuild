import {expect,it} from "vitest";
import {parsePlan,trend,publicCopy,definition,readPackage,ready,type Session} from "./coaching";

const x=parsePlan("Monday,Bench Press,2,8-10,100,lb,90,5,bench,private,swap,https://private")[0]!;
const plan={id:"week",client:"Athlete",coach:"Trainer",date:"2026-12-20",lifts:[x],lighter:false};
const log=(reps:number,id:string):Session=>({id,plan,day:x.day,time:"2026-12-20",signed:plan.client,actual:[0,1].map(()=>({index:0,name:x.name,author:plan.coach,reps,load:x.load}))});
it("keeps missing units and increments unresolved and preserves unknown exercises",()=>{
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
