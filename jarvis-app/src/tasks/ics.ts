import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import type { ReminderInfo } from "../notes/types";
import { nextOccurrence, repeatRuleOf, scheduleKindOf } from "./reminders";

// CALENDAR HANDOFF (Dave 2026-08-19: "whatever you can within the iOS").
//
// A web app cannot fire its own alarm. The API that would have allowed it
// (Notification Triggers) was abandoned and ships in no browser, and iOS web
// push needs a Home Screen install plus a server awake at 8am. So instead of
// pretending, JARVIS hands the job to the one scheduler already on the phone:
// iOS Calendar. We emit a standard iCalendar file with a repeat rule and an
// alarm, and iOS fires it every day, forever, offline, with JARVIS closed.
//
// Deliberate choices:
// - FLOATING LOCAL TIME. DTSTART carries no Z and no TZID, which in RFC 5545
//   means "whatever local time it is where the device is". 8am meds should
//   fire at 8am in a new timezone, not at 5am because the reminder was made
//   in New York. This is the one case where floating time is correct.
// - A STABLE UID per reminder, so re-adding an edited reminder updates the
//   existing entry rather than stacking a duplicate.
// - The alarm fires AT the time, not before: a reminder has no "prepare"
//   phase the way a meeting does.

const PAD = (n: number): string => String(n).padStart(2, "0");

// RFC 5545 wants CRLF and lines folded at 75 octets, continuation lines
// starting with a single space. Calendar apps are forgiving; iOS is less so
// with long lines, and a med name can be long.
export function fold(line: string): string {
  if (line.length <= 75) return line;
  const out: string[] = [line.slice(0, 75)];
  let rest = line.slice(75);
  while (rest.length > 74) {
    out.push(" " + rest.slice(0, 74));
    rest = rest.slice(74);
  }
  if (rest) out.push(" " + rest);
  return out.join("\r\n");
}

// Backslash, semicolon and comma are structural in iCalendar text values;
// a newline becomes a literal \n. A med called "Vitamin D, 2x" must not
// silently split the property.
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    // LIFE-F-21 (2026-09-05): this read "\;" in source, which is an unknown
    // escape in a JS string and evaluates to a bare ";": the semicolon went
    // out unescaped and a strict calendar parser truncates the SUMMARY there.
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

const BYDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// THE RULE IT RUNS BY (26 December 2026). This read days[] alone, so one set for a single day, and one every month, left the app as every
// day for good. One that runs once has no rule at all.
export function rruleFor(r: ReminderInfo): string {
  const rule = repeatRuleOf(r), end = r.until ? `;UNTIL=${r.until.replace(/-/g, "")}T235959` : "";
  switch (rule.kind) {
    case "once": return "";
    case "weekdays": return rule.days.length ? "RRULE:FREQ=WEEKLY;BYDAY=" + [...new Set(rule.days)].sort().map((d) => BYDAY[d]).join(",") + end : "RRULE:FREQ=DAILY" + end;
    case "weekly": return "RRULE:FREQ=WEEKLY" + end;
    case "monthly": return "RRULE:FREQ=MONTHLY" + ((rule.n ?? 1) > 1 ? `;INTERVAL=${rule.n}` : "") + (rule.nth?.length && rule.day !== undefined ? `;BYDAY=${rule.nth.map((k) => k + BYDAY[rule.day!]!).join(",")}` : "") + end;
    case "everyNDays": return "RRULE:FREQ=DAILY" + (rule.n > 1 ? `;INTERVAL=${rule.n}` : "") + end;
    default: return "RRULE:FREQ=DAILY" + end;
  }
}

// The first occurrence: today at the reminder's time. A weekly rule whose
// BYDAY does not include today still starts correctly, because RRULE expands
// forward from DTSTART and iOS honours BYDAY over the seed day.
function dtStart(date: string, time: string): string {
  const [h, m] = time.split(":");
  return date.replace(/-/g, "") + "T" + PAD(Number(h ?? 0)) + PAD(Number(m ?? 0)) + "00";
}

function addMinutesToHHMM(time: string, mins: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = (h ?? 0) * 60 + (m ?? 0) + mins;
  return PAD(Math.floor(total / 60) % 24) + ":" + PAD(total % 60);
}

export interface IcsReminder {
  id: string;
  text: string;
  reminder: ReminderInfo;
}

// One VEVENT per reminder, all in one file, so adding everything is one tap.
export function remindersToIcs(items: IcsReminder[], today: string, stamp = "20260101T000000Z"): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//JARVIS//Reminders//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  for (const it of items) {
    // An unscheduled reminder has no moment to put on a calendar; a paused
    // series has none until it resumes.
    if (scheduleKindOf(it.reminder) === "unscheduled" || it.reminder.paused) continue;
    // One that starts on a day of its own starts there; the rest expand from today, as BYDAY always did.
    const first = it.reminder.startDate ? nextOccurrence(it.reminder, today, "00:00")?.date : today;
    if (!first) continue;
    const start = dtStart(first, it.reminder.time);
    const end = dtStart(first, addMinutesToHHMM(it.reminder.time, 5));
    lines.push(
      "BEGIN:VEVENT",
      "UID:jarvis-reminder-" + it.id + "@jarvis.app",
      "DTSTAMP:" + stamp,
      "DTSTART:" + start,
      "DTEND:" + end,
      fold("SUMMARY:" + escapeText(it.text)),
      ...[rruleFor(it.reminder)].filter(Boolean),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      fold("DESCRIPTION:" + escapeText(it.text)),
      // At the time itself, not before.
      "TRIGGER:PT0S",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// Hand the file to the OS.
//
// TODAY-F-03 / LIFE-F-06 (2026-09-05): this was the blob-and-anchor-click
// alone, and that click is silently ignored inside the iOS WKWebView
// Capacitor ships in -- the same failure backup export hit and fixed in
// S3-Q16 (see backup/exportFile.ts, which names this exact trap). So "Add All
// to Calendar" opened nothing on the phone while the toast said "Opening
// Calendar". Native writes the .ics to the app's cache and hands that file to
// the share sheet, exactly as the backup export does; the web keeps the
// anchor, which real browsers honour. Async and throwing on a genuine
// failure, so the caller can toast AFTER the handoff instead of before it.
// Cancelling the share sheet is not a failure: Share.share resolves either
// way, the same rule exportFile.ts states.
export async function saveIcsFile(ics: string, filename = "jarvis-reminders.ics"): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({
      path: filename,
      data: ics,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: "Add to Calendar", files: [uri] });
    return;
  }
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke on the next tick: revoking synchronously can cancel the download
  // on Safari before it has read the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
