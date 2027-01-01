import LiveSharing from "../../sharing/LiveSharing";
import { useState } from "react";
import { PageHero } from "../../core/CorePage";
import { FormSheet, Group, Note, Row } from "../../shared/FormSheet";
import { KindGlyph } from "../../shared/anatomy";
import type { ConsentGrant, HealthCategoryId } from "../types";
import { pressable } from "../../shared/pressable";
import { HEALTH_CATEGORIES, HEALTH_CATEGORY_LABEL, HEALTH_CATEGORY_DESC, KID_ROOM_CATEGORIES, KID_ROOM_LABEL, DEFAULT_GRANTED } from "../shareLine";
import { haptics } from "../../shared/haptics";
import BackPill from "../../shared/BackPill";

// THE SHARE LINE (Part 7). One screen, every category, an explicit on/off
// the ATHLETE controls. Off by default for everything except logistics.
// Revocable at any time: turning one OFF is one tap, no confirmation sheet, no
// "are you sure", no notification framed as an accusation when it changes.
// Turning one ON shows what would cross first and asks (M081 "Choose entries >
// Preview > Confirm", fine:91 "Private until specific fields are granted";
// Dave, 22 December 2026).
//
// THE KID'S ROOM lives on this same screen, on purpose: the strongest thing
// this screen can say is that some rows are not switches at all. Its rows
// carry no onClick, so there is no code path here that can ever call
// onToggle with a Kid's Room category. src/laws/healthPrivacy.test.ts checks
// that literally.
const PREVIEW_MAX = 5;
export default function ShareLineScreen({
  owner, grants, onToggle, previewFor, onOpenWhatTheySee, onBack, backLabel = "Health",
}: {
  owner?: string;
  grants: ConsentGrant[];
  onToggle: (category: HealthCategoryId, granted: boolean) => void;
  /** The entries that would cross if this category were on, newest first, as they would read. */
  previewFor?: (category: HealthCategoryId) => string[];
  onOpenWhatTheySee: () => void;
  onBack: () => void;
  /** The screen the back returns to: the Health area the flow was opened from. */
  backLabel?: string;
}) {
  const grantedFor = (c: HealthCategoryId) => grants.find((g) => g.category === c)?.granted ?? DEFAULT_GRANTED[c];
  const [asking, setAsking] = useState<HealthCategoryId | null>(null);
  const flip = (c: HealthCategoryId) => { haptics.selection(); if (grantedFor(c)) onToggle(c, false); else setAsking(c); };
  const lines = asking ? previewFor?.(asking) ?? [] : [];

  return (
    <div className="screen ruled health-ruled">
      <div className="nav-bar">
        <BackPill label={backLabel} onClick={onBack} />
        <div className="nav-title" />
      </div>
      <PageHero className="hero-under-bar" title="The Share Line" lead="Turn on an area, then choose which entries to share with your parent." />

      <div className="sh2 sh2-quiet"><span className="t">Areas</span></div>
      <div className="pad-x"><div className="card list-card-ruled">
        {HEALTH_CATEGORIES.map((c) => (
          // Row tap (Dave 2026-09-15, "I want all rows clickable"): the row flips its switch.
          <div className="row" key={c} {...pressable(() => flip(c))}>
            <div className="row-grow">
              <div className="conn-name">{HEALTH_CATEGORY_LABEL[c]}</div>
              <div className="bp-sub">{HEALTH_CATEGORY_DESC[c]}</div>
            </div>
            <button
              className={"switch" + (grantedFor(c) ? "" : " off")}
              role="switch"
              aria-checked={grantedFor(c)}
              aria-label={HEALTH_CATEGORY_LABEL[c]}
              onClick={(ev) => { ev.stopPropagation(); flip(c); }}
            />
          </div>
        ))}
      </div></div>

      <div className="sh2 sh2-quiet"><span className="t">Never Shared, No Matter What</span></div>
      <div className="pad-x"><div className="card list-card-ruled">
        {KID_ROOM_CATEGORIES.map((c) => (
          // row-tap: Kid's Room rows are deliberately not switches and must never take a tap (healthPrivacy law)
          <div className="row" key={c}>
            <div className="row-grow">
              <div className="conn-name">{KID_ROOM_LABEL[c]}</div>
            </div>
            {/* This control takes no tap, ever, from anyone, including a
                parent with the app open in front of them. */}
            <div className="switch off switch-locked" role="switch" aria-checked={false} aria-disabled="true" aria-label={KID_ROOM_LABEL[c] + ", never shared"} />
          </div>
        ))}
      </div></div>
      {/* Said once under the card, not three times under the rows (§AK):
          the same grey line on every row told no row apart. The group-footer
          note, as settings' Foot draws it. */}
      <div className="pad-x"><div className="input-hint">Not settings: none of these ever cross to your parent.</div></div>

      {/* THE OFFER. Every health screen ends in an action, never a dead
          end: here it is the direct check on the promise above. */}
      <div className="pad-x"><button className="btn btn-secondary btn-block" onClick={onOpenWhatTheySee}>See What They See</button></div>
      {owner && <div className="pad-x"><LiveSharing key={JSON.stringify(grants)} owner={owner} audience="parent" /></div>}
      <div className="screen-foot" />
      {asking && (
        <FormSheet title={"Share " + HEALTH_CATEGORY_LABEL[asking]} saveLabel="Share" onCancel={() => setAsking(null)}
          onSave={() => { const c = asking; setAsking(null); onToggle(c, true); }}>
          <Note>{HEALTH_CATEGORY_DESC[asking]}</Note>
          <Group label="Your Parent Would See">
            {lines.length === 0 ? <Row lead={<KindGlyph kind="health" />} label="Nothing Logged Yet" />
              : lines.slice(0, PREVIEW_MAX).map((l, i) => <Row key={i} lead={<KindGlyph kind="health" />} label={l} />)}
          </Group>
          {lines.length > PREVIEW_MAX && <Note>{`And ${lines.length - PREVIEW_MAX} More`}</Note>}
          <Note>New entries stay private until you choose them</Note>
        </FormSheet>
      )}
    </div>
  );
}
