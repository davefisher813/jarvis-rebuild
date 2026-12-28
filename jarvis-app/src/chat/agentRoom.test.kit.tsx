// HIS CONVERSATION WITH TWO ASSISTANTS WHO HAVE BEEN IN: the bench of battery.test.kit.tsx, the deployed edge function they call (api/agent.ts), and one server
// both sides ask (intake/standin.test.kit.ts). Dot came in, was handed his day, and raised a late task and a pile of old reminders. Claude came in after and
// raised an event. Nothing here is written by hand: each finding is a key and a revision the intake itself handed over.
import { act } from "@testing-library/react";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { Store } from "@core";
import { asked, earlier, fresh, held, NEVER, open, s, say, WAYS, Watched, writes, type Way } from "./battery.test.kit";
import { standIn, type StandIn } from "../intake/standin.test.kit";
import { IDEA_WAITS } from "./useIdeas";
import door from "../../api/agent";

const was = { ...IDEA_WAITS };
beforeEach(() => {
  // No card of its own comes up while a line is being asked: ChatFlow.raised.test.tsx is about those.
  Object.assign(IDEA_WAITS, { talk: 9e6, arrival: 9e6, gone: 9e6, again: 9e6 });
  vi.stubEnv("SUPABASE_URL", "https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key-for-tests");
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => { Object.assign(IDEA_WAITS, was); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

type Body = Record<string, unknown> & { intake?: { first: { key: string; rev: string; title: string; why: string }[]; piles?: { key: string; rev: string; say: string }[] } };
let seats = 0;
export interface RoomSeen { db: StandIn; store: Store; call: (method: string, params?: unknown, as?: number) => Promise<Body> }
/** `raise: false`: they are connected and have never been in. `day`: which of them may see his day. */
export async function room(way: Way, o: { raise?: false; day?: ("free" | "never")[] } = {}): Promise<RoomSeen> {
  // Two who have not been in before: this server remembers the ones of the last test.
  const id = (i: number) => `62000000-0000-4000-8000-${String(++seats * 10 + i).padStart(12, "0")}`;
  const db = standIn({ seats: ["Dot", "Claude"].map((name, i) => ({ id: id(i), name, token: `jarvis_agent_${name[0]!.toLowerCase().repeat(43)}`, ...(o.day?.[i] ? { day: o.day[i] } : {}) })) });
  vi.stubGlobal("fetch", db.fetch);
  const store = new Store(new Watched());
  await open(way, { main: true, store, seed: false, room: { client: db.client } });
  await act(async () => {
    await s.tasks.createTask("Buy Milk"); await s.tasks.createTask("Book the Van", { due: "2026-12-23" } as never);
    for (const [t, d] of [["Call Mom", "2026-12-12"], ["Pay the Ref", "2026-12-14"], ["Book the Bus", "2026-12-16"]] as const) await s.tasks.createReminder(t, { time: "09:00", repeat: { kind: "once" }, startDate: d } as never);
    await s.tasks.createReminder("Take Vitamins", { time: "08:00", repeat: { kind: "daily" } } as never);
    await s.tasks.createReminder("Stretch", { time: "21:00", repeat: { kind: "daily" } } as never);
    await s.tasks.createReminder("Water the Plants", { time: "10:00", repeat: { kind: "daily" }, paused: true } as never);
    await s.schedule.createEvent("Film Session", { date: "2026-12-26", start: "19:00", end: "20:00" } as never);
    await s.schedule.createEvent("Dinner with Marco", { date: "2026-12-27", start: "19:00" } as never);
  });
  // Somebody who has talked here before: a brand new account is asked for its first thing.
  await earlier([["user", "good night", 900], ["jarvis", "Good night", 899]]);
  for (const [type, kind] of [["task", "task"], ["event", "event"]] as const) for (const r of await held(store, type)) if (!db.recs.has(r.id)) db.put(kind, r.data as Record<string, unknown>, 30, r.id);
  const call = async (method: string, params: unknown = {}, as = 0): Promise<Body> =>
    (await (await door(new Request("https://app.example/api/agent", { method: "POST", headers: { authorization: `Bearer ${db.seats[as]!.token}`, "content-type": "application/json" }, body: JSON.stringify({ protocol_version: 1, method, params }) }))).json()) as Body;
  if (o.raise !== false) {
    const raise = (f: { key: string; rev: string }, reason: string, as = 0) => call("intake.answer", { key: f.key, rev: f.rev, disposition: "raised", reason }, as);
    const got = (await call("checkin")).intake!, van = [...db.recs.values()].find((r) => r.data.text === "Book the Van")!.id;
    await raise(got.first.find((x) => x.key.endsWith(van))!, "Nobody has booked it and practice is Tuesday");
    await raise(got.piles![0]!, "Old and never marked done");
    await raise((await call("checkin", {}, 1)).intake!.first.find((x) => x.key.startsWith("event:"))!, "It has no place on it", 1);
  }
  fresh();
  return { db, store, call };
}

/** What came back for one line, without the line that was already standing there. */
export const told = async (line: string) => (await say(line)).replace(/^Good night \| /, "");
/** One line of his and what it comes to. `server`: what his phone told the server, in its own words. `card`: something is put to him, and nothing is done yet. */
export type Step = [line: string, says: RegExp, does?: { writes?: string[]; server?: RegExp; card?: true }];
/** Each conversation, from the same start, in the three states of the AI. None of it is the model's: what is right on the screen, the app got right by itself. */
export async function talk(way: Way, steps: readonly Step[], o: Parameters<typeof room>[1] = {}): Promise<RoomSeen> {
  const r = await room(way, o);
  for (const [line, says, does = {}] of steps) {
    fresh();
    const from = r.db.calls.length, got = await told(line);
    expect(got, line).toMatch(says);
    expect(got, line).not.toMatch(NEVER);
    expect(got, line).not.toContain("(the model)");
    expect(writes(), line).toEqual(does.writes ?? []);
    const sent = r.db.calls.slice(from).filter((c) => /^intake_(?:grant_set|digest_dismiss)$/.test(c.path)).map((c) => `${c.path} ${JSON.stringify(c.args)}`).join("\n");
    if (does.server) expect(sent, line).toMatch(does.server); else expect(sent, line).toBe("");
    expect(!!document.querySelector(".ask-card"), line).toBe(!!does.card);
  }
  expect(asked()).toBe(0);
  return r;
}
export { WAYS };
