import type { Store, ItemData } from "@core";
import { ENTITY_LEARNED_RULE, type LearnedRuleData, type RuleKind } from "./types";
import { ENTITY_CATEGORY } from "../categories/types";
import { ProfileService } from "../profile/ProfileService";
import type { ProfileData } from "../profile/types";
import { inferred, needsReview, scopeWords } from "./scope";
import { getKeepLearning } from "../ai/levelStore";
import { showToast } from "../shared/toast";
import { saidIn } from "./saidIn";
import { namedSmall } from "./triggers";
import { SPELLING_SCOPE, type Spelling } from "./spelling";

/** A rule was made, changed or taken away on this phone. Whoever holds some of them in hand (useSpellings.ts) reads them again: the next name he says is spelled the new way. */
const hearing = new Set<() => void>(), written = () => hearing.forEach((f) => f());
export const onRulesWritten = (f: () => void): (() => void) => { hearing.add(f); return () => { hearing.delete(f); }; };

export interface LearnedRule {
  id: string;
  data: LearnedRuleData;
}

// PENDING CORRECTIONS. One correction is an accident, two identical ones are
// a pattern, so the first one has to be remembered somewhere until the second
// arrives.
//
// PLUMB-F-18 (2026-09-05): that somewhere was localStorage, which meant the
// PAIR had to happen on one device. Correcting "Elite Squad" to Family once
// on the phone and once on the laptop taught JARVIS nothing: each device saw
// one correction and waited forever for a second. The rules themselves have
// always been rows in the Store, so their evidence rides the profile record
// now (one per user, already synced, no new entity type and no migration).
// The old device-local key is drained into it on the next correction, so a
// pair already half-made is not thrown away by the upgrade.
const PENDING_KEY = "jarvis.corrections.v1";

type PendingShape = NonNullable<ProfileData["pendingCorrections"]>;

// TWO DIFFERENT CONVERSATIONS (M1 "after the same explicit preference appears in 2 different conversations within 30 days. Maximum 1
// unsolicited suggestion per day"; Dave, 22 December 2026: where a pick and the current app disagree, the pick wins). Each sighting is kept
// with the conversation it was made in (saidIn.ts: a separate chat is itself, the main conversation is one a day, turning at five), and two
// make a pair only when those differ. Fixing the same thing twice in one conversation, an hour apart or six, is one correction.
//
// A sighting kept before 29 December 2026 carries no conversation, and is never rewritten to have one. It is paired the way it was when it
// was made: half an hour or more apart is two conversations. Nothing already noticed is lost, and nothing is counted twice.
export const SEPARATE_MS = 30 * 60_000;
const PAIR_WITHIN_MS = 30 * 86_400_000;

function readLegacyPending(): PendingShape {
  try {
    if (typeof localStorage === "undefined") return {};
    return (JSON.parse(localStorage.getItem(PENDING_KEY) || "{}") as PendingShape) || {};
  } catch {
    return {};
  }
}

function clearLegacyPending(): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(PENDING_KEY);
  } catch { /* nothing to do: the drain retries on the next correction */ }
}

// The learned-rules store (Uncertainty Protocol, addendum item 25). See
// types.ts for the doctrine. Consumers call resolve() at decision points;
// a null answer means "no rule, fall back to asking via a bounded chooser
// or an honest refusal", never a guess.
export class LearnedRulesService {
  private readonly profile: ProfileService;

  constructor(private store: Store, private ownerId: string) {
    this.profile = new ProfileService(store, ownerId);
  }

  // The pending map as both devices see it, with anything still sitting in
  // this device's old local key folded in. The synced copy wins a conflict:
  // it is the one the other device can also see.
  private async readPending(): Promise<PendingShape> {
    let stored: PendingShape = {};
    try {
      stored = (await this.profile.get())?.pendingCorrections ?? {};
    } catch { /* unreadable profile: treat as nothing pending, and observe again */ }
    const legacy = readLegacyPending();
    return Object.keys(legacy).length > 0 ? { ...legacy, ...stored } : { ...stored };
  }

  /** The account's own switch; the session's copy where the profile cannot be read. */
  private async learning(): Promise<boolean> {
    try { return (await this.profile.get())?.learning !== false && getKeepLearning(); } catch { return getKeepLearning(); }
  }

  /** Forget the corrections still waiting for their second. Part of Forget Everything It Learned. Returns the way back. */
  async clearPending(): Promise<() => Promise<void>> {
    const had = await this.readPending();
    await this.profile.save({ pendingCorrections: {} });
    clearLegacyPending();
    return async () => { if (Object.keys(had).length) await this.profile.save({ pendingCorrections: { ...had, ...(await this.readPending()) } }); };
  }

  private async writePending(p: PendingShape): Promise<void> {
    try {
      await this.profile.save({ pendingCorrections: p });
      // Only once the synced copy holds them: a failed save must not lose a
      // correction that was still only on this device.
      clearLegacyPending();
    } catch { /* a lost pending correction re-observes itself next time */ }
  }

  async list(): Promise<LearnedRule[]> {
    const items = await this.store.listForUser(this.ownerId, ENTITY_LEARNED_RULE);
    return items
      .map((i) => ({ id: i.id, data: i.data as unknown as LearnedRuleData }))
      .sort((a, b) => b.data.createdAt.localeCompare(a.data.createdAt));
  }

  // The one read consumers use. Exact scope + trigger match; a rule never
  // generalizes past its scope.
  async resolve(scope: string, from: string): Promise<LearnedRule | null> {
    const rule = await this.find(scope, from);
    // Ninety days on, it waits for Keep or Forget and answers nothing (M3).
    return rule && !needsReview(rule.data) ? rule : null;
  }

  /** The same name typed small is the same name ("elite squad practice"): the rule whose own trigger is in the line, whole, the longest first. For a line with no name in
   *  capitals to key on (triggers.ts, noNameIn). */
  async resolveIn(scope: string, text: string): Promise<LearnedRule | null> {
    const live = (await this.list()).filter((r) => r.data.scope === scope && !needsReview(r.data)), name = namedSmall(text, live.map((r) => r.data.from));
    return name === null ? null : live.find((r) => r.data.from === name) ?? null;
  }

  /** The names he put right, as he spells them (spelling.ts). */
  async spellings(): Promise<Spelling[]> {
    return (await this.list()).flatMap((r) => (r.data.scope === SPELLING_SCOPE ? [{ from: r.data.from, to: r.data.to }] : []));
  }

  private async find(scope: string, from: string): Promise<LearnedRule | null> {
    return (await this.list()).find((r) => r.data.scope === scope && r.data.from === from) ?? null;
  }

  /** Keep, in the 90 day review: the count starts again from now. */
  async renew(rule: LearnedRule, now: Date = new Date()): Promise<void> {
    await this.store.update(this.ownerId, rule.id, { renewedAt: now.toISOString() } as unknown as ItemData);
  }

  // Record one observed correction. Two identical corrections (same scope,
  // trigger, and resolution) in separate conversations create the rule; a differing correction resets
  // the count, because a wobbling signal is not a pattern. Returns the rule
  // if this correction created it.
  //
  // `where`: the separate chat it was made in. Absent or null, it was made in the main conversation, or at one of the app's other doors.
  //
  // `sticks` (W8, Dave's ruling relayed 1 January 2027: "YES, corrections stick. A fix Dave makes to a translation, a label, or a name's spelling
  // is remembered as his standing rule, shown and editable, never silently generalised beyond its scope."): a fix of one of those three kinds,
  // made by his own hand, is the rule from the first time. It is one line of evidence, so it is his own rule and never lapses (scope.ts
  // `inferred`); a later, different fix of the same thing replaces it, because the newest fix is the one that stands; and it answers only its
  // own scope and its own exact trigger, as every rule does. The caller says so at the moment it is made, with Undo. Everything else noticed
  // from what he does (a plan's minutes, an edited draft) still waits for the second sighting.
  async recordCorrection(kind: RuleKind, scope: string, from: string, to: string, evidenceLine: string, now: number = Date.now(), where?: { thread?: string | null; sticks?: boolean }): Promise<LearnedRule | null> {
    // A live rule already answers this; a matching correction is nothing
    // new, and a differing one is a contradiction that kills it.
    const existing = await this.find(scope, from);
    if (existing && where?.sticks) {
      if (existing.data.to === to) { if (needsReview(existing.data, now)) await this.renew(existing, new Date(now)); return null; }
      const data: LearnedRuleData = { ...existing.data, to, evidence: [evidenceLine], createdAt: new Date(now).toISOString(), announced: true };
      delete data.renewedAt;
      await this.store.delete(this.ownerId, existing.id);
      const id = await this.store.create(this.ownerId, ENTITY_LEARNED_RULE, data as unknown as ItemData);
      written();
      return { id, data };
    }
    if (existing) {
      if (existing.data.to !== to) await this.contradict(existing);
      // Saying the same thing again is keeping it.
      else if (needsReview(existing.data, now)) await this.renew(existing, new Date(now));
      return null;
    }

    // KEEP LEARNING IS OFF (What It Remembers): what it has still answers, a rule he contradicts still goes, and nothing new is noted down,
    // not even the first of a pair.
    if (!(await this.learning())) return null;

    // NUL separator, and it has to be something a scope or a trigger can
    // never contain: with a space, scope "capture.category" + trigger
    // "Elite Squad" and scope "capture.category Elite" + trigger "Squad"
    // would collide on one key and answer each other's questions.
    //
    // Written as an ESCAPE, not as a literal byte (2026-08-24). It used to be
    // the raw character, which produces exactly the same key and makes this
    // file read as BINARY to grep, diff, and review tooling. Three separate
    // searches of this file came back empty this session before that was the
    // explanation. Same string at runtime, so nothing stored is invalidated.
    const key = `${scope}\u0000${from}`;
    if (where?.sticks) {
      const waiting = await this.readPending();
      if (waiting[key]) { delete waiting[key]; await this.writePending(waiting); }
      const data: LearnedRuleData = { kind, scope, from, to, evidence: [evidenceLine], createdAt: new Date(now).toISOString(), announced: true };
      const id = await this.store.create(this.ownerId, ENTITY_LEARNED_RULE, data as unknown as ItemData);
      written();
      return { id, data };
    }
    const pending = await this.readPending();
    const prior = pending[key];
    const since = prior?.at ? now - Date.parse(prior.at) : null;
    const here = saidIn(now, where?.thread);
    if (prior && prior.to === to && (since === null || since <= PAIR_WITHIN_MS)) {
      // The same conversation again is the same sighting: the first one stands as it was, with its own day, and waits for another.
      if (prior.in ? prior.in === here : since !== null && since < SEPARATE_MS) return null;
      const today = new Date(now).toDateString();
      if ((await this.list()).some((r) => inferred(r.data) && new Date(r.data.createdAt).toDateString() === today)) return null;
      delete pending[key];
      await this.writePending(pending);
      const data: LearnedRuleData = {
        kind,
        scope,
        from,
        to,
        evidence: [...prior.evidence, evidenceLine],
        createdAt: new Date(now).toISOString(),
      };
      const id = await this.store.create(this.ownerId, ENTITY_LEARNED_RULE, data as unknown as ItemData);
      written();
      return { id, data };
    }
    pending[key] = { to, evidence: [evidenceLine], at: new Date(now).toISOString(), in: here };
    await this.writePending(pending);
    return null;
  }

  // S4-Q26 (2026-09-04): "the plan cap never becomes a rule you can
  // delete." recordCorrection's two-observation requirement is for
  // behaviour JARVIS infers on its own; this is for the person declaring a
  // rule outright with one deliberate tap (the same distinction the Brain's
  // own Make It a Rule toggle draws: nothing is ever promoted automatically,
  // but a direct, on-purpose action is not automatic promotion). Idempotent:
  // re-tapping an offer that already created its rule returns the existing
  // row rather than a duplicate.
  //
  // Pre-announced, on purpose: the doctrine's announcement exists to license
  // a SILENT creation the person never asked for. A tap is not silent -- the
  // caller's own toast at the moment of creation already told them exactly
  // what just happened, in words specific to that offer, which says more
  // than the generic "New rule: X means Y" announceIfFirstUse would show
  // were it to fire again the next time this rule is read.
  async create(kind: RuleKind, scope: string, from: string, to: string, evidenceLine: string): Promise<LearnedRule> {
    const existing = await this.find(scope, from);
    if (existing) return existing;
    const data: LearnedRuleData = { kind, scope, from, to, evidence: [evidenceLine], createdAt: new Date().toISOString(), announced: true };
    const id = await this.store.create(this.ownerId, ENTITY_LEARNED_RULE, data as unknown as ItemData);
    written();
    return { id, data };
  }

  // SHELL-F-06 (2026-09-05): capture.category and plan.duration rules store
  // a raw category id in `to` (and QuickCapture insists they must, so a
  // renamed area keeps its rule), so the first-use toast read "Elite Squad
  // means 3f9a...-uuid". Same resolution LearnedRulesPage does for its rows:
  // a side that is a live category id prints as the area's name, anything
  // else (a trigger phrase, a minute count, a stale id) prints as recorded.
  // A store that cannot be read at this moment costs the name, never the
  // announcement.
  private async spoken(rule: LearnedRule): Promise<{ from: string; to: string }> {
    const { from, to } = rule.data;
    try {
      const cats = await this.store.listForUser(this.ownerId, ENTITY_CATEGORY);
      const name = (v: string) => {
        const hit = cats.find((c) => c.id === v);
        const n = hit ? (hit.data as { name?: unknown }).name : undefined;
        return typeof n === "string" && n ? n : v;
      };
      return { from: name(from), to: name(to) };
    } catch {
      return { from, to };
    }
  }

  // First use announces the rule, exactly once. The announcement is the
  // deal: silent creation is licensed by loud existence.
  // C-56 (Astra, 2026-09-12): a voice rule announces itself as a NEEDS
  // CONFIRMATION row rather than a toast, and the tap that answers it marks
  // it announced here. No toast: the row was the announcement.
  async markAnnounced(rule: LearnedRule): Promise<void> {
    if (rule.data.announced) return;
    await this.store.update(this.ownerId, rule.id, { announced: true } as unknown as ItemData);
    rule.data.announced = true;
  }

  async announceIfFirstUse(rule: LearnedRule): Promise<void> {
    if (rule.data.announced) return;
    await this.store.update(this.ownerId, rule.id, { announced: true } as unknown as ItemData);
    rule.data.announced = true;
    const { from, to } = await this.spoken(rule);
    showToast({ message: `New rule ${scopeWords(rule.data.scope).toLowerCase()}: ${from} means ${to} · Change it in Settings` });
  }

  // One contradiction kills the rule instantly. The death is a flat fact.
  //
  // SILENT IF IT WAS NEVER ANNOUNCED (2026-08-24). The announcement is what
  // licenses creating a rule without a tap, and it fires on first USE. In
  // record-only mode nothing uses rules, so nothing is ever announced, and
  // an unconditional toast here would tell Dave that JARVIS forgot a rule he
  // was never told it had. That is the same class of lie as the strand toast
  // that said the Brain was full when it was not.
  //
  // Correct in both modes, not a mode switch: you cannot take back out loud
  // something you never said out loud.
  async contradict(rule: LearnedRule): Promise<void> {
    await this.store.delete(this.ownerId, rule.id);
    written();
    if (rule.data.announced) {
      const { from, to } = await this.spoken(rule);
      showToast({ message: `Forgot the rule: ${from} means ${to}.` });
    }
  }

  /** His own edit of what a rule answers (W8: "shown and editable"). The trigger and the scope never move: only the answer does. */
  async change(rule: LearnedRule, to: string): Promise<void> {
    await this.store.update(this.ownerId, rule.id, { to } as unknown as ItemData);
    written();
  }

  // The real Delete in What JARVIS Learned. Deleting the row IS the revert:
  // consumers consult resolve() live, so a deleted rule changes nothing
  // afterward except back to asking.
  async delete(id: string): Promise<void> {
    await this.store.delete(this.ownerId, id);
    written();
  }

  // B10 (2026-08-24): the way back for a deleted rule. The comment above is
  // right that consumers resolve() live, but deletion also destroys the
  // evidence array, and the corrections that earned it cannot be re-derived.
  // Undo re-creates the record verbatim instead of asking the user to
  // correct JARVIS twice again.
  async restore(data: LearnedRuleData): Promise<string> {
    const id = await this.store.create(this.ownerId, ENTITY_LEARNED_RULE, data as unknown as ItemData);
    written();
    return id;
  }
}
