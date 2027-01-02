// @vitest-environment jsdom
// THE HUB (migration 0078, Dave's order of 18 December): "One chat room inside the app where Dave and the agents talk to each other,
// under his three permission tiers (Never / Ask me / You're free). A message inbox per agent that shows everything waiting the moment
// it checks in. A per-agent check-in rhythm Dave sets." These hold the words, what his taps send, that a change to his records is
// never offered as Free, and that before the hub answers the Room says when it opens instead of pretending.
import { describe, it, expect, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import HubFlow from "./HubFlow";
import { NotesProvider } from "../data/NotesProvider";
import { resetToasts } from "../shared/toast";
import type { AgentHub, AgentWaiting, HubAgent, HubOverview, RoomMessage, RpcClient } from "./hubClient";
import {
  ROOM_WORDS, TIERS_FOR, HUB_CLOSED, bubbleWho, byDay, checkinFact, lastWords, momentFacts, rhythmWords, waitingFacts, waitingRows, withEvery,
} from "./hubWords";

afterEach(() => { resetToasts(); cleanup(); });

const now = new Date();
const at = (h: number, m = 0, dayShift = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayShift); d.setHours(h, m, 0, 0); return d.toISOString(); };

describe("the hub in words", () => {
  it("says a rhythm in his clock", () => {
    expect(rhythmWords({ every: "none" })).toBe("Not Set");
    expect(rhythmWords({ every: "four_hours" })).toBe("Every 4 Hours");
    expect(rhythmWords({ every: "day", at: "09:00" })).toBe("Every Day at 9:00 AM");
    expect(rhythmWords({ every: "week", at: "17:30", day: 1 })).toBe("Every Monday at 5:30 PM");
  });
  it("keeps a chosen time and day when the kind changes", () => {
    expect(withEvery({ every: "week", at: "07:30", day: 5 }, "day")).toEqual({ every: "day", at: "07:30" });
    expect(withEvery({ every: "day", at: "07:30" }, "week")).toEqual({ every: "week", at: "07:30", day: 1 });
    expect(withEvery({ every: "day", at: "07:30" }, "hour")).toEqual({ every: "hour" });
  });
  it("says a moment as his own day", () => {
    expect(momentFacts(at(9), now)[0]).toBe("Today");
    expect(momentFacts(at(9, 0, 1), now)[0]).toBe("Tomorrow");
    expect(momentFacts(at(9, 0, -1), now)[0]).toBe("Yesterday");
    expect(momentFacts(at(9, 30), now)[1]).toBe("9:30 AM");
  });
  it("puts a late check-in in the warn colour, and says nothing with no rhythm", () => {
    expect(checkinFact({ late: true, next_due_at: at(9), rhythm: { every: "day", at: "09:00" } }, now)).toEqual({ text: "Late to Check In", tone: "warn" });
    expect(checkinFact({ late: false, next_due_at: at(9, 0, 1), rhythm: { every: "day", at: "09:00" } }, now)).toEqual({ text: "Checks In Tomorrow 9:00 AM" });
    expect(checkinFact({ late: false, next_due_at: null, rhythm: { every: "none" } }, now)).toBeNull();
  });
  it("counts what waits, and a zero says nothing", () => {
    expect(waitingFacts({ room: 2, questions: 0, answers: 1, handoffs: 0, requests: 1, work: 3 })).toEqual(["2 Messages", "1 Answer", "1 Decision on Its Asks"]);
  });
  it("a bubble says one fact about who: his own only whom it went to", () => {
    const m = (over: Partial<RoomMessage>): RoomMessage => ({ id: "1", from: "Dave", from_kind: "user", from_connection: null, to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: "x", at: at(9), ...over });
    expect(bubbleWho(m({}))).toBeNull();
    expect(bubbleWho(m({ to: "agent", to_name: "Astra" }))).toBe("To Astra");
    expect(bubbleWho(m({ from: "Astra", from_kind: "agent" }))).toBe("Astra");
    expect(bubbleWho(m({ from: "Astra", from_kind: "agent", to: "owner" }))).toBe("Astra to You");
    // Two assistants on one connection (22 December 2026): the seat is the name, the connection says whose key.
    expect(bubbleWho(m({ from: "Claude", from_kind: "agent", author_seat: "Duet" }))).toBe("Duet (Claude)");
    expect(lastWords(m({ from: "Claude", from_kind: "agent", author_seat: "Duet" }))).toBe("Last From Duet (Claude)");
    expect(lastWords(m({}))).toBe("Last From You");
    expect(lastWords(m({ from: "Astra", from_kind: "agent" }))).toBe("Last From Astra");
  });
  it("groups the room by day, oldest first", () => {
    const m = (id: string, when: string): RoomMessage => ({ id, from: "Dave", from_kind: "user", from_connection: null, to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: id, at: when });
    const days = byDay([m("b", at(10)), m("a", at(9, 0, -1)), m("c", at(11))], now);
    // fine:36 "Today or yesterday with date" (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins).
    expect(days.map((d) => d.day)).toEqual([expect.stringMatching(/^Yesterday, [A-Z][a-z]{2} \d{1,2}$/), expect.stringMatching(/^Today, [A-Z][a-z]{2} \d{1,2}$/)]);
    expect(days[1]!.msgs.map((x) => x.id)).toEqual(["b", "c"]);
  });
  it("never offers Free on an ask to change his records", () => {
    expect(TIERS_FOR.request).toEqual(["ask", "never"]);
    for (const a of ["read", "talk", "ask", "coordinate"] as const) expect(TIERS_FOR[a]).not.toContain("ask");
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
const overview: HubOverview = {
  ai: "ok",
  connections: [
    { id: "c1", display_name: "Astra", provider_key: "manual", status: "connected", transport: "https", mode: "help_me", verified_capabilities: [], revision: 1, last_used_at: null, revoked_at: null, created_at: at(8), open_grants: 0, grants: [], project_id: null, project_title: null },
    { id: "c2", display_name: "Alfred", provider_key: "manual", status: "connected", transport: "https", mode: "help_me", verified_capabilities: [], revision: 1, last_used_at: null, revoked_at: null, created_at: at(8), open_grants: 0, grants: [], project_id: null, project_title: null },
  ],
  projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [],
};
const agent = (id: string, name: string, over: Partial<HubAgent> = {}): HubAgent => ({
  connection_id: id, display_name: name, status: "connected", rhythm: { every: "day", at: "09:00" }, timezone: "UTC",
  policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "ask" },
  last_checkin_at: at(9, 0, -1), next_due_at: at(9, 0, 1), late: false, waiting: { room: 1, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 }, ...over,
});
const room: RoomMessage[] = [
  { id: "m1", from: "Dave", from_kind: "user", from_connection: null, to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: "Morning, all of you", at: at(8) },
  { id: "m2", from: "Astra", from_kind: "agent", from_connection: "c1", to: "owner", to_connection: null, to_name: null, work_item_id: null, body: "The agenda page is ready for your eyes", at: at(8, 30) },
];
const hub: AgentHub = { agents: [agent("c1", "Astra"), agent("c2", "Alfred", { late: true })], room };
const waiting: AgentWaiting = { room: [room[0]!], questions_for_me: [], answers: [], handoffs_offered: [], requests_decided: [], work: [] };

/** The intake's own answers (0093). Left out, the database "has no such function" and the page draws no day row, as before 0093. */
let intake: { grants: { connection: string; name: string; day: "free" | "never" }[]; sections: { connection: string; name: string; lines: string[] }[] } | null = null;
let build: { connection: string; name: string; build: "ask" | "free" | "never" }[] | null = null;
function rig(withHub = true) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const table: Record<string, (a: Record<string, unknown>) => unknown> = {
    hub_overview: () => overview,
    decision_dependencies_check: () => ({ suggested: 0 }),
    ...(withHub ? {
      agent_hub_overview: () => hub,
      agent_waiting: () => waiting,
      room_post_once: (a) => ({ ...room[0]!, id: "m9", body: a.p_body }),
      agent_hub_set: (a) => ({ connection_id: a.p_connection, rhythm: a.p_rhythm, timezone: a.p_timezone, policy: a.p_policy, last_checkin_at: null, next_due_at: null, late: false }),
      ...(intake ? { intake_digest: () => ({ raised: [], ...intake }), intake_grant_set: (a: Record<string, unknown>) => ({ ok: true, day: a.p_day }) } : {}),
      ...(build ? { build_grants: () => ({ grants: build }), build_grant_set: (a: Record<string, unknown>) => ({ ok: true, build: a.p_build }) } : {}),
    } : {}),
  };
  const client: RpcClient = { rpc: async (fn, args) => { calls.push({ fn, args: args ?? {} }); const f = table[fn]; return f ? { data: f(args ?? {}), error: null } : { data: null, error: { message: "no such function" } }; } };
  return { client, calls };
}
let n = 0;
const mount = (client: RpcClient) => { n += 1; render(<NotesProvider userId={`hub-${n}-${Date.now()}`}><HubFlow onBack={() => {}} client={client} /></NotesProvider>); };

// Hub A (Dave, 22 December 2026: "Where a pick and the current app disagree, the pick wins."): outcomes, Waiting For, Room, permissions.
describe("the Hub's order", () => {
  it("draws the Room above the AI switch and the assistants", async () => {
    const { client } = rig();
    mount(client);
    const room = await screen.findByText(ROOM_WORDS.row);
    const ai = screen.getByRole("switch", { name: "AI on or off" });
    expect(room.compareDocumentPosition(ai) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("the Room", () => {
  it("its row says who spoke last; it opens to the thread, his on the right, an assistant's with its name", async () => {
    const { client } = rig();
    mount(client);
    expect(await screen.findByText("Last From Astra")).toBeInTheDocument();
    fireEvent.click(screen.getByText(ROOM_WORDS.row));
    expect(await screen.findByText("Morning, all of you")).toBeInTheDocument();
    expect(screen.getByText("Morning, all of you").closest(".chat-bubble")!.className).toContain("chat-user");
    expect(screen.getByText("The agenda page is ready for your eyes").closest(".chat-bubble")!.className).toContain("chat-jarvis");
    expect(screen.getByText("Astra to You")).toBeInTheDocument();
    // fine:36 "Today or yesterday with date" (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins).
    expect(document.querySelector(".day-divide")!.textContent).toMatch(/^Today, /);
  });

  it("sends to everyone by default, and to one assistant once he picks it", async () => {
    const { client, calls } = rig();
    mount(client);
    fireEvent.click(await screen.findByText(ROOM_WORDS.row));
    const box = await screen.findByPlaceholderText(ROOM_WORDS.placeholder);
    fireEvent.change(box, { target: { value: "  Hold the release until Monday  " } });
    fireEvent.click(screen.getByLabelText("Send"));
    await waitFor(() => expect(calls.some((c) => c.fn === "room_post_once")).toBe(true));
    expect(calls.find((c) => c.fn === "room_post_once")!.args).toEqual({ p_body: "Hold the release until Monday", p_to: null, p_key: expect.any(String) });

    fireEvent.click(screen.getByLabelText(ROOM_WORDS.pickTo));
    fireEvent.click((await screen.findAllByText("Alfred")).at(-1)!);
    expect(screen.getByText("To Alfred")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(ROOM_WORDS.message("Alfred")), { target: { value: "Your turn" } });
    fireEvent.click(screen.getByLabelText("Send"));
    await waitFor(() => expect(calls.filter((c) => c.fn === "room_post_once").length).toBe(2));
    expect(calls.filter((c) => c.fn === "room_post_once")[1]!.args).toEqual({ p_body: "Your turn", p_to: "c2", p_key: expect.any(String) });
  });

  it("stays current while open: a new message appears without leaving, and nothing is read once it closes", async () => {
    const { client, calls } = rig();
    const later: RoomMessage = { id: "m3", from: "Alfred", from_kind: "agent", from_connection: "c2", to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: "Keys are moving", at: at(9) };
    let live = room;
    let signal: () => void = () => {};
    const listening = {
      channel: () => ({
        on: (_event: string, { table }: { table: string }, fn: () => void) => { if (table === "agent_room_message") signal = fn; },
        subscribe: () => {},
      }),
      removeChannel: () => {},
    };
    const connected: RpcClient = { ...listening, rpc: async (fn, args) => fn === "agent_hub_overview" ? (calls.push({ fn, args: args ?? {} }), { data: { ...hub, room: live }, error: null }) : client.rpc(fn, args) };
    n += 1;
    render(<NotesProvider userId={`hub-${n}-${Date.now()}`}><HubFlow onBack={() => {}} client={connected} /></NotesProvider>);
    fireEvent.click(await screen.findByText(ROOM_WORDS.row));
    await screen.findByText("Morning, all of you");
    live = [...room, later];
    await act(async () => { signal(); });
    expect(await screen.findByText("Keys are moving", {}, { timeout: 2000 })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Assistants"));
    await screen.findByText(ROOM_WORDS.row);
    const after = calls.filter((c) => c.fn === "agent_hub_overview").length;
    await act(async () => { signal(); });
    expect(calls.filter((c) => c.fn === "agent_hub_overview").length).toBe(after);
  });

  it("before the hub answers, its row says when it opens and the thread does not open", async () => {
    const { client } = rig(false);
    mount(client);
    expect(await screen.findByText(ROOM_WORDS.closed)).toBeInTheDocument();
    fireEvent.click(screen.getByText(ROOM_WORDS.row));
    expect(screen.queryByPlaceholderText(ROOM_WORDS.placeholder)).toBeNull();
  });
});

describe("an assistant's check-in, tiers and inbox", () => {
  it("a late assistant's row says so in the warn colour", async () => {
    const { client } = rig();
    mount(client);
    const late = await screen.findByText("Late to Check In");
    expect(late.className).toContain("warn");
    expect(late.closest(".row")!.textContent).toContain("Alfred");
  });

  it("his rhythm saves with his time zone and the tiers as they are", async () => {
    const { client, calls } = rig();
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    expect(await screen.findByText("Check-In")).toBeInTheDocument();
    expect(screen.getByText("Last Checked In")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Rhythm"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Every 4 Hours" }));
    await waitFor(() => expect(calls.some((c) => c.fn === "agent_hub_set")).toBe(true));
    const a = calls.find((c) => c.fn === "agent_hub_set")!.args;
    expect(a.p_connection).toBe("c1");
    expect(a.p_rhythm).toEqual({ every: "four_hours" });
    expect(typeof a.p_timezone).toBe("string");
    expect(a.p_policy).toEqual(hub.agents[0]!.policy);
  });

  it("a tier is his tap: Talk in the Room set to Never", async () => {
    const { client, calls } = rig();
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    fireEvent.click(await screen.findByText("Talk in the Room"));
    const sheet = document.querySelector(".sheet-scrim")!;
    expect(sheet.textContent).toContain("You’re Free");
    expect(sheet.textContent).not.toContain("Ask Me");
    fireEvent.click([...sheet.querySelectorAll(".row")].find((r) => r.textContent?.startsWith("Never"))!);
    await waitFor(() => expect(calls.some((c) => c.fn === "agent_hub_set")).toBe(true));
    expect((calls.find((c) => c.fn === "agent_hub_set")!.args.p_policy as Record<string, string>).talk).toBe("never");
  });

  // Dave, 24 December 2026: "the amount of power the user allows the app and the AI agents to have, that's what it should boil down to."
  it("seeing his day at check-in is his switch for this assistant: a new one stands under Never, and his tap sets it free", async () => {
    intake = { grants: [{ connection: "c1", name: "Astra", day: "never" }], sections: [] };
    const { client, calls } = rig();
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    fireEvent.click(await screen.findByRole("button", { name: /Never/ }));
    fireEvent.click(await screen.findByText("See Your Day"));
    const sheet = document.querySelector(".sheet-scrim")!;
    expect(sheet.textContent).not.toContain("Ask Me");
    fireEvent.click([...sheet.querySelectorAll(".row")].find((r) => r.textContent?.startsWith("You’re Free"))!);
    await waitFor(() => expect(calls.find((c) => c.fn === "intake_grant_set")?.args).toEqual({ p_connection: "c1", p_day: "free" }));
    intake = null;
  });
  it("what the assistant says it checks for him is listed in its own words, only while it may see his day", async () => {
    intake = { grants: [{ connection: "c1", name: "Astra", day: "free" }], sections: [{ connection: "c1", name: "Astra", lines: ["Recruiting and work email", "Calendar and commute"] }] };
    const { client } = rig();
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    expect(await screen.findByText("What It Checks for You")).toBeInTheDocument();
    expect(screen.getByText("Calendar and commute")).toBeInTheDocument();
    intake = null;
  });
  it("a database without the intake draws no day row and no checks", async () => {
    const { client } = rig();
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    await screen.findByText("Waiting for Astra");
    expect(screen.queryByText("See Your Day")).toBeNull();
    expect(screen.queryByText("What It Checks for You")).toBeNull();
  });

  // 0102. "We should make it so users automatically get progress trackers for builds", inside his settings frame: whether an assistant's
  // build starts itself or waits on his Approve is his switch per assistant, Ask Me until he moves it.
  it("starting a build is his switch for this assistant: it stands under Ask Me, offers all three, and his tap sets it free", async () => {
    build = [{ connection: "c1", name: "Astra", build: "ask" }];
    const { client, calls } = rig();
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    fireEvent.click(await screen.findByRole("button", { name: /Ask Me/ }));
    fireEvent.click(await screen.findByText("Start a Build"));
    const sheet = document.querySelector(".sheet-scrim")!;
    expect([...sheet.querySelectorAll(".row")].map((r) => r.textContent?.replace("Chosen", ""))).toEqual(["You’re Free", "Ask Me", "Never"]);
    expect([...sheet.querySelectorAll(".row")].find((r) => r.textContent?.includes("Chosen"))!.textContent).toContain("Ask Me");
    fireEvent.click([...sheet.querySelectorAll(".row")].find((r) => r.textContent?.startsWith("You’re Free"))!);
    await waitFor(() => expect(calls.find((c) => c.fn === "build_grant_set")?.args).toEqual({ p_connection: "c1", p_build: "free" }));
    build = null;
  });
  it("an assistant the database has no word for asks, and a database without 0102 draws no build row", async () => {
    build = [];
    let r = rig();
    mount(r.client);
    fireEvent.click(await screen.findByText("Astra"));
    fireEvent.click(await screen.findByRole("button", { name: /Ask Me/ }));
    expect(await screen.findByText("Start a Build")).toBeInTheDocument();
    cleanup();
    build = null;
    r = rig();
    mount(r.client);
    fireEvent.click(await screen.findByText("Astra"));
    await screen.findByText("Waiting for Astra");
    expect(r.calls.some((c) => c.fn === "build_grants"), "it is asked").toBe(true);
    for (const b of screen.queryAllByRole("button", { name: /Ask Me|You’re Free|Never/ })) fireEvent.click(b);
    expect(screen.queryByText("Start a Build")).toBeNull();
  });

  it("what is not offered to an assistant at all is listed under Never, and its inbox shows what waits", async () => {
    const { client } = rig();
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    expect(await screen.findByText("Waiting for Astra")).toBeInTheDocument();
    expect(await screen.findByText("Morning, all of you")).toBeInTheDocument();
    expect(screen.getByText("From Dave")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Never/ }));
    expect(screen.getByText("Any Calendar Change")).toBeInTheDocument();
    expect(screen.getByText("Anything That Spends Money")).toBeInTheDocument();
  });

  it("before the hub answers, the page says when the three groups open", async () => {
    const { client } = rig(false);
    mount(client);
    fireEvent.click(await screen.findByText("Astra"));
    expect(await screen.findByText(HUB_CLOSED)).toBeInTheDocument();
    expect(screen.queryByText("Check-In")).toBeNull();
  });
});

it("waitingRows reads every kind in the order the assistant will", () => {
  const rows = waitingRows({ ...waiting, answers: [{ id: "q1", question: "Ship Friday?" } as never], work: [{ id: "w1", title: "Agenda", status: "in_progress" }] });
  expect(rows.map((r) => r.fact)).toEqual(["From Dave", "Your Answer", "Its Work"]);
});
