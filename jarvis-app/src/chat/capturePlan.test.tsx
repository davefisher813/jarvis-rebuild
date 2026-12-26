// @vitest-environment jsdom
// THE CARD SHOWS WHAT WILL BE SAVED (2026-12-22, the pop-up design). Read first, then ask, then save; and one plain task for his own inbox
// does not ask while his free grant is on (the approval ruling, 2026-12-18).
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useTasks, useSchedule, useNotes, useCategories } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { planCard, plainInboxTask, savesRightAway } from "./capturePlan";
import { smartPasteSave, type PlannedSave } from "../paste/smartPaste";
import { slotWords } from "./eventChange";
import { storeFor } from "./tools/useChatTools";
import { addDays, todayISO } from "../schedule/calendar";
import type { AIService } from "../ai/AIService";
import type { AIContext } from "../ai/context";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));
vi.mock("../substrate/flags", async (orig) => {
  const real = await orig<typeof import("../substrate/flags")>();
  return { ...real, flagOn: (f: Parameters<typeof real.flagOn>[0]) => f === "chat_tools_v1" || real.flagOn(f) };
});

let tasks: ReturnType<typeof useTasks>, sched: ReturnType<typeof useSchedule>, notes: ReturnType<typeof useNotes>, cats: ReturnType<typeof useCategories>;
let up = false;
function Grab() { tasks = useTasks(); sched = useSchedule(); notes = useNotes(); cats = useCategories(); up = true; return null; }
// His own level (Dave, 2026-12-22, "Save Events Right Away"): since 24 December 2026 it is a setting, so the account is given it here.
const hisLevel = (user: string) => writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 });
const open = async (user: string) => {
  render(<NotesProvider userId={user}><Grab /><ChatFlow /></NotesProvider>);
  await waitFor(() => expect(up).toBe(true));
};
const say = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const paste = async (text: string) => {
  fireEvent.paste(await screen.findByPlaceholderText("Ask, Tell or Paste"), { clipboardData: { getData: () => text } });
  await say(text);
};
const undo = async () => { await toast.show.mock.calls.map((c) => c[0] as { actionLabel?: string; onAction?: () => unknown }).filter((x) => x.actionLabel === "Undo").at(-1)!.onAction!(); };
const card = () => screen.findByRole("group", { name: "Approval Required" });
const emptyCtx = { categories: [], events: [], tasks: [], notes: [] } as unknown as AIContext;
const free = (user: string) => { expect(storeFor(user).limits.grantInbox(true)).toBe(true); };

beforeEach(() => { up = false; ai.available = false; ai.complete.mockReset(); ai.completeTurn.mockReset(); toast.show.mockReset(); localStorage.clear(); });

describe("the card", () => {
  it("pasted words are not his own: the event is shown, and nothing is on the calendar until Approve", async () => {
    await open("cp-event");
    const day = addDays(todayISO(), 1);
    await paste("Dinner with Marco tomorrow at 7pm");
    const c = await card();
    expect(c).toHaveTextContent("Add to Your Calendar?");
    expect(c).toHaveTextContent(slotWords({ date: day, start: "19:00" }));
    expect(await sched.listEvents()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await screen.findByText(/^Saved: /);
    const made = (await sched.listEvents())[0]!.data;
    expect([made.date, made.start]).toEqual([day, "19:00"]);
  });

  it("Not Now saves nothing, and says so", async () => {
    await open("cp-no");
    await paste("Dinner with Marco tomorrow at 7pm");
    await card();
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    expect(await screen.findByText("Left It Alone · Nothing Was Saved")).toBeInTheDocument();
    expect(await sched.listEvents()).toHaveLength(0);
    expect(await tasks.listTasks()).toHaveLength(0);
  });

  // His own task saves at once now (Dave, 26 December 2026), so the area is no longer read off a card: it is the one saved, and pasted
  // words still show it on their card.
  it("the area history would file it under is the one saved, and is on the card for pasted words", async () => {
    await open("cp-area");
    const work = (await cats.create("Work", "blue"))!;
    for (const t of ["Call the Plumber Back", "Pay the Plumber"]) await tasks.createTask(t, { category: work });
    await paste("Call the plumber back");
    expect(await card()).toHaveTextContent("Work");
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    await waitFor(() => expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull());
    await say("Call the plumber back");
    await screen.findByText(/^Saved: /);
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    const all = await tasks.listTasks();
    expect(all).toHaveLength(3);
    expect(new Set(all.map((t) => t.data.category)).size).toBe(1);
  });
});

describe("free means it does not ask", () => {
  it("one plain task is added with a receipt and Undo, and no card", async () => {
    await open("cp-free");
    free("cp-free");
    await say("Call the plumber back");
    expect(await screen.findByText(/^Saved: Call the Plumber Back/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull();
    expect(await tasks.listTasks()).toHaveLength(1);
    // His own words do not draw on the grant (26 December 2026): that is for what an assistant proposes.
    expect(storeFor("cp-free").limits.remaining).toBe(5);
    const t = toast.show.mock.calls.map((c) => c[0] as { actionLabel?: string; onAction?: () => Promise<void> }).find((x) => x.actionLabel === "Undo")!;
    await t.onAction!();
    await waitFor(async () => expect(await tasks.listTasks()).toHaveLength(0));
  });

  it("the grant never covers a pasted event or reminder", async () => {
    await open("cp-never");
    free("cp-never");
    for (const line of ["Dinner with Marco tomorrow at 7pm", "Remind me to take my vitamins at 9pm"]) {
      await paste(line);
      await card();
      fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
      await waitFor(() => expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull());
    }
    expect(storeFor("cp-never").limits.remaining).toBe(5);
    expect([(await tasks.listTasks()).length, (await sched.listEvents()).length, (await notes.listNotes()).length]).toEqual([0, 0, 0]);
  });

  // Dave, 26 December 2026: "It was asking me to sign off and approve on adding tasks but I was still speaking". This asked.
  it("without the grant his own task is saved all the same, and the same words pasted ask", async () => {
    await open("cp-ask");
    await say("Call the plumber back");
    expect(await screen.findByText(/^Saved: Call the Plumber Back/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    expect(await tasks.listTasks()).toHaveLength(1);
    await paste("Pay the electrician");
    expect(await card()).toHaveTextContent("Add Task?");
    expect(await tasks.listTasks()).toHaveLength(1);
  });
});

describe("his own words save at once (Dave, 2026-12-22: \"Save Events Right Away\")", () => {
  it("an event is on the calendar with no card, the receipt says its day and time, and Undo takes it off", async () => {
    hisLevel("cp-own");
    await open("cp-own");
    const day = addDays(todayISO(), 1);
    await say("Dinner with Marco tomorrow at 7pm");
    const line = await screen.findByText(/^Saved: /);
    expect(line).toHaveTextContent(slotWords({ date: day, start: "19:00" }));
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    expect((await sched.listEvents()).map((e) => [e.data.date, e.data.start])).toEqual([[day, "19:00"]]);
    await undo();
    expect(await sched.listEvents()).toHaveLength(0);
    expect(await screen.findByText("Undone · Nothing Is Saved")).toBeInTheDocument();
  });
  // His later word (26 December 2026; his five calls of 21 December: "his own words save tasks, notes, reminders and Waiting items at
  // once"). This held that a reminder and a note he typed still asked.
  it("a reminder and a note he types are saved with no card", async () => {
    await open("cp-own2");
    let n = 0;
    for (const line of ["Remind me to take my vitamins at 9pm", "Note to self the gym closes early in January"]) {
      await say(line);
      n += 1;
      await waitFor(() => expect(screen.getAllByText(/^Saved: /)).toHaveLength(n));
      expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    }
    expect([(await tasks.listTasks()).length, (await notes.listNotes()).length]).toEqual([1, 1]);
  });
  it("a reading the AI was torn on is shown first, and so is an event with no time said", async () => {
    await open("cp-torn");
    ai.available = true;
    const plans: PlannedSave[][] = [];
    for (const extra of [{ start: "19:00", confidence: "low", alternative: "task" }, {}, { start: "19:00", confidence: "high" }]) {
      ai.complete.mockResolvedValue(JSON.stringify({ kind: "event", title: "Marco Thing", date: addDays(todayISO(), 1), ...extra }));
      await smartPasteSave("the marco thing with the guys from work maybe", { ai: ai as unknown as AIService, gather: async () => emptyCtx, tasks, schedule: sched, notes, categories: [], today: todayISO(), confirm: async (p) => { plans.push(p); return false; } });
    }
    // Only his own clear words are ever his to save at once, and only where he set that tier to You're Free (24 December 2026).
    expect(plans.map((p) => savesRightAway(p, "free"))).toEqual([false, false, true]);
    expect(plans.map((p) => savesRightAway(p, "ask"))).toEqual([false, false, false]);
    expect(plans.map((p) => savesRightAway(p, "never"))).toEqual([false, false, false]);
  });
});

describe("the calendar card is locked to what it showed", () => {
  for (const [verb, line] of [["move", "Move dinner with Marco to 8pm"], ["cancel", "Cancel dinner with Marco"]] as const) {
    it(`a ${verb} approved after the event changed elsewhere changes nothing`, async () => {
      await open("cp-lock-" + verb);
      const today = todayISO();
      const id = (await sched.createEvent("Dinner with Marco", { date: today, start: "19:00", end: "20:30" }))!;
      await paste(line);
      await card();
      await sched.moveDay(id, addDays(today, 2));
      fireEvent.click(screen.getByRole("button", { name: "Approve" }));
      expect(await screen.findByText("That Event Changed Since the Card · Nothing Was Changed")).toBeInTheDocument();
      const now = (await sched.event(id))!;
      expect([now.date, now.start]).toEqual([addDays(today, 2), "19:00"]);
    });
  }
});

describe("in words", () => {
  const names = { area: () => "Work", person: () => undefined };
  it("says when a reminder rings and how often", () => {
    const c = planCard([{ kind: "task", title: "Take My Vitamins", result: { kind: "task", title: "Take My Vitamins", reminder: { time: "21:00" } } }], names);
    expect(c).toEqual({ title: "Add Reminder?", preview: "Take My Vitamins\n9:00 PM\nEvery Day" });
  });
  it("several things are one card that names every one", () => {
    const task = { kind: "task" as const, title: "Buy Milk" };
    const event = { kind: "event" as const, title: "Dinner", date: "2026-12-24", start: "19:00", end: "20:00" };
    const plan = [{ kind: "task" as const, title: "Buy Milk", result: task }, { kind: "event" as const, title: "Dinner", result: event }];
    expect(planCard(plan, names)).toEqual({ title: "Save 2 Items?", preview: "Task: Buy Milk\n\nEvent: Dinner\nThu, Dec 24, 7:00 PM to 8:00 PM" });
    expect(plainInboxTask(plan)).toBeNull();
  });
  it("anything carried with a task makes it more than a plain inbox add", () => {
    const base = { kind: "task" as const, title: "Call Sam" };
    expect(plainInboxTask([{ kind: "task", title: "Call Sam", result: base }])).toEqual({ text: "Call Sam" });
    for (const extra of [{ category: "c" }, { recurrence: "daily" as const }, { notes: "x" }, { personId: "p" }, { projectId: "p" }, { estimateMin: 5 }, { reminder: { time: "09:00" } }])
      expect(plainInboxTask([{ kind: "task", title: "Call Sam", result: { ...base, ...extra } }])).toBeNull();
  });
});
