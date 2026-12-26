import { describe, expect, it } from "vitest";
import { parseContactsCSV, parseContactsFile } from "./importContacts";
import { planImport, mergeReview } from "./importMatch";
import { readBack, readBackLine, readBackFacts, byCause, COLUMN_CHOICES, intakeStamp } from "./intakeReview";
import { personView } from "../core/recordViews";
import type { Person } from "./types";

// THE INTAKE REVIEW ON A CONTACTS FILE (Dave's ruling as relayed 26 December 2026). Each test is one clause of it.

const CSV = [
  "Name,Phone,Club,Shirt Size,Empty",
  "Ana Ruiz,555 0101,Rowing,M,",
  ",555 0102,Chess,L,",
  "Ben Okafor,555 0103,,S,",
].join("\n");

const person = (id: string, data: Partial<Person["data"]>): Person => ({ id, data: { name: "X", group: "contacts", ...data } } as unknown as Person);

describe("the intake review", () => {
  it("says back what the file holds, counted from the file: who was read and who was left out", () => {
    const parsed = parseContactsFile("team.csv", CSV);
    const r = readBack("team.csv", CSV, parsed);
    expect(r.people).toBe(2);
    expect(r.leftOut).toBe(1); // the row with no name is counted, never passed over in silence
    expect(readBackLine(r)).toBe("2 People Read from This File");
    expect(readBackFacts(r)).toEqual(["1 With No Name Left Out", "2 Columns Not Read"]);
  });

  it("asks about a column only when it holds something and was read into nothing", () => {
    const r = readBack("team.csv", CSV, parseContactsFile("team.csv", CSV));
    // Club and Shirt Size hold words and went nowhere. Empty holds nothing: it is not a question.
    expect(r.notRead.map((c) => c.header)).toEqual(["Club", "Shirt Size"]);
    const vcf = "BEGIN:VCARD\nVERSION:3.0\nFN:Ana Ruiz\nEND:VCARD\nBEGIN:VCARD\nVERSION:3.0\nTEL:555\nEND:VCARD";
    const cards = readBack("a.vcf", vcf, parseContactsFile("a.vcf", vcf));
    expect(cards.notRead).toEqual([]); // a card names its own fields
    expect(cards.people + cards.leftOut).toBe(2);
  });

  it("offers Keep as Reference with the rest, first, and it keeps the column word for word under its own head", () => {
    expect(COLUMN_CHOICES[0]).toEqual({ value: "ref", label: "Keep as Reference" });
    expect(COLUMN_CHOICES.map((c) => c.label)).toContain("Skip");
    const parsed = parseContactsCSV(CSV, { 0: "name", 1: "phone", 2: "ref" });
    expect(parsed[0]!.notes).toBe("Club: Rowing");
    expect(parsed[1]!.notes).toBeUndefined(); // Ben's Club is blank: nothing is written for it
    // Read back again with his answer, the column is no longer one that was not read.
    expect(readBack("team.csv", CSV, parsed, { 0: "name", 1: "phone", 2: "ref" }).notRead.map((c) => c.header)).toEqual(["Shirt Size"]);
  });

  it("groups what is put to him by why it is asked, keeping each row's place in the plan", () => {
    const have = [person("p1", { name: "Ana Ruiz", phone: "555 9999" }), person("p2", { name: "Ben Okafor", email: "ben@example.com" })];
    const plan = planImport(have, parseContactsFile("team.csv", CSV));
    expect(plan.review).toHaveLength(2);
    const groups = byCause(plan.review);
    expect(groups).toEqual([{ reason: "same-name", label: "Same Name, Nothing Else in Common", at: [0, 1] }]);
  });

  it("a second import meets what he saved first: his value is kept and the file only adds", () => {
    const mine = person("p1", { name: "Ana Ruiz", phone: "555 0101", birthday: "1990-04-02" });
    const again = [{ name: "Ana Ruiz", phone: "555 0101", birthday: "1991-01-01", org: "Rowing Club" }];
    const plan = planImport([mine], again);
    expect(plan.update).toHaveLength(1);
    const patch = mergeReview(mine, again[0]!);
    expect(patch.birthday).toBeUndefined(); // the birthday he saved is not replaced by the file's
    expect(patch.org).toBe("Rowing Club");
  });

  it("stamps three dates: the file's own day when the phone gave one, the day it came in, and the last day he confirmed it", () => {
    const fileDay = new Date(2026, 10, 3, 9, 0).getTime();
    const first = intakeStamp("2026-12-01", fileDay);
    expect(first).toEqual({ source: "2026-11-03", imported: "2026-12-01", confirmed: "2026-12-01" });
    // A later import of the same person: the day it first came in stands, and only the confirmation moves.
    const later = intakeStamp("2026-12-20", undefined, first);
    expect(later).toEqual({ source: "2026-11-03", imported: "2026-12-01", confirmed: "2026-12-20" });
    // No day from the phone and none before: no source date is written, and none is made up.
    expect(intakeStamp("2026-12-20")).toEqual({ imported: "2026-12-20", confirmed: "2026-12-20" });
  });

  it("draws the three dates on the contact's own sheet, and nothing on a contact he added by hand", () => {
    const d = { today: "2026-12-20", tasks: [], events: [] } as unknown as Parameters<typeof personView>[1];
    const labels = (p: Person) => personView(p, d, { edit: () => {} }).facts.map((f) => f.label);
    expect(labels(person("p1", { name: "Ana Ruiz", intake: { source: "2026-11-03", imported: "2026-12-01", confirmed: "2026-12-20" } })))
      .toEqual(["The File Is From", "Imported", "Last Confirmed"]);
    expect(labels(person("p2", { name: "Ben Okafor" }))).toEqual([]);
  });
});
