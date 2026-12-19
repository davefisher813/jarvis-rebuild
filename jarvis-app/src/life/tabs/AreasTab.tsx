import { useOptionalGoals, useOptionalProjects } from "../../data/NotesProvider";
import { CoreSheet } from "../../core/picks";
import { useCallback, useEffect, useState } from "react";
import { useCategories, useTasks } from "../../data/NotesProvider";
import { areaWords, type AreaWords } from "../areaWords";
import { readSamples } from "../../shared/timeSense";
import { todayISO } from "../../tasks/grouping";
import { effectiveKind } from "../../categories/kinds";
import type { CategoryKind } from "../../categories/types";
import PageHeader from "../../shared/PageHeader";
import CategorySheet, { type CategoryDraft } from "../../categories/screens/CategorySheet";
import { attemptWrite } from "../../shared/guard";
import LoadFailed from "../../shared/LoadFailed";
import AreaItemStandard, { type AreaSummary } from "../cards/AreaItemStandard";

// AREAS, FIRST (LIFE_AREAS_TAB_HANDOFF, 2026-09-16, from Dave's Brain
// audit: a fact, a task, a decision all carry an Area, but the one place
// that browsed areas by hand lived buried in the Brain tab, one row among
// eight unrelated nav rows). This is the same category data Brain's "Your
// Areas" read (BrainPage.tsx), moved to where browsing an area actually
// belongs -- Life, as the tab you land on -- and given what an area list
// was missing: what's actually filed in each one, not just its name.
//
// Money-kind categories stay excluded (BrainPage's own rule, 2026-08-10:
// Money is the Money tab, not a second door to it). Health is pulled out of
// the ordered list and rendered first, because the approved visual leads
// with it. It is drawn as every other area is (Dave 2026-10-05: the five
// section capsules it carried inside its card are gone, no pills in a card).
const OTHER_KIND_ORDER: Exclude<CategoryKind, "money" | "health">[] = ["org", "people", "plain"];

interface AreaRow extends AreaSummary { kind: CategoryKind; words: AreaWords }

export default function AreasTab({ onOpenCategory, onManage }: {
  onOpenCategory: (id: string) => void;
  /** Remodel stage 7: the Areas page (reorder, edit) that was a Settings row opens from this head now. */
  onManage?: () => void;
}) {
  const projects = useOptionalProjects();
  const goals = useOptionalGoals();
  const [unfiled, setUnfiled] = useState<{id:string; kind:string; label:string}[]>([]);
  const [browsing, setBrowsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const catsSvc = useCategories();
  const tasksSvc = useTasks();
  const [loaded, setLoaded] = useState(false);
  const [health, setHealth] = useState<AreaRow | null>(null);
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [adding, setAdding] = useState(false);

  // The first read failed with nothing on screen (research standard, section 5 rule 18, 2026-10-19): the tab sat blank under its segments for good.
  // It says what could not be read and offers Retry; a later refresh that fails keeps the areas on screen.
  const [failed, setFailed] = useState(false);
  const read = useCallback(async () => {
    const [cats, tasks, ps, gs] = await Promise.all([catsSvc.list(), tasksSvc.listTasks(), projects?.list(), goals?.list()]);
    setUnfiled([
      ...tasks.filter(({data:t})=>!t.category && !t.extraCategories?.length && !t.done && !t.bill && !t.reminder).map(t=>({id:t.id, kind:"Task", label:t.data.text})),
      ...(gs ?? []).filter(({data:g})=>!g.tags?.length && !g.dropped && g.state !== "achieved").map(g=>({id:g.id,kind:"Goal",label:g.data.title})),
      ...(ps ?? []).filter(({data:p})=>!p.category && p.status !== "done").map(p=>({id:p.id,kind:"Project",label:p.data.title})),
    ]);
    // AREAS SHOW HAiGEN'S WORK (remodel stage 2b, audit item 6): each card says what is late, due and done in the area and what
    // HAiGEN would deal next there (life/areaWords), read the way the stack reads them.
    const samples = readSamples();
    const today = todayISO();
    const now = Date.now();
    const countsFor = (categoryId: string): AreaWords => areaWords(categoryId, tasks, samples, today, now);

    let healthRow: AreaRow | null = null;
    const rows: AreaRow[] = [];
    for (const c of cats) {
      const kind = effectiveKind(c.data);
      if (kind === "money") continue;
      const row: AreaRow = {
        id: c.id, name: c.data.name, color: c.data.color, icon: c.data.icon,
        kind, words: countsFor(c.id),
      };
      if (kind === "health" && !healthRow) healthRow = row;
      else rows.push(row);
    }
    rows.sort((a, b) => OTHER_KIND_ORDER.indexOf(a.kind as typeof OTHER_KIND_ORDER[number])
      - OTHER_KIND_ORDER.indexOf(b.kind as typeof OTHER_KIND_ORDER[number]));
    setHealth(healthRow);
    setAreas(rows);
    setLoaded(true);
  }, [catsSvc, tasksSvc, projects, goals]);
  const reload = useCallback(async () => {
    try {
      await read();
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [read]);

  useEffect(() => { void reload(); }, [reload]);

  const assign = async ({id,kind}: typeof unfiled[number], category:string) => {
    if (!category || busy) return;
    setBusy(true);
    setMessage("");
    try {
      let ok = false;
      if (kind === "Task") {
        const t = await tasksSvc.task(id);
        if (t && !t.category && !t.extraCategories?.length) ok = await tasksSvc.setCategory(id, category);
      } else if (kind === "Goal" && goals) {
        const g = await goals.get(id);
        if (g && !g.data.tags?.length) ok = await goals.update(id, {tags:[category]});
      } else if (kind === "Project" && projects) {
        const p = await projects.get(id);
        if (p && !p.data.category) ok = await projects.update(id, {category});
      }
      if (!ok) setMessage("Item changed · Check its area");
      await reload();
    } catch { setMessage("Couldn’t assign this item · Try again"); }
    finally { setBusy(false); }
  };
  const total = (health ? 1 : 0) + areas.length;

  // THE ADD IS THE HEAD'S (Dave 2026-10-05, locked: a section-level action lives in the section head; the perfect bar:
  // the Areas head held a bare count and the page offered no way to make an area). The same create the Areas page in
  // Settings does, so an area made here is an area made there.
  const addArea = async (draft: CategoryDraft): Promise<boolean> => {
    const ok = await attemptWrite(async () => {
      const id = await catsSvc.create(draft.name, draft.color, draft.icon);
      if (id && (draft.kind !== "plain" || draft.season || draft.workHours)) {
        await catsSvc.update(id, { kind: draft.kind, season: draft.season, workHours: draft.workHours });
      }
    });
    if (!ok) return false;
    setAdding(false);
    await reload();
    return true;
  };

  return (
    <div className="screen ruled">
      <PageHeader title="Life" />
      {failed && !loaded && <LoadFailed what="Your Areas" onRetry={() => { setFailed(false); void reload(); }} />}
      {loaded && <div className="sh2 sh2-quiet"><span className="t">Areas</span>{onManage && <button className="see-all pill-action" onClick={onManage}>Edit</button>}<button className="see-all pill-action" onClick={() => setAdding(true)}>Add Area</button></div>}
      {loaded && total > 0 && (
        <>
          <div className="pad-x area-cards">
            {health && <AreaItemStandard area={health} words={health.words} onOpen={() => onOpenCategory(health.id)} health />}
            {areas.map((a) => (
              <AreaItemStandard key={a.id} area={a} words={a.words} onOpen={() => onOpenCategory(a.id)} />
            ))}
          </div>
        </>
      )}
      {loaded && total === 0 && (
        <div className="pad-x"><div className="empty-state">
          <div className="empty-title">No Areas Yet</div>
          <div className="empty-sub">Add One in Settings &gt; Categories</div>
        </div></div>
      )}
      <div className="screen-foot" />
      {unfiled.length > 0 && <button className="row hg-unfiled" onClick={() => {setBrowsing(true);setMessage("");}}>Without an Area · {unfiled.length}</button>}
      {browsing && <CoreSheet title="Without an Area" onClose={() => setBrowsing(false)}>
        {message && <p role="status">{message}</p>}
        {!unfiled.length && <p>All items have an area.</p>}
        {unfiled.map(item => <label key={item.kind+item.id} className="row">
          <span className="row-grow">{item.label}<span className="sub"> · {item.kind}</span></span>
          <select className="chip" value="" disabled={busy} onChange={e=>void assign(item,e.target.value)}>
            <option value="">Assign area</option>
            {(health ? [health,...areas] : areas).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>)}
      </CoreSheet>}
      {adding && <CategorySheet mode="new" onSave={addArea} onCancel={() => setAdding(false)} />}
    </div>
  );
}
