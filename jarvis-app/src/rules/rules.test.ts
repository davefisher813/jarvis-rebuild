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
import { conversationDay, saidIn } from "./saidIn";
import { ProfileService } from "../profile/ProfileService";
import { ENTITY_LEARNED_RULE } from "./types";
import { subscribeToast, hideToast, type ToastState } from "../shared/toast";

const U = "user1";
// M1, two different conversations. "Dave, 22 December 2026: where a pick and the current app disagree, the pick wins." The main
// conversation is one conversation a day (saidIn.ts), so "later" is the next day's unless a test says otherwise.
const later = (minutes = 1440) => Date.now() + minutes * 60_000;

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

describe("two different conversations, one a day, and ninety days (M1, M3)", () => {
  const say = (svc: LearnedRulesService, from: string, now?: number, thread?: string | null) => svc.recordCorrection("alias", "capture.category", from, "fam", "e", now, { thread: thread ?? null });
  /** Noon today on the phone's clock: far from five in the morning either way. */
  const noon = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.getTime(); };
  const HOUR = 3_600_000, DAY = 86_400_000;
  it("the same chat twice, an hour apart, is one conversation: no rule, however long it goes on", async () => {
    const { svc } = rig();
    const t = noon();
    await say(svc, "practice", t, "chat-a");
    expect(await say(svc, "practice", t + HOUR, "chat-a")).toBeNull();
    // The same chat a week on is still that one conversation.
    expect(await say(svc, "practice", t + 7 * DAY, "chat-a")).toBeNull();
    // And the main conversation, twice in one day, is one too. It used to be two at thirty minutes.
    await say(svc, "dentist", t);
    expect(await say(svc, "dentist", t + 6 * HOUR)).toBeNull();
    expect(await svc.list()).toEqual([]);
  });
  it("the main conversation on two days is two conversations", async () => {
    const { svc } = rig();
    const t = noon();
    await say(svc, "practice", t);
    expect(await say(svc, "practice", t + DAY)).not.toBeNull();
  });
  it("the main conversation's day turns at five in the morning, not at midnight", async () => {
    const { svc } = rig();
    const eleven = noon() + 11 * HOUR;
    await say(svc, "practice", eleven);
    // 1 AM is still the evening before: the same conversation.
    expect(await say(svc, "practice", eleven + 2 * HOUR)).toBeNull();
    // 6 AM is the next day's.
    expect(await say(svc, "practice", eleven + 7 * HOUR)).not.toBeNull();
    expect(conversationDay(eleven + 2 * HOUR)).toBe(conversationDay(eleven));
    expect(conversationDay(eleven + 7 * HOUR)).not.toBe(conversationDay(eleven));
  });
  it("the main conversation and a separate chat on the same day are two, and so are two separate chats", async () => {
    const { svc } = rig();
    const t = noon();
    await say(svc, "practice", t);
    expect(await say(svc, "practice", t + 60_000, "chat-a")).not.toBeNull();
    await say(svc, "dentist", t + DAY, "chat-a");
    expect(await say(svc, "dentist", t + DAY + 60_000, "chat-b")).not.toBeNull();
    expect([saidIn(t), saidIn(t, "chat-a")]).toEqual([`main:${conversationDay(t)}`, "chat:chat-a"]);
  });
  it("a sighting kept before this, with no conversation on it, is still paired by time: thirty minutes", async () => {
    const { store, svc } = rig();
    const t = noon(), key = "capture.category\u0000practice";
    const old = (at: number) => new ProfileService(store, U).save({ pendingCorrections: { [key]: { to: "fam", evidence: ["before"], at: new Date(at).toISOString() } } });
    await old(t);
    // Five minutes on, in another chat altogether: the old one carries no conversation to differ from, so the old rule holds.
    expect(await say(svc, "practice", t + 5 * 60_000, "chat-a")).toBeNull();
    // And it was not rewritten to have one.
    expect((await new ProfileService(store, U).get())!.pendingCorrections![key]).toEqual({ to: "fam", evidence: ["before"], at: new Date(t).toISOString() });
    // Forty minutes on, in the main conversation of the same day: two, by the rule it was kept under.
    const made = await say(svc, "practice", t + 40 * 60_000);
    expect(made!.data.evidence).toEqual(["before", "e"]);
  });
  it("a pair more than thirty days apart never counts, and starts again", async () => {
    const { svc } = rig();
    const t = noon();
    await say(svc, "practice", t);
    expect(await say(svc, "practice", t + 31 * DAY, "chat-a")).toBeNull();
    expect(await say(svc, "practice", t + 32 * DAY)).not.toBeNull();
  });
  it("one new rule a day, and the second waits rather than being lost", async () => {
    const { svc } = rig();
    const t = noon();
    await say(svc, "practice", t); await say(svc, "dentist", t);
    expect(await say(svc, "practice", t + DAY)).not.toBeNull();
    expect(await say(svc, "dentist", t + DAY)).toBeNull();
    expect(await say(svc, "dentist", t + 2 * DAY)).not.toBeNull();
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

// W8 (Dave's ruling, relayed 1 January 2027): "YES, corrections stick. A fix Dave makes to a translation, a label, or a name's spelling is
// remembered as his standing rule, shown and editable, never silently generalised beyond its scope."
describe("law: a fix he makes by hand sticks from the first time, and only where he made it (W8)", () => {
  const fix = (svc: LearnedRulesService, to: string, line = "\"Practice at 5\" moved to Elite Squad") =>
    svc.recordCorrection("alias", "capture.category", "practice", to, line, Date.now(), { sticks: true });

  it("one fix is the rule, with its one line of evidence", async () => {
    const { svc } = rig();
    const made = await fix(svc, "elite-squad");
    expect(made?.data.to).toBe("elite-squad");
    expect(made?.data.evidence).toHaveLength(1);
    expect((await svc.resolve("capture.category", "practice"))?.data.to).toBe("elite-squad");
  });
  it("it is his own rule: it never waits for Keep or Forget", async () => {
    const { svc, store } = rig();
    const made = await fix(svc, "elite-squad");
    await store.update(U, made!.id, { createdAt: new Date(Date.now() - 200 * 86_400_000).toISOString() });
    expect((await svc.resolve("capture.category", "practice"))?.data.to).toBe("elite-squad");
  });
  it("it never answers another scope, or another name", async () => {
    const { svc } = rig();
    await fix(svc, "elite-squad");
    expect(await svc.resolve("plan.duration", "practice")).toBeNull();
    expect(await svc.resolve("capture.category", "practices")).toBeNull();
    expect(await svc.resolve("capture.category", "Practice")).toBeNull();
  });
  it("a later, different fix replaces it: the newest fix is the one that stands, and there is still one rule", async () => {
    const { svc } = rig();
    await fix(svc, "elite-squad");
    const second = await fix(svc, "family", "\"Practice at 5\" moved to Family");
    expect(second?.data.to).toBe("family");
    expect(second?.data.evidence).toEqual(["\"Practice at 5\" moved to Family"]);
    const all = (await svc.list()).filter((r) => r.data.from === "practice");
    expect(all).toHaveLength(1);
    expect(all[0]!.data.to).toBe("family");
  });
  it("the same fix again changes nothing and makes no second rule", async () => {
    const { svc } = rig();
    await fix(svc, "elite-squad");
    expect(await fix(svc, "elite-squad")).toBeNull();
    expect(await svc.list()).toHaveLength(1);
  });
  it("it is shown, and he can change what it answers or take it away", async () => {
    const { svc } = rig();
    const made = await fix(svc, "elite-squad");
    expect((await svc.list()).map((r) => r.id)).toContain(made!.id);
    await svc.change(made!, "family");
    expect((await svc.resolve("capture.category", "practice"))?.data.to).toBe("family");
    await svc.delete(made!.id);
    expect(await svc.resolve("capture.category", "practice")).toBeNull();
  });
  it("what is only noticed, with no fix by hand, still waits for a second sighting", async () => {
    const { svc } = rig();
    expect(await svc.recordCorrection("alias", "plan.duration", "practice", "90", "You planned practice at 90 minutes")).toBeNull();
    expect(await svc.resolve("plan.duration", "practice")).toBeNull();
  });
  it("a half-made pair for the same name does not linger behind the rule", async () => {
    const { svc } = rig();
    await svc.recordCorrection("alias", "capture.category", "practice", "family", "once");
    await fix(svc, "elite-squad");
    await svc.delete((await svc.list())[0]!.id);
    expect(await svc.recordCorrection("alias", "capture.category", "practice", "family", "again", later())).toBeNull();
  });
});
