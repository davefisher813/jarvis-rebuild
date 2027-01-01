import { expect, it } from "vitest";
import { publishHeld, isHeld } from "./heldRows";

it("marks the current set-asides only while their array is queued", () => {
  const row = { op: "update" as const, ownerId: "owner", id: "profile" };
  publishHeld([{ ...row, patch: { envelopes: [{ id: "old" }] } }, { ...row, patch: { envelopes: [{ id: "new" }] } }, { ...row, patch: { name: "other" } }]);
  expect(isHeld("envelope:new")).toBe(true);
  expect(isHeld("envelope:old")).toBe(false);
  publishHeld([]);
  expect(isHeld("envelope:new")).toBe(false);
});
