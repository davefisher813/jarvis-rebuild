import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// EVERY NOTICE SWIPES AWAY (Dave, 22 December 2026: "Users should be able to swipe notifications away."). A banner, strip or status line laid
// over a page is a <SwipeAway>. What is part of a page (a field's own error, the state of the one thing the page is about) is not a notice,
// and is named here with what it is.
const PAGE_WORDS: Record<string, string> = {
  "email/AccountsScreen.tsx": "one account's own state, on the page about accounts",
  "email/MessageScreen.tsx": "the state of the message being read",
  "email/WaitingDetail.tsx": "the state of the one waiting item",
  "email/HeldSendScreen.tsx": "the state of the one held send",
  "email/SendOutcomeScreen.tsx": "the outcome is the page",
  "email/SignatureSheet.tsx": "a hint beside the field it is about",
  "email/ComposeScreen.tsx": "the draft's own saved line, beside the draft",
  "email/SendReviewScreen.tsx": "what is being sent, on the page that sends it",
};
const SRC = join(__dirname, "..");
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx") && !/\.test\.tsx$|^bench\//.test(f));

describe("law: every notice swipes away", () => {
  it("a connection banner, a strip or a mail notice is a SwipeAway, or is named as part of its page", () => {
    const bare: string[] = [];
    for (const f of files) {
      for (const m of readFileSync(join(SRC, f), "utf8").matchAll(/<([A-Za-z]+)\b[^<>]*?className=(?:"|\{")(conn-banner|conn-strip|email-note)(?=[" ])/g)) {
        if (m[1] === "SwipeAway" || (m[2] === "email-note" && PAGE_WORDS[f])) continue;
        // Email's door to work, not news: mail waiting for his review.
        if (f === "email/EmailFlow.tsx" && /data-review-count/.test(m.input.slice(m.index, m.index + 90))) continue;
        bare.push(`${f}: <${m[1]} className="${m[2]}">`);
      }
    }
    expect(bare).toEqual([]);
  });
  it("a toast is one too", () => {
    expect(readFileSync(join(SRC, "shared/ToastHost.tsx"), "utf8")).toMatch(/<SwipeAway id="toast"/);
  });
});
