// THE SERVER'S SIDE OF WHAT HIS ASSISTANTS FLAG: for a card (raised.ts, useIdeas.ts), and for a question he asks about it (records/flagged.ts). What they have in
// front of him, what of theirs is still open, when each last had his day in front of it, and the word that one is settled. Every one of these can fail, and a
// failed one is null: nothing is said and nothing is taken away on the strength of it.
import { clearRaised, intakeDigest, intakeGrantSet, isHeld, settleRaised, type RaisedFinding, type RaisedRef } from "../intake/ownerSide";
import { SAID_UNDO_MS, showToast } from "../shared/toast";
import type { Read } from "./oneThing";
import type { OpenWork } from "../intake/standing";
import { agentHub, continuityOverview, roomState, type ContinuityOverview, type RoomMessage, type RoomState, type RpcClient } from "../hub/hubClient";
import { flagLines, needsHim } from "../hub/agentState";
import type { FlagsNow, Looked, TheirAsks } from "./records/flagged";

export interface Flagged {
  read(): Promise<readonly RaisedFinding[] | null>;
  work(): Promise<OpenWork>;
  settle(rows: readonly RaisedRef[]): void;
}
type Ids = readonly { id: string }[] | undefined;
const ids = (l: Ids) => (l ? new Set(l.map((x) => x.id)) : null);
const openWork = (o: ContinuityOverview | null, r: RoomState | null): OpenWork => ({ question: o ? ids(o.questions) : null, request: o ? ids(o.requests) : null, flag: r ? ids(r.flags) : null });
export function flaggedBy(client: RpcClient): Flagged {
  return {
    // What he just cleared in Needs You is his to take back for a moment, and is not put to him again meanwhile.
    read: async () => { const r = await intakeDigest(client).catch(() => null); return r?.ok ? r.value.raised.filter((f) => !isHeld(f)) : null; },
    work: async () => {
      const [o, r] = await Promise.all([continuityOverview(client).catch(() => null), roomState(client).catch(() => null)]);
      return openWork(o?.ok ? o.value : null, r?.ok ? r.value : null);
    },
    settle: (rows) => { if (rows.length) void settleRaised(client, rows).catch(() => {}); },
  };
}

// ---- FOR A QUESTION OF HIS ----

/** Where a connection's comings in are kept (api/_visits.ts), one row each in his own settings: `{ seats: { "<seat>": "<when>" } }`. */
const VISITS = "agent.entry.v1:";
type Rows = PromiseLike<{ data: unknown; error: unknown }>;
async function visits(client: RpcClient): Promise<Map<string, Record<string, string>>> {
  const from = (client as unknown as { from?: (t: string) => { select(c: string): { like(c: string, v: string): Rows } } }).from;
  if (!from) return new Map();
  const r = await from.call(client, "scalar_setting").select("key,value").like("key", `${VISITS}%`);
  if (r.error || !Array.isArray(r.data)) return new Map();
  return new Map((r.data as { key: string; value: { seats?: Record<string, string> } | null }[]).map((x) => [x.key.slice(VISITS.length), x.value?.seats ?? {}]));
}
const NEAR = 5 * 60_000;

/** Every read behind an answer about them, each made once for one line of his. */
export function askedOf(client: RpcClient): { flags: () => Promise<FlagsNow | null>; looked: () => Promise<Looked[] | null>; said: () => Promise<RoomMessage[] | null>; asked: () => Promise<TheirAsks | null>; overview: () => Promise<ContinuityOverview | null> } {
  const once = <T,>(read: () => Promise<T>): (() => Promise<T>) => { let held: Promise<T> | null = null; return () => (held ??= read()); };
  const overview = once(async () => { const r = await continuityOverview(client).catch(() => null); return r?.ok ? r.value : null; }), room = once(async () => { const r = await roomState(client).catch(() => null); return r?.ok ? r.value : null; }), hub = once(async () => { const r = await agentHub(client).catch(() => null); return r?.ok ? r.value : null; });
  return {
    overview,
    said: async () => { const h = await hub(); return h && [...(h.room ?? [])].sort((a, b) => a.at.localeCompare(b.at)); },
    flags: once(async () => {
      const r = await intakeDigest(client).catch(() => null);
      if (!r?.ok) return null;
      const raised = r.value.raised.filter((f) => !isHeld(f)), theirs = raised.some((f) => /^(?:question|request|flag):/.test(f.key));
      return { raised, grants: r.value.grants, work: theirs ? openWork(await overview(), await room()) : null };
    }),
    // A check-in is one way in; reading the Room, the board or anything else is another, and each hands the day over (gateway/entry.ts).
    looked: once(async () => {
      const [all, came] = await Promise.all([hub(), visits(client).catch(() => new Map<string, Record<string, string>>())]);
      if (!all || !Array.isArray(all.agents)) return null;
      return all.agents.filter((a) => a.status !== "revoked").flatMap((a): Looked[] => {
        const { "": self, ...named } = came.get(a.connection_id) ?? {}, own = [self, a.last_checkin_at].filter((x): x is string => !!x).sort().at(-1) ?? null, seats = Object.entries(named);
        const last = Math.max(0, ...seats.map(([, at]) => Date.parse(at)));
        // Two of them on one connection are each said by name. A check-in is written on the connection, so one beside a named coming in is that same one.
        return [...seats.map(([name, at]) => ({ name, connection: a.connection_id, at })), ...(!seats.length || (own && Date.parse(own) > last + NEAR) ? [{ name: a.display_name, connection: a.connection_id, at: own }] : [])];
      });
    }),
    asked: once(async () => {
      const [o, r] = await Promise.all([overview(), room()]);
      return o && { questions: o.questions ?? [], requests: o.requests ?? [], trouble: needsHim(flagLines(r)).map((l) => ({ title: l.lines[0], ...(l.lines[1] ? { why: l.lines[1] } : {}) })) };
    }),
  };
}

// ---- FOR WHAT HE SAYS TO DO ABOUT IT ----

const door = (id: string, label: string) => ({ kind: "door", id, label }), and = (l: readonly string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
/** Done, with the same Undo he has on Needs You, good for as long as "undo" said here is. A server that did not answer throws: his line is held like any other. */
export async function withThem(client: RpcClient, r: Extract<Read, { kind: "theirs" }>): Promise<{ text: string; door: { kind: string; id: string; label: string } }> {
  if ("clear" in r) {
    const n = r.clear.length, back = clearRaised(client, r.clear, () => showToast({ error: true, message: "Couldn\u2019t clear those \u00b7 They are back in Needs You" }), SAID_UNDO_MS);
    showToast({ message: `Cleared ${n} Thing${n === 1 ? "" : "s"}`, actionLabel: "Undo", onAction: () => { if (!back()) showToast({ message: "Already Cleared \u00b7 A Change to One Brings It Back" }); } });
    return { text: `Cleared ${n} Flagged Thing${n === 1 ? "" : "s"} \u00b7 Your Records Are as They Were`, door: door("needs", "Open Needs You") };
  }
  const { see, to } = r, set = async (day: "free" | "never") => { const all = await Promise.all(see.map((g) => intakeGrantSet(client, g.id, day).catch(() => null))); return all.every((x) => !!x?.ok); };
  if (!await set(to)) throw new Error("The switch was not moved");
  const who = and(see.map((g) => g.name)), text = to === "free" ? `${who} Can See Your Day Now` : `${who} Cannot See Your Day Now`;
  showToast({ message: text, actionLabel: "Undo", onAction: () => { void set(to === "free" ? "never" : "free").then((ok) => showToast(ok ? { message: "Back as It Was" } : { error: true, message: "Couldn\u2019t change that back \u00b7 Its page in Assistants does" })); } });
  return { text: `${text}\n${to === "free" ? "Your schedule, your reminders, your open tasks and who you are waiting on, each time " + (see.length > 1 ? "they come in" : "it comes in") : see.length > 1 ? "They are not told what is on your schedule or what is due" : "It is not told what is on your schedule or what is due"}`, door: door("aihub", "Open Assistants") };
}
