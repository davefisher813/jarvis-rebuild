// A REQUEST THAT DIED ON THE WAY IS ASKED AGAIN (Dave, 26 December 2026: two messages in a row got "I didn't get an answer back" and then
// "Couldn't reach HAiGEN · Check your connection", while the server answered every request it was sent in those minutes with a 200).
//
// A phone drops a request now and then: the radio changes, the app is put down for a second, a connection goes stale. Until now the first
// such drop ended the turn with a line telling him to check his connection and a Try Again for him to tap. Now the same request is made
// again, quietly, a few times over a few seconds, and he is told only when that did not work either.
//
// Only a failure a second try can fix is asked again: the request never arrived or its answer never came back (the browser's own
// network errors), or the service said it is busy for a moment (502, 503, 504, and a provider error that names itself retryable).
// Out of credit, a spending limit, AI turned off, a refusal and his own Stop are final at once: asking again would be knocking on a
// closed door. A try that was stopped by its signal is never made again.
import type { OnWords } from "./AIService";
import { isBudgetError } from "./aiBudget";
import { isUnavailableError } from "./aiGate";
import { isProviderError } from "./providerFailure";

/** The waits between tries. Three more tries over about eleven seconds. */
export const AGAIN_WAITS_MS: readonly number[] = [900, 2600, 7000];

const NETWORK = /failed to fetch|networkerror|load failed|network request failed|network connection was lost|fetch failed/i;
const BUSY = /^AI request failed \((?:502|503|504)\)/;

/** Would making exactly this request again plausibly work? */
export function worthAgain(e: unknown): boolean {
  if ((e as { name?: unknown } | null)?.name === "AbortError") return false;
  if (isBudgetError(e) || isUnavailableError(e)) return false;
  if (isProviderError(e)) return e.retryable;
  const raw = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return NETWORK.test(raw) || BUSY.test(raw);
}

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(Object.assign(new Error("Stopped"), { name: "AbortError" })); return; }
  const stop = () => { clearTimeout(t); reject(Object.assign(new Error("Stopped"), { name: "AbortError" })); };
  const t = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
  signal?.addEventListener("abort", stop, { once: true });
});

let standing: readonly number[] = AGAIN_WAITS_MS;
/** For tests: the waits between tries (none: every failure is final at once). No argument puts the real ones back. */
export function setAgainWaits(waits?: readonly number[]): void { standing = waits ?? AGAIN_WAITS_MS; cut = 0; }

/** Make the request; if it died on the way, make it again. The last failure is thrown as it was, so the thread still says the true cause. */
export async function stepAgain<T>(ask: () => Promise<T>, signal?: AbortSignal, waits: readonly number[] = standing): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await ask();
    } catch (e) {
      if (signal?.aborted || i >= waits.length || !worthAgain(e)) throw e;
      await pause(waits[i]!, signal);
    }
  }
}

/** Answers sent as they were written that broke on the way, one after another, for as long as the page is open. */
let cut = 0;
/** This many in a row, and something between his phone and the server will not carry an answer in pieces: it is asked for whole from then on. */
export const CUT_MOST = 2;

/**
 * The same, for an answer he reads as it is written (chat/LiveAnswer.tsx). The first try is asked for in pieces. One that died takes back what was heard
 * of it (his own Stop keeps it), and the tries after it are asked for whole, the way every answer came before: whatever cut the first one off, a half
 * answer is never left standing as if it were one, and he is answered.
 */
export function stepHeard<T>(ask: (words?: OnWords) => Promise<T>, words?: OnWords, signal?: AbortSignal): Promise<T> {
  let first = true;
  return stepAgain(async () => {
    const heard = first && cut < CUT_MOST ? words : undefined;
    first = false;
    try {
      const done = await ask(heard);
      if (heard) cut = 0;
      return done;
    } catch (e) {
      if (heard && !signal?.aborted) { heard(""); if (!isProviderError(e) && worthAgain(e)) cut++; }
      throw e;
    }
  }, signal);
}
