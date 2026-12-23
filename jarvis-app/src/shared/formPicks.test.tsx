// @vitest-environment jsdom
// Dave, 22 December 2026, his picks for forms: M026/fine:28 to fine:30 (labels, optional, the reason beside the field), M034 (date chips),
// M028 (Done at the right), M048/fine:55 (a draft with its time), M055/fine:47 (the refreshing line), M024 (the row's menu button).
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import DateChips from "./DateChips";
import { chipDay } from "./dayChips";
import { FieldRow } from "./FormSheet";
import { DoneBar } from "./SheetBar";
import { RowMenus, RowMenuDoor } from "./RowMenuButton";
import { draftWord } from "./keptDraft";
import RefreshLine from "./RefreshLine";
import { refreshStarted } from "../data/refreshing";
import ProjectSheet from "../projects/ProjectSheet";
import CategorySheet from "../categories/screens/CategorySheet";
import PersonSheet from "../people/screens/PersonSheet";
import DecisionCaptureSheet from "../decisions/DecisionCaptureSheet";
import DayOffSheet from "../booking/DayOffSheet";
import ExerciseSheet from "../gym/ExerciseSheet";
import { addDays } from "../schedule/calendar";
import { todayISO } from "../tasks/grouping";

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); });

describe("M034: date chips", () => {
  it("the four days step from any day of the week", () => {
    const fri = "2026-12-25", sat = "2026-12-26", sun = "2026-12-27", mon = "2026-12-28";
    expect([chipDay("tomorrow", fri), chipDay("weekend", fri), chipDay("nextweek", fri)]).toEqual([sat, sat, mon]);
    expect(chipDay("weekend", sat)).toBe(sat);
    expect(chipDay("nextweek", sun)).toBe(mon);
    expect(chipDay("nextweek", mon)).toBe("2027-01-04");
  });
  it("a tap picks, the lit chip takes it off, and Pick a Date takes any day", () => {
    const onChange = vi.fn();
    const { rerender } = render(<DateChips value="" onChange={onChange} ariaLabel="Due" clearable />);
    fireEvent.click(screen.getByText("Tomorrow"));
    expect(onChange).toHaveBeenLastCalledWith(addDays(todayISO(), 1));
    rerender(<DateChips value={todayISO()} onChange={onChange} ariaLabel="Due" clearable />);
    fireEvent.click(screen.getByText("Today"));
    expect(onChange).toHaveBeenLastCalledWith("");
    fireEvent.change(document.querySelector("input[type=date]")!, { target: { value: addDays(todayISO(), 40) } });
    expect(onChange).toHaveBeenLastCalledWith(addDays(todayISO(), 40));
  });
});

describe("fine:29, fine:30, M028, M024", () => {
  it("an optional field says so and a refused one gives its reason beside it", () => {
    render(<FieldRow label="Email" ariaLabel="Email" value="x" onChange={() => {}} optional why="Add the part after the @" />);
    expect(screen.getByText("Optional")).toBeInTheDocument();
    expect(screen.getByText("Add the part after the @")).toBeInTheDocument();
  });
  it("Done sits after the title", () => {
    const onDone = vi.fn();
    const { container } = render(<DoneBar title="Plates" onDone={onDone} />);
    expect([...container.querySelector(".opt-bar")!.children].map((e) => e.textContent)).toEqual(["Plates", "Done"]);
    fireEvent.click(screen.getByText("Done"));
    expect(onDone).toHaveBeenCalled();
  });
  it("the row's menu button is drawn only on a page that says so, never on Today's day card", () => {
    const menu = { open: vi.fn(), onLongPress: () => {} };
    const { container } = render(<RowMenuDoor menu={menu} what="Golf" />);
    expect(container.querySelector("button")).toBeNull();
    cleanup();
    render(<RowMenus value><RowMenuDoor menu={menu} what="Golf" /></RowMenus>);
    fireEvent.click(screen.getByLabelText("More Actions for Golf"));
    expect(menu.open).toHaveBeenCalled();
  });
});

describe("M048 / fine:55: a new record's draft comes back with its time", () => {
  it("says the time, and the day when it was not today", () => {
    const now = new Date();
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14, 10).getTime();
    expect(draftWord(at, now)).toBe("Draft from 2:10 PM");
    expect(draftWord(at - 86_400_000, now)).toMatch(/^Draft from .+, 2:10 PM$/);
  });

  const sheets: [string, () => JSX.Element, () => HTMLElement, () => void][] = [];
  const none = () => {};
  const add = (n: string, el: (cancel: () => void) => JSX.Element, field: () => HTMLElement) => { let c = none; sheets.push([n, () => el(() => c()), field, () => { c = none; }]); };
  add("project", (c) => <ProjectSheet mode="new" categories={[]} goals={[]} onSave={none} onCancel={c} />, () => screen.getByLabelText(/^Project$|Title|Name/i));
  add("person", (c) => <PersonSheet mode="new" categories={[]} onSave={none} onCancel={c} />, () => screen.getAllByLabelText(/^Name$/i)[0]!);
  add("area", (c) => <CategorySheet mode="new" onSave={none} onCancel={c} />, () => screen.getAllByLabelText(/name/i)[0]!);
  add("decision", (c) => <DecisionCaptureSheet attachOptions={[]} onSave={none} onCancel={c} />, () => screen.getByLabelText("What you decided"));
  add("exercise", (c) => <ExerciseSheet mode="new" library={[]} history={[]} onSave={none} onCancel={c} />, () => screen.getByPlaceholderText("Exercise Name"));
  it.each(sheets)("%s: closed by a tap outside it is kept, reopened it is filled and dated, Cancel spends it", (_n, draw, field) => {
    render(draw());
    expect(document.querySelector(".draft-note")).toBeNull();
    fireEvent.change(field(), { target: { value: "Kept Words" } });
    cleanup();
    render(draw());
    expect(field()).toHaveValue("Kept Words");
    expect(document.querySelector(".draft-note")!.textContent).toMatch(/^Draft from \d{1,2}:\d{2} (AM|PM)$/);
    fireEvent.click(screen.getByText("Cancel"));
    cleanup();
    render(draw());
    expect(field()).toHaveValue("");
    expect(document.querySelector(".draft-note")).toBeNull();
  });

  it("a save that did not land keeps it; one that landed spends it", async () => {
    let lands = false;
    const draw = () => render(<ProjectSheet mode="new" categories={[]} goals={[]} onSave={async () => lands} onCancel={none} />);
    const field = () => screen.getByLabelText(/^Project$|Title|Name/i);
    draw();
    fireEvent.change(field(), { target: { value: "Deck" } });
    await act(async () => { fireEvent.click(screen.getByText("Save")); });
    cleanup(); draw();
    expect(field()).toHaveValue("Deck");
    lands = true;
    await act(async () => { fireEvent.click(screen.getByText("Save")); });
    cleanup(); draw();
    expect(field()).toHaveValue("");
  });

  it("a day off is kept through a failed save and spent when the page closes the sheet on a good one", () => {
    const day = addDays(todayISO(), 9);
    const draw = (error: string | null = null) => <DayOffSheet taken={[]} busy={false} error={error} onCancel={none} onAdd={none} />;
    const input = () => document.querySelector("input[type=date]") as HTMLInputElement;
    const tapSave = () => fireEvent.click(document.querySelector(".sheet-bar-save")!);
    const { rerender } = render(draw());
    fireEvent.change(input(), { target: { value: day } });
    tapSave();
    rerender(draw("Couldn't Save"));
    cleanup(); render(draw());
    expect(input().value).toBe(day);
    tapSave();
    cleanup(); render(draw());
    expect(input().value).toBe("");
  });

  it("editing a record that exists never opens on a draft", () => {
    render(<ProjectSheet mode="new" categories={[]} goals={[]} onSave={none} onCancel={none} />);
    fireEvent.change(screen.getByLabelText(/^Project$|Title|Name/i), { target: { value: "Someone Else" } });
    cleanup();
    render(<ProjectSheet mode="edit" initial={{ title: "Deck", status: "active" }} categories={[]} goals={[]} onSave={none} onCancel={none} />);
    expect(screen.getByLabelText(/^Project$|Title|Name/i)).toHaveValue("Deck");
    expect(document.querySelector(".draft-note")).toBeNull();
  });
});

describe("M055 / fine:47: the list being checked", () => {
  it("says so only after 400 ms, only for its own list, and stops when the answer is in", () => {
    vi.useFakeTimers();
    render(<RefreshLine types={["task"]} />);
    let other = () => {}, mine = () => {};
    act(() => { other = refreshStarted("note"); vi.advanceTimersByTime(900); });
    expect(screen.queryByText("Refreshing")).toBeNull();
    act(() => { mine = refreshStarted("task"); vi.advanceTimersByTime(399); });
    expect(screen.queryByText("Refreshing")).toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByText("Refreshing")).toBeInTheDocument();
    act(() => { mine(); other(); });
    expect(screen.queryByText("Refreshing")).toBeNull();
  });
});
