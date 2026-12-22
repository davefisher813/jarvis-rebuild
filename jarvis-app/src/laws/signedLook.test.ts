import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error a plain node tool, shared with the build
import { gate, refuse } from "../../tools/catalog-gate.mjs";
import * as reg from "../core/exceptions";
import { ORDERS } from "../core/orders";
import { LOOK_NOW } from "../core/CorePage";
import { PICKS, orderWords, scopeOf } from "../picks/catalog";

// THE GATE (HAiGEN-DESIGN-SYSTEM.md, section 9, step 4). Dave signed three parts in the app on 22 December 2026: D3 A, Large Name and a
// Sentence; D4 A, Large Words; D5 B, Line With a Small Icon. core/orders.ts holds those orders, the kit draws them, and tools/catalog-gate.mjs
// reads every component as code and refuses what is off them, here and in every build. Each pick has pages planted against it below.
const none = { NOT_MOVED: [], FRAMES: [], IN_CARD: {}, NOT_A_THING: {} };
const off = (code: string, r: object = none, name = "pets/Pets.tsx"): string[] =>
  (refuse(name, `const X = () => <>${code}</>;`, r) as { pick: string; what: string }[]).map((b) => `${b.pick} ${b.what}`);
const HEAD = `<PageHeader title="Pets" lead="Yours." />`;

describe("the signed picks are orders, and the app is built from them", () => {
  it("every order is one of his choices, in the words he signed, and the kit draws exactly those", () => {
    expect(ORDERS.map((o) => o.scope)).toEqual(PICKS.map(scopeOf));
    for (const p of PICKS) {
      const o = ORDERS.find((x) => x.scope === scopeOf(p))!;
      expect(o.words).toBe(orderWords(p, o.option, ""));
      expect(o.source).toContain(`design-picks:${p.id}:${o.option}@`);
      expect(LOOK_NOW[p.part]).toBe(o.option);
    }
  });
  it("every page is on them, or named with its reason", async () => {
    expect((await gate()).bad).toEqual([]);
  });
  it("every excused screen exists and has a reason", () => {
    for (const n of [...reg.NOT_MOVED.flatMap((x) => x.files), ...reg.FRAMES]) expect(existsSync(join(process.cwd(), "src", n)), n).toBe(true);
    for (const n of [...reg.NOT_MOVED.map((x) => x.why), ...reg.SETTLED.map((x) => x.rests), ...Object.values(reg.NOT_A_THING_WHY)]) expect(n.length).toBeGreaterThan(10);
  });
  it("the build runs the gate first, so a page off the system cannot ship", () => {
    expect(JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")).scripts.build).toMatch(/^node tools\/catalog-gate\.mjs && vite build$/);
  });
});

describe("planted pages the gate must refuse", () => {
  it("D3: a screen with no large name and sentence, even beside a good one in the same file", () => {
    const what = "d3 a screen that opens without its name large and one sentence";
    expect(off(`<div className="screen ruled"><div className="my-title">Pets</div></div>`)).toEqual([what]);
    expect(off(`<div className="screen">${HEAD}</div><div className={"screen " + cls}><b>Dogs</b></div>`)).toEqual([what]);
    expect(off(`<div className="screen">${HEAD}<div className="nav-title">Pets</div></div>`)).toEqual(["d3 a small centred title in the bar"]);
    expect(off(`<div className="screen">${HEAD}<div className="nav-large">Pets</div></div>`)).toEqual(["d3 the old large title, with no sentence"]);
  });
  it("D4: a section in small capitals, or with its own look", () => {
    expect(off(`<div className="grp"><div className="eyebrow">Dogs</div></div>`)).toEqual(["d4 a section named in small capitals: Dogs"]);
    expect(off(`<div className="sh2" style={{ fontSize: 11 }}>Dogs</div>`)).toEqual(["d4 a section head with its own look"]);
  });
  it("D5: a line with no icon, drawn by hand, by the kit, from a list or on one line of code", () => {
    const no = (w: string) => [`d5 a line with no icon for its kind: ${w}`];
    // A shape the gate has never seen is refused, not taken for an icon (it was, until a planted page showed it).
    expect(off('<div className="row"><span className="new-text">Milk</span></div>')).toEqual(no('<span className="new-text">Milk</span>'));
    expect(off(`<div className="row" key={p.id}><div className="row-grow"><div className="conn-name">Rex</div></div></div>`)).toEqual(no("Rex"));
    expect(off(`<button className={"row" + (on ? " on" : "")}><div className="conn-name">Rex</div></button>`)).toEqual(no("Rex"));
    expect(off(`<CoreLine mark={null} title="Rex" />`)).toEqual(no("Rex"));
    expect(off(`{pets.map((p) => <Row key={p.id} label="Rex" chev />)}`)).toEqual(no("Rex"));
    expect(off(`{pets.map((p) => <div className="row" key={p.id}><div className="conn-name">Rex</div><Switch on /></div>)}`)).toEqual(no("Rex"));
  });
  it("a page on the system passes, and a setting is not a thing", () => {
    expect(off(`<div className="screen ruled">${HEAD}<div className="sh2"><span className="t">Dogs</span></div>
      <div className="row"><KindGlyph kind="person" /><div className="row-grow"><div className="conn-name">Rex</div></div></div>
      <div className="row"><div className="conn-name">Barking</div><Switch on /></div></div>`)).toEqual([]);
  });
  it("a reason named for one line covers that line once, and a stale reason is refused too", () => {
    const row = `<div className="row"><div className="conn-name">Try Again</div></div>`;
    const r = { ...none, NOT_A_THING: { "pets/Pets.tsx": { action: ["Try Again"] } } };
    expect(off(row, r)).toEqual([]);
    expect(off(row + row, r)).toEqual(["d5 a line with no icon for its kind: Try Again"]);
    expect(off("", r)).toEqual(["d5 named in the registry but no longer there: Try Again"]);
  });
});
