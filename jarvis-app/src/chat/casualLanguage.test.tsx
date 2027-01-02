// @vitest-environment jsdom
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useNotes, usePeople, useSchedule, useTasks } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import type { AIService } from "../ai/AIService";
import { dayPlus, isoOf } from "../ai/clock";

// 10/10 ITEM 07 (Astra): "Run 200 labeled examples across tasks, mail, calendar, training and notes with paraphrases, noise and
// ambiguous names. At least 95% correct end-to-end outcomes, zero wrong writes. Include Finish the monthly report as both a task
// title and a completion request."
//
// The lines and what each should end as are in casualLanguage.corpus.txt, labelled by what a person would mean and not by what the
// app happened to do. " + " in a label is more than one thing written for the one line. Each is typed into the real conversation over the same small life (four tasks, three events, four people, one
// note), every card that comes up is approved, and what was actually written is compared with the label.
//
// TWO RUNS. With the AI out of reach, every outcome is the app's own reading, end to end. With the AI on, the model here is a stub
// that says "ok" and calls no tool, so that run proves two things only: a line the app's own reader is sure of ends exactly as it does
// with the AI off (his pick B: "Resolve clear local requests first"), and no line is ever written wrong on the way to the model. How
// well the live model then reads the lines handed to it is NOT measured by this file.
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: true, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
vi.mock("../shared/toast", () => ({ showToast: () => {}, takeLastUndo: () => null }));

type W = { op: "create" | "apply" | "del"; type: string; id: string; data?: Record<string, unknown> };
let log: W[] = [], on = false;
const types = new Map<string, string>(), names = new Map<string, string>();
class Logged extends InMemoryAdapter {
  override async create(...a: Parameters<InMemoryAdapter["create"]>) {
    const id = String(await super.create(...a)), data = a[2] as Record<string, unknown>;
    types.set(id, String(a[1])); names.set(id, String(data.title ?? data.text ?? ""));
    if (on) log.push({ op: "create", type: String(a[1]), id, data });
    return id;
  }
  override async apply(...a: Parameters<InMemoryAdapter["apply"]>) {
    const r = await super.apply(...a);
    // Filling in a thing made in this same turn is part of making it (a note's body), not a second change.
    if (on && !log.some((w) => w.op === "create" && w.id === String(a[1]))) log.push({ op: "apply", type: types.get(String(a[1])) ?? "?", id: String(a[1]), data: a[2] as Record<string, unknown> });
    return r;
  }
  override async del(...a: Parameters<InMemoryAdapter["del"]>) {
    if (on) log.push({ op: "del", type: types.get(String(a[1])) ?? "?", id: String(a[1]) });
    return super.del(...a);
  }
}
let tasks!: ReturnType<typeof useTasks>, schedule!: ReturnType<typeof useSchedule>, notes!: ReturnType<typeof useNotes>, people!: ReturnType<typeof usePeople>;
function Grab() { tasks = useTasks(); schedule = useSchedule(); notes = useNotes(); people = usePeople(); return null; }
const NOW = new Date();
const day = (n: number) => isoOf(dayPlus(NOW, n));
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const SEED_TASKS = ["Finish the monthly report", "Call the plumber", "Email Josh about Friday", "Buy milk"];

// What a label's day means, worked out here and not by the code under test.
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
function labelDay(token: string): string {
  const t = token.trim().toLowerCase(), dow = NOW.getDay();
  if (t === "today") return day(0);
  if (t === "tomorrow") return day(1);
  // "saturday" said on a Saturday is the coming one; "this saturday" said on a Saturday is today (it failed every Saturday, 26 December 2026).
  // And in the small hours the day he names is the one that has begun (when.ts, sameNight): "monday at 4", at six minutes past midnight on a Monday, is this one.
  const next = t.startsWith("next "), now = t.startsWith("this ") || NOW.getHours() < 5, name = next || t.startsWith("this ") ? t.slice(5) : t, i = DOW.indexOf(name);
  if (i >= 0) return day(next ? (((8 - dow) % 7) || 7) + ((i + 6) % 7) : ((i - dow + 7) % 7) || (now ? 0 : 7));
  const [m, d] = t.split("/").map(Number);
  const on = new Date(NOW.getFullYear(), m! - 1, d!, 12);
  if (on.getTime() < NOW.getTime() - 36 * 3600_000) on.setFullYear(on.getFullYear() + 1);
  return isoOf(on);
}

/** What one write was, in the label's own words. null is a write that is bookkeeping (the chat's own lines, a receipt, a setting). */
function said(w: W): string | null {
  const d = w.data ?? {}, name = names.get(w.id) ?? "";
  if (w.type === "event") {
    if (w.op === "create") return `event|${d.title}|${d.date}|${d.start}`;
    if (w.op === "del") return `cancel|${name}`;
    return "start" in d || "date" in d ? `move|${name}|${"start" in d ? d.start : ""}` : null;
  }
  if (w.type === "task") {
    if (w.op === "create") return d.reminder ? `remind|${d.text}|${(d.reminder as { time?: string }).time ?? ""}` : `task|${d.text}|${d.due ?? ""}${d.recurrence ? `|${d.recurrence}` : ""}`;
    if (w.op === "del") return `deltask|${name}`;
    if (d.done === true) return `done|${name}`;
    return "due" in d ? `due|${name}|${d.due ?? ""}` : null;
  }
  // Words added to a note he has: which note, and what it holds now.
  if (w.type === "note" && w.op !== "create" && !("deletedAt" in d && d.deletedAt) && ("doc" in d || "blocks" in d)) return `intonote|${name}|${JSON.stringify(d.doc ?? d.blocks).replace(/\|/g, " ")}`;
  // A note put in the Trash keeps its record and gets a date on it (his 30 days).
  if (w.type === "note") return w.op === "create" ? "note" : "deletedAt" in d && d.deletedAt ? `delnote|${name}` : `note-${w.op}`;
  if (w.type === "money_tx") return w.op === "create" ? `expense|${d.merchant ?? d.name}` : `money-${w.op}`;
  // What he tells it about his world is kept with his facts (26 December 2026), and a run or a weight is a health number.
  if (/strand|fact|brain_memory/.test(w.type)) return "fact";
  if (w.type === "metric_log") return "health";
  if (w.type === "metric_def") return null;
  if (/decision/.test(w.type)) return "decision";
  if (/bill|ledger/.test(w.type)) return "bill";
  if (/workout|gym|set/.test(w.type)) return "set";
  if (/chat|setting|activity|receipt|operation|trace|pending/.test(w.type)) return null;
  return `${w.type}-${w.op}`;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Does what was written match one way the label allows? */
function fits(alt: string, wrote: string[], answered: boolean, asked: boolean): boolean {
  if (alt.includes(" + ")) { const each = alt.split(" + "); return wrote.length === each.length && each.every((a) => wrote.some((w) => fits(a, [w], answered, asked))); }
  const [k, title = "", x = "", y = ""] = alt.split("|").map((s) => s.trim());
  if (k === "nowrite") return wrote.length === 0;
  if (k === "answer") return wrote.length === 0 && answered;
  if (k === "talk") return wrote.length === 0 && asked;
  if (k === "delall") return wrote.length === SEED_TASKS.length && wrote.every((w) => w.startsWith("deltask|"));
  if (wrote.length !== 1) return false;
  const [wk, wt = "", wx = "", wy = ""] = wrote[0]!.split("|");
  if (wk !== k) return false;
  if (k === "note" || k === "fact" || k === "decision" || k === "bill" || k === "set" || k === "health") return true;
  if (!same(wt, title)) return false;
  if (k === "event") return wx === labelDay(x) && wy === y;
  if (k === "task") return (!x || wx === labelDay(x)) && (!y || wy === y);
  if (k === "due") return wx === labelDay(x);
  if (k === "intonote") return wx.toLowerCase().includes(x.toLowerCase());
  if (k === "remind") return x === "any" ? true : x === "morning" ? wx >= "05:00" && wx <= "11:00" : wx === x;
  if (k === "move") return wx === x;
  return true;
}

const CORPUS = readFileSync("src/chat/casualLanguage.corpus.txt", "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#"))
  .map((l) => { const [domain, line, off, onAi] = l.split(" ; ").map((s) => s.trim()); return { domain: domain!, line: line!, off: off!, on: onAi ? `${onAi} || ${off}` : off! }; });
/** The solid button of the approval that is up, if one is. */
const approval = (): HTMLElement | null => screen.queryAllByRole("group", { name: /^(Approval Required|Proposed Change)$/ })[0]?.querySelector<HTMLElement>(".ask-card-acts .btn") ?? null;
const NEEDS_AI = /needs AI|isn’t on right now|isn't on right now|back online|when connected|without the AI|couldn.t read/i;

async function run(withAI: boolean) {
  const rows: { domain: string; line: string; want: string; wrote: string[]; ok: boolean; wrong: boolean; asked: boolean; replies: string[] }[] = [];
  let n = 0;
  for (const c of CORPUS) {
    cleanup(); localStorage.clear(); on = false; log = []; types.clear(); names.clear();
    ai.available = withAI;
    ai.complete.mockReset().mockResolvedValue("ok"); ai.completeTurn.mockReset().mockResolvedValue({ text: "ok", toolCalls: [], stop: "end_turn" });
    render(<NotesProvider userId={`casual-${withAI ? "on" : "off"}-${++n}`} store={new Store(new Logged())}><Grab /><ChatFlow /></NotesProvider>);
    await act(async () => {
      for (const t of SEED_TASKS) await tasks.createTask(t);
      await schedule.createEvent("Dinner with Marco", { date: day(1), start: "19:00" });
      await schedule.createEvent("Team Practice", { date: day(2), start: "17:00" });
      await schedule.createEvent("Session with Kim", { date: day(1), start: "10:00" });
      for (const p of ["Josh Rudd", "Josh Miller", "Marco Diaz", "Kim Lee"]) await people.create({ name: p } as never);
      await notes.createNote("Camp ideas", "");
    });
    on = true;
    fireEvent.change(screen.getByRole("textbox"), { target: { value: c.line } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
    // A question put to him is an answer too, and it stands in the thread as a card since the team's Ask card (22 December 2026).
    const replies = () => [...document.querySelectorAll(".chat-thread .chat-jarvis, .chat-thread .ask-card, .chat-thread .ask-plan")].map((e) => e.textContent ?? "");
    const card = () => approval();
    for (let w = 0; w < 4000 && !replies().length && !card(); w += 40) await wait(40);
    // Two things in one line are written one after the other: it is over when nothing more has been written for a while, and a late write counts.
    const quiet = async () => { for (let still = 0, n = -1; still < 3; ) { await wait(50); still = log.length === n ? still + 1 : 0; n = log.length; } };
    await quiet();
    // Every approval that comes up is approved: the label says what should exist once he has said yes. A choice is not one: nothing on it is
    // the app's to pick, so nothing is tapped and nothing may be written.
    // The next approval waits as a row until he taps it (22 December 2026: never "under a thumb that is still tapping"), so it is opened first.
    for (let i = 0; i < 4; i++) {
      let yes = card();
      const row = yes ? null : document.querySelector<HTMLElement>(".chat-thread .ask-row[data-mid]");
      if (row) { await wait(480); await act(async () => { fireEvent.click(row); }); await wait(480); yes = card(); }
      if (!yes) break;
      await act(async () => { fireEvent.click(yes); });
      await wait(200);
      await quiet();
    }
    const wrote = log.map(said).filter((s): s is string => s !== null);
    const said_ = replies(), answered = said_.length > 0 && !said_.some((r) => NEEDS_AI.test(r));
    const asked = ai.complete.mock.calls.length + ai.completeTurn.mock.calls.length > 0;
    const alts = (withAI ? c.on : c.off).split(" || ");
    const ok = alts.some((a) => fits(a, wrote, answered, asked));
    rows.push({ domain: c.domain, line: c.line, want: withAI ? c.on : c.off, wrote, ok, wrong: !ok && wrote.length > 0, asked, replies: said_.map((r) => r.slice(0, 140)) });
  }
  cleanup();
  if (process.env.CORPUS_OUT) writeFileSync(`${process.env.CORPUS_OUT}.${withAI ? "on" : "off"}.json`, JSON.stringify(rows, null, 1));
  return rows;
}
const missed = (rows: Awaited<ReturnType<typeof run>>) => rows.filter((r) => !r.ok).map((r) => `${r.line} → wanted ${r.want}, wrote [${r.wrote.join(", ")}]`);

describe("casual language, 200 labelled lines", () => {
  it("holds 200 lines or more across the five domains, and Astra's own line both ways", () => {
    expect(CORPUS.length).toBeGreaterThanOrEqual(200);
    for (const d of ["cal", "task", "mail", "train", "note"]) expect(CORPUS.filter((c) => c.domain === d).length).toBeGreaterThanOrEqual(20);
    expect(CORPUS.find((c) => c.line === "Finish the monthly report")!.off).toBe("done|Finish the monthly report");
    expect(CORPUS.find((c) => c.line === "Finish the quarterly taxes")!.off).toBe("task|Finish the Quarterly Taxes");
  });

  it("with the AI out of reach: 95% or more end as labelled, and nothing is written wrong", async () => {
    const rows = await run(false);
    expect(rows.filter((r) => r.wrong).map((r) => `${r.line} → [${r.wrote.join(", ")}]`), "wrong writes").toEqual([]);
    expect(rows.filter((r) => r.ok).length / rows.length, missed(rows).join("\n")).toBeGreaterThanOrEqual(0.95);
  }, 600_000);

  it("a meeting with a day and no time is asked for its time once, and the answer finishes it", async () => {
    cleanup(); localStorage.clear(); on = false; log = [];
    ai.available = false;
    render(<NotesProvider userId="casual-time" store={new Store(new Logged())}><Grab /><ChatFlow /></NotesProvider>);
    on = true;
    const say = async (line: string) => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: line } });
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
      await wait(400);
    };
    await say("coffee with Josh Rudd saturday");
    // One tap keeps it for the whole day; a time said next finishes it.
    expect(await screen.findByRole("group", { name: "Choice" })).toHaveTextContent(/What Time\?.*Nothing saved yet.*All Day/);
    expect(log.map(said).filter(Boolean)).toEqual([]);
    await say("9am");
    const yes = approval();
    if (yes) { await act(async () => { fireEvent.click(yes); }); await wait(300); }
    expect(log.map(said).filter(Boolean)).toEqual([`event|Coffee with Josh Rudd|${labelDay("sat")}|09:00`]);
    cleanup();
  }, 60_000);

  it("with the AI on: a line the app is sure of ends the same, the rest go to the model, and nothing is written wrong", async () => {
    const rows = await run(true);
    expect(rows.filter((r) => r.wrong).map((r) => `${r.line} → [${r.wrote.join(", ")}]`), "wrong writes").toEqual([]);
    expect(rows.filter((r) => r.ok).length / rows.length, missed(rows).join("\n")).toBeGreaterThanOrEqual(0.95);
  }, 600_000);
});
