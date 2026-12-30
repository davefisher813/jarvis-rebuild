import { STYLE_SCOPE_RULE } from "./voice";
import type { SeeKey } from "./aiGate";
// Assembles the user's current context into a compact block the AI can reason
// over. Pure and synchronous: callers fetch the data, this shapes it. Keeping it
// pure means it is fully testable and has no I/O of its own.

/** The em-dash code point, built numerically: the no-em-dash law bans the
 *  character itself in source (see ai/brainMemory.ts for the precedent). */
const EM_DASH = String.fromCharCode(0x2014);

export interface AIContextInput {
  /** The kinds he has closed to the AI on What It Sees. Said in the prompt, so a missing list is never read as an empty one. */
  closed?: SeeKey[];
  name?: string;
  template?: string;
  people?: string[];
  // Person pass (2026-08-03): structured people so the writing guardrail
  // stops guessing who is close. label = who they are to the user;
  // register = how JARVIS writes to them (casual | professional | unset).
  peopleDetail?: { name: string; label?: string; register?: string; flagged?: boolean }[];
  categories?: { name: string }[];
  // TRACE-03 (2026-09-07, Dave: "there is no trace of events or steps (for
  // tasks) anywhere in the app"). A task shaped as three fields is a task
  // with no checklist, so ask JARVIS about a task, or to plan the day, or to
  // break something down, and the model did not know five items were already
  // written on it and three of them done. The ROLLUP travels, never the item
  // text: this path discriminates carefully about what leaves the device and
  // the items are free text about his life, and five item texts per task
  // would flood a prompt that already carries every open task. "3 of 5" is
  // the fact; the words stay home.
  tasks?: { text: string; done: boolean; category?: string; steps?: { done: number; total: number } }[];
  // EVENTS ARE FIRST-CLASS (Dave, on the list since 2026-09-07; built
  // 2026-09-09). This carried a title and a start and nothing else, for TODAY
  // only, so the one thing JARVIS could say about the calendar was what was on
  // it in the next few hours. It could not answer "what is coming this week",
  // could not know a thing was two towns away, and could not know an event had
  // work hanging off it, because until this week an event could not own any.
  // Three optional fields, all absent unless the event carries them, so a
  // today-only caller renders byte for byte what it always did.
  events?: { title: string; start: string; date?: string; location?: string; open?: number }[];
  voice?: string;
  values?: string;
  philosophy?: string;
  // Session 5, the Brain as the single context layer. All optional; every AI
  // feature gets the same full picture through this one assembler.
  routine?: { workStartMin: number; workEndMin: number };
  // The full routine as text (2026-08-09): wake/sleep, meals, gym, hobbies,
  // family time, locations, hard vs flexible. When present it REPLACES the
  // thin "Works 9 AM to 5 PM" line, because that one sentence was everything
  // the AI knew about the user's actual day, and it showed in the plans.
  routineDetail?: string;
  goals?: { name: string; status?: string }[];
  projects?: string[];
  habits?: string; // the app-writable Brain doc (topic "habits")
  completionSamples?: { h: number; t: number }[]; // Time Sense: hour + epoch ms
  money?: { name: string; balance: number }[];
  // The full money picture (2026-08-10, Dave's call: "feed the brain"). The
  // AI used to see a bill as just its task name ("Rent"): no amount, no due
  // date, and nothing about payday or what is actually spendable. bills and
  // cashFlow carry what the Money tab itself derives, so every AI feature
  // can reason about real cash flow instead of a word.
  bills?: { name: string; amount: number; due?: string | null; autopay?: boolean }[];
  cashFlow?: { paycheck: number; nextPayday: string; billsOut: number; setAside: number; left: number; short: boolean } | null;
  // Brain Layer 2 (item 04): active strands, one line each, already capped at
  // the genome cap. The bridge until relevance scoping ships: every feature
  // that reads the assembled context gets what JARVIS knows, unscoped.
  strands?: string[];
  // UP-MIND-23 (2026-09-05): RELEVANCE SCOPING, the thing the comment above
  // has been promising. One hop from the thing in hand (brain/related.ts):
  // the decisions attached to this person or project, the open work naming
  // them, the notes connected to them. Present only when the gather had an
  // anchor, and when it is present it REPLACES the unscoped strand list
  // rather than joining it.
  related?: string[];
  // S4-Q25 (2026-09-04): the one scoped exception to "unscoped" above. Facts
  // filed under the Writing bucket ("never opens with Hi there"), and only
  // those, so the drafting prompt can carry them without also carrying every
  // other thing JARVIS knows about the person, most of which is irrelevant to
  // writing a message and some of which (money, routine) has no business in
  // one.
  writingFacts?: string[];
  // C-57 (Astra, 2026-09-12): the same facts with their channel, so the
  // voice prompt for an email draft carries email and general facts and
  // the one for a text carries text and general. Absent channel is general.
  writingFactsByChannel?: { text: string; channel: "email" | "text" | "general" }[];
  // Settled decisions, read back (Brain handoff item 5). One line each,
  // newest first, the reason included because the reason is the record's
  // whole purpose. This is what stops JARVIS re-opening a question the user
  // already answered, and lets it say what has changed since.
  decisions?: string[];
  // Brain Manual v1 (2026-09-27): filed-memory lines from the memory
  // assembler (memoryAssemble.ts -> toContextInput). The caller fetches the
  // brain_memory rows, assembles, and fills these; this module stays pure.
  // `decisions` above already existed and is reused. facts ride the full
  // pack; voiceSamples ride the draft (voice) pack only, never chat.
  facts?: string[];
  voiceSamples?: string[];
  // A compressed line per sealed month (handoff item 8). Numbers and counts
  // from the seal, never a score and never the user's own words.
  months?: string[];
  // THE DAILY PULSE (handoff item 11). One line per health metric the user
  // logs, in that metric's own units, from brain/pulse.ts. Never a composite
  // score and never a verdict: the health doctrine forbids both, and this is
  // the surface most tempted to invent one.
  pulse?: string[];
  // UP-ATH-19 (2026-09-06). What the gym already knows, in the same shape as
  // the pulse beside it: next planned day and its estimate, last session,
  // days trained this week, in-season and the next game. Facts only, from
  // gym/trainingContext.ts, which is where the refusals live.
  training?: string[];
}

export interface AIContext {
  closed?: SeeKey[];
  name: string;
  template: string;
  people: string[];
  peopleDetail?: { name: string; label?: string; register?: string; flagged?: boolean }[];
  categories: string[];
  openTasks: string[];
  events: { title: string; start: string; date?: string; location?: string; open?: number }[];
  voice: string;
  values: string;
  philosophy: string;
  routineLine: string;
  goals: string[];
  projects: string[];
  habits: string;
  patternLine: string;
  moneyLine: string;
  // Optional so hand-built contexts (tests, older callers) keep compiling;
  // the assembler always fills them, empty string when there is nothing.
  billsLine?: string;
  cashLine?: string;
  strands?: string[];
  // UP-MIND-23: see AIContextInput.related.
  related?: string[];
  // S4-Q25: see AIContextInput.writingFacts.
  writingFacts?: string[];
  // C-57: see AIContextInput.writingFactsByChannel.
  writingFactsByChannel?: { text: string; channel: "email" | "text" | "general" }[];
  // Settled decisions, read back (Brain handoff item 5). One line each,
  // newest first, the reason included because the reason is the record's
  // whole purpose. This is what stops JARVIS re-opening a question the user
  // already answered, and lets it say what has changed since.
  decisions?: string[];
  // Brain Manual v1 (2026-09-27): filed facts + voice samples, shaped from
  // the memory assembler's sections. Optional like the rest, so hand-built
  // contexts (tests, older callers) keep compiling byte-identical.
  facts?: string[];
  voiceSamples?: string[];
  // A compressed line per sealed month (handoff item 8). Numbers and counts
  // from the seal, never a score and never the user's own words.
  months?: string[];
  // THE DAILY PULSE (handoff item 11). One line per health metric the user
  // logs, in that metric's own units, from brain/pulse.ts. Never a composite
  // score and never a verdict: the health doctrine forbids both, and this is
  // the surface most tempted to invent one.
  pulse?: string[];
  // UP-ATH-19 (2026-09-06). What the gym already knows, in the same shape as
  // the pulse beside it: next planned day and its estimate, last session,
  // days trained this week, in-season and the next game. Facts only, from
  // gym/trainingContext.ts, which is where the refusals live.
  training?: string[];
}

function minTo12h(min: number): string {
  let h = Math.floor(min / 60);
  const ap = h < 12 ? "AM" : "PM";
  h = h % 12 || 12;
  const m = min % 60;
  return m === 0 ? `${h} ${ap}` : `${h}:${String(m).padStart(2, "0")} ${ap}`;
}

// Peak completion window from Time Sense samples, last 30 days: the 3-hour
// band holding the most completions, spoken only with real evidence (>= 10
// samples). Silence beats a guess.
function patternLineFrom(samples: { h: number; t: number }[] | undefined): string {
  if (!samples) return "";
  const cutoff = Date.now() - 30 * 86400000;
  const recent = samples.filter((s) => s.t >= cutoff);
  if (recent.length < 10) return "";
  let best = 0;
  let bestCount = -1;
  for (let start = 0; start <= 21; start++) {
    const count = recent.filter((s) => s.h >= start && s.h < start + 3).length;
    if (count > bestCount) { bestCount = count; best = start; }
  }
  return `Most tasks get done between ${minTo12h(best * 60)} and ${minTo12h((best + 3) * 60)}`;
}

export function assembleContext(input: AIContextInput): AIContext {
  const r = input.routine;
  return {
    name: input.name?.trim() || "there",
    template: input.template || "personal",
    people: input.people ?? [],
    peopleDetail: input.peopleDetail,
    ...(input.closed?.length ? { closed: input.closed } : {}),
    categories: (input.categories ?? []).map((c) => c.name),
    // TRACE-03: the checklist rides the task's own line, in the same
    // parenthetical shape the goals line already uses, and only when there is
    // one. A task with no checklist reads exactly as it did before, which is
    // what keeps every existing prompt byte-identical.
    openTasks: (input.tasks ?? []).filter((t) => !t.done).map((t) => (
      t.steps && t.steps.total > 0 ? `${t.text} (checklist ${t.steps.done} of ${t.steps.total} done)` : t.text
    )),
    events: (input.events ?? []).map((e) => ({
      title: e.title,
      start: e.start,
      ...(e.date ? { date: e.date } : {}),
      ...(e.location ? { location: e.location } : {}),
      ...(e.open ? { open: e.open } : {}),
    })),
    voice: input.voice?.trim() ?? "",
    values: input.values?.trim() ?? "",
    philosophy: input.philosophy?.trim() ?? "",
    routineLine: input.routineDetail?.trim() || (r ? `Works ${minTo12h(r.workStartMin)} to ${minTo12h(r.workEndMin)}` : ""),
    goals: (input.goals ?? []).map((g) => (g.status ? `${g.name} (${g.status})` : g.name)),
    projects: input.projects ?? [],
    habits: input.habits?.trim() ?? "",
    patternLine: patternLineFrom(input.completionSamples),
    moneyLine: (input.money ?? []).map((a) => `${a.name} ${a.balance < 0 ? "-" : ""}$${Math.abs(a.balance).toFixed(0)}`).join(", "),
    billsLine: (input.bills ?? [])
      .map((b) => `${b.name} $${b.amount}${b.due ? ` due ${isoToMonthDay(b.due)}` : ""}${b.autopay ? ", autopay" : ""}`)
      .join("; "),
    strands: (input.strands ?? []).map((s) => s.trim()).filter(Boolean),
    related: (input.related ?? []).map((s) => s.trim()).filter(Boolean),
    writingFacts: (input.writingFacts ?? []).map((s) => s.trim()).filter(Boolean),
    ...(input.writingFactsByChannel ? { writingFactsByChannel: input.writingFactsByChannel.map((f) => ({ text: f.text.trim(), channel: f.channel })).filter((f) => f.text) } : {}),
    decisions: (input.decisions ?? []).map((d) => d.trim()).filter(Boolean),
    // Brain Manual v1 (2026-09-27): filed-memory lines from the assembler.
    // facts ride the full pack; voiceSamples ride the draft (voice) pack
    // only - the assembler only fills them when isDraft, so chat never
    // carries them.
    facts: (input.facts ?? []).map((s) => s.trim()).filter(Boolean),
    voiceSamples: (input.voiceSamples ?? []).map((s) => s.trim()).filter(Boolean),
    months: (input.months ?? []).map((m) => m.trim()).filter(Boolean),
    pulse: (input.pulse ?? []).map((x) => x.trim()).filter(Boolean),
    training: (input.training ?? []).map((x) => x.trim()).filter(Boolean),
    cashLine: input.cashFlow
      ? `Next paycheck $${input.cashFlow.paycheck} on ${isoToMonthDay(input.cashFlow.nextPayday)}; bills before then $${input.cashFlow.billsOut}; set aside $${input.cashFlow.setAside}; left to spend $${input.cashFlow.left}${input.cashFlow.short ? " (bills exceed the paycheck)" : ""}`
      : "",
  };
}

// "2026-08-15" -> "Aug 15". Local (money/bills has one too) so this module
// stays dependency-free.
const MONTHS_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function isoToMonthDay(iso: string): string {
  const p = iso.split("-");
  const m = MONTHS_ABBR[Number(p[1]) - 1];
  return m ? `${m} ${Number(p[2])}` : iso;
}


// "19:30" -> "7:30 PM". Local so this module stays dependency-free.
function to12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(":");
  let h = Number(hRaw);
  const ap = h < 12 ? "AM" : "PM";
  h = h % 12 || 12;
  return `${h}:${(mRaw ?? "00").padStart(2, "0")} ${ap}`;
}

// "Mike Torres (brother-in-law; write casual)". flagged renders as "handle
// with care" so every drafting feature inherits the precedence without knowing
// the schema. "friend" renders as a sentence because "write friend" is not
// English. Shared by every renderer below so the guardrail wording cannot
// drift between one prompt and another.
function renderPeople(people: NonNullable<AIContext["peopleDetail"]>): string[] {
  return people.map((p) => {
    const notes: string[] = [];
    if (p.label) notes.push(p.label.toLowerCase());
    if (p.flagged) notes.push("handle with care: always professional");
    else if (p.register === "friend") notes.push("write like a close friend");
    else if (p.register) notes.push(`write ${p.register}`);
    return notes.length ? `${p.name} (${notes.join("; ")})` : p.name;
  });
}

const CLOSED_SAID: Record<SeeKey, string> = { tasks: "tasks and reminders", schedule: "schedule", notes: "notes", email: "email", money: "money", health: "health" };
/** What he has turned off on What It Sees. Without it, a list that was withheld reads to the model as a list that is empty. */
function closedLine(closed: readonly SeeKey[]): string {
  return `Not shared with you, by the user's own setting (What It Sees): their ${closed.map((k) => CLOSED_SAID[k]).join(", ")}. You cannot see these. If asked about one, say it is turned off there; never say there is nothing, and never guess.`;
}

// A compact, deterministic text rendering for the system/context prompt.
export function contextToText(ctx: AIContext): string {
  const lines: string[] = [];
  lines.push(`User: ${ctx.name} (${ctx.template} template)`);
  if (ctx.closed?.length) lines.push(closedLine(ctx.closed));
  if (ctx.peopleDetail?.length) {
    lines.push(`Key people: ${renderPeople(ctx.peopleDetail).join(", ")}`);
  } else if (ctx.people?.length) lines.push(`Key people: ${ctx.people.join(", ")}`);
  if (ctx.categories?.length) lines.push(`Life areas: ${ctx.categories.join(", ")}`);
  if (ctx.openTasks?.length) lines.push(`Open tasks: ${ctx.openTasks.join("; ")}`);
  if (ctx.events?.length) {
    // One line for today, a second for what is coming, so the model cannot
    // read Thursday's game as happening this afternoon. An event says where it
    // is when it knows, and how much is still open against it when anything is
    // filed to it: both are facts it now carries, and both are the difference
    // between naming the calendar and reasoning about it.
    const render = (e: { title: string; start: string; date?: string; location?: string; open?: number }, withDay: boolean) =>
      [withDay && e.date ? `${e.date} ${to12h(e.start)}` : to12h(e.start), e.title,
        e.location ? `at ${e.location}` : null,
        e.open ? `${e.open} open` : null].filter(Boolean).join(" ");
    // The date IS the signal: today's events are passed without one (which is
    // every caller that existed before this, so they render byte for byte what
    // they always did), and anything further out carries the day it lands on.
    const todays = ctx.events.filter((e) => !e.date);
    const ahead = ctx.events.filter((e) => !!e.date);
    if (todays.length) lines.push(`Today's schedule: ${todays.map((e) => render(e, false)).join("; ")}`);
    if (ahead.length) lines.push(`Coming up: ${ahead.map((e) => render(e, true)).join("; ")}`);
  }
  // Every field below is optional at runtime: contexts are also hand-built in
  // tests and older callers, and a missing key must never crash a prompt.
  if (ctx.routineLine) lines.push(`Routine: ${ctx.routineLine}`);
  if (ctx.goals?.length) lines.push(`Goals: ${ctx.goals.join("; ")}`);
  if (ctx.projects?.length) lines.push(`Projects: ${ctx.projects.join(", ")}`);
  if (ctx.patternLine) lines.push(`Patterns: ${ctx.patternLine}`);
  // UP-MIND-23 (2026-09-05): when the gather had an anchor, what is LINKED
  // to it replaces the flat list of everything JARVIS knows. A scoped block
  // that also carried the unscoped one would be the unscoped one.
  if (ctx.related?.length) lines.push(`Linked to what you are working on right now: ${ctx.related.join("; ")}`);
  else if (ctx.strands?.length) lines.push(`Known about the user (watched or confirmed by them): ${ctx.strands.join("; ")}`);
  if (ctx.decisions?.length) lines.push(`Already decided (do not re-open unless asked): ${ctx.decisions.join("; ")}`);
  // Brain Manual v1 (2026-09-27): facts the user filed themselves. The
  // assembler's "+N more facts filed" line keeps this honest when the
  // budget cut the list short.
  if (ctx.facts?.length) lines.push(`Filed facts (what they have asked HAiGEN to remember): ${ctx.facts.join("; ")}`);
  if (ctx.months?.length) lines.push(`Recent months: ${ctx.months.join(" | ")}`);
  if (ctx.pulse?.length) lines.push(`How they have been (their own logs, facts not judgments): ${ctx.pulse.join("; ")}`);
  // UP-ATH-19 (2026-09-06): beside the pulse and phrased the same way,
  // because it is the same kind of thing: what the person did and what they
  // have planned, with no reading of it attached.
  if (ctx.training?.length) lines.push(`Training (from their own log, facts not advice): ${ctx.training.join("; ")}`);
  if (ctx.habits) lines.push(`Known habits: ${ctx.habits}`);
  if (ctx.moneyLine) lines.push(`Money: ${ctx.moneyLine}`);
  if (ctx.billsLine) lines.push(`Bills: ${ctx.billsLine}`);
  if (ctx.cashLine) lines.push(`Cash flow: ${ctx.cashLine}`);
  if (ctx.philosophy) lines.push(`Philosophy: ${ctx.philosophy}`);
  if (ctx.values) lines.push(`Values: ${ctx.values}`);
  // The style notes and the limit on using them are emitted together, always.
  // Costs nothing when the user has no writing notes.
  if (ctx.voice) {
    lines.push(`Writing voice: ${ctx.voice}`);
    lines.push(STYLE_SCOPE_RULE);
  }
  return lines.join("\n");
}

// Two narrower renderings of the SAME assembled context (Brain Personalization
// Phase 3). Not a second assembler: `useAIContext()` stays the one place data
// is gathered, exactly as before. These pick which of its fields a given kind
// of prompt actually needs, which is the pattern suggestionsSystemPrompt and
// captureSystemPrompt already follow.
//
// Why not just use contextToText everywhere: it carries every open task, the
// day's schedule, and account balances. Sending all of that to draft a two
// sentence forwarding note costs tokens on an AI proxy that still has no per
// user rate limit, and none of it makes the note better.

// For prompts that write something the USER will send. Who they are, who they
// are writing to, how they write, and the hard limit on when that style
// applies. The people list is the load-bearing part: without it the model
// cannot tell a close friend from someone marked handle with care, and
// STYLE_SCOPE_RULE has nothing to key on.
// `styleRule: false` is for the one caller that already emits STYLE_SCOPE_RULE
// itself, unconditionally: buildPlanPrompt in the email deck. Sending it twice
// costs about 250 tokens on the app's highest-frequency AI call and says
// nothing new. That caller keeps its own copy rather than inheriting this
// one, because its copy is unconditional and this one only appears when the
// user has written style notes: dropping it there would quietly remove a
// guardrail from every draft by anyone who has not filled that doc in.
// C-57: `channel` narrows the writing facts to the channel being written
// plus general; with none given every writing fact rides, as before.
export function voiceToText(ctx: AIContext, { styleRule = true, channel }: { styleRule?: boolean; channel?: "email" | "text" | "general" } = {}): string {
  const lines: string[] = [];
  lines.push(`User: ${ctx.name}`);
  if (ctx.peopleDetail?.length) {
    lines.push(`Key people: ${renderPeople(ctx.peopleDetail).join(", ")}`);
  } else if (ctx.people?.length) lines.push(`Key people: ${ctx.people.join(", ")}`);
  // S4-Q25 (2026-09-04): "never opens with Hi there" is exactly the kind of
  // fact this prompt exists to use, and until now it never reached here.
  // Scoped to the Writing bucket only: this prompt writes words in the
  // user's voice, not their whole life, so nothing else JARVIS knows rides
  // along with it.
  const writing = channel && ctx.writingFactsByChannel
    ? ctx.writingFactsByChannel.filter((f) => f.channel === channel || f.channel === "general").map((f) => f.text)
    : ctx.writingFacts ?? [];
  if (writing.length) lines.push(`Known about how they write (watched or confirmed by them): ${writing.join("; ")}`);
  // UP-MIND-23 (2026-09-05): what is linked to the person being written to.
  // "Already decided: going with Ridgeline" is the difference between a
  // draft that reads informed and one that re-opens a settled question.
  if (ctx.related?.length) lines.push(`Linked to this person or this work: ${ctx.related.join("; ")}`);
  if (ctx.voice) {
    lines.push(`Writing voice: ${ctx.voice}`);
    if (styleRule) lines.push(STYLE_SCOPE_RULE);
  }
  // Brain Manual v1 (2026-09-27): their own writing samples, drafts only.
  // The assembler only fills these when isDraft, so chat never carries them.
  if (ctx.voiceSamples?.length) lines.push(`Voice samples (their own words ${EM_DASH} match this rhythm and diction): ${ctx.voiceSamples.join(" | ")}`);
  return lines.join("\n");
}

// For prompts that decide what this person should DO. What they are working
// toward and what is already known about how they work. Deliberately excludes
// the open task list: a feature that picks a first step is looking at one
// specific task already, and the other fifty are noise. Bills and cash flow
// ARE included (2026-08-10): "pay the electric before Friday" is exactly a
// what-should-I-do decision, and a due date with an amount changes it.
export function identityToText(ctx: AIContext): string {
  const lines: string[] = [];
  lines.push(`User: ${ctx.name} (${ctx.template} template)`);
  if (ctx.goals?.length) lines.push(`Goals: ${ctx.goals.join("; ")}`);
  if (ctx.projects?.length) lines.push(`Projects: ${ctx.projects.join(", ")}`);
  if (ctx.routineLine) lines.push(`Routine: ${ctx.routineLine}`);
  if (ctx.patternLine) lines.push(`Patterns: ${ctx.patternLine}`);
  // UP-MIND-23 (2026-09-05): when the gather had an anchor, what is LINKED
  // to it replaces the flat list of everything JARVIS knows. A scoped block
  // that also carried the unscoped one would be the unscoped one.
  if (ctx.related?.length) lines.push(`Linked to what you are working on right now: ${ctx.related.join("; ")}`);
  else if (ctx.strands?.length) lines.push(`Known about the user (watched or confirmed by them): ${ctx.strands.join("; ")}`);
  if (ctx.decisions?.length) lines.push(`Already decided (do not re-open unless asked): ${ctx.decisions.join("; ")}`);
  if (ctx.months?.length) lines.push(`Recent months: ${ctx.months.join(" | ")}`);
  if (ctx.pulse?.length) lines.push(`How they have been (their own logs, facts not judgments): ${ctx.pulse.join("; ")}`);
  // UP-ATH-19 (2026-09-06): beside the pulse and phrased the same way,
  // because it is the same kind of thing: what the person did and what they
  // have planned, with no reading of it attached.
  if (ctx.training?.length) lines.push(`Training (from their own log, facts not advice): ${ctx.training.join("; ")}`);
  if (ctx.habits) lines.push(`Known habits: ${ctx.habits}`);
  if (ctx.billsLine) lines.push(`Bills: ${ctx.billsLine}`);
  if (ctx.cashLine) lines.push(`Cash flow: ${ctx.cashLine}`);
  if (ctx.philosophy) lines.push(`Philosophy: ${ctx.philosophy}`);
  if (ctx.values) lines.push(`Values: ${ctx.values}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// THE PACKS (section 6, Astra pass 2026-09-12)
//
// The three renderings above are the app's context PACKS, and now they are
// called that: one name per prompt shape, so a caller picks a pack rather than
// guessing which "toText" is the right one. The old names stay exported and
// are what the existing callers still use; these are the same functions, not
// copies, so there is no second rendering to keep in step.
export const fullPack = contextToText;
export const identityPack = identityToText;

/** The writing pack. `channel` names where the words are going, because the
 *  same voice writes an email and a text differently and a prompt that does
 *  not say which is asking the model to guess. Omitted renders exactly what
 *  voiceToText always did. */
export function voicePack(ctx: AIContext, opts: { channel?: string; styleRule?: boolean } = {}): string {
  const { channel, ...rest } = opts;
  const base = voiceToText(ctx, rest);
  return channel ? `${base}\nWriting for: ${channel}` : base;
}

/** What Your Move and the gap offer need, and nothing else.
 *
 *  This is the pack for the one question "what should I do right now", so it
 *  carries the things that answer it: what is due or late with what it feeds,
 *  how much open time there actually is, when this person works best, how long
 *  their categories really take, and what they have pushed so often that
 *  offering it again without saying so would be dishonest. It deliberately
 *  leaves out the money lines, the months, the pulse and the training: none of
 *  them decides which task comes next, and every one of them is tokens.
 *
 *  The `now` half is passed in rather than read here, because this module is
 *  pure and the clock is not. */
export function movePack(
  ctx: AIContext,
  now: {
    /** Open minutes before the next commitment, from nowContext. */
    openMin?: number | null;
    /** Due and overdue, each already carrying its goal lineage where it has
     *  one ("Call the field · Moves Spring season"). */
    due?: string[];
    /** Area priority, in order, derived from the user's own rule strands. */
    areaPriority?: string[];
    /** "Admin usually takes 25 min", from the learned per-category durations. */
    learnedDurations?: string[];
    /** Tasks pushed three or more times, which is a fact about the task and
     *  not about the person: it is here so a suggestion can say so out loud
     *  rather than offering the same thing a fourth time in silence. */
    pushedOften?: string[];
  } = {},
): string {
  const lines: string[] = [];
  lines.push(`User: ${ctx.name}`);
  if (now.due?.length) lines.push(`Due or late: ${now.due.join("; ")}`);
  else if (ctx.openTasks?.length) lines.push(`Open tasks: ${ctx.openTasks.join("; ")}`);
  if (typeof now.openMin === "number") lines.push(`Open time right now: ${now.openMin} minutes`);
  if (ctx.events?.length) {
    const todays = ctx.events.filter((e) => !e.date);
    if (todays.length) lines.push(`Today's schedule: ${todays.map((e) => `${to12h(e.start)} ${e.title}`).join("; ")}`);
  }
  if (now.areaPriority?.length) lines.push(`Area priority (their own rules): ${now.areaPriority.join(" > ")}`);
  if (ctx.patternLine) lines.push(`Patterns: ${ctx.patternLine}`);
  if (now.learnedDurations?.length) lines.push(`How long things actually take: ${now.learnedDurations.join("; ")}`);
  if (now.pushedOften?.length) lines.push(`Pushed three or more times: ${now.pushedOften.join("; ")}`);
  if (ctx.goals?.length) lines.push(`Goals: ${ctx.goals.join("; ")}`);
  if (ctx.routineLine) lines.push(`Routine: ${ctx.routineLine}`);
  if (ctx.strands?.length) lines.push(`Known about the user (watched or confirmed by them): ${ctx.strands.join("; ")}`);
  return lines.join("\n");
}
