// @vitest-environment jsdom
// THE FREE INBOX GRANT IS THE ACCOUNT'S (G2; 0116). Two phones and one server that counts: five between them and never ten, one he took back is never given again, and a server with no
// 0116 or no signal leaves each phone exactly as it was.
import { beforeEach, describe, expect, it } from "vitest";
import type { GrantServer, OwnerGrant } from "../../grants/ownerGrants";
import { ToolLimits } from "./limits";

const DAY = 86400000;
/** One account's record, as 0116 keeps it. `down`: nobody answers. */
function account() {
  const a = { g: null as OwnerGrant | null, down: false, uses: new Set<string>() };
  const server: GrantServer = {
    give: async () => { if (a.down) return null; a.uses.clear(); a.g = { assistant: "haigen", workspace: "personal", action: "inbox_task", until: Date.now() + 30 * DAY, live: true, left: 5, uses: 0, ended: false, revision: 1 }; return { ...a.g }; },
    end: async () => { if (a.down) return false; if (a.g) a.g = { ...a.g, live: false, left: 0, ended: true }; return true; },
    use: async (id) => {
      if (a.down) return null;
      if (!a.g?.live) return { allowed: false, why: a.g ? "ended" : "none", grant: a.g };
      if (a.uses.size >= 5) return { allowed: false, why: "spent", grant: { ...a.g, left: 0 } };
      a.uses.add(id); a.g = { ...a.g, left: 5 - a.uses.size, uses: a.uses.size };
      return { allowed: true, why: "live", grant: { ...a.g } };
    },
    read: async () => (a.down ? null : a.g ? [{ ...a.g }] : []),
  };
  return { a, server };
}
const phone = (name: string) => new ToolLimits("limits:" + name);
const settle = () => new Promise((r) => setTimeout(r, 0));
const spend = async (p: ToolLimits) => { const v = p.version; return p.reserve(v) && p.confirm(v); };
beforeEach(() => localStorage.clear());

describe("one grant, two phones", () => {
  it("given on one, it is on the other, and the five are counted once", async () => {
    const { server } = account(), one = phone("one"), two = phone("two");
    await one.join(server); await two.join(server);
    expect(one.grantInbox(true)).toBe(true); await settle();
    expect(two.remaining).toBe(0);
    expect(await two.join(server)).toBe(true);
    expect(two.remaining).toBe(5); expect(two.everywhere).toBe(true);
    const went = [await spend(one), await spend(two), await spend(one), await spend(two), await spend(one), await spend(two), await spend(one)];
    expect(went).toEqual([true, true, true, true, true, false, false]);
    expect([one.remaining, two.remaining]).toEqual([0, 0]);
  });
  it("taken back on one, the next change on the other asks him", async () => {
    const { server } = account(), one = phone("one"), two = phone("two");
    await one.join(server); one.grantInbox(true); await settle(); await two.join(server);
    one.grantInbox(false); await settle();
    expect(await spend(two)).toBe(false);
    expect(two.remaining).toBe(0);
  });
  it("taken back with no signal, it is told before anything is read back, and never comes to life again", async () => {
    const { a, server } = account(), one = phone("one");
    await one.join(server); one.grantInbox(true); await settle();
    a.down = true; one.grantInbox(false); await settle();
    expect(one.remaining).toBe(0);
    a.down = false;
    const again = phone("one"); await again.join(server);
    expect(again.remaining).toBe(0); expect(a.g?.live).toBe(false);
  });
});

describe("with no such record on the server, or no signal", () => {
  it("each phone counts its own five, as before", async () => {
    const { a, server } = account(), one = phone("one");
    a.down = true;
    expect(await one.join(server)).toBe(false);
    one.grantInbox(true); await settle();
    expect(one.everywhere).toBe(false);
    for (let i = 0; i < 5; i++) expect(await spend(one)).toBe(true);
    expect(await spend(one)).toBe(false);
  });
  it("one given here before the server kept any is not ended by a server that has none", async () => {
    const { server } = account(), one = phone("one");
    one.grantInbox(true);
    const later = phone("one"); await later.join(server);
    expect(later.remaining).toBe(5); expect(await spend(later)).toBe(true); expect(later.remaining).toBe(4);
  });
  it("a use the server could not answer is counted here", async () => {
    const { a, server } = account(), one = phone("one");
    await one.join(server); one.grantInbox(true); await settle();
    a.down = true;
    expect(await spend(one)).toBe(true); expect(one.remaining).toBe(4);
  });
  it("taken back while the server was being asked, the change does not go", async () => {
    const { server } = account(), one = phone("one");
    await one.join(server); one.grantInbox(true); await settle();
    const going = spend(one); one.grantInbox(false);
    expect(await going).toBe(false);
  });
});
