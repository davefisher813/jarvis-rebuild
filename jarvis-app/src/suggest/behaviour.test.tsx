// @vitest-environment jsdom
// BEHAVIOUR SUGGESTIONS (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "at most one card at a natural seam, only with a real
// observation and its count; answers are Confirm, Dismiss, or Stop suggesting this kind; a confirmed suggestion becomes a user-owned preference
// behind the Settings 'correct me' door, scoped exactly as observed.").
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

// The corrections are read from the phone's own event log; here they are handed in.
const h = vi.hoisted(() => ({ corrections: [] as { category: string; deltaMin: number; ts: number }[] }));
vi.mock("../today/planningPatterns", async (orig) => ({ ...(await orig<typeof import("../today/planningPatterns")>()), readDurationCorrections: () => h.corrections }));

import { NotesProvider, useChat, useOptionalStrands, useProfile } from "../data/NotesProvider";
import { powerKey, resolvePower } from "../chat/power";
import { readMirror } from "../data/SettingsService";
import { DISMISS_DAYS, KIND_NAME, confirmed, countWords, dismissed, pickOne, quietLeft, quietUntil, readMemory, resumed, seenNow, stopped, type Seen, type SuggestMemory } from "./behaviour";
import { QUIET_DAYS, countNeeded, missing, quietDays } from "./gate";
import Seam from "./SuggestionSeam";
import { rememberPrivateAreas } from "../categories/privateAreas";
// The page draws the section (today/QuietHome.tsx); here the same one stands in for it.
const SuggestionSeam = () => <Seam wrap={(line) => <section className="sect" id="noticed"><h2>Something I Noticed</h2>{line}</section>} />;
import WhatItRemembersPage from "../settings/WhatItRemembersPage";
import { todayISO } from "../tasks/grouping";

const NONE: SuggestMemory = { stopped: [], dismissed: {}, confirmed: [] };
const day = (ago: number) => todayISO(new Date(Date.now() - ago * 86_400_000));
const A: Seen = { id: "plan-dur-long-x", kind: "planning", count: 4, saw: "Work Tasks Run 25 Min Long", source: "From Times You Changed in Plan My Day", impact: "100 Min Added Across 4 Plans" };
const B: Seen = { id: "heavy-1", kind: "weekday", count: 2, saw: "Mondays Run Heavy", source: "From Your Evening Check-Ins", impact: "Every Monday You Answered Was Heavy" };

// THE EVIDENCE GATE AND THE DISMISSAL MEMORY (the agents' brainstorm of 22 December 2026, ordered into the build by Alfred, 26 December 2026:
// "suggest only with a real source, an action he can take, and a deadline or impact; a waved-off kind goes quieter, due records never hidden").
describe("the evidence gate", () => {
  it("names each thing a suggestion lacks, and passes only one that lacks nothing", () => {
    expect(missing({ source: "From Your Evening Check-Ins", action: "Remember It", impact: "Every Monday You Answered Was Heavy", handled: false })).toEqual([]);
    expect(missing({ source: null, action: "", impact: "  ", handled: true })).toEqual(["source", "action", "impact", "handled"]);
  });
  it("an observation that cannot say where it comes from, or what it adds up to, is never offered, however often it was counted", () => {
    expect(pickOne([{ ...A, source: "" }], NONE, day(0))).toBeNull();
    expect(pickOne([{ ...A, impact: null }], NONE, day(0))).toBeNull();
    expect(pickOne([{ ...A, impact: null }, B], NONE, day(0))).toBe(B);
  });
  it("what the app counts carries both: where, and what it adds up to, from the same numbers", () => {
    const now = Date.now();
    const seen = seenNow({ checkin: undefined, corrections: [1, 2, 3, 4].map((d) => ({ category: "area-x", deltaMin: 25, ts: now - d * 86400000 })), now, today: todayISO() });
    // The area has no name in this test, so the planning detector says nothing at all; what is asserted is that nothing is drawn without both.
    for (const s of seen) { expect(s.source.trim()).not.toBe(""); expect(s.impact).toMatch(/\d+ Min (Added|Cut) Across \d+ Plans|Was Heavy/); }
  });
});

describe("a waved-off kind goes quieter, and is his to turn back up", () => {
  const A2: Seen = { ...A, id: "plan-dur-long-y", saw: "Home Tasks Run 15 Min Long" };
  it("a Dismiss rests the whole kind a week, and the other kind is heard as before", () => {
    const m = dismissed(NONE, A, day(3));
    expect(pickOne([A2], m, day(0))).toBeNull();
    expect(quietLeft(m, "planning", day(0))).toBe(4);
    expect(pickOne([A2, B], m, day(0))).toBe(B);
    expect(pickOne([A2], dismissed(NONE, A, day(8)), day(0))).toBe(A2);
  });
  it("each Dismiss in a row rests it longer and asks for one more count, and it never stops by itself", () => {
    expect(QUIET_DAYS.slice(1)).toEqual([7, 14, 28, 56]);
    expect([0, 1, 2, 3, 9].map(countNeeded)).toEqual([2, 3, 4, 5, 5]);
    expect(quietDays(99)).toBe(56);
    let m = NONE;
    for (let i = 0; i < 6; i++) m = dismissed(m, { ...A, id: "x" + i }, day(100));
    expect(m.stopped).toEqual([]);
    // Six in a row, a hundred days ago: the rest is over, and it speaks again once counted five times.
    expect(pickOne([{ ...A2, count: 4 }], m, day(0))).toBeNull();
    expect(pickOne([{ ...A2, count: 5 }], m, day(0))?.id).toBe(A2.id);
  });
  it("a Confirm, or his own Suggest as Usual, brings the kind back at full voice; every answer is kept with its day", () => {
    const waved = dismissed(dismissed(NONE, A, day(2)), A2, day(1));
    expect(waved.waved?.planning).toEqual({ n: 2, last: day(1) });
    expect(quietUntil(waved, "planning", day(0))).toBe(day(-13));
    expect(resumed(waved, "planning").waved?.planning).toBeUndefined();
    expect(confirmed(waved, A, day(0)).waved?.planning).toBeUndefined();
    expect(stopped(waved, "planning", day(0)).log?.map((l) => l.answer)).toEqual(["dismiss", "dismiss", "stop"]);
  });
  it("due records are never hidden: the list of what needs him reads nothing from this folder", async () => {
    const { readFileSync } = await import("node:fs"), { join } = await import("node:path");
    for (const f of ["today/needsQueue.ts", "today/Remodel.tsx", "deliver/lanes.ts"]) expect(readFileSync(join(__dirname, "..", f), "utf8")).not.toMatch(/from "\.\.\/suggest\//);
  });
});

describe("the rule: at most one, only what was counted", () => {
  it("picks one, never a queue, and nothing with a count under two", () => {
    expect(pickOne([A, B], NONE, day(0))).toBe(A);
    expect(pickOne([{ ...A, count: 1 }], NONE, day(0))).toBeNull();
    expect(pickOne([], NONE, day(0))).toBeNull();
  });
  it("a stopped kind is never offered, and the other kind still is", () => {
    expect(pickOne([A, B], stopped(NONE, "planning"), day(0))).toBe(B);
    expect(pickOne([A], stopped(NONE, "planning"), day(0))).toBeNull();
  });
  it("a dismissed one stays away for the stated days, and a confirmed one for good", () => {
    expect(pickOne([A], { ...NONE, dismissed: { [A.id]: day(DISMISS_DAYS - 1) } }, day(0))).toBeNull();
    expect(pickOne([A], { ...NONE, dismissed: { [A.id]: day(DISMISS_DAYS + 1) } }, day(0))).toBe(A);
    expect(pickOne([A], { ...NONE, confirmed: [A.id] }, day(0))).toBeNull();
  });
  it("a weekday is offered only when every answered evening of it was heavy, with that count; a streak is a state and never a preference", () => {
    // Six answered evenings, two of them the same weekday and both underwater.
    const d = new Date(); const iso = (back: number) => todayISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back));
    const checkin = Object.fromEntries([[iso(14), "under"], [iso(7), "under"], [iso(6), "ok"], [iso(5), "ok"], [iso(4), "ok"], [iso(3), "ok"]].map(([k, mood]) => [k, { mood }]));
    const seen = seenNow({ checkin, corrections: [], now: Date.now(), today: iso(0) });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.kind).toBe("weekday");
    expect(seen[0]!.count).toBe(2);
    expect(seen[0]!.saw).toMatch(/^\w+days Run Heavy$/);
    const streak = Object.fromEntries([iso(2), iso(1), iso(0)].map((k) => [k, { mood: "under" }]));
    expect(seenNow({ checkin: streak, corrections: [], now: Date.now(), today: iso(0) })).toEqual([]);
  });
  it("a private area is never suggested about: its numbers neither lead nor count", () => {
    const now = Date.now();
    const run = (category: string) => [1, 2, 3, 4].map((d) => ({ category, deltaMin: 25, ts: now - d * 86400000 }));
    // Named by nobody as private, the area's pattern is seen.
    rememberPrivateAreas([]);
    expect(seenNow({ checkin: undefined, corrections: run("area-quiet"), now, today: todayISO() }).map((x) => x.kind)).toEqual(["planning"]);
    // Marked private, the same numbers say nothing.
    rememberPrivateAreas([{ id: "area-quiet", data: { name: "Quiet", private: true } } as never]);
    expect(seenNow({ checkin: undefined, corrections: run("area-quiet"), now, today: todayISO() })).toEqual([]);
    rememberPrivateAreas([]);
  });
  it("says its count in words", () => { expect(countWords(4)).toBe("Seen 4 Times"); });
});

// The card, in the app: real stores, his own records.
describe("the one suggestion at the seam", () => {
  let strands!: ReturnType<typeof useOptionalStrands>, profile!: ReturnType<typeof useProfile>;
  const Grab = () => { strands = useOptionalStrands(); profile = useProfile(); return null; };
  const four = (times: number) => Array.from({ length: times }, (_, i) => ({ category: "work", deltaMin: 25, ts: Date.now() - i * 3_600_000 }));
  let n = 0, user = "";
  async function open(times = 4) {
    user = `u-suggest-${++n}`;
    h.corrections = four(times);
    return render(<NotesProvider userId={user}><Grab /><SuggestionSeam /></NotesProvider>);
  }
  beforeEach(() => { localStorage.clear(); h.corrections = []; });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("with nothing counted the section is not drawn at all", async () => {
    user = `u-suggest-${++n}`;
    const { container } = render(<NotesProvider userId={user}><SuggestionSeam /></NotesProvider>);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector("#noticed")).toBeNull();
  });

  it("draws one line: what was counted, and the count", async () => {
    const { container } = await open(4);
    const line = await screen.findByText("Work Tasks Run 25 Min Long");
    expect(container.querySelectorAll("#noticed .hg-line")).toHaveLength(1);
    expect(line.closest(".hg-line")).toHaveTextContent("Seen 4 Times");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Something I Noticed");
  });

  it("the three answers are Confirm, Dismiss and Stop Suggesting This Kind, and no other", async () => {
    await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    const sheet = within(document.querySelector<HTMLElement>(".sheet-scrim")!);
    expect([...document.querySelectorAll(".sheet-scrim .row[role='button'] .conn-name")].map((e) => e.textContent)).toEqual(["Confirm", "Dismiss", "Stop Suggesting This Kind"]);
    expect(sheet.getByText("Seen 4 Times")).toBeInTheDocument();
  });

  it("Confirm makes it his own preference, in the words he saw, and it is behind the correct-me door", async () => {
    const v = await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    fireEvent.click(screen.getByText("Confirm"));
    await waitFor(async () => expect((await strands!.list()).map((s) => s.data.text)).toEqual(["Work Tasks Run 25 Min Long"]));
    await waitFor(() => expect(document.querySelector("#noticed")).toBeNull());
    expect(readMemory(user).confirmed).toHaveLength(1);
    // Scoped as observed: the one area's own corrections are its evidence, and nothing wider was written.
    expect((await strands!.list())[0]!.data.derivation).toBe("task_timing");
    v.rerender(<NotesProvider userId={user}><Grab /><WhatItRemembersPage onBack={() => {}} /></NotesProvider>);
    expect(await screen.findByText("Work Tasks Run 25 Min Long")).toBeInTheDocument();
  });

  it("Dismiss remembers nothing and takes the line away", async () => {
    await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    fireEvent.click(screen.getByText("Dismiss"));
    await waitFor(() => expect(document.querySelector("#noticed")).toBeNull());
    expect(await strands!.list()).toEqual([]);
    expect(Object.keys(readMemory(user).dismissed)).toHaveLength(1);
  });

  it("Stop Suggesting This Kind stops the kind, and he can turn it back on behind the same door", async () => {
    await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    fireEvent.click(screen.getByText("Stop Suggesting This Kind"));
    await waitFor(() => expect(readMemory(user).stopped).toEqual(["planning"]));
    expect(await strands!.list()).toEqual([]);
    cleanup();
    render(<NotesProvider userId={user}><SuggestionSeam /><WhatItRemembersPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Suggestions You Stopped");
    expect(document.querySelector("#noticed")).toBeNull();
    fireEvent.click(screen.getByText(KIND_NAME.planning));
    expect(readMemory(user).stopped).toEqual([]);
    expect(screen.queryByText("Suggestions You Stopped")).toBeNull();
  });

  // E8b (the easy-for-users list, 28 December 2026): the one offer that changes a setting of his, counted from his own approved cards,
  // and moved by nothing but his tap on its sheet.
  it("after three of his own typed events approved as written, it offers to save them without asking, and only his tap moves the tier", async () => {
    user = `u-suggest-${++n}`;
    let chat!: ReturnType<typeof useChat>;
    const Chat = () => { chat = useChat(); return null; };
    const v = render(<NotesProvider userId={user}><Chat /></NotesProvider>);
    const act = JSON.stringify({ kind: "save", plan: [{ kind: "event", title: "Dinner With Sam" }] });
    for (let i = 0; i < 3; i++) await chat.append({ role: "assistant", text: "Added", provenance: { kind: "ai", ask: { kind: "approval", state: "done", at: Date.now(), title: "Add This Event?", own: true, act } } } as never);
    const tier = () => resolvePower(readMirror<unknown>(powerKey(user))?.value, undefined).eventAdd;
    expect(tier()).toBe("ask");
    v.rerender(<NotesProvider userId={user}><Chat /><SuggestionSeam /></NotesProvider>);
    fireEvent.click(await screen.findByText("You Approve Your Own Events as Written"));
    // Drawing it and opening it changed nothing.
    expect(tier()).toBe("ask");
    expect([...document.querySelectorAll(".sheet-scrim .row[role='button'] .conn-name")].map((e) => e.textContent)).toEqual(["Save My Own Events Without Asking", "Dismiss", "Stop Suggesting This Kind"]);
    expect(within(document.querySelector<HTMLElement>(".sheet-scrim")!).getByText("3 Extra Taps")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Save My Own Events Without Asking"));
    await waitFor(() => expect(tier()).toBe("free"));
    expect(resolvePower(readMirror<unknown>(powerKey(user))?.value, undefined).eventMove).toBe("ask");
    await waitFor(() => expect(document.querySelector("#noticed")).toBeNull());
    expect(readMemory(user).confirmed).toContain("own-events-ask");
  });

  it("with Keep Learning off nothing is suggested", async () => {
    user = `u-suggest-${++n}`;
    const v = render(<NotesProvider userId={user}><Grab /></NotesProvider>);
    await profile.save({ learning: false });
    h.corrections = four(4);
    v.rerender(<NotesProvider userId={user}><Grab /><SuggestionSeam /></NotesProvider>);
    await new Promise((r) => setTimeout(r, 40));
    expect(document.querySelector("#noticed")).toBeNull();
  });

  it("another account on the same phone has none of his answers", () => {
    localStorage.setItem("haigen.suggest.v1.u-a", JSON.stringify({ stopped: ["planning"], dismissed: {}, confirmed: [] }));
    expect(readMemory("u-a").stopped).toEqual(["planning"]);
    expect(readMemory("u-b")).toEqual({ stopped: [], dismissed: {}, confirmed: [] });
  });
});
