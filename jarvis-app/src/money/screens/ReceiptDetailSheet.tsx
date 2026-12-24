import { useState } from "react";
import { FormSheet, Group, FieldRow, MenuRow, Row, DeleteRow } from "../../shared/FormSheet";
import { Calendar, FolderKanban, Link2, Paperclip, Tag } from "../../shared/icons";
import { DollarGlyph } from "../../shared/glyphs";
import { showToast } from "../../shared/toast";
import { parseCents } from "../ledger/cents";
import type { Receipt } from "../ledger/types";
import type { TrackerTx } from "../tracker";
import { LinkedFacts } from "../MoneyFacts";
import HistoryList from "./HistoryList";

// ONE RECEIPT (Money ledger, 2026-10-03): edit it, open what was attached,
// see whether it is matched to a payment (and undo that), delete it with a way
// back, and read its history. The edit writes through correctReceipt, which
// records what changed.

export default function ReceiptDetailSheet({ receipt, linked, categories, attachmentName, attachmentUrl, also = [], others = [], onOther, onSave, onUnmatch, onDelete, onCancel }: {
  receipt: Receipt;
  /** The payment this receipt is matched to, when it still exists. */
  linked: TrackerTx | undefined;
  categories: string[];
  /** The attached file's name, when one is attached and still stored. */
  attachmentName: string | undefined;
  /** A ready URL, resolved ahead of the tap so opening it stays inside the tap. */
  attachmentUrl: string | null;
  /** More files of this same receipt (a PDF and a photo of one invoice), each with its ready URL (10/10 item 26). */
  also?: { name: string; url: string | null }[];
  /** Other receipts from the same vendor on the same day, with their totals: the likely duplicates, linked, never merged. */
  others?: { id: string; amount: string; differs: boolean }[];
  onOther?: (id: string) => void;
  onSave: (c: { vendor: string; amount: string; transactionDate: string; category: string }) => Promise<boolean>;
  onUnmatch: () => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  const d = receipt.data;
  const [vendor, setVendor] = useState(d.vendor);
  const [amount, setAmount] = useState((d.amountCents / 100).toFixed(2));
  const [date, setDate] = useState(d.transactionDate);
  const [category, setCategory] = useState(d.category ?? "");
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const valid = vendor.trim().length > 0 && parseCents(amount) !== null && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const save = () => {
    if (!valid) { setTouched(true); return; }
    if (saving) return;
    setSaving(true);
    void onSave({ vendor, amount, transactionDate: date, category }).then((ok) => { if (!ok) setSaving(false); }, () => setSaving(false));
  };
  const openUrl = (url: string | null) => {
    if (!url) { showToast({ error: true, message: "Couldn't Open That File · Try Again in a Moment" }); return; }
    window.open(url, "_blank", "noopener");
  };
  const open = () => openUrl(attachmentUrl);
  // A category the record already has stays pickable even if no other record uses it.
  const names = category && !categories.includes(category) ? [category, ...categories] : categories;
  const options = [{ value: "", label: "None" }, ...names.map((c) => ({ value: c, label: c }))];

  return (
    <FormSheet title="Receipt" onCancel={onCancel} onSave={save} saveDisabled={!valid} saveLabel={saving ? "Saving" : "Save"}>
      <Group label="Receipt">
        <FieldRow tone="red" glyph={<Tag className="ic" />} label="Vendor" ariaLabel="Vendor" value={vendor} onChange={setVendor}
          why={touched && !vendor.trim() ? "Say who was paid" : null} />
        <FieldRow tone="green" glyph={<DollarGlyph />} label="Amount" ariaLabel="Amount" value={amount} onChange={setAmount}
          inputMode="decimal" why={touched && parseCents(amount) === null ? "Type an amount like 12.50" : null} />
        <FieldRow tone="orange" glyph={<Calendar className="ic" />} label="Date" ariaLabel="Date" type="date" value={date}
          onChange={setDate} why={touched && !date ? "Pick the day" : null} />
        <MenuRow tone="purple" glyph={<FolderKanban className="ic" />} label="Category" ariaLabel="Category" value={category}
          word={category || "None"} off={!category} options={options} onPick={setCategory} />
      </Group>
      {attachmentName && (
        <Group label="Attachment">
          {/* No "Tap to Open" under it (2026-10-05, visual catalog gate, R1):
              the row IS the open, with its chevron, and a line that states
              the action the row already is says nothing. */}
          <Row tone="indigo" glyph={<Paperclip className="ic" />} label={attachmentName} onClick={open} chev />
          {also.map((f, i) => <Row key={i} tone="indigo" glyph={<Paperclip className="ic" />} label={f.name} onClick={() => openUrl(f.url)} chev />)}
        </Group>
      )}
      {others.length > 0 && (
        <Group label={others.some((o) => o.differs) ? "Same Vendor and Day · Totals Differ" : "Same Vendor and Day"}>
          {others.map((o) => <Row key={o.id} tone="green" glyph={<DollarGlyph />} label={o.amount} onClick={() => onOther?.(o.id)} chev />)}
        </Group>
      )}
      <Group label="Match">
        {d.linkedTransactionId ? (
          <Row tone="green" glyph={<Link2 className="ic" />} label="Matched to a Payment"
            // The payment's amount, day and name are separate facts, each
            // wearing what it means (2026-10-05, visual catalog gate, R6): it
            // was one joined string in one grey run.
            meta={linked
              ? <LinkedFacts name={linked.data.merchant} sameAs={d.vendor} cents={linked.data.amountCents} day={linked.data.date} />
              : "That Payment Is Gone"} />
        ) : (
          <Row tone="graphite" glyph={<Link2 className="ic" />} label="Not Matched" meta="Counts on Its Own" />
        )}
      </Group>
      {/* UNMATCH IS AN ACTION ROW OF ITS OWN, not a capsule inside the match row (Dave 2026-10-05, locked: no pill on a
          row; the sheet holds every action). The same shape as Remove Paid State on a bill's page. */}
      {d.linkedTransactionId && <Group className="xs-actions"><Row onClick={onUnmatch} label="Unmatch" /></Group>}
      <HistoryList history={d.history} />
      <Group className="xs-actions"><DeleteRow label="Delete Receipt" onClick={onDelete} /></Group>
    </FormSheet>
  );
}
