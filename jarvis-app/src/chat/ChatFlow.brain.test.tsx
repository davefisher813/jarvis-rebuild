// @vitest-environment jsdom
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat, useSchedule, useTasks, useTracker } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { AIProviderError } from "../ai/providerFailure";
import { dayPlus, isoOf } from "../ai/clock";

// THE FIVE FAILURES OF 22 DECEMBER 2026, EACH ON EVERY ROAD: tools on, tools off, the AI gone, the AI failing.
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o), takeLastUndo: () => {
  const t = toast.show.mock.calls.at(-1)?.[0] as { message: string; onAction?: () => void } | undefined;
  t?.onAction?.();
  return t?.onAction ? t.message : null;
} }));
const flags = vi.hoisted(() => ({ tools: true }));
vi.mock("../substrate/flags", async (orig) => {
  const real = await orig<typeof import("../substrate/flags")>();
  return { ...real, flagOn: (f: Parameters<typeof real.flagOn>[0]) => (f === "chat_tools_v1" ? flags.tools : real.flagOn(f)) };
});
let tasks!: ReturnType<typeof useTasks>, chat!: ReturnType<typeof useChat>, schedule!: ReturnType<typeof useSchedule>, tracker!: ReturnType<typeof useTracker>;
function Grab() { tracker = useTracker(); tasks = useTasks(); chat = useChat(); schedule = useSchedule(); return null; }
let n = 0;
// His own level (Dave, 2026-12-22, "Save Events Right Away"): since 24 December 2026 it is a setting, so the account is given it here.
const hisLevel = (user: string) => writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 });
const open = () => { hisLevel("brain-" + ++n); return render(<NotesProvider userId={"brain-" + n}><Grab /><ChatFlow /></NotesProvider>); };
const ask = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Send" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const last = async () => (await chat.list()).filter((m) => m.data.role === "jarvis").at(-1)?.data.text ?? "";
const roads = [["tools on", () => {}], ["tools off", () => { flags.tools = false; }], ["no AI", () => { ai.available = false; }],
  ["the AI failing", () => { ai.complete.mockRejectedValue(new Error("boom")); ai.completeTurn.mockRejectedValue(new Error("boom")); }]] as const;

beforeEach(() => {
  cleanup();
  ai.complete.mockReset().mockResolvedValue("ok"); ai.completeTurn.mockReset().mockResolvedValue({ text: "ok", toolCalls: [], stop: "end_turn" });
  ai.available = true; toast.show.mockReset(); flags.tools = true;
});

describe.each(roads)("with %s", (_name, set) => {
  beforeEach(() => set());

  it("Delete all my tasks: a card, nothing gone before the tap, all gone after it, all back on Undo", async () => {
    open();
    for (const t of ["Call the plumber", "Buy eggs", "Fix the gate"]) await tasks.createTask(t);
    await ask("Delete all my tasks.");
    const yes = await screen.findByRole("button", { name: "Delete 3 Tasks" });
    expect((await tasks.listTasks()).map((t) => t.data.text).sort()).toEqual(["Buy eggs", "Call the plumber", "Fix the gate"]);
    fireEvent.click(yes);
    await waitFor(async () => expect(await tasks.listTasks()).toHaveLength(0));
    await waitFor(async () => expect(await last()).toBe("Deleted 3 Tasks"));
    const undo = toast.show.mock.calls.at(-1)![0] as { onAction: () => void };
    undo.onAction(); undo.onAction();
    await waitFor(async () => expect(await tasks.listTasks()).toHaveLength(3));
    await waitFor(async () => expect(await last()).toBe("Undone · 3 Tasks Back"));
  });
  it("Not Now deletes nothing", async () => {
    open();
    await tasks.createTask("Buy eggs");
    await ask("clear all my tasks");
    fireEvent.click(await screen.findByRole("button", { name: "Not Now" }));
    await waitFor(async () => expect(await last()).toMatch(/Nothing was deleted/));
    expect(await tasks.listTasks()).toHaveLength(1);
  });
  it("nonsense is not filed: it asks, and his tap still can", async () => {
    open();
    await ask("xzqj kwzv blorp fnoodle");
    await waitFor(async () => expect(await last()).toMatch(/doesn't look like a task or a note/));
    expect(await tasks.listTasks()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Save as Note" })).toBeInTheDocument();
  });
  it("Book me a flight to Boston: asks for what is missing, then puts the answer on a card", async () => {
    open();
    await ask("Book me a flight to Boston.");
    await waitFor(async () => expect(await last()).toMatch(/What day do you leave/));
    expect(await tasks.listTasks()).toHaveLength(0);
    await waitFor(() => expect(screen.getByPlaceholderText("Ask, Tell or Paste")).toHaveValue(""));
    await ask("Jan 5 to Jan 8 from Philly");
    fireEvent.click(await screen.findByRole("button", { name: "Save Task" }));
    await waitFor(async () => expect((await tasks.listTasks()).map((t) => [t.data.text, t.data.notes])).toEqual([["Book a Flight to Boston", "Jan 5 to Jan 8 from Philly"]]));
  });
  it("What's my schedule tomorrow: the answer, from the records", async () => {
    open();
    await waitFor(() => expect(schedule).toBeTruthy());
    await schedule.createEvent("Practice", { date: isoOf(dayPlus(new Date(), 1)), start: "08:30" } as never);
    await ask("What's my schedule tomorrow.");
    await waitFor(async () => expect(await last()).toMatch(/^Tomorrow(, .+)? · 1 Event\nPractice · 8:30 AM$/));
    expect(ai.completeTurn).not.toHaveBeenCalled();
  });
});

describe("a delete by name", () => {
  it("cards the one it names, and never saves the words", async () => {
    open();
    await tasks.createTask("Call the plumber"); await tasks.createTask("Buy eggs");
    await ask("delete call the plumber");
    fireEvent.click(await screen.findByRole("button", { name: "Delete Task" }));
    await waitFor(async () => expect((await tasks.listTasks()).map((t) => t.data.text)).toEqual(["Buy eggs"]));
  });
  it("what it cannot find it says, and deletes and saves nothing", async () => {
    open();
    await tasks.createTask("Buy eggs");
    await ask("delete the banquet");
    await waitFor(async () => expect(await last()).toMatch(/can't find .*Nothing was deleted/));
    expect(await tasks.listTasks()).toHaveLength(1);
  });
});

describe("a long message", () => {
  const long = "please read this whole test message carefully ".repeat(1500);
  // 24 December 2026 ("Long messages go whole. No cutting, no silent limit."): 69,000 characters reach the AI as he wrote them.
  it("reaches the AI whole", async () => {
    open();
    await ask(long);
    await waitFor(() => expect(ai.completeTurn).toHaveBeenCalled());
    expect(JSON.stringify(ai.completeTurn.mock.calls[0]![0])).toContain(long.trim());
    await waitFor(async () => expect(await last()).toBe("ok"));
  });
  it("past what the AI takes at once, it goes in a size it takes", async () => {
    open();
    await ask(long + long);
    await waitFor(() => expect(ai.completeTurn).toHaveBeenCalled());
    const sent = JSON.stringify(ai.completeTurn.mock.calls[0]![0]);
    expect(sent.length).toBeLessThan(110_000);
    expect(sent).toMatch(/repeated \d+ times/);
    await waitFor(async () => expect(await last()).toBe("ok"));
  });
  it("too much to send is sent once more, shorter, before he is told anything", async () => {
    ai.completeTurn.mockRejectedValueOnce(new AIProviderError("AI_PROVIDER_TOO_LARGE"));
    open();
    await ask("What do you make of this? " + Array.from({ length: 3000 }, (_, i) => "item" + i).join(" "));
    await waitFor(() => expect(ai.completeTurn).toHaveBeenCalledTimes(2));
    await waitFor(async () => expect((await chat.list()).map((m) => m.data.text)).toContain("ok"));
  });
  it("a real failure keeps his words and offers to keep them for good", async () => {
    ai.completeTurn.mockRejectedValue(new Error("boom"));
    open();
    await ask(long);
    await waitFor(async () => expect(await last()).toMatch(/Your message is still here/));
    expect(await screen.findByRole("button", { name: "Save as Note" })).toBeInTheDocument();
  });
});

it("an empty answer after a screened claim is never silence", async () => {
  ai.completeTurn.mockResolvedValue({ text: "", toolCalls: [], stop: "end_turn" });
  open();
  await ask("why is the sky so moody about the plumber");
  await waitFor(async () => expect(await last()).toBeTruthy());
});

// DUET'S LINES (23 December 2026): each of these reached the wrong lane, or none, on the build of that night.
describe.each(roads)("Duet's lines, %s", (_name, set) => {
  beforeEach(() => set());
  const practice = () => schedule.createEvent("Practice", { date: isoOf(dayPlus(new Date(), 1)), start: "15:00", end: "16:00" });
  const start = async (id: string) => (await schedule.listEvents()).find((e) => e.id === id)?.data.start;

  it("move practice to 5 keeps the afternoon, actually 5:30 moves the same one, undo that puts it back", async () => {
    open();
    const id = (await practice())!;
    await ask("move practice to 5");
    await waitFor(async () => expect(await start(id)).toBe("17:00"));
    await waitFor(async () => expect(await last()).toMatch(/Was .*3:00 PM/));
    await ask("actually 5:30");
    await waitFor(async () => expect(await start(id)).toBe("17:30"));
    await waitFor(async () => expect(await last()).toMatch(/5:30 PM/));
    await ask("undo that");
    await waitFor(async () => expect(await start(id)).toBe("17:00"));
  });
  it("money he spent goes to his tracker, after a card", async () => {
    open();
    await ask("spent 42 on gas");
    // The build with no tools has no cards for a capture; it keeps its old save and Undo.
    if (!flags.tools) return waitFor(async () => expect((await tracker.load()).txs).toHaveLength(1));
    const yes = await screen.findByRole("button", { name: "Approve" });
    expect((await tracker.load()).txs).toHaveLength(0);
    fireEvent.click(yes);
    await waitFor(async () => expect((await tracker.load()).txs).toHaveLength(1));
    expect(await tasks.listTasks()).toHaveLength(0);
  });
  it("what's next is the next thing on the calendar", async () => {
    open();
    await practice();
    await ask("how long till my next thing");
    await waitFor(async () => expect(await last()).toMatch(/^Practice · .*3:00 PM/));
  });
  it("cancel everything tomorrow is one card with the names, and Undo brings them back", async () => {
    open();
    await practice();
    await ask("cancel everything tomorrow");
    const yes = await screen.findByRole("button", { name: "Cancel 1 Event" });
    expect(document.querySelector(".ask-card")!.textContent).toContain("Practice");
    expect(await schedule.listEvents()).toHaveLength(1);
    fireEvent.click(yes);
    await waitFor(async () => expect(await schedule.listEvents()).toHaveLength(0));
    await waitFor(() => expect(toast.show).toHaveBeenCalled());
    (toast.show.mock.calls.at(-1)![0] as { onAction: () => void }).onAction();
    await waitFor(async () => expect(await schedule.listEvents()).toHaveLength(1));
  });
});
