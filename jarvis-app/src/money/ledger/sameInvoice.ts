// THE SAME INVOICE, TWICE (10/10 item 26, Astra: "Share the same invoice as a PDF and photo. Link likely duplicates, preserve the
// source and flag conflicting totals."). An exact repeat was already one record (fingerprint.ts). What was not caught: the same
// vendor on the same day read with two different totals, which is two fingerprints and was saved twice in silence.
//
// Worked out when it is read, never stored: it is always true to the receipts as they are now, a corrected total clears it by
// itself, and nothing is merged or removed for him. Two real purchases at one shop on one day look the same from here, so this only
// ever says so and links the two; it never decides which is right.
import { normalizeVendor } from "./fingerprint";
import type { Receipt } from "./types";

const key = (r: Receipt): string => normalizeVendor(r.data.vendor) + "|" + r.data.transactionDate;

/** The other receipts from the same vendor on the same day. */
export function otherCopies(all: readonly Receipt[], r: Receipt): Receipt[] {
  const k = key(r);
  return all.filter((x) => x.id !== r.id && key(x) === k);
}

/** True when another receipt from the same vendor on the same day carries a different total. */
export function totalsDiffer(all: readonly Receipt[], r: Receipt): boolean {
  return otherCopies(all, r).some((x) => x.data.amountCents !== r.data.amountCents || x.data.currency !== r.data.currency);
}
