// @vitest-environment jsdom
// LAWS (Uncertainty Protocol, addendum item 25 + unification law):
// - two identical corrections create a rule; one does not; a wobble resets
// - a rule announces itself exactly once
// - one contradiction kills a rule instantly
// - deleting the row fully reverts the behavior (resolve answers null)
// - a rule never generalizes past its scope

import { describe, it, expect, beforeEach } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { LearnedRulesService } from "./LearnedRulesService";
import { ENTITY_LEARNED_RULE } from "./types";
import { subscribeToast, hideToast, type ToastState } from "../shared/toast";

const U = "user1";
// M1, two separate conversations. "Dave, 22 December 2026: where a pick and the current app disagree, the pick wins."
const later = (minutes = 60) => Date.now() + minutes * 60_000;

function rig() {
  const store = new Store(new InMemoryAdapter());
  const svc = new LearnedRulesService(store, U);
  return { store, svc };
}

beforeEach(() => {
  localStorage.clear();
  hideToast();
});

describe("law: two identical corrections make a rule, one does not", () => {
  it("the first correction creates nothing", async () => {
    const { svc } = rig();
    const made = await svc.recordCorrection("alias", "capture.category", "practice", "elite-squad", "You refiled practice to Elite Squad");
    expect(made).toBeNull();
    expect(await svc.resolve("capture.category", "practice")).toBeNull();
  });

  it("the second identical correction creates the rule with both pieces of evidence", async () => {
    const { svc } = rig();
    await svc.recordCorrection("alias", "capture.category", "practice", "elite-squad", "You refiled practice to Elite Squad");
    const made = await svc.recordCorrection("alias", "capture.category", "practice", "elite-squad", "You refiled practice to Elite Squad again", later());
    expect(made).not.toBeNull();
    expect(made!.data.evidence.length).toBe(2);
    const found = await svc.resolve("capture.category", "practice");
    expect(found!.data.to).toBe("elite-squad");
  });

  it("a differing correction resets the pattern instead of averaging it", async () => {
    const { svc } = rig();
    await svc.recordCorrection("alias", "capture.category", "practice", "elite-squad", "e1");
    const made = await svc.recordCorrection("alias", "capture.category", "practice", "orgA", "e2");
    expect(made).toBeNull();
    expect(await svc.resolve("capture.category", "practice")).toBeNull();
    // The new signal needs its own pair.
    const second = await svc.recordCorrection("alias", "capture.category", "practice", "orgA", "e3", later());
    expect(second).not.toBeNull();
  });
});

// PLUMB-F-18 (2026-09-05): "he corrects Elite Squad to Family once on the
// phone and once on the laptop, and no rule is born." The pair was counted in
// localStorage, so each device sat on one correction forever. Two services on
// one Store are two devices on one account: the pending correction is a
// synced profile field now, so the second device finishes the pair.
describe("law: the pair counts across devices, not per device", () => {
  it("one correction on each device makes the rule", async () => {
    const store = new Store(new InMemoryAdapter());
    const phone = new LearnedRulesService(store, U);
    const laptop = new LearnedRulesService(store, U);

    expect(await phone.recordCorrection("alias", "capture.category", "practice", "family", "On the phone")).toBeNull();
    const made = await laptop.recordCorrection("alias", "capture.category", "practice", "family", "On the laptop", later());
    expect(made).not.toBeNull();
    expect(made!.data.evidence).toEqual(["On the phone", "On the laptop"]);
    // And the rule is the account's, so the phone reads it too.
    expect((await phone.resolve("capture.category", "practice"))!.data.to).toBe("family");
  });

  it("a differing correction on the other device resets the pair, it does not average it", async () => {
    const store = new Store(new InMemoryAdapter());
    const phone = new LearnedRulesService(store, U);
    const laptop = new LearnedRulesService(store, U);
    await phone.recordCorrection("alias", "capture.category", "practice", "family", "e1");
    expect(await laptop.recordCorrection("alias", "capture.category", "practice", "orgA", "e2")).toBeNull();
    expect(await phone.resolve("capture.category", "practice")).toBeNull();
  });

  it("a correction already pending in the old device-local key still counts", async () => {
    const store = new Store(new InMemoryAdapter());
    // What this device wrote before the upgrade, key shape and all.
    localStorage.setItem("jarvis.corrections.v1", JSON.stringify({
      ["capture.category" + "\u0000" + "practice"]: { to: "family", evidence: ["Before the upgrade"] },
    }));
    const svc = new LearnedRulesService(store, U);
    const made = await svc.recordCorrection("alias", "capture.category", "practice", "family", "After the upgrade");
    expect(made).not.toBeNull();
    expect(made!.data.evidence).toEqual(["Before the upgrade", "After the upgrade"]);
    // Drained, so it cannot be counted a second time.
    expect(localStorage.getItem("jarvis.corrections.v1")).toBeNull();
  });
});

describe("law: rules announce once, die on one contradiction, and delete cleanly", () => {
  async function makeRule(svc: LearnedRulesService) {
    await svc.recordCorrection("alias", "capture.category", "practice", "elite-squad", "e1");
    return (await svc.recordCorrection("alias", "capture.category", "practice", "elite-squad", "e2", later()))!;
  }

  it("first use announces, second use is silent", async () => {
    const { svc } = rig();
    const rule = await makeRule(svc);
    const toasts: (ToastState | null)[] = [];
    const un = subscribeToast((t) => toasts.push(t));
    await svc.announceIfFirstUse(rule);
    const announced = toasts.filter(Boolean).length;
    expect(announced).toBe(1);
    const again = (await svc.resolve("capture.category", "practice"))!;
    await svc.announceIfFirstUse(again);
    expect(toasts.filter(Boolean).length).toBe(announced);
    un();
  });

  // SHELL-F-06 (2026-09-05): capture.category rules store the category ID,
  // so the toast read "practice means 3f9a...-uuid". A side that is a live
  // category prints as the area's name; a stale id prints as recorded.
  it("the announcement names the area, not its id", async () => {
    const { svc, store } = rig();
    const catId = await store.create(U, "category", { name: "Elite Squad", color: "blue", order: 0 } as never);
    await svc.recordCorrection("alias", "capture.category", "practice", catId, "e1");
    const rule = (await svc.recordCorrection("alias", "capture.category", "practice", catId, "e2", later()))!;
    const toasts: (ToastState | null)[] = [];
    const un = subscribeToast((t) => toasts.push(t));
    await svc.announceIfFirstUse(rule);
    const msg = toasts.filter(Boolean).map((t) => t!.message).join(" ");
    expect(msg).toContain("practice means Elite Squad");
    expect(msg).not.toContain(catId);
    un();
  });

  it("one contradicting correction kills the rule instantly", async () => {
    const { svc } = rig();
    await makeRule(svc);
    await svc.recordCorrection("alias", "capture.category", "practice", "orgA", "contradiction");
    expect(await svc.resolve("capture.category", "practice")).toBeNull();
  });

  // RECORD-ONLY MODE (Dave's decision, 2026-08-24). Corrections are observed
  // and rules are created so they can be judged in What JARVIS Learned, and
  // nothing calls resolve(), so no rule ever acts. That means no rule is ever
  // announced, and a contradiction toast about a rule he was never told
  // existed would be the same lie as the strand toast that said the Brain was
  // full when it was not.
  it("a rule that was never announced dies quietly", async () => {
    const { svc } = rig();
    await makeRule(svc);
    const seen: (ToastState | null)[] = [];
    const un = subscribeToast((t) => seen.push(t));
    await svc.recordCorrection("alias", "capture.category", "practice", "orgA", "contradiction");
    expect(seen.filter(Boolean)).toEqual([]);
    un();
  });

  // And the announcement still means something: once he HAS been told, taking
  // it back out loud is the honest thing.
  it("a rule he was told about says so when it dies", async () => {
    const { svc } = rig();
    const rule = await makeRule(svc);
    await svc.announceIfFirstUse(rule);
    hideToast();
    const seen: (ToastState | null)[] = [];
    const un = subscribeToast((t) => seen.push(t));
    await svc.recordCorrection("alias", "capture.category", "practice", "orgA", "contradiction");
    expect(seen.filter(Boolean).map((t) => t!.message).join(" ")).toMatch(/Forgot the rule/);
    un();
  });

  it("deleting the row fully reverts the behavior", async () => {
    const { svc, store } = rig();
    const rule = await makeRule(svc);
    await svc.delete(rule.id);
    expect(await svc.resolve("capture.category", "practice")).toBeNull();
    // And the row is really gone, not soft-hidden.
    const rows = await store.listForUser(U, ENTITY_LEARNED_RULE);
    expect(rows.length).toBe(0);
  });

  it("a rule never generalizes past its scope", async () => {
    const { svc } = rig();
    await makeRule(svc);
    expect(await svc.resolve("capture.category", "practice")).not.toBeNull();
    expect(await svc.resolve("some.other.scope", "practice")).toBeNull();
    expect(await svc.resolve("capture.category", "rehearsal")).toBeNull();
  });
});

// S4-Q26 (2026-09-04): "the plan cap never becomes a rule you can delete."
// create() is the one-tap path: a person declaring a rule outright, not
// JARVIS inferring one from a pair of corrections.
describe("law: create() is one tap, one step, idempotent, and reverts on delete", () => {
  it("creates the row on the very first call, no second observation needed", async () => {
    const { svc } = rig();
    expect(await svc.resolve("plan.cap", "day")).toBeNull();
    const rule = await svc.create("tuning", "plan.cap", "day", "3", "Chosen from the monthly report");
    expect(rule.data.to).toBe("3");
    expect(rule.data.evidence).toEqual(["Chosen from the monthly report"]);
    expect((await svc.resolve("plan.cap", "day"))!.id).toBe(rule.id);
  });

  it("re-tapping an offer that already made its rule returns the existing row, not a duplicate", async () => {
    const { store, svc } = rig();
    const first = await svc.create("tuning", "plan.cap", "day", "3", "e1");
    const second = await svc.create("tuning", "plan.cap", "day", "3", "e2");
    expect(second.id).toBe(first.id);
    const rows = await store.listForUser(U, ENTITY_LEARNED_RULE);
    expect(rows.length).toBe(1);
  });

  it("deleting a create()d row genuinely reverts it, same as any other rule", async () => {
    const { svc } = rig();
    const rule = await svc.create("tuning", "plan.cap", "day", "3", "e1");
    await svc.delete(rule.id);
    expect(await svc.resolve("plan.cap", "day")).toBeNull();
  });

  // Pre-announced: the tap's own toast already said what happened, in words
  // specific to that offer. A later announceIfFirstUse must be a genuine
  // no-op, not a second, generic "New rule" toast on top of it.
  it("is born already announced, so a later read never re-announces it", async () => {
    const { svc } = rig();
    const rule = await svc.create("tuning", "plan.cap", "day", "3", "e1");
    expect(rule.data.announced).toBe(true);
    const seen: (ToastState | null)[] = [];
    const un = subscribeToast((t) => seen.push(t));
    await svc.announceIfFirstUse(rule);
    expect(seen.filter(Boolean)).toEqual([]);
    un();
  });
});

describe("two separate conversations, one a day, and ninety days (M1, M3)", () => {
  const say = (svc: LearnedRulesService, from: string, now?: number) => svc.recordCorrection("alias", "capture.category", from, "fam", "e", now);
  it("the same correction twice in one sitting is one correction", async () => {
    const { svc } = rig();
    await say(svc, "practice");
    expect(await say(svc, "practice", later(5))).toBeNull();
    expect(await say(svc, "practice", later(40))).not.toBeNull();
  });
  it("a pair more than thirty days apart starts again", async () => {
    const { svc } = rig();
    await say(svc, "practice");
    expect(await say(svc, "practice", later(31 * 1440))).toBeNull();
    expect(await say(svc, "practice", later(31 * 1440 + 60))).not.toBeNull();
  });
  it("one new rule a day, and the second waits rather than being lost", async () => {
    const { svc } = rig();
    const noon = new Date(); noon.setHours(12, 0, 0, 0); const t = noon.getTime();
    await say(svc, "practice", t); await say(svc, "dentist", t);
    expect(await say(svc, "practice", t + 3_600_000)).not.toBeNull();
    expect(await say(svc, "dentist", t + 3_600_000)).toBeNull();
    expect(await say(svc, "dentist", t + 86_400_000)).not.toBeNull();
  });
  it("ninety days on it answers nothing until it is kept; a rule he made himself never lapses", async () => {
    const { store, svc } = rig();
    await say(svc, "practice");
    const rule = (await say(svc, "practice", later()))!;
    await store.update(U, rule.id, { createdAt: new Date(Date.now() - 91 * 86_400_000).toISOString() } as never);
    expect(await svc.resolve("capture.category", "practice")).toBeNull();
    await svc.renew((await svc.list())[0]!);
    expect((await svc.resolve("capture.category", "practice"))!.data.to).toBe("fam");
    const own = await svc.create("tuning", "plan.cap", "day", "3", "Tapped");
    await store.update(U, own.id, { createdAt: new Date(Date.now() - 400 * 86_400_000).toISOString() } as never);
    expect(await svc.resolve("plan.cap", "day")).not.toBeNull();
  });
});

it("counts distinct conversations, even minutes apart, never a long thread twice", async () => {
  const { svc, store } = rig();
  const correct = (id: string, minutes: number) => svc.recordCorrection("voice", "mail", "cut", "1", "shorter", later(minutes), id);
  await correct("a", 0);
  const profile = (await store.listForUser(U))[0]!.data;
  expect(JSON.stringify(profile)).not.toContain("\\u0000");
  expect(await correct("a", 100)).toBeNull();
  expect(await correct("b", 101)).toBeTruthy();
});

it("does not pair a conversation outside 30 days", async () => {
  const { svc } = rig();
  await svc.recordCorrection("voice","mail","cut","1","one",later(0),"a");
  expect(await svc.recordCorrection("voice","mail","cut","1","two",later(31*1440),"b")).toBeNull();
});

it("starts named evidence afresh after a legacy observation and keeps a thread's most recent correction", async () => {
  const { svc } = rig();
  const record = (day: number, id?: string) =>
    svc.recordCorrection("voice", "mail", "shorter", "1", "day " + day, later(day * 1440), id);
  await record(0);
  expect(await record(2, "one")).toBeNull();
  expect(await record(29, "one")).toBeNull();
  expect((await record(33, "two"))?.data.evidence).toEqual(["day 29", "day 33"]);
});
