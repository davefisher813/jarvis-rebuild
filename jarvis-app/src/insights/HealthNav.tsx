// THE LOCAL HEALTH NAVIGATION (the approved Health design, 2026-09-14). The
// concept's bottom bar (Health, Insights, History) becomes one segmented
// control at the top of every Health page, so the app's own tab bar keeps
// its job and the three destinations are always one tap apart.
export type HealthView = "health" | "insights" | "data";

export default function HealthNav({ view, onView }: { view: HealthView; onView: (v: HealthView) => void }) {
  const tabs: { key: HealthView; label: string }[] = [
    { key: "health", label: "Health" },
    { key: "insights", label: "Insights" },
    { key: "data", label: "All Data" },
  ];
  // THE STACK'S FORM (the remodel, 19 Dec): the three views are the stack's quiet doors, the one you are on drawn in full ink and
  // not underlined, never a segmented control in a box (audit item 14: the raw numbers stay one tap inside the module).
  return (
    <div className="pad-x h-tabs">
      <div className="core-tools core-views" role="tablist" aria-label="Health views">
        {tabs.map((t) => (
          <button type="button" role="tab" aria-selected={view === t.key} className={"core-door" + (view === t.key ? " core-door-on" : "")} key={t.key} onClick={() => onView(t.key)}>{t.label}</button>
        ))}
      </div>
    </div>
  );
}
