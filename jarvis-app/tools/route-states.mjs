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
//   small-tap    a control whose hit is under its rung on his ladder (chips 28, capsules 34, the rest 44)
//   unnamed      a control with no name a screen reader could say
//   moves        (Reduce Motion) something still animating that is not the frozen day card
//   light-in-dark (dark) a large surface left near white
//   last-row     the last thing on the page, scrolled to, is under something else
//   focus-stuck  Tab stops moving
//   no-way-out   from the page, Tab never reaches the bar's Menu or back
//   colour-only  one of a row of buttons looks different and tells VoiceOver nothing
//   dead-tap     (the two 430 passes, light and dark) a control that draws nothing while it is pressed
// Two taps: every route here is Menu, then its line. The count of taps is printed so a change to that is seen.
//
// What it is NOT: his iPhone, VoiceOver, or a real keyboard. Chromium on Linux draws a wider fallback font than SF, so a label cut here
// may fit on the phone; one that fits here fits there. Loading, a server error and a denied permission cannot be reached from outside a
// local build; those are held by the tests named in docs/catalog/STATE-COVERAGE.md.
//
//   BASE=http://localhost:4182 node tools/route-states.mjs            (a fresh account: every empty state)
//   BASE=http://localhost:4183 SEEDED=1 node tools/route-states.mjs   (a DEMO=1 server: full pages and long text)
//   PLANT=1 ONLY="Needs You|Schedule" BASE=... node tools/route-states.mjs   (the planted case: proves the checks can fire)
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:4182";
const OUT = process.env.OUT || "/tmp/route-states";
const SHOTS = process.env.SHOTS === "1";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, "i") : null;
const PLANT = process.env.PLANT === "1";
// INSIDE=1 (2 January 2027): the walk stopped at the page the menu opens, and the record said so every time ("sheets and pages inside a
// place not walked"). With it, on each page the first control of each kind is pressed (one row stands for the thirty like it), and what
// opens, a sheet or a page one step in, is measured by the same checks. A control that only ticks or toggles opens nothing and is not
// counted. Nothing that would leave the app or ask the phone for something is pressed. PLANT=1 puts its fault inside what opened.
// INSIDE=2 (2 January 2027, the round after): one step more. Where a press opened a sheet, the first few controls of each kind IN that
// sheet are pressed too, and a sheet that opens over it (a picker, a confirm, a second sheet) is measured the same way. A press that only
// shuts the sheet, ticks or picks opens nothing and is not counted.
const DEEP = process.env.INSIDE === "2";
const INSIDE = process.env.INSIDE === "1" || DEEP;
const INSIDE_MAX = Number(process.env.INSIDE_MAX || 10);
const DEEP_MAX = Number(process.env.DEEP_MAX || 4);
// The layers that are open, and what the top one is called: a second step counts only when this changes.
const LAYERS = () => {
  const vis = (e) => { const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden") return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const open = [...document.querySelectorAll(".sheet-scrim, [role='dialog']")].filter(vis);
  const top = open[open.length - 1];
  const head = top ? (top.querySelector("h1, h2, h3, .sheet-title, [role=heading]")?.textContent || top.getAttribute("aria-label") || "").trim().slice(0, 60) : "";
  return { n: open.length, head };
};
// What can be pressed in the top open layer, one of each kind, never what shuts it and never what leaves the app.
const CANDS_IN = (max) => {
  const leaves = /\b(mic|dictat|record|speak|listen|upload|attach|photo|camera|scan|share|export|download|sign out|take your data|import|connect|reconnect|print|install|sign in|passkey|copy)\b/i;
  const shuts = /^(cancel|done|close|not now|keep it as it is|save|back)\b/i;
  const vis = (e) => { const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  document.querySelectorAll("[data-walk-in]").forEach((e) => e.removeAttribute("data-walk-in"));
  const top = [...document.querySelectorAll(".sheet-scrim, [role='dialog']")].filter(vis).pop();
  if (!top) return [];
  const seen = new Set(); const out = [];
  for (const e of top.querySelectorAll('button, [role="button"], [role="tab"], [data-forwards]')) {
    if (!vis(e) || e.disabled || e.getAttribute("aria-disabled") === "true") continue;
    if (e.closest("details:not([open])") && !e.closest("summary")) continue;
    const name = (e.getAttribute("aria-label") || e.innerText || "").trim().replace(/\s+/g, " ").slice(0, 48);
    if (!name || leaves.test(name) || shuts.test(name)) continue;
    const sig = e.tagName + "." + (typeof e.className === "string" ? e.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".") : "");
    if (seen.has(sig)) continue; seen.add(sig);
    e.setAttribute("data-walk-in", String(out.length)); out.push({ name, sig });
    if (out.length >= max) break;
  }
  return out;
};
const CANDS = (max) => {
  const leaves = /\b(mic|dictat|record|speak|listen|upload|attach|photo|camera|scan|share|export|download|sign out|take your data|import|connect|reconnect|print|install|sign in|passkey|copy)\b/i;
  const vis = (e) => { const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  document.querySelectorAll("[data-walk-cand]").forEach((e) => e.removeAttribute("data-walk-cand"));
  const seen = new Set(); const out = [];
  for (const e of document.querySelectorAll('button, [role="button"], [role="tab"], [data-forwards]')) {
    if (!vis(e) || e.disabled || e.getAttribute("aria-disabled") === "true") continue;
    if (e.closest(".shell-bar, .side, .side-line, #chat-dock-host, [role='dialog'], .sheet-scrim, .toast-dock")) continue;
    const name = (e.getAttribute("aria-label") || e.innerText || "").trim().replace(/\s+/g, " ").slice(0, 48);
    if (!name || leaves.test(name)) continue;
    const sig = e.tagName + "." + (typeof e.className === "string" ? e.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".") : "");
    if (seen.has(sig)) continue; seen.add(sig);
    e.setAttribute("data-walk-cand", String(out.length)); out.push({ name, sig });
    if (out.length >= max) break;
  }
  return out;
};
mkdirSync(OUT, { recursive: true });

// 320 is not a supported width (Dave, 20 September 2026). 375 x 667 is the smallest phone that runs the iOS this app needs.
// 27 December 2026 (the standard audit sweep, Dot's state matrix: "large text, VoiceOver, reduced motion, dark/light, keyboard up, smallest
// supported phone, rotated"): his phone's own width (430), dark, Reduce Motion and the phone on its side joined the four.
const PASSES = [
  { name: "430x932", w: 430, h: 932, press: true },
  { name: "430x932 dark", w: 430, h: 932, dark: true, press: true },
  { name: "430x932 reduce motion", w: 430, h: 932, reduce: true },
  { name: "932x430 rotated", w: 932, h: 430 },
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
    // Inside a fold that is shut (a <details> keeps its lines laid out and unpainted): not on the screen until it is opened.
    const fold = e.closest("details:not([open])"); if (fold && !e.closest("summary")) return false;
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
    // A removal in the key's red is a KIND of action, and its own word says which (2 January 2027, the walk inside the sheets: Delete
    // on a row's menu). What this check is for is a STATE shown by colour alone: the picked one of a row.
    if (/^(Delete|Remove|Discard|Clear|Sign Out|Stop|Cancel)\b/.test(words(b))) continue;
    // A line that folds says so either way: aria-expanded="false" is read out as "collapsed". It is a kind of line, not the picked one
    // of a row (2 January 2027, two steps in at 375: the Planner's Earlier line, shut, among the day's rows).
    const said = ["aria-pressed", "aria-selected", "aria-current", "aria-checked", "aria-expanded"].some((a) => b.getAttribute(a) && b.getAttribute(a) !== "false") || b.hasAttribute("aria-expanded") || b.disabled || b.getAttribute("role") === "tab";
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
  // A tap smaller than a fingertip (Duet's standard list, 23 December 2026, item 7). HIS LADDER GOVERNS, NOT A FLAT 44 (Dave, 20 September
  // 2026; the rungs are visual-audit.mjs's own, which can no longer walk the app): chips 28, capsules 34, an inline action 24, a button
  // nested in a row that is itself the door 14, everything else 44. What is measured is the HIT, as that audit measured it: a control
  // shorter than its rung passes when a finger half the missing height above and below it still lands on it (a row that forwards its
  // tap says so with data-forwards). A name inside a sentence wraps with its line and is exempt (26 December 2026).
  const RUNGS = [[/(^| )(chip|uchip)( |$)/, 28], [/(^| )(pill-act|pill-action|see-all|btn-sm|seg|dd-lead|tasks-focus|dd-hdr|sched-late)( |$)/, 34], [/(^| )(set-last-act)( |$)/, 24], [/(^| )(sched-until-btn|sched-time-btn|sched-badge-btn)( |$)/, 14]];
  // Under an open sheet nothing can be tapped at all: a control there is the page's, and the page was measured before the sheet opened.
  const over = [...document.querySelectorAll(".sheet-scrim, [role=dialog]")].filter(vis).pop();
  for (const e of controls) {
    if (over && !over.contains(e)) continue;
    if (e.matches(".said-name, .swipe-away-key, .day-first, .legal-link, input, select, textarea") || e.closest("p, .chat-text, .sched-ticker")) continue;
    let own = e; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const sel = n.getAttribute("data-forwards"); if (sel) { try { if (n.querySelector(sel) === e) own = n; } catch { /* a bad selector forwards nothing */ } } }
    const r = own.getBoundingClientRect();
    if (r.top < 0 || r.bottom > vh || r.height >= 44) continue;
    const cls = String(e.className) + (/(^| )dd( |$)/.test(" " + e.className + " ") && e.closest(".hdr-controls") ? " dd-hdr" : "");
    const rung = RUNGS.find(([re]) => re.test(" " + cls + " "));
    const cx = r.left + r.width / 2, CHROME = ".shell-bar, #chat-dock-host, .toast-dock", hit = (y) => {
      // A point past the edge of the screen, or under the bar while the control itself is clear of it, cannot be asked here: the page
      // scrolls and the same row is measured whole on another pass (found on the rotated pass, 27 December 2026: a tick 430 points
      // from the top of a 430 point screen was called small because the point under it was off the glass).
      if (y < 0 || y >= vh) return true;
      const t = document.elementFromPoint(cx, y);
      if (t && t.closest(CHROME) && !own.closest(CHROME)) return true;
      return !!t && (t === own || own.contains(t));
    };
    if (rung) { if (r.height + 0.5 < rung[1]) out.push({ kind: "small-tap", detail: `${String(e.className).slice(0, 40)} "${(e.textContent || "").trim().slice(0, 20)}" is ${Math.round(r.height)} tall, its rung is ${rung[1]}` }); continue; }
    const need = (44 - r.height) / 2;
    if (!(hit(r.top - need + 1) && hit(r.bottom + need - 1))) out.push({ kind: "small-tap", detail: `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)} "${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 20)}" hit ${Math.round(r.width)}x${Math.round(r.height)}, needs 44` });
  }
  // A control a screen reader cannot name: no words of its own, no label, nothing it is labelled by.
  for (const e of controls) {
    if (e.tagName === "INPUT" && /^(hidden|file)$/.test(e.type)) continue;
    const named = (e.getAttribute("aria-label") || "").trim() || (e.getAttribute("aria-labelledby") && document.getElementById(e.getAttribute("aria-labelledby").split(" ")[0])?.textContent?.trim())
      || (e.getAttribute("title") || "").trim() || (e.textContent || "").trim() || (e.getAttribute("placeholder") || "").trim() || (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) || e.closest("label")
      || (e.tagName === "INPUT" && /^(submit|button)$/.test(e.type) && e.value) || e.querySelector("img[alt]:not([alt=''])");
    if (!named) out.push({ kind: "unnamed", detail: `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)}` });
  }
  // Something still moving on a page asked to keep still. The frozen day card is his own exception and takes its own Pause.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (const a of document.getAnimations()) {
      const t = a.effect?.target, d = a.effect?.getComputedTiming?.();
      if (!t || a.playState !== "running" || !d || !(Number(d.duration) > 250) || t.closest?.(".sched-ticker")) continue;
      if (vis(t)) out.push({ kind: "moves", detail: `${String(t.className).slice(0, 50)} ${Math.round(Number(d.duration))}ms x ${d.iterations}` });
    }
  }
  // A light ground left behind in dark: a big surface whose fill is near white.
  if (document.documentElement.getAttribute("data-theme") === "dark") {
    const lum = (c) => { const m = /rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/.exec(c); if (!m || (m[4] !== undefined && Number(m[4]) < 0.6)) return -1; return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255; };
    for (const e of document.querySelectorAll("body, .app-shell, .app-scroll, .screen, .sheet, .sect, .card, [role=dialog]")) {
      if (!vis(e)) continue; const r = e.getBoundingClientRect();
      if (r.width * r.height > vw * vh * 0.2 && lum(getComputedStyle(e).backgroundColor) > 0.8) out.push({ kind: "light-in-dark", detail: String(e.className).slice(0, 50) });
    }
  }
  const title = (document.querySelector(".core-hero h1, .page-hero h1, h1")?.textContent || "").trim().slice(0, 40);
  return { out, title, dialog: [...document.querySelectorAll("[role=dialog], .sheet-scrim")].some(vis) };
};

// A TAP THAT IS NOT ANSWERED LOOKS LIKE A TAP THAT MISSED (27 December 2026; haigen-kit.css rule 21). Each thing he can press is put in
// its pressed state and what is drawn is compared with what was drawn before: its own colours, opacity, size and shadow, its two
// pseudo-elements and the first fourteen things inside it. The same is nothing. On the first run 289 of 575 controls on the menu's
// pages drew nothing, and all of them were the new look's own parts. Not asked: a control that is off, one inside the frozen day card
// (never touched), and one on a line that is being moved (a swipe is not a press). The page's transitions are held still while it
// looks and given back after, so the pressed look is read whole and the Reduce Motion pass is not disturbed.
const PRESSED_LOOK = `function() { const one = (e, ps) => { const s = getComputedStyle(e, ps); return [s.backgroundColor, s.opacity, s.transform, s.scale, s.color, s.filter, s.boxShadow, s.borderColor].join("|"); }; return [one(this), one(this, "::before"), one(this, "::after"), ...[...this.querySelectorAll("*")].slice(0, 14).map((k) => one(k))].join("#"); }`;
const PRESSED_NAME = `function() { return this.tagName.toLowerCase() + "." + String(this.className && this.className.baseVal !== undefined ? this.className.baseVal : this.className).slice(0, 40) + " '" + (this.getAttribute("aria-label") || this.textContent || "").trim().slice(0, 24) + "'"; }`;
const deadTaps = async (page, cdp) => {
  const out = []; let asked = 0, failed = 0;
  await page.evaluate(() => {
    const st = document.createElement("style"); st.id = "walk-still"; st.textContent = "*,*::before,*::after{transition:none!important}"; document.head.append(st);
    let i = 0;
    for (const e of document.querySelectorAll('button, summary, a[href], [role="button"], [role="link"], [role="tab"]')) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (r.width < 4 || r.height < 4 || cs.visibility === "hidden" || cs.display === "none" || e.disabled || e.getAttribute("aria-disabled") === "true") continue;
      if (e.closest("[aria-hidden='true'], .sched-ticker, [style*='translateX']")) continue;
      e.setAttribute("data-walk-press", String(i++));
    }
  });
  const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-walk-press]" });
  for (const nodeId of nodeIds) {
    try {
      const { object } = await cdp.send("DOM.resolveNode", { nodeId });
      const look = async () => (await cdp.send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: PRESSED_LOOK, returnByValue: true })).result.value;
      const before = await look();
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active"] });
      const after = await look();
      await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
      if (before === after) out.push({ kind: "dead-tap", detail: (await cdp.send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: PRESSED_NAME, returnByValue: true })).result.value });
      asked++;
    } catch { failed++; /* a control that left the page while it was being asked */ }
  }
  // A check that could not ask is not a check that found nothing: the first cut of this one threw on every control and said the page was clean.
  if (failed > asked) out.push({ kind: "dead-tap", detail: `the check could not ask ${failed} of ${failed + asked} controls` });
  await page.evaluate(() => { document.getElementById("walk-still")?.remove(); document.querySelectorAll("[data-walk-press]").forEach((e) => e.removeAttribute("data-walk-press")); });
  return out;
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" });
const report = [];
let inventory = null;

for (const pass of PASSES) {
  const ctx = await browser.newContext({ viewport: { width: pass.w, height: pass.h }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, colorScheme: pass.dark ? "dark" : "light", reducedMotion: pass.reduce ? "reduce" : "no-preference" });
  // The menu folds (24 December 2026): every group stands open for the walk (a line that only folds is not a page, and pressing it would shut the next ones away), and the settings, which left it for the gear, are opened by the search.
  await ctx.addInitScript(() => localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })));
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const cdp = pass.press ? await ctx.newCDPSession(page) : null;
  if (cdp) { await cdp.send("DOM.enable"); await cdp.send("CSS.enable"); }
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
      // THE PLANTED CASE (PLANT=1): a walk that finds nothing proves nothing until it is shown to find something. Five faults are put
      // on the page, one for each check added on 27 December 2026, and the run fails unless each is caught where its pass can see it.
      if (PLANT) await page.evaluate(() => {
        const b = document.createElement("button"); b.className = "planted-unnamed"; b.style.cssText = "width:44px;height:44px;position:fixed;left:8px;bottom:8px;z-index:9";
        const m = document.createElement("div"); m.className = "planted-moves"; m.style.cssText = "width:40px;height:40px;position:fixed;right:8px;bottom:8px;z-index:9;background:#888";
        m.animate([{ opacity: 1 }, { opacity: 0.4 }], { duration: 900, iterations: Infinity });
        const w = document.createElement("div"); w.className = "card planted-light"; w.style.cssText = "position:fixed;left:0;top:30%;width:100%;height:40%;background:#fff;z-index:8";
        const t = document.createElement("button"); t.className = "planted-small"; t.setAttribute("aria-label", "Planted Small"); t.style.cssText = "width:24px;height:24px;position:fixed;left:8px;bottom:64px;z-index:9";
        // A control that draws nothing while pressed: its own inline style outranks the kit's answer and the browser's own pressed look,
        // which is the only way left to make one.
        const d = document.createElement("button"); d.className = "planted-dead"; d.setAttribute("aria-label", "Planted Dead"); d.style.cssText = "width:44px;height:44px;position:fixed;left:64px;bottom:8px;z-index:9;border:0;opacity:1!important;background:#888!important;color:#000!important";
        document.body.append(w, b, m, t, d);
      });
      const m = await page.evaluate(MEASURE);
      row.title = m.title; row.findings.push(...m.out);
      if (cdp) row.findings.push(...await deadTaps(page, cdp));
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
    if (INSIDE && !row.findings.some((f) => f.kind === "not-reached")) {
      let cands = [];
      try { cands = await page.evaluate(CANDS, INSIDE_MAX); } catch { /* the page went: nothing to press */ }
      const shut = async () => {
        for (let k = 0; k < 3; k++) {
          await page.keyboard.press("Escape").catch(() => {});
          await page.waitForTimeout(200);
          if (!(await page.locator(".sheet-scrim:visible, [role='dialog']:visible").count())) return;
          const way = page.locator(".sheet-scrim:visible, [role='dialog']:visible").last().getByRole("button", { name: /^(Cancel|Done|Close|Not Now|Keep It as It Is)$/ }).first();
          if (await way.count()) await way.click({ timeout: 1500 }).catch(() => {});
        }
        await page.goto(BASE, { waitUntil: "networkidle" }).catch(() => {});
      };
      for (let i = 0; i < cands.length; i++) {
        const sub = { pass: pass.name, route: `${label} > ${cands[i].name}`, taps: 3, inside: true, findings: [] };
        try {
          if (i > 0) { await open(label); if (pass.scale) await page.evaluate((n) => document.documentElement.style.setProperty("--type-scale", String(n)), pass.scale); await page.evaluate(CANDS, INSIDE_MAX); }
          const el = page.locator(`[data-walk-cand="${i}"]`).first();
          if (!(await el.count())) continue;
          // A notice the press BEFORE this one raised leaves by itself in a few seconds; it is let go first, or it is measured as if this
          // press had put it there (rotated, 2 January 2027: "HAiGEN Will Remember That" from one press stood on the next one's sheet).
          // One that stays, a failure, is still there after the wait and is measured.
          await page.waitForFunction(() => !document.querySelector(".toast-dock .toast"), null, { timeout: 7000 }).catch(() => {});
          await el.click({ timeout: 2500 });
          await page.waitForTimeout(550);
          const before = row.title;
          const at = await page.evaluate(() => ({ sheet: [...document.querySelectorAll(".sheet-scrim, [role='dialog']")].some((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== "none") }));
          if (PLANT) await page.evaluate(() => { const t = document.createElement("button"); t.className = "planted-small"; t.setAttribute("aria-label", "Planted Small"); t.style.cssText = "width:24px;height:24px;position:fixed;left:8px;bottom:64px;z-index:99999"; const top = [...document.querySelectorAll(".sheet-scrim, [role=dialog]")].filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== "none").pop(); (top || document.body).append(t); });
          const mm = await page.evaluate(MEASURE);
          if (!at.sheet && !mm.dialog && mm.title === before) continue; // a tick, a toggle, a fold: nothing opened
          sub.title = mm.title; sub.what = at.sheet || mm.dialog ? "sheet" : "page"; sub.findings.push(...mm.out);
          if (SHOTS) await page.screenshot({ path: `${OUT}/${pass.name.replace(/\W+/g, "-")}--${label.replace(/\W+/g, "-")}--in-${i}.png` });
          report.push(sub);
          // One step more (INSIDE=2): what this sheet opens over itself.
          if (DEEP && sub.what === "sheet") {
            let inner = [];
            try { inner = await page.evaluate(CANDS_IN, DEEP_MAX); } catch { /* the sheet went */ }
            for (let j = 0; j < inner.length; j++) {
              const deep = { pass: pass.name, route: `${label} > ${cands[i].name} > ${inner[j].name}`, taps: 4, inside: true, deep: true, what: "sheet", findings: [] };
              try {
                if (j > 0) {
                  await shut(); await open(label);
                  if (pass.scale) await page.evaluate((n) => document.documentElement.style.setProperty("--type-scale", String(n)), pass.scale);
                  await page.evaluate(CANDS, INSIDE_MAX);
                  await page.locator(`[data-walk-cand="${i}"]`).first().click({ timeout: 2500 });
                  await page.waitForTimeout(550);
                  await page.evaluate(CANDS_IN, DEEP_MAX);
                }
                const el2 = page.locator(`[data-walk-in="${j}"]`).first();
                if (!(await el2.count())) continue;
                const was = await page.evaluate(LAYERS);
                await el2.click({ timeout: 2500 });
                await page.waitForTimeout(550);
                const now = await page.evaluate(LAYERS);
                if (!now.n || (now.n <= was.n && now.head === was.head)) continue; // it shut the sheet, ticked or picked: nothing opened
                if (PLANT) await page.evaluate(() => { const t = document.createElement("button"); t.className = "planted-small"; t.setAttribute("aria-label", "Planted Small"); t.style.cssText = "width:24px;height:24px;position:fixed;left:8px;bottom:64px;z-index:99999"; const top = [...document.querySelectorAll(".sheet-scrim, [role=dialog]")].filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== "none").pop(); (top || document.body).append(t); });
                const m2 = await page.evaluate(MEASURE);
                deep.title = now.head || m2.title; deep.findings.push(...m2.out);
                if (SHOTS) await page.screenshot({ path: `${OUT}/${pass.name.replace(/\W+/g, "-")}--${label.replace(/\W+/g, "-")}--in-${i}-${j}.png` });
                report.push(deep);
              } catch { /* could not be pressed: nothing opened */ }
              finally { await page.evaluate(() => document.querySelectorAll(".planted-small").forEach((e) => e.remove())).catch(() => {}); }
            }
          }
        } catch { /* a control that could not be pressed opened nothing; the page's own checks already read it */ }
        finally { await page.evaluate(() => document.querySelectorAll(".planted-small").forEach((e) => e.remove())).catch(() => {}); await shut(); }
      }
      // What was pressed may have started something that stays (a workout begun leaves a page with no menu): the next page starts clean.
      if (cands.length) {
        await page.evaluate(async () => { localStorage.clear(); sessionStorage.clear(); try { for (const d of await indexedDB.databases()) if (d.name) indexedDB.deleteDatabase(d.name); } catch { /* an older engine: the reload is enough */ } }).catch(() => {});
        await page.goto(BASE, { waitUntil: "networkidle" }).catch(() => {});
        const again = page.getByText("Skip for now"); if (await again.count()) { await again.first().click().catch(() => {}); await page.waitForTimeout(400); }
      }
    }
  }
  await ctx.close();
}
await browser.close();

if (PLANT) {
  const missed = [];
  for (const r of report) {
    const has = (k) => r.findings.some((f) => f.kind === k && /planted/.test(f.detail));
    if (r.inside) { if (!has("small-tap")) missed.push(`${r.pass} | ${r.route} | small-tap, inside`); continue; }
    const pass = PASSES.find((p) => p.name === r.pass);
    if (r.findings.some((f) => f.kind === "not-reached")) continue;
    if (!has("unnamed")) missed.push(`${r.pass} | ${r.route} | unnamed`);
    if (!has("small-tap")) missed.push(`${r.pass} | ${r.route} | small-tap`);
    if (pass.reduce && !has("moves")) missed.push(`${r.pass} | ${r.route} | moves`);
    if (pass.dark && !has("light-in-dark")) missed.push(`${r.pass} | ${r.route} | light-in-dark`);
    if (pass.press && !has("dead-tap")) missed.push(`${r.pass} | ${r.route} | dead-tap`);
  }
  console.log(missed.length ? `planted and NOT caught:\n${missed.join("\n")}` : `planted and caught on all ${report.length} renders`);
  process.exit(missed.length ? 1 : 0);
}
const real = (f) => f.kind !== "trimmed";
const bad = report.filter((r) => r.findings.some(real));
writeFileSync(`${OUT}/report.json`, JSON.stringify({ base: BASE, seeded: !!process.env.SEEDED, inventory, report }, null, 1));
console.log(`${inventory.length} routes x ${PASSES.length} passes = ${report.length} renders (${process.env.SEEDED ? "seeded" : "fresh account"})`);
if (INSIDE) { const inn = report.filter((r) => r.inside); console.log(`inside: ${inn.filter((r) => r.what === "sheet" && !r.deep).length} sheets and ${inn.filter((r) => r.what === "page").length} pages one step in${DEEP ? `, ${inn.filter((r) => r.deep).length} sheets two steps in` : ""}`); }
console.log(`trimmed on purpose (ellipsis): ${report.reduce((n, r) => n + r.findings.filter((f) => f.kind === "trimmed").length, 0)}`);
for (const r of bad) for (const f of r.findings.filter(real)) console.log(`${r.pass} | ${r.route} | ${f.kind} | ${f.detail}`);
console.log(bad.length ? `\n${bad.length} renders with findings` : "\nNo findings");
process.exit(bad.length ? 1 : 0);
