// Harvests the real content of every page of the DEMO build, as a sequence of headings and rows, for the visual catalog.
import { open } from "./cat.mjs";
import fs from "node:fs";
const { b, p, go, home, click } = await open(1);
const seq = () => p.evaluate(() => {
  const root = document.querySelector(".app-scroll") || document.body;
  const out = [];
  const isRow = (e) => e.matches(".core-line, .task-row, .mrow, .sched-row, .swipe-row, .row, .set-row, .note-row");
  const isHead = (e) => e.matches("h1, h2, .sh2 .t, .pagehead-title, .core-micro, .core-lead");
  const walk = (el) => {
    if (el.nodeType !== 1) return;
    const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return;
    if (el.closest(".voice-dock")) return;
    if (isHead(el)) { out.push({ h: el.innerText.trim(), k: el.className || el.tagName }); return; }
    if (isRow(el)) {
      out.push({ r: el.innerText.split("\n").map((s) => s.trim()).filter(Boolean), c: el.className, edge: el.querySelector(".hg-edge")?.outerHTML || "", done: el.classList.contains("completed") });
      return;
    }
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
});
const H = {};
const t = async (name, fn) => { try { await fn(); await p.waitForTimeout(1300); H[name] = await seq(); console.log("ok", name, H[name].length); } catch (e) { console.log("fail", name, e.message.slice(0, 90)); } };
const life = async (i) => { await go("Life"); await p.locator(".core-secthead").nth(i).getByText("Open").click({ timeout: 5000 }); };
await t("home", async () => { await home(); });
await t("life", () => go("Life"));
await t("areaHealth", () => life(0));
await t("areaWork", () => life(1));
await t("areaFamily", () => life(2));
await t("train", async () => { await life(0); });
await t("schedule", () => go("Schedule"));
await t("planner", async () => { await go("Schedule"); await click("Open the Planner"); });
await t("month", async () => { await go("Schedule"); await click("See the Month"); });
await t("email", () => go("Email"));
await t("emailWaiting", async () => { await go("Email"); await p.getByRole("button", { name: /Waiting On/ }).first().click(); });
await t("emailRest", async () => { await go("Email"); await p.getByText("The Rest", { exact: true }).first().click(); });
await t("money", () => go("Money"));
for (const tab of ["Activity", "Budgets", "Subscriptions"]) await t("tracker" + tab, async () => { await go("Money"); await click("Tracker"); await p.getByText(tab, { exact: true }).first().click(); });
await t("brain", () => go("Brain"));
for (const s of ["What HAiGEN Knows", "Notes", "Insights", "Contacts", "Decisions", "Life Philosophy", "How You Write", "Values", "Your Routine"]) await t("brain:" + s, async () => { await go("Brain"); await p.getByText(s, { exact: true }).first().click({ timeout: 5000 }); });
await t("settings", () => go("Settings"));
for (const s of ["Account", "Notifications", "Appearance", "Feedback Style", "Training", "Connections", "AI Control", "What HAiGEN Learned", "System"]) await t("settings:" + s, async () => { await go("Settings"); await p.getByText(s, { exact: true }).first().click({ timeout: 5000 }); });
await t("hub", async () => { await home(); await p.getByRole("button", { name: "Menu" }).first().click(); await p.waitForTimeout(500); await p.getByText("AI Hub", { exact: true }).last().click(); });
await t("task", async () => { await home(); await p.getByText("Create Calder Invoice").first().click({ timeout: 5000 }); });
fs.writeFileSync("vc-harvest.json", JSON.stringify(H, null, 1));
await b.close();
