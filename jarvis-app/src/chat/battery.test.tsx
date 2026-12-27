// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useSchedule, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { dayPlus, isoOf } from "../ai/clock";
import { forgetCapture } from "../box/capturing";
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));

let tasks!: ReturnType<typeof useTasks>, schedule!: ReturnType<typeof useSchedule>;
function Grab() { tasks = useTasks(); schedule = useSchedule(); return null; }
const day = (n: number) => isoOf(dayPlus(new Date(), n));

type Way = "on" | "off" | "unreachable";
const WAYS: Way[] = ["on", "off", "unreachable"];
let n = 0;
function open(way: Way) {
  cleanup(); localStorage.clear(); forgetCapture();
  ai.available = way !== "off";
  ai.complete.mockReset(); ai.completeTurn.mockReset();
  const answer = { text: "ok", toolCalls: [], stop: "end_turn" };
  if (way === "unreachable") { ai.complete.mockRejectedValue(new TypeError("Failed to fetch")); ai.completeTurn.mockRejectedValue(new TypeError("Failed to fetch")); }
  else { ai.complete.mockResolvedValue("ok"); ai.completeTurn.mockResolvedValue(answer); }
  // His own level (his ruling of the five calls: his own events save right away), as his account holds it (power.ts).
  const user = `battery-${way}-${++n}`;
  writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 });
  render(<NotesProvider userId={user} store={new Store(new InMemoryAdapter())}><Grab /><ChatFlow /></NotesProvider>);
}
async function say(line: string) {
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: line } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
}
const thread = () => document.querySelector(".chat-thread")!.textContent ?? "";

describe("Dave's own sentence, 26 December 2026, 5:45 PM", () => {
  const SAID = "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30.";
  for (const way of WAYS) it(`is two events, at once, with no card and no question, with the AI ${way}`, async () => {
    open(way);
    await say(SAID);
    await waitFor(async () => expect(await schedule.listEvents()).toHaveLength(2));
    const made = (await schedule.listEvents()).map((e) => e.data).sort((a, b) => a.start.localeCompare(b.start));
    expect(made.map((e) => [e.title, e.date, e.start, e.end])).toEqual([
      ["Elite Squad Workout", day(1), "10:30", "12:30"],
      ["Lesson with Ryan Lem", day(1), "12:30", "13:30"],
    ]);
    expect(await tasks.listTasks()).toHaveLength(0);
    await waitFor(() => expect(thread()).toContain("All 2 Done"));
    expect(screen.queryByRole("group", { name: /Approval|Question|Choice|Proposed/ })).toBeNull();
    expect(thread()).not.toMatch(/want me to|can.t|only tasks/i);
    // It never waited on a model for it.
    expect(ai.complete.mock.calls.length + ai.completeTurn.mock.calls.length).toBe(0);
    // One Undo takes both back.
    fireEvent.click(screen.getByRole("button", { name: "Undo All 2" }));
    await waitFor(async () => expect(await schedule.listEvents()).toHaveLength(0));
  });
});
