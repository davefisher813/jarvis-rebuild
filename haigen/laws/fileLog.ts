// The action log on disk: one canonical JSON line per entry (log.jsonl), and
// beside it the head (head.json: how many lines, and the last hash), rewritten
// on every append. The two are kept apart so that cutting lines off the end of
// the log, which leaves the hash chain intact, still disagrees with the head.
// The gate (gate/replay.ts) reads both; it never trusts the writer.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LogHead } from "../gate/replay";
import { GENESIS, canonical, lineHash, type ActionLog, type LogLine } from "./log";

export const LOG_FILE = "log.jsonl";
export const HEAD_FILE = "head.json";

export interface ReadLog {
  lines: LogLine[];
  /** A last line that is not whole JSON (a write cut short). Reported, never repaired. */
  torn: string | null;
  head: LogHead | null;
}

export function readLog(dir: string): ReadLog {
  const path = join(dir, LOG_FILE);
  const text = existsSync(path) ? readFileSync(path, "utf8") : "";
  const raw = text.split("\n");
  if (raw.at(-1) === "") raw.pop();
  const lines: LogLine[] = [];
  let torn: string | null = null;
  raw.forEach((r, i) => {
    try {
      lines.push(JSON.parse(r) as LogLine);
    } catch {
      if (i === raw.length - 1) torn = r;
      else throw new Error(`${path}: line ${i} is not JSON`);
    }
  });
  const hp = join(dir, HEAD_FILE);
  const head = existsSync(hp) ? (JSON.parse(readFileSync(hp, "utf8")) as LogHead) : null;
  return { lines, torn, head };
}

/** Appends to the files in `dir`, picking up where an existing log ends. */
export function fileLog(dir: string): ActionLog {
  mkdirSync(dir, { recursive: true });
  const existing = readLog(dir);
  if (existing.torn !== null) throw new Error(`${join(dir, LOG_FILE)} ends in a torn line; the gate must judge it before anything is appended`);
  const all: LogLine[] = existing.lines;
  return {
    append(line) {
      const prev = all.at(-1)?.hash ?? GENESIS;
      const seq = all.length;
      const body = { ...line, call: line.kind === "call" ? seq : line.call, seq, prev };
      const full: LogLine = { ...body, hash: lineHash(body) };
      // The line first, the head second: a crash between them leaves a head that is one short, which the gate reports.
      appendFileSync(join(dir, LOG_FILE), canonical(full) + "\n");
      all.push(Object.freeze(full) as LogLine);
      writeFileSync(join(dir, HEAD_FILE), canonical({ lines: all.length, hash: full.hash }) + "\n");
      return full;
    },
    lines: () => all.slice(),
  };
}
