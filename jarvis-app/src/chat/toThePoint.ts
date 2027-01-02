// WHAT HE SAYS ON THE WAY TO IT (27 December 2026). A second set of 153 fresh wordings was put to the chat, and the long ones, said the way people talk
// into a phone, went wrong the most: "yeah so I'm gonna be meeting up with Marco and that's tomorrow at 5 PM so go ahead and put that in there" was an
// event with that whole sentence for a name. What carries the meaning is "meeting up with Marco tomorrow at 5 PM", and the rest is talk around it.
//
// It takes off what is said to the app and not about the thing ("go ahead and", "you know what", "so put that in there"), joins what he adds in a second
// clause to the thing it is about ("and that's tomorrow at 5"), and lets go of how he is in front of a question. It adds no word he did not say except the
// little ones that join, and what he said stays in the conversation as he said it. Pure.
import { justTold, wantsDone } from "./alsoHeard";
import { readChatter } from "./chatter";
import { GOES_ON } from "./finalMeaning";
import { hisOwnWords } from "./phoneMarks";
import { toldAlready, WRONG } from "./records/sameAsk";
import { roughHours } from "./roughTime";

const re = (...p: string[]) => new RegExp(p.join(""), "i");
const WD = "(?:sun|mon|tues|wednes|thurs|fri|satur)day";
const DAY = `(?:(?:this|next|last)\\s+)?(?:today|tonight|tomorrow|week|weekend|month|${WD})(?:\\s+(?:morning|afternoon|evening|night))?`;
const CLOCK = "\\d{1,2}(?::\\d{2})?(?=\\s*(?:[ap]\\.?m\\b|o['\\u2019]?clock|to\\b|-|\\u2013|until\\b|till\\b|$|[,.;]|and\\b|tomorrow|today|tonight|on\\b))";
const MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)\\b";
/** Where a time or a day begins. */
const WHEN = `(?:(?:from|at|on|for|in|starting(?:\\s+at)?|around|about|like)\\s+)?(?:${CLOCK}|noon|midnight|${DAY}|${MONTH})`;

/** "What I do know is Ron needs the certificate": how sure he is, on the way to it. */
const WHAT_I_KNOW = /^(?:(?:but|and|so|ok|okay)[,\s]+)*(?:what|all|one\s+thing|the\s+(?:one\s+|only\s+)?thing)\s+(?:that\s+)?i\s+(?:do\s+|really\s+|actually\s+)?(?:know|(?:can|will)\s+(?:say|tell\s+you))\s+(?:for\s+(?:sure|a\s+fact)\s+)?is\s*,?\s+(?:that\s+)?(?=\S+\s+\S+\s+\S)/i;
/** Said before he gets to it. A bare "no", "wait" and "actually" are a change of mind and stay; "yeah" and "ok" alone are an answer. */
const LEAD = re(`^(?:(?:hey|yo|hi|hello|so|oh|um+|uh+|hmm+|anyway|anyways|honestly|basically|alright|all\\s+right|okay|ok|dude|bro|haigen|jarvis)[,\\s]+(?=\\S)|(?:yeah|yep|yup|well)(?:,\\s*|\\s+(?=(?:so|i(?:['\\u2019](?:m|ve|ll|d))?(?:\\s+\\S+){3}|we|we['\\u2019]re|my|the|this|that|it['\\u2019]s|can|could|go\\s+ahead|you\\s+can|what|how|who|when|where|am|do|did)\\b))|like,\\s*|(?:right|man|look|listen|cool|great|perfect|now)(?:,\\s*|\\s+(?=(?:so|i|i['\\u2019](?:m|ve|ll|d)|we|we['\\u2019]re|it['\\u2019]s|can\\s+you|could\\s+you|go\\s+ahead|you\\s+can|am\\s+i|do\\s+i|did\\s+i)\\b))|(?:oh\\s+yeah|real\\s+quick|quick\\s+question|quick\\s+one|you\\s+know\\s+what|one\\s+(?:more\\s+)?(?:thing|sec|second)|let['\\u2019]?s\\s+see|let\\s+me\\s+see)[,:\\s]+(?=\\S)|(?:whoa|woah|hang\\s+on|hold\\s+on|hold\\s+up)[,\\s]+(?!(?:to|onto|a|for|until|till)\\b)(?=\\S)|(?:shoot|crap|damn|dang|shit|ugh|man)[,\\s]+(?=(?:i|we|it['\\u2019]s|that['\\u2019]s|i['\\u2019](?:m|ve|ll|d)|we['\\u2019](?:re|ve|ll))\\s))`);
/** "I don't know, maybe dinner with Sam Friday", "next, call the vet": on his way to it. */
const ON_THE_WAY = re("^(?:(?:i\\s+(?:don['\\u2019]?t|do\\s+not)\\s+know|idk|dunno|not\\s+sure)[,\\s]+(?=(?:maybe|probably|possibly|how\\s+about|what\\s+about|let['\\u2019]?s|i\\s+think)\\b)|next(?:\\s+up|\\s+thing)?[,:\\s]+(?=(?:call|text|email|buy|get|pay|send|book|order|add|clean|fix|finish|write|check|pick\\s+up|drop\\s+off|return|schedule)\\s+(?:the|my|a|an|some|our|[A-Z])))");
/** "Correct that, it's Friday": that it is wrong, and then what is right. Only what is right says anything. */
const PUT_IT_RIGHT = re("^(?:(?:oh|ok|okay|no|so|wait|hey|please|(?:can|could)\\s+you)[,\\s]+)*(?:correct|fix|change|update)\\s+(?:that|it)\\s*[,:.;]\\s*(?=(?:it['\\u2019]?s|it\\s+is|it\\s+should\\s+be|make\\s+it)\\s+(?:(?:on|at|due|for)\\s+)*(?:", DAY, "|", CLOCK, "|noon\\b|midnight\\b))");
export const onlyRight = (line: string): string => line.replace(PUT_IT_RIGHT, "");
/** Said in the middle, and meaning nothing by itself. */
const MIDDLE: readonly (readonly [RegExp, string])[] = [
  // "I mean" is where he puts himself right ("Marco, I mean Kim") and never filler. "I guess" at the front is how he says he does not know.
  [/(?<=\S)\s*,?\s*\b(?:you\s+know\s+what|if\s+you\s+(?:could|can|don['\u2019]?t\s+mind|would)|when\s+you\s+(?:can|get\s+a\s+(?:chance|minute|sec(?:ond)?))|real\s+quick|or\s+whatever|or\s+something(?:\s+like\s+that)?|i\s+guess|for\s+real|at\s+the\s+end\s+of\s+the\s+day)\b,?(?!\s*(?:is|are|was)\b)/gi, " "],
  [/\b(?:go\s+(?:ahead|in\s+there|in|on)\s+and|(?:go\s+ahead|go\s+in\s+there),?)\s+(?=[a-z])/gi, ""],
  // "I need to what was it oh yeah get new batteries": he stopped after a word nothing ends on, thought out loud, and went on.
  [/(?<=\b(?:to|the|a|an|my|our|some|and|with|for|get|buy|grab|about|at|on))[\s,.]+(?:(?:let\s+me\s+(?:think|see)|hang\s+on|hold\s+on|one\s+sec(?:ond)?|shoot)[\s,.]+)*(?:um+|uh+|what\s+was\s+it(?:\s+called)?(?:\s+again)?|what(?:['\u2019]s|\s+is)\s+it\s+called(?:\s+again)?|oh\s+(?:yeah|yes|right))[\s,.]+(?:(?:um+|uh+|what\s+was\s+it(?:\s+called)?(?:\s+again)?|oh\s+(?:yeah|yes|right)|yeah|right)[\s,.]+)*(?=[a-z0-9$])/gi, " "],
  // "This week if possible": how much he would like it, and no part of what it is.
  [/(?<=\S)[\s,]+if\s+(?:(?:at\s+all|it['\u2019]?s|it\s+is)\s+)?possible(?=\s*(?:[.!,;]|$))/gi, ""],
  // "Like" between two halves of a sentence. "Looks like", "something like", "I'd like" say something.
  [/(?<!\b(?:looks?|looking|looked|feels?|feeling|felt|sounds?|sounded|seems?|seemed|something|anything|nothing|stuff|things?|places?|people|would|is|was|be|been|act(?:s|ing)?|taste[sd]?|smell(?:s|ed)?|not|don['\u2019]t|didn['\u2019]t|do|does|did|really|also|i|we|you|they|he|she|kids|to|more|just|much|some|one|ones|it['\u2019]?s|that['\u2019]?s|['\u2019]d))\s*,?\s+like,?\s+(?=(?:in|on|at|around|about|total|all|maybe|what|how|who|which|everything|\d|by|the\s+whole|right\s+now)\b)/gi, " "],
  // "Write this down for me the new kid Caleb throws lefty": where it goes, and who for.
  [/^((?:(?:can|could)\s+you\s+|please\s+)?(?:write|jot|note|get|put|take)\s+(?:this|that|it)\s+down)\s+(?:for\s+me|real\s+(?:quick|fast)|please|somewhere|before\s+i\s+forget)\b[,:\s]*(?=\S+\s+\S)/gi, "$1 "],
  // "Hit me up at nine so I don't forget": why, said on the end.
  [/(?<=\S)[\s,]+so\s+(?:that\s+)?i\s+(?:don['\u2019]?t|do\s+not|won['\u2019]?t)\s+(?:forget|miss\s+it|space\s+(?:it|on\s+it)|lose\s+(?:it|track)|blow\s+it\s+off)(?:\s+(?:it|this|that|about\s+(?:it|this|that)))?(?=\s*[.!]*$)/gi, ""],
  // "At 5, we said 5 PM": the same hour twice, and the second is the whole of it.
  [/\b(\d{1,2})((?::\d{2})?)(?:\s*[ap]\.?m\.?)?[,\s]+(?:(?:yeah|yes)[,\s]+)?(?:i|we|he|she|they)\s+said\s+(?=\1\b)/gi, ""],
  // "All my tasks, every last one": said twice. "Friday, it's Friday" is what he lands on after a change of mind.
  [/(?<=\b(?:all|everything)\b.*?)[,\s]+(?:like\s+)?every\s+(?:last|single|damn)\s+(?:one|1|thing|bit)(?:\s+of\s+(?:them|it|those|that))?(?=\s*[.!?]*$)/gi, ""],
  [/\b(today|tonight|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)[,\s]+(?:it['\u2019]?s|that['\u2019]?s|yeah|yes)\s+\1\b/gi, "$1"],
  [/(?<!\b(?:the|my|our|a|your|that|grand|this))\s*,?\s+(?:like\s+)?(?:all\s+(?:together|told|of\s+it)|altogether|in\s+total|total|overall|or\s+what)(?=\s*[.!?]*$)/gi, ""],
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
/** "Who am I waiting on, I've lost track", "did I have Owen Saturday, I can't remember", "what's my bank balance just curious": how he comes to ask, on the end of it. */
const LOST_AFTER = re(`(?<=\\S)(?<!\\b(?:did|do|does|can|could|will|would|should|might|must|if|when|why|how|what|who|where|that|things?|anything|everything|something|stuff|one|ones|before|after|until|unless|whatever|because|cause|and|or|but|it))[\\s,.;?!]+(?:(?:(?:be)?cause|and|but|so|sorry|honestly|man)\\s+)?(?:i(?:['\\u2019]ve|\\s+have|['\\u2019]m|\\s+am)?\\s+(?:(?:totally|completely|kind\\s+of|kinda|just|really|always|honestly|already)\\s+)*(?:lost\\s+(?:track|count)|forgot|forget|can['\\u2019]?t\\s+(?:remember|recall|keep\\s+track|think)|don['\\u2019]?t\\s+(?:remember|recall|know)|keep\\s+forgetting|blanked|blanking|drawing\\s+a\\s+blank|(?:have\\s+|got\\s+)?no\\s+(?:idea|clue)|curious|wondering|checking|asking)|(?:i\\s+)?(?:have\\s+)?no\\s+(?:idea|clue)|my\\s+(?:brain|mind)(?:['\\u2019]s|\\s+is)\\s+(?:fried|gone|mush|blank|shot|toast)|just\\s+(?:curious|wondering|checking|asking|making\\s+sure)|asking\\s+for\\s+a\\s+friend)(?:\\s+(?:it|that|this|anymore|any\\s?more|right\\s+now|honestly|at\\s+this\\s+point|lol|man|anything|which|what|who|when|where|for\\s+the\\s+life\\s+of\\s+me))*(?=\\s*[.!?]*$)`);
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
/** "Coach called and said practice is at 7": what counts is what he said. */
const CALLED_TO_SAY = /^((?:(?:the|my|our)\s+)?[\w'\u2019-]+(?:\s+[A-Z][\w'\u2019-]*)?)\s+(?:(?:just|finally)\s+)?(?:called|texted|emailed|messaged|phoned|rang|wrote|hit\s+me\s+up)(?:\s+(?:me|us|back|earlier|today|this\s+morning|just\s+now))*,?\s+(?:(?:and|to)\s+)?(?:said|says|say|saying|told\s+(?:me|us)|mentioned)\s+(?:(?:that|like)\s+)*(?=\S+\s+\S)/i;
/** "Talked to Coach yesterday and he said practice moves indoors": Coach said it. */
const THEY_TOLD = /^(?:(?:i|we)\s+)?(?:just\s+)?(?:talked|spoke)\s+(?:to|with)\s+((?:(?:the|my|our)\s+)?[\w'\u2019-]+(?:\s+(?!(?:yesterday|earlier|today|after|last|this|just|and)\b)[\w'\u2019-]+)?)(?:\s+(?:yesterday|earlier|today|after|last\s+night|this\s+morning|just\s+now))*,?\s+and\s+(?:he|she|they|\1)\s+(?:said|says|told\s+(?:me|us)|was\s+saying|mentioned)\s+(?:(?:that|like)\s+)*(?=\S+\s+\S)/i;
/** "The way you just changed it that's not what I wanted", "it's probably my fault but that's way off": what it comes to is that it is wrong, and that is how it is
 *  read. Only where the front of it is about what was just done or said, with no day, clock or number in it. */
const ITS_WRONG = /^(?!.*\d)(?=.*\b(?:you|it|that|this|i\s+said)\b)(\S.{3,110}?)[\s,.;]+(?:(?:but|and|so|cause|because)\s+)?((?:that|this|it)(?:['\u2019]s|\s+is|\s+was)\s+(?:(?:all|way|totally|completely|just|still)\s+)*(?:not\s+(?:right|correct|it|what\s+i\s+(?:wanted|said|meant|asked(?:\s+for)?))|wrong|off))[.!]*$/i;

const ASK = "(?:what(?:['\\u2019](?:s|d)|\\s+(?:is|was|were|are|do|does|did|am|have|time|day|all|should|would|else|bills?))|when(?:['\\u2019]s|\\s+(?:is|was|do|does|did|am))|where(?:['\\u2019]s|\\s+(?:is|do|did))|who(?:['\\u2019]s|\\s+(?:is|all|do|did|am|has|have|still|else))|how(?:['\\u2019](?:s|d)|\\s+(?:is|much|many|long|soon|do|did|am|early|late))|which\\s+\\S+|am\\s+i|do\\s+i|did\\s+(?:i|we|they|he|she|any\\w*)|is\\s+(?:there|it|that)|are\\s+(?:there|we|they)|have\\s+i|should\\s+i)";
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
const OR_ELSE = re(`\\s*,?\\s+or\\s+(?:(?:do|have)\\s+i\\s+(?:have|got|already)\\b|am\\s+i\\s+(?:busy|booked|free|open|good|not)\\b|(?:is|was|were)\\s+(?:there|that|it|those)\\s+(?:something|anything|more|it|not|the\\s+(?:one|week|day|time)\\s+(?:before|after))\\b|not\\b|no\\b|what\\b|nah\\b|(?:did|have|has|was|is)\\s+(?:i|we|they|he|she|it|that)\\s+(?:(?:already|ever|just|actually|finally)\\s+)*(?:call(?:ed)?|cancel(?:l?ed)?|mov(?:e|ed)|push(?:ed)?|bump(?:ed)?|chang(?:e|ed)|scrap(?:ped)?|reschedul(?:e|ed)|kill(?:ed)?|skip(?:ped)?)\\b)[^,.;?]{0,60}(?=\\s*[.!?]*$)`);
/** "Who still has to get back to me, like who all am I waiting on": "like" says the same thing over, and the second time is usually the plainer one. It is
 *  the first that is kept when the second leans on it ("like how much is in there") or leaves out the day it was about. */
const SAID_AGAIN = re(`^(\\S.{6,}?)\\s*,?\\s+like\\s*,?\\s+(${ASK}\\b.{4,})$`), ALL_THAT = /\s*,?\s+like\s*,?\s+(?:everything|all\s+(?:the|my|of)|the\s+whole|anything|whatever)\b[^,.;?]{0,60}(?=\s*[.!?]*$)/i;
/** "Valerie's husband's name is Curtis I blank on it every time": why he wants it kept, and no part of it. "I always forget to lock up" is something he does. */
const NEVER_KNOW = re(`(?<=\\S\\s+\\S+\\s+\\S+)(?<!\\b(?:did|do|does|can|could|will|would|should|might|must|if|when|why|how|what|who|where|that|things?|anything|everything|something|stuff|one|ones|before|after|until|unless|whatever|because|cause|and|or|but|so|names?))[\\s,.;]+(?:(?:and|but|because|cause|since)\\s+)?i\\s+(?:(?:always|just|keep|constantly|can(?:['\\u2019]?t)?\\s+never|never|can['\\u2019]?t(?:\\s+ever)?)\\s+)*(?:blank(?:ing)?|draw(?:ing)?\\s+a\\s+blank|forget(?:ting)?|remember|lose\\s+track|mix(?:ing)?\\s+(?:it|that|them)\\s+up)(?:\\s+(?:on|of))?(?:\\s+(?:it|that|them|him|her|(?:his|her|their|the)\\s+names?|this(?:\\s+one)?))?(?:\\s+(?:every(?:\\s+single)?\\s+time|all\\s+the\\s+time|constantly|for\\s+the\\s+life\\s+of\\s+me|always))*(?=\\s*(?:[.!]*$|[,.;]\\s|(?:so|and)\\s))`);
/** "Back in January" is January. */
const BACK_IN = re(`(?:\\b(?:way\\s+)?back\\s+)(?=(?:in|around)\\s+(?:the\\s+)?(?:${MONTH}|spring|summer|fall|winter))`);
const A_DAY = re(`\\b(?:${DAY}|${MONTH})`), LEANS = /\b(?:it|that|there|them|they|those|this|one)\b|\bit['\u2019]s\b/i;
const YES_NO = /^(?:am|do|does|did|is|are|have|has|will|would|can|could|should|was|were)\s/i;
/** "The wheel one should say buy a new wheel, its toast": what is wrong with it, on the end of what he wants done. Said to somebody, it is the message. */
const WORN_OUT = /(?<=\S)\s*[,.;]\s*(?:(?:it|that|this|they)(?:['\u2019]?(?:s|re)|\s+is|\s+are)|(?:the|that|this)\s+(?:old\s+)?(?:one|thing)(?:['\u2019]?s|\s+is))\s+(?:(?:all|totally|completely|just|so|pretty|really|about)\s+)*(?:toast|shot|dead|busted|broken|done\s+for|trashed|cooked|worn\s+out|falling\s+apart|no\s+good|useless|junk|ruined|fried|cracked|ripped|torn|a\s+mess|leaking|rusted(?:\s+out)?|driving\s+me\s+(?:nuts|crazy|insane))\s*[.!]*$/i;
/** WHY, ON THE END OF AN ORDER (28 December 2026): "cancel dinner Sunday, Tessa's sick", "turn off the shoulder reminder I'm done with PT". It went into the
 *  name of the thing, or made a second one. "Until she's better" and "when I'm done" say when, and "the note that says I'm done" says which. */
const TAKEN_BACK = /^(?:(?:hey|ok|okay|so|and|also|please|then|now|just|can\s+you|could\s+you|we\s+(?:have\s+to|need\s+to|gotta)|i\s+(?:have\s+to|need\s+to|gotta))[,\s]+)*(?:cancel|call\s+off|delete|remove|skip|scratch|kill|move|push|bump|reschedule|postpone|turn\s+off|shut\s+off|stop|pause|drop|take\s+off|cross\s+off|get\s+rid\s+of|no)\s+\S/i;
const HOW_COME = /(?<!\b(?:says?|said|saying|that|if|when|until|till|unless|once|after|before|called|named|about|and|or|for|with|while|who|which|to|the|a|my))[\s,.;]+(?:(?:be)?cause\s+|cuz\s+|since\s+)?(?:(?:i|we|he|she|they|it|everybody|everyone)(?:['\u2019]?(?:m|re|s)|\s+(?:am|is|are|was|were))|(?:the\s+|my\s+)?[A-Za-z]+(?:['\u2019]s|s|\s+is|\s+are))\s+(?:(?:all|so|just|still|already|not|really|now|gonna\s+be|going\s+to\s+be)\s+)*(?:sick|ill|hurt|injured|away|out\s+of\s+town|out\s+(?:sick|that\s+(?:day|night))|done(?:\s+with\s+(?:\S+\s+)?\S+)?|finished(?:\s+with\s+(?:\S+\s+)?\S+)?|over\s+it|swamped|slammed|exhausted|wiped|traveling|travelling|on\s+vacation|better\s+now|good\s+now|closed|flooded|rained\s+out|coming(?=\s*[.!]*$)|feeling\s+(?:it|well|good|great))(?:\s+(?:now|today|tonight|tomorrow|this\s+week|any\s?more|again))*(?=\s*[.!]*$)/i;
/** "No practice Monday, it's a holiday", "cancel practice Monday because the gym is flooded": why, whatever it is, with nothing else asked behind it (2 January 2027). */
const IT_IS_A = re(`(?<=\\S\\s+\\S+)(?<!\\b(?:says?|said|saying|that|if|when|until|till|unless|once|after|before|called|named|about|and|or|while|who|which))[\\s,.;]+(?:(?:be)?cause\\s+|since\\s+)?it(?:['\\u2019]?s|\\s+is)\\s+(?:(?:a|the|our|going\\s+to|gonna|supposed\\s+to)\\s+)?(?:(?:federal|school|bank|national|public|long|spring|winter|fall|christmas|thanksgiving)\\s+)?(?:holiday(?:\\s+weekend)?|vacation|break|snow\\s+day|day\\s+off|bye\\s+week|weekend|rain(?:ing)?|snow(?:ing)?|storm(?:ing)?|pour(?:ing)?|flooded|freezing|christmas(?:\\s+eve)?|thanksgiving|new\\s+year['\\u2019]?s(?:\\s+(?:eve|day))?|easter|labor\\s+day|memorial\\s+day|mlk(?:\\s+day)?|halloween)(?=\\s*[.!]*$)`);
const BECAUSE = re(`(?<=\\S\\s+\\S+)(?<!\\b(?:says?|said|saying|that|is|was|only|just|and|or))[\\s,.;]+(?:because|cuz|bc|b/c)\\s+(?:(?!\\s(?:and|so|then|but)\\s)[^,;.]){3,80}(?=\\s*[.!]*$|\\s+and\\s+(?:text|call|email|tell|remind|let|add|move|put|message)\\s+\\S)`);
/** Only a no: "no it's already done" says what became of the thing, and is no reason for anything. */
const ONLY_NO = /^(?:(?:no|nope|nah|wait|hold\s+on|actually|ok|okay|oh|stop|please)[\s,.!]*)+$/i;
/** His line without why. What he wants told to somebody keeps it. */
export const noReason = (line: string): string => { if (!TAKEN_BACK.test(line) || TO_SOMEBODY.test(line)) return line; const cut = line.replace(IT_IS_A, "").replace(BECAUSE, "").replace(HOW_COME, ""); return cut.trim() && !ONLY_NO.test(cut.trim()) ? cut : line; };
/** "... this spring, period.": how sure he is of it. */
const NO_ARGUING = /(?<=\S\s+\S+\s+\S+)[,\s.;]+(?:period|end\s+of\s+(?:story|discussion)|full\s+stop|final\s+answer|that['\u2019]?s\s+final)(?=\s*(?:[.!,;]|$))/i;
/** "So me and Tessa talked and we're not doing Sundays": who he settled it with, on the way to what they settled. */
const TALKED_IT_OVER = /^(?:(?:so|ok|okay|alright|hey|and)[,\s]+)*(?:(?:me|i)\s+and\s+(?:my\s+)?[\w'\u2019-]+|(?:my\s+)?[\w'\u2019-]+\s+and\s+(?:me|i)|we)\s+(?:just\s+)?(?:talked|spoke|discussed\s+it|talked\s+(?:about\s+)?it(?:\s+over)?|sat\s+down|agreed|thought\s+about\s+it)(?:\s+(?:last\s+night|today|yesterday|this\s+morning|and\s+agreed|and\s+decided))?[,\s]+(?:and\s+|so\s+)(?=we(?:['\u2019]?re|\s+are|['\u2019]?ll|\s+decided)\s)/i;
/** "Okay two things, move Eli to 4:30 and ...": how many there are is no part of the first. */
const HOW_MANY_THINGS = /^(?:(?:ok|okay|so|alright|hey|yo|oh|and)[,\s]+)*(?:i(?:['\u2019]ve)?\s+(?:have|got)\s+)?(?:just\s+)?(?:a\s+)?(?:couple|few|two|three|four|five|six|[2-9])\s+(?:of\s+)?(?:(?:quick|more|other|small|little)\s+)*(?:things|ones)(?:\s+(?:for\s+(?:you|(today|tonight|tomorrow|(?:(?:this|next)\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day))|to\s+(?:do|add)|real\s+quick|before\s+i\s+(?:forget|go)))?(?:\s*[,:;.-]+\s*|\s+(?=(?:move|add|text|call|email|tell|put|cancel|delete|remind|change|set|mark|log|save|book|push|pay|buy|get|note|make|take|send|order|what|when|where|who|how|is|am|do|did)\b))(?=\S+\s+\S)/i;
/** "Quick ones, gas was 51 and ...", "couple quick things: ...": how he comes in with them. */
const QUICK_ONES = /^(?:(?:ok|okay|so|alright|hey|yo|oh|and)[,\s]+)*(?:(?:i(?:['\u2019]ve)?\s+(?:have|got)\s+)?(?:(?:a\s+)?(?:couple|few)|some|two|three|just|really|real|super)\s+(?:of\s+)?)*(?:quick|fast)\s+(?:ones|things|(?:one|thing)(?=\s*[,:;.-]))(?:\s+(?:for\s+you|today|before\s+i\s+(?:forget|go)))?\s*[,:;.-]*\s+(?=\S+\s+\S)/i;
/** "Just the number, how much is on my list", "short answer, am I free": how he wants it said. */
const HOW_TO_SAY = re(`^(?:(?:just|only)\\s+(?:give\\s+me\\s+|tell\\s+me\\s+)?(?:the|a)\\s+(?:number|total|count|answer|yes\\s+or\\s+no|short\\s+(?:answer|version))|(?:short|quick)\\s+(?:answer|version|one|question)|yes\\s+or\\s+no|one\\s+word(?:\\s+answer)?)[,:.\\s]+(?=(?:what|how|when|where|who|is|am|are|do|does|did|which|can|will|have|has)\\b)`);
/** "What'd I spend at Batters Box back in January, it was a lot", "when was the last time Eli came in? I feel like it's been a while": what he makes of it. */
const MAKES_OF_IT = /(?<=\S)[\s,.;?!]+(?:(?:i\s+(?:feel|think|swear)\s+(?:like\s+)?|(?:it\s+)?(?:feels|felt|seems|seemed)\s+like\s+)(?:it|that)?(?:['\u2019]s|\s+(?:is|was|has))?|(?:it|that)(?:['\u2019]s|\s+(?:is|was|has|felt|feels|seemed|seems)))\s+(?:(?:been|like|kind\s+of|kinda|probably|so|really|pretty|way)\s+)*(?:a\s+(?:lot|ton|while|minute|bunch)|too\s+much|forever|high|crazy|insane|expensive|ages|long)(?:\s+(?:ago|now|time))?(?=\s*[.!]*$)/i;
/** "What about groceries, same deal": the same is asked of it, which "what about" says. */
const SAME_DEAL = /^((?:and\s+)?(?:what|how)\s+about\s+\S.*?)[\s,]+(?:same\s+(?:deal|thing|question|time\s+frame|idea)|also|too)(?=\s*[.?!]*$)/i;
/** "What was it that I had going on": what did I have. */
const WAS_IT = /\bwhat\s+(?:was|is)\s+(?:it\s+)?(?:that\s+)?i\s+(?:had|have|got)\b/i;

/** SAID TO IT ON THE END (28 December 2026): "... Friday ok", "... Friday at 9 pls", "add milk thanks ok". It went into the name of the thing. What is said to
 *  somebody ("text Marco thanks") ends on their words, and "is Friday ok", "make sure the gym is ok" and "send Kim a thank you" end on what they are about. */
const TAIL = re(`[\\s,.;]+(ok|okay|k|kk|alright|cool|please|pls|plz|thanks(?:\\s+(?:so\\s+much|a\\s+(?:lot|bunch|million)|again|in\\s+advance))?|thank\\s+you(?:\\s+(?:so\\s+much|very\\s+much|again))?|thx|ty|(?:i\\s+)?appreciate\\s+(?:it|you|that)|got\\s+(?:it|that)|you\\s+got\\s+(?:it|that)|if\\s+you\\s+(?:can|could|would|don['\\u2019]?t\\s+mind)|when\\s+you\\s+(?:can|get\\s+(?:a|the)\\s+(?:chance|minute|sec|second))|real\\s+quick|man|bro|dude|buddy|boss|haigen|jarvis|alfred)[.!]*$`);
/** "My anniversary is June 12 and I better not forget it this year": why he says it, and no part of the thing (2 January 2027: "June 12 and this year" was kept as the fact). Never taken off a
 *  message or a note: "tell Marco the game is at 5 and I can't miss it" is for Marco, whole. */
const NOT_FORGET = /(?<=\S)[\s,.;]+(?:(?:and|so|but)\s+)?(?:i|we)(?:['\u2019]d)?\s+(?:(?:really|just|seriously)\s+)*(?:(?:had\s+)?better\s+not|can(?:['\u2019]?t|not|\s+not)|must\s+not|should(?:n['\u2019]?t|\s+not)|(?:don['\u2019]?t|do\s+not)\s+(?:wanna|want\s+to))\s+(?:forget|miss)\s+(?:it|this|that|this\s+one|that\s+one)(?:\s+(?:this\s+(?:year|time|week|month)|again|for\s+anything))*(?=\s*[.!]*$)/gi;
const TO_SOMEBODY = /^(?:(?:please|can\s+you|could\s+you|i\s+need\s+to|need\s+to|remind\s+me\s+to|hey|hi|yo|oh|ok|okay|so|and|also|um+|uh+|alright|then|now|just|go\s+ahead\s+and)[,\s]+)*(?:text|tell|email|message|let|ask|reply|say|dm|ping|write|draft|call|send|give)\b/i;
/** "Text Marco thanks", "tell my mom thank you": it is all there is to say. "Reply to Kim and say yes thanks", "text Marco: running late thanks": he gave the words. */
const ALL_TO_SAY = /^\S+\s+(?:to\s+)?(?:(?:the|my|our)\s+)?\S+(?:\s+[A-Z]\S*)?$|\b(?:say|says|saying)\b|:/;
/** "I can't make it ok": he won't be there, and "ok" is said to it. */
const BE_THERE = /\b(?:can(?:['\u2019]?t|not)?|could(?:n['\u2019]?t)?|won['\u2019]?t|will|didn['\u2019]?t|gonna|going\s+to|(?:might|may)\s+not)\s+make\s+it$/i;
/** The words before it that take it in. */
const TAKES_IT: readonly (readonly [RegExp, RegExp])[] = [
  [/^(?:ok|okay|k|kk|alright|cool)$/i, /(?<!\b(?:what|when|where|who|how|which|why|if)\b[^,.;?!]*)\b(?:is|are|am|was|were)$|(?:\b(?:be|been|sounds?|looks?|feels?|seems?|feeling|doing|going|works?|working|went|goes|if|not|an?|the|say|says|said|really|so|very|pretty|totally|being|stays?|turned\s+out|came\s+out)|['\u2019](?:s|m|re)|\b(?:is|was|are|were|if|makes?|made|keep|get|think|see|be|sure|does|did)\s+(?:it|that|this|everything|all|everyone|everybody|we|you|they|he|she))$|^(?:is|are|was|were|would|will|if|does|do\s+you\s+think|see\s+if|check\s+if)\b/i],
  [/^(?:thanks|thank\s+you|thx|ty)/i, /\b(?:an?|the|my|our|his|her|their|your|big|quick|nice|short|say|says|saying|said|for|with|of|and|write|him|them|us|to|many|no)$|\b(?:send|say|give|tell|write|owe|mail)\s+(?!(?:me|us)\b)(?:\S+\s+){0,2}\S+$/i],
  [/^(?:man|bro|dude|buddy|boss)$/i, /\b(?:an?|the|my|our|his|her|their|that|this|old|new|young|best|big|little|good|bad|nice|other|and|with|for|to|of|from|call|text|tell|email|ask|see|meet|pay|handy|delivery|repair|family|main|super|spider|bat|iron|right|poor|one|like)$/i],
  [/^(?:please|pls|plz|got|you|real|if|when|i|appreciate)/i, /\b(?:say|says|said|to|and|or|the|an?|is|not|tell|ask|what|how)$/i],
  // "Wait for Alfred", "what's up with Jarvis", "thank HAiGEN": the name is what it is about, not who it is said to.
  [/^(?:haigen|jarvis|alfred)$/i, /\b(?:an?|the|my|our|is|was|are|not|and|or|to|for|from|with|about|on|by|of|at|in|like|than|as|what|how|who|say|says|said|told|tell|ask|asked|asking|call|called|text|email|message|ping|poke|wake|thank|hey|hi|hello|see|meet|let|have|get|give|gave|send|sent|need|want|trust|believe|remind|use|open|stop|missed?|love|like|hate|know|named?|using|did|does|do|can|could|will|would|should|has|had)$/i],
];
export function tailOff(line: string): string {
  let t = line.trim();
  for (let i = 0; i < 4; i++) {
    const m = TAIL.exec(t), rest = m ? t.slice(0, m.index).trimEnd() : "";
    const talk = m && rest ? readChatter(t) : null;
    // "Perfect, thanks" is thanks. "Good morning ok" is good morning.
    if (talk && talk.kind !== "request" && readChatter(rest) && !WRONG.test(rest)) return talk.kind === "thanks" ? t : rest;
    if (!m || !rest || /^(?:yes|yeah|yep|no|nope|nah|sure|wait|do|go|help|stop|just|and|or|so|not|cancel|delete|undo)$/i.test(rest) || (TAKES_IT.some(([word, before]) => word.test(m[1]!) && before.test(rest)) && !BE_THERE.test(rest))) return t;
    // "Ok", "please" and "thanks" are said to it whoever the message is for, unless they are the message. "When you can" may be the end of it.
    if (/^(?:thanks|thank\s+you|thx|ty)/i.test(m[1]!) && TO_SOMEBODY.test(rest)) { if (ALL_TO_SAY.test(rest.slice(TO_SOMEBODY.exec(rest)![0].replace(/\S+$/, "").length))) return t; t = rest; continue; }
    if (TO_SOMEBODY.test(rest) && !/^(?:please|pls|plz|ok|okay|k|kk|alright|cool)$/i.test(m[1]!) && !/^(?:(?:i\s+)?(?:need|have|got|gotta)\s+(?:to\s+)?|remind\s+me\s+to\s+)?(?:send|give|call|write|draft)\b/i.test(rest) && !/^\S+(?:\s+[\w'\u2019-]+){1,3}\s+about\s/i.test(rest)) return t;
    t = rest;
  }
  return t === line.trim() ? line : t;
}
/** AND SAID TO IT FIRST: "thanks man add milk", "nice now add bread", "so annoying add tape to the list". Up to four words that are only talk, and then what he
 *  wants done. "No", "wait" and "scratch that" put the last thing right, and stay. */
const WANTS_NOW = /^(?:(?:now|and|so|but|then|also|please)\s+)*(?:(?:can|could|would)\s+you\s|(?:add|put|move|push|cancel|delete|remove|remind|save|log|mark|call|text|email|buy|book|order|schedule|make|set|send|pay|finish|show|tell\s+me|find|get|change|clear)\s+\S|(?:i|we)\s+(?:need|have|got|gotta)\s+\S|(?:what|when|where|how|do\s+i|am\s+i)\s)/i;
const ONLY_TALK = /^(?:(?:that['\u2019]?s|that\s+is|this\s+is|it['\u2019]?s|you['\u2019]?re|you\s+are|how|so|very|really|pretty|super|just|all|oh)\s+)*(?:thanks|thank\s+you|thx|ty|cheers|awesome|nice|great|perfect|cool|sweet|amazing|excellent|beautiful|annoying|frustrating|ridiculous|crazy|wild|insane|funny|hilarious|tiring|exhausting|brutal|good\s+(?:morning|afternoon|evening|job|stuff|call|deal|work|looks?)|hello|hi|sounds\s+good|well\s+done|got\s+it|gotcha|ugh+|wow|lol|haha+|love\s+it|love\s+that|the\s+best|dope|bet|word|appreciate\s+(?:it|you|that))(?:\s+(?:man|bro|dude|buddy|boss|so\s+much|a\s+lot|again|haigen|jarvis))*$/i;
function frontOff(t: string): string {
  const w = t.split(/\s+/);
  for (let n = Math.min(4, w.length - 2); n > 0; n--) {
    const front = w.slice(0, n).join(" "), rest = w.slice(n).join(" ");
    if (ONLY_TALK.test(front) && WANTS_NOW.test(rest)) return rest.replace(/^(?:(?:now|and|so|but|then|also)\s+)+/i, "");
  }
  return t;
}

/** His line with the talk around it taken off. A line with none comes back as it was. */
export function toThePoint(line: string, today: string): string {
  const own = line.trim();
  // "I told you this already" and "that's not right" are about what was just said, and are read as they stand.
  if (!own || own.length > 600 || /\n/.test(own) || toldAlready(own) || WRONG.test(own)) return line;
  const right = onlyRight(own);
  if (right !== own) return toThePoint(right, today);
  // Talk and nothing else is read as it stands, and so is "oh also are you there".
  const more = own.replace(/^(?:(?:oh|and|so|but|hey|also|ok|okay|alright|well|yeah|um+|uh+)[,\s]+)+/i, ""), bare = more === own ? null : readChatter(more), talk = readChatter(own);
  if (more !== own && WRONG.test(more)) return more;
  if (bare && bare.kind !== "request") return talk && talk.kind !== "request" && bare.kind !== "thanks" && /^(?:yeah|ok|okay|alright|well)\b/i.test(own) ? line : more;
  if (talk && talk.kind !== "request") return line;
  let t = own;
  const wrong = ITS_WRONG.exec(own)?.[2]?.replace(/^(\S+)\s+(?:is|was)\b/i, "$1's").replace(/\b(?:all|way|totally|completely|just|still)\s+/gi, "").replace(/\boff$/i, "wrong");
  if (wrong && WRONG.test(wrong) && !wantsDone(own)) return wrong;
  const words = (s: string) => s.trim().split(/\s+/).length;
  // "Tomorrow around 7 pm" is tomorrow at 7 PM (roughTime.ts). What he is telling somebody stays as he said it.
  if (!hisOwnWords(t)) t = roughHours(t);
  // "Same old same old" is all there is of it, and stays.
  t = t.replace(TWICE, (all: string, once: string) => (all.trim().length > t.replace(/^(?:(?:hey|yo|oh|so|ok|okay|um+|also|and)[,\s]+)+/i, "").trim().length - 3 ? all : once));
  t = t.replace(WHAT_I_KNOW, "");
  for (let i = 0; i < 5 && words(t) > 1 && LEAD.test(t); i++) { const next = t.replace(LEAD, ""); if (words(next) < 2 && !readChatter(next)) break; t = next; }
  // "Oh also ...", "and ...": he goes on from the last thing, and what follows is one by itself. A short one ("and Friday?") may lean on what was just said.
  if (words(t) > 3 && GOES_ON.test(t) && !readChatter(t) && !/\?\s*$/.test(t)) t = t.replace(GOES_ON, "");
  t = frontOff(tailOff(t)).replace(ON_THE_WAY, "");
  const twice = SAID_AGAIN.exec(t);
  if (twice) t = LEANS.test(twice[2]!) || (A_DAY.test(twice[1]!) && !A_DAY.test(twice[2]!)) ? twice[1]! : twice[2]!;
  if (words(t.replace(ALL_THAT, "")) > 3) t = t.replace(ALL_THAT, "");
  for (const [is, to] of MIDDLE) { const next = t.replace(is, to); if (words(next) > 1) t = next; }
  if (!hisOwnWords(t) && !TO_SOMEBODY.test(t)) { const next = t.replace(NOT_FORGET, ""); if (words(next) > 1) t = next; }
  t = t.replace(/\s{2,}/g, " ").replace(/\s+([,.;!?])/g, "$1").trim();
  const off = (is: RegExp) => { const next = t.replace(is, "").trim(); if (words(next) > 1) t = next; };
  const said = SAID_ON.exec(t);
  if (said && TALKS.test(said[2]!) && !/\d|\b(?:needs?|have\s+to|has\s+to|got\s+to|gotta|should|must|supposed|wants?|brings?)\b/i.test(said[2]!) && !A_DAY.test(said[2]!) && !wantsDone(said[2]!)) t = said[1]!.trim();
  off(THERE); off(LETS); off(WHY_AFTER); off(WHY_FIRST); off(NEVER_KNOW);
  t = noReason(t).replace(HOW_MANY_THINGS, (_all: string, day?: string) => (day ? `${day}: ` : "")).replace(QUICK_ONES, "").replace(TALKED_IT_OVER, "");
  t = t.replace(NO_ARGUING, "").replace(HOW_TO_SAY, "").replace(SAME_DEAL, "$1");
  // "Call the plumber should say get a new plumber, the old one's useless" names a thing of his, and is said to nobody.
  const worn = hisOwnWords(t) || (TO_SOMEBODY.test(t) && !/^(?:call|send|give|write|draft|reply|ask)\s+\S.{0,60}?\s(?:should|needs?\s+to|has\s+to)\s+(?:just\s+)?(?:say|read)\s/i.test(t)) ? null : WORN_OUT.exec(t);
  if (worn && (wantsDone(t.slice(0, worn.index)) || /\s(?:should|needs?\s+to|has\s+to)\s+(?:just\s+)?(?:say|be|read)\s/i.test(t.slice(0, worn.index)))) t = t.slice(0, worn.index).trimEnd();
  if (new RegExp(`^(?:${TELL}|(?:can|could|would|will)\\s+you\\s+(?:tell|show|read|find)|${ASK}\\b)`, "i").test(t) || YES_NO.test(t)) { t = t.replace(MAKES_OF_IT, (what: string) => (what.trimStart().startsWith("?") ? "?" : "")).replace(/\?\.+$/, "?").replace(BACK_IN, ""); off(LOST_AFTER); off(WHY_ASKED); const why = WHY_CAUSE.exec(t)?.[1]; if (why && !wantsDone(why)) off(WHY_CAUSE); }
  const ask = THEN_ASKS.exec(t);
  // "I have practice at 5 tomorrow, what time is dinner" tells him something first, and both halves are read. "I'm about to go to bed so what's first" does not.
  // "Did they?" on the end of what he said asks about what he said, and "my next thing, how long before it starts" has the thing in front (otherWay.ts).
  const after = ask ? t.slice(ask[0].length) : "", thing = LEANS.test(after) && /^(?:my|the|that|this|our)\b/i.test(ask?.[1] ?? "") && words(ask![1]!) < 7;
  // Two sentences, or an order, a decision or money in what stands in front, is more than how he is: "Gas was $54. When's the phone bill due" is both.
  if (ask && words(after) > 2 && !thing && !/[.!?;]\s+\S/.test(ask[1]!) && !/\balso\b/i.test(ask[1]!) && !(wantsDone(ask[1]!) && !LOST.test(ask[1]!)) && !ON_IT.test(ask[1]!) && /^(?:i|we|it|my|this|man|there)\b/i.test(ask[1]!) && !/\b(?:need|have|has|got|gotta|should|must)\s+to\b|\bgotta\b|\bremind\b|^(?:i|we)(?:\s+(?:really|just|also|still|kinda|definitely))*\s+(?:want|need)\s+(?!(?:to|it|this|that)\b)|^(?:i|we)(?:['\u2019]d|\s+would)\s+(?:(?:really|just|also)\s+)*(?:like|love)\s+(?!(?:to|it|this|that)\b)/i.test(ask[1]!) && (justTold(ask[1]!, today) || LOST.test(ask[1]!))) t = t.slice(ask[0].length).trim();
  if (YES_NO.test(t) || new RegExp(`^${ASK}\\b`, "i").test(t)) t = t.replace(OR_ELSE, (other, at: number) => { const day = A_DAY.exec(other)?.[0]; return day && !A_DAY.test(t.slice(0, at)) ? ` ${day}` : ""; }).replace(WAS_IT, "what did i have").trim();
  if ((YES_NO.test(t) || new RegExp(`^${ASK}\\b`, "i").test(t)) && A_DAY.test(t)) { for (const [is, to] of MEALS) t = t.replace(is, to); t = t.replace(/\b(?:like\s+)?(in\s+the\s+(?:morning|afternoon|evening))(?:[,\s]+(?:like\s+)?\1)*/gi, "$1"); }
  t = t.replace(SWITCHED, "").replace(ASKS_FOR, "am i free $1");
  if (FORGOT_WHO.test(t)) t = "who owes me";
  t = t.replace(THEY_TOLD, "$1 said ").replace(CALLED_TO_SAY, "$1 said ");
  t = t.replace(HOW_IT_IS, (_all, _how: string, day: string) => `${day} we have `).replace(AFTER_THAT, " and then ").replace(DO_ON, " ");
  // "Tell Kim that's tomorrow at 5" is what to tell Kim.
  for (let i = 0; i < 4; i++) { const m = THATS.exec(t); if (!m || m.index === 0 || (!/\band\b|,/i.test(m[0]) && SAID_TO.test(t.slice(0, m.index)))) break; t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`; }
  const on = IM_ON.exec(t);
  if (on && re(WHEN).test(`${on[1] ?? ""}${on[3]}`)) t = `${on[1] ?? ""}${/^(?:meeting|seeing)/i.test(on[2]!) ? "meeting with " : ""}${on[3]!}`;
  t = t.replace(/\s{2,}/g, " ").trim();
  return t && t !== own ? t : line;
}
