// A PROBLEM NEVER JUST SITS THERE (Dave, 26 December 2026, on his Needs You page: "We should have action buttons for problems when we can
// do it. Like when you say my email's not loading, can I click a button and connect it or something. Just don't give me problems without
// solutions all day.").
//
// The rule, in two halves. A problem he can mend with a tap carries that tap beside it (Reconnect, Retry, Check Again). A problem no tap of
// his can mend carries this: Hand It to the Team, which posts the problem, in the words the app showed him, to the Room where his agents
// read. One door, set once by the shell (it holds his sign-in), so a line or a toast anywhere can use it without knowing how.
//
// It sends words the app wrote about its own trouble and nothing of his records. The same problem handed twice in a day is one message
// (the Room's own key, 0090). It grants no assistant anything: what they may do is still his tiers.
import { HAND_OFF_SAYS } from "../intake/words";
import { todayISO } from "../schedule/calendar";
import { showToast } from "./toast";

export const HAND_OFF = "Hand It to the Team";
export const HANDED = "Handed to the Team";
export const NOT_HANDED = "Couldn’t Reach the Team";

/** Posts to the Room under a key. True when it landed. */
export type HandOffDoor = (body: string, key: string) => Promise<boolean>;

let door: HandOffDoor | null = null;
let build = "";
const handed = new Set<string>();
const subs = new Set<() => void>();

/** The shell's: the way to the Room for this sign-in, or null when there is none (signed out, or an account kept on the phone). */
export function setHandOffDoor(d: HandOffDoor | null, buildId = ""): void { door = d; build = buildId; handed.clear(); subs.forEach((f) => f()); }
/** True when there is a team to hand a problem to. */
export const canHandOff = (): boolean => door !== null;
/** True once this problem has gone to them, so its line says so and does not ask again. */
export const wasHanded = (words: string): boolean => handed.has(keyOf(words));
export function onHandOff(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }

// One message a day for one problem. Not a secret and not an identity: only a name for "the same words today".
function keyOf(words: string, day = todayISO()): string {
  let h = 2166136261;
  for (const c of day + "|" + words.toLowerCase().replace(/\s+/g, " ").trim()) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619); }
  return "handoff-" + day + "-" + (h >>> 0).toString(16);
}

/** What his agents read. The problem in the app's own words, where it was shown, and the build, so nobody has to ask him. */
export function handOffBody(words: string, where: string, buildId = build): string {
  return [HAND_OFF_SAYS.lead, `Problem: ${words}`, `Shown on: ${where}`, ...(buildId ? [`Build: ${buildId}`] : []), HAND_OFF_SAYS.close].join("\n");
}

/** Hands one problem over and says what became of it. Never throws. */
export async function handOff(words: string, where: string): Promise<boolean> {
  const d = door;
  if (!d) { showToast({ error: true, message: `${NOT_HANDED} · Sign In First` }); return false; }
  const ok = await d(handOffBody(words, where), keyOf(words)).catch(() => false);
  if (!ok) { showToast({ error: true, message: `${NOT_HANDED} · Try Again`, actionLabel: "Try Again", onAction: () => void handOff(words, where) }); return false; }
  handed.add(keyOf(words));
  subs.forEach((f) => f());
  showToast({ message: HANDED });
  return true;
}

/** The action a problem carries when no tap of his can mend it. */
export function handOffAction(words: string, where: string): { label: string; run: () => Promise<void> } {
  return { label: HAND_OFF, run: async () => { await handOff(words, where); } };
}
