// @vitest-environment jsdom
//
// ONE THAT REPEATS CAN BE ENDED FROM ITS OWN SHEET (31 December 2026, the basic-actions sweep). The sheet offered Skip This Day alone;
// ending the whole thing was at the foot of the editor, behind Apply To. It asks first, and Undo brings it back.
import { describe, it, expect } from "vitest";
import { useEffect, useState } from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useSchedule } from "../data/NotesProvider";
import ScheduleFlow from "./ScheduleFlow";
import { subscribeToast } from "../shared/toast";
import { todayISO } from "../tasks/grouping";

let svc: ReturnType<typeof useSchedule> | null = null;
let eid = "";
function Gate() {
  const schedule = useSchedule();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    svc = schedule;
    void schedule.createEvent("Practice", { date: todayISO(), start: "23:30", recurrence: "daily" }).then((id) => { eid = id!; setReady(true); });
  }, [schedule]);
  return ready ? <ScheduleFlow /> : null;
}

describe("Schedule: a repeating event's sheet can end every day of it", () => {
  it("asks first, deletes the series, and Undo brings it back", async () => {
    const seen: { message: string; onAction?: () => void }[] = [];
    const stop = subscribeToast((x) => { if (x) seen.push(x); });
    try {
      render(<NotesProvider userId="u-series"><Gate /></NotesProvider>);
      fireEvent.click(await screen.findByText("Practice", undefined, { timeout: 4000 }));
      fireEvent.click(await screen.findByText("Delete Every Day of It"));
      const ask = await screen.findByRole("dialog", { name: /Practice/ });
      expect(await svc!.event(eid)).toBeTruthy();
      fireEvent.click(within(ask).getByRole("button", { name: /Delete Every Day/ }));
      await waitFor(async () => expect(await svc!.event(eid)).toBeFalsy());
      await waitFor(() => expect(seen.at(-1)?.onAction).toBeTruthy());
      seen.at(-1)!.onAction!();
      await waitFor(async () => expect((await svc!.listEvents()).some((e) => e.data.title === "Practice")).toBe(true));
    } finally { stop(); }
  });
});
