// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ConnectAssistant from "./ConnectAssistant";
import { isConnectPath, platformOf, rememberConnect, takePendingConnect } from "./connectRoute";
import type { RpcClient } from "../hub/hubClient";

// THE CONSENT PAGE (the connector door, 21 December 2026). Dave picks the assistant; his device makes its key and sets only the
// hash; the key goes to HAiGEN's sign-in once and he is sent back to the platform. He never sees, copies or pastes it.

const SEARCH = "?response_type=code&client_id=hgc_x.y&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&state=s1&code_challenge=" + "c".repeat(43) + "&code_challenge_method=S256";

function rig() {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const client: RpcClient = {
    rpc: async (fn, args) => {
      calls.push({ fn, args: args as Record<string, unknown> });
      if (fn === "agent_hub_overview") return { data: { agents: [
        { connection_id: "c-duet", display_name: "Duet", status: "connected" },
        { connection_id: "c-old", display_name: "Old", status: "revoked" },
      ], room: [] }, error: null };
      if (fn === "connection_key_set") return { data: { connection_id: args?.p_connection, status: "connected", auth_epoch: 2, display_name: "Duet" }, error: null };
      if (fn === "connection_add_manual") return { data: { connection_id: "c-new", status: "manual" }, error: null };
      return { data: null, error: { message: "unknown" } };
    },
  } as RpcClient;
  return { client, calls };
}

const posts: { path: string; body: Record<string, unknown> }[] = [];
beforeEach(() => {
  posts.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (path: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    posts.push({ path, body });
    if (path === "/oauth/describe") return new Response(JSON.stringify({ client_name: "Claude", redirect_host: "claude.ai" }), { status: 200 });
    if (path === "/oauth/code") return new Response(JSON.stringify({ redirect: body.deny ? "https://claude.ai/cb?error=access_denied&state=s1" : "https://claude.ai/cb?code=hgo_x&state=s1" }), { status: 200 });
    return new Response("{}", { status: 404 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("the connect page", () => {
  it("names the platform and lists his live assistants, plus a new one", async () => {
    const { client } = rig();
    render(<ConnectAssistant client={client} search={SEARCH} go={() => {}} />);
    expect(await screen.findByRole("heading", { name: "Connect Claude" })).toBeTruthy();
    expect(await screen.findByLabelText("Pick Duet")).toBeTruthy();
    expect(screen.queryByLabelText("Pick Old")).toBeNull();
    expect(screen.getByLabelText("Pick a new assistant")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Allow" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("Allow keys the picked assistant by hash only, hands the key to the sign-in once, and goes back", async () => {
    const { client, calls } = rig();
    const go = vi.fn();
    render(<ConnectAssistant client={client} search={SEARCH} go={go} />);
    fireEvent.click(await screen.findByLabelText("Pick Duet"));
    await waitFor(() => expect((screen.getByRole("button", { name: "Allow" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(go).toHaveBeenCalledWith("https://claude.ai/cb?code=hgo_x&state=s1"));
    const keySet = calls.find((c) => c.fn === "connection_key_set")!;
    expect(keySet.args.p_connection).toBe("c-duet");
    expect(keySet.args.p_token_hash).toMatch(/^[0-9a-f]{64}$/);
    const code = posts.find((p) => p.path === "/oauth/code")!.body;
    expect(code.key).toMatch(/^jarvis_agent_/);
    expect(code).toMatchObject({ client_id: "hgc_x.y", redirect_uri: "https://claude.ai/api/mcp/auth_callback", state: "s1", code_challenge_method: "S256" });
    expect(JSON.stringify(calls)).not.toContain(code.key as string);
    expect(document.body.textContent).not.toContain(code.key as string);
  });

  it("a new assistant is made under the platform's name, then keyed", async () => {
    const { client, calls } = rig();
    const go = vi.fn();
    render(<ConnectAssistant client={client} search={SEARCH} go={go} />);
    await screen.findByRole("heading", { name: "Connect Claude" });
    fireEvent.click(await screen.findByLabelText("Pick a new assistant"));
    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect(calls.find((c) => c.fn === "connection_add_manual")!.args).toEqual({ p_display_name: "Claude" });
    expect(calls.find((c) => c.fn === "connection_key_set")!.args.p_connection).toBe("c-new");
  });

  it("Not Now makes no key and goes back refused", async () => {
    const { client, calls } = rig();
    const go = vi.fn();
    render(<ConnectAssistant client={client} search={SEARCH} go={go} />);
    await screen.findByLabelText("Pick Duet");
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    await waitFor(() => expect(go).toHaveBeenCalledWith("https://claude.ai/cb?error=access_denied&state=s1"));
    expect(calls.some((c) => c.fn === "connection_key_set")).toBe(false);
  });
});

describe("the /connect route", () => {
  it("is /connect only, and names who is asking", () => {
    expect(isConnectPath("/connect")).toBe(true);
    expect(isConnectPath("/connect/")).toBe(true);
    expect(isConnectPath("/connected")).toBe(false);
    expect(platformOf("claude.ai", null)).toBe("Claude");
    expect(platformOf("chatgpt.com", null)).toBe("ChatGPT");
    expect(platformOf("localhost", "Claude Code")).toBe("Claude Code");
  });

  it("resumes a sign-in that left the page, once, while fresh, and only to its own origin", () => {
    rememberConnect("https://app.example/connect?client_id=x", 1000);
    expect(takePendingConnect("https://app.example", 2000)).toBe("https://app.example/connect?client_id=x");
    expect(takePendingConnect("https://app.example", 2000)).toBeNull();
    rememberConnect("https://app.example/connect?client_id=x", 1000);
    expect(takePendingConnect("https://app.example", 1000 + 11 * 60 * 1000)).toBeNull();
    rememberConnect("https://evil.example/connect", 1000);
    expect(takePendingConnect("https://app.example", 2000)).toBeNull();
  });
});
