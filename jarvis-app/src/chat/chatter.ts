// CHATTER IS NOT A CAPTURE (J-01, Dave's order of 2026-10-27: "plain chat messages silently becoming tasks").
//
// The chat box answers, acts and captures, and anything that was not a command or a question used to fall into the capture lane,
// where a line the rules could not read became a task: "thanks" a task called Thanks, "hello" a task called Hello, "never mind" a
// rule in the Brain. This is the small deterministic read that keeps conversation out of that lane, BEFORE any AI call. It claims only
// what is plainly talk (a greeting, a thanks, an acknowledgement, a laugh, a feeling, a request addressed to JARVIS); a line that
// might be a thing to do is not claimed, and still goes to the capture lane, which now says so when it cannot read it.
//
// What it answers with is words only. Nothing here writes.

import { BYE, HEARD_IT, LEAVE_IT, NIGHT, pastSounds, smallTalk, THANKS, THERE, NOBODY } from "./smallTalk";

export type ChatterKind = "thanks" | "greeting" | "ack" | "mood" | "request";

export interface Chatter {
  kind: ChatterKind;
  /** The app's own reply, for the kinds that need no model. Absent: the line is a real conversation turn for the AI lane. */
  reply?: string;
}

const norm = (raw: string) => raw.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[.!,…]+$/g, "").replace(/\s+/g, " ");

const OLD_THANKS = /^(thanks|thank you|thx|ty|cheers|much appreciated|appreciate it|thanks (a lot|so much|jarvis)|thank you (so much|jarvis))$/;
const GREETING = /^(hi|hello|hey|yo|howdy|good (morning|afternoon|evening|night)|morning|evening|sup|what'?s (?:up|good|crackin'?|poppin'?|cooking|the word|happening)|wass?up|how'?s it going|how are (?:you|ya|things)(?: doing)?|how you doing)( there| jarvis| haigen| man| bro| dude| buddy| boss| today)*$/;
const ACK = /^(ok|okay|k|kk|cool|nice|great|awesome|perfect|sounds good|got it|gotcha|sure|yes|yeah|yep|yup|no|nope|nah|never ?mind|nvm|forget it|forget that|alright|fine|right|i see|makes sense|that makes sense|good job|well done|wow|oh|ah|hmm+|huh|interesting|lol|lmao|haha+|hehe|ha|true|exactly|agreed|same|oops|whoops|sorry|my bad|stop|cancel)$/;
const FEELING = "stressed out|worn out|wiped out|wiped|beat|fried|burnt|toast|dead|down|low|depressed|lonely|scared|afraid|mad|upset|pissed|pissed off|annoyed|over it|over this|pumped|hyped|grateful|thankful|blessed|optimistic|confused|distracted|all over the place|falling behind|running on fumes|starving|thirsty|hurting|sore|in pain|done with this|so done|sick of this|sick of it|losing it|losing my mind|bummed|bummed out|disappointed|in a (?:good|bad|great|weird) mood|having a (?:rough|bad|hard|good|great|long|tough|crazy|weird) (?:day|week|night|morning|time)|not (?:okay|ok|feeling (?:good|great|well|it|this)|happy|great|good|sure|in the mood)|tired|exhausted|stressed|overwhelmed|anxious|nervous|worried|happy|sad|bored|hungry|sick|fine|good|great|okay|busy|excited|angry|frustrated|stuck|lost|behind|drained|burned out|burnt out|swamped|annoyed|proud|relieved|calm|sleepy|cold|hot";
const MOOD = new RegExp(`^(i'?m|i am|im|i feel|i'?m feeling|feeling|so|ugh,? i'?m|ugh,? i feel)\\s+(so |really |very |a bit |kinda |pretty |super |too )?(${FEELING})( (today|right now|lately|again|tonight|this morning|this week|honestly|man|bro|about (?:it|this|that|everything|work|school|today|tomorrow)|with (?:everything|work|school|this|that)))*$`);
/** "My back is sore", "my knee hurts". */
const ACHES = /^(?:man|ugh|ow|ouch)?,? ?my (?:lower |upper |left |right )?(?:back|head|knees?|shoulders?|neck|legs?|arms?|hips?|ankles?|elbows?|wrists?|feet|foot|stomach|throat|hamstrings?|quads?|calves|chest|body|eyes?|teeth|tooth|everything) (?:is|are|hurts?|aches?|feels?)\b(?!.*\b(?:at|on|appointment)\b)(?: (?:so|really|pretty|still|a bit|kind of|kinda|super|very))?(?: (?:sore|killing me|hurting|aching|tight|stiff|bad|off|better|worse|messed up|shot|done))?(?: (?:today|again|right now|lately|this morning|so bad|bad))?$/;
/** How a day is going, and what he thinks of the app: talk, however it is put. */
const TALK = /^(?:(?:man|ugh|dude|bro|wow|oh|haha|lol),? )?(?:what a (?:day|night|week|morning|game|mess|joke)|(?:it|that|this|today|tonight|yesterday|work|life|everything)(?:'?s| is| was| has been| went)? (?:(?:so|really|very|pretty|such|just|kind of|kinda|a bit|super|too|been) )*(?:a )?(?:rough|hard|tough|long|great|good|bad|crazy|funny|hilarious|awesome|amazing|terrible|awful|fun|boring|weird|insane|wild|nuts|ridiculous|annoying|perfect|nice|cool|sweet|sad|exhausting|stressful|better|worse|fine|okay|well)(?: (?:day|night|week|one|game|time|idea|job|stuff|today|tonight))?|(?:it|that|this) (?:sucks|sucked|rocks|rocked|works|worked)|i (?:love|hate|like|can'?t stand) (?:it|this|that|you|this app|the app)|i can'?t (?:sleep|believe it|believe this|focus|do this|even|deal)|you(?:'?re| are) (?:the best|great|awesome|amazing|funny|good|smart|dumb|useless|wrong|right|killing it|a lifesaver)|you rock|good (?:bot|stuff|work|one)|nice (?:one|work|job)|love (?:it|this|that|you)|hate (?:it|this|that)|i (?:need|want) a (?:break|nap|vacation|drink|hug)|long day|rough day|big day|here we go|let'?s go|we (?:won|lost)|i'?m (?:back|here|home|up|awake)|just (?:checking|checking in|saying|kidding)|(?:just )?(?:testing|test)|are you (?:there|awake|up|okay|ok)|you (?:there|up|awake))$/;
/** "Tomorrow is going to be crazy": how a day looks from here. What is on it is on his calendar, and he did not ask. */
const DAY_TALK = /^(?:(?:man|ugh|dude|bro|wow|oh|haha|lol),? )?(?:today|tonight|tomorrow|(?:this|next) (?:week|weekend|month)|the (?:week|weekend)|(?:this |next )?(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?:'?s| is| was| will be| looks| feels| seems)(?: (?:going to|gonna) be| looking| shaping up to be)?(?: (?:so|really|very|pretty|such|just|kind of|kinda|a bit|super|too|gonna be|like))*(?: an?)? (?:(?:really|very|pretty|super|long|big|crazy|good|great) )*(?:rough|hard|tough|long|great|good|bad|crazy|fun|big|nice|weird|slow|quiet|hectic|insane|wild|nuts|brutal|awful|better|worse|fine|easy|chill|exciting|stressful|a lot|a mess|the (?:big )?day|(?:sun|mon|tues|wednes|thurs|fri|satur)day)(?: (?:one|day|week|night|already))?$/;
const REQUEST = /^(tell me|help me|summari[sz]e|explain|describe|show me|give me|walk me through|talk to me|let'?s talk|can you|could you|would you|will you|please)\b/;

/** "Give me a minute" is said to it, and asks for nothing. */
const WAIT = /^(?:hold on|hang on|(?:one|just a|give me a) (?:sec|second|minute|min|moment)|wait(?: a (?:sec|second|minute|min|moment))?|brb|be right back)$/;

/** "Don't add anything yet", "don't touch my calendar": what not to do, so nothing is done. It was saved as a task by that name. */
const HOLD_OFF = /^(?:(?:no|wait|hold on|hold up|hang on|actually|oh|ok|okay|hey|please),? )*(?:please )?(?:don'?t|do not) (?:you )?(?:add|save|keep|log|put|file|do|make|create|schedule|track|record|write|send|change|move|touch|delete|remove|cancel|mess with)(?: down)? (?:(?:anything|nothing|any of (?:it|that|those|this|them)|any (?:tasks?|events?|notes?|reminders?|changes?)|it|that|this|those|these|them)(?: (?:to|on|in|from) (?:my|the) (?:calendar|schedule|list|tasks|to-?do list|notes))?|(?:my|the) (?:calendar|schedule|list|tasks|to-?do list|notes))(?: (?:yet|now|right now|for now|please|just yet|until i (?:say|tell you)(?: so)?|for me))*$/;

/** "Never mind, I'll do it myself", "I got it": he has it, and there is nothing to write down. It was kept as a thing to know about him. */
const HIS_OWN = /^(?:(?:no|never ?mind|nah|actually|ok|okay|wait|you know what|it's (?:ok|okay|fine|good|all good)|all good|forget it|don't worry(?: about it)?)[,.\s]+)*(?:(?:i'?ll|i will|i can|let me|i'm (?:going to|gonna)|imma|i'm on)(?: just)?(?: (?:do|handle|take care of|figure|sort|deal with|manage|get to))? (?:it|that|this)(?: (?:out|myself|instead|on my own|later|then|now))*|i(?:'ve)?(?: already)? got (?:it|this|that)(?: (?:covered|handled))?)$/;

/** "Keep my tasks", "leave my list alone", "don't get rid of my whole list", with nothing up to answer: it all stays, and nothing new is made. It was kept as a
 *  task called Keep My Tasks (27 December 2026). */
const ALL_MINE = "(?:it|that|them|those|these|everything|(?:all )?(?:of )?(?:my|the|those|these) (?:(?:whole|entire|full) )?(?:tasks?|events?|lists?|reminders?|notes?|calendar|schedule|stuff))";
const LET_BE = new RegExp(`^(?:(?:no|nah|wait|hold on|actually|oh|ok|okay|hey|please|just|so|and)[, ]+)*(?:(?:keep|leave) ${ALL_MINE}(?: (?:alone|be|there|(?:right )?where (?:it is|they are)|as (?:it is|is|they are)|how (?:it is|they are)|the way (?:it is|they are)|for now|please))*|(?:don'?t|do not) (?:get rid of|delete|remove|erase|clear|cancel|wipe|touch|lose|mess with) (?:any of )?${ALL_MINE}(?: (?:yet|now|please|for now))*)$`);
/** A word of thanks or praise with more of the same right behind it. */
const ONE_BREATH = /^(thanks(?: (?:so much|a lot|again|man|bro|dude|buddy))?|thank you(?: (?:so much|very much|again))?|thx|ty|tysm|cheers|appreciate (?:it|you|that)|nice|perfect|awesome|great|cool|sweet|amazing|excellent|love it|good (?:job|work|stuff|call)|ok|okay|yes|yeah|yep|got it|wow|oh|haha+|lol) (?=\S)(.+)$/;
const HERE: Chatter = { kind: "greeting", reply: "I'm here · Tell me anything, or ask" }, HEARD_YOU: Chatter = { kind: "ack", reply: "Got it · Nothing was saved" }, AS_IT_IS: Chatter = { kind: "ack", reply: "Left as It Is · Nothing Was Changed" };
export function readChatter(raw: string): Chatter | null {
  const t = norm(raw), said = t.replace(/[?\s]+$/, "");
  if (!t || t.length > 120 || NOBODY.test(t)) return null;
  if (THERE.test(said)) return HERE;
  // A line with a time, a date word or a number in it is a thing to do or remember, not talk.
  if (/\d/.test(t)) return null;
  // "Thx that's perfect", "thanks you're the best", "perfect thank you so much": the same, said in one breath.
  const breath = ONE_BREATH.exec(said), rest = breath && readChatter(breath[2]!);
  if (rest && rest.kind !== "request") return /^(?:th|ty|tysm|cheers|appreciate)/.test(breath![1]!) || rest.kind === "thanks" ? { kind: "thanks", reply: "Anytime" } : rest;
  // "Awesome, thank you" is thanks, and "ok bye" is goodbye: what stands in front of it is only a sound.
  for (const s of new Set([said, pastSounds(said)])) {
    if (!s) break;
    if (OLD_THANKS.test(s) || THANKS.test(s)) return { kind: "thanks", reply: "Anytime" };
    if (NIGHT.test(s)) return { kind: "greeting", reply: "Good night" };
    if (BYE.test(s)) return { kind: "greeting", reply: "Talk soon" };
    if (GREETING.test(s)) return { kind: "greeting", reply: "Hi · Ask, tell or paste, and I'll help" };
    if (LEAVE_IT.test(s) || LET_BE.test(s)) return AS_IT_IS;
    if (ACK.test(s) || WAIT.test(s) || HOLD_OFF.test(s) || HEARD_IT.test(s) || HIS_OWN.test(s)) return HEARD_YOU;
    if (MOOD.test(s) || TALK.test(s) || DAY_TALK.test(s) || ACHES.test(s)) return { kind: "mood" };
  }
  if (smallTalk(said)) return { kind: "mood" };
  // "Thanks, you're the best", "wow, that's crazy", "ok cool, sounds good": several said at once, and a thing in none of them.
  const bits = said.split(/\s*[,.;:!?\u2013-\u2015]+\s+|\s+(?:and|but)\s+/).filter(Boolean);
  if (bits.length > 1 && bits.length < 7) {
    const each = bits.map(readChatter);
    if (each.every((c) => c && c.kind !== "request")) return each.find((c) => c!.kind === "thanks") ?? each.find((c) => c!.kind === "mood") ?? each.find((c) => c!.kind === "greeting") ?? HEARD_YOU;
  }
  if (REQUEST.test(t)) return { kind: "request" };
  return null;
}
