import { describe, it, expect, vi } from "vitest";
import { MAX_CONTINUES, citedRefs, joinParts, runToolTurn, type TurnDeps } from "./turn";
import { MAX_CALLS_PER_TURN, MAX_STEPS, type Outcome, type ToolContext, type ToolImpl } from "./dispatcher";
import { WRAP_UP } from "./toolPrompt";
import type { AIBlock, AIMessage, AITurn, OnWords } from "../../ai/AIService";
import type { ToolCall } from "./wire";

// ONE TURN OF THE CHAT WITH TOOLS (chat box order, 2026-10-24): the model is asked, the dispatcher runs what it asks for, the results go
// back, and a ceiling in code ends it. Scripted model, real dispatcher.

const NOW = new Date("2026-10-26T15:00:00Z");
const ctx = (): ToolContext => ({ seen: new Set(), now: NOW });
const c = (n: number, name = "search_items", input: Record<string, unknown> = { query: "plumber" }): ToolCall => ({ id: `toolu_${String(n).padStart(8, "0")}`, name: name as ToolCall["name"], input });
const say = (text: string): AITurn => ({ text, toolCalls: [], stop: "end_turn" });
const ask = (calls: ToolCall[], text = ""): AITurn => ({ text, toolCalls: calls, stop: "tool_use" });
const HISTORY: AIMessage[] = [{ role: "user", content: "Is the plumber booked?" }];

const search: ToolImpl = async () => ({ data: { items: [{ ref: "task:t1", title: "Call the plumber" }] }, refs: [{ kind: "task", id: "t1", label: "Call the plumber" }] });

function script(turns: AITurn[]) {
  const seen: AIMessage[][] = [];
  let i = 0;
  const step = vi.fn(async (messages: AIMessage[]) => { seen.push(structuredClone(messages)); return turns[Math.min(i++, turns.length - 1)]!; });
  return { step, seen };
}
function deps(step: TurnDeps["step"], over: Partial<TurnDeps> = {}): TurnDeps {
  return { step, dispatch: { impls: { search_items: search }, ctx: ctx() }, ...over };
}
const blocks = (m: AIMessage): AIBlock[] => (typeof m.content === "string" ? [] : m.content);

describe("runToolTurn", () => {
  it("an answer with no lookups is one step, and nothing is dispatched", async () => {
    const { step } = script([say("Yes, Friday at nine.")]);
    const r = await runToolTurn(HISTORY, deps(step));
    expect(r).toMatchObject({ text: "Yes, Friday at nine.", steps: 1, ended: "answered", outcomes: [] });
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("carries a lookup round: the model's own calls go back as it asked, with the dispatcher's results beside them", async () => {
    const { step, seen } = script([ask([c(1)], "Let me check."), say("Call the plumber is open.")]);
    const r = await runToolTurn(HISTORY, deps(step));
    expect(r).toMatchObject({ text: "Call the plumber is open.", steps: 2, ended: "answered" });
    expect(r.outcomes).toHaveLength(1);
    expect(r.outcomes[0]).toMatchObject({ state: "ran", call: { name: "search_items" } });

    const second = seen[1]!;
    expect(second[0]).toEqual(HISTORY[0]);
    expect(second[1]).toEqual({
      role: "assistant",
      content: [
        { type: "text", text: "Let me check." },
        { type: "tool_use", id: "toolu_00000001", name: "search_items", input: { query: "plumber" } },
      ],
    });
    const results = blocks(second[2]!);
    expect(second[2]!.role).toBe("user");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ type: "tool_result", tool_use_id: "toolu_00000001" });
    expect((results[0] as { content: string }).content).toContain("Call the plumber");
    expect(results[0]).not.toHaveProperty("is_error");
  });

  // 26 December 2026: a model that thinks takes its turn back exactly as it left it, or starts over.
  it("a turn that came with what the model left itself goes back whole, in its own order", async () => {
    const raw = [{ type: "thinking" as const, thinking: "", signature: "sealed" }, { type: "text" as const, text: "Let me check." }, { type: "tool_use" as const, ...c(1) }];
    const { step, seen } = script([{ ...ask([c(1)], "Let me check."), raw }, say("Done.")]);
    await runToolTurn(HISTORY, deps(step));
    expect(seen[1]![1]).toEqual({ role: "assistant", content: raw });
  });

  it("what it asked to open goes back inside the result, behind its words", async () => {
    const picture: AIBlock = { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } };
    const open: ToolImpl = async () => ({ data: { pictures: 1 }, refs: [], shown: [picture] });
    const { step, seen } = script([ask([c(1, "read_document", { ref: "note:n1" })]), say("It says closed.")]);
    await runToolTurn(HISTORY, { step, dispatch: { impls: { read_document: open }, ctx: { ...ctx(), seen: new Set(["note:n1"]) } } });
    const result = blocks(seen[1]![2]!)[0] as { type: string; content: unknown };
    expect(result.type).toBe("tool_result");
    expect(result.content).toEqual([{ type: "text", text: expect.stringContaining("pictures") }, picture]);
  });

  it("the last step is told it is the last, so it answers in words", async () => {
    const { step } = script(Array.from({ length: MAX_STEPS }, (_, i) => ask([c(i)])));
    await runToolTurn(HISTORY, deps(step));
    expect(step.mock.calls.map((x) => (x as unknown[])[1])).toEqual([...Array.from({ length: MAX_STEPS - 1 }, () => false), true]);
  });

  it("sends no empty text block when the model said nothing before its calls (the provider refuses one)", async () => {
    const { step, seen } = script([ask([c(1)]), say("ok")]);
    await runToolTurn(HISTORY, deps(step));
    const assistant = blocks(seen[1]![1]!);
    expect(assistant.map((b) => b.type)).toEqual(["tool_use"]);
  });

  it("answers each call of a step, in order, in one message", async () => {
    const { step, seen } = script([ask([c(1), c(2, "search_items", { query: "taxes" })]), say("done")]);
    await runToolTurn(HISTORY, deps(step));
    const results = blocks(seen[1]![2]!) as { tool_use_id: string }[];
    expect(results.map((b) => b.tool_use_id)).toEqual(["toolu_00000001", "toolu_00000002"]);
  });

  it("a refusal goes back as an error result and the turn carries on", async () => {
    const { step, seen } = script([ask([c(1, "run_query", {})]), say("I could not run that.")]);
    const r = await runToolTurn(HISTORY, deps(step));
    expect(r.outcomes[0]).toMatchObject({ state: "refused", code: "unknown_tool" });
    expect(blocks(seen[1]![2]!)[0]).toMatchObject({ type: "tool_result", is_error: true });
    expect(r.ended).toBe("answered");
  });

  it("says what is being looked at while each call runs, and nothing when the turn is over", async () => {
    const lines: (string | null)[] = [];
    const { step } = script([ask([c(1), c(2, "get_schedule", { from: "2026-10-26", to: "2026-10-26" })]), say("done")]);
    await runToolTurn(HISTORY, deps(step, { working: (l) => lines.push(l), dispatch: { impls: { search_items: search, get_schedule: async () => ({ data: {} }) }, ctx: ctx() } }));
    expect(lines).toEqual(["Searching your records", "Checking your schedule", null]);
  });

  it("clears the working line even when the model step fails", async () => {
    const lines: (string | null)[] = [];
    const step = vi.fn(async () => { throw new Error("boom"); });
    await expect(runToolTurn(HISTORY, deps(step, { working: (l) => lines.push(l) }))).rejects.toThrow("boom");
    expect(lines).toEqual([null]);
  });

  it("an empty finish is its own ending, not an answer", async () => {
    const { step } = script([say("   ")]);
    expect(await runToolTurn(HISTORY, deps(step))).toMatchObject({ text: "", ended: "empty" });
  });

  it("does not change the history it was given", async () => {
    const { step } = script([ask([c(1)]), say("ok")]);
    const h = structuredClone(HISTORY);
    await runToolTurn(h, deps(step));
    expect(h).toEqual(HISTORY);
  });
});

describe("the ceiling is in code", () => {
  it("a model that never stops asking is ended at MAX_STEPS, and the last step is never answered with results", async () => {
    const { step, seen } = script([ask([c(1)])]);
    const r = await runToolTurn(HISTORY, deps(step));
    expect(r.ended).toBe("cap");
    expect(step).toHaveBeenCalledTimes(MAX_STEPS);
    expect(r.steps).toBe(MAX_STEPS);
    // The dispatcher ran the calls of every step but the last: nothing it asked for on the last step is run.
    expect(r.outcomes).toHaveLength(MAX_STEPS - 1);
    expect(seen).toHaveLength(MAX_STEPS);
  });

  it("tells the model, with the last results, that no more lookups are coming", async () => {
    const { step, seen } = script([ask([c(1)])]);
    await runToolTurn(HISTORY, deps(step));
    const beforeLast = seen[MAX_STEPS - 1]!;
    const lastUser = blocks(beforeLast[beforeLast.length - 1]!);
    expect(lastUser[lastUser.length - 1]).toEqual({ type: "text", text: WRAP_UP });
    // And only then: the message before that carries results alone.
    const earlier = seen[MAX_STEPS - 2]!;
    expect(blocks(earlier[earlier.length - 1]!).some((b) => b.type === "text")).toBe(false);
  });

  it("caps the calls a whole turn may run, across steps: the rest come back refused", async () => {
    const four = [c(1), c(2), c(3), c(4)];
    // Four at a step, for as many steps as pass the ceiling.
    const { step } = script([...Array.from({ length: Math.ceil(MAX_CALLS_PER_TURN / 4) + 1 }, (_, s) => ask(four.map((_x, i) => c(10 * (s + 1) + i)))), say("done")]);
    const r = await runToolTurn(HISTORY, deps(step));
    const ran = r.outcomes.filter((o) => o.state === "ran");
    expect(ran).toHaveLength(MAX_CALLS_PER_TURN);
    expect(r.outcomes.filter((o) => o.code === "cap").length).toBeGreaterThan(0);
  });

  it("will not let a caller raise the ceiling", async () => {
    const { step } = script([ask([c(1)])]);
    await runToolTurn(HISTORY, deps(step, { maxSteps: 99 }));
    expect(step).toHaveBeenCalledTimes(MAX_STEPS);
  });

  it("a lower ceiling is honoured", async () => {
    const { step } = script([ask([c(1)])]);
    const r = await runToolTurn(HISTORY, deps(step, { maxSteps: 2 }));
    expect(step).toHaveBeenCalledTimes(2);
    expect(r.ended).toBe("cap");
  });
});

describe("an answer longer than one reply comes back whole", () => {
  const part = (text: string): AITurn => ({ text, toolCalls: [], stop: "max_tokens" });

  it("asks for the rest and joins it, a word cut in half written once", async () => {
    const { step, seen } = script([part("The plan has three pa"), part("parts. First, call the plu"), say("plumber.\n\nThen rest.")]);
    const r = await runToolTurn(HISTORY, deps(step));
    expect(r).toEqual({ text: "The plan has three parts. First, call the plumber.\n\nThen rest.", outcomes: [], steps: 1, ended: "answered" });
    // Each request ends on his side, carries the answer so far once, and never a word nobody finished.
    expect(seen[2]!.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(seen[2]![1]!.content).toBe("The plan has three parts. First, call the");
  });

  it("a long answer rebuilt from cuts at every place is the same answer", async () => {
    const whole = "Monday:\n\n- Squat, 5 x 5\n- Bench press\n\n    indented code here\n\nHe had had enough. " + Array.from({ length: 40 }, (_, i) => `word${i}`).join(" ") + ".";
    for (let at = 12; at < whole.length - 1; at++) {
      let sent = 0;
      const step = async (messages: AIMessage[]): Promise<AITurn> => {
        if (sent++ === 0) return part(whole.slice(0, at));
        const so = messages[1]!.content as string;
        expect(whole.startsWith(so)).toBe(true);
        return say(whole.slice(so.length).trimStart());
      };
      const got = (await runToolTurn(HISTORY, deps(step))).text;
      expect(got, `cut at ${at}`).toBe(whole);
    }
  });

  it("drops what the model says twice at the seam, and keeps what the answer repeats itself", () => {
    expect(joinParts("call the plumber and then ", "and then the bank")).toBe("call the plumber and then the bank");
    expect(joinParts("He had ", "had enough", "had")).toBe("He had had enough");
    expect(joinParts("one two ", "two three", "thr")).toBe("one two three");
    expect(joinParts("  }\n  ", "}\n}")).toBe("  }\n  }\n}");
    expect(joinParts("https://x.test/abcdefghijk", "abcdefghijklm")).toBe("https://x.test/abcdefghijklm");
    expect(joinParts("今日の予定は三つ", "あります")).toBe("今日の予定は三つあります");
  });

  it("stops after four, and says it is still short", async () => {
    let n = 0;
    const step = vi.fn(async () => part(`${n ? "end " : ""}a${n} b${n++} end `));
    const r = await runToolTurn(HISTORY, deps(step));
    expect(step).toHaveBeenCalledTimes(1 + MAX_CONTINUES);
    expect(r).toMatchObject({ ended: "answered", cut: true, steps: 1 });
    expect(r.text).toBe("a0 b0 end a1 b1 end a2 b2 end a3 b3 end a4 b4 end");
  });

  it("does not spend a lookup: every step is still there after a long answer's parts", async () => {
    let n = 0;
    const step = vi.fn(async () => (n++ === 0 ? part("Let me look at ") : ask([c(n)], "everything")));
    const r = await runToolTurn(HISTORY, deps(step));
    expect(step).toHaveBeenCalledTimes(MAX_STEPS + 1);
    expect(r.outcomes).toHaveLength(MAX_STEPS - 1);
  });

  it("a long answer that then looks something up keeps its words, and its call runs", async () => {
    const { step } = script([part("Here is the whole plan, up "), ask([c(1)], "up to the end."), say("The plumber is open.")]);
    const r = await runToolTurn(HISTORY, deps(step));
    expect(r.text).toBe("Here is the whole plan, up to the end.\n\nThe plumber is open.");
    expect(r.outcomes).toHaveLength(1);
  });

  it("a part that fails keeps what was written; his Stop ends the turn; nothing is asked twice", async () => {
    const fails = (e: unknown) => { let n = 0; return vi.fn(async () => { if (n++ === 0) return part("The first half is he"); throw e; }); };
    const down = fails(new Error("503"));
    expect(await runToolTurn(HISTORY, deps(down))).toMatchObject({ text: "The first half is he", ended: "answered", cut: true });
    expect(down).toHaveBeenCalledTimes(2);
    await expect(runToolTurn(HISTORY, deps(fails(new DOMException("stop", "AbortError"))))).rejects.toThrow("stop");
  });

  it("a finished answer is never asked to go on", async () => {
    const { step } = script([say("Done.")]);
    await runToolTurn(HISTORY, deps(step));
    expect(step).toHaveBeenCalledTimes(1);
  });
});

describe("citedRefs: sources are the records the answer names", () => {
  const o = (refs: { kind: string; id: string; label: string }[]): Outcome => ({ call: c(1), state: "ran", content: "{}", isError: false, refs });
  const refs = [
    { kind: "task", id: "t1", label: "Call the plumber" },
    { kind: "event", id: "e1", label: "Plumber visit" },
    { kind: "note", id: "n1", label: "House notes" },
  ];

  it("keeps a record whose title the answer uses, and drops one it merely came across", () => {
    expect(citedRefs("You have Call the plumber open, due Friday.", [o(refs)])).toEqual([refs[0]]);
  });

  it("matches without caring about case", () => {
    expect(citedRefs("see PLUMBER VISIT on Thursday", [o(refs)])).toEqual([refs[1]]);
  });

  it("names nothing when the answer names nothing", () => {
    expect(citedRefs("Nothing is booked.", [o(refs)])).toEqual([]);
  });

  it("lists each record once, across calls, and at most four", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ kind: "task", id: `t${i}`, label: `Task number ${i}` }));
    const text = many.map((m) => m.label).join(", ");
    expect(citedRefs(text, [o(many), o(many)])).toHaveLength(4);
    expect(citedRefs("Call the plumber", [o(refs), o(refs)])).toHaveLength(1);
  });

  it("recognises a title that was clipped with an ellipsis when it was returned", () => {
    expect(citedRefs("The long planning thing is due", [o([{ kind: "task", id: "t9", label: "The long planning thing…" }])])).toHaveLength(1);
  });
});

// AS IT IS WRITTEN (line 19 of his list of 26 December 2026). The turn hands on the ANSWER's words so far. A scripted model that speaks a
// piece at a time; what `writing` was told is the whole record.
describe("the answer's words as they are written", () => {
  /** A step that says its text in the given pieces before it resolves. */
  const speaks = (turn: AITurn, pieces: string[], calling = false) => async (words?: OnWords): Promise<AITurn> => {
    let soFar = "";
    for (const p of pieces) { soFar += p; words?.(soFar); }
    if (calling) words?.(soFar, true);
    return turn;
  };
  function live(steps: ((words?: OnWords) => Promise<AITurn>)[]) {
    const told: string[] = [], counts: number[] = [];
    let i = 0;
    const step = vi.fn((_m: AIMessage[], _last?: boolean, words?: OnWords) => steps[Math.min(i++, steps.length - 1)]!(words));
    return { step, told, counts, writing: (soFar: string, outcomes: readonly Outcome[]) => { told.push(soFar); counts.push(outcomes.length); } };
  }

  it("a step is only asked to say its words as they come when somebody is listening", async () => {
    const l = live([speaks(say("Yes."), [])]);
    await runToolTurn(HISTORY, deps(l.step));
    expect(l.step.mock.calls[0]![2]).toBeUndefined();
    await runToolTurn(HISTORY, deps(l.step, { writing: l.writing }));
    expect(typeof l.step.mock.calls[1]![2]).toBe("function");
  });

  it("tells the words in order, and the turn's answer is the whole of them", async () => {
    const l = live([speaks(say(" Yes. Friday at nine."), [" Yes.", " Friday", " at nine."])]);
    const r = await runToolTurn(HISTORY, deps(l.step, { writing: l.writing }));
    expect(l.told).toEqual(["Yes.", "Yes. Friday", "Yes. Friday at nine."]);
    expect(r.text).toBe("Yes. Friday at nine.");
  });

  it("the words of a step that goes on to ask for a tool are taken back: they are not the answer", async () => {
    const l = live([
      speaks(ask([c(1)], "Let me check. One moment."), ["Let me check.", " One moment."], true),
      speaks(say("Call the plumber is open."), ["Call the plumber", " is open."]),
    ]);
    const r = await runToolTurn(HISTORY, deps(l.step, { writing: l.writing }));
    expect(l.told).toEqual(["Let me check.", "Let me check. One moment.", "", "", "Call the plumber", "Call the plumber is open."]);
    // The last step's words are told with what the turn had done by then, so they can be judged as the whole answer will be.
    expect(l.counts.slice(-2)).toEqual([1, 1]);
    expect(r.text).toBe("Call the plumber is open.");
  });

  it("a long answer in parts: each part is told joined to the ones before it, the way it is kept", async () => {
    const part = (text: string, stop: string): AITurn => ({ text, toolCalls: [], stop });
    const l = live([
      speaks(part("The first half of the ans", "max_tokens"), ["The first half ", "of the ans"]),
      speaks(part("answer, and the rest.", "end_turn"), ["answer, ", "and the rest."]),
    ]);
    const r = await runToolTurn(HISTORY, deps(l.step, { writing: l.writing }));
    expect(r.text).toBe("The first half of the answer, and the rest.");
    expect(l.told.at(-1)).toBe(r.text);
    // Nothing told on the way was ever anything but the start of the answer that was kept.
    for (const t of l.told) expect(r.text.startsWith(t), t).toBe(true);
  });

  it("one that declined after it had begun: its words are taken back", async () => {
    const l = live([speaks({ text: "", toolCalls: [], stop: "refusal" }, ["Well, "])]);
    await runToolTurn(HISTORY, deps(l.step, { writing: l.writing }));
    expect(l.told).toEqual(["Well, ", ""]);
  });
});
