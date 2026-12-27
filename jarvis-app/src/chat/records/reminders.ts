// HIS REMINDERS, ASKED ABOUT BY WHY THEY SIT (Dave, 24 December 2026: "I have a bunch of reminders I need to clear out"). "What reminders did I never do", "show me
// my old reminders", "which ones are off": the ones that sit for that reason, each with the day or the hour that makes it one, and how to say what is next. The
// same rule as clearing them out (reminderPile.ts) and as what his assistants flag (intake/build.ts), so all three mean the same ones.
import type { Read } from "../oneThing";
import { pileAsked, pileName, pileNone, pileOf, pileOn, pileSays, pileWhy } from "../reminderPile";
import { readSpan } from "../askSpan";
import { answered, subjectOf } from "./question";
import type { World } from "./world";

/** What the question is made of when it is about several of them and none by name. */
const WORDS = /\b(?:reminders?|remind(?:ed)?|old(?:er|est)?|past|expired|stale|out ?dated|left ?over|passed|missed|miss|late|overdue|due|paused|muted|off|turned|switched|inactive|untimed|set|time|times|undone|unfinished|forgotten|neglected|never|ever|actually|already|still|sitting|gone|by|date|dates|did|do|done|get|got|gotten|finish(?:ed)?|check(?:ed)?|completed?|marked|mark|show|list|count|number|total|ones?|there|clear(?:ed|ing)?|out|up|need|have|again|yet|open)\b/;
/** "Old reminders", said by itself: he wants to see them. */
const BARE = /^(?:(?:show|list|see|pull up|find|check)(?: me)? )?(?:(?:all|my|the|any|all of) )*(?:old|older|past|expired|missed|late|overdue|paused|muted|undone|unfinished|stale) reminders$/;

export async function aboutPiles(w: World): Promise<Read | null> {
  const { q, asks } = w.ask, which = pileAsked(q);
  if (!which || !(asks || BARE.test(q)) || subjectOf(q, WORDS).length) return null;
  const { desk } = w, tasks = await desk.tasks();
  if (desk.missed.has("tasks")) return answered(["Couldn’t read your reminders · Nothing is worked out from them"]);
  const of = pileOf(which, tasks, desk.today, desk.now), days = readSpan(q, desk.today, { past: true });
  // "What did I miss yesterday" is that day and no other. "Which ones are off today" is said of what is here now.
  const on = days && (days.from !== desk.today || which === "missed") ? new Set(pileOn(days, tasks, desk.today, desk.now).map((t) => t.id)) : null, rows = on ? of.filter((t) => on.has(t.id)) : of;
  if (!rows.length) return answered([`${pileNone(which)}${on ? ` · ${days!.label}` : ""}`]);
  // Drawn as a list, each line opening its own reminder (ChatMessageRow, oneDoor.LISTED).
  return { kind: "answer", text: `${rows.length} ${pileName(which, rows.length)}${on ? ` \u00b7 ${days!.label}` : ""}\n${pileSays(which, rows.length)}`, refs: rows.map((t) => ({ kind: "task", id: t.id, label: t.data.text, when: pileWhy(t, desk.today), as: "reminder" as const, ...(t.data.category ? { area: t.data.category } : {}) })) };
}
