// EVERY ROUTE, IN EVERY STATE THE APP CAN BE PUT IN FROM OUTSIDE (10/10 item 22, Astra: "Compare route inventory to rendered coverage
// on real phones at 390 x 844 and smaller, large text ... No clipped action, hidden last row, focus trap or color-only state. Common
// destinations reachable within two taps from their parent.").
//
// THE INVENTORY IS READ, NOT KEPT. The sidebar is the one map (CLAUDE.md: "a new page gets a line there or it cannot be reached"), so
// the routes are the sidebar's own lines as the running app draws them. A list in this file would go stale the day a page is added;
// the tab-bar walk in visual-audit.mjs did exactly that when the tab bar went.
//
// What it does: for each pass (a size, a text size, offline) it opens the menu, taps a line, and measures the page that opens.
//   off-screen   a control painted past the side of the screen
//   cut-label    a button whose own words are cut
//   wide         the page scrolls sideways
//   last-row     the last thing on the page, scrolled to, is under something else
//   focus-stuck  Tab stops moving
//   no-way-out   from the page, Tab never reaches the bar's Menu or back
//   colour-only  one of a row of buttons looks different and tells VoiceOver nothing
// Two taps: every route here is Menu, then its line. The count of taps is printed so a change to that is seen.
//
// What it is NOT: his iPhone, VoiceOver, or a real keyboard. Chromium on Linux draws a wider fallback font than SF, so a label cut here
// may fit on the phone; one that fits here fits there. Loading, a server error and a denied permission cannot be reached from outside a
// local build; those are held by the tests named in docs/catalog/STATE-COVERAGE.md.
//
//   BASE=http://localhost:4182 node tools/route-states.mjs            (a fresh account: every empty state)
//   BASE=http://localhost:4183 SEEDED=1 node tools/route-states.mjs   (a DEMO=1 server: full pages and long text)
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:4182";
const OUT = process.env.OUT || "/tmp/route-states";
const SHOTS = process.env.SHOTS === "1";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, "i") : null;
mkdirSync(OUT, { recursive: true });

// 320 is not a supported width (Dave, 20 September 2026). 375 x 667 is the smallest phone that runs the iOS this app needs.
const PASSES = [
  { name: "390x844", w: 390, h: 844 },
  { name: "375x667", w: 375, h: 667 },
  { name: "390x844 large text", w: 390, h: 844, scale: 1.4 },
  { name: "390x844 offline", w: 390, h: 844, offline: true },
].filter((p) => !process.env.PASS || p.name === process.env.PASS);

// Lines that are not a page of their own: they start something. Each is still tapped and what opens is measured.
const SETTINGS = [...readFileSync(new URL("../src/shell/Sidebar.tsx", import.meta.url), "utf8").matchAll(/\{ label: "([^"]+)", route: "/g)].map((m) => m[1]);
const STARTS = new Set(["New Chat", "Quick Capture", "Waiting On"]);

const MEASURE = () => {
  const out = [];
  const vw = window.innerWidth, vh = window.innerHeight;
  const vis = (e) => {
    const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
    // Kept for a screen reader and clipped to a point (the older messages' menu): not painted, so not off the screen.
    for (let n = e; n && n !== document.body; n = n.parentElement) { const q = n.getBoundingClientRect(); const o = getComputedStyle(n); if (q.width <= 1 && q.height <= 1 && o.overflow !== "visible") return false; }
    return true;
  };
  // Inside something closed (a collapsed "more", a card that clips): in the page and not on the screen, however far it is scrolled.
  const shut = (e) => {
    let r = e.getBoundingClientRect();
    for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.overflowY === "hidden" || cs.overflowY === "clip") { const p = n.getBoundingClientRect(); if (Math.min(r.bottom, p.bottom) - Math.max(r.top, p.top) <= 0) return true; }
    }
    return false;
  };
  const words = (e) => (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim().slice(0, 50);
  const sideways = (e) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if ((o === "auto" || o === "scroll") && n.scrollWidth > n.clientWidth + 1) return true; } return false; };
  const hiddenUp = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) { if (n.getAttribute("aria-hidden") === "true" || n.hasAttribute("inert")) return true; } return false; };
  const controls = [...document.querySelectorAll("button, a[href], [role=button], input, select, textarea")].filter((e) => vis(e) && !hiddenUp(e));
  for (const e of controls) {
    const r = e.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) { /* below the fold is fine */ }
    if ((r.left < -1 || r.right > vw + 1) && !sideways(e)) out.push({ kind: "off-screen", detail: `${words(e)} [${Math.round(r.left)}..${Math.round(r.right)} of ${vw}]` });
    if (e.tagName === "BUTTON" || e.getAttribute("role") === "button") {
      // The button's own words, cut. A row that is a button and trims a long title on purpose carries the full title to VoiceOver;
      // an action's label has no second home, so only leaf text with no ellipsis rule of its own is counted.
      for (const t of [e, ...e.querySelectorAll("*")]) {
        if (![...t.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
        const cs = getComputedStyle(t);
        if (t.scrollWidth > t.clientWidth + 1 && (cs.overflowX === "hidden" || cs.overflowX === "clip")) out.push({ kind: cs.textOverflow === "ellipsis" ? "trimmed" : "cut-label", detail: words(t) });
      }
    }
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push({ kind: "wide", detail: `page is ${document.documentElement.scrollWidth} wide on a ${vw} screen` });
  // One of a row looks different and says nothing: three or more sibling buttons, exactly one with its own background or ink.
  const groups = new Map();
  for (const b of document.querySelectorAll("button")) { if (!vis(b) || hiddenUp(b)) continue; const p = b.parentElement; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(b); }
  for (const [, bs] of groups) {
    if (bs.length < 3) continue;
    const key = (b) => { const cs = getComputedStyle(b); return cs.backgroundColor + "|" + cs.color; };
    const tally = new Map(); for (const b of bs) tally.set(key(b), (tally.get(key(b)) || 0) + 1);
    if (tally.size !== 2) continue;
    const odd = bs.filter((b) => tally.get(key(b)) === 1);
    if (odd.length !== 1) continue;
    const b = odd[0];
    // The talk bar's mic is the box's one filled button. That is what it is, not a state it is in.
    if (b.closest(".chat-dock, #chat-dock-host")) continue;
    const said = ["aria-pressed", "aria-selected", "aria-current", "aria-checked", "aria-expanded"].some((a) => b.getAttribute(a) && b.getAttribute(a) !== "false") || b.disabled || b.getAttribute("role") === "tab";
    if (!said) out.push({ kind: "colour-only", detail: words(b) });
  }
  // The last thing on the page, brought into view the way a thumb would bring it.
  const layer = [...document.querySelectorAll(".sheet-scrim > *, [role=dialog]")].filter(vis).pop() || document.querySelector(".app-scroll") || document.body;
  const chrome = (e) => !!e.closest(".shell-bar, .chat-dock, #chat-dock-host, .toast-dock, .side");
  const leaves = [...layer.querySelectorAll("button, a[href], input, textarea, p, li, span, div")].filter((e) => vis(e) && !hiddenUp(e) && !chrome(e) && !shut(e) && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()));
  const docBottom = (e) => { let y = e.getBoundingClientRect().bottom; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) y += n.scrollTop; return y + window.scrollY; };
  const last = leaves.sort((a, b) => docBottom(a) - docBottom(b)).pop();
  if (last) {
    last.scrollIntoView({ block: "end" });
    for (let n = last.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight + 1) n.scrollTop = n.scrollHeight; }
    const r = last.getBoundingClientRect();
    const x = Math.min(vw - 2, Math.max(2, r.left + Math.min(r.width / 2, 40))), y = r.top + r.height / 2;
    const top = y >= 0 && y <= vh ? document.elementFromPoint(x, y) : null;
    if (y > vh) out.push({ kind: "last-row", detail: `"${words(last)}" ends ${Math.round(r.bottom - vh)} below the screen` });
    else if (top && !last.contains(top) && !top.contains(last)) out.push({ kind: "last-row", detail: `"${words(last)}" is under ${top.className?.toString().slice(0, 40) || top.tagName}` });
    for (let n = last.parentElement; n && n !== document.body; n = n.parentElement) n.scrollTop = 0;
    window.scrollTo(0, 0);
  }
  const title = (document.querySelector(".core-hero h1, .page-hero h1, h1")?.textContent || "").trim().slice(0, 40);
  return { out, title, dialog: [...document.querySelectorAll("[role=dialog], .sheet-scrim")].some(vis) };
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" });
const report = [];
let inventory = null;

for (const pass of PASSES) {
  const ctx = await browser.newContext({ viewport: { width: pass.w, height: pass.h }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true });
  // The menu folds (24 December 2026): every group stands open for the walk (a line that only folds is not a page, and pressing it would shut the next ones away), and the settings, which left it for the gear, are opened by the search.
  await ctx.addInitScript(() => localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })));
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  await page.goto(BASE, { waitUntil: "networkidle" });
  const skip = page.getByText("Skip for now");
  if (await skip.count()) { await skip.first().click(); await page.waitForTimeout(400); }
  if (pass.scale) await page.evaluate((n) => document.documentElement.style.setProperty("--type-scale", String(n)), pass.scale);
  const menu = () => page.locator('.shell-bar button[aria-label^="Menu"]').first();
  const openMenu = async () => { await page.keyboard.press("Escape"); await menu().click(); await page.waitForSelector(".side-line"); };
  await openMenu();
  const lines = await page.$$eval(".side-line:not([aria-expanded]) .side-words", (els) => els.map((e) => e.textContent.trim()));
  await page.keyboard.press("Escape");
  const routes = [...new Set([...lines, ...SETTINGS])].filter((l) => !ONLY || ONLY.test(l));
  if (!inventory) inventory = routes;
  const open = async (label) => {
    await openMenu();
    if (SETTINGS.includes(label)) await page.getByRole("textbox", { name: "Search Everything" }).fill(label);
    await page.locator(".side-line", { has: page.locator(".side-words", { hasText: new RegExp("^" + label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$") }) }).first().click();
    await page.waitForTimeout(450);
  };
  if (pass.offline) {
    // A page's code is fetched the first time it opens. The installed app has it from its cache; a local server does not. So each
    // route is opened once while connected, and only then is the network taken away.
    for (const label of routes) { try { await open(label); } catch { /* counted below, offline, as not reached */ } }
    await ctx.setOffline(true);
  }
  for (const label of routes) {
    const row = { pass: pass.name, route: label, taps: 2, start: STARTS.has(label), findings: [] };
    try {
      await open(label);
      if (pass.scale) await page.evaluate((n) => document.documentElement.style.setProperty("--type-scale", String(n)), pass.scale);
      const m = await page.evaluate(MEASURE);
      row.title = m.title; row.findings.push(...m.out);
      // The keyboard: Tab must keep moving, and from a page (not a sheet, which holds focus on purpose) it must reach the bar.
      let prev = "", stuck = 0, reached = false, n = 0;
      for (; n < 80; n++) {
        await page.keyboard.press("Tab");
        const at = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return { sig: "body", bar: false }; const all = [...document.querySelectorAll("*")]; return { sig: a.tagName + all.indexOf(a), bar: !!a.closest(".shell-bar"), parts: a.tagName === "INPUT" && /^(time|date|datetime-local|month)$/.test(a.type) }; });
        if (at.bar) { reached = true; break; }
        if (at.sig === prev && at.sig !== "body") { if (++stuck >= (at.parts ? 5 : 2)) { stuck = 2; break; } } else stuck = 0;
        prev = at.sig;
      }
      if (stuck >= 2) row.findings.push({ kind: "focus-stuck", detail: `Tab stopped moving after ${n} presses` });
      else if (!reached && !m.dialog) row.findings.push({ kind: "no-way-out", detail: "80 Tabs and never the bar" });
      if (SHOTS) await page.screenshot({ path: `${OUT}/${pass.name.replace(/\W+/g, "-")}--${label.replace(/\W+/g, "-")}.png` });
    } catch (e) { row.findings.push({ kind: "not-reached", detail: String(e.message || e).split("\n")[0].slice(0, 140) }); }
    report.push(row);
  }
  await ctx.close();
}
await browser.close();

const real = (f) => f.kind !== "trimmed";
const bad = report.filter((r) => r.findings.some(real));
writeFileSync(`${OUT}/report.json`, JSON.stringify({ base: BASE, seeded: !!process.env.SEEDED, inventory, report }, null, 1));
console.log(`${inventory.length} routes x ${PASSES.length} passes = ${report.length} renders (${process.env.SEEDED ? "seeded" : "fresh account"})`);
console.log(`trimmed on purpose (ellipsis): ${report.reduce((n, r) => n + r.findings.filter((f) => f.kind === "trimmed").length, 0)}`);
for (const r of bad) for (const f of r.findings.filter(real)) console.log(`${r.pass} | ${r.route} | ${f.kind} | ${f.detail}`);
console.log(bad.length ? `\n${bad.length} renders with findings` : "\nNo findings");
process.exit(bad.length ? 1 : 0);
