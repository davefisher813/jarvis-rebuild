import { LineGlyph } from "../shared/lineIcons";
import { useState } from "react";
import { draftStore } from "../shared/draftStore";
import type { Recurrence, BillInfo } from "../notes/types";
import { FormSheet, Group, FieldRow, TextRow, MenuRow, SwitchRow, DeleteRow, Note, Row } from "../shared/FormSheet";
import { Calendar, Link2 } from "../shared/icons";
import { DollarGlyph, RepeatGlyph, WalletGlyph } from "../shared/glyphs";
import { monthDay, payHref } from "./bills";
import { parseCents } from "./ledger/cents";
import { cleanCurrency } from "./ledger/validate";
import { DEFAULT_CURRENCY, billEvery, type BillRecurrence } from "./ledger/types";
import { DateChipsRow } from "../shared/DateChips";

export interface BillDraft {
  text: string;
  due: string; // "" = none
  // "yearly" exists only for a ledger bill (the legacy task never had it).
  recurrence: Recurrence | BillRecurrence | null;
  bill: BillInfo;
  // LEDGER BILLS ONLY (Money ledger, lane B): free notes, and the ISO code the
  // amount is in. Absent on a legacy bill, which has neither.
  notes?: string;
  currency?: string;
}


// THE BILL SHEET ON THE SHEET BAR (2026-09-02). ~10 bills entered once, then
// it runs itself, so this form optimizes for the first five minutes: name,
// amount, when, done. The name is the row; the amount, the next due date
// and the pay link are typed at the right of their labels; Repeats opens
// the dropdown; Autopay is a switch, with the truthful frame under it (it
// changes what JARVIS SAYS about the bill, never what happens).
// A DRAFT THAT SURVIVES THE APP (the Logging Standard, rule 8, 2026-10-17): a
// new bill's name is written on every keystroke and spent by the save that
// used it or by an explicit Cancel; the scrim keeps it.
const BILL_DRAFT = draftStore("jarvis.bill.draft.v1");

export default function BillSheet({ mode, initial, paidOn, ledger = false, onSave, onMarkPaid, onDelete, onCancel }: {
  // UP-CORE-13 (2026-09-05): "paid" is a new bill that already happened, the
  // shape a read receipt produces. Same form, same fields; what changes is
  // that the sheet says which day it was paid and Save files it as a record
  // rather than as something still owed.
  mode: "new" | "edit" | "paid";
  initial?: BillDraft;
  // The day the receipt says it was paid. Shown, never invented: the caller
  // falls back to today, which is the one date a person can check at a glance.
  paidOn?: string;
  // A ledger bill (the only kind that is made now) is checked the ledger's way
  // (a strict amount, a real currency code), carries notes and a currency, and
  // starts as Once: a schedule is the person's choice, never a default. A
  // legacy bill task being edited keeps the sheet it always had.
  ledger?: boolean;
  onSave: (d: BillDraft) => void | Promise<boolean | void>;
  /** The row's one verb, kept in its sheet (Dave 2026-10-05: the sheet holds every action). Only a bill that can still be paid. */
  onMarkPaid?: () => void;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  // A new sheet reopens on the draft the last one was killed with; a name the
  // caller hands in wins only when there is no draft (the typing is his).
  const [text, setTextState] = useState(() => (mode === "new" ? BILL_DRAFT.read() : "") || initial?.text || "");
  const setText = (v: string) => { setTextState(v); if (mode === "new") BILL_DRAFT.write(v); };
  const [amount, setAmount] = useState(initial ? String(initial.bill.amount) : "");
  const [due, setDue] = useState(initial?.due ?? "");
  // HMN-F-04 (2026-09-05): a once bill stores recurrence null, and `??`
  // read that null as "unset" and put Monthly in the menu. Saving an edit
  // (to fix an amount, say) then turned the bill recurring for good. Only a
  // NEW bill gets the monthly default; an edit shows what is stored.
  const [recurrence, setRecurrence] = useState<BillDraft["recurrence"]>(initial ? initial.recurrence : ledger ? null : "monthly");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? "");
  const [autopay, setAutopay] = useState(!!initial?.bill.autopay);
  const [payUrl, setPayUrl] = useState(initial?.bill.payUrl ?? "");
  const [touched, setTouched] = useState(false);
  // B12's fix (MoneyFlow's Account/Payday sheets), generalized: Save creates
  // a bill, so two taps created two. The first valid tap latches.
  // HMN-F-09 (2026-09-05): the latch had no way back, so a failed save read
  // "Saving" until Cancel threw the typed bill away. The parent's false (or
  // a throw) lifts it, the same unlatch every other sheet does.
  const [saving, setSaving] = useState(false);

  const amountOk = ledger
    ? parseCents(amount) !== null
    : amount.trim() !== "" && Number.isFinite(Number(amount)) && Number(amount) > 0;
  const valid = text.trim().length > 0 && amountOk;
  // Blank means dollars; anything else must be a real ISO code. The service
  // refuses a bad one too, this just says so before the tap is spent.
  const currencyOk = !ledger || cleanCurrency(currency) !== null;
  const save = () => {
    if (!valid || !currencyOk) { setTouched(true); return; }
    if (saving) return;
    setSaving(true);
    const url = payUrl.trim();
    const r = onSave({
      text: text.trim(),
      due,
      recurrence,
      ...(ledger ? { notes: notes.trim(), currency: cleanCurrency(currency) ?? DEFAULT_CURRENCY } : {}),
      bill: {
        amount: ledger ? (parseCents(amount) ?? 0) / 100 : Number(amount),
        ...(autopay ? { autopay: true } : {}),
        // Accept bare domains: "coned.com" becomes a working link.
        ...(url ? { payUrl: /^https?:\/\//i.test(url) ? url : "https://" + url } : {}),
      },
    });
    void Promise.resolve(r).then((ok) => {
      if (ok === false) { setSaving(false); return; }
      if (mode === "new") BILL_DRAFT.clear();
    }, () => setSaving(false));
  };
  // Cancel is the explicit discard, so it spends the draft; the scrim keeps it.
  const cancel = () => { if (mode === "new") BILL_DRAFT.clear(); onCancel(); };

  return (
    <FormSheet title={mode === "paid" ? "From a Receipt" : mode === "new" ? "New Bill" : "Edit Bill"} onCancel={cancel} onDismiss={onCancel} onSave={save} saveDisabled={!valid} saveLabel={saving ? "Saving" : "Save"}>
      <Group label="Bill">
        {/* A NEW BILL OPENS ON ITS NAME, KEYBOARD UP; RETURN ON THE AMOUNT SAVES (the Logging Standard, rules 1 and 4,
            2026-10-17). An edit opens quiet. */}
        <FieldRow tone="yellow" glyph={<WalletGlyph />} value={text} onChange={setText} placeholder="e.g. Rent" ariaLabel="Bill name"
          why={touched && !text.trim() ? "Add the bill's name" : null} right={false} autoFocus={mode === "new"} enterKeyHint="next"
          onEnter={() => document.querySelector<HTMLInputElement>('.form-sheet input[aria-label="Amount in dollars"]')?.focus()} />
        <FieldRow tone="green" glyph={<DollarGlyph />} label="Amount" value={amount} onChange={setAmount} placeholder="0" inputMode="decimal"
          ariaLabel="Amount in dollars" why={touched && !amountOk ? "Add an amount above zero" : null} enterKeyHint="go" onEnter={save} />
      </Group>
      {/* UP-CORE-13: what this Save will record, said before it happens. The
          words are the ones bills.ts already uses for a manual payment. It is
          the note under a group, so it is the sheet's one field note (§AM F6). */}
      {mode === "paid" && paidOn && <Note>Files as paid {monthDay(paidOn)}</Note>}
      <Group label="When">
        <DateChipsRow tone="orange" glyph={<Calendar className="ic" />} label="Next Due" optional value={due} onChange={setDue} ariaLabel="When it is next due" dateLabel="Next due" clearable />
        <MenuRow tone="sky" glyph={<RepeatGlyph />} label="Repeats" value={recurrence ?? "once"} ariaLabel="Repeats"
          options={[
            { value: "monthly", label: "Monthly" }, { value: "weekly", label: "Weekly" },
            ...(ledger ? (["every_2_months", "quarterly", "every_6_months", "yearly"] as const).map((value) => ({ value, label: billEvery(value) })) : []),
            { value: "once", label: "Once" },
          ]}
          onPick={(v) => setRecurrence(v === "once" ? null : (v as BillDraft["recurrence"]))} />
      </Group>
      <Group label="Paying">
        <SwitchRow tone="blue" glyph={<RepeatGlyph />} label="Autopay" meta={autopay ? "It pays itself" : "I pay it"} on={autopay}
          onToggle={() => setAutopay((a) => !a)} ariaLabel="Autopay" />
        <FieldRow tone="indigo" glyph={<Link2 className="ic" />} label="Pay Link" type="url" value={payUrl} onChange={setPayUrl} optional
          placeholder="Paste a Link" ariaLabel="Pay link" />
      </Group>
      {ledger && (
        <Group label="More" optional>
          <TextRow value={notes} onChange={setNotes} placeholder="Notes" ariaLabel="Notes" rows={2} />
          {/* Small and last: nearly every bill is in dollars, so this row only
              asks to be seen by the one who needs it. */}
          <FieldRow label="Currency" value={currency} onChange={(v) => setCurrency(v.toUpperCase())} placeholder={DEFAULT_CURRENCY}
            ariaLabel="Currency" why={touched && !currencyOk ? "Use a three letter currency code like USD" : null} />
        </Group>
      )}
      {mode === "edit" && onMarkPaid && (
        <Group className="xs-actions">
          <Row onClick={onMarkPaid} chev label="Mark Paid" />
          {/* The bank's page, one tap past the bill's details (M073, fine:89). */}
          {!ledger && initial?.bill.payUrl && <a className="row xs-row bill-pay" href={payHref(initial.bill.payUrl)} target="_blank" rel="noopener noreferrer"><LineGlyph name="link" />Open Pay Link</a>}
        </Group>
      )}
      {mode === "edit" && onDelete && (
        <Group className="xs-actions"><DeleteRow label="Delete Bill" onClick={onDelete} /></Group>
      )}
    </FormSheet>
  );
}
