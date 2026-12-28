// EVERYTHING SHOULD BE EASY (Dave, 28 December 2026: "I told you. Everything should be EASY for users."). The real app at phone width,
// signed in to a stand-in account, twice: an account with nothing in it but one goal with nothing filed under it (his "Get a New Job"
// case), and a full one. It checks that All Tasks is one tap from the menu with nothing unfolded, that the page's six groups stand in his
// order with counts that match the rows drawn, that a first task and a first waiting item can be added from the empty page, and that a
// goal with nothing under it can be marked achieved, taken back by Undo, marked again, and reopened from its own page.
// Chromium, not his iPhone; the database is a stand-in and nothing real is reached.
//   node easy.mjs [light|dark] [width]      (build: $SPEECH_LAB/dist-new; pictures in $SPEECH_LAB/walk; it fails with a count when a check does)
import fs from "node:fs";
import crypto from "node:crypto";
import { itemTable } from "./itemTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const results = {}, checks = [];
const check = (pass, name, ok, saw) => { checks.push({ pass, name, ok: !!ok, ...(ok ? {} : { saw }) }); };
for (const pass of ["empty", "full"]) {
  const port = 4600 + Math.floor(Math.random() * 90);
  const srv = await serve(`${S}/dist-new`, port);
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
  put("profile", { name: "Stand In", onboarded: true });
  put("goal", { title: "Get a New Job", state: "on_track" });
  if (pass === "full") {
    put("task", { text: "Renew the lease", done: false, due: iso(-3) });
    put("task", { text: "Call the bank", done: false, due: iso(-1) });
    put("task", { text: "Send the invoice", done: false, due: iso(0) });
    put("task", { text: "Book the flight", done: false, due: iso(9) });
    put("task", { text: "Plan the offsite", done: false, due: iso(30) });
    put("task", { text: "Sort the garage", done: false });
    put("task", { text: "Order the sign", done: false, blockedBy: { what: "the proof from the printer", since: iso(-2) } });
    put("task", { text: "File the taxes", done: true, completedAt: at() });
    put("task", { text: "Buy the tickets", done: true, completedAt: at() });
    put("waiting", { title: "The Signed Form", waitingFor: "The Signed Form", counterpartyDisplay: "Sam", status: "open", startedAt: at() });
  }
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { const b = page.getByRole("button", { name: /skip for now/i }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(1000); }
  const shot = (n) => page.screenshot({ path: `${OUT}/easy-${scheme}-${width}-${pass}-${n}.png` });
  const res = (results[pass] = {});
  const menu = async () => { await page.locator('.shell-bar [aria-label^="Menu"]').click(); const side = page.getByRole("dialog"); await side.waitFor(); return side; };
  const heads = () => page.locator(".screen .sh2").evaluateAll((all) => all.map((h) => {
    const name = h.querySelector(".t")?.textContent ?? "", n = h.querySelector(".n")?.textContent ?? "";
    let rows = 0, el = h.nextElementSibling;
    while (el && !el.classList.contains("sh2")) { rows += el.querySelectorAll(".task-row, .core-line").length; el = el.nextElementSibling; }
    return { name, n, rows };
  }));
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  try {
    // ONE TAP: the menu, then the line, with nothing unfolded.
    let side = await menu();
    const line = side.locator("button", { hasText: /^All Tasks/ }).first();
    check(pass, "All Tasks is in the menu with nothing unfolded", await line.isVisible().catch(() => false));
    await shot("1-menu");
    await line.click();
    await page.getByRole("heading", { level: 1, name: "All Tasks" }).waitFor({ timeout: 15000 });
    await page.waitForTimeout(900);
    check(pass, "nothing runs off the side of All Tasks", (await wide()) <= 0, await wide());
    await shot("2-all-tasks");
    if (pass === "empty") {
      check(pass, "an empty account is told so, with Add a Task", (await page.getByText("No Tasks Yet").count()) === 1 && (await page.getByRole("button", { name: "Add a Task" }).count()) === 1);
      await page.getByRole("button", { name: "Add a Task" }).click();
      await page.getByLabel("Task", { exact: true }).fill("buy stamps");
      await page.getByRole("button", { name: "Save" }).first().click();
      await page.getByText("Buy Stamps").first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(600);
      res.afterFirstTask = await heads();
      check(pass, "the first task lands under No Date, counted 1", res.afterFirstTask.some((h) => h.name === "No Date" && h.n === "1" && h.rows === 1), res.afterFirstTask);
      check(pass, "Waiting is drawn with its Add, at 0", res.afterFirstTask.some((h) => h.name === "Waiting" && h.n === "0"), res.afterFirstTask);
      await page.getByRole("button", { name: "Add Something You’re Waiting On" }).first().click();
      await page.getByLabel("What You Are Waiting On").fill("the signed form");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await page.getByText("The Signed Form").first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(600);
      res.afterWaiting = await heads();
      check(pass, "the first waiting item is listed under Waiting, counted 1", res.afterWaiting.some((h) => h.name === "Waiting" && h.n === "1" && h.rows === 1), res.afterWaiting);
      // Tick it: it moves to Done, with its Undo.
      await page.locator(".task-row", { hasText: "Buy Stamps" }).getByRole("checkbox").first().click();
      await page.getByText("Task Completed").first().waitFor({ timeout: 8000 });
      await page.locator(".screen .sh2 .t", { hasText: /^Done$/ }).first().waitFor({ timeout: 8000 }).catch(() => {});
      res.tickHasUndo = (await page.getByRole("button", { name: "Undo" }).count()) > 0;
      res.afterTick = await heads();
      check(pass, "a ticked task is under Done on the same page, with Undo", res.tickHasUndo && res.afterTick.some((h) => h.name === "Done" && h.n === "1" && h.rows === 1), res.afterTick);
      await shot("3-added-and-done");
    } else {
      res.heads = await heads();
      const names = res.heads.map((h) => h.name);
      check(pass, "the groups stand in his order", JSON.stringify(names) === JSON.stringify(["Overdue", "Today", "Later", "No Date", "Waiting", "Done"]), names);
      check(pass, "every count is the number of rows drawn", res.heads.every((h) => Number(h.n) === h.rows), res.heads);
      const want = { Overdue: 2, Today: 1, Later: 2, "No Date": 1, Waiting: 2, Done: 2 };
      check(pass, "the counts are the records", res.heads.every((h) => want[h.name] === Number(h.n)), res.heads);
      res.lead = await page.locator(".screen .hero-lead, .screen .core-lead, .screen .ph-lead").first().innerText().catch(() => null);
      await page.locator(".screen").first().evaluate((el) => el.scrollTo(0, el.scrollHeight));
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(400);
      await shot("3-all-tasks-foot");
      // Waiting On, from the menu, lands on the same page.
      side = await menu();
      await side.locator("button", { hasText: /^Waiting On/ }).first().click();
      await page.getByRole("heading", { level: 1, name: "All Tasks" }).waitFor({ timeout: 15000 });
      check(pass, "Waiting On in the menu opens the same list", true);
    }
    // THE FOOT: where a task that is not here can be. Each door opens its page and Back comes back to the list.
    if (!(await page.getByRole("heading", { level: 1, name: "All Tasks" }).count())) { side = await menu(); await side.locator("button", { hasText: /^All Tasks/ }).first().click(); }
    for (const [door, lands] of [["Trash", /Trash/], ["Reminders", /Reminders/]]) {
      await page.getByRole("heading", { level: 1, name: "All Tasks" }).waitFor({ timeout: 15000 });
      const d = page.locator(".screen .core-door", { hasText: new RegExp("^" + door + "$") });
      await d.scrollIntoViewIfNeeded();
      if (door === "Trash") await shot("3b-foot-doors");
      await d.click();
      await page.waitForTimeout(1200);
      const head = (await page.locator(".screen h1, .screen .pagehead-title, .screen .core-namebar, .screen .hero-title").allInnerTexts()).join(" | ");
      check(pass, `${door} at the foot of All Tasks opens its page`, lands.test(head), head);
      const back = page.locator(".shell-back button:visible").first();
      res[door + "Back"] = await back.innerText().catch(() => null);
      await back.click();
      await page.waitForTimeout(900);
      check(pass, `Back from ${door} returns to All Tasks`, (await page.getByRole("heading", { level: 1, name: "All Tasks" }).count()) === 1, (await page.locator("#root").innerText()).slice(0, 200));
    }
    // THE GOAL WITH NOTHING UNDER IT.
    side = await menu();
    await side.locator("button", { hasText: /^Goals/ }).first().click();
    await page.getByText("Get a New Job").first().waitFor({ timeout: 15000 });
    await page.getByText("Get a New Job").first().click();
    await page.getByRole("button", { name: "Mark Achieved" }).waitFor({ timeout: 10000 });
    const btns = await page.locator(".conn-action button").allInnerTexts();
    res.goalButtons = btns;
    check(pass, "an empty goal offers Add a Project, then Mark Achieved", btns.indexOf("Add a Project") >= 0 && btns.indexOf("Mark Achieved") > btns.indexOf("Add a Project"), btns);
    const box = await page.getByRole("button", { name: "Mark Achieved" }).boundingBox();
    check(pass, "Mark Achieved is a full tap", box && box.height >= 44 && box.width >= 200, box);
    await page.getByRole("button", { name: "Mark Achieved" }).scrollIntoViewIfNeeded();
    await shot("4-empty-goal");
    const goalNow = () => [...rows.values()].find((r) => r.entity_type === "goal")?.data;
    const toast = page.locator(".toast-msg", { hasText: "Goal Achieved" });
    await page.getByRole("button", { name: "Mark Achieved" }).click();
    await toast.first().waitFor({ timeout: 10000 });
    check(pass, "the goal is written as achieved, with its day", goalNow()?.state === "achieved" && !!goalNow()?.achievedOn, goalNow());
    await shot("5-achieved");
    res.afterAchieve = (await page.locator("#root").innerText()).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 14);
    await page.locator(".toast", { hasText: "Goal Achieved" }).getByRole("button", { name: "Undo" }).click();
    await page.waitForTimeout(1500);
    check(pass, "Undo puts the goal back among the live ones", goalNow()?.state !== "achieved", goalNow());
    // Again, for good this time, then the way back from its own page.
    if (!(await page.getByRole("button", { name: "Mark Achieved" }).count())) await page.getByText("Get a New Job").first().click();
    await page.getByRole("button", { name: "Mark Achieved" }).click();
    await toast.first().waitFor({ timeout: 10000 });
    // The finish plays its payoff; Done on it goes back to the goals.
    await page.getByRole("button", { name: "Done", exact: true }).first().click();
    await page.waitForTimeout(800);
    if (!(await page.getByRole("button", { name: "Reopen This Goal" }).count())) {
      const door = page.getByText(/1 Done Goal/).first();
      await door.waitFor({ timeout: 8000 });
      await door.click();
      await page.getByText("Get a New Job").first().click();
    }
    await page.getByRole("button", { name: "Reopen This Goal" }).waitFor({ timeout: 10000 });
    check(pass, "an achieved goal's page offers Reopen This Goal", true);
    await shot("6-achieved-page");
  } catch (e) { await shot("fail"); res.failed = String(e).slice(0, 400); res.text = (await page.locator("#root").innerText().catch(() => "")).slice(0, 1500); check(pass, "the walk finished", false, res.failed); }
  res.pageErrors = errors;
  check(pass, "no page error", errors.length === 0, errors);
  await browser.close(); srv.close();
}
const failed = checks.filter((c) => !c.ok);
fs.writeFileSync(`${OUT}/easy-${scheme}-${width}.json`, JSON.stringify({ checks, results }, null, 1));
console.log(JSON.stringify({ scheme, width, passed: checks.length - failed.length, of: checks.length, failed, results }, null, 1));
process.exit(failed.length ? 1 : 0);
