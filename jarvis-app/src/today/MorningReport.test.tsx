// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MorningReport } from "./MorningReport";
import type { Digest } from "../chat/tools/inboxAccount";

const report: Digest = { id: "report", day: "2027-01-01", published: true, incident: null, changes: [], issues: [] };
it("shows zero changes and never treats opening a report as acknowledgment", () => {
  const ack = vi.fn();
  render(<MorningReport report={report} ack={ack} history={[]} />);
  fireEvent.click(screen.getByText(/Morning Report/));
  expect(screen.getByText("No Changes")).toBeTruthy();
  expect(ack).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Mark Reviewed"));
  expect(ack).toHaveBeenCalledWith(report.id);
});
it("shows the incident once and takes each open issue to its exact item", () => {
  const issues = [{ id: "1", kind: "request" as const }, { id: "2", kind: "question" as const }];
  render(<MorningReport report={{ ...report, issues, incident: "missing" }} ack={vi.fn()} history={[]} />);
  expect(screen.getAllByText(/Inbox changes paused/)).toHaveLength(1);
  expect(screen.getByText("Open Request 1").closest("a")?.href).toContain("what=request&id=1");
  expect(screen.getByText("Open Question 2").closest("a")?.href).toContain("what=question&id=2");
});
