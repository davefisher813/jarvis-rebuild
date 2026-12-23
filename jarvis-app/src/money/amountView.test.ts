import { afterEach, describe, expect, it, vi } from "vitest";
import { setAmountsHidden } from "./amountView";
import { formatMoney } from "./types";
import { fmtCents } from "./tracker";

// fine:88 "Private view toggle".
const shelf = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => { shelf.set(k, v); }, removeItem: (k: string) => { shelf.delete(k); } });
afterEach(() => setAmountsHidden(false));

describe("Hide Money Amounts", () => {
  it("covers both formatters, and never an amount he is asked to approve", () => {
    expect([formatMoney(1240.3), fmtCents(12669)]).toEqual(["$1,240.30", "$126.69"]);
    setAmountsHidden(true);
    expect(formatMoney(1240.3) + fmtCents(12669)).not.toMatch(/\d/);
    expect(formatMoney(1240.3, { always: true })).toBe("$1,240.30");
  });
});
