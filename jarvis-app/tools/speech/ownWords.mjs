// HIS OWN WORDS SAVE AT ONCE (Dave, 26 December 2026): the real app at 430, signed in to a stand-in account, a scripted model behind /api/ai.
// A list said in one breath is saved with no card, a card stays out of the way while he types, and a follow-up whose first try dies and whose
// second comes back empty is still answered. Chromium, not his iPhone, and not the live model.   node ownWords.mjs   (build: $SPEECH_LAB/dist-new)
import fs from "node:fs";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const port = 4600 + Math.floor(Math.random() * 100);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW });
await standInBackend(context);
const rows = await itemTable(context, USER);
const asks = [];
let plan = []; // what the scripted model does with the next asks: "drop" | "empty" | "auto"
const LIST = ["Finish modules", "Meet with all the trainers", "Create a game plan for pickleball", "Front desk process", "Workout app", "Screening and intro", "Closing leads game plan"];
await context.route("**/api/**", async (route) => {
  const req = route.request();
  if (req.method() !== "POST" || req.headers()["x-jarvis-transcribe"]) return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {}
  const msgs = body.messages ?? [], last = msgs.at(-1) ?? {};
  const lastText = typeof last.content === "string" ? last.content : JSON.stringify(last.content ?? "");
  const hasResults = Array.isArray(last.content) && last.content.some((c) => c.type === "tool_result");
  const step = plan.shift() ?? "auto";
  asks.push({ step, tools: !!body.tools, kind: body.kind, hasResults, last: lastText.slice(0, hasResults ? 700 : 90) });
  if (step === "drop") return route.abort("connectionreset");
  const reply = (o) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
  if (step === "empty") return reply({ text: "", toolCalls: [], stop: "end_turn" });
  if (!body.tools) return reply({ text: "" });
  if (hasResults) return reply({ text: "All set.", toolCalls: [], stop: "end_turn" });
  if (/finish modules/i.test(lastText)) return reply({ text: "", stop: "tool_use", toolCalls: LIST.map((text, i) => ({ id: "c" + i, name: "create_task", input: { text, due: "2027-01-01" } })) });
  if (/plumber/i.test(lastText)) return reply({ text: "", stop: "tool_use", toolCalls: [{ id: "p1", name: "create_task", input: { text: "Book the plumber" } }] });
  return reply({ text: "They are all on your list, due Friday, January 1.", toolCalls: [], stop: "end_turn" });
});
const page = await context.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
const box = page.locator("#chat-dock-host textarea");
await box.waitFor({ timeout: 20000 });
const shot = (n) => page.screenshot({ path: `${OUT}/o1-${n}.png` });
const say = async (t) => { await box.fill(t); await page.getByRole("button", { name: "Send", exact: true }).click(); };
const seen = (t, ms = 20000) => page.getByText(t).last().waitFor({ timeout: ms });
const n = (t) => page.getByText(t).count();
const res = {};
// 1. The list, in one breath, as he said it.
await say("I need to finish modules, meet with all the trainers, create a game plan for pickleball, front desk process, workout app, screening and intro, and closing leads game plan. All due this Friday.");
try { await seen(/Added 7 tasks/i, 15000); } catch { await shot("1-fail"); console.log(JSON.stringify(asks, null, 1)); console.log((await page.locator("main, #root").first().innerText()).slice(-1500)); await browser.close(); srv.close(); process.exit(1); }
res.listSaved = { receipt: await page.getByText(/Added 7 tasks/i).last().innerText(), approveButtons: await page.getByRole("button", { name: "Approve" }).count(), cards: await page.getByRole("group", { name: "Approval Required" }).count(), undo: await page.getByRole("button", { name: "Undo" }).count() };
await shot("1-list-saved");
// 2. A card that would ask (his calendar, on a new account) goes out of the way while he is typing, and comes back when he stops.
const CARD = /^Delete \d+ Tasks?\?$/;
await say("delete all my tasks");
await page.getByRole("button", { name: /^Delete \d+ Tasks?$/ }).waitFor({ timeout: 20000 });
res.cardWords = await page.getByRole("button", { name: /^Delete \d+ Tasks?$/ }).innerText();
await shot("2a-card-up");
await box.fill("and I also need to");
await page.getByRole("button", { name: /^Delete \d+ Tasks?$/ }).waitFor({ state: "detached", timeout: 10000 });
res.heldWhileTyping = { cardOnScreen: await page.getByRole("button", { name: /^Delete \d+ Tasks?$/ }).count(), box: await box.inputValue() };
await shot("2b-typing-card-held");
await box.fill("");
await page.getByRole("button", { name: /^Delete \d+ Tasks?$/ }).waitFor({ timeout: 10000 });
res.backWhenHeStops = await page.getByRole("button", { name: /^Delete \d+ Tasks?$/ }).count();
// His next line is not an answer to the card, and nothing is deleted by it.
await say("Book the plumber");
await seen(/Saved: Book the Plumber|Added: Book the plumber/i);
res.afterNextLine = { text: (await page.locator(".chat-row").allInnerTexts()).slice(-4).map((t) => t.replace(/\s+/g, " ").slice(0, 120)), deleted: await n(/^Deleted/) };
await shot("2c-next-line");
// 3. A follow-up whose first try dies on the way, and whose second comes back empty, is still answered, with no retyping.
plan = ["drop", "empty"];
const before = asks.length;
await say("Did those all get this Friday as the due date?");
await seen("They are all on your list, due Friday, January 1.", 40000);
res.followUp = { asks: asks.slice(before).map((a) => a.step), noAnswerLine: await n(/didn.t get an answer back/i), couldntReach: await n(/Couldn.t reach/i) };
await shot("3-follow-up-answered");
res.tasksInTheTable = [...rows.values()].filter((r) => r.entity_type === "task").map((r) => `${r.data.text ?? r.data.title} | due ${r.data.due ?? r.data.dueDate ?? "-"}`);
res.errors = errors;
res.modelAsks = asks;
fs.writeFileSync(`${OUT}/o1.json`, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, modelAsks: asks.length }, null, 1));
await browser.close(); srv.close();
