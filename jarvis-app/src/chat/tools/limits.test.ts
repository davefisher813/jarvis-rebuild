// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { ToolLimits } from "./limits";
import { dispatch, newBudget } from "./dispatcher";
import { ProposalStore } from "./proposals";

it("isolates browser restrictions by account and invalidates older tabs", () => {
  const a = new ToolLimits("a"), b = new ToolLimits("b"), tab = new ToolLimits("a");
  const old = tab.version;
  a.restrict(["create_task"], true);
  expect(tab.allows("create_task", old)).toBe(false);
  expect(tab.allows("create_task", tab.version)).toBe(false);
  expect(b.allows("create_task", b.version)).toBe(true);
  localStorage.setItem("a", "{bad");
  expect(tab.allows("update_task", tab.version)).toBe(false);
});

it("does not run a blocked read or deliver a result revoked in flight", async () => {
  const store = new ProposalStore();
  const get = vi.fn(async () => {
    store.limits.restrict(["get_schedule"], true);
    return { data: { private: "sensitive" } };
  });
  const request = () => dispatch({ id: "read", name: "get_schedule", input: { from: "2026-12-18", to: "2026-12-19" } }, {
    proposals: store, impls: { get_schedule: get }, budget: newBudget(), ctx: { now: new Date(), seen: new Set() },
  });
  const first = await request();
  expect(first.content).not.toContain("sensitive");
  expect((await request()).state).toBe("refused");
  expect(get).toHaveBeenCalledTimes(1);
});
