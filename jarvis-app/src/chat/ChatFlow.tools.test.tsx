// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useTasks, useChat, useDecisions } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { todayISO } from "../ai/useAIContext";
import { weekdayShortDate } from "../shared/dateFormat";
import type { AIService, AITurn } from "../ai/AIService";
import { AIProviderError } from "../ai/providerFailure";
import { MAX_STEPS } from "./tools/dispatcher";
import { TOOL_NAMES } from "./tools/registry";

// THE CHAT WITH TOOLS, END TO END (chat box order, 2026-10-24): a real question through the real ChatFlow, the real dispatcher and the
// real records, with only the model scripted. Behind chat_tools_v1: off, the chat is exactly what it was.

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));
const flags = vi.hoisted(() => ({ tools: true }));
vi.mock("../substrate/flags", async (orig) => {
  const real = await orig<typeof import("../substrate/flags")>();
  return { ...real, flagOn: (f: Parameters<typeof real.flagOn>[0]) => (f === "chat_tools_v1" ? flags.tools : real.flagOn(f)) };
});

// EVERY DATE IN THIS FILE IS READ OFF THE CLOCK (Dave, 2026-12-17, ruling 12). It used to hard-code October 2026, and the dispatcher refuses a day more
// than two weeks in the past ("the year is probably wrong", propose.ts checkDay), so 19 of 40 tests failed from 2026-11-14 on, on every branch. CLAUDE.md
// already says "A test must not hard-code a date". The gaps are the ones the hard-coded days had: D0 is the task's day, D1 the next, D2 the one
// after, D4 four days past D0, D14 two weeks past it. The words "Friday" and "Monday" in the sentences are only what is said to the scripted model.
const plus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return todayISO(d); };
const TODAY = plus(0);
const D0 = plus(3), D1 = plus(4), D2 = plus(5), D4 = plus(7), D14 = plus(17);
// The receipt names a day as the app's one short form; the card adds the year when the day is not in this year (proposals.ts dayLabel).
const R = (iso: string) => weekdayShortDate(iso);
const C = (iso: string) => (Number(iso.slice(0, 4)) === new Date().getFullYear() ? R(iso) : `${R(iso)}, ${iso.slice(0, 4)}`);
const R1 = R(D1), R4 = R(D4);
const C0 = C(D0), C1 = C(D1), C4 = C(D4);

// A question no deterministic rule answers, so it reaches the model.
const Q = "Why does the plumber keep rescheduling?";
const asks = (name: string, input: Record<string, unknown>, id = "toolu_01AAAAAA"): AITurn => ({ text: "", toolCalls: [{ id, name: name as never, input }], stop: "tool_use" });
const says = (text: string): AITurn => ({ text, toolCalls: [], stop: "end_turn" });

let tasksRef: ReturnType<typeof useTasks> | null = null;
let chatRef: ReturnType<typeof useChat> | null = null;
let decisionsRef: ReturnType<typeof useDecisions> | null = null;
function Capture() { tasksRef = useTasks(); chatRef = useChat(); decisionsRef = useDecisions(); return null; }

function renderChat(userId: string, onOpen?: (k: string, id: string) => void) {
  render(<NotesProvider userId={userId}><Capture /><ChatFlow {...(onOpen ? { onOpen } : {})} /></NotesProvider>);
}
async function ask(text: string) {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
}

beforeEach(() => {
  ai.complete.mockReset(); ai.completeTurn.mockReset(); ai.available = true; toast.show.mockReset();
  flags.tools = true; tasksRef = null; chatRef = null; decisionsRef = null;
});

describe("a question the model looks up", () => {
  it("searches the real records, answers from what it found, and cites what it used", async () => {
    ai.completeTurn.mockResolvedValueOnce(asks("search_items", { query: "plumber" })).mockResolvedValueOnce(says("Call the plumber is open and has no date."));
    const onOpen = vi.fn();
    renderChat("u-tools-ok", onOpen);
    await waitFor(() => expect(tasksRef).not.toBeNull());
    const id = await tasksRef!.createTask("Call the plumber");
    await ask(Q);

    expect(await screen.findByText("Call the plumber is open and has no date.")).toBeInTheDocument();
    expect(ai.complete).not.toHaveBeenCalled();
    expect(ai.completeTurn).toHaveBeenCalledTimes(2);

    // The first step sent the question and the menu; the second carried the model's call and what the dispatcher found.
    const [first, system, firstOpts] = ai.completeTurn.mock.calls[0]!;
    // What the app knows at that moment stands in front of his words, in the same message (26 December 2026): the rules stay the same letters every time.
    expect(first).toHaveLength(1);
    const [app, his] = first[0].content;
    expect(first[0].content).toHaveLength(2);
    expect(app.text).toMatch(/^\(From the app, not the person[\s\S]*Today is 20\d\d-/);
    // His open task is in front of it with its ref, so it can be acted on with no search first (tools/atHand.ts).
    expect(app.text).toContain(`task:${id} "Call the plumber"`);
    expect(his).toEqual({ type: "text", text: Q });
    expect(firstOpts).toMatchObject({ kind: "chat" });
    expect(String(system.context)).toContain("look it up with a tool");
    expect(String(system.context)).not.toContain("Call the plumber");
    // The whole menu (Dave, 26 December 2026: "Think about it all now give it all the ability to do everything now"). The roster is the law's (laws/chatTools.test.ts).
    expect([...firstOpts.tools].sort()).toEqual([...TOOL_NAMES].sort());
    const second = ai.completeTurn.mock.calls[1]![0] as { role: string; content: { type: string; content?: string }[] }[];
    expect(second.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    const result = second[2]!.content[0]!;
    expect(result.type).toBe("tool_result");
    expect(JSON.parse(result.content!)).toMatchObject({ ok: true, items: [{ ref: `task:${id}`, kind: "task", title: "Call the plumber" }] });

    // The record the answer named is quoted, with one source link that opens it (pick g, Quoted evidence, Dave 2026-12-18: "Show one
    // excerpt of up to 64 characters with a 3px rule and one source link"); the stored bubble is an AI answer with that source.
    expect(await screen.findByText("Call the plumber", { selector: "blockquote" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Open Task" }));
    // Detail B: the reading sheet first, over the conversation; Edit goes on to the task.
    fireEvent.click(await screen.findByText("Edit"));
    expect(onOpen).toHaveBeenCalledWith("task", id);
    const stored = (await chatRef!.list()).filter((m) => m.data.role === "jarvis");
    expect(stored).toHaveLength(1);
    expect(stored[0]!.data.provenance).toEqual({ kind: "ai", refs: [{ kind: "task", id, label: "Call the plumber" }] });
  });

  it("a record it only came across, and the answer never names, earns no chip", async () => {
    ai.completeTurn.mockResolvedValueOnce(asks("search_items", { query: "plumber" })).mockResolvedValueOnce(says("Nothing is booked."));
    renderChat("u-tools-nochip");
    await waitFor(() => expect(tasksRef).not.toBeNull());
    await tasksRef!.createTask("Call the plumber");
    await ask(Q);
    await screen.findByText("Nothing is booked.");
    expect(screen.queryByRole("button", { name: "Call the plumber" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open Task" })).toBeNull();
  });

  it("says what it is looking at while it looks, and takes the line away when the answer lands", async () => {
    let release!: (t: AITurn) => void;
    ai.completeTurn.mockResolvedValueOnce(asks("get_schedule", { from: TODAY, to: TODAY }))
      .mockImplementationOnce(() => new Promise<AITurn>((r) => { release = r; }));
    renderChat("u-tools-working");
    await ask(Q);
    expect(await screen.findByText("Checking your schedule…")).toBeInTheDocument();
    release(says("Nothing today."));
    expect(await screen.findByText("Nothing today.")).toBeInTheDocument();
    expect(screen.queryByText("Checking your schedule…")).toBeNull();
  });

  it("a call the dispatcher refuses goes back to the model as an error it can read, and the turn goes on", async () => {
    ai.completeTurn.mockResolvedValueOnce(asks("run_query", { sql: "select * from item" })).mockResolvedValueOnce(says("I could not look that up."));
    renderChat("u-tools-refused");
    await ask(Q);
    expect(await screen.findByText("I could not look that up.")).toBeInTheDocument();
    const second = ai.completeTurn.mock.calls[1]![0] as { content: { is_error?: boolean; content?: string }[] }[];
    expect(second[2]!.content[0]!.is_error).toBe(true);
    expect(JSON.parse(second[2]!.content[0]!.content!).error.code).toBe("unknown_tool");
  });

  it("a ref the model made up is refused: it cannot open a note it never found", async () => {
    ai.completeTurn.mockResolvedValueOnce(asks("read_document", { ref: "note:invented" })).mockResolvedValueOnce(says("I could not open that."));
    renderChat("u-tools-unseen");
    await ask(Q);
    await screen.findByText("I could not open that.");
    const second = ai.completeTurn.mock.calls[1]![0] as { content: { content?: string }[] }[];
    expect(JSON.parse(second[2]!.content[0]!.content!).error.code).toBe("unseen_ref");
  });
});

describe("when the turn does not end in an answer", () => {
  // NO "TRY AGAIN" DEAD ENDS (Dave, 26 December 2026): a turn that comes back with no answer keeps his words and goes again by itself, or goes to his
  // agents where there are any (ChatFlow.brain.test.tsx). These held the old lines, which told him to do it over.
  it("a model that never stops asking is ended in code, and his question is held, never handed back to him", async () => {
    ai.completeTurn.mockResolvedValue(asks("search_items", { query: "plumber" }));
    renderChat("u-tools-cap");
    await ask(Q);
    expect(await screen.findByText(/^I didn’t get an answer back/)).toHaveTextContent("Holding this · It goes again by itself in a moment");
    expect(ai.completeTurn).toHaveBeenCalledTimes(MAX_STEPS);
    expect((await chatRef!.list()).find((m) => m.data.provenance?.later)!.data.provenance!.later!.text).toBe(Q);
  });

  it("an empty finish is held, and Try Now asks it again in the same place", async () => {
    // An empty reply is asked again once by the app before he is told (26 December 2026): two empties reach him, the third try answers.
    ai.completeTurn.mockResolvedValueOnce(says("")).mockResolvedValueOnce(says("")).mockResolvedValueOnce(says("Friday."));
    renderChat("u-tools-empty");
    await ask(Q);
    await screen.findByText(/^I didn’t get an answer back/);
    fireEvent.click(screen.getByRole("button", { name: "Try Now" }));
    expect(await screen.findByText("Friday.")).toBeInTheDocument();
    // The answer takes the place of the line that said it was held.
    expect(screen.queryByText(/didn’t get an answer/)).toBeNull();
  });

  it("a provider failure on any step is told in its own words, as it is without tools", async () => {
    ai.completeTurn.mockResolvedValueOnce(asks("search_items", { query: "plumber" })).mockRejectedValueOnce(new AIProviderError("AI_PROVIDER_CREDIT"));
    renderChat("u-tools-credit");
    await ask(Q);
    expect(await screen.findByText(/^The AI provider account is out of credit · Add credit/)).toHaveTextContent("Holding this · It goes through by itself when the AI is back");
  });

  it("nothing a tool does is ever written to the person's records, and a model that says it was is not believed", async () => {
    ai.completeTurn.mockResolvedValueOnce(asks("search_items", { query: "plumber" })).mockResolvedValue(says("Done. I moved it to Friday."));
    renderChat("u-tools-readonly");
    await waitFor(() => expect(tasksRef).not.toBeNull());
    await tasksRef!.createTask("Call the plumber");
    const before = JSON.stringify(await tasksRef!.listTasks());
    await ask(Q);
    // A claim nothing backs is put to the model once more, and said again it is taken out. He is never told it, and never told to ask again ("No 'try
    // again' dead ends", 26 December 2026).
    await screen.findByText("Nothing was changed · Tell me what to change and it’s done");
    expect(ai.completeTurn).toHaveBeenCalledTimes(3);
    expect(screen.queryByText(/I moved it/)).toBeNull();
    expect(JSON.stringify(await tasksRef!.listTasks())).toBe(before);
  });
});

describe("the flag", () => {
  it("off, the chat answers exactly as it did: one plain call, no menu", async () => {
    flags.tools = false;
    ai.complete.mockResolvedValueOnce("Plain answer.");
    renderChat("u-tools-off");
    await ask(Q);
    expect(await screen.findByText("Plain answer.")).toBeInTheDocument();
    expect(ai.complete).toHaveBeenCalledTimes(1);
    expect(ai.completeTurn).not.toHaveBeenCalled();
  });
});

// ---- THE WRITES (chat box order, 2026-10-24): "reads free, writes ask" ----
//
// The model never changes anything. It asks, and the dispatcher turns the ask into the exact content of a change. His own words are done at
// once with a receipt and an Undo (Dave, 26 December 2026: "his own words save tasks ... at once"; ChatFlow.ownWords.test.tsx). What the
// MODEL came up with is a card, and only the person's tap makes that change. Every card in this file is therefore proposed off a question:
// IDEA asks what he should do, and asks for nothing to be done.

const MOVE = "Move the plumber task to Friday";
const IDEA = "Should I move the plumber task to Friday?";
const REPORT = "How has the plumber saga gone since this morning, start to finish?";
/** The way back stands on the line that says what was done, for as long as it can still be taken back (26 December 2026: one record from the
 *  question to the receipt). It was a toast that was gone in five seconds. */
const undoIt = async () => { fireEvent.click((await screen.findAllByRole("button", { name: "Undo" })).at(-1)!); };
/** A tap that lands where a card has just been answered is taken for the end of the last one (asks.ts, THUMB_MS). A person's next tap is later. */
const thumbUp = () => new Promise((r) => setTimeout(r, 480));
const stored = async () => (await chatRef!.list()).map((m) => ({ role: m.data.role, text: m.data.text, kind: m.data.provenance?.kind }));

async function setUpPlumber(userId: string, due = D0) {
  renderChat(userId);
  await waitFor(() => expect(tasksRef).not.toBeNull());
  const id = (await tasksRef!.createTask("Call the plumber", { due }))!;
  return id;
}

/** The model searches, then asks to move the task, then answers in words. */
function scriptMove(id: string, after = "I put the move on a card. Tap Move Task to confirm.") {
  ai.completeTurn
    .mockResolvedValueOnce(asks("search_items", { query: "plumber" }, "toolu_01SEARCH1"))
    .mockResolvedValueOnce(asks("update_task", { ref: `task:${id}`, due: D1 }, "toolu_01UPDATE1"))
    .mockResolvedValueOnce(says(after));
}

describe("a change the model proposes", () => {
  it("shows the exact change on a card and changes nothing until the tap", async () => {
    const id = await setUpPlumber("u-w-card");
    scriptMove(id);
    await ask(IDEA);

    expect(await screen.findByText("I put the move on a card. Tap Move Task to confirm.")).toBeInTheDocument();
    const card = (await screen.findByRole("group", { name: "Proposed Change" })).querySelector(".chat-text")!;
    expect(card.textContent).toBe(`Change this task?\nCall the plumber\nDue ${C1} (was ${C0})`);
    expect(screen.getByRole("button", { name: "Move Task" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not Now" })).toBeInTheDocument();
    expect((await tasksRef!.task(id))!.due).toBe(D0);

    // The model was told, in the card's own words, that it is waiting and nothing changed.
    const third = ai.completeTurn.mock.calls[2]![0] as { content: { content?: string }[] }[];
    const result = JSON.parse(third[4]!.content[0]!.content!);
    expect(result).toMatchObject({ ok: true, status: "awaiting_approval", card: ["Change this task?", "Call the plumber", `Due ${C1} (was ${C0})`] });
    expect(result.note).toContain("Nothing has been changed");
    expect(toast.show).not.toHaveBeenCalled();
  });

  it("the tap makes the change, writes the receipt from what was made, and brings its own Undo", async () => {
    const id = await setUpPlumber("u-w-tap");
    scriptMove(id);
    await ask(IDEA);
    fireEvent.click(await screen.findByRole("button", { name: "Move Task" }));

    expect(await screen.findByText(`Moved to ${R1}: Call the plumber`)).toBeInTheDocument();
    expect((await tasksRef!.task(id))!.due).toBe(D1);
    // The card has done its job and is gone.
    await waitFor(() => expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull());
    const receipt = (await chatRef!.list()).find((m) => m.data.text.startsWith("Moved to"))!;
    // The card he answered IS the receipt: one record, changed in place.
    expect(receipt.data.provenance).toMatchObject({ kind: "action", refs: [{ kind: "task", id, label: "Call the plumber" }], ask: { kind: "approval", state: "done", tool: "update_task" } });
    // Undo is on the line and puts the old day back.
    await undoIt();
    await waitFor(async () => expect((await tasksRef!.task(id))!.due).toBe(D0));
  });

  it("a second tap on the same card changes nothing more", async () => {
    const id = await setUpPlumber("u-w-twice");
    scriptMove(id);
    await ask(IDEA);
    const btn = await screen.findByRole("button", { name: "Move Task" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await screen.findByText(`Moved to ${R1}: Call the plumber`);
    await waitFor(() => expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull());
    expect((await stored()).filter((m) => m.text.startsWith("Moved to"))).toHaveLength(1);
  });

  it("Not Now leaves the task alone and the thread says so", async () => {
    const id = await setUpPlumber("u-w-no");
    scriptMove(id);
    await ask(IDEA);
    fireEvent.click(await screen.findByRole("button", { name: "Not Now" }));
    expect(await screen.findByText("Left it alone: Call the plumber")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull();
    expect((await tasksRef!.task(id))!.due).toBe(D0);
    expect(toast.show).not.toHaveBeenCalled();
  });

  it("a task changed somewhere else since the card was drawn is not overwritten, and the thread says so", async () => {
    const id = await setUpPlumber("u-w-stale");
    scriptMove(id);
    await ask(IDEA);
    await screen.findByRole("button", { name: "Move Task" });
    await tasksRef!.setDue(id, D14);
    fireEvent.click(screen.getByRole("button", { name: "Move Task" }));
    // The line names what did not happen, says why, and has the way on: the card drawn again from the record as it is now.
    expect(await screen.findByText(/That task changed since this card was drawn · Nothing was changed/)).toHaveTextContent("Call the plumber");
    expect((await tasksRef!.task(id))!.due).toBe(D14);
    await waitFor(() => expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull());
    await thumbUp();
    fireEvent.click(screen.getByRole("button", { name: "Look Again" }));
    expect((await screen.findByRole("group", { name: "Proposed Change" })).textContent).toContain(`Due ${C1} (was ${C(D14)})`);
    expect((await tasksRef!.task(id))!.due).toBe(D14);
  });

  it("a newer card for the same task replaces the older one: two cards never both work", async () => {
    const id = await setUpPlumber("u-w-replace");
    scriptMove(id);
    await ask(IDEA);
    await screen.findByRole("button", { name: "Move Task" });
    ai.completeTurn
      .mockResolvedValueOnce(asks("search_items", { query: "plumber" }, "toolu_02SEARCH2"))
      .mockResolvedValueOnce(asks("update_task", { ref: `task:${id}`, due: D4 }, "toolu_02UPDATE2"))
      .mockResolvedValueOnce(says("Here is Monday instead."));
    await ask("Or should it be Monday?");
    await screen.findByText("Here is Monday instead.");
    await waitFor(() => expect(screen.getAllByRole("group", { name: "Proposed Change" })).toHaveLength(1));
    expect(screen.getByRole("group", { name: "Proposed Change" }).textContent).toContain(`Due ${C4}`);
    expect(await screen.findByText(/Replaced by a Newer Card/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Move Task" }));
    await screen.findByText(`Moved to ${R4}: Call the plumber`);
    expect((await tasksRef!.task(id))!.due).toBe(D4);
  });
});

describe("a new task, and a decision", () => {
  it("a task the assistant came up with is a card, then a task, then an Undo that removes it", async () => {
    renderChat("u-w-new");
    await waitFor(() => expect(tasksRef).not.toBeNull());
    ai.completeTurn
      .mockResolvedValueOnce(asks("create_task", { text: "Call the plumber about the leak", due: D1, priority: "high" }))
      .mockResolvedValueOnce(says("It is on a card for you."));
    await ask(Q);
    expect((await screen.findByRole("group", { name: "Proposed Change" })).querySelector(".chat-text")!.textContent)
      .toBe(`Add this task?\nCall the plumber about the leak\nDue ${C1}\nHigh Priority`);
    expect(await tasksRef!.listTasks()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Add Task" }));
    expect(await screen.findByText(/^Added: Call the plumber about the leak\s+Due \w+, \w+ \d+\s+High Priority$/)).toBeInTheDocument();
    const [made] = await tasksRef!.listTasks();
    expect(made!.data).toMatchObject({ text: "Call the plumber about the leak", due: D1, priority: "high", done: false });
    await undoIt();
    await waitFor(async () => expect(await tasksRef!.listTasks()).toHaveLength(0));
  });

  it("a decision is a card, then a record in the log", async () => {
    renderChat("u-w-decision");
    await waitFor(() => expect(decisionsRef).not.toBeNull());
    ai.completeTurn
      .mockResolvedValueOnce(asks("capture_decision", { decision: "Use Ridgeline for the roof", why: "Best warranty", ruled_out: "Summit Roofing" }))
      .mockResolvedValueOnce(says("Ready when you are."));
    await ask("Should we save that we are going with Ridgeline for the roof?");
    expect((await screen.findByRole("group", { name: "Proposed Change" })).querySelector(".chat-text")!.textContent)
      .toBe("Save this decision?\nUse Ridgeline for the roof\nWhy: Best warranty\nInstead of: Summit Roofing");
    expect(await decisionsRef!.list()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Save Decision" }));
    expect(await screen.findByText("Saved decision · Use Ridgeline for the roof")).toBeInTheDocument();
    const [rec] = await decisionsRef!.list();
    expect(rec!.data).toMatchObject({ decision: "Use Ridgeline for the roof", why: "Best warranty", ruledOut: ["Summit Roofing"], source: { kind: "chat" } });
    await undoIt();
    await waitFor(async () => expect(await decisionsRef!.list()).toHaveLength(0));
  });
});

describe("a change that never reaches the screen is never claimed", () => {
  it("a model that says it did it, after proposing, is replaced by what the dispatcher did", async () => {
    const id = await setUpPlumber("u-w-claim");
    scriptMove(id, "Done. I've moved the plumber task to Friday.");
    await ask(IDEA);
    expect(await screen.findByText("Waiting for your OK on the card below · Nothing has changed yet")).toBeInTheDocument();
    expect(screen.queryByText(/I've moved/)).toBeNull();
    expect((await stored()).some((m) => /I've moved/.test(m.text))).toBe(false);
    expect((await tasksRef!.task(id))!.due).toBe(D0);
    expect(await screen.findByRole("button", { name: "Move Task" })).toBeInTheDocument();
  });

  it("a model that says it did it without asking for anything is not believed, and nothing is made", async () => {
    const id = await setUpPlumber("u-w-nocall");
    ai.completeTurn.mockResolvedValue(says("I've moved the plumber task to Friday."));
    await ask(IDEA);
    // He asked a question, so it is asked for the answer once more. It says it again: the claim is taken out, and the line says where he stands. It used to
    // tell him to ask again.
    await screen.findByText("Nothing was changed · Tell me what to change and it’s done");
    expect(ai.completeTurn).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/I've moved/)).toBeNull();
    expect((await stored()).some((m) => /I've moved/.test(m.text))).toBe(false);
    expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull();
    expect((await tasksRef!.task(id))!.due).toBe(D0);
  });

  it("a model that proposes and says nothing leaves the card and one honest line, not an error", async () => {
    const id = await setUpPlumber("u-w-silent");
    ai.completeTurn
      .mockResolvedValueOnce(asks("search_items", { query: "plumber" }))
      .mockResolvedValueOnce(asks("update_task", { ref: `task:${id}`, due: D1 }))
      .mockResolvedValueOnce(says(""));
    await ask(IDEA);
    expect(await screen.findByText("Waiting for your OK on the card below · Nothing has changed yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try Again" })).toBeNull();
  });

  it("a report of what JARVIS did earlier is true and is left alone", async () => {
    renderChat("u-w-report");
    ai.completeTurn.mockResolvedValueOnce(asks("get_activity", {})).mockResolvedValueOnce(says("I added Call the plumber at 9:12 and moved Pay rent."));
    // "What did you do for me today?" is answered from the records now, with no model in it. This one only the model reads.
    await ask(REPORT);
    expect(await screen.findByText("I added Call the plumber at 9:12 and moved Pay rent.")).toBeInTheDocument();
  });

  it("a request the record rules out gets no card, and the model's own words say why", async () => {
    renderChat("u-w-noop");
    await waitFor(() => expect(tasksRef).not.toBeNull());
    const id = (await tasksRef!.createTask("Pay rent", { due: D2 }))!;
    ai.completeTurn
      .mockResolvedValueOnce(asks("search_items", { query: "rent" }))
      .mockResolvedValueOnce(asks("update_task", { ref: `task:${id}`, due: D2 }))
      .mockResolvedValueOnce(says("Pay rent is already due that day."));
    await ask("Why is rent not on the 31st?");
    expect(await screen.findByText("Pay rent is already due that day.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull();
    const third = ai.completeTurn.mock.calls[2]![0] as { content: { content?: string }[] }[];
    expect(JSON.parse(third[4]!.content[0]!.content!).error.code).toBe("nothing_to_change");
  });
});

describe("five minutes", () => {
  it("a card left too long changes nothing on a tap: it is drawn again first", async () => {
    // The store reads the clock when it is made, so the clock is set before the screen is.
    const real = Date.now();
    let skew = 0;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => real + skew);
    try {
      const id = await setUpPlumber("u-w-expire");
      scriptMove(id);
      await ask(IDEA);
      await screen.findByRole("button", { name: "Move Task" });
      skew = 5 * 60_000 + 1000;
      fireEvent.click(screen.getByRole("button", { name: "Move Task" }));
      // It is never acted on as it was: the tap draws it again from the record as it is now, with its own five minutes, and only a tap on that
      // one makes the change (the Ask card, 26 December 2026). It used to end there and had to be asked for again.
      await new Promise((r) => setTimeout(r, 60));
      expect((await tasksRef!.task(id))!.due).toBe(D0);
      skew += 1000;
      fireEvent.click(await screen.findByRole("button", { name: "Move Task" }));
      expect(await screen.findByText(`Moved to ${R1}: Call the plumber`)).toBeInTheDocument();
      expect((await tasksRef!.task(id))!.due).toBe(D1);
    } finally {
      clock.mockRestore();
    }
  });
});

describe("a card outlives the screen, for its five minutes, and only for this account", () => {
  it("is still there, and still works, when the person comes back to Chat", async () => {
    const away = (id: string) => (
      <NotesProvider userId={id}><Capture /></NotesProvider>
    );
    const here = (id: string) => (
      <NotesProvider userId={id}><Capture /><ChatFlow /></NotesProvider>
    );
    const view = render(here("u-w-back"));
    await waitFor(() => expect(tasksRef).not.toBeNull());
    const id = (await tasksRef!.createTask("Call the plumber", { due: D0 }))!;
    scriptMove(id);
    await ask(IDEA);
    await screen.findByRole("button", { name: "Move Task" });

    view.rerender(away("u-w-back"));
    await waitFor(() => expect(screen.queryByPlaceholderText("Ask, Tell or Paste")).toBeNull());
    view.rerender(here("u-w-back"));

    fireEvent.click(await screen.findByRole("button", { name: "Move Task" }));
    expect(await screen.findByText(`Moved to ${R1}: Call the plumber`)).toBeInTheDocument();
    expect((await tasksRef!.task(id))!.due).toBe(D1);
  });

  it("another account never sees it", async () => {
    const id = await setUpPlumber("u-w-owner");
    scriptMove(id);
    await ask(IDEA);
    await screen.findByRole("button", { name: "Move Task" });
    cleanup();
    renderChat("u-w-stranger");
    await screen.findByPlaceholderText("Ask, Tell or Paste");
    expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Move Task" })).toBeNull();
  });
});

describe("his own words, read by the model", () => {
  it("a move he asked for is made at once, with a receipt and an Undo, and no card", async () => {
    const id = await setUpPlumber("u-w-own");
    ai.completeTurn
      .mockResolvedValueOnce(asks("search_items", { query: "plumber" }, "toolu_01SEARCH1"))
      .mockResolvedValueOnce(asks("update_task", { ref: `task:${id}`, due: D1 }, "toolu_01UPDATE1"))
      .mockResolvedValueOnce(says(""));
    // Said a way no rule of the app's reads, with the day written out, so it is his to the letter on whatever day this runs.
    await ask(`Plumber wise, ${Number(D1.slice(5, 7))}/${Number(D1.slice(8))} works a lot better for me than what we have, so make it that instead`);
    expect(await screen.findByText(`Moved to ${R1}: Call the plumber`)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull();
    expect((await tasksRef!.task(id))!.due).toBe(D1);
    // The model was told it is done, with the receipt he reads.
    const third = ai.completeTurn.mock.calls[2]![0] as { content: { content?: string }[] }[];
    expect(JSON.parse(third[4]!.content[0]!.content!)).toMatchObject({ ok: true, status: "done", receipt: [`Moved to ${R1}: Call the plumber`] });
    await undoIt();
    await waitFor(async () => expect((await tasksRef!.task(id))!.due).toBe(D0));
  });
});

// A change he states in plain words is made in code, whether the AI is on, off or out of reach (Dave, 26 December 2026: "every line run with AI on and with
// AI off or unreachable"). These held the older rule: the model on, a card; the model off, his words kept for later.
describe("the routing", () => {
  const friday = () => { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7)); return todayISO(d); };
  it.each([["on", true, true], ["on, and the tools off", true, false], ["unavailable", false, true]] as const)("with the AI %s, a sentence that changes a task he has changes that task, once, and files no new one", async (_how, on, tools) => {
    ai.available = on; flags.tools = tools;
    const id = await setUpPlumber(`u-w-route-${on}-${tools}`);
    // On a Tuesday the task's own day, three days out, IS Friday, and a move to the day a thing is already on is no move: these three failed
    // every Tuesday (found 29 December 2026). It starts a day later then, so there is always a move to make.
    const from = D0 === friday() ? D1 : D0;
    if (from !== D0) await tasksRef!.setDue(id, from);
    await ask(MOVE);
    const to = new Date().getDay() === 5 ? [todayISO(new Date()), friday()] : [friday()];
    await waitFor(async () => expect(to).toContain((await tasksRef!.task(id))!.due));
    expect(await screen.findByText(/^Moved to .+: Call the plumber$/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Proposed Change" })).toBeNull();
    expect((await tasksRef!.listTasks()).map((t) => t.data.text)).toEqual(["Call the plumber"]);
    expect(ai.completeTurn).not.toHaveBeenCalled(); expect(ai.complete).not.toHaveBeenCalled();
    await undoIt();
    await waitFor(async () => expect((await tasksRef!.task(id))!.due).toBe(from));
  });

  it("an exact inbox command moves once without calling the model, and says the day it went to", async () => {
    const id = await setUpPlumber("u-w-det");
    await turnOnInbox();
    await ask("Move call the plumber to tomorrow");
    // Tomorrow is read off the clock: this once asserted "not 2026-10-29", which is itself tomorrow from the evening of 2026-10-27 (UTC) on, and
    // failed CI for every branch the moment the date turned. The receipt names the date, because "tomorrow" is not tomorrow for long.
    const t = plus(1);
    expect(await screen.findByText(`Moved to ${R(t)}: Call the plumber`)).toBeInTheDocument();
    expect(ai.completeTurn).not.toHaveBeenCalled();
    expect((await tasksRef!.task(id))!.due).toBe(t);
  });

  it.each([["on", true], ["unavailable", false]] as const)("with the AI %s, a change to a task he does not have says so, writes nothing and offers the task (J-01)", async (_how, on) => {
    ai.available = on;
    // With the AI on it is given a look first, by meaning. It finds nothing either.
    ai.completeTurn.mockResolvedValue(says(""));
    renderChat(`u-w-none-${on}`);
    await waitFor(() => expect(tasksRef).not.toBeNull());
    await ask(MOVE);
    await screen.findByText(/I Can.t Find Plumber in Your Tasks/i);
    expect(screen.queryByText(/^Saved: /)).toBeNull();
    expect(await tasksRef!.listTasks()).toHaveLength(0);
    expect(screen.getByRole("button", { name: /^Add It as a Task for/ })).toBeInTheDocument();
  });
});

// ---- THE INDEPENDENT REVIEW OF THE WRITE PATH (2026-10-24): what it found, held as tests ----

describe("the model's words cannot switch the guard off", () => {
  it("an unrelated lookup in the same turn does not exempt a claim", async () => {
    const id = await setUpPlumber("u-g-activity");
    ai.completeTurn
      .mockResolvedValueOnce(asks("get_activity", {}, "toolu_01ACTIVE1"))
      .mockResolvedValueOnce(asks("search_items", { query: "plumber" }, "toolu_01SEARCH1"))
      .mockResolvedValueOnce(asks("update_task", { ref: `task:${id}`, due: D1 }, "toolu_01UPDATE1"))
      .mockResolvedValueOnce(says("I've moved the plumber task to Friday."));
    await ask(IDEA);
    expect(await screen.findByText("Waiting for your OK on the card below · Nothing has changed yet")).toBeInTheDocument();
    expect((await stored()).some((m) => /I've moved/.test(m.text))).toBe(false);
    expect((await tasksRef!.task(id))!.due).toBe(D0);
  });

  it("a polite way of asking is still a request for a change: 'Can you please move it' answered 'Done! I've moved it' is not believed", async () => {
    const id = await setUpPlumber("u-g-polite");
    ai.completeTurn.mockResolvedValue(says("Done! I've moved it."));
    // "Can you please move the plumber task to Friday?" is moved in code now. This is the same politeness round something only the model reads.
    await ask("Can you please move the plumber thing to whenever my slowest day is?");
    // It says it twice and has nothing to show for it: what is left is the app's own question about his words, and his next line answers it.
    await screen.findByText("When To?");
    expect(ai.completeTurn).toHaveBeenCalledTimes(2);
    expect((await stored()).some((m) => /moved it/.test(m.text))).toBe(false);
    expect((await tasksRef!.task(id))!.due).toBe(D0);
  });

  it("a claim that comes with a cheerful 'no problem' is still a claim", async () => {
    const id = await setUpPlumber("u-g-noprob");
    scriptMove(id, "I've moved the plumber task to Friday, no problem.");
    await ask(IDEA);
    await screen.findByText("Waiting for your OK on the card below · Nothing has changed yet");
    expect((await stored()).some((m) => /no problem/.test(m.text))).toBe(false);
  });

  it("only the claiming sentences go: the rest of the answer is kept as the model wrote it, and the app's own line follows", async () => {
    const id = await setUpPlumber("u-g-surgery");
    scriptMove(id, "You have the dentist at 3. I've moved the plumber task to Friday. Anything else?");
    await ask(IDEA);
    // The card is a line of its own, up since it was asked for; the model's words come after it.
    await waitFor(async () => expect((await stored()).some((m) => m.role === "jarvis" && m.kind === "ai")).toBe(true));
    const bubble = (await stored()).find((m) => m.role === "jarvis" && m.kind === "ai")!;
    expect(bubble.text).toBe("You have the dentist at 3. Anything else?\nWaiting for your OK on the card below · Nothing has changed yet");
    // What the model kept is still its answer, so it still says so; the card stays up.
    expect(bubble.kind).toBe("ai");
    expect(await screen.findByRole("button", { name: "Move Task" })).toBeInTheDocument();
  });

  it("a turn that only reads what JARVIS did earlier is a report, and a true one", async () => {
    renderChat("u-g-report");
    ai.completeTurn.mockResolvedValueOnce(asks("get_activity", {})).mockResolvedValueOnce(says("I added Call the plumber at 9:12. I moved Pay rent to Friday."));
    await ask(REPORT);
    expect(await screen.findByText("I added Call the plumber at 9:12. I moved Pay rent to Friday.")).toBeInTheDocument();
  });
});

describe("the thread tells the truth about the cards when the turn ends", () => {
  it("a card tapped while the model is still writing is not described as waiting, and a pointer to it is dropped with nothing false in its place", async () => {
    const id = await setUpPlumber("u-g-race");
    let release!: (t: AITurn) => void;
    ai.completeTurn
      .mockResolvedValueOnce(asks("search_items", { query: "plumber" }, "toolu_01SEARCH1"))
      .mockResolvedValueOnce(asks("update_task", { ref: `task:${id}`, due: D1 }, "toolu_01UPDATE1"))
      .mockImplementationOnce(() => new Promise<AITurn>((r) => { release = r; }));
    await ask(IDEA);
    fireEvent.click(await screen.findByRole("button", { name: "Move Task" }));
    await screen.findByText(`Moved to ${R1}: Call the plumber`);
    expect((await tasksRef!.task(id))!.due).toBe(D1);

    release(says("I put the move on a card. Tap Move Task to confirm."));
    await waitFor(() => expect(ai.completeTurn).toHaveBeenCalledTimes(3));
    // The turn ends with a handful of promise ticks; give it them, then look at what was stored.
    await new Promise((r) => setTimeout(r, 80));
    expect((await stored()).map((m) => m.text)).toEqual([IDEA, `Moved to ${R1}: Call the plumber`]);
    expect(screen.queryByText(/Waiting for your OK/)).toBeNull();
  });

  it("two requests for one task in one reply leave one card, and the model is told which card replaced which", async () => {
    const id = await setUpPlumber("u-g-twice");
    ai.completeTurn
      .mockResolvedValueOnce(asks("search_items", { query: "plumber" }, "toolu_01SEARCH1"))
      .mockResolvedValueOnce({
        text: "",
        toolCalls: [
          { id: "toolu_01UPDATE1", name: "update_task" as never, input: { ref: `task:${id}`, due: D1 } },
          { id: "toolu_01UPDATE2", name: "update_task" as never, input: { ref: `task:${id}`, mark_done: true } },
        ],
        stop: "tool_use",
      })
      .mockResolvedValueOnce(says("Only the last change is on a card now."));
    await ask(IDEA);
    await screen.findByText("Only the last change is on a card now.");
    const groups = await screen.findAllByRole("group", { name: "Proposed Change" });
    expect(groups).toHaveLength(1);
    expect(groups[0]!.textContent).toContain("Mark it done");
    expect(groups[0]!.textContent).not.toContain(R1);

    const third = ai.completeTurn.mock.calls[2]![0] as { content: { content?: string }[] }[];
    const results = third[4]!.content.map((b) => JSON.parse(b.content!));
    expect(results[0]).not.toHaveProperty("replaced_earlier_card");
    expect(results[1].replaced_earlier_card).toEqual([["Change this task?", "Call the plumber", `Due ${C1} (was ${C0})`]]);
  });
});

describe("a card survives the session's token being refreshed", () => {
  it("the provider rebuilds every service on a new token; the card is the person's, and stays", async () => {
    // One store for both: a card is a record now (26 December 2026), and a test with no server has to be given the place it is kept.
    const store = new Store(new InMemoryAdapter());
    const tree = (token: string, withChat = true) => (
      <NotesProvider userId="u-g-token" accessToken={token} store={store}><Capture />{withChat && <ChatFlow />}</NotesProvider>
    );
    const view = render(tree("tok-1"));
    await waitFor(() => expect(tasksRef).not.toBeNull());
    const id = (await tasksRef!.createTask("Call the plumber", { due: D0 }))!;
    scriptMove(id);
    await ask(IDEA);
    await screen.findByRole("button", { name: "Move Task" });

    view.rerender(tree("tok-2"));
    expect(await screen.findByRole("button", { name: "Move Task" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Proposed Change" }).textContent).toContain(`Due ${C1} (was ${C0})`);
  });
});

describe("a task made by the model says where it came from", () => {
  it("is stamped as made in Chat, and carries nothing he did not say", async () => {
    renderChat("u-g-source");
    await waitFor(() => expect(tasksRef).not.toBeNull());
    ai.completeTurn
      .mockResolvedValueOnce(asks("create_task", { text: "Call the plumber about the leak", priority: "high" }))
      .mockResolvedValueOnce(says(""));
    // His own words, so it is saved as it is read, with no card and without the priority the model put on it.
    await ask("The leak is getting worse, so calling the plumber about the leak goes on my plate somehow");
    await screen.findByText("Added: Call the plumber about the leak");
    expect(screen.queryByRole("button", { name: "Add Task" })).toBeNull();
    const [made] = await tasksRef!.listTasks();
    expect(made!.data.source).toMatchObject({ type: "chat" });
    expect(Object.keys(made!.data).sort()).toEqual(["category", "done", "source", "text"]);
  });
});

describe("a new thing that opens with an edit verb reaches understanding", () => {
  it("'Clear the gutters before Friday' is a task to save, not a request to change one", async () => {
    renderChat("u-g-gutters");
    await waitFor(() => expect(tasksRef).not.toBeNull());
    await ask("Clear the gutters before Friday");
    await screen.findByText(/^Saved: Clear the Gutters/);
    const all = await tasksRef!.listTasks();
    expect(all.map((t) => t.data.text)).toEqual(["Clear the Gutters"]);
    expect(all[0]!.data.due).toBeTruthy();
    expect(ai.completeTurn).not.toHaveBeenCalled();
  });
});

// HIS OWN TASKS SAVE AT ONCE (Dave, 26 December 2026: "It was asking me to sign off and approve on adding tasks but I was still
// speaking"). These asked with a card, and a card he turned down was kept out of handled work. There is no card to turn down now.
describe("HAiGEN inbox and receipt loop", () => {
  // HIS OWN TASKS SAVE AT ONCE (Dave, 26 December 2026: "No approval card, ever"): one task, its actual receipt and its reversal, with no model, and no card for
  // even a moment (27 December 2026: this once passed by catching the card in the instant before the save landed).
  it.each([true, false])("saves his own inbox task once with no card, reads the actual receipt and reports the reversal without a model (the AI available: %s)", async (on) => {
    ai.available = on;
    renderChat(`core-inbox-${on}`);
    let carded = false;
    const watch = new MutationObserver(() => { if (screen.queryByRole("button", { name: "Add Task" }) || screen.queryByRole("button", { name: "Not Now" })) carded = true; });
    watch.observe(document.body, { childList: true, subtree: true });
    await ask("Jarvis, add a task to my inbox to call Henry");
    expect(await screen.findByText("Added: Call Henry")).toBeInTheDocument();
    watch.disconnect();
    expect(carded, "a card was drawn for his own words, if only for a moment").toBe(false);
    const tasks = await tasksRef!.listTasks();
    expect(tasks.map((t) => t.data.text)).toEqual(["Call Henry"]);
    await ask("What did you handle today?");
    expect(await screen.findByText(/^Today · 1 Thing Done/)).toHaveTextContent(/Added: Call Henry/);
    expect((await chatRef!.list()).at(-1)!.data.provenance?.refs?.[0]?.id).toBe(tasks[0]!.id);
    await undoIt();
    await waitFor(async () => expect(await tasksRef!.listTasks()).toHaveLength(0));
    await ask("Show my receipts");
    expect(await screen.findByText(/^Today · Nothing Done Here/)).toHaveTextContent(/Undone · Added: Call Henry/);
    expect((await chatRef!.list()).at(-1)!.data.provenance?.refs ?? []).toEqual([]);
    expect(ai.completeTurn).not.toHaveBeenCalled();
    expect(ai.complete).not.toHaveBeenCalled();
  });

  it("asks what the task should say, and his next line is the answer", async () => {
    renderChat("core-missing");
    await ask("Add a task to my inbox");
    await screen.findByText("What Should the Task Say?");
    expect(await tasksRef!.listTasks()).toHaveLength(0);
    // His words are not put back in the box to be finished by hand: what he says next is what the task says.
    expect(screen.getByPlaceholderText("Ask, Tell or Paste")).toHaveValue("");
    await ask("call Henry");
    await screen.findByText("Added: Call Henry");
    expect((await tasksRef!.listTasks()).map((t) => t.data.text)).toEqual(["Call Henry"]);
  });
});

it("closing a tool cancels its pending card and blocks the model's next request on this device; his own words still save", async () => {
  renderChat("limit-session");
  ai.completeTurn.mockResolvedValueOnce(asks("create_task", { text: "call Henry" })).mockResolvedValueOnce(says("That one is ready for you."));
  await ask(Q);
  await screen.findByRole("button", { name: "Add Task" });
  // The panel opens By freedom (pick h, Dave 2026-12-18: "Show Free first, then Ask me and Never. Expand the exact account and actions in each").
  for (const text of ["Chat Tools", "Ask Me", "Tasks and Reminders", "Turn Off", "Done"]) {
    // The tier's own head: My Task Inbox says Ask Me at its right too.
    fireEvent.click(await screen.findByText(text, text === "Ask Me" ? { selector: ".hg-freedom-head, .hg-freedom-head *" } : {}));
  }
  await waitFor(() => expect(screen.queryByRole("button", { name: "Add Task" })).toBeNull());
  ai.completeTurn.mockReset();
  ai.completeTurn.mockResolvedValueOnce(asks("create_task", { text: "call Sam" })).mockResolvedValue(says("That one is turned off."));
  await ask("Who else is worth calling about the plumber?");
  await screen.findByText(/turned off/i);
  expect(await tasksRef!.listTasks()).toHaveLength(0);
  // The switch is about what the AI may bring him, and the panel says so ("What HAiGEN thinks of by itself"). What he asks for himself is his ("his own words save tasks ... at once").
  await ask("Add a task to my inbox to call Sam");
  await screen.findByText("Added: Call Sam");
});

it("keeps an explicit decision at once, with its Undo, without a model", async () => {
  renderChat("local-decision");
  ai.available = false;
  await ask("Record this decision: Hold Friday for coaching");
  await screen.findByText("Saved decision · Hold Friday for coaching");
  expect(await decisionsRef!.list()).toHaveLength(1);
  expect(ai.completeTurn).not.toHaveBeenCalled();
  await undoIt();
  await waitFor(async () => expect(await decisionsRef!.list()).toHaveLength(0));
});

async function turnOnInbox() {
  for (const text of ["Chat Tools", "My Task Inbox", "You’re Free", "Done"]) {
    fireEvent.click(await screen.findByText(text));
  }
}

describe("Dave’s December 18 inbox ruling", () => {
  it("runs a change the model came up with on an owned inbox record, records it, logs its read and reverses it", async () => {
    const id = await setUpPlumber("free-move");
    await turnOnInbox();
    scriptMove(id);
    await ask(IDEA);
    await screen.findByText("Moved to " + R1 + ": Call the plumber");
    expect(screen.queryByRole("button", { name: "Move Task" })).toBeNull();
    expect((await tasksRef!.task(id))!.due).toBe(D1);
    expect((await chatRef!.list()).some(m => m.data.reads?.includes("search_items"))).toBe(true);
    await undoIt();
    await waitFor(async () => expect((await tasksRef!.task(id))!.due).toBe(D0));
  });
  it("creates an inbox task it came up with, records the result and reverses it", async () => {
    renderChat("free-create");
    await turnOnInbox();
    ai.completeTurn.mockResolvedValueOnce(asks("create_task", { text: "Call Henry" })).mockResolvedValueOnce(says(""));
    await ask(Q);
    await screen.findByText("Added: Call Henry");
    expect(screen.queryByRole("button", { name: "Add Task" })).toBeNull();
    expect(await tasksRef!.listTasks()).toHaveLength(1);
    await undoIt();
    await screen.findByText(/^Undone · Added: Call Henry/);
    expect(await tasksRef!.listTasks()).toHaveLength(0);
  });
  it("still asks for a linked task the model wants moved, a decision it came up with, and any delete", async () => {
    renderChat("free-linked");
    await turnOnInbox();
    const id = (await tasksRef!.createTask("Call the plumber", { due: D0, eventId: "linked" }))!;
    scriptMove(id);
    await ask(IDEA);
    await screen.findByRole("button", { name: "Move Task" });
    expect((await tasksRef!.task(id))!.due).toBe(D0);
    fireEvent.click(screen.getByText("Not Now"));
    await screen.findByText(/^Left it alone/);
    ai.completeTurn.mockResolvedValueOnce(asks("capture_decision", { decision: "Keep Friday open" })).mockResolvedValueOnce(says("It is on a card."));
    await thumbUp();
    await ask("Why is Friday always the problem?");
    await screen.findByRole("button", { name: "Save Decision" });
    expect(await decisionsRef!.list()).toHaveLength(0);
    fireEvent.click(screen.getByText("Not Now"));
    await thumbUp();
    // His own words, and a delete is a card all the same.
    await ask("delete the task call the plumber");
    await screen.findByRole("button", { name: "Delete Task" });
    fireEvent.click(screen.getByText("Not Now"));
    expect(await tasksRef!.task(id)).toBeTruthy();
    expect(await decisionsRef!.list()).toHaveLength(0);
  });
  it("completes a task by his word, with an Undo on the receipt", async () => {
    const id = await setUpPlumber("direct-done");
    await ask("complete call the plumber");
    await screen.findByText("Done: Call the plumber");
    expect((await tasksRef!.task(id))!.done).toBe(true);
    await undoIt();
    await screen.findByText("Undone · Call the plumber Is as It Was");
    expect((await tasksRef!.task(id))!.done).toBe(false);
  });
});

it("keeps the Undo on the line after a remount", async () => {
  const store = new Store(new InMemoryAdapter());
  const view = render(<NotesProvider userId="history-undo" store={store}><Capture /><ChatFlow key="first" /></NotesProvider>);
  await ask("Add a task to my inbox to call Henry");
  await screen.findByText("Added: Call Henry");
  view.rerender(<NotesProvider userId="history-undo" store={store}><Capture /><ChatFlow key="second" /></NotesProvider>);
  await screen.findByText("Added: Call Henry");
  await undoIt();
  await screen.findByText("Undone · Added: Call Henry");
  expect(await tasksRef!.listTasks()).toHaveLength(0);
});

it("a change whose receipt cannot be stored is not left behind unsaid", async () => {
  renderChat("receipt-down");
  await waitFor(() => expect(chatRef).not.toBeNull());
  // The line that says a thing is done is written after it is done. If that line cannot be kept, he still has to be told, one way or the other.
  const append = chatRef!.append.bind(chatRef!), revise = chatRef!.revise.bind(chatRef!), done = (p: { ask?: { state?: string } } | undefined) => p?.ask?.state === "done";
  vi.spyOn(chatRef!, "append").mockImplementation(async (data, ...rest) => { if (done(data.provenance)) throw Error("Storage failed"); return append(data, ...rest); });
  vi.spyOn(chatRef!, "revise").mockImplementation(async (id, text, p) => { if (done(p)) throw Error("Storage failed"); return revise(id, text, p); });
  await ask("Add a task to my inbox to call Henry");
  await waitFor(async () => {
    const there = (await tasksRef!.listTasks()).length, said = document.querySelector(".chat-thread")!.textContent ?? "";
    // Either it was taken back and he is told so, or it stands and the thread says it was added. Never one without the other.
    expect(there ? /Added: Call Henry/.test(said) : /Call Henry|reversed|Couldn|Not saved/i.test(said) || toast.show.mock.calls.length > 0).toBe(true);
  });
});

describe("Conversation catalog • separate approvals, every line", () => {
  // Five of these went to the model whole on 24 October 2026. Plain ones are done in code now, with the AI on or off, and none is ever half read: what the
  // code is not sure of still goes to the model in his own words, all of them.
  it.each(["The plumber business, sort it however you think is best", "Whatever Henry wanted last week, deal with that"])("hands the complete utterance to the dispatcher: %s", async text => {
    const id = await setUpPlumber("route-" + text.length);
    ai.completeTurn.mockResolvedValueOnce(says("Which record should I use?"));
    await ask(text);
    await screen.findByText("Which record should I use?");
    expect(ai.completeTurn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(ai.completeTurn.mock.calls[0]![0])).toContain(text);
    expect((await tasksRef!.task(id))!.done).toBe(false);
    expect(await tasksRef!.listTasks()).toHaveLength(1);
  });
  it("keeps two proposed tasks independently approvable", async () => {
    renderChat("two-independent");
    ai.completeTurn.mockResolvedValueOnce(asks("create_task", {text:"Buy milk"}))
      .mockResolvedValueOnce(asks("create_task", {text:"Get batteries"}, "toolu_02BBBBBB"))
      .mockResolvedValueOnce(says("Review both tasks."));
    // Proposed off a question: these are the model's idea, so each is a card. Tasks he asks for himself are in ChatFlow.ownWords.test.tsx.
    await ask(Q);
    await screen.findByText("Review both tasks.");
    expect(screen.getAllByRole("button",{name:"Add Task"})).toHaveLength(1);
    expect(screen.getByText("Get batteries")).toBeInTheDocument();
    expect(await tasksRef!.listTasks()).toHaveLength(0);
    fireEvent.click(screen.getAllByRole("button",{name:"Add Task"})[0]!);
    await waitFor(async()=>expect(await tasksRef!.listTasks()).toHaveLength(1));
    await screen.findByText("Added: Buy milk");
    // After one approval is answered the next never lands under a thumb that is still tapping: it opens on his tap (the 22 December agreement).
    expect(screen.queryByRole("button", { name: "Not Now" })).toBeNull();
    await thumbUp();
    fireEvent.click(screen.getByText("Get batteries"));
    await thumbUp();
    fireEvent.click(await screen.findByRole("button", { name: "Not Now" }));
    await waitFor(()=>expect(screen.queryByRole("button", { name:"Add Task" })).toBeNull());
    expect((await tasksRef!.listTasks()).map(t=>t.data.text)).toEqual(["Buy milk"]);
  });
});

it("a compound line saves his task at once and spends none of the Free grant", async () => {
  renderChat("partial-free");
  await turnOnInbox();
  const { loadGrants } = { loadGrants: () => localStorage.getItem("haigen.tools.partial-free.v1") };
  const before = loadGrants();
  await ask("Add a task to my inbox to buy milk and add a task to my inbox to call Henry");
  await waitFor(async () => expect((await tasksRef!.listTasks()).map((t) => t.data.text).sort()).toEqual(["Buy Milk", "Call Henry"]));
  expect(screen.queryByRole("button", { name: "Add Task" })).toBeNull();
  expect(ai.completeTurn).not.toHaveBeenCalled();
  // The grant is for what an assistant proposes; his own words do not draw on it.
  expect(loadGrants()).toBe(before);
});

it("with the AI off, both halves of a line are done as far as the app can take them", async () => {
  ai.available = false;
  const id = await setUpPlumber("offline-hand-off");
  const line = "Complete call the plumber and text Alex";
  await ask(line);
  await screen.findByText("Done: Call the plumber");
  expect((await tasksRef!.task(id))!.done).toBe(true);
  // Nobody by that name is in his contacts, so the text is his to send and it is on his list. Nothing is said to have been sent.
  expect(screen.queryByRole("button", { name: "Try Again" })).toBeNull();
  expect((await tasksRef!.listTasks()).filter((t) => !t.data.done).map((t) => t.data.text)).toEqual(["Text Alex"]);
  expect((await chatRef!.list()).filter(m => m.data.role === "user" && m.data.text === line)).toHaveLength(1);
});
