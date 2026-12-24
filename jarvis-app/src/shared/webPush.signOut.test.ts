// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));

// 10/10 ITEM 29: a phone nobody is signed in on gets nobody's pings.
describe("signing out", () => {
  it("takes this phone off the account's list, and does nothing where alerts were never on", async () => {
    const { signOutWebPush } = await import("./webPush");
    const calls: { method?: string; body?: string; auth?: string }[] = [];
    const fetchImpl = (async (_u: unknown, init?: RequestInit) => { calls.push({ method: init?.method, body: String(init?.body), auth: (init?.headers as Record<string, string>)?.Authorization }); return new Response("{}", { status: 200 }); }) as typeof fetch;
    localStorage.removeItem("jarvis.webpush.v1");
    await signOutWebPush({ getToken: () => "tok", fetchImpl });
    expect(calls).toEqual([]);

    localStorage.setItem("jarvis.webpush.v1", JSON.stringify({ on: true, endpoint: "https://push.example/abc", token: "dev-1" }));
    await signOutWebPush({ getToken: () => "tok", fetchImpl });
    expect(calls).toEqual([{ method: "DELETE", body: JSON.stringify({ endpoint: "https://push.example/abc", token: "dev-1" }), auth: "Bearer tok" }]);
    expect(JSON.parse(localStorage.getItem("jarvis.webpush.v1")!)).toEqual({ on: false });
  });
});
