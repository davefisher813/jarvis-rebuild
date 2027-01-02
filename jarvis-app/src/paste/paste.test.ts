// @vitest-environment jsdom
// Smart Paste laws (addendum item 1): deterministic BEFORE any AI call,
// instant reversible saves with paste provenance, honest note fallback,
// resolved dates, Title Case on created titles with copied text never
// rewritten, unambiguous multi-entity split, and the exact-text 7-day dedupe.

import { describe, it, expect, beforeEach } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { titleCase, resolveDay, resolveTime, classifyLine, parsePaste } from "./deterministic";
import { pasteSeenAge, markPasteSeen, readRecentCaptures } from "./captureLog";
import { smartPasteSave, undoSaved, refileSaved, type PasteDeps } from "./smartPaste";
import { TasksService } from "../tasks/TasksService";
import { ScheduleService } from "../schedule/ScheduleService";
import { NotesService } from "../notes/NotesService";
import type { AIService } from "../ai/AIService";
import type { AIContext } from "../ai/context";
import { LearnedRulesService } from "../rules/LearnedRulesService";
import { aliasTrigger } from "../rules/triggers";
import { LedgerService } from "../money/ledger/LedgerService";
import { applyCapture } from "../ai/capture";
import { clearRejections, recentRejections } from "../money/ledger/guard";

const TODAY = "2026-08-15"; // a Saturday
const U = "user1";

function rig(aiCalls: { n: number }, available = true): PasteDeps {
  const store = new Store(new InMemoryAdapter());
  const fakeAI = {
    available,
    complete: async () => { aiCalls.n++; return "not json"; },
  } as unknown as AIService;
  return {
    ai: fakeAI,
    // Gathering context costs reads; the confident path must never do it.
    gather: async () => { throw new Error("no context in tests"); },
    tasks: new TasksService(store, U),
    schedule: new ScheduleService(store, U),
    notes: new NotesService(store, U),
    ledger: new LedgerService(store, U),
    categories: [],
    today: TODAY,
  } as unknown as PasteDeps;
}

beforeEach(() => localStorage.clear());

describe("deterministic parsing", () => {
  it("Title Case follows the convention: small words lowercase, edges capped, existing caps kept", () => {
    // "with" is a small word: lowercase mid-title, per the convention. (The
    // approval preview PNG over-capped it; the convention wins, per the
    // spec-changed-or-app-wrong discipline.)
    expect(titleCase("dinner with marco")).toBe("Dinner with Marco");
    expect(titleCase("add to schedule the thing")).toBe("Add to Schedule the Thing");
    expect(titleCase("flight AA1187 to boston")).toBe("Flight AA1187 to Boston");
    expect(titleCase("apply to")).toBe("Apply To");
  });

  it("resolves relative days against today", () => {
    expect(resolveDay("tomorrow", TODAY)).toBe("2026-08-16");
    expect(resolveDay("thursday", TODAY)).toBe("2026-08-20");
    expect(resolveDay("aug 20", TODAY)).toBe("2026-08-20");
    expect(resolveDay("8/20", TODAY)).toBe("2026-08-20");
    expect(resolveDay("no date here", TODAY)).toBeNull();
  });

  it("resolves times", () => {
    expect(resolveTime("7pm")).toBe("19:00");
    expect(resolveTime("7:30 am")).toBe("07:30");
    expect(resolveTime("noon")).toBe("12:00");
    expect(resolveTime("14:45")).toBe("14:45");
    expect(resolveTime("no time")).toBeNull();
  });

  it("a day plus a time is a confident event with a clean title", () => {
    const e = classifyLine("dinner with marco thursday 7pm", TODAY);
    expect(e).toMatchObject({ kind: "event", date: "2026-08-20", start: "19:00", confident: true });
    expect(e.title).toBe("Dinner with Marco");
  });

  it("an imperative line is a confident task", () => {
    const e = classifyLine("call the plumber back", TODAY);
    expect(e).toMatchObject({ kind: "task", confident: true });
    expect(e.title).toBe("Call the Plumber Back");
  });

  it("long prose is a note and the body is the paste VERBATIM", () => {
    const prose = "The meeting covered three things. First the budget, which is fine. Second the schedule, which is not. https://example.com/notes has the deck.";
    const e = classifyLine(prose, TODAY);
    expect(e.kind).toBe("note");
    expect(e.body).toBe(prose);
    expect(e.confident).toBe(true);
  });

  it("multi-entity split happens only on multiple lines, each read alone", () => {
    const out = parsePaste("call the plumber back\ndinner with marco thursday 7pm", TODAY);
    expect(out.entities.length).toBe(2);
    expect(out.entities[0]!.kind).toBe("task");
    expect(out.entities[1]!.kind).toBe("event");
    expect(out.confident).toBe(true);
  });

  it("a mostly-prose paste collapses to ONE note, not a dozen", () => {
    const text = Array.from({ length: 5 }, (_, i) => `This is sentence group ${i}. It rambles on for a while, well past any task shape. It keeps going to be sure.`).join("\n");
    const out = parsePaste(text, TODAY);
    expect(out.entities.length).toBe(1);
    expect(out.entities[0]!.kind).toBe("note");
    expect(out.entities[0]!.body).toBe(text.trim());
  });
});

// PLUMB-F-05 (2026-09-05). Three regexes were loose enough to read a date out
// of ordinary English, the title cleaner deleted the words they matched even
// when the resolver had refused them, a time with no day was thrown away, and
// the AI fallback was handed the wreckage instead of the line.
describe("PLUMB-F-05: dates are only read where a date was written", () => {
  it("a time with no day keeps the time, as today's event", () => {
    const e = classifyLine("call Marcus 10am", TODAY);
    expect(e).toMatchObject({ kind: "event", date: TODAY, start: "10:00", confident: true });
    expect(e.title).toBe("Call Marcus");
  });

  it("a month abbreviation inside a longer word is not a month", () => {
    // "nov" out of "Nova", "sep" out of "separate", "mar" out of "Mark".
    const deck = classifyLine("review Nova 2 deck", TODAY);
    expect(deck.date).toBeUndefined();
    expect(deck.title).toBe("Review Nova 2 Deck");
    expect(resolveDay("separate 2 accounts", TODAY)).toBeNull();
    expect(resolveDay("mark 5 items done", TODAY)).toBeNull();
  });

  it("a counted number is a count, not a day of the month", () => {
    const e = classifyLine("email Jan 4 times", TODAY);
    expect(e.date).toBeUndefined();
    expect(e.title).toBe("Email Jan 4 Times");
  });

  it("a three-letter weekday needs a time beside it to count as a day", () => {
    expect(resolveDay("I sat with Dave", TODAY)).toBeNull();
    expect(classifyLine("I sat with Dave", TODAY).title).toBe("I Sat with Dave");
    // Next to a clock time it is a day again.
    expect(resolveDay("sat 9am", TODAY, true)).toBe("2026-08-22");
    expect(classifyLine("dinner sat 9am", TODAY)).toMatchObject({ kind: "event", date: "2026-08-22", start: "09:00" });
  });

  it("full month and weekday names still resolve", () => {
    expect(resolveDay("august 20", TODAY)).toBe("2026-08-20");
    expect(resolveDay("sept 20", TODAY)).toBe("2026-09-20");
    expect(resolveDay("wednesday", TODAY)).toBe("2026-08-19");
  });

  it("the title loses only the words the date actually came from", () => {
    // The old cleaner ran its own patterns over the line, so a refused match
    // still cost the title its words.
    expect(classifyLine("separate 2 accounts", TODAY).title).toBe("Separate 2 Accounts");
    expect(classifyLine("dinner with marco on thursday at 7pm", TODAY).title).toBe("Dinner with Marco");
  });

  it("the AI fallback is handed the line as pasted, not the cleaned title", async () => {
    const seen: string[] = [];
    const store = new Store(new InMemoryAdapter());
    const deps = {
      ai: { available: true, complete: async (msgs: { content: string }[]) => { seen.push(msgs[0]!.content); return "not json"; } } as unknown as AIService,
      gather: async () => ({ categories: [] }) as unknown as AIContext,
      tasks: new TasksService(store, U),
      schedule: new ScheduleService(store, U),
      notes: new NotesService(store, U),
      categories: [],
      today: TODAY,
    } as unknown as PasteDeps;
    await smartPasteSave("separate 2 accounts", deps);
    expect(seen).toEqual(["separate 2 accounts"]);
  });
});

describe("law: deterministic runs BEFORE any AI call", () => {
  it("a confident paste makes ZERO AI calls", async () => {
    const calls = { n: 0 };
    const deps = rig(calls);
    const saved = await smartPasteSave("dinner with marco thursday 7pm", deps);
    expect(saved.length).toBe(1);
    expect(calls.n).toBe(0);
  });

  it("an unconfident line falls back to an honest note when the AI cannot help", async () => {
    const calls = { n: 0 };
    const deps = rig(calls);
    // Ambiguous: not imperative, no date, short. gather throws in the rig,
    // so the AI path fails and the fallback must be a NOTE, never a guessed
    // schedule.
    const saved = await smartPasteSave("thing for the thing maybe", deps);
    expect(saved.length).toBe(1);
    expect(saved[0]!.kind).toBe("note");
  });

  it("without AI in the build, the deterministic guess stands as a task", async () => {
    const calls = { n: 0 };
    const deps = rig(calls, false);
    const saved = await smartPasteSave("thing for the thing maybe", deps);
    expect(saved[0]!.kind).toBe("task");
    expect(calls.n).toBe(0);
  });
});

describe("instant save, provenance, undo, refile", () => {
  it("a saved task carries paste provenance", async () => {
    const deps = rig({ n: 0 });
    const saved = await smartPasteSave("call the plumber back", deps);
    const t = await deps.tasks.task(saved[0]!.id);
    expect(t!.source?.type).toBe("paste");
  });

  it("undo removes the record entirely", async () => {
    const deps = rig({ n: 0 });
    const saved = await smartPasteSave("call the plumber back", deps);
    await undoSaved(saved[0]!, deps);
    expect(await deps.tasks.task(saved[0]!.id)).toBeNull();
  });

  it("refile task -> event recreates with the same facts and provenance", async () => {
    const deps = rig({ n: 0 });
    const saved = await smartPasteSave("call the plumber back", deps);
    const next = await refileSaved(saved[0]!, "event", deps);
    expect(next!.kind).toBe("event");
    expect(await deps.tasks.task(saved[0]!.id)).toBeNull();
    const events = await deps.schedule.listEvents();
    expect(events.length).toBe(1);
    expect(events[0]!.data.source?.type).toBe("paste");
  });

  it("saves land on the Recent Captures strip, capped at 10", async () => {
    const deps = rig({ n: 0 });
    for (let i = 0; i < 12; i++) await smartPasteSave(`call person number ${i}`, deps);
    const recents = readRecentCaptures();
    expect(recents.length).toBe(10);
    expect(recents[0]!.title).toContain("11");
  });
});

describe("exact-text 7-day dedupe", () => {
  it("the same exact text within 7 days is flagged with its age", () => {
    const now = { t: 1_000_000_000_000 };
    const clock = () => now.t;
    markPasteSeen("buy milk", clock);
    now.t += 2 * 86400000;
    expect(pasteSeenAge("buy milk", clock)).toBe(2 * 86400000);
    expect(pasteSeenAge("buy milk!", clock)).toBeNull();
  });

  it("after 7 days the same text is fresh again", () => {
    const now = { t: 1_000_000_000_000 };
    const clock = () => now.t;
    markPasteSeen("buy milk", clock);
    now.t += 8 * 86400000;
    expect(pasteSeenAge("buy milk", clock)).toBeNull();
  });
});

// APPLYING WHAT IT LEARNED (2026-08-24). Two identical corrections of the
// same proper noun make a rule; these are the tests for the decision point
// that rule exists to answer. The refusals matter more than the hits: a rule
// that fires when it should not is worse than no rules at all, because the
// user cannot see it happen and has no reason to look.
describe("learned category rules", () => {
  const CATS = [
    { id: "cat-work", data: { name: "Work", color: "blue", order: 0 } },
    { id: "cat-family", data: { name: "Family", color: "pink", order: 1 } },
  ] as unknown as PasteDeps["categories"];

  // A rules store thin enough that each test states exactly what it answers.
  function fakeRules(answer: { to: string; announced?: boolean } | null, log: string[] = []) {
    const rule = answer ? { id: "r1", data: { kind: "alias", scope: "capture.category", from: "x", to: answer.to, evidence: [], createdAt: "", announced: answer.announced } } : null;
    return {
      log,
      resolve: async (scope: string, from: string) => { log.push(`resolve ${scope} ${from}`); return rule as never; },
      announceIfFirstUse: async () => { log.push("announce"); },
    };
  }

  const withRules = (deps: PasteDeps, rules: unknown, categories = CATS) =>
    ({ ...deps, categories, rules } as unknown as PasteDeps);

  it("categorises a capture from a rule keyed on its proper noun", async () => {
    const calls = { n: 0 };
    const log: string[] = [];
    const deps = withRules(rig(calls, false), fakeRules({ to: "cat-family" }, log));
    const [s] = await smartPasteSave("Elite Squad practice", deps);
    expect(s!.category).toBe("cat-family");
    expect(log).toContain("resolve capture.category Elite Squad");
  });

  // The deal that licenses creating a rule with no confirmation step.
  it("announces the first time a rule changes something", async () => {
    const log: string[] = [];
    const deps = withRules(rig({ n: 0 }, false), fakeRules({ to: "cat-family" }, log));
    await smartPasteSave("Elite Squad practice", deps);
    expect(log).toContain("announce");
  });

  // A rule that agrees with what JARVIS was going to do anyway changed
  // nothing, so it is not a use, so announcing would be noise about a
  // non-event. This toast has exactly one job.
  it("stays quiet when the rule agrees with the category already chosen", async () => {
    const log: string[] = [];
    const base = rig({ n: 0 }, false);
    const [first] = await smartPasteSave("Elite Squad practice", { ...base, categories: CATS } as PasteDeps);
    const deps = withRules(rig({ n: 0 }, false), fakeRules({ to: first!.category ?? "" }, log));
    await smartPasteSave("Elite Squad practice again", deps);
    expect(log).not.toContain("announce");
  });

  // Nothing here guesses. A capture with no name in it has no trigger, so
  // the store is never even asked.
  it("does not consult the store when the text carries no proper noun", async () => {
    const log: string[] = [];
    const deps = withRules(rig({ n: 0 }, false), fakeRules({ to: "cat-family" }, log));
    await smartPasteSave("pick up milk", deps);
    expect(log).toEqual([]);
  });

  it("falls through when no rule matches the trigger", async () => {
    const log: string[] = [];
    const deps = withRules(rig({ n: 0 }, false), fakeRules(null, log));
    const [s] = await smartPasteSave("Elite Squad practice", deps);
    expect(s!.category).not.toBe("cat-family");
    expect(log).not.toContain("announce");
  });

  // A rule pointing at a deleted category would write a dangling id.
  // Ignored rather than repaired: guessing which category replaced it is the
  // exact inference this engine exists to avoid.
  it("ignores a rule pointing at a category that no longer exists", async () => {
    const log: string[] = [];
    const deps = withRules(rig({ n: 0 }, false), fakeRules({ to: "cat-deleted" }, log));
    const [s] = await smartPasteSave("Elite Squad practice", deps);
    expect(s!.category).not.toBe("cat-deleted");
    expect(log).not.toContain("announce");
  });

  // Learning is a bonus on top of a capture, never a condition of it. A
  // store that cannot be read must not cost him the thing he just pasted.
  it("still saves the capture when the rules store throws", async () => {
    const deps = withRules(rig({ n: 0 }, false), {
      resolve: async () => { throw new Error("store down"); },
      announceIfFirstUse: async () => { /* never reached */ },
    });
    const [s] = await smartPasteSave("Elite Squad practice", deps);
    expect(s).toBeTruthy();
  });

  // Every existing caller, and every other test in this file, passes no
  // rules at all. That path must be exactly what it was before.
  it("changes nothing at all when no rules store is passed", async () => {
    const log: string[] = [];
    const plain = { ...rig({ n: 0 }, false), categories: CATS } as PasteDeps;
    const [s] = await smartPasteSave("Elite Squad practice", plain);
    expect(s).toBeTruthy();
    expect(log).toEqual([]);
  });
});

// THE WHOLE LOOP, END TO END (2026-08-24).
//
// Every other test here fakes one half. This one uses the real
// LearnedRulesService for both, because the bug that nearly shipped lived in
// the JOIN: the correction side and the lookup side each worked perfectly
// and derived their triggers from different strings, so nothing ever
// matched. Nothing failed. The engine simply never learned, which is
// indistinguishable from it being switched off.
describe("a correction taught on one capture applies to the next", () => {
  const CATS = [
    { id: "cat-work", data: { name: "Work", color: "blue", order: 0 } },
    { id: "cat-family", data: { name: "Family", color: "pink", order: 1 } },
  ] as unknown as PasteDeps["categories"];

  it("two corrections of the same proper noun categorise the third capture", async () => {
    const store = new Store(new InMemoryAdapter());
    const rules = new LearnedRulesService(store, U);
    const deps = { ...rig({ n: 0 }, false), categories: CATS, rules } as unknown as PasteDeps;

    // Two captures, each corrected to Family the way QuickCapture's onCat
    // does it: trigger from the RAW line, never from the title.
    for (const text of ["Elite Squad practice tuesday", "Elite Squad film session"]) {
      const [s] = await smartPasteSave(text, deps);
      const trigger = aliasTrigger(s!.raw!);
      expect(trigger).toBe("Elite Squad");
      await rules.recordCorrection("alias", "capture.category", trigger!, "cat-family", `"${s!.title}" moved to Family`, Date.now() + (text.includes("film") ? 86_400_000 : 0)); // a day apart: two conversations (M1, rules/saidIn.ts)
    }

    // Two identical corrections is a rule.
    expect(await rules.resolve("capture.category", "Elite Squad")).not.toBeNull();

    // And the third capture lands in Family without being touched.
    const [third] = await smartPasteSave("Elite Squad parent meeting", deps);
    expect(third!.category).toBe("cat-family");
    // SHELL-F-06 (2026-09-05): the receipt's field was the only thing this
    // asserted, and the receipt lit the Family chip while the STORED task had
    // no category at all (applyCapture matched the rule's id against names).
    // The row in Tasks is what he opens next, so it is what this checks.
    const stored = (await deps.tasks.listTasks()).find((t) => t.id === third!.id);
    expect(stored?.data.category).toBe("cat-family");
  });

  it("one correction is not enough, so the next capture is untouched", async () => {
    const store = new Store(new InMemoryAdapter());
    const rules = new LearnedRulesService(store, U);
    const deps = { ...rig({ n: 0 }, false), categories: CATS, rules } as unknown as PasteDeps;
    const [first] = await smartPasteSave("Elite Squad practice tuesday", deps);
    await rules.recordCorrection("alias", "capture.category", aliasTrigger(first!.raw!)!, "cat-family", "once");
    const [second] = await smartPasteSave("Elite Squad film session", deps);
    expect(second!.category).not.toBe("cat-family");
  });

  // A rule never generalizes past its trigger, so a different name is a
  // different question and JARVIS goes back to not knowing.
  it("the rule does not leak onto a different name", async () => {
    const store = new Store(new InMemoryAdapter());
    const rules = new LearnedRulesService(store, U);
    const deps = { ...rig({ n: 0 }, false), categories: CATS, rules } as unknown as PasteDeps;
    for (const text of ["Elite Squad practice tuesday", "Elite Squad film session"]) {
      const [s] = await smartPasteSave(text, deps);
      await rules.recordCorrection("alias", "capture.category", aliasTrigger(s!.raw!)!, "cat-family", "e");
    }
    const [other] = await smartPasteSave("Northline Partners call", deps);
    expect(other!.category).not.toBe("cat-family");
  });
});

// QUICK ADD: THE FACT LANE (Brain build handoff 5.0, built 2026-09-04).
// Dave: manual entry "isn't going away... make it the easiest, quickest, most
// user-friendly it can possibly be, everywhere in the app." The concrete
// failure: the one sentence a person most wants remembered was the one shape
// capture could not hold, so it became a task with a tick box.
import { selfFact } from "./selfFact";
import { StrandsService } from "../brain/strands/StrandsService";
import { decisionLine } from "./decisionLine";
import { personLine, personReceipt } from "./personLine";

function rigWithStrands(aiCalls: { n: number }, available = true): PasteDeps & { strandsSvc: StrandsService } {
  const store = new Store(new InMemoryAdapter());
  const strandsSvc = new StrandsService(store, U);
  const base = {
    ai: { available, complete: async () => { aiCalls.n++; return "not json"; } } as unknown as AIService,
    gather: async () => { throw new Error("no context in tests"); },
    tasks: new TasksService(store, U),
    schedule: new ScheduleService(store, U),
    notes: new NotesService(store, U),
    categories: [],
    today: TODAY,
    strands: strandsSvc,
  } as unknown as PasteDeps;
  return Object.assign(base, { strandsSvc });
}

describe("selfFact: the shapes, and everything it refuses", () => {
  it("reads the stated shapes as facts", () => {
    expect(selfFact("I never work out on Sundays")?.category).toBe("routine");
    expect(selfFact("I don't do mornings")?.category).toBe("energy");
    expect(selfFact("family dinner is non-negotiable")?.category).toBe("people");
    expect(selfFact("I work best in the morning")?.category).toBe("energy");
    expect(selfFact("I hate long meetings")?.category).toBe("work_style");
    expect(selfFact("never schedule anything before 10")).not.toBeNull();
  });

  it("keeps the sentence verbatim: these are the user's own words about themselves", () => {
    expect(selfFact("I never work out on Sundays")?.text).toBe("I never work out on Sundays");
  });

  it("refuses an ordinary to-do, a question, and a paragraph", () => {
    expect(selfFact("call the dentist")).toBeNull();
    expect(selfFact("buy milk")).toBeNull();
    expect(selfFact("what's on today")).toBeNull();
    expect(selfFact("x".repeat(200))).toBeNull();
    expect(selfFact("")).toBeNull();
  });
});

describe("law: a dated appointment is never a fact", () => {
  it("a day plus a time stays an event even in first person", () => {
    // selfFact's own law 2. "I always" would match the shape; the date and
    // time read wins, because a thing with a clock time is an appointment.
    const e = classifyLine("I always meet Marco Thursday 7pm", TODAY);
    expect(e.kind).toBe("event");
  });

  it("a weekday alone does NOT drag a fact onto a due date", () => {
    // The bug this ordering exists to prevent: resolveDay matches "Sundays",
    // and the date branch below would have filed the sentence a person most
    // wants remembered as a task due next Sunday.
    const e = classifyLine("I never work out on Sundays", TODAY);
    expect(e.kind).toBe("fact");
    expect(e.date).toBeUndefined();
  });
});

describe("a fact lands in the Brain, not on a list", () => {
  it("files a told-rank strand and creates no task", async () => {
    const calls = { n: 0 };
    const deps = rigWithStrands(calls);
    const out = await smartPasteSave("I never work out on Sundays", deps);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe("fact");
    // No AI call: a model never gets to decide it heard a belief about someone.
    expect(calls.n).toBe(0);
    const strands = await deps.strandsSvc.list();
    expect(strands).toHaveLength(1);
    expect(strands[0]!.data.text).toBe("I never work out on Sundays");
    expect(strands[0]!.data.source).toBe("told");
    expect(strands[0]!.data.category).toBe("routine");
    expect(await deps.tasks.listTasks()).toHaveLength(0);
  });

  it("lands on the Recent Captures strip like every other capture", async () => {
    const deps = rigWithStrands({ n: 0 });
    await smartPasteSave("I never work out on Sundays", deps);
    expect(readRecentCaptures()[0]?.kind).toBe("fact");
  });

  it("undo removes the strand entirely", async () => {
    const deps = rigWithStrands({ n: 0 });
    const [s] = await smartPasteSave("I don't do mornings", deps);
    await undoSaved(s!, deps);
    expect(await deps.strandsSvc.list()).toHaveLength(0);
  });

  it("refiles a fact to a task, and a task back to a fact", async () => {
    const deps = rigWithStrands({ n: 0 });
    const [fact] = await smartPasteSave("I hate long meetings", deps);
    const asTask = await refileSaved(fact!, "task", deps);
    expect(asTask!.kind).toBe("task");
    expect(await deps.strandsSvc.list()).toHaveLength(0);
    expect(await deps.tasks.listTasks()).toHaveLength(1);
    const backToFact = await refileSaved(asTask!, "fact", deps);
    expect(backToFact!.kind).toBe("fact");
    expect(await deps.tasks.listTasks()).toHaveLength(0);
    expect(await deps.strandsSvc.list()).toHaveLength(1);
  });

  // SHELL-F-02 (2026-09-05): the audit's repro. Refiling a task to Fact
  // with the target bucket full used to delete the task FIRST and then be
  // refused by strands.add, leaving nothing anywhere. The refusal now costs
  // nothing: null back, task still there.
  it("refile to Fact when the Brain is full refuses and keeps the original", async () => {
    const deps = rigWithStrands({ n: 0 });
    const [saved] = await smartPasteSave("call the plumber back", deps);
    expect(saved!.kind).toBe("task");
    // "call the plumber back" matches no fact shape, so it files under values.
    for (let i = 0; i < 12; i++) await deps.strandsSvc.add("fact " + i, "values", TODAY);
    const next = await refileSaved(saved!, "fact", deps);
    expect(next).toBeNull();
    expect(await deps.tasks.listTasks()).toHaveLength(1);
    expect(await deps.tasks.task(saved!.id)).not.toBeNull();
    expect(await deps.strandsSvc.list()).toHaveLength(12);
  });

  it("refile to Fact with no Brain at all refuses and keeps the original", async () => {
    const deps = rig({ n: 0 }, false);
    const [saved] = await smartPasteSave("call the plumber back", deps);
    const next = await refileSaved(saved!, "fact", deps);
    expect(next).toBeNull();
    expect(await deps.tasks.task(saved!.id)).not.toBeNull();
  });

  it("says so when the genome is full instead of pretending nothing was read", async () => {
    const deps = rigWithStrands({ n: 0 });
    // Fill the values category to its cap (12) with told strands.
    for (let i = 0; i < 12; i++) await deps.strandsSvc.add("fact " + i, "values", TODAY);
    let refused: string | null = null;
    const out = await smartPasteSave("I refuse to answer the phone at dinner", {
      ...deps,
      onFactRefused: (t) => { refused = t; },
    });
    expect(out).toHaveLength(0);
    expect(refused).toBe("I refuse to answer the phone at dinner");
  });

  it("with no strand store the lane closes and the capture still lands", async () => {
    // The seam rule the learned-rules store already follows: a missing
    // service means the feature is off, never a lost capture or a crash.
    const calls = { n: 0 };
    const deps = rig(calls, false);
    const out = await smartPasteSave("I never work out on Sundays", deps);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe("task");
  });
});

// UP-CORE-01 (2026-09-05): the front door reads the shapes the rest of the
// app already stores. Every one of these fields has existed on TaskData
// since the day it was written; capture simply never filled them in, so
// "meds 9pm every day" landed as a nine PM event.
describe("capture reads reminders, repeats, bills and people", () => {
  it("a clock time that repeats every day is a reminder, not an event", () => {
    const e = classifyLine("meds 9pm every day", TODAY);
    expect(e.kind).toBe("task");
    expect(e.reminder).toEqual({ time: "21:00" });
    expect(e.title).toBe("Meds");
    expect(e.confident).toBe(true);
  });

  it("remind me says outright which lane it is", () => {
    const e = classifyLine("remind me to take the bins out at 7:30am", TODAY);
    expect(e.reminder).toEqual({ time: "07:30", repeat: { kind: "once" }, startDate: TODAY });
    expect(e.kind).toBe("task");
  });

  it("every weekday is a reminder on the five weekdays", () => {
    expect(classifyLine("stretch 7am every weekday", TODAY).reminder).toEqual({ time: "07:00", days: [1, 2, 3, 4, 5] });
  });

  // A repeat on a NAMED weekday is a commitment, not a habit: the calendar
  // is where it belongs, and the recurrence rides with it.
  it("a named weekday with a time stays a repeating event", () => {
    const e = classifyLine("practice every tuesday at 5pm", TODAY);
    expect(e.kind).toBe("event");
    expect(e.recurrence).toBe("weekly");
    expect(e.start).toBe("17:00");
    expect(e.reminder).toBeUndefined();
  });

  it("a repeat with no clock is a repeating task", () => {
    const e = classifyLine("water the plants every week", TODAY);
    expect(e).toMatchObject({ kind: "task", recurrence: "weekly", confident: true });
    expect(e.title).toBe("Water the Plants");
  });

  it("an amount makes it a bill, and the day of the month is a real date", () => {
    const e = classifyLine("$1,200 rent on the 1st", TODAY);
    expect(e.kind).toBe("task");
    expect(e.bill).toEqual({ amount: 1200 });
    expect(e.date).toBe("2026-09-01");
    // No repeat was written, so none is claimed, however obvious rent is.
    expect(e.recurrence).toBeUndefined();
  });

  it("a bare number is never money", () => {
    expect(classifyLine("call 3 people back", TODAY).bill).toBeUndefined();
  });

  it("offers the contact whose whole name the line wrote, never files one, and never offers a first name alone", () => {
    const people = [
      { id: "p1", name: "Marco Diaz" },
      { id: "p2", name: "Marco Silva" },
      { id: "p3", name: "Nadia Sorensen" },
    ];
    // A first name is not an exact match, so nobody is filed or offered.
    const first = classifyLine("call Nadia about the invoice", TODAY, { people });
    expect(first.personId).toBeUndefined();
    expect(first.personChoices).toBeUndefined();
    const two = classifyLine("text Marco about the invoice", TODAY, { people });
    expect(two.personId).toBeUndefined();
    expect(two.personChoices).toBeUndefined();
    // The whole name is offered (a chip to tap), and still never filed.
    const whole = classifyLine("call Nadia Sorensen about the invoice", TODAY, { people });
    expect(whole.personId).toBeUndefined();
    expect(whole.personChoices).toEqual(["p3"]);
    // Dave, 2026-10-27: Josh Rudd is not Josh (Bucknell).
    const josh = classifyLine("Text Josh Rudd", TODAY, { people: [{ id: "jb", name: "Josh (Bucknell)" }] });
    expect(josh.personId).toBeUndefined();
    expect(josh.personChoices).toBeUndefined();
  });

  it("files into a project the person named, and never into one they did not", () => {
    const projects = [{ id: "pr1", title: "Kitchen remodel" }];
    expect(classifyLine("order tile for Kitchen remodel", TODAY, { projects }).projectId).toBe("pr1");
    expect(classifyLine("order tile", TODAY, { projects }).projectId).toBeUndefined();
  });

  // Phase 0 D11 (2026-10-10): an alias is a name the person calls this
  // contact, matched under the same narrow rules as the name (mentions.ts).
  it("offers a contact through an alias, under the same ambiguity rule", () => {
    const people = [
      { id: "mom", name: "Linda Fisher", aliases: ["Mom"] },
      { id: "art", name: "Arthur Vance", aliases: ["Art"] },
    ];
    const mom = classifyLine("call Mom about thanksgiving", TODAY, { people });
    expect(mom.personChoices).toEqual(["mom"]);
    expect(mom.personId).toBeUndefined();
    // "Art" is an ordinary word; the alias does not get to match where the name would not.
    expect(classifyLine("buy art supplies", TODAY, { people }).personChoices).toBeUndefined();
    // No aliases given: exactly the matching the lane had before.
    expect(classifyLine("call Mom about thanksgiving", TODAY, { people: [{ id: "mom", name: "Linda Fisher" }] }).personChoices).toBeUndefined();
  });

  // Phase 0 D3 (2026-10-10): `inferred` is exactly the fields a rule chose
  // (ParsedEntity.inferred states the rule). A date resolved from the words
  // the person wrote is stated; a bare clock time's "today" is not.
  it("inferred carries exactly the fields the parser filled by inference", () => {
    const people = [{ id: "p3", name: "Nadia Sorensen" }, { id: "p1", name: "Marco Diaz" }, { id: "p2", name: "Marco Silva" }];
    const projects = [{ id: "pr1", title: "Kitchen remodel" }];
    // A person is never inferred (2026-10-27): a name offered is not a field filled.
    expect(classifyLine("call Nadia Sorensen about the invoice", TODAY, { people }).inferred).toEqual([]);
    expect(classifyLine("order tile for Kitchen remodel", TODAY, { projects }).inferred).toEqual(["projectId"]);
    expect(classifyLine("call Nadia Sorensen about Kitchen remodel", TODAY, { people, projects }).inferred).toEqual(["projectId"]);
    expect(classifyLine("text Marco about the invoice", TODAY, { people }).inferred).toEqual([]);
    // The unanchored opener: an unconfident task, and nobody on it.
    const mike = classifyLine("Need to follow up with Mike about summer roster", TODAY, { people: [{ id: "mike", name: "Mike Rossi" }] });
    expect(mike).toMatchObject({ kind: "task", confident: false, inferred: [] });
    expect(mike.personId).toBeUndefined();
    // A written day is stated; a clock with no day assumes today, and says so.
    expect(classifyLine("dinner with marco thursday 7pm", TODAY).inferred).toEqual([]);
    expect(classifyLine("$1,200 rent on the 1st", TODAY).inferred).toEqual([]);
    expect(classifyLine("call Marcus 10am", TODAY).inferred).toEqual(["date"]);
    expect(classifyLine("call Nadia Sorensen 10am", TODAY, { people }).inferred).toEqual(["date"]);
    // The lanes that never guess.
    expect(classifyLine("I never work out on Sundays", TODAY).inferred).toEqual([]);
    expect(classifyLine("Mike moved to Acme", TODAY).inferred).toEqual([]);
    expect(parsePaste("a\n\nb", TODAY).entities.every((e) => e.inferred.length === 0)).toBe(true);
  });

  it("writes the reminder to a task and the bill to Money, never to a task", async () => {
    const calls = { n: 0 };
    const deps = rig(calls);
    const saved = await smartPasteSave("meds 9pm every day\n$1,200 rent on the 1st", deps);
    expect(calls.n).toBe(0); // deterministic, no AI call
    const tasks = await deps.tasks.listTasks();
    const meds = tasks.find((t) => t.data.text === "Meds")!;
    expect(meds.data.reminder).toEqual({ time: "21:00" });
    // The bill is NOT a task (ledger hard rule 1): it is a Money bill.
    expect(tasks.find((t) => t.data.bill)).toBeUndefined();
    expect(tasks.some((t) => /rent/i.test(t.data.text))).toBe(false);
    const bills = await (deps.ledger as LedgerService).listBills();
    expect(bills).toHaveLength(1);
    expect(bills[0]!.data).toMatchObject({ vendor: "Rent", amountCents: 120000, dueDate: "2026-09-01", source: "manual" });
    // The receipt gets the same facts, so it can show the read.
    expect(saved.find((s) => s.title === "Meds")!.reminder).toEqual({ time: "21:00" });
    const rent = saved.find((s) => s.bill)!;
    expect(rent.bill).toEqual({ amount: 1200 });
    expect(rent.kind).toBe("bill");
    expect(rent.id).toBe(bills[0]!.id);
  });
});

// UP-CORE-01, the refusals. A reminder has no date, only a time and the days
// it runs, so a line naming a day must never become one: "remind me tomorrow
// at 9" would ping every morning forever.
describe("capture refuses the reads it cannot honestly make", () => {
  // AMENDED 2026-10-31 (the speech box; the 2026-10-28 test filed "remind me to email the landlord tomorrow morning" for today,
  // repeating every day). The worry above was a ping every morning forever. A reminder can run ONCE now (repeat "once" on its
  // start date), so a dated "remind me" is the one-time reminder it says, never a daily ping and never an event.
  it("a dated reminder runs once, on that day, and never repeats", () => {
    const e = classifyLine("remind me to call the bank tomorrow at 9am", TODAY);
    expect(e).toMatchObject({ kind: "task", reminder: { time: "09:00", repeat: { kind: "once" }, startDate: "2026-08-16" } });
    expect(e.reminder?.days).toBeUndefined();
    const morning = classifyLine("Remind me to email the landlord tomorrow morning", TODAY);
    expect(morning).toMatchObject({ kind: "task", title: "Email the Landlord", reminder: { time: "08:00", repeat: { kind: "once" }, startDate: "2026-08-16" } });
  });

  it("a standing fact about the person is still a fact, not a bill or a ping", () => {
    expect(classifyLine("I never take calls before 9am", TODAY).kind).toBe("fact");
    expect(classifyLine("my rule is $20 a day", TODAY).kind).toBe("fact");
  });
});

// UP-MIND-08 (2026-09-05): two more deterministic lanes, on the fact lane's
// own terms. Shapes or nothing, never the model, and a date means it is not
// one of these.
describe("the decision lane", () => {
  it("reads the shapes people actually type", () => {
    expect(decisionLine("We're going with Ridgeline")?.decision).toBe("We're going with Ridgeline");
    expect(decisionLine("I decided to drop the second vendor")).not.toBeNull();
    expect(decisionLine("We'll use Supabase")).not.toBeNull();
    expect(decisionLine("Decided: mornings for the gym")?.decision).toBe("mornings for the gym");
  });

  it("refuses a question, somebody else's call, and a paragraph", () => {
    expect(decisionLine("Should we go with Ridgeline?")).toBeNull();
    expect(decisionLine("They decided to close early")).toBeNull();
    expect(decisionLine("We decided to " + "x".repeat(300))).toBeNull();
  });

  it("keeps the sentence verbatim and never invents a why", () => {
    const d = decisionLine("We picked Ridgeline")!;
    expect(d.decision).toBe("We picked Ridgeline");
    expect(Object.keys(d)).toEqual(["decision"]);
  });

  it("loses to a dated read, because a date means it is not a decision", () => {
    const { entities } = parsePaste("We decided to meet Thursday 3pm", "2026-08-15");
    expect(entities[0]!.kind).toBe("event");
  });
});

describe("the person lane", () => {
  it("reads a label, a number, an address and a move", () => {
    expect(personLine("Marco is my dentist")).toEqual({ name: "Marco", field: "relationship", value: "dentist" });
    expect(personLine("Sarah's number is 555 0134")).toEqual({ name: "Sarah", field: "phone", value: "555 0134" });
    expect(personLine("Marco's email is marco@example.com")).toEqual({ name: "Marco", field: "email", value: "marco@example.com" });
    expect(personLine("Mike moved to Acme")).toEqual({ name: "Mike", field: "note", value: "Acme" });
  });

  it("refuses a question and anything with no name or no value", () => {
    expect(personLine("Is Marco my dentist?")).toBeNull();
    expect(personLine("m is my dentist")).toBeNull();
    expect(personLine("Marco is my")).toBeNull();
  });

  it("never infers a label from anything but the sentence", () => {
    expect(personLine("Marco emailed me twice today")).toBeNull();
  });

  it("says what happened in the user's own words", () => {
    expect(personReceipt({ name: "Marco", field: "relationship", value: "dentist" })).toBe("Marco is your dentist");
    expect(personReceipt({ name: "Sarah", field: "phone", value: "555" })).toBe("Saved Sarah's number");
  });

  it("is read as a person by the parser, not as a task", () => {
    const { entities } = parsePaste("Marco is my dentist", "2026-08-15");
    expect(entities[0]!.kind).toBe("person");
    expect(entities[0]!.person?.field).toBe("relationship");
  });
});

// 2026-09-11: the person lane's writes, its Undo, and its refile, against the
// real contact store.
import { PeopleService } from "../people/PeopleService";

function rigWithPeople(): PasteDeps & { peopleStore: PeopleService } {
  const store = new Store(new InMemoryAdapter());
  const peopleStore = new PeopleService(store, U);
  const base = {
    ai: { available: false, complete: async () => "not json" } as unknown as AIService,
    gather: async () => { throw new Error("no context in tests"); },
    tasks: new TasksService(store, U),
    schedule: new ScheduleService(store, U),
    notes: new NotesService(store, U),
    categories: [],
    today: TODAY,
    peopleSvc: peopleStore,
  } as unknown as PasteDeps;
  return Object.assign(base, { peopleStore });
}

describe("the person lane on a real card", () => {
  it("adds a note to the card's notes instead of replacing them, once", async () => {
    const deps = rigWithPeople();
    const id = (await deps.peopleStore.create({ name: "Mike", group: "contacts", notes: "Allergic to nuts; kids Ava, Leo" }))!;
    await smartPasteSave("Mike works at Acme", deps);
    expect((await deps.peopleStore.get(id))!.data.notes).toBe("Allergic to nuts; kids Ava, Leo\nAcme");
    // The same line again adds nothing.
    await smartPasteSave("Mike moved to Acme", deps);
    expect((await deps.peopleStore.get(id))!.data.notes).toBe("Allergic to nuts; kids Ava, Leo\nAcme");
  });

  it("Undo clears a field the card did not have and restores the rest", async () => {
    const deps = rigWithPeople();
    const id = (await deps.peopleStore.create({ name: "Sarah", group: "contacts", relationship: "Sister" }))!;
    const [s] = await smartPasteSave("Sarah's number is 555 0134", deps);
    expect((await deps.peopleStore.get(id))!.data.phone).toBe("555 0134");
    await undoSaved(s!, deps);
    const after = (await deps.peopleStore.get(id))!.data;
    expect(after.phone).toBeUndefined();
    expect("phone" in after).toBe(false);
    expect(after).toMatchObject({ name: "Sarah", relationship: "Sister" });
  });

  it("Undo of an appended note puts the old notes back", async () => {
    const deps = rigWithPeople();
    const id = (await deps.peopleStore.create({ name: "Mike", group: "contacts", notes: "Allergic to nuts" }))!;
    const [s] = await smartPasteSave("Mike works at Acme", deps);
    await undoSaved(s!, deps);
    expect((await deps.peopleStore.get(id))!.data.notes).toBe("Allergic to nuts");
  });

  it("refiling to a task or a note keeps what was pasted, not the receipt", async () => {
    const deps = rigWithPeople();
    const id = (await deps.peopleStore.create({ name: "Sarah", group: "contacts" }))!;
    const [s] = await smartPasteSave("Sarah's number is 555 0134", deps);
    expect(s!.title).toBe("Saved Sarah's number");
    const asTask = await refileSaved(s!, "task", deps);
    const task = await deps.tasks.task(asTask!.id);
    expect(task!.text).toContain("555 0134");
    expect(asTask!.title).toBe(task!.text);
    // The card edit was undone by the refile.
    expect((await deps.peopleStore.get(id))!.data.phone).toBeUndefined();

    const [s2] = await smartPasteSave("Sarah's email is sarah@example.com", deps);
    const asNote = await refileSaved(s2!, "note", deps);
    const note = await deps.notes.note(asNote!.id);
    expect(JSON.stringify(note)).toContain("Sarah's email is sarah@example.com");
  });
});

// 2026-09-11: a save that throws partway used to leave the first entity saved
// with nothing holding it: no receipt, no Undo, and the paste not marked seen.
describe("a paste that fails partway", () => {
  it("hands back what landed and marks the paste seen", async () => {
    const deps = rig({ n: 0 }, false);
    const create = deps.tasks.createTask.bind(deps.tasks);
    let n = 0;
    deps.tasks.createTask = (async (...a: Parameters<TasksService["createTask"]>) => {
      if (++n === 2) throw new Error("offline");
      return create(...a);
    }) as TasksService["createTask"];
    const text = "call the plumber back\nrenew the domain";
    const out: import("./smartPaste").SavedEntity[] = [];
    await expect(smartPasteSave(text, deps, out)).rejects.toThrow("offline");
    expect(out).toHaveLength(1);
    expect(await deps.tasks.task(out[0]!.id)).not.toBeNull();
    expect(pasteSeenAge(text)).not.toBeNull();
  });
});

// MONEY LEDGER (hard rule 1): a pasted or AI-captured bill is Money's.
describe("a bill in a paste goes to Money, never to the task pipeline", () => {
  it("files it once, says so when it is pasted again, and undo removes it from Money", async () => {
    clearRejections();
    const deps = rig({ n: 0 });
    const notes: string[] = [];
    const first = await smartPasteSave("pay Geico $214", { ...deps, onBillNote: (m) => notes.push(m) });
    expect(first).toHaveLength(1);
    expect(first[0]!.kind).toBe("bill");
    const bills = await (deps.ledger as LedgerService).listBills();
    expect(bills).toHaveLength(1);
    // A paste states no due date, and the ledger holds none.
    expect(bills[0]!.data).toMatchObject({ vendor: "Geico", amountCents: 21400, source: "manual" });
    expect(bills[0]!.data.dueDate).toBeUndefined();
    expect(await deps.tasks.listTasks()).toEqual([]);
    expect(recentRejections()).toEqual([]);

    const again = await smartPasteSave("pay Geico $214", { ...deps, onBillNote: (m) => notes.push(m) });
    expect(again).toEqual([]);
    expect(notes).toEqual(["Already in Money · Geico $214.00"]);
    expect(await (deps.ledger as LedgerService).listBills()).toHaveLength(1);

    await undoSaved(first[0]!, deps);
    expect(await (deps.ledger as LedgerService).listBills()).toEqual([]);
  });

  it("with no Money available it says so and makes no task", async () => {
    const deps = rig({ n: 0 });
    delete deps.ledger;
    const notes: string[] = [];
    const saved = await smartPasteSave("pay Geico $214", { ...deps, onBillNote: (m) => notes.push(m) });
    expect(saved).toEqual([]);
    expect(notes).toEqual(["Money Isn't Available Right Now"]);
    expect(await deps.tasks.listTasks()).toEqual([]);
  });

  it("an AI-read capture with a bill takes the same road, and a repeat only if the person wrote one", async () => {
    const deps = rig({ n: 0 });
    const r = await applyCapture({ kind: "task", title: "Pay Geico", bill: { amount: 214 }, recurrence: "monthly" }, deps, [], TODAY, undefined, "Marco");
    expect(r.kind).toBe("bill");
    const [b] = await (deps.ledger as LedgerService).listBills();
    expect(b!.data).toMatchObject({ vendor: "Geico", recurrence: "monthly", notes: "For Marco" });
    expect(await deps.tasks.listTasks()).toEqual([]);
    // A bill is never daily: the repeat is dropped, not turned into something else.
    const d = await applyCapture({ kind: "task", title: "Pay Water", bill: { amount: 30 }, recurrence: "daily" }, deps, [], TODAY);
    expect(d.kind).toBe("bill");
    expect((await (deps.ledger as LedgerService).listBills()).find((x) => x.id === d.id)!.data.recurrence).toBeUndefined();
  });

  it("a bill without a readable amount stays an ordinary task", async () => {
    const deps = rig({ n: 0 });
    const saved = await smartPasteSave("call Geico about the premium", deps);
    expect(saved[0]!.kind).not.toBe("bill");
    expect(await (deps.ledger as LedgerService).listBills()).toEqual([]);
  });
});

// THE LOGGING STANDARD, rule 3 (2026-10-17): one line carries its length and
// its area, read by the same two functions the task sheet's one line uses
// (tasks/quickWords.ts). A task keeps the length as its estimate; an event
// keeps it as its end. The area is the id of the one a #tag named; an unknown
// tag stays in the title and nothing is guessed. A day plus a time is still an
// event, length or not.
describe("classifyLine reads a length and an #Area", () => {
  const ctx = { categories: [{ id: "c-work", name: "Work" }] };

  it("a day, a time, a length and an area make an event that long, in that area", () => {
    const e = classifyLine("Call Nadia tomorrow 3pm 30 min #Work", TODAY, ctx);
    expect(e).toMatchObject({ kind: "event", title: "Call Nadia", date: "2026-08-16", start: "15:00", end: "15:30", category: "c-work", confident: true });
    expect(e.estimateMin).toBeUndefined();
    // Typed, not guessed.
    expect(e.inferred).not.toContain("category");
  });

  it("a length and an area with no day make a task with an estimate, in that area", () => {
    const e = classifyLine("Call Nadia 30 min #Work", TODAY, ctx);
    expect(e).toMatchObject({ kind: "task", title: "Call Nadia", estimateMin: 30, category: "c-work", confident: true });
    expect(e.date).toBeUndefined();
    expect(e.end).toBeUndefined();
  });

  it("the tag is case and space insensitive, an unknown tag stays in the title, and every duration spelling reads", () => {
    const two = { categories: [{ id: "c-side", name: "Side Projects" }] };
    expect(classifyLine("Fix the deck 1.5 hours #sideprojects", TODAY, two)).toMatchObject({ kind: "task", title: "Fix the Deck", estimateMin: 90, category: "c-side" });
    const unknown = classifyLine("Fix the deck 45m #Garage", TODAY, two);
    expect(unknown.title).toMatch(/#Garage/);
    expect(unknown.estimateMin).toBe(45);
    expect(unknown.category).toBeUndefined();
    expect(classifyLine("Fix the deck 1h30", TODAY)).toMatchObject({ estimateMin: 90 });
    // No categories handed in: the tag is left exactly as typed and nothing is read for it.
    expect(classifyLine("Call Nadia #Work", TODAY).title).toMatch(/#Work/);
    // A line that is only a length and a tag keeps its words rather than going titleless.
    const bare = classifyLine("30 min #Work", TODAY, ctx);
    expect(bare.title.length).toBeGreaterThan(0);
    expect(bare.estimateMin).toBeUndefined();
  });

  it("saved through Smart Paste, the event ends when its length says and the task keeps its estimate", async () => {
    const work = { id: "c-work", data: { name: "Work", color: "blue", order: 0 } } as unknown as PasteDeps["categories"][number];
    const deps = { ...rig({ n: 0 }), categories: [work] };
    await smartPasteSave("Call Nadia tomorrow 3pm 30 min #Work", deps);
    const ev = (await deps.schedule.listEvents())[0]!;
    expect(ev.data).toMatchObject({ title: "Call Nadia", date: "2026-08-16", start: "15:00", end: "15:30", category: "c-work" });
    await smartPasteSave("Call Nadia 30 min #Work", deps);
    const task = (await deps.tasks.listTasks())[0]!;
    expect(task.data).toMatchObject({ text: "Call Nadia", estimateMin: 30, category: "c-work" });
  });
});

// THE RESEARCH STANDARD, rule 5 (2026-10-18): a payment already made is a Money transaction. "Spent 30 on gas" used
// to save as a note. Past tense, an amount and who was paid; the imperative "Pay Geico $214" is still a bill.
describe("a payment already made files a transaction in the tracker", () => {
  it("reads spent and paid with an amount and a payee, and nothing else", () => {
    const e = classifyLine("Spent 30 on gas", TODAY);
    expect(e.expense).toEqual({ amountCents: 3000, merchant: "Gas" });
    expect(e.date).toBe(TODAY);
    expect(e.bill).toBeUndefined();
    expect(classifyLine("I paid $12.50 at Starbucks", TODAY).expense).toEqual({ amountCents: 1250, merchant: "Starbucks" });
    expect(classifyLine("Paid $1,200 for rent", TODAY).expense).toEqual({ amountCents: 120000, merchant: "Rent" });
    expect(classifyLine("spent 30 minutes on the report", TODAY).expense, "minutes are not money").toBeUndefined();
    // The live audit of 2026-10-19: both of these filed a Bill. A payment already made is a transaction however it is worded.
    expect(classifyLine("I already paid $1 for lunch", TODAY).expense).toEqual({ amountCents: 100, merchant: "Lunch" });
    expect(classifyLine("Paid $1 for lunch, already paid", TODAY).expense).toEqual({ amountCents: 100, merchant: "Lunch" });
    expect(classifyLine("Paid $1 ... already paid", TODAY).expense).toEqual({ amountCents: 100, merchant: "Payment" });
    expect(classifyLine("Paid $45 Geico", TODAY).expense).toEqual({ amountCents: 4500, merchant: "Geico" });
    expect(classifyLine("Geico $45 already paid", TODAY).expense, "already paid, said last").toEqual({ amountCents: 4500, merchant: "Geico" });
    expect(classifyLine("Geico $45 due Friday", TODAY).expense, "no past-tense verb, no claim").toBeUndefined();
    expect(classifyLine("I already paid $1 for lunch", TODAY).bill, "a payment made is never a bill").toBeUndefined();
    expect(classifyLine("I haven't paid $50 for rent", TODAY).expense, "not done").toBeUndefined();
    expect(classifyLine("remind me to pay $50 when I paid last", TODAY).expense).toBeUndefined();
    expect(classifyLine("unpaid $50 invoice", TODAY).expense).toBeUndefined();
    expect(classifyLine("Pay Geico $214", TODAY).expense, "imperative is a bill").toBeUndefined();
    expect(classifyLine("Pay Geico $214", TODAY).bill).toEqual({ amount: 214 });
  });

  it("a model that reads an already-paid line as a bill is overruled: expense in, bill out", async () => {
    const { parseCapture } = await import("../ai/capture");
    const r = parseCapture('{"kind":"task","title":"Pay Lunch","bill":{"amount":1},"expense":{"amount":1,"merchant":"Lunch"}}');
    expect(r).toMatchObject({ kind: "task", expense: { amountCents: 100, merchant: "Lunch" } });
    expect(r!.bill).toBeUndefined();
    expect(parseCapture('{"kind":"task","title":"Pay Lunch","bill":{"amount":1}}')!.bill).toEqual({ amount: 1 });
    expect(parseCapture('{"kind":"task","title":"x","expense":{"amount":-3,"merchant":"y"}}')!.expense).toBeUndefined();
  });

  it("files it once, Undo removes it, and with no tracker it says so and makes no task", async () => {
    const store = new Store(new InMemoryAdapter());
    const { TrackerService } = await import("../money/TrackerService");
    const tracker = new TrackerService(store, U);
    const deps = { ...rig({ n: 0 }), tracker } as PasteDeps;
    const saved = await smartPasteSave("Spent 30 on gas", deps);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: "expense", expense: { amountCents: 3000, merchant: "Gas" } });
    const txs = (await tracker.load()).txs;
    expect(txs).toHaveLength(1);
    expect(txs[0]!.data).toMatchObject({ merchant: "Gas", amountCents: 3000, date: TODAY, month: "2026-08", source: "manual" });
    expect(await deps.tasks.listTasks()).toEqual([]);
    expect(await deps.notes.listNotes()).toEqual([]);
    await undoSaved(saved[0]!, deps);
    expect((await tracker.load()).txs).toEqual([]);

    const closed = rig({ n: 0 });
    const notes: string[] = [];
    expect(await smartPasteSave("Spent 30 on gas", { ...closed, onBillNote: (m) => notes.push(m) })).toEqual([]);
    expect(notes).toEqual(["Money Isn't Available Right Now"]);
    expect(await closed.tasks.listTasks()).toEqual([]);
  });
});
