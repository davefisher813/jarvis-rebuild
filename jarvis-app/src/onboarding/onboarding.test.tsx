// @vitest-environment jsdom
import { capsulesInCards, loneActionBoxes } from "../laws/catalogCheck";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider } from "../data/NotesProvider";
import { ProfileService } from "../profile/ProfileService";
import { CategoriesService } from "../categories/CategoriesService";
import OnboardingFlow from "./OnboardingFlow";
import * as notifications from "../shared/notifications";

// The whole walk is Redo Setup's now; a first run is a name and one question (M094). "Dave, 22 December 2026: where a pick and the current
// app disagree, the pick wins."
function setup(props: { full?: boolean; only?: string } = { full: true }) {
  const onFinish = vi.fn();
  render(
    <NotesProvider userId="u1">
      <OnboardingFlow {...props} onFinish={onFinish} />
    </NotesProvider>,
  );
  return onFinish;
}

describe("OnboardingFlow", () => {
  it("walks the full intake and finishes", async () => {
    const onFinish = setup();

    // intro
    expect(screen.getByText("Tell HAiGEN what you need")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Begin"));

    // name
    expect(screen.getByText(/What should I call you/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));

    // template
    expect(screen.getByText(/How will you use HAiGEN/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Personal"));

    // categories (defaults seeded into the step)
    // The categories prompt is personalized ("for Personal, I've set up ...");
    // assert the stable half of the sentence, not the template-specific half.
    expect(screen.getByText(/Remove any that don/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("Work")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Continue"));

    // people
    expect(screen.getByText(/most important people/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/add people as I go/));

    // priority (new optional step)
    expect(screen.getByText(/most important thing on your plate/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Skip for now"));

    // work style
    expect(screen.getByText(/When do you usually work/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("9 to 5"));

    // seeds (handoff item 4): five optional questions, one turn, one skip
    expect(screen.getByText(/A few quick ones/)).toBeInTheDocument();
    expect(screen.getByText("When is your head clearest?")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Skip these"));

    // AI choice (item 22): two options, no preselection
    expect(screen.getByText(/How much should I do on my own/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Everything"));

    // connect
    expect(screen.getByText(/Gmail and Google Calendar/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Continue"));

    // daily rhythm
    expect(screen.getByText(/morning brief/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("7:00 AM"));

    // done, personalized
    expect(screen.getByText(/You’re set, Alex\./)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Enter HAiGEN"));

    await waitFor(() => expect(onFinish).toHaveBeenCalled());
  });

  it("the seed questions are optional, and answering one turns the skip into a continue", () => {
    setup();
    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Personal"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText(/add people as I go/));
    fireEvent.click(screen.getByText("Skip for now"));
    fireEvent.click(screen.getByText("9 to 5"));

    // Nothing tapped: the button says so, rather than pretending an answer.
    expect(screen.getByText("Skip these")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Early morning"));
    expect(screen.getByText("Continue")).toBeInTheDocument();
    // Tapping the same chip again clears it, so no answer is a trap.
    fireEvent.click(screen.getByText("Early morning"));
    expect(screen.getByText("Skip these")).toBeInTheDocument();
  });

  it("asks a student different questions than a personal user", () => {
    // Template-specific on purpose: "what eats your week" is not a question
    // you ask a sixteen-year-old with practice at four.
    setup();
    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Student"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText(/add people as I go/));
    fireEvent.click(screen.getByText("Skip for now"));
    fireEvent.click(screen.getByText("9 to 5"));
    expect(screen.getByText("How many days a week do you train?")).toBeInTheDocument();
    expect(screen.queryByText("When is your head clearest?")).not.toBeInTheDocument();
  });

  it("intro Skip finishes immediately", async () => {
    const onFinish = setup();
    fireEvent.click(screen.getByText("Skip for now"));
    await waitFor(() => expect(onFinish).toHaveBeenCalled());
  });

  // B6-1 (2026-09-04): a failed profile write used to leave saving latched
  // true forever, so "Enter HAiGEN" stayed disabled with nothing on screen
  // to explain why and no way to retry. The fix wraps the whole write in
  // attemptWrite and always releases saving on the way out.
  it("a failed save unlocks Enter HAiGEN instead of bricking it forever", async () => {
    const onFinish = setup();
    const spy = vi.spyOn(ProfileService.prototype, "save").mockRejectedValueOnce(new Error("network"));

    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Personal"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText(/add people as I go/));
    fireEvent.click(screen.getByText("Skip for now"));
    fireEvent.click(screen.getByText("9 to 5"));
    fireEvent.click(screen.getByText("Skip these"));
    fireEvent.click(screen.getByText("Everything"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText("7:00 AM"));

    const enter = screen.getByText("Enter HAiGEN");
    fireEvent.click(enter);

    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(onFinish).not.toHaveBeenCalled();
    // The button releases instead of staying disabled forever.
    await waitFor(() => expect(enter).not.toBeDisabled());

    // A retry, with the write no longer failing, goes all the way through.
    spy.mockRestore();
    fireEvent.click(enter);
    await waitFor(() => expect(onFinish).toHaveBeenCalled());
  });

  // SHELL-F-09 (2026-09-05): Redo Setup says "Your data stays" and then ran
  // this flow, which was written for an empty account, so every default
  // answer overwrote a real setting: the arranged tab bar, the AI level, the
  // morning brief time, the name, the template.
  describe("SHELL-F-09: a redo changes only what the person changes", () => {
    afterEach(() => vi.restoreAllMocks());

    const EXISTING = {
      name: "Dave",
      template: "student" as const,
      tabs: ["today", "life", "schedule", "email", "brain"],
      briefTime: "06:00",
      ai: { level: "everything" as const },
      gmail: true,
      calendar: true,
      onboarded: false,
    };

    it("keeps the tab bar, the AI level, the brief time and the template", async () => {
      const get = vi.spyOn(ProfileService.prototype, "get").mockResolvedValue(EXISTING as never);
      const list = vi.spyOn(CategoriesService.prototype, "list").mockResolvedValue([]);
      const patches: Record<string, unknown>[] = [];
      vi.spyOn(ProfileService.prototype, "save").mockImplementation(async (p) => { patches.push(p as Record<string, unknown>); return EXISTING as never; });

      setup();
      // list() is the last call the hydration makes, so by the time it fires
      // every answer has been seeded from the profile.
      await waitFor(() => expect(get).toHaveBeenCalled());
      await waitFor(() => expect(list).toHaveBeenCalled());
      fireEvent.click(screen.getByText("Skip for now"));
      await waitFor(() => expect(patches.length).toBe(1));

      const patch = patches[0]!;
      // The tab bar is untouched: the key is not in the patch at all, so the
      // arrangement cannot be overwritten and cannot be cleared.
      expect(patch).not.toHaveProperty("tabs");
      expect(patch.name).toBe("Dave");
      expect(patch.template).toBe("student");
      expect(patch.ai).toEqual({ level: "everything" });
      expect(patch.briefTime).toBe("06:00");
      expect(patch.gmail).toBe(true);
    });

    // 2026-09-12: the AI step offers two chips, Everything and Draft Only, so
    // a level of "off" could not be seeded into the answer and the skip wrote
    // Draft Only over it: someone who had chosen zero AI calls came out of Redo
    // Setup with background calls allowed, and the per-feature pins went with
    // the object. A level nobody touched is left alone entirely.
    it("leaves AI Off alone, pins included, when the step is skipped", async () => {
      const off = { ...EXISTING, ai: { level: "off" as const, pins: { emailDrafts: "everything" as const } } };
      const get = vi.spyOn(ProfileService.prototype, "get").mockResolvedValue(off as never);
      const list = vi.spyOn(CategoriesService.prototype, "list").mockResolvedValue([]);
      const patches: Record<string, unknown>[] = [];
      vi.spyOn(ProfileService.prototype, "save").mockImplementation(async (p) => { patches.push(p as Record<string, unknown>); return off as never; });

      setup();
      await waitFor(() => expect(get).toHaveBeenCalled());
      await waitFor(() => expect(list).toHaveBeenCalled());
      fireEvent.click(screen.getByText("Skip for now"));
      await waitFor(() => expect(patches.length).toBe(1));
      expect(patches[0]!).not.toHaveProperty("ai");
    });

    // And when the level IS written back, it is merged: the per-feature pins
    // are not part of the question this step asks.
    it("keeps the per-feature pins alongside the level", async () => {
      const pinned = { ...EXISTING, ai: { level: "everything" as const, pins: { emailDrafts: "off" as const } } };
      const get = vi.spyOn(ProfileService.prototype, "get").mockResolvedValue(pinned as never);
      const list = vi.spyOn(CategoriesService.prototype, "list").mockResolvedValue([]);
      const patches: Record<string, unknown>[] = [];
      vi.spyOn(ProfileService.prototype, "save").mockImplementation(async (p) => { patches.push(p as Record<string, unknown>); return pinned as never; });

      setup();
      await waitFor(() => expect(get).toHaveBeenCalled());
      await waitFor(() => expect(list).toHaveBeenCalled());
      fireEvent.click(screen.getByText("Skip for now"));
      await waitFor(() => expect(patches.length).toBe(1));
      expect(patches[0]!.ai).toEqual({ level: "everything", pins: { emailDrafts: "off" } });
    });

    // Remodel stage 7, Alfred's audit item 26: "the tab bar goes". A first run writes no tab bar at all.
    it("a first run writes no tab bar", async () => {
      const get = vi.spyOn(ProfileService.prototype, "get").mockResolvedValue(null);
      const patches: Record<string, unknown>[] = [];
      vi.spyOn(ProfileService.prototype, "save").mockImplementation(async (p) => { patches.push(p as Record<string, unknown>); return EXISTING as never; });
      setup();
      await waitFor(() => expect(get).toHaveBeenCalled());
      fireEvent.click(screen.getByText("Skip for now"));
      await waitFor(() => expect(patches.length).toBe(1));
      expect(patches[0]!.tabs).toBeUndefined();
    });

    it("the payoff draws the areas that exist, not six that were never made", async () => {
      vi.spyOn(ProfileService.prototype, "get").mockResolvedValue(EXISTING as never);
      const list = vi.spyOn(CategoriesService.prototype, "list").mockResolvedValue([
        { id: "c1", data: { name: "School", color: "blue", icon: "book" } },
        { id: "c2", data: { name: "Team", color: "orange", icon: "trophy" } },
      ] as never);
      setup();
      await waitFor(() => expect(list).toHaveBeenCalled());

      fireEvent.click(screen.getByText("Begin"));
      fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Dave" } });
      fireEvent.click(screen.getByLabelText("Send"));
      fireEvent.click(screen.getByText("Student"));
      fireEvent.click(screen.getByText("Continue"));
      fireEvent.click(screen.getByText(/add people as I go/));
      fireEvent.click(screen.getByText("Skip for now"));
      fireEvent.click(screen.getByText("9 to 5"));
      fireEvent.click(screen.getByText("Skip these"));
      fireEvent.click(screen.getByText("Everything"));
      fireEvent.click(screen.getByText("Continue"));
      fireEvent.click(screen.getByText("7:00 AM"));

      // Two areas exist, so two dots. The template seeds (six) are never
      // written on a redo, so drawing six of them was a promise of areas the
      // account was not going to have.
      expect(document.querySelectorAll(".cat-dot").length).toBe(2);
    });
  });

  // SHELL-F-15 (2026-09-05): the areas step says "Remove any that don't
  // fit". Removing all six left an empty account, and "no categories" was
  // the signal AppShell used for "first run", so all six were back on the
  // first screen. Intake now says out loud that the question was answered.
  it("removing every starter area is recorded, so first launch cannot undo it", async () => {
    const patches: Record<string, unknown>[] = [];
    const save = vi.spyOn(ProfileService.prototype, "save").mockImplementation(async (p) => { patches.push(p as Record<string, unknown>); return {} as never; });
    setup();
    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Sam" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Personal"));
    for (const n of ["Work", "Family", "Health", "Money", "Friends", "Personal"]) {
      fireEvent.click(screen.getByLabelText("Remove " + n));
    }
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText(/add people as I go/));
    fireEvent.click(screen.getByText("Skip for now"));
    fireEvent.click(screen.getByText("9 to 5"));
    fireEvent.click(screen.getByText("Skip these"));
    fireEvent.click(screen.getByText("Draft Only"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText("7:00 AM"));
    fireEvent.click(screen.getByText("Enter HAiGEN"));

    await waitFor(() => expect(patches.length).toBe(1));
    expect(patches[0]!.areasSeeded).toBe(true);
    save.mockRestore();
  });

  it("the intro Skip does not claim the areas step was answered", async () => {
    const patches: Record<string, unknown>[] = [];
    const save = vi.spyOn(ProfileService.prototype, "save").mockImplementation(async (p) => { patches.push(p as Record<string, unknown>); return {} as never; });
    setup();
    fireEvent.click(screen.getByText("Skip for now"));
    await waitFor(() => expect(patches.length).toBe(1));
    expect(patches[0]).not.toHaveProperty("areasSeeded");
    save.mockRestore();
  });

  // SHELL-F-20 (2026-09-05): the engine only walked forward, so a mis-tap on
  // the template cards set the areas, the seed questions and the payoff to
  // the wrong template, and the only recovery was Profile > Template (which
  // does not reseed areas) or killing the app.
  describe("SHELL-F-20: a step can be answered again", () => {
    it("undoes a mis-tapped template, areas and all", () => {
      setup();
      fireEvent.click(screen.getByText("Begin"));
      fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Sam" } });
      fireEvent.click(screen.getByLabelText("Send"));
      // The wrong card.
      fireEvent.click(screen.getByText("Business"));
      expect(screen.getByDisplayValue("Clients")).toBeInTheDocument();

      fireEvent.click(screen.getByText("Previous"));
      expect(screen.getByText(/How will you use HAiGEN/)).toBeInTheDocument();
      fireEvent.click(screen.getByText("Student"));

      // The student areas, not the business ones.
      expect(screen.getByDisplayValue("School")).toBeInTheDocument();
      expect(screen.queryByDisplayValue("Clients")).not.toBeInTheDocument();
    });

    it("brings a typed answer back editable, not blank", () => {
      setup();
      fireEvent.click(screen.getByText("Begin"));
      fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Dvae" } });
      fireEvent.click(screen.getByLabelText("Send"));
      fireEvent.click(screen.getByText("Previous"));
      const field = screen.getByPlaceholderText("Your name") as HTMLInputElement;
      expect(field.value).toBe("Dvae");
      fireEvent.change(field, { target: { value: "Dave" } });
      fireEvent.click(screen.getByLabelText("Send"));
      fireEvent.click(screen.getByText("Personal"));
      // The transcript shows the corrected answer, not the typo.
      expect(screen.getByText("Dave")).toBeInTheDocument();
      expect(screen.queryByText("Dvae")).not.toBeInTheDocument();
    });

    it("the intro has no back, because there is nothing behind it", () => {
      setup();
      expect(screen.queryByText("Back")).not.toBeInTheDocument();
    });
  });

  it("lets you remove a starter category and add one", () => {
    setup();
    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Sam" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Business"));
    // business defaults include Clients; remove it
    expect(screen.getByDisplayValue("Clients")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Remove Clients"));
    expect(screen.queryByDisplayValue("Clients")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Add Area"));
    expect(screen.getByDisplayValue("New Area")).toBeInTheDocument();
  });

  // THE ADD IS THE HEAD'S (Dave 2026-10-05, locked): Add Area was a capsule row at the foot of the areas card, which is
  // exactly the card-holds-its-own-create the catalog bans (a lone action box, and a capsule in a card).
  it("Add Area is the Your Areas head's capsule, so the card holds only the areas", () => {
    setup();
    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Sam" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Personal"));
    const add = screen.getByRole("button", { name: "Add Area" });
    expect(add.closest(".sh2"), "Add Area lives in the head").not.toBeNull();
    expect(add.closest(".card")).toBeNull();
    expect(screen.getByText("Your Areas")).toBeInTheDocument();
    expect(capsulesInCards(document.body)).toEqual([]);
    expect(loneActionBoxes(document.body)).toEqual([]);
  });
});

// SHARED-F-07 (2026-09-05): the OS notification prompt used to fire on
// Today's first paint, from the check-in scheduler, before the user had seen
// a screen explaining why, and a denial there is permanent. The ask now rides
// the one question in the app it belongs to: when the morning brief arrives.
describe("OnboardingFlow asks for notifications in context", () => {
  it("choosing a brief time is what asks, and nothing before it does", () => {
    const spy = vi.spyOn(notifications, "requestNotificationPermission").mockResolvedValue(true);
    setup();
    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Personal"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText(/add people as I go/));
    fireEvent.click(screen.getByText("Skip for now"));
    fireEvent.click(screen.getByText("9 to 5"));
    fireEvent.click(screen.getByText("Skip these"));
    fireEvent.click(screen.getByText("Everything"));
    fireEvent.click(screen.getByText("Continue"));
    expect(spy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("7:00 AM"));
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

// Audit 2026-09-11 item 4 (fixed 2026-09-13): a seed that fails leaves the
// account NOT onboarded, so the next launch asks again instead of opening
// on nothing.
describe("finish seeds before it marks the account onboarded", () => {
  it("a failed area seed writes no profile, releases the button, and a retry goes through", async () => {
    const onFinish = setup();
    const create = vi.spyOn(CategoriesService.prototype, "create").mockRejectedValueOnce(new Error("network"));
    const save = vi.spyOn(ProfileService.prototype, "save");

    fireEvent.click(screen.getByText("Begin"));
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Personal"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText(/add people as I go/));
    fireEvent.click(screen.getByText("Skip for now"));
    fireEvent.click(screen.getByText("9 to 5"));
    fireEvent.click(screen.getByText("Skip these"));
    fireEvent.click(screen.getByText("Everything"));
    fireEvent.click(screen.getByText("Continue"));
    fireEvent.click(screen.getByText("7:00 AM"));

    const enter = screen.getByText("Enter HAiGEN");
    fireEvent.click(enter);
    await waitFor(() => expect(create).toHaveBeenCalled());
    await waitFor(() => expect(enter).not.toBeDisabled());
    expect(onFinish).not.toHaveBeenCalled();
    expect(save.mock.calls.some(([patch]) => (patch as { onboarded?: boolean }).onboarded === true)).toBe(false);

    fireEvent.click(enter);
    await waitFor(() => expect(onFinish).toHaveBeenCalled());
    expect(save.mock.calls.some(([patch]) => (patch as { onboarded?: boolean }).onboarded === true)).toBe(true);
    create.mockRestore();
    save.mockRestore();
  });
});

describe("M094: name, one question, home", () => {
  afterEach(() => vi.restoreAllMocks());
  it("a first run is done after the second answer, with the areas in place", async () => {
    const save = vi.spyOn(ProfileService.prototype, "save");
    const create = vi.spyOn(CategoriesService.prototype, "create");
    const onFinish = setup({});
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Student"));
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(create.mock.calls.map((c) => c[0])).toContain("School");
    expect(save.mock.calls[0]![0]).toMatchObject({ name: "Alex", template: "student", onboarded: true, areasSeeded: true });
  });

  it("a save that fails brings the last question back", async () => {
    vi.spyOn(ProfileService.prototype, "save").mockRejectedValueOnce(new Error("network"));
    const onFinish = setup({});
    fireEvent.change(screen.getByPlaceholderText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByLabelText("Send"));
    fireEvent.click(screen.getByText("Personal"));
    await screen.findByText("Student");
    expect(onFinish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Personal"));
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  });

  it("one step opened by name saves its own answer and touches nothing else on the account", async () => {
    vi.spyOn(notifications, "requestNotificationPermission").mockResolvedValue(true);
    const save = vi.spyOn(ProfileService.prototype, "save");
    const create = vi.spyOn(CategoriesService.prototype, "create");
    const onFinish = setup({ only: "time" });
    fireEvent.click(screen.getByText("7:00 AM"));
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]![0]).toEqual({ briefTime: "07:00" });
    expect(create).not.toHaveBeenCalled();
  });
});
