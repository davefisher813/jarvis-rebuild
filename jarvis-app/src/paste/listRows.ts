// A line break ends a list item. A comma or "and" inside one does not.
// The shared day and filing instructions belong to the section, never to
// the item above it. The ordinary line reader still owns the item's words.
import type { CaptureContext } from "./deterministic";
import { normalizeSpoken } from "./spoken";
import { matchDue, readWhen } from "./when";
import { readAreaTag } from "../tasks/quickWords";

export interface ListRow {
  words: string;
  day?: string;
  category?: string;
  projectId?: string;
  /** Keep the heading even when there's no project by that name. */
  heading?: string;
}

const MARK = /^(?:[*+\p{Dash_Punctuation}]\s+|[•‣⁃◦▪●○▫‧·]\s*|\(?\d{1,3}[.)](?!\d)\s*|\d{1,3}\s*[-:]\s+)?(?:\[\s*\]\s*|[☐□🔲]\uFE0F?\s*)?(?=\S)/u;
const MARKED_DONE = /^(?:\[\s*[xX✓]\s*\]|[☑✅✓✔])/u;
const LIST = /\b(?:items|tasks|(?:to[ -]?dos?|task|shopping|grocery)\s+list|to[ -]?dos?|things to (?:do|finish)|checklist|errands|chores|list)\b/i;
const ORDER = /^(?:(?:please|can you|could you|would you)\s+)*(?:add|save|put|make|turn|create|log)\s+(?:(?:all|of|the|my|our|these|this|following|below|into|as|in|to|on|onto|new)\s+)*/i;
const NOTE = /^(?:(?:please|can you|could you|would you)\s+)*(?:(?:(?:take|make|add|create|write|save|keep|store|put|turn)\s+(?:(?:this|these|that|the|whole|entire|list|items|as|in|into|my|one|a|new)\s+)*)?notes?(?:\s+to self)?|(?:write|jot) (?:this )?down)\s*(?:[:,-]\s*|\n+|$)/i;
const NOT_A_LIST = /^(?:from|subject|sent|cc|bcc|to|date|forwarded message|https?|re|fwd)\s*:|^(?:>|\x60{3}|<\w|(?:hi|dear|hello)\s+\S+,?$)/im;
const ends = (s: string) => s.trim().replace(/\s*[:\p{Dash_Punctuation}]\s*$/u, "").trim();
const same = (a: string, b: string) => a.toLowerCase().trim() === b.toLowerCase().trim();
const one = <T,>(xs: T[]) => xs.length === 1 ? xs[0] : undefined;

/** "Save this as a note" applies to the whole list. The body is never recased. */
export function noteBody(text: string): string | null {
  const raw = text.trim();
  const m = NOTE.exec(raw);
  if (!m || (m[0].trim().toLowerCase() === "note:" && /^(?:task|event|reminder)\s*:/im.test(raw))) return null;
  return raw.slice(m[0].length).trim() || null;
}

function header(words: string, beforeBullets: boolean, today: string, ctx: CaptureContext, action: (s: string) => boolean): Omit<ListRow, "words"> | null {
  if (words.length > 100 || /[?!]/.test(words) || /^(?:note|task|event|reminder|decision)\s*:\s*\S/i.test(words)) return null;
  const title = ends(words.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, ""));
  const lower = normalizeSpoken(title).toLowerCase(), when = readWhen(lower, today);
  if (when.time || when.repeat || when.day?.past) return null;
  const day = when.day ?? matchDue(lower, today);
  const withoutDate = day ? lower.replace(day.text, " ").replace(/['’]s\b/, "").replace(/\b(?:on|due|for|by)\s*$/i, "").trim() : lower;
  const label = withoutDate.replace(ORDER, "").replace(/\s+/g, " ").trim();
  const tag = readAreaTag(label, ctx.categories ?? []), areaName = /\(([^()]+)\)/.exec(label)?.[1];
  const name = ends(label.replace(/\([^()]*\)/g, "").replace(tag?.text ?? "", "").replace(LIST, "").trim().replace(/^(?:for|in|my|our|the)\s+/i, ""));
  const area = tag?.id ?? one(ctx.categories?.filter((a) => same(a.name, areaName ?? name)) ?? [])?.id;
  const scoped = !!(tag || areaName);
  const project = name && (scoped ? !!area : !area) ? one(ctx.projects?.filter((p) => same(p.title, name) && !(area && p.category && p.category !== area)) ?? []) : undefined;
  if (!((day && !label) || LIST.test(label) || /:$/.test(words) || beforeBullets || area || project)) return null;
  if (action(title) && !ORDER.test(title)) return null;
  if (/^(?:do not|don't|delete|remove|cancel|show|read|find|which|how|what|why|when|ignore|summari[sz]e|explain|compare|move|mark|complete)\b/i.test(title)) return null;
  const category = area ?? project?.category;
  return { ...(day ? { day: day.iso } : {}), ...(category ? { category } : {}), ...(project ? { projectId: project.id } : {}), ...(name || areaName || tag ? { heading: title } : {}) };
}

/** Null leaves other multi-line text to the usual readers, e.g. an email, a
 * paragraph, a project with steps or a question with context underneath. */
export function listRows(text: string, today: string, ctx: CaptureContext, action: (s: string) => boolean): ListRow[] | null {
  const lines = text.split(/[\r\n\v\f\u0085\u2028\u2029]+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2 || NOT_A_LIST.test(text) || /^(?:add|create|start|make)\s+(?:(?:a|new)\s+)*(?:project|goal|area|task with|steps)\b/i.test(lines[0]!)) return null;
  const cut = lines.map((l) => l.replace(MARK, "").trim());
  const rows: ListRow[] = [];
  let group: Omit<ListRow, "words"> = {}, structured = false, checked = false;
  for (const [i, line] of lines.entries()) {
    const words = cut[i]!, marked = line !== words, last = i === lines.length - 1;
    if (MARKED_DONE.test(words)) { checked = structured = true; continue; }
    // "Add these to my tasks" introduces the rows. "Add paper to the supply list" inside them is itself a row.
    const insideAction = i > 0 && ORDER.test(words) && !/:$/.test(words);
    if (!last && !marked && !insideAction) {
      // A bare title before bullets can introduce the list. Later rows need an actual heading signal.
      const head = header(words, i === 0 && cut[i + 1] !== lines[i + 1], today, ctx, action);
      if (head) {
        group = head.day && !head.heading ? { ...group, ...head } : { day: group.day, ...head };
        structured = true;
        continue;
      }
    }
    if (last && !marked && /^(?:all|both|everything|each|these|those)\b/i.test(words)) {
      const due = readWhen(words.toLowerCase(), today).day;
      if (due && !due.past && !words.toLowerCase().replace(due.text, "").replace(/\b(?:all|both|everything|each|these|those|due|for|by|on|are|is)\b/g, "").trim()) {
        for (const row of rows) row.day ??= due.iso;
        break;
      }
    }
    if (!structured && !marked && /^compare\b/i.test(words)) return null;
    if (!words || /^(?:if|unless|maybe|either|do not|don['’]t|ignore|summari[sz]e|explain|what|when|which|why|how|did you|show me)\b/i.test(words) || /[?]$/.test(words)) return null;
    if (marked) structured = true;
    rows.push({ words, ...group });
  }
  if ((!rows.length && !checked) || (!structured && (rows.length < 2 || rows.some(({ words }) => !action(words) && (words.length > 80 || /[.!?]\s|\b(?:is|are|was|were|said|writes?|has been|have been)\b/i.test(words)))))) return null;
  return rows;
}
