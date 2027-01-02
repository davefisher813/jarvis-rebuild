// BUILDER B'S TWO THAT CAN BE SEEN (fine:96 and M050). The real app at phone width, signed in to a stand-in account, with made-up records:
// a contact in a private area asks before it is named to the AI, and says yes for that one time only; a deleted contact comes back from
// the Trash with the link it was taken off, and the receipt counts it. Chromium, not his iPhone; the database is a stand-in.
// Not walked here, and held by unit tests instead: the Hub's Otherwise line (M076 needs the agent layer's server) and Missed on a program
// of several weeks (M090).
//   node buildersB.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk)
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
const settings = await settingTable(context);
const at = () => new Date().toISOString();
const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
put("profile", { name: "Stand In", onboarded: true });
const area = put("category", { name: "Family", color: "blue", order: 0, private: true });
const ada = put("person", { name: "Ada Stone", color: "blue", categoryIds: [area] });
const task = put("task", { text: "Call Ada about the lease", done: false, personId: ada });
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
const shot = (n) => page.screenshot({ path: `${OUT}/buildersB-${scheme}-${width}-${n}.png` });
const menu = async () => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); return side; };
const goTo = async (word) => { const side = await menu(); await side.getByRole("searchbox").or(side.locator("input")).first().fill(word); await side.locator("button", { hasText: new RegExp("^" + word) }).first().click(); };
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const about = () => page.evaluate(() => sessionStorage.getItem("jarvis.chat.about.v1"));
const toast = async (re) => { const t = page.locator(".toast", { hasText: re }).first(); await t.waitFor({ timeout: 8000 }); return (await t.innerText()).replace(/\s+/g, " ").trim(); };
const SAYS = "In a Private Area · Sends This One Item to the AI, This One Time";
const res = {};
try {
  // fine:96. A CONTACT IN A PRIVATE AREA ASKS BEFORE IT IS NAMED TO THE AI.
  await goTo("Contacts");
  await page.getByText("Ada Stone").first().waitFor({ timeout: 15000 });
  await page.getByText("Ada Stone").first().click();
  const sheet = page.getByRole("dialog").first();
  await sheet.waitFor({ timeout: 8000 });
  await page.getByText("Ask HAiGEN About This").first().click();
  const ask = page.getByRole("dialog", { name: SAYS });
  await ask.waitFor({ timeout: 6000 });
  res.ask = (await ask.innerText()).replace(/\s+/g, " ").trim();
  check("a tap on Ask HAiGEN About This on a private contact asks first, in those words", res.ask.toLowerCase().includes(SAYS.toLowerCase()), res.ask);
  check("its two answers are Cancel and Send This Once", JSON.stringify(await ask.getByRole("button").allInnerTexts()) === JSON.stringify(["Cancel", "Send This Once"]), await ask.getByRole("button").allInnerTexts());
  const sizes = await ask.getByRole("button").evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().height)));
  check("each answer is at least 44 tall", sizes.every((h) => h >= 44), sizes);
  check("the question fits the screen", (await wide()) <= 0, await wide());
  check("nothing is named before his answer", (await about()) === null, await about());
  await shot("1-send-once");
  await ask.getByRole("button", { name: "Cancel", exact: true }).click();
  await ask.waitFor({ state: "hidden", timeout: 6000 });
  check("Cancel names nothing and leaves him on the contact", (await about()) === null && (await page.getByText("Ask HAiGEN About This").count()) > 0, await about());
  await page.getByText("Ask HAiGEN About This").first().click();
  await ask.waitFor({ timeout: 6000 });
  await ask.getByRole("button", { name: "Send This Once", exact: true }).click();
  await page.waitForTimeout(1200);
  res.about = await about();
  check("Send This Once names that one contact to the conversation", !!res.about && JSON.parse(res.about).id === ada, res.about);
  await shot("2-named");
  // The yes was for that one time: the same tap asks again.
  await page.evaluate(() => sessionStorage.removeItem("jarvis.chat.about.v1"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await goTo("Contacts");
  await page.getByText("Ada Stone").first().waitFor({ timeout: 15000 });
  await page.getByText("Ada Stone").first().click();
  await page.getByText("Ask HAiGEN About This").first().waitFor({ timeout: 8000 });
  await page.getByText("Ask HAiGEN About This").first().click();
  check("the same contact asks again at the next tap", await ask.waitFor({ timeout: 6000 }).then(() => true, () => false));
  check("and the area is as private as it was", rows.get(area)?.data.private === true, rows.get(area)?.data);
  await ask.getByRole("button", { name: "Cancel", exact: true }).click();
  await ask.waitFor({ state: "hidden", timeout: 6000 });

  // M050. A DELETED CONTACT COMES BACK WITH THE LINK IT WAS TAKEN OFF.
  await page.getByText("Delete Contact").first().click();
  await page.getByRole("button", { name: "Delete Contact", exact: true }).last().click();
  res.deleted = await toast(/Deleted/);
  await page.waitForTimeout(1200);
  check("the contact is deleted and its task no longer points at it", !rows.has(ada) && !rows.get(task)?.data.personId, { has: rows.has(ada), task: rows.get(task)?.data });
  const copy = [...settings.values()].find((r) => String(r.key).startsWith("trash.") && String(r.key).endsWith(ada));
  res.copy = copy?.value?.links ?? copy?.value;
  check("the Trash's copy says which link was taken off", Array.isArray(copy?.value?.links) && copy.value.links.some((l) => l.on === task && l.field === "personId" && l.was === ada), res.copy);
  await goTo("Trash");
  await page.getByText("Ada Stone").first().waitFor({ timeout: 15000 });
  await page.getByText("Ada Stone").first().click();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  res.restored = await toast(/Restored/);
  check("the receipt counts the link that came back", res.restored.includes("Contact Restored · 1 Link Restored"), res.restored);
  check("the receipt fits the screen", (await wide()) <= 0, await wide());
  await shot("3-restored");
  await page.waitForTimeout(800);
  check("the contact is back under its own id and the task points at it again", rows.has(ada) && rows.get(task)?.data.personId === ada, { has: rows.has(ada), task: rows.get(task)?.data });
} catch (e) { await shot("fail"); res.failed = String(e).slice(0, 400); res.text = (await page.locator("body").innerText().catch(() => "")).slice(0, 1200); check("the walk finished", false, res.failed); }
check("no page error", errors.length === 0, errors);
await browser.close(); srv.close();
const failed = checks.filter((c) => !c.ok);
fs.writeFileSync(`${OUT}/buildersB-${scheme}-${width}.json`, JSON.stringify({ checks, res }, null, 1));
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed, res }, null, 1));
process.exit(failed.length ? 1 : 0);
