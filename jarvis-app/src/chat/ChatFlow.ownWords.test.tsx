// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useTasks, useChat } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { todayISO } from "../ai/useAIContext";
import type { AIService, AITurn } from "../ai/AIService";
import { setAgainWaits } from "../ai/again";
import { forgetCapture } from "../box/capturing";

// HIS OWN TASKS SAVE AT ONCE, AND NOTHING INTERRUPTS HIM (Dave, 26 December 2026, on his phone, adding his list by voice: "It was asking me
// to sign off and approve on adding tasks but I was still speaking and trying to let it know what I needed to get done. There has to be
// a way where when I get pop ups it's not disturbing everything"). What happened to him is replayed here through the real ChatFlow, the
// real dispatcher and the real records, with only the model scripted:
//
//   - he said seven tasks; three cards came up (a turn put up three at most) and the model offered "the rest" after;
//   - a line he said next read as a no, and all three were marked "Left it alone" and never saved;
//   - his next two messages got "I didn't get an answer back" and then "Couldn't reach HAiGEN".

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));
vi.mock("../substrate/flags", async (orig) => {
  const real = await orig<typeof import("../substrate/flags")>();
  return { ...real, flagOn: (f: Parameters<typeof real.flagOn>[0]) => (f === "chat_tools_v1" ? true : real.flagOn(f)) };
});

// Every date is read off the clock (CLAUDE.md: a test must not hard-code a date).
const plus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return todayISO(d); };
const FRIDAY = plus(6);

const LIST = ["Finish Modules for Lifetime", "Meet with All the Trainers", "Create a Game Plan for Pickleball",
  "Front Desk Process", "Workout App", "Screening and Intro", "Closing Leads Game Plan"];
/** The Friday "this upcoming Friday" means, worked out here and not by the code under test. */
const comingFriday = plus(((5 - new Date().getDay() + 7) % 7) || 7);
/** Told as news, in words only the AI can make tasks of. */
const TOLD = "Lifetime for Friday is really the modules getting finished and the workout app", MODEL = ["Finish the modules", "Workout app"];
const SAID = "I need to finish modules for Lifetime, meet with all the trainers, create a game plan for pickleball, the front desk process, the workout app, screening and intro, and a closing leads game plan, all due this upcoming Friday";
const Q = "Why does the plumber keep rescheduling?";

let calls = 0;
const call = (name: string, input: Record<string, unknown>) => ({ id: `toolu_${String(++calls).padStart(8, "0")}`, name: name as never, input });
const asks = (...toolCalls: ReturnType<typeof call>[]): AITurn => ({ text: "", toolCalls, stop: "tool_use" });
const says = (text: string): AITurn => ({ text, toolCalls: [], stop: "end_turn" });

let tasksRef: ReturnType<typeof useTasks> | null = null;
let chatRef: ReturnType<typeof useChat> | null = null;
function Capture() { tasksRef = useTasks(); chatRef = useChat(); return null; }
async function open(user: string) {
  render(<NotesProvider userId={user}><Capture /><ChatFlow /></NotesProvider>);
  await waitFor(() => expect(tasksRef).not.toBeNull());
}
const box = () => screen.findByPlaceholderText("Ask, Tell or Paste");
async function type(text: string) { fireEvent.change(await box(), { target: { value: text } }); }
async function ask(text: string) { await type(text); fireEvent.click(screen.getByRole("button", { name: "Send" })); }
const texts = async () => (await tasksRef!.listTasks()).map((t) => t.data.text).sort();
const cards = () => screen.queryAllByRole("button", { name: "Add Task" });

beforeEach(() => {
  ai.complete.mockReset(); ai.completeTurn.mockReset(); ai.available = true; toast.show.mockReset();
  tasksRef = null; chatRef = null; calls = 0; forgetCapture(); localStorage.clear();
});

describe("his own tasks save at once", () => {
  // One line for what he asked, and a line of its own under it for each thing that was done (Dave, 26 December 2026: "Multi-job asks are a
  // plan ... each with its own permission, order and receipt"). It was one receipt for all seven, with one Undo; Undo All is still one tap.
  // Read by the app itself, so it lands the same with the AI on, off or out of reach ("lists in one sentence all landing").
  it.each([["on", true], ["off", false]] as const)("a list of seven he says is seven tasks on his list with the day he gave, a line for each, and no card at all, with the AI %s", async (way, on) => {
    ai.available = on;
    await open("own-seven-" + way);
    await ask(SAID);
    // The first line of the file is read while its readers are still loading, and on a busy machine that alone took more than the second waited for.
    const plan = await screen.findByRole("group", { name: "Plan" }, { timeout: 4000 });
    await waitFor(() => expect(plan).toHaveTextContent("All 7 Done"), { timeout: 4000 });
    for (const t of LIST) expect(plan).toHaveTextContent(`Saved: ${t}`);
    expect(cards()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Not Now" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    const all = await tasksRef!.listTasks();
    expect(all.map((t) => t.data.text).sort()).toEqual([...LIST].sort());
    expect(new Set(all.map((t) => t.data.due))).toEqual(new Set([comingFriday]));
    expect(ai.completeTurn).not.toHaveBeenCalled();
    // One Undo for the line takes all seven back.
    fireEvent.click(screen.getByRole("button", { name: "Undo All 7" }));
    await waitFor(async () => expect(await tasksRef!.listTasks()).toHaveLength(0), { timeout: 4000 });
  }, 15_000);

  // A line only the AI can read goes the same way: what it reads out of his own words is his, a line for each.
  it("what the AI reads out of his own line is saved at once too, and it is told each one is done", async () => {
    await open("own-model");
    ai.completeTurn.mockResolvedValueOnce(asks(...MODEL.map((text) => call("create_task", { text, due: FRIDAY })))).mockResolvedValueOnce(says("Both are on your list."));
    await ask(TOLD);
    const plan = await screen.findByRole("group", { name: "Plan" });
    await waitFor(() => expect(plan).toHaveTextContent("Both Done"));
    for (const t of MODEL) expect(plan).toHaveTextContent(`Added: ${t}`);
    expect(screen.queryByRole("button", { name: "Not Now" })).toBeNull();
    // The model was told each one is saved, so it has nothing to ask him.
    const second = ai.completeTurn.mock.calls[1]![0] as { content: { type: string; content?: string }[] }[];
    const results = second.at(-1)!.content.filter((c) => c.type === "tool_result").map((c) => JSON.parse(c.content!));
    expect(results).toHaveLength(2);
    for (const r of results) expect(r).toMatchObject({ ok: true, status: "done" });
    expect(JSON.stringify(ai.completeTurn.mock.calls[0]![0])).toContain("call the tool once for each one, all of them in the same step");
    // One Undo for the turn takes both back.
    fireEvent.click(screen.getByRole("button", { name: "Undo Both" }));
    await waitFor(async () => expect(await tasksRef!.listTasks()).toHaveLength(0));
  });

  it("a person the model picked from his words is not filed on a task saved with no tap", async () => {
    await open("own-nobody");
    ai.completeTurn.mockResolvedValueOnce(asks(call("create_task", { text: "Roster for Marco", due: FRIDAY }))).mockResolvedValueOnce(says("Saved."));
    await ask("Marco's been on me about the roster so that's Friday");
    await screen.findByText(/^Added: Roster for Marco/);
    expect((await tasksRef!.listTasks())[0]!.data.personId).toBeUndefined();
  });

  // On Thursday tomorrow IS Friday. Exercise both the move and the no-op on every run.
  it.each([
    { day: "Wednesday", weekday: 3, receipt: /^Moved 2 Tasks to / },
    { day: "Thursday", weekday: 4, receipt: /Is Tomorrow/ },
  ])('on $day, "the due date is Friday, not tomorrow" moves only when the two days differ', async ({ weekday, receipt }) => {
    const now = new Date();
    now.setDate(now.getDate() + (weekday - now.getDay() + 7) % 7);
    now.setHours(12, 0, 0, 0);
    vi.useFakeTimers({ toFake: ["Date"], now });
    try {
      ai.available = false;
      const tomorrow = plus(1), friday = plus(5 - weekday);
      await open("own-fix-" + weekday);
      await ask("I need to finish modules and meet with all the trainers tomorrow");
      await screen.findByText("Both Done");
      const before = await tasksRef!.listTasks();
      expect(before.map((t) => t.data.due)).toEqual([tomorrow, tomorrow]);
      await ask("The due date is this upcoming Friday, not tomorrow");
      await screen.findByText(receipt);
      if (tomorrow === friday) await screen.findByRole("button", { name: /Move Them to / });
      else expect(screen.queryByRole("button", { name: "Not Now" })).toBeNull();
      const after = await tasksRef!.listTasks();
      expect(after.map((t) => t.id).sort()).toEqual(before.map((t) => t.id).sort());
      expect(after.map((t) => t.data.due)).toEqual([friday, friday]);
      if (tomorrow === friday) expect(after).toEqual(before);
    } finally { vi.useRealTimers(); }
  });

  // The day named is three from now, whatever the weekday: on a Thursday, Friday is tomorrow, and this one failed every Thursday (31 December 2026).
  it("right after, naming a day three away instead of tomorrow changes those tasks with no card", async () => {
    const later = plus(3), named = new Date(`${later}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });
    ai.available = false;
    await open("own-fix");
    await ask("I need to finish modules and meet with all the trainers tomorrow");
    await screen.findByText("Both Done");
    expect(new Set((await tasksRef!.listTasks()).map((t) => t.data.due))).toEqual(new Set([plus(1)]));
    await ask(`The due date is this upcoming ${named}, not tomorrow`);
    await screen.findByText(/^Moved 2 Tasks to /);
    expect(screen.queryByRole("button", { name: "Not Now" })).toBeNull();
    expect((await tasksRef!.listTasks()).map((t) => t.data.due)).toEqual([later, later]);
  });

  it("a change to an older task he names, with the day he gave, is made at once with its Undo", async () => {
    await open("own-old");
    const id = await tasksRef!.createTask("Call the plumber");
    ai.completeTurn.mockResolvedValueOnce(asks(call("search_items", { query: "plumber" }))).mockResolvedValueOnce(asks(call("update_task", { ref: `task:${id}`, due: plus(1) }))).mockResolvedValueOnce(says("It's on tomorrow."));
    await ask("Sort out the plumber one for tomorrow please and thanks");
    await waitFor(async () => expect((await tasksRef!.task(id!))!.due ?? null).toBe(plus(1)));
    await screen.findByRole("button", { name: "Undo" });
    expect(screen.queryByRole("button", { name: "Not Now" })).toBeNull();
  });

  it("a day he never said, or a task he never named, is still a card", async () => {
    await open("own-old-guess");
    const id = await tasksRef!.createTask("Call the plumber");
    ai.completeTurn.mockResolvedValueOnce(asks(call("search_items", { query: "plumber" }))).mockResolvedValueOnce(asks(call("update_task", { ref: `task:${id}`, due: FRIDAY }))).mockResolvedValueOnce(says("Ready for you."));
    await ask("Sort out the plumber one for me please and thanks");
    await screen.findByRole("button", { name: "Not Now" });
    expect((await tasksRef!.task(id!))!.due ?? null).toBeNull();
  });

  it("the same list asked for twice in a row is not put on his list twice", async () => {
    await open("own-twice");
    const turn = () => asks(...MODEL.map((text) => call("create_task", { text, due: FRIDAY })));
    ai.completeTurn.mockResolvedValueOnce(turn()).mockResolvedValueOnce(says("Saved."));
    await ask(TOLD);
    await screen.findByText("Both Done");
    ai.completeTurn.mockResolvedValueOnce(turn()).mockResolvedValueOnce(says("They are already there."));
    await ask(TOLD + ", did you get that");
    await screen.findByText("They are already there.");
    expect(await texts()).toEqual([...MODEL].sort());
  });

  it("and read by the app itself, it says so in place of a second one", async () => {
    ai.available = false;
    await open("own-twice-off");
    await ask("call the plumber back");
    await screen.findByText(/^Saved: Call the Plumber Back/);
    await ask("Call the plumber back.");
    await screen.findByText(/^Call the Plumber Back Is on Your List Already/);
    expect(await texts()).toEqual(["Call the Plumber Back"]);
  });

  it("what the model proposes off a question is still a card, three at most", async () => {
    await open("own-question");
    ai.completeTurn.mockResolvedValueOnce(asks(call("create_task", { text: "Call a second plumber" }))).mockResolvedValueOnce(says("I can add that."));
    await ask(Q);
    await screen.findByRole("button", { name: "Add Task" });
    expect(await tasksRef!.listTasks()).toHaveLength(0);
  });

  it("with the AI off, a task, a reminder and a note he types are each saved with no card", async () => {
    ai.available = false;
    await open("own-off");
    for (const [i, line] of ["Call the plumber back", "Remind me to take my vitamins at 9pm", "Note to self the gym closes early in January"].entries()) {
      await ask(line);
      await waitFor(() => expect(screen.getAllByText(/^Saved: /)).toHaveLength(i + 1));
      expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    }
  });
});

describe("nothing interrupts him", () => {
  it("a card that comes up while he is typing is not drawn until he stops, and a no in what he was saying is not its answer", async () => {
    await open("hold-card");
    let release!: (t: AITurn) => void;
    ai.completeTurn.mockImplementationOnce(() => new Promise<AITurn>((r) => { release = r; })).mockResolvedValueOnce(says("I can add that."));
    await ask(Q);
    await waitFor(() => expect(ai.completeTurn).toHaveBeenCalledTimes(1));
    // He goes on: there are words in the box when the card arrives.
    await type("no wait");
    release(asks(call("create_task", { text: "Call a second plumber" })));
    await screen.findByText("I can add that.");
    expect(cards()).toHaveLength(0);
    // He sends a line that reads as a no. He never saw the card, so it is not turned down.
    ai.completeTurn.mockResolvedValueOnce(says("Okay."));
    fireEvent.change(await box(), { target: { value: "no" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(screen.queryByText(/^Left it alone/)).toBeNull();
    // Now it is in front of him: the same word is its answer.
    await ask("no");
    await screen.findByText("Left it alone: Call a second plumber");
    expect(cards()).toHaveLength(0);
  });

  it("a card he walked away from with words in the box comes up once the box has been quiet", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await open("hold-quiet");
      let release!: (t: AITurn) => void;
      ai.completeTurn.mockImplementationOnce(() => new Promise<AITurn>((r) => { release = r; })).mockResolvedValueOnce(says("I can add that."));
      await ask(Q);
      await waitFor(() => expect(ai.completeTurn).toHaveBeenCalledTimes(1));
      await type("and another thing");
      release(asks(call("create_task", { text: "Call a second plumber" })));
      await screen.findByText("I can add that.");
      expect(cards()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(13_000);
      await waitFor(() => expect(cards()).toHaveLength(1));
    } finally { vi.useRealTimers(); }
  });

  // The card itself waits now, folded to one row here and in Needs You (the team's agreement of 22 December 2026: "unanswered ones collapse to
  // compact rows and also live in Needs You without duplicating the record"). It was turned into a kept line, "Kept for later".
  it("a card he goes past keeps its words: it folds to one row and opens again as it was, and nothing reads Left It Alone", async () => {
    ai.available = false;
    await open("hold-aside");
    const pasted = "Dinner with Marco tomorrow at 7pm";
    fireEvent.paste(await box(), { clipboardData: { getData: () => pasted } });
    await ask(pasted);
    await screen.findByRole("group", { name: "Approval Required" });
    await ask("Call the plumber back");
    await screen.findByText(/^Saved: Call the Plumber Back/);
    expect(screen.queryByText("Left It Alone · Nothing Was Saved")).toBeNull();
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    // It is still one record, still waiting, and it still asks before it saves.
    const row = await screen.findByRole("button", { name: /^Add to Your Calendar\?/ });
    expect((await chatRef!.list()).filter((m) => m.data.provenance?.ask?.state === "open")).toHaveLength(1);
    fireEvent.click(row);
    expect(await screen.findByRole("group", { name: "Approval Required" })).toHaveTextContent("Dinner with Marco");
  });
});

describe("a sent message always gets an answer", () => {
  it("a request that died on the way is made again, and he is told nothing", async () => {
    setAgainWaits([0, 0, 0]);
    await open("again-net");
    ai.completeTurn.mockRejectedValueOnce(new TypeError("Load failed")).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(says("He is double booked on Thursdays."));
    await ask(Q);
    await screen.findByText("He is double booked on Thursdays.");
    expect(screen.queryByText(/Couldn't reach HAiGEN/)).toBeNull();
    // The failure's chip, by its words (an answer carries its own small ask-again icon, which is not this).
    expect(screen.queryByText("Try Again")).toBeNull();
    expect(ai.completeTurn).toHaveBeenCalledTimes(3);
    expect(screen.getAllByText(Q)).toHaveLength(1);
  });

  // No "try again" to be told: his line is held, goes by itself, and Try Now is there when he does not want to wait.
  it("when every try fails he is told once, his words stay in the thread, and they go again by themselves", async () => {
    setAgainWaits([0, 0, 0]);
    await open("again-down");
    ai.completeTurn.mockRejectedValue(new TypeError("Load failed"));
    await ask(Q);
    expect(await screen.findByText(/^Couldn't reach HAiGEN/)).toHaveTextContent("Holding this");
    expect(ai.completeTurn).toHaveBeenCalledTimes(4);
    expect(screen.getAllByText(Q)).toHaveLength(1);
    ai.completeTurn.mockReset();
    ai.completeTurn.mockResolvedValueOnce(says("He is double booked on Thursdays."));
    fireEvent.click(screen.getByRole("button", { name: "Try Now" }));
    await screen.findByText("He is double booked on Thursdays.");
    expect(screen.getAllByText(Q)).toHaveLength(1);
    expect(screen.queryByText(/Holding this/)).toBeNull();
  });

  it("an empty reply is asked again by the app before he hears of it", async () => {
    await open("again-empty");
    ai.completeTurn.mockResolvedValueOnce(says("")).mockResolvedValueOnce(says("He is double booked on Thursdays."));
    await ask(Q);
    await screen.findByText("He is double booked on Thursdays.");
    expect(screen.queryByText(/didn't get an answer back/)).toBeNull();
    const again = JSON.stringify((ai.completeTurn.mock.calls[1]![0] as { role: string; content: unknown }[]).at(-1)!.content);
    expect(again).toContain(Q);
    expect(again).toContain("came back empty");
  });

  it("tasks saved before a reply failed are still said, with their Undo, and the failure is said after", async () => {
    await open("again-half");
    const turn = () => asks(...MODEL.map((text) => call("create_task", { text, due: FRIDAY })));
    ai.completeTurn.mockResolvedValueOnce(turn()).mockRejectedValueOnce(new TypeError("Load failed"));
    await ask(TOLD);
    await screen.findByText("Both Done");
    expect(await texts()).toEqual([...MODEL].sort());
    expect(screen.getByRole("button", { name: "Undo Both" })).toBeInTheDocument();
    expect(await screen.findByText(/^Couldn't reach HAiGEN/)).toHaveTextContent("Holding this");
    // It goes again, and whatever it asks for the second time is not made a second time.
    ai.completeTurn.mockResolvedValueOnce(turn()).mockResolvedValueOnce(says("Both are on your list for Friday."));
    fireEvent.click(screen.getByRole("button", { name: "Try Now" }));
    await screen.findByText("Both are on your list for Friday.");
    expect(await texts()).toEqual([...MODEL].sort());
  });
});
