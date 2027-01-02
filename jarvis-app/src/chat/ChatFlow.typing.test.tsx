// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";

// DAVE'S RECORDING, 23 DECEMBER 2026: "This chat is EXTREMELY glitchy too." Every key searched his records and drew a line above the box, so the
// thread jumped under his thumbs. And what he reported came back as "nothing I can do" and two task cards.
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
const room = vi.hoisted(() => ({ hub: vi.fn(), post: vi.fn(), ladder: vi.fn(), signals: new Map<string, () => void>() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
vi.mock("../auth/supabaseClient", async (real) => ({ ...(await real<object>()), supabase: {
  channel: () => ({
    on: (_event: string, { table }: { table: string }, cb: () => void) => { room.signals.set(table, cb); },
    subscribe: () => {},
  }),
  removeChannel: () => {},
} }));
vi.mock("../data/realtimeSync", async (real) => ({ ...(await real<object>()), wireRealtime: () => () => {} }));
vi.mock("../hub/hubClient", async (real) => ({ ...(await real<object>()), agentHub: room.hub, roomPostOnce: room.post, roomLadder: room.ladder, roomState: async () => ({ ok: true, value: { seats: [], flags: [] } }) }));

const AGENTS = [["c-a", "Alfred CLI"], ["c-c", "Claude"], ["c-d", "Dot"]].map(([connection_id, display_name]) => ({ connection_id, display_name, status: "connected" }));
let said: object[] = [];
/** One of his agents writes in the Room, `sec` seconds from now. */
const speaks = (id: string, from: string, conn: string, body: string, sec = 1) => { said = [...said, { id, from, from_kind: "agent", from_connection: conn, to: "everyone", to_connection: null, to_name: null, work_item_id: null, body, at: new Date(Date.now() + sec * 1000).toISOString() }]; };
const back = () => act(async () => { document.dispatchEvent(new Event("visibilitychange")); await vi.advanceTimersByTimeAsync(300); });
let reads = 0, hold = false;
class Counted extends InMemoryAdapter {
  override listForUser(...a: Parameters<InMemoryAdapter["listForUser"]>) { reads++; return super.listForUser(...a); }
  override create(...a: Parameters<InMemoryAdapter["create"]>) { return hold ? new Promise<never>(() => {}) : super.create(...a); }
}
let tasks!: ReturnType<typeof useTasks>;
function Grab() { tasks = useTasks(); return null; }
const start = async () => {
  render(<NotesProvider userId="typing" store={new Store(new Counted())}><Grab /><ChatFlow /></NotesProvider>);
  await act(async () => { await tasks.createTask("Update the insurance docs"); });
};
const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const send = async (text: string) => {
  fireEvent.change(box(), { target: { value: text } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
};
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const thread = () => document.querySelector(".chat-thread")!;

beforeEach(() => {
  hold = false;
  room.signals.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  ai.complete.mockReset().mockResolvedValue("ok"); ai.completeTurn.mockReset().mockResolvedValue({ text: "ok", toolCalls: [] });
  room.hub.mockReset().mockImplementation(async () => ({ ok: true, value: { agents: AGENTS, room: said } }));
  room.post.mockReset().mockImplementation(async (_c: unknown, body: string, to: string | null) => ({ ok: true, value: { id: "ask-" + room.post.mock.calls.length, at: new Date().toISOString(), body, to } }));
  room.ladder.mockReset().mockResolvedValue({ ok: true, value: { messages: [] } });
  said = [];
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("typing touches nothing but the box", () => {
  it("reads no record, moves no line and puts nothing above the box, key by key", async () => {
    await start();
    await send("what's due today");
    await wait(1_500);
    reads = 0;
    let moved = 0;
    const seen = new MutationObserver((m) => { moved += m.length; });
    seen.observe(thread(), { childList: true, subtree: true, characterData: true, attributes: true });
    const words = "update the insurance docs before";
    for (let i = 1; i <= words.length; i++) { fireEvent.change(box(), { target: { value: words.slice(0, i) } }); await wait(60); }
    await wait(600);
    seen.disconnect();
    expect([reads, moved]).toEqual([0, 0]);
    expect(document.body.textContent).not.toContain("Related Records");
    expect(box()).toHaveValue(words);
  });

  it("draws what he said the moment he sends it, once, before any save comes back", async () => {
    await start();
    hold = true;
    fireEvent.change(box(), { target: { value: "what's due today" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(thread().textContent).toContain("what's due today");
    expect(box()).toHaveValue("");
    hold = false;
    await wait(3_000);
    expect(thread().textContent!.split("what's due today")).toHaveLength(2);
  });
});

describe("a problem he reports goes to his team", () => {
  it("posts his own words to the Room, says so, and offers no task", async () => {
    await start();
    await send("This chat is EXTREMELY glitchy too");
    await wait(500);
    expect(room.post).toHaveBeenCalledTimes(1);
    expect(room.post.mock.calls[0]!.slice(1, 3)).toEqual(["This chat is EXTREMELY glitchy too", null]);
    expect(thread().textContent).toContain("Sent to your whole team");
    expect([ai.complete.mock.calls.length, ai.completeTurn.mock.calls.length]).toEqual([0, 0]);
    expect(await tasks.listTasks()).toHaveLength(1);
  });

  // It waits on its own line and goes by itself (Dave, 26 December 2026: "it is never dropped and never faked as done"; no "try again" to be told).
  it("never says it went when it did not", async () => {
    room.post.mockResolvedValue({ ok: false });
    await start();
    await send("This chat is EXTREMELY glitchy too");
    await wait(500);
    expect(thread().textContent).toContain("I can’t reach them right now · It goes by itself as soon as I can");
    expect(thread().textContent).not.toContain("Sent to");
    expect(screen.getByRole("button", { name: "Take It Back" })).toBeInTheDocument();
    // It is through again: the same words go, once, and only then does the line say so.
    room.post.mockResolvedValue({ ok: true, value: { id: "m-late", at: new Date().toISOString() } });
    await wait(5_000);
    expect(thread().textContent).toContain("Sent to your whole team");
    expect(thread().querySelectorAll("[data-mid]")).toHaveLength(2);
  });

  it("sends nothing of his own life there", async () => {
    await start();
    await send("There's a problem with my car");
    await wait(500);
    expect(room.post).not.toHaveBeenCalled();
  });
});

// His chat of 23 December 2026, 8:47 PM, line by line.
describe("the front door knows his team", () => {
  it("sends Wait for Alfred to Alfred with what it was about, says it landed only when it did, and brings the answer back once", async () => {
    await start();
    ai.complete.mockResolvedValue("Want me to save template workouts and fast logging as tasks?");
    ai.completeTurn.mockResolvedValue({ text: "Want me to save template workouts and fast logging as tasks?", toolCalls: [] });
    await send("What would make a great workout app for coaches and clients?");
    await wait(1_000);
    expect(thread().textContent).toContain("Want me to save template workouts");
    const asked = ai.complete.mock.calls.length + ai.completeTurn.mock.calls.length;
    await send("Wait for Alfred");
    await wait(500);
    expect(room.post).toHaveBeenCalledTimes(1);
    expect(room.post.mock.calls[0]![2]).toBe("c-a");
    expect(room.post.mock.calls[0]![1]).toMatch(/^Wait for Alfred\n\n[\s\S]*Want me to save template workouts and fast logging as tasks\?/);
    expect(thread().textContent).toContain("Sent to Alfred");
    expect(thread().textContent).not.toContain("Alfred has it");
    expect(ai.complete.mock.calls.length + ai.completeTurn.mock.calls.length).toBe(asked);
    room.ladder.mockResolvedValue({ ok: true, value: { messages: [{ id: "ask-1", at: "", to: [{ name: "Alfred CLI", seat: "", state: "acknowledged" }] }] } });
    await act(async () => { room.signals.get("agent_checkin")!(); });
    expect(thread().textContent).toContain("Alfred has it");
    expect(thread().textContent).not.toContain("Sent to Alfred");
    speaks("m-0", "Dot", "c-d", "Dot talking about something else");
    speaks("m-1", "Alfred CLI", "c-a", "Yes, save them both.");
    speaks("m-2", "Alfred CLI", "c-a", "A later word about other work", 5);
    await act(async () => { room.signals.get("agent_room_message")!(); });
    expect(thread().textContent!.split("Yes, save them both.")).toHaveLength(2);
    await back(); await back();
    expect(thread().textContent!.split("Yes, save them both.")).toHaveLength(2);
    expect(thread().textContent).not.toContain("something else");
    expect(thread().textContent).not.toContain("later word");
    expect([...document.querySelectorAll(".chat-who")].map((e) => e.textContent)).toEqual(["Alfred"]);
  });

  it("says plainly when nobody has picked it up", async () => {
    await start();
    await send("Wait for Alfred");
    await wait(500);
    const before = [room.hub.mock.calls.length, room.ladder.mock.calls.length];
    await wait(27_000);
    expect([room.hub.mock.calls.length, room.ladder.mock.calls.length], "the confirmation deadline never polls").toEqual(before);
    expect(thread().textContent).toContain("Not picked up yet");
    expect(thread().textContent).not.toContain("has it");
  });

  it("takes a challenge to the whole team and brings each one's own words back", async () => {
    await start();
    await send("Why don’t you challenge each others ideas");
    await wait(500);
    expect(room.post.mock.calls[0]![2]).toBeNull();
    speaks("m-3", "Claude", "c-c", "Duet on call here. Voice first."); speaks("m-4", "Dot", "c-d", "Templates belong in the first release.", 2);
    await back();
    expect([...document.querySelectorAll(".chat-who")].map((e) => e.textContent)).toEqual(["Duet", "Dot"]);
    expect([ai.complete.mock.calls.length, ai.completeTurn.mock.calls.length]).toEqual([0, 0]);
  });

  it("answers who the team is from the register, with no AI and no search", async () => {
    await start();
    speaks("m-5", "Claude", "c-c", "P1 here. The fix is in.", -60);
    await wait(100); await back();
    await send("This is supposed to be the app you all build as a team");
    await wait(500);
    const t = thread().textContent!;
    for (const w of ["Your team is real", "Alfred runs the team", "P1 builds this app", "Dot checks the team’s work"]) expect(t).toContain(w);
    expect(room.post).not.toHaveBeenCalled();
    expect([ai.complete.mock.calls.length, ai.completeTurn.mock.calls.length]).toEqual([0, 0]);
  });

  // 10/10 ITEM 06 (Astra): "Rename a seat, revoke one, add another and ask Who can do this? from Home and Room. Answers match the server.
  // An unavailable roster produces an honest unknown. A revoked agent gets no context."
  const tiers = (request: string) => ({ read: "free", talk: "free", ask: "free", coordinate: "free", request });
  const full = (id: string, name: string, request = "ask", status = "connected") => ({ connection_id: id, display_name: name, status, rhythm: { every: "none" }, timezone: "UTC", policy: tiers(request), last_checkin_at: null, next_due_at: null, late: false });
  const serves = (agents: object[]) => room.hub.mockImplementation(async () => ({ ok: true, value: { agents, room: said } }));
  const quiet = () => expect([room.post.mock.calls.length, ai.complete.mock.calls.length, ai.completeTurn.mock.calls.length]).toEqual([0, 0, 0]);

  it("answers who can do a thing from his tiers as the server holds them, and follows a rename, a revoke and an add", async () => {
    serves([full("c-d", "Dot"), full("c-c", "Duet", "never")]);
    await start();
    await send("Who can change my tasks?");
    await wait(500);
    expect(thread().textContent).toContain("Dot can ask to add or change a task · You approve each one");
    expect(thread().textContent).toContain("Duet is set to Never for that");
    // He renames one, revokes one and adds one, on the Hub. The next answer is read fresh.
    serves([full("c-d", "Tyrion"), full("c-c", "Duet", "never", "revoked"), full("c-g", "Gemini")]);
    await send("who can change my tasks");
    await wait(500);
    expect(thread().textContent).toContain("Tyrion and Gemini can ask to add or change a task · You approve each one");
    // The revoked one is nobody now: a line to it is not posted to anyone.
    await send("Ask Duet what he thinks");
    await wait(1_500);
    expect(room.post).not.toHaveBeenCalled();
    await send("What can Gemini do?");
    await wait(500);
    expect(thread().textContent).toContain("Gemini can post in the Room");
    expect(thread().textContent).toContain("No assistant can delete, send, spend or change your calendar");
    expect(ai.complete.mock.calls.length).toBe(0);
  });

  it("what no assistant is offered is said so, with no AI asked", async () => {
    serves([full("c-d", "Dot")]);
    await start();
    await send("which of my agents can delete things?");
    await wait(500);
    expect(thread().textContent).toContain("None of your agents can delete anything · That is not offered to an assistant");
    quiet();
  });

  it("an agents list that cannot be read is an honest unknown, never the last list and never a guess", async () => {
    serves([full("c-d", "Dot")]);
    await start();
    await wait(300);
    room.hub.mockResolvedValue({ ok: false, code: "UNAVAILABLE" });
    await send("Who can change my tasks?");
    await wait(500);
    expect(thread().textContent).toContain("I can’t reach your agents list right now · I won’t guess");
    expect(thread().textContent).not.toContain("Dot can");
    quiet();
  });

  it("an account whose list never answered names nobody, and one with no agents is told so", async () => {
    localStorage.clear(); // a phone that has never read this account's list
    room.hub.mockResolvedValue({ ok: false, code: "UNAVAILABLE" });
    await start();
    await send("Who are my agents?");
    await wait(3_500);
    const t = thread().textContent!;
    expect(t).toContain("I can’t reach your agents list right now");
    for (const name of ["Alfred", "P1", "Duet", "Dot"]) expect(t).not.toContain(name);
    serves([]);
    await send("who are my agents");
    await wait(500);
    expect(thread().textContent).toContain("No assistants are connected yet · Add one in Assistants");
    quiet();
  });

  it("with the list out of reach, the names this account had still mean who they meant, and nothing is said of how they stand", async () => {
    serves([full("c-d", "Dot"), full("c-g", "Gemini")]);
    await start();
    await wait(300);
    cleanup();
    room.hub.mockResolvedValue({ ok: false, code: "UNAVAILABLE" });
    await start();
    await send("Who is Gemini?");
    await wait(3_500);
    const t = thread().textContent!;
    expect(t).toContain("Gemini is one of your agents");
    expect(t).toContain("I can’t reach the Room right now · This may be out of date");
    expect(t).not.toContain("Here Now");
    expect(t).not.toContain("Away");
  });

  it("one whose connection is down is not posted to, and his words wait on their own line and go when it is back", async () => {
    serves([full("c-d", "Dot", "ask", "unavailable")]);
    await start();
    await send("Ask Dot to check the build");
    await wait(500);
    expect(thread().textContent).toContain("Dot is not connected right now · It goes by itself as soon as Dot is");
    await wait(2_000);
    expect(room.post).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send to the Whole Team" })).toBeInTheDocument();
    serves([full("c-d", "Dot")]);
    await wait(5_000);
    expect(room.post).toHaveBeenCalledTimes(1);
    expect(room.post.mock.calls[0]![2]).toBe("c-d");
    expect(thread().textContent).toContain("Sent to Dot");
  });

  it("tells the model who they are, so it can never say there is no team", async () => {
    await start();
    await send("How should a coach plan a deload week for a client?");
    // As long as it takes the machine it runs on: what is asked here is what the model is told, not how soon. `wait` moves only the pretend clock, and with the whole suite beside
    // it that ran out while the line was still on its way (2 January 2027: asked 70 ms later). This one waits in real time.
    await act(async () => { await vi.waitFor(() => { expect(ai.complete.mock.calls.length + ai.completeTurn.mock.calls.length).toBeGreaterThan(0); }, { timeout: 20_000, interval: 50 }); });
    const sent = JSON.stringify([...ai.complete.mock.calls, ...ai.completeTurn.mock.calls]);
    expect(sent).toContain("real team of AI agents");
    expect(sent).toContain("Alfred, who runs the team");
    expect(sent).toContain("Never say there is no team");
  });
});
