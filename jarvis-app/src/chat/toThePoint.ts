// WHAT HE SAYS ON THE WAY TO IT (27 December 2026). A second set of 153 fresh wordings was put to the chat, and the long ones, said the way people talk
// into a phone, went wrong the most: "yeah so I'm gonna be meeting up with Marco and that's tomorrow at 5 PM so go ahead and put that in there" was an
// event with that whole sentence for a name. What carries the meaning is "meeting up with Marco tomorrow at 5 PM", and the rest is talk around it.
//
// It takes off what is said to the app and not about the thing ("go ahead and", "you know what", "so put that in there"), joins what he adds in a second
// clause to the thing it is about ("and that's tomorrow at 5"), and lets go of how he is in front of a question. It adds no word he did not say except the
// little ones that join, and what he said stays in the conversation as he said it. Pure.
import { justTold, wantsDone } from "./alsoHeard";
import { TOLD, WRONG } from "./records/sameAsk";

const re = (...p: string[]) => new RegExp(p.join(""), "i");
const WD = "(?:sun|mon|tues|wednes|thurs|fri|satur)day";
const DAY = `(?:(?:this|next|last)\\s+)?(?:today|tonight|tomorrow|week|weekend|month|${WD})(?:\\s+(?:morning|afternoon|evening|night))?`;
const CLOCK = "\\d{1,2}(?::\\d{2})?(?=\\s*(?:[ap]\\.?m\\b|o['\\u2019]?clock|to\\b|-|\\u2013|until\\b|till\\b|$|[,.;]|and\\b|tomorrow|today|tonight|on\\b))";
const MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)\\b";
/** Where a time or a day begins. */
const WHEN = `(?:(?:from|at|on|for|in|starting(?:\\s+at)?|around|about|like)\\s+)?(?:${CLOCK}|noon|midnight|${DAY}|${MONTH})`;

/** Said before he gets to it. A bare "no", "wait" and "actually" are a change of mind and stay; "yeah" and "ok" alone are an answer. */
const LEAD = re(`^(?:(?:hey|yo|hi|hello|so|oh|um+|uh+|hmm+|anyway|anyways|honestly|basically|alright|all\\s+right|okay|ok|dude|bro|haigen|jarvis)[,\\s]+(?=\\S)|(?:yeah|yep|yup|well)(?:,\\s*|\\s+(?=(?:so|i(?:['\\u2019](?:m|ve|ll|d))?(?:\\s+\\S+){3}|we|we['\\u2019]re|my|the|this|that|it['\\u2019]s|can|could|go\\s+ahead|you\\s+can|what|how|who|when|where|am|do|did)\\b))|like,\\s*|(?:right|man|look|listen|cool|great|perfect|now)(?:,\\s*|\\s+(?=(?:so|i|i['\\u2019](?:m|ve|ll|d)|we|we['\\u2019]re|it['\\u2019]s|can\\s+you|could\\s+you|go\\s+ahead|you\\s+can|am\\s+i|do\\s+i|did\\s+i)\\b))|(?:oh\\s+yeah|real\\s+quick|quick\\s+question|quick\\s+one|you\\s+know\\s+what|one\\s+(?:more\\s+)?(?:thing|sec|second)|let['\\u2019]?s\\s+see|let\\s+me\\s+see)[,:\\s]+(?=\\S)|(?:whoa|woah|hang\\s+on|hold\\s+on|hold\\s+up)[,\\s]+(?!(?:to|onto|a|for|until|till)\\b)(?=\\S)|(?:shoot|crap|damn|dang|shit|ugh|man)[,\\s]+(?=(?:i|we|it['\\u2019]s|that['\\u2019]s|i['\\u2019](?:m|ve|ll|d)|we['\\u2019](?:re|ve|ll))\\s))`);
/** Said in the middle, and meaning nothing by itself. */
const MIDDLE: readonly (readonly [RegExp, string])[] = [
  // "I mean" is where he puts himself right ("Marco, I mean Kim") and never filler. "I guess" at the front is how he says he does not know.
  [/(?<=\S)\s*,?\s*\b(?:you\s+know\s+what|if\s+you\s+(?:could|can|don['\u2019]?t\s+mind|would)|when\s+you\s+(?:can|get\s+a\s+(?:chance|minute|sec(?:ond)?))|real\s+quick|or\s+whatever|or\s+something(?:\s+like\s+that)?|i\s+guess|for\s+real|at\s+the\s+end\s+of\s+the\s+day)\b,?(?!\s*(?:is|are|was)\b)/gi, " "],
  [/\b(?:go\s+(?:ahead|in\s+there|in|on)\s+and|(?:go\s+ahead|go\s+in\s+there),?)\s+(?=[a-z])/gi, ""],
  // "Like" between two halves of a sentence. "Looks like", "something like", "I'd like" say something.
  [/(?<!\b(?:looks?|looking|looked|feels?|feeling|felt|sounds?|sounded|seems?|seemed|something|anything|nothing|stuff|things?|places?|people|would|is|was|be|been|act(?:s|ing)?|taste[sd]?|smell(?:s|ed)?|not|don['\u2019]t|didn['\u2019]t|do|does|did|really|also|i|we|you|they|he|she|kids|to|more|just|much|some|one|ones|it['\u2019]?s|that['\u2019]?s|['\u2019]d))\s*,?\s+like,?\s+(?=(?:in|on|at|around|about|total|all|maybe|what|how|who|which|everything|\d|by|the\s+whole|right\s+now)\b)/gi, " "],
  // "Hit me up at nine so I don't forget": why, said on the end.
  [/(?<=\S)[\s,]+so\s+(?:that\s+)?i\s+(?:don['\u2019]?t|do\s+not|won['\u2019]?t)\s+(?:forget|miss\s+it|space\s+(?:it|on\s+it)|lose\s+(?:it|track)|blow\s+it\s+off)(?:\s+(?:it|this|that|about\s+(?:it|this|that)))?(?=\s*[.!]*$)/gi, ""],
  // "At 5, we said 5 PM": the same hour twice, and the second is the whole of it.
  [/\b(\d{1,2})((?::\d{2})?)(?:\s*[ap]\.?m\.?)?[,\s]+(?:(?:yeah|yes)[,\s]+)?(?:i|we|he|she|they)\s+said\s+(?=\1\b)/gi, ""],
  // "All my tasks, every last one": said twice. "Friday, it's Friday" is what he lands on after a change of mind.
  [/(?<=\b(?:all|everything)\b.*?)[,\s]+(?:like\s+)?every\s+(?:last|single|damn)\s+(?:one|1|thing|bit)(?:\s+of\s+(?:them|it|those|that))?(?=\s*[.!?]*$)/gi, ""],
  [/\b(today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)[,\s]+(?:it['\u2019]?s|that['\u2019]?s|yeah|yes)\s+\1\b/gi, "$1"],
  [/\s*,?\s+(?:like\s+)?(?:all\s+(?:together|told|of\s+it)|altogether|in\s+total|total|overall|or\s+what)(?=\s*[.!?]*$)/gi, ""],
];
/** "So go ahead and put that in there", "so let's do that", "that's an idea": about what he has just said, and none of it. */
const THERE = re(`(?<=\\S)[\\s,.;]+(?:(?:so|and|then|just|please|also|yeah|yep|okay|ok)\\s+)*(?:(?:(?:can|could|would|will)\\s+you|you\\s+can|i\\s+need\\s+you\\s+to|if\\s+you\\s+can)\\s+)?(?:(?:just|please)\\s+)*(?:put|add|throw|stick|get|pop|drop|toss)\\s+(?:that|it|this|them|those|these|both(?:\\s+of\\s+(?:them|those|these))?|all\\s+of\\s+(?:that|it|them|those)|(?:those|these|the)\\s+two|that\\s+one)\\s+(?:in|on|down)(?:\\s+(?:there|here))?(?:\\s+(?:for\\s+me|please|too|now|before\\s+i\\s+forget(?:\\s+(?:it|them|again))?))*[.!?]*$`);
/** "... so put both of those on there for me it's gonna be a long one": what is said on after the order that closes the line. With no day, no number and nothing
 *  asked for in it, it is only talk, and it was the one thing that kept two events he had said in full from being saved (27 December 2026). */
const SAID_ON = re(`^(\\S.{8,}?[\\s,.;]+(?:(?:so|and|then|just|please|also|yeah|yep|okay|ok)\\s+)*(?:(?:(?:can|could|would|will)\\s+you|you\\s+can|i\\s+need\\s+you\\s+to)\\s+)?(?:(?:just|please)\\s+)*(?:(?:put|add|throw|stick|get|pop|drop|toss)\\s+(?:that|it|this|them|those|these|both(?:\\s+of\\s+(?:them|those|these))?|all\\s+of\\s+(?:that|it|them|those)|(?:those|these|the)\\s+two|that\\s+one)\\s+(?:in|on|down|to|into|onto)(?:\\s+(?:there|here|(?:my|the)\\s+(?:calendar|schedule|list|spending|budget|tasks)))?|(?:log|save)\\s+(?:that|it|this|them|those|both))(?:\\s+(?:for\\s+me|please|too|now))*)[\\s,.;]+(?!(?:for|on|at|by|to|in|with|from|under|as|and|or|before|after|until|when|next|this|every)\\b)(\\S.{5,140})$`);
/** Somebody and what they do, or a word he only says out loud. "Bring the bats" is a thing to do. */
const TALKS = /^(?:(?:man|god|gosh|dude|bro|ugh|honestly|lol|haha|sorry|thanks|thank\s+you)\b|(?:it|that|this|there|i|we|he|she|they|you|everybody|everyone|nobody|somebody)(?:['\u2019](?:s|m|re|ll|ve|d))?\s+\S)/i;
/** "They switched it on me, practice is gonna be at five now": what somebody did, and then what is true now. */
const SWITCHED = re(`^(?:they|he|she|coach|somebody|someone|the\\s+\\w+)\\s+(?:(?:just|went\\s+and)\\s+)?(?:switched|changed|moved|flipped|bumped)\\s+(?:it|things|everything|that|stuff)(?:\\s+(?:on\\s+(?:me|us)|up|again|around))*[\\s,.;]+(?:(?:so|and|now)\\s+)*(?=\\S.*\\b(?:(?:is|are|['\\u2019]s|gonna\\s+be|going\\s+to\\s+be|starts)\\s+(?:now\\s+)?(?:at|on)\\s+\\S|at\\s+\\S.*\\bnow\\b))`);
/** "I got a dad asking about Thursday afternoon, do I have room or am I tied up": the day is in what he tells, and what he asks is whether it is open. */
const ASKS_FOR = re(`^.{0,60}?\\b(?:asking|asked|asks|wants?|wanting|begging|texted|called|messaged|emailed)\\b.{0,30}?\\b(?:about|for|on)\\s+(${DAY})\\b[\\s,.;]+(?:(?:so|and|but)\\s+)?(?:do\\s+i\\s+have\\s+(?:any\\s+)?(?:room|space|time|anything|an?\\s+(?:slot|opening|spot))|am\\s+i\\s+(?:free|open|clear|available|good|busy|booked|tied\\s+up)|have\\s+i\\s+got\\s+(?:room|time|anything))\\b(?:(?!\\b(?:remind|text|tell|add|put|and)\\b)[^\\d?]){0,50}\\??$`);
/** "I know there's people that still owe me stuff, I just can't remember who". */
const FORGOT_WHO = /^(?:i\s+(?:know|think|feel\s+like)\s+)?(?:there['\u2019]?s|there\s+(?:is|are)|i(?:['\u2019]ve)?\s+(?:have|got))\s+(?:some\s+|a\s+few\s+|a\s+couple\s+(?:of\s+)?|like\s+)?(?:people|folks|guys|parents|somebody|someone)\s+(?:(?:that|who)\s+)?(?:still\s+)?owes?\s+me\b(?!.*\d).*\b(?:can['\u2019]?t|cannot|don['\u2019]?t)\s+(?:even\s+)?(?:remember|think\s+of|recall|know|keep\s+track\s+of)\s+(?:who|what)\b.{0,20}$/i;
const LETS = re(`(?<=\\S)[\\s,.;]+(?:(?:so|and|then|yeah)\\s+)*(?:let['\\u2019]?s|we['\\u2019]?ll|i['\\u2019]?ll|please|just)\\s+(?:do|go\\s+with|make\\s+it|use|say)\\s+(?:that|it|this)(?:\\s+(?:instead|then|one))?[.!]*$`);
/** "I'm gonna forget it", "I don't need that anymore", "I haven't had a chance to open it": why he says it, before or after. */
const WHY_AFTER = re(`(?<=\\S)(?<!\\b(?:did|do|does|can|could|will|would|should|might|must|if|when|why|how|what|who|where|that|things?|anything|everything|something|stuff|one|ones|if|before|after|until|unless|whatever|because|cause|and|or|but))[\\s,.;]+(?:(?:and|so|but|(?:be)?cause|since|as)\\s+)?(?:(?:i\\s+(?:know|think|bet|feel\\s+like)\\s+)?i(?:['\\u2019]m|\\s+am|['\\u2019]ll|\\s+will)?\\s+(?:(?:gonna|going\\s+to|probably|always|definitely|totally|just|already)\\s+)*(?:forget(?:\\s+(?:it|that|about\\s+it|otherwise|if\\s+(?:i|you)\\s+don['\\u2019]?t))?|(?:did|do)\\s+(?:it|that|those|them)|knocked\\s+(?:those|them|it|that|both)(?:\\s+(?:both|two))?\\s+out|finished\\s+(?:those|them|it|that|both)|took\\s+care\\s+of\\s+(?:those|them|it|that|both))|i\\s+(?:don['\\u2019]?t|do\\s+not|won['\\u2019]?t)\\s+need\\s+(?:it|that|them|this|those|that\\s+one)(?:\\s+(?:anymore|any\\s+more|now))?)(?=\\s*[.!?]*$|\\s+so\\s+(?:when|just|please|can|could|remind|don['\\u2019]?t)\\b|\\s*,\\s*(?:can|could|please|just|so|remind)\\b)`);
/** "Tell me what it says, I haven't had a chance to open it": why he asks. After an order it says something ("call Kim, I can't find the form") and stays. */
const WHY_ASKED = re(`(?<=\\S)[\\s,.;]+(?:(?:and|so|but|(?:be)?cause|since|as)\\s+)?i\\s+(?:haven['\\u2019]?t|didn['\\u2019]?t|can['\\u2019]?t|couldn['\\u2019]?t)\\s+(?:had|have|get|got|open|read|look|see|find)\\b[^,.;?]{0,40}(?=\\s*[.!?]*$)`);
/** "Am I open Thursday, cause one of the parents is asking for a lesson": why he asks. It goes only from a question, and only when nothing is asked for in it. */
const WHY_CAUSE = /(?<=\S)[\s,.;]+(?:be)?(?:cause|cuz|coz)\s+(?!of\b)(\S.*)$/i;
/** "Do I have uh do I have anything", "I gotta I gotta call": begun twice. */
const TWICE = /\b([A-Za-z][A-Za-z'\u2019]*(?:\s+[A-Za-z][A-Za-z'\u2019]*){1,3})[,\s]+(?:(?:uh+|um+|like)[,\s]+)?\1\b/gi;
/** "And that's tomorrow at 5", "and that one's 12:30 to 1:30", "it's gonna be Friday": when, said of the thing in a clause of its own. */
const THATS = re(`\\s*,?\\s*(?:and\\s+)?(?:that\\s+one|this\\s+one|that|it|this|which)(?:['\\u2019]s|\\s+is|\\s+will\\s+be|['\\u2019]ll\\s+be|\\s+starts|\\s+goes|\\s+runs)\\s+(?:(?:going(?:\\s+to\\s+be)?|gonna(?:\\s+be)?|happening|scheduled|set|be|also)\\s+)*(?=${WHEN})`);
const SAID_TO = /\b(?:tell|told|text|texted|email|say|says|said|ask|asked|let|know|think|thinks|thought|heard|hope|sure|guess|bet|remind|confirm|swear|show|see|saw|check|if|whether|because|cause|when|what|where|why)(?:\s+[\w'\u2019-]+){0,3}$/i;
/** "And I'm gonna do that on Friday": when he means to, said after what. */
const DO_ON = re(`\\s*,?\\s*(?:and|so|but)\\s+(?:(?:i|we)(?:['\\u2019](?:m|re|ll)|\\s+(?:am|are|will|gotta|need\\s+to|have\\s+to|want\\s+to|should))?\\s+)(?:(?:gonna|going\\s+to|probably|just)\\s+)*(?:do|get|handle|take\\s+care\\s+of|knock\\s+out|finish)\\s+(?:that|it|this)\\s+(?:(?:done|out)\\s+)?(?=${WHEN})`);
/** "And then right after that I'm doing a lesson with Ryan": the next thing on the same day. */
const AFTER_THAT = re(`\\s*,?\\s*\\b(?:and\\s+|then\\s+)*(?:right\\s+|directly\\s+|straight\\s+)?after\\s+(?:that|this|it)\\s*,?\\s*(?:(?:i(?:['\\u2019]m|\\s+am|['\\u2019]ve\\s+got|\\s+have|\\s+got|\\s+do)?|we(?:['\\u2019]re|\\s+are|\\s+have)?|there['\\u2019]?s|it['\\u2019]?s)\\s+)?(?:(?:doing|having|running|got|going\\s+to|gonna|do|have)\\s+)*(?=(?:an?|the|my|another)\\s+\\S)`);
/** "I got the elite squad workout", "I'm gonna be meeting up with Marco": what he has on, and not that he has it. Only where a day or a clock says it is one. */
const IM_ON = re(`^((?:(?:on\\s+)?${DAY}|(?:at\\s+)?${CLOCK}(?:\\s*[ap]\\.?m\\b)?)[,\\s]+)?(?:i(?:['\\u2019]m|\\s+am)|we(?:['\\u2019]re|\\s+are))\\s+(?:(?:gonna|going\\s+to)\\s+(?:be\\s+)?)?(meeting(?:\\s+up)?(?:\\s+with)?|seeing|having|doing|grabbing)\\s+(?!(?:it|that|this|them|better|good|well|okay|ok|fine|bad|ready|tired|sick|a\\s+lot|nothing|anything)\\b)(\\S.*)$`);

/** "Gonna be at the field forever tomorrow we got elite squad 10:30 till 12:30": how the day is, and then what is on it. */
const HOW_IT_IS = re(`^(?:(?:i|we|it)(?:['\\u2019](?:m|re|s|ll))?\\s+)?(?:gonna|going\\s+to|will|about\\s+to)\\s+be\\s+((?:(?!\\d).){3,60}?)\\s+(${DAY})[,\\s]+(?:(?:cause|because|so|and|but)\\s+)?(?:we|i)(?:['\\u2019]ve)?\\s+(?:got|have)\\s+(?=\\S.*\\d)`);
/** "Am I open Thursday after lunch", "anything between lunch and dinner": a part of the day. It looked for something called Lunch. */
const MEALS: readonly (readonly [RegExp, string])[] = [[/\b(?:between|from)\s+lunch\s+(?:and|to|till|until)\s+(?:dinner|supper)\b/gi, "in the afternoon"], [/\b(?:right\s+)?after\s+lunch\b/gi, "in the afternoon"], [/\b(?:right\s+)?before\s+lunch\b/gi, "in the morning"], [/\b(?:right\s+)?after\s+(?:dinner|supper)\b/gi, "in the evening"], [/\s+(?:right\s+)?after\s+(?:practice|work|school|the\s+gym|church|class)\b/gi, ""]];
/** "Talked to Coach yesterday and he said practice moves indoors": Coach said it. */
const THEY_TOLD = /^(?:(?:i|we)\s+)?(?:just\s+)?(?:talked|spoke)\s+(?:to|with)\s+((?:(?:the|my|our)\s+)?[\w'\u2019-]+(?:\s+(?!(?:yesterday|earlier|today|after|last|this|just|and)\b)[\w'\u2019-]+)?)(?:\s+(?:yesterday|earlier|today|after|last\s+night|this\s+morning|just\s+now))*,?\s+and\s+(?:he|she|they|\1)\s+(?:said|says|told\s+(?:me|us)|was\s+saying|mentioned)\s+(?:(?:that|like)\s+)*(?=\S+\s+\S)/i;
/** "The way you just changed it that's not what I wanted", "it's probably my fault but that's way off": what it comes to is that it is wrong, and that is how it is
 *  read. Only where the front of it is about what was just done or said, with no day, clock or number in it. */
const ITS_WRONG = /^(?!.*\d)(?=.*\b(?:you|it|that|this|i\s+said)\b)(\S.{3,110}?)[\s,.;]+(?:(?:but|and|so|cause|because)\s+)?((?:that|this|it)(?:['\u2019]s|\s+is|\s+was)\s+(?:(?:all|way|totally|completely|just|still)\s+)*(?:not\s+(?:right|correct|it|what\s+i\s+(?:wanted|said|meant|asked(?:\s+for)?))|wrong|off))[.!]*$/i;

const ASK = "(?:what(?:['\\u2019]s|\\s+(?:is|was|were|are|do|does|did|am|have|time|day|all|should|would|else|bills?))|when(?:['\\u2019]s|\\s+(?:is|was|do|does|did|am))|where(?:['\\u2019]s|\\s+(?:is|do|did))|who(?:['\\u2019]s|\\s+(?:is|all|do|did|am|has|have|still|else))|how(?:['\\u2019]s|\\s+(?:is|much|many|long|soon|do|did|am|early|late))|which\\s+\\S+|am\\s+i|do\\s+i|did\\s+(?:i|we|they|he|she|any\\w*)|is\\s+(?:there|it|that)|are\\s+(?:there|we|they)|have\\s+i|should\\s+i)";
const TELL = "(?:(?:(?:can|could|would|will)\\s+you\\s+)?(?:(?:please|just)\\s+)*(?:tell\\s+me|remind\\s+me|let\\s+me\\s+know)\\s+)";
/** How he is, and then what he asks. The word in front of the question must not be one that takes it ("I forgot what time practice is"). */
const THEN_ASKS = re(`^(\\S.{5,}?)(?<!\\b(?:know|knew|knows|forgot|forget|told|tell|ask|asked|asking|out|see|saw|said|say|remember|wonder|wondering|decide|decided|about|of|for|to|on|with|from|that|if|matter|matters|care|idea|clue|sure|understand|explain|show|check|find|learn|is|was|are|exactly|just|than|like|and|or|but|so|by|at|in|not|guess|figure|me|you|him|her|us|them|the|a|an|my|remind|because|cause|no|then|when|what|why|how|who|where|which|whose))(?:\\s*[,.;!]\\s*(?:(?:so|and|but|like|then)\\s+)?|\\s+(?:so|and|but|like)\\s+|\\s+)(?=${TELL}?${ASK}\\b)`);
/** What the question is about can be in front of it: "I know I made a decision on the logo but I can't remember, what did I go with". */
const ON_IT = /\b(?:decision|choice|call|asking|asked|talking|talked)\s+(?:on|about|with|for)\b/i;
/** "I've lost track this week, can you tell me ...": how he is, whatever stretch of time is in it. */
const LOST = /^(?:i|we)(?:['\u2019]ve|\s+have|['\u2019]m|\s+am)?\s+(?:(?:totally|completely|kind\s+of|kinda|just|really|so|honestly)\s+)*(?:lost\s+(?:track|count)|lost\b|can(?:['\u2019]?t|not)\s+(?:keep\s+track|keep\s+up|remember|figure)|no\s+(?:idea|clue)|(?:have|got)\s+no\s+(?:idea|clue)|confused)\b/i;
/** "I just want to start fresh, so delete every task": why he asks for it, and it is no wish to put on a list. */
const WHY_FIRST = re(`^(?:(?:(?:i|we)(?:['\\u2019]d|\\s+would)?\\s+)?(?:(?:just|really|only)\\s+)*(?:want|wanna|need|like|trying|going|gonna)\\s+(?:to\\s+)?(?:start(?:ing)?\\s+(?:all\\s+)?(?:fresh|over|clean|again|from\\s+scratch)|(?:have\\s+|get\\s+)?an?\\s+(?:clean|fresh)\\s+(?:slate|start)|clean\\s+(?:this|it|things)\\s+up)|(?:something|something\\s+else)\\s+came\\s+up|(?:change\\s+of\\s+plans?|(?:my\\s+|the\\s+)?plans?\\s+changed))(?:\\s*[,.;]\\s*(?:so\\s+|and\\s+)?|\\s+(?:so|and)\\s+)(?=(?:(?:can|could)\\s+you\\s+)?(?:delete|clear|wipe|remove|erase|empty|cancel|get\\s+rid|move|push|take)\\b)`);
/** The other half of a question already asked: "am I open Thursday or do I have something going on". */
const OR_ELSE = re(`\\s*,?\\s+or\\s+(?:(?:do|have)\\s+i\\s+(?:have|got|already)\\b|am\\s+i\\s+(?:busy|booked|free|open|good|not)\\b|is\\s+(?:there|that|it)\\s+(?:something|anything|more|it|not)\\b|not\\b|no\\b|what\\b|nah\\b)[^,.;?]{0,60}(?=\\s*[.!?]*$)`);
/** "Who still has to get back to me, like who all am I waiting on": "like" says the same thing over, and the second time is usually the plainer one. It is
 *  the first that is kept when the second leans on it ("like how much is in there") or leaves out the day it was about. */
const SAID_AGAIN = re(`^(\\S.{6,}?)\\s*,?\\s+like\\s*,?\\s+(${ASK}\\b.{4,})$`), ALL_THAT = /\s*,?\s+like\s*,?\s+(?:everything|all\s+(?:the|my|of)|the\s+whole|anything|whatever)\b[^,.;?]{0,60}(?=\s*[.!?]*$)/i;
const A_DAY = re(`\\b(?:${DAY}|${MONTH})`), LEANS = /\b(?:it|that|there|them|they|those|this|one)\b|\bit['\u2019]s\b/i;
const YES_NO = /^(?:am|do|did|is|are|have|has|will|can|was|were)\s/i;
/** "What was it that I had going on": what did I have. */
const WAS_IT = /\bwhat\s+(?:was|is)\s+(?:it\s+)?(?:that\s+)?i\s+(?:had|have|got)\b/i;

/** His line with the talk around it taken off. A line with none comes back as it was. */
export function toThePoint(line: string, today: string): string {
  const own = line.trim();
  // "I told you this already" and "that's not right" are about what was just said, and are read as they stand.
  if (!own || own.length > 600 || /\n/.test(own) || TOLD.test(own) || WRONG.test(own)) return line;
  let t = own;
  const wrong = ITS_WRONG.exec(own)?.[2]?.replace(/^(\S+)\s+(?:is|was)\b/i, "$1's").replace(/\b(?:all|way|totally|completely|just|still)\s+/gi, "").replace(/\boff$/i, "wrong");
  if (wrong && WRONG.test(wrong) && !wantsDone(own)) return wrong;
  const words = (s: string) => s.trim().split(/\s+/).length;
  // "Same old same old" is all there is of it, and stays.
  t = t.replace(TWICE, (all: string, once: string) => (all.trim().length > t.trim().length - 3 ? all : once));
  for (let i = 0; i < 5 && words(t) > 2 && LEAD.test(t); i++) { const next = t.replace(LEAD, ""); if (words(next) < 2) break; t = next; }
  const twice = SAID_AGAIN.exec(t);
  if (twice) t = LEANS.test(twice[2]!) || (A_DAY.test(twice[1]!) && !A_DAY.test(twice[2]!)) ? twice[1]! : twice[2]!;
  if (words(t.replace(ALL_THAT, "")) > 3) t = t.replace(ALL_THAT, "");
  for (const [is, to] of MIDDLE) { const next = t.replace(is, to); if (words(next) > 1) t = next; }
  t = t.replace(/\s{2,}/g, " ").replace(/\s+([,.;!?])/g, "$1").trim();
  const off = (is: RegExp) => { const next = t.replace(is, "").trim(); if (words(next) > 1) t = next; };
  const said = SAID_ON.exec(t);
  if (said && TALKS.test(said[2]!) && !/\d|\b(?:needs?|have\s+to|has\s+to|got\s+to|gotta|should|must|supposed|wants?|brings?)\b/i.test(said[2]!) && !A_DAY.test(said[2]!) && !wantsDone(said[2]!)) t = said[1]!.trim();
  off(THERE); off(LETS); off(WHY_AFTER); off(WHY_FIRST);
  if (new RegExp(`^(?:${TELL}|(?:can|could|would|will)\\s+you\\s+(?:tell|show|read|find)|${ASK}\\b)`, "i").test(t) || YES_NO.test(t)) { off(WHY_ASKED); const why = WHY_CAUSE.exec(t)?.[1]; if (why && !wantsDone(why)) off(WHY_CAUSE); }
  const ask = THEN_ASKS.exec(t);
  // "I have practice at 5 tomorrow, what time is dinner" tells him something first, and both halves are read. "I'm about to go to bed so what's first" does not.
  // "Did they?" on the end of what he said asks about what he said, and "my next thing, how long before it starts" has the thing in front (otherWay.ts).
  const after = ask ? t.slice(ask[0].length) : "", thing = LEANS.test(after) && /^(?:my|the|that|this|our)\b/i.test(ask?.[1] ?? "") && words(ask![1]!) < 7;
  if (ask && words(after) > 2 && !thing && !ON_IT.test(ask[1]!) && /^(?:i|we|it|my|this|man|there)\b/i.test(ask[1]!) && !/\b(?:need|have|has|got|gotta|should|must)\s+to\b|\bgotta\b|\bremind\b/i.test(ask[1]!) && (justTold(ask[1]!, today) || LOST.test(ask[1]!))) t = t.slice(ask[0].length).trim();
  if (YES_NO.test(t) || new RegExp(`^${ASK}\\b`, "i").test(t)) t = t.replace(OR_ELSE, (other, at: number) => { const day = A_DAY.exec(other)?.[0]; return day && !A_DAY.test(t.slice(0, at)) ? ` ${day}` : ""; }).replace(WAS_IT, "what did i have").trim();
  if ((YES_NO.test(t) || new RegExp(`^${ASK}\\b`, "i").test(t)) && A_DAY.test(t)) { for (const [is, to] of MEALS) t = t.replace(is, to); t = t.replace(/\b(?:like\s+)?(in\s+the\s+(?:morning|afternoon|evening))(?:[,\s]+(?:like\s+)?\1)*/gi, "$1"); }
  t = t.replace(SWITCHED, "").replace(ASKS_FOR, "am i free $1");
  if (FORGOT_WHO.test(t)) t = "who owes me";
  t = t.replace(THEY_TOLD, "$1 said ");
  t = t.replace(HOW_IT_IS, (_all, _how: string, day: string) => `${day} we have `).replace(AFTER_THAT, " and then ").replace(DO_ON, " ");
  // "Tell Kim that's tomorrow at 5" is what to tell Kim.
  for (let i = 0; i < 4; i++) { const m = THATS.exec(t); if (!m || m.index === 0 || (!/\band\b|,/i.test(m[0]) && SAID_TO.test(t.slice(0, m.index)))) break; t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`; }
  const on = IM_ON.exec(t);
  if (on && re(WHEN).test(`${on[1] ?? ""}${on[3]}`)) t = `${on[1] ?? ""}${/^(?:meeting|seeing)/i.test(on[2]!) ? "meeting with " : ""}${on[3]!}`;
  t = t.replace(/\s{2,}/g, " ").trim();
  return t && t !== own ? t : line;
}
