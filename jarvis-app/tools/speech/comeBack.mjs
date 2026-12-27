// A RETURN IS NOT A FRESH OPEN (line 25 of Dave's list of 26 December 2026, "Reopen where you left off"; src/shell/lastPlace.ts).
//
// The walk of the real app at 430, light and dark, signed in to a stand-in account: he is reading down Contacts, the page is thrown
// away (a reload is the nearest a browser has to what iOS does to a page in the background), and he is back where he was, as far down
// as he was, with the one Back leading to the conversation. Then the cases that must NOT put him back: he left on the conversation,
// thirty-one minutes went by, a link named somewhere else. And the return still opens with the server silent.
//
//   SPEECH_LAB=<scratch> CHROMIUM_PATH=<chromium> node tools/speech/comeBack.mjs
//
// It exits 1 on a miss. Chromium with a stand-in server: never his iPhone, never the live site, and a reload is not iOS discarding a page.
import crypto from "node:crypto";
import fs from "node:fs";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";

const port = 4877, base = `http://127.0.0.1:${port}`, srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const out = { runs: [] }, misses = [];
fs.mkdirSync(`${S}/walk`, { recursive: true });
const KEY = `jarvis.place.last.v1:${USER.id}`;
const today = new Date().toLocaleDateString("en-CA");

for (const scheme of ["light", "dark"]) {
  const context = await browser.newContext({ ...VIEW, colorScheme: scheme });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); };
  put("profile", { name: "Stand In", onboarded: true, areasSeeded: true });
  for (let i = 0; i < 6; i++) put("task", { text: `Call the plumber ${i}`, done: false, due: today });
  // A list long enough to be read down: a page that folds (Full Day) opens short again, so it proves no place.
  for (let i = 0; i < 80; i++) put("person", { name: `Probe Person ${String(i).padStart(2, "0")}`, group: "contacts" });
  // Every fold of the menu stands open, as if he left it so.
  await context.addInitScript(() => { try { localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })); } catch { /* the walk says so below */ } });
  for (let i = 0; i < 12; i++) put("chat_message", { role: i % 2 ? "jarvis" : "user", text: `saved line ${i}`, ts: new Date(Date.now() - 300_000 + i * 5000).toISOString() });
  await context.route(`${base}/api/**`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));

  const run = { scheme }, miss = (m) => misses.push(`${scheme}: ${m}`);
  let page = await context.newPage();
  const errors = []; context.on("weberror", (e) => errors.push(String(e.error()).slice(0, 300)));
  const kept = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), KEY);
  const top = () => page.evaluate(() => Math.round(document.querySelector(".app-scroll")?.scrollTop ?? -1));
  const title = () => page.locator(".shell-bar").first().innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => "");
  const splashGone = () => page.evaluate(() => { const e = document.getElementById("splash"); return !e || getComputedStyle(e).opacity === "0"; });
  const onConversation = async () => (await page.locator("textarea").first().isVisible().catch(() => false)) && (await page.getByText("saved line 11").first().isVisible().catch(() => false));
  const menu = async (label) => {
    await page.getByRole("button", { name: /menu/i }).first().click();
    await page.locator(".side-line", { hasText: label }).first().click();
    await page.waitForTimeout(250);
  };
  const pageSays = (words) => page.evaluate((w) => (document.querySelector(".app-scroll")?.innerText ?? "").includes(w), words);

  // 1. A fresh open: the conversation, and nothing kept.
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.locator("textarea").first().waitFor({ timeout: 20_000 });
  await page.getByText("saved line 11").first().waitFor({ timeout: 10_000 });
  run.freshKeeps = await kept();
  if (run.freshKeeps !== null) miss("a fresh open kept a place");

  // 2. He opens Contacts from the menu and reads down it.
  await menu(/^Contacts/);
  await page.getByText("Probe Person 03").first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelector(".app-scroll").scrollTop = 900; });
  await page.waitForTimeout(400);
  run.readTo = await top();
  if (run.readTo < 300) miss(`Contacts is not long enough to prove a place on (${run.readTo})`);
  run.keptBeforeHide = await kept();
  if (run.keptBeforeHide?.place?.key !== "contacts") miss("the place was not written when it changed: " + JSON.stringify(run.keptBeforeHide));
  if (run.keptBeforeHide?.scroll !== 0) miss("the scroll was written before the page was hidden");
  await page.screenshot({ path: `${S}/walk/back-${scheme}-1-reading.png` });

  // 3. The page is thrown away and he is back.
  const t0 = Date.now();
  await page.reload({ waitUntil: "domcontentloaded" });
  const there = await page.getByText("Probe Person 03").first().waitFor({ state: "attached", timeout: 15_000 }).then(() => true, () => false);
  run.backInMs = there ? Date.now() - t0 : null;
  if (!there) miss("the reload did not come back to Contacts");
  await page.waitForTimeout(2500);
  run.backAt = await top();
  if (Math.abs(run.backAt - run.readTo) > 40) miss(`he was at ${run.readTo} and is back at ${run.backAt}`);
  run.backTitle = await title();
  if (!(await pageSays("Contacts"))) miss("the page does not say it is Contacts");
  if (!/Conversation/.test(run.backTitle)) miss("the one Back does not say Conversation: " + run.backTitle);
  run.splashGone = await splashGone();
  if (!run.splashGone) miss("the launch screen is still up");
  run.boxHidden = !(await page.locator("textarea").first().isVisible().catch(() => false));
  await page.screenshot({ path: `${S}/walk/back-${scheme}-2-back.png` });
  // The line of the menu that is lit is the page he is on.
  await page.getByRole("button", { name: /menu/i }).first().click();
  run.lit = await page.locator(".side-line[aria-current=page] .side-words").allInnerTexts();
  if (run.lit.join() !== "Contacts") miss("the menu lights " + JSON.stringify(run.lit));
  await page.screenshot({ path: `${S}/walk/back-${scheme}-3-menu.png` });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 4. Back is the conversation, and a reload there is a fresh open.
  await page.locator(".shell-back button:visible").first().click();
  await page.getByText("saved line 11").first().waitFor({ timeout: 10_000 });
  run.keptOnConversation = await kept();
  if (run.keptOnConversation !== null) miss("a place is still kept after he went back to the conversation");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("textarea").first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  run.freshAfterConversation = await onConversation();
  if (!run.freshAfterConversation) miss("a reload on the conversation did not open on the conversation");

  // 5. Thirty-one minutes away is a fresh open. The page is closed on Schedule and the kept time is moved back by hand.
  await menu(/^Schedule/);
  await page.waitForTimeout(1200);
  await page.close();
  page = await context.newPage();
  await page.goto(base + "/version.json");
  run.keptOnClose = await kept();
  if (run.keptOnClose?.place?.key !== "schedule") miss("closing the page on Schedule did not keep it: " + JSON.stringify(run.keptOnClose));
  await page.evaluate((k) => { const v = JSON.parse(localStorage.getItem(k)); v.when -= 31 * 60_000; localStorage.setItem(k, JSON.stringify(v)); }, KEY);
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.locator("textarea").first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  run.after31min = await onConversation();
  if (!run.after31min) miss("thirty-one minutes later it did not open on the conversation");

  // 6. A link that names somewhere wins over a return.
  await menu(/^Schedule/);
  await page.waitForTimeout(1200);
  await page.close();
  page = await context.newPage();
  await page.goto(base + "/capture?mode=type", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  run.linkTitle = await title();
  // The link's own box is over the conversation, and the page he left is not what came up.
  run.linkOnConversation = /HAiGEN/.test(run.linkTitle) && (await pageSays("saved line")) && !(await pageSays("Schedule"));
  run.linkBox = await page.getByText(/^quick capture$/i).first().isVisible().catch(() => false);
  if (!run.linkOnConversation || !run.linkBox) miss("a capture link was not answered with its box over the conversation: " + run.linkTitle);
  await page.screenshot({ path: `${S}/walk/back-${scheme}-4-link.png` });

  // 7. The server takes every request and answers none, and he comes back to Schedule all the same.
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.locator("textarea").first().waitFor({ timeout: 15_000 });
  await menu(/^Schedule/);
  await page.waitForTimeout(1200);
  const hang = () => { /* never answered */ };
  await context.route("https://standin.supabase.co/**", hang);
  await context.route(`${base}/api/**`, hang);
  const t1 = Date.now();
  await page.reload({ waitUntil: "domcontentloaded" });
  const silentBack = await page.waitForFunction(() => /Schedule/.test(document.querySelector(".app-scroll")?.textContent ?? ""), null, { timeout: 9_000 }).then(() => true, () => false);
  run.silentBackInMs = silentBack ? Date.now() - t1 : null;
  if (!silentBack) miss("with the server silent the return did not open inside nine seconds");
  await page.waitForTimeout(3000);
  run.silentSplashGone = await splashGone();
  if (!run.silentSplashGone) miss("with the server silent the launch screen stayed up");
  await page.screenshot({ path: `${S}/walk/back-${scheme}-5-silent.png` });

  run.errors = errors;
  if (errors.length) miss("page errors: " + errors.join(" | "));
  out.runs.push(run);
  await context.close();
}

await browser.close();
srv.close();
out.misses = misses;
console.log(JSON.stringify(out, null, 2));
process.exit(misses.length ? 1 : 0);
