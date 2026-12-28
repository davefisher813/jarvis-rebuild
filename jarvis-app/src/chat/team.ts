// HIS AGENTS ARE REAL AND THIS CHAT KNOWS THEM (Dave, 23 December 2026). He typed "Wait for Alfred" and was told Alfred was a name in his tasks; he
// said "This is supposed to be the app you all build as a team" and was told there was no team yet, while the team was at work in the Room. Who
// they are is read from the one register, his connected assistants and their seats, never from a search of his records. A line that is for one
// of them goes to that one; a line that asks for a fight of ideas goes to all of them; and what they answer is brought back here in their words.
// Pure: the reading and the words. chat/useTeam.ts does the sending and the listening.
import type { AgentHub, HubAction, HubTier, RoomMessage, RoomState } from "../hub/hubClient";
import { whoLines } from "../hub/agentState";

/** Where an agent stands right now, in Astra's five (10/10 item 06): here on a live wait, connected and waiting for its next look,
 *  scheduled to check in, late for that check, or out of reach. Read off the one state the Room draws, never worked out here. */
export type Standing = "here" | "waiting" | "scheduled" | "late" | "unreachable";

/** One of his agents: the name he uses, the connection a message goes to, what they do when it is settled, how they stand and what his
 *  tiers let them do. `words` is the line Who Is Here draws for them in the Room, so this chat and the Room cannot disagree. */
export interface Member {
  name: string; connection: string | null; also?: string[]; role?: string; here?: boolean; seat?: boolean;
  standing?: Standing; words?: string; may?: Record<HubAction, HubTier>;
}

// Settled product fact, by name. It describes an agent he has; it never makes one up.
const ROLES: Record<string, { role: string; also?: string[] }> = {
  alfred: { role: "runs the team, from outside the app" },
  p1: { role: "builds this app" },
  duet: { role: "thinks things through and pushes back" },
  dot: { role: "checks the team’s work", also: ["Tyrion"] },
};
const clean = (n: string) => n.replace(/\s*\(.*\)\s*$/, "").replace(/\s+(?:CLI|on call|agent|bot)$/i, "").trim();
const make = (name: string, connection: string | null, here: boolean, seat = false): Member => ({ name, connection, here, ...(seat ? { seat } : {}), ...(ROLES[name.toLowerCase()] ?? {}) });

const ACTIONS: HubAction[] = ["read", "talk", "ask", "coordinate", "request"];
const TIERS = new Set<unknown>(["never", "ask", "free"]);
const STANDING: Record<string, Standing> = {
  "Here Now": "here", "Here, on a Job": "here", "Here, Message Not Confirmed": "here", "Can’t Be Reached": "unreachable",
  "Gone Quiet": "late", "Scheduled": "scheduled", "Scheduled, Not Live": "scheduled", "Away": "waiting",
};

/** Who he has, from the register alone: every assistant he has not revoked, each seat on a shared connection, how each stands and what
 *  his tiers allow it. A revoked assistant is not on it. Nothing here is remembered from an earlier read. */
export function rosterOf(hub: AgentHub, state: RoomState | null, now: Date = new Date()): Member[] {
  const out: Member[] = [];
  const add = (m: Member) => { const had = out.find((x) => x.name.toLowerCase() === m.name.toLowerCase()); if (!had) out.push(m); else if (m.here) { had.here = true; had.standing = "here"; had.words = m.words; } };
  // A register row that is missing a part (an older server) still names the agent: how it stands is then simply not said.
  let lines: ReturnType<typeof whoLines> = [];
  try { lines = whoLines(hub.agents, state, now); } catch { lines = []; }
  for (const a of hub.agents.filter((x) => x.status !== "revoked")) {
    const on = a.status === "connected";
    const seats = (state?.seats ?? []).filter((s) => s.connection_id === a.connection_id);
    // Two of them can share one connection (P1 and Duet, on Claude's): each is known by the seat it holds, or by how it signs in the Room.
    const signed = hub.room.filter((m) => m.from_connection === a.connection_id).map((m) => m.author_seat || /^(P1|Duet)\b/.exec(m.body)?.[1] || "");
    const names = [...new Set([...seats.map((s) => s.seat), ...signed].map((s) => clean(s ?? "")).filter((s) => ROLES[s.toLowerCase()] && s.toLowerCase() !== clean(a.display_name).toLowerCase()))];
    const line = lines.find((l) => l.id === a.connection_id);
    // An assistant he has not revoked whose connection is not up is out of reach, whatever its check-in says.
    const words = on ? [line?.state.text, line?.at].filter(Boolean).join(" · ") : "Not Connected";
    const standing: Standing | undefined = on ? (line ? STANDING[line.state.text] ?? "waiting" : undefined) : "unreachable";
    const one = (name: string, here: boolean, seat: boolean): Member => ({
      ...make(name, a.connection_id, on && here, seat),
      ...(on && here ? { standing: "here" as const, words: standing === "here" ? words : "Here Now" } : standing ? { standing: standing === "here" ? "waiting" as const : standing, words: standing === "here" ? "Away" : words } : {}),
      // Only a whole, readable set of tiers is a statement of what it may do: a part of one is not read as a yes.
      ...(a.policy && ACTIONS.every((k) => TIERS.has(a.policy[k])) ? { may: a.policy } : {}),
    });
    add(one(clean(a.display_name), seats.some((s) => s.state === "holding"), false));
    for (const n of names) add(one(n, seats.some((s) => clean(s.seat ?? "").toLowerCase() === n.toLowerCase() && s.state === "holding"), true));
  }
  return out;
}

/** One he has not revoked whose connection is not up. A message to it would sit where nobody reads. */
export const notConnected = (m: Member | null | undefined): boolean => !!m && m.standing === "unreachable" && m.words === "Not Connected";

/** What he might ask about an agent's reach. The first five are his tiers' own actions; the rest are never offered to an assistant. */
export type Ability = HubAction | "calendar" | "send" | "spend" | "delete";

export type TeamLine = { kind: "one"; member: Member } | { kind: "all" } | { kind: "who"; member?: Member } | { kind: "said"; member: Member }
  | { kind: "can"; what: Ability | "this" | null; member?: Member };

/** What a "who can ..." line is about. "this" is the record he named above the box; null is a question about all of it. */
export function abilityOf(rest: string): Ability | "this" | null {
  const r = " " + rest.toLowerCase().replace(/[?.!]+$/, "").trim() + " ";
  if (/ (?:delete|remove|trash|erase|get rid of) /.test(r)) return "delete";
  if (/ (?:pay|buy|spend|purchase|order|book and pay|charge) /.test(r)) return "spend";
  if (/ (?:email|e-mail|text|send|reply to|contact|call|write to|message (?!me\b|you\b|the room\b)) /.test(r)) return "send";
  if (/ (?:calendar|schedule|event|events|meeting|meetings|appointment|appointments|reschedule) /.test(r)) return "calendar";
  if (/ (?:add|change|update|edit|complete|finish|check off|rename|move|make|create|log|capture|record)\b.* (?:tasks?|to-?dos?|inbox|decisions?|list|things?|records?|stuff) /.test(r) || / (?:change|edit|update) (?:my|things|anything) /.test(r)) return "request";
  if (/ (?:claim|take|pick up|hand off|work on|start|own) .*(?:job|jobs|work|task for you|ticket)s? /.test(r)) return "coordinate";
  if (/ (?:ask me|ask you|question|questions) /.test(r)) return "ask";
  if (/ (?:post|talk|speak|write|chat|message) /.test(r) && / (?:room|here|me|you|each other|the team) /.test(r)) return "talk";
  if (/ (?:read|see|look at|view|know|access) /.test(r)) return "read";
  if (/^ (?:do|handle|take|fix|help with|work on)? ?(?:this|that|it|this one) ?(?:for me)? $/.test(r)) return "this";
  return null;
}

// WHO SEES HIS DAY AND WHO LOOKED AT IT are answered from the server's own record of both (records/flagged.ts), never from what a tier is called and never by
// asking them: "can Dot see my schedule" was told that no assistant can change his calendar (27 December 2026). "Can Dot look at my schedule and move the van
// lesson" says more than that, and is a job for Dot.
const HIS_DAY = "(?:my |the )?(?:(?:whole|entire|full) )?(?:schedule|calendar|day|agenda|reminders?)";
const SEES_DAY = new RegExp(`\\b(?:see|sees|look(?:s|ed|ing)? at|go(?:es|ing|ne)? (?:through|over)|read|reads|view|access(?: to)?|check(?:s|ed|ing)?|watch(?:es|ed|ing)?|know(?: about)?) ${HIS_DAY}(?:(?:,? (?:and|or) |, )(?:my |the )?(?:schedule|calendar|day|agenda|reminders?|tasks?|to-?dos?|lists?))*(?: (?:today|right now|now|yet|at all|this week|every day|for me|again|any ?more|from now on|still|please))*\\s*\\??$`, "i");

const ASKS_SEES = /^(?:(?:please|just|ok|okay|so|and|but|hey|wait|then|can you|could you),? )*(?:(?:can|could|may|does|do|did|has|is|are|was|were|who|who'?s|which|what|when|how|any ?(?:one|body)|let|allow|stop|don'?t|do not|never|give|grant|turn|revoke|remove|take|block|keep|hide)\b(?! us\b| know\b)|have (?:any|my|the|\w+)\b.*\b(?:looked|checked|seen|gone|been|read|watched)\b)/i;

const COMMAND = /^(?:please )?(?:remind|add|create|make|schedule|book|note|move|buy|log|order|complete|delete|find|show|search|email)\b/i;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const YOU_ALL = "(?:you all|you guys|y'?all|all of you|both of you|as a team|the team|(?:the|my|your) agents|the assistants|amongst? yourselves|in the room)";
const FIGHT = "(?:brainstorm|challeng\\w*|debat\\w*|argu\\w*|fight\\w*|push back|critique|poke holes|weigh in|hash (?:it|this|that) out|figure (?:it|this|that) out)";

/** What a line has to do with his agents, or null. A name in passing ("Schedule Tasks for Alfred") is not a line to that agent. */
export function readTeam(raw: string, members: readonly Member[]): TeamLine | null {
  // Who a long message is for is said at the start of it.
  // Calling the app by name first, HAiGEN or Jarvis, changes nothing about what he asks (26 December 2026).
  const t = raw.trim().slice(0, 600).replace(/[’]/g, "'").replace(/\s+/g, " ").replace(/^(?:(?:hey|hi|ok(?:ay)?|yo) )?(?:haigen|jarvis)[, :]+(?=\S)/i, "");
  if (!t) return null;
  const is = (p: string) => new RegExp(p, "i").test(t);
  const by = members.map((m) => ({ m, n: "(?:" + [m.name, ...(m.also ?? [])].map(esc).join("|") + ")" }));
  // No name can match when he has no agents, or the list could not be read: the lines about "my agents" are still read below.
  const N = by.length ? "(?:" + by.map((b) => b.n).join("|") + ")" : "(?!)";
  const named = by.filter((b) => is(`\\b${b.n}\\b`)).map((b) => b.m);
  const m = named[0];
  // WHO CAN DO THIS (10/10 item 06). Read before a command, because "who can add a task" starts no command and "can Dot delete things" names one.
  // He coaches, so "the team" alone is his people: a bare "who can ..." counts only when it asks about something an assistant could
  // be allowed (his tasks, his records, the Room), and a line that says agents counts whatever it asks.
  const AG = "(?:my |the |your )?(?:agents|assistants|ai team|agent team|ais|bots)";
  const CAN = "(?:can|could|may|is allowed to|are allowed to|is able to|gets to|has permission to|is free to)";
  if (SEES_DAY.test(t) && ASKS_SEES.test(t)) return null;
  const explicit = new RegExp(`^(?:so |ok |and )?(?:which (?:one )?of (?:you|them|${AG})|which ${AG}|what ${AG}|who (?:of|on|in|from) (?:${AG}|the room|here|you all|you guys|them)) ${CAN} (.+)$`, "i").exec(t)
    ?? new RegExp(`^(?:can|could|may) (?:any|one|either|anyone|anybody|any one) (?:of (?:you|them|${AG})|on ${AG}|in the room) (.+)$`, "i").exec(t);
  if (explicit) return { kind: "can", what: abilityOf(explicit[1]!) };
  const bare = new RegExp(`^(?:so |ok |and )?who(?: here| in here)? ${CAN} (.+)$`, "i").exec(t);
  const bareWhat = bare ? abilityOf(bare[1]!) : null;
  if (bare && bareWhat) return { kind: "can", what: bareWhat };
  if (m) {
    if (new RegExp(`^(?:so |ok |and )?what (?:can|could|may|is) ${N} (?:allowed to |able to )?do(?: here| for me| in the app)?\\s*\\??$`, "i").test(t)
      || new RegExp(`^what(?:'s| is| are) ${N}(?:'s)? (?:allowed to do|permissions?|powers?|access|tiers?)\\s*\\??$`, "i").test(t)) return { kind: "can", what: null, member: m };
    // "Can Dot delete my tasks?" asks what Dot may do; "Can Dot look at this?" asks Dot to do it, and goes to Dot below.
    const oneCan = new RegExp(`^(?:so |ok |and )?(?:can|could|may|is) ${N} ((?:allowed to |able to |free to |permitted to )?)(.+)$`, "i").exec(t);
    const oneWhat = oneCan ? abilityOf(oneCan[2]!) : null;
    // "Can Dot look at my schedule and tell me what to move" asks Dot for something, whatever Dot may do.
    if (oneCan && oneWhat && oneWhat !== "this" && !/\b(?:and|then|to) (?:then )?(?:tell|let|show|send|give|help|suggest|say|see (?:if|what)|find|figure)\b/i.test(oneCan[2]!) && (oneCan[1] || !/\b(?:this|that|it|these|those)\b/i.test(oneCan[2]!))) return { kind: "can", what: oneWhat, member: m };
  }
  if (COMMAND.test(t)) return null;
  if (m) {
    if (is(`^(?:so |and |wait,? )?(?:who(?:'s| is)|what(?:'s| is)|where(?:'s| is)|do you (?:even )?know(?: who)?) ${N}(?: is)?\\s*\\??$`) || is(`^(?:is|are) ${N} (?:here|there|around|real|online|awake|working|on(?: the team)?|an? (?:ai|agent))\\b`)) return { kind: "who", member: m };
    if (is(`^(?:what (?:did|has|have) ${N} (?:say|said|write|written|answer)|what(?:'s| is) ${N} (?:doing|working on|saying|up to)|(?:did|has) ${N} (?:answer|respond|repl|sa(?:y|id)|get back|got(?:ten)? back))`)) return { kind: "said", member: m };
    const lead = "^(?:(?:ok|okay|no|nah|yes|yeah|just|please|well|then|actually|let'?s|i'?ll|i want to|i'?m going to|we'?ll|can you|could you|go)[, ]+)*";
    const to = "(?:wait(?:ing)?(?: on| for)?|hold(?: on| off)?(?: for| until| till)|ask|tell|ping|message|check (?:with|in with)|run (?:it|this|that) (?:by|past)|(?:send|give|hand|take) (?:it|this|that|them|these)(?: over)? to|leave (?:it|this|that) (?:to|for|with)|see what|let|have|bring in|loop in|talk to|defer to|(?:it|that|this)(?:'s| is) (?:for|up to)|up to)";
    const routed = is(`${lead}${to} ${N}\\b`) || is(`^(?:hey |yo |ok |@)?${N}(?:[,:!?]|$)`) || is(`^@${N}\\b`) || is(`^${N} (?:can|should|will|needs to|has to|gets to) \\w+`) || is(`^(?:can|could|should|will|would) ${N} \\w+`)
      || is(`^what (?:does|would|do|will) ${N} (?:think|say|want|recommend|suggest)`) || is(`^get ${N} (?:to|in|on)\\b`) || (t.length < 160 && is(`\\bwait (?:for|on) ${N}\\b`));
    if (routed) return named.filter((x) => !(x.connection && named.some((y) => y !== x && y.seat && y.connection === x.connection))).length > 1 ? { kind: "all" } : { kind: "one", member: m };
  }
  // He coaches: "tell the team practice is at 5" is for people. The agents are meant when he says agents, or asks for ideas to be fought over.
  if (is(`\\b${FIGHT}\\b.*\\b${YOU_ALL}\\b`) || is(`\\b${YOU_ALL}\\b.*\\b${FIGHT}\\b`) || is(`\\byou(?:r|rs)?\\b.*\\b(?:brainstorm|challeng\\w*|debat\\w*|critique|argue with|fight)\\b.*\\beach other`)
    || is(`^(?:challenge|debate|critique|argue|fight over) each other'?s?\\b`)
    || is("^(?:please |can you |just )?(?:tell|ask|let|get|ping|message) (?:my |the |all (?:my |the )?|your )?(?:agents|assistants|ai team|agent team)\\b") || is("^what (?:do|does|would|did) (?:my |the |your )?(?:agents|assistants|ai team|agent team|team) (?:think|say|recommend)")) return { kind: "all" };
  // "Is there a team meeting tomorrow" is his calendar, not his agents (26 December 2026): a team is theirs only when nothing is said to be the team's.
  if (is("^(?:so )?who(?:'s| is| are) (?:you all|you guys|(?:my|the|your) (?:agents|assistants|ai team)|on (?:the|your) team|in (?:here|the room)|here)\\s*\\??$") || is("\\b(?:is|are|isn'?t|aren'?t) (?:there|you|this|it) (?:not )?(?:really |actually |just )?(?:a team(?=\\s*(?:[?.!,]|$|(?:here|in|of|behind|working|on this|that|at all|or)\\b))|an? (?:ai )?agents?|any agents|alone|agents)\\b")
    || is("\\byou (?:all |guys )?(?:\\w+ ){0,3}as a team\\b") || is("^(?:where|how many)(?:'s| is| are)? (?:my|the) (?:agents|ai team|agent team)\\b") || is("\\bagent family\\b.*\\?$")
    || is("^(?:so |and )?(?:do i (?:even |really |actually )?have|is there|have i got|do you (?:even )?know(?: about)?|what do you know about|what about|who(?:'s| is| are) (?:on|in)) (?:(?:an?|my|the|any) )?(?:ai team|agent team|agents|assistants|team of (?:ai |agents)\\w*)\\b[^.!]*$")) return { kind: "who" };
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

/** The same, where his line answers an earlier message: that message is what it is about, however long ago it was said. `who`: "he", or the name of who said it. */
export const onMessage = (text: string, who: string, said: string): string => {
  const quoted = said.trim();
  return `${text.trim()}\n\nHe is answering this, which ${who} said earlier in his chat:\n"${quoted.length > 1700 ? quoted.slice(0, 1700).trimEnd() + "\u2026" : quoted}"`;
};

export const TEAM_WORDS = {
  sent: (who: string | null) => (who ? `Sent to ${who} · The answer will show up here` : "Sent to your whole team · What they say will show up here"),
  has: (who: string | null) => (who ? `${who} has it · The answer will show up here` : "Your team has it · What they say will show up here"),
  unseen: (who: string | null) => (who ? `Waiting for ${who} in the Room · Not picked up yet · The answer will show up here` : "Waiting in the Room · Not picked up yet · What they say will show up here"),
  unreached: "I couldn’t reach your agents · This hasn’t gone to them yet",
  /** The register answered and holds nobody. */
  none: "No assistants are connected yet · Add one in Assistants",
  /** The register did not answer. Out of reach is never said as having none, and nobody is named from memory as able to do a thing. */
  unknown: "I can’t reach your agents list right now · I won’t guess · Try again in a moment",
  off: (who: string) => `${who} is not connected right now · Nothing was sent`,
} as const;

const LIST = (names: string[]) => (names.length <= 1 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names.at(-1));
/** What each of his five actions lets an assistant do, said as the end of a sentence that starts with names. */
const MAY: Record<HubAction, string> = {
  read: "can read what you’ve shared", talk: "can post in the Room", ask: "can ask you a question",
  coordinate: "can claim and hand off jobs", request: "can ask to add or change a task · You approve each one",
};
const NOT_OFFERED: Record<Exclude<Ability, HubAction>, string> = {
  calendar: "None of your agents can change your calendar · That is not offered to an assistant",
  send: "None of your agents can email or message anyone for you · That is not offered to an assistant",
  spend: "None of your agents can spend money · That is not offered to an assistant",
  delete: "None of your agents can delete anything · That is not offered to an assistant",
};

/** Who can do a thing, from his tiers as the server holds them and nothing else. `what` null is everything one agent may do.
 *  With the register out of reach there is no answer: a list from memory would be a guess about power. */
export function canWords(members: readonly Member[], what: Ability | null, reached: boolean, one?: Member): string {
  if (!reached) return TEAM_WORDS.unknown;
  if (what && what in NOT_OFFERED) return NOT_OFFERED[what as keyof typeof NOT_OFFERED] + "\nThey can ask to add or change a task, and you approve it";
  // A connection two of them share is shown as them, not as itself; a seat's tiers are its connection's.
  const shown = (one ? [one] : members.filter((m) => m.seat || !members.some((x) => x.seat && x.connection === m.connection))).filter((m) => m.may);
  if (!shown.length) return one ? `I can’t read what ${one.name} may do right now · I won’t guess` : TEAM_WORDS.none;
  const tail = (m: Member) => (m.standing === "unreachable" ? ` · ${m.words ?? "Not Connected"}` : "");
  if (what) {
    const action = what as HubAction;
    const yes = shown.filter((m) => m.may![action] !== "never"), no = shown.filter((m) => m.may![action] === "never");
    return [
      yes.length ? `${LIST(yes.map((m) => m.name))} ${MAY[action]}` : "",
      no.length ? `${LIST(no.map((m) => m.name))} ${no.length > 1 ? "are" : "is"} set to Never for that` : "",
      ...yes.filter((m) => m.standing === "unreachable").map((m) => `${m.name}${tail(m)}`),
    ].filter(Boolean).join("\n");
  }
  return shown.map((m) => {
    const yes = (Object.keys(MAY) as HubAction[]).filter((a) => m.may![a] !== "never"), no = (Object.keys(MAY) as HubAction[]).filter((a) => m.may![a] === "never");
    return [`${m.name}${tail(m)}`, ...yes.map((a) => `${m.name} ${MAY[a]}`), no.length ? `Set to Never: ${no.map((a) => NEVER_NAME[a]).join(", ")}` : "",
      "Nothing of yours changes without your tap · No assistant can delete, send, spend or change your calendar"].filter(Boolean).join("\n");
  }).join("\n\n");
}
const NEVER_NAME: Record<HubAction, string> = { read: "reading", talk: "the Room", ask: "questions", coordinate: "jobs", request: "asking for changes" };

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
    // The same words Who Is Here draws in the Room (`hub/agentState.ts`), then when it last wrote if it is not here.
    return [m.role ? `${m.name} ${m.role}` : `${m.name} is one of your agents`, m.words ?? (m.here ? "Here Now" : ""), !m.here && last ? `Last wrote ${at(last.at)}` : ""].filter(Boolean).join(" · ");
  };
  if (!one && !members.length) return TEAM_WORDS.none;
  if (one) return line(one) + "\nSay “ask " + one.name + "” and I’ll pass it on";
  // A connection two of them share is shown as them, not as itself.
  const shown = members.filter((m) => m.seat || !members.some((x) => x.seat && x.connection === m.connection));
  return "Your team is real, and it works in The Room\n" + shown.map(line).join("\n");
}
export function saidWords(who: Member, room: readonly RoomMessage[], members: readonly Member[], at: (iso: string) => string): string {
  const last = [...room].reverse().find((r) => wrote(r, who, members) && r.to !== "agent");
  return last ? `${who.name}, ${at(last.at)}:\n${last.body}` : `I don’t see anything from ${who.name} in the Room yet · Say “ask ${who.name}” and I’ll pass it on`;
}

/** A line sent to his agents, still open for an answer. `id` and `at` are the Room message's own. */
export interface Asked { id: string; at: string; to: string | null; name: string | null; /** What he told them about it since: his answer to a question of theirs, by its Room id. */ also?: string[] }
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
