// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import TodayPage from "./TodayPage";
import type { EventItem } from "../schedule/types";
import type { TaskItem } from "../tasks/TasksService";
import { setCategoryRegistry } from "../shared/categories";
import NoticeCard from "./NoticeCard";
import { WAITING, FAILING, NEW, RESUME } from "./stream";

setCategoryRegistry([
  { id: "orgB", name: "Ridgeley", color: "sky" },
  { id: "elite", name: "Elite", color: "red" },
  { id: "family", name: "Family", color: "pink" },
  { id: "money", name: "Money", color: "yellow" },
  { id: "health", name: "Health", color: "green" },
  { id: "brain", name: "Brain", color: "blue" },
  { id: "friends", name: "Friends", color: "teal" },
]);


const ev = (id: string, start: string, cat = "orgB"): EventItem => ({ id, data: { title: id, date: "2026-05-20", start, category: cat } });
const tk = (id: string, due: string | null, cat = "orgB", done = false): TaskItem => ({ id, data: { text: id, category: cat, done, due } });

const base = {
  greeting: "Good Morning",
  dateLong: "Wednesday, May 20",
  summary: { events: 2, due: 1, overdue: 1, moves: 0 },
  todayEvents: [ev("e1", "09:00")],
  now: "08:00",
  nowLabel: "8:00",
  tomorrowEvents: [ev("t1", "09:00")],
  tomorrowDate: "Thu, May 21",
  tasks: [tk("over", "2026-05-18"), tk("due", "2026-05-20")],
  today: "2026-05-20",
  onSeeAllSchedule: () => {},
  onSeeAllTasks: () => {},
};

describe("TodayPage", () => {
  it("renders greeting, date, and the summary with overdue in red", () => {
    const { container } = render(<TodayPage {...base} />);
    // AMENDED (Dave 2026-10-11, visual catalog, Greeting): "Good" in the sans, the time of day in Newsreader italic.
    const title = document.querySelector(".today-title")!;
    expect(title).toHaveTextContent("Good Morning");
    expect(title.querySelector(".greet-when")).toHaveTextContent("Morning");
    expect(screen.getByText("Wednesday, May 20")).toBeInTheDocument();
    // SPEC MOVED AGAIN (ruled 2026-09-01, superseding Catalog V3.1): the
    // workload line is stat TILES, number big with the word small beneath.
    // Time is blue, due is a quiet count, late wears amber (red from three),
    // goals are green, and a zero tile does not render at all.
    const summary = container.querySelector(".today-summary")!;
    const tiles = summary.querySelectorAll(".stat-tile");
    expect(tiles.length).toBe(3);
    // §AM (2026-09-25): the events tile is quiet, because a count with no
    // state carries no colour.
    // §AM (2026-09-26): each tile wears the Colour Key's meaning. Due is
    // amber, and late is red at ANY count (the key has no threshold).
    const quiet = summary.querySelectorAll(".st-quiet");
    expect(quiet.length).toBe(1);
    expect(quiet[0]!.querySelector(".st-n")).toHaveTextContent("2");
    expect(quiet[0]!.querySelector(".st-w")).toHaveTextContent("events");
    expect(summary.querySelector(".st-time")).toBeNull(); // time is no longer blue
    expect(summary.querySelectorAll(".st-warn")).toHaveLength(1);
    expect(summary.querySelector(".st-warn .st-n")).toHaveTextContent("1");
    expect(summary.querySelector(".st-warn .st-w")).toHaveTextContent("due");
    expect(summary.querySelectorAll(".st-late")).toHaveLength(1);
    expect(summary.querySelector(".st-late .st-n")).toHaveTextContent("1"); // one late is red
    expect(summary.querySelector(".st-late .st-w")).toHaveTextContent("late");
    expect(summary.querySelector(".day-pill")).toBeNull(); // the old pills are gone
  });

  it("Your Move deals ONE task into the stream with its reason and the deck receipt", () => {
    // Combine B (resumed 2026-08-26): Heads Up and Up Next were two sections
    // answering the same question; the dealt task now rides the one stream.
    // It keeps the standard row anatomy (check + title + urgency) plus the
    // reason line every automatic pick owes; the deck behind it is a count
    // on a receipt that opens the Focus flow. With one member there is
    // nothing folded, so the head carries no See All (the button belongs to
    // the fold now, not to navigation).
    const { container } = render(
      <TodayPage {...base} upNext={[tk("over", "2026-05-18")]}
        upNextReason="Waiting 2 days" onUpNext={() => {}} onStartTask={() => {}} />,
    );
    // THE STACK (Dave 2026-12-18: "Needs You on top, then The Briefing, then While You Were Away"): Your Move is Needs You.
    expect(screen.getByText("Needs You")).toBeInTheDocument();
    expect(screen.queryByText("Up Next")).toBeNull(); // the section is gone, not renamed twice
    expect(screen.queryByText("See All")).toBeNull();
    // C-24's promotion is repealed (Dave 2026-09-16: "make the dealt task a
    // normal row in the stream"). It is the notice row's own markup now:
    // title, a facts sub, and ONE control in the stream's action column.
    expect(container.querySelector(".hl-title")).toHaveTextContent("Over");
    expect(container.querySelectorAll(".hl .facts .fact").length).toBeGreaterThan(0);
    // THE DISTANCE IS A FACT, NOT A CHIP (Dave 2026-10-05, the review: a filled chip drawn inside the Your Move row repeats its
    // own head). distanceFor still says it ("2 Days Late"), in Title Case and the key's red, as a .fact span.
    expect(container.querySelector(".hl .uchip"), "no chip inside the row").toBeNull();
    expect(container.querySelector(".hl .fact.red")).toHaveTextContent("2 Days Late");
    // NO CAPSULE ON THE ROW (Dave 2026-10-05, locked): the verb is the swipe, and this one is late, so it is also the
    // one quiet word on the row.
    expect(container.querySelectorAll(".hl .pill-act").length).toBe(0);
    expect(container.querySelectorAll(".hl .row-ctx").length).toBe(1);
    // FOCUS REPLACED THE RECEIPT (Dave 2026-09-11: "The focus button should
    // be all the way up top under your move and replace that small grey
    // subtext that renders the up next page"). Both called onUpNext, so the
    // page was carrying one destination twice. Since 2026-10-03 (Dave: "just have a
    // red Focus button") the pill is the word alone, with no count.
    // FOCUS IS A CAPSULE IN YOUR MOVE'S HEAD (Dave 2026-10-05, locked: a section-level action lives in the section head, never
    // a pill hung under its card), the word alone.
    const focus = screen.getByText("Focus");
    expect(focus.closest(".sh2"), "Focus is on the head").not.toBeNull();
    expect(focus.closest(".sh2")!.querySelector(".t")).toHaveTextContent("Needs You");
    expect(focus).toHaveClass("see-all", "pill-action");
    expect(focus.textContent).toBe("Focus");
    expect(document.querySelector(".focus-row"), "no centred pill under the card").toBeNull();
    expect(document.querySelector(".notice-clear-row"), "nothing hangs under the card").toBeNull();
    // C-24: one headliner, and no task row left in the stream at all.
    expect(container.querySelectorAll(".hl-title").length).toBe(1);
    expect(container.querySelectorAll(".heads-up-stream:not(.needs-tasks) .task-row").length).toBe(0);
    // THE STACK CARRIES LIFE (remodel stage 2, Alfred's audit 2026-12-19, item 10: "what is waiting on Dave is Needs You"). The
    // daytime task list is back, inside Needs You, every task due or late less the dealt one, and it never names the dealt one twice.
    const list = container.querySelector(".needs-bands .needs-tasks")!;
    expect(screen.getByText("Today\u2019s Tasks")).toBeInTheDocument();
    expect([...list.querySelectorAll(".task-row")].map((r) => r.textContent)).toEqual([expect.stringContaining("Due")]);
  });

  // TWO SLOTS, NOT FOUR (2026-09-16). The sub has about 175px beside the
  // stream's 100px action column and a chip spends 80 of them, so the line
  // listing urgency, area, length and placement printed the first two and cut
  // the rest away mid-word. It carries WHEN and WHY, each with one fallback:
  //   WHEN  the chip, else the area it lives in
  //   WHY   the placement, else how long it takes
  it("the dealt row says when and why, and only those two", () => {
    const { container, rerender } = render(
      <TodayPage {...base} upNext={[tk("due", "2026-05-20")]}
        // Casing sweep 2 (2026-09-27): Title Case by the whole rule (§H2); durations through shared/duration ("45 Min", "1h 30m").
        moveCategory={{ name: "Personal", slot: "teal" }} moveEstimate="20 Min"
        moveReason="Fits before Deep Work" onUpNext={() => {}} />,
    );
    const facts = container.querySelector(".hl .facts")!;
    // Due today is the key's amber fact, in words ("Due Today"), not a chip (Dave 2026-10-05).
    expect(facts.querySelector(".uchip"), "no chip in the row").toBeNull();
    expect(facts.querySelector(".fact.warn")).toHaveTextContent("Due Today");
    expect(facts).toHaveTextContent("Fits before Deep Work");
    // The two it yields to them, rather than printing all four unreadably.
    expect(facts).not.toHaveTextContent("Personal");
    expect(facts).not.toHaveTextContent("20 Min");
    expect(facts.querySelectorAll(".fact").length).toBe(2);
    // THE PLACEMENT IS NOT COLOURED (Dave 2026-09-21: "get rid of the blue subtext"). It used to wear .fact.sky, the last sky
    // fact in the app. The line's one coloured fact is the distance (K.3), so exactly one tone is on it.
    expect(facts.querySelectorAll(".fact.good, .fact.sky, .fact.purp, .fact.red").length).toBe(0);
    expect(facts.querySelectorAll(".fact.warn").length).toBe(1);
    // BOTH FALLBACKS. Nothing due tomorrow or later gets a chip at all
    // (distanceFor's own rule, which is what keeps the chip loud), so the
    // area takes the first slot; with no placement the length takes the
    // second, which is the "TODAY / 45 min" pair Dave photographed.
    rerender(<TodayPage {...base} upNext={[tk("nodate", null)]}
      moveCategory={{ name: "Personal", slot: "teal" }} moveEstimate="20 Min" onUpNext={() => {}} />);
    expect(container.querySelector(".hl .fact.warn, .hl .fact.red")).toBeNull();
    expect(container.querySelector(".hl .fact.cat .cd.cat-bg-teal")).toBeTruthy();
    expect(container.querySelector(".hl .facts")).toHaveTextContent("20 Min");
    // §AM (2026-09-26): the length is an estimate the app worked out, so it
    // wears the key's sky (.fact.est), the ink the task rows' estimate wears.
    expect(container.querySelector(".hl .fact.est")).toHaveTextContent("20 Min");
  });

  // §AM (2026-09-26): a block that is up needs him now, which is the key's
  // amber, the same fact Focus draws amber. While it runs, the clock is plain.
  it("the running block's line turns amber once it is up, and only then", () => {
    const running = { taskId: "due", text: "due", line: "14:32 Left", over: false };
    const { container, rerender } = render(
      <TodayPage {...base} upNext={[tk("due", "2026-05-20")]} onUpNext={() => {}} fifteen={running}
        onFifteenDone={() => {}} onFifteenStop={() => {}} onFifteenAgain={() => {}} />,
    );
    // While it runs the clock is plain, a grey fact; the distance (Due Today, amber) is the line's one tone.
    const clock = () => [...container.querySelectorAll(".hl .fact")].find((f) => /Left|Up/.test(f.textContent ?? ""))!;
    expect(clock()).toHaveTextContent("14:32 Left");
    expect(clock()).not.toHaveClass("warn");
    rerender(
      <TodayPage {...base} upNext={[tk("due", "2026-05-20")]} onUpNext={() => {}} fifteen={{ ...running, over: true, line: "15 Min Up" }}
        onFifteenDone={() => {}} onFifteenStop={() => {}} onFifteenAgain={() => {}} />,
    );
    // Up, the block's own clock is the amber fact, and the distance stands aside so the line spends ONE tone (K.3).
    expect(container.querySelector(".hl .fact.warn")).toHaveTextContent("15 Min Up");
    expect(container.querySelectorAll(".hl .fact.warn, .hl .fact.red")).toHaveLength(1);
  });

  // §AM (2026-09-26): one bill is two facts with the dot drawn by the
  // stylesheet: the amount white, the day in its window's tone.
  it("a bill due tomorrow reads as a white amount and an amber day, with no typed dot", () => {
    render(<TodayPage {...base} billLine={{ title: "Rent", amount: "$1850", due: { text: "Due tomorrow", tone: "warn" } }} />);
    const card = screen.getByText("Rent").closest(".notice-card")!;
    expect(card.querySelector(".fact b")).toHaveTextContent("$1850");
    expect(card.querySelector(".fact.warn")).toHaveTextContent("Due tomorrow");
    expect(card).not.toHaveTextContent("\u00b7");
  });

  // §AK and §AM (2026-09-26): the evening line is facts, what got done in
  // green, and one grey at most.
  it("the evening line draws its dots and spends one grey", () => {
    const { container } = render(
      <TodayPage {...base} evening={{ doneDue: 2, dueTotal: 3, eventsLeft: 2, openCount: 1, thingsDone: 6 }} movedLine="Moved Ship the App" />,
    );
    const facts = container.querySelector(".today-summary .facts")!;
    expect(facts.querySelector(".fact.good")).toHaveTextContent("6 Done Today");
    expect(facts.querySelectorAll(".fact").length).toBe(2);
    expect(facts).toHaveTextContent("Moved Ship the App");
    expect(facts).not.toHaveTextContent("\u00b7");
  });

  it("shows three, folds the rest behind See All in the head, Less refolds", () => {
    // "Option 1 with a limit. Have a see all button if it exceeds 3 things"
    // (Dave 2026-08-26). The cap counts rows; the ranker has already put
    // the heaviest three on top, so what folds is the lightest. See All
    // expands IN PLACE: what folds is mostly notices, and notices live on
    // no other page, so a See All that navigated would show him everything
    // except what it hid.
    const notice = (title: string, weight: number) => (
      <NoticeCard key={title} weight={weight} icon={null} title={title} action={{ label: "Do It", onClick: () => {} }} />
    );
    const { container } = render(
      <TodayPage {...base} offersQuiet upNext={[tk("over", "2026-05-18")]} upNextReason="Waiting 2 days"
        onUpNext={() => {}} notices={[
          notice("Day Is Sliding", FAILING),
          notice("Money Waits", WAITING),
          notice("Fresh Offer", NEW),
          notice("Old Thread", RESUME),
        ]} />,
    );
    // The stack carries Life (remodel stage 2, Alfred's audit item 10: "what is waiting on Dave is Needs You"): the day's task list
    // rides Needs You as its own card (.needs-tasks), outside the stream this fold counts.
    const streamRows = () =>
      container.querySelectorAll(".heads-up-stream:not(.needs-tasks) .notice-vrow").length +
      container.querySelectorAll(".heads-up-stream:not(.needs-tasks) .task-row").length;
    // C-24 (Astra, 2026-09-12): the dealt task left the stream for the
    // headliner, so the cap counts notices alone. Three shown, the lightest
    // folded, and the headliner above them is never part of the fold: it is
    // the one thing on this page that does not hide.
    expect(streamRows()).toBe(3);
    expect(screen.getByText("Day Is Sliding")).toBeInTheDocument();
    expect(screen.getByText("Fresh Offer")).toBeInTheDocument();
    expect(screen.queryByText("Old Thread")).toBeNull();
    expect(container.querySelector(".hl-title")).toHaveTextContent("Over");
    fireEvent.click(screen.getByText("See All"));
    expect(streamRows()).toBe(4);
    expect(screen.getByText("Old Thread")).toBeInTheDocument();
    expect(container.querySelector(".hl-title")).toHaveTextContent("Over");
    fireEvent.click(screen.getByText("Less"));
    expect(streamRows()).toBe(3);
    // The headliner is outside the fold in both states.
    expect(container.querySelector(".hl-title")).toHaveTextContent("Over");
  });

  it("rows down a pinned card too: one grammar, no exceptions in the stream", () => {
    // The pinned-card exemption is repealed in the stream (Dave 2026-08-26,
    // Option 1 picked with the tradeoff stated). A producer may still ask
    // for the card form; the stream rows it down, and tap-to-expand is
    // where the full card lives now.
    const { container } = render(
      <TodayPage {...base} offersQuiet notices={[
        <NoticeCard key="g" form="card" weight={RESUME} icon={null}
          title="Run three times a week" sub="Nothing today moves it"
          action={{ label: "Pick One", onClick: () => {} }} />,
      ]} />,
    );
    const stream = container.querySelector(".heads-up-stream")!;
    expect(stream.querySelectorAll(".notice-card-row").length).toBe(1);
    // nothing in the stream kept the card form (the box only returns on tap)
    expect(stream.querySelectorAll(".notice-card:not(.notice-card-row)").length).toBe(0);
    // the rows ride inside ONE grouped card, the page's own material
    // (Dave 2026-08-26: bare rows "don't look like the rest of the home page")
    expect(stream.classList.contains("stream-grouped")).toBe(true);
    const group = stream.querySelector(".card.stream-card")!;
    expect(group).toBeTruthy();
    expect(group.querySelectorAll(".notice-card-row").length).toBe(1); // rows live in the group
  });

  // FIXED 2026-08-26: this fixture WAS Dave's screenshot -- a FAILING notice
  // above, a WAITING notice below, the dealt task sorting in between them
  // because plain-weight DEALT sits between the two. "I don't want a task
  // wedged in between 2 arrows." The dealt task is now the stream's anchor:
  // FAILING outranks it, so the WHOLE block (FAILING AND WAITING, not just
  // the notice that outranks it) moves above, and the task trails both.
  // C-24 (Astra, 2026-09-12): the wedge this was written for cannot happen
  // now, because the dealt task is not in the stream: it leads the band and
  // the notices rank among themselves under it. The ordering it pinned still
  // holds for the notices, and the headliner leads both.
  it("the notices rank among themselves, under the headliner", () => {
    const notice = (title: string, weight: number) => (
      <NoticeCard key={title} weight={weight} icon={null} title={title} action={{ label: "Do It", onClick: () => {} }} />
    );
    const { container } = render(
      <TodayPage {...base} offersQuiet upNext={[tk("over", "2026-05-18")]} upNextReason="Waiting 2 days"
        onUpNext={() => {}} notices={[notice("Money Waits", WAITING), notice("Day Is Sliding", FAILING)]} />,
    );
    const stream = container.querySelector(".heads-up-stream")!;
    const texts = stream.textContent!;
    // FAILING first, then WAITING. The headliner leads the card above both.
    expect(texts.indexOf("Day Is Sliding")).toBeLessThan(texts.indexOf("Money Waits"));
    expect(texts.indexOf("over")).toBeLessThan(texts.indexOf("Day Is Sliding"));
  });

  it("shows today's birthdays in The Briefing, below Needs You, and nothing on ordinary days", () => {
    const { container, rerender } = render(
      <TodayPage {...base} birthdays={[{ id: "p1", name: "Mike Torres" }]} upNext={[tk("due", "2026-05-20")]} onUpNext={() => {}} />,
    );
    expect(screen.getByText("Birthday")).toBeInTheDocument();
    expect(screen.getByText("Mike Torres")).toBeInTheDocument();
    expect(screen.getByText("Turns a Year Older Today")).toBeInTheDocument();
    // SPEC MOVED (Library phase 2, 2026-08-18): section heads are the bold
    // sh2 form; the birthday avatar keeps people-pink (never red).
    expect(container.querySelector(".av.cat-bg-pink")).toBeTruthy();
    // THE STACK (Dave 2026-12-18): Needs You on top, then The Briefing, which holds the day and the birthdays, then While You Were Away.
    const heads = [...container.querySelectorAll(".sh2 .t")].map((e) => e.textContent);
    expect(heads.indexOf("Needs You")).toBeLessThan(heads.indexOf("The Briefing"));
    expect(heads.indexOf("The Briefing")).toBeLessThan(heads.indexOf("Birthday"));
    expect(heads.indexOf("Birthday")).toBeLessThan(heads.indexOf("While You Were Away"));
    // absent = the normal state, and the plural title only with 2+
    rerender(<TodayPage {...base} birthdays={[]} />);
    expect(screen.queryByText("Birthday")).toBeNull();
    rerender(<TodayPage {...base} birthdays={[{ id: "a", name: "A" }, { id: "b", name: "B" }]} />);
    expect(screen.getByText("Birthdays")).toBeInTheDocument();
  });

  // UP-CORE-03 (2026-09-05): the birthday row stated the fact and offered
  // nothing. Both pills open a surface that needs a number, so both are
  // hidden without one.
  it("offers Text and Call on a birthday row as gestures, and neither without a number", () => {
    // NO PILLS ON THE ROW (Dave 2026-10-05, locked): Text is the swipe's first verb and, because the birthday is
    // today, also the one quiet word on the row; Call is the swipe's second.
    const onText = vi.fn();
    const onCall = vi.fn();
    const { rerender, container } = render(
      <TodayPage {...base} birthdays={[{ id: "p1", name: "Marco Diaz", phone: "+15551234567" }]}
        onTextPerson={onText} onCallPerson={onCall} />,
    );
    expect(container.querySelector(".av.cat-bg-pink")!.closest(".row")!.querySelectorAll(".pill-act").length, "no capsule on the birthday row").toBe(0);
    // Scoped to the birthday row: the day's late task rides Needs You above it with its own quiet word (remodel stage 2).
    fireEvent.click(container.querySelector(".av.cat-bg-pink")!.closest(".row")!.querySelector(".row-ctx") as HTMLElement);
    expect(onText).toHaveBeenCalledWith("p1");
    onText.mockClear();
    // And the same verb is the first button in the swipe tray.
    fireEvent.click(screen.getAllByRole("button", { name: "Text" })[0]!);
    expect(onText).toHaveBeenCalledWith("p1");
    fireEvent.click(screen.getByRole("button", { name: "Call" }));
    expect(onCall).toHaveBeenCalledWith("p1");
    rerender(
      <TodayPage {...base} birthdays={[{ id: "p2", name: "Ada Lovelace" }]}
        onTextPerson={onText} onCallPerson={onCall} />,
    );
    expect(screen.queryByText("Text")).toBeNull();
    expect(screen.queryByText("Call")).toBeNull();
  });

  it("a birthday row with two verbs and no person to open taps into a sheet holding both", () => {
    const onText = vi.fn();
    render(
      <TodayPage {...base} birthdays={[{ id: "p1", name: "marco diaz", phone: "+15551234567" }]}
        onTextPerson={onText} onCallPerson={() => {}} />,
    );
    // Title Case, whatever the contact was typed as.
    fireEvent.click(screen.getByText("Marco Diaz"));
    const sheet = document.querySelector(".action-sheet")!;
    expect(sheet.textContent).toContain("Text");
    expect(sheet.textContent).toContain("Call");
    fireEvent.click(within(sheet as HTMLElement).getByText("Text"));
    expect(onText).toHaveBeenCalledWith("p1");
  });

  it("shows the Focus button paired with Plan My Day (daytime only)", () => {
    render(<TodayPage {...base} upNext={[tk("due", "2026-05-20")]} onUpNext={() => {}} onPlanDay={() => {}} />);
    expect(screen.getByText("Focus")).toBeInTheDocument();
    expect(screen.getByText("Plan My Day")).toBeInTheDocument();
  });

  it("evening keeps the Still Open recap instead of Up Next, no Focus", () => {
    render(
      <TodayPage
        {...base}
        evening={{ doneDue: 2, dueTotal: 3, eventsLeft: 0, openCount: 1, thingsDone: 2 }}
        upNext={[tk("due", "2026-05-20")]}
        onUpNext={() => {}}
        onPlanDay={() => {}}
      />,
    );
    expect(screen.queryByText("Up Next")).toBeNull();
    // No dealt card at night, so the stream never wears the daytime name.
    expect(screen.queryByText("Your Move")).toBeNull();
    expect(screen.queryByText("Focus")).toBeNull();
    expect(screen.getByText("Still Open")).toBeInTheDocument();
  });

  it("evening folds a long Still Open list to five rows and a receipt", () => {
    // Dave's screenshot (2026-08-26): fifteen bare rows at 10:35 PM. The
    // recap shows the top five; the rest is a count that opens Tasks.
    const many = Array.from({ length: 8 }, (_, i) => tk("t" + i, "2026-05-20"));
    const { container } = render(
      <TodayPage {...base}
        evening={{ doneDue: 2, dueTotal: 3, eventsLeft: 0, openCount: 8, thingsDone: 2 }}
        tasks={many} onUpNext={() => {}} />,
    );
    expect(container.querySelectorAll(".task-row").length).toBe(5);
    expect(screen.getByText("3 More Still Open")).toBeInTheDocument();
  });

  // TODAY-F-16 (2026-09-05): the receipt counts overdue rows, so it cannot
  // land on a filter that hides them.
  it("both doors out of Still Open open the list the section is actually showing", () => {
    const many = Array.from({ length: 8 }, (_, i) => tk("t" + i, "2026-05-20"));
    const doors: string[] = [];
    render(
      <TodayPage {...base}
        evening={{ doneDue: 2, dueTotal: 3, eventsLeft: 0, openCount: 8, thingsDone: 2 }}
        tasks={many} onUpNext={() => {}}
        onSeeAllTasks={() => doors.push("due-only")}
        onSeeAllOpen={() => doors.push("open")} />,
    );
    fireEvent.click(screen.getByText("3 More Still Open"));
    expect(doors).toEqual(["open"]);
  });

  it("the head See All opens the open list too, when nothing is folded", () => {
    const doors: string[] = [];
    render(
      <TodayPage {...base}
        evening={{ doneDue: 1, dueTotal: 2, eventsLeft: 0, openCount: 2, thingsDone: 1 }}
        onUpNext={() => {}}
        onSeeAllTasks={() => doors.push("due-only")}
        onSeeAllOpen={() => doors.push("open")} />,
    );
    fireEvent.click(screen.getByText("See All"));
    expect(doors).toEqual(["open"]);
  });

  it("renders Your Day and Tomorrow sections", () => {
    render(<TodayPage {...base} />);
    expect(screen.getByText("Your Day")).toBeInTheDocument();
    expect(screen.getByText("Tomorrow")).toBeInTheDocument();
  });

  it("hides Today's Tasks and Tomorrow when there is no data", () => {
    render(<TodayPage {...base} tasks={[]} tomorrowEvents={[]} />);
    expect(screen.queryByText("Today\u2019s Tasks")).toBeNull();
    expect(screen.queryByText("Tomorrow")).toBeNull();
  });

  it("a tap on tomorrow's event opens it, same as any other event row (Dave 2026-09-04: \"can't click on the call... to edit it\")", () => {
    const opened: string[] = [];
    render(<TodayPage {...base} onOpenEvent={(id) => opened.push(id)} />);
    fireEvent.click(screen.getByText("T1"));
    expect(opened).toEqual(["t1"]);
  });

  it("tomorrow's row is not a tap target when there is nothing to open it into", () => {
    render(<TodayPage {...base} />);
    expect(screen.getByText("T1").closest(".sched-row")).not.toHaveAttribute("role", "button");
  });

  // SPEC MOVED (§AK, 2026-09-22): "No category" was a line announcing an
  // absence. A row with nothing to say shows nothing: no second line, and
  // no dot left hanging either (Dave 2026-09-04).
  it("an event with no area shows no area line at all, neither a placeholder nor a hanging dot", () => {
    // An event added from an email invite lands with category "" (ScheduleService.createEvent's default).
    const orphan: EventItem = { id: "t2", data: { title: "Phone call", date: "2026-05-21", start: "10:00", category: "" } };
    render(<TodayPage {...base} tomorrowEvents={[orphan]} />);
    const row = screen.getByText("Phone Call").closest(".sched-row")!;
    expect(row.querySelector(".sched-cat")).toBeNull();
    expect(row).not.toHaveTextContent("No category");
    // and a real area still reads as itself
    render(<TodayPage {...base} tomorrowEvents={[ev("t3", "09:00", "money")]} />);
    expect(screen.getByText("T3").closest(".sched-row")!.querySelector(".sched-cat")).toHaveTextContent("Money");
  });
});

describe("a workout in progress", () => {
  // Dave 2026-09-19: "I want the Home Screen to render something whenever
  // the user starts a workout ... a resume button up top". The session is
  // handed in as its own slot and leads the Your Move card, above the dealt
  // task, whatever the stream ranks.
  it("leads the Your Move card above the dealt task, and is never folded", () => {
    const live = <NoticeCard key="live-gym" icon={<span />} tone="cat-fg-orange" title="Back to Push Day 1" sub="46 Min Left" action={{ label: "Resume", onClick: () => {} }} />;
    const notices = [
      <NoticeCard key="a" weight={FAILING} icon={<span />} tone="cat-fg-red" title="Sliding A" action={{ label: "Fix", onClick: () => {} }} />,
      <NoticeCard key="b" weight={WAITING} icon={<span />} tone="cat-fg-yellow" title="Waiting B" action={{ label: "Open", onClick: () => {} }} />,
      <NoticeCard key="c" weight={NEW} icon={<span />} tone="cat-fg-teal" title="New C" action={{ label: "Open", onClick: () => {} }} />,
      <NoticeCard key="d" weight={RESUME} icon={<span />} tone="cat-fg-blue" title="Resume D" action={{ label: "Open", onClick: () => {} }} />,
    ];
    const { container } = render(
      <TodayPage {...base} liveGym={live} notices={notices} upNext={[tk("over", "2026-05-18")]} upNextReason="Waiting 2 days" onUpNext={() => {}} />,
    );
    const card = container.querySelector(".stream-card")!;
    const names = [...card.querySelectorAll(".conn-name")].map((n) => n.textContent);
    expect(names[0]).toBe("Back to Push Day 1");
    expect(screen.getByText("Resume")).toBeInTheDocument();
    // Four notices fold to three; the session is not one of them and stays.
    expect(screen.getByText("See All")).toBeInTheDocument();
    expect(screen.queryByText("Resume D")).toBeNull();
    expect(screen.getByText("Back to Push Day 1")).toBeInTheDocument();
  });
});

// NO NAME IS NOT "JV" (2026-10-05, Dave "he opens the app and finds nothing"). The flow fell back to the letters "JV" for an
// account with no name, while Account says so honestly with a neutral disc. The bar now draws that same disc, and initials
// only when the profile has a name.
describe("TodayPage avatar: honest when there is no name", () => {
  it("draws Account's neutral glyph disc, and no letters, when no initials are passed", () => {
    const { container } = render(<TodayPage {...base} avatar="" />);
    const disc = container.querySelector(".today-av .av")!;
    expect(disc).toHaveClass("av-empty");
    expect(disc).not.toHaveClass("av-accent");
    expect(disc.querySelector("svg.ic")).not.toBeNull();
    expect(disc.textContent).toBe("");
  });

  it("draws the initials on the brand disc once a name exists", () => {
    const { container } = render(<TodayPage {...base} avatar="DF" />);
    const disc = container.querySelector(".today-av .av")!;
    expect(disc).toHaveClass("av-accent");
    expect(disc).not.toHaveClass("av-empty");
    expect(disc).toHaveTextContent("DF");
    expect(disc.querySelector("svg")).toBeNull();
  });

  it("never invents the letters JV", () => {
    const { container } = render(<TodayPage {...base} />);
    expect(container.querySelector(".today-av")!.textContent).not.toContain("JV");
  });
});

// THE TASK ROWS ON TODAY (Dave 2026-10-09, the pass-off, items 14 and 16), the evening's Still Open list: the area is the unified chip with the project
// right next to it, and the checklist count sits on the title line beside the name, not in the trailing slot.
describe("Today's task rows", () => {
  it("chip and project on the second line, the count on the title line", () => {
    const t: TaskItem = { id: "pack", data: { text: "Pack the Van", category: "orgB", done: false, due: "2026-05-20",
      steps: [{ text: "Chairs", done: true }, { text: "Cooler", done: false }] } as TaskItem["data"] };
    const { container } = render(
      <TodayPage {...base} evening={{ doneDue: 1, dueTotal: 3, eventsLeft: 0, openCount: 3, thingsDone: 2 }} tasks={[...base.tasks, t]} parentOf={() => ({ kind: "project", name: "Beach Weekend", tone: "cat-fg-sky", pct: 50, cat: "orgB" })} />,
    );
    const row = [...container.querySelectorAll(".task-row")].find((r) => r.textContent?.includes("Pack the Van"))!;
    const line1 = row.querySelector(".task-title > .task-line1")!;
    expect([...line1.children].map((c) => c.className)).toEqual(["task-name", "tr-steps"]);
    expect(line1.querySelector(".tr-steps")).toHaveTextContent("1 of 2");
    expect(row.querySelector(":scope > .tr-steps"), "not in the trailing slot").toBeNull();
    const chipLine = row.querySelector(".r-k > .r-parent")!;
    expect(chipLine.querySelector(".cat-chip")).toHaveTextContent("Ridgeley");
    expect(chipLine.querySelector(".r-goal-t")).toHaveTextContent("Beach Weekend");
  });
});

// The heads-up rows for tomorrow's weeklies are task rows too (Dave 2026-10-09, item 14): the area is the same chip, and a
// row with no named area shows no chip at all.
describe("Tomorrow's task rows", () => {
  it("chip the area, and a row with no area shows none", () => {
    const weekly: TaskItem = { id: "w", data: { text: "Water the Plants", category: "family", done: false, due: "2026-05-21", recurrence: "weekly" } };
    const loose: TaskItem = { id: "l", data: { text: "Take Out Bins", category: "", done: false, due: "2026-05-21", recurrence: "weekly" } };
    const { container } = render(<TodayPage {...base} tomorrowTasks={[weekly, loose]} />);
    const rows = [...container.querySelectorAll(".sched-row-bare")];
    const w = rows.find((r) => r.textContent?.includes("Water the Plants"))!;
    expect(w.querySelector(".sched-cat .cat-chip:has(> .cat-chip-dot.cat-bg-pink)")).toHaveTextContent("Family");
    expect(w.querySelector(".cat-dot"), "the dot is gone").toBeNull();
    const l = rows.find((r) => r.textContent?.includes("Take Out Bins"))!;
    expect(l.querySelector(".sched-cat, .cat-chip")).toBeNull();
  });
});
