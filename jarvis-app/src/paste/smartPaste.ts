// Smart Paste, the pipeline (addendum item 1). Deterministic first, AI
// fallback only for what the rules could not read confidently (and only when
// AI Control allows it; the pin is pasteFallback), honest note fallback when
// the AI cannot make sense of it either. Saves INSTANTLY: no preview gate,
// no confirm; correction happens after the fact via refile chips and undo
// (locked principle 1, minimum taps).

import { fmtTime } from "../schedule/calendar";
import { normalizeSpoken } from "./spoken";
import { readWhen, hourThere } from "./when";
import { readsStamp } from "../ai/levelStore";
import type { AIService } from "../ai/AIService";
import { captureSystemPrompt, parseCapture, applyCapture, areaFor, billRecurrenceOf, CAPTURE_SCHEMA, type CaptureResult } from "../ai/capture";
import type { AIContext } from "../ai/context";
import type { TasksService } from "../tasks/TasksService";
import type { ScheduleService } from "../schedule/ScheduleService";
import type { NotesService } from "../notes/NotesService";
import type { Category } from "../categories/types";
import { madeBy, withInferred, type Source } from "../shared/provenance";
import { flagOn } from "../substrate/flags";
import { nowFor, parsePaste, titleCase, withClock, type CaptureContext, type ClockPick, type ParsedEntity } from "./deterministic";
import { selfFact } from "./selfFact";
import { readPrefix } from "./prefixes";
import { personReceipt, type PersonLine } from "./personLine";
import { isDuplicateKey } from "@core";
import type { DecisionService } from "../decisions/DecisionService";
import type { PeopleService } from "../people/PeopleService";
import type { PersonData } from "../people/types";
import { markPasteSeen, recordCapture } from "./captureLog";
import { aliasTrigger, noNameIn } from "../rules/triggers";
import type { LearnedRule, LearnedRulesService } from "../rules/LearnedRulesService";
import type { StrandsService } from "../brain/strands/StrandsService";
import type { StrandCategory } from "../brain/strands/types";
import type { LedgerService } from "../money/ledger/LedgerService";
import type { TrackerService } from "../money/TrackerService";
import { morningTime } from "../tasks/quickReminder";

export interface SavedEntity {
  id: string;
  // "fact" lands in the Brain (a told-rank strand), not on a list. See
  // selfFact.ts and the Quick Add block in smartPasteSave below.
  // UP-MIND-08 (2026-09-05): "decision" lands in the Decisions log and
  // "person" updates a contact's card. Both are records, not list rows, and
  // both are reversible from the same receipt as everything else here.
  // "bill" (Money ledger): a line that read as a bill is filed in Money, and
  // its receipt and Undo are the ledger's, never a task's.
  kind: "task" | "event" | "note" | "fact" | "decision" | "person" | "bill" | "expense";
  title: string;
  date?: string;
  start?: string;
  end?: string;
  category?: string;
  // Fact only: the strand category it was filed under.
  factCategory?: StrandCategory;
  // C-49: the kind the Remember prefix chose, and whether Never/Always made
  // it a rule. Both show on the receipt as facts.
  factType?: import("../brain/strands/types").StrandType;
  rule?: boolean;
  // UP-CORE-01 (2026-09-05): what else the capture read, so the receipt can
  // show it ("Reminder · 9:00 PM · Daily") and the person can flip it there.
  recurrence?: import("../notes/types").Recurrence;
  /** An event's weekdays, when the line named them ("Tuesdays and Thursdays"). */
  days?: number[];
  reminder?: { time: string; days?: number[]; repeat?: import("../notes/types").RepeatRule; startDate?: string };
  bill?: { amount: number };
  // "expense": a payment already made, filed in Money's tracker; Undo removes it.
  expense?: { amountCents: number; merchant: string; /** Its kind, when that is plain. */ category?: string; /** What it was for, when he said that as well as where. */ what?: string };
  personId?: string;
  // More than one contact answered to the line, so nobody was filed and the
  // receipt asks (the Uncertainty Protocol).
  personChoices?: string[];
  projectId?: string;
  // Phase 0 D3 (2026-10-10): the fields a rule filled on this entity
  // (ParsedEntity.inferred), kept so a refile can stamp the copy with only
  // the guesses it still carries. Absent when nothing was guessed.
  inferred?: string[];
  // Person only: the card exactly as it was before this sentence touched it,
  // so Undo restores rather than deletes. Absent when the card was created.
  priorPerson?: PersonData;
  // Person only (2026-09-11): the fields this sentence wrote. update() merges,
  // so restoring priorPerson alone left a field the card never had.
  personKeys?: (keyof PersonData)[];
  // The line exactly as pasted. Both halves of the learned-rules loop derive
  // their trigger from THIS and never from title, so the correction that
  // teaches a rule and the lookup that applies it key on the same string.
  // They did not, briefly: title has been through titleCase, and running the
  // proper-noun heuristic over it made the trigger the whole title.
  raw?: string;
}

/** What the write of one planned thing needs beyond what a card draws. Plain data on purpose (26 December 2026, the Ask record): a card can
 *  hold it, be answered tomorrow or on the other device, and still save exactly the reading it showed. */
export interface PlannedWrite {
  /** The line it came from, as typed. */
  raw: string;
  factCategory?: StrandCategory;
  factType?: import("../brain/strands/types").StrandType;
  ruledOut?: string[];
  /** A decision stated outright ("Decision: ...") says so on its record. */
  stated?: true;
  person?: PersonLine;
  /** The fields a rule guessed, for the record's own stamp. */
  inferred?: string[];
  personChoices?: string[];
  /** What he said about a task beyond its name, kept in its notes and shown on the card and the receipt. */
  details?: string;
  /** The id the record is made under. Set when the plan is put on a card, so a second yes or a retry is the same record. */
  id?: string;
}

/** One thing a capture would write. `result` is what a task, event, note, bill or expense is saved from, its area and times filled in. */
export interface PlannedSave {
  kind: SavedEntity["kind"]; title: string; rule?: boolean; result?: CaptureResult; known?: boolean;
  /** The reading was a guess: the model was torn or could not be read, or an event's day or time was filled in rather than said. */
  unsure?: boolean;
  /** AM or PM nobody said: the other half, whole. The likelier one is what `result` holds; the surface offers this one tap away. */
  alt?: ClockPick;
  /** The name whose rule chose its area (rules/). A line is read before anything is saved, so the rule is told at the save, when it is used. */
  by?: string;
  write?: PlannedWrite;
}

export interface PasteDeps {
  /** Where the words came from, for the line that says so on the record. The conversation says "chat": what he told HAiGEN was not pasted. */
  from?: "paste" | "chat";
  // Where a bill goes. Optional like every lane: absent, a bill is refused out
  // loud (onBillNote) and is never made a task instead.
  ledger?: Pick<LedgerService, "addBill" | "removeBill">;
  // Called when a line read as a bill and nothing was filed: already in Money,
  // what is missing, or that Money is unavailable. Same seam as onFactRefused.
  onBillNote?: (message: string) => void;
  // Where a payment already made goes (the tracker). Absent, an expense is
  // refused out loud through onBillNote and is never made a task instead.
  tracker?: Pick<TrackerService, "saveTx" | "load" | "removeTx">;
  ai: AIService;
  // J-01 (2026-10-27): where a line the rules could not read, and the model could not be asked, is HANDED BACK instead of saved. Set
  // by a surface where saving a guess is the wrong default (Chat); absent, the old read stands for the surfaces whose whole job is to
  // capture (Quick Capture, Smart Paste), which show what they made and let it be moved or undone.
  onUnread?: (line: string) => void;
  // ASK, DON'T GUESS (the speech box, 2026-10-31). When the model is torn between two kinds, the surface puts both to him as
  // two big buttons and answers with his pick, or null when he backs out (nothing is saved). Absent, the model's first choice
  // stands, as it always did.
  askKind?: (line: string, choices: readonly ["task" | "event" | "note", "task" | "event" | "note"]) => Promise<"task" | "event" | "note" | null>;
  // AM OR PM, when nobody said and the words do not settle it: both, whole, and his pick (null: he backed out, nothing is saved). Absent,
  // the likelier one stands and the other half rides on the plan (`alt`), one tap from it.
  askClock?: (e: ParsedEntity, picks: readonly [ClockPick, ClockPick]) => Promise<ClockPick | null>;
  // SHOWN BEFORE IT IS SAVED (Chat, 2026-12-22). Given exactly what this capture would write, after every read (the model's included) and
  // before any write. False saves nothing. Absent, a capture saves as it always did.
  confirm?: (plan: PlannedSave[]) => Promise<boolean>;
  gather: () => Promise<AIContext>;
  tasks: TasksService;
  schedule: ScheduleService;
  notes: NotesService;
  categories: Category[];
  today: string;
  // UP-CORE-01 (2026-09-05): the bounded lists the person and project reads
  // match against. Optional, and absent means those two lanes are simply
  // closed: a capture is never dropped because a list was not passed.
  // Phase 0 D11: a contact's aliases ride along, so "Mom" matches Linda.
  people?: { id: string; name: string; aliases?: string[] }[];
  projects?: CaptureContext["projects"];
  // Learned rules, optional. Absent means no capture is ever categorised by
  // a rule, which is what every existing caller and every test gets by
  // default: this can only ever change behaviour where it is passed in.
  rules?: Pick<LearnedRulesService, "resolve" | "announceIfFirstUse"> & Partial<Pick<LearnedRulesService, "resolveIn">>;
  // The genome, optional (Quick Add, handoff 5.0). Absent means the fact
  // lane is closed and a self-fact lands the way it does today, as a task:
  // degrading to the old behaviour, never dropping the capture on the floor.
  // Same seam shape as `rules` above.
  strands?: Pick<StrandsService, "add" | "list" | "remove" | "recategorize">;
  // UP-MIND-08 (2026-09-05): the Decisions log and Contacts, both optional
  // on the same seam. Absent means the lane is closed and the line lands as
  // it did before, which is what every existing caller and test gets.
  //
  // Merge (2026-09-06): the CONTACT STORE is `peopleSvc`, because `people`
  // above is already UP-CORE-01's bounded list of names to match against.
  // Two different things, and one of them writes.
  decisions?: Pick<DecisionService, "create" | "remove">;
  peopleSvc?: Pick<PeopleService, "list" | "create" | "update" | "remove">;
  // Called when a fact could not be filed because the genome (or its
  // category) is at its cap. A refusal with a real reason has to reach the
  // person: without this the receipt would fall through to "Nothing to save
  // in that", which is the one thing that did not happen. The caller owns
  // the wording, the way TodaySuggestions already owns its three outcomes.
  onFactRefused?: (text: string) => void;
}

// APPLYING WHAT IT LEARNED (2026-08-24). Two identical corrections of the
// same proper noun made a rule; this is the decision point that rule exists
// to answer. Consulted BEFORE the write, so the capture lands categorised
// correctly the first time rather than being fixed a moment later.
//
// Four refusals, in order, and every one of them is the difference between a
// rule and a guess:
//
//   1. No trigger in the text means no rule can key on it. triggers.ts
//      already refuses to invent one.
//   2. No rule for that trigger means fall through. resolve() never
//      generalizes, so silence here is the normal case, not a failure.
//   3. A rule that agrees with what JARVIS was going to do anyway changes
//      nothing, so it is not a USE and must not announce. An announcement
//      about a non-event is noise, and this toast has exactly one job.
//   4. A rule pointing at a category that no longer exists is stale, and
//      applying it would write a dangling id. It is ignored rather than
//      repaired, because guessing which category replaced it is the kind of
//      inference this whole engine is built to avoid.
//
// The announcement is not optional and not deferred. types.ts states the
// deal that licenses creating a rule with no confirmation step: "Every rule
// announces itself on first use. Visibility is what licenses creating it
// without a tap." The first time a rule silently changes something is the
// moment it has to say so, and laws.test.ts fails if this file resolves
// without announcing.
/** The rule of his that says where these words go. Null: none of them is about this, or they cannot be read, which teaches nothing this time. */
export async function areaRule(raw: string, rules: NonNullable<PasteDeps["rules"]>): Promise<LearnedRule | null> {
  const trigger = aliasTrigger(raw);
  try {
    const rule = trigger ? await rules.resolve("capture.category", trigger) : null;
    // "elite squad practice": the same name, typed small. Only where nothing in the line stands out as a name (W8, 1 January 2027).
    return rule ?? (noNameIn(raw, trigger) ? (rules.resolveIn ? await rules.resolveIn("capture.category", raw) : null) : null);
  } catch { return null; }
}
async function categoryFromRule(result: CaptureResult, raw: string, deps: PasteDeps, later = false): Promise<{ result: CaptureResult; by?: string }> {
  if (!deps.rules) return { result };
  const rule = await areaRule(raw, deps.rules);
  if (!rule) return { result };
  if (rule.data.to === result.category) return { result };
  if (!deps.categories.some((c) => c.id === rule.data.to)) return { result };
  if (!later) await deps.rules.announceIfFirstUse(rule);
  return { result: { ...result, category: rule.data.to }, by: rule.data.from };
}

// Facts never reach here: smartPasteSave branches on them first. The kind is
// passed separately rather than read off `e` because ParsedEntity is one
// interface with a union field, not a discriminated union, so narrowing
// `e.kind` at the call site does not narrow `e` itself. Making the caller
// hand over the already-narrowed kind is what keeps a fact from silently
// becoming a CaptureResult if this file changes shape later.
function toCaptureResult(e: ParsedEntity, kind: CaptureResult["kind"]): CaptureResult {
  return {
    kind,
    title: e.title,
    ...(e.date ? { date: e.date } : {}),
    ...(e.start ? { start: e.start } : {}),
    ...(e.body ? { notes: e.body } : {}),
    // UP-CORE-01 (2026-09-05): the four extra reads ride through. Only ever
    // on the confident path: an unconfident line goes to the model, and what
    // comes back is what gets written.
    ...(e.recurrence ? { recurrence: e.recurrence } : {}),
    ...(e.reminder ? { reminder: e.reminder } : {}),
    ...(e.bill ? { bill: e.bill } : {}),
    ...(e.expense ? { expense: e.expense } : {}),
    ...(e.personId ? { personId: e.personId } : {}),
    ...(e.projectId ? { projectId: e.projectId } : {}),
    // The Logging Standard, rule 3 (2026-10-17): the length and the area the
    // words named ride through to the writer (applyCapture).
    ...(e.estimateMin ? { estimateMin: e.estimateMin } : {}),
    ...(e.end ? { end: e.end } : {}),
    ...(e.place ? { place: e.place } : {}),
    ...(kind === "event" ? { ...(e.days ? { days: e.days } : {}), ...(e.interval ? { interval: e.interval } : {}), ...(e.nth ? { nth: e.nth } : {}), ...(e.until ? { until: e.until } : {}) } : e.bill && e.interval ? { interval: e.interval } : {}),
    ...(e.category ? { category: e.category } : {}),
  };
}

// THE REFUSED VERSUS FAILED SPLIT (Phase 0 D11, PHASE0-DESIGN.md, 2026-10-10).
//
// This used to answer null for every miss alike, and the caller read null
// plus `ai.available` as "the model read it and could not", so an
// unconfident line became a note with no personId whenever the backend was
// configured, which in production it always is (AIService.ts:54). With AI
// off in Settings or in airplane mode, "Need to follow up with Mike about
// summer roster" lost Mike. The three answers are now three words:
//
//   refused     no model answer exists: AI is off in this build, the call
//               was refused before any request left (the AI Control gate, the
//               admin switch, the budget; AIService.complete throws), the
//               backend could not be reached (fetch threw), or it answered
//               non 2xx (complete throws on !res.ok, AIService.ts:121-137).
//               The deterministic reading was never contradicted.
//   unreadable  a 2xx answer that parseCapture cannot read. The model had
//               its say and said nothing usable: the honest note.
//   parsed      the model's reading, Title Cased like every created title.
type AiAnswer = { kind: "refused" } | { kind: "unreadable" } | { kind: "parsed"; result: CaptureResult };

async function aiImprove(line: string, deps: PasteDeps): Promise<AiAnswer> {
  if (!deps.ai.available) return { kind: "refused" };
  let raw: string;
  try {
    const asOf = readsStamp();
    const ctx = await deps.gather();
    raw = await deps.ai.complete(
      [{ role: "user", content: line }],
      captureSystemPrompt(ctx, deps.today),
      { kind: "paste", pin: "pasteFallback", schema: CAPTURE_SCHEMA, reads: [], asOf },
    );
  } catch {
    return { kind: "refused" };
  }
  // The model answered; whatever cannot be read is unreadable, never a throw
  // out of saveEntities (review finding 12: a non string answer used to throw
  // at raw.replace once the parse moved outside the try).
  try {
    const parsed = parseCapture(raw);
    if (!parsed) return { kind: "unreadable" };
    // Created titles get the convention; the model does not get to invent
    // casing any more than the heuristics do.
    parsed.title = titleCase(parsed.title);
    return { kind: "parsed", result: parsed };
  } catch {
    return { kind: "unreadable" };
  }
}

// THE RULE'S LINKS SURVIVE THE MODEL (Phase 0.5, PHASE05-DESIGN.md). Behind
// memory_v1. The model may change the kind and the words; it never had the
// person or project ids (CAPTURE_SCHEMA leaves them out on purpose), so any id
// it sends is dropped and the deterministic match is put back. A note keeps
// the line as typed (the Smart Paste law) and carries the person as a
// connection; a task whose new title lost any of the typed words keeps the
// line in its Notes, so it is found by those words later. An event carries
// neither: an event write has no person or project field today.
// `inferred` names the rule fields that landed, in the leaf the database reads
// (0060: personId for a task, targetId for a note connection).
function keepRuleLinks(r: CaptureResult, e: ParsedEntity): { result: CaptureResult; inferred: string[] } {
  const out: CaptureResult = { ...r };
  delete out.personId;
  delete out.projectId;
  const inferred: string[] = [];
  if (out.kind === "task") {
    if (e.personId) { out.personId = e.personId; inferred.push("personId"); }
    if (e.projectId) { out.projectId = e.projectId; inferred.push("projectId"); }
    if (keepsEveryWord(out.title, e.raw)) delete out.notes;
    else out.notes = e.raw;
  } else if (out.kind === "note") {
    if (e.personId) { out.personId = e.personId; inferred.push("targetId"); }
    out.notes = e.body ?? e.raw;
  }
  return { result: out, inferred };
}

// Every word of the line (letters and digits, any case) is still in the title.
function keepsEveryWord(title: string, raw: string): boolean {
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const have = new Set(words(title));
  return words(raw).every((w) => have.has(w));
}

// The paste stamp. Behind memory_v1 it names the fields a rule guessed
// (Source.inferred, D3); flag off it is madeBy("paste") byte for byte, which
// about 25 exact data assertions pin. `fields` is empty whenever the reading
// that landed is not the rule's own (the model's answer, a refile that
// dropped the guessed field), because the stamp is a fact about THIS row.
function pasteStamp(fields: readonly string[], from: PasteDeps["from"] = "paste"): Source {
  const stamp = madeBy(from);
  return flagOn("memory_v1") ? withInferred(stamp, fields) : stamp;
}

// Save a paste. Returns what was created, in order, for the receipt, the
// refile chips, and undo.
//
// 2026-09-11: `saved` is filled as each entity lands, so a caller whose save
// throws on the second line still holds the first (receipt, Undo), and the
// paste is marked seen either way so a retry is flagged, not duplicated.
export async function smartPasteSave(text: string, deps: PasteDeps, saved: SavedEntity[] = []): Promise<SavedEntity[]> {
  try {
    return await saveEntities(text, deps, saved);
  } finally {
    if (saved.length) markPasteSeen(text);
  }
}

interface Reading { result: CaptureResult; ruleRead: boolean; kept: string[]; unsure?: boolean; alt?: ClockPick; by?: string }

/** What one line reads as. null: nothing is to be saved for it (it was handed back unread, or he backed out of the question). */
async function readEntity(e: ParsedEntity, deps: PasteDeps, loop: boolean, /** It is only being read: nothing is saved yet. */ planning = false): Promise<Reading | null> {
  let result: CaptureResult;
  // Whether the reading that lands is the deterministic layer's own, so
  // its inferred fields are facts about the row (pasteStamp above).
  let ruleRead = true;
  // Phase 0.5: the rule fields that survived onto a reading that is not
  // the rule's own (keepRuleLinks), so the stamp still names them.
  let kept: string[] = [];
  let unsure = false, alt: ClockPick | undefined;
  if (e.kind === "fact") {
    // The lane is closed (no strand store). Read it the way this pipeline
    // read it before Quick Add existed: a short line with no date is a
    // task, reversible with one chip.
    result = { kind: "task", title: titleCase(e.title) };
  } else if (e.kind === "decision" || e.kind === "person") {
    // The lane is closed (no store, or an ambiguous name). Read the line
    // the way this pipeline read it before these lanes existed.
    result = { kind: "task", title: titleCase(e.title) };
  } else if (e.noDay) {
    // A day no date can be put to ("February 29", "next month at noon"; noDay.ts). No day is guessed for it here or by the model: it is kept in his
    // own words, with those words in it, until he gives it one.
    result = { kind: "task", title: titleCase(e.title) };
  } else if (e.confident) {
    const kind = e.kind;
    if (e.clocks) {
      if (deps.askClock) {
        const pick = await deps.askClock(e, e.clocks);
        if (!pick) return null;
        e = withClock(e, pick);
      } else alt = e.clocks.find((c) => c.start !== (e.reminder?.time ?? e.start));
    }
    result = toCaptureResult(e, kind);
  } else {
    // PLUMB-F-05 (2026-09-05): the model used to be handed e.title, which
    // has already been Title Cased and had its date words cut out, so it was
    // asked to improve "Accounts" when the person wrote "separate 2
    // accounts". It gets the line as pasted; that is the only version of it
    // that still holds every word.
    const answer = await aiImprove(e.body ?? e.raw, deps);
    // J-01: no model answer exists and the surface does not want a guess saved. Nothing is written, and the caller says so.
    if (answer.kind === "refused" && deps.onUnread) { deps.onUnread(e.raw); return null; }
    // A CLOSE CALL IS ASKED (2026-10-31). An event is offered only when a day and a time were read, because an event
    // with no time would be a guessed schedule; otherwise the choice is between the kinds that need none.
    let keepRule = false;
    if (answer.kind === "parsed") {
      const r = answer.result;
      unsure = r.confidence === "low";
      if (deps.askKind && r.confidence === "low" && r.alternative) {
        const canEvent = !!(r.date && r.start);
        const swap = (k: "task" | "event" | "note", other: "task" | "event" | "note") => (k === "event" && !canEvent ? (other === "task" ? "note" : "task") : k);
        const first = swap(r.kind, r.alternative);
        const second = swap(r.alternative, first);
        if (first !== second) {
          const pick = await deps.askKind(e.raw, [first, second]);
          if (pick === null) return null;
          r.kind = pick;
        }
      }
      delete r.confidence;
      delete r.alternative;
    } else if (answer.kind === "unreadable" && deps.askKind) {
      // The model answered and could not be read: ask rather than file a Note by default. Task keeps the rule's read.
      const pick = await deps.askKind(e.raw, ["task", "note"]);
      if (pick === null) return null;
      keepRule = pick === "task";
    }
    // Behind memory_v1 (D11): only a model that answered and could not be
    // read makes the note; a refused or unreachable AI leaves the
    // deterministic reading standing, personId and all. Flag off, today's
    // branch byte for byte: any miss with a configured backend is the note.
    const noteInstead = !keepRule && (flagOn("memory_v1") ? answer.kind === "unreadable" : answer.kind !== "parsed" && deps.ai.available);
    if (answer.kind === "parsed") {
      result = answer.result;
      ruleRead = false;
      // Phase 0.5: the model reads the kind and the words; the rule's
      // person and project match is not its to drop.
      if (loop) ({ result, inferred: kept } = keepRuleLinks(result, e));
    } else if (noteInstead) {
      // The AI ran and still could not read it: honest note fallback,
      // paste kept verbatim. Never a guessed schedule.
      result = { kind: "note", title: e.title, notes: e.body ?? e.title };
      unsure = true;
      ruleRead = false;
      if (loop) ({ result, inferred: kept } = keepRuleLinks(result, e));
    } else {
      // No model answer exists: the deterministic guess stands (a short
      // text saved as a task is the cheapest honest read, and it is
      // reversible with one chip).
      result = toCaptureResult(e, e.kind);
    }
  }
  // An area he TYPED (#Work) is stated, so it stands over a learned rule
  // and over whatever the model answered (rule 3, 2026-10-17).
  if (e.category) result = { ...result, category: e.category };
  const filed = e.category ? { result } : await categoryFromRule(result, e.raw, deps, planning);
  return { ...filed, ruleRead, kept, unsure, ...(alt ? { alt } : {}) };
}

const cardsNamed = async (name: string, people: Pick<PeopleService, "list">) => (await people.list().catch(() => []))
  .filter((p) => p.data.name.toLowerCase() === name.toLowerCase() || p.data.name.toLowerCase().startsWith(name.toLowerCase() + " "));

/** The lanes that do not go through a reading: a fact, a decision, a person's card. */
async function laneOf(e: ParsedEntity, deps: PasteDeps): Promise<PlannedSave | null> {
  // QUICK ADD (handoff 5.0). A standing fact about the user goes straight into the genome as a told-rank strand: no AI call (a model never
  // gets to decide it heard a belief about someone), no category rules (those key on app categories, which a strand does not use), no
  // applyCapture. With no strand store the lane is closed and the line falls through to the ordinary reads: a capture is never dropped
  // because a service was missing.
  if (e.kind === "fact" && deps.strands) return { kind: "fact", title: e.title, write: { raw: e.raw, factCategory: e.factCategory ?? "values" } };
  // UP-MIND-08: the decision lane. The sentence IS the decision, verbatim, and the why stays empty because inventing a reason is how a
  // decision record stops being evidence.
  if (e.kind === "decision" && deps.decisions) return { kind: "decision", title: e.title, write: { raw: e.raw } };
  // UP-MIND-08: the person lane. It updates an existing card when exactly one contact answers to the name, and creates one when none does. Two
  // matches is an ambiguity, and this refuses rather than picking: the line falls through to the ordinary reads, where it is one chip from
  // right, which is better than the wrong person's card being edited.
  if (e.kind === "person" && e.person && deps.peopleSvc) {
    const hits = await cardsNamed(e.person.name, deps.peopleSvc);
    if (hits.length <= 1) return { kind: "person", title: personReceipt(e.person), known: hits.length === 1, write: { raw: e.raw, person: e.person } };
  }
  return null;
}

/** The parts the save would otherwise fill in on its own (the area, an event's day and time), filled in now so they can be shown. */
async function settled(r: CaptureResult, deps: PasteDeps): Promise<CaptureResult> {
  if (r.bill || r.expense) return r;
  const { category: _asked, ...rest } = r;
  const area = await areaFor(r, deps, deps.categories);
  return { ...rest, ...(area ? { category: area } : {}), ...(r.kind === "event" ? { date: r.date ?? deps.today, start: r.start ?? "09:00" } : {}) };
}

/** A line that says where it goes. C-49 (Astra, 2026-09-12): a stated destination beats a guessed one. "Remember ...", "Never ..." /
 *  "Always ...", "Decision: ..." and "... instead of ..."; each lane is closed when its store is absent, and the line then falls through to the
 *  ordinary reads, exactly as every other lane here. */
function statedPlan(text: string, deps: PasteDeps): PlannedSave | null {
  const pre = readPrefix(text), raw = text.trim();
  if (pre?.kind === "remember" && deps.strands) return { kind: "fact", title: pre.text, write: { raw, factCategory: pre.category, factType: pre.type } };
  if (pre?.kind === "rule" && deps.strands) return { kind: "fact", title: pre.text, rule: true, write: { raw, factCategory: pre.category } };
  if (pre?.kind === "decision" && deps.decisions) return { kind: "decision", title: pre.decision, write: { raw, stated: true, ...(pre.ruledOut ? { ruledOut: pre.ruledOut } : {}) } };
  return null;
}

/** One reading, as the thing it would save. */
function asPlanned(e: ParsedEntity, reading: Reading, unsure = reading.unsure): PlannedSave {
  const r = reading.result, inferred = reading.ruleRead ? e.inferred : reading.kept;
  return {
    kind: r.bill ? "bill" : r.expense ? "expense" : r.kind, title: r.title, result: r, ...(unsure ? { unsure: true } : {}), ...(reading.alt ? { alt: reading.alt } : {}), ...(reading.by ? { by: reading.by } : {}),
    write: { raw: e.raw, ...(e.heading ? { details: e.heading } : {}), ...(inferred.length ? { inferred: [...inferred] } : {}), ...(e.personChoices ? { personChoices: e.personChoices } : {}) },
  };
}

/**
 * Writes one planned thing, exactly as it was read, and adds it to `saved`. "refused": its own store would not take it (the Brain is full, a
 * bill already in Money), and the caller's `onFactRefused` or `onBillNote` has been told why.
 */
export async function writePlanned(p: PlannedSave, deps: PasteDeps, saved: SavedEntity[]): Promise<"saved" | "refused"> {
  const w: PlannedWrite = p.write ?? { raw: p.title };
  const as = w.id ? [w.id] as const : [];
  // Our own id is there already: an earlier try landed and its answer was lost. That is this very thing, saved.
  const once = async (make: () => Promise<string | null>): Promise<string | null> => {
    try { return await make(); } catch (e) { if (w.id && isDuplicateKey(e)) return w.id; throw e; }
  };
  const done = (s: SavedEntity): "saved" => {
    saved.push(s);
    // Recent Captures opens a task, event, note or fact; a bill is opened in Money, which that strip has no door to, so it is not listed there.
    if (s.kind !== "bill" && s.kind !== "expense") recordCapture({ id: s.id, kind: s.kind, title: s.title, ts: Date.now() });
    return "saved";
  };
  if (p.kind === "fact") {
    const cat = w.factCategory ?? "values";
    // Handed on only as far as it goes, so an ordinary fact is written with exactly the call it always was.
    const id = await once(() => p.rule
      ? w.id ? deps.strands!.add(p.title, cat, deps.today, "rule", undefined, undefined, w.id) : deps.strands!.add(p.title, cat, deps.today, "rule")
      : w.id ? deps.strands!.add(p.title, cat, deps.today, "influence", w.factType, undefined, w.id)
        : w.factType ? deps.strands!.add(p.title, cat, deps.today, "influence", w.factType) : deps.strands!.add(p.title, cat, deps.today));
    // add() returns null when the genome or the category is at its cap. That is a real refusal with a real reason, so it must not silently
    // become a task: the caller says so on the receipt.
    if (!id) { deps.onFactRefused?.(p.title); return "refused"; }
    return done({ id, kind: "fact", title: p.title, factCategory: cat, ...(w.factType ? { factType: w.factType } : {}), ...(p.rule ? { rule: true } : {}), raw: w.raw });
  }
  if (p.kind === "decision") {
    const id = await once(() => deps.decisions!.create({
      decision: p.title, ...(w.ruledOut ? { ruledOut: w.ruledOut } : {}),
      ...(w.stated ? { source: { kind: "manual" as const, at: new Date().toISOString() } } : {}),
    }, ...as));
    return id ? done({ id, kind: "decision", title: p.title, raw: w.raw }) : "refused";
  }
  if (p.kind === "person") {
    const line = w.person!;
    const hits = await cardsNamed(line.name, deps.peopleSvc!);
    if (hits.length > 1) return "refused";
    const before = hits[0];
    // 2026-09-11: a note is ADDED to the card, never swapped in: "Mike works at Acme" used to wipe "Allergic to nuts; kids Ava, Leo".
    const priorNotes = before?.data.notes ?? "";
    const notes = !priorNotes ? line.value
      : priorNotes.split("\n").some((l) => l.trim() === line.value) ? priorNotes
        : `${priorNotes}\n${line.value}`;
    const patch = line.field === "relationship" ? { relationship: line.value }
      : line.field === "phone" ? { phone: line.value }
        : line.field === "email" ? { email: line.value }
          : line.field === "birthday" ? { birthday: line.value }
            : line.field === "name" ? {} : { notes };
    const id = before
      ? (line.field === "name" || await deps.peopleSvc!.update(before.id, patch) ? before.id : null)
      : await once(() => deps.peopleSvc!.create({ name: line.name, group: "contacts", ...patch }, ...as));
    if (!id) return "refused";
    return done({
      id, kind: "person", title: p.title, raw: w.raw,
      ...(before ? { priorPerson: before.data, personKeys: Object.keys(patch) as (keyof PersonData)[] } : {}),
    });
  }
  const result = p.result!, loop = flagOn("memory_v1"), inferred = w.inferred ?? [];
  const billFor = [
    deps.people?.find((x) => x.id === result.personId)?.name,
    deps.projects?.find((x) => x.id === result.projectId)?.title,
  ].filter(Boolean).join(", ");
  const personName = deps.people?.find((x) => x.id === result.personId)?.name;
  let applied: Awaited<ReturnType<typeof applyCapture>>;
  try {
    applied = await applyCapture(result, deps, deps.categories, deps.today, pasteStamp(inferred, deps.from), billFor,
      loop ? { ...(personName ? { personName } : {}), ...(result.kind === "task" && (w.details ?? result.notes) ? { taskNotes: w.details ?? result.notes } : {}), ...(result.kind === "event" && w.details ? { eventNotes: w.details } : {}) }
        : w.details && result.kind === "task" ? { taskNotes: w.details } : w.details && result.kind === "event" ? { eventNotes: w.details } : undefined, ...as);
  } catch (e) {
    if (!w.id || !isDuplicateKey(e)) throw e;
    applied = { id: w.id, kind: result.bill ? "bill" : result.expense ? "expense" : result.kind };
  }
  const { id } = applied;
  if (applied.note) deps.onBillNote?.(applied.note);
  if (!id) return "refused";
  // The rule that chose where it went is told now that something is saved by it, once ever (rules/types.ts).
  if (p.by && deps.rules) try { const rule = await deps.rules.resolve("capture.category", p.by); if (rule) await deps.rules.announceIfFirstUse(rule); } catch { /* it is listed under What It Remembers either way */ }
  const isBill = applied.kind === "bill";
  return done({
    id,
    kind: isBill ? "bill" : applied.kind === "expense" ? "expense" : result.kind,
    title: result.title,
    ...(result.date ? { date: result.date } : {}),
    ...(result.start ? { start: result.start } : {}),
    ...(result.end ? { end: result.end } : {}),
    ...(result.category ? { category: result.category } : {}),
    // UP-CORE-01: the extra reads, for the receipt. personChoices comes off the parse rather than the result: nobody was filed, which is the
    // whole point of it reaching the receipt. A bill's receipt shows the repeat only if the ledger kept it.
    ...(isBill ? (billRecurrenceOf(result.recurrence) ? { recurrence: result.recurrence! } : {}) : result.recurrence ? { recurrence: result.recurrence } : {}),
    ...(result.days ? { days: result.days } : {}),
    ...(result.reminder ? { reminder: result.reminder } : {}),
    ...(result.bill ? { bill: result.bill } : {}),
    ...(result.expense ? { expense: result.expense } : {}),
    ...(result.personId ? { personId: result.personId } : {}),
    ...(w.personChoices ? { personChoices: w.personChoices } : {}),
    ...(result.projectId ? { projectId: result.projectId } : {}),
    ...(inferred.length ? { inferred } : {}),
    raw: w.raw,
  });
}

/** What he already has on his calendar, by name and start. A calendar that cannot be read teaches nothing this time. */
export async function usualTimes(schedule: Pick<ScheduleService, "listEvents">): Promise<{ title: string; start: string }[]> {
  try { return (await schedule.listEvents()).map((e) => ({ title: e.data.title, start: e.data.start })); } catch { return []; }
}

/** What a line of his is read with: his areas and people, his own times and his morning, and the clock. One context, whoever reads the line. */
export async function contextFor(deps: Pick<PasteDeps, "people" | "projects" | "categories" | "schedule" | "today">): Promise<CaptureContext> {
  return {
    people: deps.people, projects: deps.projects,
    // The areas a #tag can name (rule 3, 2026-10-17).
    categories: deps.categories.map((c) => ({ id: c.id, name: c.data.name })),
    ...(flagOn("memory_v1") ? { followUp: true } : {}),
    // "Remind me tomorrow morning" means his morning (the speech box, 2026-10-31).
    morning: morningTime(),
    // His own calendar settles an hour he said with no AM or PM: "practice at 6" is his evening practice.
    habit: await usualTimes(deps.schedule),
    ...nowFor(deps.today),
  };
}

/** An hour that is not there the night the clocks change is the one it comes to (when.ts, hourThere). One that repeats keeps its hour for all the other nights. */
function onTheClock(e: ParsedEntity): ParsedEntity {
  const r = e.reminder, day = r?.startDate ?? e.date, at = (t: string) => (day && /^\d{2}:\d{2}$/.test(t) ? hourThere(day, t) : t);
  if (r?.time && r.repeat?.kind === "once" && at(r.time) !== r.time) return { ...e, reminder: { ...r, time: at(r.time) } };
  return e.kind === "event" && e.start && !e.allDay && !e.recurrence && at(e.start) !== e.start ? { ...e, start: at(e.start) } : e;
}

/** One thing already read from his words, as it would be saved. Nothing is written and no model is asked: the caller knows whether it is sure. */
export async function plannedFor(e_: ParsedEntity, deps: PasteDeps): Promise<PlannedSave | null> {
  const e = onTheClock(e_);
  const stated = statedPlan(e.raw, deps), lane = stated ?? await laneOf(e, deps);
  if (lane) return lane;
  const reading = await readEntity({ ...e, confident: true }, deps, flagOn("memory_v1"), true);
  if (!reading) return null;
  reading.result = await settled(reading.result, deps);
  return pastMidnight(e, asPlanned(e, reading, reading.result.kind === "event" && !(e.date && (e.start || e.allDay))), deps.today ?? e.date ?? "");
}

/** "Game Friday 10pm to 1am": an event has one day here, so its end does not go on the clock. It goes on the event in words, and is on the receipt. */
function pastMidnight(e: ParsedEntity, p: PlannedSave, today: string): PlannedSave {
  const r = p.result, late = p.kind === "event" && r?.start && !r.end && !e.allDay ? readWhen(normalizeSpoken(e.raw).toLowerCase(), today).time?.late : undefined;
  if (!late) return p;
  const says = `Ends at ${fmtTime(late).time} ${fmtTime(late).ap}`;
  return { ...p, write: { raw: e.raw, ...p.write, details: p.write?.details ? `${says}\n${p.write.details}` : says } };
}

async function saveEntities(text: string, deps: PasteDeps, saved: SavedEntity[]): Promise<SavedEntity[]> {
  const stated = statedPlan(text, deps);
  if (stated) {
    if (deps.confirm && !await deps.confirm([stated])) return saved;
    // A decision its own store would not take goes on to the ordinary reads; a full Brain has already said so.
    if (await writePlanned(stated, deps, saved) === "saved" || stated.kind === "fact") return saved;
  }
  const loop = flagOn("memory_v1");
  const { entities } = parsePaste(text, deps.today, await contextFor(deps));
  // Read everything, show it, and only then write it, from the same readings that were shown.
  if (deps.confirm) {
    const plan: PlannedSave[] = [];
    for (const e of entities) {
      const lane = await laneOf(e, deps);
      if (lane) { plan.push(lane); continue; }
      const reading = await readEntity(e, deps, loop, true);
      if (!reading) continue;
      const unsure = reading.unsure || (reading.result.kind === "event" && !(reading.result.date && reading.result.start));
      reading.result = await settled(reading.result, deps);
      plan.push(asPlanned(e, reading, unsure));
    }
    // Money refuses out loud when it is not here; there is nothing to approve.
    const open = (p: PlannedSave) => !(p.kind === "bill" && !deps.ledger) && !(p.kind === "expense" && !deps.tracker);
    const shown = plan.filter(open);
    if (shown.length && !await deps.confirm(shown)) return saved;
    for (const p of plan) await writePlanned(p, deps, saved);
    return saved;
  }
  for (const e of entities) {
    const lane = await laneOf(e, deps);
    // A lane whose own store would not take it goes on to the ordinary reads, except a full Brain, which has already said so.
    if (lane && (await writePlanned(lane, deps, saved) === "saved" || lane.kind === "fact")) continue;
    const reading = await readEntity(e, deps, loop);
    if (reading) await writePlanned(asPlanned(e, reading), deps, saved);
  }
  return saved;
}

// Undo one created entity: the record disappears entirely.
export async function undoSaved(
  s: SavedEntity,
  deps: Pick<PasteDeps, "tasks" | "schedule" | "notes" | "strands" | "decisions" | "peopleSvc" | "ledger" | "tracker">,
): Promise<void> {
  // A payment filed in the tracker is deleted from the tracker.
  if (s.kind === "expense") {
    await deps.tracker?.removeTx(s.id);
    return;
  }
  // A bill filed in Money comes back out of Money (never through the task door).
  if (s.kind === "bill") {
    await deps.ledger?.removeBill(s.id);
    return;
  }
  // UP-MIND-08: a decision record is removed outright. A person's card is
  // PUT BACK to what it held: the card almost always existed before the
  // sentence, and deleting a contact because one field was typed wrong
  // would be the most expensive undo in the app.
  if (s.kind === "decision") {
    await deps.decisions?.remove(s.id);
    return;
  }
  if (s.kind === "person") {
    if (!deps.peopleSvc) return;
    if (s.priorPerson) {
      // 2026-09-11: update() merges, so a field the card did not have is
      // cleared explicitly (undefined is the store's "remove", patch.ts).
      const prior = s.priorPerson;
      const cleared = Object.fromEntries((s.personKeys ?? []).filter((k) => prior[k] === undefined).map((k) => [k, undefined]));
      await deps.peopleSvc.update(s.id, { ...prior, ...cleared });
    } else await deps.peopleSvc.remove(s.id);
    return;
  }
  if (s.kind === "fact") {
    // remove() takes the strand so it can emit a correction event for a
    // WATCHED one; a told strand emits nothing. Looked up through list()
    // rather than adding a delete-by-id door to the service: the genome is
    // small, and one fewer way to delete a fact is the right trade.
    const hit = (await deps.strands?.list())?.find((x) => x.id === s.id);
    if (hit) await deps.strands!.remove(hit);
    return;
  }
  if (s.kind === "task") await deps.tasks.deleteTask(s.id);
  else if (s.kind === "event") await deps.schedule.deleteEvent(s.id);
  else await deps.notes.deleteNote(s.id);
}

// Refile to another kind: recreate as the target kind with the same facts and
// the same paste provenance, then delete the created record. Returns the new
// entity for the receipt to keep tracking, or null when the target lane
// REFUSED (a full Brain, or no Brain at all), in which case the original is
// exactly where it was.
//
// SHELL-F-02 (2026-09-05): this used to delete first and create second, so a
// refusal from strands.add (twelve per bucket) left the person with nothing:
// the task gone from Tasks, no strand in the Brain, and a Recent Captures row
// that opened nothing. The target is now written before the original is
// touched; a refusal costs nothing and a null return means "refused", never
// "half done".
export async function refileSaved(
  s: SavedEntity,
  toKind: SavedEntity["kind"],
  deps: PasteDeps,
): Promise<SavedEntity | null> {
  if (toKind === s.kind) return s;
  // UP-MIND-08 (2026-09-05): neither of the two new kinds is a refile
  // TARGET. A decision record needs a decision, a person's card needs a
  // name and a field, and neither can be conjured from a task title; the
  // chips never offer them (QuickCapture's KINDS), and this refuses rather
  // than half-writing one if a future caller asks.
  if (toKind === "decision" || toKind === "person") return null;
  // A bill is Money's and never becomes a task, an event or a note by a chip,
  // and nothing is refiled INTO Money from here (ledger hard rule 1).
  if (toKind === "bill" || s.kind === "bill" || toKind === "expense" || s.kind === "expense") return null;
  // Refiling one AWAY is the ordinary path: the target is created first and
  // the original removed after (SHELL-F-02's order), which undoSaved
  // already handles for both kinds.
  let next: SavedEntity;
  // Refiling INTO the Brain: the sentence becomes a told-rank strand. The
  // category comes from the same classifier the lane uses, so a line the
  // shapes did not match still gets a sensible bucket rather than none.
  if (toKind === "fact") {
    if (!deps.strands) return null;
    const cat = selfFact(s.raw ?? s.title)?.category ?? "values";
    const id = await deps.strands.add(s.raw ?? s.title, cat, deps.today);
    if (!id) return null;
    next = { ...s, id, kind: "fact", factCategory: cat };
  } else {
    // 2026-09-11: a person capture's title is the receipt ("Saved Sarah's
    // number") and the card edit is undone below, so the line as pasted is
    // what has to land, or the number itself is lost.
    const text = s.kind === "person" ? (s.raw ?? s.title) : s.title;
    // Phase 0.5 (behind memory_v1): the person rides a refile between a task
    // and a note (a note holds it as a connection), and the project rides to
    // a task. An event holds neither, as before.
    const loop = flagOn("memory_v1");
    // A note holds the person only as a named connection, so a person the
    // list no longer has is not carried onto a note.
    const personName = loop && s.personId ? deps.people?.find((p) => p.id === s.personId)?.name : undefined;
    const person = loop && s.personId && (toKind === "task" || (toKind === "note" && personName)) ? s.personId : undefined;
    const project = loop && s.projectId && toKind === "task" ? s.projectId : undefined;
    // The line as typed is the body only for a record that line made; a
    // fact's or a decision's raw carries its prefix word.
    const typed = s.kind === "task" || s.kind === "event" || s.kind === "note" ? (s.raw ?? text) : text;
    const result: CaptureResult = {
      kind: toKind,
      title: s.kind === "person" ? titleCase(text) : text,
      ...(s.date ? { date: s.date } : {}),
      ...(s.start ? { start: s.start } : {}),
      ...(toKind === "note" ? { notes: loop ? typed : text } : {}),
      ...(person ? { personId: person } : {}),
      ...(project ? { projectId: project } : {}),
    };
    // The copy keeps only the guesses it still carries: flag off a refile
    // drops the person and project, and keeps the date, so "date" survives and
    // "personId" does not. Flag off, pasteStamp is madeBy("paste") as before.
    // A person guessed onto a task is a connection's targetId on a note, and
    // back again (the leaf 0060 reads).
    const leaf = (f: string) => (toKind === "note" && f === "personId" ? "targetId" : toKind === "task" && f === "targetId" ? "personId" : f);
    const kept = (s.inferred ?? []).map(leaf).filter((f) => f in result || (f === "targetId" && !!person));
    const { id } = await applyCapture(result, deps, deps.categories, deps.today, pasteStamp(kept, deps.from), undefined,
      person && personName ? { personName } : undefined);
    if (!id) return null;
    next = { ...s, id, kind: toKind, title: result.title, ...(kept.length ? { inferred: kept } : {}) };
    if (!kept.length) delete next.inferred;
    if (loop && !person) delete next.personId;
    if (loop && !project) delete next.projectId;
  }
  try {
    await undoSaved(s, deps);
  } catch (e) {
    // The target landed but the original would not go. Take the copy back
    // so the person is not left with two, then let the caller's guard say
    // "couldn't save" about the one thing that is still there.
    try { await undoSaved(next, deps); } catch { /* the original still stands; the receipt keeps tracking it */ }
    throw e;
  }
  if (next.kind !== "bill" && next.kind !== "expense") recordCapture({ id: next.id, kind: next.kind, title: next.title, ts: Date.now() });
  return next;
}

// Refile to another category, in place.
export async function recategorizeSaved(
  s: SavedEntity,
  categoryId: string,
  deps: Pick<PasteDeps, "tasks" | "schedule" | "notes">,
): Promise<void> {
  if (s.kind === "bill" || s.kind === "expense") return; // Money's records have no area
  if (s.kind === "task") await deps.tasks.setCategory(s.id, categoryId);
  else if (s.kind === "event") await deps.schedule.editCategory(s.id, categoryId);
  else await deps.notes.setCategory(s.id, categoryId);
}

// A fact's bucket, changed on the receipt (S4-Q22): selfFact.ts's own words
// are "the category is a guess, and it says so... the receipt renders the
// category with chips to change it, same as every other capture" -- true of
// every other capture and, until this, not of a fact. Returns false rather
// than throwing when the target bucket is already at its cap, since that is
// a real, expected outcome the caller has to say something honest about,
// not a write failure.
export async function recategorizeFact(
  s: SavedEntity,
  category: StrandCategory,
  deps: Pick<PasteDeps, "strands">,
): Promise<boolean> {
  if (!deps.strands) return false;
  const hit = (await deps.strands.list()).find((x) => x.id === s.id);
  if (!hit) return false;
  return deps.strands.recategorize(hit, category);
}
