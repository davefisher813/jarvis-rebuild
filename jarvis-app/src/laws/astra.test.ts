import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { posix } from "node:path";
import { detectDecision } from "../chat/answers";

// THE ASTRA LAWS (Dave's picks, 2026-09-12; Build Master section 7, items 3
// to 5). Three rules the approved harness draws by, written as tests the
// same session the primitives landed, so a row built next week cannot drift
// from the row he approved.
//
// Each of these was proven to bite before it shipped: a violation was
// planted in a scratch component, the law went red, the scratch was deleted.
// The commit message says so.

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
const rel = (f: string) => f.slice(SRC.length + 1);
const COMPONENTS = walk(SRC).filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$/.test(f) && !f.includes("/bench/") && !f.includes("/testpanel/"));
const read = (f: string) => readFileSync(f, "utf8");
const CSS = read(join(SRC, "styles/components.css"));

// A HEALTH SURFACE, for the K.3 exception below. Everything under health/ and
// gym/ renders inside a .health-ruled root, as does any file that sets the
// class itself. HEALTH_BODIES is the short list of shared bodies that carry
// no root of their own because they are rendered INTO one -- HealthBody is
// CategoryDetail's health branch and nothing else ever mounts it. Kept as a
// list rather than guessed at, so adding a body to it is a decision somebody
// makes on purpose.
const HEALTH_BODIES = ["brain/HealthBody.tsx"];
export function isHealthSurface(f: string): boolean {
  const r = rel(f);
  return r.startsWith("health/") || r.startsWith("gym/") || HEALTH_BODIES.includes(r) || read(f).includes("health-ruled");
}

// The state words, G5. Closed: a new one is a ruling, added here on purpose.
export const STATE_WORDS = [
  // Dave, haigen.system.20261220.1 #7. Proposed and booked times both carry text labels.
  "BOOKED",
  "FIXED", "FOCUS", "PROTECTED", "FLEXIBLE", "PROPOSED", "LIVE", "COMPLETED",
  "KNOWN", "LEARNED", "WATCHING", "NEEDS CONFIRMATION", "FADING", "RULE",
  // 2026-09-16, when the gym's rows came onto the house anatomy (Dave: "it's
  // not consistent throughout. Uniform everything"). Both were already drawn
  // as states -- a skipped lift in amber, an untouched one in a hollow ring
  // (his 2026-09-10 ruling) -- in capsules this one screen invented. They are
  // states by any reading: what the row IS, not what it measured. Healthskin
  // law 2 was right to refuse them as data hues, which is how they got here.
  "SKIPPED", "TO DO",
  // 2026-10-16 (Dave's approved mockup board, screen 5): a hit goal says Done on the exercise page's goal row, in the
  // key's green. A state by any reading, and the board's own word for it.
  "DONE",
];

describe("ASTRA: the primitives exist under the harness's own names", () => {
  it("components.css draws .facts, .fact variants, .row-star, .why and .dring", () => {
    // .fact.sky went on 2026-09-21 with the headliner's lineage line, its
    // only user (Dave: "get rid of the blue subtext"). A variant nothing
    // renders is a colour waiting to be reached for by accident.
    //
    // AMENDED 2026-09-26 (§AM, handoff #606): .fact.purp left the required
    // list and joined .fact.sky among the retired. Purple is not in the
    // Colour Key, so a purple fact is a colour with no meaning; its call
    // sites moved to the key's own variants first (done and learned went
    // green, a promise amber, a count with no state white, a date small
    // caps). The rest of the list is unchanged.
    for (const sel of [".facts {", ".fact + .fact::before", ".fact.warn", ".fact.good", ".fact.red", ".fact.cat", ".fact.st", ".row-star {", ".row-star.on", ".why {", ".dring {"]) {
      expect(CSS, sel + " is missing").toContain(sel);
    }
    // AMENDED 2026-09-26 (§AM, round-1 review): the two retired variants
    // are looked for in ALL SIX sheets, not only this one. The catalog says
    // this law fails if either returns, and ruled.css is where the fact
    // variants scoped to a surface already live, so a rule planted there
    // passed. Comments are stripped, so a sentence that names a retired
    // variant to explain its retirement is not a rule; the boundary keeps a
    // longer class that merely starts with the same letters out of it.
    const ALLCSS = ["components.css", "ruled.css", "jarvis-design-system.css", "uniformity.css", "editor.css", "mail-rows.css"]
      .map((f) => read(join(SRC, "styles", f))).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(ALLCSS, "and the one that lost its last user is gone").not.toMatch(/\.fact\.sky(?![\w-])/);
    expect(ALLCSS, "purple is not in the Colour Key").not.toMatch(/\.fact\.purp(?![\w-])/);
  });

  // THE OTHER DIRECTION (2026-09-22). The law above checks that a retired
  // variant leaves the STYLESHEET. Nothing checked that it left the MARKUP,
  // and .fact.sky proved why that matters: the rule was deleted on
  // 2026-09-21 with the blue subtext, and five call sites kept the class for
  // a day. They did not break, they went GREY -- "3 projects", "Up Next",
  // "Peak 9 to 11", the relationship on a person, "Next: ..." -- each one a
  // second plain grey on a line that had already spent its one (§AK). A
  // variant that paints nothing is the most expensive kind of dead code
  // here, because the screen still looks finished.
  it("every fact variant the app renders has a rule somewhere", () => {
    const sheets = ["components.css", "ruled.css", "jarvis-design-system.css", "uniformity.css"]
      .map((f) => read(join(SRC, "styles", f))).join("\n");
    // The layout and wrapping helpers: real classes that ride on a .fact and
    // are not colour variants, so they need no `.fact.<x>` rule of their own.
    const STRUCTURAL = new Set(["st", "cd", "fw", "truncate", "grow", "shrink", "nowrap"]);
    const missing: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      for (const m of src.matchAll(/className=(?:"|\{")fact((?: [a-z][a-z0-9-]*)+)"/g)) {
        const vs = m[1]!.trim().split(/\s+/);
        // A variant may be styled by the WHOLE chain rather than on its own:
        // "fact st gray" is .fact.st.gray, and there is no .fact.gray.
        if (sheets.includes(".fact" + vs.map((v) => "." + v).join(""))) continue;
        for (const v of vs) {
          if (STRUCTURAL.has(v)) continue;
          // Either a colour variant (.fact.<v>) or a class that styles it on
          // its own (.<v> as a rule of its own).
          if (sheets.includes(".fact." + v) || new RegExp("(^|[\\s,])\\." + v + "(?![\\w-])", "m").test(sheets)) continue;
          missing.push(`${rel(f)}: "fact ${v}" has no rule`);
        }
      }
    }
    expect([...new Set(missing)], "a variant with no rule paints a second grey, silently").toEqual([]);
  });

  it("the state word is small caps from CSS, never a filled pill", () => {
    const st = CSS.match(/\.fact\.st\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(st).toMatch(/text-transform:\s*uppercase/);
    expect(st).not.toMatch(/background/);
    expect(st).not.toMatch(/border-radius/);
  });
});

// R.1 amended: .row-star is a leading element and not the row's control.
// The row's one control stays in the trailing slot; a star anywhere after
// the title is the star pretending to be one.
describe("ASTRA law 3: the Remember star leads the row and is never its control", () => {
  it("every .row-star sits before the row's title, never in the trailing slot", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      // The glyph's own definitions are not rows.
      if (rel(f) === "shared/RowStar.tsx" || rel(f) === "shared/EntityStar.tsx") continue;
      const src = read(f);
      // Push D: the glyph ships as shared/RowStar.tsx (the marker) and, from
      // Push E, shared/EntityStar.tsx (the tap), so either component tag
      // counts as the star exactly as the literal class does.
      const STAR = /row-star|<RowStar\b|<EntityStar\b/g;
      let hit = STAR.exec(src);
      let i = hit ? hit.index : -1;
      while (i !== -1) {
        // The row this star belongs to is the nearest row opener before it.
        const before = src.slice(0, i);
        // A row opens as .row, or as one of the named row anatomies that
        // carry their own class (a task row, a schedule row, a mail row, a
        // library row).
        const rowAt = Math.max(
          before.lastIndexOf('className="row'), before.lastIndexOf('className={"row'), before.lastIndexOf('className={`row'),
          before.lastIndexOf('className={"task-row'), before.lastIndexOf('className="task-row'),
          before.lastIndexOf('className={"sched-row'), before.lastIndexOf('className="lib-row'), before.lastIndexOf('className={"lib-row'),
          before.lastIndexOf('className="chat-prov'),
        );
        const between = rowAt === -1 ? before.slice(-400) : before.slice(rowAt);
        if (rowAt === -1) bad.push(`${rel(f)}: a row-star outside any row`);
        else if (/row-grow|conn-name|pill-act|className="cap\b|row-r\b/.test(between)) bad.push(`${rel(f)}: a row-star after the title or in the trailing slot`);
        hit = STAR.exec(src);
        i = hit ? hit.index : -1;
      }
    }
    expect(bad).toEqual([]);
  });
});

// K.3 extended: one coloured fact per .facts line. .fact.st and .fact.cat
// carry their own colour by rule and do not count.
//
// HEALTH IS THE EXCEPTION (Health R7, Dave's ruling 2026-09-10, written down
// 2026-09-12). A health row shows six readings at once -- 48 min, 14 sets,
// 185 x 5, 1 PR -- and the activity ramp exists precisely so those read apart
// at a glance; one hue per line would put five of them back in grey and undo
// the thing the ramp was added for. So this scan skips health surfaces, and
// laws/healthSkin.test.ts picks them up with the rule that actually binds
// there: a hue may land on a number, a time, a unit or a state word, and
// never on a label or a connective word. The exception is a DIFFERENT law,
// not an absence of one.
describe("ASTRA law 4: at most one coloured fact per .facts line", () => {
  it("no .facts block carries two of warn, good, sky, purp, red", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      if (isHealthSurface(f)) continue;
      const src = read(f);
      const re = /className=(?:"facts"|\{"facts|\{`facts)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        // A .facts line holds spans, so the block ends at the first closing
        // div after it. Good enough to count by, and wrong only in the
        // direction that flags too much, which is the direction a law may err.
        const end = src.indexOf("</div>", m.index);
        const block = src.slice(m.index, end === -1 ? undefined : end);
        const coloured = block.match(/\bfact(?: [a-z]+)* (?:warn|good|sky|purp|red)\b/g) ?? [];
        if (coloured.length > 1) bad.push(`${rel(f)}: ${coloured.length} coloured facts on one line (${coloured.join(", ")})`);
      }
    }
    expect(bad).toEqual([]);
  });
});

// Law 8 (Astra, Push C): the one carve-out of do-not-touch item 2. COMPLETED
// is the clock's answer, derived every render, and no schedule entity grows
// a field to back it. The moment an event carries done, completed or outcome,
// the state word has become a stored claim about what happened, which is the
// thing the carve-out was written to forbid.
describe("ASTRA law 8: COMPLETED is derived from the clock, never stored", () => {
  it("stateWord derives COMPLETED from now and nothing else", () => {
    const src = read(join(SRC, "schedule/stateWord.ts"));
    expect(src).toMatch(/nowMin/);
    expect(src).not.toMatch(/\.(done|completed|outcome)\b/);
  });

  it("no schedule entity carries a done, completed or outcome field", () => {
    const types = read(join(SRC, "schedule/types.ts")).replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(types).not.toMatch(/^\s*(done|completed|outcome)\??:/m);
    // And nothing under schedule/ writes one onto an event.
    const bad: string[] = [];
    for (const f of walk(join(SRC, "schedule")).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))) {
      const s = read(f).replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
      if (/\b(done|completed|outcome)\s*:\s*(true|false|"|new Date)/.test(s) && /ENTITY_EVENT|editEvent|updateEvent|createEvent/.test(s)) bad.push(rel(f));
    }
    expect(bad).toEqual([]);
  });
});

// Law 10 (Astra, Push C): the event vocabulary is closed, and section 5's
// additions are in it by name. The other half, that a rogue text prop never
// reaches a row, is pinned where the mapper lives (events/serverSink.test.ts).
describe("ASTRA law 10: the event vocabulary is closed and named", () => {
  it("section 5's types exist and the schema version says so", () => {
    const types = read(join(SRC, "events/types.ts"));
    expect(types).toMatch(/"schedule\.override"/);
    expect(types).toMatch(/EVENT_SCHEMA_VERSION = 2/);
    const sink = read(join(SRC, "events/serverSink.ts"));
    expect(sink).toMatch(/"schedule\.override"/);
    // No event type may carry a text column, and the row shape has none.
    expect(sink).not.toMatch(/^\s*text\??:/m);
  });
});

// Law 6 (Astra, Push I): percent is allowed inside Insights reports only.
// Counts everywhere else. Dave's ruling 2026-09-12 on the two standing
// exceptions: the goal page's dollar ring (C-35, the bar below draws the
// same number) and the gym's percent of a lift max stay.
describe("ASTRA law 6: no percent renders outside review/", () => {
  it("no component outside review/, the goal ring and the gym prints a percent", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const r = rel(f);
      if (r.startsWith("review/") || r.startsWith("gym/") || r === "bigger/GoalDetailPage.tsx") continue;
      const src = read(f).replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/[^\n]*/gm, "");
      src.split("\n").forEach((line, i) => {
        // A rendered percent: an expression or a digit followed by % and then
        // the end of a text run. Layout percents (width, transform) are not
        // rendered text and are left alone.
        if (/width|height|style=|calc\(|inset|translate|scale\(|rotate\(|dasharray|offset|opacity|--pct/.test(line)) return;
        if (/(\}|\d)%(?=[\s<"'`,.)])/.test(line) || /\$\{[^}]*\}%/.test(line)) bad.push(r + ":" + (i + 1));
      });
    }
    expect(bad, "a percent rendered outside a report").toEqual([]);
  });
});

// Law 7 (Astra, Push G): decisions never count, and now the contact card's
// Decided with Them head is under that rule too: a head with a .n beside it
// would be the count the rule exists to forbid.
describe("ASTRA law 7: Decided with Them carries no count", () => {
  it("the contact card's decided head has no number", () => {
    const src = read(join(SRC, "people/screens/PersonDetail.tsx"));
    const at = src.indexOf(">Decided with Them<");
    expect(at).toBeGreaterThan(0);
    // The head element that holds the rendered words, opener to closer.
    const head = src.slice(src.lastIndexOf("<div", at), src.indexOf("</div>", at) + 6);
    expect(head).not.toMatch(/className="n"/);
    expect(head).not.toMatch(/decided\.length/);
  });
});

// Law 9 (Astra, Push E): the auto-capture guard. The chat decision detector
// fires on a user turn and never on an assistant turn, and nothing on the
// chat capture path writes a strand with strength rule: a decision is a
// record, and a rule is only ever stated by the person on purpose.
describe("ASTRA law 9: chat auto-capture is user-only and never makes a rule", () => {
  it("the detector never fires on an assistant turn", () => {
    expect(detectDecision({ role: "assistant", text: "Let's use Stripe instead of Clover" }, null)).toBeNull();
    expect(detectDecision({ role: "assistant", text: "decision: drop Clover" }, { role: "user", text: "Stripe or Clover?" })).toBeNull();
    expect(detectDecision({ role: "user", text: "Let's use Stripe instead of Clover" }, null)?.decision).toBe("Use Stripe instead of Clover");
  });

  it("the chat capture path never writes a rule strand", () => {
    // The reading lives in oneThing.ts since the chat was rebuilt (26 December 2026): it hands back a decision to keep and writes nothing itself.
    const flow = read(join(SRC, "chat/oneThing.ts"));
    const at = flow.indexOf("detectDecision({"), end = flow.indexOf("SOMETHING NEW TO KEEP", at);
    expect(at).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(at);
    const block = flow.slice(at, end);
    expect(block).toContain("capture_decision");
    expect(block).not.toMatch(/strands\.add|strength|"rule"/);
    const answers = read(join(SRC, "chat/answers.ts"));
    expect(answers).not.toMatch(/strength\s*:/);
    expect(answers).not.toMatch(/strands\.add/);
  });
});

// G5: the state words are a closed set. A literal inside a .fact.st is one
// of them or the law fails; a dynamic word comes through stateWord.ts when
// that lands (Push B) and is checked there.
describe("ASTRA law 5: a state word is in the approved set", () => {
  it("every literal .fact.st is in the closed set", () => {
    const bad: string[] = [];
    for (const f of COMPONENTS) {
      const src = read(f);
      const re = /className="fact st[^"]*"[^>]*>([^<{]+)</g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const word = m[1]!.trim().toUpperCase();
        if (!STATE_WORDS.includes(word)) bad.push(`${rel(f)}: "${m[1]!.trim()}" is not a state word`);
      }
    }
    expect(bad).toEqual([]);
  });
});
