import { kindMark, KindGlyph, kindOf } from "../../shared/anatomy";
import { useOptionalGoals, useOptionalProjects } from "../../data/NotesProvider";
import { CoreSheet } from "../../core/picks";
import { useCallback, useEffect, useState } from "react";
import { useCategories, useTasks } from "../../data/NotesProvider";
import { pressable } from "../../shared/pressable";
import { areaWords, type AreaWords } from "../areaWords";
import { readSamples } from "../../shared/timeSense";
import { todayISO } from "../../tasks/grouping";
import { effectiveKind } from "../../categories/kinds";
import type { CategoryKind } from "../../categories/types";
import { titleCase } from "../../shared/casing";
import { CorePage, CoreSection, CoreLine, CoreDoor } from "../../core/CorePage";
import CategorySheet, { type CategoryDraft } from "../../categories/screens/CategorySheet";
import { attemptWrite } from "../../shared/guard";
import LoadFailed from "../../shared/LoadFailed";
import type { AreaSummary } from "../cards/AreaItemStandard";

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

export default function AreasTab({ onOpenCategory, onManage, onOpenTask }: {
  onOpenCategory: (id: string) => void;
  /** The task HAiGEN would deal next in an area opens its own sheet. */
  onOpenTask?: (id: string) => void;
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
  const [overall, setOverall] = useState({ late: 0, due: 0 });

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
    const openAll = tasks.filter((t) => !t.data.done && !t.data.bill && !t.data.reminder);
    setOverall({ late: openAll.filter((t) => !!t.data.due && t.data.due < today).length, due: openAll.filter((t) => t.data.due === today).length });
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
      if (id && (draft.kind !== "plain" || draft.season || draft.workHours || draft.private)) {
        await catsSvc.update(id, { kind: draft.kind, season: draft.season, workHours: draft.workHours, private: draft.private });
      }
    });
    if (!ok) return false;
    setAdding(false);
    await reload();
    return true;
  };

  // LIFE, IN THE STACK'S LANGUAGE (the remodel's finish, Alfred 2026-12-19 on Dave's walk: "the old areas page with the colored
  // folder cards"). The page says, in one sentence, what HAiGEN sees across his areas; each area is a section under its edge mark
  // (pick b) with what is late, due and done there and the one task HAiGEN would deal next, a tap away. The area's own page is one
  // tap in (Open). No tiles.
  const all = health ? [health, ...areas] : areas;
  // AN AREA WITH NOTHING OPEN STEPS BACK (26 December 2026, the hierarchy sweep: "An area with nothing in it takes as much room as one with work
  // due"). While any area holds open work, the ones that hold none are one sentence at the foot, each name still its door. With nothing open
  // anywhere the page is the map of his areas, every one a section, as it was. The order is untouched: Health first, as the approved visual leads.
  const isQuiet = (a: AreaRow) => a.words.open === 0 && !a.words.next;
  const someWork = all.some((a) => !isQuiet(a));
  const busyAreas = someWork ? all.filter((a) => !isQuiet(a)) : all;
  const quietAreas = someWork ? all.filter(isQuiet) : [];
  const lateAll = overall.late, dueAll = overall.due;
  const lead = !loaded ? undefined : total === 0 ? "Add an area and HAiGEN files your work into it."
    : lateAll === 0 && dueAll === 0 ? "Across your areas, nothing is late or due today."
      : `Across your areas, ${lateAll === 0 ? "nothing is late" : lateAll === 1 ? "one thing is late" : `${lateAll} things are late`}${dueAll > 0 ? ` and ${dueAll === 1 ? "one is" : `${dueAll} are`} due today` : ""}.`;
  return (
    <CorePage kicker="Your Life" title="All Areas" lead={lead}
      tools={loaded ? <><CoreDoor onClick={() => setAdding(true)}>Add Area</CoreDoor>{onManage && <CoreDoor onClick={onManage}>Edit Areas</CoreDoor>}</> : undefined}>
      {failed && !loaded && <LoadFailed what="Your Areas" onRetry={() => { setFailed(false); void reload(); }} />}
      {loaded && busyAreas.map((a) => {
        const [first, ...rest] = a.words.facts;
        return (
          <CoreSection key={a.id} title={a.name} area={a.id} action={<CoreDoor onClick={() => onOpenCategory(a.id)}>Open</CoreDoor>}>
            {first && <CoreLine mark={kindMark("task")} title={first.text} tone={first.tone === "red" ? "late" : first.tone === "warn" ? "due" : undefined} facts={rest.map((f) => f.text)} onOpen={() => onOpenCategory(a.id)} />}
            {a.words.next && <CoreLine mark={kindMark("task")} title={titleCase(a.words.next)} facts={["Next Up"]} onOpen={a.words.nextId && onOpenTask ? () => onOpenTask(a.words.nextId!) : undefined} />}
          </CoreSection>
        );
      })}
      {loaded && quietAreas.length > 0 && <p className="core-said">{quietAreas.map((a, i) => <span key={a.id}>{i > 0 && i === quietAreas.length - 1 && "and "}
        <span className="said-name" {...pressable(() => onOpenCategory(a.id))}>{a.name}</span>{i < quietAreas.length - 2 ? "," : ""}{" "}</span>)}
        {quietAreas.length === 1 ? "has nothing open." : "have nothing open."}</p>}
      {unfiled.length > 0 && (
        <CoreSection title="Without an Area">
          <CoreLine mark={kindMark("task")} title={unfiled.length === 1 ? "One Item" : `${unfiled.length} Items`} facts={["Choose Their Areas"]} onOpen={() => { setBrowsing(true); setMessage(""); }} />
        </CoreSection>
      )}
      {browsing && <CoreSheet title="Without an Area" onClose={() => setBrowsing(false)}>
        {message && <p role="status">{message}</p>}
        {!unfiled.length && <p>All items have an area.</p>}
        {unfiled.map(item => <label key={item.kind+item.id} className="row">
          <KindGlyph kind={kindOf(item.kind)} />
          <span className="row-grow">{item.label}<span className="conn-meta">{item.kind}</span></span>
          <select className="chip" value="" disabled={busy} onChange={e=>void assign(item,e.target.value)}>
            <option value="">Assign area</option>
            {all.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>)}
      </CoreSheet>}
      {adding && <CategorySheet mode="new" onSave={addArea} onCancel={() => setAdding(false)} />}
    </CorePage>
  );
}
