// @vitest-environment jsdom
import { expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { FoundGroups } from "../chat/ChatMessageRow";
import { mailJobs, matchesMove, updateJobs } from "../email/MailJobs";
import { loadOverrides, moveReceipts, recordMove, reverseReceipt } from "../email/sections";
import { doneToday } from "./stackLife";
import { proofRows } from "./verifiedWork";
import type { TaskItem } from "../tasks/TasksService";

afterEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();});

it("keeps the thirteenth hit reachable and switches groups independently",()=>{
  const open=vi.fn();
  const hits=Array.from({length:13},(_,i)=>({id:String(i),kind:"task",label:"Entry "+i}));
  render(<FoundGroups hits={[...hits,{id:"14",kind:"note",label:"Agenda"}]} open={open}/>);
  expect(screen.queryByText("Entry 3")).toBeNull();
  fireEvent.click(screen.getByText("Show All 13"));
  fireEvent.click(screen.getByText("Entry 12"));
  expect(open).toHaveBeenCalledWith("task","12");
  fireEvent.click(screen.getByText("Note · 1"));
  expect(screen.getByText("Agenda")).toBeTruthy();
  expect(screen.queryByText("Entry 0")).toBeNull();
});

it("groups completed repeats by day, keeping the next date and excluding bills",()=>{
  const start=new Date("2026-12-19T00:00:00").getTime();
  const data={text:"Walk",done:false,recurrence:"daily",lastDone:"2026-12-19",due:"2026-12-20"};
  const tasks=[{id:"one",data},{id:"two",data:{...data,bill:{}}}] as unknown as TaskItem[];
  const samples=[-1,1,2].map(t=>({id:"one",t:start+t}));
  expect(doneToday(tasks,[...samples,{id:"two",t:start+3}],start,start+86400000)).toEqual([{id:"one",text:"Walk",next:data.due,count:2}]);
});

it("includes one verified save per job and no raw evidence",()=>{
  const check={work_item_id:"x",track:"software",stage:"verified",outcome:"reached",actor_display:"A",created_at:"2026-12-19",evidence:"Duplicate prevented. Private details"};
  const titles=new Map([["x","Record"]]);
  const rows=proofRows([check,check],titles);
  expect(rows).toHaveLength(1);
  expect(rows[0]!.facts).toEqual(["Verified by A","Stopped a duplicate."]);
  expect(proofRows([{...check,outcome:"failed"}],titles)).toEqual([]);
  expect(proofRows([{...check,evidence:"Maybe a duplicate"}],titles)[0]!.facts).toHaveLength(1);
});

it("rejects stale section Undo and reverses only the latest move",()=>{
  const row={id:"m",subject:"Meeting",from_name:"A",from_address:"a"};
  recordMove("u",row,"money");
  const first=moveReceipts("u")[0]!;
  recordMove("u",row,"schedule");
  expect(reverseReceipt("u",first)).toBe(false);
  const latest=moveReceipts("u")[0]!;
  expect(reverseReceipt("u",latest)).toBe(true);
  expect(loadOverrides("u").m).toBe("money");
  expect(reverseReceipt("u",latest)).toBe(false);
});

it("keeps one receipt per mailbox job and retires only the reversed message",()=>{
  expect(matchesMove("archive",["INBOX"])).toBe(false);
  expect(matchesMove("trash",["TRASH"])).toBe(true);
  updateJobs("a",["first","second"],"archive");
  expect(mailJobs("b")).toEqual([]);
  expect(mailJobs("a")).toHaveLength(1);
  updateJobs("a",["first"]);
  expect(mailJobs("a")[0]!.ids).toEqual(["second"]);
});
