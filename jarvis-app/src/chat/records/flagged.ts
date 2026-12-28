// WHAT HIS ASSISTANTS PUT IN FRONT OF HIM, ASKED IN HIS OWN CONVERSATION (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it
// automatically checks the schedule, reminders, and idle or due items, and surfaces what matters ... in the same conversation, under the same rules as the rest
// of your build (receipts, Undo, no dead ends)"). "What did my agents flag", "why did Dot flag the van", "what do they need from me", "did anybody look at my
// schedule", "can Dot see my calendar", "what needs me". Until 27 December 2026 each of these went to the model, which is not told any of it, was searched for
// among his tasks, or was saved as one.
//
// WHERE EACH THING STANDS IS WORKED OUT FROM HIS OWN RECORDS, NOW, by the same rule Needs You and the card go by (intake/standing.ts), so one he has done since is
// not read out. What an assistant wrote is said in quotes, as theirs. A private area is not spoken of. What could not be read is said to be unread, never empty.
//
// He coaches: "the team" is his players, so it is his agents only where he says my, or where what they did is flag something.
import type { Read, Refs } from "../oneThing";
import type { ChatMessage } from "../ChatService";
import type { TaskItem } from "../../tasks/TasksService";
import { isGone, kindOfKey, raisedHead, raisedLine, recordOfKey, type DayGrant, type RaisedFinding } from "../../intake/ownerSide";
import { standingOf, type OpenWork, type Standing } from "../../intake/standing";
import { inPrivateArea } from "../../categories/privateAreas";
import { todaysTasks } from "../../today/todayData";
import { waitingCard } from "../../hub/jobWords";
import type { WorkQuestion, WorkRequest } from "../../hub/hubClient";
import { daysBetween, isAllDay, todayISO } from "../../schedule/calendar";
import { needsSays } from "../../deliver/words";
import type { NeedsNow } from "../../deliver/queue";
import { clock12 } from "../../shared/clock";
import { titleCase } from "../../shared/casing";
import { deletionOf as dropped } from "../tools/changes";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import { clock, dayWord } from "../ideas";
import { speaker, TEAM_WORDS, type Member } from "../team";
import { answered, subjectOf } from "./question";
import type { World } from "./world";

/** The server's word on all of it, read once for one line. */
export interface FlagsNow { raised: readonly RaisedFinding[]; grants: readonly DayGrant[]; work: OpenWork | null }
/** One of them, and when it last had his day in front of it. `at` null: not since it could. */
export interface Looked { name: string; connection: string; at: string | null }
/** An open job of theirs, in words. `ok`: it is his approval it waits for. */
export interface TheirJob { title: string; who: string; state: string; why?: string; ok?: true }
/** What of theirs waits on him, the jobs whose next step is his among it, and the jobs that are in their hands. */
export interface TheirAsks { questions: readonly WorkQuestion[]; requests: readonly WorkRequest[]; trouble: readonly { title: string; why?: string }[]; yours: readonly TheirJob[]; inHand: readonly TheirJob[] }
export type { NeedsNow };

const NEEDS_DOOR: Refs[number] = { kind: "door", id: "needs", label: "Open Needs You" }, HUB: Refs[number] = { kind: "door", id: "aihub", label: "Open Assistants" }, ROOM: Refs[number] = { kind: "room", id: "room", label: "Open The Room" };
const UNREAD = "Couldn\u2019t read what your assistants flagged \u00b7 Nothing is worked out from it", NONE = TEAM_WORDS.none;
const and = (l: readonly string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---- WHO HE MEANS ----

const ALL_OF = /\b(?:(?:any|all|each|one|some|both|either|none|every one|another)(?: one)?(?: of)? )?(?:my |the |your |our |these |those )?(?:other )?(?:ai (?:agents?|assistants?|team|helpers?|bots?)|agent (?:team|family)|agents?|assistants?|ais|bots?)\b(?:'s?)?/g;
interface Said { /** The question with the names out of it: @one, @all, @team, @any, @who. */ t: string; /** The one he named, or the first of them. */ who?: Member; /** Everyone he named. */ named: readonly Member[] }
/** Cheap: is it about any of this at all, before anything is read. */
const TOUCHES = /\b(?:agents?|assistants?|ais|bots?|ai (?:team|helpers?)|team|flag(?:ged|ging|s)?|approv\w+|sign off|need(?:s|ing)?|requir(?:es|ing)|waiting (?:on|for) me|i should|any ?thing|catch me up|fill me in|news|updates?|any(?:one|body)|some(?:one|body)|who|look(?:s|ed|ing)?|check(?:s|ed|ing)?|see|sees|knows?|access|watching|notic\w+|jobs?|doing|work(?:ing)? on|up to|busy with|open)\b|^(?:what|whatever|did|do|does|has|have|is|are|was|were|any ?thing|show|list)\b.*\b(?:f[io]und|finds?|spot\w*|caught|catch\w*|surfac\w+|rais\w+|br[io]\w+ up|point\w* out|pick\w* up|turn\w* up|c[oa]me? up|warn\w*)\b/;
function saidOf(q: string, members: readonly Member[]): Said {
  const of: Member[] = [];
  let t = q;
  // The longest name first, so "P1" inside another name is not taken for it.
  for (const { m, n } of members.flatMap((x) => [x.name, ...(x.also ?? [])].map((name) => ({ m: x, n: name }))).sort((a, b) => b.n.length - a.n.length)) {
    const re = new RegExp(`\\b${esc(n.toLowerCase())}(?:'s)?(?![\\w'])`, "g");
    if (re.test(t)) { if (!of.includes(m)) of.push(m); t = t.replace(re, "@one"); }
  }
  t = t.replace(ALL_OF, "@all").replace(/\b(?:my|your) team\b/g, "@team").replace(/\b(?:the|our) team\b/g, "@players").replace(/\b(?:any|some|every)(?:one|body)(?: else)?\b/g, "@any").replace(/^who(?: all| else)?\b(?! (?:do|did|should|can|could|will|would|am|have|was|is) i\b)/, "@who");
  // "Dot and Claude" are two of them, asked about together.
  t = t.replace(/\s+/g, " ").trim().replace(/@one(?:(?:,? (?:and|or|&) |, )@one)+/g, "@one");
  const place = (m: Member) => Math.min(...[m.name, ...(m.also ?? [])].map((n) => q.indexOf(n.toLowerCase())).filter((i) => i >= 0)), inOrder = [...of].sort((a, b) => place(a) - place(b));
  return { t, ...(inOrder[0] ? { who: inOrder[0] } : {}), named: inOrder };
}

// ---- WHAT HE ASKS ----

const HIS = "(?:(?:(?:on|at|through|over|in|into|to|about|after|of|with) )*(?:my |the |our )?(?:(?:whole|entire|full|own|upcoming|day|daily) )?(?:schedule|calendar|day|days|agenda|reminders?|tasks?|to dos|(?:to dos|to do|task) lists?|lists?|records?|week|events?|appointments?|stuff|things))";
const HIS_ALL = `${HIS}(?:(?:,? (?:and|or) |, )${HIS})*`;
const WHEN = "(?: (?:today|tonight|yesterday|now|right now|lately|recently|yet|at all|this (?:morning|afternoon|evening|week)|every ?day|each day|daily|still|already|anymore|again|first|before|automatically|on (?:its|their) own|when (?:it|they) (?:come|comes|check|checks) in))*";
const HOW = "(?:(?:even|actually|really|ever|still|just|last|been|be|currently|at least|have|has|is|are|going to|all|also|already|automatically|always|today) )*";
const LOOK = "(?:look(?:s|ed|ing)?|check(?:s|ed|ing)?|go(?:es|ne|ing)?|went|watch(?:es|ed|ing)?|read(?:s|ing)?|review(?:s|ed|ing)?|see(?:s|n|ing)?|saw|keep(?:s|ing)? (?:an eye|track|tabs)|kept (?:an eye|track|tabs)|monitor(?:s|ed|ing)?|track(?:s|ed|ing)?|scan(?:s|ned|ning)?|pay(?:s|ing)? attention|paid attention)";
/** "Did anybody check my schedule today", "is anyone looking at my day", "when did Dot last look". */
const LOOKED = new RegExp(`^(?:(?:when|how often|how recently) )?(?:(?:which|what|how many)(?: one| ones)?(?: of)? )?(?:(?:is|are|was|were|did|do|does|has|have|had) )?@(?:one|all|team|players|any|who) ${HOW}${LOOK} ${HIS_ALL}${WHEN}$`);
/** One of them named: "has Dot checked in", "did my agents look today". */
const CAME_IN = new RegExp(`^(?:(?:when|how often|how recently) )?(?:(?:is|are|was|were|did|do|does|has|have|had) )?@(?:one|all|team) ${HOW}(?:check(?:s|ed|ing)? in|look(?:s|ed|ing)?|c[oa]me in|been (?:in|by))${WHEN}$`);
/** "What did my agents do today", "did Dot do anything", "anything new from my agents". What one of them is on right now is its own last word in the Room (team.ts). */
const DID = new RegExp(`^(?:what (?:did|do|does|has|have|had|are) @(?:one|all|team) (?:(?:all|actually|been|even|really) )*(?:do|done|doing|get done|gotten done|up to|working on|work on|accomplish(?:ed)?|finish(?:ed)?)|(?:did|has|have) @(?:one|all|team|any) (?:(?:actually|even|really) )*(?:do|done|get|got|gotten|finish|finished|work on|worked on|accomplish|accomplished|write|written|post|posted|leave|left|send|sent)(?: me)? (?:any ?thing|something|any work|any messages?)(?: done)?|(?:(?:is|are) there |do i have |have you got |do you have )?(?:any ?thing|any news|any word|any updates?|any messages?|something|news|updates?|what is|what is new|what all is) (?:new |else |more )?(?:from|with|by) @(?:one|all|team)|(?:catch|fill) me (?:up|in) on (?:what )?@(?:one|all|team)(?: (?:did|do|done|have done|has done|have been doing|are doing|is doing|have been up to|has been up to))?)${WHEN}$`);
/** What they have in hand now: "what are my agents working on", "what are Dot and Claude doing", "what jobs do my agents have open". */
const WORKING = /^(?:what (?:are|is|do|does) @(?:one|all|team) (?:(?:all|both|each|actually|still|currently|really|even) )*(?:working on|work on|doing|up to|busy with|(?:have|got|has) (?:going(?: on)?|in hand|on (?:their|its) plates?|open|to do))|(?:what|which|how many)(?: open| current)? (?:jobs?|work)(?: (?:do|does|are|is|has|have))? @(?:one|all|team) (?:(?:have|has|got|still|currently) )*(?:have|has|got|open|going|in hand|doing|working on|on)(?: (?:open|going|in hand|left|on (?:their|its) plates?))?)(?: (?:right now|now|today|at the moment|currently|these days|for me))*$/;
/** "Is there anything I should know about", "what do I need to know today". */
const KNOW = /^(?:(?:is|are) there |do you have |have you got )?(?:any ?thing|something|what)(?: else| all| important| urgent)?(?: that)? (?:do |should )?i (?:should |need to |have to |ought to |must )?(?:know|be aware of|worry about|be worried about|stay on top of|keep an eye on)(?: about|(?: (?:today|tonight|right now|now|this morning|this afternoon|this evening))*)$/;
const CAN = "(?:(?:can|could|may|is|are|do|does) )", SEE = "(?:see|sees|look at|look through|go through|read|reads|view|views|access|know|knows|open|check|watch)";
const GRANTED = "(?:(?:have|has|got|get|gets|having) (?:access|permission|a way)(?: to(?: (?:see|read|look at|view))?)?)";
/** "Can Dot see my schedule", "who can see my calendar", "do my agents have access to my reminders". */
const CAN_SEE = new RegExp(`^(?:(?:which|what|how many)(?: one| ones)?(?: of)? )?${CAN}?@(?:one|all|team|players|any|who) ${CAN}?${HOW}(?:(?:able|allowed) to )?(?:${SEE}|${GRANTED}) ${HIS_ALL}${WHEN}$`);
const WHAT_SEE = /^what (?:can|could|do|does|is|are) @(?:one|all|team) (?:(?:actually|really|able to|allowed to|even|all) )*(?:see|read|look at|have access to|know)(?: (?:about|of|in|on|from) (?:me|here|haigen|my (?:stuff|life|day|app|account|records|things|info(?:rmation)?|data)))?$/;

const FLAG = /\bflag(?:ged|ging|s)?\b(?! (?:football|day|pages?|poles?|guards?|page))/, NOT_THESE = /\b(?:red|american|green|white|yellow|checkered|corner|penalty) flags?\b/;
const FOUND = "(?:notic(?:e|es|ed|ing)|spot(?:s|ted|ting)?|catch(?:es|ing)?|caught|see(?:s|n|ing)?|saw|find(?:s|ing)?|found|surfac(?:e|es|ed|ing)|rais(?:e|es|ed|ing)|bring(?:s|ing)? up|brought up|point(?:s|ed|ing)? out|pick(?:s|ed|ing)? up(?: on)?|turn(?:s|ed|ing)? up|com(?:e|es|ing) up with|came up with|warn(?:s|ed|ing)?(?: me)?(?: about)?)";
const SAW = new RegExp(`^(?:(?:show me |list )?(?:what|whatever|everything|all|anything|something|the (?:things|stuff))(?: that)?(?: (?:is|are|was|were|did|do|does|has|have|had))? @(?:one|all|team) ${HOW}${FOUND}|(?:is|are|was|were|did|do|does|has|have|had) @(?:one|all|team|any) ${HOW}${FOUND} (?:any ?thing|something|any (?:problems?|issues?|trouble|clash(?:es)?|conflicts?)|a problem))\\b(.*)$`);
const WHERE = new RegExp(`^(?: (?:for me|to me|wrong|off|important|new|else|worth (?:it|knowing|a look)|that matters|i should know(?: about)?|i missed|with (?:me|it)|${HIS}))*${WHEN}$`);
/** What is left of a question about flags when it names nothing: any of these, and it is about all of them. */
const LOOSE = /@\w+|\bflag(?:ged|ging|s)?\b|\b(?:what|which|why|when|who|how many|show|list|read|give|go through|everything|whatever|any ?thing|something|things?|stuff|ones?|items?|flagged|reasons?|reason|for|right now|now|still|new|currently|up|got|been|being|by|that|there|open|left|waiting|clear(?:ed)?|need(?:s)?|look|schedule|calendar|agenda|reminders?|tasks?|lists?|records?|happen(?:ed|ing)?|going|important|else|haigen|app|problems?|issues?)\b/;

const APPROVE = /\b(?:approv(?:e|es|ed|al|als|ing)|sign off(?: on)?|(?:my|an?) (?:ok|okay|go ahead|yes))\b/;
const WANT = /\b(?:needs?|needing|wants?|wanting|waiting (?:on|for)|asks?|asked|asking|questions?|require[sd]?)\b/;
const THEIRS = /@\w+|\b(?:needs?|needing|wants?|wanting|waiting|asks?|asked|asking|questions?|require[sd]?|approv\w+|sign off|ok|okay|yes|go ahead|any ?thing|something|things?|stuff|open|else|answers?|answered|decisions?|decide|input|help|right now|now|still|unanswered|left|look at|got|do|requests?|changes?|give|see)\b/;

/** "What needs me", "does anything need my attention", "what is waiting on me", "what do you need from me". */
const ME = /\b(?:needs?|needing|requires?|requiring|wants?|deserves?) (?:me|my (?:attention|eyes?|input|time|help))\b(?! to\b)|\b(?:is |are )?(?:still )?waiting (?:on|for) me\b|\bdo you (?:still |really )?need (?:any ?thing |something )?from me\b|\bneeds? (?:a )?(?:look|looking at|handling|dealing with|seeing to)\b(?=.*\bme\b|$)/;
const ME_LOOSE = /\b(?:needs?|needing|requires?|requiring|wants?|deserves?|attention|eyes?|input|time|help|waiting|look(?:ing)?|handling|dealing|seeing|any ?thing|something|things?|stuff|else|first|most|right now|now|still|really|actually|urgent(?:ly)?|new|you|haigen|need|immediate(?:ly)?|today|open|who|which|how many|list|show|everything|all)\b/;

// ---- WHAT IS SAID ----

/** Why it is still in front of him, by his records as they are now. */
function whyNow(s: Standing, today: string): string {
  const t = s.task?.data;
  switch (s.cause) {
    case "clash": { const later = [...s.pair!].map((e) => e.data.start).sort()[1]!; return `Both ${dayWord(s.on!, today)} at ${clock(later)}`; }
    case "event": return `${dayWord(s.on!, today)}${isAllDay(s.event!.data) ? "" : ` at ${clock(s.event!.data.start)}`}`;
    case "next": return `Today at ${clock(s.on!)}`;
    case "missed": return `Missed at ${clock(s.on!)}`;
    case "late": { const n = daysBetween(t!.due!, today); return `${n} Day${n === 1 ? "" : "s"} Late`; }
    case "due": return "Due Today";
    case "spent": return `Was for ${weekdayShortDate(s.on!)}`;
    case "no_date": return "No Day Set";
    case "no_time": return "No Time Set";
    case "paused": return "Turned Off";
    case "old": return `Since ${shortDate(s.waiting!.data.startedAt.slice(0, 10))}`;
  }
}
export interface StillUp { f: RaisedFinding; name: string; why?: string; /** The day it is about, for the order it is read out in. */ on: string; ref?: Refs[number] }
/** Everything still in front of him, as Needs You counts it, each by its own name. Null: a list it rests on could not be read. */
export async function stillFlagged(w: Pick<World, "desk" | "asked">, now: FlagsNow): Promise<StillUp[] | null> {
  const { desk } = w, rows = now.raised.filter((f) => !isGone(f)), kinds = new Set(rows.map((f) => kindOfKey(f.key))), any = (...k: string[]) => k.some((x) => kinds.has(x));
  if (!rows.length) return [];
  await desk.areas();
  const tasks = any("task", "reminder") ? await desk.tasks() : null, events = any("event", "clash") ? await desk.events() : null, waiting = any("waiting") && desk.has.waiting ? await desk.waiting() : null;
  if (["areas", "tasks", "calendar", "waiting"].some((l) => desk.missed.has(l))) return null;
  const theirs = any("question", "request") ? await w.asked?.() ?? null : null, lists = { tasks, events, waiting, work: now.work, today: desk.today, now: desk.now, at: desk.at.getTime() };
  const all = rows.flatMap((f): StillUp[] => {
    const is = standingOf(f, lists), id = recordOfKey(f.key), kind = kindOfKey(f.key);
    if (is === "over") return [];
    if (typeof is !== "string") {
      const [task, event, wait] = [is.task, is.event ?? (is.pair && [...is.pair].sort((a, b) => a.data.start.localeCompare(b.data.start))[1]), is.waiting];
      const name = task ? task.data.text : is.pair ? and(is.pair.map((e) => e.data.title)) : event ? event.data.title : wait!.data.title;
      return [{ f, name: titleCase(name), why: whyNow(is, desk.today), on: is.cause === "spent" ? is.on! : is.cause === "late" ? task!.data.due! : desk.today, ref: task ? { kind: "task", id: task.id, label: task.data.text, ...(task.data.reminder ? { as: "reminder" as const } : {}), ...(task.data.category ? { area: task.data.category } : {}) } : event ? { kind: "event", id: event.id, label: event.data.title } : { kind: "waiting", id: wait!.id, label: wait!.data.title } }];
    }
    // Not known to be over. One of his in a private area is not spoken of; one of theirs is said by its own words.
    const own = id ? (tasks?.find((t) => t.id === id) as TaskItem | undefined)?.data ?? events?.find((e) => e.id === id)?.data ?? undefined : undefined;
    if (own && inPrivateArea(own)) return [];
    const key = f.key.slice(kind.length + 1), said = kind === "question" ? theirs?.questions.find((x) => x.id === key)?.question : kind === "request" ? theirs?.requests.filter((x) => x.id === key).map((r) => waitingCard(r).lines.filter(Boolean).join(" ")).at(0) : own ? ("text" in own ? String(own.text) : String((own as { title?: string }).title ?? "")) : waiting?.find((x) => x.id === id)?.data.title;
    const line = raisedLine({ ...f, reason: said ? f.reason : null }, () => said || undefined);
    return [{ f, name: said ? titleCase(said) : line.title, on: desk.today }];
  });
  // The first one put to him first. Several put to him in one go were written in one moment, and stand the longest gone first.
  return all.sort((a, b) => a.f.at.slice(0, 19).localeCompare(b.f.at.slice(0, 19)) || a.on.localeCompare(b.on) || a.name.localeCompare(b.name));
}
const quoted = (f: RaisedFinding): string => { const r = (f.reason ?? "").replace(/\s+/g, " ").trim().replace(/^["\u201c]+|["\u201d]+$/g, ""); return r ? `\u201c${r}\u201d` : ""; };
const MOST = 10;
const refOf = (x: StillUp) => ({ key: x.f.key, rev: x.f.rev });
/** One of them as a line of the list: its own name, why it is still in front of him, and what was said about it. One that is no record of his opens where it is answered. */
const rowOf = (x: StillUp, several: boolean): Refs[number] => { const said = quoted(x.f), sub = said ? (several ? `${x.f.by}: ${said}` : said) : several ? x.f.by : ""; return { ...(x.ref ?? { ...HUB }), label: x.name, ...(x.why ? { when: x.why } : {}), ...(sub ? { sub } : {}) }; };
/** What the answer showed goes with it, so "clear them" is about these, each as it stood when he read it. */
const listOf = (head: string, of: readonly StillUp[], several: boolean): Read => ({ kind: "answer", text: `${head}\nSay \u201cclear ${of.length === 1 ? "it" : "them"}\u201d to take ${of.length === 1 ? "it" : "them"} off your list`, refs: [NEEDS_DOOR, ...of.map((x) => rowOf(x, several))], flags: of.map(refOf) });
/** When one of them wrote it, as he would say it. */
const at = (iso: string, today: string): string => { const day = todayISO(new Date(iso)), was = daysBetween(day, today); return `${was === 0 ? "Today" : was === 1 ? "Yesterday" : weekdayShortDate(day)} at ${clock12(iso)}`; };

/** The name its findings and its switch are kept under: two of them can share one connection. */
const keptAs = (m: Member, now: FlagsNow): string => now.grants.find((g) => g.connection === m.connection)?.name ?? m.name;
const called = (s: Said): string => and(s.named.map((m) => m.name)), many = (s: Said) => s.named.length > 1, low = (x: string) => x.toLowerCase();

async function flagged(w: World, now: FlagsNow, s: Said, about: readonly string[]): Promise<Read | null> {
  const { desk } = w, still = await stillFlagged(w, now), { q } = w.ask;
  if (!still) return answered([UNREAD], [NEEDS_DOOR]);
  const from = s.who && !many(s) ? keptAs(s.who, now) : null, of = named(still, now, s, about);
  if (about.length) {
    // "Why did Dot flag the van": that one, whoever it was, and what they said about it.
    if (!of.length) return /^(?:why|who|when)\b/.test(q) || s.who ? answered([`Nothing Flagged Has \u201c${about.join(" ")}\u201d in It`, still.length ? `${raisedHead(still.length)} \u00b7 Say \u201cwhat did they flag\u201d` : null], still.length ? [NEEDS_DOOR] : []) : null;
    return { ...answered(of.slice(0, MOST).flatMap((x) => [`${x.f.by} Flagged ${x.name} \u00b7 ${at(x.f.at, desk.today)}`, [quoted(x.f) || "No Reason Was Given", x.why].filter(Boolean).join(" \u00b7 ")]), [NEEDS_DOOR, ...of.flatMap((x) => (x.ref ? [x.ref] : []))]), flags: of.map(refOf) };
  }
  const sees = now.grants.filter((g) => g.day === "free").map((g) => g.name), several = new Set(of.map((x) => x.f.by)).size > 1;
  if (!of.length) {
    if (!now.grants.length) return answered([NONE], [HUB]);
    const others = still.length ? `${raisedHead(still.length)} \u00b7 Say \u201cwhat did they flag\u201d` : null;
    return answered([s.who ? `Nothing From ${called(s)} Is Flagged Right Now` : "Nothing Is Flagged Right Now", s.who ? others : null, others && s.who ? null : sees.length ? `${and(sees)} ${sees.length === 1 ? "Goes" : "Go"} Through Your Day Each Time ${sees.length === 1 ? "It Comes" : "They Come"} In` : "None of Your Assistants Can See Your Day \u00b7 Its Page in Assistants Turns That On"], others && s.who ? [NEEDS_DOOR] : [HUB]);
  }
  const head = s.who && from && from !== s.who.name ? `${s.who.name} Works Through ${from} \u00b7 ${from} Flagged ${of.length} Thing${of.length === 1 ? "" : "s"}` : !several ? `${of[0]!.f.by} Flagged ${of.length} Thing${of.length === 1 ? "" : "s"}` : many(s) ? `${called(s)} Flagged ${of.length} Things` : raisedHead(of.length);
  return listOf(head, of, several);
}

const started = (words: string) => { const t = words.replace(/\s+/g, " ").trim(); return t.length > 160 ? `${t.slice(0, 157).trimEnd()}\u2026` : t; };
const some = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
const jobRow = (j: TheirJob, by: boolean): Refs[number] => { const sub = [by ? j.who : "", j.why ?? ""].filter(Boolean).join(": "); return { ...HUB, label: started(j.title), when: j.state, ...(sub ? { sub: started(sub) } : {}) }; };
/** What of theirs waits on his word: their questions, what waits for his OK, what went wrong, and what they flagged. Each line opens where it is answered. */
async function wanted(w: World, now: FlagsNow | null, s: Said, only: boolean): Promise<Read> {
  const { desk } = w, open = await w.asked?.(), names = new Set(s.named.flatMap((m) => [m.name, now ? keptAs(m, now) : m.name]).map(low)), of = (by: string) => !names.size || names.has(low(by));
  if (open === undefined && !now) return answered([NONE], [HUB]);
  if (!open) return answered(["Couldn\u2019t read what your assistants are waiting on \u00b7 Nothing is worked out from it"], [HUB]);
  // Asked what wants his OK, a question is not one: it is said beside them, and what to say to see it.
  // A job says whose the next step is and not who opened it, so one of them asked about by name is told of apart.
  const theirs = open.questions.filter((x) => of(x.asked_by)), questions = only ? [] : theirs, jobs = s.who ? [] : open.yours.filter((j) => !only || j.ok), more = [only && theirs.length ? some(theirs.length, "question") : "", open.yours.length - jobs.length ? some(open.yours.length - jobs.length, "job") : ""].filter(Boolean);
  const too = more.length ? `Say \u201cwhat do my agents need from me\u201d to see ${and(more)} too` : null, requests = open.requests.filter((r) => r.status === "pending" && of(r.agent)), trouble = s.who || only ? [] : open.trouble;
  const flags = only || !now ? [] : await stillFlagged(w, now), mine = (flags ?? []).filter((x) => of(x.f.by) && !["question", "request", "flag"].includes(kindOfKey(x.f.key)));
  const n = questions.length + requests.length + jobs.length + trouble.length + mine.length, who = s.who ? called(s) : "Your Assistants", one = !!s.who && !many(s);
  if (!n) return answered([only ? "Nothing Is Waiting for Your OK" : `${who} ${one ? "Needs" : "Need"} Nothing From You Right Now`, flags === null ? UNREAD : null, too], [HUB]);
  const rows: Refs = [
    ...questions.map((x) => ({ ...HUB, label: started(x.question), when: x.deadline ? `${x.overdue ? "Answer Was Due" : "Answer by"} ${shortDate(todayISO(new Date(x.deadline)))}` : "Question", ...(one ? {} : { sub: x.asked_by }) })),
    ...requests.map((r) => ({ ...HUB, label: started(waitingCard(r).lines.filter(Boolean).join(" ")), when: "Wants Your OK", ...(one ? {} : { sub: r.agent }) })),
    ...jobs.map((j) => jobRow(j, false)),
    ...trouble.map((x) => ({ ...HUB, label: x.title, ...(x.why ? { sub: x.why } : {}) })),
    ...mine.map((x) => rowOf(x, !one))];
  return { kind: "answer", text: `${only ? `${n} Thing${n === 1 ? " Is" : "s Are"} Waiting for Your OK` : `${who} ${one ? "Needs" : "Need"} You for ${n} Thing${n === 1 ? "" : "s"}`}${flags === null ? `\n${UNREAD}` : ""}${too ? `\n${too}` : ""}`, refs: [n > mine.length ? HUB : NEEDS_DOOR, ...rows], ...(mine.length ? { flags: mine.map(refOf) } : {}) };
}

/** What they did: when each came in, what it flagged, and what it wrote in the Room, by the server's own record of all three. */
async function whatTheyDid(w: World, now: FlagsNow, s: Said): Promise<Read> {
  const { desk } = w, { q } = w.ask, [came, room, members] = await Promise.all([w.looked?.(), w.room?.(), w.agents?.()]);
  if (!now.grants.length) return answered([NONE], [HUB]);
  if (!came || room === null) return answered(["Couldn\u2019t read what your assistants did \u00b7 I won\u2019t guess"], [HUB]);
  const back = /\byesterday\b/.test(q) ? 1 : /\b(?:this|last|past) week\b|\blately\b|\brecently\b/.test(q) ? 7 : /\b(?:today|tonight|this (?:morning|afternoon|evening))\b/.test(q) ? 0 : 1, since = (iso: string | null) => !!iso && daysBetween(todayISO(new Date(iso)), desk.today) <= back;
  const still = await stillFlagged(w, now), all = members ?? [], who = came.filter((x) => !s.named.length || s.named.some((m) => low(m.name) === low(x.name) || (m.connection === x.connection && !came.some((y) => low(y.name) === low(m.name)))));
  const lines = who.map((x) => {
    const posts = (room ?? []).filter((m) => m.from_kind === "agent" && since(m.at) && low(speaker(m, all)) === low(x.name)), kept = low(now.grants.find((g) => g.connection === x.connection)?.name ?? x.name), n = (still ?? []).filter((f) => low(f.f.by) === kept && since(f.f.at)).length, last = posts.at(-1);
    return { name: x.name, last, n, posts: posts.length, line: [x.name, since(x.at) ? `Came In ${at(x.at!, desk.today)}` : "", n ? `Flagged ${n} Thing${n === 1 ? "" : "s"}` : "", posts.length ? `${posts.length} Message${posts.length === 1 ? "" : "s"} in the Room` : ""].filter(Boolean).join(" \u00b7 ") };
  }).filter((x) => x.line !== x.name);
  const span = back === 0 ? "Today" : back === 7 ? "This Week" : "Since Yesterday", last = [...who].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))[0];
  if (!lines.length) return answered([`Nothing From ${s.who ? called(s) : "Your Assistants"} ${span}`, last?.at ? `${last.name} Last Came In ${at(last.at, desk.today)}` : "None of Them Has Come In Yet"], [HUB]);
  // One of them, or only one that wrote: its last words, quoted as its own.
  const spoke = lines.filter((x) => x.last), one = spoke.length === 1 ? spoke[0]! : null;
  return answered([...lines.map((x) => x.line), one ? `${lines.length > 1 ? `${one.name}: ` : ""}\u201c${started(one.last!.body.replace(/["\u201c\u201d]/g, "'"))}\u201d` : null, lines.some((x) => x.n) ? "Say \u201cwhat did they flag\u201d to see those" : null], [spoke.length ? ROOM : lines.some((x) => x.n) ? NEEDS_DOOR : HUB]);
}

/** What they have in hand, by the same list as the Assistants page, and beside it what of theirs is waiting on him. */
async function working(w: World, now: FlagsNow, s: Said): Promise<Read> {
  const open = await w.asked?.(), names = new Set(s.named.flatMap((m) => [m.name, keptAs(m, now)]).map(low)), mine = (open?.inHand ?? []).filter((j) => !names.size || names.has(low(j.who))), n = mine.length, one = !!s.who && !many(s);
  if (!n) { const did = await whatTheyDid(w, now, s); return now.grants.length && did.kind === "answer" ? { ...did, text: `${open ? "No Job Is in Hand Right Now" : "Couldn\u2019t read their open jobs \u00b7 I won\u2019t guess"}\n${did.text}` } : did; }
  const his = open!.questions.length + open!.requests.length + open!.yours.length;
  return { kind: "answer", text: `${s.who ? called(s) : "Your Assistants"} ${one ? "Has" : "Have"} ${n} Job${n === 1 ? "" : "s"} in Hand${his && !s.who ? `\nSay \u201cwhat do my agents need from me\u201d to see what waits on you` : ""}`, refs: [HUB, ...mine.map((j) => jobRow(j, !one))] };
}
/** For one of them asked about by name, over its own last words (ChatFlow): what it has in hand, and whether something of its waits on him. */
export function handLines(open: TheirAsks | null, who: Pick<Member, "name">): string[] {
  const is = (x: string) => low(x) === low(who.name), jobs = (open?.inHand ?? []).filter((j) => is(j.who)), n = open ? open.questions.filter((q) => is(q.asked_by)).length + open.requests.filter((r) => r.status === "pending" && is(r.agent)).length : 0;
  return [...jobs.slice(0, 3).map((j) => [`Working on ${j.title}`, j.state, j.why].filter(Boolean).join(" \u00b7 ")), ...(jobs.length > 3 ? [`And ${some(jobs.length - 3, "more job")} in hand`] : []), ...(n ? [`Say \u201cwhat does ${who.name} need from me\u201d to see ${some(n, "thing")} waiting on you`] : [])];
}

/** Which of them has had his day in front of it, and when. */
async function whoLooked(w: World, now: FlagsNow, s: Said): Promise<Read> {
  const { desk } = w, all = await w.looked?.(), { q } = w.ask;
  if (!now.grants.length) return answered([NONE], [HUB]);
  if (!all) return answered(["Couldn\u2019t read when your assistants last came in \u00b7 I won\u2019t guess"], [HUB]);
  const off = now.grants.filter((g) => g.day !== "free"), sees = all.filter((x) => !off.some((g) => g.connection === x.connection));
  const mine = s.who ? sees.filter((x) => s.named.some((m) => low(m.name) === low(x.name))) : sees, of = s.who && !mine.length ? sees.filter((x) => s.named.some((m) => m.connection === x.connection)) : mine;
  const cannot = (names: readonly string[]) => `${and(names)} Cannot See Your Day \u00b7 ${names.length === 1 ? "Its Page" : "Each One\u2019s Page"} in Assistants Turns That On`;
  if (s.who && s.named.every((m) => off.some((g) => g.connection === m.connection))) return answered([/^(?:did|has|have|is|are|do|does)\b/.test(q) ? "No" : null, cannot(s.named.map((m) => m.name))], [HUB]);
  const by = [...of].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")), last = by[0]?.at ? by[0]! : null, day = /\byesterday\b/.test(q) ? 1 : 0, then = by.filter((x) => x.at && daysBetween(todayISO(new Date(x.at)), desk.today) <= day);
  const flags = await stillFlagged(w, now), count = (x: Looked) => { const n = (flags ?? []).filter((f) => f.f.by.toLowerCase() === (now.grants.find((g) => g.connection === x.connection)?.name ?? x.name).toLowerCase()).length; return n ? `Flagged ${n} Thing${n === 1 ? "" : "s"}` : ""; };
  const head = !sees.length ? null : /^(?:when|how)\b/.test(q) ? null : then.length ? `Yes \u00b7 ${and(then.map((x) => x.name))} Had Your Day in Front of ${then.length === 1 ? "It" : "Them"} ${day ? "Since Yesterday" : "Today"}` : last ? `Not Today \u00b7 The Last One Was ${last.name}, ${at(last.at!, desk.today)}` : "Not Yet \u00b7 None of Them Has Come In";
  return answered([head, ...by.slice(0, MOST).map((x) => [x.name, x.at ? at(x.at, desk.today) : "Has Not Come In Yet", count(x)].filter(Boolean).join(" \u00b7 ")), !s.who && off.length ? cannot(off.map((g) => g.name)) : null, last ? "Each One Gets Your Schedule, Reminders and What Is Due the Moment It Comes In" : null], [HUB]);
}

/** Who may see his day: his switch, per assistant, as the server holds it. */
function whoSees(now: FlagsNow, s: Said): Read {
  if (!now.grants.length) return answered([NONE], [HUB]);
  const on = now.grants.filter((g) => g.day === "free").map((g) => g.name), off = now.grants.filter((g) => g.day !== "free").map((g) => g.name), WHAT = "Your schedule, your reminders, your open tasks and who you are waiting on", LEFT = "Left out \u00b7 Money, health, goals, notes and anything in a private area", TAP = "They can flag things to you \u00b7 Nothing of yours changes without your tap";
  const turn = (names: readonly string[]) => `${names.length === 1 ? "Its Page" : "Each One\u2019s Page"} in Assistants Turns That On`;
  if (many(s)) {
    const can = s.named.filter((m) => now.grants.some((g) => g.connection === m.connection && g.day === "free")).map((m) => m.name), not = s.named.map((m) => m.name).filter((n) => !can.includes(n));
    return answered([can.length ? `${not.length ? "" : "Yes \u00b7 "}${and(can)} Can See Your Day` : null, not.length ? `${and(not)} Cannot See Your Day \u00b7 ${turn(not)}` : null, ...(can.length ? [WHAT, LEFT, TAP] : [])], [HUB]);
  }
  if (s.who) {
    const g = now.grants.find((x) => x.connection === s.who!.connection) ?? now.grants.find((x) => low(x.name) === low(s.who!.name));
    if (!g) return answered([`${s.who.name} is not one of your agents now`], [HUB]);
    return answered(g.day === "free" ? [`Yes \u00b7 ${s.who.name} Can See Your Day`, WHAT, LEFT, TAP] : [`No \u00b7 ${s.who.name} Cannot See Your Day \u00b7 ${turn([g.name])}`], [HUB]);
  }
  return answered([on.length ? `${and(on)} Can See Your Day` : "None of Your Assistants Can See Your Day", off.length ? `${on.length ? `${and(off)} Cannot \u00b7 ` : ""}${turn(off)}` : null, ...(on.length ? [WHAT, LEFT, TAP] : [])], [HUB]);
}

const RECORD = /^(task|event|waiting|bill|project|goal|note):([\w-]+)$/;
/** What needs him: Needs You's own lines, in its own order. Before that list has read, what is due and late, which is said to be all it is. */
async function needsHim(w: World): Promise<Read> {
  const { desk } = w, now = w.needs?.() ?? null, head = (n: number) => needsSays(n).replace(/\.$/, "");
  if (now) {
    if (!now.count) return answered([now.unread ? "Nothing Needs You That I Can See \u00b7 Your assistants could not be read" : "Nothing Needs You Right Now"], [NEEDS_DOOR]);
    return { kind: "answer", text: head(now.count), refs: [NEEDS_DOOR, ...now.lines.map((l): Refs[number] => { const m = RECORD.exec(l.about ?? ""), when = l.why?.find((x) => / Late$/.test(x)), more = (l.why ?? []).filter((x) => x !== when); return { ...(m ? { kind: m[1]!, id: m[2]! } : { kind: "door", id: "needs" }), label: titleCase(l.title), ...(when ? { when } : {}), ...(more.length ? { sub: more.join(" \u00b7 ") } : {}) }; })] };
  }
  const tasks = await desk.tasks();
  if (desk.missed.has("tasks")) return answered(["Couldn\u2019t read your tasks \u00b7 Nothing is worked out from them"], [NEEDS_DOOR]);
  const late = (t: TaskItem) => (t.data.due && t.data.due < desk.today ? daysBetween(t.data.due, desk.today) : 0), rows = todaysTasks([...tasks], desk.today).filter((t) => !t.data.done && !t.data.bill).sort((a, b) => late(b) - late(a));
  return { kind: "answer", text: rows.length ? `${rows.length} Late or Due Today` : "Nothing Is Late or Due Today", refs: [NEEDS_DOOR, ...rows.map((t) => ({ kind: "task", id: t.id, label: t.data.text, when: late(t) ? `${late(t)} Day${late(t) === 1 ? "" : "s"} Late` : "Due Today", ...(t.data.category ? { area: t.data.category } : {}) }))] };
}

/** Everything asked about them and what they flag. Null: it is not about any of it. */
export async function aboutFlagged(w: World): Promise<Read | null> {
  const { q } = w.ask;
  if (!TOUCHES.test(q) || q.length > 160) return null;
  const members = (await w.agents?.()) ?? [], s = saidOf(q, members), { t } = s, listed = /^(?:show|list|read|give|go through|open|catch|fill)(?: me)? |^(?:any|something|news|updates?)\b/.test(q);
  // "Can Dot see my schedule", with no mark on it: a name is not one of the words that make a question by themselves.
  const asks = w.ask.asks || /^(?:can|could|may|does|do|did|has|have|is|are|was|were) @/.test(t);
  if (!asks && !listed && !FLAG.test(t)) return null;
  const flags = async () => (w.flags ? await w.flags() : { raised: [], grants: [], work: null });
  // "Flagged" is said of the things, whoever did it. A question is about them, and so is "show me what they flagged".
  if (FLAG.test(t) && !NOT_THESE.test(t) && (asks || listed) && !/^(?:can|could|should|may|will|would|do|does) (?:i|you|we|@\w+) (?:\w+ )?flag\b(?! any ?thing\b)/.test(t) && !/\b(?:how|where) (?:do|can|should) i\b/.test(t)) {
    const about = subjectOf(t.replace(/@\w+/g, " "), LOOSE);
    const now = await flags();
    return now ? flagged(w, now, s, about) : answered([UNREAD], [NEEDS_DOOR]);
  }
  if (!asks && !listed) return null;
  if ((CAN_SEE.test(t) && /\b(?:can|could|may|able|allowed|access|permission|sees?|knows?)\b/.test(t) && !/^(?:did|has|have|had|was|were|when|how often)\b/.test(t)) || WHAT_SEE.test(t)) { const now = await flags(); return now ? whoSees(now, s) : answered(["Couldn\u2019t read who can see your day \u00b7 I won\u2019t guess"], [HUB]); }
  if (LOOKED.test(t) || CAME_IN.test(t)) { const now = await flags(); return now ? whoLooked(w, now, s) : answered(["Couldn\u2019t read when your assistants last came in \u00b7 I won\u2019t guess"], [HUB]); }
  if (WORKING.test(t)) { const now = await flags(); return now ? working(w, now, s) : answered(["Couldn\u2019t read what your assistants are doing \u00b7 I won\u2019t guess"], [HUB]); }
  if (DID.test(t)) { const now = await flags(); return now ? whatTheyDid(w, now, s) : answered(["Couldn\u2019t read what your assistants did \u00b7 I won\u2019t guess"], [HUB]); }
  const saw = SAW.exec(t);
  if (saw && WHERE.test(saw[1]!)) {
    const now = await flags();
    if (!now) return answered([UNREAD], [NEEDS_DOOR]);
    // "What did Dot find" may be about its own work, which the Room holds. It is about his day when he says so, or when something of Dot's is flagged.
    return s.who && !saw[1]!.trim() && !(await stillFlagged(w, now))?.some((x) => s.named.some((m) => low(x.f.by) === low(keptAs(m, now)))) ? null : flagged(w, now, s, []);
  }
  // "What does the team need from me": nothing in his records says what his players need, so it is his agents, by name.
  const theirs = /@(?:one|all|team|players)\b/.test(t);
  if (APPROVE.test(t) && !subjectOf(t.replace(/@\w+/g, " "), THEIRS).length && !/\bwhat (?:did|have) i (?:already )?approv/.test(t)) return wanted(w, await flags(), s, true);
  if (theirs && WANT.test(t) && /\b(?:me|i|my)\b|\bquestions?\b/.test(t) && !/\b(?:did|do|have|should|can|could|will|would) i (?:ask|tell|want|need|give|send)\b|\bam i waiting\b/.test(t) && !subjectOf(t.replace(/@\w+/g, " "), THEIRS).length) return wanted(w, await flags(), s, false);
  if (!theirs && !/@(?:who|any)\b/.test(t) && (KNOW.test(t) || (ME.test(t) && !subjectOf(t, ME_LOOSE).length))) return needsHim(w);
  return null;
}
// ---- WHAT HE SAYS TO DO ABOUT IT ----

const PLEASE = "^(?:(?:please|ok|okay|yes|yeah|cool|great|thanks|got it|alright|and|so|then|now|just|go ahead and|can you|could you|i want to|you can|let us),? )*";
/** Off his list. "Delete what Dot flagged" is about the things themselves, and those are only ever deleted by a card with their names on it. */
const OFF_LIST = "(?:clear(?: out| off| away| up)?|dismiss|ignore|hide|drop|close|wave off|forget about|mark(?= .* (?:as )?(?:read|seen|handled)$)|take(?= .* (?:off|down|away)\\b)|(?:delete|remove|get rid of|erase)(?= (?:all )?(?:of )?(?:the |those |these |my |their |@\\w+ )*flags?\\b))";
const CLEARS = new RegExp(`${PLEASE}${OFF_LIST} (.+)$`), STOPS = new RegExp(`${PLEASE}(?:stop|quit) flagging(?: (.+))?$`);
const THEM = /^(?:(?:all|every one|everything|each)(?: (?:of )?(?:them|those|these|it|that))?|them|those|these|it|that|this|them all|(?:those|these) (?:ones|things)|(?:the|that) (?:one|thing)|(?:the )?(first|second|third|fourth|fifth|last)(?: one)?)(?: (?:off|out|away|down|as|now|for me|from|my|the|list|needs you|read|seen|handled|please))*$/;
const NTH = ["first", "second", "third", "fourth", "fifth"];
const SEEING = `(?:${SEE}|seeing|looking (?:at|through)|going through|reading|viewing|accessing|checking|watching|have access to|having access to|access to)`, HIS_DAY = "(?:my |the )?(?:(?:whole|entire|full) )?(?:schedule|calendar|day|agenda|reminders?|tasks?|to dos|stuff|things)(?:(?:,? (?:and|or) |, )(?:my )?(?:schedule|calendar|day|agenda|reminders?|tasks?|to dos))*(?: (?:anymore|any more|now|again|from now on|at all|please))*";
const ACCESS = "(?:access|permission|view|sight|look|window)", INTO = "(?:(?:back )?(?:to|of|on|into|at|over)(?: see)? )";
const SHUT = new RegExp(`${PLEASE}(?:(?:do not|never|no longer) (?:let|allow|want)|stop(?: letting)?|block|keep|prevent) (@one|@all|@any) (?:to |from )?${SEEING} ${HIS_DAY}$|${PLEASE}(?:turn off|shut off|switch off|revoke|take away|remove|cut off|end|stop) (@one|@all) ${ACCESS}(?: ${INTO}${HIS_DAY})?$|${PLEASE}(?:turn|shut|switch|cut) (@one|@all) ${ACCESS}(?: ${INTO}${HIS_DAY})? off$|${PLEASE}(?:hide|keep) ${HIS_DAY} (?:private )?(?:hidden )?from (@one|@all)$|^(@one|@all) (?:should|must|may|can) (?:not|no longer) ${SEEING} ${HIS_DAY}$`);
const OPENS = new RegExp(`${PLEASE}(?:let|allow) (@one|@all) (?:to )?${SEEING} ${HIS_DAY}$|${PLEASE}(?:give|grant|turn on|switch on|restore) (@one|@all)(?: back)? ${ACCESS}(?: ${INTO}${HIS_DAY})?(?: back| again)?$|${PLEASE}(?:turn|switch) (@one|@all) ${ACCESS}(?: ${INTO}${HIS_DAY})? (?:back )?on(?: again)?$`);

const DROPS = new RegExp(`${PLEASE}(?:delete|remove|erase|trash|get rid of) (.+)$`), TICKS = new RegExp(`${PLEASE}(?:mark|check|tick|cross) (?:off )?(.+?) (?:as )?(?:done|complete|completed|finished|off)$`), TICK = new RegExp(`${PLEASE}(?:complete|finish|check off|tick off|cross off) (.+)$`);
/** The ones he names: one assistant's, and those with his words in them. */
const named = (still: readonly StillUp[], now: FlagsNow, s: Said, about: readonly string[]): StillUp[] => { const from = new Set(s.named.map((m) => low(keptAs(m, now)))); return still.filter((x) => (!from.size || from.has(low(x.f.by))) && about.every((a) => ` ${x.name.toLowerCase()} ${quoted(x.f).toLowerCase()} `.includes(a.replace(/s$/, "")))); };
/** "Clear them" under what they flagged, "clear Dot's flags", "don't let Dot see my schedule". Null: it is about none of it. */
export async function aboutTheirs(w: World, history: readonly ChatMessage[]): Promise<Read | null> {
  const q = w.ask.q.replace(/^(?:haigen|jarvis),? /, "");
  if (q.length > 140 || !/\b(?:clear|dismiss|ignore|hide|drop|close|wave|forget|mark|check|tick|cross|complete|finish|trash|take|delete|remove|erase|get rid|stop|quit|let|allow|want|block|keep|prevent|turn|switch|put|change|unflag|un-flag|revoke|cut|end|give|grant|restore|should|must|may|can)\b/.test(q)) return null;
  // Right under an answer that showed them: "clear them" is those, as he saw them.
  const under = history.slice(0, -1).at(-1), shown = under?.data.role === "jarvis" ? under.data.provenance?.flags : undefined;
  const bare = CLEARS.exec(q), these = bare && shown?.length ? THEM.exec(bare[1]!) : null;
  if (these) { const n = these[1] === "last" ? shown!.length - 1 : these[1] ? NTH.indexOf(these[1]) : -1, one = n >= 0 ? shown![n] : null; return these[1] && !one ? null : { kind: "theirs", clear: one ? [one] : shown! }; }
  // Right under the switch: "turn it back on", "never mind, let them".
  const moved = under?.data.role === "jarvis" ? under.data.provenance?.grant : undefined, back = moved ? /^(?:(?:actually|no|wait|never mind|nevermind|ok|okay|please),? )*(?:(?:turn|switch|put) (?:it|that|them|those) (?:back )?(on|off)(?: again)?|(?:let|allow) (?:it|them)(?: again)?|(?:put|change|switch) (?:it|that|them) back)$/.exec(q) : null;
  if (moved && back) { const to = back[1] ? (back[1] === "on" ? "free" as const : "never" as const) : /\b(?:let|allow)\b/.test(q) ? "free" as const : moved.to === "free" ? "never" as const : "free" as const; return to === moved.to ? null : { kind: "theirs", see: moved.see, to }; }
  const flags_ = FLAG.test(q) && !NOT_THESE.test(q), seeing = /\b(?:see|seeing|look|looking|going|go|read|reading|view|viewing|access|accessing|check|checking|watch|watching|know|knows|private|hidden|hide)\b/.test(q);
  // "Unflag the van": off his list where one of them flagged it. Where nobody did it is his own flag, and that is its priority (changeWords.ts).
  const un = /^(?:(?:please|ok|okay|and|can you|could you),? )*un-?flag (?:the |my |that )?(.+)$/.exec(q);
  if (un) { const about = subjectOf(un[1]!, LOOSE), now = about.length ? await w.flags?.() : null, still = now?.raised.length ? await stillFlagged(w, now) : null, of = still && now ? named(still, now, { t: q, named: [] }, about) : []; return of.length ? { kind: "theirs", clear: of.map(refOf) } : null; }
  if (!flags_ && !seeing) return null;
  const s = saidOf(q, (await w.agents?.()) ?? []), { t } = s;
  const shut = SHUT.exec(t), opens = shut ? null : OPENS.exec(t);
  if ((shut || opens) && !(s.who === undefined && /@one/.test(t))) {
    const now = await w.flags?.(), to = shut ? "never" as const : "free" as const;
    if (!now) return answered(["Couldn\u2019t read who can see your day \u00b7 Nothing was changed"], [HUB]);
    if (!now.grants.length) return answered([NONE], [HUB]);
    const of = s.who ? now.grants.filter((g) => s.named.some((m) => m.connection === g.connection)) : now.grants, still = of.filter((g) => (g.day === "free") !== (to === "free"));
    if (!of.length) return answered([`${called(s)} ${many(s) ? "are" : "is"} not one of your agents now`], [HUB]);
    if (!still.length) return answered([`${s.who ? called(s) : and(of.map((g) => g.name))} ${to === "free" ? "Can See Your Day Already" : "Cannot See Your Day \u00b7 It Is Off Already"}`], [HUB]);
    return { kind: "theirs", see: still.map((g) => ({ id: g.connection, name: g.name })), to };
  }
  // "Delete what Dot flagged", "mark everything my agents flagged done": the things themselves, by the same roads as any others of his.
  const kill = DROPS.exec(t), tick = kill ? null : TICKS.exec(t) ?? TICK.exec(t), those = (kill ?? tick)?.[1];
  if (those !== undefined && FLAG.test(those)) {
    const about = subjectOf(those.replace(/@\w+/g, " "), LOOSE), now = await w.flags?.(), still = now ? await stillFlagged(w, now) : null, still_ = kill ? "Nothing was deleted" : "Nothing was changed";
    if (!now || !still) return answered([`Couldn\u2019t read what your assistants flagged \u00b7 ${still_}`], [NEEDS_DOOR]);
    const of = named(still, now, s, about), ids = new Set(of.flatMap((x) => (x.ref?.kind === "task" ? [x.ref.id] : []))), rows = (await w.desk.tasks()).filter((x) => ids.has(x.id));
    if (!rows.length) return answered([of.length ? `${of[0]!.name} Is Not a Task or a Reminder` : about.length ? `Nothing Flagged Has \u201c${about.join(" ")}\u201d in It` : `Nothing ${s.who ? `From ${called(s)} ` : ""}Is Flagged Right Now`, still_], still.length ? [NEEDS_DOOR] : [HUB]);
    return { kind: "do", jobs: [{ content: kill ? dropped(rows) : { kind: "edit", of: "task", items: rows.map((x) => ({ id: x.id, title: x.data.text })), set: { act: "done" } }, own: true }], whole: true };
  }
  const stops = STOPS.exec(t), what = stops ? stops[1] ?? "" : FLAG.test(t) ? CLEARS.exec(t)?.[1] : undefined;
  if (what === undefined) return null;
  const about = subjectOf(what.replace(/@\w+/g, " "), LOOSE);
  if (stops && !about.length) return answered(["Each One\u2019s Page in Assistants Turns That Off", "Say \u201cdon\u2019t let my agents see my day\u201d to turn it off for all of them"], [HUB]);
  const now = await w.flags?.(), still = now ? await stillFlagged(w, now) : null;
  if (!now || !still) return answered(["Couldn\u2019t read what your assistants flagged \u00b7 Nothing was cleared"], [NEEDS_DOOR]);
  const of = named(still, now, s, about);
  if (!of.length) return answered([about.length ? `Nothing Flagged Has \u201c${about.join(" ")}\u201d in It` : `Nothing ${s.who ? `From ${called(s)} ` : ""}Is Flagged Right Now`, "Nothing Was Cleared"], still.length ? [NEEDS_DOOR] : [HUB]);
  return { kind: "theirs", clear: of.map(refOf) };
}
