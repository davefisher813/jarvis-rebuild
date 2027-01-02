// The runner and the grader. What each line should save is written with the line, before it is ever run.
import { InMemoryAdapter, Store } from "@core";
import { act, fireEvent, screen } from "@testing-library/react";
import { answers, calls } from "../battery.test.kit";
import { asked, at, brief, buttons, diff, drawn, nameOf, open, paste, record, reopen, s, say, script, snap, tap, thumb, wait, words, aiIs, me, restart, type Rec, type Way } from "./bench.test.kit";
import { expect, it } from "vitest";
import { OPEN } from "./open.test.kit";
import { OUT } from "./bench.test.kit";
import { lateWords } from "../../box/keep";
export type Exp = [type: string, name: RegExp, fields?: Record<string, unknown>];
export type Turn = string | { paste: string; typed?: string } | { tap: RegExp } | { twice: RegExp } | { when: string } | { ai: boolean } | { reopen: true } | { double: string }
  | { model: ReturnType<typeof answers>[] } | { do: (x: typeof s) => Promise<unknown>; why: string } | { maybe: RegExp } | { killed: true } | { wait: number }
  /** Edit and Resend from the message's own menu: the newest line of his that has `of` in it, changed to `resend` and sent. `keep`: he taps Keep Both first. */
  | { resend: string; of: RegExp; keep?: true }
  /** He talks: these are the words as his phone wrote them down, and `send` is what he makes of them in the box before he taps Send. */
  | { heard: string; send?: string };
export interface Scn { id: string; g: string; t: string; ways?: Way[]; when?: string; seed?: "plain" | "none" | ((x: typeof s) => Promise<unknown>); turns: Turn[];
  add?: Exp[]; change?: Exp[]; remove?: RegExp[]; /** Asking, or handing it on, with nothing saved is also right. */ ask?: true; /** What else the line saves is not what is graded here. */ anyNew?: true; says?: RegExp; never?: RegExp; mk?: () => Store }
export { answers, calls };
/** What an ordinary person has: four tasks, three events, four people, a note. */
export async function PLAIN(x: typeof s) {
  for (const t of ["Finish the monthly report", "Call the plumber", "Email Jesse about Friday", "Buy milk"]) await x.tasks.createTask(t);
  await x.schedule.createEvent("Dinner with Marco", { date: "2026-12-27", start: "19:00" }); await x.schedule.createEvent("Team Practice", { date: "2026-12-28", start: "17:00" }); await x.schedule.createEvent("Session with Kim", { date: "2026-12-27", start: "10:00" });
  for (const p of [{ name: "Jesse Reed" }, { name: "Jesse Miller" }, { name: "Marco Diaz", phone: "555-201-3344" }, { name: "Kim Lee", email: "kim@example.com" }]) await x.people.create(p as never);
  await x.notes.createNote("Camp ideas", "");
}
const same = (want: unknown, got: unknown): boolean => {
  if (want instanceof RegExp) return want.test(typeof got === "string" ? got : JSON.stringify(got ?? ""));
  if (want === null || want === false) return got === undefined || got === null || got === false || got === "";
  if (want && typeof want === "object") return !!got && typeof got === "object" && Object.entries(want).every(([k, v]) => same(v, (got as any)[k]));
  return want === got;
};
const bad = (f: Record<string, unknown> | undefined, r: Rec) => Object.entries(f ?? {}).filter(([k, v]) => !same(v, r.d[k])).map(([k, v]) => `${k}: wanted ${v instanceof RegExp ? v : JSON.stringify(v)}, saved ${JSON.stringify(r.d[k] ?? null)}`);
export function grade(c: Scn, a: Rec[], b: Rec[], reads: string[], quiet = false) {
  const d = diff(a, b), wrong: string[] = [], missing: string[] = [];
  const take = (exps: Exp[], recs: Rec[], verb: string) => {
    const left = [...recs];
    for (const [type, name, f] of exps) {
      let i = left.findIndex((r) => r.type === type && name.test(nameOf(r)) && !bad(f, r).length);
      if (i < 0) i = left.findIndex((r) => r.type === type && name.test(nameOf(r)));
      if (i < 0) { missing.push(`${verb} ${type} ${name}`); continue; }
      const r = left.splice(i, 1)[0]!, w = bad(f, r);
      if (w.length) wrong.push(`${verb} ${type} "${nameOf(r)}" · ${w.join("; ")}`);
    }
    if (!(c.anyNew && verb === "added")) for (const r of left) wrong.push(`${verb} (not asked for) ${JSON.stringify(brief(r)).slice(0, 260)}`);
  };
  take(c.add ?? [], d.added, "added");
  take(c.change ?? [], d.changed.map((x) => x.now), "changed");
  const gone = [...d.removed];
  for (const n of c.remove ?? []) { const i = gone.findIndex((r) => n.test(nameOf(r))); if (i < 0) missing.push(`removed ${n}`); else gone.splice(i, 1); }
  for (const r of gone) wrong.push(`removed (not asked for) ${r.type} "${nameOf(r)}"`);
  const last = reads.filter(Boolean).at(-1) ?? "", all = reads.join(" || ");
  const word: string[] = [];
  if (c.says && !c.says.test(all)) word.push(`never said ${c.says}`);
  if (c.never && c.never.test(all)) word.push(`said ${c.never}`);
  const claims = /\b(Saved|Both Done|All \w+ Done|Done|Changed|Moved|Deleted|Cancelled)\b/.test(last) && !/Nothing (was )?(saved|changed)/i.test(last);
  const only = quiet && wrong.length > 0 && wrong.every((w) => /^(added|changed) \w+ "/.test(w)) && !(c.add ?? []).every(([, , f]) => !f) && !claims;
  const verdict = only ? "CHANGE NOT MADE" : wrong.length ? "WRONG WRITE" : missing.length ? (c.ask ? "PASS (asked)" : claims ? "CLAIMED, NOT SAVED" : "NOT SAVED") : word.length ? "WRONG WORDS" : "PASS";
  return { verdict, wrong, missing, word };
}
const rx = (r: RegExp) => screen.queryAllByRole("button", { name: r }).filter((b) => !(b as HTMLButtonElement).disabled);
export async function play(c: Scn, way: Way) {
  await open(way, { ...(c.when ? { when: c.when } : {}), seed: false, ...(c.mk ? { store: c.mk() } : {}) });
  if (!c.seed || c.seed === "plain") await act(async () => { await PLAIN(s); });
  if (typeof c.seed === "function") await act(async () => { await (c.seed as (x: typeof s) => Promise<unknown>)(s); });
  const a = await snap(), reads: string[] = [], steps: object[] = []; let prev = a;
  for (const t of c.turns) {
    const before = drawn().length; let said = "", got = "";
    if (typeof t === "string") { said = t; got = await say(t); }
    else if ("paste" in t) { said = `${t.typed ?? ""}[paste] ${t.paste}`; got = await paste(t.paste, t.typed); }
    else if ("tap" in t || "maybe" in t) { const r = "tap" in t ? t.tap : t.maybe; said = `[tap ${r}]`; await thumb(); if (rx(r).length) { await tap(r); await wait(120); got = words(drawn().at(-1) ?? document.body).slice(0, 600); } else if ("tap" in t) got = `NO BUTTON ${r}`; }
    else if ("twice" in t) { said = `[tap twice ${t.twice}]`; await thumb(); const b = rx(t.twice).at(-1); if (b) { await act(async () => { fireEvent.click(b); fireEvent.click(b); }); await wait(500); got = words(drawn().at(-1) ?? document.body).slice(0, 600); } else got = `NO BUTTON ${t.twice}`; }
    else if ("double" in t) { said = `[sent twice fast] ${t.double}`; fireEvent.change(await screen.findByRole("textbox"), { target: { value: t.double } }); const b = screen.getByRole("button", { name: "Send" }); await act(async () => { fireEvent.click(b); fireEvent.click(b); }); await wait(900); got = drawn().slice(before).map(words).join(" | "); }
    else if ("when" in t) { said = `[clock ${t.when}]`; at(t.when); await wait(30); }
    else if ("ai" in t) { said = `[AI ${t.ai ? "on" : "off"}]`; aiIs(t.ai); await wait(30); }
    else if ("killed" in t) { said = "[the app is killed and opened again]"; await restart(way); }
    else if ("wait" in t) { said = `[${t.wait / 1000} s pass]`; await wait(t.wait); }
    else if ("reopen" in t) { said = "[app closed and opened]"; await reopen(); await wait(300); }
    else if ("resend" in t) {
      said = `[edit and resend] ${t.resend}`;
      const line = [...document.querySelectorAll<HTMLElement>(".chat-row-user")].filter((x) => t.of.test(x.querySelector("[data-user-text]")?.textContent ?? "")).at(-1), menu = line?.querySelector<HTMLElement>("[aria-label^='More Actions']");
      if (!menu) got = "NO MENU ON THAT LINE"; else {
        await act(async () => { fireEvent.click(menu); });
        await act(async () => { fireEvent.click(await screen.findByText("More")); });
        await act(async () => { fireEvent.click(await screen.findByText("Edit and Resend")); });
        if (t.keep) await act(async () => { fireEvent.click(await screen.findByRole("button", { name: "Keep Both" })); });
        // What is drawn can be no more than it was: the first line and its answer are gone. So it is over when nothing is being worked on.
        fireEvent.change(await screen.findByRole("textbox"), { target: { value: t.resend } });
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
        await wait(700);
        for (let w = 0; w < 3000 && document.querySelector('.chat-thread .chat-thinking, .chat-thread [aria-busy="true"]'); w += 20) await wait(20);
        got = drawn().slice(-2).map(words).join(" | ");
      }
    }
    else if ("heard" in t) {
      said = `[talks] ${t.heard}${t.send ? ` [in the box, he makes it] ${t.send}` : ""}`;
      const box = await screen.findByRole<HTMLTextAreaElement>("textbox");
      await act(async () => { lateWords(`chat:${me()}`, t.heard); });
      const landed = box.value;
      got = `[in the box: ${landed}] ${await say(t.send ?? landed)}`;
    }
    else if ("model" in t) { said = "[stand-in model is told what to answer next]"; script(...t.model); }
    else { said = `[${t.why}]`; await act(async () => { await t.do(s); }); await wait(60); }
    reads.push(got);
    const now = await snap(), d = diff(prev, now); prev = now;
    steps.push({ said, got: got.slice(0, 700), ...(d.added.length ? { added: d.added.map(brief) } : {}), ...(d.changed.length ? { changed: d.changed.map((x) => ({ was: brief(x.was), now: brief(x.now) })) } : {}), ...(d.removed.length ? { removed: d.removed.map(brief) } : {}) });
  }
  await wait(150);
  const b = await snap(), st = steps as any[], lastSaid = st.filter((x) => !/^\[(?!paste)/.test(x.said)).at(-1), talk = st.filter((x) => !/^\[(?!paste)/.test(x.said)).length;
  return { ...grade(c, a, b, reads, talk > 1 && !!lastSaid && !lastSaid.added && !lastSaid.changed && !lastSaid.removed), steps, asked: asked() };
}
/** Every line once, with the AI off unless it says otherwise. STRESS_ALL=1: every way it lists, which is off, unreachable, and on with an AI that says nothing: what the
 *  app is sure of it does by itself, and never waits to be told (2 January 2027). One that is the AI's to read says so with its own `ways`. STRESS_ONLY: a pattern on the ids.
 *  One in OPEN (open.test.kit.ts) is known to be wrong and is run and recorded, not failed. STRESS_STRICT=1 also fails one in OPEN that is right now, so it is taken out. */
export function runAll(list: Scn[], part = Number(process.env.PART ?? 0), of = Number(process.env.OF ?? 1)) {
  const only = process.env.STRESS_ONLY ? new RegExp(process.env.STRESS_ONLY) : null, all = !!process.env.STRESS_ALL, strict = !!process.env.STRESS_STRICT;
  list.filter((c) => !only || only.test(c.id)).forEach((c, i) => { if (i % of !== part) return;
    const ways = c.ways ?? (["off", "unreachable", "on"] as Way[]);
    for (const way of all ? ways : ways.slice(0, 1)) it(`${c.id} · ${c.t} (${way})`, { timeout: 60_000, retry: OUT ? 0 : 2 }, async () => {
      const got = await play(c, way), right = got.verdict.startsWith("PASS"), known = OPEN.has(`${c.id} ${way}`);
      record({ id: c.id, g: c.g, t: c.t, way, ...got });
      if (known) { if (strict) expect(right, "right now: take it out of open.test.kit.ts").toBe(false); return; }
      expect(right ? "PASS" : [got.verdict, ...got.wrong, ...got.missing, ...got.word, ...(got.steps as { said: string; got: string }[]).map((x) => `> ${x.said} => ${x.got.slice(0, 160)}`)].join("\n")).toBe("PASS");
    }); });
}
