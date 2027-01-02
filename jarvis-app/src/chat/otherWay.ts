// THE SAME THING, SAID ANOTHER WAY ROUND (27 December 2026). 255 new wordings of the battery's own lines were put to the chat by somebody who had never seen it.
// Most of what went wrong was one thing: he says WHAT first and what to do with it after ("need a flight to boston, book it"), the day first ("friday I need
// to pay the power bill"), or the reason first ("practice ran late so remind me to text coach"). "Gas Log It" was saved as what he bought.
//
// Each of those is put here in the one order every reader in the app already knows, once, after his shorthand is spelled out (spelled.ts) and before anything
// reads it. What he said stays in the conversation as he said it. A new way of saying an old thing goes HERE, as the shape of the sentence and never as one
// phrase. It decides nothing about what a line is. What fits no shape comes back as it was. Pure.
import { sureTask } from "../paste/deterministic";
import { isWhenOnly } from "../paste/remindWords";
import { normalizeSpoken } from "../paste/spoken";
import { PLACE as IN_LIST } from "./pointing";
import { BOUGHT } from "./spelled";

type Way = (t: string) => string | null;
/** "The first two are for Monday", "the second one is at 3 tomorrow": moved there. */
const PLACED = new RegExp(`^(?:(?:and|ok|okay|so|oh|also|then|actually|but)[,\\s]+)*(?:both\\s+of\\s+(?=the\\s))?(${IN_LIST})(?:['\u2019]s|['\u2019]re|\\s+(?:is|are|was|were|should\\s+be|needs?\\s+to\\s+be|ha(?:s|ve)\\s+to\\s+be|can\\s+be|goes?|go))(?:\\s+(?:all|both|actually|really|just|supposed\\s+to\\s+be))*(?:\\s+due)?(?:\\s+(?:for|on|by|at))?\\s+(\\S.*?)[.!]*$`, "i");
const placed: Way = (t) => { const m = PLACED.exec(t); return m && isWhenOnly(m[2]!) ? `move ${m[1]} to ${m[2]}` : null; };
const re = (...p: string[]) => new RegExp(p.join(""), "i");

/** What stands between two halves of a sentence, with or without a breath. */
const STOP = "(?:\\s*[,.;:!\\u2013-]+\\s*|\\s+)";
/** "So", "and", "please", "can you": said on the way to an order, and no part of it. */
const SO = "(?:(?:so|and|then|but|please|pls|now|just|also|ok|okay|you\\s+can|can\\s+you|could\\s+you|would\\s+you|will\\s+you|(?:i|we)\\s+(?:gotta|need\\s+to|have\\s+to|should|need\\s+you\\s+to)|gotta|(?:need|have)\\s+to|i(?:['\\u2019]m|\\s+am)?\\s+(?:gonna|going\\s+to)\\s+need\\s+you\\s+to|go\\s+ahead\\s+and|let['\\u2019]?s)[,\\s]+)*";
const END = "(?:\\s+(?:for\\s+(?:me|us)|please|pls|thanks|too|now))*[.!]*$";
const DAY = "(?:(?:this|next)\\s+)?(?:today|tonight|tomorrow|week|weekend|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\\s+(?:morning|afternoon|evening|night))?";
const IT = "(?:it|that|this|them|those|these)";
/** Said of something else, so it is no name for a thing. */
const CLAUSE = /\b(?:and|but|so)\s+(?:i|we|you|they|he|she|it)(?:['\u2019]\w+)?\b/i;
const POINTS = /^(?:it|that|this|them|those|these|he|she|they|there|here|what|when|where|who|how|why)\b/i;
const words = (s: string) => s.trim().split(/\s+/).length;
/** A clock written with no colon is one only where nothing else could be meant. */
const colon = (w: string) => w.trim().replace(/^(?:at\s+)?(\d{1,2})([0-5]\d)(?=$|\s)/i, (all, h: string, m: string) => (Number(h) >= 1 && Number(h) <= 12 ? `${h}:${m}` : all));
const clean = (s: string) => s.trim().replace(/[\s,.;:!-]+$/, "");
const DOES = "call text email pay buy book order send get pick drop finish do make write clean wash fix mow take bring schedule renew cancel return sign submit review check print mail set plan prep prepare water feed walk pack file move charge replace install register update post read study watch start build paint sort organize deposit cut fill turn tell ask meet train run lift stretch cook grab give show put".split(" ");
/** Things he does himself, and none that is a change to what the app keeps. */
const HIS_TO_DO = "call|text|email|pay|buy|order|send|get|pick\\s+up|drop\\s+off|give|ask|tell|bring|take|write|sign|submit|check|print|mail|set\\s+up|prep|pack|return|thank|follow\\s+up|invite|message|grab|order|water|feed|charge|order|talk\\s+to|meet|invoice|refund|book|let";
/** "Paying the electric" is to pay the electric. */
const STEM = new Map(DOES.map((v) => [/e$/.test(v) ? `${v.slice(0, -1)}ing` : /^(?:get|cut|put|set|plan|prep|drop|run|submit|cancel|grab)$/.test(v) && v !== "cancel" ? `${v}${v.at(-1)}ing` : `${v}ing`, v] as const));
const stem = (s: string) => s.replace(/^([a-z]+ing)\b/i, (g) => STEM.get(g.toLowerCase()) ?? g);

/** Somebody, by name or by what they are to him. */
const WHOM = "((?:my\\s+|the\\s+|our\\s+)?[A-Za-z][\\w'\\u2019-]*(?:\\s+(?!(?:is|are|was|were|and|or|that|this|so|to|for|from|has|have|needs?|wants?|gets|got|gonna|going|should|will|just|please|say|saying|tell|telling|let|a|an|the|my|on|in|at|about|with|when|what|if|i|we|he|she|they|it|not|also|too|now)\\b)[A-Za-z][\\w'\\u2019-]*)?)";

// ---- THE THING SAID FIRST ----

/** A name for something, standing in front: "my tasks", "everything I've got Friday", "that last change", "flight to Boston". No sentence about it. */
const HIS_THING = "(?:(?:all\\s+(?:of\\s+)?)?(?:my|the|that|those|these|this|our)\\s+(?:[\\w'\\u2019:-]+\\s*){1,5}?|(?:everything|all|anything|whatever)(?:\\s+(?:else|that|on|for|i(?:['\\u2019]ve)?|i\\s+have|got|have|going|planned|scheduled|booked|this|next|\\w+day|today|tonight|tomorrow|week|weekend|morning|afternoon|evening|my|the|list|calendar|schedule))*)";
const A_THING = "(?!(?:i|we|you|he|she|they|it|there|if|when|please|can|could|would|do|did|don['\\u2019]?t|add|call|text|email|tell|ask|buy|get|make|put|move|cancel|delete|remind|send|find|order|book|pay|log|save|note|no|yes|ok|okay|not|never|just|actually|so|and|but|hey|also|then|wait|oh|what|who|where|how|why|which)\\b)(?:[\\w'\\u2019-]+\\s+){0,5}?[\\w'\\u2019-]+";
/** Has a verb of its own, so it is told or asked and not a name: "the gate code is 4471". */
const SAYS = /\b(?:is|are|was|were|am|has|had|will|would|can|could|should|must|gotta|needs?|did|does|do|said|says|told|went|ran|came|got(?!\s*$)|moved|changed|cancell?ed)\b|\w['\u2019](?:s|re)\s+(?:(?:not|still|just|always|now)\s+)*(?:\w{2,}ing|gonna|been|broken|dead|out)\b/i;
const ON_IT_ = "(?:delete|remove|erase|clear|wipe|trash|scrap|cancel|call\\s+off|undo|reverse|revert|take\\s+back|move|push|bump|change|email|text|send|forward|show|read|open|pull\\s+up|bring\\s+up|find|look\\s+up|look\\s+at|book|reserve|order|reorder|buy|get|grab|pay|sign|print|fix|finish|help\\s+me\\s+(?:get\\s+)?(?:ready|prepped|prepared|set)?|prep\\s+me|get\\s+me\\s+(?:ready|prepped|prepared|set)|walk\\s+me\\s+through|run\\s+me\\s+through|tell\\s+me\\s+(?:about|what['\\u2019]?s\\s+in)|check\\s+on|make)";
const FIRST_IT = /\b(?:all\s+of\s+(?:it|them|those|that)|them\s+all|it\s+all|it|them|that(?!\s+(?:can|could|will|would|is|are|has|have|does|do|takes?|fits?|works?|opens?|i|we|you|he|she|they)\b)|those|these)\b(?!['\u2019])/i;
/** "My tasks, delete all of them", "that last change, undo it", "flight to Boston, book it", "tomorrow, help me get ready for it". */
const THING_THEN = re(`^(${HIS_THING})${STOP}${SO}(${ON_IT_}\\b.*)$`), NAMED_THEN = re(`^(${A_THING})\\s*[,:;]+\\s*${SO}(${ON_IT_}\\b.*)$`), DAY_THEN_IT = re(`^(${DAY})\\s*[,:;]?\\s+${SO}(${ON_IT_}\\b.*\\b(?:it|that)\\b.*)$`);
/** "My phone plan, find me a cheaper one", "baseballs, order some more". */
const ONE_OF = /\b(an?|another|some|more|a\s+few)((?:\s+(?:more|new|other|cheaper|better|faster|bigger|smaller|nicer|closer|good|decent))*)(?:\s+(?:one|ones|of\s+(?:those|them|it)))?(?=\s*$|\s+(?:for\s+me|please|too|today|tomorrow|now)\b)/i;
/** As it stands inside a line: "My tasks" was the first word of one. A name keeps its capital. */
const inside = (thing: string) => thing.replace(/^(?:My|The|That|This|Those|These|Our|All|Everything|Anything|Whatever|Tomorrow|Today|Tonight|In|On|At|For|From|About|Under)\b/, (w) => w.toLowerCase());
const points = (thing: string) => POINTS.test(thing) && words(thing) < 2;
const bare = (thing: string) => thing.replace(/^(?:my|the|our|that|this|those|these)\s+/i, "").trim();
const thingThen: Way = (t) => {
  if (/\?\s*$/.test(t) && !/^\S.*,\s*(?:can|could|would|will)\s+you\b/i.test(t)) return null;
  const m = THING_THEN.exec(t) ?? NAMED_THEN.exec(t) ?? DAY_THEN_IT.exec(t), thing = m && inside(clean(m[1]!)), rest = m && m[2]!.replace(/[?.!\s]+$/, "");
  if (!m || !thing || !rest || points(thing) || SAYS.test(thing.replace(/\b(?:i|we)(?:['\u2019]ve)?\s+(?:have|got|have\s+got)\b/gi, "")) || (isWhenOnly(thing) && !DAY_THEN_IT.test(t))) return null;
  const one = ONE_OF.exec(rest), it = FIRST_IT.exec(rest);
  if (one && /^(?:find|order|get|buy|grab|book|make|reorder)\b/i.test(rest) && !it) return `${rest.slice(0, one.index)}${one[1]}${one[2] ?? ""} ${bare(thing)}${rest.slice(one.index + one[0].length)}`;
  if (!it) return null;
  const all = /all|everything/i.test(it[0]) && !/^(?:all|every)/i.test(thing), book = /^(?:book|reserve)\s*$/i.test(rest.slice(0, it.index).trim()) && !/^(?:my|the|that|this|our|an?)\s/i.test(thing);
  return `${rest.slice(0, it.index)}${all ? "all of " : book ? "me a " : ""}${thing}${rest.slice(it.index + it[0].length)}`;
};
const ASKING = "(?:(?:what|when|where|who|how|which|why)(?:['\\u2019](?:s|d|re|ve|ll))?|(?:is|are|was|were|do|does|did|am|have|has|can|will|should)(?=\\s+(?:i|we|you|they|he|she|it|there|that|this|those|these|any\\w*|some\\w*|my|the|our)\\b))";
/** "The logo, what'd I decide on that", "my next thing, how long before it starts", "that email, what's in it", "my sleep lately, is it enough". */
const THING_ASK = re(`^((?:(?:what\\s+)?about\\s+)?(?:${HIS_THING}|${A_THING}))(\\s*[,:;]+\\s*|\\s+)(${ASKING}\\b.*)$`);
/** "In my checking account how much do I have", "for the rest of today what do I have": where or when he is asking about, in front. */
const PLACE_ASK = re(`^((?:in|on|for|from|under|about|at)\\s+(?:my|the|our|this|next|all\\s+of|\\w+)(?:\\s+[\\w'\\u2019-]+){0,4}?)\\s*,?\\s+(${ASKING}\\s+.*)$`);
const thingAsk: Way = (t) => {
  const p = PLACE_ASK.exec(t);
  if (p && !SAYS.test(p[1]!) && words(p[2]!) > 2 && !FIRST_IT.test(p[2]!)) return `${p[2]!.replace(/[?.!\s]+$/, "")} ${inside(p[1]!)}${/\?/.test(t) ? "?" : ""}`;
  const m = THING_ASK.exec(t), breath_ = m && /[,:;]/.test(m[2]!), thing = m && inside(clean(m[1]!).replace(/^(?:what\s+)?about\s+/i, "")), q = m && m[3]!.replace(/[?.!\s]+$/, "");
  if (!m || !thing || !q || points(thing) || isWhenOnly(thing) || words(q) < 2 || SAYS.test(thing.replace(/\b(?:i|we)(?:['\u2019](?:ve|m|re))?\s+(?:am\s+|have\s+)?(?:have|got|have\s+got|waiting|coming)\b/gi, "").replace(/\bthat(?:['\u2019]s|\s+is|\s+are)\s+\w+/gi, ""))) return null;
  // Without a pause it is only this when the question leans on it: "the game is on" is not one, and "the logo what did I decide on that" is.
  const it = /\b(?:it|they|them|that|those|these)\b(?!['\u2019]?\w)/i.exec(q.replace(/^(\S+)/, (w) => "\u0000".repeat(w.length)));
  if (!it) return breath_ && /\b(?:score|status|time|price|address|number|date|name|latest|plan|total|amount|balance|deal|word)$/i.test(q) ? `${q} of ${thing}?` : null;
  if (!breath_ && !/^(?:my|the|that|this|our|about)\s/i.test(m[1]!)) return null;
  return `${q.slice(0, it.index)}${thing}${q.slice(it.index + it[0].length)}?`;
};
/** "I know I made a decision on the logo but I can't remember what it was, what did I end up going with", "I was asking about January and I don't know if
 *  anybody ever got back to me on that": what it is about was told first. */
const CHOSE = re(`^(?:i\\s+(?:know|think|thought|feel\\s+like|remember|swear)\\s+)?(?:i|we)\\s+(?:already\\s+)?(?:made|came\\s+to|had)\\s+(?:an?|the|some|my)\\s+(?:decision|choice|call|pick)\\s+(?:on|about|for|with|regarding)\\s+(\\S.{1,50}?)(?:\\s+but|\\s+and|\\s*,|\\s+so)\\s+.*\\b(?:what|which|remember|forget|forgot|remind)\\b.*$`), ANY_BACK = re(`^(?:i|we)\\s+(?:was|were|had\\s+been|asked|did\\s+ask|been)\\s*(?:asking\\s+|wondering\\s+)?(?:\\S+\\s+){0,2}?about\\s+(\\S.{1,50}?)(?:\\s+and|\\s+but|\\s*,|\\s+so)\\s+.*\\b(?:any\\s?(?:body|one)|somebody|someone|they|he|she)\\s+(?:(?:ever|actually|even|finally)\\s+)*(?:got\\s+back|gotten\\s+back|answered|replied|responded|said|wrote\\s+back|come\\s+back|came\\s+back|get\\s+back|answer|reply|respond)\\b.*$`);
const toldFirst: Way = (t) => { const c = CHOSE.exec(t); if (c) return `what did I decide about ${c[1]}?`; const a = ANY_BACK.exec(t); return a ? `did anyone answer me about ${a[1]}?` : null; };
/** "Top priority right now", "biggest thing today": a question with the asking left out. "Top priority: call Kim" says what it is. */
const BARE_TOP = /^(?:my\s+|the\s+)?(?:top|main|biggest|number\s+one|most\s+important|highest)\s+(?:priority|thing|task|item)(?:\s+(?:right\s+now|now|today|this\s+morning|for\s+today|at\s+the\s+moment))?[?.!]*$/i, OUT_OF = /^(?:out\s+)?of\s+(?:all|everything|anything)\b(?:(?!\b(?:what|which)\b).){0,50}?[,\s]+(?=(?:what|which)\b)/i;
const bareTop: Way = (t) => (BARE_TOP.test(t) ? "what is my number one priority right now?" : OUT_OF.test(t) ? t.replace(OUT_OF, "") : null);

// ---- WHEN HE LEAVES ----

/** "When I leave tonight" has a time in it the app can keep and a moment it cannot see: it is kept for the time, and the moment is no part of the name. */
const LEAVING = /\s*\b(?:as\s+soon\s+as|when(?:ever)?|once|before|as)\s+(?:i(?:['\u2019]m|\s+am)?|we(?:['\u2019]re)?)\s+(?:about\s+to\s+)?(?:leav(?:e|ing)|head(?:ing)?\s+(?:out|home|over)|tak(?:e|ing)\s+off|go(?:ing)?\s+(?:home|out)|get(?:ting)?\s+(?:going|out\s+of\s+here|home)|walk(?:ing)?\s+out(?:\s+the\s+door)?|step(?:ping)?\s+out|clock(?:ing)?\s+out)(?:\s+(?:the\s+)?(?:house|home|here|there|work|office|gym|field|building))?\b/i;
const HAS_WHEN = /\b(?:tonight|today|tomorrow|this\s+(?:morning|afternoon|evening)|(?:sun|mon|tues|wednes|thurs|fri|satur)day|at\s+\d|\d\s*(?:am|pm)|\d:\d{2})\b/i;
/** An hour of its own, or a part of the day the app has an hour for. "Tomorrow when I leave work" was eight in the morning (2 January 2027). */
const HAS_HOUR = /\b(?:tonight|this\s+(?:morning|afternoon|evening)|at\s+\d|at\s+(?:noon|midnight)|\d\s*(?:am|pm)|\d:\d{2})\b/i;
const leaving: Way = (t) => (/\b(?:remind|ping|alert|nudge|buzz)\s+me\b|\blet\s+me\s+forget\b/i.test(t) && LEAVING.test(t) && HAS_HOUR.test(t.replace(LEAVING, " ")) ? t.replace(LEAVING, " ").replace(/\s{2,}/g, " ").trim() : null);

// ---- TO BE REMINDED ----

const HIT_ME = "hit\\s+me\\s+up(?=\\s+(?:at|in|on|when|tomorrow|tonight|around|before|after|by)\\b)";
const ME = `(?:(?:remind|ping|alert|nudge|buzz|bug|poke|notify)\\s+me|${HIT_ME}|tell\\s+me(?=\\s+to\\s)|(?:holler|yell|shout)\\s+at\\s+me)`;
/** "Ping me at 9 about the bank", "give me a nudge at 9 to call the bank": to be reminded, whatever he calls it. "Ping me" was an event called that. What
 *  somebody else is asked to do stays theirs. */
const PINGS = re(`(^|[,.;!]\\s*|\\b(?:so|and|then|please|just|can\\s+you|could\\s+you|would\\s+you|will\\s+you|you\\s+can|(?:need|want)\\s+you\\s+to)\\s+)(?:(?:ping|nudge|buzz|bug|alert|poke|notify)\\s+me|${HIT_ME}|(?:holler|yell|shout)\\s+at\\s+me|(?:give|send|shoot|set)\\s+me\\s+(?:up\\s+)?an?\\s+(?:quick\\s+|little\\s+|friendly\\s+)?(?:heads[\\s-]?up|nudge|ping|buzz|poke|shout|holler|alert|notification|(?:text|message)(?=\\s+(?:at|in|on|when|tomorrow|tonight|around|before|after|by)\\b)))\\b(?!\\s+(?:back|off|up)\\b)`);
const TOLD_TO = /\b(?:tell|ask|text|email|message|have|get|let)\s+(?:(?:my|the|our)\s+)?[\w'\u2019-]+(?:\s+[\w'\u2019-]+)?\s+(?:to|and)\s*$/i;
const pinged: Way = (t) => {
  const m = PINGS.exec(t), before = m && t.slice(0, m.index + m[1]!.length);
  return m && !TOLD_TO.test(before!) ? `${before}remind me${t.slice(m.index + m[0].length)}` : null;
};
/** An hour and no day ("at 9 in the morning"), and whether an hour is in there at all. */
const ONLY_HOUR = /^(?:at\s+)?(?:\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?(?:\s+in\s+the\s+(?:morning|afternoon|evening)|\s+at\s+night)?|noon|midnight)$/i, SAYS_HOUR = /\bat\s+\d|\d\s*[ap]\.?m|\d:\d|\bnoon\b|\bmidnight\b/i;
const WHEN_FIRST = re(`^(?!${ME}\\b)(\\S.{0,40}?)[,\\s]+(?:please\\s+)?${ME}\\s+(\\S.*)$`);
/** "At 9 I need to call the bank, don't let me forget", "the gym bag is in the car, ping me tonight": it is said first, and asked for after. */
const AFTER = re(`^(\\S.{3,}?)${STOP}${SO}(?:(?:do\\s+not|don['\\u2019]?t)\\s+let\\s+me\\s+forget|make\\s+sure\\s+(?:i|that\\s+i)\\s+(?:don['\\u2019]?t\\s+forget|remember|do|get\\s+${IT}\\s+done)|${ME}|(?:give|set|send|get)\\s+me\\s+(?:up\\s+)?a\\s+(?:quick\\s+|little\\s+)?reminder)(?:\\s+(?:about\\s+|to\\s+do\\s+|of\\s+)?${IT})?(?:[,\\s]+(\\S.*?))?[.!?]*$`);
/** "My gym bag has to go in the car so tonight just remind me": when stands in front of being reminded. */
const THEN_AT = re(`^(\\S.{3,}?)(?:\\s*[,.;]+\\s*(?:so\\s+|and\\s+)?|\\s+(?:so|and)\\s+)((?:at\\s+)?\\S+(?:\\s+\\S+){0,2}?),?\\s+(?:(?:just|please|can\\s+you|could\\s+you)\\s+)*${ME}(?:\\s+(?:about\\s+|of\\s+)?${IT})?[.!?]*$`);
/** "I still gotta text Coach so remind me to do that": what, said a moment before. */
const DO_THAT = re(`\\b(?:i|we)\\s+(?:(?:still|also|really)\\s+)*(?:gotta|need\\s+to|have\\s+to|got\\s+to|should|must)\\s+(\\S[^,.;?]{2,60}?)(?:\\s*[,.;]+\\s*|\\s+)(?:(?:so|and|can\\s+you|please)\\s+)*${ME}\\s+to\\s+do\\s+(?:that|it)\\b`);
const FORGET = /^(?:please\s+)?(?:do\s+not|don['\u2019]?t)\s+(?:let\s+me\s+)?forget\s+(?:about\s+)?(?!(?:to|that|i|it|this|about)\b)(\S.*)$/i;
const NEEDS = /^(?:i|we)\s+(?:(?:really|also|still|just)\s+)*(?:(?:need|have|got|ought|want)\s+to|gotta|should|must)\s+(\S.*)$/i;
/** "The bank needs a call": to call the bank. */
const NEEDS_CALL = /^((?:the|my|our)\s+[\w'\u2019-]+(?:\s+[\w'\u2019-]+)?|[A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?)\s+(?:(?:still|also|really)\s+)*(?:needs|wants|could\s+use)\s+an?\s+(call|text|email)(?:\s+back)?$/;
const toDo = (said: string): string | undefined => { const c = NEEDS_CALL.exec(said.trim()); return c ? `${c[2]} ${c[1]}` : NEEDS.exec(said)?.[1]; };
/** The words of a time at the front, and what is left. */
function whenFirst(t: string): { when: string; rest: string } | null {
  const w = t.trim().split(/\s+/);
  // "At 6 am" is all of it a time, and its "am" is no thing to be reminded of.
  if (isWhenOnly(t)) return null;
  for (let n = Math.min(6, w.length - 1); n > 0; n--) { if (/^[ap]\.?m\b/i.test(w[n]!)) continue; const head = w.slice(0, n).join(" ").replace(/,$/, ""); if (isWhenOnly(head) && !/\b(?:and|or|for|every|the|an?|my|our|his|her|to|of|that)$/i.test(head)) return { when: head, rest: w.slice(n).join(" ") }; }
  return null;
}
const about = (s: string) => (sureTask(s) ? `to ${s}` : /^(?:(?:the|my|our|his|her|a|an)\s+(?:\S+\s+){1,6}?|(?:[\w'\u2019-]+\s+){1,4}?)(?:is|are|was|has|needs)\b/i.test(s) ? `that ${s}` : `about ${s}`);
/** "Dinner with Kim at 7" is dinner with Kim. */
const noWhen = (s: string): string => { const w = clean(s).split(/\s+/); for (let n = Math.min(6, w.length - 1); n > 0; n--) if (isWhenOnly(w.slice(-n).join(" ").replace(/^(?=\d)/, "at "))) return noWhen(w.slice(0, -n).join(" ")); return w.join(" "); };
const reminded: Way = (t) => {
  if (DO_THAT.test(t)) return t.replace(DO_THAT, (_all, what: string) => `, remind me to ${what}`).replace(/^\s*,\s*|\s+(?:and|so|but)?\s*,\s*(?=remind me)/gi, (m, at_: number) => (at_ === 0 ? "" : ", "));
  const h = THEN_AT.exec(t);
  if (h && isWhenOnly(clean(h[2]!)) && !isWhenOnly(clean(h[1]!)) && !POINTS.test(h[1]!)) { const said = clean(h[1]!), task = toDo(said); return `remind me ${at(clean(h[2]!))} ${task ? `to ${task}` : sureTask(said) ? `to ${said}` : `that ${said}`}`; }
  const f = /\?\s*$/.test(t) ? null : WHEN_FIRST.exec(t);
  // "When I take off tonight remind me about the bag" has lost the moment by now, and "tonight, remind me ..." is when it is for.
  if (f && isWhenOnly(clean(f[1]!)) && !isWhenOnly(clean(f[2]!))) return `remind me ${at(clean(f[1]!))} ${/^(?:to|about|that|of)\b/i.test(f[2]!) ? f[2] : about(f[2]!)}`;
  const m = AFTER.exec(t);
  if (m) {
    const tail = m[2] ? clean(m[2]) : "", said = clean(m[1]!).replace(/\s+(?:so|and|but)$/i, ""), need = whenFirst(said);
    // "Call the bank, remind me at 9" is one thing, and was saved as two: the call, and "Remind Me at 9".
    const task = toDo(need?.rest ?? said) ?? (!need && tail && sureTask(said) && words(said) < 12 && !/\b(?:to|and|or|that|with|for|if|when|who|please|can|could|will|would|should|don['\u2019]?t|not)$/i.test(said) ? said : null);
    if (tail && !isWhenOnly(tail)) return null;
    const kept = FORGET.exec(said)?.[1];
    if (kept) return tail ? `remind me ${at(tail)} ${about(kept)}` : null;
    if (task && need) return `remind me ${at(need.when)}${ONLY_HOUR.test(tail) && !SAYS_HOUR.test(need.when) ? ` at ${tail.replace(/^at\s+/i, "")}` : ""} to ${task}`;
    // "Tonight the gym bag has to go in the car so don't let me forget": when, and then what is so.
    if (need && !tail && !HAS_WHEN.test(need.rest) && /^(?:to|that)\s/.test(about(need.rest))) return `remind me ${at(need.when)} ${about(need.rest)}`;
    if (task && !tail) return `remind me to ${task}`;
    if (task && !HAS_WHEN.test(task)) return `remind me ${at(tail)} to ${task}`;
    // "Dinner with Kim at 7, remind me at 6": two things, and the second is about the first. It was called "Remind Me at 6".
    const own = tail && HAS_WHEN.test(said) ? noWhen(said) : null;
    if (own && own !== said && words(own) < 9 && !POINTS.test(own) && !SAYS.test(own)) return `${said}, remind me ${at(tail)} ${about(own)}`;
    // "The gym bag is in the car so remind me about it tonight": what is said of it, and when.
    if (tail && !POINTS.test(said) && words(said) > 1 && (/\s(?:so|and)\s*$/i.test(m[1]!) || new RegExp(`\\b(?:so|and)\\s+(?:please\\s+)?${ME}`, "i").test(t))) return `${said}, remind me ${at(tail)}`;
    return null;
  }
  // "Don't let me forget the electric payment Friday": a thing and a day, and nothing he said to do with it.
  const it = FORGET.exec(t)?.[1];
  return it && !sureTask(it) && HAS_WHEN.test(it) ? `remind me about ${clean(it)}` : null;
};
/** The words of a time as they go after "remind me": a bare clock takes its "at". */
const at = (w: string) => { const s = w.trim().replace(/^for\s+/i, ""); return /^(?:\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?|noon|midnight)(?=$|\s)/i.test(s) ? `at ${colon(s)}` : s; };
/** "Remind me 9 call bank", "remind me text coach": the small words are left out. "Remind me 2 days before" is how far ahead. */
const BARE_CLOCK = re(`^((?:please\\s+)?${ME})\\s+(?:for\\s+|at\\s+)?(\\d{1,2}(?::?[0-5]\\d)?(?:\\s*[ap]\\.?m\\.?)?(?:\\s+(?:on\\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day))?|(?:on\\s+)?(?:(?:this|next)\\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:\\s+at)?\\s+\\d{1,2}(?::?[0-5]\\d)?(?:\\s*[ap]\\.?m\\.?)?)\\s+(?!(?:days?|hours?|hrs?|minutes?|mins?|weeks?|months?|years?|times?|more|people|things?|of|x|and|or|before|after|am|pm|today|tonight|tomorrow|to|about|that|every|on|in|at)\\b)(?=[a-z])(\\S.*)$`);
const BARE_DO = re(`^((?:please\\s+)?${ME})\\s+(?!(?:to|about|that|of|at|on|in|by|for|when|what|who|where|why|how|which|every|each|again|later|soon|today|tonight|tomorrow|next|this|the|my|our|a|an|i|we|if|once|before|after|if|not|it|\\d)\\b)(\\S+\\s+\\S.*)$`);
const bareRemind: Way = (t) => {
  const c = BARE_CLOCK.exec(t);
  if (c) return `remind me ${at(c[2]!)} ${about(c[3]!)}`;
  const d = BARE_DO.exec(t);
  return d && sureTask(d[2]!) ? `remind me to ${d[2]}` : null;
};
/** "Bank call reminder at 9". With "the" or "my" it is one he has. */
const NAMED_ONE = /^(?!(?:the|my|our|a|an|another|set|add|make|create|put|new|move|change|cancel|delete|remove|turn|any|what|when|show|no|stop|edit|snooze|skip|pause|mute|silence|drop|kill|take|push|bump|reschedule|leave|keep|which|is|did|do)\b)([\w'\u2019-]+(?:\s+[\w'\u2019-]+){0,4})\s+reminder\s+(\S.*)$/i;
const namedReminder: Way = (t) => { const m = NAMED_ONE.exec(t.replace(/[.!]+$/, "")), w = m && m[2]!.replace(/^for\s+/i, ""); return m && w && isWhenOnly(w) ? `remind me ${at(w)} ${about(m[1]!)}` : null; };

// ---- WHAT TO DO WITH WHAT HE JUST SAID ----

/** "Paid $42 for gas, log it", "the gate code is 4471, write that down": it is kept because he said it, and that he asked for it is no part of its name. */
const KEEP_IT = re(`^(\\S.{3,}?)${STOP}${SO}(?:log|save|record|track|note|write|jot|enter|remember)\\s+${IT}(?:\\s+(?:down|in|somewhere))?(?:\\s+(?:to|on|in|into)\\s+(?:my|the)\\s+(?:notes?|records?|finances|money|budget|expenses))?${END}`);
const KEEP_AS = re(`^(\\S.{3,}?)${STOP}${SO}(?:keep|save|file|log|put|note|mark|write|add)\\s+${IT}\\s+(?:down\\s+)?(?:as|under|in)\\s+(?:an?\\s+|my\\s+|the\\s+)?(idea|note)s?${END}`);
const THINKING = /^(?:(?:(?:i(?:['\u2019]m|\s+am|\s+was|['\u2019]ve\s+been|\s+have\s+been)?|we(?:['\u2019]re)?|been|was|just)\s+)*thinking\s+(?:(?:about|of|maybe|that)\s+)*)?(?:(?:what\s+if|maybe)\s+)?(?:(?:we|i)\s+(?:(?:could|should|can|might|just|maybe)\s+)*(?:did|do|had|have|ran|run|tried|try|started|start|held|hold)\s+)?(?:like\s+)?(?:maybe\s+)?/i;
/** "... that's an idea so write that down", "..., save that idea", "summer idea, pitching camp in August". */
const AN_IDEA = re(`^(\\S.{7,}?)[,\\s]+(?:that(?:['\\u2019]s|\\s+is|\\s+could\\s+be)\\s+(?:an|my|a\\s+good)\\s+idea\\b.*|${SO}(?:save|keep|write\\s+down|jot\\s+down|log|note|remember|record)\\s+(?:that|this|the|my)\\s+idea(?:\\s+down)?${END})$`), IDEA_FOR = /^(?!(?:no|any|bad|good|great|the|my|this|that|what|got|an?|i|we|not|zero)\b)((?:[\w'\u2019-]+\s+){0,2})ideas?\s*[,:]\s*(\S+\s+\S.*)$/i;
/** "Dinner with Marco Friday at 7, put it on my calendar", "I need milk, throw it on the list": where it goes is said after it, and is no part of its name.
 *  "Dinner with Marco, Put It on My Calendar" was. With no "it", there has to be a day or a breath in front ("things I want to add to my list"). */
const PLACE = "(?:my\\s+|the\\s+|our\\s+)?(?:(?:to-?\\s?do|task|google|phone|main)\\s+)?(calendar|schedule|agenda|planner|(?:(?:grocery|shopping|packing)\\s+)?list|tasks|to-?\\s?dos?|reminders?|spending|expenses|budget|finances|books|records)";
const PUTS = "(?:put|add|stick|throw|get|save|book|log|drop|enter|mark|write|pop|toss|block)";
const ONTO = re(`^(\\S.{2,}?)${STOP}${SO}${PUTS}\\s+(?:it|that|this|them|those|these|both(?:\\s+of\\s+(?:them|those|these))?|all\\s+of\\s+(?:it|that|them|those)|(?:those|these|the)\\s+two|that\\s+one)(?:\\s+(?:all|both|two|down))?\\s+(?:on|to|in|onto|into)\\s+${PLACE}${END}`);
const ONTO_BARE = re(`^(\\S.{2,}?)(\\s*[,.;:]+\\s*|\\s+)${SO}${PUTS}\\s+(?:on|to|in|onto|into)\\s+${PLACE}${END}`);
const NOT_WHAT = /^(?:please|can|could|would|will|do|did|does|if|when|what|where|who|how|why|which|have|has|is|are|was|were|don['\u2019]?t|never|always)\b/i, LEFT_OPEN = /\b(?:i|you|we|they|he|she|to|and|or|but|not|never|always|already|just|did|do|don['\u2019]?t|didn['\u2019]?t|should|could|would|will|can|can['\u2019]?t|won['\u2019]?t|gonna|wanna|let['\u2019]?s|please|who|what|that|which)$/i;
/** "I need milk", "we're out of milk": it is milk that goes on the list. */
const OUT_OF_IT = /^(?:(?:i|we)(?:['\u2019](?:re|m))?\s+)?(?:(?:are|am|really|also|still|just)\s+)*(?:need|want|could\s+use|(?:all\s+|completely\s+|almost\s+|running\s+)?(?:out|low|short)\s+(?:of|on))\s+(?!to\b)(?:some\s+|more\s+)?(\S.*)$/i;
const onto: Way = (t) => {
  const m = ONTO.exec(t), b = m ? null : ONTO_BARE.exec(t), said = m ? clean(m[1]!).replace(/\s+(?:so|and|but)$/i, "") : b ? clean(b[1]!) : "", place = (m?.[2] ?? b?.[3] ?? "").toLowerCase();
  // "Text Kim the game is at 7 and add it to my calendar" is two things.
  if (!said || NOT_WHAT.test(said) || /^(?:text|tell|email|message|ask|let|send|shoot|remind|reply|write|call\s+\S+\s+and)\b/i.test(said) || LEFT_OPEN.test(said) || (POINTS.test(said) && words(said) < 3) || /\?\s*$/.test(said) || (b && !/[,.;:]/.test(b[2]!) && !HAS_WHEN.test(said))) return null;
  if (/^(?:calendar|schedule|agenda|planner)$/.test(place)) return HAS_WHEN.test(said) || /\d/.test(said) ? said : words(said) < 7 && !SAYS.test(said) ? `add ${said} to my calendar` : null;
  if (/^(?:spending|expenses|budget|finances|books|records)$/.test(place)) return said;
  const what = OUT_OF_IT.exec(said)?.[1] ?? NEEDS.exec(said)?.[1] ?? said;
  if (/^reminder/.test(place)) return `remind me ${about(what)}`;
  return sureTask(what) ? what : words(what) < 9 && !SAYS.test(what) ? `add ${what} to ${/^(?:grocery|shopping|packing)/.test(place) ? `my ${place}` : "my list"}` : null;
};
/** "Get milk on my list", "throw milk on the list": it is put there, whatever he calls putting. */
const GET_ON = re(`^${SO}(?:get|throw|stick|toss|pop|drop|slap|chuck)\\s+(?!(?:it|that|this|them|those|these|me|us|everything|all|both)\\b)(\\S.{1,60}?)\\s+(?:up\\s+|down\\s+)?(?:on|onto|to|in|into)\\s+${PLACE}${END}`);
const getOn: Way = (t) => { const m = GET_ON.exec(t), place = m?.[2]?.toLowerCase() ?? ""; return m && !LEFT_OPEN.test(m[1]!) && !/\b(?:off|out)$/i.test(m[1]!) ? `add ${m[1]} to my ${/^(?:tasks|to-?\s?dos?)$/.test(place) ? "list" : place}` : null; };

let when_ = "";
/** "Idea pitching camp in August, don't lose it": keep it. */
const LOSE = re(`^(\\S.{5,}?)${STOP}${SO}(?:(?:don['\\u2019]?t|do\\s+not)\\s+(?:(?:let\\s+me|let\\s+us)\\s+)?(?:lose|forget)|keep|hang\\s+on\\s*to|hold\\s+on\\s*to)\\s+(?:it|that|this|that\\s+one)(?:\\s+(?:somewhere|for\\s+me|for\\s+later|safe))*${END}`), IDEA_BARE = /^(?:new\s+)?idea\s+(?!(?:is|was|of|for|to|that|about|i|we|boards?|lists?|sessions?|books?|guy|man|person|people|meetings?|jar|files?|folder|notes?|docs?|page|dump|box|wall|tank|and|or)\b)(?=[a-z][\w'\u2019-]*\s+\S)/i;
const WHAT_IF = /^(?:(?:i(?:['\u2019]m|\s+am|\s+was|['\u2019]ve\s+been)?|we(?:['\u2019]re|\s+were)?)\s+)?(?:(?:just|sitting|driving|laying|lying|standing|walking|out|here|around|there)\s+)*(?:thinking|wondering)\s+(?:(?:about|like|maybe)\s+)*(?=what\s+if\s)/i;
const keepIt: Way = (t) => {
  const lose = LOSE.exec(t), what = lose && clean(lose[1]!).replace(/\s+(?:so|and|but)$/i, "");
  // "I'm sitting here thinking what if we did a camp in August, hold onto that": an idea, and where he was when he had it is no part of it.
  if (what && WHAT_IF.test(what)) return `idea: ${what.replace(WHAT_IF, "").replace(THINKING, "")}`;
  if (what && words(what) > 1 && !POINTS.test(what) && !/\?\s*$/.test(lose![1]!) && !LEFT_OPEN.test(what)) return IDEA_BARE.test(what) ? what.replace(IDEA_BARE, "idea: ") : ABOUT_THEM.test(what) && !HAS_WHEN.test(what) && !HIS_JOB.test(what) ? `remember ${what}` : what;
  if (/^(?:oh\s+)?(?:that|this|here)(?:['\u2019]s|\s+is)\s+an\s+idea[,:\s]+(?!(?:for|of|to|that|i|we|but|and)\b)(?=\S+\s+\S)/i.test(t)) return t.replace(/^.*?\bidea[,:\s]+/i, "idea: ");
  if (IDEA_BARE.test(t) && words(t) < 12) return t.replace(IDEA_BARE, "idea: ");
  const idea = AN_IDEA.exec(t), named = idea ? null : IDEA_FOR.exec(t);
  if (idea && !/\?\s*$/.test(idea[1]!)) { const what = clean(idea[1]!).replace(/^((?:in|on|for|this|next)\s+\S+(?:\s+\S+)?\s+)(?=(?:we|i)\s)/i, (lead: string) => ((when_ = lead.trim()), "")).replace(THINKING, "").replace(/^(?:doing|having|running|starting|making)\s+(?=an?\s)/i, ""), out = `idea: ${what}${when_ ? ` ${when_}` : ""}`; when_ = ""; return out; }
  if (named) return `idea: ${named[1]!.trim() ? `${named[1]!.trim()} ` : ""}${named[2]!}`;
  const as = KEEP_AS.exec(t);
  if (as && !POINTS.test(as[1]!)) return `${as[2]!.toLowerCase()}: ${clean(as[1]!).replace(THINKING, "").replace(/^(?:doing|having|running|starting|making)\s+(?=an?\s)/i, "")}`;
  const m = KEEP_IT.exec(t), said = m && clean(m[1]!).replace(/\s+(?:so|and|but)$/i, "");
  return said && words(said) > 1 && !sureTask(said) && !POINTS.test(said) && !/\?\s*$/.test(m![1]!) && !/^(?:please|can|could|would|will|do|did|if|when)\b/i.test(said) ? said : null;
};
/** "Need a flight to Boston, book it", "we need more baseballs, order some", "I need a cheaper plan, find one". */
const WANT_DO = re(`^(?:(?:i|we)(?:['\\u2019](?:m|re|ve|d))?\\s+(?:am\\s+|are\\s+)?)?(?:(?:really|still|also|just|going\\s+to|gonna|about)\\s+)*(need|want|could\\s+use|gotta\\s+have|gotta\\s+get|have\\s+to\\s+get|(?:(?:running|getting)\\s+)?(?:(?:really|pretty|super|kinda)\\s+)?(?:low|short|out)\\s+(?:on|of)|almost\\s+out\\s+of)\\s+(?:to\\s+(?:get|buy|find|order|book)\\s+)?(?:(an?|some|more|another|a\\s+few(?:\\s+more)?|new)\\s+)?(\\S.{1,70}?)${STOP}${SO}(book|order|find|get|buy|reserve|grab|rent|hire|look\\s+for)\\s+(?:me\\s+|us\\s+)?(?:it|one|some\\s+more(?:\\s+of\\s+(?:it|them|those|that))?|some|them|that|more|a\\s+few(?:\\s+more)?|a\\s+good\\s+one)(?:\\s+(ordered|booked))?${END}`);
/** "Need more baseballs ordered", "I need a flight booked": what he wants, and what is to be done about it on the end. */
const NEED_DONE = re(`^(?:(?:i|we)(?:['\\u2019]d)?\\s+)?(?:(?:really|still|also|just|gonna|going\\s+to)\\s+)*(?:need|want|gotta\\s+(?:get|have)|like)\\s+(?:to\\s+(?:get|have)\\s+)?((?:an?|some|more|another|a\\s+few(?:\\s+more)?|new|two|three|four|a\\s+dozen|\\d+)\\s+\\S.{1,50}?)\\s+(ordered|booked|bought|reserved)${END}`);
/** "We're getting real low on baseballs so I gotta get some more ordered": his to do, and it is what he is low on that he gets. */
const LOW_ON = re(`^(?:(?:i|we)(?:['\\u2019](?:m|re)|\\s+(?:am|are))\\s+)?(?:(?:getting|running|real|really|pretty|super|kinda|so|almost)\\s+)*(?:low|short)\\s+on\\s+(\\S.{1,40}?)(?:\\s*[,.;]+\\s*|\\s+)(?:so\\s+)?((?:i|we)\\s+(?:gotta|need\\s+to|have\\s+to|should|got\\s+to|better))\\s+(get|order|buy|grab|pick\\s+up|reorder)\\s+(?:some\\s+more|more|some)(?:\\s+of\\s+(?:those|them|it|that))?(?:\\s+(ordered))?${END}`);
/** "We don't have any milk at the house": he is out of it. What people are, and what a house has, is not on a list. */
const NONE_IN = re(`^(?:i|we)\\s+(?:don['\\u2019]?t|do\\s+not)\\s+have\\s+(?:any(?:\\s+more)?|no(?:\\s+more)?)\\s+(?!(?:kids?|people|plans|guests?|company|heat|power|water|internet|wi-?fi|service|signal|time|room|space|money|practices?|games?)\\b)(\\S+(?:\\s+\\S+)?)\\s+(?:left\\s+)?(?:at\\s+(?:the\\s+house|home|my\\s+place)|in\\s+the\\s+(?:house|fridge|pantry|freezer|kitchen))${END}`);
/** "My whole to do list is a mess, just wipe it all out, I'm starting over": every task, and the card asks before one is gone. */
const START_OVER = re(`^(?:my|the|this)\\s+(?:(?:whole|entire)\\s+)?(?:to-?\\s?do(?:\\s+list|s)?|task\\s+list|tasks)\\s+(?:is|are|has|have|got|gets)\\b[^\\d?]{2,60}?\\b(?:wipe|clear|delete|erase|scrap|trash|dump|nuke)\\s+(?:it|them|that|those|everything)(?:\\s+all)?(?:\\s+(?:out|off))?(?:[\\s,.;]+(?:i|we|it|so\\s+i|gonna|let)\\b(?:['\\u2019]\\w+)?[^\\d?]{0,50})?[.!]*$`);
/** "Just got off the phone with Marco and we're gonna meet up tomorrow at 5": who it is with was said first. */
const MET_WITH = re(`^(?:i\\s+)?(?:(?:just|finally)\\s+)*(?:got\\s+off\\s+(?:the\\s+phone|a\\s+call)|talked|spoke|was\\s+(?:just\\s+)?(?:talking|on\\s+the\\s+phone)|got\\s+done\\s+talking)\\s+(?:with|to)\\s+${WHOM}\\s+(?:and|so)\\s+we(?:['\\u2019]re|\\s+are|['\\u2019]ll|\\s+will)?\\s+(?:(?:gonna|going\\s+to|supposed\\s+to)\\s+)?(meet(?:\\s+up)?|get(?:ting)?\\s+together|link(?:ing)?\\s+up|meeting(?:\\s+up)?|(?:have|having|get|getting|grab|grabbing|do|doing)\\s+(?:lunch|dinner|coffee|breakfast|drinks|a\\s+call))\\s+((?:(?:on|at)\\s+)?${DAY}\\b.*)$`);
/** "We gotta order more baseballs", "we need to call the bank": he says "we" of what is his to see to. What a team does together ("we need to talk", "we need to
 *  win Friday", "we have to be there at 5") is no task. */
const WE_NEED = /^((?:(?:so|and|also|ok|okay)\s+)*)we(?:['\u2019]ve)?\s+(?:(?:really|still|also|just|definitely)\s+)*(?:gotta|(?:need|have|got)\s+to)\s+(?=(?:call|email|text|order|reorder|buy|pay|book|schedule|reschedule|send|mail|return|renew|print|fix|replace|register|submit|sign\s+up|fill\s+out|pick\s+up|drop\s+off|confirm|cancel|clean|wash|update|get\s+(?:more|some|new|a|an|the)|find\s+(?:a|an|some|somebody|someone|new))\b)/i;
const wantDo: Way = (t) => {
  if (WE_NEED.test(t) && !/\?\s*$/.test(t) && sureTask(t.replace(WE_NEED, ""))) return t.replace(WE_NEED, "$1I need to ");
  const met = MET_WITH.exec(t);
  if (met) return `${met[2]!.replace(/^(?:have|having|get|getting|grab|grabbing|do|doing)\s+(?!together)(?:a\s+)?/i, "")} with ${met[1]} ${met[3]}`;
  const low = LOW_ON.exec(t);
  if (low && !POINTS.test(low[1]!)) return `${low[2]!.replace(/\s+(?:gotta|got\s+to|better)$/i, " need to")} ${low[4] ? "order" : low[3]!.toLowerCase()} more ${low[1]!.replace(/^(?:the|our|my)\s+/i, "")}`;
  const none = NONE_IN.exec(t);
  if (none) return `we're out of ${none[1]}`;
  if (START_OVER.test(t)) return "delete all my tasks";
  const n = NEED_DONE.exec(t);
  if (n && !CLAUSE.test(n[1]!)) return /^(?:booked|reserved)$/i.test(n[2]!) ? `book me ${n[1]}` : `order ${n[1]}`;
  const m = WANT_DO.exec(t);
  if (!m || POINTS.test(m[3]!) || CLAUSE.test(m[3]!)) return null;
  const verb = (m[5] ? m[5].replace(/ed$/i, "") : m[4]!.replace(/\s+for$/i, " for")).toLowerCase(), some = m[2] ?? (/low|short|out/i.test(m[1]!) ? "more" : ""), what = `${some ? `${some} ` : ""}${m[3]}`;
  return /^(?:book|reserve|rent|hire)$/.test(verb) ? `${verb} me ${what}` : /^(?:find|look for)$/.test(verb) ? `find me ${what}` : `${verb === "grab" ? "get" : verb} ${what}`;
};
/** "Practice is at 5 now, move it": where it goes was said first. */
const NOW_AT = re(`^(?!(?:i|we|you)\\b)(\\S.{1,50}?)(?:['\\u2019]s|\\s+(?:is|are|got|starts|will\\s+be))\\s+((?:(?:now|actually|going\\s+to\\s+be|gonna\\s+be|moved)\\s+)*)(?:to\\s+)?(\\S.{0,40}?)${STOP}${SO}(?:move|change|update|fix|adjust|switch|push|reschedule)\\s+(?:it|that)(?:\\s+(?:on\\s+my\\s+calendar|over))?${END}`);
/** "Practice at 5 instead", "practice has gotta move, change it to 5", "5 o'clock for practice now, move it". */
const ORDER_FIRST = "(?:remind|ping|nudge|buzz|bug|alert|wake|tell|ask|text|email|message|add|note|log|save|remember|get|pay|send|schedule|move|push|bump|shift|reschedule|change|switch|update|set|cancel|delete|remove|buy|order)";
/** "Practice at 5 instead of 4", "Tuesday's practice 5 o'clock instead of what it says now, fix it": a new time for it. It was kept as a decision. */
const A_CLOCK = "(?:\\d{1,2}(?::?[0-5]\\d)?(?:\\s*(?:[ap]\\.?m\\.?|o['\\u2019]?clock))?|noon|midnight)", WHENISH = `(?:${DAY}(?:\\s+(?:at\\s+)?${A_CLOCK})?|${A_CLOCK})`;
const INSTEAD_OF = re(`^(?:(?:so|no|actually|wait)[,\\s]+)*(?!(?:i|we|you|it|that|this|do|make|let|how|what|say|have|put|use|${ORDER_FIRST})\\b)(\\S.{1,40}?)(?:['\\u2019]s|\\s+(?:is|starts|will\\s+be|(?:gonna|going\\s+to)\\s+be))?\\s+(?:now\\s+)?(?:(?:at|to|for|on)\\s+)?(${WHENISH})\\s+instead\\s+of\\s+(?:(?:what|when|how|where)\\s+(?:it|that)\\s+(?:says?|is|was|shows|has)(?:\\s+(?:right\\s+now|now|on\\s+(?:there|my\\s+calendar)))?|(?:at\\s+|on\\s+)?${WHENISH})(?:${STOP}${SO}(?:fix|change|move|update|switch)\\s+(?:it|that))?${END}`);
const INSTEAD = re(`^(?!(?:i|we|you|it|that|this|do|make|let|how|what|say|have|put|set|${ORDER_FIRST})\\b)(\\S.{1,50}?)\\s+(?:at|to|for)\\s+(\\S.{0,20}?)\\s+instead${END}`), MUST_MOVE = re(`^(?!(?:i|we|you|he|she|they|it)\\b)(\\S.{1,40}?)(?:['\\u2019]s|\\s+(?:has|have|needs|is))?\\s+(?:(?:gotta|got\\s+to|to|going\\s+to|gonna|has\\s+to|have\\s+to|needs?\\s+to)\\s+)+(?:be\\s+|get\\s+)?(?:moved?|changed?|shift(?:ed)?|pushed)${STOP}${SO}(?:move|change|push|switch|make|bump|shift|put)\\s+(?:it|that)\\s+(?:back\\s+)?(?:to\\s+|at\\s+|for\\s+)?(\\S.{0,24}?)${END}`);
const TIME_FOR = re(`^(\\S.{0,20}?)\\s+for\\s+(?!(?:it|that|this|me|us)\\b)(\\S.{1,40}?)(?:\\s+(?:now|instead))?${STOP}${SO}(?:move|change|switch|update|push|make)\\s+(?:it|that)(?:\\s+(?:over|to\\s+that))?${END}`);
const goesTo: Way = (t) => {
  const of = INSTEAD_OF.exec(t);
  if (of && !sureTask(of[1]!)) return `move ${of[1]} to ${/^\d{3,4}$/.test(of[2]!) ? colon(of[2]!) : of[2]}`;
  const i = INSTEAD.exec(t) ?? MUST_MOVE.exec(t), to = i && clockOf(i[2]!);
  if (i && to && !sureTask(i[1]!)) return `move ${i[1]} to ${to}`;
  const f = TIME_FOR.exec(t), at_ = f && clockOf(f[1]!);
  return f && at_ ? `move ${f[2]} to ${at_}` : null;
};
/** "Practice is gonna be at five now": its new time, and "now" is what says it was another. */
const NOW_BE = re(`^(?!(?:i|we|you|it|that|this|he|she|they|there)\\b)(\\S.{1,40}?)(?:['\\u2019]s|\\s+is|\\s+are)?\\s+(?:(?:gonna|going\\s+to|supposed\\s+to|will)\\s+be|starts|starting)\\s+(?:(?:at|to)\\s+)?(\\S.{0,24}?)\\s+now${END}`);
const moveIt: Way = (t) => {
  const be = NOW_BE.exec(t), to = be && clockOf(be[2]!);
  if (be && to && !sureTask(be[1]!) && !SAYS.test(be[1]!)) return `move ${be[1]} to ${to}`;
  const m = NOW_AT.exec(t), when = m && clean(m[3]!).replace(/\s+now$/i, ""); return m && when && !POINTS.test(m[1]!) && isWhenOnly(colon(when.replace(/^at\s+/i, "")).replace(/^(?=\d)/, "at ")) ? `move ${m[1]} to ${colon(when.replace(/^at\s+/i, ""))}` : null;
};
/** "Late practice tonight, don't let me forget to text coach": what kind of night it is, and then what he wants. The day is the reminder's, and the rest is why. */
const KIND_OF_DAY = re(`^(?:(?:it['\\u2019]?s|i(?:['\\u2019]ve)?(?:\\s+(?:have|got))?|we(?:['\\u2019]ve)?(?:\\s+(?:have|got))?|have|got|there['\\u2019]?s)\\s+)?(?:an?\\s+|another\\s+|the\\s+)?(?:(?:very|really|super|pretty)\\s+)?(?:late|early|long|short|big|busy|crazy|hectic|packed|full|rough|tough|slow)\\s+(?:practice|game|day|night|session|workout|shift|meeting|work\\s*day|class|morning|evening|afternoon)(?:\\s+(${DAY}))?${STOP}${SO}(?:${ME}|(?:do\\s+not|don['\\u2019]?t)\\s+let\\s+me\\s+forget)\\s+(to|about|that)\\s+(\\S.*)$`);
const kindOfDay: Way = (t) => { const m = KIND_OF_DAY.exec(t); return m ? `remind me ${m[1] && !HAS_WHEN.test(m[3]!.split(/\s+and\s+|[,;.?]/)[0]!) ? `${m[1]} ` : ""}${m[2]} ${m[3]}` : null; };
/** "Resched practice 5", "move the session 5:30": the small word is left out. "Move court 5" is a court, and "push practice 15" is how long. */
const TO_AT = re(`^(?:${SO})(move|reschedule|resched|bump|shift|switch|push|change)\\s+((?!(?:to|it\\s+to)\\b)\\S.{1,50}?)\\s+(\\d{1,2}(?::[0-5]\\d)?(?:\\s*[ap]\\.?m\\.?)?)${END}`);
const NUMBERED = /\b(?:to|for|at|by|from|on|in|until|till|and|or|of|the|my|a|an|room|court|field|page|set|week|chapter|step|number|no|unit|lane|gate|section|item|task|option|day|phase|team|group|table|seat|row|floor|suite|apt|apartment|highway|route|exit|version|level|grade|size|round|game|pick|top|last|first|next)$/i;
const moveBare: Way = (t) => { const m = TO_AT.exec(t), h = m && Number(/^\d+/.exec(m[3]!)![0]); return m && h && h <= 12 && !NUMBERED.test(m[2]!) && !/\d$|\b(?:to|at|from)\s+\d/.test(m[2]!) ? `move ${m[2]} to ${colon(m[3]!)}` : null; };
/** "I'm not doing anything Friday, cancel it all", "sick tomorrow, clear everything". */
const OFF_WORDS = "(?:cancel|clear|wipe|call\\s+off|scrap|ditch|nix|kill|axe|scratch|drop|get\\s+rid\\s+of)";
const ALL_OFF = `(?:call\\s+(?:it\\s+all|everything|all\\s+of\\s+it|the\\s+whole\\s+(?:day|thing))|${OFF_WORDS}\\s+(?:(?:it\\s+)?all|everything|all\\s+of\\s+(?:it|that|them)|the\\s+whole\\s+(?:day|thing)|that\\s+(?:whole\\s+)?day|my\\s+(?:whole\\s+)?day))(?:\\s+off)?`;
const OFF_THEN = re(`^(?:(?:i|we)(?:['\\u2019](?:m|re|ll|ve))?\\s+)?(?:(?:am|are|will|just|can['\\u2019]?t|won['\\u2019]?t|not|be|gonna|going\\s+to|able\\s+to|probably)\\s+)*(?:(?:doing|do|making|make|handling|handle|going|go|have|got)\\s+(?:anything|nothing|shit|anywhere|any\\s+of\\s+it|it)|staying\\s+(?:home|in)|tak(?:e|ing)|sick|out|off|gone|away|here|busy|too\\s+\\w+)?\\s*(?:on\\s+)?(${DAY})(?:\\s+off)?${STOP}${SO}${ALL_OFF}${END}`);
const FLIP_OFF = re(`^${SO}(?:${OFF_WORDS}\\s+(?:it\\s+all|all\\s+of\\s+it|the\\s+whole\\s+(?:day|thing))|call\\s+(?:it\\s+all|everything|all\\s+of\\s+it|the\\s+whole\\s+(?:day|thing))\\s+off)\\s+(?:on\\s+|for\\s+)?(${DAY})${END}`);
const WHATS_ON = re(`^(?:.{3,60}?\\s+so\\s+)?${SO}${OFF_WORDS}\\s+(?:everything|whatever|anything|all\\s+(?:the\\s+)?(?:stuff|things)?)\\s*(?:(?:that\\s+)?(?:i(?:['\\u2019]ve\\s+got|\\s+have|\\s+got)|is|['\\u2019]s))?(?:\\s+(?:going\\s+on|scheduled|planned|booked|on(?:\\s+(?:my|the)\\s+(?:calendar|schedule))?|happening))*\\s+(?:on\\s+|for\\s+)?(${DAY})${END}`);
const allOff: Way = (t) => { const m = OFF_THEN.exec(t) ?? FLIP_OFF.exec(t) ?? (/^cancel everything \S+$/i.test(t) ? null : WHATS_ON.exec(t)); return m ? `cancel everything ${m[1]}` : null; };
/** "I finished the top two, you can mark those done", "cross off the first couple, those are done": said twice, and done once. */
const MARK = `(?:mark|check|tick|cross|take|knock)\\s+(?:off\\s+)?(?:${IT}|both|all\\s+of\\s+(?:them|those))(?:\\s+(?:both|all|two|ones))?(?:\\s+off)?(?:\\s+(?:of\\s+)?(?:my|the)\\s+list)?(?:\\s+(?:as\\s+)?(?:done|finished|completed?))?`;
const DID_MARK = re(`^(?:(?:i|we)(?:['\\u2019]ve)?\\s+)?(?:(?:just|already|finally)\\s+)*(?:finished|did|done|completed|knocked\\s+out|took\\s+care\\s+of|got\\s+through|handled|wrapped\\s+up)\\s+(?:with\\s+)?(\\S.*?)${STOP}${SO}${MARK}${END}`);
const MARK_SAID = re(`^${SO}(?:mark|check|tick|cross|take|knock)\\s+(?:off\\s+)?(\\S.*?)(?:\\s+off)?(?:\\s+(?:of\\s+)?(?:my|the)\\s+list)?${STOP}(?:${IT}|they|both|all\\s+of\\s+(?:them|those))(?:['\\u2019]?(?:re|s)|\\s+(?:are|is))\\s+(?:(?:all|both|already)\\s+)*(?:done|finished|completed?|taken\\s+care\\s+of)${END}`);
const ARE_DONE = re(`^${SO}(\\S.{2,60}?)\\s+(?:is|are|got|both\\s+got)\\s+(?:(?:all|both|already|now)\\s+)*(?:done|finished|completed?|taken\\s+care\\s+of|handled)${STOP}${SO}${MARK}${END}`);
const FEW = /^(?:the\s+)?(?:top|first)\s+(?:couple|pair)(?:\s+(?:of\s+)?(?:them|those|these|ones|tasks|things))?$/i;
const DONE_WITH = /^(?:(?:i['\u2019]?m|i\s+am|we['\u2019]?re|all)\s+)?(?:done|finished)\s+with\s+((?:the\s+)?(?:first|last|top|second|third)\b.*)$/i;
const doneThen: Way = (t) => { const w = DONE_WITH.exec(t); if (w) return `mark ${/^the\b/i.test(w[1]!) ? "" : "the "}${clean(w[1]!)} done`; return doneSaid(t); };
const doneSaid: Way = (t) => { const m = DID_MARK.exec(t) ?? ARE_DONE.exec(t) ?? MARK_SAID.exec(t); if (!m || (POINTS.test(m[1]!) && words(m[1]!) < 2)) return null; return `mark ${FEW.test(m[1]!) ? "the first two" : clean(m[1]!).replace(/^(?:the\s+)?top\s+(?=(?:two|three|four|five|\d)\b)/i, "the first ")} done`; };

// ---- THE DAY SAID FIRST ----

/** "Friday I need to pay the power bill", "tomorrow I gotta call Kim". What he HAS that day is his calendar's, and is read as it stands. */
const DAY_THEN = re(`^(?:on\\s+|by\\s+)?(${DAY}),?\\s+((?:i|we)\\s+(?:(?:really|also|still|just)\\s+)*(?:(?:need|have|got|ought)\\s+to|gotta|should|must))\\s+(\\S.*)$`);
const dayThen: Way = (t) => { const m = DAY_THEN.exec(t); return m && sureTask(m[3]!) && !HAS_WHEN.test(m[3]!) && !/\s(?:and|then)\s|[,;?]/i.test(m[3]!) ? `${m[2]} ${m[3]!.replace(/[.!]+$/, "")} ${m[1]}` : null; };
/** "By Friday the electric bill, it's gotta be paid": the thing and the day first, and then what has to happen to it. */
const GOTTA_BE = re(`^(?:(?:by|before|on)\\s+)?(?:(${DAY})[,\\s]+)?((?:the|my|our)\\s+\\S.{1,40}?)(?:['\\u2019]s)?[,\\s]+((?:it|that|they)(?:['\\u2019]s|['\\u2019]ve|\\s+has|\\s+have)?\\s+)?(?:(?:has|have|needs?|got|gotta|supposed)\\s+(?:to\\s+)?)+(?:be|get)\\s+(paid|sent|mailed|returned|signed|cleaned|washed|fixed|ordered|booked|renewed|cancell?ed|picked\\s+up|dropped\\s+off)(?:\\s+(?:(?:by|on|before)\\s+)?(?:${DAY}[,\\s]+(?:no[,\\s]+wait|wait[,\\s]+no|no|actually|i\\s+mean)[,\\s]+)?(${DAY}))?${END}`);
const gottaBe: Way = (t) => { const m = GOTTA_BE.exec(t), day = m && (m[1] ?? m[5]); return m && day && !(m[1] && m[5]) && !SAYS.test(m[2]!) ? `${m[2]} has to be ${m[4]}${day ? ` by ${day}` : ""}` : null; };
/** "Put paying the electric down for Friday", "put Marco down for tomorrow at 5", "schedule me with Marco Friday at 5", "put milk on there". */
const PUT_DOWN = /^(?:please\s+)?(?:put|pencil|slot|mark|write|sign)\s+(?!(?:me|it|that|this|them|us)\b)(\S.{1,60}?)\s+down\s+(?:for|on|at)\s+(\S.{1,40})$/i, PENCIL = /^(?:please\s+)?(?:pencil|slot)\s+(?:in\s+)?(?!(?:me|it|that|this|them|us)\b)(\S.{1,60}?)(?:\s+in)?\s+(?:(?:for|on|at)\s+)?(\S.{1,40})$/i;
const WITH_ME = /^(?:please\s+)?(?:schedule|put|pencil|slot)\s+me\s+(?:(?:in|down|up)\s+)?with\s+(\S.*)$/i, ON_THERE = /^(?:please\s+)?(?:put|stick|throw|get)\s+(\S.{1,60}?)\s+(?:on|onto)\s+(?:there|here|it)(?:\s+(?:too|somewhere))?[.!]*$/i;
/** "Put lunch with Hank on there Friday at noon": and when. "Throw buy tape on my list somewhere": where on it is nothing. */
const THERE_AT = /^(?:please\s+)?(?:put|stick|throw|get|add)\s+(\S.{1,60}?)\s+(?:on|onto|in)\s+(?:there|here)\s+(\S.{1,40}?)[.!]*$/i, SOMEWHERE = /^(?:please\s+)?(?:put|stick|throw|toss|slap|get|add)\s+(\S.{1,80}?)\s+(?:on|onto|to)\s+(?:my|the)\s+(?:list|to-?\s?do(?:\s+list|s)?|tasks)\s+(?:somewhere|some\s+place|someplace)[.!]*$/i;
const putDown: Way = (t_) => {
  const t = t_.replace(/[.!]+$/, ""), d = PUT_DOWN.exec(t), w = d?.[2]?.trim();
  if (d && w && isWhenOnly(w)) return `${STEM.has(d[1]!.split(/\s+/)[0]!.toLowerCase()) ? "i need to " : ""}${stem(d[1]!)} ${w}`;
  const p = PENCIL.exec(t);
  if (p && isWhenOnly(p[2]!)) return `${p[1]} ${p[2]}`;
  const me = WITH_ME.exec(t);
  if (me && HAS_WHEN.test(me[1]!)) return me[1]!;
  const there = THERE_AT.exec(t), some = SOMEWHERE.exec(t);
  if (there && isWhenOnly(there[2]!) && !POINTS.test(there[1]!)) return `${sureTask(there[1]!) ? "i need to" : "add"} ${there[1]} ${sureTask(there[1]!) ? there[2]!.replace(/^for\s+/i, "") : there[2]}`;
  if (some && !POINTS.test(some[1]!)) return `add ${some[1]} to my list`;
  const on = ON_THERE.exec(t);
  // "Put milk on there" is the list. "Put your finger on it", "put a rush on it" are not.
  // "Put find out who fixes the scoreboard on there": it says what to do, so there is his list, and it is not an order to go and find out.
  if (on && (sureTask(on[1]!) || /^(?:find|figure)\s+out\b|^look\s+into\b|^see\s+(?:if|about)\b/i.test(on[1]!)) && !HAS_WHEN.test(on[1]!) && !POINTS.test(on[1]!)) return `add ${on[1]} to my list`;
  return on && !POINTS.test(on[1]!) && !(/\s(?:on|onto)\s+it(?:\s+too)?$/i.test(t) && /^(?:an?|your|some|the|my)\s/i.test(on[1]!)) && !/^(?:an?\s+|your\s+|my\s+|the\s+)?(?:fingers?|eyes?|hands?|rush|hold|lid|label|pin|stop)\b/i.test(on[1]!) ? `add ${on[1]}` : null;
};
/** "Add two things for tomorrow: ...": how many there are is not the first one's name. */
const HOW_MANY = re(`^(?:(?:please|can\\s+you|could\\s+you)\\s+)*(?:(?:add|put|schedule|save|get)\\s+(?:in\\s+|down\\s+)?|(?:i(?:['\\u2019]ve)?\\s+)?(?:have|got)\\s+)(?:these\\s+|those\\s+)?(?:\\d|two|three|four|five|six|seven|eight|a\\s+few|a\\s+couple(?:\\s+of)?|some|several)\\s+(?:things|events|appointments|stuff)\\s+(?:(?:to|on)\\s+my\\s+(?:calendar|schedule)\\s+)?(?:for\\s+|on\\s+)?(${DAY})\\s*[,:;-]?\\s+(\\S.*)$`);
const howMany: Way = (t) => { const m = HOW_MANY.exec(t); return m && /\d/.test(m[2]!) ? `${m[1]} ${m[2]}` : null; };

// ---- TO KEEP ----

const TO_KEEP = "(?:make|take|jot|write|put|save|add|keep|log|record|leave|drop|note)";
/** "I got an idea, uh, summer camp in August", "jot this idea down: ...", "save an idea for me ...". */
const IDEA = re(`^(?:(?:please|can\\s+you|could\\s+you)\\s+)*(?:(?:i(?:['\\u2019]ve)?\\s+)?(?:just\\s+)?(?:got|had|have)\\s+(?:an|this|another)\\s+(?:new\\s+|good\\s+|great\\s+)?idea(?:\\s+for\\s+you)?|here(?:['\\u2019]?s|\\s+is)\\s+an\\s+idea|${TO_KEEP}\\s+(?:down\\s+)?(?:me\\s+)?(?:this|an|another|my|the)\\s+(?:new\\s+)?idea(?:\\s+down)?(?:\\s+(?:for\\s+me|of\\s+mine))?)[\\s,:;.-]+(?:(?:to|of|about)\\s+(?:maybe\\s+)?)?(\\S.*)$`);
/** "Make a note, coach said practice is indoors", "save this coach said ...", "remember that Coach told me ...": what somebody said is a note, and who said it is in it. */
const NOTE = re(`^(?:(?:please|can\\s+you|could\\s+you)\\s+)*${TO_KEEP}\\s+(?:down\\s+)?(?:me\\s+)?(?:an?|this|another)\\s+(?:quick\\s+|little\\s+|new\\s+)?note(?:\\s+(?:down|of\\s+this|here|for\\s+me))?[\\s,:;.-]+(?:(?:that|saying|and\\s+say)\\s+)?(?!(?:to|on|in|for|about|under|from|of|with|and|called|titled|named)\\b)(\\S.*)$`);
const SAVE_THIS = re(`^(?:(?:please|can\\s+you|could\\s+you)\\s+)*(?:save|keep|remember|note|log|record|(?:write|jot|put|take)\\s+(?:this\\s+)?down)\\s*(?:this|that|here)?(?:\\s+(?:down|for\\s+me))?[\\s,:;.-]+(?:that\\s+)?(?=(?:my\\s+|the\\s+)?[A-Za-z][\\w'\\u2019-]*(?:\\s+[A-Z][\\w'\\u2019-]*)?\\s+(?:said|says|told\\s+(?:me|us)|mentioned|wants|asked)\\b)(\\S.*)$`);
/** "Coach was just telling me practice is moving indoors", "practice is going indoors, Coach told me": who said it, and then what. */
const TELLING = re(`^${WHOM}\\s+(?:was|is|just\\s+got\\s+done)\\s+(?:just\\s+)?(?:telling|saying\\s+to)\\s+(?:me|us)\\s+(?:that\\s+|how\\s+)?(\\S.{6,})$`), WHO_TOLD = re(`^(\\S[^?]{8,120}?)\\s*,\\s*${WHOM}\\s+(?:just\\s+)?(?:told\\s+(?:me|us)|said|says|was\\s+saying)(?:\\s+so)?[.!]*$`);
/** "Practice inside for January per coach". "$20 per kid" is a price. */
const PER = re(`^(\\S[^?]{8,100}?)\\s*,?\\s+(?:as\\s+)?(?:per|according\\s+to)\\s+(?!(?:person|kid|player|team|family|day|week|month|hour|game|session|head|night|year|each|class|lesson|lb|pound|mile|minute|item|unit|usual)\\b)${WHOM}[.!]*$`);
const saidBy: Way = (t) => {
  const a = TELLING.exec(t) ?? null, b = a ? null : WHO_TOLD.exec(t) ?? PER.exec(t), who = a?.[1] ?? b?.[2], what = a?.[2] ?? b?.[1];
  if (!who || !what || /^(?:i|we|you|he|she|they|it|that|somebody|someone|nobody)$/i.test(who) || POINTS.test(what)) return null;
  const f = /^((?:for|in|on|starting|from)\s+\w+(?:\s+\w+)?)\s+(?=\S+\s+(?:is|are|will|was|has|moves?|starts?)\b)/i.exec(what);
  return `${who} said ${f ? `${what.slice(f[0].length)} ${inside(f[1]!)}` : what}`;
};
const noteIt: Way = (t) => {
  const i = IDEA.exec(t);
  if (i && words(i[1]!) > 1) return `idea: ${i[1]}`;
  const n = NOTE.exec(t) ?? SAVE_THIS.exec(t);
  return n && words(n[1]!) > 2 && !sureTask(n[1]!) ? `note: ${n[1]}` : null;
};
/** "Put down that I paid 42", "42 paid": he paid it. */
const THAT_I = re(`^(?:please\\s+)?(?:put|write|note|jot|log|mark|record|add|save)\\s+(?:down\\s+)?(?:that|how)\\s+((?:i|we)\\s+(?:just\\s+)?(?:paid|spent|owe|got|gave|bought|made|deposited|lent)\\b.*)$`), SUM_PAID = /^(\$?\s?\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:dollars|bucks))?\s+(?:was\s+|got\s+)?(paid|spent)\b(.*)$/i;
/** "Gas was 42", "42 bucks went to gas", "it came out to 42 bucks so log that for gas": bought and paid. Only what people buy, or an amount said as money:
 *  "practice was 90 minutes" is no money at all. */
const MONEY = "(?:\\$\\s?\\d[\\d,]*(?:\\.\\d{1,2})?|\\d[\\d,]*(?:\\.\\d{1,2})?\\s*(?:dollars|bucks))", ANY_SUM = "(?:\\$\\s?)?\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s*(?:dollars|bucks))?";
const WAS_SUM = re(`^(?:my\\s+)?(${BOUGHT})\\s+(?:was|were|ran(?:\\s+me)?|cost(?:\\s+me)?|came\\s+(?:out\\s+)?to)\\s+(?:about\\s+|like\\s+)?(${ANY_SUM})(?:\\s+(today|yesterday|tonight|this\\s+morning|last\\s+night))?[.!]*$`), WENT_TO = re(`^(${MONEY})\\s+(?:went|goes|gone)\\s+(?:to|toward|towards|on|for|into)\\s+(\\S.{1,40}?)(?:\\s+(today|yesterday))?[.!]*$`);
const FOR_THAT = re(`\\b(?:it|that)\\s+(?:came\\s+(?:out\\s+)?to|was|cost(?:\\s+me)?|ran\\s+me)\\s+(?:about\\s+|like\\s+)?(${MONEY})${STOP}${SO}(?:log|put|record|save|track|add|mark|file|count)\\s+(?:that|it|this)\\s+(?:down\\s+)?(?:for|as|under|to)\\s+(\\S.{1,30}?)${END}`);
/** "Gas just now 42 bucks": what, and how much. */
const GAS_SUM = re(`^(?:for\\s+)?(${BOUGHT})\\s+(?:(?:just\\s+now|right\\s+now|earlier|this\\s+morning)\\s+(?:for\\s+)?(?=${MONEY}[.!]*$)|(?=${MONEY}\\s+just\\s+now[.!]*$))(${MONEY})(?:\\s+just\\s+now)?[.!]*$`);
/** "I put 60 in the tank", "filled up the truck, 60 bucks", and what he wants it kept as after it. */
const IN_TANK = re(`^(?:(?:i|we)(?:['\u2019]ve)?\\s+)?(?:(?:just|also)\\s+)*(?:(?:put|threw|pumped|dropped)\\s+(?:about\\s+|like\\s+|another\\s+)?(?:(${ANY_SUM})\\s+(?:worth\\s+)?(?:of\\s+gas\\s+)?in(?:to)?\\s+(?:the\\s+|my\\s+)?(?:gas\\s+)?tank|(${MONEY})\\s+(?:worth\\s+)?(?:of\\s+gas\\s+)?in(?:to)?\\s+(?:the\\s+|my\\s+)?(?:truck|car|van|suv|jeep))|(?:filled|gassed|topped)\\s+(?:(?:up|off)\\s*)?(?:(?:the|my)\\s+)?(?:tank|truck|car|van|suv|jeep)?(?:\\s+(?:up|off))?${STOP}(?:(?:for|it\\s+was|that\\s+was)\\s+)?(${ANY_SUM}))(?:\\s+(today|yesterday|tonight|this\\s+morning|last\\s+night))?(?:${STOP}(?:(?:and|so)\\s+)?(?:log|put|record|save|track|add|mark|file|count)\\s+(?:that|it|this)\\s+(?:down\\s+)?(?:for|as|under|to)\\s+(?:gas|fuel))?[.!]*$`);
const bought: Way = (t) => { const k = IN_TANK.exec(t); if (k) return `spent ${k[1] ?? k[2] ?? k[3]} on gas${k[4] ? ` ${k[4]}` : ""}`; const j = GAS_SUM.exec(t); if (j) return `spent ${j[2]} on ${j[1]!.replace(/^the\s+/i, "")}`; const w = WAS_SUM.exec(t); if (w) return `spent ${w[2]} on ${w[1]!.replace(/^the\s+/i, "")}${w[3] ? ` ${w[3]}` : ""}`; const g = WENT_TO.exec(t); if (g && !sureTask(g[2]!)) return `spent ${g[1]} on ${g[2]}${g[3] ? ` ${g[3]}` : ""}`; const f = FOR_THAT.exec(t); return f ? `spent ${f[1]} on ${f[2]}` : null; };
/** "Just filled the truck up and that was $42 for gas": where he was, and then what it came to. A price somebody gave him is not one he paid. */
const THAT_FOR = re(`^(?:(\\S.{0,90}?)[,\\s]+(?:(?:and|so)\\s+)?)?(?:it|that)(?:['\\u2019]s|\\s+was|\\s+came\\s+(?:out\\s+)?to|\\s+cost(?:\\s+me)?|\\s+ran\\s+me)\\s+(?:about\\s+|like\\s+)?(${MONEY})\\s+(?:for|on|in)\\s+(${BOUGHT})${END}`), WAS_THERE = /\b(?:filled|stopped|went|hit|grabbed|picked\s+up|bought|paid|ran|swung|came\s+from|left|just|got)\b/i, NOT_PAID = /\b(?:quoted?|estimate|asking|wants?|remind|text|tell|call|email|add|send|order|if|would|could|will)\b/i;
/** "I just dropped 42 bucks": spent. "I dropped 42 pounds" is weight. */
const DROPPED = /^((?:i|we)(?:['\u2019]ve)?\s+(?:(?:just|already|also)\s+)*)(?:dropped|blew|coughed\s+up|burned)\s+(?=(?:about\s+|like\s+|another\s+)?(?:\$\s?\d|\d[\d,.]*\s*(?:dollars|bucks)\b))/i;
/** "42 bucks, that's what I paid", "I paid out 42 bucks". */
const THATS_PAID = re(`^(${ANY_SUM})\\s*,?\\s*(?:that(?:['\\u2019]?s|\\s+is|\\s+was)|is|was)\\s+(?:what|how\\s+much|all)\\s+(?:i|we)\\s+(?:just\\s+|ended\\s+up\\s+|had\\s+to\\s+)?(pay(?:ing)?|paid|spen(?:t|d|ding)|gave|giv(?:e|ing))(\\s+(?:for|on|at)\\s+\\S.*?)?[.!]*$`), PAID_OUT = /\b(?:paid|shelled|forked|laid)\s+(?:out|over)\s+(?=(?:about\s+)?\$?\s?\d)/i;
const money: Way = (t) => {
  const at = THAT_FOR.exec(t);
  if (at && (!at[1] || (WAS_THERE.test(at[1]) && !NOT_PAID.test(at[1])))) return `spent ${at[2]} on ${at[3]!.replace(/^the\s+/i, "")}`;
  if (DROPPED.test(t)) return t.replace(DROPPED, "$1spent ");
  const p = THATS_PAID.exec(t);
  if (p) return `i ${/^spen/i.test(p[2]!) ? "spent" : "paid"} ${p[1]}${p[3] ?? ""}`;
  if (PAID_OUT.test(t)) return t.replace(PAID_OUT, "paid ");
  const i = THAT_I.exec(t); if (i) return i[1]!; const s = SUM_PAID.exec(t); return s && !/\bby\b/i.test(s[3]!) ? `i ${s[2]!.toLowerCase()} ${s[1]}${s[3]}` : null; };

// ---- WORDS FOR SOMEBODY ----

const A_TEXT = "(?:quick\\s+|little\\s+)?(text|email|message|note)(?:\\s+message)?", TELLS_THEM = "(?:(?:and|to)\\s+)?(?:(?:just|please)\\s+)*(?:say(?:ing|s)?|tell(?:ing)?\\s+(?:him|her|them)|let(?:ting)?\\s+(?:him|her|them)\\s+know|that\\s+says)\\s+(?:in\\s+(?:there|it)\\s+)?(?:that\\s+)?";
/** "Send a text over to Marco and just say I'm running late", "Marco needs a text that says I paid 42", "I'm running late, text Marco that", "Coach needs to
 *  know the new time so put that in an email and send it". */
const TEXT_TO = re(`^${SO}(?:get|send|shoot|fire|drop|write|put\\s+together)\\s+(?:off\\s+|out\\s+)?an?\\s+${A_TEXT}\\s+(?:(?:out|over|off)\\s+)?to\\s+${WHOM}(?:\\s+for\\s+me)?[,\\s]+${TELLS_THEM}(\\S.*?)[.!?]*$`);
const NEEDS_A = re(`^${WHOM}\\s+(?:needs|should\\s+get|gets|wants)\\s+an?\\s+${A_TEXT}\\s+${TELLS_THEM}(\\S.*?)[.!]*$`);
const SAID_THEN = re(`^((?:i|we|my|the|practice|it)\\b[^?]{4,90}?)${STOP}${SO}(text|email|message|tell)\\s+${WHOM}\\s+(?:that|this|so)${END}`);
const HAS_TO_KNOW = re(`^(?:(?:so|now|and|ok)\\s+)*${WHOM}\\s+(?:(?:is|are)\\s+)?(?:(?:gonna|going\\s+to|will|also|really)\\s+)*(?:needs?|has|have|should|wants?|ought)\\s+(?:to\\s+)?(?:know|hear|get\\s+told)\\s+(?:about\\s+)?(\\S.{2,60}?)${STOP}${SO}(?:(?:put|stick|write|type|get)\\s+(?:that|it)\\s+(?:up\\s+)?(?:in|into|as)\\s+an?\\s+(email|text|message)|(?:send|shoot|write)\\s+(?:him|her|them|it|that)\\s+(?:in\\s+)?an?\\s+(email|text|message)|(email|text|message)\\s+(?:him|her|them|it|that))(?:\\s+and\\s+send\\s+(?:it|that)(?:\\s+(?:off|over|out))?)?${END}`);
const DECIDED = /^(?:i|we)(?:['\u2019]ve|\s+have)?\s+(?:(?:just|finally|already|officially)\s+)*decided\b/i;
/** "Email the new time over to Coach": who it is for, said last. "Email it to Coach" waits for what "it" is. */
const OVER_TO = re(`^${SO}(email|text)\\s+((?:the|my|our|his|her|their|that|this|a|an)\\s+\\S.{1,50}?)\\s+(?:(?:over|off|out|along)\\s+)?to\\s+${WHOM}${END}`);
const byWay = (w: string) => (/^email$/i.test(w) ? "email" : /^tell$/i.test(w) ? "tell" : "text");
const sayTo: Way = (t) => {
  const a = TEXT_TO.exec(t);
  if (a) return `${byWay(a[1]!)} ${a[2]} that ${a[3]}`;
  const o = OVER_TO.exec(t);
  if (o && !/\b(?:email|text|message|picture|photo|file)$/i.test(o[2]!)) return `${byWay(o[1]!)} ${o[3]} ${o[2]}`;
  const n = NEEDS_A.exec(t);
  if (n && !/^(?:i|we|he|she|it|they|somebody|someone)$/i.test(n[1]!)) return `${byWay(n[2]!)} ${n[1]} that ${n[3]}`;
  const k = HAS_TO_KNOW.exec(t);
  if (k && !/^(?:i|we|he|she|it|they|you)$/i.test(k[1]!)) return `${byWay((k[3] ?? k[4] ?? k[5])!)} ${k[1]} ${k[2]}`;
  const s = SAID_THEN.exec(t);
  if (!s || /^(?:me|you|him|her|them|it)$/i.test(s[3]!) || NEEDS.test(s[1]!)) return null;
  // What he decided is his to keep as well as theirs to be told: it was only ever put in the text.
  const told = `${byWay(s[2]!)} ${s[3]} that ${clean(s[1]!)}`;
  return DECIDED.test(s[1]!) ? `${clean(s[1]!)}. ${told}` : told;
};

// ---- SOMEBODY TO CALL, SOMETHING TO FIND ----

const APPT = "(?:appointment|appt|reservation|booking|order|visit|table|delivery|pickup|cleaning|checkup|check-up)", FIX = "(?:reschedul(?:e|ed)|mov(?:e|ed)|chang(?:e|ed)|cancel(?:led|ed)?|push(?:ed)?|confirm(?:ed)?|book(?:ed)?)";
const plainFix = (v: string) => ({ r: "reschedule", m: "move", p: "push", b: "book" } as Record<string, string>)[v[0]!.toLowerCase()] ?? (/^ch/i.test(v) ? "change" : /^ca/i.test(v) ? "cancel" : "confirm");
const RING_UP = re(`^${SO}(?:call|phone|ring|buzz|dial)\\s+(?:up\\s+)?((?:the\\s+|my\\s+)?[\\w'\\u2019-]+(?:\\s+(?:office|shop|place|clinic|guy))?)[,\\s]+(?:and\\s+|to\\s+)?(${FIX})\\s+(?:me|(?:my|the|our)\\s+((?:[\\w'\\u2019-]+\\s+){0,2}${APPT}))${END}`);
const GIVE_CALL = re(`^${SO}(?:give|shoot)\\s+(\\S.{1,40}?)\\s+an?\\s+(?:quick\\s+)?(?:call|ring|buzz)\\b(.*)$`);
/** "I need my dentist appointment moved, give them a call". */
const NEED_MOVED = re(`^(?:(?:i|we)\\s+)?(?:need|want|have)\\s+(?:to\\s+(?:get|have)\\s+)?(?:my|our|the)\\s+([\\w'\\u2019-]+(?:\\s+[\\w'\\u2019-]+)?)\\s+(${APPT})\\s+(${FIX})${STOP}${SO}(?:give\\s+(?:them|him|her)\\s+a\\s+(?:call|ring)|(?:call|phone|ring)\\s+(?:them|him|her)(?:\\s+up)?)${END}`);
/** "Dentist appointment, call and move it", "my dentist appointment's not going to work so can you give them a call and get that moved": whose it is comes first. */
const CALL_THEM = "(?:give\\s+(?:them|him|her)\\s+a\\s+(?:call|ring)|(?:call|phone|ring)(?:\\s+(?:them|him|her))?(?:\\s+up)?)";
const APPT_CALL = re(`^(?:(?:my|our|the)\\s+)?([\\w'\\u2019-]+)\\s+(${APPT})\\b.{0,50}?${STOP}${SO}${CALL_THEM}\\s+(?:and|to|n)\\s+(?:see\\s+if\\s+(?:they|you)\\s+can\\s+)?(?:get\\s+(?:it|that)\\s+(${FIX})|(${FIX})\\s+(?:it|that))${END}`);
/** "Need my appointment moved, call the dentist". */
const FIX_CALL = re(`^(?:(?:i|we)\\s+)?(?:need|want|have)\\s+(?:to\\s+(?:get|have)\\s+)?(?:my|our|the)\\s+(${APPT})\\s+(${FIX})${STOP}${SO}(?:call|phone|ring)\\s+(?:up\\s+)?((?:the|my|our)\\s+[\\w'\\u2019-]+(?:\\s+office)?)${END}`);
/** "I gotta get out to Boston and I need a flight, can you get that booked", "Boston is where I gotta go, book me a flight". */
const GET_THERE = re(`^(?:i|we)(?:['\\u2019]ve)?\\s+(?:gotta|got\\s+to|need\\s+to|have\\s+to|(?:am|are)?\\s*(?:going|supposed)\\s+to|want\\s+to)\\s+(?:get|go|be|fly|head|travel)\\s+(?:(?:out|over|down|up|back)\\s+)?(?:to|in)\\s+(\\S.{1,40}?)${STOP}${SO}(?:(?:i|we)(?:['\\u2019](?:m|re|ll))?\\s+(?:(?:am|gonna|going\\s+to|will)\\s+)*(?:need|want)\\s+)?(an?\\s+\\w+(?:\\s+\\w+)?|flights?|tickets?)${STOP}${SO}(?:(?:get|have)\\s+(?:that|it|one)\\s+(?:booked|sorted|set\\s+up)|book\\s+(?:me\\s+)?(?:it|that|one))${END}`), WHERE_TO = re(`^([A-Z][\\w'\\u2019-]+(?:\\s+[A-Z][\\w'\\u2019-]+)?)\\s+is\\s+where\\s+(?:i|we)(?:['\\u2019]m|['\\u2019]re)?\\s+(?:\\w+\\s+){0,2}?(?:go|be|going|headed|heading|headin|fly|flying|need)\\b.{0,20}?${STOP}${SO}(book|find|get)\\s+me\\s+(an?\\s+\\w+(?:\\s+\\w+)?)${END}`);
/** "I'm paying way too much for my phone so find me a plan that's cheaper". */
const PAY_LESS = re(`^(?:i\\s+(?:feel\\s+like|think|bet)\\s+)?(?:i|we)(?:['\\u2019](?:m|re))?\\s+(?:(?:am|are|just)\\s+)*(?:paying|spending|pay|spend)\\s+(?:(?:way|far|so)\\s+)*(?:too\\s+much|a\\s+lot|so\\s+much)\\s+(?:for|on)\\s+(?:my|our|the)\\s+(\\S.{1,30}?)${STOP}${SO}(?:look\\s+around\\s+(?:and\\s+)?|shop\\s+around\\s+(?:and\\s+)?)?find\\s+(?:me\\s+|us\\s+)?an?\\s+(\\S.*?)${END}`);
const sentFor: Way = (t) => {
  const a = APPT_CALL.exec(t);
  if (a && !/^(?:my|the|our|need|want|new|next|this|that|an?)$/i.test(a[1]!)) return `call the ${a[1]!.replace(/['\u2019]s$/i, "")} and ${plainFix(a[3] ?? a[4]!)} my ${a[2]}`;
  const f = FIX_CALL.exec(t);
  if (f) return `call ${f[3]} and ${plainFix(f[2]!)} my ${f[1]}`;
  const g = GET_THERE.exec(t);
  if (g) return `book me ${/^an?\s/i.test(g[2]!) ? g[2] : `a ${g[2]}`} to ${clean(g[1]!)}`;
  const w = WHERE_TO.exec(t);
  if (w) return `${w[2]!.toLowerCase()} me ${w[3]} to ${w[1]}`;
  const l = PAY_LESS.exec(t);
  if (!l) return null;
  const put = /^(\w+)\s+(?:that['\u2019]?s|that\s+is|which\s+is)\s+(\w+)$/i.exec(clean(l[2]!));
  return put ? `find me a ${put[2]} ${clean(l[1]!)} ${put[1]}` : `find me a ${clean(l[2]!)} for my ${clean(l[1]!)}`;
};
const phone: Way = (t) => {
  const n = NEED_MOVED.exec(t);
  if (n) return `call the ${n[1]!.replace(/['\u2019]s$/i, "")} and ${plainFix(n[3]!)} my ${n[2]}`;
  const r = RING_UP.exec(t);
  if (r) { const who = /^(?:the|my)\s/i.test(r[1]!) || /^[A-Z]/.test(r[1]!) ? r[1] : `the ${r[1]}`, to = `call ${who} and ${plainFix(r[2]!)} my ${r[3] ?? "appointment"}`; return to === t ? null : to; }
  const g = GIVE_CALL.exec(t);
  return g && !POINTS.test(g[1]!) ? `call ${g[1]}${g[2]}` : null;
};
/** "Look around for a phone plan that costs less", "find cheaper phone plan", "get me a better deal": out in the world, for somebody to find. */
const LOOK_ROUND = /^(?:(?:please|can\s+you|could\s+you)\s+)*(?:look|shop|search|hunt|poke|ask)\s+around\s+for\s+(?=\S)/i, FIND_A = /^(?:(?:please|can\s+you|could\s+you)\s+)*(?:find|get)\s+(?:me\s+|us\s+)?(?:(an?|some)\s+)?(?=(?:cheaper|better|faster|closer|nicer|cheap|decent|less\s+expensive)\s+\S)/i;
/** "I want to go into tomorrow ready to go, walk me through what I need to know". */
const READY = re(`^(?:i|we)\\s+(?:want|need|have|would\\s+like)\\s+to\\s+(?:go|head|walk|come)\\s+into\\s+(${DAY})\\s+(?:all\\s+)?(?:ready|prepared|prepped|sharp|set)\\b.*$`);
/** "I need to make sure I get the electric bill paid Friday": to pay it. */
const SURE_I = /^((?:i|we)\s+(?:(?:just|really|also|still)\s+)*(?:need\s+to|have\s+to|gotta|got\s+to|want\s+to|should|must))\s+make\s+sure\s+(?:that\s+)?(?:i|we|to)\s+(?:(?:don['\u2019]?t|do\s+not)\s+forget\s+to\s+|remember\s+to\s+)?(?=[a-z])/i, GET_PAID = /^((?:i|we)\s+(?:need\s+to|have\s+to|gotta|got\s+to|want\s+to|should|must))\s+(?:get|have)\s+((?:the|my|our)\s+)?(\S.{1,40}?)\s+paid\b/i;
const AN_ORDER = /^(?:(?:please|can\s+you|could\s+you)\s+)*(?:(?:put|place|get)\s+(?:in\s+)?an\s+order\s+(?:in\s+)?for|get)\s+(\S.*?)(\s+ordered)?[.!]*$/i;
/** "My phone bill is too high, get me a better deal": the reason goes along in the conversation, and what he wants done is the second half. */
const TOO_MUCH = re(`^(?:my|our|the|this)\\s+[\\w'\\u2019 -]{2,40}?\\s+(?:is|are|costs?|keeps?|got|gets?)\\s+(?:\\w+\\s+){0,2}?(?:too|so|way)\\s+[\\w ]{2,20}?${STOP}${SO}(?=(?:get|find|look|shop|switch)\\s+(?:me|us|for|around|into|an?)\\b)`);
/** "Check off first 2 on my list", "top two on the list, they're finished so cross them off": the first two, done. */
const SOME = "(\\d|two|three|four|five)", ON_LIST = "(?:\\s+(?:things?|ones?|tasks?|items?))?(?:\\s+(?:on|off|from|of)\\s+(?:my|the|that)\\s+(?:list|to-?\\s?dos?|tasks))?";
const CHECK_TOP = re(`^${SO}(?:check|cross|tick|mark|knock|scratch)\\s+(?:off\\s+)?(?:(?:the|my|those|these)\\s+)?(first|top|last)\\s+${SOME}${ON_LIST}(?:\\s+(?:off|done|out|complete))?${END}`), TOP_DONE = re(`^(?:(?:the|my|those)\\s+)?(first|top|last)\\s+${SOME}${ON_LIST}[,\\s]+(?:they(?:['\\u2019]re|\\s+are)|are|(?:i|we)(?:['\\u2019]m|\\s+am|['\\u2019]re)\\s+(?:all\\s+)?done\\s+with\\s+(?:them|those))(?:\\s+(?:all\\s+)?(?:done|finished|complete|taken\\s+care\\s+of))?(?:${STOP}${SO}(?:check|cross|tick|mark|take)\\s+(?:them|those|both)(?:\\s+(?:off|done))?)?${END}`);
/** "Yeah I already took care of those top two". */
const DID_TOP = re(`^(?:(?:i|we)(?:['\\u2019]ve)?\\s+)?(?:(?:just|already|finally)\\s+)*(?:finished|did|done|completed|knocked\\s+out|took\\s+care\\s+of|taken\\s+care\\s+of|got\\s+through|handled|wrapped\\s+up)\\s+(?:with\\s+)?(?:(?:the|those|my|these)\\s+)?(first|top|last)\\s+${SOME}${ON_LIST}(?:\\s+already)?${END}`);
const topDone: Way = (t) => { const m = CHECK_TOP.exec(t) ?? TOP_DONE.exec(t) ?? DID_TOP.exec(t); return m ? `mark the ${m[1]!.toLowerCase() === "last" ? "last" : "first"} ${m[2]} done` : null; };
/** "Look for cheaper cell plan", with the "a" left out. Something of his ("look for the keys") is his to look for. */
const LOOK_BARE = /^(?:(?:please|can\s+you|could\s+you)\s+)*(?:look|shop|search|hunt)\s+for\s+(?=(?:cheaper|better|less\s+expensive|nicer|faster)\s+\S)/i;
const outThere: Way = (t) => {
  if (LOOK_BARE.test(t)) return t.replace(LOOK_BARE, "find me a ");
  const r = READY.exec(t);
  if (r) return `get me ready for ${r[1]}`;
  if (SURE_I.test(t)) return t.replace(SURE_I, "I need to ");
  if (GET_PAID.test(t)) return t.replace(GET_PAID, (_all, _i: string, the: string | undefined, what: string) => `I need to pay ${the ?? ""}${what}`);
  if (TOO_MUCH.test(t)) return t.replace(TOO_MUCH, "");
  if (LOOK_ROUND.test(t)) return t.replace(LOOK_ROUND, "find me ");
  const f = FIND_A.exec(t);
  if (f && !/^(?:find|look)\s+me\s+an?\s/i.test(t)) return `find me ${f[1] ?? "a"} ${t.slice(f[0].length)}`;
  const o = AN_ORDER.exec(t);
  return o && (o[2] || /\border\b/i.test(t)) ? `order ${o[1]}` : null;
};

// ---- A CHANGE OF MIND ----

/** "Actually let's do 5:30", "wait 530 instead", "no make that 6": a new time for what was just done. */
const MIND = /^(?:(?:uh+|um+|oh|ok|okay|hmm+|so|yeah|well)[,\s]+)*((?:(?:actually|wait|hold\s+on|on\s+second\s+thoughts?|sorry|nah|no|nope|my\s+bad|you\s+know\s+what)[,.\s]+)*)((?:(?:let['\u2019]?s|can\s+we|could\s+we|we\s+should|i['\u2019]?d\s+rather|i\s+(?:want|meant|mean)(?:\s+to)?|how\s+about|what\s+about|just|maybe|do|make|say|go\s+with|go\s+for|try|set|change|move|have|it|that|to|for)\s+)*)(?:at\s+)?(\S.{0,30}?)(\s+instead)?[.!?]*$/i;
/** "5:30's gonna work better", "not 5, do 5:30". */
const BETTER = /^(?:(?:actually|wait|hold\s+on|no|nah|oh|ok|okay|so|and|yeah|well|sorry|hmm+)[,.\s]+)*(?:i\s+think\s+)?(?:at\s+)?(\S.{0,20}?)(?:['\u2019]s|\s+(?:is|would\s+be|will\s+be|might\s+be|would|will|might))?\s+(?:(?:gonna|going\s+to)\s+)?(?:(?:be|works?)\s+)?(?:(?:way|much|a\s+lot|probably|a\s+little)\s+)?(?:better|best|easier)(?:\s+for\s+(?:me|us|them|everyone|everybody))?[.!]*$/i;
const NOT_DO = /^(?:(?:no|wait|actually|sorry)[,.\s]+)*not\s+(?:at\s+)?(\S.{0,12}?)\s*[,.;]?\s+(?:(?:do|make\s+it|but|it['\u2019]?s|at|say|go\s+with|try)\s+)+(\S.{0,20}?)[.!]*$/i;
const HOURS = "one two three four five six seven eight nine ten eleven twelve".split(" ");
/** "Five" is an hour where a time is all that can stand. */
const hour = (w: string) => { const n = HOURS.indexOf(w.trim().toLowerCase().replace(/^at\s+/, "")); return n < 0 ? w : String(n + 1); };
const clockOf = (w: string) => { const put = normalizeSpoken(colon(hour(clean(w)))), one = /^\d{1,2}(?::\d{2})?$/.test(put) ? `at ${put}` : put; return isWhenOnly(one) && !/^\d{3,}$/.test(put) ? put : null; };
/** How often, said as a change of mind: "actually make that every day". It was asked about as another name for the reminder. */
const HOW_OFTEN = /^(?:every\s+\S.*|each\s+\S.*|daily|nightly|weekly|monthly|yearly|(?:on\s+)?(?:week\s?days|week\s?nights|week\s?ends)|(?:on\s+)?(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days(?:\s*(?:,|and|&|,\s*and)\s*)?)+)$/i;
const newTime: Way = (t) => {
  const b = BETTER.exec(t), better = b && clockOf(b[1]!), n = NOT_DO.exec(t), other = n && clockOf(n[1]!) && clockOf(n[2]!);
  if (better || other) return `actually ${better || other}`;
  const m = MIND.exec(t), when = m && colon(clean(m[3]!));
  if (!m || !when || (!m[1]!.trim() && !(m[4] && m[2]!.trim()) && !m[4])) return null;
  // "Do it Friday instead" says what: "it" is worked out where it always was (itThat.ts). It came out of here as a new thing to do, called Actually.
  if (!m[1]!.trim() && /\b(?:it|that)\b/i.test(m[2]!)) return null;
  // "No, Wednesdays" is another day for it. "No Wednesdays", with no stop after the no, is that day off it (again.ts): it came out as the very day he was taking off.
  if (/^(?:(?:and|but|ok|okay|oh|so|actually|wait)[,\s]+)*no\s+(?:on\s+)?(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days|week\s?(?:ends|days|nights))\b/i.test(t)) return null;
  if (HOW_OFTEN.test(when) && isWhenOnly(when)) return `make it ${when}`;
  const put = normalizeSpoken(when), one = /^\d{1,2}(?::\d{2})?$/.test(put) ? `at ${put}` : put;
  return isWhenOnly(one) && !/^\d{3,}$/.test(put) && (m[2]!.trim() || m[4] || put !== clean(m[3]!)) ? `actually ${put}` : null;
};

// ---- ONE THAT STANDS BY ITSELF IN THE MIDDLE ----

/** "Practice ran late remind me to text coach", said in one breath: a comma where he would have put one. "Tell Kim to remind me" is Kim's. */
const MID = re(`(?<=\\S)(?<!\\b(?:to|you|please|can|could|will|would|not|don['\\u2019]?t|never|and|or|that|it|he|she|they|also|then|just|always|i|app|haigen|jarvis|did))(?<![,.;:!?])\\s+(?:so\\s+)?(?=(?:please\\s+|can\\s+you\\s+|and\\s+)?(?:remind\\s+me\\s+(?:to|about|that|at|i\\s+(?:gotta|got\\s+to|need\\s+to|have\\s+to|should|must))\\b|(?:don['\\u2019]?t|do\\s+not)\\s+let\\s+me\\s+forget\\s+to\\b|set\\s+(?:me\\s+)?a\\s+reminder\\b))`);
const breath: Way = (t) => {
  let s = t;
  // What stands in front has to be a sentence, never the day or the hour it is for.
  const m = MID.exec(s);
  if (m && !isWhenOnly(s.slice(0, m.index)) && words(s.slice(0, m.index)) > 1 && !/^(?:when|if|once|after|before|as\s+soon)\b/i.test(s) && !/^(?:in|at|on|by|every|today|tonight|tomorrow)\b/i.test(s)) s = `${s.slice(0, m.index)}, ${s.slice(m.index + m[0].length)}`;
  s = s.replace(/(,\s*(?:and\s+|then\s+)?)(?:set\s+(?:me\s+)?a\s+reminder|(?:don['\u2019]?t|do\s+not)\s+let\s+me\s+forget)\s+to\b/gi, "$1remind me to");
  s = s.replace(new RegExp(`(^|[,.;!]\\s*|\\s+(?:and|then|also)\\s+)(?:(?:and|then|also)\\s+)*(?:show|give|tell)\\s+me\\s+(${DAY})(?=\\s*[.!?]*$|\\s*[,;])`, "gi"), "$1what's on $2").replace(new RegExp(`(^|[,.;!]\\s*|\\s+(?:and|then|also)\\s+)how(?:['\\u2019]?s|\\s+is|\\s+does)\\s+(?:my\\s+)?(${DAY})(?:\\s+(?:look(?:ing)?|shaping\\s+up))?(?:\\s+like)?(?=\\s*[.!?]*$|\\s*[,;])`, "gi"), (_m, a: string, d: string) => `${a}what's on ${/^(?:week|weekend|month)$/i.test(d) ? `this ${d}` : d}`);
  // "Also what do I have Thursday" with no comma: a question starts a line of its own.
  s = s.replace(/(?<=[a-z])(?:\s+and)?(?:\s+then)?\s*,?\s+(?=also\s+(?:what|when|where|who|how|do\s+i|am\s+i)\b)/i, ", ");
  return s === t ? null : s;
};
/** "Remind me ... text coach" further along the line. */
const INNER = re(`([,.;!]\\s+(?:and\\s+|then\\s+)?${ME})\\s+(?!(?:to|about|that|of|at|on|in|by|for|when|what|who|where|why|how|every|again|later|today|tonight|tomorrow|next|this|the|my|a|an|i|we|it|\\d)\\b)(?=(?:${DOES.join("|")})\\b)`);
const inner: Way = (t) => (INNER.test(t) ? t.replace(INNER, "$1 to ") : null);

// ---- ASKED FOR POLITELY ----

/** "Can you remind me at 9 to call the bank?" is an order with a question's manners. "Can you tell me" and "can you find" ask, and stay as they are. */
const MANNERS = re(`^(?:(?:can|could|would|will)\\s+(?:you|u)|(?:can|could|may)\\s+i\\s+(?:get|have)\\s+you\\s+to|i(?:['\\u2019]?d|\\s+would)?\\s+(?:need|want|like)\\s+you\\s+to|(?:if|whenever)\\s+you\\s+(?:can|could|get\\s+a\\s+(?:chance|minute))[,\\s]+|go\\s+ahead\\s+and|you\\s+can(?:\\s+go\\s+ahead\\s+and)?)\\s*(?:(?:please|just|quickly|maybe|also|kindly|go\\s+ahead\\s+and)\\s+)*(?=(?:remind\\s+me|add|put|save|log|move|push|cancel|delete|remove|schedule|reschedule|mark|check\\s+off|cross\\s+off|set|note|write\\s+down|jot|track|record|change|rename|clear|snooze|undo|remember)\\b(?!.*\\bor\\b.*\\?))`);
const manners: Way = (t) => (MANNERS.test(t) ? t.replace(MANNERS, "").replace(/\?+\s*$/, "") : null);
/** "Ring my mom", "buzz the plumber": a call. "Ring" by itself is jewellery, and "phone Kim" is read as it stands. */
const PHONED = re(`^(${SO})(?:ring|buzz|dial)\\s+(?:up\\s+)?(?=(?:the|my|our|his|her)\\s+\\S|[A-Z][a-z])`);
const phoned: Way = (t) => (PHONED.test(t) ? t.replace(PHONED, "$1call ") : null);

// ---- THE LAST ONE ----

/** "Delete that last task I added", "get rid of the most recent one", "scratch the last one I put in". */
const LAST = re(`^${SO}(?:no\\s+|wait\\s+|actually\\s+)*(?:delete|remove|erase|trash|scratch|scrap|get\\s+rid\\s+of|take\\s+(?:off|out)|drop|kill|lose)\\s+(?:(?:that|the|my|this)\\s+)*(?:very\\s+)?(?:last|latest|most\\s+recent|newest)(?:\\s+(?:one|task|thing|item|entry|to-?\\s?do))?(?:\\s+(?:that\\s+)?(?:i|you|we)\\s+(?:just\\s+)?(?:added|put\\s+in|put\\s+(?:on|down)(?:\\s+there)?|made|said|gave\\s+you|entered|typed|saved|created|told\\s+you(?:\\s+about)?))?(?:\\s+(?:just\\s+now|from\\s+(?:my|the)\\s+list))?${END}`);
/** "Last one delete", "that last one can go, take it off". */
const LAST_THEN = re(`^${SO}(?:(?:that|the|my|this)\\s+)*(?:very\\s+)?(?:last|latest|most\\s+recent|newest)\\s+(?:one|task|thing|item|entry)(?:\\s+(?:i|you)\\s+(?:just\\s+)?(?:added|made|put\\s+in|saved))?(?:\\s*,\\s*|\\s+)(?:can\\s+go(?:[,\\s]+${SO}(?:take\\s+it\\s+(?:off|out)|get\\s+rid\\s+of\\s+it|delete\\s+it|remove\\s+it))?|${SO}(?:delete|remove|erase|trash|scratch|scrap|drop|kill|get\\s+rid\\s+of|take)(?:\\s+(?:it|that))?(?:\\s+(?:off|out))?)${END}`);
/** "Last thing I bought", "last time I talked to Kim", "my last purchase": asked with the front of it left off. "Last thing I bought was a glove" tells. */
const LAST_ASKED = re(`^${SO}(?:(my|the)\\s+)?(last|latest|most\\s+recent)\\s+(thing|purchase|expense|charge|transaction|time)((?:\\s+(?:that\\s+)?(?:i|we)\\s+(?:(?!(?:was|were|is|are|am|he|she|they|it|said|cost|so|and|but|because|cause)\\b)\\S+\\s*)+|\\s+(?:at|on|from|in)\\s+\\S+(?:\\s+\\S+){0,3})?)${END}`);
const lastAsked: Way = (t) => { const m = LAST_ASKED.exec(t), time = m?.[3]?.toLowerCase() === "time"; return m && (m[4] || !/^(?:thing|time)$/i.test(m[3]!)) ? `${time ? "when" : "what"} was ${m[1] ?? (m[4] ? "the" : "my")} ${m[2]} ${m[3]}${m[4]!.trimEnd()}` : null; };
const last: Way = (t) => ((LAST.test(t) || LAST_THEN.test(t)) && !/^delete the last one$/i.test(t.trim()) ? "delete the last one" : null);

// ---- NOT THAT, THIS ----

const TO_DO_IT = "(?:cancel|delete|remove|move|push|bump|reschedule|change|call|text|email|message|tell|ask|send|order|buy|get|pay|book|schedule|add|put|save|log|mark|make|set|keep|leave|skip|drop|rename|do|remind|write|note)";
/** "Don't cancel it just move it to the 14th", "don't call Kim, text her": what not to do, and then what to do. Only the second half is an order, and "it" is what
 *  the first half named. "Don't forget to call Kim" is one thing. */
const NOT_BUT = re(`^${SO}(?:(?:no|nah|wait|actually|hold\\s+on|hey|oh)[,\\s]+)*(?:do\\s+not|don['\\u2019]?t|no\\s+need\\s+to|(?:i|we)\\s+(?:do\\s+not|don['\\u2019]?t)\\s+(?:need|want|have)\\s+(?:you\\s+)?to|instead\\s+of)\\s+${TO_DO_IT}(?:ing)?\\s+(\\S.{0,60}?)(?:\\s*[,.;:-]+\\s*(?:(?:and|but|just|instead|rather|only|please)\\s+)*|\\s+(?:(?:but|and)\\s+)?(?:just|instead|rather|only)\\s+)(?=${TO_DO_IT}\\b)(\\S.*)$`);
const notBut: Way = (t) => {
  const m = NOT_BUT.exec(t), what = m && clean(m[1]!), then = m?.[2];
  if (!m || !what || !then) return null;
  // Who it is to is a person, and what it is about is a thing.
  return POINTS.test(what) ? then : then.replace(/^((?:\S+\s+){1,2}?)(it|that|this|them|him|her)\b(?!['\u2019])/i, (_all, order: string) => `${order}${what}`);
};

/** His line without what he said not to do, where he says what to do instead: what is checked against what was made. */
export const rather = (line: string): string => notBut(line) ?? line;

// ---- MOVED, WHATEVER HE CALLS IT ----

const HOW_LONG = "(?:an?\\s+)?(?:half\\s+(?:an\\s+)?hour|hour(?:\\s+and\\s+a\\s+half)?|day|week|(?:\\d{1,3}|two|three|four|five|ten|fifteen|twenty|thirty|forty-?\\s?five|couple(?:\\s+of)?|few)\\s*(?:minutes?|mins?|hours?|hrs?|days?|weeks?))";
/** "Scoot practice to Thursday", "kick the call to Friday", "punt the roster to Monday": a move, when what follows is a time and nothing else. */
const SHOVED = re(`^(${SO})(?:scoot|skooch|scooch|nudge|kick|punt|roll|flip|swing|bring|pull|knock|bounce|jump|carry|transfer|tweak|adjust|drag|throw)\\s+(?!(?:by|up|down|back|out|over|in)\\s)(\\S.{0,60}?)\\s+(?:(?:up|back|over|out|down|ahead|forward)\\s+)?(?:to|until|till)\\s+(\\S.{0,40}?)${END}`);
const SHOVED_BY = re(`^(${SO})(?:scoot|skooch|scooch|nudge|kick|punt|bring|pull|swing|knock|bounce)\\s+(\\S.{0,60}?)\\s+(up|back|ahead|forward)\\s+(?:by\\s+)?(${HOW_LONG})${END}`);
/** "Move it to Tuesday same time", "push practice to Friday, same time same place": with only a day said, the hour stays as it is, so saying so adds nothing. */
const IS_MOVED = /\b(?:mov(?:e|ed|ing)|push(?:ed)?|bump(?:ed)?|reschedul(?:e|ed)|shift(?:ed)?|switch(?:ed)?|chang(?:e|ed)|slid?e|postponed?|do|make|put|scoot|skooch|scooch|nudge|kick|punt|roll|flip|swing|bring|pull|knock|bounce|jump)\b/i;
const SAME_TIME = /\s*[,;]?\s+(?:(?:but|and|just)\s+)*(?:(?:keep|leave)\s+(?:it|the\s+time)\s+(?:at\s+)?)?(?:(?:at|for|in)\s+)?(?:the\s+|that\s+)?(?:exact\s+)?same\s+(?:time|hour|slot|place|spot|everything)(?:\s*,?\s*(?:and\s+)?(?:the\s+)?same\s+(?:time|place|spot|everything)|\s+and\s+(?:place|time))?(?:\s+as\s+(?:before|always|usual|it\s+was|last\s+(?:time|week)))?(?=\s*(?:$|[,.!;]|\s+(?:to|on|and)\b))/i;
const shoved: Way = (t) => {
  if (IS_MOVED.test(t) && SAME_TIME.test(t) && !/\?\s*$/.test(t)) { const next = t.replace(SAME_TIME, ""); if (HAS_WHEN.test(next) || /\b(?:the\s+)?\d{1,2}(?:st|nd|rd|th)\b|\bnext\s+week\b/i.test(next)) return shoved(next) ?? next; }
  const m = SHOVED.exec(t), when = m && clean(m[3]!);
  if (m && when && isWhenOnly(when.replace(/^(?=\d)/, "at ")) && !sureTask(m[2]!)) return `${m[1]}move ${m[2]} to ${when}`;
  const by = SHOVED_BY.exec(t);
  return by ? `${by[1]}push ${by[2]} ${by[3]} ${by[4]!.replace(/^a\s+couple(?:\s+of)?/i, "two").replace(/^a\s+few/i, "three")}` : null;
};

// ---- "'S" THAT IS "IS" ----

/** "The haircut's due Monday", "the second one's gotta be Monday", "practice's cancelled": the name of a thing never ends in it. "Kim's due date" is Kim's. */
const IS_SHORT = re(`^(${SO})((?!(?:it|that|this|what|where|who|when|how|there|here|he|she|let|everybody|everyone|everything|somebody|someone|nobody|one)['\\u2019]s\\b)[A-Za-z].{0,60}?)['\\u2019]s\\s+((?:(?:now|also|still|officially|actually|already|really|just|not)\\s+)*)(?=due\\b(?!\\s+(?:date|diligence))|(?:gotta(?!\\s+get\\b)|got\\s+to(?!\\s+get\\b)|gonna|going\\s+to|supposed\\s+to|overdue|cancell?ed|postponed|rescheduled|moved|pushed|bumped)\\b|(?:done|finished|late|over|off|next)(?=\\s*(?:$|[,.!]|and\\b|now\\b|today\\b|tomorrow\\b|already\\b)))`);
const HAS_TO_BE = re(`^(${SO})(\\S.{1,60}?)(?:['\\u2019]s\\s+(?:gotta|got\\s+to)|\\s+is\\s+(?:gotta|got\\s+to)|\\s+has\\s+(?:gotta|got\\s+to|to)|\\s+needs\\s+to|\\s+gotta)\\s+be\\s+(?:in\\s+)?(?:(?:by|on|before|due(?:\\s+(?:by|on))?)\\s+)?(\\S.{0,24}?)${END}`);
const GOTTA_BE_DONE = re(`^(${SO})(\\S.{1,60}?)(?:['\\u2019]s\\s+(?:gotta|got\\s+to)|\\s+is\\s+(?:gotta|got\\s+to)|\\s+has\\s+(?:gotta|got\\s+to)|\\s+gotta)\\s+be\\s+done\\s+(\\S.{0,40}?)${END}`);
const AN_HOUR_IT_IS = re(`^(${SO})(\\S.{1,60}?)(?:['\\u2019]s\\s+(?:gotta|got\\s+to)|\\s+is\\s+(?:gotta|got\\s+to)|\\s+has\\s+(?:gotta|got\\s+to|to)|\\s+needs\\s+to|\\s+gotta)\\s+be\\s+at\\s+((?:\\d|noon\\b|midnight\\b).{0,40}?)${END}`);
/** "The haircut's gonna be Friday" says when. "Dinner's gonna be late now" says how it is. */
const SOON_ON = re(`^(?:gonna|going\\s+to)\\s+be\\s+(?:(?:on|at|by|this|next)\\s+)*(?:${DAY}|\\d)`);
const itIs: Way = (t) => {
  const s = IS_SHORT.exec(t);
  // "Kim's moved to Denver" is what Kim did.
  if (s && !/\?\s*$/.test(t) && !(/^moved\b/i.test(t.slice(s[0].length)) && /^[A-Z][a-z]+$/.test(s[2]!)) && !/\b(?:it|that|this|what|there|here|he|she|who)$/i.test(s[2]!) && (!/^(?:gonna|going\s+to)\b/i.test(t.slice(s[0].length)) || SOON_ON.test(t.slice(s[0].length)))) return `${s[1]}${s[2]} is ${s[3]}${t.slice(s[0].length)}`;
  // "Practice has to be at 5", "the game's gotta be at 7 pm": when it is.
  const h = AN_HOUR_IT_IS.exec(t);
  if (h && !/^(?:i|we|he|she|they|you|there|it|that|this)$/i.test(h[2]!)) return `${h[1]}${h[2]} is at ${h[3]}`;
  // "Get a haircut's gotta be done by Monday": the haircut, by Monday. "The roster's gotta be done by Friday" is said the way the readers know.
  const d = GOTTA_BE_DONE.exec(t);
  if (d) return sureTask(d[2]!) && isWhenOnly(clean(d[3]!).replace(/^(?:by|on|before)\s+/i, "")) ? `${d[1]}${d[2]} ${/^(?:by|on|before)\b/i.test(d[3]!) ? "" : "by "}${d[3]}` : `${d[1]}${d[2]} has to be done ${d[3]}`;
  // "The second one has to be Monday": when it is due.
  const m = HAS_TO_BE.exec(t), day = m && clean(m[3]!);
  return m && day && isWhenOnly(day) && !/\d\s*(?:am|pm)|\d:\d|^at\b|^\d{1,2}$|noon|midnight/i.test(day) && !/^(?:i|we|he|she|they|you|there)$/i.test(m[2]!) ? `${m[1]}${m[2]} is due ${day}` : null;
};

// ---- HOW LONG, SAID AFTER ----

/** "Lesson with Owen Friday at 5, and that'll run me about 90 minutes", "practice at 5, it'll take about an hour": for how long. */
const RUNS_ME = re(`^(\\S.{6,}?)[\\s,.;]+(?:(?:and|so)\\s+)?(?:it|that|this|which)(?:['\\u2019]ll|\\s+will|['\\u2019]s\\s+(?:gonna|going\\s+to)|\\s+(?:is\\s+)?(?:gonna|going\\s+to)|\\s+should|\\s+usually)?\\s+(?:(?:probably|usually|only|just)\\s+)*(?:run(?:s)?|take(?:s)?|last(?:s)?|go(?:es)?|be|need(?:s)?)\\s+(?:me\\s+|us\\s+)?(?:(?:for|about|around|like|maybe|roughly|another)\\s+)*(${HOW_LONG})(?:\\s+(?:long|or\\s+so|total|ish))?${END}`);
const runsMe: Way = (t) => { const m = RUNS_ME.exec(t); return m && HAS_WHEN.test(m[1]!) && !/\?\s*$/.test(t) && !/\b(?:for|to|till|until)\s+\d|-\s*\d/i.test(m[1]!) ? `${clean(m[1]!)} for ${m[2]!.replace(/^a\s+couple(?:\s+of)?/i, "two")}` : null; };

// ---- WHO TOLD HIM, AND WHAT HE WANTS DONE WITH WHAT HE TOLD ----

/** "Coach called, game moved to Saturday at 10": who called is how he knows, and what moved is the game. It looked for something called "Coach Called, Game". */
const THEY_CALLED = /^(?:(?:so|ok|okay|hey|oh|just)[,\s]+)*(?:(?:the|my|our)\s+)?[A-Za-z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?\s+(?:(?:just|finally)\s+)*(?:called|texted|emailed|messaged|phoned|wrote|(?:hit|got)\s+me\s+(?:up|back))(?:\s+(?:me|us|back|earlier|today|just\s+now|this\s+(?:morning|afternoon)|last\s+night|yesterday))*\s*[,;:.]\s+(?!(?:i|we|he|she|they|it|that|this|and|but|so|to|about|because|no|yes|wants?|needs?|says?|said)\b)(?=\S+(?:\s+\S+){0,5}?(?:['\u2019]s)?\s+(?:(?:is|are|was|got|has|been|just)\s+)*(?:moved|changed|pushed|bumped|cancel+ed|called\s+off|rained\s+out|rescheduled|delayed|postponed|starts?|starting|switched)\b|\S+(?:\s+\S+){0,5}?(?:['\u2019]s|\s+(?:is|are|was))\s+off\b)/i;
const theyCalled: Way = (t) => (/\?\s*$/.test(t) ? null : THEY_CALLED.test(t) ? t.replace(THEY_CALLED, "") : null);
/** "Nora's birthday is February 9, so I need you to know that", "... so remember that", "... just so you know": to be kept, said after it. */
const KNOW_THAT = re(`^(\\S.{7,}?)${STOP}(?:(?:so|and|just|but)\\s+)*(?:(?:(?:i|we)\\s+(?:just\\s+)?(?:need|want)\\s+you\\s+to|please|make\\s+sure\\s+(?:you|to)|you\\s+(?:should|need\\s+to|gotta|have\\s+to))\\s+)*(?:(?:know|remember|keep|note|store|hold\\s+on\\s*to|don['\\u2019]?t\\s+(?:ever\\s+)?forget)\\s+${IT}(?:\\s+(?:in\\s+mind|on\\s+file|somewhere|in\\s+there|one))*|(?:just\\s+)?so\\s+you\\s+(?:know|have\\s+it|remember))${END}`);
/** A whole statement: something is said of something. And one that is for somebody else to know. */
const STATES = /\b(?:is|are|was|were|has|have|had|likes?|loves?|hates?|wants?|prefers?|needs?|goes|lives?|works?|plays?|throws?|bats?|starts?|opens?|closes?|costs?|pays?|owes?|can|can['\u2019]?t|won['\u2019]?t|will|does(?:n['\u2019]?t)?|don['\u2019]?t|never|always|takes?|drives?|uses?|turns?|moved|quit|retired)\b|\w['\u2019](?:s|re)\s+(?:(?:an?|the|my|our|his|her|not|allergic|on|at|in|from|always|never|now|only|out|off|left|right|\d+)\b|\w+ing\b)/i, FOR_THEM = /^(?:text|tell|email|message|let|ask|say|write|send|remind|call)\b/i;
const knowThat: Way = (t) => {
  const m = KNOW_THAT.exec(t), told = m && clean(m[1]!).replace(/\s+(?:so|and|but|just)$/i, "");
  return told && words(told) > 2 && !/\bideas?\b|\bwhat\s+if\b/i.test(told) && STATES.test(told) && !POINTS.test(told) && !/\?\s*$/.test(m![1]!) && !FOR_THEM.test(told) && !/^(?:remember|note|save|write|jot|i\s+(?:need|have|got)\s+to|gotta)\b/i.test(told) && !sureTask(told) ? `remember ${told}` : null;
};
/** "Bday party, jan 10, 1-4, jump city", "dinner with Nora, sat 7, giannis": what, when and where, with only commas between them. */
export const listed: Way = (t) => {
  // "Saturday 7" is Saturday at 7.
  const bits = t.split(/\s*,\s*/).map((x) => x.trim().replace(/^((?:(?:this|next)\s+)?(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day))\s+(?=\d{1,2}(?::\d{2})?(?:\s*[ap]m)?$)/i, "$1 at ")).filter(Boolean);
  if (bits.length < 3 || bits.length > 5 || /[.;:?!]\s|\?$/.test(t)) return null;
  const when = bits.map((b) => isWhenOnly(b.replace(/^(?=\d{1,2}(?::\d{2})?\s*(?:-|to|till|until|\u2013|am\b|pm\b|$))/i, "at "))), first = when.indexOf(true), last = when.lastIndexOf(true), what = bits.slice(0, first), where = bits.slice(last + 1);
  if (first !== 1 || last !== bits.length - 2 || when.slice(first, last + 1).some((x) => !x) || words(what[0]!) > 7 || words(where[0]!) > 5 || sureTask(where[0]!) || /^(?:and|with|then|also|but|so|or|bring|remind|not|no|please|about|for|every|because|starting|beginning|until|till|through|from|by|weekly|daily|monthly|all|next|this|maybe|probably|on\s+(?:me|him|her|them|us)|(?:my|his|her|their|our|your)\s+(?:treat|turn|idea|call|choice|pick|dime|tab|birthday|request|first|last))\b/i.test(where[0]!) || /^(?:i|we|it|he|she|they)\b/i.test(where[0]!)) return null;
  return `${what[0]} ${bits.slice(first, last + 1).map((b) => (/^\d{1,2}(?::\d{2})?\s*(?:-|to|till|until|\u2013)\s*\d/i.test(b) ? `from ${b}` : /^\d{1,2}(?::\d{2})?(?:\s*[ap]m)?$/i.test(b) ? `at ${b}` : b)).join(" ")} at ${where[0]!.replace(/^(?:at|in|@)\s+/i, "")}`;
};

// ---- WHEN IT IS OVER, WHO COMES, WHAT IS DONE, AND WHO SAID HE WOULD (28 December 2026, a third set of fresh wordings) ----

const AN_HOUR = "(?:(?:1[0-2]|[1-9])(?::?[0-5]\\d)?(?:\\s*[ap]\\.?m\\b\\.?)?|noon|midnight)";
/** "Make the clinic end at 1", "practice has to end at 7", "clinic runs til 1 now not noon": when it is over. It was saved as something called "Clinic Ends". */
const ENDS_AT = re(`^(${SO}(?:make|have|let)\\s+|)(?!(?:i|we|he|she|they|it|that|this|what|when|who|where|how|if|remind|tell|text)\\b)(?:the\\s+|my\\s+|our\\s+)?(\\S.{0,50}?)\\s+(?:only\\s+|just\\s+)?((?:(?:has|have|needs?|got)\\s+to|should|will|must|gotta|(?:is|are)\\s+(?:gonna|going\\s+to))\\s+)?(?:(?:now|only)\\s+)?(?:ends?|finish(?:es)?|wraps?\\s+up|runs?|goes|go)\\s+(?:at|till?|until|to)\\s+(${AN_HOUR})((?:\\s+(?:now|instead))*(?:[,\\s]+(?:and\\s+)?(?:not|instead\\s+of)\\s+(?:at\\s+)?${AN_HOUR})?)${END}`);
const endsNow: Way = (t) => { const m = ENDS_AT.exec(t); return m && (m[1] || m[3] || m[5]?.trim() || /\bnow\b/i.test(t)) && !/\?\s*$/.test(t) ? `${m[2]} ends at ${m[4]}` : null; };

const SO_LONG = "(?:(?:an?\\s+)?half\\s+(?:an\\s+)?hour|(?:an?|one|two|\\d(?:\\.5)?)\\s+hours?(?:\\s+and\\s+a\\s+half)?|(?:\\d{1,3}|ten|fifteen|twenty|thirty|forty-?\\s?five)\\s*(?:minutes?|mins?))";
const MINS = " minutes";
const inMinutes = (s: string) => s.trim().replace(/^(?:an?\s+)?half\s+(?:an\s+)?hour$/i, "30" + MINS).replace(/^(?:an?|one)\s+hour\s+and\s+a\s+half$/i, "90" + MINS).replace(/^(?:an?|one)\s+hour$/i, "60" + MINS).replace(/^(ten|fifteen|twenty|thirty|forty)\b/i, (w) => ({ ten: "10", fifteen: "15", twenty: "20", thirty: "30", forty: "40" })[w.toLowerCase()]!);
/** "Give Eli an extra half hour on Friday", "make Friday's practice 30 minutes longer", "add 15 minutes to Eli's lesson": it goes on for longer. */
const EXTRA = re(`^${SO}(?:give|get)\\s+((?:(?:the|my)\\s+)?[A-Za-z][\\w'\\u2019-]*(?:\\s+(?!(?:an?|extra|additional|another|more)\\b)[A-Z][\\w'\\u2019-]*)?)\\s+(?:an?\\s+)?(?:extra|additional|another|more)\\s+(${SO_LONG}|half\\s+hour|hour)(?:\\s+(?:on\\s+)?(${DAY}))?${END}`);
const LONGER = re(`^${SO}(?:make|have|let)\\s+(\\S.{1,50}?)\\s+(?:(?:run|go|last)\\s+)?(?:for\\s+|by\\s+)?(${SO_LONG})\\s+longer(?:\\s+(?:on\\s+)?(${DAY}))?${END}`), MORE_ON = re(`^${SO}(?:add|tack|put)\\s+(?:(?:an?\\s+)?(?:extra|another|more)\\s+)?(${SO_LONG})\\s+(?:on)?to\\s+(?:the\\s+end\\s+of\\s+)?(\\S.{1,50}?(?:lesson|practice|session|game|meeting|clinic|workout|call|class|appointment|block)s?)(?:\\s+(?:on\\s+)?(${DAY}))?${END}`);
const goesLonger: Way = (t) => {
  const e = EXTRA.exec(t) ?? LONGER.exec(t), a = e ? null : MORE_ON.exec(t), what = e?.[1] ?? a?.[2], by = (e?.[2] ?? a?.[1])?.replace(/^hour$/i, "an hour").replace(/^half\s+hour$/i, "half an hour"), day = e?.[3] ?? a?.[3];
  return what && by && !/\?\s*$/.test(t) && !/^(?:me|him|her|them|us|it)$/i.test(what) ? `extend ${what}${day ? ` ${day}` : ""} by ${inMinutes(by)}` : null;
};

const LESSON = "(lesson|session|workout|bullpen|evaluation|eval|assessment|tryout|hitting\\s+lesson|pitching\\s+lesson|hitting|pitching)";
const COMES = "(?:['\\u2019]s|\\s+is|\\s+are)?(?:\\s+(?:gonna|going\\s+to)(?:\\s+be)?)?(?:\\s+(?:coming|come|stopping|stop|swinging|swing|dropping|drop)(?:\\s+(?:in|by|over|through))?|\\s+(?:in|booked|here))";
/** "Nico's coming in Friday at 5 for a lesson": a lesson with Nico, and not something called "Nico's Coming in for a Lesson". */
const COMES_FOR = new RegExp(`^${SO}([A-Z][\\w'\\u2019-]*?(?:\\s+[A-Z][\\w'\\u2019-]*?)?)${COMES}\\s+(\\S.{1,40}?)\\s+for\\s+(?:an?|his|her|their|the|another)\\s+(?:\\d+\\s+minute\\s+)?${LESSON}[.!]*$`), COMES_THEN = new RegExp(`^${SO}([A-Z][\\w'\\u2019-]*?(?:\\s+[A-Z][\\w'\\u2019-]*?)?)${COMES}\\s+for\\s+(?:an?|his|her|their|the|another)\\s+${LESSON}\\s+(\\S.{1,40}?)[.!]*$`);
const comesFor: Way = (t) => {
  const a = COMES_FOR.exec(t), b = a ? null : COMES_THEN.exec(t), who = a?.[1] ?? b?.[1], when = clean(a?.[2] ?? b?.[3] ?? ""), what = a?.[3] ?? b?.[2];
  return who && what && when && isWhenOnly(when.replace(/^(?=\d)/, "at ")) && !/^(?:I|We|He|She|They|It|Who|What|When|That|This|There|Nobody|Everybody)$/.test(who) ? `${what} with ${who} ${when}` : null;
};

/** "Alarm 6 am", "set a 6 am alarm", "reminder 9 pm": the same asking with less said. It went on his calendar as something called "Alarm". */
const BARE_ALARM = re(`^${SO}(?:an?\\s+)?(alarm|reminder)\\s*[:,-]?\\s+(?:for\\s+|at\\s+)?(\\S.*)$`), HOUR_ALARM = re(`^${SO}(?:set|make|give|get|put|add|i\\s+need|need)\\s+(?:me\\s+)?(?:an?\\s+|my\\s+)?(\\d{1,2}(?::\\d{2})?\\s*(?:[ap]\\.?m\\.?|o['\\u2019]?clock)?)\\s+(alarm|reminder)(?:\\s+(\\S.*))?$`), GET_UP = re(`^(${SO}set\\s+(?:me\\s+)?an\\s+alarm\\s+(?:for|at)\\s+\\S.*?)\\s+(?:so\\s+i\\s+can\\s+|to\\s+)(?:get|wake)(?:\\s+me)?\\s+up${END}`);
const alarmLine: Way = (t) => {
  if (/\?\s*$/.test(t)) return null;
  const up = GET_UP.exec(t); if (up) return up[1]!;
  const h = HOUR_ALARM.exec(t); if (h) return `set ${/^a/i.test(h[2]!) ? "an" : "a"} ${h[2]} for ${h[1]!.trim()}${h[3] ? ` ${h[3]}` : ""}`;
  const b = BARE_ALARM.exec(t), w = b && clean(b[2]!);
  return b && w && isWhenOnly(w.replace(/^(?=\d)/, "at ")) ? `set ${/^a/i.test(b[1]!) ? "an" : "a"} ${b[1]} for ${w}` : null;
};
/** "Reminder 10pm lock the shed": it went on his calendar as "Reminder Lock the Shed". */
const REMINDER_LINE = re(`^${SO}(?:(?:set|add|new|make|put\\s+in)\\s+)?(?:an?\\s+)?(?:quick\\s+)?(?:reminder|remind|alarm)\\s*[:,-]?\\s+(?!(?:me|us|for|to|about|that|on|when|if|him|her|them|kim)\\b)(\\S.*)$`);
const reminderLine: Way = (t) => { const m = REMINDER_LINE.exec(t), w = m && !/\?\s*$/.test(t) ? whenFirst(m[1]!) : null; return w && !/^(?:only|instead|now|off|on)\b/i.test(w.rest) && !isWhenOnly(w.rest) ? `remind me ${at(w.when)} ${about(w.rest.replace(/^(?:to|for|about)\s+/i, ""))}` : null; };
/** "Meds reminder weekdays only": how often one he has comes back. */
const ON_DAYS = "(?:week\\s?days|week\\s?ends|every\\s?day|daily|weekly|monthly|(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days?(?:\\s*(?:,|and|,\\s*and)\\s*)?)+)";
const ONLY_ON = re(`^${SO}(?:(?:the|my)\\s+)?(\\S.{1,40}?)\\s+(?:reminder|alarm|alert)s?\\s+((?:(?:should|needs?\\s+to|has\\s+to|can)\\s+(?:only\\s+|just\\s+)?(?:be|go\\s+off|ring)|is|only|just|on|to)\\s+)*(${ON_DAYS})(\\s+(?:only|not\\s+every\\s?day))?${END}`);
const onlyOn: Way = (t) => { const m = ONLY_ON.exec(t); return m && (m[2] || m[4]) && !/^(?:change|set|make|move|switch|turn|remind|add)\b/i.test(m[1]!) && !/\?\s*$/.test(t) ? `change the ${m[1]} reminder to ${m[3]}` : null; };

/** "The L screen's ordered", "the hotel is booked": he did it. */
const DID_TO_IT = "(ordered|paid(?:\\s+off)?|booked|sent(?:\\s+(?:out|off|in))?|mailed|signed|fixed|cleaned|picked\\s+up|dropped\\s+off|submitted|renewed|filed|returned|printed|washed|mowed|packed|confirmed|registered|bought)";
const IT_WAS_DONE = re(`^${SO}(?:(the|my|our)\\s+|(?!(?:i|we|you|he|she|they|it|that|this|these|those|there|who|what|which|everything|everyone|everybody|nobody|nothing|all|both|mom|dad|coach)\\b))(\\S.{1,40}?)(?:['\\u2019]s|\\s+(?:is|are|got|(?:has|have)\\s+been))\\s+(?:(?:all|finally|already|now|officially)\\s+)*${DID_TO_IT}(?:\\s+(?:now|already|today|finally|this\\s+(?:morning|afternoon)))*${END}`);
const itWasDone: Way = (t) => { const m = IT_WAS_DONE.exec(t); return m && !/\?\s*$/.test(t) && !HAS_WHEN.test(m[2]!) && (m[1] || (!/\s[A-Z]/.test(m[2]!) && (/^[a-z]/.test(m[2]!) || /\s/.test(m[2]!)))) ? `I ${m[3]} ${(m[1] ?? "the").toLowerCase()} ${m[1] ? m[2] : m[2]!.charAt(0).toLowerCase() + m[2]!.slice(1)}` : null; };

/** "Hector told me he'd have the pitch counts to me by Saturday so hold him to that": he is waiting on Hector for them. */
const HOLD_TO_IT = re(`^${SO}((?:(?:the|my|our)\\s+)?[A-Za-z][\\w'\\u2019-]*(?:\\s+[A-Z][\\w'\\u2019-]*)?)\\s+(?:told\\s+(?:me|us)|said|says|promised(?:\\s+(?:me|us))?|swore|swears)\\s+(?:that\\s+)?(?:he|she|they)(?:['\\u2019](?:d|ll)|\\s+(?:would|will|(?:was|is|are|were)\\s+(?:gonna|going\\s+to)))\\s+(\\S.{2,80}?)[\\s,.;]+(?:(?:so|and)\\s+)?(?:please\\s+)?(?:hold\\s+(?:him|her|them)\\s+to\\s+${IT}|don['\\u2019]?t\\s+let\\s+(?:him|her|them)\\s+(?:forget|off(?:\\s+the\\s+hook)?|slide)(?:\\s+${IT})?|keep\\s+(?:him|her|them)\\s+(?:honest|to\\s+${IT})|stay\\s+on\\s+(?:him|her|them)(?:\\s+about\\s+${IT})?|make\\s+sure\\s+(?:he|she|they)\\s+do(?:es)?(?:\\s+${IT})?|(?:track|watch)\\s+(?:that|it)(?:\\s+for\\s+me)?)${END}`);
const HANDS_OVER = /^(?:have|get|give|send|bring|return|email|text|drop\s+off|mail|hand\s+(?:in|over)|pay)\s+(?:(?:me|us)\s+)?(?:back\s+)?(\S.*)$/i;
const holdTo: Way = (t) => {
  const m = HOLD_TO_IT.exec(t), what = m && clean(m[2]!), gives = what ? HANDS_OVER.exec(what)?.[1]?.replace(/\s+(?:over\s+|back\s+)?to\s+(?:me|us)\b/i, "") : undefined;
  return m && what ? `I'm waiting on ${m[1]} ${gives ? `for ${gives}` : `to ${what}`}` : null;
};
/** "Change the tires one to say 4 new tires": what it is called. */
const TO_SAY = re(`^${SO}(?:change|make|edit|update|fix|have|switch)\\s+(?:the\\s+|my\\s+)?(\\S.{1,50}?)\\s+(?:to\\s+)?(?:say|read)\\s+(?!(?:that|it|yes|no|hi|hello)\\b)(\\S.+?)${END}`);
const toSay: Way = (t) => { const m = TO_SAY.exec(t); return m && !POINTS.test(m[1]!) && !/^(?:text|email|message|note)$/i.test(m[1]!) ? `the ${m[1]} should say ${m[2]}` : null; };
/** "Flip today, Arjun at 4, Jaylen at 5": each to the other's hour. */
const FLIPS = new RegExp(`^${SO}(?:[Ff]lip|[Ss]wap|[Ss]witch)(?:\\s+(?:them|those|the\\s+two|lessons|it))?(?:\\s+(?:on\\s+)?(${DAY}))?\\s*[,:;.-]?\\s+([A-Za-z][\\w'\\u2019-]*(?:\\s+[A-Z][\\w'\\u2019-]*)?)\\s+(?:at|to)\\s+(${AN_HOUR})\\s*,?\\s+(?:and\\s+)?([A-Za-z][\\w'\\u2019-]*(?:\\s+[A-Z][\\w'\\u2019-]*)?)\\s+(?:at|to)\\s+(${AN_HOUR})[.!]*$`);
const flips: Way = (t) => { const m = FLIPS.exec(t); return m ? `move ${m[2]} to ${m[3]}${m[1] ? ` ${m[1]}` : ""} and move ${m[4]} to ${m[5]}${m[1] ? ` ${m[1]}` : ""}` : null; };

/** "Stuff I gotta do, ice melt, batteries for the radar gun, sign Theo up for soccer": a list of his, and what is on it. */
const STUFF = /^(?:(?:ok|okay|so|alright|hey|oh|and)[,\s]+)*(?:(?:the\s+)?(?:stuff|things|errands|list)|what)\s+(?:that\s+)?(?:i|we)(?:['\u2019]ve)?\s+(?:gotta|got\s+to|have\s+to|need\s+to|need|should)(?:\s+(?:do|get|buy|grab|handle|knock\s+out|take\s+care\s+of|get\s+done|pick\s+up))?(?:\s+(today|tonight|tomorrow|this\s+week(?:end)?))?\s*[,:;.-]+\s*(?=\S[^,]*,\s*\S)/i;
/** "Add ice melt for the driveway, batteries for the radar gun and sign Theo up for soccer to my list": where it goes is said once, for all of them. */
const ALL_ONTO = re(`^${SO}(?:add|put|throw|stick)\\s+(\\S.*,\\s*\\S.*?)\\s+(?:to|on|onto)\\s+(?:my|the)\\s+(?:list|to-?do(?:s|\\s+list)?|task\\s+list|tasks)${END}`);
const stuff: Way = (t) => {
  const m = STUFF.exec(t), on = m ? null : ALL_ONTO.exec(t);
  if (on && on[1]!.split(/,\s*(?:and\s+)?|\s+and\s+/).slice(1).some((s) => sureTask(s))) return `things to do: ${on[1]}`;
  return m && !/\?\s*$/.test(t) ? `things to do${m[1] ? ` ${m[1]}` : ""}: ${t.slice(m[0].length)}` : null;
};
/** "45 on pizza", "twelve on parking": what he spent, said short. Only where it is a thing people buy. */
const SPENT_SHORT = re(`^${SO}(\\$?\\d[\\d,]*(?:\\.\\d{1,2})?)(?:\\s*(?:bucks|dollars))?\\s+(?:on|for)\\s+(${BOUGHT}(?:\\s+(?:at|from)\\s+\\S.*)?)${END}`);
const spentShort: Way = (t) => { const m = SPENT_SHORT.exec(t); return m ? `spent ${m[1]} on ${m[2]}` : null; };
/** "I told Wyatt I'd give him half an hour Saturday right after the clinic, 12:15": he has a time with Wyatt. */
const GAVE_TIME = re(`^${SO}i\\s+(?:told|promised)\\s+((?:[A-Za-z][\\w'\\u2019-]*)(?:\\s+[A-Z][\\w'\\u2019-]*)?)\\s+(?:that\\s+)?i(?:['\\u2019](?:d|ll)|\\s+(?:would|will|could))\\s+(?:give|do|spend|work\\s+with|train|see|take|fit|squeeze|get)\\s+(?:(?:him|her|them)\\s+(?:in\\s+)?)?(?:for\\s+)?(${SO_LONG})(?:\\s+with\\s+(?:him|her|them))?\\s+(?:on\\s+)?(${DAY})(?:\\s+(?:right\\s+)?(?:after|before)\\s+[^,]{2,40}?)?\\s*,?\\s+(?:at\\s+)?(${AN_HOUR})${END}`);
const gaveTime: Way = (t) => { const m = GAVE_TIME.exec(t); return m ? `session with ${m[1]} ${m[3]} at ${m[4]} for ${inMinutes(m[2]!)}` : null; };
/** "The parent meeting, the library's closed that night so we're gonna have to do it at the Barn", "we're doing the parent meeting at the Barn": where it is now. */
const PLACE_NAMED = "((?:the\\s+|my\\s+|our\\s+)?(?!(?:it|that|this|\\d|noon|midnight|the\\s+same)\\b)[A-Za-z][\\w'\\u2019-]*(?:\\s+[\\w'\\u2019-]+){0,3})";
const MEETS = "(?:meeting|practice|session|lesson|clinic|game|dinner|lunch|breakfast|party|class|workout|scrimmage|tryouts?|camp|call|appointment|event|banquet|film|review|training|bullpen)s?";
const HELD_AT = re(`^${SO}((?:the|my|our)\\s+(?:[\\w'\\u2019-]+\\s+){0,3}?${MEETS})[,\\s]+(?:\\S+\\s+){0,12}?(?:so\\s+)?(?:we(?:['\\u2019]?re|['\\u2019]?ll|\\s+are|\\s+will)?|i(?:['\\u2019]?m|['\\u2019]?ll)?|let['\\u2019]?s)\\s+(?:(?:just|now|gonna|going\\s+to|have\\s+to|need\\s+to|gotta|probably)\\s+)*(?:do|doing|have|having|hold|holding|run|running)\\s+it\\s+(?:over\\s+)?(?:at|in)\\s+${PLACE_NAMED}(?:\\s+(?:instead|now))?${END}`);
const HOLDING_AT = re(`^${SO}(?:\\S.{3,80}?[,\\s]+so\\s+)?(?:we(?:['\\u2019]?re|\\s+are)|i(?:['\\u2019]?m|\\s+am))\\s+(?:(?:now|gonna\\s+be|going\\s+to\\s+be)\\s+)*(?:doing|having|holding|moving)\\s+(the\\s+(?:[\\w'\\u2019-]+\\s+){0,3}?${MEETS})\\s+(?:over\\s+)?(?:at|to)\\s+${PLACE_NAMED}(?:\\s+(?:instead|now))?${END}`);
const heldAt: Way = (t) => { const m = HELD_AT.exec(t) ?? HOLDING_AT.exec(t); return m && !/\?\s*$/.test(t) && !isWhenOnly(m[2]!) ? `move ${m[1]!.replace(/^The\b/, "the")} to ${m[2]}` : null; };

/** "Eli can't make Friday, so put him Saturday at 1": his moves, from the one day to the other. */
const NOT_THEN_THEN = re(`^${SO}((?:my\\s+|the\\s+)?[A-Za-z][\\w'\\u2019-]*(?:\\s+[A-Z][\\w'\\u2019-]*)?)\\s+(?:can(?:['\\u2019]?t|not)|won['\\u2019]?t\\s+be\\s+able\\s+to|(?:is|isn['\\u2019]?t)\\s+(?:not\\s+)?able\\s+to|couldn['\\u2019]?t)\\s+(?:make|do|come)\\s+(?:it\\s+)?(?:on\\s+)?(${DAY})[,\\s.;]+(?:(?:so|and|can\\s+you|just|let['\\u2019]?s|please)\\s+)*(?:put|move|switch|slide|bump|make|do|get|push|have)\\s+(?:him|her|them|it|that)\\s+(?:in\\s+)?(?:(?:to|on|for)\\s+)?(\\S.*?)(?:\\s+instead)?${END}`);
const notThenThen: Way = (t) => { const m = NOT_THEN_THEN.exec(t); return m && !/\?\s*$/.test(t) && isWhenOnly(clean(m[3]!).replace(/^(?=\d)/, "at ")) ? `move ${m[1]} ${m[2]} to ${clean(m[3]!)}` : null; };
/** "Arjun only doing 30 min today": his is that long. */
const ONLY_LONG = re(`^${SO}([A-Za-z][\\w'\\u2019-]*?(?:\\s+[A-Z][\\w'\\u2019-]*?)?)(?:['\\u2019]s|\\s+is)?\\s+(?:only|just)\\s+(?:doing|going|staying|here|got|has|gets|getting|doin)\\s+(?:for\\s+)?(${SO_LONG})(?:\\s+(${DAY}))?(?=[,.;]|\\s*$)`);
const onlyLong: Way = (t) => { const m = ONLY_LONG.exec(t); return m && !/^(?:i|we|he|she|they|it|that|this|who|what|practice)$/i.test(m[1]!) && !/\?\s*$/.test(t) ? `make ${m[1]}${m[3] ? ` ${m[3]}` : ""} ${inMinutes(m[2]!)} long${t.slice(m[0].length)}` : null; };
/** "Groceries in January, what's the total": what he spent on them. */
const IN_TOTAL = re(`^${SO}(\\S[^,?]{2,60}?)[,\\s]+(?:what(?:['\\u2019]?s|\\s+is|\\s+was)\\s+(?:the|my)\\s+(?:total|damage|number|tab)|how\\s+much(?:\\s+(?:total|in\\s+total|altogether|all\\s+together|so\\s+far))?)\\s*[?.!]*$`);
const inTotal: Way = (t) => { const m = IN_TOTAL.exec(t); return m && !POINTS.test(m[1]!) && !SAYS.test(m[1]!) && !sureTask(m[1]!) && !/^(?:i|we|so|what|how)\b/i.test(m[1]!) ? `how much did I spend on ${m[1]}` : null; };
/** "140 at Batter's Box": more than any hour, so it is what he paid there. */
const PAID_AT = new RegExp(`^${SO}\\$?((?:1[3-9]|[2-9]\\d|\\d{3,})(?:\\.\\d{2})?|\\d+\\.\\d{2})(?:\\s*(?:bucks|dollars))?\\s+at\\s+((?:the\\s+)?[A-Z][\\w'\\u2019&.-]*(?:\\s+[A-Z&][\\w'\\u2019&.-]*){0,3})[.!]*$`);
const paidAt: Way = (t) => { const m = PAID_AT.exec(t); return m ? `spent ${m[1]} at ${m[2]}` : null; };
/** "Greg venmoed me the 340": he paid it. */
const SENT_ME = re(`^${SO}(\\S+(?:\\s+\\S+)?)\\s+(?:(?:just|finally|already)\\s+)?(?:venmo(?:['\\u2019]?d|ed)|zelle(?:['\\u2019]?d|d)|cash\\s?app(?:['\\u2019]?e?d|ped)|paypal(?:['\\u2019]?e?d|led))\\s+(?:me|us)\\b(?=\\s+\\S)`);
const sentMe: Way = (t) => (SENT_ME.test(t) && !/\?\s*$/.test(t) ? t.replace(SENT_ME, "$1 paid me").replace(/\bpaid me\s+(?:the|that|his|her|their)\s+\$?(?=\d)/i, "paid me $") : null);
/** "This new dad wants to meet up Monday afternoon, do I got anything then": what he has then. */
const ANYTHING_THEN = re(`^(\\S.{5,120}?)[,.;]\\s+(?:(?:so|and|but)\\s+)?((?:do|have)\\s+(?:i|we)\\s+(?:have|got|get)\\s+(?:anything|something|stuff|a\\s+lot)(?:\\s+(?:going\\s+on|on))?|am\\s+i\\s+(?:free|busy|open|around|good)|what\\s+do\\s+(?:i|we)\\s+(?:have|got)|anything\\s+on|is\\s+that\\s+(?:open|free))\\s*(?:then|that\\s+day|at\\s+that\\s+time|around\\s+then)?\\s*\\?*$`);
const anythingThen: Way = (t) => {
  const m = ANYTHING_THEN.exec(t), w = m?.[1]!.trim().split(/\s+/);
  if (!m || !w || /^(?:add|put|move|schedule|book|remind|cancel|make|set)\b/i.test(m[1]!)) return null;
  for (let n = Math.min(5, w.length - 1); n > 0; n--) { const when = w.slice(-n).join(" "); if (isWhenOnly(when.replace(/^(?=\d)/, "at ")) && HAS_WHEN.test(when)) return /^am|^is/i.test(m[2]!) ? `am I free ${when}?` : `what do I have ${when}?`; }
  return null;
};

/** "Got the monthly report done today", "got the report finished finally": it is done, whenever that was. */
const GOT_DONE = re(`^${SO}(?:i\\s+|we\\s+)?(?:(?:just|finally)\\s+)*got\\s+((?:the|my|our|that|those|all\\s+the)\\s+\\S.{1,40}?)\\s+(?:all\\s+)?(done|finished)(?:\\s+(?:finally|already|today|yesterday|now|earlier|(?:this|last)\\s+(?:morning|afternoon|night)|at\\s+last))+${END}`);
const gotDone: Way = (t) => { const m = GOT_DONE.exec(t); return m && !HAS_WHEN.test(m[1]!) ? `got ${m[1]} done` : null; };
/** "Decided we're going with Nike", "decided to drop the 9U team": who decided is him. */
const DECIDED_IT = re(`^${SO}(?:just\\s+|finally\\s+)?decided\\s+(?:that\\s+)?((?:we|i)(?:['\\u2019](?:re|m|ll|ve))?\\s+\\S.+|(?:to|on|against|not\\s+to)\\s+\\S.+)$`);
const decidedIt: Way = (t) => { const m = DECIDED_IT.exec(t); return m && !/\?\s*$/.test(t) ? `we decided ${/^(?:to|on|against|not)\b/i.test(m[1]!) ? "" : "that "}${m[1]}` : null; };
/** "I'm waiting on the print shop for the banner, they said Wednesday": when it is due from them. */
const THEY_SAID_BY = re(`^${SO}((?:i['\\u2019]?m|i\\s+am|we['\\u2019]?re|we\\s+are)\\s+(?:still\\s+)?waiting\\s+(?:on|for)\\s+\\S.{2,80}?)[\\s,.;]+(?:and\\s+)?(?:they|he|she|it)\\s+(?:said|says|told\\s+me|promised|swore)\\s+(?:(?:it|they|he|she)(?:['\\u2019]d|\\s+(?:would|will|should))\\s+be\\s+(?:here|ready|in|done|there)\\s+)?(?:by\\s+|on\\s+|like\\s+|maybe\\s+)*(\\S.{2,30}?)${END}`);
const theySaidBy: Way = (t) => { const m = THEY_SAID_BY.exec(t); return m && isWhenOnly(clean(m[2]!)) ? `${m[1]} by ${m[2]}` : null; };

/** "Add 12 eggs", "add 2 lbs of chicken": how many, and of what, for his list. With the "add" gone "12 Eggs" was a number nobody could place. */
const SO_MANY = re(`^${SO}(?:add|put\\s+down)\\s+(\\d{1,3}\\s+(?!(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|sets?|reps?|dollars?|bucks|people|kids|players|more|or|and|to|for|at|on|from|with|in|by|of|am|pm|percent)\\b)(?!(?:lbs?|pounds?|kilos?|kg|miles?|k)\\b(?!\\s+of\\b))[a-z][a-z'\\u2019-]*(?:\\s+(?!(?:to|for|at|on|from|with|and|because|so|then|today|tomorrow|tonight|by|in)\\b)[a-z][a-z'\\u2019-]*){0,4}(?:\\s+for\\s+(?!\\d)[a-z][a-z'\\u2019-]*)?)${END}`);
const soMany: Way = (t) => { const m = SO_MANY.exec(t); return m && !/\?\s*$/.test(t) ? `add ${m[1]} to my list` : null; };

// ---- WHERE IT GOES, WHEN IT RINGS AND WHAT IT IS CALLED, SAID FIRST (28 December 2026, a set nobody here had seen) ----

/** "Throw on there somewhere find out who fixes the scoreboard", "stick on my list call Walt": where it goes comes before what it is. */
const GOES_FIRST = re(`^${SO}(?:throw|stick|put|add|toss|slap)\\s+(?:(?:one|another|something)\\s+)?(?:on|in|onto)\\s+(?:there|here|(?:my|the)\\s+(?:list|to-?\\s?do(?:\\s+list|s)?|tasks|calendar|schedule))(?:\\s+(?:somewhere|too|also|for\\s+me|real\\s+quick|as\\s+well))*[\\s,:;-]+(?:that\\s+)?(?:(?:i|we)\\s+(?:gotta|(?:need|have|got)\\s+to)\\s+|to\\s+)?(\\S.*)$`);
const goesFirst: Way = (t) => {
  const m = GOES_FIRST.exec(t), what = m && clean(m[1]!);
  if (!m || !what || /\?\s*$/.test(t) || POINTS.test(what) || /^(?:i|we|you|and|but|so|or|for|at|on|by|in|with|because|if|when|then|please|thanks|now|today|tomorrow|tonight|too|also|somewhere)\b/i.test(what)) return null;
  return sureTask(what) || HAS_WHEN.test(what) ? (sureTask(what) ? what : `add ${what}`) : `add ${what} to my list`;
};
/** "4pm reminder, grab the tees from the shed", "tomorrow 9am reminder: sign the form": its hour, the word, and what it is. "The 4pm reminder" is one he has. */
const HOUR_FIRST = re(`^${SO}(?:an?\\s+)?((?:${DAY}\\s+(?:at\\s+)?)?(?:\\d{1,2}(?::\\d{2})?\\s*(?:[ap]\\.?m\\.?|o['\\u2019]?clock)|\\d{1,2}:\\d{2}|noon|midnight)(?:\\s+${DAY})?)\\s+(?:reminder|alarm)\\s*[,:;.-]*\\s+(?:(?:to|for|about|that\\s+says)\\s+)?(\\S+\\s+\\S.*)$`);
/** With a colon after it one word is enough: "noon reminder: eat". */
const HOUR_NAMED = re(`^${SO}(?:an?\\s+)?((?:${DAY}\\s+(?:at\\s+)?)?(?:\\d{1,2}(?::\\d{2})?\\s*(?:[ap]\\.?m\\.?|o['\\u2019]?clock)|\\d{1,2}:\\d{2}|noon|midnight)(?:\\s+${DAY})?)\\s+(?:reminder|alarm)\\s*:\\s*(\\S.*)$`);
/** "The 4pm reminder needs to be 5pm": the one he has at that hour, moved. It was made into an event called Reminder Bes 5pm. */
const HOUR_OF = re(`^(?:the|my|that)\\s+(\\d{1,2}(?::\\d{2})?(?:\\s*[ap]\\.?m\\.?)?|noon|midnight)\\s+(reminder|alarm|one|meeting|lesson|practice|appointment|appt|call|thing|session)\\s+(?:(?:needs|has|ought)\\s+to|should|gotta)\\s+(?:be|go|move|start)\\s+(?:(?:moved|changed|pushed)\\s+)?(?:to\\s+|at\\s+)?(\\S.*?)${END}`);
const hourFirst: Way = (t) => {
  const its = HOUR_OF.exec(t);
  if (its && isWhenOnly(its[3]!.replace(/^(?=\d)/, "at "))) return `move the ${its[1]} ${its[2]} to ${its[3]}`;
  const m = HOUR_FIRST.exec(t) ?? HOUR_NAMED.exec(t), what = m && clean(m[2]!);
  if (!m || !what || /\?\s*$/.test(t) || /^(?:is|was|needs?|should|has|didn['\u2019]?t|never|goes|went|only|off|on|move|change|cancel|delete|push|turn|and|but|instead|please)\b/i.test(what) || /^\S+\s+(?:it|that|this|them)\b/i.test(what)) return null;
  return `remind me ${at(m[1]!)} ${DOES.includes(what.split(/\s+/)[0]!.toLowerCase()) ? `to ${what}` : about(what)}`;
};
/** "New note. Bunt defense. First and third crash, second covers first": what it is called, and then what it says. A sentence is no name. */
const NEW_NOTE = /^(?:(?:ok|okay|so|hey|please|can\s+you|could\s+you)[,\s]+)*(?:(?:make|start|take|create|open|write|add)\s+(?:me\s+)?(?:an?|another)\s+(?:new\s+|quick\s+)?|(?:new|another)\s+)note\s*[.:;,-]+\s+(?:(?:called|titled|named|title)\s+)?([^.:;,!?\n]{2,48}?)\s*[.:]\s+(\S.{8,})$/i;
const newNote: Way = (t) => {
  const m = NEW_NOTE.exec(t), name = m?.[1]?.trim();
  return m && name && words(name) < 6 && !SAYS.test(name) && !POINTS.test(name) && !/\b(?:i|we|he|she|they|you|it|\w+ed)\b/i.test(name) && !sureTask(name) && !HAS_WHEN.test(name) ? `new note called ${name}: ${m[2]}` : null;
};
/** "I feel like shit clear my afternoon", "I'm sick so cancel everything today": how he is, and then what he wants done about it. */
const HOW_I_AM = re(`^(?:(?:man|ugh|ok|okay|so|hey|dude|honestly)[,\\s]+)*(?:i\\s+feel|i(?:['\\u2019]m|\\s+am)?\\s+feeling|feeling|i(?:['\\u2019]m|\\s+am))\\s+(?:(?:really|so|super|pretty|just|kinda|kind\\s+of|too)\\s+)*(?:like\\s+(?:shit|crap|garbage|hell|death|trash|dirt|ass)|sick|awful|terrible|horrible|wiped(?:\\s+out)?|exhausted|beat|dead|rough|gross|lousy|under\\s+the\\s+weather|not\\s+(?:good|great|well)|hung\\s?over|nauseous|tired)(?:\\s+(today|right\\s+now|this\\s+morning|tonight))?${STOP}${SO}(?=(?:clear|cancel|call\\s+off|wipe|move|push|reschedule|free\\s+up|skip|scrap|open\\s+up)\\s+\\S)`);
const howIAm: Way = (t) => { const m = HOW_I_AM.exec(t), rest = m && clean(t.slice(m[0].length)); return m && rest && !/\?\s*$/.test(t) ? `${rest}${/^(?:today|tonight)$/i.test(m[1] ?? "") && !HAS_WHEN.test(rest) ? ` ${m[1]}` : ""}` : null; };
/** "Wasn't there something I was supposed to do for Memorial Day": he asks, with a no in front of it. */
const WASNT_THERE = re(`^${SO}(?:was|is|were|are)n['\\u2019]?t\\s+there\\s+(?:something|anything|some\\s+(?:stuff|things?)|an?\\s+(?:thing|couple\\s+(?:of\\s+)?things))\\s+(?:else\\s+)?(?:that\\s+)?(?:i|we)\\s+(?:(?:was|were|am|are)\\s+supposed\\s+to|had\\s+to|have\\s+to|need(?:ed)?\\s+to|gotta|(?:was|were)\\s+(?:gonna|going\\s+to))\\s+((?:do|get|buy|bring|send|finish|call|sign\\s+up|take\\s+care\\s+of)\\b.*?)[?.!\\s]*$`);
const wasntThere: Way = (t) => { const m = WASNT_THERE.exec(t); return m ? `what do I have to ${m[1]}?` : null; };

/** "I'm back to lifting every Monday at 6": what it is and when, told as news of him. */
const BACK_TO = re(`^${SO}(?:i|we)(?:['\\u2019](?:m|re)|\\s+am|\\s+are)?\\s+(?:(?:gonna|going\\s+to)\\s+(?:be|get|go)\\s+)?back\\s+(?:to|at)\\s+(\\w+ing\\b.*)$`);
const backTo: Way = (t) => { const m = BACK_TO.exec(t); return m && !/\?\s*$/.test(t) && HAS_WHEN.test(m[1]!) ? m[1]! : null; };
/** "Call the Porta Potty people this week, top priority", "... like that is the number one thing": how much it matters, said after what it is. It was asked
 *  about as a question of his. "Call Sal is my top priority" is about one he may have already (changeWords.ts). */
const RANK_AFTER = re(`^${SO}(\\S.{4,}?)(?:\\s*[,.;:-]+\\s*(?:(?:and|like|because|cause|so|honestly)\\s+)*(?:(?:that|this|it|which)(?:['\\u2019]s|\\s+is)\\s+)?|\\s+(?:(?:and|like|because|cause|so|honestly)\\s+)*(?:that|this|it|which)(?:['\\u2019]s|\\s+is)\\s+|\\s+(?=top\\s+priority))(?:(?:like|really|honestly|literally|definitely)\\s+)?(?:the\\s+|my\\s+|a\\s+|our\\s+)?(?:(?:top|number\\s+one|highest|biggest|high|main)\\s+(?:priority|thing)|most\\s+important\\s+thing|priority\\s+(?:number\\s+)?one)(?:\\s+(?:right\\s+now|for\\s+(?:me|the\\s+week)|on\\s+(?:my|the)\\s+list|i\\s+(?:have|got)(?:\\s+to\\s+do)?|this\\s+week|today))*${END}`);
/** And said before it: "top priority: call Sal", "number one thing this week, I gotta call the Porta Potty people". */
const RANK_FIRST = re(`^${SO}(?:(?:that|this|it|here)(?:['\\u2019]s|\\s+is)\\s+)?(?:the\\s+|my\\s+|our\\s+)?(?:(?:top|number\\s+one|biggest|main)\\s+(?:priority|thing)|most\\s+important\\s+thing|priority\\s+(?:number\\s+)?one)(?:\\s+(?:for\\s+)?(today|tomorrow|this\\s+week|right\\s+now|me))?\\s*(?:[,:;.-]+\\s*|\\s+is\\s+(?:to\\s+)?)(?:(?:i|we)(?:['\\u2019]ve)?\\s+(?:gotta|(?:have|need|got)\\s+to)\\s+|to\\s+)?(\\S.{4,}?)${END}`);
const rankAfter: Way = (t) => {
  const f = RANK_FIRST.exec(t), first = f && clean(f[2]!);
  if (f && first && sureTask(first) && !POINTS.test(first)) return `add a high priority task to ${first}${f[1] && /^t/i.test(f[1]) && !HAS_WHEN.test(first) ? ` ${f[1]}` : ""}`;
  const m = RANK_AFTER.exec(t), what = m && clean(m[1]!);
  return m && what && sureTask(what) && !POINTS.test(what) && !/^(?:make|set|mark|put|move|bump|keep|change|show|tell|add|flag)\b/i.test(what) && !/\b(?:is|are|as|a|my|the|it|be)$/i.test(what) ? `add a high priority task to ${what}` : null;
};
/** "The board meeting got bumped a week, same time same place", "move it to Friday same time": what does not change needs no saying. */
const MOVES_IT = "(?:mov(?:e|ed)|push(?:ed)?|bump(?:ed)?|shift(?:ed)?|switch(?:ed)?|reschedul(?:e|ed)|slid(?:e)?|kick(?:ed)?)";
const NO_CHANGE = re(`^(.*\\b${MOVES_IT}\\b.*?)[,\\s]+(?:(?:and|but|just)\\s+)*(?:(?:at|for)\\s+)?(?:the\\s+)?same\\s+(?:time|place|spot|location)(?:[,\\s]+(?:(?:and|at)\\s+)*(?:the\\s+)?same\\s+(?:time|place|spot|location))*${END}`);
const A_MONTH_DAY = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
/** "Albany got bumped a week, it's March 6th now": the day it is on now is the whole of it. */
const A_DATE = `(?:${A_MONTH_DAY}\\s+\\d{1,2}(?:st|nd|rd|th)?|(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)|(?:(?:this|next)\\s+)?(?:sun|mon|tues|wednes|thurs|fri|satur)day|tomorrow)(?:\\s+at\\s+\\d{1,2}(?::[0-5]\\d)?(?:\\s*[ap]\\.?m\\.?)?)?`;
const WAS_MOVED = "(?:got|was|has\\s+been|is\\s+getting|is)\\s+(?:moved|pushed|bumped|shifted|kicked)(?:\\s+(?:back|out|up|forward))?(?:\\s+(?:by\\s+)?(?:an?|one|two|three|\\d)\\s+(?:weeks?|days?))?(?:\\s+(?:later|back|out|earlier|up|forward))?";
const NOW_ON = re(`^((?:the|my|our)\\s+\\S.{2,40}?|\\S+(?:\\s+\\S+){0,3}?)\\s+${WAS_MOVED}(?:\\s*[,;.:]?\\s*(?:(?:and|so)\\s+)?(?:now\\s+)?(?:it|that|they)(?:['\\u2019](?:s|re)|\\s+(?:is|are))\\s+(?:now\\s+)?(?:on\\s+)?(${A_DATE})(?:\\s+(?:now|instead))?|\\s*,?\\s+(?:on\\s+)?(${A_DATE})\\s+now)${END}`);
const GOT_BUMPED = re(`^((?:the|my|our)\\s+\\S.{2,40}?|[A-Z]\\S.{2,40}?|\\S+(?:\\s+\\S+){0,3}?)\\s+(?:got|was|has\\s+been|is\\s+getting|been|is)\\s+(?:moved|pushed|bumped|shifted|kicked)\\s+(?:(back|out|up|forward)\\s+)?(?:by\\s+)?(an?|one|two|three|\\d)\\s+(weeks?|days?|hours?)(?:\\s+(later|back|out|earlier|up|forward))?${END}`);
const sameTime: Way = (t) => {
  const on = NOW_ON.exec(t);
  if (on && !POINTS.test(on[1]!) && !/^(?:i|we|you)\b/i.test(on[1]!)) return `move ${on[1]} to ${on[2] ?? on[3]}`;
  const s = NO_CHANGE.exec(t), said = s && HAS_MOVE(s[1]!) ? clean(s[1]!) : t, m = GOT_BUMPED.exec(said);
  if (m && !POINTS.test(m[1]!) && !/^(?:i|we|you)\b/i.test(m[1]!)) return `move ${m[1]} ${/^an?$/i.test(m[3]!) ? "one" : m[3]} ${m[4]} ${/^(?:up|earlier|forward)$/i.test(m[2] ?? m[5] ?? "") ? "earlier" : "later"}`;
  return said === t ? null : said;
};
/** A move that says where to: there is something left to do once "same time" is gone. */
const HAS_MOVE = (s: string): boolean => HAS_WHEN.test(s) || /\b(?:an?|one|two|three|\d)\s+(?:weeks?|days?|hours?)\b|\b\d{1,2}(?:st|nd|rd|th)\b|\bto\s+\S/i.test(s);

/** "I signed up for the swing video app, it's $12.99 a month", "I pay $12.99 a month for Spotify": what it is and what it costs are one thing, and were cut in
 *  two at the comma. Rent and insurance are bills, and a person is paid for work. */
const NAMED_SUB = "(?:(?:the|that|this|a|an|my|our)\\s+)?(?!(?:rent|mortgage|insurance|it|that|them|him|her|car|storage|daycare|child|lessons?)\\b)(\\S.{1,50}?)", A_RATE = "(\\$\\d[\\d,.]*)(?:\\s*(?:dollars|bucks))?\\s*(?:a|per|each|every|\\/)\\s*(month|year|mo|yr)\\b(?:[\\s,]+(?:starting|beginning|as\\s+of|from)\\s+(?:today|now|right\\s+now|this\\s+month))?";
const SIGNED_UP = re(`^${SO}(?:i|we)\\s+(?:(?:just|finally|also)\\s+)*(?:signed\\s+up\\s+for|subscribed\\s+to|started\\s+paying\\s+for)\\s+${NAMED_SUB}\\s*[,.;]?\\s+(?:(?:so|and)\\s+)?(?:(?:it|that)(?:['\\u2019]s|\\s+is|\\s+costs?|\\s+runs?)(?:\\s+me)?\\s+)?(?:(?:only|just|like|about)\\s+)?${A_RATE}${END}`), I_PAY = re(`^${SO}(?:i|we)(?:['\\u2019](?:m|re)|\\s+am|\\s+are)?\\s+(?:(?:also|now|still)\\s+)*pay(?:ing)?\\s+${A_RATE}\\s+(?:for|to)\\s+${NAMED_SUB}${END}`);
const signedUp: Way = (t) => { const s = SIGNED_UP.exec(t), p = s ? null : I_PAY.exec(t); return s ? `add ${s[1]} subscription ${s[2]} a ${s[3]}` : p ? `add ${p[3]} subscription ${p[1]} a ${p[2]}` : null; };

/** "Hitters group Monday, Wednesday and Friday 4 to 5:30 next week only": which week it is belongs beside the days, and it was left in the name of it. */
const A_WD = "(?:sun|mon|tues|wednes|thurs|fri|satur)day", A_TIME = "(?:\\d{1,2}(?::[0-5]\\d)?(?:\\s*[ap]\\.?m\\.?)?|noon|midnight)";
const WEEK_LAST = re(`^(\\S.*?\\s)(?:on\\s+)?(${A_WD}(?:\\s*,\\s*${A_WD})*(?:,?\\s+and\\s+${A_WD})?)\\s+((?:at\\s+|from\\s+)?${A_TIME}(?:\\s*(?:-|to|till|until)\\s*${A_TIME})?)\\s+next\\s+week(?:\\s+only)?${END}`);
const weekLast: Way = (t) => { const m = WEEK_LAST.exec(t); return m && !/\b(?:next|every|each)\s+$/i.test(m[1]!) ? `${m[1]}next week ${m[2]} ${m[3]}` : null; };

// ---- THE BUTTON'S OWN WORDS, AND A THING TAKEN BACK (Dave, 28 December 2026: "Everything should be EASY for users") ----

/** "Mark read twelve books achieved", "set my marathon goal as accomplished": the button on a goal says Mark Achieved, and so does he. It is the same thing
 *  as done, and the readers know done. "Mark my Read Twelve Books goal as achieved" was held for the AI, and with the AI off it went nowhere. */
const MARK_ACHIEVED = re(`^${SO}(?:mark|set|call|count|check|tick)\\s+(?:off\\s+)?(\\S.*?)\\s+(?:off\\s+)?(?:as\\s+|to\\s+)?(?:achieved|accomplished)${END}`);
const IS_ACHIEVED = re(`^(\\S.*?)\\s+(?:is|are|has\\s+been|have\\s+been|got)\\s+(?:(?:now|finally|already)\\s+)*(?:achieved|accomplished)${END}`);
const achieved: Way = (t) => { const m = MARK_ACHIEVED.exec(t); if (m) return `mark ${clean(m[1]!)} done`; const s = IS_ACHIEVED.exec(t); return s && !CLAUSE.test(s[1]!) && words(s[1]!) <= 8 ? `${clean(s[1]!)} is done` : null; };
/** "Unfinish buy milk", "I didn't mean to finish buy milk", "oops, I didn't mean to check off the report": the tick comes off, and "reopen" is the word
 *  the readers know. "Unfinish Buy Milk" was saved as a task of that name. */
const SORRY = "(?:(?:no|wait|oops|whoops|oops\\s+sorry|oh|ugh|ah|uh|hey|man|crap|shit|shoot|damn|dammit|dang|darn|fuck|sorry|actually|my\\s+bad)[,.!\\s]+)*";
const DIDNT = "(?:i|we)\\s+(?:did\\s*n['\u2019]?t|did\\s+not|never)\\s+mean(?:t)?\\s+to\\s+";
const UNFINISH = re(`^${SORRY}${SO}(?:un-?finish|un-?do\\s+finishing|un-?done)\\s+(\\S.*?)${END}`);
/** "I checked off buy milk by accident", "I accidentally deleted the dentist, put it back": he never meant to. Only in the app's own words for it: what he threw
 *  away or closed by accident is no record of his. */
const BY_MISTAKE = "(?:by\\s+(?:accident|mistake)|accidentally|on\\s+accident|mistakenly)", AND_BACK = "(?:[,.;]?\\s*(?:and\\s+|so\\s+)?(?:(?:can|could)\\s+you\\s+|please\\s+|just\\s+)*(?:put|bring|get)\\s+(?:it|that)\\s+back)?";
const TICKED = "(?:(?:checked|ticked|crossed)\\s+off\\s+(\\S.*?)|(?:checked|ticked|crossed)\\s+(\\S.*?)\\s+off|marked\\s+(\\S.*?)\\s+(?:as\\s+)?(?:done|finished|complete|completed))", DELETED = "(?:deleted|removed|erased)";
const DONE_BY_MISTAKE = re(`^${SORRY}(?:(?:i|we)\\s+)?(?:just\\s+)?(?:${BY_MISTAKE}\\s+${TICKED}|${TICKED}\\s+${BY_MISTAKE})${AND_BACK}${END}`);
const GONE_BY_MISTAKE = re(`^${SORRY}(?:(?:(?:i|we)\\s+)?(?:just\\s+)?(?:${BY_MISTAKE}\\s+${DELETED}\\s+(\\S.*?)|${DELETED}\\s+(\\S.*?)\\s+${BY_MISTAKE}|(?:should\\s*n['\u2019]?t|should\\s+not)\\s+have\\s+${DELETED}\\s+(\\S.*?))|(\\S.*?)\\s+(?:was|got)\\s+(?:${DELETED}\\s+${BY_MISTAKE}|${BY_MISTAKE}\\s+${DELETED}))${AND_BACK}${END}`);
const NOT_MEANT_DONE = re(`^${SORRY}${DIDNT}(?:finish|complete|check\\s+off|tick\\s+off|cross\\s+off|close|mark|check|tick)\\s+(?:off\\s+)?(\\S.*?)(?:\\s+(?:off|(?:as\\s+)?(?:done|finished|complete|completed)))?${END}`);
/** "Not done", and nothing else: the one he just ticked. */
const NOT_DONE = /^(?:(?:no|wait|oops|whoops|sorry|actually)[,.!\s]+)*not\s+(?:done|finished|complete)(?:\s+yet)?[.!]*$/i;
const unfinished: Way = (t) => { if (NOT_DONE.test(t)) return "mark it not done"; const m = UNFINISH.exec(t) ?? NOT_MEANT_DONE.exec(t) ?? DONE_BY_MISTAKE.exec(t), it = m?.slice(1).find(Boolean); return it ? `reopen ${clean(it)}` : null; };
/** "I didn't mean to delete buy milk" asks for it back, and "undelete" can mean nothing else (getBack.ts). Said of "it", it is the last change taken back,
 *  as "put it back" is (readLine.ts, readUndo). */
const NOT_MEANT_GONE = re(`^${SORRY}${DIDNT}(?:delete|remove|erase|trash|get\\s+rid\\s+of|throw\\s+(?:out|away)|toss(?:\\s+out)?|cancel)\\s+(\\S.*?)${END}`);
const BACK_IT = re(`^${SORRY}${SO}(?:un-?delete|restore|recover|un-?trash)\\s+(${IT})${END}`);
const notGone: Way = (t) => { const it = BACK_IT.exec(t); if (it) return `put ${it[1]!.toLowerCase()} back`; const m = NOT_MEANT_GONE.exec(t) ?? GONE_BY_MISTAKE.exec(t), what = m?.slice(1).find(Boolean); return what && !/\s(?:from|off)\s/i.test(what) ? /^the\s+wrong\s+(?:one|thing|task|event|reminder|note|bill)$/i.test(clean(what)) ? "put it back" : (re(`^${IT}$`).test(clean(what)) ? `put ${clean(what).toLowerCase()} back` : `undelete ${clean(what)}`) : null; };

/** WHAT A THING IS CALLED, said of the one in front of him (2 January 2027): "call it Tape Run", "title it Budget Lunch", "the name should be Tape Run", "make it say buy
 *  grip tape". Right after "buy tape", "call it Tape Run" put a second task on his list called Call the Tape Tape Run, with the AI on and off. "Call it a day", "call it
 *  off" and "call that number" name nothing. */
const NOT_A_NAME_FOR_IT = "(?!(?:an?\\s+(?:day|night|win|loss|draw|wash|career|season|morning|evening|week)|quits|(?:all|both|everything)\\s+(?:off|in|back|up|out)|off|in|back|up|out|down|over|even|good|done|close|close\\s+enough|square|when|if|what(?:ever)?|like|at|on|by|for|from|with|before|after|until|till|and|or|but|again|later|now|today|tonight|tomorrow|next|this|that|it|one|ones|then|please)\\b)";
const NAME_IT = re(`^(?:(?:let['\\u2019]?s|just|actually|ok|okay|and|so|no|nah|please|i(?:['\\u2019]?d|\\s+would)?\\s+(?:want|like)\\s+to|we\\s+can|you\\s+can|can\\s+(?:you|we))[,\\s]+)*(?:call|name|title|label|rename|retitle)\\s+(?:it|(?:that|this|the\\s+(?:first|second|third|fourth|last|other))\\s+one)\\s+(?:to\\s+|as\\s+)?["'\\u2018\\u201c]?(${NOT_A_NAME_FOR_IT}\\S.*?)["'\\u2019\\u201d]?${END}`);
const NAME_THIS = new RegExp("^(?:(?:[Ll]et['\\u2019]?s|[Jj]ust|[Aa]ctually|[Oo]k(?:ay)?|[Ss]o|[Nn]o|[Pp]lease)[,\\s]+)*(?:[Cc]all|[Nn]ame|[Tt]itle|[Ll]abel|[Rr]ename)\\s+(?:that|this)\\s+(?:to\\s+|as\\s+)?[\"'\\u2018\\u201c]?(\\p{Lu}[\\p{L}\\d'\\u2019-]*(?:\\s+[\\p{L}\\d'\\u2019&-]+){0,5})[\"'\\u2019\\u201d]?[.!]*$", "u");
const ITS_NAME = re(`^(?:(?:just|actually|ok|okay|and|so|no|nah|please)[,\\s]+)*(?:(?:change|switch|set|make)\\s+(?:the|its)\\s+(?:name|title)\\s+(?:to\\s+|be\\s+)?|(?:the|its)\\s+(?:name|title)\\s+(?:should\\s+(?:be|say)|is\\s+(?:supposed\\s+to\\s+be|really|actually)|needs\\s+to\\s+be)\\s+|make\\s+(?:it|that|this)\\s+say\\s+|(?:put|save|file|list|have)\\s+(?:it|that|this)\\s+(?:down\\s+)?as\\s+(?!(?:an?|my|the|done|paid|finished|complete|completed|high|low|urgent|important|private|read|is)\\b))["'\\u2018\\u201c]?(\\S.*?)["'\\u2019\\u201d]?${END}`);
const WHICH_ONE_OF = re(`\\b(?:call|name|title|label|rename|retitle)\\s+(the\\s+(?:first|second|third|fourth|last|other)|that|this)\\s+one\\b`);
const nameIt: Way = (t) => { const m = NAME_IT.exec(t) ?? NAME_THIS.exec(t) ?? ITS_NAME.exec(t); if (!m || m[1]!.split(/\s+/).length > 12 || /[?,;]/.test(m[1]!)) return null; const of = WHICH_ONE_OF.exec(t)?.[1]; return `rename ${of ? `${of.toLowerCase()} one` : "it"} to ${clean(m[1]!)}`; };

/** WHERE IT IS SAYS WHAT IT IS (2 January 2027): "delete Kim Lee from my contacts", "take camp ideas out of my notes", "remove team practice from my calendar", "get rid of
 *  Kim's contact". The order the readers know names the kind. "Take Kim Lee Out of My Contacts" was a new task with the AI off, and "delete buy milk from my tasks" asked
 *  which tasks. A whole list, a day and "it" have readers of their own, and "take the roast out of the freezer" is a chore. */
const GOES = "(?:delete|remove|erase|trash|wipe|drop|clear|scratch|strike|take|pull|kill|knock|lose|get\\s+rid\\s+of|get)";
const KEPT_IN: readonly [RegExp, string][] = [
  [/^(?:contact|address|phone|people)/i, "contact"], [/^(?:cal|sched|agenda)/i, "event"], [/^note/i, "note"], [/^remind/i, "reminder"], [/^bill/i, "bill"], [/^goal/i, "goal"], [/^project/i, "project"], [/./, "task"],
];
const FROM_WHERE = re(`^${SO}(${GOES})\\s+(\\S.*?)\\s+(from|off(?:\\s+of)?|out\\s+of|on|in)\\s+(?:my|the|our)\\s+(contacts?(?:\\s+(?:list|book|app))?|address\\s*book|phone\\s*book|people\\s+list|(?:to-?\\s?do|task)s?(?:\\s+lists?)?|to-?\\s?dos|lists?|calendar|schedule|agenda|notes|reminders?(?:\\s+list)?|bills(?:\\s+list)?|goals(?:\\s+list)?|projects(?:\\s+list)?)${END}`);
const AS_A = re(`^${SO}(${GOES})\\s+(\\S.*?)(?:\\s+as\\s+an?\\s+(contact|task|reminder|goal|project|bill)|['\\u2019]s?\\s+(contact)(?:\\s+(?:card|info|information|details|record|entry))?)${END}`);
/** What is no one thing by its name: a part of one, a sweep, or a word that points. */
const NO_ONE_THING = /^(?:me|us|myself|him|her|them|it|that|this|those|these|both|one|all|every|each|any|everything|anything|everyone|everybody|nothing|half|most|some|whatever|stuff|things|duplicates?|dupes?|blanks?)\b|\b(?:ones?|tasks|events|notes|reminders|contacts|bills|goals|projects|items|things|stuff|people|duplicates|number|address|email|phone|birthday|line|lines|sentence|paragraph|word|words|part|bit|rest|first|second|third|fourth|last|top|bottom|next)\b/i;
const SORTED_ONES = /^(?:(?:all\s+(?:of\s+)?)?(?:the|my)\s+|all\s+)?(done|finished|completed|checked[- ]off|late|overdue)(?:\s+(?:ones?|stuff|things|items))?$/i;
const awayFrom: Way = (t) => {
  const as = AS_A.exec(t), m = as ? null : FROM_WHERE.exec(t), what = clean((as ?? m)?.[2] ?? "");
  if (!what || /[?,;\n]/.test(what)) return null;
  // "Pull up Marco's contact", "get Kim's contact", "take out my notes": to look at it. Only a word that means gone, by itself, deletes somebody's card.
  if (/^(?:up|back|in|down|on|out|over|together|through|around|along|aside|into|at|me)\b/i.test(what)) return null;
  if (as?.[4] && !/^(?:delete|remove|erase|trash|wipe|get\s+rid|scratch)/i.test(as[1]!)) return null;
  if (as) return NO_ONE_THING.test(what) ? null : `delete the ${(as[3] ?? as[4])!.toLowerCase()} ${what}`;
  const verb = m![1]!.toLowerCase(), away = m![3]!.toLowerCase(), kind = KEPT_IN.find(([r]) => r.test(m![4]!))![1], plain = /^(?:delete|remove|erase|trash|wipe|get\s+rid)/.test(verb);
  // "Take notes in my calendar" takes nothing away, and "get milk from the list" may be the shop.
  if ((!plain && /^(?:on|in)$/.test(away)) || (verb === "get" && away === "from")) return null;
  const sort = kind === "task" ? SORTED_ONES.exec(what)?.[1] : undefined;
  if (sort) return `delete my ${/late|overdue/i.test(sort) ? "late" : "done"} tasks`;
  if (NO_ONE_THING.test(what)) return null;
  if (kind === "event" && isWhenOnly(what)) return `take ${what} off my calendar`;
  // "Take milk off my list", "take the dentist off my calendar": the readers know those as they are.
  if (!plain && !/^(?:strike|erase|wipe|knock|kill|lose|clear)/.test(verb) && /^(?:task|event)$/.test(kind)) return null;
  return `delete the ${kind} ${what.replace(/^(?:the|my|our)\s+/i, "")}`;
};
// ---- WHAT IT WAITS ON, SAID FIRST (2 January 2027) ----
//
// "If Kim cancels remind me to call Jesse" saved Call Jesse and held the rest, so what he is to do stood on his list without the one thing it waits on. It is one thing, said
// the other way round: remind me to call Jesse if Kim cancels. Only where what is to be done is HIS to do. A change to his own calendar that waits on something ("if it
// rains, move practice to Tuesday") is not one the app can make ahead of time, and is left whole for the AI.
const WAITS = re("^(?:if|when|once|whenever|unless|as\\s+soon\\s+as|the\\s+(?:next\\s+)?(?:time|minute|moment|second)(?:\\s+that)?)\\s+(?=\\S)"), THEN = re("^(?:then\\s+|please\\s+|(?:you\\s+can|can\\s+you|could\\s+you)\\s+|i\\s+(?:need|have|want)\\s+to\\s+|i(?:['\\u2019]ll|\\s+should|\\s+gotta)\\s+)+(?=\\S)");
const HIS_JOB = re("^(?:(?:remind\\s+me|make\\s+sure\\s+i)\\s+\\S|(?:", HIS_TO_DO, ")\\s+\\S)");
/** What something does or is, said of it: "Kim CANCELS", "practice GETS cancelled", "the check COMES in". A word for more than one of a thing is not one: "the parents". */
const ACTS = /^(?:is|are|am|was|were|has|have|had|do|does|did|can|could|will|would|gets?|got|goes|go|comes?|came|says?|said|calls?|called|texts?|texted|shows?|needs?|wants?|feels?|hears?|works?|falls?|\w+n['\u2019]?t|\w+(?:ed|[^s'\u2019]s))$/i;
/** "If Kim cancels", "once the check comes in", "when I get home": somebody or something, and what it does. */
function happens(said: string): boolean {
  const w = said.replace(WAITS, "").trim().split(/\s+/), from = /^(?:the|my|our|a|an|his|her|their|any|every|each|some|one\s+of)$/i.test(w[0] ?? "") ? 1 : 0, who = w[from] ?? "", next = w.slice(from + 1);
  if (!who || !next.length || w.length > 12 || /\b(?:and|but|so|or|to|the|a|an|my|our|his|her|their|for|with|of|in\s+order)$/i.test(said) || HIS_JOB.test(next.slice(1).join(" ")) && /\b(?:remind\s+me|make\s+sure)\b/i.test(said)) return false;
  return next.some((x) => ACTS.test(x)) || /^(?:i|we|you|they|[\w-]+[^s]s|(?:i|we|you|they|he|she|it)['\u2019](?:m|re|s|ve|ll|d))$/i.test(who);
}
const THEM_OF: Record<string, string> = { her: "she", him: "he" };
const ifFirst: Way = (t) => {
  // "When does it get out" is a question, with its mark or without.
  if (!WAITS.test(t) || /\?\s*$/.test(t) || /^when(?:['\u2019]?s|\s+(?:do|does|did|is|are|was|were|will|would|can|could|should|am|has|have))\b/i.test(t) || /^(?:when|once|whenever)\s+(?:i|we)\s+(?:was|were|did|had)\b/i.test(t)) return null;
  for (const m of t.matchAll(/[,\s]+(?=\S)/g)) {
    const on = clean(t.slice(0, m.index)), todo = clean(t.slice(m.index + m[0].length).replace(THEN, ""));
    // "If he doesn't call back by Tuesday remind me ...": what he doesn't do is still to be said, and it was cut in the middle of it.
    if (!HIS_JOB.test(todo) || !happens(on) || (!/,/.test(m[0]) && /(?:\b(?:do|does|did|is|are|was|were|has|have|had|can|could|will|would|should|not|never)|n['\u2019]?t)$/i.test(on))) continue;
    // "If it works, send it": nothing in it says what.
    if (/^[a-z]+(?:\s+(?:up|off|out|in|back))?\s+(?:it|that|this|them|one)$/i.test(todo)) return null;
    // "When Kim gets here give her the roster": who it is for was said in the other half.
    const who = /^\S+(?:\s+(?:soon\s+as|next\s+time|time|minute|moment|second))?\s+([A-Z][\w'\u2019-]+)\s/.exec(on)?.[1], of = /\s(?:from|see|saw|talk\s+to|hear\s+from|meet)\s+([A-Z][\w'\u2019-]+)(?=\s|$)/.exec(on)?.[1], it = /\b(her|him)\b/i.exec(todo), he = it && THEM_OF[it[1]!.toLowerCase()];
    if (of && it) return `${todo.replace(it[0], of)} ${on.replace(of, it[1]!.toLowerCase()).replace(/^./, (x) => x.toLowerCase())}`;
    if (who && it && he && who !== "I") return `${todo.replace(it[0], who)} ${on.replace(who, he).replace(/^./, (x) => x.toLowerCase())}`;
    return said(todo, on);
  }
  return null;
};
/** "When the package comes in sign for it", "if the parents ask for the schedule send it to them": what "it" and "them" are was said in the other half. Null: it was not, and a
 *  word that only points is no name of anything. */
function said(todo: string, on: string): string | null {
  const low = (s: string) => s.replace(/^./, (x) => x.toLowerCase()), nouns = [...on.matchAll(/\b(the|my|our)\s+([a-z][\w-]*)(?=\s|$)/gi)].map((m) => ({ said: m[0], many: /[^s]s$/i.test(m[2]!), at: m.index })), opens = on.replace(WAITS, ""), first = nouns[0] && opens.toLowerCase().startsWith(nouns[0].said.toLowerCase()) ? nouns[0] : null;
  let does = todo, when = on;
  if (/\b(?:them|those|these)\b/i.test(does)) { if (!first?.many) return null; does = does.replace(/\b(?:them|those|these)\b/i, first.said.toLowerCase()); when = when.replace(first.said, "they"); }
  if (/\b(?:it|that one|this one)\b/i.test(does)) { const one = nouns.filter((x) => !x.many); if (one.length !== 1) return null; does = does.replace(/\b(?:it|that one|this one)\b/i, one[0]!.said.toLowerCase()); when = when.replace(one[0]!.said, "it"); }
  return /\b(?:it|them|those|these|they)\b/i.test(does) ? null : `${does} ${low(when)}`;
}

/** "Practice is at the other gym on Monday": which one, said last. "Practice Monday is at the other gym" is the order the readers know (2 January 2027). */
const WHERE_THEN_DAY = re(`^((?:the\\s+|my\\s+|our\\s+)?(?!(?:i|we|he|she|they|it|that|this|there|what|where|when|who)\\b)[a-z][^,?]{1,40}?)\\s+(is|will\\s+be)\\s+(at|in)\\s+((?!\\d|noon\\b|midnight\\b)(?:(?!(?:so|and|but|because|cuz|if|when|then|or|until|till|to|for|on|i|we)\\b)[^\\s,?]+\\s+){0,4}(?!on\\b)[^\\s,?]+)\\s+(?:on\\s+)?(today|tonight|tomorrow|(?:this\\s+|next\\s+)?(?:sun|mon|tues|wednes|thurs|fri|satur)day)\\s*[.!]*$`);
const whereThenDay: Way = (t) => { const m = WHERE_THEN_DAY.exec(t); return m && !/\b(?:sun|mon|tues|wednes|thurs|fri|satur)day|today|tonight|tomorrow\b/i.test(m[1]! + m[4]!) && !/\b(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|the\s+(?:morning|afternoon|evening)|charge|trouble|effect|town)\b/i.test(m[4]!) ? `${m[1]} ${m[5]} ${m[2]} ${m[3]} ${m[4]}` : null; };
/** "Ping me in 15 minutes", "timer 20 minutes", "wake me up in 30 minutes": a timer, by another name. "Timer for 15 minutes for the pasta" says what it is for. */
const RING_ME = re(`^(?:please\\s+)?(?:(?:remind|ping|nudge|buzz|alert|wake)\\s+me(?:\\s+up)?\\s+in|(?:set\\s+|start\\s+)?(?:an?\\s+)?timer(?:\\s+for)?)\\s+(\\d{1,3}\\s+(?:minutes?|hours?))(?:\\s+for\\s+((?:the\\s+|my\\s+)?[a-z][\\w'\\u2019 -]{1,40}?))?\\s*[.!]*$`);
const ringMe: Way = (t) => { const m = RING_ME.exec(t); return m ? (m[2] ? `remind me in ${m[1]} about ${m[2]}` : `set a timer for ${m[1]}`) : null; };
/** "Booked dinner with Kim Friday at 7", "scheduled the dentist for 9 Monday", "got practice at 5 Friday": what he arranged is the thing itself, and it is to come. It was on his calendar as
 *  Booked Dinner with Kim (2 January 2027). Only with a day to come and an hour in it: with neither it is something he did. */
const ARRANGED = re("^(?:(?:i|we)(?:['\\u2019]ve|\\s+have)?\\s+)?(?:(?:just|already|finally|also)\\s+)*(?:booked|scheduled|reserved|arranged|planned(?=\\s+an?\\b)|pencill?ed\\s+in|registered\\s+for|signed\\s+up\\s+for|made(?=\\s+(?:(?:an?|the|my|our|some)\\s+)?(?:[a-z]+\\s+)?(?:reservations?|appointments?|appts?|plans|bookings?)\\b)|(?:got|added)(?=\\s+(?:(?:an?|the|my|our)\\s+)?(?:[a-z]+\\s+)?", MEETS, "\\b))\\s+(?:(?:us|me)\\s+)?((?!(?:solid|up|out|off|on|to|for|at|in|it|that|this|them|him|her|(?:an?|the|my)\\s+(?:reminder|alarm))\\b)\\S.*)$");
const ITS_HOUR = /\b(?:at|for|from|by)\s+(?:noon|midnight|\d{1,2}(?::[0-5]\d)?)(?![\d%:])(?!\s+(?:people|of|minutes?|hours?|days?|weeks?|months?|dollars|bucks|kids|guys|players))|\b\d{1,2}(?::[0-5]\d)?\s*[ap]\.?m\b/i, ITS_DAY_TO_COME = /\b(?:today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2})\b/i, GONE_BY = /\b(?:yesterday|ago|earlier|last\s+(?:night|week|month|year|(?:sun|mon|tues|wednes|thurs|fri|satur)day)|this\s+morning)\b/i;
const arranged: Way = (t) => { const m = ARRANGED.exec(t); return m && ITS_HOUR.test(m[1]!) && ITS_DAY_TO_COME.test(m[1]!) && !GONE_BY.test(t) && !/\?\s*$/.test(t) ? m[1]! : null; };
/** "Set aside 2 hours for the report tomorrow", "block off 30 minutes to call the plumber": what the time is for, and how much of it. It was a task called "Set Aside
 *  for the Report" (2 January 2027). Only what somebody works on is worked on: an hour for Kim or for the gym is the AI's to read. */
const TIME_SET_ASIDE = re(`^(?:(?:please|can\\s+you|could\\s+you|let['\\u2019]?s|(?:i|we)\\s+(?:need|want|have|gotta|should)(?:\\s+to)?)\\s+)*(?:(?:set|put)\\s+aside|block(?:\\s+(?:off|out))?|carve\\s+out|reserve)\\s+(?:me\\s+)?(?:(?:about|like|around|maybe|at\\s+least)\\s+)?(${HOW_LONG})\\s+(?:of\\s+time\\s+)?(\\S.*?)${END}`);
const OPENS_WHEN = /^(?:today|tonight|tomorrow|this|next|(?:sun|mon|tues|wednes|thurs|fri|satur)day|january|february|march|april|may|june|july|august|september|october|november|december|the\s+\d|\d)/i;
const WORKED_ON = /\b(?:reports?|budget|tax(?:es)?|paperwork|proposals?|plans?|planning|schedules?|website|site|presentation|deck|slides|books?|bookkeeping|billing|invoices?|e?mails?|inbox|newsletter|projects?|essay|homework|applications?|programs?|rosters?|lineups?|curriculum|flyers?|videos?|script|grant|resume|contracts?|thesis|spreadsheets?|payroll|receipts|garage|yard|basement|closet|lawn|fence)\b/i;
const timeFor: Way = (t) => {
  const m = TIME_SET_ASIDE.exec(t);
  if (!m || /\?\s*$/.test(t) || /\b(?:every|each)\b/i.test(t)) return null;
  for (const k of m[2]!.matchAll(/(?:^|\s)(to|for|on)\s+/gi)) {
    const before = m[2]!.slice(0, k.index).trim(), after = m[2]!.slice(k.index + k[0].length).trim(), to = /^to$/i.test(k[1]!);
    if ((before && !isWhenOnly(before)) || !after || OPENS_WHEN.test(after)) continue;
    const what = after.replace(/\s+(?:at\s+\d|on\s|tomorrow|today|tonight|this\s|next\s|(?:sun|mon|tues|wednes|thurs|fri|satur)day).*$/i, "");
    if (!to && !WORKED_ON.test(what)) return null;
    return `${to ? "" : "work on "}${after}${before ? ` ${before}` : ""} for ${m[1]!}`;
  }
  return null;
};
/** "Add chicken to groceries" goes where "add chicken to the grocery list" does. "Add 42 to groceries" is money. */
const TO_GROCERIES = re(`^((?:(?:please|can\\s+you|also|and|oh)[,\\s]+)*(?:add|put|throw|stick|toss|write)\\s+(?!(?:another\\s+)?\\$?\\d[\\d.,]*\\s+(?:more\\s+|dollars\\s+|bucks\\s+)?(?:to|on|in)\\b)[^$]+?)\\s+(?:to|on|onto|in|into)\\s+(?:(?:the|my|our)\\s+)?(groceries|grocery|shopping)${END}`);
const toGroceries: Way = (t) => { const m = TO_GROCERIES.exec(t); return m ? `${m[1]!} to the ${/^s/i.test(m[2]!) ? "shopping" : "grocery"} list` : null; };
/** "The gym closes at 9", "the pool opens at 6 on weekdays and noon on Sundays": the hours it keeps are a thing to know, and were an event today called "Gym Closes"
 *  (2 January 2027). Registration, tickets and a gate open once, and a day he names is that day. */
const AN_HOUR_IT_KEEPS = "(?:noon|midnight|\\d{1,2}(?::\\d{2})?(?:\\s*[ap]\\.?m\\b\\.?)?)", KEPT_DAYS = "(?:on\\s+)?(?:(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days|weekdays|weekends|every\\s+day|daily|during\\s+the\\s+week)(?:\\s*(?:,|and|&)\\s*(?:(?:sun|mon|tues|wednes|thurs|fri|satur)days|weekdays|weekends))*)";
const KEEPS_HOURS = re(`^(?:(?:so|and|ok|okay|hey|oh|btw|fyi)[,:\\s]+)*(?!(?:(?:the|my|our)\\s+)?(?:registration|sign-?\\s?ups?|tickets?|voting|polls?|applications?|enrol?lment|portal|window|bids?|auction|sale|entries|submissions?|nominations?|gates?|doors?|deal|offer|bidding|contest|raffle|survey|market|early|it|that|this|he|she|they|we|i|who|what|when)\\b)(?:(?:the|my|our)\\s+)?[a-z][\\w'\\u2019-]*(?:\\s+[\\w'\\u2019-]+){0,4}?\\s+(?:(?:always|usually|only)\\s+)?(?:opens?|closes?|is\\s+open|(?:stays|is)\\s+open)\\s+(?:(?:at|from|until|till|til|to|by)\\s+)?${AN_HOUR_IT_KEEPS}(?:\\s*(?:-|to|until|till)\\s*${AN_HOUR_IT_KEEPS})?(?:\\s+${KEPT_DAYS})?(?:\\s*(?:,|and|but|,\\s*and)\\s*(?:(?:it\\s+)?(?:opens?|closes?)\\s+)?(?:(?:at|from|until|till)\\s+)?${AN_HOUR_IT_KEEPS}(?:\\s*(?:-|to|until|till)\\s*${AN_HOUR_IT_KEEPS})?(?:\\s+${KEPT_DAYS})?)*${END}`);
const keepsHours: Way = (t) => (KEEPS_HOURS.test(t) && !/^(?:(?:the|my|our)\s+)?(?:[\w'\u2019-]+\s+){0,3}?(?:practice|game|camp|clinic|try-?outs?|sessions?|lessons?|meeting|class|season|tournament|event|show|film)\s+(?:opens?|closes?|is)\b/i.test(t) && !/\?\s*$/.test(t) && !/^(?:remind|remember|note|tell|text|ask|email)\b/i.test(t) ? `remember ${t}` : null);
// ---- FROM A HUNDRED AND TWENTY LINES WRITTEN BY SOMEBODY WHO HAD NOT SEEN THE APP (2 January 2027) ----
/** "Trash goes out every Sunday night, can you remind me": the asking is no part of its name. */
const ASKED_NICELY = /[\s,]+(?:(?:can|could|would|will)\s+(?:you|u)|please|pls)\s+(?:please\s+|just\s+)?(?=(?:remind|ping|alert|nudge|buzz)\s+me[.!?\s]*$)/i;
const remindAsked: Way = (t) => (ASKED_NICELY.test(t) && !/^(?:can|could|would|will|do|does|did|is|are|am|what|when|where|who|how)\b/i.test(t) ? t.replace(ASKED_NICELY, " ").replace(/[.!?\s]+$/, "") : null);
/** "Scratch practice Monday, do it Tuesday same time": it is moved, and keeps its hour. */
const DO_IT_THEN = /^(?:scratch|cancel|kill|drop|skip|nix)\s+(?!(?:that|it|this)\b)(\S.{1,50}?)\s*[,;.]\s*(?:(?:and|let['\u2019]?s|we(?:['\u2019]ll|\s+can)|just|instead)\s+)*(?:do|make|have|run|hold|play)\s+(?:it|that)\s+(?:on\s+)?(\S.{1,40}?)(?:\s+instead)?[.!]*$/i;
const doItThen: Way = (t) => { const m = DO_IT_THEN.exec(t), when = m && m[2]!.replace(SAME_TIME, "").trim(); return m && when && isWhenOnly(when.replace(/^(?=\d)/, "at ")) ? `move ${m[1]} to ${when}` : null; };
/** "Ping me Monday before practice to grab the kit": the day is the practice's, and "Before Practice to Grab the Kit" was what it was called. */
const DAY_BEFORE_IT = /^(remind\s+me)\s+(?:on\s+)?((?:(?:this|next)\s+)?(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day))\s+(before|after)\s+(?!(?:noon|midnight|\d|i|we|you|he|she|they|it|that|this|lunch|dinner|breakfast|work|school|bed|church)\b)((?:the\s+|my\s+|our\s+)?[a-z][\w'\u2019-]*(?:\s+(?!(?:to|about|that)\b)[\w'\u2019-]+){0,3})\s+(to|about|that)\s+(?=\S)/i;
const dayBeforeIt: Way = (t) => (DAY_BEFORE_IT.test(t) ? t.replace(DAY_BEFORE_IT, "$1 $3 $4 $2 $5 ") : null);
/** "Send the team a message that practice is cancelled": it is said to all of them. */
const TO_THEM_ALL = /^(?:send|shoot|drop)\s+((?:the|my|our)\s+(?:team|parents|guys|boys|girls|kids|coaches|staff|group|family|families|crew|players|squad)|everyone|everybody)\s+an?\s+(?:quick\s+|group\s+)?(?:message|text|note|msg)\s+(?:that|saying(?:\s+that)?|to\s+say(?:\s+that)?|to\s+let\s+them\s+know(?:\s+that)?)\s+(?=\S)/i;
const toThemAll: Way = (t) => (TO_THEM_ALL.test(t) ? t.replace(TO_THEM_ALL, "tell $1 ") : null);
/** "Text Marco see if he's still good": asked of him. "Call Marco and see if he's in" is a call for him to make. */
const SEE_IF = /^(?:text|message|msg|ping|hit\s+up)\s+([A-Z][\w'\u2019-]*(?:\s+[A-Z][\w'\u2019-]*)?|my\s+[a-z]+)\s+(?:(?:and|to)\s+)*(?:see|ask|find\s+out|check)\s+(?:(?:him|her|them)\s+)?(if|whether|when|what|where|how)\s+(?=\S)/;
const seeIf: Way = (t) => (SEE_IF.test(t) ? t.replace(SEE_IF, "ask $1 $2 ") : null);
/** "Practice is Tuesdays and Thursdays 5:30 to 7": the "is" is no part of its name, and it was called "Practice Is Tuesday's", on the Thursday. */
const EACH_DAY = "(?:(?:every|each)\\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)days?";
const ON_THE_DAYS = re(`^(?:(starting|beginning|as\\s+of)\\s+(\\S.{1,25}?)[,\\s]+)?(?!(?:what|when|which|who|where|how|if|it|that|this|he|she|they|i|we|you|there)\\b)((?:the\\s+|my\\s+|our\\s+)?[a-z][\\w'\\u2019-]*(?:\\s+[\\w'\\u2019-]+){0,4}?)\\s+(?:is|are|will\\s+be)\\s+(?:(?:now|always|going\\s+to\\s+be|gonna\\s+be)\\s+)*(?:on\\s+)?(${EACH_DAY}(?:\\s*(?:,|\\band\\b|&|/)\\s*(?:and\\s+)?${EACH_DAY})+\\b.*)$`);
const onTheDays: Way = (t) => { const m = ON_THE_DAYS.exec(t); return m && !/\?\s*$/.test(t) && /days\b|\b(?:every|each)\b/i.test(m[4]!) && /\b(?:\d{1,2}(?::\d{2})?|noon)\b/i.test(m[4]!) ? `${m[3]} ${m[4]}${m[1] ? ` starting ${m[2]}` : ""}` : null; };
/** "Games Saturday at 11 and Sunday at 2, both at Eastside": where each of them is, and "Both at Eastside" went on his calendar. */
const BOTH_AT = /^(\S.*?\bat\s+\d[\d:]*(?:\s*[ap]\.?m\b\.?)?)(\s*,?\s+and\s+)(\S.*?\bat\s+\d[\d:]*(?:\s*[ap]\.?m\b\.?)?)[\s,]+(?:(?:and\s+)?they['\u2019]?re\s+)?both\s+(?:of\s+(?:them|those)\s+)?(?:are\s+)?((?:at|in|on)\s+(?!\d)\S.*?)[.!]*$/i;
const bothAt: Way = (t) => { const m = BOTH_AT.exec(t); return m ? `${m[1]} ${m[4]}${m[2]}${m[3]} ${m[4]}` : null; };
/** "The Riverside check finally came in, 1500", "the deposit from Kim cleared, 200": money in, and who it is from. "The last check came in, 1500" says nobody. */
const SUM_IN = "(?:check|cheque|payment|deposit|retainer)", NOBODY = "(?:last|first|second|third|next|other|big|new|final|whole|rest|old|tax|pay|rent|security|stimulus|insurance|reality|rain|background|sound|same|bad|good|his|her|their|this|that|another|an?|no|any|my|our|the)";
const SUM_CAME = re(`^(?:the\\s+|my\\s+|our\\s+)?(?:(?!${NOBODY}\\s)(\\S+(?:\\s+(?!${SUM_IN}\\b)\\S+){0,2}?)(?:['\\u2019]s)?\\s+${SUM_IN}|${SUM_IN}\\s+from\\s+(\\S+(?:\\s+\\S+){0,2}?))\\s+(?:(?:finally|just|already|has|have)\\s+)*(?:(?:came|come|gone|went)\\s+(?:in|through)|cleared|hit|landed|posted|arrived|showed\\s+up)(?:\\s+(today|yesterday|this\\s+morning|(?:on\\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day))?[\\s,.:]+(?:for\\s+|it\\s+was\\s+|it['\\u2019]?s\\s+)?\\$?(\\d[\\d,]*(?:\\.\\d{1,2})?)(?:\\s*(?:dollars|bucks))?([\\s,]+(?:today|yesterday|this\\s+morning|(?:on\\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day))?[.!]*$`);
const sumCame: Way = (t) => { const m = SUM_CAME.exec(t), on = m?.[3] ?? m?.[5]; return m ? `got $${m[4]} from ${(m[1] ?? m[2])!.replace(/['\u2019]s$/i, "")}${on ? ` ${on.replace(/^[\s,]+/, "")}` : ""}` : null; };
/** "Oh shoot, I never got back to the insurance lady about the van": still to do. */
const NEVER_BACK = /^(?:(?:oh|ah|ugh|man|shoot|crap|dang|damn|shit|fuck|no|hey)[,!.\s]+)*i\s+(?:(?:still|totally|just|actually)\s+)*(?:never|have\s+not|haven['\u2019]?t|did\s+not|didn['\u2019]?t)\s+(?:ever\s+)?(?:got|gotten|get)\s+back\s+to\s+(?!(?:it|that|this|you|sleep|work|working|normal|bed|(?:the\s+)?(?:gym|office|house|hotel|car))\b)(\S.*?)(?:\s+yet)?[.!]*$/i;
const neverBack: Way = (t) => { const m = NEVER_BACK.exec(t); return m ? `i need to get back to ${m[1]}` : null; };
/** What somebody is like, or can't have: said to be kept, never a thing to do. */
const ABOUT_THEM = /\b(?:allergic|likes?|loves?|hates?|prefers?|(?:can['\u2019]?t|doesn['\u2019]?t|don['\u2019]?t)\s+(?:eat|have|like|drink|do))\b/i;

const WAYS: readonly Way[] = [remindAsked, doItThen, dayBeforeIt, toThemAll, seeIf, onTheDays, bothAt, sumCame, neverBack, awayFrom, nameIt, arranged, timeFor, toGroceries, keepsHours, ifFirst, whereThenDay, ringMe, placed, achieved, unfinished, notGone, signedUp, weekLast, backTo, rankAfter, sameTime, goesFirst, hourFirst, newNote, howIAm, wasntThere, soMany, gotDone, decidedIt, theySaidBy, notThenThen, onlyLong, inTotal, paidAt, sentMe, anythingThen, stuff, spentShort, gaveTime, heldAt, endsNow, goesLonger, comesFor, alarmLine, reminderLine, lastAsked, onlyOn, itWasDone, holdTo, toSay, flips, notBut, theyCalled, toldFirst, shoved, itIs, runsMe, knowThat, listed, sentFor, manners, pinged, leaving, last, newTime, sayTo, onto, getOn, topDone, bought, goesTo, gottaBe, thingThen, allOff, doneThen, keepIt, wantDo, moveIt, thingAsk, bareTop, moveBare, kindOfDay, saidBy, noteIt, money, howMany, reminded, bareRemind, namedReminder, breath, inner, dayThen, putDown, phone, phoned, outThere];
/** His line in the order the readers know. The same line when it already is. */
export function otherWay(line: string): string {
  let t = line.trim();
  if (!t || t.length > 400 || /\n/.test(t)) return line;
  for (let i = 0; i < 5; i++) { const was = t; for (const way of WAYS) { const to = way(t)?.replace(/\s{2,}/g, " ").trim(); if (to && to !== t) { t = to; break; } } if (t === was) break; }
  return t === line.trim() ? line : t;
}
