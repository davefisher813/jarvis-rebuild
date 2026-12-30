// LAW (Settings B, Dave 25 December 2026): a switch that says the AI may not read something really stops the reading.
//   1. Every model call in the app says which of his things it is about, so a new feature cannot read a closed kind by forgetting to say so.
//   2. A closed kind is refused on the phone before a request is made, and again in the proxy against the stored profile.
//   3. No file hands the AI a list it did not take through forAI.
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { READS_MOVED, SEE_KEYS, closedRead, mayRead, readOffMessage } from "../ai/aiGate";
import { AIService } from "../ai/AIService";
import { readsStamp, setAIReads } from "../ai/levelStore";

afterEach(() => setAIReads(undefined));

const SRC = join(__dirname, "..");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "laws" || n === "bench" || n === "test" ? [] : files(p);
    return /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}
/** The text of a call from its opening bracket to the one that closes it. */
function callAt(src: string, open: number): string {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open);
}

describe("law: what the AI may read", () => {
  it("every model call says what it reads", () => {
    const silent: string[] = [];
    let seen = 0;
    for (const f of files(SRC)) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\b(?:ai|briefAI)\.(?:complete|completeTurn)\(/g)) {
        const call = callAt(src, m.index! + m[0].length - 1);
        // A mention in a comment is not a call.
        const line = src.slice(src.lastIndexOf("\n", m.index!) + 1, m.index!);
        if (/^\s*(\/\/|\*)/.test(line) || line.includes("//")) continue;
        seen++;
        if (!/reads:/.test(call)) silent.push(f.slice(SRC.length + 1) + ": " + call.slice(0, 90).replace(/\s+/g, " "));
      }
    }
    expect(silent).toEqual([]);
    expect(seen).toBeGreaterThan(30);
  });

  it("nothing else in the app talks to the model", () => {
    const others = files(SRC).filter((f) => /["'`]\/api\/ai["'`]/.test(readFileSync(f, "utf8"))).map((f) => f.slice(SRC.length + 1));
    // The one other caller turns his own spoken words into text and carries nothing of his with it.
    expect(others).toEqual(["ai/AIService.ts", "speech/transcribeClient.ts"]);
  });

  it("a closed kind never reaches the network, and every other call still goes", async () => {
    for (const k of SEE_KEYS) {
      let sent = 0;
      const svc = new AIService({ available: true, fetchImpl: (async () => { sent++; return new Response("{}"); }) as typeof fetch });
      setAIReads({ [k]: false });
      await expect(svc.complete([{ role: "user", content: "hi" }], undefined, { reads: [k] })).rejects.toThrow(readOffMessage(k));
      expect(sent).toBe(0);
      await svc.complete([{ role: "user", content: "hi" }], undefined, { reads: SEE_KEYS.filter((x) => x !== k) });
      await svc.complete([{ role: "user", content: "hi" }], undefined, { reads: [] });
      expect(sent).toBe(2);
    }
  });

  it("one closed while a call was being put together stops that call, and only that one", async () => {
    let sent = 0;
    const svc = new AIService({ available: true, fetchImpl: (async () => { sent++; return new Response("{}"); }) as typeof fetch });
    const before = readsStamp();
    setAIReads({ email: false });
    await expect(svc.complete([{ role: "user", content: "hi" }], undefined, { reads: [], asOf: before })).rejects.toThrow(READS_MOVED);
    await expect(svc.completeTurn([{ role: "user", content: "hi" }], undefined, { tools: ["search_items"], reads: [], asOf: before })).rejects.toThrow(READS_MOVED);
    expect(sent).toBe(0);
    const now = readsStamp();
    setAIReads({ email: false }); setAIReads({}); // the same said again, and one opened: neither is a closing
    await svc.complete([{ role: "user", content: "hi" }], undefined, { reads: [], asOf: now });
    expect(sent).toBe(1);
  });

  it("every call built from what is gathered about him carries when the gathering began", () => {
    // The conversation gathers once a turn. It was twice until 26 December 2026: a picture was looked at by a call of its own, and now it goes with his words.
    for (const [f, n] of [["chat/ChatFlow.tsx", 1], ["today/TodaySuggestions.tsx", 1], ["paste/smartPaste.ts", 1], ["today/TodayFlow.tsx", 1], ["schedule/ScheduleFlow.tsx", 1]] as const)
      expect(readFileSync(join(SRC, f), "utf8").match(/asOf = readsStamp\(\)/g)?.length, f).toBe(n);
  });

  it("the proxy holds the same line against the stored profile", () => {
    const proxy = readFileSync(join(SRC, "..", "api", "ai.ts"), "utf8");
    expect(proxy).toContain("reads = readsOf(rows[0]?.data);");
    expect(proxy).toContain("closedRead(reads, wants)");
    // Before admission: nothing is spent on a call that is refused.
    expect(proxy.indexOf('code: "AI_READ_OFF"')).toBeGreaterThan(0);
    expect(proxy.indexOf('code: "AI_READ_OFF"')).toBeLessThan(proxy.indexOf("process.env.AI_GLOBAL_PER_DAY"));
  });

  it("only a plain no closes a kind; an account from before the switches keeps what it had", () => {
    for (const k of SEE_KEYS) {
      expect(mayRead(undefined, k)).toBe(true);
      expect(mayRead({}, k)).toBe(true);
      expect(mayRead({ [k]: false }, k)).toBe(false);
    }
    expect(closedRead({ money: false }, ["tasks", "money"])).toBe("money");
    expect(closedRead({ money: false }, [])).toBeNull();
  });

  it("the prompt's own gather and the chat's lookups go through the one door", () => {
    for (const f of ["ai/useAIContext.ts", "chat/tools/readTools.ts"]) {
      const src = readFileSync(join(SRC, f), "utf8");
      expect(src).toContain("forAI(");
      expect(src).not.toMatch(/\bwithoutPrivate\(/);
    }
  });
});
