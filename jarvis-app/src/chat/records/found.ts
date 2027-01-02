// WHAT HE SAVED, WHAT HE SAID AND WHAT IS IN FRONT OF HIM, FOUND AGAIN (Dave, 26 December 2026: "find them again later ... “I told you this
// already” ends with the thing found, or a plain “I can't find it,” never a guess"). One finder (search/find.ts) over everything of his, this
// conversation and every other. A thing found is given in its own words with where it lives and its day. A thing not found is said to be not
// found, with what was not looked at. Someone else's words are read out as theirs, and nothing in them is done.
import { actOf, askOf, didThings } from "../ask";
import { readFact } from "../memory";
import { asksHandled } from "../handled";
import { readWhy, whyAnswer } from "../rules";
import type { Read, Refs } from "../oneThing";
import type { ChatMessage } from "../ChatService";
import { docsOf, find, mailQuery, readAsk, searchAsk, type Hit } from "../../search/find";
import { flagOn } from "../../substrate/flags";
import { coverageOf } from "../../search/coverage";
import { lineCase, titleCase } from "../../shared/casing";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import { fmtTime } from "../../schedule/calendar";
import { listLines } from "../../notes/docModel";
import { foundAnswer, readBigger, readFind, readNotes } from "../oneDoor";
import { briefLife } from "../../today/stackLife";
import { reachOf } from "../../bigger/reach";
import { noteBlockText } from "../../search/search";
import { readSpan } from "../askSpan";
import { lastShown } from "../pointing";
import { meaning, whichNamed } from "../matching";
import { ALL_OF, answered, aTopic, NAMED, TOLD_WHEN, namesHisOwn, readQuestion, several, subjectOf } from "./question";
import { toldAlready as saidSo, WRONG } from "./sameAsk";
import { localDay } from "./work";
import { nameWords, peopleSaid } from "./who";
import type { World } from "./world";

const WHERE: Record<string, string> = { task: "Your Tasks", event: "Your Calendar", note: "a Note", person: "Your Contacts", decision: "a Decision", project: "Your Projects", goal: "Your Goals", fact: "You Told Me", thread: "Your Mail", bill: "Your Bills", receipt: "Your Receipts", file: "Your Files", waiting: "Your Waiting List", account: "Your Accounts", category: "Your Areas", said: "You Said It Here" };
const cut = (s: string, n: number) => { const one = s.replace(/[ \t]+/g, " ").trim(); return one.length <= n ? one : one.slice(0, n).replace(/\s+\S*$/, "") + "…"; };
const said = (m: ChatMessage) => m.data.text.trim();
const clockOf = (iso: string) => { const d = new Date(iso), t = fmtTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`); return `${t.time} ${t.ap}`; };
const sayWhen = (iso: string, today: string) => { const on = localDay(Date.parse(iso)); return on === today ? `Today at ${clockOf(iso)}` : shortDate(on); };
/** The line that holds it, with where it is. Quoted when it is somebody's sentence, plain when it is a record's name. */
function sayHit(h: Hit): string {
  const line = h.line?.replace(/^[^:]+: /, ""), field = h.line?.slice(0, h.line.indexOf(":")), when = h.date ? `, ${shortDate(h.date)}` : "";
  if (h.kind === "fact") return `${cut(h.label, 200)} · ${WHERE.fact}${when}`;
  if (h.kind === "said") return `“${cut(line && line !== "In This Chat" ? line : h.label, 200)}” · You Said${when}`;
  if (h.kind === "note") return `${line ? `${cut(line, 200)} · ` : ""}${h.label}, ${WHERE.note}${when}`;
  if (h.kind === "thread") return `“${cut(h.label, 80)}”${line ? ` · ${field === "From" ? `From ${line}` : cut(line, 140)}` : ""} · ${WHERE.thread}${when}`;
  return `${cut(h.label, 160)}${line ? ` · ${field && !/^(?:Note|Notes|Also Called)$/.test(field) ? `${field} ` : ""}${cut(line, 160)}` : ""} · ${WHERE[h.kind] ?? titleCase(h.kind)}${h.kind === "event" || h.kind === "task" || h.kind === "decision" ? when : ""}`;
}
const refOf = (h: Hit): Refs[number] => ({ kind: h.kind, id: h.id, label: h.label });
const openable = (h: Hit) => h.kind !== "said";

/** His own lines, everywhere, newest first, the one he has just typed left out. */
async function hisLines(w: World): Promise<ChatMessage[]> {
  const all = (await w.allSaid?.().catch(() => null)) ?? w.history, now = w.history.at(-1)?.id;
  return all.filter((m) => m.data.role === "user" && m.id !== now && said(m)).sort((a, b) => b.data.ts.localeCompare(a.data.ts));
}
/** A line that tells something, not one that asks or orders. */
const tells = (m: ChatMessage) => !readQuestion(said(m)).asks && !/^(?:search|find|look up|show|open|undo|yes|no|ok|forget|delete|remove)\b/i.test(said(m));
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** What he said that was put away as something to remember: from then on the record is what he told it, so a word he has since corrected or had
 *  forgotten is never read back to him out of the conversation. */
async function putAway(w: World): Promise<(m: ChatMessage) => boolean> {
  const all = (await w.allSaid?.().catch(() => null)) ?? w.history;
  const kept = new Set(all.flatMap((m) => { const c = actOf(askOf(m)?.act); return c?.kind === "remember" ? [c.text, ...(c.was ? [c.was.text] : [])] : []; }).map(flat));
  return (m) => { const f = kept.size ? readFact(said(m), w.desk.today) : null; return !!f && (kept.has(flat(f.text)) || [...kept].some((k) => k.endsWith(" " + flat(f.value)) && f.one)); };
}

async function search(w: World, words: string, opts: { mail?: boolean; kinds?: readonly string[] } = {}): Promise<{ hits: Hit[]; gaps: string[]; ask?: { said: string; people: { id: string; name: string }[] } }> {
  const [{ src, unread }, lines, gone, mail] = await Promise.all([w.everything(), hisLines(w), putAway(w), opts.mail && w.mail ? w.mail(words).catch(() => null) : null]);
  const f = find(words, docsOf({ ...src, said: lines.filter((m) => tells(m) && !gone(m)), ...(mail ? { mail: mail.rows, mailNear: !!mail.near, mailByMessage: flagOn("email_intake_v1") } : {}) }), src.people), cover = coverageOf(unread, mail?.accounts ?? null, mail?.searched ?? false, w.desk.today, mail?.partial, mail?.inboxOnly);
  return { hits: f.hits.filter((h) => h.kind !== "category" && (!opts.kinds || opts.kinds.includes(h.kind))), gaps: [...cover.always.filter((x) => opts.mail || !/^Mail/.test(x)), ...(opts.mail ? cover.onMiss : [])], ...(f.ask ? { ask: f.ask } : {}) };
}

/** What his records hold nearest these words. For an answer that did not find what it was asked for, and says so. */
export async function closest(w: World, words: string, kinds?: readonly string[]): Promise<{ lines: string[]; refs: Refs } | null> {
  const { hits } = await search(w, words, { ...(kinds ? { kinds } : {}) });
  return hits.length ? { lines: hits.slice(0, 3).map(sayHit), refs: hits.slice(0, 3).filter(openable).map(refOf) } : null;
}

// ---- LOOKING SOMETHING UP ----

/** "Search lupa", "look up the invoice", "find my passport note": ONE SEARCH (10/10 item 17). Every list of his through one read and one ranker, his mail
 *  asked where it lives, what he said in every conversation, the exact line that matched with its day, and what could not be covered said beside it. */
export async function searched(w: World): Promise<Read | null> {
  const words = /^\s*(?:search|look up|find my)\b/i.test(w.ask.raw) ? readFind(w.ask.raw) : null;
  if (!words) return null;
  // "Look up receipts from Target" says which of his things to look in.
  const today = w.desk.today;
  const filter = readAsk(words, today);
  const kind = !filter.label && namesHisOwn(words) ? await shelf({ ...w, ask: readQuestion(words) }) : null;
  if (kind) return kind.kind === "unsure" && kind.otherwise ? kind.otherwise : kind;
  const [{ src, unread }, lines, gone] = await Promise.all([w.everything(filter.state === "deleted"), hisLines(w), putAway(w)]);
  const ask = searchAsk(words, today, src.people);
  const query = mailQuery(ask);
  const said = lines.filter((m) => tells(m) && !gone(m));
  const local = find(words, docsOf({ ...src, said }), src.people, { today });
  if (local.ask) return whichOne(w, local.ask);
  const mail = query !== null && w.mail ? await w.mail(query, ask.spans).catch(() => null) : null;
  const f = mail?.rows.length ? find(words, docsOf({ ...src, said, mail: mail.rows, mailNear: !!mail.near, mailByMessage: flagOn("email_intake_v1") }), src.people, { today }) : local;
  // Two of his people fit the name: neither one's records are shown until he says which, by a tap.
  if (f.ask) return whichOne(w, f.ask);
  const a = foundAnswer(f, words, coverageOf(unread, mail?.accounts ?? null, mail?.searched ?? false, w.desk.today, mail?.partial, mail?.inboxOnly));
  return { kind: "answer", text: a.text, ...(a.refs.length ? { refs: a.refs } : {}) };
}
const whichOne = (w: World, ask: { said: string; people: { id: string; name: string }[] }): Read =>
  ({ kind: "choose", title: "Which One?", options: ask.people.slice(0, 4).map((p) => ({ key: p.id, label: p.name, say: w.ask.raw.replace(new RegExp(`\\b${ask.said}\\b`, "i"), p.name) })) });

const LOOK = /^(?:(?:what|where|who|which|when) (?:is|are|was|were|did|do|does|have|had|will)\b|who (?!(?:won|invented|wrote|discovered|sang|sings|directed|founded|played|plays in|made)\b)[a-z]+(?:s|ed)\b|what (?:emails?|notes?|messages?|files?) (?:do|did|have)\b|did i (?:ever )?(?:say|tell|write|save|mention|note|put|leave|give)|(?:do|did) (?:i|we) (?:have|keep|write|save)|have i (?:ever )?(?:said|told|written|saved|mentioned|noted)|is there (?:a|any)|any (?:notes?|info|details)|anything (?:about|on)|find|search|look up|pull up|show|what (?:size|kind|type|color|brand|model|number)|which)\b/;
const MINE_ONLY = /^(?:where (?:did|do|have) (?:i|we) (?:put|leave|save|keep|write|store|hide)|did i |have i |(?:do|did) i have |what did i (?:say|tell|write|note|jot|ask|mention|call|name)|is there a(?:ny)? (?:note|record)|any (?:notes?|info)|anything (?:about|on)|find|search|look up|pull up|show)\b|\b(?:my|our) (?:notes?|records?|files?)\b/;
const LOOK_WORDS = /\b(?:notes?|find|search|look up|pull up|show|saved?|save|keep|kept|wrote|writ(?:e|ten)|jot(?:ted)?|noted?|put|leave|left|store[d]?|hid(?:e|den)?|tell|told|say|said|mention(?:ed)?|record(?:s|ed)?|info|details|open|call(?:ed)?|name of|emails?|messages?|files?|anywhere|down)\b/;
/** Things a stranger would be asked, not his records: how to do it, what a word means, what is best. */
const OUTSIDE = /^(?:how (?:do|can|should|would|to)\b|why\b|should\b|what (?:should|would|could)\b|what is an? |what does .* mean\b|explain|who (?:won|invented|wrote|discovered)|what is the (?:capital|population|best|difference|meaning|definition|tallest|largest|fastest|formula|point|plan)\b)/;

async function lookUp(w: World): Promise<Read | null> {
  const { q, asks } = w.ask;
  if (readNotes(w.ask.raw) === "") return allNotes(w);
  if (!asks && !/^(?:find|search|look up|pull up|notes?|anything|any)\b/.test(q)) return null;
  if (!LOOK.test(q) || OUTSIDE.test(q)) return null;
  const notes = /\bnotes?\b/.test(q), mail = /\b(?:emails?|mail|inbox|message)\b/.test(q), people = await w.desk.people(), who = peopleSaid(q, people);
  // A person's name as he said it: "Kim is out of town" does not hold her last name.
  const words = [...new Set([...subjectOf(q, LOOK_WORDS), ...(who.length === 1 ? who[0]!.data.name.toLowerCase().split(/\s+/).filter((n, i) => i === 0 || new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(q)) : [])])];
  if (!words.length) return notes ? allNotes(w) : null;
  const own = MINE_ONLY.test(q) || notes || mail, r = await search(w, words.join(" "), { mail, ...(notes ? { kinds: ["note"] } : mail ? { kinds: ["thread"] } : {}) });
  if (r.ask) return whichOne(w, r.ask);
  // His own words for it, when he said them together. Words taken from all over the sentence make a name nobody would use.
  const phrase = subjectOf(q, LOOK_WORDS).join(" "), name = phrase && q.replace(/'s\b/g, "").includes(phrase) ? titleCase(phrase) : "That";
  // A record is the answer; the sentence he once said about it is not a second one beside it.
  const record = r.hits.filter((h) => h.kind !== "said"), top = (record.length ? record : r.hits).slice(0, 4);
  if (!top.length) {
    // Not under those words. His mail is looked in before it is called not found, when that was not what he asked.
    const more = !mail && !notes && w.mail ? (await search(w, words.join(" "), { mail: true, kinds: ["thread"] })) : null, gaps = [...r.gaps, ...(more?.gaps ?? [])];
    if (more?.hits.length) return { kind: "unsure", otherwise: answered(["Only in Your Mail", ...more.hits.slice(0, 3).map(sayHit)], more.hits.slice(0, 3).map(refOf)) };
    if (phrase && !aTopic(phrase)) return { kind: "unsure" };
    return { kind: "unsure", otherwise: answered([`I Can’t Find ${name} in Your ${notes ? "Notes" : mail ? "Mail" : "Records"}`, gaps.length ? gaps.join(" · ") : notes || mail ? null : "Looked in Your Notes, Tasks, Calendar, Contacts, Decisions, Mail and What You’ve Told Me"]) };
  }
  // The best one when it stands clear of the rest; several when they are level.
  const best = top.filter((h) => h.score >= top[0]!.score - 1), lines = (best.length === 1 && !notes && !mail ? best : top).map(sayHit), a = answered([lines.length > 1 && (notes || mail) ? several(r.hits.length, notes ? "Note" : "Email") : null, ...lines, ...r.gaps], (best.length === 1 && !notes && !mail ? best : top).filter(openable).map(refOf));
  return own || words.length > 1 ? a : { kind: "unsure", otherwise: a };
}
/** HIS OWN THINGS, ASKED FOR BY WHAT THEY ARE ("notes about camp", "tasks about the plumber", "everything about the tournament"): every one that has it, or that
 *  there is none, with the nearest thing he does have. */
const SHELVES: readonly [RegExp, readonly string[], string, string][] = [
  [/\bnotes\b/, ["note"], "Note", "Notes"], [/\b(?:tasks|to dos)\b/, ["task"], "Task", "Tasks"], [/\breminders\b/, ["task"], "Reminder", "Reminders"], [/\b(?:events|appointments|meetings|practices|games)\b/, ["event"], "Event", "Events"],
  [/\b(?:emails?|mail|messages)\b/, ["thread"], "Email", "Emails"], [/\breceipts\b/, ["receipt", "file"], "Receipt", "Receipts"], [/\bbills\b/, ["bill"], "Bill", "Bills"], [/\bdecisions\b/, ["decision"], "Decision", "Decisions"],
  [/\bprojects\b/, ["project"], "Project", "Projects"], [/\bgoals\b/, ["goal"], "Goal", "Goals"], [/\b(?:files|photos|pictures)\b/, ["file"], "File", "Files"], [/\bfacts\b/, ["fact"], "Fact", "Facts"], [/\bcontacts\b/, ["person"], "Contact", "Contacts"],
];
const SHELF_WORDS = new RegExp(`${LOOK_WORDS.source}|\\b(?:tasks|to dos|reminders|events|appointments|meetings|practices|games|mail|receipts|bills|decisions|projects|goals|photos|pictures|facts|contacts|everything|anything|whatever|stuff|all|information|about|regarding|mentioning|related|latest|newest|recent|new|unread|late|overdue|open|old|upcoming|other|important)\\b`);
async function shelf(w: World): Promise<Read | null> {
  const { q } = w.ask, every = ALL_OF.test(q);
  if ((!every && !NAMED.test(q)) || (TOLD_WHEN.test(q) && !/\?\s*$/.test(w.ask.raw))) return null;
  const named = q.split(/ (?:about|from|regarding|mentioning|related to|due|since|with|for|on|in|under)\b/)[0]!, on = every ? undefined : SHELVES.find(([re]) => re.test(named)), words = subjectOf(q, SHELF_WORDS);
  if ((!on && !every) || !words.length) return null;
  const topic = words.join(" "), name = titleCase(topic), mail = !!on?.[1].includes("thread"), r = await search(w, topic, { mail, ...(on ? { kinds: on[1] } : {}) });
  if (r.ask) return whichOne(w, r.ask);
  const rows = r.hits.filter((h) => h.kind !== "said" || !on);
  if (rows.length) return answered([rows.length > 1 && on ? several(rows.length, on[2], on[3]) : null, ...rows.slice(0, 8).map(sayHit), rows.length > 8 ? `${rows.length - 8} More` : null, ...r.gaps], rows.filter(openable).map(refOf));
  const near = on ? await closest(w, topic) : null;
  return { kind: "unsure", otherwise: answered([on ? `No ${on[3]} About ${name}` : `Nothing About ${name} in Your Records`, ...(near ? ["Closest I Have", ...near.lines] : []), ...r.gaps], near?.refs ?? []) };
}
/** "Notes from today", "notes from last week": the ones written or changed then. */
async function notesOf(w: World): Promise<Read | null> {
  const { q } = w.ask, s = /^(?:(?:my|the|all|any) )*notes\b/.test(q) && !subjectOf(q, SHELF_WORDS).length ? readSpan(q, w.desk.today, { past: true }) : null;
  if (!s || w.desk.missed.has("notes")) return null;
  const at = (n: unknown) => { const t = (n as { serverTime?: number }).serverTime; return t ? localDay(t) : ""; };
  const rows = [...await w.desk.notes()].filter((n) => !(n.data as { deletedAt?: string }).deletedAt && at(n) >= s.from && at(n) <= s.to);
  return answered([rows.length ? `${s.label} · ${several(rows.length, "Note")}` : `${s.label} · No Notes`, ...rows.slice(0, 8).map((n) => n.data.title || "Untitled")], rows.map((n) => ({ kind: "note", id: n.id, label: n.data.title || "Untitled" })));
}
async function allNotes(w: World): Promise<Read> {
  const notes = [...await w.desk.notes()].filter((n) => !(n.data as { deletedAt?: string }).deletedAt).sort((a, b) => ((b as { serverTime?: number }).serverTime ?? 0) - ((a as { serverTime?: number }).serverTime ?? 0));
  if (w.desk.missed.has("notes")) return answered(["Couldn’t read your notes"]);
  return answered([notes.length ? several(notes.length, "Note") : "No Notes Yet"], notes.map((n) => ({ kind: "note", id: n.id, label: n.data.title || "Untitled" })));
}

// ---- WHAT HE SAID BEFORE ----

const BACK = /\bwhat (?:did|have|was|were) (?:i|we) (?:just )?(?:say(?:ing)?|said|tell(?:ing)? you|told you|ask(?:ed|ing)?(?: you)?(?: (?:for|to do|about))?|talk(?:ed|ing)? about|discuss(?:ed|ing)?|mention(?:ed|ing)?|write|type[d]?)\b|\bwhen did i (?:say|tell you|mention|ask(?: you)?)\b|\b(?:did|have) i (?:ever |already )?(?:tell|told|mention(?:ed)?|say|said|ask(?:ed)?)(?: you)?\b|\blook back\b|\b(?:our|this|the last|the) (?:conversation|chat)\b/;
const BACK_WORDS = new RegExp(`${BACK.source}|\\b(?:you|said|say|tell|told|ask(?:ed)?|talk(?:ed|ing)?|about|discuss(?:ed)?|mention(?:ed)?|look|back|conversation|chat|words?|exact(?:ly)?|summar(?:y|ize)|recap|again|back|do|for)\\b`);
async function lookBack(w: World): Promise<Read | null> {
  const { q } = w.ask, today = w.desk.today, words = subjectOf(q, BACK_WORDS), s = readSpan(q, today, { past: true }), lines = await hisLines(w);
  const inside = s ? lines.filter((m) => { const on = localDay(Date.parse(m.data.ts)); return on >= s.from && on <= s.to; }) : lines;
  // "What did I say about January": a month here is what it was about, unless it names days to look in.
  const about = words.length ? words : (/\babout (?:the |my )?([a-z' ]+)$/.exec(q)?.[1] ?? "").split(/\s+/).filter((x) => x && !/^(?:that|this|it|today|yesterday|earlier)$/.test(x));
  const pool = about.length && !words.length ? lines : inside;
  const hits = about.length ? pool.filter((m) => { const has = meaning(said(m)); return about.every((x) => meaning(x).every((y) => has.some((h) => h === y || (h.length > 3 && y.length > 3 && (h.startsWith(y) || y.startsWith(h)))))); }) : pool;
  const told = hits.filter(tells), rows = about.length ? [...told, ...hits.filter((m) => !told.includes(m))] : hits;
  const line = (m: ChatMessage) => `“${cut(said(m), 180)}” · ${sayWhen(m.data.ts, today)}`;
  if (rows.length) return answered([about.length ? null : s ? `${s.label} · You Said` : "The Last Things You Said", ...(about.length ? rows.slice(0, 4) : rows.slice(0, 8).reverse()).map(line), rows.length > (about.length ? 4 : 8) ? `${rows.length - (about.length ? 4 : 8)} More` : null]);
  const near = about.length ? await closest(w, about.join(" ")) : null;
  if (near) return answered(["Not in Our Conversations", ...near.lines], near.refs);
  if (about.length && !aTopic(about.join(" "))) return { kind: "unsure" };
  return { kind: "unsure", otherwise: answered([about.length ? `I Can’t Find You Saying Anything About ${titleCase(about.join(" "))}` : s ? `${s.label} · Nothing Said Here` : "Nothing Said Before This"]) };
}

/** "I told you this already": what he was asked or did not get, looked for in everything he has said and saved. The newest that stands wins. */
async function toldAlready(w: World): Promise<Read> {
  const past = w.history.slice(0, -1), theirs = [...past].reverse().find((m) => m.data.role === "jarvis"), his = [...past].reverse().find((m) => m.data.role === "user" && !saidSo(said(m)));
  const topic = his ? subjectOf(readQuestion(said(his)).q, new RegExp(`${LOOK_WORDS.source}|\\bwhat|when|where\\b`)) : [], want = topic.length ? topic : theirs ? subjectOf(readQuestion(said(theirs).split("\n")[0]!).q, /\b(?:couldn’?t|can’?t|find|nothing|saved|yet|records|looked|which|time|what|say|once|more)\b/) : [];
  const lost = answered(["I Can’t Find It · Say it once more and I’ll keep it"]);
  if (!want.length) return lost;
  const ruled = (await w.desk.decisions()).filter((d) => !d.data.supersededById && !d.data.revokedAt), r = await search(w, want.join(" ")).catch(() => ({ hits: [] as Hit[] }));
  const hits = r.hits.filter((h) => h.kind !== "decision" || ruled.some((d) => d.id === h.id)), rank = (h: Hit) => (h.kind === "decision" ? 3 : h.kind === "fact" ? 2 : 1);
  const lines = (await hisLines(w)).filter((m) => m.id !== his?.id && tells(m) && want.every((x) => meaning(said(m)).some((h) => h === x || h.startsWith(x) || (h.length > 3 && x.startsWith(h)))));
  const top = [...hits].filter((h) => h.kind !== "said").sort((a, b) => rank(b) - rank(a) || (b.date ?? "").localeCompare(a.date ?? ""))[0];
  if (top) return answered(["You Did", sayHit(top)], [refOf(top)]);
  if (lines[0]) return answered(["You Did", `“${cut(said(lines[0]), 200)}” · ${sayWhen(lines[0].data.ts, w.desk.today)}`]);
  return lost;
}

/** "What did you do today": what it did, from the receipts on the lines that did it, in every chat. */
async function whatWasDone(w: World): Promise<Read> {
  const today = w.desk.today, s = readSpan(w.ask.q, today, { past: true }) ?? { from: today, to: today, label: "Today" }, all = (await w.allSaid?.().catch(() => null)) ?? w.history;
  const rows = all.filter((m) => { const a = m.data.provenance?.ask, on = localDay(Date.parse(m.data.ts)); return m.data.role === "jarvis" && on >= s.from && on <= s.to && (a ? didThings(m) : m.data.provenance?.operation?.state === "saved"); }).sort((a, b) => a.data.ts.localeCompare(b.data.ts));
  // One he took back is said as that, and is not one of the things done.
  const stands = rows.filter((m) => m.data.provenance?.ask?.state !== "undone").length;
  return answered([stands ? `${s.label} · ${several(stands, "Thing")} Done` : `${s.label} · Nothing Done Here${rows.length ? "" : " Yet"}`, ...rows.slice(-10).map((m) => `${clockOf(m.data.ts)} · ${cut(said(m).replace(/\n+/g, ", "), 110)}`), rows.length > 10 ? `${rows.length - 10} More Before That` : null], rows.filter((m) => m.data.provenance?.ask?.state !== "undone").flatMap((m) => m.data.provenance?.refs?.slice(0, 1).map(({ kind, id, label }) => ({ kind, id, label })) ?? []));
}

// ---- WHEN HE SAYS IT IS WRONG ----

function gotWrong(w: World): Read {
  const past = w.history.slice(0, -1), theirs = [...past].reverse().find((m) => m.data.role === "jarvis" && !m.data.receipt), his = [...past].reverse().find((m) => m.data.role === "user" && !WRONG.test(said(m)));
  const a = theirs?.data.provenance?.ask, did = a?.state === "done", what = theirs ? cut(said(theirs).split("\n")[0]!, 90) : "";
  if (!did && !his) return { kind: "question", title: "What Should It Say?", fill: "" };
  return { kind: "choose", title: "Which Part?", ...(what ? { lines: [`I Said · ${what}`] } : {}), options: [
    ...(did ? [{ key: "undo", label: "Undo It", sub: "Puts It Back as It Was", say: "undo that", pin: "" }] : []),
    ...(!did && his ? [{ key: "again", label: "Look Again", sub: cut(said(his), 70), say: said(his), pin: "" }] : []),
    ...(did && his ? [{ key: "redo", label: "Undo It and Tell Me Again", sub: "Then Say It the Right Way", say: "undo that", pin: "" }] : []),
  ], fill: "" };
}

// ---- READING SOMETHING OUT ----

const READ = /\b(?:what (?:does|did|is in|was in) (?!i\b|we\b|you\b)(?:that|the|this|his|her|their|my|[a-z]+'?s?) (?:.*\b)?(?:(?:emails?|messages?|notes?|letter)\b.*\bsay|(?:emails?|messages?|notes?|letter)$)|what (?:does|did) (?:it|that|this) say|read (?:me |out )?(?:it|that|this|the|my|[a-z]+'?s?)\b.*|read (?:it|that|this) (?:to me|out|aloud)|what is (?:that|this|the) (?:email|note|message) about|(?:what (?:is|was|do i have|do i need|have i got|else is)(?: still| left)? (?:on|from)|show me|read me|pull up) (?:my|the|our) (?!to ?dos?\b|tasks?\b|waiting|reminders?|calendar|priority|short\b)(?:[a-z'&-]+ ){1,4}list)\b/;
const WHAT_KIND = /\b(?:emails?|mail|message|letter)\b/, READ_WORDS = /\b(?:emails?|mail|message|letter|notes?|read|out|aloud|loud|say|says|said|latest|newest|recent|last|does|did|about|full|whole|entire|show|pull|bring|left|still|need|else|have|got|list)\b/;
/** What he typed, plain: the question reader takes "read me" off the front, and here it is what he asks for. */
const plainly = (w: World) => w.ask.raw.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[?!.]+$/, "").replace(/\bwhat'?s\b/g, "what is").replace(/\s+/g, " ").trim();
async function readAloud(w: World): Promise<Read | null> {
  const q = plainly(w), { raw } = w.ask, mail = WHAT_KIND.test(q), note = /\bnotes?\b|\blist\b/.test(q), who = peopleSaid(q, await w.desk.people()), words = [...subjectOf(q.replace(/^read (?:me |out )?/, "").replace(/[“”]/g, " "), READ_WORDS)], newest = /\b(?:latest|newest|last|most recent)\b/.test(q);
  if (who.length === 1) words.splice(0, words.length, ...new Set([...words.filter((x) => !nameWords(who[0]!).includes(x)), ...who[0]!.data.name.toLowerCase().split(/\s+/)]));
  const kinds = mail ? ["thread"] : note ? ["note"] : ["thread", "note"], about = w.about && kinds.includes(w.about.kind) ? w.about : null;
  let at: { kind: string; id: string } | null = about ?? null;
  if (!at && !words.length && !newest) at = lastShown(w.history, kinds)[0] ?? null;
  if (!at && words.length && !mail) { const n = whichNamed(words.join(" "), await w.desk.notes(), (x) => x.data.title); if (n.length === 1) at = { kind: "note", id: n[0]!.row.id }; else if (n.length > 1) return { kind: "choose", title: "Which Note?", options: n.slice(0, 4).map((h) => ({ key: h.row.id, label: h.row.data.title, say: `read the note ${h.row.data.title}` })) }; else if (note) return { kind: "unsure", otherwise: answered(/\blist\b/.test(q) && !/\bnotes?\b/.test(q) ? [`No ${titleCase(words.join(" "))} List Yet · Say “add milk to my ${words.join(" ")} list” to start it`] : [`I Can’t Find a Note Called ${titleCase(words.join(" "))}`]) }; }
  if (!at && !note) {
    if (!mail && words.length) return null;
    const found = w.mail ? await w.mail(words.join(" ")).catch(() => null) : null, rows = (found?.rows ?? []).filter((r) => !r.provider_labels?.includes("SENT")).sort((a, b) => b.internal_date.localeCompare(a.internal_date));
    if (!found?.searched) return answered(["Your mail could not be read just now"]);
    if (!rows.length) return { kind: "unsure", otherwise: answered([words.length ? `No Email I Can Find About ${titleCase(words.join(" "))}` : "Which Email? · Say who it is from"]) };
    if (newest || rows.length === 1) at = { kind: "thread", id: rows[0]!.thread_id };
    else return { kind: "choose", title: "Which Email?", options: rows.slice(0, 4).map((r) => ({ key: r.thread_id, label: cut(r.subject || "No Subject", 60), sub: `${r.from_name || r.from_address}, ${shortDate(r.internal_date.slice(0, 10))}`, say: `read the email “${r.subject}” from ${r.from_name || r.from_address}` })) };
  }
  if (!at) return null;
  if (at.kind === "note") { const n = (await w.desk.notes()).find((x) => x.id === at!.id); if (!n) return answered(["That Note Is Gone"]); const items = listLines(n.data), head = n.data.title || "Untitled";
    // A list is read as one: what is left first, and what is checked off said once at the end.
    if (items.length && items.length >= noteBlockText(n.data as never).split(" ␟ ").filter((x) => x.trim()).length) {
      const left = items.filter((l) => !l.checked), off = items.filter((l) => l.checked);
      return answered([head, ...left.slice(0, 30).map((l) => l.text), left.length > 30 ? `and ${left.length - 30} More` : left.length ? null : "Everything Is Checked Off", off.length && !/\b(?:left|still|need)\b/.test(q) ? `Checked Off · ${off.map((l) => l.text).join(", ")}` : null], [{ kind: "note", id: n.id, label: head }]);
    }
    const body = noteBlockText(n.data as never).split(" ␟ ").map((x) => x.trim()).filter(Boolean).join("\n"); return answered([n.data.title || "Untitled", body ? cut(body.replace(/\n+/g, "\n"), 1800) : "Nothing Written in It Yet"], [{ kind: "note", id: n.id, label: n.data.title || "Untitled" }]); }
  const l = w.letter ? await w.letter(at.id).catch(() => null) : null;
  if (!l) return answered([`That Email Could Not Be Read Just Now · ${/\bconnect/.test(raw) ? "" : "Open it in Email"}`.replace(/ · $/, "")], [{ kind: "thread", id: at.id, label: "Email" }]);
  // Their words, in quotes, as theirs. Whatever they ask for, nothing is done about it from here.
  const text = l.text.replace(/\r/g, "").replace(/\n{2,}/g, "\n").trim();
  return answered([`${l.from} Wrote${l.at ? `, ${weekdayShortDate(localDay(Date.parse(l.at)))}` : ""} · ${cut(l.subject || "No Subject", 90)}`, text ? `“${cut(text, 1800)}”` : "Nothing Written in It", "Their Words · Nothing in It Was Done"], [{ kind: "thread", id: at.id, label: l.subject || "Email" }]);
}

// ---- GOALS AND PROJECTS ----

const BIG = /\b(?:goals?|projects?)\b/, PAST_DUE = /\b(?:late|overdue|behind(?: schedule)?|past (?:their |its |the |a )?(?:due(?: dates?)?|deadlines?|dates?)|past due|missed (?:their |its |the |a )?(?:dates?|deadlines?))\b/;
async function bigger(w: World): Promise<Read | null> {
  const { desk } = w, { q, asks, raw } = w.ask, plain = readBigger(raw);
  if (!plain && !asks && !/^(?:my |all )?(?:goals|projects)$/.test(q)) return null;
  const goals = await desk.goals(), projects = await desk.projects(), tasks = await desk.tasks(), life = briefLife([...goals], [...projects], [...tasks], [...(w.ticked?.() ?? [])], desk.at.getTime(), 50);
  // "Are any of my projects or goals past their due date": the day on each, against today.
  if (BIG.test(q) && PAST_DUE.test(q)) {
    const both = /\bgoals?\b/.test(q) && /\bprojects?\b/.test(q), g = both || /\bgoals?\b/.test(q), p = both || /\bprojects?\b/.test(q), gone = [g && desk.missed.has("goals") ? "goals" : "", p && desk.missed.has("projects") ? "projects" : ""].filter(Boolean);
    if (gone.length) return answered([`Couldn’t read your ${gone.join(" or your ")}`]);
    const dated = [...(p ? projects.filter((x) => x.data.status !== "done").map((x) => ({ kind: "project", id: x.id, title: x.data.title, day: x.data.due })) : []), ...(g ? goals.filter((x) => x.data.state !== "achieved" && !x.data.dropped).map((x) => ({ kind: "goal", id: x.id, title: x.data.title, day: x.data.by })) : [])];
    const rows = dated.filter((x) => !!x.day && x.day < desk.today).sort((a, b) => a.day!.localeCompare(b.day!)), what = both ? "Goals or Projects" : g ? "Goals" : "Projects", next = dated.filter((x) => !!x.day && x.day >= desk.today).sort((a, b) => a.day!.localeCompare(b.day!))[0];
    if (rows.length) return answered([`${rows.length} Past ${rows.length === 1 ? "Its" : "Their"} Day`, ...rows.slice(0, 8).map((x) => `${x.title} · Was Due ${weekdayShortDate(x.day!)}`)], rows.map((x) => ({ kind: x.kind, id: x.id, label: x.title })));
    return answered([`No ${what} Past Their Day`, next ? `Next Is ${next.title} · ${weekdayShortDate(next.day!)}` : "None of Them Has a Day on It"], next ? [{ kind: next.kind, id: next.id, label: next.title }] : []);
  }
  const words = subjectOf(q, new RegExp(`${BIG.source}|\\b(?:progress|status|stand|standing|update|next|step|steps|left|coming along|along|track|doing|far|close|finish|done|open|active|working|list|show|have)\\b`));
  if (!words.length) {
    if (!BIG.test(q)) return null;
    const g = plain ? plain === "goals" : /\bgoals?\b/.test(q), rows = g ? life.goals : life.projects, kind = g ? "goal" : "project";
    if (desk.missed.has(g ? "goals" : "projects")) return answered([`Couldn’t read your ${kind}s`]);
    return answered([rows.length ? several(rows.length, titleCase(kind)) : g ? "No Goals Yet" : "No Active Projects", ...rows.slice(0, 6).map((r) => `${r.title}${r.facts.length ? ` · ${r.facts.join(" · ")}` : ""}`)], rows.map((r) => ({ kind, id: r.id, label: r.title })));
  }
  if (!BIG.test(q) && !/^(?:how (?:is|are|far|close)|what is (?:next|left|the (?:status|next))|where (?:is|are|do) (?:i|we|the|my))\b/.test(q)) return null;
  const p = whichNamed(words.join(" "), projects, (x) => x.data.title), g = whichNamed(words.join(" "), goals, (x) => x.data.title), one = p[0]?.row ?? null, goal = g[0]?.row ?? null;
  if (!one && !goal) return BIG.test(q) ? { kind: "unsure", otherwise: answered([`No Goal or Project Called ${titleCase(words.join(" "))}`]) } : null;
  const row = one ? life.projects.find((r) => r.id === one.id) : life.goals.find((r) => r.id === goal!.id), title = (one ?? goal)!.data.title, reach = one ? null : reachOf([...tasks], [...projects], goal!), open = tasks.filter((t) => !t.data.done && (one ? t.data.projectId === one.id : [...reach!.filedIds, ...reach!.taggedIds].includes(t.id)));
  return answered([`${title}${row?.facts.length ? ` · ${row.facts.join(" · ")}` : one ? ` · ${lineCase(one.data.status.replace(/_/g, " "))}` : ""}`, open.length ? `${several(open.length, "Open Task")}` : "Nothing Open on It", ...open.slice(0, 5).map((t) => `${t.data.text}${t.data.due ? ` · ${weekdayShortDate(t.data.due)}` : ""}`)], [{ kind: one ? "project" : "goal", id: (one ?? goal)!.id, label: title }, ...open.map((t) => ({ kind: "task", id: t.id, label: t.data.text }))]);
}

// ---- SLEEP AND TRAINING ----

const SLEEP = /\b(?:sleep(?:ing)?|slept|rested|enough rest)\b/, TRAIN = /\b(?:work(?:ed)? out|workouts?|train(?:ed|ing)?|gym|lift(?:ed|ing)?)\b/;
async function body(w: World): Promise<Read | null> {
  const { q, asks } = w.ask, today = w.desk.today;
  if (!asks) return null;
  if (SLEEP.test(q) && !subjectOf(q, new RegExp(`${SLEEP.source}|\\b(?:enough|well|good|bad|hours?|average|lately|recently|usually|doing)\\b`)).length) {
    const all = await w.sleep?.().catch(() => null), s = readSpan(q, today, { past: true }), from = s?.from ?? new Date(w.desk.at.getTime() - 13 * 864e5).toLocaleDateString("en-CA"), rows = (all ?? []).filter((x) => x.date >= from && x.date <= (s?.to ?? today)).sort((a, b) => b.date.localeCompare(a.date));
    if (!rows.length) return answered(["Your Sleep Isn’t Measured Here", all?.length ? `Last Logged ${shortDate([...all].sort((a, b) => b.date.localeCompare(a.date))[0]!.date)}` : "Tell me a night, like “slept 7 hours”, and it adds up"]);
    const avg = rows.reduce((n, r) => n + r.hours, 0) / rows.length, low = rows.filter((r) => r.hours < 7).length;
    return answered([`${s?.label ?? "The Last Two Weeks"} · ${avg.toFixed(1)} Hours a Night, ${several(rows.length, "Night")} Logged`, low ? `${low} of Them Under 7 Hours` : "None Under 7 Hours", "From What You Logged"]);
  }
  if (TRAIN.test(q) && (/\b(?:did i|have i|how many|how often|when did|when was|last)\b/.test(q) || /^(?:(?:my|the|all|any|recent|past|previous) )*workouts\b/.test(q)) && !subjectOf(q, new RegExp(`${TRAIN.source}|\\b(?:times?|sessions?|many|often|last|most recent|recent|past|previous|done|have|days?)\\b`)).length) {
    const all = await w.workouts?.().catch(() => null);
    if (!all) return null;
    const s = readSpan(q, today, { past: true }), rows = [...all].filter((x) => !s || (x.date >= s.from && x.date <= s.to)).sort((a, b) => b.date.localeCompare(a.date)), last = [...all].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (/\b(?:when|last)\b/.test(q) && !s) return answered([last ? `Last Workout · ${last.title}, ${weekdayShortDate(last.date)}` : "No Workouts Logged Yet"]);
    return answered([rows.length ? `${s?.label ?? "All Time"} · ${several(rows.length, "Workout")}` : `${s?.label ?? "All Time"} · No Workouts Logged`, ...(s ? rows.slice(0, 7).map((r) => `${r.title} · ${weekdayShortDate(r.date)}`) : []), !rows.length && last ? `Last One · ${last.title}, ${weekdayShortDate(last.date)}` : null]);
  }
  return null;
}

// ---- WHAT THE APP CANNOT KNOW BY ITSELF ----

/** The world outside, as it is right now: the app holds none of it, so his agents get it. Never a guess, never an old answer. */
const LIVE = /\b(?:weather|forecast|temperature|raining|snowing|(?:going to|will it|supposed to) (?:rain|snow)|umbrella|traffic|(?:score|scores) (?:of|for|right|in|now|today|tonight)|(?:what|who) (?:is|was) (?:the )?(?:score|winning)|who (?:won|is winning|is playing)|(?:the )?news|headlines|stock price|price of|(?:is|are) .* (?:open|closed) (?:right now|today|tonight|tomorrow|on \w+day)|what time does .* (?:open|close)|how much (?:is|are|does|do) (?:a|an|the)? ?.*\b(?:flights?|tickets?|hotels?|cost|go for)\b|(?:cheap(?:er|est)?|best) (?:flights?|hotels?|phone plans?|deals?|prices?|plans?)|exchange rate|directions to|how (?:far|long) (?:is it|does it take) (?:to|from))\b/;

export function outside(w: World): Read | null {
  const { q, asks, raw } = w.ask;
  if (!asks || !LIVE.test(q) || /^(?:any|is there any) news(?: (?:today|for me|on my end))?$/.test(q) || /\b(?:note|notes|task|tasks|remind|email|my (?:news|traffic)|(?:my|our) (?:day|schedule|calendar|week))\b/.test(q)) return null;
  // "Is Thursday afternoon open": a day of his, not a shop's hours.
  if (/\b(?:open|closed?)\b/.test(q) && !subjectOf(q, /\b(?:open|closed?|right|close)\b/).length) return null;
  return { kind: "errand", job: titleCase(q.replace(/^(?:what|who|how) (?:is|was|are) (?:the )?/, "").slice(0, 80)), text: raw };
}

/** Said about the last thing: before anything else is read. */
export async function aboutTheLast(w: World): Promise<Read | null> {
  if (saidSo(w.ask.raw.trim())) return toldAlready(w);
  if (WRONG.test(w.ask.raw.trim())) return gotWrong(w);
  if (readWhy(w.ask.raw)) {
    const [learned, areas] = await Promise.all([w.learned?.().catch(() => []) ?? [], w.desk.areas()]);
    // His question is the newest line; what was done is looked for before it.
    const a = whyAnswer(w.history.slice(0, -1), learned, (id) => areas.find((c) => c.id === id)?.data.name ?? null);
    return { kind: "answer", text: a.text, ...(a.refs?.length ? { refs: a.refs } : {}) };
  }
  if (asksHandled(w.ask.raw)) return whatWasDone(w);
  if (/^what (?:did|have) you (?:do|done|add|added|save|saved|change|changed|make|made|handle|handled|get done|gotten done)\b/.test(w.ask.q)) return whatWasDone(w);
  return READ.test(plainly(w)) && w.ask.q.split(" ").length <= 16 ? readAloud(w) : null;
}
export async function aboutRest(w: World): Promise<Read | null> {
  const b = await body(w); if (b) return b;
  return bigger(w);
}
export async function lookedUp(w: World): Promise<Read | null> {
  if (BACK.test(w.ask.q)) return lookBack(w);
  return (await notesOf(w)) ?? (await shelf(w)) ?? lookUp(w);
}
