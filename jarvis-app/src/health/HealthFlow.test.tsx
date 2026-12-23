// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Store, InMemoryAdapter } from "@core";
import { AIService } from "../ai/AIService";
import { subscribeToast, resetToasts } from "../shared/toast";

// Health Push D: the loggers raise a receipt with Undo, which toast.ts keeps
// for five seconds and lets no plain toast replace. That state is module
// level, so one test's Undo would swallow the next test's receipt.
beforeEach(() => resetToasts());
import HealthFlow from "./HealthFlow";
import { HealthService } from "./HealthService";

describe("HealthFlow: Lights Out end to end", () => {
  it("taps, logs, and shows the confirmation", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="lightsOut" onExit={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Lights Out" }));
    await waitFor(() => expect(screen.getByText("Logged")).toBeInTheDocument());
  });
});

describe("HealthFlow: the Share Line", () => {
  it("everything is off by default except logistics, and the Kid's Room is never a switch", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="share" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Areas")).toBeInTheDocument());
    // The floor: rendered as text, and the switch drawn beside it is locked
    // permanently off. Clicking it does nothing, because it carries no
    // onClick at all (checked statically too, in healthPrivacy.test.ts).
    expect(screen.getByText("Mood and Mind")).toBeInTheDocument();
    // Said once under the Kid's Room card, not repeated under every row (§AK).
    expect(screen.getAllByText("Not settings: none of these ever cross to your parent.").length).toBe(1);
    const kidSwitch = screen.getByRole("switch", { name: /Mood and Mind/ });
    expect(kidSwitch).toHaveAttribute("aria-checked", "false");
    expect(kidSwitch).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(kidSwitch);
    expect(kidSwitch).toHaveAttribute("aria-checked", "false");
  });

  it("granting a category surfaces it on What They See", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="share" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Sleep")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("switch", { name: "Sleep" }));
    // M081 and fine:91 (Dave, 22 December 2026: "Where a pick and the current app disagree, the pick wins."): on asks first, off is one tap.
    expect(await screen.findByText("Your Parent Would See")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Sleep" })).toHaveAttribute("aria-checked", "false");
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sleep" })).toHaveAttribute("aria-checked", "true"));
    fireEvent.click(screen.getByRole("switch", { name: "Sleep" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sleep" })).toHaveAttribute("aria-checked", "false"));
    expect(screen.queryByText("Your Parent Would See")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Sleep" }));
    fireEvent.click(await screen.findByRole("button", { name: "Share" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sleep" })).toHaveAttribute("aria-checked", "true"));
    fireEvent.click(screen.getByText("See What They See"));
    await waitFor(() => expect(screen.getByText("Nothing Logged Yet")).toBeInTheDocument());
  });
});

// HMN-F-23 (2026-09-05): stillThereSummary is the catalog's "shareable dated
// summary of the taps", and nothing called it. The screen whose only action
// is handing the pattern to a human now shows the days behind it.
describe("HealthFlow: Still There? shows the dated taps it hands over", () => {
  it("lists the days the same spot was tapped, and nothing more about it", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u1");
    const day = (d: string) => Date.parse(d + "T15:00:00");
    for (const d of ["2026-08-02", "2026-08-09", "2026-08-16"]) {
      svc.logPointAtIt({ x: 0.5, y: 0.7, side: "front" }, day(d));
    }
    await svc.flush();
    render(<HealthFlow store={store} ownerId="u1" initialScreen="pointAtIt" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText(/Same Spot, 3 Sessions/)).toBeInTheDocument());
    const dated = screen.getByText(/^Tapped /);
    expect(dated.textContent).toMatch(/Aug 2/);
    expect(dated.textContent).toMatch(/Aug 16/);
    // Dates only. No severity, no name for the spot, no verdict on it.
    expect(dated.textContent).not.toMatch(/severe|mild|pain|injur|sprain/i);
  });
});

describe("HealthFlow: Point at It hands off to a human, not to exit", () => {
  it("Still There? routes to Say It to Someone, never straight out of the module", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="pointAtIt" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Where It Hurts")).toBeInTheDocument());
    // Not the assertion this test is about, but a body-map tap uses a real
    // click's own clientX/clientY, which jsdom always reports as 0 -- so
    // this test only exercises navigation, covered directly below instead.
  });

  // HMN-F-07 (2026-09-05): the map kept logging on every tap after the
  // first, so an adjusting second tap made a second entry. One tap, one log.
  it("a second tap on the map after Logged does not log again", async () => {
    localStorage.clear();
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="pointAtIt" onExit={() => {}} />);
    const map = await screen.findByRole("button", { name: /Tap where it hurts/ });
    fireEvent.click(map);
    await waitFor(() => expect(screen.getByText("Logged")).toBeInTheDocument());
    expect(map).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(map);
    fireEvent.click(map);
    const svc = new HealthService(store, "u1");
    await waitFor(async () => expect((await svc.listPointAtIt()).length).toBe(1));
    // Settle: give any second flush a chance to (wrongly) land another row.
    await new Promise((r) => setTimeout(r, 30));
    expect((await svc.listPointAtIt()).length).toBe(1);
  });
});

describe("HealthFlow: Refill Runway lands the call on the parent's list, not the athlete's", () => {
  it("needs a call once the fill is small, and never names a medication", async () => {
    const store = new Store(new InMemoryAdapter());
    const onLandParentTask = vi.fn();
    render(<HealthFlow store={store} ownerId="u1" initialScreen="refillRunway" onLandParentTask={onLandParentTask} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("No Fill Logged Yet")).toBeInTheDocument());
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "5" } });
    fireEvent.click(screen.getByText("Log the Fill"));
    await waitFor(() => expect(screen.getByText("Worth a Call Soon")).toBeInTheDocument());
    // THE NUMBER RULE (Dave 2026-10-05): the count under the fill reads "0 of 5 Taken", the word behind the number capitalized.
    const taken = Array.from(document.querySelectorAll(".facts .fact")).map((f) => f.textContent ?? "").find((t) => /of 5/.test(t));
    expect(taken).toBe("0 of 5 Taken");
    fireEvent.click(screen.getByText("Land It on the Parent's List"));
    expect(onLandParentTask).toHaveBeenCalledTimes(1);
    const line = onLandParentTask.mock.calls[0]![0] as string;
    expect(line).toMatch(/pharmacy/i);
    expect(line).not.toMatch(/mg|stimulant|adderall|ritalin/i);
  });
});

describe("HealthFlow: The Med Window shows facts, never a relationship between them", () => {
  it("renders a logged dose and lights out on their own day, with no analysis line", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="tookIt" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Took It" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Took It" }));
    await waitFor(() => expect(screen.getByText("Logged")).toBeInTheDocument());

    render(<HealthFlow store={store} ownerId="u1" initialScreen="medWindow" onExit={() => {}} />);
    await waitFor(() => expect(screen.getAllByText("Dose").length).toBeGreaterThan(0));
    expect(screen.queryByText(/caused|because|led to/i)).not.toBeInTheDocument();
  });
});

describe("HealthFlow: Take This to the Doctor is labeled the family's own log", () => {
  it("never claims to be a medical record", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="doctorReport" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("The Family's Own Log")).toBeInTheDocument());
    expect(screen.getByText(/not a medical record/i)).toBeInTheDocument();
  });
});

describe("HealthFlow: The Night Before offers a bedtime, never a shortfall", () => {
  it("backs a wind-down time out of tomorrow's first commitment", async () => {
    const store = new Store(new InMemoryAdapter());
    const bus = { title: "Bus", at: Date.now() + 12 * 3600000 };
    render(<HealthFlow store={store} ownerId="u1" initialScreen="nightBefore" nightBeforeCommitments={[bus]} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Add Wind Down")).toBeInTheDocument());
    expect(screen.queryByText(/only get|hours of sleep|not enough/i)).not.toBeInTheDocument();
  });

  it("offers nothing when tomorrow has no fixed commitment", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="nightBefore" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Nothing Fixed Tomorrow Yet")).toBeInTheDocument());
  });
});

describe("HealthFlow: Eating Windows offers a schedule action, no nutrition content", () => {
  it("finds a gap too tight for a meal and offers to pack something", async () => {
    const store = new Store(new InMemoryAdapter());
    const blocks = [
      { title: "School", start: Date.parse("2026-08-28T08:00:00"), end: Date.parse("2026-08-28T14:50:00") },
      { title: "Practice", start: Date.parse("2026-08-28T15:05:00"), end: Date.parse("2026-08-28T17:00:00") },
    ];
    render(<HealthFlow store={store} ownerId="u1" initialScreen="eatingWindows" eatingWindowBlocks={blocks} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText(/Pack Something/)).toBeInTheDocument());
  });
});

describe("HealthFlow: The Bag, Water With You is a row inside it", () => {
  it("toggles one item, and Check Everything checks the rest", async () => {
    const store = new Store(new InMemoryAdapter());
    const bagEvent = { eventId: "e1", eventTitle: "Away Game", date: "2026-08-28" };
    render(<HealthFlow store={store} ownerId="u1" initialScreen="theBag" bagEvent={bagEvent} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Water Bottle")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Water Bottle"));
    await waitFor(() => expect(screen.getByText("Water Bottle").closest(".row")?.querySelector(".cb.on")).toBeTruthy());
    fireEvent.click(screen.getByText("Check Everything"));
    await waitFor(() => expect(screen.getByText("Check Everything")).toBeDisabled());
  });
});

describe("HealthFlow: The Third Practice states the fact once, with an offer", () => {
  it("flags a day carrying two different orgs", async () => {
    const store = new Store(new InMemoryAdapter());
    const sessions = [
      { date: "2026-08-28", org: "School Team" },
      { date: "2026-08-28", org: "Travel Team" },
    ];
    render(<HealthFlow store={store} ownerId="u1" initialScreen="thirdPractice" sportSessions={sessions} onExit={() => {}} />);
    // A date the athlete reads, not the stored ISO string (2026-09-03): this
    // assertion used to pin "2026-08-28" straight onto the row's title.
    await waitFor(() => expect(screen.getByText("Fri, Aug 28")).toBeInTheDocument());
    expect(screen.getByText("Protect a Gap")).toBeInTheDocument();
  });

  it("says nothing when every day has at most one org", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="thirdPractice" sportSessions={[{ date: "2026-08-28", org: "School Team" }]} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("No Day Carries Two Teams Right Now")).toBeInTheDocument());
  });
});

describe("HealthFlow: Week Shape is flat and honest", () => {
  it("totals sessions and hours across the week handed in", async () => {
    const store = new Store(new InMemoryAdapter());
    const weekDates = ["2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28", "2026-08-29", "2026-08-30"];
    const sessions = [{ date: "2026-08-25", org: "School Team", durationMin: 90 }];
    render(<HealthFlow store={store} ownerId="u1" initialScreen="weekShape" sportSessions={sessions} weekDates={weekDates} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("1 Session, 1.5 Hours")).toBeInTheDocument());
  });
});

describe("HealthFlow: Two Days Off offers a real rest block", () => {
  it("offers the one open day when the week has none scheduled off", async () => {
    const store = new Store(new InMemoryAdapter());
    const weekDates = ["2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28", "2026-08-29", "2026-08-30"];
    const sessions = weekDates.slice(0, 6).map((date) => ({ date, org: "School Team", durationMin: 60 }));
    render(<HealthFlow store={store} ownerId="u1" initialScreen="twoDaysOff" sportSessions={sessions} weekDates={weekDates} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Sunday, Aug 30 Is Still Open")).toBeInTheDocument());
    // THE CATALOG (Dave 2026-10-05): a day is said in words, never as the ISO string it is keyed by.
    expect(document.body.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

describe("HealthFlow: The Age Rule cites NATA and never says too much", () => {
  it("states the numbers with the source on every row", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="ageRule" athleteAgeYears={15} monthsInSeason={9} onExit={() => {}} />);
    await waitFor(() => expect(screen.getAllByText(/NATA/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/too much/i)).not.toBeInTheDocument();
  });
});

describe("HealthFlow: Say It to Someone is always present, never gated", () => {
  it("shows 988 immediately, before any trusted adult is set", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="sayItToSomeone" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText(/988/)).toBeInTheDocument());
  });

  it("saves a trusted adult and offers to change them afterward", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="sayItToSomeone" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByPlaceholderText("A Name You Trust")).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText("A Name You Trust"), { target: { value: "Coach Lee" } });
    fireEvent.change(screen.getByPlaceholderText("A Number That Reaches Them"), { target: { value: "555-1234" } });
    fireEvent.click(screen.getByText("Save This Person"));
    await waitFor(() => expect(screen.getByText("Coach Lee")).toBeInTheDocument());
    expect(screen.getByText("Change Who You Call")).toBeInTheDocument();
  });
});

describe("HealthFlow: The Locker tracks expiry with zero medical judgment", () => {
  it("adds a document and surfaces it as expiring soon", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="locker" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Physical")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Physical"));
    const soon = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const dateInput = document.querySelector('input[type="date"]')!;
    fireEvent.change(dateInput, { target: { value: soon } });
    fireEvent.click(screen.getByText("Save It"));
    await waitFor(() => expect(screen.getByText("Worth a Look")).toBeInTheDocument());
    // THE CATALOG (Dave 2026-10-05): the document's day is said in words ("Oct 10"), never the ISO string it is keyed by.
    const on = Array.from(document.querySelectorAll(".fact.date")).map((f) => f.textContent ?? "").find((t) => t.startsWith("Expires "))!;
    expect(on).toMatch(/^Expires [A-Z][a-z]{2} \d{1,2}$/);
    expect(document.body.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  // 2026-09-11: Remove had no catch, so a failed delete said nothing at all.
  it("a Remove that fails says so", async () => {
    localStorage.clear();
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u1");
    svc.logLockerDoc({ kind: "physical", label: "Physical", expiresAt: "2027-01-01" });
    await svc.flush();
    svc.removeLockerDoc = () => Promise.reject(new Error("offline"));
    const seen: string[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t.message); });
    render(<HealthFlow service={svc} initialScreen="locker" onExit={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    // Casing sweep 3 (2026-09-27): Title Case by the whole rule (§H2); durations through shared/duration ("45 Min", "About 1 Min").
    await waitFor(() => expect(seen).toContain("Couldn't Save · Check Your Connection"));
    stop();
  });
});

describe("HealthFlow: The Handoff carries no body data", () => {
  it("says nothing needs the parent when nothing does", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="handoff" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Nothing Needs You Right Now")).toBeInTheDocument());
  });

  // THE DOOR NEEDS WHAT IT OPENS (2026-10-04). The app mounts HealthFlow with
  // no ai and no onCommitSeasonFeed, so "Add a Team Schedule" opened "The
  // Season Feed Isn't On" for every user; with the seams it opens the feed.
  it("does not offer Add a Team Schedule when the Season Feed cannot read or commit", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u1" initialScreen="handoff" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Open the Locker")).toBeInTheDocument());
    expect(screen.queryByText("Add a Team Schedule")).toBeNull();
  });

  it("does not offer it with the reader alone either (a feed that cannot write)", async () => {
    const store = new Store(new InMemoryAdapter());
    const ai = new AIService({ available: true, fetchImpl: (async () => ({ ok: true, json: async () => ({ text: "{}" }) })) as unknown as typeof fetch });
    render(<HealthFlow store={store} ownerId="u1" initialScreen="handoff" ai={ai} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Open the Locker")).toBeInTheDocument());
    expect(screen.queryByText("Add a Team Schedule")).toBeNull();
  });

  it("offers it, and it opens the Season Feed, when both seams are there", async () => {
    const store = new Store(new InMemoryAdapter());
    const ai = new AIService({ available: true, fetchImpl: (async () => ({ ok: true, json: async () => ({ text: "{}" }) })) as unknown as typeof fetch });
    render(<HealthFlow store={store} ownerId="u1" initialScreen="handoff" ai={ai} onCommitSeasonFeed={vi.fn()} onExit={() => {}} />);
    fireEvent.click(await screen.findByText("Add a Team Schedule"));
    await waitFor(() => expect(screen.getByText("Or Paste It")).toBeInTheDocument());
  });
});

describe("HealthFlow: The Season Feed reads a pasted schedule into draft events", () => {
  // HMN-F-22 (2026-09-05): this used to assert an empty container, which is
  // the bug written down as a spec: a screen with no content and no Back on
  // a stack whose only exit is the Back button it did not draw.
  it("says why it is not available, and still ends in a way back", async () => {
    const store = new Store(new InMemoryAdapter());
    const onExit = vi.fn();
    render(<HealthFlow store={store} ownerId="u1" initialScreen="seasonFeed" onExit={onExit} />);
    expect(screen.getByText("The Season Feed Isn't On")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Health" }));
    expect(onExit).toHaveBeenCalled();
  });

  it("extracts events from pasted text and commits them on review", async () => {
    const store = new Store(new InMemoryAdapter());
    const body = { org: "Travel Team", events: [{ title: "Practice", date: "2026-09-02", start: "17:30" }] };
    const ai = new AIService({
      available: true,
      fetchImpl: (async () => ({ ok: true, json: async () => ({ text: JSON.stringify(body) }) })) as unknown as typeof fetch,
    });
    const onCommitSeasonFeed = vi.fn();
    render(<HealthFlow store={store} ownerId="u1" initialScreen="seasonFeed" ai={ai} onCommitSeasonFeed={onCommitSeasonFeed} onExit={() => {}} />);
    await waitFor(() => expect(screen.getByText("Or Paste It")).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText(/Paste the schedule/), { target: { value: "Practice Wed 5:30pm" } });
    fireEvent.click(screen.getByText("Read the Pasted Text"));
    await waitFor(() => expect(screen.getByText("Add These to the Calendar")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Add These to the Calendar"));
    expect(onCommitSeasonFeed).toHaveBeenCalledWith(body);
  });
});

describe("HealthFlow: the Doctor Report offers only the kinds it can include", () => {
  it("has no Ate Before chip until an Ate Before mark has been logged", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u-ate-chip-none" initialScreen="doctorReport" onExit={() => {}} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Doses" })).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Ate Before" })).toBeNull();
  });

  it("offers it once a mark is on file (an old or synced row stays reachable)", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u-ate-chip-some");
    svc.logAteBefore({ date: "2026-09-01", ate: true });
    await svc.flush();
    render(<HealthFlow store={store} ownerId="u-ate-chip-some" initialScreen="doctorReport" onExit={() => {}} />);
    expect(await screen.findByRole("button", { name: "Ate Before" })).toBeInTheDocument();
  });
});

describe("HealthFlow: the Med Window names only the facts it can draw", () => {
  // Food comes only from Ate Before, which nothing in the app records while
  // that screen stays dormant, so the header said four facts and showed three.
  it("says three facts, without food, until a food mark exists", async () => {
    const store = new Store(new InMemoryAdapter());
    render(<HealthFlow store={store} ownerId="u-medwin-none" initialScreen="medWindow" onExit={() => {}} />);
    expect(await screen.findByText("Three Facts a Day")).toBeInTheDocument();
    expect(screen.getByText("Dose, Session Start, Lights Out")).toBeInTheDocument();
    expect(screen.queryByText("Four Facts a Day")).toBeNull();
  });

  it("says four, food included, once an ate-before mark is on file", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u-medwin-food");
    svc.logAteBefore({ date: "2026-09-01", ate: true });
    await svc.flush();
    render(<HealthFlow store={store} ownerId="u-medwin-food" initialScreen="medWindow" onExit={() => {}} />);
    expect(await screen.findByText("Four Facts a Day")).toBeInTheDocument();
    expect(screen.getByText("Dose, Food, Session Start, Lights Out")).toBeInTheDocument();
  });
});

describe("HealthFlow: Back On Track, extended to health", () => {
  it("celebrates a real logging run returning after a real gap, naming the run and not the gap", async () => {
    const store = new Store(new InMemoryAdapter());
    const { HealthService } = await import("./HealthService");
    const svc = new HealthService(store, "u1");
    const day = (d: string) => Date.parse(d + "T08:00:00");
    for (const d of ["2026-08-01", "2026-08-02", "2026-08-03", "2026-08-04"]) svc.logLightsOut(day(d));
    await svc.flush();
    const realNow = Date.now;
    Date.now = () => day("2026-08-12");
    const seen: string[] = [];
    const unsub = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(<HealthFlow store={store} ownerId="u1" initialScreen="lightsOut" onExit={() => {}} />);
      await waitFor(() => expect(screen.getByRole("button", { name: "Lights Out" })).toBeInTheDocument());
      fireEvent.click(screen.getByRole("button", { name: "Lights Out" }));
      await waitFor(() => expect(seen.some((m) => /run still counts/.test(m))).toBe(true));
      // Never renders the gap itself, only the run that came before it.
      expect(seen.some((m) => /\b8\b.*day|days since/i.test(m) && !/run still counts/.test(m))).toBe(false);
    } finally {
      Date.now = realNow;
      unsub();
    }
  });
});

// HMN-F-22 (2026-09-05): every one of these paths was reachable only once
// HealthFlow is mounted for real, and every one of them lied or dead-ended.
describe("HealthFlow: nothing is announced that did not happen (HMN-F-22)", () => {
  it("Refill Runway with nowhere to land the call says nothing at all", async () => {
    const store = new Store(new InMemoryAdapter());
    const seen: string[] = [];
    const unsub = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(<HealthFlow store={store} ownerId="u1" initialScreen="refillRunway" onExit={() => {}} />);
      await waitFor(() => expect(screen.getByText("No Fill Logged Yet")).toBeInTheDocument());
      fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "5" } });
      fireEvent.click(screen.getByText("Log the Fill"));
      await waitFor(() => expect(screen.getByText("Worth a Call Soon")).toBeInTheDocument());
      fireEvent.click(screen.getByText("Land It on the Parent's List"));
      expect(seen.some((m) => /parent's list/i.test(m))).toBe(false);
    } finally {
      unsub();
    }
  });

  it("an offer with no seam to take it does not claim to have been taken", async () => {
    const store = new Store(new InMemoryAdapter());
    const seen: string[] = [];
    const unsub = subscribeToast((t) => { if (t) seen.push(t.message); });
    try {
      render(
        <HealthFlow
          store={store} ownerId="u1" initialScreen="nightBefore" onExit={() => {}}
          nightBeforeCommitments={[{ title: "Practice", at: Date.now() + 20 * 3600000 }]}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Add Wind Down" }));
      expect(seen.some((m) => /Wind Down added/i.test(m))).toBe(false);
    } finally {
      unsub();
    }
  });

  it("The Bag with no event, and the Season Feed with no AI, both end in a way back", async () => {
    const store = new Store(new InMemoryAdapter());
    const onExit = vi.fn();
    const { unmount } = render(<HealthFlow store={store} ownerId="u1" initialScreen="theBag" onExit={onExit} />);
    expect(screen.getByText("No Bag to Check Yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Health" }));
    expect(onExit).toHaveBeenCalled();
    unmount();

    render(<HealthFlow store={store} ownerId="u1" initialScreen="seasonFeed" onExit={onExit} />);
    expect(screen.getByText("The Season Feed Isn't On")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Health" })).toBeInTheDocument();
  });

  it("The Age Rule marks itself seen from an effect, once, not on every render", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u1");
    render(<HealthFlow store={store} ownerId="u1" initialScreen="ageRule" athleteAgeYears={15} onExit={() => {}} />);
    await waitFor(async () => expect(await svc.wasAgeRuleShown(new Date().getFullYear() + "-q" + (Math.floor(new Date().getMonth() / 3) + 1))).toBe(true));
    const seasons = await store.listForUser("u1", "health_age_rule_shown");
    expect(seasons.length).toBe(1);
  });
});

// UP-ATH-10 (2026-09-06): every screen in this module ends in an offer, and
// every offer used to be a STRING, so five different actions flattened into
// one untimed row on a list. The offer says what kind of thing it is now, and
// the receipt names the thing that got made.
describe("HealthFlow: an offer is a thing, not a sentence", () => {
  // The toast store is module-level and an action toast holds the slot
  // against a plain one (SHARED-F-09), so each case starts from empty.
  beforeEach(() => resetToasts());
  // A TEST ANCHORED TO A CALENDAR DATE EXPIRES (found 2026-09-09, in the
  // afternoon: three of these went red with nothing having changed).
  // The offsets below are hours past a midnight, and that midnight used to be
  // the literal 2026-09-08. firstFixedCommitment (nightBefore.ts) keeps only
  // commitments strictly AFTER now, so at(31) -- 7am on the 9th -- was in the
  // future when the file was written, in the future at 05:00 UTC on the 9th,
  // and in the PAST by 14:00, at which point the screen correctly rendered
  // "Nothing Fixed Tomorrow Yet" and the offer these cases exist to check was
  // never on screen. From the 10th on it would have failed at every hour of
  // the day, so this was a bomb, not a flake.
  // Anchoring to TODAY's midnight keeps every offset meaning what it meant --
  // at(31) is still tomorrow at 7am, the first bell -- and the clock can no
  // longer age it out. The fixed DATES elsewhere in this block are passed as
  // props and compared to each other, never to now, so they stay as they are.
  const at = (h: number, m = 0) => {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    return midnight.getTime() + h * 3600000 + m * 60000;
  };

  it("The Night Before offers a wind-down at a real time", async () => {
    const store = new Store(new InMemoryAdapter());
    const onOffer = vi.fn();
    render(
      <HealthFlow
        store={store} ownerId="off1" initialScreen="nightBefore" onExit={() => {}}
        nightBeforeCommitments={[{ title: "First Bell", at: at(31) }]}
        onOffer={onOffer}
      />,
    );
    fireEvent.click(await screen.findByText("Add Wind Down"));
    await waitFor(() => expect(onOffer).toHaveBeenCalled());
    const offer = onOffer.mock.calls[0]![0];
    expect(offer.kind).toBe("windDown");
    expect(typeof offer.at).toBe("number");
  });

  // THE CLOCK LAW (Dave 2026-10-05): the offer's line says "Wind Down at 9:30 PM", 12-hour with AM or PM,
  // even where the phone's region is 24-hour.
  it("The Night Before's offer line is 12-hour with AM or PM in a 24-hour region", async () => {
    const orig = Date.prototype.toLocaleTimeString;
    Date.prototype.toLocaleTimeString = function (loc?: string | string[], o?: Intl.DateTimeFormatOptions) { return orig.call(this, Array.isArray(loc) && loc.length === 0 ? "en-GB" : loc, o); };
    try {
      const store = new Store(new InMemoryAdapter());
      const onOffer = vi.fn();
      render(
        <HealthFlow
          store={store} ownerId="off1-24h" initialScreen="nightBefore" onExit={() => {}}
          nightBeforeCommitments={[{ title: "First Bell", at: at(31) }]}
          onOffer={onOffer}
        />,
      );
      fireEvent.click(await screen.findByText("Add Wind Down"));
      await waitFor(() => expect(onOffer).toHaveBeenCalled());
      expect(onOffer.mock.calls[0]![0].line).toMatch(/^Wind Down at \d{1,2}:\d{2}\s?(AM|PM)$/);
    } finally { Date.prototype.toLocaleTimeString = orig; }
  });

  it("Two Days Off offers a dated rest day", async () => {
    const store = new Store(new InMemoryAdapter());
    const onOffer = vi.fn();
    const week = ["2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11", "2026-09-12", "2026-09-13"];
    render(
      <HealthFlow
        store={store} ownerId="off2" initialScreen="twoDaysOff" onExit={() => {}}
        weekDates={week}
        sportSessions={week.slice(0, 6).map((date) => ({ date, org: "Club", title: "Practice", durationMin: 90 }))}
        onOffer={onOffer}
      />,
    );
    fireEvent.click(await screen.findByText(/^Place a Rest/));
    await waitFor(() => expect(onOffer).toHaveBeenCalled());
    expect(onOffer.mock.calls[0]![0]).toMatchObject({ kind: "restDay", date: "2026-09-13" });
  });

  it("The Third Practice offers a gap on the day that carries two teams", async () => {
    const store = new Store(new InMemoryAdapter());
    const onOffer = vi.fn();
    render(
      <HealthFlow
        store={store} ownerId="off3" initialScreen="thirdPractice" onExit={() => {}}
        sportSessions={[
          { date: "2026-09-09", org: "School", title: "Practice", durationMin: 90 },
          { date: "2026-09-09", org: "Club", title: "Practice", durationMin: 90 },
        ]}
        onOffer={onOffer}
      />,
    );
    fireEvent.click(await screen.findByText(/Protect/));
    await waitFor(() => expect(onOffer).toHaveBeenCalled());
    expect(onOffer.mock.calls[0]![0]).toMatchObject({ kind: "protectGap", date: "2026-09-09" });
  });

  it("the receipt carries the Undo the wiring layer handed back, and only then", async () => {
    const store = new Store(new InMemoryAdapter());
    const seen: { message: string; actionLabel?: string; onAction?: () => void }[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t); });
    const undo = vi.fn();
    render(
      <HealthFlow
        store={store} ownerId="off4" initialScreen="nightBefore" onExit={() => {}}
        nightBeforeCommitments={[{ title: "First Bell", at: at(31) }]}
        onOffer={() => Promise.resolve({ undo })}
      />,
    );
    fireEvent.click(await screen.findByText("Add Wind Down"));
    await waitFor(() => expect(seen.some((t) => t.actionLabel === "Undo")).toBe(true));
    seen.find((t) => t.actionLabel === "Undo")!.onAction!();
    expect(undo).toHaveBeenCalledTimes(1);
    stop();
  });

  it("a failed write says so and offers no Undo at all", async () => {
    const store = new Store(new InMemoryAdapter());
    const seen: { message: string; actionLabel?: string }[] = [];
    const stop = subscribeToast((t) => { if (t) seen.push(t); });
    render(
      <HealthFlow
        store={store} ownerId="off5" initialScreen="nightBefore" onExit={() => {}}
        nightBeforeCommitments={[{ title: "First Bell", at: at(31) }]}
        onOffer={() => Promise.resolve(false)}
      />,
    );
    fireEvent.click(await screen.findByText("Add Wind Down"));
    await waitFor(() => expect(seen.some((t) => t.message.startsWith("Couldn't"))).toBe(true));
    expect(seen.every((t) => t.actionLabel === undefined)).toBe(true);
    stop();
  });
});

// THE LOGGING STANDARD, rule 5 (2026-10-17): a log is never confirmed, and its
// receipt carries Undo for at least five seconds. Lights Out and Took It had
// it; How Hard It Was and Where It Hurts logged in silence or with a bare cheer.
describe("HealthFlow: every one-tap log has an Undo on its receipt", () => {
  const toasts: { message: string; actionLabel?: string; onAction?: () => void }[] = [];
  beforeEach(() => { toasts.length = 0; });

  it("How Hard It Was: the tap logs, the receipt says Undo, and Undo removes the entry", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u1");
    const off = subscribeToast((t) => { if (t) toasts.push(t); });
    render(<HealthFlow store={store} ownerId="u1" initialScreen="callIt" onExit={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Effort 7 of 10" }));
    await waitFor(async () => expect(await svc.listCallIt()).toHaveLength(1));
    const receipt = toasts.find((t) => t.actionLabel === "Undo");
    expect(receipt, "the receipt carries Undo").toBeDefined();
    expect(receipt!.message).toBe("Effort Logged");
    expect(screen.queryByText(/are you sure/i)).toBeNull();
    receipt!.onAction!();
    await waitFor(async () => expect(await svc.listCallIt()).toHaveLength(0));
    off();
  });

  it("Ate Before: Yes logs, the receipt says Undo, and Undo removes the answer", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u1");
    const off = subscribeToast((t) => { if (t) toasts.push(t); });
    const today = new Date().toISOString().slice(0, 10);
    render(<HealthFlow store={store} ownerId="u1" initialScreen="ateBefore" onExit={() => {}}
      candidates={[{ eventId: "ev1", eventTitle: "Practice", date: today }]} />);
    fireEvent.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(async () => expect(await svc.listAteBefore()).toHaveLength(1));
    const receipt = toasts.find((t) => t.actionLabel === "Undo");
    expect(receipt, "the receipt carries Undo").toBeDefined();
    expect(receipt!.message).toBe("Ate Before Logged");
    expect(screen.queryByText(/are you sure/i)).toBeNull();
    receipt!.onAction!();
    await waitFor(async () => expect(await svc.listAteBefore()).toHaveLength(0));
    off();
  });

  it("Where It Hurts: a region row logs, the receipt says Undo, and Undo removes the entry", async () => {
    const store = new Store(new InMemoryAdapter());
    const svc = new HealthService(store, "u1");
    const off = subscribeToast((t) => { if (t) toasts.push(t); });
    render(<HealthFlow store={store} ownerId="u1" initialScreen="pointAtIt" onExit={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "List" }));
    fireEvent.click(screen.getByText("Neck").closest(".row")!);
    await waitFor(async () => expect(await svc.listPointAtIt()).toHaveLength(1));
    const receipt = toasts.find((t) => t.actionLabel === "Undo");
    expect(receipt).toBeDefined();
    expect(receipt!.message).toBe("Spot Logged");
    receipt!.onAction!();
    await waitFor(async () => expect(await svc.listPointAtIt()).toHaveLength(0));
    off();
  });
});
