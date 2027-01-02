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
  /** Its heading says what these are: "Reminders:" over lines with a clock on each. */
  remind?: true;
  /** Its heading says these are what he spent. */
  spent?: true;
  /** What stands further in under it and is no job of its own: "orange, 12 of them", under buying the cones. */
  details?: string[];
}

const MARK = /^(?:[*+\p{Dash_Punctuation}]\s+|[•‣⁃◦▪●○▫‧·]\s*|\(?\d{1,3}[.)](?!\d)\s*|\d{1,3}\s*[-:]\s+)?(?:\[\s*\]\s*|[☐□🔲]\uFE0F?\s*)?(?=\S)/u;
const MARKED_DONE = /^(?:\[\s*[xX✓]\s*\]|[☑✅✓✔])/u;
const LIST = /\b(?:items|tasks|(?:to[ -]?dos?|task|shopping|grocery)\s+list|to[ -]?dos?|(?:things|stuff|what) (?:(?:i|we) (?:(?:still )?(?:need|have|got) )?)?to (?:do|finish|get done)|checklist|errands|chores|list)\b/i;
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

/** "Reminders", "remind me to", "reminders for tomorrow" once the day is off it. */
const REMIND = /^(?:(?:please|can you|could you|set|add|make|create|my|some|these|the following|following)\s+)*(?:reminders?(?:\s+list)?|remind\s+me(?:\s+(?:to|about))?)$/i;
/** "Spent today:", "expenses", "what I bought". */
const SPENT = /^(?:(?:my|our|what|stuff|things|all|the)\s+)*(?:(?:i|we)\s+)?(?:spent|spend|spending|expenses?|bought|paid(?:\s+for)?|purchases?|receipts|costs?)(?:\s+(?:money|on|for|so\s+far|stuff))*$/i;
/** One line of what he spent: "gas 40", "$12 lunch", "45 on cones". Said as the reader of money knows it. Null: it is no sum. */
const SUM = /^\$?(\d{1,5}(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?\s+(?:on\s+|for\s+|at\s+)?([a-z][\w'\u2019 &-]{1,40})$|^([a-z][\w'\u2019 &-]{1,40}?)(?:\s*[-:=]|\s+(?:was|were|cost|came\s+to))?\s+\$?(\d{1,5}(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?$/i;
export const sumRow = (words: string): string | null => { const m = SUM.exec(words.trim().replace(/[.,;]+$/, "")); return m ? `spent ${m[1] ?? m[4]} on ${(m[2] ?? m[3])!.trim()}` : null; };
/** What may stand in front of a list on one line: what it is a list of, or the day it is for. */
const DAY = "(?:today|tonight|tomorrow|this\\s+(?:week|weekend)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)";
const OVER = new RegExp(`^(?:(?:my|our|the)\\s+)?(?:(?:grocer(?:y|ies)|shopping|packing|hardware|store|costco|target|walmart|to[ -]?do|task|chore|errand|supply|reminder)s?(?:\\s+list)?|(?:tasks|list|checklist|errands|chores|reminders|supplies)|(?:things|stuff|what)\\s+(?:i\\s+(?:need|have)\\s+)?to\\s+(?:do|buy|get|pack|bring|grab|order|pick\\s+up|finish)|remind\\s+me\\s+to|${DAY})(?:\\s+(?:for|on)\\s+[\\w'\u2019 -]{2,30}|\\s+${DAY})?\\s*$`, "i");

/** A LIST ON ONE LINE IS A LIST (2 January 2027). "1. Buy cones 2. Call the printer 3. Order jerseys" and "groceries: eggs, bread, chicken" were held until the AI was on.
 *  They become the lines they would have been and are read as any list is. `others`: words he pasted, where three jobs with commas between them are one list to say yes to
 *  once. Said by him they are his own sentence, and his sentences are read elsewhere. Null: this is no list. */
export function onLines(text: string, others: boolean, action: (s: string) => boolean): string | null {
  const t = text.trim();
  if (!t || /[\r\n\v\f\u0085\u2028\u2029]/.test(t) || NOT_A_LIST.test(t)) return null;
  const whole = (items: string[], least: number) => items.length >= least && items.every((x) => x.length > 1 && x.length <= 80);
  // Numbered from one, in order, and the first at the start or right after what the list is.
  const marks = [...t.matchAll(/(?:^|\s)\(?(\d{1,2})[.)]\s+(?=\S)/g)], lead = marks.length ? ends(t.slice(0, marks[0]!.index)) : "";
  if (marks.length > 1 && marks.every((m, i) => Number(m[1]) === i + 1) && (!lead || OVER.test(lead) || LIST.test(lead) || ORDER.test(lead))) {
    const items = marks.map((m, i) => t.slice(m.index! + m[0].length, marks[i + 1]?.index).trim().replace(/[,;]$/, ""));
    if (whole(items, 2)) return [...(lead ? [`${lead}:`] : []), ...items.map((x, i) => `${i + 1}. ${x}`)].join("\n");
  }
  // "- Buy cones - Call the printer", "Buy cones \u2022 Call the printer".
  const dot = /[\u2022\u25CF\u25AA\u2023]/.test(t) ? t.split(/\s*[\u2022\u25CF\u25AA\u2023]\s*/) : /^[-*\u2013-\u2015]\s/.test(t) ? t.split(/(?:^|\s)[-*\u2013-\u2015]\s+/) : [], first = ends(dot[0] ?? "");
  if (dot.length > 2 && (!first || OVER.test(first) || LIST.test(first) || dot.length > 2 && action(first))) {
    const over = first && !action(first) ? [`${first}:`] : [], items = (over.length || !first ? dot.slice(1) : dot).map((x) => x.trim()).filter(Boolean);
    if (whole(items, 2)) return [...over, ...items.map((x) => `- ${x}`)].join("\n");
  }
  const split = (s: string) => s.split(/\s*[,;]\s*(?:and\s+|&\s+)?|\s+(?:and|&)\s+(?=[^,;]+$)/i).map((x) => x.trim().replace(/[.!]+$/, "")).filter(Boolean);
  const m = /^([^:]{2,60}?)\s*:\s*(\S[\s\S]*)$/.exec(t);
  if (m && OVER.test(m[1]!)) { const items = split(m[2]!); if (whole(items, 2) && items.every((x) => x.split(/\s+/).length <= 8 && !/[?]/.test(x))) return [`${m[1]!.trim()}:`, ...items.map((x) => `- ${x}`)].join("\n"); }
  if (others) { const items = split(t); if (whole(items, 2) && items.every((x) => action(x) && !/[.?!]\s/.test(x))) return items.map((x) => `- ${x}`).join("\n"); }
  return null;
}

const REACHES = /^(?:(?:phone|cell|tel|call|email|link|at)\s*[:.]?\s*)?(?:\+?1?[\s.-]*\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}(?:\s*(?:x|ext\.?)\s*\d+)?|[^\s@]+@[^\s@]+\.[a-z]{2,}|(?:https?:\/\/|www\.)\S+)$/i;
function header(words: string, beforeBullets: boolean, today: string, ctx: CaptureContext, action: (s: string) => boolean): Omit<ListRow, "words"> | null {
  if (words.length > 100 || /[?!]/.test(words) || /^(?:note|task|event|reminder|decision)\s*:\s*\S/i.test(words)) return null;
  const title = ends(words.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, ""));
  const lower = normalizeSpoken(title).toLowerCase(), when = readWhen(lower, today);
  if (when.time || when.repeat || when.day?.past) return null;
  const day = when.day ?? matchDue(lower, today);
  const withoutDate = day ? lower.replace(day.text, " ").replace(/['’]s\b/, "").replace(/\b(?:on|due|for|by)\s*$/i, "").trim() : lower;
  const label = withoutDate.replace(ORDER, "").replace(/\s+/g, " ").trim();
  if (REMIND.test(label) && (/:$/.test(words) || beforeBullets)) return { ...(day ? { day: day.iso } : {}), remind: true };
  if (SPENT.test(label) && (/:$/.test(words) || beforeBullets)) return { ...(day ? { day: day.iso } : {}), spent: true };
  const tag = readAreaTag(label, ctx.categories ?? []), areaName = /\(([^()]+)\)/.exec(label)?.[1];
  const name = ends(label.replace(/\([^()]*\)/g, "").replace(tag?.text ?? "", "").replace(LIST, "").trim().replace(/^(?:for|in|my|our|the)(?:\s+|$)/i, ""));
  const area = tag?.id ?? one(ctx.categories?.filter((a) => same(a.name, areaName ?? name)) ?? [])?.id;
  const scoped = !!(tag || areaName);
  const project = name && (scoped ? !!area : !area) ? one(ctx.projects?.filter((p) => same(p.title, name) && !(area && p.category && p.category !== area)) ?? []) : undefined;
  if (!((day && !label) || LIST.test(label) || /:$/.test(words) || beforeBullets || area || project)) return null;
  if (action(title) && !ORDER.test(title)) return null;
  if (/^(?:do not|don't|delete|remove|cancel|show|read|find|which|how|what|why|when|ignore|summari[sz]e|explain|compare|move|mark|complete)\b/i.test(title)) return null;
  const category = area ?? project?.category;
  return { ...(day ? { day: day.iso } : {}), ...(category ? { category } : {}), ...(project ? { projectId: project.id } : {}), ...(name || areaName || tag ? { heading: title } : {}) };
}

/** Somebody talking, and no line of a list: "I think we should move practice", "it was closed. Try Monday." */
const TALKS = /^(?:(?:so|and|but|also|well|hey|ok|okay|oh|yeah|like|then|because|maybe)\b[,\s]|(?:i|we|you|he|she|it|they|this|that|there|who|what)(?:['\u2019](?:m|s|re|ve|ll|d))?\s)|[.!?]\s+\S|\b(?:is|are|was|were|because|cause|cuz)\b/i;
/** Every line of it is a thing or something to do, and nobody is talking. */
export const allThings = (rows: readonly ListRow[], action: (s: string) => boolean): boolean => rows.every(({ words }) => (action(words) && !/[.!?]\s+\S/.test(words)) || !TALKS.test(words));

/** Null leaves other multi-line text to the usual readers, e.g. an email, a
 * paragraph, a project with steps or a question with context underneath. */
export function listRows(text: string, today: string, ctx: CaptureContext, action: (s: string) => boolean): (ListRow[] & { structured?: boolean }) | null {
  const full = text.split(/[\r\n\v\f\u0085\u2028\u2029]+/).filter((l) => l.trim()), lines = full.map((l) => l.trim());
  /** How far in each line stands. */
  const deep = full.map((l) => /^[ \t\u00A0]*/.exec(l)![0].replace(/\t/g, "    ").length);
  if (lines.length < 2 || NOT_A_LIST.test(text) || /^(?:add|create|start|make)\s+(?:(?:a|new)\s+)*(?:project|goal|area|task with|steps)\b/i.test(lines[0]!)) return null;
  const cut = lines.map((l) => l.replace(MARK, "").trim());
  const rows: ListRow[] = [];
  let at = -1, nest: { deep: number; group: Omit<ListRow, "words"> } | null = null;
  let group: Omit<ListRow, "words"> = {}, structured = false, checked = false;
  for (const [i, line] of lines.entries()) {
    const words = cut[i]!, marked = line !== words, last = i === lines.length - 1;
    if (nest && deep[i]! <= nest.deep) { group = nest.group; nest = null; }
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
    // Further in than the line above it: part of that one. Under something to do it is a detail of it, and under a plain name it is one of the things that name is over.
    const near = at >= 0 && at === i - 1 - (rows.at(-1)?.details?.length ?? 0) ? rows.at(-1)! : null, under = near && deep[i]! > deep[at]! + 1 ? near : null;
    // A number, an address on the web or an email by itself is how to do the one above it, however far in it stands. It was a task called 555-201-9999.
    if (near && REACHES.test(words) && action(near.words)) { (near.details ??= []).push(words); continue; }
    if (under && action(under.words) && !action(words)) { (under.details ??= []).push(words); continue; }
    if (under && !action(under.words) && !under.details) { rows.pop(); nest ??= { deep: deep[at]!, group }; group = { ...group, heading: under.words }; }
    rows.push({ words, ...group });
    at = i;
  }
  if ((!rows.length && !checked) || (!structured && (rows.length < 2 || rows.some(({ words }) => !action(words) && (words.length > 80 || /[.!?]\s|\b(?:is|are|was|were|said|writes?|has been|have been)\b/i.test(words)))))) return null;
  return Object.assign(rows, { structured });
}
