import type { ProfileData } from "../profile/types";
import { DEFAULT_QUIET_FROM, DEFAULT_QUIET_TO, inQuietHours } from "../tasks/reminders";

// WHAT A LOCKED PHONE MAY SAY, AND WHEN IT MAY RING (fine:52 "Generic lock screen text"; fine:54 "Respect system + optional schedule";
// Dave, 22 December 2026: where a pick and the current app disagree, the pick wins). One rule for every alert this app schedules
// (shared/notifications.ts). The phone's own Focus and Do Not Disturb are never overridden.
//
// The choices live on the synced profile (notify). The schedulers run without it, so the last copy seen sits on the device and is read here.
// "trouble" (10/10 item 21): trouble from his assistants, the one server-sent ping he can let through quiet hours (push/quietRule.ts, 0096).
export const ALERT_KINDS = ["reminder", "event", "checkin", "mail", "rest", "connection", "trouble"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export interface AlertRules { details: boolean; quiet: { from: string; to: string } | null; allow: AlertKind[] }

/** What rings in quiet hours before he has marked anything: a reminder's own alert, which the reminder settings have always promised. */
export const DEFAULT_ALLOW: AlertKind[] = ["reminder"];

export function rulesOf(notify: ProfileData["notify"] | undefined): AlertRules {
  return {
    details: notify?.lockDetails === true,
    quiet: notify?.quietHours ? { from: notify.quietFrom ?? DEFAULT_QUIET_FROM, to: notify.quietTo ?? DEFAULT_QUIET_TO } : null,
    allow: ALERT_KINDS.filter((k) => (notify?.quietAllow ?? DEFAULT_ALLOW).includes(k)),
  };
}

const KEY = "jarvis.alertrules.v1";
export function rememberAlertRules(notify: ProfileData["notify"] | undefined): void {
  const rules = rulesOf(notify);
  try { localStorage.setItem(KEY, JSON.stringify(rules)); } catch { /* the defaults are the private ones */ }
  tellWorker(rules.details);
}

// THE WORKER READS THE SAME SWITCH (fine:52, 29 December 2026). A ping the server sends is drawn by the worker (public/sw.js), which
// cannot read this page's storage, so the one thing it needs, whether a locked screen may name things, is left where it can look. One
// word, never a name or a time. A phone with no such store keeps the private words.
export const WORKER_RULES = { cache: "haigen-rules-v1", key: "/__alert-rules" } as const;
function tellWorker(details: boolean): void {
  try {
    if (typeof caches === "undefined") return;
    void caches.open(WORKER_RULES.cache)
      .then((c) => c.put(WORKER_RULES.key, new Response(JSON.stringify({ details }), { headers: { "Content-Type": "application/json" } })))
      .catch(() => undefined);
  } catch { /* private words, as before */ }
}
export function alertRules(): AlertRules {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as AlertRules | null;
    if (raw && Array.isArray(raw.allow)) return { details: raw.details === true, quiet: raw.quiet ?? null, allow: raw.allow };
  } catch { /* unreadable: private, and nothing held */ }
  return rulesOf(undefined);
}

/** Words that say what kind of alert it is and nothing of his: no title, name, place, sender or address. */
const GENERIC: Record<AlertKind, { title?: string; body?: string }> = {
  reminder: { title: "Reminder", body: "Open HAiGEN to See It" },
  event: { title: "Event Reminder", body: "Open HAiGEN to See It" },
  mail: { title: "Email Digest" },
  rest: { body: "Your Next Set Is Ready" },
  // The check-ins and the connection notice already carry none of it.
  checkin: {}, connection: {}, trouble: {},
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Each alert as it may appear, and the ones that would land in quiet hours left out. `plain` is a body that is already safe to show. */
export function underRules<T extends { title: string; body: string; plain?: string; at?: Date; hour?: number; minute?: number }>(kind: AlertKind, alerts: T[], rules: AlertRules = alertRules()): T[] {
  const held = (a: T): boolean => {
    if (!rules.quiet || rules.allow.includes(kind)) return false;
    const h = a.at ? a.at.getHours() : a.hour, m = a.at ? a.at.getMinutes() : a.minute;
    return h !== undefined && inQuietHours(`${pad(h)}:${pad(m ?? 0)}`, rules.quiet.from, rules.quiet.to);
  };
  return alerts.filter((a) => !held(a)).map((a) => (rules.details ? a : { ...a, ...GENERIC[kind], ...(a.plain ? { body: a.plain } : {}) }));
}
