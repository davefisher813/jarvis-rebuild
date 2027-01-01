// THE REBUILT CHAT, WALKED (his orders of 26 December 2026: "it's like if I asked you to do it why doesn't it feel like that?"). The real app at phone width, signed in to a
// stand-in account on his own evening (Saturday, December 26, 2026, 5:45 PM, New York), with a stand-in Room, a scripted model and a scripted speaker. It checks what the
// order asks to see: his two events in one breath, several jobs in one line, a look-back, a job handed to the team that comes back, a card that keeps out of the way while
// he types and while he talks, a line that survives a dead connection, an AI that is out of credit, the cards in Needs You, and the same conversation on a second screen.
//   node chatRebuild.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
// Chromium, not his iPhone; the database, the Room, the model and the transcriber are stand-ins and nothing real is reached.
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { standInRoom } from "./standinRoom.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const pass = process.argv[2] ?? "light", width = Number(process.argv[3] ?? 430);
const NIGHT = new Date("2026-12-26T17:45:00-05:00");
const port = 4700 + Math.floor(Math.random() * 90);
const srv = await serve(`${S}/dist-new`, port);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"] });
const checks = [];
const check = (what, ok, saw = "") => { checks.push({ what, ok: !!ok }); console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `   saw: ${String(typeof saw === "string" ? saw : JSON.stringify(saw)).slice(-700)}`}`); };

const rows = new Map(), at = () => NIGHT.toISOString();
const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
put("profile", { name: "Stand In", onboarded: true });
put("task", { text: "Call the plumber", done: false, due: "2026-12-24", category: "" });
put("task", { text: "Finish the monthly report", done: false, due: "2026-12-26", category: "" });
put("event", { title: "Dinner with Marco", date: "2026-12-27", start: "19:00", end: "20:30", category: "" });
put("event", { title: "Session with Kim", date: "2026-12-28", start: "10:00", end: "11:00", category: "" });
put("person", { name: "Marco Diaz", group: "contacts", phone: "5552013344", aliases: [] });
put("person", { name: "Kim Lee", group: "contacts", email: "kim@example.test", aliases: [] });
const model = { asks: [], mode: "ok", say: "Noted.", heard: "" };

/** One screen of the account: the same table and the same Room behind every one of them. */
let room = null;
async function screenOf(view) {
  const context = await browser.newContext({ ...view, colorScheme: pass, timezoneId: "America/New_York", permissions: ["microphone"] });
  await standInBackend(context);
  await itemTable(context, USER, rows);
  const r = await standInRoom(context);
  if (room) { r.messages = room.messages; r.questions = room.questions; r.answered = room.answered; r.acked = room.acked; } else room = r;
  await context.route("**/api/**", async (route) => {
    const req = route.request(), send = (o, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
    if (new URL(req.url()).pathname !== "/api/ai" || req.method() !== "POST") return send({}, 404);
    const voice = req.headers()["x-jarvis-transcribe"];
    if (voice === "1") return send({ text: model.heard });
    if (voice) return send({ live: null });
    let body = {}; try { body = JSON.parse(req.postData() || "{}"); } catch {}
    if (!body.tools) return send({ text: "" });
    const last = (body.messages ?? []).at(-1), words = typeof last?.content === "string" ? last.content : JSON.stringify(last?.content ?? "");
    model.asks.push({ mode: model.mode, words });
    if (model.mode === "credit") return send({ error: "The AI provider account is out of credit · Add credit, then ask again", code: "AI_PROVIDER_CREDIT", retryable: false, detail: null }, 502);
    return send({ text: model.say, toolCalls: [], stop: "end_turn" });
  });
  await context.addInitScript((id) => {
    try { localStorage.setItem("jarvis.mic.explained.v1", "1"); localStorage.setItem(`jarvis.setting.v1.chat.power.${id}`, JSON.stringify({ value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 })); } catch {}
    // A voice: a buzz that rises and falls as talk does. What it "says" is the transcriber's stand-in's to give.
    const W = { ctx: null, bus: null };
    const world = () => { if (W.ctx) return; W.ctx = new AudioContext({ sampleRate: 48000 }); W.bus = W.ctx.createGain(); const sink = W.ctx.createGain(); sink.gain.value = 0; W.bus.connect(sink); sink.connect(W.ctx.destination); };
    navigator.mediaDevices.getUserMedia = async () => { world(); await new Promise((go) => setTimeout(go, 200)); const d = W.ctx.createMediaStreamDestination(); W.bus.connect(d); return d.stream; };
    window.__talk = (seconds) => {
      world();
      const o = W.ctx.createOscillator(), g = W.ctx.createGain(), t = W.ctx.currentTime;
      o.type = "sawtooth"; o.frequency.value = 150; g.gain.value = 0; o.connect(g); g.connect(W.bus);
      for (let at = 0; at < seconds; at += 0.28) { g.gain.setTargetAtTime(0.35, t + at, 0.03); g.gain.setTargetAtTime(0.03, t + at + 0.17, 0.03); }
      g.gain.setTargetAtTime(0, t + seconds, 0.02); o.start(t); o.stop(t + seconds + 0.3);
    };
  }, USER.id);
  const page = await context.newPage(), errors = [];
  await page.clock.install({ time: NIGHT });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(800); }
  const box = page.locator("#chat-dock-host textarea");
  await box.waitFor({ timeout: 20000 });
  return { context, page, box, errors };
}

const main = await screenOf({ ...VIEW, viewport: { width, height: 932 } }), { page, box, context } = main;
let n = 0;
const shot = (name) => page.screenshot({ path: `${OUT}/chat-${pass}-${width}-${String(++n).padStart(2, "0")}-${name}.png` });
const settle = (ms = 700) => page.waitForTimeout(ms);
const say = async (t) => { await box.fill(t); await page.getByRole("button", { name: "Send", exact: true }).click(); };
const seen = (t, ms = 15000) => page.getByText(t).last().waitFor({ timeout: ms }).then(() => true, () => false);
const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
const tap = async (name) => { await button(name).last().click(); await settle(); };
const thread = async () => (await page.locator(".chat-thread").innerText()).replace(/\s+/g, " ");
/** What has been said since this mark, so a check never passes on an earlier line. */
const since = async (mark) => (await thread()).slice(mark);
const kind = (k) => [...rows.values()].filter((r) => r.entity_type === k).map((r) => r.data);
const events = () => kind("event").map((d) => `${d.title} | ${d.date} ${d.start}-${d.end ?? ""}`);
const tasks = () => kind("task").filter((d) => !d.done).map((d) => `${d.text} | ${d.due ?? d.reminder?.startDate ?? "-"}${d.reminder?.time ? ` ${d.reminder.time}` : ""}`);
const SAYS_NO = /I don.t have a way|only tasks|Want me to|I don.t see any|didn.t get an answer/i;

try {
  await shot("open");
  // 1. HIS OWN SENTENCE, WORD FOR WORD.
  await say("Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30.");
  // A title also appears in the pending plan. Read the stored rows only after the receipt arrives.
  await button("Undo Both").waitFor({ timeout: 15000 });
  const two = events().filter((e) => /Elite|Ryan/i.test(e));
  check("his sentence is two events, at the times he said, on December 27", two.length === 2 && two.includes("Elite Squad Workout | 2026-12-27 10:30-12:30") && two.includes("Lesson with Ryan Lem | 2026-12-27 12:30-13:30"), two);
  check("with a receipt and one Undo, no card, no question and no task", (await button("Undo Both").count()) === 1 && (await button("Approve").count()) === 0 && !SAYS_NO.test(await thread()) && !tasks().some((t) => /elite|ryan/i.test(t)), await thread());
  check("and nobody had to ask the AI", model.asks.length === 0, model.asks);
  await shot("two-events");
  // 2. ONE LINE, SEVERAL JOBS, EACH UNDER ITS OWN RULE.
  let mark = (await thread()).length;
  await say("Add milk to my list, remind me to call Kim tomorrow at 9, I spent $42 at Target, and text Marco I'm running late");
  await seen(/Text Marco Diaz\?/); await settle();
  check("three of its jobs are saved at once", tasks().includes("Milk | -") && tasks().some((t) => /^Call Kim \| 2026-12-27 0?9:00/.test(t)) && kind("money_tx").concat(kind("tracker_tx")).some((d) => d.amountCents === 4200), { t: tasks(), m: [...new Set([...rows.values()].map((r) => r.entity_type))] });
  check("and the text to somebody is a card, not a send", (await button("Open in Messages").count()) === 1, await since(mark));
  await shot("plan");
  // 3. NOTHING GETS IN HIS WAY. The card goes while he types, and while he talks, and is back when he stops.
  const cardUp = () => button("Open in Messages").count();
  await box.fill("and I also need to"); await settle(500);
  check("the card leaves the screen while he types", (await cardUp()) === 0);
  await shot("typing");
  await box.fill(""); await settle(1400);
  check("and is back when he stops", (await cardUp()) === 1);
  model.heard = "add buy eggs to my list";
  const talk = await page.evaluate(() => typeof window.__talk);
  if (talk === "function") {
    await button("Speak").last().click();
    await seen(/Listening/, 8000);
    await page.evaluate(() => window.__talk(2.4)); await settle(1500);
    check("the card leaves the screen while he talks", (await cardUp()) === 0, await thread());
    check("and nothing else comes up over what he is saying", (await page.getByRole("dialog").count()) === 0 && (await button("Approve").count()) === 0);
    await shot("talking");
    await settle(1600);
    await button("Send").last().click();
    await seen(/Buy Eggs/); await settle();
    check("what he said is sent and saved, and the card was not answered by it", tasks().includes("Buy Eggs | -") && !/Not Now ·|Left It Alone/.test(await since(mark)), { t: tasks(), s: await since(mark) });
    await shot("talked");
  }
  // The card stands as one line now that he has moved on. He opens it, and says no in words.
  await page.getByRole("button", { name: /Text Marco Diaz/ }).last().click(); await settle(900);
  check("the card waits as one line and opens on his tap", (await cardUp()) === 1, await since(mark));
  await say("not now"); await settle();
  check("and 'not now' is its answer, in words", (await cardUp()) === 0 && tasks().every((t) => !/not now/i.test(t)), tasks());
  // 4. A thing with a day and no clock asks once, and his next words answer it.
  await say("dentist Friday"); await seen("What Time?"); await settle();
  await shot("choice");
  await say("9"); await seen(/Saved: Dentist/);
  check("one question, answered in one word", events().some((e) => /^Dentist \| 2027-01-01 09:00/.test(e)), events());
  // 5. LOOK BACK.
  mark = (await thread()).length;
  await say("Look back a few minutes and add the tasks I asked you to add"); await settle(1600);
  const back = await since(mark);
  check("it looks back and finds every one of them, and doubles none", /Milk/.test(back) && !SAYS_NO.test(back) && tasks().filter((t) => /^Milk/.test(t)).length === 1, back);
  await shot("look-back");
  mark = (await thread()).length;
  await say("what did I tell you about Ryan Lem"); await settle(1400);
  const told = await since(mark);
  check("an earlier line of his is found in his own words", /Ryan Lem/.test(told) && !SAYS_NO.test(told), told);
  await shot("told");
  // 6. A DELETE IS ALWAYS A CARD, and the next thing he says is not its answer.
  await say("delete the plumber task"); await seen("Delete This Task?"); await settle();
  await shot("delete");
  await say("what's on tomorrow"); await settle(1400);
  check("a card he has not answered is left as one line, and nothing is deleted", tasks().some((t) => /plumber/i.test(t)) && (await page.getByRole("button", { name: /Delete This Task/ }).count()) > 0, await since(mark));
  await shot("row");
  // 7. A JOB PAST THE APP GOES TO THE TEAM, AND THE ANSWER COMES BACK HERE.
  mark = (await thread()).length;
  await say("find me a hotel in Dallas for January 9"); await seen(/Handed to your team/, 12000); await settle(1200);
  const job = room.his.at(-1);
  check("it is handed over once, with his words and the conversation", room.his.length === 1 && /hotel in Dallas/i.test(job?.body ?? "") && /Ryan Lem/.test(job?.body ?? ""), room.his.map((m) => m.body.slice(0, 300)));
  check("and it says who has it only when somebody does", !/has it/.test(await since(mark)), await since(mark));
  await shot("handed");
  const look = async () => { await page.evaluate(() => window.dispatchEvent(new Event("online"))); await settle(1500); };
  room.ack(job.id); await look();
  check("picked up is said when it is picked up", /Alfred has it/.test(await since(mark)), await since(mark));
  room.reply("Question: How many nights?\n- One\n- Two"); await look();
  await seen(/How Many Nights\?/i); await settle();
  check("the one thing they need is two taps in the same conversation", (await button("One").count()) > 0 && (await button("Two").count()) > 0, await since(mark));
  await shot("agent-asks");
  await tap("Two");
  check("his answer goes back to them", room.his.length === 2 && /Two/.test(room.his.at(-1).body), room.his.map((m) => m.body.slice(0, 200)));
  room.reply("Done: The Beeman, 2 nights from January 9, $212 a night, free cancellation until January 7."); await look();
  await seen(/The Beeman/); await settle();
  check("and the answer lands here, and only then is it done", /The Beeman/.test(await since(mark)) && /Done by Alfred/.test(await since(mark)), await since(mark));
  await shot("agent-answers");
  // 8. A DEAD CONNECTION NEVER LOSES HIS WORDS.
  mark = (await thread()).length;
  await context.setOffline(true); await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await say("what would you cook for eleven hungry kids"); await seen(/Holding this/, 40000); await settle();
  check("a line said with no connection is held, and says so", /back online/i.test(await since(mark)), await since(mark));
  await shot("held");
  model.say = "Two big trays of baked ziti and a salad.";
  await context.setOffline(false); await look();
  check("and it goes by itself when the connection is back", await seen(/baked ziti/, 60000), await since(mark));
  await shot("went");
  // 9. AN AI OUT OF CREDIT IS NOT A DEAD END.
  mark = (await thread()).length; model.mode = "credit";
  const before = room.his.length;
  await say("what is a good warm-up for a cold gym"); await seen(/team/i, 40000); await settle(2500);
  check("out of credit, the job goes to his team by itself", room.his.length === before + 1 && !/Try Again/.test(await since(mark)), { r: room.his.length - before, s: await since(mark) });
  await shot("out-of-credit");
  model.mode = "ok"; model.say = "Noted.";
  check("nothing on the conversation runs off the side", (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  // 10. EVERY CARD STILL WAITING IS IN NEEDS YOU, ONCE.
  await page.getByRole("button", { name: /menu/i }).first().click(); await settle();
  if (!(await page.getByRole("button", { name: /^Needs You/ }).count())) { await page.getByRole("button", { name: /^My Day/ }).first().click(); await settle(); }
  await shot("menu");
  await page.getByRole("button", { name: /^Needs You/ }).first().click(); await settle(1500);
  const needs = (await page.locator("#root").innerText()).replace(/\s+/g, " ");
  check("the delete still waiting is one line there", (needs.match(/Delete This Task/g) ?? []).length === 1, needs);
  await shot("needs");
  check("nothing there runs off the side", (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  await page.getByRole("button", { name: /Delete This Task/ }).first().click(); await settle(1500);
  const there_ = (await button("Delete Task").count()) ? await button("Delete Task").last().boundingBox() : null, dock = await page.locator("#chat-dock-host").boundingBox();
  check("and a tap on it opens that card in the conversation, in sight", there_ && there_.y > 60 && there_.y + there_.height < dock.y, { there_, dock });
  await shot("needs-opens");
  // 11. THE SAME CONVERSATION ON HIS COMPUTER.
  const desk = await screenOf({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  await desk.page.waitForTimeout(1500);
  const there = (await desk.page.locator(".chat-thread").innerText()).replace(/\s+/g, " ");
  check("the same conversation, cards and answers on a second screen", /Lesson with Ryan Lem/.test(there) && /The Beeman/.test(there) && /Delete This Task/.test(there), there.slice(-900));
  await desk.page.screenshot({ path: `${OUT}/chat-${pass}-${width}-${String(++n).padStart(2, "0")}-computer.png` });
  await desk.page.getByRole("button", { name: /Delete This Task/ }).last().click().catch(() => {});
  await desk.page.waitForTimeout(900);
  if (await desk.page.getByRole("button", { name: "Not Now", exact: true }).count()) await desk.page.getByRole("button", { name: "Not Now", exact: true }).last().click();
  await desk.page.waitForTimeout(900);
  await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("online")); }); await settle(2500);
  const asked = [...rows.values()].filter((r) => r.entity_type === "chat_message" && /Delete This Task/.test(r.data.text ?? "")).map((r) => ({ text: r.data.text, state: r.data.provenance?.ask?.state }));
  check("answered on the computer, it is answered on the phone", (await button("Delete Task").count()) === 0 && tasks().some((t) => /plumber/i.test(t)), { asked, onThePhone: await button("Delete Task").count() });
  await shot("answered-there");
  check("no page error on either screen", !main.errors.length && !desk.errors.length, [...main.errors, ...desk.errors]);
} catch (e) { check("the walk ran to its end", false, String(e)); await shot("stopped"); console.log((await page.locator("#root").first().innerText()).slice(-1200)); }
fs.writeFileSync(`${OUT}/chat-${pass}-${width}.json`, JSON.stringify({ checks, events: events(), tasks: tasks(), room: room.messages.map((m) => `${m.from}: ${m.body.slice(0, 400)}`), asks: model.asks }, null, 1));
await browser.close(); srv.close();
const bad = checks.filter((c) => !c.ok).length;
console.log(`${checks.length - bad} of ${checks.length} checks, ${pass}, ${width} wide`);
process.exit(bad ? 1 : 0);
