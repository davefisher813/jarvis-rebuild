import { filterWords } from "../../search/words";
import { useState } from "react";
import { CoreSheet } from "../../core/picks";
import { CoreLine } from "../../core/CorePage";
import { kindMark } from "../../shared/anatomy";
import { lineMark } from "../../shared/lineIcons";
import { titleCase } from "../../shared/casing";
import { rankOpen } from "../../upnext/upnext";
import { todayISO } from "../grouping";
import { blockerOf } from "../startAction";
import type { TaskItem } from "../TasksService";

// WHAT IT WAITS ON (fine:78, Dave, 22 December 2026: "Show blocking task and shortcut"). One tap picks the task that has to happen first;
// the reading sheet then shows it with a way straight to it. Nothing here guesses: a task waits because he said so.
export default function BlockingTaskSheet({ task, tasks, onPick, onClose }: { task: TaskItem; tasks: TaskItem[]; onPick: (by: TaskItem | null) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const now = blockerOf(task.data);
  const want = q.trim().toLowerCase();
  // A task that waits on this one cannot also hold it up: the pair would wait on each other for good.
  const waitsOnThis = (id: string): boolean => {
    const seen = new Set<string>();
    for (let at: string | undefined = id; at && !seen.has(at);) {
      if (at === task.id) return true;
      seen.add(at);
      at = blockerOf(tasks.find((t) => t.id === at)?.data)?.taskId;
    }
    return false;
  };
  const open = filterWords(rankOpen(tasks, todayISO()).filter((t) => !waitsOnThis(t.id)), want, (t) => t.data.text);
  return (
    <CoreSheet title="What Has to Happen First" onClose={onClose} tall>
      <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Tasks" aria-label="Search tasks" />
      <div className="rec-scroll core-lines">
        {now && !want && <CoreLine mark={lineMark("cancel")} title="Nothing, It Is Ready" onOpen={() => onPick(null)} />}
        {open.map((t) => <CoreLine key={t.id} mark={kindMark("task")} title={titleCase(t.data.text)} facts={[t.id === now?.taskId && "Chosen Now"]} onOpen={() => onPick(t)} />)}
        {open.length === 0 && <CoreLine mark={kindMark("task")} title={want ? "No Task Matches" : "No Other Open Task"} />}
      </div>
    </CoreSheet>
  );
}
