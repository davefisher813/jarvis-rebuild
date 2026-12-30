import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { READ_TOOL_NAMES, TALK_TOOL_NAMES, TOOL_NAMES, TOOL_REGISTRY, WRITE_TOOL_NAMES } from "../chat/tools/registry";
import { makeProposers } from "../chat/tools/propose";
import type { ProposalContent } from "../chat/tools/proposals";
import { alwaysAsks, ruleFor } from "../chat/ownRule";

// LAW: THE MODEL'S HANDS ARE A CLOSED MENU, AND ONLY THE DISPATCHER ACTS (Dave's chat box order, 2026-10-24).
//
// "No generic escape-hatch tools. One of those makes every other rule decorative." The rest of the order (reads free, writes ask, chat
// never sends, ids only from searches) holds only while the model can reach nothing but the tools below, through the one dispatcher, and
// that dispatcher can reach nothing it was not handed. Each rule here is a thing that, once broken, would let a model act outside the
// others, and none of them is visible in a screenshot.
//
// The menu was six reads and three PROPOSALS (tier 1) until 26 December 2026. That day he said one sentence with two events in it, there was no tool for
// an event, and he was told so. His words: "Think about it all now give it all the ability to do everything now. I don't want this to be a case by case
// thing it should be an overall functionality and ability of the app." So the menu below is everything he can ask for in his own records, on purpose, and
// what made it safe is unchanged: every write is still a proposal at tier 1, made through one path (proposals.ts approves it, approval.ts runs it,
// execute.ts makes it), and the second half of this file holds that path to its shape.
//
// Three roads lead to that path and there is no fourth (chat/asks.ts): his tap on a card that shows the exact content; his own words, where his own
// setting says free ("his own words save tasks, notes, reminders, paid expenses and Waiting items at once, and his own calendar events save directly");
// and his 18 December grant for his own inbox. A delete, a cancel, a bill and words to somebody are a card at every one of them. Nothing on the menu
// sends anything, moves money or reaches outside his records: a message ends in a draft he sends himself, and a job past the chat is handed to his
// agents, who ask him. A change to this file is a decision.

const SRC = join(__dirname, "..");
const TOOLS_DIR = join(SRC, "chat", "tools");
const read = (p: string) => readFileSync(p, "utf8");
const rel = (p: string) => p.slice(SRC.length + 1);

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(n) && !/\.test\./.test(n)) out.push(p);
  }
  return out;
}
const toolFiles = walk(TOOLS_DIR);
const allFiles = walk(SRC).filter((f) => !/\/(bench|testpanel|laws)\//.test(f));

// The menu, as of 2026-12-26: what it reads, what it proposes, and the three that are about the conversation itself.
const READS = ["search_items", "read_document", "get_schedule", "search_email", "recall_facts", "get_activity", "check_records", "search_conversation", "read_conversation"];
const PROPOSES = [
  "create_task", "update_task", "create_reminder", "create_event", "update_event", "keep_free", "create_note", "add_to_note", "remember", "capture_decision",
  "log_expense", "add_bill", "set_money", "track_waiting", "save_contact", "draft_message", "start_project", "update_record", "log_health", "delete_items",
];
const TALKS = ["hand_off", "offer_choices", "undo_change"];

// A tool called any of these is a way to do anything.
const ESCAPE_HATCH = /(^|_)(run|exec|execute|eval|call|fetch|http|request|sql|query|shell|bash|api|raw|any|generic|invoke|script|code)(_|$)/;

describe("the menu is closed", () => {
  it("is exactly the roster: a new tool is a decision made here, in a law, not a line added somewhere", () => {
    expect([...READ_TOOL_NAMES].sort()).toEqual([...READS].sort());
    expect([...WRITE_TOOL_NAMES].sort()).toEqual([...PROPOSES].sort());
    expect([...TALK_TOOL_NAMES].sort()).toEqual([...TALKS].sort());
    expect([...TOOL_NAMES].sort()).toEqual([...READS, ...PROPOSES, ...TALKS].sort());
  });

  it("nothing on it sends, pays, buys or reaches outside his own records", () => {
    const REACHES_OUT = /(^|_)(send|pay|buy|purchase|order|transfer|withdraw|deposit|book|reserve|publish|share|invite|browse|download|upload|deploy|grant|permit|allow|approve|sign)(_|$)/;
    for (const n of TOOL_NAMES) expect(REACHES_OUT.test(n), n).toBe(false);
    for (const bad of ["send_email", "pay_bill", "approve_request", "browse_web"]) expect(REACHES_OUT.test(bad), bad).toBe(true);
  });

  it("holds no tool named like an escape hatch (run_query, call_api, execute, fetch_url, eval, shell)", () => {
    for (const n of TOOL_NAMES) expect(ESCAPE_HATCH.test(n), n).toBe(false);
    // And the pattern itself still catches what it is for, so this rule cannot rot into a rule that matches nothing.
    for (const bad of ["run_query", "call_api", "execute", "fetch_url", "eval", "sql", "shell_exec", "http_request"]) expect(ESCAPE_HATCH.test(bad), bad).toBe(true);
  });

  it("gives every tool a closed, bounded input: no free-form object, no unbounded text, no unbounded list or number", () => {
    const check = (name: string, path: string, s: Record<string, unknown>) => {
      const type = s.type;
      expect(["object", "string", "integer", "number", "boolean", "array"], `${name} ${path} has a type this layer reads`).toContain(type);
      if (type === "object") {
        expect(s.additionalProperties, `${name} ${path} is closed`).toBe(false);
        for (const [k, v] of Object.entries((s.properties ?? {}) as Record<string, Record<string, unknown>>)) check(name, `${path}.${k}`, v);
      }
      if (type === "string") expect(s.maxLength !== undefined || s.pattern !== undefined || s.enum !== undefined, `${name} ${path} text is bounded`).toBe(true);
      if (type === "array") {
        expect(s.maxItems, `${name} ${path} list is bounded`).toBeTypeOf("number");
        check(name, `${path}[]`, s.items as Record<string, unknown>);
      }
      if (type === "integer" || type === "number") {
        expect(s.minimum, `${name} ${path} has a floor`).toBeTypeOf("number");
        expect(s.maximum, `${name} ${path} has a ceiling`).toBeTypeOf("number");
      }
    };
    for (const n of TOOL_NAMES) check(n, "input", TOOL_REGISTRY[n].input_schema);
  });

  it("the proxy attaches the tools from the registry and never from the request body", () => {
    const proxy = read(join(SRC, "..", "api", "ai.ts"));
    expect(proxy).toMatch(/wireTools\(body\.tools\)/);
    expect(proxy).toMatch(/tools: toolList/);
    expect(proxy).not.toMatch(/tools:\s*body\.tools/);
    expect(proxy).not.toMatch(/\.\.\.\s*\(?body\.tools/);
  });
});

const importersOf = (needle: RegExp) => allFiles.filter((f) => needle.test(read(f))).map(rel).sort();

describe("only the dispatcher acts", () => {
  it("the read implementations are built in one place: the hook that wires the chat's services", () => {
    expect(importersOf(/from "\.\/readTools"|from "\.\.\/chat\/tools\/readTools"|from "\.\/tools\/readTools"/)).toEqual(["chat/tools/useChatTools.ts"]);
  });

  it("a tool call is dispatched in one place: the turn loop", () => {
    // Whoever imports the `dispatch` function itself (the module's other exports are types and constants).
    expect(importersOf(/import\s*\{[^}]*\bdispatch\b[^}]*\}\s*from\s*"[^"]*\/dispatcher"/)).toEqual(["chat/tools/turn.ts"]);
  });

  it("the chat screen reaches the tools only through the hook and the turn's own answer, never the dispatcher or the reads", () => {
    const chat = read(join(SRC, "chat", "ChatFlow.tsx"));
    expect(chat).not.toMatch(/tools\/(dispatcher|readTools)"/);
    expect(chat).toMatch(/from "\.\/tools\/useChatTools"/);
  });

  it("nothing in the tool layer can call the model itself, so a tool result can never start a second conversation", () => {
    for (const f of toolFiles) {
      const imports = [...read(f).matchAll(/^import\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gm)].map((m) => m[1]!);
      expect(imports.filter((i) => /ai\/(AIService|useAI)$/.test(i)), rel(f)).toEqual([]);
    }
  });
});

// ---- A WRITE HAPPENS ON A TAP, THROUGH ONE PATH ----

const nonTestToolFiles = toolFiles.filter((f) => !/\.test\./.test(f));
const valueImports = (f: string) => [...read(f).matchAll(/^import\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gm)].map((m) => m[1]!);
const OWN_THE_SERVICES = ["useChatTools.ts", "writeDeps.ts"];

describe("a write takes a card, his own words under his own setting, or the Dec 18 inbox grant", () => {
  it("the menu offers reads at tier 0 and proposals at tier 1, and nothing above", () => {
    for (const n of READ_TOOL_NAMES) expect(TOOL_REGISTRY[n].tier, n).toBe(0);
    for (const n of WRITE_TOOL_NAMES) expect(TOOL_REGISTRY[n].tier, n).toBe(1);
    expect(Math.max(...TOOL_NAMES.map((n) => TOOL_REGISTRY[n].tier))).toBe(1);
  });

  it("every write tool has a proposer, and a proposer for nothing else", () => {
    const proposers = makeProposers({ task: async () => null, person: async () => null, today: () => "2026-10-26" });
    expect(Object.keys(proposers).sort()).toEqual([...WRITE_TOOL_NAMES].sort());
  });

  it("nothing but the tool layer's wiring and its one file of writes touches a service, a store or the network", () => {
    for (const f of nonTestToolFiles) {
      if (OWN_THE_SERVICES.includes(rel(f).split("/").pop()!)) continue;
      for (const i of valueImports(f)) {
        expect(/NotesProvider|TasksService|DecisionService|\/data\/|\/store|supabase|shared\/guard|useAI|AIService$/.test(i), `${rel(f)} imports ${i}`).toBe(false);
      }
    }
  });

  it("the read tools, the proposers, the dispatcher and the store cannot reach the code that writes", () => {
    // And so does everything they are built from: the readers of his records and of what was said, the menu's groups, and what works a change out.
    const names = ["readTools.ts", "recordFields.ts", "sharedDesk.ts", "propose.ts", "proposeKit.ts", "proposeNew.ts", "proposeChange.ts", "dispatcher.ts", "proposals.ts", "turn.ts", "registry.ts", "toolGroups.ts", "turnWords.ts", "validate.ts", "wire.ts", "toolPrompt.ts", "changes.ts", "edits.ts", "otherChanges.ts", "own.ts", "plain.ts", "deadEnds.ts"].map((n) => join(TOOLS_DIR, n));
    const beside = ["accountNamed.ts", "alertFor.ts", "saidBefore.ts", "again.ts", "build.ts", "desk.ts", "ownRule.ts", "ask.ts"].map((n) => join(SRC, "chat", n));
    for (const f of [...names, ...beside]) {
      for (const i of valueImports(f)) {
        expect(/\/(execute|carryOut|approval|writeDeps)$/.test(i), `${rel(f)} imports ${i}`).toBe(false);
      }
    }
  });

  it("execute.ts is reached from approval.ts alone, and approval.ts and the writes from the hook alone", () => {
    // Types may be shared (writeDeps names the shape execute asks for); the code is reached from one place each.
    const code = (name: string) => new RegExp(`^import\\s+(?!type\\b)[^;]*?from\\s+"[^"]*\\/${name}"`, "m");
    expect(importersOf(code("execute"))).toEqual(["chat/tools/approval.ts"]);
    // The changes beyond a task's own (an event, a note, a bill) are made by carryOut.ts, which is the executor's and nobody else's.
    expect(importersOf(code("carryOut"))).toEqual(["chat/tools/execute.ts"]);
    expect(importersOf(code("approval"))).toEqual(["chat/tools/useChatTools.ts"]);
    expect(importersOf(code("writeDeps"))).toEqual(["chat/tools/useChatTools.ts"]);
  });

  it("a proposal is executed in one place, and only after the store has authorized the proposal", () => {
    const callers = allFiles.filter((f) => /\bexecuteProposal\(/.test(read(f)) && !/execute\.ts$/.test(f)).map(rel);
    expect(callers).toEqual(["chat/tools/approval.ts"]);
    const src = read(join(TOOLS_DIR, "approval.ts"));
    const accepted = src.indexOf(".approve(");
    const ran = src.indexOf("executeProposal(");
    expect(accepted).toBeGreaterThan(-1);
    expect(ran).toBeGreaterThan(accepted);
    // And the answer is checked in between: a no from the store returns before anything runs.
    expect(src.slice(accepted, ran)).toMatch(/if \(!verdict\.ok\) return/);
  });

  it("an approval is bound to a hash, a clock and a single use, in the store and nowhere else", () => {
    const src = read(join(TOOLS_DIR, "proposals.ts"));
    expect(src).toMatch(/async approve\(id: string, shownHash: string\)/);
    expect(src).toMatch(/shownHash !== p\.hash \|\| current !== p\.hash/);
    expect(src).toMatch(/this\.now\(\) >= p\.expiresAt/);
    expect(src).toMatch(/p\.state = "approved"/);
    // The state is only ever set to approved inside approve.
    expect(src.match(/state = "approved"/g)).toHaveLength(1);
    expect(src).toMatch(/hashPayload\(/);
    expect(read(join(SRC, "substrate", "canonical.ts"))).toMatch(/export function hashPayload/);
  });

  it("the conversation's engine is handed three roads to a write and no other, once each", () => {
    const chat = read(join(SRC, "chat", "ChatFlow.tsx"));
    for (const [as, road] of [["approve", "answer"], ["own", "ownWords"], ["grant", "granted"]]) {
      expect(chat.match(new RegExp(`${as}: tools\\.${road}\\b`, "g")), road).toHaveLength(1);
      // Handed over, and never called from the screen itself.
      expect(chat.match(new RegExp(`tools\\.${road}\\b`, "g")), road).toHaveLength(1);
    }
    const hook = read(join(TOOLS_DIR, "useChatTools.ts"));
    expect(hook.match(/\bapproveAndRun\(/g)!.length).toBe(2); // the card's, and the grant's
    expect(hook.match(/\brunOwnWords\(/g)).toHaveLength(1);
  });

  it("the card's road starts at the card's button: one call to approve, reached from his tap and from nothing else", () => {
    // The button (AskCard) runs its yes from a click and nowhere else.
    const card = read(join(SRC, "chat", "AskCard.tsx"));
    expect(card.match(/onYes(?=[^,?:\s])/g)).toHaveLength(1);
    expect(card).toContain("onClick={onYes}");
    expect(card).not.toMatch(/useEffect|setTimeout|requestAnimationFrame|autoFocus/);
    // The line (AskLine) hands that click on, with the card as it was drawn; nothing in it acts by itself.
    const line = read(join(SRC, "chat", "AskLine.tsx"));
    expect(line.match(/on\.yes\(/g)).toHaveLength(1);
    expect(line).toContain("onYes={() => on.yes(m, a)}");
    expect(line).not.toMatch(/useEffect|setTimeout|requestAnimationFrame|autoFocus/);
    // The hook (useAsks) is the only one that says yes for him, in that tap, and a card past its time is drawn again instead.
    expect(importersOf(/\basks\.yes\(/)).toEqual(["chat/useAsks.ts"]);
    const hook = read(join(SRC, "chat", "useAsks.ts"));
    expect(hook.match(/\basks\.yes\(/g)).toHaveLength(1);
    expect(hook).toMatch(/yes: \(m, a\) => \{\s*if \(!asks\.tap\(\)\) return;/);
    // The engine asks for the approval in one place, after it has looked that the card still stands as he saw it and is inside its five minutes.
    const engine = read(join(SRC, "chat", "asks.ts"));
    expect(engine.match(/\.approve\(/g)).toHaveLength(1);
    const act = engine.slice(engine.indexOf("private async act("), engine.indexOf(".approve("));
    expect(act).toMatch(/if \(!\(await this\.stands\(id, shown\)\)\) return;/);
    expect(act).toMatch(/if \(isStale\(/);
    expect(engine).not.toMatch(/setTimeout|setInterval/);
  });

  it("his own words go by his own setting, read at that moment, and what always asks can never come in by that door", () => {
    const engine = read(join(SRC, "chat", "asks.ts"));
    const calls = [...engine.matchAll(/(?:\bd|\.d\(\))\.own\(([^\n]*)/g)].map((m) => m[1]!);
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).toMatch(/ruleFor\((?:content|c), this\.d\(\)\.power\(\), true\)\.rule === "free"/);
    const route = read(join(TOOLS_DIR, "approval.ts"));
    expect(route).toMatch(/if \(alwaysAsks\(content\) \|\| !allowed\(\)\) return/);
    expect(route.indexOf("alwaysAsks(content)")).toBeLessThan(route.lastIndexOf("executeProposal("));
    // One list of what always asks, for the conversation and for the last door.
    expect(importersOf(/export function alwaysAsks/)).toEqual(["chat/ownRule.ts"]);
  });

  it("a delete, a cancel, a decision taken back, a bill, a subscription and words to somebody always ask", () => {
    const was = { title: "x", date: "2026-10-30", start: "17:00" };
    const all = [
      { kind: "delete_tasks", tasks: [{ id: "t", was: { text: "x", due: null, done: false } }] }, { kind: "delete_record", of: "note", id: "n", title: "x" }, { kind: "delete_record", of: "strand", id: "s", title: "x" },
      { kind: "cancel_events", verb: "cancel", events: [{ id: "e", was }] }, { kind: "revoke_decision", id: "d", decision: "x", says: "x" }, { kind: "add_sub", name: "Netflix", cents: 1599, every: "Monthly" },
      { kind: "edit", of: "bill", items: [{ id: "b", title: "x" }], set: { act: "amount", cents: 100 } }, { kind: "save", plan: [{ kind: "bill", title: "x", write: { raw: "x" } }] },
      { kind: "draft_message", personId: "p", name: "Kim", email: "", subject: "", body: "x", medium: "text" },
    ] as unknown as ProposalContent[];
    const free = { eventAdd: "free", eventMove: "free" } as const;
    for (const c of all) { expect(alwaysAsks(c), c.kind).toBe(true); expect(ruleFor(c, free, true).rule, c.kind).toBe("card"); }
  });

  it("what an assistant came up with, what he pasted and what was guessed is a card, whatever he has set", () => {
    const free = { eventAdd: "free", eventMove: "free" } as const;
    const all = [{ kind: "create_task", text: "x" }, { kind: "save", plan: [{ kind: "event", title: "x", write: { raw: "x" } }] }, { kind: "save", plan: [{ kind: "note", title: "x", write: { raw: "x" } }] }, { kind: "log_metric", key: "bodyweight", name: "x", value: 1, unit: "lb", on: "2026-10-30" }] as unknown as ProposalContent[];
    for (const c of all) { expect(ruleFor(c, free, true).rule, c.kind).toBe("free"); expect(ruleFor(c, free, false).rule, c.kind).toBe("card"); }
    // His own words are what he typed or said, in this line: an idea of the model's is measured against them before it may be called his.
    expect(importersOf(/from "\.\/own"|from "\.\/tools\/own"/).length).toBeGreaterThan(0);
  });

  it("the only delegated execution rechecks the inbox rule and reserves a grant slot", () => {
    const route = read(join(TOOLS_DIR, "approval.ts"));
    expect(route).toContain("if (!eligible(p.content, t)) return");
    expect(route).toContain("!store.limits.reserve(freeVersion)");
  });

  it("the cards belong to the signed-in user, not to a service the provider rebuilds on every token refresh", () => {
    const src = read(join(TOOLS_DIR, "useChatTools.ts"));
    expect(src).toMatch(/useUserId\(\)/);
    expect(src).toMatch(/storeFor\(userId \?\? /);
    expect(src).not.toMatch(/new WeakMap/);
  });

  it("the wiring hook itself calls no write on any service it holds", () => {
    const src = read(join(TOOLS_DIR, "useChatTools.ts"));
    const writes = [...src.matchAll(/\.\s*(create\w*|update\w*|delete\w*|remove\w*|add\w*|set[A-Z]\w*|complete(?!Turn)\w*|toggle\w*|append|clearAll|save\w*|put\w*|restore\w*|recreate\w*)\(/g)].map((m) => m[0]);
    expect(writes).toEqual([]);
  });

  it("the read tools are handed plain functions, never a service, so a read cannot reach a write", () => {
    for (const i of valueImports(join(TOOLS_DIR, "readTools.ts"))) {
      expect(/Service|NotesProvider|data\/|\/store|useAI|supabase|shared\/guard/.test(i), `readTools imports ${i}`).toBe(false);
    }
  });

  it("no text the model wrote reaches a write: a claim of a change is replaced, in code, by what the dispatcher did", () => {
    const chat = read(join(SRC, "chat", "ChatFlow.tsx"));
    expect(chat).toMatch(/screenClaims\(turn\.text, cards, strict\)/);
    // What was done is counted off the lines themselves, never off what the model says of them.
    expect(chat).toMatch(/tallyOf\(/);
    // The model's raw text is stored in one place only: the branch that found nothing to screen.
    expect(chat.match(/(?:say\("jarvis", |answer\()turn\.text/g)).toHaveLength(1);
  });

  it("nothing the model is still writing is drawn as it came: every telling of it is judged first, by the module the whole answer's rules live in", () => {
    const chat = read(join(SRC, "chat", "ChatFlow.tsx")), heard = [...chat.matchAll(/arriving\.hear\(([^\n]*)/g)].map((m) => m[1]!);
    expect(heard.length).toBeGreaterThanOrEqual(3);
    for (const h of heard) expect(h).toMatch(/^(?:wordsSoFar\(|plainSoFar\(|""\))/);
    // The line that draws it is given that and nothing else.
    expect(chat.match(/<LiveAnswer /g)).toHaveLength(1);
    expect(chat).toMatch(/<LiveAnswer text=\{arriving\.text\}/);
    const live = read(join(SRC, "chat", "tools", "liveWords.ts"));
    expect(live).toMatch(/withoutClaims\(/);
    expect(live).toMatch(/deadEnd\(/);
  });
});
