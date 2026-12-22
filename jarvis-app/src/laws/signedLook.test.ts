import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { FRAMES, NOT_MOVED, NO_ICON, SETTLED } from "../core/exceptions";
import { LOOK_NOW } from "../core/CorePage";

// THE GATE (HAiGEN-DESIGN-SYSTEM.md, section 9, step 4). Dave signed three parts in the app on 22 December 2026: D3 A, Large Name and a
// Sentence; D4 A, Large Words; D5 B, Line With a Small Icon. A screen that draws its own page head, names a section by hand, or lists
// things with a line that has no mark decided, is refused here, unless core/exceptions.ts names it with a reason. The sentence itself is
// held by the types: PageHeader takes a `lead` or a `hero`, PageHero's `lead` is required, and CoreLine's `mark` has no default.
const SRC = join(process.cwd(), "src");
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n);
  return statSync(p).isDirectory() ? (n === "bench" || n === "testpanel" ? [] : walk(p)) : /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : []; });
const files = walk(SRC).map((f) => ({ name: relative(SRC, f).replace(/\\/g, "/"), code: readFileSync(f, "utf8") }));

export function offSystem(code: string): string[] {
  const src = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  const out: string[] = [];
  if (/className=(?:"|\{")screen[ "]/.test(src) && !/<(PageHeader|LargeTitleNav|CorePage|PageHero)\b|className="core-title/.test(src)) out.push("a screen with no signed page head");
  if (/className="nav-title[^"]*">\s*[^<\s]/.test(src)) out.push("a small centred title in the bar");
  if (/className="nav-large"/.test(src)) out.push("the old large title, with no sentence");
  if (/className="sh2[^"]*"\s+style=/.test(src)) out.push("a section head with its own look");
  return out;
}

/** Rows drawn by hand whose first thing is their words, with no kind icon ahead of them (D5 B). */
export function iconless(code: string): number {
  const src = code.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => m.replace(/[^\n]/g, " "));
  return [...src.matchAll(/className=(?:"row(?: [^"]*)?"|\{"row(?: [^"]*)?"[^}]*\})[^\n]*\n\s*<div className="row-grow[^"]*">/g)].length;
}

describe("the three signed picks hold on every page", () => {
  const excused = new Set([...NOT_MOVED.flatMap((n) => n.files), ...FRAMES]);
  it("the kit's own look is what he signed", () => expect(LOOK_NOW).toEqual({ head: "A", sect: "A", line: "B" }));
  it("no screen is off the system, except the ones named with a reason", () => {
    expect(files.filter((f) => !excused.has(f.name)).flatMap((f) => offSystem(f.code).map((w) => `${f.name}: ${w}`))).toEqual([]);
  });
  it("the list carries nothing stale: every excused screen exists and is still off the system", () => {
    for (const n of NOT_MOVED) for (const name of n.files) {
      const f = files.find((x) => x.name === name);
      expect(f, name).toBeTruthy();
      expect(offSystem(f!.code).length, `${name} is on the system now, so take it off the list`).toBeGreaterThan(0);
    }
    for (const n of [...NOT_MOVED.map((x) => x.why), ...SETTLED.map((x) => x.rests)]) expect(n.length).toBeGreaterThan(10);
  });
  it("every hand-drawn row leads with its kind's small icon, except the counted ones, and no file may gain one", () => {
    const now = Object.fromEntries(files.map((f) => [f.name, iconless(f.code)] as const).filter(([, n]) => n > 0));
    expect(now, "a new row needs <KindGlyph kind=... />; a file that lost one takes its number down in core/exceptions.ts").toEqual(NO_ICON);
  });
  it("a planted row with no icon is counted, and the same row with one is not", () => {
    const row = (mark: string) => `<div {...pressable(open)} className="row" key={p.id}>\n${mark}  <div className="row-grow">\n <div className="conn-name">Rex</div></div></div>`;
    expect(iconless(row(""))).toBe(1);
    expect(iconless(row(`<KindGlyph kind="person" />\n`))).toBe(0);
  });
  it("a planted page off the system is refused, on each part", () => {
    expect(offSystem(`<div className="screen ruled"><div className="my-title">Pets</div></div>`)).toEqual(["a screen with no signed page head"]);
    expect(offSystem(`<div className="screen"><div className="nav-title">Pets</div><PageHero title="Pets" lead="Yours." /></div>`)).toEqual(["a small centred title in the bar"]);
    expect(offSystem(`<div className="screen"><div className="nav-large">Pets</div><PageHero title="Pets" lead="Yours." /></div>`)).toEqual(["the old large title, with no sentence"]);
    expect(offSystem(`<PageHeader title="Pets" lead="Yours." /><div className="sh2" style={{ fontSize: 11 }}>Dogs</div>`)).toEqual(["a section head with its own look"]);
    expect(offSystem(`<div className="screen ruled"><PageHeader title="Pets" lead="Yours." /><div className="sh2"><span className="t">Dogs</span></div></div>`)).toEqual([]);
  });
});
