// Every file an entry may quote. Two kinds:
//
// - "snapshot": a byte-exact copy of a Drive file, filed under
//   record/sources/ with a `.verbatim` suffix and pinned by SHA-256. The suffix
//   keeps the repo's house gate (qa/check.js, which bans the em dash in authored
//   text) from asking us to change someone else's words; the hash keeps anyone
//   from changing them quietly. Re-snapshot by downloading the Drive file again,
//   replacing the copy and the hash in one commit.
// - "repo": a file that lives in this repository and moves with it (CLAUDE.md,
//   ALFRED-ORDERS.md). Not pinned: it changes for good reasons. The verbatim law
//   still opens it on every run, so a quote that an edit removed fails the build
//   the same day. That is the drift catch for repo sources.
//
// Paths are relative to the repository root.

import type { SourceId } from "./types";

export interface SourceSnapshot {
  kind: "snapshot";
  path: string;
  sha256: string;
  /** Google Drive file id it was copied from. */
  driveId: string;
  driveTitle: string;
  fetched: string;
  /**
   * Byte changes made to the copy before filing, each recorded. A redaction is
   * the only change a snapshot may carry, and only of personal data; the Drive
   * file's own hash is kept beside it so the copy can be traced to the original.
   */
  redactions?: { what: string; replacedWith: string; ruledBy: string; driveSha256: string }[];
}

export interface SourceRepo {
  kind: "repo";
  path: string;
}

export type Source = SourceSnapshot | SourceRepo;

export const SOURCES: Record<SourceId, Source> = {
  // ── repo files ──────────────────────────────────────────────────────────
  "claude-md": { kind: "repo", path: "CLAUDE.md" },
  "alfred-orders": { kind: "repo", path: "ALFRED-ORDERS.md" },
  "logging-standard": { kind: "repo", path: "docs/jarvis-unified/LOGGING-STANDARD.md" },
  "visual-catalog-gate": { kind: "repo", path: "docs/jarvis-unified/VISUAL-CATALOG-GATE.md" },
  "rulebook": { kind: "repo", path: "qa/findings/RULEBOOK.md" },
  "dave-queue": { kind: "repo", path: "qa/findings/dave-queue.json" },
  "chat-tools": { kind: "repo", path: "docs/jarvis-unified/CHAT-TOOLS.md" },

  // ── the builder seat's order ────────────────────────────────────────────
  "order-2026-12-08-alfred": {
    kind: "snapshot",
    path: "haigen/record/sources/orders/2026-12-08-alfred-drive-copies.md.verbatim",
    sha256: "a67381884376c98d28332d72912ad0fc7822b6e1b2cef9cc1c863802bc342dc3",
    driveId: "",
    driveTitle: "(Alfred's message to the builder seat session, 2026-12-08, as received)",
    fetched: "2026-12-08",
  },
  "order-2026-12-07": {
    kind: "snapshot",
    path: "haigen/record/sources/orders/2026-12-07-builder-seat-order.md.verbatim",
    sha256: "fe45093e5d4391d04dc943c6a2d939945c48d407b206787d82f8458fc25a6ec7",
    driveId: "",
    driveTitle: "(received in the builder seat session, 2026-12-08; relayed, Dave's exact words requested from Alfred)",
    fetched: "2026-12-08",
  },

  // ── Drive: the JARVIS / HAiGEN home (folder 1AcI6YDPBRQJfHMPsrdudTENfijnj-O3W) ──
  "drive-the-record": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/JARVIS-The-Record.md.verbatim",
    sha256: "fda16e11df704b1c48c28e6d63466da904c0d25af6ca052238d312292d8892ac",
    driveId: "1-Mf-UouonissL248-3JN_vYQgiGCcn0Q",
    driveTitle: "JARVIS-The-Record.md",
    fetched: "2026-12-08",
    redactions: [
      {
        what: "one personal email address (Part 1, the sign-in line)",
        replacedWith: "[email redacted]",
        ruledBy: "Alfred, under Dave's delegation, 2026-12-08: commit the copies with the one personal email redacted first",
        driveSha256: "2776196cd24adc6d01946861c1d40ccddb1f6c1ae9e79d76814cadd91b4a3f0f",
      },
    ],
  },
  "drive-seat-record": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/JARVIS-Seat-Record-2026-10-31-to-11-07.md.verbatim",
    sha256: "2875a3ecde683dd9a585358652f664c2c7666c5f31bd45aff8cce67bba07336e",
    driveId: "1Qnz7ohRRJHRHwR2nibQG_JaXnifarCTz",
    driveTitle: "JARVIS-Seat-Record-2026-10-31-to-11-07.md",
    fetched: "2026-12-08",
  },
  "drive-punch-list": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/JARVIS-Punch-List.csv.verbatim",
    sha256: "058bca0312d7c4492b3d4d3a6b82d0a432d2d7c183ea98d9152a0b0908e3a656",
    driveId: "195YKUJLBvj3i4VYlWclqmCOAJSCuRfGSuIgjHduGBTg",
    driveTitle: "JARVIS Punch List (exported as CSV)",
    fetched: "2026-12-08",
  },
  "drive-start-here": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/JARVIS-START-HERE.md.verbatim",
    sha256: "1ab3840a8719ff6a81318ecdbbc62ea56eb3c4eed2b31b1945d51406e4db9fcd",
    driveId: "1PM8XwOn9f4niPzeGGpc2fiGPxLGqOvcW",
    driveTitle: "START HERE \u2014 Where Everything Lives.md",
    fetched: "2026-12-08",
  },

  // ── Drive: governs every project (filed in the OnPlane home) ─────────────
  "drive-charter": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/WORKFLOW-AND-COMMUNICATION-CHARTER-2026-11-14.md.verbatim",
    sha256: "4c9abd8f8030137ca165a2d0bcd6253e64f70f8a410d39b8d38bdeca5e1e84b6",
    driveId: "1ISPzy0DTUXw1e67yOm8k7BuZAS5qxhRE",
    driveTitle: "WORKFLOW-AND-COMMUNICATION-CHARTER-2026-11-14.md",
    fetched: "2026-12-08",
  },

  // ── Drive: OnPlane precedent for "the same kind of system as OnPlane" ─────
  "drive-carry-over-order": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/Order-2026-11-28-Carry-Over-And-No-Drift.txt.verbatim",
    sha256: "f5ea2a66d8bd2e06c117ab69a61ada97897901697ecb9b84adfd09c7eb27f5b7",
    driveId: "1IElg0nNUES0VaYHhzzs7_2_SLdzShFJq",
    driveTitle: "Order-2026-11-28-Carry-Over-And-No-Drift.txt",
    fetched: "2026-12-08",
  },
  "drive-drift-by-construction": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/OnPlane-drift-by-construction-2026-11-20.md.verbatim",
    sha256: "0ff9aba610c48b3b0b10f3e25901ac60cce5927647136809b1f9b24d268b06ce",
    driveId: "1dULltrOuDi6OxzOHnFxbnKTVdOLrN9xB",
    driveTitle: "drift-by-construction.md",
    fetched: "2026-12-08",
  },
  "drive-helper-brief": {
    kind: "snapshot",
    path: "haigen/record/sources/drive/OnPlane-HELPER-BRIEF.md.verbatim",
    sha256: "eccaa861d3f6ac746bf83b43462330603266c537db41c292093bd84b6eb6e5f2",
    driveId: "1AzZIWbAnzjcIWwWcJrURFsMRh0aU1QmS",
    driveTitle: "HELPER-BRIEF.md (the method, the guardrail, the wording law; commit 2351afc8)",
    fetched: "2026-12-08",
  },
};
