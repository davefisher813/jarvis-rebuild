import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/ai";
import { FakeBudget } from "./fakeBudgetRpc";
import { AIService } from "./AIService";
import { chatFailure } from "../chat/failureWords";
import { READS_MOVED, READ_FIELD, SEE_KEYS, type SeeKey } from "./aiGate";
import { getAIReads, setAIReads } from "./levelStore";

// WHAT IT SEES, AT THE SERVER (Settings B, Dave 25 December 2026). The phone refuses a call about something he closed; the proxy refuses it
// too, against the stored profile, so another phone that has not heard yet cannot send that thing to the model.
const upstream = vi.fn();
let stored: Partial<Record<SeeKey, boolean>> = {};
let down = false;
const post = (body: object) => handler(new Request("https://app.test/api/ai", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: "x" }], ...body }) }));

beforeEach(() => {
  upstream.mockReset();
  stored = {}; down = false; setAIReads(undefined);
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-test"); vi.stubEnv("VITE_SUPABASE_URL", "https://supa.test"); vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon"); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
  const budget = new FakeBudget();
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "user-1" }), { status: 200 });
    if (url.includes("/rest/v1/item")) return down ? new Response("", { status: 503 }) : new Response(JSON.stringify([{ data: { ai: { level: "everything" }, ...Object.fromEntries(Object.entries(stored).map(([k, v]) => [READ_FIELD[k as SeeKey], v])) } }]), { status: 200 });
    if (url.includes("/rpc/ai_budget")) return budget.handle(url, JSON.parse(String(init?.body ?? "{}")))!;
    if (url.includes("/rpc/ai_try_consume")) return new Response(JSON.stringify({ allowed: true }), { status: 200 });
    if (url.includes("api.anthropic.com")) { upstream(); return new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] }), { status: 200 }); }
    return new Response("{}", { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the proxy refuses a call about a closed kind", () => {
  it("each kind, by itself, and nothing reaches the model", async () => {
    for (const k of SEE_KEYS) {
      stored = { [k]: false };
      const res = await post({ reads: ["tasks", k] });
      expect(res.status).toBe(403);
      expect((await res.json() as { code: string }).code).toBe("AI_READ_OFF");
    }
    expect(upstream).not.toHaveBeenCalled();
  });
  it("a call about something else, or about nothing of his, still runs", async () => {
    stored = { email: false };
    expect((await post({ reads: ["tasks"], closed: ["email"] })).status).toBe(200);
    expect((await post({ reads: [], closed: ["email", "money"] })).status).toBe(200);
    stored = {};
    expect((await post({})).status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(3);
  });
  it("a made-up kind is no kind", async () => {
    stored = { email: false };
    expect((await post({ reads: ["mail", 7], closed: ["email"] })).status).toBe(200);
    expect((await post({ reads: "email", closed: ["email"] })).status).toBe(200);
  });
  it("a call put together without knowing of a switch is not sent on, whatever it says it is about", async () => {
    stored = { money: false, health: false };
    for (const closed of [undefined, [], ["money"], "money,health", [{ money: false }]]) {
      const res = await post({ reads: [], ...(closed === undefined ? {} : { closed }) });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: READS_MOVED, code: "AI_READ_OFF", closed: ["money", "health"] });
    }
    expect(upstream).not.toHaveBeenCalled();
    expect((await post({ closed: ["health", "money"] })).status).toBe(200);
  });
  it("the phone takes the switches from that refusal, so the next ask is put together without the closed thing and goes", async () => {
    stored = { money: false };
    const svc = new AIService({ available: true, getToken: () => "t", endpoint: "https://app.test/api/ai", fetchImpl: ((u: string, i: RequestInit) => handler(new Request(u, i))) as typeof fetch });
    const e = await svc.complete([{ role: "user", content: "x" }], undefined, { reads: [] }).then(() => null, (x: unknown) => x);
    expect(chatFailure(e).text).toBe(READS_MOVED);
    expect(getAIReads()).toEqual({ money: false });
    await expect(svc.complete([{ role: "user", content: "x" }], undefined, { reads: [] })).resolves.toBe("ok");
  });
  it("with the profile unreadable, a call about his things waits and nothing is spent", async () => {
    down = true;
    expect((await post({ reads: ["email"] })).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
    expect((await post({ reads: [] })).status).toBe(200);
  });
  it("a phone that has not heard says the reason in the app's own words", async () => {
    stored = { email: false };
    const svc = new AIService({ available: true, getToken: () => "t", endpoint: "https://app.test/api/ai", fetchImpl: ((u: string, i: RequestInit) => handler(new Request(u, i))) as typeof fetch });
    const e = await svc.complete([{ role: "user", content: "x" }], undefined, { reads: ["email"] }).then(() => null, (x: unknown) => x);
    expect(chatFailure(e)).toEqual({ text: "The AI may not read your email · Change it in What It Sees", retryable: false });
  });
});
