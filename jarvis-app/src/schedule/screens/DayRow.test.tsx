// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import DayRow from "./DayRow";
import { RowChipWordsContext } from "./rowChip";
import type { EventItem } from "../types";

// The swipe actions on this row had NO test coverage at all before 2026-08-07,
// which is part of how they stayed touch-only and invisible for so long.
//
// 2026-08-19 (Dave: "locked in stuff should be moveable with no issue"):
// repeating events used to be excluded from the actions entirely. They are
// not any more, and these tests pin that, plus the shift controls that
// finally let an event move EARLIER.

const ev = (over: Partial<EventItem["data"]> = {}): EventItem => ({
  id: "e1",
  data: { title: "Client Call", start: "10:00", end: "11:00", date: "2026-05-26", category: "c1", ...over },
} as EventItem);

const render1 = (over: Partial<EventItem["data"]> = {}, props: Record<string, unknown> = {}) => {
  const onShift = vi.fn();
  const onMoveTo = vi.fn();
  const onSkipToday = vi.fn();
  const onPushTomorrow = vi.fn();
  const onOpen = vi.fn();
  const onDelete = vi.fn();
  render(
    <DayRow e={ev(over)} conflict={false} isNext={false} isPast={false} now={null}
      onOpen={onOpen} onShift={onShift} onMoveTo={onMoveTo} onSkipToday={onSkipToday}
      onPushTomorrow={onPushTomorrow} onDelete={onDelete} {...props} />,
  );
  return { onShift, onMoveTo, onSkipToday, onPushTomorrow, onOpen, onDelete };
};

describe("DayRow quick actions", () => {
  // NO PERMANENT AFFORDANCE (Dave 2026-10-05, locked: "never a permanent visual affordance (no grip dots, no always-visible
  // hints); the peek and the tip teach it, then the UI stays clean"). The chevron that used to announce the swipe on every row
  // is gone. The actions are still reachable with no touchscreen, by the long press or the context menu, which is the same
  // RowActionSheet every other list opens.
  it("draws no chevron or grip on the row, and the rail does not announce itself", () => {
    const { container } = render(
      <DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} onShift={() => {}} onPushTomorrow={() => {}} onDelete={() => {}} />,
    );
    expect(container.querySelector(".sched-grip")).toBeNull();
    expect(screen.queryByLabelText("Quick actions")).toBeNull();
    expect(container.querySelectorAll(".pill-act, .row-act, .btn-sm").length).toBe(0);
    expect(container.querySelector(".sched-actions")).toHaveAttribute("aria-hidden", "true");
  });

  it("opens every action as a menu on the context menu or a hold, with no touch event", () => {
    const { onShift } = render1();
    fireEvent.contextMenu(screen.getByRole("button", { name: /Client Call/ }));
    expect(screen.getByRole("button", { name: "Move to Tomorrow" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+15 Min" }));
    expect(onShift).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onShift).toHaveBeenCalledWith(15);
  });

  it("the swipe's rail still fires a forward shift", () => {
    const { onShift } = render1();
    fireEvent.click(screen.getByText("+15m"));
    expect(onShift).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onShift).toHaveBeenCalledWith(15);
  });

  // -15m AND +1h LEFT THE RAIL (2026-09-20), and this test is the record of
  // why, because it used to assert the opposite.
  //
  // It read "can move an event EARLIER, which nothing in the app could do
  // before" and it passed for two years while -15m was, on a real screen,
  // unreachable. .sched-act is a fixed 88px and .sched-strip clips, so four
  // buttons is 352px of rail behind a revealW of 232: -15m was painted
  // entirely outside the reveal, and the grip opens that same reveal, so
  // neither door reached it. jsdom has no layout, so clicking it here worked
  // and said nothing about the phone. Dave's screenshot of 2026-09-20 is the
  // picture: a clipped "15m", "+1h", "Tomorrow", and no first button.
  //
  // The rail is counted now and capped at three (schedRail.ts), and Delete
  // takes one of them. What is gone is one-TAP -15m and +1h; what is not gone
  // is moving an event earlier or an hour later, which the time button's
  // picker has always done and still does.
  it("no longer carries the nudges that never fitted", () => {
    render1();
    expect(screen.queryByText("−15m")).not.toBeInTheDocument();
    expect(screen.queryByText("+1h")).not.toBeInTheDocument();
  });

  it("deletes from the rail, which is the point of the change", () => {
    const { onDelete } = render1();
    fireEvent.click(screen.getByText("Delete"));
    expect(onDelete).toHaveBeenCalled();
  });

  // AMENDED 2026-10-01 (schedule audit, item 4): the picker is the Change Time
  // sheet and commits on Move, not on the first change of the clock input.
  it("keeps the time picker, which is where earlier still lives", () => {
    const { onMoveTo } = render1();
    fireEvent.click(screen.getByLabelText(/Change time or length/));
    fireEvent.change(screen.getByLabelText("New time"), { target: { value: "09:45" } });
    expect(onMoveTo, "a draft: nothing is written until Move").not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Move"));
    expect(onMoveTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onMoveTo).toHaveBeenCalledWith("09:45");
  });

  it("reaches Tomorrow the same way", () => {
    const { onPushTomorrow } = render1();
    fireEvent.click(screen.getByText("Tomorrow"));
    expect(onPushTomorrow).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onPushTomorrow).toHaveBeenCalled();
  });

  it("a context menu opens the menu and not the editor, and closing it closes the rail", () => {
    const { onOpen } = render1();
    fireEvent.contextMenu(screen.getByRole("button", { name: /Client Call/ }));
    expect(onOpen).not.toHaveBeenCalled(); // the row's own tap must not fire
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("LAW: a repeating event is movable, and offers Skip Today instead of Tomorrow", () => {
    const { onShift, onSkipToday } = render1({ recurrence: "weekly" });
    fireEvent.click(screen.getByText("+15m"));
    expect(onShift).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onShift).toHaveBeenCalledWith(15);
    // Tomorrow would move the whole series' anchor; skipping one day cannot.
    expect(screen.queryByText("Tomorrow")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Skip Today"));
    expect(onSkipToday).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onSkipToday).toHaveBeenCalled();
  });

  it("stays out of the way on past events", () => {
    render(<DayRow e={ev()} conflict={false} isNext={false} isPast now={null} onOpen={() => {}} onShift={() => {}} onPushTomorrow={() => {}} />);
    expect(screen.queryByText("+15m")).not.toBeInTheDocument();
    fireEvent.contextMenu(screen.getByRole("button", { name: /Client Call/ }));
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("is absent when the row has no actions to offer", () => {
    render(<DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} />);
    expect(screen.queryByText("+15m")).not.toBeInTheDocument();
    fireEvent.contextMenu(screen.getByRole("button", { name: /Client Call/ }));
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("still opens the editor on a normal row tap", () => {
    const { onOpen } = render1();
    fireEvent.click(screen.getByText("Client Call"));
    expect(onOpen).toHaveBeenCalled();
  });

  it("tapping the TIME changes just the time, without opening the editor", () => {
    const { onMoveTo, onOpen } = render1();
    fireEvent.click(screen.getByLabelText("Change time or length, currently 10:00 AM"));
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("New time"), { target: { value: "14:30" } });
    fireEvent.click(screen.getByText("Move"));
    expect(onMoveTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onMoveTo).toHaveBeenCalledWith("14:30");
  });
});

// B3/B5 (2026-08-23): the row could change WHEN an event is from two separate
// controls and could not change how LONG it is from any of them.
describe("DayRow resize", () => {
  const withEnd = (props: Record<string, unknown> = {}, over: Partial<EventItem["data"]> = {}) => {
    const onSetEnd = vi.fn();
    const onOpen = vi.fn();
    render(
      <DayRow e={ev(over)} conflict={false} isNext={false} isPast={false} now={null}
        onOpen={onOpen} onSetEnd={onSetEnd} {...props} />,
    );
    return { onSetEnd, onOpen };
  };

  // AMENDED 2026-09-02 (A Cleaner Top, picked "In the one grey meta line"):
  // the length is the SPAN now, not the end time. "Until 11:00 AM" made
  // every row do arithmetic to answer "how long is this"; "1h" answers it.
  it("turns the length into a control instead of leaving it as text, and states the span", () => {
    withEnd();
    const btn = screen.getByLabelText("Change length, currently 60 minutes");
    expect(btn.tagName).toBe("BUTTON");
    expect(btn).toHaveTextContent("1h");
    expect(btn).not.toHaveTextContent("Until");
  });

  it("stays plain text when the row has no way to resize", () => {
    render(<DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} />);
    expect(screen.queryByLabelText(/Change length/)).toBeNull();
    expect(screen.getByText("1h")).toBeInTheDocument();
  });

  // THE RED CAPSULE IS GONE (A Cleaner Top): a block with no end wore a
  // "Set Length" accent capsule on nearly every row of the day. A blank
  // field is not a verb, and red is a verb here. The row says nothing, and
  // the length is set from the time popover, which now carries both halves.
  it("says nothing about a length the block does not have", () => {
    withEnd({}, { end: undefined });
    expect(screen.queryByText("Set Length")).toBeNull();
    expect(screen.queryByLabelText(/Change length/)).toBeNull();
  });

  it("the time sheet sets the length as well as the time", () => {
    const onMoveTo = vi.fn();
    const { onSetEnd } = withEnd({ onMoveTo }, { end: undefined });
    fireEvent.click(screen.getByLabelText("Change time or length, currently 10:00 AM"));
    expect(screen.getByText("How Long")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Client Call: 45 minutes"));
    fireEvent.click(screen.getByText("Move"));
    expect(onSetEnd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onSetEnd).toHaveBeenCalledWith("10:45");
    expect(onMoveTo).not.toHaveBeenCalled();
  });

  // The place is a fact on the same grey line, not an accent link on one of
  // its own: two reds per row for a blank field and an address was the
  // whole complaint.
  it("the place joins the meta line, quiet", () => {
    const { container } = render(<DayRow e={ev({ location: "Ridgeline Fields" })} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} />);
    const loc = container.querySelector(".sched-cat .sched-loc");
    expect(loc).toHaveTextContent("Ridgeline Fields");
    expect(container.querySelector(".sched-body > .sched-loc")).toBeNull();
  });

  it("sends back an END time, not a duration, and does not open the editor", () => {
    const { onSetEnd, onOpen } = withEnd();
    fireEvent.click(screen.getByLabelText("Change length, currently 60 minutes"));
    fireEvent.click(screen.getByLabelText("Client Call: 90 minutes"));
    expect(onSetEnd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onSetEnd).toHaveBeenCalledWith("11:30");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("marks the length the event already has, so the popover says where you are", () => {
    withEnd();
    fireEvent.click(screen.getByLabelText("Change length, currently 60 minutes"));
    expect(screen.getByLabelText("Client Call: 60 minutes").className).toContain("chip-on");
    expect(screen.getByLabelText("Client Call: 90 minutes").className).not.toContain("chip-on");
  });

  // The one that would sort an event to the top of the morning.
  it("clamps a block stretched past midnight instead of wrapping it", () => {
    const { onSetEnd } = withEnd({}, { start: "23:00", end: "23:30" });
    fireEvent.click(screen.getByLabelText(/Change length/));
    fireEvent.click(screen.getByLabelText("Client Call: 120 minutes"));
    expect(onSetEnd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onSetEnd).toHaveBeenCalledWith("23:59");
  });
});

// S6-Q36 (2026-09-04): "the first move is thrown away, never stored." The
// event row is one of the two places it gets to render again, resolved by
// the caller (schedule/attachments.ts's firstMoveOf) and handed in as a
// plain prop, same shape as attach.
describe("DayRow: the first move (S6-Q36)", () => {
  it("joins the one grey meta line when the caller resolves one", () => {
    const { container } = render(
      <DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} firstMove="Open the invoice template" />,
    );
    const move = container.querySelector(".sched-cat .sched-firstmove");
    expect(move).toHaveTextContent("Open the invoice template");
  });

  it("renders nothing when the caller resolves none", () => {
    const { container } = render(
      <DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} />,
    );
    expect(container.querySelector(".sched-firstmove")).toBeNull();
  });
});

// SCHEDULE AUDIT 2026-10-01, item 4 ("moving items is inflexible"). This block
// was BROWSER-F-17 (2026-09-05): the time editor was a popover hung under the
// row, anchored with top/bottom maths so it would not cover the row it edits.
// The popover is gone; the same tap opens the Change Time sheet, which is
// portalled to the body, so no list clip or swipe transform can hide it, and
// which holds a draft until Move. jsdom has no layout, so where it paints
// belongs to the browser walk; what is held here is what it offers and when
// it writes.
describe("the Change Time sheet (schedule audit 2026-10-01)", () => {
  const open = (props: Record<string, unknown> = {}, over: Partial<EventItem["data"]> = {}) => {
    const onMoveTo = vi.fn();
    const onSetEnd = vi.fn();
    const onOpen = vi.fn();
    const { container } = render(
      <DayRow e={ev(over)} conflict={false} isNext={false} isPast={false} now={null}
        onOpen={onOpen} onMoveTo={onMoveTo} onSetEnd={onSetEnd} {...props} />,
    );
    fireEvent.click(container.querySelector(".sched-time-btn")!);
    return { onMoveTo, onSetEnd, onOpen };
  };

  it("opens as a sheet on the body, not a popover inside the list", () => {
    open();
    const sheet = document.body.querySelector(".form-sheet")!;
    expect(sheet, "a sheet").toBeInTheDocument();
    expect(sheet.closest(".sched-swipe-wrap"), "outside the row's clip").toBeNull();
    expect(document.querySelector(".time-pop")).toBeNull();
  });

  it("carries both halves of the block: the start with its nudge chips, and the length", () => {
    open();
    expect(screen.getByLabelText("New time")).toBeInTheDocument();
    for (const l of ["\u221230m", "\u221215m", "+15m", "+30m"]) expect(screen.getByText(l)).toBeInTheDocument();
    expect(screen.getByLabelText("Client Call: 30 minutes")).toBeInTheDocument();
  });

  it("a nudge chip moves the draft and Move commits it once", () => {
    const { onMoveTo } = open();
    fireEvent.click(screen.getByText("+30m"));
    fireEvent.click(screen.getByText("\u221215m"));
    expect(onMoveTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Move"));
    expect(onMoveTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onMoveTo).toHaveBeenCalledTimes(1);
    expect(onMoveTo).toHaveBeenCalledWith("10:15");
  });

  it("a new start and a new length are ONE commit, so one Undo", () => {
    const { onMoveTo, onSetEnd } = open();
    fireEvent.click(screen.getByText("+30m"));
    fireEvent.click(screen.getByLabelText("Client Call: 120 minutes"));
    fireEvent.click(screen.getByText("Move"));
    expect(onMoveTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onMoveTo).toHaveBeenCalledTimes(1);
    expect(onMoveTo).toHaveBeenCalledWith("10:30", "12:30");
    expect(onSetEnd).not.toHaveBeenCalled();
  });

  it("a length change alone resizes the event the way the length chips do", () => {
    const { onMoveTo, onSetEnd } = open();
    fireEvent.click(screen.getByLabelText("Client Call: 45 minutes"));
    fireEvent.click(screen.getByText("Move"));
    expect(onSetEnd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onSetEnd).toHaveBeenCalledWith("10:45");
    expect(onMoveTo).not.toHaveBeenCalled();
  });

  it("Cancel writes nothing, and Move with no change writes nothing", () => {
    const { onMoveTo, onSetEnd } = open();
    fireEvent.click(screen.getByText("+15m"));
    fireEvent.click(screen.getByText("Cancel"));
    expect(document.querySelector(".form-sheet")).toBeNull();
    fireEvent.click(document.querySelector(".sched-time-btn")!);
    fireEvent.click(screen.getByText("Move"));
    expect(onMoveTo).not.toHaveBeenCalled();
    expect(onSetEnd).not.toHaveBeenCalled();
  });

  it("a nudge refuses at the edge of the day instead of clamping", () => {
    const { onMoveTo } = open({}, { start: "23:30", end: "23:50" });
    const later = screen.getByLabelText("Later by 30 minutes");
    expect(later).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(later);
    fireEvent.click(screen.getByText("Move"));
    expect(onMoveTo).not.toHaveBeenCalled();
  });

  it("an event with no end can be given a length from the same sheet", () => {
    const { onMoveTo, onSetEnd } = open({}, { end: undefined });
    fireEvent.click(screen.getByLabelText("Client Call: 60 minutes"));
    fireEvent.click(screen.getByText("Move"));
    expect(onSetEnd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Confirm"));
    expect(onSetEnd).toHaveBeenCalledWith("11:00");
    expect(onMoveTo).not.toHaveBeenCalled();
  });

  it("opening it does not open the editor", () => {
    const { onOpen } = open();
    expect(onOpen).not.toHaveBeenCalled();
  });
});

// UP-CORE-05 (2026-09-05): an event that the app created, or that re-flow
// moved today, says so on its own row. Auto-created events have carried a
// source since item 8 and no row ever rendered it.
describe("provenance on an event row", () => {
  it("renders the source line, and a move made today outranks it", () => {
    const madeAt = Date.now();
    const { rerender } = render(
      <DayRow e={ev({ source: { type: "paste", ts: madeAt } })} conflict={false} isNext={false} isPast={false} now={null} />,
    );
    expect(screen.getByText(/From Smart Paste/)).toBeInTheDocument();
    rerender(
      <DayRow e={ev({ source: { type: "paste", ts: madeAt }, moved: { type: "reflow", ts: madeAt } })} conflict={false} isNext={false} isPast={false} now={null} />,
    );
    expect(screen.getByText(/Moved by re-flow/)).toBeInTheDocument();
    expect(screen.queryByText(/From Smart Paste/)).toBeNull();
  });

  it("says nothing for an event a person made", () => {
    render(<DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} />);
    expect(document.querySelector(".prov-line")).toBeNull();
  });

  it("opens the source when the flow has a route to it", () => {
    const onOpen = vi.fn();
    render(
      <DayRow
        e={ev({ source: { type: "note", ref: "n1", ts: Date.now() } })}
        conflict={false} isNext={false} isPast={false} now={null}
        openSourceFor={() => onOpen}
      />,
    );
    fireEvent.click(screen.getByText(/From a note/));
    expect(onOpen).toHaveBeenCalled();
  });
});

// UP-CORE-08 (2026-09-05): the meeting's own page, one tap from its row.
// ROUND 3 (2026-10-05, no permanent affordance): the glyph is drawn only when a note exists; writing the first one is a line in the
// long-press menu, so a row with no note shows nothing and keeps the title's full width.
describe("the notes glyph on an event row", () => {
  it("is not drawn on a row with no note, and Add Notes is a line in the row menu", () => {
    const onNotes = vi.fn();
    const { container } = render(
      <DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} onNotes={onNotes} />,
    );
    expect(screen.queryByLabelText("Add Notes")).toBeNull();
    expect(container.querySelector(".sched-notes"), "no hollow glyph on every row").toBeNull();
    fireEvent.contextMenu(screen.getByRole("button", { name: /Client Call/ }));
    fireEvent.click(screen.getByRole("button", { name: "Add Notes" }));
    expect(onNotes).toHaveBeenCalled();
  });

  it("is drawn, toned, and opens the note when one exists", () => {
    const onNotes = vi.fn();
    render(<DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} onNotes={onNotes} hasNote />);
    const glyph = screen.getByLabelText("Open Notes");
    expect(glyph).toHaveClass("on");
    fireEvent.click(glyph);
    expect(onNotes).toHaveBeenCalled();
  });

  it("is absent when the flow has no route to notes", () => {
    render(<DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} />);
    expect(screen.queryByLabelText("Add Notes")).toBeNull();
    fireEvent.contextMenu(screen.getByRole("button", { name: /Client Call/ }));
    expect(screen.queryByRole("button", { name: "Add Notes" })).toBeNull();
  });
});

// UP-CORE-10 (2026-09-05): Join, where the link is.
describe("the Join link on an event row", () => {
  it("opens the meeting link, and is absent without one", () => {
    const { rerender } = render(
      <DayRow e={ev({ url: "https://zoom.us/j/1" })} conflict={false} isNext={false} isPast={false} now={null} />,
    );
    const join = screen.getByText("Join") as HTMLAnchorElement;
    expect(join.href).toBe("https://zoom.us/j/1");
    rerender(<DayRow e={ev()} conflict={false} isNext={false} isPast={false} now={null} />);
    expect(screen.queryByText("Join")).toBeNull();
  });
});

// ONE PHRASE, READ AS ONE (2026-10-17). The meridiem span sat flush against the
// digits with a CSS margin faking the gap, so the row's text read "8:32PM" when
// copied, read aloud or asserted on. A no-break space is in the markup now and
// the margin is gone, so what is drawn and what is read agree.
describe("the time on the row reads as one phrase", () => {
  it("digits, a no-break space, then the meridiem", () => {
    const { container } = render(<DayRow e={ev({ start: "20:32" })} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} />);
    expect(container.querySelector(".sched-time")!.textContent).toBe("8:32\u00a0PM");
  });
});

// THE WHOLE DAY SHOWS WHERE A ROW LIVES (Dave 2026-10-15, decisions card 1; "Unfreeze", 2026-10-18): on Home's day card (plain)
// the row's second line is the app's one category chip, first, with the project's name after it in grey, exactly as a task row
// draws it. No area marked, no chip and no second line. The Schedule page's rows (not plain) are untouched.
describe("DayRow plain: Schedule's event line, the area above the title", () => {
  const plainRow = (data: Partial<EventItem["data"]>, words: Record<string, string> = {}) =>
    render(
      <RowChipWordsContext.Provider value={{ event: (id) => words[id] ?? null, task: () => null }}>
        <DayRow plain e={ev(data)} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} />
      </RowChipWordsContext.Provider>,
    ).container;

  it("a marked area is its mark and its name above the title, with the project's name under it", () => {
    const c = plainRow({ category: "work", projectId: "p1" }, { e1: "Rebuild Calder App" });
    const body = c.querySelector(".sched-body")!;
    const line = body.querySelector(".r-k")!;
    expect(body.querySelector(".hg-edge-label")).toHaveTextContent("Work");
    expect(line.querySelector(".cat-chip"), "the area is said once").toBeNull();
    expect(line.querySelector(".r-goal-t")).toHaveTextContent("Rebuild Calder App");
    // The area, the title, the project, and nothing else in the row (no "Flexible until", no state, no length).
    expect([...body.children].map((n) => n.className.split(" ")[0])).toEqual(["hg-edge", "hg-edge-label", "sched-title", "r-k"]);
    expect(body.querySelector(".sched-cat")).toBeNull();
  });

  it("an area with no project draws nothing under the title", () => {
    const c = plainRow({ category: "work" });
    expect(c.querySelector(".hg-edge-label")).toHaveTextContent("Work");
    expect(c.querySelector(".r-k")).toBeNull();
  });

  it("no area marked: no name and no second line, even when a project is named, and the mark's room is kept", () => {
    const c = plainRow({ category: "" , projectId: "p1" }, { e1: "Rebuild Calder App" });
    expect(c.querySelector(".r-k")).toBeNull();
    expect(c.querySelector(".hg-edge-label")).toBeNull();
    expect(c.querySelector(".hg-edge")).toHaveClass("hg-edge-none");
  });

  it("the Schedule page's own row (not plain) draws no chip line", () => {
    const { container } = render(<DayRow e={ev({ category: "work" })} conflict={false} isNext={false} isPast={false} now={null} onOpen={() => {}} />);
    expect(container.querySelector(".sched-body > .r-k")).toBeNull();
  });
});
