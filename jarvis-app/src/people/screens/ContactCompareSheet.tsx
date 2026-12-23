// TWO CONTACTS, SIDE BY SIDE, BEFORE THEY BECOME ONE (fine:86 "Compare fields and approve"; Dave, 22 December 2026). An import row with a
// name he already has used to merge on the tap. Now the tap shows, for each field the file has, what is saved and what the file says, and
// which of the two stays: a saved value is never replaced, only added to. Same Person is the approval.
import { FormSheet, Group, Note, Row } from "../../shared/FormSheet";
import { KindGlyph } from "../../shared/anatomy";
import { compareFields } from "../importMatch";
import type { ImportedContact } from "../importContacts";
import type { Person } from "../types";

export default function ContactCompareSheet({ person, contact, onSame, onCancel }: { person: Person; contact: ImportedContact; onSame: () => void; onCancel: () => void }) {
  const rows = compareFields(person, contact);
  return (
    <FormSheet title={person.data.name} onCancel={onCancel} onSave={onSame} saveLabel="Same Person">
      {rows.length === 0 && <Note>The File Has Nothing New</Note>}
      {rows.map((r) => (
        <Group key={r.field} label={r.field}>
          <Row lead={<KindGlyph kind="person" />} label={r.saved || "Nothing Saved"} meta="Saved Now" />
          <Row lead={<KindGlyph kind="person" />} label={r.file} meta={r.outcome === "add" ? "In the File, Will Be Added" : "In the File, Yours Stays"} />
        </Group>
      ))}
    </FormSheet>
  );
}
