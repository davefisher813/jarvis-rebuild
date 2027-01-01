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

it("distinguishes training from tasks and checks a plan against both recorded counts", () => {
  const e = { day: "2026-09-03", a: 8 };
  const row: WindowRow = { type: "task.completed", day: e.day, h: 8, category: "a", n: null, flag: null, kind: "workout", entity_id: "w" };
  expect(datedEvidence("training_window", e, [row, { ...row, kind: null, entity_id: "t" }]).open).toEqual({ kind: "workout", id: "w" });
  const day = { ...e, a: 1, b: 1 }, plan = { ...row, type: "plan.outcome", kind: null, flag: true, entity_id: "t" };
  expect(datedEvidence("plan_rate", day, [plan]).open?.id).toBe("t");
  expect(datedEvidence("plan_rate", day, [{ ...plan, flag: false }])).toBe(day);
  expect(datedEvidence("plan_rate", day, [plan, plan])).toBe(day);
  expect(datedEvidence("task_timing", e, [{ ...plan, type: "plan.duration_corrected", n: 8 }]).open?.id).toBe("t");
});

it("opens only a contact confirmed by the dated mail activity", () => {
  const e = { day: "2026-09-03", a: 8 };
  const row: WindowRow = { type: "email.handled", day: e.day, h: 9, category: null, n: null, flag: null, kind: "reply", entity_id: "person" };
  for (const key of ["email_window", "people_rhythm"] as const) {
    expect(datedEvidence(key, e, [row]).open).toEqual({ kind: "person", id: "person" });
    expect(datedEvidence(key, e, [row, { ...row, entity_id: null }])).toBe(e);
  }
});
