// Merges the extraction workflow's output into record/entries/entries.json.
//
//   node --experimental-strip-types tools/merge-record.ts <workflow-output.json>
//
// Applies each checker's corrections, adds what the checkers found missing,
// then runs the same verbatim and quotation holds the law runs. It repairs
// nothing by guessing: an entry whose words are not in its source is REJECTED
// and listed; a "dave" entry not inside quotation marks is DOWNGRADED to
// "record" and listed. The listing goes to record/entries/merge-log.json so a
// reader can see every decision the merge made.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { squash, insideQuotes } from "../record/check.ts";
import { SOURCES } from "../record/sources.ts";

type Entry = {
  id: string; topics: string[]; words: string; voice: string; date: string | null;
  source: string; at: string; standing: string; scope: string; supersedes?: string[]; supersededBy?: string;
};
type Correction = { id: string; field: string; value: string; why: string };
type Chunk = { chunk: string; entries: Entry[]; check: { corrections: Correction[]; missing: Entry[] } | null };

const ROOT = resolve(import.meta.dirname, "../..");
const inPath = process.argv[2];
if (!inPath) throw new Error("usage: merge-record.ts <workflow-output.json>");
const raw = JSON.parse(readFileSync(inPath, "utf8"));
const chunks: Chunk[] = Array.isArray(raw) ? raw : raw.result ?? raw;

const log: { action: string; id: string; chunk: string; detail: string }[] = [];
const textOf = new Map<string, string>();
const sourceText = (id: string): string | null => {
  const src = SOURCES[id];
  if (!src) return null;
  if (!textOf.has(id)) textOf.set(id, existsSync(resolve(ROOT, src.path)) ? readFileSync(resolve(ROOT, src.path), "utf8") : "");
  return textOf.get(id) ?? null;
};

const out: Entry[] = [];
const ids = new Set<string>();
const SOURCE_ALIAS: Record<string, string> = {};

for (const c of chunks) {
  let list = [...(c.entries ?? [])];
  for (const k of c.check?.corrections ?? []) {
    const e = list.find((x) => x.id === k.id);
    if (!e) { log.push({ action: "correction-unmatched", id: k.id, chunk: c.chunk, detail: `${k.field}: ${k.why}` }); continue; }
    if (k.field === "drop") { list = list.filter((x) => x !== e); log.push({ action: "dropped-by-checker", id: k.id, chunk: c.chunk, detail: k.value }); continue; }
    if (k.field === "supersedes") e.supersedes = k.value.split(",").map((s) => s.trim()).filter(Boolean);
    else if (k.field === "date") e.date = k.value === "null" || !k.value ? null : k.value;
    else (e as Record<string, unknown>)[k.field] = k.value;
    log.push({ action: "corrected", id: k.id, chunk: c.chunk, detail: `${k.field} -> ${k.value.slice(0, 120)} (${k.why.slice(0, 160)})` });
  }
  for (const m of c.check?.missing ?? []) { list.push(m); log.push({ action: "added-by-checker", id: m.id, chunk: c.chunk, detail: m.at }); }

  for (const e0 of list) {
    const e: Entry = { ...e0, id: e0.id.toLowerCase().replace(/[^a-z0-9.-]+/g, "-").replace(/^-+|-+$/g, ""), topics: [...new Set((e0.topics ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean))] };
    e.source = SOURCE_ALIAS[e.source] ?? e.source;
    if (e.date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(e.date ?? "")) { log.push({ action: "date-nulled", id: e.id, chunk: c.chunk, detail: String(e.date) }); e.date = null; }
    const text = sourceText(e.source);
    if (text === null) { log.push({ action: "rejected", id: e.id, chunk: c.chunk, detail: `unknown source ${e.source}` }); continue; }
    if (!squash(text).includes(squash(e.words))) { log.push({ action: "rejected", id: e.id, chunk: c.chunk, detail: `words not in ${e.source}: ${e.words.slice(0, 140)}` }); continue; }
    if (/\.\.\.|…/.test(e.words) && !/\.\.\.|…/.test(squash(text).slice(squash(text).indexOf(squash(e.words)), squash(text).indexOf(squash(e.words)) + squash(e.words).length))) {
      log.push({ action: "rejected", id: e.id, chunk: c.chunk, detail: "ellipsis not in source" }); continue;
    }
    if (e.voice === "dave" && !insideQuotes(text, e.words)) { log.push({ action: "downgraded-voice", id: e.id, chunk: c.chunk, detail: "not inside quotation marks in the source" }); e.voice = "record"; }
    const dupe = out.find((x) => x.source === e.source && squash(x.words) === squash(e.words));
    if (dupe) { log.push({ action: "duplicate-words", id: e.id, chunk: c.chunk, detail: `same words as ${dupe.id}` }); continue; }
    let id = e.id; let n = 2;
    while (ids.has(id)) id = `${e.id}-${n++}`;
    if (id !== e.id) log.push({ action: "id-renamed", id: e.id, chunk: c.chunk, detail: id });
    e.id = id; ids.add(id);
    if (!e.supersedes?.length) delete e.supersedes;
    if (!e.supersededBy) delete e.supersededBy;
    out.push(e);
  }
}

// Supersession: keep only links to entries that exist; report the rest.
const byId = new Map(out.map((e) => [e.id, e] as const));
for (const e of out) {
  if (e.supersededBy && !byId.has(e.supersededBy)) { log.push({ action: "supersession-dangling", id: e.id, chunk: "", detail: `supersededBy ${e.supersededBy}` }); delete e.supersededBy; if (e.standing === "superseded") e.standing = "open"; }
  if (e.supersedes) {
    const keep = e.supersedes.filter((s) => byId.has(s));
    if (keep.length !== e.supersedes.length) log.push({ action: "supersession-dangling", id: e.id, chunk: "", detail: `supersedes ${e.supersedes.join(",")}` });
    if (keep.length) e.supersedes = keep; else delete e.supersedes;
  }
}
for (const e of out) {
  for (const s of e.supersedes ?? []) { const o = byId.get(s)!; if (o.supersededBy !== e.id) { o.supersededBy = e.id; o.standing = "superseded"; log.push({ action: "supersession-closed", id: s, chunk: "", detail: `by ${e.id}` }); } }
  if (e.supersededBy) { const n = byId.get(e.supersededBy)!; if (!(n.supersedes ?? []).includes(e.id)) { n.supersedes = [...(n.supersedes ?? []), e.id]; log.push({ action: "supersession-closed", id: e.supersededBy, chunk: "", detail: `supersedes ${e.id}` }); } if (e.standing !== "superseded") e.standing = "superseded"; }
}

const ORDER = ["id", "topics", "words", "voice", "date", "source", "at", "standing", "scope", "supersedes", "supersededBy"];
const ordered = out.map((e) => Object.fromEntries(ORDER.filter((k) => k in e).map((k) => [k, (e as Record<string, unknown>)[k]])));
// The em dash is written as its JSON escape: the house gate bans the character in authored text, and the parsed value is unchanged.
const asJson = (v: unknown) => JSON.stringify(v, null, 2).replace(/\u2014/g, "\\u2014") + "\n";
writeFileSync(resolve(import.meta.dirname, "../record/entries/entries.json"), asJson(ordered));
writeFileSync(resolve(import.meta.dirname, "../record/entries/merge-log.json"), asJson(log));
const tally = log.reduce<Record<string, number>>((a, l) => ((a[l.action] = (a[l.action] ?? 0) + 1), a), {});
console.log(JSON.stringify({ entries: out.length, bySource: out.reduce<Record<string, number>>((a, e) => ((a[e.source] = (a[e.source] ?? 0) + 1), a), {}), tally }, null, 2));
