// "PICK IT UP FRIDAY", "CALL HER TOMORROW", "THE FIRST ONE" (Dave's order, 26 December 2026, item 6: "It resolves references and corrections from context").
// What he wants kept has to say what it is about, because he reads it days later: "Call Her" on his list is a task about nobody. So the word that stands for
// somebody or something is put back as its name before the thing is saved, from what was said or shown just before. "Buy a cake for Kim", then "pick it up
// Friday", is Pick Up the Cake for Kim.
//
// Never a guess. Two people it could be, two things it could be, or nothing: null, and the caller has the AI read it with the whole conversation in front of
// it, or keeps his words as he said them. Whether somebody is he or she is never worked out from a name; only a word that says so ("my mom") says so. Pure.
import type { ChatMessage } from "./ChatService";
import type { Person } from "../people/types";
import { namePatterns } from "../people/mentions";
import { readChatter } from "./chatter";
import { lastShown, pointsAt } from "./pointing";
import { looksLikeQuestion } from "./answers";
import { readWhen } from "../paste/when";

const SHE = "mom|mum|mother|mama|sister|wife|girlfriend|daughter|aunt|auntie|grandma|grandmother|niece|step-?mom|stepdaughter|mother-in-law|sister-in-law|daughter-in-law";
const HE = "dad|father|brother|husband|boyfriend|son|uncle|grandpa|grandfather|nephew|step-?dad|stepson|father-in-law|brother-in-law|son-in-law";
const ANY = "boss|coach|doctor|dentist|plumber|electrician|landlord|accountant|lawyer|attorney|teacher|tutor|trainer|therapist|neighbou?r|friend|buddy|cousin|partner|roommate|assistant|manager|babysitter|sitter|nanny|vet|barber|mechanic|realtor|contractor|principal|pastor|agent|ref|umpire|recruiter|client|physio|chiropractor|banker|handyman|cleaner";
const ROLE = new RegExp(`\\b(my|our|the|his|her|their)\\s+((?:(?:old|new|older|younger|little|big|best)\\s+)?(?:${SHE}|${HE}|${ANY}))\\b(?!['\\u2019]?s\\s+(?:office|place|house)\\b)`, "gi");
const DAYS = "sun|mon|tues|wednes|thurs|fri|satur", NOT_A_NAME = new RegExp(`^(?:(?:${DAYS})day|january|february|march|april|may|june|july|august|september|october|november|december|today|tonight|tomorrow|the|my|our|a|an|i|me|you|him|her|them|us|it|that|this|everyone|everybody|people|kids|parents|practice|camp|dinner|lunch|the team)\\b`, "i");
/** Somebody he names who is not in his contacts: only where the word before or after says it is a person. */
const MET = /\b(?:with|call|text|email|ask|tell|meet|see|invite|thank|remind|coach|train)\s+([A-Z][a-z][\w'\u2019-]*(?:\s+[A-Z][a-z][\w'\u2019-]*)?)\b/g, DID = /^([A-Z][a-z][\w'\u2019-]*(?:\s+[A-Z][a-z][\w'\u2019-]*)?)\s+(?:said|says|needs|wants|called|texted|emailed|asked|owes|told|will|won['\u2019]t|can['\u2019]t|sent|is\s+(?:coming|out|sick|late|bringing))\b/;

interface Somebody { /** As the app says them in full. */ full: string; /** As he would write them in a line of his own. */ short: string; sex?: "f" | "m" }
const first = (full: string, people: readonly Person[]) => { const f = full.trim().split(/\s+/)[0]!; return people.filter((p) => p.data.name.trim().split(/\s+/)[0]!.toLowerCase() === f.toLowerCase()).length === 1 ? f : full; };
const saved = (p: Person, people: readonly Person[]): Somebody => ({ full: p.data.name, short: first(p.data.name, people) });
/** Everybody these words name, each once. `his`: his own words, where a capital letter is his. */
function peopleIn(text: string, people: readonly Person[], his: boolean): Somebody[] {
  const whole = people.filter((p) => text.toLowerCase().includes(p.data.name.toLowerCase())), known = whole.length ? whole : people.filter((p) => namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(text)));
  // Two contacts called Josh, and he says "Josh": one name was said, and which of them it is is asked where it matters.
  const said = !whole.length && known.length > 1 ? new Set(known.map((p) => p.data.name.trim().split(/\s+/)[0]!.toLowerCase())) : null;
  const out: Somebody[] = said?.size === 1 && !known.some((p) => p.data.name.trim().split(/\s+/).slice(1).some((w) => new RegExp(`\\b${w.replace(/[^\w]/g, "\\$&")}\\b`, "i").test(text))) ? [((n) => ({ full: n, short: n }))(known[0]!.data.name.trim().split(/\s+/)[0]!)] : known.map((p) => saved(p, people));
  for (const m of text.matchAll(ROLE)) { const word = m[2]!.toLowerCase(), says = `${m[1]!.toLowerCase()} ${word}`; out.push({ full: says, short: says, ...(new RegExp(`(?:${SHE})$`).test(word) ? { sex: "f" as const } : new RegExp(`(?:${HE})$`).test(word) ? { sex: "m" as const } : {}) }); }
  if (his && !known.length) for (const n of [...[...text.matchAll(MET)].map((m) => m[1]!), DID.exec(text)?.[1]]) if (n && !NOT_A_NAME.test(n)) out.push({ full: n, short: n });
  return [...new Map(out.map((x) => [x.full.toLowerCase(), x])).values()];
}

/** How far back somebody is still "him": this many lines, and this long. */
const LINES = 10, FOR_MS = 30 * 60_000;
/** The one person the conversation was last about. Null: nobody, or more than one it could be. */
export function whoWas(history: readonly ChatMessage[], people: readonly Person[], now: number, word = ""): Somebody | null {
  const sex = /^(?:she|her)/i.test(word) ? "f" : /^(?:he|his|him)/i.test(word) ? "m" : null;
  for (const m of [...history].reverse().slice(0, LINES)) {
    if (now - Date.parse(m.data.ts) > FOR_MS) return null;
    const refs = (m.data.provenance?.refs ?? []).filter((r) => r.kind === "person"), shown = people.filter((p) => refs.some((r) => r.id === p.id));
    const all = (shown.length ? shown.map((p) => saved(p, people)) : peopleIn(m.data.text, people, m.data.role === "user")).filter((x) => !sex || !x.sex || x.sex === sex);
    if (all.length) return all.length === 1 ? all[0]! : null;
  }
  return null;
}
/** Somebody is named in these words themselves. */
export const namesSomebody = (text: string, people: readonly Person[]): boolean => peopleIn(text, people, true).length > 0;

const WHO = /\b(?:him|his|hers?|he|she)\b(?:['\u2019]s\b)?/i;
const AFTER_HER = new RegExp(`^\\s*(?:$|[.,;!?])|^\\s+(?:the|an?|my|our|some|that|this|these|those|to|about|by|at|on|in|if|when|how|what|where|why|for|with|and|or|before|after|back|again|up|out|off|today|tonight|tomorrow|next|first|later|now|soon|know|(?:${DAYS})day|\\d|i|i['\\u2019]m|we|it|them|every)\\b`, "i");
const SAID_TO = /\b(?:tell|ask|remind|text|let|call|email|message|thank|invite|meet|pay|teach|give|show|send|help|see|visit)\s+$/i;
/** The first word that stands for somebody, as their name. */
export function putWho(text: string, name: string): string {
  const m = WHO.exec(text);
  if (!m) return text;
  const w = m[0].toLowerCase().replace(/\u2019/g, "'"), before = text.slice(0, m.index), after = text.slice(m.index + m[0].length), own = /s$/i.test(name) ? `${name}'` : `${name}'s`;
  const says = w === "him" ? name : w === "his" ? own : w === "hers" ? own : w === "her" ? (AFTER_HER.test(after) || SAID_TO.test(before) ? name : own)
    : /'s$/.test(w) ? `${name} ${/^\s+(?:got|been|had|already|never)\b/i.test(after) ? "has" : "is"}` : name;
  return before + (before.trim() ? says : says.charAt(0).toUpperCase() + says.slice(1)) + after;
}

// ---- A THING ----

const DET = "(?:the|an?|my|our|his|her|their|some|another|\\d+|two|three|four|five|six|ten|a\\s+dozen)";
const STOP = `(?:by|on|at|before|after|from|to|with|and|but|so|or|because|since|until|till|today|tonight|tomorrow|this|next|is|are|was|were|has|have|needs?|if|when|that|who|which|in|into|under|about|for\\s+(?:today|tonight|tomorrow|the\\s+(?:week|weekend)|(?:next\\s+|this\\s+)?(?:${DAYS})day)|(?:${DAYS})day)`;
const NP = new RegExp(`\\b(${DET})\\s+((?:(?!${STOP}\\b)[\\w'\\u2019&-]+(?:\\s+|$|(?=[^\\w\\s]))){1,5})`, "gi");
const HAS_THING = new RegExp(NP.source, "i");
const NOT_A_THING = new RegExp(`^(?:morning|afternoon|evening|night|day|days|week|weeks|weekend|month|year|hour|hours|minute|minutes|second|lot|bit|few|while|time|way|other|same|moment|${SHE}|${HE}|${ANY})s?\\b(?!['\\u2019]s\\s)`, "i");
const LEAD = /^(?:(?:ok(?:ay)?|so|and|also|please|oh|then)[,\s]+)*(?:(?:i|we)(?:['\u2019](?:ve|d|ll))?\s+(?:(?:really|still|also|just)\s+)*(?:need|have|want|got|should|must|gotta|ought|will)\s+(?:to\s+)?|remind\s+me\s+(?:to\s+)?|(?:don['\u2019]?t|do\s+not)\s+(?:let\s+me\s+)?forget\s+(?:to\s+)?|add\s+|remember\s+to\s+)/i;
const DOES = "buy|get|grab|order|pick\\s+up|return|fix|repair|clean|wash|print|sign|scan|copy|post|file|submit|finish|review|read|write|edit|cancel|renew|book|check|charge|wrap|pack|build|paint|sell|donate|deliver|collect|share|forward|download|upload|drop\\s+off|mail|ship|send|make|bake|cook|find|bring|pay|install|hang|assemble|water|feed|mow";
const BARE = new RegExp(`^(?:${DOES})\\s+((?!(?:${DET}|it|that|this|them|him|her|me|us|up|off|out|on|in|to|for|with)\\b)(?:(?!${STOP}\\b)[\\w'\\u2019&-]+(?:\\s+|$|(?=[^\\w\\s]))){1,4})`, "i");
const many = (np: string) => { const w = np.trim().replace(/\s+for\s.*$/i, "").split(/\s+/).at(-1)!.toLowerCase(); return /[^su]s$|[aeiou]us$/.test(w) && !/(?:ss|us|is)$/.test(w); };
/** The thing these words are about, as he would name it again. Null: none, or more than one. `label`: the app's own Title Case, not his capitals. */
export function thingIn(words: string, plural: boolean | null, people: readonly Person[], label = false): string | null {
  const text = words.trim().replace(LEAD, ""), names = new Set(people.flatMap((p) => p.data.name.split(/\s+/))), quiet = (s: string) => (label ? s.split(/\s+/).map((w) => (names.has(w.replace(/['\u2019]s$/, "")) || /[A-Z].*[A-Z\d]|\d/.test(w) ? w : w.toLowerCase())).join(" ") : s);
  const all = [...text.matchAll(NP)].map((m) => ({ det: m[1]!.toLowerCase(), rest: m[2]!.trim() })).filter((x) => !NOT_A_THING.test(x.rest));
  if (!all.length) { const b = BARE.exec(text)?.[1]?.trim(); if (b && !NOT_A_THING.test(b) && !peopleIn(b, people, true).length) all.push({ det: "the", rest: b }); }
  const fit = plural === null ? all : all.filter((x) => many(x.rest) === plural);
  if (fit.length !== 1) return null;
  const { det, rest } = fit[0]!;
  return `${/^(?:my|our|his|her|their)$/.test(det) ? det : "the"} ${quiet(rest)}`;
}

/** His last line that was not just talk, and everything said back to it. */
export function lineBefore(history: readonly ChatMessage[]): { line: ChatMessage; turn: ChatMessage[]; asks: boolean } | null {
  const past = history.at(-1)?.data.role === "user" ? history.slice(0, -1) : history, now = Date.parse(history.at(-1)?.data.ts ?? "");
  let turn: ChatMessage[] = [], seen = 0;
  for (const m of [...past].reverse()) {
    if (m.data.role !== "user") { turn = [m, ...turn]; continue; }
    if (++seen > 4 || now - Date.parse(m.data.ts) > FOR_MS) return null;
    if (readChatter(m.data.text) && !looksLikeQuestion(m.data.text) && !turn.some((x) => x.data.provenance?.kind === "ai")) { turn = []; continue; }
    return { line: m, turn, asks: looksLikeQuestion(m.data.text) || /^(?:show|tell|give|find|list|look\s+up|explain|what|who|when|where|how|why|which|is|are|do|does|did|can|could|write|draft|summari[sz]e)\b/i.test(m.data.text.trim()) };
  }
  return null;
}

const KINDS = ["event", "task", "note", "bill", "project", "goal", "thread", "decision", "waiting", "file", "receipt"];
/** What "it" is, from the line before: what he named there, or the one thing the app showed. */
export function whatWas(history: readonly ChatMessage[], people: readonly Person[], plural: boolean): string | null {
  const b = lineBefore(history);
  if (!b) return null;
  const said = b.asks ? null : thingIn(b.line.data.text, plural, people);
  if (said) return said;
  const refs = lastShown(b.turn, KINDS);
  if (refs.length !== 1 || plural) return null;
  const r = refs[0]!, label = r.label.trim();
  if (r.kind === "task") return thingIn(label, plural, people, true);
  // "$40 from Josh" is "the $40"; a dinner with Marco keeps its name.
  return /^(?:the|my|our)\s/i.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : `the ${/^[A-Z][a-z]+\b/.test(label) && !people.some((p) => label.startsWith(p.data.name.split(/\s+/)[0]!)) ? label.charAt(0).toLowerCase() + label.slice(1) : label}`;
}

/** Said, and it stands for nothing. */
const IDIOM = /\b(?:take\s+it\s+(?:easy|slow|back|up|off)|call\s+it\s+(?:a\s+)?(?:day|night|quits)|make\s+it\s+(?:to|out|home|happen|work|right|rain|count|up)|get\s+it\s+(?:together|over\s+with|right)|give\s+it\s+(?:a|some)\s|(?:wing|crush|kill|nail|hit|beat)\s+it|it(?:['\u2019](?:s|ll|d)|\s+(?:is|was|will|would|rains?|snows?))|worth\s+it|that\s+said)\b/i;
const PART = "up|off|in|out|back|on|away|over|down|around|through";
/** "This Friday" is a day wherever it stands, and so is "that Friday" after one of these: "email Kim about this Friday", said right after "print the roster", was saved as
 *  Email Kim About the Roster. "Send that Friday" is a thing, and when. */
const OF_IT = "about|on|for|by|of|from|until|till|since|before|after";
const IT = new RegExp(`\\b(?:(it|them)|(that|this|those|these)(?=\\s*$|\\s*[.,;!?]|\\s+(?:${PART}|to|under|into|onto|inside|about|by|at|for|from|with|before|after|when|if|and|or|too|also|again|please|first|instead|done|ready|fixed|sorted|signed|printed|cleaned|today|tonight|tomorrow|next|this|every)\\b)|(?<!\\b(?:${OF_IT})\\s+)(that|those|these)(?=\\s+(?:${DAYS})day\\b))\\b`, "i");
const WHICH = /\b(?:the\s+)?(?:(?:very\s+)?(?:first|second|third|fourth|fifth|sixth|last|top|bottom)\s+(?:ones?|two|three|four|couple|tasks?|events?|items?|things?|reminders?)|\d(?:st|nd|rd|th)\s+(?:ones?|tasks?|events?|items?))\b|\b(?:this|that)\s+one\b|^both(?:\s+of\s+(?:them|those))?$/i;
/** "The electric one": one of what was shown, by a word of its name. */
const BY_WORD = /\bthe\s+((?!(?:first|second|third|last|next|other|same|new|old|big|small|only|right|wrong|red|blue|black|white|green|good|bad)\b)[\w'\u2019-]+(?:\s+[\w'\u2019-]+)?)\s+ones?\b/i;
/** Does what would be saved stand for something it does not say? Somebody, some thing, or one of a list. What it names itself, earlier in it, is named. */
export function vague(title: string, people: readonly Person[]): "who" | "it" | "which" | null {
  if (WHICH.test(title) || BY_WORD.test(title)) return "which";
  const named = (at: number) => { const before = title.slice(0, at); return /\band\b|,/i.test(before.trim()) || [...before.matchAll(NP)].some((m) => !NOT_A_THING.test(m[2]!)); };
  const who = WHO.exec(title);
  if (who && !namesSomebody(title.slice(0, who.index), people) && !/\band\b/i.test(title.slice(0, who.index))) return "who";
  if (IDIOM.test(title)) return null;
  const it = IT.exec(title);
  return it && it.index > 0 && !named(it.index) ? "it" : null;
}
/** His line with a gap where the words for one of several stand: "Call \u2026 tomorrow". Null: it points at none. */
export function gapped(text: string): string | null {
  const m = WHICH.exec(text) ?? BY_WORD.exec(text);
  return m ? `${text.slice(0, m.index)}\u2026${text.slice(m.index + m[0].length)}` : null;
}
/** A thing to do, and nothing in it that says to what, or to whom: "Print It", "Get It Done", "Give It to Kim", "Text Him the Address", "Put That Under Work". What to ask, in
 *  his own words with the gap said, and the word to put the answer in place of. Null: it says what itself, or it is only a way of talking. With nothing before it that it
 *  could mean, it was kept under that name (27 December 2026 for the short ones, 2 January 2027 for one with anything after it). */
const TO_SOMEBODY = /^(?:call|text|e-?mail|tell|ask|meet|invite|thank|visit|message|remind|pay|help|teach|follow\s+up\s+with|check\s+(?:on|in\s+with|with)|reach\s+out\s+to|talk\s+to|speak\s+(?:to|with)|write\s+to)\b/i, WHOM = /^(?:him|her|he|she|them|those|these)$/i;
const NO_ORDER = /^(?:i|we|he|she|they|you|who|what|when|where|why|how|if|hope|hopefully|maybe|guess|think|seems?|looks\s+like|sounds\s+like|good\s+thing|too\s+bad|glad|thank\s+god|wish)\b|\b(?:it|that|this|they|those|these)(?:['\u2019]s|\s+(?:does|did|is|was|were|are|will|would|can|could|should|has|had|have|might|may|(?:is|does|did|was|were|are|wo|would|ca|could|should|has|had|have)n['\u2019]?t))\b/i;
const ONLY_SAID = /\s+(?:there|here|too|also|again|now|first|later|asap|for\s+me)(?=\s*$)/i, HERS = /^\s+(?!(?:back|up|down|in|out|off|on|over|to|about|by|at|if|when|how|what|where|why|for|with|and|or|before|after|again|know|the|an?|my|our|some|that|this|these|those)\b)[a-z]/i;
/** "Email Josh about this Friday", "text Kim about that Monday's practice": it is the day, and nothing that was said before. "Send that Friday" is a thing, and when. */
const ITS_DAY = new RegExp(`^(?:this|that)\\s+(?:${DAYS})day(?:['\\u2019]s)?(?=\\s|$)`, "i"), OF_A_DAY = new RegExp(`\\b(?:${OF_IT})\\s*$`, "i");
/** "Send this Friday": nothing stands between what he does and "this", so it is what he sends, and Friday is when. */
const THIS_THEN = new RegExp(`^((?:(?:please|just|also|and|ok|okay|so)[,\\s]+)*(?:send|print|mail|ship|sign|fix|return|submit|file|post|order|deliver|(?:hand|turn)\\s+in|drop\\s+off|pick\\s+up)\\s+this)\\s+(?=(?:${DAYS})day\\s*[.!]*$)`, "i");
export const thisThen = (text: string): string => text.replace(THIS_THEN, "$1, ");
export function doesToWhat(title: string): { ask: string; word: string } | null {
  let t = title.trim().replace(/^(?:(?:just|also|now)\s+)+/i, "").replace(/[.!]+$/, "");
  while (ONLY_SAID.test(t)) t = t.replace(ONLY_SAID, "");
  // "I hope it doesn't rain", "maybe that was Kim": it is what the line is about, and nothing is to be done to it.
  if (IDIOM.test(t) || t.split(/\s+/).length > 9 || NO_ORDER.test(t)) return null;
  const m = /^((?:[a-z][\w'\u2019-]*\s+){1,4}?)(it|that|this|them|those|these|him|her)(?=\s|$)(.*)$/i.exec(t);
  // "Email her mom": the word after is hers, and it is the mom he is to write to. "That report" names it.
  if (!m || (/^her$/i.test(m[2]!) && HERS.test(m[3]!)) || (/^(?:that|this|those|these)$/i.test(m[2]!) && m[3] && !IT.test(`${m[2]}${m[3]}`))) return null;
  if (ITS_DAY.test(`${m[2]}${m[3]}`) && (/^this$/i.test(m[2]!) || OF_A_DAY.test(m[1]!))) return null;
  return { ask: `${m[1]!.trim()} ${WHOM.test(m[2]!) && (/^(?:him|her)$/i.test(m[2]!) || TO_SOMEBODY.test(m[1]!)) ? "Who" : "What"}${m[3]!}?`, word: m[2]!.toLowerCase() };
}
/** Nothing in it but the word that points: "It", "That", "Do the First One", "Save That". It is never the name of anything. */
export const onlyPoints = (title: string): boolean => /^(?:just\s+|only\s+)?(?:every|each|this|that)\s+(?:one|time)$/i.test(title.trim()) || /^(?:(?:do|get|save|note|add|keep|put|log|make|remember|handle|finish)\s+)?(?:about\s+)?(?:it|that|this|(?:them|those|these|that|it|this)\s+(?:all|both)|them|those|these|both|(?:all|both)\s+of\s+(?:it|them|those|these|that|this)|(?:this|that)\s+one|(?:the\s+)?(?:first|second|third|fourth|fifth|last|top|other|next)(?:\s+(?:one|ones|two|three|couple|thing|task|item))?)(?:\s+(?:down|too|also))?[.!]*$/i.test(title.trim());

/** WHICH OF WHAT WAS SAID (2 January 2027). "Go through everything we said and put the jobs on my list" was a task called "The Jobs", and "Everything", "The Important
 *  Ones" and "The Steps" were the same. Words that only say which of the things in front of him he means name none of them. Asked where a thing to do with no
 *  reminder on it would be called that: "remind me about the camp stuff at 9" names its own. */
const ANY_OF_THEM = "(?:jobs|tasks|to-?\\s?dos|things?|stuff|items?|ones?|ideas|steps|suggestions|options|recommendations|points|action\\s+items|next\\s+steps|follow-?\\s?ups|rest|others?)";
const POINTS_BACK = new RegExp(`^(?:all\\s+(?:of\\s+)?)?(?:the|my|our|your|those|these|any\\s+of\\s+the|some\\s+of\\s+the)\\s+(?:(?!(?:for|of|from|to|with|about)\\b)[\\w'\u2019-]+\\s+){0,3}?${ANY_OF_THEM}(?:\\s+(?:(?:that\\s+)?(?:i|we|you|he|she|they)\\b.*|(?:from|in|on|about|for|of|above|below|before|earlier|again|too|also)\\b.*))?[.!]*$|^(?:(?:everything|anything|all)(?:\\s+(?:else|of\\s+(?:it|that|this)|(?:that\\s+)?(?:i|we|you|he|she|they)\\b.*|(?:from|in|on|about|for)\\b.*))?|what(?:ever)?\\s+(?:i|we|you|he|she|they)\\b.*|the\\s+(?:whole|entire)\\s+(?:thing|list|lot))[.!]*$`, "i");
export const pointsBack = (title: string): boolean => POINTS_BACK.test(title.trim());

const THAT_DAY = /\b(?:on\s+)?that\s+(morning|afternoon|evening|night|day)\b/i;
/** "Call her that morning": the day the line before was about, written out. */
export function thatDay(text: string, history: readonly ChatMessage[], today: string): string {
  const m = THAT_DAY.exec(text), b = m ? lineBefore(history) : null;
  if (!m || !b) return text;
  const day = [b.line, ...b.turn].map((x) => readWhen(x.data.text.toLowerCase(), today).day).find((d) => d && !d.past && d.iso >= today);
  if (!day) return text;
  const [y, mo, d] = day.iso.split("-").map(Number), part = m[1]!.toLowerCase();
  return text.replace(THAT_DAY, `on ${mo}/${d}/${y}${part === "day" ? "" : part === "night" ? " at night" : ` in the ${part}`}`);
}

/** His line with what it stands for put back in by name. Null: it cannot be said for certain what that is. */
export function restored(text: string, title: string, history: readonly ChatMessage[], people: readonly Person[], now: number): string | null {
  let t = text;
  const past = history.at(-1)?.data.role === "user" ? history.slice(0, -1) : history;
  const which = vague(title, people) === "which" ? WHICH.exec(t) ?? BY_WORD.exec(t) : null;
  if (which) {
    const list = lastShown(history, KINDS, true), word = BY_WORD.exec(which[0])?.[1]?.toLowerCase(), fit = word ? list.flatMap((r, i) => (r.label.toLowerCase().includes(word) ? [i] : [])) : [], at = word ? (fit.length === 1 ? fit : null) : pointsAt(which[0], list.length);
    if (!at?.length) return null;
    return t.slice(0, which.index) + at.map((i) => list[i]!.label).join(" and ") + t.slice(which.index + which[0].length);
  }
  const who = WHO.exec(t);
  if (who && !namesSomebody(t.slice(0, who.index), people)) {
    const p = whoWas(past, people, now, who[0]);
    if (!p) return null;
    t = putWho(t, p.short);
  }
  const it = IDIOM.test(t) ? null : IT.exec(t);
  if (it && vague(title, people) === "it" || (it && !HAS_THING.test(t.slice(0, it.index)))) {
    const thing = whatWas(history, people, /^(?:them|those|these)$/i.test(it![0]));
    if (!thing) return null;
    const at = new RegExp(`\\b(\\w+)\\s+${it![0]}\\s+(${PART})\\b(?!\\s+(?:the|my|our|an?|his|her|[A-Z])\\b)`).exec(t);
    t = at ? `${t.slice(0, at.index)}${at[1]} ${at[2]} ${thing}${t.slice(at.index + at[0].length)}` : `${t.slice(0, it!.index)}${thing}${t.slice(it!.index + it![0].length)}`;
  }
  return t === text ? null : t;
}
