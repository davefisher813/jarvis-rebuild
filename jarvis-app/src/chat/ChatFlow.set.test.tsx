// @vitest-environment jsdom
// A SET HE SAYS IS LOGGED, IN THE CONVERSATION (10/10 item 23, Astra: "Say Front Hack Squat, warm-up, 270 for five. One 270 lb × 5
// receipt. Say Actually six. Same set corrected. Undo restores five ... No ... silent implausible saves."). Typing her sentence into
// the real app's one chat box answered "Saved for later". With the AI off, as here, every step below is the app's own.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useOptionalGym, useTasks, useNotes } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { forgetSet } from "../capture/lastSet";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: false } as unknown as AIService) }));
const toasts = vi.hoisted(() => [] as { message: string; onAction?: () => void }[]);
vi.mock("../shared/toast", () => ({ showToast: (t: { message: string; onAction?: () => void }) => { toasts.push(t); }, takeLastUndo: () => null }));

const refs: { gym: ReturnType<typeof useOptionalGym>; tasks: ReturnType<typeof useTasks> | null; notes: ReturnType<typeof useNotes> | null } = { gym: null, tasks: null, notes: null };
function Grab() { refs.gym = useOptionalGym(); refs.tasks = useTasks(); refs.notes = useNotes(); return null; }
const say = async (line: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: line } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const sets = async () => (await refs.gym!.listWorkouts()).flatMap((w) => w.data.exercises.flatMap((e) => e.sets.map((s) => `${e.name} ${s.w}x${s.r}${s.warmup ? " warm-up" : ""}`)));

beforeEach(() => { localStorage.clear(); toasts.length = 0; forgetSet(); });

describe("Chat: a set he says is logged, corrected and taken back", () => {
  it("one receipt, 'Actually six' corrects the same set, Undo restores five, and nothing else is made of the words", async () => {
    render(<NotesProvider userId="u-chat-set-1"><Grab /><ChatFlow /></NotesProvider>);
    await say("Front Hack Squat, warm-up, 270 for five.");
    expect(await screen.findByText("Logged Front Hack Squat Warm-Up 270 lb × 5 to Quick Log")).toBeInTheDocument();
    expect(await sets()).toEqual(["Front Hack Squat 270x5 warm-up"]);

    await say("Actually six.");
    expect(await screen.findByText("Changed to Front Hack Squat Warm-Up 270 lb × 6")).toBeInTheDocument();
    expect(await sets()).toEqual(["Front Hack Squat 270x6 warm-up"]);

    fireEvent.click((await screen.findAllByRole("button", { name: "Undo" })).at(-1)!);
    expect(await screen.findByText("Back to Front Hack Squat Warm-Up 270 lb × 5")).toBeInTheDocument();
    expect(await sets()).toEqual(["Front Hack Squat 270x5 warm-up"]);

    await say("Scratch that.");
    expect(await screen.findByText("Took Back Front Hack Squat Warm-Up 270 lb × 5")).toBeInTheDocument();
    expect(await sets()).toEqual([]);
    expect(await refs.tasks!.listTasks()).toHaveLength(0);
    expect(await refs.notes!.listNotes()).toHaveLength(0);
    expect(screen.queryByText(/Saved for later/)).toBeNull();
  });

  it("an unlikely number asks first, and Not Now logs nothing", async () => {
    render(<NotesProvider userId="u-chat-set-2"><Grab /><ChatFlow /></NotesProvider>);
    await say("Hack Squat, 1618 for 5.");
    expect(await screen.findByText("Log Hack Squat 1618 lb × 5?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    expect(await screen.findByText("Not Logged · Nothing Changed")).toBeInTheDocument();
    expect(await sets()).toEqual([]);
  });

  it("talk about a lift is not a set, and a line sent in between ends the correction", async () => {
    render(<NotesProvider userId="u-chat-set-3"><Grab /><ChatFlow /></NotesProvider>);
    await say("Hack Squat, 270 for 5.");
    await screen.findByText("Logged Hack Squat 270 lb × 5 to Quick Log");
    await say("Thanks");
    await waitFor(() => expect(screen.getAllByText("Thanks").length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 50));
    await say("Actually six.");
    await new Promise((r) => setTimeout(r, 150));
    // The set stands as he logged it: "Actually six" two messages later is not about it.
    expect(await sets()).toEqual(["Hack Squat 270x5"]);
    expect(screen.queryByText(/^Changed to/)).toBeNull();
  });

  // Dot's review of group 05 (24 December 2026): "'Actually six' must change only a uniquely identified last receipt in its context,
  // not a stale or newer unrelated set."
  it("another set arrives: 'Actually six' is about the newest one and the first stands", async () => {
    render(<NotesProvider userId="u-chat-set-4"><Grab /><ChatFlow /></NotesProvider>);
    await say("Hack Squat, 270 for 5.");
    await screen.findByText("Logged Hack Squat 270 lb × 5 to Quick Log");
    await say("Leg Press, 400 for 8.");
    await screen.findByText("Logged Leg Press 400 lb × 8 to Quick Log");
    await say("Actually six.");
    expect(await screen.findByText("Changed to Leg Press 400 lb × 6")).toBeInTheDocument();
    expect((await sets()).sort()).toEqual(["Hack Squat 270x5", "Leg Press 400x6"]);
  });

  it("another chat: 'Actually six' said in a different conversation changes nothing", async () => {
    const first = render(<NotesProvider userId="u-chat-set-5"><Grab /><ChatFlow /></NotesProvider>);
    await say("Hack Squat, 270 for 5.");
    await screen.findByText("Logged Hack Squat 270 lb × 5 to Quick Log");
    first.unmount();
    render(<NotesProvider userId="u-chat-set-5"><Grab /><ChatFlow thread="side-1" /></NotesProvider>);
    await say("Actually six.");
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByText(/^Changed to/)).toBeNull();
  });
});
