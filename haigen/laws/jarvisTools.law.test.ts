// LAW: JARVIS's chat tools are governed by HAiGEN's freedom model.
//
// The menu is JARVIS's (six reads, three proposals); the decision is
// HAiGEN's. Held here: the roster is closed both ways, each tier means one
// class, no AI can use a tool before Dave sets its freedom, and for an AI on
// Ask HAiGEN is never looser than JARVIS's own chat law (reads free, writes
// ask with the exact content).

import { describe, it, expect } from "vitest";
import { TOOL_NAMES, TOOL_REGISTRY } from "../../jarvis-app/src/chat/tools/registry";
import { RECORD } from "../record";
import type { AI, RecordData } from "../record/types";
import { executor, registry } from "./executor";
import { decide } from "./freedom";
import { memoryLog } from "./log";
import { classOf, jarvisTools, TIER3_CLASS } from "./jarvisTools";
import { replay } from "../gate/replay";

const ai = (id: string, freedom: AI["freedom"]): AI => ({ id, name: id, aliases: [], freedom, freedomRuling: freedom ? "test.ruling" : null, evidence: [] });
const ROSTER: AI[] = [ai("ask-ai", "ask"), ai("free-ai", "free")];
const REC: RecordData = { entries: [], people: [], ais: ROSTER };

const CREATE = { text: "Call Marco" };

function harness(rec: RecordData) {
  const effects: string[] = [];
  const log = memoryLog();
  const tools = jarvisTools(async (name, input) => {
    effects.push(`${name}:${JSON.stringify(input)}`);
    return "done";
  });
  let t = 0;
  const x = executor({ tools: registry(tools), record: () => rec, log, now: () => `2026-12-08T01:00:${String(t++).padStart(2, "0")}Z` });
  return { x, log, effects, tools };
}

describe("LAW: JARVIS's chat tools under HAiGEN's laws", () => {
  it("the governed roster is exactly JARVIS's menu, nothing added, nothing missing", () => {
    expect(jarvisTools(async () => null).map((t) => t.name).sort()).toEqual([...TOOL_NAMES].sort());
  });

  it("each tier means one class: 0 is a read, 1 is a write", () => {
    for (const name of TOOL_NAMES) {
      const def = TOOL_REGISTRY[name];
      expect(classOf(def), name).toBe(def.tier === 0 ? "read" : def.tier === 1 ? "write" : classOf(def));
    }
  });

  it("a tier 3 tool must be placed as send or delete by name, or the build fails", () => {
    expect(Object.keys(TIER3_CLASS)).toEqual([]);
    expect(() => classOf({ ...TOOL_REGISTRY.create_task, tier: 3 })).toThrow(/not placed as send or delete/);
  });

  it("no real AI can use any of them until Dave sets its freedom", () => {
    for (const a of RECORD.ais) {
      expect(a.freedom).toBeNull();
      for (const name of TOOL_NAMES) expect(decide(a.id, classOf(TOOL_REGISTRY[name]), RECORD).outcome, `${a.id} ${name}`).toBe("refused");
    }
  });

  it("on Ask, HAiGEN matches JARVIS's chat law: reads run, writes become a card", () => {
    for (const name of TOOL_NAMES) {
      const want = TOOL_REGISTRY[name].tier === 0 ? "ran" : "proposed";
      expect(decide("ask-ai", classOf(TOOL_REGISTRY[name]), REC).outcome, name).toBe(want);
    }
  });

  it("on You're free, a write runs without a tap: HAiGEN's reading of the setting, NOT yet Dave's ruling (needs list)", () => {
    // JARVIS's chat law (chat-tools.reads-free-writes-ask) says writes ask. The HAiGEN order adds You're free and
    // does not say what it unlocks. This pins today's reading so a change to it is a reviewed decision.
    expect(decide("free-ai", "write", REC).outcome).toBe("ran");
  });

  it("a real create_task on Ask: a card, nothing written, then one tap writes it once, and the gate replays clean", async () => {
    const h = harness(REC);
    const r = await h.x.call("ask-ai", "create_task", CREATE);
    expect(r.outcome).toBe("proposed");
    expect(h.effects).toEqual([]);
    if (r.outcome !== "proposed") throw new Error("not proposed");
    const done = await h.x.approve(r.call, r.proposal.contentHash);
    expect(done.outcome).toBe("ran");
    expect(h.effects).toEqual([`create_task:${JSON.stringify(CREATE)}`]);
    expect((await h.x.approve(r.call, r.proposal.contentHash)).outcome).toBe("refused");
    expect(h.effects).toHaveLength(1);
    expect(replay(h.log.lines(), registry(h.tools), [ROSTER]).findings).toEqual([]);
  });

  it("JARVIS's own input check holds in HAiGEN: an extra field is refused and nothing runs", async () => {
    const h = harness(REC);
    const r = await h.x.call("free-ai", "create_task", { ...CREATE, run_query: "drop table" });
    expect(r.outcome).toBe("refused");
    expect(h.effects).toEqual([]);
    expect(h.log.lines().at(-1)?.decision?.reasons.join(" ") ?? "").toMatch(/run_query/);
  });
});
