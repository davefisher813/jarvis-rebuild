// @vitest-environment jsdom
// 10/10 ITEM 23, A SET BY VOICE (Astra): "Say Front Hack Squat, warm-up, 270 for five. One 270 lb × 5 receipt. Say Actually six. Same
// set corrected. Undo restores five. Test gym noise, offline capture, a repeated transcript and typed replacements. No stacked digits,
// hidden rows or silent implausible saves."
// This is the engine under the box, run through the real box. It changes no workout page: those wait on Dave's sign-off of the renders.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useEffect, useState } from "react";
import type React from "react";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useNotes, useTasks, useOptionalGym } from "../data/NotesProvider";
import { AIService } from "../ai/AIService";
import QuickCapture from "./QuickCapture";
import { readSpokenSet, reportedLift, unlikelySet } from "./spokenSet";
import { readSetCorrection } from "./setCorrection";
import { forgetSet, recallSet, rememberSet, repeatedSet, CORRECT_FOR_MS, REPEAT_MS } from "./lastSet";
import { STARTER_EXERCISES } from "../gym/starterLibrary";
import { writeLive, readLive, clearLive } from "../gym/liveSession";
import { todayISO } from "../ai/useAIContext";

const toasts = vi.hoisted(() => [] as { message: string; actionLabel?: string; onAction?: () => void }[]);
vi.mock("../shared/toast", () => ({ showToast: (t: { message: string; actionLabel?: string; onAction?: () => void }) => { toasts.push(t); } }));

// The microphone, stood in for: the box is handed the words the way a finished clip hands them over.
const mic = vi.hoisted(() => ({ onText: null as null | ((words: string, final: boolean) => void) }));
vi.mock("../shared/useDictation", async (orig) => ({
  ...(await orig<typeof import("../shared/useDictation")>()),
  useDictation: (o: { onText: (words: string, final: boolean) => void }) => { mic.onText = o.onText; return { status: "idle", error: null, supported: true, start: () => {}, stop: () => {}, cancel: () => {}, stream: null, startedAt: null, canRetry: false, retry: () => {} }; },
}));

const NAMES = STARTER_EXERCISES.map((e) => e.name);
const refs: { notes: ReturnType<typeof useNotes> | null; tasks: ReturnType<typeof useTasks> | null; gym: ReturnType<typeof useOptionalGym> } = { notes: null, tasks: null, gym: null };
function Grab({ children }: { children: React.ReactNode }) {
  refs.notes = useNotes(); refs.tasks = useTasks(); refs.gym = useOptionalGym();
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(true), []);
  return ok ? <>{children}</> : null;
}
// One provider for the visit; each line is said into a box opened fresh inside it, as the app opens it.
let reopen: (() => void) | null = null;
function Box() {
  const [n, setN] = useState(0);
  reopen = () => setN((x) => x + 1);
  return <QuickCapture key={n} ai={new AIService({ available: false })} onClose={() => {}} />;
}
const mount = (userId: string) => render(<NotesProvider userId={userId}><Grab><Box /></Grab></NotesProvider>);
const type = async (line: string) => fireEvent.change(await screen.findByLabelText("Paste or Type"), { target: { value: line } });
const sets = async () => (await refs.gym!.listWorkouts()).flatMap((w) => w.data.exercises.flatMap((e) => e.sets.map((s) => ({ name: e.name, w: s.w, r: s.r, warmup: s.warmup }))));
/** Say a line into a fresh box and tap its button, as each new visit to the box does. */
let mounted = "";
async function say(user: string, line: string, button: string) {
  if (mounted !== user) { cleanup(); mount(user); mounted = user; }
  else act(() => reopen!());
  await type(line);
  fireEvent.click(await screen.findByText(button));
}
/** The same, with the words arriving from the microphone. */
async function speak(user: string, line: string, button: string) {
  if (mounted !== user) { cleanup(); mount(user); mounted = user; }
  else act(() => reopen!());
  await screen.findByLabelText("Paste or Type");
  act(() => mic.onText!(line, true));
  fireEvent.click(await screen.findByText(button));
}

beforeEach(() => { localStorage.clear(); toasts.length = 0; forgetSet(); mounted = ""; });

describe("her sentence, read", () => {
  it("'Front Hack Squat, warm-up, 270 for five' is that lift, a warm-up, 270 by 5, once", () => {
    const s = readSpokenSet("Front Hack Squat, warm-up, 270 for five.", NAMES)!;
    expect(s).toMatchObject({ name: "Front Hack Squat", w: 270, r: 5, sets: 1, unit: "lb", kind: "warmup" });
    // It is a report of a lift, so it is logged and never handed to the conversation.
    expect(reportedLift("Front Hack Squat, warm-up, 270 for five.", s)).toBe(true);
    // The plain lift, the drop set, and a lift with no kind said.
    expect(readSpokenSet("hack squat 270 for 5", NAMES)).toMatchObject({ name: "Hack Squat", w: 270, r: 5 });
    expect(readSpokenSet("hack squat 270 for 5", NAMES)!.kind).toBeUndefined();
    expect(readSpokenSet("Hack Squat drop set 180 for 12", NAMES)).toMatchObject({ kind: "drop", w: 180, r: 12 });
  });
  it("gym noise is not a set: half a sentence, a lift with no numbers, numbers with no lift", () => {
    for (const noise of ["hack squat uh", "yeah one more", "270 for 5", "come on two more let's go", "front hack", "squat rack is taken"]) expect(readSpokenSet(noise, NAMES), noise).toBeNull();
  });
});

describe("'Actually six'", () => {
  const last = { w: 270, r: 5 };
  it("a bare number is the one it is plainly nearer", () => {
    expect(readSetCorrection("Actually six.", last)).toEqual({ kind: "patch", r: 6 });
    expect(readSetCorrection("actually 275", last)).toEqual({ kind: "patch", w: 275 });
    expect(readSetCorrection("no, 6", last)).toEqual({ kind: "patch", r: 6 });
    expect(readSetCorrection("No, actually six", last)).toEqual({ kind: "patch", r: 6 });
  });
  it("said in full it is taken as said", () => {
    expect(readSetCorrection("make it 275 for 4", last)).toEqual({ kind: "patch", w: 275, r: 4 });
    expect(readSetCorrection("I meant 6 reps", last)).toEqual({ kind: "patch", r: 6 });
    expect(readSetCorrection("that was 265 pounds", last)).toEqual({ kind: "patch", w: 265 });
    expect(readSetCorrection("actually 272.5", last)).toEqual({ kind: "patch", w: 272.5 });
  });
  it("a number near both is asked about, never guessed", () => {
    expect(readSetCorrection("actually 12", { w: 20, r: 15 })).toEqual({ kind: "ask", n: 12 });
  });
  it("'scratch that' takes the set back", () => {
    expect(readSetCorrection("Scratch that", last)).toEqual({ kind: "undo" });
  });
  it("anything that does not open like a correction is not one", () => {
    for (const line of ["six", "Hack Squat 270 for 6", "actually call Marco", "no meeting Friday", "actually"]) expect(readSetCorrection(line, last), line).toBeNull();
  });
});

describe("an unlikely number, and the same words twice", () => {
  it("a number nobody lifts, or twice his heaviest, is unlikely; an ordinary set is not", () => {
    expect(unlikelySet({ w: 1618, r: 5, unit: "lb" })).toBe("weight");
    expect(unlikelySet({ w: 270, r: 55, unit: "lb" })).toBeNull();
    expect(unlikelySet({ w: 270, r: 555, unit: "lb" })).toBe("reps");
    expect(unlikelySet({ w: 700, r: 5, unit: "lb" }, { w: 280 })).toBe("best");
    expect(unlikelySet({ w: 300, r: 5, unit: "lb" }, { w: 280 })).toBeNull();
    expect(unlikelySet({ w: 270, r: 5, unit: "lb" })).toBeNull();
    expect(unlikelySet({ w: 700, r: 3, unit: "kg" })).toBe("weight");
  });
  it("the same words inside ten seconds are one set; later they are a second set; a correction is about the last set for five minutes", () => {
    const set = readSpokenSet("hack squat 270 for 5", NAMES)!;
    const logged = { where: "quick" as const, name: "Hack Squat", undo: async () => {}, at: { ids: [] } };
    rememberSet({ text: "Hack squat, 270 for 5.", set, logged, at: 1_000_000 });
    expect(repeatedSet("hack squat 270 for 5", 1_000_000 + REPEAT_MS - 1)).toBe(true);
    expect(repeatedSet("hack squat 270 for 5", 1_000_000 + REPEAT_MS + 1)).toBe(false);
    expect(repeatedSet("hack squat 275 for 5", 1_000_000 + 1000)).toBe(false);
    expect(recallSet(1_000_000 + CORRECT_FOR_MS - 1)).not.toBeNull();
    expect(recallSet(1_000_000 + CORRECT_FOR_MS + 1)).toBeNull();
  });
});

describe("through the real box", () => {
  it("one receipt; 'Actually six' corrects the same set; Undo restores five", async () => {
    await say("u-vs-1", "Front Hack Squat, warm-up, 270 for five.", "Log Set");
    await waitFor(() => expect(toasts).toHaveLength(1));
    expect(toasts[0]!.message).toBe("Logged Front Hack Squat Warm-Up 270 lb × 5 to Quick Log");
    expect(await sets()).toEqual([{ name: "Front Hack Squat", w: 270, r: 5, warmup: true }]);

    await say("u-vs-1", "Actually six.", "Fix Set");
    await waitFor(() => expect(toasts).toHaveLength(2));
    expect(toasts[1]!.message).toBe("Changed to Front Hack Squat Warm-Up 270 lb × 6");
    // The same set, corrected: still one, and nothing else was made of the words.
    expect(await sets()).toEqual([{ name: "Front Hack Squat", w: 270, r: 6, warmup: true }]);
    expect(await refs.tasks!.listTasks()).toHaveLength(0);
    expect(await refs.notes!.listNotes()).toHaveLength(0);

    toasts[1]!.onAction!();
    await waitFor(async () => expect(await sets()).toEqual([{ name: "Front Hack Squat", w: 270, r: 5, warmup: true }]));
  });

  it("a correction is about the LAST set only: the one before it is never touched, and 'scratch that' takes back only the last", async () => {
    await say("u-vs-6", "Hack Squat, 270 for 5.", "Log Set");
    await waitFor(() => expect(toasts).toHaveLength(1));
    await say("u-vs-6", "Hack Squat, 280 for 3.", "Log Set");
    await waitFor(() => expect(toasts).toHaveLength(2));
    await say("u-vs-6", "Actually 4", "Fix Set");
    await waitFor(() => expect(toasts).toHaveLength(3));
    expect((await sets()).map((x) => `${x.w}x${x.r}`)).toEqual(["270x5", "280x4"]);
    await say("u-vs-6", "Scratch that.", "Fix Set");
    await waitFor(() => expect(toasts).toHaveLength(4));
    expect(toasts[3]!.message).toBe("Took Back Hack Squat 280 lb × 4");
    expect((await sets()).map((x) => `${x.w}x${x.r}`)).toEqual(["270x5"]);
  });

  it("with no set before it, 'Actually six' is not a correction and no set is made of it", async () => {
    await say("u-vs-2", "Actually six.", "Capture");
    await waitFor(async () => expect((await refs.tasks!.listTasks()).length + (await refs.notes!.listNotes()).length).toBeGreaterThan(0));
    expect(await sets()).toEqual([]);
  });

  it("the same transcript arriving twice is one set; the same line TYPED twice is two, because he is filling in sets he did", async () => {
    await speak("u-vs-3", "Hack Squat, 270 for 5.", "Log Set");
    await waitFor(() => expect(toasts).toHaveLength(1));
    await speak("u-vs-3", "Hack Squat, 270 for 5.", "Log Set");
    await waitFor(() => expect(toasts).toHaveLength(2));
    expect(toasts[1]!.message).toBe("Already Logged · Say It Again in a Moment for Another Set");
    expect(await sets()).toHaveLength(1);
    await say("u-vs-3", "Hack Squat, 270 for 5.", "Log Set");
    await waitFor(() => expect(toasts).toHaveLength(3));
    expect(await sets()).toHaveLength(2);
  });

  it("an unlikely number is asked about first: Cancel saves nothing, Log It saves it", async () => {
    await say("u-vs-4", "Hack Squat, 1618 for 5.", "Log Set");
    expect(await screen.findByText("Log Hack Squat 1618 lb × 5?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
    await new Promise((r) => setTimeout(r, 30));
    expect(await sets()).toEqual([]);
    expect(toasts).toHaveLength(0);
    fireEvent.click(await screen.findByText("Log Set"));
    fireEvent.click(await screen.findByText("Log It"));
    await waitFor(() => expect(toasts).toHaveLength(1));
    expect(await sets()).toHaveLength(1);
  });

  it("a correction to an unlikely number is asked about too, and 'scratch that' takes the set back", async () => {
    await say("u-vs-5", "Hack Squat, 270 for 5.", "Log Set");
    await waitFor(() => expect(toasts).toHaveLength(1));
    await say("u-vs-5", "Actually 2700 pounds", "Fix Set");
    expect(await screen.findByText(/^Log Hack Squat 2700 lb × 5\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
    await new Promise((r) => setTimeout(r, 30));
    expect(await sets()).toEqual([{ name: "Hack Squat", w: 270, r: 5, warmup: undefined }]);
    await say("u-vs-5", "Scratch that", "Fix Set");
    await waitFor(async () => expect(await sets()).toEqual([]));
  });

  it("in a workout: '270 for 5' is the lift on screen, 'Actually six' corrects it there, twice is once, and 1618 is asked about", async () => {
    clearLive();
    writeLive({ programId: "p", dayId: "d", dayName: "Legs", date: todayISO(), startedAt: Date.now(), idx: 0,
      exercises: [{ exerciseId: "e1", name: "Hack Squat", kind: "weight_reps", unit: "lb", sets: [] }] });
    const now = () => readLive()!.exercises[0]!.sets.map((x) => `${x.w}x${x.r}`);
    await say("u-vs-7", "270 for 5", "Capture");
    await waitFor(() => expect(now()).toEqual(["270x5"]));
    // The words are spent: the box opens empty, so the set cannot be logged twice by one more tap.
    act(() => reopen!());
    expect((await screen.findByLabelText("Paste or Type") as HTMLTextAreaElement).value).toBe("");
    await speak("u-vs-7", "270 for 5", "Capture");
    await waitFor(() => expect(toasts.at(-1)!.message).toBe("Already Logged · Say It Again in a Moment for Another Set"));
    expect(now()).toEqual(["270x5"]);
    await say("u-vs-7", "Actually six", "Fix Set");
    await waitFor(() => expect(now()).toEqual(["270x6"]));
    toasts.at(-1)!.onAction!();
    await waitFor(() => expect(now()).toEqual(["270x5"]));
    await say("u-vs-7", "1618 for 5", "Capture");
    expect(await screen.findByText("Log Hack Squat 1618 lb × 5?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
    await new Promise((r) => setTimeout(r, 30));
    expect(now()).toEqual(["270x5"]);
    clearLive();
  });
});
