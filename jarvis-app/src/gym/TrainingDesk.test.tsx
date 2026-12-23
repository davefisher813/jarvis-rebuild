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
  click("Client View");
  fireEvent.click(screen.getByText(/Resume Monday/));
  click("Review Session");
  expect(screen.queryByText(/Sign as/)).toBeNull();
  click("Send Unsigned Draft");
  expect(screen.getByText("Approve and Share")).toBeTruthy();
  expect(book().logs).toEqual([]);
  second.unmount();
  localStorage.removeItem(key);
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
  click("Client View");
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
  click("Client View");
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
  expect(screen.getAllByText(/Athlete · Dec 20 · 1\/1 Days/).length).toBe(1);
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
