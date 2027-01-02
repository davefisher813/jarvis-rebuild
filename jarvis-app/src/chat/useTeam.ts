// THE LINE BETWEEN THIS CHAT AND HIS AGENTS (chat/team.ts says why). It reads the register when the chat opens, sends his words to the Room under his own
// sign-in, says "has it" only when the server's own delivery record says so, and brings each answer back into the chat it was asked from. It reads
// when the chat opens, when he comes back, on joining realtime and on a signal from the Room. No clock looks for a message.
import { fileLine, LINK_S, postWhole } from "../box/outbox";
import { newId } from "../box/keep";
import { useCallback, useEffect, useRef } from "react";
import { agentHub, answerQuestion, continuityOverview, roomLadder, roomReplies, roomState, type RoomMessage, type RpcClient, type WorkQuestion } from "../hub/hubClient";
import { canListen } from "../hub/useRoomRefresh";
import type { ChatMessage, ChatService } from "./ChatService";
import { notConnected, answersTo, rosterOf, speaker, TEAM_WORDS, type Asked, type Member } from "./team";
import { ANSWER_OWED, HAND_ROOM, handAfter, handBody, handOpen, handWords, readReply, repliesFor, replyOptions, type Hand } from "./hand";
import { askOf, askWords, type Ask, type AskOption } from "./ask";
import { transcript } from "./thread";
import { HAND_JOB } from "../intake/words";

/** `reached`: whether the register answered. Out of reach is not the same as having no agents. `awake`: whether one of them is waiting on the Room
 *  right now, by the server's own record; undefined when that could not be read. */
export interface Team { members: Member[]; room: RoomMessage[]; reached: boolean; awake?: boolean }
const NONE: Team = { members: [], room: [], reached: true };
const CONFIRMATION_MS = 25_000, RETRY_SEND_MS = 4_000;

// WHO THIS ACCOUNT'S AGENTS WERE, THE LAST TIME THE REGISTER ANSWERED (10/10 item 06). With the register out of reach the names still mean
// who they meant, for THIS account: the names were once written into the code, which told every account it had Dave's four. Names and
// connections only: how each stands and what each may do are never kept, so an old list is never read as a present state or a power.
const lastKey = (userId: string) => `haigen.team.v1:${userId}`;
export function lastRoster(userId: string | null): Member[] {
  if (!userId) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(lastKey(userId)) ?? "null") as { members?: unknown } | null;
    if (!raw || !Array.isArray(raw.members)) return [];
    return raw.members.filter((m): m is Member => !!m && typeof (m as Member).name === "string")
      .map((m) => ({ name: m.name, connection: null, ...(m.also ? { also: m.also } : {}), ...(m.role ? { role: m.role } : {}), ...(m.seat ? { seat: true } : {}) }));
  } catch { return []; }
}
function keepRoster(userId: string | null, members: readonly Member[]) {
  if (!userId) return;
  try { localStorage.setItem(lastKey(userId), JSON.stringify({ members: members.map((m) => ({ name: m.name, ...(m.also ? { also: m.also } : {}), ...(m.role ? { role: m.role } : {}), ...(m.seat ? { seat: true } : {}) })) })); } catch { /* private mode */ }
}

/** A job of his is looked after for two weeks. After that the Room is where it is. */
const HAND_FOR_MS = 14 * 86_400_000;
const FILE_WAIT_MS = 90_000;
const isJob = (m: ChatMessage): m is ChatMessage & { data: { provenance: { hand: Hand; asked?: Asked & { has?: boolean } } } } => !!m.data.provenance?.hand;
const OPEN_QUESTION = new Set(["queued", "delivered", "seen"]);
/** One of them asking him for a decision (0075), as a choice in his conversation. The server's own alternatives, in its order. */
export function askedBy(q: WorkQuestion): Ask {
  const best = q.recommendation && q.alternatives.find((a) => a.key === q.recommendation)?.label;
  return { kind: "choice", state: "open", at: Date.now(), title: q.question.trim(), by: q.asked_by, question: q.id, about: { kind: "question", id: q.id },
    lines: [...(best ? [`${q.asked_by} Suggests ${best}`] : q.recommendation ? [q.recommendation] : []), ...(q.delay_cost ? [q.delay_cost] : [])],
    options: q.alternatives.map((a) => ({ key: a.key, label: a.label, ...(a.unblocks ? { sub: a.unblocks } : {}) })) };
}

export function useTeam(client: RpcClient | null, chat: ChatService, reload: () => Promise<unknown>, userId: string | null = null, o: { /** The main conversation looks after every chat's jobs: he need not open the chat a job came from for its answer to land in it. */ all?: ChatService; /** The conversation as it may be handed on: his private areas are not in it. */ shareable?: (said: ChatMessage[]) => Promise<ChatMessage[]>; /** A link one of them can open for so many seconds, to a file of his. */ link?: (path: string, seconds: number) => Promise<string | null> } = {}) {
  const opts = useRef(o);
  opts.current = o;
  const team = useRef<Team | null>(null), first = useRef<Promise<Team> | null>(null);
  const live = useRef(true), busy = useRef(false), again = useRef(false);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>();

  const read = useCallback(async (): Promise<Team> => {
    if (!client) return NONE;
    const [h, s] = await Promise.all([agentHub(client).catch(() => null), roomState(client).catch(() => null)]);
    // Out of reach: who they were, with nothing said about how they stand or what they may do now.
    if (!h?.ok || !Array.isArray(h.value?.agents)) return { members: (team.current?.members ?? lastRoster(userId)).map(({ standing: _s, words: _w, may: _m, here: _h, ...m }) => m), room: team.current?.room ?? [], reached: false };
    team.current = { members: rosterOf(h.value, s?.ok ? s.value : null), room: h.value.room ?? [], reached: true, ...(s?.ok ? { awake: s.value.seats.some((x) => x.state === "holding") } : {}) };
    keepRoster(userId, team.current.members);
    return team.current;
  }, [client, userId]);

  /** His answer to a question of theirs. False: it did not go. */
  const deliver = useCallback(async (a: Ask, o: Pick<AskOption, "key" | "label" | "say">, line: string): Promise<boolean> => {
    if (!client || !a.question) return false;
    const words = o.say ?? o.label;
    if (!a.question.startsWith("room:")) { const r = await answerQuestion(client, a.question, o.key, words === o.label ? undefined : words).catch(() => null); return !!r?.ok; }
    const sent = await postWhole(client, HAND_JOB.answer(a.title, words), a.question.slice(5) || null, `answer-${line}`).catch(() => null);
    if (!sent) return false;
    // The job it was about goes on, and what they write back to THIS is about it too (27 December 2026: an agent that answered his answer was never heard).
    const every = opts.current.all ?? chat, job = (await every.list()).find((m) => m.id === a.about?.id), p = job?.data.provenance, h = p?.hand;
    if (job && p && h && handOpen(h)) {
      const next: Hand = h.state === "asks" ? { ...h, state: "working", at: Date.now() } : h, also = [...new Set([...(p.asked?.also ?? []), sent.id])].slice(-20);
      await every.revise(job.id, handWords(next), { ...p, hand: next, ...(p.asked ? { asked: { ...p.asked, also } } : {}) }).catch(() => {});
    }
    return true;
  }, [client, chat]);
  /** Answers of his that had not reached them. */
  const owed = useCallback(async (mine: readonly ChatMessage[]): Promise<boolean> => {
    let changed = false;
    for (const m of mine) {
      const a = askOf(m), w = a?.answer;
      if (!a || !w?.owed || !(await deliver(a, a.options?.find((x) => x.key === w.key) ?? { key: "", label: w.words ?? "", say: w.words ?? "" }, m.id))) continue;
      const { owed: _o, ...answer } = w;
      await (opts.current.all ?? chat).revise(m.id, m.data.text.replace(`\n${ANSWER_OWED}`, ""), { ...m.data.provenance!, ask: { ...a, answer } }).catch(() => {});
      changed = true;
    }
    return changed;
  }, [chat, deliver]);

  /** THE JOBS HE HAS WITH THEM (hand.ts): what has not gone goes, who has it is read from the server's own delivery record, and what they wrote
   *  back is brought under its line, a question as something to tap. True when a line changed. */
  const jobs = useCallback(async (now: Team): Promise<boolean> => {
    if (!client) return false;
    const { all } = opts.current, every = all ?? chat, had = await every.list(), beside = (m: ChatMessage) => (all ? all.in(m.data.chat ?? null) : chat);
    let changed = now.reached && await owed(had);
    const mine = changed ? await every.list() : had;
    const recent = mine.filter((m) => isJob(m) && handOpen(m.data.provenance.hand) && Date.now() - Date.parse(m.data.ts) < HAND_FOR_MS) as (ChatMessage & { data: { provenance: { hand: Hand; asked?: Asked & { has?: boolean } } } })[];
    // Written over the line as it stands now: his answer to one of them may have gone while this was reading, and it is on the line.
    const write = async (m: ChatMessage, hand: Hand, asked?: Asked) => { changed = true; const p = (await every.list()).find((x) => x.id === m.id)?.data.provenance ?? m.data.provenance!; await every.revise(m.id, handWords(hand), { ...p, hand, ...(asked ? { asked } : {}) }).catch(() => {}); };
    for (const m of recent.filter((x) => !x.data.provenance.asked)) {
      const h = m.data.provenance.hand, { alone: _a, asleep: _s, tried: _t, off: _o, ...bare } = h;
      if (!now.reached) { if (!h.tried && !h.alone) await write(m, { ...bare, tried: true }); continue; }
      if (!now.members.length) { if (!h.alone && h.why !== "asked") await write(m, { ...bare, alone: true }); continue; }
      const to = h.to ? now.members.find((x) => x.name === h.to!.name) : undefined;
      if (h.to && (!to?.connection || (h.to.connection && h.to.connection !== to.connection) || notConnected(to))) { if (!h.off) await write(m, { ...bare, off: true }); continue; }
      const same = mine.filter((x) => (x.data.chat ?? null) === (m.data.chat ?? null)), said = same.slice(0, same.findIndex((x) => x.id === m.id)), talk = h.why === "asked" ? "" : transcript(await (opts.current.shareable?.(said) ?? Promise.resolve(said)).catch(() => []), HAND_ROOM);
      // A picture still on its way up is waited for a little: without it the job is half a job.
      const his = h.line ? mine.find((x) => x.id === h.line)?.data.files ?? [] : [];
      if (his.some((f) => !f.path) && Date.now() - Date.parse(m.data.ts) < FILE_WAIT_MS) continue;
      const files = await Promise.all(his.map(async (f) => { const url = f.path ? await opts.current.link?.(f.path, LINK_S).catch(() => null) : null; return url ? fileLine(f, url) : HAND_JOB.noFile(f.name); }));
      const sent = await postWhole(client, handBody(h, talk, files), to?.connection ?? null, h.key, to?.seat ? to.name : null).catch(() => null);
      if (!sent) { if (!h.tried) await write(m, { ...bare, tried: true }); continue; }
      const asked: Asked = { id: sent.id, at: sent.at, to: to?.connection ?? null, name: h.to?.name ?? null };
      // What he said to one of them himself reads the way it always has.
      if (h.why === "asked") { changed = true; const { hand: _h, ...p } = m.data.provenance; await every.revise(m.id, TEAM_WORDS.sent(asked.name), { ...p, asked }).catch(() => {}); continue; }
      await write(m, { ...bare, state: "sent", at: Date.now(), ...(now.awake === false ? { asleep: true as const } : {}) }, asked);
    }
    const out = recent.filter((x) => x.data.provenance.asked);
    if (!out.length || !now.reached) return changed;
    const since = new Date(Math.min(...out.map((m) => Date.parse(m.data.provenance.asked!.at))) - 1_000).toISOString();
    const [ladder, back] = await Promise.all([roomLadder(client, since).catch(() => null), roomReplies(client, out.flatMap((m) => [m.data.provenance.asked!.id, ...(m.data.provenance.asked!.also ?? [])])).catch(() => null)]);
    const there = new Set(mine.map((x) => x.id)), room = [...new Map([...now.room, ...(back ?? [])].map((r) => [r.id, r] as const)).values()].sort((a, b) => a.at.localeCompare(b.at));
    for (const m of out) {
      const { hand, asked } = m.data.provenance, has = ladder?.ok ? ladder.value.messages.find((x) => x.id === asked!.id)?.to.find((d) => d.state === "acknowledged" || d.state === "answered") : undefined;
      let next: Hand = hand;
      if (next.state === "sent") {
        if (has) next = { ...next, state: "working", who: now.members.find((x) => x.seat && x.name.toLowerCase() === (has.seat ?? "").toLowerCase())?.name ?? has.name, at: Date.now() };
        else if (now.awake !== undefined && !!next.asleep === now.awake) { const { asleep: _s, ...bare } = next; next = now.awake ? bare : { ...bare, asleep: true }; }
      }
      for (const r of repliesFor(room, asked!)) {
        const said = readReply(r.body), who = speaker(r, now.members);
        if (there.has(r.id)) continue;
        there.add(r.id);
        // An answer is saved under the Room message's own id, so two of his phones bring one line and never two.
        if (said.kind === "asks") {
          const [title, ...lines] = said.text.split("\n").filter((l) => l.trim());
          const ask: Ask = { kind: said.options ? "choice" : "question", state: "open", at: Date.now(), title: title!, ...(lines.length ? { lines } : {}), ...(said.options ? { options: replyOptions(said.options) } : {}), by: who, question: `room:${r.from_connection ?? ""}`, about: { kind: "hand", id: m.id } };
          await beside(m).append({ role: "jarvis", text: askWords(ask), provenance: { kind: "team", who, ask } }, r.id).catch(() => {});
        } else if (said.text) await beside(m).append({ role: "jarvis", text: said.text, provenance: { kind: "team", who } }, r.id).catch(() => {});
        next = handAfter(next, said, who, Date.parse(r.at));
        changed = true;
      }
      if (next !== hand) await write(m, next);
    }
    return changed;
  }, [client, chat, owed]);

  /** WHAT THEY ARE ASKING HIM (0075), in the main conversation: each open question once, under its own id, and closed here when it was answered
   *  anywhere else. */
  const questions = useCallback(async () => {
    if (!client || !opts.current.all) return;
    const r = await continuityOverview(client).catch(() => null);
    if (!r?.ok) return;
    const all = r.value.questions ?? [], mine = await chat.list(), known = new Map(mine.map((m) => [m.id, m] as const));
    let changed = false;
    for (const q of all.filter((x) => OPEN_QUESTION.has(x.status) && x.decision_maker.toLowerCase() === "dave" && !known.has(x.id))) {
      const ask = askedBy(q);
      await chat.append({ role: "jarvis", text: askWords(ask), provenance: { kind: "team", who: q.asked_by, ask } }, q.id).catch(() => {});
      changed = true;
    }
    for (const m of mine) {
      const a = askOf(m), q = a?.state === "open" && a.question ? all.find((x) => x.id === a.question) : undefined;
      if (!a || !q || OPEN_QUESTION.has(q.status)) continue;
      const label = q.alternatives.find((x) => x.key === q.answer_key)?.label;
      await chat.revise(m.id, label ? `${a.title}\n${label}` : `${a.title}\nNo Longer Needed`, { ...m.data.provenance!, ask: { ...a, state: label ? "done" : "declined", at: Date.now() } }).catch(() => {});
      changed = true;
    }
    if (changed && live.current) await reload();
  }, [client, chat, reload]);

  /** What this chat asked them that is still open, and what is owed back to it. One pass at a time, so nothing is brought twice. */
  const sync = useCallback(async () => {
    if (!client) return;
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    try {
      do {
        again.current = false;
        const now = await read();
        if (!live.current) return;
        if (await jobs(now) && live.current) await reload();
        if (!now.reached) continue;
        const mine = await chat.list();
        const open = mine.filter((m) => !isJob(m)).filter((m): m is ChatMessage & { data: { provenance: { asked: Asked & { has?: boolean } } } } => !!m.data.provenance?.asked && Date.now() - Date.parse(m.data.ts) < 24 * 3600_000);
        // An event may have landed during jobs(), even if this chat has no direct asks. Recheck the queued signal.
        if (!open.length) continue;
        const waiting = open.filter((m) => !m.data.provenance.asked.has);
        let changed = false;
        if (waiting.length) {
          const l = await roomLadder(client, new Date(Math.min(...waiting.map((m) => Date.parse(m.data.provenance.asked.at))) - 1_000).toISOString()).catch(() => null);
          for (const m of waiting) {
            const a = m.data.provenance.asked;
            const got = l?.ok && l.value.messages.find((x) => x.id === a.id)?.to.some((d) => d.state === "acknowledged" || d.state === "answered");
            if (got) { await chat.revise(m.id, TEAM_WORDS.has(a.name), { ...m.data.provenance, asked: { ...a, has: true } }); changed = true; }
          }
        }
        // An answer is saved under the Room message's own id, so two of his devices bring one line and never two.
        for (const { m, who } of answersTo(open.map((x) => x.data.provenance.asked), now.room, now.members, new Set(mine.map((x) => x.id)))) {
          await chat.append({ role: "jarvis", text: m.body, provenance: { kind: "team", who } }, m.id).catch(() => {});
          changed = true;
        }
        if (changed && live.current) await reload();
      } while (again.current && live.current);
    } finally { busy.current = false; }
  }, [client, chat, read, reload, jobs]);

  useEffect(() => {
    live.current = true;
    if (!client) return;
    first.current = read();
    void first.current.then(() => sync()).catch(() => {}).then(() => questions()).catch(() => {});
    let active = true;
    const back = () => { if (active && document.visibilityState === "visible") void sync().catch(() => {}).then(() => questions()).catch(() => {}); };
    // A job that could not go goes the moment the phone is back online.
    window.addEventListener("online", back);
    document.addEventListener("visibilitychange", back);
    const ch = canListen(client) ? (() => {
      try {
        const c = client.channel("room-chat");
        c.on("postgres_changes", { event: "INSERT", schema: "public", table: "agent_room_message" }, () => back());
        c.on("postgres_changes", { event: "*", schema: "public", table: "agent_checkin" }, back);
        c.subscribe((status) => { if (status === "SUBSCRIBED") back(); });
        return c;
      } catch { return null; }
    })() : null;
    return () => {
      active = false;
      live.current = false;
      clearTimeout(retry.current);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      if (ch && canListen(client)) { try { void client.removeChannel(ch); } catch { /* closing is best effort */ } }
    };
  }, [client, read, sync, questions]);

  /** Who they are, for a line he just sent. It waits a moment for the first read only. */
  const known = useCallback(async (): Promise<Team> => {
    if (!client) return NONE;
    if (team.current) return team.current;
    const first_ = first.current ?? (first.current = read());
    const got = await Promise.race([first_, new Promise<null>((r) => setTimeout(() => r(null), 2_500))]).catch(() => null);
    return got ?? { members: lastRoster(userId), room: [], reached: false };
  }, [client, read, userId]);

  /** Sends his words. Null when they did not go: the caller says so and offers another try. */
  const post = useCallback(async (body: string, to: Member | null, key: string = newId()): Promise<Asked | null> => {
    if (!client) return null;
    let who = to;
    // Known by name while the register was out of reach: it has to answer now, or the words stay here.
    if (to && !to.connection) { const now = await read(); who = now.reached ? now.members.find((m) => m.name === to.name) ?? null : null; if (!who) return null; }
    if (to && (!who?.connection || notConnected(who))) return null;
    // A named agent on a shared connection is sent to by name (0107), so its own door is the one knocked.
    const sent = await postWhole(client, body, who?.connection ?? null, key, who?.seat ? who.name : null).catch(() => null);
    return sent ? { id: sent.id, at: sent.at, to: who?.connection ?? null, name: who?.name ?? null } : null;
  }, [client, read]);

  /** A failed outgoing handoff gets one retry under its original key. Only unsent jobs can trigger it.
   *  A job that did go relies on realtime for pickup and replies, even while waiting for an answer. */
  const go = useCallback(async () => {
    if (!live.current || !client) return;
    await sync().catch(() => {});
    const pending = async () => (await (opts.current.all ?? chat).list().catch(() => [])).some((m) =>
      isJob(m) && !m.data.provenance.asked && handOpen(m.data.provenance.hand) && Date.now() - Date.parse(m.data.ts) < HAND_FOR_MS);
    if (await pending() && live.current) {
      clearTimeout(retry.current);
      retry.current = setTimeout(async () => {
        if (await pending() && live.current) await sync().catch(() => {});
      }, RETRY_SEND_MS);
    }
  }, [chat, client, sync]);

  /** The deadline changes the words on a still unconfirmed line. It makes no Room request. */
  const watch = useCallback(async (line: string, asked: Asked) => {
    // An answer may have landed between the post and saving this line.
    void sync().catch(() => {});
    await new Promise((r) => setTimeout(r, CONFIRMATION_MS));
    if (!live.current) return;
    const now = (await chat.list().catch(() => [])).find((m) => m.data.provenance?.asked?.id === asked.id);
    if (live.current && now && now.data.text === line) { await chat.revise(now.id, TEAM_WORDS.unseen(asked.name), now.data.provenance!).catch(() => {}); await reload(); }
  }, [chat, reload, sync]);

  /** He answered one of them. An answer that cannot go now is kept on its line, which says so, and goes by itself. */
  const tell = useCallback(async (a: Ask, o: Pick<AskOption, "key" | "label" | "say">, line: string): Promise<void> => {
    if (await deliver(a, o, line)) { void go(); return; }
    const m = (await chat.list()).find((x) => x.id === line), now = askOf(m);
    if (m && now?.answer) await chat.revise(line, `${m.data.text}\n${ANSWER_OWED}`, { ...m.data.provenance!, ask: { ...now, answer: { ...now.answer, owed: true } } });
  }, [chat, deliver, go]);

  /** He takes a job back: they are told to stop, and the line says so. */
  const takeBack = useCallback(async (m: ChatMessage): Promise<boolean> => {
    const h = m.data.provenance?.hand;
    if (!handOpen(h)) return false;
    if (client && m.data.provenance?.asked && !(await postWhole(client, HAND_JOB.back(h.job), null, `back-${h.key}`.slice(0, 80)).catch(() => null))) return false;
    const next: Hand = { ...h, state: "back", at: Date.now(), ...(m.data.provenance?.asked ? { told: true as const } : {}) };
    await chat.revise(m.id, handWords(next), { ...m.data.provenance!, hand: next });
    return true;
  }, [client, chat]);

  return { known, post, watch, read, go, tell, takeBack };
}
