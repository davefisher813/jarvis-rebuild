// LAW: THE RECORD IS NEVER A SUMMARY (Dave's order, 2026-12-07, step 1).
//
// Two halves, the way every law on this line is written:
//   1. the real Record passes every hold;
//   2. every hold is proven to bite: a violation is planted in a copy, and the
//      hold must name it. A hold that cannot fail is not a hold.

import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { RECORD, renderForBrain, standing } from "./index";
import { SOURCES, type Source } from "./sources";
import {
  checkAll, checkCorrections, checkRosters, checkShape, checkSources, checkSupersession, checkVerbatim,
  insideQuotes, type ReadFile,
} from "./check";
import type { RecordData, RecordEntry } from "./types";

const ROOT = resolve(__dirname, "../..");
const read: ReadFile = (p) => (existsSync(resolve(ROOT, p)) ? readFileSync(resolve(ROOT, p)) : null);
const clone = (): RecordData => JSON.parse(JSON.stringify(RECORD));
const firstSettled = (d: RecordData): RecordEntry => {
  const e = d.entries.find((x) => x.standing === "settled");
  if (!e) throw new Error("the Record has no settled entry");
  return e;
};

describe("LAW: the Record holds", () => {
  it("every source, entry, quotation, supersession and roster passes", () => {
    expect(checkAll(RECORD, SOURCES, read)).toEqual([]);
  });

  it("names the four AIs the order names, and Dave", () => {
    const names = RECORD.ais.map((a) => a.name);
    expect(names).toEqual(expect.arrayContaining(["Claude", "ChatGPT", "Gemini", "House AI"]));
    expect(RECORD.people.map((p) => p.id)).toContain("dave");
  });

  it("is not empty: it carries Dave's settled rulings", () => {
    expect(standing().length).toBeGreaterThan(50);
  });
});

describe("LAW: the Brain reads every standing entry whole", () => {
  const text = renderForBrain();
  it("prints each settled entry's words exactly", () => {
    const missing = standing().filter((e) => !text.includes(e.words)).map((e) => e.id);
    expect(missing).toEqual([]);
  });
  it("never prints a superseded entry as standing", () => {
    const head = text.split("# Open")[0] ?? "";
    const leaked = RECORD.entries.filter((e) => e.standing === "superseded" && head.includes(`[${e.id}]`)).map((e) => e.id);
    expect(leaked).toEqual([]);
  });
  it("prints open items under Open, never among the rulings", () => {
    const head = text.split("# Open")[0] ?? "";
    const leaked = RECORD.entries.filter((e) => e.standing === "open" && head.includes(`[${e.id}]`)).map((e) => e.id);
    expect(leaked).toEqual([]);
  });
});

describe("PROOF: each hold bites a planted violation", () => {
  it("a snapshot edited by one byte is refused", () => {
    const snap = Object.entries(SOURCES).find(([, s]) => s.kind === "snapshot");
    if (!snap) throw new Error("no snapshot registered");
    const [id, src] = snap;
    const tampered: ReadFile = (p) => (p === src.path ? Buffer.concat([read(p) ?? Buffer.alloc(0), Buffer.from(" ")]) : read(p));
    expect(checkSources({ [id]: src }, tampered).map((v) => v.law)).toEqual(["snapshot-unchanged"]);
  });

  it("a redaction with no ruling, or whose marker is not in the copy, is refused", () => {
    const [id, src] = Object.entries(SOURCES).find(([, s]) => s.kind === "snapshot" && s.redactions?.length) ?? [];
    if (!id || !src || src.kind !== "snapshot") throw new Error("no redacted snapshot registered");
    const r = src.redactions![0]!;
    const noRuling = { ...src, redactions: [{ ...r, ruledBy: " " }] };
    expect(checkSources({ [id]: noRuling }, read).map((v) => v.law)).toEqual(["redaction-recorded"]);
    const wrongMarker = { ...src, redactions: [{ ...r, replacedWith: "[phone redacted]" }] };
    expect(checkSources({ [id]: wrongMarker }, read).map((v) => v.law)).toEqual(["redaction-recorded"]);
  });

  it("a missing source file is refused", () => {
    const ghost: Record<string, Source> = { ghost: { kind: "repo", path: "no/such/file.md" } };
    expect(checkSources(ghost, read).map((v) => v.law)).toEqual(["source-present"]);
  });

  it("a reworded entry is refused (the summary case)", () => {
    const d = clone();
    const e = firstSettled(d);
    e.words = `In short, ${e.words.toLowerCase()}`;
    expect(checkVerbatim(d, SOURCES, read).map((v) => v.id)).toEqual([e.id]);
  });

  it("an ellipsis that stitches two cut pieces together is refused", () => {
    const d = clone();
    const e = firstSettled(d);
    e.words = `${e.words.slice(0, 10)}...${e.words.slice(-10)}`;
    expect(checkVerbatim(d, SOURCES, read).some((v) => v.law === "entry-no-ellipsis" && v.id === e.id)).toBe(true);
  });

  it("an ellipsis the source itself carries is not a cut", () => {
    const d = clone();
    const e = d.entries.find((x) => x.id === "capture.correction-edits-never-creates");
    expect(e?.words).toMatch(/\.\.\./);
    expect(checkVerbatim(d, SOURCES, read).filter((v) => v.id === e?.id)).toEqual([]);
  });

  it("an entry citing an unregistered source is refused", () => {
    const d = clone();
    const e = firstSettled(d);
    e.source = "a-chat-somewhere";
    expect(checkShape(d, SOURCES).some((v) => v.law === "entry-source-registered")).toBe(true);
  });

  it("a duplicate id is refused", () => {
    const d = clone();
    d.entries.push({ ...firstSettled(d) });
    expect(checkShape(d, SOURCES).some((v) => v.law === "entry-id-unique")).toBe(true);
  });

  it("words claimed as Dave's own voice must be quoted in the source", () => {
    expect(insideQuotes('He said "move it to Friday" and left.', "move it to Friday")).toBe(true);
    expect(insideQuotes("He said move it to Friday and left.", "move it to Friday")).toBe(false);
    expect(insideQuotes('"one" then two then "three"', "then two then")).toBe(false);
    expect(insideQuotes("Dave: “never touch it”.", "never touch it")).toBe(true);
    const d = clone();
    const rec = d.entries.find((x) => x.voice === "record" && !/["“”]/.test(x.words));
    if (!rec) throw new Error("no record-voice entry to plant on");
    const raw = read(SOURCES[rec.source]!.path)!.toString("utf8");
    if (insideQuotes(raw, rec.words)) return; // this one happens to sit in quotes; the unit cases above carry the proof
    rec.voice = "dave";
    expect(checkVerbatim(d, SOURCES, read).some((v) => v.law === "dave-voice-quoted" && v.id === rec.id)).toBe(true);
  });

  it("a half-closed supersession is refused, both directions", () => {
    const d = clone();
    const [a, b] = d.entries.filter((x) => x.standing === "settled");
    if (!a || !b) throw new Error("need two settled entries");
    b.supersedes = [a.id];
    const laws = checkSupersession(d).map((v) => v.law);
    expect(laws).toContain("supersession-closed");
    a.supersededBy = b.id;
    expect(checkSupersession(d).map((v) => v.law)).toEqual(["superseded-not-standing"]);
    a.standing = "superseded";
    expect(checkSupersession(d)).toEqual([]);
  });

  it("an AI given a freedom with no settled ruling of Dave's is refused", () => {
    const d = clone();
    const ai = d.ais[0]!;
    ai.freedom = "free";
    ai.freedomRuling = null;
    expect(checkRosters(d).some((v) => v.law === "freedom-ruling" && v.id === ai.id)).toBe(true);
    const order = d.entries.find((x) => x.voice === "order")!;
    ai.freedomRuling = order.id;
    expect(checkRosters(d).some((v) => v.law === "freedom-ruling" && v.id === ai.id)).toBe(true);
  });

  it("a roster entry whose evidence does not name the person is refused", () => {
    const d = clone();
    const p = d.people[0]!;
    const unrelated = d.entries.find((x) => ![p.name, ...p.aliases].some((n) => x.words.toLowerCase().includes(n.toLowerCase())));
    if (!unrelated) throw new Error("every entry names this person");
    p.evidence = [unrelated.id];
    expect(checkRosters(d).some((v) => v.law === "roster-evidence-names" && v.id === p.id)).toBe(true);
  });
});

describe("PROOF: every correction becomes a law or check the same day", () => {
  const base = (): RecordData => clone();
  const withEntry = (patch: Partial<RecordEntry>): RecordData => {
    const d = base();
    const e = { ...firstSettled(d), id: "x.planted-correction", topics: ["build-correction"], date: "2026-12-08", ...patch };
    d.entries.push(e as RecordEntry);
    return d;
  };
  const laws = (d: RecordData) => checkCorrections(d, read).filter((v) => v.id === "x.planted-correction").map((v) => v.law);

  it("a correction with no law is refused", () => {
    expect(laws(withEntry({}))).toEqual(["correction-has-law"]);
  });
  it("a correction naming a law file that is not there, or a test the file does not have, is refused", () => {
    expect(laws(withEntry({ law: { file: "haigen/nowhere.law.test.ts", test: "x", added: "2026-12-08" } }))).toEqual(["correction-has-law"]);
    expect(laws(withEntry({ law: { file: "haigen/record/record.law.test.ts", test: `no such test ${Math.random()}`, added: "2026-12-08" } }))).toEqual(["correction-has-law"]);
  });
  it("a law added a day late is refused", () => {
    expect(laws(withEntry({ law: { file: "haigen/record/record.law.test.ts", test: "a correction with no law is refused", added: "2026-12-09" } }))).toEqual(["correction-same-day"]);
  });
  it("a correction held by a real law added the same day passes", () => {
    expect(laws(withEntry({ law: { file: "haigen/record/record.law.test.ts", test: "a correction with no law is refused", added: "2026-12-08" } }))).toEqual([]);
  });
});
