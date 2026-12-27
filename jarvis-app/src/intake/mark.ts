// ONE NAME FOR EXACTLY THESE FINDINGS AT EXACTLY THESE REVISIONS. The gateway names a pile with it (build.ts), and the conversation names the card it puts
// them on (chat/raised.ts), so an answer for the ones that were shown is never taken for the ones that joined them since. Not a secret and not a proof.
// Pure.
export function fingerprint(of: readonly { key: string; rev: string }[]): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  const all = of.map((f) => `${f.key}=${f.rev}`).sort().join("|");
  for (let i = 0; i < all.length; i++) {
    a = Math.imul(a ^ all.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ all.charCodeAt(i), 0x5bd1e995) >>> 0;
  }
  return `${of.length}.${a.toString(16).padStart(8, "0")}${b.toString(16).padStart(8, "0")}`;
}
/** The day a finding belongs to, where it belongs to one ("…@2026-12-27", build.ts). */
export const dayOfRev = (rev: string): string | null => /@(\d{4}-\d{2}-\d{2})/.exec(rev)?.[1] ?? null;
