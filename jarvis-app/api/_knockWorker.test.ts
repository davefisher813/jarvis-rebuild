import { describe, it, expect, vi } from "vitest";
import { fireClaude, runKnocks, KNOCK_SENTENCE, type KnockDeps } from "./_knockWorker";

const res = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const deps = (over: Partial<KnockDeps> = {}, taken: unknown = [{ id: "k1", kind: "claude_task", address: "trig_abc" }], ok: unknown = true) => {
  const calls: [string, Record<string, unknown>][] = [];
  return { calls, d: { rpc: async (fn: string, a: Record<string, unknown>) => { calls.push([fn, a]); return { data: fn === "knock_cron_ok" ? ok : fn === "room_knock_take" ? taken : {}, error: null }; },
    fetch: res(200, { claude_code_session_id: "session_1" }), claudeToken: "tok-secret", ...over } as KnockDeps };
};

describe("the knock", () => {
  it("refuses a caller without the clock's secret and takes nothing", async () => {
    const { calls, d } = deps({}, [], false);
    expect((await runKnocks("wrong", d)).status).toBe(401);
    expect((await runKnocks("", d)).status).toBe(401);
    expect(calls.map((c) => c[0])).toEqual(["knock_cron_ok"]);
  });
  it("sends the fixed sentence and nothing else, and records the session", async () => {
    const { calls, d } = deps();
    const out = await runKnocks("s", d);
    expect(out.body).toEqual({ accepted: 1, refused: 0, unclear: 0 });
    const [url, init] = (d.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/claude_code/routines/trig_abc/fire");
    expect(JSON.parse(init.body as string)).toEqual({ text: KNOCK_SENTENCE });
    expect(calls.at(-1)).toEqual(["room_knock_settle", { p_knock: "k1", p_outcome: "accepted", p_code: "200", p_session: "session_1" }]);
    expect(JSON.stringify([out, calls])).not.toContain("tok-secret");
  });
  it("calls a plain no refused, and anything that may have started a session unclear", async () => {
    for (const s of [400, 401, 403, 404, 429]) expect((await fireClaude("trig_a", "t", res(s))).outcome).toBe("refused");
    for (const s of [408, 500, 503]) expect((await fireClaude("trig_a", "t", res(s))).outcome).toBe("unclear");
    expect((await fireClaude("trig_a", "t", (async () => { throw new Error("cut"); }) as unknown as typeof fetch)).outcome).toBe("unclear");
  });
  it("presses each button once, whatever it answers", async () => {
    const { d } = deps({ fetch: res(503) });
    await runKnocks("s", d);
    expect(d.fetch).toHaveBeenCalledTimes(1);
  });
  it("without a key it says so and calls nobody", async () => {
    const f = res(200);
    expect(await fireClaude("trig_a", "", f)).toEqual({ outcome: "refused", code: "NOT_SET_UP" });
    expect(await fireClaude("../x", "t", f)).toEqual({ outcome: "refused", code: "BAD_ADDRESS" });
    expect(f).not.toHaveBeenCalled();
  });
});
