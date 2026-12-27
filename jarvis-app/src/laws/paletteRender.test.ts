import {accents,accentRoles,swatches} from "../appearance/accents";
import {contrast} from "../../tools/paletteCss";
import { readFileSync } from "node:fs";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { hex2rgb } from "../../tools/paletteCss";
import { variants } from "../../tools/approvedPalettes";

// Source tests alone cannot see a later glass or sheet selector winning the cascade.
// Read the real import order, then exercise the same DOM across all eight transitions.
const read = (path: string) => readFileSync(path, "utf8");
const sheets = Array.from(read("src/main.tsx").matchAll(/import ["']\.\/(styles\/[^"']+\.css)["']/g), m => m[1]!);
let browser: Browser;
let page: Page;
beforeAll(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent(`<main class="screen ruled">
    <div class="pagehead"><section class="core-hero"><h1 class="core-title">Client</h1><p class="core-lead">Yours.</p></section></div>
    <div class="sh2"><span class="t">Section</span></div>
    <div class="card"><button class="btn btn-primary">Review</button><button class="btn btn-secondary">Cancel</button></div>
    <button class="convo-send">Send</button>
    <div class="quietHome"><div class="approval"><button class="action main">Review</button></div><span class="who ai">HAiGEN</span></div>
    <span class="rest-bar"><span class="rest-bar-fill">Rest</span></span>
    <span class="sbs-cell is-changed">6</span>
    <div class="tab-bar"><button class="tab active">Today</button></div>
    <div class="pad-x"><div class="card list-card-ruled" id="list"><div class="row">Line</div></div></div>
    <div class="sheet-scrim"><div class="card">Sheet</div></div>
  </main>`);
  for (const sheet of sheets) await page.addStyleTag({ content: read("src/" + sheet) });
  await page.addStyleTag({ content: "* { transition: none !important; animation: none !important }" });
}, 30000);
afterAll(async () => { await browser?.close(); });

for (const { id, name, mode, m, declarations } of variants) {
  it(name + " renders the approved roles across shared surfaces", async () => {
    const checks: Record<string, string[]> = {
      body: [m.Canvas, m.Ink], 
      ".card": ["none"], // on the page, never a box (Dave, 23 December 2026: "plain lines with a small icon, never boxes"); a sheet's own card keeps its ground
      ".sheet-scrim > .card": [m.Card], ".tab-bar": [m.Card],
      ".btn-primary": [m.Action, m["On action"]], ".btn-secondary": ["none", m.Ink], // M022, Dave's pick, "Text only" (22 December 2026)
      ".quietHome": [m.Canvas,m.Ink], ".approval": [m.Card], ".action.main": [m.Action,m["On action"]],
      ".convo-send": [m.Action,m["On action"]],
      ".rest-bar-fill": [m.Action], ".sbs-cell.is-changed": [m.Action,m["On action"]],
    };
    const rendered = await page.evaluate(({id,mode,selectors}) => {
      document.documentElement.dataset.theme = mode;
      document.documentElement.dataset.palette = id;
      const read = (s: string) => getComputedStyle(document.querySelector(s)!);
      return {
        pairs: selectors.map(s => [read(s).backgroundColor,read(s).color]),
        signal: read(".who.ai").color, titleInk: read(".core-title").color, heroLeft: read(".core-hero").paddingLeft,
        sect: [read(".sh2 .t").fontSize, read(".sh2 .t").textTransform, read(".sh2 .t").fontWeight],
        list: [read("#list").backgroundColor, read("#list").boxShadow, read("#list .row").paddingLeft],
        late: read("body").getPropertyValue("--sys-red-on-sheet").trim(),
      };
    }, {id,mode,selectors:Object.keys(checks)});
    const rgb = (hex: string) => "rgb(" + hex2rgb(hex).join(", ") + ")";
    Object.entries(checks).forEach(([selector,values],i) => {
      expect.soft(rendered.pairs[i]?.slice(0,values.length), selector).toEqual(values.map((v) => v === "none" ? "rgba(0, 0, 0, 0)" : rgb(v)));
    });
    expect(rendered.signal).toBe(rgb(declarations["--hg-signal-text"] === "var(--hg-ink)" ? m.Ink : m.Signal));
    // The three picks Dave signed on 22 December 2026, measured: D3 A the name on the page's own margin with no box, D4 A large plain
    // words, D5 B a list that stands on the page. They replace pick B, the tinted header (18 December), which this law held before.
    expect(rendered.titleInk).toBe(rgb(m.Ink));
    expect(rendered.heroLeft).toBe("22px");
    // AMENDED 26 December 2026. The head D4 A drew was 25 regular. Asked "How can we do a better job with subheaders, sectioning off, heirachy,
    // constrasting, color coding ect?", the team drew three directions and picked Strong Heads; Dave: "finish brainstorming then apply all of
    // them", and the same evening "Build fucking everything. I told you guys if anything I'll tell you later if I want something changed or
    // removed". It is still D4 A, a section named in large plain words (never caps, never a label): 24 bold under a line in ink
    // (haigen-kit.css rule 15, laws/strongHeads.test.ts). Taking rule 15 out puts 25 regular back.
    expect(rendered.sect).toEqual(["24px", "none", "700"]);
    expect(rendered.list).toEqual(["rgba(0, 0, 0, 0)", "none", "0px"]);
    if (mode === "dark" && id === "glacier") expect(rendered.late).toBe("#FF958D");
  });
}

for (const {id,mode,m} of variants) for(const family of accents){
  it([id,mode,family,"renders the focus band, inverse CTA, rest strip and readable inks"].join(" "),async()=>{
    const result=await page.evaluate(({id,mode,family,roles})=>{
      const root=document.documentElement;
      Object.assign(root.dataset,{theme:mode,palette:id,accents:family});
      const style=getComputedStyle(root);
      const read=(s:string)=>getComputedStyle(document.querySelector(s)!);
      return {
        values:roles.map(r=>style.getPropertyValue("--tone-"+r).trim()),
        inks:roles.map(r=>style.getPropertyValue("--tone-"+r+"-ink").trim()),
        pair:[read(".approval").backgroundColor,read(".approval").color,read(".action.main").backgroundColor,read(".action.main").color],
        rest:read(".rest-bar-fill").backgroundColor
      };
    },{id,mode,family,roles:accentRoles});
    const rgb=(hex:string)=>"rgb("+hex2rgb(hex).join(", ")+")";
    expect(result.values).toEqual(swatches(id,mode,family));
    expect(result.pair).toEqual([m.Action,m["On action"],m["On action"],m.Action].map(rgb));
    expect(result.rest).toBe(rgb(result.inks[0]!));
    for(const ink of result.inks) for(const bg of [m.Canvas,m.Card,m["Quiet button"]])expect(contrast(ink,bg)).toBeGreaterThanOrEqual(4.5);
  });
}
