import { useEffect, useState } from "react";
import { useAccessToken } from "../data/NotesProvider";
import { apiUrl } from "../shared/apiBase";
import { budgetMessage, formatLimit, formatMicro, type BudgetStatus } from "../ai/aiBudget";
import { clearBudgetBlock } from "../ai/budgetBlock";
import { forgetAllowance } from "../ai/allowance";
import { parseDollarsToMicro } from "../ai/limitInput";
import { showToast } from "../shared/toast";
import { LineGlyph } from "../shared/lineIcons";
import { Head, Card, Row, focusField } from "./kit";

/** The field's text for a limit: "5" for $5, "4.50" for $4.50. */
function limitToText(micro: number): string {
  return micro % 1_000_000 === 0 ? String(micro / 1_000_000) : (micro / 1_000_000).toFixed(2);
}

// THE AI SPENDING LIMIT, ON YOUR SUBSCRIPTION (it stood on AI Control until 26 December 2026). Dave's W18 ruling takes AI Control out of Settings,
// and a control stays in Settings "only if it is about the user or their account and changes rarely": how much AI his account may use is that.
// Nothing about the limit changed. It is still only ever what the SERVER last said (Dave, 2026-09-28, a $5 default; since the day it started,
// because he has not chosen a period, so nothing here resets on its own), one explicit Save with the version this screen last saw, and on any
// failure the field goes back to what the server holds. `onStatus` tells the page what the server said, so its own lines never guess.
export default function AllowanceSection({ onStatus }: { onStatus?: (b: BudgetStatus | null) => void }) {
  const token = useAccessToken();
  const [budget, setBudget] = useState<BudgetStatus | null>(null);
  const [limitText, setLimitText] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!token) return;
    let on = true;
    void fetch(apiUrl("/api/ai-usage"), { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { budget?: BudgetStatus | null } | null) => {
        if (on && d?.budget) { setBudget(d.budget); setLimitText(limitToText(d.budget.limitMicrousd)); }
      })
      .catch(() => { /* the balance is a fact or absent, never a guess */ });
    return () => { on = false; };
  }, [token]);
  useEffect(() => { onStatus?.(budget); }, [budget, onStatus]);

  const newLimit = parseDollarsToMicro(limitText);
  const dirty = budget !== null && newLimit !== null && newLimit !== budget.limitMicrousd;
  const saveLimit = async () => {
    if (!budget || newLimit === null || saving) return;
    setSaving(true);
    try {
      const r = await fetch(apiUrl("/api/ai-usage"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ limitMicrousd: newLimit, expectedVersion: budget.version }),
      });
      const d = (await r.json().catch(() => null)) as { budget?: BudgetStatus; error?: string } | null;
      if (d?.budget) { setBudget(d.budget); setLimitText(limitToText(d.budget.limitMicrousd)); }
      else setLimitText(limitToText(budget.limitMicrousd));
      if (r.ok && d?.budget) {
        // The limit changed, so a refusal remembered from before is stale.
        clearBudgetBlock();
        forgetAllowance();
        showToast({ message: `Limit Saved \u00b7 ${formatLimit(d.budget.limitMicrousd)}` });
      } else {
        showToast({ error: true, message: d?.error || "Limit Not Saved \u00b7 Nothing Changed" });
      }
    } catch {
      setLimitText(limitToText(budget.limitMicrousd));
      showToast({ error: true, message: "Limit Not Saved \u00b7 Nothing Changed" });
    } finally {
      setSaving(false);
    }
  };
  if (!budget) return null;
  const atCap = !budget.paused && budget.remainingMicrousd === 0 && budget.limitMicrousd > 0;
  const budgetNote = budget.limitMicrousd === 0 ? budgetMessage({ code: "AI_BUDGET_OFF" })
    : budget.paused ? budgetMessage({ code: "AI_BUDGET_PAUSED" })
    : atCap ? budgetMessage({ code: "AI_BUDGET_REACHED", limitMicrousd: budget.limitMicrousd })
    : null;
  return (
    <>
      <Head label="Your AI Allowance" />
      <Card>
        <Row icon="money" label={`${formatMicro(budget.remainingMicrousd)} Remaining of ${formatLimit(budget.limitMicrousd)}`}
          // A neutral date on a row is a small-caps date fact (§AM F5; 2026-10-05).
          meta={<span className="fact date">{`Since ${new Date(budget.periodStart).toLocaleDateString([], { month: "short", day: "numeric" })}`}</span>} />
        {budget.heldMicrousd > 0 && (
          <Row icon="clock" label="Pending" value={`${formatMicro(budget.heldMicrousd, "up")} Held`} className="set-sub" />
        )}
        <div className="row set-row" onClick={focusField}>
          <LineGlyph name="money" />
          <div className="conn-name">Limit in Dollars</div>
          <input className="set-field" type="text" inputMode="decimal" aria-label="Limit in dollars" value={limitText}
            onChange={(e) => setLimitText(e.target.value)} />
        </div>
        <Row icon="check" label={saving ? "Saving" : "Save Limit"} onClick={dirty && !saving ? () => { void saveLimit(); } : undefined}
          disabled={!dirty || saving} className="set-act" />
      </Card>
      <div className="pad-x"><div className="input-hint">
        {budgetNote ?? "Zero turns paid AI off, and a running call is held at its highest possible cost, so the balance can read a little low"}
      </div></div>
    </>
  );
}
