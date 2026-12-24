// HIS AGENTS ARE REAL AND THIS CHAT KNOWS THEM (Dave, 23 December 2026). He typed "Wait for Alfred" and was told Alfred was a name in his tasks; he
// said "This is supposed to be the app you all build as a team" and was told there was no team yet, while the team was at work in the Room. Who
// they are is read from the one register, his connected assistants and their seats, never from a search of his records. A line that is for one
// of them goes to that one; a line that asks for a fight of ideas goes to all of them; and what they answer is brought back here in their words.
// Pure: the reading and the words. chat/useTeam.ts does the sending and the listening.
import type { AgentHub, RoomMessage, RoomState } from "../hub/hubClient";

/** One of his agents: the name he uses, the connection a message goes to, and what they do, when it is settled. */
export interface Member { name: string; connection: string | null; also?: string[]; role?: string; here?: boolean; seat?: boolean }

// Settled product fact, by name. It describes an agent he has; it never makes one up.
const ROLES: Record<string, { role: string; also?: string[] }> = {
  alfred: { role: "runs the team, from outside the app" },
  p1: { role: "builds this app" },
  duet: { role: "thinks things through and pushes back" },
  dot: { role: "checks the team’s work", also: ["Tyrion"] },
};
const clean = (n: string) => n.replace(/\s*\(.*\)\s*$/, "").replace(/\s+(?:CLI|on call|agent|bot)$/i, "").trim();
const make = (name: string, connection: string | null, here: boolean, seat = false): Member => ({ name, connection, here, ...(seat ? { seat } : {}), ...(ROLES[name.toLowerCase()] ?? {}) });

export function rosterOf(hub: AgentHub, state: RoomState | null): Member[] {
  const out: Member[] = [];
  const add = (m: Member) => { const had = out.find((x) => x.name.toLowerCase() === m.name.toLowerCase()); if (!had) out.push(m); else if (m.here) had.here = true; };
  for (const a of hub.agents.filter((x) => x.status === "connected")) {
    const seats = (state?.seats ?? []).filter((s) => s.connection_id === a.connection_id);
    // Two of them can share one connection (P1 and Duet, on Claude's): each is known by the seat it holds, or by how it signs in the Room.
    const signed = hub.room.filter((m) => m.from_connection === a.connection_id).map((m) => m.author_seat || /^(P1|Duet)\b/.exec(m.body)?.[1] || "");
    const names = [...new Set([...seats.map((s) => s.seat), ...signed].map((s) => clean(s ?? "")).filter((s) => ROLES[s.toLowerCase()] && s.toLowerCase() !== clean(a.display_name).toLowerCase()))];
    add(make(clean(a.display_name), a.connection_id, seats.some((s) => s.state === "holding")));
    for (const n of names) add(make(n, a.connection_id, seats.some((s) => clean(s.seat ?? "").toLowerCase() === n.toLowerCase() && s.state === "holding"), true));
  }
  return out;
}
/** With the register out of reach, the names still mean who they mean; nothing is said to have reached them. */
export const KNOWN: Member[] = ["Alfred", "P1", "Duet", "Dot"].map((n) => make(n, null, false));

export type TeamLine = { kind: "one"; member: Member } | { kind: "all" } | { kind: "who"; member?: Member } | { kind: "said"; member: Member };

const COMMAND = /^(?:please )?(?:remind|add|create|make|schedule|book|note|move|buy|log|order|complete|delete|find|show|search|email)\b/i;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const YOU_ALL = "(?:you all|you guys|y'?all|all of you|both of you|as a team|the team|(?:the|my|your) agents|the assistants|amongst? yourselves|in the room)";
const FIGHT = "(?:brainstorm|challeng\\w*|debat\\w*|argu\\w*|fight\\w*|push back|critique|poke holes|weigh in|hash (?:it|this|that) out|figure (?:it|this|that) out)";

/** What a line has to do with his agents, or null. A name in passing ("Schedule Tasks for Alfred") is not a line to that agent. */
export function readTeam(raw: string, members: readonly Member[]): TeamLine | null {
  // Who a long message is for is said at the start of it.
  const t = raw.trim().slice(0, 600).replace(/[’]/g, "'").replace(/\s+/g, " ");
  if (!t || !members.length || COMMAND.test(t)) return null;
  const is = (p: string) => new RegExp(p, "i").test(t);
  const by = members.map((m) => ({ m, n: "(?:" + [m.name, ...(m.also ?? [])].map(esc).join("|") + ")" }));
  const N = "(?:" + by.map((b) => b.n).join("|") + ")";
  const named = by.filter((b) => is(`\\b${b.n}\\b`)).map((b) => b.m);
  const m = named[0];
  if (m) {
    if (is(`^(?:so |and |wait,? )?(?:who(?:'s| is)|what(?:'s| is)|where(?:'s| is)|do you (?:even )?know(?: who)?) ${N}(?: is)?\\s*\\??$`) || is(`^(?:is|are) ${N} (?:here|there|around|real|online|awake|working|on(?: the team)?|an? (?:ai|agent))\\b`)) return { kind: "who", member: m };
    if (is(`^(?:what (?:did|has|have) ${N} (?:say|said|write|written|answer)|what(?:'s| is) ${N} (?:doing|working on|saying|up to)|(?:did|has) ${N} (?:answer|respond|repl|sa(?:y|id)|get back|got(?:ten)? back))`)) return { kind: "said", member: m };
    const lead = "^(?:(?:ok|okay|no|nah|yes|yeah|just|please|well|then|actually|let'?s|i'?ll|i want to|i'?m going to|we'?ll|can you|could you|go)[, ]+)*";
    const to = "(?:wait(?:ing)?(?: on| for)?|hold(?: on| off)?(?: for| until| till)|ask|tell|ping|message|check (?:with|in with)|run (?:it|this|that) (?:by|past)|(?:send|give|hand|take) (?:it|this|that|them|these)(?: over)? to|leave (?:it|this|that) (?:to|for|with)|see what|let|have|bring in|loop in|talk to|defer to|(?:it|that|this)(?:'s| is) (?:for|up to)|up to)";
    const routed = is(`${lead}${to} ${N}\\b`) || is(`^(?:hey |yo |ok |@)?${N}(?:[,:!?]|$)`) || is(`^@${N}\\b`) || is(`^${N} (?:can|should|will|needs to|has to|gets to) \\w+`)
      || is(`^what (?:does|would|do|will) ${N} (?:think|say|want|recommend|suggest)`) || is(`^get ${N} (?:to|in|on)\\b`) || (t.length < 160 && is(`\\bwait (?:for|on) ${N}\\b`));
    if (routed) return named.filter((x) => !(x.connection && named.some((y) => y !== x && y.seat && y.connection === x.connection))).length > 1 ? { kind: "all" } : { kind: "one", member: m };
  }
  // He coaches: "tell the team practice is at 5" is for people. The agents are meant when he says agents, or asks for ideas to be fought over.
  if (is(`\\b${FIGHT}\\b.*\\b${YOU_ALL}\\b`) || is(`\\b${YOU_ALL}\\b.*\\b${FIGHT}\\b`) || is(`\\byou(?:r|rs)?\\b.*\\b(?:brainstorm|challeng\\w*|debat\\w*|critique|argue with|fight)\\b.*\\beach other`)
    || is(`^(?:challenge|debate|critique|argue|fight over) each other'?s?\\b`)
    || is("^(?:please |can you |just )?(?:tell|ask|let|get|ping|message) (?:my |the |all (?:my |the )?|your )?(?:agents|assistants|ai team|agent team)\\b") || is("^what (?:do|does|would|did) (?:my |the |your )?(?:agents|assistants|ai team|agent team|team) (?:think|say|recommend)")) return { kind: "all" };
  if (is("^(?:so )?who(?:'s| is| are) (?:you all|you guys|(?:my|the|your) (?:agents|assistants|ai team)|on (?:the|your) team|in (?:here|the room)|here)\\s*\\??$") || is("\\b(?:is|are|isn'?t|aren'?t) (?:there|you|this|it) (?:not )?(?:really |actually |just )?(?:a team|an? (?:ai )?agents?|any agents|alone|agents)\\b")
    || is("\\byou (?:all |guys )?(?:\\w+ ){0,3}as a team\\b") || is("^(?:where|how many)(?:'s| is| are)? (?:my|the) (?:agents|ai team|agent team)\\b") || is("\\bagent family\\b.*\\?$")) return { kind: "who" };
  return null;
}

/** What goes to the Room: his words, and, when they lean on what was just said here, that one message and nothing else of the chat. */
export function carry(text: string, before: string | null): string {
  const t = text.trim();
  const leans = t.split(/\s+/).length <= 8 || /\b(?:this|that|it|these|those|ideas?|list|them)\b/i.test(t);
  if (!before || !leans) return t;
  const quoted = before.trim();
  return t + "\n\nHAiGEN had just said this to him in his chat:\n\"" + (quoted.length > 1700 ? quoted.slice(0, 1700).trimEnd() + "…" : quoted) + "\"";
}

export const TEAM_WORDS = {
  sent: (who: string | null) => (who ? `Sent to ${who} · The answer will show up here` : "Sent to your whole team · What they say will show up here"),
  has: (who: string | null) => (who ? `${who} has it · The answer will show up here` : "Your team has it · What they say will show up here"),
  unseen: (who: string | null) => (who ? `Waiting for ${who} in the Room · Not picked up yet · The answer will show up here` : "Waiting in the Room · Not picked up yet · What they say will show up here"),
  unreached: "I couldn’t reach your agents · This hasn’t gone to them yet",
} as const;

const wrote = (m: RoomMessage, who: Member, all: readonly Member[]) => {
  if (m.from_kind !== "agent" || m.from_connection !== who.connection) return false;
  const seat = clean(m.author_seat || /^(P1|Duet)\b/.exec(m.body)?.[1] || "").toLowerCase();
  if (who.seat) return seat === who.name.toLowerCase();
  return !all.some((x) => x.seat && x.connection === who.connection && x.name.toLowerCase() === seat);
};
/** The name a Room message is spoken under. */
export function speaker(m: RoomMessage, all: readonly Member[]): string { return all.find((x) => wrote(m, x, all))?.name ?? clean(m.from); }

/** Who his agents are, from the register and the Room, never from his records. */
export function whoWords(members: readonly Member[], room: readonly RoomMessage[], at: (iso: string) => string, one?: Member): string {
  const line = (m: Member) => {
    const last = [...room].reverse().find((r) => wrote(r, m, members));
    return [m.role ? `${m.name} ${m.role}` : `${m.name} is one of your agents`, m.here ? "Here now" : last ? `Last wrote ${at(last.at)}` : ""].filter(Boolean).join(" · ");
  };
  if (one) return line(one) + "\nSay “ask " + one.name + "” and I’ll pass it on";
  // A connection two of them share is shown as them, not as itself.
  const shown = members.filter((m) => m.seat || !members.some((x) => x.seat && x.connection === m.connection));
  return "Your team is real, and it works in Your Agents\n" + shown.map(line).join("\n");
}
export function saidWords(who: Member, room: readonly RoomMessage[], members: readonly Member[], at: (iso: string) => string): string {
  const last = [...room].reverse().find((r) => wrote(r, who, members) && r.to !== "agent");
  return last ? `${who.name}, ${at(last.at)}:\n${last.body}` : `I don’t see anything from ${who.name} in the Room yet · Say “ask ${who.name}” and I’ll pass it on`;
}

/** A line sent to his agents, still open for an answer. `id` and `at` are the Room message's own. */
export interface Asked { id: string; at: string; to: string | null; name: string | null }
const DAY = 24 * 3600_000, ROUND = 45 * 60_000, MOST = 10;
/** Which Room messages answer which of his lines: a reply by its own mark, else what the agent he asked said next, else what the team said. */
export function answersTo(asks: readonly Asked[], room: readonly RoomMessage[], members: readonly Member[], brought: ReadonlySet<string>, now = Date.now()): { m: RoomMessage; ask: Asked; who: string }[] {
  const sorted = [...asks].sort((a, b) => a.at.localeCompare(b.at)).filter((a) => now - Date.parse(a.at) < DAY);
  const used = new Map<string, number>(), out: { m: RoomMessage; ask: Asked; who: string }[] = [];
  for (const m of [...room].sort((a, b) => a.at.localeCompare(b.at))) {
    if (m.from_kind !== "agent" || m.to === "agent") continue;
    const who = speaker(m, members), t = Date.parse(m.at);
    const fits = (a: Asked) => Date.parse(a.at) < t && (a.name ? members.some((x) => x.name === a.name && wrote(m, x, members)) || (!members.some((x) => x.name === a.name) && m.from_connection === a.to) : t - Date.parse(a.at) < ROUND);
    const ask = sorted.find((a) => m.reply_to === a.id) ?? [...sorted].reverse().find((a) => fits(a) && (used.get(a.id) ?? 0) < (a.name ? 1 : MOST));
    if (!ask) continue;
    used.set(ask.id, (used.get(ask.id) ?? 0) + 1);
    if (!brought.has(m.id)) out.push({ m, ask, who });
  }
  return out;
}
