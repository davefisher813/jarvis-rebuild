// @vitest-environment jsdom
// SCHEDULE AS A VIEW (remodel stage 5, Alfred's audit 2026-12-19, item 15: "A view HAiGEN opens for him. The Today strip is the door,
// changes go through the approval card, the month grid is for looking.")
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useSchedule } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { readEventChange, landing, slotWords } from "./eventChange";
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

describe("a change asked at the talk bar goes through the approval card", () => {
  it("puts the exact move on a card, writes nothing until Approve, then moves it with a receipt and an Undo that puts it back", async () => {
    const today = todayISO();
    render(<NotesProvider userId="ev-move"><Grab /><ChatFlow /></NotesProvider>);
    await waitFor(() => expect(sched).not.toBeNull());
    const id = (await sched!.createEvent("Dinner with Marco", { date: today, start: "19:00", end: "20:30" }))!;
    send("Move dinner with Marco to 8pm");
    const card = await screen.findByRole("group", { name: "Approval Required" });
    expect(card).toHaveTextContent("Move Dinner with Marco?");
    expect(card).toHaveTextContent(`${slotWords({ date: today, start: "19:00" })} → ${slotWords({ date: today, start: "20:00" })}`);
    expect((await sched!.event(id))!.start).toBe("19:00");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(async () => expect((await sched!.event(id))!.start).toBe("20:00"));
    expect((await sched!.event(id))!.end).toBe("21:30");
    const toast = showToast.mock.calls.map((c) => c[0] as { message: string; onAction?: () => void }).find((t) => t.message.startsWith("Moved"))!;
    toast.onAction!();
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
});
