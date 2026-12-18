> **18 December 2026 · Current authority** [Dave’s ruling](HAiGEN-Approval-Ruling.md) supersedes the earlier G3 hold, private note permission and direct shortcut guidance below. Use [the revised selections](HAiGEN-Dave-Selections.md). The earlier report follows for traceability.

# HAiGEN • 18 December 2026 • Alfred’s landing report

Input is the supplied lean P1 snapshot at 9418be9 on claude/wonderful-mendel-kvxp7e. Work branch astra/haigen-core-9418be9 is local. No main merge. No outside account grants.

## Dave’s record

Dave chose B in every group. HAiGEN-AI-picks.json is authoritative for the AI addendum and HAiGEN-Dave-Selections.md spells out each choice. All 35 active selections resolve. Apply on top of Revision 3 and P1’s rulings. Do not ask Dave to redo them. The previous open-product questions about cadence, review, shortcut behavior and retention in AI-CORE-PLAN.md are superseded by this record. HAiGEN-Approval-Ruling.md holds the unresolved authorization to amend the model-write law. Keep the existing law in force.

## What is in this patch

The cumulative patch contains the first conversation slice, its catalog changes and the follow-on below. The alternate incremental patch assumes the first slice was already landed. Apply one only.

- HAiGEN tile and name at onboarding and Today. Jarvis remains the assistant. Existing areas stay available through the app shell.
- Shared Quick Capture routes explicit task inbox and decision requests to Chat. Other typed or transcribed drafts can be sent with Ask Jarvis. Existing direct Capture actions remain. Local commands can work without model reasoning. Voice still requires configured transcription.
- Pending cards appear in Today’s Needs You while open. Review returns to Chat. Each chat tool change still requires a single-use tap on the rendered card. The current card lifetime remains five minutes.
- Chat Tools shows recent structured receipts, six lookup switches and three change switches. Stored restrictions apply per user in this browser to the existing tool dispatcher. There is a confirmation before turning tools off or restoring them. Changes invalidate open cards. The dispatcher tests restrictions before calls and before releasing read results. Card creation and the approval path test again. Revocation does not roll back work that has already started. Browser data deletion resets local switches to prior app defaults. These controls must never be used as a server authorization boundary.
- Recent Receipts reads up to five retained outcomes. A successful Undo writes a linked reversal. No imported action is represented as a verified receipt.

## Remaining work before a complete AI-first release

1. **Authority.** The existing substrate protects its own routes. Implement one server policy and operation ledger for direct commands, capture, connected providers and background jobs. Bind current identity, assistant, account, workspace, grant version, action, record, request hash, expiry and revocation epoch. Reject any denial before retrieval. Reserve the five-write limit atomically. Revalidate before effect. Enforce G1–G5. Do not route around the G3 hold.
2. **Receipts and recovery.** Commit local mutation and receipt together. Reconcile remote unknown outcomes with status checks at 30 seconds and 5 minutes. Implement minimal receipts after clearing chat, one year of history and eligible seven-day reversal with version checks. The existing chat log is deletable, is not transactional, and does not provide these guarantees.
3. **Conversation.** Implement the pinned record, cross-screen editable drafts, preview and 10-minute reference behavior. Convert old direct move, complete and delete routes to individual reviewed effects. Add the approved before/after display, reason and alternative consistently. Existing typed and spoken capture plus separate Chat is only a first integration.
4. **Reporting.** Schedule the 07:00 local digest, 12-hour review grace and 5-minute report retry. Feed one authoritative outcome into the selected Needs You ordering, Briefing and grouped While You Were Away. Pending chat cards are the only new cross-surface projection in this patch.
5. **Memory.** Implement the repeated-preference suggestion threshold, scope, review, Clear Chat choice and derived deletion sweep. Prove deletion and source isolation. Existing memory behavior is preserved pending these changes.
6. **Release.** Verify the 330 archived references against actual flows. Reconcile the remaining P1 visual holds. Test two isolated users, provider errors, two-device races, grant cancellation, signed logs and live phone speech. Run full app and engine CI on the complete branch before requesting a main merge.

The downloadable standalone HTML is a seeded demo. It cannot be deployed as a production build. Use test data only.
