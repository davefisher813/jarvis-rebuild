// WHAT HE TELLS IT IN PASSING IS KEPT (Dave, 26 December 2026: "saved as durable records the chat actually uses", "It saves what matters on its
// own ... without being told to", "A correction sticks the first time, everywhere; he never repeats himself").
//
// "The gate code is 4471", "Kim is allergic to peanuts", "I put my passport in the top drawer": said as a plain statement, true tomorrow as well
// as today, and exactly what he will ask for again. It is kept in his own words with a receipt and an Undo.
//
// ONE FACT, ONE ANSWER. A thing that can only be one way at a time (a code, where something is, where somebody works) has one record: a newer word
// takes the older one's place in that same record, so no list, no search and no AI call can ever bring the old one back. Things there can be many
// of (what somebody likes, what they can't eat) stand beside each other.
//
// CAREFUL, NOT CLEVER. Only shapes a person uses to say something lasting. How somebody feels, what is broken, what is on when, anything with an
// "if" or a "maybe" in it is not one, and goes on to the next reader. Pure: no reads, no clock but the day handed in, no AI.
import { looksLikeQuestion } from "./answers";
import { meaning } from "./matching";
import { EVENT_WORD, readWhen } from "../paste/when";
import { normalizeSpoken } from "../paste/spoken";
import { FOR_NOW, selfFact, passing } from "../paste/selfFact";
import type { StrandCategory } from "../brain/strands/types";

type Rel = "is" | "where" | "born" | "lives" | "works" | "food" | "likes" | "does" | "self";
export interface Fact {
  /** As it is kept: his words, with the "remember that" taken off. */
  text: string;
  /** Who or what it is about, and what is said of it. */
  about: string; rel: Rel; value: string;
  /** It can only be one way at a time, so a newer one takes its place. */
  one: boolean;
  /** Said about himself: it belongs with what the app knows of him. */
  self?: StrandCategory;
}

const LEAD = /^(?:(?:hey|ok(?:ay)?|so|btw|by the way|fyi|also|and|oh|just so you know|for the record|for (?:future )?reference|heads up|update|remember that|remember(?!\s+(?:to|when|how|if|the time)\b)|don['\u2019]?t forget that|remind me that|keep in mind(?: that)?|you should know(?: that)?)(?=[,:\s])[,:\s]+)+/i;
const UNSURE = /\b(?:if|when|maybe|probably|might|i think|i guess|i hope|i wish|not sure|supposed to|should|could|would|will|gonna|going to|need(?:s)? to|have to|has to|want(?:s)? to|almost|until|unless|because)\b/i;

/** Things that have an answer: a code, a size, a name, a favorite. The last words of what the sentence is about. */
const HAS_ANSWER = /(?:^|\s)(?:codes?|passcode|password|pass ?word|pin|combo|combination|numbers?|phone|cell|extension|address|emails?|username|user ?name|login|wi-?fi|network|accounts?|serial|model|make|licen[cs]e(?: plate)?|plates?|vin|sizes?|birthday|b-?day|anniversary|names?|nickname|favou?rites?|favou?rite \w+(?: \w+)?|allerg(?:y|ies)|blood type|rooms?|gate|locker|suite|apartment|unit|parking spot|spot|seat|jersey|height|weight|grade|school|major|position|priority|priorities|focus|rent|mortgage|dues|tuition|deposit|coach|teacher|doctor|dentist|mechanic|plumber|electrician|accountant|lawyer|barber|landlord|vet|insurance|policy|group|member id|id|key|budget|rate|price|fee|cost|salary|rule|hours|wife|husband|son|daughter|kids?|children|mom|dad|mother|father|brother|sister|boss|assistant|agent|girlfriend|boyfriend|partner|fianc[e\u00e9]e?|dog|cat|pet|car|truck|team|company|website|link|handle|instagram|venmo|zip(?: code)?|time ?zone|hometown|goal weight|max|pr|best)$/i;
const CODE_LIKE = /^[#*]?[A-Za-z0-9][A-Za-z0-9#*!@$._/-]*\d[A-Za-z0-9#*!@$._/-]*$|^\d[\d\s-]*\d$|^\d+$/;
const YEARLY = /\b(?:birthday|b-?day|anniversary)$/i;

const OWN = "(?:the|my|our|his|her|their|[A-Za-z][\\w.'\u2019-]*(?:\\s+[A-Z][\\w.'\u2019-]*)?['\u2019]s?)";
const SPOT = "(?:in|under|behind|inside|at|next to|by|on|on top of|beside|above|below|with|near|across from)";
/** Somebody by name, or by who they are to him. */
const WHO = "(?:(?:my|our|his|her)\\s+(?:wife|husband|son|daughter|kid|mom|dad|mother|father|brother|sister|boss|assistant|agent|girlfriend|boyfriend|partner|fianc[e\u00e9]e?|coach|trainer|roommate|neighbor|landlord|dog|cat|uncle|aunt|cousin|grandma|grandpa|nephew|niece)|[A-Z][\\w.'\u2019-]*(?:\\s+[A-Z][\\w.'\u2019-]*)?)";
const NOT_WHO = /^(?:i|it|this|that|these|those|he|she|they|we|you|there|here|what|who|where|when|why|how|everyone|everybody|nobody|someone|somebody|practice|today|tomorrow|tonight|yesterday|the|a|an|my|our|and|but|so|also|please|remind|add|call|text|email|move|cancel|delete|buy|get|pick|pay|send|make|set|show|find|note|idea|coach said|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i;

/** Where somebody went to school is true for good. "I went to the store and bought milk" is this morning. */
const SCHOOLED = "went to(?=\\s+(?!(?:the|a|an|my|our|his|her|their)\\b)(?!school\\s*(?:$|today|yesterday|this|early|late|and|then|for))(?:.*\\b)(?:[Cc]ollege|[Uu]niversity|[Ss]chool|[Aa]cademy|[Ii]nstitute|State|Tech|Prep|(?<=\\s\\S+\\s)(?:state|tech|prep))\\b)";
const SAID: { rel: Rel; one: boolean; re: RegExp }[] = [
  { rel: "food", one: false, re: new RegExp(`^(${WHO}|I)\\s*((?:is|am|['\u2019](?:m|s))\\s+(?:allergic|sensitive|intolerant) to\\s+.+|(?:has|have)\\s+an?\\s+.*allergy.*|(?:can['\u2019]?t|cannot|can not|doesn['\u2019]?t|don['\u2019]?t|does not|do not|won['\u2019]?t)\\s+(?:eat|drink|have|do)\\s+.+|(?:is|am|['\u2019]m)\\s+(?:a |an )?(?:vegetarian|vegan|pescatarian|diabetic|gluten[- ]free|lactose intolerant|kosher|halal)\\b.*)$`) },
  { rel: "likes", one: false, re: new RegExp(`^(${WHO})\\s+((?:really |only |always )?(?:likes|loves|hates|prefers|enjoys|dislikes|can['\u2019]?t stand|is into|is a fan of)\\s+.+)$`) },
  { rel: "lives", one: true, re: new RegExp(`^(${WHO}|I)\\s+((?:lives?|live|stays?|is staying)\\s+(?:in|at|on|near|by|off)\\s+.+|(?:just |has )?moved to\\s+.+)$`) },
  { rel: "works", one: true, re: new RegExp(`^(${WHO}|I)\\s+((?:works?|work)\\s+(?:at|for|with|in)\\s+.+|(?:is|am) (?:now )?(?:at|with)\\s+[A-Z].+|(?:started|got a job|just started) at\\s+.+)$`) },
  // "Marco drives a truck", "I coach U12". "Hard drive", "toy drive" and "camp plays" are things, and were kept as facts about a person called Hard.
  { rel: "does", one: false, re: new RegExp(`^(${WHO})\\s+((?:plays|throws|bats|coaches|pitches|catches|speaks|drives|wears|goes by|${SCHOOLED}|graduated from|is from|was born)\\s+.+|is (?:a )?(?:left|right)[- ]?hand(?:ed|y)\\b.*|is a (?:lefty|righty)\\b.*)$`) },
  { rel: "does", one: false, re: new RegExp(`^(I)\\s+((?:play|throw|bat|coach|pitch|catch|speak|drive|wear|go by|${SCHOOLED}|graduated from|am from|was born)\\s+.+|am (?:a )?(?:left|right)[- ]?hand(?:ed|y)\\b.*|am a (?:lefty|righty)\\b.*)$`) },
];
const KEPT = new RegExp(`^I\\s+(?:just\\s+|always\\s+)?(?:put|left|leave|hid|hide|stored?|keep|kept|stashed|moved)\\s+((?:the|my|our|his|her|a|an|some|[A-Z][\\w.-]*['\u2019]s)\\s+.+?)\\s+((?:${SPOT}|to|into)\\s+(?:${OWN}\\s+.+|[A-Z].+|(?:storage|the back|there)\\b.*))$`, "i");
const PARKED = new RegExp(`^(?:I(?:['\u2019]m|\\s+am)?\\s+)?parked\\s+(${SPOT}\\s+.+)$`, "i");
const SITS = new RegExp(`^(${OWN}\\s+.{2,50}?)\\s+(?:is|are)\\s+(${SPOT}\\s+(?:${OWN}\\s+.+|[A-Z].+|a\\s+.+|storage\\b.*))$`, "i");
const EQUALS = new RegExp(`^((?:(?:the|my|our|his|her|their)\\s+)?(?:new\\s+)?.{2,60}?)\\s*(?:\\s(?:is now|are now|is|are|was changed to|got changed to|changed to|equals)\\s|\\s*[=:]\\s*)(.+)$`, "i");
const PRICE = /^((?:(?:the|my|our|his|her|their)\s+)?(?:[\w'\u2019&-]+\s+){0,4}[\w'\u2019&-]+?)\s+(?:costs?|is|are|runs?|goes\s+for|go\s+for|charges?|(?:is|are)\s+(?:going\s+to|gonna)\s+(?:be|cost)|will\s+(?:be|cost))\s+(?:about\s+|around\s+|like\s+)?(\$\s?\d[\d,]*(?:\.\d{1,2})?(?:\s+(?:an?|per|each|for\s+(?:each|the|a|an|\d+))\b(?:\s+\S+){0,3}|\s+apiece)?)$/i;
/** "The gate code is 4471. The door code is 1212": two things to know, and each is kept by itself. */
const TWO_OF_THEM = /\b(?:is|are|=|:)\s*(?=\S*\d)[\w#*!@$./-]*[\w#*!@$](?:[.;,]\s+(?:and\s+)?|\s+and\s+)(?:(?:the|my|our|his|her|their)\s+)?(?:[a-z][\w'\u2019-]*\s+){1,4}(?:is|are)\s+\S*\d/i;
const BARE = /^((?:(?:the|my|our|new)\s+)*(?:\S+\s+){0,4}(?:code|passcode|password|pin|combo|combination))\s+([#*]?[A-Za-z0-9][\w#*!@$.-]*)$/i;

const strip = (s: string) => s.trim().replace(/^(?:the|my|our|a|an|some)\s+/i, "").replace(/^new\s+/i, "").trim();
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const timed = (s: string, today: string) => { const w = readWhen(normalizeSpoken(s).toLowerCase(), today); return !!w.day || !!w.time || !!w.repeat || !!w.until; };

/** Something he said that will be true tomorrow, or null. */
export function readFact(raw: string, today: string): Fact | null {
  // "Note to self" is a note, whatever the rest of it says.
  if (/^\s*(?:(?:a\s+)?(?:note|reminder)\s+to\s+self\b|(?:please\s+)?(?:make a )?note\b|jot\b|write\s+(?:(?:this|that|it)\s+)?down\b)/i.test(raw)) return null;
  const told = /^\s*(?:[a-z]+[,\s]+)?(?:remember|don['\u2019]?t forget that|remind me that|keep in mind|for (?:future )?reference|just so you know|fyi)\b/i.test(raw);
  // A password may end on the mark a sentence would.
  const said = raw.trim().replace(LEAD, "").replace(/(?<!\S*\d\S*)!+$/, "").replace(/[.\s]+$/, "").trim();
  // "I actually like Fridays" says he likes them; the word is how he talks, and it stays in what is kept.
  const t = said.replace(/^(i)\s+(?:actually|really|honestly|still|also|just|kinda|kind of|always)\s+(?=(?:like|love|hate|prefer|enjoy|can['\u2019]?t stand)\b)/i, "$1 ");
  // "Make sure the gate is locked" is something to do, and not something true of the gate.
  if (t.length < 5 || t.length > 200 || /\n|\?/.test(raw.trim()) || looksLikeQuestion(t) || /^(?:(?:make|be)\s+sure|double[\s-]check|check|see)\b/i.test(t)) return null;
  const text = capital(said), made = (f: Omit<Fact, "text" | "self">): Fact => ({ text, ...f, about: strip(f.about), value: f.value.trim() });
  if (TWO_OF_THEM.test(t)) return null;
  const bare = BARE.exec(t);
  if (bare && /\d/.test(bare[2]!)) return made({ about: bare[1]!, rel: "is", value: bare[2]!, one: true });
  // "Camp costs $450 a kid", "the field is $75 an hour": what a thing costs, and he will ask. A bill and a day still to come are Money's and the calendar's.
  const price = PRICE.exec(t);
  if (price && !NOT_WHO.test(price[1]!.trim()) && !/\b(?:bills?|rent|due|budget|balance|account|deposit)\b/i.test(t) && !timed(price[1]!, today)) return made({ about: price[1]!, rel: "is", value: price[2]!, one: true });
  if (UNSURE.test(t)) return null;
  const parked = PARKED.exec(t);
  if (parked && !timed(t, today)) return made({ about: "car", rel: "where", value: parked[1]!, one: true });
  const kept = KEPT.exec(t);
  if (kept && !EVENT_WORD.test(strip(kept[1]!).toLowerCase()) && !timed(t, today)) return made({ about: kept[1]!, rel: "where", value: kept[2]!.replace(/^(?:to|into)\s+/i, "in "), one: true });
  const sits = SITS.exec(t);
  if (sits && !EVENT_WORD.test(strip(sits[1]!).toLowerCase()) && !timed(t, today) && !new RegExp(`^${WHO}$`).test(sits[1]!)) return made({ about: sits[1]!, rel: "where", value: sits[2]!, one: true });
  const weigh = /^I\s+(?:now\s+)?weigh\s+(\d{2,3}(?:\.\d)?(?:\s*(?:lbs?|pounds|kg|kilos))?)$/i.exec(t);
  if (weigh) return made({ about: "weight", rel: "is", value: weigh[1]!, one: true });
  const food = SAID[0]!.re.exec(t) ?? SAID[0]!.re.exec(text), eq = food ? null : EQUALS.exec(t);
  if (eq && HAS_ANSWER.test(eq[1]!) && !NOT_WHO.test(eq[1]!.trim()) && !FOR_NOW.test(eq[2]!)) {
    const yearly = YEARLY.test(eq[1]!), code = CODE_LIKE.test(eq[2]!) || /\bhours$/i.test(eq[1]!);
    if (yearly || code || !timed(eq[2]!, today)) return made({ about: eq[1]!, rel: yearly ? "born" : "is", value: eq[2]!, one: true });
  }
  // Something about somebody, or about him, with no day on it: "Ryan plays Friday" is about Friday.
  for (const s of SAID) {
    const m = s.re.exec(t) ?? s.re.exec(text);
    if (!m || (NOT_WHO.test(m[1]!) && m[1] !== "I") || (timed(m[2]!, today) && !(s.rel === "likes" && /^(?:mon|tues|wednes|thurs|fri|satur|sun)days$|^(?:mornings|afternoons|evenings|nights|weekends)$/i.test(m[2]!.trim())))) continue;
    const mine = /^i$/i.test(m[1]!);
    return { ...made({ about: mine ? "me" : m[1]!, rel: s.rel, value: m[2]!, one: s.one }), ...(mine ? { self: s.rel === "works" || s.rel === "lives" ? "routine" as const : "values" as const } : {}) };
  }
  // "I like Fridays", "I love that new gym": what he likes, unless it has a day of its own on it ("I love practice tomorrow").
  const likes = /^i\s+(?:like|love|enjoy|dislike|hate|prefer|can['\u2019]?t stand)\s+(?!(?:to|that|it|this|you|them|him|her)\b)(.+)$/i.exec(t);
  if (likes && !passing(t) && (!timed(likes[1]!, today) || /^(?:mon|tues|wednes|thurs|fri|satur|sun)days$/i.test(likes[1]!.trim()))) return { text, about: "me", rel: "self", value: t, one: false, self: "values" };
  // What he says of himself, in the shapes the capture box already keeps (paste/selfFact.ts). "My back is sore" is today, not him.
  const own = selfFact(t), my = /^my\s+\w+(?:\s+\w+)?\s+(?:is|are)\s+(.+)$/i.exec(t);
  if (own && !(my && FOR_NOW.test(my[1]!)) && !(my && timed(my[1]!, today))) return { text, about: "me", rel: "self", value: t, one: false, self: own.category };
  // He said to remember it. Whatever it is, it is kept.
  return told && !/^(?:to|remember\s+(?:to|when|how|if|the time))\s/i.test(t) ? { text, about: t, rel: "self", value: t, one: false } : null;
}

export interface Kept { id: string; of: "strand" | "memory"; text: string; /** The day it was last said. */ at: string; /** Something he goes by ("never before 10"). */ rule?: true }
const same = (a: string, b: string): boolean => { const x = [...meaning(a)].sort(), y = [...meaning(b)].sort(); return x.length > 0 && x.length === y.length && x.every((w, i) => w === y[i]); };
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** What the app holds already that this is about: `same` when it says just this, `was` when it takes that one's place. */
export function meets(f: Fact, held: readonly Kept[], today: string): { same?: Kept; was?: Kept } {
  const twin = held.find((k) => plain(k.text) === plain(f.text));
  if (twin) return { same: twin };
  if (!f.one) return {};
  const old = held.map((k) => ({ k, was: readFact(k.text, today) })).filter((x) => x.was?.one && (x.was.rel === f.rel || (x.was.rel === "born" && f.rel === "is")) && same(x.was.about, f.about)).sort((a, b) => b.k.at.localeCompare(a.k.at))[0];
  return old ? (plain(old.was!.value) === plain(f.value) ? { same: old.k } : { was: old.k }) : {};
}

/** The newest word on each thing, newest first. Two records on one thing can only be left by two phones that could not see each other. */
export function standing(held: readonly Kept[], today: string): Kept[] {
  const seen: Fact[] = [];
  return [...held].sort((a, b) => b.at.localeCompare(a.at)).filter((k) => {
    const f = readFact(k.text, today);
    if (!f?.one) return true;
    if (seen.some((x) => x.rel === f.rel && same(x.about, f.about))) return false;
    seen.push(f);
    return true;
  });
}

/** How the newer one is kept. "New gate code is 99" and "the gate code changed to 99" are about the change; what is kept says how it is. */
export function newWords(f: Fact, was: string, today: string): string {
  const old = readFact(was, today), at = old && (old.rel === "is" || old.rel === "born") ? was.toLowerCase().lastIndexOf(old.value.toLowerCase()) : -1;
  return at >= 0 && /^(?:(?:the|my|our)\s+)?new\b|\b(?:changed to|is now|are now)\b/i.test(f.text) ? was.slice(0, at) + f.value : f.text;
}

/** "No, it's 5512", said about a fact: the same sentence with the new answer in it. Null: it does not put that one right. */
export function putRight(said: string, held: string, today: string): string | null {
  const m = /^(?:(?:no|nope|actually|sorry|wait|oh|wrong|not anymore|correction)\b[,.:\s]*)*(?:(?:it|that|they|he|she)(?:['\u2019]s|\s+(?:is|was|should be|changed to))|i meant|make (?:it|that)|change (?:it|that) to|now)?\s*(?:now\s+)?(.+?)(?:\s+now)?[.!\s]*$/i.exec(said.trim());
  const f = readFact(held, today), again = f && m?.[1] ? readFact(m[1], today) : null;
  // "Actually lessons are $70 an hour": the whole of it said again, so only what it is now takes the place of what it was.
  // And "no, $70" about "$60 an hour" is still by the hour.
  const only = (again && f && plain(again.about) === plain(f.about) && again.rel === f.rel ? again.value : m?.[1])?.trim(), per = f && only && /^\$\s?\d[\d,.]*$/.test(only) ? /^\$\s?\d[\d,.]*(\s+(?:an?|per|each|for|apiece)\b.*)$/i.exec(f.value)?.[1] ?? "" : "";
  const now = only && only + per;
  if (!now || !f || now.length > 80 || looksLikeQuestion(now) || !/^(?:no|nope|actually|sorry|wait|oh|wrong|not anymore|correction|it|that|i meant|make|change|he|she|they)\b/i.test(said.trim())) return null;
  if (f.rel === "self") return null;
  // A code is put right by a code, a place by a place: anything else he says is about something else.
  if (f.rel === "is" && CODE_LIKE.test(f.value) !== CODE_LIKE.test(now)) return null;
  if (f.rel === "where" && !new RegExp(`^${SPOT}\\b`, "i").test(now)) return null;
  if (f.rel !== "is" && f.rel !== "where" && f.rel !== "born") return null;
  const at = held.toLowerCase().lastIndexOf(f.value.toLowerCase());
  return at < 0 || plain(now) === plain(f.value) ? null : held.slice(0, at) + now;
}

/** A number that counts or prices something: not a day, an hour, a year or a name with a number in it ("9U"). */
const COUNTED = /(?<![\w:/.,$-])\$?\s?\d[\d,]*(?:\.\d{1,2})?(?![\w:/%-]|\.\d|\s*(?:am|pm|a\.m|p\.m|o['\u2019]?clock)\b)/gi, IN_WORDS = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty)\b/gi;
const NEW_NUMBER = /^(?:(?:no|nope|actually|sorry|wait|oh|ok|okay|yeah|and|so|let['\u2019]?s|can\s+(?:we|you)|we\s+should|please|just)\b[,.:\s]*)*(?:(?:bump|change|raise|lower|move|drop|cut|switch|update|push|set|make|put|take|increase|decrease|bring|turn)\s+(?:it|that|this|the\s+(?:number|cap|limit|max|maximum|price|rate|fee|total|count))\s+(?:(?:up|down|back)\s+)?(?:(?:to|at)\s+)?|(?:it|that)(?:['\u2019]s|\s+is|\s+should\s+be|\s+was)\s+(?:now\s+)?)(\$?\s?\d[\d,]*(?:\.\d{1,2})?)(?:\s+(?:now|instead|people|kids|players|guys|dollars|bucks|from\s+now\s+on))*[.!\s]*$/i;
/** "No, 14", "actually 14": the new one and nothing else, behind a word that says the old one was wrong. */
const ONLY_NUMBER = /^(?:(?:no|nope|actually|sorry|wait|make\s+that|i\s+me(?:an|ant))\b[,.:\s]*)+(\$?\s?\d[\d,]*(?:\.\d{1,2})?)(?:\s+(?:now|instead|people|kids|players|guys|dollars|bucks))*[.!\s]*$/i;
/** "Bump it to 13", "make it $50", said about something he has just been read with one number in it: the same words, with the new number. */
export function numberPutRight(said: string, held: string): string | null {
  const to = (NEW_NUMBER.exec(said.trim()) ?? ONLY_NUMBER.exec(said.trim()))?.[1]?.replace(/\s/g, "");
  if (!to) return null;
  const there = [...held.matchAll(COUNTED)].filter((m) => !/^\s?(?:19|20)\d\d$/.test(m[0])), at = there.length ? there : [...held.matchAll(IN_WORDS)];
  if (at.length !== 1) return null;
  const was = at[0]![0], lead = /^\s/.exec(was)?.[0] ?? "", now = lead + (/\$/.test(was) && !/^\$/.test(to) ? `$${to}` : to);
  return now.trim() === was.trim() ? null : held.slice(0, at[0]!.index) + now + held.slice(at[0]!.index! + was.length);
}

/** "Forget the gate code", "that's not true anymore": what he wants gone. "" means the one just talked about. */
export function readForget(raw: string): string | null {
  const t = raw.trim().replace(/[.!\s]+$/, "");
  const m = /^(?:please\s+|you can\s+|just\s+)*(?:forget|stop remembering|un-?remember|don['\u2019]?t remember)\s+(?:about\s+|that\s+(?=\S+\s)|what i (?:said|told you)\s+about\s+|everything about\s+)?(.+)$/i.exec(t);
  if (m) return /^(?:it|that|this|about it|that one)$/i.test(m[1]!) ? "" : /^(?:to|it all|everything)\b/i.test(m[1]!) ? null : strip(m[1]!);
  return /^(?:(?:no|nope)[,\s]+)?(?:that|it)(?:['\u2019]s|\s+is|\s+isn['\u2019]?t)\s+(?:not\s+)?(?:true|right|the case)\s+(?:anymore|any more|now)$/i.test(t) ? "" : null;
}

/** The ones his words name, best first. */
export function factsNamed(words: string, held: readonly Kept[]): Kept[] {
  const q = meaning(words);
  if (!q.length) return [];
  const has = held.map((k) => { const m = meaning(k.text); return { k, n: q.filter((w) => m.some((x) => x === w || (w.length > 3 && x.length > 3 && (x.startsWith(w) || w.startsWith(x))))).length }; });
  return has.filter((x) => x.n === q.length).map((x) => x.k);
}
