// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ScheduleCore from "./ScheduleCore";
import { todayISO } from "./calendar";
import type { EventItem } from "./types";

afterEach(cleanup);
const today = todayISO();
const ev = (id: string, title: string, recurrence?: string) => ({ id, data: { title, date: today, start: "10:00", end: "10:30", category: "", ...(recurrence ? { recurrence } : {}) } }) as unknown as EventItem;

it("today's events swipe: one goes, a repeat skips the day, and the caller is asked for both", () => {
  const onRemove = vi.fn();
  render(<ScheduleCore today={today} dateLong="Today" events={[ev("a", "Dentist"), ev("b", "Practice", "daily")]} nowHHMM="09:00" onOpenEvent={() => {}} onOpenPlanner={() => {}} onNew={() => {}} onRemove={onRemove} />);
  fireEvent.click(screen.getByLabelText("Delete Dentist"));
  fireEvent.click(screen.getByLabelText("Skip Practice"));
  expect(onRemove.mock.calls).toEqual([["a", today], ["b", today]]);
});
