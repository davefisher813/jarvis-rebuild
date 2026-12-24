// @vitest-environment jsdom
// Dave, 24 December 2026: "I don't see anybody going and looking at the schedule and then bringing it to my attention, ever. Stuff that's
// sitting idle, like I realized today I have a bunch of reminders I need to clear out". What his assistants raise at check-in reaches him as
// ONE line in Needs You, never one each; a tap lists them, a row opens the record, and clearing the list completes nothing.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { TaskItem } from "../tasks/TasksService";

const h = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) chain[m] = () => chain;
  (chain as { then: unknown }).then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: [] }).then(ok);
  return { chain, raised: [] as unknown[], digestOk: true, dismiss: vi.fn(async () => ({ ok: true, value: { ok: true } })) };
});
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: () => h.chain } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => null }));
vi.mock("../shared/webPush", () => ({ currentStatus: async () => "on", enableWebPush: vi.fn() }));
vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<object>()), roomState: async () => ({ ok: true, value: { at: "", seats: [], flags: [], watchdog: { last_tick_at: null, overdue: false } } }) }));
vi.mock("../email/MailJobs", () => ({ default: () => null }));
vi.mock("../intake/ownerSide", async (orig) => ({ ...(await orig<object>()),
  intakeDigest: async () => (h.digestOk ? { ok: true, value: { raised: h.raised, sections: [], grants: [] } } : { ok: false, code: "UNAVAILABLE" }),
  intakeDismiss: (...a: unknown[]) => (h.dismiss as unknown as (...x: unknown[]) => unknown)(...a) }));

import { Needs } from "./Remodel";
import { raisedHead, raisedLine, recordOfKey, kindOfKey } from "../intake/ownerSide";

const T1 = "10000000-0000-4000-8000-000000000001", E1 = "20000000-0000-4000-8000-000000000002";
const task = { id: T1, data: { text: "Call Mom", done: true, reminder: { time: "17:00" } } } as unknown as TaskItem;
const draw = (open = vi.fn(), hub = vi.fn()) => { render(<Needs limit={5} tasks={[task]} open={open} owner="user-1" hub={hub} more={() => {}} />); return { open, hub }; };

beforeEach(() => { h.raised = []; h.digestOk = true; h.dismiss.mockClear(); });
afterEach(() => { cleanup(); });

describe("what his assistants flagged is one line", () => {
  it("three findings from two assistants: one line, naming who", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "r1", by: "Dot", reason: "Its day passed ten days ago", at: "x" }, { key: `event:${E1}`, rev: "r2", by: "Dot", reason: "Overlaps your interview", at: "x" }, { key: `clash:${T1}+${E1}`, rev: "a+b", by: "Duet", reason: null, at: "x" }];
    draw();
    expect(await screen.findByText("Your Assistants Flagged 3 Things")).toBeTruthy();
    expect(screen.getByText("Dot, Duet")).toBeTruthy();
    expect(document.querySelectorAll(".hg-line")).toHaveLength(1);
  });
  it("nothing raised, or a database without the intake: no line at all", async () => {
    draw();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    cleanup();
    h.digestOk = false;
    h.raised = [{ key: `task:${T1}`, rev: "r", by: "Dot", reason: null, at: "x" }];
    draw();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
  });
  it("a tap lists them by the record's own name where the phone has it, and a row opens that record", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "r1", by: "Dot", reason: "Its day passed ten days ago", at: "x" }, { key: `event:${E1}`, rev: "r2", by: "Duet", reason: "Overlaps your interview", at: "x" }];
    const { open } = draw();
    fireEvent.click(await screen.findByText("Your Assistants Flagged 2 Things"));
    expect(screen.getByText("Call Mom")).toBeTruthy();
    expect(screen.getByText("Overlaps your interview")).toBeTruthy();
    fireEvent.click(screen.getByText("Call Mom"));
    expect(open).toHaveBeenCalledWith(T1);
  });
  it("Clear These takes them out of view and asks the server to keep them out; it completes and deletes nothing", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "r1", by: "Dot", reason: null, at: "x" }, { key: `event:${E1}`, rev: "r2", by: "Dot", reason: null, at: "x" }];
    const { open } = draw();
    fireEvent.click(await screen.findByText("Your Assistants Flagged 2 Things"));
    fireEvent.click(screen.getByText("Clear These"));
    await waitFor(() => expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull());
    expect(h.dismiss.mock.calls.map((c) => (c as unknown[]).slice(1))).toEqual([[`reminder:${T1}`, "r1"], [`event:${E1}`, "r2"]]);
    expect(open).not.toHaveBeenCalled();
  });
});

describe("the words", () => {
  it("one thing is one Thing", () => {
    expect(raisedHead(1)).toBe("Your Assistants Flagged 1 Thing");
    expect(raisedHead(4)).toBe("Your Assistants Flagged 4 Things");
  });
  it("the record's own name first, then what the assistant said, then a plain word for the kind; never a blank", () => {
    const f = (key: string, reason: string | null) => ({ key, rev: "r", by: "Dot", reason, at: "x" });
    expect(raisedLine(f(`task:${T1}`, "Late nine days"), () => "Renew Passport")).toEqual({ title: "Renew Passport", detail: "Dot · Late nine days" });
    expect(raisedLine(f(`event:${E1}`, "  Overlaps\n your interview "), () => undefined)).toEqual({ title: "Overlaps your interview", detail: "Dot" });
    expect(raisedLine(f(`clash:${T1}+${E1}`, null), () => undefined).title).toBe("Two Things at the Same Time");
    expect(raisedLine(f("odd:thing", null), () => undefined).title).toBe("Something in HAiGEN");
  });
  it("a key is read for its kind and its one record", () => {
    expect(kindOfKey(`reminder:${T1}`)).toBe("reminder");
    expect(recordOfKey(`reminder:${T1}`)).toBe(T1);
    expect(recordOfKey(`clash:${T1}+${E1}`)).toBeNull();
    expect(recordOfKey(`question:${T1}`)).toBeNull();
  });
});
