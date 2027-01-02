// @vitest-environment jsdom
// THE PING SYSTEM, FOR EVERYONE, AS THE APP SAYS IT (0110, 0111). A door the server says cannot work is said so and carries its fix; the
// nightly proof is one line a name on the Hub and never a message in his Room; a server without either migration draws nothing about them.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { doorTrouble, picks, withDoor, REACH_WORDS, type Door } from "./doors";
import { agentHub, wakeProofBoard, withoutProof, WAKE_PROOF_AUTHOR, type AgentFlag, type HubAgent, type RoomMessage, type RoomState, type RpcClient, type SeatLine, type WakeProofBoard, type WakeProofLine } from "./hubClient";
import { flagLines, needsHim, proofLines, PROOF_WORDS } from "./agentState";
import AgentsTab from "./AgentsTab";

afterEach(cleanup);
const agent = (id: string, name: string): HubAgent => ({ connection_id: id, display_name: name, status: "connected" } as unknown as HubAgent);
const seat = (id: string, s: string, st: SeatLine["state"] = "away"): SeatLine => ({ connection_id: id, name: "x", seat: s, state: st, occupied: false, available: true });
const state = (seats: SeatLine[], flags: AgentFlag[] = []): RoomState => ({ at: "", seats, flags, watchdog: { last_tick_at: null, overdue: false } });
const door = (id: string, s: string | null, kind: string, ready?: boolean | null, leads = true): Door => ({ connection_id: id, name: s ?? "x", seat: s, kind, on: true, leads, ...(ready === undefined ? {} : { ready }) });
const AGENTS = [agent("c", "Claude"), agent("d", "Dot"), agent("a", "Alfred"), agent("s", "Astra")];
const tonight = () => new Date().toISOString().slice(0, 10);
const line = (id: string, name: string, result: WakeProofLine["result"], seconds: number | null = null, night = tonight()): WakeProofLine => ({ connection_id: id, name, night, result, seconds });

describe("a door that cannot work yet", () => {
  const doors = [door("c", "Duet", "claude_task", true), door("d", "Dot", "wake_email", false), door("a", "Alfred", "poll", true)];
  it("says so under the name, a poll door says it is picked up at the next look, and an assistant with no door is read at check-in", () => {
    const p = Object.fromEntries(picks(AGENTS, doors, state([])).map((x) => [x.name, x.reach]));
    expect(p).toEqual({ Duet: "wakes", Dot: "unset", Alfred: "looks", Astra: "later" });
    expect(REACH_WORDS.unset).toBe("Can’t Be Woken Yet");
  });
  it("an assistant that connects is one he can pick at once, with no door and no claim that a message wakes it", () => {
    const p = picks([...AGENTS, agent("n", "New One")], doors, state([]));
    expect(p.find((x) => x.name === "New One")).toMatchObject({ id: "n", seat: null, reach: "later" });
  });
  it("a server that has not said whether a door is ready claims nothing against it", () => {
    const p = Object.fromEntries(picks(AGENTS, [door("d", "Dot", "wake_email", null), door("c", "Duet", "claude_task")], state([])).map((x) => [x.name, x.reach]));
    expect(p).toMatchObject({ Dot: "wakes", Duet: "wakes" });
    expect(doorTrouble([door("d", "Dot", "wake_email", null), door("c", "Duet", "claude_task")])).toEqual([]);
    expect(doorTrouble(null)).toEqual([]);
  });
  it("whoever is here is here, ready door or not", () => {
    const p = picks(AGENTS, doors, state([seat("d", "Dot", "holding")]));
    expect(p.find((x) => x.name === "Dot")?.reach).toBe("here");
  });
  it("Who Is Here reads it as not wakeable, never as merely away, and leaves a present assistant alone", () => {
    const away = { id: "d", name: "Dot", state: { text: "Away" }, at: "" };
    const p = picks(AGENTS, doors, state([]));
    expect(withDoor(away, p.find((x) => x.name === "Dot")).state).toEqual({ text: "Can’t Be Woken Yet", tone: "warn" });
    expect(withDoor({ ...away, state: { text: "Here Now" } }, p.find((x) => x.name === "Dot")).state.text).toBe("Here Now");
    expect(withDoor(away, p.find((x) => x.name === "Duet")).state.text).toBe("Away");
  });
  it("it is a problem with its fix: what his team reads names each missing setting by NAME and holds no value, address or key", () => {
    const [t, ...rest] = doorTrouble(doors);
    expect(rest).toEqual([]);
    expect(t).toMatchObject({ name: "Dot", title: "Dot Can’t Be Woken Yet", why: "Its Wake Email Has No Sender" });
    expect(t!.says).toContain("JARVIS_WAKE_EMAIL_KEY");
    expect(t!.says).toContain("JARVIS_WAKE_EMAIL_FROM");
    expect(t!.says).toContain("JARVIS_WAKE_EMAIL_TO");
    expect(t!.says).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}|re_[A-Za-z0-9]|https?:\/\//);
    expect(doorTrouble([door("a", "Alfred", "webhook", false)])[0]!.says).toContain("JARVIS_KNOCK_<NAME>_URL");
    // a door that is off is not trouble: he turned it off
    expect(doorTrouble([{ ...door("d", "Dot", "wake_email", false), on: false }])).toEqual([]);
  });
});

describe("the nightly proof", () => {
  const msg = (id: string, m: Partial<RoomMessage>): RoomMessage => ({ id, from: "Duet", from_kind: "agent", from_connection: "c", to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: "x", at: new Date().toISOString(), ...m });
  const ROOM = [
    msg("m1", { from: "Dave", from_kind: "user", from_connection: null }),
    msg("p1", { from: WAKE_PROOF_AUTHOR, from_connection: null, to: "agent", to_connection: "c", body: "@Duet Nightly wake proof." }),
    msg("r1", { reply_to: "p1", body: "here" }),
    msg("m2", { body: "an ordinary message" }),
    msg("m3", { reply_to: "m1", body: "a reply to him" }),
  ];
  it("its question and a reply made to it are never drawn in his Room; everything else is as it was", () => {
    expect(withoutProof(ROOM).map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
    expect(withoutProof(ROOM.filter((m) => m.id !== "p1")).length).toBe(4);
  });
  it("an assistant that signs itself with the proof's name is not the proof: only the server writes with no connection", () => {
    expect(withoutProof([msg("x", { from: WAKE_PROOF_AUTHOR, from_connection: "c" })]).length).toBe(1);
    expect(withoutProof([msg("x", { from: WAKE_PROOF_AUTHOR, from_kind: "user", from_connection: null })]).length).toBe(1);
  });
  it("the Hub's own read of the Room leaves them out, and a failed read is passed on as it is", async () => {
    const ok: RpcClient = { rpc: vi.fn(async () => ({ data: { agents: [], room: ROOM }, error: null })) };
    const r = await agentHub(ok);
    expect(r.ok && r.value.room.map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
    const bad: RpcClient = { rpc: vi.fn(async () => ({ data: null, error: { code: "PGRST301", message: "no" } })) };
    expect((await agentHub(bad)).ok).toBe(false);
  });
  it("a server without it answers nothing and nothing is drawn: never a pass and never a fail", async () => {
    const none: RpcClient = { rpc: vi.fn(async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function" } })) };
    expect(await wakeProofBoard(none)).toBeNull();
    expect(proofLines(null)).toEqual([]);
    const thrown: RpcClient = { rpc: vi.fn(async () => { throw new Error("offline"); }) };
    expect(await wakeProofBoard(thrown)).toBeNull();
  });
  const BOARD: WakeProofBoard = { at: "", pass_seconds: 60, names: [line("c", "Duet", "pass", 25.2), line("c", "P1", "slow", 91), line("a", "Alfred", "no_answer"), line("d", "Dot", "no_door"), line("s", "Astra", "waiting")] };
  it("one line a name: the seconds it answered in, over a minute, no answer, No Door Yet, still checking", () => {
    expect(proofLines(BOARD).map((l) => [l.name, l.fact.text, l.fact.tone])).toEqual([
      ["Duet", "Answered in 25 Seconds", undefined], ["P1", "Took Over a Minute", "warn"], ["Alfred", "No Answer", "warn"], ["Dot", "No Door Yet", undefined], ["Astra", "Checking…", undefined]]);
    expect(proofLines({ ...BOARD, names: [line("c", "Duet", "pass", 0.4)] })[0]!.fact.text).toBe("Answered in 1 Second");
  });
  it("No Door Yet is never a pass, and a pass with no time on record is not called one", () => {
    expect(proofLines({ ...BOARD, names: [line("d", "Dot", "no_door", 3)] })[0]!.fact.text).toBe(PROOF_WORDS.noDoor);
    expect(proofLines({ ...BOARD, names: [line("c", "Duet", "pass", null)] })[0]!.fact.text).toBe(PROOF_WORDS.waiting);
  });
  it("a night the day's 24 were spent reads No Wakes Left: never a pass, never slow, never No Answer, and no trouble of the assistant's", () => {
    const held = (by: "day" | "rule" | null) => proofLines({ ...BOARD, names: [{ ...line("c", "Duet", "held", 75), held_by: by }] })[0]!.fact;
    expect(held("day")).toEqual({ text: "No Wakes Left" });
    expect(held(null)).toEqual({ text: PROOF_WORDS.noWakes });
    expect(held("rule")).toEqual({ text: "Wake Held Back" });
    for (const by of ["day", "rule", null] as const) expect(held(by).text).not.toMatch(/Answered|Minute|No Answer/);
  });
  it("a result older than two days is not last night's and is not drawn", () => {
    const old = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    expect(proofLines({ ...BOARD, names: [line("c", "Duet", "pass", 20, old)] })).toEqual([]);
  });
  it("no line states an average or a percentile, and a word that says it is under way ends in the one ellipsis", () => {
    for (const l of proofLines(BOARD)) expect(l.fact.text).not.toMatch(/average|median|p95|percent|%|\.\.\./i);
    expect(PROOF_WORDS.waiting.endsWith("…")).toBe(true);
  });
  it("the Hub draws them under their own head, only for assistants he still has", () => {
    const conn = (id: string, name: string) => ({ id, display_name: name, status: "connected", mode: "help_me" });
    render(<AgentsTab connections={[conn("c", "Claude"), conn("d", "Dot")] as never} aiOn adminOff={false} canToggle onToggleAI={() => {}} onOpenAgent={() => {}} onAdd={() => {}} onSweep={() => {}} sweeping={false} proof={BOARD} />);
    expect(screen.getByText(PROOF_WORDS.head)).toBeTruthy();
    const card = document.querySelector("[data-wake-proof]")!;
    expect([...card.querySelectorAll(".conn-name")].map((n) => n.textContent)).toEqual(["Duet", "P1", "Dot"]);
    expect(card.textContent).toContain("Answered in 25 Seconds");
    expect(card.textContent).toContain("No Door Yet");
    cleanup();
    render(<AgentsTab connections={[conn("c", "Claude")] as never} aiOn adminOff={false} canToggle onToggleAI={() => {}} onOpenAgent={() => {}} onAdd={() => {}} onSweep={() => {}} sweeping={false} />);
    expect(screen.queryByText(PROOF_WORDS.head)).toBeNull();
  });
  it("a miss is one line in Needs a Look, by the name the door answers to, and he can mark it seen", () => {
    const flag: AgentFlag = { id: "f1", kind: "wake_proof_missed", subject: "c:P1", work_id: null, who: "Claude", detail: "Nightly wake proof: P1 answered in 91 seconds, over the minute.", raised_at: new Date().toISOString(), acknowledged_at: null };
    const [l] = flagLines(state([], [flag]));
    expect(l!.lines).toEqual(["P1 Missed the Nightly Wake Check", "No Answer Inside a Minute"]);
    expect(l!.act).toBe("ack");
    expect(needsHim(flagLines(state([], [flag]))).length).toBe(1);
    // the database's own detail text is for agents and is never drawn
    expect(l!.lines.join(" ")).not.toContain("91");
  });
});
