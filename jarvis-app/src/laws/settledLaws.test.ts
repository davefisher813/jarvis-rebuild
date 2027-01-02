// TWELVE SETTLED LAWS THAT HAD NO CHECK (Dave's order of 2 January 2027: "the laws still with NO CHECK. A law counts only when a machine
// check in the build refuses a violation, with a test proving the refusal.").
//
// Each law below is a bold rule of CLAUDE.md that nothing in the build held at the source. Each has two parts: the check run over the
// real tree, which passes today, and a planted violation handed to the SAME checking function, which it refuses. A check with no planted
// case proves nothing (the standard audit, 27 December 2026: "a new check gets a planted fault, or its silence proves nothing").
//
// Where the tree breaks a law today the check is not bent round it. The break is named as a FINDING, held where it is by a ratchet (so a
// second one is refused), and the source was mended the same day (2 January 2027), so each law stands as written. The record, with the rules
// that still have no check and why, is docs/catalog/builders/L.md.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { TRASH_TYPES } from "../data/trash";
import { ENTITY_CHAT } from "../chat/types";
import { ENTITY_MONEY_TX } from "../money/tracker";
import { REACH_WORDS } from "../hub/doors";

const APP = join(__dirname, "..", "..");
const SRC = join(APP, "src");
const SQL = join(APP, "..", "jarvis-core", "supabase");

/** Every file under a folder, as paths from that folder with forward slashes. */
function walk(dir: string, keep: RegExp, from = dir, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, keep, from, out);
    else if (keep.test(f)) out.push(p.slice(from.length + 1).replace(/\\/g, "/"));
  }
  return out;
}
const noComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
/** What a file reaches for: `from "x"`, `import "x"`, `import("x")` and `require("x")`. */
const importsOf = (code: string) => [...noComments(code).matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g)].map((m) => m[1]!);
/** A test, a test kit, a bench or a law is not what the app ships. */
const NOT_SHIPPED = /\.test\.tsx?$|\.kit\.tsx?$|(^|\/)bench\/|(^|\/)laws\//;

// The whole app, read once: its source, its server routes, what it serves as it is, and its tools.
const TEXT = /\.(tsx?|m?js|html|json|css|txt|webmanifest)$/;
const tree: Record<string, string> = {};
for (const root of ["src", "api", "public", "tools"]) for (const f of walk(join(APP, root), TEXT)) tree[`${root}/${f}`] = readFileSync(join(APP, root, f), "utf8");
tree["index.html"] = readFileSync(join(APP, "index.html"), "utf8");
const paths = Object.keys(tree).sort();
/** The app's own code, as the build ships it: no test, kit, bench or law. Keys are paths from src/. */
const shippedSrc: Record<string, string> = Object.fromEntries(paths.filter((p) => p.startsWith("src/") && /\.tsx?$/.test(p) && !NOT_SHIPPED.test(p)).map((p) => [p.slice(4), tree[p]!]));
/** Everything a visitor or a server is handed: the shipped source, the routes, the public folder and the first page. */
const shipped: Record<string, string> = Object.fromEntries(paths.filter((p) => !p.startsWith("tools/") && !NOT_SHIPPED.test(p)).map((p) => [p, tree[p]!]));
const where = (files: Record<string, string>, hit: (code: string, path: string) => boolean) => Object.keys(files).filter((p) => hit(files[p]!, p)).sort();

describe("the tree these laws read", () => {
  it("is the real one", () => {
    expect(Object.keys(shippedSrc).length).toBeGreaterThan(1000);
    expect(tree["src/speech/mic.ts"]).toBeTruthy();
    expect(shipped["api/agent.ts"]).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 1. THERE IS ONE MICROPHONE (Dave through Alfred, 25 December 2026: "People just talk and it captures everything from the first sound").
//    CLAUDE.md: "There is one microphone (`speech/mic.ts`), and every recording goes through it ... Do not open a second stream".
// ---------------------------------------------------------------------------------------------------------------------------------------
/** True when the code asks the phone for a microphone itself. Asking whether the phone HAS one (a typeof, a `?.` with no call) is not that. */
const opensAMic = (code: string) => /\.getUserMedia\s*\(/.test(noComments(code));
const ONE_MIC = "speech/mic.ts";
// Mended 2 January 2027: speech/recorder.ts held `startRecording`, which asked for a microphone of its own and had no caller. It is gone.

describe("law: there is one microphone", () => {
  const openers = where(shippedSrc, opensAMic);
  it("nothing opens a microphone but speech/mic.ts", () => {
    expect(openers).toEqual([ONE_MIC]);
  });
  it("refuses a second stream, and does not mistake a question for one", () => {
    expect(opensAMic("const stream = await navigator.mediaDevices.getUserMedia({ audio: true });")).toBe(true);
    expect(where({ "gym/VoiceNote.tsx": "navigator.mediaDevices\n  .getUserMedia ({ audio: true }).then(use);", [ONE_MIC]: "" }, opensAMic)).toEqual(["gym/VoiceNote.tsx"]);
    expect(opensAMic('return typeof navigator.mediaDevices.getUserMedia === "function";')).toBe(false);
    expect(opensAMic("// the same getUserMedia() stream as the level meter")).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 2. TIDYING IS RULES, NEVER A MODEL (26 December 2026). CLAUDE.md: "Tidying is rules, never a model (`speech/tidy.ts`: fillers, new
//    line, new paragraph, scratch that), and nothing of his records rides with speech."
// ---------------------------------------------------------------------------------------------------------------------------------------
/** What in the tidier could be a model or a trip anywhere: an import from the AI, the network or his records, a fetch, or anything it waits on. */
function modelInTidy(code: string): string[] {
  const c = noComments(code), out: string[] = [];
  for (const i of importsOf(code)) if (!/^\.\/(pause|wire)$/.test(i)) out.push(`imports ${i}`);
  if (/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(c)) out.push("reaches the network");
  if (/\basync\b|\bawait\b|\bPromise\b|\.then\s*\(/.test(c)) out.push("waits on something");
  return out;
}

describe("law: tidying is rules, never a model", () => {
  it("speech/tidy.ts imports no model, reaches nothing and waits on nothing", () => {
    expect(tree["src/speech/tidy.ts"]!.length).toBeGreaterThan(500);
    expect(modelInTidy(tree["src/speech/tidy.ts"]!)).toEqual([]);
  });
  it("refuses a tidier that asks a model, by an import, a fetch or a wait", () => {
    expect(modelInTidy('import { callAI } from "../ai/AIService";\nexport const tidy = (s: string) => s;')).toEqual(["imports ../ai/AIService"]);
    expect(modelInTidy('export async function tidy(s: string) { return (await fetch("/api/ai", { method: "POST", body: s })).text(); }')).toEqual(["reaches the network", "waits on something"]);
    expect(modelInTidy('export const tidy = (s: string, notes: { list(): Promise<string[]> }) => notes.list().then(() => s);')).toEqual(["waits on something"]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 3. THE GATE NEVER TOUCHES A DUE RECORD (Alfred's order of 26 December 2026). CLAUDE.md: "`today/needsQueue.ts`, `today/Remodel.tsx`
//    and `deliver/` import nothing from `suggest/` ... Do not route a bill, a task or an event through it."
//    suggest/behaviour.test.tsx looked at one file of deliver/ (lanes.ts). This reads all of it, and a new file there is read the day it lands.
// ---------------------------------------------------------------------------------------------------------------------------------------
const reachesSuggest = (code: string) => importsOf(code).filter((i) => /(^|\/)suggest(\/|$)/.test(i));
const DUE = (p: string) => p === "today/needsQueue.ts" || p === "today/Remodel.tsx" || p.startsWith("deliver/");

describe("law: the gate never touches a due record", () => {
  const due = Object.keys(shippedSrc).filter(DUE);
  it("the queue, the Needs You page and every file of deliver/ import nothing from suggest/", () => {
    expect(due).toEqual(expect.arrayContaining(["today/needsQueue.ts", "today/Remodel.tsx", "deliver/lanes.ts", "deliver/handover.ts", "deliver/queue.ts"]));
    expect(due.filter((p) => reachesSuggest(shippedSrc[p]!).length > 0)).toEqual([]);
  });
  it("refuses a due record routed through the gate, by a plain import or a late one", () => {
    expect(reachesSuggest('import { passes } from "../suggest/gate";')).toEqual(["../suggest/gate"]);
    expect(reachesSuggest('const { quieter } = await import("../suggest/kinds");')).toEqual(["../suggest/kinds"]);
    expect(reachesSuggest('import { rankNeeds } from "../today/needsQueue";\n// the gate (suggest/gate.ts) is not for these')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 4. NOTHING REAL IS COMPILED INTO THE APP (28 December 2026). CLAUDE.md: "A fixture, an example in a prompt or a placeholder is
//    invented, never copied from his records." legal/content.ts, on the one real address the app must carry: "this is the only place it is
//    written down." The address itself is never written in this file: it is read from that constant.
// ---------------------------------------------------------------------------------------------------------------------------------------
const PERSONAL = ["gmail.com", "googlemail.com", "icloud.com", "me.com", "mac.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "aol.com", "proton.me", "protonmail.com", "fastmail.com"];
const ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const addressesIn = (text: string) => [...new Set((text.match(ADDRESS) ?? []).map((a) => a.toLowerCase()))];
/** A mailbox a person owns, as against a company's sender or a made-up domain. */
const personalIn = (text: string) => addressesIn(text).filter((a) => PERSONAL.includes(a.slice(a.indexOf("@") + 1)));
/** The name of a mailbox with its dots, digits and plus tags taken off: the same person on another provider has the same one. */
const owner = (address: string) => address.slice(0, address.indexOf("@")).replace(/\+.*$/, "").replace(/[^a-z]/gi, "").toLowerCase();
/** Where an address is written down. */
const holders = (files: Record<string, string>, address: string) => where(files, (t) => t.toLowerCase().includes(address.toLowerCase()));
/** Where the same mailbox's name stands on an address that is not the support one. */
const siblings = (files: Record<string, string>, address: string) => where(files, (t) => addressesIn(t).some((a) => a !== address.toLowerCase() && owner(a) === owner(address)));

const SUPPORT = /export const SUPPORT_EMAIL = "([^"]+)"/.exec(tree["src/legal/content.ts"]!)?.[1] ?? "";
const SUPPORT_PLACES = ["public/privacy.html", "public/support.html", "public/terms.html", "src/legal/content.ts"];
// Mended 2 January 2027: the support address had been copied into two fixtures, and its name stood on another provider in a third. All three
// are invented addresses now.

describe("law: nothing real is compiled into the app (addresses)", () => {
  it("the one support address is read from legal/content.ts", () => { expect(SUPPORT).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/); });
  it("what the app ships holds no person's mailbox but the support address, in its four places", () => {
    const found = Object.keys(shipped).flatMap((p) => personalIn(shipped[p]!).filter((a) => a !== SUPPORT.toLowerCase() || !SUPPORT_PLACES.includes(p)).map(() => p));
    expect(found, "a personal mailbox written into shipped source").toEqual([]);
  });
  it("the support address is written in its four places, and nowhere else", () => {
    expect(holders(tree, SUPPORT)).toEqual(SUPPORT_PLACES);
  });
  it("the same mailbox's name stands on no other provider, anywhere", () => {
    expect(siblings(tree, SUPPORT)).toEqual([]);
  });
  it("refuses a person's mailbox in source, a copy of the support address, and its name on another provider", () => {
    // Put together here so the planted addresses are in no file as text. An underscore cannot be in a mailbox name at that provider.
    const planted = ["not_a_real_mailbox", "gmail.com"].join("@"), support = ["help.desk77", "planted.invalid"].join("@"), twin = ["helpdesk", "icloud.com"].join("@");
    expect(personalIn(`const OWNER = "${planted}";`)).toEqual([planted]);
    expect(personalIn('placeholder="name@example.com" from="no-reply@accounts.example.org"')).toEqual([]);
    const files = { "src/legal/content.ts": `export const SUPPORT_EMAIL = "${support}";`, "src/mail/fixture.test.ts": `"This message was sent to ${support}"`, "src/today/row.test.tsx": `parts: ["${twin}"]`, "src/a.ts": "" };
    expect(holders(files, support)).toEqual(["src/legal/content.ts", "src/mail/fixture.test.ts"]);
    expect(siblings(files, support)).toEqual(["src/today/row.test.tsx"]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 5. HOW MUCH POWER IS THE USER'S SETTING, NEVER A NAME IN CODE (Dave, 24 December 2026, through Alfred: "I don't want to fucking decide
//    that for people."). CLAUDE.md: "Never write his id or email to give him his level, and never add a hard-coded power level."
//    An account's id is a UUID and an account's name is its address: neither is written into code, and code never asks "is it this one".
// ---------------------------------------------------------------------------------------------------------------------------------------
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
/** The id every API's documentation uses as its example. It stands in two comments, on what a prompt's line looks like. */
const DOC_EXAMPLE = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const idsIn = (code: string) => [...new Set((code.match(UUID) ?? []).map((u) => u.toLowerCase()))].filter((u) => u !== DOC_EXAMPLE);
/** A whole address as a string in code: a name, then its domain. A bare "@domain" is a provider, not an account. */
const AN_ADDRESS = String.raw`["'\`][A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+["'\`]`;
const ASKS = new RegExp(`(?:[=!]==?|\\bcase\\b|\\.(?:includes|endsWith|startsWith|has|indexOf)\\s*\\()\\s*${AN_ADDRESS}|\\[[^\\]\\n]*${AN_ADDRESS}[^\\]\\n]*\\]\\s*\\)?\\s*\\.(?:includes|indexOf|some|find|has)\\s*\\(`);
/** Code that asks whether an account is one particular address: a compare, a case, or a list looked in. */
const asksForAnAddress = (code: string) => ASKS.test(noComments(code));
/** His signed rulings are cited by id (core/orders.ts). A ruling's id is no account's. */
const RULINGS = "src/core/orders.ts";
const code = Object.fromEntries(Object.keys(shipped).filter((p) => /\.tsx?$/.test(p)).map((p) => [p, shipped[p]!]));

describe("law: no account is written into code", () => {
  it("no shipped file holds an id but his rulings, cited in core/orders.ts", () => {
    expect(where(code, (c) => idsIn(c).length > 0)).toEqual([RULINGS]);
    expect(idsIn(code[RULINGS]!)).toHaveLength((code[RULINGS]!.match(/rulingId: "/g) ?? []).length);
  });
  it("no shipped code asks whether an account is one particular address", () => {
    expect(where(code, asksForAnAddress)).toEqual([]);
  });
  it("refuses a level given to one id or one address", () => {
    expect(idsIn('if (user.id === "8b1d6f0e-2c3a-4e5f-9a7b-0c1d2e3f4a5b") return "free";')).toEqual(["8b1d6f0e-2c3a-4e5f-9a7b-0c1d2e3f4a5b"]);
    expect(idsIn(`// "- [id: t1] Call the coach (${DOC_EXAMPLE})"`)).toEqual([]);
    expect(asksForAnAddress('const tier = email === "owner@planted.invalid" ? "free" : "ask";')).toBe(true);
    expect(asksForAnAddress('if (["owner@planted.invalid"].includes(email)) return "free";')).toBe(true);
    expect(asksForAnAddress('if (new Set(["a@planted.invalid", "owner@planted.invalid"]).has(email)) return "free";')).toBe(true);
    expect(asksForAnAddress('switch (email) { case "owner@planted.invalid": return "free"; }')).toBe(true);
    // A provider's whole domain is not an account: sign-in reads Apple's relay domain this way (auth/appleSignIn.ts).
    expect(asksForAnAddress('return email.toLowerCase().endsWith("@relay.planted.invalid");')).toBe(false);
    expect(asksForAnAddress('<input placeholder="name@example.com" />')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 6. THE DAY'S KNOCKS STOP AT 24 (Dave, 22 December 2026, through Alfred: the wake system is on; 26 December: a wake held back says so).
//    CLAUDE.md: "past the day's 24 knocks ONE flag a day says 'No Wakes Left Today' ... The ceiling is his loop limit: never raise it in
//    code." It is one number, in one function of the database (0087, `jarvis_knock_limits`), and every later rule reads it from there.
// ---------------------------------------------------------------------------------------------------------------------------------------
const KNOCKS_A_DAY = 24;
/** What is wrong with the day's ceiling in a set of SQL files: another number, or the limits made again without it. */
function ceilingMoved(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [f, sql] of Object.entries(files)) {
    const live = sql.replace(/--.*$/gm, "");
    for (const m of live.matchAll(/'per_day'\s*,\s*([0-9]+)/g)) if (Number(m[1]) !== KNOCKS_A_DAY) out.push(`${f}: per_day ${m[1]}`);
    if (/create\s+(?:or\s+replace\s+)?function\s+jarvis_knock_limits\s*\(/i.test(live) && !/'per_day'\s*,\s*[0-9]+/.test(live)) out.push(`${f}: the limits are made again with no ceiling of ${KNOCKS_A_DAY}`);
  }
  return out.sort();
}
const sqlFiles: Record<string, string> = Object.fromEntries(walk(SQL, /\.sql$/).map((f) => [f, readFileSync(join(SQL, f), "utf8")]));

describe("law: the day's knocks stop at 24, and no code raises it", () => {
  it("the database sets the ceiling once, at 24, and nothing sets another", () => {
    expect(Object.keys(sqlFiles).length).toBeGreaterThan(100);
    const sets = Object.keys(sqlFiles).filter((f) => /'per_day'\s*,\s*[0-9]+/.test(sqlFiles[f]!.replace(/--.*$/gm, "")));
    expect(sets).toEqual(["migrations/0087_room_knock.sql"]);
    expect(ceilingMoved(sqlFiles)).toEqual([]);
  });
  it("the sender that knocks holds no daily number of its own: it sends what the database says is owed", () => {
    const worker = noComments(tree["api/_knockWorker.ts"]!);
    expect(worker.length).toBeGreaterThan(500);
    expect(worker).not.toMatch(/per_?day|perDay|a_day|daily/i);
  });
  it("refuses a raised ceiling, and the limits made again without one", () => {
    expect(ceilingMoved({ "migrations/0199_more_wakes.sql": "create or replace function jarvis_knock_limits() returns jsonb language sql as $$\n  select jsonb_build_object('per_user_root', 3, 'per_day', 48); $$;" })).toEqual(["migrations/0199_more_wakes.sql: per_day 48"]);
    expect(ceilingMoved({ "ops/no_limit.sql": "create or replace function jarvis_knock_limits() returns jsonb language sql as $$ select jsonb_build_object('per_user_root', 3); $$;" })).toEqual([`ops/no_limit.sql: the limits are made again with no ceiling of ${KNOCKS_A_DAY}`]);
    expect(ceilingMoved({ "migrations/0087_room_knock.sql": "-- it was 'per_day', 12 in the first cut\nselect jsonb_build_object('per_day', 24);" })).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 7. A FRESHER LIST DROPS THE STORE'S COPY BEFORE A PAGE IS TOLD (27 December 2026, a card answered on one screen and still open on the
//    other). CLAUDE.md: "A fresher list drops the store's three-second copy before a page is told (`data/store.ts` `tellFresh`). Do not
//    call `notifyFreshLists` from a sync path by itself: the page then draws the old list and never looks again."
// ---------------------------------------------------------------------------------------------------------------------------------------
/** The text between a call's brackets, from the index of its opening one. */
function argsAt(code: string, open: number): string {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === "(") depth++;
    else if (code[i] === ")" && --depth === 0) return code.slice(open + 1, i);
  }
  return code.slice(open + 1);
}
/** Each place a sync path is wired (the live feed, the phone's own cache) without `tellFresh` as what it tells. */
function toldStale(code: string): string[] {
  const c = noComments(code), out: string[] = [];
  for (const m of c.matchAll(/\b(wireRealtime|new CachedAdapter)\s*\(/g)) {
    if (/function\s+$/.test(c.slice(0, m.index))) continue; // where it is written, not where it is wired
    const args = argsAt(c, m.index! + m[0].length - 1);
    if (!/\btellFresh\s*\(/.test(args)) out.push(`${m[1]}(${args.replace(/\s+/g, " ")})`);
  }
  return out;
}
const tellsByItself = (c: string) => /\bnotifyFreshLists\s*\(/.test(noComments(c).replace(/function\s+notifyFreshLists\s*\(/, ""));

describe("law: a fresher list drops the store's copy before a page is told", () => {
  it("the live feed and the phone's cache are both wired with tellFresh", () => {
    const wired = Object.values(shippedSrc).flatMap((c) => [...noComments(c).matchAll(/\b(wireRealtime|new CachedAdapter)\s*\((?=[^)]*tellFresh)/g)]);
    expect(wired.length).toBeGreaterThanOrEqual(2);
    expect(where(shippedSrc, (c) => toldStale(c).length > 0)).toEqual([]);
  });
  it("tellFresh drops the copy first, and the resume does the same before it tells", () => {
    const tell = /export const tellFresh = [\s\S]*?\n\};/.exec(tree["src/data/store.ts"]!)![0];
    expect(tell.indexOf("invalidate")).toBeGreaterThan(-1);
    expect(tell.indexOf("invalidate")).toBeLessThan(tell.indexOf("notifyFreshLists(entityType)"));
    const resume = noComments(tree["src/data/resumeRefresh.ts"]!);
    expect(resume.indexOf("store.invalidateAll()")).toBeGreaterThan(-1);
    expect(resume.indexOf("store.invalidateAll()")).toBeLessThan(resume.indexOf("notify(ALL_LISTS)"));
  });
  it("nothing else tells the pages by itself but the screen that has just saved his own edit", () => {
    // data/KeptVersions.tsx tells after `store.update`, his own save from Compare Edits: a write of his, not a sync path.
    expect(where(shippedSrc, (c, p) => p !== "data/store.ts" && tellsByItself(c))).toEqual(["data/KeptVersions.tsx"]);
  });
  it("refuses a sync path wired to tell the pages by itself", () => {
    expect(toldStale("useEffect(() => wireRealtime(supabase, userId), [userId]);")).toEqual(["wireRealtime(supabase, userId)"]);
    expect(toldStale("const cached = new CachedAdapter(real, notifyFreshLists, keepVersion);")).toEqual(["new CachedAdapter(real, notifyFreshLists, keepVersion)"]);
    expect(toldStale("useEffect(() => wireRealtime(supabase, userId, tellFresh(() => storeNow.current)), [userId]);")).toEqual([]);
    expect(tellsByItself("channel.on('change', (row) => { notifyFreshLists(row.entity_type); });")).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 8. DELETE EVERYTHING LIVES IN ONE PLACE (Dave through Alfred, 26 December 2026). CLAUDE.md: "Your Data is two doors ... Delete Your
//    Information (the disclosures on the card; no delete button exists until he types DELETE). Delete everything lives nowhere else."
// ---------------------------------------------------------------------------------------------------------------------------------------
const MAKES_IT = "auth/AuthProvider.tsx", THE_DOOR = "settings/YourDataPage.tsx";
/** Files that can start the delete of a whole account: by the sign-in's own function, or by the route itself. */
const deleteDoors = (files: Record<string, string>) => where(files, (c) => /\bdeleteAccount\b|\/api\/account\/delete\b/.test(noComments(c)));

describe("law: delete everything lives nowhere but Your Data", () => {
  it("only the sign-in makes it and only Your Data reaches for it", () => {
    expect(deleteDoors(shippedSrc)).toEqual([MAKES_IT, THE_DOOR]);
    expect(where(shippedSrc, (c) => /\/api\/account\/delete\b/.test(noComments(c)))).toEqual([MAKES_IT]);
  });
  it("and Your Data asks for the typed word before it", () => {
    const page = noComments(shippedSrc[THE_DOOR]!);
    expect(page.indexOf('"DELETE"')).toBeGreaterThan(-1);
    expect(page.indexOf('"DELETE"')).toBeLessThan(page.indexOf("await deleteAccount()"));
  });
  it("refuses a second door to it, by the function or by the route", () => {
    const more = { [MAKES_IT]: "deleteAccount: async () => {}", [THE_DOOR]: "const { deleteAccount } = useAuth();", "more/SystemPage.tsx": "const { deleteAccount } = useAuth();\n<DangerRow label=\"Delete Account\" onClick={() => void deleteAccount()} />", "admin/AdminPanel.tsx": 'await fetch(apiUrl("/api/account/delete"), { method: "POST" });', "account/deleteAccount.ts": "export async function deleteAccountEverywhere() {}" };
    expect(deleteDoors(more)).toEqual(["admin/AdminPanel.tsx", MAKES_IT, "more/SystemPage.tsx", THE_DOOR].sort());
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 9. EVERY PROBLEM CARRIES ITS FIX (Dave, 26 December 2026, on his Needs You page: "Just don't give me problems without solutions all
//    day."). CLAUDE.md: "A problem line is never drawn with nothing to tap. `today/ProblemRow.tsx`'s `action` is required."
//    The compiler refuses a problem with no action only while the field is required, so this holds the field.
// ---------------------------------------------------------------------------------------------------------------------------------------
/** True when a problem cannot be written without its fix: the field is there, is not optional, and may not be nothing. */
function fixIsRequired(code: string): boolean {
  const field = /\n\s*action(\??):\s*(.+);[ \t]*(?=\n)/.exec(noComments(code));
  return !!field && field[1] === "" && /^\{\s*label: string; run: \(\) => /.test(field[2]!) && !/\b(null|undefined)\b/.test(field[2]!);
}

describe("law: a problem line is never drawn with nothing to tap", () => {
  const row = tree["src/today/ProblemRow.tsx"]!;
  it("a problem's action is a required field, with words and something to run", () => { expect(fixIsRequired(row)).toBe(true); });
  it("and the line draws it as a button every time", () => {
    const c = noComments(row);
    expect(c).toMatch(/const act = p\.action;/);
    expect(c).not.toMatch(/\{act && |act \? |p\.action\?\./);
  });
  it("refuses the field made optional, or made to take nothing", () => {
    expect(fixIsRequired(row.replace(/\n(\s*)action:/, "\n$1action?:"))).toBe(false);
    expect(fixIsRequired(row.replace(/(\n\s*action: .+);/, "$1 | null;"))).toBe(false);
    expect(fixIsRequired("export interface Problem {\n  key: string;\n  parts: string[];\n}")).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 10. WHAT NEVER WAITS IN THE TRASH (27 and 31 December 2026). CLAUDE.md: "a whole chat's delete is still hard (`chat_message` stays
//     out of `TRASH_TYPES`)" and "areas, money accounts and subscriptions wait there too; a payment does not, because a match to it would
//     not survive the copy."
// ---------------------------------------------------------------------------------------------------------------------------------------
const NEVER_KEPT = [ENTITY_CHAT, ENTITY_MONEY_TX];
const keptInError = (types: readonly string[]) => types.filter((t) => NEVER_KEPT.includes(t));

describe("law: a chat's messages and a payment never wait in the Trash", () => {
  it("neither kind is on the Trash's list, and what was ruled in is", () => {
    expect([ENTITY_CHAT, ENTITY_MONEY_TX]).toEqual(["chat_message", "money_tx"]);
    expect(keptInError(TRASH_TYPES)).toEqual([]);
    expect(TRASH_TYPES).toEqual(expect.arrayContaining(["task", "event", "money_account", "money_sub"]));
  });
  it("refuses either one added to the list", () => {
    expect(keptInError([...TRASH_TYPES, "chat_message"])).toEqual(["chat_message"]);
    expect(keptInError(["task", "money_tx", "event"])).toEqual(["money_tx"]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 11. WHO HE CAN PICK IS READ FROM THE SERVER (Dave through Alfred, 27 December 2026: "Each named agent has its own door in the app").
//     CLAUDE.md: "Who he can pick is read from the server, never a list in code (`hub/doors.ts` `picks`) ... The line under the names
//     says what his message does (`REACH_WORDS`) ... Never a promise of a time."
// ---------------------------------------------------------------------------------------------------------------------------------------
/** An agent's name written into the code that lists who he can pick: as a word of its own, or as a string or a key. */
const namesAnAgent = (code: string) => [...new Set([...noComments(code).matchAll(/\b(alfred|duet|astra|tyrion)\b|["'`](dot|p1)["'`]|\b(dot|p1)\s*:/gi)].map((m) => (m[1] ?? m[2] ?? m[3])!.toLowerCase()))];
/** Words that promise when: a number, a unit of time, or "soon". */
const promisesATime = (words: string) => /[0-9]|\b(second|minute|hour|moment|instant|soon|shortly|right away|immediately|at once)s?\b/i.test(words);

describe("law: who he can pick is read from the server, never a list in code", () => {
  const doors = tree["src/hub/doors.ts"]!;
  it("hub/doors.ts names no agent: its picks are made from what the server said", () => {
    expect(noComments(doors)).toMatch(/export function picks\(/);
    expect(namesAnAgent(doors)).toEqual([]);
  });
  it("the line under the names never promises a time", () => {
    expect(Object.values(REACH_WORDS).length).toBeGreaterThanOrEqual(3);
    expect(Object.values(REACH_WORDS).filter(promisesATime)).toEqual([]);
  });
  it("refuses a list of names in code, and a promise of when", () => {
    expect(namesAnAgent('const TEAM = ["Alfred", "Dot", "Duet"];')).toEqual(["alfred", "dot", "duet"]);
    expect(namesAnAgent('const ROLES = { p1: { role: "builds" }, astra: { role: "reviews" } };')).toEqual(["p1", "astra"]);
    expect(namesAnAgent("// a connection P1 and Duet share is shown as them\nconst seats = state.seats.map((s) => s.seat);")).toEqual([]);
    expect(promisesATime("Answers in Under a Minute")).toBe(true);
    expect(promisesATime("Wakes in 20 s")).toBe(true);
    expect(promisesATime("Your Message Wakes It")).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// 12. THE FOUNDATION NUMBERS (Dave, 17 December 2026, the twelve cards of the wrap-up page; 22 December 2026, "the pick wins").
//     CLAUDE.md: "Row height 56.5 (`--row-h`, his render over the catalog's 62). Action height 56 (`--action-h`) ... Title size 30
//     (`--t-h1`, `--t-title`)" and "tap 48 (`--tap-min`), section gap 20". The margin (22) and the card radius (16) are held by
//     laws/warmPalette.test.ts; these five had no pin.
// ---------------------------------------------------------------------------------------------------------------------------------------
const FOUNDATION: Record<string, string> = {
  "--row-h": "56.5px",
  "--action-h": "56px",
  "--tap-min": "48px",
  "--t-h1": "calc(30px * var(--type-scale))",
  "--t-title": "calc(30px * var(--type-scale))",
  "--section-gap": "var(--s-5)",
  "--s-5": "20px",
};
/** Each foundation number the app's first `:root` block does not declare as he ruled it. */
function foundationMoved(css: string): string[] {
  const root = /:root\s*\{([\s\S]*?)\n\}/.exec(css.replace(/\/\*[\s\S]*?\*\//g, ""))?.[1] ?? "";
  return Object.entries(FOUNDATION).flatMap(([name, want]) => {
    const got = new RegExp("(?:^|[;\\s])" + name + ":\\s*([^;]+);").exec(root)?.[1]?.trim();
    return got === want ? [] : [`${name}: ${got ?? "not declared"}`];
  });
}

describe("law: the foundation numbers are the ones he ruled", () => {
  const ds = tree["src/styles/jarvis-design-system.css"]!;
  it("row 56.5, action 56, tap 48, titles 30, section gap 20", () => { expect(foundationMoved(ds)).toEqual([]); });
  it("refuses a number moved, and one taken out", () => {
    expect(foundationMoved(ds.replace("--row-h: 56.5px;", "--row-h: 62px;"))).toEqual(["--row-h: 62px"]);
    expect(foundationMoved(ds.replace("--tap-min: 48px;", "--tap-min: 44px;"))).toEqual(["--tap-min: 44px"]);
    expect(foundationMoved(ds.replace(/--t-h1: calc\(30px \* var\(--type-scale\)\);/, "--t-h1: calc(26px * var(--type-scale));"))).toEqual(["--t-h1: calc(26px * var(--type-scale))"]);
    expect(foundationMoved(ds.replace("--action-h: 56px;", ""))).toEqual(["--action-h: not declared"]);
    expect(foundationMoved(":root {\n  --s-5: 32px;\n}")).toHaveLength(Object.keys(FOUNDATION).length);
  });
});
