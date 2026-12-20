// @vitest-environment jsdom
import {it,expect,vi} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import TrainingDesk from "./TrainingDesk";
import {parsePlan} from "./coaching";
const voice=vi.hoisted(()=>({words:"225 pounds for 8 reps."}));
vi.mock("../shared/useDictation",()=>({
  useDictation:({onText}:{onText:(words:string,end:boolean)=>void})=>({
    supported:true,status:"idle",start:()=>onText(voice.words,true),
  }),
}));
it("keeps the mic in sight, fills actuals and preserves the prescription",()=>{
  const owner="voice-training";
  const key="haigen.training.v1."+owner;
  const plan={id:"week",client:"Athlete",coach:"Trainer",date:"2026-12-20",lifts:parsePlan("Monday,Bench Press,2,8-10,100,lb,90,5"),lighter:false};
  localStorage.setItem(key,JSON.stringify({plans:[plan],logs:[],copies:[],count:2}));
  const view=render(<TrainingDesk owner={owner} back={()=>{}}/>);
  const click=(s:string)=>fireEvent.click(screen.getByText(s));
  click("Permission Given · Start");
  expect(screen.getByText("Speak Set").closest("details")).toBeNull();
  voice.words="100 kg for 8";
  click("Speak Set");
  expect((screen.getByText("Log Set") as HTMLButtonElement).disabled).toBe(true);
  voice.words="225 pounds for 8 reps.";
  click("Speak Set");
  expect(JSON.parse(localStorage.getItem(key)!).live.actual).toHaveLength(0);
  click("Log Set");
  const live=JSON.parse(localStorage.getItem(key)!).live;
  expect(live.actual[0]).toMatchObject({load:225,reps:8,author:"Trainer"});
  expect(live.plan.lifts[0].load).toBe(100);
  view.unmount();
  localStorage.removeItem(key);
});
