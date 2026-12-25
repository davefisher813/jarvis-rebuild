// @vitest-environment jsdom
// 10/10 ITEM 20 (Astra): "Move a training session across a commute, a recurring meeting ... Flag the true conflict. Preview one occurrence
// versus the series. No agent calendar write before approval." In the conversation, where he asks for a move.
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useSchedule } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { slotWords } from "./eventChange";
import { addDays, occursOn, todayISO } from "../schedule/calendar";
import type { ScheduleService } from "../schedule/ScheduleService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: false } as unknown as AIService) }));
const showToast = vi.fn();
vi.mock("../shared/toast", () => ({ showToast: (...a: unknown[]) => showToast(...a) }));

let sched: ScheduleService | null = null;
function Grab() { sched = useSchedule(); return null; }
const send = (text: string) => {
  fireEvent.change(screen.getByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const card = async (title: string | RegExp) => (await screen.findByText(title)).closest("[role=group]") as HTMLElement;
const open = async (user: string, tier: "free" | "ask") => {
  sched = null;
  writeMirror(powerKey(user), { value: { eventAdd: tier, eventMove: tier }, updatedAt: 0 });
  render(<NotesProvider userId={user}><Grab /><ChatFlow /></NotesProvider>);
  await waitFor(() => expect(sched).not.toBeNull());
  return sched!;
};
const TODAY = todayISO(), TOMORROW = addDays(TODAY, 1);
beforeEach(() => { cleanup(); showToast.mockClear(); });

describe("the true conflict, where he asks for the move", () => {
  it("his own move is done at once, the receipt says what it runs into, and one repair is offered with what it costs", async () => {
    const s = await open("real-a", "free");
    const dentist = (await s.createEvent("Dentist", { date: TOMORROW, start: "11:00", end: "12:00", location: "Main St" }))!;
    await s.editTravel(dentist, 30);
    const id = (await s.createEvent("Training", { date: TODAY, start: "17:00", end: "18:00" }))!;
    send("Move training to tomorrow at 10am");
    // The clock says 10 to 11 is free. He would have to leave for the dentist at 10:30.
    const receipt = await screen.findByText(/Moved Training, Now/);
    expect(receipt.textContent).toContain("Runs Into the 30 Min Drive to Dentist");
    expect(await s.event(id)).toMatchObject({ date: TOMORROW, start: "10:00", end: "11:00" });
    const fix = await card("Move Training to 12:00 PM Instead?");
    expect(fix.textContent).toContain("Runs Into the 30 Min Drive to Dentist");
    expect(fix.textContent).toContain("120 Min Later · Ends 1:00 PM");
    // Nothing more has moved: the repair is a card.
    expect(await s.event(id)).toMatchObject({ start: "10:00" });
    fireEvent.click(screen.getByRole("button", { name: "Move to 12:00 PM" }));
    await waitFor(async () => expect(await s.event(id)).toMatchObject({ date: TOMORROW, start: "12:00", end: "13:00" }));
    expect((await screen.findByText(/Nothing Overlaps/)).textContent).toContain(slotWords({ date: TOMORROW, start: "12:00" }));
  });

  it("Not Now on the repair leaves his move as he made it", async () => {
    const s = await open("real-b", "free");
    await s.createEvent("Board Call", { date: TOMORROW, start: "10:30", end: "11:30" });
    const id = (await s.createEvent("Training", { date: TODAY, start: "17:00", end: "18:00" }))!;
    send("Move training to tomorrow at 10am");
    const fix = await card(/Move Training to .* Instead\?/);
    expect(fix.textContent).toContain("Overlaps Board Call at 10:30 AM");
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    await waitFor(() => expect(screen.queryByText(/Instead\?/)).toBeNull());
    expect(await s.event(id)).toMatchObject({ date: TOMORROW, start: "10:00" });
  });

  it("where he is asked first, the card says the conflict before anything moves", async () => {
    const s = await open("real-c", "ask");
    await s.createEvent("Board Call", { date: TOMORROW, start: "10:30", end: "11:30" });
    const id = (await s.createEvent("Training", { date: TODAY, start: "17:00", end: "18:00" }))!;
    send("Move training to tomorrow at 10am");
    const ask = await card("Move Training?");
    expect(ask.textContent).toContain("Overlaps Board Call at 10:30 AM");
    expect(await s.event(id)).toMatchObject({ date: TODAY, start: "17:00" });
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    await screen.findByText("Not Moved · Nothing Changed");
    expect(await s.event(id)).toMatchObject({ date: TODAY, start: "17:00" });
  });

  it("a move that collides with nothing says nothing about it and offers no repair", async () => {
    const s = await open("real-d", "free");
    await s.createEvent("Board Call", { date: TOMORROW, start: "14:00", end: "15:00" });
    await s.createEvent("Training", { date: TODAY, start: "17:00", end: "18:00" });
    send("Move training to tomorrow at 10am");
    const receipt = await screen.findByText(/Moved Training, Now/);
    expect(receipt.textContent).not.toMatch(/Overlaps|Drive|No Time/);
    expect(screen.queryByText(/Instead\?/)).toBeNull();
  });
});

describe("one occurrence versus the series", () => {
  // A weekly series that began three weeks ago: its own date is in the past, and it is still on his calendar.
  const START = addDays(TODAY, -21);
  const seed = async (user: string) => {
    const s = await open(user, "free");
    const id = (await s.createEvent("Staff Meeting", { date: START, start: "09:00", end: "10:00", recurrence: "weekly" }))!;
    return { s, id };
  };

  it("a repeat is asked about even at You're Free: both ways are shown as they would land, and nothing moves before a tap", async () => {
    const { s, id } = await seed("real-e");
    send("Move staff meeting to 2pm");
    const ask = await card("Move Staff Meeting?");
    expect(ask.textContent).toContain(`This One · ${slotWords({ date: TODAY, start: "09:00" })} to ${slotWords({ date: TODAY, start: "14:00" })}`);
    expect(ask.textContent).toContain("Every One · 2:00 PM From " + slotWords({ date: TODAY, start: "14:00" }).split(",").slice(0, 2).join(","));
    expect(await s.event(id)).toMatchObject({ date: START, start: "09:00" });
    expect((await s.event(id))!.exdates ?? []).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    await screen.findByText("Not Moved · Nothing Changed");
    expect(await s.listEvents()).toHaveLength(1);
  });

  it("Just This One moves today's and leaves every other week where it was; Undo puts it back", async () => {
    const { s, id } = await seed("real-f");
    send("Move staff meeting to 2pm");
    await card("Move Staff Meeting?");
    fireEvent.click(screen.getByRole("button", { name: "Just This One" }));
    const receipt = await screen.findByText(/Moved Staff Meeting, Now/);
    expect(receipt.textContent).toContain("Just This One · The Rest Stay as They Were");
    const all = await s.listEvents();
    expect(all).toHaveLength(2);
    const series = (await s.event(id))!;
    expect(series).toMatchObject({ start: "09:00", recurrence: "weekly" });
    expect(occursOn(series, TODAY)).toBe(false);
    expect(occursOn(series, addDays(TODAY, 7))).toBe(true);
    expect(all.find((e) => e.id !== id)!.data).toMatchObject({ title: "Staff Meeting", date: TODAY, start: "14:00", end: "15:00" });
    const undo = showToast.mock.calls.at(-1)![0] as { onAction: () => void };
    undo.onAction();
    await screen.findByText(/Undone, Staff Meeting Is Back/);
    expect(await s.listEvents()).toHaveLength(1);
    expect(occursOn((await s.event(id))!, TODAY)).toBe(true);
  });

  it("Every One moves it from today on; the weeks already gone keep their time; Undo joins the series again", async () => {
    const { s, id } = await seed("real-g");
    send("Move staff meeting to 2pm");
    await card("Move Staff Meeting?");
    fireEvent.click(screen.getByRole("button", { name: "Every One" }));
    await screen.findByText(/Moved Every Staff Meeting to 2:00 PM/);
    const all = await s.listEvents();
    expect(all).toHaveLength(2);
    const old = (await s.event(id))!, later = all.find((e) => e.id !== id)!.data;
    expect(old).toMatchObject({ start: "09:00", until: addDays(TODAY, -1) });
    expect(later).toMatchObject({ date: TODAY, start: "14:00", end: "15:00", recurrence: "weekly" });
    expect(occursOn(later, addDays(TODAY, 14))).toBe(true);
    const undo = showToast.mock.calls.at(-1)![0] as { onAction: () => void };
    undo.onAction();
    await screen.findByText(/Undone, Every Staff Meeting Is Back/);
    expect(await s.listEvents()).toHaveLength(1);
    const back = (await s.event(id))!;
    expect(back.until).toBeUndefined();
    expect(occursOn(back, addDays(TODAY, 7))).toBe(true);
  });

  it("a move to another day is one occurrence only, and the card says where the series is changed", async () => {
    const { s } = await seed("real-h");
    send("Move staff meeting to tomorrow at 2pm");
    const ask = await card("Move Staff Meeting?");
    expect(ask.textContent).toContain("Every One · Change the Days on Its Sheet");
    expect(screen.queryByRole("button", { name: "Every One" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Just This One" }));
    await screen.findByText(/Moved Staff Meeting, Now/);
    expect((await s.listEvents()).some((e) => e.data.date === TOMORROW && e.data.start === "14:00" && !e.data.recurrence)).toBe(true);
  });

  it("the card for a repeat says what the new time collides with", async () => {
    const { s } = await seed("real-i");
    await s.createEvent("Lunch With Kim", { date: TODAY, start: "14:30", end: "15:30" });
    send("Move staff meeting to 2pm");
    const ask = await card("Move Staff Meeting?");
    expect(ask.textContent).toContain("Overlaps Lunch With Kim at 2:30 PM");
  });
});
