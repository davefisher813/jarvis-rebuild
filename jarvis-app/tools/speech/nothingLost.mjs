// NOTHING HE TYPES IS LOST (Dave's list, first of the four Duet named, 27 December 2026): the real app at 430, a stand-in account with a
// saved thread, light and dark. A draft in the conversation survives a reload (a crash, or iOS closing the app), a trip to his agents and
// back, and the Room's own draft survives too; a save the server refuses gives him his words back in the box with one notice; and a
// message's menu opens on a held finger, on his own line and on HAiGEN's. Chromium, not his iPhone; the database is a stand-in.
//   node nothingLost.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const results = {};
for (const pass of ["light", "dark"]) {
  const port = 5000 + Math.floor(Math.random() * 90);
  const srv = await serve(`${S}/dist-new`, port);
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW, colorScheme: pass });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  // The one switch of this walk: while it is on, the server refuses every new chat line (a 403, which is final and is never tried again).
  const refuse = { on: false, seen: 0 };
  await context.route("https://standin.supabase.co/rest/v1/item**", async (route) => {
    const req = route.request();
    if (refuse.on && req.method() === "POST" && /chat_message/.test(req.postData() || "")) {
      refuse.seen++;
      return route.fulfill({ status: 403, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ code: "42501", message: "refused by the stand-in" }) });
    }
    return route.fallback();
  });
  await context.route("**/api/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: "Understood.", toolCalls: [], stop: "end_turn" }) }));
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
  put("profile", { name: "Stand In", onboarded: true });
  const ids = [];
  for (let i = 0; i < 6; i++) ids.push(put("chat_message", { role: i % 2 ? "jarvis" : "user", ts: new Date(Date.now() - 600_000 + i * 20_000).toISOString(), text: i % 2 ? `Saved. That is line ${i}.` : `my own line ${i}` }));
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const res = (results[pass] = {});
  const shot = (n) => page.screenshot({ path: `${OUT}/lost-${pass}-${n}.png` });
  const box = () => page.locator("textarea.chat-box").last();
  const boxText = () => box().inputValue().catch(() => null);
  const open = async () => {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
    await box().waitFor({ timeout: 20000 });
  };
  const front = (name) => page.locator(".front-switch").getByRole("tab", { name }).click();
  try {
    await open();
    res.theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    // 1. A draft, then the app is gone and opened again.
    const DRAFT = "half a thought about the lease, not sent";
    await box().click(); await page.keyboard.type(DRAFT, { delay: 8 });
    await page.waitForTimeout(600);
    await open();
    res.afterReload = await boxText();
    // 2. To his agents and back.
    await front(/the room/i); await page.waitForTimeout(900);
    res.roomBoxStartsEmpty = await boxText();
    const ROOM = "for the team, still thinking";
    await box().click(); await page.keyboard.type(ROOM, { delay: 8 });
    await page.waitForTimeout(600);
    await front(/haigen/i); await page.waitForTimeout(900);
    res.afterSwitch = await boxText();
    await open();
    await front(/the room/i); await page.waitForTimeout(900);
    res.roomAfterReload = await boxText();
    await front(/haigen/i); await page.waitForTimeout(600);
    res.mainStillThere = await boxText();
    await shot("draft");
    // 3. A save the server refuses: his words come back to the box, with one notice, and nothing is on the server.
    await box().fill("");
    const SENT = "remember the plumber comes at noon";
    refuse.on = true;
    const before = [...rows.values()].filter((r) => r.entity_type === "chat_message").length;
    await box().click(); await page.keyboard.type(SENT, { delay: 8 });
    await page.getByRole("button", { name: "Send" }).last().click();
    await page.waitForTimeout(5000);
    res.refused = {
      asked: refuse.seen > 0,
      backInBox: await boxText(),
      onServer: [...rows.values()].filter((r) => r.entity_type === "chat_message").length - before,
      notices: await page.locator(".chat-dock .email-note, .chat-dock [role=status], .chat-dock [role=alert]").allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean)),
    };
    await shot("refused");
    refuse.on = false;
    // and the same words go when the server takes them
    await page.getByRole("button", { name: "Send" }).last().click();
    await page.waitForTimeout(3000);
    res.sentAfter = { onServer: [...rows.values()].some((r) => r.entity_type === "chat_message" && r.data.text === SENT), boxEmpty: (await boxText()) === "" };
    // 4. The menu opens on a held finger: his own line, then HAiGEN's.
    const hold = async (id) => {
      const el = page.locator(`[data-mid="${id}"] .chat-bubble`).first();
      await el.scrollIntoViewIfNeeded();
      const b = await el.boundingBox();
      const cdp = await context.newCDPSession(page);
      const pt = [{ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt });
      await page.waitForTimeout(750);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(400);
      const words = await page.locator(".action-sheet").first().locator("button").allInnerTexts().catch(() => []);
      await page.keyboard.press("Escape"); await page.waitForTimeout(300);
      if (await page.locator(".action-sheet").count()) { await page.locator(".sheet-scrim").first().click({ position: { x: 10, y: 10 } }).catch(() => {}); await page.waitForTimeout(300); }
      return words;
    };
    res.heldMine = await hold(ids[4]);
    res.heldTheirs = await hold(ids[5]);
    res.sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  } catch (e) { res.error = String(e).split("\n").slice(0, 3).join(" | ").slice(0, 400); await shot("error").catch(() => {}); }
  res.errors = errors;
  await browser.close(); srv.close();
}
fs.writeFileSync(`${OUT}/nothingLost.json`, JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
