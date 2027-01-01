// THE MENU'S SEARCH, EASY (E4; Dave, 28 December 2026: "Everything should be EASY for users."). The real app at phone width, signed in to a
// stand-in account that holds a task finished last week, a task in the Trash, a note, an event, a contact, a reminder and two long runs of
// tasks. It opens the menu's search and checks: what is recent before a letter is typed, a kind chip narrowing the hits where they stand,
// "done", "deleted", "last week", and more than eight hits all listed in the menu with nothing sent to the conversation.
// Chromium, not his iPhone; the database is a stand-in and nothing real is reached.
//   node searchEasy.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(12, 0, 0, 0); return d; };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Thursday of last week, whatever today is: Monday of this week, less four days.
const sinceMonday = (new Date().getDay() + 6) % 7, lastWeek = day(-sinceMonday - 4), longAgo = day(-sinceMonday - 40);
/** Whether a day so many days from today fell in last week (Monday to Sunday), so a line below is right on any day the walk is run. */
const inLastWeek = (n) => n <= -sinceMonday - 1 && n >= -sinceMonday - 7;
const checks = [], res = {};
const check = (name, ok, saw) => { checks.push({ name, ok: !!ok, ...(ok ? {} : { saw }) }); };

const srv = await serve(`${S}/dist-new`, 0);
const { port } = srv.address();
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
await standInBackend(context);
const rows = await itemTable(context, USER);
const put = (entity_type, data, made = new Date(), changed = made) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: changed.toISOString(), created_at: made.toISOString() }); return id; };
put("profile", { name: "Stand In", onboarded: true }, longAgo);
// The long runs first, made long ago, so what is recent is the handful below.
for (let i = 1; i <= 12; i++) put("task", { text: `Crate number ${i}`, done: false }, longAgo);
for (let i = 1; i <= 45; i++) put("task", { text: `Parcel number ${i}`, done: false }, longAgo);
put("task", { text: "Invoice the printer", done: false }, longAgo);
put("task", { text: "Pay the plumber invoice", done: true, lastDone: iso(lastWeek) }, longAgo, lastWeek);
put("task", { text: "Send the invoice", done: false }, lastWeek);
put("task", { text: "Take the bins out", done: false, reminder: { time: "08:00" } }, day(-3));
put("note", { title: "Invoice wording", blocks: [{ id: "b1", type: "text", text: "Net thirty, due on receipt" }], connections: [], updatedAt: day(-2).toISOString() }, day(-2));
put("event", { title: "Invoice review", date: iso(day(2)), start: "15:00", category: "" }, day(-1));
put("person", { name: "Sam Ortiz", group: "contacts", phone: "555-0142" }, day(0));
put("money_bill", { vendor: "Harbor Electric", amountCents: 7800, currency: "USD", notes: "Garden office", source: { kind: "manual" }, history: [] }, longAgo);
put("goal", { title: "Get a New Job", state: "on_track" }, longAgo);
// THE TRASH is a copy per deleted record in `scalar_setting` (data/trash.ts). The item table answers every other table with nothing, so
// this keeps that one table: a task deleted two days ago.
const bin = new Map();
const gone = crypto.randomUUID();
bin.set("trash." + gone, { id: gone, entityType: "task", data: { text: "Cancel the gym", done: false }, deletedAt: day(-2).toISOString() });
await context.route("https://standin.supabase.co/rest/v1/scalar_setting**", async (route) => {
  const req = route.request(), u = new URL(req.url()), m = req.method();
  const send = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "content-range": "0-0/*" }, body: JSON.stringify(body) });
  if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
  const key = u.searchParams.get("key") ?? "";
  if (m === "GET") return send(key.startsWith("like.trash.") && !u.searchParams.get("updated_at") ? [...bin.values()].map((value) => ({ value })) : []);
  if (m === "POST") { const b = JSON.parse(req.postData() || "[]"); for (const r of Array.isArray(b) ? b : [b]) if (String(r.key).startsWith("trash.")) bin.set(r.key, r.value); return send([], 201); }
  if (m === "DELETE") { if (key.startsWith("eq.")) bin.delete(key.slice(3)); return send([]); }
  return send([]);
});

const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push((e.stack || String(e)).slice(0, 520)));
const start = async () => {
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
};
const shot = (n) => page.screenshot({ path: `${OUT}/search-${scheme}-${width}-${n}.png` });
const menu = async () => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); await page.waitForTimeout(400); return side; };
const box = () => page.getByLabel("Search Everything");
/** The hits under a head: each one's name, the line under it and its day. */
const under = (head) => page.locator(`.side-sect[aria-label="${head}"] .side-line`).evaluateAll((all) => all.map((b) => ({
  name: b.querySelector(".side-hit-body > .side-words")?.textContent ?? "", why: b.querySelector(".side-why")?.textContent ?? "", day: b.querySelector(".side-fact")?.textContent ?? "",
  h: Math.round(b.getBoundingClientRect().height), mark: Math.round(b.querySelector(".hg-glyph, .core-glyph, svg")?.getBoundingClientRect().left ?? -1),
})));
const names = async (head) => (await under(head)).map((r) => r.name);
const type = async (words) => { await box().fill(words); await page.waitForTimeout(700); };
const wide = () => page.evaluate(() => { const s = document.querySelector(".side-scroll"); return s ? s.scrollWidth - s.clientWidth : 0; });
const inMenu = async () => (await page.getByRole("dialog").count()) === 1;
try {
  await start();
  let side = await menu();
  check("nothing recent is a line of the menu before he reaches for the box", (await side.getByText("Just Added").count()) === 0);
  const doorMark = await side.locator('[aria-label="Your Doors"] .side-line svg').first().evaluate((n) => Math.round(n.getBoundingClientRect().left));
  await shot("1-menu");

  // WHAT IS RECENT, BEFORE A LETTER IS TYPED.
  await box().click();
  await side.locator('.side-sect[aria-label="Just Added"]').waitFor({ timeout: 10000 });
  res.added = await under("Just Added");
  check("Just Added lists the last five things added, newest first", res.added.length === 5 && res.added[0].name === "Sam Ortiz" && res.added[1].name === "Invoice review", res.added);
  check("a recent line with a day of its own carries it, and one with none draws none", !!res.added[1].day && !!res.added[2].day && res.added[0].day === "", res.added);
  check("Just Opened is not drawn while nothing has been opened", (await side.getByText("Just Opened").count()) === 0);
  check("a recent line's mark stands where a door's mark stands", res.added.every((r) => Math.abs(r.mark - doorMark) <= 1), { doorMark, marks: res.added.map((r) => r.mark) });
  check("every recent line is a full tap", res.added.every((r) => r.h >= 44), res.added.map((r) => r.h));
  await shot("2-recent");

  // A KIND CHIP NARROWS THE HITS WHERE THEY STAND.
  await type("invoice");
  await side.getByRole("group", { name: "Kind" }).waitFor({ timeout: 10000 });
  res.invoice = await names("Your Things");
  check("invoice finds the tasks, the note and the event", ["Send the invoice", "Invoice the printer", "Pay the plumber invoice", "Invoice wording", "Invoice review"].every((n) => res.invoice.includes(n)), res.invoice);
  const chips = await side.getByRole("group", { name: "Kind" }).getByRole("button").evaluateAll((all) => all.map((b) => ({ word: b.textContent, on: b.getAttribute("aria-pressed"), off: b.disabled, h: Math.round(b.getBoundingClientRect().height), right: Math.round(b.getBoundingClientRect().right) })));
  res.chips = chips;
  check("the kinds are under the box, All picked", chips.map((c) => c.word).join(",") === "All,Tasks,Reminders,Events,Notes,People,Goals,Projects,Email,Bills" && chips[0].on === "true" && chips.slice(1).every((c) => c.on === "false"), chips);
  check("a chip is 28 high and none runs off the menu", chips.every((c) => c.h >= 28 && c.right <= Math.min(width * 0.84, 360)), chips);
  check("a kind with nothing for these words takes no tap", chips.filter((c) => ["People", "Goals", "Projects"].includes(c.word)).every((c) => c.off), chips);
  await shot("3-invoice-all");
  await side.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Tasks" }).click();
  await page.waitForTimeout(300);
  res.invoiceTasks = await names("Your Things");
  check("Tasks narrows the hits to tasks, in the menu", JSON.stringify([...res.invoiceTasks].sort()) === JSON.stringify(["Invoice the printer", "Pay the plumber invoice", "Send the invoice"]) && (await inMenu()), res.invoiceTasks);
  check("the picked chip says so", (await side.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Tasks" }).getAttribute("aria-pressed")) === "true");
  await shot("4-invoice-tasks");
  await side.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Notes" }).click();
  await page.waitForTimeout(300);
  res.invoiceNotes = await under("Your Things");
  check("Notes narrows them to the note", res.invoiceNotes.length === 1 && res.invoiceNotes[0].name === "Invoice wording", res.invoiceNotes);
  await side.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Notes" }).click();

  // A STATE AND A TIME, READ OUT OF THE WORDS.
  await type("done");
  await side.locator('.side-sect[aria-label="Done"]').waitFor({ timeout: 10000 });
  res.done = await under("Done");
  check("done lists what he finished, with the word and the day", res.done.length === 1 && res.done[0].name === "Pay the plumber invoice" && res.done[0].why === "Done" && !!res.done[0].day, res.done);
  await shot("5-done");
  await type("last week");
  await side.locator('.side-sect[aria-label="Last Week"]').waitFor({ timeout: 10000 });
  res.lastWeek = await under("Last Week");
  const lw = res.lastWeek.map((r) => r.name);
  check("last week lists what was added or finished then, and nothing older", lw.includes("Send the invoice") && lw.includes("Pay the plumber invoice") && !lw.includes("Invoice the printer") && !lw.some((n) => /Crate|Parcel/.test(n)), res.lastWeek);
  check("each says why it is there", res.lastWeek.find((r) => r.name === "Send the invoice")?.why === "Added" && res.lastWeek.find((r) => r.name === "Pay the plumber invoice")?.why === "Done", res.lastWeek);
  await shot("6-last-week");
  await type("invoice last week");
  await page.waitForTimeout(300);
  res.invoiceLastWeek = await names("Last Week");
  // The note was made two days ago and the event yesterday: each is last week's too on the days that puts it there.
  const wanted = ["Pay the plumber invoice", "Send the invoice", ...(inLastWeek(-2) ? ["Invoice wording"] : []), ...(inLastWeek(-1) ? ["Invoice review"] : [])].sort();
  check("invoice last week is the invoice things of last week", JSON.stringify([...res.invoiceLastWeek].sort()) === JSON.stringify(wanted), { saw: res.invoiceLastWeek, wanted });
  await shot("7-invoice-last-week");

  // MORE THAN EIGHT, ALL IN THE MENU.
  await type("crate");
  await page.waitForTimeout(300);
  res.crates = (await names("Your Things")).length;
  check("twelve hits are twelve lines in the menu, with no tap", res.crates === 12 && (await inMenu()) && (await side.getByText(/^See All/).count()) === 0, res.crates);
  check("nothing runs off the side of the menu", (await wide()) <= 0, await wide());
  await shot("8-crate-12");
  await type("parcel");
  await page.waitForTimeout(300);
  res.parcelsFirst = (await names("Your Things")).length;
  const seeAll = side.getByText("See All 45");
  check("a long run lists its first page and offers the rest", res.parcelsFirst === 40 && (await seeAll.count()) === 1, res.parcelsFirst);
  await seeAll.scrollIntoViewIfNeeded();
  await shot("9-parcel-see-all");
  await seeAll.click();
  await page.waitForTimeout(400);
  res.parcelsAll = (await names("Your Things")).length;
  check("See All lists every one in the menu", res.parcelsAll === 45 && (await inMenu()), res.parcelsAll);
  check("the list was never handed to the conversation", !/Search for (?:crate|parcel)/i.test(await page.locator("#root").innerText()));

  // DELETED: WHAT IS IN THE TRASH, AND THE HIT OPENS THE TRASH.
  await type("deleted");
  await side.locator('.side-sect[aria-label="In the Trash"]').waitFor({ timeout: 10000 });
  res.deleted = await under("In the Trash");
  check("deleted lists what is in the Trash, with the day", res.deleted.length === 1 && res.deleted[0].name === "Cancel the gym" && res.deleted[0].why === "In the Trash" && !!res.deleted[0].day, res.deleted);
  await shot("10-deleted");
  await type("cancel the gym");
  await page.waitForTimeout(300);
  check("what is deleted is found no other way, and a miss says mail was not searched", (await side.locator(".side-hit-body").count()) === 0 && (await side.getByText("No Match in Your Things").count()) === 1 && (await side.getByText("Mail Not Searched").count()) === 1);
  await shot("11-miss");
  await type("deleted");
  await side.getByText("Cancel the gym").click();
  await page.waitForTimeout(1500);
  const head = (await page.locator(".screen h1, .screen .pagehead-title, .screen .core-namebar, .screen .hero-title").allInnerTexts()).join(" | ");
  check("a Trash hit opens the Trash", /Trash/.test(head) && (await page.getByText("Cancel the Gym").count()) > 0, head);
  check("the exact deleted record is ready to restore", await page.getByRole("button", { name: "Restore", exact: true }).isVisible());
  await shot("12-trash");

  // A HIT HE OPENS IS UNDER JUST OPENED THE NEXT TIME.
  await start();
  side = await menu();
  await type("send the");
  await side.locator(".side-hit-body", { hasText: "Send the invoice" }).first().click();
  await page.waitForTimeout(1500);
  await start();
  side = await menu();
  await box().click();
  await side.locator('.side-sect[aria-label="Just Opened"]').waitFor({ timeout: 10000 });
  res.opened = await names("Just Opened");
  check("what he opened from the search is under Just Opened", res.opened[0] === "Send the invoice", res.opened);
  await page.locator(".side-scroll").evaluate((el) => el.scrollTo(0, 0));
  await shot("13-recent-opened");
  await type("office elecrtic");
  const bills = side.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Bills" });
  await bills.click();
  check("Bills finds a reversed note and misspelled vendor", (await names("Your Things")).join() === "Harbor Electric");
  await bills.click();
  // The saved mailbox can answer now. Its RPC is a literal phrase search, exactly as on the server.
  const message = { id: crypto.randomUUID(), account_id: crypto.randomUUID(), account: USER.email, thread_id: "thread1", provider_id: "message1",
    from_name: "Stand In", from_address: USER.email, internal_date: new Date().toISOString(), subject: "Weekly delivery",
    snippet: "Garden supplies", read: true, has_body: false, provider_labels: [], attachment_metadata: [], source_hash: "fixture" };
  let opened;
  await page.route("https://standin.supabase.co/rest/v1/rpc/email_*", (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    const name = new URL(route.request().url()).pathname.split("/").pop();
    const arg = route.request().postDataJSON();
    const send = (body) => route.fulfill({ json: body, headers: { "access-control-allow-origin": "*" } });
    if (name === "email_accounts") return send([{ id: message.account_id, address: USER.email, state: "connected", last_sync_at: message.internal_date, scopes: [], cached: 1 }]);
    if (name === "email_search_cached") return send({ rows: [message].filter((m) => [m.subject, m.snippet, m.from_name].some((v) => v.toLowerCase().includes(arg.p_q.toLowerCase()))), q: arg.p_q, coverage: "cached", window: 1 });
    if (name === "email_message_read") {
      opened = arg.p_message;
      return send({ ...message, to_addresses: [], cc_addresses: [], attachments: [], text: null, html: null, deleted: false });
    }
    if (name === "email_inbox") return send({ rows: arg.p_before ? [message] : [], cached_total: arg.p_before ? 1 : 0, page: 100 });
    return route.fallback();
  });
  await type("email today");
  await side.getByText(message.subject, { exact: true }).waitFor({ timeout: 10000 });
  check("a date alone finds saved Inbox mail and says what it searched", (await names("Today")).join() === message.subject
    && await side.getByText("Saved Inbox Only", { exact: true }).isVisible());
  await type("garden delviery");
  await side.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Email" }).click();
  check("Email finds a reordered snippet and misspelled subject", (await names("Your Things")).join() === message.subject);
  // A build with the saved-mail reader opens by row id. The earlier Google reader takes thread ids.
  if ((process.env.VITE_JARVIS_FLAGS ?? "").split(",").includes("email_intake_v1")) {
    // The heading paints before the body request finishes. Wait for the saved preview too.
    let bodyRequest;
    await page.route("**/api/email/message", (route) => {
      bodyRequest = route.request().postDataJSON();
      return route.fulfill({ json: { ok: true, message_id: message.id, attachments: 0 } });
    });
    await side.getByText(message.subject, { exact: true }).click();
    await page.locator(".email-subject").filter({ hasText: message.subject }).waitFor({ timeout: 15000 });
    const preview = page.locator(".email-note").filter({ hasText: message.snippet }).first();
    const visible = await preview.waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false);
    check("the matching saved message outside the loaded inbox keeps its preview when the body response lacks labels",
      opened === message.id && bodyRequest?.op === "open" && bodyRequest.id === message.provider_id && visible,
      { opened, bodyRequest, visible });
  }
  check("the page threw nothing", errors.length === 0, errors);
} catch (e) {
  check("the walk ran to its end", false, String(e).slice(0, 400));
  await shot("x-stopped").catch(() => {});
}
await browser.close();
srv.close();
fs.writeFileSync(`${OUT}/search-${scheme}-${width}.json`, JSON.stringify({ checks, res }, null, 1));
const bad = checks.filter((c) => !c.ok);
for (const c of checks) console.log(`${c.ok ? "ok  " : "FAIL"} ${c.name}${c.ok ? "" : "  saw: " + JSON.stringify(c.saw)}`);
console.log(`${checks.length - bad.length} of ${checks.length} checks passed (${scheme}, ${width}). Chromium with a stand-in account, not an iPhone.`);
process.exit(bad.length ? 1 : 0);
