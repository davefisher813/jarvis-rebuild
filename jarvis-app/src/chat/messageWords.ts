// A MESSAGE TO SOMEBODY, IN HIS WORDS (Dave's battery, 26 December 2026: "text marco im running late", "email coach the new time"). Who it is to,
// how, and what it says. When he gives the words themselves they are the message. When he gives only what it is about, that is said as `about`
// and the caller works out the words or asks the AI for them. "Email Josh about Friday" with neither is a thing to do, and is not claimed here.
//
// Nothing in the conversation sends: what this reads ends as a draft he sends himself (the chat's hands, 24 October 2026). Pure.
import { titleCase } from "../shared/casing";
import type { Person } from "../people/types";
import { namePatterns } from "../people/mentions";

export interface MessageAsk {
  medium: "text" | "email";
  /** Everybody the words before the message could name. None: the name as he said it, with nobody saved under it. */
  people: Person[];
  /** The name as he said it. */
  to: string;
  /** The words themselves, ready to send. */
  body?: string;
  /** What it is about, when he did not say the words. */
  about?: string;
  /** "Draft an email to ...": asked for as writing, never a thing to do later. */
  write?: true;
}

const POLITE = /^(?:(?:hey|ok|okay)[,\s]+)?(?:(?:haigen|jarvis)[,\s]+)?(?:(?:can|could|would|will)\s+(?:you|u)\s+(?:please\s+)?|please\s+|i\s+need\s+(?:you\s+)?to\s+|go\s+ahead\s+and\s+)*/i;
const OPENS = /^(?:(?:send|shoot|write|draft|drop)\s+(?:an?\s+)?(quick\s+)?(text|email|message|note)\s+(?:to\s+)?|(?:(send|shoot)\s+)|(text|email|message|tell|ping|let|msg)\s+|(reply|respond|write back|get back|answer)\s+(?:back\s+)?(?:to\s+)?|(ask)\s+)(.+)$/i;
const SAYS = /^(?:that|with|w\/|saying|(?:(?:and|to|then) )?(?:just )?(?:to )?say|(?:(?:and|to|then) )?(?:just )?(?:tell|let) (?:him|her|them)(?: know)?(?: that)?|know that|know|:|-)\s*[,:]?\s*(.+)$/i;
/** What was moved or called off a moment ago, named and not said: "the new time", "about the time change", "with the update". */
const WHAT_CHANGED = /^(?:(?:about|re|regarding|with|w\/|on|of|that there(?:['\u2019]?s|\s+is|\s+was))\s+)?(?:(?:the|a|this|our)\s+)?((?:new|updated|changed)\s+(?:time|day|date|place|schedule)|(?:(?:time|day|date|schedule|practice|game)\s+)?change|update|move|switch|cancell?ation)(?:\s+(?:in|of|to|for)\s+(?:the\s+)?(?:time|day|date|schedule|practice|game))?[.!]*$/i;
/** What follows the name reads as words said to somebody, not as a subject. */
const CLAUSE = /^(?:i|i'?m|im|i'?ll|i'?ve|ill|ive|we|we'?re|we'?ll|it'?s|its|he|she|they|you|can you|could you|are you|do you|did you|is|are|sorry|my\s+(?:bad|fault|apologies)|happy|thanks|thank you|on my way|omw|running|be there|see you|call me|yes|yeah|no|ok|okay|good|great|practice|the .+? (?:is|are|was|will|has|starts|moved|got)|.+? (?:is|are|was|were|will|has|have|starts|moved|got|can't|cant|won't|comes|goes|begins|opens|closes|ends|looks|works|needs|wants|made|came|went|said|says|didn't|doesn't|don't|should|could|might)\b)/i;
/** "Send Marco a text that I'm late", "shoot coach an email about the time change", "give Kim a text": who it is for stands before what it is. */
const TO_FIRST = /^(send|shoot|write|draft|drop|give|fire off|fire)\s+(?!(?:an?|the|this|that|it|me|us|out|over|off)\b)(\S+(?:\s+(?!(?:an?|the)\b)\S+){0,3}?)\s+an?\s+(quick\s+|short\s+|little\s+)?(text|e-?mail|message|note|msg)\b[\s,:]*(.*)$/i;
/** "Let coach know the new time by email", "tell Marco by text I'm late": how it goes is said apart from the words. */
const BY_WAY = /\s+(?:by|via|over|through|in|with)\s+(?:an?\s+)?(text|e-?mail)(?:\s+message)?(?=\s*[.!]*$|\s*[,:])/i;
/** The words of `raw` in the one order the rest of this reads: how, who, and what it says. */
function ordered(raw: string): string {
  let t = raw;
  const way = /^(?:let|tell|ask|remind|message|ping|notify|inform)\b/i.test(t) ? BY_WAY.exec(t) : null;
  if (way) { const m = /^(?:let\s+(.+?)\s+know|(?:tell|message|ping|notify|inform)\s+(\S+(?:\s+[A-Z]\S*)?))\b\s*(.*)$/i.exec(t.replace(BY_WAY, "")); if (m) return `${/^e/i.test(way[1]!) ? "email" : "text"} ${(m[1] ?? m[2])!} ${m[3]!}`.trim(); }
  const f = TO_FIRST.exec(t);
  if (f) t = `${/^(?:write|draft)$/i.test(f[1]!) ? f[1] : "send"} a ${f[3] ?? ""}${f[4]!.replace(/^msg$/i, "message")} to ${f[2]} ${f[5]}`.replace(/\s{2,}/g, " ").trim();
  return t;
}
/** People he has under no name: the parents, my wife, everyone. The words are written, and he picks who they go to in Messages. */
const GROUP = /^((?:(?:all\s+(?:of\s+)?)?(?:the|my|our)\s+|all\s+(?:of\s+)?)?(?:(?:other|new|whole|entire|team|soccer|football|basketball|baseball|school)\s+)?(?:parents?|team|players?|famil(?:y|ies)|coach(?:es)?|staff|guys|girls|boys|kids|group(?:\s+chat)?|crew|class|squad|board|committee|volunteers?|neighbou?rs?|tenants?|landlord|wife|husband|partner|girlfriend|boyfriend|fianc[e\u00e9]e?|mom|mum|dad|mother|father|brothers?|sisters?|sons?|daughters?|grandma|grandpa|boss|assistant|accountant|lawyer|doctor|dentist|teachers?|roommates?|babysitter|nanny|cleaner|plumber|electrician|contractor|mechanic|barber|agent|manager|clients?|customers?)|everyone|everybody)\b\s*(.*)$/i;
/** "Remind Kim to bring the ball bag": said to Kim. With a day right after the name it is a thing for him to do that day. */
const REMIND_THEM = /^remind\s+(?!me\b|us\b|myself\b)(.+?)\s+(to|about|that|of)\s+(\S.*)$/i;
const NOT_NAMES = /^(?:me|us|myself|everyone|everybody|all|the team|team|it|that|this|him|her|them|a|an|the)\b/i;

/** "im running late" as he would send it. */
export function asSent(words: string): string {
  let t = words.trim().replace(/^["“]|["”]$/g, "").replace(/\s+/g, " ")
    .replace(/\bi\b/g, "I").replace(/\bi'?m\b/gi, "I'm").replace(/\b(?:i'll|ill)\b(?=\s+(?:be|call|see|send|get|have|do|bring|text|let|meet|pick|take|try|need|come|go))/gi, "I'll").replace(/\bi'?ve\b/gi, "I've")
    .replace(/\bcant\b/gi, "can't").replace(/\bwont\b/gi, "won't").replace(/\bdont\b/gi, "don't");
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(t) ? t : t + (/^(?:can|could|would|are|do|did|is|what|when|where|who|how|will)\b/i.test(t) ? "?" : ".");
}

const DAY_WORD = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|i)\b/i;
const YOUR = (s: string) => s.replace(/\bher\b(?=\s+(?:up|down|at|on|in|to|for|about|back|off|out|over|there|here|later|soon|so|too|today|tonight|tomorrow|and|or|when|if|that|by|before|after|with|again|asap|know|the|a|an|my|our|some|all|this|next)\b|\s*[.,!?]|\s*$)/gi, "you").replace(/\b(?:her|his)\b/gi, "your").replace(/\bhim\b/gi, "you");
const plainVerb = (v: string) => ({ has: "have", does: "do", goes: "go", is: "are", was: "were" } as Record<string, string>)[v] ?? (/(?:ss|sh|ch|x|z)es$/.test(v) ? v.slice(0, -2) : /[^su]s$/.test(v) ? v.slice(0, -1) : v);
/** "I'll pick her up at 5", said to Kim, is "I'll pick you up at 5", and "she can come at 5" is "you can come at 5". Only what is plainly about them:
 *  said by him, or with them as the one doing it, and nobody else named. */
export function facing(words: string, many: boolean): string {
  const t = words.trim(), rest = t.split(/\s+/).slice(1);
  if (rest.some((w) => /^[A-Z][a-z]/.test(w) && !DAY_WORD.test(w)) || /\b(?:said|says|told)\b/i.test(t)) return words;
  const they = many ? "he|she|they" : "he|she", led = new RegExp(`^(${they})(['\u2019](?:s|re|ll|d|ve))?\\b\\s*(\\S*)(.*)$`, "i").exec(t);
  const turn = (s: string) => (many ? YOUR(s).replace(/\bthem\b/gi, "you").replace(/\btheir\b/gi, "your") : YOUR(s));
  if (led) {
    const own = led[2] ? led[2].replace(/^(['\u2019])s$/, "$1re") : "", verb = own ? led[3]! : /^(?:always|never|also|still|really|just|only|already)$/i.test(led[3]!) ? led[3]! : plainVerb(led[3]!.toLowerCase());
    return `you${own} ${verb}${turn(led[4]!)}`.replace(/\b(isn|wasn)(['\u2019]t)\b/i, (_m, v: string, n: string) => `${/^i/i.test(v) ? "aren" : "weren"}${n}`).replace(/\bdoesn(['\u2019]t)\b/i, "don$1");
  }
  // "Text Kim is she still coming" asks her, and "his check is ready" is about the one it is sent to.
  const asked = new RegExp(`^(is|are|was|were|does|do|did|can|could|will|would|has|have)\\s+(?:${they})\\b(.*)$`, "i").exec(t);
  if (asked) return `${({ is: "are", was: "were", does: "do", has: "have" } as Record<string, string>)[asked[1]!.toLowerCase()] ?? asked[1]!.toLowerCase()} you${turn(asked[2]!)}`;
  const whose = new RegExp(`^(?:his|her${many ? "|their" : ""})\\s+(?=\\S)`, "i");
  if (whose.test(t)) return `your ${turn(t.replace(whose, ""))}`;
  return /^(?:i|we|i['\u2019]|im\b|ill\b|ive\b|thanks|thank|happy|sorry)/i.test(t) ? turn(t) : words;
}

/** The people `words` opens with the name of, and what is left after the name. The longest name wins; a first name fits everyone who has it. */
function opensWith(words: string, people: readonly Person[]): { people: Person[]; to: string; rest: string } | null {
  const toks = words.split(/\s+/);
  for (let n = Math.min(4, toks.length); n > 0; n--) {
    const said = toks.slice(0, n).join(" ").replace(/[,:]$/, "").replace(/['\u2019]s$/, "").replace(/^(?:my|the)\s+/i, ""), low = said.toLowerCase();
    if (!low) continue;
    const hits = people.filter((p) => [p.data.name, ...(p.data.aliases ?? [])].some((a) => a.toLowerCase() === low) || (n === 1 && namePatterns(p.data.name).some((re) => re.test(said)))
      || (p.data.relationship ?? "").toLowerCase() === low || (p.data.roles ?? []).some((r) => (typeof r === "string" ? r : r.role).toLowerCase() === low));
    if (hits.length) return { people: hits, to: said, rest: toks.slice(n).join(" ") };
  }
  return null;
}

/** What he says when the same words go to more than one of them. */
const TO_EACH = /^((?:please\s+|(?:can|could)\s+you\s+)*(?:(?:send|shoot|write|draft)\s+(?:an?\s+)?(?:quick\s+)?(?:text|e-?mail|message|note)\s+to|text|e-?mail|message|tell|ask|let|remind|msg|ping|notify|invite))\s+(?:both\s+)?(\S.*)$/i;
/** A capital that starts what he says, and is nobody's name. */
const NO_NAME = /^(?:I|We|My|The|Our|It|He|She|They|You|Your|That|This|There|If|When|What|Where|Who|How|Why|Can|Could|Will|Would|Is|Are|Do|Does|Did|Please|Sorry|Thanks|Thank|Happy|Yes|No|Ok|Okay|Practice|Game|To|About|(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day|January|February|March|April|May|June|July|August|September|October|November|December)\b/;
/** "TEXT MARCO AND KIM I'M RUNNING LATE" goes to each of them, and each has a message of his own to look at before it goes: the same line, once for each name.
 *  It was one text to Marco that opened on "And Kim". Null: it is for one of them, or it holds no words to send ("email Marco and Kim about Friday"). */
export function toEach(line: string, people: readonly Person[]): string[] | null {
  const m = TO_EACH.exec(line.trim());
  if (!m) return null;
  const who: string[] = [];
  let left = m[2]!, words = left;
  while (who.length < 9) {
    const hit = opensWith(left, people), plain = hit ? null : /^[A-Z][\w'\u2019.-]*(?=[\s,]|$)/.exec(left)?.[0] ?? null;
    const name = hit ? left.slice(0, left.length - hit.rest.length).trim() : plain && !NO_NAME.test(plain) ? plain : null;
    // "Marco's mom" is not Marco.
    if (!name || /['\u2019]s$/i.test(name)) break;
    who.push(name.replace(/,$/, ""));
    words = (/,$/.test(name) ? ", " : "") + (hit ? hit.rest : left.slice(name.length).trimStart());
    const next = /^(?:\s*,\s*(?:(?:and|&)\s+)?|(?:and|plus|&)\s+)(\S.*)$/i.exec(words);
    if (!next) break;
    left = next[1]!;
  }
  words = words.replace(/^[\s,]+/, "");
  if (who.length < 2 || !words) return null;
  const lines = who.map((n) => `${m[1]!} ${n} ${words}`);
  return lines.every((l) => !!readMessage(l, people)?.body) ? lines : null;
}

/** What goes with "you" is not what goes with "he": "what he wants to eat" is "what you want to eat", "where he is" is "where you are", and "if it works for him" is
 *  for the one it is said to (2 January 2027: "Can you let me know what you wants to eat?" was put in front of him to send). */
const MID = "(?:(?:still|really|actually|even|ever|always|usually|normally|also|just|only|already|never|probably)\\s+)*", HE_DOES = new RegExp(`\\b(?:he|she)\\s+(${MID})([a-z]+(?:['\u2019]t)?)\\b`, "gi"), HE_IS = /\b(?:he|she|they)(?:\s+(?:is|are)|['\u2019](?:s|re))(?=\s*$)/gi;
const WITH_YOU: Record<string, string> = { has: "have", does: "do", was: "were", goes: "go", hasnt: "haven't", doesnt: "don't", wasnt: "weren't", isnt: "aren't" };
const withYou = (verb: string): string => WITH_YOU[verb.toLowerCase().replace(/['\u2019]/, "")] ?? (/^(?:is|his|this|us|as|yes|always|perhaps|sometimes|plus)$/i.test(verb) || /ss$/i.test(verb) || !/s$/i.test(verb) ? verb : /(?:ss|sh|ch|x|zz|o)es$/i.test(verb) ? verb.slice(0, -2) : /[^aeiou]ies$/i.test(verb) ? `${verb.slice(0, -3)}y` : verb.slice(0, -1));
const toTheirFace = (s: string, all_: string): string => s.replace(HE_IS, "you are").replace(HE_DOES, (all, mid: string, verb: string) => (/^is$/i.test(verb) ? all : `you ${mid}${withYou(verb)}`))
  .replace(new RegExp(`\\b(for|with|by)\\s+(?:${/\bhe\b/i.test(all_) ? "him" : /\bshe\b/i.test(all_) ? "her" : "him|her|them"})(?=\\s*$|[,.?!])`, "gi"), "$1 you");

/** "If she can do 6 instead", turned to face them: "Can you do 6 instead?". What cannot be turned cleanly keeps its own words behind "Can you let me
 *  know". "About the trip" is something to bring up, not words to send, so it is not claimed. */
export function askedOf(rest: string): string | null {
  const t = rest.trim().replace(/[.!?]+$/, ""), you = (s: string) => toTheirFace(s, t).replace(/\b(?:he|she|they)(?:'s|\u2019s| is| are|'re|\u2019re)\b/gi, "you're").replace(/\b(?:he|she|they)\b/gi, "you").replace(/\b(?:his|their|her(?=\s+[a-z]))\b/gi, "your");
  const to = /^to\s+(?!me\b)(.+)$/i.exec(t);
  if (to) return asSent(`can you ${you(to[1]!)}`);
  const m = /^(?:if|whether)\s+(?:or not\s+)?(.+)$/i.exec(t);
  if (m) {
    const can = /^(?:he|she|they)\s+(can|could|will|would)\s+(?:still\s+)?(.+)$/i.exec(m[1]!);
    if (can) return asSent(`${can[1]!.toLowerCase()} you ${you(can[2]!)}`);
    const is = /^(?:he|she|they)(?:\s+(?:is|are)|['\u2019](?:s|re))\s+(.+)$/i.exec(m[1]!);
    if (is) return asSent(`are you ${you(is[1]!)}`);
    const want = /^(?:he|she|they)\s+(want|need|like|have)s?\s+(?!(?:been|seen|done|gone|had|got|sent|heard|made)\b)(.+)$/i.exec(m[1]!) ?? /^(?:he|she|they)\s+(ha)s\s+(?!(?:been|seen|done|gone|had|got|sent|heard|made)\b|\w+ed\b)(.+)$/i.exec(m[1]!);
    if (want) return asSent(`do you ${want[1]!.toLowerCase() === "ha" ? "have" : want[1]!.toLowerCase()} ${you(want[2]!)}`);
    const plain = /^((?:the|my|our)?\s*[a-z][\w'\u2019 -]*?)\s+(is|are)\s+(.+)$/i.exec(m[1]!);
    if (plain && !/^(?:it|that|this|there)\b/i.test(plain[1]!.trim())) return asSent(`${plain[2]!.toLowerCase()} ${plain[1]!.trim()} ${you(plain[3]!)}`);
    return asSent(`can you let me know if ${you(m[1]!)}`).replace(/\.$/, "?");
  }
  return /^(?:when|what|where|who|how|why|which)\b/i.test(t) ? asSent(`can you let me know ${you(t)}`).replace(/\.$/, "?") : null;
}

/** `changed`: something of his was moved or called off a moment ago, so "the new time" has an answer. */
/** "Invite Kim to dinner tomorrow": a message to Kim, asking. */
const INVITE = /^(?:please\s+|can you\s+|could you\s+)*invite\s+(.+?)\s+(?:to|over\s+for|for)\s+(.+?)[.!]*$/i;
const invited = (raw: string): string => { const m = INVITE.exec(raw.trim()); return m && !/\b(?:event|calendar|practice group)\b/i.test(m[2]!) ? `text ${m[1]} do you want to come to ${m[2]}?` : raw; };
/** "Email Greg when is the bracket coming out. keep it short", "text Kim I'm late, make it nice": how it is to be said, and no part of what is said. */
const HOW_SAID = /(?<=\S)\s*(?:[,.;!?]+|\s(?:and|but|just))\s*(?:(?:and|but|just|please|try\s+to)\s+)*(?:(?:keep|make|have)\s+(?:it|that|this)(?:\s+(?:all|sound|sounding|super|really|very|pretty|real|a\s+(?:little|bit)(?:\s+bit)?|kind\s+of|kinda))*\s+(?:short|quick|brief|simple|nice|friendly|polite|professional|formal|casual|light|warm|sweet|firm|funny|direct|to\s+the\s+point|upbeat|positive|respectful|low\s+key)(?:(?:\s+and\s+|\s*,\s*)(?:short|quick|brief|simple|sweet|nice|friendly|polite|professional|casual|light|warm|firm|direct|to\s+the\s+point))*|(?:be|sound)\s+(?:nice|friendly|polite|professional|brief|quick|firm|casual)(?:\s+about\s+it)?|short\s+and\s+sweet|nothing\s+(?:long|fancy|crazy)|(?:one|a|two)\s+(?:line|sentence|sentences|lines)(?:\s+is\s+fine)?)\s*[.!]*$/i;
/** "Tell Kim if I'm late", "text Kim when I get there": the same. "When I'm free" is a thing to tell her, and his calendar has it. */
const WHEN_I = /^(?:if|once|when|whenever|unless|as\s+soon\s+as)\s+(?:i|we)(?:['\u2019](?:m|re)|\s+(?:am|are|get|leave|finish|see|hear|know|go|don['\u2019]?t|can['\u2019]?t|have\s+to|need\s+to|land|arrive))\b(?!.*\b(?:free|available|open|around)\b)[^,;.?!]*[.!]*$/i;
/** "If she can come Saturday", said of a text to her, is what to ask her. */
const IF_THEY = /^(?:if|whether)\s+(?:he|she|they)(?:\s+(?:can|could|will|would|wants?|needs?|likes?)|(?:['\u2019](?:s|re)|\s+is|\s+are)\s+(?:still\s+)?(?:coming|free|available|around|good|ok(?:ay)?|able|up\s+for|down))\b/i;
const ONLY_WHEN = /^(?:if|once|when|whenever|unless|as\s+soon\s+as)\s+(?!(?:he|she|they|you|we|i)\b|(?:he|she|they|you|we|i)['\u2019])(?:(?:the|my|our|a|an|his|her|their)\s+)?[\w'\u2019-]+(?:\s+[\w'\u2019-]+)*?\s+(?:is|are|gets?|goes|comes?|cancels?|calls?|says?|falls?|shows?|ends?|starts?|runs?|needs?|wants?|does(?:\s+not|n['\u2019]?t)?|do(?:\s+not|n['\u2019]?t)|is(?:\s+not|n['\u2019]?t)|has(?:\s+not|n['\u2019]?t)?|have)\b[^,;.?!]*[.!]*$/i;
export function readMessage(raw_: string, people: readonly Person[], o: { changed?: boolean } = {}): MessageAsk | null {
  const raw = invited(/^\s*(?:(?:please|can\s+you|could\s+you)\s+)*(?:text|email|message|tell|send|write|draft|shoot|reply|let)\b/i.test(raw_) ? raw_.replace(HOW_SAID, "") : raw_);
  const t_ = raw.trim().replace(/\s+/g, " ").replace(POLITE, ""), nudge = REMIND_THEM.exec(t_), called = nudge ? nudge[1]!.replace(/^(?:the|my|our)\s+/i, "") : "";
  if (nudge && (called.split(/\s+/).length > 3 || !(GROUP.exec(nudge[1]!)?.[2] === "" || opensWith(nudge[1]!, people)?.rest === ""))) return null;
  const t = nudge ? `tell ${nudge[1]} just a reminder ${nudge[2]!.toLowerCase()} ${nudge[3]}` : ordered(t_);
  if (t.length > 1200 || /\?\s*$/.test(t) && !/^(?:text|email|message|tell|send)\b/i.test(t)) return null;
  const m = OPENS.exec(t);
  if (!m) return null;
  const kind = (m[2] ?? m[4] ?? "").toLowerCase(), reply = !!m[5], write = !!m[2] && /^(?:write|draft)\b/i.test(t);
  const asks = !!m[6], after = m[7]!.trim().replace(reply ? /['\u2019]s\s+(?:last\s+)?(?:e-?mail|text|message|note)\b/i : /$^/, "");
  const who = opensWith(after, people), group = who ? null : GROUP.exec(after);
  if (!group && NOT_NAMES.test(after)) return null;
  let to = who?.to ?? group?.[1] ?? "", rest = who?.rest ?? group?.[2] ?? "";
  if (!who && !group) {
    // Nobody saved under it: the name is what stands before the words themselves.
    // "Text Steve I'm running late": the second capital is his last name only when it is not the start of what is said.
    // "Email mike delgado, tell him practice moved to 7": his whole name stands in front of the comma.
    const cut = /^([A-Za-z][\w'\u2019-]*(?:\s+[A-Za-z][\w'\u2019-]*)?),\s+((?:(?:and|then)\s+)?(?:tell|let|say|ask)\b.+)$/.exec(after) ?? /^([A-Za-z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+(.+)$/.exec(after), two = cut && /^(\S+)\s+(\S+)$/.exec(cut[1]!);
    if (!cut) return null;
    if (two && NO_NAME.test(two[2]!)) { to = two[1]!; rest = `${two[2]!} ${cut[2]!}`; } else { to = cut[1]!; rest = cut[2]!; }
  }
  rest = rest.trim().replace(/^[,:]\s*/, "").replace(reply ? /^by\s+(?:text|e-?mail)\s*/i : /$^/, "");
  // "Text Marco if practice gets cancelled" says when, and not one word of what to say: it is a thing to do then, and not a text that reads "If practice gets cancelled".
  // "Text Kim if she can come" is what to ask her.
  if (kind && kind !== "let" && !write && (ONLY_WHEN.test(rest) || WHEN_I.test(rest))) return null;
  // A reply goes the way they can be reached: by email where there is an address, unless he says text.
  const medium: MessageAsk["medium"] = kind === "email" || (reply && !/\btext\b/i.test(t) && (who?.people ?? []).some((p) => p.data.email)) ? "email" : "text";
  // "The parents" stands in the middle of what is said about it: Text the Parents.
  const name = group ? titleCase(`to ${to.trim()}`).replace(/^To\s+/, "") : titleCase(to);
  const whether = kind && kind !== "let" && !write && IF_THEY.test(rest) ? askedOf(rest) : null;
  if (whether) return { medium, people: who?.people ?? [], to: name, body: whether };
  if (asks) { const q = askedOf(rest); return q ? { medium: (who?.people ?? []).some((p) => p.data.phone) || !(who?.people ?? []).some((p) => p.data.email) ? "text" : "email", people: who?.people ?? [], to: name, body: q } : null; }
  if (reply && !rest) return who ? { medium, people: who.people, to: titleCase(to), write: true } : null;
  // "Text Marco to bring the cones" is said to Marco. "Text Marco to confirm" is what the text is for, and that is his to do.
  const order = /^to\s+(?!(?:confirm|ask|say|see|check|thank|invite|set|schedule|follow|let|get|find|make|discuss|talk|go|congratulate|apologi[sz]e|arrange|plan|coordinate|reschedule|cancel|remind|wish|explain|update|request)\b)/i.test(rest) ? askedOf(rest) : null;
  if (order && !/^(?:send|shoot|write|draft)$/i.test(t.split(/\s+/)[0]!)) return { medium, people: who?.people ?? [], to: name, body: order };
  const base = { medium, people: who?.people ?? [], to: name, ...(write ? { write: true as const } : {}) };
  const many = !!group && /(?:s|team|staff|group|chat|crew|class|squad|board|committee|everyone|everybody|people)$/i.test(to.trim()), sent = (words: string) => asSent(facing(words, many));
  // "Send Marco the invoice" is a thing he has to do: it is not a message.
  if (/^(?:send|shoot)\s/i.test(t) && !m[2]) return null;
  if (!rest) return write ? base : null;
  const said = SAYS.exec(rest);
  if (reply && !said && !CLAUSE.test(rest)) return null;
  // "Email coach and tell him the new time", "w/ the new time", "about the time change": what it is about, and the words are still to be written.
  const what = WHAT_CHANGED.exec(said?.[1] ?? rest);
  if (what) return o.changed || write ? { ...base, about: what[1]! } : null;
  if (said) return { ...base, body: sent(said[1]!) };
  if (/^(?:about|re|regarding)\s+/i.test(rest)) return write ? { ...base, about: rest.replace(/^(?:about|re|regarding)\s+/i, "") } : null;
  if (kind !== "let" && (CLAUSE.test(rest) || (kind === "tell" && !/^to\b/i.test(rest)))) return { ...base, body: sent(rest) };
  return write ? { ...base, about: rest } : null;
}
