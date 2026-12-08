// The one place the Brain reads the Record from.
//
// The data is three JSON files beside this module. Nothing else in HAiGEN
// keeps a second copy of a ruling: a page, a law or a prompt that needs one
// imports it from here by id, so a correction lands once.

import entriesJson from "./entries/entries.json";
import peopleJson from "./entries/people.json";
import aisJson from "./entries/ais.json";
import type { AI, Person, RecordData, RecordEntry } from "./types";
import { SOURCES } from "./sources";

export type { AI, Person, RecordData, RecordEntry } from "./types";
export { SOURCES } from "./sources";

export const RECORD: RecordData = {
  entries: entriesJson as RecordEntry[],
  people: peopleJson as Person[],
  ais: aisJson as AI[],
};

export function entry(id: string, data: RecordData = RECORD): RecordEntry {
  const e = data.entries.find((x) => x.id === id);
  if (!e) throw new Error(`The Record has no entry ${id}`);
  return e;
}

/** Standing rulings and facts: settled, not superseded. */
export const standing = (data: RecordData = RECORD): RecordEntry[] =>
  data.entries.filter((e) => e.standing === "settled");

/** Asked and not ruled. The Brain may name these as open; it may not act as if ruled. */
export const open = (data: RecordData = RECORD): RecordEntry[] => data.entries.filter((e) => e.standing === "open");

export function aboutTopic(topic: string, data: RecordData = RECORD): RecordEntry[] {
  const t = topic.toLowerCase();
  return standing(data).filter((e) => e.topics.includes(t));
}

const VOICE_LABEL: Record<RecordEntry["voice"], string> = {
  dave: "Dave, in his words",
  record: "the record of Dave's ruling",
  alfred: "Alfred, under Dave's word",
  order: "the work order",
};

/**
 * The Record as the Brain receives it. Every standing entry prints WHOLE, in
 * its own words, with who said it, when, and where it is filed. There is no
 * length budget here on purpose: a budget is how a ruling gets shortened, and
 * shortened is how it drifts. If the seed outgrows a prompt, the caller picks
 * entries by topic; it never trims one.
 */
export function renderForBrain(data: RecordData = RECORD, topics?: string[]): string {
  const pick = topics?.length ? (e: RecordEntry) => e.topics.some((t) => topics.includes(t)) : () => true;
  const lines: string[] = ["# The Record (settled; treat as law)", ""];
  for (const e of standing(data).filter(pick)) {
    const src = SOURCES[e.source];
    lines.push(`[${e.id}] ${VOICE_LABEL[e.voice]}, ${e.date ?? "date not given"} (${src?.path ?? e.source}, ${e.at}):`);
    lines.push(e.words);
    lines.push("");
  }
  const openOnes = open(data).filter(pick);
  if (openOnes.length) {
    lines.push("# Open (asked, NOT ruled; never act as if ruled)", "");
    for (const e of openOnes) {
      lines.push(`[${e.id}] ${e.date ?? "date not given"}: ${e.words}`);
      lines.push("");
    }
  }
  lines.push("# His AIs and their freedom", "");
  for (const ai of data.ais) {
    lines.push(`${ai.name}: ${ai.freedom === null ? "not yet set by Dave (treated as Never)" : FREEDOM_WORDS[ai.freedom]}`);
  }
  return lines.join("\n");
}

const FREEDOM_WORDS = { never: "Never", ask: "Ask me", free: "You're free" } as const;
