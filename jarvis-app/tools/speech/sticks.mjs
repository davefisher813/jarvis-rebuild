// WHAT HE PUTS RIGHT STICKS, AND WHAT "IT", "1 AND 3" AND "THE SAME" ARE ABOUT (2 January 2027; docs/catalog/CHAT-STICKS-2027-01-02.md). The real app at phone width, signed in to a
// stand-in account. A name he spells out, a name his phone wrote down wrong and he mends before he sends it, and an area he puts right: each is said on the receipt, is used the next
// time, is taken back by that receipt's own Undo, and stands under What It Remembers where he changes it. Then one private item sent to the AI one time, amounts hidden, places in a
// list, and once more. What is checked is what is SAVED, what went to the model, and what is on the screen.
//   node sticks.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
// Chromium, not his iPhone; the database, the Room, the voice service and the model are stand-ins and nothing real is reached.
import fs from "node:fs";
import http from "node:http";
import { itemTable } from "./itemTable.mjs";
import { standInRoom } from "./standinRoom.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const pass = process.argv[2] ?? "light", width = Number(process.argv[3] ?? 430);
const port = (pass === "dark" ? 7300 : 6900) + Math.floor(Math.random() * 300), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [], check = (what, ok, saw = "") => { checks.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `   saw: ${String(typeof saw === "string" ? saw : JSON.stringify(saw)).slice(-700)}`}`); };

/** Everything that went to the model, and what it says back. */
const asked = [];
const model = http.createServer((req, res) => {
  let raw = ""; req.on("data", (d) => { raw += d; }); req.on("end", () => {
    const body = JSON.parse(raw || "{}"), json = (o) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (!body.tools) return json({ text: "" });
    asked.push(raw);
    if (!body.stream) return json({ text: "All right.", toolCalls: [], stop: "end_turn" });
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" });
    res.write(": on the way\n\n");
    res.write(`event: text\ndata: ${JSON.stringify({ t: "All right." })}\n\n`);
    res.write(`event: done\ndata: ${JSON.stringify({ text: "All right.", toolCalls: [], stop: "end_turn" })}\n\n`); res.end();
  });
});
await new Promise((ok) => model.listen(0, "127.0.0.1", ok));
const srv = await serve(`${S}/dist-new`, port), browser = await chromium.launch({ executablePath: CHROME });
const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: pass, timezoneId: "America/New_York", permissions: ["clipboard-read", "clipboard-write", "microphone"] });
await standInBackend(context);
const rows = new Map(), at = () => new Date().toISOString(), began = at();
const add = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
add("profile", { name: "Stand In", onboarded: true });
// Two areas, one of them private, somebody in it, and a few things of his. Every name is made up.
const work = add("category", { name: "Work", color: "blue", order: 0 }), family = add("category", { name: "Family", color: "green", order: 1, private: true });
add("person", { name: "Kim Lee", color: "blue" }); add("person", { name: "Ada Stone", color: "blue", categoryIds: [family], notes: "Her gate code is 4412" });
await itemTable(context, USER, rows);
await standInRoom(context);
/** What the next recording says, when he talks: the dictation walks (stretches.mjs) have a speaker and a listener, and this one only needs the words back. */
let spoken = "";
await context.route("**/api/**", (route) => {
  const voice = route.request().headers()["x-jarvis-transcribe"], json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
  if (voice) return json(voice === "live" ? { live: null } : { text: spoken });
  return new URL(route.request().url()).pathname === "/api/ai" ? route.continue({ url: `http://127.0.0.1:${model.address().port}/api/ai` }) : json({}, 404);
});
await context.addInitScript(() => {
  try { localStorage.setItem("jarvis.mic.explained.v1", "1"); } catch {}
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(), out = ctx.createMediaStreamDestination(), voice = ctx.createOscillator(), loud = ctx.createGain(), up = ctx.createOscillator();
    voice.frequency.value = 180; up.frequency.value = 3; loud.gain.value = 0.2; up.connect(loud.gain); voice.connect(loud); loud.connect(out); voice.start(); up.start();
    return out.stream;
  };
});
const errors = [];
let page;
/** The app, opened: for the first time, or again after the phone put it away. */
const open = async () => {
  if (page) await page.close({ runBeforeUnload: false }).catch(() => {});
  page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(600); }
  await box().waitFor({ timeout: 20000 });
};
const box = () => page.locator("#chat-dock-host textarea"), arrow = () => page.getByRole("button", { name: "Send", exact: true });
let n = 0;
const shot = (name) => page.screenshot({ path: `${OUT}/sticks-${pass}-${width}-${String(++n).padStart(2, "0")}-${name}.png` });
const until = async (ok, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(80)) if (await ok()) return true; return false; };
const of = (type, want) => [...rows.values()].filter((r) => r.entity_type === type && r.created_at >= began && want.test(JSON.stringify(r.data)));
const his = (want) => of("chat_message", want).filter((r) => r.data.role === "user");
/** What is drawn of the conversation, in order. */
const thread = () => page.evaluate(() => [...document.querySelectorAll(".chat-row")].map((r) => `${r.classList.contains("chat-row-user") ? "you" : "app"}: ${(r.querySelector("[data-user-text]") ?? r.querySelector(".chat-text") ?? r).textContent.replace(/\s+/g, " ").trim()}`));
const send = async (text) => { await box().fill(text); await arrow().click(); };
const quiet = async () => { await until(async () => !(await page.locator('.chat-thread .chat-thinking, .chat-thread [aria-busy="true"]').count()), 15000); await page.waitForTimeout(350); };
const live = (type) => [...rows.values()].filter((r) => r.entity_type === type && !r.data.deletedAt);
const tasks = () => live("task").map((r) => r.data.text), rules = () => live("learned_rule").map((r) => r.data);
const lastReceipt = async () => (await thread()).at(-1) ?? "";
/** A word on the receipt that is cut, or off the edge of the screen. */
const cut = (words) => page.evaluate((w) => { const e = [...document.querySelectorAll(".chat-row *")].filter((x) => !x.children.length && x.textContent.includes(w)).at(-1); if (!e) return "not there"; const r = e.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 || r.right > innerWidth || r.left < 0 ? `${Math.round(r.left)} to ${Math.round(r.right)}` : ""; }, words);
const undo = async () => { await page.locator(".chat-row-newest").getByRole("button", { name: "Undo", exact: true }).click(); await quiet(); };
// The mic takes no tap for a beat after a send: it stands where the arrow was.
const talk = async (words) => { spoken = words; await wait(1200); await page.getByRole("button", { name: "Speak", exact: true }).click(); const stop = page.getByRole("button", { name: "Stop Listening", exact: true }); await stop.waitFor({ timeout: 8000 }); await wait(1200); await stop.click(); await until(async () => (await box().inputValue()) !== "", 12000); await page.waitForTimeout(250); return box().inputValue(); };
const goTo = async (word) => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); await side.locator("input").first().fill(word); await side.locator("button", { hasText: new RegExp("^" + word) }).first().click(); await page.waitForTimeout(500); };
const home = async () => { await page.getByRole("button", { name: /Conversation/ }).first().click(); await box().waitFor({ timeout: 8000 }); await page.waitForTimeout(300); };

try {
  await open();
  // 1. A NAME HE SPELLS OUT.
  await send("call Carrigan tomorrow"); await until(() => tasks().includes("Call Carrigan")); await quiet();
  await send("it's spelled Kerrigan"); await until(() => tasks().includes("Call Kerrigan")); await quiet();
  check("the task is put right, and the receipt says what it remembers", tasks().includes("Call Kerrigan") && /Remembered \u00b7 Kerrigan, Not Carrigan/.test(await lastReceipt()), await lastReceipt());
  check("  whole, inside the screen", (await cut("Remembered")) === "", await cut("Remembered"));
  await shot("remembered");
  await send("email Carrigan friday"); await until(() => tasks().includes("Email Kerrigan")); await quiet();
  check("the next line he says it in is read his way, and stands as he typed it", tasks().includes("Email Kerrigan") && (await thread()).some((l) => l === "you: email Carrigan friday"), tasks());
  // 2. WHERE IT STANDS, AND HIS TO CHANGE.
  await goTo("What It Remembers");
  const line = page.getByText("Kerrigan, Not Carrigan").first(); await line.waitFor({ timeout: 8000 });
  check("it is listed under What It Remembers", (await line.count()) === 1);
  await shot("what-it-remembers");
  await line.click(); await page.getByText("Fix It", { exact: true }).click();
  const field = page.getByLabel("How it is spelled"); await field.waitFor({ timeout: 6000 });
  check("Fix It asks how it is spelled, with his spelling in it", (await field.inputValue()) === "Kerrigan", await field.inputValue());
  await field.fill("Kerigan"); await page.getByRole("button", { name: "Save", exact: true }).click(); await page.getByText("Kerigan, Not Carrigan").first().waitFor({ timeout: 8000 });
  await home();
  await send("text the office about Carrigan"); await quiet(); await send("pay Carrigan friday"); await until(() => tasks().some((t) => /^Pay Kerigan$/.test(t))); await quiet();
  check("changed there, it is read the new way at once", tasks().includes("Pay Kerigan"), tasks());
  // 3. WHAT HIS PHONE WROTE DOWN, MENDED BEFORE HE SENT IT.
  check("his words land in the box as they were heard", (await talk("call Sara tomorrow")) === "call Sara tomorrow", await box().inputValue());
  await box().fill("call Sarah tomorrow"); await arrow().click(); await until(() => tasks().includes("Call Sarah")); await quiet();
  check("one name mended in the box is kept with what the line made", /Remembered \u00b7 Sarah, Not Sara/.test(await lastReceipt()), await lastReceipt());
  const next = await talk("email Sara about the field");
  check("the next time he says it, it lands in the box his way", next === "email Sarah about the field", next);
  await shot("lands-his-way"); await box().fill("");
  await undo();
  check("that receipt's one Undo takes back the task and the spelling", !tasks().includes("Call Sarah") && !rules().some((r) => r.from === "Sara"), { tasks: tasks(), rules: rules() });
  const after = await talk("email Sara about the field");
  check("  and then it lands as it is heard again", after === "email Sara about the field", after); await box().fill("");
  // 4. WHERE A THING GOES.
  await send("buy tape for Elite Squad"); await until(() => tasks().some((t) => /Buy Tape/i.test(t))); await quiet();
  await send("put that under Work"); await until(() => live("task").some((r) => /Buy Tape/i.test(r.data.text) && r.data.category === work)); await quiet();
  check("put under Work, it goes there and the receipt says so for next time", /Remembered \u00b7 Elite Squad Goes to Work/.test(await lastReceipt()), await lastReceipt());
  await shot("goes-to-work");
  await open(); await quiet();
  await send("print the Elite Squad roster friday"); await until(() => tasks().some((t) => /Roster/i.test(t))); await quiet();
  check("opened again, the next one goes there by itself", live("task").some((r) => /Roster/i.test(r.data.text) && r.data.category === work), live("task").map((r) => [r.data.text, r.data.category === work]));
  // 5. "IT", WITH NOTHING BEFORE IT, IS ASKED ABOUT AND NEVER A NAME.
  await send("hey"); await quiet(); const many = tasks().length;
  await send("email Kim about this Friday"); await until(() => tasks().length > many); await quiet();
  check("a day is a day, and no pointing word", tasks().some((t) => /^Email Kim About This Friday$/i.test(t)), tasks().slice(-2));
  // 6. PLACES IN A LIST HE WAS JUST SHOWN.
  await send("what's on my list"); await quiet();
  const listed = await page.evaluate(() => [...document.querySelectorAll(".chat-row-newest .chat-listed, .chat-row-newest li, .chat-row-newest .ans-row")].length), before = live("task").filter((r) => r.data.done).length;
  await shot("list");
  await send("1 and 3 are done"); await until(() => live("task").filter((r) => r.data.done).length === before + 2); await quiet();
  check("1 and 3 of the list on the screen are ticked, and nothing else", live("task").filter((r) => r.data.done).length === before + 2, { listed, done: live("task").filter((r) => r.data.done).map((r) => r.data.text) });
  // 7. ONCE MORE.
  await send("session with Kim friday at 3"); await until(() => live("event").some((r) => /Session with Kim/i.test(r.data.title))); await quiet();
  await send("same thing next week"); await until(() => live("event").filter((r) => /Session with Kim/i.test(r.data.title)).length === 2); await quiet();
  const kims = live("event").filter((r) => /Session with Kim/i.test(r.data.title)).map((r) => [r.data.date, r.data.start]).sort();
  check("the same thing next week: the same hour, seven days on", kims.length === 2 && kims[0][1] === kims[1][1] && Date.parse(kims[1][0]) - Date.parse(kims[0][0]) === 7 * 86400000, kims);
  // 8. WHAT HE SPENT, WITH HIS AMOUNTS HIDDEN.
  await page.evaluate(() => localStorage.setItem("jarvis.money.hidden.v1", "on"));
  await send("yesterday I spent 42 on gas and 18 on lunch"); await until(() => live("money_tx").length === 2); await quiet();
  const spent = live("money_tx").map((r) => [r.data.amountCents, r.data.date]);
  check("two amounts said with one day are both on that day", spent.length === 2 && spent[0][1] === spent[1][1] && Date.parse(spent[0][1]) < Date.now() - 20 * 3600_000, spent);
  await send("what did I spend this week?"); await quiet();
  check("with Hide Amounts on, the answer says no amount", /\$\u2022\u2022\u2022/.test(await lastReceipt()) && !/\$\s?\d/.test(await lastReceipt()), await lastReceipt());
  await shot("hidden");
  // 9. ONE PRIVATE ITEM, TO THE AI, ONE TIME.
  await goTo("Contacts"); await page.getByText("Ada Stone").first().click(); await page.getByRole("dialog").first().waitFor({ timeout: 8000 });
  await page.getByText("Ask HAiGEN About This").first().click(); await page.getByRole("button", { name: "Send This Once", exact: true }).click(); await box().waitFor({ timeout: 8000 }); await page.waitForTimeout(500);
  asked.length = 0;
  await send("what would be a kind thing to write in a card here?"); await until(() => asked.length > 0); await quiet();
  check("the one he sent goes with the line", asked.length > 0 && asked.some((b) => /Ada Stone/.test(b)), asked.length);
  asked.length = 0;
  await send("and what about a shorter one that still sounds warm?"); await until(() => asked.length > 0); await quiet();
  check("and not with the next one", asked.length > 0 && !asked.some((b) => /Ada Stone|4412/.test(b)), asked.map((b) => (b.match(/.{60}Ada Stone.{60}/) ?? [""])[0]));
  check("nothing runs off the side of the screen", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  check("nothing went wrong on the page", errors.length === 0, errors);
} finally {
  await browser.close(); srv.close(); model.close();
}
const bad = checks.filter((c) => !c).length;
console.log(`\n${checks.length - bad} of ${checks.length} checks passed at ${width} ${pass}`);
process.exit(bad ? 1 : 0);
