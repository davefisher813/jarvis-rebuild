// THE CATALOG'S CAMERA (Dave's order, 2026-12-14: "every catalog entry carries a real, full-fidelity render produced by rendering the actual
// component"). Starts the dev server, opens catalog.html once per surface, state and theme the book names, waits for the surface to say it is
// ready, and captures it at the phone's width: the picture, and the finished page as data (tools/catalog/snapshot.mjs) for the checks to
// re-measure. It refuses a state the book does not name. It grades nothing: the camera is not a checker (guarantee 2, 2026-12-14); the
// checks in tools/checks read what it captured.
//
//   node tools/catalog/render.mjs              every surface, both themes
//   node tools/catalog/render.mjs client.today  one surface
//
// Writes docs/catalog/renders/<surface>--<state>--<theme>.jpg and docs/catalog/renders.json (what each render measured).
import { createServer } from "vite";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, existsSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { SURFACES, PIECES } from "../../src/catalog/catalogSpec.ts";
import { FACES } from "../../src/kit/faces.ts";
import { measurePage } from "./measure.mjs";
import { snapshotPage } from "./snapshot.mjs";
import { createHash } from "node:crypto";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(APP, "..", "docs", "catalog", "renders");
const SNAP = join(APP, "..", "docs", "catalog", "snapshots");
mkdirSync(SNAP, { recursive: true });
/** What each render was taken of: the component files' contents, by hash, so the book can tell a render that no longer matches its source. */
const hashOf = (files) => Object.fromEntries(files.split(/,\s*/).map((f) => [f, createHash("sha256").update(readFileSync(join(APP, f))).digest("hex")]));
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const themes = process.argv.includes("--dark-only") ? ["dark"] : ["dark", "light"];
mkdirSync(OUT, { recursive: true });

const chromiumPath = process.env.CHROMIUM_PATH ?? ["/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"].find((p) => existsSync(p));
const cacheDir = mkdtempSync(join(tmpdir(), "haigen-catalog-"));
const server = await createServer({ root: APP, logLevel: "silent", cacheDir, optimizeDeps: { entries: ["catalog.html"] }, server: { host: "127.0.0.1", port: 0 } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch(chromiumPath ? { executablePath: chromiumPath } : {});

const manifestPath = join(APP, "..", "docs", "catalog", "renders.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { renders: {} };
const problems = [];
const CLOCK = new Date("2026-12-18T10:30:00");

const jobs = [];
for (const s of SURFACES) {
  if (only.length && !only.includes(s.id)) continue;
  for (const st of s.states) for (const theme of themes) jobs.push({ s, st, theme });
}

// Warm the dev server once so the first capture is not a cold optimise-and-reload.
{
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.clock.setFixedTime(CLOCK);
  await page.goto(base + "catalog.html?surface=client.history&state=normal&theme=dark", { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  await page.close();
}

for (const { s, st, theme } of jobs) {
  const key = `${s.id}--${st.id}--${theme}`;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme });
  const page = await ctx.newPage();
  // ONE CLOCK FOR THE WHOLE BOOK: every render is taken on the same Friday morning, so a render is the same picture each time it is taken
  // and the doors' weeks (planned, done, missed) read the same on every surface.
  await page.clock.setFixedTime(CLOCK);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
  await page.goto(base + `catalog.html?surface=${encodeURIComponent(s.id)}&state=${encodeURIComponent(st.id)}&theme=${theme}`, { waitUntil: "networkidle" });
  const outcome = await page.waitForSelector("[data-catalog-ready], [data-catalog-failed], [data-catalog-refused]", { timeout: 30_000, state: "attached" }).then(
    async (el) => (await el.getAttribute("data-catalog-refused")) ? "refused: " + (await el.getAttribute("data-catalog-refused"))
      : (await el.getAttribute("data-catalog-failed")) ? "failed: " + (await el.getAttribute("data-catalog-failed")) : "ready",
    () => "timeout",
  );
  if (outcome !== "ready") { problems.push(`${key}: ${outcome} ${errors.join(" | ")}`); await ctx.close(); continue; }
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.waitForTimeout(250);
  // A sheet is drawn over the phone's one screen; a page is drawn whole, the viewport grown to its height so the bars that sit on the
  // screen's foot sit on the foot of the capture (a full-page capture would paint them halfway down).
  const sheet = await page.$(".sheet-scrim");
  if (!sheet) {
    const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll(".screen")].map((e) => e.scrollHeight)));
    if (h > 844) { await page.setViewportSize({ width: 390, height: Math.min(h, 4000) }); await page.waitForTimeout(300); }
  }
  const file = `${key}.jpg`;
  await page.screenshot({ path: join(OUT, file), type: "jpeg", quality: 88, animations: "disabled", caret: "hide" });
  // For the book's printer only (which faces and kit names a render used); nothing here refuses anything.
  const m = await measurePage(page, FACES.map((f) => f.id));
  const snapFile = `snapshots/${key}.json`;
  // What the render was taken of rides in the snapshot itself, so a check reads it from the capture and never from the camera's manifest.
  const of = hashOf(s.component);
  writeFileSync(join(SNAP, `${key}.json`), JSON.stringify({ key, surface: s.id, state: st.id, of, ...(await snapshotPage(page)) }) + "\n");
  manifest.renders[key] = { surface: s.id, state: st.id, theme, file: "renders/" + file, snapshot: snapFile, of, at: new Date().toISOString(), ...m, errors };
  // The shared pieces are cut from the real surfaces they name.
  for (const p of PIECES) {
    if (p.foundIn.surface !== s.id || p.foundIn.state !== st.id) continue;
    const el = await page.$(p.select);
    if (!el) { problems.push(`${key}: piece ${p.id} (${p.select}) not found on its surface`); continue; }
    const pfile = `piece--${p.id}--${theme}.jpg`;
    await el.screenshot({ path: join(OUT, pfile), type: "jpeg", quality: 90 });
    manifest.renders[`piece--${p.id}--${theme}`] = { piece: p.id, theme, file: "renders/" + pfile, at: new Date().toISOString() };
  }
  await ctx.close();
  process.stdout.write(`rendered ${key}\n`);
}

writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + "\n");
await browser.close();
await server.close();
rmSync(cacheDir, { recursive: true, force: true });
if (problems.length) { console.error("\nREFUSED:\n" + problems.join("\n")); process.exit(1); }
