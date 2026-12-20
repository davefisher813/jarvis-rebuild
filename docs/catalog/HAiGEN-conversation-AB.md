# HAiGEN conversation and verbal workouts · Dec 20, 2026

Dave selected A and B in the private catalog (r3.p1 and r3.p2). Existing grants still apply.

* A. Keep one confirmation for each protected effect. Present one at a time with the remaining steps visible. A single tap cannot approve the rest.
* B. Enable chat_tools_v1 by default. Resolve clear local requests first. Send unrecognized online input through the tool dispatcher. A compound request cannot use the single-proposal automatic path. An ambiguous offline handoff stays in the transcript for retry.
* Settled workout direction. “Workout logging is verbal, very very easy and accessible, and no digging.” A user can speak from the shared microphone, from an active coach or client set, or directly from the strength session. No menu or required data entry. Fill actuals from the active context and the spoken result, read back for confirmation, and keep Undo. Preserve the prescription and client signature. Request only what is missing.

## Boundaries

The built-in set readers accept supported exercise phrases. Try “I just did deadlift, 225 pounds for 8 reps” from the dock, or “90 for 8” on the current training exercise. The active program supplies the unit. Unclear or conflicting units must be resolved before saving. The session’s Log by Voice opens its existing read-back sheet directly. Recording depends on device and microphone availability. This update does not add general-purpose multi-exercise transcription, a background replay worker or new third-party write tools.

## Checks

Run npm run typecheck, npm run lint, npm run build, and node_modules/.bin/vitest run --maxWorkers=5 in jarvis-app with jarvis-core dependencies installed and Chromium available. Exercise the separate approval sequence, an unmatched command, a failed handoff, the shared microphone, training actuals, unit conflicts, signing ownership and session Undo. Verify the production version stamp after landing.
