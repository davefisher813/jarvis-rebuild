import { PageHero } from "../../core/CorePage";
import { useState } from "react";
import type { RefillState } from "../refillRunway";
import { needsRefillCall, refillOffer, REFILL_CALL_WITHIN_DAYS, REFILL_CALL_WITHIN_DOSES } from "../refillRunway";
import { shortDateFromMs } from "../../shared/dateFormat";
import BackPill from "../../shared/BackPill";

// REFILL RUNWAY (Part 4, top 3; Health Push D). Counts down remaining doses
// from real Took It taps, and lands the pharmacy call as an offer on the
// PARENT's list, never a badge on the athlete's. Pure logistics: no
// medication is ever named on this screen. The fill is two facts (filled
// when, and how many of the fill are taken) and two tiles: doses left, an
// exact count, white; and the runway, a projection from the pace, so sky
// (an estimate), shown once there is a pace to count it from. Each tile
// turns amber only when its own number crosses its own threshold. The form
// takes the day it was received, so a
// fill logged on Tuesday for a bottle picked up Sunday counts from Sunday.
export default function RefillRunwayScreen({
  state, onLogFill, onLandParentTask, onBack, backLabel = "Health",
}: {
  state: RefillState;
  onLogFill: (dosesInFill: number, filledAt: number) => void;
  onLandParentTask: () => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  const [count, setCount] = useState("30");
  const [received, setReceived] = useState(localDay());
  // 2026-09-14 (the reference's "Correct the recorded balance"): what is
  // actually in the bottle now becomes a fill that starts now, so the count
  // down resumes from the truth without touching any logged dose.
  const [balance, setBalance] = useState("");
  const balanceValid = /^\d+$/.test(balance.trim());
  const offer = refillOffer(state);
  const valid = Number(count) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(received);

  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="Refill Runway" lead="How long this fill lasts at the doses you log." />

      <div className="pad-x"><div className="card pad">
        {state.hasFill ? (
          <>
            <div className="facts">
              {state.filledAt !== undefined && <span className="fact date">Filled {shortDateFromMs(state.filledAt)}</span>}
              <span className="fact"><b>{state.taken}</b> of <b>{state.dosesInFill}</b> Taken</span>
            </div>
            <div className="stat-row stat-row-gap stat-hblue">
              {/* Each tile is amber only when ITS OWN number is near its own
                  limit (§AM: near a limit), so the amber lands on the number
                  that is short. Doses left is exact (white); the runway is
                  worked out from the pace (sky, an estimate). The runway
                  tile shows only once there is a pace to count it from: a
                  "Not Yet" tile states nothing (§AK). */}
              <div className={"stat-tile" + (state.remaining <= REFILL_CALL_WITHIN_DOSES ? " stat-warn" : "")}><div className="stat-num">{state.remaining}</div><div className="stat-label">Doses Left</div></div>
              {state.runwayDays !== undefined && (
                <div className={"stat-tile " + (state.runwayDays <= REFILL_CALL_WITHIN_DAYS ? "stat-warn" : "stat-sky")}><div className="stat-num">{state.runwayDays}</div><div className="stat-label">Days of Runway</div></div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="p3-q">No Fill Logged Yet</div>
            <div className="bp-sub">Log what the pharmacy filled and this counts down on its own.</div>
          </>
        )}
      </div></div>
      {/* The method is a note under the card, not a third grey inside it
          (§AK): the same quiet footer settings/kit.tsx Foot draws. */}
      {state.hasFill && <div className="pad-x"><div className="input-hint">Counted from real taps on Took It, never a guess.</div></div>}

      {needsRefillCall(state) && offer && (
        <div className="pad-x"><div className="card pad">
          <div className="conn-name">Worth a Call Soon</div>
          <div className="bp-sub">Lands on the parent's list, not here.</div>
          <button className="btn btn-primary btn-block" onClick={onLandParentTask}>Land It on the Parent's List</button>
        </div></div>
      )}

      <div className="sh2 sh2-quiet"><span className="t">Log a New Fill</span></div>
      <div className="pad-x"><div className="card pad">
        <div className="field">
          <div className="input-label">Doses in This Fill</div>
          <input className="input" type="number" inputMode="numeric" min={1} value={count} onChange={(e) => setCount(e.target.value)} aria-label="Doses in this fill" />
        </div>
        <div className="field">
          <div className="input-label">Received On</div>
          <input className="input" type="date" value={received} onChange={(e) => setReceived(e.target.value)} aria-label="Received on" />
        </div>
        <button
          className="btn btn-secondary btn-block"
          disabled={!valid}
          onClick={() => onLogFill(Number(count), new Date(received + "T12:00:00").getTime())}
        >
          Log the Fill
        </button>
      </div></div>

      {state.hasFill && (
        <>
          <div className="sh2 sh2-quiet"><span className="t">Correct the Balance</span></div>
          <div className="pad-x"><div className="card pad">
            <div className="field">
              <div className="input-label">Doses You Have Now</div>
              <input className="input" type="number" inputMode="numeric" min={0} value={balance} onChange={(e) => setBalance(e.target.value)} aria-label="Doses you have now" placeholder="Count the Bottle" />
              <div className="input-hint">Starts a new count from today. Nothing logged is changed.</div>
            </div>
            <button className="btn btn-secondary btn-block" disabled={!balanceValid} onClick={() => { onLogFill(Number(balance), Date.now()); setBalance(""); }}>Save Correction</button>
          </div></div>
        </>
      )}
      <div className="screen-foot" />
    </div>
  );
}

function localDay(atMs: number = Date.now()): string {
  const d = new Date(atMs);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
