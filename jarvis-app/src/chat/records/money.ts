// WHAT HE SPENT, WHAT IS COMING DUE AND WHAT IS IN AN ACCOUNT, ASKED ANY WAY (Dave, 26 December 2026: "answer what he spent from the records,
// name the source, never estimate what is not recorded"). Every total is added up from purchases that are written down, in the currency they
// were made in, and the answer says how many there were, how new the newest is, and what it left out. Nothing is converted, nothing is guessed,
// and a balance is only ever the one he typed, with its day.
import type { Read, Refs } from "../oneThing";
import type { TrackerTx } from "../../money/tracker";
import { balanceWords, byCategory, fmtCents, monthlyCents, monthLabel, topMerchants } from "../../money/tracker";
import { amountsHidden, HIDDEN_AMOUNT } from "../../money/amountView";
import { formatMoney } from "../../money/types";
import { billAmount } from "../../money/billView";
import { isPaid } from "../../money/ledger/status";
import { addDays } from "../../schedule/calendar";
import { titleCase } from "../../shared/casing";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import { readSpan, type AskSpan } from "../askSpan";
import { namedBy } from "../matching";
import { answered, aTopic, several, subjectOf } from "./question";
import { dueBills } from "./work";
import type { World } from "./world";

const inCurrency = (cents: number, cur: string) => (cur === "USD" ? fmtCents(cents) : amountsHidden() ? HIDDEN_AMOUNT : `${cur} ${(Math.abs(cents) / 100).toFixed(2)}`);
const curOf = (t: TrackerTx) => t.data.currency ?? "USD";
/** One total for each currency, the biggest first. They are never added together. */
function totals(rows: readonly TrackerTx[]): string {
  const by = new Map<string, number>();
  for (const t of rows) by.set(curOf(t), (by.get(curOf(t)) ?? 0) + Math.abs(t.data.amountCents));
  return [...by.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => inCurrency(n, c)).join(" and ");
}
/** The same purchase brought in twice carries the same fingerprint, and counts once. */
function once(rows: readonly TrackerTx[]): TrackerTx[] {
  const seen = new Set<string>();
  return rows.filter((t) => { const f = t.data.fingerprint; if (!f) return true; if (seen.has(f)) return false; seen.add(f); return true; });
}
/** Two that look like one and carry nothing to tell them apart. Both are counted, and he is told. */
function twins(rows: readonly TrackerTx[]): number {
  const seen = new Map<string, number>();
  for (const t of rows) if (!t.data.ref && !t.data.fingerprint) { const k = [t.data.date, t.data.merchant.toLowerCase(), t.data.amountCents, curOf(t)].join("|"); seen.set(k, (seen.get(k) ?? 0) + 1); }
  return [...seen.values()].filter((n) => n > 1).reduce((s, n) => s + n - 1, 0);
}

// What a word for spending covers, by the bank's own category names and by the plain words he types himself ("spent 30 on lunch").
const GROUPS: [RegExp, RegExp][] = [
  [/^(?:food|eating|eat|meals?)$/, /\b(?:food|restaurants?|fast food|grocer(?:y|ies)|supermarkets?|dining|cafe|coffee|beverages?|lunch|dinner|breakfast|brunch|supper|snacks?|takeout|pizza|meals?)\b/i],
  [/^(?:eating out|restaurants?|dining|takeout|out to eat)$/, /\b(?:restaurants?|fast food|dining|takeout|cafe|lunch|dinner|brunch|breakfast|pizza)\b/i], [/^(?:grocer(?:y|ies)|supermarkets?)$/, /\b(?:grocer(?:y|ies)|supermarkets?)\b/i],
  [/^(?:gas|fuel|gasoline)$/, /\b(?:gas|fuel|gasoline)\b/i], [/^(?:travel|trips?)$/, /\b(?:travel|airlines?|flights?|hotels?|lodging|airbnb|rental cars?)\b/i], [/^(?:subscriptions?)$/, /\b(?:subscriptions?|digital purchase)\b/i],
  [/^(?:transportation|transit|rides?)$/, /\b(?:transport(?:ation)?|transit|uber|lyft|taxi|parking|tolls?|mta|train|gas|fuel)\b/i], [/^(?:fees?|bank fees?|overdrafts?)$/, /\b(?:fees?|overdrafts?)\b/i],
];
function covers(words: string): (t: TrackerTx) => boolean {
  const g = GROUPS.find(([re]) => re.test(words));
  return (t) => (g ? g[1].test(t.data.category) || (/^(?:other|uncategorized)?$/i.test(t.data.category) && g[1].test(t.data.merchant)) : false) || !!namedBy(words, t.data.category) || !!namedBy(words, t.data.merchant) || !!namedBy(words, t.data.name);
}

const SPEND = /\b(?:spen[dt]|spending|spendings|cost(?:ing)? me|paid (?:for|on|to|at)|did i pay|have i paid|bought|buy|purchase[sd]?|expenses?|charges?|charged|going out|transactions?|shell(?:ed)? out|drop(?:ped)? on|blow(?:n)? on|blew on)\b|\bmoney (?:go(?:ne|ing)?|went)\b/;
const EARN = /\b(?:(?:did|have) i (?:make|made|earn(?:ed)?|bring in|brought in|get paid|gotten paid)|income|came in|coming in|deposit(?:s|ed)?|(?<!\b(?:should|could|can|must|shall) )i (?:make|made|earn(?:ed)?))\b/;
const BALANCE = /\b(?:balances?|in (?:my |the )?(?:[a-z]+ )?(?:accounts?|checking|savings|bank)|(?:checking|savings|bank) (?:account|balance)|how much (?:money |cash )?do i have(?: (?:in|on)\b| right| total|$)|net worth|how much money)\b/;
const LEFT = /\b(?:left to spend|safe to spend|can i (?:afford|spend)|afford|(?:money|cash) (?:do i have )?left|how much (?:do i have|have i got|is) left|(?:till|until|before) payday)\b/;
const BUDGET = /\bbudget(?:s|ed)?\b/, SUBS = /\b(?:subscriptions?|subs|recurring charges?|memberships?)\b/, BILL = /\b(?:bills?|autopay|payments? (?:due|coming|coming up)|owe on)\b/;
const VERBS = /\b(?:spen[dt]|spending|cost(?:ing)?|paid|pay(?:ing)?|bought|buy|purchase[sd]?|expenses?|charges?|charged|transactions?|total|money|dollars?|bucks?|amount|biggest|largest|top|most|average|where|categor(?:y|ies)|merchants?|stores?|places?|break ?down|broken down|list|show|going out|blow|drop|shell|sum|altogether|overall|all|time|look(?:s|ing)?|like|much|make|made|earn(?:ed)?|bring|brought|income|deposit(?:s|ed)?|paychecks?|came|get|bank|stuff)\b/;

function fresh(all: readonly TrackerTx[], s: AskSpan, today: string): string {
  const newest = all.reduce((d, t) => (t.data.date > d ? t.data.date : d), "");
  const through = s.to < today ? s.to : today;
  return newest ? (newest < through ? `From Your Finances · Nothing Recorded Since ${shortDate(newest)}` : `From Your Finances · Newest ${shortDate(newest)}`) : "Your Finances Have No Purchases Yet";
}
const down = (w: World) => (w.desk.missed.has("money") ? answered(["Couldn’t read your finances · Nothing is added up"]) : null);

const THE_LAST = /\b(?:last|latest|newest|most recent)\s+(?:thing|purchase|expense|charge|transaction|buy)\b|\b(?:spend|spent|buy|bought|pay for|paid for)\b.*\blast$/;
async function spent(w: World): Promise<Read | null> {
  const { desk } = w, { q } = w.ask, today = desk.today, m = await desk.money(), bad = down(w);
  if (bad) return bad;
  const all = once(m.txs), s = readSpan(q, today, { past: true }) ?? { ...(readSpan("this month", today) as AskSpan) };
  const words = subjectOf(q, VERBS).join(" "), inside = all.filter((t) => t.data.amountCents > 0 && t.data.date >= s.from && t.data.date <= s.to), fits = words ? covers(words) : () => true;
  const rows = inside.filter(fits).sort((a, b) => b.data.date.localeCompare(a.data.date)), about = words ? ` on ${titleCase(words)}` : "";
  const loose = words && GROUPS.some(([re]) => re.test(words)) ? inside.filter((t) => !fits(t) && /^(?:other|uncategorized)?$/i.test(t.data.category)) : [];
  const gap = loose.length ? `${several(loose.length, "Purchase")} With No Category, ${totals(loose)}, Not Counted` : null, src = fresh(all, s, today);
  if (!all.length) return answered(["No Purchases in Your Finances Yet · Tell me one, like “spent 42 on gas”"]);
  // "What was the last thing I bought": one purchase, the newest there is, whatever month it was in.
  const last = THE_LAST.test(q) ? (readSpan(q, today, { past: true }) ? inside : all.filter((t) => t.data.amountCents > 0)).filter(fits).sort((a, b) => b.data.date.localeCompare(a.data.date))[0] : undefined, bare = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (last) return answered([`Last Purchase${bare(last.data.merchant).includes(bare(words)) ? "" : about} · ${last.data.merchant} · ${inCurrency(last.data.amountCents, curOf(last))}, ${shortDate(last.data.date)}`, src], [{ kind: "transaction", id: last.id, label: last.data.merchant }]);
  if (!rows.length && words && !aTopic(words)) return null;
  if (!rows.length) return answered([`${s.label} · Nothing Recorded${about}`, gap, src]);
  const two = twins(rows), twin = two ? `${several(two, "Purchase")} ${two === 1 ? "Looks" : "Look"} Like a Double · Counted Here, Worth a Look` : null, ref = (t: TrackerTx): Refs[number] => ({ kind: "transaction", id: t.id, label: t.data.merchant });
  if (/\b(?:biggest|largest|most expensive|highest)\b/.test(q)) { const top = [...rows].sort((a, b) => b.data.amountCents - a.data.amountCents).slice(0, 3); return answered([`${s.label} · Biggest ${top.length === 1 ? "Purchase" : "Purchases"}`, ...top.map((t) => `${t.data.merchant} · ${inCurrency(t.data.amountCents, curOf(t))}, ${shortDate(t.data.date)}`), src]); }
  // What it was for comes first, then when: "Food This Month · $96.00".
  const span = /^(?:This|Last|Next|Today|Yesterday|Tomorrow|Since|Before|After)\b/.test(s.label) ? s.label : /^The /.test(s.label) ? `in ${s.label}` : /,/.test(s.label) || s.from === s.to ? `on ${s.label}` : `in ${s.label}`;
  const head = words ? `${titleCase(words)} ${span} · ${totals(rows)}` : `${s.label} · ${totals(rows)}`;
  const list = /^(?:what (?:did|have) i (?:buy|bought|purchase)|list|show|which)\b|\btransactions?\b/.test(q) || (s.from === s.to && !/^how much/.test(q));
  const parts = !words || rows.some((t) => t.data.category !== rows[0]!.data.category) ? byCategory(rows.filter((t) => curOf(t) === "USD")).slice(0, 5) : [];
  const where = /\b(?:merchants?|stores?|places?)\b/.test(q) || (words && parts.length < 2) ? topMerchants(rows.filter((t) => curOf(t) === "USD"), 4) : parts;
  return answered([head, list || rows.length <= 3 ? rows.slice(0, 10).map((t) => `${t.data.merchant} · ${inCurrency(t.data.amountCents, curOf(t))}${s.from === s.to ? "" : `, ${shortDate(t.data.date)}`}`).join("\n") : where.length > 1 ? where.map(([n, c]) => `${titleCase(n)} · ${fmtCents(c)}`).join("\n") : null, several(rows.length, "Purchase"), gap, twin, src], list ? rows.slice(0, 10).map(ref) : []);
}

async function earned(w: World): Promise<Read> {
  const { desk } = w, m = await desk.money(), bad = down(w);
  if (bad) return bad;
  const all = once(m.txs), s = readSpan(w.ask.q, desk.today, { past: true }) ?? (readSpan("this month", desk.today) as AskSpan), rows = all.filter((t) => t.data.amountCents < 0 && t.data.date >= s.from && t.data.date <= s.to);
  return answered([rows.length ? `${s.label} · ${totals(rows)} Came In` : `${s.label} · No Money In Recorded`, ...rows.slice(0, 5).map((t) => `${t.data.merchant} · ${inCurrency(Math.abs(t.data.amountCents), curOf(t))}, ${shortDate(t.data.date)}`), fresh(all, s, desk.today)]);
}

async function balance(w: World): Promise<Read | null> {
  const { desk } = w, { q } = w.ask, m = await desk.money(), typed = (await w.accounts?.().catch(() => null)) ?? [];
  const words = subjectOf(q, /\b(?:balances?|accounts?|bank|money|cash|total|much|have|left|net worth|worth)\b/).join(" "), type = /\bchecking\b/.test(q) ? "checking" : /\bsavings?\b/.test(q) ? "savings" : /\bcredit\b/.test(q) ? "credit card" : null;
  const a = m.accounts.filter((x) => (type ? x.data.type === type || x.data.name.toLowerCase().includes(type) : words ? !!namedBy(words, x.data.name) : true)), t = typed.filter((x) => (type ? x.data.name.toLowerCase().includes(type.split(" ")[0]!) || (type === "savings" && x.data.kind === "savings") : words ? !!namedBy(words, x.data.name) : true));
  const what = type ? `Your ${titleCase(type)} Balance` : words ? `A Balance for ${titleCase(words)}` : "An Account Balance";
  if (!a.length && !t.length && !type && words && !aTopic(words)) return null;
  if (!a.length && !t.length) return answered([`${what} Isn’t in Your Records`, m.accounts.length + typed.length ? `Accounts I Have · ${[...m.accounts.map((x) => x.data.name), ...typed.map((x) => x.data.name)].join(", ")}` : "No account has been added, and your bank is not connected"]);
  const lines = [...a.map((x) => `${x.data.name} · ${balanceWords(x.data, fmtCents)}`), ...t.map((x) => `${x.data.name} · ${formatMoney(x.data.balance)}${x.data.asOf ? `, as of ${shortDate(x.data.asOf)}` : ""}`)];
  return answered([...lines, "The Balance You Typed In · Your bank is not connected"], [...t.map((x) => ({ kind: "account", id: x.id, label: x.data.name }))]);
}

async function leftOver(w: World): Promise<Read> {
  const l = (await w.left?.().catch(() => null)) ?? null;
  if (!l) return answered(["I Can’t Work That Out Yet · It needs your payday and paycheck in Finances"]);
  return answered([l.short ? `${formatMoney(Math.abs(l.amount))} Short Until ${weekdayShortDate(l.payday)}` : `${formatMoney(l.amount)} Left Until ${weekdayShortDate(l.payday)}`, "Your Paycheck, Less the Bills Due Before Then and What You Set Aside"]);
}

async function budget(w: World): Promise<Read> {
  const { desk } = w, { q } = w.ask, m = await desk.money(), month = desk.today.slice(0, 7), b = m.budgets.find((x) => x.data.month === month);
  const bad = down(w); if (bad) return bad;
  if (!b) return answered([`No Budget for ${monthLabel(month)}`]);
  const words = subjectOf(q, new RegExp(`${BUDGET.source}|${VERBS.source}|\\b(?:over|under|left|remaining|track|within|doing|look(?:ing)?|month)\\b`)).join(" "), rows = once(m.txs).filter((t) => t.data.date.startsWith(month) && t.data.amountCents > 0 && curOf(t) === "USD"), did = new Map(byCategory(rows));
  const cats = Object.entries(b.data.allocations).filter(([n]) => !words || !!namedBy(words, n) || covers(words)({ id: "", data: { category: n, merchant: "", name: "" } } as TrackerTx));
  if (!cats.length) return answered([`No Budget${words ? ` for ${titleCase(words)}` : ""} in ${monthLabel(month)}`]);
  const line = ([n, limit]: [string, number]) => { const used = did.get(n) ?? 0; return `${titleCase(n)} · ${used > limit ? `${fmtCents(used - limit)} Over` : `${fmtCents(limit - used)} Left`} of ${fmtCents(limit)}`; };
  return answered([`${monthLabel(month)} Budget`, ...cats.slice(0, 8).map(line), fresh(m.txs, { from: month + "-01", to: desk.today, label: "" }, desk.today)]);
}

async function subs(w: World): Promise<Read> {
  const m = await w.desk.money(), on = m.subs.filter((s) => s.data.status === "active"), bad = down(w);
  if (bad) return bad;
  if (!on.length) return answered(["No Subscriptions in Your Finances"]);
  return answered([`${several(on.length, "Subscription")} · ${fmtCents(on.reduce((n, s) => n + monthlyCents(s.data), 0))} a Month`, ...on.slice(0, 12).map((s) => `${s.data.merchantName} · ${fmtCents(s.data.amountCents)} ${s.data.frequency}`)]);
}

/** Bills: what is coming, one by its name, and whether it is paid. */
export async function bills(w: World): Promise<Read | null> {
  const { desk } = w, { q } = w.ask, today = desk.today, ledger = await desk.bills(), tasks = await desk.tasks();
  if (desk.missed.has("bills")) return answered(["Couldn’t read your bills · Nothing is worked out from them"]);
  const said = subjectOf(q, /\b(?:bills?|due|coming|up|upcoming|autopay|payments?|pay|paid|owe|late|overdue|amount|total|month|week|unpaid|left|money|cost|costs|yet|already|soon|set|automatically|have)\b/).join(" ");
  const paidAsk = /^(?:did|have|has|is|was)\b.*\b(?:pay|paid)\b/.test(q);
  if (said) {
    const mine = ledger.filter((b) => namedBy(said, b.data.vendor)).sort((a, b) => (b.data.dueDate ?? "").localeCompare(a.data.dueDate ?? "")), old = tasks.filter((t) => !!t.data.bill && namedBy(said, t.data.text));
    const tx = once((await desk.money()).txs).filter((t) => t.data.amountCents > 0 && (namedBy(said, t.data.merchant) || namedBy(said, t.data.name))).sort((a, b) => b.data.date.localeCompare(a.data.date));
    const b = mine.find((x) => !isPaid(x.data)) ?? mine[0], name = b?.data.vendor ?? old[0]?.data.text ?? titleCase(said);
    if (!mine.length && !old.length && !(paidAsk && tx.length)) {
      if ((!paidAsk && !BILL.test(q)) || !aTopic(said)) return null;
      if (paidAsk) return answered([`I Can’t Find a Payment for ${titleCase(said)}`, "From Your Bills and Your Finances"]);
      // It may be a word he meant some other way, so the AI is asked where it is on, and this is what is said where it is not.
      return { kind: "unsure", otherwise: answered([`No Bill Called ${titleCase(said)}`, "From Your Bills and Your Finances"]) };
    }
    if (paidAsk) {
      const last = mine.filter((x) => isPaid(x.data)).sort((a, b_) => (b_.data.paidAt ?? "").localeCompare(a.data.paidAt ?? ""))[0], owed = mine.find((x) => !isPaid(x.data)), when = last?.data.paidAt?.slice(0, 10) ?? old.find((t) => t.data.lastDone)?.data.lastDone ?? tx[0]?.data.date;
      if (owed && (!when || (owed.data.dueDate ?? "") > when)) return answered([`Not Yet · ${name}, ${billAmount(owed.data)}${owed.data.dueDate ? `, Due ${shortDate(owed.data.dueDate)}` : ""}`, when ? `Last Paid ${shortDate(when)}` : null], [{ kind: "bill", id: owed.id, label: owed.data.vendor }]);
      if (when) return answered([`Yes · ${name}, Paid ${shortDate(when)}`, tx[0] && tx[0].data.date === when ? inCurrency(tx[0].data.amountCents, curOf(tx[0])) : null], last ? [{ kind: "bill", id: last.id, label: name }] : old[0] ? [{ kind: "task", id: old[0].id, label: name }] : []);
      return answered([`I Can’t Find a Payment for ${name}`, "From Your Bills and Your Finances"]);
    }
    const all = (await dueBills(w, "9999-99-99")).filter((x) => namedBy(said, x.name)), n = all[0];
    if (n) return answered([`${n.name} · ${n.amount}, ${n.due ? (n.late ? `Was Due ${shortDate(n.due)}` : `Due ${weekdayShortDate(n.due)}`) : "No Due Date"}`, n.autopay ? "Set to Autopay" : null], all.map((x) => x.ref));
    if (b) return answered([`${name} · ${billAmount(b.data)}, Paid ${shortDate(b.data.paidAt!.slice(0, 10))}`], [{ kind: "bill", id: b.id, label: name }]);
    return null;
  }
  const s = readSpan(q, today) ?? { from: today, to: addDays(today, 30), label: "The Next 30 Days" }, late = /\b(?:late|overdue|past due)\b/.test(q);
  const rows = (await dueBills(w, late ? addDays(today, -1) : s.to)).filter((b) => late || b.late || (b.due ?? "") >= s.from), undated = late ? 0 : (await dueBills(w, "9999-99-99")).filter((b) => !b.due).length;
  const label = late ? "Late" : s.label;
  if (!rows.length) return answered([`${label} · No Bills Due`, undated ? `${several(undated, "Bill")} With No Due Date` : null, "From Your Bills"]);
  const by = new Map<string, number>(); for (const b of rows) by.set(b.currency, (by.get(b.currency) ?? 0) + b.cents);
  return answered([`${label} · ${several(rows.length, "Bill")}, ${[...by.entries()].map(([c, n]) => inCurrency(n, c)).join(" and ")}`, ...rows.slice(0, 12).map((b) => `${b.name} · ${b.amount}, ${b.when}${b.autopay ? ", Autopay" : ""}`), undated ? `${several(undated, "More Bill")} With No Due Date` : null], rows.map((b) => b.ref));
}

export async function aboutMoney(w: World): Promise<Read | null> {
  const { q, asks } = w.ask;
  if (!asks && !/^(?:my |the )?(?:bills|spending|subscriptions|budget|balance|expenses|transactions|(?:biggest|largest|top|most expensive|last|latest) (?:purchase|expense|charge|transaction)s?)\b/.test(q)) return null;
  if (/\b(?:price of|how much (?:is|are|does|do|would) (?:a|an|the)? ?(?:\w+ )*(?:cost|worth|go for))\b/.test(q) && !/\bbill\b/.test(q) && !(await w.desk.bills()).some((b) => namedBy(subjectOf(q, /\b(?:cost|price|worth|go|much)\b/).join(" "), b.data.vendor))) return null;
  if (LEFT.test(q) && !BUDGET.test(q)) return leftOver(w);
  if (BUDGET.test(q)) return budget(w);
  if (SUBS.test(q) && !SPEND.test(q)) return subs(w);
  if (BALANCE.test(q)) return balance(w);
  if (BILL.test(q)) { const b = await bills(w); if (b) return b; }
  if (/^(?:did|have) i (?:already )?(?:pay|paid)\b|\b(?:is|was) .* paid\b/.test(q)) { const b = await bills(w); if (b) return b; }
  if (EARN.test(q) && !/\bmake (?:it|sure|a|an|the)\b/.test(q)) return earned(w);
  if (SPEND.test(q) && !/^(?:should|can|could|would|do i (?:need|have) to|where can)\b/.test(q) && !/\b(?:need|have|want|should) (?:to )?buy\b|\btime\b|\bbuy (?:today|tomorrow)\b/.test(q)) return spent(w);
  // "When is rent due", "how much is the electric": one of his bills by its name, with no word that says bill.
  if (/^(?:when|how much|what)\b/.test(q) && /\b(?:due|how much|cost)\b/.test(q)) return bills(w);
  return null;
}
