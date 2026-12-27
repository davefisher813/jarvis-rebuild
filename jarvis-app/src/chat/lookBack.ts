// "LOOK BACK A FEW MINUTES AND ADD THE TASKS I ASKED FOR" (Dave, 26 December 2026, after the chat failed him on his phone: "For me to just tell it to
// look back a few minutes and it can't means it's not going to operate in a way that's beneficial to users. It needs a massive upgrade.").
//
// He had dictated tasks, a card cut in, two of his lines got "I didn't get an answer back", and when he told it to look back and add them it said it
// could not see any, in that same conversation. So this is read in code, with the AI on or off: his own lines in the stretch he names, what became of
// each (saidBefore.ts), and the ones nothing was ever made of, read again now as they were meant when he said them. What he said no to, or took back,
// stays out. What is there already is not added twice.
//
// Pure: the lines, the desk and the reader are handed in, and nothing here writes.
import type { ChatMessage } from "./ChatService";
import type { Desk } from "./desk";
import type { PlanJob } from "./asks";
import { underAsk } from "./askRow";
import { subjectOf, type ProposalContent } from "./tools/proposals";
import type { Part } from "./wholeLine";
import type { Refs } from "./oneThing";
import { actOf, askOf } from "./ask";
import { keepAs } from "./build";
import { tidyAsk } from "./eventChange";
import { readSpan } from "./askSpan";
import { onList } from "./lastDone";
import { laterOpen } from "./later";
import { dayOf, NOT_DONE, turnsOf, type Turn } from "./saidBefore";
import { looksLikeQuestion } from "./answers";
import { normalizeSpoken } from "../paste/spoken";
import { clock12 } from "../shared/clock";
import { lineCase, titleCase } from "../shared/casing";
import { weekdayShortDate } from "../shared/dateFormat";
import { meaning } from "./matching";

export interface LookBack {
  /** `add`: do what was left undone. `check`: say what was and what was not. */
  want: "add" | "check";
  /** Only what was said since then (ms), or on these days. Neither: the last day. */
  since?: number;
  from?: string;
  to?: string;
  /** The stretch in words, for an answer that found nothing in it. */
  label: string;
  /** "The task I told you about the van": only the lines that hold it. */
  about?: string;
  /** "Did you get that?": what he said last, and nothing before it. */
  last?: true;
  /** "It's not there" is said of other things too: with nothing asked for before it, it is left to the other readers. */
  soft?: true;
  /** Said to one message (quoted.ts): the line of his it belongs to, however long ago that was, and no other. */
  only?: string;
}

// ---- WHEN ----

const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, "half an": 0.5, "half a": 0.5, "a couple": 2, couple: 2, "a couple of": 2, "couple of": 2, "a few": 6, few: 6, several: 8 };
const NUM = "\\d+|a couple of|couple of|a couple|couple|a few|few|several|half an|half a|an|a|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty";
// "Check back in a few minutes" is not behind him.
const STRETCH = new RegExp(`(?:\\b(?:over|from|for|during|at|through|to)\\s+|\\b(?:in|within)\\s+(?=(?:the\\s+)?(?:last|past|previous)\\s)|(?<!\\b(?:in|within)\\s))(?:\\b(?:the|these|those|this|my|our)\\s+)?(?:\\b(?:last|past|previous)\\s+)?\\b(?<!\\b(?:in|within)\\s)(${NUM})\\s+(minutes?|mins?|hours?|hrs?)(?:\\s+(?:ago|back|before|or so|earlier))*\\b`);
const MOMENT = /(?:\b(?:in|over|from|during|within|for)\s+)?(?:\b(?:just )?(?:a|one) (?:second|sec|minute|min|moment|(?:little )?bit|(?:little )?while) (?:ago|back|earlier)|\bjust now|\b(?:the )?(?:last|past) (?:hour|minute|bit|little bit|little while)|\b(?:an|the) hour ago|\bearlier(?: today| on)?|\bbefore(?: this| now)?|\bpreviously|\bso far)\b/;
/** "In this chat", "up there": where he is looking, which is here. */
const HERE = /\b(?:(?:in|at|through|over|up|from|on) )?(?:this|our|the) (?:whole |entire )?(?:chat|conversation|thread|convo|messages?)(?: history)?\b|\b(?:up )?above\b|\bup (?:there|here)\b/g;
/** A few minutes is how it feels to him. It is given room, because a thing left out is worse than one line more read. */
function stretchOf(t: string, today: string, now: Date): { rest: string; when: Pick<LookBack, "since" | "from" | "to" | "label"> } {
  const back = (mins: number, label: string) => ({ since: now.getTime() - mins * 60_000, label });
  const cut = (what: string) => t.replace(what, " ").replace(HERE, " ").replace(/\s+/g, " ").trim();
  const s = STRETCH.exec(t);
  if (s) {
    const n = COUNT[s[1]!] ?? Number(s[1]), hour = /^h/.test(s[2]!), loose = /few|couple|several/.test(s[1]!), mins = hour ? n * 60 : n;
    return { rest: cut(s[0]), when: back(loose && !hour ? 30 : loose ? mins + 60 : Math.max(mins * 1.25, mins + 5), loose ? `The Last Few ${hour ? "Hours" : "Minutes"}` : `The Last ${n === 0.5 ? "Half Hour" : n === 1 ? (hour ? "Hour" : "Minute") : `${n} ${hour ? "Hours" : "Minutes"}`}`) };
  }
  const m = MOMENT.exec(t);
  if (m && /hour/.test(m[0])) return { rest: cut(m[0]), when: back(80, "The Last Hour") };
  if (m && /\b(?:second|sec|minute|min|moment|just now)\b/.test(m[0])) return { rest: cut(m[0]), when: back(30, "The Last Few Minutes") };
  const day = /\b(?:(?:from|on|since|for|in)\s+)?(?:(?:earlier\s+)?(?:today|tonight|this (?:morning|afternoon|evening))|yesterday(?: (?:morning|afternoon|evening|night))?|last night|(?:last |on |this )?(?:sun|mon|tues|wednes|thurs|fri|satur)day(?: (?:morning|afternoon|evening|night))?|(?:this|last) week|the other day)\b/.exec(t);
  if (day) {
    if (/other day/.test(day[0])) return { rest: cut(day[0]), when: { since: now.getTime() - 5 * 86_400_000, label: "The Last Few Days" } };
    const span = readSpan(/last night/.test(day[0]) ? "yesterday" : day[0], today, { past: true });
    if (span) return { rest: cut(day[0]), when: { from: span.from, to: /last night|yesterday/.test(day[0]) ? today : span.to, label: span.label } };
  }
  return { rest: m ? cut(m[0]) : cut("\u0000"), when: { since: now.getTime() - 86_400_000, label: "The Last Day" } };
}

// ---- WHAT HE ASKS OF IT ----

const LEAD = "^(?:(?:please|just|now|then|so|ok|okay|hey|yeah|yes|no|well|and|can you|could you|will you|would you|i need you to|i want you to|go ahead and|make sure (?:you|to))\\s+)*";
const ADD = "(?:add|save|put|get|grab|pull|make|log|create|catch|do|finish|file|enter|record|include|write|set|schedule|re-?add|redo)";
const LOOK = "(?:(?:look|go|scroll|check|read|search|think|listen) (?:all the way )?back(?: up)?|scroll up|look (?:up|over|through)(?= |$)|go (?:over|through)(?= |$))";
const I = "(?:i|we)", HAD = "(?:(?:just|already|had|have|was|were|been|kept|keep|clearly|literally|specifically|originally)\\s+)*";
const TOLD = `${HAD}(?:ask(?:ed|ing)?|told|tell|telling|said|say|saying|gave|give|giving|sent|send|mention(?:ed)?|listed|named|dictated|wanted|typed|requested|rattled|talked|entered|needed)(?:\\s+(?:you|it|to you|off|out|about))*(?:\\s+(?:for|to|to (?:add|save|do|put|put in|put down|remember|log|keep|write down|schedule|make|create|set|do for me)|added|saved|done|in|down|on (?:my|the) (?:list|calendar)))*`;
const SAID = `(?:(?:that|which|what)\\s+)?${I}\\s+${TOLD}`;
const MANY = "(?:(?:all|each|every|any|both|some|most|half|the rest|rest|a few|a couple|\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\s+(?:of\\s+)?)*";
const DET = "(?:(?:the|those|these|them|my|that|this|your)\\s+)?", WHICH = "(?:(?:other|missing|last|first|same|new|remaining|\\d+|two|three|four|five|six|seven|eight|nine|ten)\\s+)*";
const NOUN = "(?:tasks?|to[- ]?dos?|things?|stuff|items?|reminders?|events?|appointments?|notes?|ones?)";
const THING = `${MANY}${DET}${WHICH}(?:${NOUN}|everything|anything|all|list|rest|them|those|these|it|that|some|one|a few|a couple|a lot|a bunch|half|most|both|\\d+)(?:\\s+and\\s+(?:the\\s+)?${NOUN})?`;
const ABOUT = "(?:\\s+(?:about|regarding|with|for)\\s+(?:the\\s+|my\\s+)?(?<about>(?!(?:me|you|it|that|this)\\b)[a-z0-9' ]+?))?";
const TAIL = "(?:\\s+(?:please|again|now|too|also|then|for me|for real|this time|(?:to|on|onto|in|into) (?:my|the) (?:list|tasks?|task list|to-?do list|calendar|schedule|notes)|if you (?:missed|didn't get|haven't(?: already)?|have not) ?(?:them|it|any)?|that you (?:missed|didn't)))*$";
const MISSED = "(?:miss(?:ed)?|skip(?:ped)?|forg[eo]t(?: about)?|le(?:ft|ave) (?:out|off)|los[et]|drop(?:ped)?|ignored?|(?:didn't|did not|haven't|have not|hadn't|don't have|never) ?(?:even |actually |ever )?(?:add(?:ed)?|save(?:d)?|get|got|catch|caught|do|did|done|log(?:ged)?|put(?: in| down)?|make|made|take|took|keep|kept|record(?:ed)?|write down|wrote down|include(?:d)?|heard?)?)";
const LOST = "(?:(?:didn't|did not|not|never|don't|haven't) (?:get |got |even |actually )*(?:save|saved|go through|went through|added|make it|made it|work|worked|show up|showed up|go in|went in|stick|register|registered|recorded|logged)|got (?:lost|missed|skipped|dropped|cut off)|(?:is|are|was|were) (?:missing|lost|not there|not saved|not added))";

const re = (body: string) => new RegExp(LEAD + body, "i");
/** Each is an order to go back over what he said and do it. */
const ADDS: readonly RegExp[] = [
  re(`${LOOK}(?<mid>.*?)(?:\\s*,\\s*|\\s+)(?:and|then|to|&|and then)\\s+(?:(?:please|just|then|also)\\s+)*${ADD}(?:\\s+(?:in|down|up|me))*(?:\\s+(?:${THING}(?:\\s+${SAID})?|what(?:ever)?\\s+${I}\\s+${TOLD}|(?:the|what)\\s+(?:ones?\\s+)?(?:you|it)\\s+${MISSED})${ABOUT})?${TAIL}`),
  re(`${ADD}(?:\\s+(?:in|down|up|me))*\\s+${THING}\\s+${SAID}${ABOUT}${TAIL}`),
  re(`${ADD}(?:\\s+(?:in|down|up|me))*\\s+(?:what(?:ever)?|everything|all)\\s+(?:that\\s+)?${I}\\s+${TOLD}${ABOUT}${TAIL}`),
  re(`${ADD}(?:\\s+(?:in|down|up|me))*\\s+(?:what(?:ever)?|${THING})\\s+(?:(?:that|which)\\s+)?(?:(?:you|it|we|haigen|jarvis)\\s+${MISSED}|${LOST})${TAIL}`),
  re(`${ADD}\\s+(?:in\\s+)?(?:all\\s+)?(?:the\\s+)?(?:missing|missed|unsaved|lost)\\s+(?:ones?|${NOUN})${TAIL}`),
  re(`(?:(?:but|wait|bro|dude|man|ugh)\\s+)*(?:you|it|haigen|jarvis|the (?:app|chat))\\s+(?:(?:just|still|totally|completely|actually|also|only)\\s+)*${MISSED}(?:\\s+(?:down|in))?\\s+(?:${THING}|what)(?:\\s+${SAID.replace("(?:(?:that|which|what)\\s+)?", "(?:(?:that|which|what)\\s+)?")})?${ABOUT}${TAIL}`),
  re(`(?:(?:but|wait|bro|dude|man|ugh)\\s+)*${THING}(?:\\s+${SAID})?\\s+${LOST}${TAIL}`),
  re(`(?:try|retry)\\s+(?:to\\s+)?(?:adding|saving|add|save|doing|do)\\s+${THING}(?:\\s+${SAID})?${TAIL}`),
];
/** Told it is missing, with nothing said about adding it: the same order. */
const GONE = "(?:(?:still|just|even|really|actually)\\s+)*(?:not|isn't|aren't|wasn't|weren't|ain't)\\s+(?:(?:even|actually|showing(?: up)?|really)\\s*)*(?:there|here|saved|added|in there|on there|showing(?: up)?|(?:on|in) (?:my|the) (?:list|lists|tasks?|task list|to-?do list|calendar|schedule|notes|app))", SOFT_LEAD = "(?:(?:but|wait|bro|dude|man|ugh|hey|no|nope|well)\\s+)*";
const SOFT: readonly RegExp[] = [
  re(`${SOFT_LEAD}(?:nothing|none of (?:it|that|this|them|those|these|(?:the|my) ${NOUN}))\\s+(?:(?:was|were|is|are|has|have|been|got|ever|even|actually)\\s+)*(?:saved?|added|there|in there|on there|went through|gone through|go through|went in|worked|stuck|showed up|made it|registered|recorded|logged|(?:on|in) (?:my|the) (?:list|calendar|schedule|tasks|app))${TAIL}`),
  re(`${SOFT_LEAD}(?:${THING}|(?:it|that|they|those|these)(?:'s|'re)?)\\s+(?:(?:is|are|was|were)\\s+)?${GONE}${TAIL}`),
  re(`${SOFT_LEAD}(?:it|that|they|those|these|${THING})\\s+(?:isn't|aren't|wasn't|weren't|ain't)\\s+(?:(?:even|actually|really)\\s+)*(?:there|here|saved|added|in there|on there|showing(?: up)?|(?:on|in) (?:my|the) (?:list|lists|tasks?|calendar|schedule|notes|app))${TAIL}`),
];
/** Each asks what became of it. */
const CHECKS: readonly RegExp[] = [
  re(`(?:did|have|do) (?:you|it|haigen)\\s+(?:(?:actually|really|even|at least|just|all)\\s+)*(?:get|got|add(?:ed)?|save[d]?|catch|caught|do|done|log(?:ged)?|put|take|write down|wrote down|hear|heard|have|make|record(?:ed)?)(?:\\s+(?:in|down))?\\s+(?:${THING}|what)(?:\\s+${SAID})?${ABOUT}${TAIL}`),
  re(`(?:did|have|are|were|is|was) (?:${THING}|what ${I} ${TOLD})\\s+(?:(?:actually|really|even|all|get|got|been|be)\\s+)*(?:save[d]?|add(?:ed)?|go through|gone through|went through|make it|made it|work(?:ed)?|in|in there|on there|there|register(?:ed)?|logged|recorded)${TAIL}`),
  re(`what(?:'s| is| was| all)?\\s*(?:did|didn't|have|haven't)?\\s*(?:you|it|the (?:app|chat))\\s+${MISSED}${TAIL}`),
  re(`(?:what|which (?:ones?|${NOUN})|anything|something|did (?:anything|any (?:of )?(?:them|those|it|that))|is there anything(?: that)?)\\s+(?:that\\s+)?${LOST}${TAIL}`),
  re(`(?:what|which)(?:\\s+${NOUN})?\\s+(?:did|have)\\s+${I}\\s+(?:just\\s+|already\\s+)?(?:ask(?:ed)?(?: you)?(?:\\s+for)?|(?:ask(?:ed)?|tell|told|give|given|want|wanted|say|said)(?: you)?\\s+to (?:add|save|do|put|put in|put down|remember|log|keep|schedule|make|create|set|write down)(?:\\s+(?:in|down))?)${ABOUT}${TAIL}`),
  re(`(?:is|are) (?:anything|any|${THING})\\s+(?:missing|lost|left out|not (?:saved|added|there))(?:\\s+(?:from|of)\\s+what\\s+${I}\\s+${TOLD})?${TAIL}`),
  re(`did (?:you|it)\\s+(?:miss|forget|skip|lose|drop)\\s+(?:${THING})(?:\\s+${SAID})?${ABOUT}${TAIL}`),
  re(`${LOOK}(?:\\s+(?:at|over|through|on))?(?:\\s+(?:everything|all|what|the ${NOUN}|all the ${NOUN}|the stuff))?(?:\\s+(?:that\\s+)?${I}\\s+${TOLD})?${TAIL}`),
];
const WHERE: readonly RegExp[] = [
  re(`where(?:'s| is| are|'re| did)?\\s+(?:${THING})\\s+${SAID}${ABOUT}(?:\\s+go)?${TAIL}`),
  re(`where (?:did|have|are|did all)\\s+(?:they|those|these|them|all (?:of )?(?:them|those|that|my ${NOUN})|(?:my|the|those) ${NOUN})\\s+(?:go|gone|end up|went)${TAIL}`),
];
const ONLY_LAST = /^(?!.*\b(?:all|everything|any|some)\b).*\b(?:it|that)\b/;

/** Is he telling it, or asking it, to go back over what he said? */
export function readLookBack(raw: string, today: string, now: Date): LookBack | null {
  if (raw.length > 220 || /\n/.test(raw.trim())) return null;
  const t = normalizeSpoken(tidyAsk(raw)).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d"]/g, "").replace(/\bdid you guys\b/g, "did you").replace(/\s*[,;]\s*/g, " ").replace(/[?.!]+$/, "").replace(/\s+/g, " ").trim();
  const { rest, when } = stretchOf(t, today, now);
  if (WHERE.some((one) => one.test(rest))) { const m = WHERE[0]!.exec(rest), topic = m?.groups?.about?.trim(); return { want: "check", ...when, ...(topic ? { about: topic } : {}) }; }
  if (SOFT.some((one) => one.test(rest))) return { want: "add", ...when, ...(SOFT[0]!.test(rest) ? {} : { soft: true as const }), ...(when.label === "The Last Day" && ONLY_LAST.test(rest) && !/^\W*(?:\w+\s+)*?none\b/.test(rest) ? { last: true as const } : {}) };
  for (const [want, all] of [["add", ADDS], ["check", CHECKS]] as const) for (const one of all) {
    const m = one.exec(rest);
    if (!m) continue;
    const mid = m.groups?.mid?.trim() ?? "", topic = m.groups?.about?.trim() || (/\babout\s+(?:the\s+|my\s+)?([a-z0-9' ]+)$/.exec(mid)?.[1] ?? "");
    // "Look back at the camp note and add archery" is about the note.
    if (mid && !topic && !new RegExp(`^(?:at|over|through|to|in|on|for)?\\s*(?:(?:what|everything|all|${THING})(?:\\s+${SAID.replace("(?:(?:that|which|what)\\s+)?", "(?:that\\s+)?")})?)?$`, "i").test(mid)) continue;
    return { want, ...when, ...(topic ? { about: topic } : {}), ...(want === "check" && !topic && when.label === "The Last Day" && ONLY_LAST.test(rest) ? { last: true as const } : {}) };
  }
  return null;
}

// ---- WHAT BECAME OF EACH ----

export interface Back {
  /** Done and standing: what each says, when, and what it made. */
  made: { text: string; at: string; refs: Refs }[];
  /** On a card he has not answered, with his agents, or held until it can go. */
  waiting: { id: string; text: string; how: "you" | "team" | "held" }[];
  /** He said no to it, or took it back. */
  no: string[];
  /** Never made: a change that failed (its own line, tried again in place), or words nothing was ever made of. */
  failed: ChatMessage[];
  owed: { his: ChatMessage; /** Nobody ever answered it. */ unanswered: boolean }[];
  /** The last thing he said in it, whatever it was. */
  heard?: string;
}
const first = (m: ChatMessage) => m.data.text.trim().split("\n").filter(Boolean)[0] ?? "";
const LEFT = /^(?:left (?:it|them) alone|kept for later|not saved)/i;

/** His lines in that stretch, everything he said to this app in every conversation, oldest first. `now`: the id of the line that asks. */
export function backOver(all: readonly ChatMessage[], l: LookBack, now: string, today: string, at: Date): Back {
  const b: Back = { made: [], waiting: [], no: [], failed: [], owed: [] };
  const chats = new Map<string, ChatMessage[]>();
  for (const m of all) { const k = m.data.chat ?? ""; chats.set(k, [...(chats.get(k) ?? []), m]); }
  const inside = (t: Turn) => t.his.id !== now && (l.only ? t.his.id === l.only : (!l.since || Date.parse(t.his.data.ts) >= l.since) && (!l.from || dayOf(t.his) >= l.from) && (!l.to || dayOf(t.his) <= l.to));
  let turns = [...chats.values()].flatMap((c) => turnsOf(c)).filter(inside).sort((x, y) => x.his.data.ts.localeCompare(y.his.data.ts))
    // Telling it to look back is not one of the things he asked for.
    .filter((t) => !readLookBack(t.his.data.text, today, at));
  if (l.about) { const want = meaning(l.about); turns = turns.filter((t) => { const has = meaning(t.his.data.text); return want.every((w) => has.some((h) => h === w || (h.length > 3 && w.length > 3 && (h.startsWith(w) || w.startsWith(h))))); }); }
  const last = turns.at(-1)?.his.data.text.trim();
  if (last) b.heard = last;
  const held = new Set(laterOpen([...all]).map((x) => x.id));
  for (const t of l.last ? turns.slice(-1) : turns) {
    let spoken = false, asked = false, wrote = false;
    for (const m of t.after) {
      const p = m.data.provenance, a = askOf(m);
      if (!p || p.plan) continue;
      if (a) {
        asked = true;
        if (a.kind === "suggestion") continue;
        if (a.state === "done") { if (a.act || a.undo) b.made.push({ text: first(m), at: m.data.ts, refs: p.refs ?? [] }); }
        else if (a.state === "failed") b.failed.push(m);
        else if (a.state === "declined" || a.state === "undone") b.no.push(failedName(m));
        else b.waiting.push({ id: m.id, text: [a.title, ...(a.by || NAMES_IT.test(a.title) ? [] : underAsk(a) ?? [])].join(" · "), how: "you" });
      } else if (p.hand) { asked = true; b.waiting.push({ id: m.id, text: p.hand.job, how: "team" }); }
      else if (p.later && held.has(m.id)) { asked = true; if (p.later.why) b.waiting.push({ id: m.id, text: p.later.text, how: "held" }); else asked = false; }
      else if (p.kind === "action") {
        // From before the Ask card: a card that was cut off says it was left alone, and he never said no to it.
        const undone = p.operation?.state === "undone";
        if (undone) { asked = true; b.no.push(first(m)); } else if (!NOT_DONE.test(first(m))) { asked = true; b.made.push({ text: first(m), at: m.data.ts, refs: p.refs ?? [] }); } else if (!LEFT.test(first(m))) spoken = true;
      } else if (p.kind === "error") { /* It never got an answer. */ }
      else if (p.kind === "ai") wrote = true;
      else spoken = true;
    }
    // Answered from his records, or something was made of it: there is nothing left of it to do. What the AI said back made nothing.
    if (!asked && !spoken) b.owed.push({ his: t.his, unanswered: !wrote });
  }
  return b;
}

// ---- READ AGAIN ----

/** The kinds of change that put something there. Anything else he asked for (a move, a cancel, a message) may have been done since by his own hand, so
 *  it is his to say again. */
const PUTS: ReadonlySet<ProposalContent["kind"]> = new Set(["save", "create_task", "capture_decision", "track", "remember", "create_record", "add_to_note", "log_metric", "log_set", "add_sub", "protect"] as ProposalContent["kind"][]);
const plain = (s: string) => s.trim().toLowerCase().replace(/^(?:the|a|an|my)\s+/, "").replace(/[.!]+$/, "");
const nameOf = (c: ProposalContent): string => (c.kind === "save" ? c.plan.map((p) => p.title).join(", ") : c.kind === "create_task" ? c.text : "title" in c && typeof c.title === "string" ? c.title : "text" in c && typeof c.text === "string" ? c.text : "");
/** It is there already, put there since he asked by the app, by his own hand or by a second try. */
async function there(c: ProposalContent, desk: Desk, since: number): Promise<boolean> {
  const made = (d: { source?: { ts?: number } }) => (d.source?.ts ?? 0) >= since;
  const task = async (title: string, due?: string | null) => { const all = await desk.tasks(); return !!onList(title, due, all) || all.some((t) => plain(t.data.text) === plain(title) && made(t.data as never)); };
  if (c.kind === "create_task") return task(c.text, c.due);
  if (c.kind !== "save" || !c.plan.length) return false;
  for (const p of c.plan) {
    const r = p.result;
    if (p.kind === "task") { if (!await task(p.title, r?.date)) return false; continue; }
    if (p.kind === "event") { if (!(await desk.events()).some((e) => plain(e.data.title) === plain(p.title) && e.data.date === r?.date && (!r?.start || e.data.start === r.start))) return false; continue; }
    if (p.kind === "note") { if (!(await desk.notes()).some((n) => plain(n.data.title) === plain(p.title) && made(n.data as never))) return false; continue; }
    return false;
  }
  return true;
}
/** Its moment is behind him: said at five for seven, and it is nine now. */
const passed = (c: ProposalContent, today: string, now: string): boolean => {
  if (c.kind !== "save" || c.plan.length !== 1) return false;
  const p = c.plan[0]!, r = p.result;
  if (p.kind === "event") return !!r?.date && !r.recurrence && (r.until ?? r.date) < today;
  return !!r?.reminder && !!r.reminder.startDate && r.reminder.repeat?.kind === "once" && (r.reminder.startDate < today || (r.reminder.startDate === today && r.reminder.time <= now));
};

export interface Again {
  /** What to do now, in the order he said it. */
  parts: Part[];
  /** Asked for, and there already. */
  there: string[];
  passed: string[];
  /** Other changes he asked for that never happened, in his words. */
  changes: string[];
}
/** Every line nothing was made of, read again as he meant it when he said it. `read`: his line on the day and at the time he said it. */
export async function readAgain(owed: Back["owed"], desk: Desk, read: (m: ChatMessage) => Promise<Part[]>): Promise<Again> {
  const out: Again = { parts: [], there: [], passed: [], changes: [] }, seen = new Map<string, { part: Part; due: boolean }>();
  for (const { his, unanswered } of owed) {
    const since = Date.parse(his.data.ts), own = !his.data.pasted;
    for (const part of await read(his)) {
      // "Order trophies" may be his to do or somebody's to do for him. He has just said it is one of his tasks.
      const mine = part.read.kind === "choose" && part.read.options.some((o) => o.key === "team") ? actOf(part.read.options.find((o) => o.key === "task" || o.key === "event")?.act) : null;
      const r: Part["read"] = mine ? { kind: "do", jobs: [{ content: mine, own }] } : part.read;
      if (r.kind === "do") {
        const keep: PlanJob[] = [];
        for (const j of r.jobs) {
          const c = j.content, name = nameOf(c);
          if (!PUTS.has(c.kind)) { out.changes.push(part.text); continue; }
          if (await there(c, desk, since)) { out.there.push(name); continue; }
          if (passed(c, desk.today, desk.now)) { out.passed.push(name); continue; }
          // Said three times because nobody answered: it is one thing, and the fullest way he put it is the one.
          const k = `${c.kind}:${plain(name)}`, due = c.kind === "create_task" ? !!c.due : c.kind === "save" ? !!c.plan[0]?.result?.date : false, had = seen.get(k);
          if (had && (had.due || !due)) continue;
          if (had) out.parts.splice(out.parts.indexOf(had.part), 1);
          keep.push({ ...j, after: undefined, own });
          seen.set(k, { part, due });
        }
        if (keep.length) { const p: Part = { ...part, read: { ...r, jobs: keep } }; for (const v of seen.values()) if (v.part === part) v.part = p; out.parts.push(p); }
      } else if (r.kind === "answer") { if (r.refs?.length && !looksLikeQuestion(part.text)) out.there.push(r.refs[0]!.label); }
      else if ((r.kind === "choose" || r.kind === "question") && unanswered) out.parts.push(part);
      else if ((r.kind === "unsure" || r.kind === "unread") && unanswered && !looksLikeQuestion(part.text)) {
        // The AI reads it first. Without one, what it is is one tap, under his own words.
        const words = part.text.replace(/\s+/g, " ").trim();
        out.parts.push({ text: `At ${clock12(his.data.ts)} he said: ${part.text}`, read: { kind: "unsure", otherwise: { kind: "choose", title: `“${words.length > 80 ? words.slice(0, 79).replace(/\s+\S*$/, "") + "…" : words}”`, lines: ["Not Saved Yet"], options: keepAs(part.text), quiet: true } } });
      }
    }
  }
  return out;
}

// ---- SAID ----

const one = (n: number, a: string, many = `${a}s`) => `${n} ${n === 1 ? a : many}`;
const atWhen = (iso: string, today: string) => { const d = new Date(iso), on = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; return on === today ? clock12(iso) : `${weekdayShortDate(on)}, ${clock12(iso)}`; };
const short = (s: string, n = 90) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; };
const uniq = (list: readonly string[]) => [...new Set(list.filter(Boolean))];
/** What was left as it is, and why, under what was done. Empty when there is nothing to say. */
/** A question whose title says what it is about: "Move Piano?", "Text Marco Diaz?". The rest ("What Time?", "Delete This Task?") need the thing named. */
const NAMES_IT = /^(?:move|text|email|cancel|draft|mark|forget|revoke|log|change|add|save|did|is|are|do|does)\b(?! (?:this|these|it)\b)/i;
export function besides(b: Back, a: Again | null): string[] {
  const yours = uniq(b.waiting.filter((x) => x.how === "you").map((x) => x.text));
  const names = (list: readonly string[]) => { const all = uniq(list); return [...all.slice(0, 6).map((x) => titleCase(short(x, 60))), ...(all.length > 6 ? [`and ${all.length - 6} More`] : [])].join(", "); };
  return [
    a?.there.length ? `Already There · ${names(a.there)}` : "",
    a?.passed.length ? `Its Time Has Passed · ${names(a.passed)}` : "",
    b.no.length ? `Left Out, You Said No · ${names(b.no)}` : "",
    // A question of its own is a line of its own: several run together read as one long one.
    ...yours.slice(0, 6).map((x) => `Waiting for You · ${titleCase(short(x, 90))}`), yours.length > 6 ? `Waiting for You · ${yours.length - 6} More` : "",
    ...([["team", "With Your Team"], ["held", "Held Until It Can Go"]] as const).map(([how, words]) => (b.waiting.some((x) => x.how === how) ? `${words} · ${names(b.waiting.filter((x) => x.how === how).map((x) => x.text))}` : "")),
  ].filter(Boolean);
}
/** What he asked for, a line each, with what became of it. `missed`: how many of them were never made. */
/** "Nothing You Asked For in the Last Week", "Nothing You Asked For Today". */
export const nothingIn = (label: string): string => `Nothing You Asked For ${/^The\b/.test(label) ? `in the${label.slice(3)}` : /^\d|^(?:sun|mon|tues|wednes|thurs|fri|satur)day/i.test(label) ? `on ${label}` : label}`;
export function tallyLines(b: Back, a: Again, l: LookBack, today: string): { title: string; lines: string[]; refs: Refs; missed: number } {
  const jobs = a.parts.flatMap((p) => (p.read.kind === "do" ? p.read.jobs.map((j) => nameOf(j.content) || titleCase(p.text)) : [p.read.kind === "unsure" && p.read.otherwise?.kind === "choose" ? p.read.otherwise.title : p.text]));
  const missed = [...jobs, ...b.failed.map(failedName), ...a.changes], total = b.made.length + missed.length + b.waiting.length;
  const lines = [...b.made.slice(-8).map((m) => `${atWhen(m.at, today)} · ${short(m.text)}`), ...uniq(missed).slice(0, 8).map((x) => `Not Saved · ${short(x)}`), ...besides({ ...b }, a)];
  const n = b.made.length, title = !total && !a.there.length && !a.passed.length && !b.no.length ? nothingIn(l.label) : missed.length ? `${one(uniq(missed).length, "Thing")} Not Saved` : b.waiting.length ? (n ? lineCase(`${n} of ${total} saved`) : `${one(b.waiting.length, "Thing")} ${b.waiting.every((w) => w.how === "you") ? "Waiting for You" : b.waiting.every((w) => w.how === "team") ? "With Your Team" : "Not Saved Yet"}`) : n === 2 ? "Both Are Saved" : n > 1 ? `All ${n} Are Saved` : n ? "That Is Saved" : a.there.length ? "Everything You Asked For Is There" : "Nothing Left to Add";
  return { title, lines, refs: b.made.slice(-8).flatMap((m) => m.refs.slice(0, 1)), missed: uniq(missed).length };
}
/** A failed change of his, as it was: for the line that says what came of trying it again. */
export const failedName = (m: ChatMessage): string => { const a = askOf(m)!, c = actOf(a.act); return (c && (nameOf(c) || subjectOf(c))) || a.lines?.[0] || a.title; };
