import { expect, it } from "vitest";
import { datedEvidence } from "./legacyEvidence";
import type { WindowRow } from "../window";

it("uses only unambiguous dated log records behind old receipts", () => {
  const e = { day: "2026-03-11", a: 9 };
  const row: WindowRow = { type: "task.completed", day: e.day, h: 11, category: "a", n: null, flag: null, kind: null, entity_id: "t" };
  expect(datedEvidence("completion_window", e, [row]).open?.id).toBe("t");
  for (const change of [{ day: "2026-03-12" }, { h: 12 }, { kind: "workout" }, { entity_id: null }])
    expect(datedEvidence("completion_window", e, [{ ...row, ...change }])).toBe(e);
  expect(datedEvidence("completion_window", e, [row, { ...row, entity_id: "other" }])).toBe(e);
  expect(datedEvidence("slip_category", e, [{ ...row, type: "task.pushed" }]).open?.id).toBe("t");
});
