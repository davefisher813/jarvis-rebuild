// The gate as its own run: reads a log directory, the committed roster archive
// and the tool registry, and nothing else. Not the executor, not a report.
//
//   npx tsx gate/run.ts <log dir>
//
// Exit 0 only when the log is whole and every line holds; the report is printed either way.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AI } from "../record/types.ts";
import { registry } from "../laws/executor.ts";
import { jarvisTools } from "../laws/jarvisTools.ts";
import { readLog } from "../laws/fileLog.ts";
import { replay, type GateReport } from "./replay.ts";

export interface RosterVersion {
  since: string;
  ais: AI[];
}

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROSTERS_PATH = join(HERE, "../record/entries/rosters.json");

export const committedRosters = (): RosterVersion[] => JSON.parse(readFileSync(ROSTERS_PATH, "utf8")) as RosterVersion[];

/** The gate never runs a tool: the registry it judges by carries effects that refuse. */
export const judgingTools = () =>
  registry(jarvisTools(async (name) => { throw new Error(`the gate never runs ${name}`); }));

export function gate(dir: string, rosters: RosterVersion[] = committedRosters()): GateReport & { torn: string | null; headless: boolean } {
  const { lines, torn, head } = readLog(dir);
  const report = replay(lines, judgingTools(), rosters.map((r) => r.ais), head ?? undefined);
  if (torn !== null) report.findings.push({ seq: lines.length, law: "chain", detail: "the log ends in a torn line" });
  if (!head) report.findings.push({ seq: lines.length, law: "head", detail: "the log has no head beside it: a cut tail could not be seen" });
  return { ...report, torn, headless: !head };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("usage: gate/run.ts <log dir>");
    process.exit(2);
  }
  const r = gate(dir);
  console.log(`${r.lines} lines, ${r.calls} calls: ${r.ran} ran, ${r.proposed} proposed, ${r.refused} refused`);
  for (const f of r.findings) console.log(`  ${f.law} at line ${f.seq}: ${f.detail}`);
  console.log(r.findings.length ? `GATE: ${r.findings.length} finding(s)` : "GATE: clean");
  process.exit(r.findings.length ? 1 : 0);
}
