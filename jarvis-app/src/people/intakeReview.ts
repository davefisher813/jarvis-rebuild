import type { CsvMapping, ImportedContact } from "./importContacts";
import { csvMapping, csvShape } from "./importContacts";
import type { MatchReview } from "./importMatch";
import type { PersonData } from "./types";
import { capAfterNumber, lineCase } from "../shared/casing";

// THE INTAKE REVIEW, on the one file intake the app has: a contacts file (Dave's ruling as relayed 26 December 2026: "explain-it-back
// first with honest counts; candidates grouped by cause; one column-level question per ambiguous column; 'Keep as reference' is a standing
// equal choice; three dates on everything (source, import, last confirmation); re-importing is a merge that meets his corrections first;
// the review is a sheet over the drop surface, never a standing page").
//
// Built WITHOUT the design journal, which no code seat could open: this is the order's own words applied to what exists. The reading, and
// what of it could not be built, is in docs/catalog/VISUAL-UPGRADE-2026-12-26.md.
//
// What was already true and stays: the review is a sheet over the list; a second import of the same file is a merge that never replaces a
// value he saved (importMatch.mergeInto adds and keeps, and the compare sheet shows him both).

export interface ReadBack {
  /** People the file holds that could be read. */
  people: number;
  /** Rows or cards the file holds that were left out, because they carry no name. Counted from the file, never assumed zero. */
  leftOut: number;
  /** Columns that hold something and were read into nothing. Only a CSV has columns to ask about. */
  notRead: { index: number; header: string }[];
}

export function readBack(fileName: string, text: string, parsed: ImportedContact[], mapping?: CsvMapping["field"]): ReadBack {
  const vcard = fileName.toLowerCase().endsWith(".vcf") || /BEGIN:VCARD/i.test(text);
  if (vcard) {
    const cards = (text.match(/BEGIN:VCARD/gi) ?? []).length;
    return { people: parsed.length, leftOut: Math.max(0, cards - parsed.length), notRead: [] };
  }
  const shape = csvShape(text);
  if (!shape) return { people: parsed.length, leftOut: 0, notRead: [] };
  const field = mapping ?? csvMapping(text)?.field ?? {};
  const notRead = shape.headers
    .map((header, index) => ({ index, header: header.trim() || "Column " + (index + 1) }))
    .filter((c) => !field[c.index] && shape.filled[c.index]);
  return { people: parsed.length, leftOut: Math.max(0, shape.rows - parsed.length), notRead };
}

/** What the file is, said back before anything is asked. One line, and it is the count of what was READ. */
export function readBackLine(r: ReadBack): string {
  return capAfterNumber(lineCase(`${r.people} ${r.people === 1 ? "person" : "people"} read from this file`));
}

/** What was not read, each its own fact, and none of them drawn when it is nothing. */
export function readBackFacts(r: ReadBack): string[] {
  const out: string[] = [];
  if (r.leftOut) out.push(capAfterNumber(lineCase(`${r.leftOut} with no name left out`)));
  if (r.notRead.length) out.push(capAfterNumber(lineCase(`${r.notRead.length} ${r.notRead.length === 1 ? "column" : "columns"} not read`)));
  return out;
}

/** Why a row is put to him, in the sheet's words. One cause today; a new one is a new line here, and its group is drawn with no other change. */
export const CAUSE: Record<MatchReview["reason"], string> = {
  "same-name": "Same Name, Nothing Else in Common",
};

export interface CauseGroup { reason: MatchReview["reason"]; label: string; at: number[] }

/** The rows to check, grouped by why they are asked about, in the order the file gave them. `at` is each row's place in the plan's own list,
 *  so an answer is still filed by that index. */
export function byCause(review: MatchReview[]): CauseGroup[] {
  const groups: CauseGroup[] = [];
  review.forEach((r, i) => {
    const g = groups.find((x) => x.reason === r.reason);
    if (g) g.at.push(i); else groups.push({ reason: r.reason, label: CAUSE[r.reason], at: [i] });
  });
  return groups;
}

/** The choices for one column. Keep as Reference stands first and is never hidden: it is an answer equal to naming the column. */
export const COLUMN_CHOICES: { value: string; label: string }[] = [
  { value: "ref", label: "Keep as Reference" },
  { value: "", label: "Skip" },
  { value: "name", label: "Full Name" },
  { value: "first", label: "First Name" },
  { value: "last", label: "Last Name" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "birthday", label: "Birthday" },
  { value: "note", label: "Note" },
];

/** A stored day as "December 26, 2026", in the phone's own order, with no weekday and never today's or yesterday's word: these are a
 *  record's dates, read later. */
export function plainDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
}

/** The three dates as label and value, in his order: source, import, last confirmation. No source line when the phone gave no day. */
export function intakeDates(i: PersonData["intake"]): { label: string; value: string; icon: "file" | "download" | "check" }[] {
  if (!i) return [];
  return [
    ...(i.source ? [{ label: "The File Is From", value: plainDay(i.source), icon: "file" as const }] : []),
    { label: "Imported", value: plainDay(i.imported), icon: "download" as const },
    { label: "Last Confirmed", value: plainDay(i.confirmed), icon: "check" as const },
  ];
}

const iso = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The stamp an import writes on a person it made or changed. `fileChanged` is the phone's own word for when the file was last changed;
 *  where it gave none, no source date is written, and none is guessed. An earlier import's day is kept: the first day it came in is the
 *  import date, and only the confirmation moves. */
export function intakeStamp(today: string, fileChanged?: number, before?: PersonData["intake"]): NonNullable<PersonData["intake"]> {
  const source = fileChanged && fileChanged > 0 ? iso(fileChanged) : before?.source;
  return { ...(source ? { source } : {}), imported: before?.imported ?? today, confirmed: today };
}
