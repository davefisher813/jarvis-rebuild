// ONE ORDER, SEVERAL OF HIS OWN THINGS (27 December 2026). "Delete buy milk and call the plumber", "mark the report and the plumber done", "move the dentist
// and the report to Friday", "I bought milk, called the plumber and emailed Josh". His things have names that open on a verb, so the line was cut at the "and"
// and the second name was read as something new to do: he had a task called "Call the Plumber Done", and the plumber was still open.
//
// The order is said once and holds for every name in the line, up to the first words that are not a name of his ("delete buy milk and add eggs" is two
// orders). Each is then read exactly as if he had said it by itself (oneThing.ts), so a repeat still asks which one, two that fit are still put to him, and
// one that is not there is said. What asks first asks once: three deletes are one card with three names on it.
//
// Pure, but for the reading of his lists.
import type { Desk } from "./desk";
import { readRecordEdit } from "./changeWords";
import { eventsNamed, readEventChange, tidyAsk } from "./eventChange";
import { HE_DID, NEWS } from "../paste/parts";
import { whichNamed } from "./matching";
import { oneThing, type LineContext, type Read } from "./oneThing";
import type { ProposalContent } from "./tools/proposals";
import { isWhenOnly } from "../paste/remindWords";

interface Part { text: string; read: Read }
interface Order {
  /** Group 1 is the names, unless `at` says another. */
  re: RegExp;
  at?: 2;
  /** The same order over one of them. */
  one: (name: string, m: RegExpExecArray) => string;
  /** Where the names are looked for. */
  of: "events" | "tasks" | "finished" | "any";
  /** Every name has to be one of his: the words are said about the world too ("finish the report and the slides", "drop milk off at school"). */
  all?: true;
}

const LIST = "(?:\\s+(?:from|off(?:\\s+of)?|out\\s+of|on)\\s+(?:my|the)\\s+(?:(?:to-?do|task|main)\\s+)?(?:list|tasks|to-?dos|calendar|schedule))";
const ALREADY = "(?:(?:just|already|also|finally|now|both|all)\\s+)*";
const FAR = "(?:an?|half\\s+an|\\d{1,3}|two|three|four|five|ten|fifteen|twenty|thirty)\\s+(?:(?:half\\s+)?hours?|hrs?|minutes?|mins?|days?|weeks?)";
const done = (name: string) => `mark ${name} done`;
/** "Milk and the plumber aren't done after all". */
const NOT_YET = /^(.+?)\s+(?:are|were)(?:\s+not|n['\u2019]t)\s+(?:actually\s+)?(?:done|finished)(?:\s+(?:yet|after\s+all))?$/i;
const ORDERS: readonly Order[] = [
  { re: new RegExp(`^(?:mark|check|tick|cross)\\s+(.+?)\\s+(?:(?:as|both|all)\\s+)*(?:done|completed?|finished|off${LIST.replace("\\s+(?:from|off(?:\\s+of)?|out\\s+of|on)", "")}?)$`, "i"), one: done, of: "tasks" },
  { re: new RegExp(`^(?:check|tick|cross|knock)\\s+off\\s+(.+?)${LIST}?$`, "i"), one: done, of: "tasks" },
  { re: /^(?:complete|finish|close(?:\s+out)?|(?:(?:i['\u2019]?m|i am|we['\u2019]?re|we are)\s+)?done\s+with)\s+(.+)$/i, one: done, of: "tasks", all: true },
  { re: new RegExp(`^(?!(?:get|have|make|need|want|is|are|was|were)\\b)(.+?)\\s*[:,-]?\\s+(?:(?:is|are)\\s+)?${ALREADY}(?:done|finished|completed?|taken\\s+care\\s+of)$`, "i"), one: done, of: "tasks", all: true },
  { re: /^(?:make|mark|set|flag)\s+(.+?)\s+((?:(?:as|to|a|both|all)\s+)*(?:(?:high|top|low|no|normal|medium)\s+priority|urgent|important))$/i, one: (n, m) => `make ${n} ${m[2]!.replace(/\b(?:both|all)\s+/i, "")}`, of: "tasks" },
  { re: /^(?:move|push|bump|reschedule|shift|switch|slide|postpone|delay|put\s+off)\s+(.+)\s+((?:to|until|till)\s+\S.*)$/i, one: (n, m) => `move ${n} ${m[2]!}`, of: "any" },
  { re: /^(?:move|push|bump|shift|slide|postpone|delay|put\s+off)\s+(.+?)\s+((?:back|by|up|forward|out|ahead|down)\s+\S.*)$/i, one: (n, m) => `move ${n} ${m[2]!}`, of: "any" },
  { re: new RegExp(`^(?:delete|erase)\\s+(.+?)${LIST}?$`, "i"), one: (n) => `delete ${n}`, of: "any" },
  { re: new RegExp(`^(?:remove|take|drop|get\\s+rid\\s+of|trash|scratch|ditch|scrap)\\s+(.+?)${LIST}?$`, "i"), one: (n) => `delete ${n}`, of: "any", all: true },
  // How far, with nothing before it: "push milk and the report a week".
  { re: new RegExp(`^(?:move|push|bump|shift|slide|postpone|delay|put\\s+off)\\s+(.+?)\\s+(${FAR}(?:\\s+(?:later|earlier|sooner|back|out|ahead|up))?)$`, "i"), one: (n, m) => `push ${n} ${m[2]!}`, of: "any" },
  { re: /^(.+?)\s+(?:can|could)\s+(?:(?:both|all|probably)\s+)*wait\s+((?:until|till)\s+\S.*)$/i, one: (n, m) => `move ${n} ${m[2]!}`, of: "any" },
  { re: /^(?:make|set)\s+(.+?)\s+(?:(?:both|all)\s+)?((?:to\s+be\s+)?due\s+\S.*)$/i, one: (n, m) => `make ${n} ${m[2]!}`, of: "tasks" },
  { re: /^(?!(?:what|who|which|how)\b)(.+?)\s+(?:(?:is|are)\s+)?(?:(?:both|all|now)\s+)*(due\s+\S.*)$/i, one: (it, m) => `${it} ${m[2]!}`, of: "tasks", all: true },
  { re: /^(?:put|file|tag)\s+(.+?)\s+((?:under|in|into|as)\s+\S.*)$/i, one: (n, m) => `put ${n} ${m[2]!}`, of: "tasks", all: true },
  { re: /^(?:un-?check|un-?tick|re-?open)\s+(.+)$/i, one: (n) => `reopen ${n}`, of: "finished", all: true },
  { re: NOT_YET, one: (n) => `reopen ${n}`, of: "finished", all: true },
  { re: /^(cancel|call\s+off)\s+(.+)$/i, at: 2, one: (n) => `cancel ${n}`, of: "events" },
  { re: /^(skip)\s+(.+)$/i, at: 2, one: (n) => `skip ${n}`, of: "events", all: true },
  { re: /^(snooze|pause|resume|unpause)\s+(.+?)((?:\s+(?:for|until|till)\s+\S.*)?)$/i, at: 2, one: (n, m) => `${m[1]!} ${n}${m[3]!}`, of: "tasks", all: true },
  { re: /^((?:remind|alert|warn|notify)\s+me\s+.+?\s+before)\s+(.+)$/i, at: 2, one: (n, m) => `${m[1]!} ${n}`, of: "events", all: true },
  // Told, all the same: "practice and dinner are at the church now", "are cancelled", "got moved to Friday".
  { re: /^(.+?)\s+(?:are|were|got|have\s+been)\s+(?:(?:both|all|now)\s+)*(?:cancell?ed|called\s+off|rained\s+out)$/i, one: (it) => `${it} is cancelled`, of: "events", all: true },
  { re: /^(.+?)\s+(?:are|were|got|have\s+been)\s+(?:(?:both|all|now)\s+)*((?:moved|pushed|bumped|changed)\s+(?:(?:back|up)\s+)?(?:to|until)\s+\S.*)$/i, one: (it, m) => `${it} got ${m[2]!}`, of: "events", all: true },
  { re: /^(.+?)\s+are\s+(?:(?:both|all|now)\s+)*((?:at|in)\s+(?!\d)\S.*)$/i, one: (it, m) => `${it} is ${m[2]!}`, of: "events", all: true },
];
/** "Cancel practice and the lesson on Friday": the day at the end of it is when both of them are. */
const ON_DAY = /\s+((?:(?:on|for|this|next)\s+)*(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\s+(?:morning|afternoon|evening|night))?)$/i;
const sameDay = (names: readonly string[]): string[] => { const on = ON_DAY.exec(names.at(-1)!)?.[1]; return on && !names.slice(0, -1).some((n) => ON_DAY.test(n)) ? names.map((n, i) => (i === names.length - 1 ? n : `${n} ${on}`)) : [...names]; };

/** Words that keep a line from being one plain order: what is left out, what hangs on something, a question. */
const BUT = /\b(?:if|unless|except|besides|instead|rather|but|maybe|either|or|whether|not|only|everything|when|then)\b|n['\u2019]t\b|\?\s*$|[;:]\s|\.\s+\S/i;
/** What he did, one thing after another. */
const DID = new RegExp(`^(?:i|we)\\s+(?:(?:did|have|just|already|also|finally)\\s+)*(?=\\S)`, "i");
/** It opens a new order, so what comes after the names is a line of its own. */
const FRESH = /^(?:add|remind|call|text|email|tell|ask|move|cancel|delete|put|schedule|book|buy|get|pick|send|pay|mark|log|note|make|let|give|what|when|where|who|how|is|are|do|can|could|will|set|save|write|order|find|check|finish|start|create|show|i|we|i['\u2019]m|it['\u2019]s|also)\b/i;
const SEP = /\s*,\s*(?:(?:and|also|plus)\s+)?|\s+(?:and|plus|&)\s+(?:also\s+)?/i;

const MOVED = /^(move|push|bump|reschedule|shift|switch|slide|postpone|delay|change)\s+(.+)$/i;
const OWN_TIME = /\S\s+(?:to|until|till|back|up|by)\s+(?:(?:to|by)\s+)?(?:an?\s+(?:half\s+)?hour|half|\d|noon|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:this|next|the)\s|(?:sun|mon|tues|wednes|thurs|fri|satur)day|today|tonight|tomorrow|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i;

/** "Delete milk plumber and josh": two of his things with no pause between them. Only where the words are no one thing of his and every piece of them is. */
function unjoined(words: string, has: (words: string, exact?: true) => boolean): string[] | null {
  const w = words.split(/\s+/);
  // "Dinner Friday" is one thing and its day.
  if (w.length < 2 || w.length > 6 || w.some((x) => isWhenOnly(x)) || FRESH.test(words) || /\b(?:with|for|to|at|on|in|of|about|the|my|a|an)\b/i.test(words) || has(words)) return null;
  const from = (i: number): string[] | null => {
    if (i === w.length) return [];
    for (let n = w.length - i; n > 0; n--) { const run = w.slice(i, i + n).join(" "), rest = n < w.length && has(run) ? from(i + n) : null; if (rest) return [run, ...rest]; }
    return null;
  };
  return from(0);
}

/** The names in it, and what is left of the line after the last one. A name of his that holds an "and" is one name. */
function named(list: string, has: (words: string, exact?: true) => boolean, all: boolean): { names: string[]; rest: string } | null {
  const bits = list.split(SEP).map((x) => x.trim()).filter(Boolean).flatMap((b) => unjoined(b, has) ?? [b]), names: string[] = [];
  if (bits.length < 2 || bits.length > 14) return null;
  let known = 0, i = 0;
  while (i < bits.length) {
    // The longest run that is exactly one of them first: "Mac and Cheese".
    let n = 1;
    for (let k = bits.length - i; k > 1; k--) { const run = bits.slice(i, i + k).join(" and "); if (has(run, true)) { n = k; break; } }
    const words = bits.slice(i, i + n).join(" and ").replace(/^(?:both|all)\s+/i, "").replace(/\s+(?:too|as well)$/i, "");
    // "Move dinner with Marco and Kim to 8": who it is with goes on, and is not another thing.
    if (names.length && /\bwith\b/i.test(names.at(-1)!) && /^[A-Z][\w'\u2019.-]*(?:\s+[A-Z][\w'\u2019.-]*)?$/.test(words) && !has(words, true)) return null;
    if (has(words)) known++;
    else if (all || FRESH.test(words)) break;
    names.push(words);
    i += n;
  }
  const rest = bits.slice(i).join(" and ");
  if (names.length < 2 || !known || (all && rest && !FRESH.test(rest))) return null;
  return { names, rest };
}

/** Something he has, changed: not a thing saved new, and not a word said back. */
const CHANGED = new Set(["edit", "update_task", "move_event", "cancel_events", "delete_tasks", "delete_record"]);
const only = (r: Read | undefined): ProposalContent | null => (r?.kind === "do" && r.jobs.length === 1 && r.jobs[0]!.after === undefined ? r.jobs[0]!.content : null);
/** Two that ask the same thing of him are one thing to say yes to. */
function together(a: ProposalContent, b: ProposalContent): ProposalContent | null {
  if (a.kind === "delete_tasks" && b.kind === "delete_tasks") return { kind: "delete_tasks", tasks: [...a.tasks, ...b.tasks.filter((t) => !a.tasks.some((x) => x.id === t.id))] };
  if (a.kind === "cancel_events" && b.kind === "cancel_events" && a.verb === b.verb && ![a, b].some((x) => x.on || x.rest || x.days || x.stay)) return { ...a, events: [...a.events, ...b.events.filter((e) => !a.events.some((x) => x.id === e.id))] };
  return null;
}
function gathered(parts: readonly Part[]): Part[] {
  const out: Part[] = [];
  for (const p of parts) {
    const b = only(p.read), at = b ? out.findIndex((x) => { const a = only(x.read); return !!a && !!together(a, b); }) : -1;
    if (at < 0) { out.push(p); continue; }
    const had = out[at]!, r = had.read as Extract<Read, { kind: "do" }>;
    out[at] = { text: `${had.text} and ${p.text}`, read: { ...r, jobs: [{ ...r.jobs[0]!, content: together(only(r)!, b!)! }], ...(r.refs || (p.read as typeof r).refs ? { refs: [...(r.refs ?? []), ...((p.read as typeof r).refs ?? [])] } : {}) } };
  }
  return out;
}

/** The same order for each thing it names, each read by itself, and what is left of the line. Null: it is not one order over several of his things. */
export async function manyNamed(line: string, desk: Desk, c: LineContext): Promise<{ parts: Part[]; rest: string } | null> {
  const text = tidyAsk(line);
  // "Did I buy milk and call the plumber?": each is looked up, and each is answered.
  const did = /^did\s+(?:i|we)\s+(?:(?:ever|already|actually)\s+)*(\S.*?)\s*\??$/i.exec(line.trim()), asked = did ? did[1]!.split(SEP).map((x) => x.trim()).filter(Boolean) : [];
  if (asked.length > 1 && asked.length < 9) {
    const names = (await desk.tasks()).map((t) => t.data.text);
    if (!asked.every((x) => whichNamed(x, names, (t) => t).some((h) => h.sure))) return null;
    const { entity: _e, ...own } = c, said = await Promise.all(asked.map((x) => oneThing(`did I ${x}?`, desk, { ...own, part: true })));
    if (!said.every((r): r is Extract<Read, { kind: "answer" }> => r.kind === "answer")) return null;
    return { parts: [{ text: line, read: { kind: "answer", text: said.map((r) => r.text).join("\n"), refs: said.flatMap((r) => r.refs ?? []) } }], rest: "" };
  }
  if (text.length > 400 || /\n/.test(text) || !SEP.test(text) || (BUT.test(line.trim()) && !NOT_YET.test(text))) return null;
  const read = (words: string): Promise<Read> => { const { entity: _e, ...own } = c; return oneThing(words, desk, { ...own, part: true }); };
  const told = DID.exec(text);
  if (told) {
    // Told, not ordered: only what is surely one of his is ticked off, and the rest is his day ("I called Kim and finished the report").
    const bits = text.slice(told[0].length).split(SEP).map((x) => x.trim()).filter(Boolean);
    if (bits.length < 2 || bits.length > 14) return null;
    const parts: Part[] = [];
    for (const b of bits) { const words = `I ${b}`; parts.push({ text: words, read: await read(words) }); }
    const ticked = parts.filter((p) => { const x = only(p.read); return x?.kind === "edit" ? x.set.act === "done" : x?.kind === "update_task" && x.change.done === true; });
    const day = (p: Part) => ticked.includes(p) || ((HE_DID.test(p.text) || NEWS.test(p.text)) && !/\b(?:need|have\s+to|got\s+to|gotta|should|must|want|remind|tomorrow|tonight|next)\b/i.test(p.text));
    return ticked.length && parts.every(day) ? { parts: ticked, rest: "" } : null;
  }
  // "Move practice to 6 and the game to 8": the verb is said once, and each has its own time.
  const moved = MOVED.exec(text), apart = moved ? moved[2]!.split(SEP).map((x) => x.trim()) : [];
  if (apart.length > 1 && apart.length < 15 && apart.every((x) => OWN_TIME.test(x))) {
    const parts: Part[] = [], tasks = (await desk.tasks()).filter((t) => !t.data.done);
    // One that opens on a verb is an order of its own, unless that is what a task of his is called.
    for (const x of apart) { const its = x.slice(0, x.search(/\s+(?:to|until|till|back|up|by)\s/i)), words = FRESH.test(x) && !whichNamed(its, tasks, (t) => t.data.text).some((h) => h.sure) ? x : `${moved![1]!} ${x}`; parts.push({ text: words, read: await read(words) }); }
    return { parts, rest: "" };
  }
  for (const o of ORDERS) {
    const m = o.re.exec(text);
    if (!m) continue;
    const today = desk.today, tasks = o.of === "events" ? [] : (await desk.tasks()).filter((t) => (o.of === "finished") === !!t.data.done), events = o.of === "tasks" || o.of === "finished" ? [] : await desk.events();
    const others = o.of === "any" && /^delete /.test(o.one("", m)) ? [...(await desk.notes()).filter((n) => !n.data.deletedAt).map((n) => n.data.title ?? ""), ...(await desk.projects()).map((p) => p.data.title), ...(await desk.goals()).map((g) => g.data.title), ...(await desk.bills()).map((b) => b.data.vendor)] : [];
    const has = (words: string, exact?: true): boolean => {
      const hit = (list: readonly string[]) => whichNamed(words, list, (x) => x).some((h) => !exact || h.exact);
      return hit(tasks.map((t) => t.data.text)) || hit(others) || (exact ? hit(events.map((e) => e.data.title)) : eventsNamed(words, events, today).length > 0);
    };
    const found = named(m[o.at ?? 1]!, has, !!o.all);
    if (!found) continue;
    // An order whose end comes after the names ("... to Friday") has nothing left over: it holds for all of them.
    const parts: Part[] = [];
    // "Delete buy milk and email Josh about Friday": the Friday is in that one's own name, and is no day for the others.
    for (const n of /^(?:cancel|call\s+off|skip|delete)\b/i.test(text) && !has(found.names.at(-1)!, true) ? sameDay(found.names) : found.names) { const words = o.one(n, m); parts.push({ text: words, read: await read(words) }); }
    return { parts: gathered(parts), rest: found.rest };
  }
  // "Milk's done, plumber's done", "practice is cancelled and dinner's moved to 8": each is a change said whole, one after another. What he tells of his day
  // that is on no list of his is only his day.
  const bits = text.split(SEP).map((x) => x.trim()).filter(Boolean), edits = bits.map((b) => readRecordEdit(b));
  if (bits.length < 2 || bits.length > 14 || !bits.every((b, i) => !!edits[i] || !!readEventChange(b))) return null;
  const parts: Part[] = [];
  for (const b of bits) parts.push({ text: b, read: await read(b) });
  const his = parts.filter((p) => p.read.kind === "choose" || p.read.kind === "question" || CHANGED.has(only(p.read)?.kind ?? "")), sure = his.some((p) => p.read.kind === "do");
  return sure && (his.length === parts.length || edits.every((e) => e?.stated && e.act === "done")) ? { parts: gathered(his), rest: "" } : null;
}
