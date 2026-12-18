> **18 December 2026 · Current authority** [Dave’s ruling](HAiGEN-Approval-Ruling.md) supersedes the earlier G3 hold, private note permission and direct shortcut guidance below. Use [the revised selections](HAiGEN-Dave-Selections.md). The earlier report follows for traceability.

# HAiGEN • Core-first delivery from 9418be9

## What already runs

Paths below are relative to jarvis-app/src. Today’s Stack lives in today/TodayPage.tsx. shell/AppShell.tsx opens chat/ChatFlow.tsx. Speech and text converge on a draft. ChatFlow already handles deterministic commands, corrections and capture. ai/useAIContext.ts, ai/memoryAssemble.ts and brain/nightly.ts supply existing context and review. Preserve those decisions.

chat/tools/registry.ts has six reads and three proposals behind chat_tools_v1. turn.ts and dispatcher.ts limit calls and validate data. proposals.ts holds per-user cards in memory for five minutes. approval.ts is the route to execute.ts. writeDeps.ts reaches the services. ChatService stores deletable per-user history. get_activity currently replays action bubbles. The store is not a durable authorization service. Legacy direct commands and ordinary capture have separate execution paths. Existing substrate authz and email approval work are starting points, not evidence of global assistant grants.

## Delivery order and exit tests

1. **One complete request.** Start inside the existing chat with an explicit inbox task. “Add a task to my inbox to call Henry” becomes one proposed title, no guessed due date or contact. Reuse the validated card, tap, single save, real receipt and Undo. Let Dave ask what was handled without a model call. Link a reversal to its receipt. Test refusal, duplicate tap, false completion claims, reversal and readback. Preserve chat_tools_v1 and keep the voice draft editable. This proves one action before expanding delegation.
2. **Common authority and durable outcomes.** Inventory every execution path including direct commands, Quick Capture and background jobs. Bind server-side identity, current grant version, idempotency key, single-use approval and record version. Persist operation state and result transactionally where possible. Reconcile provider timeouts. Prove crash recovery after commit, two-device approval races, account switches and queued revocation. No unattended writes before this passes.
3. **Context and continuity.** Connect the persistent talk bar to one turn owner across screens. Add the active record, selected assistant and minimum scoped context. Route exact commands locally, ambiguous requests through the existing model proxy. Test speech interruption, anaphora after navigation, missing permission, a client switch and provider outages. A single clarification preserves all known fields.
4. **Connected assistants.** Add per-action policies, check-in settings and revoke controls. Begin read-only, then individually approved writes. Enable only Dave-authorized eligible autonomous actions after law reconciliation. Verify Never prevents data retrieval, grant downgrade cancels outstanding authority, and missed check-ins pause when configured.
5. **Memory and the Stack.** Connect approved source-backed preferences and corrections to the current assembly. Project one operation record into chat, Needs You and While You Were Away. Prove no duplicate placement, accessible undo, source deletion, accurate “since last visit” and one-hour clock changes. Keep the briefing, TV guide and twelve rulings intact.
6. **Expand by job.** Next run scheduling plus a separate draft reply, then inbox and notes, then coach/client prescription versus signed actuals, then private health and money review. Each must pass authorization, cross-account denial, edit, interruption, retry, offline, reversal and receipt checks before rollout. Keep direct controls usable and domain sign-offs explicit.
7. **Release evidence.** Reconcile every Appendix A and D ID, run the laws and full suites on the complete branch, verify phone speech and provider receipts with controlled accounts, check the frozen TV guide with Dave and compare light/dark renders. No main merge without Dave.

## Dave’s decisions still needed

- The current tool law requires a card tap. Identify the exact actions eligible for You’re free and whether the old direct move, complete and delete shortcuts should also require review. Keep current behavior until ruled. Send, bank handoff, client consent and signatures retain their own gates.
- Confirm the proposed check-in choices and missed-check-in behavior. Determine retention of a separate work record after Clear Chat before building independent storage.
- P1’s unresolved items remain in P1-BUILD-STATE.md, including Compact values, motion, tap targets, residual tones, icons, workout action styling and TV guide review. Flag pick and law together. No visual holds are resolved by this plan.
