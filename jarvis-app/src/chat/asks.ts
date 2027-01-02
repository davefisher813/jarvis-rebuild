// WHAT HAPPENS TO AN ASK (Dave's order, 26 December 2026; the team's Ask card agreement, 22 December 2026). ask.ts is what one is; this is
// what is done with it: put up, answered, changed, done, undone, tried again, and the jobs of a plan in their order.
//
// ONE ROAD. A change comes in as content (tools/proposals.ts). His own words under a setting that says free are done at once
// (approval.ts, runOwnWords). Everything else goes up as a card, and only a tap on that card, with the very content it drew, goes on to the
// executor (approval.ts, approveAndRun). There is no third way in.
//
// THE RECORD IS THE TRUTH. What is on the screen is the line in his conversation, changed in place, so the phone, the computer and Needs You
// show the same thing. A card answered on one device is asked about again before another acts on it. A card that has stood past its five
// minutes is never acted on as it is: a tap draws it again from the record as it is now.
//
// No React and no service in here: everything it touches is handed in, so every rule above is tested without a screen.

import { beginDoing, endDoing, leftDoing } from "./turnMark";
import { actOf, askOf, askWords, canUndo, CUT_OFF_MS, didThings, isStale, jobsOf, keepAct, openAsks, planNext, wasCutOff, type Ask, type AskOption, type Plan } from "./ask";
import type { Displayed } from "./listFollow";
import type { ChatMessage } from "./ChatService";
import type { ChatProvenance } from "./types";
import { idsFrom } from "./sameId";
import { flipOf } from "./build";
import { ownCard, ruleFor } from "./ownRule";
import { quietUntil, type FlagRef, type Idea, type Waved } from "./ideas";
import { unclearRaised } from "../intake/ownerSide";
import { KIND_NAME } from "../suggest/behaviour";
import { todayISO } from "../schedule/calendar";
import { POWER_NEVER, type Power } from "./power";
import { clashesOf, isAppChange, leftAlone } from "./tools/changes";
import { applyEdit, cardFace, cardLines, confirmLabel, slotOf, subjectOf, withIds, type ProposalContent, type ProposalTool } from "./tools/proposals";
import type { Executed } from "./tools/execute";
import type { EventItem } from "../schedule/types";
import { lineCase } from "../shared/casing";

type Ran = Extract<Executed, { ok: true }>;
type Refs = NonNullable<ChatProvenance["refs"]>;

export interface AskDeps {
  now(): number;
  power(): Power;
  /** This conversation, with every change to it that is still on its way. */
  list(): Promise<ChatMessage[]>;
  append(text: string, provenance: ChatProvenance, id?: string): Promise<void>;
  revise(id: string, text: string, provenance: ChatProvenance): Promise<void>;
  /** The line as the server has it now; undefined when that cannot be had in a moment. */
  fresh(id: string): Promise<ChatMessage | null | undefined>;
  /** The card's own approval: the exact content he saw, once, inside its five minutes. */
  approve(card: string, tool: ProposalTool, content: ProposalContent, drawnAt: number): Promise<Executed>;
  /** His own words, done at once while `allowed` still says so. */
  own(content: ProposalContent, allowed: () => boolean): Promise<Executed>;
  /** Plays a kept Undo. `left`: what was edited since, and so left alone. */
  undo(kept: string): Promise<{ left: string[] }>;
  /** The content as its records stand now. "done": they already say what it asks for. "gone": what it was about is not there any more. */
  again(content: ProposalContent): Promise<ProposalContent | "done" | "gone">;
  events(): Promise<EventItem[]>;
  home(): string;
  /** Where a change stands once it is written: read back, on this phone only, or not shown by the read-back. */
  proof(ran: Ran): Promise<ChatProvenance["proof"] | undefined>;
  /** The change is made. What follows from it (the last thing he moved, a repair to offer) is the screen's. */
  done?(content: ProposalContent, ran: Ran, id: string, byTap: boolean): void | Promise<void>;
  undone?(content: ProposalContent, ask: Ask, id: string): void | Promise<void>;
  /** A change was made and its receipt could not be written. `back`: the change was taken away again, so the two agree. */
  unsaid?(back: boolean): void;
  /** What one of his assistants flagged is settled, by his answer to its card: it leaves the list in Needs You too (intake/ownerSide.ts). `undo`: by a change that
   *  can be taken back, and then so is this. */
  settled?(rows: readonly FlagRef[], undo?: boolean): void;
  /** His live free grant for his own inbox (18 December 2026; tools/freedom.ts): the change made under it, or null when it does not cover this. */
  grant?(content: ProposalContent): Promise<Executed | null>;
  /** The change with what it teaches on it, when it is a fix of his own, and with nothing on it otherwise (lesson.ts). */
  teaches?(content: ProposalContent, own: boolean): Promise<ProposalContent>;
}

export interface PlaceOpts {
  /** His own words, read surely. Anything else always asks. */
  own: boolean;
  /** His line, and which of its jobs this is: the ids come from it (sameId.ts). */
  seed: string;
  tool?: ProposalTool;
  /** It came out of words he pasted, which may be somebody else's: it asks, whatever his settings and his grant say. */
  pasted?: true;
  plan?: Ask["plan"];
  /** Said on the card under the change: why it is being asked. */
  why?: string;
  kind?: "approval" | "suggestion";
  /** The card this one is a better version of: it takes its place. */
  over?: string;
}
/** What his 18 December grant may cover ("You're free": add, move or complete a task in his own inbox): his words, or what the model asked for. What he
 *  pasted never. Whether it covers this very change is freedom.ts's to say, and its count and its days are limits.ts's. */
const granting = (o: { own?: boolean; tool?: ProposalTool; pasted?: true }) => !o.pasted && (!!o.own || !!o.tool);
export type Placed =
  | { state: "done"; id: string; text: string; refs: Refs; /** What of it his words did not hold, so it was not saved with it (own.ts, leftOff). */ left?: string[] }
  /** `replaced`: what the cards this one took the place of had said. */
  | { state: "open"; id: string; lines: string[]; replaced?: string[][]; left?: string[] }
  | { state: "never"; text: string }
  | { state: "failed"; id: string; text: string };

export interface PlanJob { content: ProposalContent; own: boolean; after?: number; tool?: ProposalTool; pasted?: true; /** The card it is a better version of. */ over?: string }

/** A tap this soon after a card was answered, or was opened, is the end of the last tap and not a new one. */
export const THUMB_MS = 450;

/** ONE ROAD BACK. The kept way back is played and the line says so: from the conversation, and from every other page that lists what was done
 *  (useUndo.ts). What was edited since is left as it is, and said. */
export async function takeBack(d: Pick<AskDeps, "now" | "list" | "undo" | "revise" | "undone">, id: string): Promise<void> {
  const m = (await d.list()).find((x) => x.id === id), a = askOf(m);
  if (!m || !a?.undo || a.state !== "done") return;
  const { left } = await d.undo(a.undo);
  const c = actOf(a.act);
  const said = left.map((t) => `${t} Changed Since · Undo Left It Alone`);
  const whole = left.length > 0 && !(c?.kind === "save" && c.plan.length > left.length) && !(c?.kind === "delete_tasks" && c.tasks.length > left.length);
  const { undo: _u, rest: _r, flip: _f, ...kept } = a;
  await d.revise(id, (whole ? said : [a.back ?? "Undone", ...said]).join("\n"), { kind: "records", ...(m.data.provenance?.refs ? { refs: m.data.provenance.refs } : {}), ask: { ...kept, state: whole ? "done" : "undone", at: d.now() } });
  if (!whole && a.idea?.raised) unclearRaised(a.idea.raised);
  if (!whole && c) await d.undone?.(c, a, id);
}

export class Asks {
  private tapAt = 0;
  private at = new Set<string>();
  private planning = new Set<string>();

  /** Events the rest of the same step is about to move. What a change runs into by an hour that is being left is no clash. */
  private leaving: ReadonlySet<string> = new Set();

  constructor(private d: () => AskDeps) {}

  /** Told before each change of a step which events the ones after it move (tools/turn.ts), and nothing once the step is over. */
  soon(ids: readonly string[]): void { this.leaving = new Set(ids); }
  /** What it runs into, as his day will stand when everything asked for in the same breath is done: the jobs of its plan that wait their turn, and the calls
   *  the assistant has still to make. */
  private async clash(a: Ask, c: ProposalContent): Promise<string[]> {
    if (c.kind !== "move_event" && c.kind !== "save") return [];
    // "Cancel the dentist and put the dog at the vet at nine instead": what he has told it to take off, in the same breath, is not in the way.
    const on = c.kind === "save" ? c.plan.map((p) => p.result?.date) : [c.to.date], d = this.d(), after = a.plan ? jobsOf(await d.list(), a.plan.id).flatMap((j) => {
      const x = j.ask.state === "queued" || j.ask.state === "open" ? actOf(j.ask.act) : null;
      if (x?.kind === "cancel_events") return !x.on || on.includes(x.on) ? x.events.map((e) => e.id) : [];
      return x?.kind === "move_event" && j.ask.state === "queued" ? [x.id] : [];
    }) : [];
    return clashesOf(c, (await d.events().catch(() => [])).filter((e) => (c.kind === "move_event" && e.id === c.id) || !(this.leaving.has(e.id) || after.includes(e.id))), d.home());
  }

  /** He said something new, so what he taps next is what he sees now. */
  said(): void { this.tapAt = 0; }
  /** A waiting row was opened under his thumb. */
  opened(): void { this.tapAt = this.d().now(); }
  /** Asked by the screen before it does anything with a tap on a card: is this a tap of its own, or the end of the last one? */
  tap(): boolean {
    const now = this.d().now();
    if (now - this.tapAt < THUMB_MS) return false;
    this.tapAt = now;
    return true;
  }

  // ---- PUT UP ----

  /** A change, done at once or put up as a card, whichever his settings say. "never" is the caller's to say; the rest is in the thread already. */
  async place(c_: ProposalContent, o: PlaceOpts): Promise<Placed> {
    const d = this.d(), c = await this.taught(c_, o.own && !o.pasted);
    const [line, ...ids] = await idsFrom(o.seed, sizeOf(c) + 1);
    const content = withIds(c, (i) => ids[i]!);
    // The same line answered again (a retry, the app opened again): what it made already stands, and is not made or asked twice. A question
    // that stood in its place ("What did you mean?") has its answer now, and becomes this.
    const was = (await d.list()).find((m) => m.id === line), had = askOf(was);
    if (was && had?.act && !OVER.has(had.state)) return had.state === "done" ? { state: "done", id: line!, text: was.data.text, refs: was.data.provenance?.refs ?? [] } : { state: "open", id: line!, lines: askWords(had).split("\n") };
    const said = ruleFor(content, d.power(), o.own);
    if (said.rule === "never") return { state: "never", text: POWER_NEVER[said.by!] };
    const base: Ask = {
      kind: o.kind ?? "approval", state: "open", at: d.now(), title: cardFace(content).title, act: keepAct(content),
      ...(o.own ? { own: true as const } : {}), ...(o.tool && o.tool !== "own" ? { tool: o.tool } : {}), ...(o.pasted ? { pasted: true as const } : {}),
      ...(o.plan ? { plan: o.plan } : {}), ...(o.why ? { why: o.why } : {}),
    };
    const put = (text: string, p: ChatProvenance) => (was ? d.revise(line!, text, p) : d.append(text, p, line!));
    const ran = said.rule === "free" ? await d.own(content, () => ruleFor(content, this.d().power(), true).rule === "free").catch(lost) : granting(o) ? await d.grant?.(content).catch(() => null) : null;
    if (ran) {
      const end = await this.ended(base, content, ran);
      try { await put(end.text, { ...end.provenance, ...(ran.ok ? { free: true as const } : {}) }); } catch (e) {
        if (!ran.ok) throw e;
        // No change stands without its receipt: it is taken back, and he is told, on the screen, since the conversation cannot hold it.
        const back = await ran.undo().then(() => true, () => false);
        d.unsaid?.(back);
        return { state: "failed", id: line!, text: back ? "Receipt failed · Change reversed" : "Receipt failed · Check it before you try again" };
      }
      if (!ran.ok) return { state: "failed", id: line!, text: end.text };
      await this.instead(content, line!, "What You Said Next", o.over);
      await d.done?.(content, ran, line!, false);
      return { state: "done", id: line!, text: end.text, refs: ran.refs };
    }
    const ask = await this.drawn(base, content);
    await put(askWords(ask), { kind: "records", ask });
    const replaced = await this.instead(content, line!, "a Newer Card", o.over);
    return { state: "open", id: line!, lines: askWords(ask).split("\n"), ...(replaced.length ? { replaced } : {}) };
  }

  /** Two cards for one thing never both work (tools/proposals.ts, slotOf): a newer word about it takes the place of the one still waiting,
   *  which says so where it stands. */
  private async instead(c: ProposalContent, id: string, by: string, over?: string): Promise<string[][]> {
    const slot = slotOf(c), said: string[][] = [];
    for (const m of openAsks(await this.d().list())) {
      const a = askOf(m)!, was = actOf(a.act);
      if (m.id === id || !was || (slotOf(was) !== slot && m.id !== over)) continue;
      said.push([a.title, ...(a.lines ?? [])]);
      await this.settle(m.id, { ...bare(a), state: "declined", at: this.d().now() }, `${subjectOf(was)}\nReplaced by ${by}`);
      if (a.plan) await this.advance(a.plan.id);
    }
    return said;
  }

  /** One of the assistant's tools was turned off (Chat Tools): a card it had put up goes with it. */
  async turnedOff(allows: (tool: ProposalTool) => boolean): Promise<void> {
    for (const m of openAsks(await this.d().list())) {
      const a = askOf(m)!, c = actOf(a.act);
      if (!a.tool || allows(a.tool)) continue;
      await this.settle(m.id, { ...bare(a), state: "declined", at: this.d().now() }, `Left it alone: ${c ? subjectOf(c) : a.title}\nTurned Off in Chat Tools`);
      if (a.plan) await this.advance(a.plan.id);
    }
  }

  /** He has set this to Never: the words that say so and where to change it. */
  refused(c: ProposalContent, own: boolean): string | null { const r = ruleFor(c, this.d().power(), own); return r.rule === "never" ? POWER_NEVER[r.by!] : null; }

  /** Every way on that these offer is one he has set to Never: there is nothing to pick between, and this says where to change it. */
  shut(options: readonly AskOption[]): string | null {
    const all = options.map((o) => { const c = actOf(o.act); return c ? ruleFor(c, this.d().power(), true) : null; });
    return all.length && all.every((r) => r?.rule === "never") ? POWER_NEVER[all[0]!.by!] : null;
  }

  /** A choice of his to make: named options, and always his own words instead. */
  async choose(title: string, options: AskOption[], o: { seed: string; lines?: string[]; clash?: string[]; plan?: Ask["plan"]; quiet?: boolean; /** His words up to the gap, when what he types can fill it too ("Practice Friday at "). */ fill?: string; by?: string; question?: string; about?: Ask["about"] }): Promise<string> {
    const [id] = await idsFrom(o.seed, 1);
    const ask: Ask = { kind: "choice", state: "open", at: this.d().now(), title, options, ...(o.lines?.length ? { lines: o.lines } : {}), ...(o.clash?.length ? { clash: o.clash } : {}), ...(o.plan ? { plan: o.plan } : {}), ...(o.quiet ? { quiet: true as const } : {}), ...(o.fill !== undefined ? { fill: o.fill } : {}), ...(o.by ? { by: o.by } : {}), ...(o.question ? { question: o.question } : {}), ...(o.about ? { about: o.about } : {}) };
    await this.d().append(askWords(ask), { kind: "records", ask }, id!);
    return id!;
  }

  /** One thing it has to know, answered in the box. `fill` are his words up to the gap. */
  async question(title: string, fill: string, o: { seed: string; lines?: string[] }): Promise<string> {
    const [id] = await idsFrom(o.seed, 1);
    const ask: Ask = { kind: "question", state: "open", at: this.d().now(), title, fill, ...(o.lines?.length ? { lines: o.lines } : {}) };
    await this.d().append(askWords(ask), { kind: "records", ask }, id!);
    return id!;
  }

  // ---- BEFORE HE ASKS (ideas.ts) ----

  /** One thing of his worth settling, with why now. Null when this one was put up today already, here or on his other device; what an assistant flagged is put
   *  up once, whatever the day. */
  async suggest(i: Idea): Promise<string | null> {
    const d = this.d(), [id] = await idsFrom(i.raised ? `idea:${i.key}` : `idea:${i.key}:${todayISO(new Date(d.now()))}`, 1);
    if ((await d.list()).some((m) => m.id === id)) return null;
    const ask: Ask = { kind: "suggestion", state: "open", at: d.now(), title: i.title, ...(i.lines?.length ? { lines: i.lines } : {}), why: i.why, ...(i.quoted ? { quoted: true as const } : {}), ...(i.by ? { by: i.by } : {}), options: i.options, about: i.about, quiet: true,
      idea: { kind: i.kind, key: i.key, ...(i.day ? { day: i.day } : {}), ...(i.raised ? { raised: i.raised } : {}) } };
    await d.append(askWords(ask), { kind: "records", ask, refs: i.refs }, id!);
    return id!;
  }

  /** The records moved on under it: it says what is true now, or that there is nothing left to settle. */
  async refresh(id: string, shown: Ask, now: Idea | null): Promise<void> {
    if (shown.state !== "open" || !(await this.stands(id, shown))) return;
    if (!now) { await this.settle(id, { ...bare(shown), state: "done", at: this.d().now() }, `${shown.title}\nNo Longer Needed`); return; }
    const { lines: _l, quoted: _q, ...rest } = shown;
    // A flagged one stands for what is left of what was flagged, and says that and no more.
    const ask: Ask = now.raised ? { ...rest, title: now.title, ...(now.lines?.length ? { lines: now.lines } : {}), why: now.why, ...(now.quoted ? { quoted: true as const } : {}), ...(now.by ? { by: now.by } : {}), options: now.options, about: now.about, idea: { ...shown.idea!, raised: now.raised } }
      : { ...shown, title: now.title, why: now.why, options: now.options, ...(now.lines ? { lines: now.lines } : {}) };
    if (!sameAsk(ask, shown)) await this.settle(id, ask, askWords(ask), { kind: "records", refs: now.refs });
  }

  /** He took it up. One of his own free ones is done where it stands, with its receipt and its Undo. Anything that reaches his calendar, his money owed,
   *  somebody else, or takes something away opens its own card: this tap said show me, and that one says yes. */
  private async take(id: string, shown: Ask, o: AskOption): Promise<{ say: string } | null> {
    const c = actOf(o.act), at = this.d().now(), answer = { key: o.key, at };
    if (!c && !o.say) { await this.wave(id, shown, "fine", o.label); return null; }
    if (!(await this.stands(id, shown))) return null;
    if (c && !ownCard(c) && ruleFor(c, this.d().power(), true).rule === "free") { await this.free(id, { ...shown, act: o.act!, own: true, answer }, c); return null; }
    await this.settle(id, { ...shown, state: "done", at, answer }, `${shown.title}\n${o.label}`);
    if (c) await this.place(c, { own: false, seed: `${id}:${o.key}` });
    // A practice flagged for tomorrow, and he looks at tomorrow: he has it. A list he asked to see is still his to settle.
    else if (shown.idea?.raised && shown.about?.kind === "event") this.d().settled?.(shown.idea.raised);
    return c ? null : { say: o.say! };
  }

  /** Waved off, and why, kept on its own line: that line is the memory of it (ideas.ts, mayOffer). */
  async wave(id: string, shown: Ask, why: Waved, said?: string): Promise<void> {
    const i = shown.idea;
    if (!i || !(await this.stands(id, shown))) return;
    const at = this.d().now(), today = todayISO(new Date(at));
    await this.settle(id, { ...shown, state: "declined", at, idea: { ...i, why, until: quietUntil(i.kind, why, today, i.day) } },
      `${shown.title}\n${i.raised ? (why === "fine" ? said ?? "Fine as It Is" : why === "stop" ? "No More of These Here \u00b7 Still in Needs You" : "Left for Now \u00b7 Still in Needs You")
        : why === "fine" ? "Fine as It Is" : why === "stop" ? `No More Suggestions About ${KIND_NAME[i.kind]}` : "Left for Now"}`);
    // "Not Now" leaves it where everything flagged is kept. Said to be all right, it is settled.
    if (why === "fine" && i.raised) this.d().settled?.(i.raised);
  }

  // ---- ANSWERED ----

  /** An explicit instruction for some or all of a displayed task list. Reuse the ids from
   * the preview. Only the unselected rows may still be approved on the original card. */
  async selectList({ id, ask, save }: Displayed, indices: number[], day: string | undefined, seed: string): Promise<Placed | null> {
    if (this.at.has(id) || ask.state !== "open" || !indices.length || !save.plan.every((p) => p.kind === "task" && p.result && !p.result.reminder)) return null;
    this.at.add(id);
    try {
      if (!(await this.stands(id, ask))) return null;
      if (isStale(ask, this.d().now())) { await this.redraw(id, ask); return null; }
      const plan = indices.map((i) => save.plan[i]!).map((p) => day ? { ...p, result: { ...p.result!, date: day } } : p);
      const rest = save.plan.filter((_, i) => !indices.includes(i));
      const placed = await this.place({ ...save, plan, ...(rest.length ? { remaining: id } : {}) }, { seed, own: true, ...(!rest.length ? { over: id } : {}) });
      if (placed.state === "done" && rest.length) {
        const next = { ...save, plan: rest };
        const card = await this.drawn({ ...ask, act: keepAct(next), at: this.d().now() }, next);
        await this.settle(id, card, askWords(card));
      }
      return placed;
    } finally { this.at.delete(id); }
  }

  /** Yes, to the card as it was drawn. */
  async yes(id: string, shown: Ask): Promise<void> {
    await this.act(id, shown, shown.act ?? null, shown.tool ?? "own");
  }

  /** One of a choice's options. Null when it was a change and is made, or is on its own card; otherwise what it stands for is the caller's to
   *  carry on with: words of his, a job for his agents, or his answer to one of them. */
  async pick(id: string, shown: Ask, key: string): Promise<{ say: string } | { job: string } | { answered: Ask; option: AskOption } | null> {
    const o = shown.options?.find((x) => x.key === key);
    if (!o) return null;
    if (shown.kind === "suggestion") return this.take(id, shown, o);
    const c = actOf(o.act);
    // His tap on a named option is his yes to it, unless it is one of the things that always take a card of their own (a delete, a cancel).
    if (c && ruleFor(c, this.d().power(), true).rule !== "card") { await this.act(id, shown, o.act!, "own", key); return null; }
    if (!(await this.stands(id, shown))) return null;
    if (c) {
      await this.settle(id, { ...bare(shown), state: "done", at: this.d().now(), answer: { key, at: this.d().now() } }, `${shown.title}\n${o.label}`);
      await this.place(c, { own: false, seed: `${id}:${key}` });
      return null;
    }
    await this.settle(id, { ...shown, state: "done", at: this.d().now(), answer: { key, at: this.d().now() } }, `${shown.title}\n${o.label}`);
    if (shown.by) return { answered: shown, option: o };
    return o.job ? { job: o.job } : { say: o.say ?? o.label };
  }

  /** Answered in his own words. */
  async words(id: string, shown: Ask, words: string): Promise<void> {
    if (!(await this.stands(id, shown))) return;
    await this.settle(id, { ...shown, state: "done", at: this.d().now(), answer: { words, at: this.d().now() } }, `${shown.title}\n${words}`);
  }

  async no(id: string, shown: Ask): Promise<void> {
    if (shown.kind === "suggestion") return this.wave(id, shown, "later");
    if (!(await this.stands(id, shown))) return;
    // A choice between two ways to do one thing says what was not done, the way a card for it does.
    const c = actOf(shown.act ?? shown.options?.find((o) => o.act)?.act);
    const text = c && isAppChange(c) ? leftAlone(c) : c ? `Left it alone: ${subjectOf(c)}` : `${shown.title}\nLeft It Alone`;
    await this.settle(id, { ...shown, state: "declined", at: this.d().now() }, text);
    if (shown.plan) await this.advance(shown.plan.id);
  }

  /** A day or a time changed on the card. The new version is a new card with its own five minutes, and it is what his tap approves. */
  async edit(id: string, shown: Ask, key: string, value: string): Promise<void> {
    const c = actOf(shown.act), next = c && applyEdit(c, key, value);
    if (!next || shown.state !== "open") return;
    const ask = await this.drawn({ ...shown, act: keepAct(next), title: cardFace(next).title, at: this.d().now() }, next);
    await this.d().revise(id, askWords(ask), { kind: "records", ask });
  }

  /** He opened a card that had run past its time: it is drawn again from the record as it is now. */
  redraw(id: string, shown: Ask): Promise<void> {
    // Asked for twice at once (his tap, and the card noticing its time is up) it is drawn once.
    const now = this.redrawing.get(id);
    if (now) return now;
    const run = this.drawAgain(id, shown).finally(() => { this.redrawing.delete(id); });
    this.redrawing.set(id, run);
    return run;
  }
  private redrawing = new Map<string, Promise<void>>();
  private async drawAgain(id: string, shown: Ask): Promise<void> {
    this.opened();
    const c = actOf(shown.act);
    if (!c) { await this.d().revise(id, askWords(shown), { kind: "records", ask: { ...shown, at: this.d().now() } }); return; }
    const next = await this.d().again(c).catch(() => c);
    if (next === "done" || next === "gone") {
      await this.settle(id, { ...bare(shown), state: next === "done" ? "done" : "declined", at: this.d().now() }, lineCase(`${subjectOf(c)} Is ${next === "done" ? "Done" : "Gone"} Already`));
      if (shown.plan) await this.advance(shown.plan.id);
      return;
    }
    const ask = await this.drawn({ ...shown, state: "open", act: keepAct(next), title: cardFace(next).title, at: this.d().now() }, next);
    delete ask.error; delete ask.look;
    await this.d().revise(id, askWords(ask), { kind: "records", ask });
  }

  /** Try again, only what did not go through. */
  async retry(id: string, shown: Ask): Promise<void> {
    const rest = actOf(shown.rest);
    if (shown.state === "done" && rest) {
      // The finished part stands as it is. What is left is its own line from here.
      const m = (await this.d().list()).find((x) => x.id === id);
      const { rest: _r, ...whole } = shown;
      if (m) await this.d().revise(id, m.data.text.split("\n").filter((l) => !l.startsWith("Not Saved: ")).join("\n"), { ...m.data.provenance!, ask: whole });
      await this.place(rest, { own: !!shown.own, seed: `${id}:rest:${shown.at}` });
      return;
    }
    if (shown.state !== "failed") return;
    if (shown.own || shown.look || isStale(shown, this.d().now())) {
      const c = actOf(shown.act);
      if (c && shown.own && ruleFor(c, this.d().power(), true).rule === "free" && !shown.look) { await this.free(id, shown, c); if (shown.plan) await this.advance(shown.plan.id); return; }
      await this.redraw(id, shown);
      return;
    }
    // He has said yes to exactly this already, a moment ago, and it did not get there.
    await this.act(id, shown, shown.act ?? null, shown.tool ?? "own");
  }

  /** The other half of the day, on what was just saved. It is a move like any other, with its own line and its own Undo; the offer is over. */
  async flip(id: string, shown: Ask): Promise<void> {
    const c = actOf(shown.flip?.act), m = (await this.d().list()).find((x) => x.id === id);
    if (!c || !m || shown.state !== "done") return;
    const { flip: _f, ...kept } = shown;
    await this.settle(id, kept, m.data.text, m.data.provenance);
    await this.place(c, { own: true, seed: `${id}:flip` });
  }

  async undo(id: string): Promise<void> {
    if (this.at.has(id)) return;
    this.at.add(id);
    try { await takeBack(this.d(), id); } finally { this.at.delete(id); }
  }

  /** The line he answered it with was changed and sent again: what that answer did is taken back, and the card asks again as it did. False: it is not to be had
   *  back (one of his agents has the answer, or he changed what it made since). */
  async reopen(id: string): Promise<boolean> {
    const now = async () => (await this.d().list()).find((m) => m.id === id);
    let m = await now();
    if (canUndo(askOf(m), this.d().now())) { await this.undo(id); m = await now(); }
    const a = askOf(m);
    if (!m || !a?.said || a.by || a.plan || a.idea?.raised || a.state === "running" || (a.state !== "undone" && didThings(m))) return false;
    const ask: Ask = { ...(JSON.parse(a.said.was) as Ask), state: "open", at: this.d().now() };
    await this.settle(id, ask, askWords(ask));
    return true;
  }

  // ---- A PLAN ----

  /** Several jobs from one ask, in order. The record of the plan is written first, then a record for each job, and then they are done. */
  async plan(p: Plan, text: string, jobs: PlanJob[], seed: string, refs?: Refs): Promise<string> {
    const d = this.d();
    const [id, ...lines] = await idsFrom(`${seed}:plan`, jobs.length + 1);
    // The same line answered again: its plan is there already, and goes on from where it stands.
    if ((await d.list()).some((m) => m.id === id)) { await this.advance(id!); return id!; }
    const all: { id: string; ask: Ask }[] = [];
    for (const [n, j] of jobs.entries()) {
      const made = await idsFrom(`${seed}:${n}`, sizeOf(j.content));
      const content = withIds(await this.taught(j.content, !!j.own && !j.pasted), (i) => made[i]!);
      const ask: Ask = { kind: "approval", state: "queued", at: d.now(), title: cardFace(content).title, act: keepAct(content), ...(j.own ? { own: true as const } : {}), ...(j.tool && j.tool !== "own" ? { tool: j.tool } : {}), ...(j.pasted ? { pasted: true as const } : {}), plan: { id: id!, n, ...(j.after === undefined ? {} : { after: j.after }) } };
      all.push({ id: lines[n]!, ask });
    }
    beginDoing(id!);
    await d.append(text, { kind: "records", plan: { ...p, all }, ...(refs?.length ? { refs } : {}) }, id!);
    for (const j of all) await d.append(askWords(j.ask), { kind: "records", ask: j.ask }, j.id);
    endDoing(id!);
    await this.advance(id!);
    return id!;
  }

  private async taught(c: ProposalContent, own: boolean): Promise<ProposalContent> { const t = this.d().teaches; return t ? t(c, own).catch(() => c) : c; }

  /** One ask turned out to hold a second job: the first one's line becomes a job of a plan, and the rest are added to it (`add`). */
  async together(title: string, first: string, seed: string): Promise<string> {
    const [id] = await idsFrom(`${seed}:plan`, 1);
    const list = await this.d().list(), m = list.find((x) => x.id === first), a = askOf(m);
    // The same line answered again: its plan is there already.
    if (list.some((x) => x.id === id)) return id!;
    await this.d().append(title, { kind: "records", plan: { title, n: 1 } }, id!);
    if (m && a) await this.d().revise(first, m.data.text, { ...m.data.provenance!, ask: { ...a, plan: { id: id!, n: 0 } } });
    return id!;
  }

  /** One more job for a plan that is up. It is done, asked or held by the plan's own order, and what became of it is handed back. */
  async add(plan: string, j: PlanJob, seed: string): Promise<Placed> {
    const d = this.d(), list = await d.list(), parent = list.find((m) => m.id === plan), n = jobsOf(list, plan).length;
    const [line, ...ids] = await idsFrom(seed, sizeOf(j.content) + 1), stood = list.find((m) => m.id === line), had = askOf(stood);
    if (stood && had?.act && !OVER.has(had.state)) return had.state === "done" ? { state: "done", id: line!, text: stood.data.text, refs: stood.data.provenance?.refs ?? [] } : { state: "open", id: line!, lines: askWords(had).split("\n") };
    const content = withIds(j.content, (i) => ids[i]!), said = ruleFor(content, d.power(), j.own);
    if (said.rule === "never") return { state: "never", text: POWER_NEVER[said.by!] };
    const ask: Ask = { kind: "approval", state: "queued", at: d.now(), title: cardFace(content).title, act: keepAct(content), ...(j.own ? { own: true as const } : {}), ...(j.tool && j.tool !== "own" ? { tool: j.tool } : {}), ...(j.pasted ? { pasted: true as const } : {}), plan: { id: plan, n, ...(j.after === undefined ? {} : { after: j.after }) } };
    await d.append(askWords(ask), { kind: "records", ask }, line!);
    if (parent) await d.revise(plan, parent.data.text, { ...parent.data.provenance!, plan: { ...parent.data.provenance!.plan!, n: n + 1 } });
    await this.advance(plan);
    const m = (await d.list()).find((x) => x.id === line), a = askOf(m);
    if (a?.state === "done") return { state: "done", id: line!, text: m!.data.text, refs: m!.data.provenance?.refs ?? [] };
    if (a?.state === "failed" || a?.state === "blocked") return { state: "failed", id: line!, text: m!.data.text };
    const replaced = await this.instead(content, line!, "a Newer Card");
    return { state: "open", id: line!, lines: [...(a?.state === "queued" ? [`Waits for Step ${(j.after ?? 0) + 1}`] : []), ...askWords(a ?? ask).split("\n")], ...(replaced.length ? { replaced } : {}) };
  }

  /** Takes a plan as far as it goes without him. Safe to call at any time, from any device: it reads where each job stands. */
  async advance(plan: string): Promise<void> {
    if (this.planning.has(plan)) return;
    this.planning.add(plan);
    try {
      for (let guard = 0; guard < 60; guard++) {
        const jobs = jobsOf(await this.d().list(), plan), next = planNext(jobs);
        if (!next) return;
        const j = jobs.find((x) => x.id === next.id)!, c = actOf(j.ask.act);
        if (next.to === "queued") { await this.settle(j.id, { ...bare(j.ask), state: "queued" }, askWords(j.ask)); continue; }
        if (next.to === "blocked" || !c) {
          const on = next.to === "blocked" ? jobs.find((x) => x.ask.plan!.n === next.on) : null, first = actOf(on?.ask.act);
          const error = on ? `Waits on Step ${on.ask.plan!.n + 1}${first ? ` · ${subjectOf(first)}` : ""}` : "This Step Could Not Be Read";
          await this.settle(j.id, { ...j.ask, state: "blocked", error }, `${c ? subjectOf(c) : j.ask.title} · Not Done\n${error}`);
          continue;
        }
        const said = ruleFor(c, this.d().power(), !!j.ask.own);
        if (said.rule === "never") { await this.settle(j.id, { ...bare(j.ask), state: "failed", at: this.d().now(), never: true, error: POWER_NEVER[said.by!] }, `${subjectOf(c)}\n${POWER_NEVER[said.by!]}`); continue; }
        if (said.rule === "free") { await this.free(j.id, j.ask, c); continue; }
        const given = granting(j.ask) ? await this.d().grant?.(c).catch(() => null) : null;
        if (given) { const end = await this.ended(bare(j.ask), c, given); await this.d().revise(j.id, end.text, { ...end.provenance, ...(given.ok ? { free: true as const } : {}) }); if (given.ok) await this.d().done?.(c, given, j.id, false); continue; }
        const ask = await this.drawn({ ...bare(j.ask), state: "open", at: this.d().now() }, c);
        await this.d().revise(j.id, askWords(ask), { kind: "records", ask });
      }
    } finally { this.planning.delete(plan); }
  }

  // ---- WHAT THE APP CLOSED ON ----

  /** On opening: what was being done when the app went away. One of his own free ones is made again under the same ids; a card he had said yes
   *  to goes back up, drawn from the record as it is now; a set is never logged again by itself. Plans go on from where they stand. */
  async resume(msgs: readonly ChatMessage[]): Promise<void> {
    const now = this.d().now();
    for (const m of msgs) {
      const a = askOf(m);
      if (a?.state !== "running" || !(wasCutOff(a, now) || leftDoing(m.id)) || this.at.has(m.id)) continue;
      const c = actOf(a.act);
      const once = c?.kind === "log_set" || c?.kind === "amend_set" || (c?.kind === "move_event" && c.scope === "all");
      if (c && a.own && !once && ruleFor(c, this.d().power(), true).rule === "free") await this.free(m.id, a, c);
      else await this.redraw(m.id, a);
    }
    for (const m of msgs) {
      const p = m.data.provenance?.plan;
      if (!p) continue;
      // The app closed while the plan's lines were being written: the ones that never were are written now.
      const has = new Set(msgs.map((x) => x.id)), short = (p.all ?? []).filter((j) => !has.has(j.id));
      if (short.length && (leftDoing(m.id) || now - Date.parse(m.data.ts) > CUT_OFF_MS)) { for (const j of short) await this.d().append(askWords(j.ask), { kind: "records", ask: j.ask }, j.id); endDoing(m.id); }
      else if (short.length) continue;
      if (short.length || jobsOf(msgs, m.id).some((j) => j.ask.state === "queued")) await this.advance(m.id);
    }
  }

  // ---- BEHIND ALL OF IT ----

  private async drawn(a: Ask, c: ProposalContent): Promise<Ask> {
    const [title, ...lines] = cardLines(c);
    const { clash: _was, ...rest } = a;
    const clash = await this.clash(a, c);
    return { ...rest, title: title!, lines, yes: confirmLabel(c), ...(cardFace(c).danger ? { danger: true as const } : {}), ...(clash.length ? { clash } : {}) };
  }

  /** Is the card still the one he is looking at? Asked of the server too, so one answered on his other device is not answered twice. */
  private async stands(id: string, shown: Ask): Promise<boolean> {
    const here = askOf((await this.d().list()).find((x) => x.id === id));
    if (!here || here.state !== shown.state || here.act !== shown.act || here.at !== shown.at) return false;
    const there = await this.d().fresh(id);
    const a = there ? askOf(there) : null;
    return there !== null && !(a && a.state !== shown.state && a.at > shown.at);
  }

  private async act(id: string, shown: Ask, text: string | null, tool: ProposalTool, key?: string): Promise<void> {
    const c = actOf(text ?? undefined);
    if (!c || this.at.has(id)) return;
    this.at.add(id);
    try {
      if (!(await this.stands(id, shown))) return;
      if (isStale(shown.act ? shown : { ...shown, act: text! }, this.d().now())) { await this.redraw(id, shown); return; }
      const drawnAt = shown.at;
      const going: Ask = { ...bare(shown), act: text!, state: "running", at: this.d().now(), ...(key ? { answer: { key, at: this.d().now() } } : {}) };
      beginDoing(id);
      await this.d().revise(id, askWords(going), { kind: "records", ask: going });
      const ran = await this.d().approve(`${id}:${drawnAt}${key ? ":" + key : ""}`, tool, c, drawnAt).catch(lost);
      const end = await this.ended(going, c, ran);
      await this.d().revise(id, end.text, end.provenance);
      if (ran.ok) await this.d().done?.(c, ran, id, true);
    } finally { this.at.delete(id); endDoing(id); }
    if (shown.plan) await this.advance(shown.plan.id);
  }

  /** One of his own free changes that has a line already: a plan's job, a second try. */
  private async free(id: string, a: Ask, c: ProposalContent): Promise<void> {
    if (this.at.has(id)) return;
    this.at.add(id);
    try {
      const going: Ask = { ...bare(a), state: "running", at: this.d().now() };
      beginDoing(id);
      await this.d().revise(id, askWords(going), { kind: "records", ask: going });
      const ran = await this.d().own(c, () => ruleFor(c, this.d().power(), true).rule === "free").catch(lost);
      const end = await this.ended(going, c, ran);
      await this.d().revise(id, end.text, { ...end.provenance, ...(ran.ok ? { free: true as const } : {}) });
      if (ran.ok && a.idea?.raised) this.d().settled?.(a.idea.raised, !!ran.kept);
      if (ran.ok) await this.d().done?.(c, ran, id, false);
    } finally { this.at.delete(id); endDoing(id); }
  }

  private async ended(a: Ask, c: ProposalContent, ran: Executed): Promise<{ text: string; provenance: ChatProvenance }> {
    const now = this.d().now(), kept = bare(a);
    if (!ran.ok) {
      const look = /\bChanged Since\b|changed since|\bgone\b|Is Gone/i.test(ran.message);
      // The words he said yes to are not lost with it: the line names what did not happen.
      const what = subjectOf(c), text = ran.message.toLowerCase().includes(what.toLowerCase()) ? ran.message : `${what}\n${ran.message}`;
      return { text, provenance: { kind: "records", ask: { ...kept, state: "failed", at: now, error: ran.message, ...(look ? { look: true as const } : {}) } } };
    }
    // What it runs into is said on the receipt too: a change made with no card had no other place to say it.
    const written = c.kind === "save" && ran.written ? { ...c, plan: ran.written } : c;
    const clash = await this.clash(a, written);
    const read = await this.d().proof(ran).catch(() => ({ state: "uncertain" as const }));
    const proof = ran.unverified && read?.state !== "queued" ? { state: "uncertain" as const } : read;
    const flip = ran.rest || ran.unverified ? null : flipOf(written, ran.refs[0]);
    const draft = c.kind === "draft_message";
    return {
      text: [ran.receipt, ...clash].join("\n"),
      provenance: {
        // A message nobody has sent is not "Done".
        kind: draft ? "records" : "action", ...(ran.refs.length ? { refs: ran.refs } : {}), ...(proof && !draft ? { proof } : {}),
        ask: { ...kept, state: "done", at: now, ...(ran.kept ? { undo: JSON.stringify(ran.kept) } : {}), ...(ran.back ? { back: ran.back } : {}), ...(ran.rest ? { rest: keepAct(ran.rest) } : {}), ...(flip ? { flip } : {}) },
      },
    };
  }

  private async settle(id: string, ask: Ask, text: string, was: ChatProvenance = { kind: "records" }): Promise<void> { await this.d().revise(id, text, { ...was, ask }); }
}

/** The same card, whatever order its parts were written in. */
const sameAsk = (a: Ask, b: Ask): boolean => { const flat = (x: Ask) => JSON.stringify(Object.entries(x).sort(([p], [q]) => p.localeCompare(q))); return flat(a) === flat(b); };
/** A line that is over: the same words said again may put it up again. */
const OVER = new Set<Ask["state"]>(["failed", "undone", "declined"]);
const lost = (): Executed => ({ ok: false, message: "Couldn't Save · Check Your Connection" });
/** The record without what belongs to a card that is up, or to a try that is over. */
function bare(a: Ask): Ask {
  const { yes: _y, clash: _c, error: _e, look: _l, never: _n, options: _o, ...rest } = a;
  return rest;
}
/** How many records of its own a change makes. */
const sizeOf = (c: ProposalContent): number => (c.kind === "save" ? c.plan.length : c.kind === "create_record" && c.tasks ? c.tasks.length + 1 : 1);
