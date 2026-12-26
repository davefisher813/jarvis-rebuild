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
import { setAsked, useAsked } from "../shell/shelfCount";

const T1 = "10000000-0000-4000-8000-000000000001", E1 = "20000000-0000-4000-8000-000000000002";
const task = { id: T1, data: { text: "Call Mom", done: true, reminder: { time: "17:00" } } } as unknown as TaskItem;
const draw = (open = vi.fn(), hub = vi.fn()) => { render(<Needs limit={5} tasks={[task]} open={open} owner="user-1" hub={hub} more={() => {}} />); return { open, hub }; };

beforeEach(() => { h.raised = []; h.digestOk = true; h.dismiss.mockClear(); setAsked(0); });
afterEach(() => { cleanup(); });

describe("what his assistants flagged is one line", () => {
  it("three findings from two assistants: one line, naming what was flagged", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "r1", by: "Dot", reason: "Its day passed ten days ago", at: "x" }, { key: `event:${E1}`, rev: "r2", by: "Dot", reason: "Overlaps your interview", at: "x" }, { key: `clash:${T1}+${E1}`, rev: "a+b", by: "Duet", reason: null, at: "x" }];
    draw();
    expect(await screen.findByText("Your Assistants Flagged 3 Things")).toBeTruthy();
    // The line itself says what was flagged (26 December 2026): the first names, then how many more. Never only who flagged them.
    expect(screen.getByText("Call Mom and 2 More")).toBeTruthy();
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
    expect(screen.getByText("Call Mom · Its day passed ten days ago")).toBeTruthy();
    expect(screen.getByText("Reminder · Dot")).toBeTruthy();
    expect(screen.getByText("Overlaps your interview")).toBeTruthy();
    fireEvent.click(screen.getByText("Call Mom · Its day passed ten days ago"));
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

// Dave, 26 December 2026, with a picture of his Needs You page: "seven identical rows that only say 'A Reminder' and 'Claude', which tells him
// nothing. Every row must name the actual thing in plain words". And: the page said "Eight things need you" over "Flagged 9 Things".
describe("every flagged row names the actual thing, and the counts agree", () => {
  const T2 = "10000000-0000-4000-8000-000000000003", T3 = "10000000-0000-4000-8000-000000000004", GONE = "10000000-0000-4000-8000-000000000009";
  const rem = (id: string, text: string) => ({ id, data: { text, done: false, reminder: { time: "09:00" } } }) as unknown as TaskItem;
  const flagged = (id: string) => ({ key: `reminder:${id}`, rev: "r-" + id, by: "Claude", reason: null, at: "x" });
  function Count() { return <output data-testid="count">{useAsked()}</output>; }
  const page = (every: TaskItem[] | undefined, open = vi.fn()) => {
    // None of them is one of today's tasks: that is why seven rows once said "A Reminder".
    render(<><Needs limit={5} tasks={[]} {...(every ? { everyTask: every } : {})} open={open} owner="user-1" hub={() => {}} more={() => {}} /><Count /></>);
    return open;
  };
  it("a reminder that is not one of today's tasks is named by its own words, with its kind and who flagged it", async () => {
    h.raised = [flagged(T1), flagged(T2), flagged(T3)];
    const open = page([rem(T1, "call the dentist"), rem(T2, "Renew Passport"), rem(T3, "Pay the Water Bill")]);
    fireEvent.click(await screen.findByText("Your Assistants Flagged 3 Things"));
    expect(screen.getByText("Call the Dentist")).toBeTruthy();
    expect(screen.getByText("Renew Passport")).toBeTruthy();
    expect(screen.getByText("Pay the Water Bill")).toBeTruthy();
    expect(screen.queryByText("A Reminder")).toBeNull();
    // One assistant flagged them all: its name on every row told him nothing, so the kind stands alone.
    expect(screen.getAllByText("Reminder")).toHaveLength(3);
    expect(screen.queryByText(/Claude/)).toBeNull();
    fireEvent.click(screen.getByText("Renew Passport"));
    expect(open).toHaveBeenCalledWith(T2);
  });
  it("the line itself names the first of them", async () => {
    h.raised = [flagged(T1), flagged(T2), flagged(T3)];
    page([rem(T1, "Call the Dentist"), rem(T2, "Renew Passport"), rem(T3, "Pay the Water Bill")]);
    expect(await screen.findByText("Call the Dentist, Renew Passport and 1 More")).toBeTruthy();
  });
  it("the number on the page is the number the line says: nine flagged things are nine things that need him", async () => {
    const nine = Array.from({ length: 9 }, (_, i) => `10000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`);
    h.raised = nine.map(flagged);
    page(nine.map((id, i) => rem(id, `Reminder Number ${i + 1}`)));
    expect(await screen.findByText("Your Assistants Flagged 9 Things")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("9"));
  });
  it("a flagged reminder he has since deleted is not drawn and not counted", async () => {
    h.raised = [flagged(T1), flagged(GONE)];
    page([rem(T1, "Call the Dentist")]);
    expect(await screen.findByText("Your Assistants Flagged 1 Thing")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("1"));
  });
  // Found walking the real page: a copy of the list that had just been drawn said "nothing" before its reads came back, the page moved
  // the list, the new copy said "nothing" again, and the two took turns asking the server about fifty times a second.
  it("a list that has only just been drawn says nothing about the count until it has read", async () => {
    h.raised = [flagged(T1), flagged(T2)];
    setAsked(2);
    page([rem(T1, "Call the Dentist"), rem(T2, "Renew Passport")]);
    // Before the read answers, the number the last copy published stands. It is never knocked to zero and back.
    expect(screen.getByTestId("count").textContent).toBe("2");
    expect(await screen.findByText("Your Assistants Flagged 2 Things")).toBeTruthy();
    expect(screen.getByTestId("count").textContent).toBe("2");
  });
  it("with his tasks not read yet, nothing is hidden on the strength of that", async () => {
    h.raised = [flagged(T1), flagged(GONE)];
    page(undefined);
    expect(await screen.findByText("Your Assistants Flagged 2 Things")).toBeTruthy();
  });
});

describe("the words", () => {
  it("one thing is one Thing", () => {
    expect(raisedHead(1)).toBe("Your Assistants Flagged 1 Thing");
    expect(raisedHead(4)).toBe("Your Assistants Flagged 4 Things");
  });
  it("the record's own name first, then what the assistant said, then a plain word for the kind; never a blank", () => {
    const f = (key: string, reason: string | null) => ({ key, rev: "r", by: "Dot", reason, at: "x" });
    expect(raisedLine(f(`task:${T1}`, "Late nine days"), () => "Renew Passport")).toEqual({ title: "Renew Passport · Late nine days", detail: "Task" });
    expect(raisedLine(f(`reminder:${T1}`, null), () => "Call Mom", true)).toEqual({ title: "Call Mom", detail: "Reminder · Dot" });
    expect(raisedLine(f(`event:${E1}`, "  Overlaps\n your interview "), () => undefined)).toEqual({ title: "Overlaps your interview", detail: "Event" });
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
