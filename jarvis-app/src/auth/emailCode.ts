// SIGNING IN WITH THE CODE FROM THE EMAIL (Dave, 25 December 2026: "Set it up"). The emailed link opens in Safari, and Safari keeps its
// sign-in apart from the app on his Home Screen, so the link alone could never sign that app in. The link still works everywhere it did.

// ON, BECAUSE THE EMAIL CARRIES A CODE. The wording of the sign-in email is a setting of HAiGEN's own project, not of this code. Alfred
// reported the line in the magic link email on 1 January 2027; this code cannot see that setting. If an email ever comes without a code,
// turn this off and the sign-in page is exactly what it was: the link works either way.
export const EMAIL_CODE = { on: true };

// Supabase sends six digits unless the project says otherwise, and never more than ten.
export const cleanCode = (typed: string): string => typed.replace(/\D/g, "").slice(0, 10);
export const MIN_CODE = 6;

export const CODE_WORDS = {
  tooShort: "Type the whole code from the email",
  wrong: "That code didn't work · It may be an old one, so use the newest email or send another",
  tooManyTries: "Too many tries · Wait a minute and try again",
  offline: "Couldn't reach HAiGEN · Check your connection and try again",
} as const;

export function codeErrorOf(e: unknown): string {
  const a = (e ?? {}) as { code?: string; status?: number; message?: string; name?: string };
  const text = a.message ?? "";
  if (a.status === 429 || /rate.?limit|too many/i.test(text)) return CODE_WORDS.tooManyTries;
  if (a.name === "AuthRetryableFetchError" || e instanceof TypeError || /failed to fetch|network|load failed|timed out/i.test(text)) return CODE_WORDS.offline;
  return CODE_WORDS.wrong;
}

// He leaves for Mail to read the code, and the phone may close the app behind him. The page comes back to the code box, for the hour a
// code lasts, instead of starting over and sending a second email that ends the first one's code.
const KEY = "jarvis.signin.sent.v1";
const LASTS_MS = 60 * 60 * 1000;

export function rememberSent(email: string, now = Date.now()): void {
  if (!EMAIL_CODE.on) return;
  try { localStorage.setItem(KEY, JSON.stringify({ email, at: now })); } catch { /* storage is off */ }
}
export function sentTo(now = Date.now()): string | null {
  if (!EMAIL_CODE.on) return null;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as { email?: unknown; at?: unknown } | null;
    return typeof s?.email === "string" && typeof s.at === "number" && now - s.at < LASTS_MS && now >= s.at ? s.email : null;
  } catch { return null; }
}
export function forgetSent(): void {
  try { localStorage.removeItem(KEY); } catch { /* storage is off */ }
}
