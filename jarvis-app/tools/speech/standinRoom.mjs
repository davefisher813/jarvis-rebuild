// A stand-in for the Room's server, for the walks: one message for each key, a delivery record that says "acknowledged" only when an agent said so,
// what they write back, and the questions they ask him. The same rules as src/hub/room.test.kit.ts, behind the app's own addresses. Nothing real is reached.
import crypto from "node:crypto";
export async function standInRoom(context, { agents = [{ id: "c-alfred", name: "Alfred", awake: true, connected: true }] } = {}) {
  const now = () => new Date().toISOString();
  const room = {
    agents, messages: [], questions: [], answered: [], acked: new Map(),
    // What his assistants raised from his day (0093), and what his phone told the server about it: which were cleared, and who may see his day.
    raised: [], told: [],
    flag(kind, id, by, reason = null, minutesAgo = 30) { room.raised.push({ key: `${kind}:${id}`, rev: String(Date.now() * 1000), by, reason, at: new Date(room.clock() - minutesAgo * 60_000).toISOString(), dismissed: false }); },
    clock: () => Date.now(),
    get his() { return room.messages.filter((m) => m.from_kind === "user"); },
    ack(id, name = "Alfred") { room.acked.set(id, name); },
    reply(body, to = room.his.at(-1)?.id ?? null, name = "Alfred") {
      const m = { id: crypto.randomUUID(), from: name, from_kind: "agent", from_connection: agents.find((a) => a.name === name)?.id ?? null, to: "owner", to_connection: null, to_name: null, work_item_id: null, body, at: now(), reply_to: to };
      room.messages.push(m); return m.id;
    },
  };
  const call = (fn, a) => {
    switch (fn) {
      case "agent_hub_overview": return { agents: agents.map((x) => ({ connection_id: x.id, display_name: x.name, status: x.connected ? "connected" : "manual", rhythm: { every: "none" }, timezone: "America/New_York", policy: { read: "free", talk: "free", ask: "free", coordinate: "free", request: "ask" },
        last_checkin_at: null, next_due_at: null, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } })), room: room.messages.slice(-100) };
      case "room_state": return { at: now(), seats: agents.map((x) => ({ connection_id: x.id, name: x.name, seat: "", state: x.awake && x.connected ? "holding" : "away", occupied: false, available: x.awake })), flags: [], watchdog: { last_tick_at: now(), overdue: false } };
      case "room_ladder": return { at: now(), messages: room.his.map((m) => ({ id: m.id, at: m.at, to: agents.filter((x) => x.connected).map((x) => ({ name: x.name, seat: "", state: room.acked.get(m.id) === x.name ? "acknowledged" : "delivered" })) })) };
      case "room_post_once": {
        const had = room.messages.find((m) => m.key === a.p_key);
        if (had) return had;
        const m = { id: crypto.randomUUID(), from: "Dave", from_kind: "user", from_connection: null, to: a.p_to ? "agent" : "everyone", to_connection: a.p_to ?? null, to_name: null, work_item_id: null, body: String(a.p_body), at: now(), key: String(a.p_key) };
        room.messages.push(m); return m;
      }
      case "intake_digest": return { raised: room.raised.filter((f) => !f.dismissed).map(({ dismissed: _d, ...f }) => f), more: false, sections: [], grants: agents.map((x) => ({ connection: x.id, name: x.name, day: x.day ?? "free" })) };
      case "intake_digest_dismiss": {
        const f = room.raised.find((x) => x.key === a.p_key && (a.p_rev == null || x.rev === a.p_rev) && !x.dismissed);
        room.told.push(`clear ${a.p_key}`);
        if (!f) return { ok: false, error: "NOT_FOUND" };
        f.dismissed = true; return { ok: true };
      }
      case "intake_grant_set": { const x = agents.find((g) => g.id === a.p_connection); room.told.push(`day ${x?.name} ${a.p_day}`); if (!x) return { ok: false, error: "NOT_FOUND" }; x.day = a.p_day; return { ok: true }; }
      case "continuity_overview": return { items: [], holds: [], rulings: [], questions: room.questions };
      case "question_answer": {
        const q = room.questions.find((x) => x.id === a.p_question);
        if (!q) return { error: "NOT_FOUND" };
        Object.assign(q, { status: "answered", answer_key: a.p_key });
        room.answered.push({ id: q.id, key: String(a.p_key), words: a.p_words ?? null });
        return { question_id: q.id, status: "answered", answer_key: a.p_key };
      }
      default: return undefined;
    }
  };
  const headers = { "access-control-allow-origin": "*" };
  await context.route("https://standin.supabase.co/rest/v1/rpc/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fallback();
    let b = {}; try { b = JSON.parse(req.postData() || "{}"); } catch {}
    const out = call(new URL(req.url()).pathname.split("/").pop(), b);
    return out === undefined ? route.fallback() : route.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify(out) });
  });
  await context.route("https://standin.supabase.co/rest/v1/agent_room_message**", async (route) => {
    const req = route.request();
    if (req.method() !== "GET") return route.fallback();
    const ids = (new URL(req.url()).searchParams.get("reply_to") ?? "").replace(/^in\.\(|\)$/g, "").split(",");
    const rows = room.messages.filter((m) => m.reply_to && ids.includes(m.reply_to)).map((m) => ({ id: m.id, author_display: m.from, author_kind: m.from_kind, author_connection: m.from_connection, author_seat: null, to_kind: m.to, to_connection: m.to_connection, to_seat: null, work_item_id: null, body: m.body, purpose: null, reply_to: m.reply_to, created_at: m.at }));
    return route.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify(rows) });
  });
  return room;
}
