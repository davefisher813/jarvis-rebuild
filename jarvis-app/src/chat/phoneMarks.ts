// WHAT THE PHONE PUT IN AND HE NEVER SAID (28 December 2026). He talks, and dictation writes a capital at the start of every sentence, a period at the end of it
// and a question mark after "can you ...". He types, and the keyboard does the first of those too. The readers were taught from lines with none of that on
// them, so "The plumber wants $200." was held where "the plumber wants $200" was saved, "Log rent $1500." was asked about as a bill, and "Practice canceled
// tomorrow." was somebody called Practice who had cancelled something. Of 2,058 lines the app knew, 45 came out another way for a capital and a period alone.
//
// So the marks come off first, before anything reads the line. A capital goes only from a word that is an everyday word and could not be the start of a
// name ("The plumber", "Log rent", "Practice Friday"); "Marco", "Best Buy" and "Elite Squad" keep theirs, because a capital is the one thing that says they
// are names. What he wants kept as he said it, or sent to somebody, keeps the marks inside it. Pure.

import { doThis } from "../paste/doThis";

const list = (s: string): string[] => s.trim().split(/\s+/);
/** Little words, and the words an order starts with: small wherever they start a sentence, whatever comes after them. */
const SMALL = new Set(list(`a about actually add after again ah all almost already alright also am an and another any anybody anyone anything anyway anyways archive are around as ask at aw awesome basically be because been before block book both bring brought but buy by call called
  can cancel cancelled canceled can't cannot change charge check clean clear close closed collect come compare complete confirm convert copy correct could count create cross cut date delete deposit did didn't do does doesn't don't done down draft draw drop dropped dude during each
  earlier earliest either email end enter erase even every everybody everyone everything except excuse exactly feed figure file fill final find finish finished first fix for forget forgot found from get gimme give go going gonna good got gotta grab great had has have haven't he he's
  help her here here's hers hey hi hide him his hit hold hook how how's if in instead invite invoice is isn't it it'll it's its jot just keep kill last later latest leave left let let's like list listen log look lose lost lot make many mark(x) maybe me measure meet message met
  might mine minus miss more most move moved much must my nah need needed never new next nice no nobody none nope not note nothing now of off oh ok okay on once one only open or order ordered other our out over paid park(x) pay pick picked ping place plan play please plus prep
  prepare print probably protect publish pull push put question quick quote raise read real really record remember remind reminder(x) remove rename repeat replace reply rerun reschedule research reset respond return reverse right ring run same save saw say schedule score scrap scratch search see
  sell send sent set she she's shoot should show shut sign since skip snooze so some somebody someone something soon sorry sort spend spent split start still stop submit such summarize sure swap switch take talk talked tell test text than thank thanks that that's that'll the their them
  then there there's these they they'll they're they've thing things think this those though through throw to today tomorrow tomorrow's today's tonight too took top toss total track transfer trash(x) try turn two um uh under understood undo unless until up update upcoming us use very wait walk want
  was wash watch water(x) we we'll we're we've well were what what'd what's whatever when when's whenever where where'd where's which while who who'd who's whose why wipe with without won't would write wrong yeah yep yes yesterday yet yo you you're your`).filter((w) => !w.endsWith("(x)")));
/** Everyday things a line starts with. The next word with a capital on it as well ("Home Depot 38", "Gym Shark") makes a name of both. */
const THINGS = new Set(list(`account address airport appointment area baby backpack bags balls banquet bank bats bathroom battery bed bill's bills birthday books boxes breakfast brakes brunch budget bus cage cages calendar camp car cash cat catcher check church class clinic closet clothes coach
  code coffee contract cooler court credit creatine dad deadline decision decisions dentist deposit desk diapers dinner dishes doctor document documents dog doors dues eggs electric electrician email emails engine equipment evening event events expense expenses fees fence field film flight flights
  flowers food football forms friday's fridge friend fundraiser furnace game games garage garbage gas gate gear gloves goal goals groceries grocery ground guests gym haircut heat helmet hitting home homework hotel house insurance internet interview inventory invoices jacket jersey jerseys keys kid kids
  kid's kitchen landlord laptop laundry lawn lawyer lease leak lesson lessons letter license light lights lineup loan lock locker logo luggage lunch mail mechanic medicine meeting meetings menu merch milk mom money month mortgage mower neighbor night noon notes office oil order's orders outfield
  package packages paint paper papers paperwork parents parking party passport password paycheck payment payments payroll pharmacy phone photos physical piano picture pictures pitcher pitching pizza planner plans plates plumber plumber's plane players playlist pool post practice practice's prescription presents priority
  printer program project projects quarterly receipt receipts recital recycling refund registration reminder reminders rent rent's report reports reservation rides roof room roster rule rules salary school score season session sessions shoes shipment shopping shower sink sleep snacks snow soccer spring staff store
  stove stuff subscription subscriptions suit summer supplies surgery task tasks tax taxes team team's tennis tickets tire tires tournament towels toys traffic trail train training trash travel tree trees trip truck truck's tryouts tuition uniform uniforms vacation van vet vet's vitamins warranty washer
  water weather website wedding weekend weight wifi window windows winter wire wood work workout workouts yard yoga`));
/** A capital that says nothing about the word in front of it: a day, a month, "I", an hour. */
const NO_NAME = /^(?:I(?:['\u2019]\w+)?|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day(?:['\u2019]s)?|January|February|March|April|May|June|July|August|September|October|November|December|AM|PM|TV|OK|DJ|ID)$/;
/** What he wants kept in his own words, or said to somebody. The sentences inside it are his. */
const KEPT = /^\s*(?:(?:hey|ok|okay|so|and|also|please|then|now|can\s+you|could\s+you|i\s+need\s+to)[,\s]+)*(?:text|tell|email|message|let|note|write|jot|remember|idea|draft|reply|say|dm|journal|make\s+(?:a\s+)?note|new\s+note|take\s+(?:a\s+)?note)\b(?!\s+me\b)|["\u201c\u201d]/i;
const ORDER = "(?:add|put|set|make|create|start|log|save|note|write|jot|track|record|remind|remember|move|push|bump|change|switch|swap|reschedule|shift|slide|update|edit|rename|cancel|delete|remove|erase|take|clear|scrap|drop|mark|check|cross|tick|finish|complete|text|tell|email|message|send|call|book|schedule|block|keep|pull|find|look|show|give|get|grab|order|buy|pay|undo|bring|snooze|skip|turn|stop|pause|resume|pin|archive|draft|read|open|help|figure|sort|plan|count|add\\s+up)";
/** Is this something he wants kept in his own words, or said to somebody? */
export const hisOwnWords = (line: string): boolean => KEPT.test(line);
/** "Can you add milk to my list?" is not asking whether it can. */
const NICELY = new RegExp(`^(?:(?:hey|hi|yo|ok|okay|so|and|also|please|haigen|jarvis|oh|um|quick(?:ly)?)[,\\s]+)*(?:can|could|would|will)\\s+(?:you|u|ya|we)\\s+(?:(?:please|just|also|maybe|quickly|real\\s+quick|go\\s+ahead\\s+and)\\s+)*${ORDER}\\b`, "i");

/** "Do laundry?", "Do yoga every morning at 6?": the phone hears a line that opens on "do" as a question. Only what people do and nobody asks about, and never
 *  where somebody follows it ("do the dishes need rinsing" asks: doThis.ts). */
const CHORE = /^do\s+(?:that|it|this|those|them)\s+(?:(?:on|at|by|this|next)\s+)*(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d)|^do\s+(?:(?:the|my|our|some|a|an|more|a\s+few|\d+|ten|twenty|thirty)\s+)*(?:(?:quick|short|long|easy|light|full|deep|minute|mile|morning|evening|kids['\u2019]?)\s+)*(?:laundry|dishes|homework|yoga|taxes|payroll|run|jog|walk|cardio|stretch(?:es|ing)?|push-?\s?ups|pull-?\s?ups|sit-?\s?ups|squats|abs|chores|vacuuming|dusting|ironing|grocer(?:y\s+run|ies)|yard\s*work|meal\s+prep|lineup|inventory|expenses|invoices|budget|workout|workouts|reading|errands|bedtime|bath\s?time|drop-?\s?off|pick-?\s?up|trash|paperwork|scouting|warm-?\s?ups?|physical\s+therapy|pt)\b/i;

/** "Do that Friday?" points at a thing and says when: nobody asks that way. */
const DO_IT_THEN = /^do\s+(?:that|it|this|those|them)\s+(?:(?:on|at|by|this|next)\s+)*(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d)[^?]*\?+$/i;
/** "The wifi password is Rockets2026!": the mark may be part of it, and is kept. */
const CODED = /\b(?:pass\s?words?|pass\s?codes?|pass\s?phrase|pin|codes?|combo|combination|log-?\s?in|user\s?name|key|serial|licen[cs]e|handle)\b.*\S!$/i;

/** "Buy milk. Eggs. Bread.", "Dinner with Kim. Friday at 7. Giannis.": he only stopped for breath, and the phone wrote a period. What says nothing by itself goes
 *  with what came before it, as it does where a comma stands there. "Gas 40. Lunch 12." are two things, and "Great. Thanks." is talk. */
const SAYS = /\b(?:i|we|you|he|she|it|they|them|that|this|there|these|those|is|are|was|were|am|be|been|has|have|had|do|did|does|done|will|would|can|could|should|not|no|nope|yes|yeah|yep|ok|okay|good|great|fine|nice|cool|awesome|perfect|right|gone|same|sorry|thanks?|thx|please|bye|goodnight|later|never|always|maybe|also|then|and|but|or|so|because|if|when|what|who|how|why|where|period|bummer|weird|whatever|anyway|again|now|instead)\b|['\u2019](?:s|m|re|ll|ve|d|t)\b/i;
const BREATH = /(?<=[\w)'\u2019])(?<!\b(?:mr|mrs|ms|dr|st|mt|jr|sr|vs|no|approx|dept|lbs?|oz|pkgs?|doz|a\.?m|p\.?m|[a-z]))\.\s+(?=\S)/i;
const WHEN_IT_IS = /^(?:(?:on|at|by|next|this)\s+)*(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)?(?:\s*(?:at|around)?\s*(?:1[0-2]|[1-9])(?::[0-5]\d)?(?:\s*[ap]\.?m\.?)?)?$/i;
const BEGINS = new RegExp(`^${ORDER}\\b`, "i");
/** "Buy milk. Eggs. And bread." */
const AND_LAST = /^and\s+(?=\S)/i;
const breaths = (t: string): string => {
  const said = /[?!;:\n\u2026]|\.\./.test(t.replace(/\d:\d/g, "")) ? [t] : t.split(new RegExp(BREATH.source, "gi"));
  return said.length > 1 && said.slice(1).every((s) => WHEN_IT_IS.test(s) || (s.split(/\s+/).length <= 3 && !/[\d,]/.test(s) && !SAYS.test(s.replace(AND_LAST, "")) && !BEGINS.test(s.replace(AND_LAST, "")))) && !SAYS.test(said[0]!.replace(/^(?:i|we)\s+(?:need|want|have|gotta)\b/i, "")) ? said.map((s, i) => (i ? s.replace(AND_LAST, "and ") : s)).join(", ") : t;
};

const A_M = /(\d)\s?([ap])\.\s?m(\.?)(?![\w'\u2019])/gi;
/** His line with the marks he did not say taken off. A line with none of them comes back as it was. */
export function unmarked(line: string, names: readonly string[] = []): string {
  if (line.length > 4000) return line;
  // "2 lbs. of chicken": a short way of writing how much, and no end of a sentence.
  let t = line.trim().replace(/(\d\s?(?:lbs?|oz|pkgs?|doz|gal|qts?|pts?|tbsp|tsp|mins?|hrs?|ct|ft))\.(?=\s+[a-z])/g, "$1");
  const his = new Set(names.flatMap((n) => n.toLowerCase().split(/\s+/))), kept = KEPT.test(t), many = /[.!?\u2026]\s+\S/.test(t.replace(/\b[ap]\.\s?m\.\s/gi, "").replace(/\b(?:mr|mrs|ms|dr|st|jr|sr|vs|no|approx|dept)\.\s/gi, ""));
  // "6 a.m." is 6 am, and the period after it ends nothing unless a new sentence begins there.
  if (!kept) t = t.replace(A_M, (_all, n: string, half: string, dot: string, at: number, all: string) => `${n} ${half.toLowerCase()}m${dot && /^\s+[A-Z]/.test(all.slice(at + _all.length)) ? "." : ""}`);
  // One period on the end of a line. "..." is a pause, and "p.m." has its own.
  if (/[^.!?\s][.!]$/.test(t) && !/\b[ap]\.\s?m\.$/i.test(t) && !(kept && many) && !CODED.test(t)) t = t.slice(0, -1).trimEnd();
  if (/\?$/.test(t) && !many && (NICELY.test(t) || DO_IT_THEN.test(t) || (CHORE.test(t) && doThis(t.replace(/\s*\?+$/, ""))))) t = t.replace(/\s*\?+$/, "");
  const small = (_all: string, before: string, word: string, at: number, whole: string): string => {
    const w = word.toLowerCase().replace(/\u2019/g, "'"), next = /^[,;:]?\s+([A-Za-z][\w'\u2019&-]*)/.exec(whole.slice(at + before.length + word.length))?.[1] ?? "";
    const name = /^[A-Z]/.test(next) && !NO_NAME.test(next) && !his.has(next.toLowerCase().replace(/['\u2019]s$/, ""));
    // "Will it rain", "will you add": asked. "Will is coming" is somebody.
    const plain = SMALL.has(w) || (THINGS.has(w) && !name) || (w === "will" && /^(?:i|you|we|it|there|the|my|that|this|they|he|she)$/i.test(next)) || (w === "mark" && /^(?:it|that|this|the|my|off|both|all|them|those|these|down|as)$/i.test(next));
    return !plain || (his.has(w) && !SMALL.has(w)) ? before + word : before + word.charAt(0).toLowerCase() + word.slice(1);
  };
  const first = /^(["\u201c(]?\s*)([A-Z][a-z]*(?:['\u2019][a-z]+)?)(?![\w'\u2019@.-]*[@\w])/, rest = /((?:[.!?\u2026]\s+|\n\s*(?:[-*\u2022]\s*)?))([A-Z][a-z]*(?:['\u2019][a-z]+)?)(?![\w'\u2019@.-]*[@\w])/g;
  t = t.replace(first, small);
  return kept ? t : breaths(t.replace(rest, small));
}
