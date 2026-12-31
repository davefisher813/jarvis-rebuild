// @vitest-environment jsdom
// THE SAME DAY WORDS AT FIVE DOORS. The right day is written here first; each door's own reader is then asked. Anchors: Saturday 26 December 2026 5:45 PM,
// and 12:10 AM on Sunday 27 December. null = no such day, so nothing may be picked. "ask" = more than one fair reading.
import { expect, it } from "vitest";
import { record, snap, open, say, diff } from "./bench.test.kit";
import { readQuickTask } from "../../tasks/quickTask";
import { readQuick } from "../../tasks/quickReminder";
import { findDates } from "../../substrate/extract/dates";
const SAT: [string, string | null | string[]][] = [
  ["today", "2026-12-26"], ["tonight", "2026-12-26"], ["tomorrow", "2026-12-27"], ["tomorrow night", "2026-12-27"], ["the day after tomorrow", "2026-12-28"], ["Monday", "2026-12-28"], ["on Friday", "2027-01-01"], ["this Friday", "2027-01-01"],
  ["next Friday", ["2027-01-01", "2027-01-08"]], ["next Monday", ["2026-12-28", "2027-01-04"]], ["Saturday", ["2027-01-02", "2026-12-26"]], ["next Saturday", "2027-01-02"], ["a week from Monday", "2027-01-04"], ["a week from today", "2027-01-02"], ["in 3 days", "2026-12-29"], ["in two weeks", "2027-01-09"], ["next week", ["2026-12-28", "2027-01-02"]],
  ["this weekend", ["2026-12-26", "2026-12-27"]], ["next month", ["2027-01-01", "2027-01-26"]], ["January 5", "2027-01-05"], ["Jan 5th", "2027-01-05"], ["the 5th", "2027-01-05"], ["1/5", "2027-01-05"], ["1/5/27", "2027-01-05"], ["5 January", "2027-01-05"], ["December 31", "2026-12-31"], ["the 31st", "2026-12-31"], ["New Year's Day", "2027-01-01"], ["New Year's Eve", "2026-12-31"],
  ["Christmas", "2027-12-25"], ["February 29", null], ["April 31", null], ["2/30", null], ["the end of the month", "2026-12-31"], ["Martin Luther King Day", "2027-01-18"], ["end of February", ["2027-02-28"]], ["the first Monday in February", "2027-02-01"], ["Valentine's Day", "2027-02-14"], ["Fri", "2027-01-01"], ["weds", "2026-12-30"], ["thurs", "2026-12-31"], ["2027-01-05", "2027-01-05"],
];
const mark = (want: string | null | string[], got: string | null | undefined) => (!got ? (want === null ? "ok" : "not read") : want === null ? "WRONG" : (Array.isArray(want) ? want.includes(got) : want === got) ? "ok" : "WRONG");
const part = Number(process.env.PART ?? 0), of = Number(process.env.OF ?? 1);
SAT.forEach(([w, want], i) => { if (i % of !== part) return; it(w, async () => {
  const out: Record<string, [string, unknown]> = {};
  const dayOf = (r: any) => (r?.d.date ?? r?.d.due ?? r?.d.reminder?.startDate ?? null) as string | null;
  for (const [door, line] of [["chat task", `send the clips ${w}`], ["chat event", `haircut ${w} at 11am`], ["chat reminder", `remind me ${w} at 11am to send the clips`]] as const) {
    await open("off", { seed: false }); const a = await snap(), got = await say(line), d = diff(a, await snap());
    const g = d.added.length > 1 ? "MORE THAN ONE" : dayOf(d.added[0]);
    out[door] = [d.added.length ? mark(want, g) === "not read" ? "SAVED WITH NO DAY" : mark(want, g) : (want === null ? "ok" : "asked or held"), g ?? got.slice(0, 90)];
    if (d.added.length && new RegExp(w.replace(/[^\w ]/g, "."), "i").test(String(d.added[0]!.d.title ?? d.added[0]!.d.text))) out[door]![0] += " + the day is in its name";
  }
  const t = readQuickTask(`Send the clips ${w}`, "2026-12-26").day, r = readQuick(`Send the clips ${w} 11am`, "2026-12-26").day, m = findDates(`Can you send the clips ${w}?`, "2026-12-26")[0]?.iso ?? null;
  out["task form"] = [mark(want, t), t]; out["reminder form"] = [mark(want, r), r]; out["mail reader"] = [mark(want, m), m];
  record({ w, want, out });
  // Not reading a day is asked about, or says so. Another day is never saved in its place.
  expect(Object.entries(out).filter(([, [how]]) => /WRONG/.test(how))).toEqual([]);
}, 60000); });
