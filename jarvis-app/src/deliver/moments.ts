// THE INTERRUPT LANE WITH THE APP SHUT (0112). deliver/lanes.ts said why there was none: "reaching him with the app shut is the server's
// ping, which is owed for a message, a question, a request or a flag as it lands, not for a deadline as it nears", because the server does
// not compute his day. It still does not. This phone does, each time Needs You works out its list, and it leaves the server the few
// moments in the next two days at which a thing with a real clock time would cross into the interrupt lane: the thing's own id, its clock
// time, the time to ping, and a kind. Never a word: no title, no name, no place.
//
// THE MOMENT is the lane's own rule turned round. In the app a thing interrupts once its time falls before his next likely opening
// (`beatsNextOpen`: due <= now + his usual gap). So with the app shut it is owed at due minus that gap, and not before. A thing already
// inside that stretch while the app is open is the app's own to say, in the conversation and on Needs You: it is not left for the server,
// so he is not told twice.
//
// THE LIST REPLACES THE LAST ONE. A question answered, an event moved, a clash mended: the next list leaves it out and the server takes it
// off before it is sent (owner_moments_set). A server without 0112 answers that it has no such function; that is remembered for the visit
// and nothing is asked again. Nothing here changes what the app does with the app open.
import type { Need } from "../today/needsQueue";
import type { RpcClient } from "../substrate/commands/errors";

export interface Moment { kind: "question" | "clash"; ref: string; /** When to ping. */ at: string; /** The thing's own clock time. */ due: string }
export const MOMENTS_AHEAD_MS = 48 * 3_600_000, MOMENTS_MOST = 50;
const REF = /^[A-Za-z0-9:+_.-]{1,160}$/;

/** The moments in a list of needs. Only a real clock time counts (a day-grain "Due Today" never said its hour), only the two kinds the
 *  lane knows, and only an id: a need whose `about` is not an id of that shape is left out, never sent as words. Pure. */
export function momentsOf(needs: readonly Pick<Need, "about" | "clock" | "due" | "list">[], now: number, gap: number): Moment[] {
  const out: Moment[] = [];
  for (const n of needs) {
    if (!n.clock || n.due === undefined || !Number.isFinite(n.due)) continue;
    const kind = n.list === "question" ? "question" as const : n.list === "clash" ? "clash" as const : null;
    if (!kind) continue;
    const ref = kind === "question" ? n.about.replace(/^question:/, "") : n.about;
    const at = n.due - gap;
    if (!REF.test(ref) || at <= now || at > now + MOMENTS_AHEAD_MS) continue;
    if (out.some((m) => m.kind === kind && m.ref === ref && m.due === new Date(n.due!).toISOString())) continue;
    out.push({ kind, ref, at: new Date(at).toISOString(), due: new Date(n.due).toISOString() });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, MOMENTS_MOST);
}

let missing = false;
const left = new Map<string, string>();
/** For tests: forget what this visit learned. */
export function forgetMoments(): void { missing = false; left.clear(); }

/** Leaves his list with the server. The same list is not sent twice; a server without 0112 is not asked again. Never throws, and what
 *  it answers changes nothing on the screen. True when the server took this list (now or before). */
export async function leaveMoments(client: RpcClient, owner: string, moments: readonly Moment[]): Promise<boolean> {
  if (missing) return false;
  const sig = JSON.stringify(moments);
  if (left.get(owner) === sig) return true;
  try {
    const { data, error } = await client.rpc("owner_moments_set", { p_moments: moments });
    const e = error as { code?: unknown } | null;
    if (e?.code === "PGRST202" || e?.code === "42883") { missing = true; return false; }
    if (e || !data || (data as { ok?: unknown }).ok !== true) return false;
    left.set(owner, sig);
    return true;
  } catch { return false; }
}
