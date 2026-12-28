// @vitest-environment jsdom
// SCHEDULE AS A VIEW (remodel stage 5, Alfred's audit 2026-12-19, item 15: "A view HAiGEN opens for him. The Today strip is the door,
// changes go through the approval card, the month grid is for looking.")
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useSchedule } from "../data/NotesProvider";
import { InMemoryAdapter, Store } from "@core";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { readCancelDay, readCancelPart, readMoveAgain, readEventChange, landing, slotWords } from "./eventChange";
import { readOpenSchedule } from "./oneDoor";
import { addDays, todayISO } from "../schedule/calendar";
import type { ScheduleService } from "../schedule/ScheduleService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
vi.mock("../ai/useAI", () => ({ useAI: () => ({ available: false } as unknown as AIService) }));
const showToast = vi.fn();
vi.mock("../shared/toast", () => ({ showToast: (...a: unknown[]) => showToast(...a) }));

describe("reading a change to an event", () => {
  it("reads move and cancel; leaves other lines alone", () => {
    expect(readEventChange("Move dinner with Marco to 8pm")).toEqual({ kind: "move", query: "dinner with Marco", when: "8pm" });
    expect(readEventChange("push the dentist to Thursday at 3 pm.")).toEqual({ kind: "move", query: "dentist", when: "Thursday at 3 pm" });
    expect(readEventChange("Cancel lunch with Sam")).toEqual({ kind: "cancel", query: "lunch with Sam" });
    expect(readEventChange("Dinner with Marco Thursday 7pm")).toBeNull();
  });

  it("lands on the day and time the words give, keeps the rest and the length, and refuses what it cannot read", () => {
    const today = todayISO();
    expect(landing({ date: today, start: "19:00", end: "20:30" }, "8pm", today)).toEqual({ date: today, start: "20:00", end: "21:30" });
    expect(landing({ date: today, start: "19:00" }, "tomorrow", today)).toEqual({ date: addDays(today, 1), start: "19:00" });
    expect(landing({ date: today, start: "19:00", end: "20:00" }, "sometime", today)).toBeNull();
    expect(landing({ date: today, start: "19:00", end: "21:00" }, "11pm", today)).toBeNull();
    expect(slotWords({ date: "2026-12-24", start: "19:00" })).toBe("Thu, Dec 24, 7:00 PM");
  });

  it("\"show my week\" and \"open my calendar\" are the door to the view", () => {
    for (const q of ["Show my week", "open my calendar", "Pull up my schedule"]) expect(readOpenSchedule(q), q).toBe(true);
    expect(readOpenSchedule("what's on my calendar tomorrow")).toBe(false);
  });
});

let sched: ScheduleService | null = null;
function Grab() { sched = useSchedule(); return null; }
const send = (text: string) => {
  fireEvent.change(screen.getByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};

// His own level (Dave, 2026-12-22, "Save Events Right Away"): since 24 December 2026 it is a setting, so the account is given it here.
const hisLevel = (user: string) => writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 });
describe("a change asked at the talk bar (settled 2026-12-22: his own move is done at once, a cancel is a card)", () => {
  it("a move in his own words is done at once, with a receipt and an Undo that puts it back", async () => {
    const today = todayISO();
    hisLevel("ev-move");
    render(<NotesProvider userId="ev-move"><Grab /><ChatFlow /></NotesProvider>);
    await waitFor(() => expect(sched).not.toBeNull());
    const id = (await sched!.createEvent("Dinner with Marco", { date: today, start: "19:00", end: "20:30" }))!;
    send("Move dinner with Marco to 8pm");
    expect(await screen.findByText((t) => t.startsWith(`Moved Dinner with Marco, Now ${slotWords({ date: today, start: "20:00" })}`) && t.includes("Was "))).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    await waitFor(async () => expect((await sched!.event(id))!.start).toBe("20:00"));
    expect((await sched!.event(id))!.end).toBe("21:30");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await sched!.event(id))!.start).toBe("19:00"));
    expect((await sched!.event(id))!.end).toBe("20:30");
  });

  it("Not Now changes nothing, and a cancel is a card too", async () => {
    const today = todayISO();
    render(<NotesProvider userId="ev-cancel"><Grab /><ChatFlow /></NotesProvider>);
    await waitFor(() => expect(sched).not.toBeNull());
    const id = (await sched!.createEvent("Lunch with Sam", { date: today, start: "12:00" }))!;
    send("Cancel lunch with Sam");
    expect(await screen.findByRole("group", { name: "Approval Required" })).toHaveTextContent("Cancel Lunch with Sam?");
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    expect(await screen.findByText(/Not Cancelled/)).toBeInTheDocument();
    expect(await sched!.event(id)).not.toBeNull();
  });

  it("Undo is said in the thread, so the receipt above it is not the last word", async () => {
    const today = todayISO();
    showToast.mockClear();
    hisLevel("ev-undo-said");
    render(<NotesProvider userId="ev-undo-said"><Grab /><ChatFlow /></NotesProvider>);
    await waitFor(() => expect(sched).not.toBeNull());
    const id = (await sched!.createEvent("Dinner with Marco", { date: today, start: "19:00", end: "20:30" }))!;
    send("Move dinner with Marco to 8pm");
    await screen.findByText((t) => t.startsWith(`Moved Dinner with Marco, Now ${slotWords({ date: today, start: "20:00" })}`) && t.includes("Was "));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText(`Undone, Dinner with Marco Is Back to ${slotWords({ date: today, start: "19:00" })}`)).toBeInTheDocument();
    expect((await sched!.event(id))!.start).toBe("19:00");
  });

  // His December 22 agreement: "unanswered ones collapse to compact rows and also live in Needs You". The card is kept with the conversation now,
  // so what waits for him is the card itself and not a copy of his words in the box.
  it("leaving Chat with a card up saves nothing, and the card is waiting when he comes back", async () => {
    const today = todayISO(), store = new Store(new InMemoryAdapter());
    const view = render(<NotesProvider userId="ev-leave" store={store}><Grab /><ChatFlow /></NotesProvider>);
    await waitFor(() => expect(sched).not.toBeNull());
    const id = (await sched!.createEvent("Dinner with Marco", { date: today, start: "19:00" }))!;
    send("Cancel dinner with Marco");
    await screen.findByRole("group", { name: "Approval Required" });
    view.unmount();
    render(<NotesProvider userId="ev-leave" store={store}><Grab /><ChatFlow /></NotesProvider>);
    expect((await screen.findAllByText(/^Cancel dinner with Marco$/)).length).toBe(1);
    expect((screen.getByRole("textbox", { name: "Message HAiGEN" }) as HTMLTextAreaElement).value).toBe("");
    expect((await sched!.event(id))!.start).toBe("19:00");
    // It still does what it says, on his tap.
    expect(await screen.findByRole("group", { name: "Approval Required" })).toHaveTextContent("Cancel Dinner with Marco?");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(async () => expect(await sched!.event(id)).toBeNull());
  });

  it("the box keeps a list on its own lines", async () => {
    render(<NotesProvider userId="ev-lines"><Grab /><ChatFlow /></NotesProvider>);
    const box = screen.getByPlaceholderText("Ask, Tell or Paste") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Milk\nEggs" } });
    expect(box.value).toBe("Milk\nEggs");
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(box.value).toBe("Milk\nEggs");
  });
});

describe("the lines around a move", () => {
  it("reads the same event again, and nothing else", () => {
    expect(readMoveAgain("actually 5:30")).toBe("5:30");
    expect(readMoveAgain("no, make it Thursday")).toBe("Thursday");
    expect(readMoveAgain("make that 6 pm")).toBe("6 pm");
    for (const t of ["actually buy milk", "no meeting Friday", "5:30", "actually never mind"]) expect(readMoveAgain(t), t).toBeNull();
  });
  it("a whole day, never one thing called everything", () => {
    expect(readCancelDay("cancel everything tomorrow", "2026-01-05")).toBe("2026-01-06");
    expect(readCancelDay("clear my schedule tomorrow", "2026-01-05")).toBe("2026-01-06");
    for (const t of ["cancel Netflix", "cancel lunch tomorrow", "clear the garage tomorrow", "clear my desk tomorrow"]) expect(readCancelDay(t, "2026-01-05"), t).toBeNull();
    // "Clear my schedule this afternoon" took the whole day, the doctor that morning with it.
    for (const t of ["clear my schedule this afternoon", "clear my plans tonight", "clear my afternoon"]) { expect(readCancelDay(t, "2026-01-05"), t).toBeNull(); expect(readCancelPart(t, "2026-01-05"), t).toMatchObject({ day: "2026-01-05", from: /tonight/.test(t) ? "17:00" : "12:00" }); }
    for (const t of ["clear the garage this afternoon", "cancel lunch this afternoon"]) expect(readCancelPart(t, "2026-01-05"), t).toBeNull();
  });
});
