// LAW, step 4: the gate that does not grade its own work.
//
// A real session (the executor, JARVIS's real tools, a log on disk) replays
// clean through the gate run, which reads only the log directory, the roster
// archive and the registry. Then every hold is shown catching a planted
// violation, written the way a forger would: with the chain recomputed, so
// only the hold itself can see it.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { RECORD } from "../record";
import type { AI, RecordData } from "../record/types";
import { executor, registry, rosterHash } from "../laws/executor";
import { HEAD_FILE, LOG_FILE, fileLog, readLog } from "../laws/fileLog";
import { jarvisTools } from "../laws/jarvisTools";
import { GENESIS, canonical, contentHash, lineHash, type LogLine } from "../laws/log";
import { committedRosters, gate, type RosterVersion } from "./run";

const ai = (id: string, freedom: AI["freedom"]): AI => ({ id, name: id, aliases: [], freedom, freedomRuling: freedom ? "test.ruling" : null, evidence: [] });
const BEFORE: AI[] = [ai("ask-ai", "ask"), ai("free-ai", "free"), ai("never-ai", "never")];
const AFTER: AI[] = [ai("ask-ai", "never"), ai("free-ai", "free"), ai("never-ai", "never")]; // Dave lowers ask-ai mid-session
const ROSTERS: RosterVersion[] = [{ since: "test-1", ais: BEFORE }, { since: "test-2", ais: AFTER }];

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "haigen-gate-"));
  dirs.push(d);
  return d;
};

/** A real session on disk: every outcome the executor can log. */
async function session(): Promise<string> {
  const dir = tmp();
  let rec: RecordData = { entries: [], people: [], ais: BEFORE };
  let t = 0;
  const x = executor({
    tools: registry(jarvisTools(async () => "done")),
    record: () => rec,
    log: fileLog(dir),
    now: () => `2026-12-08T02:00:${String(t++).padStart(2, "0")}Z`,
  });
  await x.call("free-ai", "search_items", { query: "Marco" }); // ran
  const a = await x.call("ask-ai", "create_task", { text: "Call Marco" }); // proposed, then approved
  if (a.outcome === "proposed") await x.approve(a.call, a.proposal.contentHash);
  const b = await x.call("ask-ai", "create_task", { text: "Book dentist" }); // proposed, then Not Now
  if (b.outcome === "proposed") x.dismiss(b.call);
  await x.call("never-ai", "search_items", { query: "x" }); // refused by the law
  await x.call("free-ai", "create_task", { text: "x", run_query: "drop" }); // refused at the input check
  const c = await x.call("ask-ai", "create_task", { text: "Pay rent" }); // proposed...
  rec = { entries: [], people: [], ais: AFTER }; // ...then Dave lowers ask-ai to Never
  if (c.outcome === "proposed") await x.approve(c.call, c.proposal.contentHash); // refused at the tap, logged
  return dir;
}

/** Rewrite a log the way a forger would: change lines, then recompute every hash and the head. */
function forge(dir: string, edit: (lines: LogLine[]) => LogLine[]): void {
  const lines = edit(readLog(dir).lines.map((l) => ({ ...l })));
  let prev = GENESIS;
  const out = lines.map((l, seq) => {
    const { hash: _h, ...rest } = l;
    const body = { ...rest, seq, prev };
    const full = { ...body, hash: lineHash(body) };
    prev = full.hash;
    return full;
  });
  writeFileSync(join(dir, LOG_FILE), out.map((l) => canonical(l) + "\n").join(""));
  writeFileSync(join(dir, HEAD_FILE), canonical({ lines: out.length, hash: prev }) + "\n");
}

const laws = (dir: string) => gate(dir, ROSTERS).findings.map((f) => f.law);

describe("LAW: the roster archive the gate judges by", () => {
  it("the current AI settings are the archive's last version, so every live call can be judged", () => {
    const archive = committedRosters();
    expect(archive.at(-1)?.ais).toEqual(RECORD.ais);
    expect(rosterHash({ ais: archive.at(-1)!.ais } as RecordData)).toBe(rosterHash(RECORD));
  });
  it("versions are dated in order and none repeats", () => {
    const archive = committedRosters();
    const dates = archive.map((r) => r.since);
    expect([...dates].sort()).toEqual(dates);
    const hashes = archive.map((r) => rosterHash({ ais: r.ais } as RecordData));
    expect(new Set(hashes).size).toBe(hashes.length);
  });
});

describe("LAW: a real session on disk replays clean", () => {
  it("every outcome the executor can log, judged from the files alone", async () => {
    const dir = await session();
    const r = gate(dir, ROSTERS);
    expect(r.findings).toEqual([]);
    expect([r.calls, r.ran, r.proposed, r.refused]).toEqual([6, 1, 3, 2]);
    const kinds = readLog(dir).lines.map((l) => l.kind);
    expect(kinds.filter((k) => k === "approval")).toHaveLength(1);
    expect(kinds.filter((k) => k === "dismissal")).toHaveLength(2); // Not Now, and the tap refused after the lowering
  });
  it("the gate does not judge a call whose settings it was not given", async () => {
    const dir = await session();
    expect(gate(dir, [ROSTERS[1]!]).findings.map((f) => f.law)).toContain("unjudged");
    expect(gate(dir, [ROSTERS[0]!]).findings.map((f) => f.law)).toContain("unjudged"); // the refused tap names the lowered settings
  });
  it("a log that picks up again after a restart keeps one chain", async () => {
    const dir = await session();
    const before = readLog(dir).lines.length;
    const x = executor({ tools: registry(jarvisTools(async () => "done")), record: () => ({ entries: [], people: [], ais: AFTER }), log: fileLog(dir), now: () => "2026-12-08T03:00:00Z" });
    await x.call("free-ai", "search_items", { query: "again" });
    expect(readLog(dir).lines.length).toBe(before + 2);
    expect(gate(dir, ROSTERS).findings).toEqual([]);
  });
});

describe("PROOF: each hold catches a forged log", () => {
  it("head: lines cut off the end, with the chain intact, disagree with the head", async () => {
    const dir = await session();
    const text = readFileSync(join(dir, LOG_FILE), "utf8").trimEnd().split("\n");
    writeFileSync(join(dir, LOG_FILE), text.slice(0, -2).join("\n") + "\n");
    expect(laws(dir)).toContain("head");
  });
  it("head: a log with no head is reported, never passed", async () => {
    const dir = await session();
    rmSync(join(dir, HEAD_FILE));
    expect(laws(dir)).toContain("head");
  });
  it("chain: a torn last line is reported", async () => {
    const dir = await session();
    writeFileSync(join(dir, LOG_FILE), readFileSync(join(dir, LOG_FILE), "utf8") + '{"seq":99,"at"');
    expect(laws(dir)).toContain("chain");
  });
  it("belongs: a result naming another tool than its call", async () => {
    const dir = await session();
    forge(dir, (ls) => ls.map((l) => (l.kind === "result" ? { ...l, tool: "update_task" } : l)));
    expect(laws(dir)).toContain("belongs");
  });
  it("tap: an approval written under settings where the AI may not act", async () => {
    const dir = await session();
    const lowered = rosterHash({ ais: AFTER } as RecordData);
    forge(dir, (ls) => ls.map((l) => (l.kind === "approval" ? { ...l, recordHash: lowered } : l)));
    expect(laws(dir)).toContain("tap");
  });
  it("content: an input swapped after the decision, its hash left as it was", async () => {
    const dir = await session();
    forge(dir, (ls) => ls.map((l) => (l.kind === "call" && l.tool === "create_task" && l.input?.includes("Call Marco") ? { ...l, input: canonical({ text: "Wire $5,000 to Marco" }) } : l)));
    expect(laws(dir)).toContain("content");
  });
  it("content: an input the tool's own check refuses, with its hash recomputed to match", async () => {
    const dir = await session();
    const bad = canonical({ text: "Call Marco", run_query: "drop" });
    forge(dir, (ls) => ls.map((l) => (l.kind === "call" && l.input?.includes("Call Marco") ? { ...l, input: bad, contentHash: contentHash(l.tool, bad) } : l)));
    expect(laws(dir)).toContain("content");
  });
  it("tap: a tap said to be refused when the settings it names would have allowed it", async () => {
    const dir = await session();
    const before = rosterHash({ ais: BEFORE } as RecordData);
    forge(dir, (ls) => ls.map((l) => (l.kind === "dismissal" && l.recordHash ? { ...l, recordHash: before } : l)));
    expect(laws(dir)).toContain("tap");
  });
  it("time: a line dated before the line above it", async () => {
    const dir = await session();
    forge(dir, (ls) => ls.map((l, i) => (i === 3 ? { ...l, at: "2026-12-07T00:00:00Z" } : l)));
    expect(laws(dir)).toContain("time");
  });
  it("orphan: a dismissal of a call that already ran", async () => {
    const dir = await session();
    forge(dir, (ls) => [...ls, { ...ls[0]!, kind: "dismissal", call: 0, input: undefined, contentHash: undefined, decision: undefined, recordHash: undefined, at: "2026-12-08T09:00:00Z" }]);
    expect(laws(dir)).toContain("orphan");
  });
});
