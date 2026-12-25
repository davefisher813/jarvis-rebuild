// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { isRefusal } from "./keepSession";

// HE SIGNS IN ONCE (Dave, 25 December 2026). The real Supabase client and the real AuthProvider, opened the way nearly every opening goes:
// the access token is an hour old and has to be renewed. Only the network is pretend. All five "not yet" cases put him on the
// Sign In page before, and the two marked "lost" threw the sign-in away for good.
const KEY = "sb-keep-auth-token";
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "");
const jwt = (exp: number) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp })}.c2ln`;
const session = (aged: number, refresh: string) => {
  const exp = Math.floor(Date.now() / 1000) + aged;
  return { access_token: jwt(exp), refresh_token: refresh, token_type: "bearer", expires_in: 3600, expires_at: exp, user: { id: "u1", email: "a@b.test", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" } };
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let wire: (url: string, init?: RequestInit) => Promise<Response>;
let calls: string[];

async function open() {
  vi.resetModules();
  const { AuthProvider, useAuth } = await import("./AuthProvider");
  const seen: { value?: ReturnType<typeof useAuth> } = {};
  const Look = () => { seen.value = useAuth(); return null; };
  render(<AuthProvider><Look /></AuthProvider>);
  return () => seen.value!;
}
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const stored = () => localStorage.getItem(KEY);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T05:30:00Z") });
  vi.stubEnv("VITE_SUPABASE_URL", "https://keep.supabase.co");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon");
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (u: unknown, i?: RequestInit) => { calls.push(String(u)); return wire(String(u), i); }));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem(KEY, JSON.stringify(session(-3600, "r1")));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("opening the app when the hourly renewal does not go through", () => {
  const notYet: [string, () => Promise<Response>][] = [
    ["a server that never answers", () => new Promise(() => {})],
    ["no signal", async () => { throw new TypeError("Load failed"); }],
    ["a server that is down", async () => json(503, { message: "upstream" })],
    ["too many requests (lost)", async () => json(429, { code: "over_request_rate_limit", message: "slow down" })],
    ["a Wi-Fi sign-in page (lost)", async () => new Response("<html>Welcome to Hotel Wi-Fi</html>", { status: 200 })],
  ];
  it.each(notYet)("%s: he is in, and stays in", async (_name, answer) => {
    wire = answer;
    const get = await open();
    await pass(3_100);
    expect(get().ready).toBe(true);
    expect(get().session?.user.id).toBe("u1");
    await pass(120_000);
    expect(get().session?.user.id).toBe("u1");
    expect(stored()).toContain("r1");
  });

  it("the server comes back: it renews by itself, with nothing for him to do", async () => {
    wire = () => new Promise(() => {});
    const get = await open();
    await pass(60_000);
    wire = async () => json(200, session(3600, "r2"));
    await pass(120_000);
    expect(get().session?.refresh_token).toBe("r2");
    expect(stored()).toContain("r2");
  });

  it("another tab renewed first: this one takes that sign-in and does not end it", async () => {
    wire = async () => { localStorage.setItem(KEY, JSON.stringify(session(3600, "r-other"))); return json(400, { code: "refresh_token_already_used", message: "Already Used" }); };
    const get = await open();
    await pass(5_000);
    expect(get().session?.refresh_token).toBe("r-other");
    expect(stored()).toContain("r-other");
  });

  it("nothing asks for his things as nobody while it waits, so no page reads as empty", async () => {
    wire = async () => { throw new TypeError("Load failed"); };
    await open();
    await pass(40_000);
    const { supabase } = await import("./supabaseClient");
    let r: { error: unknown; data: unknown } | undefined;
    void supabase!.from("room").select("*").then((x) => { r = x; });
    await pass(60_000);
    expect(r?.error).toBeTruthy();
    expect(calls.some((u) => u.includes("/rest/v1/"))).toBe(false);
  });
});

describe("a sign-in that really is over", () => {
  it("the server refusing it signs him out", async () => {
    wire = async () => json(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token: Refresh Token Not Found" });
    const get = await open();
    await pass(5_000);
    expect(get().ready).toBe(true);
    expect(get().session).toBeNull();
    expect(stored()).toBeNull();
  });

  it("nobody signed in on this phone is the Sign In page, as before", async () => {
    localStorage.clear();
    wire = async () => json(500, {});
    const get = await open();
    await pass(100);
    expect(get().ready).toBe(true);
    expect(get().session).toBeNull();
  });

  it("Sign Out signs this device out and no other, with or without a signal", async () => {
    localStorage.setItem(KEY, JSON.stringify(session(3600, "r1")));
    wire = async () => json(200, {});
    let get = await open();
    await pass(100);
    await act(async () => { const p = get().signOut(); await vi.advanceTimersByTimeAsync(20_000); await p; });
    expect(get().session).toBeNull();
    expect(stored()).toBeNull();
    expect(calls.filter((u) => u.includes("/logout"))).toEqual(["https://keep.supabase.co/auth/v1/logout?scope=local"]);

    cleanup();
    localStorage.setItem(KEY, JSON.stringify(session(-3600, "r1")));
    wire = async () => { throw new TypeError("Load failed"); };
    get = await open();
    await pass(40_000);
    expect(get().session).not.toBeNull();
    await act(async () => { const p = get().signOut(); await vi.advanceTimersByTimeAsync(40_000); await p; });
    expect(get().session).toBeNull();
    expect(stored()).toBeNull();
  });
});

it("only the server's own words for it end a sign-in", () => {
  for (const code of ["refresh_token_not_found", "refresh_token_already_used", "session_expired", "session_not_found"]) {
    expect(isRefusal({ code })).toBe(true);
    expect(isRefusal({ code: 400, error_code: code })).toBe(true);
  }
  expect(isRefusal({ error: "invalid_grant" })).toBe(true);
  for (const b of [null, "x", {}, { code: "over_request_rate_limit" }, { code: 429 }, { message: "nope" }]) expect(isRefusal(b)).toBe(false);
});

it("the code from the email signs in, by the email's own kind of code", async () => {
  localStorage.clear();
  localStorage.setItem("jarvis.signin.sent.v1", JSON.stringify({ email: "a@b.test", at: Date.now() }));
  let body: unknown;
  wire = async (_u, i) => { body = JSON.parse(String(i?.body)); return json(200, session(3600, "r9")); };
  const get = await open();
  await pass(100);
  await act(async () => { await get().verifyEmailCode("a@b.test", "123456"); });
  expect(calls.some((u) => u.includes("/auth/v1/verify"))).toBe(true);
  expect(body).toMatchObject({ email: "a@b.test", token: "123456", type: "email" });
  expect(get().session?.refresh_token).toBe("r9");
  expect(localStorage.getItem("jarvis.signin.sent.v1")).toBeNull();
});
