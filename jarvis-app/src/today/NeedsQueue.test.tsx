// @vitest-environment jsdom
// 10/10 ITEM 18 (Astra), on the page: "Show the conflict first. Resolve in Room and watch Home and the source agree. No completed card
// returns on refresh." And: "Explain why now. Collapse duplicate signals by underlying event."
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Needs } from "./Remodel";
import type { TaskItem } from "../tasks/TasksService";
import { todayISO } from "../tasks/grouping";
import { addDays } from "../schedule/calendar";
import { useAsked, useListed } from "../shell/shelfCount";

const hubState = vi.hoisted(() => ({ flags: [] as object[], raised: [] as object[], settled: [] as string[] }));
vi.mock("../auth/supabaseClient", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ ilike: () => ({ in: () => ({ order: () => ({ order: () => ({ limit: async () => ({ data: questions.list }) }) }) }) }) }) }) }) } }));
const questions = vi.hoisted(() => ({ list: [] as object[] }));
vi.mock("../hub/hubClient", async (real) => ({ ...(await real<object>()),
  roomState: async () => ({ ok: true, value: { seats: [{ id: "s" }], flags: hubState.flags.filter((f) => !hubState.settled.includes((f as { id: string }).id)), watchdog: null } }),
  settleFlag: async (_c: unknown, id: string) => { hubState.settled.push(id); return { ok: true, value: {} }; },
  ackFlag: async (_c: unknown, id: string) => { hubState.settled.push(id); return { ok: true, value: {} }; },
  questionSeen: async () => ({ ok: true, value: {} }) }));
vi.mock("../intake/ownerSide", async (real) => ({ ...(await real<object>()), intakeDigest: async () => ({ ok: true, value: { raised: hubState.raised } }), intakeDismiss: async () => ({ ok: true, value: {} }) }));
vi.mock("../shared/webPush", () => ({ currentStatus: async () => "on", enableWebPush: async () => "on" }));
vi.mock("../shared/toast", () => ({ showToast: () => {} }));

const TODAY = todayISO();
const task = (id: string, text: string, due: string): TaskItem => ({ id, data: { text, done: false, due, category: "" } } as unknown as TaskItem);
const flag = (id: string, kind: string, o: object = {}) => ({ id, kind, who: "Dot", raised_at: new Date().toISOString(), acknowledged_at: null, work_title: "send the invoice", target: "Kim", ...o });
const raise = (key: string, by = "Dot") => ({ key, rev: "1", by, reason: "Late", raised_at: new Date().toISOString() });
const lines = () => [...document.querySelectorAll("button.hg-line:not(.hg-line-door)")].map((b) => b.textContent ?? "");
const TASKS = [task("t1", "File the Permit", addDays(TODAY, -4)), task("t2", "Call the Bank", TODAY), task("t3", "Renew the Tags", addDays(TODAY, -1))];
const draw = (o: { limit?: number; above?: string[]; onLead?: (l: { title: string; open: () => void } | null) => void; tasks?: TaskItem[] } = {}) =>
  render(<Needs limit={o.limit ?? 8} tasks={o.tasks ?? TASKS} open={() => {}} owner="user-1" hub={() => {}} more={() => {}} today={TODAY} {...(o.above ? { above: o.above } : {})} {...(o.onLead ? { onLead: o.onLead } : {})} />);

beforeEach(() => { cleanup(); hubState.flags = []; hubState.raised = []; hubState.settled = []; questions.list = []; localStorage.clear(); });

describe("one ranked queue", () => {
  it("every line says why now, and the order is one order: his decision on a clock, then the longest late, then due today", async () => {
    questions.list = [{ id: "q1", work_item_id: null, asked_by: "Dot", decision_maker: "Dave", question: "Send the Invoice Now or Friday?", alternatives: [], recommendation: null, delay_cost: null,
      deadline: new Date(Date.now() + 3_600_000).toISOString(), fallback: null, blocked_work: ["w1"], status: "queued", answer_key: null }];
    draw();
    await waitFor(() => expect(lines()).toHaveLength(4));
    expect(lines()[0]).toMatch(/^Send the Invoice Now or Friday\?Answer by /);
    expect(lines().slice(1)).toEqual(["File the Permit4 Days Late", "Renew the Tags1 Day Late", "Call the BankDue Today"]);
    // Late is red and due is amber; the words carry the colour, never the line.
    const tones = [...document.querySelectorAll("button.hg-line .fact")].map((f) => f.className);
    expect(tones).toEqual(["fact red", "fact red", "fact warn"]);
  });

  it("an action nobody can check leads the late tasks, and settling it takes it off for good", async () => {
    hubState.flags = [flag("f1", "uncertain_effect")];
    const { unmount } = draw();
    await waitFor(() => expect(lines()).toHaveLength(4));
    expect(lines()[0]).toMatch(/^Something May Have Been Done/);
    fireEvent.click(screen.getByText("Something May Have Been Done").closest("button")!);
    fireEvent.click(await screen.findByRole("button", { name: /It Happened|Happened/ }));
    await waitFor(() => expect(lines()).toHaveLength(3));
    expect(hubState.settled).toEqual(["f1"]);
    // Opened again (a refresh, or the page after the Room): the source no longer holds it, and it does not come back.
    unmount();
    draw();
    await waitFor(() => expect(lines()).toHaveLength(3));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(lines()).toEqual(["File the Permit4 Days Late", "Renew the Tags1 Day Late", "Call the BankDue Today"]);
  });

  it("settled in the Room while this page stands: it is gone when the page is looked at again", async () => {
    hubState.flags = [flag("f1", "uncertain_effect")];
    draw();
    await waitFor(() => expect(lines()).toHaveLength(4));
    hubState.settled.push("f1");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await waitFor(() => expect(lines()).toHaveLength(3));
  });

  it("what an assistant raised about a thing that already has its line is that thing, said once", async () => {
    hubState.raised = [raise("task:t1"), raise("task:t2", "Duet"), raise("clash:e1+e2"), raise("event:e9")];
    draw({ above: ["clash:e1+e2"] });
    // Four raised: two are tasks with their own lines, one is the clash the page drew above. One is left, and it is one line.
    await waitFor(() => expect(lines()).toHaveLength(4));
    expect(lines()[0]).toBe("Your Assistants Flagged 1 ThingDot");
    expect(lines().filter((l) => l.startsWith("File the Permit"))).toHaveLength(1);
  });

  it("past the limit, what did not fit is counted on its own door; nothing is dropped", async () => {
    draw({ limit: 2 });
    await waitFor(() => expect(lines()).toHaveLength(2));
    expect(lines()).toEqual(["File the Permit4 Days Late", "Renew the Tags1 Day Late"]);
    expect(screen.getByText("All Tasks").closest("button")!.textContent).toBe("All Tasks1 More");
  });

  it("the page's opening sentence is handed the lead only when it is more pressing than his next task", async () => {
    const onLead = vi.fn();
    const { unmount } = draw({ onLead });
    await waitFor(() => expect(lines()).toHaveLength(3));
    expect(onLead).toHaveBeenLastCalledWith(null);
    unmount();
    hubState.flags = [flag("f1", "uncertain_effect")];
    draw({ onLead });
    await waitFor(() => expect(lines()).toHaveLength(4));
    expect(onLead.mock.calls.at(-1)![0]).toMatchObject({ title: "Something May Have Been Done" });
  });
});

// 10/10 ITEM 19 (Astra: "Render the same account from every Home entry. Same order, counts and actions."). His record sets the entries
// (the redesign, 23 December 2026): the app opens on the conversation, and Needs You is a page. So the two ways in are the mark beside
// its name, seen from the conversation, and the page itself.
describe("one count from every way in", () => {
  // What this list adds to the mark (`useWaiting` adds the open cards and the grant line, which this device counts for itself).
  function Mark() { return <output data-testid="mark">{useAsked() + (useListed() ?? 0)}</output>; }
  const mark = () => Number(screen.getByTestId("mark").textContent);
  const seed = () => { hubState.flags = [flag("f1", "uncertain_effect")]; hubState.raised = [raise("task:t1"), raise("event:e9")]; };
  const props = { tasks: TASKS, open: () => {}, owner: "user-1", hub: () => {}, more: () => {}, today: TODAY, above: ["clash:e1+e2"], also: 1 };

  it("behind the conversation the list draws nothing and the mark is already the page's number", async () => {
    seed();
    const behind = render(<><Mark /><Needs countOnly limit={0} {...props} /></>);
    // Three tasks, the flag, the one raised line (the other raised thing is a task with its own line), the clash and the parked line.
    await waitFor(() => expect(mark()).toBe(7));
    expect(lines()).toHaveLength(0);
    behind.unmount();
    render(<><Mark /><Needs limit={8} {...props} /></>);
    await waitFor(() => expect(lines()).toHaveLength(5));
    // The page: five lines here, plus the clash and the parked line it draws above them. The same seven.
    expect(mark()).toBe(7);
  });

  it("past the limit the mark still counts every line, shown or behind a door", async () => {
    seed();
    render(<><Mark /><Needs limit={1} {...props} /></>);
    await waitFor(() => expect(mark()).toBe(7));
    const behindDoors = [...document.querySelectorAll(".hg-line-door .detail")].map((d) => Number((d.textContent ?? "").replace(/\D/g, ""))).reduce((a, b) => a + b, 0);
    expect(lines().length + behindDoors + 2).toBe(7);
  });

  it("the same order whichever way he came", async () => {
    seed();
    const a = render(<><Needs limit={8} {...props} /></>);
    await waitFor(() => expect(lines()).toHaveLength(5));
    const first = lines();
    a.unmount();
    render(<><Needs limit={8} {...props} /></>);
    await waitFor(() => expect(lines()).toHaveLength(5));
    expect(lines()).toEqual(first);
  });
});
