// HIS ASSISTANTS COME IN, AND HE IS TOLD (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and
// idle or due items, and surfaces what matters ... in the same conversation, under the same rules as the rest of your build (receipts, Undo, no dead ends)"). The
// real app at phone width on his own evening (Saturday, December 26, 2026, 5:45 PM, New York), signed in to a stand-in account whose Dot raised three old reminders.
// The agents' own side is proven by the edge function's tests; this is what he sees and does about it.
//   node agentIntake.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
// Chromium, not his iPhone; the database, the Room and the AI are stand-ins and nothing real is reached.
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { standInRoom } from "./standinRoom.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const pass = process.argv[2] ?? "light", width = Number(process.argv[3] ?? 430), NIGHT = new Date("2026-12-26T17:45:00-05:00");
const port = 4500 + Math.floor(Math.random() * 90), srv = await serve(`${S}/dist-new`, port), browser = await chromium.launch({ executablePath: CHROME });
const checks = [];
const check = (what, ok, saw = "") => { checks.push({ what, ok: !!ok }); console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `   saw: ${String(typeof saw === "string" ? saw : JSON.stringify(saw)).slice(-700)}`}`); };
const rows = new Map(), back = (min) => new Date(NIGHT.getTime() - min * 60_000).toISOString();
const put = (entity_type, data, min = 3000) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: back(min), created_at: back(min) }); return id; };
put("profile", { name: "Stand In", onboarded: true });
put("task", { text: "Buy Milk", done: false, category: "" });
const van = put("task", { text: "Book the Van", done: false, due: "2026-12-23", category: "" });
const old = [["Call Mom", "2026-12-12"], ["Pay the Ref", "2026-12-14"], ["Book the Bus", "2026-12-16"]].map(([text, startDate]) => put("task", { text, done: false, due: startDate, category: "", reminder: { time: "09:00", repeat: { kind: "once" }, startDate } }));
put("task", { text: "Take Vitamins", done: false, category: "", reminder: { time: "08:00", repeat: { kind: "daily" } } });
const film = put("event", { title: "Film Session", date: "2026-12-26", start: "19:00", end: "20:00", category: "" });
put("chat_message", { role: "user", text: "good night", ts: back(900) }, 900);
put("chat_message", { role: "jarvis", text: "Good night", ts: back(899) }, 899);

const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: pass, timezoneId: "America/New_York" });
await standInBackend(context);
await itemTable(context, USER, rows);
const agents = [{ id: "61000000-0000-4000-8000-000000000001", name: "Dot", awake: true, connected: true }, { id: "61000000-0000-4000-8000-000000000002", name: "Claude", awake: true, connected: true }];
const room = await standInRoom(context, { agents });
room.clock = () => NIGHT.getTime();
for (const id of old) room.flag("reminder", id, "Dot", "Nobody has touched these in over a week");
let asked = 0;
await context.route("**/api/**", (route) => { const ai = new URL(route.request().url()).pathname === "/api/ai"; if (ai) asked++; return route.fulfill({ status: ai ? 200 : 404, contentType: "application/json", body: JSON.stringify(ai ? { text: "(the model)", toolCalls: [], stop: "end_turn" } : {}) }); });
const page = await context.newPage(), errors = [];
await page.clock.install({ time: NIGHT });
page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
const box = page.locator("#chat-dock-host textarea");
await box.waitFor({ timeout: 20000 });
let n = 0;
const shot = (name) => page.screenshot({ path: `${OUT}/agents-${pass}-${width}-${String(++n).padStart(2, "0")}-${name}.png` });
const settle = (ms = 700) => page.waitForTimeout(ms), button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
const thread = async () => (await page.locator(".chat-thread").innerText()).replace(/\s+/g, " "), since = async (mark) => (await thread()).slice(mark);
const say = async (t) => { await box.fill(t); await button("Send").click(); }, seen = (t, ms = 15000) => page.getByText(t).last().waitFor({ timeout: ms }).then(() => true, () => false);
const tap = async (name) => { await button(name).last().click(); await settle(); }, done = () => old.filter((id) => rows.get(id)?.data.reminder?.lastDone).length;
/** Words of a found line drawn over other words of it, or past the end of their own line. */
const crossed = () => page.evaluate(() => [...document.querySelectorAll(".chat-thread .hg-found .row")].flatMap((row) => {
  const parts = [...row.querySelectorAll(".hg-line-words > span:first-child, .fact")].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return { t: e.textContent, boxes: [...r.getClientRects()].filter((b) => b.width > 1) }; }), edge = row.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3;
  return [...parts.flatMap((p, i) => parts.slice(i + 1).flatMap((q) => (p.boxes.some((a) => q.boxes.some((b) => hit(a, b))) ? [`${p.t} over ${q.t}`] : []))), ...parts.filter((p) => p.boxes.some((b) => b.right > edge.right + 1 || b.left < edge.left - 1)).map((p) => `${p.t} runs out`)];
}));
const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), card = page.locator(".ask-card");

try {
  // 1. HE COMES BACK TO A QUIET CONVERSATION. ONE LINE SAYS WHAT TO START WITH, AND WHEN HE HAS READ IT THE THING ITSELF IS THERE, FROM WHOEVER SAW IT.
  const line = page.locator("[data-handover]");
  await line.waitFor({ timeout: 20000 }); await settle();
  const opens = (await line.locator(".handover-says").innerText()).replace(/\s+/g, " ");
  check("the first thing he is told is what they flagged, by name, in one sentence", /things need you\. Start with What Dot Flagged: Call Mom, Pay the Ref and 1 More\./.test(opens), opens);
  await settle(7000);
  check("and nothing is stacked on that line while it stands", (await card.count()) === 0);
  await shot("opens");
  await line.locator(".swipe-away-key").focus(); await page.keyboard.press("Enter"); await settle(400);
  await card.waitFor({ timeout: 20000 }); await settle();
  const words = (await card.innerText()).replace(/\s+/g, " ");
  check("one card, from the one who raised it, with each by its name and the words that came with it", (await card.count()) === 1 && /From Dot You Have 3 Old Reminders Call Mom Pay the Ref Book the Bus “Nobody has touched these in over a week”/.test(words), words);
  check("and a tap for each way to settle it", (await button("Mark Them Done").count()) === 1 && (await button("Delete Them").count()) === 1 && (await button("Not Now").count()) === 1, words);
  const at = await card.boundingBox(), dock = await page.locator("#chat-dock-host").boundingBox();
  check("in sight, above the box, and nothing runs off the side", at && at.y > 60 && at.y + at.height <= dock.y + 1 && (await wide()) <= 0, { at, dock });
  await shot("card");
  // 2. NOTHING IN HIS WAY.
  await box.fill("I also need to"); await settle(500);
  check("it leaves the screen while he types", (await card.count()) === 0);
  await box.fill(""); await settle(1400);
  check("and is back when he stops", (await card.count()) === 1);
  // 3. A TAP, A RECEIPT, AN UNDO.
  await tap("Mark Them Done"); await settle(900);
  check("one tap settles all three, with their names on the receipt", done() === 3 && /Done: 3 Reminders.*Call Mom.*Pay the Ref.*Book the Bus/.test(await thread()), { d: done(), t: await thread() });
  await shot("receipt");
  await tap("Undo"); await settle(900);
  check("and Undo puts all three back", done() === 0, { d: done(), t: await thread() });
  // 4. HE ASKS, IN HIS OWN WORDS, AND THE ANSWER IS A LIST HE CAN TAP.
  room.flag("task", van, "Dot", "Nobody has booked it and practice is Tuesday"); room.flag("event", film, "Claude", "It has no place on it");
  await page.evaluate(() => { window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")); }); await settle(1500);
  let mark = (await thread()).length;
  await say("what did my agents flag"); await seen(/Your Assistants Flagged/); await settle(900);
  const list = await since(mark);
  check("what they flagged, each with its day and what was said about it", /Your Assistants Flagged 5 Things/.test(list) && /Book the Van 3 Days Late/.test(list) && /Film Session Today at 7:00 PM/i.test(list) && /practice is Tuesday/.test(list), list);
  check("no line of it is cut or runs off the side, and no words run into others", (await wide()) <= 0 && !(await crossed()).length, await crossed());
  const edges = await page.evaluate(() => { const at = (e) => (e ? Math.round(e.getBoundingClientRect().left) : null), rows = [...document.querySelectorAll(".chat-thread .hg-found .row")]; return { page: at(document.querySelector(".chat-thread .chat-jarvis .chat-text")), marks: [...new Set(rows.map((r) => at(r.querySelector("svg"))))], words: [...new Set(rows.map((r) => at(r.querySelector(".hg-line-words > span"))))] }; });
  check("each one's mark stands where his answers start, with its name beside it", edges.marks.length === 1 && edges.words.length === 1 && Math.abs(edges.marks[0] - edges.page) <= 3 && edges.words[0] - edges.page === 32, edges);
  await shot("asked");
  // 5. CLEAR THEM IS ABOUT THOSE, WITH A WAY BACK, AND CHANGES NOTHING OF HIS.
  mark = (await thread()).length;
  await say("clear them"); await seen(/Cleared 5 Flagged Things/); await settle();
  check("cleared, and his records are as they were", /Cleared 5 Flagged Things · Your Records Are as They Were/.test(await since(mark)) && done() === 0 && rows.has(van), await since(mark));
  check("the server is not told while it can still be taken back", !room.told.some((t) => t.startsWith("clear")), room.told);
  await shot("cleared");
  mark = (await thread()).length;
  await say("undo"); await settle(1200);
  await say("what did my agents flag"); await settle(1500);
  check("undo, in a word, and all five are back", /Your Assistants Flagged 5 Things/.test(await since(mark)), await since(mark));
  // 6. WHO MAY SEE HIS DAY IS HIS TO SAY HERE.
  mark = (await thread()).length;
  await say("don't let Dot see my schedule"); await seen(/Dot Cannot See Your Day Now/); await settle();
  check("Dot is out, and the server knows", room.told.at(-1) === "day Dot never", room.told);
  await shot("switched-off");
  await say("undo"); await settle(1200);
  check("and back in with a word", room.told.at(-1) === "day Dot free", room.told);
  mark = (await thread()).length;
  await say("did anybody look at my schedule today"); await settle(1500);
  check("what they flagged they had in front of them, and he is told when", /Yes · (?:Dot and Claude|Claude and Dot) Had Your Day in Front of Them Today/.test(await since(mark)) && /Dot · Today at 5:15 PM · Flagged 4 Things/.test(await since(mark)), await since(mark));
  check("and none of it was the AI's to answer", asked === 0, asked);
  // 7. NEEDS YOU IS THE SAME LIST. ONE LINE FOR WHAT THEY FLAGGED, AND THE VAN, WHICH IS LATE BY HIS OWN RECORD, IS THE LINE IT HAS ALWAYS HAD.
  mark = (await thread()).length;
  await say("what needs me"); await settle(1500);
  check("the same lines when he asks what needs him, names in plain words", /Five things need you.*Your Assistants Flagged 4 Things Call Mom, Pay the Ref and 2 More.*Book the Van 3 Days Late/.test(await since(mark)), await since(mark));
  await shot("needs-me");
  await button(/menu/i).first().click(); await settle();
  if (!(await button(/^Needs You/).count())) { await button(/^My Day/).first().click(); await settle(); }
  await button(/^Needs You/).first().click(); await settle(1500);
  const needs = (await page.locator("#root").innerText()).replace(/\s+/g, " ");
  check("one line there for everything they flagged, and a thing with a line of its own is not said twice", (needs.match(/Your Assistants Flagged 4 Things/g) ?? []).length === 1 && (needs.match(/Book the Van/g) ?? []).length === 1 && /Start with What Your Assistants Flagged\./.test(needs), needs);
  await shot("needs");
  await page.getByText("Your Assistants Flagged 4 Things").first().click(); await settle(900);
  check("and it opens to each one by its name", /Call Mom/.test((await page.locator("body").innerText())) && /Film Session/.test((await page.locator("body").innerText())));
  const said = await page.evaluate(() => [...document.querySelectorAll(".sheet-scrim .row .conn-meta")].map((e) => ({ t: e.textContent, cut: e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 })));
  check("with what was said about each, whole", said.length === 4 && said.some((x) => /Nobody has touched these in over a week/.test(x.t)) && !said.some((x) => x.cut), said);
  await shot("needs-open");
  check("nothing there runs off the side", (await wide()) <= 0);
  // 8. HE CLEARS THEM THERE AND PUTS THE PHONE DOWN: THE SERVER HEARS IT THEN.
  await tap("Clear These");
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await settle(1200);
  check("cleared on the page, and told to the server when he leaves the app", room.told.filter((t) => t.startsWith("clear")).length === 4 && done() === 0, room.told);
  check("no page error", !errors.length, errors);
} catch (e) { check("the walk ran to its end", false, String(e)); await shot("stopped"); console.log((await page.locator("#root").first().innerText()).slice(-1200)); }
await browser.close(); srv.close();
const bad = checks.filter((c) => !c.ok).length;
console.log(`${checks.length - bad} of ${checks.length} checks, ${pass}, ${width} wide`);
process.exit(bad ? 1 : 0);
