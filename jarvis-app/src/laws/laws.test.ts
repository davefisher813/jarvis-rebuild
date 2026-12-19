import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { posix } from "node:path";
import { reachOf } from "../bigger/reach";
import { healthOf, measureState } from "../bigger/measure";
import { repetitionsLine, countEnactment, MIN_TO_SHOW } from "../tasks/automaticity";
import { readiness } from "../brain/readiness";
import {
  MIN_COMPLETIONS, MIN_SLIPS_LEADER, MIN_PLAN_PICKS, MIN_PERSON_HANDLED,
  deriveAll, deriveCompletionWindow, deriveSlipCategory, derivePlanRate,
  deriveCompletionNoBand, deriveSlipNoLeader, SLIP_LEAD_RATIO,
} from "../brain/derive";
import { NO_PATTERN_TWIN, type DerivationKey } from "../brain/strands/types";
import { planningPatternObservation } from "../today/planningPatterns";
import { setCategoryRegistry } from "../shared/categories";
import { stepsOf, hasUnfinishedSteps } from "../shared/StepCount";
import type { TaskData } from "../notes/types";
import type { WindowRow } from "../brain/window";
import { TAP_RED, ANY_RED, isJarvisRedLight } from "./reds";
import { isSentenceSurface } from "./sentenceCase";

// THE LAWS, AS TESTS.
//
// Every rule in this file was learned by shipping a violation of it and having
// Dave find it on his phone. A rule that lives only in a document decays the
// moment someone is moving fast; a rule that fails the suite cannot.
//
// Adding a law here is cheap and permanent. When a new one is agreed, write it
// as a check in this file in the same session, not "later".

// Forward slashes on every OS (2026-09-11, Dave: "fix everything you can").
// The checks below compare paths to literals like "/bench/" and
// "tasks/filters.ts"; on Windows the native join produced backslashes, so 25
// laws failed there while passing on CI. posix.join is the same function on
// Linux, so nothing any law checks has changed.
const { join } = posix;
const SRC = join(process.cwd().replace(/\\/g, "/"), "src");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const ALL = walk(SRC);
const isTest = (f: string) => /\.test\.(ts|tsx)$/.test(f);
const isBench = (f: string) => f.includes("/bench/") || f.includes("/testpanel/");
const COMPONENTS = ALL.filter((f) => f.endsWith(".tsx") && !isTest(f) && !isBench(f));
const SOURCES = ALL.filter((f) => /\.(ts|tsx)$/.test(f) && !isTest(f) && !isBench(f));
const CSS = ALL.filter((f) => f.endsWith(".css")).map((f) => readFileSync(f, "utf8")).join("\n");

const read = (f: string) => readFileSync(f, "utf8");
const rel = (f: string) => f.slice(SRC.length + 1);

// THE CASING SWEEP'S REACH (AMENDED 2026-09-26, Batch 1 casing). The whole
// rule (§H2: every line the app writes is Title Case, units spelled "Min",
// estimates "About") was swept across the app in three passes, because
// other builders were still in some paths when each pass ran. The clauses
// that enforce it were scoped to what the passes so far had swept; the
// last pass emptied SECOND_PASS and the clauses reach everything. Do not
// add to this list: a path here is a path the rule does not hold on.
// EMPTIED 2026-09-27 (casing sweep 3, the last pass): the clauses reach
// every path now, and nothing may be added back.
const SECOND_PASS: string[] = [];
const swept = (r: string) => !SECOND_PASS.some((p) => r.startsWith(p)) && !isSentenceSurface(r);
// ruled.css alone: the skin every card wears, and the only place a row is
// made transparent, so it is the only place a swipe reveal has to be hidden.
const RULED = readFileSync(join(SRC, "styles/ruled.css"), "utf8");

describe("LAW: no em dashes, anywhere", () => {
  // Cost: three separate sweeps missed these, because they hide as an em dash
  // escapes and because truncated grep output lies.
  it("no literal em dash in any source file", () => {
    const hits = SOURCES.filter((f) => read(f).includes("\u2014")).map(rel);
    expect(hits).toEqual([]);
  });

  it("no escaped em dash in any string we render", () => {
    // Two legitimate uses, and both of them are about SOMEBODY ELSE'S text.
    //
    //   ai/suggestions.ts is the scrubber that REMOVES them from what the
    //   model writes, because model output is the app talking.
    //
    //   connections/google/decode.ts is the HTML entity table. &mdash; in a
    //   sender's email is that sender's punctuation, and rewriting it would
    //   be misquoting them. The law is about the app's own prose; quoted mail
    //   is not the app's prose. (2026-08-25)
    const allowed = ["ai/suggestions.ts", "connections/google/decode.ts"];
    const hits = SOURCES
      .filter((f) => !allowed.includes(rel(f)) && /\\u2014/.test(read(f)))
      .map(rel);
    expect(hits).toEqual([]);
  });

  it("every AI parse function scrubs its output", () => {
    // A style rule enforced only by the prompt is not enforced. Anything the
    // model writes that a human reads or sends passes through noDashes at its
    // parse point, so a new caller cannot forget.
    const parsers = ["messages/triage.ts", "messages/brief.ts", "messages/commitments.ts", "messages/deck.ts"];
    for (const p of parsers) {
      const src = read(join(SRC, p));
      expect(src, p + " must import noDashes").toContain("noDashes");
    }
  });
});

describe("LAW: every class has CSS behind it", () => {
  // Cost: `nav-act` sat on four nav buttons for a whole session with no
  // stylesheet rule anywhere. Nothing errors. The icons simply never got
  // their size.
  it("no className is used that no stylesheet defines", () => {
    const defined = new Set(Array.from(CSS.matchAll(/\.([a-z][a-z0-9-]{2,})/g), (m) => m[1]!));
    const used = new Map<string, string>();
    for (const f of COMPONENTS) {
      for (const m of read(f).matchAll(/className=["`{]([^"`}]*)/g)) {
        for (const c of m[1]!.split(/[\s+"']+/)) {
          const t = c.trim();
          if (/^[a-z][a-z0-9-]{3,}$/.test(t) && !defined.has(t)) used.set(t, rel(f));
        }
      }
    }
    expect(Object.fromEntries(used)).toEqual({});
  });
});

// NO MILITARY TIME ON SCREEN (Dave 2026-08-22: "reminders are rendering in
// military time"). Every surface but one ran its HH:MM through fmtTime; the
// reminders strip printed the stored string raw, so 9 PM meds read "21:00".
// A time that reaches the screen goes through the formatter.
describe("LAW: clock times are 12-hour", () => {
  it("no component renders a raw stored time string", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      // {x.time} rendered directly, without fmtTime around it. fmtTime's own
      // output is {t.time}/{t.ap} where t = fmtTime(...), which is fine, so
      // the check is for a time field on a DATA object reaching JSX bare.
      for (const m of src.matchAll(/\{(\w+)\.time\}/g)) {
        const varName = m[1]!;
        // The declaration only has to REACH fmtTime, not start with it:
        // `const endT = e.data.end ? fmtTime(e.data.end) : null` is correct
        // and a stricter pattern flagged it as a violation.
        const decl = new RegExp("(const|let)\\s+" + varName + "\\s*=[^;\\n]*", "g");
        const declared = [...src.matchAll(decl)].some((d) => d[0].includes("fmtTime("));
        if (!declared) bad.push(rel(f) + ": {" + varName + ".time}");
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("LAW: no inline styles", () => {
  // Tokens only. Two legitimate exceptions, both the same idea: a runtime
  // NUMBER the CSS cannot know. Live geometry (a drag position), and a
  // custom property ("--x") that a stylesheet rule consumes: the Sweep's
  // countdown ring passes its arc angle this way (2026-08-25), and the
  // paint itself stays in CSS where the tokens are. An inline style that
  // sets a real CSS property by name is still the violation this law was
  // written for.
  it("style={{ }} appears only for dynamic geometry or a custom property", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      read(f).split("\n").forEach((line, i) => {
        if (!/style=\{\{/.test(line)) return;
        if (/transform|left:|top:|width:|height:/.test(line)) return; // geometry
        if (/style=\{\{\s*"--[a-z-]+":/.test(line)) return; // custom property only
        bad.push(rel(f) + ":" + (i + 1));
      });
    }
    expect(bad).toEqual([]);
  });
});

describe("LAW: Apple HIG casing", () => {
  // "as" joined 2026-09-02 (Show as Sent): a preposition, lowercase mid-title by the same style.
  const SMALL = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"]);
  const titleCased = (t: string) => {
    const words = t.split(/\s+/).filter(Boolean);
    return words.every((w, i) =>
      !/^[a-z]/.test(w) || (i > 0 && i < words.length - 1 && SMALL.has(w.toLowerCase())));
  };

  // A LINE STARTS WITH A CAPITAL (Dave 2026-09-11: "title case isn't being
  // applied in the subtext in the now pill. 'until' should be capitalized.
  // Make sure the rules are in place and being followed").
  //
  // The Now card was slicing a SENTENCE in half and rendering the tail as its
  // own line, so "In: Gym until 11:30 AM" became a title and a meta line
  // reading "until 11:30 AM" -- correct inside a sentence, wrong as the first
  // word of a line. The fix was to stop parsing prose at the render site, and
  // this is the rule that keeps it fixed: a component may not cut a display
  // string apart and print the pieces. Producers hand over the pieces.
  it("no component slices a sentence and renders the tail as its own line", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      // `x.slice(at + 1)` / `x.slice(i + 7)` straight into JSX, where `at`
      // came from an indexOf on a space-padded word. The shape, not the name.
      for (const m of src.matchAll(/(\w+)\.(?:lastIndexOf|indexOf)\(\s*["'`]\s[a-z]/g)) {
        bad.push(rel(f) + ": splits " + m[1] + " on a mid-sentence word");
      }
    }
    expect(bad, "hand the halves down from the producer instead").toEqual([]);
  });

  // And the two halves the Now card actually renders are written as lines.
  it("nowContext hands down head and tail, each capitalised", () => {
    const src = read(join(SRC, "today/nowContext.ts"));
    expect(src, "the producer declares both halves").toMatch(/head: string \| null;\s*\n\s*tail: string \| null;/);
    // Every literal assigned to head/tail opens with a capital or a number.
    for (const m of src.matchAll(/\b(?:head|tail): `([^`]*)`/g)) {
      const t = m[1]!;
      expect(t, "a line starts with a capital: " + t).toMatch(/^(\$\{|[A-Z0-9])/);
    }
  });

  it("nav titles and section titles are Title Case", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      for (const cls of ["nav-title", "nav-large", "sec-title"]) {
        for (const m of src.matchAll(new RegExp('className="' + cls + '"[^>]*>\\s*([^<>{}\\n]{3,50}?)\\s*<', "g"))) {
          const t = m[1]!.trim();
          if (t.split(/\s+/).length > 1 && !titleCased(t)) bad.push(rel(f) + ": " + t);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  // Catalog V3.1 (Dave 2026-08-18): Title Case EVERYWHERE. Row names, library
  // rows, empty-state titles, field labels, tip titles, and button labels all
  // join the law. Only pure literals are checkable statically; dynamic content
  // is the user's words and exempt by nature.
  it("row names, labels, empty titles, and buttons are Title Case", () => {
    // Exemptions, each principled: onboarding is a conversational surface
    // (sentence case by catalog); interrogative strings are talk wherever
    // they appear; brand words carry their own casing.
    const TALK_FILES = new Set(["onboarding/OnboardingFlow.tsx"]);
    // WHOSE VOICE IS THE BUTTON IN? (Dave 2026-08-25, ruling on the 21
    // buttons this law had never actually been enforced against.)
    //
    // Widening the regex above (it used to stop at the `>` inside an arrow
    // function, so every button with an onClick was invisible) surfaced 21
    // sentence-case labels. Reading them in context showed the law was
    // missing a distinction, not that 21 screens were wrong:
    //
    //   The APP naming an action gets Title Case. "Mute This Thread",
    //   "Use Next Free Slot", "Turn Into Heading". Twelve of these; all
    //   fixed, so none appear below.
    //
    //   A button written in the USER's voice does not. Title Case makes a
    //   person's own words read like a filing cabinet, and the app is
    //   putting these words in his mouth: "It Pays Itself" is absurd sat
    //   next to "Off", and "No Thanks" is not how anybody declines.
    //
    // Two shapes speak in the user's voice, and only two:
    //
    //   SEGMENTED VALUES answer the field label above them. Autopay ->
    //   "I pay it" / "It pays itself". This one is categorical, so it is
    //   exempted by CLASS: a .seg option is always an answer.
    //
    //   DECLINES sit beside a Title Case primary and refuse it. "Clear
    //   Noise Automatically From Now On" / "Keep it manual". Class cannot
    //   decide this one, because .quiet-action also carries commands
    //   ("Show All Mail Instead" is an escape hatch, not a decline), so
    //   these are named. Nine of them, and the list should not grow: a new
    //   entry means somebody wrote copy in the user's voice, which is worth
    //   a moment's thought rather than an automatic exemption.
    const USER_VOICE = new Set([
      "Leave them", "Yes, file them", "No thanks", "Keep it manual",
      "No, move out", "Leave it scheduled",
      // E-09 (2026-09-12): the batch-unsubscribe offer's yes, in the same
      // voice as "Yes, file them" beside it, split by what the yes does.
      "Yes, end them", "Yes, do both",
      // E-25 (2026-09-12): the Continue Your Reply offer's no.
      "Throw it away",
      // START NOW (2026-09-16): the two ways out of the working surface.
      // Both are the person talking about their own situation, sat under a
      // Title Case primary that is the app naming its action. "Something's
      // in the way" is deliberately about the SITUATION and not the person:
      // it is the honest opposite of the "I'm Overwhelmed" shape the law
      // below outlawed, which is why it reads as a door rather than a
      // confession.
      "Make this smaller", "Something\u2019s in the way",
    ]);
    const BRAND = /^(iCloud|iPhone|iPad|iOS|iMessage|macOS)$/;
    // AMENDED 2026-09-26 (Batch 1 casing): a unit is a word, and takes the
    // capital every other word takes ("45 Min", "20 Lb"; §T.3 superseded).
    // Its lowercase allowance on the unswept paths went with the last pass
    // (casing sweep 3, 2026-09-27): nowhere is "45 min" a title now.
    // THE LAW ONLY EVER LOOKED ONE WAY (Dave 2026-09-03, pics 2 and 4:
    // "more title case issues"). Every check above asks whether a word is
    // capitalised ENOUGH, so a small word capitalised mid-title -- "Point
    // At It", "Take This To The Doctor", "Add To Today" -- sailed through
    // every one of them. That is not a rare slip: the sweep this law was
    // written for (commit cc0d5bb) explicitly fixed "Add To Today" to "Add
    // to Today", and it drifted straight back, because nothing failed when
    // it did. 26 strings had accumulated by the time Dave caught them by
    // eye, most of them on the health screens, which had never been read
    // by a law at all.
    //
    // Scoped deliberately: only strings that already READ as Title Case
    // (every non-small word capitalised) are judged, so sentence-case copy
    // and the user's own words are untouched. First and last word are
    // always allowed their capital, which is the rule Apple states.
    const overCapped = (t: string) => {
      const words = t.split(/\s+/).filter(Boolean);
      if (words.length < 3) return [];
      const big = words.filter((w) => !SMALL.has(w.toLowerCase()));
      if (big.length === 0 || !big.every((w) => /^[A-Z]/.test(w))) return [];
      return words.filter((w, i) => i > 0 && i < words.length - 1
        && SMALL.has(w.toLowerCase()) && /^[A-Z]/.test(w));
    };
    const passes = (t: string) => {
      if (t.includes("?")) return true; // interrogative talk
      const words = t.split(/\s+/).filter(Boolean);
      if (overCapped(t).length > 0) return false;
      return words.every((w, i) =>
        BRAND.test(w.replace(/[^A-Za-z]/g, "")) || !/^[a-z]/.test(w) ||
        (i > 0 && i < words.length - 1 && SMALL.has(w.toLowerCase())));
    };
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      if (TALK_FILES.has(rel(f))) continue;
      const src = read(f);
      // Apple Music casing EVERYWHERE (Dave 2026-08-18): section heads (sh2
      // "t" spans), library names, fold heads, day dividers, and chips join
      // the scan alongside the original set.
      // AMENDED 2026-09-26 (R10): "msg-fold-head" came off the roster. The
      // mail fold heads became `.sh2 .t` that day and the class left the
      // markup and the sheets, so its entry scanned for nothing; the heads
      // are still scanned, under "t".
      for (const cls of ["conn-name", "lib-name", "empty-title", "input-label", "tip-title", "restore-title", "promo-title", "t", "sec-title", "day-divide", "chip"]) {
        for (const m of src.matchAll(new RegExp('className="' + cls + '(?: [a-z-]+)*"[^>]*>\\s*([^<>{}\\n]{3,60}?)\\s*<', "g"))) {
          const t = m[1]!.trim();
          if (t.split(/\s+/).length > 1 && !passes(t)) bad.push(rel(f) + " [" + cls + "]: " + t);
        }
      }
      // `[^>]*` used to close the opening tag here, which meant any button
      // carrying an arrow function was invisible to this law: the `>` in
      // `=>` ended the match early. Caught 2026-08-25 when "Open early"
      // shipped past it on `onClick={() => setPeeked(true)}`. A law with a
      // hole that the newest code falls straight through is not a law.
      // `[\s\S]*?` is safe because buttons do not nest and the body is
      // still barred from containing `<`.
      for (const m of src.matchAll(/<button\b[\s\S]*?>\s*([A-Za-z][^<>{}\n]{2,40}?)\s*<\/button>/g)) {
        const t = m[1]!.trim();
        // Dave's selected Quiet Conversation labels (catalog Revision 4, 18 Dec 2026).
        if (rel(f) === "today/QuietHome.tsx" && ["See permissions ↗", "See full day", "Not now"].includes(t)) continue;
        if (USER_VOICE.has(t)) continue;
        // A segmented option is always an answer to the field label above
        // it, so its voice is the user's by construction.
        if (/className=\{?"[^"]*\bseg\b/.test(m[0]!)) continue;
        if (t.split(/\s+/).length > 1 && !passes(t)) bad.push(rel(f) + " [button]: " + t);
      }
      // Placeholders carry the same casing when they are labels. Example-
      // carrying placeholders (a middle dot or "e.g.") are content, not
      // labels, and stay exempt.
      for (const m of src.matchAll(/placeholder="([^"{}]{3,60}?)"/g)) {
        const t = m[1]!.trim();
        if (t.includes("·") || /e\.g\./.test(t)) continue;
        if (rel(f) === "today/HomeTalk.tsx" && t === "Tell HAiGEN what you need…") continue;
        if (t.split(/\s+/).length > 1 && !passes(t)) bad.push(rel(f) + " [placeholder]: " + t);
      }
    }
    expect(bad).toEqual([]);
  });

  // A BUTTON IS A VERB, NEVER A CONFESSION (Dave 2026-08-26: "These button
  // names don't align with the research theme of the app").
  //
  // The casing law above asks WHOSE voice a button is in. This one asks what
  // it makes the user say to press it, and it is L1 in words rather than in
  // color. L1 outlawed red as a status because a status you cannot act on is
  // just a report on your own failure; a button labelled with the user's
  // deficit is the same object with a tap target.
  //
  // Three shipped, all found in one sweep of every label in the app:
  //
  //   "I'm Overwhelmed"       the door into the app's most important ADHD
  //                           feature, priced at a declaration of the exact
  //                           state that makes pressing anything hard, on a
  //                           home screen anyone glancing at the phone reads
  //   "Just Pick One For Me"  "Just" begs; "For Me" casts the user as a
  //                           dependent asking a caretaker
  //   "Plan It For Me"        the same "For Me", milder
  //
  // Now "Just This One", "Pick One" and "Plan It". Each names what the app
  // does or what you get, and the last two were already the labels for the
  // identical action elsewhere, so this collapsed two vocabularies into one.
  //
  // The test is deliberately narrow: two syntactic shapes, no vocabulary
  // list of sad words. A label pleading in some new way will not be caught
  // here, and should not be -- that is a judgement, and this file is for the
  // rules that hold without one.
  it("no button asks the user to confess or to beg", () => {
    // "For Me" as the whole tail of a label: the app doing its job is not a
    // favour granted on request. "Deal Five Quick Ones Instead" and friends
    // are untouched; this fires only on the trailing plea.
    const BEGS = /\bfor me$/i;
    // A first-person state as the entire label. Not every "I": the segmented
    // values ("I pay it") are the user answering a field, which the casing
    // law above already recognises as legitimately his voice, and they are
    // exempted here by the same .seg class.
    const CONFESSES = /^i(?:'m| am)\b/i;
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      for (const m of src.matchAll(/<button[\s\S]*?>\s*([^<>{}\n]{2,60}?)\s*<\/button>/g)) {
        const t = m[1]!.trim();
        if (/className=\{?"[^"]*\bseg\b/.test(m[0]!)) continue;
        // E-16 (Dave's picks 2026-09-12, approved on the Email harness): "Not
        // for Me" is a verdict on a thread, the pair of "Needs Me", not a
        // plea for the app to do him a favour. The regex cannot tell a
        // verdict from a plea; this one is named so it does not have to.
        if (t === "Not for Me") continue;
        if (BEGS.test(t)) bad.push(rel(f) + ' [begs]: "' + t + '"');
        if (CONFESSES.test(t)) bad.push(rel(f) + ' [confesses]: "' + t + '"');
      }
    }
    expect(bad, "name the move, not the person pressing it").toEqual([]);
  });

  // V3.3 addendum (Dave 2026-08-18): anything starting a line, and anything
  // after a middle-dot section break, starts with a capital. Applies to sub
  // and meta literals and to toast receipts; dynamic segments are exempt by
  // nature (only pure literals are scanned).
  it("line starts and dot-break segments start capital", () => {
    const segsOk = (raw: string) =>
      // AN ESCAPED DOT IS STILL A DOT (2026-09-21). This read the SOURCE
      // text, so a string written "Marked blocked \\u00b7 " carried no
      // literal middot to split on and the whole line was judged as one
      // segment -- which meant the capital after the break was never
      // checked in any of the eighty places the app writes the escape
      // instead of the character. Both spellings normalise here.
      raw.replace(/&middot;|\\u00b7/g, "·").split("·").every((seg) => {
        // Apple's own brand casing is not a violation: iCloud, iPhone, iOS.
        if (/^i[A-Z]/.test(seg.trim())) return true;
        const first = seg.trim().match(/[A-Za-z]/)?.[0];
        // Only judge the leading character of the segment; a digit lead
        // ("20 minutes ago") is fine, so find the FIRST char, not first letter.
        const lead = seg.trim()[0];
        if (!lead) return true;
        return !/[a-z]/.test(lead) || first !== lead;
      });
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      // Widened 2026-08-22: "Protected · until 10:00 AM" shipped because
      // this scan covered six sub classes and nothing else. Every class
      // that renders copy with a dot-break is on the list now.
      for (const cls of ["conn-meta", "lib-sub", "promo-sub", "restore-meta", "tip-sub", "empty-sub",
        "conn-name", "input-help", "input-error", "input-note", "bp-sub", "sched-cat", "plan-sub",
        "eyebrow", "t-body", "block-meta"]) {
        for (const m of src.matchAll(new RegExp('className="' + cls + '(?: [a-z-]+)*"[^>]*>\\s*([^<>{}\\n]{3,80}?)\\s*<', "g"))) {
          const t = m[1]!.trim();
          if (!segsOk(t)) bad.push(rel(f) + " [" + cls + "]: " + t);
        }
      }
      for (const m of src.matchAll(/message:\s*"([^"{}]{3,80}?)"/g)) {
        const t = m[1]!.trim();
        if (!segsOk(t)) bad.push(rel(f) + " [toast]: " + t);
      }
      // Notification bodies and mail-deck say() receipts are copy too
      // (2026-08-22 sweep found violations in both).
      for (const m of src.matchAll(/body:\s*"([^"{}]{3,80}?)"/g)) {
        const t = m[1]!.trim();
        if (!segsOk(t)) bad.push(rel(f) + " [notification]: " + t);
      }
      // The space requirement skips speaker ids (say("jarvis", ...)):
      // one-word lowercase literals there are identifiers, not copy.
      for (const m of src.matchAll(/\bsay\(\s*"([^"{}]*?\s[^"{}]*?)"/g)) {
        const t = m[1]!.trim();
        if (!segsOk(t)) bad.push(rel(f) + " [say]: " + t);
      }
    }
    expect(bad).toEqual([]);
  });

  // A REMINDER IS NOT A TASK (catalog Q1). It rides the task entity for
  // storage, so every list that offers WORK has to carve it out by hand. The
  // planner did not, and "Morning Meds" turned up under Anytime asking for a
  // 45-minute block. Any new list of offerable tasks must check this too.
  it("no list of offerable work forgets to carve reminders out", () => {
    // SCHED-F-06 (2026-09-05): schedule/anytime.ts joined the list. The law
    // read ScheduleFlow.tsx, found data.reminder in planCandidates, and
    // passed, while the Anytime strip beside it was built by this other
    // function that never learned the rule. A list of offerable work is
    // named by where it is BUILT, not by the file that renders it.
    const OFFERS = [
      "tasks/filters.ts", "upnext/upnext.ts",
      "today/TodayFlow.tsx", "schedule/ScheduleFlow.tsx",
      "schedule/anytime.ts",
    ];
    const bad: string[] = [];
    for (const r of OFFERS) {
      const f = SOURCES.find((x) => rel(x) === r);
      if (!f) { bad.push(r + " (missing)"); continue; }
      if (!/data\.reminder/.test(read(f))) bad.push(r);
    }
    expect(bad).toEqual([]);
  });

  // THE NOTICE LAW (A1, Dave 2026-08-20). Every card in the Heads Up stream
  // is built one way: glyph, words, exactly ONE control on the visible line.
  // Dismiss is a swipe. The corner × is banned: on a one-row card the corner
  // and the row's right edge are the same place, and two tap targets stacked
  // on each other is how you hit the wrong one.
  it("no card carries a corner dismiss", () => {
    const bad: string[] = [];
    for (const f of SOURCES) {
      if (/promo-x/.test(read(f))) bad.push(rel(f));
    }
    expect(bad).toEqual([]);
  });

  // THE STREAM HAS RHYTHM (2026-08-20). Dave spotted the cards were stacked
  // flush: converting everything to one anatomy dropped the bottom margin the
  // promo card used to carry, and what read as separation was only the
  // rounded corners against black. Measured at 0px between every card.
  // A stacked surface must declare its own spacing.
  it("the notice stream declares the spacing between its members", () => {
    const css = read(SRC + "/styles/components.css");
    // On the STREAM, not on one card type: the day-draft card is deliberately
    // not a notice card, and when the margin lived on .notice-swipe it sat
    // flush against everything else.
    expect(css).toMatch(/\.heads-up-stream\s*>\s*\*\s*\+\s*\*\s*\{[^}]*margin/);
  });

  // THE 44px TAP TARGET (Apple HIG). The app already has --tap-min and
  // .see-all already meets it; .pill-act shipped at 27px, which is every
  // action button in the notice stream. A row action must expand its hit
  // area past its paint rather than be pleasant to look at and hard to hit.
  //
  // BROWSER-F-03 (2026-09-05) corrected what this asserts. It demanded an
  // ::after, and the browser walk then measured the ::after doing nothing:
  // the pill also carries `overflow: hidden` for its ellipsis, and a
  // pseudo-element cannot escape its own box's clip, so the hit stayed 27px
  // for a year with this test green. The guarantee is unchanged (the pill
  // expands past its paint); the route now has to be one that survives the
  // clip, which means the transparent hit border.
  it("the row action pill expands its hit area to the tap minimum", () => {
    const css = read(SRC + "/styles/components.css");
    expect(css).toMatch(/\.pill-act\s*\{[^}]*border-top:\s*\d+px solid transparent/);
  });

  // B1/B2 (2026-08-23): the law above checked ONE class, so it could not have
  // caught the two things this audit found. `.cb` was the tap target on note
  // checklists and reminders and painted at 22px; `.chip` paints at 30px
  // across three dozen screens. Every control that paints smaller than
  // --tap-min has to say, in CSS, how it reaches 44.
  //
  // Deliberately a source check and not a measurement: jsdom reports every
  // width as 0, so a real height assertion belongs in the browser walk. What
  // this catches is the expansion being deleted, which is how it went missing
  // the first time.
  it("every control that paints under 44px expands its hit area", () => {
    const css = read(SRC + "/styles/components.css") + read(SRC + "/styles/uniformity.css") + read(SRC + "/styles/ruled.css");
    const bad: string[] = [];
    // class -> the painted size that makes the expansion mandatory
    const small: Record<string, string> = {
      "cb": "22px checkbox, note checklists and reminders",
      "chip": "30px filter chip",
      "pill-act": "27px row action",
      "row-act": "40px bare-text action, 26 call sites, four short",
      // Added 2026-08-24: every use of this class is a <button> that opens
      // something, and it painted at roughly 19px with no affordance at all.
      "receipt-line": "eyebrow-sized receipt that opens the pile it describes",
      // Added 2026-08-24 by a page-by-page browser walk. The law had five
      // classes; the walk measured every button on every screen and found
      // these six, including the Schedule tab's primary navigation at 30px.
      "seg": "30px segmented control, Day/Week/Month/Repeats",
      "barbtn": "32px round bar button",
      "cal-step": "32px month stepper",
      "plan-cta": "30px day action, Plan My Day and Running Late?",
      "day-pill": "32px summary pill on Today",
      // Added 2026-08-26 (Dave, from two screenshots): every .see-all on the
      // home page now wears Plan My Day's ghost pill instead of bare text,
      // same ~30px painted size as plan-cta itself.
      "pill-action": "30px home-page head action (See All, Open Inbox, Schedule...), ghosted to match Plan My Day",
      // Added 2026-09-05 (SHARED-F-10). This is the control that replaces
      // every confirm dialog in the app: the Undo on a five second timer. It
      // painted at 26px with no expander at all, and a miss lands on the toast
      // body, which does nothing, while the timer runs out.
      "toast-action": "26px Undo, the app's only take-it-back",
      // Added 2026-09-22 (visual audit, Life's Projects and Goals shelves).
      // Apple Music's own section head (H0, Dave 2026-09-18): 24px of bold
      // text and a chevron that opens the area filtered. Growing the box to
      // 44 would eat the 24pt gap to the next shelf Dave measured off his
      // screenshot, so it keeps its rung the way a chip or capsule does --
      // the room bought back past the paint, not a taller row.
      "bp-shelf-head": "24px Apple Music section head, Projects and Goals lenses",
    };
    for (const [cls, why] of Object.entries(small)) {
      // Either an ::after carrying inset/height, or a wrapper that is itself
      // at least the tap minimum, counts as meeting it.
      // BROWSER-F-03 (2026-09-05): a transparent hit border counts too, and
      // for a control that clips itself it is the ONLY thing that counts, an
      // ::after being clipped away by the same box's overflow.
      const expands = new RegExp("\\." + cls + "::after\\s*\\{[^}]*(inset|height)").test(css)
        || new RegExp("\\." + cls + "\\s*\\{[^}]*border-top:\\s*[\\d.]+px solid transparent").test(css);
      if (!expands) bad.push(`.${cls} (${why}) has no hit area past its paint`);
    }
    expect(bad).toEqual([]);
  });

  // THE RETIRED SECTION HEAD (catalog L). Today's icon-tile head, sec-ico
  // plus sec-title, was retired in favour of the steel head. It survived in
  // the check-in, which meant the one card in the Heads Up stream that was
  // not a card, sitting directly under three that were. That reads as "why
  // is this sectioned off differently", which is the note Dave has written
  // more times than any other.
  it("nothing on Today uses the retired icon-tile section head", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const r = rel(f);
      if (!r.startsWith("today/") && !r.startsWith("weather/")) continue;
      // Comments explaining WHY it was retired are not uses of it.
      const src = read(f)
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .split("\n").filter((l) => !/^\s*(\/\/|\*)/.test(l)).join("\n");
      if (/className="[^"]*sec-(ico|title)/.test(src)) bad.push(r);
    }
    expect(bad).toEqual([]);
  });

  // EVERY CSS VARIABLE MUST EXIST (2026-08-20). An undefined custom property
  // does not error and does not warn: the declaration is simply dropped, and
  // the element silently renders with nothing. This has now shipped twice,
  // once as an invisible progress arc drawn in var(--green) when the token is
  // called --good, and once as a card whose background never applied. Both
  // passed every other gate, because tests do not look at pixels.
  it("no stylesheet references a custom property that was never defined", () => {
    const css = ["jarvis-design-system.css", "uniformity.css", "components.css", "mail-rows.css", "editor.css"]
      .map((f) => read(SRC + "/styles/" + f)).join("\n");
    const defined = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]!));
    // Fallback forms, var(--x, something), are safe by construction.
    const used = [...css.matchAll(/var\(\s*(--[a-z0-9-]+)\s*\)/gi)].map((m) => m[1]!);
    const missing = [...new Set(used.filter((v) => !defined.has(v)))].sort();
    expect(missing).toEqual([]);
  });

  // LAW: EVERY FONT SIZE SCALES (UP-PLAT-09, 2026-09-06).
  //
  // The whole type ramp was fixed pixels, plus 143 more bare-px font-sizes
  // scattered through the component sheet, so a parent with Larger Text on,
  // or anyone who simply wants bigger text, met a 15px app and bounced off
  // it. Every font-size is now a multiple of --type-scale, which Settings,
  // Appearance and (once the plugin is installed) the phone's own setting
  // both drive. A bare px anywhere is a line that will not grow with the
  // rest, which is worse than not growing at all: it is a screen that comes
  // apart at 1.3x.
  it("no font-size in a stylesheet is a bare pixel value", () => {
    const files = ["jarvis-design-system.css", "uniformity.css", "components.css", "ruled.css", "mail-rows.css", "editor.css"];
    const bad: string[] = [];
    for (const f of files) {
      const css = read(SRC + "/styles/" + f);
      for (const [i, line] of css.split("\n").entries()) {
        for (const m of line.matchAll(/font-size:\s*([^;}]+)/g)) {
          const value = (m[1] ?? "").trim();
          // Legal: a token, a calc that multiplies by the scale, inherit,
          // and 0 (an icon-only control hiding its text node).
          if (/^var\(--t-/.test(value)) continue;
          if (/var\(--type-scale\)/.test(value)) continue;
          if (/^(inherit|0)$/.test(value)) continue;
          // And a viewport-relative clamp, which already sizes itself to the
          // screen: the conditioning face's countdown number is drawn INSIDE
          // a ring sized the same way, so multiplying it by the text scale
          // would push a number out of its own circle. Four rules, all in
          // .cond-face, all vw-based.
          if (/^clamp\([^)]*vw[^)]*\)$/.test(value)) continue;
          // And an em, which is a multiple of the PARENT's size and so grows
          // with everything above it by construction -- the harm this law
          // names is "a line that will not grow", and an em always does.
          // UP-MIND-12's evidence chip is the case: its quote mark is 1.05em
          // so it stays a shade larger than the claim it sits inside, at
          // every scale. A token there would pin the mark to one size while
          // the claim around it grew, which is the bug this law is against.
          if (/^[\d.]+em$/.test(value)) continue;
          bad.push(`${f}:${i + 1} ${value}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  // THE CORNER MAP IS THE ONLY MAP (Catalog V5, 2026-09-18). The audit that
  // produced V5 found twenty-nine distinct corner radii against a map of
  // seven, because each component picked its own 3, 5, 6, 7, 9 or 12. The
  // sweep put them on the map; this keeps them there, and it is the same
  // argument as the font-size law above: a literal is a value that will not
  // move when the map does.
  it("no border-radius in a stylesheet is a bare pixel value", () => {
    const files = ["jarvis-design-system.css", "uniformity.css", "components.css", "ruled.css", "mail-rows.css", "editor.css"];
    const bad: string[] = [];
    for (const f of files) {
      const css = read(SRC + "/styles/" + f);
      for (const [i, line] of css.split("\n").entries()) {
        for (const m of line.matchAll(/border-radius:\s*([^;}]+)/g)) {
          const value = (m[1] ?? "").trim();
          if (/^var\(--r-/.test(value)) continue;
          // Every part of a multi-corner radius is a stop, or a flat 0.
          if (value.split(/\s+/).every((p) => /^var\(--r-/.test(p) || p === "0")) continue;
          if (value === "0" || value === "inherit") continue;
          // A percentage, which is a shape rather than a corner: an ellipse
          // drawn by its own geometry, not by the map.
          if (/%/.test(value)) continue;
          // And a 1px rounding on a hairline-scale mark (a 2px bar's ends),
          // which is the pen's own width and not a container's corner.
          if (value === "1px") continue;
          bad.push(`${f}:${i + 1} ${value}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  // ONE RHYTHM (Catalog V5, 2026-09-18). 487 padding, margin and gap
  // literals lived in the sheets; 340 were a scale stop written the long
  // way and 147 were off the grid entirely. What is left is deliberate and
  // is named here, so the next off-grid number has to argue for itself.
  it("no padding, margin or gap is an unexplained pixel value", () => {
    const files = ["jarvis-design-system.css", "uniformity.css", "components.css", "ruled.css", "mail-rows.css", "editor.css"];
    // Each of these is a measured value rather than rhythm, and each has its
    // reason written beside it in the stylesheet:
    //   3, 7   the state chip's own padding, which the one-line clamp above
    //          does arithmetic on;
    //   13     the header control line, measured from the Unified Headers
    //          mockups rather than derived from the scale;
    //   44     the tap minimum, which is a target and not a gap;
    //   68, 84, 96  three fixed rails and a ring, measured against artwork;
    //   5, 11, 16   Dave's approved workout board (2026-10-16), measured from
    //          its CSS: the dot gap, the row padding and the screen padding of
    //          the six workout screens (ruled.css, THE BOARD'S GEOMETRY).
    const MEASURED = new Set(["3px", "5px", "7px", "11px", "13px", "16px", "44px", "68px", "84px", "96px"]);
    const PROPS = /(padding|margin|gap|row-gap|column-gap|padding-(top|bottom|left|right|inline|block)|margin-(top|bottom|left|right|inline|block))\s*:\s*([^;}]+)/g;
    const bad: string[] = [];
    for (const f of files) {
      // A COMMENT IS NOT A DECLARATION (2026-09-21). This read raw text, and
      // the regex runs to the next `;` or `}` -- neither of which a comment
      // has -- so a line of prose explaining `margin-block: -9px` swallowed
      // the rest of the sentence and reported the 16px in it as an off-grid
      // margin. Comment bodies are blanked with their newlines kept, so the
      // line numbers this reports stay true.
      const css = read(SRC + "/styles/" + f)
        .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
      for (const [i, line] of css.split("\n").entries()) {
        for (const m of line.matchAll(PROPS)) {
          const value = (m[4] ?? "").trim();
          if (/var\(|calc\(|auto|inherit|%|env\(|em\b|rem\b|vh|vw/.test(value)) continue;
          for (const part of value.split(/\s+/)) {
            if (!/^-?[\d.]+px$/.test(part) || part === "0px") continue;
            // A negative is always compensation arithmetic, paid back against
            // a transparent tap border; browserWalk pins those to the pixel.
            if (part.startsWith("-")) continue;
            // A hairline's own width is not spacing.
            if (part === "1px") continue;
            if (MEASURED.has(part)) continue;
            bad.push(`${f}:${i + 1} ${part}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  // And the seven tier tokens are the scale's own definition, so a change to
  // --type-scale really does reach every one of them rather than most.
  it("every tier token multiplies by the text scale", () => {
    const css = read(SRC + "/styles/jarvis-design-system.css");
    for (const tier of ["display", "h1", "h2", "h3", "body", "meta", "eyebrow"]) {
      const m = new RegExp(`--t-${tier}:\\s*calc\\([0-9.]+px \\* var\\(--type-scale\\)\\)`);
      expect(css, `--t-${tier} scales`).toMatch(m);
    }
    expect(css, "and the scale itself has a shipped default of 1").toMatch(/--type-scale:\s*1;/);
  });

  // ONE RED, THREE JOBS (2026-08-21). The first contrast sweep found 236
  // unreadable strings, and 160 of them were one mistake repeated: the brand
  // red used for a job it cannot do.
  //
  //   --accent      the brand red. Anything with no text on or in it.
  //   --accent-fill the red that carries WHITE text (#FF2B3C is 3.71:1).
  //   --accent-tx   the red drawn AS text (3.32:1 on the light page).
  //
  // The visual auditor catches a regression here, but only on a screen it
  // walks, only for text that is on screen at the moment it looks. This
  // catches it at the declaration, which is where it is actually made.
  it("the brand red is never used for a job it cannot do", () => {
    const files = ["jarvis-design-system.css", "uniformity.css", "components.css", "mail-rows.css", "editor.css"];
    const bad: string[] = [];
    for (const f of files) {
      const css = read(SRC + "/styles/" + f);
      for (const [i, line] of css.split("\n").entries()) {
        // The token definitions themselves are the one legitimate place the
        // raw value and the word "color" appear together.
        if (/--accent(-tx|-fill)?\s*:/.test(line)) continue;
        if (/(?<![-\w])color:\s*var\(--accent\)/.test(line)) {
          bad.push(`${f}:${i + 1} accent as TEXT (use --accent-tx)`);
        }
        if (/background(-color)?:\s*var\(--accent\)/.test(line) && /color:\s*(#fff|#ffffff|white)/i.test(line)) {
          bad.push(`${f}:${i + 1} white text on accent FILL (use --accent-fill)`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

});

describe("LAW: an icon always has a size", () => {
  // Cost: a trash can rendered the height of a sheet on Dave's phone,
  // covering Save, Cancel and half of Delete Exercise.
  //
  // `.ic` had 63 sizing rules and no bare default, every one scoped to a
  // parent someone remembered. Moving one button from .btn-danger to
  // .btn-secondary took away the only rule sizing that icon, and an inline
  // SVG with just a viewBox stretches to fill its box. Nothing caught it:
  // the class-has-CSS law passed, because the class DOES have CSS, just
  // never for that parent.
  //
  // A shared glyph class needs a base case, and the base case is what this
  // pins. Parent-scoped rules keep winning on specificity.
  it("the icon class carries an unscoped width and height", () => {
    // A bare `.ic { ... }` rule: no ancestor, no combinator, no other class.
    const m = CSS.match(/(^|\n)\.ic\s*\{([^}]*)\}/);
    expect(m, ".ic has no unscoped rule at all").toBeTruthy();
    const body = m![2]!;
    expect(body, ".ic default must set width").toMatch(/width\s*:/);
    expect(body, ".ic default must set height").toMatch(/height\s*:/);
  });

  it("an svg that renders inline carries the icon class", () => {
    // An <svg> with a viewBox and no width/height attribute and no className
    // is the exact shape that stretches. Anything drawing one has to say how
    // big it is, either with the class or with its own attributes.
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      for (const m of src.matchAll(/<svg\s[^>]*>/g)) {
        const tag = m[0];
        if (/className=/.test(tag)) continue;
        if (/\bwidth=/.test(tag) && /\bheight=/.test(tag)) continue;
        // Locate it for the message.
        const line = src.slice(0, m.index).split("\n").length;
        bad.push(rel(f) + ":" + line);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("LAW: a destructive verb never matches its Cancel", () => {
  // Cost: the 2026-08-23 danger-text sweep moved Delete off a red fill and
  // onto `color: var(--accent-tx)` across ELEVEN sheets. On dark card
  // surfaces --accent-tx is WHITE by deliberate palette decision (a red light
  // enough to pass there reads salmon, which Dave rejected on sight), so
  // every Delete in the app rendered identical to the Cancel under it. In
  // light, [data-theme="light"] .btn-secondary then outranked it and made it
  // near-black, identical again for the opposite reason.
  //
  // Neither failed anything: the class had CSS, the token existed, the
  // contrast was fine. It was just the wrong colour, twice.
  it("the destructive text token exists in both themes and is not a neutral", () => {
    const dark = CSS.match(/--danger-tx:\s*(#[0-9A-Fa-f]{6})/g) ?? [];
    expect(dark.length, "--danger-tx must be defined for light AND dark").toBeGreaterThanOrEqual(2);
    for (const d of dark) {
      const hex = d.split(":")[1]!.trim().toUpperCase();
      // A red has a red channel clearly ahead of the other two. White, black
      // and every grey fail this, which is the exact bug.
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      expect(r, hex + " is not a red").toBeGreaterThan(g + 60);
      expect(r, hex + " is not a red").toBeGreaterThan(b + 60);
    }
  });

  it("the destructive class uses that token and nothing else", () => {
    expect(CSS).toMatch(/\.btn-danger-text\s*\{[^}]*color:\s*var\(--danger-tx\)/);
    // And it must beat the light-theme secondary rule, which is 0,2,0.
    expect(CSS, "light theme needs its own danger-text rule or .btn-secondary wins")
      .toMatch(/\[data-theme="light"\]\s*\.btn-danger-text/);
  });
});

describe("LAW: a dead control looks dead", () => {
  // The app carried exactly three :disabled rules, each scoped to one
  // component, and none for buttons in general. Every other disabled button
  // rendered identically to a live one and silently ate taps. It stopped
  // being theoretical the day ~8 Save buttons and both ends of every Stepper
  // gained a disabled state.
  it("there is an unscoped disabled treatment for buttons", () => {
    const m = CSS.match(/(^|\n)[^{}\n]*\bbutton:disabled\b[^{]*\{([^}]*)\}/);
    expect(m, "no unscoped button:disabled rule").toBeTruthy();
    const body = m![2]!;
    expect(body, "disabled must change how the control LOOKS").toMatch(/opacity|color|background/);
  });
});

describe("LAW: one filled red per screen", () => {
  // B15 (2026-08-23): ONE FILL PER SCREEN.
  //
  // The red law above maps each token to the job it can do. It says nothing
  // about how MANY are lit at once, and its own comment names that gap: "the
  // visual auditor catches a regression here, but only on a screen it walks".
  // The audit found three filled reds on Today every session, three on Tasks
  // on the default filter, and two on the Schedule tab's most common
  // first-run state. Nothing was broken by the rules as written.
  //
  // Only two classes carry --accent-fill: .btn-primary, and .plan-cta when it
  // is NOT also .plan-cta-ghost. .promo-pill looks red and is not a fill (it
  // is accent TEXT on a neutral pill), so it is deliberately not counted, and
  // neither is .btn-danger, which is --sys-red and a different question.
  //
  // This is a source scan, so it counts what a file CAN render, not what it
  // does. That over-counts mutually exclusive branches, which is why the
  // allowance below is per-file and why known-exclusive files are pinned with
  // their reason rather than the threshold being raised for everyone.
  //
  // AND IT HAS A HOLE IT CANNOT CLOSE. Counting per file cannot see two files
  // composing onto one screen. The Schedule tab shipped exactly that on the
  // day this law was written: Plan My Day in SchedulePage and Accept the Day
  // in ScheduleFlow's dayFooter, one fill each by this test, two on the
  // glass. The browser walk found it; this test never could. So this law is
  // the floor, not the ceiling, and the walk that counts PAINTED background
  // colours per screen is the thing that actually enforces B15.
  // THE LAW COUNTED BUTTONS AND MISSED A PANEL (Dave 2026-08-29, Email).
  //
  // The test below scans RENDER SITES for .btn-primary and .plan-cta, which
  // is the right shape for buttons and blind to everything else. The Email
  // tab's Mission Deck painted --accent-fill as a CARD BACKGROUND
  // (.mode-card.mode-hero), 1.35x the width of its neighbour, and the law
  // could not see it -- the CSS even carried a comment asserting "the
  // one-filled-red law holds" directly above the rule that broke it.
  //
  // So the fill token gets an allowlist at the CSS level. Painting
  // --accent-fill is how a thing declares itself THE action on a screen, and
  // the list of things allowed to make that claim should be short enough to
  // read. A new entry needs a reason here, in front of the others, which is
  // the same bar the EXCLUSIVE map below sets for render sites.
  it("only a known control paints the accent fill, never a panel", () => {
    const ALLOWED = new Set([
      // Buttons and pills: the fill means "tap this".
      ".btn-primary", ".plan-cta", ".mode-go", ".mode-hero .mode-go",
      // Health's primary, restated rather than inherited (Health R1, Dave's
      // picks 2026-09-12). The health block had overridden .btn-primary to
      // the activity ramp's lime on the argument that "go" is green in a
      // workout app; the ruling reverses that -- the ramp is data ink on
      // these screens and the app's one red is what a person taps. The rule
      // stays written out instead of deleted so the reversal is visible at
      // the point the override used to be, and so healthSkin.test.ts law 1
      // has something to assert against. Same claim as .btn-primary above,
      // same shape, on the same kind of control.
      ".ruled.health-ruled .btn-primary",
      // The Health page's Start (Dave 2026-09-13: the page "needs to be
      // simplified in a good way"). The training card's one move was red text
      // on a grey capsule, the same weight as the session buttons beside it,
      // so nothing on the page said "this is the thing". It is the page's one
      // filled primary now, the same claim .btn-primary makes, on the same
      // kind of control; the outlined buttons under it stay unfilled.
      ".ruled .h-hero .pill-act",
      // Today's dealt row Start (Dave 2026-09-16: "the start button color is
      // off. Make it Jarvis red"). Same claim as .h-hero's pill on the same
      // kind of control: the row is the stream's uniform row, and this is the
      // one capsule in the card that spends real minutes rather than deferring
      // something. The rows under it keep the tinted .pill-act they had.
      //
      // Widened from .stream-card to .card (2026-09-19, Dave on the live
      // workout: "have it render at the top with a red button like start
      // now"). A session in progress wears the same Resume in Your Move and
      // in Now, and Now is its own card rather than the stream's. The claim
      // is unchanged and the shape is still a .pill-act: pill-go is opt-in
      // per action, so only a producer that asks for the fill gets it, and
      // the law still catches any PANEL that tries to wear it.
      ".ruled .card .pill-act.pill-go",
      // (The Tasks list's door to Focus left this list on 2026-10-05: it is a quiet capsule in the head now, no longer a fill.)
      ".bench-act.prim", ".chip.chip-on",
      // Small round controls whose whole body is the control.
      ".ob-check-row", ".convo-send", ".voice-mic", ".voice-orb",
      ".sel-box.on", ".sched-row.past .sel-box.on",
      // Identity marks, not actions: an avatar and the user's own chat
      // bubble. Neither competes for "the thing to tap" because neither is
      // tappable, and the bubble is the user's own words, not the app's ask.
      ".av-accent", ".chat-user", ".bubble-user",
      // The app's own 64px mark on the profile screen. A logotype, exempt
      // from this law for the same reason the wordmark is exempt from the
      // contrast bar: it is identity, not an instruction.
      ".app-icon",
    ]);
    const bad: string[] = [];
    // Comments carry commas and no braces, so a raw [^{}]+ capture swallows
    // the comment block above a rule and then splits IT on commas. Strip
    // comments first, and keep only the last line of the capture, which is
    // the selector itself rather than the blank space above it.
    const bare = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of bare.matchAll(/([^{}]+)\{[^}]*background:\s*var\(--accent-fill\)/g)) {
      const line = m[1]!.trim().split("\n").pop() ?? "";
      for (const sel of line.split(",")) {
        const clean = sel.trim()
          .replace(/^\[data-theme="(light|dark)"\]\s*/, "")
          .replace(/:(hover|active|focus|focus-visible)\b/g, "");
        if (!clean) continue;
        // A compound like ".mode-card.mode-hero" is judged whole: the point
        // is that a CARD may not wear the fill even when a modifier does.
        if (!ALLOWED.has(clean)) bad.push(clean);
      }
    }
    expect([...new Set(bad)], "the accent fill means TAP THIS, so a panel may not wear it").toEqual([]);
  });

  it("no screen can render more than one filled red at a time", () => {
    const FILLS = /className=\{?["'`][^"'`}]*\b(btn-primary|plan-cta)\b[^"'`}]*["'`]?/g;

    // Files whose multiple fills are provably not simultaneous. Each needs a
    // reason, and the reason has to be checkable by reading the file.
    const EXCLUSIVE: Record<string, string> = {
      "tasks/screens/ReminderDetailSheet.tsx": "the linked verb and Mark Done are the two arms of one ternary",
      "messages/MessagesFlow.tsx": "sweep / toss / autoOffer are one if-else chain; the rest are separate views",
      "upnext/FocusScreen.tsx": "Start Now and Done are the two arms of one ternary; only one is ever mounted",
      "gym/GymFlow.tsx": "Create a Program and Start are gated on !program vs program",
      "brain/HealthBody.tsx": "Resume Workout renders only while a session is live; while none is, the next day's Start renders only with a program's next day and Start Workout only without one: two nested ternaries, one slot (2026-09-14, the approved Health design: no competing start beside Resume; 2026-10-17, Dave: the next day IS the button)",
      "notes/screens/AISheet.tsx": "Apply, Insert After the Caret and Retry are one slot on three exclusive branches: a reply that fits, a reply over words that changed, a failed call (2026-09-14, the writing system, wave 4)",
      "connections/ConnectionsPage.tsx": "one per connection state",
      "schedule/screens/SchedulePage.tsx": "the empty-day branch and the populated list never both render",
      "today/YourDay.tsx": "the plan-cta row ghosts all but one, and the day-empty branch excludes the rest",
      "money/MoneyFlow.tsx": "each sheet is its own portal; the empty state excludes the populated one",
      "bigger/GoalDetailPage.tsx": "the savings sheet is a portal over the page",
      "settings/BackupPage.tsx": "import and export are separate rows of one form",
      "tasks/screens/TasksPage.tsx": "Just Pick One needs counts.all > 0; the empty-state New Task needs counts.all === 0",
      "onboarding/OnboardingFlow.tsx": "a step wizard; one step is mounted at a time",
      "screens/SignIn.tsx": "sign-in and sign-up are exclusive branches",
      "gym/UploadFlow.tsx": "phase machine; one phase renders",
      "health/screens/SeasonFeedScreen.tsx": "same phase machine as gym/UploadFlow.tsx; the source-pick view and the draft-review view are an early return apart",
      "schedule/screens/ScheduleUploadFlow.tsx": "phase machine; one phase renders",
      "life/SyllabusUploadFlow.tsx": "the same phase machine, one early return apart: the year question, the review, the source pick",
      "capture/QuickCapture.tsx": "dupAge ternary, plus a separate saved-phase screen",
      "people/CallPrepSheet.tsx": "Call and Save Note are exclusive on `dialed`",
      "schedule/screens/PlanDaySheet.tsx": "count === 0 ternary: replan or commit, never both",
      "schedule/ScheduleFlow.tsx": "the Anytime guard is a modal over the page, not a second button in it",
      "gym/MetricsCard.tsx": "MetricLogSheet and AddMetricSheet are separate portals, each mounted alone by CategoryDetail's metricSheet state; never both on screen together",
      "gym/SessionScreen.tsx": "cond ternary: Start the Clock for a conditioning block, Log Set for a strip, never both",
      "gym/LibraryPage.tsx": "Save the Name lives in the edit card, Merge in the review card; the edit card is closed (setEditing(null)) before the picker that opens the review can be reached, so never both",
      "messages/DeckFlow.tsx": "the resume offer (Continue) is an early return before any card; the time's-up card (Finish This One) mounts only while the card's own actions are gated off by !timeUp",
      // Brain Manual v1: the sheet is a mode machine (view / edit / forget);
      // the edit save, the revisit save and the forget confirm never render
      // together.
      "brain/manual/MemorySheet.tsx": "mode machine: edit save, revisit save and forget confirm are exclusive modes",
      // Brain Manual v1: the All Sorted empty state is an early return; the
      // triage card's primary never renders with it.
      "brain/manual/TriageScreen.tsx": "the All Sorted empty state is an early return before the triage card",
      // Notes template pages: the score walk (Next / Finish) and the golf walk (Next Hole) are each an early return on `view`, so no
      // two of them, and none of them with the page itself, ever render together.
      "notes/pages/PageScreen.tsx": "the score walk and the hole walk are early returns on `view`; the page view draws no primary",
    };

    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const name = rel(f);
      if (EXCLUSIVE[name]) continue;
      const src = read(f);
      let n = 0;
      for (const m of src.matchAll(FILLS)) {
        const cls = m[0];
        // A ghosted plan-cta is not a fill.
        if (/plan-cta/.test(cls) && /plan-cta-ghost/.test(cls)) continue;
        n++;
      }
      if (n > 1) bad.push(`${name}: ${n} filled reds`);
    }
    expect(bad).toEqual([]);
  });

  // THE PALETTE IS MEASURED, NOT TRUSTED (2026-08-21, Apple palette). Every
  // slot has a light and a dark value, an on-colour for its fills, and text
  // variants where the raw value cannot be read. None of that is taken on
  // faith: this test parses the palettes out of the stylesheet and runs the
  // WCAG maths on every combination the app can render. A wrong hex fails
  // the suite the moment it is typed, not the next time the auditor happens
  // to walk a screen where it is on show.
  const srgb = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = (hex: string) => {
    const h = hex.replace("#", "");
    return 0.2126 * srgb(parseInt(h.slice(0, 2), 16)) + 0.7152 * srgb(parseInt(h.slice(2, 4), 16)) + 0.0722 * srgb(parseInt(h.slice(4, 6), 16));
  };
  const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const palettes = () => {
    const css = read(SRC + "/styles/components.css");
    const blocks = [...css.matchAll(/(:root|\[data-theme="light"\])\s*\{([^}]*)\}/g)];
    const dark: Record<string, string> = {}, light: Record<string, string> = {};
    for (const [, sel, body] of blocks) {
      for (const [, name, hex] of body!.matchAll(/--cat-([a-z]+)\s*:\s*(#[0-9A-Fa-f]{6})/g)) {
        if (sel === ":root") dark[name!] = hex!;
        else light[name!] = hex!;
      }
    }
    return { css, dark, light };
  };

  // L3: A PROMISE IS NOT DECORATION (2026-08-25, found by a browser walk of
  // the Door and the Clean Out).
  //
  // --tx-4 is the app's quaternary ramp: 0.30 alpha, iOS's decoration
  // weight. Composited over the real page it measures 2.25:1 on dark and
  // 1.71:1 on light, nowhere near the 4.5:1 bar for text a person is
  // expected to READ. That is right for a divider or a glyph and wrong for
  // three kinds of line, all of which had drifted onto it:
  //
  //   A PROMISE ("Goes to Gmail's trash · 30 days to change your mind") is
  //   the sentence that makes a bulk delete safe to press. Illegible safety
  //   copy is worse than none, because the button still looks reassured.
  //
  //   A FLOOR ("That's everything.") is L2's entire payload. An edge you
  //   cannot see is an edge you do not have.
  //
  //   The WHO line on the Door is what rescues somebody who does not
  //   recognise the screen. Dave hit exactly that once: "My email is closed
  //   off and I no idea why."
  //
  // The maths below is the rule's justification, not ornament on it: it
  // proves --tx-4 fails the bar and --tx-3 clears it, so the rule follows
  // from a measurement rather than a preference.
  //
  // MEASURED AND MARGINAL, and the first version of this note named the
  // WRONG SURFACE. Light --surface-2 is #FFFFFF, which measures 4.74:1 and
  // passes; the shortfall is on --surface-3 (#F1F2F7), which in light backs
  // toasts, plan rows and the select bar. The full ramp, measured:
  //
  //   light --tx-3   page #F3F4F9 4.51   card #FFFFFF 4.74   s-3 4.47
  //   dark  --tx-3   page #000000 6.36   s-1 5.95  s-2 5.27  s-3 4.59
  //
  // One combination sits 0.7% under, on a handful of small containers most
  // of which set --tx-2 explicitly anyway. RULED 2026-08-25 (Dave, shown a
  // rendered 0.72-vs-0.75 comparison): leave the ramp alone. The difference
  // is invisible, and 0.75 is one point off the 0.76 that was rejected in
  // dark for sitting too close to titles and killing hierarchy. This was
  // never a legibility risk; it was a rounding artefact wearing one.
  it("promises, floors, and the door's explanation are never the decoration ramp", () => {
    // Composite in FLOAT. An earlier draft rounded each channel to hex
    // first, which cost 0.02:1 and made a passing colour look like a
    // failing one. A law that rounds before it judges is a law that lies
    // about small margins, and small margins are the only ones it decides.
    type RGB = [number, number, number];
    const over = (rgb: RGB, a: number, bg: RGB): RGB =>
      [rgb[0] * a + bg[0] * (1 - a), rgb[1] * a + bg[1] * (1 - a), rgb[2] * a + bg[2] * (1 - a)];
    const lumF = (c: RGB) => 0.2126 * srgb(c[0]) + 0.7152 * srgb(c[1]) + 0.0722 * srgb(c[2]);
    const ratioF = (a: RGB, b: RGB) => {
      const x = lumF(a), y = lumF(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    const DARK: RGB = [0, 0, 0];
    const PAGE: RGB = [0xF3, 0xF4, 0xF9];
    const CARD: RGB = [255, 255, 255];

    // --tx-4 fails the text bar on every surface in both themes. This is
    // the whole reason the rule below exists.
    expect(ratioF(over([235, 235, 245], 0.30, DARK), DARK)).toBeLessThan(2.5);
    expect(ratioF(over([60, 60, 67], 0.30, PAGE), PAGE)).toBeLessThan(2.0);
    // --tx-3 clears it where these lines are actually drawn.
    expect(ratioF(over([235, 235, 245], 0.60, DARK), DARK)).toBeGreaterThanOrEqual(4.5);
    expect(ratioF(over([60, 60, 67], 0.72, PAGE), PAGE)).toBeGreaterThanOrEqual(4.5);
    expect(ratioF(over([60, 60, 67], 0.72, CARD), CARD)).toBeGreaterThanOrEqual(4.5);

    // ESSENTIAL names its own scope out loud rather than leaning on a fuzzy
    // word list: a class earns the bar by being one of these kinds of line,
    // and anything new that is has to be added here deliberately.
    const ESSENTIAL = /^\.(purge-promise|msg-amnesty-promise|list-floor|sweep-floor|mail-door-who|mail-door-peek)\b/;
    const css = read(SRC + "/styles/components.css");
    const bad: string[] = [];
    for (const m of css.matchAll(/^(\.[a-z0-9-]+)[^{}]*\{([^}]*)\}/gim)) {
      if (!ESSENTIAL.test(m[1]!)) continue;
      if (/color:\s*var\(--tx-4\)/.test(m[2]!)) bad.push(m[1]! + " is drawn in --tx-4");
    }
    expect(bad).toEqual([]);
    // The rule has teeth only if it is pointed at rules that exist.
    for (const cls of ["purge-promise", "list-floor", "mail-door-who"]) {
      expect(css).toMatch(new RegExp("\\." + cls + "\\s*\\{"));
    }
  });

  it("every category fill's on-colour measurably clears 4.5:1 in both themes", () => {
    const { css, dark, light } = palettes();
    const bad: string[] = [];
    for (const slot of Object.keys(dark)) {
      if (!light[slot]) { bad.push(slot + ": no light variant"); continue; }
      const rule = css.match(new RegExp("\\.cat-bg-" + slot + "\\s*\\{[^}]*\\}"));
      if (!rule) { bad.push(slot + ": no fill rule"); continue; }
      const m = rule[0].match(/color:\s*(var\(--on-fill-dark\)|#[0-9A-Fa-f]{3,6})/);
      if (!m) { bad.push(slot + ": fill declares no on-colour"); continue; }
      const on = m[1] === "var(--on-fill-dark)" ? "#000000" : m[1]!.length === 4 ? "#" + [...m[1]!.slice(1)].map((c) => c + c).join("") : m[1]!;
      // A light-only on-colour (§AQ, 2026-09-27) is read for the light fill.
      const lightOn = new RegExp('\\[data-theme="light"\\] [^{]*\\.cat-bg-' + slot + '\\b[^{]*\\{[^}]*color:\\s*(#[0-9A-Fa-f]{6})').exec(css)?.[1];
      for (const [theme, v] of [["dark", dark[slot]!], ["light", light[slot]!]] as const) {
        const r = ratio(theme === "light" && lightOn ? lightOn : on, v);
        if (r < 4.5) bad.push(`${slot} (${theme}): ${on} on ${v} is ${r.toFixed(2)}:1`);
      }
    }
    expect(Object.keys(dark).length).toBeGreaterThanOrEqual(15);
    expect(bad).toEqual([]);
  });

  it("every category colour drawn as text clears 4.5:1 on its theme's worst surface", () => {
    const { css, dark, light } = palettes();
    const bad: string[] = [];
    const txVar = (theme: string, slot: string, prefix: string) => {
      const m = css.match(new RegExp('--cat-' + prefix + '-' + slot + '\\s*:\\s*(#[0-9A-Fa-f]{6})'));
      return m?.[1];
    };
    for (const slot of Object.keys(dark)) {
      // Dark: the override when one exists, else the raw dark value, judged
      // against surface-3 #3A3A3C (chips, the lightest thing text sits on).
      const d = txVar("dark", slot, "dtx") ?? dark[slot]!;
      const rd = ratio(d, "#3A3A3C");
      if (rd < 4.5) bad.push(`${slot} (dark text): ${d} on #3A3A3C is ${rd.toFixed(2)}:1`);
      // Light: the tx variant is REQUIRED (no raw Apple light value survives
      // #F2F2F7), judged against the page AND against its own kicker chip.
      // The chip is an 18% wash of the slot's FILL over the page, which is
      // what components.css draws -- it was briefly washed from the INK
      // instead, and washing an already-darkened ink is exactly how MONEY
      // arrived olive-on-olive in Dave's 2026-08-22 screenshot. Mixing the
      // fill keeps the chip vivid and makes it LIGHTER than the ink wash,
      // so the ink has room to stay saturated.
      const l = txVar("light", slot, "tx");
      if (!l) { bad.push(`${slot}: no --cat-tx-${slot} light text variant`); continue; }
      const fill = light[slot];
      if (!fill) { bad.push(`${slot}: no light fill to mix its chip from`); continue; }
      // THE ASTRA PASS (Dave's ruling, 2026-09-12): Apple's light system
      // colours, as shipped, are the palette, including as text. A slot whose
      // light fill IS an Apple light system colour wears that fill as its ink
      // and its glyph, no ratio asked; the red slot alone takes orange, since a
      // category never wears the tappable red. The derived slots, which have
      // no Apple twin, keep the chroma-first checks below.
      // AMENDED 2026-09-27 (§AQ): the locked light palette replaces the Apple
      // set, and Dave's ruling on it is "readable matters more", so no slot
      // is exempt any more: every ink is measured below.
      const APPLE_LIGHT = new Set<string>();
      if (APPLE_LIGHT.has(fill.toUpperCase())) {
        const want = slot === "red" ? "#FF9500" : fill.toUpperCase();
        if (l.toUpperCase() !== want) bad.push(`${slot} (light text): ${l}, Apple light is ${want}`);
        const gl = txVar("light", slot, "ic");
        if (!gl) bad.push(`${slot}: no --cat-ic-${slot} light glyph variant`);
        else if (gl.toUpperCase() !== want) bad.push(`${slot} (light glyph): ${gl}, Apple light is ${want}`);
        continue;
      }
      const rl = ratio(l, "#F2F2F7");
      // AMENDED 2026-09-27 (§AQ): light red text is Jarvis Red by Dave's ruling,
      // exempt from both text bars. Its glyph is still measured below.
      // 2026-09-29: the exemption also covers the red slot's text on its own 18%
      // chip (#D12416 on about #EFCECF is 3.62:1). No rendered surface pairs
      // them (the light visual audit at 390, 430 and 1.4x type finds none); the
      // red category's text lands on white, the page and #F0F1F4 (4.68 to 5.28).
      const jr = slot === "red" && isJarvisRedLight(l);
      if (rl < 4.5 && !jr) bad.push(`${slot} (light text): ${l} on #F2F2F7 is ${rl.toFixed(2)}:1`);
      const ch = (i: number) => Math.round(
        parseInt(fill.slice(1 + 2 * i, 3 + 2 * i), 16) * 0.18 +
        parseInt("F2F2F7".slice(2 * i, 2 * i + 2), 16) * 0.82,
      );
      const chip = "#" + [ch(0), ch(1), ch(2)].map((v) => v.toString(16).padStart(2, "0")).join("");
      const rc = ratio(l, chip);
      if (rc < 4.5 && !jr) bad.push(`${slot} (light text on own chip): ${l} on ${chip} is ${rc.toFixed(2)}:1`);
      // GLYPHS ARE CHROME, NOT TEXT. An icon carries no words, so it is held
      // to the 3:1 non-text bar -- but it must actually HAVE its own value,
      // or it inherits the text ink and arrives as mud (Dave, 2026-08-22:
      // "the yellow in some spots it's terrible", on olive chevrons).
      const g = txVar("light", slot, "ic");
      if (!g) { bad.push(`${slot}: no --cat-ic-${slot} light glyph variant`); continue; }
      const rg = ratio(g, "#F2F2F7");
      if (rg < 3) bad.push(`${slot} (light glyph): ${g} on #F2F2F7 is ${rg.toFixed(2)}:1`);
    }
    expect(bad).toEqual([]);
  });

  // C2 · THE THREE-SECOND CAPTURE (Dave 2026-08-20, from the research).
  //
  // Capture has to take about three seconds or working memory drops the
  // thought before it lands. That is the whole reason the capture bar exists,
  // and it is exactly the kind of thing that erodes: someone adds a category
  // picker "just to make it tidy" and the feature quietly stops working.
  //
  // So the rule is a test. The quick capture surface may ask for ONE thing.
  it("quick capture never grows a second required field", () => {
    const src = read(SRC + "/capture/QuickCapture.tsx");
    const required = [...src.matchAll(/input-req/g)].length;
    expect(required).toBeLessThanOrEqual(1);
    // And it never gains a picker that has to be answered before saving.
    expect(/required\s*(=|:)\s*(\{?\s*true)/.test(src)).toBe(false);
  });

  // E2 · DEFAULTS OVER CONFIGURATION. The abandonment research is blunt: the
  // apps people quit are the ones that ask instead of deciding. A sheet may
  // require the ONE thing it cannot invent (a task needs its text, an event
  // needs a time). Anything past that is the app making its homework his.
  it("no sheet asks for more than the thing it cannot invent", () => {
    const LIMIT: Record<string, number> = {
      // An event genuinely cannot be placed without a title, a date and a
      // start; every other field on that sheet defaults.
      "schedule/screens/EventSheet.tsx": 3,
      // A protected block genuinely cannot be placed without a name, a start
      // and at least one day; end defaults to start + 1h, same rule as the
      // event sheet's End (2026-08-28, Dave: "edit it like a normal
      // scheduled event").
      "schedule/screens/BlockSheet.tsx": 3,
    };
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const r = rel(f);
      const n = [...read(f).matchAll(/input-req/g)].length;
      const cap = LIMIT[r] ?? 1;
      if (n > cap) bad.push(`${r}: ${n} required fields`);
    }
    expect(bad).toEqual([]);
  });

  // THE NUMBER-LEAD CAPITAL (Dave 2026-08-20, caught on "14 emails need
  // you"). When a number leads a line, the first word behind it that can
  // carry a capital gets one. The rule lives in shared/casing; a builder that
  // opens a line with a count must route through capAfterNumber.
  it("a line that leads with a number capitalizes the word behind it", () => {
    // Measurements are exempt: the word after the number is a unit ("135 kg
    // x 8"), and a capitalized unit is wrong, not stylish.
    // Exempt, each for a stated reason: measurement strings (the word after
    // the number is a unit), the rule's own source and tests, spec documents
    // (prose about the app, not app copy), and onboarding (conversational).
    const UNITS = new Set([
      "gym/measures.ts", "shared/casing.ts", "shared/Payoff.tsx", "gym/ReceiptSheet.tsx",
      "notes/notesSpec.ts", "tasks/tasksSpec.ts", "onboarding/steps.ts",
      "schedule/ScheduleFlow.tsx", "schedule/screens/SchedulePage.tsx",
    ]);
    // Names that hold a count. Only these open a line as a number.
    const COUNTY = /(^|\.)(length|count|total|done|overdue|days|mins|minutes|hours|months|weeks|years|n)$|^Math\./;
    const strip = (src: string) =>
      src.replace(/\/\*[\s\S]*?\*\//g, " ").split("\n").filter((l) => !/^\s*(\/\/|\*)/.test(l)).join("\n");
    const bad: string[] = [];
    for (const f of SOURCES) {
      const r = rel(f);
      if (UNITS.has(r)) continue;
      // aria-labels are read aloud, not read: casing is inaudible there.
      const src = strip(read(f)).replace(/aria-label=\{?`[^`]*`\}?/g, " ");
      // A file that routes its lines through the rule is trusted: its
      // literals are inputs to capAfterNumber, not final copy.
      // AMENDED 2026-09-26 (pass-off): lineCase is the whole rule now (H2,
      // Dave: "After dots and numbers is always title casing"), and a file
      // that routes its lines through it is trusted the same way; the
      // catalog names it the one formatter beside capAfterNumber.
      if (src.includes("capAfterNumber") || src.includes("lineCase")) continue;
      for (const m of src.matchAll(/"(\d[\d.,]*\s+[a-z][A-Za-z]*(?:\s|·|"))/g)) {
        bad.push(r + " [literal]: " + m[1]!.trim());
      }
      for (const m of src.matchAll(/`\$\{([^}]{1,60})\}\s+[a-z]/g)) {
        if (COUNTY.test((m[1] ?? "").trim())) bad.push(r + " [built]: " + m[0]);
      }
    }
    expect(bad).toEqual([]);
  });

  // AMENDED 2026-09-26 (Batch 1 casing): THE WHOLE RULE (§H2; Dave, the
  // pass-off: "After dots and numbers is always title casing", "Make sure
  // all cases are addressed (ex: 45 min v 45 Min)"). Every line the app
  // writes is Title Case: a grey sub line, a facts line, a receipt, a toast,
  // an eyebrow, a kicker; a unit is a word and takes a capital ("45 Min",
  // "20 Lb", §T.3 superseded); an estimate is spelled "About", never "~".
  // capAfterNumber only ever capitalized the one word behind a leading
  // number, which is how "saves ~8 min · never your main lift" reached the
  // Fit sheet. Three clauses, each scoped by `swept` (SECOND_PASS above,
  // empty since the last pass, casing sweep 3, 2026-09-27: every path is
  // swept) and skipping the sentence-case surfaces named in
  // laws/sentenceCase.ts. Comments and aria-labels are stripped before
  // every scan: casing is inaudible, and a comment is not copy.
  const stripForCasing = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, " ").split("\n").filter((l) => !/^\s*(\/\/|\*)/.test(l)).join("\n")
      .replace(/aria-(?:label|describedby)=\{?[`"'][^`"']*[`"']\}?/g, " ");
  // The string and template literals of a file: the rule is about what the
  // app WRITES, and a regex or an identifier is not that.
  // A literal handed straight to the casing formatter is its input, not the
  // copy, so `routed` is true for it and a scan may pass it.
  const literalsOf = (src: string): { lit: string; routed: boolean }[] =>
    Array.from(src.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g), (m) => ({
      lit: m[1] ?? m[2] ?? m[3] ?? "",
      routed: /(lineCase|titleCase|capAfterNumber)\(\s*$/.test(src.slice(0, m.index)),
    }));
  // A word with its own capital past its first letter (iPhone, eBay) is
  // spelled the way its owner spells it, and is never a casing error.
  const ownSpelling = (w: string) => /^[a-z][a-z]*[A-Z]/.test(w);

  // (a) A sub line, a fact, a receipt or a toast opens with a capital. A
  // literal drawn straight into one of these classes, or assigned to one
  // of these keys, is final copy; one handed to lineCase is an input and
  // passes, since the formatter cases it.
  it("a sub line, a fact, a receipt or a toast never opens lowercase, anywhere (AMENDED 2026-09-27, casing sweep 3)", () => {
    const SUB_CLASSES = "fact|facts|conn-meta|r-goal|eyebrow|kicker|receipt|catchup-t|empty-sub|notice-sub|bp-sub|plan-sub|doc-count|h-door-n|h-sync|sched-fact|rem-card-sub|cf-last|cf-corner|cf-slide-t|se-chip|ins-sub|payoff-line|row-status|row-value";
    const SUB_KEYS = "sub|detail|message|tail|stale|line|context|receipt|text|label|note|eyebrow|kicker|why";
    // Plain text after the tag, or a quoted literal inside braces; a bare
    // expression in braces ({when && ...}) is not copy and is not read.
    const jsx = new RegExp('className=\\{?["\'`](?:[a-z0-9-]+ )*(?:' + SUB_CLASSES + ')(?:[ -][a-z0-9-]+)*["\'`]\\}?[^>]*?>\\s*(?:\\{\\s*[`"\']|(?!\\{))([a-z][a-z\'\\u2019]*(?: [^<>{}()=;`"\'\\n]{2,}))', "g");
    const key = new RegExp('\\b(?:' + SUB_KEYS + ')\\s*:\\s*[`"\']([a-z][a-z\'\\u2019]*(?: [^`"\'\\n]{2,}))', "g");
    const bad: string[] = [];
    for (const f of SOURCES) {
      const r = rel(f);
      if (!swept(r)) continue;
      const src = stripForCasing(read(f));
      for (const m of src.matchAll(jsx)) {
        const t = m[1]!.trim();
        if (!ownSpelling(t.split(/\s+/)[0]!)) bad.push(r + " [drawn]: " + t.slice(0, 60));
      }
      for (const m of src.matchAll(key)) {
        const t = m[1]!.trim();
        if (!ownSpelling(t.split(/\s+/)[0]!)) bad.push(r + " [key]: " + t.slice(0, 60));
      }
    }
    expect(bad, "route the line through lineCase, or write it Title Case").toEqual([]);
  });

  // (b) A unit after a number is a word: "45 Min", "+30 Sec", "20 Lb",
  // "8 Reps", "3 Sets", never "45 min" or "45m". Anything with hours is the
  // compact clock ("1h 30m", never "1 hr 30 min"). shared/duration.ts owns
  // every shape, so a builder that glues a unit onto a number by hand is
  // the drift this law exists to stop.
  it("a unit after a number is spelled and capitalized, anywhere (AMENDED 2026-09-27, casing sweep 3)", () => {
    const UNIT = /(\d|\})\s?(min|mins|sec|secs|lb|lbs|kg|kgs|reps|sets|hr|hrs|hour|hours)\b/;
    const FUSED = /\$\{[^}]*\}(?:m|min|sec)\b/;
    // A builder whose reading is a measurement every drawn site cases at
    // the edge (lineCase(formatSet(...)) on the chip, the receipt, the
    // table and the toast), named with its reason like every roster here.
    const CASED_AT_THE_EDGE: Record<string, string> = {
      "gym/measures.ts": "formatSet's reading is also the search index and the identity comparison's input; every drawn site wraps it in lineCase",
    };
    const bad: string[] = [];
    for (const f of SOURCES) {
      const r = rel(f);
      if (!swept(r) || r in CASED_AT_THE_EDGE) continue;
      for (const { lit, routed } of literalsOf(stripForCasing(read(f)))) {
        if (routed) continue;
        const hit = lit.match(UNIT) ?? lit.match(FUSED);
        if (hit) bad.push(r + ": " + lit.slice(0, 70));
      }
    }
    expect(bad, "use minutesLabel/spanLabel/secondsLabel from shared/duration, or spell the unit with its capital").toEqual([]);
  });

  // (c) An estimate says "About" ("Saves About 8 Min", §H2's own example);
  // the tilde is not a word and never reaches the screen.
  it("no tilde before a number in rendered copy, anywhere (AMENDED 2026-09-27, casing sweep 3)", () => {
    const TILDE = /~\s?\$?\{?\d|~\$\{/;
    const bad: string[] = [];
    for (const f of SOURCES) {
      const r = rel(f);
      if (!swept(r)) continue;
      for (const { lit } of literalsOf(stripForCasing(read(f)))) {
        if (TILDE.test(lit)) bad.push(r + ": " + lit.slice(0, 70));
      }
    }
    expect(bad, "spell the estimate About (aboutLabel in shared/duration)").toEqual([]);
  });

  // Sectioning law, V4 revision (Dave 2026-08-18): CONTENT lists label every
  // group; NAV lists are headerless by design (More entirely; Brain carries
  // exactly one mini-caps boundary label where user content begins). The nav
  // allowlist is explicit so a new lib-row surface must either label its
  // groups or be consciously registered as a nav list here.
  //
  // HEAD_IN_CALLER (2026-09-16): a lib-row leaf split out of its list --
  // AreasTab.tsx composes both under its own "Areas" sh2 head -- carries no
  // head of its own to find. Also a conscious registration, not a loophole:
  // add a file here only when its caller is known to head the list, same as
  // NAV_NO_HEAD is only for a list that heads nothing on purpose.
  it("every lib-row surface carries section heads or is a registered nav list", () => {
    const NAV_NO_HEAD = new Set(["more/MorePage.tsx", "more/SettingsPage.tsx"]);
    const HEAD_IN_CALLER = new Set(["life/cards/AreaItemStandard.tsx", "life/cards/HealthMiniAppCard.tsx"]);
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      if (NAV_NO_HEAD.has(rel(f))) {
        if (src.includes('className="sh2"')) bad.push(rel(f) + " [nav list grew a head]");
        continue;
      }
      if (HEAD_IN_CALLER.has(rel(f))) continue;
      if (src.includes('className="lib-row"') && !src.includes('"sh2')) bad.push(rel(f));
    }
    expect(bad).toEqual([]);
  });

  // V4: nav glyphs are drawn as filled shapes. AMENDED 2026-10-05 (Dave: "a type icon carries its type's colour",
  // never every icon the same brand red, D5): each destination wears its OWN tone through .cat-fg-*, and only JARVIS
  // itself (Chat) keeps the brand red (lib-ico-brand). More and Settings use the filledIcon set; Brain's rows carry a
  // per-row colour; auto-filling stroke icons is the compass-blob bug and stays banned.
  it("nav lists wear the filled glyph in each destination's own tone", () => {
    for (const f of ["more/MorePage.tsx", "more/SettingsPage.tsx"]) {
      const src = read(join(SRC, f));
      expect(src, f).toMatch(/cat-fg-[a-z]+/);
      expect(src, f).toMatch(/filled(Settings)?Icon\(/);
    }
    const more = read(join(SRC, "more/MorePage.tsx"));
    // Not one flat red: at least four different tones are named, and brand red is Chat's alone.
    expect(new Set(more.match(/cat-fg-[a-z]+/g)).size, "more/MorePage.tsx: per-destination tones").toBeGreaterThanOrEqual(4);
    expect(more.match(/lib-ico-brand/g)?.length ?? 0, "more/MorePage.tsx: brand red is for JARVIS (Chat) only").toBe(1);
    expect(read(join(SRC, "brain/BrainPage.tsx")), "brain/BrainPage.tsx: each row draws its own colour").toMatch(/"lib-ico " \+ r\.color/);
    const filled = read(join(SRC, "shared/filledIcons.tsx"));
    // Quality law (Dave: "make sure all red icons are improved"): the filled
    // set comes from the professionally drawn Phosphor FILL weight; a return
    // to hand-poured fills fails here.
    expect(filled).toContain('@phosphor-icons/react');
    expect(filled).toContain('weight: "fill"');
  });

  it("the retired whitespace-cluster class never returns", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      if (read(f).includes("settings-group")) bad.push(rel(f));
    }
    expect(bad).toEqual([]);
  });

  it("ALL CAPS never appears in a source string, only via CSS", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      for (const m of read(f).matchAll(/>\s*([A-Z][A-Z ]{5,30})\s*</g)) {
        const t = m[1]!.trim();
        if (t.split(/\s+/).length > 1 && t === t.toUpperCase()) bad.push(rel(f) + ": " + t);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("LAW: the app never scolds", () => {
  // No shame vocabulary, and the app never diagnoses the user.
  it("no shame or diagnosis vocabulary in any rendered string", () => {
    // "lazy" is deliberately absent: React's own lazy() is everywhere, and no
    // copy in this app would use the word anyway. Every term here is prose.
    const banned = /\b(you failed|you forgot|you should have|procrastinat\w*|adhd|neglected|you always|you never|slacking|no excuse)\b/i;
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      // Strip comments first: a comment may legitimately NAME the condition
      // this law exists to prevent. Everything else on the line is copy,
      // whether it is quoted or bare JSX text.
      const body = read(f)
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .split("\n")
        .map((l) => l.replace(/\/\/.*$/, ""));
      body.forEach((line, i) => {
        if (banned.test(line)) bad.push(rel(f) + ":" + (i + 1) + " " + line.trim().slice(0, 80));
      });
    }
    expect(bad).toEqual([]);
  });
});

// A LIFE IS NEVER SCORED (2026-08-25, the Life View, pick 19).
//
// The research stance behind the whole Insights surface: an importance-
// weighted life score adds no validity over the parts (Collabra 2018), and a
// single number turns a mirror into a judge. So the review surfaces may
// count, name, and compare a month to its own past, and may never grade.
// Scoped to src/review because src/bigger legitimately ranks WORK
// (rankProjects orders a queue); ranking work is triage, ranking a life is a
// verdict.
describe("LAW: a life is never scored", () => {
  it("no grading vocabulary anywhere in the review surfaces", () => {
    const banned = /\b(score[sd]?|grade[sd]?|percentile|rank(ed|ing)?|out of 100|\d+%\s*(complete|done)|life score)\b/i;
    const bad: string[] = [];
    for (const f of SOURCES.filter((x) => rel(x).startsWith("review/"))) {
      const body = read(f)
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .split("\n")
        .map((l) => l.replace(/\/\/.*$/, "").replace(/\{\/\*[\s\S]*$/, ""));
      body.forEach((line, i) => {
        if (banned.test(line)) bad.push(rel(f) + ":" + (i + 1) + " " + line.trim().slice(0, 80));
      });
    }
    expect(bad).toEqual([]);
  });

  // The delta rule from the report carried to CSS: a month down on its past
  // is muted, never alarmed. The only emphasis a delta may take is the good
  // tone on a rise; accent or danger on a delta would make the number a
  // verdict about the reader.
  it("a delta is never dressed in accent or danger", () => {
    for (const m of CSS.matchAll(/^([^{\n]*rep-delta[^{\n]*)\{([^}]*)\}/gm)) {
      expect(m[2], m[1]!.trim() + " colors a delta like a verdict").not.toMatch(/var\(--accent\)|var\(--danger\)/);
    }
  });

  // And the down direction stays the base class: no stylesheet may ever grow
  // a rep-delta-down. The absence IS the design (down = muted, wordless).
  it("there is no down-delta class to dress", () => {
    expect(CSS).not.toContain("rep-delta-down");
  });
});

describe("LAW: icon-only controls are reachable", () => {
  it("a button whose only child is an icon carries an aria-label", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      for (const m of read(f).matchAll(/<button([^>]*)>\s*<[A-Z][A-Za-z]*\s+className="ic"[^>]*\/>\s*<\/button>/g)) {
        if (!/aria-label=/.test(m[1]!)) bad.push(rel(f));
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("LAW: stored shapes are versioned", () => {
  // Cost: the triage cache gained a field, the delta check never re-ran, and
  // deadlines would have been invisible on every thread already in the inbox.
  // Grandfathered: these nine predate the law and hold a single scalar or a
  // dismissed-flag, so there is no shape to evolve and renaming them would
  // throw away real user state (jarvis.appearance is Dave's chosen theme).
  // A NEW key must be versioned, and any of these that ever gains structure
  // must be versioned at that moment.
  const LEGACY = new Set([
    "jarvis.appearance", "jarvis.projstep.dismissed", "jarvis.events",
    "jarvis.attach.asked", "jarvis.setaside.last", "jarvis.firststep.dismissed",
    "jarvis.fresh.skip", "jarvis.suggestions.", "jarvis.pattern.dismissed",
  ]);

  it("every localStorage key carries a version suffix", () => {
    const bad = new Set<string>();
    for (const f of SOURCES) {
      for (const m of read(f).matchAll(/["'](jarvis\.[a-z0-9._]+)["']/g)) {
        const key = m[1]!;
        if (!/\.v\d+$/.test(key) && !LEGACY.has(key)) bad.add(key + "  (" + rel(f) + ")");
      }
    }
    expect([...bad]).toEqual([]);
  });

  // THE CHEVRON IS DRAWN, NOT DRAWN TWICE (Dave 2026-08-19, from a screenshot
  // of a mangled one on Today). `.chev` is a 7x12 box with two borders rotated
  // 45deg, so it only renders correctly on an EMPTY element. Twenty-one call
  // sites had put the class on an <svg> that already contained its own arrow:
  // the CSS then drew a rotated bordered box AROUND a second arrow, which is
  // the clipped smudge he photographed. Half the app was right and half was
  // wrong for months because nothing checked.
  it("the chevron class is never put on an svg", () => {
    const bad: string[] = [];
    for (const f of SOURCES) {
      if (/<svg[^>]*className="chev/.test(read(f))) bad.push(rel(f));
    }
    expect(bad).toEqual([]);
  });

  // ONE ICON DOOR (Dave 2026-08-22: "on the light version filled in icons
  // look MUCH better"). Light wears Phosphor's FILL weight, dark keeps the
  // lucide outline, and the pairing lives in shared/icons.tsx. A file that
  // imports lucide-react directly gets an icon with no filled twin, which
  // vanishes in light (the stylesheet hides .ic-out there) or, worse, stays
  // outline while everything around it fills. So there is exactly one door.
  it("nothing imports lucide-react except the icon module", () => {
    const bad = SOURCES
      .filter((f) => rel(f) !== "shared/icons.tsx" && /from "lucide-react"/.test(read(f)))
      .map(rel);
    expect(bad).toEqual([]);
  });

  // SECTIONS ARE DERIVED, NEVER TYPED (Dave 2026-08-22, pick 9). The Bigger
  // Picture head counted projects whose STATUS said active while the list
  // rendered all of them, so it read "Moving Now 5" over seven rows, one of
  // which carried a card saying nothing was moving there. A section head is a
  // claim about reality and must come from bucketOf, which reads real task
  // completion, not a field nobody has touched since the record was made.
  it("the bigger picture never sections by a typed status", () => {
    const src = read(SRC + "/bigger/BiggerPicturePage.tsx");
    expect(src).toContain("bucketOf");
    expect(/status === "active"/.test(src)).toBe(false);
  });

  // ONE WORD FOR ONE THING (pick 30). The project page called them Steps and
  // the Tasks tab called the same records Tasks, which taught him that filing
  // work into a project moved it somewhere else. Prop names may stay `step`;
  // the words a reader sees may not.
  //
  // TRACE-02 (2026-09-07): this scanned COMPONENTS, so it only ever read
  // .tsx, and global search's why-line rendered "Steps: pick the tiles" from
  // search/search.ts for as long as that line existed. Copy is not a
  // property of a file extension. The scan is every source now, plus the
  // label form a .ts file uses: a bare quoted "Steps" handed to a renderer,
  // which neither of the JSX patterns above can see.
  //
  // gym/metrics.ts is the one exemption and it is not a task: "Steps" there
  // is the Apple Health walking metric, whose name belongs to Apple.
  it("no surface calls a task a step", () => {
    const bad: string[] = [];
    const allowed = ["gym/metrics.ts"];
    for (const f of SOURCES) {
      if (allowed.includes(rel(f))) continue;
      for (const m of read(f).matchAll(/(placeholder|title|aria-label)="([^"]*\bSteps?\b[^"]*)"/g)) {
        bad.push(rel(f) + ": " + m[2]);
      }
      for (const m of read(f).matchAll(/>\s*(Steps?)\s*</g)) bad.push(rel(f) + ": " + m[1]);
      for (const m of read(f).matchAll(/"(Steps?)"/g)) bad.push(rel(f) + ": " + m[1]);
    }
    expect(bad).toEqual([]);
  });

  // THE HAND-DRAWN RATCHET (Dave 2026-08-22, sending examples of icons that
  // were still outline in light: the Today double-chevron, the Checklist
  // document, the note files). Not every icon came from a library -- 43
  // shapes were drawn inline as raw SVG, invisible to the icon pairing, and
  // they would have stayed outline in light while everything around them
  // filled. The 24 that NAME a thing were paired in shared/glyphs.tsx. What
  // is left is controls, which are supposed to stay outline. This number may
  // fall, never rise: a new hand-drawn glyph is a new icon with no filled
  // twin, and the mixed state comes straight back.
  it("hand-drawn icon SVGs do not multiply", () => {
    const n = SOURCES
      .filter((f) => rel(f) !== "shared/glyphs.tsx")
      .reduce((acc, f) => acc + [...read(f).matchAll(/<svg className="ic/g)].length, 0);
    expect(n).toBeLessThanOrEqual(43);
  });

  // Fill is for glyphs that NAME a thing. A control is operated WITH, and
  // Phosphor's fill weight turns those into blobs: a filled magnifier is a
  // disc, a filled "..." is a badge. Those stay outline in both themes.
  it("controls are never given a filled twin", () => {
    const src = read(SRC + "/shared/icons.tsx");
    for (const c of ["Search", "Ellipsis", "MoreHorizontal", "ChevronRight", "Plus", "X"]) {
      expect(src, `${c} must stay outline`).toMatch(new RegExp(`export const ${c} = [^;]*outline\\(`));
    }
  });

  // A SENDER OWNS ITS LINE (Dave's 10:30 screenshot, 2026-08-22). Mail
  // notices once took the one-line verb row, where the sender and the
  // subject split ~180px with the capsule and his phone rendered
  // "nikestrength H… Missi…": two fragments carrying less than one whole
  // sender. The one-line contract is for producers whose sub is a short
  // fused datum (Slid 3d, 9h ago); a sender is any length the world
  // chooses, so mail notices are ALWAYS the stacked card form.
  it("mail notices never take the one-line verb row", () => {
    const src = read(SRC + "/today/MailNotices.tsx");
    expect(/form="card"/.test(src)).toBe(true);
    expect(/form=\{[^}]*"row"/.test(src)).toBe(false);
  });

  // ARCHITECTURE C, THE HONESTY OF A TAG (Dave 2026-08-22, pick C).
  //
  // A tag is a saved filter. The temptation is to pour tagged tasks into
  // done/total so the bar moves, and the reason that is a lie is specific:
  // an ordinary task carries no completion date (only bills and recurring
  // tasks stamp lastDone), so a goal tagged Health on Tuesday would inherit
  // every Health task ever closed and open at 78% on the day it was born.
  //
  // This law RUNS the function rather than grepping it, because the property
  // is behavioural: no arrangement of tagged tasks may move the fraction.
  it("a tag never feeds a goal's done over total", () => {
    const goal = { id: "g", data: { title: "Get Fit", state: "on_track" as const, tags: ["health"] } };
    const done = [
      { id: "t1", data: { text: "a", category: "health", done: true } },
      { id: "t2", data: { text: "b", category: "health", done: true } },
    ];
    expect(reachOf(done, [], goal).progress).toBeNull();
    const mixed = [...done, { id: "t3", data: { text: "c", category: "health", done: false } }];
    expect(reachOf(mixed, [], goal).progress).toBeNull();
    // Filed work, and ONLY filed work, produces a denominator.
    const filed = [{ id: "t4", data: { text: "d", category: "health", done: true, projectId: "p" } }];
    const p = [{ id: "p", data: { title: "P", status: "active" as const, goalId: "g" } }];
    expect(reachOf([...mixed, ...filed], p, goal).progress).toEqual({ done: 1, total: 1, pct: 100 });
  });

  // A RED GLYPH WEARS THE BRAND, IN BOTH THEMES (Dave 2026-08-24: "make sure
  // all red icons in light version are Jarvis red. It looks a little off on
  // the icons there"). He was right, and the cause is the trap this codebase
  // has now hit three times: a token serving two roles gets changed for one
  // of them. --accent-chrome served the red TEXT on the page AND the red
  // glyphs on nav lists. Light took chrome down to #DA0012 so text could
  // clear 4.5:1 on paper, and every brand glyph in the app rode down with it.
  //
  // The catalog has said the right thing since V4.14: red is routed by JOB,
  // not flattened, and anything with no words in or on it takes the real
  // #FF2B3C under the 3:1 bar. This pins the token that finally implements it.
  it("brand glyphs take the glyph red, and light never pulls it down", () => {
    // AMENDED 2026-12-17 (Dave, P1 wrap-up ruling 8, "Mono, his catalog pick (tone:action, #101010 / #FFFFFF)"): the brand glyph is the action
    // colour, white in dark and #101010 in light; #FF2B3C is retired from it.
    expect(CSS, "the token exists and is the Mono glyph (white, the dark default)").toMatch(/--accent-glyph:\s*#FFFFFF/);
    for (const sel of ["\\:where\\(\\.lib-ico\\)", "\\.lib-ico-brand", "\\.tip-ico"]) {
      expect(CSS, sel + " must take the glyph red").toMatch(new RegExp(sel + "[^}]*var\\(--accent-glyph\\)"));
    }
    // No theme may redefine it. The whole point is that one value clears the
    // 3:1 glyph bar on black AND on paper, so there is nothing to override.
    // AMENDED 2026-09-27 (§AQ, Dave: "Make all red Jarvis red."): light may
    // set it to Jarvis Red #FF3B30 and to nothing else, which is not darker.
    // AMENDED 2026-09-28 (Dave): every red in light is the in-between
    // #E42C18, his pick, and to nothing else.
    // AMENDED 2026-12-18 (Dave, final picks, edition quiet-5, appearance.themes, role "Action"): the action colour now belongs to the
    // palette (Champagne's dark action is #F0E0C0, Glacier's is #BAE3FF, and so on), and the glyph is still the action colour. So a
    // [data-palette] block may set --accent-glyph, and to var(--hg-action) and nothing else, which is the same rule in the palette's words.
    for (const m of CSS.matchAll(/\[data-theme=[^\]]*\][^{]*\{[^}]*--accent-glyph\s*:\s*([^;}]+)/g)) {
      if (m[0].includes("data-palette")) {
        expect(m[1]!.trim(), "a palette's --accent-glyph can only be its action role").toBe("var(--hg-action)");
        continue;
      }
      // AMENDED 2026-09-29 (Dave, the approved light palette): the action red #D12416.
      // AMENDED 2026-12-17 (Dave, ruling 8): the light action is Mono, #101010.
      expect(m[1]!.trim().toUpperCase(), "a theme's --accent-glyph can only be the light action colour").toBe("#101010");
    }
  });

  // ...and it is legal on the worst light ground it can land on. A glyph
  // carries no words, so the bar is 3:1, not 4.5:1. Computed as a real
  // relative-luminance ratio rather than eyeballed, because eyeballing is how
  // #DA0012 got onto the icons in the first place.
  it("the glyph red clears 3:1 on every light surface", () => {
    const lum = (hex: string) => {
      const v = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
    };
    const ratio = (a: string, b: string) => {
      const la = lum(a), lb = lum(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    // page, white card, and the strict constant the palette sweep judges by.
    // The warm cream page, card and chrome joined 2026-10-05 (Dave); the warm
    // raised grey (#ECE5DA) is not a ground for this pair, because light
    // paints its glyph red as the action red (#D12416, 4.22:1 there), never
    // the brand literal.
    // AMENDED 2026-12-17 (ruling 8, Mono): the light glyph is #101010 and the page and card are #FFFFFF and #F3F3F3 (ruling 7); the
    // warm raised greys stay as grounds. The dark glyph is white on #070707 and #202020 and the raised greys.
    for (const ground of ["#F3F4F9", "#FFFFFF", "#F3F3F3", "#F5F6F8", "#FAFAFB", "#F1F2F7", "#F2F2F7", "#FAF6F0", "#F3EEE6", "#FFFDFA", "#ECE5DA"]) {
      expect(ratio("#101010", ground), "light glyph on " + ground).toBeGreaterThanOrEqual(3);
    }
    for (const ground of ["#070707", "#202020", "#2C2723", "#36312D"]) {
      expect(ratio("#FFFFFF", ground), "dark glyph on " + ground).toBeGreaterThanOrEqual(3);
    }
  });

  // PICK 23, THE DAY IS PLANNED THROUGH THE UPWARD INDEX (2026-08-24). Plan
  // My Day has ranked goal-moving tasks above goalless ones since
  // 2026-08-09, but it could only SEE tasks filed under a project, so most of
  // his real work ranked as if it moved nothing. Both surfaces that build
  // plan candidates read the same index, or they will rank the same day
  // differently.
  it("plan candidates read the upward index, not the project chain alone", () => {
    for (const f of ["today/TodayFlow.tsx", "schedule/ScheduleFlow.tsx"]) {
      const src = read(SRC + "/" + f);
      expect(src, f).toMatch(/goal: goalTitleForTask\(goalIdx, t\)/);
      expect(src, f + " must not fall back to the filed-only lookup").not.toMatch(/goal: goalTitleOf\(/);
    }
  });

  // PICK 28, THE BRAIN IS NEVER TOLD A STORED GOAL STATUS. Every AI feature
  // in the app read `Run three times a week (on_track)` where on_track is the
  // field nothing updates, so the model has been reasoning about statuses
  // typed once, months ago. It gets the derived reading now.
  it("the AI context sends a derived goal status, never the stored one", () => {
    const src = read(SRC + "/ai/useAIContext.ts");
    expect(src).not.toMatch(/status: g\.data\.state/);
    expect(src).toMatch(/goalStatusForAI\(/);
    expect(src, "and never speaks about a dropped goal").toMatch(/liveGoals\(gl\)/);
  });

  // PICK 22, ONE SET OF ESTIMATES (2026-08-24). A project's stated size and
  // the block the planner puts on the calendar for the same work must come
  // from the same number. Two estimators drift, and the day the project says
  // "About 2h" while Plan My Day books 45 minutes is the day both stop being
  // believed.
  it("a project's size uses the planner's own learned durations", () => {
    const src = read(SRC + "/bigger/BiggerPictureFlow.tsx");
    // S4-Q28 (2026-09-04): the reader moved from the local-only log to the
    // window (see the law just below), but it is still the exact same
    // learnedDurations() call every candidate for this pick's evidence runs
    // through, so a project's stated size and the planner's block still
    // come from one estimator.
    expect(src).toMatch(/readCommittedDurationsWindowed\(supabase/);
    expect(src).toMatch(/setEstimates\(learnedDurations\(samples, Date\.now\(\)\)\)/);
    expect(src).toMatch(/estimateFor = useCallback/);
  });

  // ONE FILLED PRIMARY PER SCREEN, EVEN WHEN A SECOND DECISION ARRIVES
  // (capsule law X). An expired hold puts "Pick It Back Up" on a page that
  // already had a red "Mark Done", and two fills is the screen shouting
  // twice. Finishing drops to the quiet tier for that one case.
  it("an expired hold does not put a second red fill on the project page", () => {
    const src = read(SRC + "/projects/ProjectDetailPage.tsx");
    expect(src).toMatch(/className=\{"btn btn-block" \+ \(expired \? "" : " btn-primary"\)\}/);
  });

  // PICK 15, HEALTH IS DERIVED AND NEVER TYPED (Dave 2026-08-22).
  // GoalData.state has said whatever the goal was created with since Session
  // 6, and nothing anywhere updates it. A self-reported dashboard decaying
  // into confident nonsense is the oldest rule on this surface, and the goal
  // header was the last place still breaking it. Behavioural: a goal whose
  // stored state claims on_track, whose date has passed and whose finish line
  // is nowhere near, must read behind.
  it("a goal's health comes from evidence, not from its stored state", () => {
    const stale = { id: "g", data: { title: "G", state: "on_track" as const, by: "2026-01-01" } };
    const ctx = {
      reach: { filedIds: [], taggedIds: [], openTagged: 0, progress: null },
      tasks: [], projects: [], samples: [], today: "2026-08-24", now: Date.parse("2026-08-24T12:00:00Z"),
    };
    const state = { done: 1, target: 12, pct: 8, met: false, line: "" };
    expect(healthOf(stale, state, { kind: "count", target: 12 }, ctx, 4)).toBe("behind");
  });

  // PICK 13, A COUNT NEVER INHERITS THE HISTORY BEHIND IT. The same exposure
  // architecture C closed from the other direction: set "read 12 books" on a
  // goal watching Reading and, without the stamp, it opens at 40 of 12.
  it("a count measure counts forward from the day it was set", () => {
    const day = Date.parse("2026-08-24T12:00:00Z");
    const base = {
      reach: { filedIds: [], taggedIds: ["x"], openTagged: 0, progress: null },
      tasks: [], projects: [], today: "2026-08-24", now: day,
      samples: [{ id: "x", t: day - 400 * 86400000 }],
    };
    expect(measureState({ kind: "count", target: 12 }, base)!.done).toBe(0);
    expect(measureState({ kind: "count", target: 12, since: "2020-01-01" }, base)!.done).toBe(1);
  });

  // PICK 17, THE REASON IS WRITTEN BEFORE THE GOAL IS MARKED. A goal marked
  // dropped with no record of why is the exact state the feature exists to
  // prevent, and it is the unrecoverable half: the same ordering rule the
  // meeting booking follows (calendar first, then the reply).
  it("dropping a goal writes its decision first", () => {
    const src = read(SRC + "/bigger/BiggerPictureFlow.tsx");
    const drop = src.slice(src.indexOf("const dropGoal"), src.indexOf("const dropGoal") + 900);
    expect(drop).toMatch(/decisionsSvc\.create/);
    expect(drop.indexOf("decisionsSvc.create")).toBeLessThan(drop.indexOf("dropped: {"));
  });

  // PICK 29 (Dave 2026-08-22, filed under "Remove: pays for the rest"). The
  // Noticed whisper is off Today for good. It was not deleted: the same offer
  // lives on What JARVIS Knows, which is the page about what JARVIS noticed.
  it("the Noticed line stays off the home page", () => {
    const page = read(SRC + "/today/TodayPage.tsx");
    expect(page).not.toMatch(/\{suggestions\}/);
    const flow = read(SRC + "/today/TodayFlow.tsx");
    expect(flow).not.toMatch(/<TodaySuggestions/);
    expect(read(SRC + "/brain/strands/StrandsPage.tsx")).toMatch(/<TodaySuggestions/);
  });

  // EVERY DAY PILL DECLARES ITS LIGHT INK. The pills are the palette colour
  // on a 16% tint of THEMSELVES: in dark that composites to a near-black chip
  // and reads fine, in light it composites to a pale wash of the same hue and
  // sky measured 1.6:1 (sweep 2026-08-21). A new pill that forgets its light
  // variant repeats that bug silently, so the pairing is checked here.
  it("every day pill has a light-theme ink", () => {
    const pills = new Set([...CSS.matchAll(/^\.dp-([a-z]+)\s*\{/gm)].map((m) => m[1]!));
    const lit = new Set([...CSS.matchAll(/\[data-theme="light"\]\s*\.dp-([a-z]+)/g)].map((m) => m[1]!));
    expect([...pills].filter((p) => !lit.has(p))).toEqual([]);
  });

  // PICK 1 SURVIVES A MERGE. The Now card's second segment is the one place
  // on the home page where a single task says what it is for, and it is one
  // JSX expression deep inside a 1700-line flow that two sessions edit at
  // once. It has already survived one rebase; this is so the next one is not
  // a matter of luck. Verified end to end against the demo on 2026-08-24:
  // "About 45 min · Moves Weekly date night".
  // AMENDED (C-24, Astra, 2026-09-12): the offer moved from the Now card to
  // the headliner, and the ruling moved with it.
  //
  // REPEALED ON THE HEADLINER (Dave 2026-09-21, on a photograph of it: "get
  // rid of the blue subtext in pic 1 idk what that is or why it's there").
  // The line was "Moves <goal>" in .fact.sky, the only sky-coloured fact left
  // in the app, on the one row whose job is to say what to do NEXT. He could
  // not read it and did not want it. What survives is the half of the ruling
  // that was never about that row: a surface that LISTS tasks to plan a day
  // still says what each one is for, in plain ink, which is PlanDaySheet.
  it("the planner still says what a task moves, and the headliner does not", () => {
    const sheet = read(SRC + "/schedule/screens/PlanDaySheet.tsx");
    expect(sheet, "the planner keeps the lineage line").toMatch(/movesLine\(t\.goal, t\.text\)/);
    const src = read(SRC + "/today/TodayFlow.tsx");
    expect(src, "and the Now card must not deal a second task").not.toMatch(/\{gapMoves \?\? "Fits this gap"\}/);
    expect(src, "the headliner's reason slot is the placement alone").toMatch(/moveReason=\{movePlacement\}/);
    expect(src, "and nothing derives a lineage line for it any more").not.toMatch(/movesLine\(goalTitleForTask/);
    const hl = read(SRC + "/today/MoveHeadliner.tsx");
    expect(hl, "no sky ink on the headliner").not.toMatch(/fact sky/);
  });

  // A GOAL'S LINE IS DERIVED ONCE. Two passes over the same data drift: the
  // list row said "No projects yet" while the hero said "8 open in your
  // tags", and both were reading the truth from different functions. The
  // page and the detail view take the SAME reach object.
  it("the bigger picture reads a goal through reach, never a second derivation", () => {
    for (const f of ["bigger/BiggerPicturePage.tsx", "bigger/GoalDetailPage.tsx"]) {
      const src = read(SRC + "/" + f);
      expect(src, f + " must not re-derive").not.toMatch(/goalProgress\s*\(/);
      expect(src, f + " must speak through reachLine").toMatch(/reachLine\(/);
    }
  });
});

// THE TAPPABLE ROW OWNS ITS OWN AREA (2026-08-24).
//
// Two bugs from one week, both mine, both the same shape: something inside a
// row that is itself role="button" took area the row needed, and neither was
// visible in the markup.
describe("LAW: a row that is a button keeps its area", () => {
  // Dave tapped an event on Schedule and got the length editor. The until
  // button carried the standard -13px hit expansion, which every other
  // control in the app uses safely because they do not sit inside a tappable
  // row. Measured in Chromium: it reached 10px up into the title's box.
  //
  // The .row-stack[role="button"]::after revert the day before was the same
  // fact discovered the other way round, when Playwright reported ".row-stack
  // intercepts pointer events" and inline rename stopped working.
  //
  // Cap, not ban: sideways expansion costs a tappable row nothing, and a few
  // px vertically into genuinely empty space is fine. What is not fine is the
  // reflex of writing -13px because that is what the 44px law wants, in the
  // one place where 44px is not available without taking it from the row.
  it("no control nested in a tappable row reaches far vertically", () => {
    const bad: string[] = [];
    // class -> the tappable row it lives inside
    const nested: Record<string, string> = {
      "sched-until-btn": ".sched-row",
      "sched-badge-btn": ".sched-row",
      // Joined 2026-09-22: the time button carried -13px, written before
      // .sched-strip existed to clip it, and never re-measured after. 6 and
      // 3 are what .sched-row actually has free around it (see
      // components.css and the matching RUNGS entry in tools/visual-audit.mjs).
      "sched-time-btn": ".sched-row",
    };
    for (const [cls, row] of Object.entries(nested)) {
      const m = new RegExp("\\." + cls + "::after\\s*\\{([^}]*)\\}").exec(CSS);
      if (!m) { bad.push(`.${cls} has no ::after at all`); continue; }
      const inset = /inset:\s*([^;]+)/.exec(m[1] ?? "");
      if (!inset?.[1]) { bad.push(`.${cls} expands by something other than inset`); continue; }
      const parts = inset[1].trim().split(/\s+/).map((v) => Math.abs(parseFloat(v)) || 0);
      // top right bottom left, CSS shorthand rules
      const top = parts[0] ?? 0;
      const bottom = (parts.length >= 3 ? parts[2] : parts[0]) ?? 0;
      for (const [side, v] of [["top", top], ["bottom", bottom]] as [string, number][]) {
        if (v > 6) bad.push(`.${cls} reaches ${v}px ${side} inside ${row}, which is a button`);
      }
    }
    expect(bad).toEqual([]);
  });

  // .sched-actions is the orange swipe rail, positioned to bottom:0 of its
  // containing block. While the row was the only child of .sched-swipe-wrap
  // that was the row's height. B5 added the length editor as a second child,
  // so opening it grew the wrapper and the rail grew with it: measured 218px
  // of orange behind a 68px row, painting over the duration chips.
  //
  // The rail belongs to the row, so its containing block must contain only
  // the row. Anything the row expands INTO stays outside that box.
  it("the swipe rail's box holds the row and nothing that grows", () => {
    const jsx = read(SRC + "/schedule/screens/DayRow.tsx");
    // the strip exists, and both the actions and the row are inside it
    expect(jsx).toMatch(/className="sched-strip"/);
    const strip = jsx.indexOf('className="sched-strip"');
    const acts = jsx.indexOf('className="sched-actions"');
    const editor = jsx.indexOf('className="draft-edit-body"');
    expect(strip).toBeGreaterThan(-1);
    expect(acts).toBeGreaterThan(strip);
    // the editor is rendered after the strip closes, not inside it
    expect(editor).toBeGreaterThan(acts);
    // and the strip, not the wrapper, does the clipping
    expect(CSS).toMatch(/\.sched-strip\s*\{[^}]*overflow:\s*hidden/);
    expect(CSS).not.toMatch(/\.sched-swipe-wrap\s*\{[^}]*overflow:\s*hidden/);
  });
});

// TESTED IS NOT THE SAME AS WIRED (2026-08-24).
//
// The sweep that prompted this found ai/pregen.ts: 107 lines, six passing
// tests, a documented cap and a documented gate, and zero callers since the
// day it shipped. The tests all passed the whole time. Nothing in the suite
// could tell the difference between a feature and a well-tested library that
// the app never opens, which is how roughly a thousand lines accumulated
// without anyone deciding to keep them.
//
// So: a module is either reachable from the app, reachable from a serverless
// handler, or named below with the reason it is not. Anything else fails.
// The list is meant to shrink. Adding to it is a decision someone makes on
// purpose, in a commit, with a sentence saying why.
describe("LAW: every module is reachable, or is listed as not", () => {
  // Reachable means: some non-test file under src/ or api/ mentions it in an
  // import, static or dynamic. Deliberately crude, because the alternative is
  // a resolver, and a law nobody can read is a law nobody maintains.
  const ROOTS = [SRC, join(process.cwd(), "api")];

  // Not app code at all.
  const NOT_APP = [
    "main.tsx", "testMain.tsx",            // the two entry points
    "vite.config.ts", "vitest.config.ts",  // build config
    "notesSpec.ts", "tasksSpec.ts",        // written specs, read by people
    "emailBench.tsx",                      // bench harness, run by hand
    "condBench.tsx",                       // bench harness, run by hand
    "healthBench.tsx",                     // bench harness, run by hand
    "wholeDayBench.tsx",                   // the Whole Day card's bench, loaded in a real browser by laws/wholeDayRender.test.ts
    "score.ts",                            // golden-set scorer, run by hand
    "rowTap.scan.ts",                      // the row-tap law's scanner, run by laws/rowTap.test.ts
    // AMENDED 2026-09-26 (round 3): the one definition of red that the
    // Colour Key, F-04 and L1 read. Laws only; the app never imports it.
    "reds.ts",                             // the laws' shared reds, read by colourKey, browserWalk and laws tests
    "catalogSetup.ts",                     // vitest setupFile: runs the visual-catalog DOM checks after every jsdom test (vitest.config.ts)
    "sentenceCase.ts",                     // the casing law's sentence-case roster (Batch 1 casing, 2026-09-26), read by laws.test.ts
    // A serverless route is an entry point: Vercel reaches api/book.ts by
    // URL, exactly the way the browser reaches main.tsx, and nothing imports
    // either. The other api routes pass this law only because a comment
    // somewhere names them, which is luck rather than a rule; this one says
    // what it is.
    "book.ts",
    "booking-link.ts",
    "bookings.ts",
    "booking-busy.ts",
    // The agent gateway (docs/jarvis-unified, slice 02): an outside
    // assistant reaches api/agent.ts by URL with its own token; nothing in
    // the app imports it, by design.
    "agent.ts",
    // The Google token keep-alive (Foundation Fix Spec 2): Vercel's cron
    // reaches api/cron/token-keepalive.ts by URL on a schedule (vercel.json),
    // with the project's CRON_SECRET. Nothing imports it, by design.
    "token-keepalive.ts",
  ];

  // Written, tested, and NOT reachable from the running app. Each line is a
  // standing decision to keep the code, and owes a reason.
  const UNWIRED: Record<string, string> = {
    // 516 lines across four files. Pure logic for the Capacitor iOS bridge:
    // contact enrichment, EventKit and HealthKit de-duplication. The web
    // build has no bridge to call it, so it cannot be wired until there is an
    // iOS build to wire it INTO. bridge.ts is imported only by its own
    // siblings, which is what makes the folder an island rather than a
    // half-connected feature.
    "bridge.ts": "iOS only: no Capacitor bridge in the web build",
    "contactsMatch.ts": "iOS only: needs the Contacts bridge",
    "eventKitDedupe.ts": "iOS only: needs the EventKit bridge",
    "healthDedupe.ts": "iOS only: needs the HealthKit bridge",
    // UP-ATH-31 (2026-09-06, fork option A): the shape half of Apple Health
    // In. Turns a HealthKit sample into the workout and metric rows this app
    // stores, and refuses everything the health rails refuse (no energy, no
    // sleep stages, no metric enabled on the user's behalf). Same island as
    // its four siblings above, for the same reason: there is no bridge in the
    // web build to feed it.
    "healthImport.ts": "iOS only: needs the HealthKit bridge",
    // The writing system (2026-09-14): the jsdom layout shims a test imports
    // before it mounts the shared document editor. Test-only by design.
    "tiptapTest.ts": "test only: the layout shims for mounting DocEditor in jsdom",
    // The spending limit (2026-09-29): an in-memory stand-in for the budget
    // functions of migration 0043, imported by the handler tests only. The
    // rules themselves are proven against a real Postgres.
    "fakeBudgetRpc.ts": "test only: in-memory stand-in for the ai_budget functions, for handler tests",
    // 2026-09-29: a counting fake Gmail (labels, paged history, string history
    // ids), imported by the tests that measure what reading the inbox costs.
    "fakeMailbox.ts": "test only: a counting fake Gmail for the inbox refresh and cost tests",
    // 2026-09-29: sample notification mail (Google, DocuSign, UPS, Netflix,
    // one-time codes), imported by the notification tests only.
    "notificationFixtures.ts": "test only: sample notification mail for the notification tests",
    // The unified substrate (2026-10-03, slice 02): the person's side of
    // scoped context (preview, grant, export, import, revoke). The screens
    // that call it are the AI Hub, slice 04; the functions behind it are
    // proven by jarvis-core/supabase/tests/gateway.sh and its own tests.
    // (categoryTaps.ts left this list on 2026-10-03, slice 05: email/categories.ts
    // records the taps behind the Email tab's File Under.)
    // (fileStorage.ts left this list on 2026-09-02: files/FileStore routes
    // every upload through it, from the clip on Notes and Money.)
    // (HealthFlow.tsx left this list on 2026-09-05, HMN-F-06 option A: the
    // Brain's health area page mounts it behind the More row, on the Student
    // template. The law that pins that shape is further down this file.)
  };

  // Who mentions which module, built in ONE pass over every file rather than
  // one regex per module against every file.
  //
  // UP-LAUNCH-23 (2026-09-05): the old shape was 400 modules times 400 files
  // of regex over whole file bodies, which took a shade under five seconds
  // and then, when this session added a dozen modules, a shade over: the law
  // started failing intermittently on a TIMEOUT rather than on a finding,
  // which is the worst way for a law to fail. Same rule, same crudeness
  // (specifiers by their last path segment, no resolver), same answer, in one
  // pass. The map is stem -> the files that name it, so "reachable" can still
  // exclude a module's mention of itself.
  function referenceIndex(files: string[]): Map<string, Set<string>> {
    const byStem = new Map<string, Set<string>>();
    for (const f of files) {
      for (const m of read(f).matchAll(/["']([^"'\n]*[./][A-Za-z0-9_$.-]+)["']/g)) {
        const spec = m[1]!;
        const stem = spec.slice(Math.max(spec.lastIndexOf("/"), spec.lastIndexOf(".")) + 1);
        if (!stem) continue;
        const set = byStem.get(stem) ?? new Set<string>();
        set.add(f);
        byStem.set(stem, set);
      }
    }
    return byStem;
  }

  it("nothing is written, tested, and silently unreachable", () => {
    const files: string[] = [];
    for (const r of ROOTS) { try { walk(r, files); } catch { /* api/ may not exist */ } }
    const code = files.filter((f) => /\.(ts|tsx)$/.test(f) && !isTest(f) && !/\.d\.ts$/.test(f));
    const byStem = referenceIndex(files.filter((f) => /\.(ts|tsx)$/.test(f) && !isTest(f)));

    const orphans: string[] = [];
    for (const m of code) {
      const stem = m.replace(/^.*\//, "").replace(/\.(ts|tsx)$/, "");
      if (NOT_APP.includes(stem + (m.endsWith(".tsx") ? ".tsx" : ".ts"))) continue;
      const named = byStem.get(stem);
      // Its own mention of itself does not count as somebody importing it.
      if (named && [...named].some((f) => f !== m)) continue;
      const base = stem + (m.endsWith(".tsx") ? ".tsx" : ".ts");
      if (base in UNWIRED) continue;
      orphans.push(base);
    }
    expect(orphans).toEqual([]);
    // UP-MIND-07 (2026-09-05): this walks every source file and then scans
    // every OTHER source file for each one, so its cost grows with the
    // square of the tree and it crossed vitest's 5s default this session.
    // The assertion is untouched; it is simply given the time the scan
    // actually takes on a tree this size.
  }, 30000);

  // The other direction, and the one that makes the list shrink instead of
  // rot: once something IS wired, its excuse has to go. Without this the list
  // becomes a place stale names live forever and stop meaning anything.
  it("nothing on the unwired list is actually wired", () => {
    const files: string[] = [];
    for (const r of ROOTS) { try { walk(r, files); } catch { /* api/ may not exist */ } }
    const text = files
      .filter((f) => /\.(ts|tsx)$/.test(f) && !isTest(f))
      .map((f) => ({ f, t: read(f) }));
    const stale: string[] = [];
    for (const base of Object.keys(UNWIRED)) {
      const stem = base.replace(/\.(ts|tsx)$/, "");
      const own = files.find((f) => f.endsWith("/" + base));
      if (!own) { stale.push(base + " is on the list but no longer exists"); continue; }
      const re = new RegExp('["\'][^"\']*[./]' + stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '["\']');
      // Its own siblings do not count as wiring: that is exactly the shape
      // src/native/ has, four files importing each other and nothing else.
      // A bench harness (NOT_APP, run by hand and never part of the
      // production build) does not count either: healthBench.tsx exists
      // SPECIFICALLY to render HealthFlow for a visual check, which is the
      // opposite of AppShell reachability, not evidence of it.
      const dir = own.slice(0, own.lastIndexOf("/") + 1);
      if (text.some((s) => !s.f.startsWith(dir) && !NOT_APP.some((n) => s.f.endsWith("/" + n)) && re.test(s.t))) {
        stale.push(base + " IS wired now, take it off the list");
      }
    }
    expect(stale).toEqual([]);
  });

  // THE SERVERLESS HANDLERS NEVER READ import.meta.env (2026-10-10, Phase 0
  // refutation 2.1). substrate/flags.ts reads import.meta.env at module
  // load; under Node that line throws, so an api/ file that imported it,
  // directly or through anything it imports, would fail at cold start and
  // take every route in that function with it. Eight src modules read
  // import.meta.env today and no api file reaches any of them, which was
  // luck rather than a rule; this is the rule. api/ reads process.env
  // (env.test.ts holds both halves to .env.example), and a browser flag the
  // server needs comes through a pure module such as substrate/flagList.ts.
  it("no serverless handler names import.meta.env, directly or through what it imports", () => {
    const API = join(process.cwd().replace(/\\/g, "/"), "api");
    const CORE = join(process.cwd().replace(/\\/g, "/"), "../jarvis-core/src/index.ts");
    const apiFiles: string[] = [];
    try { walk(API, apiFiles); } catch { return; /* api/ may not exist */ }
    const handlers = apiFiles.filter((f) => /\.ts$/.test(f) && !isTest(f));
    expect(handlers.length).toBeGreaterThan(20);

    // Relative specifiers and the @core alias (vite.config.ts) resolve to a
    // file; a package name is somebody else's code and is not followed.
    const resolveSpec = (from: string, spec: string): string | null => {
      let base: string;
      if (spec === "@core") base = CORE;
      else if (spec.startsWith(".")) base = join(from.slice(0, from.lastIndexOf("/")), spec);
      else return null;
      base = base.replace(/\.(js|ts|tsx)$/, "");
      for (const c of [base + ".ts", base + ".tsx", base + "/index.ts", base]) {
        try { if (statSync(c).isFile()) return c; } catch { /* try the next shape */ }
      }
      return null;
    };
    // Every form that loads code: from "x", import "x", import("x"), require("x").
    // Type only imports are erased before the code runs, so they load nothing.
    const runtimeSpecs = (src: string) => [...src.replace(/\b(?:import|export)\s+type\s+[^;]*;/g, "")
      .matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"'\n]+)["']/g)].map((m) => m[1]!);

    const reachedFrom = new Map<string, string>();
    const queue = handlers.map((f) => [f, f] as [string, string]);
    while (queue.length) {
      const [f, root] = queue.shift()!;
      if (reachedFrom.has(f)) continue;
      reachedFrom.set(f, root);
      for (const spec of runtimeSpecs(read(f))) {
        const to = resolveSpec(f, spec);
        if (to && !reachedFrom.has(to)) queue.push([to, root]);
      }
    }
    // A comment may say the words (flagList.ts explains that it never
    // touches import.meta.env); only code that reads it throws.
    const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
    const here = process.cwd().replace(/\\/g, "/").length + 1;
    const bad = [...reachedFrom]
      .filter(([f]) => /import\.meta\.env/.test(code(read(f))))
      .map(([f, root]) => `${f.slice(here)} (reached from ${root.slice(here)})`);
    expect(bad, "import.meta.env throws under Node at module load; a handler that reaches it dies at cold start").toEqual([]);
  });
});

// ONE LIST OF LENGTHS (2026-08-24).
//
// schedule/durations.ts exists because PlanDaySheet had already grown a
// private copy of the duration list once. Today the sweep found a second
// fork: EventSheet declared 30m / 1h / 2h inline while the day row and the
// plan sheet offered six. The same event had a different set of lengths
// depending on which control you reached it through, and 45 minutes existed
// on two surfaces out of three.
//
// Cheap to break and invisible when broken, because a hard-coded chip row
// looks completely correct on its own screen.
describe("LAW: every surface offers the same lengths", () => {
  // Two things are wrong and everything else is a legitimate list of minutes.
  // A first pass banned every minute array in these folders and flagged the
  // reminder ladder (60/30/15/5) and the focus-sprint lengths (10/25/45),
  // which are different questions with their own named exports in their own
  // modules. A law that fires on correct code gets muted.
  //
  // So: the shared list may not be RETYPED, and no list of minutes may appear
  // in two files at once. That is exactly the shape all three real forks had.
  it("no schedule surface retypes the shared list, or shares one with another file", () => {
    const durations = read(join(SRC, "schedule/durations.ts"));
    const canon = [...durations.matchAll(/export const (\w+) = (\[[\d, ]+\])/g)]
      .map((m) => m[2]!.replace(/\s+/g, ""));
    const bad: string[] = [];
    const seen = new Map<string, string>();
    for (const f of SOURCES) {
      const r = rel(f);
      if (!r.startsWith("schedule/") && !r.startsWith("today/") && !r.startsWith("tasks/")) continue;
      if (r === "schedule/durations.ts") continue;
      const src = read(f).replace(/\/\*[\s\S]*?\*\//g, " ").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
      const lists = new Set<string>();
      for (const m of src.matchAll(/\[\s*\d{1,3}\s*(?:,\s*\d{1,3}\s*){1,}\]/g)) lists.add(m[0].replace(/\s+/g, ""));
      // The labelled-pair form EventSheet used, which the plain scan misses.
      for (const m of src.matchAll(/\[\s*\[\s*\d{1,3}\s*,\s*"[\dhm ]+"/g)) {
        bad.push(r + ": a labelled duration list, " + m[0].replace(/\s+/g, ""));
      }
      // A file that already imports a shared list and ALSO writes its own is
      // a fork by definition, even a shorter one. Without this, replacing
      // DUR_CHOICES.map with [30, 60, 120].map while leaving the import in
      // place passes both halves of this law, which is a plausible edit.
      const importsShared = /from "[^"]*durations"/.test(src);
      for (const l of lists) {
        if (canon.includes(l)) { bad.push(r + ": retypes the shared list " + l); continue; }
        if (importsShared) { bad.push(r + ": imports the shared list and declares " + l + " anyway"); continue; }
        const first = seen.get(l);
        if (first) bad.push(r + " and " + first + " both declare " + l);
        else seen.set(l, r);
      }
    }
    expect(bad).toEqual([]);
  });

  it("the surfaces that show lengths import the shared list", () => {
    for (const f of ["schedule/screens/EventSheet.tsx", "schedule/screens/DayRow.tsx", "schedule/screens/ProposedRow.tsx"]) {
      expect(read(join(SRC, f)), f + " must use DUR_CHOICES").toContain("DUR_CHOICES");
    }
  });
});

// A SERVICE'S SURFACE IS ITS PROMISE (2026-08-24).
//
// The module reachability law one section up catches a whole file nobody
// opens. It cannot catch a method nobody calls inside a file everybody does,
// which is the shape the strand store had: StrandsService is imported and
// rendered on the Brain page, and three of its ten methods had zero callers.
// Two of them, byDerivation and refreshEvidence, were the two halves of a
// behaviour the class comment promised out loud, "a re-derivation refreshes
// the existing strand's evidence instead of growing a twin", which therefore
// never happened. accept() returned null instead and the receipts were
// dropped, and the caller read that null as "the Brain is full" and said so
// in a toast, which was a lie every time.
//
// Scoped to named service classes rather than every exported symbol on
// purpose. A first pass over everything returned 266 hits, most of them
// constants read inside their own file, and a law with 266 exemptions is a
// list, not a law.
describe("LAW: a service method is called, or is listed as not", () => {
  const SERVICES = [
    "brain/strands/StrandsService.ts",
    "rules/LearnedRulesService.ts",
  ];

  // Written, and nothing calls it. Each owes a reason and is meant to go.
  //
  // Started at four on 2026-08-24 and reached zero the same day, which is
  // what the list is for. confirm() got the Still True button the sheet had
  // been missing. recordCorrection got two real correction points, and
  // contradict came alive with it. announceIfFirstUse was the last one, and
  // it came off exactly the way it said it would: the day resolve() got a
  // caller, and in the same commit, which is the law below.
  //
  // Empty is the goal state, not a bug in the scan. The two tests either
  // side of this object still run: the first now says every method is
  // called, the second has nothing to check.
  const UNCALLED: Record<string, string> = {};

  it("every service method is called from somewhere, or is named above", () => {
    const bad: string[] = [];
    for (const rel_ of SERVICES) {
      const file = join(SRC, rel_);
      const own = read(file);
      const cls = rel_.replace(/^.*\//, "").replace(/\.ts$/, "");
      // Two spaces of indent is a class member at the top level of the class.
      const methods = [...own.matchAll(/^ {2}(?:async )?(\w+)\s*\(/gm)]
        .map((m) => m[1]!)
        .filter((n) => n !== "constructor");
      expect(methods.length, rel_ + ": found no methods, the scan is broken").toBeGreaterThan(3);
      for (const n of methods) {
        const call = new RegExp("\\." + n + "\\s*\\(");
        // Its own file counts: a method that became a private helper of
        // another method on the same class is wired, not dead. That is what
        // refreshEvidence is now.
        const called = SOURCES.some((f) => (f === file ? call.test(own.replace(new RegExp("^ {2}(async )?" + n + "\\s*\\([\\s\\S]*?^ {2}\\}", "m"), "")) : call.test(read(f))));
        if (!called && !(cls + "." + n in UNCALLED)) bad.push(cls + "." + n);
      }
    }
    expect(bad).toEqual([]);
  });

  // The half that makes the list shrink instead of rot.
  it("nothing on the uncalled list is actually called", () => {
    const stale: string[] = [];
    for (const key of Object.keys(UNCALLED)) {
      const [cls, n] = key.split(".") as [string, string];
      const file = SERVICES.map((s) => join(SRC, s)).find((f) => f.endsWith("/" + cls + ".ts"));
      if (!file) { stale.push(key + ": no such service"); continue; }
      const call = new RegExp("\\." + n + "\\s*\\(");
      if (SOURCES.some((f) => f !== file && call.test(read(f)))) stale.push(key + " IS called now, take it off the list");
    }
    expect(stale).toEqual([]);
  });
});

// A RULE NEVER ACTS IN SILENCE (2026-08-24).
//
// rules/types.ts states the deal that licenses this whole engine: "Every rule
// announces itself on first use. Visibility is what licenses creating it
// without a tap." A rule is born from two corrections with no confirmation
// step, so the announcement is the only thing standing between "JARVIS
// learned something" and "the app changed my stuff and did not say so".
//
// Right now the engine is record-only by Dave's decision: corrections are
// observed and rules are created so they can be judged in What JARVIS
// Learned, and nothing calls resolve(), so no rule acts. That makes this law
// vacuously true today, which is exactly when it is worth writing: the moment
// someone wires resolve() to a decision point, this fails unless the
// announcement is wired in the same commit.
describe("LAW: applying a rule requires announcing it", () => {
  const svc = join(SRC, "rules/LearnedRulesService.ts");
  // Only files that actually HOLD a rules service count. Matching ".resolve("
  // alone found Promise.resolve and four unrelated services, which is the
  // kind of noise that gets a law muted.
  const holdsRules = (t: string) => /useRules\(\)|useOptionalRules\(\)|LearnedRulesService/.test(t);
  const callers = (method: string) =>
    SOURCES.filter((f) => {
      if (f === svc) return false;
      const t = read(f);
      return holdsRules(t) && new RegExp("\\." + method + "\\s*\\(").test(t);
    }).map(rel);

  it("nothing consults a rule without also announcing it on first use", () => {
    const applies = callers("resolve");
    const announces = callers("announceIfFirstUse");
    // Not "somebody somewhere announces": the file that ACTS on a rule is the
    // file that has to say so, because that is where first use happens.
    const silent = applies.filter((f) => !announces.includes(f));
    expect(silent, "these apply a learned rule without announcing it").toEqual([]);
  });

  // THE TRIGGER COMES FROM THE RAW LINE (2026-08-24).
  //
  // Both halves of the loop derive a trigger with aliasTrigger, and they have
  // to agree or a correction never matches its own lookup. They briefly did
  // not: both read `title`, which has been through titleCase, which
  // capitalises every meaningful word. "Elite Squad practice" became "Elite
  // Squad Practice" and the proper-noun heuristic then returned the ENTIRE
  // title, which is the safe-and-useless option triggers.ts explicitly
  // rejects. Nobody pastes the same full sentence twice, so no rule would
  // ever have been born.
  //
  // Nothing would have failed. No error, no warning, no wrong output: an
  // engine that quietly never learns anything, which is indistinguishable
  // from the engine being switched off.
  it("no trigger is ever derived from a title", () => {
    const bad: string[] = [];
    for (const f of SOURCES) {
      const src = read(f);
      if (!/aliasTrigger\(/.test(src)) continue;
      for (const m of src.matchAll(/aliasTrigger\(([^)]*)\)/g)) {
        const arg = m[1]!.trim();
        if (/title/i.test(arg)) bad.push(rel(f) + ": aliasTrigger(" + arg + ")");
      }
    }
    expect(bad, "titleCase destroys the capitalisation the trigger reads").toEqual([]);
  });

  // The correction points wired on 2026-08-24. Without them the engine is
  // back to where it was: a settings page that can only ever be empty.
  it("real corrections are still being recorded", () => {
    const rec = callers("recordCorrection");
    expect(rec).toContain("capture/QuickCapture.tsx");
    expect(rec).toContain("schedule/screens/PlanDaySheet.tsx");
  });

  // The announcement fires on first USE. In record-only mode nothing is ever
  // used, so nothing is ever announced, so a contradiction must die quietly:
  // "Forgot the rule X" about a rule he was never told existed is the same
  // lie as the strand toast that said the Brain was full when it was not.
  it("a rule that was never announced dies without a toast", () => {
    const src = read(svc);
    const body = /async contradict\([\s\S]*?\n  \}/.exec(src)?.[0] ?? "";
    expect(body, "contradict must guard its toast on announced").toMatch(/if\s*\(\s*rule\.data\.announced\s*\)/);
  });
});

// THE BAR HAS NO ROOM (Dave 2026-08-25: "when I do big picture wraps").
//
// A destination's page title and its tab label were one string, so naming a
// page Bigger Picture named a tab Bigger Picture, and at six tabs each one
// gets about 65px: four to seven characters at the tab type size. Fourteen
// wrapped onto two lines and pushed the bar taller than every other tab.
//
// The fix was to let the bar carry its own word. This is what stops the next
// long name from arriving without one.
describe("LAW: a tab label fits on one line", () => {
  // Measured against the bar, not guessed: six tabs across a 390px phone is
  // 65px each, and the tab type is small enough that eight characters is the
  // honest ceiling once the label has any padding at all.
  const MAX = 8;

  it("every destination's tab label is short enough for the bar", () => {
    const src = read(join(SRC, "shell/destinations.tsx"));
    const bad: string[] = [];
    for (const m of src.matchAll(/\{\s*key:\s*"(\w+)",\s*label:\s*"([^"]+)"(?:,\s*tabLabel:\s*"([^"]+)")?/g)) {
      const shown = m[3] ?? m[2]!;
      if (shown.length > MAX) bad.push(`${m[1]}: the bar would show "${shown}" (${shown.length} chars)`);
    }
    expect(bad, "give it a tabLabel").toEqual([]);
  });

  // And the bar must actually USE it. A tabLabel nothing reads is the same
  // wrap with an extra field.
  it("the bar renders the short label", () => {
    expect(read(join(SRC, "shell/TabBar.tsx"))).toContain("tabLabelOf");
  });
});

// LAW: A RECEIPT NAMES WHAT LANDED (Dave 2026-08-25, from the email audit).
//
// Six places in the mail module ran a batch of Gmail writes like this:
//
//     for (const r of hit) apiFor(r.account)?.modifyThread(r.id, [], ["INBOX"]).catch(() => {});
//     say(hit.length + " conversations archived");
//
// Every failure is swallowed by the empty catch, the number in the receipt is
// the size of the BATCH, and two of those sites feed the day's cleared count
// that this app's own copy calls "counted, never estimated". The mail comes
// back on the next load and the app never mentions it.
//
// The correct shape existed for one row (archiveRow un-hides it and says so)
// and was never generalised, so every batch written after it repeated the bug.
// settle.ts is that shape written once. This is what stops the seventh.
describe("LAW: a receipt names what landed, not what was attempted", () => {
  // The Gmail mutations. A read that fails shows an error state; a WRITE that
  // fails and is swallowed becomes a false receipt, which is the whole point.
  const MUTATIONS = /\b(modifyThread|trashThread|untrashThread|sendMessage|deleteDraft)\s*\(/;

  it("no mail write discards its failure with an empty catch", () => {
    const bad: string[] = [];
    for (const f of ALL) {
      if (isTest(f) || isBench(f)) continue;
      const r = rel(f);
      if (!r.startsWith("messages/") && !r.startsWith("today/") && !r.startsWith("connections/google/")) continue;
      const src = read(f);
      src.split("\n").forEach((line, i) => {
        // A comment quoting the bad shape is how settle.ts explains itself.
        if (/^\s*(\/\/|\*)/.test(line)) return;
        if (!MUTATIONS.test(line)) return;
        // `.catch(() => {})` on the same line, which is how all six were written.
        if (/\.catch\(\s*\(\s*\)\s*=>\s*\{\s*\}\s*\)/.test(line)) {
          bad.push(`${r}:${i + 1}  ${line.trim().slice(0, 90)}`);
        }
      });
    }
    expect(bad, "run it through settleAll and report the real count").toEqual([]);
  });

  // The other half. A batch may await honestly and still print the wrong
  // number, which is what "N archived" did while N was the input length.
  it("the batch sites route their receipts through settleLine", () => {
    const src = read(join(SRC, "messages/MessagesFlow.tsx"));
    expect(src, "MessagesFlow runs batch mail writes and must count them")
      .toContain("settleAll");
    expect(src, "and must report the counted result, not the batch size")
      .toContain("settleLine");
  });
});

// LAW L1: RED IS A VERB, NEVER A STATUS (Dave 2026-08-25, the Anti-Inbox
// catalog, adopted).
//
// The red badge is the single most-studied anxiety mechanic in email: it
// exploits the brain's need for closure, it only ever counts up, and it turns
// "you have mail" into "you are behind". Red in this app means TAP ME TO ACT.
// It never means you are late, and it never counts your failures.
// (AMENDED 2026-09-26, §AM: that is the BRAND red. Lateness takes the
// system red, the Colour Key's late; see the amendment at GUILT below.)
//
// Red marking a WIN is still red doing its job: the streak square that colors
// in on the finish screen is an accent because clearing the deck is the good
// outcome. What is banned is red attached to lateness, unreadness, or a
// count of undone things.
describe("LAW L1: red is a verb, never a status", () => {
  const EMAIL_PREFIXES = ["messages/", "today/MailNotices", "today/NoticeCard"];
  const inEmail = (f: string) => EMAIL_PREFIXES.some((p) => rel(f).startsWith(p));

  // Class names that describe a STATE OF FAILURE. If one of these is painted
  // with the accent anywhere in the stylesheet, red has become a status.
  //
  // "badge" and "count" were in this list and have been REMOVED. They named
  // a shape rather than a sin, and they cost two false positives on the day
  // the law went app-wide: `.promo-badge` is a glyph in a coloured circle,
  // and `.sched-badge` is the word "Overlaps" on a button whose aria-label
  // is "Overlaps another event, tap to fix". That second one is red doing
  // exactly its job. Red means TAP ME TO ACT, and a red thing you tap to
  // fix the problem it names is the definition, not a breach of it.
  //
  // Counts are still caught, harder than before, by the two structural
  // tests below: red plus a NUMBER at the render site, and red badge rules
  // with nobody to fill them. What is left here is the vocabulary of
  // lateness, which is a sin in any shape.
  //
  // AMENDED 2026-09-26 (§AM, the Colour Key; Dave's 2026-09-12 Astra ruling
  // that Apple's system colours as shipped are the palette, as text too).
  // Lateness in --sys-red IS the key now: late, overdue, over the limit and
  // missed are its red, on purpose, on every screen, and a correctly named
  // late fact in the system red is the key doing its job, not a status
  // slipped past this law. What the key forbids is the BRAND red on any of
  // it, because the brand red means "tap me" (§AM), and a lateness word in
  // it is exactly the guilt meter this law was written against. So the
  // colour group below is the tap reds and only the tap reds. The
  // .sched-badge note above is history too: the overlap word is the key's
  // amber where it cannot be tapped, and a capsule with a tap-red label
  // where it can. Unread was never lateness and never takes any red; that
  // half is its own assertion below, so narrowing this pattern lets nothing
  // through that it used to stop there.
  // AMENDED 2026-09-26 (round-2 review, the lead): "missed" joins the words.
  // The amendment above names missed with late and overdue, but the pattern
  // never checked it, so a missed reminder's time recoloured to the tap red
  // passed every law. Every other word and colour stays.
  // AMENDED 2026-09-26 (round-3 review, the lead): the laws amended that
  // day defined red three ways. The tap reds here left out --danger-tx,
  // which F-04 already counted as the words red (#CC051B in light), and the
  // words red's hexes, so a lateness rule hand-painted #B8001A passed. The
  // colour group is the one shared brand red now (laws/reds.ts), which the
  // Colour Key and F-04 read too: every token matched before (each --accent*
  // and --tint*, --on-light-red), plus --danger-tx, a reference with a
  // fallback, and the brand's hexes. The words and the rest are unchanged.
  const GUILT = new RegExp(String.raw`\.(?:[a-z-]*)(overdue|late|missed|unread|behind)(?:[a-z-]*)\b[^{]*\{[^}]*(?:${TAP_RED.source})`, "gi");
  // Unread is a state of the inbox, not of the user: no red of any kind,
  // the key's included (Anti-Inbox, 2026-08-25; the mail rail's white dot).
  // AMENDED 2026-09-26 (round-2 review, the lead): "behind" joins unread
  // here. Narrowing GUILT to the tap reds let a behind class take the system
  // red, and the amendment argued that only for late, overdue, over the
  // limit and missed. Behind is not late: it is the very "you are behind"
  // this law was written against, and the key files stalled work under
  // amber. So a behind class takes neither the brand red nor the system red.
  // Unread keeps every colour it was already denied.
  // AMENDED 2026-09-26 (round-3 review, the lead): "no red of any kind"
  // missed --danger-tx, which in dark is #FF453A, the system red itself, so
  // `.msg-unread-dot { color: var(--danger-tx); }` passed every law; and
  // --bad is defined in no sheet, so that entry checked nothing. The colour
  // group is the shared ANY_RED now (laws/reds.ts): every brand red above,
  // --sys-red and --red with their tints and fills, the red category's
  // inks, and the system red's hexes (#FF453A, #FF3B30) beside the brand's.
  // Every token it matched before still matches except the undefined --bad.
  const UNREAD_RED = new RegExp(String.raw`\.(?:[a-z-]*)(unread|behind)(?:[a-z-]*)\b[^{]*\{[^}]*(?:${ANY_RED.source})`, "gi");

  // WIDENED APP-WIDE 2026-08-25 (Dave). L1 was written for email and scoped
  // to email, which left the same mechanic running one tab over: the Tasks
  // tab wore a permanent red pill counting overdue + due-today. That is the
  // exact object the catalog was written against, and scoping the law to the
  // surface that happened to prompt it was the mistake. A law that only
  // holds where you first noticed the problem is a preference.
  // NARROWED 2026-09-01, BY RULING. Three separate catalog decisions that day
  // put red on lateness on purpose, each with the mechanic stated:
  //   the urgency chip: "Red: past due, distance in days, then weeks, capped"
  //   the due tile:     "Neutral until something is actually late, then
  //                      amber, then red"
  //   the count badge:  "Red only when something is genuinely overdue"
  // None of them is the object this law was widened against. That object was
  // a PERMANENT red pill counting overdue plus due-today, so red fired on a
  // day when nothing was late. The ruled classes are the opposite mechanic:
  // they do not exist at all until something has actually slipped, and the
  // late tile is a tap that lands on the Overdue filter, which is the law's
  // own definition of legal red ("a red thing you tap to fix the problem it
  // names"). So the two classes are named here, one by one, and everything
  // else stays under the rule. Adding a third means writing its ruling here.
  // AMENDED 2026-09-26 (§AM): the two are no longer exempt. They wear the
  // system red, which the pattern above no longer names, so they pass on
  // their own; an exemption now could only let the BRAND red onto a late
  // tile or chip, which is the one thing the key still forbids there. The
  // set stays empty on purpose, so a lateness class that needs the brand
  // red has to be argued for here, by name, with its ruling.
  const RULED_LATENESS = new Set<string>([]);
  it("no class anywhere paints lateness in the brand red, the red that means tap me", () => {
    const bad = [...CSS.matchAll(GUILT)]
      .map((m) => m[0].split("{")[0]!.trim())
      .filter((sel) => !RULED_LATENESS.has(sel));
    expect(bad, "red means tap me, never you are behind").toEqual([]);
  });
  it("no unread or behind class takes any red at all, the key's included", () => {
    const bad = [...CSS.matchAll(UNREAD_RED)].map((m) => m[0].split("{")[0]!.trim());
    expect(bad, "unread is a fact about the inbox and behind is amber at most, never a failure").toEqual([]);
  });
  // THE MAIL RAIL, PINNED (AMENDED 2026-09-26, round-4 review, the lead).
  // The amendment above cites "the mail rail's white dot", but no pattern
  // saw the rail: its unread state is its .on class and its lateness is its
  // .hot class, and neither word is in GUILT or UNREAD_RED. On main the
  // unread rail wore the brand red and every law passed; putting that back,
  // or the tap red on a hot rail, passed too. So the settled rail is pinned
  // here by rule (Colour Key, 2026-09-26): solid white is unread, amber is
  // due soon or a wait of weeks, the system red is a wait past the point an
  // email helps. Every rule in every sheet that names the rail is judged,
  // in either theme and inside an at-rule too: a rail that is not hot takes
  // no red of any kind, and a hot rail takes the system red, never the tap
  // red. Nothing above is narrowed by it.
  it("the mail rail wears the key: white unread, amber due, the system red late, the tap red never", () => {
    const bare = CSS.replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/@(?:media|supports|container|layer)[^{;]*\{/g, "");
    const bodies = new Map<string, string>();
    const bad: string[] = [];
    for (const m of bare.matchAll(/([^{}]*)\{([^}]*)\}/g)) {
      for (const one of m[1]!.split(",").map((x) => x.replace(/\s+/g, " ").trim())) {
        // Both mail rails: the Waiting rail (.msg-rail) and the 3px mark on a
        // machine sender's row (.mrail). AMENDED 2026-09-26: .mrail joined.
        if (!one || one.startsWith("@") || !/\.m(?:sg-)?rail(?![\w-])/.test(one)) continue;
        bodies.set(one, (bodies.get(one) ?? "") + m[2]!);
        const hot = /\.hot(?![\w-])/.test(one);
        if (hot ? TAP_RED.test(m[2]!) : ANY_RED.test(m[2]!)) bad.push(one + " -> " + m[2]!.trim());
      }
    }
    expect(bad, "the rail's red is the system red, and only a hot rail wears it").toEqual([]);
    expect(bodies.get(".msg-rail.on"), "unread is solid white, the primary ink")
      .toMatch(/background(?:-color)?:\s*var\(--tx-1\)/);
    for (const sel of [".msg-rail.hot", ".msg-rail.on.hot"]) {
      expect(bodies.get(sel), sel + " is late, the system red").toMatch(/var\(--sys-red\)/);
    }
    for (const sel of [".msg-rail.warm", ".msg-rail.on.warm", ".mrail.due"]) {
      expect(bodies.get(sel), sel + " is due, the key's amber").toMatch(/var\(--warn-fill\)/);
    }
    // The pins hold in every theme: any rule whose LAST compound is a rail
    // state and that paints the rail must paint it that state's colour, so a
    // [data-theme] twin cannot quietly turn unread grey or late amber.
    const paint = /(?:background(?:-color)?|box-shadow):\s*([^;]+)/g;
    const wrong: string[] = [];
    for (const [sel, body] of bodies) {
      const last = sel.split(" ").pop()!;
      const want = /\.hot(?![\w-])/.test(last) ? /var\(--sys-red\)/
        : /\.warm(?![\w-])|\.due(?![\w-])/.test(last) ? /var\(--warn-fill\)/
        : /\.msg-rail\.on(?![\w-])/.test(last) ? /var\(--tx-1\)/ : null;
      if (!want) continue;
      for (const m of body.matchAll(paint)) {
        if (/^(?:none|transparent|0)\b/.test(m[1]!.trim())) continue;
        if (!want.test(m[1]!)) wrong.push(sel + " -> " + m[0]);
      }
    }
    expect(wrong, "a rail state wears its own colour in every theme").toEqual([]);
  });
  it("the ruled lateness classes render only when something is actually late", () => {
    // The red is earned by the render condition, not by the class name. Both
    // sites must be gated in TodayPage.
    // AMENDED 2026-09-26 (§AM): the late tile is red from the FIRST late
    // task, not from the third; the key has no threshold, so "amber for one
    // or two" was a second meaning for amber. What this still holds is the
    // gate: the tile does not exist until something has actually slipped,
    // so red never fires on a day when nothing is late.
    const page = readFileSync(join(SRC, "today/TodayPage.tsx"), "utf8");
    expect(page, "no count threshold on lateness").not.toMatch(/summary\.overdue >= \d/);
    expect(page, "the late tile sits inside the overdue gate")
      .toMatch(/\{summary\.overdue > 0 && \((?:(?!\)\}\n)[\s\S])*?className="stat-tile st-late"/);
    expect(page).toMatch(/dist\.kind === "late" \? "u-late" : "u-today"/);
  });

  // THE SIN IS RED PLUS A NUMBER, not the word "badge" in a class name.
  //
  // Widening this test app-wide first flagged seven sites, and four of them
  // were `.promo-badge`: a 52px amber or purple circle holding a GLYPH. No
  // count, no red, no status of failure. The regex was matching the name of
  // the thing rather than the thing, which is a law grading vocabulary.
  //
  // So it now requires a NUMBER to be rendered inside the badge. A glyph
  // container called a badge is a container; a badge holding a count is the
  // guilt meter, whatever it is called.
  it("nothing renders a badge holding a count", () => {
    const bad: string[] = [];
    // A number, a counted expression, or a truncated overflow ("99+").
    const COUNTY = /\{[^}]*\b(count|length|total|overdue|due|unread|pending|remaining|n)\b[^}]*\}|>\s*\d+\s*<|"\d+\+"/;
    for (const f of COMPONENTS) {
      read(f).split("\n").forEach((line, i) => {
        if (!/className=["'{`][^"'}`]*\bbadge\b/.test(line)) return;
        if (!COUNTY.test(line)) return;
        bad.push(rel(f) + ":" + (i + 1));
      });
    }
    expect(bad, "a count on a tab is a guilt meter wearing a notification costume").toEqual([]);
  });

  // The CSS half of the same idea: no rule that paints a badge red may also
  // be the one a count lands in. Checked structurally rather than by name,
  // because the class that carried this for months was called `.tab-badge`
  // and looked perfectly innocent in a stylesheet.
  it("no red badge rule survives with nothing to fill it", () => {
    // AMENDED 2026-09-26 (round-4 review, the lead): red here was three
    // tokens of its own (--accent-fill, --sys-red, --on-light-red), so a
    // dead badge painted --tint, --accent, --danger-tx, --red, a hand hex or
    // a reference with a fallback passed, though L1 reads red from the one
    // shared definition. It is the shared ANY_RED now (laws/reds.ts), which
    // matches every token the old list did, their fills included.
    const reds = [...CSS.matchAll(new RegExp(String.raw`\.([a-z][a-z0-9-]*badge[a-z0-9-]*)\s*\{[^}]*(?:${ANY_RED.source})[^}]*\}`, "gi"))]
      .map((m) => m[1]!);
    const src = COMPONENTS.map((f) => read(f)).join("\n");
    const dead = reds.filter((c) => !new RegExp("\\b" + c + "\\b").test(src));
    // A red badge class with no user is a loaded gun in a drawer: the next
    // person to want a count finds it already styled and reaches for it.
    expect(dead, "delete unused red badge rules, do not leave them lying about").toEqual([]);
  });

  it("the shell hands NO tab a badge", () => {
    const shell = read(join(SRC, "shell/AppShell.tsx"));
    const m = /badges=\{\{([^}]*)\}\}/.exec(shell);
    expect(m?.[1]?.trim() ?? "", "no tab carries a count").toBe("");
  });

  it("no email copy counts unread mail at the user", () => {
    const bad: string[] = [];
    for (const f of ALL) {
      if (isTest(f) || isBench(f)) continue;
      read(f).split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return; // a comment may name the sin
        // "UNREAD" in caps is Gmail's LABEL, passed to modifyThread. The sin
        // is the WORD shown to a person, so the check is case-sensitive on
        // the lowercase form and wants a number beside it.
        if (/\d+\s+unread|unread\s+(mail|email|message)/.test(line)) bad.push(rel(f) + ":" + (i + 1));
      });
    }
    expect(bad, "the number of unread emails is never the headline").toEqual([]);
  });
});

// LAW: A SHELL ADDS NO PADDING TO THE ROW IT CARRIES (2026-08-26).
//
// MailSwipe wraps each mail row in a .task-row so the swipe gesture and
// reveal are the one shared mechanism. But .task-row is in the shared
// row-padding rule, because in TASKS it IS the row. Stacked around a .row
// that brings its own padding, the two padded every mail row with 24px of
// black: on Dave's phone that read as a 56pt dead gap after every single
// row, down the entire inbox, and a walk that measured .row instead of the
// block that contains it reported the list healthy.
//
// The fix is the .swipe-shell modifier, and this law holds both halves of
// it together: the wrapper must wear the class, and the class must zero the
// padding. Lose either and the ghosts return.
describe("LAW: a shell adds no padding to the row it carries", () => {
  it("every mail shell's task-row wears swipe-shell", () => {
    // Both mail swipe wrappers nest a padded .row; the first version of this
    // law named only MailSwipe and the very first walk after it found
    // LetGoSwipe still carrying the ghost on the Waiting On list.
    for (const f of ["messages/MailSwipe.tsx", "messages/LetGoSwipe.tsx"]) {
      expect(read(join(SRC, f)), f).toMatch(/"task-row swipe-shell"/);
    }
  });
  it("swipe-shell zeroes the padding the shared rule adds", () => {
    const m = CSS.match(/\.task-row\.swipe-shell\s*\{([^}]*)\}/);
    expect(m, "the swipe-shell rule must exist").toBeTruthy();
    expect(m![1]).toMatch(/padding:\s*0/);
    expect(m![1]).toMatch(/min-height:\s*0/);
  });
});

// LAW L4: NO SCREEN PROMISES A SCREEN (2026-08-26).
//
// BrainFlow carried a fallback reading "This area is coming soon." It was
// unreachable in practice, because every key the Brain hub offers is handled
// by a branch above it. It was not harmless. It was read as an App Store
// blocker twice: once by a session doc, once by me, both times by grepping
// for placeholder copy and believing what came back. Two people spent real
// time on a defect that did not exist.
//
// Shipped copy is a claim about what the app does. "Coming soon" claims a
// screen has not been built, and a screen that IS built should never say so.
// If a surface genuinely is not ready, it does not get a row on a hub.
describe("LAW L4: no screen promises a screen", () => {
  const EXCUSES = /coming soon|under construction|not (?:yet )?implemented|work in progress|\bTBD\b|\bTODO\b(?=[^a-z])|placeholder text|lorem ipsum/i;

  it("no shipped copy tells a person to come back later", () => {
    const bad: string[] = [];
    for (const f of ALL) {
      if (isTest(f) || isBench(f)) continue;
      read(f).split("\n").forEach((line, i) => {
        // A comment may name the sin: this law's own history is written in
        // one, and so is the note in BrainPage that records the fix.
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        // Only judge STRING LITERALS and JSX text, never identifiers.
        const copy = [
          ...[...line.matchAll(/"([^"\\]{4,120})"/g)].map((m) => m[1]!),
          ...[...line.matchAll(/>([^<>{}]{4,120})</g)].map((m) => m[1]!),
        ];
        if (copy.some((c) => EXCUSES.test(c))) bad.push(rel(f) + ":" + (i + 1) + " " + line.trim().slice(0, 60));
      });
    }
    expect(bad, "a screen that exists never says it does not").toEqual([]);
  });

  it("every area the Brain hub offers is actually routed", () => {
    // The structural version of the same rule: a hub row with nothing behind
    // it is the bug the copy was covering for. Catching it here means the
    // copy never has to exist.
    const page = read(join(SRC, "brain/BrainPage.tsx"));
    const flow = read(join(SRC, "brain/BrainFlow.tsx"));
    const keys = [...page.matchAll(/\{\s*key:\s*"([a-z]+)"/g)].map((m) => m[1]!);
    expect(keys.length, "the hub should still offer areas").toBeGreaterThanOrEqual(6);
    const unrouted = keys.filter((k) => !new RegExp('open\\.key === "' + k + '"').test(flow)
      && !new RegExp('^\\s*' + k + ':', "m").test(flow));
    expect(unrouted, "a row on the hub with nothing behind it").toEqual([]);
  });
});

// LAW L2: EVERY LIST HAS A FLOOR (Dave 2026-08-25, adopted with L1).
//
// Nothing in email scrolls forever. Every list ends with a visible line that
// says "That's everything." An edge you can reach is the difference between a
// task and an ocean, and it is the cheapest anxiety fix in the whole catalog.
describe("LAW L2: every list has a floor", () => {
  it("every email screen that renders a list also renders its floor", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const r = rel(f);
      if (!r.startsWith("messages/")) continue;
      // A SHEET is bounded by its own frame: you can see where a five-option
      // menu ends without being told. The floor is for lists you scroll, and
      // putting one under a modal's option list is noise, not reassurance.
      if (/Sheet\.tsx$/.test(r)) continue;
      const src = read(f);
      // A list surface is one that lays rows out in the flat-list container.
      if (!src.includes("list-flat")) continue;
      if (!/ListFloor|list-floor|sweep-floor/.test(src)) bad.push(r);
    }
    expect(bad, "import ListFloor and end the list with it").toEqual([]);
  });

  // SHARED-F-18 (2026-09-05): a floor may only say "That's everything." when
  // it really is everything. The unreachable count prop is gone; what a
  // truncated list owes instead is words plus a way to the rest, which is
  // what EMAIL-F-18 gave the mail list. This pins that: the one paged list in
  // the app must not end on the bare floor.
  it("a paged list does not claim to be complete", () => {
    const src = read(join(SRC, "messages/MessagesFlow.tsx"));
    const floor = src.slice(src.indexOf("const mailFloor"), src.indexOf("const mailFloor") + 600);
    expect(floor, "the paged mail list still branches on atEnd").toMatch(/atEnd \?/);
    expect(floor, "and still offers the next page rather than a bare count").toMatch(/Load More/);
  });

  it("the floor's words answer 'am I done', not 'is the array empty'", () => {
    const src = read(join(SRC, "shared/ListFloor.tsx"));
    expect(src).toContain("That's everything.");
    // Judged on the CODE, not the prose: the first cut read its own comment
    // (which names the banned phrases in order to ban them) and failed.
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
    expect(code, "the floor answers 'am I done', not 'is the array empty'")
      .not.toMatch(/end of list|no more items|nothing to show/i);
  });
});

// GYM CATALOG §4.1, THE BACK-OFF WEEK IS NEVER "DELOAD" AND NEVER RED
// (2026-08-27). A lighter week is a plan a coach wrote on purpose, not a
// status the athlete should feel bad about -- the exact reasoning L1 already
// applied to red as a status rather than a verb. "Deload" reads as failure
// (the catalog's own ruling); the app calls it a back-off week, everywhere.
describe("LAW: a back-off week is never called deload and never rendered red", () => {
  it("no gym source ever writes the word deload as copy (comments may name the ban)", () => {
    // Comments are allowed to SAY the banned word in order to explain why it
    // is banned -- same allowance the "app never scolds" law makes above.
    // What may never happen is the word reaching a screen.
    const bad: string[] = [];
    for (const f of SOURCES.filter((x) => rel(x).startsWith("gym/"))) {
      const code = read(f)
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
      if (/deload/i.test(code)) bad.push(rel(f));
    }
    expect(bad, 'a lighter week is a "back-off week", never a "deload"').toEqual([]);
  });

  it("nothing that renders a week's back-off state pairs it with a red or danger class", () => {
    // A structural check, not a vocabulary list: any line that mentions
    // backOff and ALSO reaches for a red/danger/accent-fill class is the
    // exact bug this law exists to catch, whichever file it ships in.
    const RED = /\b(pill-red|btn-danger|--accent-fill|--danger-tx|--sys-red)\b/;
    const bad: string[] = [];
    for (const f of SOURCES.filter((x) => rel(x).startsWith("gym/") && x.endsWith(".tsx"))) {
      read(f).split("\n").forEach((line, i) => {
        if (/backOff/.test(line) && RED.test(line)) bad.push(`${rel(f)}:${i + 1} ${line.trim().slice(0, 90)}`);
      });
    }
    expect(bad, "a back-off week is a lighter plan, never a status painted red").toEqual([]);
  });

  it("the back-off tag uses the app's existing neutral pill, not a new red one", () => {
    const src = read(join(SRC, "gym/GymFlow.tsx"));
    expect(src, "back-off reads through .pill-subdued (the app's neutral pill)").toMatch(/backOff[\s\S]{0,80}pill-subdued|pill-subdued[\s\S]{0,80}week-back-off/);
  });
});

// ============================================================
// THE NOTICE LAWS (Dave 2026-08-29, after a full functional audit:
// "notifications show up on things that are already done. The buttons don't
// add any real value for the most part").
//
// The stale-notice bugs were not nine separate mistakes. They were one
// missing rule, broken nine times: a notice was built from something written
// down earlier -- a sweep receipt, a mail snapshot, a bookmark -- and then
// trusted for the rest of the day without ever asking the live data whether
// it was still true. These lock the rule in.
// ============================================================
describe("LAW: a notice proves itself before it renders", () => {
  it("the sweep receipt is never read straight into a card", () => {
    // liveMoved() is the checkpoint: it takes the receipt and the live task
    // list and drops everything since done, deleted, or re-dated. Anything
    // reaching for receipt.moved to DISPLAY, rather than through liveMoved,
    // is the bug Dave photographed coming back.
    const src = read(join(SRC, "today/TodayFlow.tsx"));
    const bad = src.split("\n")
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => /sweepReceipt[?.]*\.moved/.test(l))
      // undoSweep and the welcome-back count are about what the sweep DID,
      // which is the one honest use of the raw receipt: it is history there,
      // not status.
      .filter(({ l }) => !/welcomeBack|undoSweep/.test(l))
      .map(({ l, i }) => `TodayFlow.tsx:${i + 1} ${l.trim().slice(0, 80)}`);
    expect(bad, "read the receipt through liveMoved(), never straight into a card").toEqual([]);
  });

  it("liveMoved actually checks done, existence, and the date", () => {
    const src = read(join(SRC, "tasks/autoSweep.ts"));
    const fn = src.slice(src.indexOf("export function liveMoved"));
    const body = fn.slice(0, fn.indexOf("\n}"));
    expect(body, "a task deleted since the sweep is not news").toMatch(/if \(!t\) return false/);
    expect(body, "a task finished since the sweep is not news -- the whole complaint").toMatch(/t\.data\.done/);
    expect(body, "a task re-dated since the sweep is not today's news").toMatch(/due === today/);
  });

  it("the Where You Were bookmark can be asked whether its thing still exists", () => {
    const src = read(join(SRC, "restore/whereYouWere.ts"));
    expect(src, "restorableSpot takes an existence check").toMatch(/exists\?: \(spot: WorkSpot\) => boolean/);
    expect(src, "and honours it").toMatch(/if \(exists && !exists\(spot\)\) return null/);
    // The caller has to actually pass one, or the parameter is decoration.
    const flow = read(join(SRC, "today/TodayFlow.tsx"));
    expect(flow, "Today looks the spot's target up before offering Resume").toMatch(/notesSvc\.note\(s\.id\)/);
  });

  it("acting on a mail card outlives the tab switch", () => {
    // AppShell remounts each flow by key, so in-memory "I handled this"
    // state resurrected replies he had already sent. Handled has to persist.
    const src = read(join(SRC, "today/MailNotices.tsx"));
    expect(src, "markDone persists, it does not only setState").toMatch(/const markDone[\s\S]{0,220}dismissNotice\(key, today\)/);
    const bad = src.split("\n")
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => /setDone\(\(d\) => \[\.\.\.d,/.test(l))
      .map(({ i }) => `MailNotices.tsx:${i + 1}`);
    expect(bad, "mark a card handled through markDone(), which writes it down").toEqual([]);
  });

  it("the notifications feed is given a clock, so a finished event stops notifying", () => {
    const feed = read(join(SRC, "notifications/feed.ts"));
    expect(feed, "buildFeed takes the time of day").toMatch(/nowHHMM\?: string/);
    expect(feed, "and drops events already over").toMatch(/e\.data\.end \?\? e\.data\.start\) > nowHHMM/);
    const flow = read(join(SRC, "notifications/NotificationsFlow.tsx"));
    expect(flow, "and the screen actually passes one").toMatch(/buildFeed\([\s\S]{0,120}nowHHMM/);
  });
});

describe("LAW: dismiss means only dismiss, and it expires", () => {
  it("no control labelled Dismiss performs a write", () => {
    // The sweep card's Dismiss used to run undoSweep: a swipe that silently
    // rewrote every moved task's due date back to yesterday, emptying Today
    // of work he had already seen arrive. Undo is a real action and keeps
    // its place -- under its own name, in the toast.
    const src = read(join(SRC, "today/TodayFlow.tsx"));
    const bad = src.split("\n")
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => /onDismiss=/.test(l) && /undoSweep|setDue|deleteTask|setAside\(/.test(l))
      .map(({ l, i }) => `TodayFlow.tsx:${i + 1} ${l.trim().slice(0, 80)}`);
    expect(bad, "a dismiss hides a card; it never edits the user's data").toEqual([]);
  });

  it("every notice on Today can be dismissed", () => {
    // The Resume card shipped with an empty swipe rail: the only exits were
    // taking it or waiting twelve hours, and any visit older than five
    // minutes re-armed it. A notice you cannot wave off is a notice you
    // learn to resent.
    const src = read(join(SRC, "today/TodayFlow.tsx"));
    const cards = src.split(/<NoticeCard\b/).slice(1);
    const bad = cards
      // To the closing tag on its OWN line. Plain indexOf("/>") stopped at
      // the first self-closing glyph inside a prop -- icon={<TargetGlyph />}
      // -- and truncated the card before its later props were seen.
      .map((c) => { const e = c.search(/\n\s*\/>/); return e === -1 ? c : c.slice(0, e); })
      .filter((c) => /key="/.test(c))
      .filter((c) => !/onDismiss|onDelete/.test(c))
      // A receipt reports something already finished and has nothing to
      // dismiss; the failed-sweep card is an error that must not be
      // swipeable away while the failure stands. So is the connection notice
      // (Foundation Fix Spec 1, with Spec 3: "no dismiss button"): a mailbox
      // that cannot be read is a standing failure, and a swipe that hid it
      // would be the false "all caught up" the whole spec exists to end.
      .filter((c) => !/key="(sweepfail|revisit|connection)"/.test(c))
      .map((c) => (c.match(/key="([^"]+)"/) ?? [])[1] ?? "?");
    expect(bad, "these notices offer no way out").toEqual([]);
  });

  it("a dismissal is day-keyed or expiring, never permanent", () => {
    const sweep = read(join(SRC, "tasks/autoSweep.ts"));
    expect(sweep, "the offered list ages out").toMatch(/DISMISS_DAYS/);
    expect(sweep, "and stores when, not just what").toMatch(/\{ id: string; day: string \}|Offer = \{ id/);
    const feed = read(join(SRC, "notifications/feed.ts"));
    expect(feed, "notification dismissals reset with the day").toMatch(/p\.day !== today/);
  });
});

// LAW 4: RED IS RATIONED, AND NOTHING IS RED BY DEFAULT (Dave 2026-08-29,
// Wave 3 of the notice audit).
//
// L1 already says red is a verb, not a status, and B15 already says one
// filled red per screen. Neither of them looks at the NOTICE TONE, which is
// the one red on this app's most-visited surface that nothing was counting.
//
// Two holes, both found by reading NoticeCard rather than by walking a
// screen:
//
// 1. THE FALLBACK WAS RED. `tone ?? "cat-fg-red"` meant a producer who
//    forgot to pass a tone shipped an alarm. Every caller happened to pass
//    one, so no screen was wrong -- which is precisely why it survived. The
//    next notice anyone adds would have been red until Dave found it.
//
// 2. RED WAS FREE. Any producer could type it, and one had: the monthly
//    report, a pleasant optional thing, wore the colour of a fire.
//
// So red on a notice is now an allowlist with a written reason, in the same
// shape as the one-filled-red law's EXCLUSIVE map. Adding a red notice means
// arguing for it here, in front of the other two, which is the point.
describe("LAW 4: red is rationed, and nothing is red by default", () => {
  it("NoticeCard's fallback tone is not red", () => {
    const src = read(join(SRC, "today/NoticeCard.tsx"));
    expect(src, "the fallback is named once, not typed three times")
      .toMatch(/const DEFAULT_TONE = "cat-fg-(?!red)[a-z]+"/);
    expect(src, "no tone fallback may be red").not.toMatch(/tone \?\? "cat-fg-red"/);
  });

  // Each entry is a render site allowed to be red, and why. The reason has
  // to be checkable by reading the file.
  const ALLOWED: Record<string, string> = {
    "messages/home.ts": "deadlineNotice, gated on byRank(t.by, now) <= 1, so the deadline is TODAY and nothing else reaches it",
  };

  it("no notice is red unless this law says so, by name and reason", () => {
    const bad: string[] = [];
    for (const f of SOURCES) {
      const name = rel(f);
      if (ALLOWED[name]) continue;
      read(f).split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return; // a comment may name the sin
        if (/tone\s*[=:]\s*["']cat-fg-red["']/.test(line)) bad.push(name + ":" + (i + 1));
      });
    }
    expect(bad, "red on a notice needs an argument, not a keystroke").toEqual([]);
  });

  // A diet is a number. Two producers, and the third one has to displace a
  // current holder rather than join them.
  it("the whole app has at most two red notice producers", () => {
    let n = 0;
    for (const f of SOURCES) {
      read(f).split("\n").forEach((line) => {
        if (/^\s*(\/\/|\*)/.test(line)) return;
        if (/tone\s*[=:]\s*["']cat-fg-red["']/.test(line)) n++;
      });
    }
    expect(n, "if a third red is worth having, one of the two is not").toBeLessThanOrEqual(2);
  });

  // Red claims urgency, so a red notice may not also be the calm one: any
  // red notice that declares a weight must declare the top band.
  //
  // THE ALLOWANCE FOR THE FAILED-SWEEP CARD IS REMOVED, 2026-10-13 (issue 106 V2), on Dave's ruling: "Recoverable
  // connection/problem banners are AMBER (Dave's ruling). Red is for unrecoverable only." (issue 102's hard constraints, from
  // "Banner color: Dave ruled AMBER", 2026-10-12). This law was the one place a recoverable problem on Today was allowed to be a
  // loud ranked notice: it pinned the failed-sweep card as red, then (issue 102) as amber and FAILING, the heaviest row in Your
  // Move. Issue 106 V2, approved by Dave, takes every recoverable problem out of the stream: "ONE slim amber row below the
  // greeting, actionable, and it disappears when resolved. Not a large red card at the top." So there is no such card left to pin
  // (its key is gone, and a slice of the file from it would be nonsense), and its allowance goes with it.
  // What replaces it is stricter, not looser: a recoverable problem on Today is not a notice at all (no card for the sweep, none
  // for the connection), it reaches the one problem row, and that row names no red and no tone of its own (its amber is the
  // Email strip's token). The red-notice laws above are untouched.
  it("a recoverable problem on Today is the one amber row, never a ranked notice and never red", () => {
    const flow = read(join(SRC, "today/TodayFlow.tsx"));
    expect(flow, "the failed sweep and the connection are not notice cards any more").not.toMatch(/key="(sweepfail|connection)"/);
    expect(flow, "both are problems of the one row").toMatch(/key: "sweepfail"/);
    expect(flow).toMatch(/key: "connection"/);
    expect(flow, "and the row is drawn").toMatch(/<ProblemRow problems=\{problems\} \/>/);
    const row = read(join(SRC, "today/ProblemRow.tsx"))
      .replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
    expect(row, "the row has no red and no tone of its own").not.toMatch(/cat-fg-|cat-bg-|--sys-red|--red\b|tone/);
  });
});

// LAW 5: ONE DOOR PER DESTINATION, PER SCREEN (Dave 2026-08-29, Wave 4 of
// the notice audit: "the buttons don't add any real value for the most
// part. There's no hierarchy").
//
// A duplicate door is two visible controls, rendered at the same time, that
// call the same handler. It looks like generosity and costs like clutter:
// the second control adds no capability, takes a real slot in the visual
// hierarchy, and makes the eye ask "are these different?" every single time.
// For an ADHD user, that question is the tax.
//
// The audit found eleven pairs. All eleven were fixed by GATING the weaker
// door, never by deleting the handler, so the destination is always
// reachable: it is reached from one place at a time instead of two.
//
// This test cannot see across files (TodayPage composing YourDay, the mail
// band's head over its own foot), so those fixes are pinned by the props
// that carry the signal, which IS checkable. Within a single file, the
// duplicate-handler scan is real.
describe("LAW 5: one door per destination, per screen", () => {
  // WHAT THIS CANNOT DO, said out loud: a source scan cannot evaluate
  // branch conditions, so two calls to one handler in a file are only a
  // finding if nothing gates them apart. The gate is the thing being
  // asserted, so the check is that a gate EXISTS beside each pair, which is
  // exactly what the eleven fixes added.
  const PAIRS: { file: string; handler: RegExp; gate: RegExp; why: string }[] = [
    {
      file: "messages/MessagesFlow.tsx",
      handler: /setWaitDeck\(0\)/g,
      gate: /triageState !== "ready"|WAVE 4/,
      why: "One at a Time was a launcher row AND a head link",
    },
    {
      file: "today/TodayPage.tsx",
      handler: /onClick=\{onSeeAllTasks\}/g,
      gate: /foldedTasks <= 0/,
      why: "the evening head See All sat above a fold receipt doing the same thing",
    },
    {
      file: "upnext/UpNextFlow.tsx",
      handler: /onClick=\{startWins\}/g,
      gate: /!offerWins &&/,
      why: "the Quick Wins chip and the Deal Five block button",
    },
  ];

  it("every known duplicate pair still has the gate that separated it", () => {
    for (const p of PAIRS) {
      const src = read(join(SRC, p.file));
      const n = [...src.matchAll(p.handler)].length;
      if (n < 2) continue; // one door left: the pair was collapsed outright
      expect(src, `${p.file}: ${p.why}`).toMatch(p.gate);
    }
  });

  // The cross-file fixes each thread ONE prop whose only job is to tell the
  // outer component that the inner one is already showing the door. Delete
  // the prop and the duplicate silently returns, so the props are the law.
  it("the cross-file gates are still wired end to end", () => {
    const page = read(join(SRC, "today/TodayPage.tsx"));
    const yourDay = read(join(SRC, "today/YourDay.tsx"));
    const flow = read(join(SRC, "today/TodayFlow.tsx"));
    const mail = read(join(SRC, "today/MailNotices.tsx"));

    // Plan Tomorrow: the Tomorrow section head owns it when there is a
    // Tomorrow section to head.
    expect(yourDay, "YourDay accepts tomorrowShown").toMatch(/tomorrowShown\?: boolean/);
    expect(yourDay, "and uses it to stand down").toMatch(/onPlanTomorrow && !tomorrowShown/);
    // AMENDED (Dave 2026-10-05, locked: a section's action lives in its head). An EMPTY Tomorrow is now its own head
    // carrying the one Plan Tomorrow capsule, so the prop is true for a Tomorrow with content or an empty one with
    // its head; YourDay still stands down in both, and the capsule is still in exactly one place.
    expect(page, "TodayPage supplies it from the head it actually renders, full or empty")
      .toMatch(/tomorrowShown=\{!!\(tomorrowSection \|\| tomorrowEmpty\)\}/);

    // Open Inbox: the band's foot receipt owns it when there is a residual.
    expect(mail, "MailNotices reports whether it drew a residual").toMatch(/onResidualChange/);
    expect(flow, "TodayFlow listens").toMatch(/onResidualChange=\{setMailResidual\}/);
    expect(flow, "and withholds the head's door while the foot has one")
      .toMatch(/!mailEmpty && !mailResidual/);
  });

  // The overdue pill was not a duplicate handler but a duplicate
  // DESTINATION: two pills, two numbers, one unfiltered list. Fixed by
  // sending it somewhere that matches what it counts.
  it("the due and overdue pills land in different places", () => {
    const page = read(join(SRC, "today/TodayPage.tsx"));
    expect(page, "overdue has its own destination").toMatch(/onSeeAllOverdue \?\? onSeeAllTasks/);
    const shell = read(join(SRC, "shell/AppShell.tsx"));
    // SHELL-F-12 (2026-09-05): the intents became one-shots with a nonce and
    // an onConsumed callback (shell/intents.ts). Same law, same destination,
    // the setter is now the intent's own fire().
    // MOVED WITH THE REMODEL (stage 2b, Alfred's audit 2026-12-19, item 10: Tasks FOLDS IN, "anything else is a question for the
    // talk bar"). The Tasks page and its filters are gone; the overdue door still lands on exactly what it counts, asked in the
    // conversation and answered from the records (chat/oneDoor readTaskList "late"), and the due door asks what is due today.
    expect(shell, "and the shell asks the question the overdue count answers")
      .toMatch(/onGoTasksOverdue=\{\(\) => askTalkBar\("What's late\?"\)\}/);
    expect(shell).toMatch(/onGoTasks=\{\(\) => askTalkBar\("What's due today\?"\)\}/);
  });

  // A label may only promise what its handler performs (catalog W3). The
  // repeats empty state said "New Repeating Event" over plain onNew.
  it("no button offers a repeating event from the plain new-event handler", () => {
    const sched = read(join(SRC, "schedule/screens/SchedulePage.tsx"));
    const bad = sched.split("\n").filter((l) => !/^\s*(\/\/|\*|\{?\/\*)/.test(l)
      && /New Repeating Event/.test(l) && /onClick=\{onNew\}/.test(l));
    expect(bad, "a second door with a false sign is worse than a second door").toEqual([]);
  });
});

// LAW 6: TASKS AUDIT 2026-08-29. Four findings from a screenshot review of
// the Tasks tab, each locked in so the fix cannot silently regress.
describe("LAW 6: Pick One picks, urgency survives Start, timed beats untimed, more is signalled", () => {
  // FINDING #1. "Pick One" opened the full edit sheet -- title, category,
  // due date, project, recurrence, plan -- for a button whose entire job was
  // to remove a decision. The app already had the right tool one tap over on
  // the capture bar (the lightning bolt, AppShell's openWhatNow ->
  // RightNowSheet), and it was never wired to this button.
  it("Tasks' Pick One reaches for onWhatNow before it reaches for the edit sheet", () => {
    const flow = read(join(SRC, "tasks/TasksFlow.tsx"));
    const pickOne = flow.slice(flow.indexOf("const pickOne = () => {"));
    const body = pickOne.slice(0, pickOne.indexOf("\n  };") + 5);
    expect(body, "onWhatNow is checked first").toMatch(/if \(onWhatNow\) \{ onWhatNow\(\); return; \}/);
    // LIFE (2026-09-01): TasksFlow mounts inside LifeFlow now; the shell
    // hands the same What Now to LifeFlow, and LifeFlow passes it through.
    const shell = read(join(SRC, "shell/AppShell.tsx"));
    expect(shell, "and AppShell actually wires it to the same What Now the lightning bolt uses")
      .toMatch(/<LifeFlow[^>]*onWhatNow=\{openFocus\}/);
    const life = read(join(SRC, "life/LifeFlow.tsx"));
    expect(life, "LifeFlow passes it through untouched").toMatch(/<TasksFlow[^>]*onWhatNow=\{onWhatNow\}/);
  });

  // FINDING #2. onStartTask is passed to every row unconditionally, so the
  // urgency label (OVERDUE, TODAY) can never reach the trailing slot: Start
  // always wins. Start is worth keeping on every row (A2, 2026-08-21), so
  // the fix is not to remove it; it is to stop the trailing slot from being
  // the only place urgency could ever render.
  it("an overdue or due-today row carries its urgency tag independent of whether Start renders", () => {
    const page = read(join(SRC, "tasks/screens/TasksPage.tsx"));
    // AMENDED 2026-09-01 (the ruled row, "Together" catalog). The tag is
    // the distance chip now (TODAY, 2 DAYS LATE, ...), computed by
    // distanceFor and rendered on the second line inside .r-k, which the
    // Start button never touches. Same law, new anatomy: the chip must not
    // depend on onStart, and the trailing fallback stays narrowed to "soon"
    // so it can never double up with the line above.
    expect(page, "the chip comes from the distance ladder, gated only by the Today mute")
      .toMatch(/const chip = dist && !t\.done && !\(muteToday && dist\.kind === "today"\) \? dist : null;/);
    expect(page, "the chip renders on the second line, never in the trailing slot")
      .toMatch(/\{chip && <span className=\{"r-goal fact " \+ \(chip\.kind === "late" \? "red" : "warn"\)\}>\{lineCase\(chip\.label\.toLowerCase\(\)\)\}<\/span>\}/);
    // AMENDED (Dave 2026-10-05, locked: no pill on a row). There is no Start pill to wait on any more, so the
    // fallback shows only for a caller that passes no Start (`!onStart`), still narrowed to "soon", so it can
    // never double up with the chip above or sit beside the row's quiet verb.
    expect(page, "the trailing fallback cannot double up with the chip")
      .toMatch(/!onStart && u && u\.kind === "soon" && <span className=\{"urgency " \+ URGENCY_CLASS\[u\.kind\]\}/);
  });

  // FINDING #3. partition() sorted by date only. Every row in "Today" shares
  // one date, so the sort was a no-op among them and an 8:30 AM if-then cue
  // could sit under three tasks with no time at all.
  it("today's list breaks a date tie by an if-then plan's time cue", () => {
    const filters = read(join(SRC, "tasks/filters.ts"));
    expect(filters, "the sort key reads the plan's time cue").toMatch(/plan\?\.cue\.kind === "time"/);
    expect(filters, "and folds it into the same key date alone used to be").toMatch(/\+ "T" \+ timeOf\(it\)/);
  });

  it("timeOf actually orders a timed task ahead of an untimed one on the same day", async () => {
    const { partition } = await import("../tasks/filters");
    const T = (id: string, due: string, time?: string) => ({
      id, data: { text: id, category: "", done: false, due, ...(time ? { plan: { cue: { kind: "time" as const, what: time }, then: "x" } } : {}) },
    });
    const items = [T("no-time-a", "2026-08-29"), T("timed", "2026-08-29", "08:30"), T("no-time-b", "2026-08-29")];
    const p = partition(items as never, "2026-08-29");
    expect(p.today.map((t) => t.id)[0], "the timed task leads its day").toBe("timed");
  });

  // FINDING #4. chip-row's own mask clips CONTENT to transparent, revealing
  // whatever sits behind it -- in dark theme, near-black behind a chip that
  // is already six-percent white on black, so the "fade" was invisible and
  // the screenshot that started this audit shows a hard cut on "Up". A
  // colour cue cannot work on that token pair; the fix was geometric.
  //
  // AMENDED 2026-09-02 (Fewer Buttons, Dave: "I don't like all those
  // floating buttons. There's way too many."; picked "One line of
  // dropdowns on the list head"). The chip rows are gone, and ChipRow with
  // them: the list head carries three menus (the view with the list's
  // count, the area, the grouping), each a shared HeadMenu whose panel is a
  // portal fixed to its capsule, so nothing overflows sideways and nothing
  // needs a "more" mark. The counts the chips carried live inside the
  // view menu, one per option.
  // REVERSED 2026-09-17, BY THE SAME PERSON (Dave, the Unified Headers
  // handoff: "unify the headers of Tasks, Reminders, Notes, Projects and
  // Goals using the attached mockups", and its mockup of this exact page).
  //
  // The 2026-09-02 ruling above -- one line of dropdowns, no chip rows --
  // was made about a page carrying two big buttons, six filter chips, a row
  // of area chips AND a floating card: six things before the first task.
  // The dropdown line fixed that, and then held every VIEW behind a menu on
  // the one page in the app where the view is the thing you change most.
  //
  // What the handoff keeps from the old ruling is the part that mattered:
  // ONE row, never wrapping, and nothing in it but workflow state. Area and
  // Group are still menus and still one tap away, in the options sheet,
  // which is now the same control on all five pages.
  //
  // AMENDED 2026-09-17, SAME DAY, BY MEASUREMENT (Dave, on a photograph of
  // the row mid-drag: "Look at what happens to the chips when they slide.
  // This is simply not going to work. Either trim the amount down, use a
  // dropdown idk"), twice more that day, and SETTLED 2026-09-18: "All of
  // these chips that are on the second row should be on the first row...
  // It should be one line across on every single page. If you drop down,
  // make the chips drop down so everything is on one row directly across."
  //
  // The chips were tried four ways in a day and every one of them ran into
  // the same wall: a chip row has to fit its WHOLE list on the screen. Four
  // chips with counts measure 458px of content in a 361px row. Without
  // counts, 351. Add the Area control this page needs and it is 429, or 522
  // once Group joins it. There is no arrangement of chips that holds seven
  // views and two cuts at phone width, and there never was.
  //
  // A menu shows one answer and hands its list to a panel, so it costs the
  // line one capsule whatever it holds. So the header is one line:
  //
  //     Today  |  Area  |  Group
  //
  // and the views got back everything the chips had taken off them: all
  // seven, in the handoff's order, each with its count. Overdue, Daily and
  // From Email are not in the options sheet any more, because they were
  // never secondary tools -- they are views, and this is where views live.
  //
  // The options sheet keeps what it should have kept all along: Select
  // Tasks and Upload a Syllabus. Things that do something.
  it("the Tasks views are one menu on a one-line header, with the cuts beside them", () => {
    const page = read(join(SRC, "tasks/screens/TasksPage.tsx"));
    expect(page, "the views are the shared header's menu").toMatch(/views=\{views\}/);
    expect(page, "and every filter this page has is in it, with its count")
      .toContain("const views: HeaderView[] = FILTERS.map((f) => ({ key: f, label: FILTER_LABEL[f], count: counts[f] || undefined }));");
    expect(page, "no view was left behind in the options sheet")
      .not.toMatch(/<OptionsSheet title="Tasks Options"[\s\S]*?FILTER_LABEL/);
    expect(page, "and there is no chip row left to overflow").not.toMatch(/hdr-chips|LEAD_FILTERS|MORE_FILTERS/);
    // TWO CUTS, ON THE SAME LINE. The same two HeadMenus this page has always
    // had, after the view, left to right.
    expect(page.match(/<HeadMenu/g)?.length, "two menus: Area and Group").toBe(2);
    expect(page, "both are on the header's one control line")
      .toMatch(/drops=\{[\s\S]*?ariaLabel="Area"[\s\S]*?ariaLabel="Group by"[\s\S]*?\)\}/);
    expect(page, "and neither is a sheet row")
      .not.toMatch(/<OptionsSheet title="Tasks Options"[\s\S]*?<HeadMenu/);
    expect(page, "nothing is pinned beside anything").not.toMatch(/\bmenu=\{/);
    // The header spends one line and the page does not add a second.
    const hdr = read(join(SRC, "shared/LifeHeader.tsx"));
    expect(hdr).toMatch(/<div className="hdr-controls">[\s\S]{0,240}?ariaLabel="View"[\s\S]{0,300}?\{drops\}\s*<\/div>/);
    const menu = read(join(SRC, "shared/HeadMenu.tsx"));
    expect(menu, "the panel is a portal fixed to the capsule, never clipped by a card")
      .toMatch(/createPortal\(/);
    expect(menu).toMatch(/getBoundingClientRect\(\)/);
    expect(CSS, "the panel is position: fixed").toMatch(/\.hmenu \{ position: fixed;/);
  });
});

// LAW 7: TASKS AUDIT 2026-08-29, SECOND PASS. The three findings held back
// from the first pass: the stacked CTAs, the chrome they cost, and a tag
// wearing another category's colour.
describe("LAW 7: one question gets one row, and a colour never speaks for a category that is not its own", () => {
  const page = () => read(join(SRC, "tasks/screens/TasksPage.tsx"));

  // FINDINGS A + B. Pick One and Just This One were two full-width buttons
  // stacked above the filters, so the first thing on the Tasks screen was a
  // decision about how to look at tasks, before any task. They answer the
  // same question (both rank with theOneThing) and shared one row from
  // 2026-08-29. The audit flagged whether the page should carry both.
  //
  // AMENDED 2026-09-02 (Fewer Buttons, Dave picked "Pick One alone; Just
  // This One lives inside it"). One red button on the page, full width.
  // Just This One is an action on the What Now sheet that button opens:
  // the same ranking, one door. The pair and its class are retired here.
  // AMENDED 2026-09-16 (START NOW, Dave: "No unexplained huge Pick One
  // button"). The decision killer is still one full-width primary with
  // nothing beside it; what changed is that it now NAMES the task it picked
  // and says what is ready on it, because a button that removes a decision
  // while explaining nothing about the decision is the shape he objected
  // to. Pick One survives underneath as the fallback for a caller that
  // mounts this page without a start card, exactly the way it already
  // survives without onWhatNow, so the law still has a fill to point at.
  // ONE DECISION KILLER, AND IT IS NOT A SLAB ANY MORE (Dave 2026-09-18:
  // "that massive pick one chip looks terrible... combine focus and pick one
  // and roll it all under focus"). Pick One was a full-width red fill under
  // the header that named nothing and opened a sheet to explain itself. The
  // sheet is gone into Focus, so what is left on this page is a door: one
  // control on the line the cuts already own, and no red fill at all.
  it("the Tasks page's door to Focus is a control, not a fill", () => {
    const src = page();
    expect(src, "the pair is gone").not.toMatch(/cta-pair|onOverwhelmed/);
    expect(src, "and the slab is gone with it").not.toMatch(/btn btn-primary btn-lg btn-block/);
    expect(src, "the door sits in the head").toMatch(/className="tasks-focus"/);
    expect(src, "and it is the only thing that opens Focus from here")
      .toBe(src.replace(/onPickOne/g, "onPickOne"));
    expect(src.match(/onClick=\{onPickOne\}/g)?.length, "one door").toBe(1);
    // And the card that stands in front of it carries exactly one primary.
    const card = read(join(SRC, "tasks/screens/StartCard.tsx"));
    expect(card.match(/btn-primary/g)?.length, "one primary on the card").toBe(1);
    // AMENDED: the name is drawn through titleCase now (the catalog's casing rule, Dave 2026-10-05), still the
    // picked task's own text and still printed on the card.
    expect(card, "which names what it picked").toMatch(/\{titleCase\(pick\.task\.data\.text\)\}/);
    expect(card, "and says what is ready on it").toMatch(/action\.ready/);
    // IT SAYS WHY ON ITS FACE (2026-09-18). It used to be asked, through a
    // Why This link into a sheet -- two taps for one line, and the line was
    // sometimes "nothing else is closer to due", which was the tell that the
    // pick had no reason. startPick makes no such pick now, so the reason is
    // printed on the card. Anchored on the JSX, not the file: the note above
    // this component still uses the old words to say what it replaced.
    // AMENDED 2026-09-26 (Colour Key sweep, lead decision #124): TWO FACTS,
    // NOT ONE JOIN. The one span with a typed middle dot held a late reason
    // in the same grey as what is ready (§AK V5.2, §AM F3). The reason is
    // now its own fact in its key colour, what is ready the fact after it,
    // and the stylesheet draws the dot between them. Still printed, still
    // first, still no sheet.
    expect(card, "the reason is printed, not hidden behind a link, in its key colour")
      .toMatch(/\{why && <span className=\{reasonClass\(why\)\}>\{why\}<\/span>\}/);
    expect(card, "and the reason leads the line, what is ready its own fact after it")
      .toMatch(/\{why && [^\n]*\n\s*\{action\.ready && <span className="fact">\{action\.ready\}<\/span>\}/);
    expect(card, "late reads red").toMatch(/\/ late\$\/\.test\(why\)\) return "fact red";/);
    expect(card, "due soon reads amber").toMatch(/\.test\(why\)\) return "fact warn";/);
    expect(card, "no typed dot joins them").not.toMatch(/\.join\(" \\u00b7 "\)|\.join\(" · "\)/);
    expect(card, "and no sheet opens off this card at all").not.toMatch(/createPortal|useState/);
  });

  // JUST THIS ONE MOVED HOME (2026-09-18). It was an action on the What Now
  // sheet, which Focus replaced. It is a mode of the Tasks LIST, not of the
  // screen that proposes a task, so it belongs to that list's own options --
  // and it is still one flag, still day-keyed, still heard by the page.
  it("Just This One is an action in the Tasks options, wired to the same flag", () => {
    const src = page();
    expect(src, "offered under the same vocabulary, in the options sheet")
      .toMatch(/key: "one", label: OVERWHELM_ENTER/);
    expect(src, "and never while it is already on").toMatch(/onJustThisOne && !overwhelmed/);
    const flow = read(join(SRC, "tasks/TasksFlow.tsx"));
    expect(flow, "the flow sets the day-keyed flag")
      .toMatch(/onJustThisOne=\{\(\) => \{ haptics\.selection\(\); setOverwhelmed\(setOverwhelmedFlag\(true, today\)\); \}\}/);
    expect(flow, "a mounted Tasks page hears the write").toMatch(/subscribeOverwhelmed\(\(\) => setOverwhelmed\(loadOverwhelmed\(todayISO\(\)\)\)\)/);
    expect(existsSync(join(SRC, "tasks/screens/RightNowSheet.tsx")), "the sheet it left is gone").toBe(false);
  });

  // Two reds of equal weight side by side is exactly what Law 4 rations.
  // Bare `.btn` is press-3 with `color: var(--tint)` -- red text -- so every
  // quiet action beside a red fill has to name a neutral variant. The sheet
  // this was written against is gone (2026-09-18); the screen that replaced
  // it, Focus, is where the rule now has to hold: one fill, and everything
  // beside it secondary.
  it("the quiet CTA is neutral, not accent-coloured text beside a red fill", () => {
    const focus = read(join(SRC, "upnext/FocusScreen.tsx"));
    for (const m of focus.matchAll(/className="btn ([a-z- ]*)"/g)) {
      const cls = m[1] ?? "";
      expect(/btn-primary|btn-secondary/.test(cls), "bare .btn beside a fill: " + cls).toBe(true);
    }
    // The CSS this relies on: bare .btn really is accent text, so if that
    // ever changes this law should be revisited rather than silently kept.
    expect(CSS, "bare .btn is still accent text, which is why secondary is required")
      .toMatch(/background: var\(--press-3\); color: var\(--tint\)/);
  });

  // FINDING C. categoryLine() joined every category into one string and the
  // whole string wore `cat-fg-{primary}`, so a Health+Money task rendered
  // MONEY in Health's green: a colour making a false claim, which is worse
  // than an uncoloured tag. The 2026-08-21 rule ("the primary keeps the
  // colour; the tags ride as plain facts") was right and unimplemented.
  it("only the primary category is coloured on a task row", () => {
    const src = page();
    // AMENDED 2026-09-01 (the ruled row) and again 2026-09-02 (The Row and
    // Health): the colour is the parent's glyph at the head of the second
    // line (ParentLineGlyph, whose tone is the parent's own category), and
    // nothing else; the category words, when they render, are all one
    // plain grey. Same law, stricter: not "only the first word is coloured"
    // but "no word is coloured", so a second category can never wear a
    // colour that is not its own.
    expect(src, "the row no longer paints the whole joined line one colour")
      .not.toMatch(/className=\{"eyebrow cat-fg-" \+ catColor\(t\.category\)\}/);
    // AMENDED 2026-10-09 (Dave, the pass-off, item 14, "all of it now": the category appears as a small chip with the project
    // name right next to it, replacing the colour dot). The colour is ONE chip, drawn by the shared CatChipLine, for ONE area:
    // the first named one (categoriesOf puts the primary first), found with .find, never a joined list. The project's name
    // beside it is the line's plain grey. The row itself still names no cat-fg- class: the chip is the one coloured thing.
    expect(src, "the shared chip carries the colour")
      .toMatch(/<CatChipLine category=\{chipCat\} text=\{chipWords\} \/>/);
    expect(src, "and it names one area, the first that has a name")
      .toMatch(/const chipCat = \[\.\.\.categoriesOf\(t\), parent\?\.cat\]\.find\(/);
    expect(src, "no category word is coloured").not.toMatch(/cat-fg-/);
    expect(src, "the old bar is gone").not.toMatch(/r-bar/);
    const chip = read(join(SRC, "shared/CatChipLine.tsx"));
    // AMENDED 2026-10-11 (Dave, "match the mock exactly", unified-chip-system-mockup-2026-10-09): the colour is the chip's
    // dot now, the area's name beside it plain. Still exactly one coloured thing per chip.
    expect(chip.match(/cat-bg-/g)?.length, "the chip line paints exactly one dot").toBe(1);
    expect(chip, "and the chip's name wears no category colour").not.toMatch(/cat-fg-/);
    expect(chip, "and the words beside it wear no category colour").toMatch(/<span className="r-goal-t"[^>]*>\{words\}<\/span>/);
  });

  it("categoriesOf puts the primary first, which is what the index-0 rule leans on", async () => {
    const { categoriesOf } = await import("../tasks/categories");
    expect(categoriesOf({ category: "health", extraCategories: ["money"] })).toEqual(["health", "money"]);
    // The primary is never duplicated into the tail, so index 0 is always
    // the one that owns the colour.
    expect(categoriesOf({ category: "health", extraCategories: ["health", "money"] })).toEqual(["health", "money"]);
  });
});

// LAW 8: SCHEDULE AUDIT 2026-08-29. A proposal proves itself before it
// renders and before it commits -- the day-plan draft joins the law the
// notices learned in Wave 1.
describe("LAW 8: a proposal proves itself before it renders, and Accept never deletes work", () => {
  // THE SCREENSHOT: "Brainstorm for app design company" committed at
  // 1:54 PM (a Start Fifteen block, sourceTaskId set) AND still proposed at
  // 5:00 PM by the standing draft. The draft is deliberately not redrafted
  // intra-day, so the fix is a render/accept-time filter, not a redraft.
  it("liveBlocks drops a block whose task the day already answered", async () => {
    const { liveBlocks } = await import("../dayloop/dayLoop");
    const blocks = [
      { taskId: "brainstorm", text: "Brainstorm", category: "work", start: "17:00", end: "17:45" },
      { taskId: "closet", text: "Clean out closet", category: "personal", start: "14:00", end: "14:45" },
    ];
    const dayEvents = [{ data: { sourceTaskId: "brainstorm" } }]; // the 1:54 Start block
    const live = liveBlocks(blocks, dayEvents, []);
    expect(live.map((b) => b.taskId)).toEqual(["closet"]);
  });

  it("liveBlocks drops done and deleted tasks, but only once tasks have loaded", async () => {
    const { liveBlocks } = await import("../dayloop/dayLoop");
    const blocks = [
      { taskId: "a", text: "A", category: "", start: "10:00", end: "10:45" },
      { taskId: "b", text: "B", category: "", start: "11:00", end: "11:45" },
      { taskId: "gone", text: "G", category: "", start: "12:00", end: "12:45" },
    ];
    const tasks = [
      { id: "a", data: { done: false } },
      { id: "b", data: { done: true } },
    ];
    expect(liveBlocks(blocks, [], tasks).map((b) => b.taskId)).toEqual(["a"]);
    // Tasks not loaded yet is "unknown", not "everything is deleted": an
    // empty list must not blank the card during the first paint.
    expect(liveBlocks(blocks, [], []).map((b) => b.taskId)).toEqual(["a", "b", "gone"]);
  });

  // Both surfaces go through the checkpoint: render AND accept, Schedule AND
  // Today. The accept half is the dangerous one -- commitPlan's supersede
  // sweep deletes a task's existing plan event (isPlanEvent is true for a
  // Start Fifteen block), so committing a stale draft deletes real work.
  it("both flows render and commit the live view, never the raw cache", () => {
    const sched = read(join(SRC, "schedule/ScheduleFlow.tsx"));
    expect(sched, "Schedule renders the filtered view").toMatch(/blocks: liveDraftBlocks/);
    expect(sched, "Schedule commits the filtered view").toMatch(/svc\.commitPlan\(selected, liveDraftBlocks\.map/);
    expect(sched, "and the footer stands down when nothing is live")
      .toMatch(/standingDraft && liveDraftBlocks\.length > 0 \? \(/);

    const today = read(join(SRC, "today/TodayFlow.tsx"));
    expect(today, "Today renders the filtered view").toMatch(/blocks: liveDraftBlocks/);
    expect(today, "Today recomputes live state at accept time, not from the render closure")
      .toMatch(/const live = liveBlocks\(dayDraft\.blocks, todayEvents, taskItems\);/);
    expect(today, "and commits exactly that").toMatch(/schedule\.commitPlan\(today, live\.map/);
  });

  // THE CHROME HALF OF THE AUDIT, pinned so it cannot quietly return.
  // TODAY DROPPED NOT TODAY ENTIRELY (Dave 2026-09-11: "Get rid of not
  // today"). Declining a draft is what NOT tapping Accept already does, and
  // the draft clears itself at midnight, so the button was a second way to do
  // nothing sitting beside the one way to do something. Schedule keeps its
  // own, where the draft is the whole screen and walking away is less
  // obvious; the law still holds it to the neutral variant there.
  it("wherever Not Today is still offered, it is never accent text beside the red Accept fill", () => {
    // ROUND 1 (2026-10-05, Dave's decision D2): Schedule's Not Today left the pair under the day card. Accept the Day is the one
    // filled primary there; Not Today is a line in the day head's overflow (SchedulePage's onDismissProposal), so no capsule
    // of any colour stands beside the red Accept fill.
    const flow = read(join(SRC, "schedule/ScheduleFlow.tsx"));
    expect(flow, "Accept the Day is the one button under the card").toMatch(/<div className="day-foot">\s*<button className="btn btn-primary btn-sm" onClick=\{\(\) => void acceptProposal\(\)\}>Accept the Day<\/button>\s*<\/div>/);
    expect(flow, "and Not Today is no longer drawn there").not.toMatch(/>Not Today</);
    expect(flow, "the flow hands the dismissal to the head").toMatch(/onDismissProposal: dismissProposal/);
    const pageSrc = read(join(SRC, "schedule/screens/SchedulePage.tsx"));
    expect(pageSrc, "the head's overflow carries Not Today").toMatch(/label: "Not Today", onPick: onDismissProposal/);
    // Today has no draft FOOT at all any more (Dave 2026-09-11: "Accept the
    // day and plan my day should be next to each other where plan my day
    // currently is"). Accept is handed to YourDay as its `primary` and rides
    // Plan My Day's row; Clear This Plan (once Not Today) is the last item behind the day head's overflow (Dave
    // 2026-10-05, locked: section-level actions live in the section head), because clearing a draft has to stay
    // reachable -- Plan My Day stands its AI refine down while one is standing.
    const today = read(join(SRC, "today/TodayFlow.tsx"));
    expect(today, "the floating draft foot is gone").not.toContain('<div className="day-foot">');
    expect(today, "Accept rides the plan row as one .plan-cta")
      .toMatch(/const draftPrimary = draftStanding \? \(\s*\n\s*<button className="plan-cta plan-cta-block"/);
    expect(today, "and Clear This Plan is the day head's overflow, never a loose line or a second pill")
      .toMatch(/onClearPlan=\{draftStanding \? dismissDraft : undefined\}/);
    expect(today, "no loose receipt line under the Anytime fold").not.toMatch(/<button className="receipt-line" onClick=\{dismissDraft\}>/);
    expect(today, "no btn-shaped Not Today on Today").not.toMatch(/className="btn[^"]*"[^>]*>Not Today</);
  });

  // HISTORY, three chapters now. Read all of them before touching this again.
  //
  // 2026-08-29 (Schedule audit): the day count ("1 Event · 5 Proposed") was
  // rendering in accent red WITH .grp's dotted alarm rule armed, inherited
  // from the detail-page group labels (Decided, Because, Details) because
  // SchedulePage happens to wrap its plan head in a .grp too. Red announcing
  // a status is the exact shape L1 bans, and nothing had chosen it -- it was
  // collateral. Both the colour and the rule were taken away.
  //
  // 2026-08-30 morning (the red comes home, approved from rendered previews):
  // the colour returned as --accent-chrome, reasoning that the offence had
  // been the inherited alarm rule, not the hue.
  //
  // 2026-08-30 evening (RED IS A VERB, from his phone): that lasted one
  // deploy. The selector's blast radius was wider than the previews showed --
  // the Anytime strip's "ANYTIME"/"N OPEN" sit in a .plan-head too, so the
  // screen grew THREE red labels while every tappable verb on it stayed
  // white: the exact inversion of Today, the page he holds up as the law
  // ("the today page is exactly how I want headers and buttons to deal with
  // red"). Heads and counts are information; information stays quiet. Red
  // belongs to the things a thumb can press.
  //
  // The invariant that survived all three passes: the dotted alarm rule
  // never comes back to a day head.
  it("day heads are quiet information; the alarm rule stays gone", () => {
    expect(CSS, "the day count and every .plan-head label read as information")
      .toMatch(/\.grp \.plan-head > \.eyebrow \{ color: var\(--tx-3\)/);
    expect(CSS, "and the dotted alarm rule stays gone, the original offence")
      .toMatch(/\.grp \.plan-head > \.eyebrow::after \{ content: none; \}/);
  });

  it("an open gap is an invitation, not an alarm", () => {
    const gap = /\.sched-gap \{[^}]*\}/.exec(CSS)?.[0] ?? "";
    expect(gap, "no accent fill or border on empty time").not.toMatch(/--accent|255,43,60|218,0,18/);
    expect(gap, "the dashed invitation shape survives the diet").toMatch(/dashed/);
  });

  it("Schedule opens on the day, where the action is", () => {
    const sched = read(join(SRC, "schedule/ScheduleFlow.tsx"));
    expect(sched).toMatch(/useState<"day" \| "week" \| "month" \| "repeats">\("day"\)/);
  });
});

// LAW 9: EMAIL AUDIT 2026-08-29. The ask decides the action -- in EVERY
// branch, and off a classifier that actually classifies.
describe("LAW 9: the ask decides the action, in every branch", () => {
  // Dave's four real Waiting On rows, verbatim from the 2026-08-29
  // screenshot. Three of the four said "Ask To Call", which is the exact
  // complaint mailAction.ts was written to fix, still live in the one
  // branch nothing tested.
  const REAL = [
    "Fisher v JAT",
    "Invoice",
    "18u east coast battle royal",
    "Nike Strength Re: Nike Strength / Order #51161",
  ];

  it("his real inbox no longer repeats one label down the section", async () => {
    const { decide } = await import("../messages/mailAction");
    const labels = REAL.map((s) => decide(s, "", 60).primary.label);
    // Was: Ask To Call / Ask For Status / Ask To Call / Ask To Call.
    expect(labels).toEqual(["Ask Again", "Ask For Status", "Ask Again", "Open a Dispute"]);
    // Two rows sharing "Ask Again" is CORRECT and not the bug: they are
    // genuinely the same ask, and the sender line under each distinguishes
    // them. The bug was three quarters of the section reading identically.
    expect(new Set(labels).size).toBeGreaterThanOrEqual(3);
  });

  // The law "the wait sets the tone, not the words on the button" already
  // existed and only ever exercised money_in, which already obeyed. Every
  // branch answers to it now, including the fallback that did not.
  it("no ask kind changes its verb purely because the thread got old", async () => {
    const { decide, askKindOf } = await import("../messages/mailAction");
    const perKind: Record<string, string> = {
      answer: "Fisher v JAT",
      money_in: "Invoice",
      goods: "Missing Items From Order #D2565",
      they_asked: "CALL ME",
      nothing: "Reservation Receipt",
    };
    for (const [kind, subject] of Object.entries(perKind)) {
      expect(askKindOf(subject), subject).toBe(kind);
      const labels = [2, 10, 60, 200].map((d) => decide(subject, "", d).primary.label);
      // goods is the one deliberate exception and says so in its branch:
      // Escalate hardens into Open a Dispute, which is a different ACTION
      // (a formal dispute), not the same ask reworded.
      if (kind === "goods") continue;
      expect(new Set(labels).size, `${kind} changed its verb with age: ${labels.join(" / ")}`).toBe(1);
    }
  });

  // A fake channel change may not take the primary slot. A.askToCall's own
  // channel is "email", so with no phone number it is another email, not a
  // new channel, and letting it lead is what collapsed the labels.
  it("only a real dial displaces Ask Again on a dead thread", async () => {
    const { decide } = await import("../messages/mailAction");
    const withPhone = decide("Fisher v JAT", "", 60, 0, { hasPhone: true });
    expect(withPhone.primary.label).toBe("Call Them");
    expect(withPhone.primary.channel).toBe("call");

    const without = decide("Fisher v JAT", "", 60);
    expect(without.primary.label).toBe("Ask Again");
    // Still reachable, never removed: it steps back one slot.
    expect(without.alternates.map((a) => a.label)).toContain("Ask To Call");
  });

  // The classifier bug: the group's closing \b sat right after \d, so the
  // order-number rule only matched a SINGLE digit. Every real order number
  // is longer than that, so that half of the goods rule never once fired.
  it("an order number classifies as goods at any length", async () => {
    const { askKindOf } = await import("../messages/mailAction");
    for (const s of ["Order #5", "Order #51161", "order 51161", "order#7", "Re: Order #D2565"]) {
      expect(askKindOf(s), s).toBe("goods");
    }
    // And the fix stays narrow: a bare word is still not an order problem.
    expect(askKindOf("ordering lunch")).toBe("answer");
  });

  // The mode card's one-line clamp was deliberate (equal card heights), so
  // what it clipped had to be the inferable half. EM1 / EM8 (2026-09-12):
  // the card is a Tools row now, and the row's job is to be HONEST about
  // its own number: it is unmuted and not account-filtered, unlike the
  // Sweep's count above it, and EMAIL-F-18's " so far" tail still holds
  // until the inbox has been read to the bottom. The law is that the sub
  // leads with the count and names its scope, so a disagreement with the
  // number above it is legible rather than silent.
  // AMENDED 2026-09-26 (Colour Key sweep, lead decision #199): ONE RUN, NO
  // TYPED DOTS. The line was up to four facts in one grey joined by three
  // typed middle dots (§AK V5.2, §AM F3) on a meta line. It is one sentence
  // now: the count, the senders, the account scope in words, and a "so far"
  // tail while the count is partial. Every protection stays: the count
  // leads, the senders follow, the scope is named, a partial count says so.
  // AMENDED 2026-09-26 (lead #70: singular at one): the line read "3 Threads
  // from 1 senders". Picking sender or senders needs the count in a
  // variable, and this law pinned the plural-only expression literally. The
  // sender count is still pinned to the list's own rows, now at the nearest
  // `const piles` above the row (the one the row reads), and the row must
  // name it with the singular at one. Every other protection is unchanged.
  it("Clean Out leads its sub with its own count and says what that count is of", () => {
    const src = read(join(SRC, "messages/MessagesFlow.tsx"));
    const at = src.indexOf('<div className="conn-name">Clean Out</div>');
    expect(at, "Clean Out is a Tools row").toBeGreaterThan(-1);
    const row = src.slice(at, at + 900);
    // E-29 (2026-09-12): counted over visibleRows, the list's own rows.
    // Casing sweep 3 (2026-09-27): the line runs through lineCase now.
    expect(row, "the thread count leads").toMatch(/lineCase\(\s*visibleRows\.length \+/);
    const decl = src.slice(src.lastIndexOf("const piles =", at), at);
    expect(decl, "the senders are counted over the list's own rows")
      .toMatch(/^const piles = senderPiles\(visibleRows, effTriage, vips\)\.length;/);
    expect(row, "then the sender count, singular at one")
      .toMatch(/" from " \+ piles \+ \(piles === 1 \? " sender" : " senders"\)/);
    expect(row, "the account scope, in words")
      .toMatch(/" in " \+ \(acctFilter \? acctLabel\(acctFilter\) : "all accounts"\)/);
    expect(row, "and a 'so far' tail until the inbox is read to the bottom")
      .toMatch(/\(atEnd \? "" : " so far"\)/);
    const meta = row.slice(row.indexOf('<div className="conn-meta">'), row.indexOf("</div>", row.indexOf('<div className="conn-meta">')));
    expect(meta, "the sub is the row's meta line").toMatch(/\bpiles\b/);
    expect(meta, "no typed dot on the meta line").not.toMatch(/\\u00b7|\u00b7/);
  });
});

// LAW 10: ONE TAXONOMY (Dave 2026-08-29, the unification: "there's just too
// much disconnect between the life, the areas of the life, the categories,
// the tasks... the way you would imagine folders are organized").
//
// The app ran TWO taxonomies for one concept. Categories: pointed at by id
// from every task, project, note, event, person and goal-tag -- 79 id-join
// sites. life_area: pointed at by exactly one optional field (Goal.areaId),
// created by no onboarding, and called "retired (state nobody maintained)"
// by GoalSheet's own comment -- while four screens labelled the CATEGORY
// picker "Area". Dave's screenshot of an Add Area sheet reading "No Areas
// Yet" beside nine categories is the disconnect photographed.
//
// The research pass (Things 3, PARA, Todoist, Linear) was unanimous: never
// two taxonomies for one concept; shallow spine (Area -> Project -> Task);
// parents optional but orphans conspicuous; empty containers never render.
// So: THE CATEGORY IS THE AREA. Your Life's frame is the same category ids
// Brain lists; the life_area entity is dereferenced from the page; the UI
// says "Area" everywhere and "Category" nowhere.
describe("LAW 10: one taxonomy -- the category is the area", () => {
  it("Your Life's frame is the categories, not a second entity", () => {
    const flow = read(join(SRC, "bigger/BiggerPictureFlow.tsx"));
    expect(flow, "the page receives the categories as its sections")
      .toMatch(/sections=\{\[\.\.\.categories\]/);
    expect(flow, "the flow no longer reads the retired area entity").not.toMatch(/useAreas/);
    expect(flow, "and no longer mounts its admin sheet").not.toMatch(/AreasSheet/);
  });

  // AMENDED 2026-09-26 (Colour Key sweep, lead decision #489): the pinned
  // line lived only in the unlensed frame, a return no lens reached, and
  // that frame is deleted. The rule it pinned lives in the lensed sections:
  // cards and ruled, goals and projects, each skips an empty area. So the
  // law now holds every sections.map in the page to that skip, and there
  // must be at least the four lens sites.
  it("a goal is homed by its first live tag, and empty areas render nothing", () => {
    const page = read(join(SRC, "bigger/BiggerPicturePage.tsx"));
    expect(page, "one home per goal: first tag that names a live section")
      .toMatch(/\(g\.data\.tags \?\? \[\]\)\.find\(\(t\) => sectionIds\.has\(t\)\)/);
    expect(page, "PARA: never ship empty containers")
      .toMatch(/if \(mine\.length === 0\) return null;/);
    const maps = page.split("{sections.map((c) => {").slice(1);
    expect(maps.length, "each lens draws its areas").toBeGreaterThanOrEqual(4);
    for (const m of maps) {
      expect(m.slice(0, m.indexOf("})}")), "every area section skips an empty area")
        .toMatch(/if \(mine\.length === 0\) return null;/);
    }
    // The guilt-render this replaces must not come back.
    expect(page).not.toMatch(/Nothing Live Here Yet/);
  });

  it("orphans are conspicuous, never forced into a parent", () => {
    const page = read(join(SRC, "bigger/BiggerPicturePage.tsx"));
    expect(page, "homeless goals float in Working Toward").toMatch(/Working Toward/);
    expect(page, "goal-less, area-less projects float in More Work").toMatch(/More Work/);
  });

  // THE TRACKER'S "CATEGORY" IS NOT THIS CONCEPT (2026-09-19, the Money
  // Tracker passoff). This law is about the app's OWN taxonomy: the thing
  // that used to be a Category and is now an Area, one word for one concept.
  // money/screens/TrackerScreen.tsx says "Spending by Category" about a
  // different taxonomy entirely -- Restaurants, Golf, Overdraft -- which a
  // bank assigns and a statement arrives carrying. Calling those Areas would
  // be the error this law exists to prevent, in reverse. The scan below
  // reaches visible strings that open on the word, and the Tracker's do not;
  // that is the ruling, not an oversight.
  it("the UI says Area; no screen labels the concept Category any more", () => {
    const bad: string[] = [];
    // Visible strings only: JSX text nodes and the label-ish props people
    // actually read. Identifiers, imports, css classes and comments are the
    // entity's own name and stay.
    const VISIBLE = /(?:>|label">|title=\{?"|placeholder="|aria-label=\{?")\s*(?:Your )?Categor(?:y|ies)\b/;
    for (const f of COMPONENTS) {
      read(f).split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*|\{\/\*)/.test(line)) return;
        if (VISIBLE.test(line)) bad.push(rel(f) + ":" + (i + 1));
      });
    }
    expect(bad, "one word for one concept, everywhere a user reads").toEqual([]);
  });

  it("the section head count is a count, never a score", () => {
    const page = read(join(SRC, "bigger/BiggerPicturePage.tsx"));
    // TWO HEAD SHAPES, ONE RULE (2026-09-18). The ruled lenses still count
    // through catHead(c, n) -- items shown, never percent done.
    // AMENDED 2026-09-26 (#489): the unlensed head that summed two piles is
    // deleted with its frame, so the alternative that matched it is gone and
    // the pin is the one head the page still draws.
    const cat = page.slice(page.indexOf("const catHead ="));
    expect(page, "items shown, not percent done").toMatch(/catHead\(c, mine\.length\)/);
    expect(cat.slice(0, cat.indexOf("</div>")), "and the head itself does no arithmetic").not.toMatch(/pct|%/);
    // The card view's shelf head carries NO number, which is Apple Music's
    // own shape (Dave: "Reference the formatting of Apple Music it's
    // perfect") and satisfies this law the short way: a head with nothing to
    // read cannot be read as a score. What it may never grow is one.
    const shelves = [...page.matchAll(/<CardShelf[^>]*>/g)].map((m) => m[0]);
    expect(shelves.length, "the card view heads its shelves").toBeGreaterThan(0);
    for (const h of shelves) expect(h, "no number on a shelf head").not.toMatch(/pct|%|length/);
  });
});

// LAW 11: THE FIVE-SCREEN SWEEP (Dave 2026-08-29, second screenshot pass).
// Five findings across Today, Tasks, Notes and Email, each with the same
// shape: a good rule already existed and one screen was quietly exempt.
describe("LAW 11: cards show their work, tags earn their shape, and no screen is exempt from the diet", () => {
  // FINDING 1, REPEALED (Dave 2026-09-09: "How did today feel is either
  // getting deleted right now, or you are going to offer me a solution right
  // now"). He took the first option. The card asked a question every evening
  // and he never wanted to answer it; a card whose only defence was that it
  // fed daySizing is a card that was costing more attention than it bought.
  // today/CheckIn.tsx is deleted, and the law that made sure it explained
  // itself goes with it rather than standing over a file nobody can open.
  it("the evening mood card is gone, and nothing renders it", () => {
    expect(existsSync(join(SRC, "today/CheckIn.tsx")), "CheckIn.tsx must stay deleted").toBe(false);
    for (const f of COMPONENTS) {
      expect(read(f), rel(f) + " must not mount the retired check-in").not.toMatch(/<CheckIn[\s/>]/);
    }
  });

  // FINDING 2. The urgency tag sat at the same size and weight as the
  // category text beside it, differing only in hue: "it blends in too
  // much". Form, not colour, is what survives a fast scan, so the tag is a
  // tinted chip now -- and on the Today filter the TODAY chip does not
  // render at all, because a tag repeated on every row of a filter named
  // for it says nothing. OVERDUE still shows everywhere.
  it("the urgency tag is a chip, and TODAY never renders on the filter that already says it", () => {
    const page = read(join(SRC, "tasks/screens/TasksPage.tsx"));
    // AMENDED 2026-09-01 (the ruled row): the chip is .uchip, the same one
    // Today's dealt row wears, tinted from its own colour (warn for today,
    // the system red for late). The mute rule is unchanged.
    // AMENDED 2026-10-05 (Dave, D10: no filled chip or capsule inside a list row): the distance is the key's amber or red as
    // plain text, a .fact, never a filled .uchip. The mute rule below is unchanged.
    expect(page, "distance class on the row tag").toMatch(/"r-goal fact " \+ \(chip\.kind === "late" \? "red" : "warn"\)/);
    expect(page, "and no filled chip on the task row").not.toMatch(/"uchip " \+ \(chip\.kind/);
    expect(page, "TODAY muted where redundant, LATE untouched")
      .toMatch(/!\(muteToday && dist\.kind === "today"\)/);
    expect(page, "the mute is the today filter, nothing else")
      .toMatch(/muteToday=\{filter === "today"\}/);
    expect(CSS, "the chip is a tint of the tag's own colour, not a new colour")
      .toMatch(/\.ruled \.uchip\.u-today \{ color: var\(--warn\); background: var\(--warn-tint\); \}/);
    // AMENDED 2026-09-26 (round-4 review, the lead): "tinted from its own
    // colour" was false for the late chip. Its wash was --red-tint, which is
    // the BRAND red's wash (the tap red at 16% in dark, the words red at 10%
    // in light), so the late word sat on the tap red. The wash is mixed from
    // the system red now, the mix the shared red urgency chip uses; the
    // today chip's pin and every check above are unchanged.
    // AMENDED 2026-10-05 (Dave, the warm neutrals): the wash is the --late-wash token, 14% in light and 8% in dark.
    expect(CSS).toMatch(/\.ruled \.uchip\.u-late  \{ color: var\(--sys-red\); background: color-mix\(in srgb, var\(--sys-red\) var\(--late-wash\), transparent\); \}/);
  });

  // FINDING 3, FOUR CHAPTERS. Read the history before changing this.
  //
  // 2026-08-24 (I3): Today's heads were quieted, "one accent head per
  // screen"; every other tab kept shouting. Search had ELEVEN red heads down
  // one screen.
  //
  // 2026-08-29 (five-screen sweep): the diet went app-wide and the only plain
  // .sh2 left was YourDay's "Now".
  //
  // 2026-08-30 morning (the red comes home): read Dave's "mirror the home
  // page red rules" as an allowlist of accent heads and gave Notes "All
  // Notes" in accent, approved from rendered previews.
  //
  // 2026-08-30 evening (RED IS A VERB, from his phone): the reference is
  // Today itself -- "the today page is exactly how I want headers and
  // buttons to deal with red laws. Apply them." Today's heads (EMAIL,
  // REMINDERS) are quiet; its red lives on the verbs (Take 1:00 PM, Draft
  // It, Ask Again, Clear All) and on the ONE sanctioned head naming the
  // screen's live moment: "Now". So: heads are quiet everywhere, "Now" is
  // the single exception, and red text belongs to tappable things (.pill-act
  // verbs, .see-all, .block-add -- all buttons, all correctly red).
  //
  // This pass also closed a hole: the old scan matched the exact string
  // className="sh2", so a head wearing a VARIANT class (sh2-caps on
  // Templates and Brain's "Your Areas", which re-stated the accent) slid
  // straight past the law. The scan now flags any .sh2 that does not carry
  // sh2-quiet, whatever else rides in the className.
  it("every section head is quiet, Today's Now too; red text is for verbs", () => {
    const offenders: string[] = [];
    for (const f of COMPONENTS) {
      // AMENDED 2026-09-26 (Dave's pick): the C-38 exemption for the Brain
      // hub's Shaping JARVIS Now and Needs You ("not quiet, they are the
      // page's live top", 2026-09-12) is repealed. They are quiet like every
      // other head, so BrainTop.tsx is scanned like any other file.
      // AMENDED 2026-10-05 (the round-1 review, D4: brand red only on what you can tap): Today's Now was the one sanctioned
      // red head ("the only section about this minute"). It is not tappable, so it is neutral like the rest, and YourDay is
      // scanned like any other file.
      read(f).split("\n").forEach((line, i) => {
        const m = line.match(/className="([^"]*\bsh2\b[^"]*)"/);
        if (m && !m[1]!.includes("sh2-quiet")) offenders.push(rel(f) + ":" + (i + 1));
      });
    }
    expect(offenders, "every head must carry sh2-quiet").toEqual([]);
    // The day's head exists and is quiet, so this cannot pass by the file having lost it.
    expect(read(join(SRC, "today/YourDay.tsx"))).toMatch(/className="sh2 sh2-quiet"/);
    // And the variant that hid two red heads from the old scan is retired.
    expect(CSS, "sh2-caps must not come back as an accent restatement")
      .not.toMatch(/\.sh2\.sh2-caps \.t \{ color: var\(--accent-chrome\)/);
  });

  // The other half of the reversal: the large page title wears the same
  // energy line the condensed pagebar wears, so the two read as one element
  // rather than as two headers trading places on scroll.
  it("the signature stroke is the energy line, leaves with the large title and keeps a gap under it", () => {
    // AMENDED 2026-12-17 (ruling 8, Mono): the energy line is drawn in the action colour, so it is white in dark and #101010 in light;
    // it was the red-to-pink fade #FA233B, #FB5C74 55%, rgba(251,92,116,0).
    const line = /linear-gradient\(90deg, var\(--accent\), var\(--accent\) 55%, transparent\)/;
    const stroke = /\.pagehead-title::after \{[^}]*\}/.exec(CSS)?.[0] ?? "";
    expect(stroke, "the stroke exists").not.toBe("");
    expect(stroke, "the energy-line gradient").toMatch(line);
    expect(stroke, "same 2px weight").toMatch(/height: 2px/);
    expect(stroke, "same 64px run").toMatch(/width: 64px/);
    // Both must stay identical: if one is ever retuned, the other has to move
    // with it or the condense animation stops reading as one object.
    // AMENDED 2026-10-05 (the perfect bar): the condensed bar no longer wears the stroke (it read as an orphaned underline
    // pinned over the scrolled content); the stroke leaves with the large title, and keeps a gap under it so it never
    // touches the chip row below.
    expect(CSS, "the condensed bar wears no stroke").not.toMatch(/\.pagebar\.on::after \{/);
    expect(stroke, "and a gap under the stroke, so it never touches the row below").toMatch(/margin-bottom: var\(--s-3\)/);
  });

  // FINDING 4. Every new note was born wearing defaultCatId -- whatever
  // category happens to sort first -- so the "color-coded" library was one
  // color: the first category's. Filing is a choice; nothing files itself.
  it("a new note is born unfiled, and an unfiled note wears yellow, not a category's colour", () => {
    const flow = read(join(SRC, "notes/NotesFlow.tsx"));
    expect(flow, "creation passes no category")
      .toMatch(/createNote\(TEMPLATE_TITLE\[key\], ""\)/);
    const list = read(join(SRC, "notes/screens/NotesList.tsx"));
    // AMENDED 2026-10-31 (Punch 12, Dave's pick, relayed by Alfred: "Direction B, Area Library, with the Capsule mark";
    // "Note rows carry NO mark (no capsule, no dot, no chip on the row)"; "Notes with no area go in a final section (e.g.
    // 'No Area')"). The yellow this pinned was the row's own area colour, and the row has no colour now. What it was
    // guarding still holds and is pinned instead: an unfiled note never borrows a category's colour. It sits in the last
    // section under the muted No Area chip (the grey dot of Dave's 2026-10-18 item 5), and a filed note's area is said
    // once, by its section's chip.
    expect(list, "unfiled notes gather under the muted No Area chip; a filed note's section wears its own area's chip")
      .toMatch(/<CatChip category=\{g\.area\} empty="No Area" \/>/);
    expect(list, "an area with no live name is not a section of its own, so it never shows a borrowed colour")
      .toMatch(/const key = chipArea\(n\.category\) \? n\.category : "";/);
  });

  // FINDING 4, SECOND HALF: THE GREAT UNFILING (2026-08-30). Fixing creation
  // only helps notes written from now on. Every note written BEFORE it still
  // carried the category the bug chose (catList[0], for Dave his Family), so
  // his library stayed one uniform colour and the fix looked like it had done
  // nothing. The cleanup runs once per account on the next Notes open.
  it("the one-time unfiling runs once per account, and skips demo builds", async () => {
    const flow = read(join(SRC, "notes/NotesFlow.tsx"));
    expect(flow, "gated on the profile flag, not a local one")
      .toMatch(/if \(p && !p\.notesUnfiled\)/);
    expect(flow, "the flag is only written after the clear succeeded")
      .toMatch(/await svc\.unfileAllNotes\(\);\s*\n\s*await profile\.save\(\{ notesUnfiled: true \}\)/);
    expect(flow, "demo builds keep their deliberately filed showcase library")
      .toMatch(/!__DEMO_SEED__ && profile && !unfiled\.current/);
    const types = read(join(SRC, "profile/types.ts"));
    expect(types, "the flag rides the synced profile, so a second device cannot re-run it")
      .toMatch(/notesUnfiled\?: boolean/);

    // And it behaves: idempotent, and it never touches a note that has no
    // category to lose (the ones he has refiled by hand after a run).
    const { NotesService } = await import("../notes/NotesService");
    const { Store, InMemoryAdapter } = await import("@core");
    const svc = new NotesService(new Store(new InMemoryAdapter()), "u-law");
    await svc.createNote("Filed by the bug", "cat-family");
    await svc.createNote("Born unfiled", "");
    expect(await svc.unfileAllNotes(), "clears only what carries a category").toBe(1);
    expect(await svc.unfileAllNotes(), "a second run is a no-op").toBe(0);
  });

  // FINDING 5. The casing law ("every dot-segment leads with a capital")
  // stopped at the mode deck, where the sublines shipped as lowercase
  // fragments; and Read It to Me was the last plain card in a column of
  // launch-rows. One casing law, one launcher chassis.
  // EM1 / E-02 (2026-09-12): the scorecard is gone. The Sweep is the Needs
  // You head's own capsule and carries sweepEstimate, which leads with a
  // capital of its own (checked below); the launchers are Tools rows on the
  // one .row chassis every grouped list uses. The half of this law that
  // survives is the half that was ever about behaviour: a row that performs
  // carries a control where its neighbours carry a chevron.
  it("the Sweep rides the Needs You head, and Read It to Me carries a control, not a chevron", () => {
    const flow = read(join(SRC, "messages/MessagesFlow.tsx"));
    const head = flow.indexOf('<span className="t">Needs You</span>');
    expect(head, "Needs You has a head").toBeGreaterThan(-1);
    // AMENDED (Dave 2026-10-05, the review: no dot typed into a capsule label): the capsule is the verb alone and the
    // estimate is a sky fact span beside it in the same head.
    const headSrc = flow.slice(head, head + 1200);
    expect(headSrc, "the Sweep is its head action, with its estimate as a fact beside it")
      .toMatch(/className="n fact est">\{sweepEstimate\(needsYou\.length\)\}<\/span>[\s\S]*see-all pill-action[\s\S]*>Sweep<\/button>/);
    expect(headSrc, "and no dot is typed into the label").not.toMatch(/"Sweep \\u00b7/);
    const rimIdx = flow.indexOf('<div className="conn-name">Read It to Me</div>');
    expect(rimIdx, "Read It to Me is a Tools row").toBeGreaterThan(-1);
    // AMENDED (Dave 2026-10-05, locked: clean rows, no pill on a row). A row that performs used to carry a Play,
    // Next and Stop capsule where its neighbours carry a chevron. It carries NO capsule now: the tap plays (idle) or
    // opens the row's sheet (Pause or Resume, Next, Stop) while the voice is going, and the quickest of them, Stop,
    // shows on the row as one quiet RowCtxAction for as long as it is wanted. Still a row that performs, so still no
    // chevron: its control is the quiet verb and its sheet.
    const rim = flow.slice(rimIdx - 400, rimIdx + 1500);
    expect(rim, "the quiet Stop shows only while the voice is going").toMatch(/<RowCtxAction when=\{speaking !== "idle"\} label="Stop"/);
    expect(rim, "and the sheet holds Pause or Resume, Next and Stop").toMatch(/<RowActionSheet[\s\S]*?"Pause"[\s\S]*?"Next"[\s\S]*?"Stop"/);
    expect(rim, "no capsule on the row").not.toMatch(/pill-act|row-act|btn-sm/);
    expect(rim, "and a row that performs carries no chevron").not.toMatch(/className="chev"/);
  });

  it("the sweep estimate itself leads with a capital", async () => {
    const { sweepEstimate } = await import("../messages/sweep");
    // Casing sweep 3 (2026-09-27): the unit is a word, "About 4 Min".
    expect(sweepEstimate(6)).toBe("About 4 Min");
    expect(sweepEstimate(0)).toBe("");
  });
});

// LAW 12: WHAT HE TAPS, STAYS TAPPED (Dave 2026-08-30, from his phone:
// "things aren't clearing. There's bugs with tasks and reminders. They
// eventually did but it took a couple of tries" -- with a screenshot of Your
// Move holding "Clean out closet" twice).
//
// Three findings, and the first two are the same bug seen from two sides: the
// app knew the screen was stale and could not get that knowledge onto the
// screen he was looking at.
describe("LAW 12: a write survives the refresh racing it, and one thing never renders twice", () => {
  // FINDING 1. CachedAdapter is stale-while-revalidate: a list answers from
  // cache and a refresh runs behind it. Mutations write through to the cache
  // so a flow reads its own writes -- but the refresh, when it landed, called
  // writePreload UNCONDITIONALLY with a server list it had fetched BEFORE the
  // write. Tick a task while the render's own refresh is still open and the
  // tick was overwritten; the next reload showed it undone. "A couple of
  // tries" is the signature: the second tick usually lands with nothing in
  // flight. The delete case was worse -- a deleted row came back, which is
  // the tombstone resurrection this whole rebuild exists to kill.
  it("a refresh that was overtaken by a write is dropped, never written back", () => {
    const src = read(join(SRC, "data/CachedAdapter.ts"));
    expect(src, "the counter every mutation bumps").toMatch(/private writes = 0;/);
    for (const m of [/async create\(/, /async createMany\(/, /async del\(/]) {
      const at = src.search(m);
      expect(at, "mutation exists").toBeGreaterThan(-1);
      expect(src.slice(at, at + 600), "it bumps the counter").toMatch(/this\.writes\+\+/);
    }
    expect(src, "apply bumps only on a write the backend accepted")
      .toMatch(/if \(ok\) \{ this\.writes\+\+; this\.patchCaches/);
    expect(src, "the refresh notes the counter before going out").toMatch(/const sentAt = this\.writes;/);
    expect(src, "and refuses to write back if it moved")
      .toMatch(/if \(this\.writes !== sentAt\) return;/);
  });

  it("the cold path reads the counter BEFORE its await, not after", () => {
    // Written wrong once in this very session: capturing the counter after
    // the await compares a value to itself and guards nothing, while looking
    // exactly like a guard. The order is the whole mechanism.
    const src = read(join(SRC, "data/CachedAdapter.ts"));
    const capture = src.indexOf("const coldSentAt = this.writes;");
    const await_ = src.indexOf("const fresh = await this.inner.listForUser(ownerId, entityType);", capture);
    expect(capture, "the cold guard exists").toBeGreaterThan(-1);
    expect(await_, "and the await follows it").toBeGreaterThan(capture);
  });

  // FINDING 2. useFreshLists shipped 2026-08-24 to fix "the repaint that
  // never arrived", and its own comment records that no surface had ever
  // subscribed. Tasks and Schedule were wired that day. The HOME PAGE was
  // not -- so the one screen he opens first was the one screen that never
  // repainted when the app detected it was stale.
  //
  // UP-PLAT-06 (2026-09-06): and three surfaces was still not "every". The
  // resume refresh and the Realtime channel both speak through this same
  // pipe, so a list that does not subscribe stays wrong after picking the
  // phone up or after the laptop writes, however good the push path is. The
  // list below is every surface that draws a cached list, and it is pinned
  // here so the next one cannot be forgotten.
  it("every surface that draws a cached list subscribes to the repaint", () => {
    const subscribers = COMPONENTS.filter((f) => read(f).includes("useFreshLists(")).map(rel).sort();
    expect(subscribers, "every list surface, not just the first three").toEqual([
      "brain/BrainFlow.tsx",
      "brain/manual/FiledRows.tsx",
      "brain/manual/TriageScreen.tsx",
      // Email's Waiting list (2026-10-12): a Track This lands on the server, and the cached list repaints when it arrives.
      "email/EmailFlow.tsx",
      "gym/GymFlow.tsx",
      "money/MoneyFlow.tsx",
      "notes/NotesFlow.tsx",
      "people/PeopleFlow.tsx",
      "schedule/ScheduleFlow.tsx",
      "tasks/TasksFlow.tsx",
      "today/TodayFlow.tsx",
    ]);
    const today = read(join(SRC, "today/TodayFlow.tsx"));
    expect(today, "Today draws both tasks and events, so it listens for both")
      .toMatch(/useFreshLists\(\[ENTITY_TASK, ENTITY_EVENT\], reload\)/);
  });

  // FINDING 3. The Where You Were spot is a bookmark and can name any entity,
  // including one Your Move is already showing. Open a task, come back four
  // hours later, and if the ranker deals that same task you get it twice in
  // one stream wearing two different verbs: Start on the dealt row, Resume on
  // the spot card. The dealt row wins -- it is the anchor and carries the
  // completion circle, the urgency chip and the ranker's reason, against one
  // age line. The bookmark itself is untouched.
  it("the Resume offer never repeats a task the same stream already shows", async () => {
    const src = read(join(SRC, "today/TodayFlow.tsx"));
    expect(src, "the spot card is gated on it").toMatch(/spot && !spotAlreadyShown \?/);
    expect(src, "the rule is the shared pure one, not a second copy inline")
      // UP-PLAT-26 (2026-09-06): and liveGymShown, so a gym spot is not
      // offered beside the live-session card that says the same thing better.
      .toMatch(/spotIsDuplicate\(spot, \{ dealtTaskId, slideTaskId, liveGymShown \}\)/);
    // The dealt row is evening-gated in TodayPage; in the evening there is no
    // dealt row, so the Resume offer is the only mention and must survive.
    expect(src, "the evening gate is mirrored, not ignored")
      .toMatch(/const dealtTaskId = evening \? undefined : upNextRows\[0\]\?\.id;/);
    // And the rule itself behaves, not just reads right.
    const { spotIsDuplicate } = await import("../today/stream");
    expect(spotIsDuplicate({ kind: "task", id: "t1" }, { dealtTaskId: "t1" })).toBe(true);
    expect(spotIsDuplicate({ kind: "task", id: "t1" }, {})).toBe(false);
  });
});

// LAW 13: A TAB HEALS OR SPEAKS, NEVER SKELETONS FOREVER (Dave 2026-08-30,
// screenshot: the More tab frozen on the two-card Suspense skeleton while
// every other tab worked).
//
// Every tab is a lazy() chunk, and React.lazy memoizes the FIRST import
// promise for the life of the page. A chunk fetch that hangs on a bad cell
// link, or 404s because a cached index.html names hashes a deploy replaced,
// left that tab dead until a full app relaunch -- rendering a skeleton that
// looks like progress and is not. Two layers close it:
//
//   1. lazyWithRecovery: timeout -> retry -> one reload per session -> loud
//      throw to the root ErrorBoundary's Reload card. (Behaviour tested in
//      shell/chunkRecovery.test.ts; this law pins the WIRING.)
//   2. The service worker refuses to cache an SPA-fallback HTML response
//      under an /assets/ chunk URL -- cache-first-forever plus one poisoned
//      entry was a tab that could never load again without clearing site
//      data. The v5 cache-name bump purges anything the old handler kept.
describe("LAW 13: a tab heals or speaks, never skeletons forever", () => {
  it("every lazy chunk in the app goes through the recovery ladder", () => {
    const offenders: string[] = [];
    for (const f of SOURCES) {
      if (rel(f) === "shell/chunkRecovery.ts") continue;
      read(f).split("\n").forEach((line, i) => {
        if (/\blazy\(\s*\(\)\s*=>\s*import\(/.test(line)) offenders.push(rel(f) + ":" + (i + 1));
      });
    }
    expect(offenders, "bare React.lazy memoizes one failed fetch forever; use lazyWithRecovery").toEqual([]);
    // And the ladder is actually in use, not just unviolated.
    const uses = SOURCES.filter((f) => read(f).includes("lazyWithRecovery(() => import(")).map(rel);
    expect(uses.length, "the tabs really ride the ladder").toBeGreaterThanOrEqual(4);
    expect(uses).toContain("shell/AppShell.tsx");
  });

  it("the reload rung fires once per session, so a broken deploy cannot loop", () => {
    const src = read(join(SRC, "shell/chunkRecovery.ts"));
    expect(src, "the guard is read before reloading").toMatch(/alreadyReloaded = storage\?\.getItem\(RELOADED_KEY\)/);
    expect(src, "and set before reloading").toMatch(/storage\?\.setItem\(RELOADED_KEY, "1"\)/);
    expect(src, "second-time failures throw to the boundary instead").toMatch(/throw second/);
  });

  it("the service worker never caches HTML under a chunk URL", () => {
    const sw = read(join(process.cwd(), "public/sw.js"));
    expect(sw, "content-type guard on the asset cache")
      .toMatch(/res\.ok && !type\.includes\("text\/html"\)/);
    expect(sw, "v5 bump purges any entry the old handler poisoned")
      .toMatch(/ASSET_CACHE = "jarvis-assets-v5"/);
  });
});

// LAW 14: EMPTY IS A LEGAL VALUE (decision catalog 2026-08-30, "Yes, allow
// blanks"; Dave 2026-08-31 with a screenshot of his own Edit Exercise sheet
// reading "SET 2 · 0 lb × 8" on sets he never gave a weight: "Wasn't all
// this supposed to be changed?").
//
// The model was already right -- SetLog's own comment defines
// done-with-no-numbers as a valid state -- but the one renderer every gym
// surface reads through (formatSet) filled absent fields with zeros, so
// chips, ghosts, the Save line, history and PRs all spoke placeholders as
// facts. And the convenience input (uniformStrip) MINTED those zeros into
// storage from untouched Quick Setup steppers. Zero and absent read the
// same everywhere (the reading hasTarget and scoreOf always used), which is
// what heals his already-stored zeros with no migration.
describe("LAW 14: empty is a legal value; nothing manufactures a zero", () => {
  it("a set speaks only the numbers it has", async () => {
    const { formatSet, targetLine } = await import("../gym/measures");
    const lb = { kind: "weight_reps" as const, unit: "lb" };
    expect(formatSet(lb, { r: 8 })).toBe("8 reps");
    expect(formatSet(lb, { w: 0, r: 8 })).toBe("8 reps");
    expect(formatSet(lb, { done: true })).toBe("Done");
    expect(formatSet(lb, {})).toBe("Empty");
    // His screenshot's Save line, healed:
    const e = { id: "x", name: "Bench", kind: "weight_reps" as const, unit: "lb",
      sets: [{ id: "a", w: 115, r: 8 }, { id: "b", w: 0, r: 8 }, { id: "c", r: 8 }] };
    expect(targetLine(e)).toBe("115 lb × 8, 8 reps, 8 reps");
  });

  it("the convenience input never mints a zero into storage", async () => {
    const { uniformStrip } = await import("../gym/strip");
    for (const s of uniformStrip(3, { w: 0, r: 8 })) expect("w" in s).toBe(false);
  });
});

// LAW 15: A SURFACE SPEAKS ONE GRAMMAR (Dave 2026-08-31, from the 5 Day
// Program and Edit Exercise screenshots: "I want a complete reformatting of
// the health pages. Styling is random and doesn't align. Even one page has
// different styled sections." -- with the research verdict to mirror the
// Apple Health grouped-list language the design system already derives
// from).
//
// What the reformat fixed, pinned so it stays fixed: gym rows shouted their
// meta as .eyebrow caps while the app's lists speak .conn-meta; heads split
// between sec-head and sh2; two of the three in-list creates dressed as
// chevron nav rows; ReorderList hard-coded card chrome so one list floated
// as glass between full-bleed neighbours; and the set chip -- the one swipe
// row without position:relative -- let its absolutely-positioned delete
// button PAINT OVER it at rest (his screenshot's visible trash), while its
// hard-coded page-ground fill rendered as black slabs inside surface-2
// sheets.
describe("LAW 15: the gym speaks one grammar", () => {
  const gymFiles = ["GymFlow.tsx", "SessionScreen.tsx", "HistoryScreen.tsx", "ExerciseSheet.tsx", "UploadFlow.tsx", "ReceiptSheet.tsx", "ActionSheet.tsx", "LibraryPickSheet.tsx"];

  it("no gym row writes its meta as a shouting eyebrow, and no gym head is a sec-head", () => {
    const bad: string[] = [];
    for (const f of gymFiles) {
      const src = read(join(SRC, "gym", f));
      // A conn-name with an .eyebrow as the very next line is the old row
      // grammar; kickers that LEAD a block (Set N, sheet titles) stay legal.
      const lines = src.split("\n");
      for (let i = 0; i < lines.length - 1; i++) {
        if (lines[i]!.includes('className="conn-name') && /className="eyebrow"/.test(lines[i + 1]!)) {
          bad.push(`${f}:${i + 2} eyebrow riding under a conn-name`);
        }
      }
      if (src.includes("sec-head")) bad.push(`${f} still uses sec-head`);
    }
    expect(bad).toEqual([]);
  });

  // THE SAME DEFECT, EVERYWHERE ELSE (Dave 2026-09-03, pic 5: "too much
  // same color text"). The check above was written for the gym and stopped
  // at the gym, so Insights kept shouting all five of its row subs in caps
  // -- at the same grey, size and tracking as the section heads directly
  // above them, which is exactly why that page read as one flat colour. A
  // caps line is a KICKER, and a kicker sits ABOVE a title; under one it is
  // a sub, and a sub is .conn-meta or the ruled row's quiet .r-goal.
  it("no row anywhere writes its sub as a shouting eyebrow", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const lines = read(f).split("\n");
      for (let i = 0; i < lines.length - 1; i++) {
        if (!lines[i]!.includes('className="conn-name')) continue;
        // Same line or the next one: both shapes ship in this codebase.
        const after = lines[i]!.split('className="conn-name')[1] ?? "";
        if (/className="eyebrow"/.test(after) || /className="eyebrow"/.test(lines[i + 1]!)) {
          bad.push(`${rel(f)}:${i + 1} eyebrow riding under a conn-name`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("the set chip is a real swipe row: positioned, and surface-matched inside sheets", () => {
    const css = read(join(SRC, "styles", "components.css"));
    const chip = css.match(/\.set-chip\s*\{[^}]*\}/)?.[0] ?? "";
    // position:relative is what keeps the absolute delete button PAINTED
    // beneath the chip at rest -- the exact visible-trash bug in his
    // screenshot. Geometry never covered it; paint order does.
    expect(chip).toContain("position: relative");
    // SPEC MOVED 2026-09-02 (Edit All Sets screenshot: "change the entire
    // format of this container. It should be identical to the rest of the
    // app. It's the only one in this app that looks like that"): a set is a
    // grouped-table ROW now, not its own elevated surface -- reverses the
    // 2026-09-01 "chip as its own rounded card" spec. It still needs to be
    // opaque so the swipe-delete track stays hidden until revealed; the
    // default now matches the PAGE ground (SessionScreen has no card around
    // the strip), and the sheet override steps it up to match a real nested
    // card where one exists.
    // SPEC MOVED 2026-09-03 (the training skin retired): the gym sheets are
    // plain sheets now, so the one sheet rule is the whole story -- there is
    // no darker train-skin step for the chip to match any more.
    expect(chip).toContain("background: var(--bg)");
    expect(css).toMatch(/\.sheet-scrim \.set-chip\s*\{\s*background:\s*var\(--surface-3\)/);
    expect(css).not.toMatch(/\.train-skin/);
    // A set's numbers stay at the grouped-row 16px without the skin.
    // UP-PLAT-09 (2026-09-06): still 16px, now times the text scale like
    // every other font-size in the app.
    // AMENDED 2026-09-18: the chip stopped restating that 16px and takes it
    // from --t-name, the one place the name treatment is defined. Same
    // number, one owner -- which is the whole point of the type law.
    expect(read(SRC + "/styles/jarvis-design-system.css"))
      .toMatch(/--t-name:\s*calc\(16px \* var\(--type-scale\)\)/);
    // No radius, no gap, no elevation escalation inside a sheet: a set row
    // reads exactly like its neighbouring .xs-row grouped-table rows.
    expect(chip).not.toMatch(/border-radius/);
    expect(css).not.toMatch(/\.set-chip-col\s*\{[^}]*margin-bottom:\s*var\(--s-2\)/);
    // The divider between sets is the same .row + .row hairline every other
    // list gets for free -- nothing left zeroing it back out.
    expect(css).not.toMatch(/\.set-strip .*\.reorder-row \+ \.reorder-row\s*\{\s*border-top:\s*0/);
    // And the reorder wrapper sheds its card chrome where rows are the
    // surface (full-bleed lists, the strip itself).
    expect(css).toMatch(/\.list-flat \.reorder-list, \.set-strip \.reorder-list \{[^}]*background: none/);
  });

  // SPEC MOVED 2026-09-01 (THE PREVIEW IS THE SPEC): the one in-list create
  // affordance in the gym is now .row-create -- the approved health
  // preview's full-width red-text card row -- not the floating .row-act
  // pill (Dave's three editor screenshots). The law keeps its job: every
  // create wears the SAME affordance, and the chevron-nav dress stays gone.
  // AMENDED 2026-09-16 (the polish handoff: "Move Upload a Program and Add a
  // Week into Manage"). The law is about what an IN-LIST create wears, and two
  // of the four labels stopped being in-list creates: the Days card's create
  // slot is for the thing the list is made of, and it had grown a row that
  // creates a whole program and a row that creates a week. They are one head
  // action now (the test below this one), so the roster shrinks to the creates
  // that are still creates in a list. The affordance itself has not moved.
  // AMENDED 2026-10-05 (Dave, locked: "Section-level actions (Add Day, Add Week, Add Exercise) live in the section
  // head, never inside a card"). SUPERSEDED the .row-create affordance for these three: the one affordance they wear
  // is the section head's `see-all pill-action` capsule now, on the head of the list they add to. The law keeps its
  // job (every create wears the SAME affordance) and gains the ruling's half: none of them is a row in a list.
  it("every create on the program page is the one head capsule", () => {
    const src = read(join(SRC, "gym", "GymFlow.tsx"));
    for (const label of ["Add Day", "Add Week", "Add Exercise"]) {
      // Same line: the arrow handler's => sits between the class and the
      // label, so the gap crosses anything but a newline.
      expect(src).toMatch(new RegExp('className="see-all pill-action"[^\\n]*>' + label.replace(/ /g, "\\s+"))); // eslint-disable-line
      expect(src, label + " is a row in a list again").not.toMatch(new RegExp('className="row-create"[^\\n]*>' + label.replace(/ /g, "\\s+"))); // eslint-disable-line
    }
    // The retired dresses stay retired.
    expect(src).not.toMatch(/onClick=\{\(\) => setUploadOpen\(true\)\}>\s*<div className="row-grow"/);
    for (const f of ["GymFlow.tsx", "SessionScreen.tsx", "SetStrip.tsx", "RestTimer.tsx", "ExerciseSheet.tsx"]) {
      expect(read(join(SRC, "gym", f))).not.toContain('className="row row-act"');
    }
  });

  // THE OTHER HALF OF THE SAME RULING. Three red verbs down one card and the
  // one the athlete came for was first only by luck (Dave's Program
  // screenshot, 2026-09-16). What creates something OTHER than the thing the
  // list is made of belongs behind one head action.
  it("and what creates something other than a day is behind Manage, not in the list", () => {
    const src = read(join(SRC, "gym", "GymFlow.tsx"));
    for (const label of ["Upload a Program", "Add a Week"]) {
      expect(src, `${label} is back in a list`).not.toMatch(new RegExp('className="row-create"[^\\n]*>' + label.replace(/ /g, "\\s+"))); // eslint-disable-line
    }
    // AMENDED 2026-09-26 (pass-off): Manage is the head CAPSULE now
    // (className="see-all pill-action"), the same 34px form Reorder wears
    // beside it, because two head actions on one head wear one form (the
    // lead's settlement: "Reorder and Manage are both 34px head capsules on
    // one line"). The law still requires Manage on BOTH layouts' heads; it
    // no longer pins the bare-text class, which was the defect.
    const manage = '<button className="see-all pill-action" onClick=\\{\\(\\) => setManageOpen\\(true\\)\\}>Manage<\\/button>';
    expect(src, "both layouts' heads offer it").toMatch(new RegExp(manage + "[\\s\\S]*" + manage));
    expect(src, "Manage is never the bare-text head link beside a capsule").not.toMatch(/<button className="see-all" onClick=\{\(\) => setManageOpen\(true\)\}>Manage<\/button>/);
    expect(src, "and the sheet carries both actions").toMatch(/title="Manage Program"/);
  });

  it("the gym's long-press rows lay out as rows (the chevron never wraps under the text)", () => {
    const src = read(join(SRC, "gym", "GymFlow.tsx"));
    const wrappers = src.match(/className="row-grow row-press"/g) ?? [];
    expect(wrappers.length).toBeGreaterThanOrEqual(3);
    const css = read(join(SRC, "styles", "components.css"));
    expect(css).toMatch(/\.row-press \{[^}]*display: flex/);
  });
});

// ===========================================================================
// LAW 16: A RAMP IS NOT THE WORK, AND A SUGGESTION IS NOT AN EDIT
//
// Wave 2 of Training Catalog V2 (D3-A ramps, D6-A progression, D8-A plate
// math) adds two things the app has never had: sets it generates itself, and
// an opinion about next time. Both are dangerous in exactly one way, and it
// is the same way -- they can quietly become facts.
//
// A warm-up set is real work the athlete did, so it is logged. It is not the
// work being measured, so it must never win a record, never add tonnage, and
// never make a strip stop speaking as one line. There is exactly ONE gate
// every record path runs through (scoreOf), and this pins the exclusion
// there rather than in each caller -- the callers are the part that keeps
// getting added to.
//
// A suggestion is an offer. Only applySuggestion writes, and only a caller
// holding an explicit accept may call it. "The program updates on save" was
// Dave's own wording on D6-A, and the failure it rules out is the app moving
// someone's numbers while they were not looking.
// ===========================================================================
describe("LAW 16: derived work never becomes a fact on its own", () => {
  const gym = (f: string) => read(join(SRC, "gym", f));

  it("the one scoring gate excludes warm-ups, so no record path has to remember", () => {
    const src = gym("measures.ts");
    const fn = src.slice(src.indexOf("export function scoreOf"));
    expect(fn.slice(0, fn.indexOf("switch (kind)")), "scoreOf lets a warm-up compete")
      .toMatch(/if \(s\.warmup\) return null/);
  });

  it("tonnage and the uniformity read skip the approach too", () => {
    const src = gym("measures.ts");
    const vol = src.slice(src.indexOf("export function setVolume"), src.indexOf("export function scoreOf"));
    expect(vol, "a warm-up adds tonnage").toMatch(/s\.warmup/);
    const uni = src.slice(src.indexOf("export function isUniformStrip"));
    expect(uni.slice(0, 400), "a ramp breaks the plan line").toMatch(/warmup/);
  });

  it("the ramp is derived, never stored in a program", () => {
    const sheet = gym("ExerciseSheet.tsx");
    expect(sheet, "the editor saves generated warm-up sets into the plan")
      .not.toMatch(/setSets\([^)]*rampFor/);
    expect(gym("ramp.ts"), "the ramp module writes state").not.toMatch(/localStorage|writeGymSettings/);
  });

  it("only applySuggestion writes a plan, and only behind an explicit accept", () => {
    const prog = gym("progression.ts");
    const suggest = prog.slice(prog.indexOf("export function suggestFor"), prog.indexOf("export function applySuggestion"));
    expect(suggest, "suggestFor assigns into the exercise").not.toMatch(/ex\.sets\s*=|ex\.sets\.(push|splice|sort|reverse)/);
    const flow = gym("GymFlow.tsx");
    expect(flow).toMatch(/onAcceptSuggestion=\{/);
    expect([...flow.matchAll(/applySuggestion\(/g)].length,
      "applySuggestion is called from more than the accept path").toBe(1);
  });

  it("a suggestion says what it is moving from, so it can never be silent", () => {
    expect(gym("progression.ts"), "a suggestion carries no reason").toMatch(/why:/);
    expect(gym("SessionScreen.tsx"), "the offer does not show its evidence").toMatch(/suggestion\.why/);
  });

  it("plate math says nothing rather than a wrong answer", () => {
    const src = gym("ramp.ts");
    const fn = src.slice(src.indexOf("export function platesPerSide"));
    expect(fn.slice(0, fn.indexOf("\n}")), "an unbuildable weight is rounded instead of refused")
      .toMatch(/return null/);
  });
});

// ===========================================================================
// LAW 17: THE FIT IS A STANCE, NEVER AN EDIT -- AND ESTIMATES NAME THEIR
// EVIDENCE
//
// Wave 3 of Training Catalog V2 (D4-C pins + the door, D5-C fit + live pace)
// gives the app a clock and a calendar claim, and both invite the same two
// sins. The first: "fitting" a session by quietly editing the program --
// Fitbod's move, the one the catalog explicitly rejects. Every lever
// (rest cut, superset, trim, skip cool-down) lives on the LIVE SESSION and
// dies with it; fit.ts must never import the program-writing door, and the
// trim may never touch the day's first exercise -- "never the top set of
// your main lift" is Dave's approved wording. The second: an estimate that
// dresses a default up as a measurement. Every pace is either learned from
// logged stamps or named a default, out loud, every time.
//
// And the calendar side inherits the gameCategoryId doctrine: the schedule
// never GUESSES which block is the gym. Only the athlete's own hand (the
// event sheet's switch -> editGymDoor) marks a door, and a stamp lands only
// on an event that is one.
// ===========================================================================
describe("LAW 17: the fit is a stance, never an edit", () => {
  const gym = (f: string) => read(join(SRC, "gym", f));

  it("fit.ts prices; it never writes -- no service, no program door, no storage", () => {
    const src = gym("fit.ts");
    expect(src, "fit.ts reaches a write door").not.toMatch(/GymService|updateProgram|saveDays|localStorage|writeLive/);
  });

  it("the trim never touches the day's first exercise", () => {
    const src = gym("fit.ts");
    const fn = src.slice(src.indexOf("export function trimTargets"));
    expect(fn.slice(0, fn.indexOf("\n}")), "trimTargets can name the main lift")
      .toMatch(/i === 0/);
    const next = src.slice(src.indexOf("export function nextLever"));
    expect(next, "the catch-up banner can trim the main lift").toMatch(/i >= 1/);
  });

  it("a lever is applied only by the athlete's own tap, through the one door", () => {
    const screen = gym("SessionScreen.tsx");
    // The banner's apply path exists and goes through onFit; nothing in the
    // session screen writes the program when a lever lands.
    expect(screen).toMatch(/applyLever/);
    expect(screen.slice(screen.indexOf("const applyLever")), "a lever edits the program")
      .not.toMatch(/updateProgram|saveDays/);
  });

  // AMENDED 2026-09-26 (Colour Key sweep, lead decision #325): the default
  // wording is one clause joined by a comma, not two joined by a typed
  // middle dot. The line renders on a meta line, where a separator is drawn
  // by the stylesheet or not at all (§AM F3). The honesty itself is
  // unchanged: a default still says it is one, in both places.
  // AMENDED 2026-09-26 (pass-off): the line is Title Case by the whole
  // casing rule ("Default Pace, Improves as You Log", "Learned from Your
  // Last 3 Sessions"), so the pins match the words in either case. What
  // they hold is unchanged: both files carry the default wording, and it
  // is one comma-joined clause, never a typed dot.
  const DEFAULT_PACE = /[Dd]efault [Pp]ace, [Ii]mproves as [Yy]ou [Ll]og/;
  it("every estimate names its evidence: learned, or a default that says so", () => {
    expect(gym("pacing.ts"), "the honesty line lost its default wording")
      .toMatch(DEFAULT_PACE);
    expect(gym("pacing.ts"), "the honesty line lost its learned wording")
      .toMatch(/[Ll]earned from [Yy]our [Ll]ast/);
    expect(gym("FitSheet.tsx"), "the fit sheet hides where its estimate came from")
      .toMatch(DEFAULT_PACE);
    for (const f of ["pacing.ts", "FitSheet.tsx"]) {
      expect(gym(f), f + ": a typed dot on the meta line").not.toMatch(/[Dd]efault [Pp]ace · /);
    }
  });

  it("pacing never learns from a backdated session's stamps", () => {
    const fn = gym("pacing.ts").slice(gym("pacing.ts").indexOf("export function workGaps"));
    expect(fn.slice(0, fn.indexOf("\n}")), "typed-in times teach the pace model")
      .toMatch(/backdated/);
  });

  it("the calendar never guesses which block is the gym", () => {
    const svc = read(join(SRC, "schedule", "ScheduleService.ts"));
    const stamp = svc.slice(svc.indexOf("async stampTrained"));
    expect(stamp.slice(0, stamp.indexOf("\n  }")), "a stamp can land on a non-door event")
      .toMatch(/!e\.gym/);
    const sheet = read(join(SRC, "schedule", "screens", "EventSheet.tsx"));
    expect(sheet, "the door is not the athlete's own switch").toMatch(/setGym/);
    expect(sheet, "the sheet guesses the gym from the title").not.toMatch(/title\.(match|includes)\([^)]*[Gg]ym/);
  });
});

// ===========================================================================
// LAW 18: WHEN IS A FACT, WHY IS NEVER CLAIMED (Training Catalog V2, Wave 4:
// D9-A trend charts, D10-B metrics, D11-C correlation, D12-A/C lift and
// training goals, D13-A/C plateau flags and the published range row --
// approved 2026-08-31, riding the health doctrine override Dave signed off
// verbatim: "Take out that ban... plenty of high school students who can
// track their physical data in a healthy way," with everything ELSE in the
// override doc -- opt-in, hide-never-delete, no score, no calories, honest
// correlation -- unmoved). A flat e1RM, a muscle's weekly set count, a
// metric's own logged value: all facts, all computable. A REASON one of
// those moved is not computable from one person's logs, and nothing in this
// wave is allowed to imply it found one.
// ===========================================================================
describe("LAW 18: when is a fact, why is never claimed", () => {
  const gym = (f: string) => read(join(SRC, "gym", f));

  it("muscle mapping is never guessed from an exercise's name", () => {
    // Exercise.muscleGroup (gym/types.ts) is a hand-set field, the same
    // never-guess doctrine as gameCategoryId. insights.ts's own program join
    // must read that field and nothing else -- no keyword match standing in
    // for it.
    // 2026-09-14: the builder generalized to muscleMapFrom (every program,
    // plus the per-lift tags set by hand on Your Lifts) and
    // muscleMapFromProgram is now a one-line shim onto it. The doctrine is
    // unchanged and so is this law -- it just has to read the function that
    // does the work. BOTH sources are hand-set; neither may be inferred.
    const src = gym("insights.ts");
    const fn = src.slice(src.indexOf("export function muscleMapFrom"));
    const body = fn.slice(0, fn.indexOf("\n}"));
    expect(body, "muscleMapFrom infers a muscle from the exercise name instead of reading the hand-set field")
      .not.toMatch(/\.name\.(match|includes|toLowerCase\(\)\.includes)/);
    expect(body, "muscleMapFrom lost the hand-set field read").toMatch(/ex\.muscleGroup/);
    // The per-lift store is read too, and only ever as stored values.
    expect(body, "muscleMapFrom lost the per-lift tag read").toMatch(/muscleByKey/);
    // 2026-09-14 second pass: the full classification store is the third
    // hand-set source. It is read through classify.readClass, which validates
    // every field against its own list, so a value no menu can show cannot
    // enter the map -- and no field of it is ever derived from the name.
    expect(body, "muscleMapFrom lost the classification store read").toMatch(/classByKey/);
    expect(body, "the classification must be read through readClass, not trusted raw").toMatch(/readClass\(/);
  });

  // THE SAME DOCTRINE, NOW ACROSS NINE AXES (the 2026-09-14 Exercise Library
  // handoff: "Do not infer equipment from ambiguous names such as 'free weight
  // machine'"). Muscle was the first axis that could have been guessed and the
  // law caught it there. Movement pattern, equipment and exercise type are the
  // next three, and a keyword table over exercise names is exactly how every
  // other app in this category fills them in.
  it("no classification axis is ever inferred from an exercise's name", () => {
    const src = gym("classify.ts");
    // classify.ts owns all nine axes and never reads a name to fill one in.
    // It takes `name` only as a key to look a stored answer up under.
    expect(src, "classify.ts reads an exercise name to decide something")
      .not.toMatch(/\.name\.(match|includes|toLowerCase\(\)\.includes|startsWith|endsWith)/);
    expect(src, "classify.ts pattern-matches a name").not.toMatch(/\bnew RegExp\b|\/[a-z]{3,}\/[gi]*\.test/);
    // The exercise's own kind is the ONE thing read off a sighting as a
    // fallback, and it is a recorded fact rather than a guess.
    expect(src, "classOf lost its recorded-kind fallback").toMatch(/row\.kind/);
  });

  // A SET IS NOT CALLED HARD UNLESS THE DATA SAYS IT WAS (handoff §8: "Do not
  // label sets 'hard sets' unless the available data supports that
  // classification"). Nothing in this app records proximity to failure -- no
  // RPE, no reps-in-reserve -- so a rendered "hard sets" is an assertion about
  // effort the records cannot support. The published range IS about hard sets
  // and says so where it is cited; the app's own totals are WORKING sets.
  it("no screen labels the app's own counted sets as hard sets", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      // Comments explain the rule; only rendered strings can break it, and a
      // comment line is not one. JSX comments live inside braces on their own
      // lines, so a line-level skip is enough here.
      for (const line of src.split("\n")) {
        const t = line.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("{/*")) continue;
        for (const m of line.matchAll(/["'`][^"'`]{0,60}[Hh]ard [Ss]ets?[^"'`]{0,60}["'`]/g)) {
          bad.push(rel(f) + ": " + m[0]!.slice(0, 70));
        }
      }
    }
    expect(bad, "call them working sets; the studied range keeps its own wording where it is cited").toEqual([]);
  });

  // AMENDED 2026-09-26 (lead #31: sentence case inside the sentence): the
  // caveat moved into correlate()'s sentence as a lowercase parenthetical,
  // "(correlation, not cause)", and the capitalised pattern failed although
  // the disclaimer was still there. It is matched in the form it now takes,
  // and at the END of the card's line, closing the template string, which
  // is what this test's name has always claimed. The plateau check below is
  // untouched: those screens still carry the capitalised caps-kicker cite.
  it("every correlation card ends its own line honestly", () => {
    const src = gym("insights.ts");
    const fn = src.slice(src.indexOf("export function correlate"));
    expect(fn.slice(0, fn.indexOf("\nfunction round1")), "a correlation card can render without its own disclaimer")
      .toMatch(/\(correlation, not cause\)`/);
  });

  it("a plateau's what-changed receipt never grows a field for the reason", () => {
    const src = gym("insights.ts");
    expect(src, "WhatChangedRow grew a field naming the reason something changed")
      .not.toMatch(/interface WhatChangedRow[^}]*\b(why|reason|because|cause)\b/i);
    for (const screen of ["gym/LiftDetailScreen.tsx", "brain/CategoryDetail.tsx"]) {
      const s = read(join(SRC, screen));
      expect(s, screen + " renders a plateau card without the correlation-not-cause line")
        .toMatch(/Correlation, not cause/);
    }
  });

  it("zero hard sets is a verdict: the range row renders nothing, never a 0", () => {
    const src = gym("insights.ts");
    const fn = src.slice(src.indexOf("export function hardSetRows"));
    const body = fn.slice(0, fn.indexOf("\n}"));
    expect(body, "hardSetRows stopped filtering out muscles with zero sets this week")
      .toMatch(/\(totals\.get\(m\) \?\? 0\) > 0/);
  });

  it("a metric can be hidden, never deleted", () => {
    const src = read(join(SRC, "gym", "MetricsService.ts"));
    expect(src, "MetricsService grew a way to delete a metric definition")
      .not.toMatch(/deleteDef|removeDef|delete\([^)]*ENTITY_METRIC_DEF/);
    expect(src, "MetricsService lost hide (updateDef with a hidden patch)").toMatch(/updateDef/);
  });

  it("the metric library is opt-in: nothing pre-enables a preset on its own", () => {
    // METRIC_PRESETS is read-only data; a def is only ever created from the
    // athlete's own tap (AddMetricSheet's onEnablePreset/onCreateCustom ->
    // MetricsService.createDef), never seeded by the provider on init.
    const providerSrc = read(join(SRC, "data", "NotesProvider.tsx"));
    expect(providerSrc, "NotesProvider seeds a metric definition on its own")
      .not.toMatch(/metrics\.createDef|MetricsService[^;]*createDef/);
  });

  it("no composite health or readiness score, ever", () => {
    for (const f of ["gym/metrics.ts", "gym/insights.ts", "gym/MetricsCard.tsx"]) {
      const src = read(join(SRC, f));
      expect(src, f + " computes a composite/readiness score").not.toMatch(/composite[A-Z]?[Ss]core|readiness[A-Z]?[Ss]core|healthScore/);
    }
  });
});

// ===========================================================================
// LAW 17: THE SCHEDULE TOP (A Cleaner Top, Dave 2026-09-02, from one
// screenshot: "This looks extremely sloppy. Send me an updated preview of a
// much cleaner look for the top of this page and beginning of the
// schedule").
//
// Counted on that screenshot, before the first block: the title, the
// segment, the date beside two circular steppers, a caps eyebrow of counts
// floating on the page ground, and a right-aligned row of two buttons. Then
// the day opened on a dashed box offering to fill an hour that had ended
// four hours earlier, over rows each carrying a red "Set Length" capsule
// and a red address.
//
// His three picks, and his two notes, are what this law holds in place.
// ===========================================================================
describe("LAW 17: the Schedule head is two rows, the day starts at Now, and the row spends no red", () => {
  const page = () => read(join(SRC, "schedule/screens/SchedulePage.tsx"));
  const dayRow = () => read(join(SRC, "schedule/screens/DayRow.tsx"));

  // PICK 1: "The date leads, the counts sit under it". Plus his note, which
  // is the real ruling here: "Does the count at the top really have value? I
  // don't think the user cares how many open blocks there are". The block
  // count is visible by looking at the list, so it never renders. Open time
  // is the one number the page cannot show by existing: it is the sum of
  // every gap, and it is the same number the Week head carries.
  it("the head states open time, never a block count", () => {
    const src = page();
    expect(src, "the caps count eyebrow is gone").not.toMatch(/eyebrow count-line/);
    expect(src, "the head is the date and the arrows").toMatch(/<div className="sc-head">/);
    // Casing sweep 2 (2026-09-27): the word after the span is Title Case.
    expect(src, "open time leads the fact line")
      .toMatch(/if \(openMin > 0\) countLine\.push\(<span key="o"><b>\{gapLabel\(openMin\)\}<\/b> Open<\/span>\);/);
    const facts = src.slice(src.indexOf("const countLine"), src.indexOf("return ("));
    expect(facts, "a block count is never pushed onto the line").not.toMatch(/blockCount\}<\/b>/);
    // On today the number counts FORWARD: an hour that has gone is not open.
    //
    // SCHED-F-13 (2026-09-05), option A: the number is the PLANNER'S now
    // (planLoad's openMinutes), not the sum of the Open rows, because the day
    // head and Plan My Day were answering the same question with different
    // arithmetic: soft blocks busy here, open there. The fact this law is
    // about is unchanged and still checked: on today the count starts at now.
    expect(src, "open time is the planner's own count, so the head and the plan sheet agree")
      .toMatch(/const openMin = openMinutes\(/);
    expect(src, "on today the count starts at now, not at the top of the window")
      .toMatch(/foldable \? Math\.max\(windowStartMin \?\? 8 \* 60, Math\.ceil\(nowMin \/ 15\) \* 15\)/);
  });

  // The head carries ONE action and it is not a fill. Running Late? and Copy
  // Yesterday left the head for the two places they are actually about.
  it("the head carries one action, in the ghost pill, and the other two moved", () => {
    const src = page();
    expect(src, "Plan My Day is the head action pill").toMatch(/<button className="see-all pill-action" onClick=\{onPlanDay\}>Plan My Day<\/button>/);
    expect(src, "the schedule head spends no accent fill").not.toMatch(/plan-cta/);
    expect(src, "the button row is gone").not.toMatch(/plan-head-acts/);
    // AMENDED (Dave 2026-10-05, decision D2): Running Late? left the Now rule, where it was a capsule inside the card. It is a
    // line in the day head's one overflow button (shared/HeadMore), opening the three pushes as a sheet.
    expect(src, "Running Late is a line in the day head's overflow, not a capsule in the card")
      .toMatch(/label: "Running Late", onPick: \(\) => setLateSheet\(true\)/);
    expect(src, "and the capsule on the Now rule is gone").not.toMatch(/className=\{"sched-late"/);
    // AMENDED (Dave 2026-10-05, locked: section-level actions live in the section head, never inside a card). Copy
    // Yesterday left the empty state's card; it is the head's second capsule beside Plan My Day, on a day with nothing.
    expect(src, "Copy Yesterday is the section head's second capsule")
      .toMatch(/className="sec-left">\s*<button className="see-all pill-action" onClick=\{onCopyDay\}>Copy Yesterday<\/button>/);
    expect(src, "and it is never a row-act in a card").not.toMatch(/className="row-act[^"]*"[^>]*onClick=\{onCopyDay\}/);
  });

  // PICK 2: "Everything behind you folds to one line, and the day starts at
  // Now." Two halves, and the second is the one that matters: an open slot
  // that has gone is not an offer, so it never renders at all.
  it("the morning folds to one line and a past gap never renders", () => {
    const src = page();
    expect(src, "the fold and the rule ride the entry list").toMatch(/\| \{ kind: "earlier"; n: number; s: number \}/);
    expect(src, "and the rule with it").toMatch(/\| \{ kind: "now"; s: number \}/);
    expect(src, "past gaps are dropped, past events are kept")
      .toMatch(/const pastShown = pastEntries\.filter\(\(en\) => en\.kind !== "gap"\);/);
    expect(src, "the fold names what it holds, and claims nothing about how it went")
      .toMatch(/Earlier<span className="n">\{en\.n\} \{en\.n === 1 \? "Block" : "Blocks"\}<\/span>/);
    expect(src, "the fold is shut on arrival").toMatch(/const \[earlierOpen, setEarlierOpen\] = useState\(false\)/);
    // Only on today: on another date nothing is behind you and nothing is now.
    expect(src, "the fold is a today-only shape, on every mode that draws the day")
      .toMatch(/const foldable = isToday && mode !== "week" && mode !== "repeats";/);
    // A gap you are standing in the middle of is trimmed to now, or dropped.
    expect(src, "a straddling gap is trimmed to now").toMatch(/const from = Math\.ceil\(nowMin \/ 15\) \* 15;/);
  });

  it("the Now rule is a hairline and a word, never a fill", () => {
    // The flex shorthand is no longer pinned here (2026-09-21). It was
    // `flex: 1` and is `flex: 1 1 24px` with a matching min-width, because at
    // --type-scale 1.4 the fixed items on this row were wider than the phone:
    // the rule collapsed to nothing and the clock painted past the right
    // edge. What this law is about is that the rule is a HAIRLINE IN THE
    // SYSTEM RED and never a fill, and that is what it still checks, to the
    // pixel and to the token. How much room the hairline asks for is layout.
    // ROUND 3 (2026-10-05, decision D4): the hairline is the key's amber, not red. Red is for late and for taps.
    expect(CSS, "the rule paints a 1px line in the amber, never a red")
      .toMatch(/\.ruled \.sched-now \.l \{[^}]*height: 1px; background: var\(--warn\)/);
    expect(CSS, "and it keeps a floor, so it stays a rule and not a dash")
      .toMatch(/\.ruled \.sched-now \.l \{[^}]*min-width: 24px/);
    expect(CSS, "and the capsule that rode it (Running Late?) is retired with its rules").not.toMatch(/\.sched-late\b/);
  });

  // PICK 3: "In the one grey meta line", with his note: "I would like the
  // same functionality as the option you recommended as well" -- the
  // recommended shape set the length by tapping the time, and that reach is
  // what makes the red capsule removable.
  it("a block with no length says nothing, and the time popover sets both", () => {
    const src = dayRow();
    // The words may survive in the comments that record why they went; what
    // must not survive is a rendered capsule or the class that painted it.
    expect(src, "the Set Length capsule is retired").not.toMatch(/>Set Length<|: "Set Length"|sched-until-empty"/);
    expect(CSS, "and its rule with it").not.toMatch(/\.sched-until-empty\s*\{/);
    expect(src, "the length renders only when there is one").toMatch(/\{mins != null && \(/);
    expect(src, "and it is the span, not the end time").toMatch(/>\{durLabel\(mins\)\}<\/button>/);
    // AMENDED 2026-10-01 (schedule audit, item 4): the popover (time-pop,
    // BROWSER-F-17's up/down variants) became the Change Time sheet. The law
    // is unchanged in what it protects: the time control carries the length
    // too, and a length chip writes an end time.
    const pop = src.slice(src.indexOf("<RetimeSheet"));
    expect(pop, "the time control carries the length too").toMatch(/minutes=\{mins\}/);
    expect(pop, "and a length change writes an end time").toMatch(/endFor\(s, m\)/);
    expect(src, "and says so").toMatch(/"Change time or length, currently "/);
  });

  it("the place is a fact on the meta line, not an accent link on its own", () => {
    const src = dayRow();
    const meta = src.slice(src.indexOf('<div className="sched-cat">'), src.indexOf("{attach && ("));
    expect(meta, "the location sits inside the meta line").toMatch(/sched-loc truncate/);
    expect(src, "the pin glyph went with the line it led").not.toMatch(/<PinGlyph \/>/);
    expect(CSS, "and it is quiet there").toMatch(/\.ruled \.sched-cat \.sched-loc \{ color: var\(--tx-3\)/);
  });
});

// ============================================================================
// LAW: THE FOOT OF A LIST (Dave 2026-09-03, pics 3 and 4: "the spacing at the
// bottom of the screen is awful" / "add goal looks ridiculous")
//
// Two defects, one cause: a block at the END of a ruled page has no caps head
// above it, and the ruled system had only ever spaced cards BY their heads.
//
//   1. A trailing card landed flush against the card above it, one hairline of
//      black apart, so the two read as one card broken in half. The Life
//      lenses showed it; the drift sweep found the same shape on all twenty-
//      one health screens, where a hero card is followed straight away by its
//      list, and again wherever a button follows a list.
//   2. A create row alone in a card is one line of red text inside a 14px
//      glass slab with a rim and a shadow -- the pill in a pill that
//      .row-create was introduced to stop being. Empty area pages showed it
//      twice each, once for Add Project and once for Add Task.
//
// Both are fixed structurally rather than call site by call site, because no
// call site can know at write time whether its list will be empty or what
// will follow it. :has() knows at paint time, and covers the screens nobody
// has written yet.
describe("LAW: the foot of a list", () => {
  it("a block following a card gets the breath a head would have given it", () => {
    expect(CSS, "the general rule: anything after a card, with no head between")
      .toMatch(/\.ruled \.pad-x:has\(> \.card\) \+ \.pad-x \{ margin-top: var\(--s-4\); \}/);
    expect(CSS, "and the named one, for a tail whose previous sibling is a wrapper")
      .toMatch(/\.ruled \.list-tail \{ margin-top: var\(--s-4\); \}/);
  });

  it("a create row alone in a card loses the card, not the row", () => {
    const rule = CSS.match(/\.ruled \.card:has\(> \.row-create:only-child\) \{[^}]*\}/)?.[0] ?? "";
    expect(rule, "the ground goes").toContain("background: transparent");
    expect(rule, "the corner goes").toContain("border-radius: 0");
    expect(rule, "the shadow and rim go").toContain("box-shadow: none");
    // The strip only wins by sitting after whatever paints .ruled .card at equal specificity. It used to be a separate light-theme
    // card rule with its own shadow; ruling 7 (2026-12-17, "Catalog tones": one flat card, no border) removed it, so the base
    // .ruled .card rule is now the only painter. The order is still the thing to hold: if a light-theme .ruled .card rule is ever added
    // back it must come before the strip, and the base rule always does.
    const base = CSS.indexOf(".ruled .card {");
    const light = CSS.indexOf('[data-theme="light"] .ruled .card {');
    const strip = CSS.indexOf(".ruled .card:has(> .row-create:only-child)");
    expect(base, "the base .ruled .card rule is present").toBeGreaterThan(-1);
    expect(strip, "and the strip comes after it, or the slab stays").toBeGreaterThan(base);
    if (light > -1) expect(strip, "and after any light-theme card rule").toBeGreaterThan(light);
    // The hairline exists to divide a row from the rows above it. Alone,
    // there is nothing to divide.
    expect(CSS, "and the hairline with it")
      .toMatch(/\.ruled \.card:has\(> \.row-create:only-child\) > \.row-create \{ border-top: 0; \}/);
  });
});

// LAW: A TAB'S CRASH IS ITS OWN, NEVER THE SHELL'S (S3-Q19, 2026-09-04).
//
// Before this law, AppShell had exactly one ErrorBoundary in the whole app
// (main.tsx, wrapping AuthProvider itself), so a render crash anywhere in any
// tab took the entire app down to one generic card -- Reload was the only
// way out, even though nine of the ten tabs were still fine underneath it.
//
// The fix wraps the tab-content block in its own ErrorBoundary, keyed on the
// active tab. Checked structurally rather than by rendering AppShell (its
// provider tree -- NotesProvider, AuthProvider, GoogleSessionProvider, AI --
// is expensive to stand up and beside the point of what this law protects);
// ErrorBoundary's own reset-on-key-change mechanism is proven directly, with
// no such tree, in monitoring/ErrorBoundary.test.tsx.
// 2026-09-29: the key gained rootNonce (a tap on the tab you are already on
// remounts its flow, so a crashed tab also resets on a second tap). Still keyed
// on the active tab first; the law is otherwise unchanged.
describe("LAW: a tab's crash is its own, never the shell's", () => {
  it("the tab content is wrapped in an ErrorBoundary keyed on the active tab", () => {
    const shell = read(join(SRC, "shell/AppShell.tsx"));
    expect(shell, "a per-tab boundary, remounted (and so reset) on every tab switch")
      .toMatch(/<ErrorBoundary key=\{active \+ ":" \+ rootNonce\}>/);
  });

  it("VoiceBar and TabBar sit outside that boundary, so a crashed tab can't take them down", () => {
    const shell = read(join(SRC, "shell/AppShell.tsx"));
    const boundaryOpen = shell.indexOf('<ErrorBoundary key={active + ":" + rootNonce}>');
    const boundaryClose = shell.indexOf("</ErrorBoundary>");
    expect(boundaryOpen, "the boundary must exist").toBeGreaterThan(-1);
    expect(boundaryClose, "and close").toBeGreaterThan(boundaryOpen);
    const voiceBar = shell.indexOf("<VoiceBar ");
    const tabBar = shell.indexOf("<TabBar ");
    expect(voiceBar, "VoiceBar renders").toBeGreaterThan(-1);
    expect(tabBar, "TabBar renders").toBeGreaterThan(-1);
    expect(voiceBar > boundaryClose, "VoiceBar is a sibling after the boundary closes, not inside it").toBe(true);
    expect(tabBar > boundaryClose, "TabBar is a sibling after the boundary closes, not inside it").toBe(true);
  });

  it("the root boundary in main.tsx still stands, for crashes before the shell exists", () => {
    const main = read(join(SRC, "main.tsx"));
    expect(main, "Sign In and onboarding have no tab bar yet, so they still need the outermost catch")
      .toMatch(/<ErrorBoundary>/);
  });
});

// LAW: THE PLAN CAP LIVES IN THE RULES LIST, NOT A DEAD-END PROFILE FIELD
// (S4-Q26, 2026-09-04).
//
// "Cap the day at three?" used to write profile.planCap directly and record
// a correction that (needing a second identical one to ever create a row)
// never actually produced a rule: the report claimed the change "shows up
// beside every other learned rule... and can be deleted there like any
// rule," which was false. Checked structurally rather than by rendering
// ReportPage/ScheduleFlow/TodayFlow (each stands up a large provider tree
// beside the point of what this law protects); LearnedRulesService.create()
// is proven directly, with no such tree, in rules/rules.test.ts.
describe("LAW: the plan cap is a real, deletable learned rule", () => {
  it("ReportPage's onCap creates the rule in one step, not through the two-correction path", () => {
    const page = read(join(SRC, "review/ReportPage.tsx"));
    expect(page, "one tap must be enough; recordCorrection needs a second identical one that never comes")
      .toMatch(/rules\.create\(\s*"tuning",\s*"plan\.cap",\s*"day"/);
    expect(page).not.toMatch(/profileSvc\.save\(\{\s*planCap/);
  });

  it("ReportPage reads whether the day is already capped from the rules list", () => {
    const page = read(join(SRC, "review/ReportPage.tsx"));
    expect(page).toMatch(/rules\.resolve\("plan\.cap",\s*"day"\)/);
  });

  it("ScheduleFlow and TodayFlow both seed the sheet's cap from the rules list, not profile.planCap", () => {
    for (const f of ["schedule/ScheduleFlow.tsx", "today/TodayFlow.tsx"]) {
      const src = read(join(SRC, f));
      expect(src, `${rel(join(SRC, f))} must resolve plan.cap through the rules list`)
        .toMatch(/resolve\("plan\.cap",\s*"day"\)/);
      expect(src, `${rel(join(SRC, f))} must not read the dead profile field`)
        .not.toMatch(/\.planCap\b/);
    }
  });
});

// S4-Q28 (2026-09-04): "three event types are stored and read by nobody."
// entity.deleted sat in the window's read list on the strength of a comment
// naming the monthly report as its reader; the report never mentioned it,
// so the row only ever crowded the window's row limit. Separately, the
// learned-durations reader pulled plan.duration_committed rows into the
// window but never actually looked at the window's answer -- it read the
// local device's own log instead, so a duration committed on one phone
// taught the planner nothing on a second. Checked structurally (source
// text), same as the plan-cap law above: standing up TodayFlow, ScheduleFlow
// or BiggerPictureFlow's full provider tree to prove a fetch call exists is
// expensive and beside the point of what this law protects; the reader
// itself is proven directly, with real rows, in
// schedule/learnedDurations.test.ts.
describe("LAW: the window never carries a type nothing reads, and durations travel between devices", () => {
  it("entity.deleted is gone from the window's read list", () => {
    const src = read(SRC + "/brain/window.ts");
    expect(src, "nothing anywhere derives from an entity.deleted WindowRow; it should not occupy a read slot")
      .not.toMatch(/"entity\.deleted"/);
  });

  it("every screen that estimates a duration reads it through the window, not the local log alone", () => {
    for (const f of ["today/TodayFlow.tsx", "schedule/screens/PlanDaySheet.tsx", "bigger/BiggerPictureFlow.tsx"]) {
      const src = read(SRC + "/" + f);
      expect(src, `${f} must read committed durations through the window`)
        .toMatch(/readCommittedDurationsWindowed\(supabase/);
      expect(src, `${f} must not still call the removed local-only reader`)
        .not.toMatch(/readCommittedDurations\(\)/);
    }
  });
});

// S5-Q29 (2026-09-04): "the Health module has no route into the app." Four of
// the module's one-tap loggers were grafted onto the Brain's health area page
// as real, reachable features.
//
// HMN-F-06 (2026-09-05), fork option A: the other seventeen screens were still
// written, tested and unreachable, so the page now mounts HealthFlow itself
// behind a More row. Three of the seventeen stay dormant, and this law
// names them so the reason has to be argued rather than quietly forgotten:
//   ateBefore   nothing marks a calendar event as a practice or a game, and
//               that question is the entire screen.
//   ageRule     nothing stores an athlete's age or a season length; the
//               screen's defaults would be invented facts about a person.
//   seasonFeed  its receipt announces committed events before anything has
//               written them (HMN-F-22).
// Checked structurally; the round trips through the loggers and the More menu
// live in CategoryDetail.test.tsx, with real assertions on the store.
describe("LAW: the Health module is reachable, and whatever stays dormant says why", () => {
  it("HealthService has a real seat in the data provider", () => {
    const src = read(SRC + "/data/NotesProvider.tsx");
    expect(src).toMatch(/export function useHealth\(\): HealthService/);
  });

  it("the health area page keeps the four grafted screens and mounts the rest of the module", () => {
    const src = read(SRC + "/brain/CategoryDetail.tsx");
    for (const s of ["LightsOutScreen", "TookItScreen", "CallItScreen", "PointAtItScreen"]) {
      expect(src, `must import ${s}`).toMatch(new RegExp("import " + s + " from \"\\.\\./health/screens/" + s + "\""));
    }
    expect(src, "the rest of the module opens from this page now").toMatch(/import HealthFlow\b/);
  });

  // UP-ATH-01 (2026-09-06): HMN-F-06 gated the whole menu on the Student
  // template, so a Personal account, which is the default and the one the app
  // is actually used on, could open none of the fourteen. Medication is not a
  // student-athlete question: an adult on a monthly script has the same use
  // for a dose runway, a med window and a dated log to hand a prescriber. The
  // rows that ARE about a parent or a season stay Student, and this law is
  // what makes moving one across a deliberate act.
  it("the medication screens open on every template, and the parent and season ones do not", () => {
    const src = read(SRC + "/brain/CategoryDetail.tsx");
    const menu = src.slice(src.indexOf("const healthMoreRows"), src.indexOf("if (healthDeep)"));
    for (const key of ["refillRunway", "medWindow", "doctorReport", "sayItToSomeone"]) {
      const row = menu.slice(menu.indexOf('key: "' + key + '"'));
      expect(row.slice(0, row.indexOf("\n")), key + " is about a person and their own medication")
        .toMatch(/everyone: true/);
    }
    for (const key of ["share", "whatTheySee", "theBag", "thirdPractice", "handoff"]) {
      const row = menu.slice(menu.indexOf('key: "' + key + '"'));
      expect(row.slice(0, row.indexOf("\n")), key + " asks a question a Personal page does not have")
        .not.toMatch(/everyone: true/);
    }
    expect(menu, "and the filter that enforces it is still here")
      .toMatch(/template === "student" \|\| r\.everyone/);
  });

  it("the three screens with no honest source of their own are not offered", () => {
    const src = read(SRC + "/brain/CategoryDetail.tsx");
    const menu = src.slice(src.indexOf("const healthMoreRows"), src.indexOf("if (healthDeep)"));
    expect(menu.length, "the More menu must be findable").toBeGreaterThan(0);
    for (const key of ["ateBefore", "ageRule", "seasonFeed"]) {
      expect(menu, key + " has no honest source yet, so it may not be a row")
        .not.toMatch(new RegExp('key: "' + key + '"'));
    }
    expect(src, "Ate Before's screen stays out of this page entirely")
      .not.toMatch(/AteBeforeScreen/);
  });

  // UP-ATH-22 (2026-09-06): healthComebackMessage was written and tested when
  // the module shipped and only HealthFlow's own copies of these screens ever
  // called it, so the loggers a person can actually reach said nothing when
  // they came back after a fortnight. Checked structurally, and specifically
  // that the history is read BEFORE the write: a comeback judged against a
  // gap this very tap has already closed is no comeback at all.
  it("the grafted loggers say something on a real return, judged before the tap lands", () => {
    const src = read(SRC + "/brain/CategoryDetail.tsx");
    expect(src, "the helper must be imported").toMatch(/healthComebackMessage/);
    for (const [screen, log] of [["lightsOut", "logLightsOut"], ["tookIt", "logTookIt"], ["callIt", "logCallIt"]] as const) {
      const start = src.indexOf('healthScreen === "' + screen + '"');
      expect(start, screen + " must still be grafted onto this page").toBeGreaterThan(-1);
      const block = src.slice(start, src.indexOf("\n  }", start));
      const celebrate = block.indexOf("celebrateHealthLog(");
      const write = block.indexOf(log + "(");
      expect(celebrate, screen + " must offer the comeback line").toBeGreaterThan(-1);
      expect(celebrate, screen + " must read the history before it writes").toBeLessThan(write);
    }
  });
});

// S5-Q30 (2026-09-04): "the screen sleeps between sets." ConditioningFace held
// its own wake lock for just its clock; nothing held one for the rest of a
// lifting session, so the phone locked between sets and every set after that
// started with unlock-and-find-the-app. useWakeLock.ts is now the one
// implementation, held for the whole session from SessionScreen (which stays
// mounted from the first exercise to the last) and, redundantly but harmlessly,
// by ConditioningFace itself for when it renders standalone. Same shape as
// useSwipe.ts's one-implementation doc comment: a second inline
// navigator.wakeLock.request call anywhere is the regression this catches.
// UP-ATH-02 (2026-09-06): the Training Door was forty lines inside
// ScheduleFlow, so Today, which renders the same DayRow off the same
// calendar, had no door at all and could not start a session. One seam
// (gym/useGymDoor.ts), two surfaces, and the same rule useSwipe.ts and
// useWakeLock.ts already carry: a second inline copy is the regression.
describe("LAW: the Training Door has one implementation", () => {
  it("doorInfoFor is read through gym/useGymDoor and nowhere else", () => {
    const bad: string[] = [];
    for (const f of ALL) {
      if (isTest(f) || isBench(f)) continue;
      if (rel(f) === "gym/useGymDoor.ts" || rel(f) === "gym/door.ts") continue;
      if (/doorInfoFor\s*\(/.test(read(f))) bad.push(rel(f));
    }
    expect(bad, "only gym/useGymDoor.ts may build door facts").toEqual([]);
  });

  it("Today and Schedule both open the door from that seam", () => {
    for (const f of ["today/TodayFlow.tsx", "schedule/ScheduleFlow.tsx"]) {
      const src = read(join(SRC, f));
      expect(src, rel(join(SRC, f)) + " must use the shared door seam").toMatch(/useGymDoor\(/);
      expect(src, rel(join(SRC, f)) + " must mount the gym when the door opens").toMatch(/<GymFlow door=/);
    }
  });
});

describe("LAW: only one file asks for the screen wake lock", () => {
  it("navigator.wakeLock is requested from useWakeLock.ts alone", () => {
    const bad: string[] = [];
    for (const f of ALL) {
      if (isTest(f) || isBench(f)) continue;
      if (rel(f) === "shared/useWakeLock.ts") continue;
      if (/wakeLock/.test(read(f))) bad.push(rel(f));
    }
    expect(bad, "only shared/useWakeLock.ts may reference wakeLock").toEqual([]);
  });

  it("the session screen holds the lock for the whole session, not just the conditioning clock", () => {
    const session = read(SRC + "/gym/SessionScreen.tsx");
    expect(session, "SessionScreen must hold the session-long wake lock")
      .toMatch(/useWakeLock\(\)/);
    const face = read(SRC + "/gym/ConditioningFace.tsx");
    expect(face, "ConditioningFace must use the shared hook, not its own inline request")
      .toMatch(/useWakeLock\(\)/);
    expect(face, "the inline request this hook replaced must be gone")
      .not.toMatch(/navigator\.wakeLock/);
  });
});

// S5-Q31 (2026-09-04): "a workout in progress is invisible outside the gym."
// Killing or backgrounding the app mid-session used to leave Today showing
// nothing at all, and even the pre-existing "gym" WorkSpot kind only ever
// switched to the Brain tab -- never into the session, and nothing in
// src/gym ever wrote one anyway. The fix is a card read straight off
// gym/liveSession.ts (unconditional: no five-minute gap, no hiding itself
// once he's active elsewhere, unlike the spot card beside it), wired through
// the SAME onRestoreSpot("gym", ...) door, now actually carrying a category
// id and a flag through AppShell -> BrainFlow -> CategoryDetail so it lands
// IN the session, not just on the tab.
// ===========================================================================
// LAW: A TASK YOU CAN SEE IS A TASK YOU CAN FINISH, AND NO CONTROL IS A PROP
//
// (Dave, 2026-09-15: "if there's a task being highlighted, you can't even
// clear it if you've completed it when it enlarges like that, which is
// ridiculous"; and "the worst thing is for someone to click on something and
// it's pointless and it doesn't help or it's incorrect".)
//
// Four surfaces drew a real task and offered no way to finish it: the
// proposed row out in the timeline (duration chips and Move to Anytime), the
// same task nested inside a holding block, Other Good Choices, and the task's
// OWN sheet -- where the one completion control appeared only if the task had
// a checklist and every item on it was already ticked.
//
// The nested one was worse than missing: its tap called onToggle, which sets
// openId, which only ProposedRow reads, and a nested task never renders one.
// The control set state nothing displayed.
// ===========================================================================
describe("LAW: a planned task can be finished from where it is shown", () => {
  it("the proposed row can be finished from where it is shown, by swipe and by menu, and draws no checkbox", () => {
    const src = read(join(SRC, "schedule/screens/ProposedRow.tsx"));
    expect(src, "ProposedRow must accept a completion seam").toMatch(/onComplete\?:/);
    // AMENDED 2026-10-13 (Dave: "I never approved a checkbox on the right side of a row"). The 2026-09-27 ring is gone from this row: a
    // checkbox lives at the left in every list, and the left of a schedule row is its time. Completion is the swipe right (the Done rail)
    // and the long-press menu's Done; the nested held row inside a block keeps its leading ring, at the left like every other.
    expect(src, "the swipe right commits it").toMatch(/onRightCommit: onComplete/);
    expect(src, "and the Done rail draws under it").toMatch(/className="task-done-rail"/);
    const row = src.slice(0, src.indexOf("export function HeldProposalRow"));
    expect(row, "no checkbox is drawn on the row").not.toMatch(/sched-check|role="checkbox"|className="task-check"/);
  });

  it("a task nested inside a holding block carries the same ring", () => {
    const src = read(join(SRC, "today/YourDay.tsx"));
    const held = src.slice(src.indexOf("props.map("));
    const body = held.slice(0, held.indexOf("))}"));
    expect(body, "the nested proposal must offer completion").toMatch(/onComplete/);
    expect(body, "and must not still route its tap through the tuning state that nothing nested renders")
      .not.toMatch(/onToggle\(/);
  });

  it("the task's own sheet can finish it without a checklist", () => {
    const src = read(join(SRC, "tasks/screens/TaskSheet.tsx"));
    // The old control was gated on allStepsDone; a task with no steps could
    // be edited, scheduled, broken down and deleted from its sheet, and not
    // finished. The ungated control is the fix, and it must not be gated on
    // the checklist again.
    const gate = src.match(/\{mode === "edit" && \(\s*\n\s*<div className="pad-x">/);
    expect(gate, "the sheet must offer completion on any task it is editing").toBeTruthy();
    expect(src, "and draw the app's own ring for it").toMatch(/aria-label="Mark done"/);
  });

  // Other Good Choices carried its own ring until the sheet itself went
  // (2026-09-16). It is named here rather than quietly dropped: the sweep
  // below still covers every surface that draws a real task, and one fewer
  // surface draws one now.
  it("Other Good Choices is gone, not merely unreferenced", () => {
    expect(existsSync(join(SRC, "today/OtherChoicesSheet.tsx")),
      "a deleted surface must not come back without its ring").toBe(false);
  });

  // THE SWEEP (Dave, 2026-09-15, ruling: one rule, everywhere). Every surface
  // that draws a real task draws its ring. The exemptions are DECISIONS and
  // are named here, so a future one is argued for rather than forgotten:
  //
  //   upnext/FreshStartFlow.tsx -- a preview of a bulk reshuffle, with Run It
  //     and Cancel under it. You are confirming an operation, not working a
  //     list, and nothing on it has happened yet. Same reason the exercise
  //     merge review does not tick lifts off.
  //   schedule/screens/PlanDaySheet.tsx -- the same shape: tasks being placed
  //     into a day and confirmed as one batch.
  it("every surface that draws a real task can finish one", () => {
    const EXEMPT = new Set([
      "upnext/FreshStartFlow.tsx",
      "schedule/screens/PlanDaySheet.tsx",
    ]);
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const r = rel(f);
      if (EXEMPT.has(r)) continue;
      const src = read(f);
      // A TASK list, specifically. `.data.text` alone is far too loose: Brain
      // strands and the meal log carry the same field and are not tasks, and
      // a law that flags them is a law that collects exemptions until it
      // means nothing. The file has to actually handle a TaskItem.
      if (!/\bTaskItem\b/.test(src)) continue;
      if (!/\.data\.text\}/.test(src)) continue;
      if (!/conn-name|task-title/.test(src)) continue;
      if (/task-check|onToggle|onComplete|onTick|toggleDone/.test(src)) continue;
      bad.push(r);
    }
    expect(bad, "a task you can see is a task you can finish").toEqual([]);
  });

  it("Today wires every one of those seams, or they are props", () => {
    const src = read(join(SRC, "today/TodayFlow.tsx"));
    expect(src, "the proposed day must carry completion").toMatch(/onComplete: \(id: string\) => void onToggleTask\(id\)/);
  });
});

// A CONTROL THAT CANNOT KEEP ITS PROMISE IS WORSE THAN NO CONTROL.
//
// The Why sheet was the case that proved the rule twice. Its first pair of
// buttons emitted events no ranker read. Its replacement, Not This One, did
// re-deal -- and re-dealing was still the app asking Dave to manage it
// rather than doing anything for him (2026-09-16: "I still haven't clicked a
// button and it helped me in any single way on this home page"). The sheet,
// the verb and the deal it honoured are all gone. What replaced it is on the
// card itself and books real time: see the Tomorrow law below.
describe("LAW: the headliner offers no button that only rearranges the app", () => {
  it("the Why sheet and its deal are gone, not just unmounted", () => {
    for (const f of ["today/WhySheet.tsx", "today/notThisOne.ts", "today/notThisOne.test.ts"]) {
      expect(existsSync(join(SRC, f)), f + " must stay deleted").toBe(false);
    }
    const flow = read(join(SRC, "today/TodayFlow.tsx"));
    expect(flow, "nothing may re-deal the lead behind his back").not.toMatch(/markNotThisOne|dealFrom/);
    const head = read(join(SRC, "today/MoveHeadliner.tsx"));
    expect(head, "and the card must not offer Why again").not.toMatch(/>Why</);
  });

  it("every verb the headliner does offer changes the day, not the ranking", () => {
    const head = read(join(SRC, "today/MoveHeadliner.tsx"));
    // Start commits real minutes; Tomorrow books a real slot. Both are seams
    // the flow must honour, and both are optional so a caller that cannot
    // honour one renders no button rather than a dead one.
    expect(head, "Start is a seam").toMatch(/onStart\?:/);
    expect(head, "Tomorrow is a seam").toMatch(/onTomorrow\?:/);
    // The card carries ONE filled red, and which verb it is depends on
    // whether a block is running (see the comment at hl-acts). Either way it
    // renders only when the flow handed over something for it to do.
    expect(head, "the primary verb renders only when it can be honoured").toMatch(/\{primary && \(/);
    expect(head, "Start Now is that verb until a block runs (Dave 2026-09-17: the countdown moved to Focus)").toContain('{ label: "Start Now", run: onStart }');
    // AMENDED (Dave 2026-10-05, locked row model: the verbs are the swipe tray, not buttons on the card). The card's
    // verbs are TrayAction entries now, each added to the tray only when its seam was handed over, so a caller that
    // cannot honour one still shows no verb rather than a dead one.
    expect(head, "the primary verb is in the tray only when it can be honoured").toMatch(/\.\.\.\(primary \? \[primary\] : \[\]\)/);
    expect(head, "Tomorrow is in the tray only when it can be honoured").toMatch(/onTomorrow \? \[\{ label: "Tomorrow", run: onTomorrow \}\]/);
  });

  // AND START FINISHES THE JOB (Dave 2026-09-16, the same complaint). A
  // button that writes a calendar block and leaves the page looking exactly
  // as it did before the tap is one he cannot tell worked. The block is on
  // screen while it runs, it ends, and the end asks one question with two
  // real answers.
  it("Start leaves something on the page, and the block ends out loud", () => {
    const flow = read(join(SRC, "today/TodayFlow.tsx"));
    expect(flow, "starting a fifteen must record a live block").toMatch(/writeFifteen\(/);
    const head = read(join(SRC, "today/MoveHeadliner.tsx"));
    // AMENDED (Dave 2026-10-05, locked row model): the running block's verbs are the tray's labels, not button
    // children. Wrap Up replaced the old Done pill (the task is already started, so the only thing left to say about it
    // is that it is finished); Another 15 and Stop are the alt, one at a time.
    for (const verb of ["\"Wrap Up\"", "label: \"Another 15\"", "label: \"Stop\""]) {
      expect(head, "the running block offers " + verb).toContain(verb);
    }
    // The countdown is read off the clock, never counted up by ticks: a
    // backgrounded phone comes back correct instead of behind.
    const live = read(join(SRC, "today/liveFifteen.ts"));
    expect(live, "remaining time is wall-clock arithmetic").toMatch(/startedAt \+ s\.minutes \* 60_000 - now/);
  });
});

// ONE DECK, ONE DOOR, ONE COUNT.
//
// "Other Good Choices · 2 more", "Focus · 28 Waiting" and "Pick Something"
// all opened the same sheet, and the first two disagreed about how many were
// behind it because one counted what it SHOWS and the other counted what
// exists.
describe("LAW: the open deck is not offered three times over", () => {
  it("Pick Something is gone from inside a named block", () => {
    const src = read(join(SRC, "today/TodayFlow.tsx"));
    const hits = (src.match(/>Pick Something</g) ?? []).length;
    // One: the open-gap row, where picking something IS the answer.
    expect(hits, "the open-gap row calls its door Focus now (Dave 2026-09-17); nothing else may say Pick Something").toBe(0);
  });

  it("no control on Today states how deep the deck is", () => {
    const head = read(join(SRC, "today/MoveHeadliner.tsx"));
    // The runner-up row went with Other Good Choices (2026-09-16), so the
    // headliner counts nothing at all now, and since 2026-10-03 neither does Focus.
    expect(head, "the headliner must not count the deck").not.toMatch(/otherCount/);
    const page = read(join(SRC, "today/TodayPage.tsx"));
    expect(page, "Focus is just the word now (Dave 2026-10-03): no count inside the pill").not.toMatch(/upNextWaiting|fc-n/);
  });
});

describe("LAW: a live gym session is visible and reachable from Today", () => {
  it("Today reads the live session straight off gym/liveSession.ts, unconditionally", () => {
    const today = read(SRC + "/today/TodayFlow.tsx");
    expect(today, "Today must read the live session's own store")
      .toMatch(/readLive\(\)/);
    expect(today, "liveness must use the module's own staleness rule, not a bespoke one")
      .toMatch(/isStillActive\(/);
  });

  it("the gym WorkSpot kind actually resumes the session now, not just the Brain tab", () => {
    const shell = read(SRC + "/shell/AppShell.tsx");
    const gymBranch = shell.match(/kind === "gym"\)\s*\{([^}]*)\}/);
    expect(gymBranch, 'AppShell must branch on kind === "gym"').toBeTruthy();
    expect(gymBranch![1], "the gym branch must carry a category id into Brain, not just switch tabs")
      .toMatch(/brainIntent\.fire\(/);
  });

  it("CategoryDetail can be told to open the gym on arrival, and BrainFlow passes that through", () => {
    const detail = read(SRC + "/brain/CategoryDetail.tsx");
    expect(detail, "gymOpen's initial state must be seedable from outside")
      .toMatch(/useState\(!!autoOpenGym\)/);
    const flow = read(SRC + "/brain/BrainFlow.tsx");
    expect(flow, "BrainFlow must thread autoOpenGym down to CategoryDetail")
      .toMatch(/autoOpenGym=\{autoOpenGym\}/);
  });

  // 2026-09-14 (Dave: "when I hit start workout ... it automatically feeds to
  // the today page and renders what we drew up. It still isn't doing that").
  //
  // Three separate defects wore one complaint:
  //
  //   1. The read ran once, on mount. Today unmounts on a tab switch so that
  //      covered most paths -- but NOT the Training Door, which returns
  //      <GymFlow> from inside TodayFlow. Start a workout from Today's own
  //      door, come back, and Today had never asked again.
  //   2. The card was gated on a category resolving to "health". A real
  //      session in progress was invisible for a reason that has nothing to
  //      do with the session.
  //   3. It rendered the day and one exercise name. The PLAN was on the live
  //      session the whole time and nothing read it.
  it("the live read is re-run when the gym door closes, not only on mount", () => {
    const today = read(SRC + "/today/TodayFlow.tsx");
    expect(today, "the live read must be a callable, not an inline mount-only effect")
      .toMatch(/const readLiveGym = useCallback\(/);
    // The door branch is the path that cannot remount, so it must ask again.
    const door = today.match(/if \(gymDoor\.opened\) \{[\s\S]*?\n  \}/);
    expect(door, "TodayFlow must still have its Training Door branch").toBeTruthy();
    expect(door![0], "closing the gym door must re-read the live session")
      .toMatch(/readLiveGym\(\)/);
  });

  it("a live session is never hidden because no category resolves to health", () => {
    const today = read(SRC + "/today/TodayFlow.tsx");
    const cond = today.match(/const liveGymShown = [^;]+;/);
    expect(cond, "liveGymShown must exist").toBeTruthy();
    expect(cond![0], "the category gates the Resume target, never whether the card renders")
      .not.toMatch(/gymCatId/);
  });

  // 2026-09-19 (Dave, off a rendered comparison: the plan on the home page
  // was "way too much"; "a resume button up top with the time left in the
  // workout if there's a timer set"; "It should go in the now section"). The
  // row still reads the session through the live card, so nothing is
  // invented; what it SAYS is the day and the clock, and the plan stays in
  // the session. Now carries the same session as the thing he is inside of.
  it("the row reads the session through the live card, says the clock, and Now carries it", () => {
    const today = read(SRC + "/today/TodayFlow.tsx");
    expect(today, "Today must read the session through the live card").toMatch(/liveCard\(liveGym\)/);
    expect(today, "the row says time left when a timer was set, else time in").toMatch(/card\.left \?\? card\.elapsed/);
    expect(today, "the plan stays in the session, not on the home page").not.toMatch(/card\.lines\.map/);
    expect(today, "Now carries the session").toMatch(/In: \{liveNow\.dayName\}/);
    expect(today, "and the session leads Your Move, outside the ranked stream").toMatch(/liveGym=\{liveGymHead\}/);
    const card = read(SRC + "/gym/liveCard.ts");
    expect(card, "the plan line comes from the shared formatter, not a second one")
      .toMatch(/targetLine\(/);
    // Comments explain the rule (the file names the banned shape to rule it
    // out); only rendered strings can break it.
    const strings = card.split("\n")
      .filter((l) => { const t = l.trim(); return !t.startsWith("//") && !t.startsWith("*") && !t.startsWith("/*"); })
      .join("\n");
    expect(strings, "progress counts what was logged, never what is owed")
      .not.toMatch(/remaining|left to do|to go/i);
  });

  // AND IT IS NOT RANKED OFF THE SCREEN (Dave 2026-09-16, photographed from
  // inside a workout: "my workout isn't anywhere on the home page which it's
  // supposed to be").
  //
  // Every law above this one passed while that was true. They prove Today
  // READS the session, re-reads it when the gym door closes, and renders the
  // plan rather than a bookmark -- all of which was working. What none of them
  // could see is that the card was declared RESUME (40), so two missed
  // reminders at WAITING and a moved-tasks notice at NEW outranked it, the
  // stream cut at three, and a session in progress sat behind See All.
  //
  // So the weight is a law now. A live session is the one member of this
  // stream that gets WORSE while you look away, and it may never be outranked.
  it("a live session outranks every other band in the stream", () => {
    const stream = read(SRC + "/today/stream.ts");
    const band = (name: string) => {
      const m = stream.match(new RegExp("export const " + name + " = (\\d+);"));
      expect(m, name + " must be a declared band").toBeTruthy();
      return Number(m![1]);
    };
    const live = band("LIVE");
    for (const other of ["FAILING", "DEALT", "WAITING", "NEW", "RESUME", "AMBIENT"]) {
      expect(live, "LIVE must outrank " + other).toBeGreaterThan(band(other));
    }
    const today = read(SRC + "/today/TodayFlow.tsx");
    expect(today, "and the live-gym card must declare it")
      .toMatch(/weight=\{tuningWeight\(tunings, "live-gym", LIVE\)\}/);
  });
});

// TODAY-F-12 (2026-09-05): Batch 2 removed toISOString().slice(0,10) from
// schedule/calendar.ts and tomorrowISO, and the sibling helpers in the same
// directory kept it. That read is the UTC day: east of Greenwich it is
// yesterday until local midnight, beyond UTC+12 it is yesterday at noon, and
// a fixed 86,400,000ms step is a day short on the clocks-back Sunday. A bill
// due in three days went missing from Today, Sunday's recap counted last
// Sunday, and tomorrow's events read as already happened. The home page's
// day math is local or it is wrong. Format from getters (isoOf, todayISO),
// step with setDate (addDays, tomorrowISO).
describe("LAW: Today never reads a calendar day from toISOString", () => {
  const TODAY_SRC = SOURCES.filter((f) => rel(f).startsWith("today/"));
  it("no toISOString().slice(0, 10) anywhere under src/today", () => {
    const hits = TODAY_SRC.filter((f) => /toISOString\(\)\s*\.\s*slice\(\s*0\s*,\s*10\s*\)/.test(read(f))).map(rel);
    expect(hits).toEqual([]);
  });
  it("no fixed 86,400,000ms step to land on a day under src/today", () => {
    // Landing on a day by adding or subtracting a day's worth of milliseconds
    // is the banned move (t + 86400000, now - n * 86400000). Dividing by it
    // for a rounded day count, or sizing a window of timestamps with it, is
    // not a calendar step and stays legal.
    const step = /[+-]\s*(\w+\s*\*\s*)?86400000\b/;
    const hits = TODAY_SRC
      .filter((f) => read(f).split("\n").some((line) => step.test(line) && !/^\s*\/\//.test(line)))
      .map(rel);
    expect(hits).toEqual([]);
  });
});

// TODAY-F-19 (2026-09-05): the re-flow and overflow cards went into the notice
// stream with no key, so React matched them by position. NoticeCard holds its
// own expanded flag and swipe offset in state, and an unkeyed sibling hands
// that state to whatever card next lands in its slot: open the overflow card
// or let the ranking shift, and a half-swiped rail or an expanded card jumps
// onto a different notice. Every NoticeCard in TodayFlow ends up in the
// notices array, so every one of them is keyed.
describe("LAW: every notice in Today's stream is keyed", () => {
  it("no <NoticeCard in TodayFlow.tsx renders without a key", () => {
    const flow = read(SRC + "/today/TodayFlow.tsx");
    const unkeyed: string[] = [];
    // Each element runs from its tag to the first prop line; the key belongs
    // in the first few props, which is where every keyed sibling puts it.
    const lines = flow.split("\n");
    lines.forEach((line, i) => {
      if (!/<NoticeCard\b/.test(line)) return;
      const head = lines.slice(i, i + 4).join("\n");
      if (!/\bkey=/.test(head)) unkeyed.push(`line ${i + 1}`);
    });
    expect(unkeyed).toEqual([]);
  });
});

// LAW: A COUNT, NEVER A RUN (D1, approved 2026-08-20; Dave's Sweep ruling of
// 2026-08-31; BAN-1 and BAN-2, 2026-09-05).
//
// "Done 14 times" yes. "12 in a row" and "Best 30" never, anywhere. The
// reasoning is in tasks/automaticity.ts and it is not aesthetic: a run is the
// one number in the app that can only be LOST, so it hands loss aversion
// something to grip and turns a missed Tuesday into a failure rather than a
// Tuesday. A count has all of the pull and none of the cliff.
//
// The rule was already written down twice and shipped broken twice anyway:
// area pages rendered "N in a row · Best M" off the streak fields, and the
// Sweep finish screen printed "Best run: N" beside the squares. Both are
// gone; this is the check that keeps them gone.
//
// What this does NOT ban, deliberately: the Back On Track comeback line
// ("Back on track · 12-day run still counts", tasks/lifecycle.ts and
// health/healthComeback.ts). That names a run only in the moment it ENDS, to
// say it still counted, which is the opposite of a scoreboard. Dave approved
// that copy. Nothing renders a live run any more, which is the thing that
// was banned.
describe("LAW: a count, never a run", () => {
  // Prose the user can read: string and template literals, plus JSX text
  // nodes. Class lists and storage keys are excluded by shape, because
  // `sweep-streak-row` is a stylesheet hook and not something anybody reads.
  const CLASSY = /^[a-z0-9-]+(\s+[a-z0-9-]+)*$/;
  const stripComments = (src: string) =>
    src
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .split("\n")
      .map((l) => l.replace(/^\s*\/\/.*$/, "").replace(/\s\/\/.*$/, ""))
      .join("\n");

  function copyOf(src: string): string[] {
    const s = stripComments(src);
    const out: string[] = [];
    for (const m of s.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)) {
      // An interpolation is an identifier, not something anybody reads:
      // `${streak.len} days in flow` renders a number and the words after it.
      const v = (m[1] ?? m[2] ?? m[3] ?? "").replace(/\$\{[^}]*\}/g, " ").trim();
      if (v && !CLASSY.test(v)) out.push(v);
    }
    for (const m of s.matchAll(/>\s*([A-Za-z][^<>{}\n]*?)\s*</g)) out.push(m[1]!);
    return out;
  }

  it("no rendered copy says 'in a row', a best run, or a longest streak", () => {
    // Two allowances, and both are about somebody else's words or about
    // NAMING the ban, the same convention the em dash law already uses:
    //
    //   gym/LiftGoalSheet.tsx and gym/MetricsCard.tsx promise the rule in
    //   copy ("Counted, never a streak", "No targets, no streaks"). Telling
    //   the user what the app refuses to do is the opposite of doing it.
    //
    //   ai/golden/goldenSet.ts is recorded user input. "idea: theme packs
    //   could unlock by streak length" is a note somebody typed; rewriting a
    //   fixture would be rewriting the evidence.
    const allowed = ["gym/LiftGoalSheet.tsx", "gym/MetricsCard.tsx", "ai/golden/goldenSet.ts"];
    const banned: [RegExp, string][] = [
      [/\bin a row\b/i, "a run of consecutive days"],
      [/\bbest (run|streak|week|day)\b/i, "a best to lose"],
      [/\blongest (run|streak)\b/i, "a longest to lose"],
      [/\bstreaks?\b/i, "the word streak"],
    ];
    const bad: string[] = [];
    for (const f of SOURCES) {
      if (allowed.includes(rel(f))) continue;
      for (const line of copyOf(read(f))) {
        for (const [re, why] of banned) if (re.test(line)) bad.push(rel(f) + ": " + why + " in " + JSON.stringify(line.slice(0, 60)));
      }
    }
    expect(bad).toEqual([]);
  });

  it("the Sweep's week view computes no best at all", () => {
    // BAN-2: removed rather than merely unrendered, so no future screen can
    // put the line back by reading a field that is still being computed.
    const src = stripComments(read(join(SRC, "messages/sweep.ts")));
    const view = src.slice(src.indexOf("export interface SweepWeek"), src.indexOf("export function sweepEstimate"));
    expect(view.length).toBeGreaterThan(0);
    expect(view).not.toMatch(/\bbest\b/i);
  });

  it("the run fields never reach a screen: only the files that maintain them read them", () => {
    // runLen and bestRun still exist, because the comeback line reads them.
    // They are data, not display. Anything that renders reads doneCount.
    // Property access only: health/healthComeback.ts counts a local runLen
    // over its own logged days and never touches a task's.
    const allowed = ["tasks/lifecycle.ts", "tasks/TasksService.ts", "notes/types.ts"];
    const hits = SOURCES
      .filter((f) => !allowed.includes(rel(f)) && /\.(runLen|bestRun)\b/.test(stripComments(read(f))))
      .map(rel);
    expect(hits).toEqual([]);
  });

  it("the area page's repetition line is the D1 count, and it has a floor", () => {
    // BAN-1: doneCount, kept idempotent per day by countEnactment, is what
    // the page reads; below MIN_TO_SHOW it says nothing rather than "done 1
    // time", which is not information.
    const page = read(join(SRC, "brain/CategoryDetail.tsx"));
    expect(page).toContain("repetitionsLine");
    expect(page).toContain("doneCount");
    expect(repetitionsLine(0)).toBeNull();
    expect(repetitionsLine(MIN_TO_SHOW - 1)).toBeNull();
    // Casing sweep 2 (2026-09-27): Title Case by the whole rule (§H2).
    expect(repetitionsLine(14)).toBe("Done 14 Times");
  });

  it("a tick counts once a day however many times it is tapped, and Undo takes it back", () => {
    // The count is only honest if it cannot be farmed and cannot be left
    // behind by an Undo. Both properties live in countEnactment and in
    // TasksService.restoreCompletion's field list.
    expect(countEnactment(4, "2026-09-05", "2026-09-05")).toEqual({ doneCount: 4, lastCounted: "2026-09-05" });
    expect(countEnactment(4, "2026-09-04", "2026-09-05")).toEqual({ doneCount: 5, lastCounted: "2026-09-05" });
    const svc = read(join(SRC, "tasks/TasksService.ts"));
    const restore = svc.slice(svc.indexOf("async restoreCompletion"), svc.indexOf("async restoreCompletion") + 900);
    expect(restore).toContain("doneCount");
    expect(restore).toContain("lastCounted");
  });
});

// EVERY SWIPE REVEAL IS HIDDEN AT REST, AND THE ROSTER IS NOT A MEMORY TEST
// (2026-09-06, found by Dave on his phone: a green Done rail down the left of
// every task row, every bill and every reminder, on Life, on Today and on
// every area page).
//
// The ruled skin makes rows TRANSPARENT, because a ruled card is a glass card
// and an opaque row would paint a card on a card. That trade has a price:
// a reveal under a transparent row is no longer covered, so ruled.css hides
// every reveal explicitly and un-hides it only while the row carries an
// inline translateX. The hiding is a hand-written roster of class names.
//
// UP-CORE-15 added a reveal (.task-done-rail, the leading rail a right swipe
// slides the row off) and did not add a line to that roster. Nothing failed:
// tsc cannot see a CSS roster, no unit test renders the ruled skin, and the
// isolated component looks right because outside .ruled the row still paints
// an opaque ground. It shipped, and it was visible on every list in the app.
//
// So the roster stops being something to remember. Every element rendered
// between a swipe container and the row that moves is a reveal, and this law
// reads them out of the markup and holds ruled.css to them.
describe("swipe reveals are hidden at rest (2026-09-06)", () => {
  // container class -> the class on the element that actually translates
  // container class -> every class that can carry the inline translateX, i.e.
  // the thing that moves. The slice between the two is the reveal layer.
  const CONTAINERS: Array<[string, string[]]> = [
    // "swipe-row" is shared/SwipeDelete's mover (Dave 2026-09-10, the gym
    // swipe): without it here the scan reads straight past the moving element
    // and reports the row's own contents as an unhidden reveal.
    // "rem-card" is the Reminders page's mover (Dave 2026-10-05, locked row model: the page's rows swipe like a task
    // row's): it translates inside .task-swipe, so the scan reads the reveals before it and not the row's own contents.
    ["task-swipe", ["task-row", "set-chip", "swipe-shell", "rem-row", "swipe-row", "rem-card"]],
    ["notice-swipe", ["notice-card"]],
    ["sched-strip", ["sched-row"]],
  ];
  // Decoration INSIDE a reveal, not a reveal itself: these are children of an
  // element the roster already hides, so hiding them again would say nothing.
  const INNER = new Set(["ic", "swipe-label", "cb", "sched-act", "sched-act-quiet", "sched-act-danger"]);

  function revealsIn(source: string): string[] {
    // COMMENTS ARE NOT MARKUP (2026-09-20). The scan locates a container by
    // searching for its class name as plain text, and this codebase names its
    // classes in prose constantly: a note in DayRow.tsx explaining that
    // ".sched-strip clips" made the scan start slicing from the middle of a
    // sentence and report .sched-swipe-wrap as an unhidden reveal. Stripping
    // comments first costs nothing and removes a whole category of finding
    // that was never about the rendered page.
    const jsx = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const found: string[] = [];
    for (const [container, movers] of CONTAINERS) {
      let from = 0;
      for (;;) {
        const start = jsx.indexOf(container, from);
        if (start === -1) break;
        from = start + container.length;
        // the slice from the container to the element that moves
        const ends = movers.map((m) => jsx.indexOf(m, from)).filter((i) => i > -1);
        // No mover after this container means the markup is shaped in a way
        // this scan does not understand; say so rather than reading on into
        // unrelated JSX and reporting half the file as a missing reveal.
        expect(ends.length, `${container} with nothing that moves after it`).toBeGreaterThan(0);
        const slice = jsx.slice(from, Math.min(...ends));
        for (const m of slice.matchAll(/className=["']([a-z0-9 -]+)["']/g)) {
          for (const cls of m[1]!.split(/\s+/)) {
            if (cls && !INNER.has(cls) && !found.includes(cls)) found.push(cls);
          }
        }
      }
    }
    return found;
  }

  // Every `visibility: hidden` selector in ruled.css, as a set of class names.
  const hidden = new Set<string>();
  for (const m of RULED.matchAll(/([^{}]+)\{[^{}]*visibility:\s*hidden[^{}]*\}/g)) {
    for (const c of m[1]!.matchAll(/\.([a-z0-9-]+)/g)) hidden.add(c[1]!);
  }

  it("ruled.css hides every reveal the markup renders", () => {
    const missing: string[] = [];
    for (const f of ALL.filter((x) => x.endsWith(".tsx") && !isTest(x))) {
      for (const cls of revealsIn(read(f))) {
        if (!hidden.has(cls)) missing.push(`${rel(f)}: .${cls}`);
      }
    }
    expect(missing).toEqual([]);
  });

  // The half that makes hiding survivable: a hidden reveal comes back while
  // the row is moving. Without this the roster above would simply delete
  // every swipe action in the app.
  it("a moving row un-hides what is under it", () => {
    for (const [container] of CONTAINERS) {
      const re = new RegExp(`\\.ruled[^{}]*\\.${container}:has\\(> \\[style\\*="translateX"\\][^{}]*\\)[^{}]*\\{[^{}]*visibility:\\s*visible`);
      expect(RULED, `${container} has no un-hide rule`).toMatch(re);
    }
  });

  // And the reason the roster is needed at all: rows inside a ruled card are
  // transparent, so a reveal is hidden rather than covered. If this ever goes
  // back to an opaque row, the roster can go with it.
  it("rows inside a ruled card are transparent, which is why hiding is needed", () => {
    expect(RULED).toMatch(/\.ruled \.card \.task-row[^{}]*\{[^{}]*background:\s*transparent/);
  });
});

// A SAVED FILTER IS NOT PROVENANCE (2026-09-06, Dave from his phone:
// "unlabeled tasks randomly go into projects and goals that have nothing to
// do with them").
//
// A goal reaches work two ways: FILED (a project points at it) and TAGGED (it
// names categories, and any task in one matches). reach.ts is careful about
// the difference where it counts, and says so at length: a tag is a saved
// filter, it never feeds done over total. But the task ROW asked the same
// tag-inclusive lookup for the one line that says where the task LIVES, so
// tagging a goal with a broad area made every task in that area wear it.
// Submit job apps read as apartment work. Pay Ticket read as a runway goal.
//
// The rule, stated once: a row may only name a parent someone actually
// linked. Tags still rank, still fill the goal page's own From Your Areas
// list, and still answer "does this move a goal". They do not answer "where
// does this live", because they were never told.
describe("a row names a link, not a filter (2026-09-06)", () => {
  it("a task in an area a goal merely watches wears the area", async () => {
    const { buildParentIndex, parentForTask } = await import("../life/parent");
    const { setCategoryRegistry } = await import("../shared/categories");
    setCategoryRegistry([{ id: "personal", name: "Personal", color: "yellow" }]);
    const goals = [{ id: "g", data: { title: "Make apartment aesthetic", state: "on_track", tags: ["personal"] } }];
    const loose = { id: "t", data: { text: "Submit job apps", done: false, createdAt: 0, category: "personal" } };
    const p = parentForTask(buildParentIndex([], goals as never, [loose as never]), loose as never);
    expect(p?.kind).toBe("category");
    expect(p?.name).toBe("Personal");
  });
  it("and the parent line is never derived from a goal's tags at all", () => {
    const src = read(SRC + "/life/parent.ts");
    // The lookup that counts a tag match. If it comes back here, so does the bug.
    expect(src).not.toMatch(/goalIdsForTask\s*\(/);
  });
  // AND AN AREA NEVER MAKES A TASK A GOAL'S WORK (Dave 2026-09-13, from two
  // goal pages: "Why are all of these random tasks and projects and goals
  // combining? Figure out what's wrong and fix it... I can't even manually
  // clean it up"). The half this law used to guard the other way: tags
  // answered what a task MOVES, so every task in a watched area moved the
  // goal, filled its page and ranked the day for it. Closed. A goal's work is
  // the projects filed to it; its tags only say which area it lives under.
  it("an area a goal watches never makes a task that goal's work", async () => {
    const { buildGoalIndex, movesGoal, reachOf } = await import("../bigger/reach");
    const goals = [{ id: "g", data: { title: "G", state: "on_track", tags: ["personal"] } }];
    const loose = { id: "t", data: { text: "x", done: false, createdAt: 0, category: "personal" } };
    expect(movesGoal(buildGoalIndex([], goals as never), loose as never)).toBe(false);
    const r = reachOf([loose as never], [], goals[0] as never);
    expect(r.taggedIds).toEqual([]);
    expect(r.openTagged).toBe(0);
  });
});

// AN OVERLAY'S SCROLL STOPS AT THE OVERLAY (2026-09-06, Dave from his phone:
// "when lists inside modals render I can't scroll them. The pages behind them
// end up scrolling instead").
//
// A sheet and a dropdown are both fixed portals on document.body, so Chromium's
// scroll chain from one of their inner lists reaches body and stops: no desktop
// pass, and no test, could ever see this. iOS chains a fixed overlay straight
// on to the page under it, which is why it only ever showed up on the phone.
//
// Two halves, and it needed both. Every scroller inside an overlay declares
// where the gesture ends (overscroll-behavior: contain), and the page scroller
// itself is pinned while anything modal is up, so there is nothing behind the
// scrim left to move. The roster of scrollers is read out of the markup rather
// than typed here, so the next list added to a sheet is covered the day it
// lands.
describe("an overlay's scroll stops at the overlay (2026-09-06)", () => {
  // Every class the CSS makes a vertical scroller, and every class it contains.
  const scrolls = new Set<string>();
  const contains = new Set<string>();
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const body = m[2]!;
    // the subject of the selector: the last class in the last comma part
    for (const part of m[1]!.split(",")) {
      const cls = [...part.matchAll(/\.([a-z0-9-]+)/g)].pop()?.[1];
      if (!cls) continue;
      if (/overflow(-y)?:\s*(auto|scroll)/.test(body)) scrolls.add(cls);
      if (/overscroll-behavior[^:]*:\s*(contain|none)/.test(body)) contains.add(cls);
    }
  }

  // The files that put an overlay on the screen: a sheet scrim or the
  // dropdown's own scrim.
  const OVERLAYS = COMPONENTS.filter((f) => {
    const s = read(f);
    return s.includes("sheet-scrim") || s.includes("hmenu-scrim");
  });
  const stringsIn = (src: string) =>
    [...src.matchAll(/"([a-z0-9 _-]+)"/g)].flatMap((m) => m[1]!.split(/\s+/)).filter(Boolean);

  it("every scroller an overlay renders says where the gesture ends", () => {
    expect(scrolls.size, "no scrollers found: the CSS scan is broken").toBeGreaterThan(3);
    const loose: string[] = [];
    for (const f of OVERLAYS) {
      for (const cls of new Set(stringsIn(read(f)))) {
        if (scrolls.has(cls) && !contains.has(cls)) loose.push(`${rel(f)}: .${cls}`);
      }
    }
    expect(loose).toEqual([]);
  });

  it("the sheet body and the dropdown are two of them", () => {
    // Named on purpose: these are the two Dave was dragging.
    expect(contains.has("sheet-form"), ".sheet-form must contain its overscroll").toBe(true);
    expect(contains.has("hmenu"), ".hmenu must contain its overscroll").toBe(true);
  });

  it("the page scroller is pinned while anything modal is up", () => {
    expect(CSS).toMatch(/body\.overlay-open\s+\.app-scroll\s*\{[^{}]*overflow:\s*hidden/);
    // and the document itself stops bouncing under the sheet on iOS
    expect(CSS).toMatch(/body\.overlay-open\s*\{[^{}]*overscroll-behavior:\s*none/);
  });

  it("both scrims set the class that pins it", () => {
    const main = read(join(SRC, "main.tsx"));
    expect(main).toMatch(/classList\.toggle\("overlay-open",[^\n]*\.sheet-scrim,\s*\.hmenu-scrim/);
  });

  // 2026-09-09, Dave: "I still can't scroll up and down with modals. It moves
  // the screen behind them." The 2026-09-06 rules above were right and could
  // not work, because .app-scroll was not the only scroller: `min-height:
  // 100vh` on the body is the LARGE viewport on iOS, so the document itself
  // carried a real scroll range of about a toolbar's height. A document with
  // somewhere to go does not need to chain to move, which is why an
  // overscroll-behavior rule could never reach it.
  it("the document is never taller than what the person can see", () => {
    const ds = read(join(SRC, "styles/jarvis-design-system.css"));
    const decl = ds.match(/html,\s*body\s*\{[^{}]*\}/);
    expect(decl, "html, body block must exist").toBeTruthy();
    // 100vh may stay as the fallback, but dvh has to be the last word.
    expect(decl![0]).toMatch(/min-height:\s*100dvh/);
    const vh = decl![0].lastIndexOf("100vh");
    const dvh = decl![0].lastIndexOf("100dvh");
    expect(dvh, "100dvh must come after the 100vh fallback").toBeGreaterThan(vh);
  });

  it("and the document itself is pinned while an overlay is up, not just the page scroller", () => {
    expect(CSS).toMatch(/body\.overlay-open\s*\{[^{}]*overflow:\s*hidden/);
    expect(CSS).toMatch(/html\.overlay-open\s*\{[^{}]*overflow:\s*hidden/);
    const main = read(join(SRC, "main.tsx"));
    expect(main, "the root has to be given the class for that rule to fire")
      .toMatch(/documentElement\.classList\.toggle\("overlay-open"/);
  });

  it("the page scroller never hands a gesture outside itself", () => {
    expect(CSS).toMatch(/\.app-scroll\s*\{[^{}]*overscroll-behavior:\s*contain/);
  });

  it("and sheet-open stays narrow, so a dropdown never hides the tab bar", () => {
    // sheet-open also hides the tab bar and the capture bar (uniformity.css).
    // Widening it to catch dropdowns would have been the cheap fix and would
    // have made every list head flash its chrome away.
    const main = read(join(SRC, "main.tsx"));
    expect(main).toMatch(/classList\.toggle\("sheet-open", !!document\.querySelector\("\.sheet-scrim"\)\)/);
  });
});

// A SHEET'S CANCEL AND SAVE STAY WHERE A THUMB CAN REACH THEM (2026-09-06,
// Dave from his phone: "sometimes when modals render I can't click save or
// cancel (I think they might be too high up on the screen)").
//
// position: fixed pins a sheet to the LAYOUT viewport. iOS does not shrink
// that when the keyboard opens: it shrinks the VISUAL viewport and slides it
// down the page until the focused field clears the keys. dvh does not track
// it, so a tall sheet keeps its old box and the Cancel / title / Save bar at
// the top of it goes off screen. Measured on the built app: New Event caps at
// 92 percent, bar 97.5 to 141.5, Location field at y 766, so with the keyboard
// up the visible band is 508 tall offset 310 and the bar sits 212.5px above
// it. The contract's tap-target rule says a control that cannot be reached is
// the same defect as one under 44pt, and this is that.
//
// The rule, stated once: a sheet is laid out against the band the person can
// see. It is enforced from both ends, because either end alone is dead: the
// CSS must READ the two properties, and something must WRITE them.
describe("a sheet's Cancel and Save stay where a thumb can reach them (2026-09-06)", () => {
  it("the scrim is sized and placed by the visible viewport", () => {
    expect(CSS).toMatch(/\.sheet-scrim\s*\{[^{}]*top:\s*var\(--vv-top,\s*0px\)/);
    expect(CSS).toMatch(/\.sheet-scrim\s*\{[^{}]*height:\s*var\(--vv-h,\s*100dvh\)/);
  });

  it("and so is the 92 percent cap, which is still 92 percent", () => {
    // BROWSER-F-15 ruled 92, and the UI contract says that value stands. It is
    // 92 percent of what can be seen now, not of a viewport hidden behind a
    // keyboard: this law fails if anyone trims it to buy room.
    expect(CSS).toMatch(/\.sheet-scrim\s*>\s*\.card\s*\{[^{}]*max-height:\s*calc\(0\.92\s*\*\s*var\(--vv-h,\s*100dvh\)\)/);
  });

  it("something writes the two properties the scrim reads", () => {
    const src = read(join(SRC, "shared/viewport.ts"));
    expect(src).toContain("--vv-h");
    expect(src).toContain("--vv-top");
    // --vv-bot (2026-09-16): the same band read from the other end, for the
    // bottom-anchored bars. The Log bar rides it; see healthSkin law 5.
    expect(src).toContain("--vv-bot");
    // both events: the keyboard resizes the band AND scrolls it down the page,
    // and listening to resize alone leaves the bar off screen.
    expect(src).toMatch(/addEventListener\("resize"/);
    expect(src).toMatch(/addEventListener\("scroll"/);
    expect(read(join(SRC, "main.tsx"))).toContain("trackVisualViewport()");
  });

  it("and a browser with no visual viewport keeps the layout it has", () => {
    // Every var() in the pair carries the old value as its fallback, so the
    // sheet on a browser without visualViewport is byte for byte what shipped.
    const src = read(join(SRC, "shared/viewport.ts"));
    expect(src).toMatch(/if \(!vv\) return/);
    const uses = [...CSS.matchAll(/var\(--vv-(h|top|bot)(,\s*[^)]*)?\)/g)];
    expect(uses.length).toBeGreaterThan(2);
    for (const u of uses) expect(u[2], `var(--vv-${u[1]}) with no fallback`).toBeTruthy();
  });

  // A ROW TITLE OUTWEIGHS ITS OWN SUBTEXT (Dave 2026-09-16, the Push Day 1
  // screenshot: "the titles of stuff, like the titles of exercise, it looks
  // the same as what's under it. So it just all blends together and you can't
  // read anything. So there's no hierarchy. Why not use bolding").
  //
  // He was right by arithmetic. .conn-name was 17px at --w-normal in --tx-1
  // and .conn-meta is 15px at the same weight in --tx-3 -- two pixels and,
  // since the two-tier ink ramp collapsed --tx-2 and --tx-3 on 2026-09-14,
  // one step of grey. Nothing else separated them.
  //
  // The fix has to be WEIGHT and not a quieter grey, because the quieter grey
  // is already ruled out for contrast and browserWalk measures it. This law
  // is that the ladder exists, stated as the comparison rather than as two
  // numbers, so a future type pass has to keep the relationship and not just
  // the values.
  it("a row title is heavier than the line under it", () => {
    const ds = read(join(SRC, "styles/jarvis-design-system.css"));
    // AMENDED 2026-09-18: the name treatment is a token now (--t-name,
    // --w-name, --track-name), so a weight is read through one hop of
    // indirection -- --w-name resolves to --w-semi resolves to 700. The
    // relationship this law is about is unchanged; what changed is that
    // there is one place to state it instead of twelve.
    const weight = (n: string): number => {
      const v = new RegExp(`--${n}:\\s*([^;]+);`).exec(ds)?.[1]?.trim() ?? "";
      const ref = /^var\(--([a-z-]+)\)$/.exec(v);
      if (ref) return weight(ref[1]!);
      return Number(/^\d+$/.exec(v)?.[0] ?? "0");
    };
    const nameRule = /\.conn-name \{[^{}]*\}/.exec(ds)?.[0] ?? "";
    const metaRule = /\.conn-meta \{[^{}]*\}/.exec(ds)?.[0] ?? "";
    const nameW = weight(/font-weight:\s*var\(--([a-z-]+)\)/.exec(nameRule)?.[1] ?? "");
    const metaW = weight(/font-weight:\s*var\(--([a-z-]+)\)/.exec(metaRule)?.[1] ?? "");
    expect(nameW, "the row title states a weight at all").toBeGreaterThan(0);
    expect(metaW, "and so does its subtext").toBeGreaterThan(0);
    expect(nameW, "the title has to outweigh the line under it").toBeGreaterThan(metaW);
    // AND IT MATCHES THE SCREEN DAVE APPROVED. .ex-name is the Exercises
    // page's row title and has been --w-semi all along, which is why that one
    // page read right to him while the rest looked flat. The first attempt
    // shipped --w-medium and he could not see it on SF; a Linux preview had
    // made it look dramatic because the fallback font has only two weights.
    // Pinning them together is what stops that being re-derived downward.
    const exW = weight(/\.ruled \.ex-name \{[^{}]*font-weight:\s*var\(--([a-z-]+)\)/.exec(RULED)?.[1] ?? "");
    expect(exW, "the approved page's row title states a weight").toBeGreaterThan(0);
    expect(nameW, "and every other row title matches it").toBe(exW);
    // They match because they are now the SAME DECLARATION, not two that
    // happen to agree (2026-09-18). That is the part that kept drifting.
    expect(nameW, "the approved page's weight is what the token holds").toBe(700);
    // And the ink ramp it cannot lean on instead is still two-tier, so this
    // law is the only thing holding the hierarchy up.
    expect(ds).toMatch(/--tx-2: #D6D0CA; --tx-3: #D6D0CA;/);
  });

  it("the bar itself still meets the tap minimum", () => {
    // The other half of the same contract rule: reachable AND 44pt.
    expect(CSS).toMatch(/\.sheet-bar-cancel,\s*\.sheet-bar-save\s*\{[^{}]*min-height:\s*44px/);
  });
});

// ---------------------------------------------------------------------------
// TWO DEFECTS DAVE FOUND ON HIS PHONE, 2026-09-06. Both live on one line of
// one component: the second line of the ruled task row.
//
// The line had carried a chip and one set of words since 2026-09-01. On
// 2026-09-05 UP-CORE-17 added a person to it and UP-CORE-02 added an
// estimate, both as another `.r-goal.r-cat` glued on with a middle dot, and
// BROWSER-F-06 gave the line flex-wrap the same day. The next morning:
//
//   "There's wrapping in the tasks pills"                        (DEFECT 1)
//   "tasks have too much grey when you add info like time and
//    people. Think of another way to render that info so it all
//    doesn't blend in"                                           (DEFECT 6)
//
// Measured in chromium at 390x844 before the fix, on a row carrying all five
// facts: .r-k 88.75px over FOUR visual lines, row 129.55px, and every one of
// the four word spans resolving to rgba(235,235,245,0.6) at weight 400.
// After: .r-k 19.00px over ONE line, row 59.80px, four distinct treatments.
// ---------------------------------------------------------------------------

// Every rule whose selector list matches exactly, in source order, joined.
// Not the first one: .r-parent .r-goal-t is declared twice (layout, then ink)
// and reading only the first would miss the half this file is about, which is
// how a cascade of equal specificity actually resolves.
const ruleOf = (sheet: string, selector: string): string | null => {
  const bare = sheet.replace(/\/\*[\s\S]*?\*\//g, "");
  const want = selector.replace(/\s+/g, " ").trim();
  const hits: string[] = [];
  for (const m of bare.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (m[1]!.replace(/\s+/g, " ").trim() === want) hits.push(m[2]!);
  }
  return hits.length ? hits.join(" ") : null;
};

describe("DEFECT 1 (2026-09-06): the ruled row's second line is one line, always", () => {
  const PAGE = read(join(SRC, "tasks/screens/TasksPage.tsx"));

  it("the task row's second line is clamped to one line box", () => {
    const b = ruleOf(RULED, ".ruled .r-k-one");
    expect(b, ".r-k-one is declared").toBeTruthy();
    // A height, not a max-height: every task row is then the same height
    // whether or not it carries a chip and whether or not the line ran out
    // of room. 57.05 / 59.80 before, 59.80 for all of them after.
    // AMENDED 2026-09-18: the height is no longer a hand-fitted constant. It
    // is stated as the two things it must cover -- one line of subtext, one
    // chip -- because --t-sub raised that line from 12.5px to 14px and the
    // old 0.8125em stopped covering it above 1.15x text scale. Still a
    // height and not a max-height, which is what this law is really about.
    // AMENDED 2026-09-18 (Catalog V5): the chip's arm of the max names the
    // chip's own token and a scale stop, rather than restating either.
    // AMENDED 2026-10-11 (the approved chip, unified-chip-system-mockup-2026-10-09): a third arm, the area chip's pill.
    expect(b, "one line box tall").toMatch(/height:\s*max\(calc\(var\(--t-sub\) \* 1\.3\), calc\(var\(--t-micro\) \* 1\.3 \+ var\(--s-1h\)\), calc\(var\(--t-caption\) \* 1\.2 \+ var\(--s-2\)\)\)/);
    expect(b, "a second flex line is clipped, never shown").toMatch(/overflow:\s*hidden/);
    expect(b, "and the first line is packed to the top, never centred over two")
      .toMatch(/align-content:\s*flex-start/);
  });

  it("the class is on the task row's second line and on nothing else", () => {
    expect(PAGE).toMatch(/className="r-k r-k-one"/);
    // The goal rows, note rows, money summaries and project rows share .r-k
    // and keep their own heights: a clamp meant for one anatomy must not
    // reach an anatomy it was never measured against.
    const others = COMPONENTS
      .filter((f) => !f.endsWith("tasks/screens/TasksPage.tsx"))
      .filter((f) => read(f).includes("r-k-one"));
    expect(others.map(rel)).toEqual([]);
  });

  // DEFECT 1, THE OTHER HALF (2026-09-09, Dave photographing a task row:
  // "It shouldn't be 3 lines"). The clamp above only ever governed what was
  // INSIDE .r-k, and two facts were rendered as block-level siblings BELOW
  // it -- the plan's cue and the provenance line -- so a task carrying either
  // one was a third line that no clamp could see. Contract 4.1 has no
  // exceptions in it: "Two lines, always: no third line."
  it("nothing on the task row renders below the second line", () => {
    // Everything the row says under its title is inside the one clamped
    // container. The check is structural: after the .r-k div closes, the only
    // thing left before the title column closes is the close itself.
    const block = /<div className="r-k r-k-one">([\s\S]*?)<\/div>\s*<\/div>/.exec(PAGE);
    expect(block, "the r-k container and the column close together").toBeTruthy();
    expect(block![1], "the cue is on the line").toMatch(/className="r-goal r-cue"/);
    expect(block![1], "so is provenance").toMatch(/<Provenance/);
    // And the classes those two used to own as their own rows are gone from
    // the page, so the shape cannot quietly come back.
    expect(PAGE, "no block-level cue row").not.toMatch(/className="task-cue"/);
  });

  it("the row's provenance is the compact fact, and gives up the tap padding that would not fit", () => {
    expect(PAGE, "the row asks for the label without the timestamp").toMatch(/<Provenance compact/);
    const r = ruleOf(RULED, ".ruled .r-k-one > .prov-line");
    expect(r, "provenance is sized for the line it now shares").toBeTruthy();
    // Meta type is taller than the 19px clamp: it would be sliced. AMENDED
    // 2026-09-18 (Catalog V5): the size is --t-caption now, the one stop the
    // whole small end reads from, rather than a 12.5 written here alone.
    // AMENDED 2026-09-25 (§AM F4/F5): 13 was a third subtext size and a
    // second grey beside the recurrence. It is 11px small caps now, still
    // shorter than the clamp. AMENDED 2026-09-26 (round 3, the cue lost its
    // caps): this said "the cue's" small caps; the cue now wears the line's
    // 14px grey behind its arrow mark, so the provenance owns the letterform.
    expect(r).toMatch(/font-size:\s*var\(--t-eyebrow\)/);
    expect(r).toMatch(/text-transform:\s*uppercase/);
    // The 44px expansion is 13px of transparent border top and bottom, which
    // inside a clipped 19px line is cut off, and uncut would reach into the
    // title's own tap target. The full target lives on the sheet.
    expect(r).toMatch(/border-top:\s*0/);
    expect(r).toMatch(/margin-block:\s*0/);
  });

  it("the priority on the line is the ruled one: chip, then words, then the rest", () => {
    // §4.1: "Name truncates last, the words truncate first, chip and the
    // right slot never shrink." The chip's own rule carries the never.
    expect(ruleOf(RULED, ".ruled .uchip"), "the chip never shrinks").toMatch(/flex-shrink:\s*0/);
    // The words are the one thing on the line with a floor under them, so
    // what survives a squeeze is a readable parent and not three fragments.
    expect(RULED, "the words carry a floor")
      .toMatch(/\.ruled \.r-k-one > \.r-cat, \.ruled \.r-k-one > \.r-parent \{ flex: 1 1 [\d.]+em; \}/);
    // A person is cut to where a name still names itself, then leaves.
    expect(ruleOf(RULED, ".ruled .r-k-one > .r-person")).toMatch(/max-width:\s*[\d.]+em/);
    // A number and a rule are whole or gone: half a duration is a wrong one.
    expect(RULED).toMatch(/\.ruled \.r-k-one > \.r-est, \.ruled \.r-k-one > \.r-rec \{ flex: 0 0 auto; \}/);
  });

  // The clamp is arithmetic, so the law is arithmetic. It has to hold for
  // every text scale the app can be set to (textZoom clamps 1.0 to 1.4), or
  // it is a fix that comes apart on somebody's phone at 1.3x, which is the
  // exact class of bug the bare-pixel font-size law above exists to stop.
  it("the clamp fits the chip and excludes a second line at every text scale", () => {
    const tokens = read(SRC + "/styles/jarvis-design-system.css");
    const lh = Number(/--lh-default:\s*([\d.]+)/.exec(tokens)![1]);
    // AMENDED 2026-09-18: the row title's size is --t-name now, so it is read
    // from the token rather than from the rule. The arithmetic below is
    // unchanged -- and this is precisely why the token is worth having: the
    // clamp is derived from the row's font size, so one definition means one
    // thing to keep in step instead of twelve.
    const rowFs = Number(/--t-name:\s*calc\(([\d.]+)px/.exec(tokens)![1]);
    // The second line's size is --t-sub now, the one place it is defined.
    const metaFs = Number(/--t-sub:\s*calc\(([\d.]+)px/.exec(tokens)![1]);
    // AMENDED 2026-09-18 (Catalog V5): the chip reads --t-micro, so its size
    // comes from the token the same way the row title and the subtext do.
    const chip = /\.ruled \.uchip \{[^}]*font-size: var\(--t-micro\)[^}]*padding:\s*([\d.]+)px/.exec(RULED)!;
    const chipFs = Number(/--t-micro:\s*calc\(([\d.]+)px/.exec(tokens)![1]);
    const chipPadY = Number(chip[1]);
    // AMENDED 2026-09-18: the clamp is no longer a hand-fitted constant. It
    // states the two things it has to cover -- one line of subtext, and one
    // chip -- and takes the taller. They cross at 1.15x text scale, which is
    // why the single number it replaced could not hold both ends once the
    // subtext token moved that line from 12.5px to 14px.
    // AMENDED 2026-09-18 (Catalog V5, the spacing sweep): the clamp names
    // the chip's own token rather than restating its size, so the two cannot
    // drift again -- which they had, by a pixel, the moment the chip moved
    // to --t-micro. The padding it adds is a scale stop, read the same way.
    const space = (n: string) => Number(new RegExp("--s-" + n + ":\\s*([\\d.]+)px").exec(tokens)![1]);
    // AMENDED 2026-10-11: the third arm is the area chip (the approved mock's pill), read the same way.
    const clamp = /\.ruled \.r-k-one \{\s*height: max\(calc\(var\(--t-sub\) \* ([\d.]+)\), calc\(var\(--t-micro\) \* ([\d.]+) \+ var\(--s-([\w-]+)\)\), calc\(var\(--t-caption\) \* ([\d.]+) \+ var\(--s-([\w-]+)\)\)\)/.exec(RULED)!;
    const capFs = Number(/--t-caption:\s*calc\(([\d.]+)px/.exec(tokens)![1]);
    const catChip = /\.ruled \.cat-chip, \.day-sheet \.cat-chip \{[^}]*padding: var\(--s-([\w-]+)\)[^}]*font-size: var\(--t-caption\)[^}]*line-height: ([\d.]+)/.exec(RULED)!;
    const catPadY = space(catChip[1]!), catLh = Number(catChip[2]);
    const capLh = Number(clamp[4]), capPad = space(clamp[5]!);
    const subLh = Number(clamp[1]), cLh = Number(clamp[2]);
    const cFs = chipFs, cPad = space(clamp[3]!);
    const rowGap = space(/\.ruled \.r-k \{[^}]*gap: var\(--s-([\w-]+)\)/.exec(RULED)![1]!);
    void rowFs;
    for (const scale of [1, 1.1, 1.2, 1.3, 1.4]) {
      const box = Math.max(metaFs * scale * subLh, cFs * scale * cLh + cPad, capFs * scale * capLh + capPad);
      const chipH = chipFs * scale * lh + chipPadY * 2;
      expect(box, `the area chip fits at ${scale}x`).toBeGreaterThanOrEqual(capFs * scale * catLh + catPadY * 2 - 0.001);
      const textH = metaFs * scale * lh;
      expect(box, `the chip fits at ${scale}x`).toBeGreaterThanOrEqual(chipH - 0.001);
      expect(box, `the words fit at ${scale}x`).toBeGreaterThanOrEqual(textH - 0.001);
      expect(box, `a wrapped second line cannot show at ${scale}x`)
        .toBeLessThan(Math.min(chipH, textH) + rowGap);
    }
  });
});

describe("DEFECT 6 (2026-09-06): four kinds of fact on that line, four treatments", () => {
  const PAGE = read(join(SRC, "tasks/screens/TasksPage.tsx"));
  // colour and weight as declared, with .r-goal's own weight standing in
  // wherever a rule does not restate it.
  const inkOf = (selector: string) => {
    const b = ruleOf(RULED, selector);
    expect(b, selector + " is declared").toBeTruthy();
    // The LAST declaration wins, the way the cascade resolves it.
    const last = (re: RegExp) => [...b!.matchAll(re)].pop()?.[1];
    return {
      color: last(/color:\s*(var\(--[a-z0-9-]+\))/g) ?? null,
      weight: last(/font-weight:\s*(var\(--[a-z0-9-]+\))/g) ?? "var(--w-normal)",
    };
  };

  it("each fact is its own element, and none of them is the category's any more", () => {
    // All four wore .r-goal.r-cat, which is one class saying "quiet grey
    // subtext". Four kinds of thing cannot share one word for what they are.
    expect(PAGE).toMatch(/className="r-goal r-person"/);
    // AMENDED 2026-10-09 (Dave, the pass-off, item 15: "Remove time estimates from task rows. I honestly don't think people
    // will use that feature all that much anyways"). The estimate is no longer a fact on this line; it stays on the task and
    // in its sheet.
    expect(PAGE, "no estimate on the task row").not.toMatch(/className="r-goal r-est"/);
    expect(PAGE).toMatch(/className="r-goal r-rec"/);
    expect(PAGE, "and nothing on this line is glued on with a middle dot")
      .not.toMatch(/"\\u00b7 " \+/);
  });

  it("no two of them resolve to the same ink and the same weight", () => {
    const facts: Record<string, { color: string | null; weight: string }> = {
      // AMENDED 2026-10-05 (R1, the perfect bar): where it lives is ONE grey at regular weight whether the parent moves the
      // task (a project, a goal) or merely holds it (a category); the glyph before it is the distinction, so the two kinds of
      // parent are one entry here. A second bold "title" under the title was the defect.
      "where it lives": inkOf(".ruled .r-goal.r-parent .r-goal-t"),
      "a person": inkOf(".ruled .r-goal.r-person"),
      "a number inside meta text": inkOf(".ruled .task-row .r-goal b"),
      "a recurrence": inkOf(".ruled .r-goal.r-rec"),
    };
    const seen = new Map<string, string>();
    for (const [what, ink] of Object.entries(facts)) {
      const key = ink.color + " " + ink.weight;
      expect(seen.get(key), `${what} reads exactly like ${seen.get(key)}`).toBeUndefined();
      seen.set(key, what);
    }
  });

  it("the split is the neutral text ramp, never a colour and never a second mark", () => {
    // §6: the wired colours mean what they mean; a duration and a person's
    // name are not allowed to spend one. Lint rule 4: one category-coloured
    // element per row, and it is the parent's glyph, which is untouched.
    for (const sel of [
      ".ruled .r-goal.r-parent .r-goal-t",
      ".ruled .r-goal.r-parent.r-parent-plain .r-goal-t",
      ".ruled .r-goal.r-person",
      ".ruled .task-row .r-goal b",
      ".ruled .r-goal.r-rec",
    ]) {
      expect(inkOf(sel).color, sel + " reads in the neutral text ramp")
        .toMatch(/^var\(--tx-(?:[1-4]|quiet)\)$/);
    }
    // BROWSER-F-09 (2026-09-05) split --tx-4 off from quiet metadata one day
    // before this: --tx-4 means "finished or out of range" and measures 2.3:1
    // in dark, 1.7:1 in light, which "is not quiet, it is gone". A recurrence
    // is live information, so the quietest fact on this line takes the token
    // that was minted for exactly that and clears AA.
    expect(inkOf(".ruled .r-goal.r-rec").color, "the quietest fact is quiet, not gone")
      .toBe("var(--tx-quiet)");
    expect(RULED, "and the parent's glyph is still the one coloured thing")
      .toMatch(/\.ruled \.r-pg \.r-gm \{[^}]*color: currentColor/);
  });

  it("an estimate is a number, so it takes the ruled inline number emphasis", () => {
    // §5: "Numbers inside meta text take extra weight and sometimes colour."
    // Nums is the one renderer for that, already used by the goal and review
    // rows, so the task row does not invent a second one.
    // AMENDED 2026-10-09 (Dave, item 15): the task row prints no estimate at all now, so it renders no duration through
    // Nums or any other way. The emphasis below still governs every number inside a task row's meta text.
    expect(PAGE, "the row prints no estimate").not.toMatch(/estimateMin/);
    // AMENDED 2026-09-22 (§AM, the Colour Key). This pinned --tx-2, and
    // --tx-2 is the SAME HEX as --tx-3, so what it actually pinned was the
    // row's one grey made heavier -- the exact thing §AK V5.2 outlawed that
    // morning. The key settles it: a number inside a quiet line takes the
    // colour of what it MEANS, and white when it means nothing in
    // particular. An estimate has a meaning and wears sky (.r-est); this
    // emphasis does not, so it steps up in brightness instead of hue.
    expect(RULED).toMatch(/\.ruled \.task-row \.r-goal b \{ font-weight: var\(--w-semi\); color: var\(--tx-1\); \}/);
  });

  it("a category name stays plain, which is what the contract says it does", () => {
    // §4.1: "a task that moves nothing says the category name, plain." The
    // branch is on the KIND of parent, never on the name or the colour value
    // (lint rules 10 and 11).
    // AMENDED 2026-10-09 (Dave, the unified chip): the category is the chip now, and the chip is the line's one coloured
    // thing; it is not words with a colour. What sits beside it (the project, goal or event, or a note's first line) is the
    // line's plain grey at regular weight whatever its kind, so the branch on kind that set a class is gone with the glyph.
    const chipLine = read(join(SRC, "shared/CatChipLine.tsx"));
    expect(chipLine, "the chip is drawn for an area, never for a name or a colour value")
      .toMatch(/className=\{"cat-chip-dot cat-bg-" \+ area\.slot\}/);
    expect(inkOf(".ruled .r-goal.r-parent .r-goal-t"))
      .toEqual({ color: "var(--tx-3)", weight: "var(--w-normal)" });
    expect(inkOf(".ruled .r-goal.r-parent.r-parent-plain .r-goal-t"))
      .toEqual({ color: "var(--tx-3)", weight: "var(--w-normal)" });
  });
});

// ===========================================================================
// A CREATE ALONE IN A CARD IS A PILL IN A PILL (2026-09-06)
//
// Dave, from his phone, on the Edit Task sheet: "the add item button is
// sitting inside of a pill and violates our visual catalog rules". Measured on
// the built app at 390x844 with an empty checklist: the group card painted
// 356x52 at border-radius 22 on --surface-3 with the 113x44 border-radius 999
// Add Item capsule centred inside it, four pixels of card showing all round.
// A 52pt box with a 22pt corner is a capsule in all but name.
//
// §0.5 is the row that binds it: "a control inside a group card is a row of
// that card or a capsule button placed as one, not a pill drawn inside another
// pill". The button is not the defect -- §4.4 says a button is ALWAYS a
// capsule, and an in-list create is the Action treatment, which is what
// .row-act already is. The card is what goes, and only when it is grouping
// nothing.
//
// The 2026-09-03 rule said exactly this already and could not reach him: it
// named only .row-create, and it was scoped to .ruled, which the form sheets
// never wear because they portal to document.body. Both halves are asserted,
// because either one going missing brings the same screenshot back.
//
// A source check on purpose: jsdom reports every box as 0, so the numbers live
// in the browser walk. What this catches is the rule being deleted or
// re-scoped, which is how it went missing the first time.
describe("a create alone in a card paints no card (2026-09-06)", () => {
  const RULES = [...RULED.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({
      sels: m[1]!.split(",").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean),
      body: m[2]!.replace(/\s+/g, " ").trim(),
    }));
  const LONE = ".card:has(> .row-act:only-child)";

  it("the card behind a lone create keeps no ground, no corner and no shadow", () => {
    const rule = RULES.find((r) => r.sels.includes(LONE));
    expect(rule, "nothing flattens the card around a lone .row-act").toBeTruthy();
    expect(rule!.body, "the ground goes").toMatch(/background:\s*transparent/);
    expect(rule!.body, "the corner goes").toMatch(/border-radius:\s*0/);
    expect(rule!.body, "the rim and the shadow go").toMatch(/box-shadow:\s*none/);
    // prefix FIRST, standard LAST (see f056f06), and both, or the glass blur
    // keeps painting a card that no longer has a ground.
    expect(rule!.body).toMatch(/-webkit-backdrop-filter:\s*none/);
    expect(rule!.body).toMatch(/[^-]backdrop-filter:\s*none/);
    // Light theme states the sheet's card ground one selector deeper, so the
    // same thing has to be said at that weight or it survives in light.
    const light = RULES.find((r) => r.sels.includes('[data-theme="light"] ' + LONE));
    expect(light, "light theme keeps the slab behind a lone .row-act").toBeTruthy();
    expect(light!.body).toMatch(/background:\s*transparent/);
    expect(light!.body).toMatch(/box-shadow:\s*none/);
  });

  it("the rule is not scoped to .ruled, because the sheets are not", () => {
    // This is the half that let the defect through for a day: the 2026-09-03
    // rule for .row-create sits behind .ruled, and every form sheet renders
    // through createPortal into document.body, which wears no such class.
    const scoped = RULES.flatMap((r) => r.sels)
      .filter((s) => s.includes(".row-act:only-child") && /^\.ruled /.test(s));
    expect(scoped, "the lone-create rule went back behind .ruled").toEqual([]);
    expect(read(join(SRC, "tasks/screens/TaskSheet.tsx"))).toContain("createPortal");
  });

  it("the create itself stays the capsule the button law names", () => {
    // The wrong fix, and the one to guard against: bleaching Add Item into
    // bare words. Section 4.4 allows exactly one bare-text action in the app
    // and it is the section head's trailing link.
    const comp = read(join(SRC, "styles/components.css")).replace(/\/\*[\s\S]*?\*\//g, "");
    const act = comp.match(/\.row-act\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(act, "an in-list create is a capsule").toMatch(/border-radius:\s*var\(--r-pill\)/);
    // AMENDED 2026-09-22 (§AL): the label's colour on the CAPSULE fill, as
    // background-color. --press-3 was the translucent fill §AL replaced.
    expect(act, "Action treatment: the label's colour on the capsule fill").toMatch(/background-color:\s*var\(--capsule-fill\)/);
    expect(act).toMatch(/color:\s*var\(--tint\)/);
    // And it keeps that ground inside a ruled card. .ruled .card .row makes
    // every row transparent so a swipe reveal stays hidden at rest, and
    // .row-act is a .row: measured on the built app, Add Area on the Areas
    // page painted rgba(0, 0, 0, 0) where the same class in a sheet paints
    // rgba(255, 255, 255, 0.06). A create has no reveal to hide, and a button
    // with no ground is the bare words the capsule law exists to stop.
    expect(RULES.find((r) => r.sels.includes(".ruled .card .row.row-act"))?.body,
      "the ruled skin eats the create's capsule again")
      // AMENDED 2026-09-22 (§AL): the capsule's fill is --capsule-fill now, and
      // as background-COLOR -- the shorthand reset the clip, and --press-3 was
      // the translucent fill §AL replaced.
      .toMatch(/background-color:\s*var\(--capsule-fill\)/);
    // And the Checklist group still renders a shared class, not a dress of its
    // own. AMENDED (Dave 2026-10-05, locked: a section's action is its head's
    // capsule, never a trailing row in the card): the sheet's Add Item is the
    // group label row's `see-all pill-action`, the one head capsule.
    expect(read(join(SRC, "tasks/screens/TaskSheet.tsx")))
      .toMatch(/className="see-all pill-action"[^\n]*>Add Item</);
  });
});

// THE PANEL AND THE DETECTOR CANNOT SAY DIFFERENT NUMBERS (2026-09-06).
//
// Dave, on his phone: "i dont see any trace of jarvis learning anything.
// theres 1 fact in what jarvis knows about me." Nobody could say why, because
// eight detectors sat behind evidence gates and every one of them failed
// silently and identically. brain/readiness.ts is the instrument that ends
// that, and an instrument is only worth having if it is right: a panel that
// tells him "10 needed" while brain/derive.ts requires twelve would make the
// screen worse than the empty one it replaced.
//
// So the gates live in ONE place each and are read from there. This law is
// what makes that structural instead of a promise: a threshold raised in
// derive.ts moves the panel with it, and a threshold re-typed into the panel
// fails here.
describe("LAW: the readiness panel reports the gates the Brain enforces (2026-09-06)", () => {
  const RDY = read(join(SRC, "brain/readiness.ts"));
  const DERIVE = read(join(SRC, "brain/derive.ts"));
  const GATES = [
    "MIN_COMPLETIONS", "MIN_BAND_SHARE", "MIN_SLIPS_LEADER",
    "SLIP_LEAD_RATIO", "MIN_PLAN_PICKS", "MIN_PERSON_HANDLED", "QUIET_MS",
  ];

  it("derive.ts exports every gate, so there is exactly one copy of each", () => {
    for (const g of GATES) {
      expect(DERIVE, g + " went back to being module-private").toMatch(new RegExp("export const " + g + "\\b"));
    }
  });

  it("readiness.ts imports the gates and declares none of its own", () => {
    expect(RDY).toMatch(/from "\.\/derive"/);
    for (const g of GATES) {
      expect(RDY, g + " is not read from derive.ts").toContain(g);
      expect(RDY, g + " was re-typed into the panel").not.toMatch(new RegExp("const\\s+" + g + "\\s*="));
    }
    // The eighth detector's gate lives in today/planningPatterns.ts, and the
    // same rule applies to it.
    expect(RDY).toMatch(/from "\.\.\/today\/planningPatterns"/);
    expect(RDY).toMatch(/MIN_COUNT as MIN_TIMING_SAMPLES/);
    expect(RDY).toContain("MIN_AVG_ABS_MIN");
    expect(RDY, "the timing gate was re-typed into the panel").not.toMatch(/const\s+MIN_AVG_ABS_MIN\s*=/);
  });

  // The behavioural half. Source checks stop a copy being made; these stop the
  // two halves disagreeing about where the line falls, which is the failure
  // that would actually reach him.
  const NOW = Date.parse("2026-09-06T12:00:00");
  const wrow = (over: Partial<WindowRow>): WindowRow => ({
    type: "task.completed", day: "2026-08-20", h: 10, category: null, n: null, flag: null, kind: null, ...over,
  });
  const spread = (n: number, over: Partial<WindowRow> = {}): WindowRow[] =>
    Array.from({ length: n }, (_, i) => wrow({ ...over, day: `2026-08-${String((i % 20) + 1).padStart(2, "0")}` }));
  const at = (rows: WindowRow[], key: string) => readiness(rows, [], [], NOW).find((r) => r.key === key)!;

  it("the completion gate is the same line for the detector and the panel", () => {
    const under = spread(MIN_COMPLETIONS - 1);
    const on = spread(MIN_COMPLETIONS);
    expect(deriveCompletionWindow(under), "the detector spoke below its own gate").toBeNull();
    expect(at(under, "completion_window").state).not.toBe("ready");
    expect(at(under, "completion_window").need).toBe(MIN_COMPLETIONS);
    expect(deriveCompletionWindow(on)).not.toBeNull();
    expect(at(on, "completion_window").state).toBe("ready");
    expect(at(on, "completion_window").have).toBe(MIN_COMPLETIONS);
  });

  it("the slip gate is the same line for the detector and the panel", () => {
    setCategoryRegistry([{ id: "cat-admin", name: "Admin", color: "blue" }]);
    const under = spread(MIN_SLIPS_LEADER - 1, { type: "task.pushed", category: "cat-admin" });
    const on = spread(MIN_SLIPS_LEADER, { type: "task.pushed", category: "cat-admin" });
    expect(deriveSlipCategory(under)).toBeNull();
    expect(at(under, "slip_category").state).not.toBe("ready");
    expect(at(under, "slip_category").need).toBe(MIN_SLIPS_LEADER);
    expect(deriveSlipCategory(on)).not.toBeNull();
    expect(at(on, "slip_category").state).toBe("ready");
  });

  it("the plan gate is the same line for the detector and the panel", () => {
    const under = spread(MIN_PLAN_PICKS - 1, { type: "plan.outcome", flag: true });
    const on = spread(MIN_PLAN_PICKS, { type: "plan.outcome", flag: true });
    expect(derivePlanRate(under)).toBeNull();
    expect(at(under, "plan_rate").state).not.toBe("ready");
    expect(at(under, "plan_rate").need).toBe(MIN_PLAN_PICKS);
    expect(derivePlanRate(on)).not.toBeNull();
    expect(at(on, "plan_rate").state).toBe("ready");
    expect(at(on, "people_rhythm").need).toBe(MIN_PERSON_HANDLED);
  });

  it("every detector in deriveAll has a row, so none of them can fail invisibly", () => {
    // deriveAll's own list, read out of the source: a detector added there
    // without a readiness row would be a detector that goes quiet with no way
    // to ask why, which is the exact state this panel ended.
    //
    // NO PATTERN (2026-09-07): a no-pattern twin is NOT a detector of its own
    // on this panel. It is the other answer to a question that already has a
    // row, and bandRow/slipRow report it there, so the pairs are discounted
    // from the count rather than each demanding a second row. The check still
    // bites exactly as hard: a genuinely new detector is not in the twin map,
    // so it raises the required row count by one and fails without a row.
    const block = DERIVE.slice(DERIVE.indexOf("export function deriveAll"));
    const called = [...block.matchAll(/derive([A-Z]\w+)\(/g)].map((m) => m[1]!).filter((n) => n !== "All");
    expect(called.length, "deriveAll stopped listing its detectors").toBeGreaterThanOrEqual(7);
    const pairs = Object.keys(NO_PATTERN_TWIN).length / 2;
    const keys = new Set(readiness([], [], [], NOW).map((r) => r.key));
    expect(keys.size).toBeGreaterThanOrEqual(called.length - pairs + 1); // the detectors, less their twins, plus task_timing
  });

  it("the twin map is a set of pairs, and every pair hangs off a row that exists", () => {
    // The map is what lets a no-pattern fact share a row, retire its opposite
    // and read as known. A one-way entry would break all three quietly.
    const keys = new Set(readiness([], [], [], NOW).map((r) => r.key));
    for (const [a, b] of Object.entries(NO_PATTERN_TWIN) as [DerivationKey, DerivationKey][]) {
      expect(NO_PATTERN_TWIN[b], a + " points at " + b + ", which does not point back").toBe(a);
      expect(keys.has(a) || keys.has(b), "neither half of " + a + "/" + b + " has a panel row").toBe(true);
    }
  });

  it("the instrument is actually rendered, not just computed", () => {
    // The recurring lesson in this codebase, three times over: a tested
    // function proves nothing about whether a screen reaches it.
    const page = read(join(SRC, "brain/strands/StrandsPage.tsx"));
    expect(page, "What JARVIS Knows stopped rendering the readiness panel").toContain("<ReadinessPanel");
    const panel = read(join(SRC, "brain/strands/ReadinessPanel.tsx"));
    expect(panel).toMatch(/from "\.\.\/readiness"/);
    // And it says where the evidence came from. readWindowWithSource has
    // returned "server" or "local" since BRAIN-F-11 and nothing surfaced it;
    // a panel that hid it would leave "your events never reached the server"
    // looking exactly like "not enough evidence yet".
    expect(panel).toContain("readWindowWithSource");
    expect(panel, "the local fallback stopped being said in plain words").toContain("This device only");
    // And when the day's pass has never recorded a day, it says so rather
    // than leaving that fourth failure indistinguishable from the others.
    expect(panel).toContain("readConsolidation");
  });
});

// NO PATTERN IS A FACT, AND IT COSTS THE SAME EVIDENCE (2026-09-07).
//
// Dave ruled that a detector may say "no pattern" as a fact, but only where
// the absence changes what JARVIS does. The danger in that ruling is obvious
// the moment it is granted: an absence is the easiest thing in the world to
// find. Every detector in this app is silent on a fresh account, and a
// no-pattern fact built without a floor would turn every one of those
// silences into a sentence about the user on day one, written from nothing.
//
// So the floor is the twin's own floor. A no-pattern derivation speaks only
// where the fact it denies would have had enough evidence to speak, and it
// stays quiet everywhere else. "No pattern in three completions" is not a
// finding, it is an empty month.
describe("LAW: a no-pattern fact needs the same evidence as the fact it denies (2026-09-07)", () => {
  const flat = (n: number, over: Partial<WindowRow> = {}): WindowRow[] =>
    Array.from({ length: n }, (_, i) => ({
      type: "task.completed", day: `2026-08-${String((i % 20) + 1).padStart(2, "0")}`,
      h: i % 24, category: null, n: null, flag: null, kind: null, ...over,
    }));

  it("the completion absence is silent one row below its twin's gate and speaks on it", () => {
    expect(deriveCompletionNoBand(flat(MIN_COMPLETIONS - 1)), "spoke from thin evidence").toBeNull();
    expect(deriveCompletionNoBand(flat(MIN_COMPLETIONS)), "stayed silent on evidence its twin would speak from").not.toBeNull();
  });

  it("the slip absence is silent one push below its twin's gate and speaks on it", () => {
    setCategoryRegistry([{ id: "cat-admin", name: "Admin", color: "blue" }, { id: "cat-home", name: "Home", color: "green" }]);
    const level = (n: number): WindowRow[] => [
      ...flat(n, { type: "task.pushed", category: "cat-admin" }),
      ...flat(n, { type: "task.pushed", category: "cat-home" }),
    ];
    expect(deriveSlipNoLeader(level(MIN_SLIPS_LEADER - 1)), "spoke from thin evidence").toBeNull();
    expect(deriveSlipNoLeader(level(MIN_SLIPS_LEADER)), "stayed silent on evidence its twin would speak from").not.toBeNull();
  });

  it("an absence never speaks over a pattern that exists, even an unnameable one", () => {
    // The other way a no-pattern fact could lie: a real leader is in front
    // and JARVIS just cannot put a name to it. Saying "it is everywhere"
    // there would be false, so both halves stay silent.
    setCategoryRegistry([{ id: "cat-home", name: "Home", color: "green" }]);
    const rows = [
      ...flat(MIN_SLIPS_LEADER * SLIP_LEAD_RATIO + 2, { type: "task.pushed", category: "3fa85f64-5717-4562-b3fc-2c963f66afa6" }),
      ...flat(2, { type: "task.pushed", category: "cat-home" }),
    ];
    expect(deriveSlipCategory(rows)).toBeNull();
    expect(deriveSlipNoLeader(rows)).toBeNull();
  });

  it("an empty account produces no no-pattern fact at all", () => {
    // The failure this law exists to prevent, stated as a case: nothing
    // watched, nothing to say, and nothing written into the genome.
    expect(deriveAll([]).map((d) => d.derivation)).toEqual([]);
  });

  it("a pair never speaks together, in either direction", () => {
    // One question, one answer. Both at once would put a contradiction in
    // front of him, and if he took both, into every AI prompt he ever sends.
    const spread = deriveAll(flat(24)).map((d) => d.derivation);
    expect(spread).toContain("completion_no_band");
    expect(spread).not.toContain("completion_window");
    const banded = deriveAll(flat(24, { h: 10 })).map((d) => d.derivation);
    expect(banded).toContain("completion_window");
    expect(banded).not.toContain("completion_no_band");
    setCategoryRegistry([{ id: "cat-admin", name: "Admin", color: "blue" }, { id: "cat-home", name: "Home", color: "green" }]);
    const even = deriveAll([
      ...flat(9, { type: "task.pushed", category: "cat-admin" }),
      ...flat(8, { type: "task.pushed", category: "cat-home" }),
    ]).map((d) => d.derivation);
    expect(even).toContain("slip_no_leader");
    expect(even).not.toContain("slip_category");
    const leading = deriveAll([
      ...flat(12, { type: "task.pushed", category: "cat-admin" }),
      ...flat(2, { type: "task.pushed", category: "cat-home" }),
    ]).map((d) => d.derivation);
    expect(leading).toContain("slip_category");
    expect(leading).not.toContain("slip_no_leader");
  });

  it("every no-pattern key in the twin map is reachable from deriveAll", () => {
    // A key in the map that nothing emits would be dead machinery holding a
    // retirement rule over a fact that can never be offered.
    const DERIVE = read(join(SRC, "brain/derive.ts"));
    const block = DERIVE.slice(DERIVE.indexOf("export function deriveAll"));
    for (const k of Object.keys(NO_PATTERN_TWIN)) {
      expect(DERIVE, k + " is in the twin map but no detector produces it").toContain('derivation: "' + k + '"');
      const fn = [...DERIVE.matchAll(/export function (derive\w+)\(/g)].map((m) => m[1]!);
      expect(fn.some((n) => block.includes(n + "(")), "deriveAll stopped calling a detector").toBe(true);
    }
  });

  it("a no-pattern fact states what is, and never tells him what to do", () => {
    // Facts, never prescriptions. The absence is the easiest place in this
    // codebase to slip into advice, because "there is no best time" is one
    // word away from "so stop trying to time-block".
    const advice = /\b(you should|try to|consider|make sure|stop |start )\b/i;
    setCategoryRegistry([{ id: "cat-admin", name: "Admin", color: "blue" }, { id: "cat-home", name: "Home", color: "green" }]);
    const spoken = [
      ...deriveAll(flat(24)),
      ...deriveAll([
        ...flat(9, { type: "task.pushed", category: "cat-admin" }),
        ...flat(8, { type: "task.pushed", category: "cat-home" }),
      ]),
    ];
    expect(spoken.map((d) => d.derivation)).toContain("slip_no_leader");
    for (const d of spoken) {
      expect(d.title, d.derivation + " title advises").not.toMatch(advice);
      expect(d.sub, d.derivation + " sub advises").not.toMatch(advice);
      expect(d.strandText, d.derivation + " strand advises").not.toMatch(advice);
    }
  });
});

// A SHREDDED TITLE IS THE ONE THING A NOTICE CANNOT SURVIVE (2026-09-06).
//
// Dave photographed What JARVIS Knows at 390x844 and got
//
//     [glyph]  You train bet...          [ Remember This ]
//              14 Sessions th...
//
// on the one card in the app that asks him to teach JARVIS something. Both
// lines ellipsed, neither readable, and it is an offer he is meant to accept
// or refuse on what it says.
//
// The cause was a contradiction inside one component. NoticeCard.tsx has
// carried the shredded-sub law since 2026-08-22 (when the title and the sub
// cannot both be whole, the sub yields) and it exempted the card form in a
// comment: "the plain card form is exempt: there the sub owns a full line
// under the title and wrapping to two lines is the design". components.css
// made that untrue three days later, when ONE HEIGHT clamped
// .notice-card-uniform .conn-name and .conn-meta to one nowrap line each. So
// the comment described a card the stream no longer rendered while the CSS
// shredded the one it did, and the CSS is what Dave sees.
//
// The halves only work together: the latch drops the sub, the drop turns
// .notice-card-solo on (it keys on a sub RENDERED, not passed), and solo is
// what hands the title the second line at the SAME card height. Measured on
// the built app at 390x844: title scrollWidth 296 into clientWidth 133
// before, 15 of 32 characters painted; scrollWidth 133 into clientWidth 133
// after, 23 of 32; card height 72 both times. Delete either half and the
// screenshot comes back, so both are asserted, and so is the guard that
// stops the drop where it would buy nothing.
//
// A source check on purpose: jsdom reports every box as 0, so no rendered
// test can exercise a measurement latch. The pixels live in the browser walk;
// what this holds is the wiring that walk proved.
describe("the card form is not exempt from the shredded sub law (2026-09-06)", () => {
  const NOTICE = read(join(SRC, "today/NoticeCard.tsx"));
  const COMP = read(join(SRC, "styles/components.css")).replace(/\/\*[\s\S]*?\*\//g, "");
  const LATCH = NOTICE.slice(NOTICE.indexOf("useLayoutEffect(() => {"), NOTICE.indexOf("// Both forms keep alt"))
    .replace(/\/\/[^\n]*/g, "");
  // Selector-start anchored: ".notice-card-solo .conn-name" is also a
  // substring of the grouped band's own rule, which sits earlier in the file.
  const ruleAt = (start: string) => {
    const at = COMP.indexOf("\n" + start);
    if (at < 0) return null;
    const open = COMP.indexOf("{", at);
    return { at, body: COMP.slice(open + 1, COMP.indexOf("}", open)).replace(/\s+/g, " ").trim() };
  };

  it("the latch measures every form that is clamped, not just the verb row", () => {
    // The exact guard that shipped the defect. The only card the law lets go
    // is the one with no clamp to answer to, which is mail's opt-out.
    expect(LATCH, "the latch went back to measuring only the verb row")
      .not.toMatch(/effForm\s*!==\s*"row"\s*\)\s*return/);
    expect(LATCH, "the card form's exemption is no longer stated as a form, but as a clamp")
      .toMatch(/!uniform\)\s*return/);
  });

  it("both forms are wired to the one latch", () => {
    // Without the refs the guard is decoration: the card form would pass
    // every check by measuring nothing.
    const cardText = NOTICE.slice(NOTICE.indexOf('<div className="row-grow">'));
    expect(cardText.slice(0, 700), "the card form's title is not measured")
      .toMatch(/className="conn-name"[^\n]*factRef\.current = el/);
    expect(cardText.slice(0, 700), "the card form's sub is not measured")
      .toMatch(/className="conn-meta"[^\n]*subRef\.current = el/);
    expect([...NOTICE.matchAll(/factRef\.current = el/g)], "one latch, two forms").toHaveLength(2);
    // And a dropped sub is dropped in BOTH forms. Leaving it rendered in the
    // card form would set .notice-card-solo on a card that still paints a
    // sub, which is three lines in a two-line box: the card grows instead of
    // the title getting its line, which is the opposite of the fix.
    expect([...NOTICE.matchAll(/\{subNode && !subDropped && </g)], "a form still paints a sub the law dropped")
      .toHaveLength(2);
  });

  it("the drop only happens where there is a second line to hand the title", () => {
    // The grouped Heads Up band stands the two-line box down to one line on
    // purpose. Dropping a sub there costs a fact and buys 4.5px of extra
    // height: measured, "Complete Your Enrollment" went 61.05 to 65.59 beside
    // neighbours still at 61.05, which is the ragged stream ONE HEIGHT exists
    // to prevent. So the card form reads its own box rather than assuming 72.
    expect(LATCH, "the card form spends a second line it may not have").toContain("twoLineBox");
    expect(LATCH, "the box is assumed rather than measured").toMatch(/getBoundingClientRect\(\)\.height/);
  });

  it("the uniform clamp cannot ship without the escape that survives it", () => {
    const clamp = ruleAt(".notice-card-uniform .conn-name");
    const solo = ruleAt(".notice-card-solo .conn-name");
    expect(clamp, "ONE HEIGHT stopped clamping the uniform card's title").toBeTruthy();
    expect(clamp!.body, "the clamp is one nowrap line").toMatch(/white-space:\s*nowrap/);
    expect(solo, "a card with no sub lost the second line the clamp takes").toBeTruthy();
    expect(solo!.body, "solo stopped granting two lines").toMatch(/line-clamp:\s*2/);
    expect(solo!.body, "solo stopped letting the title wrap").toMatch(/white-space:\s*normal/);
    // Same specificity, so order is the whole argument: solo has to come
    // after the clamp or it never reaches the title.
    expect(solo!.at, "the solo escape moved above the clamp and stopped winning")
      .toBeGreaterThan(clamp!.at);
  });

  it("solo keys on a sub that is rendered, not on one that was passed", () => {
    // This is the join between the two halves. Reading the prop would leave
    // the fixed card with a dropped sub, an unused second line, and a title
    // still cut to fit one, which is the 2026-08-25 bug wearing new clothes.
    expect(NOTICE).toMatch(/!\(subNode && !subDropped\) \? " notice-card-solo"/);
  });
});

// THE DAY'S PASS DECIDES WITH EVERY INPUT ITS DETECTORS READ (2026-09-06).
//
// Dave, on his phone: "i dont see any trace of jarvis learning anything."
// One of the reasons was four characters wide. BrainPump called
// brainMoments(rows, list) and stopped there, and the people argument
// defaults to an empty array (brain/moments.ts:72), so nothing threw, nothing
// warned, and the two people derivations were handed no Contacts at all in
// the ONE pass that writes the day's keys. TodaySuggestions did assemble the
// list and pass it, which changed nothing, because readChosen only ever maps
// keys the pass already stored for today.
//
// The law is about the shape of the mistake rather than the one file that
// made it. A defaulted argument on the seam between the log and the
// derivations means any caller can decide a whole day with half the inputs
// and record that decision, so every caller hands over all of them.
describe("every pass over the log carries the Contacts its derivations read (2026-09-06)", () => {
  // Comments stripped first: this file and BrainPump both quote the broken
  // call in prose, and a law that reads its own explanation as evidence is
  // no law at all.
  const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const CALLERS = SOURCES.filter((f) => !f.endsWith("brain/moments.ts") && /\bbrainMoments\(/.test(code(f)));

  it("every brainMoments call site passes a people list", () => {
    expect(CALLERS.length, "nothing calls brainMoments any more").toBeGreaterThan(0);
    for (const f of CALLERS) {
      for (const call of code(f).match(/brainMoments\([^)]*\)/g) ?? []) {
        expect(call.split(",").length, f + " decides the day without Contacts")
          .toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("the pump reads Contacts through the one place that assembles them", () => {
    // peopleFacts.ts is that place: local caches only, never a fetch, and an
    // empty list on any failure. A second assembly would be a second set of
    // rules about what a derivation may know about a person.
    const PUMP = read(join(SRC, "brain/BrainPump.tsx"));
    expect(PUMP, "the pump grew its own idea of who the user knows").toContain("peopleForDerivation");
    expect(PUMP).toContain("useOptionalPeople");
  });

  it("a pass with an input missing does not answer for the day", () => {
    // consolidate() writes the day's keys and every later read maps them, so
    // a decision made with a service still absent is a decision that stands
    // until tomorrow. Waiting costs nothing; deciding early costs a fact.
    const PUMP = read(join(SRC, "brain/BrainPump.tsx"));
    expect(PUMP, "the day can be decided without one of its inputs")
      .toMatch(/if \(!strands \|\| !people\) return;/);
  });
});

// A DERIVATION NEVER SPEAKS A CATEGORY ID (2026-09-06).
//
// BRAIN-F-05 was found once, in one file, and fixed there. The durable log
// carries the category ID (TasksService emits t.category on a push,
// PlanDaySheet.tsx:484 emits it on a duration correction), so every detector
// that mentions an area has the same trap under it, and the second one was
// still open a day later: today/planningPatterns.ts printed
// "3fa85f64-5717-4562-b3fc-2c963f66afa6 tasks run 25 min long" on the card,
// and accepting that wrote a strand carrying the uuid into every AI prompt
// from then on.
//
// So this is the law that would have caught it everywhere rather than in one
// file. The first check is structural over deriveAll, which enumerates its own
// detectors, so a ninth detector is covered the day it is added. The eighth
// lives outside that list and is named directly. Scope, stated plainly: this
// reaches the derivations, which is where an id becomes a FACT. Two prompt
// assemblers put a raw category id into AI text as well (review/seal.ts and
// schedule/planDayAI.ts); neither is a derivation, so neither is in this law.
// They were fixed the same day under the same rule, and the block below is
// their law.
describe("a derivation never speaks a category id (2026-09-06)", () => {
  const CAT = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const NOW2 = Date.parse("2026-09-06T12:00:00");
  const drow = (over: Partial<WindowRow>): WindowRow => ({
    type: "task.completed", day: "2026-08-20", h: 10, category: null, n: null, flag: null, kind: null, ...over,
  });
  // Everything an id-carrying detector could want, all of it keyed to one
  // category that the registry may or may not know about.
  const ROWS: WindowRow[] = [
    ...Array.from({ length: 12 }, (_, i) => drow({ h: 9, day: `2026-08-0${(i % 9) + 1}`, category: CAT })),
    ...Array.from({ length: 8 }, (_, i) => drow({ type: "task.pushed", category: CAT, day: `2026-08-1${i}` })),
  ];
  const CORR = Array.from({ length: 4 }, () => ({ category: CAT, deltaMin: 20, ts: NOW2 - 86400000 }));
  const said = (ds: { title: string; sub: string; strandText: string }[]) =>
    ds.map((d) => `${d.title} ${d.sub} ${d.strandText}`).join(" ");

  it("nothing deriveAll produces carries a raw id, whatever the registry holds", () => {
    setCategoryRegistry([]);
    const gone = deriveAll(ROWS, [], NOW2);
    expect(said(gone), "a derivation printed an id nobody can read").not.toMatch(UUID);
    expect(gone.map((d) => d.derivation), "an area with no name still spoke").not.toContain("slip_category");
    setCategoryRegistry([{ id: CAT, name: "Money", color: "green" }]);
    const live = deriveAll(ROWS, [], NOW2);
    expect(said(live)).not.toMatch(UUID);
    expect(live.map((d) => d.derivation), "a live area stopped being spoken about").toContain("slip_category");
    expect(said(live)).toContain("Money");
  });

  it("the eighth detector, which lives outside deriveAll, obeys the same rule", () => {
    setCategoryRegistry([]);
    expect(planningPatternObservation(CORR, NOW2), "a deleted area still produced an observation").toBeNull();
    setCategoryRegistry([{ id: CAT, name: "Money", color: "green" }]);
    const spoke = planningPatternObservation(CORR, NOW2);
    expect(spoke?.text).not.toMatch(UUID);
    expect(spoke?.text).toContain("Money");
  });

  it("both producers resolve through the one registry, not a copy of it", () => {
    for (const f of ["brain/derive.ts", "today/planningPatterns.ts"]) {
      expect(read(join(SRC, f)), f + " stopped resolving areas to their names")
        .toMatch(/import \{ catName \} from "\.\.\/shared\/categories"/);
    }
  });

  it("a category only ever reaches a string as a derivation KEY", () => {
    // The key stays keyed on the id on purpose: it is what the accept path
    // matches and what the dismiss memory remembers, so a rename must not
    // make an answered observation look new and ask again. Every OTHER
    // interpolation of a category is the defect.
    for (const f of ["brain/derive.ts", "today/planningPatterns.ts"]) {
      const lines = read(join(SRC, f))
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split("\n")
        .filter((l) => !l.trim().startsWith("//"))
        .filter((l) => /\$\{[^}]*\bcategory\b[^}]*\}/.test(l));
      for (const l of lines) {
        expect(l, f + " speaks a category id: " + l.trim()).toMatch(/const id = /);
      }
    }
  });
});

// AN AREA REACHES THE MODEL BY ITS NAME OR NOT AT ALL (2026-09-06).
//
// The same class as the derivation law above, one layer out. A derivation
// turns an id into a fact the user reads; a prompt assembler turns one into a
// sentence the MODEL reads, which is worse in a quiet way: nobody ever sees
// it, so nothing reports it. Two sites did it.
//
// planDayAI's task line put the category id in parentheses after every task,
// so Plan My Day read "- [id: t1] Call the coach (3fa85f64-...)". The model
// cannot group by that, cannot match it against the "Life areas: Bridge,
// Elite Squad, ..." line the profile block already carries, and the tokens are
// paid for either way. seal's monthly line did the same in "most scheduled
// time in area <id>", and a seal outlives the areas it counted, so even a
// correct id can be unresolvable months later.
//
// Both now resolve through catName and DROP the clause when the registry
// cannot name the area, which is the rule deriveSlipCategory set: a sentence
// about an area nobody can see is not a fact anyone can check.
describe("a prompt never speaks a category id (2026-09-06)", () => {
  const PLAN = read(join(SRC, "schedule/planDayAI.ts"));
  const SEAL = read(join(SRC, "review/seal.ts"));

  it("both assemblers resolve through the one registry", () => {
    for (const [name, src] of [["schedule/planDayAI.ts", PLAN], ["review/seal.ts", SEAL]] as const) {
      expect(src, name + " must import catName rather than printing the ref")
        .toMatch(/import \{ catName \} from "\.\.\/shared\/categories"/);
    }
  });

  it("the task line interpolates the resolved name, never the pick's category", () => {
    // The whole defect was one interpolation. Pin the shape of the line so it
    // cannot quietly go back to reading the id.
    expect(PLAN).not.toMatch(/\$\{p\.category\}/);
    expect(PLAN).toMatch(/catName\(p\.category\)/);
  });

  it("the month line interpolates the resolved name, never the seal's key", () => {
    expect(SEAL).not.toMatch(/\$\{hoursTop\.category\}/);
    expect(SEAL).toMatch(/catName\(hoursTop\.category\)/);
  });

  it("each drops its clause rather than printing an area it cannot name", () => {
    // Guarded on the RESOLVED name, not on the raw ref: guarding on the ref is
    // exactly the bug, since a deleted area still has an id.
    expect(PLAN).toMatch(/area \?/);
    expect(SEAL).toMatch(/if \(hoursArea\)/);
  });
});

// EVERY DOOR ONTO THE CALENDAR THAT COMES FROM A TASK CARRIES THE TASK
// (TRACE-01, 2026-09-07).
//
// Dave: "there is no trace of events or steps (for tasks) anywhere in the
// app". Half of that was one missing field. `sourceTaskId` is the only thing
// the app reads to know a task already has a time, and four separate readers
// depend on it: the Anytime strip (schedule/anytime.ts), Plan My Day's
// candidate set (ScheduleFlow and TodayFlow build it inline), the Day Loop's
// liveBlocks, and Move to Anytime, which mints a duplicate task when the link
// is missing (schedule/eventMoves.ts, whose comment names this bug as the
// reason its branch exists). Add to Schedule set none of it, so the task sat
// in the strip above a block of itself for as long as that function existed.
//
// Structural, not a name check: an event whose title comes from something's
// `.text` is being made out of a task, because in this codebase events carry
// `.title` and tasks carry `.text`. Any such call has to hand over the id.
// The next door somebody adds fails here rather than on his phone.
describe("a block made from a task links back to it (TRACE-01, 2026-09-07)", () => {
  // The options object, read by balancing braces rather than by a regex: the
  // literals here run to six lines and a lazy [\s\S]*? stops at the first
  // nested `}` (`category: t.category || undefined` is fine, `...(end ? {} :
  // {})` is not).
  function optsOf(src: string, from: number): string | null {
    const open = src.indexOf("{", from);
    if (open < 0) return null;
    let depth = 0;
    for (let i = open; i < src.length; i++) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}" && --depth === 0) return src.slice(open, i + 1);
    }
    return null;
  }

  it("every createEvent whose title is a task's text sets sourceTaskId", () => {
    const bad: string[] = [];
    let seen = 0;
    for (const f of SOURCES) {
      const src = read(f);
      for (const m of src.matchAll(/createEvent\(\s*([A-Za-z_$][\w$.]*\.text)\s*,/g)) {
        seen++;
        const opts = optsOf(src, m.index + m[0].length);
        if (!opts || !/\bsourceTaskId\b/.test(opts)) bad.push(rel(f) + ": createEvent(" + m[1] + ", ...)");
      }
    }
    expect(bad).toEqual([]);
    // A floor, so a rename of the field cannot pass this law by matching
    // nothing at all.
    // Was 5 until 2026-09-18, when the What Now sheet and the one
    // createEvent inside it were deleted with the Focus merge.
    expect(seen).toBeGreaterThanOrEqual(4);
  });
});

// A CHECKLIST REACHES THE MODEL AS A COUNT, NEVER AS ITS WORDS (TRACE-03,
// 2026-09-07).
//
// Until this the AI context typed a task as { text, done, category }, so
// JARVIS was never told a checklist existed at all: ask it to plan the day
// and it did not know five items were written on a task and three were done.
// The fix sends "3 of 5". The reason it sends only that is the reason this is
// a law and not a comment: the item text is free text about his life, this
// path already discriminates carefully about what leaves the device, and the
// shape of the input is what makes the leak impossible rather than merely
// unlikely. The rollup is counted at the gather (useAIContext), so the words
// never enter the assembler at all.
describe("the AI context carries a checklist as a count (TRACE-03, 2026-09-07)", () => {
  it("the context input takes a count pair, not the items", () => {
    const src = read(join(SRC, "ai/context.ts"));
    expect(src).toMatch(/steps\?: \{ done: number; total: number \}/);
    // No path from an ITEM's own words into a prompt line. `t.text` on the
    // rollup line is the TASK's name, which has always travelled; what must
    // never appear is a step being read, mapped or joined for its words.
    expect(src).not.toMatch(/steps[^\n]*(\.map\(|\.join\(|\bs\.text\b)/);
  });

  it("the gather counts and hands over nothing else", () => {
    const src = read(join(SRC, "ai/useAIContext.ts"));
    expect(src).toMatch(/steps: \{ done: steps\.filter\(\(s\) => s\.done\)\.length, total: steps\.length \}/);
    expect(src).not.toMatch(/steps\.map\(/);
  });
});

// AN UPSTREAM ERROR IS READ WHOLE OR IT IS NOT WORTH RECOVERING (TRACE-04,
// 2026-09-07).
//
// ai/failureLine.ts was written on 2026-09-02 because Dave lost two weeks to
// a card that named the wrong service, and its whole job is to keep the
// upstream's own actionable sentence. What JARVIS Knows then rendered that
// sentence into a notice card's sub, which on a uniform card is ONE clamped
// nowrap line (.notice-card-uniform .conn-meta). His phone showed "Today's
// suggestions didn't come back · Serv...", and measured in the built app at
// 390x844 the shredded-sub latch dropped it outright. A fix undone by the
// slot it renders into is not a fix, so the slot is what this law holds.
describe("an AI failure's reason renders whole (TRACE-04, 2026-09-07)", () => {
  it("no producer hands a failure reason to a clamped sub", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      if (!/aiFailure/.test(src)) continue;
      // The whole class: the reason must not travel as `sub`, on any card.
      for (const m of src.matchAll(/sub=\{[^}]*(aiError|aiFailure)[^}]*\}/g)) bad.push(rel(f) + ": " + m[0]);
    }
    expect(bad).toEqual([]);
  });

  it("the line it does render into never clamps, wraps or ellipses", () => {
    // Pulled out of the CSS rather than trusted: this is exactly the pair
    // that broke last time, a component fixed and a stylesheet undoing it.
    const rule = /\.notice-why\s*\{([^}]*)\}/.exec(RULED);
    expect(rule, "ruled.css must style .notice-why").not.toBeNull();
    const body = rule![1]!;
    expect(body).toMatch(/white-space:\s*normal/);
    expect(body).not.toMatch(/line-clamp|text-overflow:\s*ellipsis|white-space:\s*nowrap/);
  });
});

// THE RIGHT SLOT HOLDS ONE THING, AND A TASK UNDERWAY SAYS WHICH ONE
// (TRACE-02b, 2026-09-07).
//
// Dave, the day after TRACE-02 gave Today's rows a step count: "there is no
// trace of events or steps (for tasks) anywhere in the app." He lives on
// Life > Tasks, and that row answered Start on every open task, because
// onStart is passed there unconditionally (TasksPage.tsx:740). A task
// carrying a five item checklist rendered byte-identical to a task carrying
// nothing.
//
// Ruled: a task with an unfinished checklist shows its count instead of
// Start. "2 of 5" is a task he has already begun and Start offers to begin
// it; where he is in the list is the more useful fact, and the move he wants
// is the row tap, which did not change. That reads contract 4.1 literally
// rather than bending it ("a step count, used only where no action applies"):
// for a task underway, the Start action does not apply.
//
// Measured in chromium at 390x844 against the built app, on Life > Tasks with
// the checklist seeded through the task sheet. Before, every open row:
// BUTTON.pill-act "Start", 61.98px wide, rgb(255,43,60), 13px/700, row 59.80.
// After, the part-done row: SPAN.tr-steps "2 of 5", 40.14px, rgba(235,235,245,
// 0.82), 12.5px/600, tabular-nums, row 59.80 unchanged. The fully ticked row
// and the row with no checklist kept "Start" to the pixel.
//
// Two things can break this later and both are held here: something putting a
// second child in the slot (lint rule 7), and something restoring Start over
// an unfinished checklist.
describe("a task underway shows its count, not Start, and the slot stays one child (TRACE-02b, 2026-09-07)", () => {
  const PAGE = read(join(SRC, "tasks/screens/TasksPage.tsx"));

  // The right slot's whole expression, read by balancing braces rather than
  // by a regex: the chain runs to five lines and carries JSX with its own
  // braces in every arm.
  const slot = (() => {
    const at = PAGE.indexOf("{selecting ? null :");
    let depth = 0;
    for (let i = at; i >= 0 && i < PAGE.length; i++) {
      if (PAGE[i] === "{") depth++;
      else if (PAGE[i] === "}" && --depth === 0) return PAGE.slice(at, i + 1);
    }
    return "";
  })();

  it("the slot's chain is where the row keeps it", () => {
    expect(slot, "the right slot is one expression on the task row").toBeTruthy();
  });

  it("an unfinished checklist is what earns the slot, and a finished one hands it back", () => {
    // The predicate the row branches on, exercised rather than read. A fully
    // ticked list is not underway: the sheet makes the same turn at the same
    // moment, dropping the item talk for Close Task (TaskSheet.tsx:359).
    const list = (done: number, total: number) =>
      ({ steps: Array.from({ length: total }, (_, i) => ({ text: "item " + i, done: i < done })) }) as TaskData;
    expect(hasUnfinishedSteps(stepsOf(list(0, 0))), "no checklist: Start").toBe(false);
    expect(hasUnfinishedSteps(stepsOf(list(0, 5))), "nothing ticked yet: the count").toBe(true);
    expect(hasUnfinishedSteps(stepsOf(list(2, 5))), "part done: the count").toBe(true);
    expect(hasUnfinishedSteps(stepsOf(list(5, 5))), "every item done: Start returns").toBe(false);
    expect(stepsOf(list(2, 5))).toEqual({ done: 2, total: 5 });
    // No checklist field at all is the same answer as an empty one.
    expect(hasUnfinishedSteps(stepsOf({} as TaskData))).toBe(false);
  });

  it("the precedence is the quiet verb, then the count, then the date", () => {
    // AMENDED (Dave 2026-10-05, locked: clean rows, no pills). Start and a caller's Do It / Drop pill left the row;
    // they are the swipe, the sheet and the long-press menu. What the slot holds now, in order of claim: the row's one
    // quiet verb once its moment has come (RowCtxAction, text only, the same verb as the swipe), then the count of a
    // task already underway, then, for a caller with no Start, the urgency label. The count still beats the date.
    // AMENDED 2026-10-09 (Dave, the pass-off, item 16: "Subtask count ('1 of 5') moves to the title line"). The count left
    // this slot for the title line, beside the name it counts; the slot keeps the quiet verb, then the urgency label. The
    // count's own rule is unchanged: only an unfinished list earns it, and a done row says nothing.
    const order = ["RowCtxAction", "URGENCY_CLASS"];
    let last = -1;
    for (const mark of order) {
      const at = slot.indexOf(mark);
      expect(at, mark + " is in the slot's chain").toBeGreaterThan(-1);
      expect(at, mark + " comes after " + (order[order.indexOf(mark) - 1] ?? "the top")).toBeGreaterThan(last);
      last = at;
    }
    expect(slot, "the count is not in the trailing slot").not.toMatch(/StepCount|hasUnfinishedSteps/);
    // A done row says nothing on its title line either, the count included.
    expect(PAGE).toMatch(/const showSteps = !selecting && !shownDone && hasUnfinishedSteps\(steps\);/);
    expect(PAGE, "the count sits on the title line, after the name")
      .toMatch(/showSteps \? \([\s\S]*?<div className="task-line1">\s*<span className="task-name">\{title\}<\/span>\s*(?:\{isHigh\(item\) && <PriorityFlag \/>\}\s*)?<StepCount \{\.\.\.steps\} \/>/);
    // And no pill came back: nothing in the slot is a capsule.
    expect(slot, "no capsule in the right slot").not.toMatch(/pill-act|row-act|btn-sm|onStart\(item\.id\)|action\.onClick/);
  });

  it("the slot is the quiet verb and exactly one of the count or the date", () => {
    // Lint rule 7, right-slot arity, restated for the new slot. Two elements, one fragment: the quiet verb
    // (RowCtxAction), then the urgency span. No wrapper, no list. (AMENDED 2026-10-09: the StepCount arm moved to the
    // title line, Dave's item 16.)
    const opens = slot.match(/<[A-Za-z]+/g) ?? [];
    expect(opens, "RowCtxAction and the urgency span").toEqual(["<RowCtxAction", "<span"]);
    expect(slot.match(/<>/g)?.length ?? 0, "one fragment: the verb and the one thing after it").toBe(1);
    expect(slot, "no keyed fragment smuggling more in").not.toMatch(/<React\.Fragment/);
    expect(slot, "and nothing mapped into it").not.toMatch(/\.map\(/);
  });

  it("the count has one definition and both surfaces use it", () => {
    // Section 0: no screen defines its own version of a shared component.
    // The markup lives in shared/StepCount and nowhere else, so Today and
    // Tasks cannot drift apart on the treatment ruled in section 5.
    const handRolled = COMPONENTS
      .filter((f) => !f.endsWith("shared/StepCount.tsx"))
      .filter((f) => /className="tr-steps"/.test(read(f)))
      .map(rel);
    expect(handRolled).toEqual([]);
    for (const f of ["tasks/screens/TasksPage.tsx", "today/TodayPage.tsx"]) {
      expect(read(join(SRC, f)), rel(join(SRC, f)) + " uses the shared count")
        .toMatch(/from "[./]*shared\/StepCount"/);
    }
  });
});

// A CARD THAT ASKS YOU TO ACCEPT A FACT SHOWS THE FACT AND ITS RECEIPT
// (2026-09-07, measured off the shipped build at 390x844).
//
// The offer card is the only door into the genome: JARVIS proposes, and the
// tap on Remember This is what writes a sentence that then rides every AI
// prompt for good. Twice in two days that card destroyed the thing it was
// asking about. First the shredded-sub latch DROPPED the evidence line
// entirely, so the claim stood with no receipt. Turning the uniform height
// off put the line back and the right slot's capsule then took 139px of a
// 326px row, leaving 133px, and both halves came out as
// "You train between 5 P..." over "14 Sessions there, out of yo...".
//
// So the words get the width and the verb goes underneath. This law is not
// about a pixel: it is that a person is never asked to agree to a claim about
// himself with the claim or its evidence cut in half.
describe("an offer card never clips the claim or its receipt (2026-09-07)", () => {
  const CARD = read(join(SRC, "today/NoticeCard.tsx"));
  const SUGG = read(join(SRC, "today/TodaySuggestions.tsx"));

  it("both cards that ask him to remember something stack, and neither is clamped", () => {
    // Two mounts carry an accept: the pattern/routine offer and the day's
    // extra moments. Both must opt out of the uniform clamp AND stack, since
    // either alone leaves one of the two lines shredded.
    const offers = SUGG.split("<NoticeCard").filter((b) => /Remember This|Still True|Add to Routine/.test(b));
    expect(offers.length, "expected the two accept mounts").toBeGreaterThanOrEqual(2);
    for (const o of offers) {
      expect(o, "an offer card must not wear the uniform clamp").toMatch(/uniform=\{false\}/);
      expect(o, "an offer card puts its verb under the words").toMatch(/\bstack\b/);
    }
  });

  it("stacking moves the action out of the right slot, it does not add a second one", () => {
    // Contract lint rule 7 is the right slot's arity. A stacked card must
    // render the capsule below INSTEAD of beside, never as well as.
    // 2026-09-12: the same arity holds for an expanded row with two verbs
    // (twoVerbs): both move to the verbs line and the slot goes empty, so
    // the guard on the slot carries that clause too.
    // AMENDED 2026-10-05 (the Ready to Send rows): a card drawn as a row (`asRow`, verbRow) draws no capsule at all.
    expect(CARD).toMatch(/action && !stack && !twoVerbs && !verbRow \?/);
    expect(CARD).toMatch(/action && stack &&/);
    expect(CARD, "the verbs line carries the primary only when the slot does not").toMatch(/twoVerbs && alt &&[\s\S]{0,1600}action && !stack &&/);
  });

  it("a stacked card unclamps both lines", () => {
    const CSS_ = read(join(SRC, "styles/components.css"));
    const rule = /\.notice-card-stack \.conn-name,\s*\.notice-card-stack \.conn-meta \{([^}]*)\}/.exec(CSS_);
    expect(rule, "the stacked card needs its own unclamp").toBeTruthy();
    expect(rule![1]).toMatch(/-webkit-line-clamp:\s*none/);
    expect(rule![1]).toMatch(/white-space:\s*normal/);
  });

  it("the stacked capsule still meets the tap minimum", () => {
    const CSS_ = read(join(SRC, "styles/components.css"));
    expect(CSS_).toMatch(/\.notice-stack \.pill-act \{[^{}]*min-height:\s*var\(--tap-min\)/);
  });

  it("no other notice moved: stack is off unless a producer asks", () => {
    expect(CARD).toMatch(/stack = false/);
  });
});

// THE TWO-TIER INK RAMP (Dave 2026-09-14, the writing brief's Appendix A,
// conflict 1, ruled from the preview harness across Today, Life and Notes).
// Four ink levels collapse to two: --tx-2 and --tx-3 are one secondary value
// and --tx-4 is structure only (dotted leaders, empty rings, chevrons,
// hairlines). The one thing the token change cannot do on its own is stop a
// rule from painting words in the structure grey, so this holds it: no
// rule in any stylesheet sets color to --tx-4, apart from the two glyph
// separators drawn as ::before content, which are structure.
//
// AMENDED 2026-09-26 (the lead, sweep round 3: a meta line whose job is to
// show every fact wraps, and its dot rides at the END of a fact so no
// wrapped line opens on a separator): that dot is the third glyph
// separator, drawn as ::after content, and it takes the structure grey like
// the other two. It is exempt by its exact selector, as they are. What the
// law guards is unchanged, and it now also holds the exemption to its
// reason: an exempt selector must itself draw a glyph (a non-empty
// `content` string), so words cannot hide behind a separator's selector.
describe("LAW: the structure ink never colours text (2026-09-14)", () => {
  it("no stylesheet rule sets color to --tx-4, apart from the glyph separators", () => {
    // 2026-10-05 (D7): the wrapped facts line's separator is the LEADING dot of the fact after it (clipped at a line start), so
    // its glyph rule moved from the trailing ::after to ::before.
    const GLYPHS = new Set([".r-cue::before", ".fact + .fact::before", ".conn-meta:not(.facts) > .fact + .fact::before"]);
    const bad: string[] = [];
    for (const f of ["jarvis-design-system.css", "uniformity.css", "components.css", "ruled.css", "mail-rows.css", "editor.css"]) {
      const css = read(SRC + "/styles/" + f).replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const sel = m[1]!.replace(/\s+/g, " ").trim();
        if (!/(^|[^-\w])color:\s*var\(--tx-4\)/.test(m[2]!)) continue;
        if (GLYPHS.has(sel) && /(^|[;\s])content:\s*"[^"]+"/.test(m[2]!)) continue;
        bad.push(f + ": " + sel);
      }
    }
    expect(bad, "words on the structure grey; use --tx-2").toEqual([]);
  });

  it("the tokens themselves are two tiers in both themes", () => {
    const css = read(SRC + "/styles/jarvis-design-system.css");
    const pick = (block: string, name: string) => new RegExp(name + ":\\s*([^;]+);").exec(block)?.[1]?.trim();
    const blockOf = (theme: string) => new RegExp("\\[data-theme=\"" + theme + "\"\\]\\s*\\{([\\s\\S]*?)\\n\\}").exec(css.replace(/\/\*[\s\S]*?\*\//g, ""))?.[1] ?? "";
    const dark = blockOf("dark");
    const light = blockOf("light");
    for (const [name, block] of [["dark", dark], ["light", light]] as const) {
      // AMENDED 2026-10-05 (Dave, the warm neutrals): light keeps three text
      // tiers (#1F1A16, #4A423A, #5E554C); dark keeps one secondary value.
      if (name === "dark") expect(pick(block, "--tx-2"), name + " secondary is one value").toBe(pick(block, "--tx-3"));
      else expect(pick(block, "--tx-3"), "light quiet labels are #5E554C").toBe("#5E554C");
      expect(pick(block, "--tx-4"), name + " structure is a solid grey").toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});

// LAW: NO BUTTON IS DRAWN THAT CANNOT ACT (button audit, 2026-09-16).
//
// Dave, on Today: "All buttons need to do something THAT ACTUALLY helps. If
// not, just don't put a button." The audit that followed swept all 1,660
// handler sites in the app. It found no visible button whose handler was
// unwired, which is the good news; what it did find was three ways one could
// become unwired without anything failing, and this is the fence around each.
describe("LAW: no button is drawn that cannot act", () => {
  // 1. A TOAST CAPSULE NEEDS SOMETHING TO RUN. actionLabel and onAction are
  //    two independent optionals on ToastState, so a label with no handler
  //    type-checks. Both readers of the pair must require both.
  it("a toast action is a label AND a handler, at both places that read it", () => {
    const store = read(join(SRC, "shared/toast.ts"));
    expect(store, "the store does not count a bare label as an action")
      .toMatch(/hasAction[^\n]*!!t\?\.actionLabel && !!t\?\.onAction/);
    const host = read(join(SRC, "shared/ToastHost.tsx"));
    expect(host, "and the host does not draw a capsule for one")
      .toMatch(/\{t\.actionLabel && t\.onAction &&/);
  });

  // 2. THE SWIPE REVEAL'S DELETE IS NOT OPTIONAL IN PRACTICE. TaskRow's
  //    Snooze renders only where the caller can honour it (`snoozable` reads
  //    !!onSnooze) but Delete is drawn unconditionally, and .task-snooze is
  //    pinned at right:88px on the assumption Delete holds the slot beside
  //    it. So the reveal is only honest while every consumer passes
  //    onDelete. All three do today; this fails the moment one stops.
  it("every row that can reveal Delete is given something to delete with", () => {
    const rowFile = read(join(SRC, "tasks/screens/TasksPage.tsx"));
    expect(rowFile, "Delete is still drawn unconditionally").toMatch(/className="task-del"[^\n]*onDelete\?\./);
    for (const f of ["tasks/screens/TasksPage.tsx", "brain/CategoryDetail.tsx", "money/MoneyFlow.tsx"]) {
      const src = read(join(SRC, f));
      const uses = (src.match(/<TaskRow\b/g) ?? []).length;
      const gives = (src.match(/onDelete=\{/g) ?? []).length;
      expect(uses, f + " still renders the swipeable row").toBeGreaterThan(0);
      expect(gives, f + " draws a Delete it cannot honour").toBeGreaterThanOrEqual(uses);
    }
    // Today's rows are a DIFFERENT TaskRow, local to TodayPage, with no
    // swipe and no Delete. If that ever becomes the shared one, it joins the
    // list above.
    expect(read(join(SRC, "today/TodayPage.tsx")), "Today still has its own row")
      .toMatch(/^function TaskRow\(\{ t, u,/m);
  });

  // 3. NOTHING KEEPS KEYBOARD HANDLING FOR A CALLER THAT DOES NOT EXIST.
  //    InlineEdit carried onEnter, onEmptyBackspace and onTransform for a
  //    block-canvas note editor this app replaced with DocEditor. A third of
  //    its key handling could not run.
  it("InlineEdit keeps no canvas hooks, now that there is no canvas", () => {
    const src = read(join(SRC, "shared/InlineEdit.tsx"));
    for (const hook of ["onEnter", "onEmptyBackspace", "onTransform"]) {
      expect(src.replace(/\/\/[^\n]*/g, ""), hook + " must stay gone").not.toContain(hook);
    }
  });
});

// LAW: A SEAM IS WIRED OR IT IS GONE (button audit follow-up, 2026-09-16).
//
// The sweep found four handler props that were declared, guarded and never
// passed: code written to make something tappable, unreachable because no
// caller handed over the handler. Dave's call, from the audit page: wire the
// three that were worth having, delete the one that was not. Each of these
// pins the decision so the seam cannot quietly reopen.
describe("LAW: a seam is wired or it is gone", () => {
  it("a decision's source row is a door, and only where the shell can land", () => {
    const flow = read(join(SRC, "decisions/DecisionsFlow.tsx"));
    // Chat and manual decisions have nowhere to go, so they stay plain facts:
    // a door onto nothing is the same bug in the other costume.
    expect(flow, "only routable kinds open").toMatch(/SOURCE_ROUTE[^\n]*=\s*\{\s*note:\s*"note",\s*email:\s*"email"\s*\}/);
    expect(flow, "and the row gates on that map").toMatch(/onOpenSource && d\.source\.entityId && SOURCE_ROUTE\[d\.source\.kind\]/);
    const brain = read(join(SRC, "brain/BrainFlow.tsx"));
    expect(brain, "the shell's own router is what it gets").toMatch(/<DecisionsFlow[\s\S]{0,300}?onOpenSource=\{onOpenEntity\}/);
  });

  it("an event's provenance line opens its source on both surfaces", () => {
    const page = read(join(SRC, "schedule/screens/EventDetailPage.tsx"));
    // The house opener, not a fifth hand-written map (shared/openSource.ts).
    expect(page, "it takes the shared opener").toMatch(/openSourceFor\?:\s*\(source: Source\)/);
    expect(page, "and reads it through Provenance").toMatch(/openSourceFor \? \{ onOpen: openSourceFor\(prov\) \}/);
    expect(page, "the old unwired seam is gone").not.toMatch(/onOpenSource\?:/);
    for (const f of ["schedule/ScheduleFlow.tsx", "today/TodayFlow.tsx"]) {
      expect(read(join(SRC, f)), f + " hands the event page an opener")
        .toMatch(/<EventDetailPage[\s\S]{0,900}?openSourceFor=\{openSourceFor\}/);
    }
    expect(read(join(SRC, "today/TodayFlow.tsx")), "Today builds it from the same helper")
      .toMatch(/sourceOpener\(onOpenEntity\)/);
  });

  it("a proposed block can be booked one at a time, on Today too", () => {
    const row = read(join(SRC, "schedule/screens/ProposedRow.tsx"));
    expect(row, "the row offers it when a caller can honour it").toMatch(/\{onAccept && <button/);
    const day = read(join(SRC, "today/YourDay.tsx"));
    expect(day, "the top-level row gets it").toMatch(/proposed!\.onAccept \? \{ onAccept:/);
    expect(day, "and so does the row nested in a block (now the long-press menu of HeldProposalRow, no pill)").toMatch(/proposed\?\.onAccept \?/);
    const flow = read(join(SRC, "today/TodayFlow.tsx"));
    expect(flow, "Today supplies it").toMatch(/onAccept: \(id: string\) => void acceptOneBlock\(id\)/);
    // One block, committed the same way the whole day is, and undoable.
    expect(flow, "it commits just that block").toMatch(/picks: \[b\.taskId\]/);
    expect(flow, "the guard survives a render").toMatch(/acceptingOne = useRef\(false\)/);
  });

  it("the health flow keeps no event sink nobody fills", () => {
    const src = read(join(SRC, "health/HealthFlow.tsx"));
    expect(src.replace(/\/\/[^\n]*/g, ""), "onEvent must stay gone").not.toContain("onEvent");
  });
});
