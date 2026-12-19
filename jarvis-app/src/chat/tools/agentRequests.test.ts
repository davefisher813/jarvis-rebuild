import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { agentCard } from "./agentRequests";

// The agent layer, Phase 3: an outside agent's request is made by the chat's own executor, only after the server's yes (Dave, 18 Dec:
// "Keep unattended remote execution off"; Alfred, 19 Dec: connect execution to the existing approval flow, record and Undo).
const SRC = join(__dirname, "..", "..");
const read = (f: string) => readFileSync(f, "utf8");

describe("an agent's request reaches a write by one road", () => {
  it("approveRequestAndRun asks the server first and returns on a no before anything runs", () => {
    const src = read(join(__dirname, "approval.ts"));
    const fn = src.slice(src.indexOf("export async function approveRequestAndRun"));
    const asked = fn.indexOf("await decide()");
    const ran = fn.indexOf("executeProposal(");
    expect(asked).toBeGreaterThan(-1);
    expect(ran).toBeGreaterThan(asked);
    expect(fn.slice(asked, ran)).toMatch(/if \(!verdict\.ok\) return/);
  });

  it("is called from the Hub's Approve and nowhere else", () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n) && !/\.test\./.test(n)) files.push(p); } };
    walk(SRC);
    const runs = files.filter((f) => /\bagentReqs\.run\(/.test(read(f))).map((f) => relative(SRC, f));
    expect(runs).toEqual(["hub/HubFlow.tsx"]);
    const hub = read(join(SRC, "hub", "HubFlow.tsx"));
    expect(hub.match(/agentReqs\.run\(/g)).toHaveLength(1);
    expect(hub.slice(hub.indexOf("agentReqs.run("), hub.indexOf("agentReqs.run(") + 400)).toMatch(/decideRequest\(client, r\.id, "approve", r\.payload_hash\)/);
  });

  it("a new task says which request it came from; a decision keeps its words", () => {
    const c = agentCard("task.create", { text: "  Book   the hotel ", priority: "high" }, null, "rq9");
    expect(c).toEqual({ ok: true, content: { kind: "create_task", text: "Book the hotel", priority: "high", origin: { agentRequest: "rq9" } } });
    const d = agentCard("decision.capture", { decision: "Fly on the 12th", why: "Cheaper", ruled_out: "The 14th" }, null, "rq9");
    expect(d).toEqual({ ok: true, content: { kind: "capture_decision", decision: "Fly on the 12th", why: "Cheaper", ruledOut: "The 14th" } });
  });
});
