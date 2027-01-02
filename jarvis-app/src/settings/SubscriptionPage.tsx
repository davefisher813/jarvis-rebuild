import { useCallback, useEffect, useState } from "react";
import LargeTitleNav from "../shared/LargeTitleNav";
import { backendConfigured } from "../data/store";
import type { BudgetStatus } from "../ai/aiBudget";
import { WHEN_IT_RUNS_OUT, allowanceSpent } from "../ai/allowance";
import { actsWords, readActs, type Acts } from "../ai/acts";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/commands/errors";
import type { LineIcon } from "../shared/lineIcons";
import AllowanceSection from "./AllowanceSection";
import { AlsoHere, Head, Card, Row } from "./kit";

export { WHEN_IT_RUNS_OUT };

// YOUR SUBSCRIPTION (the second of Settings' five, Dave's W18 ruling, adopted 26 December 2026).
//
// WHAT IS HERE IS WHAT IS TRUE TODAY. His ruled card for HAiGEN's own AI reads: one sentence, the price, the allowance as a plain quantity (never
// tokens or credits), what happens when it runs out, what does not change (an upgrade buys usage, never features), and moving back to his own AI
// plan as his own act on the same card. There is nothing to buy in this app today (legal/content.ts: terms for a purchase nobody can make "arrive
// with the paywall, not before it"), so no price is drawn and no reset date is promised: the allowance is the amount he sets himself, counted
// from the day it started, and raising it is his own act and charges nothing. Everything else of the card is here, in his order. The price, a
// bought allowance and its reset date join this page when they exist; docs/catalog/VISUAL-UPGRADE-2026-12-26.md lists them as not built.
// WHAT COUNTS TOWARD IT (his ruling relayed 1 January 2027, "Conflict 1: repair (i)": the allowance counts diary-filed acts only, AI Actions
// plus Copied briefs, "and the card says so, so he can recount it from his own record"). The number is read from the same Activity record the AI
// Hub draws (ai/acts.ts), since the day the allowance started. It is drawn only when that record was read to the start of the period: a count
// is a fact or absent. The dollar limit above is still what the server holds HAiGEN's own AI to; the hint under this card says so.
export function WhatCounts({ since, client, onActivity }: { since: string; client: RpcClient | null; onActivity?: (() => void) | undefined }) {
  const [acts, setActs] = useState<Acts | null>(null);
  useEffect(() => {
    if (!client) return;
    let on = true;
    void readActs(client, since).then((a) => { if (on) setActs(a); }).catch(() => { /* absent, never a guess */ });
    return () => { on = false; };
  }, [client, since]);
  if (!acts) return null;
  return (
    <>
      <Head label="What Counts Toward It" />
      <Card>
        <Row icon="receipt" label={actsWords(acts)} meta={<span className="fact date">{`Since ${new Date(since).toLocaleDateString([], { month: "short", day: "numeric" })}`}</span>} />
        <Row icon="check" label="AI Actions" value={String(acts.actions)} className="set-sub" />
        <Row icon="export" label="Copied Briefs" value={String(acts.briefs)} className="set-sub" />
        {onActivity && <Row icon="history" label="Count Them Yourself" meta="Activity on the AI Hub Lists Every One" onClick={onActivity} chev />}
      </Card>
      <div className="pad-x"><div className="input-hint">
        Only what is filed in Activity counts: an AI action that finished, or a brief you copied out. A read, a draft and anything that failed do not. The dollar limit above is still what pauses HAiGEN's own AI
      </div></div>
    </>
  );
}

export default function SubscriptionPage({ onBack, onOwnAI, also, client = supabase }: {
  /** The signed-in client the Activity record is read through. A test hands its own. */
  client?: RpcClient | null;
  onBack: () => void;
  /** His own AI plan: the assistants he connects (the AI Hub's Assistants page). */
  onOwnAI?: () => void;
  also?: { label: string; icon: LineIcon; onOpen: () => void }[];
}) {
  const [budget, setBudget] = useState<BudgetStatus | null>(null);
  const heard = useCallback((b: BudgetStatus | null) => setBudget(b), []);
  const spent = allowanceSpent(budget);
  return (
    <div className="screen ruled">
      <LargeTitleNav title="Your Subscription" lead="HAiGEN's own AI works for you inside an allowance you set, and nothing is charged." back="Settings" onBack={onBack} />
      <Card>
        {/* An account that is active is on track, so the key draws it green (2026-10-05, as it stood on Account); the other is a plain fact. */}
        <Row icon="account" label="Your Account" value={backendConfigured ? <span className="fact good">Active</span> : "On This Phone Only"} />
        <Row icon="receipt" label="What You Pay" value="Nothing Today" />
      </Card>
      <AllowanceSection onStatus={heard} />
      {budget && <WhatCounts since={budget.periodStart} client={client} onActivity={onOwnAI} />}
      <Head label={spent ? "It Has Run Out" : "When It Runs Out"} />
      <Card>
        {WHEN_IT_RUNS_OUT.map((l) => <Row key={l.label} icon={l.icon} label={l.label} meta={l.meta} />)}
      </Card>
      <Head label="What Does Not Change" />
      <Card>
        <Row icon="layers" label="Every Feature Stays" meta="More Allowance Is More Use, Never More Features" />
      </Card>
      {onOwnAI && (
        <>
          <Head label="Use Your Own AI Plan" />
          <Card>
            <Row icon="link" label="Connect Your Own AI Plan" meta="Your Claude or ChatGPT Does the Work" onClick={onOwnAI} chev />
          </Card>
        </>
      )}
      <AlsoHere rows={also} />
      <div className="screen-foot" />
    </div>
  );
}
