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


it("a day of the week is named for the day, with how full it is under it", () => {
  // The hierarchy sweep, 26 December 2026: "Today and This Week are the same row; the week's days do not read as days."
  const next = (n: number) => { const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() + n); return d; };
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const tomorrow = { id: "t", data: { title: "Dentist", date: iso(next(1)), start: "10:00", end: "10:30", category: "" } } as unknown as EventItem;
  render(<ScheduleCore today={today} dateLong="Today" events={[tomorrow]} nowHHMM="09:00" onOpenEvent={() => {}} onOpenPlanner={() => {}} onNew={() => {}} />);
  const week = [...document.querySelectorAll(".core-sect")].find((s) => s.querySelector(".core-h2")?.textContent === "This Week")!;
  const names = [...week.querySelectorAll(".core-line-title")].map((n) => n.textContent);
  expect(names[0]).toBe("Tomorrow");
  expect(names[1]).toBe(next(2).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }));
  expect(names).toHaveLength(6);
  const first = week.querySelector(".core-line")!;
  expect(first.textContent).toContain("One Event");
  expect(first.textContent).toContain("Dentist 10:00 AM");
  expect(week.querySelectorAll(".core-line")[1]!.textContent).toContain("Open Day");
});
