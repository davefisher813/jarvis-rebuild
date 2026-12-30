import { describe, expect, it } from "vitest";
import { abilityOf, canWords, carry, readTeam, rosterOf, whoWords, type Member } from "./team";
import { whoLines } from "../hub/agentState";
import type { AgentHub, HubAgent, RoomState } from "../hub/hubClient";

// His four, as the register would hand them over (the names were once a list in the code, which told every account it had these).
const FOUR: Member[] = [{ name: "Alfred", role: "runs the team, from outside the app" }, { name: "P1", role: "builds this app" }, { name: "Duet", role: "thinks things through and pushes back" },
  { name: "Dot", role: "checks the team’s work", also: ["Tyrion"] }].map((m, i) => ({ ...m, connection: "c" + i }));
const read = (t: string) => { const r = readTeam(t, FOUR); return r ? r.kind + ("member" in r && r.member ? ":" + r.member.name : "") + (r.kind === "can" ? ":" + r.what : "") : null; };

describe("which lines are for his agents", () => {
  it.each([
    ["Wait for Alfred", "one:Alfred"], ["wait for alfred on this", "one:Alfred"], ["Let's wait for Alfred before we decide", "one:Alfred"], ["Hold off until Alfred weighs in", "one:Alfred"], ["Ask Alfred", "one:Alfred"],
    ["Alfred?", "one:Alfred"], ["Alfred, what do you think", "one:Alfred"], ["What does Alfred think?", "one:Alfred"], ["Check with Tyrion", "one:Dot"], ["ok tell P1 the sidebar is slow", "one:P1"], ["Send this to Duet", "one:Duet"], ["That's up to Alfred", "one:Alfred"],
    ["Ask Dot and Alfred", "all"], ["Why don’t you challenge each others ideas", "all"], ["Brainstorm this as a team", "all"], ["When I say there's a problem ALL of you need to brainstorm in here and come up with a solution.", "all"],
    ["ask my agents what they think", "all"], ["What does the team think?", "all"], ["Tell my agents the briefing is wrong", "all"],
    ["Who is Alfred?", "who:Alfred"], ["Is Alfred here?", "who:Alfred"], ["This is supposed to be the app you all build as a team", "who"], ["Who are my agents", "who"], ["Is there a team?", "who"], ["Are you alone?", "who"], ["Who is here", "who"],
    ["What did Alfred say?", "said:Alfred"], ["Has Dot answered", "said:Dot"], ["what is P1 working on", "said:P1"],
    // The brain said there was no team (23 December 2026). However he asks, and whichever of its two names he calls it by, the answer is his own roster.
    ["Jarvis, is there a team?", "who"], ["Hey Jarvis, who is Tyrion?", "who:Dot"], ["Jarvis, wait for Alfred", "one:Alfred"], ["HAiGEN, who are my agents", "who"], ["Do I have a team of agents?", "who"],
    ["Is there an AI team in here?", "who"], ["Who’s on my agent team", "who"], ["Do you know my agents?", "who"], ["Who’s Duet", "who:Duet"],
  ])("%s → %s", (t, want) => expect(read(t)).toBe(want));

  // His life, his other people and his own tasks stay here.
  it.each([
    "Do Alfred Selections", "Schedule Tasks for Alfred", "Add Alfred to brain", "Remind me to ask Alfred", "Call Alfredo Delgado", "Ask Alfredo about the lease", "Tell the team practice is at 5", "Tell my team the bus leaves at 6",
    "Ask Josh about Friday", "Brainstorm names for the camp", "Challenge Marco to a race", "What's on today?", "Milk", "Dinner with the team Thursday 7pm", "Tell everyone practice is cancelled", "wait for the plumber",
    "Tell me about the team", "Do I have a team dinner Friday?", "Is there a team meeting tomorrow?", "Jarvis, call Marco",
  ])("%s is not for them", (t) => expect(read(t)).toBeNull());

  it("reads no name as theirs when he has no agents, and still reads a line that says agents", () => {
    expect(readTeam("Wait for Alfred", [])).toBeNull();
    expect(readTeam("Who are my agents", [])).toEqual({ kind: "who" });
    expect(readTeam("ask my agents what they think", [])).toEqual({ kind: "all" });
    expect(readTeam("which of my agents can change my tasks?", [])).toEqual({ kind: "can", what: "request" });
  });
});

// 10/10 ITEM 06 (Astra): "Rename a seat, revoke one, add another and ask Who can do this? from Home and Room. Answers match the server.
// An unavailable roster produces an honest unknown."
describe("who can do this", () => {
  it.each([
    ["Who can do this?", "can:this"], ["who can change my tasks", "can:request"], ["Who can add a task for me?", "can:request"], ["which of my agents can delete things?", "can:delete"],
    ["who can move my calendar around", "can:calendar"], ["who can email people for me", "can:send"], ["Who can spend money?", "can:spend"], ["who can post in the room", "can:talk"],
    ["Who can read my notes?", "can:read"], ["can any of my agents move my meetings?", "can:calendar"], ["What can Dot do?", "can:Dot:null"], ["what is Alfred allowed to do", "can:Alfred:null"],
    ["Can Dot delete my tasks?", "can:Dot:delete"], ["Is Duet allowed to change my calendar?", "can:Duet:calendar"], ["which of my agents can juggle?", "can:null"],
  ])("%s → %s", (t, want) => expect(read(t)).toBe(want));

  // WHO SEES HIS DAY, and who looked at it, are the server's own record (records/flagged.ts). "Who can see my calendar" was told that no assistant can change it.
  it.each(["Who can see my calendar?", "can Dot see my schedule", "which of my agents can see my reminders?", "is Duet able to look at my day", "does Dot check my schedule", "did Alfred look at my calendar today?", "do my agents have access to my schedule", "who can read my schedule and reminders"])("%s is answered from the record of it", (t) => expect(read(t)).toBeNull());
  it("a job for one of them that starts with his schedule still goes to that one", () => {
    expect(read("have Dot look at my schedule")).toBe("one:Dot");
    expect(read("ask Alfred to go through my calendar")).toBe("one:Alfred");
    expect(read("Dot, look at my schedule and tell me what to move")).toBe("one:Dot");
    expect(read("can Dot look at my schedule and tell me what to move")).toBe("one:Dot");
    expect(read("Dot, look at my schedule")).toBe("one:Dot");
  });
  it.each(["let Dot see my schedule", "don't let Dot see my calendar", "stop letting Duet look at my day", "give Dot access to my schedule", "revoke Dot's access to my calendar", "have my agents looked at my schedule"])("%s is his switch or the record of it, and never a message to one of them", (t) => expect(read(t)).toBeNull());
  it("what he says to one of them about it is still said to that one", () => {
    expect(read("let Dot know my schedule changed")).toBe("one:Dot");
  });

  // His people, and a thing he wants an agent to do, are not questions about power.
  it.each(["Who can drive Saturday?", "Who can pick up the kids Friday", "Can anyone cover practice?", "Who can I ask about the lease"])("%s is his life", (t) => expect(read(t)).toBeNull());
  it("a request to one of them is still sent to that one, not answered as a permission", () => {
    expect(read("Dot, can you look at this?")).toBe("one:Dot");
    expect(read("Can Dot look at this?")).toBe("one:Dot");
  });

  const agent = (id: string, name: string, over: Partial<HubAgent> = {}): HubAgent => ({
    connection_id: id, display_name: name, status: "connected", rhythm: { every: "none" } as HubAgent["rhythm"], timezone: "UTC",
    policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "ask" }, last_checkin_at: null, next_due_at: null, late: false,
    waiting: {} as HubAgent["waiting"], ...over,
  });
  const hub = (...agents: HubAgent[]): AgentHub => ({ agents, room: [] });
  const state = (seats: RoomState["seats"]): RoomState => ({ at: "2026-12-24T00:00:00Z", seats, flags: [], watchdog: { last_tick_at: null, overdue: false } });
  const NOW = new Date("2026-12-24T12:00:00Z");

  it("the answer is his tiers as the server holds them, and follows a rename, a revoke and an add", () => {
    let r = rosterOf(hub(agent("a", "Dot"), agent("b", "Duet", { policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "never" } })), null, NOW);
    expect(canWords(r, "request", true)).toBe("Dot can ask to add or change a task · You approve each one\nDuet is set to Never for that");
    // Renamed on the server: the new name is the one that answers, and the old one is nobody.
    r = rosterOf(hub(agent("a", "Tyrion the Checker"), agent("b", "Duet")), null, NOW);
    expect(canWords(r, "request", true)).toBe("Tyrion the Checker and Duet can ask to add or change a task · You approve each one");
    expect(readTeam("ask Dot", r)).toBeNull();
    // Revoked: gone from the roster, so nothing is sent to it and it is in no answer.
    r = rosterOf(hub(agent("a", "Dot", { status: "revoked" }), agent("b", "Duet")), null, NOW);
    expect(r.map((m) => m.name)).toEqual(["Duet"]);
    expect(readTeam("ask Dot what he thinks", r)).toBeNull();
    expect(canWords(r, "talk", true)).toBe("Duet can post in the Room");
    // Added: there at the next read.
    r = rosterOf(hub(agent("b", "Duet"), agent("c", "Gemini", { policy: { read: "never", talk: "free", ask: "never", coordinate: "never", request: "never" } })), null, NOW);
    expect(canWords(r, "read", true)).toBe("Duet can read what you’ve shared\nGemini is set to Never for that");
    expect(canWords(r, null, true, r[1])).toBe("Gemini\nGemini can post in the Room\nSet to Never: reading, questions, jobs, asking for changes\nNothing of yours changes without your tap · No assistant can delete, send, spend or change your calendar");
  });

  it("what is never offered to an assistant is said so, whoever is connected", () => {
    const r = rosterOf(hub(agent("a", "Dot")), null, NOW);
    for (const what of ["calendar", "send", "spend", "delete"] as const) expect(canWords(r, what, true)).toMatch(/^None of your agents can .* · That is not offered to an assistant\nThey can ask to add or change a task, and you approve it$/);
  });

  it("an unreachable register is an honest unknown, and one that answers with nobody says nobody", () => {
    expect(canWords(FOUR, "request", false)).toBe("I can’t reach your agents list right now · I won’t guess · Try again in a moment");
    expect(canWords([], "request", true)).toBe("No assistants are connected yet · Add one in Assistants");
    expect(whoWords([], [], () => "")).toBe("No assistants are connected yet · Add one in Assistants");
    // Names kept from an earlier read carry no tiers, so nobody is said to be able to do a thing from memory.
    expect(canWords(FOUR, null, true, FOUR[0])).toBe("I can’t read what Alfred may do right now · I won’t guess");
  });

  it("how each stands is the Room's own line: here, waiting, scheduled, late, out of reach", () => {
    const agents = [agent("a", "Here"), agent("b", "Away"), agent("c", "Sched", { rhythm: { every: "hour" } as HubAgent["rhythm"], next_due_at: "2026-12-24T13:00:00Z" }),
      agent("d", "Late", { late: true, last_checkin_at: "2026-12-24T09:00:00Z" }), agent("e", "Gone"), agent("f", "Down", { status: "unavailable" })];
    const seat = (id: string, st: RoomState["seats"][number]["state"]) => ({ connection_id: id, name: "", seat: "", state: st, occupied: false, available: true });
    const st = state([seat("a", "holding"), seat("e", "unreachable")]);
    const r = rosterOf(hub(...agents), st, NOW);
    expect(r.map((m) => m.standing)).toEqual(["here", "waiting", "scheduled", "late", "unreachable", "unreachable"]);
    // The same words Who Is Here draws in the Room, for every connected assistant.
    const room = whoLines(agents, st, NOW);
    for (const m of r.filter((x) => x.words !== "Not Connected")) {
      const l = room.find((x) => x.id === m.connection)!;
      expect(m.words).toBe([l.state.text, l.at].filter(Boolean).join(" · "));
    }
    expect(r.at(-1)!.words).toBe("Not Connected");
    expect(whoWords(r, [], () => "").split("\n")[1]).toBe("Here is one of your agents · Here Now");
  });
});

describe("abilityOf", () => {
  it("reads nothing into words it does not know", () => expect(abilityOf("juggle")).toBeNull());
});

describe("what goes with it", () => {
  it("carries the one message he leaned on, and nothing when he did not lean", () => {
    expect(carry("Wait for Alfred", "Save them as tasks?")).toContain("Save them as tasks?");
    expect(carry("Ask Alfred whether the workout redesign needs a coach view in the first release", "My weight is 200")).not.toContain("200");
    expect(carry("Challenge these", "x".repeat(6000)).length).toBeLessThanOrEqual(4000);
  });
});
