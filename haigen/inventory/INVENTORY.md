# JARVIS inventory, with verdicts

Every page, feature, data store, route, job, tool and law of the live JARVIS (production is main 39b3783), read from the code by 13 area readers, each checked by a second reader, then a critic looking for what all of them missed. Verdicts are the readers' proposals: KEEP, REBUILD (on the line) or RETIRE-CANDIDATE. Nothing is retired on the builder's call: the retire list is Dave's to rule.

Not yet done: a signed-in walk of the live app. This list is from the code; `status` says what the code shows (live, behind a flag, partial, unreachable), not what was seen on Dave's phone.

## Counts

- **items**: 427
- **verdict**: {'KEEP': 319, 'REBUILD': 74, 'RETIRE-CANDIDATE': 34}
- **status**: {'live': 343, 'test-or-bench-only': 12, 'flag-off': 26, 'unreachable': 9, 'native-only-deferred': 8, 'partial': 29}
- **kind**: {'feature': 160, 'law': 18, 'tool': 24, 'background-job': 24, 'page': 87, 'data-store': 47, 'server-route': 26, 'sheet': 41}
- **correctionsApplied**: 171
- **correctionsNotApplied**: 28

## Retire candidates (Dave rules these)

- `data-server-db.track3-unused-schema` Track 3 Connectors, Connections, Shared Projects, MCP Rate Limiter (unreachable): Applied scaffolding with no reader. Its org/Clerk multi-tenant model is not the HAiGEN direction (one person's own AIs with a freedom setting). The MCP connector and rate-limit ideas may inform HAiGEN's AI roster, so Dave rules. Only 0001_spine was named in the inventory.
- `messages.safety-net` Nothing-Slips Safety Net (flag-off): It makes tasks out of other people's mail on a timer. That runs against the settled Email ruling: a task or a Waiting is never proposed from someone's words, only from the person's own Add to JARVIS or Track This. It runs only in the legacy lane the unified tab replaced. Dave rules.
- `messages.today-outbox-pump` Today Outbox Pump (flag-off): Superseded by the unified lane's server-held send (api/email/send.ts plus the pg_cron outbox worker). AppShell's own comment says that with email_intake_v1 on, none of the old pumps mounts, because the unified tab promises nothing sends without a tap. It was not in the inventory: the index has the snapshot and auto-reply pumps but not this one. Dave rules the retire list.
- `substrate.dead-flags` Dead Flags (verified_agent_adapters, email_hold_v1) (unreachable): Dead roster entries. A grep over src, api and docs finds them only in flagList.ts and flagList.test.ts. A flag that switches nothing is drift waiting to be mistaken for a switch.
- `data-server-db.admin-billing-metrics` Admin Billing and Launch Metrics (partial): These are multi-user commercial launch metrics with no Stripe product behind them, superseded by HAiGEN as Dave's own front door. Dave rules.
- `data-server-db.core-stale-snapshot` Stale App Snapshot Inside jarvis-core (unreachable): It is dead and duplicated: nothing builds, tests or deploys it, and it misleads anyone reading jarvis-core. Dave rules.
- `data-server-db.email-open-tracking` Email Open Tracking (partial): It is superseded by the unified Email send path (api/_send.ts and _mime.ts carry no pixel), and with email_intake_v1 on in production the registering path never mounts. Dave rules.
- `data-server-db.subscription-tier` Subscription Tier (unreachable): This is App Store launch plumbing with no caller. HAiGEN is Dave's own front door with no paid tiers. Dave rules.
- `data-server-db.track3-spine` Track 3 Org Spine, Connectors and Shared Projects (unreachable): Dave's real tasks, goals, projects and people live in the live project's `item` table. This schema holds no live rows, Clerk was never wired, and HAiGEN's single-backend direction supersedes it. Dave rules.
- `messages.ai-triage` AI Triage and Automatic Actions (flag-off): Dave ruled on 2026-10-12 that the mail home is five fixed sections and 'not AI buckets' (src/email/sections.ts:1-4), which supersedes these buckets. The automatic task creation and archive are autonomous actions the unified tab removed. The confidence, evidence and hard-line gating ideas should inform HAiGEN's freedom laws rather than come over as they are.
- `messages.demo-mail` Demo Mail (test-or-bench-only): A demo fixture of the legacy layout. DemoMailDrift exists to catch it drifting from the real screen, and it has no role once the legacy tab goes.
- `messages.email-sections-legacy` Email Sections (User Filters, Legacy) (partial): Dave's 2026-10-12 ruling fixed the Email home at five sections, not user or AI buckets (src/email/sections.ts:1-4). With the flag on, the Settings page still writes sections that no live screen reads.
- `messages.later-sheet` Later Sheet (flag-off): Only exists inside the legacy tab. EmailFlow's capture cards cover turning mail into tasks.
- `messages.legacy-compose-outbox` Compose and Outbox (Legacy, 12 Second Hold) (flag-off): Replaced by src/email ComposeScreen, SendReview and HeldSend, which use the server-side 30 second hold from Dave's locked decision 4 (src/email/sendHold.ts:1-4: 'No 5-second or 10-second window survives anywhere'). A 12 second browser hold contradicts it (EMAIL-V1-P0-MAP.md:314). The automatic commitment tasks break the unified tab's rule that nothing happens without a tap (RELEASE-EVIDENCE.md:559).
- `messages.legacy-inbox-list` Email Tab (Legacy Inbox List) (flag-off): Replaced by the unified Email tab (src/email/EmailFlow) behind email_intake_v1, which production appears to run. It holds a Google token in the browser, which the new Email architecture forbids (EMAIL-V1-P0-MAP.md:225). Dave rules the retire list. The Dave-approved sub-features that EmailFlow never ported are listed separately below as REBUILD.
- `messages.legacy-thread-detail` Thread Detail (Legacy) (flag-off): Replaced by src/email/MessageScreen in the flag-on tab, which already reuses MailHtmlView and rowAnatomy from here. The parts worth carrying (the thread brief, the finish card's code-read times) are listed separately.
- `messages.mail-search` Mail Search (Legacy) (flag-off): That audit note is out of date. runSearch now guards stale responses with searchSeq: the sequence is taken at line 1954 and checked at lines 1960, 1966 and 1968. The RETIRE-CANDIDATE verdict can rest on the replacement by src/email/SearchScreen alone.
- `messages.open-tracking` Open Tracking (partial): The unified send path has no tracking code, and the switch is hidden under the flag. The route and table remain, holding no recipient or content.
- `messages.snapshot-pump` Mail Snapshot Pump and Digest (flag-off): The unified tab promises that nothing reads Gmail or asks the model without a tap, and so does not mount it (RELEASE-EVIDENCE.md:559, REPO-MAP.md:184). Onboarding still uses snapshotRefresh. A scheduled read like this would come back to HAiGEN as a freedom-gated job, not as it stands.
- `messages.today-mail-band-engine` Today Mail Band Engine (Legacy Notices) (partial): Superseded by the flag-on EmailToday band. Under 'no second inbox' and 'no other send window survives', the legacy band is explicitly marked for retirement (EMAIL-V1-P0-MAP.md:314). executeMailAction's 'report what actually happened, never claim more' pattern is worth keeping as a gate idea.
- `health.dormant-screens` Ate Before, The Age Rule, Season Feed (unreachable): No path from the app; their own comments explain why they stay dormant (no event type, invented age, receipt before write).
- `health.locker-handoff` The Locker and The Handoff (partial): Student template only, no path on Dave's Personal page. Dave rules.
- `health.student-sharing` The Share Line and What They See (partial): Student-athlete track, filtered out on the Personal template the app is actually used on; outside HAiGEN's direction. Working code: Dave rules.
- `health.student-week` The Night Before, Eating Windows, The Bag, The Third Practice, Week Shape, Two Days Off (partial): Student template only, so no path on Dave's Personal page; superseded by HAiGEN's one-calendar direction. Tested and working: Dave rules.
- `money.september-import` Import September Data (live): A one-off migration helper: once imported the card is gone, and HAiGEN carries data from the backend. It ships Dave's account suffixes and balances in client code. The rule it enforces (six distinct fees, never deduped) carries into the ledger, not this code. Dave rules; check production holds the six fees before removing.
- `notes.great-unfiling` The Great Unfiling (live): Nothing in the repo shows that it ran for Dave. It only runs once profile.notesUnfiled is unset, so whether it ran is a production data fact, not a code fact. The rest stands: the loop clears EVERY non-empty category (NotesService.ts:181-191), but the doc comment says hand-refiled notes 'are the ones it must not touch' (172-174). It is also pinned by laws.test.ts:4084-4101 (asserting it runs and clears), so retiring it means editing that law. That makes the retire Dave's call, reported and not done.
- `people.adversarial-review` Old Import Flag Review (live): The rule is tested, but the card is not, and it drifts from the catalog in three ways: a typed middle dot in its title, 'No, move out' not in Title Case, and a btn-sm Yes capsule inside an offer-row. capsulesInRows cannot catch the capsule because no test renders the card, so the card is also missing from CAPSULE_ROSTER. RETIRE-CANDIDATE still stands once production holds no legacy rows. Dave rules.
- `testpanel.test-bench` Test Bench (test-or-bench-only): No tests, no production path, and duplicated by the jsdom suite and the laws; a candidate only, Dave rules.
- `shared.undo-stack` Undo Stack (unreachable): Dead: every Undo goes through the toast instead. Its own header leaves the fork to Dave because editingPrimitives law requires it to exist.
- `shell.mail-pump-switch` Old Mail Pumps (Today Outbox, Mail Outbox, Auto Reply, Snapshot) (flag-off): Superseded by the unified Email tab whose promise is that nothing reads or sends without a tap; its own P0 map asks to retire the legacy path. Which path production runs depends on VITE_JARVIS_FLAGS in Vercel, not readable from the repo. Dave rules.
- `tools.visual-audit-4177` Visual Audit, Old Copy (unreachable): Duplicated and stale; running it would bring back the sheet-measurement bug CLAUDE.md says must not be undone.
- `tasks-life.life-area-entity` Life Areas (Old Entity) (unreachable): The unification (2026-08-29) superseded it with categories, and its own header says the file and its seed go together when it is retired. Dave rules. Any existing rows should be exported or read once before it goes.
- `today.leaned-on` Plan Leaned-On Strand Memory (partial): Dead: the only reader, leanedOnFor, has no caller outside its test, and the Why sheet it fed was deleted by law. Only the write remains.
- `today.mail-notices-legacy` From Your Inbox (Legacy Mail Band) (flag-off): Superseded by the unified Email tab and EmailToday. The P0 map says to retire or hard-disable it because it is a second inbox with its own send window. The Today outbox, auto-reply and snapshot pumps that feed it already stand down when the flag is on.

## Rebuild on the line

- `ai.context-assembly` AI Context and Memory Assembly: The idea of one assembled context is right and it works. But the knowledge is rebuilt per call from a dozen services, with JARVIS-specific voice rules. HAiGEN step 1 (one Record the Brain reads, never a summary) is the replacement, and this becomes its reader.
- `brain.brain-pump` Day-Boundary Brain Review: Two of the three stated reasons are false. A law does cover it (laws.test.ts:6829-6845). And days are not lost: each pass reads a trailing 30-day event window (brain/window.ts:29 WINDOW_DAYS = 30, read at BrainPump.tsx:66), so the next open reviews the days nobody opened. Only one reason stands: the day's chosen set is per-device localStorage (nightly.ts:35), so two devices can choose different sets. If REBUILD is kept, it rests on that alone. The component is live, tested (BrainPump.test.tsx) and law-pinned.
- `chat.tools` Chat Tools (Dispatcher and Proposal Cards): Exactly the right design: typed tools, and approval enforced by the machine rather than by instructions. It is the seed of HAiGEN step 2. But it is dark by default, its production flag state cannot be confirmed from the repo, proposals live only in memory, and no outcome is persisted to a log a gate could replay. Finish it on the line.
- `messages.sunday-close` Sunday Close: Approved idea (N14, 2026-08-20) that the unified Email tab does not carry; it only has manual bulk and swipe. It needs a tap, so it fits the unified promise, but it lives only in the dark legacy lane with no catalog entry. Not in the inventory.
- `messages.unsubscribe` Unsubscribe: The idea is right, and the unified Email tab has no counterpart: it only reads the List-Unsubscribe header as a reason a thread was sorted (email/copy.ts:432). So it is not superseded. It lives only in the dark legacy lane, with device-only records and no catalog entry. The inventory did not list it.
- `native.staged-extensions` Home Screen Widget, Leave By Live Activity, Siri Intents: Approved spec, never compiled or tested on a device. The README says the TS wiring session (registerPlugin, jarvis:// router) has not happened. Only the HealthKit, EventKit and Contacts half was in the inventory (native.health-contacts-eventkit).
- `shared.trust-checkpoint` Filed · Will Sync (Trust Checkpoint): Dave's own rule (saved.ts:3-4 quotes him: a filing never says Saved before it reaches the server). It is written once and pinned by savedLaw, but dark behind trust_v1, and savedLaw.test.ts:20 says folding the health and gym queues into it is still Dave's call. HAiGEN's honest-receipt law should own it. Not in the inventory; flag trust_v1 had no item.
- `tools.ios-testflight` iOS TestFlight Build: Untested from here and dependent on App Store Connect credentials held in the Codemagic UI. It predates the line, and nothing proves it has produced a build since enrollment. Not in the inventory.
- `data-server-db.agent-gateway` Agent Gateway and Context Shares: The gateway.sh and review.sh reds are stale proof scripts: RELEASE-EVIDENCE says they are red 'for the 0052 ADMIN_AI_DISABLED reason, nothing new', and PACKAGE says main no longer matches those scripts. They are not evidence of a gateway defect. REBUILD can still stand on the other grounds: it predates laws-as-code, and verified_agent_adapters has no reader.
- `data-server-db.booking` Booking Links (Your Times, Public Booking Page): The idea is right for HAiGEN's one calendar, but bookings live on a second Supabase project (Track 3), reached only when TRACK3_* env vars are set (otherwise 503). The bridge stands in for Clerk, which was never wired, so Dave's calendar is split across two databases.
- `data-server-db.item-memory` Item History and Link Projection: The rule is real (CLAUDE.md 'item_link is a projection (Phase 0, 2026-10-10)') but it is not attributed to Dave anywhere; the words are the Phase 0 design's. Do not cite them as Dave's.
- `data-server-db.push-proxy` Web Push Proxy: It works as a thin proxy, but its behavior lives in a Railway backend that is not in this repo, and its inbox leg is flag-off. Where HAiGEN's notifications and its House AI connect needs deciding on the line.
- `data-server-db.sql-proofs` SQL Proof Scripts and Rollbacks: The proofs predate the line and do not run in CI. By the package's own record the whole-chain rehearsal fails (gateway 29, review 2, waiting 1, memory 2) because main has moved past them. HAiGEN's gate needs database proofs that run on every push.
- `data-server-db.substrate-commands` Approvals, Receipts, Proposals and Decision History (Unified Substrate): This is the right idea for HAiGEN's one record of decisions and its approval model, and it works behind substrate_v1. But the freedom model there is enforced in SQL functions shaped for email, not as typed laws. The SQL proofs for review and waiting fail in the rehearsal, and approvals_sweep has no caller. It should be rebuilt on the line, with Dave's existing decision rows carried over.
- `data-server-db.vyzn-inbox` VYZN Records Inbox: The migration is applied in production, but the flag was off at merge and the app has no inbox surface. The idea (another AI proposes and Dave taps) is HAiGEN's, so it should be finished on the new line rather than turned on as is.
- `email.area-chips-file-under` Area Chips, File Under and Remember Rule: Right idea, but it predates the sections model and overlaps it. Tags and rules live only in this phone's localStorage, so they cannot carry over to HAiGEN's backend. Only categories.test.ts tests it directly. It is a slice-05 surface with no Dave ruling in CLAUDE.md.
- `email.reply-ai` Answered X of Y and Drafted Reply Words: Dave's ruling 7 idea stays. But it sends the text of Dave's mail to a model, gated only by the app-wide AI level (coverageGate), not by any per-AI freedom setting. It reaches the model through a prop, which passes substrateBoundary law 5 ('the Email module runs with AI off') on imports alone. Only EmailFlow.thread tests it. On HAiGEN it belongs behind the machine-held freedom gate.
- `email.store.device` Email Device-Only Storage: Offline reading and local draft safety are right. But section moves, File Under tags and sender rules are Dave's choices held only in one phone's localStorage, so they do not carry to HAiGEN or to another device. They should move into the backend on the new line.
- `gym.settings-store` Gym Settings and Library Facts (Device Only): Works, but Dave's library classification, created lifts and renames live only on one phone: not in Supabase, not in backup/entityRegistry, so they do not carry over from the backend as HAiGEN requires. Move them to a stored record on the new line.
- `gym.training-context` Training Context for the Assistant: The right idea, but it hands the model prose built from derivations; on the new line the Brain should read training through a typed read tool under the freedom model, not a pasted summary.
- `messages.auto-reply-pump` Heads-Down Auto-Reply: This is exactly a HAiGEN 'You're free' action. It must come back only behind the machine-enforced freedom law and the replayed action log. As it stands, its guards are code inside the feature rather than a law the gate replays. (src/email/autoReply.ts is unrelated: it detects machine replies.)
- `messages.clean-out` Clean Out (Purge, Unsubscribe, Weekly Close): Dave asked for it ('cleaning it out and mass deletion', MessagesFlow.tsx:3322). EmailFlow has select-mode bulk (src/email/bulk.ts) but no purge or unsubscribe. The current code runs thread-level with a browser token, which the spec forbids (EMAIL-V1-P0-MAP.md:201,225). Its 'touch only what this action changed' Undo rule is worth carrying.
- `messages.draft-edit-voice` Draft Edit Learning and Voice Examples: A privacy-safe way to learn Dave's voice. It feeds Brain writing proposals, which is live.
- `messages.email-schedule-ics` Email to Calendar (Add Appointment Once, ICS): The ICS parser is live but has known gaps: it invents a 60 minute duration, takes only the first VEVENT, and drops RRULE (EMAIL-V1-P0-MAP.md:254). The idempotent add-once door is a good pattern to carry.
- `messages.email-windows` Email Windows: Dave approved and corrected it twice ('My email is closed off', batching.ts:12; 'it shouldn't close every single time I switch screens', batching.ts:192). EmailFlow has nothing like it.
- `messages.html-reader` As-Sent Mail Reader (HTML Sanitizer, Body Text): It works and is live, but it has a known tracker leak. With remote images off, noRemote only rewrites url(...), so image-set("https://...") and @font-face still fetch, and the frame has no CSP (EMAIL-V1-P0-MAP.md:206). That is unfixed at mailHtml.ts:109, and no test covers it.
- `messages.ledger` Still Open (The Ledger): This is the HAiGEN 'one record of decisions' idea applied to commitments, but it depends on the legacy browser mail reads and is unreachable in the flag-on build.
- `messages.mail-mirror` Mail Learnings Mirror (Profile Sync): The DATA is Dave's own rulings and must carry straight over (profile entity, migration 0005). The writer goes with the legacy tab; HAiGEN's Record should read profile.mail.
- `messages.more-sheet-actions` Mail Action Model (More Sheet, Hand Off, At a Desk, Block Time, Reach By): It implements the catalog §W action model Dave asked for ('the email buttons are not working properly they will all say the exact same action'). Only the rung constants are read live; the sheet itself is unreachable in the flag-on build.
- `messages.promise-sweep` Promise Sweep and What Did I Tell Them: It is the HAiGEN record of commitments, and it is live in Chat and Onboarding. But it reads Gmail with the browser token, which the new architecture forbids, so it needs to move onto the server mail cache.
- `messages.read-aloud` Read It to Me: The speech helper is live and belongs in shared/speech. The inbox read-out is unreachable when the flag is on.
- `messages.standing-rules` Standing Rules (Sender Rules, VIPs, Mute, Let Go, Heads-Down Auto-Reply Switch): The rules are Dave's own settled rulings about people and senders, which is HAiGEN Record material. They are mirrored to the synced profile (profile.mail), so the data carries over even though the screen is unreachable when the flag is on.
- `messages.sweep-deck` The Sweep (One at a Time): Dave approved the Anti-Inbox catalog ('every pick approved', DeckFlow.tsx:1), and the tap-to-act posture matches HAiGEN's Ask me. EmailFlow has no equivalent, and the current build reads Gmail from the browser, so the idea needs rebuilding on the line rather than being thrown away.
- `messages.thread-links` Thread to Project Links: This is Dave's data, mirrored to profile.mail.links, and live pages read it, so it must carry over. Under the flag-on build it has no writer, so it is frozen until rebuilt.
- `messages.waiting-on` Waiting On (Legacy, Derived): The flag-on tab has its own server-backed Waiting tracker (src/email/waiting.ts). Brain Category and the Report still read this legacy cache, so two Waiting truths exist side by side.
- `health.flow-router` Health More Screens Router: A second navigation stack inside the area page; most of what it routes is student-only or dormant. The kept screens belong on the new line's one page system.
- `health.settings-store` Health Settings: Device-local only, so it does not live on the backend that carries over; a second phone or HAiGEN starts blank.
- `insights.assign-muscles` Assign Muscles: Reachable and small. Writes gym settings, which are device-local (see gym area).
- `money.accounts` Accounts and Total Balance: Works and is tested, but it is a second account model beside the Tracker's own money_account records (0041). Two account lists with two balances for the same bank accounts need one model on the new line.
- `money.bills` Bills: Works and is well tested, but it draws from two stores merged at render (ledger money_bill and legacy task.data.bill, with a separate edit path for each). The new line should hold one bill record.
- `notes.jarvis-found` JARVIS Found: The right idea (propose, then a tap makes it real) and close to HAiGEN's 'Ask me' setting. But it is an unprompted background AI call made straight through ai.complete, with no log, typed tool or freedom gate, and it writes the candidates onto the note by itself. It has no catalog section of its own (only one line in §AR).
- `notes.template-pages` Template Pages: Large and working, but it predates the system. The catalog has no section for template pages (only the §N doc templates). CLAUDE.md lists 'The fifteen template points from the stage 1 report' as still open on Dave's word. It also reaches across stores (Money, Ledger, Gym) and has trust_v1-gated paths.
- `hub.agents` AI Hub Agents: The switch is a mirror of AI Control by design, not a second store. It writes the same profile level through setAIControl. It is a second door to one setting.
- `hub.context-share` Share Context: Scoped, previewed sharing is the right idea for HAiGEN, but today it is a manual file round trip because no assistant can connect.
- `hub.review-decisions` AI Hub Review: A second writer of decision records beside the Decisions module, with its own version model; one record of decisions is a HAiGEN aim.
- `people.notes-repair` Contact Details in Notes Repair: Works and answers Dave's 2026-09-16 ask, but the catalog roster records it as DEBT: capsules inside rows ('Clear Them @ row', 'It's a number @ offer-row', 'Not One @ offer-row') that the locked row ruling forbids.
- `substrate.agent-gateway` Agent Gateway: The route answers in production, but nothing in the app or API calls agent_connection_verify, so no assistant can hold a token except through the VYZN connect function. The typed-tool design is the right spine for HAiGEN's laws.
- `substrate.authz-engine` Agent Mode Ceiling: This is the ancestor of HAiGEN's freedom setting, enforced in code and again in SQL, but its three modes are not Never / Ask Me / You're Free, and only manual assistants exist, so it has never ruled a live agent.
- `substrate.record-envelope` VYZN Record Feed: The right shape for outside AIs feeding the one task list, but it is dark behind vyzn_sync_v1 with nothing showing it on.
- `booking.import-pump` Bookings Into the Schedule: Tested (importBookings, bookedEvents, committed, pushCommitted). It silently no-ops without a session or Track 3 because errors are swallowed and the latch is reset, so on the live build it may be doing nothing, unverifiable here. It is tied to the booking rebuild.
- `booking.public-pages` Public Booking and Cancel Pages: Built and tested, but it depends on the Track 3 project and env vars (503 until set) and on Clerk-less service-role bridging. It is outside the HAiGEN freedom model: an outside party writes Dave's calendar.
- `booking.server-routes` Booking Server Routes: Each route fails closed with 503 without TRACK3_SUPABASE_URL and SERVICE_ROLE_KEY. The Track 3 RLS expects Clerk, which is not wired, and the routes depend on a service-role bridge. Production env state is unknown.
- `booking.settings` Booking (Your Times): Built and tested, but it runs against a second Supabase project (Track 3) that needs TRACK3_* env vars in Vercel. docs/TRACK3.md says that until they are set the server answers 503. The slot settings live only in device localStorage, so they do not carry over from the backend. Whether production has the env vars cannot be verified from the repo.
- `bench.hand-run` Email, Conditions and Health Benches: The right idea (CLAUDE.md: previews render the real component), but hand-run with no check, so they can drift; on the line they become the picture step of a page landing.
- `native.health-contacts-eventkit` Apple Health, Contacts and Calendar Import: Tested but unreachable until an iOS build exists to feed it; it predates the line and has no screen.
- `onboarding.intake` Onboarding: Works and is tested, but it speaks as JARVIS ('Hi, I'm JARVIS') and offers JARVIS's AI levels (Everything or Draft Only), not the HAiGEN freedom setting per AI; a first-run for Dave's front door needs to be redrawn on the line once Dave rules the home.
- `catalog.gate-doc` Visual Catalog Gate: Confirmed: catalogFacts.test.ts and a tap sweep do not exist. Part of what catalogFacts promised does exist under other names, though. shared/catalogStatic.test.ts is 'Part A of the hard-gate audit' (toast casing, one clock shape, no splitting a dotted string, no sentence boundary in drawn copy) and styles/catalogStyles.test.ts holds the stylesheet half. Both run only in the full `vitest run`, not in CI's 'The laws' step, and catalogStatic's AREA list leaves out email/, which is where the Email-band miss happened.
- `catalog.styling-catalog` Styling Catalog: The rulings are Dave's and must carry over, but the file is a revision log, not a catalog: its title says V4.26 (2026-09-16) while it holds rulings to 2026-10-06, two sections are both labelled §AT, and later sections supersede earlier ones in place. HAiGEN step 3 needs it reconciled into one current catalog.
- `qa.gate` QA Gate, Checklists and Previews: The right idea (evidence that matches the commit, manual is read not assumed) but it is not in CI, the checklists stop at 2026-10-03, and the 'manual' half is the builder's own report; HAiGEN step 4 replaces it with a replayed action log.
- `shared.time-sense` Time Sense Collector: Dave's behavioural history lives only in this phone's localStorage, so it does not carry over from the backend as HAiGEN requires; its header still says 'no reads yet' while six modules read it.
- `shared.web-push` Web Push Alerts: Code and proxy are tested, but arrival on a phone was never proven (qa/GAPS.md: checklist rows 11 to 14 open) and the subscriptions live on the Railway backend outside jarvis-core migrations.
- `shell.app-shell` App Shell (Tab Host, Cross-Tab Jumps, Entity Routing): The navigation contract is right and tested, but it is one 864-line component threading 20-plus props per flow, with no catalog entry for the page list; HAiGEN's page roster and home ruling change this file regardless, and the entity-kind map should come over as a spec, not as code.
- `styles.stylesheets` Design System Stylesheets (Tokens, Components, Ruled, Editor, Email, Hub): Dave-ruled look and law-held, but spread over nine global sheets with a scoping overlay (ruled.css says it should move into the design system and go away) and an overlay on top of that (uniformity.css); HAiGEN's 'looks defined once' needs one token source. The frozen TV guide block must come over byte-identical.
- `tools.aug-audit-crawlers` Screen Crawler and Design Metrics (August Audit Tools): The seeded-crawl idea is what HAiGEN's 'every page, no exceptions' coverage check needs, but these were written for the 2026-08-21 reports, are not in CI and partly overlap visual-audit.
- `tasks-life.auto-sweep` Auto-Sweep: It works and is tested (groupA.test), but it is an unasked machine write on Dave's due dates, gated by device-local keys. It should be re-homed under the freedom model and the logged gate.
- `tasks-life.set-aside-sweep` Set Aside Quiet Tasks: It runs only when TasksFlow mounts, and TasksFlow is mounted only by the Life > Tasks segment (LifeFlow.tsx:66-67). It is not 'whichever screen mounts first'. It clears the due date and keeps the old one in asideFrom (TasksService.ts:560-567), skipping bills and recurring tasks (lifecycle.ts:21-29). The unversioned key jarvis.setaside.last is explicitly allowed by a law (laws/laws.test.ts:1610-1613 LEGACY set). The REBUILD reason still holds: an unasked machine write with only a toast for a receipt.
- `tasks-life.start-ritual` Start Ritual and If-Then Plans: Reachable from Today and tested (RitualSheet.test, startRitual.test, lastFour.test, ifThen.test).
- `dayloop.day-draft` Day Draft (Accept the Day, Re-flow): The idea is right and it already works as propose-then-approve (HAiGEN's Ask Me). But the standing draft lives only in this device's localStorage. It does not carry over in the backend, does not follow Dave to another device, and predates the laws-as-code spine.
- `today.device-notifications` Notification Arming from Today (Event Reminders, Check-Ins, Badge): The scheduling hangs off the home page's effects. AppShell already had to arm task reminders a second time because Today may not mount. The platform calls do nothing outside Capacitor native.
- `today.home-page` Today: Most of what it draws follows Dave's rulings, but the page is a monolith: services, sheets, notice producers and background passes are all wired inline in one 4854-line file. HAiGEN's home is the one page to be rebuilt on the line once Dave picks Quiet Brief or Living Conversation. The frozen and ruled parts underneath are listed separately as KEEP.
- `today.local-ui-memory` Today's Device-Only Memory: None of these are in Supabase, so they will not carry over to HAiGEN or follow Dave to a new device. A few, like the day draft and Quiet Today, are real decisions.
- `today.notice-producers` Today Notices (Report, Revisit, Moved, Slide, Where You Were, Project, Momentum, Birthday, Goal Nudge, Live Workout, Re-flow, Overflow, Bills, Fresh Start): Each producer follows a ruling, but all of them are written inline in the 4854-line flow. Each has its own localStorage dismissal key and tuning gate, and nothing registers them in one place. HAiGEN needs these as one typed producer registry under the freedom model.
- `today.open-passes` Passes Run When Today Opens (Auto-Sweep, Plan Settling, Draft Pre-Gen): These writes and AI spends run only because the home page happened to mount, not from a scheduled job the gate can replay. The draft pre-gen is not gated on email_intake_v1 (see suspect).
- `today.suggestions` JARVIS Noticed (Suggestions and Patterns): The right idea, but it lives in today/ while mounted only on Brain, burns one AI call a day, and its mood-pattern input has had no writer since CheckIn was deleted. It belongs on the HAiGEN record and memory line.

## Where the record and the code disagree (critic)

- CLAUDE.md says the iOS keyboard option 3 is deferred, yet the code is wired and the native dependency is installed Evidence: CLAUDE.md:243-251 says `@capacitor/keyboard` 'is deferred, not rejected' and needs a native build. jarvis-app/package.json:26 already lists @capacitor/keyboard ^8.0.6, and jarvis-app/src/main.tsx:13, 44 calls hideKeyboardAccessoryBar() from src/native/keyboard.ts. The record and the code disagree; one must be corrected before the Record is built from CLAUDE.md.
- The same Remember star is inventoried three times (notes, shared, brain) Evidence: notes.remember-star and shared.remember-star both point at jarvis-app/src/shared/EntityStar.tsx; brain.remember-star points at jarvis-app/src/brain/strands/stars.ts. Check that all three carry the same verdict, or merge them.
- Booking settings page inventoried twice Evidence: booking.settings (schedule area) and settings.booking (settings area) both point at jarvis-app/src/settings/BookingPage.tsx.
- Server routes inventoried twice, by their area and by data-server-db Evidence: api/agent.ts (substrate.agent-gateway and data-server-db.agent-gateway); api/connections/status.ts (connections.status-route and data-server-db.connection-status); api/cron/token-keepalive.ts (connections.token-keepalive and data-server-db.token-keepalive); api/google.ts (connections.google-token-route and data-server-db.google-signin); api/push.ts (push.web-push-proxy and data-server-db.push-proxy); api/client-error.ts (monitoring.client-error-receiver and data-server-db.client-error); api/account/delete.ts (account.delete and data-server-db.account-delete); api/book.ts (booking.server-routes and data-server-db.booking). Verdicts must agree pair by pair.
- Background clocks inventoried twice Evidence: connections.incident-alert-clock (api/_incidentWorker.ts) and data-server-db.incident-clock (supabase/ops/incident_worker_cron.sql) are one clock. So are substrate.outbox-worker (src/substrate/outbox/worker.ts) and data-server-db.outbox-clock (ops/outbox_worker_cron.sql), and review.month-seal, review.seal-ai-context (both src/review/seal.ts) and shell.month-seal (AppShell).
- Email bench inventoried twice Evidence: messages.email-bench and bench.hand-run both point at jarvis-app/src/bench/emailBench.tsx.
- Area page and health loggers share one file Evidence: brain.area-page and health.area-loggers both point at jarvis-app/src/brain/CategoryDetail.tsx.
- Entity registry inventoried three times Evidence: brain.data.carryover, data-server-db.personal-entities and data-server-db.brain-entities all point at jarvis-app/src/backup/entityRegistry.ts.
- Substrate readiness inventoried twice Evidence: settings.advanced-substrate-readiness (src/settings/AdvancedPage.tsx) and data-server-db.substrate-readiness (src/substrate/useReadiness.ts) are the same readout.
- AI spend budget split between client and server Evidence: ai.spend-budget (src/ai/aiBudget.ts) and data-server-db.ai-spend-budget (api/_aiBudget.ts) share tables ai_budget and ai_budget_reservation (0043). One verdict should hold for both.
- Feedback Style and Birthdays each appear in two areas Evidence: encourage.feedback-style (src/encourage/FeedbackProvider.tsx) and settings.feedback-style (src/settings/FeedbackStylePage.tsx); today.birthdays (src/today/TodayPage.tsx) and people.birthdays (src/people/birthdays.ts).
- Repo junk directory Evidence: /home/user/jarvis-rebuild/_to_delete holds only stale git lock files (HEAD.lock.stale, index.lock.*, ORIG_HEAD.lock.*). It is not app code but sits at the repo root; it should go before HAiGEN's coverage law walks the tree.
- Booking and admin server routes are not named one by one Evidence: api/booking-busy.ts, api/booking-link.ts and api/bookings.ts are covered only if booking.server-routes (entry api/book.ts) groups them. api/admin/connections.ts, errors.ts, feedback.ts, metrics.ts and usage.ts are covered only if admin.api-routes (entry api/_admin.ts) groups them. Confirm both items list these files in their evidence.

## Every item by area


### brain-ai-chat

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `ai.capture-classify` | feature | live | KEEP |
| `ai.context-assembly` | feature | live | REBUILD |
| `ai.control-levels` | law | live | KEEP |
| `ai.golden-set` | tool | test-or-bench-only | KEEP |
| `ai.pregen` | background-job | live | KEEP |
| `ai.proxy-client` | feature | live | KEEP |
| `ai.spend-budget` | feature | live | KEEP |
| `ai.suggestions` | feature | live | KEEP |
| `brain.area-page` | page | live | KEEP |
| `brain.brain-pump` | background-job | live | REBUILD |
| `brain.contact-triage` | page | live | KEEP |
| `brain.data.carryover` | data-store | live | KEEP |
| `brain.docs` | page | live | KEEP |
| `brain.health-area` | feature | live | KEEP |
| `brain.hub` | page | live | KEEP |
| `brain.learning-engine` | feature | live | KEEP |
| `brain.memory-filing` | feature | live | KEEP |
| `brain.readiness-watching` | feature | live | KEEP |
| `brain.top-bands` | feature | live | KEEP |
| `brain.values-hard-lines` | law | live | KEEP |
| `brain.what-jarvis-knows` | page | live | KEEP |
| `chat.page` | page | live | KEEP |
| `chat.tools` | feature | flag-off | REBUILD |

### critic

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `data-server-db.track3-unused-schema` | data-store | unreachable | RETIRE-CANDIDATE |
| `email.provider-routes` | server-route | live | KEEP |
| `messages.safety-net` | feature | flag-off | RETIRE-CANDIDATE |
| `messages.sunday-close` | feature | flag-off | REBUILD |
| `messages.today-outbox-pump` | background-job | flag-off | RETIRE-CANDIDATE |
| `messages.unsubscribe` | feature | flag-off | REBUILD |
| `native.ios-app-shell` | tool | native-only-deferred | KEEP |
| `native.keyboard-accessory` | feature | native-only-deferred | KEEP |
| `native.staged-extensions` | feature | native-only-deferred | REBUILD |
| `shared.recent-picks` | feature | live | KEEP |
| `shared.trust-checkpoint` | feature | flag-off | REBUILD |
| `substrate.dead-flags` | tool | unreachable | RETIRE-CANDIDATE |
| `tools.ci-pipeline` | tool | live | KEEP |
| `tools.ios-testflight` | tool | native-only-deferred | REBUILD |

### data-server-db

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `data-server-db.account-delete` | server-route | live | KEEP |
| `data-server-db.admin-billing-metrics` | server-route | partial | RETIRE-CANDIDATE |
| `data-server-db.admin-ops` | server-route | live | KEEP |
| `data-server-db.agent-gateway` | server-route | partial | REBUILD |
| `data-server-db.ai-proxy` | server-route | live | KEEP |
| `data-server-db.ai-spend-budget` | feature | flag-off | KEEP |
| `data-server-db.ai-usage-route` | server-route | live | KEEP |
| `data-server-db.booking` | server-route | partial | REBUILD |
| `data-server-db.brain-entities` | data-store | live | KEEP |
| `data-server-db.client-error` | server-route | live | KEEP |
| `data-server-db.client-sync` | feature | live | KEEP |
| `data-server-db.connection-status` | server-route | live | KEEP |
| `data-server-db.core-stale-snapshot` | tool | unreachable | RETIRE-CANDIDATE |
| `data-server-db.demo-seed` | tool | test-or-bench-only | KEEP |
| `data-server-db.email-cache` | server-route | live | KEEP |
| `data-server-db.email-open-tracking` | server-route | partial | RETIRE-CANDIDATE |
| `data-server-db.email-send` | server-route | live | KEEP |
| `data-server-db.event-log` | data-store | live | KEEP |
| `data-server-db.feedback` | server-route | live | KEEP |
| `data-server-db.files` | data-store | live | KEEP |
| `data-server-db.google-signin` | server-route | live | KEEP |
| `data-server-db.health-gym-entities` | data-store | live | KEEP |
| `data-server-db.item-memory` | data-store | partial | REBUILD |
| `data-server-db.item-store` | data-store | live | KEEP |
| `data-server-db.money-entities` | data-store | live | KEEP |
| `data-server-db.personal-entities` | data-store | live | KEEP |
| `data-server-db.push-proxy` | server-route | partial | REBUILD |
| `data-server-db.scalar-settings` | data-store | live | KEEP |
| `data-server-db.service-container` | feature | live | KEEP |
| `data-server-db.speech-transcribe` | server-route | live | KEEP |
| `data-server-db.sql-proofs` | tool | test-or-bench-only | REBUILD |
| `data-server-db.subscription-tier` | feature | unreachable | RETIRE-CANDIDATE |
| `data-server-db.substrate-commands` | data-store | live | REBUILD |
| `data-server-db.token-keepalive` | background-job | live | KEEP |
| `data-server-db.track3-spine` | data-store | unreachable | RETIRE-CANDIDATE |
| `data-server-db.vyzn-inbox` | feature | flag-off | REBUILD |

### email

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `email.accounts` | page | live | KEEP |
| `email.area-chips-file-under` | feature | live | REBUILD |
| `email.bulk-and-swipe` | feature | live | KEEP |
| `email.cards` | feature | live | KEEP |
| `email.compose` | page | live | KEEP |
| `email.connection-health` | feature | live | KEEP |
| `email.contact-sheet` | sheet | live | KEEP |
| `email.drafts` | page | live | KEEP |
| `email.home` | page | live | KEEP |
| `email.message` | sheet | live | KEEP |
| `email.paused` | page | live | KEEP |
| `email.reply-ai` | feature | live | REBUILD |
| `email.review-list` | page | live | KEEP |
| `email.search` | page | live | KEEP |
| `email.sections` | feature | live | KEEP |
| `email.send-pipeline` | feature | live | KEEP |
| `email.signature` | sheet | live | KEEP |
| `email.store.device` | data-store | live | REBUILD |
| `email.store.drafts-candidates` | data-store | live | KEEP |
| `email.store.mail-cache` | data-store | live | KEEP |
| `email.waiting` | page | live | KEEP |

### gym

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `gym.classify` | sheet | live | KEEP |
| `gym.conditioning` | feature | live | KEEP |
| `gym.delete-exercise` | sheet | live | KEEP |
| `gym.empty-workout` | feature | live | KEEP |
| `gym.exercise-library` | page | live | KEEP |
| `gym.exercise-sheet` | sheet | live | KEEP |
| `gym.finished-workout` | page | live | KEEP |
| `gym.fit-sheet` | sheet | live | KEEP |
| `gym.history` | page | live | KEEP |
| `gym.lift-detail` | page | live | KEEP |
| `gym.live-session` | page | live | KEEP |
| `gym.live-session-store` | data-store | live | KEEP |
| `gym.merge-duplicates` | sheet | live | KEEP |
| `gym.metrics` | feature | live | KEEP |
| `gym.program-upload` | page | live | KEEP |
| `gym.program-workout-store` | data-store | live | KEEP |
| `gym.receipt` | sheet | live | KEEP |
| `gym.session-sheets` | sheet | live | KEEP |
| `gym.settings-store` | data-store | live | REBUILD |
| `gym.today-live-card` | feature | live | KEEP |
| `gym.training-context` | feature | live | REBUILD |
| `gym.training-door` | feature | live | KEEP |
| `gym.training-home` | page | live | KEEP |
| `gym.voice-set` | feature | live | KEEP |

### messages

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `messages.ai-triage` | feature | flag-off | RETIRE-CANDIDATE |
| `messages.auto-reply-pump` | background-job | flag-off | REBUILD |
| `messages.card-draft` | feature | live | KEEP |
| `messages.clean-out` | page | flag-off | REBUILD |
| `messages.demo-mail` | page | test-or-bench-only | RETIRE-CANDIDATE |
| `messages.draft-edit-voice` | feature | partial | REBUILD |
| `messages.email-schedule-ics` | feature | partial | REBUILD |
| `messages.email-sections-legacy` | feature | partial | RETIRE-CANDIDATE |
| `messages.email-windows` | sheet | flag-off | REBUILD |
| `messages.facts-line` | feature | live | KEEP |
| `messages.html-reader` | feature | live | REBUILD |
| `messages.later-sheet` | sheet | flag-off | RETIRE-CANDIDATE |
| `messages.ledger` | page | flag-off | REBUILD |
| `messages.legacy-compose-outbox` | feature | flag-off | RETIRE-CANDIDATE |
| `messages.legacy-inbox-list` | page | flag-off | RETIRE-CANDIDATE |
| `messages.legacy-thread-detail` | page | flag-off | RETIRE-CANDIDATE |
| `messages.mail-cache-identity` | data-store | live | KEEP |
| `messages.mail-mirror` | data-store | flag-off | REBUILD |
| `messages.mail-search` | feature | flag-off | RETIRE-CANDIDATE |
| `messages.more-sheet-actions` | sheet | flag-off | REBUILD |
| `messages.open-external-clipboard` | tool | live | KEEP |
| `messages.open-tracking` | server-route | partial | RETIRE-CANDIDATE |
| `messages.promise-sweep` | feature | live | REBUILD |
| `messages.read-aloud` | feature | partial | REBUILD |
| `messages.reply-coverage` | feature | live | KEEP |
| `messages.row-anatomy-swipe` | feature | live | KEEP |
| `messages.snapshot-pump` | background-job | flag-off | RETIRE-CANDIDATE |
| `messages.standing-rules` | page | flag-off | REBUILD |
| `messages.sweep-deck` | page | flag-off | REBUILD |
| `messages.test-doubles` | tool | test-or-bench-only | KEEP |
| `messages.thread-brief` | feature | live | KEEP |
| `messages.thread-links` | data-store | partial | REBUILD |
| `messages.today-mail-band-engine` | feature | partial | RETIRE-CANDIDATE |
| `messages.untrusted-text` | law | live | KEEP |
| `messages.waiting-on` | feature | partial | REBUILD |

### money-health-insights

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `health.area-loggers` | feature | live | KEEP |
| `health.data-store` | data-store | live | KEEP |
| `health.dormant-screens` | feature | unreachable | RETIRE-CANDIDATE |
| `health.flow-router` | tool | live | REBUILD |
| `health.locker-handoff` | feature | partial | RETIRE-CANDIDATE |
| `health.meal-checkin` | feature | live | KEEP |
| `health.medication` | page | live | KEEP |
| `health.medication-tracks` | feature | live | KEEP |
| `health.offline-queue` | background-job | live | KEEP |
| `health.say-it-to-someone` | sheet | live | KEEP |
| `health.settings-store` | data-store | live | REBUILD |
| `health.student-sharing` | feature | partial | RETIRE-CANDIDATE |
| `health.student-week` | feature | partial | RETIRE-CANDIDATE |
| `insights.all-data` | page | live | KEEP |
| `insights.analytics-engine` | tool | live | KEEP |
| `insights.assign-muscles` | sheet | live | REBUILD |
| `insights.export` | sheet | live | KEEP |
| `insights.health-insights` | page | live | KEEP |
| `money.accounts` | feature | live | REBUILD |
| `money.also-tagged` | feature | live | KEEP |
| `money.bills` | feature | live | REBUILD |
| `money.email-bill` | feature | live | KEEP |
| `money.ledger-core` | data-store | live | KEEP |
| `money.matches` | feature | live | KEEP |
| `money.page` | page | live | KEEP |
| `money.paid-this-month` | feature | live | KEEP |
| `money.payday-yours` | feature | live | KEEP |
| `money.receipts` | feature | live | KEEP |
| `money.saving-toward` | feature | live | KEEP |
| `money.september-import` | background-job | live | RETIRE-CANDIDATE |
| `money.set-aside` | feature | live | KEEP |
| `money.tracker` | page | live | KEEP |

### notes-capture

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `capture.intent` | feature | live | KEEP |
| `capture.quick-capture` | sheet | live | KEEP |
| `capture.spoken-set` | feature | live | KEEP |
| `capture.voice-entry` | feature | live | KEEP |
| `notes.ai-on-selection` | sheet | live | KEEP |
| `notes.checklist-tasks` | sheet | live | KEEP |
| `notes.doc-templates` | sheet | live | KEEP |
| `notes.editor` | page | live | KEEP |
| `notes.export` | sheet | live | KEEP |
| `notes.great-unfiling` | background-job | live | RETIRE-CANDIDATE |
| `notes.jarvis-found` | feature | live | REBUILD |
| `notes.library` | page | live | KEEP |
| `notes.links` | feature | live | KEEP |
| `notes.note-entity` | data-store | live | KEEP |
| `notes.template-pages` | feature | live | REBUILD |
| `notes.trash-purge` | background-job | live | KEEP |
| `paste.capture-log` | data-store | live | KEEP |
| `paste.correction` | feature | live | KEEP |
| `paste.smart-paste` | feature | live | KEEP |
| `speech.transcribe` | feature | live | KEEP |

### people-agents-substrate

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `connections.calendar-auto-import` | background-job | live | KEEP |
| `connections.google-session` | feature | live | KEEP |
| `connections.page` | page | live | KEEP |
| `connections.status-incidents` | feature | live | KEEP |
| `connections.status-route` | server-route | live | KEEP |
| `connections.token-keepalive` | background-job | live | KEEP |
| `hub.activity` | page | live | KEEP |
| `hub.agents` | page | live | REBUILD |
| `hub.context-share` | page | live | REBUILD |
| `hub.context-sweep-route` | server-route | live | KEEP |
| `hub.review-decisions` | page | live | REBUILD |
| `people.adversarial-review` | feature | live | RETIRE-CANDIDATE |
| `people.birthdays` | feature | live | KEEP |
| `people.call-prep` | sheet | live | KEEP |
| `people.contacts-list` | page | live | KEEP |
| `people.import-contacts` | feature | live | KEEP |
| `people.last-contact-checkin` | feature | live | KEEP |
| `people.mentions` | feature | live | KEEP |
| `people.merge-unfile` | feature | live | KEEP |
| `people.message-draft` | sheet | live | KEEP |
| `people.notes-repair` | feature | live | REBUILD |
| `people.person-detail` | page | live | KEEP |
| `people.person-sheet` | sheet | live | KEEP |
| `people.person-store` | data-store | live | KEEP |
| `review.insights` | page | live | KEEP |
| `review.life-layer` | feature | live | KEEP |
| `review.month-report` | page | live | KEEP |
| `review.month-seal` | background-job | live | KEEP |
| `substrate.agent-gateway` | server-route | partial | REBUILD |
| `substrate.agent-tables` | data-store | live | KEEP |
| `substrate.authz-engine` | law | live | REBUILD |
| `substrate.canonical-hash` | tool | live | KEEP |
| `substrate.category-taps` | feature | live | KEEP |
| `substrate.commands-receipts` | feature | live | KEEP |
| `substrate.destinations` | feature | live | KEEP |
| `substrate.extract` | feature | live | KEEP |
| `substrate.flags` | tool | live | KEEP |
| `substrate.links-paths` | law | live | KEEP |
| `substrate.outbox-worker` | background-job | live | KEEP |
| `substrate.record-envelope` | feature | flag-off | REBUILD |
| `substrate.waiting` | data-store | live | KEEP |

### schedule

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `booking.import-pump` | background-job | partial | REBUILD |
| `booking.public-pages` | page | partial | REBUILD |
| `booking.server-routes` | server-route | partial | REBUILD |
| `booking.settings` | page | partial | REBUILD |
| `events.bus-and-local-log` | feature | live | KEEP |
| `events.focus-log` | feature | live | KEEP |
| `events.plan-outcome` | feature | live | KEEP |
| `events.server-sink` | data-store | live | KEEP |
| `routine.store` | data-store | live | KEEP |
| `routine.your-routine` | page | live | KEEP |
| `schedule.blend-learning` | feature | live | KEEP |
| `schedule.countdown-ladder` | background-job | native-only-deferred | KEEP |
| `schedule.day-rows` | feature | live | KEEP |
| `schedule.event-detail-page` | page | live | KEEP |
| `schedule.event-sheet` | sheet | live | KEEP |
| `schedule.event-store` | data-store | live | KEEP |
| `schedule.gap-offer` | sheet | live | KEEP |
| `schedule.overlaps-and-conflicts` | sheet | live | KEEP |
| `schedule.plan-my-day` | sheet | live | KEEP |
| `schedule.protected-block-day` | sheet | live | KEEP |
| `schedule.tab` | page | live | KEEP |
| `schedule.upload-a-schedule` | feature | live | KEEP |

### settings-account-misc

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `account.delete` | server-route | live | KEEP |
| `admin.api-routes` | server-route | live | KEEP |
| `admin.panel` | page | live | KEEP |
| `auth.provider` | feature | live | KEEP |
| `auth.set-new-password` | page | live | KEEP |
| `auth.sign-in` | page | live | KEEP |
| `bench.hand-run` | tool | test-or-bench-only | REBUILD |
| `bench.whole-day` | tool | test-or-bench-only | KEEP |
| `files.chat-routing` | feature | live | KEEP |
| `files.store` | data-store | live | KEEP |
| `life.goal-detail` | page | live | KEEP |
| `life.progress-derivation` | feature | live | KEEP |
| `life.projects-goals-lens` | page | live | KEEP |
| `monitoring.client-error-receiver` | server-route | live | KEEP |
| `monitoring.error-tracking` | feature | live | KEEP |
| `more.edit-tabs` | page | live | KEEP |
| `more.more-hub` | page | live | KEEP |
| `music.chip` | feature | live | KEEP |
| `native.health-contacts-eventkit` | feature | native-only-deferred | REBUILD |
| `native.seams` | feature | native-only-deferred | KEEP |
| `notifications.alerts-tab` | page | live | KEEP |
| `onboarding.intake` | page | live | REBUILD |
| `profile.service` | data-store | live | KEEP |
| `push.web-push-proxy` | server-route | live | KEEP |
| `restore.where-you-were` | feature | live | KEEP |
| `search.overlay` | sheet | live | KEEP |
| `settings.about` | page | live | KEEP |
| `settings.account` | page | live | KEEP |
| `settings.advanced` | page | live | KEEP |
| `settings.ai-control` | page | live | KEEP |
| `settings.appearance` | page | live | KEEP |
| `settings.backup` | page | live | KEEP |
| `settings.booking` | page | partial | KEEP |
| `settings.brain` | page | live | KEEP |
| `settings.change-password` | sheet | live | KEEP |
| `settings.email-sections` | page | live | KEEP |
| `settings.email-signatures` | page | live | KEEP |
| `settings.feedback-style` | page | live | KEEP |
| `settings.health-settings` | page | live | KEEP |
| `settings.hub` | page | live | KEEP |
| `settings.kit` | feature | live | KEEP |
| `settings.learned-rules` | page | live | KEEP |
| `settings.learning-lab` | page | live | KEEP |
| `settings.legal` | page | live | KEEP |
| `settings.notifications` | page | live | KEEP |
| `settings.profile` | page | live | KEEP |
| `settings.send-feedback` | sheet | live | KEEP |
| `settings.training` | page | live | KEEP |
| `testpanel.test-bench` | tool | test-or-bench-only | RETIRE-CANDIDATE |

### shell-shared-catalog-laws

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `catalog.gate-doc` | law | partial | REBUILD |
| `catalog.rulebook` | law | live | KEEP |
| `catalog.styling-catalog` | law | partial | REBUILD |
| `laws.ai-agent` | law | live | KEEP |
| `laws.catalog-dom-check` | law | live | KEEP |
| `laws.core-suite` | law | live | KEEP |
| `laws.data-integrity` | law | live | KEEP |
| `laws.frozen-and-rendered` | law | live | KEEP |
| `laws.health-gym` | law | live | KEEP |
| `laws.platform` | law | live | KEEP |
| `laws.shell-chrome` | law | live | KEEP |
| `laws.visual-catalog` | law | live | KEEP |
| `qa.gate` | tool | test-or-bench-only | REBUILD |
| `shared.app-badge` | feature | live | KEEP |
| `shared.area-pickers` | feature | live | KEEP |
| `shared.build-device-check` | feature | live | KEEP |
| `shared.dictation` | feature | live | KEEP |
| `shared.doc-editor` | feature | live | KEEP |
| `shared.drafts` | data-store | live | KEEP |
| `shared.empty-loading` | feature | live | KEEP |
| `shared.file-pipeline` | feature | live | KEEP |
| `shared.formatters` | tool | live | KEEP |
| `shared.icons` | feature | live | KEEP |
| `shared.page-headers` | feature | live | KEEP |
| `shared.provenance` | feature | live | KEEP |
| `shared.remember-star` | feature | live | KEEP |
| `shared.reward-motion` | feature | live | KEEP |
| `shared.row-model` | feature | live | KEEP |
| `shared.select-reorder` | feature | live | KEEP |
| `shared.sheet-kit` | sheet | live | KEEP |
| `shared.time-sense` | data-store | live | REBUILD |
| `shared.toast-undo` | feature | live | KEEP |
| `shared.undo-stack` | feature | unreachable | RETIRE-CANDIDATE |
| `shared.web-push` | feature | partial | REBUILD |
| `shared.write-guard` | feature | live | KEEP |
| `shell.app-gate` | page | live | KEEP |
| `shell.app-shell` | feature | live | REBUILD |
| `shell.boot` | background-job | live | KEEP |
| `shell.chunk-recovery` | feature | live | KEEP |
| `shell.mail-pump-switch` | background-job | flag-off | RETIRE-CANDIDATE |
| `shell.month-seal` | background-job | live | KEEP |
| `shell.native-banners` | background-job | native-only-deferred | KEEP |
| `shell.return-pill` | feature | live | KEEP |
| `shell.tab-bar` | feature | live | KEEP |
| `shell.voice-bar` | feature | live | KEEP |
| `styles.stylesheets` | feature | live | REBUILD |
| `styles.theme-finish` | feature | live | KEEP |
| `tools.aug-audit-crawlers` | tool | test-or-bench-only | REBUILD |
| `tools.legal-and-ai-harness` | tool | live | KEEP |
| `tools.visual-audit` | tool | test-or-bench-only | KEEP |
| `tools.visual-audit-4177` | tool | unreachable | RETIRE-CANDIDATE |

### tasks-life

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `tasks-life.area-record` | feature | live | KEEP |
| `tasks-life.areas-settings` | page | live | KEEP |
| `tasks-life.areas-tab` | page | live | KEEP |
| `tasks-life.auto-sweep` | background-job | live | REBUILD |
| `tasks-life.break-down-and-schedule` | feature | live | KEEP |
| `tasks-life.category-store` | data-store | live | KEEP |
| `tasks-life.decision-capture-sheet` | sheet | live | KEEP |
| `tasks-life.decision-store` | data-store | live | KEEP |
| `tasks-life.decisions` | page | live | KEEP |
| `tasks-life.first-step` | feature | live | KEEP |
| `tasks-life.goal-sheet` | sheet | live | KEEP |
| `tasks-life.goal-store` | data-store | live | KEEP |
| `tasks-life.learned-rules` | data-store | live | KEEP |
| `tasks-life.life-area-entity` | data-store | unreachable | RETIRE-CANDIDATE |
| `tasks-life.life-tab` | page | live | KEEP |
| `tasks-life.momentum-and-just-this-one` | feature | live | KEEP |
| `tasks-life.project-detail` | page | live | KEEP |
| `tasks-life.project-sheet` | sheet | live | KEEP |
| `tasks-life.project-store` | data-store | live | KEEP |
| `tasks-life.reminder-delivery` | feature | live | KEEP |
| `tasks-life.reminder-sheets` | sheet | live | KEEP |
| `tasks-life.reminders` | page | live | KEEP |
| `tasks-life.set-aside-sweep` | background-job | live | REBUILD |
| `tasks-life.start-now` | feature | live | KEEP |
| `tasks-life.start-ritual` | sheet | partial | REBUILD |
| `tasks-life.syllabus-upload` | feature | live | KEEP |
| `tasks-life.task-sheet` | sheet | live | KEEP |
| `tasks-life.task-store` | data-store | live | KEEP |
| `tasks-life.tasks-list` | page | live | KEEP |
| `tasks-life.tasks-spec-harness` | tool | test-or-bench-only | KEEP |

### today

| id | kind | status | verdict |
| --- | --- | --- | --- |
| `dayloop.day-draft` | data-store | live | REBUILD |
| `encourage.feedback-style` | feature | live | KEEP |
| `today.bills-line` | feature | live | KEEP |
| `today.birthdays` | feature | live | KEEP |
| `today.day-ring` | sheet | live | KEEP |
| `today.device-notifications` | background-job | partial | REBUILD |
| `today.email-band` | feature | live | KEEP |
| `today.evening-mode` | feature | live | KEEP |
| `today.header` | feature | live | KEEP |
| `today.home-page` | page | live | REBUILD |
| `today.hyperfocus-guard` | feature | live | KEEP |
| `today.leaned-on` | data-store | partial | RETIRE-CANDIDATE |
| `today.live-fifteen` | feature | live | KEEP |
| `today.local-ui-memory` | data-store | live | REBUILD |
| `today.mail-notices-legacy` | feature | flag-off | RETIRE-CANDIDATE |
| `today.notice-card` | feature | live | KEEP |
| `today.notice-producers` | feature | live | REBUILD |
| `today.now-card` | feature | live | KEEP |
| `today.once-on-today` | law | live | KEEP |
| `today.open-passes` | background-job | live | REBUILD |
| `today.problem-row` | feature | live | KEEP |
| `today.reminders-strip` | feature | live | KEEP |
| `today.suggestions` | feature | live | REBUILD |
| `today.tv-guide` | feature | live | KEEP |
| `today.welcome-back` | feature | live | KEEP |
| `today.your-move-stream` | feature | live | KEEP |
| `upnext.focus` | page | live | KEEP |
| `upnext.fresh-start` | sheet | live | KEEP |
| `weather.weather-fact` | feature | live | KEEP |
