// @vitest-environment jsdom
// AN AGENT'S REQUEST ON THE AI HUB, END TO END AGAINST A FAKE SESSION (the agent layer, Phase 3, migration 0076). Dave's ruling of
// 18 December: an agent never writes; it asks, and his tap on the card decides. These hold what each tap SENDS (request_decide with the
// hash the card drew, then request_settle with what the write did), that the write is made only after the server's yes, that it lands
// with its source and an Undo that reports back, and that a card the record has moved past cannot be approved.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import HubFlow from "./HubFlow";
import { NotesProvider, useTasks } from "../data/NotesProvider";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";
import type { HubOverview, RpcClient, WorkRequest, ContinuityOverview } from "./hubClient";
import { agentCard, asked, landed } from "../chat/tools/agentRequests";

const NOW = new Date().toISOString();
const today = new Date();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const DUE = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3));

const overview: HubOverview = { ai: "ok", connections: [], projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [] };

function request(over: Partial<WorkRequest> = {}): WorkRequest {
  return {
    id: "rq1", request_id: "astra-1", operation: "task.create", payload: { text: "Book the hotel", due: DUE }, payload_hash: "h".repeat(64),
    work_item_id: "w1", work_title: "Summer trip", agent: "Astra", reason: "The rate goes up Friday", status: "pending", stale_reason: null,
    created_at: NOW, expires_at: NOW, decided_at: null, settled_at: null, result: null, failure: null, ...over,
  };
}

type Fn = (args: Record<string, unknown>) => unknown;
function rig(work: ContinuityOverview, over: Record<string, Fn> = {}) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const table: Record<string, Fn> = {
    hub_overview: () => overview,
    decision_dependencies_check: () => ({ suggested: 0 }),
    continuity_overview: () => work,
    request_decide: (a) => a.p_decision === "decline" ? { id: a.p_request, status: "declined" } : { ...request(), status: "approved" },
    request_settle: (a) => ({ ...request(), status: a.p_outcome === "done" ? "done" : a.p_outcome === "failed" ? "failed" : "stale" }),
    request_undone: (a) => ({ id: a.p_request, status: "undone" }),
    ...over,
  };
  const client: RpcClient = { rpc: async (fn, args) => { calls.push({ fn, args: args ?? {} }); const f = table[fn]; return f ? { data: f(args ?? {}), error: null } : { data: null, error: { message: "no such function" } }; } };
  return { client, calls };
}

let tasksRef: ReturnType<typeof useTasks> | null = null;
function Capture() { tasksRef = useTasks(); return null; }
let user = 0;
function mount(client: RpcClient) {
  user += 1;
  render(<NotesProvider userId={`req-${user}-${Date.now()}`}><Capture /><HubFlow onBack={() => {}} client={client} /></NotesProvider>);
}

const toasts: ToastState[] = [];
let stop = () => {};
beforeEach(() => { toasts.length = 0; stop = subscribeToast((t) => { if (t) toasts.push(t); }); });
afterEach(() => { stop(); resetToasts(); cleanup(); tasksRef = null; });

const sheetSave = () => document.querySelector<HTMLButtonElement>(".sheet-bar-save")!;
const fns = (calls: Array<{ fn: string }>) => calls.map((c) => c.fn);

describe("an agent's request waits on his card", () => {
  it("leads Waiting on You in its own words, and opens to the exact change, who asked, the work and why", async () => {
    const { client } = rig({ items: [], holds: [], rulings: [], requests: [request()] });
    mount(client);
    const row = await screen.findByText("Book the Hotel");
    expect(row.closest("[data-request]")?.textContent).toContain("Add a Task");
    expect(row.closest("[data-request]")?.textContent).toContain("Asked by Astra");
    fireEvent.click(row);
    await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
    const sheet = document.querySelector(".form-sheet")!;
    expect(sheet.textContent).toContain("Your Call");
    expect(sheet.textContent).toContain("Summer Trip");
    expect(sheet.textContent).toMatch(/Due /);
    expect(sheet.textContent).toContain("Why: The Rate Goes Up Friday");
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
  });

  it("M076: the alternative is one plain line under the why, only when the request carries one, and Approve never runs it", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request({ alternative: "I will ask again next week" })] });
    mount(client);
    fireEvent.click(await screen.findByText("Book the Hotel"));
    await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
    const sheet = document.querySelector(".form-sheet")!, text = sheet.textContent ?? "";
    expect(text).toContain("Otherwise: I Will Ask Again Next Week");
    expect(text.indexOf("Why: The Rate Goes Up Friday")).toBeLessThan(text.indexOf("Otherwise: "));
    // Words only: nothing in the sheet acts on them.
    expect(Array.from(sheet.querySelectorAll("button")).some((b) => /otherwise|ask again/i.test(b.textContent ?? ""))).toBe(false);
    fireEvent.click(sheetSave());
    await waitFor(() => expect(fns(calls)).toContain("request_settle"));
    expect(calls.find((c) => c.fn === "request_decide")!.args).toEqual({ p_request: "rq1", p_decision: "approve", p_shown_hash: "h".repeat(64) });
    // The payload's one task is made, and nothing was made of the alternative's words.
    expect((await tasksRef!.listTasks()).map((t) => t.data.text)).toEqual(["Book the hotel"]);
  });

  it("M076: a request with no alternative, or from a server without 0108, draws no such line", async () => {
    for (const over of [{}, { alternative: null }, { alternative: "   " }] as Partial<WorkRequest>[]) {
      const { client } = rig({ items: [], holds: [], rulings: [], requests: [request(over)] });
      mount(client);
      fireEvent.click(await screen.findByText("Book the Hotel"));
      await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
      expect(document.querySelector(".form-sheet")!.textContent).not.toContain("Otherwise");
      cleanup();
    }
  });

  it("Approve asks the server with the hash the card drew, then makes the task with its source, reports done, and Undo reports back", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] });
    mount(client);
    fireEvent.click(await screen.findByText("Book the Hotel"));
    await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
    fireEvent.click(sheetSave());
    await waitFor(() => expect(fns(calls)).toContain("request_settle"));
    const decide = calls.find((c) => c.fn === "request_decide")!;
    expect(decide.args).toEqual({ p_request: "rq1", p_decision: "approve", p_shown_hash: "h".repeat(64) });
    expect(fns(calls).indexOf("request_decide")).toBeLessThan(fns(calls).indexOf("request_settle"));
    const settle = calls.find((c) => c.fn === "request_settle")!;
    expect(settle.args.p_outcome).toBe("done");
    expect((settle.args.p_result as { receipt: string }).receipt).toMatch(/Book the hotel/i);
    const made = (await tasksRef!.listTasks()).find((t) => t.data.text === "Book the hotel")!;
    expect(made.data.due).toBe(DUE);
    expect(made.data.source).toMatchObject({ type: "agent", ref: "rq1" });
    const undo = toasts.find((t) => t.actionLabel === "Undo")!;
    expect(undo).toBeTruthy();
    undo.onAction!();
    await waitFor(() => expect(fns(calls)).toContain("request_undone"));
    expect((await tasksRef!.listTasks()).some((t) => t.data.text === "Book the hotel")).toBe(false);
  });

  it("a server no changes nothing: no task, no settle, and the card says why", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] }, { request_decide: () => ({ error: "APPROVAL_EXPIRED" }) });
    mount(client);
    fireEvent.click(await screen.findByText("Book the Hotel"));
    await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
    fireEvent.click(sheetSave());
    expect(await screen.findByText("Its Seven Days Ran Out · Nothing Was Changed")).toBeInTheDocument();
    expect(fns(calls)).not.toContain("request_settle");
    expect((await tasksRef!.listTasks()).length).toBe(0);
  });

  // 0094 (10/10 item 08): he set this assistant's asks to Never while its card waited.
  it("a card under Never says so, cannot be approved, and a server that answers Never changes nothing", async () => {
    const a = rig({ items: [], holds: [], rulings: [], requests: [request({ stale_reason: "never" })] });
    mount(a.client);
    const row = await screen.findByText("Book the Hotel");
    expect(row.closest("[data-request]")?.querySelector(".fact.warn")?.textContent).toBe("Set to Never for This Assistant");
    fireEvent.click(row);
    await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
    expect(sheetSave().className).toMatch(/dim/);
    fireEvent.click(sheetSave());
    expect(fns(a.calls)).not.toContain("request_decide");
    cleanup();
    // The tier turned between the list being read and his tap: the server's own no.
    const b = rig({ items: [], holds: [], rulings: [], requests: [request()] }, { request_decide: () => ({ error: "POLICY_NEVER", stale_reason: "never" }) });
    mount(b.client);
    fireEvent.click(await screen.findByText("Book the Hotel"));
    await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
    fireEvent.click(sheetSave());
    expect(await screen.findByText(/Set to Never for This Assistant/)).toBeInTheDocument();
    expect(fns(b.calls)).not.toContain("request_settle");
    expect((await tasksRef!.listTasks()).length).toBe(0);
  });

  it("Decline sends a decline and writes nothing", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] });
    mount(client);
    fireEvent.click(await screen.findByText("Book the Hotel"));
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    await waitFor(() => expect(calls.find((c) => c.fn === "request_decide")?.args.p_decision).toBe("decline"));
    expect((await tasksRef!.listTasks()).length).toBe(0);
    await waitFor(() => expect(toasts.map((t) => t.message)).toContain("Declined"));
  });

  it("a stale request says why in the key's warn colour and cannot be approved", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request({ stale_reason: "ruling" })] });
    mount(client);
    const row = await screen.findByText("Book the Hotel");
    expect(row.closest("[data-request]")?.querySelector(".fact.warn")?.textContent).toBe("A Newer Ruling Came First");
    fireEvent.click(row);
    await waitFor(() => expect(sheetSave().textContent).toBe("Add Task"));
    expect(sheetSave().className).toMatch(/dim/);
    fireEvent.click(sheetSave());
    expect(fns(calls)).not.toContain("request_decide");
  });
});

describe("a change to a task is drawn against the task as it is now", () => {
  it("a task that moved since the agent saw it cannot be approved", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [] });
    mount(client);
    await waitFor(() => expect(tasksRef).not.toBeNull());
    const id = (await tasksRef!.createTask("Call the plumber", { due: DUE }))!;
    const card = agentCard("task.update", { task_id: id, basis: { text: "Call the electrician" }, change: { due: null } }, await tasksRef!.task(id), "rq2");
    expect(card).toEqual({ ok: false, why: "changed" });
    const fine = agentCard("task.update", { task_id: id, basis: { text: "Call the plumber", due: DUE }, change: { due: null } }, await tasksRef!.task(id), "rq2");
    expect(fine.ok && fine.content.kind === "update_task" && fine.content.change).toEqual({ due: null });
    expect(agentCard("task.update", { task_id: id, basis: {}, change: { done: true } }, null, "rq2")).toEqual({ ok: false, why: "gone" });
    expect(fns(calls)).not.toContain("request_decide");
  });
});

describe("a tap the page never reported is checked against the record, never run again", () => {
  it("settles done when the task is there and not done when it is not", async () => {
    const there = request({ id: "rqA", status: "approved", payload: { text: "Renew the passport" } });
    const missing = request({ id: "rqB", status: "approved", payload: { text: "Order the cake" } });
    const { client, calls } = rig({ items: [], holds: [], rulings: [], unsettled: [there, missing] });
    user += 1;
    const uid = `req-unsettled-${Date.now()}`;
    const view = render(<NotesProvider userId={uid}><Capture /></NotesProvider>);
    await waitFor(() => expect(tasksRef).not.toBeNull());
    await tasksRef!.createTask("Renew the passport", { source: { type: "agent", ref: "rqA", ts: Date.now() } });
    view.rerender(<NotesProvider userId={uid}><Capture /><HubFlow onBack={() => {}} client={client} /></NotesProvider>);
    await waitFor(() => expect(calls.filter((c) => c.fn === "request_settle")).toHaveLength(2));
    const out = Object.fromEntries(calls.filter((c) => c.fn === "request_settle").map((c) => [c.args.p_request, c.args.p_outcome]));
    expect(out).toEqual({ rqA: "done", rqB: "failed" });
    expect(fns(calls)).not.toContain("request_decide");
    expect((await tasksRef!.listTasks()).filter((t) => t.data.text === "Order the cake")).toHaveLength(0);
  });

  it("landed reads a change to a task: made, or moved on", () => {
    const c = asked("task.update", { task_id: "t1", basis: { text: "A" }, change: { priority: "high" } }, "rq");
    expect(landed(c, { task: { text: "A", priority: "high" } as never })).toBe("yes");
    expect(landed(c, { task: { text: "A" } as never })).toBe("changed");
    expect(landed(c, { task: null })).toBe("changed");
  });
});
