// @vitest-environment jsdom
// AN ASSISTANT'S DELETE REQUEST ON THE AI HUB, END TO END AGAINST A FAKE SESSION (migration 0121, 2 January 2027). The order: "build the
// agent delete path so the 4 approved HAiGEN junk items can be cleaned out". His law: delete is never free and always a card. These hold
// that ONE card names every record; that nothing is deleted before the server's yes to his tap; that only a record still there under the
// name the assistant saw goes, through the pages' own delete, into the Trash; that what happened is settled on the request; and that Undo
// puts every one back under its own id, from this page or, after a refresh, from the Trash.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import HubFlow from "./HubFlow";
import { NotesProvider, useNotes, useTasks, useTrash } from "../data/NotesProvider";
import { hideToast, subscribeToast, resetToasts, type ToastState } from "../shared/toast";
import { titleCase } from "../shared/casing";
import type { AgentHub, ContinuityOverview, HubOverview, RoomJobs, RpcClient, WorkRequest } from "./hubClient";
import { DELETE_WORDS, checkDelete, deleteNames, deleteReceipt, readDeletePayload, readDeleteUndo, type DeleteDeps } from "./deleteRequest";
import { doneCard, waitingCard } from "./jobWords";
import { requestSubject } from "./WorkSection";

const NOW = new Date().toISOString();
const id = (n: number) => `21000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const T1 = id(1), T2 = id(2), REM = id(3), NOTE = id(4);
const ITEMS = [
  { id: T1, kind: "task", title: "Old test task" }, { id: T2, kind: "task", title: "Second test task" },
  { id: REM, kind: "reminder", title: "Test reminder" }, { id: NOTE, kind: "note", title: "Scratch note" },
];
const PAYLOAD = { items: ITEMS, reason: "Left over from testing" };
const overview: HubOverview = { ai: "ok", connections: [], projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [] };

function request(over: Partial<WorkRequest> = {}): WorkRequest {
  return {
    id: "rq-del", request_id: "astra-del-1", operation: "record.delete", payload: PAYLOAD, payload_hash: "d".repeat(64),
    work_item_id: null, work_title: null, agent: "Astra", reason: "Left over from testing", status: "pending", stale_reason: null,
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

let tasks: ReturnType<typeof useTasks> | null = null;
let notes: ReturnType<typeof useNotes> | null = null;
let trash: ReturnType<typeof useTrash> | null = null;
function Capture() { tasks = useTasks(); notes = useNotes(); trash = useTrash(); return null; }
let user = 0;
/** The app around the Hub, and his four records in it, before anything is opened. */
async function mount(client: RpcClient, room = false) {
  user += 1;
  render(<NotesProvider userId={`del-${user}-${Date.now()}`}><Capture />
    {room ? <HubFlow initialScreen="room" onBack={() => {}} client={client} /> : <HubFlow onBack={() => {}} client={client} />}
  </NotesProvider>);
  await tasks!.createTask("Old test task", {}, T1);
  await tasks!.createTask("Second test task", { done: true }, T2);
  await tasks!.createTask("Test reminder", { reminder: { time: "09:00" } }, REM);
  await notes!.createNote("Scratch note", "", [], undefined, NOTE);
}

const toasts: ToastState[] = [];
let stop = () => {};
beforeEach(() => { toasts.length = 0; stop = subscribeToast((t) => { if (t) toasts.push(t); }); });
afterEach(() => { stop(); resetToasts(); cleanup(); tasks = null; notes = null; trash = null; });

const fns = (calls: Array<{ fn: string }>) => calls.map((c) => c.fn);
const card = () => document.querySelector<HTMLElement>("[role=dialog]")!;
const del = () => card().querySelector<HTMLButtonElement>(".btn.destructive")!;
const line = (name: string) => within(card()).getByText(name).closest(".core-line") as HTMLElement;
const live = async () => ({
  t1: await tasks!.task(T1), t2: await tasks!.task(T2), rem: await tasks!.task(REM),
  note: await notes!.note(NOTE),
});
/** The row on the Hub, by the names it says. */
const openCard = async (name = "Old Test Task and 3 More") => {
  const row = await screen.findByText(name);
  fireEvent.click(row);
  await waitFor(() => expect(card()).toBeTruthy());
  return row;
};

describe("a delete request is one card naming every record", () => {
  it("waits on the Hub by name, and opens to each record under its kind, who asked and why", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] });
    await mount(client);
    const row = await openCard();
    expect(row.closest("[data-request]")?.textContent).toContain("Delete Things");
    expect(row.closest("[data-request]")?.textContent).toContain("Asked by Astra");
    await waitFor(() => expect(del().textContent).toBe("Delete 4"));
    expect(card().getAttribute("aria-label")).toBe("Delete 4 Things?");
    expect(card().querySelectorAll(".core-line")).toHaveLength(4);
    for (const [name, kind] of [["Old test task", "Task"], ["Second test task", "Task"], ["Test reminder", "Reminder"], ["Scratch note", "Note"]] as const) {
      expect(line(name).textContent).toContain(kind);
      expect(line(name).querySelector(".core-line-glyph, .row-ico, svg"), name).toBeTruthy();
    }
    expect(card().textContent).toContain(`Why: ${titleCase("Left over from testing")}`);
    expect(card().textContent).toContain("Asked by Astra");
    expect(card().textContent).toContain("They Wait in the Trash for 30 Days");
    // Two ways out, and neither is the delete: Close leaves it waiting, Not Now turns it down.
    expect(within(card()).getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: "Not Now" })).toBeInTheDocument();
    expect(card().querySelector(".sheet-handle")).toBeTruthy();
    // Reading the card asked the server nothing and changed nothing.
    expect(fns(calls)).not.toContain("request_decide");
    expect((await live()).t1?.text).toBe("Old test task");
  });

  it("his tap asks the server first, then moves all four to the Trash, settles what happened, and Undo puts each back under its own id", async () => {
    let atDecide: Awaited<ReturnType<typeof live>> | null = null;
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] });
    const spy: RpcClient = { rpc: async (fn, args) => { if (fn === "request_decide") atDecide = await live(); return client.rpc(fn, args); } };
    await mount(spy);
    await openCard();
    await waitFor(() => expect(del().textContent).toBe("Delete 4"));
    const before = await live();
    fireEvent.click(del());
    await waitFor(() => expect(fns(calls)).toContain("request_settle"));
    // The server was asked with the hash the card drew, and every record was still there when it was asked.
    expect(calls.find((c) => c.fn === "request_decide")!.args).toEqual({ p_request: "rq-del", p_decision: "approve", p_shown_hash: "d".repeat(64) });
    expect(atDecide!.t1 && atDecide!.t2 && atDecide!.rem && atDecide!.note && !atDecide!.note.deletedAt).toBeTruthy();
    expect(fns(calls).indexOf("request_decide")).toBeLessThan(fns(calls).indexOf("request_settle"));
    const now = await live();
    expect([now.t1, now.t2, now.rem]).toEqual([null, null, null]);
    expect(now.note?.deletedAt).toBeTruthy();
    // The way back is real: the tasks and the reminder are in the Trash, the note is in Recently Deleted.
    await waitFor(async () => expect((await trash!.list()).map((e) => e.id).sort()).toEqual([T1, T2, REM].sort()));
    expect((await notes!.listNotes()).some((n) => n.id === NOTE)).toBe(false);
    expect((await notes!.listNotes({ includeDeleted: true })).some((n) => n.id === NOTE)).toBe(true);
    const settle = calls.find((c) => c.fn === "request_settle")!;
    expect(settle.args.p_outcome).toBe("done");
    expect(settle.args.p_result).toEqual({
      receipt: "4 Deleted", skipped: [],
      undo: { kind: "undelete", items: [{ id: T1, kind: "task" }, { id: T2, kind: "task" }, { id: REM, kind: "reminder" }, { id: NOTE, kind: "note" }] },
    });
    // The sheet is closed before the toast, which a sheet would cover.
    expect(document.querySelector("[role=dialog]")).toBeNull();
    const undo = toasts.find((t) => t.actionLabel === "Undo")!;
    expect(undo.message).toBe("4 Deleted");
    // As the toast's own button does it: the toast leaves, then its action runs.
    hideToast(); undo.onAction!();
    await waitFor(() => expect(fns(calls)).toContain("request_undone"));
    const back = await live();
    expect(back.t1).toEqual(before.t1);
    expect(back.t2).toEqual(before.t2);
    expect(back.rem).toEqual(before.rem);
    expect(back.note?.title).toBe("Scratch note");
    expect(back.note?.deletedAt).toBeFalsy();
    await waitFor(() => expect(toasts.some((t) => t.message === "4 Restored")).toBe(true));
  });

  it("a record already gone, and one whose name changed, are said so and left alone; nothing is deleted in their place", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] });
    await mount(client);
    await tasks!.deleteTask(T1);
    await tasks!.editText(T2, "Keep this after all");
    const other = await tasks!.createTask("Old test task", {});
    await openCard();
    await waitFor(() => expect(del().textContent).toBe("Delete 2"));
    expect(line("Old test task").textContent).toContain("Already Gone");
    expect(line("Second test task").textContent).toContain("Changed Since It Was Asked");
    expect(card().getAttribute("aria-label")).toBe("Delete 4 Things?");
    fireEvent.click(del());
    await waitFor(() => expect(fns(calls)).toContain("request_settle"));
    const now = await live();
    expect(now.t2?.text).toBe("Keep this after all");
    expect(now.rem).toBeNull();
    expect(now.note?.deletedAt).toBeTruthy();
    // A task that only shares the name is not the record that was named.
    expect((await tasks!.task(other!))?.text).toBe("Old test task");
    const settle = calls.find((c) => c.fn === "request_settle")!;
    expect(settle.args.p_outcome).toBe("done");
    expect(settle.args.p_result).toMatchObject({ receipt: "2 Deleted · 2 Left Alone", skipped: [{ id: T1, why: "gone" }, { id: T2, why: "changed" }] });
    expect((settle.args.p_result as { undo: { items: unknown[] } }).undo.items).toEqual([{ id: REM, kind: "reminder" }, { id: NOTE, kind: "note" }]);
    expect(toasts.find((t) => t.actionLabel === "Undo")!.message).toBe("2 Deleted · 2 Left Alone");
  });

  it("a record that changes between his look and his tap is read again and left alone", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request({ payload: { items: [ITEMS[0]], reason: "Left over from testing" } })] });
    await mount(client);
    await openCard("Old Test Task");
    await waitFor(() => expect(del().textContent).toBe("Delete 1"));
    await tasks!.editText(T1, "Not junk any more");
    fireEvent.click(del());
    await waitFor(() => expect(fns(calls)).toContain("request_settle"));
    expect((await live()).t1?.text).toBe("Not junk any more");
    const settle = calls.find((c) => c.fn === "request_settle")!;
    // Nothing changed: the request is settled as overtaken by the record, with the words, and there is no Undo to offer.
    expect(settle.args).toMatchObject({ p_outcome: "changed", p_result: null, p_error: "Nothing Deleted · 1 Changed" });
    expect(toasts.some((t) => t.actionLabel === "Undo")).toBe(false);
    expect(toasts.some((t) => t.error && t.message === "Nothing Deleted · 1 Changed")).toBe(true);
  });

  it("a record that is not the kind it was called is never deleted: a reminder named as a task, a note's id named as a task, a bill", async () => {
    const BILL = id(9);
    const items = [{ id: REM, kind: "task", title: "Test reminder" }, { id: NOTE, kind: "task", title: "Scratch note" }, { id: T1, kind: "reminder", title: "Old test task" }, { id: BILL, kind: "task", title: "Power bill" }, { id: T2, kind: "note", title: "Second test task" }];
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request({ payload: { items, reason: "Left over from testing" } })] });
    await mount(client);
    await tasks!.recreateFrom({ text: "Power bill", category: "", done: false, bill: { amount: 40 } } as never, BILL);
    await openCard("Test Reminder and 4 More");
    await waitFor(() => expect(card().querySelectorAll(".core-line")).toHaveLength(5));
    expect(del()).toBeDisabled();
    expect(card().textContent).toContain("Nothing Here Can Be Deleted");
    fireEvent.click(del());
    await new Promise((r) => setTimeout(r, 30));
    expect(fns(calls)).not.toContain("request_decide");
    const now = await live();
    expect(now.t1 && now.t2 && now.rem && now.note && !now.note.deletedAt).toBeTruthy();
    expect(await tasks!.task(BILL)).toBeTruthy();
  });

  it("a server no deletes nothing, settles nothing, and the card says why", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] }, { request_decide: () => ({ error: "POLICY_NEVER" }) });
    await mount(client);
    await openCard();
    await waitFor(() => expect(del().textContent).toBe("Delete 4"));
    fireEvent.click(del());
    expect(await screen.findByText("Set to Never for This Assistant · Nothing Was Changed")).toBeInTheDocument();
    expect(fns(calls)).not.toContain("request_settle");
    const now = await live();
    expect(now.t1 && now.t2 && now.rem && now.note && !now.note.deletedAt).toBeTruthy();
    expect(await trash!.list()).toEqual([]);
  });

  it("a card the record has moved past says so and cannot be approved", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request({ stale_reason: "never" })] });
    await mount(client);
    await openCard();
    await waitFor(() => expect(card().querySelectorAll(".core-line")).toHaveLength(4));
    expect(card().textContent).toContain("Set to Never for This Assistant");
    expect(del()).toBeDisabled();
    fireEvent.click(del());
    await new Promise((r) => setTimeout(r, 30));
    expect(fns(calls)).not.toContain("request_decide");
    expect((await live()).t1).toBeTruthy();
  });

  it("Not Now turns it down and deletes nothing; Close leaves it waiting", async () => {
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request()] });
    await mount(client);
    await openCard();
    fireEvent.click(within(card()).getByRole("button", { name: "Close" }));
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(fns(calls)).not.toContain("request_decide");
    await openCard();
    fireEvent.click(within(card()).getByRole("button", { name: "Not Now" }));
    await waitFor(() => expect(calls.find((c) => c.fn === "request_decide")?.args).toMatchObject({ p_request: "rq-del", p_decision: "decline" }));
    expect(fns(calls)).not.toContain("request_settle");
    const now = await live();
    expect(now.t1 && now.t2 && now.rem && now.note && !now.note.deletedAt).toBeTruthy();
  });

  it("an ask the app cannot read is never a card that deletes", async () => {
    for (const payload of [{ items: [{ id: T1, kind: "event", title: "Old test task" }], reason: "x" }, { items: [], reason: "x" }, { items: ITEMS }, { items: [...ITEMS, ITEMS[0]], reason: "x" }, { items: ITEMS, reason: "x", all: true }, null]) {
      expect(readDeletePayload(payload)).toBeNull();
    }
    const { client, calls } = rig({ items: [], holds: [], rulings: [], requests: [request({ payload: { items: [{ id: T1, kind: "event", title: "Old test task" }], reason: "x" }, work_title: "Clean out" })] });
    await mount(client);
    await openCard("Clean Out");
    expect(card().textContent).toContain("This Ask Cannot Be Read");
    expect(del()).toBeDisabled();
    fireEvent.click(del());
    await new Promise((r) => setTimeout(r, 30));
    expect(fns(calls)).not.toContain("request_decide");
    expect((await live()).t1).toBeTruthy();
  });
});

describe("a delete request in the Room and after a refresh", () => {
  const hub: AgentHub = { agents: [], room: [] };
  const roomRig = (jobs: RoomJobs) => rig({ items: [], holds: [], rulings: [], requests: jobs.waiting }, { agent_hub_overview: () => hub, room_jobs: () => jobs });

  it("the Room's card says how many and which, and its chip opens the full card instead of deleting", async () => {
    const { client, calls } = roomRig({ waiting: [request()], settled: [], at: NOW });
    await mount(client, true);
    expect(await screen.findByText("Delete 4 Things")).toBeInTheDocument();
    expect(screen.getByText("“Old test task”, “Second test task”, “Test reminder”, “Scratch note”")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    await waitFor(() => expect(del().textContent).toBe("Delete 4"));
    expect(fns(calls)).not.toContain("request_decide");
    expect((await live()).t1).toBeTruthy();
  });

  it("a done job keeps its Undo in the record: on a fresh page it restores from the Trash, under the same ids", async () => {
    const result = { receipt: "3 Deleted · 1 Already Gone", skipped: [{ id: T2, why: "gone" }], undo: { kind: "undelete", items: [{ id: T1, kind: "task" }, { id: REM, kind: "reminder" }, { id: NOTE, kind: "note" }] } };
    const { client, calls } = roomRig({ waiting: [], settled: [request({ status: "done", settled_at: NOW, decided_at: NOW, result })], at: NOW });
    await mount(client, true);
    const before = await live();
    // What the approval did on another page: the pages' own delete, into the Trash.
    await tasks!.deleteTask(T1); await tasks!.deleteTask(REM); await notes!.trashNote(NOTE);
    await waitFor(async () => expect((await trash!.list()).length).toBe(2));
    expect(await screen.findByText("Deleted 3 Things")).toBeInTheDocument();
    expect(screen.getByText("1 Already Gone")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(fns(calls)).toContain("request_undone"));
    const back = await live();
    expect(back.t1).toEqual(before.t1);
    expect(back.rem).toEqual(before.rem);
    expect(back.note?.deletedAt).toBeFalsy();
    await waitFor(() => expect(toasts.some((t) => t.message === "3 Restored")).toBe(true));
  });

  it("an Undo that cannot put one back says so and leaves the job done", async () => {
    const result = { receipt: "1 Deleted", skipped: [], undo: { kind: "undelete", items: [{ id: id(77), kind: "task" }] } };
    const { client, calls } = roomRig({ waiting: [], settled: [request({ status: "done", settled_at: NOW, decided_at: NOW, result, payload: { items: [{ id: id(77), kind: "task", title: "Long gone" }], reason: "x" } })], at: NOW });
    await mount(client, true);
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(toasts.some((t) => t.error && t.message === "0 Restored · 1 Could Not Be Restored")).toBe(true));
    expect(fns(calls)).not.toContain("request_undone");
  });

  it("approved and never settled: the records say what went, and nothing is run again", async () => {
    const unsettled = request({ status: "approved", decided_at: NOW });
    const a = rig({ items: [], holds: [], rulings: [], requests: [], unsettled: [unsettled] });
    await mount(a.client);
    // Every record is still there: it was not made, and it is not made now.
    await waitFor(() => expect(a.calls.find((c) => c.fn === "request_settle")?.args).toMatchObject({ p_outcome: "failed", p_error: "Not made: the page closed first" }));
    const now = await live();
    expect(now.t1 && now.t2 && now.rem && now.note && !now.note.deletedAt).toBeTruthy();
    const deps: DeleteDeps = { tasks: tasks!, notes: notes!, trash: trash! };
    await tasks!.deleteTask(T1); await notes!.trashNote(NOTE);
    expect(await checkDelete(readDeletePayload(PAYLOAD)!, deps)).toEqual({ outcome: "done", result: { receipt: "2 Gone Before the Page Closed · 2 Left Alone" } });
    expect((await live()).t2).toBeTruthy();
    // A record that cannot be read is not called gone: it is looked at again later.
    const blind: DeleteDeps = { ...deps, tasks: { ...deps.tasks, task: async () => { throw new Error("offline"); }, deleteTask: deps.tasks.deleteTask.bind(deps.tasks), recreateFrom: deps.tasks.recreateFrom.bind(deps.tasks) } };
    expect(await checkDelete(readDeletePayload(PAYLOAD)!, blind)).toBeNull();
  });
});

describe("the words", () => {
  it("a receipt is two fragments at most, and says what was left and why when it is one thing", () => {
    const c = { deleted: 0, gone: 0, changed: 0, unread: 0, failed: 0 };
    expect(deleteReceipt({ ...c, deleted: 4 })).toBe("4 Deleted");
    expect(deleteReceipt({ ...c, deleted: 3, gone: 1 })).toBe("3 Deleted · 1 Already Gone");
    expect(deleteReceipt({ ...c, deleted: 1, changed: 2 })).toBe("1 Deleted · 2 Changed");
    expect(deleteReceipt({ ...c, deleted: 1, unread: 1, failed: 1 })).toBe("1 Deleted · 2 Not Deleted");
    expect(deleteReceipt({ ...c, deleted: 1, gone: 1, changed: 1 })).toBe("1 Deleted · 2 Left Alone");
    expect(deleteReceipt({ ...c, gone: 4 })).toBe("Nothing Deleted · 4 Already Gone");
    for (const w of [DELETE_WORDS.keeps, DELETE_WORDS.none, DELETE_WORDS.bad, DELETE_WORDS.unreached, DELETE_WORDS.working, DELETE_WORDS.notUndone(1, 2), DELETE_WORDS.title(1), DELETE_WORDS.act(2)]) {
      expect(w).not.toMatch(/—|\.\.\./);
    }
    expect(DELETE_WORDS.title(1)).toBe("Delete 1 Thing?");
    expect(DELETE_WORDS.title(4)).toBe("Delete 4 Things?");
  });

  it("the Hub's row, the Room's cards and the stored Undo read the same record", () => {
    expect(requestSubject(request())).toBe("Old test task and 3 More");
    expect(deleteNames({ items: [ITEMS[0]], reason: "x" })).toBe("Old test task");
    expect(waitingCard(request()).lines[0]).toBe("Delete 4 Things");
    expect(waitingCard(request()).act).toBe("Review");
    const done = doneCard(request({ status: "done", settled_at: NOW, result: { receipt: "3 Deleted · 1 Already Gone", skipped: [{ id: T2, why: "gone" }], undo: { kind: "undelete", items: [{ id: T1, kind: "task" }] } } }));
    expect(done.lines[0]).toBe("Deleted 3 Things");
    expect(done.state).toEqual({ text: "1 Already Gone" });
    expect(done.undo).toEqual({ kind: "undelete", items: [{ id: T1, kind: "task" }] });
    // An Undo is only ever ids of the three kinds: anything else is no Undo.
    for (const bad of [null, { kind: "undelete", items: [] }, { kind: "undelete", items: [{ id: T1, kind: "event" }] }, { kind: "undelete", items: [{ id: "x", kind: "task" }] }, { kind: "delete_task", id: T1 }]) expect(readDeleteUndo(bad)).toBeNull();
    expect(doneCard(request({ status: "undone", settled_at: NOW, result: { receipt: "4 Deleted", skipped: [] } })).undo).toBeNull();
  });
});
