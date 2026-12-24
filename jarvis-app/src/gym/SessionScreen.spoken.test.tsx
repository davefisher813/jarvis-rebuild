// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { Exercise, SetEntry, Workout } from "./types";
import type { LiveSession } from "./liveSession";
import type { Talk } from "./useSetTalk";

vi.mock("../shared/toast", () => ({ showToast: vi.fn(), hideToast: vi.fn(), subscribeToast: vi.fn() }));
vi.mock("../shared/haptics", () => ({ haptics: { success: vi.fn(), tap: vi.fn(), light: vi.fn(), warning: vi.fn(), selection: vi.fn() } }));
/** The voice and the microphone, held by the test: what it hears is what the test says it heard. */
const mic = vi.hoisted(() => ({ heard: (_w: string, _a: { endedAt: number; answer: boolean }) => {}, spoken: [] as string[], asked: [] as string[], started: 0, hushed: 0 }));
vi.mock("./useSetTalk", () => ({
  useSetTalk: ({ onHeard }: { onHeard: typeof mic.heard }): Talk => {
    mic.heard = onHeard;
    return { state: "off", speaking: false, error: null, canRetry: false, retry: () => {}, supported: true, level: 0,
      start: () => { mic.started++; }, stop: () => {}, hush: () => { mic.hushed++; }, say: (l) => { mic.spoken.push(l); }, ask: (l) => { mic.asked.push(l); } };
  },
}));
import { KeptSession, cta, nowSet, setsIn, undo } from "./livePage.test.kit";
import { showToast } from "../shared/toast";
import { SPOKEN_SAVE } from "./spokenSave";

// ---------------------------------------------------------------------------
// A SPOKEN SET ASKS FIRST (M084 as Dave signed it; Dave, 24 December 2026, on asking first or saving by itself: "Run it by the other
// agents in haigen. You all can figure it out", and the Room settled on asking first). It is read back, and only "save it" or the
// button keeps it. Silence never saves. The rest is counted from when he finished the set, and nothing moves until the phone has it.
// ---------------------------------------------------------------------------

const T0 = 1_800_000_000_000;
const hack: Exercise = { id: "e1", name: "Hack Squat", kind: "weight_reps", unit: "lb", exerciseKey: "k-hack", restSec: 90, sets: [{ id: "p1", w: 540, r: 5 }, { id: "p2", w: 540, r: 5 }, { id: "p3", w: 540, r: 5 }] };
const curl: Exercise = { id: "e2", name: "Leg Curl", kind: "weight_reps", unit: "lb", exerciseKey: "k-curl", restSec: 60, sets: [{ id: "q1", w: 130, r: 12 }] };
const past: Workout = { id: "w1", data: { programId: "p", dayId: "d1", dayName: "Legs", date: "2026-12-17", startedAt: 1, endedAt: 2,
  exercises: [{ exerciseId: "e1", name: "Hack Squat", kind: "weight_reps", unit: "lb", exerciseKey: "k-hack", sets: [{ id: "h1", w: 540, r: 5 }] }] } };
const live = (exs: Exercise[] = [hack, curl], over: Partial<LiveSession> = {}): LiveSession => ({
  programId: "p", dayId: "d1", dayName: "Legs", date: "2026-12-24", startedAt: 5000, idx: 0,
  exercises: exs.map((e) => ({ exerciseId: e.id, name: e.name, kind: e.kind, unit: e.unit, exerciseKey: e.exerciseKey, sets: [], plan: e.sets })), ...over,
});

const spies = () => ({ onLog: vi.fn((_e: SetEntry) => undefined as boolean | void), onSetLogged: vi.fn(), onMove: vi.fn(), onFit: vi.fn(), onFinish: vi.fn() });
function open(over: Partial<Parameters<typeof KeptSession>[0]> = {}, exs: Exercise[] = [hack, curl]) {
  const s = spies();
  const view = render(<KeptSession onAdopt={() => {}} live={live(exs)} exercise={exs[0]!} dayExercises={exs} programDay={{ id: "d1", name: "Legs", exercises: exs }}
    history={[past]} library={[]} onSkip={() => {}} onSwap={() => {}} onAddMidSession={() => {}} onBack={() => {}} {...s} {...over} />);
  return { ...view, ...s, onLog: (over.onLog as typeof s.onLog) ?? s.onLog };
}
/** He says it, and finishes `ago` milliseconds before the words come back. */
const say = (words: string, ago = 2000, answer = false) => act(() => mic.heard(words, { endedAt: Date.now() - ago, answer }));
const waiting = () => screen.queryByText("Not Saved Yet") !== null;

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(T0); mic.spoken = []; mic.asked = []; mic.hushed = 0; vi.mocked(showToast).mockClear(); });
afterEach(() => { vi.useRealTimers(); });

describe("a spoken set waits for him", () => {
  it("asks first is the way it ships", () => { expect(SPOKEN_SAVE).toBe("asks"); });

  it("is read back and not saved; Save It keeps it with the moment he finished, and the rest runs from there", () => {
    const { onLog, onFit } = open();
    say("five forty five for six");
    expect(waiting()).toBe(true);
    expect(mic.asked).toEqual(["545 for 6. Say save it."]);
    expect(onLog).not.toHaveBeenCalled();
    expect(onFit, "no rest starts for a set that is not in").not.toHaveBeenCalled();
    vi.setSystemTime(T0 + 20_000);
    fireEvent.click(screen.getByRole("button", { name: /^Save It/ }));
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 545, r: 6, performedAt: T0 - 2000, heard: "right", state: "reported" });
    expect(onFit).toHaveBeenCalledWith({ restEndsAt: T0 - 2000 + 90_000, restStartedAt: T0 - 2000 });
    expect(setsIn()).toEqual(["Set 1 545 × 6"]);
    expect(waiting()).toBe(false);
  });

  it("“save it” keeps it with no tap", () => {
    const { onLog } = open();
    say("540 for 5");
    say("Save it.", 500, true);
    expect(onLog).toHaveBeenCalledTimes(1);
    expect(onLog.mock.calls[0]![0], "the moment of the set, not of the answer").toMatchObject({ w: 540, r: 5, performedAt: T0 - 2000, heard: "right" });
    expect(mic.spoken.at(-1)).toBe("Saved.");
  });

  it("“yes”, talk nearby and silence never keep it", () => {
    const { onLog } = open();
    say("540 for 5");
    for (const w of ["yes", "yeah", "okay", "can you spot me"]) say(w, 500, true);
    act(() => { vi.advanceTimersByTime(10 * 60_000); });
    expect(onLog).not.toHaveBeenCalled();
    expect(waiting()).toBe(true);
  });

  it("the rest shows while it waits, and nothing beeps", () => {
    open();
    say("540 for 5", 30_000);
    expect(document.querySelector(".wl-clock")).toHaveTextContent("1:00");
    expect(screen.queryByRole("button", { name: "Skip Rest" })).toBeNull();
  });

  it("“actually six” fixes the set that waits, keeps its moment, and is remembered as fixed", () => {
    const { onLog } = open();
    say("540 for 5");
    vi.setSystemTime(T0 + 8000);
    say("actually six", 500, true);
    expect(mic.asked.at(-1)).toBe("540 for 6. Say save it.");
    say("save it", 500, true);
    expect(onLog).toHaveBeenCalledTimes(1);
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 540, r: 6, performedAt: T0 - 2000, heard: "fixed" });
  });

  it("a number changed on the pad while it waits keeps its moment too", () => {
    const { onLog } = open();
    say("540 for 5");
    fireEvent.focus(screen.getByLabelText("Set 1 Reps"));
    fireEvent.click(screen.getByRole("button", { name: "6" }));
    fireEvent.click(cta());
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 540, r: 6, performedAt: T0 - 2000, heard: "fixed" });
  });

  it("Cancel lets it go, by hand or by voice, and nothing is saved", () => {
    const { onLog } = open();
    say("540 for 5");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(waiting()).toBe(false);
    say("540 for 5");
    say("cancel", 500, true);
    expect(waiting()).toBe(false);
    expect(onLog).not.toHaveBeenCalled();
  });

  it("survives the app being closed, still waiting, still with its moment", () => {
    const first = open();
    say("545 for 6");
    first.unmount();
    vi.setSystemTime(T0 + 60_000);
    const { onLog } = open();
    expect(waiting()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Save It/ }));
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 545, r: 6, performedAt: T0 - 2000 });
  });

  it("he can't walk off the page with it: Finish says what is waiting", () => {
    const { onFinish } = open();
    say("540 for 5");
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(onFinish).not.toHaveBeenCalled();
    expect(screen.getByText("Save or Cancel This Set First")).toBeInTheDocument();
  });

  it("a phone that would not keep it says so: the numbers stay, no rest, no move, and Try Again keeps the moment", () => {
    let full = true;
    const onLog = vi.fn((_e: SetEntry) => (full ? false : undefined));
    const { onFit, onMove } = open({ onLog });
    say("545 for 6");
    fireEvent.click(screen.getByRole("button", { name: /^Save It/ }));
    expect(screen.getByText("That Didn’t Save")).toBeInTheDocument();
    expect(onFit).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
    expect(setsIn()).toEqual([]);
    full = false;
    vi.setSystemTime(T0 + 9000);
    fireEvent.click(screen.getByRole("button", { name: /^Try Again/ }));
    expect(onLog.mock.calls.at(-1)![0]).toMatchObject({ w: 545, r: 6, performedAt: T0 - 2000 });
    expect(setsIn()).toEqual(["Set 1 545 × 6"]);
  });
});

describe("what it asks before it can be kept", () => {
  it("a weight alone asks for the reps", () => {
    const { onLog } = open();
    say("545");
    expect(mic.asked.at(-1)).toBe("545. How many reps?");
    say("save it", 500, true);
    expect(onLog, "half a set is not a set").not.toHaveBeenCalled();
    say("six", 500, true);
    say("save it", 500, true);
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 545, r: 6, performedAt: T0 - 2000 });
  });

  it("fifteen and fifty sound alike, so it asks which", () => {
    const { onLog } = open();
    say("540 for 50");
    expect(mic.asked.at(-1)).toMatch(/^Was that 15 or 50\?|^Was that 50 or 15\?/);
    say("save it", 500, true);
    expect(onLog).not.toHaveBeenCalled();
  });

  it("a number far from his usual is said out loud, and one that can't be right can't be kept", () => {
    const { onLog } = open();
    say("54 for 5");
    expect(mic.asked.at(-1)).toMatch(/usual/);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    say("5400 for 5");
    say("save it", 500, true);
    expect(onLog).not.toHaveBeenCalled();
  });

  it("kilos on a lift he keeps in pounds asks which he meant", () => {
    const { onLog } = open();
    say("245 kilos for 5");
    expect(mic.spoken.at(-1)).toBe("This lift is in pounds. Which did you mean?");
    say("save it", 500, true);
    expect(onLog).not.toHaveBeenCalled();
  });

  it("another lift's name is not put on this one", () => {
    const { onLog } = open();
    say("leg curl 130 for 12");
    expect(screen.getByText("What I Heard")).toBeInTheDocument();
    expect(onLog).not.toHaveBeenCalled();
  });
});

describe("the set that is already in", () => {
  it("“actually six” asks before it changes it, and Undo is on the line", () => {
    const { onSetLogged } = open();
    fireEvent.click(cta());
    say("actually six");
    expect(setsIn()).toEqual(["Set 1 540 × 5"]);
    say("save it", 500, true);
    expect(onSetLogged.mock.calls[0]![0]).toMatchObject([{ w: 540, r: 6 }]);
    expect(setsIn()).toEqual(["Set 1 540 × 6"]);
    fireEvent.click(undo());
    expect(setsIn()).toEqual(["Set 1 540 × 5"]);
  });

  it("Did It is one tap, saves what was planned, and is not marked as heard", () => {
    const { onLog, onFit } = open();
    fireEvent.click(cta());
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 540, r: 5 });
    expect(onLog.mock.calls[0]![0]).not.toHaveProperty("heard");
    expect(onFit).toHaveBeenCalledWith({ restEndsAt: T0 + 90_000, restStartedAt: T0 });
    expect(nowSet()).toBe("Set 2 of 3");
  });
});

describe("a superset, said in one breath", () => {
  const a = { ...hack, groupId: "g" }, b = { ...curl, groupId: "g", sets: [{ id: "q1", w: 130, r: 12 }, { id: "q2", w: 130, r: 12 }, { id: "q3", w: 130, r: 12 }] };
  it("both wait together, one “save it” keeps both, and the round's rest runs once", () => {
    const { onLog, onFit } = open({}, [a, b]);
    say("540 for 5, then 130 for 12");
    expect(onLog).not.toHaveBeenCalled();
    say("save it", 500, true);
    expect(onLog.mock.calls.map((c) => [(c as unknown[])[1], c[0].w, c[0].r])).toEqual([[0, 540, 5], [1, 130, 12]]);
    expect(onFit.mock.calls.filter((c) => c[0].restEndsAt)).toHaveLength(1);
    expect(setsIn()).toEqual(["A1 Set 1 540 × 5", "A2 Set 1 130 × 12"]);
  });
  it("Did It logs the round as planned", () => {
    const { onLog } = open({}, [a, b]);
    fireEvent.click(screen.getByRole("button", { name: "Did It, All of This Round" }));
    expect(onLog).toHaveBeenCalledTimes(2);
  });
  it("if the phone keeps only the first, neither is left half in", () => {
    let n = 0;
    const onLog = vi.fn((_e: SetEntry) => (++n === 2 ? false : undefined));
    open({ onLog }, [a, b]);
    fireEvent.click(screen.getByRole("button", { name: "Did It, All of This Round" }));
    expect(setsIn()).toEqual([]);
    expect(screen.getByText("That Didn’t Save")).toBeInTheDocument();
  });
});

describe("the other way, built and off", () => {
  it("saves a clear set by itself and says so; an odd one still asks", () => {
    const { onLog } = open({ spokenSave: "saves" });
    say("540 for 5");
    expect(onLog.mock.calls[0]![0]).toMatchObject({ w: 540, r: 5, performedAt: T0 - 2000 });
    expect(mic.spoken.at(-1)).toBe("Saved. 540 for 5.");
    say("54 for 5");
    expect(onLog).toHaveBeenCalledTimes(1);
  });
});
