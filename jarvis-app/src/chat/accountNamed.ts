// WHICH OF HIS ACCOUNTS A NAME MEANS (26 December 2026). "Checking", "my savings", "the Chase card": the ones he typed on Money and the ones the
// tracker holds, by name or by what kind they are. Read by the app's own reading of "checking is at 3200" and by the chat's tool for it, so both
// land on the same account. More than one: his to say which. None: there is no such account.
import type { Desk } from "./desk";
import { namedBy } from "./matching";

export interface AccountRow { where: "typed" | "tracker"; id: string; name: string }
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function whichAccount(said_: string, desk: Desk): Promise<AccountRow[]> {
  const said = said_.replace(/\s*\b(?:account|balance)\b/gi, "").trim() || "Cash", [typed, m] = await Promise.all([desk.accounts(), desk.money()]);
  const kind = /\bcredit|\bcard\b/i.test(said) ? "credit" : /\bsavings?\b/i.test(said) ? "savings" : /\bchecking\b/i.test(said) ? "checking" : null;
  const fits = (name: string, type: string) => !!namedBy(said, name) || (!!kind && (type.startsWith(kind) || new RegExp(kind, "i").test(name)));
  const rows: AccountRow[] = [...typed.filter((a) => fits(a.data.name, a.data.kind)).map((a) => ({ where: "typed" as const, id: a.id, name: a.data.name })),
    ...m.accounts.filter((a) => fits(a.data.name, a.data.type)).map((a) => ({ where: "tracker" as const, id: a.id, name: a.data.name }))];
  const exact = rows.filter((r) => same(r.name, said));
  return exact.length ? exact : rows;
}
