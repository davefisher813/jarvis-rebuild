// HIS SELECTIONS, IN THE APP (Dave, 29 December 2026: "PUT MY SELECTIONS IN THE APP NOW."). The real app at phone width, signed in to a
// stand-in account: a contact opens the one reading sheet first and Edit goes on to the contact's page (detail B); the event sheet has a
// Time Zone row and a picked place is saved on the event (fine:37). Chromium, not his iPhone; the database is a stand-in.
//   node selections.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk)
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
const port = 4700 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
await standInBackend(context);
const rows = await itemTable(context, USER);
await settingTable(context);
const at = () => new Date().toISOString();
const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
put("profile", { name: "Stand In", onboarded: true });
put("person", { name: "Ada Stone", color: "blue", email: "ada@example.com" });
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
const shot = (n) => page.screenshot({ path: `${OUT}/selections-${scheme}-${width}-${n}.png` });
const menu = async () => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); return side; };
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const res = {};
try {
  // A CONTACT IS READ IN THE ONE SHEET FIRST.
  let side = await menu();
  await side.getByRole("searchbox").or(side.locator("input")).first().fill("Contacts");
  await side.locator("button", { hasText: /^Contacts/ }).first().click();
  await page.getByText("Ada Stone").first().waitFor({ timeout: 15000 });
  await page.getByText("Ada Stone").first().click();
  const sheet = page.getByRole("dialog");
  await sheet.waitFor({ timeout: 8000 });
  const words = await sheet.innerText();
  check("a tap on a contact opens the reading sheet, not a page", /Ada Stone/.test(words) && /Close/.test(words) && /Ask HAiGEN About This/.test(words), words.slice(0, 300));
  check("the sheet fits the screen", (await wide()) <= 0, await wide());
  await shot("1-contact-sheet");
  await sheet.getByRole("button", { name: "Edit", exact: true }).click();
  await page.waitForTimeout(900);
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  check("Edit goes on to the contact's own page", (await page.getByRole("dialog").count()) === 0 && (await page.getByText("Ada Stone").count()) > 0 && await edit.isVisible(),
    (await page.locator("#root").innerText()).slice(0, 200));
  await shot("2-contact-page");
  await edit.click({ timeout: 6000 });
  const name = sheet.getByLabel("Name", { exact: true });
  await name.waitFor({ timeout: 6000 });
  check("the visible Edit button opens the right person's form", (await name.inputValue()) === "Ada Stone");
  await sheet.getByRole("button", { name: "Cancel", exact: true }).click({ timeout: 6000 });
  await sheet.waitFor({ state: "hidden", timeout: 6000 });

  // AN EVENT HE MAKES HIMSELF CAN SAY ITS ZONE.
  side = await menu();
  await side.locator("button", { hasText: /^Schedule/ }).first().click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /^(Add Event|New Event|Add)$/ }).first().click();
  const title = page.getByPlaceholder(/happening/i);
  await title.waitFor({ timeout: 8000 });
  await title.fill("Dinner in Town");
  const zone = page.getByRole("button", { name: /Time Zone/ });
  check("the event sheet has a Time Zone row that reads Same as Yours", (await zone.count()) === 1 && /Same as Yours/.test(await zone.innerText()), await zone.count());
  await zone.scrollIntoViewIfNeeded();
  await zone.click();
  await page.getByRole("menuitemradio", { name: "Los Angeles", exact: true }).click();
  check("a picked place shows on the row", /Los Angeles/.test(await zone.innerText()), await zone.innerText());
  check("the sheet fits the screen with the row on it", (await wide()) <= 0, await wide());
  await zone.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  await shot("3-event-zone");
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.waitForTimeout(1500);
  const made = [...rows.values()].find((r) => r.entity_type === "event" && r.data.title === "Dinner in Town");
  check("the event is saved with its zone", made?.data.zone === "America/Los_Angeles", made?.data);
  res.event = made?.data;
} catch (e) { await shot("fail"); res.failed = String(e).slice(0, 400); res.text = (await page.locator("#root").innerText().catch(() => "")).slice(0, 1200); check("the walk finished", false, res.failed); }
check("no page error", errors.length === 0, errors);
await browser.close(); srv.close();
const failed = checks.filter((c) => !c.ok);
fs.writeFileSync(`${OUT}/selections-${scheme}-${width}.json`, JSON.stringify({ checks, res }, null, 1));
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed, res }, null, 1));
process.exit(failed.length ? 1 : 0);
