// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import RoomScreen from "./RoomScreen";
import { flagLines, lookFact, needsHim, whoLines } from "./agentState";
import { useRoomRefresh, type RoomFreshness } from "./useRoomRefresh";
import { PULLED } from "../shared/useTouchMoves";
import { forgetTrace, traces } from "../box/trace";
import type { AgentFlag, AgentHub, HubAgent, RoomState, RpcClient, SeatLine } from "./hubClient";

// ONE STATE (0084, 0085): the Room, the Hub and Needs You say the same thing, a presence is only ever a live wait the server saw, and a
// Room that cannot show it is current says so (Astra's live tests 11 and 12, at the screen).
afterEach(() => { cleanup(); forgetTrace(); vi.useRealTimers(); });

const agent = (id: string, name: string, o: Partial<HubAgent> = {}) => ({
  connection_id: id, display_name: name, status: "connected", rhythm: { every: "none" }, timezone: "UTC", policy: {}, last_checkin_at: null,
  next_due_at: null, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 }, ...o,
}) as HubAgent;
const seat = (id: string, state: SeatLine["state"], o: Partial<SeatLine> = {}): SeatLine => ({ connection_id: id, name: id, seat: "", state, occupied: false, available: false, ...o });
const flag = (o: Partial<AgentFlag>): AgentFlag => ({ id: "f", kind: "stalled", subject: "w", work_id: "w", who: "Dot", detail: "raw text for agents", raised_at: new Date().toISOString(), acknowledged_at: null, work_title: "Ship It", ...o });
const state = (o: Partial<RoomState> = {}): RoomState => ({ at: new Date().toISOString(), seats: [], flags: [], watchdog: { last_tick_at: null, overdue: false }, ...o });

describe("the one state in words", () => {
  it("says an assistant could not be woken, in his words", () => {
    const st = { seats: [], flags: [flag({ id: "9", kind: "knock_no_answer", who: "Claude" })], watchdog: { overdue: false } } as never;
    expect(flagLines(st)[0]).toMatchObject({ lines: ["Claude Could Not Be Woken", "A Message Is Waiting"], act: "ack" });
  });

  it("says the day's wakes are used, that the message is not lost, and lets him mark it seen (0101)", () => {
    const st = state({ flags: [flag({ id: "h", kind: "knock_held_back", subject: "day", who: null as never, work_title: null as never, detail: "The day's 24 wakes are used" })] });
    const [line] = flagLines(st);
    expect(line).toMatchObject({ lines: ["No Wakes Left Today", "Assistants Get It at Check-In"], act: "ack" });
    expect(needsHim(flagLines(st))).toHaveLength(1);
    expect(JSON.stringify(line)).not.toContain("24 wakes");
    const seen = state({ flags: [flag({ id: "h", kind: "knock_held_back", subject: "day", acknowledged_at: new Date().toISOString() })] });
    expect(needsHim(flagLines(seen))).toHaveLength(0);
  });

  it("here means a live wait; busy, unconfirmed and unreachable are different things", () => {
    const agents = [agent("a", "Dot"), agent("b", "Duet"), agent("c", "Alfred"), agent("d", "Claude"), agent("e", "Late One", { late: true })];
    const s = state({
      seats: [seat("a", "away"), seat("a", "holding", { seat: "P2" }), seat("b", "holding", { occupied: true }), seat("c", "unreachable"), seat("d", "holding"), seat("e", "gone_quiet")],
      flags: [flag({ kind: "unacknowledged", subject: "d/" })],
    });
    expect(whoLines(agents, s).map((w) => w.state.text)).toEqual(["Here Now", "Here, on a Job", "Can’t Be Reached", "Here, Message Not Confirmed", "Gone Quiet"]);
    expect(whoLines(agents, null)[0]!.state.text).toBe("Away");
  });

  it("each flag says what went wrong and which job, never the database's own text", () => {
    const lines = flagLines(state({ flags: [
      flag({ id: "1", kind: "uncertain_effect", action: "email.send", target: "client" }), flag({ id: "2", kind: "urgent_unclaimed" }),
      flag({ id: "3", acknowledged_at: new Date().toISOString() }), flag({ id: "4", kind: "unacknowledged" }),
    ], watchdog: { last_tick_at: null, overdue: true } }));
    expect(lines.map((l) => l.lines[0])).toEqual(["Problem Checks Have Stopped", "An Email May Have Been Sent", "Nobody Took an Urgent Job", "Dot Stopped Making Progress"]);
    expect(lines.map((l) => l.act)).toEqual(["none", "settle", "ack", "none"]);
    expect(JSON.stringify(lines)).not.toContain("raw text");
    expect(needsHim(lines).map((l) => l.id)).toEqual(["watchdog", "1", "2"]);
    expect(lookFact(state())).toBeNull();
    expect(lookFact(state({ flags: [flag({})] }))).toEqual({ text: "1 Needs a Look", tone: "warn" });
  });

  it("the send trace's flags (0091) are for whoever keeps the app running: no card, no count, no blank line", () => {
    const st = state({ flags: (["send_stuck", "send_failing", "send_probe_failed", "send_watch_overdue"] as const).map((kind, i) => flag({ id: "s" + i, kind, who: null, work_title: null, detail: "step=server code=UNAVAILABLE" })) });
    expect(flagLines(st)).toEqual([]);
    expect(lookFact(st)).toBeNull();
    expect(flagLines(state({ flags: [...st.flags, flag({ id: "2" })] })).map((l) => l.id)).toEqual(["2"]);
  });
});

describe("the Room draws it", () => {
  const room = (p: Partial<Parameters<typeof RoomScreen>[0]>) => render(<RoomScreen client={{} as RpcClient} room={[]} agents={[]} offline={false} onBack={() => {}} onChanged={() => {}} {...p} />);
  it("his word settles what nobody can check; anything else he has seen", () => {
    const onFlag = vi.fn();
    room({ onFlag, state: state({ flags: [flag({ id: "1", kind: "uncertain_effect", action: "email.send" }), flag({ id: "2" })] }) });
    fireEvent.click(screen.getByText("It Did Not"));
    fireEvent.click(screen.getByText("Got It"));
    expect(onFlag.mock.calls).toEqual([["1", "didNot"], ["2", "seen"]]);
  });
  it("a private message never falls back to Everyone when its assistant is gone (Astra's test 9)", () => {
    const sent: [string, unknown][] = [];
    const client = { rpc: async (fn: string, a: unknown) => { sent.push([fn, a]); return { data: {}, error: null }; } } as unknown as RpcClient;
    const props = { client, room: [], offline: false, onBack: () => {}, onChanged: () => {} };
    const { rerender } = render(<RoomScreen {...props} agents={[agent("a", "Dot")]} />);
    fireEvent.click(screen.getByText("To Everyone"));
    fireEvent.click(screen.getAllByText("Dot").at(-1)!);
    const box = screen.getByPlaceholderText("Message Dot");
    fireEvent.change(box, { target: { value: "just for you" } });
    rerender(<RoomScreen {...props} agents={[agent("a", "Dot", { status: "revoked" })]} />);
    expect(screen.queryByText("To Everyone")).toBeNull();
    fireEvent.click(screen.getByLabelText("Send"));
    // Nothing was posted. The Room reads its doors when it opens (hub/doors.ts); a read sends nothing of his.
    expect(sent.filter(([fn]) => fn !== "room_doors")).toEqual([]);
    expect(box).toHaveValue("just for you");
  });
  // 10/10 item 06 (Astra): "ask Who can do this? from Home and Room. Answers match the server."
  it("answers who can do a thing beside his message, from the tiers this Room read, and still sends his words", async () => {
    localStorage.clear(); // the test above leaves a draft addressed to one assistant; this one speaks to Everyone
    const sent: [string, Record<string, unknown>][] = [];
    const client = { rpc: async (fn: string, a: Record<string, unknown>) => { sent.push([fn, a]); return { data: { id: "m1", at: new Date().toISOString(), body: a.p_body }, error: null }; } } as unknown as RpcClient;
    const tiers = (request: "ask" | "never") => ({ read: "free", talk: "free", ask: "free", coordinate: "free", request }) as HubAgent["policy"];
    const props = { client, room: [], offline: false, onBack: () => {}, onChanged: () => {} };
    const ask = async (text: string) => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
      await act(async () => { fireEvent.click(screen.getByLabelText("Send")); await new Promise((r) => setTimeout(r, 30)); });
    };
    const { rerender } = render(<RoomScreen {...props} agents={[agent("a", "Dot", { policy: tiers("ask") }), agent("b", "Duet", { policy: tiers("never") })]} />);
    await ask("Who can change my tasks?");
    expect(document.body.textContent).toContain("Dot can ask to add or change a task · You approve each one");
    expect(document.body.textContent).toContain("Duet is set to Never for that");
    expect(document.body.textContent).toContain("HAiGEN to You");
    expect(sent.some(([, a]) => a.p_body === "Who can change my tasks?")).toBe(true);
    // One revoked and one added: the next answer is the new roster's, and the revoked one is in it nowhere.
    rerender(<RoomScreen {...props} agents={[agent("a", "Dot", { status: "revoked", policy: tiers("ask") }), agent("b", "Duet", { policy: tiers("ask") }), agent("c", "Gemini", { policy: tiers("ask") })]} />);
    await ask("who can post in the room");
    expect(document.body.textContent).toContain("Duet and Gemini can post in the Room");
    // A Room that cannot show it is current does not answer from its last read.
    rerender(<RoomScreen {...props} fresh={{ behind: true, live: true, readAt: Date.now() }} agents={[agent("b", "Duet", { policy: tiers("ask") })]} />);
    await ask("which of my agents can delete things?");
    expect(document.body.textContent).toContain("I can’t reach your agents list right now · I won’t guess");
    // A line that asks nothing about power draws no answer.
    const before = document.querySelectorAll(".hub-room-msg.theirs").length;
    await ask("Who can drive Saturday?");
    expect(document.querySelectorAll(".hub-room-msg.theirs").length).toBe(before);
  });
  it("says it is not current only when it is not", () => {
    room({ fresh: { behind: false, live: true, readAt: Date.now() } });
    expect(screen.queryByRole("status")).toBeNull();
    cleanup();
    const refresh = vi.fn();
    room({ fresh: { behind: true, live: true, readAt: Date.now(), refresh } });
    expect(screen.getByRole("status")).toHaveTextContent("Not Current");
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(refresh).toHaveBeenCalledOnce();
  });
});

describe("the open Room's reads", () => {
  function Probe({ client, onHub, onFresh }: { client: RpcClient; onHub: (h: AgentHub) => void; onFresh: (f: RoomFreshness) => void }) {
    useRoomRefresh(client, true, false, onHub, undefined, undefined, onFresh);
    return null;
  }
  it("an older read that comes back last never replaces a newer one", async () => {
    vi.useFakeTimers();
    const waiting: ((v: unknown) => void)[] = [];
    const got: string[] = [];
    render(<Probe client={{ rpc: () => new Promise((r) => { waiting.push(r as (v: unknown) => void); }) } as unknown as RpcClient}
      onHub={(h) => got.push(h.room[0]!.id)} onFresh={() => {}} />);
    await act(async () => { window.dispatchEvent(new Event(PULLED)); window.dispatchEvent(new Event(PULLED)); });
    const hub = (id: string) => ({ data: { agents: [], room: [{ id }] }, error: null });
    await act(async () => { waiting[1]!(hub("new")); await vi.advanceTimersByTimeAsync(0); waiting[0]!(hub("old")); await vi.advanceTimersByTimeAsync(0); });
    expect(got).toEqual(["new"]);
  });
  // His picture, 8:39 PM: "Not Current · Last Read 8:38 PM" while the Room was open, after one read in a bad minute, with a time no read had given.
  it("one read that fails is read again and never shown; two in a row are; and the time is when it was read, not when it was opened", async () => {
    vi.useFakeTimers();
    let fail = 1;
    const marks: RoomFreshness[] = [];
    const client = { rpc: () => Promise.resolve(fail-- > 0 ? { data: null, error: { message: "Load failed" } } : { data: { agents: [], room: [] }, error: null }) } as unknown as RpcClient;
    render(<Probe client={client} onHub={() => {}} onFresh={(f) => marks.push(f)} />);
    expect(marks[0]!.readAt).toBeNull();
    await act(async () => { window.dispatchEvent(new Event(PULLED)); await vi.advanceTimersByTimeAsync(3000); });
    expect(marks.some((m) => m.behind)).toBe(false);
    expect(marks.at(-1)!.readAt).toBe(Date.now());
    fail = 2;
    await act(async () => { window.dispatchEvent(new Event(PULLED)); await vi.advanceTimersByTimeAsync(3000); });
    expect(marks.at(-1)!.behind).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
    expect(fail, "a failed retry waits for the next signal").toBe(0);
    await act(async () => { window.dispatchEvent(new Event(PULLED)); });
    expect(marks.at(-1)!.behind).toBe(false);
  });
  it("a read that never returns is said out loud, a dropped channel too, and both clear when they recover", async () => {
    vi.useFakeTimers();
    let answer = false, status: (s: string) => void = () => {};
    const marks: string[] = [];
    const ch = { on: () => ch, subscribe: (cb?: (s: string) => void) => { if (cb) status = cb; return ch; } };
    const client = { rpc: () => answer ? Promise.resolve({ data: { agents: [], room: [] }, error: null }) : new Promise(() => {}), channel: () => ch, removeChannel: () => {} } as unknown as RpcClient;
    render(<Probe client={client} onHub={() => {}} onFresh={(f) => marks.push((f.behind ? "behind" : "current") + (f.live ? "" : ",slow"))} />);
    await act(async () => { status("SUBSCRIBED"); await vi.advanceTimersByTimeAsync(6000); });
    expect(marks.at(-1)).toBe("behind");
    answer = true;
    await act(async () => { window.dispatchEvent(new Event(PULLED)); });
    expect(marks.at(-1)).toBe("current");
    await act(async () => { status("CHANNEL_ERROR"); });
    expect(marks.at(-1)).toBe("current,slow");
    // The drop leaves a trail of its own (box/trace.ts, item 05), so the server's watch can flag a channel that stays down.
    const drop = () => traces().filter((t) => t.kind === "live").at(-1);
    expect(drop()).toMatchObject({ reason: "CHANNEL_ERROR", steps: { tap: 0, failed: 0 } });
    await act(async () => { status("SUBSCRIBED"); await vi.advanceTimersByTimeAsync(0); });
    expect(marks.at(-1)).toBe("current");
    expect(drop()!.steps.server, "up again ends it").toBeDefined();
    await act(async () => { status("TIMED_OUT"); });
    cleanup();
    expect(drop()).toMatchObject({ reason: "TIMED_OUT" });
    expect(drop()!.steps.gone, "the Room closing ends it").toBeDefined();
    status("CLOSED");
    expect(traces().filter((t) => t.kind === "live"), "a status after the Room closed is nobody's drop").toHaveLength(2);
  });
});
