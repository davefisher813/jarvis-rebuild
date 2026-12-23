// @vitest-environment jsdom
// Search answers (M095 "All matches > Filter by area"; search-overflow C "Open the best group first with three links and a full list for that
// group"; Dave, 22 December 2026).
import { afterEach, beforeEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FoundGroups } from "./ChatMessageRow";
import { setCategoryRegistry } from "../shared/categories";

beforeEach(() => setCategoryRegistry([{ id: "sq", name: "Elite Squad", color: "blue" }, { id: "hm", name: "Home", color: "green" }] as never));
afterEach(() => { cleanup(); setCategoryRegistry([]); });

it("narrows every group to one area, and back", () => {
  const hits = [
    { id: "p", kind: "project", label: "Rink", area: "sq" },
    ...Array.from({ length: 5 }, (_, i) => ({ id: "t" + i, kind: "task", label: "Task " + i, area: i < 4 ? "sq" : "hm" })),
  ];
  render(<FoundGroups hits={hits} open={() => {}} />);
  expect(screen.getByText("Rink")).toBeTruthy();
  fireEvent.click(screen.getByText("Tasks · 5"));
  expect(screen.getByText("Show All 5")).toBeTruthy();
  fireEvent.click(screen.getByText("Home"));
  expect(screen.getByText("Task 4")).toBeTruthy();
  expect(screen.queryByText("Task 0")).toBeNull();
  expect(screen.queryByText(/^Project/)).toBeNull();
  fireEvent.click(screen.getByText("All Areas"));
  expect(screen.getByText("Task 0")).toBeTruthy();
});

it("draws no area chips when every match is in one area", () => {
  render(<FoundGroups hits={Array.from({ length: 4 }, (_, i) => ({ id: "t" + i, kind: "task", label: "Task " + i, area: "sq" }))} open={() => {}} />);
  expect(screen.queryByText("All Areas")).toBeNull();
});
