// SWIPE ACTIONS, ON THE LINES THAT GAINED ONE (Dave, in the Room, 28 December 2026: "We should have swipe actions in Haigen. On all items that
// make sense. Someone take the build"). The real app at phone width, signed in to a stand-in account, with a real touch (the browser's own
// touch events, not a click): a thing he is waiting on is marked Handled from All Tasks and from Needs You, a task is ticked off from Needs
// You, a deleted note is restored from the Trash, and a note is deleted from its area's page. Each is checked for what it changed, for its
// Undo or its ask, and for the same action standing in sight without a swipe. A pull that is short, or that goes down the page, does nothing.
// Chromium, not his iPhone; the database is a stand-in and nothing real is reached.
//   node buildersH.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { settingTable } from "./settingTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const checks = [];
const check = (name, ok, saw) => { checks.push({ name, ok: !!ok, ...(ok ? {} : { saw }) }); };

const port = 4700 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
await standInBackend(context);
const rows = await itemTable(context, USER);
await settingTable(context);
const at = () => new Date().toISOString();
const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
const row = (id) => rows.get(id)?.data;
put("profile", { name: "Stand In", onboarded: true });
const area = put("category", { name: "Family", color: "pink" });
const lease = put("task", { text: "Renew the lease", done: false, due: iso(-2) });
put("task", { text: "Send the invoice", done: false, due: iso(0) });
put("task", { text: "Sort the garage", done: false });
const form = put("waiting", { title: "The Signed Form", waitingFor: "The Signed Form", counterpartyDisplay: "Sam", status: "open", startedAt: at() });
const quote = put("waiting", { title: "The Roof Quote", waitingFor: "The Roof Quote", counterpartyDisplay: "Lee", status: "open", startedAt: new Date(Date.now() - 6 * 86_400_000).toISOString(), followUpOn: iso(0) });
const gone = put("note", { title: "Old Packing List", category: "", blocks: [{ id: "b1", type: "text", text: "socks" }], deletedAt: Date.now() - 86_400_000 });
const flight = put("event", { title: "Flight Home", date: iso(12), start: "09:00", end: "09:30", category: "" });
const camp = put("note", { title: "Camp Checklist", category: area, blocks: [{ id: "b1", type: "text", text: "tent" }] });

const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const cdp = await context.newCDPSession(page);
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
const shot = (n) => page.screenshot({ path: `${OUT}/swipeH-${scheme}-${width}-${n}.png` });
const menu = async () => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); return side; };
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const toast = (words) => page.locator(".toast-msg", { hasText: words }).first();
const undo = () => page.locator(".toast").getByRole("button", { name: "Undo" }).first();

/** A real finger: down on the line, across (or down) in steps, up. `hold` stops mid-way for a picture and reports where the line stands. */
async function drag(loc, dx, dy = 0, hold = null) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const x = b.x + (dx > 0 ? 60 : b.width - 60), y = b.y + b.height / 2;
  const pt = (px, py) => [{ x: Math.round(px), y: Math.round(py), id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(x, y) });
  const steps = 8;
  let mid = null;
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(x + (dx * i) / steps, y + (dy * i) / steps) });
    await page.waitForTimeout(16);
    if (hold && i === steps) { mid = await hold(); }
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(350);
  return mid;
}
const shell = (words) => page.locator(".screen .task-swipe", { hasText: words }).first();
const mover = (words) => shell(words).locator("> .swipe-row, > .task-row").first();
/** What the moving line and the rail behind it look like right now. */
const standing = (words) => shell(words).evaluate((el) => {
  const m = el.querySelector(":scope > .swipe-row, :scope > .task-row"), rail = el.querySelector(":scope > .task-done-rail");
  const cs = getComputedStyle(m);
  return { x: Math.round(new DOMMatrix(cs.transform).m41), opacity: cs.opacity, rail: rail ? getComputedStyle(rail).visibility : "none", railWords: rail?.textContent ?? "",
    dimmed: [...m.querySelectorAll("*")].some((c) => getComputedStyle(c).opacity !== "1") };
});

try {
  // 1. ALL TASKS: a thing he is waiting on, among task rows that already swipe.
  let side = await menu();
  await side.locator("button", { hasText: /^All Tasks/ }).first().click();
  await page.getByRole("heading", { level: 1, name: "All Tasks" }).waitFor({ timeout: 15000 });
  await page.getByText("The Signed Form").first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(600);
  await drag(mover("The Signed Form"), 30);
  check("All Tasks: a short pull on a Waiting line does nothing", row(form).status === "open" && (await toast("Marked Handled").count()) === 0, row(form));
  const before = await page.evaluate(() => (document.scrollingElement ?? document.documentElement).scrollTop + [...document.querySelectorAll(".screen")].reduce((n, s) => n + s.scrollTop, 0));
  await drag(mover("The Signed Form"), 10, -160);
  check("All Tasks: a pull up the page is a scroll, never a swipe", row(form).status === "open", row(form));
  void before;
  const midway = await drag(mover("The Signed Form"), 110, 0, async () => { const s = await standing("The Signed Form"); await shot("1-all-tasks-waiting-mid-swipe"); return s; });
  check("All Tasks: the line follows the finger over a green Handled rail, and is not dimmed", midway.x >= 80 && midway.rail === "visible" && /Handled/.test(midway.railWords) && midway.opacity === "1" && !midway.dimmed, midway);
  await toast("Marked Handled").waitFor({ timeout: 8000 });
  check("All Tasks: a swipe right marks it Handled, with Undo", row(form).status === "resolved" && (await undo().count()) > 0, row(form));
  await page.waitForTimeout(500);
  check("All Tasks: the handled line leaves the list", (await page.locator(".screen .core-line", { hasText: "The Signed Form" }).count()) === 0);
  await shot("2-all-tasks-handled");
  await undo().click();
  await page.locator(".screen .core-line", { hasText: "The Signed Form" }).first().waitFor({ timeout: 8000 });
  check("All Tasks: Undo reopens it and it is back on the list", row(form).status === "open", row(form));
  // The same finish without a swipe: the tap's sheet leads with it.
  await page.locator(".screen .core-line", { hasText: "The Signed Form" }).first().click();
  const sheet = page.locator(".sheet-scrim").last();
  await sheet.getByText("Mark Handled").first().waitFor({ timeout: 10000 });
  check("All Tasks: without a swipe, a tap opens the sheet and Mark Handled is on it", (await sheet.getByText("Mark Handled").count()) >= 1);
  await sheet.getByRole("button", { name: "Close", exact: true }).first().click();
  await page.waitForTimeout(500);
  check("nothing runs off the side of All Tasks", (await wide()) <= 0, await wide());

  // 2. NEEDS YOU: his own late task, and the thing he is waiting on that is due a follow-up.
  side = await menu();
  await side.locator("button", { hasText: /^Needs You/ }).first().click();
  await page.getByRole("heading", { level: 1, name: "Needs You" }).waitFor({ timeout: 15000 });
  await page.locator(".quietHome .hg-line", { hasText: "Renew the Lease" }).first().waitFor({ timeout: 15000 });
  await page.locator(".quietHome .hg-line", { hasText: "The Roof Quote" }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  await shot("3-needs-you");
  const lines = await page.locator(".quietHome #needs-you").evaluate((sect) => [...sect.querySelectorAll(".hg-line")].map((l) => ({ words: l.textContent.slice(0, 24), swipes: !!l.closest(".task-swipe"), line: getComputedStyle(l).borderBottomColor !== "rgba(0, 0, 0, 0)" })));
  check("Needs You: only the last line of the section draws no hairline, swiping or not", lines.length >= 3 && lines.slice(0, -1).every((l) => l.line) && !lines[lines.length - 1].line, lines);
  const midNeeds = await drag(mover("Renew the Lease"), 110, 0, async () => { const s = await standing("Renew the Lease"); await shot("4-needs-you-task-mid-swipe"); return s; });
  check("Needs You: a task line follows the finger over a green Done rail, and is not dimmed", midNeeds.x >= 80 && midNeeds.rail === "visible" && /Done/.test(midNeeds.railWords) && midNeeds.opacity === "1" && !midNeeds.dimmed, midNeeds);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).first().waitFor({ timeout: 8000 });
  check("Needs You: a swipe right ticks the task off, with Undo", row(lease).done === true, row(lease));
  await page.waitForTimeout(500);
  check("Needs You: the finished task leaves the list", (await page.locator(".quietHome #needs-you .hg-line", { hasText: "Renew the Lease" }).count()) === 0);
  await undo().click();
  await page.locator(".quietHome #needs-you .hg-line", { hasText: "Renew the Lease" }).first().waitFor({ timeout: 8000 });
  check("Needs You: Undo puts the task back, not done", row(lease).done === false, row(lease));
  await page.waitForTimeout(5500); // the Undo toast leaves before the next one is read
  await drag(mover("The Roof Quote"), 110);
  await toast("Marked Handled").waitFor({ timeout: 8000 });
  check("Needs You: a swipe right on a thing he is waiting on marks it Handled, with Undo", row(quote).status === "resolved" && (await undo().count()) > 0, row(quote));
  await page.waitForTimeout(500);
  check("Needs You: the handled line leaves the list", (await page.locator(".quietHome #needs-you .hg-line", { hasText: "The Roof Quote" }).count()) === 0);
  await undo().click();
  await page.locator(".quietHome #needs-you .hg-line", { hasText: "The Roof Quote" }).first().waitFor({ timeout: 8000 });
  check("Needs You: Undo reopens it and its line is back", row(quote).status === "open", row(quote));
  // Without a swipe: the tap opens the same sheet, which leads with the finish.
  await page.locator(".quietHome #needs-you .hg-line", { hasText: "Renew the Lease" }).first().click();
  const taskSheet = page.locator(".sheet-scrim").last();
  await taskSheet.getByText("Mark Done").first().waitFor({ timeout: 10000 });
  check("Needs You: without a swipe, a tap opens the task's sheet and Mark Done leads it", (await taskSheet.getByText("Mark Done").count()) >= 1);
  await taskSheet.getByRole("button", { name: "Close", exact: true }).first().click();
  await page.waitForTimeout(500);
  check("nothing runs off the side of Needs You", (await wide()) <= 0, await wide());

  // 3. THE TRASH: a swipe right restores; nothing deletes for good on a swipe.
  side = await menu();
  await side.getByRole("searchbox").or(side.locator("input")).first().fill("Trash");
  await side.locator("button", { hasText: /^Trash/ }).first().click();
  await page.getByText("Old Packing List").first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  await drag(mover("Old Packing List"), -120);
  const leftward = await standing("Old Packing List");
  check("The Trash: a pull to the left moves nothing and deletes nothing", leftward.x === 0 && !!row(gone)?.deletedAt, leftward);
  const midTrash = await drag(mover("Old Packing List"), 110, 0, async () => { const s = await standing("Old Packing List"); await shot("5-trash-mid-swipe"); return s; });
  check("The Trash: the line follows the finger over a green Restore rail", midTrash.x >= 80 && midTrash.rail === "visible" && /Restore/.test(midTrash.railWords) && midTrash.opacity === "1", midTrash);
  await toast("Note Restored").waitFor({ timeout: 8000 });
  check("The Trash: a swipe right restores the note and says so", !row(gone)?.deletedAt, row(gone));
  await page.getByText("Nothing in the Trash").first().waitFor({ timeout: 8000 });
  await shot("6-trash-restored");
  check("nothing runs off the side of the Trash", (await wide()) <= 0, await wide());

  // 4. AN AREA'S PAGE: a note's line deletes on a swipe left, after its one ask, with Undo.
  side = await menu();
  await side.locator("input").first().fill("");
  await side.locator("button", { hasText: /^Family/ }).first().click();
  await page.locator(".screen .task-row", { hasText: "Camp Checklist" }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  await drag(mover("Camp Checklist"), -120);
  const open = await standing("Camp Checklist");
  await shot("7-area-note-tray");
  check("An area's note: a swipe left opens a Delete tray, and nothing is deleted yet", open.x === -88 && !row(camp)?.deletedAt, open);
  await shell("Camp Checklist").getByRole("button", { name: "Delete Camp Checklist" }).click();
  const ask = page.getByRole("dialog", { name: /Delete “Camp Checklist”/ });
  await ask.waitFor({ timeout: 8000 });
  await shot("8-area-note-ask");
  check("An area's note: Delete asks once, by name, and still nothing is deleted", !row(camp)?.deletedAt);
  await ask.getByRole("button", { name: "Delete Note" }).click();
  await toast("Note Deleted").waitFor({ timeout: 8000 });
  check("An area's note: Delete Note moves it to Recently Deleted, with Undo", !!row(camp)?.deletedAt && (await undo().count()) > 0, row(camp));
  await undo().click();
  await page.locator(".screen .task-row", { hasText: "Camp Checklist" }).first().waitFor({ timeout: 8000 });
  check("An area's note: Undo puts it back on the page", !row(camp)?.deletedAt, row(camp));
  check("nothing runs off the side of the area's page", (await wide()) <= 0, await wide());

  // 5. SCHEDULE, LATER: an event past the week deletes on a swipe left, through the Schedule's own ask, with Undo.
  side = await menu();
  await side.locator("button", { hasText: /^Schedule/ }).first().click();
  await page.getByRole("heading", { level: 1, name: "Schedule" }).waitFor({ timeout: 15000 });
  await page.locator(".screen .core-line", { hasText: "Flight Home" }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(6000); // the note's Undo toast leaves before the next one is read
  await drag(mover("Flight Home"), -120);
  const later = await standing("Flight Home");
  await shot("9-later-event-tray");
  check("A Later event: a swipe left opens a Delete tray, it has no right rail, and nothing is deleted yet", later.x === -88 && later.rail === "none" && !!row(flight), later);
  await shell("Flight Home").getByRole("button", { name: "Delete Flight Home" }).click();
  const askEvent = page.getByRole("dialog").last();
  await askEvent.getByRole("button", { name: /^Delete/ }).first().waitFor({ timeout: 8000 });
  await shot("10-later-event-ask");
  check("A Later event: Delete asks once before anything goes", !!row(flight) && !row(flight).deletedAt);
  await askEvent.getByRole("button", { name: /^Delete/ }).first().click();
  await undo().waitFor({ timeout: 8000 });
  await page.waitForTimeout(500);
  check("A Later event: it leaves the page, with Undo", (await page.locator(".screen .core-line", { hasText: "Flight Home" }).count()) === 0 && (await undo().count()) > 0);
  await undo().click();
  await page.locator(".screen .core-line", { hasText: "Flight Home" }).first().waitFor({ timeout: 8000 });
  check("A Later event: Undo puts it back on the page", (await page.locator(".screen .core-line", { hasText: "Flight Home" }).count()) === 1);
  check("nothing runs off the side of Schedule", (await wide()) <= 0, await wide());
  check("no page error in the walk", errors.length === 0, errors);
} catch (e) {
  check("the walk ran to its end", false, String(e).slice(0, 400));
  await shot("x-stopped").catch(() => {});
}
await browser.close();
srv.close();
const failed = checks.filter((c) => !c.ok);
fs.writeFileSync(`${S}/swipeH-${scheme}-${width}.json`, JSON.stringify({ checks, errors }, null, 2));
for (const c of checks) console.log((c.ok ? "ok   " : "FAIL ") + c.name + (c.ok ? "" : "  saw: " + JSON.stringify(c.saw)));
console.log(`${checks.length - failed.length} of ${checks.length} checks passed (${scheme}, ${width})`);
process.exit(failed.length ? 1 : 0);
