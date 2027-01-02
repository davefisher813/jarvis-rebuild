// THE GRANT, HELD FOR THE ACCOUNT (his pick G2; migration 0116). What the phone reads of it, and the one rule that matters here: an
// answer that is not the server's plain yes is never a yes.
import { describe, expect, it } from "vitest";
import { INBOX_GRANT, allowed, endGrant, giveGrant, readGrants, sameGrant, useGrant } from "./ownerGrants";

const soon = () => new Date(Date.now() + 86_400_000).toISOString();
const grant = (over: Record<string, unknown> = {}) => ({ assistant: "haigen", workspace: "personal", action: "inbox_task", given_at: new Date().toISOString(), until: soon(), ended: false, uses: 2, revision: 1, live: true, left: 3, ...over });
const client = (answer: unknown, calls: { fn: string; args: unknown }[] = []) => ({ rpc: async (fn: string, args?: Record<string, unknown>) => { calls.push({ fn, args }); return { data: answer, error: null }; } });
const missing = { rpc: async () => ({ data: null, error: { code: "PGRST202" } }) };
const down = { rpc: async () => { throw new TypeError("Failed to fetch"); } };
const USE = "11111111-1111-4111-8111-111111111111";

describe("the one grant the app gives", () => {
  it("is HAiGEN itself, in his own space, for inbox tasks, and is keyed as his pick says", () => {
    expect(INBOX_GRANT).toEqual({ assistant: "haigen", workspace: "personal", action: "inbox_task" });
    expect(sameGrant(INBOX_GRANT, { ...INBOX_GRANT })).toBe(true);
    expect(sameGrant(INBOX_GRANT, { ...INBOX_GRANT, workspace: "work" })).toBe(false);
    expect(sameGrant(INBOX_GRANT, { ...INBOX_GRANT, assistant: "other" })).toBe(false);
  });
});

describe("reading it", () => {
  it("a grant is read whole, and one that is not live has nothing left whatever it says", async () => {
    const got = await readGrants(client({ ok: true, grants: [grant(), grant({ workspace: "work", live: false, left: 4 }), { assistant: "haigen" }] }));
    expect(got!.map((g) => [g.workspace, g.live, g.left])).toEqual([["personal", true, 3], ["work", false, 0]]);
  });
  it("a server that cannot say is null, which is never 'no grants'", async () => {
    expect(await readGrants(missing)).toBeNull();
    expect(await readGrants(down)).toBeNull();
    expect(await readGrants(client({ ok: true }))).toBeNull();
    expect(await readGrants(client({ ok: true, grants: [] }))).toEqual([]);
  });
});

describe("one change under it", () => {
  it("names the grant and the one change, so a lost reply asked again is one use", async () => {
    const calls: { fn: string; args: unknown }[] = [];
    const a = await useGrant(client({ ok: true, allowed: true, why: "live", grant: grant({ uses: 3, left: 2 }) }, calls), USE);
    expect(calls).toEqual([{ fn: "grant_use", args: { p_assistant: "haigen", p_workspace: "personal", p_action: "inbox_task", p_use: USE } }]);
    expect([allowed(a), a!.why, a!.grant!.left]).toEqual([true, "live", 2]);
  });
  it("only the server's plain yes is a yes", async () => {
    for (const why of ["none", "ended", "expired", "spent"]) expect(allowed(await useGrant(client({ ok: true, allowed: false, why, grant: null }), USE))).toBe(false);
    expect(allowed(await useGrant(missing, USE))).toBe(false);
    expect(allowed(await useGrant(down, USE))).toBe(false);
    expect(allowed(await useGrant(client({ ok: true, allowed: "yes", why: "live" }), USE))).toBe(false);
    expect(allowed(await useGrant(client({ ok: true, allowed: true, why: "because" }), USE))).toBe(false);
    expect(allowed(await useGrant(client({ ok: false, allowed: true, why: "live" }), USE))).toBe(false);
    expect(allowed(null)).toBe(false);
  });
});

describe("giving it and taking it back", () => {
  it("are his own calls, for the one grant unless another is named", async () => {
    const calls: { fn: string; args: unknown }[] = [];
    expect((await giveGrant(client({ ok: true, grant: grant({ uses: 0, left: 5 }) }, calls)))!.left).toBe(5);
    expect(await endGrant(client({ ok: true, grant: grant({ ended: true, live: false }) }, calls), { ...INBOX_GRANT, workspace: "work" })).toBe(true);
    expect(calls.map((c) => [c.fn, (c.args as { p_workspace: string }).p_workspace])).toEqual([["grant_give", "personal"], ["grant_end", "work"]]);
  });
  it("a server that did not take it says so", async () => {
    expect(await giveGrant(missing)).toBeNull();
    expect(await giveGrant(client({ ok: false, code: "BAD_GRANT" }))).toBeNull();
    expect(await endGrant(down)).toBe(false);
  });
});
