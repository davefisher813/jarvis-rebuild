// THE HANDOVER AND THE FOUR LANES (Alfred's order of 26 December 2026): the real app at 430, signed in to a stand-in account with three
// open tasks, one of them two days late. Opening the conversation must say ONE line (how many, and the one to start with), the same
// count as the menu's mark and the Needs You page; typing must not move or remove it; a swipe takes the line away and the late task is
// still on Needs You; the next open says nothing more; the switch on Needs You turns it off. Light and dark.
// Chromium, not his iPhone; the database is a stand-in and nothing real is reached.   node handover.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const iso = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return d.toLocaleDateString("en-CA"); };
const results = {};
for (const pass of ["light", "dark"]) {
  const port = 4800 + Math.floor(Math.random() * 100);
  const srv = await serve(`${S}/dist-new`, port);
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW, colorScheme: pass });
  await standInBackend(context);
  // Every open here is a fresh one, on the conversation. Inside thirty minutes the app goes back to where he was (shell/lastPlace.ts, 27 December 2026), so after
  // the Needs You step each reload stood on that page: the line was looked for where it is never drawn, and "not said again" was true of the wrong page.
  await context.addInitScript(() => { try { for (const k of Object.keys(localStorage)) if (k.startsWith("jarvis.place.last.")) localStorage.removeItem(k); } catch { /* no storage on a blank page */ } });
  const rows = await itemTable(context, USER);
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
  put("profile", { name: "Stand In", onboarded: true });
  put("task", { text: "pay the electrician", done: false, due: iso(2) });
  put("task", { text: "send the league schedule", done: false, due: iso(0) });
  put("task", { text: "book the court for saturday", done: false, due: iso(0) });
  // A SAVED THREAD (Alfred's check on Dave's account, 27 December 2026: no line on three loads). The first walk had an empty one, and the
  // line was cancelled by a real thread arriving from the server. Forty lines from yesterday, his and HAiGEN's, longer than the screen.
  // Half from yesterday (the main conversation folds those away) and half from the last few minutes, which are drawn.
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const then = (i) => i < 20 ? Date.now() - 26 * 3_600_000 + i * 60_000 : Math.max(midnight.getTime() + 1000 + i, Date.now() - 300_000 + i * 5000);
  for (let i = 0; i < 40; i++) put("chat_message", { role: i % 2 ? "jarvis" : "user", text: i % 2 ? `Saved. That is line ${i} of the saved thread, and it runs long enough to wrap onto a second line.` : `note ${i} about the league`, ts: new Date(then(i)).toISOString() });
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const load = async () => {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  };
  const shot = (n) => page.screenshot({ path: `${OUT}/handover-${pass}-${n}.png` });
  const line = page.locator("[data-handover]");
  const res = (results[pass] = {});
  try {
    await load();
    await line.waitFor({ timeout: 20000 });
    await page.waitForTimeout(600);
    res.said = (await line.innerText()).replace(/\s+/g, " ").replace(/ ?Dismiss$/, "").trim();
    res.lines = await line.count();
    res.threadLines = await page.locator(".chat-thread .chat-row").count();
    res.newestInThread = await page.evaluate(() => { const l = document.querySelector("[data-handover]"), rows = [...document.querySelectorAll(".chat-thread .chat-row")]; return !!l && rows.length > 0 && rows.every((r) => r.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING); });
    const box = await line.boundingBox();
    res.inView = !!box && box.y > 0 && box.y + box.height < 932;
    res.sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    res.theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await shot("1-open");
    // Typing moves nothing: the line stays where it is, to the pixel.
    const before = await line.boundingBox();
    await page.locator("textarea").first().click();
    await page.keyboard.type("milk", { delay: 40 });
    await page.waitForTimeout(300);
    const after = await line.boundingBox();
    res.typingMoved = !before || !after ? "line left" : Math.round(Math.abs(after.y - before.y) + Math.abs(after.height - before.height));
    for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
    // The menu's mark and the Needs You page count the same.
    await page.getByRole("button", { name: /menu/i }).first().click();
    res.menuMark = await page.getByRole("button", { name: /^My Day/ }).first().innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => null);
    await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    if (await page.locator(".sidebar-scrim, .side-scrim").count()) await page.mouse.click(420, 400);
    await page.waitForTimeout(300);
    // The name is the door: it opens Needs You, where the same count and the late task stand.
    await line.locator(".said-name").click();
    await page.getByText("2 Days Late").first().waitFor({ timeout: 15000 });
    res.needsLead = (await page.locator(".needs-page").first().innerText()).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 3).join(" | ");
    res.switch = await page.getByRole("switch", { name: /Say What Needs You/ }).getAttribute("aria-checked");
    await shot("2-needs-you");
    // Back at the conversation: handed over once, it is not said again today.
    await load();
    await page.waitForTimeout(2500);
    res.onConversation = await page.locator(".chat-thread .chat-row").count() > 0 && !(await page.locator(".needs-page").isVisible().catch(() => false));
    res.saidAgain = await line.count();
    // A fresh phone (nothing remembered): swipe it away with the key a screen reader gets, and the task is still on Needs You.
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("haigen.handover.")) localStorage.removeItem(k); });
    await load();
    await line.waitFor({ timeout: 20000 });
    await line.locator(".swipe-away-key").evaluate((b) => b.click());
    await page.waitForTimeout(600);
    res.afterSwipe = await line.count();
    await page.getByRole("button", { name: /menu/i }).first().click();
    // My Day stands open the first time since 28 December 2026; press it only when its lines are folded away.
    if (!(await page.getByRole("button", { name: /^Needs You/ }).count())) await page.getByRole("button", { name: /^My Day/ }).first().click();
    await page.getByRole("button", { name: /^Needs You/ }).first().click();
    await page.getByText("2 Days Late").first().waitFor({ timeout: 15000 });
    res.stillOnNeeds = await page.getByText("Pay the Electrician").count() > 0;
    // His switch: off, and the next open says nothing even with nothing remembered.
    await page.getByRole("switch", { name: /Say What Needs You/ }).click();
    res.switchOff = await page.getByRole("switch", { name: /Say What Needs You/ }).getAttribute("aria-checked");
    await shot("3-switch-off");
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("haigen.handover.")) { const v = JSON.parse(localStorage.getItem(k)); delete v.had; localStorage.setItem(k, JSON.stringify(v)); } });
    await load();
    await page.waitForTimeout(3000);
    res.offSays = await line.count();
  } catch (e) { res.error = String(e).split("\n")[0].slice(0, 200); await shot("error").catch(() => {}); }
  res.errors = errors;
  await browser.close(); srv.close();
}
console.log(JSON.stringify(results, null, 1));
// A walk that could not find the line has failed, and says so to whatever ran it.
if (Object.values(results).some((r) => r.error || r.lines !== 1 || !r.newestInThread || !r.inView || !r.onConversation || r.saidAgain || r.afterSwipe || !r.stillOnNeeds || r.offSays || r.errors.length)) process.exit(1);
