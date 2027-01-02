// A QUESTION HE ASKS, ANSWERED FROM HIS OWN RECORDS (Dave, 26 December 2026: "HIS LIFE AS RECORDS: schedule, tasks, waiting-on, decisions, bills
// coming, priorities: answered from his real records for any day he names, in any wording, meanings tested not phrases"). Read in code, with the
// AI on, off or out of reach, so a plain question about his day never waits on it and never comes back wrong because it did.
//
// Every topic reads the same question (records/question.ts) and answers only what it is sure is its own; the rest goes on. What no topic knows
// comes back null, or "unsure" with what can honestly be said if the AI cannot be asked. Nothing here writes.
import { asOne, eachDay } from "./records/severalDays";
import { sameNight } from "../paste/when";
import type { Read } from "./oneThing";
import type { Desk } from "./desk";
import { readClock, readNextAsk } from "./readLine";
import { answered, readQuestion } from "./records/question";
import { sameAsk } from "./records/sameAsk";
import type { Elsewhere, World } from "./records/world";
import { aboutDays } from "./records/days";
import { aboutMail } from "./records/mail";
import { aboutMoney } from "./records/money";
import { aboutPeople, notTold } from "./records/people";
import { aboutWork, toDoTo, whenItIs } from "./records/work";
import { aboutAlarm, aboutPiles } from "./records/reminders";
import { aboutFlagged, aboutTheirs } from "./records/flagged";
import { known } from "./records/known";
import { aboutRest, aboutTheLast, closest, lookedUp, outside, searched } from "./records/found";
import { clocks } from "./records/clocks";
import { sum } from "./records/sums";
import { theWeather } from "./records/weather";
import { theWeek } from "./records/week";

const MONTH = /^(?:what|which) month (?:is it|are we in)(?: now| right now)?$/, YEAR = /^(?:what|which) year (?:is it|are we in)(?: now| right now)?$/;
const IS_IT = /^is (?:it|today) (?:a |already |still )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|the weekend|a weekend|weekend|a weekday|weekday)(?: today| already| yet)?$/;
/** The date, the time, the day of the week: from the phone's own clock, however he puts it. */
function theClock(w: World): Read | null {
  const now = w.desk.at, { q, raw } = w.ask, said = readClock(raw, now) ?? readClock(q, now);
  if (said) return answered([said]);
  const long = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  // Only the day itself: "rest day today" and "note: today is the big one" are things he says, and were answered with the date (1 January 2027).
  if (/\b(?:date|day(?: of the week)?)\b.*\b(?:is it|again)\b|(?:^|\b(?:the|what|which|today's)\s+)(?:date|day(?: of the week)?)(?:\s+(?:is|it is|was))?\s+today\b|\b(?:today is|today's) (?:the )?(?:date|what|which)\b|\b(?:today is|today's) the \d{1,2}(?:st|nd|rd|th)?(?: right)?$|^(?:what (?:is )?)?(?:the |today's )?(?:date|day)(?: today)?$|\bknow (?:what (?:day|the date)|the (?:date|day|time))\b/.test(q) && q.split(" ").length <= 9 && !/\b(?:due|have|my|for)\b/.test(q)) return answered([/\btime\b/.test(q) ? readClock("what time is it", now) : long]);
  if (MONTH.test(q)) return answered([now.toLocaleDateString("en-US", { month: "long", year: "numeric" })]);
  if (YEAR.test(q)) return answered([String(now.getFullYear())]);
  const d = IS_IT.exec(q);
  if (d) { const day = now.toLocaleDateString("en-US", { weekday: "long" }).toLowerCase(), off = day === "saturday" || day === "sunday", yes = /weekend/.test(d[1]!) ? off : /weekday/.test(d[1]!) ? !off : d[1] === day; return answered([`${yes ? "Yes" : "No"} · It's ${long}`]); }
  return null;
}

const HELP = /^(?:(?:please )?help me(?: please)?|i need (?:some )?help|what (?:can|do) you do(?: for me)?|what (?:can|could|should) i (?:say|ask)(?: you)?|help|how (?:do you work|does this work|do i use (?:this|you))|what are you (?:good for|able to do))$/;
const WHO = /^(?:who|what) (?:are|r) you(?: exactly| anyway)?$|^what is your name$|^introduce yourself$/;
const CAN = ["Tell me and it is done · Events, tasks, reminders, notes, what you spent, what you decided", "Ask me anything in your records · Your day, what is late, who owes you, bills, what you said before", "What I can’t do here goes to your team · The answer comes back in this chat"];

/** What he says to do about what his assistants flagged, or about who sees his day. Null: his line is about neither. */
export const theirSide = (text: string, desk: Desk, elsewhere: Elsewhere): Promise<Read | null> => aboutTheirs({ ...elsewhere, desk, ask: readQuestion(text) }, elsewhere.history);

export async function fromRecords(asked_: string, desk: Desk, elsewhere: Elsewhere): Promise<Read | null> {
  // Two days in one question are two questions (records/severalDays.ts).
  const days = eachDay(asked_);
  if (days) { const got: (Read | null)[] = []; for (const q of days.asks) got.push(await fromRecords(q, desk, elsewhere)); const all = asOne(got, days.or); if (all) return all; }
  // "Who still hasn't gotten back to me" is "who am I waiting on": the other ways of asking come here first (records/sameAsk.ts).
  const put = readQuestion(sameNight(asked_, desk.today, desk.now)), same = sameAsk(put.q), asked = same ?? asked_;
  const w: World = { ...elsewhere, desk, ask: same ? { ...readQuestion(sameNight(same, desk.today, desk.now)), asks: true } : put };
  w.closest = (words, kinds) => closest(w, words, kinds);
  const { q } = w.ask;
  if (!q) return null;
  // "Or should it be Monday?" is about what was just said, and what he should do is not in his records.
  if (/^(?:(?:or|and|so|but|then|ok|okay|hmm)[,\s]+)*(?:should|shouldn't|would|could|can) (?:it|that|this|they|those|these) (?:be|go|move|happen|wait)\b/.test(q)) return null;
  // What a thing is called, or a word means, is nobody's record: "what do you call it when a pitcher steps off" was looked for by the name of "Pitcher Steps".
  if (/^what (?:do|does|would|did) (?:you|we|they|people|coaches|one|everybody) call\b|^what is (?:it|that|this) called when\b|^what is the (?:word|name|term) (?:for|of) (?:when|a|an|it)\b/.test(q)) return null;
  if (HELP.test(q)) return answered(CAN);
  if (WHO.test(q)) return answered(["I’m HAiGEN · Your days, your lists and everything you tell me, in one conversation", ...CAN]);
  const sums = sum(q); if (sums) return { kind: "answer", text: sums.join("\n"), worked: true };
  const there = clocks(q, desk.at); if (there) return answered(there);
  const clock = theClock(w); if (clock) return clock;
  const last = await aboutTheLast(w); if (last) return last;
  // What his assistants flagged, who looked and what needs him, before a day in the line makes it a question about his calendar.
  const theirs = await aboutFlagged(w); if (theirs) return theirs;
  // "What reminders did I never do" is about why they sit, never one with those words in its name.
  const alarm = await aboutAlarm(w); if (alarm) return alarm;
  const pile = await aboutPiles(w); if (pile) return pile;
  const week = await theWeek(w); if (week) return week;
  const sky = await theWeather(w); if (sky) return sky;
  // What a thing costs may be something he told it, or a bill of his: only then is it the world's to say.
  if (/\b(?:price of|how much)\b/.test(q)) { const told = (await known(w)) ?? (/\bbill\b/.test(q) ? await aboutMoney(w) : null); if (told) return told; }
  const live = outside(w); if (live) return live;
  // "Who do I need to email" is on his list, not in his mail.
  const todo = await toDoTo(w); if (todo) return todo;
  // His next thing is asked in so few words that a list or a person's name could claim it.
  if (readNextAsk(asked)) { const d = await aboutDays({ ...w, ask: { ...w.ask, asks: true } }); if (d) return d; }
  for (const topic of [searched, known, aboutMail, aboutWork, aboutPeople, aboutMoney, aboutRest, aboutDays, whenItIs, notTold, lookedUp]) { const r = await topic(w); if (r) return r; }
  return null;
}
