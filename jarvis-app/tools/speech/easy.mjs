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
import { settingTable } from "./settingTable.mjs";
import { chromium, serve, standInBackend, VIEW, CHROME, USER, LAB as S } from "./lib.mjs";
const scheme = process.argv[2] === "dark" ? "dark" : "light", width = Number(process.argv[3]) || 430;
const OUT = `${S}/walk`;
fs.mkdirSync(OUT, { recursive: true });
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const results = {}, checks = [];
const check = (pass, name, ok, saw) => { checks.push({ pass, name, ok: !!ok, ...(ok ? {} : { saw }) }); };
for (const pass of ["empty", "full"]) {
  const srv = await serve(`${S}/dist-new`, 0);
  const { port } = srv.address();
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ ...VIEW, viewport: { width, height: 932 }, colorScheme: scheme });
  await standInBackend(context);
  const rows = await itemTable(context, USER);
  // The Trash keeps its copies with his settings: a stand-in that keeps them, so what is deleted is really in the Trash.
  await settingTable(context);
  const at = () => new Date().toISOString();
  const put = (entity_type, data) => { const id = crypto.randomUUID(); rows.set(id, { id, owner_id: USER.id, entity_type, data, updated_at: at(), created_at: at() }); return id; };
  put("profile", { name: "Stand In", onboarded: true });
  put("goal", { title: "Get a New Job", state: "on_track" });
  if (pass === "full") {
    put("task", { text: "Check Permits", done: false, due: iso(-2), reminder: { time: "09:00", startDate: iso(-2), repeat: { kind: "once" }, lastDone: iso(-1), scheduleKind: "timed" } });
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
    // A note deleted yesterday: it is in the one Trash with everything else (E6).
    put("note", { title: "Old Packing List", category: "", blocks: [{ id: "b1", type: "text", text: "socks" }], deletedAt: Date.now() - 86_400_000 });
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
    let side;
    if (pass === "empty") {
      // AN EMPTY FULL DAY GIVES THE ONE NEXT STEP (E9): its last line adds a task, and nothing is said about swiping with nothing to swipe.
      side = await menu();
      await side.locator("button", { hasText: /^Full Day/ }).first().click();
      const addLine = page.locator(".screen .core-door", { hasText: /^Add a Task$/ });
      await addLine.first().waitFor({ timeout: 15000 });
      check(pass, "an empty Full Day ends in Add a Task", (await addLine.count()) === 1);
      check(pass, "no swipe tip with nothing to swipe", (await page.getByText("Swipe a Task for Quick Actions").count()) === 0);
      check(pass, "nothing runs off the side of an empty Full Day", (await wide()) <= 0, await wide());
      await addLine.first().scrollIntoViewIfNeeded();
      await shot("0-full-day-empty");
    }
    // These links must still work when there is no section to open, and with a section folded.
    for (const name of ["Reminders", "Schedule", "All Tasks"]) {
      const nav = page.getByRole("navigation", { name: "Full Day" });
      if (!(await nav.isVisible())) {
        side = await menu();
        await side.locator("button", { hasText: /^Full Day/ }).first().click();
      }
      await nav.waitFor({ timeout: 15000 });
      const head = page.locator('.screen .sh2[data-fold="open"] .t').first();
      if (await head.isVisible()) await head.click();
      const link = nav.getByRole("button", { name, exact: true });
      await link.click({ timeout: 8000 });
      const destination = page.getByRole("heading", { level: 1, name, exact: true });
      await destination.waitFor({ timeout: 10000 });
      check(pass, `Full Day opens ${name} in one tap`, await destination.isVisible());
      if (name === "Reminders") {
        const undo = page.locator(".toast").getByRole("button", { name: "Undo", exact: true });
        const reminder = title => [...rows.values()].find(r => r.data.text === title)?.data.reminder;
        await page.locator(".rem-page .core-door", { hasText: /^All Reminders$/ }).click({ timeout: 8000 });
        const add = page.getByRole("button", { name: "New Reminder", exact: true });
        check(pass, "All Reminders is one tap away and keeps Add in reach", await add.isVisible() && (await wide()) <= 0);
        if (pass === "full") {
          await page.locator(".rem-page").getByText("Check Permits", { exact: true }).first().click({ timeout: 8000 });
          const reopen = page.getByRole("button", { name: "Reopen Occurrence" });
          await reopen.click({ timeout: 8000 });
          await page.locator(".toast-msg", { hasText: "Occurrence Reopened" }).waitFor({ timeout: 8000 });
          check(pass, "a completed one-time reminder can be reopened", !reminder("Check Permits")?.lastDone);
          await undo.click();
          await page.waitForTimeout(500);
          check(pass, "Undo keeps the original completion day", reminder("Check Permits")?.lastDone === iso(-1));
        }
        await add.click();
        await page.getByLabel("Reminder", { exact: true }).fill("Check Parking");
        await page.getByText("Tomorrow Morning", { exact: true }).first().click({ timeout: 6000 });
        await page.getByRole("button", { name: "Save", exact: true }).click({ timeout: 8000 });
        await undo.waitFor({ timeout: 8000 });
        check(pass, "adding a timed reminder saves tomorrow's date", reminder("Check Parking")?.startDate === iso(1), reminder("Check Parking"));
        await undo.click();
        // The list changes before the separate Trash count returns. Follow the visible
        // count into the Trash and verify the actual reminder, even on a slow read.
        const recent = page.locator(".screen .core-door", { hasText: /^1 Recently Deleted$/ });
        await recent.waitFor({ timeout: 8000 });
        check(pass, "Undo removes only that new reminder", !reminder("Check Parking") && (pass === "empty" || !!reminder("Check Permits")));
        await recent.click({ timeout: 8000 });
        const removed = page.locator(".screen .row").getByText("Check Parking", { exact: true });
        await removed.waitFor({ timeout: 8000 });
        check(pass, "a removed reminder can still be found from Reminders", await removed.isVisible());
        await page.locator(".shell-back button:visible").first().click({ timeout: 8000 });
        await destination.waitFor({ timeout: 8000 });
      }
    }
    // ONE TAP: the menu, then the line, with nothing unfolded.
    side = await menu();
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
      // NO EMPTY "WAITING · 0 · ADD" (the walk of 28 December 2026): with nothing owed the head is not drawn, and the way to add one is a line at the foot.
      check(pass, "no Waiting head while nothing is owed", !res.afterFirstTask.some((h) => h.name === "Waiting"), res.afterFirstTask);
      const track = page.locator(".screen .core-door", { hasText: /^Track Something You’re Waiting On$/ });
      check(pass, "the foot offers Track Something You’re Waiting On", (await track.count()) === 1);
      await track.first().scrollIntoViewIfNeeded();
      await track.first().click();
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
      // ONE SHEET, THE SAME ACTIONS (E2): the day can be changed and the record deleted from it, and it closes on Close.
      await page.locator(".task-row", { hasText: "Send the Invoice" }).locator(".task-title").first().click();
      const sheet = page.locator(".sheet-scrim").last();
      await sheet.getByText("Change the Day").waitFor({ timeout: 10000 });
      res.sheet = { day: await sheet.getByText("Change the Day").count(), del: await sheet.getByText("Delete Task").count(), close: await sheet.getByRole("button", { name: "Close", exact: true }).count(), ask: await sheet.getByText("Ask HAiGEN About This").count() };
      check(pass, "a task's sheet has Change the Day, Delete Task, Ask HAiGEN About This and Close", res.sheet.day === 1 && res.sheet.del === 1 && res.sheet.close >= 1 && res.sheet.ask === 1, res.sheet);
      const order = await sheet.locator(".core-line .core-line-title, .core-line").allInnerTexts();
      res.sheetOrder = order.map((x) => x.split("\n")[0].trim()).filter((x, i, l) => x && l.indexOf(x) === i);
      const at = (w) => res.sheetOrder.indexOf(w);
      check(pass, "in one order: Mark Done, Change the Day, the rest, Delete Task, Ask HAiGEN About This", at("Mark Done") >= 0 && at("Mark Done") < at("Change the Day") && at("Change the Day") < at("Delete Task") && at("Delete Task") < at("Ask HAiGEN About This"), res.sheetOrder);
      await page.waitForTimeout(500);
      await shot("2b-sheet");
      await sheet.getByText("Change the Day").click();
      await sheet.getByRole("button", { name: "Tomorrow" }).first().click();
      await page.locator(".toast-msg", { hasText: /^Moved to / }).first().waitFor({ timeout: 8000 });
      const movedTo = () => [...rows.values()].find((r) => r.data?.text === "Send the invoice")?.data?.due;
      check(pass, "Change the Day moves it, with Undo", movedTo() === iso(1) && (await page.locator(".toast").getByRole("button", { name: "Undo" }).count()) > 0, movedTo());
      await page.locator(".toast").getByRole("button", { name: "Undo" }).first().click();
      await page.waitForTimeout(1200);
      check(pass, "Undo puts its day back", movedTo() === iso(0), movedTo());
      if (await page.locator(".sheet-scrim").count()) await page.locator(".sheet-scrim").last().getByRole("button", { name: "Close", exact: true }).first().click().catch(() => {});
      await page.waitForTimeout(500);
      // SELECT (E18): a visible word, several done in one go, one Undo.
      await page.getByRole("button", { name: "Select", exact: true }).first().click();
      await page.locator(".task-row", { hasText: "Renew the Lease" }).first().click();
      await page.locator(".task-row", { hasText: "Call the Bank" }).first().click();
      await shot("2c-select");
      const doneOf = (t) => [...rows.values()].find((r) => r.data?.text === t)?.data?.done === true;
      await page.locator(".select-bar").getByRole("button", { name: "Mark Done" }).click();
      await page.waitForTimeout(1500);
      check(pass, "Select marks two done in one go", doneOf("Renew the lease") && doneOf("Call the bank"));
      const undos = await page.locator(".toast").getByRole("button", { name: "Undo" }).count();
      check(pass, "with one Undo for both", undos === 1, undos);
      await page.locator(".toast").getByRole("button", { name: "Undo" }).first().click();
      await page.waitForTimeout(1500);
      check(pass, "and that Undo reopens both", !doneOf("Renew the lease") && !doneOf("Call the bank"));
      if (await page.locator(".select-bar").count()) await page.getByRole("button", { name: "Done", exact: true }).first().click().catch(() => {});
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
    // RECENTLY DELETED (E1, E6): nothing is deleted yet, so the line is not drawn; a task deleted from its sheet puts it there with its count.
    await page.getByRole("heading", { level: 1, name: "All Tasks" }).waitFor({ timeout: 15000 });
    await page.waitForTimeout(600);
    const gone = pass === "full" ? "Sort the Garage" : "Buy Stamps";
    check(pass, "no Recently Deleted line with no task deleted", (await page.locator(".screen .core-door", { hasText: /Recently Deleted$/ }).count()) === 0);
    await page.locator(".task-row", { hasText: gone }).locator(".task-title").first().click();
    await page.locator(".sheet-scrim").last().getByText("Delete Task").click();
    await page.locator(".toast-msg", { hasText: /Deleted/ }).first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(900);
    for (const [door, lands] of [["1 Recently Deleted", /Trash/], ["Reminders", /Reminders/]]) {
      await page.getByRole("heading", { level: 1, name: "All Tasks" }).waitFor({ timeout: 15000 });
      const d = page.locator(".screen .core-door", { hasText: new RegExp("^" + door + "$") });
      await d.waitFor({ timeout: 10000 });
      await d.scrollIntoViewIfNeeded();
      if (door !== "Reminders") await shot("3b-foot-doors");
      await d.click();
      await page.waitForTimeout(1200);
      const head = (await page.locator(".screen h1, .screen .pagehead-title, .screen .core-namebar, .screen .hero-title").allInnerTexts()).join(" | ");
      check(pass, `${door} at the foot of All Tasks opens its page`, lands.test(head), head);
      if (door !== "Reminders") {
        // The Trash, on tasks: the one he deleted, and nothing of another kind until he asks for everything.
        const listed = () => page.locator(".screen .row .conn-name, .screen .row .row-label, .screen .row").allInnerTexts();
        res.trashOnTasks = (await page.locator(".screen").first().innerText()).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 12);
        check(pass, "it opens on Deleted Tasks, holding the task", res.trashOnTasks.some((x) => /^Deleted Tasks/.test(x)) && res.trashOnTasks.some((x) => x.includes(gone)), res.trashOnTasks);
        await shot("3c-trash-on-tasks");
        if (pass === "full") {
          check(pass, "another kind is not mixed in", !res.trashOnTasks.some((x) => x.includes("Old Packing List")), res.trashOnTasks);
          await page.getByRole("button", { name: "Show Everything in the Trash" }).click();
          await page.waitForTimeout(700);
          const all = (await listed()).join(" | ");
          check(pass, "the whole Trash holds the deleted note too", all.includes("Old Packing List") && all.includes(gone), all.slice(0, 300));
          await shot("3d-trash-all");
        }
        // Restore, by tap: the task is back in the list.
        await page.locator(".screen .row", { hasText: gone }).first().click();
        await page.getByRole("button", { name: /^Restore/ }).first().click();
        await page.waitForTimeout(1200);
        check(pass, "Restore brings the task back", [...rows.values()].some((r) => r.entity_type === "task" && String(r.data?.text).toLowerCase() === gone.toLowerCase()), null);
      }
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
    // The finish plays its payoff; Done on it leaves him ON THE GOAL'S PAGE (the walk of 28 December 2026), which now offers the way back.
    await page.getByRole("button", { name: "Done", exact: true }).first().click();
    await page.waitForTimeout(900);
    const stayed = (await page.getByRole("button", { name: "Reopen This Goal" }).count()) === 1;
    check(pass, "after Mark Achieved he is still on the goal's page, with Reopen This Goal", stayed, (await page.locator("#root").innerText()).slice(0, 200));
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
