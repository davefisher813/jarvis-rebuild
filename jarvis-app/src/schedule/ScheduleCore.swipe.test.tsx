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

// EVERYTHING AFTER THE WEEK IS LISTED TOO (Dave, 28 December 2026: "Everything should be EASY for users."). An event eight days out was on no
// line of the page.
it("an event past the week is a line under Later with its day, and opens; with none the head is not drawn", () => {
  const at = (n: number) => { const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const on = (id: string, title: string, n: number, recurrence?: string) => ({ id, data: { title, date: at(n), start: "09:00", end: "09:30", category: "", ...(recurrence ? { recurrence } : {}) } }) as unknown as EventItem;
  const onOpenEvent = vi.fn();
  const r = render(<ScheduleCore today={today} dateLong="Today" events={[on("far", "Flight Home", 40), on("near", "Eye Exam", 9), on("wk", "Lunch", 3), on("rep", "Standup", 20, "weekly")]} nowHHMM="09:00" onOpenEvent={onOpenEvent} onOpenPlanner={() => {}} onNew={() => {}} />);
  const later = [...document.querySelectorAll(".core-sect")].find((s) => s.querySelector(".core-h2")?.textContent === "Later")!;
  expect([...later.querySelectorAll(".core-line-title")].map((n) => n.textContent)).toEqual(["Eye Exam", "Flight Home"]);
  expect(later.querySelector(".core-line")!.textContent).toContain("9:00 AM");
  fireEvent.click(screen.getByText("Flight Home"));
  expect(onOpenEvent).toHaveBeenCalledWith("far", at(40));
  r.unmount();
  render(<ScheduleCore today={today} dateLong="Today" events={[on("wk", "Lunch", 3)]} nowHHMM="09:00" onOpenEvent={() => {}} onOpenPlanner={() => {}} onNew={() => {}} />);
  expect([...document.querySelectorAll(".core-h2")].map((n) => n.textContent)).not.toContain("Later");
});

it("a schedule that could not be read says so with Retry, never that the day is open", () => {
  const onRetryLoad = vi.fn();
  render(<ScheduleCore today={today} dateLong="Today" events={[]} nowHHMM="09:00" onOpenEvent={() => {}} onOpenPlanner={() => {}} onNew={() => {}} loadFailed onRetryLoad={onRetryLoad} />);
  expect(document.body.textContent).not.toContain("the day is open");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetryLoad).toHaveBeenCalled();
});
