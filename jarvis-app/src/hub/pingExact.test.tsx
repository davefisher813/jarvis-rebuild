// @vitest-environment jsdom
// A TAPPED ALERT OPENS THE EXACT THING (27 December 2026, line 27 of his list). The shell opens the place; these hold what the place does
// with the thing the alert named (push/pingOwed.ts): the Room goes to that message and marks it, the Hub opens that question's or that
// request's own sheet, and a thing that is gone or could not be read is said in one line with the place open behind it.
// Against a fake session, like the Hub's other tests: what is read, in what order, is what is held.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import HubFlow from "./HubFlow";
import { NotesProvider } from "../data/NotesProvider";
import { subscribeToast, resetToasts, type ToastState } from "../shared/toast";
import type { AgentHub, ContinuityOverview, HubAgent, HubOverview, RoomMessage, RpcClient, WorkQuestion, WorkRequest } from "./hubClient";
import { OWED_MS, clearOwedThing, oweThing, owedThing } from "../push/pingOwed";
import { PING_WORDS } from "../push/pingTarget";

const NOW = new Date().toISOString();
const M1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", M2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", GONE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9";
const Q1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1", R1 = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";

const overview: HubOverview = { ai: "ok", connections: [], projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [] };
const agent: HubAgent = {
  connection_id: "c1", display_name: "Dot", status: "connected", rhythm: { every: "day", at: "09:00" }, timezone: "UTC",
  policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "ask" },
  last_checkin_at: NOW, next_due_at: NOW, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 },
};
const msg = (id: string, body: string): RoomMessage => ({ id, from: "Dot", from_kind: "agent", from_connection: "c1", to: "owner", to_connection: null, to_name: null, work_item_id: null, body, at: NOW });
const first = msg(M1, "Morning"), pinged = msg(M2, "Practice moved to five");
const question: WorkQuestion = {
  id: Q1, work_item_id: null, asked_by: "Dot", decision_maker: "dave", question: "which bus do we book?",
  alternatives: [{ key: "a", label: "the early one" }, { key: "b", label: "the late one" }],
  recommendation: null, delay_cost: null, deadline: null, fallback: null, blocked_work: [], status: "delivered", answer_key: null, overdue: false,
};
const request: WorkRequest = {
  id: R1, request_id: "dot-1", operation: "task.create", payload: { text: "Book the hotel" }, payload_hash: "h".repeat(64),
  work_item_id: null, work_title: null, agent: "Dot", reason: "The rate goes up Friday", status: "pending", stale_reason: null,
  created_at: NOW, expires_at: NOW, decided_at: null, settled_at: null, result: null, failure: null,
};
const board = (over: Partial<ContinuityOverview> = {}): ContinuityOverview => ({ items: [], holds: [], rulings: [], ...over });

type Fn = (args: Record<string, unknown>) => unknown;
function rig(over: Record<string, Fn> = {}) {
  const calls: string[] = [];
  const table: Record<string, Fn> = {
    hub_overview: () => overview,
    decision_dependencies_check: () => ({ suggested: 0 }),
    agent_hub_overview: (): AgentHub => ({ agents: [agent], room: [first, pinged] }),
    continuity_overview: () => board({ questions: [question], requests: [request] }),
    question_seen: (a) => ({ question_id: a.p_question, marked: true }),
    ...over,
  };
  const client: RpcClient = { rpc: async (fn, args) => { calls.push(fn); const f = table[fn]; return f ? { data: f(args ?? {}), error: null } : { data: null, error: { message: "no such function" } }; } };
  return { client, calls };
}

let user = 0;
const mount = (client: RpcClient, room: boolean) => {
  user += 1;
  return render(<NotesProvider userId={`exact-${user}-${Date.now()}`}>
    {room ? <HubFlow front={{ onConnect: () => {} }} initialScreen="room" onBack={() => {}} client={client} roomPollMs={3_600_000} /> : <HubFlow onBack={() => {}} client={client} />}
  </NotesProvider>);
};
const marked = () => [...document.querySelectorAll(".chat-row-found")].map((e) => e.getAttribute("data-mid"));

const toasts: ToastState[] = [];
let stop = () => {};
beforeEach(() => { toasts.length = 0; clearOwedThing(); stop = subscribeToast((t) => { if (t) toasts.push(t); }); });
afterEach(() => { stop(); resetToasts(); cleanup(); clearOwedThing(); });

describe("a message: the Room goes to it and marks it", () => {
  it("opened from the alert (the app was closed, or behind): the line the alert named wears the conversation's own mark, and no other", async () => {
    const { client } = rig();
    oweThing({ kind: "message", id: M2 });
    mount(client, true);
    await waitFor(() => expect(marked()).toEqual([M2]));
    expect(document.querySelector(`[data-mid="${M2}"] > .chat-bubble`)?.textContent).toContain("Practice moved to five");
    expect(owedThing(), "taken: it is on the screen").toBeNull();
    expect(toasts).toEqual([]);
  });
  it("the Room already open and in front: the tap is heard and the Room goes to it without being opened again", async () => {
    const { client } = rig();
    mount(client, true);
    await screen.findByText("Practice moved to five");
    expect(marked()).toEqual([]);
    act(() => oweThing({ kind: "message", id: M1 }));
    await waitFor(() => expect(marked()).toEqual([M1]));
    expect(owedThing()).toBeNull();
  });
  it("the Room on the screen is older than the alert: it is read once more, and then goes to the message", async () => {
    let reads = 0;
    const { client, calls } = rig({ agent_hub_overview: () => ({ agents: [agent], room: ++reads === 1 ? [first] : [first, pinged] }) });
    mount(client, true);
    await screen.findByText("Morning");
    expect(screen.queryByText("Practice moved to five")).toBeNull();
    const before = calls.filter((c) => c === "agent_hub_overview").length;
    act(() => oweThing({ kind: "message", id: M2 }));
    await waitFor(() => expect(marked()).toEqual([M2]));
    expect(calls.filter((c) => c === "agent_hub_overview").length, "one read for it, not a loop").toBe(before + 1);
    expect(toasts).toEqual([]);
  });
  it("a message that is not in the Room: the Room is open, one line says so, and nothing is marked", async () => {
    const { client } = rig();
    oweThing({ kind: "message", id: GONE });
    mount(client, true);
    await waitFor(() => expect(toasts.map((t) => t.message)).toEqual([PING_WORDS.gone.message]));
    expect(toasts[0]!.error, "gone is a fact, not a failure").toBeFalsy();
    expect(await screen.findByText("Practice moved to five"), "never a blank page").toBeInTheDocument();
    expect(marked()).toEqual([]);
    expect(owedThing()).toBeNull();
  });
  it("a Room that cannot be read: one line says so with Try Again, and Try Again reads it and goes to the message", async () => {
    let down = true;
    const { client } = rig({ agent_hub_overview: () => (down ? { error: "UNAVAILABLE" } : { agents: [agent], room: [first, pinged] }) });
    oweThing({ kind: "message", id: M2 });
    mount(client, true);
    await waitFor(() => expect(toasts.some((t) => t.message === PING_WORDS.unread.message)).toBe(true));
    const said = toasts.find((t) => t.message === PING_WORDS.unread.message)!;
    expect(said).toMatchObject({ error: true, actionLabel: "Try Again" });
    expect(marked()).toEqual([]);
    down = false;
    act(() => said.onAction!());
    await waitFor(() => expect(marked()).toEqual([M2]));
  });
  it("a tap from long ago is let go: a Room opened later does not jump by itself", async () => {
    const { client } = rig();
    oweThing({ kind: "message", id: M2 }, Date.now() - OWED_MS - 1);
    mount(client, true);
    await screen.findByText("Practice moved to five");
    await new Promise((r) => setTimeout(r, 30));
    expect(marked()).toEqual([]);
    expect(toasts).toEqual([]);
  });
});

describe("a question or a request: its own sheet opens on the Hub", () => {
  it("a question opens as its sheet, with its exact choices, and is marked seen", async () => {
    const { client, calls } = rig();
    oweThing({ kind: "question", id: Q1 });
    mount(client, false);
    const sheet = await waitFor(() => { const s = document.querySelector(".form-sheet"); expect(s).not.toBeNull(); return s!; });
    expect(sheet.querySelector(`[data-question="${Q1}"]`)).not.toBeNull();
    expect(sheet.textContent).toContain("The Early One");
    expect(calls).toContain("question_seen");
    expect(owedThing()).toBeNull();
    expect(toasts).toEqual([]);
  });
  it("the Hub already open: the tap is heard and the question's sheet opens over it", async () => {
    const { client } = rig();
    mount(client, false);
    await screen.findByText("Which Bus Do We Book?");
    expect(document.querySelector(".form-sheet")).toBeNull();
    act(() => oweThing({ kind: "question", id: Q1 }));
    await waitFor(() => expect(document.querySelector(`.form-sheet [data-question="${Q1}"]`)).not.toBeNull());
  });
  it("a request opens as its own card, with the exact change and who asked", async () => {
    const { client } = rig();
    oweThing({ kind: "request", id: R1 });
    mount(client, false);
    const sheet = await waitFor(() => { const s = document.querySelector(".form-sheet"); expect(s).not.toBeNull(); return s!; });
    await waitFor(() => expect(sheet.textContent).toContain("Book the Hotel"));
    expect(sheet.textContent).toContain("Why: The Rate Goes Up Friday");
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
    expect(owedThing()).toBeNull();
  });
  it("nothing is answered, approved or declined by the tap", async () => {
    const { client, calls } = rig();
    oweThing({ kind: "request", id: R1 });
    mount(client, false);
    await waitFor(() => expect(document.querySelector(".form-sheet")).not.toBeNull());
    expect(calls.filter((c) => /decide|settle|answer|ack|stage/.test(c))).toEqual([]);
  });
  it("answered or decided since: the Hub is open, one line says so, and no sheet opens", async () => {
    for (const kind of ["question", "request"] as const) {
      toasts.length = 0;
      const { client } = rig({ continuity_overview: () => board() });
      oweThing({ kind, id: kind === "question" ? Q1 : R1 });
      const page = mount(client, false);
      await waitFor(() => expect(toasts.map((t) => t.message)).toEqual([PING_WORDS.gone[kind]]));
      expect(toasts[0]!.error).toBeFalsy();
      expect(document.querySelector(".form-sheet")).toBeNull();
      expect(screen.getByRole("tab", { name: "Agents" }), "the Hub, never a blank page").toBeInTheDocument();
      page.unmount(); resetToasts();
    }
  });
  it("the Hub cannot be read: one line says so with Try Again, and Try Again opens the sheet", async () => {
    let down = true;
    const { client } = rig({ continuity_overview: () => (down ? { error: "UNAVAILABLE" } : board({ questions: [question] })) });
    oweThing({ kind: "question", id: Q1 });
    mount(client, false);
    await waitFor(() => expect(toasts.some((t) => t.message === PING_WORDS.unread.question)).toBe(true));
    const said = toasts.find((t) => t.message === PING_WORDS.unread.question)!;
    expect(said).toMatchObject({ error: true, actionLabel: "Try Again" });
    down = false;
    act(() => said.onAction!());
    await waitFor(() => expect(document.querySelector(`.form-sheet [data-question="${Q1}"]`)).not.toBeNull());
  });
  it("the Room beside the conversation leaves a question for the Hub, and trouble is left for Needs You", async () => {
    const { client } = rig();
    oweThing({ kind: "question", id: Q1 });
    mount(client, true);
    await screen.findByText("Practice moved to five");
    expect(owedThing()).toMatchObject({ kind: "question", id: Q1 });
    cleanup();
    oweThing({ kind: "trouble", id: Q1 });
    mount(client, false);
    await screen.findByRole("tab", { name: "Agents" });
    await new Promise((r) => setTimeout(r, 30));
    expect(owedThing()).toMatchObject({ kind: "trouble" });
    expect(toasts).toEqual([]);
  });
});
