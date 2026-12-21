import { describe, expect, it } from "vitest";
import { doneCard, doneToday, waitingCard, whoIsHere } from "./jobWords";
import type { HubAgent, WorkRequest } from "./hubClient";

const now = new Date(2026, 11, 21, 10, 0);
const at = (h: number, m: number, d = 21) => new Date(2026, 11, d, h, m).toISOString();
const req = (o: Partial<WorkRequest>): WorkRequest => ({
  id: "r", request_id: "q", operation: "task.create", payload: { text: "Send the Calder Invoice" }, payload_hash: "h", work_item_id: null,
  work_title: null, agent: "Duet", reason: null, status: "pending", stale_reason: null, created_at: at(9, 14), expires_at: at(9, 14, 28),
  decided_at: null, settled_at: null, result: null, failure: null, ...o,
});

describe("the Room's job cards in words", () => {
  it("a waiting card says the job, quotes what it is, who asked and when, and names its primary", () => {
    expect(waitingCard(req({}), now)).toMatchObject({ lines: ["Add a Task", "“Send the Calder Invoice”"], who: "Duet", at: "9:14 AM", act: "Add Task" });
    const u = waitingCard(req({ operation: "task.update", work_title: "Gym Session", payload: { task_id: "t", basis: {}, change: { done: true } } }), now);
    expect(u.lines).toEqual(["Change a Task", "Gym Session, Mark It Done"]);
  });

  it("a done card carries its Undo only when done and kept; an undone or failed one has none and says so", () => {
    const kept = { receipt: "Added: Send the Calder Invoice", undo: { kind: "delete_task", id: "t1" } };
    const d = doneCard(req({ status: "done", settled_at: at(9, 20), result: kept }), now);
    expect(d).toMatchObject({ lines: ["Added a Task", "Send the Calder Invoice"], state: null, at: "9:20 AM", undo: { kind: "delete_task", id: "t1" } });
    expect(doneCard(req({ status: "undone", settled_at: at(9, 30), result: kept }), now)).toMatchObject({ state: { text: "Undone" }, undo: null });
    expect(doneCard(req({ status: "failed", settled_at: at(9, 30), failure: "x" }), now)).toMatchObject({ state: { text: "Could Not Be Made", tone: "warn" }, undo: null });
    expect(doneCard(req({ status: "done", settled_at: at(9, 20), result: { receipt: "Added: X" } }), now).undo).toBeNull();
  });

  it("Done Today keeps only what settled on his own today", () => {
    const list = [req({ id: "a", settled_at: at(9, 0) }), req({ id: "b", settled_at: at(23, 0, 20) }), req({ id: "c", settled_at: null })];
    expect(doneToday(list, now).map((r) => r.id)).toEqual(["a"]);
  });

  it("who is here: late in warn, here only within the half hour, away after, never checked in said plainly, revoked left out", () => {
    const a = (o: Partial<HubAgent>): HubAgent => ({ connection_id: o.display_name!, display_name: "", status: "connected", rhythm: { every: "none" },
      timezone: "", policy: {} as HubAgent["policy"], last_checkin_at: null, next_due_at: null, late: false, waiting: {} as HubAgent["waiting"], ...o });
    const rows = whoIsHere([
      a({ display_name: "Alfred", last_checkin_at: at(9, 45) }), a({ display_name: "Tyrion", last_checkin_at: at(8, 37) }),
      a({ display_name: "Duet", late: true, last_checkin_at: at(18, 0, 20) }), a({ display_name: "New" }), a({ display_name: "Gone", status: "revoked" }),
    ], now);
    expect(rows.map((r) => [r.name, r.state.text, r.state.tone ?? "", r.at])).toEqual([
      ["Alfred", "Here", "", "9:45 AM"], ["Tyrion", "Away", "", "8:37 AM"], ["Duet", "Late to Check In", "warn", "Yesterday"], ["New", "Not Checked In Yet", "", ""],
    ]);
  });
});
