// EVERY WAIT LOOKS LIKE THIS APP AND READS ONE WAY (27 December 2026; Dave, in the Room: "haigens visuals and loading, processing, ect
// still are subpar. Brainstorm on all and vastly improve all."). What was found: a list still being read was grey bars and circles inside
// a rounded box, the boxed card his redesign took off every real page; the page that stood in for one still arriving was two grey boxes;
// and the words for a wait were written three ways ("Saving", "Saving...", "Saving…"). These hold the mend:
//   - a wait is the page's own line, unfilled, on the page: no box and no circle
//   - it draws nothing for the first 400 ms (his pick fine:47, "Show status after 400 ms"), wherever it is used
//   - a word that says something is under way ends in the one ellipsis, never three full stops
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SRC = join(__dirname, "..");
const at = (p: string) => readFileSync(join(SRC, p), "utf8");
const noComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const css = readdirSync(join(SRC, "styles")).filter((f) => f.endsWith(".css")).map((f) => at("styles/" + f).replace(/\/\*[\s\S]*?\*\//g, "")).join("\n");

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)) out.push(p);
  }
  return out;
}

describe("a list that is still being read", () => {
  const rows = noComments(at("shared/SkeletonRows.tsx"));
  it("is lines on the page: no card, no padded box, no circle", () => {
    expect(rows).not.toMatch(/className="[^"]*\b(card|pad-x|skel-circle)\b/);
    expect(rows).toMatch(/className="skel-rows"/);
    expect(rows).toMatch(/className="skel-mark"/);
    expect(css, "the old boxes and circles").not.toMatch(/\.skel-(card|circle|hero)\b/);
  });

  it("stands on the page margin at the app's row height, like the line that replaces it", () => {
    expect(css).toMatch(/\.skel-row \{[^}]*min-height: var\(--row-h\);[^}]*padding: 0 var\(--screen-x\);/);
    expect(css).toMatch(/\.skel-mark \{[^}]*width: 22px; height: 22px;/);
    expect(css, "no rule between unfilled lines").not.toMatch(/\.skel-row \+ \.skel-row/);
  });

  it("draws nothing for the first 400 ms, in a list and as a whole page", () => {
    expect(css).toMatch(/\.skel-rows \{ animation: skelLate 1ms linear 400ms both; \}/);
    expect(css).toMatch(/\.skel-screen \{ animation: skelLate 1ms linear 400ms both; \}/);
  });
});

describe("a page that is still arriving", () => {
  const screen = noComments(at("shared/SkeletonScreen.tsx"));
  it("holds the shape every page opens with: where the name goes, where the sentence goes, then lines", () => {
    expect(screen).toMatch(/className="core-hero skel-head"/);
    expect(screen).toMatch(/className="core-title"/);
    expect(screen).toMatch(/className="core-lead"/);
    expect(screen).toMatch(/<SkeletonRows/);
    expect(screen).not.toMatch(/skel-card/);
  });

  it("is what the shell and the guest pages show, never an empty screen", () => {
    expect(noComments(at("shell/AppShell.tsx"))).toMatch(/<Suspense fallback=\{<SkeletonScreen \/>\}>/);
    for (const f of ["more/SettingsGuest.tsx", "more/MoreFlow.tsx"]) expect(noComments(at(f)), f).not.toMatch(/fallback=\{<div className="screen" \/>\}/);
  });

  it("is not drawn above the conversation by the day's jobs", () => {
    expect(noComments(at("today/TodayFlow.tsx"))).toMatch(/if \(loading\) return jobsOnly \? null : <SkeletonScreen \/>;/);
  });
});

describe("the words for a wait", () => {
  it("end in the one ellipsis, never three full stops", () => {
    const hits: string[] = [];
    for (const f of walk(SRC)) {
      if (/[\\/]bench[\\/]/.test(f)) continue;
      const lines = noComments(readFileSync(f, "utf8")).split("\n");
      lines.forEach((l, i) => { if (/[A-Za-z]ing( [a-z]+){0,3}\.\.\.(?=["'`<{])/.test(l)) hits.push(`${f.slice(SRC.length + 1)}:${i + 1}`); });
    }
    expect(hits, "write the wait with the ellipsis character: Saving…").toEqual([]);
  });

  it("the conversation's working line moves while an answer is on its way", () => {
    expect(noComments(at("chat/ChatFlow.tsx"))).toMatch(/className="chat-live" aria-hidden="true"/);
    expect(css).toMatch(/\.chat-live i \{[^}]*animation: chat-live 1\.2s ease-in-out infinite;/);
    expect(css, "opacity only: nothing swells or shifts the words").toMatch(/@keyframes chat-live \{ 0%, 60%, 100% \{ opacity: 0\.25; \} 30% \{ opacity: 1; \} \}/);
  });
});
