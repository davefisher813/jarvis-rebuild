# HAiGEN remodel: run report, 2026-12-19

Seat: HAiGEN code. Branch `claude/wonderful-mendel-kvxp7e`, landed on main one stage at a time under Dave's standing instruction
("land it yourself"). Each stage: full suite green, merged, live sha read back from jarvis-rebuild.vercel.app/version.json.

## Landed and live

| Stage | What | Live sha |
|---|---|---|
| 3 | Email triage: Needs You band on Email; Waiting and Notifications fold | 2a93b00 |
| Focus ring | The ring traces the field's own shape (talk bar pill, voice bar, sheet rows) | 89ec570 |
| 4 | Notes into the Brain; "show my notes" / "notes about X" at the talk bar | 80f394c |
| 5 | Schedule as a view: event changes at the talk bar go through the approval card, receipt and Undo | 9f8ae3f |
| 6 | Health in The Briefing, in words; a tap opens Health where the numbers stay | 7d6c791 |
| 7 | The map: tab bar, Edit Tabs, More list and Email Sections gone; small menu; Settings is six pages plus System; Home pill | 17c2ede |

Detail per stage, with what was not done: `docs/catalog/REMODEL.md`, stage log.

Final suite before stage 7 landed: 1114 files, 14163 tests, 0 failing.

## Calls made in stage 7 that Dave may want to see (none reverse a ruling)

- Where the leftover Settings rows live now: Notifications in Account, Feedback Style in Appearance, Email Signatures and Booking in
  Connections, Brain in What HAiGEN Learned, About in System, the Areas page (reorder, edit) on Life's Areas head.
- The menu sheet dropped "What should I do now" and Chat (both are the talk bar now).
- Email Sections' list of past moves with Put Back went with the page; moves and their Undo stay on the message sheet.

## Needs list (route through Alfred)

1. **Agent layer, full text.** I hold only the summaries of HAiGEN-Agent-Work.md, HAiGEN-Agent-Benefits.md and Astra's proposal.
   Needed from Alfred: the full texts. Blocks: the agent layer build (build order 1, read-only continuity).
2. **Agent layer, schema.** The resume briefing, per-agent inbox, decision ledger and checkpoints need new SQL functions in
   `jarvis-core/supabase/migrations` and a new method on the agent gateway (`api/agent.ts`). Applying a migration to production
   Supabase is a consequential step. Needed from Alfred: who applies migrations, and a go for the first one. Blocks: build order 1 to 4.
3. **Dead tab bar CSS.** `.tab-bar` rules and the CSS laws that pin them remain, unused. A cleanup pass; blocks nothing.
4. **Phone check of stage 7** on Dave's phone (safe area under the voice bar now that the tab bar is gone). Renders are Linux.
