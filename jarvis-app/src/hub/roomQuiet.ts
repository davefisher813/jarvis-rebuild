import { useEffect, useSyncExternalStore } from "react";
import type { RpcClient } from "../substrate/agentClient";

// ONE ASSISTANT, QUIET (Dave through Alfred, 26 December 2026, line 17 of his list: mute inside the Room; migration 0106). His switch per
// assistant: a message that assistant writes to him still arrives in the Room, and his phone is not buzzed for it. The choice lives with
// the server, because the server is what sends the buzz: on an iPhone a push that arrives must show, so the phone cannot hold one back.
// Only its messages go quiet. Its questions, its requests and trouble still buzz: those need him.
//
// Nothing is offered until the server says it is reading the list (`live`): a database without 0106, or one where an older file was run
// again over it, answers no, and a switch that changed nothing would be a lie.
export const QUIET_WORDS = {
  label: "Its Messages to You",
  buzz: "Buzz",
  quiet: "Quiet",
  meta: "Quiet Stops the Buzz, Never the Message",
  make: "Quiet This Assistant",
  unmake: "Let This Assistant Buzz",
  made: (name: string) => `${name} Is Quiet · Its Messages Still Arrive`,
  unmade: (name: string) => `${name} Buzzes Again`,
  failed: "Couldn’t Save That · Try Again",
} as const;

interface State { live: boolean; quiet: ReadonlySet<string> }
const OFF: State = { live: false, quiet: new Set() };
let state: State = OFF;
let from: RpcClient | null = null;
const heard = new Set<() => void>();
const subscribe = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const put = (s: State) => { state = s; heard.forEach((f) => f()); };

async function load(client: RpcClient): Promise<void> {
  try {
    const { data, error } = await client.rpc("owner_ping_agents", {});
    const r = data as { ok?: boolean; live?: boolean; quiet?: unknown } | null;
    if (from !== client) return;
    if (error || !r || r.ok !== true || r.live !== true) { put(OFF); return; }
    put({ live: true, quiet: new Set(Array.isArray(r.quiet) ? r.quiet.filter((x): x is string => typeof x === "string") : []) });
  } catch { if (from === client) put(OFF); }
}

/** Who he has quieted, and whether the server is reading it, for a page that shows the switch (the assistant's own page). Asked when it opens. */
export function useRoomQuiet(client: RpcClient | null): State {
  useEffect(() => {
    if (!client) return;
    quietDoor(client);
    void load(client);
  }, [client]);
  return useSyncExternalStore(subscribe, () => state);
}
/** The Room's way to the server, kept for the moment he opens a message's menu. Opening the Room asks the server nothing about this:
 *  the Room's first read has stalled before (25 December 2026), and nothing is put in front of it or beside it. */
export function quietDoor(client: RpcClient | null): void {
  if (from === client) return;
  from = client;
  if (state !== OFF) put(OFF);
}
/** He opened an assistant's menu: the list is read now, so More can offer the switch. */
export function askQuiet(): void { if (from) void load(from); }
/** The list as it was last read, for a line that holds no client of its own. */
export const useQuietList = (): State => useSyncExternalStore(subscribe, () => state);

/** His choice for one assistant. True only when the server says it holds it and is reading it; a failure puts the switch back. */
export async function setRoomQuiet(connection: string, on: boolean, client: RpcClient | null = from): Promise<boolean> {
  if (!client || !state.live) return false;
  const was = state, next = new Set(was.quiet);
  if (on) next.add(connection); else next.delete(connection);
  put({ live: true, quiet: next });
  try {
    const { data, error } = await client.rpc("owner_ping_agent_set", { p_connection: connection, p_how: on ? "quiet" : "buzz" });
    const r = data as { ok?: boolean; live?: boolean } | null;
    if (!error && r?.ok === true && r.live === true) return true;
  } catch { /* said below */ }
  put(was);
  return false;
}

/** Tests only. */
export function forgetRoomQuiet(): void { from = null; state = OFF; }
