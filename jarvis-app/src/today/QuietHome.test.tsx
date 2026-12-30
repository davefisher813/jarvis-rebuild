// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { useEffect } from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NotesProvider, useChat, useTasks } from "../data/NotesProvider";
import { storeFor } from "../chat/tools/useChatTools";
import { hashPayload } from "../substrate/canonical";
import type { Json } from "../substrate/contracts";
import { askDayPanel } from "./dayPanels";
import QuietHome from "./QuietHome";
import { Needs } from "./Remodel";
import { useAskNeeds } from "../chat/askNeeds";
import { hearOpen, takeOpen } from "../chat/askOpen";
import { askThread } from "../chat/aboutRecord";

vi.mock("../substrate/flags", async orig => {
  const real = await orig<typeof import("../substrate/flags")>();
  return { ...real, flagOn: (f: Parameters<typeof real.flagOn>[0]) => f === "chat_tools_v1" || real.flagOn(f) };
});
const doors = { visit: vi.fn(), full: vi.fn(), focus: vi.fn() };
const props = { doors, date:"Friday, December 18", now:new Date(2026,11,18,9), time:"09:00", name:"Dave", event:vi.fn(),
  events: ["13:30","07:00","11:00"].map(start => ({id:start,data:{category:"",date:"2026-12-18",start,
    travelMin:25,title:start === "11:00" ? "Dentist" : "Call"}})) };

// THE CARDS ARE LINES OF HIS CONVERSATIONS NOW (26 December 2026), and each one still open is a line here: the same record, in whichever chat it stands.
// (Until then they were held by the phone that drew them, and this page read that phone's own store.)
const card = (title: string, about: string, over: object = {}) => ({ role: "jarvis" as const, text: title, provenance: { kind: "records" as const,
  ask: { kind: "approval" as const, state: "open" as const, at: Date.now(), title, act: JSON.stringify({ kind: "create_task", text: about, due: null, priority: null }), ...over } } });
const list = (limit: number, more?: object) => <Listed limit={limit} {...more} />;
function Listed(p: { limit: number }) { return <Needs {...p} asks={useAskNeeds()} tasks={[]} open={() => {}} owner="local" hub={() => {}} more={() => {}} />; }

it("shows the current account's next event and every card waiting in his conversations, and never approves by navigation", async () => {
  let chat!: ReturnType<typeof useChat>;
  const Grab = () => { chat = useChat(); return null; };
  const v = render(<NotesProvider userId="quiet-a"><Grab/></NotesProvider>);
  const first = await chat.append(card("Save This Task?", "Call Henry"));
  await chat.in("chat-two").append(card("Save This Task?", "Book the van"));
  // One nothing is lost by, and one already answered, are not waiting on him.
  await chat.append(card("What Did You Mean?", "asdf", { kind: "question", quiet: true }));
  await chat.append(card("Save This Task?", "Old one", { state: "declined" }));
  v.rerender(<NotesProvider userId="quiet-a"><Grab/><QuietHome {...props} needs={list}/></NotesProvider>);
  expect(screen.getByRole("heading",{level:1,name:"Needs You"})).toBeTruthy();
  expect(document.querySelector(".core-hero")!.textContent).toContain("Good morning, Dave.");
  // The Briefing is plain lines on the page (Alfred, 22 December 2026): the event is the line, its times are the facts under it.
  const coming = screen.getByText("Coming Up at 11:00 AM").closest("button");
  expect(coming?.textContent).toContain("Dentist");
  expect(coming?.textContent).toContain("Leave by 10:35 AM");
  const line = await screen.findByText("Call Henry");
  expect(line.closest("button")!.textContent).toBe("Save This Task?Call Henry");
  expect(screen.getByText("Book the van")).toBeTruthy();
  expect(screen.queryByText("asdf")).toBeNull();
  expect(screen.queryByText("Old one")).toBeNull();
  // The page's sentence, and the mark on the menu, count what is drawn.
  expect(document.querySelector(".core-hero")!.textContent).toContain("Two things need you.");
  const opened: string[] = [], stop = hearOpen(() => { const id = takeOpen(() => true); if (id) opened.push(id); });
  fireEvent.click(line.closest("button")!);
  stop();
  // A tap goes to that card, in the conversation. It answers nothing.
  expect(opened).toEqual([first]);
  expect(askThread()).toBeNull();
  expect((await chat.asks()).map((m) => m.data.provenance!.ask!.state)).toEqual(["open", "open"]);
  fireEvent.click(screen.getByText("Book the van").closest("button")!);
  expect(askThread()).toBe("chat-two");
  takeOpen(() => true);
  // Answered in the conversation, here or on his other device, it is gone from here and from the count.
  const was = (await chat.asks())[0]!;
  await act(async () => { await chat.revise(was.id, "Added: Call Henry", { kind: "records", ask: { ...was.data.provenance!.ask!, state: "done" } }); });
  await waitFor(() => expect(screen.queryByText("Save This Task?Call Henry")).toBeNull());
  await waitFor(() => expect(document.querySelector(".core-hero")!.textContent).toContain("One thing needs you."));
  act(() => askDayPanel("tools"));
  expect(screen.getByText("My Task Inbox")).toBeTruthy();
  expect(storeFor("quiet-a").limits.remaining).toBe(0);
  fireEvent.click(screen.getByText("Done"));
  await waitFor(() => expect(screen.queryByText("My Task Inbox")).toBeNull());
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
  // His picks W2 and W4: the first three results stand here without a tap. What was only looked at is on the record, behind View All.
  expect(screen.queryByText("Read · get schedule")).toBeNull();
  fireEvent.click(screen.getByText("View all 2"));
  expect(screen.getByText("Read · get schedule")).toBeTruthy();
  fireEvent.click(undo);
  fireEvent.click(undo);
  await waitFor(()=>expect(screen.queryByText("Undo")).toBeNull());
  expect(await tasks.task(task)).toBeNull();
  expect((await chat.list()).filter(m=>m.data.provenance?.operation?.state==="undone")).toHaveLength(1);
});

// 10/10 ITEM 18 (Astra: "Show the conflict first ... one lead ... explain why now"). The page's opening sentence names one thing to start
// with: a collision when there is one, then the list's own most pressing line, then his next task (his Today pick, "one next action").
it("the opening sentence leads with a collision, then the list's most pressing line, then his next task", () => {
  const first = { title: "File the Permit", open: vi.fn() };
  const hero = () => document.querySelector(".core-hero")!.textContent ?? "";
  const quiet = { ...props, events: [] as typeof props.events, first };
  const a = render(<NotesProvider userId="quiet-lead"><QuietHome {...quiet} /></NotesProvider>);
  expect(hero()).toContain("Start with File the Permit.");
  a.unmount();

  // The list hands up something more pressing than a task: it is named instead.
  const open = vi.fn();
  // The list tells the page once, as the real one does: from an effect keyed to the line, never on every draw.
  function Lead({ tell }: { tell: (l: { title: string; open: () => void } | null) => void }) { useEffect(() => { tell({ title: "Send the Invoice Now or Friday?", open }); }, []); return null; }
  const b = render(<NotesProvider userId="quiet-lead"><QuietHome {...quiet} parked={<button className="hg-line">Parked</button>}
    needs={(_limit, more) => <Lead tell={more!.onLead} />} /></NotesProvider>);
  return waitFor(() => expect(hero()).toContain("Start with Send the Invoice Now or Friday?.")).then(() => {
    fireEvent.click(screen.getByRole("button", { name: "Send the Invoice Now or Friday?" }));
    expect(open).toHaveBeenCalled();
    b.unmount();

    // Two events that overlap inside the next two hours lead everything, and the list is told so it does not say it again.
    const clash = [{ id: "e1", data: { category: "", date: "2026-12-18", start: "09:30", end: "11:00", title: "Board Call" } }, { id: "e2", data: { category: "", date: "2026-12-18", start: "10:00", end: "10:30", title: "Dentist" } }];
    let told: readonly string[] = [];
    render(<NotesProvider userId="quiet-lead"><QuietHome {...quiet} events={clash as never} needs={(_l, more) => { told = more?.above ?? []; return null; }} /></NotesProvider>);
    expect(hero()).toContain("Start with Dentist Overlaps Board Call.");
    expect(told).toEqual(["clash:e1+e2"]);
    expect(document.querySelector("#needs-you button.hg-line")!.textContent).toBe("Dentist Overlaps Board CallStarts at 10:00 AM");
  });
});

// 25 December 2026, the visual critique: Needs You was the page's name and the first heading under it.
it("says Needs You once: the page's name is the first section's heading, and a section moved down names itself", () => {
  const clash = [{ id: "e1", data: { category: "", date: "2026-12-18", start: "09:30", end: "11:00", title: "Board Call" } }, { id: "e2", data: { category: "", date: "2026-12-18", start: "10:00", end: "10:30", title: "Dentist" } }];
  const heads = () => [...document.querySelectorAll("h1, h2")].map((h) => h.textContent);
  const a = render(<NotesProvider userId="quiet-once"><QuietHome {...props} events={clash as never} /></NotesProvider>);
  expect(document.querySelector("#needs-you")!.getAttribute("aria-label")).toBe("Waiting on You");
  expect(heads().filter((h) => h === "Needs You")).toHaveLength(1);
  expect(heads()).not.toContain("Waiting on You");
  a.unmount();
  localStorage.setItem("jarvis.day.order.v1", JSON.stringify(["brief", "needs", "away"]));
  render(<NotesProvider userId="quiet-once"><QuietHome {...props} events={clash as never} /></NotesProvider>);
  expect(heads()).toContain("Waiting on You");
  localStorage.removeItem("jarvis.day.order.v1");
});

// 10/10 ITEM 21 (Astra: "Disconnect mail ... No false all-clear."). With nothing to show, the page may only say so on the strength of
// sources it has heard from. Mail that is not connected, or assistants that could not be read, is said in the same breath.
it("never says nothing needs him on the strength of a source it could not read", async () => {
  const hero = () => document.querySelector(".core-hero")!.textContent ?? "";
  const quiet = { ...props, events: [] as typeof props.events };
  const a = render(<NotesProvider userId="quiet-clear"><QuietHome {...quiet} mail={[{ state: "connected", lastSuccessfulSyncAt: new Date(props.now.getTime() - 60_000).toISOString() }]} /></NotesProvider>);
  expect(hero()).toContain("Nothing needs you right now.");
  a.unmount();

  const b = render(<NotesProvider userId="quiet-clear"><QuietHome {...quiet} mail={[{ state: "error", lastSuccessfulSyncAt: new Date(2026, 11, 16, 15, 40).toISOString() }]} /></NotesProvider>);
  expect(hero()).toContain("Nothing needs you that HAiGEN can see. Mail is not connected, last read Dec 16, 3:40 PM.");
  expect(hero()).not.toContain("Nothing needs you right now.");
  b.unmount();

  // The list runs even with nothing to draw, and what it could not read reaches the sentence.
  let mode: boolean | undefined;
  function Unread({ tell }: { tell: (u: boolean) => void }) { useEffect(() => { tell(true); }, []); return null; }
  render(<NotesProvider userId="quiet-clear"><QuietHome {...quiet} needs={(_l, more) => { mode = more?.countOnly; return <Unread tell={more!.onUnread} />; }} /></NotesProvider>);
  await waitFor(() => expect(hero()).toContain("Nothing needs you that HAiGEN can see. Your assistants could not be read."));
  expect(mode).toBe(true);
});
