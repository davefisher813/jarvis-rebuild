// @vitest-environment jsdom
// ONE ASSISTANT, QUIET, ON ITS OWN PAGE (line 17 of his 26 December list; migration 0106). His switch for whether that assistant's
// messages buzz his phone stands on the assistant's page on the AI Hub. The server holds it, because the server sends the buzz, and no
// row is drawn until the server says it is reading the list: a switch that changed nothing would be a lie.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AgentDetail from "./AgentDetail";
import type { HubAgent, HubConnection, RpcClient } from "./hubClient";
import { QUIET_WORDS, forgetRoomQuiet, setRoomQuiet, useRoomQuiet } from "./roomQuiet";
import { resetToasts, subscribeToast, type ToastState } from "../shared/toast";

const connection = { id: "c1", display_name: "Dot", provider_key: "manual", status: "connected", transport: "https", mode: "help_me", verified_capabilities: [], revision: 1,
  last_used_at: null, revoked_at: null, created_at: new Date().toISOString(), open_grants: 0, grants: [], project_id: null, project_title: null } as unknown as HubConnection;
const hubAgent = { connection_id: "c1", display_name: "Dot", status: "connected", rhythm: { every: "none" }, timezone: "UTC",
  policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "ask" }, last_checkin_at: null, next_due_at: null, late: false,
  waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } } as unknown as HubAgent;

let server: { has: boolean; live: boolean; quiet: string[]; refuse: boolean };
let calls: Array<[string, Record<string, unknown>]> = [];
const client: RpcClient = { rpc: async (fn, a) => {
  calls.push([fn, a ?? {}]);
  if (fn === "owner_ping_agents") return server.has ? { data: { ok: true, live: server.live, quiet: server.quiet }, error: null } : { data: null, error: { code: "PGRST202", message: "no such function" } };
  if (fn === "owner_ping_agent_set") {
    if (server.refuse) return { data: { ok: false, code: "NOT_FOUND" }, error: null };
    server.quiet = a!.p_how === "quiet" ? [...server.quiet, String(a!.p_connection)] : server.quiet.filter((x) => x !== a!.p_connection);
    return { data: { ok: true, live: true }, error: null };
  }
  return { data: null, error: { message: "no such function" } };
} };
const mount = () => render(<AgentDetail client={client} connection={connection} projects={[]} aiAllowed offline={false} onBack={() => {}} onChanged={() => {}} onPreview={() => {}} hubAgent={hubAgent} hubOpen />);
const sets = () => calls.filter(([fn]) => fn === "owner_ping_agent_set");
const pickFromMenu = async (to: string) => {
  fireEvent.click(screen.getByRole("button", { name: QUIET_WORDS.label }));
  await act(async () => { fireEvent.click(await screen.findByRole("menuitemradio", { name: to })); });
};

let toast: ToastState | null = null;
let off = () => {};
beforeEach(() => { localStorage.clear(); forgetRoomQuiet(); calls = []; server = { has: true, live: true, quiet: [], refuse: false }; toast = null; off = subscribeToast((t) => { if (t) toast = t; }); });
afterEach(() => { cleanup(); off(); act(() => resetToasts()); forgetRoomQuiet(); });

describe("Its Messages to You, on the assistant's own page", () => {
  it("stands at Buzz until he moves it, and his pick of Quiet is set on the server for that assistant", async () => {
    mount();
    const row = (await screen.findByText(QUIET_WORDS.label)).closest(".row")!;
    expect(row).toHaveTextContent("Buzz");
    expect(row).toHaveTextContent("Quiet Stops the Buzz, Never the Message");
    await pickFromMenu("Quiet");
    await waitFor(() => expect(sets()).toEqual([["owner_ping_agent_set", { p_connection: "c1", p_how: "quiet" }]]));
    expect(screen.getByText(QUIET_WORDS.label).closest(".row")).toHaveTextContent("Quiet");
  });

  it("an assistant already quiet reads Quiet, and Buzz takes it off", async () => {
    server.quiet = ["c1"];
    mount();
    await waitFor(() => expect(screen.getByRole("button", { name: QUIET_WORDS.label })).toHaveTextContent("Quiet"));
    await pickFromMenu("Buzz");
    await waitFor(() => expect(sets()).toEqual([["owner_ping_agent_set", { p_connection: "c1", p_how: "buzz" }]]));
    expect(screen.getByRole("button", { name: QUIET_WORDS.label })).toHaveTextContent("Buzz");
  });

  it("a pick the server refuses goes back to what it was, and says so", async () => {
    server.refuse = true;
    mount();
    await screen.findByText(QUIET_WORDS.label);
    await pickFromMenu("Quiet");
    await waitFor(() => expect(toast).toMatchObject({ error: true, message: QUIET_WORDS.failed }));
    expect(screen.getByRole("button", { name: QUIET_WORDS.label })).toHaveTextContent("Buzz");
  });

  it("a database without 0106 draws no row, and one that is not reading the list draws none either", async () => {
    server.has = false;
    mount();
    await waitFor(() => expect(calls.some(([fn]) => fn === "owner_ping_agents"), "it is asked").toBe(true));
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(QUIET_WORDS.label)).toBeNull();
    cleanup(); forgetRoomQuiet(); calls = [];
    server = { has: true, live: false, quiet: ["c1"], refuse: false };
    mount();
    await waitFor(() => expect(calls.some(([fn]) => fn === "owner_ping_agents")).toBe(true));
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(QUIET_WORDS.label)).toBeNull();
  });

  it("nothing is set while the server is not reading the list", async () => {
    server.live = false;
    function Probe() { useRoomQuiet(client); return null; }
    render(<Probe />);
    await waitFor(() => expect(calls.some(([fn]) => fn === "owner_ping_agents")).toBe(true));
    expect(await setRoomQuiet("c1", true)).toBe(false);
    expect(sets()).toEqual([]);
  });
});
