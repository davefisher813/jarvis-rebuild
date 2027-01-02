// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { AIService } from "../ai/AIService";
import TodaySuggestions from "./TodaySuggestions";
import { emit, eventLog } from "../events";
import { setCategoryRegistry } from "../shared/categories";
import { todayISO } from "../ai/useAIContext";

// The suggestion card: at most ONE row, never echoing a visible Up Next
// task. It renders headless inside Today's Heads Up stream (2026-08-19),
// so presence is asserted on the row itself and on its dismiss control.

beforeEach(() => resetToasts());
async function undoLatest() {
  const actions: Array<() => void> = [];
  const stop = subscribeToast(t => { if (t?.actionLabel === "Undo" && t.onAction) actions.push(t.onAction); });
  stop();
  expect(actions).toHaveLength(1);
  await act(async () => { await actions[0]!(); });
}

describe("TodaySuggestions", () => {
  it("renders nothing when AI is off and no pattern exists", () => {
    render(<NotesProvider userId="u1"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    expect(screen.queryByLabelText("Dismiss")).not.toBeInTheDocument();
  });

  it("shows exactly one AI row, dismissible from a visible button beside its action", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      // Each names a task: one that names none has nothing he can do about it and is not drawn (the evidence gate, 27 December 2026).
      json: async () => ({ text: '[{"text":"Email Sam the Q3 Plan","task":"Email Sam"},{"text":"Reach out to Maya","task":"Call Maya"}]' }),
      text: async () => "",
    })) as unknown as typeof fetch;
    render(<NotesProvider userId="u2"><TodaySuggestions ai={new AIService({ available: true, getToken: () => "t", fetchImpl })} /></NotesProvider>);
    // Law 3E: the insight is a whisper until tapped.
    await waitFor(() => expect(screen.getByText(/Noticed: Email Sam the Q3 Plan/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/Noticed: Email Sam the Q3 Plan/));
    await waitFor(() => expect(screen.getByText("Email Sam the Q3 Plan")).toBeInTheDocument());
    expect(screen.getByLabelText("Dismiss")).toBeInTheDocument();
    // one row at a time: the second suggestion waits its turn
    expect(screen.queryByText("Reach out to Maya")).not.toBeInTheDocument();
    // dismissing from the corner reveals the next candidate
    fireEvent.click(screen.getByLabelText("Dismiss"));
    await waitFor(() => expect(screen.queryByText("Email Sam the Q3 Plan")).not.toBeInTheDocument());
    await undoLatest();
    expect(screen.getByText("Email Sam the Q3 Plan")).toBeInTheDocument();
  });
});

describe("the evidence gate's action leg (suggest/gate.ts, 27 December 2026)", () => {
  it("a nudge that names no task has nothing he can do about it, and is not drawn; the one behind it that does is", async () => {
    localStorage.clear();
    const fetchImpl = vi.fn(async () => ({
      ok: true, status: 200, text: async () => "",
      json: async () => ({ text: '["Have a Think About Your Week",{"text":"Send the Invoice","task":"Invoice Marco"}]' }),
    })) as unknown as typeof fetch;
    render(<NotesProvider userId="u-gate"><TodaySuggestions ai={new AIService({ available: true, getToken: () => "t", fetchImpl })} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/Noticed: Send the Invoice/)).toBeInTheDocument());
    expect(screen.queryByText(/Have a Think/)).not.toBeInTheDocument();
  });
});

describe("TodaySuggestions planning pattern (Brain Personalization Phase 2, 2026-08-06)", () => {
  beforeEach(() => { eventLog.clear(); });

  it("surfaces a real duration-correction pattern, and Remember This clears it", async () => {
    // BRAIN-F-05's other half (2026-09-06): plan.duration_corrected carries
    // the category ID (PlanDaySheet.tsx:484), and this fixture used to feed a
    // word and assert the same word back, which is why nothing here caught
    // the card printing a raw uuid. Id in, name out.
    const WORK = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
    setCategoryRegistry([{ id: WORK, name: "Work", color: "blue" }]);
    for (let i = 0; i < 3; i++) {
      emit({ type: "plan.duration_corrected", entityType: "task", entityId: `t${i}`, props: { category: WORK, n: 20 } });
    }
    render(<NotesProvider userId="u3"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Noticed:/));
    await waitFor(() => expect(screen.getByLabelText("Dismiss")).toBeInTheDocument());
    // Casing sweep 2 (2026-09-27): Title Case by the whole rule (§H2); durations through shared/duration ("45 Min", "1h 30m").
    expect(screen.getByText(/Work Tasks Run 20 Min Long/)).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(WORK))).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Remember This"));
    await waitFor(() => expect(screen.queryByText(/Your work tasks/)).not.toBeInTheDocument());
  });

  it("shows nothing from a single correction, not enough evidence for a pattern", () => {
    emit({ type: "plan.duration_corrected", entityType: "task", entityId: "t1", props: { category: "work", n: 20 } });
    render(<NotesProvider userId="u4"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    expect(screen.queryByLabelText("Dismiss")).not.toBeInTheDocument();
  });
});

// The routine that builds itself (2026-08-09): repeated events surface as a
// one-tap routine block through the same JARVIS Noticed row.
describe("TodaySuggestions routine candidate", () => {
  beforeEach(() => { eventLog.clear(); });

  function Seed({ done }: { done: () => void }) {
    const schedule = useSchedule();
    useEffect(() => {
      void (async () => {
        // TODAY-F-12 (2026-09-05): local calendar days, like the code under test.
        const d = (daysAgo: number) => { const x = new Date(); x.setDate(x.getDate() - daysAgo); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
        await schedule.createEvent("Gym", { date: d(2), start: "06:00", end: "07:00" });
        await schedule.createEvent("Gym", { date: d(9), start: "06:00", end: "07:00" });
        await schedule.createEvent("Gym", { date: d(16), start: "06:00", end: "07:00" });
        done();
      })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
  }

  it("offers the learned block and Add to Routine actually writes it", async () => {
    let seeded = false;
    const ai = new AIService({ available: false });
    const { rerender } = render(
      <NotesProvider userId="u-routine"><Seed done={() => { seeded = true; }} /></NotesProvider>,
    );
    await waitFor(() => expect(seeded).toBe(true));
    // Mount the suggestions AFTER seeding so its one read sees the events.
    rerender(
      <NotesProvider userId="u-routine"><RoutineProbe /><TodaySuggestions ai={ai} /></NotesProvider>,
    );
    await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Noticed:/));
    // The offer names the habit; the count behind it is the card's sub, not a
    // third run glued onto the title with a middot (§AM F2/F3).
    await waitFor(() => expect(screen.getByText(/^Gym Around 6 AM/)).toBeInTheDocument());
    // Quiet lifts the figure into its own span, so read the whole sub line.
    expect(screen.getByText(/Times This Month/).parentElement?.textContent).toBe("3 Times This Month");
    fireEvent.click(screen.getByText("Add to Routine"));
    await waitFor(() => expect(screen.queryByText(/Gym has landed/)).not.toBeInTheDocument());
    await waitFor(async () => {
      expect(probedRoutine?.protectedBlocks?.some((b) => b.label === "Gym" && b.startMin === 360)).toBe(true);
    });
  });
});

// Reads the live routine record so the test can assert the accept actually
// persisted the block, not just closed the row.
import { useSchedule, useRoutine, useTasks } from "../data/NotesProvider";
import { useEffect } from "react";
import type { RoutineData } from "../routine/types";
let probedRoutine: RoutineData | null = null;
function RoutineProbe() {
  const routine = useRoutine();
  useEffect(() => {
    const id = setInterval(() => { void routine.get().then((r) => { probedRoutine = r; }); }, 50);
    return () => clearInterval(id);
  }, [routine]);
  return null;
}

// BEING-KNOWN MOMENTS (Brain Layer 2, item 04). Derivations on the durable
// event log surface through the same one-row Noticed pipeline; accepting one
// writes a strand with its receipts, and the moment never comes back.
describe("TodaySuggestions being-known moments", () => {
  beforeEach(() => { eventLog.clear(); });

  const completions = (n: number, hour: number) => {
    const base = new Date();
    for (let i = 0; i < n; i++) {
      const at = new Date(base.getTime() - i * 86400000);
      at.setHours(hour, 30, 0, 0);
      vi.setSystemTime(at);
      emit({ type: "task.completed", entityType: "task", entityId: `c${i}`, props: { category: "work" } });
    }
    vi.useRealTimers();
  };

  it("says nothing on a thin log, which is most days", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    completions(4, 10);
    render(<NotesProvider userId="b1"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    await waitFor(() => expect(screen.queryByLabelText("Dismiss")).not.toBeInTheDocument());
  });

  it("surfaces the completion window once the evidence is real, with its own count", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    completions(14, 10);
    render(<NotesProvider userId="b2"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Noticed:/));
    await waitFor(() => expect(screen.getByText(/Your Tasks Get Done Between/)).toBeInTheDocument());
    // The Notice law's sub line carries the receipt, so the claim is checkable
    // before the user ever taps.
    // The quiet line wraps the figure in its own bright span (Law 3E), so the
    // match reads the composed line rather than one text node.
    // All 14 finishes sit in the band, so the figure is said once (round 2: "14 Out of Your Last 14" was one number twice).
    expect(screen.getByText((_, el) => el?.className === "conn-meta" && /14 Finishes in That Window/.test(el.textContent ?? ""))).toBeInTheDocument();
    expect(screen.getByText("Remember This")).toBeInTheDocument();
  });

  // THE CATALOG, ON WHAT THE CARD DRAWS (Dave 2026-10-05, the review): the claim is a line the app writes, so it is Title Case
  // ("Your tasks get done between 7 AM and 10 AM" sat over a Title Case receipt), and a time is never split from its meridiem
  // ("7 AM and 10 / AM" left a lone AM on its own line).
  it("draws the claim in Title Case, with every time bound to its AM or PM", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    completions(14, 10);
    render(<NotesProvider userId="b2-case"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
    // The whisper wears the same casing as the card it folds from.
    expect(screen.getByText(/^Noticed:/).textContent).toMatch(/^Noticed: Your Tasks Get Done Between \d+\u00a0(AM|PM) and \d+\u00a0(AM|PM)$/);
    fireEvent.click(screen.getByText(/^Noticed:/));
    const title = await waitFor(() => {
      const t = document.querySelector(".notice-card .conn-name");
      expect(t).not.toBeNull();
      return t!.textContent ?? "";
    });
    expect(title).toMatch(/^Your Tasks Get Done Between \d+\u00a0(AM|PM) and \d+\u00a0(AM|PM)$/);
    // No time in the line is left with a plain space before its meridiem.
    expect(title).not.toMatch(/\d (AM|PM)/);
  });

  it("Remember This clears the moment", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    completions(14, 10);
    render(<NotesProvider userId="b3"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Noticed:/));
    await waitFor(() => expect(screen.getByText("Remember This")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Remember This"));
    await waitFor(() => expect(screen.queryByText(/Your Tasks Get Done Between/)).not.toBeInTheDocument());
  });
});

// S4-Q21 (2026-09-04): the nightly pass can pick up to three moments in one
// day (brain/nightly.ts's DAILY_PROPOSAL_CAP), but only the single one that
// won the race against every other candidate ever had anywhere to render --
// dismissing it never advanced to the next, and nothing else on the app ever
// showed it. Today's one-row law is right and stays; these prove the other
// half: What JARVIS Knows renders every moment the pass chose.
describe("TodaySuggestions the whole day's moments (S4-Q21)", () => {
  // The nightly pass holds its pick for the rest of the (real) calendar day
  // in localStorage, keyed by today's date -- cleared here so each test
  // gets a fresh pass over exactly what it seeds, not a stale pick a sibling
  // test already wrote for today.
  beforeEach(() => { eventLog.clear(); localStorage.clear(); });

  // Two independently real derivations sharing one window: ordinary task
  // completions bunched at 10 AM (completion_window) and workout completions
  // bunched at 6 PM (training_window, gated on kind: "workout" so the two
  // never compete for the same band).
  const seedTwoMoments = () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const base = new Date();
    for (let i = 0; i < 14; i++) {
      const at = new Date(base.getTime() - i * 86400000);
      at.setHours(10, 30, 0, 0);
      vi.setSystemTime(at);
      emit({ type: "task.completed", entityType: "task", entityId: `c${i}`, props: { category: "work" } });
    }
    for (let i = 0; i < 14; i++) {
      const at = new Date(base.getTime() - i * 86400000);
      at.setHours(18, 30, 0, 0);
      vi.setSystemTime(at);
      emit({ type: "task.completed", entityType: "task", entityId: `w${i}`, props: { kind: "workout" } });
    }
    vi.useRealTimers();
  };

  it("Today still shows exactly one, its quiet row untouched", async () => {
    seedTwoMoments();
    render(<NotesProvider userId="b-today"><TodaySuggestions ai={new AIService({ available: false })} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
    // One row only: the second moment gets no whisper, no card, no trace.
    expect(screen.getAllByText(/^Noticed:/)).toHaveLength(1);
    expect(screen.queryByText(/You Train Between/)).not.toBeInTheDocument();
  });

  // ROUND 2 (2026-10-05): "three stacked suggestion cards push the real screen off the first view". The pass still chooses the whole
  // set and every card is still reachable, but one is shown at a time, the head says where it is in the queue, and answering it
  // brings the next up.
  it("What JARVIS Knows shows one card at a time with its place in the queue, and the other waits behind it", async () => {
    seedTwoMoments();
    const { container } = render(<NotesProvider userId="b-brain"><TodaySuggestions ai={new AIService({ available: false })} always /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/Your Tasks Get Done Between/)).toBeInTheDocument());
    // The second moment is not a whisper and not on screen: it is next in the queue.
    expect(screen.queryByText(/You Train Between/)).not.toBeInTheDocument();
    expect(screen.getAllByText("Remember This")).toHaveLength(1);
    expect(container.querySelector(".sh2 .t")!.textContent).toBe("Worth Remembering");
    expect(container.querySelector(".sh2 .n")!.textContent).toBe("1 of 2");
  });

  it("dismissing the shown moment brings the next one up, and the queue count goes", async () => {
    seedTwoMoments();
    const { container } = render(<NotesProvider userId="b-dismiss"><TodaySuggestions ai={new AIService({ available: false })} always /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/Your Tasks Get Done Between/)).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText("Dismiss"));
    await waitFor(() => expect(screen.getByText(/You Train Between/)).toBeInTheDocument());
    expect(screen.queryByText(/Your Tasks Get Done Between/)).not.toBeInTheDocument();
    // One left: no queue to count.
    expect(container.querySelector(".sh2")).toBeNull();
    await undoLatest();
    expect(screen.getByText(/Your Tasks Get Done Between/)).toBeInTheDocument();
    expect(container.querySelector(".sh2 .n")!.textContent).toBe("1 of 2");
  });

  it("accepting the shown moment writes the strand and brings the next one up", async () => {
    seedTwoMoments();
    render(<NotesProvider userId="b-accept"><TodaySuggestions ai={new AIService({ available: false })} always /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/Your Tasks Get Done Between/)).toBeInTheDocument());
    fireEvent.click(screen.getByText("Remember This"));
    await waitFor(() => expect(screen.getByText(/You Train Between/)).toBeInTheDocument());
    expect(screen.queryByText(/Your Tasks Get Done Between/)).not.toBeInTheDocument();
  });

  // THE CARD'S LAYOUT (round 2): the words get the whole row, and the capsule and the Dismiss share the line under them.
  it("the stacked offer keeps its Dismiss on the capsule's line, so the words run the card's full width", async () => {
    seedTwoMoments();
    const { container } = render(<NotesProvider userId="b-layout"><TodaySuggestions ai={new AIService({ available: false })} always /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/Your Tasks Get Done Between/)).toBeInTheDocument());
    const stack = container.querySelector(".notice-stack")!;
    expect(stack.querySelector(".pill-act")!.textContent).toBe("Remember This");
    expect(stack.querySelector(".notice-x")).not.toBeNull();
    // Not in the title row, where its 44px column was the dead space beside a three-line title.
    expect(container.querySelector(".notice-card > .row > .notice-x")).toBeNull();
  });
});

// S4-Q27 (2026-09-04): "an AI failure looks exactly like a quiet day." A
// failed suggestions call used to just clear the cache and go silent --
// indistinguishable from JARVIS genuinely having nothing to say today. It
// now says so, in the same whisper-first shape as a real suggestion, and
// still never poisons the day's cache (so the next open retries instead of
// staying broken all day).
describe("TodaySuggestions AI failure is honest, not silent (S4-Q27)", () => {
  beforeEach(() => { localStorage.clear(); eventLog.clear(); });

  function failingAI(status: number, body: string) {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status,
      json: async () => ({}),
      text: async () => body,
    })) as unknown as typeof fetch;
    return new AIService({ available: true, getToken: () => "t", fetchImpl });
  }

  // TRACE-04 (2026-09-07): these two asserted the reason lived in the card's
  // SUB, which is the one clamped nowrap line on a uniform card, and is how
  // Dave ended up reading "Serv..." on his phone. The reason lives in the
  // card's foot now, where nothing clamps it, so that is where they look.
  const reasonSays = (re: RegExp) => screen.getByText((_, el) => el?.className === "notice-why" && re.test(el.textContent ?? ""));

  it("a failed call surfaces the real reason, not silence", async () => {
    render(<NotesProvider userId="u-err1"><TodaySuggestions ai={failingAI(500, "upstream blew up")} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Couldn't Check Today's Suggestions/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Couldn't Check Today's Suggestions/));
    await waitFor(() => expect(reasonSays(/Server said 500/)).toBeInTheDocument());
    // And nowhere near the slot that would cut it off.
    expect(document.querySelector(".notice-card .conn-meta")).toBeNull();
  });

  it("a sign-in failure names itself, not a generic server error", async () => {
    render(<NotesProvider userId="u-err2"><TodaySuggestions ai={failingAI(401, "")} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Couldn't Check Today's Suggestions/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Couldn't Check Today's Suggestions/));
    await waitFor(() => expect(reasonSays(/Sign in again/)).toBeInTheDocument());
  });

  // THE WHOLE SENTENCE, NOT ITS FIRST HALF. The upstream's message is the
  // only actionable thing on this card, and the September 2nd fix that
  // recovered it was being undone by the slot it was rendered into.
  it("renders the upstream's own message whole", async () => {
    const upstream = "model: claude-sonnet-4-5-20250929 is not available on this key";
    const body = JSON.stringify({ error: "Upstream error", detail: JSON.stringify({ type: "error", error: { message: upstream } }) });
    render(<NotesProvider userId="u-err4"><TodaySuggestions ai={failingAI(502, body)} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Couldn't Check Today's Suggestions/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Couldn't Check Today's Suggestions/));
    await waitFor(() => expect(reasonSays(/./)).toBeInTheDocument());
    expect(reasonSays(/./).textContent).toBe("Server said 502 · " + upstream);
  });

  it("dismissing the failure notice clears it", async () => {
    render(<NotesProvider userId="u-err3"><TodaySuggestions ai={failingAI(500, "upstream blew up")} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Couldn't Check Today's Suggestions/)).toBeInTheDocument());
    fireEvent.click(screen.getByText(/^Couldn't Check Today's Suggestions/));
    // A button in sight, not a swipe's tray (31 December 2026).
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(screen.queryByText(/Couldn't Check Today's Suggestions/)).not.toBeInTheDocument());
    await undoLatest();
    expect(screen.getByText(/Couldn't Check Today's Suggestions/)).toBeInTheDocument();
  });

  it("never writes the failure to the day's cache, so the next open retries", async () => {
    render(<NotesProvider userId="u-err4"><TodaySuggestions ai={failingAI(500, "upstream blew up")} /></NotesProvider>);
    await waitFor(() => expect(screen.getByText(/^Couldn't Check Today's Suggestions/)).toBeInTheDocument());
    expect(localStorage.getItem("jarvis.suggestions." + todayISO())).toBeNull();
  });
});

// TODAY-F-22 (2026-09-05): "Add" marked the row acted, fired the success
// haptic and logged suggestion.accepted whether or not a task existed. The
// match is an exact comparison against open task text and the suggestion is
// the model's own words, so most days nothing matched and nothing happened.
describe("TodaySuggestions Add always leaves a task behind", () => {
  // The day cache is keyed by date, not by user, so one test's acted row
  // would silence the next one's suggestion.
  beforeEach(() => localStorage.clear());

  const aiWith = (task: string) => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ text: JSON.stringify([{ text: "Call the Vet Back", task }]) }),
      text: async () => "",
    })) as unknown as typeof fetch;
    return new AIService({ available: true, getToken: () => "t", fetchImpl });
  };

  it("creates the task when no open task matches the suggestion's words", async () => {
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(
        <NotesProvider userId="u-add-f22a"><TaskProbe /><TodaySuggestions ai={aiWith("Call the Vet Back")} /></NotesProvider>,
      );
      await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
      fireEvent.click(screen.getByText(/^Noticed:/));
      fireEvent.click(await screen.findByText("Add"));
      await waitFor(() => expect(seen).toContain("Added to Your Tasks"));
      await waitFor(() => {
        expect(probedTasks.some((t) => t.data.text === "Call the Vet Back" && t.data.due === todayISO())).toBe(true);
      });
      await undoLatest();
      expect(await probedSvc!.listTasks()).toHaveLength(0);
      expect(screen.getByText("Add")).toBeInTheDocument();
    } finally {
      stop();
    }
  });

  it("moves one match once and restores both its date and its card on Undo", async () => {
    render(<NotesProvider userId="u-suggestion-move"><TaskProbe /><TodaySuggestions ai={aiWith("Call the Vet Back")} always /></NotesProvider>);
    const add = await screen.findByText("Add");
    const id = (await probedSvc!.createTask("Call the vet back", { due: "2026-01-05" }))!;
    const move = vi.spyOn(probedSvc!, "setDue");
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(() => expect(screen.queryByText("Add")).toBeNull());
    expect(move).toHaveBeenCalledTimes(1);
    expect((await probedSvc!.task(id))?.due).toBe(todayISO());
    await undoLatest();
    expect((await probedSvc!.task(id))?.due).toBe("2026-01-05");
    expect(screen.getByText("Add")).toBeInTheDocument();
  });

  it("never claims a refused move and never guesses between two same-name tasks", async () => {
    render(<NotesProvider userId="u-suggestion-ambiguous"><TaskProbe /><TodaySuggestions ai={aiWith("Call the Vet Back")} always /></NotesProvider>);
    const add = await screen.findByText("Add");
    await probedSvc!.createTask("Call the vet back");
    const move = vi.spyOn(probedSvc!, "setDue").mockResolvedValue(false);
    const seen: string[] = [];
    const stop = subscribeToast(t => { if (t) seen.push(t.message); });
    try {
      fireEvent.click(add);
      await waitFor(() => expect(seen).toContain(WRITE_FAILED_MESSAGE));
      await probedSvc!.createTask("CALL THE VET BACK");
      fireEvent.click(add);
      await waitFor(() => expect(seen).toContain("Several Tasks Match · Choose One in All Tasks"));
      expect(move).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Add")).toBeInTheDocument();
      expect((await probedSvc!.listTasks()).every(t => !t.data.due)).toBe(true);
    } finally { stop(); }
  });

  it("a failed write says so and leaves the row to try again", async () => {
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(
        <NotesProvider userId="u-add-f22b"><TaskProbe /><TodaySuggestions ai={aiWith("Call the Vet Back")} /></NotesProvider>,
      );
      await waitFor(() => expect(screen.getByText(/^Noticed:/)).toBeInTheDocument());
      fireEvent.click(screen.getByText(/^Noticed:/));
      const add = await screen.findByText("Add");
      probedSvc!.createTask = () => Promise.reject(new Error("offline"));
      fireEvent.click(add);
      await waitFor(() => expect(seen).toContain(WRITE_FAILED_MESSAGE));
      expect(screen.getByText("Add")).toBeInTheDocument();
    } finally {
      stop();
    }
  });
});

// Reads the live task list so the tests above can assert a real write.
import { resetToasts, subscribeToast } from "../shared/toast";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";
import type { TasksService, TaskItem } from "../tasks/TasksService";
let probedTasks: TaskItem[] = [];
let probedSvc: TasksService | null = null;
function TaskProbe() {
  const tasks = useTasks();
  probedSvc = tasks;
  useEffect(() => {
    const id = setInterval(() => { void tasks.listTasks().then((t) => { probedTasks = t; }); }, 50);
    return () => clearInterval(id);
  }, [tasks]);
  return null;
}
