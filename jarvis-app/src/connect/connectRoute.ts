// /connect: the sign-in page an assistant platform (Claude, ChatGPT) sends Dave to when he adds HAiGEN in its connector settings
// (substrate/gateway/oauth.ts). It renders above the app, signed in, and nowhere else. A sign-in that leaves the page (Apple's
// redirect, an email link) lands on the app's origin, so the request is kept for ten minutes and resumed from there.

const KEY = "haigen.connect.pending.v1";
const FRESH_MS = 10 * 60 * 1000;

export function isConnectPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, "") === "/connect";
}

export function rememberConnect(href: string, now = Date.now()): void {
  try { localStorage.setItem(KEY, JSON.stringify({ href, at: now })); } catch { /* private mode: the sign-in stays on the page */ }
}

/** The /connect address to go back to after a sign-in that left it, once, while fresh; null otherwise. */
export function takePendingConnect(origin: string, now = Date.now()): string | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); localStorage.removeItem(KEY); } catch { return null; }
  if (!raw) return null;
  try {
    const { href, at } = JSON.parse(raw) as { href?: unknown; at?: unknown };
    if (typeof href !== "string" || typeof at !== "number" || now - at > FRESH_MS) return null;
    const u = new URL(href);
    return u.origin === origin && isConnectPath(u.pathname) ? u.toString() : null;
  } catch { return null; }
}

/** Who is asking, by the address it will come back to. */
export function platformOf(host: string, clientName: string | null): string {
  if (host === "claude.ai" || host === "claude.com") return "Claude";
  if (host === "chatgpt.com" || host === "chat.openai.com") return "ChatGPT";
  return clientName?.trim() || "An App on This Computer";
}
