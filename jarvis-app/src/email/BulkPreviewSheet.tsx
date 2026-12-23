// THE LOOK BEFORE A BATCH LEAVES (M071 "Select group > Preview exceptions > Confirm"; Dave, 22 December 2026: "Where a pick and the current
// app disagree, the pick wins."). Archive and Delete on a selection open this first: how many leave, and which of them he may not mean
// (one that asks for a reply, one he starred, one from his short list of people). One switch leaves those where they are. Read and
// Unread change nothing that is hard to see, so they still act on the tap. Every fact here is one the phone already holds.
import { useState } from "react";
import { FormSheet, Group, Note, Row, SwitchRow } from "../shared/FormSheet";
import { KindGlyph } from "../shared/anatomy";
import { Mail } from "../shared/icons";
import { isVip } from "../messages/vip";
import { briefFor, loadBriefs } from "../messages/brief";
import EmailFacts from "./EmailFacts";
import { senderOf } from "./format";
import type { InboxRow } from "./emailClient";
import type { Picked } from "./bulk";

export const BULK_PREVIEW_WORDS = {
  look: "Look at These First",
  keep: "Leave These in the Inbox",
  none: "None Asks for a Reply, Is Starred or Is From a VIP",
  archiveNote: "Archived Mail Stays in Gmail",
  trashNote: "Trash Keeps Mail for 30 Days",
  choice: "Your Choice", reply: "Needs Reply", starred: "Starred", vip: "VIP",
} as const;

export interface BulkException { row: InboxRow; why: string[] }

const emails = (n: number) => `${n} ${n === 1 ? "Email" : "Emails"}`;

/** The selected rows he may not mean to clear, each with why. A reply is known only where the message was already read by HAiGEN. */
export function bulkExceptions(rows: readonly InboxRow[], picked: readonly Picked[], userId: string, vips: string[]): BulkException[] {
  const ids = new Set(picked.map((p) => p.rowId));
  const briefs = loadBriefs();
  return rows.filter((r) => ids.has(r.id)).flatMap((row) => {
    const asked = briefFor(row.id, briefs, { userId, account: row.account })?.replyRequirements?.items.length ?? 0;
    const why: string[] = [
      asked > 0 && BULK_PREVIEW_WORDS.reply,
      row.provider_labels.includes("STARRED") && BULK_PREVIEW_WORDS.starred,
      isVip(row.from_address, vips) && BULK_PREVIEW_WORDS.vip,
    ].flatMap((w) => (w ? [w] : []));
    return why.length ? [{ row, why }] : [];
  });
}

export default function BulkPreviewSheet({ verb, picked, exceptions, onConfirm, onCancel }: {
  verb: "archive" | "delete";
  picked: readonly Picked[];
  exceptions: readonly BulkException[];
  onConfirm: (list: Picked[]) => void;
  onCancel: () => void;
}) {
  const [keep, setKeep] = useState(false);
  const out = new Set(keep ? exceptions.map((e) => e.row.id) : []);
  const list = picked.filter((p) => !out.has(p.rowId));
  const word = verb === "archive" ? "Archive" : "Delete";
  return (
    <FormSheet title={`${word} ${emails(list.length)}`} onCancel={onCancel} saveLabel={word} saveDisabled={list.length === 0} onSave={() => onConfirm(list)}>
      {exceptions.length > 0 ? (
        <>
          <Group label={BULK_PREVIEW_WORDS.look}>
            {exceptions.map((e) => (
              <Row key={e.row.id} lead={<KindGlyph kind="mail" />} label={e.row.subject.trim() || "(No Subject)"}
                meta={<EmailFacts facts={[...e.why.map((w) => ({ text: w, tone: "warn" as const })), { text: senderOf(e.row) }]} />} />
            ))}
          </Group>
          <Group label={BULK_PREVIEW_WORDS.choice}>
            <SwitchRow tone="teal" glyph={<Mail className="ic" />} label={BULK_PREVIEW_WORDS.keep} on={keep} onToggle={() => setKeep((k) => !k)} ariaLabel={BULK_PREVIEW_WORDS.keep} />
          </Group>
        </>
      ) : <Note>{BULK_PREVIEW_WORDS.none}</Note>}
      <Note>{verb === "archive" ? BULK_PREVIEW_WORDS.archiveNote : BULK_PREVIEW_WORDS.trashNote}</Note>
    </FormSheet>
  );
}
