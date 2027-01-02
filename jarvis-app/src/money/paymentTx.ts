import type { TrackerService } from "./TrackerService";
import { lastCategoryFor } from "./categoryDefault";

// A PAYMENT THE PERSON SAYS THEY MADE, FILED AS A TRANSACTION (the research standard, rule 5; the live audit of
// 2026-10-19). Capture ("Spent 30 on gas", "I already paid $12 for the bill") and Mark Paid both file the same row, with the
// defaults the New Transaction sheet opens on: the category this merchant last had (else Other) and the first account.
// The defaults are a convenience; a tracker that cannot be read still records the payment.

/** Saves the payment, returning its id (null when the tracker refused it, which saveTx does for an empty merchant, day or amount). */
export async function fileTrackerPayment(
  tracker: Pick<TrackerService, "saveTx" | "load">,
  p: { merchant: string; amountCents: number; date: string; /** What it was read to be, for a merchant his records say nothing about yet. */ category?: string; /** What it was for, said beside where it was. */ what?: string },
  given?: string,
): Promise<string | null> {
  // Money in is a minus, and it is income whoever it came from; it never takes the category of what was spent there.
  const came = p.amountCents < 0;
  let category = came ? "Income" : "Other";
  let account = "";
  try {
    const data = await tracker.load();
    if (!came) category = lastCategoryFor(p.merchant, data.txs, []) ?? p.category ?? category;
    account = data.accounts[0]?.data.name ?? "";
  } catch {
    /* defaults only */
  }
  return tracker.saveTx(null, {
    date: p.date, month: p.date.slice(0, 7), merchant: p.merchant, name: p.what ?? p.merchant,
    amountCents: p.amountCents, category, account,
  }, ...(given ? [given] as const : []));
}
