import { allowed, type GrantServer } from "../../grants/ownerGrants";
import { TOOL_NAMES, type ToolName } from "./registry";
import { fromTheFirstNine } from "./toolGroups";

const DAYS_30 = 30 * 86400000, FIVE = 5;
// Additional restrictions on this device, never an authorization to a provider.
//
// THE FREE INBOX GRANT IS THE ACCOUNT'S (his pick G2, 18 December 2026; 0116, grants/ownerGrants.ts). It lived on one phone: given there it did not exist on the other, and each
// phone counted its own five. Where the server keeps it, giving and ending it is told to the server, every change under it is counted there, and only its plain yes lets one go.
// With no 0116, or no signal, this phone's own count stands as it always has, which can only say no more often than the server would.
export class ToolLimits {
  private until = 0;
  private count = 0;
  /** The account has this grant, and not only this phone. */
  private shared = false;
  /** He ended it and the server has not heard: it is told before anything is read back from it, so a grant he took back is never given again. */
  private toEnd = false;
  private server: GrantServer | null = null;
  private disabled = new Set<ToolName>();
  private revision = 0;
  private raw = "";
  constructor(private key?: string) { this.refresh(); }

  private refresh() {
    if (!this.key) return;
    try {
      const value = localStorage.getItem(this.key) ?? "";
      if (this.raw === value) return;
      const record = value ? JSON.parse(value) : { blocked: [] };
      if (!Array.isArray(record.blocked) || !record.blocked.every((k: ToolName) => TOOL_NAMES.includes(k))) throw Error();
      // `v`: written since the switches were one to a kind of work (toolGroups.ts). An older one is read by what it meant then.
      this.disabled = new Set<ToolName>(record.v === 2 ? record.blocked : fromTheFirstNine(record.blocked));
      this.until = Number.isSafeInteger(record.until) ? record.until : 0;
      this.count = Number.isInteger(record.count) && record.count >= 0 ? record.count : FIVE;
      this.shared = record.shared === true;
      this.toEnd = record.toEnd === true;
      this.raw = value;
      this.revision++;
    } catch {
      this.until = 0;
      this.raw = "invalid";
      this.disabled = new Set(TOOL_NAMES);
      this.revision++;
    }
  }
  get version() { this.refresh(); return this.revision; }
  allows(name: string, version: number) {
    return version === this.version && TOOL_NAMES.some(k => k === name && !this.disabled.has(k));
  }
  get remaining() {
    this.refresh();
    return Date.now() < this.until ? Math.max(0, FIVE - this.count) : 0;
  }
  /** When the free inbox grant ends; 0 with none live. */
  get ends() { this.refresh(); return Date.now() < this.until ? this.until : 0; }
  /** Whether the account holds the grant, for the words on its sheet. */
  get everywhere() { this.refresh(); return this.shared; }
  /** The account's own record of it, asked when the conversation opens. What is live there is live here; what has ended there has ended here. True: something changed. */
  async join(server: GrantServer | null): Promise<boolean> {
    this.server = server;
    this.refresh();
    if (!server) return false;
    if (this.toEnd) {
      if (!await server.end()) return false;
      this.toEnd = false;
      this.save(this.disabled, this.until, this.count, false);
    }
    const all = await server.read(), g = all?.[0];
    this.refresh();
    // Given here while nobody could be told, it is this phone's own until it runs out. No record of one there ends nothing that was only ever here.
    if (!all || (!g?.live && !this.shared)) return false;
    const until = g?.live ? g.until : 0, count = g?.live ? FIVE - g.left : this.count;
    if (until === this.until && count === this.count && this.shared === !!g?.live) return false;
    this.shared = !!g?.live;
    return this.save(this.disabled, until, count, false);
  }
  /** His tap. This phone has it at once; the account has it as soon as the server says so. */
  grantInbox(on: boolean) {
    this.refresh();
    this.shared = false;
    this.toEnd = !on && !!this.server;
    const kept = this.save(this.disabled, on ? Date.now() + DAYS_30 : 0, 0), at = this.revision, server = this.server;
    if (kept && server) void (async () => {
      if (on) {
        const g = await server.give();
        // He may have taken it back meanwhile. What the server was just given is then ended there too.
        if (g?.live && this.version === at) { this.shared = true; this.save(this.disabled, g.until, FIVE - g.left, false); }
        else if (g?.live && !this.until && await server.end()) { this.toEnd = false; this.save(this.disabled, this.until, this.count, false); }
      } else if (await server.end() && this.version === at) { this.toEnd = false; this.save(this.disabled, this.until, this.count, false); }
    })();
    return kept;
  }
  /** One change under the grant, counted here before it is made. */
  reserve(version: number): boolean {
    return this.remaining > 0 && this.version === version && this.save(this.disabled, this.until, this.count + 1, false);
  }
  /** The same change, counted where the account keeps the grant. Only that count's plain yes lets it go on; with no such count this phone's own stands. */
  async confirm(version: number): Promise<boolean> {
    this.refresh();
    const said = this.shared && this.server ? await this.server.use(crypto.randomUUID()) : null;
    // Spent, ended or run out on his other phone: it is over here too, and this one is a card.
    if (said && !allowed(said)) { this.shared = false; this.save(this.disabled, 0, this.count, false); return false; }
    // He may have taken it back while the server was being asked.
    if (this.version !== version || !this.until) return false;
    return said?.grant ? this.save(this.disabled, said.grant.until, FIVE - said.grant.left, false) : true;
  }
  restrict(names: readonly ToolName[], block: boolean) {
    this.refresh();
    const next = new Set(this.disabled);
    for (const k of names) { if (block) next.add(k); else next.delete(k); }
    return this.save(next, block ? 0 : this.until, this.count);
  }
  private save(next: Set<ToolName>, until: number, count: number, invalidate = true) {
    if (this.key) {
      try {
        const value = JSON.stringify({ v: 2, blocked: [...next], until, count, ...(this.shared ? { shared: true } : {}), ...(this.toEnd ? { toEnd: true } : {}), nonce: crypto.randomUUID() });
        localStorage.setItem(this.key, value);
        this.raw = value;
      } catch { return false; }
    }
    this.disabled = next;
    this.until = until;
    this.count = count;
    if (invalidate) this.revision++;
    return true;
  }
}

export function watchLimits(refresh: () => void) {
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}
