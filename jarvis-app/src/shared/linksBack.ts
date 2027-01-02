// WHAT A RESTORE DID WITH THE LINKS (M050; the words and the counts only, so the conversation can say them without reaching a store; 2 January 2027).
/** What a restore did with the links: put back, left alone because the field holds something newer, and those whose record is gone. */
export interface LinksBack { back: number; changed: number; gone: number; /** A write that did not go through: said as it is, never as "changed". */ failed?: number }
export const NO_LINKS: LinksBack = { back: 0, changed: 0, gone: 0 };

/** "2 Links Restored · 1 Was Changed Since". Empty when the record had no links to bring back, so a plain restore says what it always said. */
export function linksBackWords(r: LinksBack): string {
  const out: string[] = [], n = (k: number) => `${k} Link${k === 1 ? "" : "s"}`, lead = (k: number) => (out.length ? String(k) : n(k));
  if (r.back) out.push(`${n(r.back)} Restored`);
  if (r.changed) out.push(`${lead(r.changed)} ${r.changed === 1 ? "Was" : "Were"} Changed Since`);
  if (r.gone) out.push(`${lead(r.gone)} ${r.gone === 1 ? "Was" : "Were"} Deleted Since`);
  if (r.failed) out.push(`${lead(r.failed)} Could Not Be Saved`);
  return out.join(" \u00b7 ");
}
