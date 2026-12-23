// @vitest-environment jsdom
// TODAY-F-14 (2026-09-05): a failed first load left the skeleton up forever.
// reload() had no catch and cleared `loading` only on its success path, so a
// first launch with no signal (or any throw in the heal or the reads) was a
// skeleton with no card and no retry until another tab was visited. The
// page now renders with what it has and the toast carries the retry.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, usePeople, useTasks } from "../data/NotesProvider";
import { GoogleSessionProvider } from "../connections/google/GoogleSession";
import { makeFakeGoogleApi } from "../connections/google/fakeApi";
import { ScheduleService } from "../schedule/ScheduleService";
import { setCategoryRegistry } from "../shared/categories";
import { titleCase } from "../shared/casing";
import { heldBy } from "../brain/hardLines";
import { todayISO } from "../schedule/calendar";
import type { AIService } from "../ai/AIService";
import { Store, InMemoryAdapter } from "@core";
import { TasksService } from "../tasks/TasksService";
import TodayFlow from "./TodayFlow";

const showToast = vi.fn();
vi.mock("../shared/toast", () => ({ showToast: (...a: unknown[]) => showToast(...a), hideToast: () => {} }));

// UP-MIND-01 class (2026-09-07): the birthday row's own "Text" door opens
// MessageDraftSheet without ever gathering voice, same bug as the Tasks and
// Chat doors fixed alongside it.
const draftProps: { voice?: string }[] = [];
vi.mock("../people/MessageDraftSheet", () => ({
  default: (props: { voice?: string }) => { draftProps.push(props); return null; },
}));

// UP-MIND-23 class (2026-09-07): onAIPlan below.
vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: true } as unknown as AIService) }));
const aiPlanOpts: { profile?: string; strands?: unknown[] }[] = [];
vi.mock("../schedule/planDayAI", async () => {
  const actual = await vi.importActual<typeof import("../schedule/planDayAI")>("../schedule/planDayAI");
  return {
    ...actual,
    aiPlanDay: (...args: unknown[]) => {
      aiPlanOpts.push(args[5] as { profile?: string; strands?: unknown[] });
      return Promise.resolve({ items: [], leanedOn: [] });
    },
  };
});

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});

function mount() {
  return render(
    <NotesProvider userId={"today-fail-" + Math.random().toString(36).slice(2)}>
      <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
        <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
      </GoogleSessionProvider>
    </NotesProvider>,
  );
}

beforeEach(() => { showToast.mockReset(); localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("TodayFlow first load failure (TODAY-F-14)", () => {
  it("drops the skeleton, renders the page, and offers Retry on the toast", async () => {
    vi.spyOn(ScheduleService.prototype, "healPlanDuplicates").mockRejectedValueOnce(new Error("no signal"));
    const { container } = mount();
    await waitFor(() => expect(showToast).toHaveBeenCalledTimes(1));
    const call = showToast.mock.calls[0]![0] as { message: string; actionLabel?: string; onAction?: () => void };
    // Casing sweep 2 (2026-09-27): Title Case by the whole rule (§H2); durations through shared/duration ("45 Min", "1h 30m").
    expect(call.message).toBe("Couldn't Load Today · Check Your Connection");
    expect(call.actionLabel).toBe("Retry");
    await waitFor(() => expect(container.querySelector(".skel-screen")).toBeNull());
    expect(container.querySelector(".screen")).not.toBeNull();

    // Signal is back: Retry re-runs the load and nothing complains again.
    await act(async () => { call.onAction!(); });
    await new Promise((r) => setTimeout(r, 50));
    expect(showToast).toHaveBeenCalledTimes(1);
  });

  it("a load that answers shows no toast and no skeleton", async () => {
    const { container } = mount();
    await waitFor(() => expect(container.querySelector(".skel-screen")).toBeNull());
    expect(showToast).not.toHaveBeenCalled();
  });
});

// TODAY-F-11 (2026-09-05): "Undo after deleting an event from Today restores a
// stripped copy." The undo re-created the event from seven hand-copied
// fields, so a repeating block came back with no end date, no attached tasks,
// no Training Door, no skipped days and a new id.
describe("TodayFlow: Undo after deleting an event (TODAY-F-11)", () => {
  it("puts the whole event back, under its own id", async () => {
    const { useSchedule } = await import("../data/NotesProvider");
    const { notifyFreshLists } = await import("../data/store");
    const { ENTITY_EVENT } = await import("../schedule/types");
    const { todayISO, addDays } = await import("../schedule/calendar");
    let sched: ScheduleService | null = null;
    function Grab() { sched = useSchedule(); return null; }
    render(
      <NotesProvider userId="today-undo-event">
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <Grab />
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    const today = todayISO();
    const tomorrow = addDays(today, 1);
    // Tomorrow, where Today lists it whatever the clock says.
    const id = (await sched!.createEvent("Lift", {
      date: tomorrow, start: "17:30", end: "18:30", recurrence: "daily",
      until: addDays(today, 60), taskIds: ["t1"],
    }))!;
    await sched!.editGymDoor(id, true);
    await sched!.addExdate(id, addDays(today, 4));
    notifyFreshLists(ENTITY_EVENT);
    await waitFor(() => expect(screen.getByText("Lift")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Lift"));
    // EVENTS ARE FIRST-CLASS (2026-09-09): tapping an event opens its PAGE
    // now, the way tapping a project or a goal always has. The sheet is one
    // tap further in, on the page's Edit.
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await screen.findByText("Edit Event");
    fireEvent.click(screen.getByText("Delete Event"));
    // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. M050, "Confirm": the first tap asks.
    fireEvent.click(await screen.findByText("Delete Event", { selector: ".sheet-actions-pair button" }));
    await waitFor(() => expect(showToast.mock.calls.some((c) => (c[0] as { message: string }).message === "Event Deleted")).toBe(true));
    expect(await sched!.event(id)).toBeNull();
    const call = showToast.mock.calls.find((c) => (c[0] as { message: string }).message === "Event Deleted")![0] as { onAction: () => Promise<void> };
    await act(async () => { await call.onAction(); });
    const back = (await sched!.event(id))!;
    expect(back.gym).toBe(true);
    expect(back.until).toBe(addDays(today, 60));
    expect(back.taskIds).toEqual(["t1"]);
    expect(back.exdates).toEqual([addDays(today, 4)]);
  });
});

// UP-CORE-09 (2026-09-05): the Momentum Chain, on the tab where ticks happen.
// momentum.ts shipped with item 7 and was wired to the Tasks tab alone, so a
// tick on Today bought a toast and the next small thing stayed four taps away.
describe("TodayFlow: the Momentum Chain (UP-CORE-09)", () => {
  // The chain is the notice on Today that carries a Dismiss rail and a
  // length; the dealt row (MoveHeadliner) carries a Done rail instead.
  const findChain = () => [...document.querySelectorAll(".notice-swipe")]
    .find((s) => s.querySelector(".notice-dismiss") && s.querySelector(".fact.est"));
  // AMENDED (Dave 2026-10-05, locked: clean rows, no pills; swipe left is the quick verb). The suggestion is a row
  // whose verbs are its swipe tray, in the order the finger meets them: Start Now at the edge, Dismiss one slot in
  // (it counts toward the two that quiet the chain for the day, so it is this row's "Not Now"). No capsule is drawn
  // on the row; a tap opens the task. The title is Title Case (the catalog), so the fixtures wait on "Book the Field".
  it("offers the next best thing after a tick, and Dismiss (the tray's second verb) takes it back", async () => {
    const { useTasks } = await import("../data/NotesProvider");
    const { notifyFreshLists } = await import("../data/store");
    const { ENTITY_TASK } = await import("../notes/types");
    const { todayISO } = await import("../schedule/calendar");
    let svc: import("../tasks/TasksService").TasksService | null = null;
    function Grab() { svc = useTasks(); return null; }
    render(
      <NotesProvider userId="today-momentum">
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <Grab />
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    const today = todayISO();
    await svc!.createTask("Email the coach", { category: "c1", due: today, estimateMin: 15 });
    await svc!.createTask("Book the field", { category: "c1", due: today, estimateMin: 15 });
    notifyFreshLists(ENTITY_TASK);
    // The TV guide loops the day in copies (Dave 2026-09-27), so a title can
    // be on screen more than once; one is enough.
    await waitFor(() => expect(screen.getAllByText("Book the Field").length).toBeGreaterThan(0));

    // Tick the dealt task; the chain fills the slot it left. The chain is the
    // notice with a Dismiss rail; the dealt row above it has none.
    fireEvent.click(screen.getAllByLabelText("Mark done")[0]!);
    const chain = await waitFor(() => {
      const hit = findChain();
      expect(hit).toBeTruthy();
      return hit!;
    });
    expect(["Email the Coach", "Book the Field"]).toContain(chain.querySelector(".conn-name")?.textContent);
    // THE ROW'S VERBS ARE THE TRAY: Start Now first, at the edge; Dismiss second, one slot in. Nothing is a capsule.
    const tray = [...chain.querySelectorAll<HTMLElement>("[data-reveal]")];
    expect(tray.map((b) => b.textContent)).toEqual(["Start Now", "Dismiss"]);
    expect(tray[0]!.style.right, "the first verb sits at the edge").toBe("");
    expect(tray[1]!.style.right, "the second sits one slot in").toBe("88px");
    expect(chain.querySelector(".pill-act, .row-act, .btn-sm, .quiet-action"), "no pill on the suggestion row").toBeNull();
    // "Keep going" came off the card (2026-09-26) as a second grey that said
    // nothing the slot does not.
    expect(screen.queryByText(/Keep going/)).toBeNull();
    // §AM (2026-09-26): due wears the key, never the grey. With a length on
    // the line a toned fact would cost the length its sky (K.3), so due is
    // the distance chip, amber, as the Tasks tab's MomentumRow draws it.
    // THE LINE NEVER CLIPS A WORD (the lead, 2026-09-26): the chip leads, the
    // task's own length (UP-CORE-02, sky .fact.est) follows, and that is the
    // whole line. "Same category" does not fit beside the chip at 390px, so
    // this branch leaves it off rather than cutting it or the length.
    const line = chain.querySelector(".facts")!;
    expect([...line.children].map((f) => f.className)).toEqual(["fact", "fact est"]);
    expect(line.querySelector(".uchip.u-today")?.textContent).toBe("TODAY");
    expect(line.lastElementChild?.textContent).toBe("15 Min");
    expect(chain.textContent).not.toMatch(/Same (category|Area)/);
    expect(chain.textContent).not.toMatch(/due today/i);

    // Waving it off empties the slot. Two of those quiet the chain for the
    // day, which is momentum.ts's own rule, unchanged.
    fireEvent.click(chain.querySelector(".notice-dismiss")!);
    await waitFor(() => expect(findChain()).toBeUndefined());
  });

  // With no due day there is no chip, so the line is a plain facts line, and
  // the facts that can ellipsize go last: the length, then the shared area
  // in grey, the words, which is the one fact the line may shorten.
  it("with no due day, the length leads and Same category is last", async () => {
    // THE CLOCK IS PART OF THE FIXTURE (AMENDED 2026-09-26, pass-off gate):
    // an undated task is dealt onto Today in the day and not in the evening
    // (Tonight shows the evening's own rows), so this passed before dark and
    // failed after 22:00 on the same tree. Freeze the morning, as the
    // meeting-link fixture below does.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(todayISO() + "T09:00:00"));
    const { notifyFreshLists } = await import("../data/store");
    const { ENTITY_TASK } = await import("../notes/types");
    let svc: import("../tasks/TasksService").TasksService | null = null;
    function Grab() { svc = useTasks(); return null; }
    render(
      <NotesProvider userId="today-momentum-undated">
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <Grab />
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    const titles = ["Email the coach", "Book the field"];
    await svc!.createTask(titles[0]!, { category: "c1", estimateMin: 15 });
    await svc!.createTask(titles[1]!, { category: "c1", estimateMin: 15 });
    notifyFreshLists(ENTITY_TASK);
    await waitFor(() => expect(screen.getAllByLabelText("Mark done").length).toBeGreaterThan(0));

    fireEvent.click(screen.getAllByLabelText("Mark done")[0]!);
    const chain = await waitFor(() => {
      const hit = findChain();
      expect(hit).toBeTruthy();
      return hit!;
    });
    expect(titles.map((t) => titleCase(t))).toContain(chain.querySelector(".conn-name")?.textContent);
    const line = chain.querySelector(".facts")!;
    expect([...line.children].map((f) => [f.className, f.textContent])).toEqual([
      ["fact est", "15 Min"],
      ["fact", "Same Area"], // AMENDED 2026-09-26 (pass-off)
    ]);
    expect(chain.querySelector(".uchip")).toBeNull();
    vi.useRealTimers();
  });

  // §AM R3/R8 and the finished task's area (2026-09-26). nextBest falls
  // through to another area when the finished one has nothing open, and that
  // suggestion is not "Same category". With no length on the line, due is
  // the line's one coloured fact, amber.
  it("says Same category only for the finished task's area, and due is amber", async () => {
    const { notifyFreshLists } = await import("../data/store");
    const { ENTITY_TASK } = await import("../notes/types");
    let svc: import("../tasks/TasksService").TasksService | null = null;
    function Grab() { svc = useTasks(); return null; }
    render(
      <NotesProvider userId="today-momentum-other-area">
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <Grab />
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    const today = todayISO();
    const titles = ["Email the coach", "Book the field"];
    await svc!.createTask(titles[0]!, { category: "c1", due: today });
    await svc!.createTask(titles[1]!, { category: "c2", due: today });
    notifyFreshLists(ENTITY_TASK);
    await waitFor(() => expect(screen.getAllByText("Book the Field").length).toBeGreaterThan(0));

    fireEvent.click(screen.getAllByLabelText("Mark done")[0]!);
    const due = await waitFor(() => {
      const hit = [...document.querySelectorAll(".notice-swipe .fact.warn")].find((f) => f.textContent === "Due Today");
      expect(hit).toBeTruthy();
      return hit!;
    });
    const chain = due.closest(".notice-swipe")!;
    expect(titles.map((t) => titleCase(t))).toContain(chain.querySelector(".conn-name")?.textContent);
    expect(chain.textContent).not.toMatch(/Same (category|Area)/);
    expect(chain.querySelector(".uchip")).toBeNull();
  });

  // Late is the key's red, and it says the distance the way the chip does
  // ("1 DAY LATE"), in a fact's own case, never the grey "Overdue".
  it("a late suggestion is red and says how late", async () => {
    const { notifyFreshLists } = await import("../data/store");
    const { ENTITY_TASK } = await import("../notes/types");
    const { addDays } = await import("../schedule/calendar");
    let svc: import("../tasks/TasksService").TasksService | null = null;
    function Grab() { svc = useTasks(); return null; }
    // The morning sweep moves yesterday's tasks onto today, which would make
    // this suggestion due rather than late. Mark today's sweep as already
    // run (autoSweep.ts's own ran-marker) so the tasks keep their date.
    localStorage.setItem("jarvis.sweep.last.v1", todayISO());
    render(
      <NotesProvider userId="today-momentum-late">
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <Grab />
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    const yesterday = addDays(todayISO(), -1);
    const titles = ["Email the coach", "Book the field"];
    await svc!.createTask(titles[0]!, { category: "c1", due: yesterday });
    await svc!.createTask(titles[1]!, { category: "c2", due: yesterday });
    notifyFreshLists(ENTITY_TASK);
    await waitFor(() => expect(screen.getAllByText("Book the Field").length).toBeGreaterThan(0));

    fireEvent.click(screen.getAllByLabelText("Mark done")[0]!);
    const late = await waitFor(() => {
      const hit = [...document.querySelectorAll(".notice-swipe .fact.red")].find((f) => f.textContent === "1 Day Late");
      expect(hit).toBeTruthy();
      return hit!;
    });
    const chain = late.closest(".notice-swipe")!;
    expect(titles.map((t) => titleCase(t))).toContain(chain.querySelector(".conn-name")?.textContent);
    expect(chain.textContent).not.toMatch(/overdue/i);
  });
});

// BRAIN-F-05 class (2026-09-07): the day re-flow's Values guard compared a
// hard line's typed word against the moved block's raw category id, so a
// Protect line on a real area ("School", "Gym") never once held a move: the
// id it was checking could not spell what the user typed. Same bug shape as
// the two prompt leaks fixed the same week (planDayAI.ts, review/seal.ts),
// here on the automatic re-flow path instead of a prompt.
describe("TodayFlow: a Protect line matches the area's name, not its id (BRAIN-F-05 class)", () => {
  afterEach(() => setCategoryRegistry([]));

  it("holds a move once the category resolves to the name the user typed", async () => {
    const { reflowHold } = await import("./TodayFlow");
    // A real category id: uuid-shaped, and nothing like the word it names,
    // the same fixture shape planDayAI.test.ts and seal.test.ts landed on
    // after a first attempt ("c-school") accidentally still spelled "school".
    const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
    setCategoryRegistry([{ id, name: "School", color: "blue" }]);
    const line = { kind: "protect" as const, match: "School" };
    const event = { data: { title: "Pickup", category: id } };

    // BEFORE the fix this call passed the raw id as `category`, which is
    // exactly what a direct heldBy call still does here: no match.
    const beforeFix = heldBy([line], { action: "reflow", blockTitle: event.data.title, category: event.data.category });
    expect(beforeFix).toBeNull();

    // AFTER: reflowHold resolves the id to "School" first, so the line the
    // user actually typed holds the move.
    const afterFix = reflowHold([line], event);
    expect(afterFix).toEqual(line);
  });

  it("still returns null for a category with no hard line on it", async () => {
    const { reflowHold } = await import("./TodayFlow");
    const workId = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
    setCategoryRegistry([{ id: workId, name: "Work", color: "orange" }]);
    const line = { kind: "protect" as const, match: "School" };
    expect(reflowHold([line], { data: { title: "Standup", category: workId } })).toBeNull();
  });

  it("a deleted category (unresolvable id) never falls back to matching the raw id", async () => {
    const { reflowHold } = await import("./TodayFlow");
    const line = { kind: "protect" as const, match: "0f8fad5b-d9cb-469f-a165-70867728950e" };
    expect(reflowHold([line], { data: { title: "Gone", category: "0f8fad5b-d9cb-469f-a165-70867728950e" } })).toBeNull();
  });
});

// UP-MIND-01 class (2026-09-07): the birthday card's "Text" button, the
// third of three MessageDraftSheet doors missing voice (Tasks and Chat are
// the other two, fixed the same commit set).
describe("TodayFlow: the birthday card's Text door gathers a real voice (UP-MIND-01 class)", () => {
  function SeededBirthday() {
    const people = usePeople();
    const [ready, setReady] = useState(false);
    useEffect(() => {
      (async () => {
        // Local calendar day, not toISOString (reads UTC and would land on
        // the wrong day near midnight in some zones - the exact class of
        // bug todayISO in ai/useAIContext.ts exists to avoid).
        const now = new Date();
        const mmdd = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        await people.create({ name: "Priya Shah", group: "contacts", phone: "555-0102", birthday: mmdd });
        setReady(true);
      })();
    }, [people]);
    return ready ? (
      <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
        <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
      </GoogleSessionProvider>
    ) : null;
  }

  it("passes MessageDraftSheet a non-empty voice", async () => {
    draftProps.length = 0;
    render(<NotesProvider userId="today-birthday-voice"><SeededBirthday /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Priya Shah")).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole("button", { name: "Text" })[0]!);
    await waitFor(() => expect(draftProps.length).toBeGreaterThan(0));
    // BEFORE the fix this prop was simply never passed. AFTER, it resolves
    // to at least the identity line every real context carries.
    await waitFor(() => expect(draftProps.at(-1)!.voice).toMatch(/^User: /));
  });
});

// UP-MIND-23 class (2026-09-07): ScheduleFlow's Plan My Day has passed
// `profile` (the assembled context, as text) and attributed `strands` to
// aiPlanDay since item 04's attribution work landed. Today's own copy of
// the same call never picked up either option, so a plan built from Today
// reasoned from routine hours and energy alone - the model could never cite
// a fact or a pattern the way a Schedule-built plan already can.
// CLEAR THIS PLAN IS BEHIND THE DAY HEAD'S MORE BUTTON (Dave 2026-10-05, locked): a day-level action sits in the section head's
// overflow, last and destructive, not as a loose grey line under the Anytime fold. Open the sheet, read or tap it, and close.
const openDayActions = () => fireEvent.click(screen.getByLabelText("Day Actions"));
const clearThisPlan = () => { openDayActions(); fireEvent.click(screen.getByRole("button", { name: "Clear This Plan" })); };
const hasClearThisPlan = () => {
  openDayActions();
  const has = !!screen.queryByRole("button", { name: "Clear This Plan" });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  return has;
};

describe("TodayFlow: Plan My Day carries the same brain Schedule's does (UP-MIND-23 class)", () => {
  function SeededPlanTask() {
    const tasks = useTasks();
    const [ready, setReady] = useState(false);
    useEffect(() => {
      (async () => {
        await tasks.createTask("Draft the proposal", { due: todayISO() });
        setReady(true);
      })();
    }, [tasks]);
    return ready ? (
      <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
        <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
      </GoogleSessionProvider>
    ) : null;
  }

  // A TEST THAT ONLY PASSES BEFORE 6 PM (found 2026-09-09 at 19:04, going red
  // with nothing having changed; it reproduces on an untouched checkout).
  // Today shifts into its EVENING posture at the later of 6 PM and the end of
  // work hours (today/evening.ts, isEvening), and in that posture there is no
  // day-draft card, so there is no "Clear This Plan" to tap and this test could not
  // reach the refine path it exists to prove. The clock is pinned to a morning
  // so the posture is the one the test is written for, at every hour anyone
  // runs it. shouldAdvanceTime keeps real time moving underneath, which is
  // what waitFor needs to resolve at all.
  beforeEach(() => {
    const morning = new Date();
    morning.setHours(10, 0, 0, 0);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(morning);
  });
  afterEach(() => { vi.useRealTimers(); });

  it("passes a real profile and a strands array, not the options Schedule alone used to get", async () => {
    aiPlanOpts.length = 0;
    render(<NotesProvider userId="today-planday-brain"><SeededPlanTask /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Draft the Proposal")).toBeInTheDocument());
    // THE DAY LOOP (item 14) drafts today the instant loading finishes,
    // which has already happened by the line above -- so a standing draft
    // for today exists before this test ever opens the sheet. PlanDaySheet
    // seeds from that draft on purpose (merge phase 1: "the card already
    // showed him a plan; re-plan must not silently renumber it"), and a
    // sheet seeded from a draft stands its AI refine down -- also on
    // purpose, per its own comment. Dismissing the card first, the same tap
    // a real person has ("Clear This Plan"), is what actually reaches the
    // AI-refine path this test means to prove; opening the sheet against a
    // live draft proves nothing here, because the refine is SUPPOSED to
    // stand down in that case.
    clearThisPlan();
    fireEvent.click(screen.getByRole("button", { name: /Plan My Day/ }));
    await waitFor(() => expect(aiPlanOpts.length).toBeGreaterThan(0));
    const opts = aiPlanOpts[0]!;
    // BEFORE the fix, this options object had no `profile` key at all and
    // `strands` was never sent (undefined, not even an empty array).
    expect(typeof opts.profile).toBe("string");
    expect(opts.profile).toContain("User:");
    expect(Array.isArray(opts.strands)).toBe(true);
  });

  // CLEAR THIS PLAN HAS AN UNDO (2026-10-01, live audit). The button sits
  // beside "N More in Anytime" and used to wipe the standing plan on one
  // stray tap, with no word and no way back.
  it("Clear This Plan says so with an Undo that brings the same plan back", async () => {
    showToast.mockClear();
    render(<NotesProvider userId="today-clear-plan-undo"><SeededPlanTask /></NotesProvider>);
    await waitFor(() => expect(screen.getByText("Draft the Proposal")).toBeInTheDocument());
    clearThisPlan();
    expect(hasClearThisPlan(), "the plan is cleared").toBe(false);
    const cleared = showToast.mock.calls.map((c) => c[0] as { message: string; actionLabel?: string; onAction?: () => void })
      .find((t) => t.message === "Plan Cleared");
    expect(cleared, "clearing the plan says so").toBeTruthy();
    expect(cleared!.actionLabel).toBe("Undo");
    await act(async () => { cleared!.onAction!(); });
    expect(hasClearThisPlan(), "Undo restores the standing plan").toBe(true);
  });
});

// MEETING FIELDS, EDITED FROM TODAY (Dave 2026-09-19: "Meeting Link and
// Meeting Notes don't save"). His "Bridge Foundation Zoom" event is today's,
// so the sheet he opened was Today's, and Today's copy of the event editor
// was missing the meeting on both sides: openEventSheet never READ url and
// notes into the draft, so a stored Zoom link showed as an empty field, and
// onSaveEvent never called editMeeting, so anything typed there went nowhere.
// ScheduleFlow's copy of the same sheet does both, which is why the bug
// looked field-specific rather than screen-specific.
describe("TodayFlow: the meeting link and notes survive an edit", () => {
  it("loads what is stored and saves what is typed", async () => {
    // THE CLOCK IS PART OF THE FIXTURE. Today lists the day's events relative
    // to now, so a 17:30 event is on the page in the morning and gone by the
    // evening. Written at 03:00 UTC this passed; the same code failed at
    // 18:55 the same day. Freeze the morning so the row is always there.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(todayISO() + "T09:00:00"));
    const { useSchedule } = await import("../data/NotesProvider");
    const { notifyFreshLists } = await import("../data/store");
    const { ENTITY_EVENT } = await import("../schedule/types");
    let sched: ScheduleService | null = null;
    function Grab() { sched = useSchedule(); return null; }
    render(
      <NotesProvider userId="today-meeting-fields">
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <Grab />
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    const id = (await sched!.createEvent("Bridge Foundation Zoom", {
      date: todayISO(), start: "17:30", end: "18:30",
      url: "https://zoom.us/j/old", notes: "Old line",
    }))!;
    notifyFreshLists(ENTITY_EVENT);
    // Now names the next event too, as its own fact (2026-09-26: "Until
    // 5:30 PM · Bridge Foundation Zoom"), so the row to open is the day's.
    // That fact now sits in the wrapping .conn-meta (2026-09-26), so the
    // name to skip is the one inside a .fact, whatever line holds it.
    const dayRow = () => screen.getAllByText("Bridge Foundation Zoom").find((el) => !el.closest(".fact"))!;
    await waitFor(() => expect(dayRow()).toBeInTheDocument());
    // The TV guide moves at all times (Dave 2026-09-27), and a moving card
    // swallows the tap that would open a row: hold it first, then tap.
    fireEvent.click(document.querySelector(".ticker-toggle") as HTMLElement);
    fireEvent.click(dayRow());
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await screen.findByText("Edit Event");

    // What is already stored is what the field shows.
    const link = screen.getByLabelText("Meeting Link") as HTMLInputElement;
    expect(link.value).toBe("https://zoom.us/j/old");

    // And what is typed is what comes back, newlines included.
    fireEvent.change(link, { target: { value: "https://zoom.us/j/new" } });
    fireEvent.change(screen.getByLabelText("Meeting Notes"), { target: { value: "Dial in early.\nPasscode 4821." } });
    fireEvent.click(screen.getByText("Review"));
    fireEvent.click(screen.getByText("Confirm"));
    await waitFor(async () => {
      const e = await sched!.event(id);
      expect(e?.url).toBe("https://zoom.us/j/new");
    });
    expect((await sched!.event(id))?.notes).toBe("Dial in early.\nPasscode 4821.");
    vi.useRealTimers();
  });
});

// B1-4, THE SECOND TIME (2026-09-19, found by a sweep for the meeting-fields
// bug's shape). The comment above onOpenTask records that this sheet once
// "used to load and save a strict subset of the same TaskSheet the Tasks tab
// opens", and ends "Same sheet, same fields, both ends." That fix listed the
// fields TaskSheet had in September; `notes` arrived afterwards and was never
// added here, so the subset quietly opened up again -- the notes box showed
// empty on a task that had notes, and anything typed in it was dropped.
//
// Same defect the meeting link had on this very tab this morning, in a
// different sheet: not loaded in one direction, not saved in the other.
describe("TodayFlow: a task's notes survive being edited from home", () => {
  it("shows what is stored and saves what is typed", async () => {
    const { notifyFreshLists } = await import("../data/store");
    const { ENTITY_TASK } = await import("../notes/types");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(todayISO() + "T09:00:00"));
    let svc: import("../tasks/TasksService").TasksService | null = null;
    function Grab() { svc = useTasks(); return null; }
    render(
      <NotesProvider userId="today-task-notes">
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <Grab />
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    await waitFor(() => expect(svc).toBeTruthy());
    const id = (await svc!.createTask("Call the referee assignor", {
      category: "c1", due: todayISO(), notes: "Ask about the Saturday double-header.",
    }))!;
    notifyFreshLists(ENTITY_TASK);

    await waitFor(() => expect(screen.getByText("Call the Referee Assignor")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Call the Referee Assignor"));
    await screen.findByText("Edit Task");

    // What is stored is what the box shows.
    const notes = await screen.findByLabelText("Task notes");
    await waitFor(() => expect(notes.textContent).toContain("Saturday double-header"));

    // And what is typed is what comes back.
    // The notes box is the shared Markdown editor, so it is driven the way
    // TaskSheet.test.tsx drives it: write into the paragraph, not the host.
    await act(async () => { notes.querySelector("p")!.textContent = "He wants the roster by Thursday."; });
    await waitFor(() => expect(notes.textContent).toContain("Thursday"));
    fireEvent.click(screen.getByText("Save"));
    await waitFor(async () => {
      const back = await svc!.task(id);
      expect(back?.notes).toContain("Thursday");
    });
    vi.useRealTimers();
  });
});

// Issue 102: "Retry dismisses it temporarily, the failure remains". A persisted
// failed-sweep receipt is history, not status (autoSweep.ts, LAW 1): the notice
// shows only while a task it names is still there, undone and overdue.
describe("TodayFlow: the failed-sweep notice proves itself (issue 102)", () => {
  const RECEIPT_KEY = "jarvis.sweep.receipt.v1";
  const FAILED_TITLE = "Couldn't Move Yesterday's Tasks";

  async function mountWithReceipt(failedIds: (stuck: string) => string[]) {
    const { addDays } = await import("../schedule/calendar");
    const today = todayISO();
    const store = new Store(new InMemoryAdapter());
    const svc = new TasksService(store, "sweep-fail-user");
    const stuck = (await svc.createTask("Call the Plumber", { due: addDays(today, -1) }))!;
    // This morning's sweep already ran and left a failed receipt behind.
    localStorage.setItem("jarvis.sweep.last.v1", today);
    localStorage.setItem(RECEIPT_KEY, JSON.stringify({ date: today, moved: [], failed: true, failedIds: failedIds(stuck) }));
    render(
      <NotesProvider userId="sweep-fail-user" store={store}>
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    return { svc, stuck, today };
  }

  // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins. M066, "Show in daily review > Choose new date".
  it("opening the day moves nothing: the unfinished task waits in its own sheet until he picks its day", async () => {
    const today = todayISO();
    localStorage.clear();
    const store = new Store(new InMemoryAdapter());
    const mine = new TasksService(store, "sweep-none");
    const { addDays } = await import("../schedule/calendar");
    const id = (await mine.createTask("Call the Plumber", { due: addDays(today, -1) }))!;
    render(
      <NotesProvider userId="sweep-none" store={store}>
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    fireEvent.click(await screen.findByText("1 Unfinished Task", undefined, { timeout: 4000 }));
    expect((await mine.task(id))!.due).toBe(addDays(today, -1));
    const sheet = within(screen.getByRole("dialog", { name: "1 Unfinished Task" }));
    fireEvent.click(sheet.getByText("Tomorrow"));
    await waitFor(async () => expect((await mine.task(id))!.due).toBe(addDays(today, 1)));
    fireEvent.click(sheet.getByText("Tomorrow"));
    await waitFor(async () => expect((await mine.task(id))!.due).toBe(addDays(today, -1)));
  });

  it("a failed receipt whose tasks are gone shows no notice", async () => {
    await mountWithReceipt(() => ["a-task-that-no-longer-exists"]);
    await waitFor(() => expect(screen.getAllByText("Call the Plumber").length).toBeGreaterThan(0));
    expect(screen.queryByText(FAILED_TITLE)).toBeNull();
  });

  // MOVED, 2026-10-13 (issue 106 V2, approved by Dave: "ONE slim amber row below the greeting, actionable, and it disappears when
  // resolved. Not a large red card at the top"). The failure used to be a ranked amber notice (a disc, a title, a capsule) at the
  // top of Your Move; it is the problem row now, the Email strip's own amber, directly under the greeting. The gating is issue
  // 102's, unchanged: it shows only while a task the receipt names is still there, and Retry mends it.
  it("a task that is still stuck shows ONE slim amber row under the greeting, and Retry moves it and clears it", async () => {
    const { svc, stuck, today } = await mountWithReceipt((id) => [id]);
    const title = await screen.findByText(FAILED_TITLE);
    const strip = title.closest(".conn-strip") as HTMLElement;
    expect(strip, "the Email strip's amber, not a card").toHaveClass("conn-strip", "conn-strip-today");
    expect(strip).toHaveAttribute("data-problem", "sweepfail");
    expect(strip.textContent).toContain("1 Task Did Not Move");
    // No tone of its own (the colour is the strip's token, amber in both themes), and never red.
    expect(strip.innerHTML).not.toMatch(/cat-(bg|fg)-|--sys-red|--red/);
    // One row, and the stream holds no card for it.
    expect(document.querySelectorAll(".conn-strip")).toHaveLength(1);
    expect(title.closest(".notice-swipe, .notice-card, .notice-vrow, .heads-up-stream")).toBeNull();
    expect(document.querySelector(".heads-up-stream")?.textContent ?? "").not.toContain(FAILED_TITLE);
    // Under the greeting, above Your Move.
    const hero = document.querySelector(".today-hero")!;
    const stream = document.querySelector(".heads-up-stream")!;
    expect(hero.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(strip.compareDocumentPosition(stream) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(strip).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByText(FAILED_TITLE)).toBeNull());
    expect(document.querySelector(".conn-strip")).toBeNull();
    expect((await svc.task(stuck))!.due).toBe(today);
    expect(JSON.parse(localStorage.getItem(RECEIPT_KEY)!).failed).toBe(false);
  });

  it("tapping the words retries too (the words are a door), once", async () => {
    const { svc, stuck, today } = await mountWithReceipt((id) => [id]);
    const title = await screen.findByText(FAILED_TITLE);
    fireEvent.click(title);
    await waitFor(() => expect(screen.queryByText(FAILED_TITLE)).toBeNull());
    expect((await svc.task(stuck))!.due).toBe(today);
  });

  it("a failure that names no tasks (the whole sweep could not run) still shows the row, and says nothing was lost", async () => {
    const { addDays } = await import("../schedule/calendar");
    const today = todayISO();
    const store = new Store(new InMemoryAdapter());
    const svc = new TasksService(store, "sweep-none-user");
    await svc.createTask("Call the Plumber", { due: addDays(today, -1) });
    localStorage.setItem("jarvis.sweep.last.v1", today);
    localStorage.setItem(RECEIPT_KEY, JSON.stringify({ date: today, moved: [], failed: true }));
    render(
      <NotesProvider userId="sweep-none-user" store={store}>
        <GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => makeFakeGoogleApi()}>
          <TodayFlow onGoSchedule={() => {}} onGoTasks={() => {}} />
        </GoogleSessionProvider>
      </NotesProvider>,
    );
    const strip = (await screen.findByText(FAILED_TITLE)).closest(".conn-strip") as HTMLElement;
    expect(strip.textContent).toContain("Nothing Was Lost");
    expect(strip.textContent).not.toContain("Did Not Move");
  });

  it("a Retry that cannot run leaves the row where it is, says so, and gives the button back", async () => {
    const { svc } = await mountWithReceipt((id) => [id]);
    const title = await screen.findByText(FAILED_TITLE);
    const strip = title.closest(".conn-strip") as HTMLElement;
    vi.spyOn(TasksService.prototype, "listTasks").mockRejectedValueOnce(new Error("no signal"));
    fireEvent.click(within(strip).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith({ error: true, message: "Still Couldn't Move Them" }));
    // Still there, still amber, and Retry is a button again (not stuck on "Retrying").
    expect(screen.getByText(FAILED_TITLE).closest(".conn-strip")).toBe(strip);
    await waitFor(() => expect(within(strip).getByRole("button", { name: "Retry" })).not.toBeDisabled());
    void svc;
  });
});
