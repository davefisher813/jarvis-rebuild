// THE FIRST PAINT WAITS ON NOTHING BUT THIS APP (27 December 2026; Dave: "haigens visuals and loading, processing, ect still are subpar").
// index.html held a stylesheet from a font service in its head, so the launch screen itself could not paint until another company's
// server answered, on every open, for a face no rule in the app had named in two months. And the launch screen was three grey shimmer
// bars: a loading skeleton shaped like nothing that follows it. These keep both from coming back.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const html = readFileSync(join(__dirname, "..", "..", "index.html"), "utf8");
const live = html.replace(/<!--[\s\S]*?-->/g, "");
const head = live.slice(0, live.indexOf("</head>"));

describe("the first paint", () => {
  it("asks no other server for a stylesheet, a font or a script", () => {
    const away = [...live.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="(https?:)?\/\/[^"]*"/g)].map((m) => m[0]);
    expect(away, "a stylesheet or script from another origin holds the first paint until that origin answers").toEqual([]);
    expect(head).not.toMatch(/rel="preconnect"/);
  });

  it("names no face the app's own styles do not use", () => {
    const styles = join(__dirname, "..", "styles");
    const css = readdirSync(styles).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(styles, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")).join("\n");
    expect(css, "the serif title face went on 18 October 2026; a rule that names it would draw a fallback, since nothing loads it").not.toMatch(/Newsreader/);
  });

  it("the launch screen is the mark, the name and one thin line, never grey bars", () => {
    const splash = live.slice(live.indexOf('<div id="splash"'), live.indexOf('<div id="root"'));
    expect(splash).toMatch(/class="wm">HAiGEN</);
    expect(splash).toMatch(/class="go"/);
    expect(live, "the three shimmer bars").not.toMatch(/class="bars?"|splashShimmer/);
  });

  it("the line under the name waits 700 ms, so a quick open never flickers, and stands still under Reduce Motion", () => {
    expect(live).toMatch(/#splash \.go \{[^}]*opacity: 0;[^}]*animation: splashLate 1ms linear 700ms forwards/);
    expect(live).toMatch(/prefers-reduced-motion: reduce\) \{ #splash \.go::after \{ animation: none;/);
  });

  it("the launch screen still lifts itself if the app never does", () => {
    expect(live).toMatch(/getElementById\("splash"\)[\s\S]{0,160}\}, 10000\)/);
  });

  it("holds the mark's place before its picture arrives, so the name never jumps", () => {
    // Measured on the live site, 27 December 2026, three cold opens: the name was drawn at about 90 ms, the mark landed 400 to 600 ms later and
    // the name jumped 25 points down. The tag had a width and no height, so the picture's box was nothing until its bytes came.
    const tag = /<img src="\/src\/shared\/haigen-tile\.png" width="(\d+)" height="(\d+)" alt="" \/>/.exec(live);
    expect(tag, "the launch screen's mark, with the picture's own width and height on the tag").not.toBeNull();
    // A PNG says its own size in its header: four bytes of width at 16, four of height at 20.
    const png = readFileSync(join(__dirname, "..", "shared", "haigen-tile.png"));
    const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect([Number(tag![1]), Number(tag![2])], "a new mark of another shape brings its own numbers here").toEqual(size);
    expect(live).toMatch(new RegExp(`#splash img \\{ width: 54px; height: auto; aspect-ratio: ${size[0]} \\/ ${size[1]};`));
  });
});
