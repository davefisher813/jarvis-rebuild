// THE ROOM'S SERVER, AS HIS PHONE SEES IT (tests only): one message for each key, a delivery record that says "acknowledged" only when an agent said so, what they
// write back, and the questions they ask him. The app's own client (hubClient.ts) runs against it, so what is tested is everything on this side of the wire.
import type { AgentHub, RoomMessage, RoomState, WorkQuestion } from "./hubClient";

export interface FakeAgent { id: string; name: string; /** It is waiting on the Room right now. */ awake: boolean; /** False: he has it, and its connection is down. */ connected: boolean }
type Kept = RoomMessage & { key?: string };
export class FakeRoom {
  /** False: nothing on the server answers. */
  up = true;
  agents: FakeAgent[] = [{ id: "c-alfred", name: "Alfred", awake: true, connected: true }];
  messages: Kept[] = [];
  questions: WorkQuestion[] = [];
  /** What he answered, as it reached the server. */
  answered: { id: string; key: string; words: string | null }[] = [];
  private acked = new Map<string, string>();
  private n = 0;
  readonly client = {
    rpc: async (fn: string, args: Record<string, unknown>) => { if (!this.up) throw new TypeError("Failed to fetch"); return { data: this.call(fn, args), error: null }; },
    from: () => ({ select: () => ({ in: async (_c: string, ids: readonly string[]) => (this.up
      ? { data: this.messages.filter((m) => m.reply_to && ids.includes(m.reply_to)).map((m) => ({ id: m.id, author_display: m.from, author_kind: m.from_kind, author_connection: m.from_connection, author_seat: null, to_kind: m.to, to_connection: m.to_connection, to_seat: null, work_item_id: null, body: m.body, purpose: null, reply_to: m.reply_to, created_at: m.at })), error: null }
      : { data: null, error: { message: "Failed to fetch" } }) }) }),
  };
  /** What he, or his chat for him, sent them. */
  get his(): Kept[] { return this.messages.filter((m) => m.from_kind === "user"); }
  /** An agent says it has the message. */
  ack(id: string, name = "Alfred") { this.acked.set(id, name); }
  /** An agent writes back. */
  reply(body: string, to: string | null = this.his.at(-1)?.id ?? null, name = "Alfred"): string {
    const m: Kept = { id: this.id(), from: name, from_kind: "agent", from_connection: this.agents.find((a) => a.name === name)?.id ?? null, to: "owner", to_connection: null, to_name: null, work_item_id: null, body, at: new Date().toISOString(), reply_to: to };
    this.messages.push(m);
    return m.id;
  }
  ask(question: string, options: [string, string][], over: Partial<WorkQuestion> = {}): string {
    const id = this.id();
    this.questions.push({ id, work_item_id: null, asked_by: "Alfred", decision_maker: "dave", question, alternatives: options.map(([key, label]) => ({ key, label })), recommendation: null, delay_cost: null, deadline: null, fallback: null, blocked_work: [], status: "queued", answer_key: null, overdue: false, ...over });
    return id;
  }
  private id(): string { return `00000000-0000-4000-8000-${String(++this.n).padStart(12, "0")}`; }
  private call(fn: string, a: Record<string, unknown>): unknown {
    switch (fn) {
      case "agent_hub_overview": return { agents: this.agents.map((x) => ({ connection_id: x.id, display_name: x.name, status: x.connected ? "connected" : "manual", rhythm: { every: "none" }, timezone: "America/New_York", policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "ask" },
        last_checkin_at: null, next_due_at: null, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } })), room: this.messages.slice(-100) } satisfies AgentHub;
      case "room_state": return { at: new Date().toISOString(), seats: this.agents.map((x) => ({ connection_id: x.id, name: x.name, seat: "", state: x.awake && x.connected ? "holding" as const : "away" as const, occupied: false, available: x.awake })), flags: [], watchdog: { last_tick_at: null, overdue: false } } satisfies RoomState;
      case "room_ladder": return { at: new Date().toISOString(), messages: this.his.map((m) => ({ id: m.id, at: m.at, to: this.agents.filter((x) => x.connected).map((x) => ({ name: x.name, seat: "", state: this.acked.get(m.id) === x.name ? "acknowledged" : "delivered" })) })) };
      case "room_post_once": {
        const had = this.messages.find((m) => m.key === a.p_key);
        if (had) return had;
        const m: Kept = { id: this.id(), from: "Dave", from_kind: "user", from_connection: null, to: a.p_to ? "agent" : "everyone", to_connection: (a.p_to as string | null) ?? null, to_name: null, work_item_id: null, body: String(a.p_body), at: new Date().toISOString(), key: String(a.p_key) };
        this.messages.push(m);
        return m;
      }
      case "continuity_overview": return { items: [], holds: [], rulings: [], questions: this.questions };
      case "question_answer": {
        const q = this.questions.find((x) => x.id === a.p_question);
        if (!q) return { error: "NOT_FOUND" };
        Object.assign(q, { status: "answered", answer_key: a.p_key });
        this.answered.push({ id: q.id, key: String(a.p_key), words: (a.p_words as string | null) ?? null });
        return { question_id: q.id, status: "answered", answer_key: a.p_key };
      }
      default: return { error: "UNSUPPORTED" };
    }
  }
}
