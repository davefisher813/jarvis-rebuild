// @vitest-environment jsdom
// 10/10 ITEM 12 (Astra): "Ask Who owes me something this week? Include a client confirmation, a donor reply and a delegated job. Each
// opens its evidence in one tap. Drafting an email never counts as receiving an answer."
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useChat, usePeople, useTasks, useStore } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { readOwes, owesAnswer, commitmentsOf, readCommitment, type Records } from "./commitments";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { putComposeDraft } from "./composeDraft";
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { addDays, todayISO } from "../schedule/calendar";
import type { AIService } from "../ai/AIService";
import type { WorkItem } from "../hub/hubClient";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));
const hub = vi.hoisted(() => ({ overview: vi.fn() }));
vi.mock("../auth/supabaseClient", async (real) => ({ ...(await real<object>()), supabase: {} }));
vi.mock("../data/realtimeSync", async (real) => ({ ...(await real<object>()), wireRealtime: () => () => {} }));
vi.mock("../hub/hubClient", async (real) => ({ ...(await real<object>()), continuityOverview: hub.overview,
  agentHub: async () => ({ ok: true, value: { agents: [{ connection_id: "c-d", display_name: "Duet", status: "connected" }], room: [] } }),
  roomLadder: async () => ({ ok: true, value: { messages: [] } }), roomState: async () => ({ ok: true, value: { seats: [], flags: [] } }) }));

const TODAY = todayISO();
// A day that is always inside "this week": today itself (the week ends Sunday, and Sunday is its own last day).
const job = (over: Partial<WorkItem>): WorkItem => ({ id: "j1", title: "Draft the grant report", goal: "A first draft of the spring grant report", status: "in_progress", next_owner: "Duet", waiting_on: null,
  due_at: TODAY + "T17:00:00", safe_next: "Send the outline", held: false, blocked_by: [], uncertain: null, updated_at: new Date().toISOString(), ...over });

let tasks: ReturnType<typeof useTasks> | null = null, people: ReturnType<typeof usePeople> | null = null, chat: ReturnType<typeof useChat> | null = null, store: Store | null = null;
function Grab() { tasks = useTasks(); people = usePeople(); chat = useChat(); store = useStore(); return null; }
const goTo = vi.fn();
let n = 0, user = "";
const open = async () => {
  user = "owes-" + ++n;
  writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 });
  render(<NotesProvider userId={user} store={new Store(new InMemoryAdapter())}><Grab /><ChatFlow onOpen={goTo} /></NotesProvider>);
  await waitFor(() => expect(chat).not.toBeNull());
};
const waiting = () => new WaitingService(store!, user);
const type = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const card = async () => (await screen.findByText("Track This?")).closest("[role=group]") as HTMLElement;
const settle = (ms = 300) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

beforeEach(() => { cleanup(); tasks = null; chat = null; ai.available = false; ai.complete.mockReset(); ai.completeTurn.mockReset(); toast.show.mockReset(); goTo.mockReset(); localStorage.clear();
  hub.overview.mockReset().mockResolvedValue({ ok: true, value: { items: [], holds: [], rulings: [] } }); });

describe("the question is read, with its days", () => {
  it("who owes me, what I owe, what was handled", () => {
    expect(readOwes("Who owes me something this week?", "2026-03-11")).toEqual({ side: "owed", to: "2026-03-15", from: null, span: "This Week" });
    expect(readOwes("who owes me", "2026-03-11")).toEqual({ side: "owed", to: null, from: null, span: "" });
    expect(readOwes("what am I still waiting on today", "2026-03-11")?.to).toBe("2026-03-11");
    expect(readOwes("who hasn’t gotten back to me next week", "2026-03-11")).toMatchObject({ side: "owed", from: "2026-03-16", to: "2026-03-22" });
    expect(readOwes("what do I owe people this week", "2026-03-11")?.side).toBe("owe");
    expect(readOwes("what did I promise", "2026-03-11")?.side).toBe("owe");
    expect(readOwes("what got handled this week?", "2026-03-11")).toEqual({ side: "handled", from: "2026-03-09", to: "2026-03-15", span: "This Week" });
  });
  it("is not taken for a line that only sounds like it", () => {
    for (const l of ["who owes me money for the trip and how much", "I owe Kim a call", "waiting on the plumber", "who is Kim", "what do I owe on the car loan"]) expect(readOwes(l, "2026-03-11")).toBeNull();
  });
});

describe("one reading of three kinds of record", () => {
  const base: Records = {
    waiting: [
      { id: "w1", data: { title: "Confirmation of Thursday", waitingFor: "confirmation of Thursday", counterpartyDisplay: "Acme Co", status: "open", startedAt: "2026-03-09T10:00:00Z", dueOn: "2026-03-12" } },
      { id: "w2", data: { title: "Reply on the pledge", waitingFor: "a reply on the pledge", counterpartyDisplay: "Dana Park", status: "open", startedAt: "2026-03-02T10:00:00Z", followUpOn: "2026-03-10", threadId: "t-9" } },
      { id: "w3", data: { title: "Signed lease", waitingFor: "the signed lease", counterpartyDisplay: "Landlord", status: "open", startedAt: "2026-03-01T10:00:00Z" } },
      { id: "w4", data: { title: "Invoice", waitingFor: "the invoice", counterpartyDisplay: "Printer", status: "resolved", startedAt: "2026-03-01T10:00:00Z", resolvedAt: "2026-03-10T15:00:00", evidence: { kind: "reply", at: "2026-03-10T15:00:00" } } },
    ],
    tasks: [], people: [],
    jobs: [job({ due_at: "2026-03-13T17:00:00" }), job({ id: "j2", title: "Sign the form", next_owner: "Dave" }), job({ id: "j3", title: "Old one", status: "done" })],
  };
  it("who owes me this week: the client, the donor and the assistant's job, the late one first, each row its own record", () => {
    const a = owesAnswer({ side: "owed", to: "2026-03-15", from: null, span: "This Week" }, base, "2026-03-11");
    expect(a.text).toBe("3 Owed to You This Week · 1 Late · 1 More with No Date");
    expect(a.card!.rows.map((r) => [r.kind, r.id, r.label, r.when, r.sub])).toEqual([
      ["waiting", "w2", "a reply on the pledge", "Yesterday", "Dana Park · Late"],
      ["waiting", "w1", "confirmation of Thursday", "Tomorrow", "Acme Co"],
      ["job", "j1", "Draft the grant report", "Fri, Mar 13", "Duet"],
    ]);
  });
  it("a job that waits on him, or is done, is not one somebody owes him", () => {
    expect(commitmentsOf("owed", base, "2026-03-11").filter((c) => c.kind === "job").map((c) => c.id)).toEqual(["j1"]);
  });
  it("jobs that could not be read are said as unread, never as none", () => {
    expect(owesAnswer({ side: "owed", to: null, from: null, span: "" }, { ...base, jobs: null }, "2026-03-11").text).toContain("Your assistants’ jobs could not be read");
    expect(owesAnswer({ side: "owed", to: "2026-03-08", from: null, span: "Today" }, { ...base, waiting: [], jobs: null }, "2026-03-11").text).toBe("Nothing Owed to You Today · Your assistants’ jobs could not be read");
  });
  it("handled says what settled it", () => {
    expect(owesAnswer({ side: "handled", from: "2026-03-09", to: "2026-03-15", span: "This Week" }, base, "2026-03-11").card!.rows.map((r) => r.sub)).toEqual(["Printer · They Answered"]);
  });
});

describe("a commitment he mentions is only a suggestion", () => {
  it("reads who owes whom", () => {
    expect(readCommitment("Kim said she'd send the contract by Friday")).toMatchObject({ side: "owed", who: "Kim", what: "the contract by Friday" });
    expect(readCommitment("I'm waiting on Dana Park for the pledge letter")).toMatchObject({ side: "owed", who: "Dana Park", what: "the pledge letter" });
    expect(readCommitment("Acme owes me the signed agreement")).toMatchObject({ side: "owed", who: "Acme" });
    expect(readCommitment("I told Kim I'd send the roster Friday")).toMatchObject({ side: "owe", who: "Kim", what: "send the roster Friday" });
    expect(readCommitment("I owe Marco a call back tomorrow")).toMatchObject({ side: "owe", who: "Marco" });
  });
  it("leaves the rest alone", () => {
    for (const l of ["Kim said hi", "She said she'd send it Friday", "waiting on the plumber", "Did Kim say she'd send the contract?", "I told Kim about the trip", "dinner with Kim friday at 7"]) expect(readCommitment(l)).toBeNull();
  });
});

describe("Astra's pass test, in the conversation", () => {
  const seed = async () => {
    await open();
    const kim = await people!.create({ name: "Kim Lee", group: "friend" } as never);
    await act(async () => {
      await waiting().create({ title: "Confirmation of Thursday", waitingFor: "confirmation of Thursday", counterpartyDisplay: "Kim Lee", contactId: kim!, status: "open", startedAt: new Date().toISOString(), dueOn: TODAY, said: "Kim said she'd confirm Thursday by today" }, "w-client");
      await waiting().create({ title: "Reply on the pledge", waitingFor: "a reply on the pledge", counterpartyDisplay: "Dana Park", status: "open", startedAt: new Date().toISOString(), followUpOn: addDays(TODAY, -1), threadId: "t-9" }, "w-donor");
    });
    hub.overview.mockResolvedValue({ ok: true, value: { items: [job({})], holds: [], rulings: [],
      stages: { j1: [{ track: "software", reached: "tested", reached_at: "x", last: "verified", complete: false, failed: null,
        stages: [{ stage: "tested", outcome: "reached", evidence: "Outline sent, 3 sections", evidence_ref: null, by: "Duet", at: new Date().toISOString() }] }] } } });
  };

  it("names the client confirmation, the donor reply and the delegated job, and each opens what it rests on in one tap", async () => {
    await seed();
    await type("Who owes me something this week?");
    await screen.findByText("3 Owed to You This Week · 1 Late");
    const rows = document.querySelectorAll(".answer-card .answer-row");
    expect([...rows].map((r) => r.textContent)).toEqual(["Yesterdaya reply on the pledgeDana Park · Late", "Todayconfirmation of ThursdayKim Lee", "TodayDraft the grant reportDuet"]);

    // The client confirmation: one tap, and the sheet shows his own words, the thing it rests on.
    fireEvent.click(rows[1]!);
    let sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Confirmation of Thursday")).toBeInTheDocument();
    expect(within(sheet).getByText("“Kim said she'd confirm Thursday by today”")).toBeInTheDocument();
    expect(within(sheet).getByText("What You Said")).toBeInTheDocument();
    expect(within(sheet).getAllByText("Kim Lee").length).toBeGreaterThan(0);
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));

    // The donor reply was tracked from mail: the sheet says so, and that line is the door to the thread.
    fireEvent.click(document.querySelectorAll(".answer-card .answer-row")[0]!);
    sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("An Email")).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Where It Came From: An Email" }));
    expect(goTo).toHaveBeenCalledWith("waiting", "w-donor");

    // The delegated job: who has it, where it stands, and the proof on record.
    fireEvent.click(document.querySelectorAll(".answer-card .answer-row")[2]!);
    sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Duet")).toBeInTheDocument();
    expect(within(sheet).getByText("Being Worked On")).toBeInTheDocument();
    expect(within(sheet).getByText("Outline sent, 3 sections")).toBeInTheDocument();
  }, 30_000);

  it("a job with nothing on record says there is no proof yet", async () => {
    await seed();
    hub.overview.mockResolvedValue({ ok: true, value: { items: [job({})], holds: [], rulings: [] } });
    await type("who owes me");
    await screen.findByText(/^3 Owed to You/);
    fireEvent.click(document.querySelectorAll(".answer-card .answer-row")[2]!);
    expect(within(await screen.findByRole("dialog")).getByText("None on Record Yet")).toBeInTheDocument();
  });

  it("drafting an email never counts as receiving an answer", async () => {
    await seed();
    // He drafts a follow-up to the donor. The draft is kept; the thing he is waiting on is exactly as open as before.
    putComposeDraft({ to: "dana@example.org", subject: "Following up on the pledge", body: "Hi Dana, any word?" });
    await type("who owes me this week");
    await screen.findByText("3 Owed to You This Week · 1 Late");
    expect((await waiting().get("w-donor"))!.data.status).toBe("open");
    await type("what got handled this week");
    await screen.findByText("Nothing Handled This Week");
  });

  it("Handled is his word: it is kept with what settled it, shows under handled, and Undo reopens it", async () => {
    await seed();
    await type("who owes me");
    await screen.findByText(/^3 Owed to You/);
    fireEvent.click(document.querySelectorAll(".answer-card .answer-row")[1]!);
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Mark Handled" }));
    await waitFor(async () => expect((await waiting().get("w-client"))!.data.status).toBe("resolved"));
    expect((await waiting().get("w-client"))!.data.evidence).toMatchObject({ kind: "word" });
    expect(toast.show).toHaveBeenCalledWith(expect.objectContaining({ message: "Marked Handled", actionLabel: "Undo" }));
    await type("what got handled today");
    await screen.findByText("1 Handled Today");
    expect(document.querySelectorAll(".answer-card")[1]!.textContent).toContain("Kim Lee · You Said So");
    await act(async () => { await (toast.show.mock.calls.at(-1)![0] as { onAction: () => Promise<void> }).onAction(); });
    await settle();
    expect((await waiting().get("w-client"))!.data.status).toBe("open");
  }, 30_000);

  it("with no account to ask, the answer still comes from his own records", async () => {
    await seed();
    hub.overview.mockResolvedValue({ ok: false, code: "UNAVAILABLE" });
    await type("who owes me this week");
    await screen.findByText("2 Owed to You This Week · 1 Late · Your assistants’ jobs could not be read");
  });
});

describe("a suggestion is tracked only when he says so", () => {
  it("'Kim said she'd send the contract by Friday': a card, nothing kept; Track keeps it with his words and the day", async () => {
    await open();
    await people!.create({ name: "Kim Lee", group: "friend" } as never);
    await type("Kim said she'd send the contract by Friday");
    const c = await card();
    expect(c).toHaveTextContent("Waiting on Kim Lee");
    expect(c).toHaveTextContent("The Contract");
    expect(await waiting().list()).toHaveLength(0);
    fireEvent.click(within(c).getByRole("button", { name: "Track" }));
    await screen.findByText(/^Tracking: The Contract/);
    const [w] = await waiting().list();
    expect(w!.data).toMatchObject({ counterpartyDisplay: "Kim Lee", status: "open", said: "Kim said she'd send the contract by Friday", waitingFor: "The Contract" });
    expect(w!.data.dueOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(w!.data.dueOn! + "T12:00:00").getDay()).toBe(5);
    expect(await tasks!.listTasks()).toHaveLength(0);
  });

  it("Not Now keeps nothing and says so", async () => {
    await open();
    await type("Kim said she'd send the contract by Friday");
    fireEvent.click(within(await card()).getByRole("button", { name: "Not Now" }));
    await screen.findByText("Not tracked · Nothing saved");
    expect(await waiting().list()).toHaveLength(0);
    expect(await tasks!.listTasks()).toHaveLength(0);
  });

  it("'I told Kim I'd send the roster Friday' is something he owes: his own task, with her on it when exactly one contact fits", async () => {
    // Said on a Wednesday, so Friday is always inside this week. Read off the real clock it failed every Friday, and two days ahead failed every weekend.
    const wed = new Date(); wed.setDate(wed.getDate() + ((3 - wed.getDay() + 7) % 7)); wed.setHours(10, 0, 0, 0);
    vi.useFakeTimers({ toFake: ["Date"], now: wed });
    try {
      await open();
      const kim = await people!.create({ name: "Kim Lee", group: "friend" } as never);
      await type("I told Kim I'd send the roster Friday");
      const c = await card();
      expect(c).toHaveTextContent("You owe Kim Lee");
      fireEvent.click(within(c).getByRole("button", { name: "Track" }));
      await screen.findByText(/^Tracking: Send the Roster/);
      const [t] = await tasks!.listTasks();
      expect(t!.data).toMatchObject({ text: "Send the Roster", personId: kim });
      await type("what do I owe this week");
      await screen.findByText(/^1 You Owe This Week/);
    } finally { vi.useRealTimers(); }
  });

  it("two contacts fit the name: nobody is picked, the name stays as he said it", async () => {
    await open();
    await people!.create({ name: "Kim Lee", group: "friend" } as never); await people!.create({ name: "Kim Park", group: "friend" } as never);
    await type("I owe Kim the budget numbers tomorrow");
    const c = await card();
    expect(c).toHaveTextContent("You owe Kim");
    expect(c).not.toHaveTextContent("Kim Lee");
    fireEvent.click(within(c).getByRole("button", { name: "Track" }));
    await screen.findByText(/^Tracking: /);
    const [t] = await tasks!.listTasks();
    expect(t!.data.personId).toBeUndefined();
    expect(t!.data.owedTo).toBe("Kim");
    await type("what do I owe");
    await screen.findByText(/^1 You Owe/);
  });

  it("pasted words never raise the card", async () => {
    await open();
    await type("Kim said she'd send the contract by Friday\nand the deposit");
    await settle(600);
    expect(screen.queryByText("Track This?")).toBeNull();
  });
});
