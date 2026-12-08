// The Record's holds, as pure functions over (data, a file reader). Each returns
// the violations it found; the law (record.law.test.ts) requires none on the
// real Record and proves each one by planting a violation it must catch.
//
// A check never fixes anything. A violation is reported with the entry id and
// what is wrong, and the build stops.

import { createHash } from "node:crypto";
import type { AI, RecordData, RecordEntry } from "./types";
import type { Source } from "./sources";

export interface Violation {
  law: string;
  id: string;
  detail: string;
}

/** Reads a repository-relative path; returns null when the file is absent. */
export type ReadFile = (path: string) => Buffer | null;

/** Whitespace runs are the one difference a copy may carry (line wraps, table padding). */
export const squash = (s: string): string => s.replace(/\s+/g, " ").trim();

const ID_RE = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const QUOTE_CHARS = new Set(['"', "“", "”"]);

// ── 1. every source is registered, present, and (if a snapshot) unchanged ──
export function checkSources(sources: Record<string, Source>, read: ReadFile): Violation[] {
  const out: Violation[] = [];
  for (const [id, src] of Object.entries(sources)) {
    const buf = read(src.path);
    if (!buf) {
      out.push({ law: "source-present", id, detail: `${src.path} is missing` });
      continue;
    }
    if (src.kind === "snapshot") {
      const got = createHash("sha256").update(buf).digest("hex");
      if (got !== src.sha256) out.push({ law: "snapshot-unchanged", id, detail: `${src.path} hashes ${got}, registered ${src.sha256}` });
      for (const r of src.redactions ?? []) {
        if (!r.ruledBy.trim() || !r.what.trim()) out.push({ law: "redaction-recorded", id, detail: "a redaction with no ruling or no description" });
        if (!buf.toString("utf8").includes(r.replacedWith)) out.push({ law: "redaction-recorded", id, detail: `redaction marker "${r.replacedWith}" is not in the copy` });
      }
    }
  }
  return out;
}

// ── 2. every entry is whole: id, topics, date, source, standing ──
export function checkShape(data: RecordData, sources: Record<string, Source>): Violation[] {
  const out: Violation[] = [];
  const seen = new Set<string>();
  for (const e of data.entries) {
    if (!ID_RE.test(e.id)) out.push({ law: "entry-id", id: e.id, detail: "id is not kebab case with dots" });
    if (seen.has(e.id)) out.push({ law: "entry-id-unique", id: e.id, detail: "id used twice" });
    seen.add(e.id);
    if (!e.words || squash(e.words).length < 3) out.push({ law: "entry-words", id: e.id, detail: "no words" });
    if (!e.topics.length || e.topics.some((t) => t !== t.toLowerCase())) out.push({ law: "entry-topics", id: e.id, detail: "topics missing or not lower case" });
    if (e.date !== null && !DATE_RE.test(e.date)) out.push({ law: "entry-date", id: e.id, detail: `date ${e.date} is not YYYY-MM-DD` });
    if (!sources[e.source]) out.push({ law: "entry-source-registered", id: e.id, detail: `source ${e.source} is not in sources.ts` });
    if (!e.at.trim()) out.push({ law: "entry-at", id: e.id, detail: "no locator" });
  }
  return out;
}

// ── 3. never a summary: the words are in the source, character for character ──
export function checkVerbatim(data: RecordData, sources: Record<string, Source>, read: ReadFile): Violation[] {
  const out: Violation[] = [];
  const cache = new Map<string, { raw: string; flat: string }>();
  for (const e of data.entries) {
    const src = sources[e.source];
    if (!src) continue; // reported by checkShape
    let text = cache.get(e.source);
    if (text === undefined) {
      const raw = read(src.path)?.toString("utf8") ?? "";
      text = { raw, flat: squash(raw) };
      cache.set(e.source, text);
    }
    if (!text.flat.includes(squash(e.words))) {
      // An ellipsis the source does not carry at that spot stitches two cut pieces together.
      if (/\.\.\.|\u2026/.test(e.words)) out.push({ law: "entry-no-ellipsis", id: e.id, detail: "an ellipsis joins two cut pieces: split it into two entries" });
      else out.push({ law: "verbatim", id: e.id, detail: `words not found in ${src.path}` });
      continue;
    }
    if (e.voice === "dave" && !insideQuotes(text.raw, e.words)) {
      out.push({ law: "dave-voice-quoted", id: e.id, detail: `voice "dave" but the words are not inside quotation marks in ${src.path}; use voice "record"` });
    }
  }
  return out;
}

/**
 * True when the span sits inside a quotation in the source. Checked line by
 * line on the raw text (a quotation of Dave's never crosses a paragraph in
 * these sources): within one line, the span is found, the nearest quote mark
 * before it opens a quotation, and a mark after it closes one.
 */
export function insideQuotes(raw: string, words: string): boolean {
  const w = squash(words);
  const marked = [...w].some((c) => QUOTE_CHARS.has(c));
  for (const line of raw.split(/\r?\n/)) {
    const t = squash(line);
    for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) {
      if (marked) {
        // A span that carries its own marks is quoted when it opens and closes on them.
        if (QUOTE_CHARS.has(w[0] ?? "") && QUOTE_CHARS.has(w[w.length - 1] ?? "")) return true;
        continue;
      }
      if (quotedAt(t, i, w.length)) return true;
    }
  }
  return false;
}

function quotedAt(line: string, i: number, len: number): boolean {
  let before = -1;
  for (let k = i - 1; k >= 0; k--) if (QUOTE_CHARS.has(line[k] ?? "")) { before = k; break; }
  let after = -1;
  for (let k = i + len; k < line.length; k++) if (QUOTE_CHARS.has(line[k] ?? "")) { after = k; break; }
  if (before < 0 || after < 0) return false;
  const open = line[before];
  const close = line[after];
  if (open === "\u201D" || close === "\u201C") return false;
  if (open === '"' || close === '"') {
    // Straight marks: the one before is an opener when an odd number of them precede the span on the line.
    const count = [...line.slice(0, before + 1)].filter((c) => c === '"').length;
    return count % 2 === 1;
  }
  return true;
}

// ── 4. supersession is closed in both directions, and nothing superseded stands ──
export function checkSupersession(data: RecordData): Violation[] {
  const out: Violation[] = [];
  const byId = new Map(data.entries.map((e) => [e.id, e] as const));
  for (const e of data.entries) {
    for (const s of e.supersedes ?? []) {
      const old = byId.get(s);
      if (!old) out.push({ law: "supersedes-exists", id: e.id, detail: `supersedes ${s}, which is not in the Record` });
      else if (old.supersededBy !== e.id) out.push({ law: "supersession-closed", id: e.id, detail: `supersedes ${s} but ${s}.supersededBy is ${old.supersededBy ?? "unset"}` });
    }
    if (e.supersededBy) {
      const next = byId.get(e.supersededBy);
      if (!next) out.push({ law: "superseded-by-exists", id: e.id, detail: `superseded by ${e.supersededBy}, which is not in the Record` });
      else if (!(next.supersedes ?? []).includes(e.id)) out.push({ law: "supersession-closed", id: e.id, detail: `${e.supersededBy} does not list it in supersedes` });
      if (e.standing !== "superseded") out.push({ law: "superseded-not-standing", id: e.id, detail: "has supersededBy but standing is not superseded" });
    } else if (e.standing === "superseded") {
      out.push({ law: "superseded-not-standing", id: e.id, detail: "standing superseded with no supersededBy" });
    }
  }
  return out;
}

// ── 5. the rosters stand on entries, and every AI's freedom is ruled or plainly open ──
export function checkRosters(data: RecordData): Violation[] {
  const out: Violation[] = [];
  const byId = new Map(data.entries.map((e) => [e.id, e] as const));
  const ids = new Set<string>();
  const named = (words: string, names: string[]) => names.some((n) => squash(words).toLowerCase().includes(n.toLowerCase()));

  for (const p of [...data.people, ...data.ais]) {
    if (ids.has(p.id)) out.push({ law: "roster-id-unique", id: p.id, detail: "id used twice across people and AIs" });
    ids.add(p.id);
    if (!p.evidence.length) out.push({ law: "roster-evidence", id: p.id, detail: "no evidence entries" });
    for (const ev of p.evidence) {
      const e = byId.get(ev);
      if (!e) out.push({ law: "roster-evidence", id: p.id, detail: `evidence ${ev} is not an entry` });
      else if (!named(e.words, [p.name, ...p.aliases])) out.push({ law: "roster-evidence-names", id: p.id, detail: `evidence ${ev} does not name ${p.name}` });
    }
  }
  for (const ai of data.ais) out.push(...checkFreedom(ai, byId));
  return out;
}

function checkFreedom(ai: AI, byId: Map<string, RecordEntry>): Violation[] {
  if (ai.freedom === null) {
    return ai.freedomRuling === null ? [] : [{ law: "freedom-ruling", id: ai.id, detail: "freedomRuling set while freedom is null" }];
  }
  const r = ai.freedomRuling ? byId.get(ai.freedomRuling) : undefined;
  if (!r) return [{ law: "freedom-ruling", id: ai.id, detail: `freedom "${ai.freedom}" with no ruling entry` }];
  const out: Violation[] = [];
  if (r.standing !== "settled") out.push({ law: "freedom-ruling", id: ai.id, detail: `freedom ruling ${r.id} is ${r.standing}, not settled` });
  if (r.voice !== "dave" && r.voice !== "record") out.push({ law: "freedom-ruling", id: ai.id, detail: `freedom ruling ${r.id} is not Dave's (voice ${r.voice})` });
  return out;
}

// ── 6. every correction becomes a law or check the same day ──
// Not "correction": JARVIS's own speech-box feature is tagged that (a spoken "no, Josh Rudd" correcting a capture).
// This tag marks a correction made TO THIS BUILD by Dave or Alfred.
export const CORRECTION = "build-correction";
export function checkCorrections(data: RecordData, read: ReadFile): Violation[] {
  const out: Violation[] = [];
  for (const e of data.entries) {
    // A correction must carry a law; any entry that names one is held to it.
    if (!e.law && !e.topics.includes(CORRECTION)) continue;
    if (!e.law) {
      out.push({ law: "correction-has-law", id: e.id, detail: "a correction with no law or check holding it" });
      continue;
    }
    const text = read(e.law.file)?.toString("utf8");
    if (text === undefined) out.push({ law: "correction-has-law", id: e.id, detail: `${e.law.file} is missing` });
    else if (!text.includes(e.law.test)) out.push({ law: "correction-has-law", id: e.id, detail: `${e.law.file} has no test "${e.law.test}"` });
    if (e.law.added !== e.date) out.push({ law: "correction-same-day", id: e.id, detail: `corrected ${e.date}, law added ${e.law.added}` });
  }
  return out;
}

export function checkAll(data: RecordData, sources: Record<string, Source>, read: ReadFile): Violation[] {
  return [
    ...checkSources(sources, read),
    ...checkShape(data, sources),
    ...checkVerbatim(data, sources, read),
    ...checkSupersession(data),
    ...checkRosters(data),
    ...checkCorrections(data, read),
  ];
}
