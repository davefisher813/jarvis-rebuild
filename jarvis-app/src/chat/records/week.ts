// HOW A WEEK WENT, AND WHAT THE NEXT ONE HOLDS ("summarize my week", "how was my week", "recap last month"). Counted from what he has: what was on the
// calendar, what he ticked off, what he spent, when he trained, what he decided. A list that could not be read is said, never counted as nothing.
import { addDays } from "../../schedule/calendar";
import { formatMoney } from "../../money/types";
import { lineCase } from "../../shared/casing";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import type { Read, Refs } from "../oneThing";
import { eachDayOf, readSpan } from "../askSpan";
import { answered, several } from "./question";
import type { World } from "./world";

const RECAP = /\b(?:summar(?:y|ize|ise)|recap|review|round ?up|wrap ?up|rundown of|overview of)\b.*\b(?:week|month|weekend)\b|\b(?:week|month) in review\b|\bhow (?:was|did|is|has) (?:my|the|this|last|our) (?:past |last )?(?:week|month|weekend)\b(?! look)(?!.*\b(?:ahead|coming)\b)/;
export async function theWeek(w: World): Promise<Read | null> {
  const { q } = w.ask, { desk } = w, today = desk.today;
  if (!RECAP.test(q)) return null;
  // "My week" on a Sunday is the one that is ending, not the one that begins.
  const said = readSpan(q, today, { past: true }), s = said && said.from < today && !/\b(?:my|the|this) week\b/.test(q) ? said : /\bmonth\b/.test(q) && said ? said : { from: addDays(today, -6), to: today, label: "The Last 7 Days" };
  const to = s.to > today ? today : s.to, days = eachDayOf({ from: s.from, to }), refs: Refs = [], lines: string[] = [`${s.label} · ${shortDate(s.from)} to ${shortDate(to)}`];
  const events = (await Promise.all(days.map((d) => desk.eventsOn(d)))).flatMap((rows, i) => rows.filter((e) => days[i]! < today || e.data.start <= desk.now)), titles = [...new Set(events.map((e) => e.data.title))];
  lines.push(events.length ? `${several(events.length, "Event")} · ${titles.slice(0, 3).join(", ")}${titles.length > 3 ? ` and ${titles.length - 3} More` : ""}` : "Nothing Was on Your Calendar");
  const from = new Date(s.from + "T00:00:00").getTime(), end = new Date(addDays(to, 1) + "T00:00:00").getTime(), tasks = await desk.tasks(), did = [...new Map((w.ticked?.() ?? []).filter((x) => x.t >= from && x.t < end).map((x) => [x.id ?? String(x.t), x])).values()].map((x) => tasks.find((t) => t.id === x.id)).filter((t): t is NonNullable<typeof t> => !!t);
  lines.push(did.length ? `${several(did.length, "Task")} Done · ${did.slice(0, 3).map((t) => t.data.text).join(", ")}${did.length > 3 ? ` and ${did.length - 3} More` : ""}` : "No Tasks Ticked Off");
  refs.push(...did.slice(0, 5).map((t) => ({ kind: "task", id: t.id, label: t.data.text })));
  if (desk.has.tracker) {
    const out = (await desk.money()).txs.filter((x) => x.data.amountCents > 0 && x.data.date >= s.from && x.data.date <= to), sum = out.reduce((n, x) => n + x.data.amountCents, 0);
    if (out.length) lines.push(`Spent ${formatMoney(sum / 100, { always: true })} · ${several(out.length, "Purchase")}`);
  }
  const trained = (await w.workouts?.().catch(() => null))?.filter((x) => x.date >= s.from && x.date <= to);
  if (trained?.length) lines.push(`Trained ${trained.length === 1 ? "Once" : `${trained.length} Times`} · ${trained.slice(0, 3).map((x) => x.title).join(", ")}`);
  const made = (await desk.decisions()).filter((d) => { const at = (d.data.updatedAt ?? "").slice(0, 10); return at >= s.from && at <= to; });
  if (made.length) { lines.push(`Decided · ${made.slice(0, 3).map((d) => lineCase(d.data.decision)).join(", ")}`); refs.push(...made.slice(0, 3).map((d) => ({ kind: "decision", id: d.id, label: d.data.decision }))); }
  // What it leaves for the days after.
  if (to === today) {
    const late = tasks.filter((t) => !t.data.done && !!t.data.due && t.data.due < today), next = (await Promise.all(eachDayOf({ from: addDays(today, 1), to: addDays(today, 7) }).map(async (d) => (await desk.eventsOn(d)).map((e) => ({ e, d }))))).flat();
    if (late.length) lines.push(`Still Late · ${late.slice(0, 3).map((t) => t.data.text).join(", ")}${late.length > 3 ? ` and ${late.length - 3} More` : ""}`);
    if (next[0]) lines.push(`Next · ${next[0].e.data.title}, ${weekdayShortDate(next[0].d)}`);
  }
  if (desk.missed.size) lines.push(`Couldn’t Read · ${lineCase([...desk.missed].join(", "))}`);
  return answered(lines, refs);
}
