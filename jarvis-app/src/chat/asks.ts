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

import { actOf, askOf, askWords, isStale, jobsOf, keepAct, planNext, wasCutOff, type Ask, type AskOption, type Plan } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { ChatProvenance } from "./types";
import { idsFrom } from "./sameId";
import { ruleFor } from "./ownRule";
import { POWER_NEVER, type Power } from "./power";
import { clashesOf, isAppChange, leftAlone } from "./tools/changes";
import { applyEdit, cardFace, cardLines, confirmLabel, subjectOf, withIds, type ProposalContent, type ProposalTool } from "./tools/proposals";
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
  proof(refs: Refs): Promise<ChatProvenance["proof"] | undefined>;
  /** The change is made. What follows from it (the last thing he moved, a repair to offer) is the screen's. */
  done?(content: ProposalContent, ran: Ran, id: string, byTap: boolean): void | Promise<void>;
  undone?(content: ProposalContent, ask: Ask, id: string): void | Promise<void>;
}

export interface PlaceOpts {
  /** His own words, read surely. Anything else always asks. */
  own: boolean;
  /** His line, and which of its jobs this is: the ids come from it (sameId.ts). */
  seed: string;
  tool?: ProposalTool;
  plan?: Ask["plan"];
  /** Said on the card under the change: why it is being asked. */
  why?: string;
  kind?: "approval" | "suggestion";
}
export type Placed =
  | { state: "done"; id: string; text: string; refs: Refs }
  | { state: "open"; id: string; lines: string[] }
  | { state: "never"; text: string }
  | { state: "failed"; id: string; text: string };

export interface PlanJob { content: ProposalContent; own: boolean; after?: number; tool?: ProposalTool }

/** A tap this soon after a card was answered, or was opened, is the end of the last tap and not a new one. */
export const THUMB_MS = 450;

export class Asks {
  private tapAt = 0;
  private at = new Set<string>();
  private planning = new Set<string>();

  constructor(private d: () => AskDeps) {}

  /** He said something new, so what he taps next is what he sees now. */
  said(): void { this.tapAt = 0; }
  /** A waiting row was opened under his thumb. */
  opened(): void { this.tapAt = this.d().now(); }
  private thumb(): boolean {
    const now = this.d().now();
    if (now - this.tapAt < THUMB_MS) return false;
    this.tapAt = now;
    return true;
  }

  // ---- PUT UP ----

  /** A change, done at once or put up as a card, whichever his settings say. "never" is the caller's to say; the rest is in the thread already. */
  async place(c: ProposalContent, o: PlaceOpts): Promise<Placed> {
    const d = this.d();
    const [line, ...ids] = await idsFrom(o.seed, sizeOf(c) + 1);
    const content = withIds(c, (i) => ids[i]!);
    const said = ruleFor(content, d.power(), o.own);
    if (said.rule === "never") return { state: "never", text: POWER_NEVER[said.by ?? "save"] };
    const base: Ask = {
      kind: o.kind ?? "approval", state: "open", at: d.now(), title: cardFace(content).title, act: keepAct(content),
      ...(o.own ? { own: true as const } : {}), ...(o.tool && o.tool !== "own" ? { tool: o.tool } : {}),
      ...(o.plan ? { plan: o.plan } : {}), ...(o.why ? { why: o.why } : {}),
    };
    if (said.rule === "free") {
      const ran = await d.own(content, () => ruleFor(content, this.d().power(), true).rule === "free").catch(lost);
      const end = await this.ended(base, content, ran);
      await d.append(end.text, { ...end.provenance, ...(ran.ok ? { free: true as const } : {}) }, line!);
      if (!ran.ok) return { state: "failed", id: line!, text: end.text };
      await d.done?.(content, ran, line!, false);
      return { state: "done", id: line!, text: end.text, refs: ran.refs };
    }
    const ask = await this.drawn(base, content);
    await d.append(askWords(ask), { kind: "records", ask }, line!);
    return { state: "open", id: line!, lines: askWords(ask).split("\n") };
  }

  /** A choice of his to make: named options, and always his own words instead. */
  async choose(title: string, options: AskOption[], o: { seed: string; lines?: string[]; clash?: string[]; plan?: Ask["plan"] }): Promise<string> {
    const [id] = await idsFrom(o.seed, 1);
    const ask: Ask = { kind: "choice", state: "open", at: this.d().now(), title, options, ...(o.lines?.length ? { lines: o.lines } : {}), ...(o.clash?.length ? { clash: o.clash } : {}), ...(o.plan ? { plan: o.plan } : {}) };
    await this.d().append(askWords(ask), { kind: "records", ask }, id!);
    return id!;
  }

  /** One thing it has to know, answered in the box. `fill` are his words up to the gap. */
  async question(title: string, fill: string, o: { seed: string }): Promise<string> {
    const [id] = await idsFrom(o.seed, 1);
    const ask: Ask = { kind: "question", state: "open", at: this.d().now(), title, fill };
    await this.d().append(askWords(ask), { kind: "records", ask }, id!);
    return id!;
  }

  // ---- ANSWERED ----

  /** Yes, to the card as it was drawn. */
  async yes(id: string, shown: Ask): Promise<void> {
    if (!this.thumb()) return;
    await this.act(id, shown, shown.act ?? null, shown.tool ?? "own");
  }

  /** One of a choice's options. True when it was a change and is made; false when the words it stands for are the caller's to answer. */
  async pick(id: string, shown: Ask, key: string): Promise<{ say: string } | null> {
    if (!this.thumb()) return null;
    const o = shown.options?.find((x) => x.key === key);
    if (!o) return null;
    if (o.act) { await this.act(id, shown, o.act, "own", key); return null; }
    if (!(await this.stands(id, shown))) return null;
    await this.settle(id, { ...shown, state: "done", at: this.d().now(), answer: { key, at: this.d().now() } }, `${shown.title}\n${o.label}`);
    return { say: o.say ?? o.label };
  }

  /** Answered in his own words. */
  async words(id: string, shown: Ask, words: string): Promise<void> {
    if (!(await this.stands(id, shown))) return;
    await this.settle(id, { ...shown, state: "done", at: this.d().now(), answer: { words, at: this.d().now() } }, `${shown.title}\n${words}`);
  }

  async no(id: string, shown: Ask): Promise<void> {
    if (!this.thumb()) return;
    if (!(await this.stands(id, shown))) return;
    const c = actOf(shown.act);
    const text = c && isAppChange(c) ? leftAlone(c) : c ? `Left it alone: ${subjectOf(c)}` : `${shown.title}\nLeft It`;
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
  async redraw(id: string, shown: Ask): Promise<void> {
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
    if (!this.thumb()) return;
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

  async undo(id: string): Promise<void> {
    const m = (await this.d().list()).find((x) => x.id === id), a = askOf(m);
    if (!m || !a?.undo || a.state !== "done" || this.at.has(id)) return;
    this.at.add(id);
    try {
      const { left } = await this.d().undo(a.undo);
      const c = actOf(a.act);
      const said = left.map((t) => `${t} Changed Since · Undo Left It Alone`);
      const whole = left.length > 0 && !(c?.kind === "save" && c.plan.length > left.length) && !(c?.kind === "delete_tasks" && c.tasks.length > left.length);
      const { undo: _u, rest: _r, ...kept } = a;
      await this.d().revise(id, (whole ? said : [a.back ?? "Undone", ...said]).join("\n"), { kind: "records", ...(m.data.provenance?.refs ? { refs: m.data.provenance.refs } : {}), ask: { ...kept, state: whole ? "done" : "undone", at: this.d().now() } });
      if (!whole && c) await this.d().undone?.(c, a, id);
    } finally { this.at.delete(id); }
  }

  // ---- A PLAN ----

  /** Several jobs from one ask, in order. The record of the plan is written first, then a record for each job, and then they are done. */
  async plan(p: Plan, text: string, jobs: PlanJob[], seed: string, refs?: Refs): Promise<string> {
    const d = this.d();
    const [id, ...lines] = await idsFrom(`${seed}:plan`, jobs.length + 1);
    await d.append(text, { kind: "records", plan: p, ...(refs?.length ? { refs } : {}) }, id!);
    for (const [n, j] of jobs.entries()) {
      const made = await idsFrom(`${seed}:${n}`, sizeOf(j.content));
      const content = withIds(j.content, (i) => made[i]!);
      const ask: Ask = { kind: "approval", state: "queued", at: d.now(), title: cardFace(content).title, act: keepAct(content), ...(j.own ? { own: true as const } : {}), ...(j.tool && j.tool !== "own" ? { tool: j.tool } : {}), plan: { id: id!, n, ...(j.after === undefined ? {} : { after: j.after }) } };
      await d.append(askWords(ask), { kind: "records", ask }, lines[n]!);
    }
    await this.advance(id!);
    return id!;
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
        if (said.rule === "never") { await this.settle(j.id, { ...j.ask, state: "failed", at: this.d().now(), error: POWER_NEVER[said.by ?? "save"] }, POWER_NEVER[said.by ?? "save"]); continue; }
        if (said.rule === "free") { await this.free(j.id, j.ask, c); continue; }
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
      if (!wasCutOff(a, now) || this.at.has(m.id)) continue;
      const c = actOf(a.act);
      const once = c?.kind === "log_set" || c?.kind === "amend_set" || (c?.kind === "move_event" && c.scope === "all");
      if (c && a.own && !once && ruleFor(c, this.d().power(), true).rule === "free") await this.free(m.id, a, c);
      else await this.redraw(m.id, a);
    }
    for (const m of msgs) if (m.data.provenance?.plan && jobsOf(msgs, m.id).some((j) => j.ask.state === "queued")) await this.advance(m.id);
  }

  // ---- BEHIND ALL OF IT ----

  private async drawn(a: Ask, c: ProposalContent): Promise<Ask> {
    const [title, ...lines] = cardLines(c, new Date(this.d().now()));
    const { clash: _was, ...rest } = a;
    const clash = c.kind === "move_event" || c.kind === "save" ? clashesOf(c, await this.d().events().catch(() => []), this.d().home()) : [];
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
      await this.d().revise(id, askWords(going), { kind: "records", ask: going });
      const ran = await this.d().approve(`${id}:${drawnAt}${key ? ":" + key : ""}`, tool, c, drawnAt).catch(lost);
      const end = await this.ended(going, c, ran);
      await this.d().revise(id, end.text, end.provenance);
      if (ran.ok) await this.d().done?.(c, ran, id, true);
    } finally { this.at.delete(id); }
    if (shown.plan) await this.advance(shown.plan.id);
  }

  /** One of his own free changes that has a line already: a plan's job, a second try. */
  private async free(id: string, a: Ask, c: ProposalContent): Promise<void> {
    if (this.at.has(id)) return;
    this.at.add(id);
    try {
      const going: Ask = { ...bare(a), state: "running", at: this.d().now() };
      await this.d().revise(id, askWords(going), { kind: "records", ask: going });
      const ran = await this.d().own(c, () => ruleFor(c, this.d().power(), true).rule === "free").catch(lost);
      const end = await this.ended(going, c, ran);
      await this.d().revise(id, end.text, { ...end.provenance, ...(ran.ok ? { free: true as const } : {}) });
      if (ran.ok) await this.d().done?.(c, ran, id, false);
    } finally { this.at.delete(id); }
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
    const clash = c.kind === "move_event" || c.kind === "save" ? clashesOf(c, await this.d().events().catch(() => []), this.d().home()) : [];
    const proof = await this.d().proof(ran.refs).catch(() => undefined);
    const draft = c.kind === "draft_message";
    return {
      text: [ran.receipt, ...clash].join("\n"),
      provenance: {
        // A message nobody has sent is not "Done".
        kind: draft ? "records" : "action", ...(ran.refs.length ? { refs: ran.refs } : {}), ...(proof && !draft ? { proof } : {}),
        ask: { ...kept, state: "done", at: now, ...(ran.kept ? { undo: JSON.stringify(ran.kept) } : {}), ...(ran.back ? { back: ran.back } : {}), ...(ran.rest ? { rest: keepAct(ran.rest) } : {}) },
      },
    };
  }

  private async settle(id: string, ask: Ask, text: string): Promise<void> { await this.d().revise(id, text, { kind: "records", ask }); }
}

const lost = (): Executed => ({ ok: false, message: "Couldn't Save · Check Your Connection" });
/** The record without what belongs to a card that is up, or to a try that is over. */
function bare(a: Ask): Ask {
  const { yes: _y, clash: _c, error: _e, look: _l, options: _o, ...rest } = a;
  return rest;
}
/** How many records of its own a change makes. */
const sizeOf = (c: ProposalContent): number => (c.kind === "save" ? c.plan.length : 1);
