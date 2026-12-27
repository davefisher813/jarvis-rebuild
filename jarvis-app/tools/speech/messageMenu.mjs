// EVERYTHING HE CAN DO WITH A MESSAGE (Dave, 26 December 2026): the real app at 430, signed in to a stand-in account with a saved thread
// (yesterday's lines folded away, today's on the page). Each action in a message's menu is taken once and read back from what the app
// wrote: an edit, a reaction, a star, a pin, a reply that quotes, a task, a reminder, a note, an event, a forward, a translation (a
// scripted model), a delete into the Trash with Undo, then the conversation's own search (one slip forgiven) and a jump to a day.
// Light and dark. Chromium, not his iPhone; the database and the model are stand-ins.   node messageMenu.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const results = {};
for (const pass of ["light", "dark"]) {
  const port = 4900 + Math.floor(Math.random() * 90);
  const srv = await serve(`${S}/dist-new`, port);
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW, colorScheme: pass, permissions: ["clipboard-read", "clipboard-write"] });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  // The Trash keeps its copies in scalar_setting: a stand-in that holds what is written, so the Trash page can read it back.
  const settings = new Map();
  await context.route("https://standin.supabase.co/rest/v1/scalar_setting**", async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const headers = { "access-control-allow-origin": "*" };
    const send = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const key = (u.searchParams.get("key") || "");
    if (m === "POST") { const b = JSON.parse(req.postData() || "{}"); for (const r of Array.isArray(b) ? b : [b]) settings.set(r.key, r); return send([], 201); }
    if (m === "DELETE") { if (key.startsWith("eq.")) settings.delete(key.slice(3)); return send([]); }
    const like = key.startsWith("like.") ? key.slice(5).replace(/%$/, "") : null;
    return send([...settings.values()].filter((r) => (like ? r.key.startsWith(like) : key.startsWith("eq.") ? r.key === key.slice(3) : true)));
  });
  const asked = [];
  await context.route("**/api/**", async (route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {}
    asked.push({ kind: body.kind, system: String(typeof body.system === "string" ? body.system : JSON.stringify(body.system ?? "")).slice(0, 80), last: JSON.stringify(body.messages?.at(-1)?.content ?? "").slice(0, 4000) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body.kind === "translate" ? { text: "Paga al electricista el viernes." } : { text: "Understood.", toolCalls: [], stop: "end_turn" }) });
  });
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
  put("profile", { name: "Stand In", onboarded: true });
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const then = (i) => i < 12 ? Date.now() - 26 * 3_600_000 + i * 60_000 : Math.max(midnight.getTime() + 1000 + i, Date.now() - 300_000 + i * 5000);
  const ids = [];
  for (let i = 0; i < 20; i++) ids.push(put("chat_message", { role: i % 2 ? "jarvis" : "user", ts: new Date(then(i)).toISOString(),
    text: i === 3 ? "Yesterday you said the electrician quoted four hundred dollars for the panel." : i === 14 ? "pay the electrician on friday" : i === 15 ? "Noted. The electrician is on your list for Friday." : i % 2 ? `Saved. That is line ${i} of the saved thread.` : `line ${i} of what I said` }));
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const res = (results[pass] = {});
  const shot = (n) => page.screenshot({ path: `${OUT}/menu-${pass}-${n}.png` });
  const row = (id) => page.locator(`[data-mid="${id}"]`);
  const data = (id) => rows.get(id)?.data;
  const of = (type) => [...rows.values()].filter((r) => r.entity_type === type);
  const open = async (id) => { await row(id).locator(".row-menu-btn").last().evaluate((b) => b.click()); await page.locator(".action-sheet").first().waitFor({ timeout: 8000 }); };
  const pick = async (name) => { await page.locator(".action-sheet button", { hasText: name }).first().click(); await page.waitForTimeout(350); };
  const more = async (id, name) => { await open(id); await pick(/^More$/); await pick(name); };
  const toast = () => page.locator(".toast").last().innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => null);
  const wait = (ms = 500) => page.waitForTimeout(ms);
  try {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
    const mine = ids[14], theirs = ids[15];
    await row(mine).waitFor({ timeout: 20000 });
    res.theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));

    // 1. The menu itself: what stands on the first sheet, and the reactions over it.
    await open(mine);
    res.firstSheet = await page.locator(".action-sheet").first().locator("button").allInnerTexts();
    res.reactions = await page.locator(".chat-react-pick").count();
    res.reactTap = await page.locator(".chat-react-pick").first().evaluate((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    await wait(400);
    await shot("1-menu");
    await page.locator(".chat-react-pick").first().click(); await wait();
    res.reacted = data(mine).react;
    res.reactChip = await row(mine).locator(".chat-reacted").count();

    // 2. Star and pin: said under the message, and the pinned message named at the top.
    await open(mine); await pick(/^Star$/); await wait();
    await more(mine, /^Pin to Top$/); await wait();
    res.marks = (await row(mine).locator(".chat-marks").innerText()).replace(/\s+/g, " ").trim();
    res.pinnedLine = await page.locator(".chat-pinned").innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => null);
    res.starStored = !!data(mine).star; res.pinStored = !!data(mine).pin;
    await shot("2-marks-pinned");
    // The pinned line stays under the bar as he scrolls, on plain page colour, and never under the clock.
    res.pinStays = await page.evaluate(async () => {
      const sc = document.querySelector(".app-scroll"), pin = document.querySelector(".chat-pinned"), bar = document.querySelector(".shell-top, .top-bar, header");
      const before = Math.round(pin.getBoundingClientRect().top);
      sc.scrollTop = sc.scrollHeight; await new Promise((r) => setTimeout(r, 300));
      const r = pin.getBoundingClientRect(), b = bar?.getBoundingClientRect();
      const cs = getComputedStyle(pin);
      return { before, after: Math.round(r.top), barBottom: b ? Math.round(b.bottom) : null, scrolled: Math.round(sc.scrollTop), bg: cs.backgroundColor, blur: cs.backdropFilter || cs.webkitBackdropFilter || "none", marksInk: getComputedStyle(document.querySelector(".chat-user .chat-marks")).color };
    });
    await shot("2b-pinned-scrolled");

    // 3. Edit his words where they stand, then Undo puts them back.
    await open(mine); await pick(/^Edit$/);
    const field = page.getByRole("textbox", { name: "Your message", exact: true });
    await field.fill("pay the electrician on friday morning");
    await shot("3-edit-sheet");
    await page.getByRole("button", { name: "Save", exact: true }).click(); await wait(700);
    res.edited = { text: data(mine).text, mark: /Edited/.test(await row(mine).innerText()), toast: await toast() };
    await page.locator(".toast button", { hasText: "Undo" }).click(); await wait(700);
    res.editUndone = { text: data(mine).text, edited: data(mine).edited ?? null };

    // 4. Reply quoting HAiGEN's line: named above the box, carried on what he sends, and told to the model as a quote.
    await open(theirs); await pick(/^Reply$/);
    res.replyingLine = await page.locator("[data-replying]").innerText().then((t) => t.replace(/\s+/g, " ").trim()).catch(() => null);
    await shot("4-replying");
    const box = page.locator("#chat-dock-host textarea");
    await box.fill("what did that cost again, roughly speaking, do you know");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page.locator(".chat-quote").last().waitFor({ timeout: 15000 }); await wait(1500);
    const sent = of("chat_message").find((r) => r.data.text?.startsWith("what did that cost"));
    res.reply = { stored: sent?.data.reply ?? null, quoteDrawn: (await page.locator(".chat-quote").last().innerText()).replace(/\s+/g, " ").trim(), lineGone: await page.locator("[data-replying]").count(),
      modelSaw: asked.map((a) => a.last).find((l) => /Replying to/.test(l)) ?? null };
    await shot("4b-reply-sent");

    // 5. A task, a reminder, a note and an event, each from one message and each with its receipt.
    await open(mine); await pick(/^Make a Task$/); await wait(700);
    res.task = { made: of("task").filter((r) => !r.data.reminder).map((r) => r.data.text), toast: await toast() };
    await open(mine); await pick(/^Remind Me$/);
    await shot("5-remind-sheet");
    res.remindChips = await page.locator(".chat-when-chips .chip").allInnerTexts();
    await page.getByRole("button", { name: "Tomorrow Morning" }).click();
    await page.getByRole("button", { name: "Set", exact: true }).click(); await wait(800);
    const rem = of("task").find((r) => r.data.reminder);
    res.reminder = { text: rem?.data.text, time: rem?.data.reminder?.time, repeat: rem?.data.reminder?.repeat, day: rem?.data.reminder?.startDate, toast: await toast() };
    await more(mine, /^Make a Note$/); await wait(900);
    res.note = { made: of("note").map((r) => r.data.title), toast: await toast() };
    await more(mine, /^Make an Event$/);
    res.eventNeeds = await page.locator(".xs-note").last().innerText().catch(() => null);
    // A dim Save takes the tap and saves nothing while the day or the time is missing.
    await page.getByRole("button", { name: "Save", exact: true }).click(); await wait(500);
    res.eventSavedWithoutTime = of("event").length;
    await page.getByLabel("Event time").fill("15:30");
    await page.locator(".sheet-form .chip", { hasText: "Tomorrow" }).first().click();
    await shot("6-event-sheet");
    await page.getByRole("button", { name: "Save", exact: true }).click(); await wait(900);
    res.event = { made: of("event").map((r) => [r.data.title, r.data.date, r.data.start]), toast: await toast() };

    // 6. Select part of it, translate it, forward it to the Room's box as a draft.
    await more(theirs, /^Select Text$/);
    res.selectSheet = { words: (await page.locator(".chat-select-words").innerText()).slice(0, 60), copySelectionOff: await page.locator(".action-sheet button", { hasText: "Copy Selection" }).isDisabled() };
    await page.locator(".chat-select-words").evaluate((el) => { const r = document.createRange(); r.setStart(el.firstChild, 0); r.setEnd(el.firstChild, 5); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event("selectionchange")); });
    await wait(300);
    await shot("7-select-text");
    await page.locator(".action-sheet button", { hasText: "Copy Selection" }).click(); await wait(500);
    res.copiedPart = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => "unread: " + String(e).slice(0, 40));
    await more(mine, /^Translate$/);
    res.languages = (await page.locator(".action-sheet").first().locator("button").allInnerTexts()).slice(0, 4);
    await pick(/^Spanish$/); await wait(900);
    res.translation = (await page.locator(".chat-select-words").innerText()).trim();
    await shot("8-translated");
    await page.locator(".action-sheet button.cancel").click(); await wait(300);
    await more(mine, /^Forward$/);
    res.forwardTo = await page.locator(".action-sheet").first().locator("button").allInnerTexts();
    await pick(/The Room/); await wait(500);
    res.roomDraft = await page.evaluate((k) => localStorage.getItem(k), `jarvis.box.v1.room:${USER.id}`).then((v) => v && JSON.parse(v).text).catch(() => null)
      ?? await page.evaluate(() => Object.entries(localStorage).filter(([k]) => /room:/.test(k)).map(([k, v]) => k + "=" + v.slice(0, 80)));

    // 7. Delete asks once, the message goes to the Trash, and Undo brings it back under its own id.
    const doomed = ids[16];
    await more(doomed, /^Delete$/);
    res.deleteAsks = await page.getByRole("dialog").last().innerText().then((t) => t.replace(/\s+/g, " ").trim());
    await shot("9-delete-asks");
    await page.getByRole("button", { name: "Delete Message" }).click(); await wait(900);
    res.deleted = { gone: !rows.has(doomed), onPage: await row(doomed).count(), inTrash: [...settings.keys()].includes("trash." + doomed) || await page.evaluate((id) => Object.values(localStorage).some((v) => v.includes(id)), doomed), toast: await toast() };
    await page.locator(".toast button", { hasText: "Undo" }).click(); await wait(900);
    res.deleteUndone = { back: rows.has(doomed), onPage: await row(doomed).count() };
    await more(doomed, /^Delete$/); await page.getByRole("button", { name: "Delete Message" }).click(); await wait(900);

    // 8. Search inside the conversation, with a slip in the word; the hit is in yesterday's folded lines, and a tap goes to it.
    const gapNow = () => page.evaluate(() => { const p = document.querySelector(".app-scroll"), rows = [...document.querySelectorAll(".app-scroll [data-mid]")]; if (!p || !rows.length) return null; const top = p.getBoundingClientRect().top, foot = Math.max(...rows.map((r) => r.getBoundingClientRect().bottom - top + p.scrollTop)); return { gap: Math.round(p.scrollHeight - foot), scrollHeight: p.scrollHeight, threads: document.querySelectorAll(".chat-thread").length, mids: rows.length, ids: new Set(rows.map((r) => r.getAttribute("data-mid"))).size }; });
    res.gapFolded = await gapNow();
    await page.locator(".chat-earlier-door").click(); await wait(600);
    res.gapOpen = await gapNow();
    // On a page long enough to scroll a long way, the pinned line is still right under the bar at the foot.
    res.pinAtFoot = await page.evaluate(async () => { const sc = document.querySelector(".app-scroll"), pin = document.querySelector(".chat-pinned"); sc.scrollTop = sc.scrollHeight; await new Promise((r) => setTimeout(r, 300)); return { scrolled: Math.round(sc.scrollTop), pinTop: Math.round(pin.getBoundingClientRect().top), pageTop: Math.round(sc.getBoundingClientRect().top) }; });
    await shot("2c-pinned-at-foot");
    await page.locator(".chat-earlier-door").click(); await wait(400);
    await more(mine, /^Search This Conversation$/);
    await page.getByRole("searchbox", { name: "Search this conversation" }).fill("electrican quoted");
    await wait(500);
    res.search = { near: await page.getByText("These Are Close").count(), hits: await page.locator(".chat-said-row").allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, " ").trim().slice(0, 90))) };
    await shot("10-search");
    await page.locator(".chat-said-row").first().click();
    // The older days unfold first, so the line is looked for until it is on the screen (five seconds at most), never after one fixed wait.
    res.jumped = false;
    for (let t = 0; t < 25 && !res.jumped; t++) {
      await wait(200);
      res.jumped = await row(ids[3]).evaluate((el) => { const r = el.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }).catch(() => false);
    }
    if (!res.jumped) res.jumpState = await page.evaluate((id) => { const p = document.querySelector(".app-scroll"), el = document.querySelector(`[data-mid="${id}"]`), t = document.querySelector(".chat-thread"); const r = (e) => e ? (({ top, bottom, height }) => ({ top: Math.round(top), bottom: Math.round(bottom), height: Math.round(height) }))(e.getBoundingClientRect()) : null; return { scrollTop: p?.scrollTop, scrollHeight: p?.scrollHeight, clientHeight: p?.clientHeight, row: r(el), thread: r(t), page: r(p), rows: document.querySelectorAll("[data-mid]").length, door: document.querySelector(".chat-earlier-door")?.getAttribute("aria-expanded") }; }, ids[3]);
    // Nothing blank under the last line: the page is as long as what is said, plus the room the box takes.
    res.footGap = await gapNow();
    res.frameHeld = await page.evaluate(() => [...document.querySelectorAll(".app-shell, .app-shell *")].filter((e) => e.scrollTop > 0 && !e.classList.contains("app-scroll")).map((e) => e.className.toString().slice(0, 40)));
    await shot("11-jumped");
    // 9. Jump to a date: the days that have something said, each with its count.
    await more(mine, /^Search This Conversation$/);
    await page.locator(".chat-said-row", { hasText: "Jump to a Date" }).click(); await wait(400);
    res.days = await page.locator(".chat-said-row").allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, " ").trim()));
    await shot("12-dates");
    await page.getByRole("button", { name: "Done" }).click(); await wait(300);

    // 10. The Trash page holds the message he deleted, and Restore puts it back.
    await page.getByRole("button", { name: /menu/i }).first().click(); await wait(500);
    await page.getByLabel("Search Everything").fill("trash"); await wait(500);
    await page.getByRole("button", { name: /^Trash/ }).first().click(); await wait(1500);
    res.trashPage = (await page.locator(".app-scroll").first().innerText()).replace(/\s+/g, " ").slice(0, 260);
    await page.getByRole("button", { name: /line 16 of what I said/i }).first().click().catch(() => {}); await wait(500);
    res.trashSheet = await page.locator(".action-sheet, [role=dialog]").last().innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 160)).catch(() => null);
    await page.getByRole("button", { name: /^Restore/ }).first().click().catch(() => {}); await wait(900);
    res.restored = rows.has(doomed);
    await shot("13-trash");
    res.sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  } catch (e) { res.error = String(e).split("\n").slice(0, 3).join(" | ").slice(0, 400); await shot("error").catch(() => {}); }
  res.errors = errors;
  await browser.close(); srv.close();
}
console.log(JSON.stringify(results, null, 1));
if (Object.values(results).some((r) => r.error || r.errors.length || !r.jumped || !r.restored || r.sideways || !r.gapOpen || r.gapOpen.gap > 120 || !r.pinAtFoot || r.pinAtFoot.scrolled < 300 || Math.abs(r.pinAtFoot.pinTop - r.pinAtFoot.pageTop) > 2)) process.exit(1);
