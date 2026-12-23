// AMOUNTS HIDDEN (fine:88 "Private view toggle"; Dave, 22 December 2026: where a pick and the current app disagree, the pick wins). One
// switch read by the two money formatters every amount on a page goes through (types.ts formatMoney, tracker.ts fmtCents). Per device,
// because it is about who can see this screen. What he is asked to approve, and what he types, always say the number.
const KEY = "jarvis.money.hidden.v1";
export const HIDDEN_AMOUNT = "$\u2022\u2022\u2022";
export function amountsHidden(): boolean {
  try { return localStorage.getItem(KEY) === "on"; } catch { return false; }
}
export function setAmountsHidden(on: boolean): void {
  try { if (on) localStorage.setItem(KEY, "on"); else localStorage.removeItem(KEY); } catch { /* shown, as before */ }
}
