// @vitest-environment jsdom
import {it,expect} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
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
