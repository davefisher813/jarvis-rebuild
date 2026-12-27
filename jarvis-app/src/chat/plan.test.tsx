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

// THE TEAM'S DECEMBER 22 AGREEMENT, BUILT ON DAVE'S ORDER (26 December 2026): "a parent card for the outcome Dave wants, one child record per job,
// each with its own permission, order and receipt ... if the first fails, the dependent one is blocked and says so ... retry retries only the failed
// step". What stood here was one line that said where the plan stood ("Moved · Message unsent · Reply not watched"); every step has its own now.
/** The plan as he reads it: how far it is, then every step's own line. */
const plan = () => screen.findByRole("group", { name: "Plan" });
describe("Astra's pass test, in the conversation", () => {
  it("shows one plan, then each protected step asks on its own card with its exact change", async () => {
    const { id } = await open({ eventMove: "ask" });
    await type(LINE);
    const first = await card();
    expect(first).toHaveTextContent("Move Session with Kim?");
    expect(first).toHaveTextContent("10:00 AM to");
    expect(first).toHaveTextContent("11:00 AM");
    // What waits says what it is and that it is next, in his order.
    expect(await plan()).toHaveTextContent(/0 of 3 Done.*Move Session with Kim\?.*Message to Kim Lee\s*Next.*Reply from Kim Lee\s*Next/);
    // Nothing has happened yet: one approval is for one step.
    expect(await start(id)).toBe("10:00");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    // One yes was for one step. He said to watch for the reply in the same line, so that is his own word and is kept as it stands; the message is only
    // ever written for him to send.
    await waitFor(async () => expect(await plan()).toHaveTextContent("2 Done"));
    expect(await plan()).toHaveTextContent("Message Ready, Not Sent");
    expect(await plan()).toHaveTextContent("Draft for Kim Lee · Not sent");
    expect(await start(id)).toBe("11:00");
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
    await waitFor(async () => expect(await plan()).toHaveTextContent("2 Not Done"));
    expect(await plan()).toHaveTextContent(/Not Moved · Nothing Changed.*Message to Kim Lee · Not Done\s*Waits on Step 1 · Session with Kim.*Reply from Kim Lee · Not Done/);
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
    await waitFor(async () => expect(await plan()).toHaveTextContent("1 of 3 Done"));
    expect(await plan()).toHaveTextContent(/Moved Session with Kim, Now.*Message to Kim Lee\s*The draft could not be saved on this phone.*Reply from Kim Lee · Not Done/);
    expect(await start(id)).toBe("11:00");
    expect(takeComposeDraft()).toBeNull();
    expect(await waiting()).toHaveLength(0);
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    // He moves the event by hand meanwhile? No: left as the plan put it. Mail works again, and he taps Try Again.
    broke.mockRestore();
    const moves = vi.spyOn(sched!, "editTime");
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    // The step that failed goes again, and the one that was waiting on it follows. What stands is left alone.
    await waitFor(async () => expect(await plan()).toHaveTextContent("Message Ready, Not Sent"));
    await waitFor(async () => expect(await plan()).toHaveTextContent("2 Done"));
    expect(moves).not.toHaveBeenCalled();
    expect(await start(id)).toBe("11:00");
    expect(screen.getAllByText(/^Draft for Kim Lee · Not sent/)).toHaveLength(1);
    expect(takeComposeDraft()!.body).toContain("is moving to");
    expect(await waiting()).toHaveLength(1);
  });

  it("a contact with no email holds the message and the watch, and says why", async () => {
    const { id } = await open({ eventMove: "free" }, null);
    await type(LINE);
    await waitFor(async () => expect(await plan()).toHaveTextContent("Kim Lee has no email on file · Add one and try again"));
    expect(await plan()).toHaveTextContent("Reply from Kim Lee · Not Done");
    expect(await start(id)).toBe("11:00");
    expect(await waiting()).toHaveLength(0);
  });

  it("an event moved again before the retry is not written about from memory", async () => {
    const { id } = await open({ eventMove: "free" }, null);
    await type(LINE);
    await waitFor(async () => expect(await plan()).toHaveTextContent("Kim Lee has no email on file"));
    await act(async () => { await sched!.editTime(id, "14:00"); });
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    await screen.findByText(/The event changed since · Check it first/);
    expect(takeComposeDraft()).toBeNull();
    expect(await start(id)).toBe("14:00");
  });

  it("set to Never, the move is refused and every step after it is held", async () => {
    const { id } = await open({ eventMove: "never" });
    await type(LINE);
    await waitFor(async () => expect(await plan()).toHaveTextContent("3 Not Done"));
    expect(await plan()).toHaveTextContent("Moving Events From Chat Is Set to Never · Change It in AI Permissions");
    expect(await start(id)).toBe("10:00");
    expect(takeComposeDraft()).toBeNull();
    // It names the setting, and the way to it is on the line ("Just don't give me problems without solutions").
    fireEvent.click(screen.getByRole("button", { name: "Open AI Permissions" }));
    expect(await screen.findByRole("button", { name: /^Never/ })).toBeInTheDocument();
  });

  it("nobody to tell is asked about before anything moves", async () => {
    const { id } = await open({ eventMove: "free" });
    await type("Move my session with Kim to 11 and tell Zed");
    expect(await screen.findByRole("group", { name: "Question" })).toHaveTextContent("Who Should Hear About It?");
    expect(await start(id)).toBe("10:00");
  });

  it("undoing a move he already wrote to her about offers a correction draft, and sends nothing", async () => {
    const { id } = await open({ eventMove: "free" });
    await type("Move my session with Kim to 11 and let her know");
    await waitFor(async () => expect(await plan()).toHaveTextContent("Message Ready, Not Sent"));
    takeComposeDraft();
    // A finished step is one line; a tap opens it, with its own Undo.
    fireEvent.click(screen.getByRole("button", { name: /^Moved Session with Kim/ }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Undo" })); await new Promise((r) => setTimeout(r, 300)); });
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
    await waitFor(async () => expect(await plan()).toHaveTextContent("1 of 3 Done"));
    expect(await plan()).toHaveTextContent(/Message to Kim Lee · Not Done.*Saved: Bring the Contract/);
    noCard();
    expect(await start(id)).toBe("10:00");
    expect(takeComposeDraft()).toBeNull();
    expect(await reminders()).toHaveLength(1);
  });

  it("the move refused, and the event not found, each leave the reminder standing", async () => {
    await open({ eventMove: "never" });
    await type(WITH);
    await waitFor(async () => expect(await plan()).toHaveTextContent("1 of 3 Done"));
    expect(await plan()).toHaveTextContent("Saved: Bring the Contract");
    noCard();
    expect(await reminders()).toHaveLength(1);
    cleanup(); sched = null;
    await open({ eventMove: "free" });
    await type("Move my yoga class to 11 and remind me tomorrow at 9am to bring the contract");
    await screen.findByText("I can’t find that on your calendar · Nothing changed");
    await screen.findByText(/^Saved: Bring the Contract/);
    noCard();
    expect(await reminders()).toHaveLength(1);
  });

  it("a retry of the message never saves the reminder twice, and the reminder is saved with no card beside a move that stands", async () => {
    const { id } = await open({ eventMove: "free" }, null);
    await type(WITH);
    await waitFor(async () => expect(await plan()).toHaveTextContent("2 of 3 Done"));
    expect(await plan()).toHaveTextContent("Saved: Bring the Contract");
    noCard();
    fireEvent.click(await screen.findByRole("button", { name: "Try Again" }));
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(await plan()).toHaveTextContent("2 of 3 Done");
    expect(screen.queryByRole("group", { name: "Approval Required" })).toBeNull();
    expect(await reminders()).toHaveLength(1);
    cleanup(); sched = null;
    const two = await open({ eventMove: "free" });
    await type(WITH);
    await waitFor(async () => expect(await plan()).toHaveTextContent("Message Ready, Not Sent"));
    await waitFor(async () => expect(await plan()).toHaveTextContent("Saved: Bring the Contract"));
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
    // The draft is never counted as done: nothing has been sent.
    await waitFor(async () => expect(await plan()).toHaveTextContent("Message Ready, Not Sent"));
    expect(await plan()).not.toHaveTextContent(/Both Done|All 2 Done/);
    expect(ai.complete).not.toHaveBeenCalled();
    expect(ai.completeTurn).not.toHaveBeenCalled();
    expect(await start(id)).toBe("11:00");
  });
});
