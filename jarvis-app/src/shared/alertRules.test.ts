import { beforeEach, describe, expect, it, vi } from "vitest";

// fine:52 "Generic lock screen text" and fine:54 "Respect system + optional schedule" (Dave, 22 December 2026: where a pick and the
// current app disagree, the pick wins).
const shelf = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => { shelf.set(k, v); }, removeItem: (k: string) => { shelf.delete(k); } });
type Alert = { id: number; title: string; body: string; schedule?: { at?: Date; on?: { hour: number; minute: number } } };
const pending = new Map<number, Alert>();
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" }, registerPlugin: () => ({}) }));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: {
  checkPermissions: async () => ({ display: "granted" }),
  registerActionTypes: async () => {},
  cancel: async (o: { notifications: { id: number }[] }) => { for (const n of o.notifications) pending.delete(n.id); },
  schedule: async (o: { notifications: Alert[] }) => { for (const n of o.notifications) pending.set(n.id, n); },
  getPending: async () => ({ notifications: [...pending.values()] }),
} }));

import { rememberAlertRules, rulesOf, underRules } from "./alertRules";
import { applyAlertRules, ensureEventReminders, ensureTaskReminders, scheduleRestOver } from "./notifications";
import { addDays, todayISO } from "../schedule/calendar";

const base = { overdue: true, events: true, goals: true };
const day = addDays(todayISO(), 1);
const at = (h: number, m = 0) => { const d = new Date(`${day}T00:00:00`); d.setHours(h, m); return d; };
const said = () => [...pending.values()].map((n) => `${n.title} | ${n.body}`).join("\n");
beforeEach(() => { shelf.clear(); pending.clear(); });

describe("a locked screen (fine:52)", () => {
  it("says what kind of alert it is and none of his words until he opts in", async () => {
    const event = [{ id: "e1", date: day, start: "14:00", end: "16:00", title: "Dr. Alvarez", location: "Mercy Clinic", firstMove: "Bring the Scans", leaveMin: 25 }];
    const pills = [{ id: "t1", text: "Take Lisinopril", reminder: { time: "09:00", days: [0, 1, 2, 3, 4, 5, 6] } as never }];
    await ensureEventReminders(event);
    await ensureTaskReminders(pills, todayISO());
    await scheduleRestOver(at(12).getTime(), "Bench Press set 3");
    expect(said()).not.toMatch(/Alvarez|Mercy|Scans|Lisinopril|Bench/);
    // The time to go is not private, and it is the point of the alert.
    expect(said()).toContain("Event Reminder | Leave Now");
    expect(said()).toContain("Event Reminder | Fifteen Minutes");
    rememberAlertRules({ ...base, lockDetails: true });
    await ensureEventReminders(event);
    expect(said()).toContain("Dr. Alvarez | Leave Now for Mercy Clinic");
  });
});

describe("quiet hours (fine:54)", () => {
  const quiet = { ...base, quietHours: true, quietFrom: "22:00", quietTo: "07:00" };
  it("hold every kind but the ones he marks, and a reminder is marked until he says otherwise", () => {
    const night = [{ title: "A", body: "b", at: at(23) }, { title: "A", body: "b", at: at(12) }];
    expect(underRules("event", night, rulesOf(quiet))).toHaveLength(1);
    expect(underRules("reminder", night, rulesOf(quiet))).toHaveLength(2);
    expect(underRules("checkin", [{ title: "A", body: "b", hour: 6, minute: 30 }], rulesOf(quiet))).toHaveLength(0);
    expect(underRules("event", night, rulesOf({ ...quiet, quietAllow: ["event"] }))).toHaveLength(2);
    expect(underRules("reminder", night, rulesOf({ ...quiet, quietAllow: ["event"] }))).toHaveLength(1);
    expect(underRules("event", night, rulesOf(base))).toHaveLength(2);
  });
  it("reach what is already waiting on the phone", async () => {
    pending.set(9100, { id: 9100, title: "Dr. Alvarez", body: "In an Hour", schedule: { at: at(23) } });
    pending.set(9101, { id: 9101, title: "Dr. Alvarez", body: "In an Hour", schedule: { at: at(12) } });
    rememberAlertRules(quiet);
    await applyAlertRules();
    expect([...pending.keys()]).toEqual([9101]);
    expect(pending.get(9101)!.title).toBe("Event Reminder");
  });
});

// THE WORKER READS THE SAME SWITCH (29 December 2026): a ping the server sends is drawn by public/sw.js, which cannot read the page's
// storage. The one word it needs is left where it looks, under the names the worker itself uses.
describe("the lock screen switch reaches the worker", () => {
  it("leaves one word, and no name or time, where the worker looks", async () => {
    const put = new Map<string, string>();
    vi.stubGlobal("caches", { open: async (name: string) => ({ put: async (key: string, res: Response) => { put.set(name + " " + key, await res.text()); } }) });
    const { rememberAlertRules, WORKER_RULES } = await import("./alertRules");
    rememberAlertRules({ overdue: true, events: true, goals: true, lockDetails: true, quietHours: true, quietFrom: "21:00", quietTo: "07:00" });
    await new Promise((r) => setTimeout(r, 0));
    expect(put.get(`${WORKER_RULES.cache} ${WORKER_RULES.key}`)).toBe('{"details":true}');
    rememberAlertRules(undefined);
    await new Promise((r) => setTimeout(r, 0));
    expect(put.get(`${WORKER_RULES.cache} ${WORKER_RULES.key}`)).toBe('{"details":false}');
    vi.unstubAllGlobals();
    vi.stubGlobal("localStorage", { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => { shelf.set(k, v); }, removeItem: (k: string) => { shelf.delete(k); } });
  });

  it("the page and the worker call the store by the same names", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { WORKER_RULES } = await import("./alertRules");
    const sw = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
    expect(sw).toContain(`"${WORKER_RULES.cache}"`);
    expect(sw).toContain(`"${WORKER_RULES.key}"`);
    expect(sw).toMatch(/KEEP = \[[^\]]*RULES_CACHE/);
  });
});
