// WHAT HE SAYS TO THE CARD THAT IS UP IS HIS ANSWER TO IT (Dave, 26 December 2026: "it's like if I asked you to do it why doesn't it feel like that?", and
// the order that every thing here "works spoken exactly as typed"). "Delete This Task?" and he says "yes"; "Just This One or Every One?" and he says "every
// one"; a suggestion, and he says "not now". The card is still what is agreed to: it was in front of him when he began the line, it says exactly what will
// happen, and only words that are nothing but an answer to it are one. Everything else he says is said for itself, and the card stays where it is.
//
// A bare "yes" is his only over a card with one thing to say yes to. Pure.
import { actOf, type Ask } from "./ask";
import { wantsDone } from "./alsoHeard";
import { readChatter } from "./chatter";
import { readNeverMind } from "./readLine";
import { pointsAt } from "./pointing";
import type { ProposalContent } from "./tools/proposals";

export type SaidToCard =
  | { yes: true }
  | { no: true }
  /** One of a choice's options, by its name or its place. */
  | { pick: string }
  /** A suggestion waved off, and why. */
  | { why: "fine" | "stop" }
  /** A yes to a card with more than one thing to say yes to: it is asked again, and nothing is taken for granted. */
  | { which: true }
  /** "Hold on": nothing is done with it, and it stays where it is. */
  | { wait: true };

const plain = (s: string) => s.trim().toLowerCase().replace(/[\u2019\u2018]/g, "'").replace(/[.!?]+$/, "").replace(/\s+/g, " ").replace(/^(?:(?:um+|uh+|oh|well|so|hey|hmm+|haigen|jarvis),?\s+)+/, "").trim();
const LEAD = "(?:(?:ok|okay|k|yes|yeah|yep|yup|yea|ya|sure|please|alright|all right|cool|great|perfect|right|and|then|just|now|go ahead(?: and)?),?\\s+)*", TAIL = "(?:,?\\s+(?:please|thanks|thank you|now|then|for me|haigen|jarvis))*";
const YES = new RegExp(`^${LEAD}(?:yes|yeah|yep|yup|yea|ya|yes sir|sure|sure thing|ok|okay|k|absolutely|definitely|for sure|of course|correct|exactly|confirm(?:ed)?|approved?|i approve|go|go ahead|go for it|do (?:it|that|this|so)|let's do (?:it|that)|make it happen|please do|please|i do|that(?:'s| is| works| would be)?(?: (?:right|correct|fine|good|great|perfect|it|the one))?|works for me|sounds (?:good|great|right)|looks (?:good|great|right)|all good|perfect|great|do them(?: all)?|yes to (?:all|both)(?: of (?:them|those))?)${TAIL}$`);
const NOT_A_YES = /^(?:that|please|it)$/;
/** "Not now" and its cousins. "Never mind" and "no" are read where they always were. */
/** "Wait, no, don't do that, I changed my mind, just leave them all there", "keep my tasks, I don't want to delete them": every piece of it says to leave
 *  things as they are, or says nothing. One piece that says something else and it is a line of its own. */
const UNSAID = /^(?:no|nah|nope|wait|hold on|hold up|hang on|stop|(?:w(?:hoa|oah)\s*)+|easy|actually|oh|ok|okay|just|please|you know what|sorry|my bad|for now|on second thought|never ?mind|jk|i(?:'m| am| was)? (?:just |only )?(?:kidding|joking|messing around|venting|talking out loud|thinking out loud|saying|frustrated)|not (?:for real|really|seriously))$/;
const AS_THEY_ARE = "(?: (?:all|both|alone|there|here|for now|right there|on (?:there|it|my list|the list|my calendar)|in there|(?:right )?where (?:it|they) (?:is|are)|as (?:is|it is|they are)|how (?:it|they) (?:is|are)|the way (?:it|they) (?:is|are)))*", OF_THEM = "(?:it|that|this|them|em|'em|those|these|everything|anything|(?:any|every (?:last |single )?one|all|each) of (?:it|that|them|those)|(?:all )?(?:of )?(?:my|the|that|this|those|these) (?:(?:whole|entire|full) )?(?:tasks?|events?|lists?|reminders?|notes?|calendar|schedule|stuff|things?|ones?))";
const LEAVES = new RegExp(`^(?:(?:just|please|actually|no|wait|so|then) )*(?:(?:leave|keep) ${OF_THEM}${AS_THEY_ARE}|(?:don't|do not|dont)(?: (?:do|delete|remove|cancel|clear|touch|erase|wipe|get rid of|take off|change)(?: ${OF_THEM})?${AS_THEY_ARE})?|(?:i|we) (?:don't|do not|dont|didn't|did not) (?:really |actually |even )?(?:want|wanna|need|mean)(?: to| you to)?(?: (?:do|delete|remove|cancel|clear|lose|erase|wipe|get rid of)(?: ${OF_THEM})?)?|(?:i )?(?:just )?changed my mind|i (?:still )?(?:need|want) ${OF_THEM}|(?:it|that|this|everything|(?:all )?(?:of )?(?:my|the) (?:whole )?(?:list|lists|tasks|stuff|calendar|schedule|things)|they|those) (?:all )?(?:stays?|(?:can|should|needs? to|has to|have to) stay)(?: (?:put|there|here|on (?:there|it)|right|exactly|where (?:it|they) (?:is|are)|as (?:it is|is|they are)))*|(?:i )?(?:don't|do not|didn't|did not) (?:really |actually )?mean (?:it|that|to)(?: (?:like that|for real))?|i(?:'m| am)? (?:keeping|gonna keep|going to keep|want to keep|wanna keep) ${OF_THEM})$`);
const BARE_THEM = new RegExp(`^(?:all|${OF_THEM})$`), CARD_ORDER = /\b(?:delete|remove|cancel|clear|erase|wipe|get rid|take|yes|yeah|do|except|but|only|just|first|second|third|last|one|two|rest|others?|move|change|approve|send|add|save|put)\b/;
const leavesIt = (t: string): boolean => {
  const bits = t.replace(/\b(?:cause|because|cuz)\b/g, ",").split(/\s*[,.;!]+\s*|\s+(?:and|so|but)\s+|\s+(?=(?:i|we) (?:just )?changed\b|i (?:still )?(?:need|want) (?:every|all|each|them|those|it)\b|i (?:didn't|did not|don't) mean\b|i(?:'m| was| am) (?:just |only )?(?:talking|kidding|joking|thinking|messing|venting)\b|(?:all )?(?:my|the) (?:whole )?(?:list|lists|tasks|stuff|calendar|schedule|things) (?:all )?stays?\b|(?:just |please )*(?:leave|keep)\b)|(?<!\b(?:i|we|really|actually|even|just|please))\s+(?=(?:don't|do not|dont) \S)|(?<=^(?:.* )?(?:no|wait|hold on|nah|nope|actually|stop|whoa|woah|my mind))\s+(?=\S)/).map((b) => b.trim()).filter(Boolean);
  // One piece may be only how it felt ("oh man, that about gave me a heart attack"): it asks for nothing, and what is left says to leave them.
  const more = bits.filter((b) => !UNSAID.test(b) && !LEAVES.test(b) && !BARE_THEM.test(b));
  return bits.length > 0 && bits.length < 11 && bits.some((b) => LEAVES.test(b)) && (!more.length || (more.length === 1 && !/\d/.test(more[0]!) && !wantsDone(more[0]!) && !CARD_ORDER.test(more[0]!)));
};
const LATER = /^(?:(?:no|nah|nope|ok|okay|eh|uh|oh|wait|actually|just|maybe),?\s+)*(?:nah|not (?:now|right now|yet|today|tonight|this time|at the moment)|(?:maybe |some other time|another time|another day)?later(?: on)?|some other time|another (?:time|day)|skip (?:it|that|this)|pass|no thanks|no thank you|i'm (?:good|ok|okay|all set)|(?:leave|keep) (?:it|that|this|them|those|these|everything|them all|all of (?:it|them|those))(?: (?:all|both|alone|for now|there|here|as (?:it |they )?(?:is|are)|how (?:it|they) (?:is|are)|where (?:it|they) (?:is|are)))*|(?:i )?(?:changed my mind|take (?:it|that) back|(?:didn't|did not) mean (?:it|that|to (?:do|say) (?:it|that)))|not (?:interested|necessary)|don't (?:bother|worry about it))$/;
const WAIT = /^(?:(?:ok|okay|um+|uh+|wait|no),?\s+)*(?:hold on|hold up|hang on|wait(?: a (?:sec|second|minute|min|moment))?|(?:one|just a|give me a) (?:sec|second|minute|min|moment)|let me (?:think|check|see)(?: about (?:it|that))?|(?:i'm )?not sure(?: yet)?|i don't know(?: yet)?|idk|i'll think about it|thinking)$/;
const FINE = /^(?:(?:no|nah|ok|okay|yeah|yes),?\s+)*(?:(?:it|that|they)(?:'s|'re| is| are)? (?:both |all )?(?:fine|ok|okay|good|all right|alright)(?: (?:as (?:it|they) (?:is|are)|like that|the way (?:it|they) (?:is|are)))?|i know(?: about (?:it|that|them))?|i(?:'m| am) aware|both (?:are )?fine|leave (?:it|them) (?:both|how (?:it|they) (?:is|are)))$/;
const STOP = /\b(?:stop|quit|don't|do not|no more|never)\b.*\b(?:suggest(?:ing|ions?)?|remind(?:ing|ers?)?(?: me)? (?:about|of)|bring(?:ing)? (?:this|that|these|those|it) up|tell(?:ing)? me (?:about )?(?:this|that|these|those|it)|show(?:ing)? me (?:this|that|these|those)|ask(?:ing)? (?:me )?(?:about )?(?:this|that|these|those|it))\b/;

/** What each kind of change is called by somebody saying yes to it. */
const VERB: Partial<Record<ProposalContent["kind"], string>> = {
  delete_tasks: "delete|remove|erase|get rid of|take|drop|clear", delete_record: "delete|remove|erase|forget|get rid of|take|drop", cancel_events: "cancel|call|delete|remove|take|drop", move_event: "move|change|push|switch|reschedule",
  update_task: "move|change|mark|finish|complete|push|do", save: "save|add|put|schedule|book|log|keep|remember", create_task: "save|add|put|make", create_record: "save|add|make|create|start", add_sub: "save|add", track: "track|save|add|watch",
  draft_message: "send|text|email|open|write|message", revoke_decision: "revoke|drop|undo|take", pay_bill: "pay|mark", edit: "change|move|save|fix|update|make", correct: "change|fix|save|update", log_set: "log|save|add", remember: "remember|save|keep|change", protect: "keep|save|block|add", set_budget: "set|save|change", set_balance: "set|save|change", capture_decision: "save|log|keep", add_to_note: "add|save|put", log_metric: "log|save|add",
};
const THING = "(?:it|that|them|this|these|those|him|her|(?:(?:the|that|this|those|these) )?(?:task|reminder|event|note|bill|text|email|message|both|all of (?:it|them))s?|both|all(?: of (?:it|them))?)(?: (?:off|out|up|down|away|in|on|back|paid|done))?";

/** Words that carry an option's meaning: the rest is how people say one. */
const SMALL = new Set("i it its it's the that that's thats a an please ok okay yes yeah yep just only one ones already to on for me do go with lets let's at and is are be them they they're put of in my choose pick want i'd i'll like would option number".split(" "));
const content = (s: string) => plain(s).replace(/[^\p{L}\p{N}:'$]+/gu, " ").split(" ").filter((w) => w && !SMALL.has(w));
/** The two ways to change a repeat, however he says which. */
const THIS_ONE = /^(?:just |only )*(?:(?:this|that|the) (?:one|time|week|once)|(?:for )?(?:today|tonight|tomorrow|this week|next week|(?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?:'s)?(?: one)?|once|one time|the one)$/;
const EVERY_ONE = /^(?:every ?one|every (?:time|week|day|month|single one)|all|all of them|all of those|them all|each one|each time|the whole (?:series|thing)|always|for good|from now on|permanently|going forward|(?:all )?the rest(?: too)?)$/;

/** Whose it is to do, and where it goes, however he says it: his own list, his agents, or his calendar (`either`, oneThing.ts). */
const DOES = "(?:do|handle|take care of|find|book|order|get|figure|deal with|look into|look|make|sort)";
const WHOSE: readonly (readonly [string, RegExp])[] = [
  ["event", /^(?:(?:just )?(?:put|add|stick|throw|get|save) (?:it|that|this) (?:down )?(?:on|to|in|into|onto) )?(?:(?:my|the) )?(?:calendar|schedule)$|^(?:schedule|calendar) (?:it|that|this)$|^(?:it's )?an event$/],
  ["task", new RegExp(`^(?:(?:just )?(?:put|add|stick|throw|get|save|keep|leave) (?:it|that|this) (?:down )?(?:on|to|in|into|onto|as) )?(?:(?:my|the|a) )?(?:own )?(?:list|tasks?|task list|to-?\\s?dos?|to-?\\s?do list|inbox)$|^(?:no,? )?(?:i'll|i will|i can|i'm going to|i'm gonna|i got|i've got|let me|i'd rather)(?: just)? (?:${DOES}\\b.*|it|this|that)$|^(?:me|myself|mine)$`)],
  ["team", new RegExp(`^(?:(?:the|my|your) )?(?:team|agents?|assistants?)$|^you(?: guys| all)?$|^(?:you|alfred|they|the team|someone|somebody)(?: guys| all)?(?: can| should| could|'ll| will)? ${DOES}\\b.*$|^(?:have|let|get|tell|ask) (?:them|alfred|the team|the agents|somebody|someone|you)(?: to)?(?: ${DOES}\\b.*)?$|^(?:hand|pass|send|give) (?:it|that|this) (?:off|over|on|to (?:them|alfred|the team|the agents|you)|off to (?:them|alfred|the team|the agents))$|^${DOES} (?:it|that|one|some) for me$|^(?:them|alfred)$`)],
];

function option(a: Ask, t: string): string | null {
  const list = a.options ?? [], has = (key: string) => list.some((o) => o.key === key);
  if (has("team") && has("task")) { const who = WHOSE.find(([key, says]) => has(key) && says.test(t)); if (who) return who[0]; }
  if (has("one") && has("all")) { const bare = t.replace(/^(?:(?:yes|yeah|ok|okay|no|do|change|move|make it),?\s+)+/, "").replace(/\s+please$/, ""); if (THIS_ONE.test(bare)) return "one"; if (EVERY_ONE.test(bare)) return "all"; }
  // "Clear out my reminders" asks which, and he says "the old ones" or "all of them" (reminderPile.ts).
  if (has("show") && (has("old") || has("all"))) { const said = t.replace(/^(?:(?:just|only|yes|yeah|ok|okay|no|delete|clear(?: out)?|remove|get rid of|erase),?\s+)+/, "").replace(/\s+(?:please|out)$/, ""); if (has("old") && /^(?:(?:just|only|all) )*(?:the |my |of the )*(?:\d{1,3} )?old(?:er)?(?: ones| reminders| stuff)?$/.test(said)) return "old"; if (has("all") && /^(?:all(?: of (?:it|them))?|them all|every(?:thing| ?one| single one)|the whole (?:thing|lot)|all my reminders)$/.test(said)) return "all"; }
  const same = list.find((o) => plain(o.label) === t);
  if (same) return same.key;
  const at = pointsAt(t.replace(/^(?:the\s+)?(?:option|choice)\s+(?:number\s+)?/, "number ").replace(/^(?:i(?:'ll| will) (?:take|go with|do)|let's do|go with|do)\s+/, ""), list.length);
  if (at?.length === 1 && !/^(?:it|that|this)\b/.test(t)) return list[at[0]!]!.key;
  const said = content(t);
  if (!said.length) return null;
  const fits = list.filter((o) => { const own = content(`${o.label} ${o.sub ?? ""}`); return said.every((w) => own.includes(w)); }), byName = fits.length > 1 ? fits.filter((o) => { const own = content(o.label); return said.every((w) => own.includes(w)); }) : fits;
  return byName.length === 1 ? byName[0]!.key : null;
}

/** What this line says to that card. Null: it is about something else. */
export function saidToCard(a: Ask, raw: string): SaidToCard | null {
  const t = plain(raw);
  // A no can be a long one ("whoa, wait, no, don't do that, I was just talking out loud, all my stuff stays right where it is"). A yes is short.
  if (!t || /\n/.test(raw.trim())) return null;
  if (t.length > 90) return t.length < 200 && leavesIt(t) ? { no: true } : null;
  const c = actOf(a.act), verb = c ? VERB[c.kind] : undefined, bare = t.replace(new RegExp(TAIL + "$"), "").trim();
  // "Delete This Task?" and he says "delete it": the word is the card's own. "Cancel" by itself, over a card that asks to cancel something, could be either.
  if (a.kind === "approval" && verb && new RegExp(`^${LEAD}(?:${verb}) ${THING}$|^${LEAD}(?:approve|confirm|delete|remove|save|move|send|add|open|forget|change)$`).test(bare)) return { yes: true };
  if (a.kind === "approval" && c?.kind === "cancel_events" && c.verb === "cancel" && bare === "cancel") return { which: true };
  if (a.kind === "suggestion") {
    if (STOP.test(t)) return { why: "stop" };
    if (FINE.test(t)) return { why: "fine" };
  }
  if (WAIT.test(t)) return { wait: true };
  // "Keep it", over a card that has Keep It on it, is that button. Over one that asks to delete, it is a no.
  if (a.options?.length && /^(?:keep|leave)\b/.test(bare)) { const key = option(a, bare); if (key) return { pick: key }; }
  if (readNeverMind(raw) || LATER.test(t) || LATER.test(bare) || leavesIt(t)) return { no: true };
  if (a.kind === "suggestion") {
    if (YES.test(t) && !NOT_A_YES.test(bare)) return { yes: true };
    return null;
  }
  if (a.options?.length) { const key = option(a, bare); if (key) return { pick: key }; }
  if (!YES.test(t) || NOT_A_YES.test(bare)) return null;
  if (a.kind === "approval") return { yes: true };
  return a.options?.length === 1 ? { pick: a.options[0]!.key } : { which: true };
}

/** Why he says yes, and nothing more to do: "yes it's done", "yes I don't need it anymore". */
const REASON = /^(?:it'?s|that'?s|it is|it was|i|we|he|she|they|because|since|no need)\b.*\b(?:done|did|already|any ?more|gone|over|cancel\w*|don'?t (?:need|want)|not (?:going|doing|happening)|changed|moved on|useless|old|wrong|mistake|duplicate|twice)\b/i;
/** "Yes, but make it 7": the card is nearly right, so what it says is not what he agrees to. */
const CHANGES = /^(?:(?:just|only|please)\s+)*(?:make\s+it|say|have\s+it|change|move\s+it|at|to|on|for|with|not|it\s+should|tell\s+(?:him|her|them)|the\s+other|only|keep|leave|without|instead|\d)\b/i;
const DID_IT = /^(?:i|we)(?:['\u2019]ve|\s+have)?\s+(?:(?:just|already)\s+)?(?:did|done|finished|handled|took\s+care\s+of|taken\s+care\s+of)\s+(?:it|that|this|that\s+one)(?:\s+(?:already|yesterday|today|earlier|this\s+morning|last\s+night))?[.!]*$/i;
/** AN ANSWER WITH MORE BEHIND IT: "yes, and add buy eggs", "no, make it 7". The answer is the card's and the rest is a line of its own. "Yes, but make it 7" is
 *  not a yes to what the card says, so only the rest is read. Null: it does not start with an answer. */
export function answerAndMore(a: Ask, raw: string): { how: SaidToCard | null; rest: string } | null {
  const text = raw.trim().replace(/\s+/g, " ");
  if (/\n/.test(raw.trim()) || text.length > 600) return null;
  const w = text.split(" ");
  for (let n = Math.min(4, w.length - 2); n >= 1; n--) {
    const head = w.slice(0, n).join(" "), stop = /[,.;!:]$/.test(head), tail = w.slice(n).join(" ");
    const join = /^(and(?:\s+(?:then|also))?|then|also|plus|but(?:\s+also)?|except|only)\s+/i.exec(tail), how = saidToCard(a, head.replace(/[,;:\u2013-\u2015-]+$/, ""));
    // "No wait don't | cancel it just move it": what he says not to do is said whole, never as an order with its "don't" cut off.
    if (!how || "which" in how || "wait" in how || /\b(?:don['\u2019]?t|do\s+not|not|never)$/i.test(head)) continue;
    if ("yes" in how && REASON.test(tail)) return { how, rest: "" };
    // "No make it 8", "no delete the milk one": said without a breath, and what comes after it is an order of its own.
    if (!stop && !join && !("no" in how && /^(?:don['\u2019]?t|do\s+not|leave|never\s?mind|forget|scratch|stop|i\s+changed|make|move|delete|cancel|change|add|put|say|text|email|tell|remind|show|do|keep|the\s+other|(?:it|that)(?:['\u2019]?s|\s+(?:is|was))|(?:i|we)(?:['\u2019]ve)?\s+(?:did|already|finished|have|just))\b/i.test(tail))) continue;
    const rest = (join ? tail.slice(join[0].length) : tail).trim();
    if (rest.split(" ").length < 2) continue;
    // "No, I already did it", over a card that asks to delete a task: it is done, and that is what he wants kept of it.
    if ("no" in how && DID_IT.test(rest) && /\b(?:task|reminder)\b/i.test(a.title ?? "")) return { how, rest: "it's already done" };
    // "No, it's fine", "yes, that sounds good": talk behind an answer is part of the answer.
    if (readChatter(rest) && readChatter(rest)!.kind !== "request") return { how, rest: "" };
    // Said all one way is one answer: "no, leave it", "yes, delete it".
    const both = saidToCard(a, rest);
    if (both) return JSON.stringify(both) === JSON.stringify(how) ? { how, rest: "" } : null;
    return { how: join && /^(?:but$|except|only)/i.test(join[1]!) && CHANGES.test(rest) ? null : how, rest };
  }
  return null;
}
