// SEVERAL LINES ABOUT ONE THING (2 January 2027). "Team dinner / Friday Jan 8, 7:00 PM / Olive Garden, Route 1" was read as a list: a task called Team Dinner, two events
// called 7:00 PM and a task called Olive Garden. An invite, a flyer, a week of practices under their name, a bill, a receipt, a card with somebody's number on it and a
// roster are each one thing (or one thing several times), and the lines are what is known about it. What people wrote to each other is no list either, and only
// somebody who can read it says what is in it ("talk").
//
// It claims nothing it is not sure of: an event needs its name on a line of its own, and a line under it that is only a day and a clock. Pure.
import type { ParsedEntity } from "./deterministic";
import { isWhenOnly } from "./remindWords";
import { normalizeSpoken } from "./spoken";
import { matchDue, readWhen } from "./when";
import { lineCase, titleCase } from "../shared/casing";

export interface BlockDeps {
  today: string;
  /** How one line of his is read (deterministic.ts). */
  line: (words: string) => ParsedEntity;
  /** It opens on something to do. */
  action: (words: string) => boolean;
}

const MARK = /^(?:[*+\p{Dash_Punctuation}]\s+|[\u2022\u2023\u2043\u25E6\u25AA\u25CF\u25AB\u25CB\u2027\u00B7]\s*)/u;
/** The little pictures an invite wears: a calendar, a clock, a pin. What one stands for is what its line says, and a pin is where. */
const PICTURE = /^(?:\p{Extended_Pictographic}[\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]*\s*)+/u, PIN = /^(?:\u{1F4CD}|\u{1F4CC}|\u{1F5FA}\uFE0F?|\u{1F3DF}\uFE0F?|\u{1F3E0})\s*(?=\S)/u;
const LABEL = /^(when|dates?|day|time|where|location|place|address|venue|what|event|occasion|subject|title|class|who|with|host|coach|notes?|details?|info|bring|wear|cost|price|fee|phone|cell|mobile|email|rsvp(?:\s+by)?)\s*(?::|\s[\u2013-\u2015-]\s)\s*(\S.*)$/i;
const WHENS = /^(?:when|dates?|day|time)$/i, WHERE = /^(?:where|location|place|address|venue)$/i, NAMED = /^(?:what|event|occasion|subject|title|class)$/i;
/** Words an invite puts round its day and its clock. */
const plainWhen = (s: string): string => s.replace(/\s*[@|\u00B7\u2022]\s*/g, " ").replace(/\b(?:e[sd]?t|c[sd]t|m[sd]t|p[sd]t|sharp|local(?:\s+time)?)\b\.?/gi, " ").replace(/^(?:from|starts?(?:\s+at)?|starting(?:\s+at)?|begins?(?:\s+at)?|doors(?:\s+at)?|kickoff|tip-?off|first\s+pitch)\s*:?\s+(?=\d)/i, "").replace(/\((?:[a-z]{3,9})\)/gi, " ").replace(/\s{2,}/g, " ").trim();
const clock = (s: string, today: string) => readWhen(normalizeSpoken(plainWhen(s)).toLowerCase(), today).time;
const day = (s: string, today: string) => { const l = normalizeSpoken(plainWhen(s)).toLowerCase(); return readWhen(l, today).day ?? matchDue(l, today); };
const when = (s: string): boolean => isWhenOnly(plainWhen(s).replace(/[,;]+/g, ",").replace(/^,|,$/g, ""));

const STREET = /^\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Z0-9][\w.'\u2019-]*(?:\s+[A-Z0-9][\w.'\u2019-]*){0,4}\s*(?:,|$)|\b(?:st(?:reet)?|ave(?:nue)?|r(?:oa)?d|route|rte|hwy|highway|blvd|boulevard|dr(?:ive)?|ln|lane|ct|court|pl(?:ace)?|pkwy|parkway|plaza|suite|ste|floor|fl|room|rm|field|gate|building|bldg)\b\.?\s*#?\s*\w{0,6}\s*(?:,|$)/i;
const PLACE = /\b(?:field(?:s|house)?|gym(?:nasium)?|park|stadium|arena|center|centre|complex|school|hall|church|restaurant|grill|cafe|diner|library|rink|pool|court(?:s)?|club(?:house)?|hotel|office|hospital|clinic|barn|hangar|facility|academy|ymca|zoom|theat(?:er|re)|garden|house|place|my place)\b/i;
/** What an invite asks of whoever comes: about it, and no job of its own. */
const ASKED = /^(?:please\s+)?(?:bring|wear|arrive|come|rsvp|park|enter|use|meet|join|dial|call\s+if|text\s+if|no\s|dress|tickets?|cost|free|parking|food|snacks?|kids|guests|all\s|open\s|hosted|sponsored|questions|contact|for\s+more|see\s+you|hope|looking\s+forward|let\s+(?:me|us)\s+know|thanks|thank\s+you)\b/i;
const URL = /^(?:https?:\/\/|www\.)\S+$|^(?:link|website|zoom|register|tickets?)\s*:\s*\S+\.\S+/i;
const MONEY = /\$\s?(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*\.\d{2})\b/;
const sum = (s: string): number | null => { const m = MONEY.exec(s), n = m ? Number((m[1] ?? m[2])!.replace(/,/g, "")) : NaN; return Number.isFinite(n) && n > 0 ? n : null; };
const OWED = /^(?:(?:total|new|current|statement|minimum|outstanding|remaining)\s+)*(?:amount|total|balance|payment|amt|invoice\s+total)(?:\s+(?:is\s+)?(?:now\s+)?(?:due|owed|payable))?\s*[:\u2013-\u2015-]?\s*(?=[^a-z]*$)/i;
const DUE = /^(?:payment\s+|bill\s+)?(?:due(?:\s+(?:date|by|on))?|auto-?\s?pay(?:ment)?(?:\s+(?:date|on|scheduled(?:\s+for)?))?|renews(?:\s+on)?|(?:next|scheduled)\s+payment(?:\s+(?:date|on))?|(?:please\s+)?pay(?:able|ment)?\s+by|must\s+be\s+paid\s+by|payment\s+date)\s*[:\u2013-\u2015-]?\s*(\S.*)$/i;
const TOTAL = /^(?:grand\s+|order\s+)?total(?:\s+(?:paid|charged))?\s*[:\u2013-\u2015-]?\s*(?=[^a-z]*$)|^(?:you\s+paid|paid|charged)\s*[:\u2013-\u2015-]?\s*(?=[^a-z]*$)/i;
const EMAIL = /^(?:e-?mail\s*:\s*)?([^\s@]+@[^\s@]+\.[^\s@]+)$/i, PHONE = /^(?:(?:phone|cell|mobile|tel|home|work|office|c|m|p|t)\s*[:.]\s*)?([+(\d][\d\s().+-]{6,}(?:\s*(?:x|ext\.?)\s*\d+)?)$/i;
const A_NAME = /^(?:(?:coach|dr|mr|mrs|ms)\.?\s+)?[A-Z][\w.'\u2019-]*(?:\s+[A-Z][\w.'\u2019-]*){0,2}$/;
/** "Ryan: can we do 5 instead", "Me: sure". */
const SAYS = /^(?:\[?\d{1,2}[:/][^\]A-Za-z]{2,20}(?:[AP]M)?\]?\s*[-,]?\s*)?([A-Z][\w.'\u2019-]*(?:\s+[A-Z][\w.'\u2019-]*)?|me|you|him|her|mom|dad)\s*:\s+\S/;
const NO_SPEAKER = /^(?:when|dates?|day|time|where|location|place|address|venue|what|event|occasion|subject|title|class|who|with|host|notes?|details?|info|bring|wear|cost|price|fee|phone|cell|mobile|email|rsvp|task|tasks|note|reminder|reminders|decision|decided|idea|total|amount|balance|due|payment|today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|groceries|shopping|errands|todo|also|ps|link|website|step|option|week|set|sets|breakfast|lunch|dinner)$/i;
const HELLO = /^(?:hi|hey|hello|dear|good\s+(?:morning|afternoon|evening)|greetings|yo)\b[^.?!\n]{0,40}[,!.]?$/i;
/** A heading over what is kept, and never over things to do. */
const KEPT = /^(?:(?:the|my|our|team|starting|game|opening|final)\s+|[\w&'\u2019-]+\s+(?=(?:roster|line-?ups?)\b))*(?:rosters?|line-?ups?|depth\s+chart|starters|batting\s+order|guest\s+list|attendance|head\s*count|menu|recipe|ingredients|scores?|results|standings|stats|measurements|sizes|dimensions|door\s+codes?|codes|directions|lyrics|contacts|phone\s+numbers|meeting\s+notes|minutes|recap|summary|play\s*book|signals|rules)(?:\s+(?:for|from|of|on|vs\.?|against)\s+.{1,40})?\s*[:\u2013-\u2015-]?$/i;

const CAME = /^(?:departs?|departure|departing|dep\.?|leaves?|leaving)\s*:?\s+(.+)$/i, WENT = /^(?:arrives?|arrival|arriving|arr\.?|lands?|landing)\s*:?\s+(.+)$/i;
/** The name of a thing, out of a line that is a heading over its days: "Practice Schedule" is a week of practice. */
const nameOf = (s: string): string => s.replace(/^(?:what|event|occasion|subject|title)\s*:\s*/i, "").replace(/\s*[:\u2013-\u2015-]\s*$/, "").replace(/\s+(?:schedule|times|dates|calendar|days|hours)$/i, "").replace(/^(?:you(?:['\u2019]?re|\s+are)\s+invited\s+to|invitation\s*(?:to|:)|reminder\s*:)\s*/i, "").replace(/[!.]+$/, "").trim();
const asTitle = (s: string): string => lineCase(titleCase(nameOf(s)));

/** One event, from its name and the lines that say when. Null: what they say is not one day and one clock. */
function happens(name: string, whens: readonly string[], d: BlockDeps, over?: string): ParsedEntity | null {
  const said = whens.map(plainWhen).join(" ").replace(/,(?=\s|$)/g, " ").replace(/\s{2,}/g, " ").trim();
  if (!clock(said, d.today)) return null;
  const e = d.line(`${nameOf(name)} ${said}${over && !day(said, d.today) ? ` ${over}` : ""}`);
  return e.kind === "event" && e.date && e.start ? { ...e, title: asTitle(name), confident: true } : null;
}

/** A name on a line of its own, the lines that say when, and what stands under them. Several of those, one after another, are several events. */
function events(lines: readonly string[], d: BlockDeps): ParsedEntity[] | null {
  const is = lines.map((l) => when(l)), out: ParsedEntity[] = [], opens = is.indexOf(false);
  const first = is.indexOf(true);
  if (first < 0) return null;
  const over = first > 1 ? lines.slice(0, first - 1) : [], from = first > 1 ? first - 1 : 0;
  // "Monday:" over what he has to do is the day of a list, and no event.
  const lead = first === 0;
  if (lead && (opens < 0 || !lines.slice(0, opens).some((l) => clock(l, d.today)))) return null;
  if (over.length > 1 || over.some((l) => d.action(l) || l.split(/\s+/).length > 8)) return null;
  const day_ = over[0] ? day(over[0], d.today)?.text : undefined;
  for (let i = from; i < lines.length;) {
    let name: string, whens: string[] = [];
    if (lead) { while (i < lines.length && is[i]) whens.push(lines[i++]!); name = lines[i++] ?? ""; } else { name = lines[i++]!; while (i < lines.length && is[i]) whens.push(lines[i++]!); }
    if (!name || !whens.length || name.length > 80 || clock(name, d.today) || day(name, d.today) || /[?]$/.test(name) || /[.!]\s+\S/.test(name)) return null;
    // What stands under it, up to the next name that has a time under it.
    const under: string[] = [];
    while (i < lines.length && (lead || !is[i + 1])) { if (is[i]) return null; under.push(lines[i++]!); }
    if (under.length > 5) return null;
    // Each line with a day and a clock of its own is that thing again on that day: "Mon 6pm, Wed 6pm, Fri 5pm".
    const each = whens.length > 1 && whens.every((w) => !!clock(w, d.today) && !!day(w, d.today)) ? whens.map((w) => [w]) : [whens];
    if (each.length === 1 && (whens.filter((w) => day(w, d.today)).length > 1 || whens.filter((w) => clock(w, d.today)).length > 1)) return null;
    const made = each.map((w) => happens(name, w, d, day_));
    if (made.some((e) => !e)) return null;
    // Where it is, what is asked of whoever comes, and what is a job of its own.
    const spot = under.findIndex((l) => !d.action(l) && !ASKED.test(l) && !URL.test(l) && (STREET.test(l) || PLACE.test(l) || /^(?:at|in|@)\s+\S/i.test(l) || (/^[A-Z]/.test(l) && l.split(/\s+/).length < 7 && !/[.!?]$/.test(l))));
    // The line under a place that is only its street belongs to it.
    const street = spot >= 0 && under[spot + 1] && STREET.test(under[spot + 1]!) && !STREET.test(under[spot]!) ? spot + 1 : -1;
    const place = spot >= 0 ? [under[spot]!, ...(street > 0 ? [under[street]!] : [])].map((l) => l.replace(/^(?:at|in|@)\s+/i, "")).join(", ") : undefined;
    const rest = under.filter((_, n) => n !== spot && n !== street), jobs = rest.filter((l) => d.action(l) && !ASKED.test(l)), notes = rest.filter((l) => !jobs.includes(l));
    out.push(...made.map((e) => ({ ...e!, ...(place ? { place } : {}), ...(notes.length ? { heading: notes.join("\n") } : {}) })), ...jobs.map((l) => d.line(l)));
  }
  return out.length ? out : null;
}

/** "When: ... Where: ... What: ...": each line says what it is. */
function labelled(lines: readonly string[], d: BlockDeps): ParsedEntity[] | "talk" | null {
  const rows = lines.map((l) => { const m = LABEL.exec(l); return { l, k: m?.[1]?.toLowerCase(), v: m?.[2]?.trim() ?? l }; });
  const whens = rows.filter((r) => r.k && WHENS.test(r.k)).map((r) => r.v);
  if (!whens.length || rows.filter((r) => r.k).length < 2) return null;
  const loose = rows.filter((r) => !r.k), named = rows.find((r) => r.k && NAMED.test(r.k))?.v ?? loose[0]?.l, where = rows.find((r) => r.k && WHERE.test(r.k))?.v;
  const e = named && !when(named) ? happens(named, whens, d) : null;
  if (!e) return "talk";
  const more = rows.filter((r) => r.l !== named && r.v !== named && !(r.k && (WHENS.test(r.k) || WHERE.test(r.k)))).map((r) => r.l);
  return [{ ...e, ...(where ? { place: where } : {}), ...(more.length ? { heading: more.join("\n") } : {}) }];
}

/** What he owes and by when, or what he paid: a bill or a receipt, by whoever sent it. */
function owes(lines: readonly string[], d: BlockDeps, raw: string): ParsedEntity[] | "talk" | null {
  const due = lines.map((l) => DUE.exec(l)?.[1]).find((v) => v && day(v, d.today)), on = due ? day(due, d.today)!.iso : undefined;
  const owed = lines.filter((l) => OWED.test(l) || (DUE.test(l) && sum(l))).map(sum).find((n) => n), paid = lines.filter((l) => TOTAL.test(l)).map(sum).find((n) => n);
  const name = lines.find((l) => !/\b(?:is|are|was|were|has|have|your)\b/i.test(l) && !OWED.test(l) && !DUE.test(l) && !TOTAL.test(l) && !sum(l) && !when(l) && !URL.test(l) && !EMAIL.test(l) && !PHONE.test(l) && /[a-z]/i.test(l))?.replace(/\s*[:\u2013-\u2015-]\s*$/, "");
  const amount = owed ?? paid;
  if (!amount || lines.length < 3) return null;
  if (!name || name.split(/\s+/).length > 8) return "talk";
  const title = asTitle(name), base = { title, confident: true, raw, inferred: [] as string[] };
  if (on && (owed || due)) return [{ kind: "task", ...base, bill: { amount }, date: on }];
  // Owed, and no day it is due by: whoever can read it says what it is.
  if (!paid || lines.some((l) => /\b(?:due|owed|payable|invoice|estimate|quote)\b/i.test(l))) return "talk";
  const at = lines.map((l) => (when(l) ? day(l, d.today)?.iso : undefined)).find((x) => x && x <= d.today);
  return [{ kind: "task", ...base, expense: { amountCents: Math.round(paid * 100), merchant: title }, date: at ?? d.today, inferred: at ? [] : ["date"] }];
}

/** A name, and only his number, his address and where he is under it. */
function card(lines: readonly string[]): ParsedEntity[] | null {
  const name = lines[0]!.replace(/[:,]$/, "");
  if (!A_NAME.test(name) || lines.length > 6) return null;
  const facts = lines.slice(1).map((l) => { const e = EMAIL.exec(l)?.[1], p = e ? undefined : PHONE.exec(l)?.[1]; return e ? { field: "email" as const, value: e } : p ? { field: "phone" as const, value: p.trim() } : STREET.test(l) ? { field: "note" as const, value: l } : null; });
  if (!facts.length || facts.some((f) => !f) || !facts.some((f) => f!.field !== "note")) return null;
  return facts.map((f) => ({ kind: "person", title: name, person: { name, ...f! }, confident: true, raw: `${name} ${f!.value}`, inferred: [] }));
}

function flight(lines: readonly string[], d: BlockDeps): ParsedEntity[] | null {
  const off = lines.map((l) => CAME.exec(l)?.[1]).find(Boolean), on = lines.map((l) => WENT.exec(l)?.[1]).find(Boolean), name = lines.find((l) => !CAME.test(l) && !WENT.test(l));
  if (!off || !name || clock(name, d.today)) return null;
  const all = lines.map((l) => day(l, d.today)).find(Boolean), start = clock(off, d.today), end = on ? clock(on, d.today) : null;
  const e = start && all ? happens(name, [all.text, start.text], d) : null;
  if (!e) return null;
  const last = end && end.hhmm > e.start! ? end.hhmm : undefined, { end: _, ...rest } = e; void _;
  return [{ ...rest, ...(last ? { end: last } : {}), heading: lines.filter((l) => l !== name).join("\n") }];
}

/** A message somebody wrote to him, on one line: it opens on a hello or closes on thanks and a name. It was "Event: Dave, Can We Move Tuesday's Practice" (2 January 2027). */
const SIGNED = /(?:^|[.!?\n,]\s*)(?:[Mm]any\s+)?(?:[Tt]hanks|[Tt]hank\s+you|[Tt]hx|[Bb]est|[Rr]egards|[Cc]heers|[Ss]incerely|[Tt]alk\s+soon|[Ss]ee\s+you(?:\s+(?:then|soon))?)[,!.\s-]+\p{Lu}[\p{L}'\u2019-]+(?:\s+\p{Lu}[\p{L}'\u2019.-]*)?[.!\s]*$/u, GREETS = /^(?:hi|hey|hello|dear|good\s+(?:morning|afternoon|evening)|greetings|yo)\s+(?:\p{Lu}[\p{L}'\u2019-]+|coach|all|everyone|everybody|team|guys|folks|there|parents|families)\b(?:\s+\p{Lu}[\p{L}'\u2019-]+)?\s*[,!.\u2013-\u2015-]\s*\S/iu;
export const wroteToHim = (text: string): boolean => { const t = text.trim(); return t.length > 24 && (GREETS.test(t) || SIGNED.test(t)); };

/** What several lines are, where they are about one thing. "talk": they are no list, and nobody without the AI can say what is in them. Null: nothing here knows them. */
export function readBlock(text: string, d: BlockDeps): ParsedEntity[] | "talk" | null {
  const lines = text.split(/[\r\n\v\f\u0085\u2028\u2029]+/).map((l) => l.trim().replace(MARK, "").trim().replace(PIN, "Location: ").replace(PICTURE, "").trim()).filter(Boolean);
  if (lines.length < 2 || lines.length > 40) return null;
  const said = lines.map((l) => SAYS.exec(l)?.[1]).filter((x): x is string => !!x && !NO_SPEAKER.test(x));
  if (said.length > 1 && said.length * 2 >= lines.length && !lines.every((l) => d.action(l))) return "talk";
  if (HELLO.test(lines[0]!)) return "talk";
  if (KEPT.test(lines[0]!) && !lines.slice(1).some((l) => d.action(l))) return [{ kind: "note", title: asTitle(lines[0]!), body: text.trim(), confident: true, raw: text.trim(), inferred: [] }];
  // A line that says it is where, or who with, says so of what the other lines are.
  const told = lines.filter((l) => { const k = LABEL.exec(l)?.[1]; return !!k && !WHENS.test(k) && !NAMED.test(k); }), where = told.map((l) => LABEL.exec(l)!).find((m) => WHERE.test(m[1]!))?.[2]!.trim(), bare = lines.filter((l) => !told.includes(l)), more = told.filter((l) => !WHERE.test(LABEL.exec(l)![1]!));
  const happen = (): ParsedEntity[] | null => { const all = events(bare, d), own = all?.filter((e) => e.kind === "event"); return !all || (told.length > 0 && own!.length !== 1) ? null : all.map((e) => (e.kind === "event" ? { ...e, ...(where ? { place: where } : {}), ...(more.length ? { heading: [e.heading, ...more].filter(Boolean).join("\n") } : {}) } : e)); };
  const found = owes(lines, d, text.trim()) ?? labelled(lines, d) ?? card(lines) ?? flight(lines, d) ?? happen();
  return found ? (found === "talk" ? found : found.map((e) => (e.kind === "event" ? { ...e, raw: text.trim() } : e))) : null;
}
