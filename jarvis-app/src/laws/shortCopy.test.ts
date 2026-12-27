// LAW (Dave, 2026-08-15): the app never talks in long sentences. Lists and
// meta lines are FACTS: short fragments, joined with a middle dot, values on
// the right, actions as buttons. The enforceable core: no rendered string
// literal contains a sentence boundary (". " followed by a capital), which
// is what multi-sentence prose always has and fact fragments never do.
//
// Exemptions, each deliberate:
// - Legal pages (Privacy, Terms, Support, LegalScreen): legally prose.
// - Onboarding (steps.ts, OnboardingFlow.tsx): the one surface where JARVIS
//   talks conversationally, by design (pending Dave's word to fragment it).
// - AI prompt builders: model instructions, not UI.
// - Comment lines, tests, bench, spec harnesses.

import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..");

const EXEMPT_FILES = new Set([
  // Demo seed prose is simulated USER content for previews, not UI copy.
  "data/seedNotes.ts",
  // UP-LAUNCH-05 (2026-09-05): the three legal screens no longer hold any
  // prose. The Privacy Policy, the Terms and the Support text live once in
  // legal/content.ts and are rendered into both the app and public/*.html,
  // so the exemption follows the words rather than the file that used to
  // hold them. legal/Body.tsx and legal/html.ts contain no copy at all.
  "legal/content.ts",
  "settings/LegalScreen.tsx",
  "onboarding/steps.ts",
  "onboarding/OnboardingFlow.tsx",
  // Prompt-heavy files: their sentences go to the model, not the screen.
  // Their few UI strings are individually short-copy compliant; the file
  // stays here because the scanner cannot tell a prompt from a label.
  "ai/voice.ts",
  "ai/clock.ts",
  // The Trash receipt (Dave, 2026-09-28): "N conversations moved to Trash.
  // Gmail keeps them for 30 days." is his sentence, in his words. Every other
  // string in the file is a fragment.
  "messages/bulkMail.ts",
  // The agent protocol's error vocabulary (docs/jarvis-unified, slice 02):
  // the one safe line an OUTSIDE assistant reads in an API answer, from
  // API-AND-VALIDATION.md, never drawn on a screen. And the export file's
  // disclosure lines, written into a file the person hands to somebody else.
  "substrate/gateway/protocol.ts",
  "substrate/context/exportImport.ts",
  // Take Your Data (26 December 2026): the opening lines of the file he takes (when it was taken, what is not in it) are whole sentences
  // written INTO that file, for whoever opens it later, exactly as the export's disclosure lines above. Nothing in the file is drawn on a screen.
  "backup/takeData.ts",
  // The intake's routine and its refusals (24 December 2026): whole sentences an OUTSIDE assistant reads in what check-in hands it, never
  // drawn on a screen, for the same reason as the protocol's vocabulary above. The file holds nothing the app renders, and says so.
  "intake/words.ts",
  // The spending limit's refusals (Dave, 2026-09-28): "AI paused. You reached
  // your $5 limit." is his sentence, in his words, two short sentences on
  // purpose. The file holds nothing else that renders.
  "ai/aiBudget.ts",
  "chat/chatPrompt.ts",
  // The chat box order (2026-10-24): every sentence the tool layer says to the model (the rules it works under and the words a refusal
  // comes back in), kept in this one file. Never drawn: the person reads the thread's own lines, which the app writes in its own voice.
  "chat/tools/toolPrompt.ts",
  "tasks/breakdown.ts",
  "ai/capture.ts",
  "ai/suggestions.ts",
  // The writing system, wave 4: the prompts JARVIS reads on a selection are
  // model text, the same as voice.ts, never rendered.
  "notes/aiActions.ts",
  "ai/context.ts",
  // C-20 (Astra, 2026-09-12): the JARVIS Found system prompt, model
  // instructions in the same class as every prompt above.
  "notes/jarvisFound.ts",
  // Part 3 wave 3 (2026-09-13): the Insights explain prompt, model
  // instructions again; its one UI string is on InsightEvidence.tsx.
  "brain/explainInsight.ts",
  "messages/triage.ts",
  "messages/deck.ts",
  "messages/waiting.ts",
  // 2026-09-29: sample emails for the notification tests, other people's
  // words in a test-support file. Never rendered.
  "messages/notificationFixtures.ts",
  "messages/sentSweep.ts",
  "messages/cardDraft.ts",
  // Prompt files, plus the bodies of messages the user SENDS. An outgoing
  // email is prose by nature; the short-copy law governs UI labels.
  "messages/meetingTimes.ts",
  "messages/saidWhat.ts",
  "messages/escalate.ts",
  // mailAction.ts is escalate.ts's successor and inherits its exemption for
  // the same reason: its long strings are DRAFTER INSTRUCTIONS sent to the
  // model, never rendered. Its UI strings are the action labels, and those
  // are covered by their own law in mailAction.test.ts, which checks every
  // one of them for Title Case and for promising only what it performs.
  "messages/mailAction.ts",
  "messages/autoReply.ts",
  "messages/attachSuggest.ts",
  "messages/brief.ts",
  "messages/handoff.ts",
  "messages/commitments.ts",
  "messages/bodyText.ts",
  // UP-MIND-06 and UP-MIND-12 (2026-09-05): the shared untrusted-content
  // clause and the evidence extractor's system prompt. Same class as every
  // other entry here: sentences written FOR a model, never rendered.
  "messages/untrusted.ts",
  "messages/evidence.ts",
  "people/messageDraft.ts",
  "people/lastContact.ts",
  "tasks/firstStep.ts",
  "gym/extract.ts",
  "health/seasonFeed.ts",
  "schedule/planDayAI.ts",
  "schedule/scheduleExtract.ts",
  // UP-CORE-12 (2026-09-05): the syllabus prompt, for the same reason as
  // scheduleExtract's above. Its rendered strings live in
  // SyllabusUploadFlow.tsx, which this law scans normally.
  "life/syllabusExtract.ts",
  // UP-CORE-13 (2026-09-05): the receipt prompt, same reason again. Its one
  // rendered string lives in MoneyFlow.tsx, which this law scans normally.
  "money/receiptExtract.ts",
  "brain/docs/BrainDocPage.tsx",
  // 24 December 2026: how the model speaks in AI Coach Chat. Written for the model, never rendered.
  "gym/coachPrompt.ts",
  // 27 December 2026: the definitions of the chat's own tools, sent to the model by the server. No screen draws one.
  "chat/tools/registry.ts",
  // 24 December 2026 (the workout redesign, Dave: "a new design"): the lines the workout says out loud. Heard, never drawn.
  "gym/spokenLines.ts",
  // TRACK 3 (2026-09-19): the booking confirmation and cancellation EMAILS.
  // Not rendered anywhere: these strings are the body of a message that lands
  // in a stranger's mail client, and this law is about UI copy, where a second
  // sentence in one label is a paragraph pretending to be a button. An email
  // that may not contain two sentences is not an email. Same principle as the
  // prompt files above: the strings leave the app rather than appearing in it.
  "booking/receipt.ts",
]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
}

const rel = (f: string) => relative(SRC, f).replace(/\\/g, "/");

describe("law: no long sentences in the UI", () => {
  it("no rendered string literal carries a sentence boundary", () => {
    const offenders: string[] = [];
    for (const f of walk(SRC)) {
      const r = rel(f);
      if (EXEMPT_FILES.has(r) || r.startsWith("bench/") || r.startsWith("testpanel/") || /Spec\.ts$|notesSpec|tasksSpec/.test(r)) continue;
      const lines = readFileSync(f, "utf8").split("\n");
      lines.forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
        // Why a tool call was turned down goes back to the model in that call's result (chat/tools/dispatcher.ts `threw`), and to no screen.
        if (r.startsWith("chat/tools/") && t.includes("new ToolFailure(")) return;
        // String literals on this line (double-quoted or template), with a
        // sentence boundary inside: ". " then a capital letter.
        for (const m of line.matchAll(/["`]((?:[^"`\\\n]|\\.)*?\. [A-Z](?:[^"`\\\n]|\\.)*?)["`]/g)) {
          // Abbreviation-shaped false positives stay legal: "e.g. Rent",
          // version-ish "v2. X" does not occur in copy.
          if (/\b(e\.g|i\.e|vs|etc)\. [A-Z]/.test(m[1]!)) continue;
          // Middle initials in names ("Marcus Delaney") are not sentences.
          if (/\b[A-Z]\. [A-Z]/.test(m[1]!)) continue;
          // Only the selected Home lead, Dave's Revision 4 (18 Dec 2026).
          if (r === "today/QuietHome.tsx" && m[1] === "One decision needs you. Nothing else is waiting on you.") continue;
          offenders.push(`${r}:${i + 1} :: ${m[1]!.slice(0, 70)}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
