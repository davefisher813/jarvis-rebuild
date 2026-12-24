import { describe, it, expect, vi } from "vitest";
import { quietArgs, syncQuietRule } from "./quietRule";
import { rulesOf as rules_ } from "../shared/alertRules";
const BASE = { overdue: true, events: true, goals: true };
const rulesOf = (n?: Partial<NonNullable<Parameters<typeof rules_>[0]>>) => rules_(n ? { ...BASE, ...n } : undefined);

describe("his quiet hours, as the server takes them", () => {
  it("hands over when, where and whether trouble rings; nothing when he has none", () => {
    expect(quietArgs(rulesOf({ quietHours: true, quietFrom: "22:00", quietTo: "07:00" }), "America/New_York")).toEqual({ p_from: "22:00", p_to: "07:00", p_tz: "America/New_York", p_bypass: [] });
    expect(quietArgs(rulesOf({ quietHours: true, quietAllow: ["reminder", "trouble"] }), "UTC").p_bypass).toEqual(["trouble"]);
    expect(quietArgs(rulesOf({ quietAllow: ["trouble"] }), "UTC")).toEqual({ p_from: null, p_to: null, p_tz: "UTC", p_bypass: [] });
    expect(quietArgs(rulesOf(undefined), "UTC")).toEqual({ p_from: null, p_to: null, p_tz: "UTC", p_bypass: [] });
  });
  it("says only what the server said: set, off, not read by the sender, or unknown", async () => {
    const rules = rulesOf({ quietHours: true });
    const rpc = (data: unknown, error: unknown = null) => ({ rpc: vi.fn(async () => ({ data, error })) });
    expect(await syncQuietRule(rpc({ ok: true, quiet: true, live: true }), rules, "UTC")).toBe("set");
    expect(await syncQuietRule(rpc({ ok: true, quiet: false, live: true }), rulesOf(undefined), "UTC")).toBe("off");
    expect(await syncQuietRule(rpc({ ok: true, quiet: true, live: false }), rules, "UTC")).toBe("not_live");
    // 0096 not applied: the function is not there.
    expect(await syncQuietRule(rpc(null, { code: "PGRST202" }), rules, "UTC")).toBe("unknown");
    expect(await syncQuietRule(rpc({ ok: false, code: "BAD_ZONE" }), rules, "UTC")).toBe("unknown");
    expect(await syncQuietRule({ rpc: async () => { throw new Error("offline"); } }, rules, "UTC")).toBe("unknown");
    expect(await syncQuietRule(null, rules, "UTC")).toBe("unknown");
    const c = rpc({ ok: true, quiet: true, live: true });
    await syncQuietRule(c, rulesOf({ quietHours: true, quietFrom: "22:00", quietTo: "07:00" }), "Europe/London");
    expect(c.rpc).toHaveBeenCalledWith("owner_ping_rule_set", { p_from: "22:00", p_to: "07:00", p_tz: "Europe/London", p_bypass: [] });
  });
});
