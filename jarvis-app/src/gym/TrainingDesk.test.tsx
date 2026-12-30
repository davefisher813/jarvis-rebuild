// @vitest-environment jsdom
import {it,expect} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import "@testing-library/jest-dom";
import TrainingDesk from "./TrainingDesk";
import {parsePlan} from "./coaching";

it("keeps the target fixed, restores actuals, and never signs the coach’s draft",()=>{
  const owner="training-test";
  const key="haigen.training.v1."+owner;
  const plan={id:"week",client:"Athlete",coach:"Trainer",date:"2026-12-20",lifts:parsePlan("Monday,Bench Press,2,8-10,100,lb,90,5"),lighter:false};
  localStorage.setItem(key,JSON.stringify({plans:[plan],logs:[],copies:[],count:2}));
  const view=()=>render(<TrainingDesk owner={owner} back={()=>{}}/>);
  const click=(s:string)=>fireEvent.click(screen.getByText(s));
  const first=view();
  click("Permission Given · Start");
  fireEvent.click(screen.getByLabelText("Increase lb"));
  const book=()=>JSON.parse(localStorage.getItem(key)!);
  expect(book().live.actual).toHaveLength(0);
  click("Log Set");
  expect(book().live.actual[0]).toMatchObject({load:105,author:"Trainer"});
  expect(book().live.plan.lifts[0].load).toBe(100);
  first.unmount();
  const second=view();
  click("See It as a Client");
  fireEvent.click(screen.getByText(/Resume Monday/));
  click("Review Session");
  expect(screen.queryByText(/Sign as/)).toBeNull();
  click("Send Unsigned Draft");
  expect(screen.getByText("Approve and Share")).toBeTruthy();
  expect(book().logs).toEqual([]);
  second.unmount();
  localStorage.removeItem(key);
});

// DRAWING A (30 December 2026): one sentence, one filled button, and the rest as lines.
it("with no plan it says so, New Plan is the one filled button, and the other two doors are lines under More",()=>{
  const owner="empty-desk";
  localStorage.removeItem("haigen.training.v1."+owner);
  const view=render(<TrainingDesk owner={owner} back={()=>{}}/>);
  expect(screen.getByRole("heading",{level:1}).textContent).toBe("Coach and Client");
  expect(screen.getByText(/^No plans yet, so build a week/)).toBeTruthy();
  expect([...view.container.querySelectorAll(".btn-primary")].map(b=>b.textContent)).toEqual(["New Plan"]);
  expect([...view.container.querySelectorAll(".wl-lift b")].map(b=>b.textContent)).toEqual(["Open a Training File","See It as a Client"]);
  const input=screen.getByLabelText("Training File") as HTMLInputElement;
  let opened=0;input.click=()=>{opened++};
  fireEvent.click(screen.getByText("Open a Training File"));
  expect(opened).toBe(1);
  fireEvent.click(screen.getByText("See It as a Client"));
  expect(screen.getByRole("heading",{level:1}).textContent).toBe("My Training");
  fireEvent.click(screen.getByText("See It as a Coach"));
  fireEvent.click(screen.getByText("New Plan"));
  expect(screen.getByRole("heading",{level:1}).textContent).toBe("Build a Week");
  view.unmount();
});
it("a file that is not a plan says so and changes nothing",async()=>{
  const {view,book}=open("bad-file",{});
  fireEvent.change(screen.getByLabelText("Training File"),{target:{files:[new File(["{}"],"x.json",{type:"application/json"})]}});
  expect(await screen.findByText("Choose a valid HAiGEN training file.")).toBeTruthy();
  expect(book().plans).toHaveLength(1);
  view.unmount();
});

// THE DESK'S PICKS (Dave, 18 December 2026, in the build by the ruling of 22 December).
const lifts=(s="Monday,Bench Press,2,8-10,100,lb,90,5")=>parsePlan(s);
const base=(over={})=>({id:"week",client:"Athlete",coach:"Trainer",date:"2026-12-20",lifts:lifts(),lighter:false,...over});
function open(owner:string,book:object){
  const key="haigen.training.v1."+owner;
  localStorage.setItem(key,JSON.stringify({plans:[base()],logs:[],copies:[],count:2,...book}));
  const view=render(<TrainingDesk owner={owner} back={()=>{}}/>);
  return {view,book:()=>JSON.parse(localStorage.getItem(key)!),click:(s:string|RegExp)=>fireEvent.click(screen.getByText(s))};
}
const log=(id:string,reps:number,over={})=>({id,plan:base(),day:"Monday",signed:"Athlete",time:"2026-12-2"+id+"T15:10:00.000Z",actual:[0,1].map(()=>({index:0,name:"Bench Press",load:100,reps,author:"Athlete"})),...over});

it("asks once, before the first session: a sample, the coach's name, every shared and private field (signup B, M089, fine:74)",()=>{
  const {book,click,view}=open("consent",{});
  click("See It as a Client");
  click("Start");
  expect(screen.getByText("Trainer Sees")).toBeTruthy();
  expect(screen.getByText("Every Set, Its Weight and Reps")).toBeTruthy();
  expect(screen.getByText("Stays Private")).toBeTruthy();
  expect(book().live).toBeUndefined();
  click("Keep My Log Private and Start");
  expect(book().live.day).toBe("Monday");
  expect(Object.values(book().consent)).toMatchObject([{shares:false}]);
  view.unmount();
});
it("an amended log signs as a new version with its time, the original kept (M088, fine:69, fine:70)",()=>{
  const {book,click,view}=open("amend",{logs:[log("1",8)]});
  click("See It as a Client");
  click("Amend");
  fireEvent.click(screen.getAllByText("Remove Set")[0]!);
  click("Review Session");
  click("Sign New Version");
  expect(book().logs).toHaveLength(2);
  expect(book().logs[1]).toEqual(log("1",8));
  expect(book().logs[0]).toMatchObject({amends:"1",done:log("1",8).time,signed:"Athlete"});
  expect(book().logs[0].actual).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toMatch(/^Signed [A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M/);
  view.unmount();
});
it("prescribes in plain words beside the client's history, and names what changed before the whole week (M085, publish B)",()=>{
  const draft=base({id:"next",date:"2026-12-27",lifts:lifts("Monday,Bench Press,2,8-10,105,lb,90,5\nMonday,Back Squat,3,5,200,lb,90,5")});
  const {book,click,view}=open("publish",{plans:[base({lifts:lifts("Monday,Bench Press,2,8-10,100,lb,90,5\nMonday,Curl,2,10,30,lb,60,5")})],logs:[log("1",10)],draft});
  click("Resume Draft");
  expect(screen.getAllByLabelText("Lowest Reps")).toHaveLength(2);
  expect(screen.queryByLabelText("low")).toBeNull();
  expect(screen.getByText(/Asked 2 × 8–10 · 100 Lb · Done 100 Lb × 10, 10$/)).toBeTruthy();
  fireEvent.change(screen.getAllByLabelText("Step Up After")[0]!,{target:{value:"1"}});
  expect(book().draft.lifts[0].steps).toBe(1);
  click("Review Week");
  expect(screen.getByText("Removed").parentElement!.textContent).toContain("Curl");
  expect(screen.getByText("Added").parentElement!.textContent).toContain("Back Squat");
  expect(screen.getByText("Changed").parentElement!.textContent).toContain("100 Lb → 2 × 8–10 · 105 Lb");
  expect(screen.getByText("To Athlete · Starts Dec 27")).toBeTruthy();
  click("Send");
  expect(book().past).toMatchObject([{id:"week"}]);
  expect(screen.getByText("Earlier Plans · 1")).toBeTruthy();
  view.unmount();
});
it("flags the one decision a client waits on, once, and Repeat answers it (queue A, stall B)",()=>{
  const {click,view}=open("queue",{logs:[log("1",6),log("2",7)]});
  expect(screen.getAllByText("Two Below Target",{selector:".training-flag"})).toHaveLength(1);
  // AMENDED 30 December 2026 (drawing A): the client is the line's name, with when it starts, the days done and the one flag under it.
  const line=screen.getByText("Two Below Target",{selector:".training-flag"}).closest(".wl-lift")!;
  expect(line.querySelector("b")!.textContent).toBe("Athlete");
  expect([...line.querySelectorAll(".fact")].map(f=>f.textContent)).toEqual(expect.arrayContaining(["Starts Dec 20","1 of 1 Day","Two Below Target"]));
  click("Repeat");
  expect(screen.queryByText("Two Below Target",{selector:".training-flag"})).toBeNull();
  view.unmount();
});
it("draws asked and done for each week, and the client's own unit (fine:65)",()=>{
  const now=new Date().toISOString();
  const {book,click,view}=open("chart",{logs:[log("1",10,{time:now})]});
  expect(screen.getByLabelText("Week 8 asked")).toHaveAttribute("value","100");
  expect(screen.getByLabelText("Week 8 done")).toHaveAttribute("value","100");
  click("Kg");
  expect(book().units).toEqual({Athlete:"kg"});
  expect(screen.getAllByText(/45\.4 Kg \(100 Lb\)/).length).toBeGreaterThan(0);
  view.unmount();
});
it("a stall answered while a draft is open goes to that lift's own row, wherever the draft moved it",async()=>{
  const draft=base({id:"next",lifts:lifts("Monday,Back Squat,3,5,200,lb,90,5\nMonday,Bench Press,2,8-10,100,lb,90,5")});
  const {click,view}=open("moved",{logs:[log("1",6),log("2",7)],draft});
  click("Edit Target");
  await new Promise(r=>requestAnimationFrame(()=>r(null)));
  expect(document.activeElement?.id).toBe("Edit Target1");
  view.unmount();
});

// 10/10 ITEM 24 (Astra): "Coach prescribes three sets. Client does two and swaps an exercise offline. Reconnect. Both see the correct
// difference, no invented third set. Revocation stops new access. A plan edit cannot rewrite history."
import {readPackage,definition,replacePlan,type Session,type Plan} from "./coaching";
const two=()=>parsePlan("Monday,Back Squat,3,8,100,lb,90,5;Monday,Leg Press,3,10,200,lb,90,10");
const asked=():Plan=>({id:"wk1",client:"Athlete",coach:"Trainer",date:"2026-12-20",lifts:two(),lighter:false});
const did=():Session=>({id:"s1",plan:asked(),day:"Monday",signed:"Athlete",time:"2026-12-21T15:10:00.000Z",actual:[
  {index:0,name:"Back Squat",load:100,reps:8,author:"Athlete"},{index:0,name:"Back Squat",load:100,reps:8,author:"Athlete"},
  // The press was taken: he did hack squats in its place, and they are filed against the lift they stood in for.
  ...[10,10,10].map(reps=>({index:1,name:"Hack Squat",load:180,reps,author:"Athlete"}))]});

it("three asked, two done and a swap: the file that crosses says exactly that on both phones, and no third set is invented",()=>{
  // The crossing: what the client's phone writes is what the coach's phone reads, or it is refused whole.
  const crossed=readPackage(JSON.stringify({version:definition,plan:asked(),session:did()})).session!;
  expect(crossed.actual.filter(a=>a.index===0)).toHaveLength(2);
  for(const owner of ["client-phone","coach-phone"]){
    const {view}=open(owner,{plans:[asked()],logs:[crossed]});
    if(owner==="client-phone")fireEvent.click(screen.getByText("See It as a Client"));
    // The same session may be drawn in more than one place on a page; each drawing must say the same thing.
    const drawn=screen.getAllByText("2 of 2 Movements Differ").length;
    expect(drawn).toBeGreaterThan(0);
    // Asked three; exactly two squat lines are drawn as done in each, never a third.
    expect(screen.getAllByText(/^Back Squat · 100 Lb × 8 · Athlete$/)).toHaveLength(2*drawn);
    expect(screen.getAllByText(/^Hack Squat · 180 Lb × 10 · Athlete$/)).toHaveLength(3*drawn);
    expect(screen.queryByText("No sets logged")).toBeNull();
    view.unmount();
  }
});

it("a plan edit cannot rewrite history: the signed session keeps the plan it was done against",()=>{
  const log=did();
  const next:Plan={...asked(),id:"wk2",lifts:parsePlan("Monday,Back Squat,5,5,140,lb,120,5")};
  const {plans,past}=replacePlan([asked()],[],next,"2026-12-22T09:00:00.000Z");
  expect(plans[0]!.lifts[0]).toMatchObject({sets:5,load:140});
  // The old plan is kept with the day it was replaced, and the log still says three were asked at 100.
  expect(past[0]).toMatchObject({id:"wk1",replaced:"2026-12-22T09:00:00.000Z"});
  expect(log.plan.lifts[0]).toMatchObject({sets:3,load:100});
  // A file whose session points at a lift the plan it carries does not have is refused, so a log cannot be re-pointed at a new plan.
  expect(()=>readPackage(JSON.stringify({version:definition,plan:next,session:{...log,plan:next}}))).toThrow();
});

it("revocation stops new access: Stop Sharing closes the only door a session leaves by, and says what was already sent stays sent",()=>{
  const {book,click,view}=open("revoke",{plans:[asked()],logs:[did()],consent:{[JSON.stringify(["Athlete","Trainer"])]:{at:"2026-12-20T10:00:00.000Z",shares:true}}});
  click("See It as a Client");
  click("Stop Sharing With Trainer");
  expect(Object.values(book().consent)).toMatchObject([{shares:false}]);
  expect(screen.getByText("Sharing Stopped · Sessions Already Sent Stay With Trainer")).toBeTruthy();
  expect(screen.getByText(/^Not Sharing With Trainer/)).toBeTruthy();
  expect(screen.queryByText("Stop Sharing With Trainer")).toBeNull();
  view.unmount();
});
