// A DRAFT STATES NO AMOUNT HE DID NOT GIVE IT (10/10 item 25, Astra: "Suggest a reply using verified details ... Prepare a donor
// thank-you. Verify amount and source"). A drafted thank-you that says "$500" when nothing he asked for or holds says $500 is the
// model filling a gap, and a wrong amount in a thank-you is worse than none. The model is told not to; this is the check in code that
// does not depend on it listening. It reads the draft as it stands, his own edits included, and names every amount that appears in
// none of the words it was given. It changes nothing in the draft: it is his message, and he is the one who sends it.
//
// Pure, no services: the sheet that uses it performs no writes and holds no data service, which is that sheet's own law.

const WORD: Record<string, number> = { hundred: 100, thousand: 1000, k: 1000, grand: 1000, million: 1_000_000 };

/** Every amount of money a text states, in cents: "$500", "$1,250.50", "500 dollars", "5k", "two hundred dollars" is not read. */
export function amountsIn(text: string): { said: string; cents: number }[] {
  const out: { said: string; cents: number }[] = [];
  const re = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s?(k|thousand|million|grand)?\b|\b(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s?(k|thousand|million|grand)?\s?(?:dollars|bucks|usd)\b/gi;
  for (const m of text.matchAll(re)) {
    const whole = (m[1] ?? m[4] ?? "").replace(/,/g, "");
    const frac = m[2] ?? m[5] ?? "";
    const mult = WORD[(m[3] ?? m[6] ?? "").toLowerCase()] ?? 1;
    const n = Number(whole + frac) * mult;
    if (Number.isFinite(n) && n > 0) out.push({ said: m[0].trim(), cents: Math.round(n * 100) });
  }
  return out;
}

/** The amounts in the draft that appear in none of the known texts (what he asked it to say, and this person's own records). */
export function unbackedAmounts(draft: string, known: readonly string[]): string[] {
  const have = new Set(known.flatMap((k) => amountsIn(k)).map((a) => a.cents));
  const seen = new Set<number>();
  const out: string[] = [];
  for (const a of amountsIn(draft)) {
    if (have.has(a.cents) || seen.has(a.cents)) continue;
    seen.add(a.cents);
    out.push(a.said);
  }
  return out;
}

/** The one line the sheet says about it, or null. Two fragments, cause then fix (the short-copy law). */
export function unbackedLine(draft: string, known: readonly string[]): string | null {
  const loose = unbackedAmounts(draft, known);
  if (!loose.length) return null;
  return `${loose.slice(0, 2).join(" and ")} ${loose.length > 1 ? "Are" : "Is"} Not in Your Records · Check ${loose.length > 1 ? "Them" : "It"} Before Sending`;
}
