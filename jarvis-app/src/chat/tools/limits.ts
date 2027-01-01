import type { inboxAccount, InboxAction } from "../../data/inboxAccount";
import { TOOL_NAMES, type ToolName } from "./registry";
import { fromTheFirstNine } from "./toolGroups";

// Additional restrictions on this device, never an authorization to a provider.
export class ToolLimits {
  private until = 0;
  private count = 0;
  private disabled = new Set<ToolName>();
  private revision = 0;
  private raw = "";
  private grantId: string | null = null;
  private paused = false;
  private generation = 0;
  constructor(private key?: string, private owner?: string, private account?: typeof inboxAccount) { this.refresh(); }

  async syncGrant(op: "read" | "allow" | "revoke" = "read"): Promise<boolean> {
    const owner = this.owner, account = this.account;
    if (!owner || !account) return op === "read" ? false : this.grantInbox(op === "allow");
    const request = ++this.generation;
    if (op === "revoke") { this.grantId = null; this.grantInbox(false); }
    const r = await account(owner, op);
    if (!r || request !== this.generation) return false;
    this.refresh();
    const changed = this.grantId !== r.grant || this.paused !== r.paused;
    this.grantId = r.grant;
    this.paused = r.paused;
    if (!changed && this.count === (r.count ?? 0) && this.until === (r.ends ?? 0)) return true;
    return this.save(this.disabled, r.ends ?? 0, r.count ?? 0);
  }

  // No network or a stale grant falls back to the approval card. Recheck
  // the local switches after the server round-trip as well.
  async take(version: number, action: InboxAction): Promise<{ release: () => Promise<void> } | null> {
    const owner = this.owner, account = this.account;
    if (!owner || !account) return { release: async () => {} };
    if (!this.grantId || this.paused || this.version !== version) return null;
    const result = await account(owner, "reserve", this.grantId, action);
    if (!result?.token) { await this.syncGrant(); return null; }
    const token = result.token;
    const release = async () => { await account(owner, "release", token); await this.syncGrant(); };
    if (this.version !== version || this.paused || !this.ends || this.grantId !== result.grant ||
        !this.save(this.disabled, this.until, result.count ?? 5, false)) { await release(); return null; }
    return { release };
  }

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
      this.count = Number.isInteger(record.count) && record.count >= 0 ? record.count : 5;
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
    if (this.account && (!this.grantId || this.paused)) return 0;
    return Date.now() < this.until ? Math.max(0, 5 - this.count) : 0;
  }
  /** When the free inbox grant ends; 0 with none live. */
  get ends() { this.refresh(); return Date.now() < this.until ? this.until : 0; }
  grantInbox(on: boolean) {
    this.refresh();
    return this.save(this.disabled, on ? Date.now() + 30 * 86400000 : 0, 0);
  }
  reserve(version: number) {
    return this.remaining > 0 && this.version === version &&
      this.save(this.disabled, this.until, this.count + 1, false);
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
        const value = JSON.stringify({ v: 2, blocked: [...next], until, count, nonce: crypto.randomUUID() });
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

export function watchLimits(refresh: () => void, focus?: () => void) {
  window.addEventListener("storage", refresh);
  if (focus) window.addEventListener("focus", focus);
  return () => {
    window.removeEventListener("storage", refresh);
    if (focus) window.removeEventListener("focus", focus);
  };
}
