// @vitest-environment jsdom
// 10/10 ITEM 09 (Astra): "Move a session, notify the client and watch for a reply. Reject the move and no false notice goes out. Then
// allow the move and break mail. Show Moved · Message unsent. Retrying sends once and leaves the calendar alone."
//
// Run in the real conversation. HIS RECORD GOVERNS THE MESSAGE: nothing in chat sends mail ("a send is never the agent's: it ends in
// the composer"), so the message step is a draft parked for Compose, and the plan says "not sent" until he sends it himself.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, usePeople, useSchedule, useStore, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { readPlan, standing, tellWords } from "./plan";
import { powerKey, type Power } from "./power";
import { writeMirror } from "../data/SettingsService";
import { takeComposeDraft } from "./composeDraft";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { addDays, todayISO } from "../schedule/calendar";
import type { AIService } from "../ai/AIService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));

let sched: ReturnType<typeof useSchedule> | null = null, people: ReturnType<typeof usePeople> | null = null, store: ReturnType<typeof useStore> = null, tasks: ReturnType<typeof useTasks> | null = null;
function Grab() { sched = useSchedule(); people = usePeople(); store = useStore(); tasks = useTasks(); return null; }
let n = 0, user = "";
const TOMORROW = addDays(todayISO(), 1);
const open = async (power: Partial<Power>, email: string | null = "kim@example.com") => {
  user = "plan-" + ++n;
  writeMirror(powerKey(user), { value: power, updatedAt: 0 });
  render(<NotesProvider userId={user}><Grab /><ChatFlow /></NotesProvider>);
  await waitFor(() => expect(sched).not.toBeNull());
  let id = "", kim = "";
  await act(async () => {
    id = (await sched!.createEvent("Session with Kim", { date: TOMORROW, start: "10:00" }))!;
    kim = await people!.create({ name: "Kim Lee", ...(email ? { email } : {}) } as never) as unknown as string;
  });
  return { id, kim };
};
const type = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const card = (name = "Approval Required") => screen.findByRole("group", { name });
const start = async (id: string) => (await sched!.event(id))?.start;
const waiting = () => new WaitingService(store!, user).list();
const LINE = "Move my session with Kim to 11, let her know and watch for a reply";

beforeEach(() => { cleanup(); sched = null; ai.available = false; toast.show.mockReset(); localStorage.clear(); });

describe("a line read into ordered steps", () => {
  it("reads a change, a message about it and a watch, in that order", () => {
    expect(readPlan(LINE, todayISO())).toEqual([{ kind: "change", change: { kind: "move", query: "session with Kim", when: "11" } }, { kind: "tell", who: null }, { kind: "watch" }]);
    expect(readPlan("cancel team practice and tell Marco", todayISO())).toEqual([{ kind: "change", change: { kind: "cancel", query: "team practice" } }, { kind: "tell", who: "Marco" }]);
    expect(readPlan("Move the session with Kim to 11am then notify the client, and tell me when she replies", todayISO())!.map((s) => s.kind)).toEqual(["change", "tell", "watch"]);
  });
  it.each([
    "move my session with Kim to 11",                      // one thing: the reader it always had
    "move my session with Kim to 11 and buy milk",         // a second thing the plan has no step for
    "let Kim know and move my session to 11",              // no change first: nothing for the message to be about
    "move my session with Kim to 11 and watch for a reply", // a watch with no message to answer
    "move my session with Kim to 11, tell her, tell Marco", // two messages
    "move my session with Kim to 11 and tell me",
    "should I move my session with Kim to 11 and tell her?",
  ])("is not a plan: %s", (line) => expect(readPlan(line, todayISO())).toBeNull());
  it("says where a plan stands from its steps' own states", () => {
    const steps = readPlan(LINE, todayISO())!;
    expect(standing(steps, ["done", "failed", "held"])).toBe("Moved · Message unsent · Reply not watched");
    expect(standing(steps, ["refused", "held", "held"])).toBe("Not moved · Message unsent · Reply not watched");
    expect(standing(steps, ["done", "done", "done"])).toBe("Moved · Message drafted, not sent · Watching for the reply");
    expect(tellWords("Kim", "Session with Kim", { kind: "move", was: "Fri 10:00 AM", now: "Fri 11:00 AM" }).body).toContain("is moving to Fri 11:00 AM, from Fri 10:00 AM.");
  });
});

describe("Astra's pass test, in the conversation", () => {
  it("shows one summary, then each protected step asks on its own card with its exact change", async () => {
    const { id } = await open({ eventMove: "ask" });
    await type(LINE);
    const first = await card();
    expect(first).toHaveTextContent("Move Session with Kim?");
    expect(first).toHaveTextContent("10:00 AM to");
    expect(first).toHaveTextContent("11:00 AM");
    expect(screen.getByText(/^3 Steps · Each Waits on the One Before/)).toHaveTextContent("1. Move Session with Kim to");
    expect(screen.getByText(/^3 Steps/)).toHaveTextContent("2. Draft a message to Kim Lee · You send it");
    expect(screen.getByText(/^3 Steps/)).toHaveTextContent("3. Watch for Kim’s reply");
    // Nothing has happened yet: one approval is for one step.
    expect(await start(id)).toBe("10:00");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    const second = await card();
    await waitFor(() => expect(second).toHaveTextContent("Watch for a Reply?"));
    expect(await start(id)).toBe("11:00");
    expect(await waiting()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    await screen.findByText("Moved · Message drafted, not sent · Watching for the reply");
    const draft = takeComposeDraft();
    expect(draft).toMatchObject({ to: "kim@example.com", subject: "Session with Kim is moving" });
    expect(draft!.body).toContain("Hi Kim,");
    expect((await waiting()).map((w) => w.data.counterpartyDisplay)).toEqual(["Kim Lee"]);
  });

  it("reject the move and no false notice goes out", async () => {
    const { id } = await open({ eventMove: "ask" });
    await type(LINE);
    await card();
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    await screen.findByText(/^Not moved · Message unsent · Reply not watched/);
    expect(await start(id)).toBe("10:00");
    expect(takeComposeDraft()).toBeNull();
    expect(await waiting()).toHaveLength(0);
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    expect(screen.queryByText(/Hi Kim/)).toBeNull();
  });

  it("allow the move and break mail: Moved · Message unsent; a retry drafts once and leaves the calendar alone", async () => {
    const { id } = await open({ eventMove: "free" });
    // Mail broken: this phone will not keep the draft.
    const real = Storage.prototype.setItem;
    const broke = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (/compose/i.test(k)) throw new Error("quota");
      return real.call(this, k, v);
    });
    await type(LINE);
    await screen.findByText(/^Moved · Message unsent · Reply not watched/);
    expect(await start(id)).toBe("11:00");
    expect(takeComposeDraft()).toBeNull();
    expect(await waiting()).toHaveLength(0);
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    // He moves the event by hand meanwhile? No: left as the plan put it. Mail works again, and he taps Try Again.
    broke.mockRestore();
    const moves = vi.spyOn(sched!, "editTime");
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    fireEvent.click(await screen.findByRole("button", { name: "Watch" }));
    await screen.findByText("Moved · Message drafted, not sent · Watching for the reply");
    expect(moves).not.toHaveBeenCalled();
    expect(await start(id)).toBe("11:00");
    expect(screen.getAllByText(/^Draft for Kim Lee · Not sent/)).toHaveLength(1);
    expect(takeComposeDraft()!.body).toContain("is moving to");
    expect(await waiting()).toHaveLength(1);
  });

  it("a contact with no email holds the message and the watch, and says why", async () => {
    const { id } = await open({ eventMove: "free" }, null);
    await type(LINE);
    expect(await screen.findByText(/^Moved · Message unsent · Reply not watched/)).toHaveTextContent("Kim Lee has no email on file · Add one and try again");
    expect(await start(id)).toBe("11:00");
    expect(await waiting()).toHaveLength(0);
  });

  it("an event moved again before the retry is not written about from memory", async () => {
    const { id } = await open({ eventMove: "free" }, null);
    await type(LINE);
    await screen.findByText(/^Moved · Message unsent/);
    await act(async () => { await sched!.editTime(id, "14:00"); });
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    await screen.findByText(/The event changed since · Check it first/);
    expect(takeComposeDraft()).toBeNull();
    expect(await start(id)).toBe("14:00");
  });

  it("set to Never, the move is refused and every step after it is held", async () => {
    const { id } = await open({ eventMove: "never" });
    await type(LINE);
    await screen.findByText(/^Not moved · Message unsent · Reply not watched/);
    expect(await start(id)).toBe("10:00");
    expect(takeComposeDraft()).toBeNull();
  });

  it("nobody to tell is asked about before anything moves", async () => {
    const { id } = await open({ eventMove: "free" });
    await type("Move my session with Kim to 11 and tell Zed");
    await screen.findByText("Who should hear about it? · Nothing changed");
    expect(await start(id)).toBe("10:00");
  });

  it("undoing a move he already wrote to her about offers a correction draft, and sends nothing", async () => {
    const { id } = await open({ eventMove: "free" });
    await type("Move my session with Kim to 11 and let her know");
    await screen.findByText("Moved · Message drafted, not sent");
    takeComposeDraft();
    const undo = toast.show.mock.calls.map((c) => c[0] as { actionLabel?: string; onAction?: () => unknown }).filter((t) => t.actionLabel === "Undo").at(-1)!;
    await act(async () => { await undo.onAction!(); await new Promise((r) => setTimeout(r, 300)); });
    await screen.findByText(/^If you sent Kim the first message, a correction is ready · You send it/);
    expect(await start(id)).toBe("10:00");
    expect(takeComposeDraft()).toMatchObject({ to: "kim@example.com", subject: "Session with Kim, no change after all" });
  });

  // DOT'S FOLLOW-UP (24 December 2026): a reminder said in the same breath is not about the move, so nothing that happens to the move
  // takes it away from him.
  const WITH = LINE.replace(" and watch for a reply", " and remind me tomorrow at 9am to bring the contract");
  const reminders = async () => (await tasks!.listTasks()).filter((t) => t.data.reminder);
  // HIS OWN WORDS SAVE AT ONCE (Dave, 26 December 2026: "It was asking me to sign off and approve ... but I was still speaking"). Until that
  // day each of these waited on the reminder's own card, and Not Now on it left the move alone. A reminder he types has no card now.
  const noCard = () => expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();

  it("the move fails and the reminder is still his: held steps are the ones that hang on it", async () => {
    const { id } = await open({ eventMove: "free" });
    vi.spyOn(sched!, "editTime").mockRejectedValue(new Error("server"));
    await type(WITH);
    await screen.findByText(/^3 Steps · The Reminder Waits on Nothing/);
    await screen.findByText(/^Not moved · Message unsent/);
    await screen.findByText(/^Reminder saved: Bring the Contract/);
    noCard();
    expect(await start(id)).toBe("10:00");
    expect(takeComposeDraft()).toBeNull();
    expect(await reminders()).toHaveLength(1);
  });

  it("the move refused, and the event not found, each leave the reminder standing", async () => {
    await open({ eventMove: "never" });
    await type(WITH);
    await screen.findByText(/^Not moved/);
    await screen.findByText(/^Reminder saved/);
    noCard();
    expect(await reminders()).toHaveLength(1);
    cleanup(); sched = null;
    await open({ eventMove: "free" });
    await type("Move my yoga class to 11 and remind me tomorrow at 9am to bring the contract");
    await screen.findByText("I can’t find that on your calendar · Nothing changed");
    await screen.findByText(/^Reminder saved/);
    noCard();
    expect(await reminders()).toHaveLength(1);
  });

  it("a retry of the message never saves the reminder twice, and the reminder is saved with no card beside a move that stands", async () => {
    const { id } = await open({ eventMove: "free" }, null);
    await type(WITH);
    await screen.findByText(/^Moved · Message unsent/);
    await screen.findByText(/^Reminder saved/);
    noCard();
    fireEvent.click(await screen.findByRole("button", { name: "Try Again" }));
    await waitFor(() => expect(screen.getAllByText(/^Moved · Message unsent/)).toHaveLength(2));
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    expect(await reminders()).toHaveLength(1);
    cleanup(); sched = null;
    const two = await open({ eventMove: "free" });
    await type(WITH);
    await screen.findByText("Moved · Message drafted, not sent");
    await screen.findByText(/^Reminder saved/);
    noCard();
    expect(await start(two.id)).toBe("11:00");
    expect(await reminders()).toHaveLength(1);
    expect(id).not.toBe("");
  });

  it.each(["Move my session with Kim to 11 and remind me when she replies", "Move my session with Kim to 11 and remind me to call her"])("is left to the reader it had: %s", (l) => expect(readPlan(l, todayISO())).toBeNull());

  it("runs the same with the AI on: the model is not asked to do what the app can", async () => {
    ai.available = true;
    const { id } = await open({ eventMove: "free" });
    await type("Move my session with Kim to 11 and let her know");
    await screen.findByText("Moved · Message drafted, not sent");
    // The draft never wears the green Done of a finished action: nothing has been sent.
    expect((await screen.findByText(/^Draft for Kim Lee · Not sent/)).closest(".chat-row")!.querySelector(".fact.good")).toBeNull();
    expect(ai.complete).not.toHaveBeenCalled();
    expect(ai.completeTurn).not.toHaveBeenCalled();
    expect(await start(id)).toBe("11:00");
  });
});
