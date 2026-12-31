import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// EVERY POP-UP CLOSES TWO WAYS (Dave, 28 December 2026: a basic action is in sight, and never only behind a swipe; the team's check of 22 and
// 31 December 2026). A sheet draws the handle or the bar it is pulled down by (shared/useTouchMoves.ts), and a button that says the way out.
// A sheet whose way out is in other words is named here with those words.
const OWN_WORDS: Record<string, RegExp> = {
  "email/MessageScreen.tsx": /<BackPill label=\{EMAIL_TITLE\} onClick=\{onBack\}/,
  "tasks/screens/ContextPromptSheet.tsx": /Continue Anyway<\/button>/,
  "notes/screens/AISheet.tsx": /onClick={onClose}>Keep Original<\/button>/,
  "schedule/screens/OverlapSheet.tsx": /onClick={onKeepBoth}>Keep Both<\/button>/,
};
const TOP = /className="(sheet-handle|sheet-bar|opt-bar)"|<(DoneBar|SheetBar)\b/;
const OUT = /<(DoneBar|SheetBar)\b|className="(sheet-bar-cancel|cancel|opt-done)"|>\s*(Cancel|Close|Done|Not Now|Skip)\s*<|\{dismissLabel \?\? "Cancel"\}|: "Cancel"\}|\{(DONE|CANCEL(_LABEL)?)\}/;
const SRC = join(__dirname, "..");
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$|^bench\//.test(f));
/** Each sheet in a file, from its scrim to the next one or the end of its component. */
const sheets = files.flatMap((f) => {
  const parts = readFileSync(join(SRC, f), "utf8").split('className="sheet-scrim"').slice(1);
  return parts.map((p, i) => ({ f, i, body: p.split(/\n(?:export )?(?:default )?function /)[0]! }));
});

describe("law: every pop-up closes by a pull and by a button", () => {
  it("finds the sheets", () => { expect(sheets.length).toBeGreaterThan(70); });
  it("draws what it is pulled down by", () => { expect(sheets.filter((s) => !TOP.test(s.body)).map((s) => `${s.f} #${s.i + 1}`)).toEqual([]); });
  it("says the way out", () => { expect(sheets.filter((s) => !(OWN_WORDS[s.f] ?? OUT).test(s.body)).map((s) => `${s.f} #${s.i + 1}`)).toEqual([]); });
});
