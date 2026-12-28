// @vitest-environment jsdom
// Dave, 24 December 2026: "I don't see anybody going and looking at the schedule and then bringing it to my attention, ever. Stuff that's
// sitting idle, like I realized today I have a bunch of reminders I need to clear out". What his assistants raise at check-in reaches him as
// ONE line in Needs You, never one each; a tap lists them, a row opens the record, and clearing the list completes nothing.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, renderHook, screen, fireEvent, waitFor } from "@testing-library/react";
import type { TaskItem } from "../tasks/TasksService";

const h = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) chain[m] = () => chain;
  (chain as { then: unknown }).then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: [] }).then(ok);
  // What the server was told, call by call, and whether it can be reached.
  const told: string[][] = [], net = { up: true };
  const rpc = async (fn: string, a: Record<string, unknown>) => { if (!net.up) return { data: null, error: { message: "down" } }; if (fn === "intake_digest_dismiss") told.push([String(a.p_key), String(a.p_rev)]); return { data: { ok: true }, error: null }; };
  const asked: Record<string, unknown> = { ...chain }, open = { questions: [] as unknown[] };
  for (const m of ["select", "eq", "ilike", "in", "order", "limit"]) asked[m] = () => asked;
  asked.then = (ok: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: open.questions }).then(ok);
  return { rpc, told, net, open, from: (table: string) => (table === "work_question" ? asked : chain), raised: [] as unknown[], digestOk: true };
});
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: h.from, rpc: h.rpc } }));
vi.mock("../auth/AuthProvider", () => ({ useOptionalSession: () => null }));
vi.mock("../shared/webPush", () => ({ currentStatus: async () => "on", enableWebPush: vi.fn() }));
vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<object>()), roomState: async () => ({ ok: true, value: { at: "", seats: [], flags: [], watchdog: { last_tick_at: null, overdue: false } } }) }));
vi.mock("../email/MailJobs", () => ({ default: () => null }));
vi.mock("../intake/ownerSide", async (orig) => ({ ...(await orig<object>()),
  intakeDigest: async () => (h.digestOk ? { ok: true, value: { raised: h.raised, sections: [], grants: [] } } : { ok: false, code: "UNAVAILABLE" }) }));

import { Needs } from "./Remodel";
import { SAID_UNDO_MS } from "../shared/toast";
import { raisedHead, raisedLine, recordOfKey, kindOfKey, settleRaised } from "../intake/ownerSide";
import { useHandover } from "../deliver/handover";
import ToastHost from "../shared/ToastHost";
import { resetToasts } from "../shared/toast";
import type { EventItem } from "../schedule/types";
import { addDays, todayISO } from "../schedule/calendar";
import { setAsked, useAsked } from "../shell/shelfCount";

const T1 = "10000000-0000-4000-8000-000000000001", E1 = "20000000-0000-4000-8000-000000000002";
const task = { id: T1, data: { text: "Call Mom", done: true, reminder: { time: "17:00" } } } as unknown as TaskItem;
const draw = (open = vi.fn(), hub = vi.fn()) => { render(<Needs limit={5} tasks={[task]} open={open} owner="user-1" hub={hub} more={() => {}} />); return { open, hub }; };

beforeEach(() => { h.raised = []; h.open.questions = []; h.digestOk = true; h.told.length = 0; h.net.up = true; setAsked(0); });
afterEach(() => { cleanup(); resetToasts(); vi.useRealTimers(); });
/** He leaves the app, or comes back to it. */
const seen = (v: "hidden" | "visible") => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); };

describe("what his assistants flagged is one line", () => {
  it("three findings from two assistants: one line, naming what was flagged", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "r1", by: "Dot", reason: "Its day passed ten days ago", at: "x" }, { key: `event:${E1}`, rev: "r2", by: "Dot", reason: "Overlaps your interview", at: "x" }, { key: `clash:${T1}+${E1}`, rev: "a+b", by: "Duet", reason: null, at: "x" }];
    draw();
    expect(await screen.findByText("Your Assistants Flagged 3 Things")).toBeTruthy();
    // The line itself says what was flagged (26 December 2026): the first names, then how many more. Never only who flagged them.
    expect(screen.getByText("Call Mom and 2 More")).toBeTruthy();
    expect(document.querySelectorAll(".hg-line")).toHaveLength(1);
  });
  it("and a sentence that says to start with it has words for it: the page's own, and the conversation's", async () => {
    const lead = vi.fn();
    h.raised = [{ key: `reminder:${T1}`, rev: "r1", by: "Dot", reason: null, at: "x" }];
    const said = () => renderHook(() => useHandover()).result.current;
    const page = render(<Needs limit={5} tasks={[task]} open={vi.fn()} owner="user-1" hub={vi.fn()} more={() => {}} onLead={lead} />);
    await screen.findByText("Your Assistants Flagged 1 Thing");
    await waitFor(() => expect(said()).toMatchObject({ title: "What Dot Flagged", holds: true, why: "Call Mom" }));
    for (const [l] of lead.mock.calls) if (l) expect(l.title).toBe("What Dot Flagged");
    page.unmount();
    h.raised = [{ key: `reminder:${T1}`, rev: "r1", by: "Dot", reason: null, at: "x" }, { key: "event:gone", rev: "r2", by: "Claude", reason: null, at: "x" }];
    draw();
    await screen.findByText("Your Assistants Flagged 2 Things");
    await waitFor(() => expect(said()).toMatchObject({ title: "What Your Assistants Flagged" }));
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
    // The name is the line, and what was said about it stands under it whole: one line for both cut the words off (27 December 2026).
    expect(screen.getByText("Its day passed ten days ago", { exact: false }).textContent).toBe("\u201cIts day passed ten days ago\u201d");
    expect(screen.getByText("Reminder · Dot")).toBeTruthy();
    expect(screen.getByText("Overlaps your interview")).toBeTruthy();
    fireEvent.click(screen.getByText("Call Mom"));
    expect(open).toHaveBeenCalledWith(T1);
  });
  it("Clear These takes them out of view and asks the server to keep them out; it completes and deletes nothing", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "clear-1", by: "Dot", reason: null, at: "x" }, { key: `event:${E1}`, rev: "clear-2", by: "Dot", reason: null, at: "x" }];
    const { open } = draw();
    render(<ToastHost />);
    fireEvent.click(await screen.findByText("Your Assistants Flagged 2 Things"));
    fireEvent.click(screen.getByText("Clear These"));
    await waitFor(() => expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull());
    expect(screen.getByText("Cleared 2 Things")).toBeTruthy();
    // Nothing on the server brings one back, so it is told when his Undo is over, or the moment he leaves the app.
    expect(h.told).toEqual([]);
    await act(async () => { seen("hidden"); });
    expect(h.told).toEqual([[`reminder:${T1}`, "clear-1"], [`event:${E1}`, "clear-2"]]);
    await act(async () => { seen("visible"); });
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });
  it("cleared by mistake: Undo puts them back, and the server never hears of it", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "undo-1", by: "Dot", reason: null, at: "x" }];
    draw();
    render(<ToastHost />);
    fireEvent.click(await screen.findByText("Your Assistants Flagged 1 Thing"));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByText("Clear These"));
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    fireEvent.click(screen.getByText("Undo"));
    expect(await screen.findByText("Your Assistants Flagged 1 Thing")).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(h.told).toEqual([]);
  });
  it("a server that did not hear it: they are put back in front of him, and the page says so", async () => {
    h.raised = [{ key: `reminder:${T1}`, rev: "down-1", by: "Dot", reason: null, at: "x" }];
    draw();
    fireEvent.click(await screen.findByText("Your Assistants Flagged 1 Thing"));
    h.net.up = false;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByText("Clear These"));
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    // The toast is up for eight seconds and a typed "undo" takes it back for two minutes, so the server is told when that is over.
    await act(async () => { await vi.advanceTimersByTimeAsync(SAID_UNDO_MS + 1000); });
    expect(screen.getByText("Your Assistants Flagged 1 Thing")).toBeTruthy();
    expect(screen.getByText(/Couldn’t save that/)).toBeTruthy();
  });
});

// Dave through Alfred, 27 December 2026: what an assistant brings him goes by the same rules as everything else in the conversation. The page and the
// conversation go by one rule for what still needs him (intake/standing.ts), so neither can bring up what the other has settled.
describe("one list, wherever it was settled", () => {
  const E2 = "20000000-0000-4000-8000-000000000001", today = todayISO(), T2 = "10000000-0000-4000-8000-000000000003";
  const ev = (id: string, title: string, start: string, end: string, date = addDays(today, 1)) => ({ id, data: { title, date, start, end } }) as unknown as EventItem;
  const at = () => new Date(Date.now() - 3 * 3600_000).toISOString();
  const page = (o: { every?: TaskItem[]; events?: EventItem[]; openEvent?: (id: string) => void }) => render(<Needs limit={5} tasks={[]} everyTask={o.every ?? []} events={o.events ?? []} {...(o.openEvent ? { openEvent: o.openEvent } : {})} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} />);

  it("two things at once are named by both of them, and a tap opens the later one, where its time is his to change", async () => {
    h.raised = [{ key: `clash:${E2}+${E1}`, rev: `c1+c2@${addDays(today, 1)}`, by: "Dot", reason: "You cannot be at both", at: at() }];
    const openEvent = vi.fn();
    page({ events: [ev(E1, "Dentist", "10:30", "11:30"), ev(E2, "Interview", "10:00", "11:00")], openEvent });
    fireEvent.click(await screen.findByText("Your Assistants Flagged 1 Thing"));
    expect(screen.getByText("\u201cYou cannot be at both\u201d")).toBeTruthy();
    fireEvent.click(screen.getByText(/^(?:Interview and Dentist|Dentist and Interview)$/, { selector: ".conn-name" }));
    expect(openEvent).toHaveBeenCalledWith(E1);
  });
  it("one of the two was moved since: they no longer run into each other, so it is not listed", async () => {
    h.raised = [{ key: `clash:${E2}+${E1}`, rev: `m1+m2@${addDays(today, 1)}`, by: "Dot", reason: null, at: at() }];
    page({ events: [ev(E1, "Dentist", "14:00", "15:00"), ev(E2, "Interview", "10:00", "11:00")] });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
  });
  it("ticked off since it was flagged: it is not listed and not counted", async () => {
    h.raised = [{ key: `task:${T1}`, rev: "t1", by: "Dot", reason: null, at: at() }, { key: `task:${T2}`, rev: "t2", by: "Dot", reason: null, at: at() }];
    page({ every: [{ id: T1, data: { text: "Renew Passport", done: true, due: addDays(today, -3) } }, { id: T2, data: { text: "Pay the Ref", done: false, due: addDays(today, -3) } }] as unknown as TaskItem[] });
    expect(await screen.findByText("Your Assistants Flagged 1 Thing")).toBeTruthy();
    expect(screen.getByText("Pay the Ref")).toBeTruthy();
  });
  // It used to come straight back as "A Question for You" on the flagged line, because its own line had been the only thing hiding it there.
  it("a question answered here takes what was flagged about it with it", async () => {
    const Q = "30000000-0000-4000-8000-000000000001";
    h.open.questions = [{ id: Q, work_item_id: E2, asked_by: "Dot", decision_maker: "Dave", question: "Which bus company?", alternatives: [{ key: "a", label: "Coach USA" }, { key: "b", label: "First Student" }], recommendation: null, delay_cost: null, deadline: null, fallback: null, blocked_work: [], status: "seen", answer_key: null }];
    h.raised = [{ key: `question:${Q}`, rev: "q1", by: "Dot", reason: "Two days old", at: at() }];
    page({});
    fireEvent.click(await screen.findByText("Which bus company?"));
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    fireEvent.click(await screen.findByText("Coach USA"));
    await act(async () => { fireEvent.click(screen.getByText("Answer")); });
    await waitFor(() => expect(screen.queryByText("Which bus company?")).toBeNull());
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    expect(h.told).toEqual([[`question:${Q}`, "q1"]]);
  });
  it("settled on its card in the conversation: the line goes from this page at once", async () => {
    h.raised = [{ key: `task:${T2}`, rev: "chat-1", by: "Dot", reason: null, at: at() }];
    page({ every: [{ id: T2, data: { text: "Pay the Ref", done: false, due: addDays(today, -3) } }] as unknown as TaskItem[] });
    expect(await screen.findByText("Your Assistants Flagged 1 Thing")).toBeTruthy();
    await act(async () => { await settleRaised({ rpc: h.rpc } as never, [{ key: `task:${T2}`, rev: "chat-1" }]); });
    expect(screen.queryByText(/Your Assistants Flagged/)).toBeNull();
    expect(h.told).toEqual([[`task:${T2}`, "chat-1"]]);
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
    expect(raisedLine(f(`task:${T1}`, "Late nine days"), () => "Renew Passport")).toEqual({ title: "Renew Passport", words: "Late nine days", detail: "Task" });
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
