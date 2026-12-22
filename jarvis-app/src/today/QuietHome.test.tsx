// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NotesProvider, useChat, useTasks } from "../data/NotesProvider";
import { storeFor } from "../chat/tools/useChatTools";
import { hashPayload } from "../substrate/canonical";
import type { Json } from "../substrate/contracts";
import QuietHome from "./QuietHome";
import HomeTalk from "./HomeTalk";

vi.mock("../substrate/flags", async orig => {
  const real = await orig<typeof import("../substrate/flags")>();
  return { ...real, flagOn: (f: Parameters<typeof real.flagOn>[0]) => f === "chat_tools_v1" || real.flagOn(f) };
});
const doors = { visit: vi.fn(), full: vi.fn(), focus: vi.fn() };
const props = { doors, date:"Friday, December 18", now:new Date(2026,11,18,9), time:"09:00", name:"Dave", event:vi.fn(),
  events: ["13:30","07:00","11:00"].map(start => ({id:start,data:{category:"",date:"2026-12-18",start,
    travelMin:25,title:start === "11:00" ? "Dentist" : "Call"}})) };

it("shows the current account's next event and the expanded decision stack, and never approves by navigation", async () => {
  const store = storeFor("quiet-a");
  const first = await store.open("create_task",{kind:"create_task", text:"Call Henry"});
  await store.open("capture_decision",{kind:"capture_decision",decision:"Choose a venue"});
  render(<NotesProvider userId="quiet-a"><QuietHome {...props}/></NotesProvider>);
  expect(screen.getByRole("heading",{name:"Good morning, Dave."})).toBeTruthy();
  // The Briefing is plain lines on the page (Alfred, 22 December 2026): the event is the line, its times are the facts under it.
  const coming = screen.getByText("Coming Up at 11:00 AM").closest("button");
  expect(coming?.textContent).toContain("Dentist");
  expect(coming?.textContent).toContain("Leave by 10:35 AM");
  expect(screen.getByText("Choose a venue")).toBeTruthy();
  expect(screen.getAllByText("Review")).toHaveLength(2);
  fireEvent.click(screen.getAllByText("Review")[0]!);
  expect(doors.visit).toHaveBeenCalledWith("chat");
  fireEvent.click(screen.getAllByText("Not now")[0]!);
  expect(screen.getAllByText("Review")).toHaveLength(1);
  expect(first.state).toBe("open");
  fireEvent.click(screen.getByText(/See permissions/));
  expect(screen.getByText("My Task Inbox")).toBeTruthy();
  expect(store.limits.remaining).toBe(0);
  fireEvent.click(screen.getByText("Done"));
  await screen.findByText("No actions recorded yet.");
});

it("reverses the exact saved inbox change once and keeps its reversal", async () => {
  let chat!: ReturnType<typeof useChat>;
  let tasks!: ReturnType<typeof useTasks>;
  function Services(){chat=useChat();tasks=useTasks();return null;}
  const tree = (ready:boolean) => <NotesProvider userId="quiet-b"><Services/>{ready && <QuietHome {...props}/>}</NotesProvider>;
  const view = render(tree(false));
  const task = await tasks.createTask("Call Henry",{category:""});
  if (!task) throw new Error("Fixture task missing");
  const version = await hashPayload(1, await tasks.task(task) as unknown as Json);
  await chat.append({role:"user",text:"Check today",reads:["get_schedule"]});
  await chat.append({role:"jarvis",text:"Added: Call Henry",provenance:{kind:"action",operation:{id:"r1",tool:"create_task",state:"saved"},inverse:{task,version,effect:"add"}}});
  view.rerender(tree(true));
  const undo = await screen.findByText("Undo");
  fireEvent.click(screen.getByText("View all 2"));
  expect(screen.getByText("Read · get schedule")).toBeTruthy();
  fireEvent.click(undo);
  fireEvent.click(undo);
  await waitFor(()=>expect(screen.queryByText("Undo")).toBeNull());
  expect(await tasks.task(task)).toBeNull();
  expect((await chat.list()).filter(m=>m.data.provenance?.operation?.state==="undone")).toHaveLength(1);
});
it("submits a typed turn only on Send, and the mic never submits",()=>{
  const mic = vi.fn(), send=vi.fn();
  render(<HomeTalk mic={mic} send={send}/>);
  fireEvent.click(screen.getByLabelText("Voice capture"));
  expect(mic).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"What's next?"}});
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("Send"));
  expect(send).toHaveBeenCalledWith("What's next?");
});
