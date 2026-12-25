import { LineGlyph } from "../shared/lineIcons";
import { useEffect, useRef, useState } from "react";
import { useProfile, useCategories } from "../data/NotesProvider";
import type { TemplateKey } from "../categories/defaults";
import LargeTitleNav from "../shared/LargeTitleNav";
import { Head, Card, Menu, focusField } from "./kit";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";
import { announceProfileName } from "../profile/profileName";

const LABEL: Record<TemplateKey, string> = { personal: "Personal", business: "Business", student: "Student" };
const TEMPLATE_OPTIONS = [
  { value: "personal", label: "Personal" },
  { value: "business", label: "Business" },
  { value: "student", label: "Student" },
];

// The name is typed at the right of its label, the template is a fact, and
// Save is the screen's one filled button under the card, lit only when there is something to save.
export default function ProfilePage({ onBack, back = "Settings" }: { onBack: () => void; back?: string }) {
  const profile = useProfile();
  const categories = useCategories();
  const [name, setName] = useState("");
  const [template, setTemplate] = useState<TemplateKey>("personal");
  const [saved, setSaved] = useState(false);
  // The fields are filled from the saved record ONCE. Every token refresh
  // rebuilds the services, so `profile` changes under a signed-in person, and
  // reading again put the saved name back over a name they were typing, with
  // Save still lit to save the old one.
  const hydrated = useRef(false);
  useEffect(() => {
    let on = true;
    profile.get().then((p) => {
      if (!on || !p || hydrated.current) return;
      hydrated.current = true;
      setName(p.name);
      setTemplate(p.template);
    });
    return () => { on = false; };
  }, [profile]);
  // SHELL-F-14 (2026-09-05): the row latched "Saved" whether or not the
  // write landed. The latch now follows the write.
  const save = async () => {
    const ok = await attemptWrite(() => profile.save({ name: name.trim() }));
    setSaved(ok);
    // Today's disc and greeting are on a screen that may still be mounted;
    // they follow without a reload (profile/profileName.ts).
    if (ok) announceProfileName(name.trim());
  };
  // S3-Q20 (2026-09-04): Template was a dead read-only row, so the only way
  // to change Personal/Business/Student was Redo Setup -- the full ~15-tap
  // intake, just to flip one choice. This picker saves it the moment it's
  // picked (independent of the Name Save row below) and offers the new
  // template's starter areas the same way onboarding would have seeded
  // them: seedDefaults only ever adds when the account has no categories
  // yet, so an established user's own areas are never touched or
  // duplicated, and the toast says exactly what happened either way.
  const pickTemplate = async (t: TemplateKey) => {
    if (t === template) return;
    const prev = template;
    setTemplate(t);
    const ok = await attemptWrite(async () => {
      await profile.save({ template: t });
      const before = (await categories.list()).length;
      const after = (await categories.seedDefaults(t)).length;
      const added = after - before;
      showToast({
        message: added > 0
          ? `Switched to ${LABEL[t]} · Added ${added} starter ${added === 1 ? "area" : "areas"}`
          : `Switched to ${LABEL[t]}`,
      });
    });
    if (!ok) setTemplate(prev);
  };
  return (
    <div className="screen ruled">
      <LargeTitleNav title="Profile" lead="What HAiGEN calls you, and the basics it works from." back={back} onBack={onBack} />
      <Head label="You" />
      <Card>
        <div className="row set-row" onClick={focusField}>
          <LineGlyph name="account" />
          <div className="conn-name">Name</div>
          <input className="set-field set-field-well" aria-label="Name" placeholder="Your Name" value={name}
            onChange={(e) => { setName(e.target.value); setSaved(false); }} />
        </div>
        <Menu icon="layout" label="Template" value={template} options={TEMPLATE_OPTIONS} onPick={(v) => void pickTemplate(v as TemplateKey)} />
      </Card>
      {/* THE SCREEN'S ONE FILLED PRIMARY, BELOW THE CARD (Dave 2026-10-05, locked: no capsule row inside a card). Lit
          only when there is something to save. */}
      <div className="pad-x sheet-actions">
        <button type="button" className="btn btn-primary btn-block" onClick={() => void save()} disabled={!name.trim() || saved}>{saved ? "Saved" : "Save"}</button>
      </div>
      <div className="screen-foot" />
    </div>
  );
}
