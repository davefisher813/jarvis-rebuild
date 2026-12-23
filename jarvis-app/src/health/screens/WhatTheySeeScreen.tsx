import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import type { ConsentGrant, HealthCategoryId, LightsOutEntry, AteBeforeEntry, TookItEntry, CallItEntry, PointAtItEntry } from "../types";
import { HEALTH_CATEGORIES, HEALTH_CATEGORY_LABEL, sharedView } from "../shareLine";
import { ateBeforeMarks, tookItTimeline, callItHistory } from "../timelines";
import { shortDate, shortDateFromMs, weekdayShortDate } from "../../shared/dateFormat";
import { clockOf } from "../meds";
import { lineCase } from "../../shared/casing";
import BackPill from "../../shared/BackPill";

// 2026-10-05 (the catalog gate): a moment is "Oct 5, 2:15 PM", 12-hour with AM or
// PM. toLocaleString() followed the phone's region (a 24-hour clock, seconds, a
// numeric date) and drew "10/5/2026, 14:15:00" as a row title.
const when = (at: number): string => shortDateFromMs(at) + ", " + clockOf(at);

/** What one category would show a parent if it were on, newest first: the same filter and the same words as the page below. */
export function sharePreview(c: HealthCategoryId, all: { lightsOut: LightsOutEntry[]; ateBefore: AteBeforeEntry[]; tookIt: TookItEntry[]; callIt: CallItEntry[]; pointAtIt: PointAtItEntry[] }): string[] {
  const g: ConsentGrant[] = [{ category: c, granted: true, updatedAt: 0 }];
  if (c === "sleep") return sharedView(all.lightsOut, g).map((e) => e.data.at).sort((a, b) => b - a).map(when);
  if (c === "medication") return tookItTimeline(sharedView(all.tookIt, g)).map((m) => m.at).sort((a, b) => b - a).map(when);
  if (c === "load") return [...callItHistory(sharedView(all.callIt, g))].sort((a, b) => b.at - a.at).map((p) => `${shortDateFromMs(p.at)}, ${p.rpe}/10`);
  if (c === "fuel") return [...ateBeforeMarks(sharedView(all.ateBefore, g))].sort((a, b) => b.date.localeCompare(a.date)).map((m) => `${m.eventTitle ?? weekdayShortDate(m.date)}, ${m.ate ? "Ate" : "Did Not Eat"}`);
  if (c === "body") return [...sharedView(all.pointAtIt, g)].sort((a, b) => b.data.at - a.data.at).map((e) => `${shortDateFromMs(e.data.at)}, ${lineCase(e.data.side)}`);
  return [];
}

// WHAT THEY SEE (Part 7). Not a summary of the parent's view. THE SAME
// FUNCTION (sharedView, from shareLine.ts) that a real parent-facing screen
// will call runs right here, over the athlete's own full data, so what
// renders below is provably the identical filtered set a parent would get,
// not a paraphrase of it. There is no separate "preview" code path to drift
// out of sync with the real one.
export default function WhatTheySeeScreen({
  grants, lightsOut, ateBefore, tookIt, callIt, pointAtIt, onManage, onBack, backLabel = "Health",
}: {
  grants: ConsentGrant[];
  lightsOut: LightsOutEntry[];
  ateBefore: AteBeforeEntry[];
  tookIt: TookItEntry[];
  callIt: CallItEntry[];
  pointAtIt: PointAtItEntry[];
  onManage: () => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  const grantedCats = HEALTH_CATEGORIES.filter((c) => grants.find((g) => g.category === c)?.granted);
  const visibleSleep = sharedView(lightsOut, grants);
  const visibleFuel = ateBeforeMarks(sharedView(ateBefore, grants));
  const visibleMed = tookItTimeline(sharedView(tookIt, grants));
  const visibleLoad = callItHistory(sharedView(callIt, grants));
  const visibleBody = sharedView(pointAtIt, grants);

  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="What They See" lead="This is the exact screen your parent gets, with nothing hidden from you." />

      {grantedCats.length === 0 ? (
        <div className="empty-state">
          <div className="empty-title">Nothing Shared Yet</div>
          <div className="empty-sub">Turn on a category and it shows up here first, exactly as your parent will see it</div>
        </div>
      ) : (
        <>
          {grantedCats.includes("sleep") && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">{HEALTH_CATEGORY_LABEL.sleep}</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {visibleSleep.length === 0 ? <div className="row"><div className="row-grow"><div className="conn-name">Nothing Logged Yet</div></div></div> :
                  visibleSleep.map((e) => (
                    <div className="row" key={e.id}><KindGlyph kind="health" /><div className="row-grow"><div className="conn-name">{when(e.data.at)}</div></div></div>
                  ))}
              </div></div>
            </>
          )}
          {grantedCats.includes("fuel") && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">{HEALTH_CATEGORY_LABEL.fuel}</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {visibleFuel.length === 0 ? <div className="row"><div className="row-grow"><div className="conn-name">Nothing Logged Yet</div></div></div> :
                  visibleFuel.map((m, i) => (
                    // The date is said once (§AK): as the title when there is
                    // no event, else under it, a neutral date in small caps (§AM F5).
                    <div className="row" key={i}><KindGlyph kind="health" /><div className="row-grow"><div className="conn-name">{m.eventTitle ?? weekdayShortDate(m.date)}</div>{m.eventTitle && <div className="facts"><span className="fact date">{shortDate(m.date)}</span></div>}</div>
                      <span className={"pill " + (m.ate ? "pill-good" : "")}>{m.ate ? "Ate" : "Did Not Eat"}</span></div>
                  ))}
              </div></div>
            </>
          )}
          {grantedCats.includes("medication") && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">{HEALTH_CATEGORY_LABEL.medication}</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {visibleMed.length === 0 ? <div className="row"><div className="row-grow"><div className="conn-name">Nothing Logged Yet</div></div></div> :
                  visibleMed.map((m, i) => (
                    <div className="row" key={i}><KindGlyph kind="health" /><div className="row-grow"><div className="conn-name">{when(m.at)}</div></div></div>
                  ))}
              </div></div>
            </>
          )}
          {grantedCats.includes("load") && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">{HEALTH_CATEGORY_LABEL.load}</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {visibleLoad.length === 0 ? <div className="row"><div className="row-grow"><div className="conn-name">Nothing Logged Yet</div></div></div> :
                  visibleLoad.map((p, i) => (
                    <div className="row" key={i}><KindGlyph kind="health" /><div className="row-grow"><div className="conn-name">{shortDateFromMs(p.at)}</div></div><span className="pill">{p.rpe}/10</span></div>
                  ))}
              </div></div>
            </>
          )}
          {grantedCats.includes("body") && (
            <>
              <div className="sh2 sh2-quiet"><span className="t">{HEALTH_CATEGORY_LABEL.body}</span></div>
              <div className="pad-x"><div className="card list-card-ruled">
                {visibleBody.length === 0 ? <div className="row"><div className="row-grow"><div className="conn-name">Nothing Logged Yet</div></div></div> :
                  visibleBody.map((e) => (
                    <div className="row" key={e.id}><KindGlyph kind="health" /><div className="row-grow"><div className="conn-name">{shortDateFromMs(e.data.at)}</div><div className="bp-sub">{lineCase(e.data.side)}</div></div></div>
                  ))}
              </div></div>
            </>
          )}
        </>
      )}

      <div className="pad-x"><button className="btn btn-secondary btn-block" onClick={onManage}>Manage What's Shared</button></div>
      <div className="screen-foot" />
    </div>
  );
}
