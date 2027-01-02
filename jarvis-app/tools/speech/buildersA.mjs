// BUILDER A'S ITEMS, IN THE APP (Dave, 28 December 2026: "I want every single one of these items with builders."). The real app at phone
// width, signed in to a stand-in account: a day row and a set-aside say Pending while the stand-in server does not take the save, and stop saying it
// when it can (M096, fine:48); a message in the send queue says Queued; a bill found in mail hides its amount with Hide Amounts on and shows
// it on one tap (fine:88). Chromium, not his iPhone; the database and the mailbox are stand-ins.
//   node buildersA.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new, made with VITE_JARVIS_FLAGS=email_intake_v1; pictures in $SPEECH_LAB/walk)
//   STEP=day|money|mail runs one part.
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { settingTable } from "./settingTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, saw) => { checks.push({ name, ok: !!ok, ...(ok ? {} : { saw }) }); };
const port = 4800 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
await standInBackend(context);
const rows = await itemTable(context, USER);
await settingTable(context);
const at = () => new Date().toISOString();
const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
// A payday is what the Set Aside list is drawn beside (Finances works out what is left from it). Made up, like everything here.
const payday = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
put("profile", { name: "Stand In", onboarded: true, payday: { amount: 2000, next: payday, freq: "biweekly" }, envelopes: [{ id: "env-kept", name: "Sample Trip", amount: 200 }] });

// THE STAND-IN MAILBOX: one connected address, one message that a bill was read from, one message waiting in the send queue.
const ACCOUNT = crypto.randomUUID(), MESSAGE = crypto.randomUUID(), CARD = crypto.randomUUID(), DRAFT = crypto.randomUUID();
const message = { id: MESSAGE, account_id: ACCOUNT, account: USER.email, thread_id: "thread-a", provider_id: "message-a", from_name: "Sample Power Co", from_address: "billing@example.test",
  internal_date: at(), subject: "Your Sample Statement", snippet: "Your statement is ready", read: true, has_body: false, provider_labels: ["INBOX"], attachment_metadata: [], source_hash: "fixture" };
const soon = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
const candidate = { id: CARD, message_id: MESSAGE, account_id: ACCOUNT, kind: "bill", origin: "rule", agent_name: null, status: "proposed", revision: 1,
  payload: { kind: "bill", issuer: "Sample Power Co", amount: { minor_units: 14230, currency: "USD" }, due_date: soon, no_due_date_confirmed: false }, payload_hash: "h",
  provenance_by_field: {}, missing_fields: [], fingerprint: "f", source_hash: "fixture", message_source_hash: "fixture", destination_id: null, action_id: null, proposal_id: null,
  extractor_version: "v", created_at: at(), updated_at: at(), saved_sibling: null };

await context.route("https://standin.supabase.co/rest/v1/rpc/**", (route) => {
  if (route.request().method() === "OPTIONS") return route.fallback();
  const name = new URL(route.request().url()).pathname.split("/").pop();

  const send = (body) => route.fulfill({ json: body, headers: { "access-control-allow-origin": "*" } });
  if (name === "email_accounts") return send([{ id: ACCOUNT, address: USER.email, state: "connected", last_sync_at: at(), scopes: [], cached: 1 }]);
  if (name === "email_inbox") return send({ rows: [message], cached_total: 1, page: 100 });
  if (name === "email_message_read") return send({ ...message, to_addresses: [], cc_addresses: [], attachments: [], text: "Your statement is ready.", html: null, deleted: false });
  if (name === "candidates_for") return send([candidate]);
  // The send queue's own word for it: approved, in the outbox, no worker has taken it yet.
  const queued = { id: DRAFT, account_id: ACCOUNT, account: USER.email, thread_id: null, to_addresses: ["coach@example.test"], cc_addresses: [], bcc_addresses: [], subject: "Sample Practice Plan",
    body_text: "Here is the plan.", attachment_refs: [], revision: 2, send_state: "sending", saved_at: at(), updated_at: at(), sent_action_id: crypto.randomUUID(), provider_message_id: null,
    action_state: "queued", action_verb: null, outbox_state: "queued", error_code: null, provider_ack: null };
  if (name === "draft_list") return send({ drafts: [], sent: [queued] });
  return route.fallback();
});
// THE SERVER HOLDS THE SAVE: while `down`, no write gets to the database (the connection drops, as on a phone whose signal went mid-save).
// What is already on the server can still be read. The app keeps the save on the phone.
let down = false;
await context.route("https://standin.supabase.co/rest/v1/**", (route) => {
  const req = route.request(), path = new URL(req.url()).pathname;
  const write = (path === "/rest/v1/item" && req.method() !== "GET") || path.startsWith("/rest/v1/rpc/item_apply_patch");
  return down && write && req.method() !== "OPTIONS" ? route.abort("internetdisconnected") : route.fallback();
});
const reach = async (on) => { down = !on; };
await context.route("**/api/email/**", (route) => route.fulfill({ json: { ok: true, message_id: MESSAGE, attachments: 0 } }));

const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
const shot = (n) => page.screenshot({ path: `${OUT}/buildersA-${scheme}-${width}-${n}.png` });
const menu = async () => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); return side; };
const go = async (words, line) => { const side = await menu(); await side.getByRole("searchbox").or(side.locator("input")).first().fill(words); await side.locator("button", { hasText: line }).first().click(); await page.waitForTimeout(1200); };
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const res = {};
const step = process.env.STEP || "all";
try {
  if (step === "all" || step === "day") {
  // A DAY ROW SAYS PENDING WHILE ITS SAVE IS STILL ON THE PHONE.
  await go("Schedule", /^Schedule/);
  await reach(false);
  await page.getByRole("button", { name: /^(Add Event|New Event|Add)$/ }).first().click();
  const title = page.getByPlaceholder(/happening/i);
  await title.waitFor({ timeout: 8000 });
  await title.fill("Sample Practice");
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.waitForTimeout(1500);
  await go("Full Day", /^Full Day/);
  // Full Day shows one section at a time: the day card is under Now.
  const now = page.locator('[data-forwards], h2, .sh2, button').filter({ hasText: /^Now/ }).first();
  const mark = page.locator(".sched-row .row-ctx");
  await mark.waitFor({ state: "attached", timeout: 15000 });
  if (!(await mark.isVisible())) await now.click();
  await mark.waitFor({ state: "visible", timeout: 8000 });
  const m = await page.evaluate(() => {
    const b = document.querySelector(".sched-row .row-ctx"), t = b.closest(".sched-row").querySelector(".sched-title"), r = b.getBoundingClientRect(), tr = t.getBoundingClientRect();
    const hit = parseFloat(getComputedStyle(b, "::after").height) || r.height;
    return { words: b.textContent, name: b.getAttribute("aria-label"), under: r.top >= tr.bottom - 1, left: Math.abs(r.left - tr.left), right: r.right, view: innerWidth, hit: Math.max(r.height, hit) };
  });
  check("the event's row on the day card says Pending while its save is held", m.words === "Pending" && /Not Synced Yet, Try Sample Practice Again/.test(m.name), m);
  check("Pending is a line under the title, at the title's edge, inside the screen", m.under && m.left <= 1 && m.right <= m.view, m);
  check("Pending is a tap of 44", Math.round(m.hit) >= 44, m);
  check("the page fits the screen with the mark on it", (await wide()) <= 0, await wide());
  await shot("1-day-row-pending");
  await reach(true);
  await mark.click();
  await page.getByText("All Changes Synced").first().waitFor({ timeout: 10000 });
  await mark.waitFor({ state: "detached", timeout: 8000 });
  check("a tap on Pending sends the held save, says All Changes Synced, and the mark goes", [...rows.values()].some((r) => r.entity_type === "event" && r.data.title === "Sample Practice"));
  await shot("2-day-row-synced");
  }

  if (step === "all" || step === "money") {
  // A SET-ASIDE SAYS PENDING WHILE THE SAVE THAT CHANGED IT IS HELD, AND THE ONE THAT DID NOT CHANGE SAYS NOTHING.
  await go("Finances", /^Finances/);
  const aside = page.getByRole("button", { name: "Set Money Aside", exact: true });
  await aside.waitFor({ timeout: 15000 });
  await page.getByText("Sample Trip").first().waitFor({ timeout: 8000 });
  check("a set-aside the server holds says nothing", (await page.locator(".task-row .row-ctx").count()) === 0, await page.locator(".task-row .row-ctx").allInnerTexts());
  await reach(false);
  await aside.click();
  await page.getByLabel("What for", { exact: true }).fill("Sample Gear");
  await page.getByLabel("Amount in dollars", { exact: true }).fill("75");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Sample Gear").first().waitFor({ timeout: 8000 });
  await page.waitForTimeout(800);
  const marks = await page.evaluate(() => [...document.querySelectorAll(".task-row")].filter((r) => /Sample (Trip|Gear)/.test(r.textContent)).map((r) => ({ row: r.querySelector(".task-name")?.textContent, mark: r.querySelector(".row-ctx")?.textContent ?? null })));
  check("the set-aside added while the save is held says Pending, and the older one does not",
    marks.find((x) => x.row === "Sample Gear")?.mark === "Pending" && marks.find((x) => x.row === "Sample Trip")?.mark === null, marks);
  check("the Finances page fits the screen with the mark on it", (await wide()) <= 0, await wide());
  await page.getByText("Sample Gear").first().scrollIntoViewIfNeeded();
  await shot("3-set-aside-pending");
  await reach(true);
  await page.locator(".task-row .row-ctx").first().click();
  await page.locator(".task-row .row-ctx").first().waitFor({ state: "detached", timeout: 10000 });
  const prof = [...rows.values()].find((r) => r.entity_type === "profile");
  check("back in reach, the set-aside is on the server and the mark goes", (prof?.data.envelopes ?? []).some((e) => e.name === "Sample Gear"), prof?.data.envelopes);
  }

  if (step === "all" || step === "mail") {
  await go("Email", /^Email/);
  // QUEUED ON MAIL: a message he approved that is still in the send queue.
  await page.locator(".email-fresh").click();
  await page.getByText("Drafts and Sent from HAiGEN").first().click();
  await page.getByText("Sample Practice Plan").first().waitFor({ timeout: 10000 });
  const row = page.locator(".row, .email-row, .hg-line").filter({ hasText: "Sample Practice Plan" }).first();
  const rowWords = await row.innerText();
  check("a message waiting in the send queue says Queued on its row, not Sending", /Queued/.test(rowWords) && !/Sending/.test(rowWords), rowWords);
  check("the list fits the screen", (await wide()) <= 0, await wide());
  await shot("4-queued-row");
  await page.getByText("Sample Practice Plan").first().click();
  await page.getByRole("heading", { name: "Queued" }).waitFor({ timeout: 8000 });
  const outcome = await page.locator("#root").innerText();
  check("the page that row opens says Queued and that nothing has gone out", /Waiting in the send queue, and nothing has gone out yet\./.test(outcome), outcome.slice(0, 300));
  await shot("5-queued-page");

  // A BILL FOUND IN MAIL, WITH HIDE AMOUNTS ON. The switch is set as its own page stores it (money/amountView.ts), per phone.
  await page.evaluate(() => localStorage.setItem("jarvis.money.hidden.v1", "on"));
  await go("Email", /^Email/);
  const openMessage = async () => {
    const all = page.getByText("All Messages", { exact: true });
    if (await all.count()) await all.first().click();
    await page.getByText("Your Sample Statement").first().click();
    await page.locator('[data-candidate] .email-card-value').first().waitFor({ timeout: 15000 });
  };
  await openMessage();
  const card = page.locator("[data-candidate]").first();
  const value = () => card.locator(".email-card-value").innerText();
  const hiddenWords = await card.innerText();
  check("the bill's amount is hidden on its card", (await value()) === "$\u2022\u2022\u2022" && !/142\.30/.test(hiddenWords), hiddenWords);
  check("who it is from and when it is due still show", /Sample Power Co/.test(hiddenWords) && /due /i.test(hiddenWords), hiddenWords);
  check("the card's capsule is Show Amount, and Save Bill is not offered with the amount out of sight",
    (await card.locator(".pill-act").innerText()) === "Show Amount" && !/Save Bill/.test(hiddenWords), hiddenWords);
  check("the message fits the screen", (await wide()) <= 0, await wide());
  await card.scrollIntoViewIfNeeded();
  await shot("6-bill-hidden");
  await card.getByRole("button", { name: "Show Amount", exact: true }).click();
  check("one tap shows the amount and puts Save Bill back", (await value()) === "$142.30" && (await card.locator(".pill-act").innerText()) === "Save Bill", await card.innerText());
  await shot("7-bill-shown");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await go("Email", /^Email/);
  await openMessage();
  check("the look was kept nowhere: opened again, the amount is hidden again", (await value()) === "$\u2022\u2022\u2022", await card.innerText());
  }
} catch (e) { await shot("fail"); res.failed = String(e).slice(0, 400); res.text = (await page.locator("#root").innerText().catch(() => "")).slice(0, 1200); check("the walk finished", false, res.failed); }
check("no page error", errors.length === 0, errors);
await browser.close(); srv.close();
const failed = checks.filter((c) => !c.ok);
fs.writeFileSync(`${OUT}/buildersA-${scheme}-${width}.json`, JSON.stringify({ checks, res }, null, 1));
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed, res }, null, 1));
process.exit(failed.length ? 1 : 0);
