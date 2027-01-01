import { describe, it, expect } from "vitest";
import type { TaskItem } from "./TasksService";
import type { ReminderInfo } from "../notes/types";
import { pageSections, pageCounts, stripPick, whenWords, followUpWords, inQuietHours, runsOn, type PageTab } from "./reminders";

// THE REMINDERS PAGE (push E): four views, each its sections, and a search
// over everything open.
const item = (r: ReminderInfo, text: string, id: string, category = "c1", done = false): TaskItem =>
  ({ id, data: { text, category, done, reminder: r } } as TaskItem);
const TUE = "2026-09-15";
const area = (id: string) => (id === "c1" ? "Bridge" : "Health");
const items = [
  item({ time: "09:00", days: [1, 2, 3, 4, 5] }, "Bridge Planning", "now1"),
  item({ time: "14:00", repeat: { kind: "once" } }, "Call Alberto", "later1"),
  item({ time: "09:00", repeat: { kind: "once" }, startDate: "2026-09-18" }, "Review the Facility Decision", "up1"),
  item({ time: "08:00", scheduleKind: "unscheduled" }, "Collect Ideas", "un1"),
  item({ time: "08:00", scheduleKind: "unscheduled", contextTrigger: { kind: "onOpenArea", targetId: "c1", cooldownMinutes: 240, lastShownAt: null } }, "Bridge First", "ctx1"),
  item({ time: "07:00", paused: true }, "Stretch", "p1"),
  item({ time: "08:00", lastDone: TUE }, "Send Practice Details", "done1", "c2"),
  item({ time: "10:00", skippedDates: [TUE, "2026-08-01"] }, "Log Effort", "sk1", "c2"),
];

describe("pageSections", () => {
  it("Today is Missed, Now and Later Today", () => {
    const at = (now: string) => pageSections(items, "today", TUE, now).map((x) => [x.label, x.rows.map((r) => r.id)]);
    expect(at("09:00")).toEqual([["Now", ["now1"]], ["Later Today", ["later1"]]]);
    expect(at("09:30")).toEqual([["Missed", ["now1"]], ["Later Today", ["later1"]]]);
  });
  // 25 December 2026: one 1:00 PM reminder stood under Now here and under "1 Missed" on Full Day. The two pages ask the same question.
  it("a reminder is missed here exactly when Full Day counts it missed, and one he lets go is not", () => {
    const list = [...items, item({ time: "09:00", followUp: null }, "Let It Go", "let1")];
    for (const now of ["08:59", "09:00", "09:01", "15:00", "23:59"]) {
      const page = pageSections(list, "today", TUE, now).find((x) => x.label === "Missed")?.rows.map((r) => r.id) ?? [];
      expect(page, now).toEqual(stripPick(list, TUE, now).missed.map((v) => v.id));
    }
    expect(pageSections(list, "today", TUE, "09:30").find((x) => x.label === "Now")!.rows.map((r) => r.id)).toEqual(["let1"]);
  });
  it("Upcoming is Scheduled, Unscheduled and On an Action", () => {
    const s = pageSections(items, "upcoming", TUE, "09:30");
    expect(s.map((x) => [x.label, x.rows.map((r) => r.id)])).toEqual([["Scheduled", ["sk1", "up1"]], ["Unscheduled", ["un1"]], ["On an Action", ["ctx1"]]]);
  });
  it("Routines is what repeats or responds, then Paused", () => {
    const s = pageSections(items, "routines", TUE, "09:30");
    const rep = s.find((x) => x.label === "Repeating and Contextual")!.rows.map((r) => r.id);
    expect(rep).toContain("now1");
    expect(rep).toContain("ctx1");
    expect(rep).not.toContain("later1");
    expect(s.find((x) => x.label === "Paused")!.rows[0]!.state).toBe("paused");
  });
  it("Done is Completed Today and the week's Skipped, newest first", () => {
    const s = pageSections(items, "done", TUE, "09:30");
    expect(s.find((x) => x.label === "Completed Today")!.rows.map((r) => r.id)).toEqual(["done1"]);
    const sk = s.find((x) => x.label === "Skipped")!.rows;
    expect(sk).toHaveLength(1);
    expect(sk[0]!.skippedDate).toBe(TUE);
    expect(sk[0]!.state).toBe("skipped");
  });
  it("a search is one section over titles and areas, whatever the view", () => {
    expect(pageSections(items, "done", TUE, "09:30", "alberto", area)[0]!.rows.map((r) => r.id)).toEqual(["later1"]);
    expect(pageSections(items, "today", TUE, "09:30", "health", area)[0]!.rows.map((r) => r.id).sort()).toEqual(["done1", "sk1"]);
    expect(pageSections(items, "today", TUE, "09:30", "zzz", area)).toEqual([]);
  });
});

describe("the words", () => {
  it("say when in the reference's shape", () => {
    expect(whenWords({ time: "09:00" }, TUE, "09:00", TUE)).toBe("Today, 9:00 AM");
    expect(whenWords({ time: "15:30" }, "2026-09-16", "15:30", TUE)).toBe("Tomorrow, 3:30 PM");
    expect(whenWords({ time: "11:00" }, "2026-09-18", "11:00", TUE)).toBe("Sep 18, 11:00 AM");
    expect(whenWords({ time: "08:00", scheduleKind: "unscheduled" }, null, null, TUE)).toBe("Unscheduled");
    expect(whenWords({ time: "08:00", scheduleKind: "unscheduled", contextTrigger: { kind: "onOpenArea", targetId: "c1", cooldownMinutes: 60, lastShownAt: null } }, null, null, TUE, "Bridge")).toBe("When I Open Bridge");
    expect(whenWords({ time: "08:00", paused: true }, null, null, TUE)).toBe("Paused");
  });
  it("say the follow-up", () => {
    expect(followUpWords({ time: "09:00", onMiss: "let_go" })).toBe("None");
    expect(followUpWords({ time: "09:00" })).toBe("Once After 15 Minutes");
    expect(followUpWords({ time: "09:00", followUp: { delayMinutes: 60, maxCount: 1, stopAt: null } })).toBe("Once After 1 Hour");
    expect(followUpWords({ time: "09:00", followUp: { delayMinutes: 30, maxCount: 2, stopAt: null } })).toBe("2 Times After 30 Minutes");
  });
});

describe("quiet hours and extra days", () => {
  it("the window wraps midnight and is closed at its end", () => {
    expect(inQuietHours("22:00", "21:00", "08:00")).toBe(true);
    expect(inQuietHours("03:00", "21:00", "08:00")).toBe(true);
    expect(inQuietHours("08:00", "21:00", "08:00")).toBe(false);
    expect(inQuietHours("12:00", "21:00", "08:00")).toBe(false);
    expect(inQuietHours("13:00", "12:00", "14:00")).toBe(true);
    expect(inQuietHours("13:00", "13:00", "13:00")).toBe(false);
  });
  it("an occurrence moved onto a day the rule would not run runs there once", () => {
    const r: ReminderInfo = { time: "09:00", days: [1, 2, 3, 4, 5], skippedDates: ["2026-09-18"], extraDates: ["2026-09-19"] };
    expect(runsOn(r, "2026-09-18")).toBe(false);
    expect(runsOn(r, "2026-09-19")).toBe(true);
    expect(runsOn(r, "2026-09-20")).toBe(false);
  });
});

// NOTHING HE SET IS ON NO VIEW (Dave, 28 December 2026: "Everything should be EASY for users."). A one-time reminder whose day went by
// unticked ran on no day, so it stood under no head of the Reminders page; one ticked on an earlier day was under none either.
describe("a one-time reminder is always somewhere on the page", () => {
  const one = (r: ReminderInfo, text: string, id: string): TaskItem => ({ id, data: { text, category: "c1", done: false, reminder: r } } as TaskItem);
  const DAY = "2026-09-15", BEFORE = "2026-09-12";
  const items = [
    one({ time: "09:00", repeat: { kind: "once" }, startDate: BEFORE }, "Call the Vet", "old1"),
    one({ time: "10:00", repeat: { kind: "once" }, startDate: BEFORE, lastDone: "2026-09-13" }, "Pay the Plumber", "old2"),
    one({ time: "18:00" }, "Evening Meds", "daily1"),
    one({ time: "09:00", repeat: { kind: "once" }, startDate: "2026-09-20" }, "Renew the Passport", "next1"),
  ];
  const labels = (tab: PageTab) => Object.fromEntries(pageSections(items, tab, DAY, "12:00").map((s) => [s.label, s.rows.map((r) => r.id)]));

  it("missed on an earlier day, it is under Missed with the day it was for, and offers no Snooze", () => {
    expect(labels("today")).toEqual({ Missed: ["old1"], "Later Today": ["daily1"] });
    const row = pageSections(items, "today", DAY, "12:00")[0]!.rows[0]!;
    expect(row).toMatchObject({ date: BEFORE, time: "09:00", state: "open", goneBy: true });
  });
  it("ticked on an earlier day, it is under Completed Earlier with the day he ticked it", () => {
    expect(labels("done")).toEqual({ "Completed Earlier": ["old2"] });
    expect(pageSections(items, "done", DAY, "12:00")[0]!.rows[0]).toMatchObject({ date: "2026-09-13", state: "done" });
  });
  it("All Reminders shows every record once and search keeps the same completion state", () => {
    const all = pageSections(items, "all", DAY, "12:00").flatMap(s => s.rows);
    expect(all.map(r => r.id).sort()).toEqual(items.map(t => t.id).sort());
    const past = all.find(r => r.id === "old2");
    expect(past).toMatchObject({ state: "done", done: true, date: "2026-09-13" });
    expect(pageSections(items, "today", DAY, "12:00", "plumber")[0]?.rows).toEqual([past]);
    expect(all.find(r => r.id === "old1")).toMatchObject({ state: "open", goneBy: true });
    expect(pageSections([], "all", DAY, "12:00")).toEqual([]);
  });
  it("every reminder is on at least one view, and each view says how many it holds", () => {
    const seen = new Set((["today", "upcoming", "routines", "done"] as PageTab[]).flatMap((t) => pageSections(items, t, DAY, "12:00").flatMap((s) => s.rows.map((r) => r.id))));
    expect([...seen].sort()).toEqual(items.map((i) => i.id).sort());
    expect(pageCounts(items, DAY, "12:00")).toEqual({ today: 2, upcoming: 1, routines: 1, done: 1 });
  });
});
