// Matches locked frame #51 "Create Tasks". Stays green by design: the tasks
import { KindGlyph } from "../../shared/anatomy";
import { PageHero } from "../../core/CorePage";
import { useState } from "react";
import { catColor } from "../../shared/categories";
import { Head, Card } from "../../settings/kit";
import { pressable } from "../../shared/pressable";
import BackPill from "../../shared/BackPill";
// inherit the note's Health category, so the checkboxes are cat-bd-green. The
// urgency labels add intent color (warn / muted). No icons on this screen.

interface CreateTaskItem {
  text: string;
  due: string;
  urgency: "warn" | "muted";
}

// HMN-F-16 (2026-09-05): this screen kept the locked frame's own demo data as
// its defaults, so the header read From "This Week" whatever the note was
// called, and the area it named was Health for every note. The frame's values
// are gone: the note the screen was opened from supplies all four, and there
// is nothing left to fall back to.
export default function CreateTasks({
  category,
  categoryLabel,
  source,
  items,
  onCreate,
  onBack,
}: {
  category: string;
  categoryLabel: string;
  source: string;
  items: CreateTaskItem[];
  /** The lines he kept, in the note's own order (M068). */
  onCreate?: (chosen: string[]) => void;
  onBack?: () => void;
}) {
  // HMN-F-14 (2026-09-05): B12's latch, the one sheet that never got it.
  // tasksFromChecklist is idempotent only once the first run has written
  // its taskIds back, so two taps on "Create 3 Tasks" before that landed
  // made six tasks and six connections. The first tap latches, the label
  // says so, and with nothing to create the button is off.
  const [saving, setSaving] = useState(false);
  // CHOOSE THE LINES (M068, Dave, 22 December 2026: "Select lines > Preview tasks > Confirm"). Every line starts chosen, a tap leaves one
  // out, and only the chosen ones become tasks.
  const [out, setOut] = useState<ReadonlySet<number>>(new Set());
  const chosen = items.filter((_, i) => !out.has(i));
  const flip = (i: number) => setOut((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; });
  const create = () => {
    if (saving || chosen.length === 0) return;
    setSaving(true);
    onCreate?.(chosen.map((c) => c.text));
  };
  return (
    <div className="screen ruled">
      <div className="nav-bar">
        <BackPill label="Connections" onClick={() => onBack?.()} />
        <span className="nav-title"></span>
        <span></span>
      </div>
      <PageHero className="hero-under-bar" title="Create Tasks" lead="Turn this note's checklist into tasks you can finish." />

      <div className="detail-head">
        {/* One sentence, no typed dot (§AM F3); an unfiled note has no
            area to name, so the line does not leave a gap for one. */}
        <div className="t-meta">
          {"Checklist items become " + (categoryLabel ? categoryLabel + " " : "") + "Tasks, completed ones skipped"}
        </div>
      </div>

      <Head label={"From \u201c" + source + "\u201d"} />
      <Card>
        {items.map((it, i) => (
          <div className="task-row" key={i} aria-label={`Make a task of ${it.text}`} aria-checked={!out.has(i)} {...pressable(() => flip(i))} role="checkbox">
            <div className={"task-check cat-bd-" + catColor(category) + (out.has(i) ? "" : " done")}></div>
            <KindGlyph kind="task" />
            <div className="task-title">{it.text}</div>
            <span className={"urgency urgency-" + it.urgency}>{it.due}</span>
          </div>
        ))}
      </Card>

      <div className="grp"></div>
      <div className="pad-x">
        <button className="btn btn-primary btn-block" onClick={create} disabled={saving || chosen.length === 0}>
          {saving ? "Creating" : "Create " + chosen.length + (chosen.length === 1 ? " Task" : " Tasks")}
        </button>
      </div>
      <div className="grp"></div>
      <div className="pad-x">
        <button className="btn btn-tertiary btn-block" onClick={onBack}>Cancel</button>
      </div>
    </div>
  );
}
