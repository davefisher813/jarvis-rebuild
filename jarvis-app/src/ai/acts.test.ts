import { describe, expect, it } from "vitest";
import { actsWords, countActs, readActs } from "./acts";
import type { FeedRow } from "../substrate/commands/receipts";
import type { RpcClient } from "../substrate/commands/errors";

// Dates from the clock: the period starts ten days ago.
const DAY = 86_400_000, now = Date.now(), since = new Date(now - 10 * DAY).toISOString();
const row = (over: Partial<FeedRow>): FeedRow => ({
  receipt_id: `r-${Math.random()}`, action_id: `a-${Math.random()}`, sequence: 1, state: "confirmed", exact_verb: "Added a Task", occurred_at: new Date(now - DAY).toISOString(),
  actor_kind: "agent", actor_display: "Assistant", assurance: "verified_jarvis", error_code: null, erased: false, reversal_action_id: null, kind: "task_create", surface: "project",
  destination_id: null, undoable: false, ...over,
});

describe("what counts toward the allowance is what the diary holds (Conflict 1, repair i)", () => {
  it("an AI action that finished is an act, and a copied brief is one", () => {
    expect(countActs([row({}), row({}), row({ kind: "export_context" })], since)).toEqual({ actions: 2, briefs: 1 });
  });
  it("a read, a draft, and anything that did not finish are not acts", () => {
    const rows = [row({ kind: "read_context" }), row({ kind: "draft" }), row({ state: "failed" }), row({ state: "cancelled" }), row({ state: "running" }), row({ state: "proposed" }),
      row({ state: "outcome_unknown" })];
    expect(countActs(rows, since)).toEqual({ actions: 0, briefs: 0 });
  });
  it("one action is one act however many receipt lines it has", () => {
    expect(countActs([row({ action_id: "same" }), row({ action_id: "same", sequence: 2 })], since)).toEqual({ actions: 1, briefs: 0 });
  });
  it("nothing from before the allowance started is counted", () => {
    expect(countActs([row({ occurred_at: new Date(now - 11 * DAY).toISOString() }), row({})], since)).toEqual({ actions: 1, briefs: 0 });
  });
  it("the words are a plain quantity", () => {
    expect(actsWords({ actions: 1, briefs: 0 })).toBe("1 Act");
    expect(actsWords({ actions: 12, briefs: 2 })).toBe("14 Acts");
    expect(actsWords({ actions: 0, briefs: 0 })).toBe("0 Acts");
  });
});

describe("the diary is read to the start of the period, or no number is given", () => {
  const client = (pages: (FeedRow[] | null)[]): { c: RpcClient; asked: unknown[] } => {
    const asked: unknown[] = [];
    let i = 0;
    const c = { rpc: async (_fn: string, args: unknown) => { asked.push(args); const p = pages[i++]; return p ? { data: { rows: p, email_review_count: 0, scope: "global" }, error: null } : { data: null, error: { message: "down" } }; } } as unknown as RpcClient;
    return { c, asked };
  };
  it("a short diary is one read", async () => {
    const { c, asked } = client([[row({}), row({ kind: "export_context" })]]);
    expect(await readActs(c, since)).toEqual({ actions: 1, briefs: 1 });
    expect(asked).toHaveLength(1);
  });
  it("a long one is read page by page until it passes the start", async () => {
    const full = Array.from({ length: 100 }, (_, i) => row({ occurred_at: new Date(now - DAY - i * 1000).toISOString() }));
    const older = [row({ occurred_at: new Date(now - 2 * DAY).toISOString(), kind: "export_context" }), row({ occurred_at: new Date(now - 12 * DAY).toISOString() })];
    const { c, asked } = client([full, older]);
    expect(await readActs(c, since)).toEqual({ actions: 100, briefs: 1 });
    expect(asked).toHaveLength(2);
    expect((asked[1] as { p_before: string }).p_before).toBe(full[99]!.occurred_at);
  });
  it("a read that fails gives no number at all", async () => {
    const full = Array.from({ length: 100 }, (_, i) => row({ occurred_at: new Date(now - DAY - i * 1000).toISOString() }));
    expect(await readActs(client([full, null]).c, since)).toBeNull();
    expect(await readActs(client([null]).c, since)).toBeNull();
  });
});
