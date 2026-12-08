// CATALOG H, THE ALIGNMENT GRID, HELD IN A REAL BROWSER.
//
// Measured the way jarvis-app/src/laws/wholeDayRender.test.ts measures the Whole Day card: the real app through the
// real stylesheets, in Chromium, at 390 wide, in both themes. alignment.ts builds the seeded demo, opens every tab
// and every page in More, and measure.js reads the grid from what is painted. A finding not in known.json fails; a
// listed finding that is gone fails until it is taken off, so the list only shrinks. The planted pages prove each
// measurement can fail. CHROMIUM_PATH points at a Chromium anywhere Playwright's own is not installed.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Server } from "node:http";
import { chromium, type Browser } from "playwright";
import { buildDemo, serve, walk, keyOf, type ScreenResult, type Finding } from "./alignment.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const KNOWN = JSON.parse(readFileSync(join(HERE, "known.json"), "utf8")) as { findings: { key: string; why: string }[] };
const MEASURE = readFileSync(join(HERE, "measure.js"), "utf8").replace(/^\/\/.*$/gm, "").trim();

let browser: Browser;
let server: Server | undefined;
let screens: ScreenResult[] = [];
let gaps: string[] = [];

beforeAll(async () => {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  // HAIGEN_DEMO_DIST reuses a build already made (a local run); otherwise the law builds its own.
  const dist = process.env.HAIGEN_DEMO_DIST && existsSync(join(process.env.HAIGEN_DEMO_DIST, "DEMO_BUILD"))
    ? process.env.HAIGEN_DEMO_DIST
    : buildDemo(join(mkdtempSync(join(tmpdir(), "haigen-demo-")), "dist"));
  const s = await serve(dist);
  server = s.server;
  ({ screens, gaps } = await walk({ url: s.url, browser }));
}, 600_000);

afterAll(async () => {
  server?.close();
  await browser?.close();
});

describe("catalog H: the alignment grid, measured in Chromium at 390", () => {
  it("catalog H: the walk opens every tab and every page in More, in both themes", () => {
    expect(gaps).toEqual([]);
    for (const theme of ["light", "dark"]) {
      const names = screens.filter((s) => s.theme === theme).map((s) => s.screen);
      expect(names).toEqual(expect.arrayContaining(["Tab Today", "Tab Schedule", "Tab Life", "More", "More > Settings"]));
    }
    // It measured something: a walk that finds no rows would pass everything below.
    expect(screens.reduce((a, s) => a + s.rows, 0)).toBeGreaterThan(100);
  });

  it("catalog H: no alignment finding outside the known list (H1 text edge, H3 trailing edge, H6 heads, the margin)", () => {
    const known = new Set(KNOWN.findings.map((f) => f.key));
    const fresh = screens.flatMap((s) => s.findings.filter((f) => !known.has(keyOf(s, f))).map((f) => `${keyOf(s, f)}: ${f.detail}`));
    expect(fresh).toEqual([]);
  });

  it("catalog H: the known list only shrinks (a fixed finding comes off it)", () => {
    const found = new Set(screens.flatMap((s) => s.findings.map((f) => keyOf(s, f))));
    expect(KNOWN.findings.filter((f) => !found.has(f.key)).map((f) => f.key)).toEqual([]);
    for (const f of KNOWN.findings) expect(f.why.length, f.key).toBeGreaterThan(10);
  });
});

// Planted pages: each measurement on a page built to break it once, and the same page built right.
const page = (body: string) => `<!doctype html><html style="--screen-x:20px"><head><style>
  body { margin: 0; font: 16px sans-serif; width: 390px; }
  .card { margin: 0 20px; padding: 0 16px; background: #fff; }
  .row { display: flex; align-items: center; height: 48px; gap: 12px; }
  .tile { width: 28px; height: 28px; background: #ccc; flex: none; }
  .body { flex: 1; }
  .chev { width: 10px; height: 14px; flex: none; }
  .sh2 { padding: 8px 20px; }
</style></head><body>${body}</body></html>`;
const row = (name: string, opts: { pad?: number; tail?: string } = {}) =>
  `<div class="row"><div class="tile"></div><div class="body" style="padding-left:${opts.pad ?? 0}px">${name}</div>${opts.tail ?? `<svg class="chev" viewBox="0 0 10 14"><path d="M1 1l8 6-8 6"/></svg>`}</div>`;

async function measureHtml(html: string): Promise<Finding[]> {
  const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await p.setContent(html);
  const r = (await p.evaluate(`(${MEASURE})({})`)) as { findings: Finding[] };
  await p.close();
  return r.findings;
}

describe("catalog H: the measurement can fail (planted pages)", () => {
  it("catalog H: a row whose words start off the card's text edge is an H1 finding", async () => {
    expect(await measureHtml(page(`<div class="card">${row("One")}${row("Two")}${row("Three")}</div>`))).toEqual([]);
    const f = await measureHtml(page(`<div class="card">${row("One")}${row("Two", { pad: 9 })}${row("Three")}</div>`));
    expect(f.map((x) => x.law)).toEqual(["H1"]);
    expect(f[0]!.row).toContain("Two");
  });

  it("catalog H: a trailing value that stops short of the others is an H3 finding", async () => {
    const f = await measureHtml(page(`<div class="card">${row("One")}${row("Two", { tail: `<span style="margin-right:14px">3</span>` })}${row("Three")}</div>`));
    expect(f.map((x) => x.law)).toEqual(["H3"]);
  });

  it("catalog H: a section head off the card's edge is an H6 finding, and a head that leads with a chip is measured at the chip", async () => {
    const card = `<div class="card">${row("One")}${row("Two")}</div>`;
    expect(await measureHtml(page(`<div class="sh2">Head</div>${card}`))).toEqual([]);
    expect(await measureHtml(page(`<div class="sh2"><span style="background:#eee;padding:0 26px">Chip</span></div>${card}`))).toEqual([]);
    expect((await measureHtml(page(`<div class="sh2" style="padding-left:32px">Head</div>${card}`))).map((x) => x.law)).toEqual(["H6"]);
  });

  it("catalog H: a card off the screen margin is a margin finding", async () => {
    const f = await measureHtml(page(`<div class="card" style="margin:0 12px">${row("One")}${row("Two")}</div>`));
    expect(f.map((x) => x.law)).toEqual(["margin"]);
  });

  it("catalog H: words a person cannot see are not measured (hidden, and the loop copies the guide hides)", async () => {
    const f = await measureHtml(page(`<div class="card">${row("One")}${row("Two")}<div aria-hidden="true">${row("Copy", { pad: 9 })}</div><div style="display:none">${row("Gone", { pad: 9 })}</div></div>`));
    expect(f).toEqual([]);
  });
});
