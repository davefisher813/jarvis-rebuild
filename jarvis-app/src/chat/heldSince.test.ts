import { expect, it } from "vitest";
import { changedSince, touches } from "./heldSince";
import { forAI, goesNow, type Later } from "./later";
import type { ProposalContent } from "./tools/proposals";

const move = { kind: "move_event", id: "e1", was: { title: "Dinner" }, to: { date: "2026-12-27", start: "20:00" } } as unknown as ProposalContent;
it("a held change to something written since he said it is not his to make by itself", async () => {
  expect(touches(move)).toEqual(["e1"]);
  expect(await changedSince(move, 100, async () => 99)).toBe(false);
  expect(await changedSince(move, 100, async () => 150)).toBe(true);
  expect(await changedSince(move, 100, async () => { throw new Error("no"); })).toBe(true);
  expect(await changedSince(move, 100, async () => undefined)).toBe(false);
});
it("what is new touches nothing of his", () => { expect(touches({ kind: "save", plan: [] } as unknown as ProposalContent)).toEqual([]); });
it("a line held for the network goes with the AI off, and one held for the AI waits for it", () => {
  const l = (why: Later["why"]): Later => ({ text: "move dinner to 8", saidAt: new Date(0).toISOString(), day: "1970-01-01", clock: "00:00", why }), o = { now: 1_000, online: true, ai: false, me: "a", back: 1 };
  expect((["net", "busy", "down", "off"] as const).map((w) => [forAI(l(w)), goesNow(l(w), o), goesNow(l(w), { ...o, ai: true })])).toEqual([[false, true, true], [false, true, true], [true, false, true], [true, false, true]]);
});
