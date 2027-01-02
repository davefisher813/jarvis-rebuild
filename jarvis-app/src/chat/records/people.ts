// WHO OWES HIM, WHO ANSWERED, WHAT HE DECIDED, WHEN HE LAST SPOKE TO SOMEBODY AND HOW TO REACH THEM, ASKED ANY WAY (Dave, 26 December 2026:
// "waiting-on, decisions ... answered from his real records"). Each answer rests on a record it opens and says where that record lives: his
// Waiting list, his mail, his calendar, his decisions. Someone's words are quoted as theirs and nothing in them is obeyed. A place that could
// not be read is said, so "no answer" is only said of what was looked at.
import type { Read, Refs } from "../oneThing";
import type { Person } from "../../people/types";
import type { WaitingItem } from "../../substrate/waiting/types";
import type { DecisionRecord } from "../../decisions/types";
import { inForce, effectiveDay } from "../../decisions/scope";
import { emailsOf, phonesOf, phoneText, primaryEmail } from "../../people/contactMethods";
import { birthdayLabel, upcomingBirthdays } from "../../people/birthdays";
import { agoLabel } from "../../people/lastContact";
import { namePatterns } from "../../people/mentions";
import { addDays } from "../../schedule/calendar";
import { lineCase, titleCase } from "../../shared/casing";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import { eachDayOf, readSpan } from "../askSpan";
import { owesAnswer, readOwes, type OwesAsk, type Side } from "../commitments";
import { namedBy } from "../matching";
import { readRule, ruleAnswer } from "../rules";
import { answered, aTopic, readQuestion, several, subjectOf } from "./question";
import { eventRef } from "./days";
import { bills } from "./money";
import { localDay, taskRef } from "./work";
import { nameWords, peopleSaid } from "./who";
import { toldAbout } from "./known";
import type { World } from "./world";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const day = (iso: string | null | undefined): string | null => { if (!iso) return null; if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso; const t = Date.parse(iso); return Number.isNaN(t) ? null : localDay(t); };
const short = (s: string, n = 140) => { const one = s.replace(/\s+/g, " ").trim(); return one.length <= n ? one : one.slice(0, n).replace(/\s+\S*$/, "") + "…"; };
const quote = (s: string) => `“${short(s)}”`;

/** Two of his people fit the name he said. His own question is asked again with the whole name in it, by one tap. */
export function whichPerson(raw: string, who: readonly Person[]): Read {
  const say = (p: Person) => { const re = namePatterns(p.data.name, p.data.aliases ?? []).find((r) => r.test(raw)); return re ? raw.replace(re, p.data.name) : `${raw} (${p.data.name})`; };
  return { kind: "choose", title: "Which One?", options: who.slice(0, 4).map((p, i) => ({ key: `p${i}`, label: p.data.name, ...(p.data.relationship || p.data.org ? { sub: titleCase((p.data.relationship ?? p.data.org)!) } : {}), say: say(p), pin: p.id })) };
}

// ---- WHO OWES WHAT ----

const OWED = /\b(?:waiting (?:on|for)|owes? me|(?:get|getting|gets|gotten|got|come|coming) back to me|outstanding|pending|(?:not|never|yet to) (?:replied|answered|responded|reply|answer|respond|get back|gotten back|got back)|follow(?:ing)? up (?:with|on)|to chase|chase (?:up|down)?|still need(?:s)? from|expecting (?:from|back)|waiting list)\b/;
const OWE = /\b(?:(?:do|did|have|am) i (?:still )?(?:owe|owing|promised?)|i (?:owe|promised)|on the hook(?: for)?|(?:do|did|am|should|have) i (?:have |need |supposed )?(?:to )?(?:get back to|reply to|call back|answer|respond to)|say i would do|said i would do|told .* i would)\b/;
const HANDLED = /\b(?:got handled|been handled|is handled|did i (?:handle|close out|get back)|got (?:answered|resolved)|who got back to me|who (?:answered|replied))\b/;
const OWES_WORDS = new RegExp(`${OWED.source}|${OWE.source}|${HANDLED.source}|\\b(?:waiting|follow|chase|supposed|need|reply|answer|still|back|list|person|people|response|responses|should|who|hook|promise[d]?|owe[sd]?|handled|owing)\\b`);

/** "Who owes me money and is late": which of them, and neither word is what it is about. */
const MONEY_ASK = /\b(?:money|cash|dollars|bucks|payments?|pay|paid|paying)\b/, LATE_ASK = /\b(?:late|overdue|past due|behind)\b/, ANYBODY = /\b(?:others?|else|any ?one|any ?body|every ?one|every ?body|some ?one|some ?body|folks|people|friends?|parents?|families)\b/;
/** What somebody owes, when it is money. */
const IN_MONEY = /\$\s?\d|\b\d+(?:\.\d{2})?\s*(?:dollars|bucks)\b|\b(?:pay(?:s|ing|ment|ments|back)?|paid|money|cash|checks?|venmo|zelle|invoices?|fees?|dues|deposit|refund|reimburse\w*|balance|rent)\b/i;
/** The door a "waiting" always opens: the All Tasks page at Waiting (chat/doors.ts, `waiting`), never the chat. */
const TRACK = { kind: "door", id: "waiting", label: "Track Something You\u2019re Waiting On" };

async function owes(w: World, side: Side, ask: OwesAsk | null): Promise<Read | null> {
  const { desk } = w, { q, raw } = w.ask, today = desk.today, people = await desk.people(), who = peopleSaid(q, people), waiting = await desk.waiting(), tasks = await desk.tasks();
  if (desk.missed.has("waiting") && side !== "owe") return answered(["Couldn’t read your Waiting list · Nothing is worked out from it"]);
  if (who.length > 1 && !waiting.some((x) => who.some((p) => x.data.contactId === p.id))) return whichPerson(raw, who);
  const off = new Set(nameWords(...who)), words = ask ? [] : subjectOf(q.replace(/^who (?:is|are) (?=.* waiting)/, ""), OWES_WORDS).filter((x) => !off.has(x) && !ANYBODY.test(x) && !LATE_ASK.test(x) && !(side === "owed" && MONEY_ASK.test(x)));
  // "Who still owes me for January" is about the thing with January in its name, wherever there is one, and no day a year from now.
  const month = /\b(?:for|from|of|about)\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b/.exec(q)?.[1], named = !!month && waiting.some((x) => x.data.status === "open" && new RegExp(`\\b${month}\\b`, "i").test(`${x.data.title} ${x.data.waitingFor}`));
  if (named && !words.includes(month!)) words.push(month!);
  const mine = (x: WaitingItem) => (!who.length || who.some((p) => x.data.contactId === p.id || namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(x.data.counterpartyDisplay)))) && (!words.length || !!namedBy(words.join(" "), `${x.data.title} ${x.data.waitingFor} ${x.data.counterpartyDisplay}`));
  const money = side === "owed" && MONEY_ASK.test(q), late = side === "owed" && LATE_ASK.test(q), day_ = (x: WaitingItem) => x.data.dueOn ?? x.data.followUpOn ?? "9999";
  const jobs = side === "owed" && w.jobs && !who.length && !words.length && !money ? await w.jobs().catch(() => null) : [], s = ask || named ? null : readSpan(q, today);
  const o: OwesAsk = ask ?? { side, from: side === "handled" && s ? s.from : null, to: s ? s.to : null, span: s ? s.label : "" };
  if (money || late) {
    // "Who owes me money and is late": the late ones, and with none of those, who does owe him.
    const all = waiting.filter((x) => x.data.status === "open" && mine(x) && (!money || IN_MONEY.test(`${x.data.title} ${x.data.waitingFor} ${x.data.said ?? ""}`))), over = late ? all.filter((x) => day_(x) < today) : all;
    const put = (rows: WaitingItem[]) => owesAnswer(o, { waiting: rows, tasks: [], jobs: late && !money ? jobs : [], people: people as never }, today), got = put(over.length ? over : all);
    const refs = got.card?.rows.map((r) => ({ kind: r.kind, id: r.id, label: r.label }));
    // "No Money Owed to You" is said of all of it. With a thing named that none of it is about, that is what is said, and a scrap of a sentence is no thing.
    if (!got.card && words.length) return aTopic(words.join(" ")) ? answered([`${money ? "No Money Owed to You" : "Nobody Is Late"} for ${titleCase(words.join(" "))}`, "From Your Waiting List"]) : null;
    if (!got.card) return answered([money ? `No Money Owed to You${who.length ? ` by ${who.map((p) => p.data.name).join(" or ")}` : ""}` : "Nobody Is Late", "From Your Waiting List"]);
    return { kind: "answer", text: late && !over.length ? `Nobody Is Late Yet\n${got.text}` : got.text, card: got.card, refs };
  }
  // WHAT HE OWES IS TWO THINGS (28 December 2026): what he promised somebody, and the bills that are not paid. "What do I owe" was told "Nothing You Owe" with
  // three bills coming. Somebody in it, by name or not, asks for the first alone.
  if (side === "owe" && !who.length && /\b(?:owe|owing)\b/.test(q) && !/^who\b/.test(q) && !ANYBODY.test(q)) {
    const mine_ = owesAnswer(o, { waiting: [], tasks: tasks.filter((t) => !words.length || !!namedBy(words.join(" "), t.data.text)), jobs: [], people: people as never }, today), b = await bills(w), due = b?.kind === "answer" ? b : null;
    if (due?.refs?.length) return { kind: "answer", text: mine_.card ? `${mine_.text}\n${due.text}` : due.text, ...(mine_.card ? { card: mine_.card } : {}), refs: [...(mine_.card?.rows.map((r) => ({ kind: r.kind, id: r.id, label: r.label })) ?? []), ...due.refs] };
    if (!mine_.card && !words.length) return answered(["Nothing You Owe", due ? due.text.split("\n")[0]! : null]);
    if (!mine_.card && b) return b;
  }
  const a = owesAnswer(o, { waiting: waiting.filter(mine), tasks: tasks.filter((t) => (!who.length || who.some((p) => t.data.personId === p.id || peopleSaid(t.data.text.toLowerCase(), [p]).length > 0)) && (!words.length || !!namedBy(words.join(" "), t.data.text))), jobs, people: people as never, }, today);
  if (!a.card && (who.length || words.length)) {
    const about = [who.length ? ` ${side === "owe" ? "to" : "from"} ${who.map((p) => p.data.name).join(" or ")}` : "", words.length ? ` About ${titleCase(words.join(" "))}` : ""].join("");
    // He is telling it, not asking: what he is waiting for is the half that was not said.
    const on = side === "owed" && !/\?\s*$/.test(w.ask.raw) && /^(?:(?:so|and|still|ok|okay)[,\s]+)*(?:i['\u2019]?m|i am|we['\u2019]?re|we are)?\s*(?:still\s+)?waiting (?:on|for)\s+(.+?)[.!]*$/i.exec(w.ask.raw.trim());
    if (!on && words.length && !aTopic(words.join(" "))) return null;
    if (on) return { kind: "question", title: `Waiting on ${titleCase(on[1]!)} for What?`, fill: `waiting on ${on[1]} for `, lines: ["Nothing saved yet"] };
    const none = answered([side === "owe" ? `Nothing You Owe${about.replace(/^ to/, "")}` : side === "handled" ? `Nothing Handled${about}` : `You’re Not Waiting on Anything${about}`, side === "owed" ? "From Your Waiting List" : null]);
    return side === "owed" ? { ...none, refs: [TRACK] } : none;
  }
  // Nothing waiting is never a dead end (Dave, 28 December 2026: "Everything should be EASY for users"): the one button opens All Tasks at Waiting, where one is added.
  return { kind: "answer", text: a.text, ...(a.card ? { card: a.card, refs: a.card.rows.map((r) => ({ kind: r.kind, id: r.id, label: r.label })) } : side === "owed" ? { refs: [TRACK] } : {}) };
}

// ---- DID ANYONE ANSWER ----

const REPLY = /\b(?:(?:did|has|have|had) (?!i\b|we\b)(?:anyone|anybody|someone|somebody|they|he|she|(?:the |my )?[a-z]+(?: [a-z]+){0,2}) (?:ever |yet |already |even )?(?:answer(?:ed)?|repl(?:y|ied)|respond(?:ed)?|g[eo]t(?:ten)? back|wr[io]te?(?:ten)? back|call(?:ed)? back|confirm(?:ed)?|weigh(?:ed)? in|say (?:anything|yes|no)|said (?:anything|yes|no))|(?:any|anything) (?:word|news|response|responses|reply|replies|answer|answers|back|update|updates)|(?:hear|heard) (?:anything )?(?:back|from)|(?:who|what) (?:answered|replied|responded|(?:did|has) (?!i\b|we\b|you\b)(?:\w+ ){1,2}(?:say|said) (?:back|about)))\b/;
async function replies(w: World): Promise<Read | null> {
  const { desk } = w, { q, raw } = w.ask, people = await desk.people(), who = peopleSaid(q, people);
  if (who.length > 1) return whichPerson(raw, who);
  const tail = /\b(?:about|on|regarding|re|with|for)\s+(?:the |my |that |our |this )?(.+)$/.exec(q.replace(/\bget back to me\b/, "")), off = new Set(nameWords(...who));
  // "Did the print shop get back to me": somebody who is not one of his contacts, named between the verb and what they did.
  const them = who.length ? "" : (/^(?:did|has|have|had) (?:the |my )?((?!anyone|anybody|someone|somebody|they|he |she |anything)[a-z]+(?: [a-z]+){0,2}?) (?:ever |yet |already |even )?(?:answer|repl|respond|g[eo]t|wr[io]t|call|confirm|say|said)/.exec(q)?.[1] ?? "");
  const topic = (tail?.[1] ?? them).replace(/\b(?:yet|thing|stuff|me|you|us|him|her|them|so far)\b/g, " ").split(/\s+/).filter((x) => x && !off.has(x)).join(" ").trim();
  if (!who.length && !topic) return /\b(?:anyone|anybody|someone|somebody|who)\b/.test(q) || /^(?:any|anything)\b/.test(q) ? owes(w, "handled", { side: "handled", from: addDays(desk.today, -14), to: desk.today, span: "in the Last Two Weeks" }) : null;
  const waiting = await desk.waiting(), about = [who[0] ? ` From ${who[0].data.name}` : "", topic ? ` ${them && !tail ? "From" : "About"} ${titleCase(topic)}` : ""].join("");
  const fits = (x: WaitingItem) => (!who.length || who.some((p) => x.data.contactId === p.id || namePatterns(p.data.name, p.data.aliases ?? []).some((re) => re.test(x.data.counterpartyDisplay)))) && (!topic || !!namedBy(topic, `${x.data.title} ${x.data.waitingFor} ${x.data.said ?? ""} ${x.data.evidence?.words ?? ""}${them ? ` ${x.data.counterpartyDisplay}` : ""}`));
  const mine = waiting.filter(fits), got = mine.filter((x) => x.data.evidence?.kind === "reply").sort((a, b) => b.data.evidence!.at.localeCompare(a.data.evidence!.at)), open = mine.filter((x) => x.data.status === "open" && x.data.evidence?.kind !== "reply");
  const ref = (x: WaitingItem): Refs[number] => ({ kind: "waiting", id: x.id, label: x.data.title });
  const mail = w.mail ? await w.mail([who[0]?.data.name, topic].filter(Boolean).join(" ")).catch(() => null) : null;
  const rows = (mail?.searched ? mail.rows : []).filter((r) => !r.provider_labels?.includes("SENT")).filter((r) => !who.length || emailsOf(who[0]!.data).some((m) => m.value.trim().toLowerCase() === r.from_address.trim().toLowerCase()) || namePatterns(who[0]!.data.name).some((re) => re.test(r.from_name))).sort((a, b) => b.internal_date.localeCompare(a.internal_date));
  const back = rows.find((r) => r.own_reply), gap = !mail?.searched ? "Your mail could not be checked" : null, blind = desk.missed.has("waiting") ? "Your Waiting list could not be read" : null;
  if (got[0]) { const e = got[0].data.evidence!; return answered([`Yes · ${e.from ?? got[0].data.counterpartyDisplay} Answered${day(e.at) ? `, ${shortDate(day(e.at)!)}` : ""}`, e.words ? quote(e.words) : null, `About ${got[0].data.waitingFor || got[0].data.title} · From Your Waiting List`], got.map(ref)); }
  if (back) return answered([`Yes · ${back.from_name || back.from_address} Wrote Back, ${shortDate(day(back.internal_date)!)}`, back.snippet ? quote(back.snippet) : null, `“${back.subject || "No Subject"}” · From Your Mail`, gap, blind], [{ kind: "thread", id: back.thread_id, label: back.subject || "No Subject" }]);
  // "What did Marco say about the roster": their own words about it are the answer, whether or not he wrote first.
  const wrote = /^what (?:did|has)\b/.test(q) ? rows[0] : undefined;
  if (wrote) return answered([`${wrote.from_name || wrote.from_address} · ${shortDate(day(wrote.internal_date)!)}, “${short(wrote.subject || "No Subject", 60)}”`, wrote.snippet ? quote(wrote.snippet) : null, "From Your Mail"], [{ kind: "thread", id: wrote.thread_id, label: wrote.subject || "No Subject" }]);
  if (topic && !open.length && !rows.length && !aTopic(topic)) return null;
  const head = `${gap || blind ? "None I Can See" : "Not Yet"} · No Answer${about}`;
  return answered([head, ...open.slice(0, 3).map((x) => `${x.data.counterpartyDisplay} · ${x.data.waitingFor || x.data.title}, Asked ${shortDate(day(x.data.startedAt)!)}`),
    ...rows.slice(0, 2).map((r) => (who.length ? `Their Newest Email · ${shortDate(day(r.internal_date)!)}, “${short(r.subject || "No Subject", 60)}”` : `Mail That Mentions It · ${r.from_name || r.from_address}, ${shortDate(day(r.internal_date)!)}, “${short(r.subject || "No Subject", 60)}”`)).slice(0, who.length ? 1 : 2), gap, blind, gap || blind ? null : "Checked Your Waiting List and Your Mail"], [...open.map(ref), ...rows.slice(0, 2).map((r) => ({ kind: "thread", id: r.thread_id, label: r.subject || "No Subject" }))]);
}

// ---- WHAT HE DECIDED ----

const DECIDE = /\b(?:decid(?:e|ed|ing)|decisions?|settled? on|(?:land(?:ed)?|end(?:ed)? up) (?:on|with)|(?:go|gone|going|went) with|pick(?:ed)?|chose|choose|chosen|agreed? (?:on|to)|ma(?:k|d)e (?:up )?my mind|(?:the|my|our) (?:call|plan|ruling|policy|rules?) (?:on|about|for|with)|my rules?|rule (?:on|about|for)|rul(?:ed|ing) out)\b/;
const DECIDE_WORDS = new RegExp(`${DECIDE.source}|\\b(?:final|finally|end|made|make|my mind|with|which|did|when|use|using|do|doing|recent(?:ly)?|latest|lately|list|show)\\b`);
const WHAT_OF_IT = /\b(?:sizes?|numbers?|limits?|counts?|amounts?|rates?|prices?|pricing|costs?|cap|max|maximum|minimum|rules?|polic(?:y|ies)|things?|stuff|situation|total|plans?|schedule|colou?rs?)\b/gi;
async function decisions(w: World): Promise<Read | null> {
  const { desk } = w, { q } = w.ask, today = desk.today, people = await desk.people(), areas = await desk.areas(), all = await desk.decisions();
  if (desk.missed.has("decisions")) return answered(["Couldn’t read your decisions · Nothing is worked out from them"]);
  const given = readRule(q)?.replace(/^(?:the|my|our) /, "") ?? null, who = given ? [] : peopleSaid(q, people), off = new Set(nameWords(...who)), words = given ? [] : subjectOf(q, DECIDE_WORDS).filter((x) => !off.has(x));
  if (!given && !words.length && !who.length) {
    // "What have I decided lately", "show me my decisions": the newest that stand.
    const s = readSpan(q, today, { past: true }), rows = [...all].filter((d) => inForce(d.data, today) && (!s || (effectiveDay(d.data) >= s.from && effectiveDay(d.data) <= s.to))).sort((a, b) => effectiveDay(b.data).localeCompare(effectiveDay(a.data)) || b.data.createdAt.localeCompare(a.data.createdAt));
    if (!rows.length) return answered([s ? `${s.label} · No Decisions Saved` : "No Decisions Saved"]);
    return answered([`${s ? `${s.label} · ` : ""}${several(rows.length, "Decision")} in Force`, ...rows.slice(0, 6).map((d) => `${titleCase(d.data.decision)} · Since ${shortDate(effectiveDay(d.data))}`), rows.length > 6 ? `${rows.length - 6} More in Decisions` : null], rows.map((d) => ({ kind: "decision", id: d.id, label: d.data.decision })));
  }
  const area = areas.find((a) => new RegExp(`\\b(?:for|at|in|with) (?:the |my )?${esc(a.data.name.toLowerCase())}\\b`).test(q));
  const asked = given ?? [words.filter((x) => !area || !area.data.name.toLowerCase().split(/\s+/).includes(x)).join(" ") || who[0]?.data.name || "", who.length && words.length ? `for ${who[0]!.data.name}` : area ? `for ${area.data.name}` : ""].filter(Boolean).join(" ");
  const look = (about: string) => ruleAnswer(about, { decisions: [...all] as DecisionRecord[], people: people as never, areas }, today), found = (x: ReturnType<typeof look>) => !!x.rule || !!x.card || /\bSay Which\b/.test(x.text);
  // "The roster size", "the lesson price": the last word says what about it, and what he decided need not have said it.
  const first = look(asked), less = asked.replace(WHAT_OF_IT, " ").replace(/\s+/g, " ").trim(), again = !found(first) && less && less !== asked ? look(less) : null, a = again && found(again) ? again : first;
  const card = a.card ? { card: a.card, refs: a.card.rows.map((r) => ({ kind: r.kind, id: r.id, label: r.label })) } : {};
  if (found(a)) return { kind: "answer", text: a.text, ...card };
  // Nothing saved as a decision. What he said or wrote about it is offered as that, and never as his decision.
  const near = await w.closest?.(asked).catch(() => null);
  if (!near?.lines.length && !aTopic(asked)) return null;
  return answered([`No Decision Saved About ${titleCase(asked)}`, ...(near?.lines.length ? ["Closest I Have", ...near.lines] : ["Checked Your Decisions, Notes and What You’ve Told Me"])], near?.refs ?? []);
}

// ---- WHEN THEY LAST SPOKE ----

const LAST = /\b(?:last (?:time )?(?:i |we |he |she |they )?(?:talk(?:ed)?|sp[oe]ke?(?:n)?|s[ae][ew]n?|meet|met|hear|heard|text(?:ed)?|call(?:ed)?|e?mail(?:ed)?|contact(?:ed)?|in touch|touched base|communicated)|last (?:time|contact|conversation|email|call|text|talk|meeting)|(?:how long|been a while|been forever|days|weeks|months) .*\bsince|(?:have|did) (?:i|we) (?:recently )?(?:talk(?:ed)?|sp[oe]ke?(?:n)?|seen|met|hear|heard|text(?:ed)?|call(?:ed)?|touch(?:ed)? base|been in touch)\b.*\b(?:lately|recently|this (?:week|month|year)|today|yesterday|last (?:week|month)|at all|ever|yet)|in touch with)\b/;
async function lastTime(w: World, p: Person): Promise<Read> {
  const { desk } = w, today = desk.today, d = p.data, mine = (title: string, id?: string) => id === p.id || (!id && namePatterns(d.name, d.aliases ?? []).some((re) => re.test(title))), found: { on: string; line: string; ref?: Refs[number] }[] = [];
  // His calendar, a year back, newest first. A meeting on it is one he had planned; it is said as that.
  const events = (await desk.events()).filter((e) => mine(e.data.title, e.data.personId));
  for (let i = 0, on = today; i < 366 && events.length; i++, on = addDays(on, -1)) {
    const hit = (await desk.eventsOn(on)).filter((e) => events.some((x) => x.id === e.id) && (on < today || (e.data.end ?? e.data.start) <= desk.now)).pop();
    if (hit) { found.push({ on, line: `${hit.data.title} · ${weekdayShortDate(on)}, on Your Calendar`, ref: eventRef(hit) }); break; }
  }
  const email = primaryEmail(d), mail = email && w.lastMail ? await w.lastMail(email).then((m) => m ?? "none" as const, () => null) : undefined;
  if (mail && mail !== "none") found.push({ on: day(mail.at)!, line: `Email${mail.subject ? ` “${short(mail.subject, 60)}”` : ""} · ${weekdayShortDate(day(mail.at)!)}, in Your Mail`, ...(mail.threadId ? { ref: { kind: "thread", id: mail.threadId, label: mail.subject || "Email" } } : {}) });
  const said = (await desk.waiting()).filter((x) => x.data.contactId === p.id && x.data.evidence?.kind === "reply").sort((a, b) => b.data.evidence!.at.localeCompare(a.data.evidence!.at))[0];
  if (said) found.push({ on: day(said.data.evidence!.at)!, line: `They Answered About ${said.data.waitingFor || said.data.title} · ${weekdayShortDate(day(said.data.evidence!.at)!)}`, ref: { kind: "waiting", id: said.id, label: said.data.title } });
  const ticks = w.ticked?.() ?? [], done = (await desk.tasks()).filter((t) => /^(?:call|text|email|talk|meet|see|message|reply|ping|facetime|check in)\b/i.test(t.data.text) && mine(t.data.text, t.data.personId)).flatMap((t) => { const at = ticks.filter((x) => x.id === t.id).sort((a, b) => b.t - a.t)[0]?.t; const on = at ? localDay(at) : t.data.done ? t.data.lastDone : undefined; return on ? [{ on, t }] : []; }).sort((a, b) => b.on.localeCompare(a.on))[0];
  if (done) found.push({ on: done.on, line: `You Ticked Off ${done.t.data.text} · ${weekdayShortDate(done.on)}`, ref: taskRef(done.t) });
  found.sort((a, b) => b.on.localeCompare(a.on));
  const gap = mail === null ? "Your mail could not be checked" : email ? null : `No Email Saved for ${d.name}, So Mail Was Not Checked`;
  const top = found[0];
  if (!top) return answered([`No Past Contact With ${d.name} in Your Records`, gap, "Calls and texts are not kept here"]);
  const at = new Date(top.on + "T12:00:00").getTime();
  return answered([`${d.name} · ${lineCase(agoLabel(at, desk.at.getTime() < at ? at : desk.at.getTime()))}, ${weekdayShortDate(top.on)}`, ...found.slice(0, 3).map((f) => f.line), gap, "Calls and texts are not kept here"], found.flatMap((f) => (f.ref ? [f.ref] : [])));
}

// ---- HOW TO REACH THEM, AND WHO THEY ARE ----

const NUMBER = /\b(?:(?:phone|cell|mobile) ?(?:number|phone)?|(?:work|home) (?:number|phone)|number|digits)\b/, MAIL = /\bemail(?: address)?\b/, BORN = /\b(?:birthdays?|bday|born|turns?)\b/, PLACE = /\b(?:address|lives?|house|live at)\b/, JOB = /\bwhere (?:does|do|is) .* work\b|\bwho does .* work for\b|\bwhat does .* do(?: for (?:a living|work))?$|\b(?:job|company|title|employer)\b/;
const WHO = /^(?:who (?:is|are|was)|what (?:do|did) (?:i|you|we) (?:know|have)(?: (?:saved|written down|on file))? (?:about|on|for)|(?:tell me |anything |everything |all |stuff |info |information |(?:whatever|what) (?:i|we|you) (?:have|know) )?about|info on|everything on|details (?:on|for)|contact info for|how (?:do|can) i (?:reach|contact|get (?:a )?hold of)|what is (?:going on|up|happening|new|the latest) with)\b/;
/** What he means to raise with somebody the next time they talk: his own points on them, what is open with them and what they owe him. */
const RAISE = /\b(?:(?:need|want|have|supposed|going|meant) to|should i|do i need to|gotta) (?:talk|speak|ask|tell|say|bring up|raise|discuss|go over|mention|cover)\b/;
async function details(w: World, p: Person): Promise<Read | null> {
  const { desk } = w, { q } = w.ask, d = p.data, today = desk.today, ref: Refs = [{ kind: "person", id: p.id, label: d.name }];
  const none = (what: string): Read => answered([`No ${what} Saved for ${d.name}`], ref), left = subjectOf(q, new RegExp(`${NUMBER.source}|${MAIL.source}|${BORN.source}|${PLACE.source}|\\b(?:saved|contact|info|details|file|reach|hold|know|tell|written|work|job|title|company|living|latest|new|happening|up|talk|speak|ask|say|bring|raise|discuss|mention|cover|going)\\b`)).filter((x) => !nameWords(p).includes(x));
  const phones = phonesOf(d).map((m) => `${m.label ? `${titleCase(m.label)} · ` : ""}${phoneText(m.value)}`), mails = emailsOf(d).map((m) => `${m.label ? `${titleCase(m.label)} · ` : ""}${m.value}`);
  if (left.length === 0) {
    if (BORN.test(q)) { const b = birthdayLabel(d.birthday), up = upcomingBirthdays([p], today, 366)[0]; return b ? answered([`${d.name} · ${b}${up ? ` · ${up.inDays === 0 ? "Today" : lineCase(`in ${several(up.inDays, "day")}`)}` : ""}`], ref) : none("Birthday"); }
    if (NUMBER.test(q)) return phones.length ? answered(phones.length === 1 ? [`${d.name} · ${phoneText(phonesOf(d)[0]!.value)}`] : [d.name, ...phones], ref) : none("Phone Number");
    if (MAIL.test(q)) return mails.length ? answered(mails.length === 1 ? [`${d.name} · ${emailsOf(d)[0]!.value}`] : [d.name, ...mails], ref) : none("Email");
    if (PLACE.test(q)) return d.addresses?.length ? answered([d.name, ...d.addresses.map((a) => a.replace(/\s*\n\s*/g, ", "))], ref) : none("Address");
    if (JOB.test(q)) return d.org || d.title ? answered([`${d.name} · ${[d.title, d.org].filter(Boolean).join(", ")}`], ref) : none("Job");
    if (RAISE.test(q)) {
      const points = (d.talkingPoints ?? []).filter((x) => !x.discussed), open = (await desk.tasks()).filter((t) => !t.data.done && (t.data.personId === p.id || peopleSaid(t.data.text.toLowerCase(), [p]).length > 0)), wait = (await desk.waiting()).filter((x) => x.data.status === "open" && x.data.contactId === p.id);
      return answered([points.length + open.length + wait.length ? `Next Time You Talk to ${d.name}` : `Nothing Saved to Raise With ${d.name}`, ...points.map((x) => x.text), ...open.slice(0, 5).map((t) => `${t.data.text} · Still Open`), ...wait.map((x) => `Ask About ${x.data.waitingFor || x.data.title} · They Owe You That`)], [...ref, ...open.map(taskRef), ...wait.map((x) => ({ kind: "waiting", id: x.id, label: x.data.title }))]);
    }
    if (WHO.test(q)) {
      const lines = [[d.relationship ? titleCase(d.relationship) : null, [d.title, d.org].filter(Boolean).join(", ") || null].filter(Boolean).join(" · ") || null, phones[0], mails[0], birthdayLabel(d.birthday) ? `Birthday ${birthdayLabel(d.birthday)}` : null].filter((x): x is string => !!x), refs: Refs = [...ref];
      const mine = (title: string, id?: string) => id === p.id || (!id && namePatterns(d.name, d.aliases ?? []).some((re) => re.test(title)));
      const events = (await desk.events()).filter((e) => mine(e.data.title, e.data.personId));
      for (const on of events.length ? eachDayOf({ from: today, to: addDays(today, 60) }) : []) { const e = (await desk.eventsOn(on)).find((x) => events.some((y) => y.id === x.id) && (on > today || x.data.start > desk.now)); if (e) { lines.push(`Next · ${e.data.title}, ${weekdayShortDate(on)}`); refs.push(eventRef(e)); break; } }
      const open = (await desk.tasks()).filter((t) => !t.data.done && mine(t.data.text, t.data.personId));
      if (open.length) { lines.push(`${several(open.length, "Open Task")} · ${open.slice(0, 2).map((t) => t.data.text).join(", ")}`); refs.push(...open.slice(0, 3).map(taskRef)); }
      const wait = (await desk.waiting()).filter((x) => x.data.status === "open" && x.data.contactId === p.id);
      if (wait.length) { lines.push(`Waiting On · ${wait.map((x) => x.data.waitingFor || x.data.title).join(", ")}`); refs.push(...wait.map((x) => ({ kind: "waiting", id: x.id, label: x.data.title }))); }
      const told = toldAbout(p, await desk.facts());
      lines.push(...told.slice(0, 6).map((k) => k.text)); refs.push(...told.slice(0, 6).map((k) => ({ kind: "fact", id: k.id, label: k.text })));
      const near = await w.closest?.(d.name, ["note", "decision"]).catch(() => null);
      if (near?.lines.length) { lines.push(...near.lines); refs.push(...near.refs); }
      if (d.notes?.trim()) lines.push(`Notes · ${short(d.notes, 160)}`);
      return answered([d.name, ...(lines.length ? lines : ["Nothing Else Saved Yet"])], refs);
    }
  }
  return null;
}

const KIN = "mom|mother|mum|dad|father|wife|husband|son|daughter|brother|sister|grandma|grandmother|grandpa|grandfather|aunt|uncle|cousin|niece|nephew|girlfriend|boyfriend|fianc[eé]e?|best friend|boss|coach|dog|cat";
/** Asked about somebody he has told it nothing of. The answer is that it is not saved, with how to save it, and never a search that comes back empty. */
const NOT_TOLD = new RegExp(`^(?:when is|when was|what is|do (?:you|i|we) (?:know|have)|how old is|where does|who is) (?:when )?(my|our) (${KIN})(?: is)?(?:'?s)?(?: (birthday|bday|name|(?:phone |cell )?number|email|address|anniversary|age))?(?: (born|live))?$`);
export async function notTold(w: World): Promise<Read | null> {
  const { q } = w.ask, m = NOT_TOLD.exec(q);
  if (!m) return null;
  // He may have said it without its being kept. Then it is looked for in what he said, and this does not claim it is nowhere.
  const kin = new RegExp(`\\b${m[2]!}\\b`, "i"), { desk } = w;
  // On the calendar, on a list or in a note, that is where it is.
  if ([...(await desk.events()).map((e) => e.data.title), ...(await desk.tasks()).map((t) => t.data.text), ...(await desk.notes()).map((n) => n.data.title)].some((x) => kin.test(x))) return null;
  if ((await w.allSaid?.().catch(() => []))?.some((x) => x.data.role === "user" && kin.test(x.data.text) && !readQuestion(x.data.text).asks)) return null;
  const what = m[3] ? titleCase(m[3].replace(/^bday$/, "birthday")) : m[4] === "born" || /^how old/.test(q) ? "Birthday" : m[4] === "live" ? "Address" : /^who/.test(q) ? "Name" : null;
  return what ? answered([`No ${what} Saved for Your ${titleCase(m[2]!)}`, "Tell me and I’ll keep it"]) : null;
}

export async function aboutPeople(w: World): Promise<Read | null> {
  const { q, raw, asks } = w.ask, { desk } = w, today = desk.today;
  const plain = readOwes(raw, today);
  if (plain) return owes(w, plain.side, plain);
  if (!asks && !/^(?:my |all )?(?:decisions|waiting(?: list)?|birthdays)$/.test(q) && !/^(?:any|anything) /.test(q) && !/ (?:number|email|birthday|address|decision)$/.test(q)) return null;
  if (REPLY.test(q) && !LAST.test(q)) { const r = await replies(w); if (r) return r; }
  if (OWED.test(q) && !/\b(?:decisions?|bills?)\b/.test(q)) return owes(w, "owed", null);
  if (OWE.test(q) && !/\b(?:bills?|rent)\b/.test(q)) return owes(w, "owe", null);
  if (HANDLED.test(q)) return owes(w, "handled", null);
  if (DECIDE.test(q) && !/^(?:should|can|could|would|will|help)\b/.test(q) && !/\bshould\b|\bpick(?:ed)? up\b/.test(q)) return decisions(w);
  const who = peopleSaid(q, await desk.people());
  // "What about Marco", "Marco?": his name and nothing else asks for what there is on him.
  if (asks && who.length && q.split(/\s+/).every((x) => nameWords(...who).includes(x) || /^(?:about|and|on)$/.test(x))) {
    if (who.length > 1) return whichPerson(raw, who);
    return details({ ...w, ask: { ...w.ask, q: `about ${q.replace(/^about /, "")}` } }, who[0]!);
  }
  if (LAST.test(q)) {
    if (who.length > 1) return whichPerson(raw, who);
    if (who.length === 1) return lastTime(w, who[0]!);
  }
  if (who.length && (NUMBER.test(q) || MAIL.test(q) || BORN.test(q) || PLACE.test(q) || JOB.test(q) || WHO.test(q) || RAISE.test(q))) {
    if (who.length > 1) return whichPerson(raw, who);
    const r = await details(w, who[0]!);
    if (r) return r;
  }
  if (BORN.test(q) && !who.length && !subjectOf(q, new RegExp(`${BORN.source}|\\b(?:coming|upcoming|next|soon|list|show|have|when)\\b`)).length) {
    const s = readSpan(q, today), rows = upcomingBirthdays([...await desk.people()], today, 366).filter((b) => !s || (addDays(today, b.inDays) >= s.from && addDays(today, b.inDays) <= s.to)).slice(0, s ? 10 : 3);
    return answered(rows.length ? [`${s ? `${s.label} · ` : ""}${several(rows.length, "Birthday")}`, ...rows.map((b) => `${b.name} · ${b.label}`)] : [s ? `${s.label} · No Birthdays` : "No Birthdays Saved"], rows.map((b) => ({ kind: "person", id: b.id, label: b.name })));
  }
  return null;
}
