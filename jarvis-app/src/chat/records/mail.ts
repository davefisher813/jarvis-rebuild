// HIS MAIL, ASKED ABOUT (Dave, 26 December 2026: "HIS LIFE AS RECORDS ... in any wording"). "Any new emails", "did Kim email me", "what emails do I
// need to answer", "what did I tell Marco about the bus". What is said is who wrote, about what and when, and what he himself wrote word for
// word. Nobody's words are obeyed, and mail that could not be read is said and never called an empty inbox.
import type { Read, Refs } from "../oneThing";
import type { InboxRow } from "../../email/emailClient";
import { isNoReply } from "../../messages/noReply";
import { titleCase } from "../../shared/casing";
import { shortDate, weekdayShortDate } from "../../shared/dateFormat";
import { addDays } from "../../schedule/calendar";
import { clock12 } from "../../shared/clock";
import { readSpan } from "../askSpan";
import { answered, several, subjectOf } from "./question";
import { peopleSaid } from "./who";
import { whichPerson } from "./people";
import { localDay } from "./work";
import type { World } from "./world";

const MAIL = /\b(?:e-?mails?|e-?mailed|inbox|mail)\b/;
const WORDS = /\b(?:e-?mails?|e-?mailed|inbox|mail|new|unread|recent|latest|last|newest|important|get|got|any|need|needs|answer|reply|respond|response|waiting|sent|send|check|messages?|come|came|from|who|today's|show|read)\b/;
const NEEDS = /\b(?:need(?:s)? (?:me|a (?:reply|response|answer)|to (?:be )?(?:answer(?:ed)?|repl(?:y|ied)|respond(?:ed)?))|(?:do|should|have) i (?:need |have )?(?:to )?(?:answer|reply|respond|get back)|unanswered|waiting (?:on|for) me|important)\b/;
const BLIND = "Your Mail Can’t Be Read Right Now · Nothing Here Means It Is Empty";
const TOLD = /^what (?:did|have) i (?:say|said|tell|told|promise|promised|write|written|send|sent)(?: to)? (.+?)(?:\s+(?:about|re|regarding|on)\s+(.+))?$/;

const when = (iso: string, today: string) => { const d = localDay(Date.parse(iso)); return d === today ? clock12(iso) : d === addDays(today, -1) ? "Yesterday" : weekdayShortDate(d); };
const from = (r: InboxRow) => titleCase(r.from_name || r.from_address);
const refOf = (r: InboxRow): Refs[number] => ({ kind: "thread", id: r.thread_id, label: r.subject || "No Subject" });

export async function aboutMail(w: World): Promise<Read | null> {
  const { q, raw, asks } = w.ask, { desk } = w, today = desk.today, people = await desk.people();
  // WHAT HE TOLD SOMEBODY: his own words, in his own sent mail. What he only said here is looked for by the look-back (found.ts).
  const told = TOLD.exec(q);
  if (told && w.wrote) {
    const who = peopleSaid(told[1]!, people);
    if (who.length > 1) return whichPerson(raw, who);
    if (who[0]) {
      const p = who[0], hits = await w.wrote(p.data.email || p.data.name, told[2] ?? "").catch(() => null);
      if (hits?.length) return answered([...hits.slice(0, 3).map((h) => `“${h.quote}” · ${shortDate(h.dateISO)}`), `To ${p.data.name}, in Your Sent Mail`], hits.map((h) => ({ kind: "thread", id: h.threadId, label: h.subject })));
    }
  }
  // "What's Kim's email" is how to reach them. "What was Kim's email about" is their mail.
  if (/^(?:what is|what are|do (?:i|we|you) have|give me|find|get(?: me)?|(?:i )?need|send me) .*\bemails?(?: address(?:es)?)?$/.test(q) && peopleSaid(q, people).length === 1 && !/\b(?:last|latest|newest|recent|unread|new|from|about|any)\b/.test(q)) return null;
  if (!MAIL.test(q) || !asks || /\b(?:address|signature|account|connect(?:ed)?)\b/.test(q) || told || !w.inbox) return null;
  if (/^(?:write|draft|send|reply)\b/.test(q)) return null;
  const rows = await w.inbox();
  if (!rows) return answered([BLIND]);
  const who = peopleSaid(q, people), s = readSpan(q, today, { past: true });
  if (who.length > 1) return whichPerson(raw, who);
  const fresh = /\b(?:new|unread)\b/.test(q), needs = NEEDS.test(q), person = who[0];
  const off = new Set((person?.data.name ?? "").toLowerCase().split(/\s+/)), topic = subjectOf(q, WORDS).filter((x) => !off.has(x.replace(/'s$/, "")));
  // "What does the email about the bus say" is a look-up, not a list.
  if (topic.length && !person && !needs && !fresh && !/\bwho\b/.test(q)) return null;
  const mine = (r: InboxRow) => (!person || (person.data.email && r.from_address.toLowerCase() === person.data.email.toLowerCase()) || r.from_name.toLowerCase().includes(person.data.name.toLowerCase()))
    && (!topic.length || topic.every((t) => `${r.subject} ${r.snippet} ${r.from_name}`.toLowerCase().includes(t)))
    && (!s || (localDay(Date.parse(r.internal_date)) >= s.from && localDay(Date.parse(r.internal_date)) <= s.to))
    && (!fresh || !r.read || !!s)
    && (!needs || (!r.own_reply && !r.list_id && !isNoReply(r.from_address) && localDay(Date.parse(r.internal_date)) >= addDays(today, -14)));
  const hit = [...rows].filter(mine).sort((a, b) => b.internal_date.localeCompare(a.internal_date)).filter((r, i, all) => all.findIndex((x) => x.thread_id === r.thread_id) === i);
  const one = /\b(?:last|latest|newest|most recent)\b/.test(q) || (/^(?:did|has|have)\b/.test(q) && !!person);
  const tail = [person ? ` From ${person.data.name}` : "", topic.length ? ` About ${titleCase(topic.join(" "))}` : "", s ? ` ${s.label}` : ""].join("");
  const span = `From Your Mail · Looked Back to ${rows.length ? shortDate(localDay(Date.parse([...rows].sort((a, b) => a.internal_date.localeCompare(b.internal_date))[0]!.internal_date))) : shortDate(today)}`;
  if (!hit.length) return answered([needs ? `Nothing Waiting for an Answer${tail}` : `${/^(?:did|has|have)\b/.test(q) ? "No · " : ""}No ${fresh ? "New " : ""}Email${tail}`, span]);
  const line = (r: InboxRow) => `${from(r)} · ${r.subject || "No Subject"} · ${when(r.internal_date, today)}`;
  if (one) return answered([`${/^(?:did|has|have)\b/.test(q) ? "Yes · " : ""}${line(hit[0]!)}`, hit[0]!.snippet ? `“${hit[0]!.snippet.replace(/\s+/g, " ").trim().slice(0, 140)}”` : null, hit.length > 1 ? `${several(hit.length - 1, "More", "More")}${tail}` : null, "Their Words, From Your Mail"], hit.map(refOf));
  return answered([`${several(hit.length, needs ? "Email Waiting for an Answer" : `${fresh ? "New " : ""}Email`, needs ? "Emails Waiting for an Answer" : `${fresh ? "New " : ""}Emails`)}${tail}`, ...hit.slice(0, 6).map(line), hit.length > 6 ? `${hit.length - 6} More` : null, span], hit.map(refOf));
}
