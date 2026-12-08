// THE RECORD: the knowledge seed the Brain reads (Dave's order, 2026-12-07,
// step 1: "the knowledge seed in one place the Brain reads: Dave, his people,
// his AIs, his settled rulings. Never a summary.").
//
// "Never a summary" is a property of the data, enforced by record.law.test.ts,
// not a promise in this comment:
//
//   - every entry's `words` is a contiguous span copied out of a registered
//     source file, and the law opens that file and finds it there;
//   - a snapshot of a Drive file is hashed, so it cannot be edited quietly;
//   - an entry that claims to be Dave's own voice must sit inside quotation
//     marks in its source, or it is the record's words, and says so;
//   - the Brain's rendering prints every standing entry's words whole. There is
//     no code path that shortens, merges or rewords an entry.
//
// The Record is NOT Dave's data. His tasks, schedule, notes, goals, contacts
// and memory rows live in the Supabase backend and carry straight over; this
// seed never copies them.

/** Where an entry's words were copied from. Registered in sources.ts. */
export type SourceId = string;

/**
 * Whose words `words` are.
 * - "dave":   Dave's own words, inside quotation marks in the source.
 * - "record": the source's own words stating a ruling of Dave's (CLAUDE.md,
 *             The Record, the seat record). Exact to the source, not to his speech.
 * - "alfred": a ruling Alfred made under Dave's word or delegation.
 * - "order":  a work order as the seat received it.
 */
export type Voice = "dave" | "record" | "alfred" | "order";

/**
 * - "settled":    ruled and standing. The Brain treats it as law.
 * - "open":       asked and not yet ruled. The Brain must not act as if ruled.
 * - "superseded": replaced; kept for history, never rendered as standing.
 */
export type Standing = "settled" | "open" | "superseded";

/** Which product the ruling governs. OnPlane rulings are carried as precedent only. */
export type Scope = "haigen" | "jarvis" | "all-projects" | "onplane-precedent";

export interface RecordEntry {
  /** Stable, unique, kebab case: "<topic>.<what>", e.g. "tv-guide.frozen". */
  id: string;
  /** Retrieval tags. Lower case. */
  topics: string[];
  /** A contiguous span of the source, character for character (whitespace runs may differ). */
  words: string;
  voice: Voice;
  /** When it was said or ruled, ISO date; null only when the source gives none. */
  date: string | null;
  source: SourceId;
  /** Where in the source: the heading or row it sits under. */
  at: string;
  standing: Standing;
  scope: Scope;
  /** Ids this entry replaces. Each must name it back in `supersededBy`. */
  supersedes?: string[];
  supersededBy?: string;
  /**
   * Step 6, "every correction becomes a law or check the same day": an entry
   * tagged "correction" names the law that holds it. The law file must exist
   * and carry the test by name, and it must be added on the entry's date.
   */
  law?: { file: string; test: string; added: string };
}

/** A person the Brain works with. Dave's contacts are NOT here: they carry over from the backend. */
export interface Person {
  id: string;
  name: string;
  aliases: string[];
  /** Entry ids whose words name this person and say what they are. At least one. */
  evidence: string[];
}

/** The freedom setting, the machine's three values (order of 2026-12-07). */
export type Freedom = "never" | "ask" | "free";

export interface AI {
  id: string;
  /** As Dave names it. */
  name: string;
  aliases: string[];
  /**
   * The freedom setting Dave has ruled for this AI, or null while he has not.
   * Null is not a value the executor may act on: the laws treat it as "never"
   * until a settled entry gives it one (laws/freedom.ts).
   */
  freedom: Freedom | null;
  /** The settled entry that set `freedom`. Required when freedom is not null. */
  freedomRuling: string | null;
  evidence: string[];
}

export interface RecordData {
  entries: RecordEntry[];
  people: Person[];
  ais: AI[];
}
