// @vitest-environment jsdom
// AI COACH CHAT (24 December 2026): the one conversation, in a chat of its own, answering from his training log.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useCategories, useChat, useGym } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import type { SetEntry } from "../gym/types";
import { COACH_THREAD } from "./coachThread";
import { readCoach } from "../gym/coach";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const refs: { gym?: ReturnType<typeof useGym>; cats?: ReturnType<typeof useCategories>; chat?: ReturnType<typeof useChat> } = {};
function Grab() { refs.gym = useGym(); refs.cats = useCategories(); refs.chat = useChat(); return null; }
const start = async (user: string, hidden = false) => {
  const view = render(<NotesProvider userId={user}><Grab /></NotesProvider>);
  await act(async () => {
    await refs.cats!.restore("body", { name: "Body", color: "red", order: 0, kind: "health", ...(hidden ? { private: true } : {}) } as never);
    for (const [back, w] of [[7, 180], [1, 185]] as const) {
      const at = new Date(day(back) + "T17:00:00").getTime();
      await refs.gym!.saveWorkout({ programId: "", dayId: "push", dayName: "Push Day", date: day(back), startedAt: at, endedAt: at + 40 * 60_000,
        exercises: [{ exerciseId: "bench", name: "Bench Press", kind: "weight_reps", unit: "lb", sets: [{ id: "a" + back, w, r: 8 } as SetEntry] }] });
    }
  });
  view.rerender(<NotesProvider userId={user}><Grab /><ChatFlow thread={COACH_THREAD} /></NotesProvider>);
};
const say = async (line: string) => {
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: line } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
};
const thread = () => document.querySelector(".chat-thread")!.textContent ?? "";
const sent = () => JSON.stringify([...ai.complete.mock.calls, ...ai.completeTurn.mock.calls]);

beforeEach(() => { localStorage.clear(); ai.available = false; ai.complete.mockReset().mockResolvedValue("Rest a little longer between sets."); ai.completeTurn.mockReset().mockResolvedValue({ text: "Rest a little longer between sets.", toolCalls: [], stop: "end_turn" }); });

describe("the coach chat", () => {
  it("answers from the log with the AI off, and its answer opens the workout", async () => {
    await start("coach-1");
    expect(await screen.findByText("Ask About Your Training")).toBeInTheDocument();
    await say("How was my last workout?");
    await waitFor(() => expect(thread()).toContain("Bench Press 185 Lb × 8, Up 5 Lb"));
    await say("How is my bench doing?");
    await waitFor(() => expect(thread()).toContain("Best 185 Lb × 8"));
    // It has its own line in the sidebar, so it is not listed again under Your Chats.
    expect(await refs.chat!.threads()).toEqual([]);
    expect((await refs.chat!.in(null).list())).toHaveLength(0);
  });
  it("gives the model the log, as data", async () => {
    ai.available = true;
    await start("coach-2");
    await say("Why does my bench feel slow off the chest?");
    await waitFor(() => expect(thread()).toContain("Rest a little longer between sets."));
    expect(sent()).toContain("TRAINING LOG, as data");
    expect(sent()).toContain("185");
  });
  it("gives it none of the log while the Health area is private, not even an answer already in the chat", async () => {
    ai.available = true;
    await start("coach-3", true);
    await say("How is my bench doing?");
    await waitFor(() => expect(thread()).toContain("Best 185 Lb × 8"));
    await say("Why does my bench feel slow off the chest?");
    await waitFor(() => expect(thread()).toContain("Rest a little longer between sets."));
    expect(sent()).toContain("keep their Health area private");
    expect(sent()).not.toContain("TRAINING LOG, as data");
    expect(sent()).not.toMatch(/185|Push Day/);
  });
});

describe("what counts as a question about his training", () => {
  const scene = readCoach([], [{ id: "w", data: { programId: "", dayId: "d", dayName: "Push Day", date: day(1), startedAt: 1, endedAt: 1, exercises: [{ exerciseId: "b", name: "Bench Press", kind: "weight_reps", unit: "lb", sets: [{ id: "1", w: 185, r: 8 } as SetEntry] }] } }], day(0));
  it("in the main conversation, only a plain question about his own lifting", () => {
    for (const q of ["How was my last workout?", "How is my bench press doing?", "What's my best bench?", "How many workouts did I do this week?"]) expect(scene.answer(q), q).not.toBeNull();
    for (const q of ["What's next?", "What's next today?", "How was the session with Marco?", "What did I do yesterday?", "Milk", "Schedule a workout Friday at 6", "Remind me to bench tomorrow", "How is my week looking?", "What's my schedule tomorrow?", "When is my next training session with Josh?", "How do I fix my bench?"]) expect(scene.answer(q), q).toBeNull();
  });
  it("names the day the Training page names: the program he picked, on the weekday it is pinned to", () => {
    const pinned = (new Date().getDay() + 6) % 7;
    const prog = (id: string, name: string, pins: number[]) => ({ id, data: { name, createdAt: 1, weeks: [{ days: [
      { id: id + "1", name: name + " One", pinDays: [(pinned + 1) % 7], exercises: [{ id: "x", name: "Row", kind: "done", sets: [] }] },
      { id: id + "2", name: name + " Two", pinDays: pins, exercises: [{ id: "y", name: "Squat", kind: "done", sets: [] }] } ] }] } }) as never;
    const list = [prog("a", "First", [pinned]), prog("b", "Picked", [pinned])];
    expect(readCoach(list, [], day(0)).answer("What's next?", { here: true })!.text).toContain("First Two Is Next, Today");
    localStorage.setItem("jarvis.gym.activeProgram.v1", "b");
    expect(readCoach(list, [], day(0)).answer("What's next?", { here: true })!.text).toContain("Picked Two Is Next, Today");
  });
  it("in the coach chat, advice and pain are never answered from a table", () => {
    for (const q of ["Should I bench today?", "My bench hurts, what now?", "Why is my bench stuck at the bottom, form?"]) expect(scene.answer(q, { here: true })?.text ?? "", q).not.toMatch(/185/);
    expect(scene.answer("What's next?", { here: true })).not.toBeNull();
  });
});
