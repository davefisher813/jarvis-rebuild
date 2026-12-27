// @vitest-environment jsdom
// SETTINGS B, THE OTHER THREE PAGES (Dave picked B from two drawings, 25 December 2026: "Build B"). The rule for all of them: nothing drawn
// here is a claim the app does not keep. A switch stops what it says, a tier is the tier the chat obeys, a count is counted, and a choice the
// server is not reading yet is not offered.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useCategories, useChat, useProfile } from "../data/NotesProvider";
import { readsOf } from "../ai/aiGate";
import { getAIReads, setAIReads } from "../ai/levelStore";
import { AIService } from "../ai/AIService";
import { doneWithoutAsking } from "../chat/record";
import type { ChatMessage } from "../chat/ChatService";
import type { RpcClient } from "../substrate/agentClient";
import { readPingKinds, setPingKind } from "../push/pingKinds";
import WhatItSeesPage from "./WhatItSeesPage";
import WhatItMayDoPage from "./WhatItMayDoPage";
import NotificationsPage from "./NotificationsPage";
import * as webPush from "../shared/webPush";
import SettingsPage from "../more/SettingsPage";
import { AI_RULES, MOVED } from "./homes";

beforeEach(() => localStorage.clear());
afterEach(() => { setAIReads(undefined); vi.unstubAllEnvs(); });
let n = 0;

describe("What It Sees", () => {
  let profile!: ReturnType<typeof useProfile>, cats!: ReturnType<typeof useCategories>;
  const Grab = () => { profile = useProfile(); cats = useCategories(); return null; };
  const grants = (rows: unknown[]) => ({ rpc: async () => ({ data: { grants: rows, raised: [], sections: [] }, error: null }) }) as unknown as RpcClient;
  async function open(client: RpcClient | null = null) {
    const id = `u-sees-page-${++n}`;
    const v = render(<NotesProvider userId={id}><Grab /></NotesProvider>);
    await profile.save({ name: "D", aiSeesMoney: true, aiSeesHealth: true });
    await cats.create("Family", "blue");
    v.rerender(<NotesProvider userId={id}><Grab /><WhatItSeesPage onBack={() => {}} onAreas={() => {}} client={client} /></NotesProvider>);
    await screen.findByText("HAiGEN's Own AI May Read");
    return v;
  }

  it("one switch per kind, and turning one off stops the very next call", async () => {
    await open();
    for (const l of ["Tasks and Reminders", "Your Schedule", "Notes", "Your Email", "Money", "Health"]) expect(screen.getByLabelText(l)).toBeInTheDocument();
    let sent = 0;
    const svc = new AIService({ available: true, fetchImpl: (async () => { sent++; return new Response("{}"); }) as typeof fetch });
    await svc.complete([{ role: "user", content: "x" }], undefined, { reads: ["email"] });
    expect(sent).toBe(1);
    fireEvent.click(screen.getByLabelText("Your Email"));
    // Before the save has landed: the tap itself is what stops it.
    await expect(svc.complete([{ role: "user", content: "x" }], undefined, { reads: ["email"] })).rejects.toThrow("may not read your email");
    expect(sent).toBe(1);
    await waitFor(async () => expect(readsOf(await profile.get())).toEqual({ email: false }));
  });

  it("a save that does not land puts the switch and the session back", async () => {
    await open();
    vi.spyOn(profile, "save").mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByLabelText("Money"));
    await waitFor(() => expect(getAIReads()).toEqual({}));
  });

  it("says what each assistant sees from the server's own answer, and draws no list without one", async () => {
    await open(grants([{ connection: "a", name: "Dot", day: "free" }, { connection: "b", name: "Claude", day: "never" }]));
    expect((await screen.findByText("Dot")).closest(".row")).toHaveTextContent("Sees Your Day");
    expect(screen.getByText("Claude").closest(".row")).toHaveTextContent("Not Your Day");
    await act(async () => {});
  });
  it("with no answer there is no assistants section", async () => {
    await open({ rpc: async () => ({ data: null, error: { message: "gone" } }) } as unknown as RpcClient);
    await act(async () => {});
    expect(screen.queryByText("Your Assistants")).toBeNull();
    expect(screen.getByText("Private Areas").closest(".row")).toHaveTextContent("None Yet");
  });
});

describe("What HAiGEN May Do", () => {
  const msg = (id: string, ago: number, provenance: object, text = "Saved: Dinner\nFri 7 PM"): ChatMessage => ({ id, data: { role: "jarvis", text, ts: new Date(Date.now() - ago).toISOString(), provenance } }) as unknown as ChatMessage;
  const DAY = 86_400_000;

  it("counts only what was done with no card, in the last seven days, and not one he undid", () => {
    const inbox = { kind: "action", inverse: { effect: "add", task: "t", version: "v" }, operation: { id: "op1", tool: "create_task", state: "saved" } };
    const rows = [
      msg("old", 8 * DAY, { kind: "action", free: true }),
      msg("asked", DAY, { kind: "action", refs: [] }),
      msg("free", DAY, { kind: "action", free: true }),
      msg("inbox", DAY / 2, inbox, "Added Milk"),
      msg("gone", DAY / 3, { ...inbox, operation: { ...inbox.operation, id: "op2" } }),
      msg("undone", DAY / 4, { kind: "action", operation: { id: "op2", tool: "create_task", state: "undone" } }),
    ];
    const got = doneWithoutAsking(rows);
    expect(got.map((r) => r.m.id)).toEqual(["inbox", "free"]);
    expect(got.map((r) => r.undo)).toEqual([true, false]);
    expect(got[1]!.text).toBe("Saved: Dinner");
  });

  it("his tiers, the floor with nothing to tap, and the count opens the list", async () => {
    vi.stubEnv("VITE_JARVIS_FLAGS", "chat_tools_v1");
    let chat!: ReturnType<typeof useChat>;
    const Grab = () => { chat = useChat(); return null; };
    const v = render(<NotesProvider userId="u-maydo"><Grab /></NotesProvider>);
    await chat.append({ role: "jarvis", text: "Saved: Dinner\nFri 7 PM", provenance: { kind: "action", free: true } });
    v.rerender(<NotesProvider userId="u-maydo"><Grab /><WhatItMayDoPage onBack={() => {}} /></NotesProvider>);
    // His own words save at once for everybody (Dave, 26 December 2026: "his own words save tasks, notes, reminders, paid expenses and Waiting items at
    // once"); what a new account is asked first about is its calendar, a tier of its own. (Until then this said nothing was free.)
    expect(screen.getByRole("button", { name: /You’re Free/ })).toHaveTextContent("1");
    expect(screen.getByText(/^Tasks, Reminders, Notes, Facts, Decisions/)).toBeInTheDocument();
    expect(screen.queryByText("Any Other Task or Reminder")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ask Me/ }));
    fireEvent.click(screen.getByText("Move an Event You Typed"));
    fireEvent.click(await screen.findByText("You’re Free", { selector: ".opt-label, .conn-name, .row *" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /You’re Free/ })).toHaveTextContent("2"));
    for (const l of ["Delete Anything", "Send a Message or an Email", "Spend Money", "Change These Settings"]) expect(screen.getByText(l).closest("[role=button],button")).toBeNull();
    fireEvent.click(await screen.findByText("1 Change in the Last 7 Days"));
    expect(screen.getByText("Saved: Dinner")).toBeInTheDocument();
  });
});

describe("What Buzzes", () => {
  const client = (data: unknown, error: unknown = null) => ({ rpc: vi.fn(async () => ({ data, error })) }) as unknown as RpcClient;
  it("is offered only when the server says it is reading the choices", async () => {
    expect(await readPingKinds(null)).toBeNull();
    expect(await readPingKinds(client(null, { message: "no such function" }))).toBeNull();
    expect(await readPingKinds(client({ ok: true, live: false, kinds: {} }))).toBeNull();
    expect(await readPingKinds(client({ ok: true, live: true, kinds: { message: "quiet" } }))).toEqual({ message: "quiet", question: "buzz", request: "buzz", trouble: "buzz" });
  });
  it("a choice counts as saved only when the server holds it and is reading it", async () => {
    expect(await setPingKind(client({ ok: true, live: true }), "message", "quiet")).toBe(true);
    expect(await setPingKind(client({ ok: true, live: false }), "message", "quiet")).toBe(false);
    expect(await setPingKind(client({ ok: false, code: "BAD_KIND" }), "message", "quiet")).toBe(false);
    expect(await setPingKind(client(null, { message: "x" }), "message", "quiet")).toBe(false);
  });
});

describe("When It Interrupts You, with alerts on", () => {
  it("counts the day's alerts once, not again each time the count is drawn", async () => {
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("on" as never);
    const board = vi.spyOn(webPush, "phoneBoard").mockImplementation(async () => ({ pings: 9, missed: 0, got: 9, p50_ms: 1900, p95_ms: 3100, max_ms: 3100 }) as never);
    render(<NotesProvider userId="u-int"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    expect(await screen.findByText("Alerts in the Last Day")).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
    expect(board.mock.calls.length).toBeLessThanOrEqual(2);
    // The server is not answering for the kinds in a test build, so none are offered.
    expect(screen.queryByText("What Buzzes")).toBeNull();
    vi.restoreAllMocks();
  });
});

// THE FRONT PAGE IS NO LONGER BUILD B'S (26 December 2026). Dave's W18 ruling, adopted that day, makes Settings a closed list of five and takes
// these three pages out of it ("Never in Settings: per-AI freedom rows, notification or check-in rhythm controls"). The pages above are unchanged
// and stand where their subject is: What HAiGEN May Do and What It Sees on the AI Hub, When It Interrupts You on Needs You (settings/homes.ts).
describe("the front page is the closed five", () => {
  it("draws none of Build B's three, and each of its five lines opens its own page", () => {
    const go = vi.fn();
    const { container } = render(<NotesProvider userId="u-front"><SettingsPage onNavigate={go} /></NotesProvider>);
    expect([...container.querySelectorAll("h2")]).toHaveLength(0);
    expect(screen.queryByLabelText("Search Settings")).toBeNull();
    for (const gone of ["What HAiGEN May Do", "What It Sees", "What It Remembers", "When It Interrupts You"]) expect(screen.queryByText(gone)).toBeNull();
    for (const [label, route] of [["You", "account"], ["Your Subscription", "subscription"], ["Where Your Information Comes From", "connections"], ["Your Data", "yourdata"], ["Voice and Speaking", "voice"]] as const) {
      fireEvent.click(screen.getByText(label)); expect(go).toHaveBeenLastCalledWith(route);
    }
  });

  it("each page that left has a home that is not Settings, and a word that finds it", () => {
    expect(MOVED.map((m) => m.route)).toEqual(expect.arrayContaining(["aicontrol", "maydo", "sees", "feedbackstyle", "notifsettings", "appearance", "booking", "training", "emailsignatures", "system"]));
    for (const m of MOVED) expect(m.home, m.route).not.toBe("Settings");
    expect(AI_RULES.map((r) => r.route)).toEqual(["aicontrol", "maydo", "sees", "feedbackstyle"]);
  });
});
